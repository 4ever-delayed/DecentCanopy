// Canopy DCal: the public community calendar (right ankh) and the steward's
// Admin DCal (left ankh). Structure, classes, preset chips, detail lines and
// portals follow DecentBusking js/dbusk-calendar.mjs and
// js/radio-programming-calendar.mjs (c91c0fc, Apache-2.0; see scripts/vendor/busking/NOTICE).
import { utcDate, addDays, calendarRange, intervalSegments, validInterval } from './vendor/busking/dcal-core.mjs';
import { newYorkDayPeriod } from './vendor/busking/campaign-rules.mjs';
import { canopyCampaignEntries, buskingCampaignEntries } from './canopy-campaign-rules.mjs';

import { mountWorkerGas } from './calendar-worker-gas.mjs';
export const DCAL_SOURCE = 'data/community-calendar.json';
export const DCAL_STORAGE_KEY = 'decentcanopy:dcal-admin-v1';
export const PROMOTIONAL_FUND = 'decentcanopy-promotionals';
export const SETTLEMENT_ROUTER = '0x8ecca903e2a6Daa8CCbB933700e4F2C58C44A4B5';
export const BASE_CHAIN_ID = 8453;
export const KINDS = { campaign: ['✦', 'Promotional campaign'], event: ['☿', 'Community event'] };
export const STATUSES = { draft: 'Draft · admin only', tentative: 'Tentative · dates may move', published: 'Scheduled', cancelled: 'Cancelled' };
export const PRESETS = [
  ['first-project', '✦ First Project campaign', 'campaign'],
  ['canopy-pinners', '📌 Canopy pinners', 'campaign'],
  ['supporter-referral', '🤝 Supporter referrals', 'campaign'],
  ['custom-campaign', '✦ Custom campaign', 'campaign'],
  ['community-event', '☿ Community event', 'event'],
];
// These presets open the signed, fundable worker editor instead of a calendar-file entry.
export const SIGNED_PRESETS = Object.freeze({ 'canopy-pinners': 'pinner', 'supporter-referral': 'supporter-referral' });
// Pinner days are counted in New York time, so pinner offers start at a New York midnight.
export function signedPresetStart(preset, date) {
  return SIGNED_PRESETS[preset] === 'pinner' ? newYorkDayPeriod(date).startAt : `${date}T15:00:00.000Z`;
}
const PUBLIC = new Set(['tentative', 'published', 'cancelled']);
const ID = /^[a-z0-9][a-z0-9:-]{0,99}$/;
const UTC_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;

export function normalizeEntry(raw) {
  const entry = raw || {};
  if (!ID.test(entry.id || '')) throw new Error('Calendar entries need a lowercase id');
  const title = String(entry.title || '').trim();
  if (!title || title.length > 100) throw new Error('Give the entry a title of up to 100 characters');
  if (!KINDS[entry.kind]) throw new Error('Choose a community event or promotional campaign');
  if (!STATUSES[entry.status]) throw new Error('Choose draft, tentative, scheduled or cancelled');
  for (const key of ['startUtc', 'endUtc', ...(entry.claimDeadlineUtc ? ['claimDeadlineUtc'] : [])]) {
    if (!UTC_ISO.test(entry[key] || '') || !Number.isFinite(Date.parse(entry[key]))) throw new Error('Use explicit UTC dates');
  }
  const startUtc = new Date(entry.startUtc).toISOString(), endUtc = new Date(entry.endUtc).toISOString();
  if (Date.parse(endUtc) <= Date.parse(startUtc)) throw new Error('The entry must end after it starts');
  if (entry.claimDeadlineUtc && Date.parse(entry.claimDeadlineUtc) < Date.parse(endUtc)) throw new Error('Claim deadline must be on or after the end');
  if (entry.template === 'first-project' && entry.kind !== 'campaign') throw new Error('First Project entries are promotional campaigns');
  const description = String(entry.description || '').trim();
  if (description.length > 1200) throw new Error('Keep the description under 1,200 characters');
  const link = String(entry.link || '').trim();
  if (link) {
    let url;
    try { url = new URL(link); } catch { throw new Error('Links must be full HTTPS URLs'); }
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Links must be credential-free HTTPS URLs');
  }
  const result = { id: entry.id, kind: entry.kind, title, status: entry.status, startUtc, endUtc, description, link };
  if (entry.claimDeadlineUtc) result.claimDeadlineUtc = new Date(entry.claimDeadlineUtc).toISOString();
  if (entry.template === 'first-project') result.template = 'first-project';
  return result;
}

export function firstProjectReward() {
  return { chainId: BASE_CHAIN_ID, asset: 'USDC', perParticipant: '5', maxParticipants: 12, budget: '60',
    fund: PROMOTIONAL_FUND, router: SETTLEMENT_ROUTER };
}

// Busking-style detail lines: what you do, what it pays, the steps and the honest caveat.
export function entryDetails(entry) {
  if (Array.isArray(entry.details)) return entry.details;
  if (entry.template !== 'first-project') return [];
  const r = firstProjectReward();
  return [
    `✦ Publish your first project → get $${r.perParticipant} Base USDC · first ${r.maxParticipants} reviewed creators.`,
    `🎁 Budget: $${r.budget} Base USDC from ${r.fund}. Earmarked on the shared settlement router, not escrowed.`,
    '① Connect your Base wallet · ② publish your creator profile and project · ③ steward approval · ④ mint a Supporter edition and list it · ⑤ a steward reviews your reward.',
    '💸 One reward per creator. Nothing is automatic or guaranteed; payment exists only once a Base receipt does.',
  ];
}

