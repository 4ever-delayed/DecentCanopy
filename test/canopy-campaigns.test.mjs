import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import {
  canopyCampaignPayload, campaignEditorValues, workerReady, fundAvailability, campaignNextStep, referralLink, parseReferralParams,
  claimPaymentReference, canopyCampaignEntries, isCanopyCampaign,
} from '../scripts/canopy-campaign-rules.mjs';
import { heldSupporters, savedDraftId } from '../scripts/canopy-campaign-editor.mjs';
import {
  campaignPhase, claimsOpen, canopyCampaigns, referralProgress, referralInvite, recordedInviter, pinnerProgress, claimEvidence,
  storedInvite, rememberInvite, resolveInvite, landingInvite, homepageInvite, linkedReferralInvite, referralWalletTarget, INVITE_KEY,
} from '../scripts/canopy-campaigns.mjs';
import { inviteChoices, inviterCardMode, inviteePath, canCloseInviter, inviterInfoLines } from '../scripts/canopy-inviter-card.mjs';
import { canopyPayrollClaims, canopyPayrollActions } from '../scripts/campaign-payroll.mjs';
import { CANOPY_GIFT, splitReferralPayload, splitCoverage, referralPrizes } from '../scripts/canopy-referral-plan.mjs';
import { campaignRewards, rewardSupported } from '../scripts/first-project-settlement.mjs';
import { CANOPY_DIRECT_ENS_GIFT, CANOPY_ENS_GIFT, ENS_COMMIT_MAX_AGE_MS, ENS_GUIDE, checkEnsGiftName, ensAdminHtml, ensGiftCardHtml, ensGiftFor, ensGiftKey, ensGiftRows,
  ensureChain, giftEnsName, myEnsGifts, registerEnsGift } from '../scripts/canopy-ens-gift.mjs';
import { ethers } from '../relay/node_modules/ethers/lib.esm/index.js';
import { personHtml, walletHtml } from '../scripts/wallet-display.mjs';

const A = '0x' + 'a1'.repeat(20), B = '0x' + 'b2'.repeat(20), C = '0x' + 'c3'.repeat(20), D = '0x' + 'd4'.repeat(20);
const TX = '0x' + 'ef'.repeat(32);
const NOW = Date.parse('2026-11-10T12:00:00.000Z');
const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = String(v); }, removeItem(k) { delete this.data[k]; } });
const pinnerValues = (over = {}) => ({ template: 'pinner', title: 'Hold the Canopy', startsAt: '2026-11-02T05:00:00.000Z',
  endsAt: '2026-11-09T05:00:00.000Z', claimDeadline: '2026-11-16T05:00:00.000Z', qualifyingDays: 6, maxAwards: 1,
  asset: 'eth', rewardUnits: '30000000000000', extras: {}, supporter: null, ...over });
const offer = (template, over = {}) => ({ id: `${template}-1`, application: 'decentcanopy', template, status: 'published',
  qualificationVersion: template === 'pinner' ? 'pinner-eth-v2' : 'canopy-supporter-referral-v1',
  fund: template === 'pinner' ? 'dcanopy-pinners' : 'dcanopy-referral', title: template, asset: 'eth', rewardUnits: '30000000000000',
  maxAwards: 2, remainingAwards: 2, qualifyingDays: 3, version: 'terms-v1',
  startsAt: '2026-11-02T05:00:00.000Z', endsAt: '2026-11-20T05:00:00.000Z', claimDeadline: '2026-11-27T05:00:00.000Z', ...over });

test('Canopy Payroll selects its own claims, preserves approvals and follows unresolved bonuses after base payment', () => {
  const pinner = offer('pinner', { supporterRewards: [], extraRewards: [{ asset: 'usdc', rewardUnits: '50000' }],
    bonusAwards: [{ id: 'usdc-p1', kind: 'pinner-bonus', claimId: 'p1', wallet: A, asset: 'usdc', amountUnits: '50000', status: 'approved' }] });
  const first = { ...offer('pinner', { id: 'fp' }), template: 'first-project', qualificationVersion: 'canopy-first-project-v1', fund: 'decentcanopy-promotionals' };
  const state = { campaigns: [pinner, first, { ...pinner, id: 'busk', application: undefined }, { ...pinner, id: 'wrong', fund: 'dbusk-pinners' }],
    claims: [{ id: 'p1', campaignId: pinner.id, application: 'decentcanopy', wallet: A, status: 'approved' },
      { id: 'f1', campaignId: first.id, application: 'decentcanopy', wallet: B, status: 'submitted' },
      { id: 'b1', campaignId: 'busk', wallet: A, status: 'submitted' },
      { id: 'w1', campaignId: 'wrong', application: 'decentcanopy', wallet: A, status: 'approved' }] };
  assert.deepEqual(canopyPayrollClaims(state).map(({ claim }) => claim.id), ['p1', 'f1']);
  assert.deepEqual(canopyPayrollActions(state).map(({ claim }) => claim.id), ['p1', 'f1']);
  state.claims[0].status = 'paid';
  assert.equal(canopyPayrollActions(state).length, 2, 'base payment does not hide an owed bonus');
  pinner.bonusAwards[0].status = 'paid';
  assert.deepEqual(canopyPayrollActions(state).map(({ claim }) => claim.id), ['f1']);
});

test('pinner and referral payloads carry the Canopy fund, worker version and generated terms', () => {
  const pinner = canopyCampaignPayload(pinnerValues({ extras: { ommm: '1000000000000000000', usdc: '50000' } }));
  assert.equal(pinner.fund, 'dcanopy-pinners');
  assert.equal(pinner.qualificationVersion, 'pinner-eth-v2');
  assert.equal(pinner.qualifyingDays, 6);
  assert.equal(pinner.budgetUnits, '30000000000000');
  assert.deepEqual(pinner.extraRewards.map(x => x.asset), ['usdc', 'ommm'], 'extras follow gift order');
  assert.match(pinner.terms, /dcanopy-pinners/);
  assert.ok(isCanopyCampaign({ ...pinner, id: 'x' }));
  assert.throws(() => canopyCampaignPayload(pinnerValues({ qualifyingDays: 8 })), /Required days must be 1–7/);

  const referral = canopyCampaignPayload({ ...pinnerValues({ template: 'supporter-referral', maxAwards: 3 }),
    supporter: { contract: C.toUpperCase().replace('0X', '0x'), tokenId: '75' } });
  assert.equal(referral.fund, 'dcanopy-referral');
  assert.equal(referral.qualifyingDays, undefined);
  assert.deepEqual(referral.extraRewards, [], 'an empty list clears extras the worker stored on the draft');
  assert.equal(referral.budgetUnits, '90000000000000');
  assert.deepEqual(referral.supporterRewards, [{ chainId: 8453, contract: C, tokenId: '75', quantity: 1 }]);
  assert.match(referral.terms, /dcanopy-referral/);
});

test('editor defaults to the 0.00003 ETH test reward and never starts in the past', () => {
  const values = campaignEditorValues({ template: 'pinner', startsAt: '2020-01-01T00:00:00.000Z', now: NOW });
  assert.equal(values.rewardUnits, '30000000000000');
  assert.equal(values.asset, 'eth');
  assert.ok(Date.parse(values.startsAt) >= NOW);
});

test('worker readiness checks the kind version and each chosen asset list', () => {
  const features = { canopyPinnerCampaign: 'pinner-eth-v2', supporterReferral: 'canopy-supporter-referral-v1',
    pinnerCampaignAssets: ['eth', 'usdc'], pinnerExtraRewards: ['eth', 'usdc', 'ommm'], campaignExtraRewards: ['eth', 'usdc'], campaignSupporterRewards: true };
  assert.equal(workerReady(features, pinnerValues({ extras: { ommm: '1' } })), true);
  assert.equal(workerReady({ ...features, canopyPinnerCampaign: 'pinner-eth-v1' }, pinnerValues()), false);
  assert.equal(workerReady(features, pinnerValues({ template: 'supporter-referral', extras: { ommm: '1' } })), false);
  assert.equal(workerReady(features, pinnerValues({ template: 'supporter-referral', supporter: { contract: C, tokenId: '1' } })), true);
});

