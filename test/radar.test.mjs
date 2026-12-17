import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {COMMUNITY,HANDLER,projectSlug,readProject,recipientsFor} from '../scripts/giveth.mjs';
import {attachment,linked,matches,projection,reportEntry,signedEntry,targetKey} from '../scripts/radar.mjs';
import {ALLO,MANAGER,concentration,organizations} from '../scripts/radar-organizations.mjs';

const require=createRequire(import.meta.url);
const eth=require('../relay/node_modules/ethers'), R=require('../scripts/creator-records'), {USDC}=require('../scripts/ledger-weave');
const payer='0x'+'1'.repeat(40), other='0x'+'2'.repeat(40), musician='0x'+'3'.repeat(40), university='0x'+'4'.repeat(40);
const tx=eth.id('checkout'), blockHash=eth.id('canonical'), hash=eth.id('alternate');
const abi=new eth.Interface(['event Transfer(address indexed from,address indexed to,uint256 amount)',
  'event DonationMade(address indexed recipientAddress,uint256 amount,address indexed tokenAddress,bytes data)',
  'event VoteCast(address voter,bytes32 proposalId,uint256 support,uint256 weight,string reason)',
  'event PoolFunded(uint256 indexed poolId,uint256 amount,uint256 fee)','function fundPool(uint256,uint256)']);
const event=(address,index,name,args)=>({address,index,transactionHash:tx,blockHash,blockNumber:99,...abi.encodeEventLog(name,args)});
const checkout=legs=>legs.flatMap(([to,amount],i)=>[
  event(USDC,i*2,'Transfer',[payer,to,amount*1e6]),event(HANDLER,i*2+1,'DonationMade',[to,amount*1e6,USDC,'0x'])]);
function reader(logs) {
  const receipt={hash:tx,status:1,from:other,blockNumber:99,blockHash,logs};
  const provider={getNetwork:async()=>({chainId:8453n}),getTransactionReceipt:async()=>receipt,
    getBlock:async()=>({hash:blockHash,number:101})};
  return {receipt,provider,eth,head:101};
}
test('two checkouts collapse repeat recipients, skip the platform and attribute actual transfers only',async()=>{
  const found=new Set();
  for (const legs of [[[musician,10],[COMMUNITY,1]],[[musician,10],[university,10],[COMMUNITY,2]]]) {
    const opts=reader(checkout(legs));
    for (const to of await recipientsFor(tx,new Set([payer]),opts)) found.add(to);
    assert.equal((await recipientsFor(tx,new Set([other]),opts)).size,0);
  }
  assert.deepEqual([...found],[musician,university]);
  for (const logs of [checkout([[other,1]]).slice(0,1),[...checkout([[other,1]]).slice(0,1),checkout([[other,2]])[1]],
    [checkout([[other,1]])[0],{...checkout([[other,1]])[1],address:other}]]) {
    assert.equal((await recipientsFor(tx,new Set([payer]),reader(logs))).size,0);
  }
});
test('wrong network, forked, reverted, duplicated or unconfirmed events cannot become discoveries',async()=>{
  for (const alter of [o=>o.provider.getNetwork=async()=>({chainId:1n}),o=>o.head=100,o=>o.receipt.status=0,
    o=>o.provider.getBlock=async()=>({hash}),o=>o.receipt.logs.push(o.receipt.logs[0]),o=>o.receipt.logs[0].removed=true]) {
    const opts=reader(checkout([[other,1]])); alter(opts);
    await assert.rejects(recipientsFor(tx,new Set([payer]),opts));
  }
});
const source={id:'2961',website:'https://giveth.io/project/live',name:'Music',description:'Original',image:'https://example.org/art.png',recipients:[musician]};
test('a round URL resolves to a stable active listing; hidden, unavailable and ambiguous are different states',async()=>{
  const url='https://www.giveth.io/project/live?roundId=239';
  assert.equal(projectSlug(url),'live');
  for (const input of ['http://giveth.io/project/live','https://giveth.io.example.com/project/live','https://me@giveth.io/project/live'])
    assert.throws(()=>projectSlug(input));
  const row={id:'2961',slug:'live',title:'Music',status:'ACTIVE',reviewStatus:'LISTED',updatedAt:new Date().toISOString(),
    addresses:[{networkId:8453,isRecipient:true,address:musician},{networkId:1,isRecipient:true,address:other}]};
  const get=async()=>Response.json({data:{project:row,projectBySlug:row}});
  assert.equal((await readProject(url,get)).website,source.website);
  assert.deepEqual((await readProject('2961',get)).recipients,[musician]);
  assert.equal(matches(musician,new Map([['a',source],['b',source]])),null);
  row.reviewStatus='UNLISTED';
  assert.equal(await readProject(url,get),null);
  await assert.rejects(readProject(url,async()=>new Response('',{status:503})),/503/);
});
const project={...source,key:'a',status:'active',description:'Canopy override'};
const record=journey=>R.validate({format:'decentcanopy-creator',version:2,revision:1,updatedAt:new Date().toISOString(),
  consent:true,previousCid:null,wallet:payer,name:'Artist',projects:[project],funds:[],funding:[],journey});
