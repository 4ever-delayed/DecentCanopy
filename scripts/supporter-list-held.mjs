// 🏷 List Supporter editions already in the creator's wallet, e.g. a series minted with nothing set "For sale".
import { SELLER_LISTINGS_ABI, CREATOR_USDC } from './vendor/market/supporter-listings.mjs';
import { walletProvider } from './canopy-wallet.mjs';

const MULTICALL3 = '0xcA11bde05977b3631167028862bE2a173976CA11';
const BASE_RPC = 'https://mainnet.base.org';
const NFT_ABI = ['function nextTokenId() view returns(uint256)', 'function balanceOf(address,uint256) view returns(uint256)',
  'function isApprovedForAll(address,address) view returns(bool)', 'function setApprovalForAll(address,bool)'];
const MINTER_ABI = ['function productCreator(uint256) view returns(address)', 'function productProject(uint256) view returns(bytes32)'];
const MAX_SCAN = 5000;

export function priceUnits(ethers, price) {
  const text = String(price ?? '').trim();
  if (!/^(?:0|[1-9]\d{0,12})(?:\.\d{1,6})?$/.test(text) || !(ethers.parseUnits(text, 6) > 0n)) throw Error('Enter a positive USDC price with at most six decimals.');
  return ethers.parseUnits(text, 6);
}

export function listQuantity(value, held) {
  const text = String(value ?? '').trim();
  if (!/^[1-9]\d{0,19}$/.test(text)) throw Error('Enter how many editions to list.');
  const n = BigInt(text);
  if (n > BigInt(held)) throw Error(`You hold ${held}; list at most that many.`);
  return n;
}

const MULTI_ABI = ['function aggregate3((address target,bool allowFailure,bytes callData)[]) view returns((bool success,bytes returnData)[])'];
const LISTING_ABI = [...SELLER_LISTINGS_ABI, 'function delist(uint256)', 'function verifiedCreator(address,uint256) view returns(address)'];
async function aggregate(ethers, provider, calls) {
  const multi = new ethers.Contract(MULTICALL3, MULTI_ABI, provider), out = [];
  for (let i = 0; i < calls.length; i += 400) out.push(...await multi.aggregate3(calls.slice(i, i + 400)));
  return out;
}
const decode = (iface, name, r) => r?.success ? iface.decodeFunctionResult(name, r.returnData)[0] : undefined;

// Every series this creator minted for the given projects, with what the wallet still holds (possibly 0).
export async function creatorTokens({ ethers, provider, config, wallet, projectKeys }) {
  const me = wallet.toLowerCase();
  const keys = new Map(projectKeys.map(key => [ethers.id(`decent-project:${me}:${key}`), key]));
  const nft = new ethers.Contract(config.collectionAddress, NFT_ABI, provider);
  const minter = new ethers.Interface(MINTER_ABI), coll = new ethers.Interface(NFT_ABI);
  const ids = Array.from({ length: Math.min(Number(await nft.nextTokenId()), MAX_SCAN) }, (_, i) => i);
  const creators = await aggregate(ethers, provider, ids.map(id =>
    ({ target: config.minterAddress, allowFailure: true, callData: minter.encodeFunctionData('productCreator', [id]) })));
  const theirs = ids.filter((id, i) => String(decode(minter, 'productCreator', creators[i]) || '').toLowerCase() === me);
  const rows = await aggregate(ethers, provider, theirs.flatMap(id => [
    { target: config.minterAddress, allowFailure: true, callData: minter.encodeFunctionData('productProject', [id]) },
    { target: config.collectionAddress, allowFailure: true, callData: coll.encodeFunctionData('balanceOf', [me, id]) }]));
  return theirs.map((tokenId, i) => ({ tokenId, projectKey: keys.get(decode(minter, 'productProject', rows[2 * i])),
    held: BigInt(decode(coll, 'balanceOf', rows[2 * i + 1]) ?? 0n) })).filter(r => r.projectKey);
}

export async function heldEditions({ ethers, provider, config, wallet, projectKey }) {
  return (await creatorTokens({ ethers, provider, config, wallet, projectKeys: [projectKey] }))
    .filter(r => r.held > 0n).map(({ tokenId, held }) => ({ tokenId, held }));
}

