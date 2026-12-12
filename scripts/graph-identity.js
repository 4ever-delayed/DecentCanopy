(function (root) {
  'use strict';
  const projectArt = typeof module !== 'undefined' && module.exports ? require('./project-art') : root.CanopyProjectArt;
  const identity = (node, ens) => projectArt.describe(node, ens);
  function create({ ens, primaryName, loadImage, changed = () => {}, repaint = () => {}, warn = console.warn, now = Date.now }) {
    const states = new Map(), images = new Map(), descriptions = new WeakMap(), jobs = [];
    let active = 0;
    const image = url => {
      if (!images.has(url) || now() - images.get(url).at >= 300000) {
        if (images.size >= 256 && !images.has(url)) images.delete(images.keys().next().value);
        images.set(url, { promise: loadImage(url), at: now() });
      }
      return images.get(url).promise;
    };
    async function trySlot(state, slot, candidates) {
      for (const {url, source, ensAvatar} of candidates || []) {
        try {
          const loaded = await image(url);
          state[slot] = url;
          if (slot === 'avatar') { state.image = loaded; state.source = source; state.ensAvatar = !!ensAvatar; }
          else state.bannerSource = source;
          return true;
        } catch (error) {
          state.notices.push(`${source}: image unavailable.`);
          warn('[Canopy identity] Image unavailable.', source, error);
        }
      }
      return false;
    }
    async function resolve(node, info, state, locked) {
      if (node.kind === 'creator' && !info.declaredCreator && node.creatorCid && !node.creatorDraft && node.creatorRecord?.wallet && primaryName) {
        try { state.name = await primaryName(node.creatorRecord.wallet) || info.name; }
        catch (error) { state.name = info.name; warn('[Canopy identity] Primary ENS unavailable.', error); }
      }
      const names = node.kind === 'creator' ? [state.name] : info.names || [];
      for (const name of names) {
        if (!name || locked.avatar && locked.banner) break;
        try {
          const art = await ens.artworkProfile(name,!!(node.linkedIdentity || info.declaredCreator) && !state.website);
          if (!state.website && art.website) state.website = projectArt.safe(art.website);
          for (const notice of art.notices || []) {
            state.notices.push(notice);
            warn('[Canopy identity]', name, notice);
          }
          await Promise.all(['avatar','banner'].map(async slot => {
            const url = projectArt.safe(slot === 'avatar' ? art.avatar : art.header);
            if (!locked[slot] && url) locked[slot] = await trySlot(state, slot, [{ url, source: `ENS ${slot} · ${name}`, ensAvatar: slot === 'avatar' }]);
          }));
        } catch (error) {
          state.notices.push('ENS artwork unavailable.');
          warn('[Canopy identity] ENS lookup unavailable.', name, error);
        }
      }
      state.status = 'ready';
      state.checkedAt = now();
      if (states.get(node.id)?.state === state) changed(node.id);
    }
    function drain() {
      while (active < 4 && jobs.length) {
        const job = jobs.shift();
        active++;
        resolve(job.node, job.info, job.state, job.locked).finally(() => { job.done(); active--; drain(); });
      }
    }
    function get(node, priority = false) {
      // The layout mutates coordinates every frame, not identity. New graph
      // snapshots have new node objects; cache the descriptor, not the layout.
      if (!descriptions.has(node)) {
        const info = identity(node, ens);
        descriptions.set(node, { info, key: JSON.stringify([node.name,node.creatorCid,node.creatorDraft,info]) });
      }
      const {info,key} = descriptions.get(node);
      const saved = states.get(node.id);
      if (!saved || saved.key !== key || (saved.state.status === 'ready' && now() - saved.state.checkedAt >= 300000)) {
        const state = { status: 'loading', name: info.name, website:info.website || '', avatar: '', banner: '', source: '', bannerSource: '', image: null, notices: [], checkedAt: 0,
          badge: projectArt.badge(node) };
        states.set(node.id, { key, state });
        const locked = {};
        // Local project marks do not wait behind a slow RPC or unrelated name.
        state.initial = Promise.all(['avatar','banner'].map(async slot => {
          locked[slot] = await trySlot(state, slot, info.explicit[slot]);
          if (!locked[slot]) await trySlot(state, slot, info.fallbacks[slot]);
        })).then(() => {
          if (info.creatorSnapshot && state.source.startsWith('ENS portrait snapshot')) state.ensAvatar = true;
          repaint();
          if (info.explicit.banner?.length && node.kind === 'creator' && states.get(node.id)?.state === state) changed(node.id);
        });
        state.ready = state.initial.then(() => new Promise(done => {
          jobs[priority ? 'unshift' : 'push']({ node, state, info, locked, done }); drain();
        }));
      } else if (priority) {
        const i = jobs.findIndex(job => job.state === saved.state);
        if (i > 0) jobs.unshift(...jobs.splice(i,1));
      }
      return states.get(node.id).state;
    }
    function mount(container, node) {
      projectArt.mount(container,node);
      container.querySelector('[data-map-identity]')?.remove();
      const state = get(node), section = container.ownerDocument.createElement('section');
      section.dataset.mapIdentity = node.id;
      section.className = 'map-identity';
      const addImage = (url, className, alt) => {
        if (!url) return;
        const img = container.ownerDocument.createElement('img');
        img.src = url; img.className = className; img.alt = alt; img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', () => {
          img.hidden = true;
          const note = container.ownerDocument.createElement('p');
          note.textContent = `${alt} unavailable.`; section.appendChild(note);
        }, { once: true });
        section.appendChild(img);
      };
      const portraits = container.querySelector('[data-creator-portraits]');
      if (state.website && !node.creatorRecord?.website) {
        const site = container.ownerDocument.createElement('a');
        site.href = state.website; site.target = '_blank'; site.rel = 'noopener noreferrer'; site.className = 'toolbar-btn';
        site.textContent = node.linkedIdentity ? 'Linked profile website ↗' : 'Website ↗'; section.appendChild(site);
      }
      if (portraits) {
        section.className = 'creator-identity-art';
        if (state.banner) addImage(state.banner, 'creator-ens-banner', `${node.name} · ${state.bannerSource}`);
        else if (state.notices.includes('Creator profile banner: image unavailable.')) {
          const notice = container.ownerDocument.createElement('small');
          notice.textContent = 'The published profile banner could not be loaded.'; section.append(notice);
        }
        const signed = projectArt.safe(node.creatorRecord?.avatar);
        if (signed) addImage(signed, 'creator-signed-portrait', `${node.name} · profile portrait`);
        else if (!state.ensAvatar) {
          const initial = container.ownerDocument.createElement('span');
          initial.className = 'creator-signed-portrait'; initial.textContent = node.name.slice(0, 1); section.append(initial);
        }
        if (state.ensAvatar) addImage(state.avatar, 'creator-ens-portrait', `${state.name} · ENS avatar`);
        if (state.name) {
          const a = container.ownerDocument.createElement('a');
          a.href = `https://app.ens.domains/${encodeURIComponent(state.name)}`; a.target = '_blank'; a.rel = 'noopener noreferrer';
          a.className = 'creator-primary-name'; a.textContent = state.name; section.append(a);
        }
        portraits.replaceChildren(section);
        return;
      }
      addImage(state.banner, 'map-identity-banner', `${node.name} · ${state.bannerSource}`);
      addImage(state.avatar, 'map-identity-avatar', `${node.name} · ${state.source}`);
      if (state.name) {
        const link = container.ownerDocument.createElement('a');
        link.href = `https://app.ens.domains/${encodeURIComponent(state.name)}`;
        link.textContent = state.name; link.target = '_blank'; link.rel = 'noopener noreferrer';
        section.appendChild(link);
      }
      const caption = container.ownerDocument.createElement('p');
      caption.className = 'details-muted';
      caption.textContent = state.status === 'loading' ? 'Loading public identity artwork…'
        : [state.source || 'No available avatar; map shape retained.', ...state.notices,
          node.linkedIdentity ? `Identity of linked profile: ${node.linkedIdentity.label}. Not proof of contract ownership.` :
          state.name ? 'Steward/creator-associated ENS name, not proof of ownership.' : ''].filter(Boolean).join(' ');
      section.appendChild(caption);
      container.prepend(section);
    }
    return { get, mount };
  }
  const api = { identity, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CanopyGraphIdentity = api;
}(typeof globalThis !== 'undefined' ? globalThis : this));
