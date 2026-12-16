// Offline browser regression: real native DOM, signed-record validation and map panel;
// all requests are intercepted. No real wallet, relay, IPFS node or chain connection.
const { chromium } = require('playwright');
const { Wallet, getBytes, verifyMessage } = require('../relay/node_modules/ethers');
const Records = require('./creator-records');
const { join, resolve, extname, sep } = require('node:path');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const root = resolve(__dirname, '..'), home = 'http://localhost:8745';
const types = { '.mjs':'text/javascript', '.js':'text/javascript', '.html':'text/html', '.json':'application/json', '.css':'text/css' };
const user = Wallet.createRandom(), me = user.address.toLowerCase(), entries = [], signed = [];
const old = '0x'+'11'.repeat(20), inviter = '0x'+'22'.repeat(20), other = '0x'+'33'.repeat(20);

async function main() {
  const { splitReferralPayload } = await import('./canopy-referral-plan.mjs');
  const { firstProjectAuthorization } = await import('./first-project-campaigns.mjs');
  const date = days => new Date(Date.now()+days*86400000).toISOString();
  const campaign = { id:'split', status:'published', version:1, remainingAwards:2, paidUnits:'0',
    ...splitReferralPayload({ title:'Invite', rewardUnits:'12', creatorRewardUnits:'31', maxAwards:2,
      startsAt:date(-1), endsAt:date(1), claimDeadline:date(2), curatedReferrers:[inviter,other] }) };
  const link = { recordWallet:old, currentWallet:me };
  const promo = { campaigns:[campaign], members:[{ wallet:old, referrer:inviter, campaignId:'split' }], claims:[],
    features:{ supporterReferralSplit:campaign.qualificationVersion }, revision:1, routerAddress:require('../payroll-assets.json').routerAddress,
    inviters:[{ wallet:old, referrer:inviter }], profileLinks:{ [old]:link, [me]:link } };
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  try {
    const page = await browser.newPage({ viewport:{ width:375, height:820 }, reducedMotion:'reduce' });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.exposeFunction('testSign', hex => user.signMessage(getBytes(hex)));
    await page.addInitScript(({address, old}) => {
      localStorage.setItem('decentcanopy-tour-v1','done');
      const locked = location.search.includes('locked');
      let accounts = locked ? [] : [address], chain = locked ? '0x1' : '0x2105';
      const currentEvents = {}, oldEvents = {};
      window.prompts = [];
      const current = { request: async ({ method, params }) => {
        if (method === 'eth_chainId') return chain;
        if (method === 'eth_accounts') return accounts;
        window.prompts.push(method);
        if (method === 'eth_requestAccounts' || method === 'wallet_requestPermissions') {
          if (!window.allow) throw Object.assign(Error('Cancelled'), {code:4001});
          accounts = [window.allow]; return accounts;
        }
        if (method === 'wallet_switchEthereumChain') { chain = params[0].chainId; currentEvents.chainChanged(chain); return null; }
        if (method === 'personal_sign') {
          currentEvents.accountsChanged(accounts); currentEvents.chainChanged(chain);
          if (params[1].toLowerCase() !== address) throw Error('Wrong signer');
          return window.testSign(params[0]);
        }
        throw Error(`Unsupported test wallet method ${method}`);
      }, on(event, fn) { currentEvents[event] = fn; } };
      if (location.search.includes('canopyReferral')) sessionStorage.setItem('fixture-migration','1');
      if (!sessionStorage.getItem('fixture-migration')) { window.ethereum = current; return; }
      const original = window.ethereum = { on(event, fn) { oldEvents[event] = fn; }, async request({method}) {
        if (method === 'eth_chainId') return '0x2105';
        if (method === 'eth_accounts') return [old];
        window.prompts.push(`old:${method}`); throw Error('Old wallet prompted');
      } };
      window.staleEvents = () => { oldEvents.accountsChanged([old]); oldEvents.chainChanged('0x1'); oldEvents.disconnect(); };
      window.selected = () => window.ethereum === original && window.CanopyWalletAccounts.provider === current;
      addEventListener('eip6963:requestProvider', () => {
        for (const [name,provider] of [['Ambire',original],['MetaMask',current],['MetaMask',current]]) {
          const info = {name, uuid:name, rdns:`test.${name}`};
          dispatchEvent(new CustomEvent('eip6963:announceProvider', {detail:{info,provider}}));
        }
      });
    }, {address:me,old});
    await page.route('**/*', async route => {
      const u = new URL(route.request().url());
      if (u.protocol === 'blob:' || u.protocol === 'data:') return route.continue();
      if (u.pathname.endsWith('/data/decent-creators.json')) return route.fulfill({ json:{ version:1, updatedAt:new Date().toISOString(), creators:entries } });
      if (u.pathname.endsWith('/dist/ethers.umd.min.js')) return route.fulfill({ contentType:'text/javascript', path:join(root,'relay/node_modules/ethers/dist/ethers.umd.min.js') });
      if (u.pathname === '/api/promotions') {
        if (route.request().method() === 'POST') {
          const body = route.request().postDataJSON();
          assert.equal(verifyMessage(firstProjectAuthorization(body),body.signature).toLowerCase(),me);
          assert.equal(body.address.toLowerCase(),me);
          assert.deepEqual(body.command,{ revision:1, action:'join', campaignId:'split', referrer:inviter, acceptTerms:true, termsVersion:1 });
          promo.members.push({wallet:me,referrer:inviter,campaignId:'split'});
        }
        return route.fulfill({json:promo});
      }
      if (u.origin === 'https://test-relay.invalid' && u.pathname === '/requests') {
        const envelope = JSON.parse(route.request().postData()), record = Records.verify(envelope, verifyMessage);
        Records.assertNext(record, entries[0]); assert.equal(record.wallet, me);
        const cid = 'bafy' + (signed.length ? 'b' : 'a').repeat(55);
        entries.splice(0, entries.length, { ...envelope, record, cid }); signed.push(record);
        return route.fulfill({ json:{ status:'published', cid } });
      }
      if (u.origin !== home) return route.abort();
      const path = resolve(root, '.' + (u.pathname === '/' ? '/index.html' : u.pathname));
      if (!path.startsWith(root + sep)) return route.abort();
      if (u.pathname === '/community-rewards.json') {
        const cfg = JSON.parse(await fs.readFile(path)); cfg.relay = { url:'https://test-relay.invalid' }; return route.fulfill({json:cfg});
      }
      return route.fulfill({ path, contentType:types[extname(path)] }).catch(() => route.abort());
    });
    await page.goto(`${home}/?canopy=creators`);
    await page.waitForFunction(() => window.CanopyProjectStart && window.GTPData);
    await page.evaluate(async address => {
      const { mountInviterCard } = await import('./scripts/canopy-inviter-card.mjs?v=20261205-project-start');
      const a = '0x'+'22'.repeat(20), b = '0x'+'33'.repeat(20), c = { id:'ref', application:'decentcanopy',
        template:'supporter-referral', qualificationVersion:'canopy-supporter-referral-v1', fund:'dcanopy-referral',
        title:'Invite', status:'published', remainingAwards:1, asset:'eth', rewardUnits:'30000000000000',
        startsAt:new Date(Date.now()-3600000).toISOString(), endsAt:new Date(Date.now()+3600000).toISOString() };
      const state = { campaigns:[c], members:[a,b].map(wallet=>({campaignId:'ref',wallet,referrer:''})), claims:[] };
      window.testJoins = [];
      mountInviterCard({ invite:{campaignId:c.id, referrer:a}, campaigns:{state:()=>state, viewer:()=>address,
        withBusy:cb=>cb(), join:async (campaignId,referrer)=>{window.testJoins.push(referrer); state.members.push({campaignId,wallet:address,referrer});},
        openDialog(){}, creators:async()=>({creators:[]})} });
    }, me);
    const invite = page.locator('.cc-inviter');
    await invite.locator('[role=radio]').nth(1).click(); await invite.locator('[data-view=ask] [type=submit]').click();
    await invite.locator('[name=project]').waitFor();
    assert.deepEqual(await page.evaluate(()=>window.testJoins), ['0x'+'33'.repeat(20)]);

    const url = `${home}/?canopyReferral=split&ref=${other}`;
    await page.goto(`${url}&locked`);
    const choices = invite.locator('[data-inviter-wallets] button'), connect = choices.filter({hasText:'MetaMask'});
    await connect.waitFor();
    assert.equal(await choices.count(),2);
    assert.equal(await invite.locator('[name=project]').isVisible(),false);
    assert.deepEqual(await page.evaluate(()=>window.prompts),[]);
    await connect.click();
    await invite.getByText(/Connection cancelled/).waitFor();
    await page.evaluate(wrong=>{window.allow=wrong;},other);
    await connect.click();
    await invite.getByText(/Select 0x.*in MetaMask/).waitFor();
    assert.equal(await page.locator('#wallet-address-label').getAttribute('title'),old);
    await page.evaluate(address=>{window.allow=address;},me);
    await connect.click();
    await invite.getByRole('button',{name:/Switch to Base/}).click();
    await invite.locator('[data-view=ask] [type=submit]:enabled').waitFor();
    assert.deepEqual(await page.evaluate(()=>window.prompts),['eth_requestAccounts','eth_requestAccounts','wallet_requestPermissions','wallet_switchEthereumChain']);
    await invite.getByText('Close referral').click();
    await page.locator('#wallet-connect-button').click();
    await page.locator('#canopy-wallet-picker').getByText('Ambire').click();
    await page.goto(url);
    const chosen = invite.locator('[role=radio][aria-checked=true]');
    await page.waitForFunction(()=>window.selected());
    await page.evaluate(()=>window.staleEvents());
    assert.equal(await page.locator('#wallet-address-label').getAttribute('title'),me);
    assert.equal(await invite.locator('[data-inviter-account] .wallet-short').getAttribute('title'),me);
    assert.match(await invite.locator('[data-inviter-account]').innerText(),/MetaMask.*Base/);
    assert.equal(await chosen.getAttribute('data-wallet'),inviter);
    assert.deepEqual(await page.evaluate(()=>window.prompts),[]);
    await invite.locator('[data-view=ask] [type=submit]').click();
    const name = invite.locator('[name=project]'); await name.fill('Porch Radio');
    assert.equal(promo.members.length,2);
    assert.deepEqual(await page.evaluate(()=>window.prompts),['personal_sign']);
    await invite.getByRole('button',{name:'Start my project'}).click();
    const card = page.locator('.creator-start[open]');
    assert.equal(await card.locator('.start-emblems button').count(), 13);
    assert.ok(await card.evaluate(e=>e.scrollWidth <= e.clientWidth+1));
    await card.locator('.start-pyramid').click(); await page.locator('.creator-start-film button').click();
    await card.locator('.start-emblems button').first().click(); await page.locator('.creator-start-offer[open] [data-offer=back]').click();
    await card.locator('textarea').fill('Neighborhood field recordings.');
    await card.locator('[data-file]').setInputFiles(join(root,'assets/creator-canopy/logos/rehearsal-mic.webp'));
    await card.locator('[data-thumb]:visible').waitFor();
    await card.getByRole('button',{name:'Preview my project'}).click();
    await card.locator('[data-continue]').click();
    await card.locator('[data-review-status]').filter({hasText:'Your draft is unchanged'}).waitFor();
    assert.equal(await page.locator('#creator-dialog[open]').count(),0);
    await card.locator('[data-omit]').check(); await card.locator('[data-continue]').click();
    await page.locator('#creator-name').fill('Porch Collective');
    assert.equal(await page.locator('#creator-bio').evaluate(el => el.validity.valueMissing),true);
    await page.locator('#creator-bio').fill('We make radio together on our porch.');
    assert.equal(await page.locator('#creator-public-consent').isChecked(),false);
    assert.equal(await page.locator('#creator-projects [data-field=name]').inputValue(),'Porch Radio');
    assert.equal(signed.length,0);
    async function publish() {
      await page.locator('#creator-public-consent').check(); await page.locator('#creator-publish').click();
      await page.locator('#creator-published-panel:visible').waitFor();
      await page.locator('#creator-published-panel').click();
      await page.locator('#details-panel.open .decent-project-panel [data-creator-studio]').waitFor();
      assert.equal(await page.evaluate(()=>window.selected()),true);
      await page.locator(`#details-panel [data-creator-view="decent-creator:${me}"]`).first().click();
      await page.locator('#details-panel.open .creator-project-card').first().waitFor();
    }
    await publish();
    assert.equal(signed[0].projects[0].image,'');
    assert.equal(await page.evaluate(async owner => {
      const { mintWallet } = await import('./scripts/supporter-mint-session.mjs');
      const wallet = await mintWallet(owner).getWallet();
      return (await wallet.signer.getAddress()).toLowerCase();
    }, me),me);
    const panel = page.locator('#details-panel.open');
    await panel.locator('[data-creator-add-project]').click();
    await card.locator('[name=project]').fill('Second porch');
    await card.getByRole('button',{name:'Start my project'}).click();
    await card.getByRole('button',{name:'Preview my project'}).click();
    await card.locator('[data-continue]').click();
    await publish();
    assert.equal(signed.length,2); assert.equal(signed[1].projects.length,2);
    assert.deepEqual(signed[1].projects[0],signed[0].projects[0]);
    const buttons = await panel.locator('[data-creator-studio]').evaluateAll(nodes=>nodes.map(n=>[n.tagName,n.dataset.creatorWallet,n.dataset.projectKey]));
    assert.deepEqual(buttons,signed[1].projects.map(p=>['BUTTON',me,p.key]));
    for (const p of signed[1].projects) {
      const row=panel.locator('.creator-project-card').filter({has:page.locator(`button[data-creator-studio][data-project-key="${p.key}"]`)});
      await row.locator('summary').click(); await row.locator('[data-creator-studio]').click();
      const mint=page.getByRole('dialog',{name:'Design your edition'}); await mint.waitFor();
      assert.equal(await mint.getByLabel('Edition name').inputValue(),`${p.name} Supporter`);
      await mint.getByRole('button',{name:'Close Supporter mint'}).click();
    }
    assert.equal(await panel.locator('[data-creator-series]').count(),2);
    assert.equal(await page.evaluate(()=>window.prompts.some(method=>method.startsWith('old:'))),false);
    await page.goto(url);
    await page.waitForFunction(()=>window.selected());
    assert.equal(await page.locator('#wallet-address-label').getAttribute('title'),me);
    assert.deepEqual(errors,[]);
    console.log('PASS: migrated wallet selection, original inviter, signed join, profile and mint signer; both native mint cards. Offline fixtures only.');
  } finally { await browser.close(); }
}
main().catch(error=>{ console.error(error); process.exitCode=1; });
