// Creator-owned ENS homes: project subnames under a creator's own .eth name, and one-transaction record saves.
// Everything is signed and paid by the creator's wallet on Ethereum mainnet; DecentCanopy never holds a name.
import { walletProvider } from './canopy-wallet.mjs';
import { ENS_MAINNET, ENS_GIFT_CHAIN_HEX, ensGiftReadProvider, switchInjectedChain } from './vendor/busking/ens-name-gift.mjs';
import { walletHtml } from './wallet-display.mjs';
import { SUPPORTER_LIST, SUPPORTER_EDITIONS, SUPPORTER_KEYS, listNote, supporterRecords } from './supporter-ens-lists.mjs';

const BASE_HEX = '0x2105';
const AGENCY_ROOT = 'decentagency.eth';
const ZERO = /^0x0{40}$/i;
const NAME = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+eth$/;
const LABEL = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const MAX_EXPIRY = (1n << 64n) - 1n; // The NameWrapper caps a subname's expiry at its parent's.
export const ENS_HOME_FIELDS = Object.freeze([
  ['description', '📝', 'Description'], ['url', '🌐', 'Website'], ['avatar', '🖼️', 'Avatar'], ['header', '🏞️', 'Banner'],
  [SUPPORTER_LIST, '👥', 'Supporter list'], [SUPPORTER_EDITIONS, '🎟️', 'Supporter editions'],
]);
const REGISTRY_ABI = [
  'function owner(bytes32 node) view returns (address)',
  'function resolver(bytes32 node) view returns (address)',
  'function setSubnodeRecord(bytes32 node, bytes32 label, address owner, address resolver, uint64 ttl)',
];
const WRAPPER_ABI = [
  'function ownerOf(uint256 id) view returns (address)',
  'function setSubnodeRecord(bytes32 parentNode, string label, address owner, address resolver, uint64 ttl, uint32 fuses, uint64 expiry) returns (bytes32)',
];
const RESOLVER_ABI = [
  'function text(bytes32 node, string key) view returns (string)',
  'function addr(bytes32 node) view returns (address)',
  'function setText(bytes32 node, string key, string value)',
  'function setAddr(bytes32 node, address a)',
  'function contenthash(bytes32 node) view returns (bytes)',
  'function setContenthash(bytes32 node, bytes hash)',
  'function multicall(bytes[] data) returns (bytes[] results)',
  'function isApprovedForAll(address account, address operator) view returns (bool)',
  'function isApprovedFor(address owner, bytes32 node, address delegate) view returns (bool)',
  'function approve(bytes32 node, address delegate, bool approved)',
];
const CID = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z2-7]{20,100})$/;
const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';
const BASE58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const hex = bytes => [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');

// IPFS content lives in ENS's contenthash record (ENSIP-7): 0xe3 0x01 + CIDv1 bytes (dag-pb or raw, sha2-256).
export function ipfsContenthash(uri) {
  const cid = String(uri || '').replace(/^ipfs:\/\//, '');
  if (!CID.test(cid)) throw new Error('Not an IPFS CID');
  if (cid.startsWith('Qm')) {
    const value = [...cid].reduce((sum, char) => sum * 58n + BigInt(BASE58.indexOf(char)), 0n);
    return `0xe30101701220${value.toString(16).padStart(68, '0').slice(4)}`;
  }
  let bits = 0, buffer = 0; const bytes = [];
  for (const char of cid.slice(1)) {
    buffer = (buffer << 5) | BASE32.indexOf(char); bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((buffer >>> bits) & 255); }
  }
  const value = `0xe301${hex(bytes)}`;
  if (!/^0xe30101(?:55|70)1220[0-9a-f]{64}$/.test(value)) throw new Error('Unsupported IPFS CID');
  return value;
}
// Returns ipfs://<CIDv1 base32> so CIDv0 and v1 spellings of the same content compare equal; other encodings stay as hex.
export function contenthashUri(value) {
  const data = lower(value);
  if (!data || data === '0x') return '';
  if (!/^0xe30101(?:55|70)1220[0-9a-f]{64}$/.test(data)) return data;
  let result = 'b', bits = 0, buffer = 0;
  for (const byte of data.slice(6).match(/../g).map(pair => parseInt(pair, 16))) {
    buffer = ((buffer << 8) | byte) & 0xffff; bits += 8;
    while (bits >= 5) { bits -= 5; result += BASE32[(buffer >>> bits) & 31]; }
  }
  if (bits) result += BASE32[(buffer << (5 - bits)) & 31];
  return `ipfs://${result}`;
}
// A website on IPFS (https://gateway/ipfs/<CID>/ or https://<CID>.ipfs.gateway/) becomes the name's contenthash.
export function ipfsSiteUri(website) {
  let url; try { url = new URL(String(website || '')); } catch { return ''; }
  const path = url.pathname.match(/^\/ipfs\/([^/]+)\/?$/), host = url.hostname.match(/^([a-z0-9]+)\.ipfs\./);
  const cid = path ? path[1] : host && /^\/?$/.test(url.pathname) ? host[1] : '';
  return CID.test(cid) ? `ipfs://${cid}` : '';
}
const lower = value => String(value || '').toLowerCase();
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const validEnsName = value => typeof value === 'string' && value.length <= 255 && NAME.test(value);

// "My Big Project!" → "my-big-project": ASCII so the signed Canopy record accepts it as a project ENS.
export function subnameLabel(value) {
  return String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63).replace(/-+$/, '');
}
export function checkSubname(label, root) {
  const clean = String(label || '').trim().toLowerCase();
  if (!LABEL.test(clean) || clean.length > 63) throw new Error('Use letters, numbers and dashes (no dots or spaces)');
  if (!validEnsName(root)) throw new Error('Choose one of your .eth names as the root');
  const name = `${clean}.${root}`;
  if (!validEnsName(name)) throw new Error('That name is too long');
  return { label: clean, name };
}

