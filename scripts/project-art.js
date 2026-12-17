(function (root) {
  'use strict';
  const records = typeof module !== 'undefined' && module.exports ? require('./creator-records') : root.DecentCreatorRecords;
  const images = typeof module !== 'undefined' && module.exports ? require('./creator-images') : root.DecentCreatorImages;
  const JOLLY = '0x807061df657a7697c04045da7d16d941861caabc';
  const QART = `decent-project:${JOLLY}:606f2aed-eb5b-40bb-841f-1abadca8f811`;
  const donorIds = new Set('planning-office artfi green-tea-party green-tea-hut subscriptions dlang escrow invoice jolly-sim-siddhi arduino-smarthome ucann jolly-sandbox airdrop nda umbrella-academy'.split(' '));
  // The original portfolio used these URLs before its reviewed project
  // marks existed. Match the *exact* product and URL; never infer by name/owner.
  const priorIcons = {
    'decent-canopy': 'https://thejollylama.github.io/DecentCanopy/assets/favicon.png',
    'decent-busking': 'https://thejollylama.github.io/DecentBusking/img/DBusker_in_Town_Square.jpeg',
    'big-nuten': 'https://thejollylama.github.io/BigNuten_Vanilla/img/BigNuten.png',
    'artfi': 'https://euc.li/artfi.thejollylama.eth',
    'qart-code': 'https://euc.li/qart-code.thejollylama.eth',
  };
  const bundled = /^assets\/(?:[\w-]+\/)*[\w-]+\.(?:webp|png|jpg|jpeg|svg)$/i;
  const ipfsFile = value => /^(?:ipfs:\/\/|https:\/\/(?:ipfs\.io|dweb\.link|gateway\.pinata\.cloud|w3s\.link)\/ipfs\/)(baf[a-z2-7]+(?:\/[^?#]*[^/?#])?)\/?$/
    .exec(String(value || ''))?.[1] || '';
  // A published image that is the reviewed ENS file itself shows its bundled, hash-checked preview.
  const reviewedFile = (value, art) => Boolean(art?.local && ipfsFile(value) && ipfsFile(value) === ipfsFile(art.uri));
  function safe(value, local = false) {
    if (local && bundled.test(value || '')) return value;
    try { return images.imageUrl(records.publicArtwork(value)); } catch { return ''; }
  }
  function catalogId(node) {
    if (node.kind === 'repository') return '';
    const office = node.officeProject;
    if (office && (node.id === `office-project:${office.id}` || node.creatorRecord?.wallet === JOLLY &&
        node.id === `decent-project:${JOLLY}:${node.creatorProjectKey}`)) return office.id;
    if (node.creatorRecord?.wallet === JOLLY && node.id === `decent-project:${JOLLY}:${node.creatorProjectKey}`)
      return root.CanopyOfficeProjects?.signedCatalogId?.(JOLLY,node.creatorProjectKey) || '';
    return node.agencyDetails && node.id === `agency-project:${node.agencyDetails.id}` ? node.agencyDetails.id : '';
  }
  function badge(node) {
    const name = String(node.name || node.id || '?'), words = name.replace(/([a-z])([A-Z])/g,'$1 $2').match(/[\p{L}\p{N}]+/gu) || [];
    const initials = (words.length > 1 ? words[0][0] + words[words.length-1][0] : name.slice(0,2)).toUpperCase();
    const hash = Array.from(node.id || name).reduce((h,c) => Math.imul(h ^ c.codePointAt(0), 16777619), 2166136261);
    const hue = (hash >>> 0) % 360;
    return { initials, color: `hsl(${hue} 43% 27%)`, label: `${name} · generated initials, not project artwork` };
  }
  function describe(node, ens) {
    const record = node.creatorRecord, p = node.giveth?.display || record?.projects?.find(p => p.key === node.creatorProjectKey);
    const id = catalogId(node), explicit = {}, fallbacks = {}, info = { explicit, fallbacks, name: '' };
    const add = (bag, slot, value, source, local = false) => {
      const url = safe(value, local);
      if (url) (bag[slot] ||= []).push({url, source});
    };
    const published = ens?.publishedProject?.(id);
    if (node.contract && node.linkedIdentity) {
      const link = node.linkedIdentity;
      info.name = ens?.validName?.(link.ens) || '';
      info.names = [info.name]; info.website = safe(link.website);
      add(explicit,'avatar',link.avatar,'Linked profile avatar');
      add(explicit,'banner',link.header,'Linked profile banner');
      return info;
    }
    if (node.kind !== 'repository') {
      const declared = p && ens?.nameFor?.(record.wallet,p,node), reviewed = ens?.validName?.(node.officeProject?.ens || node.agencyDetails?.ens || node.ens);
      info.name = declared || reviewed || '';
      // Do not override a signer's declared name. Otherwise a second exact,
      // documented name may have a media record missing from the primary one.
      info.names = p?.ens ? [info.name] : [...new Set([info.name, reviewed, ...(published?.names || []),
        id === 'decent-canopy' && 'decentcanopy.decentagency.eth'].filter(Boolean))];
    }
    const emblem = root.CanopyOfficeProjects?.emblemFor?.(id);
    const historic = p && priorIcons[id] === p.image;
    const approved = published && (!p?.ens || historic || published.names.includes(p.ens)) && ens.publishedProfile(published.names[0]);
    if (p) {
      if (!historic && !reviewedFile(p.image, approved?.artwork?.avatar)) add(explicit, 'avatar', p.image, node.creatorDraft ? 'Local project avatar' : node.giveth ? 'Giveth-linked project avatar' : 'Published project avatar');
      const banner = records.projectBanner(record, p.key);
      if (!reviewedFile(banner, approved?.artwork?.header)) add(explicit, 'banner', banner, node.creatorDraft ? 'Local project banner' : 'Published project banner');
    }
    if (approved) {
      const source = `Published ENS artwork · ${published.names[0]} · ${ens.publication.verifiedAt.slice(0,10)}`;
      add(explicit, 'avatar', approved.artwork.avatar?.local, source, true);
      add(explicit, 'banner', approved.artwork.header?.local, source, true);
    }
    if (id === 'decent-agency') add(explicit,'avatar','assets/creator-canopy/secret-pyramid.webp','A Decent Agency · Secret Pyramid',true);
    else if (emblem) add(explicit, 'avatar', emblem, 'Curated project emblem', true);
    if (donorIds.has(id)) add(fallbacks, 'avatar', `assets/project-art/${id}.webp`,
      ['airdrop','nda'].includes(id) ? 'Project website preview' : 'Project repository artwork', true);
    if (id === 'artfi' || id === 'green-tea-party') add(fallbacks, 'banner', `assets/project-art/${id}-banner.webp`, 'Project repository artwork', true);
    if (node.id === QART) {
      const source = 'https://raw.githubusercontent.com/TheJollyLaMa/qArt-code/246e8da017efc35471f447eb89403e42d04e942c/';
      add(fallbacks, 'avatar', source + 'favicon.png', 'qArt-code project favicon');
      add(fallbacks, 'banner', source + 'header_banner.jpeg', 'qArt-code website header');
    }
    if (historic) add(fallbacks,'avatar',p.image,'Earlier published project artwork');
    if (!id && !p && node.kind !== 'repository') add(fallbacks,'avatar',node.image,node.imageSource || 'Published artwork');
    const declaredCreator = node.kind === 'creator' && records.creatorIdentity(record);
    if (declaredCreator?.header) add(explicit,'banner',declaredCreator.header,'Creator profile banner');
    if (declaredCreator?.ens) {
      info.name = declaredCreator.ens; info.declaredCreator = true; info.website = safe(record.website);
      add(explicit,'avatar',record.avatar,'Creator profile avatar');
      return info;
    }
    const creator = node.kind === 'creator' && node.id === `decent-creator:${record?.wallet}` &&
      node.creatorCid && !node.creatorDraft && ens?.publication?.creators?.[record.wallet];
    if (creator) {
      info.name = creator.name;
      info.creatorSnapshot = true;
      add(fallbacks, 'avatar', creator.artwork.avatar.local, `ENS portrait snapshot · ${creator.observedAt.slice(0,10)}`, true);
      add(fallbacks, 'banner', creator.artwork.header.local, `ENS banner snapshot · ${creator.observedAt.slice(0,10)}`, true);
    }
    return info;
  }
  let resolver;
  const mounts = new WeakMap();
  function mount(container, node) {
    if (!resolver || !container) return;
    for (const img of container.querySelectorAll('img[data-project-avatar],img[data-project-banner],img[data-project-creator-avatar]')) {
      const creator = img.hasAttribute('data-project-creator-avatar'), ref = creator ?
        (node.creatorProjectKey && node.creatorRecord ? `decent-creator:${node.creatorRecord.wallet}` : null) : img.dataset.artFor;
      const target = ref ? root.GTPData?.getProjectById(ref) : !creator && node;
      const slot = img.hasAttribute('data-project-banner') ? 'banner' : 'avatar';
      const state = target && resolver.get(target, true), mark = target && badge(target);
      mounts.set(img,state);
      const host = img.parentElement;
      if (mark && slot === 'avatar') {
        host.style.backgroundColor = mark.color;
        const text = Array.from(host.childNodes).find(el => el.nodeType === 3 && el.textContent.trim());
        if (text) text.textContent = mark.initials;
        else host.prepend(img.ownerDocument.createTextNode(mark.initials));
      }
      function paint() {
        if (mounts.get(img) !== state || !img.isConnected) return;
        const url = state?.[slot], source = slot === 'banner' ? state?.bannerSource : state?.source;
        img.hidden = !url;
        if (!url) img.removeAttribute('src');
        else if (img.getAttribute('src') !== url) { img.referrerPolicy = 'no-referrer'; img.src = url; }
        img.dataset.artSource = source || 'none';
        if (slot === 'avatar' && target) host.title = url ? `${target.name} · ${source}` : mark.label;
      }
      paint();
      if (state?.status === 'loading') { state.initial.then(paint); state.ready.then(paint); }
    }
  }
  const api = { safe, describe, badge, mount, use: model => { resolver = model; }, get: node => resolver?.get(node) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CanopyProjectArt = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