test('fund availability subtracts other live campaigns and reports the shortfall', () => {
  const campaigns = [
    { id: 'live', fund: 'dcanopy-pinners', status: 'published', asset: 'eth', budgetUnits: '60', paidUnits: '20',
      extraRewards: [{ asset: 'ommm', budgetUnits: '5' }] },
    { id: 'old', fund: 'dcanopy-pinners', status: 'archived', asset: 'eth', budgetUnits: '999' },
    { id: 'self', fund: 'dcanopy-pinners', status: 'draft', asset: 'eth', budgetUnits: '30' },
  ];
  assert.deepEqual(fundAvailability({ fund: 'dcanopy-pinners', balanceUnits: '70', campaigns, campaignId: 'self', needUnits: 50n }),
    { balance: 70n, others: 40n, free: 30n, shortfall: 20n });
  assert.equal(campaignNextStep({ fund: { exists: true, active: true }, shortfallText: '0.00002 ETH' }).step, 'fund');
  assert.equal(campaignNextStep({ fund: { exists: false } }).step, 'missing');
});

test('held Supporters and saved drafts are resolved from snapshots', () => {
  const snapshot = { tokens: [
    { chainId: 8453, contract: C, tokenId: '7', name: 'Bean Supporter DNFT' },
    { chainId: 8453, contract: C, tokenId: '12', name: 'Canopy' },
    { chainId: 1, contract: C, tokenId: '9' },
  ] };
  const held = heldSupporters(snapshot, new Map([[`${C}:7`, 2n], [`${C}:12`, 1n]]));
  assert.deepEqual(held.map(t => [t.tokenId, t.name, t.balance]), [['12', 'Canopy', '1'], ['7', 'Bean', '2']]);
  const payload = canopyCampaignPayload(pinnerValues());
  const drafts = [
    { id: 'older', status: 'draft', ...payload, createdAt: '2026-11-01T00:00:00Z' },
    { id: 'newer', status: 'draft', ...payload, startsAt: '2026-11-02T05:00:00Z', createdAt: '2026-11-01T01:00:00Z' },
    { id: 'live', status: 'published', ...payload, createdAt: '2026-11-01T02:00:00Z' },
  ];
  assert.equal(savedDraftId(drafts, payload), 'newer');
});

test('campaign phases follow the worker windows and claim deadline', () => {
  const c = offer('pinner');
  assert.equal(campaignPhase(c, Date.parse('2026-11-01T00:00:00Z')), 'upcoming');
  assert.equal(campaignPhase(c, NOW), 'open');
  assert.equal(campaignPhase(c, Date.parse('2026-11-21T00:00:00Z')), 'claims');
  assert.equal(campaignPhase({ ...c, status: 'closed' }, NOW), 'claims');
  assert.equal(campaignPhase(c, Date.parse('2026-11-28T00:00:00Z')), 'ended');
  assert.equal(campaignPhase({ ...c, status: 'paused' }, NOW), 'paused');
  assert.equal(claimsOpen({ ...c, status: 'paused' }, NOW), true);
  assert.equal(claimsOpen({ ...c, status: 'draft' }, NOW), false);
  assert.equal(claimsOpen({ ...c, status: 'paused' }, Date.parse('2026-11-28T00:00:00Z')), false, 'deadline still applies when paused');
  assert.deepEqual(canopyCampaigns({ campaigns: [c, { ...c, id: 'fp', template: 'first-project' }] }).map(x => x.id), ['pinner-1']);
});

test('referral progress separates referees, referrers and held rewards', () => {
  const state = {
    members: [
      { campaignId: 'supporter-referral-1', wallet: A, referrer: '', joinedAt: '2026-11-03T00:00:00Z' },
      { campaignId: 'supporter-referral-1', wallet: B, referrer: A, joinedAt: '2026-11-04T00:00:00Z' },
      { campaignId: 'supporter-referral-1', wallet: C, referrer: A, joinedAt: '2026-11-05T00:00:00Z' },
    ],
    claims: [{ id: 'k1', campaignId: 'supporter-referral-1', wallet: A, subjectWallet: B, status: 'approved' }],
  };
  const referrer = referralProgress(state, 'supporter-referral-1', A.toUpperCase().replace('0X', '0x'));
  assert.equal(referrer.role, 'referrer');
  assert.deepEqual(referrer.referred.map(r => [r.wallet, r.claim?.id || null]), [[B, 'k1'], [C, null]]);
  assert.equal(referrer.earned, 1);
  const referee = referralProgress(state, 'supporter-referral-1', C);
  assert.deepEqual([referee.role, referee.referrer, referee.eligibleReferee], ['referee', A, true]);
  assert.equal(referralProgress(state, 'supporter-referral-1', B).eligibleReferee, false, 'one claim per referred creator');
  assert.equal(referralProgress(state, 'supporter-referral-1', D).role, 'none');
});

test('referral invites explain worker join rules before anyone signs', () => {
  const c = offer('supporter-referral');
  const state = { campaigns: [c], members: [{ campaignId: c.id, wallet: A, referrer: '' }, { campaignId: 'pinner-1', wallet: C, referrer: '' }],
    inviters: [{ wallet: D, referrer: B }] };
  const invite = { campaignId: c.id, referrer: A };
  assert.equal(referralInvite(state, invite, B, NOW).problem, '');
  assert.equal(referralInvite(state, invite, '', NOW).problem, '', 'disconnected visitors still see who invited them');
  assert.match(referralInvite(state, invite, A, NOW).problem, /own link/);
  assert.match(referralInvite(state, invite, C, NOW).problem, /new to Canopy/);
  assert.match(referralInvite(state, { campaignId: c.id, referrer: B }, D, NOW).problem, /has not joined/);
  assert.match(referralInvite({ ...state, members: [...state.members, { campaignId: c.id, wallet: B, referrer: '' }] },
    { campaignId: c.id, referrer: A }, D, NOW).problem, /different inviter/);
  assert.match(referralInvite(state, invite, B, Date.parse('2026-11-21T00:00:00Z')).problem, /joining is closed/);
  assert.match(referralInvite(state, { campaignId: 'missing', referrer: A }, B, NOW).problem, /not live/);
  assert.equal(referralInvite(state, null, B, NOW), null);
});

test('inviter card chips list the offer’s referrers with the link’s referrer first', () => {
  const c = offer('supporter-referral');
  const state = { campaigns: [c, offer('pinner')], members: [
    { campaignId: c.id, wallet: A, referrer: '', joinedAt: '2026-11-03T00:00:00Z' },
    { campaignId: c.id, wallet: B, referrer: '', joinedAt: '2026-11-04T00:00:00Z' },
    { campaignId: c.id, wallet: C, referrer: A, joinedAt: '2026-11-05T00:00:00Z' },
    { campaignId: 'pinner-1', wallet: D, referrer: '', joinedAt: '2026-11-01T00:00:00Z' },
  ] };
  assert.deepEqual(inviteChoices(state, { campaignId: c.id, referrer: B.toUpperCase().replace('0X', '0x') }, '', NOW), [B, A]);
  assert.deepEqual(inviteChoices(state, { campaignId: c.id, referrer: A }, A, NOW), [B], 'never the viewer');
  assert.deepEqual(inviteChoices(state, { campaignId: c.id, referrer: A }, A, NOW, { includeSelf: true }), [A, B], 'a referrer previews their own chip');
  assert.deepEqual(inviteChoices(state, { campaignId: c.id, referrer: C }, '', NOW), [C, A, B], 'a referee may share their own link');
  assert.deepEqual(inviteChoices(state, { campaignId: c.id, referrer: D }, '', NOW), [A, B], 'other offers’ members are not chips');
  assert.deepEqual(inviteChoices(state, { campaignId: c.id, referrer: A }, '', Date.parse('2026-11-21T00:00:00Z')), [], 'closed');
  assert.deepEqual(inviteChoices(state, { campaignId: 'pinner-1', referrer: D }, '', NOW), [], 'referral offers only');
  assert.deepEqual(inviteChoices(null, { campaignId: c.id, referrer: A }, '', NOW), []);
});

