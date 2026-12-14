// Optional one-year .eth name gifts on Canopy referral campaigns, or straight from the steward to any wallet: the
// recipient picks a name or declines, and the steward registers it to them on Ethereum mainnet. Payouts stay on Base.
// Adapts TheJollyLaMa/DecentBusking js/profile-inbox.mjs and js/referral-campaign-editor.mjs at c3622bc
// (Apache-2.0; see scripts/vendor/busking/NOTICE).
import { ENS_GRACE_PERIOD_DAYS, ensGiftEthText, ensGiftMaxValueWei, ensGiftReadProvider, normalizeEnsGiftLabel, quoteEnsGiftName,
  runEnsGiftRegistration } from './vendor/busking/ens-name-gift.mjs';

export const CANOPY_ENS_GIFT = 'canopy-ens-gift-v1';
export const ENS_GIFT_ID = 'ens-name';
export const ENS_GIFT_MIN_LENGTH = 5;
export const ENS_GIFT_DEFAULT_CAP_ETH = '0.01';
export const CANOPY_DIRECT_ENS_GIFT = 'canopy-direct-ens-gift-v1';
export const ensGiftReady = features => features?.canopyEnsGift === CANOPY_ENS_GIFT;
export const directGiftReady = features => features?.canopyDirectEnsGift === CANOPY_DIRECT_ENS_GIFT;
export { ensGiftEthText };
const lower = value => String(value || '').toLowerCase();
const TX = /^0x[0-9a-f]{64}$/i;
const REGISTERING = ['approved', 'prepared', 'committed'];
export const ENS_STATUS = Object.freeze({
  owed: ['🪪', 'Pick a name'], chosen: ['👀', 'Steward review'], approved: ['⏳', 'Registering soon'],
  prepared: ['⏳', 'Registering'], committed: ['⏳', 'Registering'], delivered: ['✅', 'Yours'], declined: ['🙅', 'Declined'],
});

// The wallet's recorded award, or an unrecorded owed one while the offer includes names and the wallet earned #79 from it.
export function ensGiftFor(campaign, wallet) {
  const me = lower(wallet);
  if (!me || !campaign) return null;
  const award = (campaign.ensGiftAwards || []).find(a => a.wallet === me);
  if (award) return award;
  if (!campaign.ensNameGift || !campaign.supporterToken?.eligibleWallets?.includes(me)) return null;
  return { id: ENS_GIFT_ID, wallet: me, source: 'basket', ensName: { ...campaign.ensNameGift, status: 'owed', history: [] } };
}

// Steward list: every recorded award plus #79 recipients who have not answered yet. Direct gifts have no campaign.
export function ensGiftRows(campaigns, direct = []) {
  return [...(campaigns || []).flatMap(campaign => {
    const awards = campaign.ensGiftAwards || [];
    const waiting = campaign.ensNameGift ? (campaign.supporterToken?.eligibleWallets || [])
      .filter(w => !awards.some(a => a.wallet === w)).map(w => ensGiftFor(campaign, w)) : [];
    return [...awards, ...waiting].map(award => ({ campaign, award }));
  }), ...(direct || []).map(award => ({ campaign: null, award }))];
}

// Every .eth gift waiting for or already given to this wallet: referral campaign awards, then steward gifts.
export function myEnsGifts(state, campaigns, wallet) {
  const me = lower(wallet);
  if (!me) return [];
  // Archived campaigns accept no more answers, so only a name already registered stays listed.
  const fromCampaigns = ensGiftReady(state?.features) ? (campaigns || []).filter(c => c.status !== 'draft')
    .map(campaign => ({ campaign, award: ensGiftFor(campaign, me) }))
    .filter(row => row.award && (row.campaign.status !== 'archived' || row.award.ensName.status === 'delivered')) : [];
  const direct = directGiftReady(state?.features) ? (state?.ensGifts || []).filter(gift => gift.wallet === me)
    .map(award => ({ campaign: null, award })) : [];
  return [...fromCampaigns, ...direct];
}
// A gift is announced again whenever its status changes (offered, registering, yours).
export const ensGiftKey = ({ campaign, award }) => `${campaign?.id || 'direct'}:${award.id}:${award.wallet}:${award.ensName.status}`;
export const ensGiftNeedsAnswer = ({ award }) => award.ensName.status === 'owed';

