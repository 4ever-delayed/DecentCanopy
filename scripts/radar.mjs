import { HANDLER, projectSlug, projectUrl, readProject } from './giveth.mjs';

const home = 'radar:giveth', contract = 'radar:giveth-handler';
const seeds = [
  {id:'2961',name:'DIGITAL Street Musician Doing Free Live Concerts',website:projectUrl('digital-street-musician-doing-free-live-concerts')},
  {id:'3572',name:'Huottoja University Of Ancestral Knowledge',website:projectUrl('huottoja-university-of-ancestral-knowledge')}
];
const fields = ['name','description','image','website'];
const linkNote = 'Linked to Giveth for project updates.';
const fingerprint = (eth,value) => eth.id(value || '').slice(2,10);
const projectId = id => `radar:giveth:${id}`;
export const targetKey = (eth,address) => eth.id(`giveth:8453:${address.toLowerCase()}`);
const publicUrl = value => {
  const url = URL.parse(value);
  if (url?.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.') ||
      url.href.length > 2048) throw new Error('Enter a public HTTPS link without credentials.');
  return url;
};
export const roles = {
  spotted:'Spotted', supported:'Supported', code:'Contributed code to', introduced:'Made introductions for',
  helped:'Helped', participates:'Participates in', voted:'Voted in', funded:'Funded a pool on'
};
export const reports = {opportunity:'Funding opportunity',welcome:'Welcoming experience',changing:'Changes underway',
  caution:'Concern',followup:'Follow-up'};
const webId = (eth,url) => `radar:web:${eth.id(url)}`;
export function report(entry) {
  const tag = entry.key?.match(/^radar-note-([a-z]+)-[a-f0-9]{16}$/)?.[1];
  if (!Object.hasOwn(reports,tag) || entry.type!=='progress' || entry.projectKey) return null;
  const [name,website,...body] = entry.note.split('\n');
  const text = body.join('\n').trim(), prefix = reports[tag] + ' · ';
  if (!name.startsWith(prefix) || !text) return null;
  try {
    return {name:name.slice(prefix.length),website:publicUrl(website).href,tag,text,date:entry.date,
      evidence:entry.evidence ? publicUrl(entry.evidence).href : ''};
  } catch { return null; }
}
export function reportEntry(node,tag,text,evidence) {
  if (!Object.hasOwn(reports,tag) || !text.trim() || text.length>600) throw new Error('Describe what changed in up to 600 characters.');
  const website = publicUrl(node.websiteUrl).href;
  const note = `${reports[tag]} · ${node.name.replace(/\s+/g,' ')}\n${website}\n${text.trim()}`;
  return {key:`radar-note-${tag}-${crypto.randomUUID().replaceAll('-','').slice(0,16)}`,date:new Date().toISOString().slice(0,10),
    type:'progress',projectKey:'',note,evidence:evidence ? publicUrl(evidence).href : ''};
}

// A project-scoped journey link keeps v2 signatures portable. Fingerprint the
// source fields at import, not subsequent edits or a newly refreshed snapshot.
export function attachment(projectKey, source, eth) {
  const key = `gv-${source.id}-${fields.map(k=>fingerprint(eth,source[k])).join('')}`;
  return {key,projectKey,type:'progress',date:new Date().toISOString().slice(0,10),note:linkNote,evidence:source.website};
}
export function linked(entry) {
  const match = entry?.key?.match(/^gv-([1-9]\d{0,8})-([a-f0-9]{32})$/);
  if (!match || entry.type !== 'progress' || !entry.projectKey || entry.note !== linkNote) return null;
  try { projectSlug(entry.evidence); } catch { return null; }
  return {id:match[1], baseline:match[2].match(/.{8}/g)};
}
export function mergeFields(project, source, link, eth) {
  const display = {...project};
  if (source?.id === link.id && !source.unavailable) fields.forEach((k,i) => {
    if (source[k] && link.baseline[i] === fingerprint(eth,project[k])) display[k] = source[k];
  });
  return display;
}

export function connection({role, kind, name, website, source}) {
  if (!Object.hasOwn(roles,role) || !['project','organization'].includes(kind)) throw new Error('Choose a connection and type.');
  const url = publicUrl(source?.website || website);
  if (!source && ['giveth.io','www.giveth.io'].includes(url.hostname) && url.pathname.startsWith('/project/'))
    throw new Error('Look up the Giveth project before sharing.');
  const label = (source?.name || name || '').trim();
  if (!label || label.length > 100) throw new Error('Add a name of up to 100 characters.');
  const ref = source ? `giveth-${source.id}` : kind;
  return {key:`radar-${role}-${ref}`,projectKey:'',type:'progress',date:new Date().toISOString().slice(0,10),
    note:`${roles[role]} ${label}`,evidence:url.href};
}
export function sighting(entry) {
  const match = entry.key?.match(/^radar-([a-z]+)-(organization|project|giveth-([1-9]\d{0,8}))-[a-f0-9]{8}$/);
  if (!match || entry.type !== 'progress' || entry.projectKey || !Object.hasOwn(roles,match[1])) return null;
  const [,role,kind,id] = match, prefix = roles[role] + ' ';
  if (!entry.note?.startsWith(prefix) || !entry.note.slice(prefix.length).trim()) return null;
  try {
    const website = id ? projectUrl(projectSlug(entry.evidence)) : publicUrl(entry.evidence).href;
    return {role,id,kind:id ? 'project' : kind, website,name:entry.note.slice(prefix.length).trim().slice(0,100)};
  } catch { return null; }
}
export function signedEntry(input,eth) {
  const entry = connection(input);
  return {...entry,key:`${entry.key}-${fingerprint(eth,entry.evidence)}`};
}
export function references(creators) {
  const refs = new Map(seeds.map(s=>[s.id,s]));
  for (const record of creators) for (const j of record.journey) {
    const id = linked(j)?.id || sighting(j)?.id;
    if (id && !refs.has(id)) refs.set(id,{id,name:`Giveth project #${id}`});
  }
  return refs;
}
export async function catalog(refs, lookup = readProject) {
  const projects = new Map();
  const queue = [...refs.values()];
  async function next() {
    while (queue.length) {
      const ref = queue.shift();
      try { projects.set(ref.id,await lookup(ref.id)); }
      catch (error) {
        console.warn('[Radar] Giveth project unavailable:',ref.id,error.message);
        projects.set(ref.id,{...ref,unavailable:true});
      }
    }
  }
  await Promise.all(Array.from({length:4},next));
  return projects;
}
export function matches(address, projects) {
  const options = [...projects.values()].filter(s=>s?.recipients?.includes(address));
  return options.length === 1 ? options[0] : null;
}

