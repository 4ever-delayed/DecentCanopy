import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve,sep,extname} from 'node:path';
import {existsSync} from 'node:fs';
const require = createRequire(import.meta.url), {chromium} = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const eth = require('../../relay/node_modules/ethers'), R = require('../../scripts/creator-records');
const root = process.cwd(), home = 'http://127.0.0.1:41873', client = eth.Wallet.createRandom();
const me = client.address.toLowerCase(), when = new Date().toISOString();
const record = R.validate({format:'decentcanopy-creator',version:2,consent:true,revision:1,updatedAt:when,previousCid:null,
  name:'Test creator',bio:'A musician',wallet:me,projects:[],funding:[],funds:[],journey:[]});
const message = R.message(record), entries = [{message,record,signature:await client.signMessage(message),cid:'bafy'+'a'.repeat(51),publishedAt:when}];
const project = {id:'2961',title:'Public musician',slug:'public-musician',descriptionSummary:'A weekly live show',updatedAt:when,
  status:'ACTIVE',reviewStatus:'LISTED',addresses:[{networkId:8453,isRecipient:true,address:'0x'+'6'.repeat(40)}]};
const browser = await chromium.launch();
try {
  const page = await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const errors = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.exposeFunction('testSign',hex=>client.signMessage(eth.getBytes(hex)));
  await page.addInitScript(address=>{
    localStorage.setItem('decentcanopy-tour-v1','done');
    window.ethereum={on(){},removeListener(){},request:async ({method,params})=>{
      if (method==='eth_chainId') return '0x2105';
      if (method==='eth_accounts') return [address];
      if (method==='personal_sign') return window.testSign(params[0]);
      throw new Error(`Unexpected wallet request ${method}`);
    }};
  },me);
  await page.route('**/*',async route=>{
    const u = new URL(route.request().url());
    if (u.pathname.endsWith('/data/decent-creators.json')) return route.fulfill({json:{version:1,updatedAt:when,creators:entries}});
    if (u.pathname.endsWith('/dist/ethers.umd.min.js')) return route.fulfill({path:resolve(root,'relay/node_modules/ethers/dist/ethers.umd.min.js')});
    if (u.pathname==='/api/promotions') return route.fulfill({json:{campaigns:[],members:[],claims:[],features:{},inviters:[]}});
    if (u.hostname==='core.v6.giveth.io') {
      const {query} = route.request().postDataJSON();
      const row = query.includes('3572') ? {...project,id:'3572',title:'University',slug:'university',addresses:[]} : project;
      return route.fulfill({json:{data:{[query.includes('BySlug')?'projectBySlug':'project']:row}}});
    }
    if (u.pathname==='/requests') {
      const body = route.request().postDataJSON(), next = R.verify(body,eth.verifyMessage);
      R.assertNext(next,entries[0]);
      assert.equal(next.wallet,me);
      const cid = 'bafy' + (next.revision===2?'b':'c').repeat(51);
      entries[0]={...body,record:next,cid,publishedAt:when};
      return route.fulfill({json:{status:'published',cid}});
    }
    if (u.origin!==home) return route.abort();
    const path = resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
    if (!path.startsWith(root+sep) || !existsSync(path)) return route.abort();
    return route.fulfill({path,contentType:extname(path)==='.mjs'?'text/javascript':undefined});
  });
  const go = async () => {
    await page.goto(`${home}/?canopy=radar`,{waitUntil:'domcontentloaded'});
    await page.locator('#radar-index').waitFor();
    await page.waitForFunction(wallet=>window.decentCanopyWallet?.address?.toLowerCase()===wallet,me);
  };
  await page.goto(`${home}/`,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.CanopyWeave?.currentGraph);
  for (const width of [1360,390]) {
    await page.setViewportSize({width,height:844});
    await page.locator('#canopy-map').click({trial:true});
  }
  await page.locator('#canopy-map').selectOption('radar');
  await page.locator('#radar-index').waitFor();
  const select = page.locator('#radar-index'), panel = page.locator('#details-panel.open');
  assert.equal(await page.locator('#canopy-map').inputValue(),'radar');
  assert.equal(await page.evaluate(()=>CanopyWeave.currentGraph().projects.length),4);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  if (process.env.RADAR_PREVIEW) await page.screenshot({path:process.env.RADAR_PREVIEW});
  await select.selectOption('radar:giveth');
  await panel.getByText('Find funding for your project',{exact:false}).waitFor();
  await panel.locator('[name=tag]').selectOption('changing');
  await panel.locator('[name=observation]').fill('Round opens next week.');
  await panel.getByText('Sign & share report').click();
  await panel.getByText('Published.',{exact:false}).waitFor();
  assert.equal(entries[0].record.journey.length,1);
  await go();
  await select.selectOption('radar:giveth');
  await panel.getByText('Round opens next week.').waitFor();
  await page.locator('#close-details').click();
  await page.locator('#radar-controls [data-radar-add]').click();
  const form = page.locator('#radar-entry');
  await form.locator('[name=website]').fill('https://www.giveth.io/project/public-musician?roundId=239');
  await form.locator('[data-radar-import]').waitFor();
  assert.equal(await form.locator('[name=label]').inputValue(),project.title);
  await form.locator('[data-radar-close]').click();
  await select.selectOption('radar:giveth:2961');
  assert.equal(await panel.locator('[data-creator-studio]').count(),0);
  await panel.locator('[data-use-project]').click();
  const start = page.locator('.creator-start[open]');
  assert.equal(await start.locator('[name=description]').inputValue(),project.descriptionSummary);
  assert.equal(await start.locator('[name=project]').inputValue(),project.title);
  await start.locator('[data-step=story] [type=submit]').click();
  await start.locator('[data-step=preview] .inviter-confirm').click();
  await page.locator('#creator-form').waitFor();
  assert.equal(await page.locator('#creator-projects [data-field=website]').inputValue(),'https://giveth.io/project/public-musician');
  assert.equal(entries[0].record.revision,2,'import must not publish');
  await go();
  await page.evaluate(address=>{
    const current = window.decentCanopyWallet;
    window.changeRadarWallet = account=>{
      window.decentCanopyWallet={...current,address:account};
      window.dispatchEvent(new CustomEvent('decentcanopy:wallet-change',{detail:window.decentCanopyWallet}));
    };
    const usdc=CanopyWeave.USDC, handler='0x7a5d2a00a25b95fd8739bc52cd79f8f971c37ca1';
    const abi=new ethers.Interface(['event Transfer(address indexed from,address indexed to,uint256 amount)',
      'event DonationMade(address indexed recipient,uint256 amount,address indexed token,bytes data)']);
    const tx=ethers.id('payment'), blockHash=ethers.id('block');
    const log=(address,index,name,args)=>({transactionHash:tx,blockHash,address,index,...abi.encodeEventLog(name,args)});
    const logs=['6','7'].flatMap((n,i)=>{
      const target='0x'+n.repeat(40);
      return [log(usdc,2*i,'Transfer',[address,target,99]),log(handler,2*i+1,'DonationMade',[target,99,usdc,'0x'])];
    });
    window.ethers={...ethers,JsonRpcProvider:class {
      destroy() {}
      async send(){return '0x2105';}
      async getNetwork(){return {chainId:8453n};}
      async getBlockNumber(){return 300;}
      async getBlock(){return {number:298,hash:blockHash};}
      async getLogs(filter){return logs.filter(l=>l.address===filter.address);}
      async getTransactionReceipt(){return {hash:tx,blockNumber:297,blockHash,status:1,logs};}
    }};
    changeRadarWallet('0x'+'8'.repeat(40));
    changeRadarWallet(address);
  },me);
  await page.waitForFunction(()=>DecentForYouItems.get('giveth')?.length===2);
  assert.equal(await page.evaluate(()=>JSON.stringify(CanopyWeave.currentGraph()).includes('Supported')),false);
  await page.evaluate(()=>changeRadarWallet('0x'+'8'.repeat(40)));
  assert.equal(await page.evaluate(()=>DecentForYouItems.get('giveth').length),0);
  await page.evaluate(address=>changeRadarWallet(address),me);
  await page.waitForFunction(()=>DecentForYouItems.get('giveth')?.length===2);
  await page.evaluate(()=>document.querySelector('[data-for-you-open]').click());
  await page.locator('[data-radar-key]').filter({hasText:'Unidentified'}).locator('[data-hide-radar]').click();
  assert.equal(entries[0].record.revision,2,'dismissal must not publish');
  await page.locator('[data-share-support]').click();
  await page.getByText('Published your signed connection.').waitFor();
  assert.equal(entries[0].record.journey.at(-1).note,'Supported Public musician');
  assert.ok(!entries[0].message.includes(eth.id('payment')));
  assert.deepEqual(errors,[]);
  console.log('Radar: mobile map, signed timeline, Giveth prefill, private reminders, wallet switch, dismissal and signed attribution passed.');
} finally { await browser.close(); }
