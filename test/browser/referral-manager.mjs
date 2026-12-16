// Real Canopy panels and signed commands, intercepted worker and read-only Base fixture.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Interface, Wallet, getBytes, id, verifyMessage } from '../../relay/node_modules/ethers/lib.esm/index.js';
import { firstProjectAuthorization } from '../../scripts/first-project-campaigns.mjs';
import { CANOPY_GIFT, isSplitReferral, assertSplitTerms } from '../../scripts/canopy-referral-plan.mjs';
import { supporterReferralSplitTerms } from '../../scripts/vendor/busking/canopy-referral-split.mjs';
import { ROUTER_FUND_ABI, SETTLEMENT_ROUTER } from '../../scripts/canopy-funds.mjs';
import { ENS_GIFT_PAYMENT, ENS_MAINNET, ENS_REGISTRAR_ABI } from '../../scripts/vendor/busking/ens-name-gift.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = new URL('../../', import.meta.url), home = 'http://127.0.0.1:41877', service = 'https://promos.fixture.test';
const owner = Wallet.createRandom(), a = owner.address.toLowerCase(), b = `0x${'22'.repeat(20)}`;
const now = Date.now(), date = offset => new Date(now + offset * 86400000).toISOString();
const old = { id: 'initial', title: 'Original offer', template: 'supporter-referral', application: 'decentcanopy',
  qualificationVersion: 'canopy-supporter-referral-v1', asset: 'eth', fund: 'dcanopy-referral', rewardUnits: '30000000000000',
  budgetUnits: '30000000000000', paidUnits: '0', version: 1, status: 'published', maxAwards: 1, remainingAwards: 1,
  terms: 'Original terms for the referrer.', startsAt: date(-1), endsAt: date(2), claimDeadline: date(9) };
const legacy = structuredClone(old), features = { campaignManagement: 'campaign-management-v1', supporterReferral: old.qualificationVersion };
const offers = [old], members = [], commands = [], calls = [], errors = [];
let revision = 1, balance = 0n, actual = 0n, stock = 1n, holdSignature;
const snapshot = signed => ({ routerAddress: SETTLEMENT_ROUTER, viewerWallet: signed ? a : null, features, revision,
  campaigns: offers.filter(c => signed || c.status !== 'draft'), members, claims: [], inviters: [] });
