import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newGame, print, nextDay, replay, preview, blocked, placed, leanOf, elect, meets, applyEffects, ending,
  summary, compact, stageCap, meanOpinion, RULES,
} from '../js/rules.js';
import { fill } from '../js/text.js';
import { SLOTS, GROUP_IDS, PARTIES, OWNERS, PAPERS } from '../js/world.js';
import { loadBank } from './load.mjs';

const bank = loadBank();
const clone = (x) => JSON.parse(JSON.stringify(x));
const dist = (a, b) => Math.hypot(a.econ - b.econ, a.soc - b.soc);

/** A page from today's wire: biggest stories first, each slant chosen by `pickSlant(story)`. */
function page(st, pickSlant = (s) => s.slants[0]) {
  const stories = [...st.wire].sort((a, b) => b.importance - a.importance);
  const layout = {};
  SLOTS.forEach((slot, i) => {
    const s = stories[i];
    if (!s) return;
    const ok = s.slants.filter((k) => !blocked(st, k));
    const k = pickSlant(s, ok) || ok[0];
    layout[slot.id] = { story: s.id, slant: k.id };
  });
  return layout;
}
const straight = (s, ok) => ok.reduce((a, b) => (b.spin < a.spin ? b : a));
const spun = (s, ok) => ok.reduce((a, b) => (b.spin > a.spin ? b : a));

test('a new game is set by its seed', () => {
  const a = newGame(bank, { seed: 'alpha' });
  const b = newGame(bank, { seed: 'alpha' });
  const c = newGame(bank, { seed: 'beta' });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.wire.map((s) => s.id), c.wire.map((s) => s.id));
  assert.equal(a.day, 1);
  assert.equal(a.phase, 'layout');
  assert.ok(a.wire.length >= RULES.wire[0] && a.wire.length <= RULES.wire[1]);
  assert.ok(a.wire.some((s) => s.importance >= 4), 'a lead-worthy story');
  assert.ok(['single', 'coalition'].includes(a.gov.kind));
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(a))), JSON.stringify(a), 'the state is plain JSON');
});

test('the wire only carries stories whose conditions hold, and no topic more than twice', () => {
  for (let i = 0; i < 30; i++) {
    const st = newGame(bank, { seed: `wire-${i}` });
    for (const s of st.wire) assert.ok(meets(st, s.when), s.id);
    const per = {};
    for (const s of st.wire) per[s.topic] = (per[s.topic] || 0) + 1;
    assert.ok(Object.values(per).every((n) => n <= RULES.topicCap));
    assert.equal(new Set(st.wire.map((s) => s.id)).size, st.wire.length);
  }
  const st = newGame(bank, { seed: 'flags' });
  assert.equal(meets(st, { flags: ['strike'] }), false);
  st.flags.strike = 2;
  assert.equal(meets(st, { flags: ['strike'] }), true);
  assert.equal(meets(st, { noFlags: ['strike'] }), false);
  assert.equal(meets(st, { govEcon: [st.gov.line.econ - 0.01, st.gov.line.econ + 0.01] }), true);
  assert.equal(meets(st, { govEcon: [2, 3] }), false);
});

test('an edition: big interesting pages sell, empty ones do not', () => {
  const st = newGame(bank, { seed: 'sales' });
  const full = clone(st); const empty = clone(st);
  print(full, bank, page(full, straight));
  print(empty, bank, {});
  assert.ok(full.circulation > empty.circulation + 3000, `${full.circulation} vs ${empty.circulation}`);
  assert.ok(empty.report.lines.some((l) => l.k === 'nolead'));
  assert.equal(full.phase, 'report');
  assert.equal(full.report.printed.length, Math.min(SLOTS.length, st.wire.length));
});

test('credibility: spin costs it, straight reporting slowly earns it back', () => {
  const st = newGame(bank, { seed: 'cred' });
  const honest = clone(st); const liar = clone(st);
  print(honest, bank, page(honest, straight));
  print(liar, bank, page(liar, spun));
  assert.ok(honest.cred > st.cred, 'straight raises it');
  assert.ok(liar.cred < st.cred - 0.05, `spin costs it: ${liar.cred}`);
  // Low credibility means less influence: the same slant moves readers less.
  const lowCred = clone(st); lowCred.cred = 0.1;
  const hiCred = clone(st); hiCred.cred = 0.95;
  const lay = page(st, (s, ok) => ok.reduce((a, b) => (Math.abs(leanOf(st, b).econ) > Math.abs(leanOf(st, a).econ) ? b : a)));
  const moved = (x) => { const before = clone(x.groups); print(x, bank, lay); return GROUP_IDS.reduce((a, id) => a + dist(before[id].pos, x.groups[id].pos), 0); };
  assert.ok(moved(hiCred) > moved(lowCred) * 1.5);
});

