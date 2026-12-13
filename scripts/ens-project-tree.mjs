import { checkSubname, ensNameControl, subnameTransaction, validEnsName } from './canopy-ens-home.mjs';
import { ENS_MAINNET } from './vendor/busking/ens-name-gift.mjs';
import { withBase } from './creator-history-reader.mjs';
import { parseEditions, formatEditions, SUPPORTER_EDITIONS, MAX_BYTES } from './supporter-ens-lists.mjs';
import { DIRECTORY_KEY, DIRECTORY_ROOT, REVIEWED_DIRECTORY, directoryGateway, loadDirectoryDocument, readAgencyTree, validateDirectory } from './agency-ens-directory.mjs';
import { PROJECT_ART_RECORD, projectArtUri } from './vendor/busking/project-art.mjs';

export const BASE_COIN = 0x80000000 + 8453;
export const TREE_TEXTS = ['display', 'description', 'avatar', 'header', 'url', 'com.github',
  'eth.decentagency.project', 'eth.decentagency.version', 'eth.decentagency.current', SUPPORTER_EDITIONS, DIRECTORY_KEY, PROJECT_ART_RECORD];
export const TREE_ABI = [
  'function addr(bytes32,uint256) view returns(bytes)',
  'function text(bytes32,string) view returns(string)',
  'function setAddr(bytes32,uint256,bytes)',
  'function setText(bytes32,string,string)',
  'function multicall(bytes[]) returns(bytes[])',
];
const ADDRESS = /^0x[0-9a-f]{40}$/i, HASH = /^0x[0-9a-f]{64}$/;
const lower = value => String(value || '').toLowerCase();
const check = (ok, message) => { if (!ok) throw Error(message); };
export const withinProject = (name, project) => typeof name === 'string' && typeof project === 'string' && (name === project || name.endsWith(`.${project}`));

export function scopedProjects(entries, focusKey = '') {
  const projects = entries.filter(entry => entry.kind === 'project' && (!focusKey || entry.key === focusKey));
  check(!focusKey || projects.length === 1, 'This project is no longer in the signed profile. Reopen its panel.');
  return projects.map(entry => ({ ...entry, names: [...new Set([entry.ens, ...(entry.names || [])].filter(validEnsName))] }));
}

export function versionLabel(version) {
  check(typeof version === 'string' && /^v?\d+(?:\.\d+){0,2}(?:-[a-z0-9]+(?:[.-][a-z0-9]+)*)?$/.test(version),
    'Use a release version such as v2 or v0.2.0 (optional prerelease suffix).');
  const label = `v${version.replace(/^v/, '').replaceAll('.', '-')}`;
  check(label.length <= 63, 'The version label exceeds 63 characters.');
  return label;
}

export function indexerEndpoint(value) {
  const url = new URL(value);
  check(url.protocol === 'https:' && !url.username && !url.password && !url.hash,
    'Use an HTTPS ENS subgraph endpoint without a login or fragment.');
  return url.href;
}

