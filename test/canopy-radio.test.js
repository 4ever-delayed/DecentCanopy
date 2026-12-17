'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { WIDGET_URL, DBUSK_URL, DBUSK_AVATAR, mountCanopyRadio, renderCanopyRadio } = require('../scripts/canopy-radio.js');

class Element extends EventTarget {
  constructor() {
    super(); this.children = []; this.textContent = '';
    this.attributes = {};
    this.classNames = new Set();
    this.classList = { toggle: (name, on) => { if (on) this.classNames.add(name); else this.classNames.delete(name); return on; } };
    this.ownerDocument = { createElement: () => new Element() };
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; this.textContent = ''; }
  setAttribute(key, value) { this.attributes[key] = String(value); }
  getAttribute(key) { return this.attributes[key]; }
  focus() { this.focused = true; }
}

test('Canopy pins a real full product commit and mounts one quiet, inert host widget', async () => {
  const element = new Element(), window = new EventTarget();
  const head = { getWallet() { throw new Error('Host must not request accounts'); } };
  let mounted = 0, destroyed = 0, received;
  const radio = mountCanopyRadio(element, { window, head, loadWidget: async url => {
    assert.equal(url, WIDGET_URL);
    return { mount: (target, options) => {
      assert.equal(target, element); mounted++; received = options;
      return { destroy() { destroyed++; } };
    } };
  } });
  await radio.ready;
  assert.match(WIDGET_URL, /DBuskRadio@f6e024e0224b0e0abfde3aad97ec9bd6adfc931f\/widget\.js$/);
  assert.equal(mounted, 1);
  assert.equal(received.volume, 0.08);
  assert.equal(received.compact, true);
  assert.equal(received.initialStation, 'wqxr');
  assert.equal(received.render, renderCanopyRadio);
  assert.equal(received.head, head);
  assert.equal(received.stations[0].url, 'https://stream.wqxr.org/wqxr-web');
  window.dispatchEvent(new Event('pagehide'));
  radio.destroy();
  assert.equal(destroyed, 1);
});

test('late imports cannot mount after host destroy', async () => {
  const element = new Element(), window = new EventTarget();
  let resolve, mounts = 0;
  const radio = mountCanopyRadio(element, { window,
    loadWidget: () => new Promise(done => { resolve = done; }) });
  radio.destroy(); radio.destroy();
  resolve({ mount() { mounts++; } });
  await radio.ready;
  assert.equal(mounts, 0);
  assert.equal(element.children.length, 0);
});

test('failed widget imports expose retry instead of a duplicate local radio client', async () => {
  const element = new Element(), window = new EventTarget();
  let attempts = 0, mounts = 0;
  const warn = console.warn;
  console.warn = () => {};
  try {
    const radio = mountCanopyRadio(element, { window, loadWidget: async () => {
      if (++attempts === 1) throw new Error('CDN unavailable');
      return { mount() { mounts++; return { destroy() {} }; } };
    } });
    await radio.ready;
    assert.match(element.textContent, /unavailable/);
    element.children[0].dispatchEvent(new Event('click'));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(attempts, 2); assert.equal(mounts, 1);
    radio.destroy();
  } finally { console.warn = warn; }
});

test('Canopy markup retains header placement without its old parallel audio/streamer', () => {
  const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
  const adapter = fs.readFileSync(require.resolve('../scripts/canopy-radio.js'), 'utf8');
  assert.match(html, /id="canopy-radio-widget" class="canopy-radio"/);
  assert.doesNotMatch(html, /id="canopy-radio-(audio|play|station|volume)"/);
  assert.doesNotMatch(adapter, /pinata\.cloud|\/api\/radio\/vote|setInterval|new Audio/);
  const css = fs.readFileSync(require.resolve('../styles/spiral.css'), 'utf8');
  assert.match(css, /\.spiral-toolbar\s*\{[^}]*top: max\(5\.9rem, var\(--decent-head-height, 0px\)\)/);
  assert.match(css, /\.spiral-toolbar\s*\{[^}]*top: max\(5\.45rem, var\(--decent-head-height, 0px\)\)/);
});

