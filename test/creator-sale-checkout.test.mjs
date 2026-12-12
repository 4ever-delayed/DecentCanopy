import assert from 'node:assert/strict';
import test from 'node:test';
import { ethers } from '../relay/node_modules/ethers/lib.esm/index.js';
import { buyOneEdition, officialEmblem, matchesQuote, projectBuyerSupported, purchasedEditionIds } from '../scripts/creator-sale-checkout.mjs';
import { canopySupporters } from '../scripts/canopy-emblems.mjs';
import { SELLER_LISTINGS_ABI, CREATOR_USDC } from '../scripts/vendor/market/supporter-listings.mjs';

const config = { chainId: 8453, collectionAddress: '0xe63EC9f8228720bAAC2fD528C0A6d06B3Dc5439B',
  minterAddress: '0x3E62Ef3E204799fFD658B37b32Ff8A359c0AF4aD', listingsAddress: '0x77a4D39E1926dB9870De6172aB8079c2CfA68946' };
const buyer = `0x${'11'.repeat(20)}`, creator = `0x${'22'.repeat(20)}`, projectKey = 'fern';
const offer = { tokenId: '88', projectKey, listingId: '5', payToken: CREATOR_USDC,
  priceUnits: '10000000', decimals: 6, symbol: 'USDC', quantity: '4' };

test('inline handoff matches exact official CID/listing or exact seller-side deployment', () => {
  const edition = canopySupporters[0], row = { source: 'Official collection escrow', collection: config.collectionAddress,
    market: '0x31b07b83e99A9bdF379bf40225b8A80d3804C89d', tokenId: edition.tokenId, metadataURI: `ipfs://${edition.cid}`, href: edition.url };
  assert.equal(officialEmblem(row), edition);
  for (const d of [{ tokenId: '999' }, { metadataURI: 'ipfs://other' }, { href: edition.url.replace('listingId=', 'listingId=9') }]) {
    assert.ok(!officialEmblem({ ...row, ...d }));
  }
  const sidecar = { source: 'Creator project listing', minter: config.minterAddress, collection: config.collectionAddress, market: config.listingsAddress };
  assert.equal(projectBuyerSupported(sidecar), true);
  assert.equal(projectBuyerSupported({ ...sidecar, market: row.market }), false);
  const q = { ...offer, quantity: '1', total: '10.0', seller: creator };
  assert.equal(matchesQuote(offer, q, creator, ethers), true);
  for (const d of [{ priceUnits: '12000000' }, { tokenId: '99' }, { payToken: buyer }, { seller: buyer }, { total: '11' }]) {
    assert.equal(matchesQuote(offer, { ...q, ...d }, creator, ethers), false);
  }
});

