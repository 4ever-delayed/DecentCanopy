/* global DecentCreatorRecords, ethers, GTPData */
(function () {
  'use strict';
  const KEY = 'decentcanopy-creator-drafts-v1';
  const RECENT = 'decentcanopy-creator-recent-v1', OFFER = 'decentcanopy-ens-offer-v1';
  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let index = { creators: [] }, editingWallet = null, signed = null, generation = 0, lastGraph = { projects: [], associations: [] };
  let publishing = false, uploads = 0;
  const scriptUrl = document.currentScript?.src || '';
  let editingProjectKey = null, editingRecord = null, startingProject = null;
  let githubConnection = null, githubLogin = '', githubBusy = false;
  async function disconnectGitHub() {
    const connection = githubConnection;
    githubConnection = null;
    githubLogin = '';
    if (!connection) return;
    document.querySelectorAll('[data-github-picker]').forEach(picker => {
      picker.hidden = true;
      picker.querySelector('select').replaceChildren();
    });
    await connection.disconnect();
  }
  async function githubRepositories(row, button) {
    if (githubBusy) return;
    githubBusy = true;
    const currentGeneration = generation, output = row.querySelector('[data-github-status]');
    const current = () => generation === currentGeneration && row.isConnected && byId('creator-dialog').open && !publishing;
    button.disabled = true;
    let popup;
    try {
      if (!githubConnection) {
        popup = window.open('about:blank', '_blank', 'width=620,height=760');
        if (!popup) throw new Error('Allow popups for Canopy, then try GitHub sign-in again.');
        popup.opener = null;
        output.textContent = 'Opening GitHub sign-in. Public information only; nothing is published until you select links and sign your profile.';
        const configResponse = await fetch('community-rewards.json', { cache: 'no-store', signal: AbortSignal.timeout(20000) });
        if (!configResponse.ok) throw new Error(`Could not load relay configuration (${configResponse.status}).`);
        const config = await configResponse.json();
        if (!current()) throw new Error('GitHub sign-in cancelled because the editor changed.');
        if (!config.relay?.url) throw new Error('GitHub relay is not configured.');
        const connection = window.CanopyGitHubConnection.create({ relay: config.relay.url });
        githubConnection = connection;
        githubLogin = await connection.connect(popup);
        if (!current() || githubConnection !== connection) throw new Error('GitHub sign-in cancelled because the editor changed.');
      }
      const page = button.hasAttribute('data-github-more') ? Number(button.dataset.page) : 1;
      const connection = githubConnection;
      const result = await connection.repositories(page);
      if (!current() || githubConnection !== connection) return;
      const picker = row.querySelector('[data-github-picker]'), select = picker.querySelector('select');
      if (page === 1) select.replaceChildren();
      const seen = new Set([...select.options].map(option => option.value));
      for (const repo of result.repositories) {
        if (seen.has(repo.url)) continue;
        const option = new Option(`${repo.fullName} · public · checked ${repo.checkedAt}`, repo.url);
        select.add(option);
        seen.add(repo.url);
      }
      const more = picker.querySelector('[data-github-more]');
      more.hidden = result.nextPage === null;
      more.dataset.page = result.nextPage || '';
      picker.hidden = false;
      output.textContent = `Signed in as ${githubLogin} for repository browsing. ${select.options.length} public repositories loaded${result.nextPage ? '; load more to see the next page' : ''}. Choose any number and add them below. Published associations remain self-declared, not proof of ownership.`;
    } catch (error) {
      if (popup) popup.close();
      console.error('[Canopy GitHub connection]', error);
      if (error.statusCode === 401 && githubConnection) {
        try { await disconnectGitHub(); }
        catch (cleanup) { console.error('[Canopy GitHub disconnect]', cleanup); }
        if (current()) output.textContent = `${error.message} Click Sign in with GitHub again to reconnect. Manual public URLs still work. Nothing was published.`;
      } else {
        if (current()) output.textContent = `GitHub connection unavailable: ${error.message} Manual public URLs still work. Nothing was published.`;
      }
      if (!githubLogin && githubConnection) {
        try { await disconnectGitHub(); }
        catch (cleanup) { console.error('[Canopy GitHub disconnect]', cleanup); }
      }
    } finally {
      githubBusy = false;
      button.disabled = false;
    }
  }
  const wallet = () => window.decentCanopyWallet?.address?.toLowerCase() || null;
  const walletProvider = () => window.CanopyWalletAccounts ? window.CanopyWalletAccounts.provider : window.ethereum;
  function panelUrl(address, projectKey = '') {
    const url = new URL('index.html', location.href);
    url.searchParams.set('canopy', 'creators');
    url.searchParams.set('view', '1');
    url.searchParams.set('entity', projectKey ? `decent-project:${address}:${projectKey}` : `decent-creator:${address}`);
    url.searchParams.set('details', '1');
    return url.href;
  }
  const local = () => ['localhost', '127.0.0.1'].includes(location.hostname);
  const indexUrl = () => local() ? 'data/decent-creators.json' : 'https://raw.githubusercontent.com/TheJollyLaMa/DecentCanopy/main/data/decent-creators.json';
  function status(message, error = false) {
    ['creator-status', 'creator-publish-status'].forEach(id => {
      const el = byId(id);
      if (el) { el.textContent = message; el.classList.toggle('is-error', error); }
    });
    byId('creator-status').hidden = !byId('creator-form').hidden;
    if (publishing) byId('creator-publishing-message').textContent = message;
  }
  function publicationStage(title, message, help = 'Please keep this tab open. Editing is paused while we publish. There is nothing else to click here.') {
    if (publishing) {
      byId('creator-publishing-title').textContent = title;
      byId('creator-publishing-help').textContent = help;
    }
    status(message);
  }
  async function fetchIndex(url) {
    const response = await fetch(`${url}?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Creator index could not be loaded (${response.status}).`);
    return response.json();
  }
  async function readIndex() {
    // The live index is newest; the copy bundled with this site (e.g. an IPFS snapshot) keeps working without GitHub.
    let value;
    try {
      value = await fetchIndex(indexUrl());
    } catch (error) {
      if (local()) throw error;
      console.warn('[DecentCreators] Live index unavailable; using the copy bundled with this site.', error);
      value = await fetchIndex('data/decent-creators.json');
    }
    if (value.version !== 1 || !Array.isArray(value.creators)) throw new Error('Unsupported creator index.');
    const seen = new Set();
    value.creators.forEach(entry => {
      if (typeof ethers === 'undefined') throw new Error('Wallet signature verifier unavailable. Reload when it can be loaded.');
      const record = DecentCreatorRecords.verify(entry, ethers.verifyMessage);
      if (JSON.stringify(record) !== JSON.stringify(entry.record) || !DecentCreatorRecords.CID.test(entry.cid)
        || seen.has(record.wallet)) throw new Error('Creator index contains an invalid or duplicate signed profile.');
      seen.add(record.wallet);
    });
    // The indexer commits a moment after publishing, so keep this browser's own newer signed record until it catches up.
    try {
      const recent = JSON.parse(localStorage.getItem(RECENT) || '{}');
      if (!Object.keys(recent).length) throw 0;
      for (const [address, entry] of Object.entries(recent)) {
        const record = DecentCreatorRecords.verify(entry, ethers.verifyMessage);
        const listed = value.creators.find(e => e.record.wallet === record.wallet);
        if (record.wallet !== address || !DecentCreatorRecords.CID.test(entry.cid) || Date.now() - entry.savedAt > 7 * 864e5 ||
          (listed && listed.record.revision >= record.revision)) { delete recent[address]; continue; }
        value.creators = value.creators.filter(e => e !== listed).concat({ record, message: entry.message, signature: entry.signature, cid: entry.cid });
      }
      localStorage.setItem(RECENT, JSON.stringify(recent));
    } catch (error) {
      if (error !== 0) {
        console.warn('[Decent Creators] Recent publication ignored.', error);
        try { localStorage.removeItem(RECENT); } catch { /* storage unavailable */ }
      }
    }
    index = value;
    return index;
  }
  function drafts() {
    const value = localStorage.getItem(KEY);
    return value ? JSON.parse(value) : {};
  }
  function projectDraft(record, saved) {
    if (!saved) return record;
    const source = record.journey.find(j=>j.projectKey===editingProjectKey && window.CanopyRadar?.linked(j));
    if (source && !saved.journey.some(j=>j.key===source.key)) saved = {...saved,journey:[...saved.journey,source]};
    if (!saved.projects.some(p => p.key === editingProjectKey)) {
      if (startingProject?.key === editingProjectKey) {
        return DecentCreatorRecords.copyProjectAttachments({ ...saved, projects: [...saved.projects, record.projects.find(p => p.key === editingProjectKey)] }, record, editingProjectKey);
      }
      return saved;
    }
    return DecentCreatorRecords.replaceProject(DecentCreatorRecords.copyProjectAttachments({ ...saved, version: 2 }, record, editingProjectKey), record.projects.find(p => p.key === editingProjectKey));
  }
  async function overlay(base) {
    let entries = [];
    try { entries = (await readIndex()).creators; }
    catch (error) {
      console.error('[Decent Creators]', error);
      byId('creator-service-status').textContent = `${error.message} The historical archive remains available.`;
    }
    try {
      const saved = drafts(), preview = saved.previewWallet && saved[saved.previewWallet];
      const params = new URL(location.href).searchParams;
      const entity = params.get('entity'), viewingPublication = params.get('view') === '1' &&
        (entity === `decent-creator:${saved.previewWallet}` || entries.some(({record}) => record.wallet === saved.previewWallet &&
          record.projects.some(p => entity === `decent-project:${record.wallet}:${p.key}`)));
      if (preview && !viewingPublication) {
        const record = DecentCreatorRecords.validate(preview);
        entries = entries.filter(e => e.record.wallet !== record.wallet).concat({ record, cid: null, draft: true });
      }
    } catch (error) {
      console.error('[Decent Creator drafts]', error);
      byId('creator-service-status').textContent = `Local creator preview could not be loaded: ${error.message}. Open My creator to clear it.`;
    }
    lastGraph = DecentCreatorRecords.apply(base, entries);
    if (window.CanopyOfficeProjects) {
      try { lastGraph = await window.CanopyOfficeProjects.overlay(lastGraph); }
      catch (error) {
        console.warn('[Public Office catalog]', error);
        byId('creator-service-status').textContent = 'Public Office catalog unavailable. Creator records are unchanged.';
      }
    }
    if (window.CanopyWeave) {
      let inventory;
      const state=byId('ledger-inventory-status');
      try {
        inventory=await window.CanopyBaseInventory.load(window.ethers);
        if (state) state.textContent=`Steward-signed Base catalog · reviewed ${inventory.reviewedAt.slice(0,10)}. Dotted lines are source records, not payments.`;
      } catch (error) {
        console.warn('[Canopy Base inventory]',error.message);
        if (state) state.textContent='Signed Base catalog unavailable or invalid. Only individual project links are shown.';
      }
      lastGraph = window.CanopyWeave.project(lastGraph,inventory);
    }
    if (window.DecentENS) lastGraph = window.DecentENS.decorateGraph(lastGraph);
    if (typeof DecentLedgerProof !== 'undefined' && typeof ethers !== 'undefined') {
      const providers = {};
      const providerFor = chain => {
        const config = DecentLedgerProof.CHAINS[chain];
        return providers[chain] || (providers[chain] = new ethers.JsonRpcProvider(config.rpc, config.chainId, { staticNetwork: true }));
      };
      try { await DecentLedgerProof.verifyGraph(lastGraph, { providerFor, cache: DecentLedgerProof.browserCache() }); }
      catch (error) { console.error('[Decent ledger proofs]', error); }
    }
    return lastGraph;
  }
  function multi(name, label, values = [], ref) {
    return `<label>${esc(label)}<select data-field="${name}" data-ref="${ref}" multiple size="4">${values.map(v => `<option value="${esc(v)}" selected>${esc(v)}</option>`).join('')}</select><small>Ctrl/⌘-click to choose several.</small></label>`;
  }
  const chainOptions = [['', 'Not on-chain'], ...Object.entries(DecentLedgerProof.CHAINS).map(([id, c]) => [id, c.name])];
  function canopyOptions(kind) {
    const others = index.creators.filter(e => e.record.wallet !== editingWallet).flatMap(e => (kind === 'project' ? e.record.projects : e.record.funds || [])
      .map(item => [`decent-${kind}:${e.record.wallet}:${item.key}`, `${item.name} — ${e.record.name}`]));
    const own = [...byId(`creator-${kind}s`).children].map(row => [`decent-${kind}:${editingWallet}:${row.dataset.key}`, `${row.querySelector('[data-field="name"]').value || `Unnamed ${kind}`} — you`]);
    return own.concat(others.sort((a, b) => a[1].localeCompare(b[1])));
  }
  function refreshRefs() {
    byId('creator-form').querySelectorAll('select[data-ref]').forEach(select => {
      const chosen = new Set([...select.selectedOptions].map(o => o.value).filter(Boolean));
      const selfRef = select.closest('#creator-projects') && `decent-project:${editingWallet}:${select.closest('fieldset').dataset.key}`;
      const options = canopyOptions(select.dataset.ref).filter(([value]) => value !== selfRef);
      if (!select.multiple) options.unshift(['', 'Not a Decent fund on the canopy']);
      chosen.forEach(value => { if (!options.some(([v]) => v === value)) options.push([value, 'No longer on the canopy — remove or keep']); });
      select.replaceChildren(...options.map(([value, title]) => { const o = new Option(title, value); o.selected = chosen.has(value); return o; }));
    });
  }
  function field(name, label, value = '', type = 'text', options = null) {
    if (options) return `<label>${esc(label)}<select data-field="${name}">${options.map(([v, title]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(title)}</option>`).join('')}</select></label>`;
    if (type === 'textarea') return `<label>${esc(label)}<textarea data-field="${name}" rows="3">${esc(value)}</textarea></label>`;
    return `<label>${esc(label)}<input data-field="${name}" type="${type}" value="${esc(value)}"${type === 'number' ? ' min="0" step="any"' : ''} /></label>`;
  }
  function imageField(name, label, value, uploadLabel, shape = 'square') {
    const banner = shape === 'banner';
    return `<div class="creator-image-picker" data-image-picker data-shape="${shape}"><span class="creator-image-thumb" aria-hidden="true">`
      + `<img data-image-preview alt="" referrerpolicy="no-referrer" hidden><span>${shape === 'banner' ? '🏞️' : '🌱'}</span></span>`
      + `<div class="creator-image-controls"><strong>${banner ? 'Project banner' : 'Project cover'}</strong><small>${banner ? 'Optional wide header. Not used on the token.' : 'Appears on your project and prefills the front of a new Supporter edition.'}</small><button type="button" class="creator-image-upload" data-image-upload>📷 ${esc(uploadLabel)}</button>`
      + '<input type="file" accept="image/png,image/jpeg,image/webp" data-image-file hidden>'
      + field(name, label, value, 'url') + '<small data-image-status role="status" aria-live="polite"></small></div></div>';
  }
  function imagePreview(picker) {
    const value = picker.querySelector('input[type="url"]').value.trim(), img = picker.querySelector('[data-image-preview]');
    let src = '';
    try { if (DecentCreatorRecords.publicArtwork(value)) src = window.DecentCreatorImages?.imageUrl(value) || value; } catch { /* invalid links show the placeholder */ }
    const showPlaceholder = () => { img.hidden = true; img.nextElementSibling.hidden = false; };
    if (!src) { img.removeAttribute('src'); showPlaceholder(); return; }
    img.onerror = showPlaceholder;
    img.onload = () => { img.hidden = false; img.nextElementSibling.hidden = true; };
    img.src = src;
  }
  async function uploadImage(input) {
    const file = input.files?.[0], picker = input.closest('[data-image-picker]');
    input.value = '';
    if (!file || !picker) return;
    const target = picker.querySelector('input[type="url"]'), note = picker.querySelector('[data-image-status]'), button = picker.querySelector('[data-image-upload]');
    const selected = editingWallet, request = generation;
    const raw = walletProvider();
    if (!selected || wallet() !== selected || !raw) { note.textContent = '🔌 Connect the wallet that signs this profile, then upload.'; return; }
    uploads++; button.disabled = true; picker.dataset.state = 'busy';
    try {
      const { prepareAndUpload, walletSigner, UPLOAD_STAGES } = await import(new URL('creator-image-upload.mjs', scriptUrl || new URL('scripts/', document.baseURI)).href);
      const { url } = await prepareAndUpload(file, { address: selected, signer: walletSigner(raw, selected),
        name: target.id ? target.id : `project-${target.dataset.field}`, onStage: stage => { note.textContent = UPLOAD_STAGES[stage]; } });
      if (generation !== request || wallet() !== selected || !target.isConnected) throw new Error('The wallet or editor changed during the upload.');
      target.value = url;
      target.dispatchEvent(new Event('input', { bubbles: true }));
      picker.dataset.state = 'done';
    } catch (error) {
      note.textContent = `${error.message || 'Upload failed.'} The image link was not changed.`;
      picker.dataset.state = 'error';
    } finally { uploads--; button.disabled = false; }
  }
  function projectOptions() {
    return [['', 'Whole creator journey'], ...[...byId('creator-projects').children].map(row => [row.dataset.key, row.querySelector('[data-field="name"]').value || 'Unnamed project'])];
  }
  function invalidateRepositoryPreview(row) {
    row.dataset.repositoryRequest = String(Number(row.dataset.repositoryRequest || 0) + 1);
    row.querySelector('[data-preview-repositories]').disabled = false;
    row.querySelector('[data-repository-preview]').textContent = 'Links changed. Not checked; preview again or publish as self-declared. Unlinking takes effect on the current map after publishing/reloading; older IPFS records remain available.';
  }
  async function previewRepositories(row, button) {
    const input = row.querySelector('[data-field="repositories"]'), output = row.querySelector('[data-repository-preview]');
    const value = input.value, currentGeneration = generation;
    const request = String(Number(row.dataset.repositoryRequest || 0) + 1);
    row.dataset.repositoryRequest = request;
    const current = () => generation === currentGeneration && row.isConnected && byId('creator-dialog').open
      && input.value === value && row.dataset.repositoryRequest === request && !publishing;
    button.disabled = true;
    output.textContent = 'Checking public GitHub metadata. Your browser contacts api.github.com without credentials; nothing is published by this preview.';
    try {
      const urls = window.CanopyGitHubRepositories.parseInput(value);
      if (!urls.length) throw new Error('Enter at least one public repository URL to preview.');
      const results = [];
      for (const url of urls) {
        const metadata = await window.CanopyGitHubRepositories.preview(url);
        results.push(`${metadata.owner} / ${metadata.name} | ${metadata.url} | ${metadata.visibility} | checked ${metadata.checkedAt}`);
      }
      if (current()) output.textContent = `${results.join('\n')}\nPublic metadata observed only. Your association remains self-declared. Preview metadata is not saved in your signed profile.`;
    } catch (error) {
      if (current()) {
        console.error('[Canopy GitHub repository preview]', error);
        output.textContent = `Preview unavailable: ${error.message} No metadata was confirmed. You may keep a self-declared public URL or remove it.`;
      }
    } finally {
      if (row.dataset.repositoryRequest === request) button.disabled = false;
    }
  }
  function addRow(kind, value = {}) {
    const row = document.createElement('fieldset');
    row.dataset.key = value.key || crypto.randomUUID();
    row.className = 'creator-entry';
    let html = `<legend>${{ projects: 'Project', funds: 'Decent fund', funding: 'Funding source' }[kind] || 'Journey update'}</legend>`;
    if (kind === 'projects') {
      html += `<details class="creator-project-editor" ${!value.key || editingProjectKey === value.key ? 'open' : ''}><summary>`
        + '<span class="creator-editor-icon" aria-hidden="true">🌱</span>'
        + `<span class="creator-editor-summary"><strong data-project-title>${esc(value.name || 'New project')}</strong>`
        + `<small data-project-meta>${esc([value.status || 'active', value.ens || '', `${value.repositories?.length || 0} repositories`].filter(Boolean).join(' · '))}</small></span>`
        + '<span class="creator-editor-chevron" aria-hidden="true">⌄</span></summary><div class="creator-project-editor-body">'
        + '<section class="creator-editor-group" aria-label="Project identity"><h4>🌱 Project identity</h4>'
        + '<p class="details-muted">Give this project a name and tell people what you are building.</p>'
        + '<label>Giveth project link (optional)<input type="url" data-link-giveth placeholder="https://giveth.io/project/…"></label><small data-giveth-result role="status"></small>'
        + field('name', 'Project name', value.name) + field('description', 'What you are building', value.description, 'textarea')
        + '</section><section class="creator-editor-group" aria-label="Website and identity artwork"><h4>🌐 Website & identity</h4>'
        + field('ens', 'Project ENS (optional, e.g. yourproject.eth)', value.ens)
        + '<button type="button" class="toolbar-btn creator-ens-home" data-ens-editor>🪪 ENS home</button>'
        + '<small data-identity-status role="status"></small>'
        + field('website', 'Project website (HTTPS)', value.website, 'url')
        + '<small class="details-muted">📦 Site on IPFS? Use its gateway link (https://ipfs.io/ipfs/CID): 🪪 Save changes points your ENS name at it.</small>'
        + imageField('image', '…or paste an image link (HTTPS)', value.image, 'Upload project cover')
        + imageField('banner', '…or paste a banner link (HTTPS)', value.banner, 'Upload project banner', 'banner')
        + '<p class="details-muted">ENS fills empty fields; no upload needed. Sign &amp; publish to save the cover, banner and website shown here.</p></section>'
        + '<section class="creator-github-section" aria-label="GitHub repositories"><h4>Connect your code</h4>'
        + '<p class="details-muted">Bring your public repositories into this project.</p>'
        + '<div class="participation-actions"><button type="button" class="toolbar-btn creator-github-connect" data-github-connect><img src="https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png" width="24" height="24" alt="" aria-hidden="true" referrerpolicy="no-referrer" /><span>Sign in with GitHub / choose repositories</span></button><button type="button" class="toolbar-btn" data-github-disconnect>Disconnect GitHub</button></div>'
        + '<p data-github-status role="status" aria-live="polite">Optional GitHub sign-in lists accessible public repositories only, with no private-repo or write permissions requested. You can also paste public URLs below.</p>'
        + '<div data-github-picker hidden><label>Choose public repositories (select several)<select data-github-options multiple size="8"></select></label><p>Ctrl/⌘-click to select several. Loading more keeps your selection.</p><button type="button" class="toolbar-btn" data-github-more hidden>Load more repositories</button><button type="button" class="toolbar-btn" data-github-add>Add selected repository links</button></div>'
        + field('repositories', 'Public GitHub repositories (HTTPS URLs, one per line; no fixed count limit)', (value.repositories || []).join('\n'), 'textarea')
        + '<details class="creator-editor-help"><summary>Privacy & publication details</summary><p class="details-muted">Optional self-declared discovery links. Only the URLs are included in your public signed profile; do not enter private repository names, tokens, or private data. The whole profile has a 16 KB safety budget. Sign-in and metadata previews do not prove project ownership. GitHub credentials stay on the relay, expire from its memory after 10 minutes and are not saved in your profile or browser storage. Disconnect revokes the session token; GitHub Settings → Applications lets you revoke the app.</p></details>'
        + '<div class="participation-actions"><button type="button" class="toolbar-btn" data-preview-repositories>Preview public GitHub metadata</button><button type="button" class="toolbar-btn" data-clear-repositories>Unlink all repositories</button></div><p data-repository-preview role="status" aria-live="polite">Not checked. Edit or remove URLs before publishing.</p></section>'
        + '<section class="creator-editor-group"><h4>Project ledgers · Base</h4>'
        + field('ledgers', 'Contract address | role (one per line)', (value.ledgers || []).map(l => `${l.address} | ${l.label}`).join('\n'), 'textarea')
        + '<p class="details-muted">Add or remove a public Base mainnet contract here, then sign and publish. This links your project; it does not prove ownership or give anyone wallet access. Only supported deployments have receipt readers.</p></section>'
        + '<section class="creator-editor-group" aria-label="Progress and connections"><h4>🔗 Progress & connections</h4>'
        + field('status', 'Progress', value.status || 'active', 'text', [['planning', 'Planning'], ['active', 'Active'], ['paused', 'Paused'], ['completed', 'Completed']])
        + field('wallet', 'Receiving wallet for this project (optional; blank = your signing wallet)', value.wallet)
        + multi('related', 'Related Decent projects (theirs or yours)', value.related, 'project')
        + '</section>';
    } else if (kind === 'funds') {
      html += field('name', 'Fund name', value.name) + field('description', 'What this fund supports', value.description, 'textarea')
        + field('website', 'Fund website (HTTPS)', value.website, 'url') + field('image', 'Fund image URL (HTTPS, optional)', value.image, 'url')
        + field('status', 'Fund status', value.status || 'open', 'text', [['open', 'Open'], ['invite-only', 'Invite only'], ['paused', 'Paused'], ['closed', 'Closed']])
        + field('treasuryChain', 'Treasury chain', value.treasury?.chain || '', 'text', chainOptions)
        + field('treasuryAddress', 'Treasury address (use this signing wallet for ledger verification)', value.treasury?.address)
        + multi('supports', 'Decent projects this fund supports', value.supports, 'project');
    } else if (kind === 'funding') {
      html += field('name', 'Funding source name', value.name) + field('projectKey', 'For', value.projectKey || '', 'text', projectOptions())
        + `<label>Decent fund on the canopy (optional)<select data-field="fundRef" data-ref="fund">${value.fundRef ? `<option value="${esc(value.fundRef)}" selected>${esc(value.fundRef)}</option>` : ''}</select></label>`
        + field('website', 'Funding source URL (HTTPS)', value.website, 'url')
        + field('status', 'Your reported status', value.status || 'exploring', 'text', [['exploring', 'Exploring'], ['applied', 'Applied'], ['pledged', 'Pledged'], ['received', 'Received'], ['ended', 'Ended']])
        + field('amount', 'Amount (optional; self-reported)', value.amount ?? '', 'number')
        + field('currency', 'Currency (e.g. USD or USDC)', value.currency)
        + field('chain', 'Payment chain (for ledger verification)', value.chain || '', 'text', chainOptions)
        + field('txHash', 'Payment transaction hash (0x…, optional)', value.txHash)
        + field('asOf', 'As of', value.asOf || new Date().toISOString().slice(0, 10), 'date')
        + field('note', 'Notes', value.note, 'textarea');
    } else {
      html += field('date', 'Date', value.date || new Date().toISOString().slice(0, 10), 'date')
        + field('projectKey', 'For', value.projectKey || '', 'text', projectOptions())
        + field('type', 'Update type', value.type || 'progress', 'text', [['progress', 'Project progress'], ['milestone', 'Milestone']])
        + field('note', 'Your account of what happened / what comes next', value.note, 'textarea')
        + field('evidence', 'Evidence or update URL (HTTPS, optional)', value.evidence, 'url');
    }
    row.innerHTML = html + '<button type="button" class="toolbar-btn" data-remove-entry>Remove entry</button>'
      + (kind === 'projects' ? '</div></details>' : '');
    byId(`creator-${kind}`).appendChild(row);
    row.querySelectorAll('[data-image-picker]').forEach(imagePreview);
    if (kind === 'projects') {
      const get = name => row.querySelector(`[data-field="${name}"]`);
      const existing = editingRecord?.journey?.find(j=>j.projectKey===value.key && window.CanopyRadar?.linked(j));
      const link = row.querySelector('[data-link-giveth]'), result = row.querySelector('[data-giveth-result]');
      if (existing) {
        link.value = existing.evidence;
        link.readOnly = true;
        result.textContent = 'Giveth updates linked. Your edits take priority. Remove the link in My creator → Journey to disconnect.';
      } else link.oninput = async () => {
        row.giveth = null;
        const url = link.value, request = row.givethRequest = crypto.randomUUID();
        link.setCustomValidity(url ? 'Wait for Giveth to verify the link.' : '');
        result.textContent = url ? 'Checking Giveth…' : '';
        if (!url) return;
        await new Promise(resolve=>setTimeout(resolve,350));
        if (request !== row.givethRequest || !row.isConnected) return;
        try {
          const {readProject} = await import('./giveth.mjs');
          const source = await readProject(url);
          if (request !== row.givethRequest || !row.isConnected) return;
          if (!source) throw new Error('This Giveth project is not publicly listed.');
          for (const field of ['name','description','website','image']) if (!get(field).value) get(field).value = source[field];
          row.giveth = source;
          link.setCustomValidity('');
          row.querySelectorAll('[data-image-picker]').forEach(imagePreview);
          updateProjectSummary(row);
          result.textContent = 'Giveth filled empty fields. Your own details take priority.';
        } catch (error) {
          if (request === row.givethRequest) { result.textContent = error.message; link.setCustomValidity(error.message); }
        }
      };
      const input = get('ens');
      window.DecentENS?.bindIdentity(input, {display:get('name'),description:get('description'),website:get('website'),avatar:get('image'),header:get('banner')},
        row.querySelector('[data-identity-status]'), () => { signed = null; row.querySelectorAll('[data-image-picker]').forEach(imagePreview); updateProjectSummary(row); });
      if (input.value && (!value.image || !value.banner || !value.website)) {
        const disclosure = row.querySelector('.creator-project-editor');
        disclosure?.addEventListener('toggle', () => {
          if (disclosure.open && !row.disabled && input.value && !window.DecentENS?.pendingIdentity(input)) input.oninput?.();
        });
      }
    }
    refreshRefs();
  }
  function updateProjectSummary(row) {
    const title = row.querySelector('[data-project-title]');
    if (!title) return;
    const read = name => row.querySelector(`[data-field="${name}"]`).value;
    title.textContent = read('name').trim() || 'New project';
    const repositories = read('repositories').split(/\r?\n/).filter(line => line.trim()).length;
    row.querySelector('[data-project-meta]').textContent = [read('status'), read('ens').trim(), `${repositories} repositories`].filter(Boolean).join(' · ');
  }
  function collect() {
    if (!editingWallet || wallet() !== editingWallet) throw new Error('Connect the wallet that owns this profile.');
    const existing = index.creators.find(e => e.record.wallet === editingWallet);
    const readRows = kind => [...byId(`creator-${kind}`).children].filter(row => kind !== 'projects' || !editingProjectKey || row.dataset.key === editingProjectKey).map(row => {
      const result = { key: row.dataset.key };
      row.querySelectorAll('[data-field]').forEach(el => { result[el.dataset.field] = el.multiple ? [...el.selectedOptions].map(o => o.value) : el.value; });
      if (kind === 'funding') result.amount = result.amount === '' ? null : Number(result.amount);
      if (kind === 'projects') result.repositories = window.CanopyGitHubRepositories.parseInput(result.repositories);
      if (kind === 'funds') {
        result.treasury = result.treasuryChain || result.treasuryAddress ? { chain: result.treasuryChain, address: result.treasuryAddress.trim() } : null;
        delete result.treasuryChain; delete result.treasuryAddress;
      }
      return result;
    });
    const projects = readRows('projects'), banners = new Map(), ledgers = new Map();
    const attachments = [];
    for (const row of byId('creator-projects').children) {
      if (!projects.some(p=>p.key===row.dataset.key)) continue;
      const link = row.querySelector('[data-link-giveth]');
      if (link && !link.validity.valid) throw new Error(link.validationMessage);
      if (row.giveth) attachments.push(window.CanopyRadar.attachment(row.dataset.key,row.giveth,ethers));
    }
    // Older signatures can carry archive metadata. Preserve it across edits
    // without offering the archive as an active project or fetching its records.
    for (const p of projects) {
      const prior = editingRecord?.projects?.find(prior => prior.key === p.key);
      p.archiveId = prior?.archiveId || '';
      if (p.image !== prior?.image) p.image = DecentCreatorRecords.publicArtwork(p.image);
      banners.set(p.key, p.banner);
      ledgers.set(p.key, DecentCreatorRecords.parseLedgerLines(p.ledgers));
      delete p.ledgers;
      delete p.banner;
    }
    const revision = existing ? existing.record.revision + 1 : 1, previousCid = existing?.cid || null, updatedAt = new Date().toISOString();
    if (editingProjectKey) {
      if (projects.length !== 1 || projects[0].key !== editingProjectKey) throw new Error('The selected project could not be found. Reopen its editor.');
      const next = DecentCreatorRecords.setProjectBanner(
        DecentCreatorRecords.replaceProject({ ...editingRecord, version: 2, revision, previousCid, updatedAt,
          journey:[...editingRecord.journey,...attachments] }, projects[0]), editingProjectKey, banners.get(editingProjectKey));
      return DecentCreatorRecords.validate(DecentCreatorRecords.setProjectLedgers(next, editingProjectKey, ledgers.get(editingProjectKey)));
    }
    let next = {
      format: 'decentcanopy-creator', version: 2, consent: true, wallet: editingWallet,
      revision, previousCid, updatedAt, name: byId('creator-name').value, bio: byId('creator-bio').value,
      website: byId('creator-website').value, avatar: byId('creator-avatar').value,
      location: byId('creator-location-consent').checked ? { consent: true, label: byId('creator-location').value, precision: byId('creator-location-precision').value } : null,
      projects, funds: readRows('funds'), funding: readRows('funding'), journey: [
        ...readRows('journey'), ...attachments, ...(editingRecord?.journey || []).filter(j => j.type === 'artizen-experience' ||
          (DecentCreatorRecords.isBanner(j) || DecentCreatorRecords.isLedger(j)) && banners.has(j.projectKey))],
      rabbitHole: byId('creator-rabbit-hole').checked,
    };
    for (const [key, value] of banners) next = DecentCreatorRecords.setProjectBanner(next, key, value);
    for (const [key, value] of ledgers) next = DecentCreatorRecords.setProjectLedgers(next, key, value);
    next = DecentCreatorRecords.setCreatorIdentity(next, editingRecord, byId('creator-ens-name').value, byId('creator-ens-banner').value);
    return DecentCreatorRecords.validate(next);
  }
  function fill(record) {
    byId('creator-name').value = record?.name || '';
    byId('creator-bio').value = record?.bio || '';
    byId('creator-website').value = record?.website || '';
    byId('creator-avatar').value = record?.avatar || '';
    const identity = DecentCreatorRecords.creatorIdentity(record);
    byId('creator-ens-name').value = identity.ens;
    byId('creator-ens-banner').value = identity.header;
    function creatorPreview() {
      for (const id of ['creator-avatar','creator-ens-banner']) {
        const picker = byId(id).closest?.('[data-image-picker]');
        if (picker) imagePreview(picker);
      }
      signed = null;
    }
    creatorPreview();
    window.DecentENS?.bindIdentity(byId('creator-ens-name'),{display:byId('creator-name'),description:byId('creator-bio'),website:byId('creator-website'),
      avatar:byId('creator-avatar'),header:byId('creator-ens-banner')},byId('creator-ens-status'),creatorPreview);
    if (!editingProjectKey && identity.ens && (!record?.avatar || !identity.header || !record?.website)) byId('creator-ens-name').oninput?.();
    byId('creator-location').value = record?.location?.label || '';
    byId('creator-location-consent').checked = Boolean(record?.location);
    byId('creator-location-precision').value = record?.location?.precision || 'city';
    byId('creator-rabbit-hole').checked = record?.rabbitHole === true;
    ['projects', 'funds', 'funding', 'journey'].forEach(kind => {
      byId(`creator-${kind}`).replaceChildren();
      (record?.[kind] || []).filter(row => kind !== 'journey' || row.type !== 'artizen-experience' && !DecentCreatorRecords.isCreatorEns(row) && !DecentCreatorRecords.isCreatorBanner(row) && !DecentCreatorRecords.isBanner(row) && !DecentCreatorRecords.isLedger(row))
        .forEach(row => addRow(kind, kind === 'projects' ? { ...row, banner: DecentCreatorRecords.projectBanner(record, row.key), ledgers: DecentCreatorRecords.projectLedgers(record,row.key) } : row));
    });
    byId('creator-public-consent').checked = false;
    byId('creator-form').querySelectorAll('[data-image-picker]').forEach(picker => {
      picker.querySelector('[data-image-status]').textContent = '';
      delete picker.dataset.state;
      imagePreview(picker);
    });
    signed = null;
  }
  function editorScope() {
    const focused = Boolean(editingProjectKey), dialog = byId('creator-dialog');
    dialog.querySelectorAll('[data-creator-profile-only]').forEach(el => {
      el.hidden = focused;
      if ('disabled' in el) el.disabled = focused;
      el.querySelectorAll('input, select, textarea, button').forEach(control => { control.disabled = focused; });
    });
    [...byId('creator-projects').children].forEach(row => {
      row.hidden = focused && row.dataset.key !== editingProjectKey;
      row.disabled = row.hidden;
      const remove = row.querySelector('[data-remove-entry]');
      remove.hidden = focused;
      remove.disabled = focused;
      const disclosure = row.querySelector('.creator-project-editor');
      if (focused && !row.hidden && disclosure) disclosure.open = true;
    });
    const project = editingRecord?.projects.find(p => p.key === editingProjectKey);
    byId('creator-title').textContent = focused ? `Edit project: ${project?.name || 'your project'}` : 'Your Decent Creator';
    byId('creator-editor-description').textContent = focused
      ? 'Update this project. Your other profile details stay unchanged.'
      : 'A living home for your projects and what comes next. You don’t need tokens or a payment to publish.';
    byId('creator-publish-heading').textContent = focused ? 'Publish update' : 'Save, sign, or publish';
    byId('creator-publish').textContent = focused ? 'Sign & publish' : 'Sign & publish to the canopy';
  }
  async function openEditor(projectKey = null, start = null) {
    if (publishing) return;
    if (byId('canopy-about-dialog').open) byId('canopy-about-dialog').close();
    const dialog = byId('creator-dialog');
    delete dialog.dataset.projectStart;
    delete dialog.dataset.startCompact;
    byId('creator-show-full').hidden = true;
    byId('creator-existing-panel').hidden = true;
    if (!dialog.open) dialog.showModal();
    editingWallet = wallet();
    startingProject = start;
    editingProjectKey = typeof projectKey === 'string' ? projectKey : null;
    editingRecord = null;
    editorScope();
    byId('creator-wallet').textContent = editingWallet || 'Connect a wallet using the button below.';
    byId('creator-form').hidden = true;
    byId('creator-connect').hidden = Boolean(editingWallet);
    if (!editingWallet) { status('Connect the wallet that will sign your creator profile. Nothing is published by connecting.'); return; }
    if (start?.wallet && start.wallet !== editingWallet) {
      status('Switch back to the wallet that started this project, or close and start again.', true);
      return;
    }
    if (start) start.wallet = editingWallet;
    const request = ++generation, selected = editingWallet;
    status('Loading your latest signed profile…');
    try {
      await GTPData.load();
      await readIndex();
      if (generation !== request || wallet() !== selected) return;
      const saved = drafts()[selected];
      const published = index.creators.find(e => e.record.wallet === selected)?.record;
      if (published && !start && !editingProjectKey) {
        byId('creator-existing-panel').href = panelUrl(selected);
        byId('creator-existing-panel').hidden = false;
      }
      editingRecord = editingProjectKey ? published || saved : saved || published;
      byId('creator-bio').required = !published;
      if (start) {
        // Adding to a signed profile must never publish unrelated edits from a local draft.
        const base = published || saved;
        if (base?.projects.some(p => p.key === start.key)) throw new Error('This project key already exists. Reopen your creator panel.');
        const project = { key: start.key, name: start.name, description: start.description, image: start.image, ens:start.ens, website:start.website, status: 'active' };
        editingRecord = { ...base, projects: [...(base?.projects || []), project] };
        if (start.banner) editingRecord = DecentCreatorRecords.setProjectBanner({...editingRecord,updatedAt:new Date().toISOString()},start.key,start.banner);
        if (start.giveth) {
          const entry = window.CanopyRadar.attachment(start.key,start.giveth,ethers);
          editingRecord.journey = [...(editingRecord.journey || []),entry];
        }
        editingProjectKey = published ? start.key : null;
      }
      if (editingProjectKey && !editingRecord?.projects.some(p => p.key === editingProjectKey)) throw new Error('This project is no longer in your profile. Open your creator profile to check the latest projects.');
      const savedProject = saved?.projects.find(p => p.key === editingProjectKey);
      fill(editingProjectKey && savedProject ? DecentCreatorRecords.replaceProject(
        DecentCreatorRecords.copyProjectAttachments({ ...editingRecord, version: 2 }, saved, editingProjectKey), savedProject) : editingRecord);
      editorScope();
      byId('creator-form').hidden = false;
      if (start) {
        byId('creator-title').textContent = published ? `Publish ${start.name}` : 'Who’s making it?';
        byId('creator-editor-description').textContent = published
          ? `Add ${start.name} to your signed creator panel. Your other published projects stay unchanged.`
          : `Your creator panel will include ${start.name}. Review the profile and project before signing.`;
        byId('creator-dialog').dataset.projectStart = published ? 'append' : 'first';
        if (!saved && !published) {
          byId('creator-dialog').dataset.startCompact = 'true';
          byId('creator-show-full').hidden = false;
          byId('creator-publish-heading').textContent = 'Publish your creator panel';
        }
        const row = [...byId('creator-projects').children].find(item => item.dataset.key === start.key);
        if (row?.querySelector('.creator-project-editor')) row.querySelector('.creator-project-editor').open = false;
        (published ? byId('creator-public-consent') : byId('creator-name')).focus();
      }
      status(start ? (saved && !published ? 'Includes your existing local draft. Review all fields before publishing this full profile.' :
        'Nothing is public yet for this project. Signing publishes your record, not a mint or steward approval.') : editingProjectKey
        ? ''
        : saved ? 'Restored your browser-local draft. Publishing requires a new signature.' : 'Edit your profile, projects, funding sources and journey. Nothing publishes until you consent and sign.');
    } catch (error) { if (generation === request) { byId('creator-form').hidden = true; status(error.message, true); } }
  }
  function download(value) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'decent-creator.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function finishIdentityReads() {
    const request = generation;
    await Promise.all([...byId('creator-form').querySelectorAll('#creator-ens-name:not(:disabled),[data-field="ens"]:not(:disabled)')].map(el => window.DecentENS?.pendingIdentity(el)));
    if (generation !== request || wallet() !== editingWallet) throw new Error('The editing wallet changed. Reopen this profile.');
  }
  async function sign() {
    if (uploads) throw new Error('Wait for your image upload to finish, then sign.');
    if (!byId('creator-public-consent').checked) throw new Error('Consent to public, permanently copyable IPFS publication before signing.');
    await finishIdentityReads();
    const record = collect();
    if (record.revision === 1 && !record.bio.trim()) throw new Error('Add a short bio so visitors know who is making the project.');
    signed = await signRecord(record,publicationStage);
    return signed;
  }
  async function signRecord(record,stage) {
    const message = DecentCreatorRecords.message(record);
    const hex = '0x' + [...new TextEncoder().encode(message)].map(b => b.toString(16).padStart(2, '0')).join('');
    stage('Approve the signature in your wallet', 'Review the profile in your wallet. Signing is free and authorizes publication, not a payment.',
      'Approve the signature in your wallet when prompted. No gas or payment is needed. Please keep this tab open; editing is paused.');
    const raw = walletProvider();
    if (!raw || (await raw.request({ method: 'eth_accounts' }))[0]?.toLowerCase() !== record.wallet || raw !== walletProvider())
      throw new Error('Connect the wallet that signs this profile.');
    const signature = await raw.request({ method: 'personal_sign', params: [hex, record.wallet] });
    const accounts = await raw.request({ method: 'eth_accounts' });
    if (raw !== walletProvider() || wallet() !== record.wallet || accounts[0]?.toLowerCase() !== record.wallet) throw new Error('Wallet changed while signing. Please sign again.');
    const envelope = { message, signature };
    DecentCreatorRecords.verify(envelope, ethers.verifyMessage);
    return envelope;
  }
  async function sendPublication(envelope,stage) {
    const record = DecentCreatorRecords.parse(envelope.message), selected = record.wallet;
    stage('Sending your signed record', 'Signature checked. Sending your record to the publishing relay…');
    const configResponse = await fetch('community-rewards.json', { cache: 'no-store' });
    if (!configResponse.ok) throw new Error('Publishing configuration could not be loaded.');
    const config = await configResponse.json(), relay = config.relay?.url?.replace(/\/+$/, '');
    if (!relay) throw new Error('Publishing relay is not configured. Download your signed record instead.');
    if (wallet() !== selected) throw new Error('Wallet changed. Sign again with the original wallet.');
    const response = await fetch(`${relay}/requests`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(envelope), signal: AbortSignal.timeout(75000),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Publishing failed (${response.status}).`);
    stage('Verifying & pinning to IPFS', 'Signed record sent; not yet published. Waiting for signature verification and IPFS pinning…');
    for (let attempt = 0; attempt < 30; attempt++) {
      if (wallet() !== selected) throw new Error('Wallet changed. The signed request may still publish; reopen the original wallet profile to check.');
      if (result.status === 'published') break;
      await new Promise(resolve => setTimeout(resolve, 10000));
      const check = await fetch(`${relay}/publications/${result.id}`, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
      if (!check.ok) throw new Error(`Publication status failed (${check.status}). Keep your signed export; publication may still finish.`);
      const receipt = await check.json();
      if (receipt.status === 'error') throw new Error(receipt.reason);
      if (receipt.status === 'published') { result.cid = receipt.cid; result.status = 'published'; break; }
    }
    if (result.status !== 'published') throw new Error('Publication has not been confirmed yet. Keep your signed export and check again before resubmitting.');
    if (!DecentCreatorRecords.CID.test(result.cid || '')) throw new Error('Publication status did not include a valid CID. Check the public index before retrying.');
    if (wallet() !== selected) throw new Error('Wallet changed. The signed request may still publish; reopen the original wallet profile to check.');
    index.creators = index.creators.filter(entry => entry.record.wallet !== selected).concat({ record, ...envelope, cid: result.cid });
    try {
      const recent = JSON.parse(localStorage.getItem(RECENT) || '{}');
      recent[selected] = { ...envelope, cid: result.cid, savedAt: Date.now() };
      localStorage.setItem(RECENT, JSON.stringify(recent));
    } catch (error) { console.warn('[Decent Creators] Could not keep the recent publication locally.', error); }
    return {record,selected,result};
  }
  async function publishRadar(selected,entry,stage) {
    const active = () => selected && wallet() === selected && window.decentCanopyWallet.chainId === 8453;
    if (!active() || publishing || byId('creator-dialog').open) throw new Error('Close the editor and connect your creator wallet on Base.');
    const prior = (await readIndex()).creators.find(e=>e.record.wallet === selected);
    if (!prior) throw new Error('Publish your creator profile first, then share this connection.');
    if (!active() || !(window.CanopyRadar.sighting(entry) || window.CanopyRadar.report(entry))) throw new Error('Check your wallet and connection details.');
    const record = prior.record;
    if (record.journey.some(j=>j.key === entry.key)) throw new Error('Already shared. Edit the entry in My creator to change it.');
    const next = DecentCreatorRecords.validate({...record,revision:record.revision+1,previousCid:prior.cid,
      updatedAt:new Date().toISOString(),journey:[...record.journey,entry]});
    const envelope = await signRecord(next,stage);
    if (!active()) throw new Error('Switch back to your creator wallet on Base.');
    await sendPublication(envelope,stage);
    try {
      const saved = drafts();
      if (saved[selected] && !saved[selected].journey.some(j=>j.key===entry.key)) {
        saved[selected].journey.push(next.journey.at(-1));
        localStorage.setItem(KEY,JSON.stringify(saved));
      }
    } catch {
      return 'Published, but your local draft could not be updated. Review it before publishing again.';
    }
  }
  async function publish() {
    const {record,selected,result} = await sendPublication(await sign(),publicationStage);
    let draftNotice = '';
    try {
      const saved = drafts();
      if (editingProjectKey && saved[selected]) {
        const draft = DecentCreatorRecords.validate({ ...projectDraft(record, saved[selected]), version: 2,
          revision: record.revision, previousCid: record.previousCid, updatedAt: record.updatedAt });
        if (JSON.stringify(draft) !== JSON.stringify(record)) saved[selected] = draft;
        else delete saved[selected];
      } else delete saved[selected];
      if (!saved[selected] && saved.previewWallet === selected) delete saved.previewWallet;
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch { draftNotice = ' Your browser-local draft could not be reconciled. Check it before editing again.'; }
    editingRecord = record;
    const panelLink = byId('creator-published-panel');
    panelLink.href = panelUrl(selected);
    panelLink.textContent = 'Open my creator panel →';
    panelLink.hidden = false;
    if (startingProject) {
      // Land on the project just linked, not the creator.
      panelLink.href = panelUrl(selected, startingProject.key);
      panelLink.textContent = `Open ${startingProject.name || 'your project'} →`;
      if (!startingProject.ens) ensOffer = { wallet: selected, key: startingProject.key };
      window.CanopyProjectStart?.published(startingProject.key);
    }
    status(`Published at ipfs://${result.cid}. Open your creator panel to see the signed record. If indexing is still catching up, reload the Creators map later.${draftNotice}`);
  }
  function connections(node, e, link) {
    const names = new Map(lastGraph.projects.map(p => [p.id, p.name]));
    const rows = lastGraph.associations.filter(a => a.decentClaim && (a.source === node.id || a.target === node.id));
    if (!rows.length) return '';
    const badge = { claimed: 'Claimed by one side', mutual: 'Confirmed by both sides', ledger: 'Ledger-verified' };
    const shortAddress = value => `${value.slice(0, 6)}…${value.slice(-4)}`;
    const proof = c => {
      const p = c.proof;
      if (!p) return '';
      const text = p.verified
        ? (c.treasurySigned && c.recipientSigned ? 'On-chain transfer verified between the two signing wallets.' : `On-chain transfer found from ${shortAddress(c.treasury)} to ${shortAddress(c.recipient)}, but ${c.treasurySigned ? 'the receiving wallet is declared, not the creator’s signing wallet' : 'the fund treasury is declared, not the steward’s signing wallet'}.`)
        : p.reason;
      return `<small class="ledger-proof${p.verified ? ' is-verified' : ''}">${e(text)} ${link(p.explorer, `${DecentLedgerProof.CHAINS[c.chain].name} transaction`)}</small>`;
    };
    return `<div class="details-group"><h3>Canopy connections</h3><ul>${rows.map(a => {
      const other = a.source === node.id ? a.target : a.source;
      return `<li><span class="claim-badge is-${e(a.decentClaim)}">${e(badge[a.decentClaim])}</span> <strong>${e(names.get(other) || other)}</strong>
        <small>${a.type === 'funding-pool' ? 'Funding' : a.type === 'repository-link' ? 'Repository' : 'Related project'} · ${e(a.note)}</small>${(a.ledgerCandidates || []).map(proof).join('')}</li>`;
    }).join('')}</ul><p class="details-muted">Dashed lines are one-sided claims, solid lines are confirmed by both wallets, glowing lines have a matching on-chain transfer.</p></div>`;
  }
  function rabbitHoleUrl(address, room = 'lounge') {
    const url = new URL('rabbit-hole/', location.href);
    url.searchParams.set('host', address);
    url.searchParams.set('room', room);
    return url.toString();
  }
  const profileIcons = {
    wallet: 'M20 8V5H5a2 2 0 0 0 0 4h16v11H5a2 2 0 0 1-2-2V7m18 6h-6v4h6',
    cabinet: 'M4 3h16v18H4z M4 12h16 M9 7h6 M9 16h6',
    edit: 'm4 16-1 5 5-1L20 8l-4-4z M13 7l4 4',
    share: 'M14 3l6 5-6 5V9c-6 0-9 3-11 8 0-8 4-12 11-12z',
    copy: 'M8 8h12v13H8z M16 5V3H4v14h1',
  };
  const icon = key => `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="${profileIcons[key]}"/></svg>`;
  function creatorHeader(node, own, published, e) {
    const r = node.creatorRecord, room = rabbitHoleUrl(r.wallet);
    const info = (key, label, face, cls = '') => `<button type="button" class="creator-tool ${cls}" data-profile-info="${key}" aria-controls="creator-info-${key}" aria-expanded="false" aria-label="${label}" title="${label}">${face}</button>`;
    const roomVisible = !node.creatorDraft && (own || r.rabbitHole === true);
    return `<header class="creator-passport">
      <div class="creator-portraits" data-creator-portraits></div>
      <div class="creator-tool-row" role="group" aria-label="Creator actions">
        ${r.website ? `<a class="creator-tool" href="${e(r.website)}" target="_blank" rel="noopener noreferrer" aria-label="Open creator website" title="Open creator website"><span data-site-favicon>◎</span></a>` : ''}
        ${info('wallet', 'Wallet and signing record', icon('wallet'))}
        ${published ? `<span class="creator-tool-pair"><a class="creator-tool" href="https://gateway.pinata.cloud/ipfs/${e(node.creatorCid)}" target="_blank" rel="noopener noreferrer" aria-label="Open portable signed IPFS record" title="Open signed record">${icon('cabinet')}</a>${info('cabinet','About the signed record','i','corner right')}</span>` : ''}
        ${own ? `<button class="creator-tool" type="button" data-creator-open aria-label="Edit my creator profile" title="Edit my creator profile">${icon('edit')}</button>` : ''}
        ${own && published ? `<button class="creator-tool" type="button" data-ens-home="${e(r.wallet)}" aria-haspopup="dialog" aria-label="My ENS names" title="My ENS names">🪪<span class="ens-pending-dot" data-ens-pending hidden></span></button>` : ''}
        ${roomVisible ? `<span class="creator-tool-pair"><a class="creator-tool" href="${e(room)}" target="_blank" rel="noopener noreferrer" aria-label="${own ? 'Open my Rabbit Hole' : 'Knock on this Rabbit Hole'}" title="Rabbit Hole">🐇</a>${info('rabbit','About the Rabbit Hole','i','corner left')}<button type="button" class="creator-tool corner right" data-copy-rabbit-hole="${e(room)}" aria-label="Copy Rabbit Hole invite" title="Copy invite">${icon('copy')}</button></span>` : ''}
        ${!node.creatorDraft ? `<button class="creator-tool" data-profile-share type="button" aria-label="Share creator panel and map location" title="Share panel and map location">${icon('share')}</button>` : ''}
        <button class="creator-tool" data-dreach disabled type="button" aria-haspopup="dialog" aria-controls="canopy-dreach" aria-label="Open Decent OutReach" title="Checking DReach access"><img class="creator-tool-icon" src="dreach/web/assets/dreach-ens-avatar.webp" alt="" width="26" height="26"></button>
      </div><span class="creator-copy-status" role="status"></span>
      <div class="creator-info" id="creator-info-wallet" hidden>
        <strong>Your connected wallet</strong><span>${e(wallet() || 'Not connected')}</span>
        <button class="toolbar-btn" type="button" data-profile-account>${wallet() ? 'Choose another wallet account' : 'Connect wallet'}</button>
        <strong>${node.creatorDraft ? 'Local draft wallet' : 'Profile signer'}</strong><span>${e(r.wallet)}</span>
        <small>Revision ${e(r.revision)} · ${e(r.updatedAt.slice(0,10))}. ${node.creatorDraft ? 'Unpublished browser-local draft.' : 'The signature proves wallet control, not identity, project ownership or payout.'}</small>
      </div>
      ${published ? '<p class="creator-info" id="creator-info-cabinet" hidden>The cabinet opens a public copy of this signed profile on IPFS. Save its link to inspect or carry this revision elsewhere. No wallet connection needed.</p>' : ''}
      ${roomVisible ? `<p class="creator-info" id="creator-info-rabbit" hidden>A small peer-to-peer video room. Send the invite so someone can knock; the host chooses who enters.${own && !r.rabbitHole ? ' This room is not listed on your public panel.' : ''}</p>` : ''}
      <h2 class="details-title">${e(r.name)}</h2>${r.bio ? `<p class="creator-bio">${e(r.bio)}</p>` : ''}
    </header>`;
  }
  function renderDetails(node, escape) {
    const r = node.creatorRecord, e = escape;
    const projectKey = node.creatorProjectKey, fundingKey = node.creatorFundingKey, fundKey = node.creatorFundKey;
    if (projectKey) return window.CanopyProjectPanel.render(node, { projects:lastGraph.projects, associations:lastGraph.associations });
    const link = (value, label) => value ? `<a href="${e(value)}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>` : '';
    const projects = projectKey ? r.projects.filter(p => p.key === projectKey) : fundingKey || fundKey ? [] : r.projects;
    const funds = fundKey ? (r.funds || []).filter(f => f.key === fundKey) : projectKey || fundingKey ? [] : (r.funds || []);
    const funding = fundKey ? [] : fundingKey ? r.funding.filter(f => f.key === fundingKey) : r.funding.filter(f => !projectKey || f.projectKey === projectKey);
    const journey = fundKey ? [] : r.journey.filter(j => j.type !== 'artizen-experience' && !DecentCreatorRecords.isCreatorEns(j) && !DecentCreatorRecords.isCreatorBanner(j) && !DecentCreatorRecords.isBanner(j) && !DecentCreatorRecords.isLedger(j) && (!projectKey || !j.projectKey || j.projectKey === projectKey)).slice().sort((a, b) => b.date.localeCompare(a.date));
    const fundName = ref => lastGraph.projects.find(p => p.id === ref)?.name || 'a Decent fund no longer on the canopy';
    const treasury = f => {
      if (!f.treasury) return '<p class="details-muted">No treasury declared, so payments cannot be ledger-verified.</p>';
      const c = DecentLedgerProof.CHAINS[f.treasury.chain];
      const signerTreasury = f.treasury.address === r.wallet;
      return `<p>Treasury on ${e(c.name)}: ${link(`${c.explorer}/address/${f.treasury.address}`, f.treasury.address)}
        <span class="claim-badge ${signerTreasury ? 'is-ledger' : 'is-claimed'}">${signerTreasury ? 'Steward’s signing wallet' : 'Declared, not the signing wallet'}</span></p>`;
    };
    const own = wallet() === r.wallet;
    const published = !node.creatorDraft && DecentCreatorRecords.CID.test(node.creatorCid || '');
    const studio = (p, projectActions = '') => {
      if (!published) return `<p class="details-muted">Publish this project before using Supporter Studio; a local draft is not mint approval.</p>${own ? '<button class="toolbar-btn" type="button" data-creator-open>Review, sign &amp; publish my draft</button>' : ''}`;
      return `<section class="creator-series-tools">${own ? `<button type="button" class="toolbar-btn creator-studio" data-creator-studio data-creator-wallet="${e(r.wallet)}" data-project-key="${e(p.key)}" aria-haspopup="dialog">✦ <span class="first-series">Mint a new Supporter series</span><span class="next-series">Mint another Supporter series</span></button>` : ''}
        ${projectActions}<div data-creator-series data-creator-wallet="${e(r.wallet)}" data-project-key="${e(p.key)}"></div>
        <div data-project-sales data-creator-wallet="${e(r.wallet)}" data-project-key="${e(p.key)}" role="status" aria-live="polite">Project Supporter sales require verified deployment and current public evidence.</div></section>`;
    };
    const cardActions = p => `<div class="participation-actions"><button type="button" class="toolbar-btn" data-creator-view="decent-project:${e(r.wallet)}:${e(p.key)}">Open project blip</button>
      ${own ? `<button type="button" class="toolbar-btn" data-creator-project-edit="${e(p.key)}" data-creator-wallet="${e(r.wallet)}">Edit project</button>` : ''}</div>`;
    const creator = !projectKey && !fundingKey && !fundKey;
    const office = creator && window.CanopyPlanningOffice?.isJolly(node);
    const catalog = office ? lastGraph.projects.filter(n => n.officeProject) : [];
    const officeByNode = new Map(catalog.map(n => [n.id, n.officeProject]));
    const officeInfo = p => !p || p.role === 'profile' ? '' : `<small>${e(p.external ? 'External planning reference' : 'Public planning catalog')}${p.feedMode === 'cached' ? ' · cached Office snapshot' : ''}</small>
      ${p.tasks.length ? `<ul>${p.tasks.slice(0,3).map(t => `<li>${link(t.url,t.title)} · ${e(t.status)} · ${e(t.updatedAt.slice(0,10))}</li>`).join('')}</ul>` : ''}
      ${link(p.sourceURL,'Planning source')}`;
    const projectSearch = p => {
      const entry = officeByNode.get(`decent-project:${r.wallet}:${p.key}`);
      return e([p.name, p.status, ...(p.repositories || []), entry?.name, entry?.status, entry?.repoURL].join(' ').toLowerCase());
    };
    const thumbnail = (id,name) => `<span class="creator-project-thumb" aria-hidden="true">${e(name.slice(0,2))}<img data-project-avatar data-art-for="${e(id)}" hidden alt="" referrerpolicy="no-referrer"></span>`;
    const projectCards = projects.map(p => !node.creatorDraft && window.CanopyRadar?.display(r,p) || p).map(p => `<details class="creator-project-card" name="creator-public-project" data-search="${projectSearch(p)}">
      <summary>${thumbnail(`decent-project:${r.wallet}:${p.key}`,p.name)}
        <span><strong>${e(p.name)}</strong><small>${e(p.status)}</small></span></summary>
      <div class="creator-project-card-body">${studio(p, cardActions(p))}${published ? '' : cardActions(p)}
        ${p.description ? `<p>${e(window.CanopyProjectPanel.activeText(p.description))}</p>` : ''}${link(p.website,'Project website')}${(p.repositories || []).map(url => link(url, url.slice('https://github.com/'.length))).join('')}
        ${officeInfo(officeByNode.get(`decent-project:${r.wallet}:${p.key}`))}
      </div></details>`).join('');
    const planned = catalog.filter(n => !n.creatorRecord).sort((a,b) =>
      Number(b.officeProject.role === 'umbrella') - Number(a.officeProject.role === 'umbrella') || a.name.localeCompare(b.name));
    const plannedCards = planned.map(n => {
      const p = n.officeProject, label = p.role === 'umbrella' ? 'Planning umbrella' : p.external ? 'External reference' : 'Planning project';
      return `<details class="creator-project-card" name="creator-public-project" data-office-card data-search="${e([p.name,p.repoURL,p.status,label].join(' ').toLowerCase())}">
        <summary>${thumbnail(n.id,n.name)}
        <span><strong>${e(p.name)}</strong><small>${e(label)}</small></span></summary>
        <div class="creator-project-card-body"><p>${e(p.summary)}</p>
        <button type="button" class="toolbar-btn" data-creator-view="${e(n.id)}">Open project blip</button>
        ${own && published && p.adoptable ? `<button type="button" class="toolbar-btn" data-office-adopt="${e(n.id)}">Add to my signed projects…</button>` : ''}
        ${officeInfo(p)}${link(p.url,'Project context')}${link(p.repoURL,'Public repository')}</div></details>`;
    });
    const firstCard = planned[0]?.officeProject.role === 'umbrella' ? plannedCards.shift() : '';
    const gallery = `<div class="creator-portfolio">
      ${office ? window.DecentENS?.treeSection(lastGraph, e) || '' : ''}
      ${office ? `<section class="details-group" aria-labelledby="creator-office-title"><h3 id="creator-office-title">Planning Office</h3>
        <a class="creator-office-tile" href="${window.CanopyPlanningOffice.OFFICE}" target="_blank" rel="noopener noreferrer"><video muted playsinline preload="none" src="assets/creator-canopy/office-flight.mp4" poster="assets/creator-canopy/office-flight.webp" aria-hidden="true"></video><strong>Open the full interactive Planning Office ↗</strong></a></section>` : ''}
      <section class="details-group" aria-labelledby="creator-projects-title"><h3 id="creator-projects-title">Projects</h3>
      ${own ? `<button class="creator-add-tile" type="button" data-creator-add-project="${e(r.wallet)}"><span class="creator-tree-preview" aria-hidden="true"></span><strong>＋ Add a project</strong></button>` : ''}
      ${projects.length || planned.length ? `<label class="creator-project-search">Find a project<input type="search" data-filter-projects placeholder="Name, repository or status"></label>
        <div class="creator-project-list">${firstCard}${projectCards}${plannedCards.join('')}</div><small data-no-projects role="status" hidden>No matching projects.</small>` : '<p>No projects added yet.</p>'}
    </section></div>`;
    return `<div class="creator-profile-details">${creator ? creatorHeader(node, own, published, e) + gallery : `<p class="data-provenance">${node.creatorDraft ? 'Browser-local draft · not signed or public' : 'Wallet-authorized publication · self-reported claims'}</p>
      <p class="details-muted">Wallet ${e(r.wallet)} · revision ${r.revision} · ${e(r.updatedAt.slice(0, 10))}. A signature proves wallet control, not real-world identity, project ownership, or payout truth.</p>
      ${node.creatorCid ? link(`https://gateway.pinata.cloud/ipfs/${node.creatorCid}`, 'Portable signed IPFS record') : ''}
      ${projectKey ? `<button type="button" class="toolbar-btn" data-creator-view="decent-creator:${e(r.wallet)}">View ${e(r.name)}’s creator profile</button>` : ''}
      ${own ? projectKey ? `<button type="button" class="toolbar-btn" data-creator-project-edit="${e(projectKey)}">Edit this project / link repositories</button>` : '<button type="button" class="toolbar-btn" data-creator-open>Edit my creator / projects / funds / journey</button>' : ''}
      `}
      ${funds.length ? `<div class="details-group"><h3>Decent funds stewarded</h3><ul>${funds.map(f => `<li><strong>${e(f.name)}</strong> · ${e(f.status)}<p>${e(f.description)}</p>${treasury(f)}${link(f.website, 'Fund website')}</li>`).join('')}</ul></div>` : ''}
      ${connections(node, e, link)}
      ${funding.length ? `<div class="details-group"><h3>Funding sources · self-reported</h3><ul>${funding.map(f => `<li><strong>${e(f.name)}</strong> · ${e(f.status)}${f.amount !== null ? ` · ${e(f.amount)} ${e(f.currency)}` : ''}<small>As of ${e(f.asOf)}${f.projectKey ? ` · ${e(r.projects.find(p => p.key === f.projectKey)?.name)}` : ''}${f.fundRef ? ` · via ${e(fundName(f.fundRef))}` : ''}</small><p>${e(f.note)}</p>${link(f.website, 'Source')}${f.txHash ? link(`${DecentLedgerProof.CHAINS[f.chain].explorer}/tx/${f.txHash}`, 'Payment transaction') : ''}</li>`).join('')}</ul><p class="details-muted">Exploring, applying, and pledges are not receipts. Only transfers checked on the public ledger are verified.</p></div>` : ''}
      ${journey.length ? `<div class="details-group"><h3>Journey &amp; progress</h3><ul>${journey.map(j => `<li><strong>${e(j.date)} · ${e(j.type)}</strong>${j.projectKey ? `<small>${e(r.projects.find(p => p.key === j.projectKey)?.name)}</small>` : ''}<p>${e(j.note)}</p>${link(j.evidence, 'Evidence / update')}</li>`).join('')}</ul></div>` : ''}</div>`;
  }
  const projectUrl = (address, key) => {
    const url = new URL(panelUrl(address));
    url.searchParams.set('entity', `decent-project:${address}:${key}`);
    return url.href;
  };
  const projectEnsFields = (r, p) => ({ description: p.description, website: p.website, fallbackUrl: projectUrl(r.wallet, p.key),
    image: p.image, banner: p.banner ?? DecentCreatorRecords.projectBanner(r, p.key), wallet: p.wallet || r.wallet });
  // Names and Canopy values that CanopyEnsHome compares with live ENS records.
  // `supporters` says whose editions feed the name's supporter lists; every entry knows all project keys so one chain scan serves the wallet.
  function ensEntries(owner) {
    const r = index.creators.find(e => e.record.wallet === owner)?.record;
    if (!r) return [];
    const identity = DecentCreatorRecords.creatorIdentity(r), projectKeys = r.projects.map(p => p.key);
    return [{ key: 'creator', kind: 'creator', title: r.name, ens: identity.ens, supporters: { wallet: r.wallet, projectKeys },
      fields: { description: r.bio, website: r.website, fallbackUrl: panelUrl(r.wallet), image: r.avatar, banner: identity.header, wallet: r.wallet } },
    ...r.projects.map(p => ({ key: p.key, kind: 'project', title: p.name, ens: window.DecentENS?.nameFor(r.wallet, p) || p.ens || '', fields: projectEnsFields(r, p),
      repositories: p.repositories || [],
      supporters: { wallet: r.wallet, key: p.key, projectKeys } }))];
  }
  const projectRow = key => [...byId('creator-projects').children].find(row => row.dataset.key === key);
  // Saves a newly created subname to the signed Canopy record (a free signature, reusing consent given in this session).
  async function linkProjectEns(key, name) {
    const owner = wallet();
    if (!owner || publishing) return;
    if (!(byId('creator-dialog').open && projectRow(key) && editingWallet === owner)) await openEditor(key);
    const row = projectRow(key);
    if (!byId('creator-dialog').open || !row || editingWallet !== owner) return;
    row.querySelector('[data-field="ens"]').value = name;
    signed = null;
    updateProjectSummary(row);
    if (byId('creator-public-consent').checked) byId('creator-form').requestSubmit(byId('creator-publish'));
    else { status(`🪪 ${name} added. Tick consent and sign to show it on your panel; signing is free.`); byId('creator-public-consent').focus(); }
  }
  let ensOffer = null;
  function offerProjectEns() {
    const offer = ensOffer;
    ensOffer = null;
    if (!offer || offer.wallet !== wallet() || !window.CanopyEnsHome) return;
    const entries = ensEntries(offer.wallet);
    if (!entries.find(entry => entry.key === offer.key && !entry.ens)) return;
    window.CanopyEnsHome.open({ wallet: offer.wallet, entries, focusKey: offer.key, offer: true, onLinked: linkProjectEns });
  }
  // The editor button works on unsaved values, so a new name only fills the field; the creator signs it with their other edits.
  function editorEnsHome(row) {
    const get = name => row.querySelector(`[data-field="${name}"]`)?.value.trim() || '';
    const owner = editingWallet, r = index.creators.find(e => e.record.wallet === owner)?.record || editingRecord || { wallet: owner, projects: [] };
    const entry = { key: row.dataset.key, kind: 'project', title: get('name') || 'this project', ens: get('ens').toLowerCase(),
      supporters: { wallet: owner, key: row.dataset.key, projectKeys: [...new Set([...r.projects.map(p => p.key), row.dataset.key])] },
      fields: { ...projectEnsFields({ ...r, wallet: owner }, { key: row.dataset.key }), description: get('description'), website: get('website'),
        image: get('image'), banner: get('banner'), wallet: get('wallet') || owner } };
    const others = ensEntries(owner).filter(item => item.key !== entry.key);
    const creatorEns = byId('creator-ens-name')?.value.trim().toLowerCase();
    if (creatorEns && !others.some(item => item.ens === creatorEns)) others.push({ key: 'creator-draft', kind: 'creator', title: 'You', ens: creatorEns, fields: {} });
    window.CanopyEnsHome?.open({ wallet: owner, entries: [entry, ...others], focusKey: entry.key, onLinked: (_key, name) => {
      if (!row.isConnected) return;
      row.querySelector('[data-field="ens"]').value = name;
      signed = null;
      updateProjectSummary(row);
      status(`🪪 ${name} is yours. Sign & publish to show it on your panel.`);
    } });
  }
  window.DecentCreators = { overlay, openEditor, renderDetails, ensEntries, linkProjectEns, publishRadar,
    publicRecords:() => index.creators.map(entry=>entry.record) };
  document.addEventListener('DOMContentLoaded', () => {
    const form = byId('creator-form');
    document.addEventListener('click', event => {
      if (event.target.closest('[data-dreach-close]')) {
        byId('canopy-dreach').close(); return;
      }
      const construction = event.target.closest('[data-construction]');
      if (construction) {
        const field = construction.dataset.construction, planned = ['Website','Repository','Creator'].includes(field);
        byId('canopy-construction-title').textContent = planned ? `${field} not linked yet` : 'Not linked yet';
        byId('canopy-construction').querySelector('[data-construction-note]').textContent = !planned ? 'Nothing is published or sent.' :
          field === 'Creator' ? 'This planning entry does not name a signed project creator.' : `No ${field.toLowerCase()} has been linked to this project yet.`;
        byId('canopy-construction').showModal(); return;
      }
      if (event.target.closest('[data-dreach]')) {
        window.CanopyDReach?.open(); return;
      }
      if (event.target.closest('[data-creator-open]')) openEditor();
      const editProject = event.target.closest('[data-creator-project-edit]');
      if (editProject) {
        const key = editProject.dataset.creatorProjectEdit, owner = editProject.dataset.creatorWallet ||
          editProject.closest('.decent-project-panel')?.querySelector('[data-creator-view^="decent-creator:"]')?.dataset.creatorView.slice('decent-creator:'.length);
        if (owner && owner === wallet()) {
          if (editProject.hasAttribute('data-edit-project-art') || editProject.hasAttribute('data-edit-project-ledgers')) {
            void openEditor(key).then(() => {
              if (byId('creator-dialog').open && editingProjectKey === key && wallet() === editingWallet) {
                const row = [...byId('creator-projects').children].find(r => r.dataset.key === key);
                row?.querySelector(editProject.hasAttribute('data-edit-project-ledgers') ? '[data-field="ledgers"]' : '[data-field="image"]')?.focus();
              }
            });
          } else openEditor(key);
        }
      }
      const view = event.target.closest('[data-creator-view]');
      if (view) window.dispatchEvent(new CustomEvent('decentcanopy:select-entity', { detail: view.dataset.creatorView }));
    });
    byId('creator-connect').addEventListener('click', () => byId('wallet-connect-button').click());
    byId('creator-show-full').addEventListener('click', event => {
      delete byId('creator-dialog').dataset.startCompact;
      event.currentTarget.hidden = true;
      editorScope();
      byId('creator-name').focus();
    });
    byId('creator-close').addEventListener('click', () => { if (!publishing) byId('creator-dialog').close(); });
    byId('creator-dialog').addEventListener('cancel', event => { if (publishing) event.preventDefault(); });
    byId('creator-publishing-dialog').addEventListener('cancel', event => { if (publishing) event.preventDefault(); });
    byId('creator-publishing-dialog').addEventListener('close', () => { if (!publishing) offerProjectEns(); });
    // Opening the project reloads the page, so the subname offer waits for it there.
    byId('creator-published-panel').addEventListener('click', () => {
      if (ensOffer) sessionStorage.setItem(OFFER, JSON.stringify(ensOffer));
      ensOffer = null;
    });
    const pendingOffer = () => {
      try {
        const offer = JSON.parse(sessionStorage.getItem(OFFER) || 'null');
        if (!offer || offer.wallet !== wallet() || byId('creator-dialog').open ||
          !index.creators.some(e => e.record.wallet === offer.wallet)) return;
        sessionStorage.removeItem(OFFER);
        ensOffer = offer;
        offerProjectEns();
      } catch { sessionStorage.removeItem(OFFER); }
    };
    window.addEventListener('decentcanopy:ready', pendingOffer);
    window.addEventListener('decentcanopy:wallet-change', pendingOffer);
    byId('creator-publishing-done').addEventListener('click', () => {
      byId('creator-publishing-dialog').close();
      byId('creator-publish').focus();
    });
    byId('creator-dialog').addEventListener('close', () => {
      generation++;
      startingProject = null;
      disconnectGitHub().catch(error => {
        console.error('[Canopy GitHub disconnect]', error);
        status(`GitHub disconnect was not confirmed: ${error.message}`, true);
      });
    });
    form.addEventListener('click', event => {
      if (event.target.closest('[data-creator-ens-tree]')) {
        if (!window.CanopyEnsHome?.tree) { status('ENS tools are still loading.', true); return; }
        window.CanopyEnsHome.tree({ wallet: editingWallet })
          .catch(error => status(`ENS setup unavailable: ${error.message}`, true));
        return;
      }
      const upload = event.target.closest('[data-image-upload]');
      if (upload) { upload.closest('[data-image-picker]').querySelector('[data-image-file]').click(); return; }
      const ensHome = event.target.closest('[data-ens-editor]');
      if (ensHome) { editorEnsHome(ensHome.closest('fieldset')); return; }
      const connectGitHub = event.target.closest('[data-github-connect], [data-github-more]');
      if (connectGitHub) { githubRepositories(connectGitHub.closest('fieldset'), connectGitHub); return; }
      const disconnect = event.target.closest('[data-github-disconnect]');
      if (disconnect) {
        const output = disconnect.closest('fieldset').querySelector('[data-github-status]');
        disconnectGitHub().then(() => {
          document.querySelectorAll('[data-github-status]').forEach(el => { el.textContent = 'GitHub disconnected. Selected URL links are unchanged; remove them below to unlink, then publish.'; });
        }).catch(error => { console.error('[Canopy GitHub disconnect]', error); output.textContent = error.message; });
        return;
      }
      const addGitHub = event.target.closest('[data-github-add]');
      if (addGitHub) {
        const row = addGitHub.closest('fieldset'), input = row.querySelector('[data-field="repositories"]');
        try {
          const existing = window.CanopyGitHubRepositories.parseInput(input.value);
          const selected = [...row.querySelector('[data-github-options]').selectedOptions].map(option => option.value);
          const links = DecentCreatorRecords.repositories([...new Set([...existing, ...selected])]);
          input.value = links.join('\n');
          invalidateRepositoryPreview(row);
          signed = null;
          updateProjectSummary(row);
          row.querySelector('[data-github-status]').textContent = `${links.length} repository links in this draft. Review before signing; nothing has been published.`;
        } catch (error) { row.querySelector('[data-github-status]').textContent = error.message; }
        return;
      }
      const preview = event.target.closest('[data-preview-repositories]');
      const clear = event.target.closest('[data-clear-repositories]');
      if (preview || clear) {
        const row = (preview || clear).closest('fieldset');
        if (clear) {
          row.querySelector('[data-field="repositories"]').value = '';
          invalidateRepositoryPreview(row);
          signed = null;
          updateProjectSummary(row);
        } else previewRepositories(row, preview);
        return;
      }
      const add = event.target.closest('[data-add-entry]'), remove = event.target.closest('[data-remove-entry]');
      if (editingProjectKey) return;
      if (add) { addRow(add.dataset.addEntry); signed = null; if (add.dataset.addEntry === 'projects') refreshProjects(); }
      if (remove) { remove.closest('fieldset').remove(); signed = null; refreshProjects(); refreshRefs(); }
    });
    function refreshProjects() {
      const options = projectOptions();
      form.querySelectorAll('[data-field="projectKey"]').forEach(select => {
        const current = select.value;
        select.replaceChildren(...options.map(([value, title]) => new Option(title, value)));
        if (options.some(([value]) => value === current)) select.value = current;
        else if (current) {
          select.add(new Option('Removed project — choose a replacement', current));
          select.value = current;
          status('A project was removed. Choose the correct project for its journey/funding entries before saving.', true);
        }
      });
    }
    form.addEventListener('input', event => {
      signed = null;
      const picker = event.target.closest('[data-image-picker]');
      if (picker && event.target.type === 'url') imagePreview(picker);
      if (event.target.closest('#creator-projects')) updateProjectSummary(event.target.closest('fieldset'));
      if (event.target.matches('[data-field="repositories"]')) invalidateRepositoryPreview(event.target.closest('fieldset'));
      if (event.target.closest('#creator-projects')) refreshProjects();
      if (event.target.matches('[data-field="name"]') && event.target.closest('#creator-projects, #creator-funds')) refreshRefs();
    });
    form.addEventListener('change', event => {
      if (event.target.matches('[data-image-file]')) { void uploadImage(event.target); return; }
      signed = null;
      if (event.target.closest('#creator-projects')) updateProjectSummary(event.target.closest('fieldset'));
    });
    form.addEventListener('invalid', event => {
      const disclosure = event.target.closest('.creator-project-editor');
      if (disclosure) disclosure.open = true;
    }, true);
    // Closing a file picker fires a bubbling `cancel`; keep it away from the dialog's Esc handling.
    form.addEventListener('cancel', event => { if (event.target.matches?.('[data-image-file]')) event.stopPropagation(); });
    async function action(button, fn, showPublication = false) {
      if (publishing) return;
      button.disabled = true;
      const dialog = byId('creator-publishing-dialog');
      try {
        if (showPublication) {
          publishing = true;
          form.inert = true;
          byId('creator-close').disabled = true;
          form.setAttribute('aria-busy', 'true');
          dialog.dataset.state = 'working';
          byId('creator-published-panel').hidden = true;
          byId('creator-publishing-done').hidden = true;
          byId('creator-publishing-help').hidden = false;
          publicationStage('Preparing your canopy record', 'Checking your profile before requesting a signature…');
          dialog.showModal();
          byId('creator-publishing-title').focus();
        }
        await fn();
        if (showPublication) dialog.dataset.state = 'success';
      } catch (error) {
        status(error.message, true);
        if (showPublication) dialog.dataset.state = 'error';
      } finally {
        button.disabled = false;
        if (showPublication) {
          publishing = false;
          form.inert = false;
          form.removeAttribute('aria-busy');
          byId('creator-close').disabled = false;
          byId('creator-publishing-title').textContent = dialog.dataset.state === 'success' ? 'Your creator record is published' : 'Publication was not confirmed';
          byId('creator-publishing-help').hidden = true;
          byId('creator-publishing-done').hidden = false;
          byId('creator-publishing-done').focus();
        }
      }
    }
    byId('creator-preview').addEventListener('click', event => action(event.currentTarget, async () => {
      if (!byId('creator-local-consent').checked) throw new Error('Consent to browser-local draft storage first.');
      await finishIdentityReads();
      const record = collect(), saved = drafts();
      if (editingProjectKey && saved[record.wallet] && !saved[record.wallet].projects.some(p => p.key === editingProjectKey)) {
        throw new Error('Your full-profile draft removed this project. Restore it in My creator before previewing this project, or publish the project update without changing that draft.');
      }
      saved[record.wallet] = editingProjectKey ? projectDraft(record, saved[record.wallet]) : record;
      saved.previewWallet = record.wallet;
      localStorage.setItem(KEY, JSON.stringify(saved));
      location.href = 'index.html?canopy=creators';
    }));
    byId('creator-export').addEventListener('click', event => action(event.currentTarget, async () => {
      if (!signed) await sign();
      download({ format: 'decentcanopy-signed-creator', version: 1, ...signed });
      status('Downloaded your signed, portable record. It has not been published by this action.');
    }));
    form.addEventListener('submit', event => { event.preventDefault(); action(byId('creator-publish'), publish, true); });
    byId('creator-clear').addEventListener('click', event => action(event.currentTarget, () => {
      const saved = drafts(); if (editingWallet) delete saved[editingWallet]; delete saved.previewWallet;
      localStorage.setItem(KEY, JSON.stringify(saved));
      status('Local draft and preview cleared. Published IPFS copies are not deleted. Reload to restore the published view.');
      fill(index.creators.find(e => e.record.wallet === editingWallet)?.record);
    }));
    byId('creator-import').addEventListener('change', event => action(event.currentTarget, async () => {
      const file = event.currentTarget.files[0];
      if (!file) return;
      if (file.size > 40000) throw new Error('Signed imports must be at most 40 KB.');
      const envelope = JSON.parse(await file.text()), record = DecentCreatorRecords.verify(envelope, ethers.verifyMessage);
      if (record.wallet !== editingWallet) throw new Error('This signed export belongs to another wallet.');
      fill(record); status('Verified signed export loaded for editing. A new signature is required to publish your changes.');
    }));
    window.addEventListener('decentcanopy:wallet-change', () => {
      generation++; signed = null;
      disconnectGitHub().catch(error => {
        console.error('[Canopy GitHub disconnect]', error);
        status(error.message, true);
      });
      if (byId('creator-dialog').open && !publishing) openEditor(null, startingProject);
    });
  });
}());
