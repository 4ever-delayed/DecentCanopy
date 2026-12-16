import { sameWallet } from './canopy-wallet.mjs';
import { creatorProjectId } from './published-creator.mjs';
import { approveReviewedProject, matchingApprovalDeployment, readyApprovalMinter } from './first-project-approval.mjs';
import { renderCampaignPayrollTrail } from './campaign-payroll.mjs';
import { UNCAPPED_EDITIONS, mountApprovalQueue } from './project-approval-queue.mjs';
import { FIRST_PROJECT_VERSION, FIRST_PROJECT_FUND, REWARD_ASSETS, firstProjectRewards,
  payClaim, rewardJournal, rewardSupported, sendFirstProjectReward, reconcileFirstProjectReward, releaseFirstProjectReward } from './first-project-settlement.mjs';
export { FIRST_PROJECT_VERSION, FIRST_PROJECT_FUND, REWARD_ASSETS };

const USDC = REWARD_ASSETS.usdc;
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const ROUTER_ABI = [
  'function PAYROLL_ROLE() view returns(bytes32)', 'function hasRole(bytes32,address) view returns(bool)',
  'function paused() view returns(bool)', 'function approvedAssets(address) view returns(bool)',
  'function contributors(address) view returns(bytes32 githubIdHash,bool approved,bool exists)',
  'function setContributorApproved(address,bytes32,bool)',
  'function funds(bytes32) view returns(string metadataUri,bool active,bool exists)',
  'function fundBalances(bytes32,address) view returns(uint256)',
  'function completedWorkReferences(bytes32) view returns(bool)',
  'function payout(bytes32,address,address,uint256,bytes32,bytes32,bytes32,string,bytes32)',
];

