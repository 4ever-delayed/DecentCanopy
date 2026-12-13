import { ENS_MAINNET } from './vendor/busking/ens-name-gift.mjs';

export const DIRECTORY_KEY = 'eth.decentagency.directory';
export const DIRECTORY_ROOT = 'decentagency.eth';
export const REVIEWED_DIRECTORY = Object.freeze({
  uri: 'ipfs://bafybeiao2usk2s7arkzur6n7miing4cnxvkqcauo726i2om6apilz2tbeq/data/agency-ens-directory.json',
  sha256: '0xcc325502fdbda0fe36b88c579ec7c88d9d4c9da51fe878f3b2a0d33e0709c3d2',
});
const NAME = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+decentagency\.eth$/;
const ADDRESS = /^0x[0-9a-f]{40}$/;
const REPO = /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i;
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max;
function check(ok, message) { if (!ok) throw Error(`ENS directory: ${message}`); }
function publicUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}
export function directoryGateway(uri) {
  check(/^ipfs:\/\/b[a-z2-7]{20,100}(?:\/data\/agency-ens-directory\.json)?$/.test(uri), 'expected an IPFS CIDv1 directory document');
  return `https://gateway.pinata.cloud/ipfs/${uri.slice(7)}`;
}
export function validateDirectory(value) {
  check(value?.format === 'decent-ens-directory' && value.version === 1 && value.namespace === DIRECTORY_ROOT &&
    value.chainId === 8453 && Number.isFinite(Date.parse(value.generatedAt)), 'unsupported schema, namespace or chain');
  check(Array.isArray(value.projects) && value.projects.length <= 256 &&
    Array.isArray(value.contracts) && value.contracts.length <= 512, 'invalid entry lists');
  const projects = new Set(), names = new Set(), addresses = new Set();
  const contractNames = new Set(value.contracts.map(entry => entry?.name));
  for (const project of value.projects) {
    check(NAME.test(project.name) && project.name.length <= 255 && !projects.has(project.name) &&
      text(project.display, 120) && text(project.projectId, 100), 'invalid or duplicate project');
    projects.add(project.name);
  }
  for (const entry of value.contracts) {
    check(NAME.test(entry.name) && entry.name.length <= 255 && !names.has(entry.name) && !projects.has(entry.name) &&
      ADDRESS.test(entry.address) && !/^0x0{40}$/.test(entry.address) && !addresses.has(entry.address), 'invalid or duplicate contract');
    check(projects.has(entry.project) && entry.name.endsWith(`.${entry.project}`) &&
      (projects.has(entry.parent) || contractNames.has(entry.parent)) &&
      entry.parent === entry.name.split('.').slice(1).join('.'), 'unknown project or name parent');
    check(text(entry.display, 120) && text(entry.description, 1200) && REPO.test(entry.repository), 'invalid contract identity');
    check(Array.isArray(entry.connections) && entry.connections.length <= 256 && entry.connections.every(connection =>
      projects.has(connection.project) && ['deployment', 'use', 'edition'].includes(connection.kind) && publicUrl(connection.source)), 'invalid project connections');
    check(Array.isArray(entry.sources) && entry.sources.length > 0 && entry.sources.length <= 256 &&
      entry.sources.every(source => REPO.test(source.repo) && publicUrl(source.url)), 'invalid source references');
    names.add(entry.name); addresses.add(entry.address);
  }
  return value;
}
export function contractIdentity(directory, name, address) {
  const entry = directory.contracts.find(row => row.name === name);
  if (!entry) return null;
  check(entry.address === address.toLowerCase(), 'published address differs from the app catalog');
  return entry;
}

