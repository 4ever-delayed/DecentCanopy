import { loadPublishedCreator } from './published-creator.mjs';
import { projectEmblem } from './canopy-emblems.mjs';
import { editionStory } from './edition-story.mjs';
import { readCreatorListings } from './vendor/market/supporter-listings.mjs';

const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
const lifetime = 90_000;
export function expiry(timestamp, now = Date.now()) {
  const ms = timestamp * 1000;
  if (!Number.isSafeInteger(ms) || ms > now + 10_000 || ms + lifetime <= now) throw new Error('Base block is stale or unavailable');
  return ms + lifetime;
}

const purchaseBlocks = new Map();
export async function onBase(read, minimumBlock = 0) {
  const ethers = window.ethers;
  let reason;
  for (const rpc of window.CanopySupporterModel.CHAINS[8453].rpcs) {
    const req = new ethers.FetchRequest(rpc);
    req.timeout = 8000;
    const provider = new ethers.JsonRpcProvider(req, 8453);
    try {
      if ((await provider.getNetwork()).chainId !== 8453n) throw new Error('Expected Base');
      let block = await provider.getBlock(-4);
      if (minimumBlock && block?.number < minimumBlock) {
        if (await provider.getBlockNumber() < minimumBlock + 1) throw new Error('RPC has not confirmed the purchase block yet');
        block = await provider.getBlock(minimumBlock);
      }
      expiry(block?.timestamp);
      const rows = await read({ provider, ethers, blockTag: block.number });
      return { rows, block: block.number, expiresAt: expiry(block.timestamp) };
    } catch (error) { reason = error; }
    finally { provider.destroy(); }
  }
  throw reason;
}

// Dedupe the project panel and orbit. Keep only in-flight work or a still-current
// observation, never a previous success after a failed refresh.
const projectCache = new Map();
export async function projectInventory(wallet) {
  wallet = wallet.toLowerCase();
  for (const [key, value] of projectCache) if (value.expiresAt <= Date.now()) projectCache.delete(key);
  const cached = projectCache.get(wallet);
  if (cached) return cached.promise;
  const entry = {};
  entry.promise = (async () => {
    const [profile, response] = await Promise.all([loadPublishedCreator(wallet),
      fetch('community-rewards.json', { cache: 'no-store', signal: AbortSignal.timeout(15000) })]);
    if (!response.ok) throw new Error('Sale configuration unavailable');
    const config = (await response.json()).firstProject;
    const keys = profile.record.projects.map(p => p.key);
    const query = new URLSearchParams(window.location.search);
    const requested = query.get('holderOffer');
    const pinned = query.get('entity')?.startsWith(`decent-project:${wallet}:`) && /^(0|[1-9]\d{0,76})$/.test(requested || '');
    const result = await onBase(conn => keys.length
      ? readCreatorListings({ ...config, chainId: 8453 }, wallet, keys, { ...conn, includeArtURI: true, includeResales: true,
        ...(pinned && { extraId: requested }) }) : [], purchaseBlocks.get(wallet));
    const rows = result.rows.map(row => {
      const url = new URL('project-supporters.html', window.CanopySupporterModel.MARKET);
      url.search = new URLSearchParams({ creator: wallet, projectKey: row.projectKey, listingId: row.listingId });
      return { ...row, title: profile.record.projects.find(p => p.key === row.projectKey).name,
        source: 'Creator project listing', collection: config.collectionAddress, minter: config.minterAddress, market: config.listingsAddress,
        href: url.href, block: result.block };
    });
    entry.expiresAt = result.expiresAt;
    return { ...result, record: profile.record, publicRecords: profile.publicRecords, rows };
  })().catch(error => { if (projectCache.get(wallet) === entry) projectCache.delete(wallet); throw error; });
  projectCache.set(wallet, entry);
  return entry.promise;
}

const escrowAbi = [
  'function paused() view returns (bool)', 'function nextListingId() view returns (uint256)',
  'function getListing(uint256) view returns (tuple(address nftContract,uint256 tokenId,uint256 priceETH,address priceToken,uint256 priceAmount,uint256 available,bool active,string note))',
];
const nftAbi = [
  'function creatorOf(uint256) view returns (address)', 'function totalMinted(uint256) view returns (uint256)',
  'function uri(uint256) view returns (string)', 'function balanceOf(address,uint256) view returns (uint256)',
];

