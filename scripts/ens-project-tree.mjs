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
  if (!control.resolver) return { ...control, address: '0x', records: {} };
  const resolver = new eth.Contract(control.resolver, TREE_ABI, provider);
  const [address, values] = await Promise.all([resolver.addr(control.node, BASE_COIN),
    Promise.all(TREE_TEXTS.map(key => resolver.text(control.node, key)))]);
  check(address === '0x' || ADDRESS.test(address), 'The Base ENS address has an unsupported format.');
  return { ...control, address: lower(address), records: Object.fromEntries(TREE_TEXTS.map((key, i) => [key, values[i]])) };
}

// One necessary wallet transaction at a time: missing parents first, then one resolver multicall.
export async function prepareTreeStep(eth, requests, account, { provider, base = work => withBase(eth, work) }) {
  check(ADDRESS.test(account), 'Connect the ENS owner or record delegate wallet.');
  check(requests.length > 0 && requests.length <= 64 && requests.every(row => row.project === requests[0].project),
    'Review one project at a time, with at most 64 names.');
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
    const wanted = { ...row.records };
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
  const group = [...groups].find(([, calls]) => calls.length);
  if (!group) return { kind: 'done', changes: [] };
  return { kind: 'records', changes: changes.filter(change => change.resolver === group[0]),
    tx: { to: group[0], data: iface.encodeFunctionData('multicall', [group[1]]) } };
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
