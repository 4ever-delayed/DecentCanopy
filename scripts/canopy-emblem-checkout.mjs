import market from './vendor/market/market-buy.mjs';
import { editionRain } from './edition-rain.mjs';
function makeCheckout() {
  const eth = globalThis.ethers;
  const rpcUrls = ['https://mainnet.base.org', 'https://base-rpc.publicnode.com'];
  const nftABI = ['function uri(uint256) view returns(string)', 'function balanceOf(address,uint256) view returns(uint256)'];
  const payABI = ['function balanceOf(address) view returns(uint256)', 'function allowance(address,address) view returns(uint256)', 'function approve(address,uint256) returns(bool)'];
  const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
  const refused = err => [err?.code, err?.info?.error?.code, err?.error?.code].some(x => Number(x) === 4001 || x === 'ACTION_REJECTED');
  const format = value => `${eth.formatUnits(value, 6).replace(/\.0$/, '')} USDC`;
  class OfferUnavailable extends Error {}

  function edition(item) {
    if (!eth) throw new Error('Checkout tools did not load. Reload Canopy and try again.');
    const url = new URL(item.url);
    if (url.origin !== 'https://thejollylama.github.io' || url.pathname !== '/DecentMarket/supporter/buy.html' ||
        !url.searchParams.has('priceUSDC') || !/^\d+$/.test(item.tokenId) || !/^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(item.cid)) {
      throw new OfferUnavailable('This emblem has no verified Supporter listing.');
    }
    return { id: market.parseMarketPurchase(url.search), tokenId: item.tokenId,
      cid: item.cid, price: BigInt(market.parseSupporterPrice(url.search)) };
  }
  const checkURI = (uri, cid) => {
    if (uri !== `ipfs://${cid}` && uri !== `https://ipfs.io/ipfs/${cid}`) throw new OfferUnavailable('The edition metadata changed. Buying is paused for this emblem.');
  };
  async function inspect(p, provider) {
    const { DNFT, ESCROW, USDC } = market.BASE;
    if (BigInt(await provider.send('eth_chainId', [])) !== 8453n) throw new Error('The listing reader is not on Base.');
    const escrow = new eth.Contract(ESCROW, market.MARKET_ESCROW_ABI, provider), nft = new eth.Contract(DNFT, nftABI, provider);
    const at = { blockTag: await provider.getBlockNumber() };
    const [raw, paused, stock, uri] = await Promise.all([
      escrow.listings(p.id, at), escrow.paused(at), nft.balanceOf(ESCROW, p.tokenId, at), nft.uri(p.tokenId, at),
    ]);
    if (paused) throw new OfferUnavailable('Supporter sales are paused.');
    if (!raw.active || raw.available < 1n) throw new OfferUnavailable('This edition is no longer for sale.');
    if (stock < raw.available) throw new OfferUnavailable('The escrow cannot cover this listing. Buying is paused.');
    checkURI(uri, p.cid);
    if (!same(raw.nftContract, DNFT) || raw.tokenId !== BigInt(p.tokenId) || raw.priceETH !== 0n ||
        !same(raw.priceToken, USDC) || raw.priceAmount !== p.price) throw new OfferUnavailable('This listing no longer matches the edition or price. No purchase is available here.');
    return { id: p.id, nftContract: DNFT, tokenId: p.tokenId, priceETH: 0n, priceToken: USDC, priceAmount: raw.priceAmount,
      available: raw.available, tokenInfo: { decimals: 6, symbol: 'USDC' }, purchasable: true };
  }
  async function quote(p) {
    const failures = [];
    for (const url of rpcUrls) {
      const req = new eth.FetchRequest(url); req.timeout = 6000; req.retryFunc = () => false;
      const provider = new eth.JsonRpcProvider(req, 8453, { staticNetwork: true, batchMaxCount: 5 });
      try { return await inspect(p, provider); }
      catch (err) { if (err instanceof OfferUnavailable) throw err; failures.push(err); }
      finally { provider.destroy(); }
    }
    console.warn('[Canopy listing read]', failures);
    throw new Error('Base could not verify the price and stock. Try again before buying.');
  }

  let announced;
  window.addEventListener('eip6963:announceProvider', e => {
    if (e.detail?.info?.rdns === 'io.metamask' && e.detail.provider?.request) announced = e.detail.provider;
  });
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  function metamask() {
    const legacy = window.ethereum;
    return announced || (legacy?.providers || [legacy]).find(p => p?.isMetaMask && p.request && !p.isRabby && !p.isBraveWallet && !p.isCoinbaseWallet);
  }
  async function walletState(raw) {
    const [accounts, chain] = await Promise.all([raw.request({ method: 'eth_accounts' }), raw.request({ method: 'eth_chainId' })]);
    return { account: accounts?.[0], base: BigInt(chain) === 8453n };
  }
  async function connect(raw, active) {
    const guard = () => { if (!active() || metamask() !== raw) throw new Error('Wallet connection was interrupted.'); };
    guard();
    const authorized = await raw.request({ method: 'eth_accounts' });
    const [account] = authorized.length ? authorized : await raw.request({ method: 'eth_requestAccounts' });
    if (!eth.isAddress(account)) throw new Error('MetaMask did not return an account.');
    if (!(await walletState(raw)).base) {
      const switchBase = () => { guard(); return raw.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x2105' }] }); };
      try { await switchBase(); } catch (err) {
        if (Number(err.code ?? err.data?.originalError?.code) !== 4902) throw err;
        guard();
        await raw.request({ method: 'wallet_addEthereumChain', params: [{ chainId: '0x2105', chainName: 'Base',
          nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [rpcUrls[0]], blockExplorerUrls: ['https://basescan.org'] }] });
        await switchBase();
      }
    }
    const current = await walletState(raw);
    if (!current.base || !same(current.account, account)) throw new Error('Wallet account or network changed. Review again.');
    return account;
  }

  async function buy(p, listing, raw, account, active, status, sent, sending, quantity, onConfirmed) {
    const { DNFT, ESCROW, USDC } = market.BASE;
    let changed = false;
    const onChange = () => { changed = true; };
    raw.on?.('accountsChanged', onChange); raw.on?.('chainChanged', onChange);
    const guard = async () => {
      const state = await walletState(raw);
      if (changed || !active() || metamask() !== raw || !state.base || !same(state.account, account)) {
        throw new Error('Checkout closed or wallet changed. No further request will be sent.');
      }
    };
    const provider = new eth.BrowserProvider(raw, 'any', { cacheTimeout: -1 });
    try {
      await guard();
      const signer = await provider.getSigner(account);
      if (!same(await signer.getAddress(), account)) throw new Error('The signer is not the account you reviewed.');
      const nft = new eth.Contract(DNFT, nftABI, provider);
      const escrow = new eth.Contract(ESCROW, market.MARKET_ESCROW_ABI, signer), token = new eth.Contract(USDC, payABI, signer);
      const beforeSend = async () => { checkURI(await nft.uri(p.tokenId), p.cid); await guard(); };
      // Keep Market's overlap, terms, allowance and Purchased-event checks; capture hashes before it waits for receipts.
      return await market.executeMarketPurchase({ listing, quantity, onConfirmed, method: 'token', provider, account, assertSession: guard, status,
        nftFor: () => nft,
        tokenFor: () => ({ balanceOf: token.balanceOf, allowance: token.allowance, approve: async (...args) => {
          await beforeSend();
          const tx = await token.approve(...args); sent('approval', tx.hash); return tx;
        } }),
        escrow: { listings: escrow.listings, paused: escrow.paused, nextListingId: escrow.nextListingId, interface: escrow.interface,
          purchaseWithToken: async (...args) => {
            const [balance, allowance] = await Promise.all([token.balanceOf(account), token.allowance(account, ESCROW)]);
            if (balance < p.price * quantity || allowance < p.price * quantity) throw new Error('USDC balance or spending approval changed. No purchase submitted.');
            await escrow.purchaseWithToken.estimateGas(...args);
            await beforeSend(); sending(true);
            let tx;
            try { tx = await escrow.purchaseWithToken(...args); }
            catch (err) {
              if (refused(err) || err.code === 'INSUFFICIENT_FUNDS' || err.action === 'estimateGas') sending(false);
              throw err;
            }
            sent('purchase', tx.hash); return tx;
          } },
      });
    } finally {
      raw.removeListener?.('accountsChanged', onChange); raw.removeListener?.('chainChanged', onChange); provider.destroy();
    }
  }

  const dialog = document.createElement('dialog');
  dialog.className = 'creator-start-offer';
  dialog.setAttribute('aria-labelledby', 'canopy-emblem-title');
  dialog.innerHTML = `<img data-offer="art" alt=""><small>Canopy · Supporter edition</small>
    <h2 id="canopy-emblem-title" data-offer="name" tabindex="-1"></h2>
    <p><span data-offer="count"></span> · <span data-offer="version"></span> · Base</p><strong data-offer="price"></strong>
    <p>Network fee paid in Base ETH</p><p role="status" data-offer="status"></p><div data-offer="receipts"></div>
    <button type="button" class="toolbar-btn" data-offer="action" hidden></button>
    <button type="button" class="toolbar-btn" data-offer="back"></button>`;
  document.body.append(dialog);
  const el = name => dialog.querySelector(`[data-offer="${name}"]`);
  const primary = el('action'), message = el('status'), receipts = el('receipts');
  const records = new Map();
  let current = null, busy = null, generation = 0;
  const isOpen = s => current === s && dialog.open && s.generation === generation;
  function update(s, text, label, action) {
    if (!isOpen(s)) return;
    message.textContent = text;
    primary.hidden = !label; primary.disabled = !action; primary.textContent = label || ''; primary.onclick = action || null;
  }
  function showReceipts(s) {
    if (!isOpen(s)) return;
    receipts.replaceChildren();
    for (const stage of ['approval', 'purchase']) {
      const hash = s.record?.[stage];
      if (!/^0x[\da-f]{64}$/i.test(hash || '')) continue;
      const a = document.createElement('a'); a.href = `https://basescan.org/tx/${hash}`; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = stage === 'approval' ? 'USDC approval ↗' : 'Purchase receipt ↗'; receipts.append(a);
    }
  }
  function terminal(s) {
    if (!s.record?.submitted && !s.record?.uncertain) return false;
    update(s, s.record.confirmed ? 'Purchase confirmed on Base. Thank you for supporting this project.' :
      'Check the receipt or MetaMask Activity before trying again. No additional purchase will be requested here.', null);
    showReceipts(s); return true;
  }
  function retry(s, err) {
    if (!isOpen(s) || terminal(s)) return;
    const text = refused(err) ? 'You declined the request in MetaMask.' : (err?.shortMessage || err?.message || 'Checkout is unavailable.');
    const note = s.record?.approval ? ' An approval may remain even without a purchase.' : '';
    update(s, text + note, 'Check listing again', () => load(s));
  }
  async function proceed(s, connecting) {
    if (!isOpen(s) || busy || terminal(s)) return;
    const raw = metamask();
    if (!raw) {
      update(s, location.protocol === 'file:' ? 'No MetaMask in this preview browser. A wallet-enabled browser is needed to buy.' :
        'Enable the MetaMask extension, or open this page in MetaMask’s mobile browser.', 'Check for MetaMask', () => load(s));
      return;
    }
    busy = s;
    try {
      if (connecting) {
        update(s, 'Connect to Base in MetaMask. Connecting does not buy anything.', 'Waiting for MetaMask…');
        s.account = await connect(raw, () => isOpen(s)); s.raw = raw;
        if (isOpen(s)) ready(s);
      } else {
        if (s.raw !== raw || (s.expectedBuyer && !same(s.expectedBuyer, s.account))) throw new Error('The selected wallet changed. Review the listing again.');
        update(s, 'Checking this edition on Base…', 'Checking…');
        const hash = await buy(s.p, s.listing, raw, s.account, () => isOpen(s),
          text => update(s, text, 'Purchase in progress…'), (stage, hash) => {
            s.record[stage] = hash; if (stage === 'purchase') s.record.submitted = true; showReceipts(s);
          }, flag => { s.record.uncertain = flag; }, s.quantity, receipt=>{s.record.blockNumber=receipt.blockNumber;});
        s.record.purchase = hash; s.record.confirmed = true; terminal(s);
        editionRain(dialog, s.item.icon);
        if (s.issuer) window.dispatchEvent(new CustomEvent('decentcanopy:listings-changed',{detail:{wallet:s.issuer,blockNumber:s.record.blockNumber}}));
        window.dispatchEvent(new CustomEvent('decentcanopy:purchase-confirmed',{detail:{creator:s.issuer,buyer:s.account,tokenId:s.item.tokenId}}));
      }
    } catch (err) { retry(s, err); }
    finally {
      busy = null;
      if (current && current !== s && dialog.open) load(current);
    }
  }
  function ready(s) {
    const connected = !!s.account;
    update(s, connected ? 'MetaMask will ask for a spending approval first if needed.' : 'Connect to review in MetaMask. Nothing is spent by connecting.',
      connected ? 'Buy in MetaMask' : 'Connect MetaMask', () => proceed(s, !connected));
  }
  async function load(s, direct = false) {
    if (!isOpen(s)) return;
    showReceipts(s);
    if (terminal(s)) return;
    if (busy) { update(s, 'Finish the open request in MetaMask first.', null); return; }
    update(s, 'Checking the edition and price on Base…', null); el('price').textContent = 'Checking price…';
    try {
      s.p = edition(s.item); s.listing = await quote(s.p);
      if (!isOpen(s)) return;
      if (s.listing.available < s.quantity) throw new OfferUnavailable('The listing no longer has the selected quantity.');
      el('price').textContent = `${format(s.listing.priceAmount * s.quantity)} total`;
      const raw = metamask(), state = raw && await walletState(raw);
      if (!isOpen(s)) return;
      if (state?.account && s.expectedBuyer && !same(s.expectedBuyer, state.account)) {
        throw new OfferUnavailable('Canopy and MetaMask have different accounts. Select the connected account and reopen the edition.');
      }
      s.raw = raw; s.account = state?.base && eth.isAddress(state.account) ? state.account : null;
      if (direct && s.account) await proceed(s, false);
      else if (direct && !raw) await proceed(s, true);
      else ready(s);
    } catch (err) {
      if (isOpen(s)) { el('price').textContent = 'Unavailable'; retry(s, err); }
    }
  }
  function open(item, trigger, backLabel = '← Back to my project', direct = false, quantity = '1', issuer) {
    if (dialog.open) return;
    if (!/^[1-9]\d{0,76}$/.test(quantity)) throw Error('Choose a positive whole quantity.');
    const record = records.get(item.url) || {};
    records.set(item.url, record);
    const s = { item, issuer, quantity: BigInt(quantity), record, trigger, expectedBuyer: window.decentCanopyWallet?.address, generation: ++generation }; current = s;
    el('count').textContent = `${quantity} × #${item.tokenId}`;
    dialog.classList.toggle('sale-wallet-progress', direct);
    el('back').textContent = backLabel;
    dialog.style.setProperty('--offer-accent', item.accent);
    el('art').src = item.icon; el('name').textContent = item.name; el('version').textContent = item.version;
    el('price').textContent = record.confirmed ? 'Purchased' : record.submitted || record.uncertain ? 'Purchase activity' : 'Checking price…';
    dialog.showModal(); el('name').focus({ preventScroll: true }); load(s, direct);
  }
  el('back').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    const trigger = current?.trigger; current = null; generation++; trigger?.focus({ preventScroll: true });
  });
  return open;
}
let checkout;
export function openEmblemOffer(item, trigger, backLabel, direct, quantity, issuer) { (checkout ||= makeCheckout())(item, trigger, backLabel, direct, quantity, issuer); }