// Portals say where an entry leads, like Busking's calendarPortal.
export function entryPortal(entry) {
  if (entry.template === 'first-project') return { kind: 'first-project' };
  if (entry.source === 'worker' && entry.campaignId && Object.values(SIGNED_PRESETS).includes(entry.template)) return { kind: 'canopy-campaign', campaignId: entry.campaignId };
  if (entry.link) return { kind: 'link', href: entry.link };
  return null;
}

export function firstProjectEntry(startDate, id = `canopy-first-project-${startDate}`) {
  return normalizeEntry({ id, kind: 'campaign', template: 'first-project', status: 'draft',
    title: 'Canopy First Project campaign', startUtc: `${startDate}T15:00:00.000Z`, endUtc: `${addDays(startDate, 14)}T15:00:00.000Z`,
    claimDeadlineUtc: `${addDays(startDate, 21)}T15:00:00.000Z`,
    description: 'Publish your creator profile and first project, mint a Supporter edition and list it. Steward-reviewed rewards for the first 12 creators.' });
}

export function presetEntry(preset, date, suffix = Math.random().toString(36).slice(2, 7)) {
  if (preset === 'first-project') return firstProjectEntry(date, `canopy-first-project-${date}-${suffix}`);
  const campaign = preset === 'custom-campaign';
  return { id: `${campaign ? 'campaign' : 'community-event'}-${date}-${suffix}`, kind: campaign ? 'campaign' : 'event', status: 'draft', title: '',
    startUtc: `${date}T${campaign ? '15:00' : '17:00'}:00.000Z`, endUtc: campaign ? `${addDays(date, 7)}T15:00:00.000Z` : `${date}T18:00:00.000Z`,
    ...(campaign ? { claimDeadlineUtc: `${addDays(date, 14)}T15:00:00.000Z` } : {}) };
}

// The published file must be a version-1 UTC document; bad entries are reported, not silently dropped.
export function parseCalendarDocument(data) {
  if (!data || typeof data !== 'object' || data.version !== 1 || data.timeZone !== 'UTC' || !Array.isArray(data.entries)) {
    throw new Error('Community calendar file is not a version 1 UTC calendar');
  }
  const entries = [], skipped = [], seen = new Set();
  for (const raw of data.entries) {
    try {
      const entry = normalizeEntry(raw);
      if (seen.has(entry.id)) throw new Error('duplicate id');
      seen.add(entry.id);
      entries.push(entry);
    } catch (error) { skipped.push(`${raw?.id || 'entry'}: ${error.message}`); }
  }
  return { entries, skipped };
}

// Local edits are kept unless an admin explicitly clears them; unreadable data blocks saving instead of being overwritten.
export function readLocalEdits(storage) {
  let raw;
  try { raw = storage.getItem(DCAL_STORAGE_KEY); } catch (error) {
    return { entries: [], raw: null, error: `Browser storage is unavailable (${error.message}); edits cannot be kept here` };
  }
  if (raw === null) return { entries: [], raw, error: '' };
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error('not a list');
    const entries = parsed.map(entry => entry?.deleted && ID.test(entry.id || '') ? { id: entry.id, deleted: true } : normalizeEntry(entry));
    return { entries, raw, error: '' };
  } catch (error) {
    return { entries: [], raw, error: `Local DCal edits in this browser are unreadable (${error.message})` };
  }
}

export function mergeEntries(published = [], local = []) {
  const byId = new Map(published.map(entry => [entry.id, entry]));
  for (const entry of local) {
    if (entry?.deleted) byId.delete(entry.id);
    else if (entry?.id) byId.set(entry.id, { ...entry, localEdit: true });
  }
  return [...byId.values()].sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc));
}

export const publicEntries = entries => entries.filter(entry => PUBLIC.has(entry.status));

export function exportCalendar(entries) {
  return { version: 1, timeZone: 'UTC',
    _comment: 'Public DecentCanopy community calendar. Admin DCal exports entries for review here. Tentative, published and cancelled entries appear on the public creator calendar; drafts stay admin-only. Entries are announcements, not funding or payment promises.',
    entries: entries.filter(entry => !entry.source).map(({ localEdit, interval, ...entry }) => normalizeEntry(entry))
      .sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc)) };
}

// Signed First Project worker records (scripts/first-project-campaigns.mjs) shown as a read-only layer.
export function workerCampaignEntries(campaigns = []) {
  const map = { draft: 'draft', published: 'published', paused: 'tentative', closed: 'published' };
  return campaigns.filter(c => map[c.status] && validInterval({ id: c.id, title: c.title, startUtc: c.startsAt, endUtc: c.endsAt }))
    .map(c => {
      const remaining = Number.isInteger(c.remainingAwards) ? c.remainingAwards : null;
      return { id: `worker:${c.id}`, kind: 'campaign', template: 'first-project', source: 'worker', title: `${c.title} · signed offer`,
        status: map[c.status], workerStatus: c.status, startUtc: c.startsAt, endUtc: c.endsAt, claimDeadlineUtc: c.claimDeadline,
        description: c.terms || '', link: '',
        ...(remaining === null ? {} : { progress: { value: 12 - remaining, max: 12, label: `${12 - remaining} of 12 rewards claimed · ${remaining} left` } }) };
    });
}

export function isAdminWallet(wallet, owner) {
  return Boolean(owner && wallet?.address && wallet.chainId === BASE_CHAIN_ID && wallet.address.toLowerCase() === owner.toLowerCase());
}

