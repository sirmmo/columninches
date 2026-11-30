// Column Inches: the newsroom. Draws the wire, the page, the map and the reports, and wires the
// player's taps and drags to the rules (js/rules.js). Live stories come through js/wire.js.
import { GROUPS, GROUP_IDS, PARTIES, PAPERS, OWNERS, SLOTS, TOPICS } from './world.js';
import { loadBank } from './bank.js';
import {
  newGame, print, nextDay, replay, preview, blocked, leanOf, compact, ending, summary, sameGovernment,
  stageCap, RULES, STAGE_NAMES,
} from './rules.js';
import { fill, govName } from './text.js';
import { drawMap, miniCompass, SHORT } from './map.js';
import { relayUrl, fetchWire, fetchEnding, within } from './wire.js';
import { renderInstall } from './install.js';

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
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const RELAY = relayUrl();
const WAIT_MS = 3000;          // how long the next edition waits for a late live wire

let bank = null;
let st = null;
let layout = {};
let selected = null;           // a story picked from the wire, waiting for a slot
let pickerSlot = null;
let choice = null;             // the answer to the morning's offer
let prefetch = null;           // { day, gov, promise, result }
let titlePrefetch = null;      // { seed, promise }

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
const storyById = (id) => st.wire.find((s) => s.id === id);
const slotOf = (storyId) => SLOTS.find((s) => layout[s.id] && layout[s.id].story === storyId);

function toast(text, ms = 3200) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('on'), ms);
}

function setWireSource(src) {
  for (const e of $$('.wire-src')) {
    e.dataset.wire = src;
    e.textContent = src === 'live' ? 'live' : src === 'checking' ? 'checking…' : src === 'off' ? 'archive (relay off)' : 'archive';
    e.title = src === 'live' ? 'Stories written for today by a language model, through the relay' : 'Stories from the hand-written archive';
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
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ state: st, layout })); } catch { /* private mode: no saves */ }
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw);
    return v && v.state && v.state.v === 1 ? v : null;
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
  if (!RELAY || !st || st.phase === 'over') return;
  const day = st.day + 1;
  if (day > RULES.days) return;
  const req = compact(st, day);
  const p = { day, gov: JSON.parse(JSON.stringify(st.gov)), result: undefined };
  p.promise = fetchWire(RELAY, req).then((r) => { p.result = r; return r; });
  prefetch = p;
}

/** The live wire for the day about to start, if it is ready (or arrives within a few seconds). */
async function liveFor(day) {
  if (!RELAY) return null;
  // A wire asked for under another government is stale: ask again, with today's state.
  if (!prefetch || prefetch.day !== day || !sameGovernment({ gov: prefetch.gov }, st)) startPrefetch();
  if (!prefetch || prefetch.day !== day) return null;
  if (prefetch.result !== undefined) return prefetch.result;
  return within(prefetch.promise, WAIT_MS, null);
}

