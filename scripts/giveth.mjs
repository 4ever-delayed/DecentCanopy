import { CREATOR_USDC } from './vendor/market/supporter-listings.mjs';
import { HASH } from './creator-history-index.mjs';
import { withBase } from './creator-history-reader.mjs';

export const HANDLER = '0x7a5d2a00a25b95fd8739bc52cd79f8f971c37ca1';
export const COMMUNITY = '0x4d9339dd97db55e3b9bcbe65de39ff9c04d1c2cd';
const USDC = CREATOR_USDC.toLowerCase();
const ADDRESS = /^0x[0-9a-f]{40}$/i;
const ID = /^[1-9]\d{0,8}$/;
const SLUG = /^[a-z0-9][a-z0-9_-]{0,199}$/i;
const fields = `id title slug descriptionSummary image status reviewStatus updatedAt
  addresses { networkId isRecipient address }`;
export const projectUrl = slug => `https://giveth.io/project/${slug}`;
export function projectSlug(input) {
  const url = URL.parse(input);
  const slug = url?.pathname.match(/^\/project\/([^/]+)\/?$/)?.[1];
  if (!url || url.username || url.password || !['https://www.giveth.io','https://giveth.io'].includes(url.origin) ||
      !slug || !SLUG.test(slug)) throw new Error('Paste a public https://giveth.io/project/… link.');
  return slug;
}

export async function readProject(ref, fetchImpl = fetch) {
  const byId = ID.test(ref), slug = byId ? null : projectSlug(ref);
  const query = byId ? `query CanopyProject { project(id:${ref}) { ${fields} } }`
    : `query CanopyProject($slug:String!) { projectBySlug(slug:$slug) { ${fields} } }`;
  const response = await fetchImpl('https://core.v6.giveth.io/graphql', {
    method:'POST', headers:{'Content-Type':'application/json'}, credentials:'omit', referrerPolicy:'no-referrer',
    redirect:'error', signal:AbortSignal.timeout(7000), body:JSON.stringify({query,variables:byId ? {} : {slug}})
  });
  if (!response.ok) throw new Error(`Giveth lookup unavailable (${response.status}).`);
  const {data,errors} = await response.json();
  const row = byId ? data?.project : data?.projectBySlug;
  if (errors?.length || row === undefined) throw new Error('Giveth could not return the project. Try again later.');
  if (row === null || row.status !== 'ACTIVE' || row.reviewStatus !== 'LISTED') return null;
  if (!ID.test(row.id) || byId && String(row.id) !== String(ref) || !SLUG.test(row.slug || '') ||
      typeof row.title !== 'string' || !row.title.trim() || !Array.isArray(row.addresses) ||
      !Number.isFinite(Date.parse(row.updatedAt))) throw new Error('Incomplete Giveth project response.');
  const recipients = row.addresses.filter(a => a.networkId === 8453 && a.isRecipient === true && ADDRESS.test(a.address))
    .map(a => a.address.toLowerCase());
  const image = URL.parse(row.image);
  return { id:String(row.id), name:row.title.trim().slice(0,100), website:projectUrl(row.slug),
    description:(row.descriptionSummary || '').replace(/^\s*\*\s+/, '').trim().slice(0,1200),
    image:image?.protocol === 'https:' && !image.username && !image.password && image.href.length <= 2048 ? image.href : '',
    updatedAt:row.updatedAt, recipients:[...new Set(recipients)] };
}

// DonationMade indexes the recipient and token, not the payer. Match the adjacent
// USDC transfer within the same canonical receipt, including smart-wallet checkouts.
const events = ['event Transfer(address indexed from,address indexed to,uint256 value)',
  'event DonationMade(address indexed recipientAddress,uint256 amount,address indexed tokenAddress,bytes data)'];
