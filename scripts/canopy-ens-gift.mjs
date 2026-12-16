// Optional one-year .eth name gifts on Canopy referral campaigns, or straight from the steward to any wallet: the
// recipient picks a name or declines, and the steward registers it to them on Ethereum mainnet. Payouts stay on Base.
// Adapts TheJollyLaMa/DecentBusking js/profile-inbox.mjs and js/referral-campaign-editor.mjs at c3622bc
// (Apache-2.0; see scripts/vendor/busking/NOTICE).
import { walletProvider } from './canopy-wallet.mjs';
import { ENS_GIFT_PAYMENT, ENS_GRACE_PERIOD_DAYS, ensGiftCommitState, ensGiftEthText, ensGiftJournal, ensGiftMaxValueWei, ensGiftReadProvider,
  ensGiftUsdcText, normalizeEnsGiftLabel, prepareEnsGiftPlan, quoteEnsGiftName, runEnsGiftRegistration, switchInjectedChain } from './vendor/busking/ens-name-gift.mjs';

export const CANOPY_ENS_GIFT = 'canopy-ens-gift-v1';
export const ENS_GIFT_ID = 'ens-name';
export const ENS_GIFT_MIN_LENGTH = 5;
export const ENS_GIFT_DEFAULT_CAP_ETH = '0.01';
export const CANOPY_DIRECT_ENS_GIFT = 'canopy-direct-ens-gift-v1';
export const ENS_GUIDE = 'https://github.com/TheJollyLaMa/DecentCanopy/blob/main/wiki/Your-ENS-Name.md';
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

// ENSIP-15 label, availability, no premium and one-year price within the cap, read from the official ENS registrar.
// ENS prices in USDC; priceWei is its ETH value at the Chainlink ETH/USD price, which the ETH cap is checked against.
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
  return { label, name: `${label}.eth`, priceWei, priceUsdc: BigInt(q.baseUsdc) + BigInt(q.premiumUsdc) };
}
const priceText = pick => `${ensGiftUsdcText(pick.priceUsdc)} (≈ ${ensGiftEthText(pick.priceWei)}, swapped from ETH if short)`;