export function firstProjectAuthorization({ address, origin, issuedAt, command }) {
  return ['DecentCanopy Promotions authorization v1', `Wallet: ${address.toLowerCase()}`,
    `Origin: ${origin}`, `Issued: ${issuedAt}`, `Command: ${JSON.stringify(command)}`].join('\n');
}
function campaignRewardUnits(value, asset) {
  const decimals = REWARD_ASSETS[asset].decimals;
  const amount = String(value ?? '').trim();
  if (!/^(?:0|[1-9]\d{0,29})(?:\.\d{1,18})?$/.test(amount) ||
      amount.split('.')[1]?.length > decimals) throw new Error(`Enter a valid ${REWARD_ASSETS[asset].symbol} amount`);
  const [whole, fraction = ''] = amount.split('.');
  const units = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, '0'));
  const limit = asset === 'eth' ? 100n * 10n ** 18n : 10000000n * 10n ** 18n;
  if (units <= 0n || units > limit) throw new Error(`${REWARD_ASSETS[asset].symbol} reward must be positive and within the campaign limit`);
  return units.toString();
}
function campaignRewardInput(units, asset) {
  if (!/^\d{1,78}$/.test(String(units ?? ''))) return '';
  const scale = 10n ** BigInt(REWARD_ASSETS[asset].decimals), value = BigInt(units);
  const fraction = String(value % scale).padStart(REWARD_ASSETS[asset].decimals, '0').replace(/0+$/, '');
  return `${value / scale}${fraction ? `.${fraction}` : ''}`;
}
export function firstProjectDraft(startsAt, endsAt, claimDeadline, extra = {}) {
  for (const date of [startsAt, endsAt, claimDeadline]) {
    if (!Number.isFinite(Date.parse(date)) || !date.endsWith('Z')) throw new Error('Use explicit UTC campaign timestamps');
  }
  if (Date.parse(endsAt) <= Date.parse(startsAt) || Date.parse(claimDeadline) < Date.parse(endsAt)) throw new Error('Campaign dates are out of order');
  const extraRewards = [];
  for (const asset of ['eth', 'ommm']) {
    const value = extra[`${asset}Reward`];
    if (String(value ?? '').trim()) {
      const rewardUnits = campaignRewardUnits(value, asset);
      extraRewards.push({ asset, rewardUnits, budgetUnits: (BigInt(rewardUnits) * 12n).toString() });
    }
  }
  const supporterContract = String(extra.supporterContract ?? '').trim();
  const supporterTokenId = String(extra.supporterTokenId ?? '').trim();
  const hasSupporter = supporterContract || supporterTokenId;
  if (hasSupporter && (!/^0x[0-9a-f]{40}$/i.test(supporterContract) || /^0x0{40}$/i.test(supporterContract) ||
      !/^(?:0|[1-9]\d{0,77})$/.test(supporterTokenId) || BigInt(supporterTokenId) >= 2n ** 256n)) {
    throw new Error('Enter a valid Base Supporter ERC-1155 contract and token ID');
  }
  const supporterRewards = hasSupporter
    ? [{ chainId: 8453, contract: supporterContract.toLowerCase(), tokenId: supporterTokenId, quantity: 1 }] : [];
  const rewardTerms = [
    ...extraRewards.map(reward => `Plus ${formatRewardUnits(reward.rewardUnits, reward.asset)} per approved participant; this amount is fixed.`),
    ...(supporterRewards.length ? [`Plus Supporter #${supporterTokenId} for each approved participant; twelve ERC-1155 copies must be available before publishing.`] : []),
  ];
  return { application: 'decentcanopy', template: 'first-project', qualificationVersion: FIRST_PROJECT_VERSION,
    title: extra.title || 'First Project', asset: 'usdc', fund: FIRST_PROJECT_FUND,
    rewardUnits: '5000000', budgetUnits: '60000000', maxAwards: 12, startsAt, endsAt, claimDeadline,
    criteria: 'Published signed creator profile and project, steward creator/project approval, a new Supporter mint after joining, and an active Market/Canopy listing.',
    extraRewards,
    supporterRewards,
    terms: ['5 native Base USDC per participant after steward review; twelve rewards, 60 USDC total.',
      ...rewardTerms, 'Once per participant across First Project campaigns. Wallets are not proof of unique people. Existing published profiles may join; mint must occur after joining, inside the campaign. All registrations, public evidence and review notes are published on IPFS and may persist permanently. Do not submit secrets or personal information about others. Budget is earmarked, not escrowed. No automatic or guaranteed payment. Mint/listing gas is separate.'].join(' ') };
}
export function canopyProjectLink(wallet, key) {
  if (!/^0x[0-9a-f]{40}$/i.test(wallet || '') || !/^[a-zA-Z0-9_-]{1,50}$/.test(key || '')) throw new Error('Choose your published Canopy project');
  const url = new URL(globalThis.location?.pathname || '/DecentCanopy/',globalThis.location?.origin || 'https://thejollylama.github.io');
  url.search=new URLSearchParams({canopy:'creators',view:'1',entity:`decent-project:${wallet.toLowerCase()}:${key}`,focus:'1',details:'1'});
  return url.href;
}
export function formatRewardUnits(units, assetId) {
  const asset = REWARD_ASSETS[assetId];
  if (!asset || !/^\d{1,78}$/.test(String(units ?? ''))) return null;
  const value = BigInt(units), scale = 10n ** BigInt(asset.decimals);
  const fraction = String(value % scale).padStart(asset.decimals, '0').replace(/0+$/, '');
  return `${(value / scale).toLocaleString('en-US')}${fraction ? `.${fraction}` : ''} ${asset.symbol}`;
}
// Every promised reward a campaign carries: primary asset, extra asset bonuses and Supporter NFTs.
export function rewardChips(campaign, fallbackUSDC = '') {
  if (!campaign) return fallbackUSDC ? [{ kind: 'usdc', icon: '💵', label: `${fallbackUSDC} USDC`, proposed: true }] : [];
  const chips = [];
  const add = (assetId, units) => {
    const label = formatRewardUnits(units, assetId);
    if (label && BigInt(units) > 0n) chips.push({ kind: assetId, icon: REWARD_ASSETS[assetId].icon, label });
  };
  add(campaign.asset || 'usdc', campaign.rewardUnits);
  for (const extra of Array.isArray(campaign.extraRewards) ? campaign.extraRewards : []) add(extra?.asset, extra?.rewardUnits);
  for (const token of Array.isArray(campaign.supporterRewards) ? campaign.supporterRewards : []) {
    if (/^0x[0-9a-f]{40}$/i.test(token?.contract || '') && /^\d{1,78}$/.test(token?.tokenId || '')) {
      chips.push({ kind: 'supporter', icon: '✦', label: `Supporter #${token.tokenId}${Number(token.quantity) > 1 ? ` ×${token.quantity}` : ''}`,
        href: `https://basescan.org/token/${token.contract}?a=${token.tokenId}` });
    }
  }
  return chips;
}
const STEP_ORDER = ['wallet', 'publish', 'join', 'approve', 'mint', 'claim'];
// approved: true, false, or null when the creator minter is not live/readable yet.
export function journeySteps({ connected, published, joined, approved, minted, claim } = {}) {
  const done = { wallet: !!connected, publish: !!published, join: !!joined, approve: approved === true,
    mint: !!minted || !!claim, claim: !!claim };
  const current = STEP_ORDER.find(id => !done[id]) || null;
  return STEP_ORDER.map(id => ({ id,
    state: done[id] ? 'done' : id === 'approve' && approved === null && done.join ? 'waiting' : id === current ? 'current' : 'todo',
    detail: id === 'claim' && claim ? claim.status : '' }));
}
export async function mountFirstProject(admin, dialog) {
  let state, busy = false, owner, settings, config;
  const externalBusy = new Set();
  const payroll = document.getElementById('first-project-payroll');
  const status = admin.querySelector('[data-campaign-status]');
  const participantStatus = dialog.querySelector('[data-campaign-status]');
  const payrollStatus = payroll.querySelector('[data-fp-payroll-status]');
  const notice = message => { status.textContent = participantStatus.textContent = payrollStatus.textContent = message; };
  const json = async url => {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error(`Campaign source unavailable (HTTP ${response.status})`);
    return response.json();
  };
  async function wallet() {
    const current = window.decentCanopyWallet;
    if (!current?.address || current.chainId !== 8453 || !window.ethereum) throw new Error('Connect your wallet on Base using the header');
    const provider = new window.ethers.BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const check = async () => {
      const accounts = await window.ethereum.request({ method: 'eth_accounts' });
      if (!sameWallet(window.decentCanopyWallet, current) || accounts[0]?.toLowerCase() !== current.address.toLowerCase() ||
          Number(await window.ethereum.request({ method: 'eth_chainId' })) !== 8453 ||
          (await signer.getAddress()).toLowerCase() !== current.address.toLowerCase()) throw new Error('Wallet or Base network changed; refresh before continuing');
    };
    await check();
    return { address: current.address, signer, provider, ethers: window.ethers, check };
  }
  async function request(body) {
    if (!config?.serviceUrl) throw new Error('First Project service is not configured');
    const url = new URL(config.serviceUrl);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Campaign service must be configured with a credential-free HTTPS URL');
    const response = await fetch(`${url.href.replace(/\/$/, '')}/api/promotions`, body ? {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000),
    } : { cache: 'no-store', signal: AbortSignal.timeout(20000) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `Campaign request failed (${response.status})`);
    if (result.routerAddress?.toLowerCase() !== settings.routerAddress.toLowerCase()) throw new Error('Campaign service uses a different settlement router');
    return result;
  }
  async function command(input) {
    const w = await wallet();
    const body = { address: w.address, origin: location.origin, issuedAt: new Date().toISOString(),
      application: 'decentcanopy', command: { revision: state.revision, ...input } };
    body.signature = await w.signer.signMessage(firstProjectAuthorization(body));
    await w.check();
    state = await request(body);
    await w.check();
    render();
    return state;
  }
  // Canopy pinner/referral campaigns share the campaign-busy signal; ignore only our own announcements.
  let announcing = false;
  const announce = detail => {
    announcing = true;
    try { window.dispatchEvent(new CustomEvent('decentcanopy:campaign-busy', { detail })); } finally { announcing = false; }
  };
  async function guard(action) {
    if (busy || externalBusy.size) { notice('Wait for the current campaign, funding or payroll operation to finish.'); return; }
    busy = true;
    announce(true);
    for (const root of [admin, dialog, payroll]) { root.setAttribute('aria-busy', 'true'); root.inert = true; }
    try { await action(); }
    catch (error) { notice(error.message); console.error('[Canopy First Project]', error); }
    finally {
      busy = false;
      for (const root of [admin, dialog, payroll]) { root.removeAttribute('aria-busy'); root.inert = false; }
      announce(false);
    }
  }
  for (const eventName of ['decentcanopy:router-busy', 'decentcanopy:payroll-busy', 'decentcanopy:campaign-busy']) {
    window.addEventListener(eventName, event => {
      if (announcing) return;
      if (event.detail) externalBusy.add(eventName); else externalBusy.delete(eventName);
    });
  }
  const campaigns = () => (state?.campaigns || []).filter(c => c.application === 'decentcanopy' && c.template === 'first-project');
  const fpClaim = claim => claim.application === 'decentcanopy' && campaigns().some(c => c.id === claim.campaignId);
  let creatorIndex = null, approval = { key: '', value: null, pending: false }, bannerFor = '';
  const BASE_RPC = 'https://mainnet.base.org';
  const short = address => `${address.slice(0, 6)}…${address.slice(-4)}`;
  const picture = value => { try { return window.DecentCreatorImages?.imageUrl(value) || ''; } catch { return ''; } };
  const myEntry = () => {
    const address = window.decentCanopyWallet?.address?.toLowerCase();
    return address ? creatorIndex?.creators?.find(c => c.record?.wallet?.toLowerCase() === address) || null : null;
  };
  async function loadCreators() {
    try { creatorIndex = await json('data/decent-creators.json'); }
    catch (error) { console.warn('[Canopy First Project creators]', error); }
    renderJourney();
  }
  // null = creator minter not configured; undefined = checking; boolean = on-chain answer.
  function approvalFor(wallet, key) {
    if (!matchingApprovalDeployment(config, state?.features, window.ethers)) return null;
    if (!wallet || !key) return false;
    const cacheKey = `${wallet.toLowerCase()}:${key}`;
    if (approval.key === cacheKey) return approval.pending ? undefined : approval.value;
    const reading = approval = { key: cacheKey, value: null, pending: true };
    (async () => {
      const provider = new window.ethers.JsonRpcProvider(BASE_RPC, 8453);
      try {
        const minter = await readyApprovalMinter(config, state?.features, window.ethers, provider);
        const value = await minter.isCreatorProjectApproved(wallet, window.ethers.id(creatorProjectId(wallet, key)));
        if (approval === reading) approval = { key: cacheKey, value, pending: false };
      } catch (error) {
        console.warn('[Canopy First Project approval]', error);
        if (approval === reading) approval = { key: cacheKey, value: null, pending: false };
      } finally { provider.destroy(); renderJourney(); }
    })();
    return undefined;
  }
  function setBanner(project, wallet) {
    const banner = dialog.querySelector('[data-fp-banner]');
    const id = project ? `${wallet}:${project.key}` : '';
    if (bannerFor === id) return;
    bannerFor = id;
    const art = project?.image ? picture(project.image) : '';
    banner.style.setProperty('--fp-banner', art ? `url("${art}")` : 'none');
    const ens = project && window.DecentENS?.nameFor(wallet, project);
    if (!ens) return;
    window.DecentENS.artworkProfile(ens).then(profile => {
      if (bannerFor !== id) return;
      if (profile.header) banner.style.setProperty('--fp-banner', `url("${profile.header}")`);
      const avatar = dialog.querySelector('[data-fp-avatar]');
      if (profile.avatar && !avatar.querySelector('img')) avatar.innerHTML = `<img src="${escape(profile.avatar)}" alt="" referrerpolicy="no-referrer">`;
    }).catch(error => console.warn('[Canopy First Project ENS]', error));
  }
  function renderJourney() {
    const w = window.decentCanopyWallet, connected = !!w?.address && w.chainId === 8453;
    const entry = connected ? myEntry() : null, record = entry?.record;
    const form = dialog.querySelector('[data-participant-form]');
    const key = form.elements.projectKey.value.trim();
    const project = record?.projects?.find(p => p.key === key) || null;
    const avatarUrl = record?.avatar ? picture(record.avatar) : '';
    dialog.querySelector('[data-fp-avatar]').innerHTML = avatarUrl ? `<img src="${escape(avatarUrl)}" alt="" referrerpolicy="no-referrer">` : '🌱';
    dialog.querySelector('[data-fp-who]').textContent = connected ? `${record ? record.name : '🌱 New creator'} · ${short(w.address)}${project ? ` · 🖼️ ${project.name}` : ''}`
      : w?.address ? '⛓️ Switch your wallet to Base' : '👛 Connect a Base wallet to begin';
    setBanner(project, w?.address?.toLowerCase());
    const recordLink = dialog.querySelector('[data-fp-record]');
    recordLink.hidden = !entry?.cid;
    if (entry?.cid) recordLink.href = `https://gateway.pinata.cloud/ipfs/${encodeURIComponent(entry.cid)}`;
    dialog.querySelector('[data-fp-projects]').innerHTML = (record?.projects || []).map(p => {
      const art = p.image ? picture(p.image) : '', ens = window.DecentENS?.nameFor(record.wallet, p) || '';
      return `<button type="button" class="fp-project" data-fp-project="${escape(p.key)}" aria-pressed="${p.key === key}">
        ${art ? `<img src="${escape(art)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span aria-hidden="true">🌱</span>'}
        <span>${escape(p.name)}${ens ? `<small>${escape(ens)}</small>` : ''}</span></button>`;
    }).join('') || (connected && creatorIndex ? '<p class="fp-muted">🌱 Publish a project first</p>' : '');
    const campaign = campaigns().find(c => c.id === form.elements.campaignId.value);
    const address = w?.address?.toLowerCase();
    const joined = !!campaign && (state?.members || []).some(m => m.campaignId === campaign.id && m.wallet === address);
    const claim = (state?.claims || []).find(c => fpClaim(c) && c.wallet === address && (!campaign || c.campaignId === campaign.id));
    const approved = connected && project ? approvalFor(address, key) : matchingApprovalDeployment(config, state?.features, window.ethers) ? false : null;
    const steps = journeySteps({ connected, published: !!record?.projects?.length, joined, approved: approved ?? null,
      minted: /^0x[0-9a-f]{64}$/i.test(form.elements.mintTxHash.value.trim()), claim });
    const marks = { done: '✓', current: '➜', waiting: '⏳', todo: '' };
    for (const step of steps) {
      const row = dialog.querySelector(`[data-fp-step="${step.id}"]`);
      row.dataset.state = step.state;
      if (step.state === 'current') row.setAttribute('aria-current', 'step'); else row.removeAttribute('aria-current');
      const note = step.id === 'approve' && approved === null ? '🔒 unavailable' : step.id === 'approve' && approved === undefined ? '…' : step.detail;
      row.querySelector('[data-fp-state]').textContent = `${marks[step.state]}${note ? ` ${note}` : ''}`;
    }
    dialog.querySelector('[data-fp-rewards]').innerHTML = rewardChips(campaign, config?.rewardUSDC).map(chip =>
      `<li class="fp-reward" data-kind="${escape(chip.kind)}">${chip.href ? `<a href="${escape(chip.href)}" target="_blank" rel="noopener noreferrer">` : ''}<span aria-hidden="true">${escape(chip.icon)}</span> ${escape(chip.label)}${chip.proposed ? ' <small>proposed</small>' : ''}${chip.href ? '</a>' : ''}</li>`).join('');
  }
  function renderClaimRewards(claim, isOwner) {
    return firstProjectRewards(state, claim.id).map((item, index) => {
      const label = item.kind === 'bonus'
        ? `${REWARD_ASSETS[item.asset].icon} ${formatRewardUnits(item.amountUnits, item.asset)}`
        : `✦ Supporter #${item.token.tokenId}`;
      let saved, journalError = '';
      try { saved = rewardJournal(localStorage, item); }
      catch (error) { journalError = error.message; }
      const ready = ['approved', 'owed'].includes(item.status);
      const complete = ['paid', 'delivered'].includes(item.status);
      const pending = ['payment-pending', 'transfer-pending'].includes(item.status);
      const hash = saved?.hash || item.txHash;
      const supported = rewardSupported(state?.features, item);
      const panelId = `fp-recovery-${encodeURIComponent(claim.id)}-${index}`;
      const showRecovery = pending || !!saved || !!journalError;
      return `<section class="fp-settlement-row" data-reward-index="${index}" aria-label="${escape(label)}">
        <div class="fp-settlement-heading"><strong>${escape(label)}</strong><span>${escape(item.status)}</span>
          ${hash && /^0x[0-9a-f]{64}$/i.test(hash) ? `<a href="https://basescan.org/tx/${escape(hash)}" target="_blank" rel="noopener noreferrer">↗ Receipt</a>` : ''}
          ${!complete && item.status !== 'not-earned' ? `<button type="button" data-reward-action="send"
            ${!isOwner || !ready || saved || journalError || !supported ? 'disabled' : ''}>${item.kind === 'bonus' ? 'Pay bonus' : 'Send gift'}</button>
            <button type="button" class="fp-icon-btn" data-fp-info aria-controls="${panelId}" aria-expanded="${showRecovery}"
              aria-label="Receipt and recovery for ${escape(label)}">ⓘ</button>` : ''}
        </div>
        ${journalError ? `<p role="status">${escape(journalError)}</p>` : ''}
        ${!supported ? '<p>Settlement unavailable until the compatible campaign worker is deployed.</p>' : ''}
        ${item.status === 'unavailable' ? '<p>Worker award unavailable. Refresh before attempting settlement.</p>' : ''}
        ${!complete && item.status !== 'not-earned' ? `<div id="${panelId}" class="fp-info" ${showRecovery ? '' : 'hidden'}>
          <label>Base transaction hash<input data-reward-hash value="${escape(hash || '')}" maxlength="66"></label>
          <button type="button" data-reward-action="reconcile" ${!isOwner ? 'disabled' : ''}>Check receipt</button>
          ${pending && !hash && !journalError ? `<label><input type="checkbox" data-reward-no-broadcast> Wallet history shows no broadcast.</label>
            <label>Wallet-history review<input data-reward-reason maxlength="2000"></label>
            <button type="button" data-reward-action="release" ${!isOwner ? 'disabled' : ''}>Release unsent attempt</button>` : ''}
        </div>` : ''}
      </section>`;
    }).join('');
  }
  function render() {
    window.dispatchEvent(new CustomEvent('decentcanopy:first-project-campaigns', { detail: campaigns() }));
    const options = campaigns().filter(c => !['draft', 'archived'].includes(c.status));
    const selector = dialog.querySelector('[name="campaignId"]'), selected = selector.value;
    selector.innerHTML = options.map(c => `<option value="${escape(c.id)}">${escape(c.title)} · ${escape(c.status)} · ${c.remainingAwards} awards left</option>`).join('');
    if (options.some(c => c.id === selected)) selector.value = selected;
    const isOwner = window.decentCanopyWallet?.chainId === 8453 &&
      window.decentCanopyWallet?.address?.toLowerCase() === owner?.toLowerCase();
    const available = state?.features?.firstProject === FIRST_PROJECT_VERSION;
    admin.querySelector('[data-campaign-save]').disabled = !isOwner;
    admin.querySelector('[data-campaign-offers]').innerHTML = campaigns().map(c => `<article>
      <h4>${escape(c.title)}</h4><p>${escape(c.status)} · $5 each · ${c.remainingAwards}/12 rewards available · $60 total</p>
      <p>${rewardChips(c).map(chip => `${escape(chip.icon)} ${escape(chip.label)}`).join(' · ')}</p>
      <p>${escape(c.startsAt)} to ${escape(c.endsAt)} · claim by ${escape(c.claimDeadline)}</p>
      <p>${escape(c.terms)}</p>
      ${c.status === 'draft' ? `<button type="button" data-campaign-edit="${escape(c.id)}">Edit draft</button>` : ''}
      ${({ draft: ['published', 'archived'], published: ['paused', 'closed'], paused: ['published', 'closed'], closed: ['archived'], archived: [] }[c.status] || [])
        .map(next => `<button type="button" data-campaign-state="${next}" data-campaign-id="${escape(c.id)}" ${!isOwner || next === 'published' && !available ? 'disabled' : ''}>${next === 'published' ? 'Publish funded offer' : escape(next)}</button>`).join('')}
      ${!available ? '<p>Publication unavailable until the worker and creator contracts are configured.</p>' : ''}</article>`).join('');
    payroll.querySelector('[data-campaign-claims]').innerHTML = (state?.claims || []).filter(fpClaim).map(c => `<article data-claim="${escape(c.id)}">
      <p>${escape(c.wallet)} · ${escape(c.status)} · 5 USDC base reward</p><p>${escape(c.evidence)}</p>
      <a href="https://basescan.org/tx/${escape(c.qualification.mintTxHash)}" target="_blank" rel="noopener noreferrer">Mint receipt</a>
      <a href="${escape(canopyProjectLink(c.wallet, c.qualification.projectKey))}" target="_blank" rel="noopener noreferrer">View this project in Canopy</a>
      <label>Review reason / recovery explanation<input data-review-reason maxlength="2000"></label>
      <label><input type="checkbox" data-human-review> I reviewed this participant and their creator/project approvals.</label>
      <button type="button" data-claim-action="approve" ${!isOwner || !['submitted', 'needs-evidence'].includes(c.status) ? 'disabled' : ''}>Approve reviewed reward</button>
      <button type="button" data-claim-action="reject" ${!isOwner || !['submitted', 'needs-evidence'].includes(c.status) ? 'disabled' : ''}>Reject</button>
      <button type="button" data-claim-action="pay" ${!isOwner || c.status !== 'approved' ? 'disabled' : ''}>Enable recipient &amp; pay 5 USDC base</button>
      <label>Wallet transaction hash<input data-payment-hash value="${escape(c.txHash || '')}" maxlength="66"></label>
      <button type="button" data-claim-action="reconcile" ${!isOwner ? 'disabled' : ''}>Reconcile existing payment</button>
      <label><input type="checkbox" data-no-broadcast> Wallet history confirms no payment was broadcast.</label>
      <button type="button" data-claim-action="release" ${!isOwner || c.status !== 'payment-pending' || c.txHash ? 'disabled' : ''}>Release unbroadcast preparation</button>
      ${renderClaimRewards(c, isOwner)}
      ${c.history.map(h => `<p>${escape(h.at)} · ${escape(h.action)}: ${escape(h.reason)}</p>`).join('')}</article>`).join('') || '<p class="fp-muted">🌱 No First Project claims yet.</p>';
    renderCampaignPayrollTrail(document, state, isOwner);
    const campaign = options.find(c => c.id === selector.value);
    const connected = window.decentCanopyWallet?.address && window.decentCanopyWallet.chainId === 8453;
    const members = (state?.members || []).filter(m => m.campaignId === campaign?.id);
    const joined = members.some(m => m.wallet === window.decentCanopyWallet?.address?.toLowerCase());
    const now = Date.now();
    dialog.querySelector('button[value="join"]').disabled = !available || !connected || !campaign || joined ||
      members.length >= 12 || campaign.status !== 'published' || now < Date.parse(campaign.startsAt) || now >= Date.parse(campaign.endsAt);
    dialog.querySelector('button[value="claim"]').disabled = !available || !connected || !campaign || !joined ||
      !['published', 'closed'].includes(campaign.status) || now > Date.parse(campaign.claimDeadline);
    dialog.querySelector('[data-participant-terms]').textContent = campaign?.terms || 'No published First Project offer is available. Drafts are not funded promises.';
    dialog.querySelector('[data-participant-results]').textContent = (state?.claims || []).filter(c =>
      fpClaim(c) && c.wallet === window.decentCanopyWallet?.address?.toLowerCase())
      .map(c => `🧾 ${c.status}: ${c.qualification.projectId}${c.txHash ? ` · ${c.txHash}` : ''}`).join('\n');
    renderJourney();
  }
  function edit(campaign) {
    const form = admin.querySelector('[data-campaign-editor]');
    form.dataset.campaignId = campaign?.id || '';
    form.elements.title.value = campaign?.title || 'First Project';
    const rewards = Object.fromEntries((campaign?.extraRewards || []).map(reward => [reward.asset, reward.rewardUnits]));
    form.elements.ethReward.value = campaignRewardInput(rewards.eth, 'eth');
    form.elements.ommmReward.value = campaignRewardInput(rewards.ommm, 'ommm');
    const supporter = campaign?.supporterRewards?.[0];
    form.elements.supporterContract.value = supporter?.contract || '';
    form.elements.supporterTokenId.value = supporter?.tokenId || '';
    const start = campaign?.startsAt || new Date().toISOString();
    for (const [key, days] of [['startsAt', 0], ['endsAt', 7], ['claimDeadline', 14]]) {
      form.elements[key].value = (campaign?.[key] || new Date(Date.parse(start) + days * 86400000).toISOString()).slice(0, 16);
    }
    form.hidden = false;
    updateRewardSummary(form);
    form.elements.title.focus();
  }
  function updateRewardSummary(form) {
    const output = form.querySelector('[data-campaign-budget]');
    if (!output) return;
    try {
      const draft = firstProjectDraft('2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z', '2026-01-02T00:00:00Z', {
        ethReward: form.elements.ethReward.value, ommmReward: form.elements.ommmReward.value,
        supporterContract: form.elements.supporterContract.value, supporterTokenId: form.elements.supporterTokenId.value,
      });
      const extras = draft.extraRewards.map(reward =>
        `${formatRewardUnits(reward.rewardUnits, reward.asset)} × 12 = ${formatRewardUnits(reward.budgetUnits, reward.asset)} budget`);
      output.textContent = `12 awards · $60 USDC${extras.length ? ` · ${extras.join(' · ')}` : ''}` +
        `${draft.supporterRewards.length ? ` · ✦ Supporter #${draft.supporterRewards[0].tokenId} × 12` : ''}`;
    } catch (error) {
      output.textContent = `Check reward details · ${error.message}`;
    }
  }
  async function pay(claim) {
    const w = await wallet();
    if (w.address.toLowerCase() !== owner.toLowerCase()) throw new Error('Connect the registered admin wallet on Base');
    await payClaim({ w, settings, routerAbi: ROUTER_ABI, claim, fund: FIRST_PROJECT_FUND, asset: USDC, amountUnits: '5000000',
      reference: `decentcanopy:first-project:v1:8453:${claim.wallet}`, key: `decentcanopy:first-project-payment:${claim.id}`,
      storage: localStorage, status: payrollStatus, command });
  }
  async function approveProject(creator, key) {
    const w = await wallet();
    if (w.address.toLowerCase() !== owner.toLowerCase()) throw new Error('Only the Canopy steward wallet can approve projects');
    try {
      if (await approveReviewedProject({ w, config, loadFeatures: async () => (await request()).features,
        creator, key, editionLimit: UNCAPPED_EDITIONS, notice })) {
        notice(`✓ ${key} approved · the creator sees it in ✨ For You`);
        return true;
      }
    } finally {
      approval = { key: '', value: null, pending: false };
      renderJourney();
    }
    return false;
  }
  for (const root of [admin, payroll]) root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.matches('[data-first-project-draft]')) edit();
    if (button.dataset.campaignEdit) edit(campaigns().find(c => c.id === button.dataset.campaignEdit));
    if (button.matches('[data-campaign-funding]')) {
      document.getElementById('admin-fund-slug').value = FIRST_PROJECT_FUND;
      const asset = document.getElementById('admin-deposit-asset');
      asset.value = 'USDC';
      asset.dispatchEvent(new Event('change', { bubbles: true }));
      document.getElementById('admin-fund-slug').dispatchEvent(new Event('input', { bubbles: true }));
      document.getElementById('admin-deposit-amount').value = '60.00';
      document.getElementById('admin-fund-form').closest('details').open = true;
      document.getElementById('admin-fund-slug').focus();
      notice('Inspect the Canopy promotional allocation. Deposit the $60 USDC base budget and any ETH/Ommm bonus budgets shown above separately; Supporter gifts require 12 ERC-1155 copies. Nothing has been sent.');
    }
    if (button.dataset.campaignState) void guard(async () => {
      if (!confirm(`Set this offer to ${button.dataset.campaignState}? Publishing freezes its terms; no automatic funding or payout.`)) return;
      await command({ action: 'status', campaignId: button.dataset.campaignId, status: button.dataset.campaignState });
    });
    if (button.dataset.rewardAction) void guard(async () => {
      const row = button.closest('[data-reward-index]'), claimId = row.closest('[data-claim]').dataset.claim;
      const item = firstProjectRewards(state, claimId)[Number(row.dataset.rewardIndex)];
      if (!item) throw new Error('Reward not found; refresh the campaign');
      const txHash = row.querySelector('[data-reward-hash]')?.value || '';
      const reason = row.querySelector('[data-reward-reason]')?.value || '';
      const confirmNoBroadcast = row.querySelector('[data-reward-no-broadcast]')?.checked === true;
      const w = await wallet();
      const options = { state, item, w, owner, settings, routerAbi: ROUTER_ABI, command,
        storage: localStorage, status: payrollStatus, txHash, reason, confirmNoBroadcast };
      try {
        if (button.dataset.rewardAction === 'send') await sendFirstProjectReward(options);
        else if (button.dataset.rewardAction === 'reconcile') await reconcileFirstProjectReward(options);
        else if (button.dataset.rewardAction === 'release') await releaseFirstProjectReward(options);
      } finally { render(); }
    });
    if (button.dataset.claimAction) void guard(async () => {
      const row = button.closest('[data-claim]'), claim = state.claims.find(c => c.id === row.dataset.claim);
      const reason = row.querySelector('[data-review-reason]').value;
      if (button.dataset.claimAction === 'pay') return pay(claim);
      if (button.dataset.claimAction === 'reconcile') {
        const result = await command({ action: 'reconcile', claimId: claim.id, txHash: row.querySelector('[data-payment-hash]').value.trim() });
        if (result.claims.find(c => c.id === claim.id)?.status === 'paid') localStorage.removeItem(`decentcanopy:first-project-payment:${claim.id}`);
      } else if (button.dataset.claimAction === 'release') {
        await command({ action: 'release-payment-preparation', claimId: claim.id, reason,
          confirmNoBroadcast: row.querySelector('[data-no-broadcast]').checked });
        localStorage.removeItem(`decentcanopy:first-project-payment:${claim.id}`);
      } else await command({ action: 'review', claimId: claim.id, decision: button.dataset.claimAction === 'approve' ? 'approved' : 'rejected',
        reason, confirmParticipantReview: row.querySelector('[data-human-review]').checked });
    });
  });
  admin.querySelector('[data-campaign-editor]').addEventListener('submit', event => {
    event.preventDefault();
    void guard(async () => {
      const form = event.currentTarget, dates = ['startsAt', 'endsAt', 'claimDeadline'].map(key => `${form.elements[key].value}:00.000Z`);
      await command({ action: 'save', campaignId: form.dataset.campaignId || undefined,
        campaign: firstProjectDraft(...dates, { title: form.elements.title.value,
          ethReward: form.elements.ethReward.value, ommmReward: form.elements.ommmReward.value,
          supporterContract: form.elements.supporterContract.value, supporterTokenId: form.elements.supporterTokenId.value }) });
      form.hidden = true;
      notice('Saved a public, editable draft. No funding, publication or payment has occurred.');
    });
  });
  admin.querySelector('[data-campaign-editor]').addEventListener('input', event => updateRewardSummary(event.currentTarget));
  dialog.querySelector('[data-participant-form]').addEventListener('submit', event => {
    event.preventDefault();
    const form = event.currentTarget;
    void guard(async () => {
      const campaign = campaigns().find(c => c.id === form.elements.campaignId.value);
      if (!campaign) throw new Error('Choose a published offer');
      const action = event.submitter?.value;
      if (action === 'join') await command({ action: 'join', campaignId: campaign.id, acceptTerms: true, termsVersion: campaign.version });
      else await command({ action: 'claim', campaignId: campaign.id, projectKey: form.elements.projectKey.value.trim(),
        mintTxHash: form.elements.mintTxHash.value.trim(), listingId: form.elements.listingId.value.trim(),
        evidence: `Published Canopy project ${form.elements.projectKey.value.trim()}; Supporter mint and active sale listing submitted for steward review.` });
    });
  });
  dialog.querySelector('[data-open-studio]').addEventListener('click', () => {
    try { if (!window.CanopySupporterMint) throw Error('The mint cards are unavailable. Reload Canopy to try again.');
      void window.CanopySupporterMint.open(window.decentCanopyWallet?.address, dialog.querySelector('[name="projectKey"]').value.trim(),{firstProject:dialog.querySelector('[name="campaignId"]').value}); }
    catch (error) { notice(error.message); }
  });
  const refresh = () => guard(async () => {
    void loadCreators();
    try { state = await request(); }
    catch (error) { state = undefined; throw error; }
    finally { approval = { key: '', value: null, pending: false }; render(); }
    if (window.decentCanopyWallet?.address) await command({ action: 'view' });
    notice('Campaign records loaded. Review signed terms before joining; no reward is automatic.');
  });
  // ⓘ buttons reveal their short step-by-step help in place.
  for (const root of [admin, dialog, payroll]) root.addEventListener('click', event => {
    const info = event.target.closest('[data-fp-info]');
    if (!info) return;
    const panel = document.getElementById(info.getAttribute('aria-controls'));
    if (!panel) return;
    panel.hidden = !panel.hidden;
    info.setAttribute('aria-expanded', String(!panel.hidden));
  });
  dialog.querySelector('[data-fp-projects]').addEventListener('click', event => {
    const chip = event.target.closest('[data-fp-project]');
    if (!chip) return;
    dialog.querySelector('[name="projectKey"]').value = chip.dataset.fpProject;
    renderJourney();
  });
  dialog.querySelector('[data-participant-form]').addEventListener('input', () => renderJourney());
  document.querySelectorAll('[data-first-project-open]').forEach(button => button.addEventListener('click', () => { dialog.showModal(); void refresh(); }));
  for (const root of [admin, dialog, payroll]) root.querySelector('[data-campaign-refresh]').addEventListener('click', refresh);
  window.addEventListener('decentcanopy:admin-open', () => {
    if (busy || externalBusy.size) return;
    void (async () => {
      const previous = state, next = await request();
      if (previous?.viewerWallet && previous.viewerWallet === window.decentCanopyWallet?.address?.toLowerCase()) {
        const ids = new Set(next.campaigns.map(c => c.id));
        next.campaigns.push(...previous.campaigns.filter(c => !ids.has(c.id) && ['draft', 'archived'].includes(c.status)));
      }
      state = next;
      render();
    })().catch(error => { notice(error.message); console.error('[Canopy First Project Payroll]', error); });
  });
  dialog.querySelector('[data-campaign-close]').addEventListener('click', () => dialog.close());
  dialog.querySelector('[name="campaignId"]').addEventListener('change', () => void guard(async () => render()));
  // DCal hands a scheduled First Project entry to this signed editor; saving still requires the owner signature.
  window.addEventListener('decentcanopy:first-project-edit', event => {
    const { title, startsAt, endsAt, claimDeadline } = event.detail || {};
    const panel = document.getElementById('payroll-panel');
    if (!panel?.classList.contains('open')) document.getElementById('admin-tree-button')?.click();
    edit({ title, startsAt, endsAt, claimDeadline });
    notice('DCal dates loaded into an unsigned draft. Review, then sign to save; nothing is funded or published.');
  });
  window.addEventListener('decentcanopy:wallet-change', () => { state = undefined; render(); notice('Wallet changed; refresh campaign records before continuing.'); });
  const [policy, accounts, assets] = await Promise.all([json('community-rewards.json'), json('contributor-accounts.json'), json('payroll-assets.json')]);
  config = policy.firstProject; settings = assets;
  owner = accounts.contributors?.find(c => c.role === 'owner')?.walletAddress;
  if (!window.ethers.isAddress(owner) || settings.chainId !== 8453 || !window.ethers.isAddress(settings.routerAddress)) throw new Error('First Project owner/router configuration is invalid');
  render();
  mountApprovalQueue({ root: admin.querySelector('[data-approval-queue]'), minter: config?.minterAddress, collection: config?.collectionAddress,
    steward: () => owner, viewer: () => window.decentCanopyWallet?.address || '', link: canopyProjectLink,
    fetchIndex: () => json('data/decent-creators.json'),
    approve: (creator, key) => new Promise(resolve => { let ok = false; void guard(async () => { ok = await approveProject(creator, key); }).then(() => resolve(ok)); }) });
  const linkedCampaign = new URLSearchParams(location.search).get('canopyCampaign');
  const returnParams = new URLSearchParams(location.search);
  for (const key of ['projectKey', 'mintTxHash', 'listingId']) {
    const value = returnParams.get(key);
    if (value) dialog.querySelector(`[name="${key}"]`).value = value;
  }
  // Receipt links use canopyCampaign for different offer types; only First Project opens this dialog.
  if (linkedCampaign) {
    let firstProject = true;
    try { firstProject = (await request()).campaigns?.some(c => c.id === linkedCampaign && c.template === 'first-project'); }
    catch (error) { console.warn('[Canopy First Project link]', error); }
    if (firstProject) { dialog.showModal(); await refresh(); dialog.querySelector('[name="campaignId"]').value = linkedCampaign; render(); }
  }
}

if (typeof document !== 'undefined') {
  const admin = document.getElementById('first-project-admin'), dialog = document.getElementById('first-project-dialog');
  if (admin && dialog) mountFirstProject(admin, dialog).catch(error => {
    console.error('[Canopy First Project setup]', error);
    for (const root of [admin, dialog]) root.querySelector('[data-campaign-status]').textContent = error.message;
  });
}
