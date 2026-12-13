import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ethers as eth } from '../relay/node_modules/ethers/lib.esm/index.js';
import { addEdition, catalogRequests, checkedTreeBatch, contractRequest, directoryRequest, editionRequests, indexedChildren, prepareTreeBatch,
  prepareTreeStep, releaseTreeLink, scopedProjects, TREE_ABI, treeBatchCapability, verifiedEdition, versionLabel } from '../scripts/ens-project-tree.mjs';
import { ENS_MAINNET } from '../scripts/vendor/busking/ens-name-gift.mjs';
import { SUPPORTER_EDITIONS } from '../scripts/supporter-ens-lists.mjs';
import { DIRECTORY_KEY, REVIEWED_DIRECTORY } from '../scripts/agency-ens-directory.mjs';
import { PROJECT_ART_RECORD } from '../scripts/vendor/busking/project-art.mjs';

const ACCOUNT = '0x' + '1'.repeat(40), OTHER = '0x' + '2'.repeat(40), NFT = '0x' + '3'.repeat(40);
const PROJECT = 'garden.alice.eth', ROLE = `supporter.${PROJECT}`, CHILD = `v0-2-0.${ROLE}`;
const HASH = '0x' + 'a'.repeat(64), URI = 'ipfs://baf' + 'a'.repeat(55);
const registry = new eth.Interface(['function owner(bytes32) view returns(address)', 'function resolver(bytes32) view returns(address)']);
const wrapper = new eth.Interface(['function ownerOf(uint256) view returns(address)']);
const resolver = new eth.Interface([...TREE_ABI, 'function isApprovedForAll(address,address) view returns(bool)', 'function isApprovedFor(address,bytes32,address) view returns(bool)']);
const own = (records = {}, extra = {}) => ({ owner: ACCOUNT, resolver: ENS_MAINNET.publicResolver, address: '0x', records, ...extra });
function readers(initial = {}, { failText = '', delegate = false, code = '0x6000', wrapped = false } = {}) {
  const states = new Map(Object.entries({ [PROJECT]: own(), ...initial }).map(([name, value]) => [eth.namehash(name), value]));
  const provider = { send: async () => '0x1', async call({ to, data }) {
    if (to.toLowerCase() === ENS_MAINNET.nameWrapper) return wrapper.encodeFunctionResult('ownerOf', [ACCOUNT]);
    const iface = to.toLowerCase() === ENS_MAINNET.registry ? registry : resolver;
    const { name, args } = iface.parseTransaction({ data }), state = states.get(args[0]) || {};
    if (name === 'owner') return iface.encodeFunctionResult(name, [wrapped && args[0] === eth.namehash(PROJECT) ? ENS_MAINNET.nameWrapper : state.owner || eth.ZeroAddress]);
    if (name === 'resolver') return iface.encodeFunctionResult(name, [state.resolver || eth.ZeroAddress]);
    if (name === 'addr') return iface.encodeFunctionResult(name, [state.address || '0x']);
    if (name === 'text') {
      if (args[1] === failText) throw Error('Live text read failed');
      return iface.encodeFunctionResult(name, [state.records?.[args[1]] || '']);
    }
    return iface.encodeFunctionResult(name, [delegate]);
  } };
  return { states, provider, base: work => work({ getCode: async () => code }) };
}

test('creator scope includes each project; project scope never leaks siblings or falls back to all', () => {
  const entries = [{ key: 'creator', kind: 'creator', ens: 'alice.eth' },
    { key: 'garden', kind: 'project', ens: PROJECT }, { key: 'other', kind: 'project', ens: 'other.alice.eth' }];
  assert.deepEqual(scopedProjects(entries).map(p => p.key), ['garden', 'other']);
  assert.deepEqual(scopedProjects(entries, 'garden').map(p => p.names), [[PROJECT]]);
  assert.throws(() => scopedProjects(entries, 'removed'), /no longer/);
  assert.equal(versionLabel('v0.2.0'), 'v0-2-0');
  assert.equal(versionLabel('2'), 'v2');
  assert.equal(versionLabel('v2.0.0-rc.1'), 'v2-0-0-rc-1');
  assert.throws(() => versionLabel('main'), /release version/);
  assert.throws(() => contractRequest(PROJECT, 'other.alice.eth', 'requests', NFT), /inside this project/);
});