// Fixed-block batches for toolbar badges and the optional full identity publication gate.
export async function readAgencyTree(rows, eth, provider, identities = new Map()) {
  const list = [...rows].filter(row => row.group === 'current');
  const multi = new eth.Contract('0xcA11bde05977b3631167028862bE2a173976CA11',
    ['function aggregate3((address,bool,bytes)[]) view returns((bool,bytes)[])'], provider);
  const iface = new eth.Interface(['function addr(bytes32,uint256) view returns(bytes)',
    'function resolver(bytes32) view returns(address)', 'function owner(bytes32) view returns(address)',
    'function text(bytes32,string) view returns(string)']);
  const blockTag = await provider.getBlockNumber();
  const batch = async specs => {
    if (!specs.length) return [];
    const result = await multi.aggregate3(specs.map(([to, fn, args]) => [to, true, iface.encodeFunctionData(fn, args)]), { blockTag });
    return result.map(([ok, bytes], i) => {
      if (!ok || bytes === '0x') return null;
      const value = iface.decodeFunctionResult(specs[i][1], bytes)[0];
      return specs[i][1] === 'text' ? value : value.toLowerCase();
    });
  };
  const nodes = list.map(row => eth.namehash(row.name));
  const registry = await batch(nodes.flatMap(node => ['owner', 'resolver'].map(fn => [ENS_MAINNET.registry, fn, [node]])));
  const resolverFor = i => registry[2 * i + 1] && registry[2 * i + 1] !== eth.ZeroAddress ? registry[2 * i + 1] : ENS_MAINNET.publicResolver;
  const records = await batch(nodes.map((node, i) => [resolverFor(i), 'addr', [node, 0x80000000 + 8453]]));
  const texts = list.flatMap((row, i) => Object.entries(identities.get(row.name) || {}).map(([key, value]) => ({ i, key, value })));
  const liveTexts = await batch(texts.map(({ i, key }) => [resolverFor(i), 'text', [nodes[i], key]]));
  const items = list.map((row, i) => {
    const owner = registry[2 * i], resolver = registry[2 * i + 1], record = records[i];
    let state = !owner || !resolver || record === null ? 'Unavailable'
      : record !== '0x' && record !== row.address ? 'Conflicting Base record'
      : owner === eth.ZeroAddress && resolver === eth.ZeroAddress ? 'Create name'
      : owner === eth.ZeroAddress || resolver === eth.ZeroAddress ? 'Review ownership or resolver'
      : record === row.address ? 'Verified' : 'Set Base address';
    if (state === 'Verified') {
      const indices = texts.flatMap((text, j) => text.i === i ? [j] : []);
      if (indices.some(j => liveTexts[j] === null)) state = 'Unavailable';
      else if (indices.some(j => liveTexts[j] !== texts[j].value)) state = 'Update identity records';
    }
    return { ...row, state };
  });
  return { items, pending: items.filter(row => row.state !== 'Verified' && row.state !== 'Unavailable').length,
    unavailable: items.filter(row => row.state === 'Unavailable').length };
}

export async function readEnsDirectory(eth, provider, fetchImpl = fetch) {
  check(BigInt(await provider.send('eth_chainId', [])) === 1n, 'Ethereum mainnet is required');
  const node = eth.namehash(DIRECTORY_ROOT);
  const registry = new eth.Contract(ENS_MAINNET.registry, ['function resolver(bytes32) view returns(address)'], provider);
  const address = await registry.resolver(node);
  check(address !== eth.ZeroAddress, 'root resolver unavailable');
  const resolver = new eth.Contract(address, ['function text(bytes32,string) view returns(string)'], provider);
  const uri = await resolver.text(node, DIRECTORY_KEY);
  if (!uri) return { state: 'unpublished' };
  const { gateway, directory } = await loadDirectoryDocument(uri, fetchImpl);
  return { state: 'published', uri, gateway, directory };
}

export async function loadDirectoryDocument(uri, fetchImpl = fetch) {
  const gateway = directoryGateway(uri);
  const response = await fetchImpl(gateway, { signal: AbortSignal.timeout(10000), credentials: 'omit', redirect: 'error' });
  check(response.ok, `IPFS HTTP ${response.status}`);
  const reader = response.body.getReader(), chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      check(size <= 524288, 'document exceeds 512 KiB');
      chunks.push(value);
    }
  } catch (error) { await reader.cancel(); throw error; }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  const directory = validateDirectory(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  return { bytes, gateway, directory };
}

export function renderContractDirectory(target, result, name, address) {
  target.replaceChildren();
  const note = target.ownerDocument.createElement('small');
  target.append(note);
  if (result.state === 'unpublished') { note.textContent = 'Agency identity directory not published on ENS yet.'; return; }
  const entry = contractIdentity(result.directory, name, address);
  if (!entry) { note.textContent = 'This name is not in the published Agency directory.'; return; }
  const doc = target.ownerDocument, description = doc.createElement('p'), links = doc.createElement('nav');
  description.textContent = entry.description;
  links.setAttribute('aria-label', 'Contract identity and source references');
  function link(label, href) {
    const a = doc.createElement('a'); a.textContent = label; a.href = href;
    a.target = '_blank'; a.rel = 'noopener noreferrer'; links.append(a);
  }
  link('Repository', `https://github.com/${entry.repository}`);
  link('Directory', result.gateway);
  for (const name of new Set([entry.project, ...entry.connections.map(row => row.project)])) {
    const project = result.directory.projects.find(row => row.name === name);
    link(project.display, `https://app.ens.domains/${name}`);
  }
  note.textContent = `ENS-published identity · ${result.directory.generatedAt.slice(0, 10)} · connections are references, not authority or payment proof.`;
  target.prepend(description, links);
}
