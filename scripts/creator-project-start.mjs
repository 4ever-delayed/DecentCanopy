import { canopySupporters } from './canopy-emblems.mjs';
import { rememberCanopyNode } from './canopy-local-node.mjs';
import { prepareImage, publicImage, pinPreparedImage } from './creator-project-art.mjs';
import { UPLOAD_STAGES, uploadPublicImage, walletSigner } from './creator-image-upload.mjs';
import { walletProvider } from './canopy-wallet.mjs';

let active;
export function open({ wallet = '', name = '', description = '', adding = false, giveth = null } = {}) {
  if (active) return;
  const dialog = document.createElement('dialog');
  active = dialog;
  dialog.className = 'inviter-prompt creator-start';
  dialog.setAttribute('aria-label', 'Start a Canopy project');
  dialog.innerHTML = `<form data-step="name" class="inviter-card">
      <span class="inviter-ufo" aria-hidden="true">🛸</span>
      <button type="button" class="start-close" data-dismiss aria-label="Close project draft">×</button>
      <h2>What are you working on?</h2>
      <label>Already on Giveth? <input data-giveth type="url" placeholder="Paste your Giveth project link"></label>
      <small data-giveth-status role="status"></small>
      <label>Project ENS (optional)<input data-project-ens-name maxlength="255" autocomplete="off" placeholder="yourproject.eth"></label>
      <small data-identity-status role="status"></small>
      <small class="start-ens-hint">🪪 No project name yet? Leave it blank: after publishing, we’ll offer <strong>project.yourname.eth</strong>.</small>
      <label>Project name<input name="project" maxlength="100" autocomplete="off" placeholder="Name your project"></label>
      <button class="inviter-confirm" type="submit">🌱 Start my project</button><small>Your project isn’t public yet.</small>
    </form>
    <form data-step="story" class="inviter-card start-story" hidden>
      <header class="start-canopy">
        <button type="button" data-name class="start-close" aria-label="Edit project name or ENS">←</button>
        <button type="button" class="inviter-info" aria-label="About the canopy" aria-expanded="false" aria-controls="start-about">ⓘ</button>
        <div class="start-emblems" role="group" aria-label="Explore project Supporters on Base"></div>
        <button type="button" class="start-pyramid" aria-label="Watch the Secret Pyramid film"><img src="assets/creator-canopy/secret-pyramid.webp" alt=""></button>
      </header>
      <div class="start-body">
        <div id="start-about" class="inviter-info-text" hidden>Tap a project emblem to inspect its Supporter edition. Buying is optional and won’t mint your own series. The pyramid plays its film.</div>
        <input data-file type="file" accept="image/png,image/jpeg,image/webp" hidden>
        <input data-ens-avatar type="hidden"><input data-ens-banner type="hidden"><input data-ens-website type="hidden">
        <button type="button" class="start-image" data-choose><img data-thumb alt="" hidden><span>Add project image</span></button>
        <small data-art-status role="status"></small>
        <button type="button" class="toolbar-btn" data-edit-ens>Project name &amp; ENS</button>
        <details class="start-host"><summary>Public artwork &amp; IPFS</summary>
          <label>Artwork URL (HTTPS, optional)<input data-url type="url" placeholder="https://…" maxlength="2048"></label>
          <div data-prepared hidden><p>Your prepared image stays in this tab until you continue. Continuing uploads it to public IPFS (copies may persist). Prefer your own node? Pin it with IPFS Desktop instead.</p>
            <button type="button" class="toolbar-btn" data-pin>Pin publicly with my IPFS Desktop</button>
            <a data-download download="project-art.webp">Download prepared image</a>
            <button type="button" class="toolbar-btn" data-remove>Remove selected image</button></div>
        </details>
        <h2 data-title tabindex="-1"></h2>
        <label>What are you making? <small>Optional</small><textarea name="description" rows="2" maxlength="1200" placeholder="A live set recorded in my neighborhood."></textarea></label>
        <button type="submit" class="inviter-confirm">Preview my project →</button>
      </div>
    </form>
    <section data-step="preview" class="inviter-card start-preview" hidden>
      <small>DecentCanopy · project preview</small>
      <article><div class="start-frame"><img alt="" hidden><span aria-hidden="true"></span></div><h2 data-title tabindex="-1"></h2><p data-description></p></article>
      <img class="start-ens-banner" data-proof-banner alt="Project ENS banner" referrerpolicy="no-referrer" hidden>
      <a class="toolbar-btn" data-proof-website target="_blank" rel="noopener noreferrer" hidden>Open project website ↗</a>
      <p>Still a draft. Sign to publish your creator panel and project. Minting an approved Supporter series is a separate step.</p>
      <div data-art-gate hidden><p>📤 Your image uploads to public IPFS when you continue: one free wallet signature, no gas.</p>
        <label><input type="checkbox" data-omit> Publish without this image instead</label></div>
      <div class="participation-actions"><button type="button" class="toolbar-btn" data-edit>← Edit</button>
        <button type="button" class="inviter-confirm" data-continue>${adding ? 'Add to my panel' : 'Create my panel'} →</button></div>
      <p data-review-status role="status"></p>
    </section>`;
  const $ = s => dialog.querySelector(s);
  const nameInput = $('[name="project"]'), story = $('[data-step="story"]'), desc = $('[name="description"]');
  const host = $('.start-host'), artStatus = $('[data-art-status]'), url = $('[data-url]'), thumb = $('[data-thumb]');
  const ensInput = $('[data-project-ens-name]'), avatar = $('[data-ens-avatar]'), banner = $('[data-ens-banner]'), website = $('[data-ens-website]');
  let fileUrl = '', blob = null, busy = false, step = '';
  const key = crypto.randomUUID();
  dialog.dataset.projectKey = key;
  nameInput.value = name.slice(0, 100); desc.value = description.slice(0, 1200);
  const applySource = source => {
    for (const [k,field] of Object.entries({name:nameInput,description:desc,image:avatar,website})) {
      if (!field.value || field.value === giveth?.[k]) field.value = source[k];
    }
    giveth = source;
    $('[data-giveth]').value = source.website;
    $('[data-giveth-status]').textContent = 'Linked to Giveth. Your edits take priority.';
    artControls();
  };
  const show = next => {
    step = next;
    dialog.dataset.step = next;
    dialog.querySelectorAll('[data-step]').forEach(s => { s.hidden = s.dataset.step !== next; });
    dialog.querySelectorAll('[data-title]').forEach(h => { h.textContent = nameInput.value.trim(); });
    dialog.scrollTop = 0;
    (next === 'name' ? nameInput : $(`[data-step="${next}"] [data-title]`)).focus();
  };
  function lock(value) {
    busy = value;
    for (const node of story.querySelectorAll('button, input, textarea')) node.disabled = value;
  }
  function release() {
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl = ''; blob = null;
  }
  function artControls() {
    $('[data-prepared]').hidden = !blob; thumb.hidden = !(blob || avatar.value);
    $('[data-choose] span').textContent = blob || avatar.value ? 'Change project image' : 'Add project image';
    if (fileUrl) { thumb.src = fileUrl; $('[data-download]').href = fileUrl; }
    else { if (avatar.value) { thumb.referrerPolicy = 'no-referrer'; thumb.src = avatar.value; } else thumb.removeAttribute('src'); $('[data-download]').removeAttribute('href'); }
    $('[data-omit]').checked = false;
  }
  window.DecentENS.bindIdentity(ensInput,{display:nameInput,description:desc,avatar,header:banner,website},$('[data-identity-status]'),()=>{
    nameInput.setCustomValidity(''); artControls();
  });
  $('[data-step="name"]').onsubmit = async e => {
    e.preventDefault();
    const link = $('[data-giveth]'), note = $('[data-giveth-status]');
    if (!link.value) giveth = null;
    else if (link.value !== giveth?.website) {
      note.textContent = 'Checking Giveth…';
      const requested = link.value;
      try {
        const {readProject} = await import('./giveth.mjs');
        const source = await readProject(requested);
        if (link.value !== requested || !dialog.open || step !== 'name') return;
        if (!source) throw new Error('This project is not publicly listed.');
        applySource(source);
      } catch (error) { note.textContent = error.message; return; }
    }
    const pending = window.DecentENS.pendingIdentity(ensInput);
    await pending;
    if (pending !== window.DecentENS.pendingIdentity(ensInput) || !dialog.open || step !== 'name' || !ensInput.reportValidity()) return;
    if (!nameInput.value.trim()) { nameInput.setCustomValidity('Enter a project name.'); nameInput.reportValidity(); return; }
    show('story');
  };
  nameInput.oninput = () => nameInput.setCustomValidity('');
  url.oninvalid = () => { host.open = true; };
  $('[data-name]').onclick = () => show('name');
  $('[data-edit-ens]').onclick = () => { show('name'); ensInput.focus(); };
  const dismiss = () => {
    if (!busy && (!(blob || nameInput.value || desc.value) || window.confirm('Discard this unsigned project draft?'))) dialog.close();
  };
  $('[data-dismiss]').onclick = dismiss;
  dialog.oncancel = event => { event.preventDefault(); dismiss(); };
  $('.inviter-info').onclick = event => {
    const info = $('#start-about'); info.hidden = !info.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!info.hidden));
  };
  const scene = $('.start-emblems');
  for (const item of canopySupporters) {
    const b = document.createElement('button'), disc = document.createElement('span'), img = new Image();
    b.type = 'button'; b.dataset.size = item.size;
    b.style.left = `${item.at[0]}%`; b.style.top = `${item.at[1]}%`; b.style.setProperty('--accent', item.accent);
    b.title = `Review ${item.name} Supporter on Base — ${item.role}`;
    b.setAttribute('aria-label', b.title); b.setAttribute('aria-haspopup', 'dialog');
    img.src = item.icon; img.alt = ''; if (item.fullBleed) img.className = 'full-bleed';
    b.onclick = async () => {
      try {
        const { openEmblemOffer } = await import('./canopy-emblem-checkout.mjs');
        if (dialog.open && step === 'story') openEmblemOffer(item, b);
      } catch { artStatus.textContent = 'Checkout could not load. Your project is unchanged.'; }
    };
    disc.append(img); b.append(disc); scene.append(b);
  }
  const film = document.createElement('dialog');
  film.className = 'creator-start-film'; film.setAttribute('aria-label', 'Secret Pyramid film');
  film.innerHTML = `<button type="button" class="toolbar-btn">Close film ×</button><video controls playsinline muted preload="none"
    poster="assets/creator-canopy/secret-pyramid.webp" src="assets/creator-canopy/secret-pyramid.mp4"></video>`;
  const video = film.querySelector('video');
  $('.start-pyramid').onclick = () => { film.showModal(); video.play().catch(() => {}); };
  film.querySelector('button').onclick = () => film.close();
  film.onclose = () => video.pause();
  $('[data-choose]').onclick = () => $('[data-file]').click();
  // Closing the picker fires a bubbling `cancel`; it must not reach the card's Esc handler.
  $('[data-file]').addEventListener('cancel', event => event.stopPropagation());
  $('[data-file]').onchange = async event => {
    const input = event.target, file = input.files?.[0]; input.value = '';
    if (!file || busy) return;
    lock(true); artStatus.textContent = 'Preparing your image in this tab…';
    try {
      const prepared = await prepareImage(file);
      if (!dialog.open) return;
      release(); blob = prepared; fileUrl = URL.createObjectURL(blob); url.value = ''; artControls();
      artStatus.textContent = '✅ Image ready. It uploads to public IPFS when you continue.';
    } catch (e) { artStatus.textContent = `${e.message} ${fileUrl ? 'Your previous image is unchanged.' : 'No image added.'}`; }
    finally { lock(false); }
  };
  $('[data-remove]').onclick = () => { release(); url.value = ''; artControls(); artStatus.textContent = 'Image removed from this draft.'; };
  $('[data-pin]').onclick = async () => {
    if (busy || !blob) return;
    lock(true); artStatus.textContent = 'Pinning with your local node and checking the public gateway…';
    try {
      url.value = await pinPreparedImage(blob);
      rememberCanopyNode(localStorage);
      artStatus.textContent = 'Pin and public bytes checked. This URL will be included when you sign.';
    } catch (e) { artStatus.textContent = e.message; }
    finally { lock(false); }
  };
  function preview() {
    if (busy) return;
    let https;
    try { https = publicImage(url.value); }
    catch (error) { host.open = true; artStatus.textContent = error.message; url.focus(); return; }
    const img = $('.start-frame img'), initial = $('.start-frame span');
    const src = https || fileUrl || avatar.value;
    const header = $('[data-proof-banner]'), site = $('[data-proof-website]');
    header.hidden = !banner.value; if (banner.value) header.src = banner.value; else header.removeAttribute('src');
    site.hidden = !website.value; if (website.value) site.href = website.value; else site.removeAttribute('href');
    img.hidden = !src; initial.hidden = !!src;
    initial.textContent = nameInput.value.trim().slice(0,1).toUpperCase();
    if (src) {
      img.referrerPolicy = 'no-referrer'; img.src = src;
      img.onerror = () => { $('[data-review-status]').textContent = 'Public artwork could not be displayed. Check the URL before signing.'; };
    } else img.removeAttribute('src');
    $('[data-description]').textContent = desc.value.trim();
    $('[data-art-gate]').hidden = !blob || !!https;
    $('[data-review-status]').textContent = '';
    show('preview');
  }
  story.onsubmit = e => { e.preventDefault(); preview(); };
  $('[data-edit]').onclick = () => show('story');
  $('[data-continue]').onclick = async () => {
    if (busy) return;
    const note = $('[data-review-status]');
    const current = window.decentCanopyWallet?.address?.toLowerCase();
    if (wallet && current !== wallet) { note.textContent = 'Switch back to the wallet that started this project before continuing.'; return; }
    if (blob && !url.value && !$('[data-omit]').checked) {
      const raw = walletProvider();
      if (!current || !raw) {
        note.textContent = '🔌 Connect your wallet to upload your image, then press continue again.';
        document.getElementById('wallet-connect-button')?.click(); return;
      }
      const preview = $('[data-step="preview"]'), uploading = blob;
      busy = true; preview.querySelectorAll('button, input').forEach(node => { node.disabled = true; });
      try {
        const uploaded = await uploadPublicImage(blob, { address: current, signer: walletSigner(raw, current),
          name: 'project-art', onStage: stage => { note.textContent = UPLOAD_STAGES[stage]; } });
        if (!dialog.open || blob !== uploading) return;
        url.value = uploaded;
      } catch (error) {
        note.textContent = `${error.message || 'Upload failed.'} Your draft is unchanged: try again, or tick “Publish without this image”.`;
        return;
      } finally { busy = false; preview.querySelectorAll('button, input').forEach(node => { node.disabled = false; }); }
      if (window.decentCanopyWallet?.address?.toLowerCase() !== current) { note.textContent = 'Wallet changed during the upload. Switch back, then continue.'; return; }
    }
    const start = { key, wallet: wallet || current, name: nameInput.value.trim(), giveth,
      description: desc.value.trim(), image: publicImage(url.value || avatar.value), website:website.value, banner:banner.value, ens:ensInput.value.trim().toLowerCase() };
    if (!window.DecentCreators?.openEditor) { note.textContent = 'The signed creator editor is unavailable. Your draft is still here.'; return; }
    // Keep the project card underneath the native editor. Closing the editor can return to this draft.
    const editor = document.getElementById('creator-dialog');
    editor.addEventListener('close', () => { if (dialog.open) show('preview'); }, { once: true });
    window.DecentCreators.openEditor(null, start);
  };
  dialog.onclose = () => { release(); film.remove(); dialog.remove(); active = null; };
  if (giveth) applySource(giveth);
  document.body.append(dialog, film); dialog.showModal(); show(nameInput.value.trim() ? 'story' : 'name');
  return { dialog };
}

if (typeof document !== 'undefined') {
  window.CanopyProjectStart = { open, published(key) { if (active?.dataset.projectKey === key) active.close(); } };
  document.addEventListener('click', event => {
    const b = event.target.closest('[data-creator-add-project]');
    if (!b) return;
    const wallet = b.dataset.creatorAddProject;
    if (wallet && wallet !== window.decentCanopyWallet?.address?.toLowerCase()) return;
    document.dispatchEvent(new CustomEvent('decentcanopy:close-ankh-menus'));
    open({ wallet, adding: !!wallet });
  });
  const params = new URLSearchParams(location.search);
  if (params.get('startProject') === '1' && !params.has('canopyReferral') && !params.has('creatorMint') && !params.has('pinning')) {
    const f = new URLSearchParams(location.hash.slice(1));
    open({ name: f.get('projectName') || '', description: f.get('description') || '' });
  }
}
