import { catalogRequests, contractRequest, directoryRequest, editionRequests, indexedChildren, indexerEndpoint, prepareTreeStep, readTreeName,
  releaseTreeLink, scopedProjects, verifiedEdition, withinProject } from './ens-project-tree.mjs?v=20261213-project-art';
import { PROJECT_ART_RECORD, readProjectArt, projectArtUri } from './vendor/busking/project-art.mjs';
import { validEnsName } from './canopy-ens-home.mjs';
import { ensGiftReadProvider, switchInjectedChain } from './vendor/busking/ens-name-gift.mjs';
import { DIRECTORY_KEY, DIRECTORY_ROOT, REVIEWED_DIRECTORY, validateDirectory } from './agency-ens-directory.mjs';
import { walletHtml } from './wallet-display.mjs';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const lower = value => String(value || '').toLowerCase();
const button = (action, label) => `<button type="button" class="toolbar-btn" data-tree-action="${action}">${label}</button>`;
const field = (name, label, value = '', extra = '') => `<label>${label}<input data-tree-field="${name}" value="${esc(value)}" ${extra}></label>`;
const manager = name => `<a href="https://app.ens.domains/${encodeURIComponent(name)}" target="_blank" rel="noopener noreferrer">ENS Manager ↗</a>`;
const storedNamesKey = project => `canopy:ens-tree:names:${project}`;
const endpointKey = 'canopy:ens-tree:indexer';

export async function projectTreeEntries(win, { wallet, entries, focusKey = '', agencyTree = false }) {
  let projects = scopedProjects(entries, focusKey);
  if (!agencyTree && !projects.some(p => p.names.some(name => name.endsWith('.decentagency.eth')))) return projects;
  const publication = await win.DecentENS.loadPublication();
  for (const p of projects) {
    const id = win.CanopyOfficeProjects?.signedCatalogId(wallet, p.key);
    const published = publication.projects.find(row => row.id === id);
    if (published) p.names = [...new Set([...p.names, ...published.names])];
  }
  if (agencyTree && !focusKey) {
    const seen = new Set(projects.flatMap(p => p.names));
    for (const p of publication.projects) {
      const names = p.names.filter(name => !seen.has(name));
      if (!names.length) continue;
      const records = publication.profiles[names[0]].records;
      projects.push({ kind: 'project', key: `agency:${p.id}`, title: p.name, names,
        fields: { description: records.description, image: records.avatar, banner: records.header,
          website: records.url }, repositories: records['com.github'] ? [`https://github.com/${records['com.github']}`] : [] });
    }
  }
  return projects;
}

