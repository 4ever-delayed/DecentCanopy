'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const eth = require('../relay/node_modules/ethers');
const W = require('../scripts/ledger-weave');
const R = require('../scripts/creator-records');
const UI = require('../scripts/ledger-thread-ui');
const {collect,reader,publicScope} = require('../relay/ledger-threads');
const {fixture} = require('./fixtures/base-threads.cjs');
const indexed = require('../data/decent-creators.json');
const unrelated = '0x'+'21'.repeat(20);

async function account() {
  const user=eth.Wallet.createRandom(), wallet=user.address.toLowerCase();
  const record=R.validate({format:'decentcanopy-creator',version:2,consent:true,wallet,name:'Fixture performer',bio:'Recordings.',
    previousCid:null,revision:1,updatedAt:new Date().toISOString(),projects:[{key:'music',name:'Fixture band',status:'active',wallet:unrelated}],funds:[],funding:[],journey:[]});
  const message=R.message(record), entry={record,message,signature:await user.signMessage(message),cid:'bafy'+'b'.repeat(50),publishedAt:record.updatedAt};
  const index={...indexed,creators:[...indexed.creators,entry]}, graph=W.project(R.apply({projects:[],associations:[]},index.creators));
  return {record,wallet,user,entry,index,graph,watch:publicScope(index,eth.verifyMessage)};
}
test('ledger declarations fit existing signatures and are scoped to the edited project, including removal',async () => {
  const {record,user,entry}=await account(), other={key:'other',name:'Other project',status:'planning'};
  const base=R.validate({...record,projects:[...record.projects,other],revision:2,previousCid:entry.cid});
  const bind=(r,key,role) => R.setProjectLedgers(r,key,R.parseLedgerLines(`${W.ROUTER} | ${role}`));
  const both=R.validate(bind(bind(base,'other','Other use'),'music','Booking fund'));
  const message=R.message(both);
  assert.deepEqual(R.verify({message,signature:await user.signMessage(message)},eth.verifyMessage),both);
  assert.equal(R.assertNext(both,entry),'next');
  assert.equal(Object.hasOwn(both.projects[0],'ledgers'),false);
  const without=R.setProjectLedgers(both,'music',[]), restored=R.copyProjectAttachments(without,both,'music');
  assert.deepEqual(R.projectLedgers(restored,'music'),[{chainId:8453,address:W.ROUTER,label:'Booking fund'}]);
  assert.deepEqual(R.projectLedgers(without,'music'),[]); assert.deepEqual(R.projectLedgers(without,'other'),R.projectLedgers(both,'other'));
  assert.throws(()=>R.parseLedgerLines(`${eth.ZeroAddress} | Empty`),/non-zero/);
  assert.throws(()=>R.parseLedgerLines('https://etherscan.io/address/'+W.ROUTER),/address/);
  assert.throws(()=>R.setProjectLedgers(base,'music',[{chainId:1,address:W.ROUTER,label:'Wrong chain'}]),/Base/);
  assert.throws(()=>R.setProjectLedgers(base,'music',R.parseLedgerLines(W.ROUTER+'\n'+W.ROUTER)),/duplicate/);
  const old=R.validate({...base,journey:[{...both.journey[0],note:'A normal progress note',evidence:''}]});
  assert.deepEqual(R.projectLedgers(old,'other'),[]);
});

