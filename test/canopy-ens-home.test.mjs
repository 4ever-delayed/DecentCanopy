import assert from 'node:assert/strict';
import test from 'node:test';
import { ethers } from '../relay/node_modules/ethers/lib.esm/index.js';
import { checkSubname, contenthashUri, desiredEnsRecords, ensDelegateTransactions, ensDelegateUrl, ensNameControl, ensPendingCount, ensRootChoices, ensRecordCalls, ensRecordChanges,
  ipfsContenthash, ipfsSiteUri, readSupporterTexts, subnameLabel, subnameTransaction, wantedRecords }
  from '../scripts/canopy-ens-home.mjs';
import { COLLECTION } from '../scripts/supporter-holders.mjs';
import { SUPPORTER_EDITIONS, SUPPORTER_LIST } from '../scripts/supporter-ens-lists.mjs';
import { ENS_MAINNET } from '../scripts/vendor/busking/ens-name-gift.mjs';

const WALLET = '0x1111111111111111111111111111111111111111';
const OTHER = '0x2222222222222222222222222222222222222222';

test('a failed live supporter read is never treated as permission to overwrite an empty record', async () => {
  const text = new ethers.Interface(['function text(bytes32,string) view returns (string)']);
  const provider = { async call({ data }) {
    if (text.decodeFunctionData('text', data)[1] === SUPPORTER_LIST) throw new Error('RPC unavailable');
    return text.encodeFunctionResult('text', ['']);
  } };
  await assert.rejects(readSupporterTexts({ resolver: OTHER, node: ethers.namehash('agency.eth') }, { ethers, provider }), /RPC unavailable/);
});

test('project names become valid ENS subname labels', () => {
  assert.equal(subnameLabel('  My Big Café Project! '), 'my-big-cafe-project');
  assert.equal(subnameLabel('x'.repeat(70)).length, 63);
  assert.deepEqual(checkSubname('Seeds', 'jolly.eth'), { label: 'seeds', name: 'seeds.jolly.eth' });
  assert.throws(() => checkSubname('a.b', 'jolly.eth'), /letters, numbers/);
  assert.throws(() => checkSubname('seeds', 'jolly'), /root/);
});

test('record changes only set non-empty values that differ from ENS', () => {
  const desired = desiredEnsRecords({ description: 'Seeds', website: '', fallbackUrl: 'https://canopy/p', image: 'https://img', wallet: WALLET });
  const changes = ensRecordChanges(desired, { records: { description: 'Seeds', header: 'https://old-banner' }, addr: WALLET.toUpperCase().replace('0X', '0x') });
  assert.deepEqual(changes.map(c => [c.key, c.value]), [['url', 'https://canopy/p'], ['avatar', 'https://img']]);
  const node = ethers.namehash('seeds.jolly.eth'), resolver = new ethers.Interface(['function setText(bytes32,string,string)', 'function setAddr(bytes32,address)']);
  const [url] = ensRecordCalls(ethers, node, changes);
  assert.deepEqual([...resolver.decodeFunctionData('setText', url)], [node, 'url', 'https://canopy/p']);
  const [addr] = ensRecordCalls(ethers, node, ensRecordChanges(desiredEnsRecords({ wallet: OTHER }), { addr: WALLET }));
  assert.equal(resolver.decodeFunctionData('setAddr', addr)[1], ethers.getAddress(OTHER));
});

test('subnames mint through the NameWrapper only for wrapped parents', () => {
  const node = ethers.namehash('jolly.eth');
  const wrapped = subnameTransaction(ethers, { node, wrapped: true }, 'seeds', WALLET);
  assert.equal(wrapped.to, ENS_MAINNET.nameWrapper);
  const args = new ethers.Interface(['function setSubnodeRecord(bytes32,string,address,address,uint64,uint32,uint64)']).decodeFunctionData('setSubnodeRecord', wrapped.data);
  assert.deepEqual([args[0], args[1], args[2].toLowerCase(), args[3].toLowerCase(), args[5]], [node, 'seeds', WALLET, ENS_MAINNET.publicResolver, 0n]);
  const plain = subnameTransaction(ethers, { node, wrapped: false }, 'seeds', WALLET);
  assert.equal(plain.to, ENS_MAINNET.registry);
  const regArgs = new ethers.Interface(['function setSubnodeRecord(bytes32,bytes32,address,address,uint64)']).decodeFunctionData('setSubnodeRecord', plain.data);
  assert.equal(regArgs[1], ethers.id('seeds'));
});

