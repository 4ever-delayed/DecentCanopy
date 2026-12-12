import { NFT, SELLER, ESCROW } from './supporter-connections.mjs';
import { MINTER, HASH } from './creator-history-index.mjs';
import { editionProjectId, projectEmblem } from './canopy-emblems.mjs';
import { expiry } from './creator-sale-inventory.mjs';
import market from './vendor/market/market-buy.mjs';

const creatorId = wallet => `decent-creator:${wallet}`;
const editionId = token => `supporter-edition:8453:${NFT}:${token}`;
const tokenId = id => typeof id === 'string' && /^(0|[1-9]\d{0,77})$/.test(id);
const natural = n => Number.isSafeInteger(n) && n >= 0;
const releaseWindow = 12 * 3600000; // Two scheduled Supporter inventory intervals.
const txLink = (tx, label) => ({ label, url: `https://basescan.org/tx/${tx}#eventlog` });
const publication = n => ({ label: `${n.name} · signed profile`, url: `https://gateway.pinata.cloud/ipfs/${n.creatorCid}` });
const path = (kind, label, route, detail, links) => ({ kind, label, route, detail, links });
export function editionRoutes(nodes, edges) {
  const kinds = new Map(nodes.map(n => [n.id,n.kind])), hosts = new Map(), projects = new Map(), links = new Map();
  const agency = nodes.find(n=>n.officeProject?.id==='decent-agency' && n.officeProject.role==='umbrella' && !n.creatorDraft);
  const evidence = edges.filter(e => (['held-edition','received-edition','purchased-edition'].includes(e.type) && kinds.get(e.source)==='creator' ||
    ['agency-mint-share','purchased-edition'].includes(e.type) && agency?.id===e.source) && kinds.get(e.target)==='edition' && kinds.get(creatorId(e.issuer))==='creator');
  function identify(map, id, value) { map.set(id, map.has(id) && map.get(id) !== value ? null : value); }
  for (const e of evidence) {
    identify(hosts, e.target, creatorId(e.issuer));
    if (kinds.get(e.projectId) === 'project') identify(projects, e.target, e.projectId);
  }
  for (const [id, host] of hosts) if (!host) hosts.delete(id);
  for (const e of evidence) {
    const host = hosts.get(e.target), project = projects.get(e.target);
    if (!host || !project || e.source === host || e.type==='agency-mint-share') continue;
    const key = `${e.source}|${project}`;
    if (!links.has(key)) links.set(key,{ source:e.source, target:project, type:'supports-project', sourceLabel:'Supporter edition connection', editions:[] });
    const editions = links.get(key).editions;
    if (!editions.includes(e.target)) editions.push(e.target);
  }
  for (const [source, target] of hosts) links.set(source,{ source, target, type:'issued-by', sourceLabel:'Edition issuer' });
  for (const e of edges) if (e.type === 'issued-by' && hosts.get(e.source) === e.target) links.delete(e.source);
  return { hosts, associations:[...links.values()] };
}
function append(map, key, value) {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(value);
}

// Only the verified publication overlay can supply the publisher leg. In particular an
// Office umbrella, an external planning card, and a project receiving wallet cannot.
function publications(graph, R) {
  const nodes = new Map(graph.projects.map(n => [n.id, n]));
  const publicNode = n => n && !n.creatorDraft && R.CID.test(n.creatorCid || '') && n.creatorRecord;
  const creators = new Map(graph.projects.filter(n => publicNode(n) && n.kind === 'creator' &&
    n.id === creatorId(n.creatorRecord.wallet)).map(n => [n.id, n]));
  const projects = new Map();
  for (const edge of graph.associations) {
    const signer = creators.get(edge.source), n = nodes.get(edge.target);
    if (edge.type !== 'creator-associated' || !signer || !publicNode(n) || n.kind !== 'project' ||
        signer.creatorCid !== n.creatorCid || n.creatorRecord.wallet !== signer.creatorRecord.wallet) continue;
    const record = signer.creatorRecord.projects.find(p => p.key === n.creatorProjectKey);
    if (record && n.id === R.projectId(signer.creatorRecord.wallet, record.key)) projects.set(n.id, { signer, n, record });
  }
  return { nodes, projects, creators };
}

