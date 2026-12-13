import { ensNameControl, subnameTransaction } from './canopy-ens-home.mjs?v=20261212-agency-supporters';
import { ENS_MAINNET, ensGiftReadProvider, switchInjectedChain } from './vendor/busking/ens-name-gift.mjs';

export const BASE_COIN = 0x80000000 + 8453;
const abi = ['function addr(bytes32,uint256) view returns(bytes)', 'function setAddr(bytes32,uint256,bytes)'];
const lower = value => String(value || '').toLowerCase();
let catalog;
async function proposals() {
  catalog ||= (async () => {
    const r = await fetch(new URL('../data/agency-contract-names.json',import.meta.url), {signal:AbortSignal.timeout(8000)});
    if (!r.ok) throw Error(`Contract name catalog HTTP ${r.status}`);
    const data = await r.json(), rows = new Map(), names = new Set();
    if (data.chainId !== 8453 || data.namespace !== 'decentagency.eth') throw Error('Unexpected contract name namespace');
    for (const group of ['current','legacy']) for (const [key,address] of Object.entries(data[group])) {
      if (!/^[a-z0-9-]+\.[a-z0-9-]+$/.test(key) || !/^0x[0-9a-f]{40}$/.test(address) ||
        rows.has(address) || names.has(key) || address in data.review || address in data.excluded) throw Error('Invalid or ambiguous contract name proposal');
      rows.set(address,{name:`${key}.${data.namespace}`,address,group}); names.add(key);
    }
    return rows;
  })().catch(error=>{catalog=null; throw error;});
  return catalog;
}
async function mainnet() {
  const provider = ensGiftReadProvider(window.ethers);
  if (BigInt(await provider.send('eth_chainId',[])) !== 1n) throw Error('Expected the Ethereum mainnet ENS registry');
  return provider;
}
async function baseRecord(child,provider) {
  if (!child.resolver) return '0x';
  return lower(await new window.ethers.Contract(child.resolver,abi,provider).addr(child.node,BASE_COIN));
}
const checks = new Map();
async function verified(row) {
  const cached = checks.get(row.address);
  if (cached?.until > Date.now()) return cached.promise;
  const promise = (async () => {
    const provider = await mainnet();
    const child = await ensNameControl(row.name,'',{ethers:window.ethers,provider});
    return Boolean(child.owner && await baseRecord(child,provider) === row.address);
  })();
  checks.set(row.address,{until:Date.now()+180000,promise});
  return promise;
}
export function registrationPlan(eth,{address,name,parent,child,account,record,code}) {
  if (code === '0x' || !/^0x(?:[\da-f]{2})+$/i.test(code)) throw Error('No contract bytecode confirmed on Base');
  if (child.owner && child.resolver && record === address) return {step:'verified'};
  if (!account || !parent.owner || parent.owner !== account) throw Error('Connect the wallet that owns the project ENS parent to register this name');
  if (record !== '0x' && record !== address) throw Error('Conflicting Base resolution; this tool will not replace it');
  if (!child.owner && !child.resolver) return {step:'create',tx:subnameTransaction(eth,parent,name.split('.')[0],account)};
  if (child.owner !== account || child.resolver !== lower(ENS_MAINNET.publicResolver)) throw Error('Existing name or resolver is not managed by this wallet and the expected public resolver');
  return {step:'set',tx:{to:child.resolver,data:new eth.Interface(abi).encodeFunctionData('setAddr',[child.node,BASE_COIN,address])}};
}
async function inspect(row,account) {
  const eth = window.ethers, provider = await mainnet(), rest = row.name.split('.').slice(1);
  const opts = {ethers:eth,provider};
  const [{withBase},parent,child] = await Promise.all([import('./creator-history-reader.mjs'),
    ensNameControl(rest.join('.'),'',opts),ensNameControl(row.name,'',opts)]);
  const [record,code] = await Promise.all([baseRecord(child.resolver ? child : {...child,resolver:ENS_MAINNET.publicResolver},provider),
    withBase(eth,base=>base.getCode(row.address))]);
  return registrationPlan(eth,{...row,parent,child,account,record,code});
}