// This seller's active Market listings for the given token ids.
export async function activeListings({ ethers, provider, config, wallet, tokenIds }) {
  const market = new ethers.Contract(config.listingsAddress, LISTING_ABI, provider), iface = market.interface;
  const ids = await market.sellerListingIds(wallet), wanted = new Set(tokenIds.map(String));
  const rows = await aggregate(ethers, provider, ids.map(id =>
    ({ target: config.listingsAddress, allowFailure: true, callData: iface.encodeFunctionData('getListing', [id]) })));
  return ids.map((id, i) => ({ id, l: decode(iface, 'getListing', rows[i]) }))
    .filter(({ l }) => l?.active && l.quantity > 0n && String(l.collection).toLowerCase() === config.collectionAddress.toLowerCase() &&
      String(l.seller).toLowerCase() === wallet.toLowerCase() && wanted.has(String(l.tokenId)))
    .map(({ id, l }) => ({ listingId: id.toString(), tokenId: Number(l.tokenId), quantity: l.quantity, unitPrice: l.unitPrice,
      usdc: String(l.payToken).toLowerCase() === CREATOR_USDC.toLowerCase() }));
}

// Held series with no active listing that the creator has not waved off: the For You nudge.
export function unlistedHeld(tokens, listings, dismissed = new Set()) {
  const listed = new Set(listings.map(l => String(l.tokenId)));
  return tokens.filter(t => t.held > 0n && !listed.has(String(t.tokenId)) && !dismissed.has(String(t.tokenId)));
}

async function signerFor(owner) {
  const ethers = window.ethers, raw = walletProvider(), current = window.decentCanopyWallet;
  if (!raw || current?.address?.toLowerCase() !== owner || current.chainId !== 8453) throw Error('Connect the selling wallet on Base.');
  const provider = new ethers.BrowserProvider(raw, 'any');
  const signer = await provider.getSigner(owner);
  const check = async () => {
    const [accounts, chain] = await Promise.all([raw.request({ method: 'eth_accounts' }), raw.request({ method: 'eth_chainId' })]);
    if (raw !== walletProvider() || accounts?.[0]?.toLowerCase() !== owner || Number(chain) !== 8453) throw Error('Switch back to the selling wallet on Base.');
  };
  await check();
  return { signer, check };
}

export async function listHeld({ ethers = window.ethers, config, owner, tokenId, quantity, unitPrice, notice = () => {} }) {
  const { signer, check } = await signerFor(owner);
  const nft = new ethers.Contract(config.collectionAddress, NFT_ABI, signer);
  const market = new ethers.Contract(config.listingsAddress, LISTING_ABI, signer);
  if (await market.paused()) throw Error('The Market is paused right now.');
  if (!await market.allowedCollection(config.collectionAddress)) throw Error('This collection is not open on the Market.');
  if (await nft.balanceOf(owner, tokenId) < quantity) throw Error('Your balance changed. Refresh before listing.');
  if (!await nft.isApprovedForAll(owner, config.listingsAddress)) {
    notice('① Allow the Market to hold your listed editions…');
    await check();
    await (await nft.setApprovalForAll(config.listingsAddress, true)).wait(1);
  }
  notice('② Confirm the listing…');
  await check();
  await market.list.staticCall(config.collectionAddress, tokenId, quantity, CREATOR_USDC, unitPrice);
  const tx = await market.list(config.collectionAddress, tokenId, quantity, CREATOR_USDC, unitPrice);
  const mined = await tx.wait(2);
  const created = mined.logs.filter(log => log.address.toLowerCase() === config.listingsAddress.toLowerCase())
    .map(log => market.interface.parseLog(log)).find(e => e?.name === 'ListingCreated' && e.args.seller.toLowerCase() === owner &&
      e.args.collection.toLowerCase() === config.collectionAddress.toLowerCase() && e.args.tokenId === BigInt(tokenId) &&
      e.args.payToken.toLowerCase() === CREATOR_USDC.toLowerCase() && e.args.unitPrice === unitPrice && e.args.quantity === quantity);
  if (!created) throw Error(`Check the listing receipt ${tx.hash} before signing anything else.`);
  return { hash: tx.hash, blockNumber: mined.blockNumber, id: String(created.args.listingId) };
}

