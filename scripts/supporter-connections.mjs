import { editionProjectId, projectEmblem } from './canopy-emblems.mjs';
import { SELLER_LISTINGS_ABI } from './vendor/market/supporter-listings.mjs';

export const START = 66548000;
export const NFT = '0xe63ec9f8228720baac2fd528c0a6d06b3dc5439b';
export const ESCROW = '0x31b07b83e99a9bdf379bf40225b8a80d3804c89d';
export const SELLER = '0x77a4d39e1926db9870de6172ab8079c2cfa68946';
const MINTER = '0x3e62ef3e204799ffd658b37b32ff8a359c0af4ad';
const officialABI = ['function listings(uint256) view returns(address nftContract,uint256 tokenId,uint256 priceETH,address priceToken,uint256 priceAmount,uint256 available,bool active,string note)',
  'event Purchased(uint256 indexed listingId,address indexed buyer,uint256 amount,address indexed paymentToken,uint256 totalPaid)'];
const nftABI = ['event TransferSingle(address indexed operator,address indexed from,address indexed to,uint256 id,uint256 value)',
  'function creatorOf(uint256) view returns(address)', 'function uri(uint256) view returns(string)'];
const lower = s => s.toLowerCase();
const hashOK = s => /^0x[\da-f]{64}$/i.test(s);
export const emptyIndex = () => ({ version: 1, chainId: 8453, from: START, through: START - 1, blockHash: null, hints: [] });

// Hints are discovery only. Recheck the source receipt before drawing any line.
export async function advanceIndex(index, provider, eth, maxChunks) {
  if ((await provider.getNetwork()).chainId !== 8453n || index.version !== 1 || index.chainId !== 8453 || index.from !== START ||
      !Number.isSafeInteger(index.through) || index.through < START - 1 || !Array.isArray(index.hints)) throw new Error('Invalid Base purchase index');
  if (index.through >= START && (!hashOK(index.blockHash) || (await provider.getBlock(index.through))?.hash !== index.blockHash)) {
    throw new Error('Purchase history checkpoint is not canonical; rebuild from the start block.');
  }
  const head = await provider.getBlockNumber() - 2;
  if (head < index.through) throw new Error('Base reader is behind the purchase index.');
  const topics = [officialABI, SELLER_LISTINGS_ABI].map(abi => new eth.Interface(abi).getEvent('Purchased').topicHash);
  const hints = new Map(index.hints.map(h => [`${h.buyer}:${h.tx}`, h]));
  let through = index.through, blockHash = index.blockHash;
  for (let i = 0; through < head && i < maxChunks; i++) {
    const to = Math.min(through + 40000, head);
    const anchor = await provider.getBlock(to);
    const logs = await provider.getLogs({ address: [ESCROW, SELLER], topics: [topics], fromBlock: through + 1, toBlock: to });
    if (!anchor || (await provider.getBlock(to))?.hash !== anchor.hash) throw new Error('Base changed during purchase discovery.');
    for (const log of logs) {
      const market = lower(log.address), lane = market === ESCROW ? 0 : market === SELLER ? 1 : -1;
      if (log.removed || topics[lane] !== log.topics[0]) continue;
      const args = new eth.Interface(lane ? SELLER_LISTINGS_ABI : officialABI).parseLog(log).args;
      const buyer = lower(args.buyer), tx = log.transactionHash;
      hints.set(`${buyer}:${tx}`, { buyer, tx });
    }
    through = to; blockHash = anchor.hash;
  }
  return { ...emptyIndex(), through, blockHash, hints: [...hints.values()] };
}

export async function purchaseProofs(tx, provider, eth, wallets) {
  if (!hashOK(tx) || (await provider.getNetwork()).chainId !== 8453n) throw new Error('A Base purchase receipt is required.');
  const receipt = await provider.getTransactionReceipt(tx);
  if (!receipt || receipt.status !== 1 || receipt.hash.toLowerCase() !== lower(tx) || receipt.blockNumber < START ||
      await provider.getBlockNumber() - receipt.blockNumber < 1 || (await provider.getBlock(receipt.blockNumber))?.hash !== receipt.blockHash) return [];
  const at = { blockTag: receipt.blockNumber }, ni = new eth.Interface(nftABI);
  const nft = new eth.Contract(NFT, nftABI, provider), used = new Set(), rows = [];
  const deliveries = receipt.logs.filter(l => !l.removed && lower(l.address) === NFT && l.topics[0] === ni.getEvent('TransferSingle').topicHash)
    .map(l => ({ index: l.index, args: ni.parseLog(l).args }));
  for (const log of receipt.logs) {
    const market = lower(log.address), sidecar = market === SELLER;
    if (log.removed || (!sidecar && market !== ESCROW)) continue;
    const abi = sidecar ? SELLER_LISTINGS_ABI : officialABI, iface = new eth.Interface(abi);
    if (log.topics[0] !== iface.getEvent('Purchased').topicHash) continue;
    const a = iface.parseLog(log).args, buyer = lower(a.buyer), qty = sidecar ? a.quantity : a.amount;
    if (!wallets.has(buyer) || a.totalPaid <= 0n || qty <= 0n) continue;
    const listings = new eth.Contract(market, abi, provider);
    const listing = await listings[sidecar ? 'getListing' : 'listings'](a.listingId, at);
    if (lower(sidecar ? listing.collection : listing.nftContract) !== NFT) continue;
    // Both Market contracts emit Purchased before delivering the edition.
    const delivery = deliveries.find(d => !used.has(d.index) && d.index > log.index && lower(d.args.operator) === market && lower(d.args.from) === market &&
      lower(d.args.to) === buyer && d.args.id === listing.tokenId && d.args.value === qty);
    if (!delivery) continue;
    const tokenId = listing.tokenId.toString(), metadataURI = await nft.uri(tokenId, at);
    let creator, projectHash = null;
    if (sidecar) {
      if (lower(await listings.creatorSource(NFT, at)) !== MINTER || lower(a.seller) !== lower(listing.seller) ||
          lower(listing.payToken) !== lower(a.payToken)) continue;
      const minter = new eth.Contract(MINTER, ['function productCreator(uint256) view returns(address)', 'function productProject(uint256) view returns(bytes32)'], provider);
      creator = lower(await minter.productCreator(tokenId, at));
      if (creator !== lower(listing.creator)) continue;
      projectHash = await minter.productProject(tokenId, at);
    } else {
      if (!projectEmblem({ tokenId, collection: NFT, metadataURI })) continue;
      creator = lower(await nft.creatorOf(tokenId, at));
    }
    used.add(delivery.index);
    rows.push({ tx, index: log.index, block: receipt.blockNumber, buyer, creator, tokenId, collection: NFT, metadataURI, projectHash });
  }
  if ((await provider.getBlock(receipt.blockNumber))?.hash !== receipt.blockHash) throw new Error('Purchase receipt changed during verification.');
  return rows;
}

