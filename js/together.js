// Playing together: rival papers in Ardesca, on one device (hot seat, a "Pass to" curtain between
// editors) or online through the Lilienstern game server (js/net.js). The game is OpenColumns'
// table (vendor/opencolumns/src/table.js) on the regional model of the game folder: every paper
// is sold in its own regions, every person's commands go through the table, empty seats are the
// computer's. Online, every browser runs the same table on the room's log; the host's browser
// writes each next day's live wire (with the host's own OpenRouter key, if connected), puts it in
// the relay's story store and shares its key with a `wire` command, and every browser fetches it.
// The newsroom (js/main.js) draws it all, through `api`.
import { engineFromUrl } from '../vendor/opencolumns/src/browser.js';
import { createTable, tableFrom, follow } from '../vendor/opencolumns/src/table.js';
import { createWire, putWire, getWire, within } from '../vendor/opencolumns/src/wire.js';
import * as Net from './net.js';
import { looks } from './country.js';

const SAVE = 'columninches.together';
const GAME = new URL('../game/', import.meta.url);
const SCORING = { mix: 'A mix of all three', readers: 'Most readers', cred: 'Most believed', line: 'Nearest the owner\'s line' };
const ROLE = { you: 'You', person: 'A person', computer: 'The computer', out: 'Not in this game' };
const RULE_FILES = [
  ...['engine', 'game', 'script', 'glassbox', 'story', 'rng', 'simulate', 'table', 'defaults', 'text', 'toml', 'params'].map((f) => `vendor/opencolumns/src/${f}.js`),
  ...['game.toml', 'params.toml', 'regional.toml', 'owner.col', 'government.col', 'world.col', 'reporters.col', 'country.gbx', 'regional.gbx', 'regional.col', 'events.json', 'stories/local.json'].map((f) => `game/${f}`),
];

