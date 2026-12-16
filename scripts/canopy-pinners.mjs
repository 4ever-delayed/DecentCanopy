// Canopy pinner network: the Pinner Canopy map of every pinning branch, "My node" enrollment and steward approvals.
// Pinning flow adapted from TheJollyLaMa/DecentBusking js/pinner-rewards-ui.mjs and js/pinner-network-view.mjs
// at commit b8d7304 (Apache-2.0; see scripts/vendor/busking/NOTICE).
import { sameWallet, walletProvider } from './canopy-wallet.mjs';
import { pinnedKey, rememberCanopyNode } from './canopy-local-node.mjs';
import { buildPinnerCommandMessage, inspectLocalPinnerSetup, pinCommunityManifest,
  PINNER_POLICY, pinPinnerOwnership, readLocalPinnerIdentity } from './vendor/busking/pinner-client.mjs';
import { infoTip } from './vendor/busking/pinner-tip.mjs';
import { formatFundUnits, readCanopyFunds, SETTLEMENT_ROUTER } from './canopy-funds.mjs';
import { canopyCampaignEntries, buskingCampaignEntries } from './canopy-campaign-rules.mjs';

export const CANOPY_MANIFEST_SCHEMA = 'decentcanopy/pin-manifest/v1';
export const PINNER_PATH = '/api/canopy/pinners';
export const LOCAL_IPFS_API = 'http://127.0.0.1:5001';
export const PINNER_GUIDE = 'https://github.com/TheJollyLaMa/DecentCanopy/blob/main/wiki/IPFS-and-Pinning.md#canopy-pinner-network';
export const BRANCHES_URL = 'data/pinning-branches.json';
export const BREATHE_IMAGE = 'assets/Ens_Eth_Breathe.gif';
export const PIN_LANES = 6;
export const pinningCampaignEntries = (campaigns, now = Date.now()) =>
  [...canopyCampaignEntries(campaigns), ...buskingCampaignEntries(campaigns)]
    .filter(c => c.template === 'pinner' && c.workerStatus === 'published' && Date.parse(c.endUtc) > now);
// Pinata serves Canopy's own fresh uploads; Filebase still holds older DecentMarket media nobody advertises on the DHT.
export const CANOPY_CAR_GATEWAYS = Object.freeze(['https://gateway.pinata.cloud', 'https://ipfs.filebase.io']);
const HEAVY_KINDS = new Set(['site', 'project-site', 'agency-site', 'code-archive', 'dnft-media', 'audio', 'album']);
export const APP_ATLAS = Object.freeze({
  decentbusking: { label: 'DecentBusking', icon: '🎸', ens: 'decentbusking.decentagency.eth', url: 'https://thejollylama.github.io/DecentBusking/' },
  decentmarket: { label: 'DecentMarket', icon: '🛍️', ens: 'decentmarket.decentagency.eth', url: 'https://thejollylama.github.io/DecentMarket/' },
  decentcanopy: { label: 'DecentCanopy', icon: '🌳', ens: 'decentcanopy.decentagency.eth', url: 'https://thejollylama.github.io/DecentCanopy/' },
  decentagency: { label: 'DecentAgency', icon: '⚸', ens: 'decentagency.eth', url: 'https://github.com/A-Decent-Agency' },
  decentcalendar: { label: 'DecentCalendar', icon: '🗓️', ens: 'decentcalendar.decentagency.eth', url: 'https://github.com/TheJollyLaMa/DecentCalendar' },
  decenthead: { label: 'DecentHead', icon: '🧠', ens: 'decenthead.decentagency.eth', url: 'https://github.com/TheJollyLaMa/DecentHead' },
  decentpilgrimages: { label: 'DecentPilgrimages', icon: '🧭', ens: 'decentpilgrimages.decentagency.eth', url: 'https://github.com/TheJollyLaMa/DecentPilgrimages' },
});
const KIND_LABELS = { 'dnft-metadata': '✦ Supporter metadata', 'dnft-image': '🖼️ Supporter art', 'dnft-media': '🎞️ Supporter media',
  audio: '🎵 audio', album: '💿 albums', 'playlist-checkpoint': '📻 playlists', 'canopy-database': '🌳 Canopy data', site: '🌐 site',
  'project-site': '🌐 project sites', 'agency-site': '⚸ Agency sites', 'code-archive': '📦 code', 'creator-profile': '🌱 creator records',
  'creator-media': '🖼️ creator media', 'project-media': '🖼️ project media', 'ens-avatar': '🪪 ENS avatars', 'ens-banner': '🏞️ ENS banners' };
const CID = value => /^b[a-z2-7]{20,}$/i.test(value) || /^Qm[1-9A-HJ-NP-Za-km-z]{44}$/.test(value);
const ADDRESS = /^0x[0-9a-f]{40}$/;

export function serviceBase(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Pinner service must be a credential-free HTTPS URL');
  return url.href.replace(/\/$/, '');
}

export function validatePinnerState(state, routerAddress = SETTLEMENT_ROUTER) {
  if (!state || state.chainId !== 8453 || state.app !== 'decentcanopy' ||
      state.routerAddress?.toLowerCase() !== routerAddress.toLowerCase() || !ADDRESS.test(state.ownerWallet || '') ||
      !Number.isSafeInteger(state.revision) || !Array.isArray(state.participants) ||
      Object.entries(PINNER_POLICY).some(([key, value]) => state.policy?.[key] !== value) ||
      state.participants.some(pinner => !pinner || !ADDRESS.test(pinner.wallet || '') || typeof pinner.peerId !== 'string' ||
        !['pending', 'active', 'suspended'].includes(pinner.status) || !Number.isSafeInteger(pinner.successfulChecks) ||
        !Number.isSafeInteger(pinner.failedChecks))) throw new Error('Canopy pinner network does not match this Base deployment');
  return state;
}

export function validateCanopyManifest(manifest) {
  if (!manifest || manifest.schema !== CANOPY_MANIFEST_SCHEMA || manifest.schemaVersion !== 1 || manifest.chainId !== 8453 ||
      !Array.isArray(manifest.entries) || manifest.entries.length !== manifest.entryCount ||
      manifest.entries.some(entry => !CID(entry?.cid) || !Array.isArray(entry.apps))) throw new Error('Invalid Canopy pin manifest');
  return manifest;
}

// Records and art before site builds and code archives, so progress moves while the big downloads run.
export function pinOrder(entries) {
  const heavy = entry => (entry.kinds || []).some(kind => HEAVY_KINDS.has(kind));
  return [...entries].sort((a, b) => heavy(a) - heavy(b));
}

// IPFS Desktop fetches several CIDs at once, so one slow DHT lookup or gateway fallback no longer stalls the rest.
export async function pinInLanes(entries, pinOne, { lanes = PIN_LANES, onProgress = () => {} } = {}) {
  if (!Array.isArray(entries) || !Number.isSafeInteger(lanes) || lanes < 1 || lanes > 16) throw new Error('Invalid pin lanes');
  const successes = [], failures = [];
  let next = 0, done = 0, active = 0;
  const lane = async () => {
    while (next < entries.length) {
      const entry = entries[next++];
      active++;
      try {
        const result = await pinOne(entry);
        successes.push(...result.successes);
        failures.push(...result.failures);
      } catch (error) { failures.push({ cid: String(entry?.cid), error: error.message }); }
      active--;
      onProgress({ completed: ++done, total: entries.length, cid: entry?.cid, active });
    }
  };
  await Promise.all(Array.from({ length: Math.min(lanes, entries.length) }, lane));
  return { successes, failures };
}

