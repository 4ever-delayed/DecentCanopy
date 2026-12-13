import assert from 'node:assert/strict';
import test from 'node:test';
import { marketingOutlook } from '../scripts/marketing-outlook.mjs';

test('working cohort counts partial sets without treating buyers or resales as new creators', () => {
  const m = marketingOutlook('working', 10);
  assert.deepEqual([m.launches, m.three, m.winners], [8000, 4000, 1000]);
  assert.deepEqual([m.winnerSales, m.otherSales, m.unsold], [300000, 455000, 845000]);
  assert.deepEqual([m.floorBuyers, m.buyers, m.onboarded], [75000, 188750, 755000]);
  assert.deepEqual([m.resold, m.unprofitable, m.profitable], [75500, 60400, 15100]);
  assert.deepEqual([m.primaryFees, m.resaleFees], [75500000, 3737250]);
});

test('zero or universal resale cannot change first-sale demand; cohort requirements round up', () => {
  const none = marketingOutlook('strong', 0), all = marketingOutlook('strong', 100);
  assert.equal(none.launches, 2858);
  assert.equal(none.onboarded, 205375);
  assert.equal(marketingOutlook('cautious', 0).onboarded, 3800000);
  assert.deepEqual([none.resold, none.profitable, none.resaleFees], [0, 0, 0]);
  assert.equal(all.onboarded, none.onboarded);
  assert.equal(all.profitable + all.unprofitable, none.sales);
});
