// Adapted from DecentBusking js/worker-gas.mjs; see vendor/busking/NOTICE.
import { walletProvider } from './canopy-wallet.mjs';
export const DJUKE = '0xf51D2F7892cF9D49e14DF4afDf227a59ee170A51';
const TARGET = 3_000_000_000_000_000n, CAP = 100_000_000_000_000_000n;
export async function workerState(provider, eth) {
  if ((await provider.getNetwork()).chainId !== 8453n) throw Error('Switch to Base to check worker gas.');
  const worker = await new eth.Contract(DJUKE,['function gasWorker() view returns(address)'],provider).gasWorker();
  if (!eth.isAddress(worker) || worker === eth.ZeroAddress) throw Error('DJuke has no verified gas worker.');
  return { worker, balance:await provider.getBalance(worker) };
}
export async function topUp({ provider, eth, owner, shown, value, status }) {
  if (typeof value !== 'bigint' || value <= 0n || value > CAP) throw Error('Choose more than zero and at most 0.1 ETH.');
  const { worker } = await workerState(provider,eth);
  if (worker.toLowerCase() !== shown.toLowerCase()) throw Error('Worker changed. Refresh and review the new recipient.');
  const signer = await provider.getSigner();
  if (!owner() || (await signer.getAddress()).toLowerCase() !== owner()?.toLowerCase()) throw Error('Reconnect the Canopy admin wallet on Base.');
  status('Confirm the Base ETH top-up in your wallet.');
  const tx = await signer.sendTransaction({ chainId:8453n, to:worker, value });
  status('Submitted. Waiting for Base; do not send again.', tx.hash);
  let receipt;
  try { receipt = await tx.wait(); }
  catch (error) {
    if (error.code !== 'TRANSACTION_REPLACED' || error.cancelled || error.replacement?.to?.toLowerCase() !== worker.toLowerCase() ||
        error.replacement.value !== value || error.replacement.data !== '0x') throw error;
    receipt = error.receipt;
  }
  if (receipt?.status !== 1) throw Error(`Top-up not confirmed. Check ${tx.hash} before retrying.`);
  return receipt.hash;
}

export function mountWorkerGas(root, view, owner) {
  if (!root) return () => {};
  const meter = root.querySelector('meter'), reading = root.querySelector('output'), input = root.querySelector('input'),
    form = root.querySelector('form'), button = form.querySelector('button'), link = root.querySelector('[data-worker]'),
    message = root.querySelector('[role=status]');
  let state, generation = 0, busy = false;
  function status(text, hash) {
    message.textContent = text;
    if (hash) {
      const a = root.ownerDocument.createElement('a'); a.href = `https://basescan.org/tx/${hash}`;
      a.textContent = ' BaseScan receipt ↗'; a.target = '_blank'; a.rel = 'noopener noreferrer'; message.append(a);
    }
  }
  async function refresh() {
    const revision = ++generation;
    root.hidden = !owner(); state = null; link.hidden = true; button.disabled = true; meter.hidden = true;
    if (root.hidden || !root.closest('dialog')?.open) return;
    reading.textContent = 'Checking Base…';
    const eth = view.ethers;
    let provider;
    try {
      provider = new eth.BrowserProvider(walletProvider(view),'any',{cacheTimeout:-1});
      const result = await workerState(provider,eth);
      if (revision !== generation || !owner()) return;
      state = result; meter.hidden = false; meter.value = Number(state.balance > TARGET ? TARGET : state.balance) / Number(TARGET);
      reading.textContent = `${eth.formatEther(state.balance)} ETH${state.balance < 2_000_000_000_000_000n ? ' · low' : ''}`;
      link.href = `https://basescan.org/address/${state.worker}`; link.hidden = false; link.title = state.worker;
      if (!input.value) {
        const step = 1_000_000_000_000n;
        input.value = eth.formatEther(state.balance < TARGET ? (TARGET-state.balance+step-1n)/step*step : TARGET);
      }
      button.disabled = busy;
    } catch (error) { if (revision === generation) reading.textContent = `Gas balance unavailable: ${error.shortMessage || error.message}`; }
    finally { provider?.destroy(); }
  }
  root.querySelector('[data-gas-refresh]').onclick = () => void refresh();
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy || !owner() || !state) return;
    busy = button.disabled = true;
    let provider, hash;
    try {
      const eth = view.ethers;
      provider = new eth.BrowserProvider(walletProvider(view),'any',{cacheTimeout:-1});
      const confirmed = await topUp({provider,eth,owner,shown:state.worker,value:eth.parseEther(input.value),
        status:(text,submitted) => { hash ||= submitted; status(text,hash); }});
      status('Top-up confirmed.',confirmed); input.value = '';
    } catch (error) {
      status(hash ? `Check the submitted transaction before retrying. ${error.shortMessage || error.message}` :
        error.code === 4001 || error.code === 'ACTION_REJECTED' ? 'Wallet request declined.' : error.shortMessage || error.message, hash);
    } finally { provider?.destroy(); busy = false; await refresh(); }
  };
  return refresh;
}
