(function (root) {
  'use strict';
  const e = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const https = value => {
    try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; }
    catch { return ''; }
  };
  function activeText(value) {
    // The signed text is immutable. Omit sunset sentences in this view only.
    return String(value || '').split(/(?<=[.!?])\s+|\n+/).filter(s => !/\bartizen\b/i.test(s)).join(' ').trim();
  }
  const tool = (attr, label, glyph, url = '') => {
    const tag = url ? 'a' : 'button';
    return `<${tag} class="creator-tool" ${url ? `href="${e(url)}" target="_blank" rel="noopener noreferrer"` : 'type="button"'} ${attr} title="${e(label)}" aria-label="${e(label)}">${glyph}</${tag}>`;
  };
  // GitHub's mark (Octicons, MIT) and DReach's ENS avatar replace text glyphs in the toolbar.
  const GITHUB = '<svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';
  const DREACH = '<img class="creator-tool-icon" src="dreach/web/assets/dreach-ens-avatar.webp" alt="" width="26" height="26">';
  const SITE = '<span data-site-favicon>◎</span>';
  const nav = (id, name) => `<button class="toolbar-btn" type="button" data-creator-view="${e(id)}">${e(name)}</button>`;
  const link = (label, url) => https(url) ? `<a href="${e(https(url))}" target="_blank" rel="noopener noreferrer">${e(label)} ↗</a>` : e(label);
  const section = (key, title, content, badge = '') => `<details class="project-leaf" name="project-panel-section" data-project-leaf="${key}"><summary>${e(title)}${badge}</summary><div class="project-leaf-body">${content}</div></details>`;
  const missing = (field, glyph) => tool(`data-construction="${field}" aria-haspopup="dialog" aria-controls="canopy-construction"`, `${field} not linked yet`, glyph);
  const mapButton = n => `<button type="button" class="related-entity" data-related-node="${e(n.id)}">${e(n.name)}</button>`;

  function mintShares(node,graph) {
    const rows = (graph.associations || []).filter(a=>a.type==='agency-mint-share' && (a.source===node.id || a.projectId===node.id))
      .map(a=>`<div class="weave-link"><button type="button" class="related-entity" data-related-node="${e(a.target)}">Agency mint share · edition #${e(a.target.split(':').at(-1))}</button>
        <small>${e(a.note)} ${link('Base receipt',`https://basescan.org/tx/${a.receipt}#eventlog`)}</small></div>`).join('');
    return rows || (node.officeProject?.role==='umbrella' ? '<small>No verified mint allocation in the available evidence.</small>' : '');
  }
  function agencySeries(node,graph) {
    const nodes = new Map((graph.projects || []).map(n=>[n.id,n]));
    const edges=graph.associations || [], family=new Set(edges.filter(e=>e.source===node.id && e.type==='office-project').map(e=>e.target));
    const editions = new Map(root.CanopyOfficeProjects?.agencyEditionOrigins([...nodes.values()]));
    for (const edge of edges) {
      if (edge.type!=='edition-of' || !family.has(edge.target) || nodes.get(edge.source)?.kind!=='edition') continue;
      const token=/^supporter-edition:8453:0xe63ec9f8228720baac2fd528c0a6d06b3dc5439b:(\d+)$/.exec(edge.source)?.[1];
      if (token) editions.set(token,!editions.has(token) || editions.get(token)?.projectId===edge.target ? {projectId:edge.target} : null);
    }
    return [...editions].flatMap(([token,origin])=>{
      const p = nodes.get(origin?.projectId);
      if (!p) return [];
      return `<div class="weave-link">${mapButton(p)}${link(`Edition #${token} on Base`,`https://basescan.org/nft/0xe63ec9f8228720baac2fd528c0a6d06b3dc5439b/${token}`)}</div>`;
    });
  }
  function updateAgencySeries(container,node,graph) {
    const leaf=container.querySelector('[data-agency-series]');
    if (!leaf) return;
    const rows=agencySeries(node,graph), html=rows.join('') || 'No project editions identified in the available catalog.';
    if (leaf.rendered===html) return;
    const active=leaf.contains(document.activeElement) && document.activeElement;
    leaf.innerHTML=html; leaf.rendered=html;
    const summary=leaf.closest('details').querySelector('summary');
    summary.textContent=`Project Supporter editions (${rows.length})`;
    if (active) ([...leaf.querySelectorAll('button,a')].find(el=>el.tagName===active.tagName && el.textContent===active.textContent) || summary).focus({preventScroll:true});
  }
  function agencyPanel(node,graph) {
    const nodes = new Map((graph.projects || []).map(n=>[n.id,n]));
    const edges = graph.associations || [], manager = nodes.get(edges.find(a=>a.type==='office-context' && a.target===node.id)?.source);
    const projects = edges.filter(a=>a.type==='office-project' && a.source===node.id).map(a=>nodes.get(a.target)).filter(Boolean);
    const name = 'decentagency.eth';
    const ens = root.DecentENS?.publishedSection(node,e,graph);
    return `<article class="decent-project-panel agency-passport"><header class="project-passport">
      <div class="project-hero"><img data-project-banner class="project-banner" hidden alt="">
      <span class="project-mark">△<img data-project-avatar hidden alt="A Decent Agency pyramid"></span><span class="project-kicker">Ecosystem creator</span></div>
      <div class="creator-tool-row project-tools" role="group" aria-label="Agency actions">${tool('','Open Agency ENS profile','◎',`https://explorer.ens.domains/${name}`)}
      ${https(node.officeProject.repoURL) ? tool('','Open Agency repository',GITHUB,node.officeProject.repoURL) : ''}${tool('data-project-share','Share the Agency on the map','↗')}</div>
      <h2 class="details-title">${e(node.name)}</h2><p class="project-lede">${name} · The projects, people and ledgers behind the Agency.</p>
      <p>Current steward: ${manager ? mapButton(manager) : 'No published steward profile linked.'}</p></header>
      <div data-agency-network></div>
      ${section('portfolio',`Projects (${projects.length})`,`<div class="project-grove-list">${projects.map(mapButton).join(' ')}</div>`)}
      ${section('editions','Project Supporter editions','<small>Catalogued by project, not the Agency wallet’s holdings or current listings.</small><div class="project-grove-list" data-agency-series></div>')}
      <section><h3>Received at mint</h3><div data-project-mint-shares>${mintShares(node,graph)}</div></section>
      ${ens ? section('ens','Agency ENS identity',ens) : ''}</article>`;
  }
  function render(node, graph = {}) {
    if (node.id==='office-project:decent-agency' && node.officeProject?.role==='umbrella') return agencyPanel(node,graph);
    const planned = node.officeProject, r = node.creatorRecord, p = node.giveth?.display || r?.projects.find(p => p.key === node.creatorProjectKey);
    const name = p?.name || planned?.name || node.name;
    const own = !!p && root.decentCanopyWallet?.address?.toLowerCase() === r.wallet;
    const signed = !!p && !node.creatorDraft && root.DecentCreatorRecords.CID.test(node.creatorCid || '');
    const repo = https(p?.repositories?.[0] || planned?.repoURL), website = https(p?.website || planned?.website);
    const creatorId = p && `decent-creator:${r.wallet}`;
    const attributes = signed ? `data-creator-wallet="${e(r.wallet)}" data-project-key="${e(p.key)}"` : '';
    const ownMint = own && signed;
    const overview = activeText(p?.description) || activeText(planned?.summary);
    const officeUrl = planned?.role !== 'profile' && https(planned?.url);
    const excerpt = overview.match(/^.{1,240}(?:[.!?](?=\s|$)|$)/u)?.[0] || (overview.length > 245 ? `${overview.slice(0,240).replace(/\s+\S*$/, '')}…` : overview);
    const face = `<span class="project-creator-face" aria-hidden="true">${p ? `${e(r.name.slice(0,1))}<img data-project-creator-avatar alt="" referrerpolicy="no-referrer" hidden>` : '♙'}</span>`;
    const people = p ? tool(`data-creator-view="${e(creatorId)}"`, `View ${r.name}’s creator panel`, face) : missing('Creator',face);
    const title = `<header class="project-passport"><div class="project-hero">
      <img data-project-banner class="project-banner" alt="" referrerpolicy="no-referrer" hidden>
      <span class="project-mark">${e(name.slice(0,1))}<img data-project-avatar hidden referrerpolicy="no-referrer" alt="${e(name)} project artwork"></span>
      <span class="project-kicker">${p ? node.creatorDraft ? 'Local draft' : `By ${e(r.name)}` : 'Planning Office'}</span>
      ${own ? `<button class="project-art-edit" type="button" data-creator-wallet="${e(r.wallet)}" data-creator-project-edit="${e(p.key)}" aria-label="Edit this project" title="Edit this project">✎</button>` : ''}
      </div><div class="creator-tool-row project-tools" role="group" aria-label="Project actions">
      ${people}${website ? tool('', 'Open project website', SITE, website) : `<span data-project-website-fallback>${missing('Website','◎')}</span>`}
      ${repo ? tool('', 'Open project repository', GITHUB, repo) : missing('Repository',GITHUB)}
      ${officeUrl ? tool('', 'Open project planning source', '⌂', officeUrl) : ''}
      ${own && signed ? tool(`data-ens-home="${e(r.wallet)}" data-ens-project="${e(p.key)}" aria-haspopup="dialog"`, p.ens ? 'ENS home · save updates' : 'Give this project an ENS home', '🪪<span class="ens-pending-dot" data-ens-pending hidden></span>') : ''}
      ${!node.creatorDraft ? tool('data-project-share', 'Share this project and map location', '↗') : ''}
      ${tool('data-dreach disabled aria-haspopup="dialog" aria-controls="canopy-dreach"', 'Open Decent OutReach', DREACH)}
      </div><h2 class="details-title">${e(name)}</h2>${excerpt ? `<p class="project-lede">${e(excerpt)}</p>` : ''}</header>`;
    const canAdopt = !p && planned?.adoptable && !planned.external && root.decentCanopyWallet?.address?.toLowerCase() === root.CanopyPlanningOffice?.JOLLY &&
      graph.projects?.some(n => n.kind === 'creator' && n.creatorCid && !n.creatorDraft && n.creatorRecord?.wallet === root.CanopyPlanningOffice.JOLLY);
    const launch = ownMint ? `<button type="button" class="project-mint-tile" data-creator-studio ${attributes} aria-haspopup="dialog"><span aria-hidden="true">✦</span><strong>Mint a new Supporter series</strong><small>Keep · List · Airdrop</small></button>` :
      canAdopt ? `<button type="button" class="toolbar-btn" data-office-adopt="${e(node.id)}">Add to my signed projects</button>` :
      own && node.creatorDraft ? '<button type="button" class="toolbar-btn" data-creator-open>Publish this project first</button>' : '';
    const tasks = (planned?.tasks || []).filter(t => activeText(t.title));
    const board = planned && planned.role !== 'profile' ? `${activeText(planned.summary) !== overview ? `<p>${e(activeText(planned.summary))}</p>` : ''}${tasks.length ? `<ul>${tasks.map(t => `<li>${link(activeText(t.title),t.url)}${t.status ? `<small>${e(t.status)}</small>` : ''}</li>`).join('')}</ul>` : ''}
      ${link('Planning source',officeUrl)}${planned.updatedAt ? `<small>Source updated · ${e(planned.updatedAt.slice(0,10))}</small>` : ''}` : '';
    const urls = (p?.repositories || []).map(url => link(url.replace('https://github.com/',''), url));
    const about = [overview && `<p>${e(overview)}</p>`, p?.status && `<small>Progress: ${e(p.status)}</small>`,website && link('Website', website), ...urls, board].filter(Boolean).join('');
    const updates = (r?.journey || []).filter(j => p && j.projectKey === p.key && j.type !== 'artizen-experience' && !root.DecentCreatorRecords.isLedger(j) && activeText(j.note));
    const connections = (graph.associations || []).filter(a => (a.source === node.id || a.target === node.id) && !['contract-link','creator-associated','agency-path'].includes(a.type))
      .map(a => ({a, other:graph.projects?.find(n => n.id === (a.source === node.id ? a.target : a.source))}))
      .filter(x => x.other && !/^(?:artizen-|curated-)/.test(x.other.id));
    const publishedEns = root.DecentENS?.publishedSection(node, e, graph) || '';
    const ens = publishedEns + (p ? root.DecentENS?.section(r.wallet, p, own, e, graph) || '' : '');
    const ensName = own && root.DecentENS?.nameFor(r.wallet,p);
    const reminder = ensName ? '<span class="project-review-badge" data-ens-review-badge hidden>Weekly check due</span>' : '';
    return `<article class="decent-project-panel">${title}${launch}
      ${node.giveth ? `<small>${e(node.giveth.status)} · ${link('Giveth',https(node.giveth.url))} Canopy edits take priority. The signed record is unchanged.</small>` : ''}
      <section class="project-editions" data-project-editions><h3>Supporter editions</h3>
      <div data-project-edition-offers role="status">Checking editions…</div></section><div data-project-mint-shares>${mintShares(node,graph)}</div>
      ${root.CanopyLedgerThreads ? section('ledgers','Project ledgers & receipts',
        root.CanopyLedgerThreads.section(node,graph) + (own ? `<button class="toolbar-btn" type="button" data-creator-wallet="${e(r.wallet)}" data-creator-project-edit="${e(p.key)}" data-edit-project-ledgers>Link or edit Base contracts</button>` : '') +
        `<div data-ledger-receipts>${root.CanopyLedgerThreads.receipts(node,graph)}</div>`) : ''}
      ${about || updates.length ? section('board','Project & planning',about + updates.map(j => `<p><small>${e(j.date)}</small>${e(activeText(j.note))}</p>`).join('')) : ''}
      ${connections.length ? section('connections','Canopy connections',connections.map(({a,other}) => `<div>${nav(other.id,other.name)}<small>${a.type === 'repository-link' && root.CanopyLedgerThreads ? root.CanopyLedgerThreads.sources(a) : e(a.sourceLabel || a.type)}</small></div>`).join('')) : ''}
      ${signed ? section('series','Minted series & receipts',`<div data-creator-series ${attributes}></div>`) : ''}
      ${ens ? section('ens','ENS & website records',ens,reminder) : ''}
      ${repo ? section('activity','Repository activity','<div data-project-activity></div>') : ''}
      <div data-project-sources></div></article>`;
  }
  // A connected website's own favicon replaces ◎: its declared <link rel=icon> when the site allows reading it
  // (GitHub Pages does), then favicon.ico beside the page and at the site root. Nothing loads → ◎ stays.
  const favicons = new Map();
  async function faviconCandidates(url) {
    const found = [];
    try {
      const response = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(6000) });
      if (response.ok && /html/i.test(response.headers.get('content-type') || '')) {
        const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
        const icons = [...doc.querySelectorAll('link[rel][href]')].filter(l => /(^|\s)(icon|apple-touch-icon)(\s|$)/i.test(l.getAttribute('rel')));
        const size = l => /svg/i.test(l.getAttribute('type') || l.getAttribute('href')) ? 1e4 : Math.max(0, ...(l.getAttribute('sizes') || '').split(/\s+/).map(v => parseInt(v, 10) || 0));
        icons.sort((a, b) => size(b) - size(a)).forEach(l => found.push(new URL(l.getAttribute('href'), response.url || url).href));
      }
    } catch { /* not readable cross-site; fall back to conventional paths */ }
    found.push(new URL('favicon.ico', url).href, new URL('/favicon.ico', url).href);
    return [...new Set(found.map(https).filter(Boolean))];
  }
  const loads = src => new Promise(resolve => {
    const img = new Image(); img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img.naturalWidth > 0); img.onerror = () => resolve(false); img.src = src;
  });
  function faviconFor(url) {
    if (!favicons.has(url)) favicons.set(url, faviconCandidates(url).then(async list => {
      for (const src of list) if (await loads(src)) return src;
      return '';
    }));
    return favicons.get(url);
  }
  function siteFavicons(container) {
    for (const slot of container.querySelectorAll('[data-site-favicon]:not([data-site-favicon-ready])')) {
      slot.dataset.siteFaviconReady = 'true';
      const url = https(slot.closest('a')?.href || '');
      if (url) void faviconFor(url).then(src => {
        if (src && slot.isConnected) slot.innerHTML = `<img class="creator-tool-icon is-favicon" src="${e(src)}" alt="" width="22" height="22" referrerpolicy="no-referrer">`;
      });
    }
  }
  function mount(container,node) {
    const panel = container.querySelector('.decent-project-panel');
    if (!panel || panel.dataset.ready) return;
    panel.dataset.ready = 'true';
    const site = panel.querySelector('[data-project-website-fallback]');
    const project = node.creatorRecord?.projects.find(p => p.key === node.creatorProjectKey);
    if (site && project?.ens) {
      root.DecentENS.artworkProfile(project.ens,true).then(profile => {
        if (site.isConnected && https(profile.website)) { site.innerHTML = tool('', 'Open project website', SITE, profile.website); siteFavicons(site); }
        else if (profile.notices?.length) site.title = profile.notices.join(' ');
      }, error => { site.title = `ENS website unavailable: ${error.message}`; });
    }
    siteFavicons(panel);
    for (const img of panel.querySelectorAll('.project-hero img,.project-creator-face img')) img.addEventListener('error', () => { img.hidden = true; });
    panel.querySelector('[data-project-share]')?.addEventListener('click', () => document.getElementById('share-details-view').click());
    const offers = panel.querySelector('[data-project-edition-offers]');
    if (panel.querySelector('[data-ens-review-badge]')) root.DecentENS?.mount(panel);
    if (offers) void import('./project-panel-editions.mjs').then(mod => mod.mount(offers,node)).catch(err => {
      console.warn('[Canopy project editions]',err); offers.textContent = 'Edition details unavailable.';
    });
    for (const leaf of panel.querySelectorAll('[data-project-leaf]')) leaf.addEventListener('toggle', () => {
      if (!leaf.open || leaf.dataset.loaded) return;
      leaf.dataset.loaded = 'true';
      if (leaf.dataset.projectLeaf === 'series') root.CanopyMintedSeries?.mount(leaf);
      if (leaf.dataset.projectLeaf === 'ens') root.DecentENS?.mount(leaf);
      if (leaf.dataset.projectLeaf === 'activity') root.CanopyRepositoryActivityUI?.mount(leaf.querySelector('[data-project-activity]'),node);
    });
    if (panel.querySelector('[data-project-sources]')) root.CanopyPublicSourceUI?.mount(panel.querySelector('[data-project-sources]'),node);
    panel.querySelector('[data-project-sources] > details')?.setAttribute('name','project-panel-section');
  }
  root.CanopyProjectPanel = { render, mount, activeText, siteFavicons, mintShares, updateAgencySeries };
}(typeof window === 'undefined' ? globalThis : window));