export const ENS_GIFT_TIP = [
  '🪪 ENS turns your wallet into a readable name, like yourname.eth',
  `✍️ Pick one name (${ENS_GIFT_MIN_LENGTH}+ characters) or say no thanks · signing is free`,
  '👀 A steward checks it, then registers it on Ethereum for one year · your wallet owns it',
  '⭐ Then, at app.ens.domains, set up a resolver, point it to your wallet and make it your primary name (small Ethereum fees you pay)',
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
      <p class="cc-meta cc-ens-links"><a href="${ENS_GUIDE}" target="_blank" rel="noopener noreferrer">📖 Make it work for you ↗</a>
        <a href="https://app.ens.domains/${encodeURIComponent(ens.name)}" target="_blank" rel="noopener noreferrer">⚙️ Set up in ENS ↗</a>
        ${TX.test(ens.registerTxHash || '') ? `<a href="https://etherscan.io/tx/${esc(ens.registerTxHash)}" target="_blank" rel="noopener noreferrer">🧾 Receipt ↗</a>` : ''}</p>`;
  } else if (status === 'declined') body = '<p class="cc-meta">🙅 Declined · no name will be registered</p>';
  const heading = award.source === 'direct' ? 'A .eth name, gifted to you' : award.source === 'grant' ? 'A .eth name, from the steward' : 'A .eth name, on us';
  const from = award.source === 'direct' ? (award.note ? `<p class="cc-ens-note">💌 ${esc(award.note)}</p>` : '') : campaign ? `<p class="cc-meta">🤝 ${esc(campaign.title)}</p>` : '';
  const infoId = `cc-ens-about-${encodeURIComponent(infoScope)}-${encodeURIComponent(campaign?.id || award.id)}-${award.wallet}`;
  const videos = [['U3c9ASm_ESk', 'ENS introduction 1', ''], ['e806JE3va0k', 'ENS introduction 2', '?start=65']];
  const about = `<div id="${esc(infoId)}" class="fp-info cc-ens-about" hidden>
    <nav class="cc-ens-links" aria-label="ENS resources">
      <a href="${ENS_GUIDE}" target="_blank" rel="noopener noreferrer">📖 Make it work for you ↗</a>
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
        <button type="button" class="toolbar-btn" data-ens-action="register" ${off}>🪪 ${status === 'chosen' ? 'Approve · register' : status === 'approved' ? 'Register' : 'Finish'}</button>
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
    <p class="payroll-description">Registered on Ethereum from your steward wallet · ENS charges USDC, bought with your ETH when short · one press, up to 4 wallet prompts. Base funds are untouched.</p>${items}` : items;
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

// Canopy signs on Base and registers .eth names on Ethereum, so a steward may press from either chain. The wallet is asked
// to switch only when needed, and a switch made from the wallet's own network menu counts just the same.
const chainNow = async win => {
  try { return Number(await walletProvider(win).request({ method: 'eth_chainId' })); }
  catch { return Number(win.decentCanopyWallet?.chainId) || 0; }
};
export async function ensureChain(win, chainId, notice = () => {}, everyMs = 1000) {
  if (await chainNow(win) === chainId) return;
  notice(`🔀 Approve “switch to ${chainId === 1 ? 'Ethereum' : 'Base'}” in your wallet…`);
  const asked = switchInjectedChain(`0x${chainId.toString(16)}`, walletProvider(win));
  asked.catch(() => {});
  let waiting = true;
  const switched = (async () => {
    while (waiting) {
      await new Promise(resolve => win.setTimeout(resolve, everyMs));
      if (waiting && await chainNow(win) === chainId) return;
    }
  })();
  try { await Promise.race([asked, switched]); } finally { waiting = false; }
}
// The shared runner switches chains through this wallet, so its switches get the same handling.
const switchAware = (win, notice) => ({
  request: args => args?.method === 'wallet_switchEthereumChain'
    ? ensureChain(win, Number(args.params?.[0]?.chainId), notice).then(() => null) : walletProvider(win).request(args),
});
export const onBase = (win, address, command, notice) => async input => {
  await ensureChain(win, 8453, notice);
  await waitForBase(win, address);
  return command(input);
};

// A campaign award by wallet, or (with no campaign) a direct gift by its own id.
export const awardIn = (state, campaignId, wallet, giftId) => {
  if (!campaignId) return { campaign: null, award: state?.ensGifts?.find(g => g.id === giftId && g.wallet === wallet) || null };
  const campaign = state?.campaigns?.find(c => c.id === campaignId);
  return { campaign, award: campaign?.ensGiftAwards?.find(a => a.wallet === wallet) || null };
};

// Commit, ETH → USDC swap, USDC approval and register gas, priced at the current max fee.
export const ENS_GIFT_GAS_RESERVE = 630000n;
const mainnetFunds = async (address, ethers) => {
  const provider = ensGiftReadProvider(ethers);
  const usdc = new ethers.Contract(ENS_GIFT_PAYMENT.usdc, ['function balanceOf(address) view returns (uint256)'], provider);
  const [balanceWei, fee, usdcUnits] = await Promise.all([provider.getBalance(address), provider.getFeeData(), usdc.balanceOf(address)]);
  return { balanceWei, feeWei: fee.maxFeePerGas ?? fee.gasPrice ?? 0n, usdcUnits };
};
const roundUpEth = wei => (wei + 10n ** 12n - 1n) / 10n ** 12n * 10n ** 12n;

// Runs before any signature, so a steward short of Ethereum ETH learns the top-up and signs nothing. USDC the wallet
// lacks is bought with ETH: its share of the price + 10% (unused ETH is refunded).
export async function assertEnsGiftFunds(address, pick, capWei, { ethers, funds = mainnetFunds, gas = ENS_GIFT_GAS_RESERVE } = {}) {
  const { balanceWei, feeWei, usdcUnits = 0n } = await funds(address, ethers);
  const priceUsdc = BigInt(pick.priceUsdc), short = priceUsdc > BigInt(usdcUnits) ? priceUsdc - BigInt(usdcUnits) : 0n;
  const swapWei = short ? BigInt(ensGiftMaxValueWei(BigInt(pick.priceWei) * short / priceUsdc, capWei)) : 0n;
  const needWei = swapWei + BigInt(gas) * BigInt(feeWei);
  if (BigInt(balanceWei) >= needWei) return;
  throw new Error(`Add ${ensGiftEthText(roundUpEth(needWei - BigInt(balanceWei)))} on Ethereum to your steward wallet, then press again · ` +
    `${pick.name} needs about ${ensGiftEthText(roundUpEth(needWei))} (${short ? `${ensGiftUsdcText(short)} bought with ETH + 10% + gas; unused ETH refunded`
      : 'gas; its USDC is already in the wallet'}) and it holds ${ensGiftEthText(balanceWei)}. Nothing was signed.`);
}

// Stewards keep Canopy open for days. Returns the live page's newer .eth gift release when this tab runs older code;
// null when current or when the check cannot run.
export async function newerEnsRelease(win, moduleUrl = import.meta.url) {
  const loaded = new URL(moduleUrl).searchParams.get('v');
  if (!loaded || typeof win.fetch !== 'function') return null;
  try {
    const page = await win.fetch(new URL(`../index.html?release=${Date.now()}`, moduleUrl), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const live = page.ok ? (await page.text()).match(/scripts\/canopy-ens-gift\.mjs\?v=([\w.-]+)/)?.[1] : null;
    return live && live !== loaded ? live : null;
  } catch { return null; }
}

// ENS keeps a commit for 24 hours, and only the browser holding its secret can register against it.
export const ENS_COMMIT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const holdsPlan = (scope, award, storage) => {
  try {
    const journal = ensGiftJournal(scope, award.wallet, storage);
    return journal.commitment === award.ensName.commitment && /^0x[0-9a-f]{64}$/i.test(journal.secret || '');
  } catch { return false; }
};

// One steward press from any registering status, from Base or Ethereum. With `proof` and the worker's ensGiftProofs, the plan
// rides on the approval and confirmed receipts are relayed unsigned: at most one Base signature, then the wallet stays on Ethereum.
export async function registerEnsGift({ win, campaignId, wallet, giftId, refresh, command, proof = null, signer, notice,
  run = runEnsGiftRegistration, quote = quoteEnsGiftName, funds, commitState = ensGiftCommitState }) {
  const snapshot = await refresh();
  let { campaign, award } = awardIn(snapshot, campaignId, wallet, giftId);
  const ens = award?.ensName;
  if (!ens || !['chosen', ...REGISTERING].includes(ens.status)) throw new Error('This .eth gift has nothing to register; ↻ refresh');
  const relay = snapshot?.features?.ensGiftProofs ? proof : null, scope = campaignId || award.id;
  const ownPlan = holdsPlan(scope, award, win.localStorage), elsewhere = ['prepared', 'committed'].includes(ens.status) && !ownPlan;
  const expiresAt = Date.parse(ens.committedAt || '') + ENS_COMMIT_MAX_AGE_MS;
  // The runner replaces another browser's plan with this press's one signature once mainnet shows its commit was never
  // sent, has expired or was made for the retired ENS controller; a live commit can only be finished where its secret is.
  if (elsewhere && await commitState(ens.commitment, { ethers: win.ethers })
    .catch(() => ens.status === 'committed' && !(Date.now() > expiresAt) ? 'active' : 'unknown') === 'active') {
    throw new Error(`${ens.name} was committed from another browser · finish it there, or press again after ` +
      `${Number.isFinite(expiresAt) ? new Date(expiresAt).toLocaleString() : 'its 24-hour ENS window'} to start over. Nothing was signed.`);
  }
  // A saved plan may face a taken name: our own registration still waiting for its receipt.
  const pick = await checkEnsGiftName(ens.label, ens, { ethers: win.ethers, quote })
    .catch(error => { if (!ownPlan) throw error; return null; });
  const capWei = ens.maxValueWei || ens.capUnits, admin = await signer(), signed = onBase(win, admin.address, command, notice);
  if (pick) await assertEnsGiftFunds(admin.address, pick, capWei, { ethers: win.ethers, funds });
  notice(`✍️ ${ens.name} · approve each wallet prompt · ${pick ? `≈ ${priceText(pick)}` : `up to ${ensGiftEthText(capWei)}`} + gas on Ethereum…`);
  const step = async input => {
    ({ campaign, award } = awardIn(await signed({ ...input, ...(campaignId ? { campaignId } : {}), giftId: award.id, wallet: award.wallet }),
      campaignId, wallet, giftId));
    return award?.ensName?.status;
  };
  if (ens.status === 'chosen') {
    const commitment = relay ? prepareEnsGiftPlan({ scope, label: ens.label, owner: award.wallet, ethers: win.ethers, storage: win.localStorage }) : '';
    if (!['approved', 'prepared'].includes(await step({ action: 'approve-ens-name', ...(commitment ? { commitment } : {}) }))) {
      throw new Error('Approval was not recorded; ↻ refresh');
    }
  }
  let result;
  try {
    result = await run({ campaign, award, adminAddress: admin.address, onStatus: notice, proof: relay, command: signed,
      ethers: win.ethers, ethereum: switchAware(win, notice), storage: win.localStorage });
  } catch (error) {
    // Declining the switch back to Base must not hide a name that is already registered and recorded.
    const done = awardIn(await refresh().catch(() => null), campaignId, wallet, giftId).award?.ensName;
    if (done?.status !== 'delivered') throw error;
    return { registerTxHash: done.registerTxHash };
  }
  await waitForBase(win, admin.address, 10000).catch(() => {});
  return result;
}

// The steward's direct gift form. A blank name is offered for them to pick in ✨ For You; a typed name is checked,
// gifted together with its registration plan and registered in the same press.
export async function giftEnsName({ win, recipient, who, capUnits, label, note, refresh, command, proof = null, signer, notice,
  quote = quoteEnsGiftName, funds, run }) {
  const admin = await signer(), signed = onBase(win, admin.address, command, notice);
  const pick = label ? await checkEnsGiftName(label, { capUnits, minLength: ENS_GIFT_MIN_LENGTH }, { ethers: win.ethers, quote }) : null;
  if (pick) await assertEnsGiftFunds(admin.address, pick, capUnits, { ethers: win.ethers, funds });
  const snapshot = await refresh();
  if (!pick) {
    await signed({ action: 'grant-ens-name', wallet: recipient, capUnits, ...(note ? { note } : {}) });
    notice(`🎁 Gift offered · ${who} picks a name in ✨ For You.`);
    return 'offered';
  }
  const planned = Boolean(snapshot?.features?.ensGiftProofs && proof);
  const giftId = planned ? `ens-${win.ethers.hexlify(win.ethers.randomBytes(8)).slice(2)}` : '';
  const commitment = planned ? prepareEnsGiftPlan({ scope: giftId, label: pick.label, owner: recipient, ethers: win.ethers, storage: win.localStorage }) : '';
  notice(`✍️ ${pick.name} · approve each wallet prompt · ≈ ${priceText(pick)} + gas on Ethereum…`);
  const granted = await signed({ action: 'grant-ens-name', wallet: recipient, capUnits, label: pick.label, ...(note ? { note } : {}),
    ...(planned ? { giftId, commitment } : {}) });
  const gift = granted?.ensGifts?.find(g => g.wallet === recipient && (!planned || g.id === giftId) && ['approved', 'prepared'].includes(g.ensName.status));
  if (!gift) throw new Error(`${pick.name} was gifted but not approved; ↻ refresh and press its 🪪 button below.`);
  let done;
  try {
    done = await registerEnsGift({ win, wallet: recipient, giftId: gift.id, refresh, command, proof, signer, notice, quote, funds, run });
  } catch (error) {
    throw new Error(`${pick.name} is gifted · registration stopped: ${error.shortMessage || error.message} · press its 🪪 button below to finish.`, { cause: error });
  }
  if (done) { await refresh(); notice(`✅ ${pick.name} registered · ${who} owns it now.`); }
  return done;
}