// Records Canopy can keep in sync. Empty Canopy fields never clear what is already on ENS.
export function desiredEnsRecords({ description, website, image, banner, wallet, fallbackUrl } = {}) {
  const records = {};
  const put = (key, value) => { const text = String(value || '').trim(); if (text) records[key] = text; };
  put('description', description); put('url', website || fallbackUrl); put('avatar', image); put('header', banner);
  return { records, addr: /^0x[0-9a-f]{40}$/i.test(wallet || '') ? wallet : '', contenthash: ipfsSiteUri(website) };
}
const canonicalContent = uri => { try { return contenthashUri(ipfsContenthash(uri)); } catch { return ''; } };
// What Canopy wants on a name: its own fields plus the supporter lists, merged into what the name already lists.
// An entry without `supporters` (a draft) gets no lists, and a lists failure never blocks the other records.
export async function wantedRecords(entry, live, { ethers, lists = supporterRecords }) {
  const desired = desiredEnsRecords(entry.fields);
  if (entry.supporters) {
    Object.assign(desired.records, await lists(entry.supporters, live.records || {}, { ethers })
      .catch(error => { console.warn('[ENS home] Supporter lists unavailable.', error); return {}; }));
  }
  return desired;
}
export function ensRecordChanges(desired, live = {}) {
  const changes = ENS_HOME_FIELDS.filter(([key]) => desired.records[key] && desired.records[key] !== (live.records?.[key] || ''))
    .map(([key, icon, label]) => {
      const change = { key, icon, label, value: desired.records[key], current: live.records?.[key] || '' };
      return SUPPORTER_KEYS.includes(key) ? { ...change, note: listNote(key, change.value, change.current) } : change;
    });
  if (desired.addr && lower(desired.addr) !== lower(live.addr))
    changes.push({ key: 'addr', icon: '💳', label: 'Ethereum address', value: desired.addr, current: live.addr || '' });
  const content = canonicalContent(desired.contenthash);
  if (content && content !== lower(live.contenthash))
    changes.push({ key: 'contenthash', icon: '📦', label: 'IPFS site', value: content, current: live.contenthash || '' });
  return changes;
}
export function ensRecordCalls(ethers, node, changes) {
  const resolver = new ethers.Interface(RESOLVER_ABI);
  return changes.map(change => change.key === 'addr' ? resolver.encodeFunctionData('setAddr', [node, change.value])
    : change.key === 'contenthash' ? resolver.encodeFunctionData('setContenthash', [node, ipfsContenthash(change.value)])
    : resolver.encodeFunctionData('setText', [node, change.key, change.value]));
}
// Wrapped parents mint through the NameWrapper; unwrapped ones through the registry. Either way the creator owns the subname.
export function subnameTransaction(ethers, parent, label, owner, resolver = ENS_MAINNET.publicResolver) {
  if (parent.wrapped) return { to: ENS_MAINNET.nameWrapper, data: new ethers.Interface(WRAPPER_ABI)
    .encodeFunctionData('setSubnodeRecord', [parent.node, label, owner, resolver, 0, 0, MAX_EXPIRY]) };
  return { to: ENS_MAINNET.registry, data: new ethers.Interface(REGISTRY_ABI)
    .encodeFunctionData('setSubnodeRecord', [parent.node, ethers.id(label), owner, resolver, 0]) };
}