test('host renderer preserves original compact controls and makes extras opt-in and keyboard accessible', () => {
  const element = new Element(), document = element.ownerDocument;
  const controls = Object.fromEntries(['play', 'volume', 'audio', 'up', 'down', 'net', 'now', 'status', 'session'].map(key => [key, new Element()]));
  controls.volume.value = '0.08';
  let selected;
  const view = renderCanopyRadio({ element, document, controls, selectStation: (...args) => { selected = args; } });
  const [row, votes, status, details, audio] = element.children;
  assert.deepEqual(row.children, [controls.play, row.children[1], controls.volume]);
  assert.equal(audio, controls.audio);
  assert.equal(details.hidden, true);
  assert.deepEqual(details.children.slice(0, 3), [controls.now, controls.status, controls.session]);
  assert.equal(controls.volume.title, 'Radio volume: 8%');
  view.update({ station: { id: 'wqxr' }, listening: false, status: '', now: 'WQXR · live stream' });
  assert.equal(row.children[1].textContent, '🎼 WQXR');
  assert.equal(status.textContent, 'Classical · quiet');
  assert.equal(controls.play.getAttribute('aria-label'), 'Play WQXR classical radio');
  row.children[1].dispatchEvent(new Event('click'));
  assert.deepEqual(selected, ['dbusk', { play: true }]);
  view.update({ station: { id: 'dbusk' }, listening: true, status: '', now: 'A song — artist.eth' });
  assert.equal(row.children[1].textContent, '🎸 DecentBusking');
  assert.equal(status.textContent, 'A song — artist.eth');
  status.dispatchEvent(new Event('click'));
  assert.equal(details.hidden, false);
  assert.equal(status.getAttribute('aria-expanded'), 'true');
  const escape = new Event('keydown'); escape.key = 'Escape';
  element.dispatchEvent(escape);
  assert.equal(details.hidden, true);
  assert.equal(status.focused, true);
  selected = null; view.destroy();
  row.children[1].dispatchEvent(new Event('click'));
  status.dispatchEvent(new Event('click'));
  assert.equal(selected, null);
  assert.equal(details.hidden, true);
});

test('thumbs, tally and the avatar-only DecentBusking link appear only on the DecentBusking station', () => {
  const element = new Element(), document = element.ownerDocument;
  const controls = Object.fromEntries(['play', 'volume', 'audio', 'up', 'down', 'net', 'now', 'status', 'session'].map(key => [key, new Element()]));
  controls.volume.value = '0.08';
  const view = renderCanopyRadio({ element, document, controls, selectStation() {} });
  const [, votes, status, details] = element.children;
  const link = votes.children[3];
  assert.equal(votes.hidden, true);
  assert.deepEqual(votes.children.slice(0, 3), [controls.up, controls.down, controls.net]);
  assert.equal(votes.attributes.role, 'group');
  assert.equal(link.href, DBUSK_URL);
  assert.equal(DBUSK_URL, 'https://thejollylama.github.io/DecentBusking/');
  assert.equal(link.target, '_blank');
  assert.match(link.rel, /noopener/);
  assert.equal(link.children.length, 2);
  assert.equal(link.attributes['aria-label'], 'Open DecentBusking in a new tab');
  const [avatar, arrow] = link.children;
  assert.equal(avatar.src, DBUSK_AVATAR);
  assert.ok(fs.existsSync(require.resolve(`../${DBUSK_AVATAR}`)));
  assert.equal(avatar.alt, '');
  assert.equal(arrow.textContent, '↗');
  assert.equal(votes.children.length, 4);
  assert.ok(![controls.up, controls.down, controls.net].some(node => details.children.includes(node)));
  assert.doesNotMatch(status.attributes['aria-controls'] + details.attributes['aria-label'], /voting/i);

  const vote = (state, { disabled = true, pressed = '' } = {}) => {
    controls.up.disabled = controls.down.disabled = disabled;
    controls.up.setAttribute('aria-pressed', String(pressed === 'up'));
    controls.down.setAttribute('aria-pressed', String(pressed === 'down'));
    view.update({ status: '', now: 'A song — artist.eth', ...state });
    return [controls.up.title, controls.down.title];
  };
  vote({ station: { id: 'wqxr' }, listening: true });
  assert.equal(votes.hidden, true);
  assert.equal(vote({ station: { id: 'dbusk' }, listening: false })[1], 'Press play to vote on this track');
  assert.equal(votes.hidden, false);
  assert.equal(vote({ station: { id: 'dbusk' }, listening: true })[0], 'Voting opens once this track is playing');
  assert.deepEqual(vote({ station: { id: 'dbusk' }, listening: true }, { disabled: false }), ['Upvote this track', 'Downvote this track']);
  assert.deepEqual(vote({ station: { id: 'dbusk' }, listening: true }, { pressed: 'up' }), ['Your vote is in for this track', 'Your vote is in for this track']);
  view.update({ station: { id: 'dbusk' }, listening: true, status: 'Vote recorded', now: 'x' });
  assert.equal(status.textContent, 'Vote recorded');
  assert.equal(element.classNames.has('is-dbusk'), true);
  view.update({ station: { id: 'wqxr' }, listening: false, status: '', now: '' });
  assert.equal(element.classNames.has('is-dbusk'), false);
  assert.equal(votes.hidden, true);
  view.update({ station: { id: 'dbusk' }, listening: true, status: '', now: 'x' });
  view.destroy();
  assert.equal(element.classNames.has('is-dbusk'), false);
  assert.equal(votes.hidden, true);
});
