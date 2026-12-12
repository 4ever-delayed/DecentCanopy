import { projectEmblem } from './canopy-emblems.mjs';
import { editionRain } from './edition-rain.mjs';
import { loadPublishedCreator } from './published-creator.mjs';
import { SELLER_LISTINGS_ABI } from './vendor/market/supporter-listings.mjs';

const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
const base = Object.freeze({ chainId: 8453, collectionAddress: '0xe63EC9f8228720bAAC2fD528C0A6d06B3Dc5439B',
  minterAddress: '0x3E62Ef3E204799fFD658B37b32Ff8A359c0AF4aD', listingsAddress: '0x77a4D39E1926dB9870De6172aB8079c2CfA68946' });
export function officialEmblem(row) {
  const emblem = projectEmblem(row);
  return row.source === 'Official collection escrow' && same(row.market, '0x31b07b83e99A9bdF379bf40225b8A80d3804C89d') &&
    emblem && row.href === emblem.url && emblem;
}
export function projectBuyerSupported(row) {
  return row.source === 'Creator project listing' && same(row.minter, base.minterAddress) &&
    same(row.collection, base.collectionAddress) && same(row.market, base.listingsAddress);
}
export function matchesQuote(row, q, creator, ethers, quantity = '1') {
  if (!/^[1-9]\d{0,76}$/.test(quantity) || BigInt(quantity) > BigInt(row.quantity)) return false;
  return q.listingId === row.listingId && q.tokenId === row.tokenId && q.projectKey === row.projectKey &&
    same(q.seller, row.seller || creator) && same(q.payToken, row.payToken) && q.symbol === row.symbol && q.decimals === row.decimals &&
    q.quantity === quantity && q.priceUnits === row.priceUnits && ethers.parseUnits(q.total, q.decimals) === BigInt(row.priceUnits) * BigInt(quantity) &&
    (row.proceeds == null || [['proceeds','sellerProceeds'], ['royalty','royaltyAmount'], ['fee','platformFee']]
      .every(([raw, formatted]) => quantity === '1' ? ethers.parseUnits(q[formatted], q.decimals) === BigInt(row[raw]) : q[raw] === row[raw]));
}

// Reconciliation must remain available even when the last edition has sold
// out. A local journal is never rendered as an offer and cannot authorize a buy.
export function pendingCheckouts(creator) {
  const saved = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(`decentmarket:supporter-purchase:8453:${base.listingsAddress.toLowerCase()}:`) || key.includes(':receipt:')) continue;
      const s = JSON.parse(localStorage.getItem(key));
      if (s?.pending && s.version === 2 && same(s.creator, creator) && same(s.listings, base.listingsAddress) &&
        same(s.minter, base.minterAddress) && same(s.collection, base.collectionAddress)) saved.push(s);
    }
  } catch { /* Storage not available; the buyer will refuse to send without a journal. */ }
  return saved;
}

// Archived purchases only nominate IDs for the ordinary Base balance reader.
// Neither their quantity nor a journal entry is evidence of current ownership.
export function purchasedEditionIds(wallet, storage = localStorage) {
  const ids = new Set(), prefix = `decentmarket:supporter-purchase:8453:${base.listingsAddress.toLowerCase()}:${wallet}:`;
  for (const key of Object.keys(storage)) {
    if (!key.startsWith(prefix) || !key.includes(':receipt:')) continue;
    try {
      const s = JSON.parse(storage.getItem(key));
      if (s?.version === 2 && s.chainId === 8453 && same(s.buyer, wallet) && same(s.collection, base.collectionAddress) &&
          same(s.listings, base.listingsAddress) && /^0x[\da-f]{64}$/i.test(s.purchase?.hash) &&
          typeof s.tokenId === 'string' && /^(0|[1-9]\d{0,77})$/.test(s.tokenId) && BigInt(s.tokenId) < 2n ** 256n) ids.add(s.tokenId);
    } catch (error) { console.warn('[Canopy purchase discovery]', error); }
  }
  return [...ids];
}