const graph=r=>R.apply({projects:[],associations:[]},[{record:r,cid:'bafy'+'a'.repeat(51)}]);
test('refresh follows stable ID through rename, keeps overrides, signed bytes and one external blip',()=>{
  const r=record([attachment('a',source,eth)]), before=R.message(r);
  assert.equal(linked(r.journey[0]).id,'2961');
  const projects=new Map([['2961',{...source,name:'Renamed',website:'https://giveth.io/project/new',description:'Changed'}]]);
  const node=projection(graph(r),projects,[],eth,false).projects.find(n=>n.creatorProjectKey);
  assert.equal(node.name,'Renamed'); assert.equal(node.description,'Canopy override');
  assert.equal(node.websiteUrl,'https://giveth.io/project/new');
  assert.equal(R.message(node.creatorRecord),before);
  const radar=projection(graph(r),projects,[targetKey(eth,musician)],eth,true);
  assert.equal(radar.projects.filter(n=>n.kind==='project').length,1);
  assert.equal(radar.projects.some(n=>n.kind==='mystery'),false);
  const offline=projection(graph(r),new Map([['2961',{id:'2961',unavailable:true}]]),[],eth,false);
  assert.equal(offline.projects.find(n=>n.creatorProjectKey).name,'Music');
});
test('no donor, raw recipient, transaction, draft or amount leaks into mystery blips; only signed sharing adds a name',()=>{
  const projects=new Map([['2961',source]]), mystery=targetKey(eth,other);
  const publicGraph=projection(graph(record([])),projects,[mystery,mystery],eth,true);
  assert.equal(publicGraph.projects.filter(n=>n.kind==='mystery').length,1);
  for (const secret of [payer,other,tx,'Artist','amount']) assert.ok(!JSON.stringify(publicGraph).includes(secret));
  const signed=graph(record([signedEntry({source,role:'supported',kind:'project'},eth)]));
  assert.equal(projection(signed,projects,[],eth,true).associations.filter(e=>e.sourceLabel==='Supported').length,1);
  signed.projects[0].creatorDraft=true;
  assert.equal(projection(signed,projects,[],eth,true).projects.some(n=>n.kind==='creator'),false);
});
test('organization history keeps conflicting dated reports, supporting links and later changes without a verdict',()=>{
  const org={name:'People',website:'https://example.org/',kind:'organization',role:'spotted'};
  const item={...org,websiteUrl:org.website};
  const history=[signedEntry(org,eth),{...reportEntry(item,'caution','Round closed.','https://example.org/news'),date:'2026-01-01'},
    {...reportEntry(item,'followup','Open again.',''),date:'2026-02-01'}];
  const nodes=projection(graph(record(history)),new Map(),[],eth,true).projects.filter(n=>n.name===org.name);
  assert.equal(nodes.length,1);
  assert.deepEqual(nodes[0].reports.map(t=>t.text),['Open again.','Round closed.']);
  assert.equal(nodes[0].reports[1].evidence,'https://example.org/news');
  assert.throws(()=>reportEntry(item,'caution','Untrusted link','javascript:void(0)'));
});
test('Builder votes require registry linkage; Allo funding requires a matching direct call, not receipt activity alone',async()=>{
  const vote=event(other,2,'VoteCast',[payer,tx,1,2,'']), funded=event(ALLO,3,'PoolFunded',[5,100,2]);
  let registered=musician, amount=101;
  const adapter={...eth,JsonRpcProvider:class {
    destroy() {}
    async send(){return '0x2105';}
    async getBlock(){return {hash:blockHash,number:100};}
    async getLogs(filter){return filter.address?[funded]:[vote];}
    async getTransactionReceipt(){return {...reader([vote,funded]).receipt,from:payer,to:ALLO};}
    async getTransaction(){return {blockHash,data:abi.encodeFunctionData('fundPool',[5,amount])};}
  },Contract:class {
    constructor(addr){this.addr=addr;}
    async token(){return musician;}
    async name(){return 'Example DAO';}
    async getAddresses(){assert.equal(this.addr,MANAGER);return [null,null,university,registered];}
  }};
  assert.deepEqual(await organizations(new Set([payer]),adapter),[]);
  registered=other; amount=102;
  const found=await organizations(new Set([payer]),adapter);
  assert.deepEqual(found.map(o=>o.governor),[other,ALLO]);
  assert.ok(!JSON.stringify(found).includes(payer));
  assert.deepEqual(await organizations(new Set([university]),adapter),[]);
});
test('treasury concentration aggregates repeated destinations and distinguishes zero from unavailable',()=>{
  assert.deepEqual(concentration([{to:other,value:3n},{to:other,value:4n},{to:musician,value:3n}]),{total:10n,count:2,percent:70});
  assert.equal(concentration([]).percent,null);
});
