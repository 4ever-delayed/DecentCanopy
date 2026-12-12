// Read-only browser acceptance. Requires a reachable public creator and at
// least one live sale. Wallet handoff is intercepted by a rejecting mock.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { canopySupporters } from './canopy-emblems.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.CANOPY_URL || 'http://127.0.0.1:8835/';
const shots = process.env.SCREENSHOT_DIR;
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', hasTouch: true });
  await page.addInitScript(() => localStorage.setItem('decentcanopy-tour-v1', 'done'));
  await page.clock.install();
  await page.goto(new URL('?canopy=creators&view=1&track=creator&entity=decent-creator:0x807061df657a7697c04045da7d16d941861caabc&focus=1', base).href, { waitUntil: 'domcontentloaded' });
  const orbit = page.getByRole('group',{name:'TheJollyLaMa sale orbit'}), badge = orbit.locator('.creator-sale-badge');
  const coins = orbit.locator('.creator-sale-coin[aria-haspopup="dialog"]');
  const dialog = page.locator('.creator-sale-dialog');
  await badge.focus();
  await coins.first().waitFor({ timeout: 40000 });
  await badge.blur();
  // No injected wallet on load. Trap any wallet call while browsing/inspecting.
  await page.evaluate(() => {
    window.orbitWalletCalls = [];
    window.ethereum = { request: async ({ method }) => { window.orbitWalletCalls.push(method); throw new Error('No wallet in this test'); } };
  });
  const count = await coins.count();
  const compact = (await coins.first().boundingBox()).width;
  const center = () => orbit.evaluate(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y }; });
  const p = await center();
  await page.mouse.move(p.x, p.y);
  await orbit.locator('button').first().evaluate(el => {
    if (!el.closest('.creator-sale-orbit').classList.contains('expanded')) throw new Error('Hover did not expand the issuer orbit.');
  });
  assert.ok((await coins.first().boundingBox()).width > compact);
  if (shots) await page.screenshot({ path: `${shots}/creator-sale-orbit.png`,
    clip: { x: Math.max(0, Math.min(920, p.x - 260)), y: Math.max(0, Math.min(620, p.y - 190)), width: 520, height: 380 } });

  // A relisting of the same art may correctly use external checkout. Exercise
  // the embedded handoff only on an offer with a reviewed market/listing ID.
  const keys = new Set(canopySupporters.map(item => {
    const q = new URL(item.url).searchParams;
    return `${q.get('escrow').toLowerCase()}:${q.get('listingId')}:${item.tokenId}`;
  }));
  const key = (await coins.evaluateAll(items => items.map(el => el.dataset.key))).find(k => keys.has(k));
  assert.ok(key, 'at least one reviewed embedded offer is active');
  const coin = orbit.locator(`.creator-sale-coin[data-key="${key}"]`);
  const box = await coin.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move((p.x + 2 * x) / 3, (p.y + 2 * y) / 3, { steps: 12 });
  await page.waitForTimeout(700);
  assert.ok((await orbit.getAttribute('class')).includes('expanded'), 'slow crossing retains the ring');
  await page.mouse.move(x, y, { steps: 12 });
  await coin.click();
  assert.ok(await dialog.isVisible());
  assert.match(await dialog.locator('article').innerText(), /available/);
  const mapShare = coin.locator('..').getByRole('link',{name:/Share edition/});
  const cardShare = dialog.locator('.sale-edition-front').getByRole('link',{name:/Share edition/});
  assert.equal(await cardShare.getAttribute('href'),await mapShare.getAttribute('href'));
  const projectImg = await coin.locator('img').getAttribute('src');
  assert.equal(await dialog.locator('.sale-project-face img').getAttribute('src'), projectImg);
  await dialog.locator('.sale-edition-front img').evaluate(img => img.decode());
  assert.notEqual(await dialog.locator('.sale-edition-front img').getAttribute('src'), projectImg);
  if (shots) await dialog.screenshot({ path: `${shots}/creator-sale-desktop.png` });
  const title = await dialog.locator('.edition-story h4').innerText();
  assert.match(title, /What’s in v/);
  assert.match(await dialog.getByRole('link', { name: 'Release notes' }).getAttribute('href'), /\/releases\/tag\/v/);
  assert.ok(await dialog.getByRole('link', { name: 'Website' }).isVisible());
  assert.ok(await dialog.getByRole('link', { name: /Edition creator/ }).isVisible());
  assert.doesNotMatch(await dialog.innerText(), /Official collection escrow|Open DecentMarket|0x[a-f\d]{40}/i);
  await dialog.getByRole('button', { name: 'Buy', exact: true }).click();
  const checkout = page.locator('.creator-start-offer[open]');
  await checkout.waitFor();
  await checkout.getByText(/Enable the MetaMask extension|No MetaMask/).waitFor({ timeout: 25000 });
  assert.deepEqual(await page.evaluate(() => window.orbitWalletCalls), []);
  await checkout.getByRole('button', { name: 'Back to edition', exact: false }).click();
  // An isolated browser with no wallet extension. Emulate a funded, authorized
  // buyer; every transaction request is captured and rejected locally.
  await page.evaluate(async () => {
    const { canopySupporters } = await import('./scripts/canopy-emblems.mjs');
    const { default: market } = await import('./scripts/vendor/market/market-buy.mjs');
    const { ethers: e } = window, { ESCROW, DNFT, USDC } = market.BASE;
    const [,listingId,tokenId] = document.querySelector('.sale-gallery select').value.split(':');
    const item = canopySupporters.find(p => p.tokenId === tokenId && new URL(p.url).searchParams.get('listingId') === listingId);
    const selected = new URL(item.url);
    const id = BigInt(selected.searchParams.get('listingId')), price = BigInt(selected.searchParams.get('priceUSDC'));
    const abi = new e.Interface([...market.MARKET_ESCROW_ABI, 'function uri(uint256) view returns(string)',
      'function balanceOf(address,uint256) view returns(uint256)', 'function balanceOf(address) view returns(uint256)',
      'function allowance(address,address) view returns(uint256)']);
    const buyer = `0x${'12'.repeat(20)}`;
    window.mockSends = [];
    window.ethereum = { isMetaMask: true, request: async ({ method, params = [] }) => {
      window.orbitWalletCalls.push(method);
      if (method === 'eth_accounts') return [buyer];
      if (method === 'eth_chainId') return '0x2105';
      if (method === 'eth_blockNumber') return '0x100';
      if (method === 'eth_estimateGas') return '0x18000';
      if (method === 'eth_call') {
        const tx = params[0], call = abi.parseTransaction(tx);
        const data = { nextListingId: [id + 1n], paused: [false], uri: [`ipfs://${item.cid}`],
          listings: call.name === 'listings' && call.args[0] === id ? [DNFT, item.tokenId, 0n, USDC, price, 1n, true, ''] :
            [e.ZeroAddress, 0n, 0n, e.ZeroAddress, 0n, 0n, false, ''],
          balanceOf: [e.getAddress(tx.to) === DNFT ? 1n : price], allowance: [price] };
        return abi.encodeFunctionResult(call.fragment, data[call.name]);
      }
      if (method === 'eth_sendTransaction') {
        const tx = params[0];
        window.mockSends.push(e.getAddress(tx.to) === ESCROW && tx.data === abi.encodeFunctionData('purchaseWithToken', [id, 1n]) &&
          e.getAddress(tx.from) === buyer && BigInt(tx.value || 0) === 0n);
        throw Object.assign(new Error('Mock buyer declined'), { code: 4001 });
      }
      throw new Error(`Unexpected mock wallet method ${method}`);
    } };
  });
  await dialog.getByRole('button', {name:'Buy',exact:true}).click();
  await checkout.getByText(/declined the request/).waitFor({ timeout: 25000 }).catch(async error => {
    throw new Error(`Mock handoff: ${await checkout.innerText()}; methods: ${await page.evaluate(() => window.orbitWalletCalls.join(','))}`, { cause: error });
  });
  assert.deepEqual(await page.evaluate(() => window.mockSends), [true]);
  assert.equal(await page.evaluate(() => window.orbitWalletCalls.includes('eth_requestAccounts')), false);
  await checkout.getByRole('button', { name: 'Back to edition', exact: false }).click();
  await page.evaluate(() => { window.orbitWalletCalls = []; });
  await page.keyboard.press('Escape');
  await badge.focus(); await page.keyboard.press('Enter');
  assert.ok(await dialog.isVisible());
  assert.ok(await dialog.locator('option').count() >= count);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await badge.tap();
  assert.ok(await dialog.isVisible());
  await dialog.locator('select').selectOption(key);
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  const selected = await dialog.locator('select').inputValue();
  if (shots) await page.screenshot({ path: `${shots}/creator-sale-mobile.png` });

  // Simulate a background/suspended tab: no actionable cached rows at expiry.
  await page.clock.fastForward(100000);
  assert.ok(await dialog.isVisible());
  assert.equal(await dialog.locator('select').inputValue(), selected);
  assert.ok(await dialog.locator('.creator-sale-buy').isDisabled());
  assert.ok(await dialog.getByRole('link', { name: 'Repository' }).isVisible());
  assert.equal(await coins.count(), 0);
  await page.route('https://api.github.com/repos/TheJollyLaMa/DecentCanopy/commits/main', route => route.abort());
  await dialog.getByRole('button', { name: 'Recheck availability' }).click();
  await dialog.getByText(/could not be verified/).waitFor();
  assert.ok(await dialog.locator('.creator-sale-buy').isDisabled());
  assert.deepEqual(await page.evaluate(() => window.orbitWalletCalls), []);
  console.log(`Passed: ${count} real orbit tokens; ${title}; project links, creator portrait, hover, keyboard, touch, mock checkout and expiry.`);
} finally { await browser.close(); }