test('opinion: readers move toward the slants they read', () => {
  const st = newGame(bank, { seed: 'opinion' });
  const market = clone(st); const state = clone(st);
  const towards = (sign) => (s, ok) => ok.reduce((a, b) => (sign * leanOf(st, b).econ > sign * leanOf(st, a).econ ? b : a));
  for (let d = 0; d < 6; d++) {
    for (const [x, sign] of [[market, 1], [state, -1]]) {
      print(x, bank, page(x, towards(sign)));
      if (x.over) break;
      nextDay(x, bank);
    }
  }
  assert.ok(meanOpinion(market).econ > meanOpinion(state).econ + 0.08, `${meanOpinion(market).econ} vs ${meanOpinion(state).econ}`);
});

test('the owner: pleased by the line, angered by its opposite; warnings, then the sack', () => {
  const st = newGame(bank, { seed: 'owner' });
  const near = (s, ok) => ok.reduce((a, b) => (dist(leanOf(st, b), st.owner.line) < dist(leanOf(st, a), st.owner.line) ? b : a));
  const far = (s, ok) => ok.reduce((a, b) => (dist(leanOf(st, b), st.owner.line) > dist(leanOf(st, a), st.owner.line) ? b : a));
  const a = clone(st); const b = clone(st);
  print(a, bank, page(a, near));
  print(b, bank, page(b, far));
  assert.ok(a.owner.favor > b.owner.favor + 5, `${a.owner.favor} vs ${b.owner.favor}`);
  assert.ok(preview(st, page(st, near)).owner > preview(st, page(st, far)).owner);
  // Keep defying the owner with no credibility to fall back on: warned, warned again, fired.
  const x = clone(st);
  x.cred = 0.2;
  x.owner.favor = 30;
  const seen = [];
  for (let d = 0; d < 12 && !x.over; d++) {
    print(x, bank, page(x, (s, ok) => ok.reduce((p, q) => (dist(leanOf(x, q), x.owner.line) > dist(leanOf(x, p), x.owner.line) ? q : p))));
    x.cred = 0.2;
    seen.push(...x.report.events.map((e) => e.id));
    if (!x.over) nextDay(x, bank, null, 'decline');
  }
  assert.ok(seen.includes('owner-warning'), seen.join());
  assert.ok(seen.includes('owner-final'), seen.join());
  assert.ok(seen.includes('fired'), seen.join());
  assert.equal(x.over.cause, 'fired');
  // With good credibility a rival hires you instead, with a different owner.
  const y = clone(st);
  y.owner.favor = 5; y.owner.warnings = 2; y.owner.lastWarn = -5; y.cred = 0.8;
  print(y, bank, page(y, far));
  assert.ok(y.report.events.some((e) => e.id === 'fired-hired'));
  assert.notEqual(y.paper, 'lantern');
  assert.equal(y.owner.id, PAPERS[y.paper].owner);
  assert.equal(y.over, null);
});

test('the government: criticism raises pressure step by step, up to a censor and the presses stopped', () => {
  const st = newGame(bank, { seed: 'ministry' });
  st.gov.line = { econ: 0.5, soc: 0.6 };          // a government of order goes all the way
  st.nextElection = 99;
  assert.equal(stageCap(st), 5);
  const critical = (s, ok) => ok.reduce((a, b) => (b.gov < a.gov ? b : a));
  const seen = [];
  let censorSeen = false;
  for (let d = 0; d < 30 && !st.over; d++) {
    print(st, bank, page(st, critical));
    seen.push(...st.report.events.map((e) => e.id));
    if (st.flags.censor) {
      censorSeen = true;
      // The censor strikes out the harshest slants.
      for (const s of st.wire) for (const k of s.slants) assert.equal(blocked(st, k), k.gov <= RULES.censorBlocks);
    }
    if (!st.over) nextDay(st, bank, null, 'decline');
    st.gov.line = { econ: 0.5, soc: 0.6 };
    st.owner.favor = 80;                           // the owner backs us: only the ministry can stop us
    st.cred = 0.7;
    delete st.flags.crisis;
    st.flags.junta = undefined; delete st.flags.junta;
  }
  const order = ['ministry-call', 'ministry-warning', 'ministry-fine', 'censor-arrives', 'presses-stopped'].map((id) => seen.indexOf(id));
  assert.ok(order.every((i, n) => i >= 0 && (n === 0 || i > order[n - 1])), `${seen.join()}`);
  assert.ok(censorSeen);
  assert.equal(st.over.cause, 'closed');
  // A government of liberty stops at a fine.
  const lib = newGame(bank, { seed: 'liberal' });
  lib.gov.line = { econ: -0.5, soc: -0.5 };
  assert.equal(stageCap(lib), 3);
  // A censor refuses blocked slants in a layout.
  const c = newGame(bank, { seed: 'censor' });
  c.flags.censor = 99;
  const s = c.wire.find((x) => x.slants.some((k) => k.gov <= RULES.censorBlocks));
  if (s) assert.throws(() => placed(c, { lead: { story: s.id, slant: s.slants.find((k) => k.gov <= RULES.censorBlocks).id } }), /censor/);
});

