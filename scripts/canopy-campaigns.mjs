// Canopy pinner and Supporter referral campaigns: the participant dialog, the steward's campaign cards and claim settlement.
// Worker client, review and payout flow follow scripts/first-project-campaigns.mjs; cards and progress follow
// TheJollyLaMa/DecentBusking js/promotions.mjs at commit 0963fb7 (Apache-2.0; see scripts/vendor/busking/NOTICE).
import { campaignWallet } from './canopy-wallet.mjs';
import { infoTip } from './vendor/busking/pinner-tip.mjs';
import { firstProjectAuthorization, rewardChips, ROUTER_ABI } from './first-project-campaigns.mjs';
import { REWARD_ASSETS, campaignRewards, payClaim, readPaymentJournal, rewardJournal, rewardSupported, sendFirstProjectReward,
  reconcileFirstProjectReward, releaseFirstProjectReward } from './first-project-settlement.mjs';
import { CANOPY_CAMPAIGN_KINDS, CAMPAIGN_ASSETS, isCanopyCampaign, referralLink, parseReferralParams,
  claimPaymentReference, campaignMoney, isEnsName } from './canopy-campaign-rules.mjs';
import { openCanopyCampaignEditor } from './canopy-campaign-editor.mjs';
import { BASE_RPC, FUND_ASSET_ORDER, contributionUnits, readCanopyFunds, formatFundUnits } from './canopy-funds.mjs';
import { renderCampaignPayrollTrail } from './campaign-payroll.mjs';
import { assertSplitTerms, canRefer, exactEth, isSplitReferral, referralPrizes, splitReady } from './canopy-referral-plan.mjs';
import { openReferralManager } from './canopy-referral-manager.mjs';
import { mountReferralRelease } from './referral-release.mjs';
import { personHtml } from './wallet-display.mjs';
import { CANOPY_REFERRAL_SPLIT } from './vendor/busking/canopy-referral-split.mjs';
import { ENS_GIFT_DEFAULT_CAP_ETH, ENS_GIFT_ID, checkEnsGiftName, directGiftReady, ensAdminHtml, ensGiftCardHtml,
  ensGiftEthText, ensGiftFor, ensGiftKey, ensGiftNeedsAnswer, ensGiftReady, ensGiftRows, giftEnsName, myEnsGifts, newerEnsRelease,
  onBase, registerEnsGift } from './canopy-ens-gift.mjs';

export const INVITE_KEY = 'decentcanopy:canopy-referral';
export const PHASES = Object.freeze({ draft: '📝 Draft', upcoming: '🌅 Opens soon', open: '🟢 Open', paused: '⏸ Paused',
  claims: '⏳ Claims open', ended: '🏁 Ended', archived: '🗄 Archived' });
const HELD = ['approved', 'payment-pending', 'paid'];
const TX = /^0x[0-9a-f]{64}$/i;
const lower = value => String(value || '').toLowerCase();
const short = address => address ? `${address.slice(0, 6)}…${address.slice(-4)}` : '';

export function canopyCampaigns(state) {
  return (state?.campaigns || []).filter(isCanopyCampaign);
}
export function campaignPhase(campaign, now = Date.now()) {
  if (['draft', 'archived', 'paused'].includes(campaign.status)) return campaign.status;
  if (now > Date.parse(campaign.claimDeadline)) return 'ended';
  if (campaign.status === 'closed' || now >= Date.parse(campaign.endsAt)) return 'claims';
  return now < Date.parse(campaign.startsAt) ? 'upcoming' : 'open';
}
// Worker claims are accepted while published, paused or closed and before the claim deadline.
export const claimsOpen = (campaign, now = Date.now()) => ['published', 'paused', 'closed'].includes(campaign.status) &&
  now >= Date.parse(campaign.startsAt) && now <= Date.parse(campaign.claimDeadline);

// A referee joined through a link; a referrer shares one. A referee may also share their own link.
export function referralProgress(state, campaignId, wallet) {
  const me = lower(wallet);
  const members = (state?.members || []).filter(m => m.campaignId === campaignId);
  const claims = (state?.claims || []).filter(c => c.campaignId === campaignId);
  const member = me ? members.find(m => m.wallet === me) || null : null;
  const referred = me ? members.filter(m => m.referrer === me).map(m => ({ wallet: m.wallet, joinedAt: m.joinedAt,
    claim: claims.find(c => c.subjectWallet === m.wallet) || null })) : [];
  const ownClaim = member?.referrer ? claims.find(c => c.subjectWallet === me) || null : null;
  return { member, role: !member ? 'none' : member.referrer ? 'referee' : 'referrer', referrer: member?.referrer || '',
    ownClaim, referred, earned: claims.filter(c => c.wallet === me && HELD.includes(c.status)).length,
    eligibleReferee: !!member?.referrer && !ownClaim };
}

// The inviter recorded for this wallet, or for a wallet the worker links to it (a Busking wallet migration).
// The worker moves nothing across the link, but a join must still name that same inviter.
export function recordedInviter(state, wallet) {
  const me = lower(wallet), links = state?.profileLinks || {}, inviters = state?.inviters || [];
  const record = lower(links[me]?.recordWallet);
  const linked = record ? Object.keys(links).filter(w => lower(links[w]?.recordWallet) === record).map(lower) : [];
  return inviters.find(i => i.wallet === me) || inviters.find(i => linked.includes(i.wallet)) || null;
}

function previousReferral(state, wallet, campaignId) {
  const me = lower(wallet), link = state?.profileLinks?.[me];
  if (!me || link?.currentWallet !== me || !link.recordWallet || link.recordWallet === me) return null;
  const referrer = recordedInviter(state, me)?.referrer;
  if (!referrer || referrer === link.recordWallet) return null;
  const previous = (state.members || []).find(m => (!campaignId || m.campaignId === campaignId) &&
    m.wallet === link.recordWallet && m.referrer === referrer &&
    state.campaigns.some(c => c.id === m.campaignId && isSplitReferral(c)));
  if (!previous || state.claims?.some(c => c.campaignId === previous.campaignId &&
    (c.subjectWallet === previous.wallet || c.subjectWallet === me))) return null;
  return { campaignId: previous.campaignId, referrer };
}

// Recover the invitation, never the other wallet's acceptance or claim.
export function linkedReferralInvite(state, wallet, now = Date.now()) {
  const invite = previousReferral(state, wallet);
  return invite && !referralInvite(state, invite, wallet, now).problem ? invite : null;
}

// A session can contain a referrer's own preview. Only resume a usable invitation for a newcomer.
export function homepageInvite(state, wallet, saved, now = Date.now()) {
  const me = lower(wallet);
  if (!me || !state) return null;
  const linked = linkedReferralInvite(state, me, now);
  if (!linked && (!saved || referralInvite(state, saved, me, now).problem)) return null;
  const campaigns = state.campaigns.filter(c => c.application === 'decentcanopy');
  if (campaigns.some(c => c.curatedReferrers?.includes(me)) ||
    state.members?.some(m => m.wallet === me && campaigns.some(c => c.id === m.campaignId))) return null;
  return linked || saved;
}

function hasPublishedCreator(index, wallets) {
  return index?.creators?.some(c => wallets.includes(lower(c.record?.wallet))) ||
    index?.publications?.some(p => p.status === 'published' && wallets.includes(lower(p.wallet)));
}

// The link suggests an account to connect. It never makes that account a member or a signer.
export function referralWalletTarget(state, campaignId, wallet, index, now = Date.now()) {
  const old = lower(wallet), link = state?.profileLinks?.[old], target = link?.currentWallet;
  if (!old || link?.recordWallet !== old || !/^0x[0-9a-f]{40}$/.test(target) || target === old ||
      state.profileLinks[target]?.recordWallet !== old || state.profileLinks[target].currentWallet !== target ||
      hasPublishedCreator(index, [old, target])) return '';
  const invite = previousReferral(state, target, campaignId);
  if (!invite) return '';
  const { campaign, problem } = referralInvite(state, invite, target, now);
  if (!problem) return target;
  // A new tab can reconnect the old wallet even after the current wallet signed its own join.
  return campaign && campaignPhase(campaign, now) === 'open' && campaign.remainingAwards !== 0 &&
    referralProgress(state, campaignId, target).referrer === invite.referrer ? target : '';
}

// Mirrors the worker's join checks so a bad invite explains itself before anyone signs.
export function referralInvite(state, invite, wallet, now = Date.now()) {
  if (!invite?.campaignId) return null;
  const campaign = canopyCampaigns(state).find(c => c.id === invite.campaignId && c.template === 'supporter-referral') || null;
  const me = lower(wallet), referrer = lower(invite.referrer), members = state?.members || [];
  const recorded = recordedInviter(state, me);
  const phase = campaign && campaignPhase(campaign, now);
  const split = isSplitReferral(campaign), curated = split && campaign.curatedReferrers?.includes(referrer);
  const canopyRefs = new Set(split ? state.campaigns.filter(c => c.application === 'decentcanopy' && c.template === 'supporter-referral').map(c => c.id) : []);
  const counted = split && state.claims?.some(claim => claim.subjectWallet === me && claim.status !== 'rejected' && canopyRefs.has(claim.campaignId));
  const previouslyReferred = split && members.some(m => m.wallet === me && m.referrer && canopyRefs.has(m.campaignId));
  const problem = !campaign ? '🔎 This referral offer is not live'
    : phase !== 'open' ? `${PHASES[phase]} · joining is closed`
    : split && !splitReady(state.features) ? 'This service does not support the two-recipient Canopy offer'
    : !referrer ? (invite.referrerName ? `🔎 ${invite.referrerName} · no wallet found` : '🔗 This link has no inviter')
    : !me ? ''
    : referrer === me ? '🙃 This is your own link'
    : members.some(m => m.campaignId === campaign.id && m.wallet === me) ? '✓ Already joined'
    : !split && members.some(m => m.wallet === me) ? '🌳 Referral links are for wallets new to Canopy and Busking promotions'
    : counted ? 'This creator already has a Canopy referral claim'
    : previouslyReferred ? 'This creator already joined a Canopy referral through an inviter'
    : split && campaign.remainingAwards === 0 ? 'No referral slots are available in this offer'
    : split && !canRefer(campaign, referrer) ? 'This inviter is not on the offer’s referrer list'
    : !curated && !members.some(m => m.campaignId === campaign.id && m.wallet === referrer) ? '🤝 Your inviter has not joined this offer yet'
    : recorded && recorded.referrer !== referrer ? '🧭 A different inviter is already recorded for you'
    : '';
  return { campaignId: invite.campaignId, referrer, campaign, problem };
}

