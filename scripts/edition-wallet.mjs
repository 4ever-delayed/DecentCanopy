import { NFT } from './supporter-connections.mjs';
import { walletProvider } from './canopy-wallet.mjs';

let scheduled = false, generation = 0;
const cache = new Map();
const account = () => window.decentCanopyWallet?.chainId === 8453 && window.decentCanopyWallet.address?.toLowerCase();

export function ownedBadge(parent, collection, tokenId) {
  if (collection?.toLowerCase() !== NFT || !/^\d+$/.test(tokenId)) return;
  const badge = document.createElement('b');
  badge.className = 'edition-owned-count'; badge.dataset.ownedId = tokenId; badge.hidden = true;
  parent.append(badge); schedule();
}

function schedule() {
  if (!scheduled) { scheduled = true; requestAnimationFrame(() => { scheduled = false; void refresh(); }); }
}
async function refresh() {
  const me = account(), run = generation;
  const badges = [...document.querySelectorAll('[data-owned-id]')];
  const raw = walletProvider();
  if (!me || !raw || !badges.length) return;
  const ids = [...new Set(badges.map(b => b.dataset.ownedId))].filter(id => !cache.has(id));
  if (ids.length) {
    try {
      const eth = window.ethers, provider = new eth.BrowserProvider(raw, 'any');
      try {
        if ((await provider.getNetwork()).chainId !== 8453n) return;
        const nft = new eth.Contract(NFT, ['function balanceOfBatch(address[],uint256[]) view returns(uint256[])'], provider);
        const balances = await nft.balanceOfBatch(ids.map(() => me), ids);
        if (account() !== me || generation !== run || balances.length !== ids.length) return;
        ids.forEach((id, i) => cache.set(id, balances[i]));
      } finally { provider.destroy(); }
    } catch (error) { console.warn('[Canopy connected edition counts]', error); }
  }
  if (account() !== me || generation !== run) return;
  for (const badge of badges) {
    const n = cache.get(badge.dataset.ownedId);
    badge.hidden = !n; if (!n) continue;
    badge.textContent = String(n); badge.title = `In your wallet: ${n}`;
    badge.setAttribute('aria-label', badge.title);
  }
}
function invalidate() {
  generation++; cache.clear();
  for (const b of document.querySelectorAll('[data-owned-id]')) b.hidden = true;
  schedule();
}
if (typeof window !== 'undefined') {
  for (const name of ['wallet-change', 'purchase-confirmed', 'listings-changed']) window.addEventListener(`decentcanopy:${name}`, invalidate);
  window.addEventListener('focus', invalidate);
}