test('one payee without a repo: purpose-specific payouts, fee claims and router permissions remain distinct',async () => {
  const {wallet,graph,watch,record}=await account(), {rpc,now,add,pay}=fixture();
  const read=previous=>collect({provider:rpc,watch,now:()=>now,previous});
  assert.equal(record.projects[0].repositories,undefined); assert.equal(watch.wallets.has(unrelated),false);
  const n=rpc.head-3;
  pay(wallet,'dbusk-pinners',n,1); pay(wallet,'dbusk-live-performers',n,2);
  add('ContributorApprovalUpdated',[wallet,eth.id('unresolved GitHub hash'),true],n,3);
  add('PerformancePaid',[eth.id('unattributed booking'),wallet,2000000n,eth.id('terms')],n,4);
  pay(unrelated,'dbusk-pinners',n,5); pay(wallet,'not-a-reviewed-fund',n,6);
  pay(wallet,'dbusk-playback',rpc.head,0); rpc.duplicates=true;
  const first=await read();
  assert.equal(first.events.length,4); assert.equal(new Set(first.events.map(e=>e.id)).size,4);
  assert.ok(rpc.queries.every(q=>[W.ROUTER,W.ESCROW].includes(q.address) && q.toBlock-q.fromBlock<100 &&
    q.topics.some(t=>Array.isArray(t) && t.includes(eth.zeroPadValue(wallet,32)))));
  const {edges,fresh}=UI.observe(graph,first,null,eth,now);
  assert.equal(fresh.length,0);
  const facts=edges.flatMap(e=>e.evidence);
  assert.deepEqual(facts.filter(e=>e.projectId===W.BUSKING).map(e=>e.label).sort(),['Paid from IPFS pinning fund','Paid from Live performers fund']);
  assert.ok(facts.filter(e=>e.event==='ContributorApprovalUpdated' || e.event==='PerformancePaid').every(e=>e.projectId===null));
  assert.equal(facts.find(e=>e.event==='ContributorApprovalUpdated').amount,undefined);
  assert.ok(edges.every(e=>e.target===`decent-creator:${wallet}`));
  assert.ok(!graph.associations.some(e=>e.type==='repository-link' && e.source.startsWith(`decent-project:${wallet}:`)));
  rpc.head+=3;
  const second=await read(first), next=UI.observe(graph,second,first,eth,now);
  assert.deepEqual(next.fresh.map(e=>e.label),['Paid from Playback fund']);
  assert.equal(UI.observe(graph,second,second,eth,now).fresh.length,0);
  assert.throws(()=>UI.observe(graph,{...second,checkedAt:new Date(now-300000).toISOString()},first,eth,now),/out of date/);
  assert.throws(()=>W.threads(graph,[first.events[0],{...first.events[0],blockHash:eth.id('different')}],eth),/Conflicting/);
  const shrunk={...watch,wallets:new Set([...watch.wallets].filter(w=>w!==wallet))};
  assert.equal((await collect({provider:rpc,watch:shrunk,previous:second,now:()=>now})).events.length,0);
});
test('only an unambiguous linked contract gets a project or creator ENS identity',async()=>{
  const {record,entry}=await account(), old={...record.projects[0],ens:'project.eth'};
  const r=R.setCreatorIdentity({...record,projects:[old,{...old,key:'second',ens:''}]},record,'artist.eth','');
  const attach=(r,key)=>R.setProjectLedgers(r,key,R.parseLedgerLines(unrelated));
  const project=r=>W.project(R.apply({projects:[],associations:[]},[{...entry,record:r}])).projects.find(n=>n.id===W.cid(unrelated));
  assert.equal(project(attach(r,'music')).linkedIdentity.ens,'project.eth');
  assert.equal(project(attach(r,'second')).linkedIdentity.ens,'artist.eth');
  assert.equal(project(attach(attach(r,'music'),'second')).linkedIdentity,undefined);
});
test('watch-party passport links the player and radio, without turning a project link into a payment',()=>{
  const projects=['dmtv','decent-busking','unrelated'].map(id=>({id:`office-project:${id}`,name:id,kind:'project',officeProject:{id}}));
  const g=W.project({projects,associations:[]});
  const active=require('../data/agency-contract-names.json').current['watch-party-escrow.decentbusking'];
  const node=g.projects.find(n=>n.id===W.cid(active)), html=UI.passport(node,g);
  assert.equal(node.contract.reader,false);
  assert.deepEqual(g.associations.filter(a=>a.target===node.id).map(a=>a.type),['contract-link','contract-link']);
  assert.match(html,/data-art-for="office-project:dmtv"/); assert.match(html,/data-art-for="office-project:decent-busking"/);
  assert.doesNotMatch(html,/office-project:unrelated/);
});

test('log scans use bounded larger chunks and subdivide provider range-limit errors',async () => {
  const {wallet,watch}=await account(), {rpc,now,pay}=fixture();
  rpc.maxLogRange=30;
  pay(wallet,'dbusk-pinners',rpc.head-3,1);
  const feed=await collect({provider:rpc,watch,now:()=>now});
  assert.equal(feed.events.length,1);
  assert.ok(rpc.queries.some(q=>q.toBlock-q.fromBlock+1>30),'the initial bounded chunk is retried in smaller ranges');
  assert.ok(rpc.queries.some(q=>q.toBlock-q.fromBlock+1<=30),'subdivided ranges fit the provider limit');
});

test('provider rate limits are rethrown instead of being subdivided as range errors',async () => {
  const {watch}=await account(), {rpc,now}=fixture();
  watch.projects.delete(W.ROUTER); // Start with a multi-block scan, not the single-block router sample.
  let calls=0;
  rpc.getLogs=async()=>{calls++; throw Object.assign(new Error('eth_getLogs: Rate limit reached; try again shortly'),{code:-32005});};
  await assert.rejects(collect({provider:rpc,watch,now:()=>now}),/Rate limit/);
  assert.equal(calls,1);
});