// One Buy authorizes at most one exact approval followed by one purchase.
// Reconciliation of a previous operation is deliberately outside this sequence.
export async function buyOneEdition(client, progress) {
  const first = await client.execute({ progress });
  if (first.completed !== 'approve') return first;
  progress('purchase', 'checking');
  return client.execute({ purchaseOnly: true, progress });
}

function receiptLink(hash) {
  const a = document.createElement('a');
  a.href = `https://basescan.org/tx/${hash}`;
  a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'BaseScan receipt ↗';
  return a;
}

async function purchasedBalances(provider, id, buyer, result, tokenId) {
  const at = { blockTag: result.blockNumber }, eth = window.ethers;
  const market = new eth.Contract(base.listingsAddress, SELLER_LISTINGS_ABI, provider);
  const nft = new eth.Contract(base.collectionAddress, ['function balanceOf(address,uint256) view returns(uint256)'], provider);
  const listing = await market.getListing(id, at);
  if (!same(listing.collection, base.collectionAddress) || (tokenId && String(listing.tokenId) !== tokenId)) {
    throw new Error('Receipt block does not match the purchased edition.');
  }
  return { tokenId: String(listing.tokenId), stock: String(listing.active ? listing.quantity : 0n),
    owned: String(await nft.balanceOf(buyer, listing.tokenId, at)) };
}