test('name control follows the NameWrapper owner and flags names held by others', async () => {
  const registryOwner = { 'jolly.eth': ENS_MAINNET.nameWrapper, 'taken.jolly.eth': OTHER, 'free.jolly.eth': ethers.ZeroAddress };
  const byNode = Object.fromEntries(Object.entries(registryOwner).map(([name, owner]) => [ethers.namehash(name), owner]));
  const registry = new ethers.Interface(['function owner(bytes32) view returns (address)', 'function resolver(bytes32) view returns (address)']);
  const wrapper = new ethers.Interface(['function ownerOf(uint256) view returns (address)']);
  const provider = { async call({ to, data }) {
    if (to.toLowerCase() === ENS_MAINNET.nameWrapper) return wrapper.encodeFunctionResult('ownerOf', [WALLET]);
    const { name, args } = registry.parseTransaction({ data });
    return registry.encodeFunctionResult(name, [name === 'owner' ? byNode[args[0]] : ENS_MAINNET.publicResolver]);
  } };
  const parent = await ensNameControl('jolly.eth', WALLET, { ethers, provider });
  assert.equal(parent.wrapped, true); assert.equal(parent.controls, true);
  const taken = await ensNameControl('taken.jolly.eth', WALLET, { ethers, provider });
  assert.equal(taken.controls, false); assert.equal(taken.owner, OTHER);
  assert.equal((await ensNameControl('free.jolly.eth', WALLET, { ethers, provider })).owner, '');
});

test('an IPFS website becomes the ENS contenthash, matching CIDv0 and v1 spellings', () => {
  const v0 = 'QmRAQB6YaCyidP37UdDnjFY5vQuiBrcqdyoW1CuDgwxkD4', v1 = 'bafybeibj6lixxzqtsb45ysdjnupvqkufgdvzqbnvmhw2kf7cfkesy7r7d4';
  assert.equal(ipfsContenthash(v0), '0xe3010170122029f2d17be6139079dc48696d1f582a8530eb9805b561eda517e22a892c7e3f1f');
  assert.equal(ipfsContenthash(v1), ipfsContenthash(v0));
  assert.equal(contenthashUri(ipfsContenthash(v0)), `ipfs://${v1}`);
  assert.equal(ipfsSiteUri(`https://ipfs.io/ipfs/${v0}/`), `ipfs://${v0}`);
  assert.equal(ipfsSiteUri(`https://${v1}.ipfs.dweb.link/`), `ipfs://${v1}`);
  assert.equal(ipfsSiteUri(`https://ipfs.io/ipfs/${v0}/page.html`), '');
  assert.equal(ipfsSiteUri('https://example.com/'), '');
  const desired = desiredEnsRecords({ website: `https://ipfs.io/ipfs/${v0}` });
  assert.deepEqual(ensRecordChanges(desired, { records: { url: desired.records.url }, contenthash: `ipfs://${v1}` }), []);
  const [change] = ensRecordChanges(desired, { records: { url: desired.records.url }, contenthash: '' });
  assert.equal(change.key, 'contenthash');
  const node = ethers.namehash('seeds.jolly.eth'), [call] = ensRecordCalls(ethers, node, [change]);
  const args = new ethers.Interface(['function setContenthash(bytes32,bytes)']).decodeFunctionData('setContenthash', call);
  assert.deepEqual([args[0], args[1]], [node, ipfsContenthash(v0)]);
});

