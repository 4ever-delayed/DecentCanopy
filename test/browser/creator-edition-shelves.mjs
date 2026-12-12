// Run with the same PLAYWRIGHT_MODULE as scripts/verify-creator-sale-orbits.mjs.
// Every request is intercepted. No public RPC, real wallet or checkout.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import model from '../../scripts/supporter-dnft-model.js';
import { canopySupporters } from '../../scripts/canopy-emblems.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = new URL('../../', import.meta.url), base = 'https://canopy.test';
const json = async file => JSON.parse(await readFile(new URL(file, root)));
const data = await json('data/supporter-dnfts.json'), activity = await json('data/repository-activity.json');
const curatedSnapshot = structuredClone(data);
const creator = '0x807061df657a7697c04045da7d16d941861caabc', other = `0x${'1'.repeat(40)}`;
const token = data.tokens.find(t => t.chainId === 8453 && t.tokenId === '79');
const another = { ...token, tokenId: '123', creator: other, name: 'Unrelated holding', image: '', properties: {},
  metadataUri: 'ipfs://different', listings: token.listings, metadataStatus: 'unavailable', creatorGithub: ['shared-login'] };
another.id = model.tokenKey(another);
data.tokens = [data.tokens.find(t => t.chainId === 10), token, another];
Object.assign(data, model.indexTokens(data.tokens));
const emblem = canopySupporters.find(e => e.tokenId === '79');
const official = { tokenId: '79', listingId: '17', market: model.CHAINS[8453].escrow, collection: token.contract,
  source: 'Official collection escrow', href: emblem.url, metadataURI: `ipfs://${emblem.cid}`,
  quantity: '2', priceUnits: '10000000', decimals: 6, symbol: 'USDC', projectKey: 'published' };
const liveOnly = { source: 'Creator project listing', title: 'Just minted', projectKey: 'published',
  collection: token.contract, minter: '0x3E62Ef3E204799fFD658B37b32Ff8A359c0AF4aD',
  market: '0x77a4D39E1926dB9870De6172aB8079c2CfA68946', tokenId: '124', listingId: '3', quantity: '4',
  metadataURI: 'ipfs://new', payToken: model.CHAINS[8453].usdc, decimals: 6, priceUnits: '3000000', symbol: 'USDC' };
