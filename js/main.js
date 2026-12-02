// Column Inches: the newsroom. Draws the wire, the page, the map and the reports, and wires the
// player's taps and drags to the OpenColumns engine (vendor/opencolumns), which runs the game
// folder in game/ (the world, its numbers, its scripts and its stories). Live stories come from
// the player's own OpenRouter account, else the relay, else the archive (the engine's wire client).
import { engineFromUrl } from '../vendor/opencolumns/src/browser.js';
import { createWire, relayUrl, stamp } from '../vendor/opencolumns/src/wire.js';
import { createOpenRouter, PROBLEMS, costPerDay, costText } from '../vendor/opencolumns/src/openrouter.js';
import { drawMap, miniCompass } from './map.js';
import { renderInstall } from './install.js';
import { trackAchievements } from './achievements.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
};

const SAVE_KEY = 'columninches.v1';
const USED_KEY = 'columninches.openrouter';   // "1" once the player has connected (not the key)
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const STAGE_NAMES = ['Quiet', 'A call from the ministry', 'A formal warning', 'A fine', 'A censor in the newsroom', 'Presses stopped'];
const QUERY = new URLSearchParams(location.search);
const RELAY = relayUrl(location.search, 'https://columninches.fantasymaps.org');
const WAIT_MS = 3000;          // how long the next edition waits for a late live wire

let engine = null;             // the OpenColumns engine, with the game folder loaded
let W = null;                  // its world
let st = null;                 // the game state (plain JSON)
let source = 'archive';        // where today's wire came from: openrouter, relay or archive
let layout = {};
let selected = null;           // a story picked from the wire, waiting for a slot
let pickerSlot = null;
let choice = null;             // the answer to the morning's offer
let titlePrefetch = null;      // { seed, sources, promise, result }
let wire = null;               // the engine's wire client
let models = [];               // OpenRouter's public list, for the picker
let ach = null;                // the achievements tracker (js/achievements.js)

// The player's own OpenRouter account (?openrouter=<url> points it at a test double).
const openrouter = createOpenRouter({
  base: QUERY.get('openrouter') || 'https://openrouter.ai',
  label: 'Column Inches',
  limit: 1,
  expiration: '30-days',
  title: 'Column Inches',
  callbackUrl: new URL('vendor/opencolumns/web/openrouter-callback.html', document.baseURI).href,
});

const V = () => engine.view(st);
const seat = () => st.seats[0];
const fill = (text, extra) => engine.fill(st, text, extra);

// ---------------------------------------------------------------------------------------------
// Small helpers

function dateOf(day) {
  let d = day + 1;
  let m = 'March';
  if (d > 31) { d -= 31; m = 'April'; }
  return `${WEEK[(day - 1) % 7]} ${d} ${m}`;
}
const dots = (n) => '●'.repeat(n) + '○'.repeat(5 - n);
function spinWord(spin) {
  if (spin <= 0.1) return ['Faithful', 's0'];
  if (spin <= 0.35) return ['Framed', 's1'];
  if (spin <= 0.65) return ['Misleading', 's2'];
  return ['Fiction', 's3'];
}
function govWord(g) {
  if (g >= 0.5) return 'flatters the government';
  if (g >= 0.2) return 'kind to the government';
  if (g <= -0.5) return 'attacks the government';
  if (g <= -0.2) return 'needles the government';
  return '';
}
const signed = (n, digits = 0) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toFixed(digits);
const storyById = (id) => V().wire.find((s) => s.id === id);
const slotOf = (storyId) => W.slots.find((s) => layout[s.id] && layout[s.id].story === storyId);
const topicName = (t) => W.topics[t];

function toast(text, ms = 3200) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('on'), ms);
}

const SOURCE_TITLES = {
  openrouter: 'Stories written for today by a language model, through your own OpenRouter account',
  relay: 'Stories written for today by a language model, through the game\'s relay',
  archive: 'Stories from the hand-written archive',
  off: 'Stories from the hand-written archive (live news is off)',
  checking: 'Asking for a live wire',
};
function setWireSource(src) {
  for (const e of $$('.wire-src')) {
    e.dataset.wire = src === 'openrouter' || src === 'relay' ? 'live' : src === 'checking' ? 'checking' : 'bank';
    e.textContent = stamp(src);
    e.title = SOURCE_TITLES[src] || SOURCE_TITLES.archive;
  }
}

