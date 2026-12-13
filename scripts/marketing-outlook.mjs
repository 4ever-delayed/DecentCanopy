// Annual cohort assumptions, not measured conversions. The sellout rate is
// conditional on releasing all three sets, not three independent sellout bets.
const cases = {
  cautious: { releaseThree: 40, allSellOut: 10, partialFill: 20, buyerRate: 15, copiesPerBuyer: 2 },
  working:  { releaseThree: 50, allSellOut: 25, partialFill: 35, buyerRate: 25, copiesPerBuyer: 4 },
  strong:   { releaseThree: 70, allSellOut: 50, partialFill: 50, buyerRate: 40, copiesPerBuyer: 6 },
};

export function marketingOutlook(scenario, resaleRate) {
  if (!Object.hasOwn(cases, scenario) || !Number.isInteger(resaleRate) || resaleRate < 0 || resaleRate > 100)
    throw new RangeError('Choose a listed response scenario and a resale percentage from 0 to 100');
  const assumptions = cases[scenario];
  const { releaseThree, allSellOut, partialFill, buyerRate, copiesPerBuyer } = assumptions;
  const winners = 1000;
  const three = Math.ceil(winners * 100 / allSellOut);
  const launches = Math.ceil(three * 100 / releaseThree);
  const winnerSales = winners * 3 * 100;
  // Model one set for early exits; partialFill is a cohort average, not a sellout probability.
  const otherSets = (three - winners) * 3 + (launches - three);
  const otherSales = otherSets * partialFill;
  const sales = winnerSales + otherSales;
  const buyers = Math.ceil(sales / copiesPerBuyer);
  const onboarded = Math.ceil(buyers * 100 / buyerRate);
  const floorBuyers = Math.ceil(winnerSales / copiesPerBuyer);
  const resold = Math.floor(sales * resaleRate / 100);
  const low = Math.floor(resold / 2), markup = Math.floor(resold * 30 / 100), profitable = resold - low - markup;
  // Integer USDC cents per single-copy fill. Creator listings: 10% DA fee.
  // Ordinary resales: 5% DA + 5% creator royalty; gross prices $8 / $11 / $13.
  const primaryFees = sales * 100, resaleFees = low * 40 + markup * 55 + profitable * 65;
  return { assumptions, winners, three, launches, winnerSales, otherSales, unsold: otherSets * 100 - otherSales,
    sales, buyers, onboarded, floorBuyers, resold, unprofitable: low + markup, profitable, primaryFees, resaleFees };
}

const number = n => n.toLocaleString('en-US');
const dollars = cents => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const line = (label, count, max) => `<div class="outlook-line"><span>${label}</span><b>${number(count)}</b>
  <i aria-hidden="true" style="--width:${100 * count / max}%"></i></div>`;
function stack(parts) {
  const total = parts.reduce((sum, [, count]) => sum + count, 0);
  return `<div class="outlook-stack" aria-hidden="true">${parts.map(([, count], i) =>
    `<i class="outlook-color-${i}" style="width:${100 * count / total}%"></i>`).join('')}</div>
    <div class="outlook-legend">${parts.map(([label, count], i) =>
      `<span><i class="outlook-color-${i}" aria-hidden="true"></i>${label} <b>${number(count)}</b></span>`).join('')}</div>`;
}

export function mountMarketingOutlook(root) {
  const response = root.querySelector('[data-response]'), resale = root.querySelector('[data-resale]');
  function render() {
    const m = marketingOutlook(response.value, Number(resale.value)), a = m.assumptions;
    root.querySelector('[data-outlook-assumptions]').textContent =
      `Of launching creators, ${a.releaseThree}% release three sets; of those, ${a.allSellOut}% sell out all three. Others release one set or miss the three-sellout goal. Across those sets, ${a.partialFill} of 100 copies sell on average. Of onboarded people, ${a.buyerRate}% buy, averaging ${a.copiesPerBuyer} first-sale copies per buyer across the year.`;
    root.querySelector('[data-outlook-results]').innerHTML = `
      <div class="outlook-headline" role="status"><small>Audience to onboard</small><strong>${number(m.onboarded)}</strong>
        <span>${a.buyerRate}% buy → <b>${number(m.buyers)}</b> paying supporters × ${a.copiesPerBuyer} copies/year</span></div>
      <figure><figcaption>🌱 Creator path <small>people, not projects</small></figcaption>
        ${line('Launch a first set', m.launches, m.launches)}${line('Release three sets', m.three, m.launches)}${line('Sell out all three', m.winners, m.launches)}</figure>
      <figure><figcaption>🎟️ First-sale demand <small>100 copies per set · $10 each</small></figcaption>
        ${stack([['Sold · winning sets', m.winnerSales], ['Sold · other sets', m.otherSales], ['Unsold', m.unsold]])}
        <p>The winners alone need ${number(m.floorBuyers)} buyers at this purchase rate. Even enough buyers in total won’t guarantee demand for each project.</p></figure>
      <figure><figcaption>↻ What happens next? <small>of ${number(m.sales)} sold copies</small></figcaption>
        ${stack([['Not resold', m.sales - m.resold], ['Resold at a loss', m.unprofitable], ['Resold at a gain', m.profitable]])}
        <p>Illustration: half of resales at $8, 30% at $11, 20% at $13. After 5% royalty + 5% DA fee, even $11 returns only $9.90. Resales do not fill unsold sets.</p></figure>
      <p class="outlook-takeaway"><b>DA fees, not profit:</b> ${dollars(m.primaryFees)} from first sales + ${dollars(m.resaleFees)} from resales. A three-set sellout nets its creator $2,700 from first sales before costs, plus any resale royalties.</p>
      <p class="outlook-next"><b>Before buying reach:</b> first-sale fees yield only ${dollars(m.primaryFees / m.onboarded)} per onboarded person before costs. Test referrals with 20 creators and measure paid buyers, not wallet connects.</p>`;
  }
  render();
  response.addEventListener('change', render);
  resale.addEventListener('change', render);
}
