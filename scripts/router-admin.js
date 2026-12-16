(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.DecentCanopyRouterAdmin = api;
    api.init(root);
  }
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';

  const ROUTER_ABI = [
    'function hasRole(bytes32 role, address account) view returns (bool)',
    'function funds(bytes32 fundId) view returns (string metadataUri, bool active, bool exists)',
    'function fundBalances(bytes32 fundId, address asset) view returns (uint256)',
    'function approvedAssets(address asset) view returns (bool)',
    'function paused() view returns (bool)',
    'function createFund(bytes32 fundId, string metadataUri)',
    'function fundNative(bytes32 fundId) payable',
    'function fundToken(bytes32 fundId, address asset, uint256 amount)',
  ];
  const TOKEN_ABI = [
    'function balanceOf(address wallet) view returns (uint256)',
    'function allowance(address owner, address spender) view returns (uint256)',
    'function decimals() view returns (uint8)',
    'function approve(address spender, uint256 amount) returns (bool)',
  ];

  function allocationId(slug, ethers) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
      throw new Error('Use a lowercase allocation slug with letters, numbers and single hyphens (maximum 80 characters).');
    }
    return ethers.id(slug);
  }

  function metadataUri(value) {
    const text = String(value).trim();
    let url;
    try { url = new URL(text); } catch (_) { throw new Error('Provide a valid HTTPS or IPFS metadata URI.'); }
    if (text.length > 2048 || !['https:', 'ipfs:'].includes(url.protocol) || !url.hostname || url.username || url.password) {
      throw new Error('Metadata must be a public HTTPS or IPFS URI without embedded credentials.');
    }
    return text;
  }

  function depositAmount(value, ethers, decimals = 6, symbol = 'USDC') {
    if (!Number.isInteger(decimals) || decimals < 1 || decimals > 18 ||
        !new RegExp(`^\\d+(?:\\.\\d{1,${decimals}})?$`).test(value)) {
      throw new Error(`Use a positive ${symbol} amount with at most ${decimals} decimal places.`);
    }
    let amount;
    try { amount = ethers.parseUnits(value, decimals); }
    catch { throw new Error(`The ${symbol} amount is outside the valid range.`); }
    if (amount <= 0n || amount > ethers.MaxUint256) throw new Error(`The ${symbol} amount is outside the valid range.`);
    return amount;
  }

  async function inspect(router, id, asset) {
    const fund = await router.funds(id);
    const exists = Boolean(fund.exists ?? fund[2]);
    const [balance, approved, paused] = await Promise.all([
      exists ? router.fundBalances(id, asset) : 0n,
      router.approvedAssets(asset),
      router.paused(),
    ]);
    return { exists, active: Boolean(fund.active ?? fund[1]), metadata: String(fund.metadataUri ?? fund[0]), balance, approved, paused };
  }

  async function confirmed(transaction, label, context) {
    context.onTransaction(transaction.hash, label, false);
    const receipt = await transaction.wait();
    if (!receipt || receipt.status !== 1) throw new Error(`${label} did not confirm successfully. Inspect its transaction before retrying.`);
    context.onTransaction(receipt.hash || transaction.hash, label, true);
    return receipt;
  }

  async function createAllocation(context, slug, uri) {
    const { ethers, router } = context;
    const id = allocationId(slug, ethers);
    const metadata = metadataUri(uri);
    await context.assertOwner();
    if (!(await router.hasRole(ethers.ZeroHash, context.owner))) {
      throw new Error('The admin wallet lacks DEFAULT_ADMIN_ROLE on this router.');
    }
    if ((await inspect(router, id, context.asset)).exists) throw new Error('This allocation already exists. No transaction was sent.');
    await router.createFund.staticCall(id, metadata);
    await context.assertOwner();
    return confirmed(await router.createFund(id, metadata), 'Create allocation', context);
  }

  async function deposit(context, slug, value) {
    const { ethers, router } = context;
    const asset = context.assetConfig || { address: context.asset, decimals: 6, symbol: 'USDC' };
    const id = allocationId(slug, ethers);
    const amount = depositAmount(value, ethers, asset.decimals, asset.symbol);
    async function check() {
      await context.assertOwner();
      const fund = await inspect(router, id, asset.address);
      if (!fund.exists || !fund.active) throw new Error('The allocation must exist and be active before depositing.');
      if (!fund.approved) throw new Error(`${asset.symbol} is not approved on the router.`);
      if (fund.paused) throw new Error('The router is paused. Deposits are unavailable.');
      if (asset.native) {
        if (await context.provider.getBalance(context.owner) < amount) throw new Error('The admin wallet has insufficient ETH.');
      } else {
        const { token } = context;
        if (!token || Number(await token.decimals()) !== asset.decimals) {
          throw new Error(`The configured ${asset.symbol} token has unexpected decimals.`);
        }
        if (await token.balanceOf(context.owner) < amount) throw new Error(`The admin wallet has insufficient ${asset.symbol}.`);
      }
    }
    await check();
    if (asset.native) {
      await router.fundNative.staticCall(id, { value: amount });
      await context.assertOwner();
      return confirmed(await router.fundNative(id, { value: amount }), `${asset.symbol} deposit`, context);
    }
    const { token } = context;
    if (await token.allowance(context.owner, context.routerAddress) < amount) {
      if (!(await token.approve.staticCall(context.routerAddress, amount))) throw new Error('The token refused approval.');
      await context.assertOwner();
      await confirmed(await token.approve(context.routerAddress, amount), `${asset.symbol} approval`, context);
    }
    await check();
    await router.fundToken.staticCall(id, asset.address, amount);
    await context.assertOwner();
    return confirmed(await router.fundToken(id, asset.address, amount), `${asset.symbol} deposit`, context);
  }

  function init(window) {
    const document = window.document;
    const byId = id => document.getElementById(id);
    let config;
    let owner;
    let selectedSlug = null;
    let selectedFund = null;
    let busy = false;
    let payrollBusy = false;
    let campaignBusy = false;
    let generation = 0;
    const transactionLinks = new Map();
    function status(text, error = false) {
      const el = byId('admin-router-status');
      el.textContent = text;
      el.dataset.kind = error ? 'error' : '';
    }
    function enabled() {
      const wallet = window.decentCanopyWallet;
      return Boolean(owner && wallet?.address?.toLowerCase() === owner.toLowerCase() && wallet.chainId === 8453);
    }
    function updateControls() {
      const locked = busy || payrollBusy || campaignBusy || !enabled();
      byId('admin-create-button').disabled = locked || !selectedFund || selectedFund.exists;
      byId('admin-deposit-button').disabled = locked || !selectedFund?.exists || !selectedFund.active || !selectedFund.approved || selectedFund.paused;
      byId('admin-fund-form').querySelector('button').disabled = busy || payrollBusy || campaignBusy;
      byId('admin-fund-slug').disabled = busy;
      byId('admin-fund-metadata').disabled = busy;
      byId('admin-deposit-amount').disabled = busy;
      byId('admin-deposit-asset').disabled = busy;
    }
    async function load() {
      const read = async path => {
        const response = await window.fetch(`${path}?t=${Date.now()}`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`Could not load ${path} (${response.status}).`);
        return response.json();
      };
      const [settings, accounts] = await Promise.all([read('payroll-assets.json'), read('contributor-accounts.json')]);
      const registered = accounts.contributors?.find(row => row.role === 'owner')?.walletAddress;
      if (!window.ethers?.isAddress(registered) || settings.chainId !== 8453 ||
        !window.ethers.isAddress(settings.routerAddress) ||
        settings.assets?.USDC?.address?.toLowerCase() !== '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913' ||
        settings.assets.USDC.decimals !== 6 ||
        settings.campaignAssets?.USDC?.address?.toLowerCase() !== settings.assets.USDC.address.toLowerCase() ||
        settings.campaignAssets.USDC.decimals !== 6 ||
        settings.campaignAssets?.ETH?.address !== '0x0000000000000000000000000000000000000000' ||
        settings.campaignAssets.ETH.decimals !== 18 || settings.campaignAssets.ETH.native !== true ||
        settings.campaignAssets?.Ommm?.address?.toLowerCase() !== '0xd3244ac3552e983bdf2b9dd5c0fe51410447b778' ||
        settings.campaignAssets.Ommm.decimals !== 18 || settings.campaignAssets.Ommm.native) {
        throw new Error('Admin registry or Base campaign reward asset configuration is invalid.');
      }
      config = settings;
      owner = registered;
      if (!byId('admin-fund-slug').value) byId('admin-fund-slug').value = config.fundSlug;
    }
    function reader() {
      return new window.ethers.Contract(config.routerAddress, ROUTER_ABI,
        new window.ethers.JsonRpcProvider(config.rpcUrl, 8453, { batchMaxCount: 1 }));
    }
    async function lookup() {
      const current = ++generation;
      selectedSlug = null;
      selectedFund = null;
      updateControls();
      await load();
      const slug = byId('admin-fund-slug').value.trim();
      const id = allocationId(slug, window.ethers);
      const asset = config.campaignAssets[byId('admin-deposit-asset').value];
      if (!asset) throw new Error('Choose a supported campaign reward asset.');
      const fund = await inspect(reader(), id, asset.address);
      if (current !== generation) return;
      selectedSlug = slug;
      selectedFund = fund;
      byId('admin-fund-info').textContent =
        `${slug} · ${fund.exists ? fund.active ? 'active' : 'inactive' : 'not created'} · ${window.ethers.formatUnits(fund.balance, asset.decimals)} ${asset.symbol}\n` +
        `ID: ${id}\nMetadata: ${fund.metadata || 'none'}\n${asset.symbol} ${fund.approved ? 'approved' : 'not approved'} · Router ${fund.paused ? 'paused' : 'unpaused'}`;
      status(enabled() ? 'Allocation inspected. Review the slug and amount before confirming a transaction.' : 'Connect the registered admin wallet on Base to transact.');
      updateControls();
    }
    async function context() {
      const walletProvider = () => window.CanopyWalletAccounts ? window.CanopyWalletAccounts.provider : window.ethereum;
      const raw = walletProvider();
      if (!enabled() || !raw) throw new Error('Connect the registered admin wallet on Base.');
      const ethers = window.ethers;
      const provider = new ethers.BrowserProvider(raw);
      const signer = await provider.getSigner();
      const expectedOwner = owner;
      const assertOwner = async () => {
        const [accounts, chain] = await Promise.all([
          raw.request({ method: 'eth_accounts' }),
          raw.request({ method: 'eth_chainId' }),
        ]);
        if (raw !== walletProvider() || Number.parseInt(chain, 16) !== 8453 || accounts[0]?.toLowerCase() !== expectedOwner.toLowerCase() ||
          (await signer.getAddress()).toLowerCase() !== expectedOwner.toLowerCase()) {
          throw new Error('The wallet or network changed. Reconnect the registered admin on Base.');
        }
      };
      await assertOwner();
      const assetConfig = config.campaignAssets[byId('admin-deposit-asset').value];
      if (!assetConfig) throw new Error('Choose a supported campaign reward asset.');
      return {
        ethers, owner: expectedOwner, asset: assetConfig.address, assetConfig, routerAddress: config.routerAddress, assertOwner,
        provider,
        router: new ethers.Contract(config.routerAddress, ROUTER_ABI, signer),
        token: assetConfig.native ? null : new ethers.Contract(assetConfig.address, TOKEN_ABI, signer),
        onTransaction(hash, label, complete) {
          let link = transactionLinks.get(hash);
          if (!link) {
            link = document.createElement('a');
            link.href = `https://basescan.org/tx/${encodeURIComponent(hash)}`;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            byId('admin-router-transactions').append(link);
            transactionLinks.set(hash, link);
          }
          link.textContent = `${label} · ${complete ? 'confirmed' : 'submitted; verify on BaseScan'} · ${hash}`;
        },
      };
    }
    async function run(action) {
      if (busy || payrollBusy || campaignBusy) { status('Wait for the current funding, payroll or campaign operation to finish.', true); return; }
      busy = true;
      updateControls();
      window.dispatchEvent(new window.CustomEvent('decentcanopy:router-busy', { detail: true }));
      try { await action(); }
      catch (error) { status(error.shortMessage || error.message || 'Router operation failed.', true); }
      finally {
        busy = false;
        updateControls();
        window.dispatchEvent(new window.CustomEvent('decentcanopy:router-busy', { detail: false }));
      }
    }
    function initDom() {
      if (!byId('admin-fund-form')) return;
      byId('admin-fund-form').addEventListener('submit', event => {
        event.preventDefault();
        run(lookup);
      });
      byId('admin-fund-slug').addEventListener('input', () => {
        generation++;
        selectedSlug = null;
        selectedFund = null;
        byId('admin-fund-info').textContent = 'Slug changed; inspect this allocation again.';
        updateControls();
      });
      byId('admin-deposit-asset').addEventListener('change', () => {
        generation++;
        selectedFund = null;
        byId('admin-fund-info').textContent = 'Reward asset changed; inspect this allocation again.';
        updateControls();
      });
      for (const [form, action] of [['admin-create-form', 'create'], ['admin-deposit-form', 'deposit']]) {
        byId(form).addEventListener('submit', event => {
          event.preventDefault();
          run(async () => {
            if (!selectedSlug || selectedSlug !== byId('admin-fund-slug').value.trim()) throw new Error('Inspect the selected allocation first.');
            const slug = selectedSlug;
            const value = action === 'create' ? metadataUri(byId('admin-fund-metadata').value) : byId('admin-deposit-amount').value.trim();
            const asset = config.campaignAssets[byId('admin-deposit-asset').value];
            if (action === 'deposit') depositAmount(value, window.ethers, asset.decimals, asset.symbol);
            const ctx = await context();
            const question = action === 'create'
              ? `Create ${slug} on the shared Base router?\nMetadata: ${value}\nThis does not activate rewards or change payroll routing.`
              : `Deposit ${value} ${asset.symbol} from your wallet into ${slug} on Base?\n${asset.native ? 'This uses native ETH and needs no token approval.' : 'A separate exact-amount token approval may be needed.'} This is not a payout.`;
            if (!window.confirm(question)) { status('Cancelled. No transaction submitted.'); return; }
            status('Confirm the transaction(s) in your wallet. Waiting for Base confirmation…');
            if (action === 'create') await createAllocation(ctx, slug, value);
            else await deposit(ctx, slug, value);
            status(`${action === 'create' ? 'Allocation created' : `${asset.symbol} deposited`} and confirmed on Base. Payroll routing is unchanged.`);
            selectedFund = null;
            updateControls();
            window.dispatchEvent(new window.CustomEvent('decentcanopy:router-updated'));
          });
        });
      }
      window.addEventListener('decentcanopy:admin-open', () => run(async () => {
        await load();
        status('Inspect a named allocation. Current payroll and pinner routing: ' + config.fundSlug + '.');
      }));
      window.addEventListener('decentcanopy:wallet-change', () => {
        generation++;
        selectedFund = null;
        selectedSlug = null;
        updateControls();
      });
      window.addEventListener('decentcanopy:payroll-busy', event => { payrollBusy = event.detail; updateControls(); });
      window.addEventListener('decentcanopy:campaign-busy', event => { campaignBusy = event.detail; updateControls(); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDom);
    else initDom();
  }
  return { ROUTER_ABI, TOKEN_ABI, allocationId, metadataUri, depositAmount, inspect, createAllocation, deposit, init };
});
