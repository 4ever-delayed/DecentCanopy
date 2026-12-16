// "⚸ ✨ Fund Us ✨ ⚸": public contributions to Canopy's named router funds.
// Dialog flow adapted from TheJollyLaMa/DecentBusking js/fund-contribution.mjs at commit b8d7304 (Apache-2.0; see scripts/vendor/busking/NOTICE).
import { sameWallet, walletProvider } from './canopy-wallet.mjs';
import { infoTip } from './vendor/busking/pinner-tip.mjs';
import { CANOPY_FUNDS, canopyFund, contributeToFund, contributionUnits, FUND_ASSET_ORDER, formatFundUnits, journalKey,
  pendingContribution, readCanopyFunds, resolvePendingContribution, REWARD_ASSETS, SETTLEMENT_ROUTER } from './canopy-funds.mjs';

export const PRESETS = Object.freeze({
  eth: Object.freeze(['0.00003', '0.0005', '0.001', '0.005', '0.01']),
  usdc: Object.freeze(['1', '5', '13', '21', '108']),
  ommm: Object.freeze(['108', '1111', '10000']),
});
const BASESCAN = 'https://basescan.org';

// Bar widths are relative within one asset only: ETH, USDC and Ommm are never compared or summed.
export function balanceBars(funds) {
  const max = Object.fromEntries(FUND_ASSET_ORDER.map(asset => [asset, funds.reduce((top, fund) => {
    const value = fund.balances?.[asset];
    return value && BigInt(value) > top ? BigInt(value) : top;
  }, 0n)]));
  return funds.map(fund => ({ slug: fund.slug, bars: FUND_ASSET_ORDER.map(asset => {
    const value = fund.balances?.[asset];
    const known = typeof value === 'string' && /^\d+$/.test(value);
    const pct = known && max[asset] > 0n ? Number(BigInt(value) * 1000n / max[asset]) / 10 : 0;
    return { asset, units: known ? value : null, pct, empty: !known || BigInt(value) === 0n };
  }) }));
}

