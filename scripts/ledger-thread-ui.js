(function (root) {
  'use strict';
  const W = typeof module !== 'undefined' && module.exports ? require('./ledger-weave') : root.CanopyWeave;
  const FRESH = 120000, interval = 30000;
  function observe(graph, feed, prior, eth, now) {
    const c = feed?.coverage, checked = Date.parse(feed?.checkedAt);
    if (feed?.format !== 'canopy-ledger-threads' || feed.version !== 1 || feed.chainId !== 8453 ||
        feed.status !== 'observed' || !Array.isArray(feed.events) || feed.events.length > 512 ||
        !Number.isFinite(checked) || now-checked > FRESH || checked-now>60000 ||
        !c || !Number.isSafeInteger(c.from) || c.from<0 || !Number.isSafeInteger(c.through) || c.through<c.from ||
        !Number.isSafeInteger(c.blockTime) || Math.abs(now-c.blockTime*1000)>240000 || !/^0x[0-9a-f]{64}$/.test(c.blockHash) ||
        c.confirmations<3 || !Number.isInteger(c.confirmations) || typeof feed.epoch !== 'string' || !feed.epoch ||
        !Array.isArray(c.samples) || !/^[0-9a-f]{64}$/.test(feed.scope) ||
        feed.events.some(e => e.blockNumber>c.through || e.blockTime>c.blockTime)) throw new Error('Receipt coverage is unavailable or out of date.');
    const edges = W.threads(graph,feed.events,eth);
    const continuous = prior && feed.epoch === prior.epoch && feed.scope === prior.scope && c.through >= prior.coverage.through &&
      now-Date.parse(prior.checkedAt)<FRESH && c.from<=prior.coverage.through+1;
    const fresh = continuous ? edges.flatMap(e => e.evidence).filter(e => e.blockNumber > prior.coverage.through &&
      e.blockNumber >= c.from && now-e.blockTime*1000 <= FRESH && e.blockTime*1000 <= now+60000) : [];
    return {edges,fresh};
  }
  const e = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const contractLabel = n => n.contract?.chainId === 8453 ?
    `<agency-contract-label address="${e(n.contract.address)}">${e(n.name)}</agency-contract-label>` : e(n.name);
  const nav = (n,label) => `<button type="button" class="related-entity" data-related-node="${e(n.id)}">${label ? e(label) : contractLabel(n)}</button>`;
  function passport(node,graph) {
    const ids = new Set(graph.associations.filter(a=>a.type==='contract-link' && a.target===node.id).map(a=>a.source));
    const projects = graph.projects.filter(n=>n.kind==='project' && ids.has(n.id));
    return `<header class="contract-passport"><img class="contract-banner" data-contract-banner hidden alt="">
      <div class="contract-heading"><span class="contract-mark" aria-hidden="true">⬡<img data-contract-avatar hidden alt=""></span><div>
      <small>Base · smart contract</small><h2 class="details-title">${contractLabel(node)}</h2></div></div>
      <small data-contract-caption>Contract artwork not verified · network pattern</small>
      ${projects.length ? `<nav class="contract-projects" aria-label="Connected projects">${projects.map(p=>
        `<button type="button" data-related-node="${e(p.id)}" aria-label="Open connected project: ${e(p.name)}"><span>
        <img hidden alt="" data-project-avatar data-art-for="${e(p.id)}"></span>${e(p.name)}</button>`).join('')}</nav>` : ''}</header>`;
  }
  const link = (url,label) => /^https:\/\//.test(url) ? `<a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>` : '';
  const glyph = () => '<picture><source media="(prefers-reduced-motion: reduce)" srcset="assets/Ens_Eth_Breathe-still.png"><img src="assets/Ens_Eth_Breathe.gif" alt="" width="36" height="36"></picture>';
  function mergeEdges(archived,live) {
    const groups=new Map();
    for (const edge of [...archived,...live]) {
      const key=[edge.source,edge.target,edge.type].join('|');
      if (!groups.has(key)) groups.set(key,{...edge,rows:new Map()});
      const group=groups.get(key);
      for (const row of edge.evidence) {
        const saved=group.rows.get(row.id);
        if (!saved?.projectId || row.projectId || saved.blockHash!==row.blockHash) group.rows.set(row.id,row);
      }
    }
    return [...groups.values()].map(({rows,...edge})=>({...edge,evidence:[...rows.values()]}));
  }
  let latest=null, edges=[], archived=[], archiveNote='', pulses=[], notice='Checking the public receipt reader…', refresh, revision=0;
  const coverage=()=>[notice,archiveNote].filter(Boolean).join(' ');
  function installHistory(graph,snapshot,eth) {
    if (snapshot?.version!==1 || snapshot.chainId!==8453 || !/^0x[0-9a-f]{64}$/.test(snapshot.blockHash) ||
        !Number.isSafeInteger(snapshot.through) || !Number.isFinite(Date.parse(snapshot.checkedAt)) || !Array.isArray(snapshot.events) ||
        !Array.isArray(snapshot.gifts) || snapshot.events.some(e=>e.blockNumber>snapshot.through || !['PayrollPaid','PerformancePaid'].includes(e.event)))
      throw new Error('Invalid project receipt checkpoint.');
    archived=W.threads(graph,snapshot.events,eth,{publishedBookings:true}).map(edge=>({...edge,sourceLabel:'Indexed Base payout receipts'}));
    archiveNote=`Published project receipts checked through ${snapshot.checkedAt.slice(0,10)} UTC (limited history${snapshot.remaining?', additional hints pending':''}).`;
  }
  const currentEdges=()=>mergeEdges(archived,edges);
  const api = { observe, glyph, start, section, sources, receipts, passport, updateReceipts, marks, pulses: playing, snapshot:() => latest ? structuredClone(latest) : null,
    installHistory, mergeEdges, historical:()=>archived, historyNote:()=>archiveNote, edges:currentEdges, notice:coverage, revision:() => revision, refresh:() => refresh?.(),
    expiresAt:() => latest ? Math.min(Date.parse(latest.checkedAt)+FRESH, latest.coverage.blockTime*1000+240000) : 0 };
  const canMove = () => !document.hidden && !root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function playing(now=performance.now()) {
    if (!pulses.length || !canMove()) return [];
    pulses = pulses.filter(p => now-p.start<4000);
    return pulses.map(p => ({...p,t:(now-p.start)/4000})).filter(p=>p.t>=0);
  }
  function queue(events,replay) {
    const start=performance.now();
    pulses=canMove() ? events.slice(0,12).map((ev,i)=>({ev,start:start+i*170,replay})) : [];
  }
  async function endpoint() {
    const res = await fetch('community-rewards.json',{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if (!res.ok) throw new Error('Receipt reader configuration unavailable.');
    const config = await res.json(), base = new URL(config.relay.url);
    const loop = host => ['localhost','127.0.0.1','[::1]'].includes(host);
    if (base.username || base.password || base.search || base.hash ||
        base.protocol !== 'https:' && !(base.protocol==='http:' && loop(base.hostname) && loop(location.hostname)))
      throw new Error('Invalid receipt reader configuration.');
    // A local walkthrough never silently queries the production reader.
    if (loop(location.hostname) && !loop(base.hostname)) return new URL('ledger/threads',document.baseURI).href;
    return base.href.replace(/\/$/,'')+'/ledger/threads';
  }
  function start(graph, changed) {
    const box=document.getElementById('ledger-thread-controls'), status=document.getElementById('ledger-thread-status');
    const replay=document.getElementById('ledger-thread-replay'), check=document.getElementById('ledger-thread-check');
    box.hidden=false;
    let url, busy=false;
    refresh=async () => {
      if (busy || document.hidden) return;
      busy=true; check.disabled=true;
      try {
        url ||= await endpoint();
        const r=await fetch(url,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000)});
        if (!r.ok) throw new Error('Receipt reader offline or not configured.');
        const feed=await r.json(), next=observe(graph,feed,latest,root.ethers,Date.now());
        if (feed.epoch!==latest?.epoch || feed.scope!==latest?.scope) pulses=[];
        latest=feed; edges=next.edges;
        if (next.fresh.length) queue(next.fresh,false);
        const c=feed.coverage;
        notice=`Checked Base blocks ${c.from.toLocaleString()}–${c.through.toLocaleString()}${c.samples.length ? ' plus dated samples' : ''}. ${feed.checkedAt.slice(11,19)} UTC · limited coverage${c.gap || c.truncated ? ', history incomplete' : ''}.`;
      } catch (err) {
        latest=null; edges=[]; pulses=[];
        notice='Live receipt reader unavailable. New payment and permission activity are unknown.';
        console.warn('[Canopy ledger threads]',err.message);
      } finally {
        revision++; busy=false; check.disabled=false;
        status.textContent=coverage(); replay.disabled=!edges.length || !canMove();
        changed();
      }
    };
    check.onclick=refresh;
    replay.onclick=() => {
      if (!latest || Date.now()-Date.parse(latest.checkedAt)>FRESH) return void refresh();
      queue(edges.flatMap(edge=>edge.evidence).sort((a,b)=>b.blockNumber-a.blockNumber),true);
      status.textContent='Replaying checked history in violet, not a new payment. '+notice; changed();
    };
    const motion=root.matchMedia('(prefers-reduced-motion: reduce)');
    motion.addEventListener('change',()=>{pulses=[]; replay.disabled=!edges.length || !canMove(); changed();});
    document.addEventListener('visibilitychange',()=>{pulses=[]; latest=null; if (!document.hidden) void refresh();});
    root.setInterval(refresh,interval);
    void refresh();
  }
  function sources(edge) {
    return edge.evidence?.map(p => {
      if (p.kind!=='catalog') return `${p.role?e(p.role)+' · ':''}${p.url?link(p.url,p.label):e(p.label)}`;
      const timing=[p.at?.slice(0,10),p.block && link(`https://basescan.org/block/${p.block}`,`Base block ${p.block}`),
        p.tx && link(`https://basescan.org/tx/${p.tx}`,'Reported transaction')].filter(Boolean).join(' · ');
      return `${e(root.CanopyBaseInventory?.kinds[p.relation] || p.relation)} · ${e(p.role)}<br>${link(p.url,p.label)} · ${p.url.includes('/releases/download/')?'Release':'Source revision'} ${e(p.asOf.slice(0,10))}${timing?`<br>${e(p.when)}: ${timing}`:''}`;
    }).join('<br>') || e(edge.sourceLabel);
  }
  function section(node,graph,type='contract-link') {
    const entities=new Map(graph.projects.map(n=>[n.id,n]));
    const related=graph.associations.filter(a=>a.type===type && (a.source===node.id || a.target===node.id));
    const note=node.ledgerReview ? `<p class="weave-status">${e(node.ledgerReview)}</p>` : '';
    if (!related.length) return note || `<small>${type==='repo-contract'?'No repository evidence indexed here.':'No Base contracts linked to this project yet.'}</small>`;
    const rows=related.map(a=>{
      const other=entities.get(a.source===node.id?a.target:a.source);
      const catalog=a.evidence.filter(p=>p.kind==='catalog');
      const forProjects=type==='repo-contract' ? [...new Set(catalog.map(p=>p.projectId))].map(id=>entities.get(id)).filter(Boolean) : [];
      const roles=[...new Set(catalog.map(p=>root.CanopyBaseInventory?.kinds[p.relation] || p.relation))];
      const detail=catalog.length ? `<details class="weave-evidence" name="weave-${e(node.id)}-${e(type)}"><summary>${e(roles.join(' · '))} · sources &amp; dates</summary>
        ${forProjects.length?`<small>Project: ${forProjects.map(n=>nav(n)).join(' · ')}</small>`:''}<small>${sources(a)}</small></details>` : `<small>${sources(a)}</small>`;
      return `<div class="weave-link">${other ? nav(other) : ''}${detail}</div>`;
    }).join('');
    return `${note}<div${related.length>6?' class="weave-scroll"':''}>${rows}</div>`;
  }
  function receipts(node,graph) {
    if (node.contract && !node.contract.reader) return '<small class="weave-status">Address linked. No receipt reader for this contract yet.</small>';
    const byId=new Map(graph.projects.map(n=>[n.id,n]));
    const rows=currentEdges().flatMap(edge=>edge.evidence.filter(row=>node.id===edge.target || node.id===edge.source || node.id===row.projectId))
      .sort((a,b)=>b.blockNumber-a.blockNumber || b.logIndex-a.logIndex);
    return `<small class="weave-status" role="status">${e(coverage())}${rows.length>24?` Showing the newest 24 of ${rows.length} receipts.`:''}</small>`+(rows.length?`<ul class="weave-receipts">${rows.slice(0,24).map(row=>{
      const asset=W.assets[row.asset], amount=asset ? `${root.ethers.formatUnits(row.amount,asset[1])} ${asset[0]}` : '';
      const route=[byId.get(row.projectId),byId.get(W.cid(row.address)),byId.get(`decent-creator:${row.wallet}`)].filter(Boolean);
      return `<li><strong>${e(row.label)}${amount?' · '+e(amount):''}</strong><span>${route.map(n=>n.id===node.id?contractLabel(n):nav(n)).join(' → ')}</span>
        <small>${link(row.url,`Base receipt · log ${row.logIndex}`)} · ${link(row.source,'How identified')}</small></li>`;
    }).join('')}</ul>`:'');
  }
  function updateReceipts(slot,node,graph) {
    const next=slot.ownerDocument.createElement('template');
    next.innerHTML=receipts(node,graph);
    const status=slot.querySelector('.weave-status');
    if (status) status.textContent=next.content.querySelector('.weave-status').textContent;
    // Polling a new block must not steal focus from an unchanged receipt link.
    if (!status || slot.querySelector('ul')?.outerHTML!==next.content.querySelector('ul')?.outerHTML)
      slot.replaceChildren(next.content);
  }
  function marks(wrap) {
    const layer=document.createElement('div'), items=new Map();
    layer.className='contract-marks'; layer.setAttribute('aria-hidden','true'); wrap.append(layer);
    return places=>{
      const used=new Set();
      for (const {id,x,y,size,alpha} of places) {
        used.add(id);
        let item=items.get(id);
        if (!item) {
          item=document.createElement('span'); item.innerHTML=glyph(); item.dataset.contractMark=id; items.set(id,item); layer.append(item);
        }
        item.style.cssText=`width:${size}px;height:${size}px;opacity:${alpha};transform:translate(${x-size/2}px,${y-size/2}px)`;
      }
      for (const [id,item] of items) if (!used.has(id)) {item.remove();items.delete(id);}
    };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.CanopyLedgerThreads=api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
