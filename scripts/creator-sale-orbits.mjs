import { forgetInventory, readOrbit } from './creator-sale-inventory.mjs';
import { openProjectCheckout, pendingCheckouts } from './creator-sale-checkout.mjs';
import { element, listingKey, projectFace, saleCard } from './creator-sale-card.mjs';
import { projectEmblem } from './canopy-emblems.mjs';
import { ownedBadge } from './edition-wallet.mjs';

export function orbitWallet(node) {
  const wallet = node.creatorRecord?.wallet;
  return node.kind === 'creator' && !node.creatorDraft && node.creatorCid &&
    /^0x[0-9a-f]{40}$/.test(wallet) && !/^0x0{40}$/.test(wallet) && node.id === `decent-creator:${wallet}` ? wallet : null;
}

// A supporter connection uses the first visible listing for its edition. When no
// such listing is visible, the same orbit shows a read-only edition button.
export function orbitSlots(rows, editions) {
  const pending = new Map(editions.map(n => [n.id, n]));
  const slots = rows.slice(0, 16).map(row => {
    const id = `supporter-edition:8453:${row.collection.toLowerCase()}:${row.tokenId}`;
    const edition = pending.get(id);
    pending.delete(id);
    return { row, edition, key:listingKey(row) };
  });
  return [...slots, ...[...pending.values()].map(edition => ({ edition, key:edition.id }))];
}