const ORIGIN_MARKS = {
  canopy: ['assets/decentcanopy-ens-avatar.jpg', 'DecentCanopy'],
  busking: ['assets/creator-canopy/logos/dbusker-portrait.webp', 'DecentBusking'],
};
// Campaign bars show who runs them (Canopy or DBusker avatar) and what kind they are (IPFS pinning, 🤝 referral).
export function campaignMarks(entry) {
  if (entry.kind !== 'campaign') return { origin: null, type: { text: entry.icon || KINDS[entry.kind][0], label: KINDS[entry.kind][1] } };
  const [src, label] = ORIGIN_MARKS[entry.source === 'busking' ? 'busking' : 'canopy'];
  const template = String(entry.template || '');
  const type = template === 'pinner' ? { src: 'assets/ipfs-logo.png', label: 'IPFS pinning campaign' }
    : template.includes('referral') ? { text: '🤝', label: 'Referral campaign' }
    : { text: entry.source === 'busking' ? (entry.icon || '🎸') : (entry.icon || KINDS.campaign[0]), label: KINDS.campaign[1] };
  return { origin: { src, label }, type };
}

const asCalendarEvent = entry => ({ ...entry, interval: utcDate(entry.startUtc) !== utcDate(Date.parse(entry.endUtc) - 1) });

export const DCAL_VISIBLE_LANES = 3;
// Every entry in a week floats over its day cells in lanes. Lanes past `visible`
// collapse into a per-day overflow list, so day cells never grow or shift.
export function weekOverlay(events, dates, visible = DCAL_VISIBLE_LANES) {
  const singles = events.filter(event => !event.interval).sort((a, b) => Date.parse(a.startUtc) - Date.parse(b.startUtc));
  const ordered = [...events.filter(event => event.interval), ...singles].map(event => ({ ...event, interval: true, original: event }));
  const segments = intervalSegments(ordered, dates).map(segment => ({ ...segment, event: segment.event.original }));
  return {
    shown: segments.filter(segment => segment.lane < visible),
    hidden: dates.map((_, column) => segments.filter(segment => segment.lane >= visible && segment.start <= column && column < segment.end).map(segment => segment.event)),
  };
}
const toInput = iso => (iso || '').slice(0, 16);
const fromInput = value => value ? `${value}:00.000Z` : '';
const shortDate = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
const longDate = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const clockTime = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
const monthTitle = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });

function node(tag, text, className = '') {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function button(text, action, label) {
  const el = node('button', text);
  el.type = 'button';
  if (label) el.setAttribute('aria-label', label);
  el.addEventListener('click', action);
  return el;
}

// Busking's draggablePresetControl: a chip you can drag onto a day, with a disclosure to pick which preset.
export function presetControl(choices, value, label, onSelect, onDrag) {
  const disclosure = node('details', undefined, 'dcal-preset-control');
  const chip = node('summary', undefined, 'dcal-chip');
  chip.draggable = true;
  const options = node('div', undefined, 'dcal-preset-options');
  options.setAttribute('role', 'group');
  options.setAttribute('aria-label', `${label} options`);
  let selected = choices.some(([id]) => id === value) ? value : choices[0][0];
  const show = () => {
    const [, title, kind] = choices.find(([id]) => id === selected);
    chip.textContent = title;
    chip.dataset.kind = kind;
    chip.setAttribute('aria-label', `${label}: ${title}. Choose another preset, or drag onto a day`);
  };
  for (const [id, title] of choices) {
    const option = button(title, () => {
      selected = id; show();
      options.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === option)));
      disclosure.open = false;
      onSelect(id);
      chip.focus();
    });
    option.setAttribute('aria-pressed', String(id === selected));
    options.append(option);
  }
  chip.addEventListener('dragstart', event => { disclosure.open = false; onDrag(selected, event); });
  show();
  disclosure.append(chip, options);
  return disclosure;
}