test('a catch-up beyond the bounded scan window remains explicitly marked as a gap',async () => {
  const {watch}=await account(), {rpc,now}=fixture();
  let time=now;
  const first=await collect({provider:rpc,watch,now:()=>time});
  rpc.head+=1200;
  time+=2400000;
  const recovered=await collect({provider:rpc,watch,previous:first,now:()=>time});
  assert.equal(recovered.coverage.gap,true);
  assert.equal(recovered.coverage.from,recovered.coverage.through-999);
});

test('incomplete or noncanonical confirmations do not create a thread; restarts recheck receipts and reorgs reset lights',async () => {
  const {wallet,watch,index,graph}=await account(), {rpc,pay,now}=fixture();
  const l=pay(wallet,'dbusk-pinners',rpc.head-2,1), read=previous=>collect({provider:rpc,watch,previous,now:()=>now});
  for (const change of [{removed:true},{index:8},{transactionHash:eth.id('wrong tx')},{address:unrelated},{blockHash:eth.id('different block')},{data:'0x'}]) {
    rpc.receiptOverride=change;
    await assert.rejects(read(),/Receipt/);
  }
  rpc.receiptOverride={}; rpc.status=0; await assert.rejects(read(),/Receipt/); rpc.status=1;
  const first=await read(), stored={...first,events:[{...first.events[0],amount:'999'}]};
  let writes=0;
  const restarted=reader({provider:rpc,loadIndex:async()=>index,now:()=>now,store:{read:async()=>stored,save:async()=>writes++}});
  assert.equal((await restarted()).events[0].amount,first.events[0].amount); assert.equal(writes,1);
  assert.notEqual((await restarted()).epoch,first.epoch);
  rpc.logs.length=0; rpc.fork.set(l.blockNumber,1); rpc.head++;
  const rebuilt=await read(first);
  assert.notEqual(rebuilt.epoch,first.epoch); assert.deepEqual(rebuilt.events,[]);
  assert.equal(UI.observe(graph,rebuilt,first,eth,now).fresh.length,0);
  rpc.getNetwork=async()=>({chainId:1n});
  await assert.rejects(read(),/Not Base/);
  const offline=await reader({provider:null,loadIndex:()=>assert.fail('do not fetch without a reader')})();
  assert.equal(offline.status,'unavailable'); assert.equal(offline.events,undefined);
  const broken=await reader({provider:rpc,loadIndex:async()=>{throw Error('internal detail');}})();
  assert.equal(broken.status,'unavailable'); assert.doesNotMatch(JSON.stringify(broken),/internal detail/);
});

test('an interrupted observation resets the baseline even for a client that missed the failed poll',async () => {
  const {index,wallet,graph}=await account(), {rpc,now,pay}=fixture();
  let time=now, online=true;
  const observe=reader({provider:rpc,loadIndex:async()=>{if(!online) throw Error('offline');return index;},now:()=>time});
  const first=await observe(); assert.equal(first.status,'observed');
  online=false; time+=31000; assert.equal((await observe()).status,'unavailable');
  online=true; time+=31000; rpc.head+=30;
  pay(wallet,'dbusk-pinners',rpc.head-2,0);
  const recovered=await observe();
  assert.equal(recovered.events.length,1); assert.notEqual(recovered.epoch,first.epoch);
  assert.deepEqual(UI.observe(graph,recovered,first,eth,time).fresh,[]);
});

test('only a fee matching the documented performer booking gains a Busking leg; a fund deposit is not a booking claim', async () => {
  const payee='0x405bb3cdf23833bb27bad6629b7cd4f01688235f', terms='0xf2b2a6f65f7496a189abe438d6ef36eb0be29ff4b5608aeb0a9f4d6e19c2199d';
  const {rpc,add,now}=fixture(), watch={wallets:new Set([payee,unrelated]),projects:new Map([[W.ESCROW,new Set([W.BUSKING])]])};
  const booking=eth.id(W.booking);
  for (const [i,args] of [[booking,payee,20000000n,terms],[booking,payee,2000000n,terms],
      [eth.id('different booking'),payee,20000000n,terms],[booking,unrelated,20000000n,terms],
      [booking,payee,20000000n,eth.id('different terms')],[booking,payee,30000000n,terms]].entries()) {
    add('PerformancePaid',args,rpc.head-3,i);
  }
  const feed=await collect({provider:rpc,watch,now:()=>now});
  const facts=feed.events.map(row=>({...W.classify(row,eth),i:row.logIndex}));
  assert.equal(facts.length,6);
  assert.deepEqual(facts.filter(f=>f.projectId).map(f=>f.i).sort(),[0,1]);
  assert.ok(facts.every(f=>f.label==='Performer fee claimed' && (f.projectId===W.BUSKING ? f.source===W.sources.booking : f.source===W.sources.escrow)));
  assert.ok(rpc.queries.every(q=>q.address===W.ESCROW),'deposits are not performance payments');
});