test('indexed children paginate by hash, retain unknown labels, and reject cross-project or failed responses', async () => {
  const parent = { name: PROJECT, node: eth.namehash(PROJECT) };
  const row = label => ({ id: eth.namehash(`${label}.${PROJECT}`), labelName: label, labelhash: eth.id(label), parent: { id: parent.node } });
  const rows = Array.from({ length: 50 }, (_, i) => row(`child-${i}`)).sort((a, b) => a.id.localeCompare(b.id));
  const page = domains => new Response(JSON.stringify({ data: { _meta: { block: { number: 1234 }, hasIndexingErrors: false }, domains } }));
  let sent;
  const result = await indexedChildren(eth, 'https://index.example/subgraph', parent, '', async (_, options) => {
    sent = JSON.parse(options.body); return page(rows);
  });
  assert.equal(result.more, true);
  assert.equal(result.cursor, rows.at(-1).id);
  assert.equal(sent.variables.parent, parent.node);
  const last = await indexedChildren(eth, 'https://index.example/subgraph', parent, result.cursor, async (_, options) => {
    assert.equal(JSON.parse(options.body).variables.after, result.cursor); return page([]);
  });
  assert.equal(last.more, false);
  const unknown = { ...row('unknown'), labelName: null };
  assert.equal((await indexedChildren(eth, 'https://index.example', parent, '', async () => page([unknown]))).children[0].name, '');
  await assert.rejects(indexedChildren(eth, 'https://index.example', parent, '', async () => page([{ ...row('bad'), parent: { id: eth.namehash('other.alice.eth') } }])), /mismatched/);
  await assert.rejects(indexedChildren(eth, 'https://index.example', parent, '', async () => new Response('{}', { status: 503 })), /HTTP 503/);
  await assert.rejects(indexedChildren(eth, 'https://index.example', parent, '', async () => { throw Error('secret-url'); }), error => !error.message.includes('secret-url') && /unavailable/.test(error.message));
});

test('confirmed edition tree creates role then version and batches records without changing project addresses or contenthash', async () => {
  const requests = editionRequests(PROJECT, 'v0.2.0', { collection: NFT, tokenId: '85' }, { display: 'Garden Supporter' });
  const r = readers({ [PROJECT]: own({ [SUPPORTER_EDITIONS]: `eip155:8453/erc1155:${NFT}/12` }, { address: OTHER }) }, { wrapped: true });
  let step = await prepareTreeStep(eth, requests, ACCOUNT, r);
  assert.equal(step.kind, 'create'); assert.equal(step.name, ROLE); assert.equal(step.tx.to, ENS_MAINNET.nameWrapper);
  r.states.set(eth.namehash(ROLE), own({ [SUPPORTER_EDITIONS]: `eip155:8453/erc1155:${NFT}/12` }));
  step = await prepareTreeStep(eth, requests, ACCOUNT, r);
  assert.equal(step.kind, 'create'); assert.equal(step.name, CHILD); assert.equal(step.tx.to, ENS_MAINNET.registry);
  r.states.set(eth.namehash(CHILD), own());
  step = await prepareTreeStep(eth, requests, ACCOUNT, r);
  const calls = resolver.decodeFunctionData('multicall', step.tx.data)[0].map(data => resolver.parseTransaction({ data }));
  assert.deepEqual(calls.filter(c => c.name === 'setAddr').map(c => c.args[0]).sort(), [eth.namehash(ROLE), eth.namehash(CHILD)].sort());
  assert.ok(calls.every(c => c.name === 'setAddr' ? c.args[1] === 2147492101n : c.name === 'setText'));
  const projectEditions = calls.find(c => c.name === 'setText' && c.args[0] === eth.namehash(PROJECT));
  assert.deepEqual([...projectEditions.args], [eth.namehash(PROJECT), SUPPORTER_EDITIONS, `eip155:8453/erc1155:${NFT}/12,85`]);
  assert.ok(calls.some(c => c.name === 'setText' && c.args[1] === 'eth.decentagency.current' && c.args[2] === CHILD));
});