export async function ensNameControl(name, wallet, { ethers, provider = ensGiftReadProvider(ethers) }) {
  const node = ethers.namehash(name), registry = new ethers.Contract(ENS_MAINNET.registry, REGISTRY_ABI, provider);
  const [registryOwner, resolver] = await Promise.all([registry.owner(node), registry.resolver(node)]);
  const wrapped = lower(registryOwner) === ENS_MAINNET.nameWrapper;
  const owner = wrapped ? await new ethers.Contract(ENS_MAINNET.nameWrapper, WRAPPER_ABI, provider).ownerOf(BigInt(node)) : registryOwner;
  const control = { name, node, wrapped, owner: ZERO.test(owner) ? '' : lower(owner), resolver: ZERO.test(resolver) ? '' : lower(resolver),
    controls: !!wallet && lower(owner) === lower(wallet) };
  // The owner can let another wallet edit records (resolver delegate) without giving the name away.
  control.delegated = !control.controls && !!(wallet && control.owner && control.resolver) &&
    await resolverDelegated(control, wallet, { ethers, provider });
  control.editsRecords = control.controls || control.delegated;
  return control;
}
async function resolverDelegated(control, wallet, { ethers, provider }) {
  const resolver = new ethers.Contract(control.resolver, RESOLVER_ABI, provider);
  const [all, one] = await Promise.all([resolver.isApprovedForAll(control.owner, wallet).catch(() => false),
    resolver.isApprovedFor(control.owner, control.node, wallet).catch(() => false)]);
  return Boolean(all || one);
}
// A link the name's owner opens to let `delegate` edit records on `names`; ownership never moves.
export function ensDelegateUrl(base, delegate, names) {
  const url = new URL('index.html', base);
  url.searchParams.set('ens-delegate', lower(delegate));
  url.searchParams.set('ens-names', [...new Set(names.map(lower))].join(','));
  return url.href;
}
// changes: [{ resolver, node, approved }] → one resolver multicall per resolver (normally a single transaction).
export function ensDelegateTransactions(ethers, delegate, changes) {
  const resolver = new ethers.Interface(RESOLVER_ABI), groups = new Map();
  for (const { resolver: to, node, approved } of changes) groups.set(to, [...(groups.get(to) || []),
    resolver.encodeFunctionData('approve', [node, delegate, approved])]);
  return [...groups].map(([to, calls]) => ({ to, data: resolver.encodeFunctionData('multicall', [calls]) }));
}
export async function readEnsRecords(control, { ethers, provider = ensGiftReadProvider(ethers) }) {
  if (!control.resolver) return { records: {}, addr: '', contenthash: '' };
  const resolver = new ethers.Contract(control.resolver, RESOLVER_ABI, provider);
  const read = promise => promise.then(value => value || '', () => '');
  const values = await Promise.all(ENS_HOME_FIELDS.map(([key]) => read(resolver.text(control.node, key))));
  const [addr, content] = await Promise.all([read(resolver.addr(control.node)), read(resolver.contenthash(control.node))]);
  return { records: Object.fromEntries(ENS_HOME_FIELDS.map(([key], i) => [key, values[i]])), addr: ZERO.test(addr) ? '' : addr,
    contenthash: contenthashUri(content) };
}
// Never turn a failed merge-base read into an empty list that could replace live text.
export async function readSupporterTexts(control, { ethers, provider = ensGiftReadProvider(ethers) }) {
  const resolver = new ethers.Contract(control.resolver, RESOLVER_ABI, provider);
  return Object.fromEntries(await Promise.all(SUPPORTER_KEYS.map(async key => [key, await resolver.text(control.node, key)])));
}
// Roots the wallet controls: the creator ENS first, then the wallet's primary name and any other known names.
export async function ensRootChoices(wallet, names, { ethers, provider = ensGiftReadProvider(ethers) }) {
  const primary = await provider.lookupAddress(wallet).catch(() => '');
  // A project at seeds.jolly.eth also suggests jolly.eth as a root.
  const withParents = name => name.split('.').slice(0, -1).map((_, i, labels) => labels.slice(i).join('.') + '.eth');
  const candidates = [...new Set([...names, primary, AGENCY_ROOT].map(lower).filter(validEnsName).flatMap(withParents))];
  const checks = await Promise.all(candidates.map(name => ensNameControl(name, wallet, { ethers, provider }).catch(() => null)));
  // Agency projects default to the Agency root only for its owner; personal choices keep their order.
  const rank = check => [check.name === AGENCY_ROOT ? -1 : check.name === lower(primary) ? 0 : 1, check.name.split('.').length];
  return checks.filter(check => check?.controls)
    .sort((a, b) => rank(a)[0] - rank(b)[0] || rank(a)[1] - rank(b)[1]);
}

async function mainnetSigner(win, wallet) {
  await switchInjectedChain(ENS_GIFT_CHAIN_HEX, walletProvider(win));
  const provider = new win.ethers.BrowserProvider(walletProvider(win));
  if ((await provider.getNetwork()).chainId !== 1n) throw new Error('Switch your wallet to Ethereum mainnet');
  const signer = await provider.getSigner();
  if (lower(await signer.getAddress()) !== lower(wallet)) throw new Error('Switch back to the wallet that owns this project');
  return signer;
}
async function send(signer, tx) {
  const sent = await signer.sendTransaction(tx), receipt = await sent.wait();
  if (Number(receipt?.status) !== 1) throw new Error('The Ethereum transaction did not confirm');
  return receipt.hash || sent.hash;
}

const ensLink = name => `<a href="https://app.ens.domains/${encodeURIComponent(name)}" target="_blank" rel="noopener noreferrer">${escapeHtml(name)} ↗</a>`;
const short = value => value.length > 60 ? `${value.slice(0, 57)}…` : value;