// ENSIP-15 label, availability, no premium and one-year price within the cap, read from the official controller.
export async function checkEnsGiftName(input, ensName, { ethers, quote = quoteEnsGiftName } = {}) {
  if (typeof ethers?.ensNormalize !== 'function') throw new Error('ENS name check is unavailable; reload the page');
  const label = normalizeEnsGiftLabel(input, ensName.minLength || ENS_GIFT_MIN_LENGTH, ethers.ensNormalize);
  const q = await quote(label, { ethers });
  const priceWei = BigInt(q.baseWei) + BigInt(q.premiumWei);
  if (!q.available) throw new Error(`${label}.eth is taken · try another`);
  if (BigInt(q.premiumWei) > 0n) throw new Error(`${label}.eth has a premium price · try another`);
  if (priceWei > BigInt(ensName.capUnits)) {
    throw new Error(`${label}.eth costs ${ensGiftEthText(priceWei)} a year · above the ${ensGiftEthText(ensName.capUnits)} gift`);
  }
  return { label, name: `${label}.eth`, priceWei };
}

export const ENS_GIFT_TIP = [
  '🪪 ENS turns your wallet into a readable name, like yourname.eth',
  `✍️ Pick one name (${ENS_GIFT_MIN_LENGTH}+ characters) or say no thanks · signing is free`,
  '👀 A steward checks it, then registers it on Ethereum for one year · your wallet owns it',
  '⭐ Then set it as your primary name at app.ens.domains (a small Ethereum fee you pay)',
  `🔁 Renew any time before it expires · ${ENS_GRACE_PERIOD_DAYS}-day grace period after`,
  '🌳 DecentCanopy never holds or controls your name',
];

export function ensGiftCardHtml(campaign, award, { esc, infoScope = 'campaign' }) {
  const ens = award.ensName, status = ens.status, [icon, label] = ENS_STATUS[status] || ['🪪', status];
  const rejected = status === 'owed' ? (ens.history || []).filter(h => h.action === 'rejected').at(-1) : null;
  let body = '';
  if (['owed', 'chosen'].includes(status)) {
    body = `<div class="cc-row"><label class="fp-compact cc-ens-name">🪪<span class="sr-only">Your .eth name</span>
        <input data-cc-ens-label maxlength="70" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="yourname" value="${esc(ens.label || '')}"></label>
        <span class="cc-ens-tld">.eth</span><button type="button" class="fp-icon-btn" data-cc-ens-check aria-label="Check the name and price">🔎</button></div>
      <div class="cc-row"><button type="button" class="toolbar-btn" data-cc-ens-choose>✍️ ${status === 'chosen' ? 'Change name' : 'Choose'}</button>
        <button type="button" class="toolbar-btn cc-ens-decline" data-cc-ens-decline>🙅 No thanks</button></div>
      <p class="cc-meta" data-cc-ens-quote role="status" aria-live="polite">${status === 'chosen' ? `👀 ${esc(ens.name)} · waiting for the steward` : ''}</p>
      ${rejected ? `<p class="cc-warn">↻ Pick another name · ${esc(rejected.reason)}</p>` : ''}`;
  } else if (REGISTERING.includes(status)) {
    body = `<p class="cc-meta">⏳ <strong>${esc(ens.name)}</strong> · the steward is registering it · nothing for you to sign</p>`;
  } else if (status === 'delivered') {
    const until = ens.expiresAt ? new Date(ens.expiresAt).toISOString().slice(0, 10) : '';
    body = `<p class="cc-meta">✅ <strong>${esc(ens.name)}</strong> is yours${until ? ` until ${esc(until)}` : ''}</p>
      <p class="cc-meta cc-ens-links"><a href="https://app.ens.domains/${encodeURIComponent(ens.name)}" target="_blank" rel="noopener noreferrer">⭐ Set as primary ↗</a>
        ${TX.test(ens.registerTxHash || '') ? `<a href="https://etherscan.io/tx/${esc(ens.registerTxHash)}" target="_blank" rel="noopener noreferrer">🧾 Receipt ↗</a>` : ''}</p>`;
  } else if (status === 'declined') body = '<p class="cc-meta">🙅 Declined · no name will be registered</p>';
  const heading = award.source === 'direct' ? 'A .eth name, gifted to you' : award.source === 'grant' ? 'A .eth name, from the steward' : 'A .eth name, on us';
  const from = award.source === 'direct' ? (award.note ? `<p class="cc-ens-note">💌 ${esc(award.note)}</p>` : '') : campaign ? `<p class="cc-meta">🤝 ${esc(campaign.title)}</p>` : '';
  const infoId = `cc-ens-about-${encodeURIComponent(infoScope)}-${encodeURIComponent(campaign?.id || award.id)}-${award.wallet}`;
  const videos = [['U3c9ASm_ESk', 'ENS introduction 1', ''], ['e806JE3va0k', 'ENS introduction 2', '?start=65']];
  const about = `<div id="${esc(infoId)}" class="fp-info cc-ens-about" hidden>
    <nav class="cc-ens-links" aria-label="ENS resources">
      <a href="https://ens.domains/" target="_blank" rel="noopener noreferrer">🪪 ENS homepage ↗</a>
      <a href="https://app.ens.domains/" target="_blank" rel="noopener noreferrer">⭐ ENS dashboard ↗</a>
    </nav>
    <p>🪪 Your name, your wallet · set your primary name, add your profile and keep your name renewed in the ENS dashboard.</p>
    <div class="cc-ens-videos">${videos.map(([id, title, start]) => `<figure>
      <iframe data-cc-ens-video-src="https://www.youtube-nocookie.com/embed/${id}${start}" title="${title}" loading="lazy"
        referrerpolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>
      <figcaption><a href="https://www.youtube.com/watch?v=${id}${start ? '&amp;t=65s' : ''}" target="_blank" rel="noopener noreferrer">▶ ${title} · watch on YouTube ↗</a></figcaption>
    </figure>`).join('')}</div>
    ${ENS_GIFT_TIP.map(line => `<p>${esc(line)}</p>`).join('')}
  </div>`;
  return `<section class="cc-ens" data-cc-ens="${esc(campaign?.id || '')}" data-cc-ens-gift="${esc(award.id)}" data-status="${esc(status)}">
    <header class="cc-ens-head"><span class="cc-ens-icon" aria-hidden="true">🪪</span><strong>${heading}</strong>
      <span class="cc-badge" data-status="${esc(status)}">${icon} ${esc(label)}</span>
      <button type="button" class="fp-icon-btn" data-cc-info aria-controls="${esc(infoId)}" aria-expanded="false" aria-label="About the .eth name gift">ⓘ</button></header>${about}${from}${body}</section>`;
}