export function mountCanopyCalendar(root, { mode = 'creator', getEntries, onSelectDay, onDropPreset, actions = () => [], now = Date.now } = {}) {
  let view = 'month';
  let anchor = utcDate(now());
  let selectedDay = anchor;
  root.classList.add('canopy-dcal');
  root.dataset.audience = mode;
  const controls = node('div', undefined, 'dbcal-controls');
  const title = node('h3');
  title.setAttribute('aria-live', 'polite');
  const navigate = step => {
    if (view === 'month') {
      const d = new Date(`${anchor.slice(0, 7)}-01T12:00:00Z`);
      d.setUTCMonth(d.getUTCMonth() + step);
      anchor = d.toISOString().slice(0, 10);
    } else anchor = addDays(anchor, step * 7);
    selectedDay = anchor;
    render();
  };
  const weekButton = button('Week', () => { view = 'week'; render(); });
  const monthButton = button('Month', () => { view = 'month'; render(); });
  const jump = node('input');
  jump.type = 'month';
  jump.setAttribute('aria-label', 'Go to any month');
  jump.addEventListener('change', () => {
    if (!/^\d{4}-\d{2}$/.test(jump.value)) return;
    anchor = selectedDay = `${jump.value}-01`; view = 'month'; render();
  });
  controls.append(title, button('‹', () => navigate(-1), 'Previous calendar period'),
    button('Today', () => { anchor = selectedDay = utcDate(now()); render(); }),
    button('›', () => navigate(1), 'Next calendar period'), weekButton, monthButton, jump);
  const legend = node('p', undefined, 'dbcal-options');
  const legendKeys = node('span', undefined, 'dbcal-legend');
  for (const [src, text] of [[ORIGIN_MARKS.canopy[0], 'Canopy'], [ORIGIN_MARKS.busking[0], 'DBusker'], ['assets/ipfs-logo.png', 'Pinning'], ['🤝', 'Referral'], ['☿', 'Community event']]) {
    const key = node('span');
    if (src.startsWith('assets/')) {
      const img = node('img'); img.src = src; img.alt = ''; img.width = 16; img.height = 16;
      key.append(img);
    } else key.append(node('span', src, 'dbcal-symbol'));
    key.append(` ${text}`);
    legendKeys.append(key);
  }
  legend.append(legendKeys, node('span', 'All times UTC'));
  const picker = node('select');
  picker.setAttribute('aria-label', 'Day in this week');
  picker.addEventListener('change', () => { selectedDay = picker.value; render(); });
  const mobilePicker = node('label', 'Day', 'dbcal-day-picker');
  mobilePicker.append(picker);
  const scroll = node('div', undefined, 'dbcal-scroll');
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', mode === 'admin' ? 'Admin DCal · UTC' : 'Canopy community calendar · UTC');
  const agenda = node('div', undefined, 'dbcal-agenda');
  const detail = node('dialog', undefined, 'dbcal-popup');
  detail.setAttribute('aria-label', 'Calendar entry details');
  const detailBody = node('div', undefined, 'dbcal-detail');
  detail.append(button('✕', () => detail.close(), 'Close calendar entry details'), detailBody);
  root.replaceChildren(controls, legend, mobilePicker, scroll, agenda, detail);

  function entryButton(event, extra = '') {
    const el = node('button', undefined, `dbcal-event is-${event.kind} is-${event.status}${event.interval ? ' is-interval' : ''}${event.source ? ' is-projection' : ''}${extra}`);
    el.type = 'button';
    const marks = campaignMarks(event);
    const icons = node('span', undefined, 'dbcal-marks');
    for (const mark of [marks.origin, marks.type].filter(Boolean)) {
      if (mark.src) {
        const img = node('img', undefined, mark === marks.origin ? 'dbcal-origin' : 'dbcal-kind-icon');
        img.src = mark.src; img.alt = ''; img.width = 18; img.height = 18; img.title = mark.label;
        icons.append(img);
      } else icons.append(node('span', mark.text, 'dbcal-symbol'));
    }
    icons.setAttribute('aria-hidden', 'true');
    el.append(icons, node('strong', event.title));
    if (event.status !== 'published') el.append(node('small', STATUSES[event.status].split(' ·')[0], 'dbcal-status-badge'));
    if (event.localEdit) el.append(node('small', 'Local edit', 'dbcal-status-badge is-local'));
    if (event.status === 'cancelled') el.append(node('span', 'Cancelled', 'dbcal-cancel-stamp'));
    el.setAttribute('aria-label', `${KINDS[event.kind][1]}: ${event.title}, ${STATUSES[event.status]}, ${shortDate.format(new Date(event.startUtc))} to ${shortDate.format(new Date(Date.parse(event.endUtc) - 1))} UTC`);
    el.addEventListener('click', clickEvent => { clickEvent.stopPropagation(); open(event); });
    return el;
  }

  function open(event) {
    const facts = node('div', undefined, 'dbcal-detail-facts');
    facts.append(node('p', `Starts ${longDate.format(new Date(event.startUtc))}`), node('p', `Ends ${longDate.format(new Date(event.endUtc))}`));
    if (event.claimDeadlineUtc) facts.append(node('p', `Reward claims by ${longDate.format(new Date(event.claimDeadlineUtc))}`));
    const marks = campaignMarks(event);
    const symbol = node('div', undefined, 'dbcal-detail-symbol');
    for (const mark of [marks.origin, marks.type].filter(Boolean)) {
      if (mark.src) {
        const img = node('img');
        img.src = mark.src; img.alt = mark.label; img.width = 44; img.height = 44;
        symbol.append(img);
      } else {
        const span = node('span', mark.text);
        span.setAttribute('role', 'img'); span.setAttribute('aria-label', mark.label);
        symbol.append(span);
      }
    }
    detailBody.replaceChildren(symbol, node('h4', event.title),
      node('p', `${KINDS[event.kind][1]} · ${STATUSES[event.status]}${event.localEdit ? ' · local admin edit, not yet published' : ''}${event.source === 'worker' ? ' · signed worker record' : ''}`, 'dbcal-detail-state'));
    if (event.status === 'tentative') detailBody.append(node('p', 'Tentative: dates are placeholders until a steward confirms them. Nothing is funded or open yet.', 'dbcal-callout'));
    detailBody.append(facts);
    if (event.description) detailBody.append(node('p', event.description));
    const lines = entryDetails(event);
    if (lines.length || event.progress) {
      const box = node('div', undefined, 'dbcal-progress');
      if (event.progress) {
        const bar = node('progress');
        bar.max = event.progress.max; bar.value = event.progress.value;
        bar.setAttribute('aria-label', event.progress.label);
        box.append(bar, node('strong', event.progress.label));
      }
      for (const line of lines) box.append(node('span', line));
      detailBody.append(box);
    }
    const nav = node('nav', undefined, 'dbcal-detail-actions');
    nav.setAttribute('aria-label', 'Calendar entry actions');
    const portal = entryPortal(event);
    if (portal?.kind === 'link') {
      const a = node('a', '↗ Open link');
      a.href = portal.href; a.target = '_blank'; a.rel = 'noopener noreferrer';
      nav.append(a);
    }
    for (const [label, action] of actions(event, portal)) nav.append(button(label, () => { detail.close(); action(event); }));
    if (nav.childElementCount) detailBody.append(nav);
    if (!detail.open) detail.showModal();
  }

  function openDay(date, entries) {
    const heading = node('h4', shortDate.format(new Date(`${date}T12:00:00Z`)));
    detailBody.replaceChildren(heading, ...entries.map(event => entryButton({ ...event, interval: false }, ' is-agenda')));
    if (!detail.open) detail.showModal();
  }

  function dayCell(date, today) {
    const day = node('div', undefined, 'dbcal-day');
    day.dataset.date = date;
    day.classList.toggle('is-outside', view === 'month' && date.slice(0, 7) !== anchor.slice(0, 7));
    day.classList.toggle('is-today', date === today);
    day.classList.toggle('is-selected', date === selectedDay);
    const label = shortDate.format(new Date(`${date}T12:00:00Z`));
    const number = onSelectDay ? button(String(Number(date.slice(-2))), () => onSelectDay(date), `Schedule the chosen preset on ${label}`)
      : node('span', String(Number(date.slice(-2))));
    number.classList.add('dbcal-date');
    day.append(number);
    if (onDropPreset) {
      day.addEventListener('dragover', event => { event.preventDefault(); day.classList.add('is-drop-target'); });
      day.addEventListener('dragleave', () => day.classList.remove('is-drop-target'));
      day.addEventListener('drop', event => { event.preventDefault(); day.classList.remove('is-drop-target'); onDropPreset(date, event.dataTransfer?.getData('text/plain')); });
    }
    return day;
  }

  function render() {
    const events = getEntries().map(asCalendarEvent);
    const range = calendarRange(anchor, view);
    if (view === 'week' && !range.dates.includes(selectedDay)) selectedDay = range.dates[0];
    root.dataset.mode = view;
    weekButton.setAttribute('aria-pressed', String(view === 'week'));
    monthButton.setAttribute('aria-pressed', String(view === 'month'));
    jump.value = anchor.slice(0, 7);
    title.textContent = view === 'month' ? monthTitle.format(new Date(`${anchor.slice(0, 7)}-01T12:00:00Z`))
      : `${shortDate.format(new Date(`${range.dates[0]}T12:00:00Z`))} – ${shortDate.format(new Date(`${range.dates[6]}T12:00:00Z`))}`;
    picker.replaceChildren(...range.dates.slice(0, 7).map(date => {
      const option = node('option', shortDate.format(new Date(`${date}T12:00:00Z`)));
      option.value = date; option.selected = date === selectedDay;
      return option;
    }));
    const today = utcDate(now());
    const weeks = [];
    for (let i = 0; i < range.dates.length; i += 7) {
      const dates = range.dates.slice(i, i + 7);
      const section = node('section', undefined, 'dbcal-week');
      if (i === 0 || view === 'week') {
        const headings = node('div', undefined, 'dbcal-headings');
        for (const date of dates) {
          const text = shortDate.format(new Date(`${date}T12:00:00Z`));
          const heading = node('h4', view === 'week' ? text : text.split(',')[0]);
          heading.classList.toggle('is-today', date === today);
          heading.classList.toggle('is-selected', date === selectedDay);
          headings.append(heading);
        }
        section.append(headings);
      }
      const body = node('div', undefined, 'dbcal-week-body');
      const { shown, hidden } = weekOverlay(events, dates);
      const days = node('div', undefined, 'dbcal-days');
      for (const date of dates) days.append(dayCell(date, today));
      body.append(days);
      if (shown.length) {
        const bars = node('div', undefined, 'dbcal-bars');
        for (const segment of shown) {
          const el = entryButton(segment.event, `${segment.event.interval ? '' : ' is-interval'}${segment.before ? ' continues-before' : ''}${segment.after ? ' continues-after' : ''}`);
          el.style.gridColumn = `${segment.start + 1} / ${segment.end + 1}`;
          el.style.gridRow = String(segment.lane + 1);
          if (view === 'week' && !(dates.indexOf(selectedDay) >= segment.start && dates.indexOf(selectedDay) < segment.end)) el.classList.add('is-off-day');
          bars.append(el);
        }
        hidden.forEach((entries, column) => {
          if (!entries.length) return;
          const label = shortDate.format(new Date(`${dates[column]}T12:00:00Z`));
          const more = button(`+${entries.length}`, () => openDay(dates[column], entries), `Show ${entries.length} more entries on ${label}`);
          more.append(node('span', ' more', 'dbcal-more-word'));
          more.classList.add('dbcal-more');
          more.style.gridColumn = String(column + 1);
          more.style.gridRow = String(DCAL_VISIBLE_LANES + 1);
          bars.append(more);
        });
        body.append(bars);
      }
      section.append(body);
      weeks.push(section);
    }
    scroll.replaceChildren(...weeks);
    const visible = events.filter(event => Date.parse(event.startUtc) < Date.parse(range.end) && Date.parse(event.endUtc) > Date.parse(range.start));
    agenda.replaceChildren(node('h4', visible.length ? 'In view' : 'Nothing scheduled in this period'),
      ...visible.map(event => {
        const row = entryButton({ ...event, interval: false }, ' is-agenda');
        row.append(node('small', `${shortDate.format(new Date(event.startUtc))} – ${shortDate.format(new Date(Date.parse(event.endUtc) - 1))} UTC`));
        return row;
      }));
  }

  return { render, open, goTo(date) { anchor = selectedDay = date; render(); } };
}