export async function delistListing({ ethers = window.ethers, config, owner, listingId, notice = () => {} }) {
  const { signer, check } = await signerFor(owner);
  const market = new ethers.Contract(config.listingsAddress, LISTING_ABI, signer);
  notice('Confirm the delisting… your editions come back to your wallet.');
  await check();
  await market.delist.staticCall(listingId);
  const tx = await market.delist(listingId);
  const mined = await tx.wait(2);
  return { hash: tx.hash, blockNumber: mined.blockNumber };
}

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const receipt = hash => `<a class="list-held-link" href="https://basescan.org/tx/${esc(hash)}" target="_blank" rel="noopener">receipt ↗</a>`;

export function heldCard(row, one = false) {
  return `<form class="list-held" data-list-held="${row.tokenId}" data-held="${row.held}">
    <strong>🏷 #${row.tokenId} · ${row.held} in your wallet</strong>
    <label>How many<input name="quantity" inputmode="numeric" value="${one === true ? 1 : row.held}"></label>
    <label>USDC each<input name="price" inputmode="decimal" placeholder="5"></label>
    <button type="submit" class="toolbar-btn">List for sale</button>
    <small role="status" data-list-status>Creator sale: Agency fee. Resale: Agency fee + creator royalty, at most 10% combined. Base gas is separate.</small></form>`;
}

export function listedCard(l, ethers) {
  const price = l.usdc ? `${ethers.formatUnits(l.unitPrice, 6)} USDC` : `${ethers.formatEther(l.unitPrice)} ETH`;
  return `<div class="list-held listed" data-listed="${esc(l.listingId)}">
    <strong>✅ #${l.tokenId} · ${l.quantity} on sale · ${esc(price)} each</strong>
    <button type="button" class="toolbar-btn" data-delist="${esc(l.listingId)}">✕ Delist</button>
    <small role="status" data-list-status>Delisting returns the unsold editions to your wallet.</small></div>`;
}

export async function saleConfig() {
  const response = await fetch('community-rewards.json', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error('Sale configuration unavailable.');
  return (await response.json()).firstProject;
}

async function readCreator({ ethers, config, wallet, projectKeys }) {
  const provider = new ethers.JsonRpcProvider(BASE_RPC, 8453, { staticNetwork: true });
  try {
    const tokens = await creatorTokens({ ethers, provider, config, wallet, projectKeys });
    const listings = tokens.length ? await activeListings({ ethers, provider, config, wallet, tokenIds: tokens.map(t => t.tokenId) }) : [];
    return { tokens, listings };
  } finally { provider.destroy(); }
}

// One handler for every list/delist control inside `root` (project panel or ✨ For You).
function wireSaleControls(root, ctx) {
  const ethers = window.ethers;
  const changed = blockNumber => { window.dispatchEvent(new CustomEvent('decentcanopy:listings-changed', { detail: { wallet: ctx.issuer || ctx.owner, seller:ctx.owner, blockNumber } })); ctx.after(); };
  root.addEventListener('submit', event => {
    const form = event.target.closest('[data-list-held]');
    if (!form) return;
    event.preventDefault();
    const status = form.querySelector('[data-list-status]'), button = form.querySelector('button[type="submit"]');
    void (async () => {
      button.disabled = true;
      try {
        const quantity = listQuantity(form.quantity.value, form.dataset.held), unitPrice = priceUnits(ethers, form.price.value);
        const sale = await listHeld({ config: ctx.config, owner: ctx.owner, tokenId: form.dataset.listHeld, quantity, unitPrice, notice: text => { status.textContent = text; } });
        status.innerHTML = `✓ Listed ${quantity} · offer #${sale.id} · ${receipt(sale.hash)}`;
        if (ctx.issuer && ctx.projectKey) {
          const a = document.createElement('a'), url = new URL(location.pathname, location.origin);
          url.search = new URLSearchParams({ canopy: 'creators', view: '1', entity: `decent-project:${ctx.issuer.toLowerCase()}:${ctx.projectKey}`,
            focus: '1', details: '1', holderOffer: sale.id, seller: ctx.owner });
          a.href = url.href; a.className = 'list-held-link'; a.textContent = 'Open this exact offer ↗'; status.append(' · ', a);
        }
        changed(sale.blockNumber);
      } catch (error) {
        status.textContent = error?.shortMessage || error?.message || 'Listing failed.';
        button.disabled = false;
      }
    })();
  });
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-delist]');
    if (!button || button.disabled) return;
    const status = button.parentElement.querySelector('[data-list-status]');
    void (async () => {
      button.disabled = true;
      try {
        const tx = await delistListing({ config: ctx.config, owner: ctx.owner, listingId: button.dataset.delist, notice: text => { status.textContent = text; } });
        status.innerHTML = `✓ Delisted · back in your wallet · ${receipt(tx.hash)}`;
        changed(tx.blockNumber);
      } catch (error) {
        status.textContent = error?.shortMessage || error?.message || 'Delisting failed.';
        button.disabled = false;
      }
    })();
  });
}

