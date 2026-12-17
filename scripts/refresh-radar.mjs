import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { observe } from './giveth.mjs';
import { references, catalog, targetKey, matches } from './radar.mjs';
import { organizations, organization } from './radar-organizations.mjs';

const require = createRequire(import.meta.url);
const eth = require('../relay/node_modules/ethers'), R = require('./creator-records'), W = require('./ledger-weave');
const file = 'data/radar.json';
try {
  const {creators} = R.verifyPublicIndex(require('../data/decent-creators.json'),eth.verifyMessage);
  const graph = R.apply({projects:[],associations:[]},creators.map(r=>r.entry));
  const {wallets} = W.scope(W.project(graph));
  const previous = JSON.parse(await readFile(file,'utf8'));
  const [{recipients},orgs] = await Promise.all([observe(wallets,eth),organizations(wallets,eth)]);
  const sources = await catalog(references(creators.map(r=>r.record)));
  if ([...sources.values()].some(s=>s?.unavailable)) throw new Error('Source refresh incomplete.');
  // Never persist the watchlist, receipts, payer matches, times or amounts.
  const unknown = new Set(previous.unknown);
  for (const address of recipients) if (!matches(address,sources)) unknown.add(targetKey(eth,address));
  const registry = new Map([...previous.organizations,...orgs].map(o=>[o.governor,organization(o)]));
  const snapshot = {checked:new Date().toISOString().slice(0,10),unknown:[...unknown].sort(),
    organizations:[...registry.values()].sort((a,b)=>a.governor.localeCompare(b.governor))};
  await writeFile(file,JSON.stringify(snapshot,null,2) + '\n');
  console.log('Refreshed bounded Giveth, Allo and Builder discovery on Base.');
} catch {
  // Provider exceptions can contain request bodies and the entire watchlist.
  console.error('Radar refresh failed. Check the signed index, Base finality, RPC availability and Giveth listing service.');
  process.exitCode = 1;
}
