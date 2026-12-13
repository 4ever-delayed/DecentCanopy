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
        'function uri(uint256) view returns(string)', 'event TransferSingle(address indexed operator,address indexed from,address indexed to,uint256 id,uint256 value)',
        'event NewOwner(bytes32 indexed node,bytes32 indexed label,address owner)',
        'event AddressChanged(bytes32 indexed node,uint256 coinType,bytes newAddress)',
        'event TextChanged(bytes32 indexed node,string indexed indexedKey,string key,string value)']);
      const states = new Map([project, 'other.alice.eth'].map(name => [eth.namehash(name), { owner, resolver, address: '0x', records: {} }]));
      const f = window.fixture = { states, txs: [], complete: true, chain: '0x2105', queries: [],
        batchRequests: [], batches: new Map(), walletMethods: [], capability: 'unsupported', estimate: 100000n };
      const blockHash = '0x' + 'b'.repeat(64);
      const log = (address, name, args) => ({ address, ...iface.encodeEventLog(iface.getEvent(name), args) });
      function applyCall(tx) {
        const parsed = iface.parseTransaction(tx), logs = [];
        if (tx.to.toLowerCase() === registry) {
          const [parent, label, childOwner, childResolver] = parsed.args;
          states.set(eth.keccak256(eth.concat([parent, label])), { owner: childOwner.toLowerCase(), resolver: childResolver.toLowerCase(), address: '0x', records: {} });
          logs.push(log(registry, 'NewOwner', [parent, label, childOwner]));
        } else for (const data of parsed.args[0]) {
          const { name, args } = iface.parseTransaction({ data }), state = states.get(args[0]);
          if (name === 'setText') {
            state.records[args[1]] = args[2]; logs.push(log(tx.to, 'TextChanged', [args[0], args[1], args[1], args[2]]));
          } else {
            state.address = args[2]; logs.push(log(tx.to, 'AddressChanged', [...args]));
          }
        }
        return logs;
      }
      const uri = 'ipfs://baf' + 'a'.repeat(55);
      const api = network => ({
        send: async () => network === 8453 ? '0x2105' : '0x1', destroy() {},
        getBlockNumber: async () => 200, getCode: async () => '0x6000', estimateGas: async () => f.estimate,
        getFeeData: async () => ({ maxFeePerGas: 150000000n, maxPriorityFeePerGas: 7n }),
        getNetwork: async () => ({ chainId: 1n }),
        getTransaction: async hash => f.txs.find(tx => tx.hash === hash),
        getTransactionReceipt: async hash => hash === mint ? { hash, status: 1, blockNumber: 100,
          logs: [{ address: nft, ...iface.encodeEventLog(iface.getEvent('TransferSingle'), [owner, eth.ZeroAddress, owner, 85n, 100n]) }] } :
          f.complete ? { hash, status: f.badStatus ? null : 1, blockNumber: 180, blockHash, logs: f.txs.find(tx => tx.hash === hash)?.logs || [] } : null,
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
            f.txs.push({ ...tx, hash, from: owner, value: 0n, chainId: 1n, logs: applyCall(tx) });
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
        f.walletMethods.push(method);
        if (method === 'eth_chainId') return f.chain;
        if (method === 'wallet_switchEthereumChain') { f.chain = params[0].chainId; return null; }
        if (method === 'wallet_getCapabilities') return { '0x1': { atomic: { status: f.capability } } };
        if (method === 'wallet_sendCalls') {
          const request = params[0]; f.batchRequests.push(request);
          const journal = JSON.parse(localStorage.getItem(`canopy:ens-tree:batch-pending:${owner}`));
          if (journal?.id !== request.id || !journal.projects.every(project =>
            JSON.parse(localStorage.getItem(`canopy:ens-tree:pending:${owner}:${project}`))?.batchId === request.id))
            throw Error('Batch was not durably journaled before submission');
          if (request.version !== '2.0.0' || request.chainId !== '0x1' || request.from !== owner ||
            request.atomicRequired !== true || request.calls.some(call => call.value !== '0x0')) throw Error('Unsafe wallet batch request');
          if (f.batchReject) { f.batchReject = false; throw Object.assign(Error('Wallet rejected batch'), { code: 4001 }); }
          if (f.batchTooLarge) { f.batchTooLarge = false; throw Object.assign(Error('Bundle too large'), { code: 5740 }); }
          const hash = '0x' + (1000 + f.batchRequests.length).toString(16).padStart(64, '0'), logs = request.calls.flatMap(applyCall);
          f.txs.push({ hash, from: '0x' + '9'.repeat(40), to: '0x' + '8'.repeat(40), data: '0x1234', value: 0n, chainId: 1n, logs });
          f.batches.set(request.id, { id: request.id, version: '2.0.0', chainId: '0x1', atomic: true, status: 200,
            receipts: [{ transactionHash: hash, blockHash, blockNumber: '0xb4', gasUsed: '0x186a0', status: '0x1', logs }] });
          if (f.batchResponseLost) { f.batchResponseLost = false; throw Error('Wallet response connection lost'); }
          return { id: request.id };
        }
        if (method === 'wallet_getCallsStatus') {
          const result = f.batches.get(params[0]);
          if (!result) throw Object.assign(Error('Unknown bundle ID'), { code: 5730 });
          return { ...result, atomic: !f.nonAtomic, receipts: result.receipts.map(row => ({
            ...row, logs: f.incompleteLogs ? row.logs.slice(1) : row.logs,
          })) };
        }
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
      window.openAgencyProjectFixture = name => openProjectEnsTree({ wallet: owner, agencyTree: true, focusKey: 'agency-project',
        entries: [{ key: 'agency-project', kind: 'project', title: 'Agency project', ens: name, fields: {} }] });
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
    const settle = () => page.waitForFunction(() => !document.querySelector('dialog[aria-busy=true]'));
    const all = dialog.locator('[data-tree-check-all]'), include = name => dialog.getByRole('checkbox', { name: `Include ${name}`, exact: true });
    const selectedNames = await page.evaluate(async () => {
      const directory = await (await fetch('/data/agency-ens-directory.json')).json();
      const market = directory.contracts.filter(row => row.project === 'decentmarket.decentagency.eth');
      const names = [market[0].name, market[1].name, 'watch-party-escrow.dmtv.decentagency.eth'];
      for (const name of names.slice(0, 2)) fixture.states.delete(ethers.namehash(name));
      fixture.states.get(ethers.namehash(names[2])).records.display = 'Before selected update';
      fixture.unticked = market[2].name;
      fixture.states.get(ethers.namehash(fixture.unticked)).records.display = 'Leave this unticked identity alone';
      return names;
    });
    await all.check(); await settle();
    assert.match(await dialog.locator('[data-tree-count]').innerText(), /^37 selected/);
    await include(selectedNames[0]).uncheck(); await settle();
    assert.equal(await dialog.getByRole('checkbox', { name: 'Select prepared changes for decentmarket.decentagency.eth', exact: true })
      .evaluate(el => el.indeterminate), true);
    assert.equal(await dialog.getByRole('checkbox', { name: 'Select prepared changes for decentagency.eth', exact: true }).isDisabled(), true);
    await all.check(); await settle(); await all.uncheck(); await settle();
    for (const name of selectedNames) { await include(name).check(); await settle(); }
    await page.evaluate(() => { fixture.capability = 'ready'; });
    await click('batch-review');
    assert.match(await dialog.locator('[data-tree-review]').innerText(), /Wallet setup required/);
    assert.equal(await action('batch-send').count(), 0);
    await page.evaluate(() => { fixture.capability = 'unsupported'; });
    await click('batch-review');
    assert.match(await dialog.locator('[data-tree-review]').innerText(), /does not currently offer atomic batching/);
    assert.equal(await page.evaluate(() => fixture.batchRequests.length), 0);
    await page.evaluate(() => { fixture.capability = 'supported'; }); await click('batch-review');
    await page.evaluate(() => { fixture.capability = 'ready'; }); await click('batch-send');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /support changed/);
    assert.equal(await page.evaluate(() => fixture.batchRequests.length), 0);
    await page.evaluate(() => { fixture.capability = 'supported'; }); await click('batch-review');
    await page.evaluate(() => { fixture.states.get(ethers.namehash('decentmarket.decentagency.eth')).owner = '0x' + '2'.repeat(40); });
    await click('batch-send');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /parent owner/);
    assert.equal(await page.evaluate(() => fixture.batchRequests.length), 0);
    await page.evaluate(owner => { fixture.states.get(ethers.namehash('decentmarket.decentagency.eth')).owner = owner; }, owner);
    await click('batch-review');
    await page.evaluate(owner => {
      void navigator.locks.request(`canopy:ens-tree:pending:${owner}:decentmarket.decentagency.eth`, async () => {
        fixture.lockHeld = true; await new Promise(resolve => { fixture.releaseLock = resolve; });
      });
    }, owner);
    await page.waitForFunction(() => fixture.lockHeld); await click('batch-send');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /overlapping ENS request/);
    await page.evaluate(() => fixture.releaseLock());
    await page.evaluate(() => { fixture.batchReject = true; }); await click('batch-review'); await click('batch-send');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /Wallet rejected batch/);
    assert.equal(await action('batch-status').count(), 0);
    assert.equal(await page.evaluate(() => fixture.txs.length), 12);
    await page.evaluate(() => { fixture.batchTooLarge = true; }); await click('batch-review'); await click('batch-send');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /Split the selection/);
    assert.equal(await page.evaluate(() => fixture.batchRequests.length), 2, 'No automatic split/retry');
    assert.equal(await action('batch-status').count(), 0);
    await click('close'); await page.evaluate(() => openAgencyProjectFixture('decentmarket.decentagency.eth'));
    assert.doesNotMatch(await dialog.locator('[data-tree-names]').innerText(), /dmtv\.decentagency/);
    await all.check(); await settle();
    assert.match(await dialog.locator('[data-tree-count]').innerText(), /^5 selected/);
    await all.uncheck(); await settle();
    await click('close'); await page.evaluate(() => openAgencyFixture());
    assert.match(await dialog.locator('[data-tree-count]').innerText(), /^3 selected/, 'Restore creator selection, not the project selection');
    await page.evaluate(() => { fixture.batchResponseLost = true; }); await click('batch-review'); await click('batch-send');
    assert.match(await dialog.locator('[data-tree-pending]').innerText(), /previous batch first/);
    assert.equal(await page.evaluate(() => fixture.batchRequests.length), 3);
    assert.equal(await page.evaluate(() => fixture.txs.length), 13, 'All creation and record calls used one wallet request');
    await click('batch-review');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /previous Ethereum request/);
    await click('close'); await page.evaluate(() => openAgencyFixture());
    await page.evaluate(() => { fixture.nonAtomic = true; }); await click('batch-status');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /complete atomic outcome/);
    assert.equal(await action('batch-status').count(), 1);
    await page.evaluate(() => { fixture.nonAtomic = false; fixture.incompleteLogs = true; }); await click('batch-status');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /every reviewed ENS change/);
    await page.evaluate(() => { fixture.incompleteLogs = false; }); await click('batch-status');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /All selected ENS changes now match/);
    assert.equal(await action('batch-status').count(), 0);
    assert.equal(await page.evaluate(() => fixture.batchRequests.length), 3, 'Recovery never resends');
    assert.equal(await page.evaluate(() => fixture.states.get(ethers.namehash(fixture.unticked)).records.display), 'Leave this unticked identity alone');
    assert.equal(await page.evaluate(() => fixture.walletMethods.some(method => /upgrade|7702|sendTransaction/.test(method))), false);
    await page.evaluate(name => {
      fixture.states.get(ethers.namehash(name)).records.display = 'Before direct update';
      fixture.capability = 'unsupported'; fixture.estimate = 16777217n;
    }, selectedNames[0]);
    await include(selectedNames[0]).check(); await settle(); await click('batch-review');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /16,777,216 gas limit/);
    assert.equal(await page.evaluate(() => fixture.txs.length), 13);
    await page.evaluate(() => { fixture.estimate = 16000000n; }); await click('batch-review');
    assert.match(await dialog.locator('[data-tree-review]').innerText(), /One ordinary transaction is enough/);
    await click('batch-send');
    assert.match(await dialog.locator('[data-tree-status]').innerText(), /All selected ENS changes now match/);
    assert.equal(await page.evaluate(() => fixture.txs.at(-1).gasLimit), 16777216n);
    assert.equal(await page.evaluate(() => fixture.batchRequests.length), 3);
    assert.equal(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
    assert.deepEqual(errors, []);
    await click('close'); await page.close();
  }
  console.log('PASS: desktop/mobile scoped checkbox batches; parent-first creation; exact ENS event recovery after response loss; capability and overlap guards; rejection and explicit split; direct-transaction gas cap; existing single-step, directory, mint/art and indexer flows. Offline fixtures only.');
} finally { await browser.close(); }