export async function recipientsFor(tx, wallets, {eth,provider,head}) {
  if (!HASH.test(tx) || (await provider.getNetwork()).chainId !== 8453n) throw new Error('Base required.');
  const r = await provider.getTransactionReceipt(tx);
  if (!r || r.hash.toLowerCase() !== tx.toLowerCase() || r.status !== 1 || !Number.isSafeInteger(r.blockNumber) ||
      !Number.isSafeInteger(head) || r.blockNumber > head - 2 || !HASH.test(r.blockHash) || r.logs.length > 1024 ||
      (await provider.getBlock(r.blockNumber))?.hash !== r.blockHash) throw new Error('Unconfirmed or noncanonical checkout.');
  const abi = new eth.Interface(events), recipients = new Set();
  let prior;
  for (const log of [...r.logs].sort((a,b) => a.index - b.index)) {
    if (log.removed || !Number.isSafeInteger(log.index) || log.index < 0 || log.index === prior?.index ||
        log.blockHash !== r.blockHash || log.transactionHash.toLowerCase() !== tx.toLowerCase()) throw new Error('Inconsistent checkout logs.');
    if (log.address.toLowerCase() === HANDLER && log.topics[0] === abi.getEvent('DonationMade').topicHash &&
        prior?.address.toLowerCase() === USDC && prior.index + 1 === log.index && prior.topics[0] === abi.getEvent('Transfer').topicHash) {
      const [recipient, amount, token] = abi.decodeEventLog('DonationMade',log.data,log.topics);
      const [from, to, value] = abi.decodeEventLog('Transfer',prior.data,prior.topics);
      if (token.toLowerCase() === USDC && amount > 0n && value === amount && to === recipient &&
          wallets.has(from.toLowerCase()) && to.toLowerCase() !== COMMUNITY) recipients.add(to.toLowerCase());
    }
    prior = log;
  }
  return recipients;
}

export async function observe(wallets, eth, {personal = false, known = []} = {}) {
  if (!wallets.size) return {recipients:new Set(),partial:false};
  if (wallets.size > 512 || personal && wallets.size !== 1) throw new Error('Radar watch scope exceeded.');
  const abi = new eth.Interface(events), watch = [...wallets].map(a => eth.zeroPadValue(a,32));
  return withBase(eth, async (provider, url) => {
    const head = await provider.getBlockNumber(), toBlock = personal ? head - 2 : (await provider.getBlock('finalized'))?.number;
    if (!Number.isSafeInteger(toBlock) || toBlock > head - 2) throw new Error('Base finality unavailable.');
    const span = url.includes('publicnode') ? 50000 : 500;
    const fromBlock = Math.max(0,toBlock - (personal ? 500 : 36000) + 1), hashes = new Set();
    for (let start = fromBlock; start <= toBlock; start += span) {
      const range = {fromBlock:start,toBlock:Math.min(start + span - 1,toBlock)};
      const outgoing = await provider.getLogs({...range,address:USDC,topics:[abi.getEvent('Transfer').topicHash,watch]});
      if (!outgoing.length) continue;
      const donations = await provider.getLogs({...range,address:HANDLER,
        topics:[abi.getEvent('DonationMade').topicHash,null,eth.zeroPadValue(USDC,32)]});
      const checkouts = new Set(donations.filter(l=>!l.removed).map(l=>l.transactionHash));
      for (const log of outgoing) if (!log.removed && checkouts.has(log.transactionHash)) hashes.add(log.transactionHash);
    }
    // Only look farther back for the connected wallet and already listed
    // recipients. Never request an explorer's complete wallet activity.
    if (personal && known.length && span === 50000) {
      const targets = known.map(a=>eth.zeroPadValue(a,32));
      for (let i=0, end=fromBlock-1; i<20 && end>=0; i++, end-=span) {
        const rows = await provider.getLogs({address:USDC,fromBlock:Math.max(0,end-span+1),toBlock:end,
          topics:[abi.getEvent('Transfer').topicHash,watch,targets]});
        for (const log of rows) if (!log.removed) hashes.add(log.transactionHash);
      }
    }
    if (hashes.size > 64) throw new Error('Too many recent checkouts; check a smaller window.');
    const found = new Set();
    for (const hash of hashes) {
      for (const recipient of await recipientsFor(hash,wallets,{eth,provider,head})) found.add(recipient);
    }
    return {recipients:found,partial:personal && known.length > 0 && span !== 50000};
  }, ['https://base-rpc.publicnode.com','https://base.gateway.tenderly.co']);
}