// entries: [{ key, kind: 'creator'|'project', title, ens, fields }] (fields feed desiredEnsRecords). focusKey opens one project; onLinked(key, name) saves the new name to Canopy.
export function openEnsHome({ win = window, wallet, entries, focusKey = '', onLinked = () => {}, offer = false, agencyLists = false, agencyTree = false, agencyProject = false }) {
  const doc = win.document, ethers = win.ethers;
  wallet = lower(wallet);
  if (!ethers || !wallet) return Promise.resolve(null);
  return new Promise(resolve => {
    const dialog = doc.createElement('dialog');
    dialog.className = 'inviter-prompt ens-home';
    dialog.setAttribute('aria-label', 'ENS home');
    dialog.innerHTML = `<div class="inviter-card">
      <button type="button" class="start-close" data-ens-close aria-label="Close">×</button>
      <header class="ens-home-head"><span aria-hidden="true">🪪</span><h2 data-ens-title>ENS home</h2>
        <button type="button" class="inviter-info" aria-expanded="false" aria-controls="ens-home-about" aria-label="About ENS homes">ⓘ</button></header>
      <div id="ens-home-about" class="inviter-info-text" hidden>
        <p>🪪 A subname like <strong>project.yourname.eth</strong> lives under a name you own. It’s yours; DecentCanopy never holds it.</p>
        <p>⛽ Creating it and saving details are Ethereum transactions paid from your wallet. Your project stays on Base.</p>
        <p>💾 Edit your project any time: changes wait here until you save them all with one transaction.</p>
        <p>👥 Supporter lists add the wallets (and ENS names) that hold or once held your project’s editions, and which editions exist. They only ever grow: nothing already on your name is removed.</p>
        <p><a href="https://app.ens.domains/" target="_blank" rel="noopener noreferrer">⭐ ENS dashboard ↗</a></p></div>
      ${!agencyLists && !agencyProject ? '<button type="button" class="toolbar-btn" data-project-tree>🌳 Finish ENS setup · projects &amp; contracts</button>' : ''}
      <div data-ens-body><p class="ens-home-wait">🔎 Reading your ENS names…</p></div>
      <p class="ens-home-status" data-ens-status role="status" aria-live="polite"></p></div>`;
    const $ = selector => dialog.querySelector(selector);
    const say = text => { $('[data-ens-status]').textContent = text; };
    let signer = null, busy = false, linked = null;
    const signerFor = async () => (signer ||= await mainnetSigner(win, wallet));
    const close = () => { if (!busy) dialog.close(); };
    $('[data-ens-close]').onclick = close;
    dialog.oncancel = event => { event.preventDefault(); close(); };
    $('.inviter-info').onclick = event => {
      const about = $('#ens-home-about'); about.hidden = !about.hidden;
      event.currentTarget.setAttribute('aria-expanded', String(!about.hidden));
    };
    dialog.onclose = async () => {
      dialog.remove();
      if (signer) await switchInjectedChain(BASE_HEX, walletProvider(win)).catch(() => {});
      if (linked) await Promise.resolve(onLinked(linked.key, linked.name)).catch(error => console.warn('[ENS home] Link failed.', error));
      resolve(linked);
    };
    const run = async (button, task) => {
      if (busy) return;
      busy = true; dialog.querySelectorAll('button, input, select').forEach(node => { node.disabled = true; });
      try { await task(); }
      catch (error) { say(`⚠️ ${error.shortMessage || error.message}`); if (/wallet|chain|network/i.test(error.message)) signer = null; }
      finally { busy = false; dialog.querySelectorAll('button, input, select').forEach(node => { node.disabled = false; }); }
    };
    $('[data-project-tree]')?.addEventListener('click', event => run(event.currentTarget, async () => {
      const { openProjectEnsTree } = await import('./ens-project-tree-ui.mjs?v=20261216-wallet-choice');
      await openProjectEnsTree({ win, wallet, entries, focusKey, agencyTree });
    }));

    function subnameView(entry, roots) {
      $('[data-ens-title]').textContent = `Give ${entry.title} an ENS home`;
      $('[data-ens-body]').innerHTML = `<form class="ens-home-name" data-ens-subname>
        <div class="ens-home-input"><input data-ens-label maxlength="63" autocomplete="off" spellcheck="false" aria-label="Subname" value="${agencyProject?'':escapeHtml(subnameLabel(entry.title))}">
          <span>.</span>${roots.length > 1 ? `<select data-ens-root aria-label="Your ENS name">${roots.map(r => `<option>${escapeHtml(r.name)}</option>`).join('')}</select>`
            : `<strong data-ens-root-name>${escapeHtml(roots[0].name)}</strong>`}</div>
        <p class="ens-home-preview" data-ens-preview></p>
        <p class="ens-home-note">⛽ One Ethereum transaction from your wallet · you own the name</p>
        <div class="participation-actions"><button type="submit" class="inviter-confirm">✨ Create name</button>
          <button type="button" class="toolbar-btn" data-ens-skip>${offer ? 'Not now' : 'Cancel'}</button></div></form>`;
      const input = $('[data-ens-label]'), root = () => $('[data-ens-root]')?.value || roots[0].name;
      const preview = () => { $('[data-ens-preview]').textContent = `🏡 ${input.value.trim().toLowerCase() || '…'}.${root()}`; say(''); };
      input.oninput = preview; if ($('[data-ens-root]')) $('[data-ens-root]').onchange = preview; preview();
      $('[data-ens-skip]').onclick = close;
      $('[data-ens-subname]').onsubmit = event => { event.preventDefault(); run(event.submitter, async () => {
        const { label, name } = checkSubname(input.value, root());
        const parent = await ensNameControl(root(), wallet, { ethers });
        if (!parent.controls) throw new Error(`This wallet no longer manages ${parent.name}`);
        const child = await ensNameControl(name, wallet, { ethers });
        if (child.owner && !child.controls) throw new Error(`${name} already belongs to someone else; try another`);
        if (!child.owner && child.resolver) throw new Error(`${name} already has a resolver; review it in ENS Manager`);
        if (!child.owner) {
          say('🔁 Switch your wallet to Ethereum, then approve the transaction…');
          const hash = await send(await signerFor(), subnameTransaction(ethers, parent, label, wallet));
          say(`✅ ${name} is yours · tx ${hash.slice(0, 10)}…`);
        } else say(`✅ ${name} is already yours`);
        linked = { key: entry.key, name };
        entry.ens = name;
        if (agencyProject) {
          $('[data-ens-body]').replaceChildren(); say(`✅ ${name} · link this name in the project's signed Canopy record.`);
          return;
        }
        await changesView([entry], { fresh: !child.owner });
      }); };
      input.focus();
    }

    async function changesView(list, { fresh = false } = {}) {
      const rows = await Promise.all(list.filter(entry => validEnsName(entry.ens)).map(async entry => {
        // Public RPCs can lag a just-confirmed block, so a name we just created is trusted as ours.
        const control = fresh ? { name: entry.ens, node: ethers.namehash(entry.ens), owner: wallet, controls: true, editsRecords: true, resolver: ENS_MAINNET.publicResolver }
          : await ensNameControl(entry.ens, wallet, { ethers }).catch(() => null);
        if (agencyLists) {
          if (!control?.editsRecords || !control.resolver) return { entry, control, changes: [] };
          try {
            const records = await readSupporterTexts(control, { ethers });
            const desired = await supporterRecords(entry.supporters, records, { ethers });
            return { entry, control, changes: ensRecordChanges({ records: desired }, { records }) };
          } catch (error) {
            return { entry, control, changes: [], error: `Could not compare supporter records: ${error.shortMessage || error.message}` };
          }
        }
        const live = control?.resolver && !fresh ? await readEnsRecords(control, { ethers }) : { records: {}, addr: '' };
        return { entry, control, changes: control?.editsRecords ? ensRecordChanges(await wantedRecords(entry, live, { ethers }), live) : [] };
      }));
      const missing = offer ? [] : list.filter(entry => entry.kind === 'project' && !entry.ens);
      const total = rows.reduce((sum, row) => sum + row.changes.length, 0);
      $('[data-ens-title]').textContent = total ? `${total} ENS update${total === 1 ? '' : 's'} ready` : 'Your ENS names';
      const section = ({ entry, control, changes, error }, i) => `<section class="ens-home-entry">
        <h3>${entry.kind === 'creator' ? '👤' : '🌱'} ${escapeHtml(entry.title)} · ${ensLink(entry.ens)}</h3>
        ${!control ? '<p class="ens-home-note">⚠️ Couldn’t read this name right now.</p>'
          : !control.editsRecords ? `<p class="ens-home-note">🔒 Owned by ${control.owner ? walletHtml(control.owner) : 'another wallet'} · ask the owner to let this wallet edit</p>`
          : !control.resolver ? '<p class="ens-home-note">⚙️ Set a resolver for this name in the ENS dashboard first.</p>'
          : error ? `<p class="ens-home-note">⚠️ ${escapeHtml(error)}</p>`
          : changes.length ? `<ul class="ens-home-changes">${changes.map((change, j) => `<li><label><input type="checkbox" checked data-ens-change="${i}:${j}">
              <span aria-hidden="true">${change.icon}</span><span><strong>${escapeHtml(change.label)}</strong><small>${change.key === 'addr' ? walletHtml(change.value) : escapeHtml(change.note || short(change.value))}</small></span></label></li>`).join('')}</ul>`
          : '<p class="ens-home-note">✅ Up to date</p>'}</section>`;
      const locked = rows.filter(row => row.control?.owner && !row.control.editsRecords && row.control.resolver);
      $('[data-ens-body]').innerHTML = `${rows.map(section).join('')}
        ${locked.length ? `<section class="ens-home-entry"><p class="ens-home-note">🔑 Open this link with the owner wallet to let this wallet edit ${locked.length === 1 ? 'that name' : `these ${locked.length} names`}. The names stay theirs.</p>
          <button type="button" class="toolbar-btn" data-ens-ask>🔗 Copy approval link</button></section>` : ''}
        ${missing.map(entry => `<section class="ens-home-entry"><h3>🌱 ${escapeHtml(entry.title)}</h3>
          <button type="button" class="toolbar-btn" data-ens-make="${escapeHtml(entry.key)}">✨ Make an ENS home</button></section>`).join('')}
        ${!rows.length && !missing.length ? '<p class="ens-home-note">No ENS names yet · add one in your profile or <a href="https://app.ens.domains/" target="_blank" rel="noopener noreferrer">get one ↗</a></p>' : ''}
        <div class="participation-actions">${total ? `<button type="button" class="inviter-confirm" data-ens-save>💾 Save changes</button>` : ''}
          <button type="button" class="toolbar-btn" data-ens-later>${total ? 'Later' : 'Done'}</button></div>
        ${total ? '<p class="ens-home-note">⛽ One Ethereum transaction per resolver for the records you tick</p>' : ''}`;
      $('[data-ens-later]').onclick = close;
      $('[data-ens-ask]')?.addEventListener('click', async () => {
        const link = ensDelegateUrl(win.location.href, wallet, locked.map(row => row.control.name));
        try { await win.navigator.clipboard.writeText(link); say('📋 Link copied · open it with the owner wallet'); }
        catch { say(link); }
      });
      dialog.querySelectorAll('[data-ens-make]').forEach(button => { button.onclick = () => run(button, async () => {
        const entry = list.find(item => item.key === button.dataset.ensMake);
        const roots = await ensRootChoices(wallet, list.map(item => item.ens), { ethers });
        if (!roots.length) throw new Error('Add your own .eth name to your creator profile first');
        subnameView(entry, roots);
      }); });
      $('[data-ens-save]')?.addEventListener('click', event => run(event.currentTarget, async () => {
        const picked = new Map(), selected = new Map();
        dialog.querySelectorAll('[data-ens-change]:checked').forEach(box => {
          const [i, j] = box.dataset.ensChange.split(':').map(Number), row = rows[i];
          if (agencyLists) selected.set(row, [...(selected.get(row) || []), row.changes[j]]);
          const group = picked.get(row.control.resolver) || [];
          group.push(...ensRecordCalls(ethers, row.control.node, [row.changes[j]]));
          picked.set(row.control.resolver, group);
        });
        if (!picked.size) throw new Error('Tick at least one change');
        await Promise.all([...selected].map(async ([row, changes]) => {
          const current = await ensNameControl(row.entry.ens, wallet, { ethers });
          if (!current.editsRecords || current.resolver !== row.control.resolver) throw new Error(`Authority changed for ${row.entry.ens}; reopen to review`);
          const records = await readSupporterTexts(current, { ethers });
          if (changes.some(change => records[change.key] !== change.current)) throw new Error(`Records changed for ${row.entry.ens}; reopen to review`);
        }));
        const resolver = new ethers.Interface(RESOLVER_ABI);
        say('🔁 Switch your wallet to Ethereum, then approve the save…');
        for (const [to, calls] of picked) await send(await signerFor(), { to, data: resolver.encodeFunctionData('multicall', [calls]) });
        say('✅ Saved to ENS');
        await changesView(list);
      }));
    }

    doc.body.append(dialog); dialog.showModal();
    (async () => {
      if (agencyLists) entries = win.CanopyOfficeProjects.agencySupporterEntries(await win.DecentENS.loadPublication());
      const focus = focusKey ? entries.find(entry => entry.key === focusKey) : null;
      if (focus && !focus.ens) {
        const roots = agencyProject ? [await ensNameControl(AGENCY_ROOT,wallet,{ethers})].filter(parent=>parent.controls) :
          await ensRootChoices(wallet, entries.map(entry => entry.ens), { ethers });
        if (!roots.length) {
          if (agencyProject) { $('[data-ens-body]').textContent=`Connect the wallet that owns ${AGENCY_ROOT} to create a project name. The Canopy steward and ENS owner can be different wallets.`; return; }
          if (offer) { dialog.close(); return; }
          $('[data-ens-body]').innerHTML = `<p class="ens-home-note">🪪 Add your own .eth name to your creator profile to give projects subnames.</p>
            <p><a href="https://app.ens.domains/" target="_blank" rel="noopener noreferrer">⭐ Get a .eth name ↗</a></p>`;
          return;
        }
        subnameView(focus, roots);
      } else await changesView(focus ? [focus] : entries);
    })().catch(error => { say(`⚠️ ${error.message}`); if (offer) dialog.close(); });
  });
}

