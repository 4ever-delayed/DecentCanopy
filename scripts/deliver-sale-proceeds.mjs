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

export async function deliver({ provider, index, runtimeHash, signer }) {
  if ((await provider.getNetwork()).chainId !== 8453n || ethers.keccak256(await provider.getCode(SELLER)) !== runtimeHash) throw Error('Wrong chain or listings runtime.');
  const latest = await advanceIndex(index, provider, ethers, 32);
  if (latest.through < (await provider.getBlockNumber()) - 10) throw Error('Purchase index is behind. Refresh the published checkpoint.');
  const pairs = new Map(), hashes = [...new Set(latest.hints.map(h => h.tx))];
  for (const hash of hashes) {
    const r = await provider.getTransactionReceipt(hash);
    if (!r || r.status !== 1 || r.hash !== hash || r.blockNumber > latest.through || (await provider.getBlock(r.blockNumber))?.hash !== r.blockHash) throw Error(`Unconfirmed purchase hint: ${hash}`);
    for (const pair of creditPairs(r)) pairs.set(pair.join(':'), pair);
  }
  const market = new ethers.Contract(SELLER, PAYOUT_ABI, signer || provider);
  let sent = 0, failed = false;
  for (const [account, token] of pairs.values()) {
    const amount = await market.owed(account, token);
    if (!amount) continue;
    const native = token === NATIVE;
    console.log(`Credit ${account}: ${ethers.formatUnits(amount, native ? 18 : 6)} ${native ? 'ETH' : 'USDC'}`);
    // Dust accrues to the recipient and remains manually withdrawable at any amount.
    if (!signer || amount < (native ? 10_000_000_000_000n : 10_000n) || sent >= 5) continue;
    const nonce = await provider.getTransactionCount(signer.address, 'latest');
    if (await provider.getTransactionCount(signer.address, 'pending') !== nonce) throw Error('Gas wallet has a pending transaction; not replacing it.');
    let gas;
    try { gas = await market.withdrawFor.estimateGas(account, token); }
    catch (error) {
      if (error.code !== 'CALL_EXCEPTION') throw error;
      console.warn(`Delivery unavailable for ${account}; leaving credit untouched.`); failed = true; continue;
    }
    const fees = await provider.getFeeData(), gasLimit = gas * 12n / 10n;
    if (fees.maxFeePerGas == null || fees.maxPriorityFeePerGas == null || gasLimit * fees.maxFeePerGas > 20_000_000_000_000n) throw Error('Delivery exceeds the sponsored execution-fee limit.');
    const tx = await market.withdrawFor(account, token, { nonce, gasLimit, maxFeePerGas: fees.maxFeePerGas, maxPriorityFeePerGas: fees.maxPriorityFeePerGas });
    console.log(`Submitted https://basescan.org/tx/${tx.hash}`);
    const r = await tx.wait(2, 120000);
    if (!r || r.status !== 1 || !r.logs.some(l => {
      const e = l.address.toLowerCase() === SELLER && iface.parseLog(l);
      return e?.name === 'Withdrawn' && e.args.account === account && e.args.token === token && e.args.amount > 0n;
    })) throw Error(`Check receipt ${tx.hash} before retrying`);
    sent++;
  }
  if (failed) throw Error('Some recipients could not receive funds; see delivery messages.');
  console.log(signer ? `Confirmed ${sent} deliveries.` : 'Preview only. No transactions signed.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = async file => JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), 'utf8'));
  const req = new ethers.FetchRequest(process.env.BASE_RPC_URL || 'https://base-rpc.publicnode.com'); req.timeout = 15000;
  const provider = new ethers.JsonRpcProvider(req, 8453, { cacheTimeout: -1 });
  try {
    const execute = process.argv.includes('--execute');
    if (execute && !/^0x[0-9a-f]{64}$/i.test(process.env.SUPPORTER_PAYOUT_KEY || '')) throw Error('Configure a dedicated Base gas-only signer in the protected payout environment.');
    await deliver({ provider, index: await read('data/supporter-purchases.json'), runtimeHash: (await read('community-rewards.json')).firstProject.runtimeHashes.listings,
      signer: execute ? new ethers.Wallet(process.env.SUPPORTER_PAYOUT_KEY, provider) : null });
  } finally { provider.destroy(); }
}