test('canonical sidecar buyer: separate exact approval, atomic capped buy, event-verified receipt and no resend on uncertainty (memory only)', async () => {
  const price = BigInt(offer.priceUnits), txs = [], storage = new Map(), quote = [price, 9_000_000n, creator, 0n, 1_000_000n];
  Object.assign(quote, { total: quote[0], sellerProceeds: quote[1], royaltyAmount: quote[3], platformFee: quote[4] });
  const token = new ethers.Interface(['event Approval(address indexed owner,address indexed spender,uint256 value)',
    'function approve(address,uint256)']), listings = new ethers.Interface(SELLER_LISTINGS_ABI);
  let allowance = 0n, omitEvent = false, shouldConfirm = false;
  class Contract {
    collection = async () => config.collectionAddress; creatorSource = async () => config.minterAddress;
    allowedCollection = async () => true; useProductCreator = async () => true; feesConfigured = async () => true;
    paused = async () => false; creatorSaleFeeBps = async () => 1000n; resaleFeeBps = async () => 500n;
    feeRecipient = async () => creator; sellerListingIds = async () => [5n]; productCreator = async () => creator;
    productProject = async () => ethers.id(`decent-project:${creator}:${projectKey}`);
    hasRole = async () => true; isCreatorProjectApproved = async () => true; allowedPayToken = async () => true;
    quote = async () => quote; custodied = async () => 4n; balanceOf = async () => 999_000_000n; allowance = async () => allowance;
    getListing = async () => ({ active: true, quantity: 4n, unitPrice: price, collection: config.collectionAddress,
      seller: creator, creator, tokenId: 88n, payToken: CREATOR_USDC });
  }
  globalThis.ethers = { ...ethers, Contract };
  const { SupporterPurchase } = await import('../scripts/vendor/market/supporter-purchase.mjs');
  const provider = { getNetwork: async () => ({ chainId: 8453n }), call: async () => '0x', estimateGas: async () => 100n,
    getTransactionCount: async () => txs.length, getTransaction: async h => txs.find(t => t.hash === h),
    getBlockNumber: async () => 101, getBlock: async () => ({ hash: 'canonical' }),
    getTransactionReceipt: async h => {
      const tx = txs.find(t => t.hash === h), approved = tx.to === CREATOR_USDC;
      const log = approved ? token.encodeEventLog('Approval', [buyer, config.listingsAddress, price])
        : listings.encodeEventLog('Purchased', [5n, buyer, creator, 1n, CREATOR_USDC, price]);
      return { status: 1, blockNumber: 100, blockHash: 'canonical', logs: omitEvent ? [] : [{ ...log, address: tx.to }] };
    } };
  const signer = { sendTransaction: async spec => {
    const tx = { ...spec, from: buyer, hash: ethers.id(`mock:${txs.length}`), wait: async n => assert.equal(n, 2) };
    txs.push(tx); return tx;
  } };
  const client = new SupporterPurchase({ config, creator, projectKey, listingId: '5', quantity: '1' }, { provider,
    storage: { getItem: key => storage.get(key) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) },
    getWallet: async () => ({ address: buyer, signer, check: async () => {} }),
    confirm: q => shouldConfirm && matchesQuote(offer, q, creator, ethers) });
  assert.equal((await client.execute()).cancelled, true);
  assert.equal(txs.length, 0);
  shouldConfirm = true;
  const stages = [];
  await assert.rejects(buyOneEdition(client, (step, phase) => stages.push(`${step}:${phase}`)), /approval is no longer sufficient/);
  assert.deepEqual(stages, ['approve:wallet', 'approve:mining', 'purchase:checking']);
  assert.equal(txs.length, 1, 'a stale allowance must not ask for a second approval');
  assert.equal(txs[0].data, token.encodeFunctionData('approve', [config.listingsAddress, price]));
  allowance = price; omitEvent = true;
  await assert.rejects(client.execute(), /Receipt lacks/);
  assert.equal(txs[1].data, listings.encodeFunctionData('purchaseWithToken', [5n, 1n, price]));
  await assert.rejects(client.execute(), /pending or unknown/);
  omitEvent = false;
  const confirmed = await client.reconcile();
  assert.equal(confirmed.completed, 'purchase');
  assert.equal(confirmed.totalPaid, String(price));
  assert.equal(confirmed.blockNumber, 100);
  assert.equal(txs.length, 2, 'receipt-only recovery never sends another transaction');
  const journal = Object.fromEntries(storage);
  Object.defineProperty(journal, 'getItem', { value: key => journal[key] });
  assert.deepEqual(purchasedEditionIds(buyer, journal), ['88'], 'the buyer shelf can discover an edition missing from the snapshot');
  assert.deepEqual(purchasedEditionIds(creator, journal), []);
  const direct = [];
  assert.equal((await buyOneEdition(client, (step, phase) => direct.push([step, phase]))).completed, 'purchase');
  assert.deepEqual(direct, [['purchase','wallet'], ['purchase','mining']], 'existing allowance needs only the purchase prompt');
  delete globalThis.ethers;
});