test('only the Agency root owner gets the Agency default, otherwise personal roots retain their order', async () => {
  const registry = new ethers.Interface(['function owner(bytes32) view returns (address)', 'function resolver(bytes32) view returns (address)']);
  let agencyOwner=OTHER;
  const provider = { lookupAddress: async () => '', async call({ data }) {
    const { name,args } = registry.parseTransaction({ data });
    const owner = args[0]===ethers.namehash('decentagency.eth') ? agencyOwner : WALLET;
    return registry.encodeFunctionResult(name, [name === 'owner' ? owner : ENS_MAINNET.publicResolver]);
  } };
  const names = ['artfi.jolly.eth', 'hut.party.jolly.eth'];
  assert.deepEqual((await ensRootChoices(WALLET, names, { ethers, provider })).map(r => r.name),
    ['jolly.eth', 'artfi.jolly.eth', 'party.jolly.eth', 'hut.party.jolly.eth']);
  provider.lookupAddress = async () => 'party.jolly.eth';
  assert.equal((await ensRootChoices(WALLET, names, { ethers, provider }))[0].name, 'party.jolly.eth');
  agencyOwner=WALLET;
  assert.equal((await ensRootChoices(WALLET, names, { ethers, provider }))[0].name,'decentagency.eth');
});

test('a resolver delegate edits records but never counts as the owner', async () => {
  const RESOLVER = '0x3333333333333333333333333333333333333333';
  const registry = new ethers.Interface(['function owner(bytes32) view returns (address)', 'function resolver(bytes32) view returns (address)']);
  const resolver = new ethers.Interface(['function isApprovedForAll(address,address) view returns (bool)', 'function isApprovedFor(address,bytes32,address) view returns (bool)']);
  const shared = ethers.namehash('dlang.agency.eth');
  const provider = { async call({ to, data }) {
    if (to.toLowerCase() === RESOLVER) {
      const { name, args } = resolver.parseTransaction({ data });
      return resolver.encodeFunctionResult(name, [name === 'isApprovedFor' && args[1] === shared && args[2].toLowerCase() === WALLET]);
    }
    const { name } = registry.parseTransaction({ data });
    return registry.encodeFunctionResult(name, [name === 'owner' ? OTHER : RESOLVER]);
  } };
  const delegated = await ensNameControl('dlang.agency.eth', WALLET, { ethers, provider });
  assert.deepEqual([delegated.controls, delegated.delegated, delegated.editsRecords], [false, true, true]);
  const locked = await ensNameControl('canopy.agency.eth', WALLET, { ethers, provider });
  assert.deepEqual([locked.controls, locked.editsRecords], [false, false]);
});

test('owner approval links and transactions batch every name into one resolver call', () => {
  const url = new URL(ensDelegateUrl('https://x.test/DecentCanopy/index.html?canopy=creators', WALLET.toUpperCase().replace('0X', '0x'), ['DLang.agency.eth', 'dlang.agency.eth', 'canopy.agency.eth']));
  assert.equal(url.pathname, '/DecentCanopy/index.html');
  assert.deepEqual([url.searchParams.get('ens-delegate'), url.searchParams.get('ens-names')], [WALLET, 'dlang.agency.eth,canopy.agency.eth']);
  const resolver = ENS_MAINNET.publicResolver, iface = new ethers.Interface(['function multicall(bytes[])', 'function approve(bytes32,address,bool)']);
  const txs = ensDelegateTransactions(ethers, WALLET, [
    { resolver, node: ethers.namehash('dlang.agency.eth'), approved: true }, { resolver, node: ethers.namehash('canopy.agency.eth'), approved: false }]);
  assert.equal(txs.length, 1); assert.equal(txs[0].to, resolver);
  const calls = iface.decodeFunctionData('multicall', txs[0].data)[0].map(call => iface.decodeFunctionData('approve', call));
  assert.deepEqual(calls.map(c => [c[0], c[1].toLowerCase(), c[2]]),
    [[ethers.namehash('dlang.agency.eth'), WALLET, true], [ethers.namehash('canopy.agency.eth'), WALLET, false]]);
});

