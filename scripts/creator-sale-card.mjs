import { editionProjectId, projectEmblem } from './canopy-emblems.mjs';
import { officialEmblem, projectBuyerSupported, openProjectCheckout } from './creator-sale-checkout.mjs';
import { ownedBadge } from './edition-wallet.mjs';
import { holderControls } from './supporter-list-held.mjs';
import { shareEdition } from './edition-share.mjs';
import { economicsButton } from './supporter-economics.mjs';

export function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  if (tag === 'button') el.type = 'button';
  return el;
}
export const listingKey = row => `${row.market.toLowerCase()}:${row.listingId}:${row.tokenId}`;

export function appendEditionImage(parent, urls, label, fallback, lazy = false) {
  const sources = [...new Set(urls.filter(Boolean).flatMap(url => url.startsWith('https://ipfs.io/ipfs/')
    ? [url.replace('https://ipfs.io/', 'https://gateway.pinata.cloud/'), url, url.replace('https://ipfs.io/', 'https://dweb.link/')] : [url]))];
  const img = element('img');
  img.alt = label; img.referrerPolicy = 'no-referrer';
  if (lazy) img.loading = 'lazy';
  function next() {
    if (sources.length) img.src = sources.shift();
    else img.replaceWith(element('span',fallback));
  }
  img.onerror = next; parent.append(img); next();
}

export function buyControls(row, onBuy, accessibleName) {
  const box = element('div', '', 'edition-buy'), label = element('label','Qty '), input = element('input');
  input.type = 'number'; input.inputMode = 'numeric'; input.min = input.step = input.value = '1';
  input.max = row.quantity; input.setAttribute('aria-label',`Buy quantity for offer #${row.listingId}`);
  const buy = element('button','Buy','creator-sale-buy'), total = element('output');
  if (accessibleName) buy.setAttribute('aria-label',accessibleName);
  label.append(input); box.append(label,buy,total);
  const valid = () => /^[1-9]\d{0,76}$/.test(input.value) && BigInt(input.value) <= BigInt(row.quantity);
  function update() {
    const ok = valid();
    buy.disabled = !ok || input.disabled;
    total.textContent = ok ? `${window.ethers.formatUnits(BigInt(row.priceUnits)*BigInt(input.value),row.decimals).replace(/\.0+$/,'')} ${row.symbol} total` : `Choose 1–${row.quantity}`;
    if (accessibleName) buy.setAttribute('aria-label',`Buy ${input.value === '1' ? 'one' : input.value} ${accessibleName}`);
  }
  input.oninput = update; update();
  buy.onclick = () => { if (!input.disabled && valid()) onBuy(input.value,buy); };
  return { box, buy, expire() { input.disabled = buy.disabled = true; } };
}

export function projectFace(row) {
  const emblem = projectEmblem(row), name = emblem?.name || row.title;
  const face = element('span', '', 'sale-project-face');
  const src = emblem?.icon || row.projectImage;
  face.textContent = name.slice(0, 1);
  if (src) {
    const img = element('img');
    img.alt = ''; img.referrerPolicy = 'no-referrer';
    img.onerror = () => img.remove();
    img.src = src; face.append(img);
  }
  return face;
}

