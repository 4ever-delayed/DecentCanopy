'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ethers } = require('../relay/node_modules/ethers');

const collectionAddress = `0x${'11'.repeat(20)}`;
const minterAddress = `0x${'22'.repeat(20)}`;
const listingsAddress = `0x${'33'.repeat(20)}`;
const creator = `0x${'44'.repeat(20)}`;
const projectId = `decent-project:${creator}:forest`;
const projectHash = ethers.id(projectId);

function fixture(overrides = {}) {
  const calls = [];
  const listing = {
    active: true, quantity: 3n, unitPrice: 10_000_000n,
    collection: collectionAddress, seller: creator, creator, tokenId: 75n,
    payToken: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  };
  class Contract {
    constructor(address) { this.address = address; }
    async collection() { calls.push([this.address, 'collection']); return overrides.collection || collectionAddress; }
    async creatorSource(address) { calls.push([this.address, 'creatorSource', address]); return overrides.creatorSource || minterAddress; }
    async allowedCollection() { return true; }
    async useProductCreator() { return true; }
    async feesConfigured() { return true; }
    async paused() { return false; }
    async creatorSaleFeeBps() { return 1000n; }
    async resaleFeeBps() { return 500n; }
    async feeRecipient() { return creator; }
    async sellerListingIds() { return [7n]; }
    async getListing() { return { ...listing, ...overrides.listing }; }
    async productProject() { calls.push([this.address, 'productProject']); return overrides.projectHash || projectHash; }
    async productCreator() { calls.push([this.address, 'productCreator']); return overrides.productCreator || creator; }
    async hasRole() { return overrides.creatorRole !== false; }
    async isCreatorProjectApproved() { return overrides.projectApproved !== false; }
    async allowedPayToken() { return true; }
    async quote(id, n, at) { calls.push([this.address, 'quote', at]); return [overrides.quote ?? 10_000_000n, 9_000_000n, creator, 0n, 1_000_000n]; }
    async custodied() { return overrides.reserved ?? 3n; }
    async balanceOf() { return overrides.held ?? 3n; }
  }
  const provider = { getNetwork: async () => ({ chainId: 8453n }) };
  const config = { chainId: 8453, collectionAddress, minterAddress, listingsAddress };
  return { calls, provider, config, ethers: { ...ethers, Contract } };
}

test('project listings read creator provenance from the sidecar and listing state from the v0.2 contracts', async () => {
  const { readCreatorListings } = await import('../scripts/vendor/market/supporter-listings.mjs');
  const f = fixture();
  const rows = await readCreatorListings(f.config, creator, ['forest'], { ethers: f.ethers, provider: f.provider });
  assert.deepEqual(rows, [{
    listingId: '7', tokenId: '75', projectKey: 'forest', quantity: '3', priceUnits: '10000000',
    payToken: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', symbol: 'USDC', decimals: 6,
  }]);
  assert.ok(f.calls.some(([target, method]) => target === minterAddress && method === 'productProject'));
  assert.ok(f.calls.some(([target, method]) => target === minterAddress && method === 'productCreator'));
  assert.ok(f.calls.some(([target, method]) => target === listingsAddress && method === 'creatorSource'));
  assert.ok(f.calls.filter(([, method]) => ['productProject', 'productCreator'].includes(method))
    .every(([target]) => target === minterAddress));
});

test('missing or mismatched collection/minter/listings wiring is unavailable, never empty success', async () => {
  const { readCreatorListings } = await import('../scripts/vendor/market/supporter-listings.mjs');
  const missing = fixture();
  await assert.rejects(readCreatorListings({ ...missing.config, minterAddress: null }, creator, ['forest'],
    { ethers: missing.ethers, provider: missing.provider }), /creator minter sidecar/);
  for (const overrides of [{ collection: listingsAddress }, { creatorSource: collectionAddress }]) {
    const f = fixture(overrides);
    await assert.rejects(readCreatorListings(f.config, creator, ['forest'],
      { ethers: f.ethers, provider: f.provider }), /configuration unavailable/);
  }
});

test('a holder offer keeps its exact seller and original signed project, independently of the primary offer', async () => {
  const { readCreatorListings } = await import('../scripts/vendor/market/supporter-listings.mjs');
  const f = fixture({ listing: { seller: listingsAddress } });
  const options = { ethers: f.ethers, provider: f.provider, includeResales: true, exactId: '8' };
  const rows = await readCreatorListings(f.config, creator, ['forest'], options);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].seller, listingsAddress);
  assert.equal(rows[0].listingId, '8');
  assert.deepEqual(await readCreatorListings(f.config, creator, ['other-project'], options), []);
  const sellerProjects = new Map([[creator,['forest']]]);
  const [resale] = await readCreatorListings(f.config,listingsAddress,[],{...options,sellerProjects});
  assert.deepEqual([resale.seller,resale.issuer,resale.projectKey,resale.listingId],[listingsAddress,creator,'forest','8']);
  assert.deepEqual(await readCreatorListings(f.config,minterAddress,[],{...options,sellerProjects}),[]);
});

test('sidecar project/creator revocation and unsupported payment assets stay explicit', async () => {
  const { readCreatorListings } = await import('../scripts/vendor/market/supporter-listings.mjs');
  for (const overrides of [{ creatorRole: false }, { projectApproved: false }]) {
    const f = fixture(overrides);
    await assert.rejects(readCreatorListings(f.config, creator, ['forest'],
      { ethers: f.ethers, provider: f.provider }), /approval.*unavailable/);
  }
  const unsupported = fixture({ listing: { payToken: listingsAddress } });
  await assert.rejects(readCreatorListings(unsupported.config, creator, ['forest'],
    { ethers: unsupported.ethers, provider: unsupported.provider }), /unsupported payment asset/);
});

test('the creator sale needs a matching one-edition quote and covered custody at the observed block', async () => {
  const { readCreatorListings } = await import('../scripts/vendor/market/supporter-listings.mjs');
  for (const [overrides, reason] of [[{ reserved: 2n }, /funded/], [{ held: 2n }, /funded/], [{ quote: 123n }, /quote/]]) {
    const f = fixture(overrides);
    await assert.rejects(readCreatorListings(f.config, creator, ['forest'], { ...f, blockTag: 123 }), reason);
    assert.deepEqual(f.calls.find(c => c[1] === 'quote')[2], { blockTag: 123 });
  }
});