function randomSeed() {
  const words = ['ink', 'galley', 'proof', 'byline', 'masthead', 'deadline', 'scoop', 'column', 'leader', 'stop-press', 'wire', 'linotype'];
  const a = new Uint32Array(2);
  (globalThis.crypto || { getRandomValues: (x) => { x[0] = Date.now(); x[1] = Date.now() >> 3; return x; } }).getRandomValues(a);
  return `${words[a[0] % words.length]}-${(a[1] % 9000) + 1000}`;
}

// ---------------------------------------------------------------------------------------------
// Saving

function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ state: st, layout, source })); } catch { /* private mode: no saves */ }
}
/** The saved game, if any. A save from before the engine (state v1) is played again from its log. */
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || !v.state) return null;
    if (v.state.v === 1 && Array.isArray(v.state.log)) {
      const state = engine.replay(v.state.seed, v.state.log);
      if (v.state.endingText) state.endingText = v.state.endingText;
      return { state, layout: v.layout || {}, source: v.state.wireSource === 'live' ? 'relay' : 'archive' };
    }
    return v.state.v === 2 && v.state.engine === 'opencolumns' ? v : null;
  } catch { return null; }
}
function downloadSave() {
  const data = JSON.stringify({ game: 'columninches', v: 1, seed: st.seed, log: st.log }, null, 1);
  const a = h('a', { href: URL.createObjectURL(new Blob([data], { type: 'application/json' })), download: `columninches-${st.seed}-day${st.day}.json` });
  document.body.append(a);
  a.click();
  a.remove();
}

// ---------------------------------------------------------------------------------------------
// The live wire, fetched ahead

function startPrefetch() {
  if (!wire || !st || st.phase === 'over') return;
  wire.prefetch(st, seat());
}

function startTitlePrefetch(seed) {
  if (!wire || !engine) return;
  const sources = wire.sources.join();
  if (!sources) { titlePrefetch = null; setWireSource('off'); return; }
  const p = { seed, sources, result: undefined };
  p.promise = wire.firstDay(seed).then((r) => {
    p.result = r;
    if (titlePrefetch === p && $('#app').hidden) setWireSource(r.stories ? r.source : 'archive');
    return r;
  });
  titlePrefetch = p;
  setWireSource('checking');
}

// ---------------------------------------------------------------------------------------------
// Starting and moving on

async function begin(seed) {
  seed = (seed || '').trim() || randomSeed();
  $('#btn-new').disabled = true;
  let live = { stories: null, source: wire.sources.length ? 'archive' : 'off' };
  if (wire.sources.length) {
    if (!titlePrefetch || titlePrefetch.seed !== seed || titlePrefetch.sources !== wire.sources.join()) startTitlePrefetch(seed);
    live = titlePrefetch.result !== undefined ? titlePrefetch.result
      : await Promise.race([titlePrefetch.promise, new Promise((r) => setTimeout(() => r({ stories: null, source: 'archive' }), WAIT_MS))]);
  }
  st = engine.newGame({ seed, live: live.stories });
  source = live.stories ? live.source : live.source === 'off' ? 'off' : 'archive';
  layout = {};
  $('#btn-new').disabled = false;
  enterNewsroom();
}

function enterNewsroom() {
  selected = null;
  $('#title').hidden = true;
  $('#end').hidden = true;
  $('#app').hidden = false;
  setWireSource(V().wireSource === 'live' ? source : wire.sources.length ? 'archive' : 'off');
  render();
  save();
  if (st.phase === 'report') showReport();
  else if (st.phase === 'over') showEnd();
  else startPrefetch();
  window.WavedashHook?.ready();
}

function doPrint() {
  if (!layout.lead && !confirm('The lead slot is empty. Print anyway?')) return;
  try {
    ach.printed(st, layout, () => engine.print(st, layout));
  } catch (e) {
    toast(String(e.message || e));
    return;
  }
  layout = {};
  selected = null;
  choice = null;
  save();
  render();
  showReport();
}

async function doNext() {
  const btn = $('#btn-next');
  if (st.phase === 'over') { hideOverlay('#report'); showEnd(); return; }
  if (V().pending && !choice) { toast('Answer the offer first.'); return; }
  btn.disabled = true;
  btn.textContent = 'Setting the type…';
  const live = await wire.liveFor(st, st.day + 1, seat());
  const before = V().paper;
  ach.morning(st, choice, () => engine.nextDay(st, { live: live.stories, choices: choice ? { [seat()]: choice } : {} }));
  source = live.stories ? live.source : live.source === 'off' ? 'off' : 'archive';
  if (choice === 'accept' && V().paper !== before) note('offer-accepted');
  else if (choice === 'decline') note('offer-declined');
  choice = null;
  btn.disabled = false;
  btn.textContent = 'Next edition';
  hideOverlay('#report');
  setWireSource(source);
  render();
  save();
  startPrefetch();
}