export function projection(graph, projects, unknown, eth, radar, organizations = []) {
  const list = [], associations = [], nodes = new Map(), edges = new Map();
  const add = (id,kind,name,details) => {
    if (!nodes.has(id)) nodes.set(id,{id,kind,track:'Radar',name,status:'discovered',raised:null,goal:null,
      description:'',tags:['On The Radar'],radar:true,...details});
  };
  const edge = (source,target,label) => edges.set(`${source}:${target}:${label}`,{source,target,type:'radar',sourceLabel:label});
  const timeline = [];
  const targetFor = url => url === 'https://giveth.io/' ? home : webId(eth,url);
  if (radar) for (const org of organizations) add(targetFor(org.website),'organization',org.name,{
    organization:org,websiteUrl:org.website,sourceLabel:org.token ? 'Governance · Builder registry on Base' : 'Funding infrastructure · Base',
    description:org.description});
  for (const node of graph.projects) {
    const record = node.creatorRecord, key = node.creatorProjectKey;
    if (!record || node.creatorDraft || !node.creatorCid) { if (!radar) list.push(node); continue; }
    if (!radar) {
      const link = key && record.journey.filter(j=>j.projectKey === key).map(linked).find(Boolean);
      if (!link) { list.push(node); continue; }
      const source = projects.get(link.id);
      const display = mergeFields(record.projects.find(p=>p.key === key),source,link,eth);
      list.push({...node, name:display.name, description:display.description, image:display.image,websiteUrl:display.website,
        giveth:{display,url:source?.website,status:!source ? 'No longer listed' : source.unavailable ? 'Refresh unavailable' : 'Linked to Giveth'}});
      continue;
    }
    if (node.kind !== 'creator') continue;
    for (const j of record.journey) {
      const note = report(j);
      if (note) timeline.push({...note,author:node.name,authorId:node.id});
      const item = sighting(j), link = linked(j);
      if (!item && !link) continue;
      const id = item?.id || link?.id;
      if (id && !projects.get(id)) continue;
      const target = id ? projectId(id) : targetFor(item.website);
      if (!id && target!==home) add(target,item.kind,item.name,{websiteUrl:item.website,sourceLabel:'Community suggestion · not independently verified'});
      if (item?.role === 'spotted') continue;
      add(node.id,'creator',node.name,{image:node.image,websiteUrl:`?view=1&entity=${node.id}&details=1`,
        sourceLabel:'Signed creator · self-reported connections',status:'published'});
      edge(node.id,target,link ? 'Linked a Canopy project · not proof of ownership' : roles[item.role]);
    }
  }
  if (!radar) return {projects:list,associations:graph.associations};
  add(home,'organization','Giveth',{sourceLabel:'Funding source · creator community',websiteUrl:'https://giveth.io/',
    description:'Find donors, explore public goods and meet people building alongside you. Look for matching rounds or list your own project.'});
  add(contract,'contract','Giveth · Base donations',{sourceLabel:'Base · USDC donation handler',
    websiteUrl:`https://basescan.org/address/${HANDLER}`,description:'This contract routes a checkout to one or more recipients. Radar checks each donation against the corresponding USDC transfer, not an approval or a wallet login.'});
  edge(home,contract,'Routes donations through');
  for (const note of timeline.sort((a,b)=>b.date.localeCompare(a.date))) {
    const target = targetFor(note.website);
    add(target,'organization',note.name,{websiteUrl:note.website,sourceLabel:'Community report · not independently verified'});
    (nodes.get(target).reports ||= []).push(note);
  }
  const resolved = new Set();
  for (const source of projects.values()) {
    if (!source) continue;
    const target = projectId(source.id);
    const {recipients,...publicProject} = source;
    add(target,'project',source.name,{source:publicProject,description:source.description || '',image:source.image,
      websiteUrl:source.website,sourceLabel:`Giveth #${source.id} · ${source.unavailable ? 'Refresh unavailable' : 'Public listing'}`});
    edge(home,target,'Listed on Giveth');
    for (const address of recipients || []) if (matches(address,projects)) resolved.add(targetKey(eth,address));
  }
  for (const hash of new Set(unknown)) if (!resolved.has(hash) && /^0x[a-f0-9]{64}$/.test(hash)) {
    const id = `radar:unknown:${hash}`;
    add(id,'mystery',`Unidentified recipient · ${hash.slice(2,6)}`,{status:'unidentified',
      description:'A Giveth checkout reached this recipient. A matching public Base address can put a name here.',sourceLabel:'Base · identity unknown'});
    edge(contract,id,'Unidentified Giveth recipient');
  }
  associations.push(...edges.values());
  return {projects:[...nodes.values()],associations};
}