export function openProjectCheckout(creator, row, trigger, pending = null, quantity = '1') {
  if (!pending && !projectBuyerSupported(row)) throw new Error('Unsupported project deployment');
  if (!pending && (!/^[1-9]\d{0,76}$/.test(quantity) || BigInt(quantity) > BigInt(row.quantity))) throw Error('Choose a whole number within the available stock.');
  if (document.querySelector('[data-project-checkout][open]')) return;
  const expectedBuyer = window.decentCanopyWallet?.address;
  const origin = trigger?.closest('.sale-gallery, [data-project-editions], .creator-editions, [data-creator-history]') || trigger?.parentElement;
  const panel = origin?.closest('#details-content');
  const dialog = document.createElement('dialog');
  dialog.dataset.projectCheckout = '';
  dialog.className = 'creator-sale-dialog project-buy-progress'; dialog.setAttribute('aria-labelledby', 'project-buy-title');
  dialog.innerHTML = `<div class="buy-sigil" aria-hidden="true">✦</div><small>Supporter edition · Base</small>
    <h2 tabindex="-1" id="project-buy-title">Supporting this project</h2><p data-summary></p>
    <ol class="buy-steps" aria-label="Purchase progress"><li>Check</li><li>Approve</li><li>Confirm</li><li>Receipt</li></ol>
    <p role="status" aria-live="polite"></p>
    <section data-recovery hidden><label>Pending transaction hash (if not saved)<input maxlength="66" autocomplete="off"></label>
      <button type="button" data-reconcile class="toolbar-btn">Verify receipt only</button></section>
    <button type="button" data-reset class="toolbar-btn" hidden>Discard previous unsubmitted quote</button>
    <button type="button" data-back class="toolbar-btn" hidden>Back to editions</button>`;
  const button = key => dialog.querySelector(`[data-${key}]`), status = dialog.querySelector('[role=status]');
  const recovery = button('recovery'), input = dialog.querySelector('input');
  const id = pending?.listingId || row.listingId, projectKey = pending?.projectKey || row.projectKey;
  if (pending) dialog.querySelector('h2').textContent = 'Reconcile an earlier wallet request';
  button('summary').textContent = pending ? `Listing #${id} · no new transaction can be sent here.` :
    `${row.title} · ${quantity} × #${row.tokenId} · ${window.ethers.formatUnits(BigInt(quantity) * BigInt(row.priceUnits), row.decimals)} ${row.symbol} total, plus Base gas.`;
  let busy = false, provider, client, buyer, raw, signer;
  function stage(index, message) {
    dialog.querySelectorAll('.buy-steps li').forEach((li, i) => {
      if (i === index) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    status.textContent = message;
  }
  function progress(step, phase) {
    if (phase === 'checking') stage(2, 'Approval confirmed. Rechecking your purchase…');
    else if (step === 'approve') stage(1, phase === 'wallet' ? 'Approve the exact amount in MetaMask.' : 'Waiting for Base to confirm the approval…');
    else stage(phase === 'wallet' ? 2 : 3, phase === 'wallet' ? 'Confirm your purchase in MetaMask.' : 'Purchase submitted. Verifying the Base receipt…');
  }
  async function check() {
    const [accounts, chain] = await Promise.all([raw.request({ method: 'eth_accounts' }), raw.request({ method: 'eth_chainId' })]);
    if (!dialog.open || (expectedBuyer && !same(expectedBuyer, buyer)) || !same(accounts[0], buyer) || BigInt(chain) !== 8453n || !same(await signer.getAddress(), buyer)) {
      throw new Error('Wallet or network changed. Close and review again on Base.');
    }
  }
  async function work(fn) {
    if (busy) return;
    busy = true; dialog.dataset.busy = 'true';
    button('back').hidden = button('reset').hidden = recovery.hidden = true;
    dialog.querySelectorAll('button,input').forEach(b => { b.disabled = true; });
    try { await fn(); }
    catch (err) {
      status.textContent = err.code === 'ACTION_REJECTED' || err.code === 4001
        ? 'Request declined in MetaMask. No purchase confirmed.' : err.shortMessage || err.message;
      try {
        const session = client?.read({ address: buyer }).session;
        if (session?.pending) showPending(session);
        else button('reset').hidden = !session || !!pending;
      } catch (error) { status.textContent += ` Purchase journal unavailable: ${error.message}. Do not resend.`; }
    }
    finally {
      busy = false; dialog.dataset.busy = 'false'; button('back').hidden = false;
      dialog.querySelectorAll('button,input').forEach(b => { b.disabled = false; });
    }
  }
  function showPending(session) {
    recovery.hidden = false;
    input.value ||= session.pending.hash || '';
    status.textContent += ' Check the saved transaction; do not send again.';
  }
  async function locked(fn) {
    if (!navigator.locks) throw new Error('This browser lacks cross-tab purchase locking; use DecentMarket.');
    return navigator.locks.request(`supporter-purchase:${base.listingsAddress.toLowerCase()}:${buyer.toLowerCase()}:${id}`,
      { ifAvailable: true }, lock => { if (!lock) throw new Error('Another tab is checking this purchase'); return fn(); });
  }
  async function result(r) {
    if (r.completed !== 'purchase') {
      recovery.hidden = true;
      status.textContent = r.completed === 'approve' ? 'Approval verified. No purchase was sent. Return to the edition to buy.' :
        r.reverted ? 'Transaction reverted. No purchase completed.' : r.pending ? 'Waiting for two Base confirmations.' : 'No purchase submitted.';
      if (r.pending) showPending(client.read({ address: buyer }).session);
      return;
    }
    const quantity = r.quantity;
    let balances;
    try { balances = await purchasedBalances(provider, id, buyer, r, row?.tokenId); }
    catch (error) { console.warn('[Canopy post-purchase balances]', error); }
    const edition = balances?.tokenId || row?.tokenId;
    const label = edition ? `edition #${edition}` : `listing #${id}`;
    const message = `✓ Bought ${quantity} × ${label}.`;
    const account = window.decentCanopyWallet?.address;
    const holdings = balances ? `${balances.stock} available · ${account && !same(account, buyer) ? 'Buyer wallet' : 'In your wallet'}: ${balances.owned}` :
      'Stock and wallet balance could not be refreshed.';
    dialog.close();
    window.dispatchEvent(new CustomEvent('decentcanopy:listings-changed', { detail: { wallet: creator, seller:row?.seller || pending?.seller, blockNumber: r.blockNumber } }));
    window.dispatchEvent(new CustomEvent('decentcanopy:purchase-confirmed', { detail: { creator, projectKey, buyer, seller:row?.seller || pending?.seller, tokenId:edition, listingId: id } }));
    const host = origin?.isConnected ? origin : panel?.querySelector('[data-project-editions]') || panel || document.body;
    const receipt = document.createElement('section');
    receipt.className = 'buy-receipt'; receipt.tabIndex = -1; receipt.setAttribute('role', 'status');
    receipt.textContent = `${message} ${holdings} · Block ${r.blockNumber} · `;
    receipt.append(receiptLink(r.hash)); host.querySelector('.buy-receipt')?.remove(); host.append(receipt);
    const toast = document.createElement('aside');
    toast.className = 'buy-receipt-toast'; toast.setAttribute('role', 'status');
    const asset = same(r.payToken, window.ethers.ZeroAddress) ? 'ETH' : 'USDC';
    const paid = window.ethers.formatUnits(r.totalPaid, asset === 'ETH' ? 18 : 6).replace(/\.0$/, '');
    toast.textContent = `${message} ${paid} ${asset} · Base block ${r.blockNumber} · `;
    toast.append(receiptLink(r.hash)); (host.closest('dialog[open]') || document.body).append(toast);
    editionRain(toast.parentElement, row?.pictures?.[0]?.url);
    setTimeout(() => toast.remove(), 8500);
    receipt.focus({ preventScroll: true });
  }
  async function connect() {
    const legacy = window.ethereum;
    raw = (legacy?.providers || [legacy]).find(p => p?.isMetaMask && !p.isRabby && !p.isBraveWallet && !p.isCoinbaseWallet);
    if (!raw) throw new Error('Enable MetaMask or open this page in its mobile browser.');
    if (!navigator.locks) throw new Error('Use a browser with cross-tab purchase locking.');
    const accounts = await raw.request({ method: 'eth_accounts' });
    const [address] = accounts.length ? accounts : await raw.request({ method: 'eth_requestAccounts' });
    if (!window.ethers.isAddress(address)) throw new Error('Select your buyer account in MetaMask and retry.');
    if (BigInt(await raw.request({ method: 'eth_chainId' })) !== 8453n) {
      stage(0, 'Switch to Base in MetaMask.');
      await raw.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x2105' }] });
    }
    if (pending && !same(pending.buyer, address)) throw new Error('Select the original buyer wallet to reconcile.');
    const { SupporterPurchase } = await import('./vendor/market/supporter-purchase.mjs');
    provider = new window.ethers.BrowserProvider(raw, 'any', { cacheTimeout: -1 });
    signer = await provider.getSigner(address);
    buyer = address;
    client = new SupporterPurchase({ config: base, creator, projectKey, listingId: id, quantity: pending?.quantity || quantity }, {
      provider, storage: localStorage, getWallet: async () => ({ address: buyer, signer, check }),
      confirm: q => {
        if (pending || !matchesQuote(row, q, creator, window.ethers, quantity)) throw new Error('Edition, quantity, asset or price changed. Close and refresh the offer.');
        return true; // Buy authorizes only this listing, quantity and aggregate price.
      },
    });
    await check();
  }
  async function start() {
    stage(0, 'Connecting to MetaMask on Base…');
    await connect();
    await locked(async () => {
      const session = client.read({ address: buyer }).session;
      if (pending || session?.pending) {
        if (!session?.pending) throw new Error('This request has already been resolved. No transaction was sent.');
        stage(3, 'Checking the earlier wallet request.'); showPending(session);
        if (session.pending.hash) await result(await client.reconcile());
        return;
      }
      stage(0, 'Checking the edition, price and available stock…');
      const { record } = await loadPublishedCreator(creator);
      if (!record.projects.some(p => p.key === projectKey)) throw new Error('Project is no longer in the current signed publication.');
      await result(await buyOneEdition(client, progress));
    });
  }
  button('reconcile').onclick = () => work(async () => {
    stage(3, 'Verifying the receipt on Base…');
    await result(await locked(() => client.reconcile(input.value.trim() || undefined)));
  });
  button('reset').onclick = () => work(async () => {
    await locked(() => client.reset()); status.textContent = 'Quote archived. Existing token allowances are unchanged.';
  });
  dialog.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
  button('back').onclick = () => dialog.close();
  dialog.addEventListener('close', () => { provider?.destroy(); dialog.remove(); if (trigger?.isConnected && !origin?.querySelector('.buy-receipt:focus')) trigger.focus(); }, { once: true });
  document.body.append(dialog); dialog.showModal();
  void work(start);
}
