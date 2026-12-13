import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readAgencyTree, registrationPlan } from '../scripts/agency-contract-names.mjs';
import { ENS_MAINNET } from '../scripts/vendor/busking/ens-name-gift.mjs';
const require = createRequire(import.meta.url), eth = require('../relay/node_modules/ethers');
const catalog = require('../data/agency-contract-names.json');
const address = catalog.current['seller-listings.decentmarket'], account = '0x'+'11'.repeat(20);
const name = 'seller-listings.decentmarket.decentagency.eth', node = eth.namehash(name);
const parent = {node:eth.namehash('decentmarket.decentagency.eth'),owner:account,wrapped:true};
const child = {node,owner:account,resolver:ENS_MAINNET.publicResolver};
const plan = args => registrationPlan(eth,{name,address,parent,child,account,record:'0x',code:'0x6000',...args});
test('every indexed address has one disposition and all proposed parents are documented project names',()=>{
  const groups = {...catalog.current,...catalog.legacy}, addresses = [...Object.values(groups),...Object.keys(catalog.review),...Object.keys(catalog.excluded)];
  assert.equal(addresses.length,new Set(addresses).size);
  const {profiles} = require('../data/ens-publication.json');
  for (const key of Object.keys(groups)) assert.ok(profiles[key.split('.')[1]+'.decentagency.eth'],key);
  for (const {address} of require('../data/base-ledger-inventory.json').inventory.links) assert.ok(addresses.includes(address),address);
});
test('new child remains steward-owned; only the Base record is written and verified idempotently',()=>{
  const {tx} = plan({child:{node,owner:'',resolver:''}});
  const wrapper = new eth.Interface(['function setSubnodeRecord(bytes32,string,address,address,uint64,uint32,uint64)']);
  const args = wrapper.decodeFunctionData('setSubnodeRecord',tx.data);
  assert.equal(tx.to,ENS_MAINNET.nameWrapper); assert.equal(args[1],'seller-listings'); assert.equal(args[2],account);
  const set = plan({}), resolver = new eth.Interface(['function setAddr(bytes32,uint256,bytes)']);
  assert.deepEqual([...resolver.decodeFunctionData('setAddr',set.tx.data)],[node,2147492101n,address]);
  assert.deepEqual(plan({account:'',record:address}),{step:'verified'});
});
test('review refuses address collisions, other owners, unexpected resolvers and absent Base code',()=>{
  for (const args of [{record:account},{account:address},{child:{...child,owner:address}},
    {child:{...child,resolver:address}},{child:{...child,resolver:''},record:address},{code:'0x'}]) assert.throws(()=>plan(args));
});
test('toolbar queue checks canonical names, not old aliases, and separates conflicts and failed reads from verified names',async()=>{
  const multi=new eth.Interface(['function aggregate3((address,bool,bytes)[]) view returns((bool,bytes)[])']);
  const read=new eth.Interface(['function owner(bytes32) view returns(address)','function resolver(bytes32) view returns(address)','function addr(bytes32,uint256) view returns(bytes)']);
  const names=['watch-party-escrow.dmtv','seller-listings.decentmarket','creator-minter.decentmarket','nft-v03.decentmarket','sales-escrow.decentmarket'];
  const rows=names.map(key=>({name:`${key}.${catalog.namespace}`,group:'current',address:catalog.current[key]}));
  const provider={getBlockNumber:async()=>123,async call({data,blockTag}){
    assert.equal(blockTag,123);
    const [calls]=multi.decodeFunctionData('aggregate3',data);
    return multi.encodeFunctionResult('aggregate3',[calls.map(([,allowFailure,bytes])=>{
      assert.equal(allowFailure,true);
      const {name,args}=read.parseTransaction({data:bytes}), i=rows.findIndex(row=>eth.namehash(row.name)===args[0]);
      assert.notEqual(i,-1);
      if (name==='addr') {
        assert.equal(args[1],2147492101n);
        if (i===4) return [false,'0x'];
        return [true,read.encodeFunctionResult(name,[['0x',rows[1].address,'0x',account][i]])];
      }
      return [true,read.encodeFunctionResult(name,[!i?eth.ZeroAddress:name==='owner'?account:ENS_MAINNET.publicResolver])];
    })]);
  }};
  const tree=await readAgencyTree([...rows,{group:'legacy'}],eth,provider);
  assert.deepEqual(tree.items.map(row=>row.state),['Create name','Verified','Set Base address','Conflicting Base record','Unavailable']);
  assert.deepEqual([tree.pending,tree.unavailable],[3,1]);
});