test('inviter card asks newcomers, shows referees their path and lets referrers preview it', () => {
  const c = offer('supporter-referral');
  const state = { campaigns: [c], members: [{ campaignId: c.id, wallet: A, referrer: '' }, { campaignId: c.id, wallet: B, referrer: A }],
    claims: [] };
  const invite = { campaignId: c.id, referrer: A };
  assert.deepEqual([D, '', B, A].map(viewer => inviterCardMode(state, invite, viewer)), ['ask', 'ask', 'path', 'preview']);
  assert.equal(inviterCardMode(state, { campaignId: c.id, referrer: D }, D), 'preview', 'opening your own link before joining');
  assert.equal(inviterCardMode(state, null, D), 'none');
  const states = (published, claim) => {
    const journey = inviteePath({ ...state, claims: claim ? [{ campaignId: c.id, wallet: A, subjectWallet: B, status: claim }] : [] },
      c.id, B, published);
    assert.equal(journey.referrer, A);
    return journey.steps.map(step => `${step.key}:${step.state}`).join(' ');
  };
  assert.equal(states(false), 'publish:current approve:todo mint:todo earn:todo');
  assert.equal(states(true), 'publish:done approve:waiting mint:current earn:todo');
  assert.equal(states(true, 'submitted'), 'publish:done approve:done mint:done earn:waiting');
  assert.equal(states(true, 'paid'), 'publish:done approve:done mint:done earn:done');
  assert.equal(states(true, 'rejected'), 'publish:done approve:waiting mint:current earn:todo', 'a rejected mint can be resubmitted');
});

test('inviter selection persists unless the offer cannot be used or it is a preview', () => {
  const ready = { state: {}, loading: false, closed: false, choices: 1, problem: '', walletAvailable: true };
  assert.equal(canCloseInviter(ready), false);
  assert.equal(canCloseInviter({ ...ready, loading: true, state: null }), false);
  for (const change of [{ preview: true }, { state: null }, { closed: true }, { choices: 0 },
    { problem: 'Already joined' }, { walletAvailable: false }]) {
    assert.equal(canCloseInviter({ ...ready, ...change }), true);
  }
});

test('inviter information reflects each offer’s reward and published terms', () => {
  const first = offer('supporter-referral', { asset: 'usdc', rewardUnits: '1250000', terms: 'First offer terms' });
  const second = offer('supporter-referral', { asset: 'eth', rewardUnits: '4000000000000000', terms: 'Different offer terms' });
  const lines = c => inviterInfoLines(c).join('\n');
  assert.match(lines(first), /1\.25 USDC/);
  assert.match(lines(first), /First offer terms/);
  assert.match(lines(second), /0\.004 ETH/);
  assert.match(lines(second), /Different offer terms/);
  assert.doesNotMatch(lines(second), /First offer terms|1\.25 USDC/);
  assert.doesNotMatch(lines(second), /Joining accepts/);
});

test('invite links survive the session and round-trip through the URL', () => {
  const link = referralLink('supporter-referral-1', A, 'https://thejollylama.github.io/DecentCanopy/?x=1#map');
  assert.equal(link, `https://thejollylama.github.io/DecentCanopy/?canopyReferral=supporter-referral-1&ref=${A}`);
  const storage = memory();
  assert.deepEqual(rememberInvite(storage, new URL(link).search), { campaignId: 'supporter-referral-1', referrer: A });
  assert.ok(storage.getItem(INVITE_KEY));
  assert.deepEqual(storedInvite(storage), { campaignId: 'supporter-referral-1', referrer: A });
  assert.equal(parseReferralParams('?canopyReferral=bad id'), null);
  storage.setItem(INVITE_KEY, '{broken');
  assert.equal(storedInvite(storage), null);
});

test('previewing a referral does not turn ordinary navigation into another invite link', () => {
  const storage = memory(), search = `?canopyReferral=ref&ref=${A}`;
  const invite = rememberInvite(storage, search);
  assert.equal(landingInvite(invite, invite, new URLSearchParams(search)), invite);
  for (const path of ['', '?canopy=agency', '?canopy=radar', '?canopyCampaign=other', '?mintTxHash=abc']) {
    assert.equal(landingInvite(rememberInvite(storage, path), storedInvite(storage), new URLSearchParams(path)), null);
  }
  assert.deepEqual(storedInvite(storage), invite);
  assert.equal(landingInvite(invite, invite, new URLSearchParams('creatorMint=abc')), null);
  assert.equal(landingInvite(invite, invite, new URLSearchParams('projectCanopy=1')), null);
});

test('ENS invite links resolve to the inviter wallet before anyone joins', async () => {
  const base = 'https://thejollylama.github.io/DecentCanopy/';
  assert.equal(referralLink('supporter-referral-1', A, base, 'TheJollyLaMa.eth'), `${base}?canopyReferral=supporter-referral-1&ref=thejollylama.eth`);
  assert.equal(referralLink('supporter-referral-1', A, base, 'not a name'), `${base}?canopyReferral=supporter-referral-1&ref=${A}`);
  assert.deepEqual(parseReferralParams('?canopyReferral=c1&ref=x.eth?y'), { campaignId: 'c1', referrer: '' });
  const storage = memory();
  const invite = rememberInvite(storage, '?canopyReferral=supporter-referral-1&ref=TheJollyLaMa.eth');
  assert.deepEqual(invite, { campaignId: 'supporter-referral-1', referrer: '', referrerName: 'thejollylama.eth' });
  assert.deepEqual(storedInvite(storage), invite, 'an unresolved name survives the session');
  const asked = [];
  const resolved = await resolveInvite(storage, invite, async name => { asked.push(name); return B.toUpperCase().replace('0X', '0x'); });
  assert.deepEqual(asked, ['thejollylama.eth']);
  assert.deepEqual(resolved, { campaignId: 'supporter-referral-1', referrer: B });
  assert.deepEqual(storedInvite(storage), resolved);
  const missing = await resolveInvite(memory(), invite, async () => { throw new Error('rpc down'); });
  assert.equal(missing, invite);
  const c = offer('supporter-referral');
  assert.match(referralInvite({ campaigns: [c], members: [] }, { ...missing, campaignId: c.id }, D, NOW).problem, /thejollylama\.eth · no wallet found/);
});

test('pinner progress shows signed day stats only to the signed viewer', () => {
  const c = offer('pinner');
  const stats = { campaignId: c.id, template: 'pinner', completedDays: 3, eligible: true, rank: 1 };
  const state = { campaigns: [c], members: [{ campaignId: c.id, wallet: A }], claims: [], viewerWallet: A, participantStats: [stats] };
  const mine = pinnerProgress(state, c, A, NOW);
  assert.deepEqual([mine.enrolled, mine.done, mine.need, mine.rank, mine.canClaim], [true, 3, 3, 1, true]);
  const other = pinnerProgress({ ...state, viewerWallet: B }, c, A, NOW);
  assert.deepEqual([other.enrolled, other.signed, other.stats, other.canClaim], [true, false, null, false]);
  const claimed = pinnerProgress({ ...state, claims: [{ id: 'p1', campaignId: c.id, wallet: A, status: 'submitted' }] }, c, A, NOW);
  assert.equal(claimed.canClaim, false);
  assert.equal(claimed.claim.id, 'p1');
});

