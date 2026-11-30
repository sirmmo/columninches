// Column Inches on OpenColumns plays exactly as it did before the split. tests/fixtures holds
// sixteen full games recorded with the old rules (tests/fixtures/record-legacy.mjs, at commit
// d714b68): every day's wire, page, morning-after report, snapshot and relay request, the summary,
// the ending and the save. Here the engine plays the same pages from the same seeds, and every one
// of them must come out the same (JSON-equal: the recordings went through JSON, so -0 is 0).
// Also: the old saves replay, and the relay's prompts and schemas are the old ones, word for word.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { game, engine } from './load.mjs';
import { writer } from '../vendor/opencolumns/src/generate.js';

const fixture = (f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8'));
const { commit, games } = fixture('legacy-games.json');
const J = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const strip = ({ metrics, ...rest }) => rest;   // the edition's metrics record is new

// The changes the recorder made to the state before each page, made the same way here.
const NUDGES = {
  closed: (st) => { const d = st.desks.lantern; st.gov.line = { econ: 0.5, soc: 0.6 }; st.nextElection = 99; d.owner.favor = 80; d.cred = 0.7; delete st.flags.crisis; delete st.flags.junta; },
  broke: (st) => { if (st.day === 3) st.desks.lantern.you.savings = -10; },
};

test(`the recordings cover the game: ${games.length} games from commit ${commit}`, () => {
  const ends = new Set(games.map((g) => g.summary.cause));
  for (const c of ['end', 'fired', 'closed', 'broke']) assert.ok(ends.has(c), c);
  const events = new Set(games.flatMap((g) => g.days.flatMap((d) => d.report.events.map((e) => e.id))));
  for (const e of ['coup', 'sold', 'fired-hired', 'censor-arrives', 'presses-stopped', 'coalition-collapse', 'decree', 'election-change', 'rival-offer']) assert.ok(events.has(e), e);
});

for (const g of games) {
  test(`${g.seed} (${g.strategy}${g.nudge ? `, ${g.nudge}` : ''}): every day identical`, async () => {
    const en = await engine();
    const log = g.save.log;
    const st = en.newGame({ seed: g.seed, live: log[0].live });
    const d = st.desks.lantern;
    assert.deepEqual(d.wire.map((s) => s.id), g.start.wire, 'day 1 wire');
    assert.deepEqual(J(d.history[0]), g.start.history, 'day 1 snapshot');
    for (const day of g.days) {
      if (g.nudge) NUDGES[g.nudge](st);
      const rep = en.print(st, day.layout);
      assert.deepEqual(J(strip(rep)), day.report, `day ${day.day}: the report`);
      assert.deepEqual(J(d.history[d.history.length - 1]), day.snapshot, `day ${day.day}: the snapshot`);
      assert.deepEqual(J(en.compact(st)), day.compact, `day ${day.day}: what the relay is told`);
      if (!day.next) continue;
      const next = log.find((a) => a.t === 'next' && a.day === day.day + 1);
      en.nextDay(st, { live: next.live, choices: day.next.choice ? { lantern: day.next.choice } : {} });
      assert.deepEqual(d.wire.map((s) => s.id), day.next.wire, `day ${day.day + 1}: the wire`);
      assert.equal(d.paper, day.next.paper);
      assert.equal(d.owner.id, day.next.owner);
    }
    assert.deepEqual(J(en.summary(st)), g.summary, 'the summary');
    assert.deepEqual(J(en.ending(st)), g.ending, 'the ending');
    if (!g.nudge) {
      // A save downloaded from the old game loads and replays to the same game.
      assert.deepEqual(en.replay(g.save.seed, J(g.save.log)), st, 'the old save replays');
      assert.deepEqual(J(st.log), g.save.log, 'and the new log is the old save\'s');
    }
  });
}

test('the relay asks the model what it asked before: the prompts and schemas, word for word', () => {
  const p = fixture('legacy-prompts.json');
  const G = writer(game);
  assert.equal(G.prompts.wireSystem, p.wireSystem);
  assert.equal(G.prompts.endingSystem, p.endingSystem);
  assert.equal(G.prompts.wireUser(G.wireRequest(p.request)), p.wireUser);
  assert.equal(G.prompts.endingUser(G.endingRequest(p.endingRequest)), p.endingUser);
  assert.deepEqual(G.tools.WIRE_SCHEMA, p.wireSchema);
  assert.deepEqual(G.tools.ENDING_SCHEMA, p.endingSchema);
});
