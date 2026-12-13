import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { DIRECTORY_ROOT, validateDirectory } from './agency-ens-directory.mjs';

const market = 'thejollylama/decentmarket';
const additions = {
  'watch-party-escrow.dmtv': {
    address: '0xb3dcff996eb00e0b59b05d9748e75a7b6cd4b90e', display: 'Watch-party escrow',
    source: `https://github.com/${market}/blob/2c0c67cc9f0bcba7c6ec7c5960b7d17c378cf5e7/deployments/watch-party-escrow-v2-base.json`,
    projects: ['dmtv', 'decent-busking'],
  },
  'longform-escrow.djuke': {
    address: '0x3465fd98c2572febdc0c4eaf9ad0f9878349a2d1', display: 'DJuke long-form escrow',
    source: `https://github.com/${market}/blob/6fc3fd65f969dd7b336d9b8e049a8d2eca5d830a/deployments/djuke-longform-escrow-base.json`,
    projects: ['decent-jukebox', 'decent-busking'],
  },
};
export function buildDirectory(catalog, publication, inventory, generatedAt) {
  if (catalog.namespace !== DIRECTORY_ROOT || catalog.chainId !== 8453 || publication.parent !== DIRECTORY_ROOT)
    throw Error('Unexpected public inventory namespace');
  const projects = publication.projects.flatMap(project => project.names.map(name =>
    ({ name, display: project.name, projectId: project.id })));
  const byName = new Map(projects.map(row => [row.name, row]));
  const byId = new Map();
  for (const project of projects) if (!byId.has(project.projectId)) byId.set(project.projectId, project);
  const contracts = Object.entries(catalog.current).map(([key, address]) => {
    const name = `${key}.${catalog.namespace}`, parent = key.split('.').slice(1).join('.') + '.' + catalog.namespace;
    const project = byName.get(parent);
    if (!project) throw Error(`Unknown project parent: ${parent}`);
    const links = inventory.links.filter(row => row.address === address);
    const primary = links.find(row => row.kind === 'deployment') ||
      links.find(row => inventory.sources[row.source].repo === market) || links[0];
    const extra = additions[key];
    if (extra && extra.address !== address) throw Error(`Refresh explicit deployment evidence: ${name}`);
    if (!primary && !extra) throw Error(`No public source reference: ${name}`);
    const sources = [...new Map(links.map(row => {
      const source = inventory.sources[row.source];
      return [source.url, { repo: source.repo, url: source.url }];
    })).values()];
    if (extra) sources.unshift({ repo: market, url: extra.source });
    const connections = links.filter(row => byId.has(row.project)).map(row =>
      ({ project: byId.get(row.project).name, kind: row.kind, source: inventory.sources[row.source].url }));
    if (extra) connections.push(...extra.projects.map(id =>
      ({ project: byId.get(id).name, kind: id === project.projectId ? 'deployment' : 'use', source: extra.source })));
    const display = extra?.display || primary.name;
    const art = publication.profiles[parent].records;
    if (!art.avatar || !art.header) throw Error(`Approved project artwork missing: ${parent}`);
    return { name, parent, project: parent, address, display, description: `${display}. Base contract for ${project.display}.`,
      repository: extra ? market : inventory.sources[primary.source].repo,
      avatar: art.avatar, header: art.header, url: `https://basescan.org/address/${address}#code`,
      sources, connections: [...new Map(connections.map(row => [JSON.stringify(row), row])).values()],
      ...(catalog.previousNames?.[key] ? { previousNames: [catalog.previousNames[key]] } : {}) };
  });
  return validateDirectory({ format: 'decent-ens-directory', version: 1, namespace: DIRECTORY_ROOT, chainId: 8453,
    generatedAt, scope: 'Current Agency contract proposals and the existing published project tree; not all ecosystem deployments.',
    projects, contracts });
}
async function main() {
  const root = new URL('../', import.meta.url), paths = ['data/agency-contract-names.json', 'data/ens-publication.json', 'data/base-ledger-inventory.json'];
  const bytes = await Promise.all(paths.map(path => readFile(new URL(path, root))));
  const [catalog, publication, { inventory }] = bytes.map(value => JSON.parse(value));
  const directory = buildDirectory(catalog, publication, inventory, new Date().toISOString());
  directory.sourceDigests = Object.fromEntries(paths.map((path, i) => [path, createHash('sha256').update(bytes[i]).digest('hex')]));
  await writeFile(new URL('data/agency-ens-directory.json', root), JSON.stringify(directory, null, 2) + '\n');
  console.log(`Prepared ${directory.contracts.length} contract identities and ${directory.projects.length} project names; no ENS transaction sent.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
