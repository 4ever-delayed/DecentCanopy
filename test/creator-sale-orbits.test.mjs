import assert from 'node:assert/strict';
import test from 'node:test';
import model from '../scripts/supporter-dnft-model.js';
import { officialRows, expiry, picturesFor, listingPictures } from '../scripts/creator-sale-inventory.mjs';
import { orbitSlots, orbitWallet } from '../scripts/creator-sale-orbits.mjs';
import { canopySupporters, projectEmblem } from '../scripts/canopy-emblems.mjs';

const chain = model.CHAINS[8453], wallet = `0x${'12'.repeat(20)}`, other = `0x${'34'.repeat(20)}`;
const token = { tokenId: '7', contract: chain.nft, chainId: 8453, creator: wallet,
  metadataUri: 'https://ipfs.io/ipfs/edition', metadataStatus: 'ok', name: 'Forest Supporter',
  listings: [{ id: '99', available: '999' }], creatorGithub: ['example'], projects: [{ name: 'Example' }] };
const active = { tokenId: 7n, nftContract: chain.nft, priceETH: 0n, priceToken: chain.usdc,
  priceAmount: 10_000_000n, active: true, available: 2n };
test('only sale inventory gets coins; a resale gets its own horizontal slot, never the issuer evidence anchor', () => {
  const row = { market:wallet, listingId:'0', tokenId:'75', collection:chain.nft };
  const edition = id => ({ id:`supporter-edition:8453:${chain.nft.toLowerCase()}:${id}` });
  const rows = [{ ...row, collection:other }, ...Array.from({ length:15 }, (_,i) => ({...row, listingId:String(i+1)})),
    { ...row, listingId:'16', tokenId:'79' }];
  const resale = {...row,listingId:'22',tokenId:'83'};
  const slots = orbitSlots(rows, ['75','79','83'].map(edition), [resale]);
  assert.deepEqual(slots.filter(s => s.edition).map(s => [s.edition.id,s.row?.listingId]),
    [[edition('75').id,'1']]);
  assert.equal(slots.filter(s => !s.resale).length,16);
  assert.equal(slots.at(-1).row,resale);
  assert.equal(slots.at(-1).resale,true);
});
function inventory(changes = {}) {
  const rows = changes.listings || [active];
  const facts = { paused: false, nextListingId: BigInt(rows.length), creatorOf: wallet, totalMinted: 10n,
    uri: 'ipfs://edition', balanceOf: 2n, ...changes };
  const batch = async calls => calls.map(([name, arg]) => {
    if (changes.fail === name) throw new Error('RPC unavailable');
    return name === 'getListing' ? rows[arg] : facts[name];
  });
  return officialRows(wallet, [token], model, batch);
}
test('only public wallet-bound creator blips are eligible, never linked projects, drafts or guessed identity', () => {
  const node = { id: `decent-creator:${wallet}`, kind: 'creator', creatorCid: 'public', creatorRecord: { wallet } };
  assert.equal(orbitWallet(node), wallet);
  for (const changed of [{ kind: 'repository' }, { creatorDraft: true }, { creatorCid: '' },
    { creatorRecord: { wallet: other } }, { creatorRecord: null, github: { login: 'example' }, publicWallet: { address: wallet } }]) {
    assert.equal(orbitWallet({ ...node, ...changed }), null);
  }
});
test('official offers use the exact live terms, creator, IPFS identity and custody, not snapshot offers', async () => {
  const [offer] = await inventory();
  assert.equal(offer.quantity, '2');
  assert.equal(offer.tokenId, '7');
  assert.equal(offer.href, model.listingUrl(token, { id: '0', active: true, available: '2', priceAmount: '10000000', priceETH: '0', priceToken: chain.usdc }));
  for (const changed of [{ paused: true }, { creatorOf: other }, { totalMinted: 0n }, { uri: 'ipfs://replacement' },
    { balanceOf: 1n }, { listings: [{ ...active, active: false }] }, { listings: [{ ...active, available: 0n }] },
    { listings: [{ ...active, priceToken: other }] }, { listings: [{ ...active, priceAmount: 5n }] },
    { listings: [{ ...active, nftContract: other }] }, { listings: [{ ...active, tokenId: 8n }] }]) {
    assert.deepEqual(await inventory(changed), []);
  }
});
test('even a checkout-ineligible listing reserves the same escrow stock; unknown rows never imply available', async () => {
  const listings = [active, { ...active, priceETH: 1n, priceToken: other, available: 1n }];
  assert.deepEqual(await inventory({ listings }), []);
  assert.equal((await inventory({ listings, balanceOf: 3n })).length, 1);
  for (const fail of ['getListing', 'balanceOf', 'creatorOf', 'uri']) await assert.rejects(inventory({ fail }), /RPC/);
  await assert.rejects(inventory({ nextListingId: 129n }), /bounded/);
});
test('no scan for a GitHub/repository/foreign-chain discovery match alone; stale or missing block time fails closed', async () => {
  const candidates = [{ ...token, creator: other }, { ...token, creator: null }, { ...token, chainId: 10 }];
  assert.deepEqual(await officialRows(wallet, candidates, model, () => assert.fail('must not scan')), []);
  assert.throws(() => expiry(100, 191000), /stale/);
  assert.throws(() => expiry(100, 1000), /stale/);
  assert.throws(() => expiry(undefined), /stale/);
  assert.equal(expiry(100, 102000), 190000);
});