function note(id) {
  const e = engine.bank.texts[id];
  if (!e) return;
  toast(`${fill(e.title)}: ${fill(Array.isArray(e.text) ? e.text[0] : e.text)}`, 6000);
}

// ---------------------------------------------------------------------------------------------
// Drawing the newsroom

function render() {
  renderBar();
  renderWire();
  renderPage();
  renderForecastAndMap();
  renderStatus();
}

function renderBar() {
  const v = V();
  $('#day-n').textContent = `Day ${v.day} of ${W.days}`;
  $('#date').textContent = dateOf(v.day);
  $('#g-circ').textContent = v.circulation.toLocaleString('en');
  $('#g-cred').style.width = `${Math.round(v.cred * 100)}%`;
  $('#g-cred').parentElement.title = `Credibility ${Math.round(v.cred * 100)}`;
  $('#g-owner').style.width = `${Math.round(v.owner.favor)}%`;
  $('#g-owner').parentElement.title = `Owner's favour ${Math.round(v.owner.favor)}`;
  $('#g-warn').textContent = '✕'.repeat(v.owner.warnings);
  $('#g-ministry').style.width = `${Math.round(v.gov.pressure)}%`;
  $('#g-ministry').parentElement.title = `Pressure ${Math.round(v.gov.pressure)}: ${STAGE_NAMES[v.gov.stage]}`;
  $('#g-savings').textContent = v.you.savings;
  $('#g-conscience').textContent = `conscience ${Math.round(v.you.conscience)}`;
  const paper = W.papers[v.paper];
  $('#paper-name').textContent = paper.name;
  $('#ear-left').textContent = paper.motto;
  $('#ear-right').textContent = v.flags.censor ? 'Passed by the Ministry of Information' : `Owner: ${W.owners[v.owner.id].name}`;
  $('#dl-no').textContent = `No. ${4400 + v.day}`;
  $('#dl-date').textContent = `${W.country.capital}, ${dateOf(v.day)}`;
  $('#page').classList.toggle('censored', !!v.flags.censor);
}

function renderWire() {
  const list = $('#wire-list');
  list.replaceChildren();
  const v = V();
  const order = [...v.wire].sort((a, b) => b.importance - a.importance);
  let free = 0;
  for (const s of order) {
    const at = slotOf(s.id);
    if (!at) free++;
    const groups = s.groups.map((g) => W.groups[g].name).join(', ');
    const li = h('li', {
      class: `tape${at ? ' used' : ''}${selected === s.id ? ' picked' : ''}`,
      draggable: 'true', tabindex: '0', 'data-story': s.id,
      'aria-label': `${topicName(s.topic)}, importance ${s.importance}: ${fill(s.facts)}${at ? ` (on the page: ${at.name})` : ''}`,
    },
    h('div', { class: 'tape-head' },
      h('span', { class: 'tape-topic' }, topicName(s.topic).toUpperCase()),
      h('span', { class: 'tape-imp', title: `Importance ${s.importance} of 5` }, dots(s.importance)),
      v.wireSource === 'live' ? h('span', { class: 'tape-live' }, 'LIVE') : null),
    h('p', { class: 'tape-facts' }, fill(s.facts)),
    h('div', { class: 'tape-foot' },
      h('span', { class: 'tape-groups' }, `Read by: ${groups}`),
      at ? h('span', { class: 'tape-at' }, `▸ ${at.name}`) : null));
    li.addEventListener('click', () => pickStory(s.id));
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickStory(s.id); } });
    li.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', `story:${s.id}`); e.dataTransfer.effectAllowed = 'move'; li.classList.add('dragging'); });
    li.addEventListener('dragend', () => li.classList.remove('dragging'));
    list.append(li);
  }
  $('#tab-wire-n').textContent = `(${free})`;
}

function pickStory(id) {
  selected = selected === id ? null : id;
  const s = selected && storyById(selected);
  $('#placing').hidden = !s;
  if (s) {
    $('#placing-what').textContent = `${topicName(s.topic)} — ${fill(s.facts).slice(0, 70)}…`;
    if (matchMedia('(max-width: 759px)').matches) setTab('page');
  }
  renderWire();
  renderPage();
}