export function saleCard(wallet, row, fresh, refresh, { inProject = false } = {}) {
  const emblem = projectEmblem(row), name = emblem?.name || row.title;
  const direct = officialEmblem(row) || projectBuyerSupported(row);
  const card = element('article', '', 'creator-sale-offer');
  card.style.setProperty('--sale-accent', emblem?.accent || '#95e2b5');
  const title = element('div', '', 'sale-project-title'), type = element('div');
  type.append(element('small', 'SUPPORTER EDITION'), element('h3', name));
  title.append(projectFace(row), type);
  const price = `${window.ethers.formatUnits(row.priceUnits, row.decimals).replace(/\.0+$/, '')} ${row.symbol}`;
  const front = element('div', '', 'sale-edition-front');
  appendEditionImage(front,(row.pictures || []).map(p=>p.url),`${name} · collectible front`,`#${row.tokenId} · NFT artwork unavailable`);
  ownedBadge(front, row.collection, row.tokenId);
  front.append(shareEdition(row), economicsButton(row, () => fresh() ? row : null));
  const foot = element('div', '', 'sale-terms'), info = element('div');
  info.append(element('strong', price), element('small', `${row.quantity} available · Base`));
  const order = direct ? buyControls(row,purchase) : null;
  if (order) foot.append(order.box);
  foot.append(holderControls(row.tokenId, wallet, refresh, row.projectKey),info);
  const note = element('small', `${row.symbol === 'ETH' ? '' : 'Token approval if needed · '}Base gas extra.`);
  const details = element('section', '', 'edition-story'), story = row.story;
  const link = (label, url) => {
    const a = element('a', label); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a;
  };
  if (story) {
    details.append(element('h4', story.version ? `What’s in ${story.version}` : 'About this edition'), element('p', story.summary));
    const links = element('nav'); links.setAttribute('aria-label', `${name} project links`);
    const entity = !inProject && editionProjectId(window.GTPData?.getProjects() || [],wallet,row);
    if (entity) {
      const url = new URL(location.pathname,location.origin);
      url.search = new URLSearchParams({ canopy:'creators', view:'1', entity, focus:'1', details:'1' });
      links.append(link('Canopy project ↗',url.href));
    }
    const destinations = inProject ? [] : [['Website ↗', story.site], ['Repository ↗', story.repoURL]];
    for (const [label, url] of [...destinations, ['Release notes ↗', story.releaseURL]]) {
      if (url) links.append(link(label, url));
    }
    if (links.childElementCount) details.append(links);
    const people = element('div', '', 'edition-people');
    for (const p of inProject ? [] : story.people) {
      const url = new URL(location.pathname, location.origin);
      url.search = new URLSearchParams({ canopy: 'creators', view: '1', entity: `decent-creator:${p.wallet}`, focus: '1', details: '1' });
      const a = link('', url.href), portrait = element('span', p.name.slice(0, 1));
      const src = window.DecentCreatorImages?.imageUrl(p.avatar);
      if (src) {
        const img = element('img'); img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove();
        img.src = src; portrait.append(img);
      }
      const label = element('span', p.name); label.append(element('small', p.role));
      a.append(portrait, label); people.append(a);
    }
    if (people.childElementCount) details.append(people);
  }
  // Unsupported listings can still use their exact reviewed purchase route.
  const market = direct ? null : link('Buy this edition ↗', row.href);
  if (market) foot.append(market);
  const status = element('small'); status.setAttribute('role', 'status');
  const check = element('button', 'Recheck availability', 'toolbar-btn'); check.hidden = true;
  check.onclick = refresh;
  let busy = false;
  function expire() {
    order?.expire(); market?.removeAttribute('href');
    check.hidden = false; info.lastChild.textContent = 'Availability needs a fresh check';
  }
  async function purchase(quantity, trigger) {
    if (!fresh()) return expire();
    if (busy) return;
    busy = true;
    try {
      const official = officialEmblem(row);
      if (official) {
        const { openEmblemOffer } = await import('./canopy-emblem-checkout.mjs');
        if (!card.isConnected || !fresh()) return expire();
        openEmblemOffer(official, trigger, '← Back to edition', true, quantity, wallet);
      } else openProjectCheckout(wallet, row, trigger, null, quantity);
    } catch (err) { status.textContent = `Could not open checkout: ${err.message}`; }
    finally { busy = false; }
  }
  if (market) market.onclick = event => { if (!fresh()) { event.preventDefault(); expire(); } };
  card.append(title, front, foot, note, check, status, details);
  if (row.proceeds != null && row.seller && !sameSeller(row.seller, wallet)) {
    const parts = [row.proceeds, row.royalty, row.fee].map(n => window.ethers.formatUnits(n, row.decimals));
    type.append(link(`Holder resale · offer #${row.listingId} · ${row.seller.slice(0,6)}…${row.seller.slice(-4)} ↗`, `https://basescan.org/address/${row.seller}`));
    note.textContent = `Per copy: seller ${parts[0]} · creator royalty ${parts[1]} · Agency ${parts[2]} ${row.symbol}. Base gas extra.`;
  }
  if (!fresh()) expire();
  return { card, expire, check };
}
const sameSeller = (a, b) => a.toLowerCase() === b.toLowerCase();
