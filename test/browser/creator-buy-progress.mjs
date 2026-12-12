// Isolated browser checkout: real Canopy dialog, purchase journal and receipt checks.
// Browser requests never reach an RPC, extension, explorer or public website.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ethers } from '../../relay/node_modules/ethers/lib.esm/index.js';
import { CREATOR_USDC, SELLER_LISTINGS_ABI } from '../../scripts/vendor/market/supporter-listings.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = new URL('../../', import.meta.url), origin = 'https://canopy.test';
const creator = `0x${'22'.repeat(20)}`, buyer = `0x${'11'.repeat(20)}`;
const row = { source: 'Creator project listing', title: 'Fern', projectKey: 'fern', tokenId: '85', listingId: '0',
  market: '0x77a4D39E1926dB9870De6172aB8079c2CfA68946', collection: '0xe63EC9f8228720bAAC2fD528C0A6d06B3Dc5439B',
  minter: '0x3E62Ef3E204799fFD658B37b32Ff8A359c0AF4aD', payToken: CREATOR_USDC,
  quantity: '800', priceUnits: '10000000', decimals: 6, symbol: 'USDC' };
const amount = BigInt(row.priceUnits), iface = new ethers.Interface(SELLER_LISTINGS_ABI);
const erc = new ethers.Interface(['event Approval(address indexed owner,address indexed spender,uint256 value)']);
const sale = { seller: creator, creator, collection: row.collection, tokenId: 85n, payToken: row.payToken, unitPrice: amount, quantity: 800n, active: true };
const functions = { collection: row.collection, creatorSource: row.minter, allowedCollection: true, useProductCreator: true,
  feesConfigured: true, paused: false, creatorSaleFeeBps: 1000n, resaleFeeBps: 500n, feeRecipient: creator, sellerListingIds: [0n],
  productProject: ethers.id(`decent-project:${creator}:fern`), productCreator: creator, hasRole: true, isCreatorProjectApproved: true,
  allowedPayToken: true, custodied: 800n };