test('foreign child, delegate-only parent, stale/unavailable text, and missing Base code cannot prepare writes', async () => {
  const requests = editionRequests(PROJECT, 'v0.2.0', { collection: NFT, tokenId: '85' });
  await assert.rejects(prepareTreeStep(eth, requests, ACCOUNT, readers({ [CHILD]: own({}, { owner: OTHER }) })), /cannot manage/);
  await assert.rejects(prepareTreeStep(eth, requests, ACCOUNT, readers({ [PROJECT]: own({}, { owner: OTHER }) }, { delegate: true })), /parent owner/);
  await assert.rejects(prepareTreeStep(eth, requests, ACCOUNT, readers({}, { failText: SUPPORTER_EDITIONS })), /Live text read failed/);
  await assert.rejects(prepareTreeStep(eth, requests, ACCOUNT, readers({}, { code: '0x' })), /bytecode/);
  assert.throws(() => addEdition('custom owner text', NFT, '85'), /cannot be safely merged/);
});

test('edition art pointer updates the project and current role while retaining an earlier version', async () => {
  const requests = editionRequests(PROJECT, 'v0.2.0', { collection: NFT, tokenId: '85' }, { [PROJECT_ART_RECORD]: URI });
  assert.equal(requests.every(row => row.records[PROJECT_ART_RECORD] === URI), true);
  const older = `v0-1-0.${ROLE}`, previous = 'ipfs://QmSrWH6EcmXsPfjfTa99G3D2xCqgXWSyLK6o5B1m7Smu3A';
  const r = readers({ [ROLE]: own(), [CHILD]: own(), [older]: own({ [PROJECT_ART_RECORD]: previous }) });
  const step = await prepareTreeStep(eth, requests, ACCOUNT, r);
  assert.equal(step.changes.filter(change => change.key === PROJECT_ART_RECORD).length, 3);
  assert.equal(step.changes.some(change => change.name === older), false);
  assert.equal(r.states.get(eth.namehash(older)).records[PROJECT_ART_RECORD], previous);
  const direct = await prepareTreeStep(eth, [{ project: PROJECT, name: PROJECT, records: { [PROJECT_ART_RECORD]: URI } }], ACCOUNT, r);
  const calls = resolver.decodeFunctionData('multicall', direct.tx.data)[0].map(data => resolver.parseTransaction({ data }));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'setText', 'art publication does not change payment addresses or contenthash');
  assert.equal(releaseTreeLink(`?ens-tree=project&ens-name=${PROJECT}&ens-assets=${encodeURIComponent(URI)}`).assets, URI);
  assert.throws(() => editionRequests(PROJECT, 'v2', { collection: NFT, tokenId: '85' },
    { [PROJECT_ART_RECORD]: 'https://example.com/mutable.json' }), /immutable IPFS/);
});

test('record previews include only the resolver that the actual transaction will write', async () => {
  const second = '0x' + '4'.repeat(40);
  const requests = editionRequests(PROJECT, 'v0.2.0', { collection: NFT, tokenId: '85' });
  const step = await prepareTreeStep(eth, requests, ACCOUNT, readers({ [ROLE]: own(), [CHILD]: own({}, { resolver: second }) }));
  assert.equal(step.tx.to, ENS_MAINNET.publicResolver);
  assert.ok(step.changes.length > 0 && step.changes.every(c => c.resolver === step.tx.to));
  assert.ok(step.changes.every(c => c.name !== CHILD));
});

test('a whole approved project creates missing names first, batches its identities, and rejects mixed scopes', async () => {
  const directory = JSON.parse(await readFile(new URL('../data/agency-ens-directory.json', import.meta.url)));
  const project = 'decentmarket.decentagency.eth', requests = catalogRequests(directory, project);
  assert.equal(requests.length, 5);
  const r = readers({ [project]: own() });
  for (const row of requests) {
    const step = await prepareTreeStep(eth, requests, ACCOUNT, r);
    assert.equal(step.kind, 'create'); assert.equal(step.name, row.name);
    r.states.set(eth.namehash(row.name), own());
  }
  const step = await prepareTreeStep(eth, requests, ACCOUNT, r);
  assert.equal(step.kind, 'records');
  assert.equal(step.changes.filter(c => c.key === 'Base address').length, 5);
  assert.equal(step.changes.filter(c => c.key === 'avatar').length, 5);
  assert.ok(step.changes.every(c => c.name.endsWith(`.${project}`)));
  await assert.rejects(prepareTreeStep(eth, [...requests, contractRequest(PROJECT, PROJECT, 'other', NFT)], ACCOUNT, r), /one project/);
});