const httpsOnly = value => typeof value === 'string' && /^https:\/\/[^\s]+$/.test(value) ? value : '';
const branchImage = value => typeof value === 'string' && /^assets\/[\w.-]+\.(?:png|jpe?g|gif|webp|svg)$/i.test(value) ? value : httpsOnly(value);
// Each branch runs its own reward program over its own CIDs; the registry names them and the manifest counts them.
export function pinningBranches(registry, manifest) {
  const counts = new Map((Array.isArray(manifest?.branches) ? manifest.branches : []).map(branch => [branch?.id, branch]));
  const listed = Array.isArray(registry?.branches) ? registry.branches : Array.isArray(manifest?.branches) ? manifest.branches : [];
  const branches = listed.filter(branch => /^[a-z0-9][a-z0-9-]{1,40}$/.test(branch?.id || '') && typeof branch.label === 'string' &&
    typeof branch.icon === 'string' && ['live', 'planned', 'none'].includes(branch.program))
    .map(branch => {
      const count = counts.get(branch.id) || {};
      return { id: branch.id, label: branch.label, icon: branch.icon, image: branchImage(branch.image), ens: typeof branch.ens === 'string' ? branch.ens : '',
        url: httpsOnly(branch.url), joinUrl: httpsOnly(branch.joinUrl), stateUrl: httpsOnly(branch.stateUrl),
        affiliation: branch.affiliation === 'ally' ? 'ally' : 'agency', program: branch.program, fund: branch.fund || '',
        holds: typeof branch.holds === 'string' ? branch.holds : '',
        entryCount: branch.id === 'decentcanopy' ? manifest.entryCount : Number.isSafeInteger(count.entryCount) ? count.entryCount : 0,
        kinds: count.kinds || {}, sharedApps: count.sharedApps || {} };
    });
  if (!branches.some(branch => branch.id === 'decentcanopy')) {
    branches.unshift({ id: 'decentcanopy', ...APP_ATLAS.decentcanopy, joinUrl: '', stateUrl: '', affiliation: 'agency', program: 'live',
      fund: 'dcanopy-pinners', holds: '', entryCount: manifest.entryCount, kinds: {}, sharedApps: {} });
  }
  return branches;
}

// Other branches' public pinner states are drawn on the map; malformed rows are skipped rather than trusted.
export function branchPinners(state, id) {
  if (!state || state.chainId !== 8453 || state.app !== id || !Array.isArray(state.participants)) return null;
  const participants = state.participants.filter(pinner => pinner && ADDRESS.test(pinner.wallet || '') && typeof pinner.peerId === 'string' &&
    ['pending', 'active', 'suspended'].includes(pinner.status) && Number.isSafeInteger(pinner.successfulChecks) &&
    Number.isSafeInteger(pinner.failedChecks));
  const units = state.fund?.exists && /^\d{1,30}$/.test(state.fund.availableUnits || '') ? state.fund.availableUnits : '';
  return { participants, potUnits: units };
}

export function pinnerHealth(pinner, now = Date.now()) {
  if (pinner.status !== 'active') return pinner.status;
  const age = now - Date.parse(pinner.lastVerifiedAt);
  if (!Number.isFinite(age) || age < 0 || age > PINNER_POLICY.staleAfterMs) return 'unverified';
  return pinner.lastCheck?.ok === false ? 'degraded' : 'verified';
}

export function networkSummary(participants, now = Date.now()) {
  return { enrolled: participants.length, approved: participants.filter(p => p.status === 'active').length,
    verified: participants.filter(p => pinnerHealth(p, now) === 'verified').length };
}

// App clusters weighted by how many CIDs each holds. Canopy-held apps come from its manifest; other branches
// (DecentBusking's own program, planned branches) join the web with their own counts and shared CIDs.
// Canopy's own records stay in the hub, which already stands for the whole Canopy manifest.
export function canopyWeb(manifest, branches = []) {
  validateCanopyManifest(manifest);
  const kinds = new Map();
  for (const entry of manifest.entries) {
    for (const app of entry.apps) {
      const counts = kinds.get(app) || {};
      for (const kind of entry.kinds || []) counts[kind] = (counts[kind] || 0) + 1;
      kinds.set(app, counts);
    }
  }
  const nodes = Object.entries(manifest.apps || {}).filter(([app, count]) => app !== 'decentcanopy' && Number.isSafeInteger(count) && count > 0)
    .map(([app, count]) => ({ app, count, kinds: kinds.get(app) || {}, branch: false }));
  for (const branch of branches) {
    if (branch.id === 'decentcanopy' || (branch.program === 'none' && !branch.entryCount)) continue;
    const held = nodes.find(node => node.app === branch.id);
    const fields = { branch: true, program: branch.program, sharedApps: branch.sharedApps, affiliation: branch.affiliation };
    if (held) Object.assign(held, fields);
    else nodes.push({ app: branch.id, count: branch.entryCount, kinds: branch.kinds, ...fields,
      atlas: { label: branch.label, icon: branch.icon, image: branch.image, ens: branch.ens, url: branch.url } });
  }
  nodes.sort((a, b) => b.count - a.count || a.app.localeCompare(b.app));
  const max = nodes[0]?.count || 1;
  return nodes.map(({ atlas, ...node }) => {
    const weight = Math.sqrt(node.count / max);
    return { ...node, ...(APP_ATLAS[node.app] || atlas || { label: node.app, icon: '◎', ens: '', url: '' }),
      share: node.branch ? 1 : node.count / manifest.entryCount, sharedApps: node.sharedApps || {},
      strands: Math.max(1, Math.round(weight * 7)), width: +(0.8 + weight * 2.6).toFixed(2), radius: Math.round(12 + weight * 16) };
  });
}