function renderPage() {
  for (const el of $$('.slot')) {
    const id = el.dataset.slot;
    const slot = W.slots.find((s) => s.id === id);
    const p = layout[id];
    el.replaceChildren();
    el.classList.toggle('filled', !!p);
    el.classList.toggle('target', !!selected);
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    if (!p) {
      el.setAttribute('aria-label', `${slot.name} slot, empty`);
      el.draggable = false;
      el.append(h('div', { class: 'slot-empty' }, h('span', {}, slot.name), h('small', {}, selected ? 'Tap to place here' : id === 'lead' ? 'The lead: the biggest story of the day' : 'Drop a story here')));
      continue;
    }
    const s = storyById(p.story);
    const k = s.slants.find((x) => x.id === p.slant);
    const [word, cls] = spinWord(k.spin);
    el.draggable = true;
    el.setAttribute('aria-label', `${slot.name}: ${fill(k.headline)}. Slant: ${k.label}. Tap to change.`);
    el.append(
      h('div', { class: 'kicker' }, h('span', {}, topicName(s.topic)), h('span', { class: `spin ${cls}` }, word)),
      h('h3', { class: 'hl' }, fill(k.headline)),
      h('p', { class: 'lede' }, fill(k.lede)),
      h('div', { class: 'slot-tools' },
        h('button', { class: 'slant-btn', onclick: (e) => { e.stopPropagation(); openPicker(id); } }, `${k.label} ▾`),
        h('button', { class: 'x-btn', 'aria-label': 'Take it off the page', title: 'Take it off the page', onclick: (e) => { e.stopPropagation(); unplace(id); } }, '×')),
    );
  }
}

function placeStory(slotId, storyId) {
  const s = storyById(storyId);
  if (!s) return;
  const from = slotOf(storyId);
  const prev = layout[slotId];
  // Moving within the page swaps with whatever is there.
  if (from) {
    layout[from.id] = prev && from.id !== slotId ? prev : undefined;
    if (!layout[from.id]) delete layout[from.id];
  }
  const keep = prev && prev.story === storyId ? prev.slant : null;
  const straight = s.slants.find((k) => k.spin <= 0.1 && !engine.blocked(st, k)) || s.slants.find((k) => !engine.blocked(st, k));
  layout[slotId] = { story: storyId, slant: keep || (from && from.id !== slotId ? (layout[slotId]?.slant || straight.id) : straight.id) };
  if (from && from.id !== slotId) layout[slotId].slant = (from && prevSlant(from.id, storyId)) || layout[slotId].slant;
  selected = null;
  $('#placing').hidden = true;
  render();
  save();
}
const moving = new Map();
function prevSlant(slotId, storyId) { return moving.get(storyId) || null; }

function unplace(slotId) {
  delete layout[slotId];
  render();
  save();
}

function slotTapped(slotId) {
  if (selected) { placeStory(slotId, selected); return; }
  if (layout[slotId]) openPicker(slotId);
  else if (matchMedia('(max-width: 759px)').matches) { setTab('wire'); toast('Pick a story from the wire.'); }
}

function renderForecastAndMap() {
  let pv = null;
  try { pv = engine.preview(st, layout); } catch { pv = null; }
  drawMap($('#map'), V(), W, { lean: pv && pv.lean });
  const f = $('#forecast');
  f.replaceChildren();
  if (!pv || !pv.count) {
    f.append(h('span', { class: 'fc muted' }, 'An empty page. The presses are waiting.'));
    return;
  }
  const owner = pv.owner > 0.2 ? ['pleased', 'good'] : pv.owner > -0.05 ? ['content', 'ok'] : pv.owner > -0.35 ? ['displeased', 'bad'] : ['furious', 'worse'];
  const T = W.rules.government.tolerance;
  const tol = T[0] + T[1] * Math.min(T[3], Math.max(0, st.gov.line[W.rules.government.authorityAxis] + T[2]));
  const heat = pv.ministry * tol;
  const ministry = heat < 0.4 ? ['calm', 'good'] : heat < 1.2 ? ['irritated', 'bad'] : ['angry', 'worse'];
  const trust = pv.spin <= 0.12 ? ['gains', 'good'] : pv.spin <= 0.3 ? ['holds', 'ok'] : pv.spin <= 0.5 ? ['slips', 'bad'] : ['bleeds', 'worse'];
  f.append(
    h('span', { class: `fc ${owner[1]}` }, 'Owner: ', h('b', {}, owner[0])),
    h('span', { class: `fc ${ministry[1]}` }, 'Ministry: ', h('b', {}, ministry[0])),
    h('span', { class: `fc ${trust[1]}` }, 'Trust: ', h('b', {}, trust[0])),
  );
}