export function mountFundUs({ dialog, doc = document }) {
  const root = dialog.querySelector('[data-fund-us-body]');
  const win = doc.defaultView;
  let funds = null, slug = 'dcanopy-pinners', assetId = 'eth', amount = PRESETS.eth[2], busy = false, message = '', failed = false,
    receipt = null, loading = null, missing = false;
  const el = (tag, text, className = '') => {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const connected = () => {
    const w = win.decentCanopyWallet;
    return w?.address && w.chainId === 8453 ? w.address : '';
  };
  async function wallet() {
    const current = win.decentCanopyWallet, raw = walletProvider(win);
    if (!current?.address || current.chainId !== 8453 || !raw || !win.ethers) throw new Error('Connect your wallet on Base using the header');
    const provider = new win.ethers.BrowserProvider(raw);
    const signer = await provider.getSigner();
    const accounts = await raw.request({ method: 'eth_accounts' });
    if (raw !== walletProvider(win) || !sameWallet(win.decentCanopyWallet, current) || accounts[0]?.toLowerCase() !== current.address.toLowerCase() ||
        (await signer.getAddress()).toLowerCase() !== current.address.toLowerCase()) throw new Error('Wallet changed; refresh before continuing');
    return signer;
  }
  const say = (text, error = false) => {
    message = text; failed = error;
    const line = root.querySelector('[data-fund-status]');
    if (line) { line.textContent = text; line.classList.toggle('is-error', error); }
  };

  function fundCards() {
    const list = el('div', undefined, 'cp-fund-cards');
    list.setAttribute('role', 'radiogroup');
    list.setAttribute('aria-label', 'Choose a fund');
    const bars = funds ? balanceBars(funds) : [];
    for (const fund of CANOPY_FUNDS) {
      const live = funds?.find(item => item.slug === fund.slug);
      const card = el('button', undefined, `cp-fund-card${slug === fund.slug ? ' is-selected' : ''}`);
      card.type = 'button';
      card.setAttribute('role', 'radio');
      card.setAttribute('aria-checked', String(slug === fund.slug));
      card.disabled = busy;
      const head = el('span', undefined, 'cp-fund-head');
      head.append(el('span', fund.icon, 'cp-fund-icon'), el('strong', fund.label));
      if (live && (!live.exists || !live.active)) head.append(el('small', live.error ? 'unreadable' : 'inactive', 'cp-fund-flag'));
      card.append(head);
      const rows = el('span', undefined, 'cp-fund-bars');
      const entry = bars.find(item => item.slug === fund.slug);
      for (const asset of FUND_ASSET_ORDER) {
        const bar = entry?.bars.find(item => item.asset === asset);
        const row = el('span', undefined, `cp-fund-bar${!bar || bar.empty ? ' is-empty' : ''}`);
        const track = el('span', undefined, 'cp-fund-track');
        const fill = el('span', undefined, 'cp-fund-fill');
        fill.style.setProperty('--pct', `${bar?.pct || 0}%`);
        fill.dataset.asset = asset;
        track.append(fill);
        row.append(el('span', REWARD_ASSETS[asset].icon, 'cp-fund-asset'), track,
          el('span', !funds ? '…' : bar?.units == null ? '—' : formatFundUnits(bar.units, asset), 'cp-fund-amount'));
        rows.append(row);
      }
      card.append(rows, el('small', fund.note, 'cp-fund-note'));
      card.setAttribute('aria-label', `${fund.label} fund. ${fund.note}`);
      card.addEventListener('click', () => { slug = fund.slug; render(); root.querySelector('.cp-fund-card.is-selected')?.focus(); });
      list.append(card);
    }
    list.addEventListener('keydown', event => {
      if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(event.key)) return;
      event.preventDefault();
      const at = CANOPY_FUNDS.findIndex(fund => fund.slug === slug);
      slug = CANOPY_FUNDS[(at + (['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1) + CANOPY_FUNDS.length) % CANOPY_FUNDS.length].slug;
      render();
      root.querySelector('.cp-fund-card.is-selected')?.focus();
    });
    return list;
  }

  function form() {
    const node = el('form', undefined, 'cp-fund-form');
    node.noValidate = true;
    const assets = el('div', undefined, 'cp-segment');
    assets.setAttribute('role', 'group');
    assets.setAttribute('aria-label', 'Asset');
    for (const id of FUND_ASSET_ORDER) {
      const asset = REWARD_ASSETS[id];
      const pick = el('button', `${asset.icon} ${asset.symbol}`);
      pick.type = 'button';
      pick.disabled = busy;
      pick.setAttribute('aria-pressed', String(assetId === id));
      pick.addEventListener('click', () => { assetId = id; amount = PRESETS[id][Math.min(2, PRESETS[id].length - 1)]; render(); });
      assets.append(pick);
    }
    const presets = el('div', undefined, 'cp-presets');
    presets.setAttribute('aria-label', `Quick ${REWARD_ASSETS[assetId].symbol} amounts`);
    for (const value of PRESETS[assetId]) {
      const chip = el('button', value, `cp-pill${value === amount ? ' is-selected' : ''}`);
      chip.type = 'button';
      chip.disabled = busy;
      chip.addEventListener('click', () => { amount = value; render(); });
      presets.append(chip);
    }
    const label = el('label', undefined, 'cp-amount');
    const input = Object.assign(el('input'), { type: 'text', inputMode: 'decimal', autocomplete: 'off', value: amount, required: true, disabled: busy });
    input.addEventListener('input', () => { amount = input.value.trim(); preview.textContent = summary(); });
    label.append(el('span', REWARD_ASSETS[assetId].icon, 'cp-amount-icon'), input, el('span', REWARD_ASSETS[assetId].symbol));
    const preview = el('p', '', 'cp-fund-preview');
    preview.setAttribute('aria-live', 'polite');
    const summary = () => {
      try { return `→ ${formatFundUnits(contributionUnits(amount, assetId).toString(), assetId, { maxFraction: 18 })} into ${canopyFund(slug).icon} ${canopyFund(slug).label}`; }
      catch (error) { return error.message; }
    };
    preview.textContent = summary();
    const submit = el('button', busy ? '⏳ Working…' : connected() ? '✨ Contribute' : '🦊 Connect wallet first', 'toolbar-btn is-primary');
    submit.type = 'submit';
    submit.disabled = busy || !connected();
    node.append(assets, presets, label, preview, submit);
    node.addEventListener('submit', event => { event.preventDefault(); contribute(); });
    return node;
  }

  function pendingRow() {
    const address = connected();
    const operation = address ? pendingContribution(win.localStorage, address) : null;
    if (!operation) return null;
    const row = el('div', undefined, 'cp-card cp-pending');
    row.append(el('strong', `⏳ Unresolved ${formatFundUnits(operation.amountUnits, operation.assetId, { maxFraction: 18 })} → ${canopyFund(operation.slug).label}`));
    if (operation.txHash) {
      row.append(Object.assign(el('a', 'Basescan ↗', 'cp-link'), { href: `${BASESCAN}/tx/${operation.txHash}`, target: '_blank', rel: 'noopener noreferrer' }));
    }
    const check = el('button', '🔎 Check', 'cp-pill');
    check.type = 'button';
    check.disabled = busy;
    check.addEventListener('click', () => run(async () => {
      const result = await resolvePendingContribution({ ethers: win.ethers, signer: await wallet(), storage: win.localStorage });
      if (result.stage === 'pending') return 'Still pending on Base. Do not send again yet.';
      if (result.stage === 'confirmed') { receipt = result.txHash; await refresh(); return '✓ Confirmed. The fund received it.'; }
      if (result.stage === 'reverted') return 'That transaction reverted; nothing was added. You can try again.';
      if (result.stage === 'replaced') return 'Your wallet sped up or cancelled that transaction. Check your Basescan activity before sending again.';
      if (result.stage === 'missing') { missing = true; return 'Base no longer sees that transaction. If your wallet shows it dropped or failed, clear it.'; }
      return 'Nothing unresolved.';
    }));
    row.append(check);
    if (!operation.txHash || missing) {
      const clear = el('button', '✕ Clear', 'cp-pill');
      clear.type = 'button';
      clear.disabled = busy;
      clear.addEventListener('click', () => {
        if (!win.confirm('Clear only after checking your wallet activity shows no contribution was sent. Clear it?')) return;
        win.localStorage.removeItem(journalKey(address));
        missing = false;
        render();
      });
      row.append(clear);
    }
    return row;
  }

  async function run(action) {
    if (busy) return;
    busy = true; receipt = null; render();
    let text, error = false;
    try { text = await action(); }
    catch (reason) {
      error = true;
      text = reason.code === 4001 || reason.code === 'ACTION_REJECTED' ? 'Cancelled in your wallet. Nothing was sent.'
        : `${reason.shortMessage || reason.message}`;
    } finally { busy = false; render(); say(text, error); }
  }

  function contribute() {
    return run(async () => {
      const units = contributionUnits(amount, assetId);
      const fund = canopyFund(slug), asset = REWARD_ASSETS[assetId];
      if (!win.confirm(`Send ${formatFundUnits(units.toString(), assetId, { maxFraction: 18 })} on Base to the ${fund.label} fund (${fund.slug})?\n` +
        `${asset.id === 'eth' ? '' : 'Your wallet approves this exact amount first. '}Contributions are not refundable and do not guarantee a particular payout.`)) {
        return 'Cancelled. Nothing was sent.';
      }
      const result = await contributeToFund({ ethers: win.ethers, signer: await wallet(), slug, assetId, amountUnits: units,
        storage: win.localStorage, onStep: say, onBroadcast: ({ stage, txHash }) => say(`${stage === 'approval' ? 'Approval' : 'Contribution'} sent · waiting for Base… ${txHash.slice(0, 10)}…`) });
      receipt = result.txHash;
      await refresh();
      win.dispatchEvent(new CustomEvent('decentcanopy:funds-changed', { detail: { slug, assetId } }));
      return `✓ Thank you! ${fund.icon} ${fund.label} received it.`;
    });
  }

  function render() {
    root.replaceChildren();
    const head = el('div', undefined, 'cp-section-head');
    head.append(el('p', 'Grow the funds that reward pinners, referrals and promotions.', 'cp-lede'),
      infoTip(doc, ['1 · Pick a fund · 2 · Pick Ξ ETH, 💵 USDC or 🕉 Ommm · 3 · Confirm on Base.',
        'Deposits go into that named fund on the shared settlement router. Campaigns pay from it; a deposit does not guarantee any particular payout.',
        'Each asset keeps its own balance: nothing is exchanged. USDC and Ommm use one exact approval, never unlimited.',
        'Funds are owner-managed and recoverable, not withdrawable escrow.'], 'How Fund Us works'));
    root.append(head, fundCards());
    const pending = pendingRow();
    if (pending) root.append(pending);
    root.append(form());
    const line = el('p', message, `cp-status${failed ? ' is-error' : ''}`);
    line.dataset.fundStatus = '';
    line.setAttribute('role', 'status');
    line.setAttribute('aria-live', 'polite');
    root.append(line);
    if (receipt) root.append(Object.assign(el('a', '🧾 View your contribution on Basescan ↗', 'cp-link'),
      { href: `${BASESCAN}/tx/${receipt}`, target: '_blank', rel: 'noopener noreferrer' }));
    const links = el('p', undefined, 'cp-fund-links');
    const pinners = el('button', '📡 Pinner Canopy', 'cp-pill');
    pinners.type = 'button';
    pinners.dataset.canopyPinnersOpen = '';
    links.append(pinners, Object.assign(el('a', '⛓️ Router events ↗', 'cp-pill'),
      { href: `${BASESCAN}/address/${SETTLEMENT_ROUTER}#events`, target: '_blank', rel: 'noopener noreferrer' }));
    root.append(links);
  }

  async function refresh() {
    if (loading) return loading;
    loading = readCanopyFunds({ ethers: win.ethers }).then(value => { funds = value; })
      .catch(error => { say(`Fund balances unavailable: ${error.message}`, true); })
      .finally(() => { loading = null; if (!busy) render(); });
    return loading;
  }

  win.addEventListener('decentcanopy:wallet-change', () => { if (dialog.open && !busy) render(); });
  return {
    open(nextSlug, nextAsset) {
      if (nextSlug && CANOPY_FUNDS.some(fund => fund.slug === nextSlug) && !busy) slug = nextSlug;
      if (!busy && nextAsset !== assetId && FUND_ASSET_ORDER.includes(nextAsset)) {
        assetId = nextAsset;
        amount = PRESETS[assetId][2];
      }
      if (!busy) { message = ''; failed = false; receipt = null; }
      render();
      if (!dialog.open) dialog.showModal();
      if (win.ethers) refresh();
      else say('Wallet library is still loading; try again shortly.', true);
    },
  };
}

if (typeof document !== 'undefined') {
  const dialog = document.getElementById('canopy-fund-us-dialog');
  if (dialog) {
    const view = mountFundUs({ dialog });
    document.addEventListener('click', event => {
      const opener = event.target.closest('[data-fund-us-open]');
      if (!opener) return;
      event.preventDefault();
      opener.closest('dialog:not(#canopy-fund-us-dialog)')?.close();
      view.open(opener.dataset.fundSlug);
    });
    window.addEventListener('decentcanopy:fund-us-open', event => view.open(event.detail?.slug, event.detail?.assetId));
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  }
}