// Multicall3 on Base: all subcalls must succeed. This avoids one RPC round trip
// per row, including inactive and differently priced reservations of the same NFT.
function baseBatch({ ethers, provider, blockTag }, chain) {
  const multi = new ethers.Contract('0xcA11bde05977b3631167028862bE2a173976CA11', [
    'function aggregate3(tuple(address target,bool allowFailure,bytes callData)[]) payable returns(tuple(bool success,bytes returnData)[])',
  ], provider);
  const escrow = new ethers.Interface(escrowAbi), nft = new ethers.Interface(nftAbi);
  return async calls => {
    const values = [];
    for (let i = 0; i < calls.length; i += 32) {
      const chunk = calls.slice(i, i + 32);
      const specs = chunk.map(([name, ...args]) => {
        const iface = escrow.hasFunction(name) ? escrow : nft;
        return { iface, name, target: iface === escrow ? chain.escrow : chain.nft, data: iface.encodeFunctionData(name, args) };
      });
      const result = await multi.aggregate3.staticCall(specs.map(s => [s.target, false, s.data]), { blockTag });
      if (result.length !== specs.length) throw new Error('Incomplete Base escrow inventory');
      specs.forEach((s, j) => {
        if (!result[j].success) throw new Error('Escrow verification unavailable');
        values.push(s.iface.decodeFunctionResult(s.name, result[j].returnData)[0]);
      });
    }
    return values;
  };
}

export async function officialRows(wallet, tokens, model, batch, mirrorFor = () => null) {
  const chain = model.CHAINS[8453];
  // Snapshot attribution is a discovery hint only. No cached stock, terms,
  // project name, GitHub identity or wallet holding can establish a sale.
  const candidates = new Map(tokens.filter(t => t.chainId === 8453 && same(t.contract, chain.nft) &&
    same(t.creator, wallet)).map(t => [t.tokenId, t]));
  if (!candidates.size) return [];
  const [paused, count] = await batch([['paused'], ['nextListingId']]);
  if (paused) return [];
  if (count > 128n) throw new Error('Escrow exceeds bounded inventory check');
  const listings = await batch(Array.from({ length: Number(count) }, (_, i) => ['getListing', i]));
  const reserved = new Map(), offers = [];
  listings.forEach((l, id) => {
    const token = candidates.get(String(l.tokenId));
    if (!l.active || l.available <= 0n || !same(l.nftContract, chain.nft) || !token) return;
    reserved.set(token, (reserved.get(token) || 0n) + l.available);
    const listing = { id: String(id), active: true, available: String(l.available),
      priceToken: l.priceToken, priceAmount: String(l.priceAmount), priceETH: String(l.priceETH) };
    const label = typeof l.note === 'string' && l.note.match(/^(.{1,110}?\bSupporter(?: DNFT)?)(?:\s+-|$)/i)?.[1];
    if (model.checkoutSupported(token, listing)) offers.push({ token, listing, label });
  });
  const assets = [...new Set(offers.map(o => o.token))];
  const facts = await batch(assets.flatMap(t => [['creatorOf', t.tokenId], ['totalMinted', t.tokenId],
    ['uri', t.tokenId], ['balanceOf', chain.escrow, t.tokenId]]));
  const verified = new Map();
  assets.forEach((token, i) => {
    const [creator, minted, uri, stock] = facts.slice(4 * i, 4 * i + 4);
    if (same(creator, wallet) && minted > 0n && stock >= reserved.get(token) &&
        uri.startsWith('ipfs://') && model.mediaUrl(uri) === model.mediaUrl(token.metadataUri)) {
      verified.set(token, uri);
    }
  });
  return offers.filter(o => verified.has(o.token)).map(({ token, listing, label }) => ({
    title: (token.metadataStatus === 'ok' && model.tokenName(token)) || label || `Supporter #${token.tokenId}`,
    pictures: picturesFor({ tokenId: token.tokenId, collection: chain.nft, metadataURI: verified.get(token) },
      token, model, mirrorFor), tokenId: token.tokenId, quantity: listing.available,
    source: 'Official collection escrow', collection: chain.nft, market: chain.escrow, metadataURI: verified.get(token),
    listingId: listing.id, symbol: 'USDC', decimals: 6, priceUnits: listing.priceAmount, href: model.listingUrl(token, listing),
  }));
}

export function picturesFor(row, token, model, mirrorFor) {
  const pictures = [];
  if (row.metadataURI?.startsWith('ipfs://')) {
    const identity = { chainId: 8453, contract: row.collection, tokenId: row.tokenId, metadataUri: row.metadataURI };
    const mirror = mirrorFor(identity);
    if (mirror?.frontPreview) pictures.push({ url: mirror.frontPreview, label: 'Official release artwork matched to the token URI' });
    if (projectEmblem(row) && ['76', '80', '82'].includes(row.tokenId)) {
      pictures.push({ url: `assets/creator-canopy/editions/${row.tokenId}.webp`, label: 'Verified release front' });
    }
    if (token?.chainId === 8453 && same(token.contract, row.collection) && token.tokenId === row.tokenId &&
        model.mediaUrl(token.metadataUri) === model.mediaUrl(row.metadataURI) && token.metadataStatus === 'ok' && model.mediaUrl(token.image)) {
      pictures.push({ url: model.mediaUrl(token.image), label: 'Image referenced by token metadata' });
    }
  }
  return pictures;
}

