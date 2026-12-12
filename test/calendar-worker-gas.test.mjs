import test from 'node:test';
import assert from 'node:assert/strict';
import { topUp } from '../scripts/calendar-worker-gas.mjs';
test('top-ups reread the Base worker and owner, cap wallet spend, and distinguish repriced from cancelled transfers', async () => {
  const admin='0x'+'11'.repeat(20), worker='0x'+'22'.repeat(20), sends=[];
  let recipient=worker, chain=8453n, cancelled=false;
  const eth = {isAddress:s=>/^0x[0-9a-f]{40}$/i.test(s),Contract:class {gasWorker=async()=>recipient;}};
  const provider={getNetwork:async()=>({chainId:chain}),getBalance:async()=>0n,getSigner:async()=>({
    getAddress:async()=>admin,sendTransaction:async tx=>{sends.push(tx);return {hash:'first',wait:async()=>{
      throw Object.assign(Error('replaced'),{code:'TRANSACTION_REPLACED',cancelled,replacement:{...tx,data:'0x'},receipt:{status:1,hash:'confirmed'}});
    }};}
  })};
  const args={eth,provider,owner:()=>admin,shown:worker,value:10n**15n,status:()=>{}};
  recipient=admin; await assert.rejects(topUp(args),/Worker changed/);
  recipient=worker; chain=1n; await assert.rejects(topUp(args),/Base/);
  chain=8453n; await assert.rejects(topUp({...args,owner:()=>worker}),/admin/);
  await assert.rejects(topUp({...args,value:10n**18n}),/0.1 ETH/);
  assert.equal(sends.length,0);
  assert.equal(await topUp(args),'confirmed');
  assert.deepEqual(sends,[{chainId:8453n,to:worker,value:args.value}]);
  cancelled=true; await assert.rejects(topUp(args),/replaced/);
});
