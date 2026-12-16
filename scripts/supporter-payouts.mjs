import { CREATOR_USDC } from './vendor/market/supporter-listings.mjs';
import { SELLER } from './supporter-connections.mjs';
import { walletProvider } from './canopy-wallet.mjs';
import { recentWindow, verifyPage, withBase } from './creator-history-reader.mjs';

export const NATIVE = '0x0000000000000000000000000000000000000000';
export const PAYOUT_ABI = ['function owed(address,address) view returns(uint256)', 'function withdrawFor(address,address)',
  'event Credited(address indexed account,address indexed token,uint256 amount)', 'event Withdrawn(address indexed account,address indexed token,uint256 amount)'];
const money = (eth, n, token) => `${eth.formatUnits(n, token === NATIVE ? 18 : 6).replace(/\.0$/, '')} ${token === NATIVE ? 'ETH' : 'USDC'}`;

export function mountSaleInbox({ win = window, doc = document } = {}) {
  const dialog = doc.getElementById('canopy-for-you'), store = win.DecentForYouItems ||= new Map();
  const viewer = () => win.decentCanopyWallet?.chainId === 8453 && win.decentCanopyWallet.address?.toLowerCase();
  let generation = 0, pending = false;
  const publish = items => { store.set('sale-proceeds', items); win.dispatchEvent(new win.CustomEvent('decentcanopy:for-you-items')); };
  async function refresh() {
    const me = viewer(), eth = win.ethers, run = ++generation;
    if (!eth?.isAddress(me)) return publish([]);
    const items = [];
    try {
      const amounts = await withBase(eth, provider => {
        const market = new eth.Contract(SELLER, PAYOUT_ABI, provider);
        return Promise.all([CREATOR_USDC, NATIVE].map(token => market.owed(me, token)));
      });
      for (const [i, amount] of amounts.entries()) if (amount > 0n) {
        const token = [CREATOR_USDC, NATIVE][i], value = money(eth, amount, token);
        items.push({ wallet: me, key: `proceeds:${me}:${token}:${amount}`, ping: 'Sale proceeds ready',
          html: `<article class="cc-card"><strong>Sale proceeds · ${value}</strong><p>Credited on Base, not yet in your wallet. You can withdraw without waiting for sponsored delivery.</p>
            <button type="button" class="toolbar-btn" data-payout="${token}" data-payee="${me}">Withdraw ${value}</button><small role="status"></small></article>` });
      }
    } catch (error) { console.warn('[Canopy sale credits]', error);
      items.push({ wallet: me, key: `proceeds-unavailable:${me}`, html: '<p>Sale proceeds could not be checked. Reopen For You to retry.</p>' }); }
    if (run !== generation || me !== viewer()) return;
    publish([...items]);
    try {
      const { hints } = await recentWindow(me, eth);
      const { rows } = await verifyPage(hints.sort((a,b) => b.block-a.block).slice(0,12), me, eth);
      for (const t of rows.filter(t => t.kind === 'purchase' && t.seller === me && t.split)) {
        items.push({ wallet: me, key: `sale:${t.tx}:${t.index}`, ping: 'You sold a Supporter edition',
          html: `<article class="cc-card"><strong>You sold ${t.quantity} × Supporter #${t.tokenId}</strong><p>Your share: ${money(eth,t.split.seller,t.asset)} · creator royalty: ${money(eth,t.split.royalty,t.asset)}.</p>
            <a class="list-held-link" href="https://basescan.org/tx/${t.tx}#eventlog" target="_blank" rel="noopener">Sale receipt ↗</a></article>` });
      }
      if (run === generation && me === viewer()) publish(items);
    } catch (error) { console.warn('[Canopy sale inbox]', error); }
  }
  dialog?.addEventListener('click', async event => {
    const b = event.target.closest('[data-payout]');
    if (!b || pending) return;
    const me = b.dataset.payee, token = b.dataset.payout, eth = win.ethers, status = b.nextElementSibling;
    let provider;
    pending = b.disabled = true;
    try {
      if (viewer() !== me || ![CREATOR_USDC,NATIVE].includes(token)) throw Error('Reconnect the recipient on Base.');
      provider = new eth.BrowserProvider(walletProvider(win), 'any');
      const signer = await provider.getSigner(me);
      if ((await provider.getNetwork()).chainId !== 8453n || (await signer.getAddress()).toLowerCase() !== me) throw Error('Select the recipient on Base.');
      const market = new eth.Contract(SELLER, PAYOUT_ABI, signer);
      if (!await market.owed(me, token)) { status.textContent = 'Already released.'; await refresh(); return; }
      status.textContent = 'Confirm delivery to your wallet…';
      const tx = await market.withdrawFor(me, token);
      status.textContent = `Submitted ${tx.hash}. Checking Base…`; await tx.wait(2);
      await refresh();
    } catch (error) { status.textContent = error.shortMessage || error.message; }
    finally { provider?.destroy(); pending = b.disabled = false; }
  });
  dialog?.addEventListener('toggle', () => { if (dialog.open && !pending) void refresh(); });
  win.addEventListener('decentcanopy:wallet-change', () => { publish([]); void refresh(); });
  void refresh();
}