test('atomic plans order wrapped parents before children, merge orphaned edition records, and share resolver writes across selected projects', async () => {
  const other = 'other.alice.eth', otherRole = `requests.${other}`;
  const edition = editionRequests(PROJECT, 'v0.2.0', { collection: NFT, tokenId: '85' });
  const r = readers({ [ROLE]: own({ [SUPPORTER_EDITIONS]: `eip155:8453/erc1155:${NFT}/12` },
    { owner: '', resolver: '', address: OTHER }), [other]: own(), [otherRole]: own() }, { wrapped: true });
  const rows = [edition[1], edition[0], edition[2], contractRequest(other, other, 'requests', NFT, { display: 'Other requests' })];
  const batch = await prepareTreeBatch(eth, rows, ACCOUNT, r);
  assert.deepEqual(batch.names.map(row => row.name), [ROLE, CHILD]);
  assert.equal(batch.calls.length, 3);
  assert.deepEqual(batch.calls.slice(0, 2).map(call => call.to), [ENS_MAINNET.nameWrapper, ENS_MAINNET.nameWrapper]);
  const create = new eth.Interface(['function setSubnodeRecord(bytes32,string,address,address,uint64,uint32,uint64)']);
  assert.equal(create.decodeFunctionData('setSubnodeRecord', batch.calls[1].data)[0], eth.namehash(ROLE));
  const writes = resolver.decodeFunctionData('multicall', batch.calls[2].data)[0].map(data => resolver.parseTransaction({ data }));
  assert.ok(writes.some(call => call.name === 'setText' && call.args[0] === eth.namehash(ROLE) &&
    call.args[1] === SUPPORTER_EDITIONS && call.args[2] === `eip155:8453/erc1155:${NFT}/12,85`));
  assert.ok(writes.some(call => call.name === 'setText' && call.args[0] === eth.namehash(otherRole) && call.args[2] === 'Other requests'));
  assert.ok(writes.every(call => call.name !== 'setAddr' || call.args[0] !== eth.namehash(PROJECT)));
  assert.equal(batch.changes.find(change => change.name === ROLE && change.key === 'Base address').current, OTHER);
  assert.equal(batch.calls.every(call => call.value === '0x0'), true);
  const childOnly = await prepareTreeBatch(eth, [edition[1]], ACCOUNT, readers());
  assert.deepEqual(childOnly.names.map(row => row.name), [ROLE, CHILD]);
  assert.equal(childOnly.changes.some(change => change.name === ROLE && change.key !== 'owner'), false, 'Unselected parents get no identity edits');
});

test('batch planning retains scope, live parent ownership, bytecode, merge and directory guards', async () => {
  const row = contractRequest(PROJECT, PROJECT, 'requests', NFT);
  await assert.rejects(prepareTreeBatch(eth, [row], ACCOUNT, readers({ [PROJECT]: own({}, { owner: OTHER }) }, { delegate: true })), /parent owner/);
  await assert.rejects(prepareTreeBatch(eth, [row], ACCOUNT, readers({}, { code: '0x' })), /bytecode/);
  await assert.rejects(prepareTreeBatch(eth, [{ ...row, name: 'outside.alice.eth' }], ACCOUNT, readers()), /outside/);
  await assert.rejects(prepareTreeBatch(eth, [row, row], ACCOUNT, readers()), /Duplicate/);
  await assert.rejects(prepareTreeBatch(eth, [{ ...row, name: PROJECT }], ACCOUNT, readers()), /payment address/);
  await assert.rejects(prepareTreeBatch(eth, [{ project: PROJECT, name: PROJECT, records: { [DIRECTORY_KEY]: REVIEWED_DIRECTORY.uri } }],
    ACCOUNT, readers()), /directory separately/);
  await assert.rejects(prepareTreeBatch(eth, editionRequests(PROJECT, 'v2', { collection: NFT, tokenId: '85' }), ACCOUNT,
    readers({ [ROLE]: own({ [SUPPORTER_EDITIONS]: 'legacy text' }, { owner: '', resolver: '' }) })), /safely merged/);
});