function install(panel) {
  const select = panel.querySelector('select'), note = panel.querySelector('output'), button = panel.querySelector('button');
  const manager = panel.querySelector('a');
  const wallet = () => lower(window.decentCanopyWallet?.address);
  let review, rows, busy = false;
  function reset() {
    review = null; button.textContent = 'Check name on ENS'; note.textContent = '';
    const row = rows?.get(select.value);
    if (row) {
      manager.href = `https://app.ens.domains/${row.name.split('.').slice(1).join('.')}/subnames`;
      note.textContent = `Proposed: ${row.name} → Base ${row.address}. No registration confirmed.`;
    }
  }
  panel.addEventListener('toggle',async () => {
    if (!panel.open || rows || busy) return;
    busy = true;
    try {
      rows = await proposals();
      for (const key of ['current','legacy']) {
        const group = document.createElement('optgroup'); group.label = key === 'legacy' ? 'Legacy deployments' : 'Project deployments';
        for (const row of rows.values()) if (row.group===key) group.append(new Option(row.name,row.address));
        select.append(group);
      }
      button.disabled = false; reset();
    } catch (error) { note.textContent = error.message; }
    finally { busy = false; }
  });
  select.addEventListener('change',reset);
  window.addEventListener('decentcanopy:wallet-change',reset);
  button.onclick = async () => {
    if (busy) return;
    busy = true; button.disabled = select.disabled = true;
    const row = rows.get(select.value), account = wallet(), prior = review;
    review = null; button.textContent = 'Check name on ENS';
    try {
      note.textContent = 'Checking Ethereum ENS control, Base address record and deployed bytecode…';
      if (prior) await switchInjectedChain('0x1',window.ethereum);
      const {step,tx} = await inspect(row,account);
      if (wallet() !== account) throw Error('Wallet changed; check again');
      if (step === 'verified') {
        checks.delete(row.address);
        note.textContent = `Verified: ${row.name} resolves to ${row.address} on Base.`;
        return;
      }
      if (!prior || prior.step!==step || prior.account!==account || prior.tx.to !== tx.to || prior.tx.data !== tx.data) {
        review = {step,tx,account};
        const action = step === 'create' ? 'Create subname' : 'Set Base address';
        note.textContent = `${action}: ${row.name} → Base ${row.address}. ENS owner stays ${account}. Ethereum mainnet gas applies.`;
        button.textContent = `${action} in wallet`; return;
      }
      const provider = new window.ethers.BrowserProvider(window.ethereum);
      if ((await provider.getNetwork()).chainId !== 1n) throw Error('Switch to Ethereum mainnet');
      const signer = await provider.getSigner();
      if (lower(await signer.getAddress())!==account) throw Error('Wallet changed; check again');
      const sent = await signer.sendTransaction({...tx,chainId:1});
      note.textContent = `Waiting for Ethereum receipt ${sent.hash}`;
      const receipt = await sent.wait();
      if (Number(receipt?.status)!==1) throw Error('Ethereum transaction was not confirmed');
      checks.delete(row.address);
      note.textContent = await verified(row) ? `Verified: ${row.name} → Base ${row.address}. Receipt: ${sent.hash}` :
        `Receipt: ${sent.hash}. Base resolution not yet verified. Check again to review the next step.`;
    } catch (error) { note.textContent = `Not confirmed: ${error.shortMessage || error.message}`; }
    finally { busy = false; button.disabled = select.disabled = false; }
  };
}
async function showContractArt(hero,name) {
  const caption = hero.querySelector('[data-contract-caption]');
  caption.textContent = 'Verified Base name · checking ENS artwork…';
  try {
    const art = await window.DecentENS.artworkProfile(name);
    if (!hero.isConnected) return;
    caption.textContent = art.header ? 'Verified Base name · ENS banner' : art.notices?.length ?
      'Verified Base name · artwork unavailable' : 'Verified Base name · no ENS banner set';
    for (const [selector,url] of [['[data-contract-banner]',art.header],['[data-contract-avatar]',art.avatar]]) {
      if (!url) continue;
      const img = hero.querySelector(selector);
      img.onload = () => { img.hidden = false; };
      img.onerror = () => { img.hidden = true; caption.textContent = 'Verified Base name · artwork unavailable'; };
      img.referrerPolicy = 'no-referrer'; img.src = url;
    }
  } catch (error) { caption.textContent = 'Verified Base name · artwork unavailable'; caption.title = error.message; }
}
if (typeof window !== 'undefined') {
  const visible = new IntersectionObserver(entries=>{
    for (const {target,isIntersecting} of entries) if (isIntersecting) { visible.unobserve(target); void target.check(); }
  });
  customElements.define('agency-contract-label',class extends HTMLElement {
    connectedCallback() { visible.observe(this); }
    disconnectedCallback() { visible.unobserve(this); }
    async check() {
      try {
        const row = (await proposals()).get(this.getAttribute('address'));
        if (this.shadowRoot) this.shadowRoot.replaceChildren(document.createElement('slot'));
        if (row && await verified(row)) {
          (this.shadowRoot || this.attachShadow({mode:'open'})).textContent = row.name;
          this.title = `Forward ENS record checked for Base ${row.address}`;
          const hero = this.closest('.contract-passport');
          if (hero) await showContractArt(hero,row.name);
        }
      } catch (error) { this.title = `ENS check unavailable: ${error.message}`; }
    }
  });
  install(document.getElementById('agency-contract-names'));
}