test('collectible art is bound to the live token URI; missing fronts do not borrow the project portrait', () => {
  const row = { tokenId: '7', collection: chain.nft, metadataURI: 'ipfs://edition' };
  const series = { ...token, image: 'ipfs://portrait' };
  const noMirror = () => null;
  assert.deepEqual(picturesFor(row, series, model, noMirror), [
    { url: 'https://ipfs.io/ipfs/portrait', label: 'Image referenced by token metadata' },
  ]);
  for (const changed of [{ metadataUri: 'ipfs://old' }, { tokenId: '42' }, { contract: other }, { metadataStatus: 'stale' }]) {
    assert.deepEqual(picturesFor(row, { ...series, ...changed }, model, noMirror), []);
  }
  assert.deepEqual(picturesFor({ ...row, projectImage: 'https://example.org/project.webp' }, null, model, noMirror), []);
  const big = canopySupporters.find(e => e.name === 'BigNuten');
  const identified = { ...row, tokenId: big.tokenId, metadataURI: `ipfs://${big.cid}`, listingId: '999' };
  assert.equal(projectEmblem(identified), big, 'project identity is independent of listing and price');
  assert.notEqual(picturesFor(identified, null, model, noMirror)[0].url, big.icon);
  assert.equal(projectEmblem({ ...identified, metadataURI: 'ipfs://unknown' }), null);
});

test('a newly listed edition loads its own metadata without waiting for the scheduled snapshot', async () => {
  const row = { tokenId: '85', collection: chain.nft, metadataURI: 'ipfs://new-edition' };
  const requests = [];
  const fetchJSON = async (url, options) => {
    requests.push([url, options]);
    return { image: 'https://gateway.pinata.cloud/ipfs/collectible-front' };
  };
  const pictures = await listingPictures(row, null, model, () => null, fetchJSON);
  assert.deepEqual(pictures, [
    { url: 'https://gateway.pinata.cloud/ipfs/collectible-front', label: 'Image referenced by token metadata' },
  ]);
  assert.deepEqual(requests, [['https://gateway.pinata.cloud/ipfs/new-edition', { timeoutMs: 12000, maxBytes: 2_000_000 }]]);
  const mismatched = { ...token, tokenId: '85', image: 'https://example.org/old.png' };
  assert.deepEqual(await listingPictures(row, mismatched, model, () => null, fetchJSON), pictures);
  assert.equal(requests.length, 2, 'mismatched metadata does not suppress the live URI read');
  const matching = { ...mismatched, metadataUri: row.metadataURI };
  assert.deepEqual(await listingPictures(row, matching, model, () => null, () => assert.fail('already indexed')), [
    { url: matching.image, label: 'Image referenced by token metadata' },
  ]);
});

test('new-edition artwork tries the other public gateway and expands ERC-1155 token IDs', async () => {
  const row = { tokenId: '85', collection: chain.nft, metadataURI: 'ipfs://series/{id}.json' };
  const requests = [];
  const pictures = await listingPictures(row, null, model, () => null, async url => {
    requests.push(url);
    if (requests.length === 1) throw new Error('Gateway unavailable');
    return { image: 'ipfs://collectible-front' };
  });
  const path = `series/${'55'.padStart(64, '0')}.json`;
  assert.deepEqual(requests, [`https://gateway.pinata.cloud/ipfs/${path}`, `https://ipfs.io/ipfs/${path}`]);
  assert.equal(pictures[0].url, 'https://ipfs.io/ipfs/collectible-front');
});

test('unavailable or unsafe metadata leaves an explicit missing-artwork state, never a project portrait', async t => {
  const warning = t.mock.method(console, 'warn', () => {});
  const row = { tokenId: '85', collection: chain.nft, metadataURI: 'ipfs://new-edition',
    projectImage: 'https://example.org/project.png' };
  for (const read of [
    async () => { throw new Error('Gateway unavailable'); },
    async () => ({ image: 'javascript:alert(1)' }),
    async () => [],
  ]) {
    assert.deepEqual(await listingPictures(row, null, model, () => null, read), []);
  }
  assert.equal(warning.mock.callCount(), 3);
});