export function createSaleOrbits(wrap, read = readOrbit, repaint = () => {}) {
  const views = new Map();
  let automaticCheckUsed = false, inspecting, selected, trigger, card;
  const dialog = element('dialog', '', 'creator-sale-dialog sale-gallery');
  const heading = element('h2');
  heading.id = 'creator-sale-heading';
  dialog.setAttribute('aria-labelledby', heading.id);
  const close = element('button', '×', 'sale-close'); close.setAttribute('aria-label', 'Close');
  const header = element('header'), content = element('div');
  header.append(heading, close); dialog.append(header, content); document.body.append(dialog);
  close.onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    const v = inspecting;
    dialog.querySelector('.buy-receipt')?.remove();
    dialog.querySelector('.buy-receipt-toast')?.remove();
    inspecting = null; card = null; content.replaceChildren();
    if (v && !v.root.hidden) (trigger?.isConnected ? trigger : v.badge).focus({ preventScroll: true });
    else wrap.querySelector('canvas')?.focus({ preventScroll: true });
    if (v?.root.hidden) dispose(v);
  });

  function fresh(v) { return v.state === 'ready' && v.data?.expiresAt > Date.now(); }
  function render(v) {
    const previouslyFocused = content.contains(document.activeElement);
    heading.textContent = `${v.name} · Editions`;
    content.replaceChildren(); card = null;
    const rows = v.data?.rows || [];
    const current = rows.find(row => listingKey(row) === selected);
    if (rows.length) {
      const select = element('select'); select.setAttribute('aria-label', 'Supporter edition');
      if (!current) select.add(new Option('Choose an available edition', ''));
      for (const r of rows) {
        const label = `${projectEmblem(r)?.name || r.title} · ${r.story?.version || `Edition #${r.tokenId}`}`;
        select.add(new Option(rows.filter(s => s.tokenId === r.tokenId).length > 1 ? `${label} · offer ${r.listingId}` : label, listingKey(r)));
      }
      select.value = current ? selected : '';
      select.onchange = () => { selected = select.value; render(v); content.querySelector('select')?.focus(); };
      content.append(select);
    }
    if (current) {
      card = saleCard(v.wallet, current, () => fresh(v) && inspecting === v && selected === listingKey(current), () => load(v));
      content.append(card.card);
    }
    const status = element('p', '', 'sale-status');
    status.setAttribute('role', 'status');
    content.append(status);
    const check = element('button', 'Check inventory', 'toolbar-btn');
    check.dataset.check = ''; check.onclick = () => load(v); content.append(check);
    for (const p of pendingCheckouts(v.wallet)) {
      const resume = element('button', `Verify pending receipt #${p.listingId}`, 'toolbar-btn');
      resume.onclick = () => openProjectCheckout(v.wallet, null, resume, p); content.append(resume);
    }
    notice(v);
    if (previouslyFocused) (content.querySelector('select') || close).focus({ preventScroll: true });
  }
  function notice(v) {
    if (inspecting !== v) return;
    if (!fresh(v)) card?.expire();
    if (card) card.check.disabled = v.state === 'loading';
    const check = content.querySelector('[data-check]'), status = content.querySelector('.sale-status');
    if (!check || !status) return;
    check.hidden = !!card || v.state === 'loading' || (fresh(v) && v.data.rows.length > 0);
    status.textContent = v.state === 'loading' ? 'Checking Base…' : v.state === 'failed' ? 'Availability could not be verified.' :
      v.state === 'expired' && !card ? 'Check again for current listings.' :
      fresh(v) && !v.data.rows.length ? 'No editions for sale right now.' :
      fresh(v) && !card && selected ? 'That listing is no longer available.' : '';
  }
  function inspect(v, key, opener) {
    trigger = opener; inspecting = v;
    selected = key || (v.data?.rows.length ? listingKey(v.data.rows[0]) : null);
    render(v);
    if (!dialog.open) dialog.showModal();
    if (!fresh(v)) void load(v);
  }
  function paint(v) {
    const rows = fresh(v) ? v.data.rows : [];
    const slots = orbitSlots(rows, v.editions), limit = slots.length;
    v.distance = Math.max(66, limit * 9.6);
    v.root.style.setProperty('--spread', `${v.distance}px`);
    v.root.dataset.count = String(limit);
    v.badge.textContent = v.state === 'loading' ? 'Checking…' : rows.length ? `Editions · ${rows.length}` : 'Editions';
    v.badge.setAttribute('aria-label', `${v.name}: ${rows.length ? `${rows.length} verified listings` : 'check Supporter listings'}`);
    const coins = new Map([...v.coins.children].map(c => [c.dataset.key, c]));
    slots.forEach(({ row:r, edition, key }, i) => {
      const emblem = r && projectEmblem(r);
      let coin = coins.get(key);
      if (!coin) {
        coin = element('button', '', 'creator-sale-coin'); coin.dataset.key = key;
        coin.append(r || edition.image ? projectFace(r || { title:edition.name, projectImage:edition.image }) :
          element('span', `#${edition.id.split(':').at(-1)}`, 'sale-project-face'));
        if (r) coin.setAttribute('aria-haspopup', 'dialog');
        coin.onclick = r ? () => inspect(v, key, coin) : () => window.dispatchEvent(new CustomEvent('decentcanopy:focus-entity', {detail:key}));
        v.coins.append(coin);
        const parts = edition?.id.split(':');
        ownedBadge(coin, r?.collection || parts?.[2], r?.tokenId || parts?.[3]);
      }
      coins.delete(key);
      const angle = limit === 1 ? 0 : -140 + i * 280 / (limit - 1);
      coin.style.setProperty('--angle', `${angle}deg`); coin.style.setProperty('--back', `${-angle}deg`);
      coin.style.setProperty('--sale-accent', emblem?.accent || '#9fffd5');
      coin.dataset.size = emblem?.size || 'medium';
      if (edition) coin.dataset.edition = edition.id; else delete coin.dataset.edition;
      coin.title = r ? `${emblem?.name || r.title} · edition #${r.tokenId} · ${window.ethers.formatUnits(r.priceUnits, r.decimals)} ${r.symbol}` : `${edition.name} · view supporter connections`;
      coin.setAttribute('aria-label', r ? `${coin.title}, listing #${r.listingId}` : coin.title);
    });
    for (const coin of coins.values()) {
      if (coin === document.activeElement) v.badge.focus({ preventScroll: true });
      coin.remove();
    }
    repaint();
  }
  function expire(v) {
    if (v.state !== 'ready') return;
    v.state = 'expired'; paint(v); notice(v);
  }
  async function load(v) {
    if (document.hidden || !v.root.isConnected || v.state === 'loading') return;
    clearTimeout(v.expireTimer);
    const request = v.request = Symbol();
    v.state = 'loading'; paint(v); notice(v);
    try {
      const result = await read(v.wallet);
      if (!v.root.isConnected || request !== v.request) return;
      if (!(result.expiresAt > Date.now())) throw new Error('Base inventory expired');
      v.data = result; v.state = 'ready'; paint(v);
      if (inspecting === v) {
        if (!selected && result.rows.length) selected = listingKey(result.rows[0]);
        render(v);
      }
      v.expireTimer = setTimeout(() => expire(v), result.expiresAt - Date.now());
    } catch (error) {
      if (!v.root.isConnected || request !== v.request) return;
      console.warn('[Canopy sale orbit]', error);
      v.state = 'failed'; paint(v); notice(v);
    }
  }
  function highlight(v, on) {
    const expanded = on || v.root.matches(':focus-within') || inspecting === v;
    if (v.root.classList.contains('expanded') !== expanded) { v.root.classList.toggle('expanded', expanded); repaint(); }
    if (expanded && ['idle', 'expired'].includes(v.state) && !v.intentTimer) {
      v.intentTimer = setTimeout(() => { v.intentTimer = 0; void load(v); }, 180);
    } else if (!expanded) { clearTimeout(v.intentTimer); v.intentTimer = 0; }
  }
  // Use the same continuous disk across canvas and DOM targets without
  // overlaying a hit shield that would steal map clicks, zoom or drag.
  wrap.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || e.buttons) return;
    const rect = wrap.getBoundingClientRect();
    for (const v of views.values()) {
      if (v.root.hidden) continue;
      const d = Math.hypot(e.clientX - rect.left - v.x, e.clientY - rect.top - v.y);
      v.inside = d <= (v.root.classList.contains('expanded') ? Math.max(v.distance, v.radius + 27) + 25 : v.radius + 8) || v.root.contains(e.target);
      highlight(v, v.inside);
    }
  }, { passive: true });
  wrap.addEventListener('pointerleave', () => {
    for (const v of views.values()) { v.inside = false; highlight(v, false); }
  });
  window.addEventListener('decentcanopy:listings-changed', event => {
    const wallet = String(event.detail?.wallet || '').toLowerCase(), v = views.get(wallet);
    forgetInventory(wallet);
    if (!v) return;
    clearTimeout(v.expireTimer); v.state = 'idle'; v.data = null;
    void load(v);
  });
  function make(node, wallet) {
    const root = element('div', '', 'creator-sale-orbit'), badge = element('button', 'Editions', 'creator-sale-badge');
    root.setAttribute('role', 'group'); root.setAttribute('aria-label', `${node.name} sale orbit`);
    badge.setAttribute('aria-haspopup', 'dialog');
    const coins = element('div'); root.append(badge, coins); wrap.append(root);
    const v = { wallet, name: node.name, root, badge, coins, state: 'idle', editions:[] };
    badge.onclick = () => inspect(v, null, badge);
    root.addEventListener('focusin', () => highlight(v, true));
    root.addEventListener('focusout', () => queueMicrotask(() => highlight(v, v.inside || root.matches(':focus-within'))));
    paint(v); views.set(wallet, v); return v;
  }
  function dispose(v) {
    clearTimeout(v.expireTimer); clearTimeout(v.intentTimer);
    v.root.remove(); views.delete(v.wallet);
  }
  return function sync(places) {
    const seen = new Set(), anchors = new Map();
    let bounds;
    for (const { node, x, y, radius, hovered, editions } of places) {
      const wallet = orbitWallet(node);
      if (!wallet) continue;
      const v = views.get(wallet) || make(node, wallet);
      if (editions !== v.editions && (editions?.length || v.editions.length)) { v.editions = editions || []; paint(v); }
      seen.add(wallet); v.root.hidden = false; v.x = x; v.y = y;
      const position = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      if (v.root.style.transform !== position) v.root.style.transform = position;
      const r = Math.round(radius);
      if (v.radius !== r) { v.radius = r; v.root.style.setProperty('--node-r', `${r}px`); }
      if (v.centerHover !== hovered) { v.centerHover = hovered; highlight(v, hovered || v.inside); }
      if (v.state === 'ready' && !fresh(v)) expire(v);
      if (v.editions.length) {
        bounds ||= wrap.querySelector('canvas').getBoundingClientRect();
        for (const coin of v.coins.querySelectorAll('[data-edition]')) {
          const box = coin.getBoundingClientRect();
          anchors.set(coin.dataset.edition, { x:box.left + box.width/2 - bounds.left, y:box.top + box.height/2 - bounds.top });
          if (coin.getAnimations().some(a => a.playState === 'running')) repaint();
        }
      }
    }
    for (const [wallet, v] of views) if (!seen.has(wallet)) {
      if (inspecting === v) v.root.hidden = true; else dispose(v);
    }
    if (!automaticCheckUsed && !document.hidden && views.size === 1) {
      automaticCheckUsed = true; void load(views.values().next().value);
    }
    return anchors;
  };
}
