// Column Inches' rules, on the OpenColumns engine: the same checks as before the split.
import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from './load.mjs';

const en = await engine();
const W = en.world;
const GROUP_IDS = W.groupIds;
const clone = (x) => JSON.parse(JSON.stringify(x));
const dist = (a, b) => Math.hypot(a.econ - b.econ, a.soc - b.soc);
const desk = (st) => st.desks.lantern;
const allGroups = (st, fn) => { for (const m of Object.keys(st.markets)) for (const id of GROUP_IDS) fn(st.markets[m][id], id); };

/** A page from today's wire: biggest stories first, each slant chosen by `pickSlant(story)`. */
function page(st, pickSlant = (s) => s.slants[0]) {
  const stories = [...desk(st).wire].sort((a, b) => b.importance - a.importance);
  const layout = {};
  W.slots.forEach((slot, i) => {
    const s = stories[i];
    if (!s) return;
    const ok = s.slants.filter((k) => !en.blocked(st, k));
    const k = pickSlant(s, ok) || ok[0];
    layout[slot.id] = { story: s.id, slant: k.id };
  });
  return layout;
}
const straight = (s, ok) => ok.reduce((a, b) => (b.spin < a.spin ? b : a));
const spun = (s, ok) => ok.reduce((a, b) => (b.spin > a.spin ? b : a));
const next = (st, choice) => en.nextDay(st, { choices: choice ? { lantern: choice } : {} });

test('a new game is set by its seed', () => {
  const a = en.newGame({ seed: 'alpha' });
  const b = en.newGame({ seed: 'alpha' });
  const c = en.newGame({ seed: 'beta' });
  assert.deepEqual(a, b);
  assert.notDeepEqual(desk(a).wire.map((s) => s.id), desk(c).wire.map((s) => s.id));
  assert.equal(a.day, 1);
  assert.equal(a.phase, 'layout');
  assert.ok(desk(a).wire.length >= W.rules.wire.count[0] && desk(a).wire.length <= W.rules.wire.count[1]);
  assert.ok(desk(a).wire.some((s) => s.importance >= 4), 'a lead-worthy story');
  assert.ok(['single', 'coalition'].includes(a.gov.kind));
  assert.equal(JSON.stringify(JSON.parse(JSON.stringify(a))), JSON.stringify(a), 'the state is plain JSON');
});

test('the wire only carries stories whose conditions hold, and no topic more than twice', () => {
  for (let i = 0; i < 30; i++) {
    const st = en.newGame({ seed: `wire-${i}` });
    for (const s of desk(st).wire) assert.ok(en.meets(st, s.when), s.id);
    const per = {};
    for (const s of desk(st).wire) per[s.topic] = (per[s.topic] || 0) + 1;
    assert.ok(Object.values(per).every((n) => n <= W.rules.wire.topicCap));
    assert.equal(new Set(desk(st).wire.map((s) => s.id)).size, desk(st).wire.length);
  }
  const st = en.newGame({ seed: 'flags' });
  assert.equal(en.meets(st, { flags: ['strike'] }), false);
  st.flags.strike = 2;
  assert.equal(en.meets(st, { flags: ['strike'] }), true);
  assert.equal(en.meets(st, { noFlags: ['strike'] }), false);
  assert.equal(en.meets(st, { govEcon: [st.gov.line.econ - 0.01, st.gov.line.econ + 0.01] }), true);
  assert.equal(en.meets(st, { govEcon: [2, 3] }), false);
});

test('an edition: big interesting pages sell, empty ones do not', () => {
  const st = en.newGame({ seed: 'sales' });
  const full = clone(st); const empty = clone(st);
  en.print(full, page(full, straight));
  en.print(empty, {});
  assert.ok(desk(full).circulation > desk(empty).circulation + 3000, `${desk(full).circulation} vs ${desk(empty).circulation}`);
  assert.ok(desk(empty).report.lines.some((l) => l.k === 'nolead'));
  assert.equal(full.phase, 'report');
  assert.equal(desk(full).report.printed.length, Math.min(W.slots.length, desk(st).wire.length));
});

test('credibility: spin costs it, straight reporting slowly earns it back', () => {
  const st = en.newGame({ seed: 'cred' });
  const honest = clone(st); const liar = clone(st);
  en.print(honest, page(honest, straight));
  en.print(liar, page(liar, spun));
  assert.ok(desk(honest).cred > desk(st).cred, 'straight raises it');
  assert.ok(desk(liar).cred < desk(st).cred - 0.05, `spin costs it: ${desk(liar).cred}`);
  const lowCred = clone(st); desk(lowCred).cred = 0.1;
  const hiCred = clone(st); desk(hiCred).cred = 0.95;
  const lay = page(st, (s, ok) => ok.reduce((a, b) => (Math.abs(en.leanOf(st, b).econ) > Math.abs(en.leanOf(st, a).econ) ? b : a)));
  const moved = (x) => {
    const before = clone(x.markets['*']);
    en.print(x, lay);
    return GROUP_IDS.reduce((a, id) => a + dist(before[id].pos, x.markets['*'][id].pos), 0);
  };
  assert.ok(moved(hiCred) > moved(lowCred) * 1.5);
});