function agencyScope(graph, { nodes, creators }) {
  const hub = nodes.get('office-project:decent-agency');
  if (hub?.officeProject?.role !== 'umbrella' || hub.creatorDraft) return null;
  const portfolio = new Set(), seeds = new Set([hub.id]), direct = new Set([hub.id]);
  for (const e of graph.associations) {
    if (e.type!=='office-reference' && (e.source === hub.id || e.target === hub.id)) direct.add(e.source === hub.id ? e.target : e.source);
    if (e.target === hub.id && e.type === 'office-context' && creators.has(e.source)) seeds.add(e.source);
    if (e.source === hub.id && e.type === 'office-project' && nodes.get(e.target)?.officeProject?.role === 'project' &&
        !nodes.get(e.target).creatorDraft) portfolio.add(e.target);
  }
  const wallet = hub.officeProject.ens === 'decentagency.eth' && graph.agencyWallet;
  if (wallet && creators.has(creatorId(wallet))) seeds.add(creatorId(wallet));
  return {hub, portfolio, seeds, direct};
}

function sharedPaths(graph, { nodes, projects, creators }, W, agency) {
  const paths = [], resources = new Map(), references = new Map();
  const resourcesInFamily = [];
  // Common currencies and collections in the reviewed Base inventory are not a
  // creator connection. Edition evidence must identify an individual series.
  const commonTokens = new Set([...Object.keys(W.assets), NFT, market.BASE.BNUT.toLowerCase(),
    market.BASE.DNFT_BUSKING.toLowerCase(), '0x4200000000000000000000000000000000000006']);
  for (const e of graph.associations) {
    const signed = projects.get(e.source), b = projects.get(e.target);
    const planned = agency && (agency.portfolio.has(e.source) || e.source === agency.hub.id);
    if (e.type === 'funding-pool' && e.claimedBy?.length) {
      const owner = n => !n?.creatorDraft && creators.get(creatorId(n?.creatorRecord?.wallet));
      const from = nodes.get(e.source), fund = nodes.get(e.target), left = owner(from), right = owner(fund);
      if (left && right && left !== right && fund.creatorFundKey && (signed || from.id===left.id)) {
        paths.push(path('fund', 'Declared funding relationship', [...new Set([left.id,from.id,fund.id,right.id])],
          `${e.note} This declaration is not a payout receipt.`,
          [left,right].filter(n=>e.claimedBy.includes(n.creatorRecord.wallet)).map(publication)));
      }
    }
    if (!signed && !planned) continue;
    if (e.type === 'collaboration' && signed && b) {
      const a = signed;
      const claims = [[a,b], [b,a]].filter(([from,to]) => from.record.related?.includes(to.n.id));
      for (const [from,to] of claims) append(references, to.n.id, from);
      if (!claims.length || a.signer === b.signer) continue;
      const [from,to] = claims[0];
      paths.push(path('project', 'Explicit project association', [from.signer.id,from.n.id,to.n.id,to.signer.id],
        claims.length === 2 ? 'Both signers listed the other project.' :
          `${from.signer.name} listed ${to.n.name} as related. Only that side signed this association.`,
        claims.map(([side]) => publication(side.signer))));
      continue;
    }
    const resource = nodes.get(e.target);
    if (!resource || resource.creatorDraft) continue;
    let links, a = signed;
    if (e.type === 'repository-link' && resource.kind === 'repository' && resource.github && resource.id === W.repoId(resource.github.fullName) &&
        signed?.record.repositories?.includes(`https://github.com/${resource.github.fullName}`)) {
      links = [publication(a.signer)];
    } else if (e.type === 'contract-link' && resource.kind === 'contract' && resource.contract?.chainId === W.BASE &&
        resource.id === W.cid(resource.contract.address) && !commonTokens.has(resource.contract.address)) {
      links = e.evidence?.filter(ev => (signed && ev.kind === 'signed') || ev.kind === 'deployment' ||
        ev.kind === 'catalog' && ev.projectId === e.source && ['use','deployment'].includes(ev.relation))
        .map(ev => ({ label: `${nodes.get(e.source).name} · ${ev.role || ev.label}`, url: ev.url }));
    } else if (planned && e.type === 'repository-link' && e.evidence?.some(ev=>ev.kind==='office') &&
        resource.github && resource.id === W.repoId(resource.github.fullName) && nodes.get(e.source).officeProject.repoURL?.toLowerCase()===resource.repoUrl) {
      a = null;
      links = e.evidence.filter(ev=>ev.kind==='office').map(({label,url})=>({label,url}));
    }
    if (!links?.length) continue;
    a ||= {n:nodes.get(e.source), signer:agency.hub};
    append(resources, resource.id, { ...a, links });
    if (planned || agency?.seeds.has(a.signer.id)) {
      const route = [...new Set([agency.hub.id,...(planned ? [] : [a.signer.id]),a.n.id,resource.id])];
      resourcesInFamily.push(path(resource.kind, resource.kind==='repository' ? 'Linked repository' : 'Linked Base contract',
        route,'Documented project resource; not proof of control or payment.',links));
    }
  }
  function join(groups, build) {
    for (const [via, legs] of groups) for (let i = 0; i < legs.length; i++) {
      for (const b of legs.slice(i+1)) if (b.signer !== legs[i].signer) {
        const a = legs[i];
        paths.push(build(via, a, b, [...new Set([a.signer.id, a.n.id, via, b.n.id, b.signer.id])]));
      }
    }
  }
  join(references, (_, a, b, route) => path('project', 'Same referenced project', route,
    'Each signer explicitly listed this project as related.', [publication(a.signer), publication(b.signer)]));
  join(resources, (via, a, b, route) => {
    const repo = nodes.get(via).kind === 'repository';
    return path(repo ? 'repository' : 'contract', repo ? 'Same repository' : 'Same Base contract', route,
      repo ? 'Both projects link this exact repository. Each source identifies who made the link.' : 'Both projects link this Base address. Each source describes its own role.',
      [...a.links, ...b.links]);
  });
  function repoPaths(edges) {
    const result = [];
    for (const e of edges) {
      if (e.type !== 'repository-reference' || !e.evidence?.length) continue;
      const links = e.evidence.map(({label,url})=>({label,url}));
      const detail = `${nodes.get(e.source)?.name} references ${nodes.get(e.target)?.name} on GitHub; not proof of personal contribution.`;
      if ([e.source,e.target].some(id=>nodes.get(id)?.kind!=='repository' || nodes.get(id).creatorDraft)) continue;
      if (agency) for (const [from,to] of [[e.source,e.target],[e.target,e.source]]) {
        for (const a of resources.get(from) || []) {
          if (!agency.portfolio.has(a.n.id) && !agency.seeds.has(a.signer.id)) continue;
          result.push(path('reference','Public repository reference',
            [...new Set([agency.hub.id,...(agency.portfolio.has(a.n.id) ? [] : [a.signer.id]),a.n.id,from,to])],detail,[...a.links,...links]));
        }
      }
      for (const a of resources.get(e.source) || []) for (const b of resources.get(e.target) || []) {
        if (a.signer === b.signer) continue;
        result.push(path('reference','Public repository reference',
          [...new Set([a.signer.id,a.n.id,e.source,e.target,b.n.id,b.signer.id])],
          detail,
          [...a.links,...links,...b.links]));
      }
    }
    return result;
  }
  return {paths,resourcesInFamily,repoPaths};
}

