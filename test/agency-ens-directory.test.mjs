import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ethers } from '../relay/node_modules/ethers/lib.esm/index.js';
import { buildDirectory } from '../scripts/build-agency-ens-directory.mjs';
import { contractIdentity, DIRECTORY_KEY, directoryGateway, readEnsDirectory, validateDirectory } from '../scripts/agency-ens-directory.mjs';
const json = async path => JSON.parse(await readFile(new URL(`../data/${path}`, import.meta.url)));
const [catalog, publication, { inventory }] = await Promise.all(['agency-contract-names.json', 'ens-publication.json', 'base-ledger-inventory.json'].map(json));
const directory = buildDirectory(catalog, publication, inventory, '2026-12-13T12:00:00Z');
const watch = directory.contracts.find(row => row.name.startsWith('watch-party-'));

test('the directory preserves public evidence, multiple consumers and one canonical project parent', () => {
  assert.equal(directory.contracts.length, Object.keys(catalog.current).length);
  assert.equal(watch.parent, 'dmtv.decentagency.eth');
  assert.deepEqual(watch.previousNames, ['watch-party-escrow.decentbusking.decentagency.eth']);
  assert.deepEqual(watch.connections.map(row => row.project), ['dmtv.decentagency.eth', 'decentbusking.decentagency.eth']);
  assert.equal(watch.repository, 'thejollylama/decentmarket');
  assert.equal(watch.avatar, publication.profiles[watch.parent].records.avatar);
  assert.ok(directory.contracts.every(row => !Object.values(catalog.legacy).includes(row.address)));
  assert.equal(contractIdentity(directory, watch.name, watch.address.toUpperCase()), watch);
  assert.throws(() => contractIdentity(directory, watch.name, '0x' + '1'.repeat(40)), /differs from the app catalog/);
  assert.equal(contractIdentity(directory, 'unknown.dmtv.decentagency.eth', watch.address), null);
  const expanded = structuredClone(directory);
  expanded.contracts.push({ ...watch, name: `v2.${watch.name}`, parent: watch.name, address: '0x' + '2'.repeat(40) });
  assert.equal(validateDirectory(expanded).contracts.at(-1).project, watch.parent, 'deeper children retain a distinct owning project');
});
test('untrusted directory schemas, duplicates, cross-chain addresses and unknown parents are rejected', () => {
  for (const modify of [
    d => { d.version = 2; }, d => { d.chainId = 1; }, d => { d.contracts.push(d.contracts[0]); },
    d => { d.contracts[0].parent = 'someone.eth'; }, d => { d.contracts[0].repository = 'https://github.com/owner/repo'; },
    d => { d.contracts[0].connections[0].source = 'javascript:alert(1)'; },
  ]) {
    const d = structuredClone(directory); modify(d); assert.throws(() => validateDirectory(d));
  }
  for (const uri of ['https://example.com/data.json', 'ipfs://b' + 'a'.repeat(30) + '/../../private'])
    assert.throws(() => directoryGateway(uri));
  assert.equal(directoryGateway('ipfs://b' + 'a'.repeat(30) + '/data/agency-ens-directory.json'),
    'https://gateway.pinata.cloud/ipfs/b' + 'a'.repeat(30) + '/data/agency-ens-directory.json');
});
test('live discovery follows the root text record and retains unpublished, failed and oversized states', async () => {
  const iface = new ethers.Interface(['function resolver(bytes32) view returns(address)', 'function text(bytes32,string) view returns(string)']);
  let uri = '', chain = '0x1';
  const provider = { send: async () => chain, call: async ({ data }) => {
    const { name, args } = iface.parseTransaction({ data });
    if (name === 'text') assert.equal(args[1], DIRECTORY_KEY);
    return iface.encodeFunctionResult(name, [name === 'resolver' ? '0x' + '1'.repeat(40) : uri]);
  } };
  assert.deepEqual(await readEnsDirectory(ethers, provider, () => { throw Error('must not fetch'); }), { state: 'unpublished' });
  uri = 'ipfs://b' + 'a'.repeat(30);
  const observed = await readEnsDirectory(ethers, provider, async (url, options) => {
    assert.equal(url, directoryGateway(uri)); assert.equal(options.credentials, 'omit');
    return new Response(JSON.stringify(directory));
  });
  assert.equal(observed.state, 'published'); assert.deepEqual(observed.directory, directory);
  await assert.rejects(readEnsDirectory(ethers, provider, async () => new Response('', { status: 503 })), /HTTP 503/);
  await assert.rejects(readEnsDirectory(ethers, provider, async () => new Response('x'.repeat(524289))), /512 KiB/);
  chain = '0x2105';
  await assert.rejects(readEnsDirectory(ethers, provider), /Ethereum mainnet/);
});