// Discovery is a hint, never ownership evidence. Hashes bind every returned row to the requested parent.
export async function indexedChildren(eth, endpoint, parent, cursor = '', fetcher = fetch) {
  check(HASH.test(parent.node) && (!cursor || HASH.test(cursor)), 'Invalid ENS discovery cursor.');
  const query = `query($parent:String!,$after:ID!){
    _meta{block{number} hasIndexingErrors}
    domains(first:50,orderBy:id,orderDirection:asc,where:{parent:$parent,id_gt:$after}){
      id labelName labelhash parent{id}
    }
  }`;
  let response;
  try {
    response = await fetcher(indexerEndpoint(endpoint), { method: 'POST', credentials: 'omit', redirect: 'error',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, variables: { parent: parent.node, after: cursor } }),
      signal: AbortSignal.timeout(15000) });
  } catch { throw Error('ENS child discovery is unavailable. Check your endpoint and connection; known names are still shown.'); }
  check(response.ok, `ENS child discovery returned HTTP ${response.status}.`);
  const text = await response.text();
  check(text.length <= 131072, 'ENS child index response is too large.');
  let result;
  try { result = JSON.parse(text); } catch { throw Error('ENS child index did not return JSON.'); }
  const data = result.data;
  check(!result.errors?.length && !data?._meta?.hasIndexingErrors &&
    Number.isSafeInteger(data?._meta?.block?.number) && data._meta.block.number > 0 &&
    Array.isArray(data.domains) && data.domains.length <= 50, 'ENS child index is unavailable or returned an incomplete response.');
  let previous = cursor;
  const children = data.domains.map(row => {
    check(HASH.test(row.id) && HASH.test(row.labelhash) && row.parent?.id === parent.node && row.id > previous &&
      eth.keccak256(eth.concat([parent.node, row.labelhash])) === row.id, 'ENS child index returned a mismatched name or cursor.');
    previous = row.id;
    let name = '', label = row.labelName;
    if (label) {
      check(typeof label === 'string' && !label.includes('.') && eth.id(label) === row.labelhash, 'ENS child label does not match its hash.');
      try {
        const candidate = `${label}.${parent.name}`;
        if (parent.name && eth.namehash(candidate) === row.id) name = candidate;
      } catch { /* Unnormalizable or unknown labels remain visible as hashes, not editable names. */ }
    }
    return { name, node: row.id, parent: parent.node, label: label || `[${row.labelhash.slice(2)}]`, indexed: true };
  });
  return { children, block: data._meta.block.number, more: children.length === 50, cursor: children.at(-1)?.node || cursor };
}

function textRecords(fields, project) {
  const records = { 'eth.decentagency.project': project };
  for (const [key, value] of Object.entries(fields || {})) {
    check(TREE_TEXTS.includes(key) && typeof value === 'string' && value.length <= 4096, 'Unsupported or oversized ENS record.');
    if (!value.trim()) continue;
    if (['avatar', 'header', 'url'].includes(key)) {
      const uri = new URL(value);
      check(['https:', 'ipfs:'].includes(uri.protocol) && !uri.username && !uri.password, 'Use public HTTPS or IPFS identity links.');
    }
    if (key === 'com.github') check(/^[\w.-]+\/[\w.-]+$/.test(value), 'Use owner/repository for the GitHub record.');
    if (key === DIRECTORY_KEY) { check(project === DIRECTORY_ROOT, 'The Agency directory belongs on its root.'); directoryGateway(value); }
    records[key] = key === PROJECT_ART_RECORD ? projectArtUri(value, { ipfsOnly: true }) : value;
  }
  return records;
}

export function contractRequest(project, parent, label, address, fields = {}) {
  check(validEnsName(project) && withinProject(parent, project), 'The child must stay inside this project.');
  const { name } = checkSubname(label, parent);
  check(ADDRESS.test(address) && !/^0x0{40}$/i.test(address), 'Enter the deployed Base contract address.');
  return { project, name, address: lower(address), records: textRecords(fields, project) };
}

export function catalogRequests(directory, project) {
  validateDirectory(directory);
  const rows = directory.contracts.filter(row => row.project === project);
  check(rows.length > 0, 'No approved contract identities in this project.');
  return rows.sort((a, b) => a.name.split('.').length - b.name.split('.').length).map(row =>
    contractRequest(project, row.parent, row.name.split('.')[0], row.address,
      Object.fromEntries(Object.entries({ display: row.display, description: row.description, avatar: row.avatar,
        header: row.header, url: row.url, 'com.github': row.repository }).filter(([, value]) => value !== undefined && value !== ''))));
}