export function pinnerProgress(state, campaign, wallet, now = Date.now()) {
  const me = lower(wallet);
  const enrolled = !!me && (state?.members || []).some(m => m.campaignId === campaign.id && m.wallet === me);
  const signed = !!me && state?.viewerWallet === me;
  const stats = signed ? (state.participantStats || []).find(s => s.campaignId === campaign.id && s.template === 'pinner') || null : null;
  const claim = me ? (state?.claims || []).find(c => c.campaignId === campaign.id && c.wallet === me) || null : null;
  const need = Number(campaign.qualifyingDays) || 0;
  const done = Math.min(need, Number(stats?.completedDays) || 0);
  return { enrolled, signed, stats, claim, need, done, rank: stats?.rank || null, eligible: !!stats?.eligible,
    canClaim: !!stats?.eligible && !claim && claimsOpen(campaign, now) };
}

export function claimEvidence(claim) {
  const q = claim?.qualification || {};
  const lines = [];
  if (claim?.subjectWallet) lines.push({ icon: '🌱', text: `Referred ${short(claim.subjectWallet)}`, href: `https://basescan.org/address/${claim.subjectWallet}` });
  if (TX.test(q.mintTxHash || '')) lines.push({ icon: '✦', text: `Supporter${q.tokenId ? ` #${q.tokenId}` : ''} mint`, href: `https://basescan.org/tx/${q.mintTxHash}` });
  if (q.version === CANOPY_REFERRAL_SPLIT) {
    const cid = /^(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z2-7]{20,100})$/;
    if (cid.test(q.firstProfileCid || '')) lines.push({ icon: '🌱', text: 'First published creator profile', href: `https://gateway.pinata.cloud/ipfs/${q.firstProfileCid}` });
    if (q.firstProjectCid !== q.firstProfileCid && cid.test(q.firstProjectCid || '')) lines.push({ icon: '🌿', text: 'First published project', href: `https://gateway.pinata.cloud/ipfs/${q.firstProjectCid}` });
  }
  if (Array.isArray(q.days)) {
    lines.push({ icon: '📅', text: `${q.days.length} verified day${q.days.length === 1 ? '' : 's'}${q.completedAt ? ` · done ${String(q.completedAt).slice(0, 10)}` : ''}` });
  }
  if (claim?.evidence) lines.push({ icon: '🧾', text: String(claim.evidence) });
  return lines;
}

export function storedInvite(storage) {
  try { return parseReferralParams(new URLSearchParams(JSON.parse(storage.getItem(INVITE_KEY) || 'null') || {}).toString()); }
  catch { return null; }
}
export function rememberInvite(storage, search) {
  const invite = parseReferralParams(search);
  if (invite) try { storage.setItem(INVITE_KEY, JSON.stringify({ canopyReferral: invite.campaignId, ref: invite.referrer || invite.referrerName || '' })); } catch {}
  return invite;
}
export function landingInvite(linkedInvite, resolvedInvite, params) {
  if (!linkedInvite || params.has('creatorMint') || params.has('projectCanopy')) return null;
  return resolvedInvite;
}
// An ENS invite (`ref=name.eth`) is swapped for the wallet it resolves to; joins and the worker only see wallets.
export async function resolveInvite(storage, invite, resolveName) {
  if (!invite?.referrerName || invite.referrer) return invite;
  const wallet = lower(await Promise.resolve().then(() => resolveName(invite.referrerName)).catch(() => ''));
  if (!/^0x[0-9a-f]{40}$/.test(wallet)) return invite;
  try { storage.setItem(INVITE_KEY, JSON.stringify({ canopyReferral: invite.campaignId, ref: wallet })); } catch {}
  return { campaignId: invite.campaignId, referrer: wallet };
}

import { ensNameOf, ensWalletOf } from './primary-ens.mjs';
export { ensNameOf, ensWalletOf };

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const day = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const deadline = iso => new Date(iso).toLocaleString('en-US', { month:'short', day:'numeric', hour:'numeric', minute:'2-digit', timeZone:'America/New_York', timeZoneName:'short' });
const tipSlot = (lines, label) => `<span data-cc-tip="${esc(JSON.stringify([].concat(lines)))}" data-cc-tip-label="${esc(label)}"></span>`;
const chipList = campaign => isSplitReferral(campaign)
  ? `<ul class="fp-rewards cc-rewards" aria-label="Rewards by recipient">${referralPrizes(campaign).map(s => `<li class="fp-reward">${esc(s)}</li>`).join('')}</ul>`
  : `<ul class="fp-rewards cc-rewards" aria-label="Rewards per award">${rewardChips(campaign).map(chip =>
  `<li class="fp-reward" data-kind="${esc(chip.kind)}">${chip.href ? `<a href="${esc(chip.href)}" target="_blank" rel="noopener noreferrer">` : ''}<span aria-hidden="true">${esc(chip.icon)}</span> ${esc(chip.label)}${chip.href ? '</a>' : ''}</li>`).join('')}</ul>`;
const STATUS_ICONS = { submitted: '👀', 'needs-evidence': '↩', approved: '✓', 'payment-pending': '⏳', paid: '💸', rejected: '✕' };
const claimBadge = claim => `<span class="cc-badge" data-status="${esc(claim.status)}">${STATUS_ICONS[claim.status] || '🧾'} ${esc(claim.status)}</span>`;
const PINNER_STEPS = need => ['① 🌱 Publish your Canopy creator', '② 📡 Run IPFS Desktop · a steward approves your node in the Pinner Canopy · you join automatically',
  `③ 📅 ${need} full New York day${need === 1 ? '' : 's'} · 20+ checks a day · 90%+ passing`, '④ 🎁 First finishers · 👀 steward review → paid from 📌 dcanopy-pinners'];
const REFERRAL_STEPS = ['① ✍️ Join → 🔗 copy your link', '② 🌱 A new creator joins through it, publishes and gets ⚸ approval',
  '③ ✦ They mint their own Supporter series in Canopy', '④ 🧾 Either of you submits the mint · 👀 review → paid from 🤝 dcanopy-referral'];

export async function mountCanopyCampaigns({ admin, dialog, doc = document }) {
  const win = doc.defaultView;
  let state, config, settings, owner, busy = false, announcing = false;
  let creatorIndex = null, funds = null, fundsError = '', fundProvider = null, focusId = '', pendingMint = null, bannerFor = '';
  const externalBusy = new Set();
  const payroll = doc.getElementById('canopy-pinner-payroll');
  // Optional: the steward's direct .eth gift section and the recipient's ✨ For You dialog.
  const ensDirect = doc.getElementById('canopy-ens-gifts-admin'), forYou = doc.getElementById('canopy-for-you');
  const stewardRoots = [admin, payroll, ensDirect].filter(Boolean);
  const adminStatus = admin.querySelector('[data-cc-status]'), status = dialog.querySelector('[data-cc-status]');
  const payrollStatus = payroll.querySelector('[data-cc-payroll-status]'), forYouStatus = forYou?.querySelector('[data-for-you-status]');
  const statuses = [adminStatus, status, payrollStatus, ensDirect?.querySelector('[data-cc-ens-direct-status]'), forYouStatus].filter(Boolean);
  const notice = message => { for (const node of statuses) node.textContent = message; };
  const modals = [[dialog, status], [forYou, forYouStatus]].filter(([d]) => d);
  const json = async url => {
    const response = await win.fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Campaign source unavailable (HTTP ${response.status})`);
    return response.json();
  };
  const viewer = () => {
    const w = win.decentCanopyWallet;
    return w?.address && w.chainId === 8453 ? lower(w.address) : '';
  };
  const isAdmin = () => !!owner && viewer() === lower(owner);
  // .eth gifts register on Ethereum, so their steward controls stay usable while the admin wallet is there.
  const ensAdmin = () => { const w = win.decentCanopyWallet; return !!owner && [1, 8453].includes(w?.chainId) && lower(w?.address) === lower(owner); };
  const ensSigner = async () => {
    if (!ensAdmin()) throw new Error('Connect the Canopy admin wallet on Base or Ethereum');
    return { address: win.decentCanopyWallet.address };
  };
  win.canopyReferralForStudio = address => {
    if (!address || viewer() !== lower(address)) return '';
    const offers = canopyCampaigns(state).filter(c => c.template === 'supporter-referral' &&
      campaignPhase(c) === 'open' && referralProgress(state, c.id, address).role === 'referee');
    return offers.length === 1 ? offers[0].id : '';
  };
  const wallet = () => campaignWallet(win);
  async function request(body) {
    if (!config?.serviceUrl) throw new Error('Campaign service is not configured');
    const url = new URL(config.serviceUrl);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Campaign service must be configured with a credential-free HTTPS URL');
    const response = await win.fetch(`${url.href.replace(/\/$/, '')}/api/promotions`, body ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000),
    } : { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Campaign request failed (${response.status})`);
    if (lower(result.routerAddress) !== lower(settings.routerAddress)) throw new Error('Campaign service uses a different settlement router');
    return result;
  }
  // Public reads omit drafts, archives and personal progress; keep the last signed copies for the same wallet.
  function adopt(next) {
    const previous = state;
    if (previous?.viewerWallet && previous.viewerWallet === viewer()) {
      const ids = new Set(next.campaigns.map(c => c.id));
      next.campaigns = [...next.campaigns, ...previous.campaigns.filter(c => !ids.has(c.id) && ['draft', 'archived'].includes(c.status))];
      next.participantStats = previous.participantStats;
      next.viewerWallet = previous.viewerWallet;
    }
    state = next;
    render();
    return state;
  }
  async function refresh() {
    return adopt(await request());
  }
  // Confirmed Ethereum receipts for .eth gifts need no signature: the worker verifies each transaction on the chain.
  const proof = async input => adopt(await request({ application: 'decentcanopy', command: input }));
  async function command(input, expectedWallet) {
    const w = await wallet();
    if (expectedWallet && lower(w.address) !== expectedWallet) throw new Error('Your wallet changed. Review the offer again before joining.');
    if (!state) await refresh();
    const body = { address: w.address, origin: win.location.origin, issuedAt: new Date().toISOString(),
      application: 'decentcanopy', command: { revision: state.revision, ...input } };
    const showProgress = input.action === 'join' || input.action === 'claim';
    if (showProgress) {
      notice('✍️ Waiting for your wallet. If no prompt appeared, open your wallet extension or app.');
      if (dialog.open) status.scrollIntoView({ block:'nearest' });
    }
    body.signature = await w.signer.signMessage(firstProjectAuthorization(body));
    if (showProgress) notice('Signature received. Waiting for the campaign service…');
    await w.check();
    state = await request(body);
    await w.check();
    render();
    return state;
  }
  const fresh = async input => { await refresh(); return command(input); };
  // The signed join records the campaign terms version; callers show the terms before joining.
  async function join(campaignId, referrer = '') {
    const seen = canopyCampaigns(state).find(c => c.id === campaignId), acceptedBy = viewer();
    await refresh();
    const campaign = canopyCampaigns(state).find(c => c.id === campaignId);
    if (!campaign) throw new Error('Campaign not found; ↻ refresh');
    if (!acceptedBy || viewer() !== acceptedBy || !seen || seen.version !== campaign.version || seen.terms !== campaign.terms || isSplitReferral(campaign) &&
      (seen.endsAt !== campaign.endsAt || seen.claimDeadline !== campaign.claimDeadline)) throw new Error('The offer changed; review the terms before joining.');
    if (isSplitReferral(campaign)) {
      assertSplitTerms(campaign);
      if (!splitReady(state.features)) throw new Error('The split referral worker is unavailable.');
      if (!referrer && !canRefer(campaign, viewer())) throw new Error('Join through an allowed referrer’s link before publishing.');
    }
    if (referrer) {
      const invite = referralInvite(state, { campaignId, referrer }, viewer());
      if (invite.problem) throw new Error(invite.problem);
    }
    await command({ action: 'join', campaignId: campaign.id, acceptTerms: true, termsVersion: campaign.version,
      ...(referrer ? { referrer } : {}) }, acceptedBy);
    notice('✓ Joined.');
    if (referrer) try { win.sessionStorage.removeItem(INVITE_KEY); } catch {}
    return campaign;
  }
  const announce = detail => {
    announcing = true;
    try { win.dispatchEvent(new win.CustomEvent('decentcanopy:campaign-busy', { detail })); } finally { announcing = false; }
  };
  async function withBusy(fn) {
    if (busy || externalBusy.size) throw new Error('Wait for the current campaign, funding or payroll step to finish');
    busy = true;
    announce(true);
    for (const root of stewardRoots) { root.setAttribute('aria-busy', 'true'); root.inert = true; }
    for (const [modal, live] of modals) for (const child of modal.children) if (child !== live) child.inert = true;
    try { return await fn(); }
    finally {
      busy = false;
      for (const root of stewardRoots) { root.removeAttribute('aria-busy'); root.inert = false; }
      for (const [modal, live] of modals) for (const child of modal.children) if (child !== live) child.inert = false;
      announce(false);
    }
  }
  const guard = fn => withBusy(fn).catch(error => { notice(error.shortMessage || error.message); console.error('[Canopy campaigns]', error); });
  for (const name of ['decentcanopy:router-busy', 'decentcanopy:payroll-busy', 'decentcanopy:campaign-busy']) {
    win.addEventListener(name, event => {
      if (announcing) return;
      if (event.detail) externalBusy.add(name); else externalBusy.delete(name);
    });
  }
  const api = { refresh, command, withBusy, wallet, isAdmin, owner: () => owner, state: () => state };
  const requireAdmin = () => { if (!isAdmin()) throw new Error('Connect the Canopy admin wallet on Base'); };

  const picture = value => { try { return win.DecentCreatorImages?.imageUrl(value) || ''; } catch { return ''; } };
  const creatorFor = address => creatorIndex?.creators?.find(c => lower(c.record?.wallet) === lower(address)) || null;
  // A creator's name wins, then a resolved ENS name, then the Decent wallet display (first 6 · four breathing icons · last 4).
  // detail adds the ENS name or wallet beside a creator name and looks the ENS name up, for payout views where the address matters.
  const ensNames = new Map();
  const nameOf = address => creatorFor(address)?.record?.name || ensNames.get(lower(address)) || short(address);
  const markup = (address, detail) => {
    const wallet = lower(address), record = creatorFor(wallet)?.record;
    return personHtml({ wallet, name: record?.name, ens: ensNames.get(wallet), art: record?.avatar ? picture(record.avatar) : '', detail });
  };
  function askEns(wallet) {
    if (ensNames.has(wallet) || !/^0x[0-9a-f]{40}$/.test(wallet)) return;
    void ensNameOf(win, wallet).then(found => {
      const name = lower(found);
      if (!isEnsName(name)) return;
      ensNames.set(wallet, name);
      for (const node of doc.querySelectorAll(`[data-person="${wallet}"]`)) node.innerHTML = markup(wallet, node.hasAttribute('data-person-detail'));
    });
  }
  const person = (address, detail = false) => {
    const wallet = lower(address);
    if (detail) askEns(wallet);
    return `<span class="cc-person" data-person="${esc(wallet)}"${detail ? ' data-person-detail' : ''} title="${esc(wallet)}">${markup(wallet, detail)}</span>`;
  };
  // Referral links read `ref=name.eth` once the viewer's primary name is known; the wallet form works meanwhile.
  const linkNames = new Map();
  function linkName(wallet) {
    if (!linkNames.has(wallet)) {
      linkNames.set(wallet, '');
      void ensNameOf(win, wallet).then(found => {
        const name = lower(found);
        if (!isEnsName(name)) return;
        linkNames.set(wallet, name);
        for (const card of dialog.querySelectorAll('[data-template="supporter-referral"][data-cc-campaign]')) {
          const input = card.querySelector('[data-cc-link]');
          if (input && viewer() === wallet) try { input.value = referralLink(card.dataset.ccCampaign, wallet, win.location.href, name); } catch {}
        }
      });
    }
    return linkNames.get(wallet);
  }
  let creatorsRequest = null;
  function loadCreators() {
    creatorsRequest ||= json('data/decent-creators.json').then(index => { creatorIndex = index; render(); return index; })
      .catch(error => { console.warn('[Canopy campaigns creators]', error); creatorsRequest = null; return null; });
    return creatorsRequest;
  }
  async function loadFunds() {
    if (!win.ethers) return;
    try {
      fundProvider ||= new win.ethers.JsonRpcProvider(settings?.rpcUrl || BASE_RPC, 8453, { staticNetwork: true, batchMaxCount: 1 });
      funds = await readCanopyFunds({ ethers: win.ethers, provider: fundProvider });
      fundsError = '';
    } catch (error) { funds = null; fundsError = error.shortMessage || error.message; }
    for (const root of [admin, dialog]) root.querySelector('[data-cc-funds]').innerHTML = fundChips(['dcanopy-pinners', 'dcanopy-referral']);
  }
  const fundChips = slugs => {
    if (!funds) return `<p class="fp-muted">${fundsError ? `⚠️ ${esc(fundsError)}` : '⏳ Reading Base funds…'}</p>`;
    return funds.filter(f => slugs.includes(f.slug)).map(f => {
      const amounts = FUND_ASSET_ORDER.filter(id => /^\d+$/.test(f.balances?.[id] || '') && BigInt(f.balances[id]) > 0n)
        .map(id => `${REWARD_ASSETS[id].icon} ${formatFundUnits(f.balances[id], id)}`);
      return `<div class="cc-fund"><span class="cc-fund-icon" aria-hidden="true">${esc(f.icon)}</span>
        <span class="cc-fund-text"><strong>${esc(f.slug)}</strong><small>${esc(f.error ? '⚠️ unreadable' : !f.exists ? 'not created' : amounts.join(' · ') || 'empty')}</small></span>
        <button type="button" class="fp-icon-btn" data-fund-us-open data-fund-slug="${esc(f.slug)}" aria-label="Fund ${esc(f.slug)}">⚸</button></div>`;
    }).join('');
  };
  function hydrateTips(root) {
    root.querySelectorAll('[data-cc-tip]').forEach(slot => {
      try { slot.replaceWith(infoTip(doc, JSON.parse(slot.dataset.ccTip), slot.dataset.ccTipLabel)); } catch { slot.remove(); }
    });
  }
  function setBanner(record, address) {
    const banner = dialog.querySelector('[data-cc-banner]');
    const project = record?.projects?.find(p => p.image) || record?.projects?.[0] || null;
    const id = record ? `${address}:${project?.key || ''}` : '';
    if (bannerFor === id) return;
    bannerFor = id;
    const art = project?.image ? picture(project.image) : '';
    banner.style.setProperty('--fp-banner', art ? `url("${art}")` : 'none');
    const ens = project && win.DecentENS?.nameFor(address, project);
    if (!ens) return;
    win.DecentENS.artworkProfile(ens).then(profile => {
      if (bannerFor !== id) return;
      if (profile.header) banner.style.setProperty('--fp-banner', `url("${profile.header}")`);
      const avatar = dialog.querySelector('[data-cc-avatar]');
      if (profile.avatar && !avatar.querySelector('img')) avatar.innerHTML = `<img src="${esc(profile.avatar)}" alt="" referrerpolicy="no-referrer">`;
    }).catch(error => console.warn('[Canopy campaigns ENS]', error));
  }
  const step = (state, icon, label, mark, body = '', tip = '') => `<li class="fp-step" data-state="${state}"${state === 'current' ? ' aria-current="step"' : ''}>
    ${icon.startsWith('<') ? icon : `<span class="fp-step-icon" aria-hidden="true">${icon}</span>`}<span class="fp-step-label">${label}</span>
    <span class="fp-state">${mark}</span>${tip}${body ? `<div class="fp-step-body">${body}</div>` : ''}</li>`;
  const ensBlock = (c, me) => {
    const award = ensGiftReady(state?.features) ? ensGiftFor(c, me) : null;
    return award ? ensGiftCardHtml(c, award, { esc }) : '';
  };
  const stateOf = (done, current) => done ? 'done' : current ? 'current' : 'todo';
  const marks = { done: '✓', current: '➜', waiting: '⏳', todo: '' };
  const header = (c, phase, tipLines) => `<header class="cc-card-head">
    ${c.template === 'pinner' ? '<img class="cc-kind" src="assets/ipfs-logo.png" alt="" width="28" height="28">' : '<span class="cc-kind" aria-hidden="true">🤝</span>'}
    <strong>${esc(c.title)}</strong><span class="cc-phase" data-phase="${phase}">${PHASES[phase]}</span>
    ${tipSlot(c.terms ? [...[].concat(tipLines), `📜 ${c.terms}`] : tipLines, `How ${c.title} works and its terms`)}</header>`;

  function pinnerCard(c, me, now) {
    const phase = campaignPhase(c, now), p = pinnerProgress(state, c, me, now);
    const left = Number.isInteger(c.remainingAwards) ? c.remainingAwards : c.maxAwards;
    const published = !!creatorFor(me);
    let body = '';
    if (me) {
      const days = Array.from({ length: p.need }, (_, i) => `<i data-on="${i < p.done}"></i>`).join('');
      const progress = p.stats?.error ? `⚠️ ${esc(p.stats.error)}` : p.signed
        ? `<span class="cc-days" role="img" aria-label="${p.done} of ${p.need} verified days">${days}</span>${p.rank ? ` 🏅 #${p.rank}` : ''}`
        : '<button type="button" class="toolbar-btn" data-cc-view>🔎 ✍️ Check my days</button>';
      const claimed = p.claim ? `${claimBadge(p.claim)}${TX.test(p.claim.txHash || '') ? ` <a href="https://basescan.org/tx/${esc(p.claim.txHash)}" target="_blank" rel="noopener noreferrer">↗</a>` : ''}`
        : p.canClaim ? `<button type="button" class="toolbar-btn" data-cc-claim-pinner="${esc(c.id)}">🎁 ✍️ Claim</button>` : '';
      body = `<ol class="fp-steps cc-steps">
        ${step(stateOf(published, !published), '🌱', 'Published creator', marks[stateOf(published, !published)], '<button type="button" class="toolbar-btn" data-creator-open>🌱 My creator</button>')}
        ${step(stateOf(p.enrolled, published && !p.enrolled), '📡', 'Approved IPFS node', p.enrolled ? '✓ enrolled' : published ? '➜' : '', '<button type="button" class="toolbar-btn" data-canopy-pinners-open>📡 Pinner Canopy</button>')}
        ${step(stateOf(p.need > 0 && p.done >= p.need, p.enrolled && p.done < p.need), '📅', 'Verified days', `${p.signed ? `${p.done}/${p.need}` : `?/${p.need}`}`, progress)}
        ${step(stateOf(!!p.claim, p.canClaim), '🎁', 'Reward', p.claim ? '' : p.eligible ? '➜' : '', claimed || '<span class="fp-muted">⏳ after your days</span>')}
      </ol>${p.claim ? `<p class="cc-claim-line">${claimBadge(p.claim)} ${esc(campaignMoney(p.claim.amountUnits, c.asset))}</p>` : ''}${ensBlock(c, me)}`;
    } else body = '<p class="fp-muted">👛 Connect on Base to see your node and days</p>';
    return `<article class="cc-card" data-cc-campaign="${esc(c.id)}" data-template="pinner">${header(c, phase, PINNER_STEPS(c.qualifyingDays))}
      ${chipList(c)}<p class="cc-meta">📅 ${esc(c.qualifyingDays)} day${Number(c.qualifyingDays) === 1 ? '' : 's'} · 🎯 ${esc(left)}/${esc(c.maxAwards)} left · ⏳ ${esc(day(c.endsAt))}</p>${body}</article>`;
  }

  function referralCard(c, me, now) {
    const phase = campaignPhase(c, now), r = referralProgress(state, c.id, me);
    const target = referralWalletTarget(state, c.id, me, creatorIndex, now);
    const invite = storedInvite(win.sessionStorage);
    const inv = invite?.campaignId === c.id ? referralInvite(state, invite, me, now) : null;
    const left = Number.isInteger(c.remainingAwards) ? c.remainingAwards : c.maxAwards;
    let body = '';
    if (!me) body = `<p class="fp-muted">👛 Connect on Base to join${inv ? ` · invited by ${person(inv.referrer)}` : ''}</p>`;
    else if (target) body = `<p class="fp-muted">👛 Connect your current wallet ${person(target, true)} on Base to continue this referral.</p>`;
    else if (r.role === 'none') {
      const invited = inv && !inv.problem;
      body = `${inv ? `<p class="cc-invite">${invited ? `🌱 Invited by ${person(inv.referrer)}` : esc(inv.problem)}</p>` : ''}
        ${phase === 'open' && !inv?.problem && (invited || canRefer(c, me)) ? `<div class="cc-row"><button type="button" class="toolbar-btn" data-cc-join="${esc(c.id)}"${invited ? ` data-cc-ref="${esc(inv.referrer)}"` : ''}>
          ${invited ? '✍️ Join via invite' : '✍️ Join · get my link'}</button></div>` : ''}`;
    } else {
      let link = '';
      if (canRefer(c, me)) try { link = referralLink(c.id, me, win.location.href, linkName(me)); } catch {}
      const record = creatorFor(me)?.record;
      const published = !!record?.projects?.length;
      const mint = pendingMint?.campaignId === c.id ? pendingMint.mintTxHash : '';
      const offeredProjects = isSplitReferral(c) ? record?.projects?.slice(0,1) : record?.projects;
      const projects = (offeredProjects || []).map(p => {
        const art = p.image ? picture(p.image) : '';
        return `<button type="button" class="fp-project" data-creator-studio data-creator-wallet="${esc(me)}" data-project-key="${esc(p.key)}" data-campaign="${esc(c.id)}" aria-haspopup="dialog">${art ? `<img src="${esc(art)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span aria-hidden="true">🌱</span>'}<span>${esc(p.name)}<small>✦ Mint a Supporter series</small></span></button>`;
      }).join('');
      const referee = r.role === 'referee' ? `<ol class="fp-steps cc-steps">
        ${step('done', '🤝', 'Joined through your referrer', '✓')}
        ${step(stateOf(published, !published), '<img class="fp-step-icon" src="assets/ipfs-logo.png" alt="" width="24" height="24">', 'Publish creator &amp; project', published ? '✓' : '➜', `${published && isSplitReferral(c) ? '<span>Edit your existing first project; do not replace or reorder it. Profile art is optional.</span>' : ''}<button type="button" class="toolbar-btn" data-creator-open>🌱 My creator</button>`)}
        ${step(r.ownClaim ? 'done' : published ? 'waiting' : 'todo', '⚸', 'Steward approval', r.ownClaim ? '✓' : published ? '⏳' : '', '', tipSlot(['👀 A steward checks your signed project', '⚸ They approve it on the creator minter', '✦ Mint from your project panel'], 'About approval'))}
        ${step(r.ownClaim ? 'done' : published ? 'current' : 'todo', '✦', 'Mint &amp; submit', r.ownClaim ? '' : published ? '➜' : '',
          r.ownClaim ? '' : `<div class="fp-projects">${projects}</div><div class="cc-row"><label class="fp-compact">🧾<span class="sr-only">Supporter mint transaction</span><input data-cc-mint maxlength="66" placeholder="mint tx 0x…" value="${esc(mint)}"></label>
          <button type="button" class="toolbar-btn" data-cc-claim-referral="${esc(c.id)}">✍️ Submit</button></div>`, tipSlot(['Wait for steward approval, then mint on Base before the cutoff.', 'After two confirmations, either of you submits the mint transaction. A steward reviews the claim and settles each reward.'], 'Mint and claim checklist'))}
      </ol>${r.ownClaim ? `<p class="cc-claim-line">🌱 ${isSplitReferral(c) ? 'Referrer award' : 'Your mint'} ${claimBadge(r.ownClaim)}</p>${isSplitReferral(c) ? rewardReceipts(r.ownClaim) : ''}` : ''}` : '';
      const referred = r.referred.map(item => `<li class="cc-referred">${person(item.wallet)}<small>🗓️ ${esc(day(item.joinedAt))}</small>
        ${item.claim ? claimBadge(item.claim) : claimsOpen(c, now) ? `<label class="fp-compact">🧾<span class="sr-only">Their Supporter mint transaction</span><input data-cc-mint maxlength="66" placeholder="their mint tx 0x…"></label>
          <button type="button" class="fp-icon-btn" data-cc-claim-referral="${esc(c.id)}" data-cc-subject="${esc(item.wallet)}" aria-label="Submit their mint">🧾</button>` : '<span class="fp-muted">⏳</span>'}</li>`).join('');
      body = `${referee}${link ? `<div class="cc-row cc-link"><label class="fp-compact">🔗<span class="sr-only">My referral link</span><input readonly value="${esc(link)}" data-cc-link></label>
        <button type="button" class="fp-icon-btn" data-cc-copy aria-label="Copy my referral link">📋</button></div>` : ''}
        <p class="cc-meta">🤝 ${r.referred.length} referred · 🎁 ${r.earned} earned</p>${referred ? `<ul class="cc-referred-list">${referred}</ul>` : ''}${ensBlock(c, me)}`;
    }
    return `<article class="cc-card" data-cc-campaign="${esc(c.id)}" data-template="supporter-referral">${header(c, phase, REFERRAL_STEPS)}
      ${chipList(c)}<p class="cc-meta">🎯 ${esc(left)}/${esc(c.maxAwards)} left · Mint before ${esc(deadline(c.endsAt))} · Claim by ${esc(deadline(c.claimDeadline))}</p>${body}</article>`;
  }

  function rewardReceipts(claim) {
    const mine = viewer();
    return campaignRewards(state, claim.id).filter(item => !mine || item.wallet === mine.toLowerCase()).map(item => {
      const label = item.kind === 'supporter' ? 'Your #79 gift' : 'Your ETH';
      return `<p class="cc-meta">${label}: ${esc(item.status)}${TX.test(item.txHash || '') ? ` · <a href="https://basescan.org/tx/${esc(item.txHash)}" target="_blank" rel="noopener noreferrer">Base receipt ↗</a>` : ''}</p>`;
    }).join('');
  }

  function renderDialog() {
    const w = win.decentCanopyWallet, me = viewer(), record = me ? creatorFor(me)?.record : null;
    const avatarUrl = record?.avatar ? picture(record.avatar) : '';
    const avatar = dialog.querySelector('[data-cc-avatar]');
    if (!avatar.querySelector('img') || !avatarUrl || !avatar.querySelector(`img[src="${CSS.escape(avatarUrl)}"]`)) {
      avatar.innerHTML = avatarUrl ? `<img src="${esc(avatarUrl)}" alt="" referrerpolicy="no-referrer">` : '🌱';
    }
    dialog.querySelector('[data-cc-who]').textContent = me ? `${record ? record.name : '🌱 New creator'} · ${short(me)}`
      : w?.address ? '⛓️ Switch your wallet to Base' : '👛 Connect a Base wallet to begin';
    setBanner(record, me);
    dialog.querySelector('[data-cc-funds]').innerHTML = fundChips(['dcanopy-pinners', 'dcanopy-referral']);
    const now = Date.now();
    const list = canopyCampaigns(state).filter(c => {
      const phase = campaignPhase(c, now);
      return ['upcoming', 'open', 'paused', 'claims'].includes(phase) ||
        phase === 'ended' && me && (state.members || []).some(m => m.campaignId === c.id && m.wallet === me);
    }).sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt));
    const cards = dialog.querySelector('[data-cc-cards]');
    cards.innerHTML = list.map(c => c.template === 'pinner' ? pinnerCard(c, me, now) : referralCard(c, me, now)).join('') ||
      `<p class="cc-empty">${state ? '🌱 No live campaigns yet · ⚸ fund the next one' : '⏳ Loading campaigns…'}</p>`;
    hydrateTips(dialog);
    if (focusId) {
      const card = dialog.querySelector(`[data-cc-campaign="${CSS.escape(focusId)}"]`);
      if (card) { card.classList.add('is-focus'); card.scrollIntoView({ block: 'nearest' }); }
    }
  }

  function rewardRows(claim, isOwner) {
    let items;
    try { items = campaignRewards(state, claim.id); }
    catch (error) { return `<p class="cc-warn">⚠️ ${esc(error.message)}</p>`; }
    return items.map((item, index) => {
      const split = isSplitReferral(state.campaigns.find(c => c.id === claim.campaignId));
      const role = split ? item.wallet === claim.wallet.toLowerCase() ? 'Referrer' : 'New creator' : '';
      const what = item.kind === 'bonus'
        ? split ? exactEth(item.amountUnits) : `${REWARD_ASSETS[item.asset].icon} ${campaignMoney(item.amountUnits, item.asset)}` : `✦ Supporter #${item.token.tokenId}`;
      const label = `${role ? `${role} ${nameOf(item.wallet)} · ` : ''}${what}`;
      let saved, journalError = '';
      try { saved = rewardJournal(win.localStorage, item); } catch (error) { journalError = error.message; }
      const ready = ['approved', 'owed'].includes(item.status), complete = ['paid', 'delivered'].includes(item.status);
      const pending = ['payment-pending', 'transfer-pending'].includes(item.status);
      const hash = saved?.hash || item.txHash, supported = rewardSupported(state?.features, item);
      const panelId = `cc-reward-${encodeURIComponent(claim.id)}-${index}`, open = pending || !!saved || !!journalError;
      return `<section class="fp-settlement-row cc-reward-row" data-reward-index="${index}" aria-label="${esc(label)}">
        <div class="fp-settlement-heading"><strong>${role ? `${esc(role)} ${person(item.wallet, true)} · ` : ''}${esc(what)}</strong><span>${esc(item.status)}</span>
          ${TX.test(hash || '') ? `<a href="https://basescan.org/tx/${esc(hash)}" target="_blank" rel="noopener noreferrer">↗</a>` : ''}
          ${!complete && item.status !== 'not-earned' ? `<button type="button" data-reward-action="send" ${!isOwner || !ready || saved || journalError || !supported ? 'disabled' : ''}>
            ${item.kind === 'bonus' ? '💸 Pay bonus' : '✦ Send gift'}</button>
            <button type="button" class="fp-icon-btn" data-cc-info aria-controls="${panelId}" aria-expanded="${open}" aria-label="Receipt and recovery for ${esc(label)}">ⓘ</button>` : ''}</div>
        ${journalError ? `<p role="status">${esc(journalError)}</p>` : ''}${!supported ? '<p class="cc-warn">🔒 Worker does not support this reward yet</p>' : ''}
        ${!complete && item.status !== 'not-earned' ? `<div id="${panelId}" class="fp-info cc-recovery" ${open ? '' : 'hidden'}>
          <label class="fp-compact">🧾<span class="sr-only">Base transaction hash</span><input data-reward-hash value="${esc(hash || '')}" maxlength="66" placeholder="tx 0x…"></label>
          <button type="button" data-reward-action="reconcile" ${!isOwner ? 'disabled' : ''}>🔎 Check receipt</button>
          ${pending && !hash && !journalError ? `<label class="fp-check"><input type="checkbox" data-reward-no-broadcast> Wallet history shows no broadcast</label>
            <label class="fp-compact">📝<span class="sr-only">Wallet-history review</span><input data-reward-reason maxlength="2000" placeholder="what you checked"></label>
            <button type="button" data-reward-action="release" ${!isOwner ? 'disabled' : ''}>↺ Release unsent</button>` : ''}</div>` : ''}
      </section>`;
    }).join('');
  }
  const payKey = claim => `decentcanopy:campaign-payment:${claim.id}`;
  function renderAdmin() {
    const isOwner = isAdmin(), now = Date.now();
    for (const root of stewardRoots) root.querySelectorAll('[data-cc-admin-only]').forEach(el => { el.disabled = !isOwner; });
    admin.querySelector('[data-cc-funds]').innerHTML = fundChips(['dcanopy-pinners', 'dcanopy-referral']);
    const order = ['draft', 'published', 'paused', 'closed', 'archived'];
    const offers = canopyCampaigns(state).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || Date.parse(b.startsAt) - Date.parse(a.startsAt));
    const next = { draft: [['archived', '🗄 Archive']], published: [['paused', '⏸ Pause'], ['closed', '⏹ Close']],
      paused: [['published', '▶ Resume'], ['closed', '⏹ Close']], closed: [['archived', '🗄 Archive']], archived: [] };
    admin.querySelector('[data-cc-offers]').innerHTML = offers.map(c => {
      const phase = campaignPhase(c, now), kind = CANOPY_CAMPAIGN_KINDS[c.template];
      const used = Number.isInteger(c.remainingAwards) ? c.maxAwards - c.remainingAwards : 0;
      return `<article class="cc-card" data-cc-campaign="${esc(c.id)}" data-template="${esc(c.template)}">
        <header class="cc-card-head"><span class="cc-kind" aria-hidden="true">${kind.icon}</span><strong>${esc(c.title)}</strong>
          <span class="cc-phase" data-phase="${phase}">${PHASES[phase]}</span></header>
        ${chipList(c)}<p class="cc-meta">🗓️ ${esc(day(c.startsAt))} → ${esc(day(c.endsAt))} · 🧾 ${esc(day(c.claimDeadline))} · 🎯 ${used}/${esc(c.maxAwards)} · 🏦 ${esc(c.fund)}${c.awaitingReview ? ` · 👀 ${esc(c.awaitingReview)}` : ''}</p>
        <div class="cc-row">${c.status === 'draft' ? `<button type="button" class="toolbar-btn" data-cc-edit="${esc(c.id)}" ${isOwner ? '' : 'disabled'}>✏️ Edit · ▶ Activate</button>` : ''}
          ${c.template === 'supporter-referral' && c.status !== 'draft' ? `<button type="button" class="toolbar-btn" data-cc-manage="${esc(c.id)}" ${isOwner ? '' : 'disabled'}>⚙ Manage</button>` : ''}
          ${(next[c.status] || []).map(([to, label]) => `<button type="button" class="toolbar-btn" data-cc-state="${to}" data-cc-id="${esc(c.id)}" ${isOwner ? '' : 'disabled'}>${label}</button>`).join('')}</div>
      </article>`;
    }).join('') || `<p class="fp-muted">${state ? '🌱 No pinner or referral campaigns yet' : '⏳ Loading…'}</p>`;
    const ids = new Set(offers.map(c => c.id));
    const claims = (state?.claims || []).filter(c => c.application === 'decentcanopy' && ids.has(c.campaignId))
      .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
    payroll.querySelector('[data-cc-claims]').innerHTML = claims.map(claim => {
      const campaign = offers.find(c => c.id === claim.campaignId), kind = CANOPY_CAMPAIGN_KINDS[campaign.template];
      const reviewable = ['submitted', 'needs-evidence'].includes(claim.status);
      let journal, journalError = '';
      try { journal = readPaymentJournal(win.localStorage, payKey(claim)); } catch (error) { journalError = error.message; }
      const journaled = !!journal || !!journalError, knownHash = claim.txHash || journal?.hash;
      const panelId = `cc-pay-${encodeURIComponent(claim.id)}`, open = claim.status === 'payment-pending' || journaled;
      return `<article class="cc-claim" data-claim="${esc(claim.id)}">
        <header class="cc-card-head"><span class="cc-kind" aria-hidden="true">${kind.icon}</span>${isSplitReferral(campaign) ? 'Referrer · ' : ''}${person(claim.wallet, true)}${claimBadge(claim)}
          <span class="cc-amount">${esc(isSplitReferral(campaign) ? exactEth(claim.amountUnits) : campaignMoney(claim.amountUnits, campaign.asset))}</span></header>
        <p class="cc-meta">${esc(campaign.title)} · 🏦 ${esc(campaign.fund)}</p>
        <ul class="cc-evidence">${claimEvidence(claim).map(line => `<li><span aria-hidden="true">${line.icon}</span> ${line.href
          ? `<a href="${esc(line.href)}" target="_blank" rel="noopener noreferrer">${esc(line.text)} ↗</a>` : esc(line.text)}</li>`).join('')}</ul>
        ${reviewable ? `<div class="cc-row"><label class="fp-compact">📝<span class="sr-only">Review reason</span><input data-review-reason maxlength="2000" placeholder="review note"></label>
          <label class="fp-check"><input type="checkbox" data-human-review> 👀 I checked this ${campaign.template === 'pinner' ? 'pinner and their verified days' : 'referred creator and their mint'}</label>
          <button type="button" data-claim-action="approved" ${isOwner ? '' : 'disabled'}>✓ Approve</button>
          <button type="button" data-claim-action="needs-evidence" ${isOwner ? '' : 'disabled'}>↩ More evidence</button>
          <button type="button" data-claim-action="rejected" ${isOwner ? '' : 'disabled'}>✕ Reject</button></div>` : ''}
        ${claim.status === 'approved' || claim.status === 'payment-pending' ? `<div class="cc-row">
          ${claim.status === 'approved' ? `<button type="button" class="toolbar-btn" data-claim-action="pay" ${isOwner && !journaled ? '' : 'disabled'}>💸 ${isSplitReferral(campaign) ? `Pay referrer ${esc(exactEth(claim.amountUnits))}` : `Pay ${esc(campaignMoney(claim.amountUnits, campaign.asset))}`}</button>` : ''}
          <button type="button" class="fp-icon-btn" data-cc-info aria-controls="${panelId}" aria-expanded="${open}" aria-label="Payment receipt and recovery">ⓘ</button></div>
          <div id="${panelId}" class="fp-info cc-recovery" ${open ? '' : 'hidden'}>
            ${journalError ? `<p class="cc-warn">${esc(journalError)}</p>` : ''}
            <label class="fp-compact">🧾<span class="sr-only">Wallet transaction hash</span><input data-payment-hash value="${esc(knownHash || '')}" maxlength="66" placeholder="tx 0x…"></label>
            <button type="button" data-claim-action="reconcile" ${isOwner ? '' : 'disabled'}>🔎 Check receipt</button>
            ${claim.status === 'payment-pending' && !knownHash && !journalError ? `<label class="fp-check"><input type="checkbox" data-no-broadcast> Wallet history shows no broadcast</label>
              <label class="fp-compact">📝<span class="sr-only">Wallet-history review</span><input data-release-reason maxlength="2000" placeholder="what you checked"></label>
              <button type="button" data-claim-action="release" ${isOwner ? '' : 'disabled'}>↺ Release unsent</button>` : ''}</div>` : ''}
        ${TX.test(claim.txHash || '') && claim.status === 'paid' ? `<p class="cc-meta"><a href="https://basescan.org/tx/${esc(claim.txHash)}" target="_blank" rel="noopener noreferrer">💸 Paid ↗</a></p>` : ''}
        ${rewardRows(claim, isOwner)}
      </article>`;
    }).join('') || '<p class="fp-muted">🌱 No Canopy pinner or referral claims yet.</p>';
    const ensRoot = payroll.querySelector('[data-cc-ens-gifts]'), ensOwner = ensAdmin();
    if (ensRoot) ensRoot.innerHTML = ensGiftReady(state?.features) ? ensAdminHtml(ensGiftRows(offers), { esc, person, isOwner: ensOwner }) : '';
    const directRoot = ensDirect?.querySelector('[data-cc-ens-direct]');
    if (directRoot) {
      const ready = directGiftReady(state?.features);
      ensDirect.querySelector('[data-cc-ens-direct-form] [type="submit"]').disabled = !ensOwner || !ready;
      directRoot.innerHTML = !state ? '' : !ready ? '<p class="fp-muted">⏳ The campaign service has not switched on direct .eth gifts yet.</p>'
        : ensAdminHtml(ensGiftRows([], state.ensGifts), { esc, person, isOwner: ensOwner, heading: false }) || '<p class="fp-muted">🌱 No direct gifts yet.</p>';
    }
    for (const el of doc.querySelectorAll('[data-ens-gated]')) {
      el.setAttribute('aria-disabled', String(!ensOwner));
      el.title = ensOwner ? el.dataset.ensGated : 'Admin wallet on Base or Ethereum required';
    }
  }
  // ✨ For You: the connected wallet's .eth gifts. New or changed gifts glow on the right ankh until the dialog is opened.
  const seenKey = me => `decentcanopy:for-you-seen:${me}`;
  const readSeen = me => { try { return new Set(JSON.parse(win.localStorage.getItem(seenKey(me)) || '[]')); } catch { return new Set(); } };
  let sparkled = '';
  // Other Canopy modules add cards through window.DecentForYouItems (source → [{wallet, key, html, ping}]).
  const extraItems = me => me ? [...(win.DecentForYouItems?.values() || [])].flat().filter(item => item?.wallet === me && item.key && item.html) : [];
  function renderForYou() {
    if (!forYou) return;
    const me = viewer(), gifts = myEnsGifts(state, canopyCampaigns(state), me), extras = extraItems(me);
    const keys = [...gifts.map(ensGiftKey), ...extras.map(item => item.key)];
    let seen = readSeen(me);
    forYou.querySelector('[data-for-you-who]').innerHTML = me ? person(me) : '👛 Connect a Base wallet to see your gifts';
    if (forYou.open) {
      forYou.querySelector('[data-for-you-cards]').innerHTML = !me ? '' : keys.length
        ? extras.map(item => item.html).join('') + gifts.map(g => ensGiftCardHtml(g.campaign, g.award, { esc, infoScope: 'for-you' })).join('')
        : '<p class="for-you-empty">🌙 All caught up</p>';
      hydrateTips(forYou);
      if (me && keys.some(key => !seen.has(key))) {
        seen = new Set([...seen, ...keys]);
        try { win.localStorage.setItem(seenKey(me), JSON.stringify([...seen].slice(-200))); } catch {}
      }
    }
    const unseenGifts = gifts.filter(g => !seen.has(ensGiftKey(g))), unseenExtras = extras.filter(item => !seen.has(item.key));
    const count = new Set([...unseenGifts, ...gifts.filter(ensGiftNeedsAnswer)]).size + unseenExtras.length;
    for (const badge of doc.querySelectorAll('[data-for-you-count]')) { badge.textContent = count ? String(count) : ''; badge.hidden = !count; }
    const ankh = doc.querySelector('.ankh-right'), unseen = [...unseenGifts.map(ensGiftKey), ...unseenExtras.map(item => item.key)];
    ankh?.toggleAttribute('data-for-you-new', unseen.length > 0);
    const pingText = unseenGifts.length || !unseenExtras[0]?.ping ? '🎁 A gift is waiting for you ✨' : unseenExtras[0].ping;
    for (const ping of doc.querySelectorAll('[data-for-you-ping]')) { ping.hidden = !unseen.length; if (unseen.length) ping.textContent = pingText; }
    const signature = unseen.join(',');
    if (signature && signature !== sparkled && ankh) { sparkled = signature; sparkle(ankh); }
  }
  win.addEventListener('decentcanopy:for-you-items', () => renderForYou());
  // Adapted from TheJollyLaMa/DecentBusking js/profile-inbox.mjs sparkle() (Apache-2.0).
  function sparkle(target) {
    const burst = doc.createElement('span');
    burst.className = 'for-you-burst';
    burst.setAttribute('aria-hidden', 'true');
    for (let index = 0; index < 8; index += 1) {
      const dot = doc.createElement('i');
      dot.style.setProperty('--a', `${index * 45}deg`);
      burst.append(dot);
    }
    target.append(burst);
    win.setTimeout(() => burst.remove(), 900);
  }
  function render() {
    renderDialog();
    renderAdmin();
    hydrateTips(admin);
    hydrateTips(payroll);
    if (ensDirect) hydrateTips(ensDirect);
    renderForYou();
    renderCampaignPayrollTrail(doc, state, isAdmin());
    win.dispatchEvent(new win.CustomEvent('decentcanopy:canopy-campaigns', { detail: canopyCampaigns(state) }));
    win.dispatchEvent(new win.CustomEvent('decentcanopy:busking-campaigns', { detail: state?.campaigns || [] }));
  }

  async function pay(claim) {
    const campaign = canopyCampaigns(state).find(c => c.id === claim.campaignId);
    if (!campaign) throw new Error('Campaign not found; refresh first');
    const w = await wallet();
    if (lower(w.address) !== lower(owner)) throw new Error('Connect the registered admin wallet on Base');
    if (isSplitReferral(campaign)) {
      if (!splitReady(state.features)) throw new Error('Split referral settlement is unavailable.');
      campaignRewards(state, claim.id); // Check both recipients and award amounts before opening the wallet.
    }
    await payClaim({ w, settings, routerAbi: ROUTER_ABI, claim, fund: campaign.fund, asset: CAMPAIGN_ASSETS[campaign.asset],
      amountUnits: claim.amountUnits, reference: claimPaymentReference(claim), key: payKey(claim), storage: win.localStorage,
      status: payrollStatus, command });
  }

  function goPayouts(id) {
    doc.getElementById('canopy-admin-dcal')?.close();
    if (!doc.getElementById('payroll-panel')?.classList.contains('open')) doc.getElementById('admin-tree-button')?.click();
    doc.getElementById('canopy-campaign-payroll').open = true;
    const q = state?.claims.find(c => c.campaignId === id && c.status !== 'rejected');
    const target = q ? payroll.querySelector(`[data-claim="${CSS.escape(q.id)}"]`) : null;
    (target || payroll).scrollIntoView({ block: 'start' });
    if (!target) notice('No claims recorded for this offer.');
  }
  function editOffer({ campaign, template, startsAt }) {
    requireAdmin();
    if ((campaign?.template || template) !== 'supporter-referral' || campaign?.status === 'draft' && !isSplitReferral(campaign)) {
      return openCanopyCampaignEditor({ campaign, template, startsAt, api, doc });
    }
    const records = (creatorIndex?.creators || []).map(c => ({ wallet: lower(c.record?.wallet), name: c.record?.name }));
    const names = new Map(records.filter(c => c.name && /^0x[0-9a-f]{40}$/.test(c.wallet)).map(c => [c.wallet, c.name]));
    for (const c of state?.campaigns || []) for (const [w, name] of Object.entries(c.curatedReferrerNames || {})) {
      if (!names.has(w) && /^0x[0-9a-f]{40}$/.test(w) && typeof name === 'string') names.set(w, name);
    }
    return openReferralManager({ api, doc, campaign, startsAt, payouts: goPayouts, people: [...names].map(([wallet, name]) => ({ wallet, name })) });
  }
  for (const root of stewardRoots) root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.dataset.ccNew) {
      try { editOffer({ template: button.dataset.ccNew }); } catch (error) { notice(error.message); }
    }
    if (button.dataset.ccEdit || button.dataset.ccManage) {
      try {
        requireAdmin();
        const campaign = canopyCampaigns(state).find(c => c.id === (button.dataset.ccEdit || button.dataset.ccManage));
        if (!campaign) throw new Error('Draft not found; ✍️ load drafts again');
        editOffer({ campaign });
      } catch (error) { notice(error.message); }
    }
    if (button.matches('[data-cc-load]')) void guard(async () => {
      requireAdmin();
      await command({ action: 'view' });
      notice('✍️ Drafts, claims and fund rows loaded.');
    });
    if (button.dataset.ccState) void guard(async () => {
      requireAdmin();
      const labels = { paused: 'Pause', closed: 'Close', published: 'Resume', archived: 'Archive' };
      if (!win.confirm(`${labels[button.dataset.ccState]} this campaign? Published terms stay frozen; nothing is paid automatically.`)) return;
      await fresh({ action: 'status', campaignId: button.dataset.ccId, status: button.dataset.ccState });
    });
    if (button.dataset.rewardAction) void guard(async () => {
      const row = button.closest('[data-reward-index]'), claimId = row.closest('[data-claim]').dataset.claim;
      const item = campaignRewards(state, claimId)[Number(row.dataset.rewardIndex)];
      if (!item) throw new Error('Reward not found; refresh the campaign');
      const w = await wallet();
      const options = { state, item, w, owner, settings, routerAbi: ROUTER_ABI, command, storage: win.localStorage,
        status: payrollStatus, txHash: row.querySelector('[data-reward-hash]')?.value || '',
        reason: row.querySelector('[data-reward-reason]')?.value || '',
        confirmNoBroadcast: row.querySelector('[data-reward-no-broadcast]')?.checked === true };
      try {
        if (button.dataset.rewardAction === 'send') await sendFirstProjectReward(options);
        else if (button.dataset.rewardAction === 'reconcile') await reconcileFirstProjectReward(options);
        else if (button.dataset.rewardAction === 'release') await releaseFirstProjectReward(options);
      } finally { render(); }
    });
    if (button.dataset.ensAction) void guard(async () => {
      await ensSigner();
      const signedFresh = async input => { await refresh(); return onBase(win, owner, command, notice)(input); };
      // Campaign rows carry campaignId|wallet|ens-name; direct gifts leave campaignId empty and use their own gift id.
      const [campaignId, recipient, giftId] = button.closest('[data-cc-ens-admin]').dataset.ccEnsAdmin.split('|');
      const ensAction = button.dataset.ensAction;
      const base = campaignId ? { campaignId, giftId: ENS_GIFT_ID, wallet: recipient } : { giftId, wallet: recipient };
      if (ensAction === 'register') {
        if (!await currentEnsRelease()) return;
        const done = await registerEnsGift({ win, campaignId, wallet: recipient, giftId, refresh, command, proof, signer: ensSigner, notice });
        if (done) { await refresh(); notice('✅ Registered on Ethereum · the recipient owns it now.'); }
      } else if (ensAction === 'cancel') {
        if (!win.confirm('Cancel this .eth gift? Nothing has been registered yet; it leaves their ✨ For You.')) return;
        await signedFresh({ action: 'cancel-ens-gift', ...base });
        notice('✕ Gift cancelled.');
      } else if (ensAction === 'reject') {
        const reason = win.prompt('Why should they pick another name? They will see this.')?.trim();
        if (!reason) return;
        await signedFresh({ action: 'reject-ens-name', ...base, reason });
        notice('↻ Sent back · they can pick another name.');
      } else if (ensAction === 'reset') {
        // The worker resets only a commit that mainnet shows was never sent, or one that expired.
        await signedFresh({ action: 'reset-ens-commit', ...base });
        notice('↺ Reset · press 🪪 Register to start again.');
      } else {
        const txHash = lower(button.closest('[data-cc-ens-admin]').querySelector('[data-ens-hash]')?.value.trim());
        if (!TX.test(txHash)) throw new Error('Paste the Ethereum transaction hash (0x + 64 hex)');
        const input = { action: ensAction === 'commit' ? 'record-ens-commit' : 'record-ens-registration', ...base, txHash };
        await (state?.features?.ensGiftProofs ? proof(input) : signedFresh(input));
        notice(ensAction === 'commit' ? '✓ Commit recorded · press 🪪 Finish to register.' : '✅ Registration verified.');
      }
    });
    if (button.dataset.claimAction) void guard(async () => {
      requireAdmin();
      const row = button.closest('[data-claim]'), claim = state.claims.find(c => c.id === row.dataset.claim);
      if (!claim) throw new Error('Claim not found; refresh first');
      const action = button.dataset.claimAction;
      if (action === 'pay') return pay(claim);
      if (action === 'reconcile') {
        const txHash = lower(row.querySelector('[data-payment-hash]').value.trim());
        if (!TX.test(txHash)) throw new Error('Enter the Base transaction hash to reconcile.');
        const result = await command({ action: 'reconcile', claimId: claim.id, txHash });
        const q = result.claims.find(c => c.id === claim.id);
        if (q?.status === 'paid' && lower(q.txHash) === txHash || q?.status === 'approved' && lower(q.lastRevertedHash) === txHash) {
          win.localStorage.removeItem(payKey(claim)); render();
        }
      } else if (action === 'release') {
        if (claim.txHash || readPaymentJournal(win.localStorage, payKey(claim))?.hash) throw new Error('A broadcast is known. Check its receipt; do not release or resend.');
        const result = await command({ action: 'release-payment-preparation', claimId: claim.id, reason: row.querySelector('[data-release-reason]').value,
          confirmNoBroadcast: row.querySelector('[data-no-broadcast]').checked });
        if (result.claims.find(c => c.id === claim.id)?.status !== 'approved') throw new Error('Release not confirmed; check wallet history.');
        win.localStorage.removeItem(payKey(claim)); render();
      } else {
        await fresh({ action: 'review', claimId: claim.id, decision: action, reason: row.querySelector('[data-review-reason]').value,
          confirmParticipantReview: row.querySelector('[data-human-review]').checked });
      }
    });
  });

  // A recipient checks, chooses or declines a .eth gift, from a campaign card or ✨ For You.
  const ENS_ANSWER = '[data-cc-ens-check], [data-cc-ens-choose], [data-cc-ens-decline]';
  const answerEns = button => void guard(async () => {
    const box = button.closest('[data-cc-ens]'), out = box.querySelector('[data-cc-ens-quote]');
    const campaignId = box.dataset.ccEns, campaign = campaignId ? canopyCampaigns(state).find(c => c.id === campaignId) : null;
    const award = campaignId ? ensGiftFor(campaign, viewer())
      : (state?.ensGifts || []).find(g => g.id === box.dataset.ccEnsGift && g.wallet === viewer()) || null;
    const ref = campaign ? { campaignId: campaign.id } : {};
    if (!award || !['owed', 'chosen'].includes(award.ensName.status)) throw new Error('No .eth gift to answer for this wallet; ↻ refresh');
    if (button.matches('[data-cc-ens-decline]')) {
      if (!win.confirm('Decline your .eth name gift? This is final; no name will be registered for you.')) return;
      await fresh({ action: 'decline-ens-name', ...ref, giftId: award.id });
      notice('🙅 Declined · thanks for letting us know.');
      return;
    }
    let pick;
    try { pick = await checkEnsGiftName(box.querySelector('[data-cc-ens-label]').value, award.ensName, { ethers: win.ethers }); }
    catch (error) { out.textContent = `⚠️ ${error.shortMessage || error.message}`; return; }
    if (button.matches('[data-cc-ens-check]')) {
      out.textContent = `✓ ${pick.name} is free · ${ensGiftEthText(pick.priceWei)} a year · covered`;
      return;
    }
    await fresh({ action: 'choose-ens-name', ...ref, giftId: award.id, label: pick.label });
    notice(`✍️ ${pick.name} chosen · a steward registers it for you.`);
  });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) { dialog.close(); return; }
    if (event.target.closest('[data-creator-open]')) { dialog.close(); return; }
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.matches('[data-cc-close]')) dialog.close();
    if (button.matches('[data-cc-refresh]')) { void loadFunds(); void guard(refresh); }
    if (button.matches('[data-cc-view]')) void guard(async () => {
      await command({ action: 'view' });
      notice('🔎 Your verified days are up to date.');
    });
    if (button.matches('[data-cc-copy]')) {
      const input = button.closest('.cc-link').querySelector('[data-cc-link]');
      win.navigator.clipboard.writeText(input.value).then(() => notice('🔗 Link copied · share it with a new creator.'),
        () => { input.select(); notice('Select and copy the link.'); });
    }
    if (button.dataset.ccJoin) void guard(async () => {
      const campaign = await join(button.dataset.ccJoin, button.dataset.ccRef || '');
      notice(campaign.template === 'pinner' ? '✓ Joined.' : '✓ Joined · 🔗 copy your link below.');
    });
    if (button.dataset.ccClaimPinner) void guard(async () => {
      await fresh({ action: 'claim', campaignId: button.dataset.ccClaimPinner });
      notice('🎁 Claim filed · a steward reviews it before payment.');
    });
    if (button.dataset.ccClaimReferral) void guard(async () => {
      const scope = button.closest('li, .cc-row');
      const mintTxHash = scope.querySelector('[data-cc-mint]')?.value.trim() || '';
      if (!TX.test(mintTxHash)) throw new Error('Paste the Supporter mint transaction hash (0x + 64 hex)');
      await fresh({ action: 'claim', campaignId: button.dataset.ccClaimReferral, mintTxHash,
        ...(button.dataset.ccSubject ? { subjectWallet: button.dataset.ccSubject } : {}) });
      if (pendingMint?.mintTxHash === mintTxHash) pendingMint = null;
      notice('🧾 Mint submitted · a steward reviews it before payment.');
    });
    if (button.matches(ENS_ANSWER)) answerEns(button);
  });
  for (const root of [...stewardRoots, ...modals.map(([d]) => d)]) root.addEventListener('click', event => {
    const info = event.target.closest('[data-cc-info]');
    const panel = info && doc.getElementById(info.getAttribute('aria-controls'));
    if (!panel) return;
    panel.hidden = !panel.hidden;
    info.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) for (const video of panel.querySelectorAll('[data-cc-ens-video-src]')) {
      if (!video.hasAttribute('src')) video.src = video.dataset.ccEnsVideoSrc;
    }
  });

  function openDialog(campaignId = '') {
    focusId = campaignId;
    doc.dispatchEvent(new win.CustomEvent('decentcanopy:close-ankh-menus'));
    if (!dialog.open) dialog.showModal();
    render();
    void loadFunds();
    if (!creatorIndex) void loadCreators();
    void guard(refresh);
  }
  doc.addEventListener('click', event => {
    const opener = event.target.closest('[data-canopy-campaigns-open]');
    if (!opener) return;
    event.preventDefault();
    opener.closest('dialog:not(#canopy-campaign-dialog)')?.close();
    openDialog(opener.dataset.campaignId || '');
  });
  win.addEventListener('decentcanopy:canopy-campaign-open', event => openDialog(event.detail?.campaignId || ''));
  function openForYou() {
    if (!forYou) return;
    doc.dispatchEvent(new win.CustomEvent('decentcanopy:close-ankh-menus'));
    if (!forYou.open) forYou.showModal();
    renderForYou();
    void guard(refresh);
  }
  const openEnsGifts = () => {
    if (!doc.getElementById('payroll-panel')?.classList.contains('open')) doc.getElementById('admin-tree-button')?.click();
    ensDirect.open = true;
    ensDirect.scrollIntoView({ block: 'start' });
  };
  doc.addEventListener('click', event => {
    if (event.target.closest('[data-for-you-open]')) { event.preventDefault(); openForYou(); return; }
    const jump = event.target.closest('[data-canopy-ens-gifts-open]');
    if (!jump || !ensDirect) return;
    event.preventDefault();
    if (jump.getAttribute('aria-disabled') === 'true') return;
    openEnsGifts();
  });
  forYou?.addEventListener('click', event => {
    if (event.target === forYou || event.target.closest('[data-for-you-close]')) { forYou.close(); return; }
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    if (button.matches('[data-for-you-refresh]')) void guard(refresh);
    if (button.matches(ENS_ANSWER)) answerEns(button);
  });
  // A steward gifts a .eth name to any wallet, outside a campaign. With a name typed, the same press registers it on Ethereum.
  const directForm = ensDirect?.querySelector('[data-cc-ens-direct-form]');
  const directButton = () => {
    directForm.querySelector('[type="submit"]').textContent = directForm.elements.label.value.trim() ? '🎁 Gift & register' : '🎁 Gift';
  };
  // A tab older than the live .eth gift code reloads once, then reopens the gifts with the form as typed.
  const RELEASE_RELOAD = 'decentcanopy:ens-release-reload';
  const reloadState = () => { try { return JSON.parse(win.sessionStorage.getItem(RELEASE_RELOAD) || 'null'); } catch { return null; } };
  async function currentEnsRelease() {
    const live = await newerEnsRelease(win);
    if (!live) return true;
    if (reloadState()?.live === live) throw new Error('Canopy just updated · hard-reload this page (⇧⌘R), then press again.');
    const form = directForm ? Object.fromEntries(['wallet', 'label', 'cap', 'note'].map(name => [name, directForm.elements[name].value])) : null;
    win.sessionStorage.setItem(RELEASE_RELOAD, JSON.stringify({ live, form, pending: true }));
    notice('🔄 Canopy was updated · reloading with the latest .eth gift steps…');
    win.location.reload();
    return false;
  }
  directForm?.elements.label.addEventListener('input', directButton);
  directForm?.addEventListener('submit', event => {
    event.preventDefault();
    const form = event.currentTarget;
    void guard(async () => {
      await ensSigner();
      if (!directGiftReady(state?.features)) throw new Error('The campaign service has not switched on direct .eth gifts yet.');
      if (!await currentEnsRelease()) return;
      const typed = form.elements.wallet.value.trim();
      const found = /^0x[0-9a-fA-F]{40}$/.test(typed) ? typed : /\.eth$/i.test(typed) ? await ensWalletOf(win, typed).catch(() => null) : null;
      const recipient = String(found || '').toLowerCase();
      if (!/^0x[0-9a-f]{40}$/.test(recipient)) throw new Error('Enter their Base wallet (0x…) or a .eth name that points to it.');
      if ((state?.ensGifts || []).some(g => g.wallet === recipient && !['delivered', 'declined'].includes(g.ensName.status))) {
        throw new Error('This wallet already has an open .eth gift below.');
      }
      const capUnits = contributionUnits(form.elements.cap.value, 'eth').toString();
      if (BigInt(capUnits) <= 0n) throw new Error('Set a max price above 0 ETH.');
      if (!await giftEnsName({ win, recipient, who: typed === recipient ? recipient : `${typed} (${recipient})`, capUnits,
        label: form.elements.label.value.trim(), note: form.elements.note.value.trim(), refresh, command, proof, signer: ensSigner, notice })) return;
      form.reset();
      form.elements.cap.value = ENS_GIFT_DEFAULT_CAP_ETH;
      directButton();
    });
  });
  // DCal drops and draft entries hand off to the signed editor; it funds and activates in one flow.
  win.addEventListener('decentcanopy:canopy-campaign-edit', event => {
    const { template, startsAt, campaignId } = event.detail || {};
    try {
      requireAdmin();
      const campaign = campaignId ? canopyCampaigns(state).find(c => c.id === campaignId) : null;
      if (campaignId && !campaign) throw new Error('Draft not found; ✍️ load drafts in the steward panel');
      editOffer({ template, campaign, startsAt });
    } catch (error) {
      notice(error.message);
      win.dispatchEvent(new win.CustomEvent('decentcanopy:dcal-notice', { detail: error.message }));
    }
  });
  win.addEventListener('decentcanopy:campaign-payouts', event => { if (isAdmin()) goPayouts(event.detail?.campaignId); });
  win.addEventListener('decentcanopy:wallet-change', () => {
    if (state?.viewerWallet && state.viewerWallet !== viewer()) {
      state = { ...state, viewerWallet: null, participantStats: [], funds: undefined,
        campaigns: state.campaigns.filter(c => !['draft', 'archived'].includes(c.status)) };
    }
    bannerFor = '';
    render();
  });
  win.addEventListener('decentcanopy:funds-changed', () => { void loadFunds(); });
  win.addEventListener('decentcanopy:admin-open', () => {
    if (busy || externalBusy.size) return;
    void refresh().catch(error => { notice(error.message); console.error('[Canopy campaign Payroll]', error); });
  });
  const pendingInvite = me => isAdmin() ? null : homepageInvite(state, me, storedInvite(win.sessionStorage));
  // Only an explicit invite link should open the campaign dialog if the card cannot load.
  async function showInviterCard(invite, resumeFor = '') {
    try {
      const { mountInviterCard } = await import('./canopy-inviter-card.mjs?v=20261216-wallet-choice');
      if (resumeFor) {
        const index = await loadCreators();
        const pending = pendingInvite(resumeFor);
        const wallets = [resumeFor, state?.profileLinks?.[resumeFor]?.recordWallet];
        if (viewer() !== resumeFor || pending?.campaignId !== invite.campaignId || pending.referrer !== invite.referrer ||
          !index || hasPublishedCreator(index, wallets) ||
          doc.querySelector('dialog[open]:not(#canopy-tour-dialog)')) return;
        const tour = doc.getElementById('canopy-tour-dialog');
        if (tour?.open && !doc.getElementById('tour-back')?.disabled) return;
        tour?.close();
      }
      mountInviterCard({ doc, invite, resumeFor, campaigns: { state: () => state, viewer, refresh, withBusy, join, openDialog, creators: loadCreators } });
    } catch (error) {
      console.warn('[Canopy inviter card]', error);
      if (!resumeFor) openDialog(invite.campaignId);
    }
  }

  const [policy, accounts, assets] = await Promise.all([json('community-rewards.json'), json('contributor-accounts.json'), json('payroll-assets.json')]);
  config = policy.firstProject; settings = assets;
  owner = accounts.contributors?.find(c => c.role === 'owner')?.walletAddress;
  if (!win.ethers?.isAddress(owner) || settings.chainId !== 8453 || !win.ethers.isAddress(settings.routerAddress)) throw new Error('Campaign owner/router configuration is invalid');
  const releases = mountReferralRelease({ win, doc, root: payroll.querySelector('[data-referral-release]'), api, config: () => config, person,
    payee: address => person(address, true), nameOf, notice, run: guard, pay,
    sendReward: async item => {
      if (!item) throw new Error('No gift is ready to send; ↻ refresh');
      await sendFirstProjectReward({ state, item, w: await wallet(), owner, settings, routerAbi: ROUTER_ABI, command, storage: win.localStorage,
        status: payrollStatus, txHash: '', reason: '', confirmNoBroadcast: false });
    } });
  win.addEventListener('decentcanopy:canopy-campaigns', () => void releases.detect());
  void import('./supporter-list-held.mjs').then(m => m.mountListNudge({ win, doc })).catch(error => console.warn('[Canopy list nudge]', error));
  void import('./supporter-payouts.mjs').then(m => m.mountSaleInbox({ win, doc })).catch(error => console.warn('[Canopy sale inbox]', error));
  const linkedInvite = rememberInvite(win.sessionStorage, win.location.search);
  const resolving = resolveInvite(win.sessionStorage, linkedInvite || storedInvite(win.sessionStorage), name => ensWalletOf(win, name));
  const params = new URLSearchParams(win.location.search);
  try {
    await refresh();
    if (adminStatus.textContent.startsWith('⏳')) adminStatus.textContent = '';
  } catch (error) {
    notice(error.message);
    win.dispatchEvent(new win.CustomEvent('decentcanopy:dcal-notice', { detail: `Campaigns unavailable: ${error.message}` }));
    console.warn('[Canopy campaigns]', error);
  }
  const reloaded = reloadState();
  if (reloaded?.pending && ensDirect) {
    win.sessionStorage.setItem(RELEASE_RELOAD, JSON.stringify({ live: reloaded.live }));
    for (const [name, value] of Object.entries(reloaded.form || {})) if (directForm?.elements[name]) directForm.elements[name].value = value;
    if (directForm) directButton();
    // The steward panel opens once the header has reconnected the steward wallet.
    const until = Date.now() + 15000;
    const reopen = () => {
      openEnsGifts();
      if (!doc.getElementById('payroll-panel')?.classList.contains('open') && Date.now() < until) win.setTimeout(reopen, 500);
    };
    reopen();
    notice('🔄 Updated to the latest .eth gift steps · press again to continue.');
  }
  const resolved = await resolving;
  const invite = landingInvite(linkedInvite, resolved, params);
  if (!linkedInvite && resolved?.referrer) render();
  const linked = params.get('canopyCampaign');
  if (invite) void showInviterCard(invite);
  else if (!params.size && !win.location.hash && !reloaded?.pending) {
    const prompted = new Set();
    const resume = () => {
      const me = viewer();
      if (!me || prompted.has(me) || busy || externalBusy.size) return;
      const pending = pendingInvite(me);
      if (!pending) return;
      prompted.add(me);
      void showInviterCard(pending, me);
    };
    win.addEventListener('decentcanopy:wallet-change', resume);
    resume();
  } else if (!params.has('creatorMint') && linked && canopyCampaigns(state).some(c => c.id === linked)) {
    const mint = params.get('mintTxHash') || '';
    if (TX.test(mint)) pendingMint = { campaignId: linked, mintTxHash: mint };
    openDialog(linked);
  }
  return { api, render, state: () => state };
}

if (typeof document !== 'undefined') {
  const admin = document.getElementById('canopy-campaign-admin'), dialog = document.getElementById('canopy-campaign-dialog');
  if (admin && dialog) mountCanopyCampaigns({ admin, dialog }).catch(error => {
    console.error('[Canopy campaigns setup]', error);
    for (const root of [admin, dialog]) root.querySelector('[data-cc-status]').textContent = error.message;
  });
}