test('batch capability is chain-specific, ready still requires setup, and RPC failures are not silently downgraded', async () => {
  for (const status of ['supported', 'ready', 'unsupported']) assert.equal(await treeBatchCapability({ request: async request => {
    assert.deepEqual(request, { method: 'wallet_getCapabilities', params: [ACCOUNT, ['0x1']] });
    return { '0x1': { atomic: { status } } };
  } }, ACCOUNT), status);
  assert.equal(await treeBatchCapability({ request: async () => ({ '0x2105': { atomic: { status: 'supported' } } }) }, ACCOUNT), 'unavailable');
  assert.equal(await treeBatchCapability({ request: async () => { throw Object.assign(Error('Unknown method'), { code: -32601 }); } }, ACCOUNT), 'unavailable');
  await assert.rejects(treeBatchCapability({ request: async () => { throw Error('Network unavailable'); } }, ACCOUNT), /Network unavailable/);
  await assert.rejects(treeBatchCapability({ request: async () => ({ '0x1': { atomic: { status: 'maybe' } } }) }, ACCOUNT), /unknown/);
});

test('native batch confirmation binds filtered ENS events to canonical Ethereum receipts, not the outer smart-account sender', async () => {
  const name = `requests.${PROJECT}`, node = eth.namehash(name), id = '0x' + 'c'.repeat(64), blockHash = '0x' + 'b'.repeat(64);
  const events = new eth.Interface([
    'event NewOwner(bytes32 indexed node,bytes32 indexed label,address owner)',
    'event AddressChanged(bytes32 indexed node,uint256 coinType,bytes newAddress)',
    'event TextChanged(bytes32 indexed node,string indexed indexedKey,string key,string value)',
  ]);
  const log = (address, event, args) => ({ address, ...events.encodeEventLog(events.getEvent(event), args) });
  const logs = [log(ENS_MAINNET.registry, 'NewOwner', [eth.namehash(PROJECT), eth.id('requests'), ACCOUNT]),
    log(ENS_MAINNET.publicResolver, 'AddressChanged', [node, 2147492101n, NFT]),
    log(ENS_MAINNET.publicResolver, 'TextChanged', [node, 'display', 'display', 'Requests'])];
  const entry = { id, calls: [{}, {}], changes: [
    { name, key: 'owner', value: ACCOUNT, wrapped: false },
    { name, resolver: ENS_MAINNET.publicResolver, key: 'Base address', value: NFT },
    { name, resolver: ENS_MAINNET.publicResolver, key: 'display', value: 'Requests' },
  ] };
  const receipt = { hash: HASH, blockHash, blockNumber: 123, status: 1, logs };
  const provider = { send: async () => '0x1', getTransaction: async () => { throw Error('Outer sender must not be assumed'); },
    getTransactionReceipt: async () => receipt };
  const result = { id, chainId: '0x1', atomic: true, status: 200,
    receipts: [{ transactionHash: HASH, blockHash, blockNumber: '0x7b', status: '0x1', logs }] };
  assert.equal(await checkedTreeBatch(eth, entry, result, provider), 'confirmed');
  assert.equal(await checkedTreeBatch(eth, entry, { ...result, status: 100, receipts: [] }, provider), 'pending');
  assert.equal(await checkedTreeBatch(eth, entry, { ...result, status: 400, receipts: [] }, provider), 'failed');
  for (const patch of [{ id: HASH }, { chainId: '0x2105' }, { atomic: false }, { status: 600 }, { receipts: [] }])
    await assert.rejects(checkedTreeBatch(eth, entry, { ...result, ...patch }, provider));
  await assert.rejects(checkedTreeBatch(eth, entry, { ...result, receipts: [{ ...result.receipts[0], blockHash: HASH }] }, provider), /differs from Ethereum/);
  await assert.rejects(checkedTreeBatch(eth, entry, { ...result, receipts: [{ ...result.receipts[0], logs: logs.slice(1) }] }, provider), /every reviewed/);
  const forged = log(ENS_MAINNET.publicResolver, 'TextChanged', [node, 'display', 'display', 'Forged']);
  await assert.rejects(checkedTreeBatch(eth, entry, { ...result, receipts: [{ ...result.receipts[0], logs: [forged] }] }, provider), /logs do not match/);
  await assert.rejects(checkedTreeBatch(eth, entry, { ...result, status: 500 }, provider), /conflicts/);
  receipt.logs = [];
  assert.equal(await checkedTreeBatch(eth, entry, { ...result, status: 500,
    receipts: [{ ...result.receipts[0], status: '0x0', logs: [] }] }, provider), 'reverted', 'A reverted user operation can have a successful outer receipt');
});