// Any holder may sell. The control reads the connected wallet, not the issuer's stock.
export function holderControls(tokenId, issuer, refresh, projectKey) {
  const details = document.createElement('div'), label = document.createElement('button'), body = document.createElement('div');
  details.className = 'edition-sell'; label.type = 'button'; label.className = 'toolbar-btn';
  label.textContent = 'List for sale'; label.setAttribute('aria-expanded','false');
  body.hidden = true; details.append(label, body);
  let reading = false;
  label.onclick = async () => {
    body.hidden = !body.hidden; label.setAttribute('aria-expanded', String(!body.hidden));
    if (body.hidden || reading) return;
    const owner = window.decentCanopyWallet?.address?.toLowerCase();
    if (!owner || window.decentCanopyWallet?.chainId !== 8453) { body.textContent = 'Connect your holding wallet on Base to list copies.'; return; }
    reading = true; body.textContent = 'Checking your wallet and listings…';
    try {
      const eth = window.ethers, config = await saleConfig(), provider = new eth.BrowserProvider(walletProvider(), 'any');
      let held, listings, creator, fee, royalty;
      try {
        if ((await provider.getNetwork()).chainId !== 8453n || window.decentCanopyWallet?.address?.toLowerCase() !== owner) throw Error('Reconnect the selling wallet on Base.');
        const nft = new eth.Contract(config.collectionAddress, [...NFT_ABI, 'function royaltyInfo(uint256,uint256) view returns(address,uint256)'], provider);
        const market = new eth.Contract(config.listingsAddress, LISTING_ABI, provider);
        [held, listings] = await Promise.all([
          nft.balanceOf(owner, tokenId),
          activeListings({ ethers: eth, config, provider, wallet: owner, tokenIds: [tokenId] })]);
        if (held) {
          const minter = new eth.Contract(config.minterAddress, MINTER_ABI, provider);
          creator = await minter.productCreator(tokenId);
          if (creator === eth.ZeroAddress) creator = await market.verifiedCreator(config.collectionAddress, tokenId);
          const primary = creator.toLowerCase() === owner;
          const [rate, [receiver, bps]] = await Promise.all([primary ? market.creatorSaleFeeBps() : market.resaleFeeBps(), nft.royaltyInfo(tokenId, 10000)]);
          if (creator !== eth.ZeroAddress && receiver.toLowerCase() === creator.toLowerCase() && rate + (primary ? 0n : bps) <= 1000n) {
            fee = rate; royalty = primary ? 0n : bps;
          }
        }
      } finally { provider.destroy(); }
      const controls = document.createElement('div');
      controls.innerHTML = listings.map(l => listedCard(l, eth)).join('') + (held > 0n
        ? fee !== undefined ? heldCard({ tokenId, held }, true) : '<small>Resale terms are not verified for this edition.</small>' : '');
      if (!controls.childElementCount) controls.textContent = 'No copies in this wallet or listed by it.';
      body.replaceChildren(controls);
      controls.querySelector('button[type=submit]')?.replaceChildren('Confirm listing');
      controls.querySelector('form')?.addEventListener('input', ({currentTarget:form}) => {
        const status = form.querySelector('[data-list-status]');
        try {
          const qty = listQuantity(form.quantity.value,held), price = priceUnits(eth, form.price.value) * qty;
          const agency = price * fee / 10000n, artist = price * royalty / 10000n;
          const fmt = n => eth.formatUnits(n, 6);
          status.textContent = `If ${qty} sell together: you ${fmt(price-agency-artist)} · creator royalty ${fmt(artist)} · Agency ${fmt(agency)} USDC. Gas extra.`;
        } catch (error) { status.textContent = error.message; }
      });
      wireSaleControls(controls, { config, owner, issuer: creator || issuer, projectKey, after: () => {
        if (refresh && !projectKey) setTimeout(refresh, 4500);
      } });
    } catch (error) { body.textContent = error.shortMessage || error.message; }
    finally { reading = false; }
  };
  return details;
}