test('claim evidence links the referred creator, mint and verified days', () => {
  assert.deepEqual(claimEvidence({ subjectWallet: B, qualification: { mintTxHash: TX, tokenId: '88' } }).map(l => [l.icon, l.text, l.href]), [
    ['🌱', `Referred ${B.slice(0, 6)}…${B.slice(-4)}`, `https://basescan.org/address/${B}`],
    ['✦', 'Supporter #88 mint', `https://basescan.org/tx/${TX}`],
  ]);
  assert.deepEqual(claimEvidence({ qualification: { days: ['a', 'b'], completedAt: '2026-11-08T05:00:00Z' } }).map(l => l.text),
    ['2 verified days · done 2026-11-08']);
  assert.deepEqual(claimEvidence({ qualification: { mintTxHash: 'nope' } }), []);
});

test('payment references are unique per campaign, referrer and referred creator', () => {
  assert.equal(claimPaymentReference({ campaignId: 'supporter-referral-1', wallet: A.toUpperCase().replace('0X', '0x'), subjectWallet: B }),
    `decentcanopy:promotions:v1:8453:supporter-referral-1:${A}:${B}`);
  assert.equal(claimPaymentReference({ campaignId: 'pinner-1', wallet: A }), `decentcanopy:promotions:v1:8453:pinner-1:${A}`);
  assert.throws(() => claimPaymentReference({ campaignId: 'pinner-1', wallet: 'nope' }), /Invalid/);
});

test('signed Canopy campaigns become iconned DCal entries with award progress', () => {
  const entries = canopyCampaignEntries([
    offer('pinner', { remainingAwards: 1 }), offer('supporter-referral', { status: 'draft', id: 'ref-draft' }),
    offer('pinner', { id: 'gone', status: 'archived' }), { ...offer('pinner', { id: 'fp' }), template: 'first-project' },
  ]);
  assert.deepEqual(entries.map(e => [e.id, e.icon, e.status, e.campaignId]), [
    ['worker:pinner-1', '📌', 'published', 'pinner-1'], ['worker:ref-draft', '🤝', 'draft', 'ref-draft']]);
  assert.equal(entries[0].progress.label, '1 of 2 awards reserved · 1 left');
  assert.match(entries[0].details[0], /^📌 Pin Canopy data 3 full days → Ξ0\.00003 · first 2/);
  assert.match(canopyCampaignEntries([offer('pinner', { qualifyingDays: 1 })])[0].details[0], /data 1 full day → /);
});

const splitOffer = over => ({ id: 'canopy-split', version: 1, status: 'published', paidUnits: '0',
  ...splitReferralPayload({ ...offer('supporter-referral'), rewardUnits: '12', creatorRewardUnits: '31',
    maxAwards: 2, curatedReferrers: [A, C], ...over }) });
const features = { supporterReferralSplit: 'canopy-supporter-referral-v2', campaignExtraRewards: ['eth'], campaignSupporterRewards: true };

test('returning Busking musician can follow the original inviter in the new offer, not in the existing one', () => {
  const c = splitOffer(), old = offer('supporter-referral'), state = {
    features, campaigns: [old, c, { id: 'busking', template: 'musician', application: 'decentbusking' }],
    members: [{ campaignId: 'busking', wallet: B, referrer: A }, { campaignId: old.id, wallet: A, referrer: '' }],
    inviters: [{ wallet: B, referrer: A }], claims: [{ campaignId: 'busking', subjectWallet: B, status: 'paid' }],
  };
  const problem = (campaignId, referrer = A) => referralInvite(state, { campaignId, referrer }, B, NOW).problem;
  assert.match(problem(old.id), /new to Canopy and Busking/);
  assert.equal(problem(c.id), '');
  assert.deepEqual(inviteChoices(state, { campaignId: c.id, referrer: A }, B, NOW), [A, C]);
  assert.match(problem(c.id, C), /different inviter/);
  assert.match(problem(c.id, D), /not on the offer/);
  assert.match(problem(c.id, B), /own link/);
  c.remainingAwards = 0;
  assert.match(problem(c.id), /No referral slots/);
  c.remainingAwards = 2;
  state.members.push({ campaignId: old.id, wallet: B, referrer: A });
  assert.match(problem(c.id), /already joined a Canopy referral/);
  state.claims.push({ campaignId: old.id, subjectWallet: B, status: 'paid' });
  assert.match(problem(c.id), /already has a Canopy referral/);
  delete state.features;
  assert.match(problem(c.id), /does not support/);
});

