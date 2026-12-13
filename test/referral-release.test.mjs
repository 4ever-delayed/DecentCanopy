import test from 'node:test';
import assert from 'node:assert/strict';
import { REFERRAL_FUND, splitReferralPayload } from '../scripts/canopy-referral-plan.mjs';
import { CANOPY_REFERRAL_SPLIT } from '../scripts/vendor/busking/canopy-referral-split.mjs';
import { unclaimedReferrals, releaseQueue, releaseCard, claimCard, basketRows, canRelease, mountReferralRelease } from '../scripts/referral-release.mjs';

const jolly = '0x807061df657a7697c04045da7d16d941861caabc', vac = '0x405bb3cdf23833bb27bad6629b7cd4f01688235f';
const campaign = { id: 'c1', title: 'Seed Referral Campaign', application: 'decentcanopy', template: 'supporter-referral', fund: REFERRAL_FUND,
  qualificationVersion: CANOPY_REFERRAL_SPLIT, status: 'published', claimDeadline: '2026-12-20T13:00:00Z' };
const member = { campaignId: 'c1', wallet: vac, referrer: jolly, newcomer: { nextTokenId: '83', blockNumber: 67492362 } };
const now = Date.parse('2026-12-12T00:00:00Z');
const mint = { tokenId: '85', mintTxHash: '0xc3ce26c9140b8f792041648a36d0a59dc315756eb8dc3cfd6136d83235d68ad2' };