test('opinion: readers move toward the slants they read', () => {
  const st = en.newGame({ seed: 'opinion' });
  const market = clone(st); const state = clone(st);
  const towards = (sign) => (s, ok) => ok.reduce((a, b) => (sign * en.leanOf(st, b).econ > sign * en.leanOf(st, a).econ ? b : a));
  for (let d = 0; d < 6; d++) {
    for (const [x, sign] of [[market, 1], [state, -1]]) {
      en.print(x, page(x, towards(sign)));
      if (x.phase === 'over') break;
      next(x);
    }
  }
  assert.ok(en.meanOpinion(market).econ > en.meanOpinion(state).econ + 0.08, `${en.meanOpinion(market).econ} vs ${en.meanOpinion(state).econ}`);
});

test('the owner: pleased by the line, angered by its opposite; warnings, then the sack', () => {
  const st = en.newGame({ seed: 'owner' });
  const near = (s, ok) => ok.reduce((a, b) => (dist(en.leanOf(st, b), desk(st).owner.line) < dist(en.leanOf(st, a), desk(st).owner.line) ? b : a));
  const far = (s, ok) => ok.reduce((a, b) => (dist(en.leanOf(st, b), desk(st).owner.line) > dist(en.leanOf(st, a), desk(st).owner.line) ? b : a));
  const a = clone(st); const b = clone(st);
  en.print(a, page(a, near));
  en.print(b, page(b, far));
  assert.ok(desk(a).owner.favor > desk(b).owner.favor + 5, `${desk(a).owner.favor} vs ${desk(b).owner.favor}`);
  assert.ok(en.preview(st, page(st, near)).owner > en.preview(st, page(st, far)).owner);
  // Keep defying the owner with no credibility to fall back on: warned, warned again, fired.
  const x = clone(st);
  desk(x).cred = 0.2;
  desk(x).owner.favor = 30;
  const seen = [];
  for (let d = 0; d < 12 && x.phase !== 'over'; d++) {
    en.print(x, page(x, (s, ok) => ok.reduce((p, q) => (dist(en.leanOf(x, q), desk(x).owner.line) > dist(en.leanOf(x, p), desk(x).owner.line) ? q : p))));
    desk(x).cred = 0.2;
    seen.push(...desk(x).report.events.map((e) => e.id));
    if (x.phase !== 'over') next(x, 'decline');
  }
  assert.ok(seen.includes('owner-warning'), seen.join());
  assert.ok(seen.includes('owner-final'), seen.join());
  assert.ok(seen.includes('fired'), seen.join());
  assert.equal(desk(x).over.cause, 'fired');
  // With good credibility a rival hires you instead, with a different owner.
  const y = clone(st);
  Object.assign(desk(y).owner, { favor: 5, warnings: 2, lastWarn: -5 });
  desk(y).cred = 0.8;
  en.print(y, page(y, far));
  assert.ok(desk(y).report.events.some((e) => e.id === 'fired-hired'));
  assert.notEqual(desk(y).paper, 'lantern');
  assert.equal(desk(y).owner.id, W.papers[desk(y).paper].owner);
  assert.equal(desk(y).over, null);
});

test('the government: criticism raises pressure step by step, up to a censor and the presses stopped', () => {
  const st = en.newGame({ seed: 'ministry' });
  st.gov.line = { econ: 0.5, soc: 0.6 };          // a government of order goes all the way
  st.nextElection = 99;
  assert.equal(en.stageCap(st), 5);
  const critical = (s, ok) => ok.reduce((a, b) => (b.gov < a.gov ? b : a));
  const seen = [];
  let censorSeen = false;
  for (let d = 0; d < 30 && st.phase !== 'over'; d++) {
    en.print(st, page(st, critical));
    seen.push(...desk(st).report.events.map((e) => e.id));
    if (desk(st).flags.censor) {
      censorSeen = true;
      for (const s of desk(st).wire) for (const k of s.slants) assert.equal(en.blocked(st, k), k.gov <= W.rules.government.censorBlocks);
    }
    if (st.phase !== 'over') next(st, 'decline');
    st.gov.line = { econ: 0.5, soc: 0.6 };
    desk(st).owner.favor = 80;                     // the owner backs us: only the ministry can stop us
    desk(st).cred = 0.7;
    delete st.flags.crisis;
    delete st.flags.junta;
  }
  const order = ['ministry-call', 'ministry-warning', 'ministry-fine', 'censor-arrives', 'presses-stopped'].map((id) => seen.indexOf(id));
  assert.ok(order.every((i, n) => i >= 0 && (n === 0 || i > order[n - 1])), `${seen.join()}`);
  assert.ok(censorSeen);
  assert.equal(desk(st).over.cause, 'closed');
  const lib = en.newGame({ seed: 'liberal' });
  lib.gov.line = { econ: -0.5, soc: -0.5 };
  assert.equal(en.stageCap(lib), 3);
  const c = en.newGame({ seed: 'censor' });
  desk(c).flags.censor = 99;
  const s = desk(c).wire.find((x) => x.slants.some((k) => k.gov <= W.rules.government.censorBlocks));
  if (s) assert.throws(() => en.placed(c, { lead: { story: s.id, slant: s.slants.find((k) => k.gov <= W.rules.government.censorBlocks).id } }), /censor/);
});