export async function openProjectEnsTree({ win = window, wallet = '', entries = [], focusKey = '', agencyTree = false, edition, version = '', link, assets = '' } = {}) {
  const doc = win.document, eth = win.ethers;
  if (!eth) throw Error('Wait for the wallet tools to finish loading.');
  if (link) {
    const release = releaseTreeLink(link);
    if (!release) throw Error('Not an ENS project-tree link.');
    entries = [{ key: release.name, kind: 'project', ens: release.name, title: release.name,
      fields: {}, repositories: release.repo ? [`https://github.com/${release.repo}`] : [] }];
    focusKey = release.name; edition = release.edition; version = release.version; assets = release.assets || '';
  }
  const dialog = doc.createElement('dialog');
  dialog.className = 'inviter-prompt ens-home ens-project-tree';
  dialog.setAttribute('aria-label', focusKey ? 'Project ENS tree' : 'Creator ENS trees');
  dialog.innerHTML = `<div class="inviter-card">
    <header class="ens-home-head"><span aria-hidden="true">🌳</span><h2>Finish ENS setup${focusKey ? ' · project' : ''}</h2>${button('wallet', 'Choose ENS wallet')}${button('close', 'Done')}</header>
    <p class="ens-home-note">Project → contract role → version. ENS names do not grant contract authority. Contract records use Base; ENS saves use Ethereum.</p>
    <ol class="tree-roadmap"><li>Choose project</li><li>Review names &amp; gas</li><li>Confirm each wallet step</li></ol>
    <details class="tree-discovery"><summary>Find other children · own indexer</summary>
      <p>Known names remain available without an indexer. Discovery covers indexed ENS v1 children, not offchain names or every ENS deployment.</p>
      ${field('indexer', 'HTTPS ENS subgraph endpoint · stored in this tab only', '', 'type="password" autocomplete="off" spellcheck="false"')}
      ${button('indexer', 'Use endpoint')}${button('forget-indexer', 'Forget endpoint')}
      <a href="https://thegraph.com/studio/apikeys/" target="_blank" rel="noopener noreferrer">Get your own Graph endpoint ↗</a>
      <small>Your browser sends queries directly to your chosen provider. No key goes through Canopy.</small>
    </details>
    <div class="tree-layout"><nav data-tree-names aria-label="Scoped ENS names"></nav><section data-tree-editor aria-label="Selected ENS name"></section></div>
    <section data-tree-plan aria-label="Selected setup plan"></section>
    <section data-tree-review aria-label="Exact ENS changes"></section>
    <section data-tree-pending aria-label="Pending Ethereum transaction"></section>
    <p data-tree-status role="status" aria-live="polite">Reading known projects…</p></div>`;
  doc.body.append(dialog); dialog.showModal();
  const at = selector => dialog.querySelector(selector), say = text => { at('[data-tree-status]').textContent = text; };
  const account = () => lower(win.decentCanopyWallet?.address);
  const provider = ensGiftReadProvider(eth);
  let projects = [], selected, busy = false, review, requests, returnChain, endpoint = '', directory;
  const nodes = new Map(), pages = new Map();
  const pendingKey = (owner, project) => `canopy:ens-tree:pending:${owner}:${project}`;
  const planKey = (owner, project) => `canopy:ens-tree:plan:${owner}:${project}`;
  const savedPlan = () => JSON.parse(win.localStorage.getItem(planKey(account(), selected.project)) || 'null');
  const lockKey = () => pendingKey(account(), selected.project);
  const pending = () => JSON.parse(win.localStorage.getItem(lockKey()) || 'null');
  const rememberName = (project, name) => {
    const names = JSON.parse(win.localStorage.getItem(storedNamesKey(project)) || '[]');
    if (!Array.isArray(names) || names.length > 2000) throw Error('Saved ENS name hints need review.');
    if (!names.includes(name)) win.localStorage.setItem(storedNamesKey(project), JSON.stringify([...names, name]));
  };
  const input = name => at(`[data-tree-field="${name}"]`)?.value.trim() || '';
  function addNode(p, project, name, extra = {}) {
    if (!validEnsName(name) || !withinProject(name, project)) throw Error('A name hint is outside its project.');
    const node = eth.namehash(name), parent = name === project ? '' : eth.namehash(name.split('.').slice(1).join('.'));
    nodes.set(`${project}:${node}`, { ...nodes.get(`${project}:${node}`), p, project, name, node, parent, ...extra });
    if (name !== project && name.split('.').slice(1).join('.') !== project) addNode(p, project, name.split('.').slice(1).join('.'));
  }
  function paintNames() {
    const branch = (project, parent) => [...nodes.values()].filter(n => n.project === project && n.parent === parent)
      .sort((a, b) => (a.name || a.label).localeCompare(b.name || b.label)).map(n =>
        `<li><button type="button" class="tree-name" data-tree-node="${esc(`${project}:${n.node}`)}" ${selected?.node === n.node && selected.project === project ? 'aria-current="true"' : ''}>
        <span aria-hidden="true">${n.parent ? '⬡' : '🌱'}</span><span>${esc(n.name || `Unknown label ${n.label}`)}
        <small>${n.proposal ? 'Proposed · not registration proof' : n.indexed ? 'Indexed · select to verify' : 'Known name · select to verify'}</small></span></button>
        <ul>${branch(project, n.node)}</ul></li>`).join('');
    at('[data-tree-names]').innerHTML = projects.map(p => `<section><h3>${esc(p.title)}</h3>${p.names.length ?
      p.names.map(name => `<ul class="tree-branches">${branch(name, '')}</ul>`).join('') :
      `<p>No ENS home linked.</p><button type="button" class="toolbar-btn" data-tree-home="${esc(p.key)}">Set up project ENS home</button>`}</section>`).join('') ||
      '<p>No published projects in this scope.</p>';
  }
  function paintPending() {
    const entry = selected && pending();
    at('[data-tree-pending]').innerHTML = entry ? `<h3>Check the previous wallet request first</h3>
      <p>Do not resend while its outcome is unknown.</p>${field('receipt', 'Ethereum transaction hash', entry.hash || '')}
      ${button('receipt', 'Check Ethereum receipt')}` : selected && savedPlan() ?
      `<h3>Saved setup plan</h3><p>Continue with fresh ownership and fee checks. Completed changes are skipped.</p>${button('resume', 'Resume remaining steps')}` : '';
  }
  async function select(node) {
    selected = node; review = null; requests = null;
    at('[data-tree-review]').replaceChildren(); at('[data-tree-plan]').replaceChildren(); paintNames(); paintPending();
    const editor = at('[data-tree-editor]');
    editor.innerHTML = `<h3>${esc(node.name || 'Unknown ENS label')}</h3>${node.name ? manager(node.name) : '<p>The index has only the label hash. This name is read-only here.</p>'}
      ${button('children', pages.get(`${node.project}:${node.node}`)?.more ? 'Load more children' : 'Discover children')}`;
    if (!node.name || !validEnsName(node.name)) return;
    const current = await readTreeName(eth, node.name, account(), provider);
    if (!dialog.open || selected !== node) return;
    node.current = current;
    const root = node.name === node.project, fields = node.p.fields || {}, records = current.records;
    if (node.project === DIRECTORY_ROOT && agencyTree && !focusKey) {
      editor.querySelector('[data-tree-action=children]').remove();
      editor.insertAdjacentHTML('beforeend', `<section class="tree-release"><h3>Publish the Agency directory · last step</h3>
        <p>First complete the known contract identities. This verifies the approved IPFS snapshot and every listed name, Base address and identity record before updating the root text record.</p>
        <p>Snapshot: ${esc(directory.generatedAt)} · ${directory.contracts.length} contracts. New private or locally added branches are not published.</p>
        <a href="https://gateway.pinata.cloud/ipfs/${esc(REVIEWED_DIRECTORY.uri.slice(7))}" target="_blank" rel="noopener noreferrer">Inspect the approved public directory ↗</a>
        ${button('directory', 'Verify identities & review directory publication')}</section>`);
      say('The directory is published only after its contract identities verify. Website contenthash is not changed.'); return;
    }
    const proposed = node.proposal || {};
    const repo = node.p.repositories?.[0]?.replace(/^https:\/\/github.com\//, '').replace(/\/$/, '') || '';
    editor.insertAdjacentHTML('beforeend', `<p class="tree-owner">${current.owner ? `ENS owner ${walletHtml(current.owner)}` : 'Name not registered'}
      <small>${current.editsRecords ? 'This wallet can edit records.' : 'Connect the ENS owner or its record delegate to save.'}</small></p>
      ${root && directory?.contracts.some(row => row.project === node.project) ? `<section class="tree-release"><h3>Finish this project's known contracts</h3>
        <p>Load the approved names, Base addresses, artwork and source records together. Missing names come first; matching changes are skipped.</p>
        ${button('catalog', 'Review all known contract identities')}</section>` : ''}
      <form data-tree-form class="tree-fields">
      ${field('label', root ? 'New child label (for example requests)' : 'Child label · leave empty to edit this name', '', 'maxlength="63"')}
      ${field('address', 'Base contract address', proposed.address || (!root && current.address !== '0x' ? current.address : ''), 'spellcheck="false"')}
      ${field('display', 'Readable identity', records.display || proposed.display || '', 'maxlength="120"')}
      <details><summary>Project artwork &amp; source records</summary>
        ${field('avatar', 'Avatar · HTTPS or IPFS', records.avatar || proposed.avatar || fields.image || '')}
        ${field('header', 'Banner · HTTPS or IPFS', records.header || proposed.header || fields.banner || '')}
        ${field('url', 'Project / release URL', records.url || proposed.url || fields.website || fields.fallbackUrl || '')}
        ${field('com.github', 'Source · owner/repository', records['com.github'] || proposed.repository || repo)}
        ${field('description', 'Short description', records.description || proposed.description || fields.description || '', 'maxlength="1200"')}
      </details>
      <label>Project art &amp; style manifest · immutable IPFS URI<input data-tree-field="${PROJECT_ART_RECORD}"
        value="${esc(assets || records[PROJECT_ART_RECORD] || '')}" placeholder="ipfs://..." maxlength="2048"></label>
      <small>Created in DVert Studio from your ENS art or selected project folder. Each version review includes this pointer; old version children keep their previous pointers. Artwork credits are not a copyright license.</small>
      ${root ? button('art-record', 'Review project art record') : ''}
      <div class="participation-actions">${button('find', 'Find child by name')}${button('review', 'Review contract changes')}</div>
      </form>
      ${root ? `<section class="tree-release"><h3>Supporter release</h3>
        <p class="ens-home-note">A version identifies editions in the existing collection, not a new contract. Existing edition lists are preserved.</p>
        ${field('version', 'Version (for example v0.2.0)', version)}
        ${field('collection', 'Base Supporter collection', edition?.collection || '')}
        ${field('token', 'Token ID', edition?.tokenId ?? '', 'inputmode="numeric"')}
        ${field('mint', 'Confirmed Base mint transaction', edition?.mintHash || '', 'spellcheck="false"')}
        ${button('edition', 'Verify mint & review version tree')}</section>` : ''}`);
    say(current.owner ? 'Live ownership and records read. No transaction requested.' : 'Proposed name only. Review before registering.');
  }
  function formRecords() {
    return Object.fromEntries(['display', 'description', 'avatar', 'header', 'url', 'com.github', PROJECT_ART_RECORD].map(key => [key, input(key)]).filter(([, value]) => value));
  }
  async function verifyPlan(readProvider) {
    for (const uri of new Set(requests.map(row => row.records[PROJECT_ART_RECORD]).filter(Boolean))) {
      const manifest = await readProjectArt(uri, win.fetch.bind(win));
      if (manifest.project.ens && manifest.project.ens !== selected.project) throw Error('This art library belongs to a different ENS project.');
      if (!manifest.assets.length || manifest.assets.some(asset => !asset.name)) throw Error('Publish a nonempty art library with every artwork contributor named first.');
    }
    if (requests.some(row => row.edition)) {
      if (!requests.every(row => !row.edition || lower(row.edition.collection) === lower(edition?.collection) &&
        String(row.edition.tokenId) === String(edition?.tokenId))) throw Error('Saved edition proof does not match the requested edition.');
      await verifiedEdition(eth, edition);
    }
    if (requests.some(row => DIRECTORY_KEY in row.records)) {
      if (!agencyTree || focusKey || selected.project !== DIRECTORY_ROOT) throw Error('Open the creator Agency directory panel first.');
      const wanted = await directoryRequest(eth, directory, readProvider, win.fetch.bind(win));
      if (JSON.stringify(requests) !== JSON.stringify([wanted])) throw Error('Review the current approved directory before publishing.');
    }
  }
  async function quote() {
    if (pending()) throw Error('Check the previous Ethereum request before preparing another.');
    await verifyPlan(provider);
    const owner = account(), step = await prepareTreeStep(eth, requests, owner, { provider });
    if (owner !== account()) throw Error('Wallet changed; review again.');
    if (step.kind === 'done') {
      review = null; at('[data-tree-review]').replaceChildren();
      at('[data-tree-plan]').replaceChildren(); win.localStorage.removeItem(planKey(owner, selected.project));
      say('These ENS records match the reviewed plan. No transaction needed.'); return;
    }
    const gasLimit = (await provider.estimateGas({ ...step.tx, from: owner })) * 120n / 100n;
    const fees = await provider.getFeeData();
    if (!fees.maxFeePerGas || fees.maxPriorityFeePerGas === null) throw Error('Ethereum fee estimate unavailable.');
    review = { ...step, owner, expires: Date.now() + 120000,
      tx: { ...step.tx, chainId: 1, gasLimit, maxFeePerGas: fees.maxFeePerGas, maxPriorityFeePerGas: fees.maxPriorityFeePerGas } };
    win.localStorage.setItem(planKey(owner, selected.project), JSON.stringify({ requests, edition }));
    at('[data-tree-plan]').innerHTML = `<h3>${requests.length} name${requests.length === 1 ? '' : 's'} in this setup plan</h3>
      <ul>${requests.map(row => `<li>${esc(row.name)}</li>`).join('')}</ul><small>The fee below covers only the next transaction, not the whole plan. No steps are automatically signed.</small>`;
    at('[data-tree-review]').innerHTML = `<h3>${step.kind === 'create' ? 'Create child name' : 'Save identity records'}</h3>
      <ul class="tree-diff">${step.changes.map(c => `<li><strong>${esc(c.name)}</strong><small>${esc(c.key)}</small>
        <span>${esc(c.current || '(unset)')} → ${esc(c.value)}</span></li>`).join('')}</ul>
      <p>Ethereum · maximum execution fee ${eth.formatEther(gasLimit * fees.maxFeePerGas)} ETH. Ownership, project payment addresses and website contenthashes are unchanged. A changed contract address can redirect transfers sent to that contract name.</p>
      ${button('send', 'Confirm this step in wallet')}`;
    say('Exact changes ready. Missing role/version names are created first; record changes are then grouped by resolver.');
  }
  async function resume(plan = savedPlan()) {
    if (!plan || !Array.isArray(plan.requests) || !plan.requests.length || plan.requests.length > 64 ||
      !plan.requests.every(row => row.project === selected.project && validEnsName(row.name) && withinProject(row.name, selected.project)))
      throw Error('Saved ENS setup plan is invalid for this project. Review the intended changes again.');
    requests = plan.requests; edition = plan.edition;
    await quote();
  }
  async function checkedReceipt(entry, hash) {
    if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) throw Error('Enter the Ethereum transaction hash from your wallet.');
    const [tx, receipt] = await Promise.all([provider.getTransaction(hash), provider.getTransactionReceipt(hash)]);
    if (!tx || !receipt) throw Error('Receipt is still unavailable. The pending request was retained.');
    if (receipt.status == null || ![0, 1].includes(Number(receipt.status)) || !Number.isSafeInteger(receipt.blockNumber) || receipt.blockNumber <= 0 ||
      lower(receipt.hash) !== lower(hash) || lower(tx.hash) !== lower(hash)) throw Error('The Ethereum receipt could not be verified. The pending request was retained.');
    if (lower(tx.from) !== entry.account || lower(tx.to) !== lower(entry.tx.to) ||
      lower(tx.data) !== lower(entry.tx.data) || tx.value !== 0n || BigInt(tx.chainId) !== 1n)
      throw Error('That receipt does not match this ENS request.');
    win.localStorage.removeItem(pendingKey(entry.account, entry.project));
    win.dispatchEvent(new win.CustomEvent('decentcanopy:ens-tree-refresh'));
    paintPending(); review = null; at('[data-tree-review]').replaceChildren();
    if (Number(receipt.status) === 1) {
      const plan = entry.plan || savedPlan();
      if (plan) {
        try {
          await resume(plan);
          for (const row of requests) addNode(selected.p, row.project, row.name);
          paintNames();
        } catch (error) { throw Error(`Ethereum receipt confirmed: ${receipt.hash}. Remaining steps need review: ${error.message}`); }
      }
      say(`Ethereum receipt confirmed: ${receipt.hash}. ${plan ? at('[data-tree-status]').textContent : 'Review any remaining steps.'}`);
    } else say(`Ethereum transaction reverted: ${receipt.hash}. No ENS changes applied by this transaction; gas was spent.`);
  }
  async function sendReview() {
    const approved = review;
    if (!approved || approved.owner !== account() || Date.now() >= approved.expires) throw Error('Get a fresh review for this wallet.');
    if (!win.navigator.locks) throw Error('This browser needs Web Locks to protect ENS requests across tabs.');
    await win.navigator.locks.request(lockKey(), { ifAvailable: true }, async lock => {
      if (!lock || pending()) throw Error('An ENS request is already in progress. Check its receipt instead.');
      returnChain ??= await win.ethereum.request({ method: 'eth_chainId' });
      await switchInjectedChain('0x1', win.ethereum);
      const signingProvider = new eth.BrowserProvider(win.ethereum, 'any', { cacheTimeout: -1 });
      try {
        const signer = await signingProvider.getSigner();
        if (lower(await signer.getAddress()) !== approved.owner || account() !== approved.owner ||
          (await signingProvider.getNetwork()).chainId !== 1n) throw Error('Wallet or network changed; review again.');
        await verifyPlan(signingProvider);
        const fresh = await prepareTreeStep(eth, requests, approved.owner, { provider: signingProvider });
        if (fresh.tx?.to !== approved.tx.to || fresh.tx?.data !== approved.tx.data ||
          JSON.stringify(fresh.changes) !== JSON.stringify(approved.changes)) throw Error('ENS records or authority changed. Review the new changes before signing.');
        if (Date.now() >= approved.expires) throw Error('The gas review expired. Review again before signing.');
        for (const row of requests) rememberName(row.project, row.name);
        const key = lockKey(), entry = { account: approved.owner, project: selected.project, plan: { requests, edition },
          tx: { to: approved.tx.to, data: approved.tx.data } };
        win.localStorage.setItem(key, JSON.stringify(entry));
        let sent;
        try {
          sent = await signer.sendTransaction(approved.tx);
          entry.hash = sent.hash; win.localStorage.setItem(key, JSON.stringify(entry)); paintPending();
          say(`Waiting for Ethereum receipt ${sent.hash}`);
          await sent.wait();
          await checkedReceipt(entry, sent.hash);
        } catch (error) {
          if (error.code === 'ACTION_REJECTED' || error.code === 4001) win.localStorage.removeItem(key);
          else if (error.code === 'TRANSACTION_REPLACED' && error.receipt && error.replacement?.nonce === sent?.nonce) {
            if (error.cancelled) { win.localStorage.removeItem(key); throw Error('The Ethereum request was cancelled in your wallet. Review again before retrying.'); }
            await checkedReceipt(entry, error.replacement.hash); return;
          }
          throw error;
        }
      } finally { signingProvider.destroy(); }
    });
  }
  async function action(kind) {
    if (kind === 'wallet') {
      if (!win.CanopyWalletAccounts?.selectAccount) throw Error('Wait for the Canopy wallet tools to finish loading.');
      await win.CanopyWalletAccounts.selectAccount();
      if (selected) await select(selected);
      return;
    }
    if (kind === 'indexer') {
      endpoint = indexerEndpoint(input('indexer'));
      win.sessionStorage.setItem(endpointKey, endpoint);
      pages.clear(); say('Endpoint saved in this tab. Select a name and choose Discover children.'); return;
    }
    if (kind === 'forget-indexer') {
      endpoint = ''; win.sessionStorage.removeItem(endpointKey); at('[data-tree-field=indexer]').value = '';
      pages.clear(); say('Indexer forgotten. Known and already displayed names remain.'); return;
    }
    if (!selected) throw Error('Select a project name first.');
    if (kind === 'children') {
      if (!endpoint) { at('.tree-discovery').open = true; at('[data-tree-field=indexer]').focus(); throw Error('Add your own ENS indexer endpoint to discover other children.'); }
      const key = `${selected.project}:${selected.node}`, prior = pages.get(key);
      const page = await indexedChildren(eth, endpoint, selected, prior?.more ? prior.cursor : '');
      for (const child of page.children) {
        const id = `${selected.project}:${child.node}`, known = nodes.get(id);
        nodes.set(id, { ...child, ...known, p: selected.p, project: selected.project, indexed: true });
      }
      pages.set(key, page); paintNames();
      at('[data-tree-action=children]').textContent = page.more ? 'Load more children' : 'Refresh indexed children';
      say(`${page.children.length} children returned at Ethereum index block ${page.block}.${page.more ? ' More children remain: load the next page.' : ' This indexed page is complete; expand children to explore deeper.'}`); return;
    }
    if (kind === 'receipt') {
      const entry = pending();
      if (!entry) throw Error('No pending request in this project.');
      await checkedReceipt(entry, input('receipt')); return;
    }
    if (kind === 'send') { await sendReview(); paintPending(); return; }
    if (kind === 'resume') { await resume(); return; }
    if (kind === 'catalog') {
      requests = catalogRequests(directory, selected.project); edition = undefined;
      await quote(); return;
    }
    if (kind === 'directory') {
      if (!agencyTree || focusKey || selected.project !== DIRECTORY_ROOT) throw Error('Open the creator Agency directory panel first.');
      requests = [{ project: DIRECTORY_ROOT, name: DIRECTORY_ROOT, records: { [DIRECTORY_KEY]: REVIEWED_DIRECTORY.uri } }]; edition = undefined;
      await quote(); return;
    }
    const label = input('label'), records = formRecords();
    if (kind === 'find') {
      if (!label) throw Error('Enter a child label to find.');
      const name = `${label.toLowerCase()}.${selected.name}`;
      addNode(selected.p, selected.project, name); rememberName(selected.project, name);
      await select(nodes.get(`${selected.project}:${eth.namehash(name)}`)); return;
    }
    if (kind === 'art-record') {
      if (selected.name !== selected.project) throw Error('Select the project root to update its art library.');
      const uri = projectArtUri(input(PROJECT_ART_RECORD), { ipfsOnly: true });
      requests = [{ project: selected.project, name: selected.project, records: { [PROJECT_ART_RECORD]: uri } }];
      edition = undefined;
    } else if (kind === 'edition') {
      edition = await verifiedEdition(eth, { collection: input('collection'), tokenId: input('token'), mintHash: lower(input('mint')),
        ...(edition?.metadataURI ? { metadataURI: edition.metadataURI } : {}), confirmations: edition?.confirmations || 1 });
      version = input('version');
      requests = editionRequests(selected.project, version, edition, records);
    } else if (kind === 'review') {
      if (!label && selected.name === selected.project) throw Error('Enter a contract role for the new child. Project payment records are not edited here.');
      const parent = label ? selected.name : selected.name.split('.').slice(1).join('.');
      requests = [contractRequest(selected.project, parent, label || selected.name.split('.')[0], input('address'), records)];
    } else throw Error('Unknown ENS tree action.');
    await quote();
  }
  async function run(work) {
    if (busy) return;
    busy = true; dialog.setAttribute('aria-busy', 'true');
    dialog.querySelectorAll('button,input').forEach(el => { el.disabled = true; });
    try { await work(); }
    catch (error) { review = null; at('[data-tree-review]').replaceChildren(); say(`Not completed: ${error.shortMessage || error.message}`); }
    finally {
      busy = false; dialog.removeAttribute('aria-busy');
      dialog.querySelectorAll('button,input').forEach(el => { el.disabled = false; });
      if (selected) { try { paintPending(); } catch (error) { say(`Pending ENS state unavailable: ${error.message}`); } }
    }
  }
  const walletChanged = () => { if (!busy) { review = null; at('[data-tree-review]').replaceChildren(); say('Wallet changed. Select the name again to check control.'); } };
  win.addEventListener('decentcanopy:wallet-change', walletChanged);
  dialog.addEventListener('input', event => {
    if (!event.target.matches('[data-tree-field]')) return;
    review = null; at('[data-tree-review]').replaceChildren();
  });
  dialog.addEventListener('submit', event => event.preventDefault());
  dialog.addEventListener('click', event => {
    const node = event.target.closest('[data-tree-node]')?.dataset.treeNode;
    if (node) { void run(() => select(nodes.get(node))); return; }
    const home = event.target.closest('[data-tree-home]')?.dataset.treeHome;
    if (home && !busy) {
      dialog.close();
      win.CanopyEnsHome.open({ wallet, entries, focusKey: home, onLinked: (key, name) => win.DecentCreators?.linkProjectEns?.(key, name) });
      return;
    }
    const kind = event.target.closest('[data-tree-action]')?.dataset.treeAction;
    if (kind === 'close') { if (!busy) dialog.close(); return; }
    if (kind) void run(() => action(kind));
  });
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', async () => {
    win.removeEventListener('decentcanopy:wallet-change', walletChanged); dialog.remove();
    if (returnChain && await win.ethereum.request({ method: 'eth_chainId' }).catch(() => '') === '0x1')
      await switchInjectedChain(returnChain, win.ethereum).catch(error => console.warn('[ENS tree] Return to the previous network in your wallet.', error));
  }, { once: true });
  await run(async () => {
    endpoint = win.sessionStorage.getItem(endpointKey) || '';
    at('[data-tree-field=indexer]').value = endpoint;
    projects = await projectTreeEntries(win, { wallet, entries, focusKey, agencyTree });
    for (const p of projects) for (const name of p.names) {
      addNode(p, name, name);
      const stored = JSON.parse(win.localStorage.getItem(storedNamesKey(name)) || '[]');
      if (!Array.isArray(stored) || stored.length > 2000) throw Error('Saved ENS name hints need review.');
      for (const child of stored) addNode(p, name, child);
    }
    if (projects.some(p => p.names.some(name => name.endsWith('.decentagency.eth')))) {
      const response = await win.fetch('data/agency-ens-directory.json', { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw Error(`Known Agency contract catalog unavailable (HTTP ${response.status}).`);
      directory = validateDirectory(await response.json());
      for (const p of projects) for (const project of p.names) for (const row of directory.contracts.filter(c => c.project === project))
        addNode(p, project, row.name, { proposal: row });
    }
    if (agencyTree && !focusKey && directory) {
      const root = { kind: 'project', key: 'agency:directory', title: 'Agency directory · finish last', names: [DIRECTORY_ROOT], fields: {} };
      projects.push(root); addNode(root, DIRECTORY_ROOT, DIRECTORY_ROOT);
    }
    paintNames();
    const first = nodes.values().next().value;
    if (first) await select(first);
    else say('Give a published project an ENS home to start its tree.');
  });
  return dialog;
}
