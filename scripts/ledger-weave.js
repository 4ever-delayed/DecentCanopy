(function (root) {
  'use strict';
  const R = typeof module !== 'undefined' && module.exports ? require('./creator-records') : root.DecentCreatorRecords;
  const BASE = 8453, ROUTER = '0x8ecca903e2a6daa8ccbb933700e4f2c58c44a4b5', ESCROW = '0x20c08f2e877389d68cfbcf49664211e8ce9554ec';
  const USDC = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
  const assets = { [USDC]: ['USDC', 6], '0x44c4516768e47cd97cff2561b81a74699f23f8ec': ['ART', 18],
    '0x0000000000000000000000000000000000000000': ['ETH', 18], '0xd3244ac3552e983bdf2b9dd5c0fe51410447b778': ['Ommm', 18] };
  const signer = '0x807061df657a7697c04045da7d16d941861caabc';
  const BUSKING = R.projectId(signer,'cd695985-650e-472e-8f3b-64cbb9a7f682'), CANOPY = R.projectId(signer,'0e78af11-6bb7-4907-aeb4-23f6ce3ed0e6');
  const busSource = 'https://github.com/TheJollyLaMa/DecentBusking/blob/6f32659beba992c492f6772fac475dd83fec11a3/';
  const watchParty = '0xb3dcff996eb00e0b59b05d9748e75a7b6cd4b90e';
  const watchPartyBus = 'https://github.com/TheJollyLaMa/DecentBusking/blob/5b9e77b3fc04e5b91bfec65c3adea98672b42815/';
  const campaignFunds = 'https://github.com/TheJollyLaMa/DecentBusking/blob/cea0e04bf2f155172907139b771111697e8c2dd5/js/settlement-funds.mjs';
  const sources = {
    bus: busSource + 'js/creator-earnings.mjs', canopy: 'https://github.com/TheJollyLaMa/DecentCanopy/blob/4c47219b3517bb24a1651c3f1f2045ad6d55c5b0/payroll-assets.json',
    escrow: 'https://github.com/TheJollyLaMa/DecentMarket/blob/a617442380f7b8f19ac6f8b6ac8e0890c41c9935/deployments/live-performance-escrow-base.json',
    booking: busSource + 'docs/deployments/2026-11-10-within-pilot-funding.json', busEscrow: busSource + 'discord-bot/.env.example',
    router: 'https://github.com/TheJollyLaMa/ArtFi/blob/843e770fafb9ca701e35c8d4f509cd005f32b77d/contracts/ArtFiSettlementRouter.sol'
  };
  const deployments = {
    [ROUTER]: { name:'Settlements Router', start:51852000, source:sources.router },
    [ESCROW]: { name:'Live Performance Escrow', start:52942855, source:sources.escrow }
  };
  const funds = [
    ['dbusk-pinners', 'IPFS pinning fund', BUSKING], ['dbusk-live-performers','Live performers fund',BUSKING],
    ['dbusk-repo-dev','Busking repo development fund',BUSKING], ['dbusk-playback','Playback fund',BUSKING],
    ['dbusk-top10','Top 10 fund',BUSKING], ['decentcanopy-repo-dev','Canopy repo development fund',CANOPY],
    ['dbusk-referrals','Busking referral fund',BUSKING,campaignFunds], ['dbusk-promotionals','Promotional fund',BUSKING,campaignFunds],
    ['dbusk-pinner-campaigns','Pinner campaign fund',BUSKING,campaignFunds]
  ];
  const booking = 'friday-live-performance:2026-11-13:withinthevacuum';
  const documented = [
    [BUSKING,ROUTER,'Payroll and pinning funds',sources.bus], [CANOPY,ROUTER,'Development payroll',sources.canopy],
    [BUSKING,ESCROW,'Performer booking fees',sources.busEscrow]
  ];
  const addr = /^0x[0-9a-f]{40}$/, hash = /^0x[0-9a-f]{64}$/;
  const cid = a => `evm-contract:${BASE}:${a}`;
  const repoId = r => `github-repo:${r}`;
  const eventId = e => `${BASE}:${e.address}:${e.txHash}:${e.logIndex}`;
  const txUrl = e => `https://basescan.org/tx/${e.txHash}#eventlog`;
  const published = n => !n.creatorDraft && R.CID.test(n.creatorCid || '') && !!n.creatorRecord;
  const provenance = (kind,label,url) => ({kind,label,url});
  function project(graph, inventory) {
    const nodes = new Map(graph.projects.map(n => {
      if (n.contract && n.linkedIdentity) { const {linkedIdentity,...base} = n; return [n.id,base]; }
      return [n.id,n];
    })), links = new Map(), other = [];
    const cards = new Map(inventory?.projects.map(p=>[p.id,p]));
    const catalogNodes = new Map();
    function link(source,target,type,ev,note) {
      const id = [source,target,type].join('|');
      if (!links.has(id)) links.set(id,{source,target,type,note,evidence:[]});
      const e = links.get(id);
      if (!e.evidence.some(p => p.kind === ev.kind && p.url === ev.url && p.role === ev.role &&
        p.relation === ev.relation && p.projectId === ev.projectId)) e.evidence.push(ev);
      e.sourceLabel = e.evidence.map(p => p.label).join(' · ');
      return e;
    }
    for (const edge of graph.associations) {
      if (edge.type === 'contract-link' || edge.type === 'repo-contract') continue;
      if (edge.type !== 'repository-link') { other.push(edge); continue; }
      const n = nodes.get(edge.source), target = nodes.get(edge.target);
      if (!n || !target?.github) continue;
      const evidence = edge.evidence?.length ? edge.evidence : [provenance(n.creatorDraft ? 'draft' : 'signed',edge.sourceLabel,
        published(n) ? `https://gateway.pinata.cloud/ipfs/${n.creatorCid}` : '')];
      for (const ev of evidence) {
        const projected = link(n.id,target.id,edge.type,ev,edge.note);
        if (edge.decentClaim) projected.decentClaim = edge.decentClaim;
      }
    }
    function contract(n,address,label,ev,name) {
      const id = cid(address), known = deployments[address];
      const fallback=`Base contract ${address.slice(0,8)}…${address.slice(-4)}`;
      if (!nodes.has(id)) nodes.set(id,{id,name:known?.name || name || fallback,
        kind:'contract',track:'Contracts',status:'not-reported',raised:null,goal:null,
        description:'A linked address on Base. A project link is not proof of control or payment.',
        contract:{chainId:BASE,address,reader:!!known},tags:[address,'Base',known ? 'receipt reader' : 'declared address']});
      else if (name && nodes.get(id).name===fallback) nodes.set(id,{...nodes.get(id),name});
      link(n.id,id,'contract-link',{...ev,role:label},label);
    }
    for (const n of graph.projects.filter(n => n.kind === 'project')) {
      const p = n.officeProject;
      if (p?.id === 'decent-busking' || p?.id === 'dmtv') {
        const radio = p.id === 'decent-busking';
        contract(n,watchParty,radio ? 'Watch-party booking escrow' : 'Watch-party scheduler in the Busking DMTv player',
          provenance('deployment',radio ? 'Busking worker configuration' : 'DMTv scheduler uses the configured escrow',
            watchPartyBus + (radio ? 'discord-bot/.env.example#L112' : 'js/dmtv.mjs#L311')), 'Watch-party escrow');
      }
      const row = cards.get(p?.id);
      if (row && (p.repoURL || '') === (row.repo ? `https://github.com/${row.repo}` : '')) {
        catalogNodes.set(p.id,n);
        if (row.note) nodes.set(n.id,{...n,ledgerReview:row.note});
      }
      if (p?.repoURL && p.role !== 'profile') {
        const url = R.repository(p.repoURL), fullName = url.slice('https://github.com/'.length), id = repoId(fullName);
        if (!nodes.has(id)) nodes.set(id,{id,kind:'repository',track:'Repositories',status:'not-reported',name:fullName,
          repoUrl:url,github:{fullName,url},raised:null,goal:null,description:'A public repository referenced by one or more projects.'});
        link(n.id,id,'repository-link',provenance('office','Planning Office',p.sourceURL),'Public planning reference; not ownership or a contribution.');
      }
      for (const [owner,address,label,source] of documented) if (n.id === owner && published(n))
        contract(n,address,label,provenance('deployment','Published project configuration',source));
      if (n.id === 'office-project:decent-settlements-router' && p?.id === 'decent-settlements-router')
        contract(n,ROUTER,'Shared router implementation',provenance('deployment','Router source and deployment configuration',sources.canopy));
      for (const l of R.projectLedgers(n.creatorRecord,n.creatorProjectKey)) contract(n,l.address,l.label,
        provenance(n.creatorDraft ? 'draft' : 'signed',n.creatorDraft ? 'Local draft' : 'Creator-signed link',published(n) ? `https://gateway.pinata.cloud/ipfs/${n.creatorCid}` : ''));
    }
    // All Office project and repository nodes must exist before resolving cross-repo evidence.
    for (const l of inventory?.links || []) {
      const n=catalogNodes.get(l.project);
      if (!n) continue;
      const s=inventory.sources[l.source], ev={kind:'catalog',label:s.repo,url:s.url,asOf:s.asOf,
        relation:l.kind,role:l.role,projectId:n.id,when:l.when,at:l.at,block:l.block,tx:l.tx};
      contract(n,l.address,l.role,ev,l.name);
      const source=repoId(s.repo);
      if (nodes.get(source)?.github) link(source,cid(l.address),'repo-contract',ev,'Repository documents this address; not proof of ownership or a payment.');
    }
    const publicTargets = new Set([...links.values()].filter(e=>e.evidence.some(p=>p.kind!=='draft')).map(e=>e.target));
    const parents = new Map();
    for (const edge of links.values()) if (edge.type === 'contract-link')
      parents.set(edge.target, parents.has(edge.target) ? null : nodes.get(edge.source));
    for (const [id,parent] of parents) {
      if (!parent || !published(parent) && !parent.creatorDraft) continue;
      const record = parent.creatorRecord, p = record?.projects?.find(p => p.key === parent.creatorProjectKey);
      if (!p) continue;
      const creator = R.creatorIdentity(record);
      if (!p.ens && !creator.ens) continue;
      const linkedIdentity = p.ens ? {ens:p.ens,avatar:p.image,header:R.projectBanner(record,p.key),website:p.website,label:p.name} :
        {ens:creator.ens,avatar:record.avatar,header:creator.header,website:record.website,label:record.name};
      nodes.set(id,{...nodes.get(id),linkedIdentity});
    }
    return {...graph,projects:[...nodes.values()].map(n=>['contract','repository'].includes(n.kind) && !publicTargets.has(n.id) ?
      {...n,creatorDraft:true} : n),associations:[...other,...links.values()]};
  }
  function scope(graph) {
    const wallets = new Set(graph.projects.filter(n => n.kind === 'creator' && published(n) && n.id === `decent-creator:${n.creatorRecord.wallet}`).map(n => n.creatorRecord.wallet));
    const projects = new Map();
    for (const e of graph.associations) if (e.type === 'contract-link' && e.evidence.some(p => p.kind !== 'draft' && p.kind !== 'catalog')) {
      const a = e.target.split(':')[2];
      if (deployments[a] && cid(a) === e.target) {
        if (!projects.has(a)) projects.set(a,new Set());
        projects.get(a).add(e.source);
      }
    }
    return {wallets,projects};
  }
  const natural = n => Number.isSafeInteger(n) && n >= 0;
  function classify(e, eth) {
    if (e?.chainId !== BASE || !deployments[e.address] || !hash.test(e.txHash) || !hash.test(e.blockHash) ||
        !natural(e.blockNumber) || e.blockNumber < deployments[e.address].start || !natural(e.blockTime) ||
        !natural(e.logIndex) || !addr.test(e.wallet) || e.id !== eventId(e)) throw new Error('Invalid Base receipt identity.');
    if (e.address === ROUTER && e.event === 'ContributorApprovalUpdated' && typeof e.approved === 'boolean' && hash.test(e.githubIdHash))
      return {type:'ledger-permission',label:e.approved ? 'Router permission granted' : 'Router permission revoked', source:sources.router};
    if (!Object.hasOwn(assets,e.asset) || typeof e.amount !== 'string' || !/^[1-9][0-9]{0,77}$/.test(e.amount) ||
        BigInt(e.amount) >= 1n << 256n) throw new Error('Invalid payout asset or amount.');
    if (e.address === ROUTER && e.event === 'PayrollPaid' && [e.workReference,e.repositoryIdHash,e.contributorIdHash,e.metadataHash].every(v => hash.test(v))) {
      const f = funds.find(([slug]) => eth.id(slug) === e.fundId);
      if (f) return {type:'ledger-payout',label:`Paid from ${f[1]}`,projectId:f[2],source:f[3] || (f[2] === CANOPY ? sources.canopy : sources.bus)};
    }
    if (e.address === ESCROW && e.event === 'PerformancePaid' && e.asset === USDC && hash.test(e.bookingId) && hash.test(e.termsHash)) {
      // Booking IDs alone don't authenticate their origin. Bind all publicly documented terms.
      const pilot = e.bookingId === eth.id(booking) && e.wallet === '0x405bb3cdf23833bb27bad6629b7cd4f01688235f' && BigInt(e.amount) <= 20000000n &&
        e.termsHash === '0xf2b2a6f65f7496a189abe438d6ef36eb0be29ff4b5608aeb0a9f4d6e19c2199d';
      return {type:'ledger-payout',label:'Performer fee claimed',projectId:pilot ? BUSKING : null,source:pilot ? sources.booking : sources.escrow};
    }
    throw new Error('Event does not match a supported project ledger.');
  }
  function threads(graph, events, eth, {publishedBookings=false}={}) {
    const watch = scope(graph), groups = new Map(), seen = new Map();
    for (const row of events) {
      const role = classify(row,eth), owners = watch.projects.get(row.address);
      if (!owners || !watch.wallets.has(row.wallet) || role.projectId && !owners.has(role.projectId)) continue;
      // Only the project checkpoint also matched the public booking's performer,
      // paid units and terms hash. A live escrow event alone has no project leg.
      if (publishedBookings && !role.projectId && row.event==='PerformancePaid' && owners.has(BUSKING) &&
          typeof row.buskingBooking==='string' && eth.id(row.buskingBooking)===row.bookingId) {
        Object.assign(role,{projectId:BUSKING,source:'https://decentbusking.onrender.com/api/live-bookings'});
      }
      if (seen.has(row.id)) {
        if (JSON.stringify(seen.get(row.id)) !== JSON.stringify(row)) throw new Error('Conflicting Base receipt evidence.');
        continue;
      }
      seen.set(row.id,row);
      const source = cid(row.address), target = `decent-creator:${row.wallet}`, key = `${source}:${target}:${role.type}`;
      if (!groups.has(key)) groups.set(key,{source,target,type:role.type,sourceLabel:'Base receipt checked by Canopy relay',evidence:[]});
      groups.get(key).evidence.push({...row,...role,projectId:role.projectId || null,url:txUrl(row)});
    }
    return [...groups.values()];
  }
  const api = {BASE,ROUTER,ESCROW,USDC,assets,deployments,funds,booking,sources,BUSKING,CANOPY,cid,repoId,eventId,project,scope,classify,threads};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CanopyWeave = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