test('the displayed ETH and NFT shortfall includes already-underfunded offers, including partly paid splits', () => {
  const p = splitOffer(), other = { ...splitOffer(), id: 'other', paidUnits: '12',
    bonusAwards: [{ asset: 'eth', status: 'approved', amountUnits: '31' }, { asset: 'eth', status: 'paid', amountUnits: '31' }],
    supporterToken: { deliveries: [{ tokenKey: `${CANOPY_GIFT.contract}:79`, status: 'delivered' }] } };
  const old = offer('supporter-referral', { budgetUnits: '50', paidUnits: '10' });
  const campaigns = [old, other];
  const coverage = (balanceUnits, walletCopies) => splitCoverage(p, { campaigns, balanceUnits, walletCopies });
  // Need 86 wei / two tokens in the new offer; an additional 83 wei and one copy remain promised elsewhere.
  assert.deepEqual(coverage(20n, 0n), { needed: 86n, otherEth: 83n, otherCopies: 1n, freeEth: 0n, freeCopies: 0n,
    missingEth: 149n, missingCopies: 3n, covered: false });
  assert.ok(coverage(169n, 3n).covered);
  assert.ok(!coverage(169n, 2n).covered);
  campaigns.push({ ...other, id: 'archived', status: 'archived', supporterToken: { ...other.supporterToken, eligibleWallets: [B, C] } },
    { ...other, id: 'busking-escrow', fund: 'dbusk-referral', settlementVersion: 'mixed-asset-v2' });
  assert.equal(coverage(169n, 3n).missingEth, 31n, 'archived outstanding ETH; not the full archived budget');
  assert.equal(coverage(169n, 3n).missingCopies, 1n, 'archived undelivered earned copy; not segregated Busking escrow');
  assert.throws(() => coverage(null, 3n), /unavailable/);
  assert.throws(() => splitOffer({ curatedReferrers: [A, A] }), /twice/);
  assert.throws(() => referralPrizes({ ...p, creatorRewardUnits: '32' }), /budget/);
  assert.throws(() => referralPrizes({ ...p, supporterRewards: [{ ...CANOPY_GIFT, tokenId: '80' }] }), /#79/);
});

test('a migrated wallet joins fresh but only through the inviter recorded for its linked wallet', () => {
  const c = splitOffer(), link = { recordWallet: B, currentWallet: D }, state = { features, campaigns: [c],
    members: [{ campaignId: c.id, wallet: B, referrer: A }], inviters: [{ wallet: B, referrer: A }], claims: [],
    profileLinks: { [B]: link, [D]: link } };
  const problem = (wallet, referrer, at = state) => referralInvite(at, { campaignId: c.id, referrer }, wallet, NOW).problem;
  assert.equal(problem(D, A), '', 'the new wallet is not treated as already joined');
  assert.match(problem(D, C), /different inviter is already recorded/);
  assert.equal(problem(D, C, { ...state, profileLinks: {} }), '', 'an unlinked wallet may pick any listed referrer');
  assert.equal(recordedInviter(state, D).referrer, A);
});

test('homepage recovery waits for a connected newcomer, not a referrer or existing Canopy member', () => {
  const c = splitOffer(), other = offer('pinner'), invite = { campaignId: c.id, referrer: A };
  const state = { features, campaigns: [c, other], members: [{ campaignId: other.id, wallet: D }], claims: [] };
  const resume = wallet => homepageInvite(state, wallet, invite, NOW);
  assert.equal(resume(''), null);
  assert.equal(resume(A), null, 'own preview');
  assert.equal(resume(C), null, 'another listed referrer');
  assert.equal(resume(D), null, 'member of a different Canopy campaign');
  assert.equal(resume(B), invite);
  state.members.push({ campaignId: c.id, wallet: B, referrer: A });
  assert.equal(resume(B), null, 'already joined');
});

test('a homepage visit restores only the current wallet’s unfinished split invite, not its acceptance', () => {
  const c = splitOffer(), link = { recordWallet: B, currentWallet: D };
  const member = { campaignId: c.id, wallet: B, referrer: A };
  const state = { features, campaigns: [c], members: [member], inviters: [{ wallet: B, referrer: A }],
    profileLinks: { [B]: link, [D]: link }, claims: [] };
  const resume = patch => linkedReferralInvite({ ...state, ...patch }, D, NOW);
  assert.deepEqual(resume(), { campaignId: c.id, referrer: A });
  assert.deepEqual(homepageInvite(state, D, { campaignId: c.id, referrer: C }, NOW), resume());
  assert.equal(inviterCardMode(state, resume(), D), 'ask');
  assert.equal(linkedReferralInvite(state, B, NOW), null);
  assert.equal(linkedReferralInvite(state, C, NOW), null);
  assert.equal(resume({ members: [] }), null);
  assert.equal(resume({ members: [member, { ...member, wallet: D }] }), null);
  assert.equal(resume({ claims: [{ campaignId: c.id, subjectWallet: B }] }), null);
  assert.equal(resume({ inviters: [{ wallet: B, referrer: C }] }), null);
  assert.equal(resume({ campaigns: [{ ...c, status: 'closed' }] }), null);
  assert.equal(resume({ campaigns: [{ ...c, remainingAwards: 0 }] }), null);
});

test('an old account only needs a wallet switch for its own unfinished linked referral', () => {
  const c = splitOffer(), link = { recordWallet: B, currentWallet: D };
  const state = { features, campaigns: [c], members: [{ campaignId: c.id, wallet: B, referrer: A }],
    inviters: [{ wallet: B, referrer: A }], profileLinks: { [B]: link, [D]: link }, claims: [] };
  const target = (patch, index = {}) => referralWalletTarget({ ...state, ...patch }, c.id, B, index, NOW);
  assert.equal(target(), D);
  assert.equal(target({ members: [...state.members, { campaignId: c.id, wallet: D, referrer: A }] }), D);
  assert.equal(referralWalletTarget(state, 'another', B, {}, NOW), '');
  assert.equal(referralWalletTarget(state, c.id, D, {}, NOW), '');
  assert.equal(target({ profileLinks: { [B]: link } }), '');
  assert.equal(target({ campaigns: [{ ...c, remainingAwards: 0 }] }), '');
  assert.equal(target({ campaigns: [{ ...c, status: 'closed' }] }), '');
  for (const wallet of [B, D]) {
    assert.equal(target({ claims: [{ campaignId: c.id, subjectWallet: wallet }] }), '');
    assert.equal(target({}, { creators: [{ record: { wallet } }] }), '');
    assert.equal(target({}, { publications: [{ wallet, status: 'published' }] }), '');
  }
});

test('a referrer gift doubles the #79 reserve and appears in the prizes', () => {
  const p = splitOffer({ referrerGift: true });
  assert.match(p.terms, /each referrer receives one #79 per offer/);
  assert.match(referralPrizes(p)[0], /\+ 1 DecentCanopy #79$/);
  assert.equal(splitCoverage(p, { campaigns: [], balanceUnits: 10n ** 18n, walletCopies: 3n }).missingCopies, 1n);
  assert.ok(splitCoverage(p, { campaigns: [], balanceUnits: 10n ** 18n, walletCopies: 4n }).covered);
  assert.throws(() => referralPrizes({ ...p, referrerGift: false }), /does not match/);
});

test('two recipient ETH amounts and the newcomer gift remain distinct in the calendar, invite, and Payroll after partial settlement', () => {
  const c = splitOffer(), claim = { id: 'q', application: 'decentcanopy', campaignId: c.id, wallet: A,
    subjectWallet: B, amountUnits: '12', status: 'paid' };
  const state = { campaigns: [c], claims: [claim], features, members: [{ campaignId: c.id, wallet: B, referrer: A }] };
  c.bonusAwards = [{ kind: 'campaign-bonus', asset: 'eth', claimId: 'q', id: 'eth-q', wallet: B, amountUnits: '31', status: 'approved' }];
  c.supporterToken = { eligibleWallets: [B], deliveries: [] };
  const [creatorMoney, gift] = campaignRewards(state, 'q');
  assert.deepEqual([creatorMoney.wallet, creatorMoney.amountUnits, creatorMoney.status, gift.wallet, gift.token.tokenId, gift.status],
    [B, '31', 'approved', B, '79', 'owed']);
  assert.ok(rewardSupported(features, creatorMoney));
  assert.equal(rewardSupported({ supporterReferral: 'canopy-supporter-referral-v1' }, creatorMoney), false);
  const lines = referralPrizes(c);
  for (const text of lines) {
    assert.ok(inviterInfoLines(c).includes(text)); assert.ok(canopyCampaignEntries([c])[0].details.includes(text));
  }
  assert.ok(canopyPayrollActions(state).length);
  assert.equal(inviteePath(state, c.id, B).steps.at(-1).state, 'waiting');
  c.bonusAwards[0].status = 'paid';
  c.supporterToken.deliveries.push({ wallet: B, tokenKey: `${CANOPY_GIFT.contract}:79`, status: 'delivered', txHash: TX });
  assert.equal(canopyPayrollActions(state).length, 0);
  assert.equal(inviteePath(state, c.id, B).steps.at(-1).state, 'done');
  c.bonusAwards[0].wallet = A;
  assert.throws(() => campaignRewards(state, 'q'), /does not match/, 'v1 referrer bonus cannot be mistaken for a v2 creator award');
});

const ensGift = { capAsset: 'eth', capUnits: String(10n ** 16n), minLength: 5 };
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

test('an optional .eth name gift rides on the #79 basket and is owed only to its recipients', () => {
  const plain = splitOffer();
  assert.equal(plain.ensNameGift, undefined);
  assert.doesNotMatch(plain.terms, /ENS name gift/);
  assert.equal(ensGiftFor({ ...plain, supporterToken: { eligibleWallets: [B] } }, B), null);
  const c = splitOffer({ ensNameGift: ensGift });
  assert.deepEqual(c.ensNameGift, ensGift);
  assert.match(c.terms, /ENS name gift: .*accept one year of its own \.eth name .* or decline it; at most 2 names/);
  assert.deepEqual(referralPrizes(c).map(line => line.endsWith('+ 🪪 .eth name')), [false, true], 'only #79 recipients get a name');
  assert.ok(referralPrizes(splitOffer({ ensNameGift: ensGift, referrerGift: true })).every(line => line.endsWith('+ 🪪 .eth name')));
  assert.throws(() => splitOffer({ ensNameGift: { ...ensGift, capUnits: '0' } }), /positive ETH cap/);
  c.supporterToken = { eligibleWallets: [B, A] };
  c.ensGiftAwards = [{ id: 'ens-name', wallet: A, source: 'basket', ensName: { ...ensGift, status: 'declined', history: [] } }];
  assert.equal(ensGiftFor(c, B.toUpperCase().replace('0X', '0x')).ensName.status, 'owed');
  assert.equal(ensGiftFor(c, A).ensName.status, 'declined');
  assert.equal(ensGiftFor(c, C), null);
  assert.deepEqual(ensGiftRows([c, plain]).map(r => [r.award.wallet, r.award.ensName.status]), [[A, 'declined'], [B, 'owed']]);
  const card = ensGiftCardHtml(c, ensGiftFor(c, B), { esc });
  assert.match(card, /data-cc-ens-choose/); assert.match(card, /data-cc-ens-decline/);
  assert.match(card, /data-cc-ens-quote role="status" aria-live="polite"><\/p>/);
  assert.doesNotMatch(card, /5\+ characters · 1 year · up to/);
  assert.match(card, /href="https:\/\/ens\.domains\/"/);
  assert.match(card, /href="https:\/\/app\.ens\.domains\/"/);
  assert.match(card, /data-cc-ens-video-src="https:\/\/www\.youtube-nocookie\.com\/embed\/U3c9ASm_ESk"/);
  assert.match(card, /data-cc-ens-video-src="https:\/\/www\.youtube-nocookie\.com\/embed\/e806JE3va0k\?start=65"/);
  assert.doesNotMatch(card, /<iframe[^>]*\ssrc=/, 'videos load only after opening the info panel');
  const forYouCard = ensGiftCardHtml(c, ensGiftFor(c, B), { esc, infoScope: 'for-you' });
  assert.notEqual(card.match(/aria-controls="([^"]+)"/)[1], forYouCard.match(/aria-controls="([^"]+)"/)[1],
    'campaign and For You panels do not share IDs');
  assert.doesNotMatch(ensGiftCardHtml(c, ensGiftFor(c, A), { esc }), /data-cc-ens-choose/);
});

test('a .eth name pick must be normalised, free, premium-free and within the cap', async () => {
  const quote = price => async label => ({ available: label !== 'taken', baseWei: price, premiumWei: label === 'fresh' ? 1n : 0n,
    baseUsdc: 4n * 10n ** 6n, premiumUsdc: 0n });
  assert.deepEqual(await checkEnsGiftName(' WithinTheVacuum.eth ', ensGift, { ethers, quote: quote(10n ** 15n) }),
    { label: 'withinthevacuum', name: 'withinthevacuum.eth', priceWei: 10n ** 15n, priceUsdc: 4n * 10n ** 6n });
  await assert.rejects(checkEnsGiftName('abcd', ensGift, { ethers, quote: quote(1n) }), /at least 5/);
  await assert.rejects(checkEnsGiftName('taken', ensGift, { ethers, quote: quote(1n) }), /taken/);
  await assert.rejects(checkEnsGiftName('fresh', ensGift, { ethers, quote: quote(1n) }), /premium/);
  await assert.rejects(checkEnsGiftName('pricey', ensGift, { ethers, quote: quote(10n ** 17n) }), /above the 0\.01 ETH gift/);
  await assert.rejects(checkEnsGiftName('a.b.c', ensGift, { ethers, quote: quote(1n) }), /without dots/);
});

test('registering a chosen .eth name approves it once, then runs mainnet steps that record only on Base', async () => {
  const award = status => ({ id: 'ens-name', wallet: B, source: 'grant', ensName: { ...ensGift, status, label: 'withinthevacuum', name: 'withinthevacuum.eth' } });
  const state = status => ({ campaigns: [{ id: 'c1', ensGiftAwards: [award(status)] }] });
  const win = { decentCanopyWallet: { address: A, chainId: 8453 }, ethers, setTimeout, localStorage: memory(),
    ethereum: { request: async ({ method, params }) => method === 'eth_chainId' ? `0x${win.decentCanopyWallet.chainId.toString(16)}`
      : void (win.decentCanopyWallet = { address: A, chainId: Number(params[0].chainId) }) } };
  let sent = [], ran = [], balance = 10n ** 18n, usdc = 0n;
  const toMainnet = () => {
    win.decentCanopyWallet = { address: A, chainId: 1 };
    setTimeout(() => { win.decentCanopyWallet = { address: A, chainId: 8453 }; }, 30);
  };
  const run = async input => {
    ran.push([input.award.ensName.status, input.adminAddress, input.proof]);
    toMainnet(); await input.command({ action: 'record-ens-commit' }); toMainnet();
    return 'done';
  };
  const command = async c => { sent.push([c.action, win.decentCanopyWallet.chainId]); return state('approved'); };
  const go = (status, price = 10n ** 15n) => registerEnsGift({ win, campaignId: 'c1', wallet: B, refresh: async () => state(status), command,
    proof: async () => assert.fail('proofs wait for the worker flag'), signer: async () => ({ address: A }), notice: () => {}, run,
    quote: async () => ({ available: true, baseWei: price, premiumWei: 0n, baseUsdc: 4n * 10n ** 6n, premiumUsdc: 0n }),
    funds: async address => { assert.equal(address, A); return { balanceWei: balance, feeWei: 10n ** 9n, usdcUnits: usdc }; } });
  assert.equal(await go('chosen'), 'done');
  assert.deepEqual(sent, [['approve-ens-name', 8453], ['record-ens-commit', 8453]]);
  assert.deepEqual(ran, [['approved', A, null]]);
  assert.equal(win.decentCanopyWallet.chainId, 8453, 'returns only after the wallet is back on Base');
  sent = []; ran = [];
  await assert.rejects(go('chosen', 10n ** 17n), /above the 0\.01 ETH gift/);
  assert.deepEqual([sent, ran], [[], []], 'a price over the cap signs nothing');
  await assert.rejects(go('delivered'), /nothing to register/);
  // 4 USDC (0.001 ETH) name with 1 USDC held: 0.00075 ETH buys the rest + 10% headroom, + 630k gas at 1 gwei = 0.001455 ETH.
  balance = 10n ** 15n; usdc = 10n ** 6n;
  await assert.rejects(go('chosen'), /^Error: Add 0\.000455 ETH on Ethereum .* needs about 0\.001455 ETH \(3\.00 USDC bought with ETH .* holds 0\.001 ETH\. Nothing was signed\.$/);
  assert.deepEqual([sent, ran], [[], []], 'a short steward wallet is told before any prompt or signature');
  usdc = 4n * 10n ** 6n;
  assert.equal(await go('approved'), 'done', 'with the USDC already in the wallet only gas is needed');
  assert.deepEqual(ran, [['approved', A, null]], 'one press registers, with no confirm dialog');
});

test('with worker proofs a chosen .eth gift signs its plan once and relays receipts unsigned', async () => {
  const win = { decentCanopyWallet: { address: A, chainId: 8453 }, ethers, setTimeout, ethereum: {}, localStorage: memory() };
  let ens = { ...ensGift, status: 'chosen', label: 'withinthevacuum', name: 'withinthevacuum.eth' };
  const snapshot = () => ({ features: { ensGiftProofs: true }, campaigns: [{ id: 'c1', ensGiftAwards: [{ id: 'ens-name', wallet: B, ensName: ens }] }] });
  const sent = [], ran = [], proof = async () => snapshot();
  assert.equal(await registerEnsGift({ win, campaignId: 'c1', wallet: B, refresh: async () => snapshot(), proof,
    command: async c => { sent.push(c); ens = { ...ens, status: 'prepared', commitment: c.commitment }; return snapshot(); },
    signer: async () => ({ address: A }), notice: () => {}, quote: async () => ({ available: true, baseWei: 10n ** 15n, premiumWei: 0n, baseUsdc: 4n * 10n ** 6n, premiumUsdc: 0n }),
    funds: async () => ({ balanceWei: 10n ** 18n, feeWei: 1n }),
    run: async input => { ran.push([input.award.ensName.status, input.proof === proof]); return 'done'; } }), 'done');
  assert.deepEqual(sent.map(c => [c.action, c.campaignId, c.giftId, c.wallet]), [['approve-ens-name', 'c1', 'ens-name', B]]);
  assert.equal(sent[0].commitment, JSON.parse(win.localStorage.getItem(`decentbusking:ens-gift:c1:${B}`)).commitment,
    'the secret is saved in this browser before its commitment is signed');
  assert.deepEqual(ran, [['prepared', true]]);
});

test('a committed .eth gift finishes in the browser holding its secret, and restarts elsewhere once mainnet shows its commit is not live', async () => {
  const id = 'ens-0123456789abcdef', commitment = '0x' + '11'.repeat(32);
  const win = { decentCanopyWallet: { address: A, chainId: 8453 }, ethers, setTimeout, ethereum: {}, localStorage: memory() };
  let ens = { ...ensGift, status: 'committed', label: 'withinthevacuum', name: 'withinthevacuum.eth', commitment, maxValueWei: ensGift.capUnits,
    committedAt: new Date(Date.now() - 60000).toISOString() };
  const snapshot = () => ({ features: { ensGiftProofs: true }, campaigns: [], ensGifts: [{ id, wallet: B, source: 'direct', ensName: ens }] });
  let sent = [], ran = [], live = 'active';
  const go = () => registerEnsGift({ win, wallet: B, giftId: id, refresh: async () => snapshot(), proof: async () => snapshot(),
    commitState: async c => { assert.equal(c, commitment); if (live instanceof Error) throw live; return live; },
    command: async c => { sent.push(c.action); return snapshot(); },
    signer: async () => ({ address: A }), notice: () => {}, quote: async () => ({ available: true, baseWei: 10n ** 15n, premiumWei: 0n, baseUsdc: 4n * 10n ** 6n, premiumUsdc: 0n }),
    funds: async () => ({ balanceWei: 10n ** 18n, feeWei: 1n }), run: async input => { ran.push(input.award.ensName.status); return 'done'; } });
  const elsewhere = /^Error: withinthevacuum\.eth was committed from another browser · finish it there, or press again after .+ to start over\. Nothing was signed\.$/;
  await assert.rejects(go(), elsewhere);
  live = new Error('RPC unavailable');
  await assert.rejects(go(), elsewhere, 'an unreadable commit younger than 24 hours counts as live');
  assert.deepEqual([sent, ran], [[], []]);
  live = 'active';
  win.localStorage.setItem(`decentbusking:ens-gift:${id}:${B}`, JSON.stringify({ commitment, secret: '0x' + '22'.repeat(32) }));
  assert.equal(await go(), 'done');
  assert.deepEqual([sent, ran], [[], ['committed']], 'the browser holding the secret registers with no signature');
  win.localStorage.removeItem(`decentbusking:ens-gift:${id}:${B}`);
  sent = []; ran = [];
  for (live of ['retired', 'expired', 'missing']) assert.equal(await go(), 'done');
  assert.deepEqual([sent, ran], [[], ['committed', 'committed', 'committed']],
    'a plan from elsewhere that is retired, expired or unsent goes straight to the runner, which replaces it with one signature');
  ens = { ...ens, committedAt: new Date(Date.now() - ENS_COMMIT_MAX_AGE_MS - 60000).toISOString() };
  live = new Error('RPC unavailable');
  assert.equal(await go(), 'done', 'past 24 hours an unreadable commit is left for the worker to check');
});

test('a .eth gift finishes from Ethereum too: Base steps switch the wallet, a wallet-menu switch counts, a declined switch back keeps the name', async () => {
  let ens = { ...ensGift, status: 'chosen', label: 'withinthevacuum', name: 'withinthevacuum.eth' };
  const snapshot = () => ({ campaigns: [{ id: 'c1', ensGiftAwards: [{ id: 'ens-name', wallet: B, ensName: ens }] }] });
  const asked = [], sent = [];
  let answers = true;
  const win = { decentCanopyWallet: { address: A, chainId: 1 }, ethers, setTimeout, localStorage: memory(), ethereum: { request: async ({ method, params }) => {
    if (method === 'eth_chainId') return `0x${win.decentCanopyWallet.chainId.toString(16)}`;
    asked.push(Number(params[0].chainId));
    if (!answers) return new Promise(() => {});
    win.decentCanopyWallet = { address: A, chainId: Number(params[0].chainId) };
    return null;
  } } };
  const switchTo = (ethereum, chainId) => ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
  const go = run => registerEnsGift({ win, campaignId: 'c1', wallet: B, refresh: async () => snapshot(), run,
    command: async c => { sent.push([c.action, win.decentCanopyWallet.chainId]); ens = { ...ens, status: 'approved' }; return snapshot(); },
    signer: async () => ({ address: A }), notice: () => {}, quote: async () => ({ available: true, baseWei: 10n ** 15n, premiumWei: 0n, baseUsdc: 4n * 10n ** 6n, premiumUsdc: 0n }),
    funds: async () => ({ balanceWei: 10n ** 18n, feeWei: 1n }) });
  assert.equal(await go(async input => { await switchTo(input.ethereum, '0x1'); await switchTo(input.ethereum, '0x2105'); return 'done'; }), 'done');
  assert.deepEqual([sent, asked], [[['approve-ens-name', 8453]], [8453, 1, 8453]], 'pressed on Ethereum: switch to Base, sign, then register on Ethereum');

  answers = false;
  win.decentCanopyWallet = { address: A, chainId: 1 };
  setTimeout(() => { win.decentCanopyWallet = { address: A, chainId: 8453 }; }, 20);
  await ensureChain(win, 8453, () => {}, 5);
  assert.equal(win.decentCanopyWallet.chainId, 8453, 'an unanswered prompt does not stall a switch made from the wallet menu');

  answers = true;
  const declined = async () => { ens = { ...ens, status: 'delivered', registerTxHash: '0x' + 'ab'.repeat(32) };
    throw new Error('Could not switch the wallet back to Base after ENS registration: user rejected'); };
  assert.deepEqual(await go(declined), { registerTxHash: '0x' + 'ab'.repeat(32) });
  ens = { ...ens, status: 'approved' };
  await assert.rejects(go(async () => { throw new Error('user rejected action'); }), /user rejected action/, 'an unfinished name still reports the stop');
});

test('For You drops unanswered .eth gifts from archived campaigns but keeps registered names', () => {
  const features = { canopyEnsGift: CANOPY_ENS_GIFT };
  const archived = status => ({ ...splitOffer({ ensNameGift: ensGift }), status: 'archived',
    ensGiftAwards: [{ id: 'ens-name', wallet: B, source: 'grant', ensName: { ...ensGift, status, history: [] } }] });
  assert.deepEqual(myEnsGifts({ features }, [archived('owed'), archived('chosen')], B), [], 'the worker rejects answers to archived campaigns');
  assert.deepEqual(myEnsGifts({ features }, [archived('delivered')], B).map(r => r.award.ensName.status), ['delivered']);
});

test('direct .eth gifts reach For You and the steward section, and register without a campaign', async () => {
  const direct = (status, over = {}) => ({ id: 'ens-0123456789abcdef', wallet: B, application: 'decentcanopy', source: 'direct', note: 'Welcome <3',
    ensName: { ...ensGift, status, label: 'eightweight', name: 'eightweight.eth' }, ...over });
  const campaign = { ...splitOffer({ ensNameGift: ensGift }), supporterToken: { eligibleWallets: [B] }, ensGiftAwards: [] };
  const features = { canopyEnsGift: CANOPY_ENS_GIFT, canopyDirectEnsGift: CANOPY_DIRECT_ENS_GIFT };
  const state = { features, ensGifts: [direct('owed'), direct('owed', { id: 'ens-fedcba9876543210', wallet: C })] };
  const mine = myEnsGifts(state, [campaign], B.toUpperCase().replace('0X', '0x'));
  assert.deepEqual(mine.map(r => [r.campaign?.id ?? null, r.award.id]), [[campaign.id, 'ens-name'], [null, 'ens-0123456789abcdef']]);
  assert.deepEqual(myEnsGifts({ ...state, features: { canopyEnsGift: CANOPY_ENS_GIFT } }, [campaign], B).length, 1, 'direct gifts wait for the worker flag');
  assert.notEqual(ensGiftKey(mine[1]), ensGiftKey({ ...mine[1], award: direct('chosen') }), 'a status change announces again');
  const card = ensGiftCardHtml(null, mine[1].award, { esc });
  assert.match(card, /data-cc-ens=""/); assert.match(card, /data-cc-ens-gift="ens-0123456789abcdef"/); assert.match(card, /💌 Welcome &#60;3/);
  const yours = ensGiftCardHtml(null, direct('delivered'), { esc });
  assert.equal(yours.split(`<a href="${ENS_GUIDE}" target="_blank" rel="noopener noreferrer">📖 Make it work for you ↗</a>`).length - 1, 2, 'the registered card and its ⓘ link the guide');
  assert.ok(existsSync(new URL(`../wiki/${ENS_GUIDE.split('/blob/main/wiki/')[1]}`, import.meta.url)), 'the linked guide ships in this repo');
  const rows = html => [...html.matchAll(/data-cc-ens-admin="([^"]*)"/g)].map(m => m[1]);
  const admin = status => ensAdminHtml(ensGiftRows([], [direct(status)]), { esc, person: w => w, isOwner: true, heading: false });
  assert.deepEqual(rows(admin('owed')), [`|${B}|ens-0123456789abcdef`]);
  assert.doesNotMatch(admin('owed'), /cc-ens-title/);
  for (const status of ['owed', 'chosen', 'approved']) assert.match(admin(status), /data-ens-action="cancel"/);
  for (const status of ['prepared', 'committed', 'delivered']) assert.doesNotMatch(admin(status), /data-ens-action="cancel"/);
  assert.doesNotMatch(ensAdminHtml(ensGiftRows([campaign]), { esc, person: w => w, isOwner: true }), /data-ens-action="cancel"/);

  const win = { decentCanopyWallet: { address: A, chainId: 8453 }, ethers, setTimeout, ethereum: {}, localStorage: memory() };
  const sent = [], ran = [];
  const snapshot = status => ({ campaigns: [], ensGifts: [direct(status)] });
  await registerEnsGift({ win, wallet: B, giftId: 'ens-0123456789abcdef', refresh: async () => snapshot('chosen'),
    command: async c => { sent.push(c); return snapshot('approved'); }, signer: async () => ({ address: A }), notice: () => {},
    run: async input => { ran.push([input.campaign, input.award.ensName.status]); return 'done'; },
    quote: async () => ({ available: true, baseWei: 10n ** 15n, premiumWei: 0n, baseUsdc: 4n * 10n ** 6n, premiumUsdc: 0n }), funds: async () => ({ balanceWei: 10n ** 18n, feeWei: 1n }) });
  assert.deepEqual(sent, [{ action: 'approve-ens-name', giftId: 'ens-0123456789abcdef', wallet: B }]);
  assert.deepEqual(ran, [[null, 'approved']]);
});

test('a typed direct .eth name is funds-checked, gifted and registered in one press without a confirm', async () => {
  const win = { decentCanopyWallet: { address: A, chainId: 8453 }, ethers, setTimeout, ethereum: {}, localStorage: memory() };
  let sent = [], ran = [], gifts = [], balance = 10n ** 15n, features = {};
  const snapshot = () => ({ features, campaigns: [], ensGifts: gifts });
  const command = async c => {
    sent.push(c);
    gifts = [{ id: c.giftId || 'ens-0123456789abcdef', wallet: c.wallet, source: 'direct', ensName: { ...ensGift,
      status: c.commitment ? 'prepared' : c.label ? 'approved' : 'owed', commitment: c.commitment, label: c.label, name: c.label && `${c.label}.eth` } }];
    return snapshot();
  };
  const go = (label, extra = {}) => giftEnsName({ win, recipient: B, who: 'wtv', capUnits: ensGift.capUnits, label, note: '', refresh: async () => snapshot(),
    command, signer: async () => ({ address: A }), notice: () => {}, quote: async () => ({ available: true, baseWei: 10n ** 15n, premiumWei: 0n, baseUsdc: 4n * 10n ** 6n, premiumUsdc: 0n }),
    funds: async () => ({ balanceWei: balance, feeWei: 10n ** 9n }),
    run: async input => { ran.push(input.award.ensName.status); return { registerTxHash: '0x01' }; }, ...extra });
  await assert.rejects(go('withinthevacuum'), /^Error: Add 0\.00073 ETH on Ethereum/);
  assert.deepEqual(sent, [], 'short of Ethereum ETH: nothing signed');
  balance = 10n ** 18n;
  assert.deepEqual(await go('withinthevacuum'), { registerTxHash: '0x01' });
  assert.deepEqual(sent, [{ action: 'grant-ens-name', wallet: B, capUnits: ensGift.capUnits, label: 'withinthevacuum' }]);
  assert.deepEqual(ran, ['approved']);
  await assert.rejects(go('withinthevacuum', { run: async () => { throw new Error('user rejected action'); } }),
    /withinthevacuum\.eth is gifted · registration stopped: user rejected action · press its 🪪 button below to finish/);
  sent = []; ran = [];
  assert.equal(await go(''), 'offered');
  assert.deepEqual([sent.map(c => c.label), ran], [[undefined], []], 'a blank name is only offered, for them to pick');
  sent = []; ran = []; features = { ensGiftProofs: true };
  assert.deepEqual(await go('withinthevacuum', { proof: async () => snapshot() }), { registerTxHash: '0x01' });
  assert.match(sent[0].giftId, /^ens-[0-9a-f]{16}$/);
  assert.equal(sent[0].commitment, JSON.parse(win.localStorage.getItem(`decentbusking:ens-gift:${sent[0].giftId}:${B}`)).commitment,
    'with worker proofs the gift carries its registration plan, so one signature covers gift and plan');
  assert.deepEqual([sent.length, ran], [1, ['prepared']]);
});

test('a person shows the creator name, else the ENS name, else first 6 · four breathing icons · last 4; payout views add the address beside a name', () => {
  const wallet = '0x405bb3cdf23833bb27bad6629b7cd4f01688235f';
  const plain = personHtml({ wallet });
  assert.equal(plain, `<span aria-hidden="true">🌱</span>${walletHtml(wallet)}`);
  assert.match(plain, /0x405b(<img[^>]+Ens_Eth_Breathe\.gif[^>]*>){4}235f<\/span>$/);
  assert.match(personHtml({ wallet, ens: 'vacuum.eth' }), /🌱<\/span>vacuum\.eth$/);
  assert.doesNotMatch(personHtml({ wallet, name: 'withinthevacuum' }), /cc-person-id|0x405b/);
  assert.match(personHtml({ wallet, name: 'withinthevacuum', detail: true }),
    /withinthevacuum <span class="cc-person-id"><span class="wallet-short"[^>]*>0x405b(<img[^>]+>){4}235f<\/span><\/span>/);
  assert.match(personHtml({ wallet, name: 'withinthevacuum', ens: 'vacuum.eth', detail: true }), /<span class="cc-person-id">vacuum\.eth<\/span>/);
  assert.match(personHtml({ wallet, name: '<b>x</b>', art: 'a"b.png' }), /^<img src="a&quot;b\.png"[^>]*>&lt;b&gt;x&lt;\/b&gt;$/);
});

test('joining a campaign is one press: no terms tick box on the join card or the First Project step', () => {
  const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const card = read('scripts/canopy-inviter-card.mjs'), page = read('index.html');
  assert.doesNotMatch(card, /type="checkbox"/);
  assert.doesNotMatch(page.slice(page.indexOf('data-fp-step="join"'), page.indexOf('data-fp-step="approve"')), /type="checkbox"/);
  // The worker still requires acceptance; pressing join is the acceptance, and the terms stay behind ⓘ.
  for (const file of ['scripts/canopy-campaigns.mjs', 'scripts/first-project-campaigns.mjs']) assert.match(read(file), /action: 'join'[^\n]*acceptTerms: true/);
  assert.match(page, /data-participant-terms/);
});