export async function directoryRequest(eth, directory, provider, fetcher = fetch) {
  check(BigInt(await provider.send('eth_chainId', [])) === 1n, 'ENS reads must use Ethereum mainnet.');
  const pinned = await loadDirectoryDocument(REVIEWED_DIRECTORY.uri, fetcher);
  check(eth.sha256(pinned.bytes) === REVIEWED_DIRECTORY.sha256 &&
    JSON.stringify(pinned.directory) === JSON.stringify(directory), 'The approved directory bytes do not match. Pin and verify the updated catalog first.');
  const requests = [...new Set(directory.contracts.map(row => row.project))].flatMap(project => catalogRequests(directory, project));
  const tree = await readAgencyTree(requests.map(row => ({ ...row, group: 'current' })), eth, provider,
    new Map(requests.map(row => [row.name, row.records])));
  check(!tree.unavailable, 'Some Agency identities could not be read. No directory update was prepared.');
  check(!tree.pending, `Finish ${tree.pending} contract identities before publishing the directory: ${tree.items.find(row => row.state !== 'Verified')?.name || ''}`);
  return { project: DIRECTORY_ROOT, name: DIRECTORY_ROOT, records: { [DIRECTORY_KEY]: REVIEWED_DIRECTORY.uri } };
}

export function addEdition(live, collection, tokenId) {
  const groups = parseEditions(live);
  check(groups && groups.every(group => group.ids.every(id => Number.isSafeInteger(id) && id >= 0)),
    'Existing edition text cannot be safely merged. Review it in ENS Manager; nothing will be replaced.');
  check(ADDRESS.test(collection) && /^(0|[1-9]\d*)$/.test(String(tokenId)) && Number.isSafeInteger(Number(tokenId)),
    'This edition cannot be represented by the supported ENS list format.');
  const asset = `eip155:8453/erc1155:${lower(collection)}`, id = Number(tokenId);
  const mine = groups.find(group => group.asset === asset);
  if (mine) mine.ids = [...new Set([...mine.ids, id])].sort((a, b) => a - b);
  else groups.push({ asset, ids: [id] });
  const result = formatEditions(groups);
  check(new TextEncoder().encode(result).length <= MAX_BYTES, 'The ENS edition list is full. No existing editions will be removed.');
  return result;
}

export function editionRequests(project, version, edition, fields = {}) {
  const identity = fields.display || `${project} Supporter`;
  const role = contractRequest(project, project, 'supporter', edition.collection, { ...fields, display: identity });
  const child = contractRequest(project, role.name, versionLabel(version), edition.collection,
    { ...fields, display: `${identity} ${version}`, 'eth.decentagency.version': version });
  role.records['eth.decentagency.current'] = child.name;
  role.records['eth.decentagency.version'] = version;
  const projectRecords = { project, name: project, records: fields[PROJECT_ART_RECORD]
    ? { [PROJECT_ART_RECORD]: projectArtUri(fields[PROJECT_ART_RECORD], { ipfsOnly: true }) } : {} };
  return [role, child, projectRecords].map(row => ({ ...row, edition: { collection: edition.collection, tokenId: edition.tokenId } }));
}

export async function verifiedEdition(eth, edition, base = work => withBase(eth, work)) {
  check(ADDRESS.test(edition?.collection) && /^(0|[1-9]\d{0,77})$/.test(String(edition?.tokenId)) &&
    HASH.test(edition?.mintHash), 'A Base collection, token ID and confirmed mint receipt are required.');
  const abi = ['function uri(uint256) view returns(string)',
    'event TransferSingle(address indexed operator,address indexed from,address indexed to,uint256 id,uint256 value)',
    'event TransferBatch(address indexed operator,address indexed from,address indexed to,uint256[] ids,uint256[] values)'];
  return base(async provider => {
    const [receipt, head, uri, code] = await Promise.all([provider.getTransactionReceipt(edition.mintHash),
      provider.getBlockNumber(), new eth.Contract(edition.collection, abi, provider).uri(edition.tokenId), provider.getCode(edition.collection)]);
    check(receipt && Number(receipt.status) === 1 && lower(receipt.hash) === edition.mintHash &&
      head - receipt.blockNumber + 1 >= (edition.confirmations || 1), 'The Base mint receipt is not confirmed yet.');
    check(code !== '0x' && uri && (!edition.metadataURI || uri === edition.metadataURI), 'The Base collection or mint metadata no longer matches.');
    const iface = new eth.Interface(abi);
    let minted = 0n;
    for (const log of receipt.logs) {
      if (lower(log.address) !== lower(edition.collection) ||
        !['TransferSingle', 'TransferBatch'].some(event => iface.getEvent(event).topicHash === log.topics[0])) continue;
      const event = iface.parseLog(log);
      if (event.args.from !== eth.ZeroAddress || event.args.to === eth.ZeroAddress) continue;
      if (event.name === 'TransferSingle' && event.args.id === BigInt(edition.tokenId)) minted += event.args.value;
      if (event.name === 'TransferBatch') event.args[3].forEach((id, i) => { if (id === BigInt(edition.tokenId)) minted += event.args[4][i]; });
    }
    check(minted > 0n, 'The receipt does not mint this Supporter edition.');
    return { ...edition, metadataURI: uri, minted: String(minted), block: receipt.blockNumber };
  });
}

