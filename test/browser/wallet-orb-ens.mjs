// The header wallet orb shows the connected wallet's primary ENS name without a "Wallet connected" line, keeps it across chain changes and ignores stale lookups.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = new URL('../../', import.meta.url), origin = 'https://canopy.test';
const site = await readFile(new URL('index.html', root), 'utf8');
const start = site.indexOf('<button id="wallet-connect-button"'), orb = site.slice(start, site.indexOf('</div>', start));
const [named, slow, plain] = ['a', '5', 'b'].map(c => `0x${c.repeat(40)}`);
const browser = await chromium.launch();
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(account => {
    const handlers = {};
    window.wallet = { accounts: [account], chain: '0x2105', emit: (event, value) => handlers[event](value) };
    window.ethereum = { on: (event, fn) => { handlers[event] = fn; },
      request: async ({ method }) => method === 'eth_chainId' ? window.wallet.chain : window.wallet.accounts };
  }, named);
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `${orb}<script src="/ethers.js"></script><script>
      const names = { '${named}': ['steward.eth', 0], '${slow}': ['slow.eth', 400] };
      window.ethers = { ...window.ethers, JsonRpcProvider: class { constructor() { return { destroy() {}, lookupAddress: async wallet => {
        const [name = null, wait = 0] = names[wallet] || []; await new Promise(done => setTimeout(done, wait)); return name; } }; } } };
      </script><script src="/scripts/decent-head.js?v=test"></script>` });
    const file = url.pathname === '/ethers.js' ? 'relay/node_modules/ethers/dist/ethers.umd.min.js' : url.pathname.slice(1);
    await route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: await readFile(new URL(file, root)) });
  });
  const label = page.locator('#wallet-address-label'), prompt = page.locator('#wallet-button-label');
  const shows = text => page.waitForFunction(text => document.getElementById('wallet-address-label').textContent === text, text);
  const switchTo = async (account, text) => {
    await page.evaluate(account => { window.wallet.accounts = [account]; window.wallet.emit('accountsChanged', [account]); }, account);
    await shows(text);
  };
  await page.goto(origin);
  await shows('steward.eth · Base');
  assert.equal(await prompt.isHidden(), true, 'a connected orb shows only its name line');
  assert.equal(await label.getAttribute('title'), named);
  assert.match(await page.locator('#wallet-connect-button').getAttribute('aria-label'), /steward\.eth, 0xa{40}$/);
  // Switching to Ethereum for ENS steps keeps the name on screen in the same frame.
  assert.equal(await page.evaluate(() => {
    window.wallet.chain = '0x1'; window.wallet.emit('chainChanged', '0x1');
    return document.getElementById('wallet-address-label').textContent;
  }), 'steward.eth · Chain 1');
  await switchTo(slow, '0x5555…5555 · Chain 1');
  await switchTo(plain, '0xbbbb…bbbb · Chain 1');
  await page.waitForTimeout(600);
  assert.equal(await label.textContent(), '0xbbbb…bbbb · Chain 1', 'a late name for the previous wallet must not label this one');
  await switchTo(slow, 'slow.eth · Chain 1');
  await page.evaluate(() => { window.wallet.accounts = []; window.wallet.emit('accountsChanged', []); });
  await shows('Not connected');
  assert.equal(await prompt.isVisible(), true, 'the Connect wallet prompt returns after disconnecting');
  assert.equal(await prompt.textContent(), 'Connect wallet');
  assert.deepEqual(errors, []);
  console.log('Passed: wallet orb shows only the primary ENS name line, keeps it across chain changes, ignores stale lookups, keeps unnamed wallets short and brings back Connect wallet.');
} finally {
  await browser.close();
}