// The owner's side of an approval link: tick names to let `delegate` edit their records, untick to remove access.
export function openEnsDelegate({ win = window, owner, delegate, names }) {
  const doc = win.document, ethers = win.ethers;
  owner = lower(owner); delegate = lower(delegate);
  names = [...new Set(names.map(lower))].filter(validEnsName).slice(0, 50);
  if (!ethers || !owner || !ethers.isAddress(delegate) || !names.length || owner === delegate) return Promise.resolve(false);
  return new Promise(resolve => {
    const dialog = doc.createElement('dialog');
    dialog.className = 'inviter-prompt ens-home';
    dialog.setAttribute('aria-label', 'Share ENS editing');
    dialog.innerHTML = `<div class="inviter-card">
      <button type="button" class="start-close" data-ens-close aria-label="Close">×</button>
      <header class="ens-home-head"><span aria-hidden="true">🔑</span><h2>Share ENS editing</h2>
        <button type="button" class="inviter-info" aria-expanded="false" aria-controls="ens-delegate-about" aria-label="About sharing ENS editing">ⓘ</button></header>
      <div id="ens-delegate-about" class="inviter-info-text" hidden>
        <p>🏛️ The names stay with this wallet. ${walletHtml(delegate)} can only change their details (website, artwork, description).</p>
        <p>🚫 It can’t transfer them, make subnames or renew them. Untick a name and save to take access back.</p></div>
      <p>Let ${walletHtml(delegate)} edit:</p>
      <div data-ens-body><p class="ens-home-wait">🔎 Reading names…</p></div>
      <p class="ens-home-status" data-ens-status role="status" aria-live="polite"></p></div>`;
    const $ = selector => dialog.querySelector(selector);
    const say = text => { $('[data-ens-status]').textContent = text; };
    let busy = false, saved = false, signer = null;
    const close = () => { if (!busy) dialog.close(); };
    $('[data-ens-close]').onclick = close;
    dialog.oncancel = event => { event.preventDefault(); close(); };
    $('.inviter-info').onclick = event => {
      const about = $('#ens-delegate-about'); about.hidden = !about.hidden;
      event.currentTarget.setAttribute('aria-expanded', String(!about.hidden));
    };
    dialog.onclose = async () => {
      dialog.remove();
      if (signer) await switchInjectedChain(BASE_HEX, walletProvider(win)).catch(() => {});
      resolve(saved);
    };
    async function render() {
      const rows = await Promise.all(names.map(name => ensNameControl(name, delegate, { ethers }).catch(() => ({ name }))));
      const mine = rows.filter(row => row.owner === owner && row.resolver);
      $('[data-ens-body]').innerHTML = `<ul class="ens-home-changes">${rows.map(row => {
        const i = mine.indexOf(row);
        return i < 0 ? `<li><label><span aria-hidden="true">🔒</span><span><strong>${escapeHtml(row.name)}</strong><small>${row.owner ? 'Owned by another wallet' : 'Couldn’t read this name'}</small></span></label></li>`
          : `<li><label><input type="checkbox" data-ens-pick="${i}" checked><span aria-hidden="true">${row.delegated ? '✅' : '🪪'}</span>
            <span><strong>${escapeHtml(row.name)}</strong><small>${row.delegated ? 'Can edit now' : 'Not yet'}</small></span></label></li>`;
      }).join('')}</ul>
        <div class="participation-actions">${mine.length ? '<button type="button" class="inviter-confirm" data-ens-share>💾 Save</button>' : ''}
          <button type="button" class="toolbar-btn" data-ens-done>Done</button></div>
        ${mine.length ? '<p class="ens-home-note">⛽ One Ethereum transaction</p>' : '<p class="ens-home-note">🔁 Connect the wallet that owns these names</p>'}`;
      $('[data-ens-done]').onclick = close;
      $('[data-ens-share]')?.addEventListener('click', async () => {
        if (busy) return;
        const picks = [...dialog.querySelectorAll('[data-ens-pick]')].map(box => [mine[Number(box.dataset.ensPick)], box.checked]);
        const grant = picks.filter(([row, on]) => on && !row.delegated).map(([row]) => row);
        const revoke = picks.filter(([row, on]) => !on && row.delegated).map(([row]) => row);
        if (!grant.length && !revoke.length) { say('Nothing changed'); return; }
        busy = true; dialog.querySelectorAll('button, input').forEach(node => { node.disabled = true; });
        try {
          say('🔁 Switch your wallet to Ethereum, then approve…');
          signer ||= await mainnetSigner(win, owner);
          const changes = [...grant.map(row => ({ ...row, approved: true })), ...revoke.map(row => ({ ...row, approved: false }))];
          for (const tx of ensDelegateTransactions(ethers, delegate, changes)) await send(signer, tx);
          saved = true; say('✅ Saved · they can edit now');
          await render();
        } catch (error) { say(`⚠️ ${error.shortMessage || error.message}`); signer = null; }
        finally { busy = false; dialog.querySelectorAll('button, input').forEach(node => { node.disabled = false; }); }
      });
    }
    doc.body.append(dialog); dialog.showModal();
    render().catch(error => say(`⚠️ ${error.message}`));
  });
}