export function ensAdminHtml(rows, { esc, person, isOwner, heading = true }) {
  if (!rows.length) return '';
  const items = rows.map(({ campaign, award }) => {
    const ens = award.ensName, status = ens.status, [icon, label] = ENS_STATUS[status] || ['🪪', status];
    const off = isOwner ? '' : 'disabled', panelId = `cc-ens-${encodeURIComponent(campaign?.id || award.id)}-${award.wallet}`;
    const cancel = !campaign && ['owed', 'chosen', 'approved'].includes(status)
      ? `<button type="button" class="toolbar-btn" data-ens-action="cancel" ${off}>✕ Cancel gift</button>` : '';
    const recovery = ['prepared', 'committed'].includes(status);
    const actions = status === 'chosen' || REGISTERING.includes(status) ? `<div class="cc-row">
        <button type="button" class="toolbar-btn" data-ens-action="register" ${off}>🪪 ${status === 'chosen' ? 'Approve · register' : status === 'approved' ? 'Register' : 'Resume'}</button>
        ${['chosen', 'approved'].includes(status) ? `<button type="button" class="toolbar-btn" data-ens-action="reject" ${off}>↻ Ask for another</button>` : ''}${cancel}
        ${recovery ? `<button type="button" class="fp-icon-btn" data-cc-info aria-controls="${panelId}" aria-expanded="false" aria-label="Receipt and recovery for ${esc(ens.name)}">ⓘ</button>` : ''}</div>
      ${recovery ? `<div id="${panelId}" class="fp-info cc-recovery" hidden>
        <label class="fp-compact">🧾<span class="sr-only">Ethereum transaction hash</span><input data-ens-hash maxlength="66" placeholder="${status === 'prepared' ? 'commit' : 'register'} tx 0x…"></label>
        <button type="button" class="toolbar-btn" data-ens-action="${status === 'prepared' ? 'commit' : 'registration'}" ${off}>🔎 Check receipt</button>
        <button type="button" class="toolbar-btn" data-ens-action="reset" ${off}>↺ Reset unsent or expired commit</button></div>` : ''}` : '';
    const delivered = status === 'delivered' ? `<p class="cc-meta">✅ until ${esc(String(ens.expiresAt || '').slice(0, 10))}${TX.test(ens.registerTxHash || '')
      ? ` · <a href="https://etherscan.io/tx/${esc(ens.registerTxHash)}" target="_blank" rel="noopener noreferrer">Etherscan ↗</a>` : ''}</p>` : '';
    return `<article class="cc-claim cc-ens-row" data-cc-ens-admin="${esc(campaign?.id || '')}|${esc(award.wallet)}|${esc(award.id)}">
      <header class="cc-card-head"><span class="cc-kind" aria-hidden="true">🪪</span>${person(award.wallet)}
        <span class="cc-badge" data-status="${esc(status)}">${icon} ${esc(label)}</span>${ens.name ? `<span class="cc-amount">${esc(ens.name)}</span>` : ''}</header>
      <p class="cc-meta">${campaign ? `${esc(campaign.title)} · ${award.source === 'grant' ? '🎁 steward gift' : '✦ #79 gift'}` : `🎁 direct gift${award.note ? ` · 💌 ${esc(award.note)}` : ''}`} · up to ${esc(ensGiftEthText(ens.capUnits))} · Ethereum</p>
      ${status === 'owed' ? `<div class="cc-row"><p class="fp-muted">⏳ Waiting for their pick</p>${cancel}</div>` : ''}${actions}${delivered}
    </article>`;
  }).join('');
  return heading ? `<h4 class="cc-ens-title">🪪 .eth name gifts</h4>
    <p class="payroll-description">Registered on Ethereum from your steward wallet: two transactions, about a minute apart. Base funds are untouched.</p>${items}` : items;
}