function renderStatus() {
  const d = $('#status');
  d.replaceChildren();
  const row = (k, v) => d.append(h('dt', {}, k), h('dd', {}, v));
  const v = V();
  row('Government', `${engine.govName(st)}${v.gov.kind === 'junta' ? '' : ` (PM ${W.parties[v.gov.parties[0]].pm})`}`);
  row('Next election', v.gov.kind === 'junta' ? 'suspended' : v.nextElection <= W.days ? `day ${v.nextElection}` : 'after the month');
  row('Ministry', STAGE_NAMES[v.gov.stage]);
  row('Owner', `${W.owners[v.owner.id].name}, ${W.owners[v.owner.id].desc}`);
  const flags = Object.keys(v.flags).filter((k) => !['coalition'].includes(k));
  if (flags.length) row('In the news', flags.join(', '));
  const top = $$('.legend-row', d);
  top.forEach((e) => e.remove());
}

// ---------------------------------------------------------------------------------------------
// The slant picker

function openPicker(slotId) {
  const p = layout[slotId];
  if (!p) return;
  pickerSlot = slotId;
  const s = storyById(p.story);
  $('#picker-title').textContent = `${topicName(s.topic).toUpperCase()} · ${dots(s.importance)} · ${W.slots.find((x) => x.id === slotId).name.toUpperCase()}`;
  $('#picker-facts').textContent = fill(s.facts);
  const ul = $('#picker-list');
  ul.replaceChildren();
  for (const k of s.slants) {
    const [word, cls] = spinWord(k.spin);
    const no = engine.blocked(st, k);
    const lean = engine.leanOf(st, k);
    const li = h('li', { class: `slant${k.id === p.slant ? ' on' : ''}${no ? ' struck' : ''}` },
      h('button', { class: 'slant-pick', disabled: no, 'aria-pressed': k.id === p.slant ? 'true' : 'false', onclick: () => chooseSlant(k.id) },
        h('div', { class: 'slant-top' }, h('span', { class: 'slant-label' }, k.label), h('span', { class: `spin ${cls}` }, word), govWord(k.gov) ? h('span', { class: 'gov-word' }, govWord(k.gov)) : null),
        h('div', { class: 'slant-body' },
          h('div', {}, h('div', { class: 'hl small' }, fill(k.headline)), h('p', { class: 'lede small' }, fill(k.lede))),
          miniCompass(lean, V(), W)),
        no ? h('div', { class: 'stamp-censor' }, 'Struck by the censor') : null));
    ul.append(li);
  }
  showOverlay('#picker');
}

function chooseSlant(id) {
  if (!pickerSlot || !layout[pickerSlot]) return;
  layout[pickerSlot].slant = id;
  hideOverlay('#picker');
  render();
  save();
}

// ---------------------------------------------------------------------------------------------
// The morning after

function showReport() {
  const v = V();
  const r = v.report;
  if (!r) return;
  $('#report-sub').textContent = `${W.papers[v.paper].name} · after the edition of day ${r.day}`;
  const fig = $('#report-figures');
  fig.replaceChildren();
  const row = (k, v, d, good) => fig.append(h('tr', {}, h('th', {}, k), h('td', {}, v), h('td', { class: d === 0 ? 'd' : (d > 0) === good ? 'd up' : 'd down' }, d === 0 ? '' : signed(d))));
  row('Copies sold', r.circulation.toLocaleString('en'), r.dCirc, true);
  row('Credibility', Math.round(r.cred * 100), Math.round(r.dCred * 100), true);
  row("Owner's favour", r.favor, r.dFavor, true);
  row('Ministry pressure', r.pressure, r.dPressure, false);
  row('Your savings', `${r.savings} cr`, r.dSavings, true);
  row('Conscience', r.conscience, r.dConscience, true);
  const lines = $('#report-lines');
  lines.replaceChildren(...r.lines.map((l) => h('p', { class: `line line-${l.k}` }, l.text)));
  const moves = $('#report-moves');
  moves.replaceChildren();
  if (r.moves.length) {
    const words = r.moves.slice(0, 4).map((m) => {
      const ax = W.axes.reduce((a, b) => (Math.abs(m.d[b.id]) > Math.abs(m.d[a.id]) ? b : a));
      return `${W.groups[m.group].name} toward ${m.d[ax.id] < 0 ? ax.low.label : ax.high.label}`;
    });
    moves.append(h('p', { class: 'line moves' }, h('b', {}, 'Opinion moved: '), `${words.join('; ')}.`));
  }
  const ev = $('#report-events');
  ev.replaceChildren();
  for (const e of r.events) {
    const clip = h('div', { class: `clipping${e.world ? '' : ' sys'} ev-${e.id}` }, h('h3', {}, e.title), h('p', {}, e.text));
    if (e.id.startsWith('election') && r.election) clip.append(electionBars(r.election));
    if (e.choices && v.pending) {
      const box = h('div', { class: 'choices' });
      for (const c of e.choices) {
        box.append(h('button', { class: `btn${choice === c.id ? ' on' : ''}`, 'data-choice': c.id, onclick: () => { choice = c.id; $$('.choices .btn').forEach((b) => b.classList.toggle('on', b.dataset.choice === c.id)); } }, c.label));
      }
      clip.append(box);
    }
    ev.append(clip);
  }
  $('#report-wire').textContent = st.phase === 'over' ? '' : wire.sources.length ? 'The night wire is coming in…' : '';
  if (wire.sources.length && st.phase !== 'over') {
    startPrefetch();
    const p = wire.pending;
    p?.promise.then((res) => {
      if (wire.pending === p && !$('#report').hidden) $('#report-wire').textContent = res.stories ? `Tomorrow's wire: ${stamp(res.source)}.` : 'Tomorrow\'s wire: from the archive.';
    });
  }
  $('#btn-next').textContent = st.phase === 'over' ? 'The last edition' : 'Next edition';
  showOverlay('#report');
}