test('a referred newcomer with a detected first mint is queued to claim until someone claims', () => {
  const state = { campaigns: [campaign], members: [member, { ...member, wallet: jolly, referrer: '' }], claims: [] };
  assert.deepEqual(unclaimedReferrals(state, now).map(r => r.subject), [vac]);
  assert.equal(releaseQueue(state, new Map(), now).length, 0);
  const [item] = releaseQueue(state, new Map([[`c1:${vac}`, mint]]), now);
  assert.equal(item.stage, 'claim');
  assert.match(releaseCard(item, { person: w => w.slice(0, 6), steward: jolly }), /#85[\s\S]*data-referral-release="c1\|0x405b/);
  assert.match(releaseCard(item, { person: w => w.slice(0, 6), steward: '0x' + '1'.repeat(40) }), /Waiting for/);
  assert.equal(unclaimedReferrals(state, Date.parse('2026-12-21T00:00:00Z')).length, 0);
});

test('claims move from review to pay and leave the queue once paid with nothing owed', () => {
  const base = { campaigns: [campaign], members: [member] };
  const at = status => releaseQueue({ ...base, claims: [{ id: 'q1', campaignId: 'c1', wallet: jolly, subjectWallet: vac, status }] }, new Map(), now);
  assert.equal(at('submitted')[0].stage, 'review');
  assert.equal(at('approved')[0].stage, 'pay');
  assert.equal(at('payment-pending')[0].stage, 'pending');
  assert.equal(at('rejected').length, 0);
  assert.equal(unclaimedReferrals({ ...base, claims: [{ campaignId: 'c1', subjectWallet: vac, status: 'submitted' }] }, now).length, 0);
});

const ether = '10000000000000000', bonus = '5000000000000000';
const offer = (extra = {}) => ({ id: 'c2', status: 'published', ...splitReferralPayload({ title: 'Seed Referral Campaign', rewardUnits: ether,
  creatorRewardUnits: bonus, maxAwards: 3, startsAt: '2026-12-01T12:00:00Z', endsAt: '2026-12-13T12:00:00Z', claimDeadline: '2026-12-20T13:00:00Z', ...extra }) });
const claimFor = (campaign, id, subject, status) => ({ id, campaignId: campaign.id, application: 'decentcanopy', wallet: jolly, subjectWallet: subject,
  amountUnits: campaign.rewardUnits, status, qualification: mint });
const shape = rows => rows.map(r => [r.role, r.what, r.mark]);

test('the basket lists every gift in sending order, and what each looks like at every stage', () => {
  const c = offer(), state = { campaigns: [c], members: [{ ...member, campaignId: c.id }], claims: [] };
  const [fresh] = releaseQueue(state, new Map([[`${c.id}:${vac}`, mint]]), now);
  assert.deepEqual(shape(basketRows(state, fresh)), [['Referrer', '0.01 ETH', 'later'], ['New creator', '0.005 ETH', 'later'], ['New creator', 'Supporter #79', 'later']]);
  const withGift = offer({ referrerGift: true }), giftState = { ...state, campaigns: [withGift] };
  const [gifted] = releaseQueue(giftState, new Map([[`${withGift.id}:${vac}`, mint]]), now);
  assert.deepEqual(shape(basketRows(giftState, gifted)).slice(3), [['Referrer', 'Supporter #79', 'later']]);
  const at = status => { const [item] = releaseQueue({ ...state, claims: [claimFor(c, 'q1', vac, status)] }, new Map(), now); return shape(basketRows(state, item))[0]; };
  assert.deepEqual([at('approved')[2], at('payment-pending')[2]], ['ready', 'pending']);

  c.bonusAwards = [{ id: 'eth-q1', claimId: 'q1', kind: 'campaign-bonus', asset: 'eth', amountUnits: bonus, wallet: vac, status: 'approved' }];
  c.supporterToken = { eligibleWallets: [vac], deliveries: [] };
  const paid = { ...state, claims: [claimFor(c, 'q1', vac, 'paid')] };
  const [item] = releaseQueue(paid, new Map(), now);
  assert.equal(item.stage, 'rewards');
  assert.deepEqual(shape(basketRows(paid, item)), [['Referrer', '0.01 ETH', 'done'], ['New creator', '0.005 ETH', 'ready'], ['New creator', 'Supporter #79', 'ready']]);
  c.bonusAwards[0].status = 'paid';
  c.supporterToken.deliveries = [{ wallet: vac, tokenKey: `${c.supporterRewards[0].contract.toLowerCase()}:79`, status: 'transfer-pending' }];
  assert.deepEqual(shape(basketRows(paid, item)).map(r => r[2]), ['done', 'done', 'pending']);
});

test('a card offers one Release for the whole basket and names who gets what', () => {
  const c = offer({ referrerGift: true }), state = { campaigns: [c], members: [{ ...member, campaignId: c.id }], claims: [] };
  const [item] = releaseQueue(state, new Map([[`${c.id}:${vac}`, mint]]), now);
  const html = releaseCard(item, { person: w => w.slice(0, 6), payee: w => `<b>${w.slice(0, 6)}</b>`, steward: jolly, state });
  assert.match(html, /Release all 4 gifts/);
  assert.equal([...html.matchAll(/class="rr-gift /g)].length, 4);
  assert.match(html, /New creator · <b>0x405b<\/b>/);
  assert.match(html, /data-cc-info aria-controls="rr-info-c2-0x405b/);
  assert.doesNotMatch(html, /confirm/i);
  assert.match(releaseCard(item, { person: w => w, steward: '0x' + '1'.repeat(40), state }), /Waiting for/);
  assert.deepEqual([canRelease(item, jolly), canRelease(item, vac), canRelease(item, '0x' + '1'.repeat(40)), canRelease({ ...item, stage: 'pending' }, jolly), canRelease({ ...item, stage: 'pay' }, '0x' + '1'.repeat(40))], [true, true, false, false, true]);
});

test('the For You claim card shows each side its referral tally', () => {
  const state = { campaigns: [campaign], members: [member], claims: [] };
  const [item] = releaseQueue(state, new Map([[`c1:${vac}`, mint]]), now);
  const person = w => w === jolly ? 'Jolly' : 'Vac';
  assert.match(claimCard(item, vac, { person, stats: { referred: [], earned: 0 } }), /data-referral-stats>🌱 Invited by Jolly · 🤝 0 referred · 🎁 0 earned</);
  assert.match(claimCard(item, jolly, { person, stats: { referred: [{}], earned: 1 } }), /data-referral-stats>🤝 1 referred · 🎁 1 earned</);
  assert.doesNotMatch(claimCard(item, vac, { person }), /data-referral-stats/);
});

// A stand-in for the page: the worker, the wallet prompts and the document, enough to run the mounted Release-all button.
function page({ approvePay = true } = {}) {
  const c = offer(), a = '0x' + 'a1'.repeat(20), b = '0x' + 'b2'.repeat(20), calls = [], notes = [], listeners = [];
  const state = { campaigns: [c], members: [], claims: [claimFor(c, 'q1', a, 'approved'), claimFor(c, 'q2', b, 'submitted')] };
  c.bonusAwards = state.claims.map(q => ({ id: `eth-${q.id}`, claimId: q.id, kind: 'campaign-bonus', asset: 'eth', amountUnits: bonus, wallet: q.subjectWallet, status: 'approved' }));
  c.supporterToken = { eligibleWallets: [a, b], deliveries: [] };
  const claimOf = id => state.claims.find(q => q.id === id), host = { kids: [], querySelector() { return this.kids[0] || null; }, append(node) { this.kids.push(node); } };
  const names = { [jolly]: 'Jolly', [a]: 'Ann', [b]: 'Ben' };
  const doc = { addEventListener: (type, fn) => listeners.push(fn), getElementById: () => host,
    createElement: () => ({ setAttribute() {}, textContent: '', hidden: false }) };
  const win = { DecentForYouItems: new Map(), decentCanopyWallet: { address: jolly }, dispatchEvent() {}, addEventListener() {}, CustomEvent: class {} };
  const root = { innerHTML: '' }, api = { state: () => state, owner: () => jolly, refresh: async () => {},
    command: async command => { calls.push(command.action); claimOf(command.claimId).status = 'approved'; } };
  const mounted = mountReferralRelease({ win, doc, root, api, config: () => null, person: w => names[w] || w, nameOf: w => names[w] || w,
    notice: text => notes.push(text), run: async work => work(),
    pay: async claim => { calls.push(`pay ${claim.id}`); if (approvePay) claim.status = 'paid'; },
    sendReward: async reward => {
      calls.push(`send ${reward.kind === 'bonus' ? 'eth' : '#79'} to ${names[reward.wallet]}`);
      if (reward.kind === 'bonus') c.bonusAwards.find(x => x.id === reward.id).status = 'paid';
      else c.supporterToken.deliveries.push({ wallet: reward.wallet, tokenKey: reward.id, status: 'delivered' });
    } });
  const click = async attributes => { await listeners[0]({ target: { closest: () => ({ disabled: false, dataset: {}, hasAttribute: name => attributes.includes(name) }) } }); await new Promise(r => setTimeout(r, 0)); };
  return { ...mounted, root, host, calls, notes, click, listeners };
}

test('Release all walks every referral through every gift without a single dialog, naming each step', async () => {
  const p = page();
  p.render();
  assert.match(p.root.innerHTML, /Release all 2 referrals · 6 gifts/);
  assert.equal(p.host.kids[0].textContent, '🎁2');
  await p.click(['data-referral-release-all']);
  assert.deepEqual(p.calls, ['pay q1', 'send eth to Ann', 'send #79 to Ann', 'review', 'pay q2', 'send eth to Ben', 'send #79 to Ben']);
  assert.ok(p.notes.includes('💸 Paying 0.01 ETH to Jolly…'));
  assert.ok(p.notes.includes('✦ Sending Supporter #79 to Ben…'));
  assert.match(p.notes.at(-1), /2 referrals released · everyone is paid/);
  assert.equal(p.root.innerHTML, '', 'a finished queue leaves nothing to click');
  assert.equal(p.host.kids[0].hidden, true);
});

test('Release all stops at a cancelled step instead of prompting for the next referral', async () => {
  const p = page({ approvePay: false });
  await p.click(['data-referral-release-all']);
  assert.deepEqual(p.calls, ['pay q1']);
  assert.match(p.notes.at(-1), /Stopped at 💸 Pay the referrer for Ann/);
  assert.match(p.root.innerHTML, /Release all 2 referrals/, 'the basket is still there to try again');
});

test('only real buttons start a release; the container that carries the data attribute never does', async () => {
  const p = page();
  let selector = '';
  await p.listeners[0]({ target: { closest: given => { selector = given; return null; } } });
  assert.ok(selector.split(',').every(part => part.trim().startsWith('button[')));
  assert.deepEqual(p.calls, []);
});