test('elections: decided by the groups\' opinions and their mood toward the government', () => {
  const st = newGame(bank, { seed: 'vote' });
  for (const id of GROUP_IDS) st.groups[id].pos = { ...PARTIES.steadfast.pos };
  let res = elect(st, 0);
  assert.equal(res.kind, 'single');
  assert.deepEqual(res.parties, ['steadfast']);
  for (const id of GROUP_IDS) st.groups[id].pos = { econ: -0.5, soc: 0.1 };
  res = elect(st, 0);
  assert.ok(res.parties.includes('hearth') || res.parties.includes('commonweal'));
  // Mood: angry readers desert the government.
  const t = newGame(bank, { seed: 'mood' });
  const govShare = () => { const v = elect(t, 0).votes; return t.gov.parties.reduce((a, p) => a + v[p], 0); };
  const before = govShare();
  for (const id of GROUP_IDS) t.groups[id].mood = -1;
  assert.ok(govShare() < before - 0.05, `${govShare()} vs ${before}`);
  // On election day the government changes with the vote, and the line with it.
  const e = newGame(bank, { seed: 'election-day' });
  for (let d = 1; d < RULES.electionEvery; d++) { print(e, bank, page(e, straight)); nextDay(e, bank, null, 'decline'); }
  assert.ok(e.flags.election > 0, 'the campaign is on');
  for (const id of GROUP_IDS) e.groups[id].pos = { ...PARTIES.exchange.pos };
  print(e, bank, page(e, straight));
  assert.ok(e.report.election);
  assert.equal(e.gov.parties[0], 'exchange');
  assert.ok(dist(e.gov.line, PARTIES.exchange.pos) < 0.3);
  assert.equal(e.nextElection, 2 * RULES.electionEvery);
  assert.ok(e.flags.postelection > 0);
});

test('a coup, when order rises too far; then no elections', () => {
  let found = null;
  for (let i = 0; i < 40 && !found; i++) {
    const st = newGame(bank, { seed: `coup-${i}` });
    for (let d = 0; d < 12 && !st.over; d++) {
      for (const id of GROUP_IDS) st.groups[id].pos = { econ: 0.2, soc: 0.8 };
      st.gov.line = { econ: 0.3, soc: 0.6 };
      if (st.gov.kind === 'junta') break;
      print(st, bank, page(st, straight));
      if (st.gov.kind === 'junta') { found = st; break; }
      nextDay(st, bank, null, 'decline');
    }
  }
  assert.ok(found, 'a coup happens');
  assert.ok(found.report.events.some((e) => e.id === 'coup'));
  assert.equal(found.flags.junta, 99);
  assert.ok(found.gov.line.soc > 0.9);
  assert.match(fill(found, 'Prime Minister {pm} spoke.'), /^General Stane spoke/);
  nextDay(found, bank, null, 'decline');
  found.nextElection = found.day;
  print(found, bank, page(found, straight));
  assert.equal(found.report.election, null);
  assert.equal(found.gov.kind, 'junta');
});

test('events: effects, a sale changes the owner and the line', () => {
  const st = newGame(bank, { seed: 'fx' });
  applyEffects(st, { flags: { strike: 3 }, savings: -10, cred: 0.05, push: { econ: -0.1 }, groups: ['dockworkers'] });
  assert.equal(st.flags.strike, 3);
  assert.equal(st.you.savings, RULES.startSavings - 10);
  let sold = null;
  for (let i = 0; i < 30 && !sold; i++) {
    const x = newGame(bank, { seed: `sale-${i}` });
    for (let d = 0; d < 29 && !x.over; d++) {
      const owner = x.owner.id;
      print(x, bank, page(x, straight));
      if (x.owner.id !== owner && x.report.events.some((e) => e.id === 'sold')) { sold = { x, owner }; break; }
      nextDay(x, bank, null, 'decline');
    }
  }
  assert.ok(sold, 'the paper is sold in some game');
  assert.notEqual(sold.x.owner.id, sold.owner);
  assert.ok(dist(sold.x.owner.line, OWNERS[sold.x.owner.id].line) < 0.06, 'the new owner brings a new line');
  assert.ok(sold.x.flags.sold > 0);
});