async function loadPublished(fetchImpl) {
  const response = await fetchImpl(DCAL_SOURCE, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Community calendar unavailable (HTTP ${response.status})`);
  let data;
  try { data = await response.json(); } catch { throw new Error('Community calendar file is not valid JSON'); }
  return parseCalendarDocument(data);
}

export function mountCanopyDcal(doc = document, { storage = globalThis.localStorage, fetchImpl = globalThis.fetch?.bind(globalThis), now = Date.now } = {}) {
  const adminDialog = doc.getElementById('canopy-admin-dcal'), creatorDialog = doc.getElementById('canopy-creator-dcal');
  if (!adminDialog || !creatorDialog) return null;
  const view = doc.defaultView || globalThis;
  const adminStatus = adminDialog.querySelector('[data-dcal-status]'), creatorStatus = creatorDialog.querySelector('[data-dcal-status]');
  const editorDialog = adminDialog.querySelector('[data-dcal-editor-dialog]');
  const form = editorDialog.querySelector('[data-dcal-editor]');
  const editorStatus = editorDialog.querySelector('[data-dcal-editor-status]');
  const clearLocalButton = adminDialog.querySelector('[data-dcal-clear-local]');
  const stored = readLocalEdits(storage);
  let published = [], local = stored.entries, localError = stored.error, worker = [], canopyWorker = [], buskingWorker = [], owner = null, loadError = '', skipped = [];
  let preset = 'first-project';
  const wallet = () => view.decentCanopyWallet;
  const isAdmin = () => isAdminWallet(wallet(), owner);
  const refreshGas = mountWorkerGas(adminDialog.querySelector('[data-worker-gas]'),view,()=>isAdmin() && owner);
  const adminEntries = () => [...mergeEntries(published, local), ...worker, ...canopyWorker, ...buskingWorker];
  const creatorEntries = () => [...publicEntries(published), ...publicEntries(worker), ...publicEntries(canopyWorker), ...publicEntries(buskingWorker)];
  const say = (message, el = adminStatus, tone = '') => { el.textContent = message; el.dataset.tone = tone; };
  const requireAdmin = () => { if (!isAdmin()) throw new Error('Connect the Canopy admin wallet on Base to schedule entries'); };

  function persist(next) {
    if (localError) throw new Error(`${localError}. Copy & clear them before saving new edits.`);
    storage.setItem(DCAL_STORAGE_KEY, JSON.stringify(next));
    local = next;
    admin.render(); creator.render();
  }

  function edit(entry) {
    form.dataset.entryId = entry.id;
    form.dataset.template = entry.template || '';
    for (const key of ['kind', 'title', 'status', 'description', 'link']) form.elements[key].value = entry[key] || '';
    form.elements.startUtc.value = toInput(entry.startUtc);
    form.elements.endUtc.value = toInput(entry.endUtc);
    form.elements.claimDeadlineUtc.value = toInput(entry.claimDeadlineUtc);
    form.elements.kind.disabled = entry.template === 'first-project';
    syncKind();
    editorDialog.querySelector('[data-dcal-template-note]').hidden = entry.template !== 'first-project';
    editorDialog.querySelector('[data-dcal-editor-title]').textContent = local.some(e => e.id === entry.id) || published.some(e => e.id === entry.id)
      ? `Edit ${KINDS[entry.kind][1].toLowerCase()}` : `Propose a ${KINDS[entry.kind][1].toLowerCase()}`;
    say('A drop is a proposal: nothing is saved until you press Save.', editorStatus);
    if (!editorDialog.open) editorDialog.showModal();
    form.elements.title.focus();
  }
  const propose = (date, chosen = preset) => {
    try {
      requireAdmin();
      const id = PRESETS.some(([key]) => key === chosen) ? chosen : preset;
      // The signed editor stacks above this DCal and funds + activates the offer in one flow.
      if (SIGNED_PRESETS[id]) {
        view.dispatchEvent(new CustomEvent('decentcanopy:canopy-campaign-edit', { detail: { template: SIGNED_PRESETS[id], startsAt: signedPresetStart(id, date) } }));
        return;
      }
      edit(presetEntry(id, date));
    } catch (error) { say(error.message, adminStatus, 'error'); }
  };
  function syncKind() { form.querySelector('[data-dcal-claim]').hidden = form.elements.kind.value !== 'campaign'; }

  const admin = mountCanopyCalendar(adminDialog.querySelector('[data-dcal-widget]'), {
    mode: 'admin', getEntries: adminEntries, now,
    onSelectDay: date => propose(date), onDropPreset: (date, chosen) => propose(date, chosen),
    actions: (entry, portal) => entry.source === 'busking' ? [] : portal?.kind === 'canopy-campaign' &&
      entry.template === 'supporter-referral' && entry.workerStatus !== 'draft' ? [
        ['⚙ Manage', () => view.dispatchEvent(new CustomEvent('decentcanopy:canopy-campaign-edit', { detail: { template: entry.template, campaignId: entry.campaignId } }))],
        ['💸 Payouts', () => view.dispatchEvent(new CustomEvent('decentcanopy:campaign-payouts', { detail: { campaignId: entry.campaignId } }))],
      ] : portal?.kind === 'canopy-campaign' ? [entry.workerStatus === 'draft'
      ? ['✏️ Edit · ▶ Activate', () => {
        view.dispatchEvent(new CustomEvent('decentcanopy:canopy-campaign-edit', { detail: { template: entry.template, campaignId: entry.campaignId } }));
      }]
      : ['🎁 Review campaign', () => {
        adminDialog.close(); view.document.getElementById('admin-tree-button')?.click();
        view.document.getElementById('canopy-campaign-admin')?.scrollIntoView({ block: 'start' });
      }]]
      : entry.source === 'worker' ? [['✦ Review signed offers', () => {
      adminDialog.close(); view.document.getElementById('admin-tree-button')?.click();
    }]] : [
      ['✎ Edit', item => { try { requireAdmin(); edit(item); } catch (error) { say(error.message, adminStatus, 'error'); } }],
      ...(portal?.kind === 'first-project' ? [['✦ Prepare signed worker offer', item => {
        try { requireAdmin(); } catch (error) { return say(error.message, adminStatus, 'error'); }
        adminDialog.close();
        view.dispatchEvent(new CustomEvent('decentcanopy:first-project-edit', { detail: {
          title: item.title, startsAt: item.startUtc, endsAt: item.endUtc, claimDeadline: item.claimDeadlineUtc || item.endUtc } }));
      }]] : []),
      ...(entry.localEdit ? [['↺ Discard local edit', item => {
        try { persist(local.filter(e => e.id !== item.id)); say('Local edit discarded.'); } catch (error) { say(error.message, adminStatus, 'error'); }
      }]] : []),
      ['✕ Remove from calendar', item => {
        try {
          requireAdmin();
          persist([...local.filter(e => e.id !== item.id), ...(published.some(e => e.id === item.id) ? [{ id: item.id, deleted: true }] : [])]);
          say(`Removed “${item.title}” in this browser. Export to publish the change.`);
        } catch (error) { say(error.message, adminStatus, 'error'); }
      }],
    ],
  });
  const creator = mountCanopyCalendar(creatorDialog.querySelector('[data-dcal-widget]'), {
    mode: 'creator', getEntries: creatorEntries, now,
    actions: (entry, portal) => portal?.kind === 'first-project' ? [[entry.status === 'published' ? '✦ Open campaign · join' : '✦ See the First Project campaign', () => {
      creatorDialog.close(); doc.querySelector('[data-first-project-open]')?.click();
    }]] : portal?.kind === 'canopy-campaign' ? [[`${entry.icon} ${entry.workerStatus === 'published' ? 'Open · join' : 'See the campaign'}`, () => {
      creatorDialog.close();
      view.dispatchEvent(new CustomEvent('decentcanopy:canopy-campaign-open', { detail: { campaignId: entry.campaignId } }));
    }]] : [],
  });

  adminDialog.querySelector('[data-dcal-palette]').replaceChildren(
    presetControl(PRESETS, preset, 'Calendar preset', id => {
      preset = id;
      say(`${PRESETS.find(([key]) => key === id)[1]} chosen. Drop it on a day, or click a day number.`);
    }, (id, event) => { event.dataTransfer.setData('text/plain', id); event.dataTransfer.effectAllowed = 'copy'; }));

  form.elements.kind.addEventListener('change', syncKind);
  form.addEventListener('submit', event => {
    event.preventDefault();
    try {
      requireAdmin();
      const entry = normalizeEntry({ id: form.dataset.entryId, template: form.dataset.template || undefined,
        kind: form.elements.kind.value, title: form.elements.title.value, status: form.elements.status.value,
        startUtc: fromInput(form.elements.startUtc.value), endUtc: fromInput(form.elements.endUtc.value),
        claimDeadlineUtc: form.elements.kind.value === 'campaign' ? fromInput(form.elements.claimDeadlineUtc.value) : '',
        description: form.elements.description.value, link: form.elements.link.value });
      persist([...local.filter(e => e.id !== entry.id), entry]);
      editorDialog.close();
      admin.goTo(utcDate(entry.startUtc));
      say(`Saved “${entry.title}” in this browser. Export the calendar and commit data/community-calendar.json to publish it.`);
    } catch (error) { say(error.message, editorStatus, 'error'); }
  });
  editorDialog.querySelector('[data-dcal-cancel]').addEventListener('click', () => editorDialog.close());

  const exportJson = () => `${JSON.stringify(exportCalendar(mergeEntries(published, local)), null, 2)}\n`;
  adminDialog.querySelector('[data-dcal-export]').addEventListener('click', () => {
    try {
      requireAdmin();
      if (loadError) throw new Error('The published calendar did not load; exporting now would drop its entries');
      const url = URL.createObjectURL(new Blob([exportJson()], { type: 'application/json' }));
      const a = doc.createElement('a');
      a.href = url; a.download = 'community-calendar.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      say('Exported community-calendar.json. Commit it to data/ through a reviewed pull request to publish.');
    } catch (error) { say(error.message, adminStatus, 'error'); }
  });
  adminDialog.querySelector('[data-dcal-copy]').addEventListener('click', async () => {
    try {
      requireAdmin();
      if (loadError) throw new Error('The published calendar did not load; copying now would drop its entries');
      await view.navigator.clipboard.writeText(exportJson());
      say('Calendar JSON copied. Paste it into data/community-calendar.json in a reviewed pull request.');
    } catch (error) { say(error.message, adminStatus, 'error'); }
  });
  clearLocalButton.addEventListener('click', async () => {
    try {
      requireAdmin();
      if (!view.confirm('Copy the unreadable local DCal data to your clipboard, then clear it from this browser?')) return;
      await view.navigator.clipboard.writeText(stored.raw || '');
      storage.removeItem(DCAL_STORAGE_KEY);
      local = []; localError = ''; clearLocalButton.hidden = true;
      gate(); admin.render();
      say('Unreadable local edits copied to your clipboard and cleared. You can schedule again.');
    } catch (error) { say(`Local edits were not cleared: ${error.message}`, adminStatus, 'error'); }
  });

  const shortAddress = address => `${address.slice(0, 6)}…${address.slice(-4)}`;
  function gate() {
    const allowed = isAdmin();
    void refreshGas();
    adminDialog.querySelectorAll('[data-dcal-admin-only]').forEach(el => { el.disabled = !allowed; });
    const current = wallet();
    adminDialog.querySelector('[data-dcal-wallet]').textContent = current?.address
      ? `${shortAddress(current.address)}${current.chainId === BASE_CHAIN_ID ? '' : ' · switch to Base'}` : 'Not connected';
    clearLocalButton.hidden = !localError;
    if (localError) say(`${localError}. Saving is paused so nothing is overwritten.`, adminStatus, 'error');
    else if (loadError) say(`${loadError}. Local edits are still shown; export is paused.`, adminStatus, 'error');
    else if (!allowed) say('Read-only preview. Connect the Canopy admin wallet on Base to schedule, edit or export entries.');
    else say(`Admin wallet connected. ${local.length ? `${local.length} local change${local.length === 1 ? '' : 's'} waiting to export.` : 'Choose a preset, then drop it on a day.'}`);
    if (!allowed && editorDialog.open) editorDialog.close();
    doc.querySelectorAll('[data-admin-gated]').forEach(el => {
      el.setAttribute('aria-disabled', String(!allowed));
      el.title = allowed ? el.dataset.adminGated : 'Admin wallet on Base required';
    });
  }

  const clocks = [...doc.querySelectorAll('[data-dcal-clock]')];
  let clockTimer = 0;
  const tick = () => clocks.forEach(el => { el.textContent = `${clockTime.format(new Date(now()))} UTC`; el.dateTime = new Date(now()).toISOString(); });
  const startClock = () => { tick(); if (!clockTimer) clockTimer = view.setInterval(tick, 30000); };
  const stopClock = () => { if (!adminDialog.open && !creatorDialog.open) { view.clearInterval(clockTimer); clockTimer = 0; } };
  for (const dialog of [adminDialog, creatorDialog]) {
    dialog.addEventListener('close', stopClock);
    dialog.querySelector('[data-dcal-close]').addEventListener('click', () => dialog.close());
    dialog.querySelector('[data-dcal-refresh]').addEventListener('click', () => { void load(); });
    const info = dialog.querySelector('[data-dcal-info]');
    info?.addEventListener('click', () => {
      const about = doc.getElementById(info.getAttribute('aria-controls'));
      about.hidden = !about.hidden;
      info.setAttribute('aria-expanded', String(!about.hidden));
    });
  }
  const openDialog = (dialog, calendar) => {
    doc.dispatchEvent(new CustomEvent('decentcanopy:close-ankh-menus'));
    calendar.render(); startClock();
    if (!dialog.open) dialog.showModal();
  };
  doc.querySelectorAll('[data-open-admin-dcal]').forEach(el => el.addEventListener('click', () => {
    if (el.getAttribute('aria-disabled') === 'true') return;
    openDialog(adminDialog, admin);
    void refreshGas();
  }));
  doc.querySelectorAll('[data-open-creator-dcal]').forEach(el => el.addEventListener('click', () => openDialog(creatorDialog, creator)));
  view.addEventListener('decentcanopy:wallet-change', () => { gate(); admin.render(); });
  view.addEventListener('decentcanopy:first-project-campaigns', event => {
    worker = workerCampaignEntries(Array.isArray(event.detail) ? event.detail : []);
    admin.render(); creator.render();
  });
  view.addEventListener('decentcanopy:canopy-campaigns', event => {
    canopyWorker = canopyCampaignEntries(Array.isArray(event.detail) ? event.detail : []);
    admin.render(); creator.render();
  });
  view.addEventListener('decentcanopy:busking-campaigns', event => {
    buskingWorker = buskingCampaignEntries(Array.isArray(event.detail) ? event.detail : []);
    admin.render(); creator.render();
  });
  view.addEventListener('decentcanopy:dcal-notice', event => say(String(event.detail || ''), adminStatus, 'error'));

  async function load() {
    say('Loading the community calendar…', creatorStatus);
    try {
      const [calendar, accounts] = await Promise.all([loadPublished(fetchImpl),
        fetchImpl('contributor-accounts.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)]);
      published = calendar.entries; skipped = calendar.skipped; loadError = '';
      owner = accounts?.contributors?.find(c => c.role === 'owner')?.walletAddress || null;
      say(skipped.length ? `Some entries could not be shown: ${skipped.join('; ')}`
        : 'Campaigns and events scheduled by Canopy stewards. Tentative entries may still move.', creatorStatus, skipped.length ? 'error' : '');
    } catch (error) {
      loadError = error.message;
      say(`${error.message}. Try ↻ again later.`, creatorStatus, 'error');
    }
    gate(); admin.render(); creator.render();
  }
  const ready = load();
  return { admin, creator, ready, gate, state: () => ({ published, local, worker, localError, loadError, skipped }) };
}

// Ankh groves: each ☥ is ringed by trees like the admin grove button.
export function mountAnkhMenus(doc = document) {
  const groves = [...doc.querySelectorAll('[data-ankh-menu]')];
  const items = menu => [...menu.querySelectorAll('[role="menuitem"]')];
  const close = except => groves.forEach(grove => {
    if (grove === except) return;
    grove.querySelector('.ankh-grove').setAttribute('aria-expanded', 'false');
    grove.querySelector('.ankh-menu').hidden = true;
  });
  for (const grove of groves) {
    const trigger = grove.querySelector('.ankh-grove'), menu = grove.querySelector('.ankh-menu');
    trigger.addEventListener('click', event => {
      event.stopPropagation();
      const opening = menu.hidden;
      close(grove);
      menu.hidden = !opening;
      trigger.setAttribute('aria-expanded', String(opening));
      if (opening) items(menu)[0]?.focus();
    });
    grove.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !menu.hidden) { close(); trigger.focus(); return; }
      if (menu.hidden || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const list = items(menu), at = list.indexOf(doc.activeElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? list.length - 1
        : (at + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
      list[next]?.focus();
    });
    menu.addEventListener('click', event => {
      const item = event.target.closest('[role="menuitem"]');
      if (!item) return;
      if (item.getAttribute('aria-disabled') === 'true') { event.stopImmediatePropagation(); return; }
      close();
      if (item.dataset.ankhProxy) doc.getElementById(item.dataset.ankhProxy)?.click();
    });
  }
  doc.addEventListener('click', event => { if (!event.target.closest('[data-ankh-menu]')) close(); });
  doc.addEventListener('decentcanopy:close-ankh-menus', () => close());
}

if (typeof document !== 'undefined' && document.getElementById('canopy-admin-dcal')) {
  mountAnkhMenus();
  mountCanopyDcal();
}
