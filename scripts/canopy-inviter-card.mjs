// "🛸 Who brought you here?" for Canopy referral links: pick the inviter, sign the campaign join, then follow the path.
// Adapted from TheJollyLaMa/DecentBusking js/inviter-prompt.mjs (openInviterPrompt, inviterChoices, avatarNode,
// referrerLabel) at commit f77bf81 (Apache-2.0; see scripts/vendor/busking/NOTICE). Joining reuses the signed
// campaign join in canopy-campaigns.mjs, which loads this module only when a visitor arrives with an invite link.
import { infoTip } from './vendor/busking/pinner-tip.mjs';
import { rewardChips } from './first-project-campaigns.mjs';
import { canopyCampaigns, campaignPhase, referralInvite, referralProgress, recordedInviter, ensNameOf } from './canopy-campaigns.mjs';
import { isSplitReferral, referralPrizes } from './canopy-referral-plan.mjs';
import { campaignRewards } from './first-project-settlement.mjs';

const lower = value => String(value || '').toLowerCase();
const short = wallet => `${wallet.slice(0, 6)}…${wallet.slice(-4)}`;
const day = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const reward = c => rewardChips(c).map(chip => `${chip.icon} ${chip.label}`).join(' + ');

export function inviterInfoLines(c) {
  if (isSplitReferral(c)) return [`🤝 ${c.title}`, ...referralPrizes(c), 'Join before your first Canopy profile and project. Prior Busking participation is fine.',
    'Mint the first approved edition for that project inside the window. The two ETH payments and #79 transfer have separate receipts.',
    `⏳ ${day(c.endsAt)} · steward review`, `📜 ${c.terms}`];
  return [c ? `🤝 ${c.title}` : '🤝 Canopy referral', c ? `🎁 ${reward(c)} → 👽 your inviter` : '🎁 → 👽 your inviter',
    '① 👽 → ✍️ free signature on Base', '② 🌱 publish → ⚸ approval', '③ ✦ mint your Supporter series',
    ...(c ? [`⏳ ${day(c.endsAt)} · 👀 steward review`,
      ...(c.terms ? [`📜 ${c.terms}`] : [])] : [])];
}

/** Referrers registered in the linked open Canopy referral offer; the link's own referrer comes first.
 * The viewer is left out unless `includeSelf` (a referrer previewing the card newcomers see). */
export function inviteChoices(state, invite, viewer = '', now = Date.now(), { includeSelf = false } = {}) {
  const campaign = invite?.campaignId ? canopyCampaigns(state).find(c => c.id === invite.campaignId && c.template === 'supporter-referral') : null;
  if (!campaign || campaignPhase(campaign, now) !== 'open') return [];
  const me = lower(viewer), ref = lower(invite.referrer);
  if (isSplitReferral(campaign) && campaign.curatedReferrers?.length) return campaign.curatedReferrers
    .filter(w => includeSelf || w !== me).sort((a, b) => Number(b === ref) - Number(a === ref));
  // A referee can share their own link too, so the link's referrer counts when they are any member of this offer.
  const members = (state.members || []).filter(m => m.campaignId === campaign.id && (includeSelf || lower(m.wallet) !== me) &&
    (!m.referrer || lower(m.wallet) === ref))
    .sort((a, b) => (lower(b.wallet) === ref) - (lower(a.wallet) === ref) || String(a.joinedAt || '').localeCompare(String(b.joinedAt || '')));
  return [...new Set(members.map(m => lower(m.wallet)))];
}

/** 'path' once the viewer joined this offer through someone, 'preview' for its referrers and the link's owner, otherwise 'ask'. */
export function inviterCardMode(state, invite, viewer = '') {
  if (!invite?.campaignId) return 'none';
  const { role } = referralProgress(state, invite.campaignId, viewer);
  if (role === 'referee') return 'path';
  return role === 'referrer' || (!!viewer && lower(viewer) === lower(invite.referrer)) ? 'preview' : 'ask';
}

export function canCloseInviter({ preview, loading, state, closed, choices, problem, walletAvailable }) {
  return preview || (!loading && (!state || closed || !choices || !!problem || !walletAvailable));
}