test('elections: decided by the groups\' opinions and their mood toward the government', () => {
  const st = en.newGame({ seed: 'vote' });
  allGroups(st, (g) => { g.pos = { ...W.parties.steadfast.pos }; });
  let res = en.elect(st, 0);
  assert.equal(res.kind, 'single');
  assert.deepEqual(res.parties, ['steadfast']);
  allGroups(st, (g) => { g.pos = { econ: -0.5, soc: 0.1 }; });
  res = en.elect(st, 0);
  assert.ok(res.parties.includes('hearth') || res.parties.includes('commonweal'));
  const t = en.newGame({ seed: 'mood' });
  const govShare = () => { const v = en.elect(t, 0).votes; return t.gov.parties.reduce((a, p) => a + v[p], 0); };
  const before = govShare();
  allGroups(t, (g) => { g.mood = -1; });
  assert.ok(govShare() < before - 0.05, `${govShare()} vs ${before}`);
  const e = en.newGame({ seed: 'election-day' });
  for (let d = 1; d < W.rules.calendar.electionEvery; d++) { en.print(e, page(e, straight)); next(e, 'decline'); }
  assert.ok(e.flags.election > 0, 'the campaign is on');
  allGroups(e, (g) => { g.pos = { ...W.parties.exchange.pos }; });
  en.print(e, page(e, straight));
  assert.ok(desk(e).report.election);
  assert.equal(e.gov.parties[0], 'exchange');
  assert.ok(dist(e.gov.line, W.parties.exchange.pos) < 0.3);
  assert.equal(e.nextElection, 2 * W.rules.calendar.electionEvery);
  assert.ok(e.flags.postelection > 0);
});

test('a coup, when order rises too far; then no elections', () => {
  let found = null;
  for (let i = 0; i < 40 && !found; i++) {
    const st = en.newGame({ seed: `coup-${i}` });
    for (let d = 0; d < 12 && st.phase !== 'over'; d++) {
      allGroups(st, (g) => { g.pos = { econ: 0.2, soc: 0.8 }; });
      st.gov.line = { econ: 0.3, soc: 0.6 };
      if (st.gov.kind === 'junta') break;
      en.print(st, page(st, straight));
      if (st.gov.kind === 'junta') { found = st; break; }
      next(st, 'decline');
    }
  }
  assert.ok(found, 'a coup happens');
  assert.ok(desk(found).report.events.some((e) => e.id === 'coup'));
  assert.equal(found.flags.junta, 99);
  assert.ok(found.gov.line.soc > 0.9);
  assert.match(en.fill(found, 'Prime Minister {pm} spoke.'), /^General Stane spoke/);
  next(found, 'decline');
  found.nextElection = found.day;
  en.print(found, page(found, straight));
  assert.equal(desk(found).report.election, null);
  assert.equal(found.gov.kind, 'junta');
});

test('events: effects, a sale changes the owner and the line', () => {
  let sold = null;
  for (let i = 0; i < 30 && !sold; i++) {
    const x = en.newGame({ seed: `sale-${i}` });
    for (let d = 0; d < 29 && x.phase !== 'over'; d++) {
      const owner = desk(x).owner.id;
      en.print(x, page(x, straight));
      if (desk(x).owner.id !== owner && desk(x).report.events.some((e) => e.id === 'sold')) { sold = { x, owner }; break; }
      next(x, 'decline');
    }
  }
  assert.ok(sold, 'the paper is sold in some game');
  assert.notEqual(desk(sold.x).owner.id, sold.owner);
  assert.ok(dist(desk(sold.x).owner.line, W.owners[desk(sold.x).owner.id].line) < 0.06, 'the new owner brings a new line');
  assert.ok(desk(sold.x).flags.sold > 0);
});

