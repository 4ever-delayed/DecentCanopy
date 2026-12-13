import { ensNameControl, openEnsHome, subnameTransaction } from './canopy-ens-home.mjs';
import { ENS_MAINNET, ensGiftReadProvider, switchInjectedChain } from './vendor/busking/ens-name-gift.mjs';
import { readEnsDirectory, renderContractDirectory } from './agency-ens-directory.mjs';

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
      const previous = data.previousNames?.[key];
      if (previous && !/^[a-z0-9-]+\.[a-z0-9-]+\.decentagency\.eth$/.test(previous)) throw Error('Invalid previous contract name');
      rows.set(address,{name:`${key}.${data.namespace}`,address,group,previous}); names.add(key);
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
let directoryCache;
async function directory() {
  if (directoryCache?.until > Date.now()) return directoryCache.promise;
  const promise = mainnet().then(provider => readEnsDirectory(window.ethers, provider));
  directoryCache = { until: Date.now() + 180000, promise };
  return promise;
}
async function verified(row) {
  const cached = checks.get(row.name);
  if (cached?.until > Date.now()) return cached.promise;
  const promise = (async () => {
    const provider = await mainnet();
    const child = await ensNameControl(row.name,'',{ethers:window.ethers,provider});
    return Boolean(child.owner && await baseRecord(child,provider) === row.address);
  })();
  checks.set(row.name,{until:Date.now()+180000,promise});
  return promise;
}