const registrar = new Interface(ENS_REGISTRAR_ABI), ensReads = [];
const ethUsd = new Interface(['function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)']);
const router = new Interface(ROUTER_FUND_ABI), nft = new Interface(['function supportsInterface(bytes4) view returns(bool)', 'function balanceOf(address,uint256) view returns(uint256)']);
const site = await readFile(new URL('index.html', root), 'utf8');
function panel(tag, key) {
  const start = site.indexOf(`<${tag} id="${key}"`), end = site.indexOf(`</${tag}>`, start);
  assert.ok(start >= 0 && end > start);
  return site.slice(start, end + tag.length + 3);
}
const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/styles/canopy-campaigns.css">
  <script src="/fixture-ethers.js"></script><script src="/scripts/decent-head.js"></script></head><body>${panel('section','canopy-campaign-admin')}
  <details id="canopy-campaign-payroll" open><summary>Payroll</summary>${panel('section','canopy-pinner-payroll')}</details>
  ${panel('dialog','canopy-campaign-dialog')}${panel('dialog','canopy-fund-us-dialog')}
  <script type="module" src="/scripts/canopy-fund-us.mjs"></script><script type="module" src="/scripts/canopy-campaigns.mjs"></script></body></html>`;
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
  ctx.on('page', page => page.on('pageerror', err => errors.push(err.message)));
  await ctx.exposeFunction('walletFixture', async ({method, params = []}) => {
    calls.push(method);
    if (method === 'eth_accounts' || method === 'eth_requestAccounts') return [a];
    if (method === 'eth_chainId') return '0x2105';
    if (method === 'eth_blockNumber') return '0x64';
    if (method === 'eth_getBalance') {
      assert.deepEqual(params, [SETTLEMENT_ROUTER.toLowerCase(), '0x64']);
      return `0x${actual.toString(16)}`;
    }
    if (method === 'personal_sign') {
      if (holdSignature) await holdSignature;
      assert.equal(params[1].toLowerCase(), a);
      assert.match(Buffer.from(getBytes(params[0])).toString(), /^DecentCanopy Promotions authorization v1\n/);
      return owner.signMessage(getBytes(params[0]));
    }
    if (method === 'eth_call') {
      const [call, block] = params;
      assert.equal(block, '0x64');
      const isRouter = call.to.toLowerCase() === SETTLEMENT_ROUTER.toLowerCase(), iface = isRouter ? router : nft;
      if (!isRouter) assert.equal(call.to.toLowerCase(), CANOPY_GIFT.contract);
      const { name, args } = iface.parseTransaction(call);
      if (name === 'funds' || name === 'fundBalances') assert.equal(args[0], id('dcanopy-referral'));
      if (name === 'balanceOf') assert.deepEqual([args[0].toLowerCase(), args[1]], [a, 79n]);
      const result = { funds: ['',true,true], paused: [false], approvedAssets: [true], supportsInterface: [true],
        fundBalances: [balance], balanceOf: [stock] }[name];
      assert.ok(result, `Unexpected contract read: ${name}`);
      return iface.encodeFunctionResult(name,result);
    }
    throw new Error(`No wallet transactions or uncontrolled RPC: ${method}`);
  });
  await ctx.addInitScript(a => {
    // MetaMask may re-announce the same account while waking for a signature.
    const listeners = {};
    window.ethereum = { request: async arg => { const r = await window.walletFixture(arg);
      if (arg.method === 'personal_sign' && window.reannounce) for (const fn of listeners.accountsChanged || []) fn([a]);
      return r; }, on: (e, fn) => (listeners[e] ||= []).push(fn), removeListener() {} };
    window.walletEvents = [];
    addEventListener('decentcanopy:wallet-change', e => window.walletEvents.push(e.detail?.address || null));
    window.decentCanopyWallet = { address: a, chainId: 8453 };
  }, a);
  await ctx.route('**/*', async route => {
    const u = new URL(route.request().url()), path = u.pathname.slice(1);
    const json = v => route.fulfill({ json: v });
    if (u.origin === 'https://ethereum-rpc.publicnode.com') {
      // Mainnet reads only: ENS lookups, the ENS registrar's availability and one-year USDC price, and Chainlink ETH/USD.
      // 8 USDC at $4,000 per ETH is 0.002 ETH.
      const body = route.request().postDataJSON(), out = [].concat(body).map(({ id, method, params }) => {
        assert.equal(method, 'eth_call');
        const to = params[0].to.toLowerCase();
        if (to === ENS_GIFT_PAYMENT.ethUsdFeed) return { jsonrpc:'2.0', id, result: ethUsd.encodeFunctionResult('latestRoundData', [1n, 4000n * 10n ** 8n, 0n, 0n, 1n]) };
        if (to !== ENS_MAINNET.registrar) return { jsonrpc:'2.0', id, result:'0x' };
        const { name, args } = registrar.parseTransaction(params[0]); ensReads.push([name, args[0]]);
        if (name === 'getRegisterPrice') assert.equal(args[2].toLowerCase(), ENS_GIFT_PAYMENT.usdc);
        return { jsonrpc:'2.0', id, result: registrar.encodeFunctionResult(name, name === 'isAvailable' ? [args[0] !== 'takenname'] : [8000000n, 0n]) };
      });
      return json(Array.isArray(body) ? out : out[0]);
    }
    if (u.origin === 'https://mainnet.base.org' || u.origin === 'https://base-rpc.publicnode.com' || u.origin === 'https://base.gateway.tenderly.co') {
      const { id, method, params } = route.request().postDataJSON();
      // The connected account's sale inbox probes public Base RPCs separately from campaign funds.
      if (method === 'eth_chainId') return route.abort();
      assert.equal(method, 'eth_call');
      const { name } = router.parseTransaction(params[0]);
      return json({ id, jsonrpc: '2.0', result: router.encodeFunctionResult(name, name === 'funds' ? ['',true,true] : [0n]) });
    }
    if (u.origin === service && path === 'api/promotions') {
      if (route.request().method() === 'GET') return json(snapshot(false));
      const body = route.request().postDataJSON(), cmd = body.command;
      assert.equal(body.application, 'decentcanopy'); assert.equal(body.origin, home);
      assert.equal(verifyMessage(firstProjectAuthorization(body), body.signature).toLowerCase(), a);
      commands.push(cmd.action);
      if (cmd.action !== 'view') {
        assert.equal(cmd.revision, revision);
        if (cmd.action === 'save') {
          assert.equal(cmd.campaignId, undefined); assertSplitTerms(cmd.campaign);
          offers.push({ ...cmd.campaign, id: 'successor', status: 'draft', paidUnits:'0', version: 1 });
        } else if (cmd.action === 'status') {
          assert.equal(cmd.campaignId, 'successor'); assert.equal(cmd.status, 'published');
          offers[1].status = 'published';
        } else if (cmd.action === 'expand-canopy-referral') {
          assert.deepEqual(Object.keys(cmd).sort(), ['action','addSlots','campaignId','claimDeadline','endsAt','revision']);
          assert.equal(cmd.campaignId, 'successor'); assert.equal(cmd.addSlots, 1);
          const next = offers[1], cap = next.maxAwards + cmd.addSlots;
          Object.assign(next, { maxAwards: cap, remainingAwards: cap, endsAt: cmd.endsAt, claimDeadline: cmd.claimDeadline,
            budgetUnits: String(BigInt(next.rewardUnits) * BigInt(cap)), creatorBudgetUnits: String(BigInt(next.creatorRewardUnits) * BigInt(cap)) });
          next.terms = supporterReferralSplitTerms(next);
        } else if (cmd.action === 'rename-campaign') {
          assert.deepEqual([cmd.campaignId, cmd.title], ['successor', 'Seed Referral Campaign']);
          offers[1].title = cmd.title;
        } else if (cmd.action === 'choose-ens-name') {
          assert.deepEqual([cmd.campaignId, cmd.giftId, cmd.label], ['successor', 'ens-name', 'withinthevacuum']);
          offers[1].ensGiftAwards = [{ id:'ens-name', wallet:a, source:'basket', createdAt:date(0),
            ensName:{ ...offers[1].ensNameGift, status:'chosen', label:cmd.label, name:`${cmd.label}.eth`, history:[] } }];
        } else if (cmd.action === 'reject-ens-name') {
          assert.deepEqual([cmd.campaignId, cmd.giftId, cmd.wallet, cmd.reason], ['successor', 'ens-name', a, 'Pick one closer to your artist name']);
          const ens = offers[1].ensGiftAwards[0].ensName; delete ens.label; delete ens.name;
          Object.assign(ens, { status:'owed', history:[{ action:'rejected', reason:cmd.reason }] });
        } else if (cmd.action === 'decline-ens-name') {
          assert.deepEqual(Object.keys(cmd).sort(), ['action','campaignId','giftId','revision']);
          offers[1].ensGiftAwards[0].ensName.status = 'declined';
        } else if (cmd.action === 'grant-ens-name') {
          assert.deepEqual(Object.keys(cmd).sort(), ['action','campaignId','capUnits','revision','wallet']);
          assert.deepEqual([cmd.campaignId, cmd.wallet, cmd.capUnits], ['successor', b, '10000000000000000']);
          offers[1].ensGiftAwards.push({ id:'ens-name', wallet:b, source:'grant', createdAt:date(0), grantedBy:a,
            ensName:{ capAsset:'eth', capUnits:cmd.capUnits, minLength:5, status:'owed', history:[] } });
        } else if (cmd.action === 'join') {
          assert.equal(cmd.campaignId,'initial'); assert.equal(cmd.termsVersion,old.version);
          assert.equal(cmd.acceptTerms,true);
        } else throw Error(`Unexpected signed action: ${cmd.action}`);
        revision++;
      }
      return json(snapshot(true));
    }
    if (u.origin === 'https://raw.githubusercontent.com') return route.fulfill({ status: 404, body: '' }); // Header IPFS manifests.
    if (u.origin !== home) { errors.push(`Unexpected network: ${u.origin}`); return route.abort(); }
    if (!path) return route.fulfill({ contentType:'text/html', body:html });
    if (path === 'community-rewards.json') return json({ firstProject: { serviceUrl: service } });
    if (path === 'data/decent-creators.json') return json({creators:[{record:{wallet:a,name:'Returning creator',projects:[
      {key:'first',name:'Original project'},{key:'second',name:'Later project'}]}}]});
    if (path === 'payroll-assets.json') return json({ routerAddress: SETTLEMENT_ROUTER, chainId:8453, rpcUrl:'https://base-rpc.publicnode.com' });
    if (path === 'contributor-accounts.json') return json({ contributors:[{ role:'owner', walletAddress:a }] });
    if (path === 'fixture-ethers.js') return route.fulfill({ contentType:'text/javascript', body: await readFile(new URL('relay/node_modules/ethers/dist/ethers.umd.min.js',root)) });
    if (/^scripts\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.m?js$/.test(path) || path === 'styles/canopy-campaigns.css')
      return route.fulfill({contentType:path.endsWith('.css') ? 'text/css' : 'text/javascript', body:await readFile(new URL(path,root))});
    return route.fulfill({status:404,body:''});
  });
  const page = await ctx.newPage(); page.on('dialog', d => d.accept());
  await page.goto(home);
  const button = name => page.getByRole('button', { name, exact:true }), manager = page.getByRole('dialog', { name:'Manage Canopy creator referral' });
  const fill = async () => {
    await page.getByLabel('Referrer · ETH per referral').fill('0.00012');
    await page.getByLabel('New creator · ETH per referral').fill('0.00031');
    await page.getByLabel('Referral slots').fill('2');
    await page.getByLabel('Allowed referrer wallets (optional)').fill(`${a}, ${b}`);
    await manager.getByText(/= 0\.00086 ETH and up to 2 × #79/).waitFor();
  };
  await button('⚙ Manage').click();
  await manager.getByText('no direct award', {exact:true}).waitFor();
  await button('New offer · change prizes').click();
  await fill();
  assert.ok(await button('Sign · save draft').isDisabled());
  assert.ok(await button('⚸ Top up fund').isDisabled());
  assert.ok(!calls.includes('personal_sign'));
  await button('Close referral manager').click();
  features.supporterReferralSplit = 'canopy-supporter-referral-v2';
  await page.reload();
  await button('⚙ Manage').waitFor();
  // The signed-calendar portal passes the selected campaign ID, not the newest offer.
  await page.evaluate(() => dispatchEvent(new CustomEvent('decentcanopy:canopy-campaign-edit',
    {detail:{campaignId:'initial',template:'supporter-referral'}})));
  await button('New offer · change prizes').click();
  await fill();
  assert.ok(await button('Sign · publish').isDisabled());
  await button('Sign · save draft').click();
  await manager.getByText('Draft saved. Nothing is live or paid.').waitFor();
  await button('Check coverage').click();
  await manager.getByText(/Short 0\.00089 ETH and 1 × #79/).waitFor();
  await button('Sign · publish').click();
  await manager.getByText(/Still short 0\.00089 ETH/).waitFor();
  assert.ok(!commands.includes('status'));
  const funds = page.getByRole('dialog', { name: /Fund Us/ });
  await page.evaluate(() => dispatchEvent(new CustomEvent('decentcanopy:fund-us-open', { detail:{slug:'dcanopy-pinners',assetId:'usdc'} })));
  await funds.getByRole('button', { name: /USDC/, pressed:true }).waitFor();
  await button('Close Fund Us').click();
  await button('⚸ Top up fund').click();
  await funds.getByRole('radio', {name:/Referrals fund/,checked:true}).waitFor();
  await funds.getByRole('button', {name:/ETH/,pressed:true}).waitFor();
  await button('Close Fund Us').click();
  balance = 890000000000000n; stock = 2n; // Fixture allocation and wallet stock only.
  await button('Sign · publish').click();
  await manager.getByText(/Still short 0\.00089 ETH \/ 0 × #79/).waitFor(); // Named accounting alone cannot fund the offer.
  assert.ok(!commands.includes('status'));
  actual = balance;
  await button('Sign · publish').click();
  await manager.getByText(/Published\. Share this offer/).waitFor();
  assert.deepEqual(offers[0], legacy);
  assert.ok(isSplitReferral(offers[1])); assert.deepEqual(offers[1].curatedReferrers, [a,b]);
  assert.equal(offers[1].status, 'published');
  assert.equal(await button('Review expansion').count(), 0);
  features.canopyReferralExpansion = 'canopy-referral-expansion-v1';
  await button('Close referral manager').click();
  await page.reload();
  await button('⚙ Manage').first().waitFor();
  await page.evaluate(() => dispatchEvent(new CustomEvent('decentcanopy:canopy-campaign-edit',
    {detail:{campaignId:'successor',template:'supporter-referral'}})));
  await page.getByLabel('Additional slots').fill('1');
  balance = actual = 1320000000000000n; stock = 3n;
  await button('Review expansion').click();
  await manager.getByText(/Expansion saved/).waitFor();
  await manager.getByText('3 of 3 remaining').waitFor();
  assertSplitTerms(offers[1]);
  assert.deepEqual([offers[1].rewardUnits, offers[1].creatorRewardUnits], ['120000000000000','310000000000000']);
  assert.deepEqual(offers[0], legacy);
  assert.ok(await manager.evaluate(d => d.scrollWidth <= d.clientWidth && d.getBoundingClientRect().width <= innerWidth));
  await page.evaluate(() => { window.reannounce = true; window.walletEvents.length = 0; });
  await page.getByLabel('Campaign name').fill('Seed Referral Campaign');
  await button('Save name').click();
  await manager.getByText('Name saved; accepted rewards are unchanged.').waitFor();
  assert.equal(offers[1].title, 'Seed Referral Campaign');
  assert.deepEqual(await page.evaluate(() => window.walletEvents), []); // The same account re-announced does not clear the wallet.
  await button('Payouts').click();
  await page.getByText('No claims recorded for this offer.').first().waitFor();
  await page.evaluate(()=>dispatchEvent(new CustomEvent('decentcanopy:canopy-campaign-open',{detail:{campaignId:'initial'}})));
  const dialog=page.locator('#canopy-campaign-dialog'), initial=dialog.locator('[data-cc-campaign="initial"]');
  assert.equal(await initial.locator('[data-cc-terms]').count(),0);
  const termsTip=initial.getByRole('button',{name:'How Original offer works and its terms'});
  await termsTip.click();
  assert.match(await termsTip.locator('[role="tooltip"]').innerText(),/Original terms/);
  await dialog.getByRole('button',{name:'Refresh campaigns'}).click();
  await page.waitForFunction(()=>!document.querySelector('#canopy-campaign-dialog header').inert);
  assert.equal(await initial.locator('[data-cc-terms]').count(),0);
  old.version++;old.terms+=' Revised.';
  const signaturesBeforeJoin=calls.filter(method=>method==='personal_sign').length;
  await initial.locator('[data-cc-join]').click();
  await dialog.getByRole('status').filter({hasText:'The offer changed; review the terms before joining.'}).waitFor();
  assert.equal(calls.filter(method=>method==='personal_sign').length,signaturesBeforeJoin);
  assert.equal(commands.filter(cmd=>cmd==='join').length,0);
  await termsTip.click();
  assert.match(await termsTip.locator('[role="tooltip"]').innerText(),/Revised\./);
  let release;holdSignature=new Promise(resolve=>{release=resolve;});
  await initial.locator('[data-cc-join]').click();
  await dialog.getByRole('status').filter({hasText:'Waiting for your wallet'}).waitFor();
  assert.ok(!commands.includes('join'));release();
  await dialog.getByRole('status').filter({hasText:'Joined'}).waitFor();
  assert.equal(commands.filter(cmd=>cmd==='join').length,1);
  members.push({campaignId:'successor',wallet:a,referrer:b,joinedAt:date(-1)});
  await dialog.getByRole('button',{name:'Refresh campaigns'}).click();
  const resumed=dialog.locator('[data-cc-campaign="successor"]');
  await resumed.getByText('Joined through your referrer').waitFor();
  assert.equal(await resumed.locator('[data-cc-join]').count(),0);
  assert.deepEqual(await resumed.locator('[data-creator-studio]').evaluateAll(nodes=>nodes.map(n=>n.dataset.projectKey)),['first']);
  assert.match(await resumed.innerText(),/Mint before .+ E[DS]T · Claim by .+ E[DS]T/);
  // Optional .eth name gift: the #79 recipient checks, picks or declines; the steward sends a pick back or grants one.
  features.canopyEnsGift = 'canopy-ens-gift-v1';
  offers[1].ensNameGift = { capAsset:'eth', capUnits:'10000000000000000', minLength:5 };
  offers[1].supporterToken = { eligibleWallets:[a], deliveries:[] }; offers[1].terms = supporterReferralSplitTerms(offers[1]);
  assert.match(offers[1].terms, /ENS name gift: /);
  await dialog.getByRole('button',{name:'Refresh campaigns'}).click();
  const gift = resumed.locator('[data-cc-ens]'), nameInput = gift.getByPlaceholder('yourname'), quote = gift.locator('[data-cc-ens-quote]');
  const check = async (text, expected) => { await nameInput.fill(text); await gift.getByRole('button',{name:'Check the name and price'}).click(); await quote.filter({hasText:expected}).waitFor(); };
  await gift.getByText('A .eth name, on us').waitFor();
  await check('abcd', /at least 5/);
  await check('TakenName', /takenname\.eth is taken/);
  await check('WithinTheVacuum.eth', '✓ withinthevacuum.eth is free · 0.002 ETH a year · covered');
  assert.deepEqual(ensReads.filter(([n]) => n === 'isAvailable').map(([, l]) => l), ['takenname', 'withinthevacuum']);
  await gift.getByRole('button',{name:'✍️ Choose'}).click();
  await gift.getByText('Steward review').waitFor();
  await page.keyboard.press('Escape');
  const ensRow = page.locator(`[data-cc-ens-admin="successor|${a}|ens-name"]`);
  await ensRow.getByRole('button',{name:'🪪 Approve · register'}).waitFor();
  await page.evaluate(() => { window.prompt = () => 'Pick one closer to your artist name'; });
  await ensRow.getByRole('button',{name:'↻ Ask for another'}).click();
  await ensRow.getByText('Waiting for their pick').waitFor();
  await page.evaluate(()=>dispatchEvent(new CustomEvent('decentcanopy:canopy-campaign-open',{detail:{campaignId:'successor'}})));
  await gift.getByText('Pick another name · Pick one closer to your artist name').waitFor();
  await gift.getByRole('button',{name:'🙅 No thanks'}).click();
  await gift.getByText('Declined · no name will be registered').waitFor();
  assert.equal(await gift.getByRole('button',{name:'✍️ Choose'}).count(), 0);
  await page.keyboard.press('Escape');
  await page.evaluate(() => dispatchEvent(new CustomEvent('decentcanopy:canopy-campaign-edit',
    {detail:{campaignId:'successor',template:'supporter-referral'}})));
  await manager.getByText('🙅 Declined').waitFor();
  await manager.getByLabel('🪪 Gift a .eth name to').selectOption(b);
  await manager.getByRole('button',{name:'✍️ Sign .eth gift'}).click();
  await manager.getByText('🪪 Gift offered · they pick a name in Campaigns.').waitFor();
  assert.equal(await manager.getByLabel('🪪 Gift a .eth name to').count(), 0, 'every participant now has a gift');
  await ensRow.locator('xpath=..').locator(`[data-cc-ens-admin="successor|${b}|ens-name"]`).waitFor({ state:'attached' });
  await button('New offer · change prizes').click();
  await fill();
  const ensOpt = manager.getByRole('checkbox',{name:/Also offer each #79 recipient a \.eth name/});
  assert.ok(await manager.getByLabel('Max per .eth name (ETH, on Ethereum)').isHidden());
  await ensOpt.check();
  await manager.getByText(/up to 2 × 🪪 \.eth \(≤ 0\.01 ETH each on Ethereum \+ gas/).waitFor();
  assert.ok(await manager.evaluate(d => d.scrollWidth <= d.clientWidth));
  await button('Close referral manager').click();
  assert.ok(!calls.some(m => m === 'eth_sendTransaction' || m === 'eth_signTransaction'));
  assert.deepEqual(errors, []);
  console.log('Passed: referral management, coverage, expansion, rename, consent across refresh, changed terms, pending wallet signature and the .eth name gift (check, choose, send back, decline, grant, opt-in) at 360px. Offline fixtures only.');
} finally { await browser.close(); }