test('a rival offer is a choice: accepting switches the paper and the owner', () => {
  let st = null;
  for (let i = 0; i < 60 && !st; i++) {
    const x = en.newGame({ seed: `offer-${i}` });
    for (let d = 0; d < 25 && x.phase !== 'over'; d++) {
      en.print(x, page(x, straight));
      if (desk(x).pending) { st = x; break; }
      next(x, 'decline');
    }
  }
  assert.ok(st, 'an offer comes');
  const offer = desk(st).report.events.find((e) => e.choices);
  assert.ok(offer);
  assert.deepEqual(offer.choices.map((c) => c.id), ['accept', 'decline']);
  assert.match(offer.choices[0].label, /^Join The /);
  const to = desk(st).pending.paper;
  const savings = desk(st).you.savings;
  next(st, 'accept');
  assert.equal(desk(st).paper, to);
  assert.equal(desk(st).owner.id, W.papers[to].owner);
  assert.equal(desk(st).you.savings, savings + 40);
  assert.equal(st.log[st.log.length - 1].choice, 'accept');
});

test('endings: every way the game ends has one, chosen by what happened', () => {
  for (const cause of ['end', 'fired', 'closed', 'broke']) {
    const st = en.newGame({ seed: `ending-${cause}` });
    desk(st).over = { cause, day: 12 };
    const e = en.ending(st);
    assert.ok(e.title.length > 3, cause);
    assert.equal(e.paragraphs.length, 3, cause);
    for (const p of [e.title, ...e.paragraphs]) assert.ok(!/\{\w+\}/.test(p), p);
    assert.equal(e.summary.cause, cause);
  }
  const j = en.newGame({ seed: 'ending-junta' });
  j.gov = { ...j.gov, kind: 'junta', parties: [], line: { econ: 0, soc: 0.95 } };
  desk(j).over = { cause: 'end', day: 30 };
  assert.match(en.ending(j).paragraphs[0], /Directorate/);
  const trusted = en.newGame({ seed: 'ending-cred' });
  desk(trusted).over = { cause: 'end', day: 30 };
  desk(trusted).cred = 0.9;
  assert.equal(en.ending(trusted).title, 'The paper of record');
});

test('thirty editions end the game; a save replays exactly, live stories included', () => {
  const st = en.newGame({ seed: 'replay' });
  let d = 0;
  while (st.phase !== 'over' && d < 40) {
    en.print(st, page(st, d % 3 === 0 ? spun : straight));
    if (st.phase === 'over') break;
    const live = st.day === 4 ? clone(en.bank.stories.slice(0, 9)).map((s, i) => { delete s.when; return { ...s, id: `live-5-${i + 1}` }; }) : null;
    en.nextDay(st, { live, choices: desk(st).pending ? { lantern: 'accept' } : {} });
    if (st.day === 5) { assert.equal(desk(st).wireSource, 'live'); assert.equal(desk(st).wire[0].id, 'live-5-1'); }
    d++;
  }
  assert.equal(st.phase, 'over');
  assert.ok(st.day <= W.days);
  const saved = JSON.parse(JSON.stringify({ seed: st.seed, log: st.log }));
  assert.deepEqual(en.replay(saved.seed, saved.log), st);
  assert.ok(en.summary(st).governments.length >= 1);
});

test('compact: what the relay is told', () => {
  const st = en.newGame({ seed: 'compact' });
  const c = en.compact(st);
  assert.equal(c.day, 2);
  assert.equal(c.seed, 'compact');
  assert.deepEqual(Object.keys(c.groups).sort(), [...GROUP_IDS].sort());
  assert.ok(c.gov.name.length > 3);
  assert.ok(JSON.stringify(c).length < 4000);
});

test('placeholders fill from the state, with capitals at the start of a sentence', () => {
  const st = en.newGame({ seed: 'fill' });
  const pm = W.parties[st.gov.parties[0]].pm;
  assert.equal(en.fill(st, 'Prime Minister {pm} spoke.'), `Prime Minister ${pm} spoke.`);
  assert.match(en.fill(st, '{gov} fell.'), /^The /);
  assert.match(en.fill(st, 'Critics of {gov} cheered.'), /of the /);
  assert.equal(en.fill(st, '{paper} by {owner}'), 'The Lantern by Cornelius Pell');
});

test('the regional model: the same world, its regions as markets, opinion spreading between them', async () => {
  const reg = await engine({ model: 'regional' });
  assert.equal(reg.world.markets.length, 8);
  const st = reg.newGame({ seed: 'regional' });
  for (let d = 0; d < 3; d++) { reg.print(st, {}); reg.nextDay(st); }
  const m = st.desks.lantern.report.metrics;
  assert.equal(Object.keys(m.sales.byRegion).length, 8);
  const sold = W.papers.lantern.regions;
  for (const [r, n] of Object.entries(m.sales.byRegion)) assert.ok(sold.includes(r) ? n > 0 : n === 0, `the Lantern is sold where it is distributed: ${r} ${n}`);
  assert.deepEqual(reg.replay(st.seed, clone(st.log)), st);
});