export async function listingPictures(row, token, model, mirrorFor,
  fetchJSON = (...args) => window.CanopyPublicSource.fetchJSON(...args)) {
  const pictures = picturesFor(row, token, model, mirrorFor);
  if (pictures.length || !row.metadataURI?.startsWith('ipfs://')) return pictures;
  // New sidecar editions can be missing from a partial scheduled snapshot.
  // Read only the URI returned by the verified listing's collection/token.
  const path = row.metadataURI.slice(7).replace(/^ipfs\//, '')
    .replace(/\{id\}/g, BigInt(row.tokenId).toString(16).padStart(64, '0'));
  let error;
  for (const gateway of ['https://gateway.pinata.cloud/ipfs/', 'https://ipfs.io/ipfs/']) {
    try {
      const metadata = await fetchJSON(gateway + path, { timeoutMs: 12000, maxBytes: 2_000_000 });
      if (!metadata || Array.isArray(metadata) || !model.mediaUrl(metadata.image)) {
        throw new Error('Token metadata has no public image URL');
      }
      return picturesFor(row, {
        chainId: 8453, contract: row.collection, tokenId: row.tokenId,
        metadataUri: row.metadataURI, metadataStatus: 'ok', image: metadata.image,
      }, model, mirrorFor);
    } catch (cause) { error = cause; }
  }
  console.warn('[Canopy edition artwork]', row.collection, row.tokenId, error);
  return pictures;
}

const orbitCache = new Map();
// A listing or delisting by this wallet makes both cached views stale at once.
export function forgetInventory(wallet) {
  const key = String(wallet || '').toLowerCase();
  projectCache.delete(key); orbitCache.delete(key);
}
if (typeof window !== 'undefined') window.addEventListener('decentcanopy:listings-changed', event => {
  const { wallet, blockNumber } = event.detail || {};
  if (wallet && Number.isSafeInteger(blockNumber)) {
    const key = wallet.toLowerCase();
    purchaseBlocks.set(key, Math.max(purchaseBlocks.get(key) || 0, blockNumber));
  }
  forgetInventory(wallet);
});
export function readOrbit(wallet) {
  wallet = wallet.toLowerCase();
  const cached = orbitCache.get(wallet);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;
  const entry = { expiresAt: Infinity };
  entry.promise = loadOrbit(wallet).then(result => { entry.expiresAt = result.expiresAt; return result; },
    error => { if (orbitCache.get(wallet) === entry) orbitCache.delete(wallet); throw error; });
  orbitCache.set(wallet, entry);
  return entry.promise;
}
async function loadOrbit(wallet) {
  const model = window.CanopySupporterModel;
  const [projects, snapshot] = await Promise.all([projectInventory(wallet), window.CanopySupporterDNFTs.load()]);
  const candidates = snapshot.tokens.filter(t => t.chainId === 8453 && same(t.creator, wallet) && same(t.contract, model.CHAINS[8453].nft));
  const mirrorFor = token => window.CanopyRepositoryActivity?.releaseMirror(window.CanopyRepositoryActivityUI?.getData(), token);
  const legacy = candidates.length ? await onBase(conn => officialRows(wallet, candidates, model, baseBatch(conn, model.CHAINS[8453]), mirrorFor)) : null;
  const expiresAt = Math.min(projects.expiresAt, legacy?.expiresAt ?? Infinity);
  const artwork = new Map();
  const rows = await Promise.all(projects.rows.map(async row => {
    const key = `${row.collection.toLowerCase()}:${row.tokenId}:${row.metadataURI}`;
    if (!artwork.has(key)) artwork.set(key, listingPictures(row,
      snapshot.tokens.find(t => t.tokenId === row.tokenId && t.chainId === 8453 && same(t.contract, row.collection)),
      model, mirrorFor));
    return { ...row,
      projectImage: model.httpsUrl(projects.record.projects.find(p => p.key === row.projectKey)?.image),
      pictures: await artwork.get(key) };
  }));
  if (expiresAt <= Date.now()) throw new Error('Sale verification expired; check again');
  const all = [...rows, ...(legacy?.rows || []).map(row => {
    const emblem = projectEmblem(row);
    const matches = emblem && projects.record.projects.filter(p => p.repositories?.some(repo => model.normalizeRepo(repo) === emblem.project));
    return { ...row, block: legacy.block, projectKey: matches?.length === 1 ? matches[0].key : null };
  })];
  return { expiresAt, record: projects.record, rows: all.map(row => ({ ...row,
    story: editionStory(row, candidates.find(t => t.tokenId === row.tokenId), projects.record, projects.publicRecords, model) })) };
}