// Shows a dot on own-panel ENS buttons when the signed Canopy record differs from live ENS records.
export async function ensPendingCount(wallet, entries, { ethers, provider, lists }) {
  const counts = await Promise.all(entries.filter(entry => validEnsName(entry.ens)).map(async entry => {
    const control = await ensNameControl(entry.ens, wallet, { ethers, provider });
    if (!control.editsRecords || !control.resolver) return 0;
    const live = await readEnsRecords(control, { ethers, provider });
    return ensRecordChanges(await wantedRecords(entry, live, { ethers, lists }), live).length;
  }));
  return counts.reduce((a, b) => a + b, entries.filter(entry=>entry.kind==='project' && !entry.ens).length);
}

async function openAgencyTree(win) {
  try {
    const { openProjectEnsTree } = await import('./ens-project-tree-ui.mjs?v=20261216-wallet-choice');
    const wallet = lower(win.decentCanopyWallet?.address);
    return await openProjectEnsTree({ win, wallet, entries: win.DecentCreators?.ensEntries?.(wallet) || [], agencyTree: true });
  } catch (error) {
    console.warn('[ENS tree] Agency setup unavailable.', error);
    win.alert(`Agency ENS setup unavailable: ${error.message}`);
  }
}

if (typeof document !== 'undefined') {
  // This limits notifications, never registration authority. Every write checks the live parent owner.
  const agencyViewer = async wallet => wallet===window.CanopyPlanningOffice?.JOLLY ||
    wallet===lower((await window.DecentENS.loadPublication()).owner);
  const entriesFor = (wallet, key) => {
    const all = window.DecentCreators?.ensEntries?.(wallet) || [];
    return key ? all.filter(entry => entry.key === key) : all;
  };
  const mount = container => container.querySelectorAll('[data-ens-home]:not([data-ens-mounted])').forEach(button => {
    button.dataset.ensMounted = 'true';
    const wallet = button.dataset.ensHome;
    if (wallet !== lower(window.decentCanopyWallet?.address)) return;
    const key=button.dataset.ensProject;
    const agency = async () => {
      if (!await agencyViewer(wallet)) return {pending:0,unavailable:0};
      const {agencyTree}=await import('./agency-contract-names.mjs');
      const tree = await agencyTree();
      if (!key) return tree;
      const id = window.CanopyOfficeProjects?.signedCatalogId(wallet, key);
      const publication = await window.DecentENS.loadPublication();
      const names = new Set([...entriesFor(wallet,key).map(entry=>entry.ens),
        ...(publication.projects.find(project=>project.id===id)?.names || [])]);
      const rows = tree.items.filter(row=>[...names].some(name=>name && row.name.endsWith(`.${name}`)));
      return { pending:rows.filter(row=>row.state!=='Verified' && row.state!=='Unavailable').length,
        unavailable:rows.filter(row=>row.state==='Unavailable').length };
    };
    const parts = new Map();
    const paint = () => {
      if (!button.isConnected || wallet!==lower(window.decentCanopyWallet?.address)) return;
      const count=[...parts.values()].reduce((sum,part)=>sum+part.pending,0);
      const partial=[...parts.values()].some(part=>part.unavailable), loading=parts.size<2;
      const dot = button.querySelector('[data-ens-pending]');
      if (dot) { dot.hidden = !count && !partial && !loading; dot.textContent = count ? `${count}${partial||loading?'+':''}` : partial?'?':loading?'…':''; }
      button.title = `${count} ENS update${count === 1 ? '' : 's'} to review${partial?' · some checks unavailable':''}${loading?' · checking…':''}`;
      button.setAttribute('aria-label',button.title);
    };
    paint();
    [ensPendingCount(wallet, entriesFor(wallet,key), { ethers: window.ethers }).then(pending=>({pending})),agency()]
      .forEach((read,i)=>read.then(value=>parts.set(i,value),error=>{
        console.warn('[ENS home] Pending check unavailable.',error);
        parts.set(i,{pending:0,unavailable:1});
      }).then(paint));
  });
  document.addEventListener('click', async event => {
    const button = event.target.closest('[data-ens-home]');
    if (!button || button.dataset.ensHome !== lower(window.decentCanopyWallet?.address)) return;
    const wallet = button.dataset.ensHome, key = button.dataset.ensProject || '';
    let agencyTree=false;
    try { agencyTree=!key && await agencyViewer(wallet); }
    catch (error) { console.warn('[ENS home] Agency identity unavailable.',error); }
    if (wallet!==lower(window.decentCanopyWallet?.address)) return;
    openEnsHome({ wallet, entries: entriesFor(wallet), focusKey: key, agencyTree,
      onLinked: (projectKey, name) => window.DecentCreators?.linkProjectEns?.(projectKey, name) })
      .then(() => { if (button.parentElement) {button.removeAttribute('data-ens-mounted'); mount(button.parentElement);} });
  });
  // ?ens-delegate=<wallet>&ens-names=a.eth,b.eth opens the owner's approval once their wallet is connected.
  let delegateAsked = false;
  const askDelegate = () => {
    const params = new URL(location.href).searchParams, owner = lower(window.decentCanopyWallet?.address);
    if (delegateAsked || !params.get('ens-delegate') || !owner || !window.ethers) return;
    delegateAsked = true;
    openEnsDelegate({ owner, delegate: params.get('ens-delegate'), names: (params.get('ens-names') || '').split(',') });
  };
  window.addEventListener('decentcanopy:ready', askDelegate);
  window.addEventListener('decentcanopy:wallet-change', askDelegate);
  if (new URL(location.href).searchParams.get('ens-tree')==='agency') void openAgencyTree(window);
  if (new URL(location.href).searchParams.get('ens-supporters') === 'agency') {
    let opened = false;
    const review = () => {
      const wallet = lower(window.decentCanopyWallet?.address);
      if (opened || !window.ethers || !window.DecentENS || !window.CanopyOfficeProjects) return;
      if (!wallet) {
        const status = document.getElementById('wallet-status-message');
        if (status) status.textContent = 'Connect the ENS owner or delegate wallet to review Agency supporter records.';
        return;
      }
      opened = true;
      openEnsHome({ wallet, agencyLists: true });
    };
    window.addEventListener('decentcanopy:ready', review);
    window.addEventListener('decentcanopy:wallet-change', review);
    review();
  }
  const tree = async (options = {}) => {
    const wallet = lower(options.wallet || window.decentCanopyWallet?.address);
    const { openProjectEnsTree } = await import('./ens-project-tree-ui.mjs?v=20261216-wallet-choice');
    return openProjectEnsTree({ wallet, entries: entriesFor(wallet), agencyTree: await agencyViewer(wallet), ...options });
  };
  window.addEventListener('decentcanopy:ens-tree-refresh', () => {
    document.querySelectorAll('[data-ens-home]').forEach(button=>button.removeAttribute('data-ens-mounted'));
    mount(document);
  });
  if (new URL(location.href).searchParams.get('ens-tree') === 'project') {
    import('./ens-project-tree-ui.mjs?v=20261216-wallet-choice').then(({ openProjectEnsTree }) => openProjectEnsTree({ link: location.search }))
      .catch(error => {
        console.warn('[ENS tree] Review link unavailable.', error);
        const status = document.getElementById('wallet-status-message');
        if (status) status.textContent = `ENS tree review unavailable: ${error.message}`;
      });
  }
  window.CanopyEnsHome = { open: openEnsHome, mount, delegate: openEnsDelegate, tree };
}
