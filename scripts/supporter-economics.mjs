const UNIT = 1_000_000n;
const prices = { net: 12_222_222n, markup: 11_000_000n, cents: 12_230_000n };
const count = n => n.toLocaleString('en-US');
const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = value => {
  const absolute = value < 0n ? -value : value;
  const fraction = (absolute % UNIT).toString().padStart(6, '0').replace(/0+$/, '');
  return `${value < 0n ? '−' : ''}$${count(absolute / UNIT)}${fraction ? `.${fraction.padEnd(2, '0')}` : ''}`;
};
function split(price, creatorSale) {
  const fee = price * (creatorSale ? 10n : 5n) / 100n;
  const royalty = creatorSale ? 0n : price * 5n / 100n;
  return { fee, royalty, seller: price - fee - royalty };
}

// Adapted from the reviewed standalone Supporter economics preview. Settlement
// arithmetic stays in six-decimal USDC units; each contract deduction rounds down.
export function marketScenario(pricing = 'net', gift = false, sellThrough = 100) {
  if (!Object.hasOwn(prices, pricing) || typeof gift !== 'boolean' || ![25, 50, 100].includes(sellThrough))
    throw new RangeError('Choose a listed pricing, gift and sell-through scenario');
  const price = prices[pricing], first = 300_000n * BigInt(sellThrough) / 100n, resold = first / 3n;
  const gifts = gift ? first / 10n : 0n, own = first - gifts;
  const primary = split(10n * UNIT, true), gifted = split(10n * UNIT, false), resale = split(price, false);
  const fees1 = own * primary.fee + gifts * gifted.fee, fees2 = resold * resale.fee;
  const inventory = gifts * gifted.seller, royalties1 = gifts * gifted.royalty, royalties2 = resold * resale.royalty;
  const creatorSales = own * primary.seller, creator = creatorSales + royalties1 + royalties2;
  const holder = resold * resale.seller, gross = first * 10n * UNIT + resold * price;
  return { price, first, resold, gifts, primary, gifted, resale, fees1, fees2, inventory, royalties1, royalties2,
    creatorSales, creator, holder, gross, agency: fees1 + fees2 + inventory, holderResult: holder - resold * 10n * UNIT };
}

export function offerSplit(row) {
  if (!row || [row.proceeds, row.royalty, row.fee].some(value => value == null)) return null;
  if (!['USDC', 'ETH'].includes(row.symbol) || row.decimals !== (row.symbol === 'USDC' ? 6 : 18) ||
      !Number.isSafeInteger(row.block) || row.block <= 0) throw new Error('Offer asset or observation block is not verified');
  const values = [row.priceUnits, row.proceeds, row.royalty, row.fee];
  if (values.some(value => !/^\d+$/.test(String(value)))) throw new Error('Offer quote contains invalid amounts');
  const [total, seller, royalty, fee] = values.map(BigInt);
  if (total <= 0n || seller + royalty + fee !== total) throw new Error('Offer split does not reconcile to its price');
  const format = value => {
    const unit = 10n ** BigInt(row.decimals), fraction = (value % unit).toString().padStart(row.decimals, '0').replace(/0+$/, '');
    return `${count(value / unit)}${fraction ? `.${fraction}` : ''} ${row.symbol}`;
  };
  return { total: format(total), parts: [
    ['seller', 'Seller', seller], ['creator', 'Creator royalty', royalty], ['agency', 'Agency fee', fee],
  ], format };
}

function flow(title, parts, format = money) {
  const total = parts.reduce((sum, [, , value]) => sum + value, 0n);
  return `<div class="econ-flow"><strong>${escape(title)}</strong>
    <div class="econ-bar" aria-hidden="true">${parts.map(([color, , value]) =>
      `<span class="econ-${color}" style="width:${Number(value) * 100 / Number(total)}%"></span>`).join('')}</div>
    <div class="econ-legend">${parts.map(([color, label, value]) =>
      `<span><i class="econ-${color}" aria-hidden="true"></i>${escape(label)}: <b>${escape(format(value))}</b></span>`).join('')}</div></div>`;
}

export function economicsButton(edition, currentOffer = () => null) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'edition-economics'; button.textContent = 'ⓘ';
  button.title = `Supporter #${edition.tokenId} · fees and tokenomics`;
  button.setAttribute('aria-label', button.title); button.setAttribute('aria-haspopup', 'dialog');
  button.onclick = event => {
    event.preventDefault(); event.stopPropagation();
    openEconomics(edition, currentOffer, button);
  };
  return button;
}