const browser = await chromium.launch();
try {
  for (const mode of ['held', 'zero', 'unknown', 'curated-art']) {
    const phone = mode === 'zero', page = await browser.newPage({ viewport: { width: phone ? 320 : 420, height: 800 }, hasTouch: phone, isMobile: phone });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url()), path = url.pathname;
      if (url.origin !== base) return route.abort();
      const js = body => route.fulfill({ contentType: 'text/javascript', body });
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: `<meta name="viewport" content="width=device-width">
        <link rel="stylesheet" href="/styles/supporter-dnfts.css"><link rel="stylesheet" href="/styles/creator-start.css"><main></main>
        <script src="/scripts/supporter-dnft-model.js"></script><script src="/scripts/repository-activity.js"></script>
        <script src="/scripts/creator-records.js"></script><script src="/scripts/supporter-dnfts.js"></script>` });
      if (path === '/data/supporter-dnfts.json') return route.fulfill({ json: mode === 'curated-art' ? curatedSnapshot : data });
      if (path.endsWith('/creator-sale-inventory.mjs') && !url.search) return js(`
        export { picturesFor, listingPictures, onBase } from './creator-sale-inventory.mjs?real';
        export const readOrbit = issuer => window.readOrbit(issuer);`);
      if (path.endsWith('/supporter-ens-lists.mjs')) return js('export const loadHolders = async () => ({holders:[]});');
      if (path.endsWith('/creator-sale-checkout.mjs') && !url.search) return js(`
        export { officialEmblem, projectBuyerSupported, purchasedEditionIds } from './creator-sale-checkout.mjs?real';
        export const openProjectCheckout = (wallet, row) => window.buys.push([wallet, row.tokenId, row.listingId]);`);
      if (path.endsWith('/canopy-emblem-checkout.mjs')) return js(`
        export const openEmblemOffer = (item, trigger, label, direct, qty) => window.buys.push([item.tokenId, direct, qty]);`);
      if (path.endsWith('/creator-history-reader.mjs')) return js(`
        const id = n => ({tx:'0x'+n.toString(16).padStart(64,'0'),block:n<14?900+n:800-n});
        export const releaseHints = async () => ({hints:Array.from({length:13},(_,i)=>id(i+1))});
        export const recentWindow = async (_wallet,_eth,until) => {
          window.windows.push(until); return until == null ? {from:801,hints:[id(13)]} : {from:0,hints:[id(15)]};
        };
        export const indexedHints = async () => { window.archives++; return [id(1),id(14)]; };
        export const verifyPage = async (hints,w) => {
          window.batches.push(hints.length);
          const unavailable = hints.filter(h => h.tx === id(14).tx && !window.wasUnavailable);
          if (unavailable.length) window.wasUnavailable = true;
          return {unavailable,unresolved:0,rows:hints.filter(h=>!unavailable.includes(h)).map(h=>({
            ...h, timestamp:1750000000,index:0,part:0,tokenId:'79',quantity:'1',kind:'transfer',from:'${other}',to:w
          }))};
        };`);
      if (/^\/(?:scripts|styles|assets)\//.test(path)) {
        const body = await readFile(new URL(`.${path}`, root));
        return route.fulfill({ body, contentType: path.endsWith('css') ? 'text/css' : path.endsWith('png') ? 'image/png' : path.endsWith('webp') ? 'image/webp' : 'text/javascript' });
      }
      await route.abort();
    });
    await page.goto(base);
    await page.evaluate(({ activity, creator, other, official, liveOnly, mode }) => {
      window.CanopyRepositoryActivityUI = { getData: () => mode === 'curated-art' ? null : activity };
      window.GTPData = { getProjects: () => [{id:'decent-project:'+creator+':published', creatorRecord:{wallet:creator},creatorProjectKey:'published',creatorCid:'public'}] };
      window.buys = []; window.balanceReads = []; window.batches = []; window.archives = 0; window.windows = [];
      window.decentCanopyWallet = { address: mode === 'held' ? creator : other };
      if (mode === 'held') {
        const key = `decentmarket:supporter-purchase:8453:${liveOnly.market.toLowerCase()}:${creator}:90:receipt:fixture`;
        localStorage.setItem(key, JSON.stringify({ version:2, chainId:8453, buyer:creator, collection:liveOnly.collection,
          listings:liveOnly.market, tokenId:'85', purchase:{hash:'0x'+'5'.repeat(64)} }));
      }
      window.ethers = { formatUnits: (units, decimals) => String(Number(units) / 10 ** decimals) };
      window.readOrbit = async issuer => {
        if (issuer !== creator) throw Error('Unknown issuer');
        return { record: { wallet: creator, projects: [{ key: 'published' }] }, expiresAt: Date.now() + 90_000, rows: mode === 'curated-art' ? [] : [official, liveOnly] };
      };
      window.CanopySupporterModel.readHoldings = async (scope, wallet) => {
        window.CanopySupporterModel.validateSnapshot(scope);
        window.balanceReads.push([wallet, ...scope.tokens.map(t => t.chainId)]);
        await new Promise(resolve => window.finishRead = resolve);
        if (mode === 'unknown') throw Error('Offline');
        return window.balances = { wallet, errors: [], checkedAt: new Date().toISOString(),
          observations: [{ chainId: 8453, contract: official.collection, block: 123 }],
          holdings: mode === 'held' ? scope.tokens.map(token => ({ token, quantity: token.tokenId === '85' ? '3' : '2', block: 123 })) : [] };
      };
      window.CanopySupporterDNFTs.mount(document.querySelector('main'), { kind: 'creator', github: { login: 'shared-login' },
        creatorRecord: { wallet: creator, projects: [] } });
    }, { activity, creator, other, official, liveOnly, mode });
    const history = page.locator('[data-creator-history]'), more = history.getByRole('button',{name:'Load more receipts'});
    await more.waitFor(); // receipt browsing does not wait for balances
    assert.equal(await history.locator('ol li').count(),12);
    assert.equal(await page.locator('[data-supporter-owned] + [data-creator-history]').count(),1);
    await page.evaluate(() => window.finishRead());
    const issued = page.getByRole('region', { name: 'Issued editions' }), owned = page.locator('[data-supporter-owned]');
    await page.waitForFunction(() => !document.querySelector('[data-supporter-owned] [role=status]')?.textContent.includes('Checking'));
    if (mode === 'curated-art') {
      const seen = new Set();
      for (let i = 0; i < canopySupporters.length; i++) {
        const flip = issued.getByRole('button', { name: /Flip artwork/ });
        await flip.scrollIntoViewIfNeeded();
        const images = await flip.locator('img').evaluateAll(async imgs => Promise.all(imgs.map(async img => {
          await img.decode(); return [new URL(img.src).pathname, img.naturalWidth, img.naturalHeight];
        })));
        assert.equal(images.length, 2);
        for (const [path, w, h] of images) { assert.match(path, /^\/assets\//); assert.ok(w > 0 && h > 0); }
        assert.notEqual(images[0][0], images[1][0]);
        assert.doesNotMatch(await flip.textContent(), /unavailable/);
        seen.add(images[1][0]);
        await issued.getByRole('button', { name: 'Next issued edition' }).click();
      }
      assert.equal(seen.size, 13);
      assert.ok(seen.has('/assets/creator-canopy/editions/82-back.webp'));
      assert.deepEqual(errors, []);
      await page.close(); continue;
    }
    assert.deepEqual(await page.evaluate(() => window.balanceReads), [mode === 'held' ? [creator, 8453, 8453, 8453] : [creator, 8453, 8453]]);
    assert.equal(await issued.locator('.shelf-actions').evaluate(el => getComputedStyle(el).opacity), '1');
    assert.doesNotMatch(await page.locator('main').innerText(), /refresh holdings|scheduled about|Optimism/i);
    assert.match(await issued.innerText(), /1 \/ 2/); // wallet + live sidecar; not the GitHub match
    if (mode === 'held') {
      assert.equal(await owned.locator('article').count(), 3);
      assert.match(await owned.locator('article').last().innerText(), /Base #85 · × 3/);
      assert.equal(await history.getByRole('button').count(),1);
      assert.doesNotMatch(await history.textContent(),/No longer owned|Partial history|candidate receipts|public archive|earlier blocks/i);
      const filter = history.getByRole('combobox',{name:'Filter verified activity'});
      assert.ok(await filter.evaluate(el => getComputedStyle(el).colorScheme === 'dark' && parseFloat(getComputedStyle(el).borderRadius) > 8));
      await filter.selectOption('Bought'); await more.click(); assert.equal(await history.locator('li').count(),0);
      await filter.selectOption(''); assert.equal(await history.locator('li').count(),13);
      assert.equal(await page.evaluate(() => window.archives),0);
      await more.click(); await history.getByText(/receipts or sale details are unavailable/i).waitFor();
      assert.equal(await history.locator('li').count(),13);
      await more.click(); await more.click();
      await more.waitFor({state:'hidden'});
      const links = await history.getByRole('link',{name:'Receipt ↗'}).evaluateAll(as=>as.map(a=>a.href));
      assert.equal(links.length,15); assert.equal(new Set(links).size,15);
      assert.ok(links.every(u=>u.startsWith('https://basescan.org/tx/')));
      assert.deepEqual(await page.evaluate(() => [window.batches,window.archives,window.windows]),[[12,1,1,1,1],1,[undefined,800]]);
      const held = owned.locator('article').first(), hidden = await held.locator('.shelf-actions').evaluate(el => getComputedStyle(el).opacity);
      assert.equal(hidden, '0');
      await held.focus();
      assert.equal(await held.locator('.shelf-actions').evaluate(el => getComputedStyle(el).opacity), '1');
      assert.match(await held.getByRole('link', { name: 'Project' }).getAttribute('href'), /entity=decent-project%3A[^&]+%3Apublished/);
      assert.ok(await owned.locator('article').last().getByRole('button', { name: /Buy/ }).isDisabled());
      assert.ok(await held.getByRole('button',{name:'List for sale',exact:true}).isVisible());
      const flip = issued.getByRole('button', { name: /Flip artwork/ });
      await flip.hover();
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.shelf-art-faces')).transform.startsWith('matrix3d(-1,'));
      assert.deepEqual(await flip.locator('img').evaluateAll(imgs => imgs.map(img => img.getAttribute('src').split('/').pop())), ['front.png', 'back.png']);
      await issued.getByRole('button', { name: 'Next issued edition' }).click();
      assert.match(await issued.innerText(), /Just minted/);
      await issued.locator('.shelf-stage').focus();
      await page.keyboard.press('ArrowLeft'); assert.match(await issued.innerText(), /1 \/ 2/);
      assert.deepEqual(await page.evaluate(() => window.buys), []);
      await held.getByRole('spinbutton').fill('2');
      await held.getByRole('button', { name: /Buy 2/ }).focus();
      await page.keyboard.press('Enter');
      assert.deepEqual(await page.evaluate(() => window.buys), [['79', true, '2']]);
      await issued.getByRole('button', { name: 'Next issued edition' }).click();
      await issued.locator('article').hover();
      await issued.getByRole('button', { name: /Buy one/ }).click();
      assert.deepEqual(await page.evaluate(() => window.buys.at(-1)), [creator, '124', '3']);
      // Even if the browser throttles expiry timers, a stale button cannot dispatch.
      await page.evaluate(() => { const now = Date.now(); Date.now = () => now + 91_000; });
      await held.locator('.creator-sale-buy').evaluate(b => b.click());
      assert.equal(await page.evaluate(() => window.buys.length), 2);
      assert.match(await held.innerText(), /expired/);
    } else if (mode === 'zero') {
      assert.match(await owned.innerText(), /No holdings in the checked Base inventory/);
      await issued.getByRole('button', { name: /Flip artwork/ }).tap();
      assert.equal(await issued.getByRole('button', { name: /Flip artwork/ }).getAttribute('aria-pressed'), 'true');
      assert.equal(await issued.locator('.shelf-actions').evaluate(el => getComputedStyle(el).opacity), '1');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.deepEqual(await page.evaluate(() => window.buys), []);
    } else {
      assert.match(await owned.innerText(), /Base holdings unknown/);
      assert.doesNotMatch(await owned.innerText(), /No holdings/);
      assert.equal(await history.locator('li').count(),12);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('PASS: owned and issued shelves, verified-activity filter, single receipt pager through older sources, retry without duplicates, independent of balances.');
} finally { await browser.close(); }
