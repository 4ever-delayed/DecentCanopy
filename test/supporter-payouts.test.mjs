import test from 'node:test';
import assert from 'node:assert/strict';
import { ethers } from '../relay/node_modules/ethers/lib.esm/index.js';
import { creditPairs } from '../scripts/deliver-sale-proceeds.mjs';
import { PAYOUT_ABI } from '../scripts/supporter-payouts.mjs';
import { CREATOR_USDC } from '../scripts/vendor/market/supporter-listings.mjs';
import { SELLER } from '../scripts/supporter-connections.mjs';

test('a resale nominates only credited accounts and assets at the pinned Market, never a lookalike or withdrawal', () => {
  const iface = new ethers.Interface(PAYOUT_ABI), accounts = [1,2,3].map(n => ethers.getAddress(ethers.toBeHex(n,20)));
  const log = (event, i, amount) => ({ address: SELLER, ...iface.encodeEventLog(event,[accounts[i], CREATOR_USDC, amount]) });
  const first = log('Credited',0,9972000n);
  assert.deepEqual(creditPairs({ logs: [first, log('Credited',1,554000n), log('Credited',2,554000n),
    log('Withdrawn',0,9972000n), {...first,address:accounts[0]}, {...first,removed:true}] }), accounts.map(a => [a,CREATOR_USDC]));
});