// A campaign day counts when one full New York day has 20+ checks with 90%+ passing.
// Public path gateways often rate-limit or block cross-origin images; try Pinata's gateway first, then the original.
export function imageSources(value) {
  if (typeof value !== 'string' || !value) return [];
  const path = value.startsWith('ipfs://') ? value.slice(7).replace(/^ipfs\//, '')
    : /^https:\/\/(?:ipfs\.io|dweb\.link|w3s\.link)\/ipfs\/(.+)$/.exec(value)?.[1];
  return path ? [`https://gateway.pinata.cloud/ipfs/${path}`, ...(value.startsWith('https:') ? [value] : [])] : [value];
}

export function dayStanding(pinner) {
  const total = pinner.successfulChecks + pinner.failedChecks;
  const availability = total ? Math.floor(pinner.successfulChecks * 10000 / total) : 0;
  return { total, availabilityPct: availability / 100, checksOk: total >= PINNER_POLICY.minimumChecks,
    availabilityOk: availability >= PINNER_POLICY.minimumAvailabilityBps };
}

const W = 640, H = 380, CX = 320, CY = 186, SQUASH = 0.62, MAX_NODES = 40, GOLDEN_ANGLE = 2.399963229728653;
const stableUnit = key => {
  let hash = 2166136261;
  for (const char of String(key)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) / 4294967295;
};
// Largest apps sit on the horizontal axis; the rest alternate top/bottom so labels never collide.
const APP_RX = 165, APP_RY = 100;
const APP_ANGLES = [Math.PI, 0, -Math.PI / 2, Math.PI / 2, -Math.PI / 4, Math.PI * 0.75, -Math.PI * 0.75, Math.PI / 4];

export function mountCanopyPinners({ dialog, doc = document, fetchImpl = fetch }) {
  const root = dialog.querySelector('[data-pinners-body]');
  const win = doc.defaultView;
  let config, state, manifest, funds, creators, registry, branches = [], branchStates = {}, selected = 'canopy', branch = 'decentcanopy',
    wanted = '', busy = false, line, diagnostics, pinRun = null, loading = null, campaigns = null, campaignsError = '';
  const el = (tag, text, className = '') => {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const svg = (tag, attrs, text) => {
    const node = doc.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const img = (src, alt = '') => Object.assign(doc.createElement('img'), { src, alt, loading: 'lazy', decoding: 'async', referrerPolicy: 'no-referrer' });
  const short = wallet => `${wallet.slice(0, 6)}…${wallet.slice(-4)}`;
  const connected = () => {
    const w = win.decentCanopyWallet;
    return w?.address && w.chainId === 8453 ? w.address.toLowerCase() : '';
  };
  const creatorFor = wallet => creators?.creators?.find(c => c.record?.wallet?.toLowerCase() === wallet)?.record || null;
  const picture = value => { try { return value ? win.DecentCreatorImages?.imageUrl(value) || '' : ''; } catch { return ''; } };
  const ipfsApiUrl = () => LOCAL_IPFS_API;
  const pinnedRecord = wallet => { try { return JSON.parse(win.localStorage.getItem(pinnedKey(wallet)) || 'null'); } catch { return null; } };
  const json = async (url, init) => {
    const response = await fetchImpl(url, init);
    const value = await response.json();
    if (!response.ok) throw new Error(value.error || `Request failed (${response.status})`);
    return value;
  };
  const service = () => serviceBase(config.serviceUrl);
  async function readState(body) {
    const value = await json(`${service()}${PINNER_PATH}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(180000) } : { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    return validatePinnerState(value);
  }
  async function wallet() {
    const current = win.decentCanopyWallet, raw = walletProvider(win);
    if (!current?.address || current.chainId !== 8453 || !raw) throw new Error('Connect your wallet on Base using the header');
    const provider = new win.ethers.BrowserProvider(raw);
    const signer = await provider.getSigner();
    const check = async () => {
      const accounts = await raw.request({ method: 'eth_accounts' });
      if (raw !== walletProvider(win) || !sameWallet(win.decentCanopyWallet, current) || accounts[0]?.toLowerCase() !== current.address.toLowerCase() ||
          (await signer.getAddress()).toLowerCase() !== current.address.toLowerCase()) throw new Error('Wallet changed; refresh before continuing');
    };
    await check();
    return { address: current.address.toLowerCase(), signer, check };
  }
  async function signed(action, { wallet: subject, peerId, peerAddresses }) {
    const w = await wallet();
    const fresh = await readState();
    if (!fresh.ready || fresh.rewardStatus !== 'active') throw new Error(fresh.lastError || 'Pinner checks are restoring; try again shortly');
    const body = { action, address: w.address, wallet: subject, peerId, revision: fresh.revision,
      nonce: crypto.randomUUID(), issuedAt: new Date().toISOString(), ...(peerAddresses === undefined ? {} : { peerAddresses }) };
    body.signature = await w.signer.signMessage(buildPinnerCommandMessage({ ...body, origin: win.location.origin }, 'decentcanopy'));
    await w.check();
    state = await readState(body);
    return state;
  }
  const status = (text, error = false) => { if (line) { line.textContent = text; line.classList.toggle('is-error', error); } };
  async function run(action) {
    if (busy) return;
    busy = true; render();
    let message = '', failed = false;
    try { message = await action() || ''; }
    catch (error) { failed = true; message = `${error.shortMessage || error.message}. Node steps sign messages only; nothing was paid.`; }
    finally {
      busy = false;
      try { state = await readState(); } catch (error) { failed = true; message = `${message} Refresh failed: ${error.message}`; }
      render(); status(message, failed);
    }
  }
  const button = (label, action, parent, className = '') => {
    const node = el('button', label, `toolbar-btn ${className}`.trim());
    node.type = 'button';
    node.disabled = busy || !state?.ready || state.rewardStatus !== 'active';
    node.addEventListener('click', () => run(action));
    parent.append(node);
    return node;
  };

  function potChip() {
    const pot = el('button', undefined, 'cp-pot');
    pot.type = 'button';
    const fund = funds?.find(item => item.slug === 'dcanopy-pinners');
    const balances = fund?.balances || {};
    const shown = ['eth', 'usdc', 'ommm'].filter(asset => balances[asset] && BigInt(balances[asset]) > 0n);
    pot.append(el('span', '📌', 'cp-pot-icon'), el('span', fund ? shown.length ? shown.map(asset => formatFundUnits(balances[asset], asset)).join(' · ')
      : 'empty · fund it' : 'reading fund…', 'cp-pot-amount'), el('small', 'pinner fund ⚸ Fund Us'));
    pot.setAttribute('aria-label', 'Pinner fund balance. Open Fund Us');
    pot.addEventListener('click', () => win.dispatchEvent(new CustomEvent('decentcanopy:fund-us-open', { detail: { slug: 'dcanopy-pinners' } })));
    return pot;
  }

  // Canopy pinners hold every Canopy-held app; another branch's pinners hold only that branch's CIDs.
  function pinnerNodes() {
    const merged = new Map();
    const addAll = (list, program) => {
      for (const pinner of list || []) {
        const node = merged.get(pinner.wallet) || { ...pinner, programs: [] };
        node.programs.push(program);
        merged.set(pinner.wallet, node);
      }
    };
    addAll(state.participants, 'decentcanopy');
    for (const [id, value] of Object.entries(branchStates)) addAll(value?.participants, id);
    return [...merged.values()];
  }
  const branchById = id => branches.find(item => item.id === id);
  const canopyHeld = id => id === 'canopy' || Object.hasOwn(manifest.apps || {}, id) && !branchById(id);

  function constellation(web) {
    const nodes = pinnerNodes().slice(0, MAX_NODES);
    const you = connected();
    const map = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group',
      'aria-label': `Pinner Canopy: ${web.length} branches and apps, held by ${nodes.length} community node${nodes.length === 1 ? '' : 's'}. Lines show what is held, not network traffic or location.` });
    const defs = svg('defs', {});
    const glow = svg('radialGradient', { id: 'cp-hub-glow' });
    glow.append(svg('stop', { offset: '0%', 'stop-color': '#7ee2a8', 'stop-opacity': '.38' }), svg('stop', { offset: '100%', 'stop-color': '#7ee2a8', 'stop-opacity': '0' }));
    defs.append(glow);
    let clips = 0;
    const clipFor = (x, y, r) => {
      const id = `cp-clip-${++clips}`;
      const clip = svg('clipPath', { id });
      clip.append(svg('circle', { cx: x, cy: y, r }));
      defs.append(clip);
      return `url(#${id})`;
    };
    map.append(defs);
    const sky = svg('g', { class: 'cp-sky', 'aria-hidden': 'true' });
    let seed = 11;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let star = 0; star < 70; star++) {
      sky.append(svg('circle', { cx: (rand() * W).toFixed(1), cy: (rand() * H).toFixed(1), r: (rand() * 1.1 + 0.3).toFixed(2),
        class: 'cp-star', style: `--d:${(rand() * 4).toFixed(2)}s;opacity:${(rand() * 0.4 + 0.15).toFixed(2)}` }));
    }
    for (const [rx, ry] of [[APP_RX, APP_RY], [236, 236 * SQUASH]]) sky.append(svg('ellipse', { cx: CX, cy: CY, rx, ry, class: 'cp-orbit' }));
    sky.append(svg('circle', { cx: CX, cy: CY, r: 120, fill: 'url(#cp-hub-glow)' }));
    map.append(sky);
    const webs = svg('g', { class: 'cp-webs', 'aria-hidden': 'true' });
    const motes = svg('g', { class: 'cp-motes', 'aria-hidden': 'true' });
    const dots = svg('g', {});
    const curve = (x0, y0, x1, y1, bend) => {
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = x1 - x0, dy = y1 - y0;
      return `M ${x0.toFixed(1)} ${y0.toFixed(1)} Q ${(mx - dy * bend).toFixed(1)} ${(my + dx * bend).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    };
    const focusable = (group, key, label) => {
      Object.entries({ tabindex: '0', role: 'button', 'aria-label': label, 'aria-pressed': String(selected === key) })
        .forEach(([k, v]) => group.setAttribute(k, v));
      group.dataset.node = key;
      const choose = () => {
        selected = selected === key ? 'canopy' : key;
        if (branchById(selected)?.program === 'live') branch = selected;
        else if (canopyHeld(selected)) branch = 'decentcanopy';
        render();
        root.querySelector(`[data-node="${CSS.escape(selected)}"]`)?.focus();
      };
      group.addEventListener('click', choose);
      group.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(); } });
    };
    const portrait = (group, x, y, r, sources) => {
      const list = [...new Set(sources.flatMap(imageSources))];
      if (!list.length) return;
      const image = svg('image', { x: x - r, y: y - r, width: r * 2, height: r * 2, 'clip-path': clipFor(x, y, r - 1),
        preserveAspectRatio: 'xMidYMid slice', class: 'cp-portrait' });
      const attempt = index => {
        if (index >= list.length) { image.remove(); group.classList.remove('has-portrait'); return; }
        image.onerror = () => attempt(index + 1);
        image.onload = () => group.querySelector('.cp-glyph')?.remove();
        image.setAttribute('href', list[index]);
      };
      group.querySelector('.cp-status, .cp-app-count')?.before(image);
      group.classList.add('has-portrait');
      attempt(0);
    };
    const appPos = new Map();
    web.slice(0, APP_ANGLES.length).forEach((app, index) => {
      const angle = APP_ANGLES[index];
      const x = CX + Math.cos(angle) * APP_RX, y = CY + Math.sin(angle) * APP_RY;
      const planned = app.program === 'planned';
      appPos.set(app.app, { x, y, app });
      for (let strand = 0; strand < app.strands; strand++) {
        const bend = (strand - (app.strands - 1) / 2) * 0.07 + (stableUnit(app.app) - 0.5) * 0.06;
        webs.append(svg('path', { d: curve(CX, CY, x, y, bend), class: `cp-strand${app.branch ? ' is-branch' : ''}${planned ? ' is-planned' : ''}`,
          'stroke-width': app.width, style: `--d:${(strand * 0.4).toFixed(1)}s` }));
      }
      const count = Math.min(26, Math.ceil(app.count / 13));
      for (let mote = 0; mote < count; mote++) {
        const a = mote * GOLDEN_ANGLE, d = app.radius + 6 + Math.sqrt(mote / Math.max(1, count)) * 22;
        motes.append(svg('circle', { cx: (x + Math.cos(a) * d).toFixed(1), cy: (y + Math.sin(a) * d * 0.8).toFixed(1), r: 1.5, class: 'cp-mote',
          style: `--d:${(mote * 0.17).toFixed(2)}s` }));
      }
      const group = svg('g', { class: `cp-app${app.branch ? ' is-branch' : ''}${planned ? ' is-planned' : ''}${selected === app.app ? ' is-selected' : ''}` });
      group.append(svg('circle', { cx: x, cy: y, r: app.radius + 5, class: 'cp-app-halo' }),
        svg('circle', { cx: x, cy: y, r: app.radius, class: 'cp-app-dot' }),
        svg('text', { x, y: y + 6, 'text-anchor': 'middle', class: 'cp-glyph' }, app.icon),
        svg('text', { x, y: y + app.radius + 15, 'text-anchor': 'middle', class: 'cp-label' }, app.label.replace(/^Decent/, 'D·')),
        svg('text', { x, y: y + app.radius + 28, 'text-anchor': 'middle', class: 'cp-app-count' }, planned && !app.count ? '🌱 soon' : `${app.count} CIDs`));
      focusable(group, app.app, planned ? `${app.label}: pinning program coming soon. Inspect`
        : app.branch ? `${app.label}: ${app.count} CIDs in its own pinner program. Inspect` : `${app.label}: ${app.count} CIDs held in the Canopy. Inspect`);
      dots.append(group);
      if (app.image) portrait(group, x, y, app.radius, [app.image]);
      else if (app.ens && win.DecentENS?.artworkProfile) {
        win.DecentENS.artworkProfile(app.ens).then(profile => {
          if (group.isConnected && profile?.avatar) portrait(group, x, y, app.radius, [profile.avatar]);
        }).catch(() => {});
      }
    });
    // CIDs one branch's program holds that a Canopy app also references (DBusk DNFT media on DecentMarket).
    for (const { x, y, app } of appPos.values()) {
      for (const [other, shared] of Object.entries(app.sharedApps || {})) {
        const target = appPos.get(other);
        if (!target || !(shared > 0)) continue;
        const lines = Math.min(5, Math.max(1, Math.round(Math.sqrt(shared) / 1.6)));
        for (let index = 0; index < lines; index++) {
          webs.append(svg('path', { d: curve(x, y, target.x, target.y, 0.16 + index * 0.05), class: 'cp-shared',
            style: `--d:${(index * 0.5).toFixed(1)}s` }));
        }
      }
    }
    nodes.forEach((pinner, index) => {
      const angle = index * GOLDEN_ANGLE + stableUnit(pinner.wallet) * 0.3 - Math.PI / 2;
      const radius = 214 + (nodes.length > 1 ? Math.sqrt(index / (nodes.length - 1)) * 34 : 0);
      const x = CX + Math.cos(angle) * radius, y = CY + Math.sin(angle) * radius * SQUASH;
      const health = pinnerHealth(pinner), mine = pinner.wallet === you;
      for (const { x: ax, y: ay, app } of appPos.values()) {
        const holds = app.branch ? pinner.programs.includes(app.app) : pinner.programs.includes('decentcanopy');
        if (!holds || app.program === 'planned') continue;
        webs.append(svg('path', { d: curve(x, y, ax, ay, 0.12 + stableUnit(pinner.wallet + app.app) * 0.14),
          class: `cp-hold is-${health}`, 'stroke-width': (0.4 + app.share * 3.4).toFixed(2) }));
      }
      const record = creatorFor(pinner.wallet);
      const size = mine ? 15 : 12;
      const glyph = mine ? '✨' : pinner.programs.includes('decentcanopy') ? '📡' : branchById(pinner.programs[0])?.icon || '📡';
      const group = svg('g', { class: `cp-node is-${health}${mine ? ' is-mine' : ''}${selected === pinner.wallet ? ' is-selected' : ''}` });
      group.append(svg('circle', { cx: x, cy: y, r: size * 2, class: 'cp-node-halo' }), svg('circle', { cx: x, cy: y, r: size, class: 'cp-node-dot' }),
        svg('text', { x, y: y + 4.5, 'text-anchor': 'middle', class: 'cp-glyph is-small' }, glyph),
        svg('circle', { cx: x + size * 0.7, cy: y - size * 0.7, r: 3.4, class: 'cp-status' }));
      if (nodes.length <= 12 || mine || selected === pinner.wallet) {
        group.append(svg('text', { x, y: y + size + 14, 'text-anchor': 'middle', class: 'cp-label' }, mine ? 'you' : (record?.name || short(pinner.wallet)).slice(0, 16)));
      }
      focusable(group, pinner.wallet, `${mine ? 'Your node' : record?.name || pinner.wallet}: ${health}. Inspect node`);
      dots.append(group);
      const avatar = picture(record?.avatar);
      if (avatar) portrait(group, x, y, size, [avatar]);
    });
    const hub = svg('g', { class: `cp-hub${selected === 'canopy' ? ' is-selected' : ''}` });
    hub.append(svg('circle', { cx: CX, cy: CY, r: 50, class: 'cp-pulse' }), svg('circle', { cx: CX, cy: CY, r: 38, class: 'cp-hub-core' }),
      svg('image', { href: 'assets/decentcanopy-ens-avatar.jpg', x: CX - 34, y: CY - 34, width: 68, height: 68,
        'clip-path': clipFor(CX, CY, 34), preserveAspectRatio: 'xMidYMid slice' }),
      svg('text', { x: CX, y: CY + 56, 'text-anchor': 'middle', class: 'cp-title' }, 'DecentCanopy'),
      svg('text', { x: CX, y: CY + 70, 'text-anchor': 'middle', class: 'cp-app-count' }, `${manifest.entryCount} CIDs`));
    focusable(hub, 'canopy', `DecentCanopy hub: ${manifest.entryCount} CIDs. Inspect what Canopy pinners hold`);
    map.append(webs, motes, dots, hub);
    const figure = el('figure', undefined, 'cp-map');
    const caption = el('figcaption', undefined, 'cp-legend');
    for (const [kind, text] of [['verified', 'verified · 24h'], ['pending', 'pending'], ['suspended', 'paused'], ['branch', 'own program']]) {
      const chip = el('span', undefined, `cp-legend-chip is-${kind}`);
      chip.append(el('i'), el('span', text));
      caption.append(chip);
    }
    caption.append(infoTip(doc, ['The Canopy maps every branch. Solid webs are data Canopy pinners hold: Supporter DNFTs, DecentMarket, creator records, project sites.',
      'Dashed webs lead to branches with their own pinner program and fund, such as DecentBusking’s music. Each CID is rewarded by one program only.',
      'Each 📡 star is a community node. Lines show what is held, not traffic or geography. Tap any node.'], 'About the Pinner Canopy map'));
    figure.append(map, caption);
    return figure;
  }

  const iconLink = (text, href, label) => {
    const link = Object.assign(el('a', text, 'cp-pill'), { href, target: '_blank', rel: 'noopener noreferrer' });
    link.setAttribute('aria-label', label);
    link.title = label;
    return link;
  };
  function dataLinks() {
    const row = el('p', undefined, 'cp-links');
    const backup = win.decentCanopyIpfsManifest?.cid, site = win.decentCanopyIpfsSite?.cid;
    if (CID(backup || '')) row.append(iconLink('💾 backup ↗', `https://gateway.pinata.cloud/ipfs/${backup}`, 'Open the latest Canopy data backup on IPFS'));
    if (CID(site || '')) row.append(iconLink('🌐 site ↗', `https://${site}.ipfs.inbrowser.link/`, 'Open the whole Canopy site from IPFS'));
    const tools = el('button', '🧰', 'cp-pill');
    tools.type = 'button';
    tools.title = 'Verify or recover the published backup';
    tools.setAttribute('aria-label', tools.title);
    tools.addEventListener('click', () => { dialog.close(); win.CanopyIPFSHost?.capabilities?.backup?.open(); });
    row.append(tools);
    return row;
  }

  function detailCard(web) {
    const card = el('article', undefined, 'cp-card');
    if (selected === 'canopy') {
      card.append(el('strong', `🌳 ${manifest.entryCount} CIDs · Canopy program`));
      const chips = el('p', undefined, 'cp-chips');
      if (manifest.apps?.decentcanopy > 0) chips.append(el('span', `🌳 Canopy ${manifest.apps.decentcanopy}`, 'cp-chip'));
      for (const app of web.filter(item => !item.branch)) chips.append(el('span', `${app.icon} ${app.label.replace(/^Decent/, '')} ${app.count}`, 'cp-chip'));
      card.append(chips, dataLinks(), el('small', `Updated ${new Date(manifest.generatedAt).toLocaleString()} · every 6 hours`));
      card.append(infoTip(doc, ['Canopy pinners hold Canopy records, creators, every Supporter DNFT, DecentMarket data, Agency and project sites.',
        'CIDs another branch already rewards (DecentBusking’s music) stay in that branch’s program, so nothing is paid twice.',
        '💾 opens the signed-off data backup · 🌐 the whole site on IPFS · 🧰 verify or recover it.'], 'About the Canopy dataset'));
      return card;
    }
    const app = web.find(item => item.app === selected);
    if (app) {
      const planned = app.program === 'planned';
      card.append(el('strong', planned ? `${app.icon} ${app.label} · 🌱 pinning program soon`
        : `${app.icon} ${app.label} · ${app.count} CIDs${app.branch ? ' · own program' : ''}`));
      const chips = el('p', undefined, 'cp-chips');
      for (const [kind, count] of Object.entries(app.kinds).sort((a, b) => b[1] - a[1])) chips.append(el('span', `${KIND_LABELS[kind] || kind} ${count}`, 'cp-chip'));
      for (const [other, count] of Object.entries(app.sharedApps || {})) {
        const peer = web.find(item => item.app === other);
        chips.append(el('span', `🔗 ${count} shared with ${peer?.icon || ''} ${(peer?.label || other).replace(/^Decent/, '')}`, 'cp-chip'));
      }
      if (!app.branch) {
        for (const owner of web.filter(item => item.sharedApps?.[app.app])) chips.append(el('span', `${owner.icon} ${owner.sharedApps[app.app]} held by ${owner.label.replace(/^Decent/, '')}`, 'cp-chip'));
      }
      if (chips.childElementCount) card.append(chips);
      if (app.url) card.append(Object.assign(el('a', `Open ${app.label} ↗`, 'cp-link'), { href: app.url, target: '_blank', rel: 'noopener noreferrer' }));
      return card;
    }
    const pinner = pinnerNodes().find(item => item.wallet === selected);
    if (!pinner) return null;
    const record = creatorFor(pinner.wallet), health = pinnerHealth(pinner), standing = dayStanding(pinner);
    const head = el('div', undefined, 'cp-card-head');
    const avatar = picture(record?.avatar);
    head.append(avatar ? img(avatar) : el('span', '📡', 'cp-avatar-glyph'),
      el('strong', `${record?.name || short(pinner.wallet)} · ${health}`));
    const facts = el('p', undefined, 'cp-chips');
    for (const id of pinner.programs) {
      const owner = branchById(id);
      facts.append(el('span', `${owner?.icon || '📡'} ${(owner?.label || id).replace(/^Decent/, '')}`, 'cp-chip'));
    }
    facts.append(el('span', `✓ ${pinner.successfulChecks}`, 'cp-chip'), el('span', `✕ ${pinner.failedChecks}`, 'cp-chip'),
      el('span', `${standing.availabilityPct}% up`, `cp-chip${standing.availabilityOk ? ' is-ok' : ''}`));
    card.append(head, facts, infoTip(doc, [`Peer ${pinner.peerId}`,
      pinner.lastCheck ? `Last check ${new Date(pinner.lastCheck.at).toLocaleString()} · ${pinner.lastCheck.ok ? 'passed' : pinner.lastCheck.reason || 'failed'}` : 'No checks yet.',
      'Counts are this week; campaign days are counted separately per New York day.'], 'Node details'));
    return card;
  }

  // 💻 + IPFS Desktop + wallet + branch checks = rewards (the breathing ENS · ETH seal).
  function processStrip(target = branchById('decentcanopy')) {
    const canopy = target.id === 'decentcanopy';
    const strip = el('ol', undefined, 'cp-flow');
    strip.setAttribute('aria-label', `Your computer plus IPFS Desktop plus your wallet plus ${target.label} checks earns rewards`);
    const steps = [['💻', 'your computer'], ['assets/ipfs-logo.png', 'IPFS Desktop'], ['assets/metamask-logo.png', 'your wallet'],
      [canopy ? 'assets/decentcanopy-ens-avatar.jpg' : target.image || target.icon, `${target.label.replace(/^Decent/, '')} checks`], [BREATHE_IMAGE, 'rewards']];
    steps.forEach(([icon, label], index) => {
      const item = el('li', undefined, `cp-flow-step${index === steps.length - 1 ? ' is-payout' : ''}`);
      item.style.setProperty('--i', String(index));
      const picture = /^(?:assets\/|https:\/\/)/.test(icon);
      const badge = el('span', picture ? undefined : icon, 'cp-flow-icon');
      if (picture) badge.append(img(icon));
      item.append(badge, el('small', label));
      strip.append(item);
      if (index < steps.length - 1) strip.append(el('li', index === steps.length - 2 ? '=' : '+', 'cp-flow-op'));
    });
    return strip;
  }

  function branchPicker() {
    const set = el('fieldset', undefined, 'cp-branches');
    set.append(el('legend', '📌 Pin & earn with'));
    const you = connected();
    for (const item of branches) {
      const live = item.program === 'live';
      const joined = !!you && (item.id === 'decentcanopy' ? state.participants : branchStates[item.id]?.participants || [])
        .some(pinner => pinner.wallet === you);
      const option = el('label', undefined, `cp-branch${branch === item.id ? ' is-active' : ''}${live ? '' : ' is-soon'}`);
      const input = Object.assign(doc.createElement('input'), { type: 'radio', name: 'cp-branch', value: item.id,
        checked: branch === item.id, disabled: !live });
      input.addEventListener('change', () => {
        branch = item.id;
        selected = item.id === 'decentcanopy' ? 'canopy' : item.id;
        render();
        root.querySelector(`input[name="cp-branch"][value="${CSS.escape(item.id)}"]`)?.focus();
      });
      const icon = el('span', item.image ? undefined : item.icon, 'cp-branch-icon');
      if (item.image) icon.append(img(item.image));
      option.append(input, icon, el('span', item.label.replace(/^Decent/, 'D·'), 'cp-branch-name'),
        el('small', !live ? '🌱 soon' : joined ? '✓ joined' : item.affiliation === 'ally' ? '🤝 ally' : '● live', 'cp-branch-mark'));
      option.title = item.holds ? `${item.label}: ${item.holds}` : item.label;
      set.append(option);
    }
    return set;
  }

  // Another branch's program runs in its own dapp (its own profile rules and fund); the Canopy hands off.
  function branchProgram(target) {
    const section = el('section', undefined, 'cp-mine cp-program');
    const head = el('div', undefined, 'cp-section-head');
    head.append(el('h3', `${target.icon} ${target.label} pinners`), infoTip(doc, [
      `${target.label} runs its own pinner fund and checks for ${target.holds || 'its data'}.`,
      `Those ${target.entryCount} CIDs are rewarded there, not here, so no CID is paid twice.`,
      'Join inside the branch with its own profile rules. One IPFS Desktop node can serve every branch.'], `About ${target.label} pinning`));
    section.append(head, processStrip(target));
    const value = branchStates[target.id];
    const you = connected(), mine = value?.participants.find(pinner => pinner.wallet === you);
    const chips = el('p', undefined, 'cp-chips');
    chips.append(el('span', `📌 ${target.entryCount} CIDs`, 'cp-chip'));
    if (value) {
      const summary = networkSummary(value.participants);
      chips.append(el('span', `📡 ${summary.approved} node${summary.approved === 1 ? '' : 's'}`, 'cp-chip'), el('span', `✓ ${summary.verified} verified`, 'cp-chip'));
      if (value.potUnits) chips.append(el('span', `💵 ${formatFundUnits(value.potUnits, 'usdc')} pot`, 'cp-chip is-ok'));
    }
    if (mine) chips.append(el('span', `✨ your node · ${pinnerHealth(mine)}`, 'cp-chip is-ok'));
    section.append(chips);
    const actions = el('div', undefined, 'cp-actions');
    if (target.joinUrl) {
      actions.append(Object.assign(el('a', mine ? `${target.icon} Open my ${target.label} node ↗` : `${target.icon} Join in ${target.label} ↗`,
        'toolbar-btn is-primary'), { href: target.joinUrl, target: '_blank', rel: 'noopener noreferrer' }));
    }
    section.append(actions);
    return section;
  }

  function myNode() {
    const section = el('section', undefined, 'cp-mine');
    const head = el('div', undefined, 'cp-section-head');
    head.append(el('h3', '📡 My node'), infoTip(doc, ['1 · Connect your Base wallet and publish your signed Canopy creator.',
      '2 · Run IPFS Desktop and allow this site in its API CORS (📖 Guide), then Join: you sign a free message and pin a tiny ownership marker.',
      '3 · Pin the Canopy so your node holds every manifest CID.',
      '4 · A steward verifies and approves your node. Checks then run about hourly, even with this page closed.',
      '5 · In a pinner campaign, each New York day with 20+ checks and 90%+ passing counts. Finish the required days to claim.'], 'How Canopy pinning works'));
    section.append(head, processStrip());
    const you = connected(), record = you ? creatorFor(you) : null, mine = state.participants.find(p => p.wallet === you);
    const pinned = pinnedRecord(you);
    const list = el('ul', undefined, 'cp-checklist');
    const item = (done, icon, text, extra, waiting = false) => {
      const row = el('li', undefined, done ? 'is-done' : waiting ? 'is-waiting' : '');
      const mark = el('span', done ? '✓' : icon, 'cp-check-mark');
      mark.setAttribute('aria-hidden', 'true');
      row.append(mark, el('span', text, 'cp-check-text'));
      if (extra) row.append(extra);
      list.append(row);
    };
    item(!!you, '🦊', you ? `Wallet ${short(you)}` : 'Connect a Base wallet in the header');
    let publish = null;
    if (you && !record) {
      publish = el('button', '🌱 Publish', 'cp-pill');
      publish.type = 'button';
      publish.addEventListener('click', () => { dialog.close(); doc.querySelector('[data-creator-open]')?.click(); });
    }
    item(!!record, '🌱', record ? `Creator ${record.name}` : 'Signed Canopy creator', publish);
    item(!!mine, '📡', mine ? `Node ${short(mine.peerId)}` : 'Join with IPFS Desktop', mine ? null
      : infoTip(doc, 'Join reads your IPFS Desktop peer, asks for a free signature and pins a private ownership marker the verifier probes.'));
    item(!!pinned?.ok && pinned.generatedAt === manifest.generatedAt, '📌', pinned?.ok ? pinned.generatedAt === manifest.generatedAt
      ? `Canopy pinned · ${pinned.ok} CIDs` : 'Canopy updated · pin again' : 'Pin the Canopy', null, !!pinned?.ok && pinned.generatedAt !== manifest.generatedAt);
    item(mine?.status === 'active', '⚸', mine ? mine.status === 'active' ? 'Steward approved' : `Approval ${mine.status}` : 'Steward approval', null, mine?.status === 'pending');
    section.append(list);
    if (mine) {
      const standing = dayStanding(mine);
      const meter = el('meter');
      Object.assign(meter, { min: 0, max: PINNER_POLICY.minimumChecks, value: Math.min(standing.total, PINNER_POLICY.minimumChecks) });
      meter.setAttribute('aria-label', 'Checks this week toward 20');
      const card = el('div', undefined, 'cp-personal');
      card.append(el('strong', `${mine.successfulChecks} ✓ · ${mine.failedChecks} ✕ · ${standing.availabilityPct}% up`), meter);
      if (mine.status === 'active' && Number.isFinite(Date.parse(mine.nextCheckAt))) card.append(el('small', `Next check ${new Date(mine.nextCheckAt).toLocaleTimeString()}`));
      if (mine.lastCheck && !mine.lastCheck.ok) card.append(infoTip(doc, [`Last check: ${mine.lastCheck.reason || 'failed'}`,
        'After a power or router restart: reopen IPFS Desktop, wait for Public reachability, then Check my setup. Keep your marker.'], 'Last check'));
      section.append(card);
    }
    const actions = el('div', undefined, 'cp-actions');
    const join = button(mine ? '♻ Replace marker' : '📡 Join with this node', async () => {
      if (mine && !win.confirm('Replace the marker only if Check my setup says it is missing or you changed computers. Your node returns to pending approval. Continue?')) return 'Marker unchanged.';
      const w = await wallet();
      status('Reading your IPFS Desktop peer…');
      const identity = await readLocalPinnerIdentity({ ipfsApiUrl: ipfsApiUrl(), fetchImpl });
      status('Sign the free enrollment message in your wallet…');
      await signed('enroll', { wallet: w.address, ...identity });
      status('Pinning your ownership marker in IPFS Desktop…');
      await pinPinnerOwnership({ ownership: state.ownership, ipfsApiUrl: ipfsApiUrl(), fetchImpl });
      rememberCanopyNode(win.localStorage);
      diagnostics = undefined;
      return 'Node joined ✓ Next: 📌 Pin the Canopy, then wait for steward approval. Keep IPFS Desktop running.';
    }, actions, mine ? '' : 'is-primary');
    if (!mine && (!you || !record)) join.disabled = true;
    if (mine && diagnostics?.markerPinned) join.hidden = true;
    const pin = button(pinRun ? `📌 Pinning ${pinRun.done}/${pinRun.total}…` : '📌 Pin the Canopy', pinCanopy, actions, mine && !pinned?.ok ? 'is-primary' : '');
    pin.disabled ||= !!pinRun;
    pin.dataset.pinRun = '';
    if (mine) button('🩺 Check my setup', async () => {
      const identity = await readLocalPinnerIdentity({ ipfsApiUrl: ipfsApiUrl(), fetchImpl });
      if (identity.peerId !== mine.peerId) throw new Error('IPFS Desktop is running a different peer than your registered node');
      status('Sign the free diagnostic message; the verifier will dial your node…');
      await signed('diagnose', { wallet: you, ...identity });
      const report = state.diagnostics;
      if (!report || typeof report.ownershipCheck?.ok !== 'boolean') throw new Error('Invalid diagnostic response');
      let local = null;
      try { local = await inspectLocalPinnerSetup({ peerId: mine.peerId, ownershipCid: report.ownershipCid, ipfsApiUrl: ipfsApiUrl(), fetchImpl }); }
      catch (error) { local = { error: error.message }; }
      diagnostics = { markerPinned: !!local?.markerPinned, reachability: local?.reachability || 'Unknown', localError: local?.error || '',
        ownership: report.ownershipCheck, content: report.contentCheck };
      const ok = diagnostics.markerPinned && report.ownershipCheck.ok && report.contentCheck?.ok !== false;
      return ok ? (mine.status === 'active' ? 'Setup verified ✓ Scheduled checks continue automatically.' : 'Setup verified ✓ Waiting for steward approval.')
        : 'See the setup report below. Nothing was reset, approved or paid.';
    }, actions);
    const guide = Object.assign(el('a', '📖 Guide', 'cp-pill'), { href: PINNER_GUIDE,
      target: '_blank', rel: 'noopener noreferrer' });
    actions.append(guide);
    section.append(actions);
    if (pinRun) {
      const meter = el('meter');
      Object.assign(meter, { min: 0, max: pinRun.total, value: pinRun.done });
      meter.setAttribute('aria-label', 'Canopy CIDs pinned');
      section.append(meter);
    }
    if (diagnostics) {
      const report = el('section', undefined, 'cp-card cp-report');
      report.append(el('strong', '🩺 Setup report'));
      const row = (ok, text) => report.append(el('p', `${ok === null ? '○' : ok ? '✓' : '✕'} ${text}`, ok === false ? 'is-error' : ''));
      if (diagnostics.localError) row(false, `Local check: ${diagnostics.localError}`);
      else {
        row(diagnostics.markerPinned, diagnostics.markerPinned ? 'Ownership marker pinned locally' : 'Marker missing · Replace marker');
        row(diagnostics.reachability === 'Public' ? true : null, `IPFS reachability: ${diagnostics.reachability}`);
      }
      row(diagnostics.ownership.ok, diagnostics.ownership.ok ? 'Verifier reached your marker' : `Verifier could not reach your node: ${diagnostics.ownership.reason || 'failed'}`);
      if (diagnostics.content) row(diagnostics.content.ok, diagnostics.content.ok ? 'Verifier fetched a sampled Canopy CID' : `Sample failed: ${diagnostics.content.reason || 'failed'} · Pin the Canopy`);
      section.append(report);
    }
    return section;
  }

  async function pinCanopy() {
    manifest = validateCanopyManifest(await json(`${service()}${PINNER_PATH}/manifest`, { cache: 'no-store', signal: AbortSignal.timeout(30000) }));
    pinRun = { done: 0, total: manifest.entryCount };
    render();
    let result;
    try {
      // Held CIDs return at once; after 6s a still-searching pin also tries a hash-verified gateway copy.
      result = await pinInLanes(pinOrder(manifest.entries), entry => pinCommunityManifest({ manifest: { schemaVersion: 1, chainId: 8453, entries: [entry] },
        provider: 'local', ipfsApiUrl: ipfsApiUrl(), fetchImpl, carGatewayUrl: CANOPY_CAR_GATEWAYS, gatewayAfterMs: 6000,
        pinTimeoutMs: 2 * 60000, carTimeoutMs: 10 * 60000 }), { onProgress: ({ completed, active }) => {
        pinRun.done = completed;
        const meter = dialog.querySelector('.cp-mine meter[aria-label="Canopy CIDs pinned"]');
        if (meter) meter.value = completed;
        const pinButton = dialog.querySelector('[data-pin-run]');
        if (pinButton) pinButton.textContent = `📌 Pinning ${completed}/${pinRun.total}…`;
        status(`📌 ${completed}/${pinRun.total} Canopy CIDs${active ? ` · ⏳ ${active} fetching` : ''}…`);
      } });
    } finally { pinRun = null; }
    const ok = result.successes.length, failures = result.failures;
    if (ok) rememberCanopyNode(win.localStorage);
    try { win.localStorage.setItem(pinnedKey(connected()), JSON.stringify({ ok, failed: failures.length, generatedAt: manifest.generatedAt, at: new Date().toISOString() })); }
    catch {}
    return failures.length ? `Pinned ${ok}/${manifest.entryCount} · 🕳️ ${failures.length} not found on IPFS or gateways yet (first: ${failures[0].error}). Run again later.`
      : `📌 All ${ok} Canopy CIDs pinned ✓ Your node now holds the Canopy.`;
  }

  function adminSection() {
    if (connected() !== state.ownerWallet) return null;
    const section = el('section', undefined, 'cp-admin');
    const head = el('div', undefined, 'cp-section-head');
    head.append(el('h3', '⚸ Steward approvals'), infoTip(doc, 'Approve dials the node and confirms its ownership marker before saving. Suspend pauses its checks and campaign days.', 'About approvals'));
    section.append(head);
    if (!state.participants.length) section.append(el('p', 'No nodes waiting.', 'cp-muted'));
    for (const pinner of state.participants) {
      const row = el('article', undefined, 'cp-admin-row');
      const record = creatorFor(pinner.wallet);
      row.append(el('strong', `${record?.name || short(pinner.wallet)} · ${pinner.status}`), el('code', short(pinner.peerId)));
      button(pinner.status === 'active' ? '⏸ Suspend' : '✓ Verify & approve', async () => {
        status('Sign the steward decision; approval dials the node first…');
        await signed(pinner.status === 'active' ? 'suspend' : 'approve', { wallet: pinner.wallet, peerId: pinner.peerId });
        return 'Steward decision saved.';
      }, row);
      section.append(row);
    }
    return section;
  }

  function render() {
    root.replaceChildren();
    if (!state || !manifest) {
      root.append(el('p', '🛰️ Reading the Canopy pinner network…', 'cp-muted'));
      return;
    }
    const top = el('div', undefined, 'cp-top');
    const summary = networkSummary(state.participants);
    const stats = el('p', undefined, 'cp-stats');
    for (const [value, label] of [[manifest.entryCount, 'CIDs'], [summary.enrolled, 'nodes'], [summary.approved, 'approved'], [summary.verified, 'verified']]) {
      const stat = el('span');
      stat.append(el('strong', String(value)), el('small', label));
      stats.append(stat);
    }
    top.append(stats, potChip());
    root.append(top);
    if (!state.ready || state.rewardStatus !== 'active') root.append(el('p', state.lastError || 'Checks are restoring; joining reopens shortly.', 'cp-muted is-error'));
    const web = canopyWeb(manifest, branches);
    root.append(constellation(web), branchPicker());
    const offers = el('section', undefined, 'cp-card');
    offers.append(el('h3', '📌 Pinning campaigns'));
    for (const campaign of pinningCampaignEntries(campaigns || [])) {
      const link = el('a', campaign.source === 'busking' ? campaign.title : `${campaign.title} · DecentCanopy`);
      link.href = campaign.source === 'busking' ? campaign.link : `?canopyCampaign=${encodeURIComponent(campaign.campaignId)}`;
      const row = el('p');
      row.append(link);
      offers.append(row);
    }
    if (campaignsError) offers.append(el('p', `Campaigns unavailable: ${campaignsError}`, 'cp-muted is-error'));
    else if (offers.childElementCount === 1) offers.append(el('p', campaigns ? 'No open pinning campaigns.' : 'Loading pinning campaigns…', 'cp-muted'));
    root.append(offers);
    const card = detailCard(web);
    if (card) root.append(card);
    const target = branchById(branch);
    root.append(branch === 'decentcanopy' || target?.program !== 'live' ? myNode() : branchProgram(target));
    const admin = adminSection();
    if (admin) root.append(admin);
    line = el('p', '', 'cp-status');
    line.setAttribute('role', 'status');
    line.setAttribute('aria-live', 'polite');
    root.append(line);
  }

  async function ensureConfig() {
    if (!config) config = (await json(`community-rewards.json?t=${Date.now()}`, { cache: 'no-store' })).firstProject;
    return config;
  }
  async function load() {
    if (loading) return loading;
    loading = (async () => {
      render();
      try {
        await ensureConfig();
        const [nextState, nextManifest, index, nextRegistry] = await Promise.all([readState(),
          json(`${service()}${PINNER_PATH}/manifest`, { cache: 'no-store', signal: AbortSignal.timeout(30000) }),
          creators ? Promise.resolve(creators) : json(`data/decent-creators.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null),
          registry ? Promise.resolve(registry) : json(BRANCHES_URL, { cache: 'no-cache' }).catch(() => null)]);
        state = nextState; manifest = validateCanopyManifest(nextManifest); creators = index; registry = nextRegistry;
        branches = pinningBranches(registry, manifest);
        choose(wanted);
        render();
        try {
          const promotions = await json(`${service()}/api/promotions`, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
          if (!Array.isArray(promotions.campaigns)) throw new Error('Invalid campaign response');
          campaigns = promotions.campaigns;
          campaignsError = '';
        } catch (error) {
          campaigns = [];
          campaignsError = error.message;
        }
        render();
        // Other branches' public pinner states are best-effort; the Canopy map renders without them.
        for (const item of branches.filter(entry => entry.program === 'live' && entry.stateUrl && entry.id !== 'decentcanopy')) {
          json(item.stateUrl, { cache: 'no-store', signal: AbortSignal.timeout(20000) }).then(value => {
            const parsed = branchPinners(value, item.id);
            if (parsed) { branchStates[item.id] = parsed; if (dialog.open && !busy) render(); }
          }).catch(() => {});
        }
        if (win.ethers) readCanopyFunds({ ethers: win.ethers }).then(value => { funds = value; if (!busy) render(); }).catch(() => {});
      } catch (error) {
        root.replaceChildren(el('p', `Pinner network unavailable: ${error.message}`, 'cp-muted is-error'));
      } finally { loading = null; }
    })();
    return loading;
  }
  win.addEventListener('decentcanopy:wallet-change', () => { diagnostics = undefined; if (dialog.open && !busy) render(); });
  for (const name of ['decentcanopy:ipfs-manifest', 'decentcanopy:ipfs-site']) {
    win.addEventListener(name, () => { if (dialog.open && !busy && selected === 'canopy') render(); });
  }
  win.addEventListener('decentcanopy:funds-changed', () => {
    if (win.ethers) readCanopyFunds({ ethers: win.ethers }).then(value => { funds = value; if (dialog.open && !busy) render(); }).catch(() => {});
  });
  // Deep links (?pinning=decentbusking) can arrive before the branch registry has loaded.
  function choose(page) {
    if (page && !branches.length) { wanted = page; return; }
    wanted = '';
    if (branchById(page)?.program === 'live') { branch = page; selected = page === 'decentcanopy' ? 'canopy' : page; }
    if (branchById(branch)?.program !== 'live') branch = 'decentcanopy';
  }
  return { load, open(page) {
    choose(page);
    if (!dialog.open) dialog.showModal();
    return load();
  } };
}

if (typeof document !== 'undefined') {
  const dialog = document.getElementById('canopy-pinners-dialog');
  if (dialog) {
    const view = mountCanopyPinners({ dialog });
    document.addEventListener('click', event => {
      const opener = event.target.closest('[data-canopy-pinners-open]');
      if (!opener) return;
      event.preventDefault();
      opener.closest('dialog:not(#canopy-pinners-dialog)')?.close();
      view.open(opener.dataset.canopyPinnersOpen);
    });
    window.addEventListener('decentcanopy:pinners-open', event => view.open(event.detail?.branch));
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    const page = new URLSearchParams(window.location.search).get('pinning');
    if (page !== null) view.open(page || 'decentcanopy');
  }
}