// Two batched registry/resolver reads, not one RPC per toolbar badge per contract.
export async function readAgencyTree(rows,eth,provider) {
  const list = [...rows].filter(row=>row.group==='current');
  const multi = new eth.Contract('0xcA11bde05977b3631167028862bE2a173976CA11',
    ['function aggregate3((address,bool,bytes)[]) view returns((bool,bytes)[])'],provider);
  const iface = new eth.Interface([...abi,'function resolver(bytes32) view returns(address)','function owner(bytes32) view returns(address)']);
  const blockTag = await provider.getBlockNumber();
  const batch = async specs => {
    if (!specs.length) return [];
    const result = await multi.aggregate3(specs.map(([to,fn,args])=>[to,true,iface.encodeFunctionData(fn,args)]),{blockTag});
    return result.map(([ok,bytes],i)=>ok && bytes!=='0x' ? lower(iface.decodeFunctionResult(specs[i][1],bytes)[0]) : null);
  };
  const nodes = list.map(row=>eth.namehash(row.name));
  const registry = await batch(nodes.flatMap(node=>['owner','resolver'].map(fn=>[ENS_MAINNET.registry,fn,[node]])));
  const records = await batch(nodes.map((node,i)=>[registry[2*i+1] && registry[2*i+1]!==eth.ZeroAddress ?
    registry[2*i+1] : ENS_MAINNET.publicResolver,'addr',[node,BASE_COIN]]));
  const items = list.map((row,i)=>{
    const owner=registry[2*i],resolver=registry[2*i+1],record=records[i];
    const state = !owner || !resolver || record===null ? 'Unavailable'
      : record!=='0x' && record!==row.address ? 'Conflicting Base record'
      : owner===eth.ZeroAddress && resolver===eth.ZeroAddress ? 'Create name'
      : owner===eth.ZeroAddress || resolver===eth.ZeroAddress ? 'Review ownership or resolver'
      : record===row.address ? 'Verified' : 'Set Base address';
    return {...row,state};
  });
  return {items,pending:items.filter(row=>row.state!=='Verified' && row.state!=='Unavailable').length,
    unavailable:items.filter(row=>row.state==='Unavailable').length};
}
let treeCache;
export async function agencyTree(fresh=false) {
  if (!fresh && treeCache?.until>Date.now()) return treeCache.promise;
  const promise = Promise.all([proposals(),mainnet()]).then(([rows,provider])=>readAgencyTree(rows.values(),window.ethers,provider));
  treeCache={until:Date.now()+60000,promise};
  try { return await promise; } catch (error) { if (treeCache?.promise===promise) treeCache=null; throw error; }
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

function install(panel, initialRows, changed) {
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
  async function populate() {
    if (!panel.open || rows || busy) return;
    busy = true;
    try {
      rows = initialRows || await proposals();
      const groups = new Map();
      for (const row of rows.values()) {
        const label = initialRows ? row.name.split('.').slice(1).join('.') : row.group==='legacy' ? 'Legacy deployments' : 'Project deployments';
        if (!groups.has(label)) {
          const group = document.createElement('optgroup'); group.label = label; groups.set(label,group); select.append(group);
        }
        groups.get(label).append(new Option(row.state ? `${row.name.split('.')[0]} · ${row.state}` : row.name,row.address));
      }
      button.disabled = !rows.size; reset();
    } catch (error) { note.textContent = error.message; }
    finally { busy = false; }
  }
  panel.addEventListener('toggle',populate);
  if (panel.open) void populate();
  select.addEventListener('change',reset);
  if (!initialRows) window.addEventListener('decentcanopy:wallet-change',reset);
  button.onclick = async () => {
    if (busy) return;
    busy = true; button.disabled = select.disabled = true;
    const tree=panel.closest('.ens-home-tree'), treeControls=tree?.closest('dialog')?.querySelectorAll('[data-tree-refresh],[data-tree-project],[data-tree-close]') || [];
    for (const control of treeControls) control.disabled=true;
    panel.setAttribute('aria-busy','true');
    const row = rows.get(select.value), account = wallet(), prior = review;
    review = null; button.textContent = 'Check name on ENS';
    try {
      note.textContent = 'Checking Ethereum ENS control, Base address record and deployed bytecode…';
      if (prior) await switchInjectedChain('0x1',window.ethereum);
      const {step,tx} = await inspect(row,account);
      if (wallet() !== account) throw Error('Wallet changed; check again');
      if (step === 'verified') {
        checks.delete(row.name);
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
      checks.delete(row.name); treeCache=null;
      note.textContent = await verified(row) ? `Verified: ${row.name} → Base ${row.address}. Receipt: ${sent.hash}` :
        `Receipt: ${sent.hash}. Base resolution not yet verified. Check again to review the next step.`;
      changed?.();
    } catch (error) { note.textContent = `Not confirmed: ${error.shortMessage || error.message}`; }
    finally {
      busy = false; button.disabled = select.disabled = false; panel.removeAttribute('aria-busy');
      for (const control of treeControls) control.disabled=false;
    }
  };
}
export async function mountAgencyTree(root) {
  const doc=root.ownerDocument;
  root.innerHTML = `<h3>⬡ Agency ENS tree</h3><p>Project names live under <strong>decentagency.eth</strong>. Contract names live under their project. The parent owner signs on Ethereum; the address record is for Base.</p>
    <button class="toolbar-btn" type="button" data-tree-project>Create a project subname</button>
    <a class="toolbar-btn" href="https://app.ens.domains/decentagency.eth/subnames" target="_blank" rel="noopener noreferrer">Manage project subnames ↗</a>
    <p role="status">Reading current contract names…</p><div data-tree-review></div><button type="button" class="toolbar-btn" data-tree-refresh>Refresh tree</button>`;
  const note=root.querySelector('[role=status]'), target=root.querySelector('[data-tree-review]'), refresh=root.querySelector('[data-tree-refresh]');
  root.querySelector('[data-tree-project]').onclick=()=>{
    const wallet=window.decentCanopyWallet?.address;
    if (!wallet) {note.textContent='Connect the wallet that owns decentagency.eth to create a project subname.';return;}
    openEnsHome({wallet,entries:[{key:'agency-project',title:'your Agency project',kind:'project'}],focusKey:'agency-project',agencyProject:true});
  };
  async function load(fresh) {
    refresh.disabled=true;
    target.replaceChildren();
    try {
      const tree=await agencyTree(fresh);
      if (!root.isConnected) return;
      note.textContent=`${tree.pending} current contract names to review · ${tree.unavailable} unavailable · ${tree.items.length-tree.pending-tree.unavailable} verified.`;
      target.replaceChildren();
      const rows=new Map(tree.items.filter(row=>row.state!=='Verified').map(row=>[row.address,row]));
      if (!rows.size) return;
      const panel=doc.createElement('details'); panel.open=true;
      panel.innerHTML='<summary>Review by project</summary><select aria-label="Agency contract by project"></select><output aria-live="polite"></output><button type="button" class="toolbar-btn" disabled>Check name on ENS</button> <a class="toolbar-btn" target="_blank" rel="noopener noreferrer">Project in ENS Manager ↗</a>';
      target.append(panel);
      install(panel,rows,()=>{note.textContent='Receipt confirmed. Refresh the tree to update counts.';});
    } catch (error) { target.replaceChildren(); note.textContent=`Agency tree unavailable: ${error.message}`; }
    finally { refresh.disabled=false; }
  }
  refresh.onclick=()=>load(true);
  await load(false);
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
async function showDirectory(hero, row) {
  let target = hero.querySelector('.contract-directory');
  if (!target) {
    target = hero.ownerDocument.createElement('div');
    target.className = 'contract-directory'; hero.append(target);
  }
  target.textContent = 'Checking ENS identity directory…';
  try { renderContractDirectory(target, await directory(), row.name, row.address); }
  catch (error) { target.textContent = `Identity directory unavailable: ${error.message}`; }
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
        const display = row && (await verified(row) ? row.name :
          row.previous && await verified({...row,name:row.previous}) ? row.previous : '');
        if (display) {
          (this.shadowRoot || this.attachShadow({mode:'open'})).textContent = display;
          this.title = `${display===row.name?'Forward ENS record checked':'Previous verified name; preferred name: '+row.name} for Base ${row.address}`;
          const hero = this.closest('.contract-passport');
          if (hero) await Promise.all([showContractArt(hero,display), showDirectory(hero,row)]);
        }
      } catch (error) { this.title = `ENS check unavailable: ${error.message}`; }
    }
  });
  install(document.getElementById('agency-contract-names'));
}