test('directory publication verifies pinned bytes and every contract identity before preparing only the root pointer', async () => {
  const bytes = await readFile(new URL('../data/agency-ens-directory.json', import.meta.url)), directory = JSON.parse(bytes);
  const requests = [...new Set(directory.contracts.map(row => row.project))].flatMap(p => catalogRequests(directory, p));
  const r = readers(Object.fromEntries(requests.map(row => [row.name, own(row.records, { address: row.address })])));
  const multi = new eth.Interface(['function aggregate3((address,bool,bytes)[]) view returns((bool,bytes)[])']);
  const call = r.provider.call;
  r.provider.getBlockNumber = async () => 123;
  r.provider.call = async tx => tx.to.toLowerCase() === '0xca11bde05977b3631167028862be2a173976ca11' ?
    multi.encodeFunctionResult('aggregate3', [await Promise.all(multi.decodeFunctionData('aggregate3', tx.data)[0]
      .map(async ([to, , data]) => [true, await call({ to, data })]))]) : call(tx);
  const fetcher = async () => new Response(bytes);
  const wanted = await directoryRequest(eth, directory, r.provider, fetcher);
  assert.deepEqual(wanted, { project: 'decentagency.eth', name: 'decentagency.eth', records: { [DIRECTORY_KEY]: REVIEWED_DIRECTORY.uri } });
  await assert.rejects(directoryRequest(eth, directory, r.provider, async () => new Response(Buffer.concat([bytes, Buffer.from(' ')]))), /bytes do not match/);
  const state = r.states.get(eth.namehash(requests[0].name));
  state.records = { ...state.records, display: state.records.display.toLowerCase() };
  await assert.rejects(directoryRequest(eth, directory, r.provider, fetcher), /Finish 1 contract identities/);
  r.states.delete(eth.namehash(requests[0].name));
  await assert.rejects(directoryRequest(eth, directory, r.provider, fetcher), /Finish 1 contract identities/);
});

test('mint verification rejects pending, reverted, transferred, wrong-token and changed-metadata receipts', async () => {
  const abi = new eth.Interface(['function uri(uint256) view returns(string)',
    'event TransferSingle(address indexed operator,address indexed from,address indexed to,uint256 id,uint256 value)']);
  const log = (id = 85n, from = eth.ZeroAddress) => ({ address: NFT, ...abi.encodeEventLog(abi.getEvent('TransferSingle'), [ACCOUNT, from, ACCOUNT, id, 100n]) });
  const receipt = { hash: HASH, status: 1, blockNumber: 100, logs: [log()] };
  const base = (r = receipt, uri = URI) => work => work({ getTransactionReceipt: async () => r, getBlockNumber: async () => 112,
    getCode: async () => '0x6000', call: async () => abi.encodeFunctionResult('uri', [uri]) });
  const edition = { collection: NFT, tokenId: '85', mintHash: HASH, metadataURI: URI, confirmations: 12 };
  assert.equal((await verifiedEdition(eth, edition, base())).minted, '100');
  for (const bad of [null, { ...receipt, status: 0 }]) await assert.rejects(verifiedEdition(eth, edition, base(bad)), /not confirmed/);
  for (const bad of [{ ...receipt, logs: [log(84n)] }, { ...receipt, logs: [log(85n, OTHER)] }])
    await assert.rejects(verifiedEdition(eth, edition, base(bad)), /does not mint/);
  await assert.rejects(verifiedEdition(eth, edition, base(receipt, 'ipfs://changed')), /no longer matches/);
  const params = new URLSearchParams({ 'ens-tree': 'project', 'ens-name': PROJECT, 'ens-version': 'v0.2.0', 'ens-repo': 'alice/garden',
    'ens-token': '85', 'ens-collection': NFT, 'ens-mint': HASH, 'ens-metadata': URI });
  assert.deepEqual(releaseTreeLink(params.toString()).edition, edition);
  params.set('ens-name', 'not-a-name');
  assert.throws(() => releaseTreeLink(params.toString()), /project name/);
});