export async function readTreeName(eth, name, account, provider) {
  const control = await ensNameControl(name, account, { ethers: eth, provider });
  return readTreeRecords(eth, control, provider);
}

async function readTreeRecords(eth, control, provider) {
  if (!control.resolver) return { ...control, address: '0x', records: {} };
  const resolver = new eth.Contract(control.resolver, TREE_ABI, provider);
  const [address, values] = await Promise.all([resolver.addr(control.node, BASE_COIN),
    Promise.all(TREE_TEXTS.map(key => resolver.text(control.node, key)))]);
  check(address === '0x' || ADDRESS.test(address), 'The Base ENS address has an unsupported format.');
  return { ...control, address: lower(address), records: Object.fromEntries(TREE_TEXTS.map((key, i) => [key, values[i]])) };
}

async function treeRequestStates(eth, requests, account, { provider, base = work => withBase(eth, work) }) {
  check(ADDRESS.test(account), 'Connect the ENS owner or record delegate wallet.');
  check(Array.isArray(requests) && requests.length > 0 && requests.length <= 64, 'Select between 1 and 64 ENS names.');
  check(BigInt(await provider.send('eth_chainId', [])) === 1n, 'ENS reads must use Ethereum mainnet.');
  check(new Set(requests.map(row => row.name)).size === requests.length, 'Duplicate ENS changes.');
  for (const row of requests) {
    check(validEnsName(row.project) && validEnsName(row.name) && withinProject(row.name, row.project), 'ENS change is outside this project.');
    check(row.name !== row.project || !row.address, 'A Supporter update must not change the project payment address.');
    textRecords(row.records, row.project);
  }
  const addresses = [...new Set(requests.map(row => row.address).filter(Boolean))];
  if (addresses.length) await base(async p => {
    for (const address of addresses) check(ADDRESS.test(address) && /^0x(?:[a-f0-9]{2})+$/i.test(await p.getCode(address)), 'No deployed contract bytecode confirmed on Base.');
  });
  const states = await Promise.all(requests.map(row => readTreeName(eth, row.name, account, provider)));
  for (let i = 0; i < requests.length; i++) {
    const current = states[i];
    check(current.owner ? current.editsRecords && current.resolver : requests[i].name !== requests[i].project && !current.resolver,
      `This wallet cannot manage ${requests[i].name}. Create the project home or check its owner and resolver first.`);
  }
  return states;
}

function recordCalls(eth, row, current, groups, changes) {
  const iface = new eth.Interface(TREE_ABI), wanted = { ...row.records };
  if (row.edition) wanted[SUPPORTER_EDITIONS] = addEdition(current.records[SUPPORTER_EDITIONS], row.edition.collection, row.edition.tokenId);
  const calls = groups.get(current.resolver) || [];
  if (row.address && row.address !== current.address) {
    changes.push({ name: row.name, resolver: current.resolver, key: 'Base address', current: current.address, value: row.address });
    calls.push(iface.encodeFunctionData('setAddr', [current.node, BASE_COIN, row.address]));
  }
  for (const [key, value] of Object.entries(wanted)) if (value && value !== (current.records[key] || '')) {
    changes.push({ name: row.name, resolver: current.resolver, key, current: current.records[key] || '', value });
    calls.push(iface.encodeFunctionData('setText', [current.node, key, value]));
  }
  groups.set(current.resolver, calls);
}

