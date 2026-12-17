import {readProject, observe} from './giveth.mjs';
import {attachment, catalog, linked, matches, projection, references, report, reportEntry, reports, roles, sighting, signedEntry, targetKey} from './radar.mjs';
import {explorer, organization, organizations, treasuryWindow} from './radar-organizations.mjs';

const byId = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const viewer = () => window.decentCanopyWallet?.chainId === 8453 && window.decentCanopyWallet.address?.toLowerCase();
const records = () => window.DecentCreators.publicRecords();
const profile = me => records().find(r=>r.wallet === me);
let refresh, snapshotRead, displayProjects, coverage = '';
const sources = () => refresh ||= catalog(references(records()));

async function readSnapshot() {
  try {
    const response = await fetch('data/radar.json',{cache:'no-store',signal:AbortSignal.timeout(6000)});
    if (!response.ok) throw new Error(`Radar HTTP ${response.status}`);
    const snapshot = await response.json();
    if (!Array.isArray(snapshot.unknown) || !/^\d{4}-\d{2}-\d{2}$/.test(snapshot.checked)) throw new Error('Missing Radar checkpoint');
    coverage = `${Date.now()-Date.parse(snapshot.checked)>172800000 ? 'Stale · ' : ''}Base snapshot ${snapshot.checked} · limited coverage`;
    return {unknown:snapshot.unknown,orgs:snapshot.organizations.map(organization)};
  } catch (error) {
    console.warn('[Radar]',error.message);
    coverage = 'Base discoveries unavailable · showing public sources';
    return {unknown:[],orgs:[],unavailable:true};
  }
}
const snapshot = () => snapshotRead ||= readSnapshot();
async function load(graph,radar) {
  if (!radar && !records().some(record=>record.journey.some(linked))) return graph;
  const [projects,{unknown,orgs}] = await Promise.all([sources(),radar ? snapshot() : {}]);
  const result = projection(graph,projects,unknown,window.ethers,radar,orgs);
  displayProjects = new Map(result.projects.filter(n=>n.giveth).map(n=>[n.id,n.giveth.display]));
  return result;
}
function controls(nodes,note) {
  byId('radar-controls').hidden = false;
  const select = byId('radar-index');
  select.options.length = 1;
  for (const n of nodes) select.add(new Option(n.name,n.id));
  note.textContent = coverage;
  document.querySelector('.spiral-hint').textContent = 'Explore a blip · ? means the recipient is not identified yet';
  document.querySelector('.spiral-legend').textContent = 'Public sources · member connections are signed self-reports';
}
const link = (href,label) => `<a class="radar-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
function timeline(node) {
  const list = (node.reports || []).map(r=>`<div class="radar-note">
    <strong>${esc(reports[r.tag])}</strong> · <time>${esc(r.date)}</time>
    <p>${esc(r.text)}</p>${link(`?view=1&entity=${r.authorId}&details=1`,r.author)}
    ${r.evidence ? link(r.evidence,'Evidence') : ''}</div>`).join('');
  return `<h3>Community history</h3><small>Signed experiences, newest first. A past report is not a safety rating.</small>
    ${list || '<p>No reports yet. Check the public sources before deciding.</p>'}
    <form class="reward-form" data-radar-report>
      <label>What changed?<select name="tag">${Object.entries(reports).map(([key,title])=>`<option value="${key}">${title}</option>`).join('')}</select></label>
      <textarea name="observation" aria-label="Your observation" maxlength="600" placeholder="What happened, who could participate, and what would help?" required></textarea>
      <input type="url" name="evidence" aria-label="Public evidence link" placeholder="Public evidence link (optional)">
      <small>Share your own experience. Your name and report will be public on IPFS.</small>
      <button type="submit" class="toolbar-btn">Sign &amp; share report</button><small role="status"></small></form>`;
}
async function showTreasury(el,treasury) {
  try {
    const periods = await treasuryWindow(treasury,window.ethers);
    const time = t=>new Date(t*1000).toISOString().slice(0,16).replace('T',' ');
    el.textContent = periods.map(({total,count,percent,start,end})=>
      `${time(start)} – ${time(end)} UTC · ${window.ethers.formatUnits(total,6)} USDC sent to ${count} addresses.` +
      (count ? ` Largest destination: ${percent}%.` : '')).join('\n\n') +
      '\n\nOne address can be a distributor for many people. This is not the full budget.';
  } catch { el.textContent = 'Base USDC window unavailable. Check the treasury directly.'; }
}
function panel(root,node,nodes,edges) {
  const giveth = node.id === 'radar:giveth';
  const related = edges.filter(e=>e.source===node.id || e.target===node.id).map(e=>{
    const other = nodes[e.source===node.id ? e.target : e.source];
    return `<button class="related-entity" type="button" data-related-node="${esc(other.id)}">${esc(other.name)}
      <small>${esc(nodes[e.source].name)} · ${esc(e.sourceLabel)} · ${esc(nodes[e.target].name)}</small></button>`;
  });
  root.innerHTML = `<article class="radar-panel">
    <p class="details-track">◎ ${esc(node.sourceLabel)}</p>
    ${node.image ? `<img src="${esc(node.image)}" alt="" referrerpolicy="no-referrer">` : ''}
    <h2 class="details-title" tabindex="-1">${esc(node.name)}</h2>
    ${node.description ? `<p>${esc(node.description)}</p>` : ''}
    ${node.websiteUrl ? link(node.websiteUrl,giveth ? 'Explore Giveth' : node.kind==='contract' ? 'View on BaseScan' : node.kind==='creator' ? 'Creator panel' : 'Open public source') : ''}
    ${giveth ? `${link('https://giveth.io/projects','Meet projects')}${link('https://docs.giveth.io/createproject','Find funding for your project')}` : ''}
    ${node.source && !node.source.unavailable ? `<small>Giveth updated ${esc(node.source.updatedAt.slice(0,10))} · not a Canopy ownership claim</small>
      <button class="toolbar-btn" type="button" data-use-project>🌱 Use for my Canopy project</button>` : ''}
    ${node.kind==='mystery' ? '<button class="toolbar-btn" type="button" data-radar-add>＋ Suggest a Giveth project link</button>' : ''}
    ${node.organization ? `<h3>Where did funds go?</h3>${link(explorer(node.organization.treasury),'Treasury on BaseScan')}
      <p data-treasury>Checking recent Base USDC outflows…</p>` : ''}
    ${related.length ? `<h3>Connections</h3>${related.join('')}` : ''}
    ${node.kind==='organization' ? timeline(node) : ''}
    <small>${esc(coverage)}. No member is named by a checkout alone.</small></article>`;
  if (node.organization) void showTreasury(root.querySelector('[data-treasury]'),node.organization.treasury);
  const review = root.querySelector('[data-radar-report]');
  if (review) review.onsubmit = async event => {
    event.preventDefault();
    const button = review.querySelector('button'), message = review.querySelector('[role=status]');
    button.disabled = true;
    try {
      const {tag,observation,evidence} = review.elements;
      const entry = reportEntry(node,tag.value,observation.value,evidence.value);
      await share(viewer(),entry,text=>{message.textContent=text;});
      review.reset();
    } catch (error) { message.textContent = error.message; }
    finally { button.disabled = false; }
  };
  const use = root.querySelector('[data-use-project]');
  if (use) use.onclick = () => startProject(node.source);
  const img = root.querySelector('img');
  if (img) img.onerror = () => { img.replaceWith(document.createTextNode('Artwork unavailable')); };
}
function startProject(source) {
  const prior = profile(viewer())?.journey.find(j=>linked(j)?.id===source.id);
  if (prior) return window.DecentCreators.openEditor(prior.projectKey);
  window.CanopyProjectStart.open({wallet:viewer() || '',giveth:source});
}

const dialog = byId('radar-entry'), form = dialog.querySelector('form'), input = form.elements;
const status = form.querySelector('[role=status]'), use = form.querySelector('[data-radar-import]');
const submit = form.querySelector('[type=submit]');
let source, lookup = 0, posting = false;
for (const [value,label] of Object.entries(roles)) input.role.add(new Option(label,value));
function openEntry(prefill) {
  form.reset(); lookup++;
  status.textContent = '';
  source = prefill;
  input.website.value = prefill?.website || '';
  input.label.value = prefill?.name || '';
  input.label.readOnly = input.kind.disabled = Boolean(source);
  use.hidden = !source;
  submit.disabled = posting;
  dialog.showModal();
}
document.addEventListener('click', event=>{
  if (event.target.closest('[data-radar-add]')) openEntry();
});
form.querySelector('[data-radar-close]').onclick = () => dialog.close();
use.onclick = () => { dialog.close(); startProject(source); };
input.website.oninput = async () => {
  const run = ++lookup, url = URL.parse(input.website.value);
  if (source) input.label.value = '';
  source = null; use.hidden = true;
  status.textContent = '';
  input.label.readOnly = input.kind.disabled = false;
  submit.disabled = posting;
  if (!['giveth.io','www.giveth.io'].includes(url?.hostname) || !url.pathname.startsWith('/project/')) return;
  submit.disabled = true; status.textContent = 'Checking Giveth…';
  await new Promise(resolve=>setTimeout(resolve,350));
  if (run !== lookup) return;
  try {
    const result = await readProject(input.website.value);
    if (run !== lookup) return;
    if (!result) throw new Error('That project is no longer publicly listed.');
    source = result;
    input.label.value = source.name; input.kind.value = 'project';
    input.label.readOnly = input.kind.disabled = true;
    status.textContent = 'Linked to Giveth. Canopy edits take priority.';
    use.hidden = false; submit.disabled = posting;
  } catch (e) { if (run === lookup) status.textContent = e.message; }
};

async function share(me, payload, progress) {
  if (posting) throw new Error('Another connection is being published.');
  if (!me || !profile(me)) throw new Error('Connect a published creator wallet on Base to share.');
  posting = true;
  try {
    progress('Checking your latest public profile…');
    const warning = await window.DecentCreators.publishRadar(me,payload,progress);
    progress(warning || 'Published. Reload the map to see your connection.');
    return warning;
  } finally { posting = false; }
}
form.onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  const run = lookup;
  try {
    await share(viewer(),signedEntry({source,role:input.role.value,kind:input.kind.value,name:input.label.value,website:input.website.value},window.ethers),
      text=>{ if (run === lookup) status.textContent = text; });
  } catch (e) { if (run === lookup) status.textContent = e.message; }
  finally { submit.disabled = false; }
};

const inbox = byId('canopy-for-you'), store = window.DecentForYouItems ||= new Map();
let epoch = 0, pending = new Map(), lastWallet, checked = 0, inboxNotice = '';
function publish(items) {
  store.set('giveth',items);
  window.dispatchEvent(new CustomEvent('decentcanopy:for-you-items'));
}
function render(me,notice = '') {
  inboxNotice = notice;
  const items = [];
  for (const [key,s] of pending) {
    items.push({wallet:me,key,ping:'A connection to review',html:`<article class="cc-card" data-radar-key="${esc(key)}">
      <strong>◎ ${esc(s?.name || 'Unidentified Giveth recipient')}</strong>
      <p>${s?.token ? 'Did you vote here?' : s?.governor ? 'Did you fund a pool here?' : 'Is this a project you supported?'} Sharing adds your name to a public, signed IPFS journey, not your amount, vote choice or receipt.</p>
      ${s ? `${link(s.website,'Check source')} <button class="toolbar-btn" type="button" data-share-support>Sign &amp; share ${s.governor ? 'connection' : 'support'}</button>` : ''}
      <button class="toolbar-btn" type="button" data-correct>Suggest a different link</button>
      <button class="toolbar-btn" type="button" data-hide-radar>Keep private</button><small role="status"></small></article>`});
  }
  if (notice && inbox.open) items.push({wallet:me,key:'radar-coverage',html:`<small>${esc(notice)}</small>`});
  publish(items);
}
async function check(force = false) {
  const me = viewer(), record = me && profile(me);
  if (me === lastWallet && !force) return;
  lastWallet = me; checked = Date.now();
  const run = ++epoch;
  pending.clear(); inboxNotice = ''; publish([]);
  if (!record) return;
  try {
    const [projects,index] = await Promise.all([sources(),snapshot()]);
    if (run !== epoch || viewer() !== me) return;
    const known = [...new Set([...projects.values()].flatMap(s=>s?.recipients || []))];
    const [donations,daos] = await Promise.allSettled([
      observe(new Set([me]),window.ethers,{personal:true,known}),
      organizations(new Set([me]),window.ethers,{personal:true,known:index.orgs})
    ]);
    if (run !== epoch || viewer() !== me) return;
    for (const address of donations.value?.recipients || []) {
      const s = matches(address,projects);
      if (s && record.journey.some(j=>sighting(j)?.role==='supported' && sighting(j).id===s.id)) continue;
      const key = `radar:${me}:${s?.id || targetKey(window.ethers,address)}`;
      if (!localStorage.getItem(key)) pending.set(key,s);
    }
    for (const org of daos.value || []) {
      if (record.journey.some(j=>sighting(j)?.website===org.website && sighting(j).role===(org.token?'voted':'funded'))) continue;
      const key = `radar:${me}:${org.governor}`;
      if (!localStorage.getItem(key)) pending.set(key,org);
    }
    const partial = donations.status==='rejected' || donations.value.partial || daos.status==='rejected' ||
      index.unavailable || [...projects.values()].some(p=>p?.unavailable);
    render(me,partial ? 'Some Radar checks are unavailable. Reopen For You later to retry.' : '');
  } catch (e) {
    if (run === epoch && viewer() === me) render(me,'Radar checks unavailable. Reopen For You later to retry.');
  }
}
inbox.addEventListener('click',async event=>{
  const button = event.target.closest('button'), card = button?.closest('[data-radar-key]');
  if (!card) return;
  const key = card.dataset.radarKey, me = viewer(), s = pending.get(key);
  if (!me || !key.startsWith(`radar:${me}:`) || !pending.has(key)) return;
  const note = card.querySelector('[role=status]');
  if (button.hasAttribute('data-correct')) { inbox.close(); openEntry(); input.role.value='supported'; return; }
  button.disabled = true;
  try {
    let warning;
    if (button.hasAttribute('data-hide-radar')) localStorage.setItem(key,'private');
    else if (button.hasAttribute('data-share-support') && s) {
      const payload = s.governor ? {kind:'organization',name:s.name,website:s.website,role:s.token?'voted':'funded'}
        : {source:s,role:'supported',kind:'project'};
      warning = await share(me,signedEntry(payload,window.ethers),text=>{note.textContent=text;});
    }
    else return;
    if (viewer() !== me) return;
    pending.delete(key);
    render(me,warning || (s && button.hasAttribute('data-share-support') ? 'Published your signed connection.' : 'Kept private on this browser.'));
  } catch (e) { note.textContent = e.message; button.disabled = false; }
});
window.addEventListener('decentcanopy:wallet-change',()=>check());
window.addEventListener('decentcanopy:ready',()=>check(true));
inbox.addEventListener('toggle',()=>{
  if (inbox.open && Date.now()-checked>300000) { refresh = snapshotRead = null; check(true); }
  else if (viewer() && inboxNotice) render(viewer(),inboxNotice);
});
window.CanopyRadar = {load,controls,panel,attachment,linked,sighting,report,
  display:(record,p)=>displayProjects?.get(`decent-project:${record.wallet}:${p.key}`)};
