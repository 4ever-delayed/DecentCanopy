import test from 'node:test';
import assert from 'node:assert/strict';
import { marketScenario, offerSplit } from '../scripts/supporter-economics.mjs';

test('all market scenarios reconcile receipts without treating gifts as mint revenue', () => {
  for (const price of ['net', 'markup', 'cents']) for (const gift of [false, true]) for (const through of [25, 50, 100]) {
    const m = marketScenario(price, gift, through);
    assert.equal(m.creator + m.agency + m.holder, m.gross);
    assert.equal(m.agency - m.inventory, m.fees1 + m.fees2);
    assert.equal(m.resold * 3n, m.first);
    assert.equal(m.gifts, gift ? m.first / 10n : 0n);
  }
  assert.equal(marketScenario().agency, 361_111_100_000n);
  assert.equal(marketScenario('net', true).gross, marketScenario().gross);
  assert.equal(marketScenario('net', true).inventory, 270_000_000_000n);
});

test('10 percent markup loses money while the reviewed net prices meet the target', () => {
  assert.equal(marketScenario('markup').resale.seller, 9_900_000n);
  assert.equal(marketScenario('net').resale.seller, 11_000_000n);
  assert.equal(marketScenario('cents').resale.seller, 11_007_000n);
  for (const args of [['unknown'], ['net', 'yes'], ['net', false, 0]])
    assert.throws(() => marketScenario(...args), RangeError);
});

const quote = { priceUnits: '11080000', proceeds: '9972000', royalty: '554000', fee: '554000', symbol: 'USDC', decimals: 6, block: 123 };
test('observed quotes preserve exact asset precision and reject unreconciled or unverified amounts', () => {
  const usdc = offerSplit(quote);
  assert.equal(usdc.total, '11.08 USDC');
  assert.equal(usdc.format(usdc.parts[0][2]), '9.972 USDC');
  assert.equal(offerSplit({ ...quote, priceUnits: '1000000000000000001', proceeds: '900000000000000001',
    royalty: '50000000000000000', fee: '50000000000000000', symbol: 'ETH', decimals: 18 }).total, '1.000000000000000001 ETH');
  assert.equal(offerSplit(null), null);
  assert.equal(offerSplit({ priceUnits: quote.priceUnits }), null, 'legacy offers have no invented split');
  for (const change of [{ proceeds: '1' }, { fee: '-1' }, { fee: '5.5' }, { priceUnits: undefined },
    { decimals: 18 }, { symbol: 'UNKNOWN' }, { block: 0 }, { block: 1.5 }])
    assert.throws(() => offerSplit({ ...quote, ...change }));
});