// One necessary wallet transaction at a time: missing parents first, then one resolver multicall.
export async function prepareTreeStep(eth, requests, account, options) {
  check(requests.length > 0 && requests.length <= 64 && requests.every(row => row.project === requests[0].project),
    'Review one project at a time, with at most 64 names.');
  const states = await treeRequestStates(eth, requests, account, options), { provider } = options;
  const iface = new eth.Interface(TREE_ABI), groups = new Map(), changes = [];
  for (let i = 0; i < requests.length; i++) {
    const row = requests[i], current = states[i];
    if (!current.owner) {
      check(row.name !== row.project, 'Create or link the project ENS home first.');
      check(!current.resolver, 'This unowned name already has a resolver. Review it in ENS Manager.');
      const parent = await ensNameControl(row.name.split('.').slice(1).join('.'), account, { ethers: eth, provider });
      check(parent.controls, 'Only the live parent owner can create this child; a record delegate cannot.');
      return { kind: 'create', name: row.name, changes: [{ name: row.name, key: 'owner', current: '', value: lower(account) }],
        tx: subnameTransaction(eth, parent, row.name.split('.')[0], account) };
    }
    check(current.editsRecords && current.resolver, `This wallet cannot save records on ${row.name}.`);
    recordCalls(eth, row, current, groups, changes);
  }
  const group = [...groups].find(([, calls]) => calls.length);
  if (!group) return { kind: 'done', changes: [] };
  return { kind: 'records', changes: changes.filter(change => change.resolver === group[0]),
    tx: { to: group[0], data: iface.encodeFunctionData('multicall', [group[1]]) } };
}

export const ETH_TRANSACTION_GAS_LIMIT = 16777216n;

export async function prepareTreeBatch(eth, requests, account, options) {
  check(!requests.some(row => DIRECTORY_KEY in row.records), 'Publish the verified Agency directory separately, after all identity batches.');
  const states = await treeRequestStates(eth, requests, account, options);
  const live = new Map(requests.map((row, i) => [row.name, states[i]])), planned = new Map();
  const calls = [], changes = [], names = [], groups = new Map();
  async function ensureName(name, project) {
    if (planned.has(name)) return planned.get(name);
    let current = live.get(name);
    if (!current) {
      current = await ensNameControl(name, account, { ethers: eth, provider: options.provider });
      live.set(name, current);
    }
    if (current.owner) return current;
    check(name !== project, 'Create or link the project ENS home first.');
    check(!current.resolver, 'This unowned name already has a resolver. Review it in ENS Manager.');
    const parent = await ensureName(name.split('.').slice(1).join('.'), project);
    check(parent.controls, 'Only the live parent owner can create this child; a record delegate cannot.');
    check(names.length < 64, 'Too many missing parent names. Split the selection into smaller batches.');
    calls.push({ ...subnameTransaction(eth, parent, name.split('.')[0], account), value: '0x0' });
    changes.push({ name, key: 'owner', current: '', value: lower(account), wrapped: parent.wrapped });
    names.push({ name, project });
    // Resolver storage can survive an earlier registration. Read it even when the registry has no resolver.
    const future = await readTreeRecords(eth, { ...current, wrapped: parent.wrapped, owner: lower(account),
      resolver: ENS_MAINNET.publicResolver, controls: true, editsRecords: true }, options.provider);
    planned.set(name, future);
    return future;
  }
  for (const row of requests) await ensureName(row.name, row.project);
  for (let i = 0; i < requests.length; i++) recordCalls(eth, requests[i], planned.get(requests[i].name) || states[i], groups, changes);
  const iface = new eth.Interface(TREE_ABI);
  for (const [to, records] of groups) if (records.length)
    calls.push({ to, data: iface.encodeFunctionData('multicall', [records]), value: '0x0' });
  const authority = [...live].sort(([a], [b]) => a.localeCompare(b)).map(([name, state]) =>
    ({ name, owner: state.owner, resolver: state.resolver, wrapped: state.wrapped, controls: state.controls, editsRecords: state.editsRecords }));
  return { kind: calls.length ? 'batch' : 'done', calls, changes, names, authority };
}