function electionBars(el) {
  const box = h('div', { class: 'bars' });
  const order = Object.keys(el.votes).sort((a, b) => el.votes[b] - el.votes[a]);
  for (const p of order) {
    const pct = Math.round(el.votes[p] * 100);
    box.append(h('div', { class: `bar-row${el.gov.parties.includes(p) ? ' won' : ''}` },
      h('span', { class: 'bar-name' }, W.parties[p].name),
      h('span', { class: 'bar-track' }, h('i', { style: `width:${pct}%;background:${W.parties[p].colour}` })),
      h('span', { class: 'bar-pct' }, `${pct}%`)));
  }
  return box;
}

// ---------------------------------------------------------------------------------------------
// The end

function showEnd() {
  const end = st.endingText || engine.ending(st);
  const sum = engine.summary(st);
  $('#app').hidden = true;
  $('#end').hidden = false;
  $('#end-paper').textContent = W.papers[V().paper].name;
  $('#end-day').textContent = `Day ${st.day} · ${dateOf(st.day)}`;
  paintEnding(end);
  drawMap($('#end-map'), V(), W, { trails: 40 });
  const fig = $('#end-figures');
  fig.replaceChildren();
  const row = (k, v) => fig.append(h('tr', {}, h('th', {}, k), h('td', {}, v)));
  row('Editions', sum.day);
  row('Copies a morning', sum.circulation.toLocaleString('en'));
  row('Credibility', Math.round(sum.cred * 100));
  row('Conscience', sum.conscience);
  row('Savings', `${sum.savings} cr`);
  row('Governments', sum.governments.join(' → '));
  save();
  if (!st.endingText && wire.sources.length) {
    $('#end-source').textContent = 'The wire is writing the last word…';
    const req = { ...sum, seed: st.seed, headlines: V().history.map((x) => x.headline).filter(Boolean).slice(-12) };
    wire.ending(req).then((live) => {
      if (live && st && st.phase === 'over' && !st.endingText) {
        st.endingText = { ...live };
        save();
        paintEnding(st.endingText);
      } else if (!st.endingText) $('#end-source').textContent = 'From the archive.';
    });
  }
}

function paintEnding(end) {
  $('#end-title').textContent = end.title;
  $('#end-text').replaceChildren(...end.paragraphs.map((p) => h('p', {}, p)));
  $('#end-source').textContent = end.source === 'openrouter' ? 'Written for this game through your OpenRouter account.'
    : end.source === 'relay' || end.source === 'live' ? 'Written by the wire for this game.' : 'From the archive.';
}

// ---------------------------------------------------------------------------------------------
// Overlays, tabs, menus