const browser = await chromium.launch();
try {
  for (const mode of ['buy', 'sellout', 'reject', 'recover']) {
    const resale = mode === 'sellout', seller = resale ? `0x${'33'.repeat(20)}` : creator;
    const units = resale ? 11080000n : amount;
    const exactRow = { ...row, ...(resale && { priceUnits: String(units), seller, proceeds: '9972000', royalty:'554000', fee:'554000' }) };
    const logs = [erc.encodeEventLog('Approval', [buyer, row.market, units]), iface.encodeEventLog('Purchased', [0, buyer, seller, 1, row.payToken, units])];
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: mode === 'buy' ? 'no-preference' : 'reduce' });
    const errors = []; page.on('pageerror', err => errors.push(err.message));
    await page.route('**/*', async route => {
      const { origin: host, pathname } = new URL(route.request().url());
      if (host !== origin) throw new Error('Unexpected non-fixture request');
      if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<meta name="viewport" content="width=device-width">
        <link rel="stylesheet" href="/styles/spiral.css"><dialog class="sale-gallery"><main></main></dialog><script src="/ethers.js"></script>` });
      if (pathname === '/scripts/published-creator.mjs') return route.fulfill({ contentType: 'text/javascript',
        body: "export const loadPublishedCreator = async () => ({record:{projects:[{key:'fern'}]}});" });
      const file = pathname === '/ethers.js' ? 'relay/node_modules/ethers/dist/ethers.umd.min.js' : pathname.slice(1);
      return route.fulfill({ contentType: file.endsWith('css') ? 'text/css' : 'text/javascript', body: await readFile(new URL(file, root)) });
    });
    await page.goto(origin);
    await page.evaluate(async ({ buyer, creator, row, logs, functions, sale, mode }) => {
      const eth = window.ethers;
      const txs = window.sends = [], sign = () => new Promise(resolve => { window.answer = resolve; });
      let allowance = mode === 'sellout' || mode === 'reject' ? BigInt(row.priceUnits) : 0n;
      const price = BigInt(row.priceUnits);
      const provider = {
        getNetwork: async () => ({ chainId: 8453n }), getSigner: async () => ({
          getAddress: async () => buyer,
          sendTransaction: async spec => {
            if (!await sign()) throw Object.assign(new Error('User declined'), { code: 4001 });
            const approval = spec.to === row.payToken;
            const tx = { ...spec, hash: eth.id(`fixture:${txs.length}`), from: buyer,
              wait: async () => {
                if (approval) allowance = price;
                if (mode === 'recover' && !approval) throw new Error('Receipt wait interrupted');
              } };
            txs.push(tx); return tx;
          },
        }),
        getTransactionCount: async () => txs.length, call: async () => '0x', estimateGas: async () => 100n,
        getTransaction: async hash => txs.find(tx => tx.hash === hash), getBlockNumber: async () => 102,
        getBlock: async () => ({ hash: 'canonical' }), getTransactionReceipt: async hash => {
          const tx = txs.find(tx => tx.hash === hash);
          return { status: 1, blockNumber: 101, blockHash: 'canonical', logs: [{ address: tx.to, ...logs[tx.to === row.payToken ? 0 : 1] }] };
        }, destroy() {},
      };
      window.ethers = { ...eth, BrowserProvider: class { constructor() { return provider; } },
        Contract: class { constructor() {
          for (const [k,v] of Object.entries(functions)) this[k] = async () => v;
          const fee = BigInt(row.fee || 0), royalty = BigInt(row.royalty || 0), proceeds = price-fee-royalty;
          this.quote = async () => Object.assign([price,proceeds,creator,royalty,fee], { total: price, sellerProceeds: proceeds, royaltyAmount: royalty, platformFee: fee });
          this.allowance = async () => allowance;
          this.getListing = async (_id, at) => at?.blockTag === 101
            ? { ...sale, quantity: mode === 'sellout' ? 0n : 799n, active: mode !== 'sellout' }
            : { ...sale, quantity: mode === 'sellout' ? 1n : sale.quantity };
          this.balanceOf = async (address, id, at) => address === buyer && String(id) === '85' && at?.blockTag === 101 ? 3n : 100_000_000n;
          this.balanceOfBatch = async () => [txs.some(tx => tx.to === row.market) ? 3n : 2n];
        } } };
      window.ethereum = { isMetaMask: true, request: async ({ method }) => method === 'eth_accounts' ? [buyer] : '0x2105' };
      window.decentCanopyWallet = { address: buyer, chainId: 8453 };
      window.addEventListener('decentcanopy:listings-changed', e => { window.refreshBlock = e.detail.blockNumber; });
      const { saleCard } = await import('/scripts/creator-sale-card.mjs');
      document.querySelector('main').append(saleCard(creator, row, () => true, () => {}).card);
      document.querySelector('dialog').showModal();
    }, { buyer, creator, row:exactRow, logs, functions, sale:{ ...sale, seller, unitPrice:units }, mode });
    const progress = page.locator('.project-buy-progress[open]'), gallery = page.locator('.sale-gallery[open]');
    await gallery.getByTitle('In your wallet: 2').waitFor();
    if (resale) await gallery.getByText('Per copy: seller 9.972 · creator royalty 0.554 · Agency 0.554 USDC. Base gas extra.').waitFor();
    await gallery.getByRole('button', { name: 'Buy', exact: true }).click();
    if (mode === 'buy' || mode === 'recover') {
      await progress.getByText('Approve the exact amount in MetaMask.').waitFor({ timeout: 5000 }).catch(async error => {
        throw new Error(`Missing approval prompt: ${await progress.innerText()}; page errors: ${errors.join('; ')}`, { cause: error });
      });
      assert.equal(await progress.locator('button:visible').count(), 0);
      await page.keyboard.press('Escape');
      assert.equal(await progress.evaluate(el => el.matches(':modal') && el.scrollWidth <= el.clientWidth + 1), true);
      await page.evaluate(() => window.answer(true));
    }
    await progress.getByText('Confirm your purchase in MetaMask.').waitFor();
    await page.evaluate(ok => window.answer(ok), mode !== 'reject');
    if (mode === 'reject') {
      await progress.getByText(/Request declined in MetaMask/).waitFor();
      await progress.getByRole('button', { name: 'Back to editions' }).click();
      assert.equal(await gallery.locator('.buy-receipt').count(), 0);
    } else {
      if (mode === 'recover') {
        await progress.getByText(/Receipt wait interrupted/).waitFor();
        await progress.getByRole('button', { name: 'Verify receipt only' }).click();
      }
      const receipt = gallery.locator('.buy-receipt');
      await receipt.waitFor();
      assert.equal(await progress.count(), 0);
      assert.match(await receipt.innerText(), new RegExp(`Bought 1 × edition #85.*${mode === 'sellout' ? 0 : 799} available · In your wallet: 3`));
      const toast = gallery.locator('.buy-receipt-toast');
      await gallery.getByTitle('In your wallet: 3').waitFor();
      assert.equal(await gallery.locator('.edition-rain').count(), mode === 'buy' ? 1 : 0);
      assert.match(await toast.innerText(), resale ? /11\.08 USDC · Base block 101/ : /10 USDC · Base block 101/);
      assert.match(await toast.locator('a').getAttribute('href'), /^https:\/\/basescan.org\/tx\/0x[\da-f]{64}$/);
      assert.equal(await page.evaluate(() => window.refreshBlock), 101);
      if (mode === 'buy') {
        await toast.waitFor({ state: 'detached', timeout: 12000 });
        assert.ok(await receipt.isVisible());
      }
    }
    assert.equal(await page.evaluate(() => window.sends.length), mode === 'reject' ? 0 : mode === 'sellout' ? 1 : 2);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('Passed: one Buy, exact approval then purchase, modal lock, existing allowance, sellout, wallet balance, rejection, receipt-only recovery and transient BaseScan receipt.');
} finally { await browser.close(); }