export async function treeBatchCapability(injected, account) {
  check(typeof injected?.request === 'function' && ADDRESS.test(account), 'Connect the ENS wallet before checking batch support.');
  let capabilities;
  try { capabilities = await injected.request({ method: 'wallet_getCapabilities', params: [account, ['0x1']] }); }
  catch (error) {
    if ([-32601, 4200].includes(Number(error.code))) return 'unavailable';
    throw error;
  }
  const status = capabilities?.['0x1']?.atomic?.status;
  check(status === undefined || ['supported', 'ready', 'unsupported'].includes(status), 'The wallet returned an unknown Ethereum batch capability.');
  return status || 'unavailable';
}

export async function checkedTreeTransaction(entry, hash, provider) {
  check(/^0x[0-9a-fA-F]{64}$/.test(hash), 'Enter the Ethereum transaction hash from your wallet.');
  const [tx, receipt] = await Promise.all([provider.getTransaction(hash), provider.getTransactionReceipt(hash)]);
  check(tx && receipt, 'Receipt is still unavailable. The pending request was retained.');
  check(receipt.status != null && [0, 1].includes(Number(receipt.status)) &&
    Number.isSafeInteger(receipt.blockNumber) && receipt.blockNumber > 0 &&
    lower(receipt.hash) === lower(hash) && lower(tx.hash) === lower(hash),
  'The Ethereum receipt could not be verified. The pending request was retained.');
  check(lower(tx.from) === entry.account && lower(tx.to) === lower(entry.tx.to) &&
    lower(tx.data) === lower(entry.tx.data) && tx.value === 0n && BigInt(tx.chainId) === 1n,
  'That receipt does not match this ENS request.');
  return receipt;
}

const BATCH_EVENTS = [
  'event NewOwner(bytes32 indexed node,bytes32 indexed label,address owner)',
  'event NameWrapped(bytes32 indexed node,bytes name,address owner,uint32 fuses,uint64 expiry)',
  'event AddressChanged(bytes32 indexed node,uint256 coinType,bytes newAddress)',
  'event TextChanged(bytes32 indexed node,string indexed indexedKey,string key,string value)',
];