/** The referee's path after joining: ① publish → ② steward approval → ③ mint → 🎁 the inviter earns. */
export function inviteePath(state, campaignId, viewer, published = false) {
  const progress = referralProgress(state, campaignId, viewer);
  const status = progress.ownClaim?.status || '';
  const minted = !!status && status !== 'rejected';
  const split = isSplitReferral(state?.campaigns?.find(c => c.id === campaignId));
  const rewards = split && progress.ownClaim ? campaignRewards(state, progress.ownClaim.id)
    .filter(x => x.wallet === progress.ownClaim.subjectWallet.toLowerCase()) : [];
  const settled = status === 'paid' && (!split || rewards.length === 2 && rewards.every(x => ['delivered', 'paid'].includes(x.status)));
  return { referrer: progress.referrer, claim: progress.ownClaim, steps: [
    { key: 'publish', state: published || minted ? 'done' : 'current' },
    { key: 'approve', state: minted ? 'done' : published ? 'waiting' : 'todo' },
    { key: 'mint', state: minted ? 'done' : published ? 'current' : 'todo' },
    { key: 'earn', state: settled ? 'done' : minted ? 'waiting' : 'todo' },
  ] };
}

const people = new Map();
const picture = (win, value) => { try { return win.DecentCreatorImages?.imageUrl(value) || value || ''; } catch { return ''; } };

/** Canopy creator name and avatar first, then ENS (project name or reverse record), then the short wallet. */
function referrerLabel(win, wallet, creators) {
  const target = lower(wallet);
  if (!people.has(target)) {
    people.set(target, (async () => {
      const index = await creators().catch(() => null);
      const record = index?.creators?.find(c => lower(c.record?.wallet) === target)?.record || null;
      let label = record?.name || '', avatar = record?.avatar ? picture(win, record.avatar) : '';
      if (!label || !avatar) {
        let ens = '';
        try { ens = (record?.projects || []).map(project => win.DecentENS?.nameFor(target, project)).find(Boolean) || ''; } catch {}
        if (!ens && !label) ens = await ensNameOf(win, target);
        if (ens && !avatar && win.DecentENS?.artworkProfile) {
          avatar = await win.DecentENS.artworkProfile(ens).then(profile => profile.avatar || '', () => '');
        }
        if (!label && ens) label = ens;
      }
      return { wallet: target, label: label || short(target), avatar };
    })());
  }
  return people.get(target);
}

function avatarNode(doc, lookup, small = false) {
  const node = doc.createElement('span');
  node.className = `inviter-avatar${small ? ' is-small' : ''}`;
  node.setAttribute('aria-hidden', 'true');
  node.textContent = '👽';
  void lookup.then(found => {
    if (!found?.avatar) return;
    const img = doc.createElement('img');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    // The placeholder stays until the picture has loaded, so a slow gateway never leaves an empty circle.
    img.onload = () => node.replaceChildren(img);
    img.src = found.avatar;
  });
  return node;
}

function personNode(doc, lookup, wallet) {
  const node = doc.createElement('span');
  node.className = 'inviter-via';
  const name = doc.createElement('span');
  name.className = 'inviter-via-name';
  name.textContent = short(wallet);
  void lookup.then(found => { name.textContent = found.label; });
  node.append(avatarNode(doc, lookup, true), name);
  return node;
}

let current = null;

/**
 * Shows the card for an arrival invite. `campaigns` is the mounted campaigns module:
 * { state, viewer, refresh, withBusy, join(campaignId, referrer), openDialog(campaignId), creators }.
 */