export async function mountListHeld(target, { wallet, projectKey, onListed = () => {} }) {
  const owner = wallet.toLowerCase(), ethers = window.ethers;
  if (!target || !ethers || window.decentCanopyWallet?.address?.toLowerCase() !== owner) return;
  const config = await saleConfig();
  const { tokens, listings } = await readCreator({ ethers, config, wallet: owner, projectKeys: [projectKey] });
  if (!target.isConnected) return;
  target.innerHTML = listings.map(l => listedCard(l, ethers)).join('') + tokens.filter(t => t.held > 0n).map(heldCard).join('');
  wireSaleControls(target, { config, owner, after: onListed });
}

// ✨ For You: a one-time nudge when a creator holds editions with nothing on sale (e.g. minted with For sale 0).
const dismissKey = me => `decentcanopy:list-nudge-dismissed:${me}`;
const dismissedFor = me => { try { return new Set(JSON.parse(localStorage.getItem(dismissKey(me)) || '[]')); } catch { return new Set(); } };

export function nudgeCard(t, projectName) {
  return `<article class="cc-card list-nudge" data-list-nudge="${t.tokenId}"><div class="cc-card-head"><span aria-hidden="true">🏷</span>
    <strong>Put ${esc(projectName)} Supporters on sale</strong></div>
    <p>Your series #${t.tokenId} is minted, but none are for sale yet. Listing some funds your project.</p>
    ${heldCard(t)}
    <p class="fp-muted">📍 Next time: your project panel → Supporters → 🏷 List for sale.</p>
    <button type="button" class="mint-quiet" data-list-nudge-dismiss="${t.tokenId}">Not now</button></article>`;
}

export function mountListNudge({ win = window, doc = document } = {}) {
  const store = win.DecentForYouItems ||= new Map();
  let config = null, reading = 0;
  const publish = items => { store.set('list-nudge', items); win.dispatchEvent(new win.CustomEvent('decentcanopy:for-you-items')); };
  async function refresh() {
    const me = String(win.decentCanopyWallet?.address || '').toLowerCase(), run = ++reading;
    if (!/^0x[0-9a-f]{40}$/.test(me) || !win.ethers) return publish([]);
    try {
      config ||= await saleConfig();
      const index = await (await fetch('data/decent-creators.json', { signal: AbortSignal.timeout(15000) })).json();
      const projects = (index.creators || []).find(c => String(c.record?.wallet || '').toLowerCase() === me)?.record?.projects || [];
      const keys = projects.map(p => p.key).filter(k => /^[a-zA-Z0-9_-]{1,50}$/.test(k || ''));
      if (!keys.length) return publish([]);
      const { tokens, listings } = await readCreator({ ethers: win.ethers, config, wallet: me, projectKeys: keys });
      if (run !== reading) return;
      publish(unlistedHeld(tokens, listings, dismissedFor(me)).map(t => ({ wallet: me, key: `list-nudge:${me}:${t.tokenId}`,
        html: nudgeCard(t, projects.find(p => p.key === t.projectKey)?.name || 'your project'), ping: '🏷 Your Supporters are ready to list ✨' })));
    } catch (error) { console.warn('[Canopy list nudge]', error); }
  }
  const forYou = doc.getElementById('canopy-for-you');
  if (forYou) {
    wireSaleControls(forYou, { get config() { return config; }, get owner() { return String(win.decentCanopyWallet?.address || '').toLowerCase(); },
      after: () => win.setTimeout(refresh, 4000) });
    forYou.addEventListener('click', event => {
      const id = event.target.closest('[data-list-nudge-dismiss]')?.dataset.listNudgeDismiss, me = String(win.decentCanopyWallet?.address || '').toLowerCase();
      if (!id || !me) return;
      try { localStorage.setItem(dismissKey(me), JSON.stringify([...dismissedFor(me), id].slice(-50))); } catch {}
      void refresh();
    });
  }
  win.addEventListener('decentcanopy:wallet-change', () => void refresh());
  win.addEventListener('decentcanopy:listings-changed', () => win.setTimeout(refresh, 4000));
  void refresh();
  return { refresh };
}