function startTitlePrefetch(seed) {
  if (!RELAY || !bank) { setWireSource(RELAY ? 'bank' : 'off'); return; }
  const probe = newGame(bank, { seed });
  const p = { seed, result: undefined };
  p.promise = fetchWire(RELAY, compact(probe, 1)).then((r) => {
    p.result = r;
    if (titlePrefetch === p) setWireSource(r ? 'live' : 'bank');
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
  let live = null;
  if (RELAY) {
    if (!titlePrefetch || titlePrefetch.seed !== seed) startTitlePrefetch(seed);
    live = titlePrefetch.result !== undefined ? titlePrefetch.result : await within(titlePrefetch.promise, WAIT_MS, null);
  }
  st = newGame(bank, { seed, live });
  layout = {};
  $('#btn-new').disabled = false;
  enterNewsroom();
}

function enterNewsroom() {
  selected = null;
  $('#title').hidden = true;
  $('#end').hidden = true;
  $('#app').hidden = false;
  setWireSource(st.wireSource);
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
    print(st, bank, layout);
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
  if (st.pending && !choice) { toast('Answer the offer first.'); return; }
  btn.disabled = true;
  btn.textContent = 'Setting the type…';
  const live = await liveFor(st.day + 1);
  const before = st.paper;
  nextDay(st, bank, live, choice);
  if (choice === 'accept' && st.paper !== before) note('offer-accepted');
  else if (choice === 'decline') note('offer-declined');
  choice = null;
  btn.disabled = false;
  btn.textContent = 'Next edition';
  hideOverlay('#report');
  setWireSource(st.wireSource);
  render();
  save();
  startPrefetch();
}

function note(id) {
  const e = bank.events.system[id];
  if (!e) return;
  toast(`${fill(st, e.title)}: ${fill(st, Array.isArray(e.text) ? e.text[0] : e.text)}`, 6000);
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
  $('#day-n').textContent = `Day ${st.day} of ${RULES.days}`;
  $('#date').textContent = dateOf(st.day);
  $('#g-circ').textContent = st.circulation.toLocaleString('en');
  $('#g-cred').style.width = `${Math.round(st.cred * 100)}%`;
  $('#g-cred').parentElement.title = `Credibility ${Math.round(st.cred * 100)}`;
  $('#g-owner').style.width = `${Math.round(st.owner.favor)}%`;
  $('#g-owner').parentElement.title = `Owner's favour ${Math.round(st.owner.favor)}`;
  $('#g-warn').textContent = '✕'.repeat(st.owner.warnings);
  $('#g-ministry').style.width = `${Math.round(st.gov.pressure)}%`;
  $('#g-ministry').parentElement.title = `Pressure ${Math.round(st.gov.pressure)}: ${STAGE_NAMES[st.gov.stage]}`;
  $('#g-savings').textContent = st.you.savings;
  $('#g-conscience').textContent = `conscience ${Math.round(st.you.conscience)}`;
  const paper = PAPERS[st.paper];
  $('#paper-name').textContent = paper.name;
  $('#ear-left').textContent = paper.motto;
  $('#ear-right').textContent = st.flags.censor ? 'Passed by the Ministry of Information' : `Owner: ${OWNERS[st.owner.id].name}`;
  $('#dl-no').textContent = `No. ${4400 + st.day}`;
  $('#dl-date').textContent = `Port Selden, ${dateOf(st.day)}`;
  $('#page').classList.toggle('censored', !!st.flags.censor);
}

function renderWire() {
  const list = $('#wire-list');
  list.replaceChildren();
  const order = [...st.wire].sort((a, b) => b.importance - a.importance);
  let free = 0;
  for (const s of order) {
    const at = slotOf(s.id);
    if (!at) free++;
    const groups = s.groups.map((g) => GROUPS[g].name).join(', ');
    const li = h('li', {
      class: `tape${at ? ' used' : ''}${selected === s.id ? ' picked' : ''}`,
      draggable: 'true', tabindex: '0', 'data-story': s.id,
      'aria-label': `${TOPICS[s.topic]}, importance ${s.importance}: ${fill(st, s.facts)}${at ? ` (on the page: ${at.name})` : ''}`,
    },
    h('div', { class: 'tape-head' },
      h('span', { class: 'tape-topic' }, TOPICS[s.topic].toUpperCase()),
      h('span', { class: 'tape-imp', title: `Importance ${s.importance} of 5` }, dots(s.importance)),
      st.wireSource === 'live' ? h('span', { class: 'tape-live' }, 'LIVE') : null),
    h('p', { class: 'tape-facts' }, fill(st, s.facts)),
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
    $('#placing-what').textContent = `${TOPICS[s.topic]} — ${fill(st, s.facts).slice(0, 70)}…`;
    if (matchMedia('(max-width: 759px)').matches) setTab('page');
  }
  renderWire();
  renderPage();
}

function renderPage() {
  for (const el of $$('.slot')) {
    const id = el.dataset.slot;
    const slot = SLOTS.find((s) => s.id === id);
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
    el.setAttribute('aria-label', `${slot.name}: ${fill(st, k.headline)}. Slant: ${k.label}. Tap to change.`);
    el.append(
      h('div', { class: 'kicker' }, h('span', {}, TOPICS[s.topic]), h('span', { class: `spin ${cls}` }, word)),
      h('h3', { class: 'hl' }, fill(st, k.headline)),
      h('p', { class: 'lede' }, fill(st, k.lede)),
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
  const straight = s.slants.find((k) => k.spin <= 0.1 && !blocked(st, k)) || s.slants.find((k) => !blocked(st, k));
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
  try { pv = preview(st, layout); } catch { pv = null; }
  drawMap($('#map'), st, { lean: pv && pv.lean });
  const f = $('#forecast');
  f.replaceChildren();
  if (!pv || !pv.count) {
    f.append(h('span', { class: 'fc muted' }, 'An empty page. The presses are waiting.'));
    return;
  }
  const owner = pv.owner > 0.2 ? ['pleased', 'good'] : pv.owner > -0.05 ? ['content', 'ok'] : pv.owner > -0.35 ? ['displeased', 'bad'] : ['furious', 'worse'];
  const tol = 0.5 + 0.7 * Math.min(1.5, Math.max(0, st.gov.line.soc + 0.5));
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
  row('Government', `${govName(st)}${st.gov.kind === 'junta' ? '' : ` (PM ${PARTIES[st.gov.parties[0]].pm})`}`);
  row('Next election', st.gov.kind === 'junta' ? 'suspended' : st.nextElection <= RULES.days ? `day ${st.nextElection}` : 'after the month');
  row('Ministry', `${STAGE_NAMES[st.gov.stage]}${stageCap(st) < 5 ? '' : ''}`);
  row('Owner', `${OWNERS[st.owner.id].name}, ${OWNERS[st.owner.id].desc}`);
  const flags = Object.keys(st.flags).filter((k) => !['coalition'].includes(k));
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
  $('#picker-title').textContent = `${TOPICS[s.topic].toUpperCase()} · ${dots(s.importance)} · ${SLOTS.find((x) => x.id === slotId).name.toUpperCase()}`;
  $('#picker-facts').textContent = fill(st, s.facts);
  const ul = $('#picker-list');
  ul.replaceChildren();
  for (const k of s.slants) {
    const [word, cls] = spinWord(k.spin);
    const no = blocked(st, k);
    const lean = leanOf(st, k);
    const li = h('li', { class: `slant${k.id === p.slant ? ' on' : ''}${no ? ' struck' : ''}` },
      h('button', { class: 'slant-pick', disabled: no, 'aria-pressed': k.id === p.slant ? 'true' : 'false', onclick: () => chooseSlant(k.id) },
        h('div', { class: 'slant-top' }, h('span', { class: 'slant-label' }, k.label), h('span', { class: `spin ${cls}` }, word), govWord(k.gov) ? h('span', { class: 'gov-word' }, govWord(k.gov)) : null),
        h('div', { class: 'slant-body' },
          h('div', {}, h('div', { class: 'hl small' }, fill(st, k.headline)), h('p', { class: 'lede small' }, fill(st, k.lede))),
          miniCompass(lean, st)),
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
  const r = st.report;
  if (!r) return;
  $('#report-sub').textContent = `${PAPERS[st.paper].name} · after the edition of day ${r.day}`;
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
      const dir = Math.abs(m.d.econ) >= Math.abs(m.d.soc) ? (m.d.econ < 0 ? 'the state' : 'the market') : (m.d.soc < 0 ? 'liberty' : 'order');
      return `${GROUPS[m.group].name} toward ${dir}`;
    });
    moves.append(h('p', { class: 'line moves' }, h('b', {}, 'Opinion moved: '), `${words.join('; ')}.`));
  }
  const ev = $('#report-events');
  ev.replaceChildren();
  for (const e of r.events) {
    const clip = h('div', { class: `clipping${e.world ? '' : ' sys'} ev-${e.id}` }, h('h3', {}, e.title), h('p', {}, e.text));
    if (e.id.startsWith('election') && r.election) clip.append(electionBars(r.election));
    if (e.choices && st.pending) {
      const box = h('div', { class: 'choices' });
      for (const c of e.choices) {
        box.append(h('button', { class: `btn${choice === c.id ? ' on' : ''}`, 'data-choice': c.id, onclick: () => { choice = c.id; $$('.choices .btn').forEach((b) => b.classList.toggle('on', b.dataset.choice === c.id)); } }, c.label));
      }
      clip.append(box);
    }
    ev.append(clip);
  }
  $('#report-wire').textContent = st.phase === 'over' ? '' : RELAY ? 'The night wire is coming in…' : '';
  if (RELAY && st.phase !== 'over') {
    if (!prefetch || prefetch.day !== st.day + 1 || !sameGovernment({ gov: prefetch.gov }, st)) startPrefetch();
    const p = prefetch;
    p?.promise.then((res) => { if (prefetch === p && !$('#report').hidden) $('#report-wire').textContent = res ? 'Tomorrow\'s wire: live.' : 'Tomorrow\'s wire: from the archive.'; });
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
      h('span', { class: 'bar-name' }, PARTIES[p].name),
      h('span', { class: 'bar-track' }, h('i', { style: `width:${pct}%;background:${PARTIES[p].colour}` })),
      h('span', { class: 'bar-pct' }, `${pct}%`)));
  }
  return box;
}

// ---------------------------------------------------------------------------------------------
// The end

function showEnd() {
  const end = st.endingText || ending(st, bank);
  const sum = summary(st);
  $('#app').hidden = true;
  $('#end').hidden = false;
  $('#end-paper').textContent = PAPERS[st.paper].name;
  $('#end-day').textContent = `Day ${st.day} · ${dateOf(st.day)}`;
  paintEnding(end);
  drawMap($('#end-map'), st, { trails: 40 });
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
  if (!st.endingText && RELAY) {
    $('#end-source').textContent = 'The wire is writing the last word…';
    const req = { ...sum, seed: st.seed, headlines: st.history.map((x) => x.headline).filter(Boolean).slice(-12) };
    fetchEnding(RELAY, req).then((live) => {
      if (live && st && st.phase === 'over' && !st.endingText) {
        st.endingText = { ...live, source: 'live' };
        save();
        paintEnding(st.endingText);
      } else if (!st.endingText) $('#end-source').textContent = 'From the archive.';
    });
  }
}

function paintEnding(end) {
  $('#end-title').textContent = end.title;
  $('#end-text').replaceChildren(...end.paragraphs.map((p) => h('p', {}, p)));
  $('#end-source').textContent = end.source === 'live' ? 'Written by the wire for this game.' : 'From the archive.';
}

// ---------------------------------------------------------------------------------------------
// Overlays, tabs, menus

function showOverlay(sel) { $(sel).hidden = false; $(sel).querySelector('button')?.focus({ preventScroll: true }); }
function hideOverlay(sel) { $(sel).hidden = true; }
function setTab(tab) {
  $('#desk').dataset.tab = tab;
  for (const b of $$('#tabs button')) b.classList.toggle('on', b.dataset.tab === tab);
}

function wire() {
  $('#btn-new').addEventListener('click', () => begin($('#seed').value));
  $('#btn-continue').addEventListener('click', () => {
    const s = loadSave();
    if (!s) return;
    st = s.state;
    layout = s.layout || {};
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
      st = replay(bank, data.seed, data.log);
      layout = {};
      enterNewsroom();
    } catch (err) {
      toast(`Could not load: ${err.message}`);
    }
  });
  $('#btn-print').addEventListener('click', doPrint);
  $('#btn-next').addEventListener('click', doNext);
  $('#placing-cancel').addEventListener('click', () => pickStory(selected));
  $('#picker-remove').addEventListener('click', () => { if (pickerSlot) unplace(pickerSlot); hideOverlay('#picker'); });
  $('#btn-menu').addEventListener('click', () => { $('#m-seed').textContent = st.seed; showOverlay('#menu'); });
  $('#m-help').addEventListener('click', () => { hideOverlay('#menu'); showOverlay('#help'); });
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
    if (e.key !== 'Escape') return;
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
  if (s && s.state.phase !== 'over') $('#btn-continue').textContent = `Continue (${PAPERS[s.state.paper].name}, day ${s.state.day})`;
  const seed = new URLSearchParams(location.search).get('seed') || randomSeed();
  $('#seed').value = seed;
  startTitlePrefetch(seed);
  $('#seed').onchange = () => startTitlePrefetch($('#seed').value.trim());
}

// A handle for scripted checks (tests drive the game with it).
window.__columninches = {
  get state() { return st; },
  get layout() { return layout; },
  get bank() { return bank; },
  place(slotId, storyId, slantId) { placeStory(slotId, storyId); if (slantId) { layout[slotId].slant = slantId; render(); } },
  print: doPrint,
  next: (c) => { if (c) choice = c; return doNext(); },
  begin,
  relay: RELAY,
};

async function boot() {
  wire();
  renderInstall?.();
  try {
    bank = await loadBank();
  } catch (e) {
    document.body.append(h('p', { class: 'fatal' }, `The archive could not be loaded: ${e.message}`));
    window.WavedashHook?.ready();
    return;
  }
  showTitle();
  window.WavedashHook?.ready();
  // Open a game straight away with ?play (scripted checks) or ?seed=… plus ?play.
  if (new URLSearchParams(location.search).has('play')) begin($('#seed').value);
}

boot();