function openEconomics(edition, currentOffer, trigger) {
  document.querySelector('dialog.supporter-economics')?.close();
  const dialog = document.createElement('dialog');
  dialog.className = 'supporter-economics'; dialog.setAttribute('aria-labelledby', 'economics-title');
  dialog.innerHTML = `<header class="econ-header"><div><small>BASE · SUPPORTER ECONOMICS</small>
    <h2 id="economics-title">How the money moves · #${escape(edition.tokenId)}</h2></div>
    <button type="button" class="econ-close" aria-label="Close tokenomics" autofocus>×</button></header>
    <section class="econ-offer" aria-label="This offer"><h3>This offer · one copy</h3><div data-econ-quote role="status"></div></section>
    <section><small class="econ-eyebrow">ILLUSTRATIVE MARKET · NOT THIS TOKEN'S VALUATION</small>
      <h3>What 300,000 editions could earn</h3>
      <p>1,000 creators → 3 projects each → 100 copies per project. A mint creates inventory, not revenue.</p>
      <div class="econ-controls">
        <label>“10% profit” means<select data-econ-pricing><option value="net">Seller keeps $11 after fees</option>
          <option value="markup">Buyer pays $11 (+10% markup)</option><option value="cents">Net target · $12.23 whole-cent ask</option></select></label>
        <label>Optional mint gift<select data-econ-gift><option value="no">None · creator sells all 100</option><option value="yes">10 to DA · 90 to creator</option></select></label>
        <label>Inventory sold<select data-econ-through><option value="100">100%</option><option value="50">50%</option><option value="25">25%</option></select></label>
      </div>
      <div data-econ-results></div>
    </section>
    <section><h3>A 10% markup is not a 10% gain</h3>
      <svg viewBox="0 0 530 165" role="img" aria-label="Example: buy for 10 USDC, sell for 11, receive 9.90 after 5 percent royalty and 5 percent Agency fee, before gas.">
        <path d="M56 126H480M56 76H480M56 26H480" stroke="#648578" stroke-dasharray="4 4"/>
        <text x="4" y="130">−$1</text><text x="4" y="80">$0</text><text x="4" y="30">+$1</text>
        <path d="M64 126 464 26" stroke="#82c3ee" fill="none" stroke-width="4"/>
        <g fill="#ffd487"><circle cx="64" cy="126" r="5"/><circle cx="244" cy="81" r="5"/><circle cx="464" cy="26" r="5"/></g>
        <text x="64" y="151" text-anchor="middle">$10</text><text x="225" y="108" text-anchor="middle">$11 → −$0.10</text>
        <text x="283" y="65">break-even</text><text x="464" y="12" text-anchor="middle">≈ $12.22</text>
      </svg>
      <p>With these example fees, buying for $10 and reselling for $11 leaves <b>$9.90</b>. The first whole-cent break-even ask is <b>$11.12</b>.
      To keep $11, ask <b>$12.222222</b> for a single-copy USDC fill, or <b>$12.23</b> at whole cents. Gas raises both thresholds.</p>
    </section>
    <details><summary>ⓘ Assumptions and limits</summary><p>The market scenario uses 10 USDC first sales to outside buyers; one third of sold copies resell once.
      Creator sales pay a 10% Agency fee. Holder sales use a 5% Agency fee and an assumed 5% creator royalty; actual editions may use a lower royalty.
      Optional gifted inventory sells at the same rate as creator inventory. No self-trades, other venues, gas, subsidies, costs or taxes.
      $1 denotes 1 USDC; it is not an ETH conversion. Fees and seller receipts are not net profit. Unsold and last-bought inventory has no assumed realized gain.</p>
      <p>A sale can create withdrawable credit rather than immediate wallet delivery; withdrawal or sponsored delivery settles it separately. Supporter editions are not equity or guaranteed income.
      Checkout rechecks actual terms before signing; these scenarios are not forecasts or appraisals.</p>
      <a href="https://github.com/TheJollyLaMa/DecentMarket/blob/a617442380f7b8f19ac6f8b6ac8e0890c41c9935/contracts/DecentSupporterListings_v0.1.sol#L549" target="_blank" rel="noopener noreferrer">Market split contract ↗</a>
    </details>`;
  let previousQuote = Symbol('unread');
  function quote() {
    const target = dialog.querySelector('[data-econ-quote]');
    try {
      const row = currentOffer();
      if (row === previousQuote) return;
      previousQuote = row;
      const split = offerSplit(row);
      if (!split) {
        target.textContent = 'No verified current fee split is available here. Refresh offers to check again. The charts below are examples, not this edition’s quote.';
        return;
      }
      target.innerHTML = flow(`${split.total} paid`, split.parts, split.format) +
        `<small>Offer #${escape(row.listingId)} · Base block ${row.block} · gas extra. Checkout rechecks price and availability.</small>`;
    } catch (error) {
      target.textContent = `Offer economics unavailable: ${error.message}. The scenario charts are still illustrative.`;
      console.warn('[Canopy tokenomics]', error);
    }
  }
  function render() {
    const pricing = dialog.querySelector('[data-econ-pricing]').value, gift = dialog.querySelector('[data-econ-gift]').value === 'yes';
    const through = Number(dialog.querySelector('[data-econ-through]').value), m = marketScenario(pricing, gift, through);
    const rows = [
      ['Creators · own sales', m.creatorSales, 0n], ['Creators · royalties', m.royalties1, m.royalties2],
      ['DA · market fees', m.fees1, m.fees2], ['DA · inventory proceeds', m.inventory, 0n],
      ['Reselling holders', 0n, m.holder], ['Total volume', m.first * 10n * UNIT, m.resold * m.price],
    ];
    dialog.querySelector('[data-econ-results]').innerHTML = `
      <div class="econ-tiles" role="status"><div>Market volume<strong>${money(m.gross)}</strong></div>
        <div>DA receipts<strong data-econ-agency>${money(m.agency)}</strong></div><div>Average per creator<strong>${money(m.creator / 1000n)}</strong></div></div>
      <p>${through}% sell-through · ${gift ? '10 gifted copies per project' : 'no gifted copies'} · resale at ${money(m.price)}. Gross receipts before costs.</p>
      <figure><figcaption>Supply is not turnover</figcaption>
        <span>${count(m.first)} first sales × $10</span><div class="econ-bar" aria-hidden="true"><span class="econ-creator" style="width:${through}%"></span></div>
        <span>${count(m.resold)} later resales × ${money(m.price)}</span><div class="econ-bar" aria-hidden="true"><span class="econ-seller" style="width:${through / 3}%"></span></div>
        <small>Both bars use 300,000 copies. Resales transfer existing copies; they do not mint more.</small></figure>
      <figure><figcaption>Where the buyer's money goes</figcaption>
        ${flow('$10 · creator’s own listing', [['creator', 'Creator', m.primary.seller], ['agency', 'DA fee', m.primary.fee]])}
        ${gift ? flow('$10 · DA’s gifted inventory', [['agency', 'DA seller proceeds', m.gifted.seller], ['agency', 'DA fee', m.gifted.fee], ['creator', 'Creator royalty', m.gifted.royalty]]) : ''}
        ${flow(`${money(m.price)} · ordinary holder resale`, [['seller', 'Holder', m.resale.seller], ['creator', 'Creator royalty', m.resale.royalty], ['agency', 'DA fee', m.resale.fee]])}
        <p>A creator selling their own edition receives seller proceeds, not a second royalty. Selling DA's gifted inventory is a non-creator sale.</p></figure>
      <details><summary>Account for every dollar</summary><div class="econ-table"><table><thead><tr><th>Sale credits</th><th>First sales</th><th>Resales</th><th>Total</th></tr></thead><tbody>
        ${rows.map(([label, a, b]) => `<tr><th scope="row">${label}</th><td>${money(a)}</td><td>${money(b)}</td><td>${money(a + b)}</td></tr>`).join('')}
        </tbody></table></div></details>
      <p>Reselling holders paid ${money(m.resold * 10n * UNIT)} and receive ${money(m.holder)}: <b>${money(m.holderResult)} before gas</b>. Remaining holders have tokens, not realized gains.</p>`;
  }
  dialog.querySelector('.econ-close').onclick = () => dialog.close();
  dialog.onclose = () => { clearInterval(timer); dialog.remove(); if (trigger.isConnected) trigger.focus({ preventScroll: true }); };
  dialog.querySelectorAll('select').forEach(select => select.addEventListener('change', render));
  document.body.append(dialog); dialog.showModal(); quote(); render();
  const timer = setInterval(quote, 1000);
}