// Reads nothing. Shelf visits feed only results that their normal, scoped readers
// already checked; a later visit or offline transition invalidates late callbacks.
export function createCreatorTree(fixed, { records, weave, changed, now = Date.now }) {
  const index = publications(fixed, records), { creators, projects } = index;
  const agency = agencyScope(fixed,index);
  const shared = sharedPaths(fixed, index, weave, agency), visits = new Map(), inventories = new Map();
  if (agency && creators.has(creatorId(fixed.agencyWallet))) {
    const account=creators.get(creatorId(fixed.agencyWallet));
    if (agency.seeds.has(account.id)) shared.resourcesInFamily.push(path('identity','Published Agency wallet',
      [agency.hub.id,account.id],'This signing wallet matches the published Base address of decentagency.eth.',
      [publication(account),{label:'Agency address records',url:'https://explorer.ens.domains/decentagency.eth/records'}]));
  }
  if (agency) for (const {n,signer} of projects.values()) {
    if (agency.seeds.has(signer.id) && !agency.direct.has(n.id)) shared.resourcesInFamily.push(
      path('project','Published project',[agency.hub.id,signer.id,n.id],
        `${signer.name} published this project.`,[publication(signer)]));
  }
  function visit(n) {
    if (creators.size < 2 || !creators.has(n.id) || n.creatorDraft || n.creatorCid !== creators.get(n.id).creatorCid) return;
    const view = { facts: new Map() }, wallet = creators.get(n.id).creatorRecord.wallet;
    visits.set(n.id, view); changed();
    const current = () => visits.get(n.id) === view;
    return {
      balances(result, snapshot) {
        if (!current()) return;
        view.result = result?.wallet === wallet ? result : null;
        const chain = snapshot?.chains?.[8453];
        view.releaseUntil = ['ok','partial'].includes(chain?.status) ? Date.parse(chain.attemptedAt) + releaseWindow : 0;
        changed();
      },
      inventory(issuer, result) {
        if (!current() || !creators.has(creatorId(issuer))) return;
        if (result?.record?.wallet === issuer && result.record.revision === creators.get(creatorId(issuer)).creatorRecord.revision &&
            Number.isFinite(result.expiresAt)) inventories.set(issuer, result);
        else inventories.delete(issuer);
        changed();
      },
      activity(rows) {
        if (!current()) return;
        for (const t of rows) if (t.to === wallet && ['gift','mint-gift','purchase'].includes(t.kind) &&
            HASH.test(t.tx) && natural(t.block) && natural(t.index) && tokenId(t.tokenId)) {
          view.facts.set(`${t.tx}:${t.index}`, t);
        }
        changed();
      }
    };
  }
  function project(purchases, receipts = [], holderHistory, mintShares, references = []) {
    const time = now(), paths = [...shared.paths,...shared.repoPaths(references)], heldNodes = new Map(), heldLinks = new Map(), origins = new Map();
    const agencyPaths = shared.resourcesInFamily.slice();
    const balanceBlocks = new Map();
    let nextExpiry = Infinity;
    function origin(id, issuer, pid) {
      const signer = creators.get(creatorId(issuer));
      if (!signer) return;
      const p = projects.get(pid);
      // A verified issuer can be known even when there is no signed project leg.
      return { signer, project: p?.signer === signer ? p.n.id : null, id };
    }
    function remember(o) {
      if (!o) return;
      const was = origins.get(o.id);
      if (was === null || was && (was.signer !== o.signer || was.project && o.project && was.project !== o.project)) origins.set(o.id,null);
      else if (!was || o.project) origins.set(o.id,o);
    }
    function via(holder, o) { return [holder, o.id, o.project, o.signer.id].filter(Boolean); }
    const pyramid=mintShares && fixed.projects.find(n=>n.officeProject?.id==='decent-agency' && n.officeProject.role==='umbrella' && !n.creatorDraft);
    if (pyramid) for (const g of mintShares.gifts) {
      const p=projects.get(g.projectId), id=editionId(g.tokenId);
      if (!p || p.signer.creatorRecord.wallet!==g.issuer || !mintShares.agency || g.recipient!==mintShares.agency ||
          g.issuer===g.recipient || !HASH.test(g.txHash) || !tokenId(g.tokenId) || !natural(g.logIndex) ||
          !natural(g.blockNumber) || g.blockNumber>mintShares.through || !/^[1-9]\d{0,77}$/.test(g.quantity) ||
          !/^[1-9]\d{0,77}$/.test(g.total) || BigInt(g.total)/10n!==BigInt(g.quantity)) continue;
      remember(origin(id,g.issuer,g.projectId));
      heldNodes.set(id,{id,kind:'edition',track:'Editions',status:'active',name:`Supporter #${g.tokenId}`,raised:null,goal:null});
      heldLinks.set(`${pyramid.id}|${id}`,{source:pyramid.id,target:id,type:'agency-mint-share',issuer:g.issuer,projectId:g.projectId,
        sourceLabel:'Agency mint share',note:`Received ${g.quantity} of ${g.total} at mint (not a purchase).`,receipt:g.txHash,logIndex:g.logIndex});
      heldLinks.set(`${id}|${g.projectId}`,{source:id,target:g.projectId,type:'edition-of',sourceLabel:'Signed project mint'});
      agencyPaths.push(path('mint-share','Agency mint allocation',[pyramid.id,id,g.projectId,p.signer.id],
        `The Agency received ${g.quantity} of ${g.total} at mint; not a purchase or a current balance.`,[txLink(g.txHash,`Mint receipt · log ${g.logIndex}`)]));
    }
    const bought = new Map();
    for (const e of purchases?.associations || []) {
      if (e.type !== 'purchased-edition' || !creators.has(e.source) || !HASH.test(e.receipt) || !natural(e.logIndex)) continue;
      const o = origin(e.target, e.issuer, e.projectId);
      if (!o) continue;
      remember(o);
      if (e.source === o.signer.id) continue;
      bought.set(`${e.source}|${o.id}`, e);
      paths.push(path('purchase', 'Confirmed edition purchase', via(e.source,o),
        `${creators.get(e.source).name} bought this edition. This path does not establish a current balance or who received the proceeds.`,
        [txLink(e.receipt, `Base purchase · log ${e.logIndex}`)]));
    }
    for (const e of receipts) if (e.type === 'ledger-payout' && creators.has(e.target)) {
      for (const row of e.evidence) {
        const p = projects.get(row.projectId);
        if (!p || p.signer.id === e.target || e.source !== weave.cid(row.address) || e.target !== creatorId(row.wallet)) continue;
        paths.push(path('receipt', row.label, [p.signer.id,p.n.id,e.source,e.target],
          `${creators.get(e.target).name} received the project-attributed payout from the contract, not necessarily from the project signer.`,
          [txLink(row.txHash, `Base receipt · log ${row.logIndex}`), { label: 'How identified', url: row.source }]));
      }
    }
    // A sidecar binding or official creatorOf check already read on an open shelf
    // can identify a held edition without a purchase by this wallet (or any sale).
    for (const [issuer, result] of inventories) {
      if (result.expiresAt <= time) { inventories.delete(issuer); continue; }
      nextExpiry = Math.min(nextExpiry, result.expiresAt);
      for (const r of result.rows) {
        if (r.collection?.toLowerCase() !== NFT || !tokenId(r.tokenId)) continue;
        const sidecar = r.source === 'Creator project listing' && r.minter?.toLowerCase() === MINTER && r.market?.toLowerCase() === SELLER;
        if (!sidecar && !(r.source === 'Official collection escrow' && r.market?.toLowerCase() === ESCROW && projectEmblem(r))) continue;
        // Only the sidecar verified a project key. For official escrow use the
        // reviewed release tuple, never a listing's display/navigation hint.
        const id = editionId(r.tokenId), o = origin(id, issuer, editionProjectId(fixed.projects,issuer,sidecar ? r : {...r,projectKey:null}));
        if (o && (!sidecar || o.project)) remember(o);
      }
    }
    for (const [token, known] of holderHistory?.catalog || []) {
      const signer = known && creators.get(creatorId(known.issuer));
      if (signer) remember({ id:editionId(token), signer, project:known.projectId });
    }
    for (const [holder, {result, facts, releaseUntil}] of visits) {
      const wallet = creators.get(holder).creatorRecord.wallet;
      const obs = result?.observations?.find(o => o.chainId === 8453 && o.contract?.toLowerCase() === NFT && natural(o.block));
      if (!obs || !Array.isArray(result.holdings)) continue;
      let until;
      try { until = Math.min(expiry(obs.blockTime, time),expiry(Date.parse(result.checkedAt)/1000,time)); } catch { continue; }
      nextExpiry = Math.min(nextExpiry, until);
      balanceBlocks.set(holder,obs.block);
      for (const {token, quantity, block} of result.holdings) {
        if (block !== obs.block || token.chainId !== 8453 || token.contract?.toLowerCase() !== NFT ||
            !tokenId(token.tokenId) || !/^[1-9]\d{0,77}$/.test(quantity)) continue;
        const id = editionId(token.tokenId), history = [...facts.values()].filter(t => t.tokenId === token.tokenId && t.block <= block);
        const mintGift = history.find(t => t.kind === 'mint-gift');
        const series = { tokenId: token.tokenId, collection: NFT, metadataURI: typeof token.metadataUri === 'string'
          ? token.metadataUri.replace(/^https:\/\/(?:ipfs\.io|gateway\.pinata\.cloud)\/ipfs\//,'ipfs://') : '' };
        const issuer = token.creator?.toLowerCase();
        // This helper matches a reviewed release tuple and its specific issuer, not
        // the snapshot's guess at a project name or a planning association.
        const release = token.metadataStatus === 'ok' && releaseUntil > time && releaseUntil <= time+releaseWindow &&
          editionProjectId(fixed.projects, issuer, series);
        if (release) nextExpiry = Math.min(nextExpiry,releaseUntil);
        const o = origins.get(id) || (mintGift && origin(id,mintGift.giver,null)) || (release && origin(id,issuer,release));
        if (!o || origins.get(id) === null || o.signer.id === holder || mintGift && creatorId(mintGift.giver) !== o.signer.id ||
            release && creatorId(issuer) !== o.signer.id) continue;
        const name = `Supporter #${token.tokenId}`;
        heldNodes.set(id,{ id, kind:'edition', track:'Editions', status:'active', name, image:index.nodes.get(o.project)?.officeProject?.image, raised:null, goal:null });
        const links = [{ label:`Base balance · block ${block}`, url:`https://basescan.org/block/${block}` }];
        const types = new Set(), sale = bought.get(`${holder}|${id}`);
        if (sale && sale.block <= block) { types.add('purchase'); links.push(txLink(sale.receipt,'Purchase receipt')); }
        for (const t of history) {
          const type = t.kind === 'purchase' ? 'purchase' : 'gift';
          if (types.has(type)) continue;
          types.add(type); links.push(txLink(t.tx, type === 'purchase' ? 'Purchase receipt' : 'Gift receipt'));
        }
        const detail = `${creators.get(holder).name} held ${quantity} at Base block ${block}. ` + (types.size ?
          `Separate receipt evidence: ${[...types].join(' and ')}. Individual copies are not tracked.` : 'How it was acquired is unknown.');
        const target = o.project || o.signer.id;
        heldLinks.set(`${holder}|${id}`, { source:holder, target:id, type:'held-edition', issuer:o.signer.creatorRecord.wallet, projectId:o.project, sourceLabel:'Checked Base balance', note:detail });
        heldLinks.set(`${id}|${target}`, { source:id, target, type:o.project ? 'edition-of' : 'issued-by', sourceLabel:'Edition origin', balanceOrigin:true });
        paths.push(path('holding', 'Observed edition holding', via(holder,o), detail, links));
      }
    }
    if (holderHistory) {
      const { index:history } = holderHistory, exclude = new Set(history.platform);
      for (const [token, wallet, block] of history.holders) {
        const holder = creatorId(wallet), id = editionId(token);
        if (!creators.has(holder) || exclude.has(wallet) || heldLinks.has(`${holder}|${id}`) || bought.has(`${holder}|${id}`)) continue;
        const o = origins.get(id);
        if (!o?.signer || holder === o.signer.id) continue;
        heldNodes.set(id,{ id, kind:'edition', track:'Editions', status:'active', name:`Supporter #${token}`,
          image:index.nodes.get(o.project)?.officeProject?.image, raised:null, goal:null });
        const detail = `Received this edition by Base block ${block}. Not proof of a purchase or current balance.`;
        heldLinks.set(`${holder}|${id}`, { source:holder, target:id, type:'received-edition', issuer:o.signer.creatorRecord.wallet,
          projectId:o.project, sourceLabel:'Base transfer history', note:detail });
        const target = o.project || o.signer.id;
        heldLinks.set(`${id}|${target}`, { source:id, target, type:o.project ? 'edition-of' : 'issued-by', sourceLabel:'Edition origin' });
        paths.push(path('received','Received an edition',via(holder,o),detail,[{ label:`Base block ${block}`, url:`https://basescan.org/block/${block}` }]));
      }
    }
    const pairs = new Map();
    function pair(source,target,type,label,p) {
      const key = `${source}|${target}|${type}`;
      if (!pairs.has(key)) pairs.set(key,{source,target,type,sourceLabel:label,paths:[]});
      pairs.get(key).paths.push(p);
    }
    for (const p of paths) {
      const [source,target] = [p.route[0], p.route.at(-1)].sort();
      if (creators.has(source) && creators.has(target))
        pair(source,target,'creator-path','Paths between published creators',p);
      if (!agency) continue;
      // Only a primary Agency/steward leg qualifies. A connected peer is never a new seed.
      const reversed = [...p.route].reverse();
      const hops = p.route.at(-1)===agency.hub.id ? reversed : [p.route,reversed].find(([start,leg])=>
        agency.seeds.has(start) || agency.portfolio.has(leg) && projects.get(leg)?.signer.id===start);
      if (!hops) continue;
      const route = [agency.hub.id,...hops.slice(hops[0]===agency.hub.id || agency.portfolio.has(hops[1]) ? 1 : 0)];
      agencyPaths.push({...p,route});
    }
    if (agency) {
      const seen = new Set(), gifts = new Set([...heldLinks.values()].filter(e=>e.type==='agency-mint-share').map(e=>e.target));
      for (const p of agencyPaths) for (const [i,target] of p.route.entries()) {
        if (!i || agency.direct.has(target) || gifts.has(target)) continue;
        // Intermediate hops already have their own route; never attach a payout to a repo,
        // or every other project of a recipient. Only expose the specific peer project.
        if (i!==p.route.length-1 && index.nodes.get(target)?.kind!=='project' && !heldNodes.has(target) &&
            !purchases?.projects?.some(n=>n.id===target)) continue;
        const key = JSON.stringify([target,p]);
        if (seen.has(key)) continue;
        seen.add(key);
        pair(agency.hub.id,target,'agency-path','Documented Agency connection',p);
      }
    }
    return { projects:[...heldNodes.values()], associations:[...heldLinks.values(),...pairs.values()], nextExpiry, balanceBlocks };
  }
  return { visit, project, clear: () => { visits.clear(); inventories.clear(); } };
}
