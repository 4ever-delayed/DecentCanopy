import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = new URL('../../', import.meta.url), origin = 'https://canopy.test';
const owner = '0x' + '1'.repeat(40), nft = '0x' + '3'.repeat(40);
const project = 'garden.alice.eth', mint = '0x' + 'a'.repeat(64);
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } }), errors = [];
    page.setDefaultTimeout(7000); page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) throw Error(`Unexpected external request: ${url.origin}`);
      if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<meta name="viewport" content="width=device-width">
        <link rel="stylesheet" href="/styles/canopy-inviter.css"><link rel="stylesheet" href="/styles/creator-start.css"><script src="/ethers.js"></script>` });
      const file = url.pathname === '/ethers.js' ? 'relay/node_modules/ethers/dist/ethers.umd.min.js' : url.pathname.slice(1);
      await route.fulfill({ contentType: file.endsWith('.css') ? 'text/css' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/javascript',
        body: await readFile(new URL(file, root)) });
    });
    await page.goto(origin);
    await page.evaluate(async ({ owner, nft, project, mint }) => {
      const eth = window.ethers;
      const { TREE_ABI } = await import('/scripts/ens-project-tree.mjs');
      const registry = '0x00000000000c2e074ec69a0dfb2997ba6c7d2e1e', resolver = '0xf29100983e058b709f3d539b0c765937b804ac15';
      const iface = new eth.Interface([...TREE_ABI, 'function owner(bytes32) view returns(address)',
        'function aggregate3((address,bool,bytes)[]) view returns((bool,bytes)[])',
        'function resolver(bytes32) view returns(address)',
        'function setSubnodeRecord(bytes32,bytes32,address,address,uint64)',
        'function isApprovedForAll(address,address) view returns(bool)', 'function isApprovedFor(address,bytes32,address) view returns(bool)',
        'function uri(uint256) view returns(string)', 'event TransferSingle(address indexed operator,address indexed from,address indexed to,uint256 id,uint256 value)']);
      const states = new Map([project, 'other.alice.eth'].map(name => [eth.namehash(name), { owner, resolver, address: '0x', records: {} }]));
      const f = window.fixture = { states, txs: [], complete: true, chain: '0x2105', queries: [] };
      const uri = 'ipfs://baf' + 'a'.repeat(55);
      const api = network => ({
        send: async () => network === 8453 ? '0x2105' : '0x1', destroy() {},
        getBlockNumber: async () => 200, getCode: async () => '0x6000', estimateGas: async () => 100000n,
        getFeeData: async () => ({ maxFeePerGas: 150000000n, maxPriorityFeePerGas: 7n }),
        getNetwork: async () => ({ chainId: 1n }),
        getTransaction: async hash => f.txs.find(tx => tx.hash === hash),
        getTransactionReceipt: async hash => hash === mint ? { hash, status: 1, blockNumber: 100,
          logs: [{ address: nft, ...iface.encodeEventLog(iface.getEvent('TransferSingle'), [owner, eth.ZeroAddress, owner, 85n, 100n]) }] } :
          f.complete ? { hash, status: f.badStatus ? null : 1, blockNumber: 180 } : null,
        async call({ data }) {
          const { name, args } = iface.parseTransaction({ data }), state = states.get(args[0]) || {};
          if (name === 'aggregate3') return iface.encodeFunctionResult(name,
            [await Promise.all(args[0].map(async ([, , bytes]) => [true, await this.call({ data: bytes })]))]);
          const values = { owner: state.owner || eth.ZeroAddress, resolver: state.resolver || eth.ZeroAddress,
            addr: state.address || '0x', text: name === 'text' ? state.records?.[args[1]] || '' : '', uri,
            isApprovedForAll: false, isApprovedFor: false };
          return iface.encodeFunctionResult(name, [values[name]]);
        },
        async getSigner() { return {
          getAddress: async () => owner,
          async sendTransaction(tx) {
            if (f.reject) { f.reject = false; throw Object.assign(Error('Wallet rejected'), { code: 'ACTION_REJECTED' }); }
            const hash = '0x' + (f.txs.length + 1).toString(16).padStart(64, '0');
            f.txs.push({ ...tx, hash, from: owner, value: 0n, chainId: 1n });
            const parsed = iface.parseTransaction(tx);
            if (tx.to.toLowerCase() === registry) {
              const [parent, label, childOwner, childResolver] = parsed.args;
              states.set(eth.keccak256(eth.concat([parent, label])), { owner: childOwner.toLowerCase(), resolver: childResolver.toLowerCase(), address: '0x', records: {} });
            } else for (const data of parsed.args[0]) {
              const { name, args } = iface.parseTransaction({ data }), state = states.get(args[0]);
              if (name === 'setText') state.records[args[1]] = args[2];
              else state.address = args[2];
            }
            return { hash, wait: async () => { if (!f.complete) throw Error('Receipt connection unavailable'); return { hash, status: 1 }; } };
          },
        }; },
      });
      window.ethers = { ...eth, JsonRpcProvider: class { constructor(_, network) { return api(network); } },
        BrowserProvider: class { constructor() { return api(1); } } };
      window.decentCanopyWallet = null;
      window.CanopyWalletAccounts = { async selectAccount() {
        window.decentCanopyWallet = { address: owner, chainId: 8453 };
        window.dispatchEvent(new CustomEvent('decentcanopy:wallet-change'));
      } };
      window.ethereum = { request: async ({ method, params }) => {
        if (method === 'eth_chainId') return f.chain;
        if (method === 'wallet_switchEthereumChain') { f.chain = params[0].chainId; return null; }
        throw Error(`Unexpected wallet method ${method}`);
      } };
      const original = window.fetch;
      window.fetch = async (url, options) => {
        if (String(url).endsWith('/ipfs/baf' + 'b'.repeat(55))) return Response.json({
          format: 'decent-project-art', version: 1, project: { ens: project }, release: 'v0.2.0', style: 'Gold logos, green forest.',
          assets: [{ uri: uri + '/logo.png', name: 'Artist', label: 'Logo' }],
        });
        if (String(url).startsWith('https://gateway.pinata.cloud/ipfs/'))
          return original('/data/agency-ens-directory.json');
        if (String(url).startsWith('https://index.example/')) {
          const { variables } = JSON.parse(options.body); f.queries.push(variables.parent);
          const label = eth.id('nested');
          return Response.json({ data: { _meta: { block: { number: 199 }, hasIndexingErrors: false },
            domains: [{ id: eth.keccak256(eth.concat([variables.parent, label])), labelName: null, labelhash: label, parent: { id: variables.parent } }] } });
        }
        return original(url, options);
      };
      const { openProjectEnsTree } = await import('/scripts/ens-project-tree-ui.mjs');
      const entries = [{ key: 'garden', kind: 'project', title: 'Garden', ens: project, fields: { website: 'https://example.org/garden' } },
        { key: 'other', kind: 'project', title: 'Other', ens: 'other.alice.eth', fields: {} }];
      window.openTreeFixture = focusKey => openProjectEnsTree({ wallet: owner, entries, focusKey,
        edition: { collection: nft, tokenId: '85', mintHash: mint, metadataURI: uri }, version: 'v0.2.0' });
      window.openAgencyFixture = async () => {
        const publication = await (await original('/data/ens-publication.json')).json();
        window.DecentENS = { loadPublication: async () => publication };
        for (const p of publication.projects) for (const name of p.names)
          states.set(eth.namehash(name), { owner, resolver, address: '0x', records: {} });
        states.set(eth.namehash('decentagency.eth'), { owner, resolver, address: '0x', records: {} });
        await openProjectEnsTree({ wallet: owner, entries: [], agencyTree: true });
      };
      await window.openTreeFixture('');
    }, { owner, nft, project, mint });
    const dialog = page.getByRole('dialog'), action = kind => dialog.locator(`[data-tree-action="${kind}"]`), field = key => dialog.locator(`[data-tree-field="${key}"]`);
    const click = async kind => { await action(kind).click(); await page.waitForFunction(() => !document.querySelector('dialog[aria-busy=true]')); };
    const geometry = await dialog.evaluate(el => ({ width: el.getBoundingClientRect().width, titleHeight: el.querySelector('h2').getBoundingClientRect().height }));
    assert.ok(geometry.width >= (width > 700 ? 900 : 340), `ENS editor is too narrow at viewport ${width}: ${geometry.width}`);
    assert.ok(geometry.titleHeight <= 56, `ENS heading wraps beyond two lines: ${geometry.titleHeight}`);
    assert.match(await dialog.locator('[data-tree-names]').innerText(), /other.alice.eth/);
    await click('wallet');
    assert.match(await dialog.locator('.tree-owner').innerText(), /can edit records/);
    assert.equal(await page.evaluate(() => fixture.txs.length), 0);
    await click('close'); await page.evaluate(() => window.openTreeFixture('garden'));
    assert.doesNotMatch(await dialog.locator('[data-tree-names]').innerText(), /other.alice.eth/);
    await field('label').waitFor().catch(async error => { throw Error(`Tree editor unavailable: ${await dialog.innerText()}; ${errors.join('; ')}`, { cause: error }); });
    await field('label').fill('requests'); await field('address').fill(nft); await field('display').fill('Requests');
    await click('review');
    assert.match(await dialog.locator('[data-tree-review]').innerText(), /0.000018 ETH/);
    await page.evaluate(project => { fixture.states.get(ethers.namehash(project)).owner = '0x' + '2'.repeat(40); }, project);
    await click('send'); assert.match(await dialog.locator('[data-tree-status]').innerText(), /cannot manage|parent owner/);
    assert.equal(await page.evaluate(() => fixture.txs.length), 0);
    await page.evaluate(({ project, owner }) => { fixture.states.get(ethers.namehash(project)).owner = owner; fixture.reject = true; }, { project, owner });
    await click('review'); await click('send'); assert.match(await dialog.locator('[data-tree-status]').innerText(), /rejected/);
    assert.equal(await action('receipt').count(), 0);
    assert.match(await dialog.locator('[data-tree-pending]').innerText(), /Saved setup plan/);
    await page.evaluate(() => { fixture.complete = false; }); await click('review'); await click('send');
    assert.match(await dialog.locator('[data-tree-pending]').innerText(), /previous wallet request/);
    await click('review'); assert.match(await dialog.locator('[data-tree-status]').innerText(), /previous Ethereum request/);
    assert.equal(await page.evaluate(() => fixture.txs.length), 1);
    await click('close'); await page.evaluate(() => window.openTreeFixture('garden'));
    await page.evaluate(() => { fixture.complete = true; fixture.badStatus = true; }); await click('receipt');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /could not be verified/);
    assert.match(await dialog.locator('[data-tree-pending]').innerText(), /previous wallet request/);
    await page.evaluate(() => { fixture.badStatus = false; }); await click('receipt');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /receipt confirmed/);
    assert.match(await dialog.locator('[data-tree-review]').innerText(), /Save identity records/);
    await click('close'); await page.evaluate(() => window.openTreeFixture('garden'));
    await click('resume'); await click('send');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /No transaction needed/);
    assert.equal(await dialog.locator('[data-tree-pending]').innerText(), '');
    for (let step = 0; step < 3; step++) {
      await field('eth.decentagency.assets').fill('ipfs://baf' + 'b'.repeat(55));
      await click('edition'); await click('send');
    }
    await click('edition');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /No transaction needed/);
    assert.equal(await page.evaluate(() => fixture.txs.length), 5);
    assert.deepEqual(await page.evaluate(project => [project, `supporter.${project}`, `v0-2-0.supporter.${project}`]
      .map(name => fixture.states.get(ethers.namehash(name)).records['eth.decentagency.assets']), project),
      Array(3).fill('ipfs://baf' + 'b'.repeat(55)));
    assert.match(await dialog.locator('[data-tree-names]').innerText(), /v0-2-0.supporter.garden.alice.eth/);
    await click('children');
    await field('indexer').fill('https://index.example/private-test-key'); await click('indexer'); await click('children');
    assert.match(await dialog.locator('[data-tree-names]').innerText(), /Unknown label/);
    assert.deepEqual(await page.evaluate(() => fixture.queries), [await page.evaluate(project => ethers.namehash(project), project)]);
    assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
    assert.deepEqual(errors, []);
    await click('close'); await page.evaluate(() => window.openAgencyFixture());
    const choose = async name => {
      const key = await page.evaluate(name => `${name}:${ethers.namehash(name)}`, name);
      await dialog.locator(`[data-tree-node="${key}"]`).click();
      await page.waitForFunction(() => !document.querySelector('dialog[aria-busy=true]'));
    };
    await choose('decentagency.eth'); await click('directory');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /Finish 37 contract identities/);
    assert.equal(await page.evaluate(() => fixture.txs.length), 5);
    await choose('decentmarket.decentagency.eth'); await click('catalog');
    assert.match(await dialog.locator('[data-tree-plan]').innerText(), /5 names/);
    for (let step = 0; step < 6; step++) await click('send');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /No transaction needed/);
    assert.equal(await page.evaluate(() => fixture.txs.length), 11);
    await page.evaluate(async () => {
      const { catalogRequests } = await import('/scripts/ens-project-tree.mjs');
      const directory = await (await fetch('/data/agency-ens-directory.json')).json();
      for (const p of new Set(directory.contracts.map(row => row.project))) for (const row of catalogRequests(directory, p))
        fixture.states.set(ethers.namehash(row.name), { owner: decentCanopyWallet.address,
          resolver: '0xf29100983e058b709f3d539b0c765937b804ac15', address: row.address, records: row.records });
    });
    await choose('decentagency.eth'); await click('directory');
    assert.match(await dialog.locator('[data-tree-review]').innerText(), /eth.decentagency.directory/);
    await page.evaluate(() => {
      const state = fixture.states.get(ethers.namehash('watch-party-escrow.dmtv.decentagency.eth'));
      fixture.avatar = state.records.avatar; state.records.avatar = '';
    });
    await click('send');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /Finish 1 contract identities/);
    assert.equal(await page.evaluate(() => fixture.txs.length), 11);
    await page.evaluate(() => {
      fixture.states.get(ethers.namehash('watch-party-escrow.dmtv.decentagency.eth')).records.avatar = fixture.avatar;
    });
    await click('directory'); await click('send');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /No transaction needed/);
    assert.equal(await page.evaluate(() => fixture.txs.length), 12);
    assert.equal(await page.evaluate(async () => {
      const { DIRECTORY_KEY, REVIEWED_DIRECTORY } = await import('/scripts/agency-ens-directory.mjs');
      return fixture.states.get(ethers.namehash('decentagency.eth')).records[DIRECTORY_KEY] === REVIEWED_DIRECTORY.uri;
    }), true);
    assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
    assert.deepEqual(errors, []);
    await click('close'); await page.close();
  }
  console.log('PASS: desktop/mobile creator and project trees; grouped Agency identities; guarded directory publication; resumable steps; version children; stale ownership; wallet rejection; receipt recovery; own-indexer discovery. Offline fixtures only.');
} finally { await browser.close(); }
