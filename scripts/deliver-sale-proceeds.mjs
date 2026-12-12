import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { ethers } from '../relay/node_modules/ethers/lib.esm/index.js';
import { advanceIndex, SELLER } from './supporter-connections.mjs';
import { CREATOR_USDC } from './vendor/market/supporter-listings.mjs';
import { NATIVE, PAYOUT_ABI } from './supporter-payouts.mjs';

const iface = new ethers.Interface(PAYOUT_ABI), usdc = CREATOR_USDC.toLowerCase();
export function creditPairs(receipt) {
  const found = [];
  for (const log of receipt.logs) {
    if (log.removed || log.address.toLowerCase() !== SELLER || log.topics[0] !== iface.getEvent('Credited').topicHash) continue;
    const { account, token, amount } = iface.parseLog(log).args;
    if (amount > 0n && [NATIVE, usdc].includes(token.toLowerCase())) found.push([account, token]);
  }
  return found;
}

export async function deliver({ provider, index, runtimeHash }) {
  if ((await provider.getNetwork()).chainId !== 8453n || ethers.keccak256(await provider.getCode(SELLER)) !== runtimeHash) throw Error('Wrong chain or listings runtime.');
  const latest = await advanceIndex(index, provider, ethers, 32);
  if (latest.through < (await provider.getBlockNumber()) - 10) throw Error('Purchase index is behind. Refresh the published checkpoint.');
  const pairs = new Map(), hashes = [...new Set(latest.hints.map(h => h.tx))];
  for (const hash of hashes) {
    const r = await provider.getTransactionReceipt(hash);
    if (!r || r.status !== 1 || r.hash !== hash || r.blockNumber > latest.through || (await provider.getBlock(r.blockNumber))?.hash !== r.blockHash) throw Error(`Unconfirmed purchase hint: ${hash}`);
    for (const pair of creditPairs(r)) pairs.set(pair.join(':'), pair);
  }
  const market = new ethers.Contract(SELLER, PAYOUT_ABI, provider);
  for (const [account, token] of pairs.values()) {
    const amount = await market.owed(account, token);
    if (!amount) continue;
    const native = token === NATIVE;
    console.log(`Credit ${account}: ${ethers.formatUnits(amount, native ? 18 : 6)} ${native ? 'ETH' : 'USDC'}`);
  }
  console.log('Preview only. No transactions signed.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = async file => JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), 'utf8'));
  const req = new ethers.FetchRequest(process.env.BASE_RPC_URL || 'https://base-rpc.publicnode.com'); req.timeout = 15000;
  const provider = new ethers.JsonRpcProvider(req, 8453, { cacheTimeout: -1 });
  try {
    if (process.argv.includes('--execute')) throw Error('Preview only. Delivery belongs to the shared DBusk worker.');
    await deliver({ provider, index: await read('data/supporter-purchases.json'), runtimeHash: (await read('community-rewards.json')).firstProject.runtimeHashes.listings });
  } finally { provider.destroy(); }
}