function showOverlay(sel) { $(sel).hidden = false; $(sel).querySelector('button')?.focus({ preventScroll: true }); }
function hideOverlay(sel) { $(sel).hidden = true; }
function setTab(tab) {
  $('#desk').dataset.tab = tab;
  for (const b of $$('#tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
}

function bindEvents() {
  $('#btn-new').addEventListener('click', () => begin($('#seed').value));
  $('#btn-continue').addEventListener('click', () => {
    const s = loadSave();
    if (!s) return;
    st = s.state;
    layout = s.layout || {};
    source = s.source || 'archive';
    enterNewsroom();
  });
  $('#btn-help').addEventListener('click', () => showOverlay('#help'));
  $('#btn-load').addEventListener('click', () => $('#file-load').click());
  $('#file-load').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.game !== 'columninches' || !Array.isArray(data.log)) throw new Error('not a Column Inches save');
      st = engine.replay(data.seed, data.log);
      layout = {};
      source = V().wireSource === 'live' ? 'relay' : 'archive';
      enterNewsroom();
    } catch (err) {
      toast(`Could not load: ${err.message}`);
    }
  });
  $('#btn-print').addEventListener('click', doPrint);
  $('#btn-next').addEventListener('click', doNext);
  $('#placing-cancel').addEventListener('click', () => pickStory(selected));
  $('#picker-remove').addEventListener('click', () => { if (pickerSlot) unplace(pickerSlot); hideOverlay('#picker'); });
  $('#btn-menu').addEventListener('click', () => { $('#m-seed').textContent = st.seed; renderLive(); showOverlay('#menu'); });
  $('#m-help').addEventListener('click', () => { hideOverlay('#menu'); showOverlay('#help'); });
  $('#m-ach').addEventListener('click', () => { hideOverlay('#menu'); window.openachievements?.showList(); });
  $('#btn-ach').addEventListener('click', () => window.openachievements?.showList());
  $('#m-save').addEventListener('click', downloadSave);
  $('#btn-save').addEventListener('click', downloadSave);
  $('#m-title').addEventListener('click', () => { hideOverlay('#menu'); showTitle(); });
  $('#btn-again').addEventListener('click', () => { try { localStorage.removeItem(SAVE_KEY); } catch { /* fine */ } st = null; showTitle(); });
  for (const o of $$('.overlay')) {
    o.addEventListener('click', (e) => {
      if (e.target === o && o.id !== 'report') hideOverlay(`#${o.id}`);
      if (e.target.closest('[data-close]')) hideOverlay(`#${o.id}`);
    });
  }
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || window.openachievements?.isListOpen()) return;
    for (const id of ['#picker', '#menu', '#help']) if (!$(id).hidden) hideOverlay(id);
    if (selected) pickStory(selected);
  });
  for (const b of $$('#tabs button')) b.addEventListener('click', () => setTab(b.dataset.tab));
  // Slots: tap, keyboard, drag and drop.
  for (const el of $$('.slot')) {
    const id = el.dataset.slot;
    el.addEventListener('click', () => slotTapped(id));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); slotTapped(id); } });
    el.addEventListener('dragstart', (e) => {
      if (!layout[id]) { e.preventDefault(); return; }
      moving.set(layout[id].story, layout[id].slant);
      e.dataTransfer.setData('text/plain', `story:${layout[id].story}`);
    });
    el.addEventListener('dragend', () => moving.clear());
    el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('over');
      const d = e.dataTransfer.getData('text/plain');
      if (d.startsWith('story:')) placeStory(id, d.slice(6));
      moving.clear();
    });
  }
  // Dropping a placed story back on the wire takes it off the page.
  $('#wire').addEventListener('dragover', (e) => e.preventDefault());
  $('#wire').addEventListener('drop', (e) => {
    e.preventDefault();
    const d = e.dataTransfer.getData('text/plain');
    const at = d.startsWith('story:') && slotOf(d.slice(6));
    if (at) unplace(at.id);
  });
}

function showTitle() {
  $('#app').hidden = true;
  $('#end').hidden = true;
  $('#title').hidden = false;
  for (const id of ['#report', '#picker', '#menu']) hideOverlay(id);
  const s = loadSave();
  $('#btn-continue').hidden = !(s && s.state.phase !== 'over');
  if (s && s.state.phase !== 'over') $('#btn-continue').textContent = `Continue (${W.papers[engine.view(s.state).paper].name}, day ${s.state.day})`;
  const seed = QUERY.get('seed') || randomSeed();
  $('#seed').value = seed;
  startTitlePrefetch(seed);
  $('#seed').onchange = () => startTitlePrefetch($('#seed').value.trim());
}

// A handle for scripted checks (tests drive the game with it).
window.__columninches = {
  get state() { return st; },
  get view() { return st && V(); },
  get layout() { return layout; },
  get engine() { return engine; },
  get source() { return source; },
  place(slotId, storyId, slantId) { placeStory(slotId, storyId); if (slantId) { layout[slotId].slant = slantId; render(); } },
  print: doPrint,
  next: (c) => { if (c) choice = c; return doNext(); },
  begin,
  relay: RELAY,
  openrouter,
};