test('a rival offer is a choice: accepting switches the paper and the owner', () => {
  let st = null;
  for (let i = 0; i < 60 && !st; i++) {
    const x = newGame(bank, { seed: `offer-${i}` });
    for (let d = 0; d < 25 && !x.over; d++) {
      print(x, bank, page(x, straight));
      if (x.pending) { st = x; break; }
      nextDay(x, bank, null, 'decline');
    }
  }
  assert.ok(st, 'an offer comes');
  const offer = st.report.events.find((e) => e.choices);
  assert.ok(offer);
  const to = st.pending.paper;
  const savings = st.you.savings;
  nextDay(st, bank, null, 'accept');
  assert.equal(st.paper, to);
  assert.equal(st.owner.id, PAPERS[to].owner);
  assert.equal(st.you.savings, savings + 40);
  assert.equal(st.log[st.log.length - 1].choice, 'accept');
});

test('endings: every way the game ends has one, chosen by what happened', () => {
  for (const cause of ['end', 'fired', 'closed', 'broke']) {
    const st = newGame(bank, { seed: `ending-${cause}` });
    st.over = { cause, day: 12 };
    const e = ending(st, bank);
    assert.ok(e.title.length > 3, cause);
    assert.equal(e.paragraphs.length, 3, cause);
    for (const p of [e.title, ...e.paragraphs]) assert.ok(!/\{\w+\}/.test(p), p);
    assert.equal(e.summary.cause, cause);
  }
  const j = newGame(bank, { seed: 'ending-junta' });
  j.gov = { ...j.gov, kind: 'junta', parties: [], line: { econ: 0, soc: 0.95 } };
  j.over = { cause: 'end', day: 30 };
  assert.match(ending(j, bank).paragraphs[0], /Directorate/);
  const trusted = newGame(bank, { seed: 'ending-cred' });
  trusted.over = { cause: 'end', day: 30 };
  trusted.cred = 0.9;
  assert.equal(ending(trusted, bank).title, 'The paper of record');
});

test('thirty editions end the game; a save replays exactly, live stories included', () => {
  const st = newGame(bank, { seed: 'replay' });
  let d = 0;
  while (!st.over && d < 40) {
    const lay = page(st, d % 3 === 0 ? spun : straight);
    print(st, bank, lay);
    if (st.over) break;
    // Day 5 comes over the live wire: stories the bank does not have.
    const live = st.day === 4 ? clone(bank.stories.slice(0, 9)).map((s, i) => ({ ...s, id: `live-5-${i + 1}`, when: undefined })) : null;
    if (live) for (const s of live) delete s.when;
    nextDay(st, bank, live, st.pending ? 'accept' : null);
    if (st.day === 5) { assert.equal(st.wireSource, 'live'); assert.equal(st.wire[0].id, 'live-5-1'); }
    d++;
  }
  assert.ok(st.over, 'the game ends');
  assert.ok(st.day <= RULES.days);
  const saved = JSON.parse(JSON.stringify({ seed: st.seed, log: st.log }));
  const again = replay(bank, saved.seed, saved.log);
  assert.deepEqual(again, st);
  const sum = summary(st);
  assert.ok(sum.governments.length >= 1);
});

test('compact: what the relay is told', () => {
  const st = newGame(bank, { seed: 'compact' });
  const c = compact(st);
  assert.equal(c.day, 2);
  assert.equal(c.seed, 'compact');
  assert.deepEqual(Object.keys(c.groups).sort(), [...GROUP_IDS].sort());
  assert.ok(c.gov.name.length > 3);
  assert.ok(JSON.stringify(c).length < 4000);
});

test('placeholders fill from the state, with capitals at the start of a sentence', () => {
  const st = newGame(bank, { seed: 'fill' });
  const pm = PARTIES[st.gov.parties[0]].pm;
  assert.equal(fill(st, 'Prime Minister {pm} spoke.'), `Prime Minister ${pm} spoke.`);
  assert.match(fill(st, '{gov} fell.'), /^The /);
  assert.match(fill(st, 'Critics of {gov} cheered.'), /of the /);
  assert.equal(fill(st, '{paper} by {owner}'), 'The Lantern by Cornelius Pell');
});
