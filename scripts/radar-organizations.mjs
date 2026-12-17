import { withBase } from './creator-history-reader.mjs';
import { CREATOR_USDC } from './vendor/market/supporter-listings.mjs';

// Official Base deployments and ABI references are in wiki/On-The-Radar.md.
export const MANAGER = '0x3ac0e64fe2931f8e082c6bb29283540de9b5371c';
export const ALLO = '0x1133ea7af70876e64665ecd07c0a0476d09465a1';
const vote = 'event VoteCast(address voter,bytes32 proposalId,uint256 support,uint256 weight,string reason)';
const funding = 'event PoolFunded(uint256 indexed poolId,uint256 amount,uint256 fee)';
const address = value => /^0x[0-9a-f]{40}$/.test(value) && !/^0x0+$/.test(value);
export const explorer = contract => `https://basescan.org/address/${contract}`;
export function organization(row) {
  if (row?.governor === ALLO) return {governor:ALLO,name:'Gitcoin · Allo Protocol',
    treasury:'0x850a5515123f49c298ddf33e581ca01bff928fef',website:'https://gitcoin.co/',
    description:'Public goods funding infrastructure. A pool may be run by an independent community, not Gitcoin. Check current programs before applying.'};
  if (!address(row?.governor) || !address(row.treasury) || !address(row.token) ||
      typeof row.name !== 'string' || !row.name.trim()) throw new Error('Invalid Builder organization.');
  return {governor:row.governor,token:row.token,treasury:row.treasury,name:row.name.trim().slice(0,100),
    website:explorer(row.governor),description:'Nouns Builder DAO · public governance. The name comes from its token. Check the treasury and proposals for possible funding, not a guarantee of open grants.'};
}
async function builder(governor,blockTag,provider,eth) {
  const gov = new eth.Contract(governor,['function token() view returns (address)'],provider);
  const registry = new eth.Contract(MANAGER,['function getAddresses(address) view returns (address,address,address,address)'],provider);
  const token = (await gov.token({blockTag})).toLowerCase();
  const [,,treasury,registered] = await registry.getAddresses(token,{blockTag});
  if (registered.toLowerCase() !== governor) return null;
  const nft = new eth.Contract(token,['function name() view returns (string)'],provider);
  return organization({governor,token,treasury:treasury.toLowerCase(),name:await nft.name({blockTag})});
}
export async function organizations(wallets,eth,{personal = false, known = []} = {}) {
  if (!wallets.size) return [];
  if (wallets.size > 512 || personal && wallets.size !== 1) throw new Error('Radar watch scope exceeded.');
  const abi = new eth.Interface([vote,funding,'function fundPool(uint256,uint256) payable']);
  return withBase(eth,async provider=>{
    const finalized = await provider.getBlock('finalized');
    if (!finalized?.hash) throw new Error('Base finality unavailable.');
    const range = {fromBlock:Math.max(0,finalized.number-35999),toBlock:finalized.number};
    const pools = await provider.getLogs({...range,address:ALLO,topics:[abi.getEvent('PoolFunded').topicHash]});
    const topics = [abi.getEvent('VoteCast').topicHash];
    const votes = [];
    if (personal) {
      const governors = known.filter(o=>o.token).map(o=>o.governor);
      if (governors.length) votes.push(...await provider.getLogs({...range,address:governors,topics}));
    } else {
      await withBase(eth,async reader=>{
        for (let start=range.fromBlock; start<=range.toBlock; start+=9000) {
          votes.push(...await reader.getLogs({topics,fromBlock:start,toBlock:Math.min(start+8999,range.toBlock)}));
        }
      },['https://base.gateway.tenderly.co']);
    }
    const found = new Map();
    if (votes.length > 4096 || pools.length > 256) throw new Error('Radar event window too large.');
    // Builder's voter is not indexed. Discard unrelated rows before any
    // receipt / registry reads; a matching event signature alone is not proof.
    const eligible = votes.filter(l=>l.topics.length===1 && wallets.has(`0x${l.data.slice(26,66)}`.toLowerCase()));
    for (const log of [...eligible,...pools]) {
      const governor = log.address.toLowerCase();
      if (found.has(governor) || log.removed || log.blockNumber < range.fromBlock || log.blockNumber > range.toBlock) continue;
      const r = await provider.getTransactionReceipt(log.transactionHash);
      if (!r || r.status !== 1 || r.blockHash !== log.blockHash || r.blockNumber !== log.blockNumber ||
          r.hash !== log.transactionHash || !r.logs.some(l=>!l.removed && l.index===log.index && l.address===log.address &&
            l.data===log.data && l.topics.join()===log.topics.join()) ||
          (await provider.getBlock(r.blockNumber))?.hash !== r.blockHash) throw new Error('Unconfirmed organization event.');
      if (governor === ALLO) {
        if (!wallets.has(r.from.toLowerCase()) || r.to?.toLowerCase() !== ALLO) continue;
        const tx = await provider.getTransaction(r.hash);
        if (tx?.blockHash !== r.blockHash || tx.data.slice(0,10) !== abi.getFunction('fundPool').selector) continue;
        const [pool,amount] = abi.decodeFunctionData('fundPool',tx.data);
        const [id,net,fee] = abi.decodeEventLog('PoolFunded',log.data,log.topics);
        if (pool===id && net>0n && amount===net+fee) found.set(ALLO,organization({governor:ALLO}));
      } else {
        const [voter,,support,weight] = abi.decodeEventLog('VoteCast',log.data,log.topics);
        if (!wallets.has(voter.toLowerCase()) || weight===0n || support>2n) continue;
        const dao = await builder(governor,r.blockNumber,provider,eth);
        if (dao) found.set(governor,dao);
      }
    }
    return [...found.values()];
  },['https://base-rpc.publicnode.com']);
}