const agencyHub = nodes => nodes.find(n => n.id === 'office-project:decent-agency' && n.officeProject?.ens === 'decentagency.eth' && n.officeProject.role === 'umbrella' && !n.creatorDraft);
export function supportGraph(nodes, proofs, eth, agencyWallet) {
  const creators = new Map(nodes.filter(n => n.kind === 'creator' && n.creatorCid && !n.creatorDraft && n.id === `decent-creator:${n.creatorRecord?.wallet}`)
    .map(n => [n.creatorRecord.wallet, n]));
  const editions = new Map(), edges = new Map();
  for (const p of proofs) {
    const buyer = (agencyWallet && p.buyer === agencyWallet && agencyHub(nodes)) || creators.get(p.buyer), issuer = creators.get(p.creator);
    if (!buyer) continue;
    const emblem = projectEmblem(p), projects = issuer?.creatorRecord.projects.filter(x => p.projectHash ?
      eth.id(`decent-project:${p.creator}:${x.key}`) === p.projectHash :
      x.repositories?.some(repo => lower(repo) === `https://github.com/${emblem?.project}`)) || [];
    if (!emblem && !p.projectHash) continue;
    const project = projects.length === 1 ? projects[0] : null;
    const id = `supporter-edition:8453:${NFT}:${p.tokenId}`, name = emblem ? `${emblem.name} ${emblem.version}` : `${project?.name || 'Supporter edition'} · #${p.tokenId}`;
    editions.set(id, { id, kind: 'edition', track: 'Editions', status: 'active', name, image: emblem?.icon || project?.image,
      description: 'Supporter edition', raised: null, goal: null });
    const key = `${buyer.id}|${id}`;
    const projectId = project ? `decent-project:${p.creator}:${project.key}` : !p.projectHash && editionProjectId(nodes,p.creator,p);
    edges.set(key, { source: buyer.id, target: id, type: 'purchased-edition', sourceLabel: 'Confirmed Base purchase',
      issuer: p.creator, projectId: projectId || null, receipt: p.tx, logIndex: p.index, block: p.block,
      note: 'Bought this edition. Not a claim of current ownership or membership.' });
    const target = projectId || issuer?.id;
    if (target) edges.set(`${id}|${target}`, { source: id, target, type: projectId ? 'edition-of' : 'issued-by', sourceLabel: 'Edition origin' });
  }
  return { projects: [...editions.values()], associations: [...edges.values()] };
}

export async function loadSupportGraph(nodes, eth, agencyWallet) {
  const resp = await fetch('data/supporter-purchases.json', { cache: 'no-store' });
  if (!resp.ok) throw new Error('Purchase index unavailable.');
  const index = await resp.json(), wallets = new Set(nodes.filter(n => n.kind === 'creator' && n.creatorCid && !n.creatorDraft).map(n => n.creatorRecord?.wallet));
  if (eth.isAddress(agencyWallet) && agencyHub(nodes)) wallets.add(agencyWallet);
  let reason;
  for (const rpc of ['https://base-rpc.publicnode.com', 'https://mainnet.base.org']) {
    const req = new eth.FetchRequest(rpc); req.timeout = 8000;
    const provider = new eth.JsonRpcProvider(req, 8453, { cacheTimeout: -1 });
    try {
      const latest = await advanceIndex(index, provider, eth, 2), proofs = [];
      for (const tx of new Set(latest.hints.filter(h => wallets.has(h.buyer)).map(h => h.tx))) {
        proofs.push(...await purchaseProofs(tx, provider, eth, wallets));
      }
      return { ...supportGraph(nodes, proofs, eth, agencyWallet), through: latest.through };
    } catch (error) { reason = error; }
    finally { provider.destroy(); }
  }
  throw reason;
}
