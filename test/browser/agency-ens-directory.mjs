import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = new URL('../../', import.meta.url), origin = 'https://canopy.test';
const directory = JSON.parse(await readFile(new URL('data/agency-ens-directory.json', root)));
const entry = directory.contracts.find(row => row.name.startsWith('watch-party-'));
const browser = await chromium.launch();
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    const errors = [], external = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.href === 'https://gateway.pinata.cloud/ipfs/b' + 'a'.repeat(30))
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(directory) });
      if (url.origin !== origin) { external.push(url.href); return route.abort(); }
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `
        <meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/styles/spiral.css">
        <header class="contract-passport"><small data-contract-caption></small></header>
        <details id="agency-contract-names"><select></select><output></output><button></button><a></a></details>
        <script src="/ethers.js"></script>` });
      const file = url.pathname === '/ethers.js' ? 'relay/node_modules/ethers/dist/ethers.umd.min.js' : url.pathname.slice(1);
      await route.fulfill({ contentType: file.endsWith('css') ? 'text/css' : file.endsWith('json') ? 'application/json' : 'text/javascript',
        body: await readFile(new URL(file, root)) });
    });
    await page.goto(origin);
    await page.evaluate(async ({ entry }) => {
      const eth = window.ethers;
      const iface = new eth.Interface(['function owner(bytes32) view returns(address)', 'function resolver(bytes32) view returns(address)',
        'function addr(bytes32,uint256) view returns(bytes)', 'function text(bytes32,string) view returns(string)']);
      const provider = { send: async () => '0x1', call: async ({ data }) => {
        const { name } = iface.parseTransaction({ data });
        const values = { owner: '0x' + '1'.repeat(40), resolver: '0xf29100983e058b709f3d539b0c765937b804ac15',
          addr: entry.address, text: 'ipfs://b' + 'a'.repeat(30) };
        return iface.encodeFunctionResult(name, [values[name]]);
      } };
      window.ethers = { ...eth, JsonRpcProvider: class { constructor() { return provider; } } };
      window.DecentENS = { artworkProfile: async () => ({ avatar: '', header: '', notices: [] }) };
      const label = document.createElement('agency-contract-label');
      label.setAttribute('address', entry.address); label.textContent = 'Watch-party escrow';
      document.querySelector('.contract-passport').prepend(label);
      await import('/scripts/agency-contract-names.mjs');
    }, { entry });
    const panel = page.locator('.contract-directory');
    await panel.waitFor({ timeout: 5000 }).catch(async error => {
      throw Error(`Directory did not mount: ${await page.locator('.contract-passport').evaluate(el => el.outerHTML)}; errors: ${errors.join('; ')}`, { cause: error });
    });
    assert.equal(await panel.getByRole('link', { name: 'Repository', exact: true }).getAttribute('href'), 'https://github.com/thejollylama/decentmarket');
    await panel.getByRole('link', { name: 'DMTv', exact: true }).waitFor();
    await panel.getByRole('link', { name: 'DecentBusking', exact: true }).waitFor();
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    assert.match(await panel.innerText(), /connections are references, not authority or payment proof/);
    await page.evaluate(async ({ entry }) => {
      const { renderContractDirectory } = await import('/scripts/agency-ens-directory.mjs');
      renderContractDirectory(document.querySelector('.contract-directory'), { state: 'unpublished' }, entry.name, entry.address);
    }, { entry });
    await panel.getByText('Agency identity directory not published on ENS yet.').waitFor();
    assert.equal(await panel.getByRole('link').count(), 0);
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    await page.close();
  }
  console.log('Passed: contract directory role/source links, both project connections, explicit unpublished state, desktop/mobile fit and no external requests.');
} finally { await browser.close(); }