export function mountInviterCard({ doc = document, invite, campaigns }) {
  const win = doc.defaultView;
  if (current || !invite?.campaignId || inviterCardMode(campaigns.state(), invite, campaigns.viewer()) === 'none') return current;
  const dialog = doc.createElement('dialog');
  dialog.className = 'inviter-prompt cc-inviter';
  dialog.setAttribute('aria-labelledby', 'cc-inviter-title');
  dialog.innerHTML = `
    <form method="dialog" class="inviter-card">
      <span class="inviter-ufo" aria-hidden="true">🛸</span>
      <h2 id="cc-inviter-title">Who brought you here?</h2>
      <button type="button" class="inviter-info" aria-label="How Canopy referrals work" aria-expanded="false" aria-controls="cc-inviter-about">ⓘ</button>
      <ol id="cc-inviter-about" class="inviter-info-text" hidden></ol>
      <div class="inviter-chips" role="radiogroup" aria-label="Who brought you here?"></div>
      <div data-inviter-start class="creator-start-fields" hidden>
        <h3>What are you working on?</h3>
        <label>Project name<input name="project" maxlength="100" placeholder="Name your project" autocomplete="off"></label>
        <button type="submit" class="inviter-confirm">🌱 Start my project</button>
        <small>Your project isn’t public yet.</small>
      </div>
      <details data-inviter-steps hidden><summary>Your next steps</summary>
      <ol class="inviter-path" aria-label="Your path" hidden></ol>
      </details>
      <p class="inviter-status" role="status" aria-live="polite"></p>
      <div class="inviter-actions" data-view="ask">
        <p data-split-prizes hidden></p>
        <label class="fp-check" data-split-accept hidden><input type="checkbox"> I accept this split offer’s terms (ⓘ)</label>
        <button type="button" class="inviter-skip" hidden>Close</button>
        <button type="submit" class="inviter-confirm" disabled>👽 That’s them</button>
      </div>
      <div class="inviter-actions" data-view="path" hidden>
        <button type="button" class="inviter-skip" data-inviter-done>✓ Got it</button>
        <button type="button" class="inviter-skip" data-inviter-tour>🐇 Explore Canopy</button>
        <button type="button" class="inviter-confirm" data-inviter-campaign>🎁 Campaign</button>
      </div>
    </form>`;
  const $ = selector => dialog.querySelector(selector);
  const title = $('#cc-inviter-title'), about = $('#cc-inviter-about'), chipBox = $('.inviter-chips');
  const path = $('.inviter-path'), status = $('.inviter-status'), skip = $('[data-view="ask"] .inviter-skip');
  const confirm = $('[data-view="ask"] .inviter-confirm'), askActions = $('[data-view="ask"]'), pathActions = $('[data-view="path"]');
  const listeners = new AbortController();
  let view = '', preview = false, chosen = '', touched = false, busy = false, lastError = '', chipKey = null, pathKey = '', aboutKey = '';
  let canCloseAsk = false, shownTerms = '';
  let creatorIndex = null, creatorLoaded = false, loading = false;
  const creators = () => campaigns.creators();
  const label = wallet => referrerLabel(win, wallet, creators);
  const campaign = () => canopyCampaigns(campaigns.state()).find(c => c.id === invite.campaignId && c.template === 'supporter-referral') || null;

  function renderAbout() {
    const lines = inviterInfoLines(campaign());
    if (aboutKey === lines.join('\n')) return;
    aboutKey = lines.join('\n');
    about.replaceChildren(...lines.map(line => Object.assign(doc.createElement('li'), { textContent: line })));
  }

  function select(wallet, focus = false) {
    chosen = wallet;
    touched = true;
    lastError = '';
    render();
    if (focus) chipBox.querySelector('[aria-checked="true"]')?.focus();
  }
  function renderChips(choices, me = '', known = '') {
    // An inviter already on record is the only one the join accepts, so it is picked ahead of the link's.
    const first = choices.includes(known) ? known : lower(invite.referrer);
    if (!touched || !choices.includes(chosen)) chosen = choices.includes(first) ? first : '';
    const key = `${me}:${choices.join()}`;
    if (key !== chipKey) {
      chipKey = key;
      chipBox.replaceChildren(...choices.map(wallet => {
        const chip = doc.createElement('button');
        const self = wallet === me;
        chip.type = 'button';
        chip.className = `inviter-chip${self ? ' is-self' : ''}`;
        chip.dataset.wallet = wallet;
        chip.setAttribute('role', 'radio');
        const lookup = label(wallet);
        const name = doc.createElement('span');
        name.className = 'inviter-chip-name';
        name.textContent = short(wallet);
        void lookup.then(found => {
          name.textContent = self ? `${found.label} · you` : found.label;
          chip.title = self ? `${found.label} (you · newcomers tap this)` : found.label;
        });
        chip.append(avatarNode(doc, lookup), name);
        chip.addEventListener('click', () => select(wallet));
        return chip;
      }));
    }
    chipBox.hidden = !choices.length;
    [...chipBox.children].forEach((chip, index) => {
      const on = chip.dataset.wallet === chosen;
      chip.setAttribute('aria-checked', String(on));
      chip.tabIndex = on || (!chosen && index === 0) ? 0 : -1;
    });
  }

  function renderAsk() {
    const state = campaigns.state(), me = campaigns.viewer(), wallet = win.decentCanopyWallet, now = Date.now();
    const offer = campaign(), split = isSplitReferral(offer);
    const prizes = $('[data-split-prizes]'), terms = split ? JSON.stringify([offer.terms, offer.endsAt, offer.claimDeadline]) : '';
    if (shownTerms !== terms) { $('[data-split-accept] input').checked = false; shownTerms = terms; }
    prizes.hidden = !split;
    if (split) prizes.textContent = referralPrizes(offer).join(' · ');
    $('[data-split-accept]').hidden = !split || preview || !me;
    renderChips(inviteChoices(state, invite, me, now, { includeSelf: preview }), preview ? me : '',
      preview ? '' : recordedInviter(state, me)?.referrer || '');
    skip.textContent = preview ? '✓ Close' : 'Close referral';
    // The link's owner sees exactly what newcomers see, without a join button that would only refuse them.
    if (preview) {
      canCloseAsk = true;
      skip.hidden = false;
      const listed = [...chipBox.children].some(chip => chip.dataset.wallet === me);
      confirm.textContent = '👀 Preview';
      confirm.disabled = true;
      status.textContent = !state ? '⏳' : chosen === me ? '🙂 That’s you · newcomers tap this to choose you'
        : listed ? '👀 Your link · newcomers see this' : '🤝 Join 🎁 Campaign first · then newcomers can pick you';
      return;
    }
    const target = chosen || lower(invite.referrer);
    const inv = referralInvite(state, { campaignId: invite.campaignId, referrer: target }, me, now);
    const closed = !inv.campaign || campaignPhase(inv.campaign, now) !== 'open';
    const problem = !state ? (loading ? '⏳' : '⚠️ Campaign service unavailable · try again soon')
      : !target && chipBox.children.length && !closed ? '' : inv.problem;
    canCloseAsk = split || canCloseInviter({ loading, state, closed, choices: chipBox.children.length, problem, walletAvailable: !!win.ethereum });
    skip.hidden = !canCloseAsk;
    confirm.textContent = me ? '👽 That’s them' : wallet?.address ? '⛓️ Switch to Base' : '👛 Connect on Base';
    confirm.disabled = busy || !state || closed || (!!me && (!chosen || !!problem || split && !$('[data-split-accept] input').checked));
    status.textContent = busy ? '✍️ Joining… Open your wallet if the signature prompt does not appear.' : lastError || problem;
  }

  function step(item, mark, icon, content, tip) {
    const li = doc.createElement('li');
    li.className = 'inviter-step';
    li.dataset.state = item.state;
    if (item.state === 'current') li.setAttribute('aria-current', 'step');
    const markNode = Object.assign(doc.createElement('span'), { className: 'inviter-mark', textContent: item.state === 'done' ? '✓' : mark });
    markNode.setAttribute('aria-hidden', 'true');
    const iconNode = typeof icon === 'string' ? Object.assign(doc.createElement('span'), { className: 'inviter-step-icon', textContent: icon }) : icon;
    iconNode.setAttribute('aria-hidden', 'true');
    const stateText = Object.assign(doc.createElement('span'), { className: 'sr-only',
      textContent: { done: ' · done', current: ' · next', waiting: ' · waiting', todo: '' }[item.state] });
    const body = doc.createElement('span');
    body.className = 'inviter-step-label';
    body.append(content, stateText);
    li.append(markNode, iconNode, body, infoTip(doc, tip, `About: ${typeof content === 'string' ? content : content.textContent}`));
    if (item.state === 'waiting') li.append(Object.assign(doc.createElement('span'), { className: 'inviter-wait', textContent: '⏳' }));
    return li;
  }

  function renderPath() {
    const state = campaigns.state(), me = campaigns.viewer(), c = campaign();
    const published = !!creatorIndex?.creators?.some(entry => lower(entry.record?.wallet) === me && entry.record.projects?.length);
    const journey = inviteePath(state, invite.campaignId, me, published);
    const key = JSON.stringify([me, journey.referrer, journey.steps, journey.claim?.status, c?.id, creatorLoaded, !!creatorIndex]);
    const first = !published && !journey.claim;
    $('[data-inviter-start]').hidden = !first;
    if (key === pathKey) return;
    pathKey = key;
    $('[data-inviter-steps]').open = !first;
    const inviter = journey.referrer ? label(journey.referrer) : Promise.resolve(null);
    title.replaceChildren('✓ 🤝 Joined via ', journey.referrer ? personNode(doc, inviter, journey.referrer) : '👽');
    const [publish, approve, mint, earn] = journey.steps;
    const publishButton = Object.assign(doc.createElement('button'), { type: 'button', className: 'inviter-step-btn',
      textContent: publish.state === 'done' ? 'Your creator' : 'Publish your creator' });
    publishButton.addEventListener('click', () => {
      finish(true);
      if (published) {
        const url = new URL('index.html', win.location.href);
        url.search = new URLSearchParams({ canopy: 'creators', view: '1', entity: `decent-creator:${me}`, details: '1' });
        win.location.assign(url);
      } else doc.querySelector('[data-creator-open]')?.click();
    });
    const until = c ? `⏳ Before ${day(c.endsAt)}` : '⏳ Inside the offer window';
    const focused = [...path.querySelectorAll('button')].indexOf(doc.activeElement);
    path.replaceChildren(
      step(publish, '①', '🌱', publishButton, ['✍️ Sign your Canopy creator + a project', '🆓 Free · 📌 public on IPFS']),
      step(approve, '②', '⚸', 'Steward approval', ['👀 A steward checks your signed project', '⚸ They approve it on the creator minter', '✦ Mint from your project panel']),
      step(mint, '③', '✦', 'Mint your Supporter series', ['✦ Your project → mint your own Supporter series on Base', '🧾 Submit the mint in 🎁 Campaign', until]),
      step(earn, '🎁', journey.referrer ? avatarNode(doc, inviter, true) : '👽', isSplitReferral(c) ? 'You and your inviter earn' : 'Your inviter earns',
        [...(isSplitReferral(c) ? referralPrizes(c) : [c ? `🎁 ${reward(c)} → 👽 your inviter` : '🎁 → 👽 your inviter']), `👀 Steward review → 💸 from 🤝 ${c?.fund || 'dcanopy-referral'}`]),
    );
    if (focused >= 0) path.querySelectorAll('button')[focused]?.focus();
    status.textContent = journey.claim?.status === 'rejected' ? '↩ Mint not accepted · ⓘ 🎁 Campaign'
      : creatorLoaded && !creatorIndex ? '⚠️ Creator status unavailable · check 🌱 My creator' : '';
  }

  function render() {
    const mode = inviterCardMode(campaigns.state(), invite, campaigns.viewer());
    // A wallet that already refers in this offer has nothing to answer here; step aside instead of nagging.
    if (mode === 'none' && !busy && view !== 'path') { finish(true); return; }
    preview = mode === 'preview';
    const next = mode === 'path' ? 'path' : 'ask';
    const switched = next !== view;
    view = next;
    askActions.hidden = view !== 'ask';
    $('[data-inviter-start]').hidden = true;
    $('[data-inviter-steps]').hidden = view !== 'path';
    path.hidden = pathActions.hidden = view !== 'path';
    if (view !== 'ask') chipBox.hidden = true;
    renderAbout();
    if (view === 'ask') {
      if (switched) { title.textContent = 'Who brought you here?'; pathKey = ''; }
      renderAsk();
    } else renderPath();
    if (switched && dialog.open) firstControl()?.focus();
  }
  function firstControl() {
    return view === 'ask' ? chipBox.querySelector('[tabindex="0"]') || confirm :
      $('[data-inviter-start]').hidden ? $('[data-inviter-steps] summary') : $('[name="project"]');
  }

  // Hand-offs to another dialog close at once; otherwise the card fades out like Busking's.
  function finish(now = false) {
    if (current !== handle) return;
    current = null;
    listeners.abort();
    const close = () => { dialog.close(); dialog.remove(); };
    if (now) close();
    else { dialog.classList.add('is-leaving'); win.setTimeout(close, 180); }
  }

  async function connect() {
    const wallet = win.decentCanopyWallet;
    if (!win.ethereum) { lastError = '🦊 No browser wallet found'; render(); return; }
    if (!wallet?.address) { doc.getElementById('wallet-connect-button')?.click(); return; }
    try { await win.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: '0x2105' }] }); }
    catch (error) { lastError = `⛓️ ${error.shortMessage || error.message || 'Switch to Base in your wallet'}`; render(); }
  }

  $('.inviter-info').addEventListener('click', event => {
    about.hidden = !about.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!about.hidden));
  });
  chipBox.addEventListener('keydown', event => {
    const chips = [...chipBox.children], index = chips.indexOf(doc.activeElement);
    const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (index < 0 || !delta) return;
    event.preventDefault();
    select(chips[(index + delta + chips.length) % chips.length].dataset.wallet, true);
  });
  skip.addEventListener('click', () => { if (!busy && canCloseAsk) finish(); });
  $('[data-split-accept] input').addEventListener('change', render);
  $('[data-inviter-done]').addEventListener('click', () => finish());
  $('[data-inviter-tour]').addEventListener('click', () => {
    if (!win.CanopyOnboarding?.openTour) { status.textContent = '🐇 Tour unavailable · try again later'; return; }
    finish(true);
    win.CanopyOnboarding.openTour();
  });
  $('[data-inviter-campaign]').addEventListener('click', () => { finish(true); campaigns.openDialog(invite.campaignId); });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (!busy && (view === 'path' || canCloseAsk)) finish();
  });
  $('form').addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || preview) return;
    if (view === 'path') {
      if ($('[data-inviter-start]').hidden) return;
      const input = $('[name="project"]'), name = input.value.trim();
      if (!name) { status.textContent = 'Give your project a name to start.'; input.focus(); return; }
      if (!win.CanopyProjectStart) { status.textContent = 'Project cards unavailable. Use Publish your creator under Your next steps.'; return; }
      const me = campaigns.viewer();
      finish(true);
      win.CanopyProjectStart.open({ name, wallet: me });
      return;
    }
    if (!campaigns.viewer()) { await connect(); return; }
    if (!chosen) return;
    if (isSplitReferral(campaign()) && !$('[data-split-accept] input').checked) { status.textContent = 'Review and accept this offer’s terms.'; return; }
    busy = true;
    lastError = '';
    render();
    try {
      await campaigns.withBusy(() => campaigns.join(invite.campaignId, chosen));
      dialog.classList.add('is-welcomed');
    } catch (error) {
      lastError = error.shortMessage || error.message || 'Could not join';
      console.warn('[Canopy inviter]', error);
    } finally {
      busy = false;
      render();
    }
  });
  win.addEventListener('decentcanopy:wallet-change', () => { lastError = ''; $('[data-split-accept] input').checked = false; render(); }, { signal: listeners.signal });
  win.addEventListener('decentcanopy:canopy-campaigns', () => { if (!busy) render(); }, { signal: listeners.signal });

  const handle = { dialog, close: finish, render };
  current = handle;
  loading = !campaigns.state();
  doc.body.append(dialog);
  render();
  dialog.showModal();
  firstControl()?.focus();
  void creators().then(index => { creatorIndex = index; creatorLoaded = true; pathKey = ''; if (current === handle) render(); });
  if (loading) {
    void campaigns.refresh().catch(error => console.warn('[Canopy inviter]', error))
      .finally(() => { loading = false; if (current === handle) render(); });
  }
  return handle;
}