// The header republishes the wallet after each chain switch; Canopy commands sign only on Base.
export async function waitForBase(win, address, timeoutMs = 60000) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const w = win.decentCanopyWallet;
    if (w?.chainId === 8453 && lower(w.address) === lower(address)) return;
    if (Date.now() > until) throw new Error('Switch your wallet back to Base to record this ENS step');
    await new Promise(resolve => win.setTimeout(resolve, 250));
  }
}

// A campaign award by wallet, or (with no campaign) a direct gift by its own id.
export const awardIn = (state, campaignId, wallet, giftId) => {
  if (!campaignId) return { campaign: null, award: state?.ensGifts?.find(g => g.id === giftId && g.wallet === wallet) || null };
  const campaign = state?.campaigns?.find(c => c.id === campaignId);
  return { campaign, award: campaign?.ensGiftAwards?.find(a => a.wallet === wallet) || null };
};

// Commit plus register gas, priced at the current max fee.
export const ENS_GIFT_GAS_RESERVE = 400000n;
const mainnetFunds = async (address, ethers) => {
  const provider = ensGiftReadProvider(ethers);
  const [balanceWei, fee] = await Promise.all([provider.getBalance(address), provider.getFeeData()]);
  return { balanceWei, feeWei: fee.maxFeePerGas ?? fee.gasPrice ?? 0n };
};
const roundUpEth = wei => (wei + 10n ** 12n - 1n) / 10n ** 12n * 10n ** 12n;

// Runs before any signature, so a steward short of Ethereum ETH learns the top-up and signs nothing.
export async function assertEnsGiftFunds(address, pick, capWei, { ethers, funds = mainnetFunds } = {}) {
  const { balanceWei, feeWei } = await funds(address, ethers);
  const needWei = BigInt(ensGiftMaxValueWei(pick.priceWei, capWei)) + ENS_GIFT_GAS_RESERVE * BigInt(feeWei);
  if (BigInt(balanceWei) >= needWei) return;
  throw new Error(`Add ${ensGiftEthText(roundUpEth(needWei - BigInt(balanceWei)))} on Ethereum to your steward wallet, then press again · ` +
    `${pick.name} needs about ${ensGiftEthText(roundUpEth(needWei))} (price + 10% + gas; excess refunded) and it holds ${ensGiftEthText(balanceWei)}. Nothing was signed.`);
}

