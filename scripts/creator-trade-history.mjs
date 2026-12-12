import { NFT, ADDR } from './creator-history-index.mjs';
import { releaseHints, recentWindow, indexedHints, verifyPage } from './creator-history-reader.mjs';
import { payment } from './creator-history-proofs.mjs';
import { CREATOR_USDC } from './vendor/market/supporter-listings.mjs';

const PAGE = 12;
function el(tag, text) {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (tag === 'button') e.type = 'button';
  return e;
}
function link(label, href) {
  const a = el('a', label); a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
}
const short = a => `${a.slice(0, 6)}…${a.slice(-4)}`;
const addressLink = (role, a) => link(`${role} ${short(a)}`, `https://basescan.org/address/${a}`);
const receiptLink = t => link('Receipt ↗', `https://basescan.org/tx/${t.tx}#eventlog`);
function projectLink(token) {
  const repo = token?.projects?.length === 1 && token.projects[0].repo;
  return typeof repo === 'string' && /^[\w.-]+\/[\w.-]+$/.test(repo) && !repo.includes('..')
    ? link('Project ↗', `https://github.com/${repo}`) : null;
}
const labels = {
  mint: 'Minted', burn: 'Burned', deposit: 'Moved to escrow', withdrawal: 'Received from escrow',
  self: 'Self-transfer',
};
export function activityTitle(t, wallet) {
  if (t.kind === 'purchase') return t.seller === wallet && t.buyer === wallet ? 'Self-purchase' : t.seller === wallet ? 'Sold' : 'Bought';
  if (['mint-gift', 'gift'].includes(t.kind)) return (t.kind === 'mint-gift' ? 'Mint gift' : 'Gift') + (t.giver === wallet ? ' sent' : ' received');
  return labels[t.kind] || (t.from === wallet ? 'Sent' : 'Received');
}
const notes = {
  mint: 'Issued, not a purchase.', deposit: 'Custody transfer; not a sale.',
  withdrawal: 'Escrow delivery; purchase not verified.', transfer: 'Gift or private exchange possible; price unknown.',
};
function rowView(t, wallet, token, eth) {
  const li = el('li'), title = el('strong', `${activityTitle(t, wallet)} · ${token?.name || `Edition #${t.tokenId}`}`);
  const date = new Date(t.timestamp * 1000).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  const details = el('small', [`${t.quantity} × #${t.tokenId}`, t.batch ? 'Batch transfer' : 'Single transfer', date].join(' · '));
  const links = el('div'), project = projectLink(token); links.append(receiptLink(t)); if (project) links.append(project);
  li.append(title, details);
  if (t.kind === 'purchase') {
    li.append(el('span', payment(t, eth)));
    if (t.split && (t.asset === CREATOR_USDC.toLowerCase() || t.asset === eth.ZeroAddress)) {
      const native = t.asset === eth.ZeroAddress, fmt = units => eth.formatUnits(units, native ? 18 : 6).replace(/\.0$/, '');
      li.append(el('small', `Credited: seller ${fmt(t.split.seller)} · creator royalty ${fmt(t.split.royalty)} · Agency ${fmt(t.split.agency)} ${native ? 'ETH' : 'USDC'}`));
    }
    if (t.seller) links.append(addressLink('Seller', t.seller));
    else li.append(el('small', 'Official escrow; individual seller not identified.'));
    links.append(addressLink('Buyer', t.buyer));
  } else {
    if (notes[t.kind]) li.append(el('small', notes[t.kind]));
    if (t.kind === 'gift' || t.kind === 'mint-gift') links.append(addressLink('Giver', t.giver), addressLink('Recipient', t.to));
    if (t.kind === 'transfer') links.append(t.from === wallet ? addressLink('To', t.to) : addressLink('From', t.from));
  }
  li.append(links); return li;
}

// Public creator wallet only. Never consult window.ethereum to discover history.
export async function mountHistory(container, node, data, observed) {
  const wallet = (node.creatorRecord?.wallet || node.wallet || node.address || '').toLowerCase(), eth = window.ethers;
  const box = el('section'); box.className = 'creator-history details-group'; box.dataset.creatorHistory = '';
  const status = el('p'); status.setAttribute('role', 'status');
  const timeline = el('ol');
  const filter = el('select'); filter.setAttribute('aria-label', 'Filter verified activity');
  for (const [value, label] of [['', 'Verified activity'], ['Bought', 'Buys'], ['Sold', 'Sales'], ['gift', 'Gifts'], ['transfer', 'Other transfers']]) {
    const opt = el('option', label); opt.value = value; filter.append(opt);
  }
  const filterNote = el('small');
  const more = el('button', 'Load more receipts'); more.hidden = true;
  box.append(el('h3', 'Buys, sales & transfers'), filter, filterNote, timeline, more, status);
  container.append(box);
  if (!ADDR.test(wallet) || !eth) { status.textContent = 'History unavailable: a public creator wallet and Base reader are required.'; return; }
  const tokens = data?.tokens || [];
  const byToken = new Map(tokens.filter(t => t.chainId === 8453 && t.contract.toLowerCase() === NFT).map(t => [t.tokenId, t]));
  const candidates = new Map(), checked = new Set(), retry = new Map(), activity = [];
  let lastFrom, windows = 0, archiveRead = false, seedRead = false, locked = false;
  const integrate = hints => { for (const h of hints) candidates.set(h.tx, h); };
  const remaining = () => [...candidates.values()].filter(h => !checked.has(h.tx)).sort((a,b) => b.block - a.block);
  const sortedRows = () => [...activity].sort((a,b) => b.block - a.block || b.index - a.index || a.part - b.part);
  function paintRows() {
    const rows = sortedRows().filter(t => !filter.value || activityTitle(t, wallet) === filter.value ||
      (filter.value === 'gift' && ['gift','mint-gift'].includes(t.kind)) ||
      (filter.value === 'transfer' && !['purchase','gift','mint-gift'].includes(t.kind)));
    const top = timeline.scrollTop;
    timeline.replaceChildren(...rows.map(t => rowView(t, wallet, byToken.get(t.tokenId), eth)));
    timeline.scrollTop = top;
    filterNote.textContent = filter.value && !rows.length ? 'No matches among the verified receipts shown.' : '';
  }
  filter.onchange = paintRows;
  const canScan = () => windows < 5 && lastFrom !== 0;
  async function load(initial = false) {
    if (locked || !box.isConnected) return;
    locked = more.disabled = true;
    status.textContent = 'Checking Base receipts…';
    let incomplete = false;
    async function discover(read) {
      try { await read(); }
      catch (err) { incomplete = true; console.warn('[Canopy receipt source]', err); }
    }
    const seed = async () => { integrate((await releaseHints(wallet)).hints); seedRead = true; };
    const scan = async () => {
      const result = await recentWindow(wallet, eth, lastFrom == null ? undefined : lastFrom - 1);
      integrate(result.hints); lastFrom = result.from; windows++;
    };
    try {
      if (initial) {
        await Promise.all([discover(seed), discover(scan)]);
      } else if (!remaining().length) {
        if (!seedRead) await discover(seed);
        // The optional explorer lookup only happens after a reader asks for more.
        if (!remaining().length && !archiveRead && box.isConnected) await discover(async () => {
          integrate(await indexedHints(wallet)); archiveRead = true;
        });
        if (!remaining().length && canScan() && box.isConnected) await discover(scan);
      }
      if (!box.isConnected) return;
      const fresh = remaining(), page = (fresh.length ? fresh : [...retry.values()]).slice(0, PAGE);
      let added = 0;
      if (page.length) {
        const result = await verifyPage(page, wallet, eth);
        if (!box.isConnected) return;
        for (const h of page) { checked.add(h.tx); retry.delete(h.tx); }
        for (const h of result.unavailable) retry.set(h.tx,h);
        activity.push(...result.rows); added = result.rows.length;
        observed?.(result.rows);
        incomplete ||= Boolean(result.unavailable.length || result.unresolved);
      }
      paintRows();
      status.textContent = incomplete ? 'Some receipts or sale details are unavailable.'
        : !activity.length ? 'No verified receipts in the sources checked.'
        : !added ? 'No new verified receipts in this batch.' : '';
    } catch (err) {
      console.warn('[Canopy receipts]', err);
      status.textContent = 'Receipts unavailable. Earlier results are unchanged.';
    } finally {
      locked = more.disabled = false;
      more.hidden = !remaining().length && !retry.size && seedRead && archiveRead && !canScan();
    }
  }
  more.onclick = () => load();
  await load(true);
}