export async function checkedTreeBatch(eth, entry, result, provider) {
  check(result?.id === entry.id && /^0x[0-9a-f]+$/i.test(result?.chainId) && BigInt(result.chainId) === 1n,
    'The wallet batch identifier or chain does not match. The pending request was retained.');
  check(BigInt(await provider.send('eth_chainId', [])) === 1n, 'ENS receipt reads must use Ethereum mainnet.');
  if (result.status === 100) return 'pending';
  if (result.status === 400) {
    check(!result.receipts?.length, 'The wallet reported an offchain failure with receipts. Check its activity; the pending request was retained.');
    return 'failed';
  }
  check(result.atomic === true && [200, 500].includes(result.status),
    'The wallet did not confirm a complete atomic outcome. Do not resend; inspect its activity and check this batch again.');
  check(Array.isArray(result.receipts) && result.receipts.length > 0 && result.receipts.length <= entry.calls.length &&
    new Set(result.receipts.map(row => lower(row.transactionHash))).size === result.receipts.length,
  'The wallet batch receipts are incomplete. The pending request was retained.');
  const logs = [], canonicalLogs = [];
  for (const row of result.receipts) {
    check(/^0x[0-9a-f]{64}$/i.test(row.transactionHash) && /^0x[0-9a-f]{64}$/i.test(row.blockHash) &&
      /^0x[0-9a-f]+$/i.test(row.blockNumber) && BigInt(row.blockNumber) > 0n &&
      ['0x0', '0x1'].includes(row.status) && Array.isArray(row.logs), 'A wallet receipt is malformed. The pending request was retained.');
    const receipt = await provider.getTransactionReceipt(row.transactionHash);
    check(receipt && lower(receipt.hash) === lower(row.transactionHash) && lower(receipt.blockHash) === lower(row.blockHash) &&
      BigInt(receipt.blockNumber) === BigInt(row.blockNumber) && [0, 1].includes(receipt.status) && Array.isArray(receipt.logs),
    'A batch receipt is unavailable or differs from Ethereum. The pending request was retained.');
    if (result.status === 200) check(row.status === '0x1' && receipt.status === 1, 'A batch transaction reverted. The pending request was retained.');
    const fingerprint = log => JSON.stringify([lower(log.address), lower(log.data), log.topics?.map(lower)]);
    const available = receipt.logs.map(fingerprint);
    for (const log of row.logs) {
      const index = available.indexOf(fingerprint(log));
      check(index >= 0, 'Wallet batch logs do not match Ethereum. The pending request was retained.');
      available.splice(index, 1); logs.push(log);
    }
    canonicalLogs.push(...receipt.logs);
  }
  const iface = new eth.Interface(BATCH_EVENTS);
  function matches(change, source) {
    const node = eth.namehash(change.name);
    return source.some(log => {
      const emitter = change.key === 'owner' ? change.wrapped ? ENS_MAINNET.nameWrapper : ENS_MAINNET.registry : change.resolver;
      if (lower(log.address) !== lower(emitter)) return false;
      const event = iface.parseLog(log);
      if (!event) return false;
      const args = event.args;
      if (change.key === 'owner') return change.wrapped ?
        event.name === 'NameWrapped' && args.node === node && lower(args.owner) === change.value :
        event.name === 'NewOwner' && args.node === eth.namehash(change.name.split('.').slice(1).join('.')) &&
          args.label === eth.id(change.name.split('.')[0]) && lower(args.owner) === change.value;
      if (change.key === 'Base address') return event.name === 'AddressChanged' && args.node === node &&
        args.coinType === BigInt(BASE_COIN) && lower(args.newAddress) === change.value;
      return event.name === 'TextChanged' && args.node === node && args.key === change.key && args.value === change.value;
    });
  }
  check(entry.changes.length > 0, 'The saved batch has no reviewed changes.');
  if (result.status === 500) {
    check(!entry.changes.some(change => matches(change, canonicalLogs)),
      'The reported failure conflicts with ENS events. The pending request was retained.');
    return 'reverted';
  }
  check(entry.changes.every(change => matches(change, logs)),
    'Ethereum events do not confirm every reviewed ENS change. The pending request was retained.');
  return 'confirmed';
}

export function releaseTreeLink(search) {
  const params = new URLSearchParams(search);
  if (params.get('ens-tree') !== 'project') return null;
  const name = params.get('ens-name');
  check(validEnsName(name), 'The ENS tree link needs a valid project name.');
  const version = params.get('ens-version') || '';
  check(version.length <= 128 && !/[\u0000-\u001f]/.test(version), 'Invalid release version.');
  const tokenId = params.get('ens-token');
  let edition;
  if (tokenId !== null) {
    edition = { collection: params.get('ens-collection'), tokenId, mintHash: lower(params.get('ens-mint')),
      metadataURI: params.get('ens-metadata'), confirmations: 12 };
    check(ADDRESS.test(edition.collection) && /^(0|[1-9]\d{0,77})$/.test(tokenId) && HASH.test(edition.mintHash) &&
      /^ipfs:\/\/(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|baf[a-z2-7]{20,100})$/.test(edition.metadataURI), 'Incomplete confirmed-edition review link.');
  }
  const repo = params.get('ens-repo') || '';
  check(!repo || /^[\w.-]+\/[\w.-]+$/.test(repo), 'Invalid release repository.');
  const assets = params.get('ens-assets');
  return { name, version, edition, repo, ...(assets ? { assets: projectArtUri(assets, { ipfsOnly: true }) } : {}) };
}