// One steward action: approve a chosen name if needed, then commit, wait and register on mainnet.
// `confirmed` skips the prompt when the caller already confirmed this exact registration.
export async function registerEnsGift({ win, campaignId, wallet, giftId, refresh, command, signer, notice, confirmed = false,
  run = runEnsGiftRegistration, quote = quoteEnsGiftName, funds }) {
  let { campaign, award } = awardIn(await refresh(), campaignId, wallet, giftId);
  const ens = award?.ensName;
  if (!ens || !['chosen', ...REGISTERING].includes(ens.status)) throw new Error('This .eth gift has nothing to register; ↻ refresh');
  const pick = ['chosen', 'approved'].includes(ens.status) ? await checkEnsGiftName(ens.label, ens, { ethers: win.ethers, quote }) : null;
  const admin = await signer();
  if (pick) await assertEnsGiftFunds(admin.address, pick, ens.maxValueWei || ens.capUnits, { ethers: win.ethers, funds });
  const cost = pick ? `≈ ${ensGiftEthText(pick.priceWei)}` : `up to ${ensGiftEthText(ens.maxValueWei || ens.capUnits)}`;
  if (!confirmed && !win.confirm(`${ens.status === 'approved' || ens.status === 'chosen' ? 'Register' : 'Resume registering'} ${ens.name} to ${wallet} for one year?\n` +
    `Your wallet switches to Ethereum for two transactions about a minute apart: commit, then register (${cost} + gas; excess refunded).\n` +
    'It returns to Base to record each step.')) return null;
  if (ens.status === 'chosen') {
    ({ campaign, award } = awardIn(await command({ action: 'approve-ens-name', ...(campaignId ? { campaignId } : {}), giftId: award.id, wallet }),
      campaignId, wallet, giftId));
    if (award?.ensName?.status !== 'approved') throw new Error('Approval was not recorded; ↻ refresh');
  }
  const result = await run({ campaign, award, adminAddress: admin.address, onStatus: notice,
    command: async input => { await waitForBase(win, admin.address); return command(input); },
    ethers: win.ethers, ethereum: win.ethereum, storage: win.localStorage });
  await waitForBase(win, admin.address);
  return result;
}

// The steward's direct gift form. A blank name is offered for them to pick in ✨ For You; a typed name is checked,
// confirmed once, gifted and registered in the same press.
export async function giftEnsName({ win, recipient, who, capUnits, label, note, refresh, command, signer, notice,
  quote = quoteEnsGiftName, funds, run }) {
  const pick = label ? await checkEnsGiftName(label, { capUnits, minLength: ENS_GIFT_MIN_LENGTH }, { ethers: win.ethers, quote }) : null;
  if (pick) await assertEnsGiftFunds((await signer()).address, pick, capUnits, { ethers: win.ethers, funds });
  if (!win.confirm(pick
    ? `Gift ${pick.name} to ${who} and register it now, for one year?\nApprove each wallet prompt: free Base signatures record each step, ` +
      `and two Ethereum transactions about a minute apart pay ≈ ${ensGiftEthText(pick.priceWei)} + gas (excess refunded).`
    : `Gift a .eth name they pick to ${who}?\nOne year, up to ${ensGiftEthText(capUnits)}, paid on Ethereum from your steward wallet when you press 🪪 Register.`)) return null;
  await refresh();
  const granted = await command({ action: 'grant-ens-name', wallet: recipient, capUnits, ...(pick ? { label: pick.label } : {}), ...(note ? { note } : {}) });
  if (!pick) { notice('🎁 Gift offered · they pick a name in ✨ For You.'); return 'offered'; }
  const gift = granted?.ensGifts?.find(g => g.wallet === recipient && g.ensName.status === 'approved');
  if (!gift) throw new Error(`${pick.name} was gifted but not approved; ↻ refresh and press 🪪 Register below.`);
  let done;
  try {
    done = await registerEnsGift({ win, wallet: recipient, giftId: gift.id, refresh, command, signer, notice, confirmed: true, quote, funds, run });
  } catch (error) {
    throw new Error(`${pick.name} is gifted · registration stopped: ${error.shortMessage || error.message} · press 🪪 Register below to finish.`, { cause: error });
  }
  if (done) { await refresh(); notice(`✅ ${pick.name} registered · ${who} owns it now.`); }
  return done;
}