export function initTogether(api) {
  const { $, $$, h } = api;
  const engines = new Map();
  let hs = null;          // the hot-seat game: { table, config, turn }
  let net = null;         // the online game
  let inbox = Promise.resolve();
  let doc = null;         // hot seat: tomorrow's live wire, asked in the background

  /** The game's engine for a length of game: the regional model, where papers have regions. */
  async function engineFor(days) {
    if (!engines.has(days)) engines.set(days, engineFromUrl(GAME, { params: { model: 'regional', days: String(days) } }));
    return engines.get(days);
  }
  const save = (x) => { try { localStorage.setItem(SAVE, JSON.stringify(x)); } catch { /* private mode */ } };
  const saved = () => { try { const v = JSON.parse(localStorage.getItem(SAVE)); return v && v.kind === 'hotseat' && v.table && v.table.state.phase !== 'over' ? v : null; } catch { return null; } };
  const paperName = (W, seat) => W.papers[seat].name;

  // -------------------------------------------------------------------------------------------
  // The setup sheet

  let roles = null;
  function open() {
    const W = api.solo.W;
    const P = W.start.playable;
    roles = roles || Object.fromEntries(P.map((p, i) => [p, ['you', 'person', 'computer', 'out'][Math.min(i, 3)]]));
    renderSetup();
    $('#t-seed').value = $('#t-seed').value || api.randomSeed();
    $('#t-error').textContent = '';
    api.showOverlay('#together');
  }

  function renderSetup() {
    const W = api.solo.W;
    const box = $('#together-papers');
    box.replaceChildren();
    for (const p of W.start.playable) {
      const paper = W.papers[p];
      const owner = W.owners[paper.owner];
      const sel = h('select', { 'aria-label': `Who edits ${paper.name}`, onchange: (e) => {
        if (e.target.value === 'you') for (const q of Object.keys(roles)) if (roles[q] === 'you') roles[q] = 'person';
        roles[p] = e.target.value;
        renderSetup();
      } });
      for (const [v, t] of Object.entries(ROLE)) sel.append(h('option', { value: v, selected: roles[p] === v }, t));
      const where = paper.regions.map((r) => W.regions.find((x) => x.id === r).name).join(', ');
      box.append(h('div', { class: `setup-paper${roles[p] === 'out' ? ' out' : ''}`, 'data-paper': p, style: `--c:${looks(p).colour}` },
        h('div', { class: 'setup-name' }, h('span', { class: 'mast' }, paper.name), h('small', {}, paper.motto)),
        h('div', { class: 'setup-facts' }, `${owner.name}, ${owner.desc}. Sold in ${where}.`),
        sel));
    }
  }

  function readSetup(online) {
    const W = api.solo.W;
    const papers = W.start.playable.filter((p) => roles[p] !== 'out');
    const people = papers.filter((p) => roles[p] === 'you' || roles[p] === 'person');
    if (papers.length < 2) throw new Error('Two papers at least: choose who edits another one.');
    if (papers.length > W.start.most) throw new Error(`At most ${W.start.most} papers.`);
    if (!people.length) throw new Error('Somebody has to edit a paper: make one of them yours.');
    const me = papers.find((p) => roles[p] === 'you') || people[0];
    if (online && !papers.some((p) => roles[p] === 'you')) throw new Error('Online, choose your own paper (You).');
    return {
      papers, me, people,
      computer: papers.filter((p) => roles[p] === 'computer'),
      days: Number($('#t-days').value), scoring: $('#t-scoring').value,
      seed: ($('#t-seed').value || '').trim() || api.randomSeed(), pace: $('#t-pace').value,
    };
  }

  // -------------------------------------------------------------------------------------------
  // On one device

  async function startLocal() {
    let c;
    try { c = readSetup(false); } catch (e) { $('#t-error').textContent = e.message; return; }
    const engine = await engineFor(c.days);
    const table = createTable(engine, { seed: c.seed, papers: c.papers, humans: c.people, scoring: c.scoring });
    hs = { table, config: c, turn: 0, engine };
    api.hideOverlay('#together');
    keepLocal();
    curtain();
  }

  async function resume() {
    const v = saved();
    if (!v) return;
    const engine = await engineFor(v.config.days);
    hs = { table: tableFrom(engine, v.table), config: v.config, turn: v.turn || 0, engine };
    curtain();
  }

  const keepLocal = () => { if (hs) save({ kind: 'hotseat', config: hs.config, table: hs.table.save(), turn: hs.turn }); };
  /** The people's seats still playing, in seat order. */
  const order = () => hs.table.st.seats.filter((s) => hs.table.humans.has(s) && !hs.table.st.desks[s].over);

  function curtain() {
    const t = hs.table;
    if (t.over) { finishLocal(); return; }
    const seats = order();
    if (!seats.length) {
      // Nobody left but the computer: the days run to the end.
      while (!t.over) t.step();
      keepLocal();
      finishLocal();
      return;
    }
    if (hs.turn >= seats.length) hs.turn = 0;
    const seat = seats[hs.turn];
    const W = hs.engine.world;
    if (hs.turn === 0) askLocalWire();
    $('#curtain').style.setProperty('--c', looks(seat).colour);
    $('#curtain').dataset.paper = seat;
    $('#curtain-kicker').textContent = `Day ${t.st.day} of ${W.days} · ${seats.length > 1 ? `editor ${hs.turn + 1} of ${seats.length}` : 'the only editor'}`;
    $('#curtain-title').textContent = `Pass to the editor of ${paperName(W, seat)}`;
    $('#curtain-text').textContent = t.st.day === 1 && hs.turn === 0 ? 'Rival papers, one country. Each of you lays out a front page in turn; nobody looks at the others\'. Then the presses roll, the night falls, and every editor reads their own morning.' : 'Nobody else looks: this morning\'s report, the wire and the page are yours alone.';
    $('#curtain-go').textContent = `I edit ${paperName(W, seat)}`;
    $('#curtain-go').onclick = () => { api.hideOverlay('#curtain'); deskLocal(seat); };
    $('#app').hidden = true;
    $('#title').hidden = true;
    api.showOverlay('#curtain');
    keepLocal();
  }

  function deskLocal(seat) {
    const t = hs.table;
    const f = t.factionOf(seat);
    const run = (c) => { const r = t.command({ ...c, faction: f }); if (!r.ok) api.toast(r.error); keepLocal(); return r; };
    const mode = {
      kind: 'hotseat', seat, table: t,
      page: () => ({ ...(t.st.desks[seat].page || {}) }),
      setPage(L) { for (const c of pageCommands(t.st.desks[seat].page || {}, L)) if (!run(c).ok) break; },
      send(region) { if (run({ op: 'send', region }).ok) api.afterTrip(tripResult(t.st, region), region); },
      choose(id) { const kind = t.st.desks[seat].pending && t.st.desks[seat].pending.kind; if (run({ op: 'choose', decision: id }).ok) { api.toast(chosen(t.st.desks[seat], kind)); api.render(); } },
      done() { nextLocal(); },
      save: keepLocal,
      renderBar() { tableBar(`Day ${t.st.day} · ${SCORING[hs.config.scoring]} wins · on this device`, t, seat, (s) => (t.isComputer(s) ? 'computer' : order().indexOf(s) < hs.turn ? 'done' : s === seat ? 'editing' : 'waiting')); pressLabel(order().length > hs.turn + 1 ? `Done ▸ ${paperName(hs.engine.world, order()[hs.turn + 1]).replace(/^The /, '')}` : 'Done ▸ print'); },
    };
    api.play(hs.engine, t.st, mode);
    if (t.st.day > 1 && t.st.desks[seat].report) api.showReport();
  }

  function nextLocal() {
    hs.turn += 1;
    if (hs.turn < order().length) { curtain(); return; }
    const t = hs.table;
    const finish = (live) => {
      t.step(live);
      hs.turn = 0;
      doc = null;
      keepLocal();
      if (t.over) finishLocal();
      else curtain();
    };
    // Tomorrow's live wire, if one was asked for this morning (at most a few seconds more).
    if (doc && doc.day === t.st.day + 1) within(doc.promise, 3000, null).then(finish);
    else finish(null);
  }

  function askLocalWire() {
    const w = liveWire(hs.engine);
    if (!w || !w.sources.length) return;
    const t = hs.table;
    const d = { day: t.st.day + 1 };
    d.promise = w.dayDoc(t.st).catch(() => null);
    doc = d;
  }

  function finishLocal() {
    try { localStorage.removeItem(SAVE); } catch { /* fine */ }
    api.play(hs.engine, hs.table.st, { kind: 'hotseat', seat: hs.table.st.seats.find((s) => hs.table.humans.has(s)) || hs.table.st.seats[0], table: hs.table, page: () => ({}), setPage() {}, send() {}, choose() {}, done() {}, save() {} });
    showEnd();
  }

  // -------------------------------------------------------------------------------------------
  // The live wire for a game together: the player's own OpenRouter key (or the relay, if it has a key)

  let relayKeyed = null;
  if (api.relay) fetch(`${api.relay}/healthz`).then((r) => r.json()).then((x) => { relayKeyed = !!x.key; }, () => { relayKeyed = false; });
  const wires = new Map();
  function liveWire(engine) {
    if (!wires.has(engine)) wires.set(engine, createWire({ engine, relay: relayKeyed ? api.relay : null, openrouter: api.openrouter, onProblem: () => {} }));
    const w = wires.get(engine);
    return w.sources.length ? w : null;
  }

  // -------------------------------------------------------------------------------------------
  // Online

  const UNREACHABLE = 'Could not reach the game server, so online play is not available here. You can still play together on this device.';
  const send = (msg) => !!net && !!net.conn && net.conn.send(msg);
  const hello = () => send({ t: 'hello', game: Net.GAME_ID, code: net.code, token: net.token, have: net.started ? net.log.length : 0 });

  function drop() {
    if (net) { const old = net; net = null; old.conn?.close(); }
  }

  async function netStart(code) {
    drop();
    const n = { token: Net.token(), code, owner: false, faction: null, log: [], started: false, away: new Set(), ready: new Set(), readySent: false, pending: 0, pendingPage: null, deadline: null, paused: false, table: null };
    net = n;
    n.version = await Net.rulesVersion(RULE_FILES.map((f) => new URL(`../${f}`, import.meta.url).href)).catch(() => '');
    try {
      n.conn = await Net.connect((msg) => {
        inbox = inbox.then(() => (net === n ? serverMessage(msg) : null)).catch((e) => {
          console.error(e);
          if (net === n) { api.toast(`${e.message}: asking the room for the game again…`, 6000); setTimeout(() => send({ t: 'resync' }), 2500); }
        });
      }, (s) => {
        if (net !== n) return;
        if (s === 'lost') { if (n.started) api.toast('Lost the line to the game server: trying again…'); } else {
          if (n.started) api.toast('Connected again.');
          n.readySent = false;
          hello();
        }
      });
    } catch {
      if (net === n) net = null;
      throw new Error(UNREACHABLE);
    }
  }

  async function host() {
    let c;
    try { c = readSetup(true); } catch (e) { $('#t-error').textContent = e.message; return; }
    $('#t-host').disabled = true;
    try {
      await netStart(null);
      net.owner = true;
      const W = api.solo.W;
      send({
        t: 'create', game: Net.GAME_ID, token: net.token, version: net.version, pace: c.pace, seat: c.papers.indexOf(c.me),
        params: { v: 1, seed: c.seed, days: c.days, scoring: c.scoring, papers: c.papers, computer: c.computer.map((p) => c.papers.indexOf(p)) },
        seed: Net.hashSeed(c.seed),
        families: c.papers.map((p, i) => ({ i, name: W.papers[p].name, color: looks(p).colour })),
      });
    } catch (e) {
      $('#t-error').textContent = e.message;
    } finally {
      $('#t-host').disabled = false;
    }
  }

  async function join(text, direct = false) {
    const code = Net.cleanCode(text);
    if (!code) { $('#t-error').textContent = 'Type the room code.'; return; }
    $('#t-error').textContent = '';
    if (direct) { $('#lobby-box').replaceChildren(h('h2', {}, 'Room ', h('span', { class: 'code' }, code)), h('p', {}, 'Joining…')); api.showOverlay('#lobby'); }
    try {
      await netStart(code);
      hello();
    } catch (e) {
      netError(e.message);
    }
  }

  function netError(msg) {
    if (!$('#together').hidden) { $('#t-error').textContent = msg; return; }
    $('#lobby-box').replaceChildren(h('h2', {}, 'Playing online'), h('p', { class: 'error' }, msg),
      h('div', { class: 'title-actions' }, h('button', { class: 'btn', onclick: () => { api.hideOverlay('#lobby'); drop(); open(); } }, 'Play together on this device'),
        h('button', { class: 'btn ghost', onclick: () => { api.hideOverlay('#lobby'); drop(); setJoin(null); } }, 'Back to the title')));
    api.showOverlay('#lobby');
  }

  const invite = (code) => `${location.origin}${location.pathname}?join=${code}`;
  function setJoin(code) {
    const u = new URL(location.href);
    if (code) u.searchParams.set('join', code); else u.searchParams.delete('join');
    history.replaceState(null, '', u);
  }

  function showLobby(msg) {
    const W = api.solo.W;
    const p = msg.params || {};
    const taken = new Map(msg.taken.map(([f, w, gone]) => [f, { w, gone }]));
    const seated = msg.taken.some(([, w]) => w === 'you');
    const computer = new Set(p.computer || []);
    const same = !net.version || !msg.version || msg.version === net.version;
    const rows = msg.families.map((f) => {
      const t = taken.get(f.i);
      let status;
      if (t) {
        status = [t.w === 'you' ? 'You' : t.w === 'host' ? 'The host' : 'A friend', t.gone ? ' (away)' : ''];
        if (t.gone && !seated && msg.started) status.push(' ', h('button', { class: 'btn small', 'data-f': f.i, onclick: () => pickSeat(f.i) }, 'Take over'));
      } else if (msg.started || computer.has(f.i)) status = ['The computer'];
      else status = [seated ? 'Free: a friend sits here, or the computer' : h('button', { class: 'btn small', 'data-f': f.i, onclick: () => pickSeat(f.i), disabled: !same }, 'Sit here')];
      const id = (p.papers || [])[f.i];
      return h('div', { class: 'seatrow', 'data-paper': id, style: `--c:${f.color}` }, h('i'), h('b', { class: 'mast' }, f.name), h('span', {}, ...status));
    });
    const pace = msg.owner && !msg.started
      ? h('label', { class: 'lobby-pace' }, 'Pace ', (() => { const s = h('select', { onchange: (e) => send({ t: 'pace', pace: e.target.value }) }); for (const [v, t] of Net.PACES) s.append(h('option', { value: v, selected: v === msg.pace }, t)); return s; })())
      : h('p', {}, 'Pace: ', h('b', {}, Net.paceName(msg.pace)));
    const people = msg.taken.length;
    const how = msg.started ? (seated ? 'The game is under way.' : 'The game is under way: only a paper whose editor is away can be taken over.')
      : msg.owner ? (people < 2 ? 'Waiting for a friend: send them the link. (Or begin now: empty seats are the computer\'s.)' : 'Begin when everyone is seated.')
        : seated ? 'The host begins the game.' : 'Pick your paper.';
    const link = h('input', { readonly: true, value: invite(msg.code), 'aria-label': 'Invite link' });
    $('#lobby-box').replaceChildren(
      h('h2', {}, 'Room ', h('span', { class: 'code' }, msg.code)),
      h('p', {}, `${p.days || 30} days · ${SCORING[p.scoring] || SCORING.mix} wins · seed `, h('code', {}, p.seed || '')),
      h('div', { class: 'invite' }, link, h('button', { class: 'btn small', onclick: () => copy(invite(msg.code)) }, 'Copy')),
      h('div', { class: 'seatlist' }, ...rows), pace, h('p', { class: 'hint' }, how),
      same ? '' : h('p', { class: 'error' }, 'This room plays another version of Column Inches: reload the page (all of you).'),
      h('div', { class: 'title-actions' },
        msg.owner && !msg.started ? h('button', { class: 'btn big', id: 'b-begin', disabled: !same, onclick: (e) => { e.target.disabled = true; send({ t: 'begin' }); } }, 'Begin') : '',
        h('button', { class: 'btn ghost', onclick: () => { api.hideOverlay('#lobby'); leave(); setJoin(null); api.showTitle(); } }, 'Leave the room')));
    api.hideOverlay('#together');
    api.showOverlay('#lobby');
  }
  function pickSeat(f) { send({ t: 'pick', faction: f }); $$('#lobby-box button[data-f]').forEach((b) => { b.disabled = true; }); }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); api.toast('Invite link copied'); } catch { api.toast(text, 8000); }
  }

  async function serverMessage(msg) {
    if (msg.t === 'lobby') {
      net.code = msg.code;
      net.owner = msg.owner;
      if (net.started) return;
      setJoin(msg.code);
      showLobby(msg);
    } else if (msg.t === 'start') {
      net.code = msg.code;
      net.owner = msg.owner;
      if (net.started && msg.from > 0 && msg.from === net.log.length) { for (const c of msg.commands) await follow1(c); after(); } else await launch(msg);
    } else if (msg.t === 'cmd') {
      if (!net.started) return;
      if (msg.seq !== net.log.length + 1) { send({ t: 'resync' }); return; }
      await onCommand(msg.cmd);
    } else if (msg.t === 'step') {
      if (!net.started) return;
      if (msg.seq !== net.log.length + 1) { send({ t: 'resync' }); return; }
      await onStep();
    } else if (msg.t === 'away') {
      net.away = new Set(msg.away);
      net.ready = new Set(msg.ready);
      if (net.started) { api.render(); maybeReady(); }
    } else if (msg.t === 'clock') {
      net.paused = msg.paused;
      net.deadline = msg.ms === null || msg.ms === undefined ? null : performance.now() + msg.ms;
      tick();
    } else if (msg.t === 'note') {
      if (net.started) api.toast(String(msg.msg).replace('; the days go on without waiting.', ': the day will not wait for them.'));
    } else if (msg.t === 'err') {
      if (net.started) { api.toast(msg.msg); net.pending = 0; net.pendingPage = null; api.render(); } else netError(msg.msg);
    }
  }

  /** The day's live wire from the store, by its key: tried again for a while, never skipped. */
  async function fetchDoc(key) {
    for (let i = 0; i < 8; i++) {
      const d = await getWire(api.relay, key);
      if (d) return d;
      await new Promise((r) => setTimeout(r, 1500));
    }
    throw new Error('The story store did not give the day\'s wire');
  }

  /** One command of the room's log on this browser's table. */
  async function follow1(c) {
    if (c.op === 'step' && net.table.wireKey) api.toast('Fetching the live wire…', 1500);
    const r = await follow(net.table, c, fetchDoc);
    net.log.push(c);
    return r;
  }

  async function launch(msg) {
    const s = msg.settings || {};
    const p = s.params || {};
    let engine;
    try {
      engine = await engineFor(Number(p.days) || 30);
      net.table = createTable(engine, { seed: String(p.seed), papers: p.papers, humans: (s.players || []).map((f) => p.papers[f]), scoring: p.scoring || 'mix' });
    } catch (e) {
      netError(`This room cannot be played: ${e.message}`);
      return;
    }
    Object.assign(net, { started: true, faction: msg.faction, log: [], readySent: false, pending: 0, pendingPage: null, engine, params: p, generating: null, launches: (net.launches || 0) + 1 });
    for (const c of msg.commands || []) await follow1(c);
    const t = net.table;
    const seat = t.seatOf(msg.faction);
    setJoin(msg.code);
    api.hideOverlay('#lobby');
    api.hideOverlay('#together');
    api.play(engine, t.st, onlineMode(seat));
    if (t.over) { send({ t: 'over' }); showEnd(); return; }
    if (t.st.day > 1 && t.st.desks[seat].report) api.showReport();
    generate();
    maybeReady();
  }

  function after() { api.render(); maybeReady(); }

  async function onCommand(c) {
    const before = net.table.st.desks[net.table.seatOf(net.faction)];
    const hadPending = before && before.pending;
    const r = await follow1(c);
    const mine = c.faction === net.faction;
    if (mine && (c.op === 'place' || c.op === 'unplace')) { net.pending = Math.max(0, net.pending - 1); if (!net.pending) net.pendingPage = null; }
    if (mine && !r.ok && c.op !== 'wire') api.toast(`That did not count: ${r.error}`);
    if (mine && c.op === 'send' && r.ok) { api.afterTrip(tripResult(net.table.st, c.region), c.region); return; }
    if (mine && c.op === 'choose' && r.ok) api.toast(chosen(net.table.st.desks[net.table.seatOf(net.faction)], hadPending && hadPending.kind));
    if (c.op === 'wire' && r.ok && c.faction !== net.faction) api.toast('Tomorrow\'s wire is in: live stories, for everyone.', 3000);
    after();
  }

  async function onStep() {
    const t = net.table;
    await follow1({ op: 'step' });
    net.readySent = false;
    net.pending = 0;
    net.pendingPage = null;
    net.generating = null;
    send({ t: 'fp', seq: net.log.length, fp: t.fingerprint() });
    const seat = t.seatOf(net.faction);
    api.play(net.engine, t.st, onlineMode(seat));
    if (t.over) { send({ t: 'over' }); showEnd(); return; }
    if (t.st.desks[seat].report) api.showReport();
    generate();
    maybeReady();
  }

  /** The host's browser: tomorrow's live wire for every paper, into the store, its key to the room. */
  function generate() {
    const t = net && net.table;
    if (!t || !net.owner || !api.relay || t.over) return;
    const w = liveWire(net.engine);
    if (!w) return;
    const day = t.st.day + 1;
    if (day > net.engine.world.days) return;
    const job = (async () => {
      const d = await w.dayDoc(t.st).catch(() => null);
      if (!d) return;
      const key = await putWire(api.relay, d);
      if (key && net && net.table === t && t.st.day + 1 === day && t.st.phase === 'layout') send({ t: 'req', cmd: { op: 'wire', day, key } });
    })();
    net.generating = { day, job, since: Date.now() };
    job.finally(() => { if (net && net.generating && net.generating.job === job) { net.generating = null; maybeReady(); } });
  }

  function onlineMode(seat) {
    const t = net.table;
    const request = (cmd) => { if (!send({ t: 'req', cmd })) { api.toast('Not connected to the game server: wait a moment.'); return false; } return true; };
    return {
      kind: 'online', seat, table: t,
      get busy() { return net.readySent; },
      page: () => ({ ...(net.pendingPage || t.st.desks[seat].page || {}) }),
      setPage(L) {
        if (net.readySent) { api.toast('Your page has gone to press.'); return; }
        const cmds = pageCommands(t.st.desks[seat].page || {}, L);
        net.pendingPage = { ...L };
        for (const c of cmds) if (request(c)) net.pending += 1;
        if (!net.pending) net.pendingPage = null;
      },
      send(region) { if (request({ op: 'send', region })) api.toast(`Your reporter sets off for ${api.regionName(region)}…`, 1500); },
      choose(id) { request({ op: 'choose', decision: id }); },
      done() {
        if (net.readySent) return;
        net.wantReady = true;
        maybeReady();
        if (!net.readySent) api.toast('Your page is ready; the wire for tomorrow is still coming in…', 3000);
      },
      save() {},
      reportNote: () => (t.st.desks[seat].wireSource === 'live' ? 'Today\'s wire: live, written for this game.' : ''),
      renderBar() {
        const W = net.engine.world;
        const state = (s) => {
          const f = t.factionOf(s);
          if (t.st.desks[s].over) return 'out';
          if (t.isComputer(s)) return 'computer';
          if (net.ready.has(f)) return 'done';
          if (net.away.has(f)) return 'away';
          return s === seat ? (net.readySent ? 'done' : 'editing') : 'editing';
        };
        tableBar(`Room ${net.code} · Day ${t.st.day} of ${W.days} · ${SCORING[net.params.scoring] || ''} wins`, t, seat, state, true);
        pressLabel(net.readySent ? 'Sent to press' : 'Send to press');
        $('#btn-print').disabled = net.readySent;
      },
    };
  }

  /** Ends the day for this browser: when its editor is done (or out of the game), and once the
   * host's wire for tomorrow is in the room (or has had 25 seconds). */
  function maybeReady() {
    if (!net || !net.started || net.readySent) return;
    const t = net.table;
    if (t.over) return;
    const seat = t.seatOf(net.faction);
    const out = t.st.desks[seat].over;
    if (!out && !net.wantReady) return;
    if (net.generating && Date.now() - net.generating.since < 25000) {
      setTimeout(maybeReady, 1000);
      return;
    }
    net.readySent = send({ t: 'ready' });
    net.wantReady = false;
    api.render();
  }

  let clock = null;
  function tick() {
    clearTimeout(clock);
    const el = $('#table-clock');
    if (el && net) el.textContent = net.paused ? 'paused' : net.deadline === null ? '' : clockText(Math.max(0, net.deadline - performance.now()));
    if (net && net.deadline !== null) clock = setTimeout(tick, 500);
  }
  const clockText = (ms) => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} left`; };

  // -------------------------------------------------------------------------------------------
  // Shared: the table's bar, the end

  function tableBar(text, t, seat, stateOf, online = false) {
    const W = t.engine.world;
    const bar = $('#table-bar');
    bar.hidden = false;
    const WORD = { done: 'done', editing: 'laying out', waiting: 'waiting', computer: 'the computer', away: 'away', out: 'out of the game' };
    bar.replaceChildren(h('span', { class: 'tb-text' }, text, online ? h('span', { id: 'table-clock', class: 'tb-clock' }) : ''),
      h('span', { class: 'tb-papers' }, ...t.st.seats.map((s) => h('span', { class: `tb-paper ${stateOf(s)}${s === seat ? ' me' : ''}`, style: `--c:${looks(t.st.desks[s].paper).colour}`, title: `${W.papers[t.st.desks[s].paper].name}: ${WORD[stateOf(s)]}` },
        h('i'), W.papers[t.st.desks[s].paper].name.replace(/^The /, ''), h('small', {}, WORD[stateOf(s)])))));
    if (online) tick();
  }
  const pressLabel = (text) => { $('#btn-print').textContent = text; };

  function showEnd() {
    const t = hs ? hs.table : net && net.table;
    if (!t) return;
    const en = t.engine;
    const st = t.st;
    const W = en.world;
    const scoring = t.scoring;
    const rows = en.standings(st, scoring);
    const me = api.mode ? api.mode.seat : rows[0].seat;
    const focus = net ? me : rows[0].seat;
    const end = en.ending(st, focus);
    $('#app').hidden = true;
    $('#end').hidden = false;
    $('#end-paper').textContent = net ? W.papers[st.desks[me].paper].name : 'Ardesca';
    $('#end-day').textContent = `Day ${st.day} · ${api.dateOf(st.day)}`;
    $('#end-title').textContent = rows[0].seat === me && net ? `${W.papers[st.desks[me].paper].name} wins` : `${W.papers[st.desks[rows[0].seat].paper].name} comes first`;
    $('#end-text').replaceChildren(h('p', { class: 'end-lead' }, `${W.papers[st.desks[focus].paper].name}: ${end.title}.`), ...end.paragraphs.map((x) => h('p', {}, x)));
    $('#end-source').textContent = `${SCORING[scoring]} wins. ${net ? 'Your paper\'s ending, from the archive.' : 'The winner\'s ending, from the archive.'}`;
    const fig = $('#end-figures');
    fig.replaceChildren();
    const sum = en.summary(st, focus);
    const row = (k, v) => fig.append(h('tr', {}, h('th', {}, k), h('td', {}, v)));
    row('Governments', sum.governments.join(' → '));
    row('Editions', sum.day);
    import('./map.js').then(({ drawMap }) => drawMap($('#end-map'), en.view(st, focus), W, { trails: 40 }));
    const fmt = (x) => (scoring === 'readers' ? x.score.toLocaleString('en') : Math.round(x.score * 100));
    const tbl = h('table', { class: 'ranking' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Paper'), h('th', {}, 'Editor'), h('th', {}, 'Copies, all month'), h('th', {}, 'Believed'), h('th', {}, 'Toward the line'), h('th', {}, 'Score'))));
    const tb = h('tbody');
    for (const x of rows) {
      const d = st.desks[x.seat];
      tb.append(h('tr', { 'data-paper': d.paper, class: x.seat === me && net ? 'me' : '' },
        h('td', { class: 'rank' }, `${x.rank}`), h('td', {}, h('span', { class: 'paper-chip', style: `--c:${looks(d.paper).colour}` }, W.papers[d.paper].name), d.paper !== x.seat ? h('small', {}, ` (was ${W.papers[x.seat].name})`) : ''),
        h('td', {}, t.humans.has(x.seat) ? (net ? (x.seat === me ? 'You' : 'A person') : 'A person') : 'The computer', x.over && x.over !== 'end' ? h('small', {}, ` · ${x.over} on day ${x.days}`) : ''),
        h('td', {}, x.readers.toLocaleString('en')), h('td', {}, `${Math.round(x.cred * 100)}`), h('td', {}, `${Math.round(x.line * 100)}`), h('td', { class: 'score' }, fmt(x))));
    }
    tbl.append(tb);
    $('#end-ranking').hidden = false;
    $('#end-ranking').replaceChildren(h('h2', {}, 'The papers, ranked'), tbl,
      h('p', { class: 'hint' }, 'Copies: every morning\'s, added up. Believed: credibility through the month (less for a paper that closed early). Toward the line: 50 if the country ended as far from the owner\'s line as it began, more as it came nearer. The mix weighs the three alike.'));
    $('#btn-save').hidden = true;
    $('#btn-again').textContent = 'Back to the title';
  }

  function leave() {
    if (net) { drop(); setJoin(null); }
    hs = null;
    doc = null;
    $('#table-bar').hidden = true;
    $('#end-ranking').hidden = true;
    $('#btn-save').hidden = false;
    $('#btn-again').textContent = 'Another month';
    $('#btn-print').disabled = false;
    $('#btn-print').textContent = 'Print the edition';
  }

  // The buttons.
  $('#t-local').addEventListener('click', startLocal);
  $('#t-host').addEventListener('click', host);
  $('#t-join').addEventListener('click', () => join($('#t-code').value));
  $('#t-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') join($('#t-code').value); });

  return {
    open, resume, join, leave, showEnd,
    saved: () => !!saved(),
    finish() { try { localStorage.removeItem(SAVE); } catch { /* fine */ } api.leave(); },
    get net() { return net; },
    get hotseat() { return hs; },
  };
}

/** The commands that turn one page into another (place, unplace), in an order the engine takes. */
export function pageCommands(cur, want) {
  const cmds = [];
  for (const [slot, p] of Object.entries(want)) {
    const c = cur[slot];
    if (!c || c.story !== p.story || c.slant !== p.slant) cmds.push({ op: 'place', slot, story: p.story, slant: p.slant });
  }
  for (const slot of Object.keys(cur)) if (!want[slot]) cmds.push({ op: 'unplace', slot });
  return cmds;
}

/** A line for an answered choice. */
function chosen(desk, kind) {
  if (kind === 'leak') return Object.values(desk.scoops || {}).some((x) => x.leak) ? 'The leak is on your wire: yours alone, true or not.' : 'You leave the source to someone else.';
  if (kind === 'offer') return 'Your answer is given.';
  return 'Done.';
}

/** What a reporter's trip brought back, from the state: { story, shared }. */
function tripResult(st, region) {
  const trip = st.trips && st.trips.regions[region];
  return trip ? { story: trip.story, shared: trip.seats.length > 1 } : null;
}