test('supporter list changes carry a short note and are written as ordinary text records', () => {
  const editions = `eip155:8453/erc1155:${COLLECTION}/79`;
  const changes = ensRecordChanges({ records: { description: 'Seeds', [SUPPORTER_LIST]: `${WALLET},${OTHER}`, [SUPPORTER_EDITIONS]: editions } },
    { records: { description: 'Seeds', [SUPPORTER_LIST]: WALLET } });
  assert.deepEqual(changes.map(c => [c.key, c.note]), [[SUPPORTER_LIST, '2 supporters · 1 new'], [SUPPORTER_EDITIONS, '1 edition']]);
  const node = ethers.namehash('seeds.jolly.eth'), iface = new ethers.Interface(['function setText(bytes32,string,string)']);
  assert.deepEqual([...iface.decodeFunctionData('setText', ensRecordCalls(ethers, node, [changes[0]])[0])], [node, SUPPORTER_LIST, `${WALLET},${OTHER}`]);
  assert.equal(ensRecordChanges({ records: { description: 'Seeds' } }, {})[0].note, undefined);
});

test('wanted records add the supporter lists only for entries that have supporters, and survive a lists failure', async () => {
  const seen = [];
  const lists = async (scope, live, deps) => { seen.push([scope.key, live[SUPPORTER_LIST], deps.ethers === ethers]); return { [SUPPORTER_LIST]: WALLET }; };
  const entry = { fields: { description: 'Seeds' }, supporters: { wallet: OTHER, key: 'seeds', projectKeys: ['seeds'] } };
  assert.deepEqual((await wantedRecords(entry, { records: { [SUPPORTER_LIST]: OTHER } }, { ethers, lists })).records, { description: 'Seeds', [SUPPORTER_LIST]: WALLET });
  assert.deepEqual(seen, [['seeds', OTHER, true]]);
  assert.deepEqual((await wantedRecords({ fields: { description: 'Seeds' } }, {}, { ethers, lists })).records, { description: 'Seeds' });
  assert.equal(seen.length, 1, 'a draft without supporters never reads the lists');
  const warn = console.warn;
  console.warn = () => {};
  try { assert.deepEqual((await wantedRecords(entry, {}, { ethers, lists: async () => { throw new Error('rpc down'); } })).records, { description: 'Seeds' }); }
  finally { console.warn = warn; }
});

test('the pending count includes supporter list changes for names the wallet can edit', async () => {
  const registry = new ethers.Interface(['function owner(bytes32) view returns (address)', 'function resolver(bytes32) view returns (address)']);
  const resolver = new ethers.Interface(['function text(bytes32,string) view returns (string)', 'function addr(bytes32) view returns (address)', 'function contenthash(bytes32) view returns (bytes)']);
  const onchain = { [SUPPORTER_LIST]: OTHER };
  const providerFor = owner => ({ async call({ to, data }) {
    if (to.toLowerCase() === ENS_MAINNET.publicResolver.toLowerCase()) {
      const { name, args } = resolver.parseTransaction({ data });
      return resolver.encodeFunctionResult(name, [name === 'text' ? onchain[args[1]] || '' : name === 'addr' ? ethers.ZeroAddress : '0x']);
    }
    const { name } = registry.parseTransaction({ data });
    return registry.encodeFunctionResult(name, [name === 'owner' ? owner : ENS_MAINNET.publicResolver]);
  } });
  const seen = [];
  const lists = async (scope, live) => { seen.push([scope.key, live[SUPPORTER_LIST]]); return { [SUPPORTER_LIST]: `${OTHER},${WALLET}` }; };
  const entries = [{ key: 'seeds', ens: 'seeds.jolly.eth', fields: {}, supporters: { wallet: WALLET, key: 'seeds', projectKeys: ['seeds'] } },
    { key: 'draft', ens: 'draft.jolly.eth', fields: {} }, { key: 'none', kind:'project', ens: '', fields: {}, supporters: { wallet: WALLET, projectKeys: [] } }];
  assert.equal(await ensPendingCount(WALLET, entries, { ethers, provider: providerFor(WALLET), lists }), 2);
  assert.deepEqual(seen, [['seeds', OTHER]], 'the live text is read from ENS before merging');
  assert.equal(await ensPendingCount(WALLET, entries, { ethers, provider: providerFor(ethers.getAddress(OTHER)), lists }), 1);
  assert.equal(seen.length, 1, 'a name someone else owns is never checked for lists');
});