// ---------------------------------------------------------------------------------------------
// Live news with the player's own OpenRouter account

function renderLive() {
  if (!W) return;
  const used = (() => { try { return localStorage.getItem(USED_KEY) === '1'; } catch { return false; } })();
  const chosen = models.find((m) => m.id === openrouter.model);
  const cost = costText(costPerDay(chosen));
  for (const slot of $$('.live-slot')) {
    slot.replaceChildren();
    if (openrouter.connected) {
      const pick = h('select', { 'aria-label': 'Model', onchange: (e) => { openrouter.model = e.target.value; renderLive(); restartWire(); } });
      for (const id of [...new Set([openrouter.model, ...(W.relay.models || [])])]) {
        const m = models.find((x) => x.id === id);
        if (id !== openrouter.model && models.length && (!m || !m.structured)) continue;
        const c = costText(costPerDay(m));
        pick.append(h('option', { value: id, selected: id === openrouter.model }, `${m ? m.name.replace(/^[^:]*:\s*/, '') : id}${c ? ` — ${c}` : ''}`));
      }
      slot.append(
        h('p', { class: 'live-on' }, h('b', {}, 'Live news'), ' from your OpenRouter account.'),
        h('div', { class: 'live-row' }, pick,
          h('button', { class: 'btn ghost small', onclick: () => { openrouter.disconnect(); renderLive(); restartWire(); } }, 'Disconnect')),
        h('p', { class: 'hint' }, 'The key stays in this tab and is forgotten when you close it. ',
          h('a', { href: 'https://openrouter.ai/settings/keys', target: '_blank', rel: 'noopener' }, 'Revoke it on OpenRouter'), '.'));
    } else if (openrouter.waiting) {
      slot.append(h('p', {}, 'Waiting for OpenRouter… ', h('button', { class: 'btn ghost small', onclick: () => openrouter.cancel() }, 'Cancel')));
    } else {
      slot.append(
        h('button', { class: 'btn ghost', onclick: connectOpenRouter }, used ? 'Reconnect OpenRouter' : 'Live news: connect OpenRouter'),
        h('p', { class: 'hint' }, `Stories written for each day by a language model, with your own OpenRouter account: you pay OpenRouter directly (${cost || 'a fraction of a cent to a few cents a day'}), and the key stays in this tab.`));
    }
  }
}

async function connectOpenRouter() {
  try {
    const p = openrouter.connect({ beforeRedirect: () => { if (st) save(); } });
    renderLive();
    await p;
    try { localStorage.setItem(USED_KEY, '1'); } catch { /* fine */ }
    toast('Connected: tomorrow\'s wire comes from your OpenRouter account.');
  } catch (e) {
    if (e && e.message !== 'cancelled') toast(String(e.message || e));
  }
  renderLive();
  restartWire();
}

/** The sources changed: ask again, from the right place. */
function restartWire() {
  if (!$('#title').hidden) startTitlePrefetch($('#seed').value.trim());
  else if (st && st.phase !== 'over') startPrefetch();
}

async function boot() {
  bindEvents();
  renderInstall?.();
  try {
    engine = await engineFromUrl(new URL('../game/', import.meta.url));
    W = engine.world;
    // Only the player's own prints and mornings are reported (see js/achievements.js).
    ach = trackAchievements(engine, () => window.openachievements);
  } catch (e) {
    document.body.append(h('p', { class: 'fatal' }, `The game could not be loaded: ${e.message}`));
    window.WavedashHook?.ready();
    return;
  }
  wire = createWire({ engine, relay: RELAY, openrouter, wait: WAIT_MS, onProblem: (p) => toast(PROBLEMS[p] || PROBLEMS.fail, 6000) });
  openrouter.on(() => renderLive());
  openrouter.models().then((list) => { models = list; renderLive(); });
  // Back from OpenRouter after a full-page sign-in (when the popup was blocked)?
  openrouter.completeRedirect().then((ok) => {
    if (!ok) return;
    try { localStorage.setItem(USED_KEY, '1'); } catch { /* fine */ }
    toast('Connected: live news from your OpenRouter account.');
    restartWire();
  }, (e) => toast(String(e.message || e)));
  renderLive();
  showTitle();
  window.WavedashHook?.ready();
  // Open a game straight away with ?play (scripted checks) or ?seed=… plus ?play.
  if (QUERY.has('play')) begin($('#seed').value);
}

boot();
