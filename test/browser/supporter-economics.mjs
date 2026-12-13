import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = new URL('../../', import.meta.url), origin = 'https://canopy.test';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    const errors = [], unexpected = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) { unexpected.push(url.href); return route.abort(); }
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `
        <meta name="viewport" content="width=device-width">
        <link rel="stylesheet" href="/styles/spiral.css"><link rel="stylesheet" href="/styles/supporter-dnfts.css">
        <dialog class="sale-gallery"><main></main></dialog><script src="/ethers.js"></script>` });
      const file = url.pathname === '/ethers.js' ? 'relay/node_modules/ethers/dist/ethers.umd.min.js' : url.pathname.slice(1);
      await route.fulfill({ contentType: file.endsWith('css') ? 'text/css' : 'text/javascript', body: await readFile(new URL(file, root)) });
    });
    await page.goto(origin);
    await page.evaluate(async () => {
      window.walletRequests = 0;
      window.ethereum = { request() { window.walletRequests++; throw Error('Tokenomics must not request the wallet'); } };
      window.quoteFresh = true;
      const row = { source: 'Creator project listing', title: 'Fern', projectKey: 'fern', tokenId: '85', listingId: '0',
        market: '0x77a4D39E1926dB9870De6172aB8079c2CfA68946', collection: '0xe63EC9f8228720bAAC2fD528C0A6d06B3Dc5439B',
        minter: '0x3E62Ef3E204799fFD658B37b32Ff8A359c0AF4aD', payToken: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
        quantity: '8', priceUnits: '11080000', decimals: 6, symbol: 'USDC', proceeds: '9972000',
        royalty: '554000', fee: '554000', block: 123 };
      const { saleCard } = await import('/scripts/creator-sale-card.mjs');
      document.querySelector('main').append(saleCard(`0x${'22'.repeat(20)}`, row, () => window.quoteFresh, () => {}).card);
      document.querySelector('dialog').showModal();
    });
    const gallery = page.locator('.sale-gallery'), button = gallery.locator('.edition-economics');
    assert.equal(await gallery.getByRole('button', { name: 'Buy', exact: true }).count(), 1);
    const geometry = await button.evaluate(el => {
      const b = el.getBoundingClientRect(), p = el.parentElement.getBoundingClientRect();
      const share = el.parentElement.querySelector('.edition-share').getBoundingClientRect();
      return { right: p.right - b.right, bottom: p.bottom - b.bottom, separated: b.top >= share.bottom };
    });
    assert.ok(geometry.right < 10 && geometry.bottom < 10 && geometry.separated);
    await button.click();
    const dialog = page.locator('.supporter-economics[open]');
    assert.ok(await dialog.evaluate(el => el.matches(':modal') && el.scrollWidth <= el.clientWidth + 1));
    await dialog.getByText('11.08 USDC paid', { exact: true }).waitFor();
    await dialog.getByText('9.972 USDC', { exact: true }).waitFor();
    assert.equal(await dialog.locator('[data-econ-agency]').innerText(), '$361,111.10');
    await dialog.locator('[data-econ-pricing]').selectOption('markup');
    assert.equal(await dialog.locator('[data-econ-agency]').innerText(), '$355,000');
    await dialog.locator('[data-econ-gift]').selectOption('yes');
    await dialog.locator('[data-econ-through]').selectOption('50');
    assert.equal(await dialog.locator('[data-econ-agency]').innerText(), '$305,000');
    await dialog.locator('[data-econ-quote]').evaluate(el => {
      window.quoteUpdates = 0;
      new MutationObserver(() => window.quoteUpdates++).observe(el, { childList: true, subtree: true, characterData: true });
    });
    await page.waitForTimeout(1100);
    assert.equal(await page.evaluate(() => window.quoteUpdates), 0, 'unchanged quotes do not reannounce every second');
    await page.evaluate(() => { window.quoteFresh = false; });
    await dialog.getByText(/No verified current fee split/).waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.ok(await button.evaluate(el => document.activeElement === el));
    await button.click();
    await dialog.getByText(/No verified current fee split/).waitFor();
    await dialog.getByRole('button', { name: 'Close tokenomics' }).click();
    assert.ok(await gallery.isVisible());
    assert.equal(await page.evaluate(() => window.walletRequests), 0);
    assert.deepEqual(errors, []); assert.deepEqual(unexpected, []);
    await page.close();
  }
  console.log('Passed: actual sale-card info placement, exact quote, interactive scenarios, expiry, no repeated announcements, modal focus, desktop/mobile fit, no wallet or external requests.');
} finally { await browser.close(); }