export function concentration(rows) {
  const totals = new Map();
  let total = 0n, largest = 0n;
  for (const {to,value} of rows) {
    if (value<=0n) continue;
    const amount = (totals.get(to) || 0n) + value;
    totals.set(to,amount); total += value;
    if (amount>largest) largest = amount;
  }
  return {total,count:totals.size,percent:total ? Number(largest*1000n/total)/10 : null};
}
export async function treasuryWindow(treasury,eth) {
  const abi = new eth.Interface(['event Transfer(address indexed from,address indexed to,uint256 value)']);
  return withBase(eth,async p=>{
    const end = await p.getBlock('finalized'), fromBlock = Math.max(0,end.number-35999);
    const middle = fromBlock+18000;
    const [start,split] = await Promise.all([p.getBlock(fromBlock),p.getBlock(middle)]);
    const logs = await p.getLogs({fromBlock,toBlock:end.number,address:CREATOR_USDC,
      topics:[abi.getEvent('Transfer').topicHash,eth.zeroPadValue(treasury,32)]});
    if (logs.length>4096 || !start || !split || (await p.getBlock(end.number))?.hash !== end.hash) throw new Error('Incomplete treasury window.');
    const rows = new Map();
    for (const log of logs) {
      if (log.removed || log.address.toLowerCase()!==CREATOR_USDC.toLowerCase() || log.blockNumber<fromBlock || log.blockNumber>end.number)
        throw new Error('Unexpected treasury log.');
      const [from,to,value] = abi.decodeEventLog('Transfer',log.data,log.topics);
      if (from.toLowerCase()===treasury && from!==to && address(to.toLowerCase())) rows.set(`${log.transactionHash}:${log.index}`,{to,value,block:log.blockNumber});
    }
    const transfers = [...rows.values()];
    return [{...concentration(transfers.filter(r=>r.block>=middle)),start:split.timestamp,end:end.timestamp},
      {...concentration(transfers.filter(r=>r.block<middle)),start:start.timestamp,end:split.timestamp}];
  },['https://base-rpc.publicnode.com']);
}
