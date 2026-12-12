import { buyControls, element } from './creator-sale-card.mjs';
import { listingPictures, onBase, picturesFor, readOrbit } from './creator-sale-inventory.mjs';
import { loadHolders } from './supporter-ens-lists.mjs';
import { MINTER } from './creator-history-index.mjs';
import { holderControls } from './supporter-list-held.mjs';
import { ownedBadge } from './edition-wallet.mjs';
import { editionProjectId, projectEmblem } from './canopy-emblems.mjs';
import { editionStory } from './edition-story.mjs';
import { officialEmblem, openProjectCheckout, projectBuyerSupported, purchasedEditionIds } from './creator-sale-checkout.mjs';
import { openEmblemOffer } from './canopy-emblem-checkout.mjs';

const lower = value => typeof value === 'string' ? value.toLowerCase() : '';
const ipfs = uri => typeof uri === 'string' ? uri.replace(/^https:\/\/(?:ipfs\.io|gateway\.pinata\.cloud)\/ipfs\//, 'ipfs://') : '';
const identity = token => ({ collection: token.contract, tokenId: token.tokenId, metadataURI: ipfs(token.metadataUri) });
const idOf = row => `${lower(row.collection)}:${row.tokenId}`;
const fresh = result => result && Date.now() < result.expiresAt;
// Release previews also work before the optional activity snapshot is ready.
// These directories are the existing tag mirrors from cacheArtwork().
const bundledMirrors = {
  70: '41cb727cd2415a9cd36c568d', 71: 'b74c1027737989889574f943',
  72: '53969af89cce7e710f8cc94d', 73: '743d306c387f6ececfee5f36',
  74: 'c159acec3f5cafc21ea6a177', 75: '3cada58a00e5a2b9eba27925',
  77: '3d21e8669f02b4333955a26d', 78: '853fb2b85e9cc887c1b30e5c',
  79: '89e4de4e64ac36fa0b71a8f0', 81: '7779b6f64afff4bd6a3610ab',
};
function bundledArt(emblem) {
  if (!emblem) return {};
  const dir = bundledMirrors[emblem.tokenId];
  if (dir) return { front: `assets/supporter-releases/${dir}/front.png`, back: `assets/supporter-releases/${dir}/back.png` };
  if (['76', '80', '82'].includes(emblem.tokenId)) {
    const path = `assets/creator-canopy/editions/${emblem.tokenId}`;
    return { front: `${path}.webp`, back: `${path}-back.webp` };
  }
  return {};
}
const link = label => {
  const a = element('a', label);
  a.target = '_blank'; a.rel = 'noopener noreferrer';
  return a;
};

function artFace(label, urls) {
  const face = element('span', '', 'shelf-art-face');
  const sources = [...new Set(urls.filter(Boolean).flatMap(url => url.startsWith('https://ipfs.io/ipfs/')
    ? [url.replace('https://ipfs.io/', 'https://gateway.pinata.cloud/'), url, url.replace('https://ipfs.io/', 'https://dweb.link/')] : [url]))];
  const img = element('img');
  img.alt = label; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
  function next() {
    if (sources.length) img.src = sources.shift();
    else face.textContent = `${label} unavailable`;
  }
  img.onerror = next;
  face.append(img); next();
  return face;
}

function artwork(name, fronts, backs) {
  const art = element(backs.length ? 'button' : 'div', '', 'shelf-art');
  const faces = element('span', '', 'shelf-art-faces');
  faces.append(artFace(`${name} · front`, fronts));
  if (backs.length) {
    art.classList.add('shelf-flip');
    art.setAttribute('aria-label', `Flip artwork: ${name}`);
    art.setAttribute('aria-pressed', 'false');
    art.onclick = () => art.setAttribute('aria-pressed', String(art.getAttribute('aria-pressed') !== 'true'));
    faces.append(artFace(`${name} · back`, backs));
  }
  art.append(faces);
  return art;
}

function checkout(wallet, row, trigger, quantity) {
  const emblem = officialEmblem(row);
  if (emblem) openEmblemOffer(emblem, trigger, '← Back to editions', true, quantity, wallet);
  else openProjectCheckout(wallet, row, trigger, null, quantity);
}

function matchesEdition(row, edition) {
  return idOf(edition) === idOf(row) && (!edition.metadataURI || ipfs(row.metadataURI) === edition.metadataURI);
}

// An unavailable reader must not turn into an observed zero balance.
async function balances(scope, wallet, model, dated) {
  try { return await model.readHoldings(scope, wallet, window.ethers, { dated }); }
  catch (err) {
    return { wallet, holdings: [], observations: [], errors: [err.message || 'Balances unavailable.'], checkedAt: new Date().toISOString() };
  }
}

export function mountCreatorShelves(container, node, data, treeVisit) {
  const model = window.CanopySupporterModel, wallet = lower(node.creatorRecord?.wallet || node.wallet || node.address);
  const tokens = data.tokens.filter(t => t.chainId === 8453);
  const heldScope = [...tokens], contract = model.CHAINS[8453].nft;
  if (wallet && lower(window.decentCanopyWallet?.address) === wallet) {
    try {
      for (const tokenId of purchasedEditionIds(wallet)) {
        if (tokens.some(t => lower(t.contract) === lower(contract) && t.tokenId === tokenId)) continue;
        const token = { chainId: 8453, contract, tokenId, creator: null, name: `Supporter #${tokenId}`, image: '',
          totalMinted: null, maxSupply: null, projects: [], listings: [], metadataStatus: 'unavailable' };
        heldScope.push({ ...token, id: model.tokenKey(token) });
      }
    } catch (err) { console.warn('[Canopy wallet purchase history unavailable]', err); }
  }
  const activity = window.CanopyRepositoryActivityUI?.getData();
  const mirrorFor = t => window.CanopyRepositoryActivity?.releaseMirror(activity, t);
  const issued = model.selectTokens(tokens.filter(t => wallet && lower(t.creator) === wallet), '', activity)
    .map(t => ({ token: t, ...identity(t), issuer: wallet }));
  const states = new Map(), heldTiles = [];
  let selected = 0, active;
  const carousel = element('section', '', 'creator-editions');
  carousel.setAttribute('aria-label', 'Issued editions');
  const heading = element('header'), prev = element('button', '←'), next = element('button', '→');
  prev.setAttribute('aria-label', 'Previous issued edition'); next.setAttribute('aria-label', 'Next issued edition');
  heading.append(prev, element('h3', 'Issued editions'), next);
  const stage = element('div', '', 'shelf-stage'), position = element('small');
  stage.tabIndex = 0; position.setAttribute('role', 'status');
  carousel.append(heading, stage, position);
  const owned = element('section', '', 'creator-editions');
  owned.setAttribute('data-supporter-owned', '');
  const ownedStatus = element('small', 'Checking Base balances…'), rail = element('div', '', 'shelf-owned-rail');
  ownedStatus.setAttribute('role', 'status');
  owned.append(element('h3', 'Owned editions'), ownedStatus, rail);
  container.append(carousel, owned);

  function update(issuer) {
    if (!container.isConnected) return;
    if (issuer === wallet) showIssued();
    heldTiles.forEach(tile => { if (tile.edition.issuer === issuer) tile.paint(); });
  }
  async function read(issuer) {
    if (!model.address(issuer) || states.get(issuer)?.loading || fresh(states.get(issuer)?.result)) return;
    const state = { loading: true, result: states.get(issuer)?.result };
    states.set(issuer, state); update(issuer);
    try {
      const result = await readOrbit(issuer);
      if (!container.isConnected) return;
      if (!fresh(result) || lower(result.record?.wallet) !== issuer) throw new Error('No current issuer inventory');
      state.result = result;
      treeVisit?.inventory(issuer, result);
      if (issuer === wallet) {
        // Sidecar-issued series may not have the signer's wallet in creatorOf()
        // and may not yet appear in the scheduled snapshot.
        for (const row of result.rows) if (!issued.some(e => idOf(e) === idOf(row))) {
          issued.push({ ...row, issuer, token: tokens.find(t => matchesEdition(row, identity(t))) });
        }
        // Balances and mint attribution resolve independently. The sidecar's
        // address in the snapshot isn't the issuer of its verified project row.
        for (const held of heldTiles) {
          if (result.rows.some(row => matchesEdition(row, held.edition))) held.edition.issuer = wallet;
        }
      }
      setTimeout(() => { if (states.get(issuer) === state) update(issuer); }, Math.max(0, result.expiresAt - Date.now()));
    } catch { state.failed = true; if (container.isConnected) treeVisit?.inventory(issuer, null); }
    finally { state.loading = false; update(issuer); }
  }

  function tile(edition, quantity) {
    const { token } = edition, isHeld = quantity !== undefined;
    const emblem = projectEmblem(edition); // Only Base tokens and Base orbit rows enter these shelves.
    const name = emblem?.name || (token && model.tokenName(token)) || edition.title || `Edition #${edition.tokenId}`;
    const tile = element('article', '', 'shelf-tile');
    tile.tabIndex = 0;
    tile.style.setProperty('--shelf-accent', emblem?.accent || '#8ad3b1');
    const mirror = token && mirrorFor(token);
    const bundled = bundledArt(emblem);
    const fronts = [bundled.front, ...(edition.pictures || picturesFor(edition, token, model, mirrorFor)).map(p => p.url)];
    if (token?.image) fronts.push(model.mediaUrl(token.image));
    const backs = [bundled.back, mirror?.backPreview, model.mediaUrl(token?.properties?.back_image)].filter(Boolean);
    const version = element('small'), title = element('h4', name), summary = element('p');
    const project = link('Project ↗'), release = link('Release ↗'), nav = element('nav');
    const actions = element('div', '', 'shelf-actions'), offers = element('div', '', 'shelf-offers');
    const note = element('small'), trade = element('div','','edition-trades');
    nav.setAttribute('aria-label', `${name} links`); nav.append(project, release);
    actions.append(nav); trade.append(offers, holderControls(edition.tokenId, edition.issuer), note);
    let art = artwork(name, fronts, isHeld ? [] : backs);
    tile.append(art, trade, title, version);
    ownedBadge(art, edition.collection, edition.tokenId);
    if (isHeld && !fronts.some(Boolean) && edition.metadataURI) {
      void listingPictures(edition, token, model, mirrorFor).then(pics => {
        if (!pics.length || !tile.isConnected) return;
        const loaded = artwork(name, pics.map(p => p.url), []);
        ownedBadge(loaded, edition.collection, edition.tokenId);
        art.replaceWith(loaded); art = loaded;
      }).catch(error => console.warn('[Canopy owned edition artwork]', error));
    }
    if (!isHeld) tile.append(summary);
    tile.append(actions);
    const fallback = edition.story || editionStory(edition, token, { projects: [] }, [], model);
    const explicitRepo = token?.metadataStatus === 'ok' && model.normalizeRepo(token.properties?.repo);
    function paint() {
      const issuer = edition.issuer;
      const state = states.get(issuer), result = state?.result;
      const rows = result?.rows.filter(r => matchesEdition(r, edition)) || [];
      const row = rows[0], story = row?.story || fallback;
      const target = editionProjectId(window.GTPData?.getProjects() || [],issuer,row || edition);
      let url = story.site || story.repoURL || (explicitRepo && `https://github.com/${explicitRepo}`);
      if (target) {
        const route = new URL(location.pathname, location.origin);
        route.search = new URLSearchParams({ canopy: 'creators', view: '1',
          entity: target, focus: '1', details: '1' });
        url = route.href;
      }
      project.hidden = !url; if (url) project.href = url;
      release.hidden = !story.releaseURL || isHeld; if (story.releaseURL) release.href = story.releaseURL;
      version.textContent = [story.version, `Base #${edition.tokenId}`, isHeld && `× ${quantity}`].filter(Boolean).join(' · ');
      summary.textContent = story.summary;
      offers.replaceChildren(); note.textContent = '';
      const noBuy = () => { const b = element('button','Buy','creator-sale-buy'); b.disabled = true; offers.append(b); };
      if (!fresh(result)) {
        noBuy();
        const stateText = state?.loading ? 'Checking offers…' : state?.failed ? 'Availability unknown.' : result ? 'Offer check expired.' : 'Availability unknown.';
        note.textContent = stateText;
        if (!state?.loading && model.address(issuer)) {
          const retry = element('button', 'Check offers', 'toolbar-btn');
          retry.onclick = () => read(issuer); offers.append(retry);
        }
        return;
      }
      for (const r of rows) {
        if (!officialEmblem(r) && !projectBuyerSupported(r)) continue;
        const price = `${window.ethers.formatUnits(r.priceUnits, r.decimals).replace(/\.0+$/, '')} ${r.symbol}`;
        const order = buyControls(r, (count,b) => {
          if (!b.isConnected || !fresh(result) || result !== states.get(issuer)?.result) { paint(); return; }
          try { checkout(issuer, r, b, count); }
          catch (error) { note.textContent = error.message; }
        },`${name} · listing #${r.listingId}`);
        offers.append(order.box, element('small', `#${r.listingId} · ${price} each · ${r.quantity} available`));
      }
      note.textContent = offers.childElementCount ? 'Base gas extra · token approval if needed.' : 'No verified direct offer.';
      if (!offers.childElementCount) noBuy();
    }
    paint();
    return { tile, edition, paint };
  }
  function showIssued() {
    const e = issued[selected];
    if (e && e !== active?.edition) {
      active = tile(e); stage.replaceChildren(active.tile);
    } else active?.paint();
    position.textContent = e ? `${selected + 1} / ${issued.length}` : states.get(wallet)?.loading
      ? 'Checking issued editions…' : data.chains[8453].status !== 'ok' || !fresh(states.get(wallet)?.result)
        ? 'Issued edition inventory incomplete.' : 'No issued editions found in the known Base inventory.';
    prev.disabled = next.disabled = issued.length < 2;
  }
  function move(delta) {
    if (issued.length > 1) { selected = (selected + delta + issued.length) % issued.length; showIssued(); }
  }
  prev.onclick = () => move(-1); next.onclick = () => move(1);
  stage.onkeydown = e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); stage.focus(); move(e.key === 'ArrowLeft' ? -1 : 1);
  };
  showIssued(); void read(wallet);

  const holdingsPromise = (async () => {
    let incomplete = false;
    try {
      const index = await loadHolders({ ethers: window.ethers }), known = new Set(tokens.map(t => t.tokenId));
      const ids = [...new Set(index.holders.filter(([, to]) => to === wallet).map(([id]) => id)
        .concat(heldScope.filter(t => !known.has(t.tokenId)).map(t => t.tokenId)))].filter(id => !known.has(id));
      if (ids.length) {
        const { rows } = await onBase(async ({ provider, ethers, blockTag }) => {
          const minter = new ethers.Contract(MINTER, ['function productCreator(uint256) view returns(address)'], provider);
          const nft = new ethers.Contract(contract, ['function uri(uint256) view returns(string)'], provider);
          const found = [];
          for (const id of ids) {
            const issuer = await minter.productCreator(id, { blockTag });
            if (issuer !== ethers.ZeroAddress) found.push({ id, issuer, uri: await nft.uri(id, { blockTag }) });
          }
          return found;
        });
        for (const { id, issuer, uri } of rows) {
          let token = heldScope.find(t => t.tokenId === id);
          if (!token) {
            token = { chainId: 8453, contract, tokenId: id, name: `Supporter #${id}`, image: '', totalMinted: null,
              maxSupply: null, projects: [], listings: [], metadataStatus: 'unavailable' };
            token.id = model.tokenKey(token); heldScope.push(token);
          }
          Object.assign(token, { creator: lower(issuer), metadataUri: uri });
        }
      }
    } catch (error) { incomplete = true; console.warn('[Canopy public edition discovery]', error); }
    const result = await balances({ ...data, tokens: heldScope, ...model.indexTokens(heldScope) }, wallet, model, !!treeVisit);
    return { ...result, discoveryIncomplete: incomplete };
  })();
  holdingsPromise.then(result => {
    if (!container.isConnected) return;
    treeVisit?.balances(result, data);
    for (const { token, quantity } of result.holdings) {
      const row = identity(token);
      const issuer = issued.some(e => matchesEdition(row, e)) ? wallet : lower(token.creator);
      const entry = tile({ ...row, token, issuer }, quantity);
      heldTiles.push(entry); rail.append(entry.tile);
      if (!states.has(issuer)) void read(issuer);
    }
    const incomplete = result.discoveryIncomplete || data.chains[8453].status !== 'ok';
    ownedStatus.textContent = !result.observations.length ? 'Base holdings unknown.' : result.errors.length ? 'Some Base balances are unknown.'
      : heldTiles.length ? '' : 'No holdings in the checked Base inventory.';
    if (incomplete) ownedStatus.textContent += `${ownedStatus.textContent ? ' ' : ''}Inventory coverage is partial.`;
  });
  return holdingsPromise;
}
