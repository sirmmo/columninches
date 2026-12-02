// The achievements tracker (js/achievements.js) watches the player's own commands and never
// changes what the engine does; a replayed game earns nothing; every id it reports is in
// achievements.json, with its icon. The sink here is a fake: nothing is reported anywhere.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { engine as makeEngine } from './load.mjs';
import { trackAchievements } from '../js/achievements.js';
import { builtinStrategies, strategyLayout } from '../vendor/opencolumns/src/simulate.js';

const ROOT = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('achievements.json', ROOT), 'utf8'));
const ids = new Set(manifest.achievements.map((a) => a.id));
const statIds = new Set(manifest.stats.map((s) => s.id));
const SOURCE = readFileSync(new URL('js/achievements.js', ROOT), 'utf8');

function fakeSink() {
  const got = { stats: {}, unlocked: new Set(), calls: 0 };
  const api = {
    add(id, n) { got.calls++; assert.ok(statIds.has(id), `unknown stat ${id}`); got.stats[id] = (got.stats[id] || 0) + n; },
    set(id, v) { got.calls++; assert.ok(statIds.has(id), `unknown stat ${id}`); got.stats[id] = Math.max(got.stats[id] || 0, v); },
    unlock(id) { got.calls++; assert.ok(ids.has(id), `unknown achievement ${id}`); got.unlocked.add(id); },
  };
  return { got, sink: () => api };
}

/** A game played by a strategy, through the tracker when `ach` is given. */
function play(engine, seed, strategy, ach) {
  const strat = builtinStrategies(engine.world)[strategy];
  const rng = () => 0.5;
  const st = engine.newGame({ seed });
  while (st.phase !== 'over') {
    const layout = strategyLayout(engine, st, st.seats[0], strat, rng);
    if (ach) ach.printed(st, layout, () => engine.print(st, layout)); else engine.print(st, layout);
    if (st.phase === 'over') break;
    const choice = st.desks[st.seats[0]].pending ? engine.bestDecision(st, st.seats[0]) : null;
    const next = () => engine.nextDay(st, { choices: choice ? { [st.seats[0]]: choice } : {} });
    if (ach) ach.morning(st, choice, next); else next();
  }
  return st;
}

test('the manifest: 15 achievements, 5 stats, each with its icon', () => {
  assert.equal(manifest.game, 'columninches');
  assert.equal(manifest.achievements.length, 15);
  assert.equal(manifest.stats.length, 5);
  for (const a of manifest.achievements) {
    assert.match(a.id, /^[A-Z0-9_]+$/);
    assert.ok(a.icon && existsSync(new URL(a.icon, ROOT)), `${a.id}: icon ${a.icon}`);
    if (a.stat) assert.ok(statIds.has(a.stat), `${a.id}: stat ${a.stat}`);
  }
  // Every achievement is earned somewhere: by a stat's threshold, or unlocked by the tracker.
  for (const a of manifest.achievements) assert.ok(a.stat || SOURCE.includes(`'${a.id}'`), `${a.id} is never unlocked`);
  for (const [, id] of SOURCE.matchAll(/unlock\('([A-Z_]+)'\)/g)) assert.ok(ids.has(id), `${id} is not in the manifest`);
});

for (const strategy of ['straight', 'owner', 'toward-order', 'critic']) {
  test(`watching a game (${strategy}) changes nothing in it`, async () => {
    const plain = play(await makeEngine(), `ach-${strategy}`, strategy);
    const en = await makeEngine();
    const { got, sink } = fakeSink();
    const watched = play(en, `ach-${strategy}`, strategy, trackAchievements(en, sink));
    const { ach, ...rest } = watched;
    assert.deepEqual(rest, plain);
    assert.equal(got.stats.editions_printed, plain.day);
    assert.ok(got.stats.best_circulation > 0);
  });
}

test('a straight month earns the straight achievements', async () => {
  const en = await makeEngine();
  const { got, sink } = fakeSink();
  play(en, 'ach-straight', 'straight', trackAchievements(en, sink));
  for (const id of ['JUST_THE_FACTS', 'PAPER_OF_RECORD', 'THIRTY_MORNINGS', 'ELECTION_EVE']) assert.ok(got.unlocked.has(id), id);
  assert.equal(got.stats.elections_covered, 3);
  assert.equal(got.stats.slanted_stories || 0, 0);
});

test('an edition from a live wire earns Live on the Wire; one from the archive does not', async () => {
  const en = await makeEngine();
  const { got, sink } = fakeSink();
  const ach = trackAchievements(en, sink);
  const print = (st) => {
    const layout = strategyLayout(en, st, st.seats[0], builtinStrategies(en.world).straight, () => 0.5);
    ach.printed(st, layout, () => en.print(st, layout));
  };
  print(en.newGame({ seed: 'ach-archive' }));
  assert.ok(!got.unlocked.has('LIVE_WIRE'));
  const stories = en.newGame({ seed: 'ach-wire-source' }).desks.lantern.wire;
  const st = en.newGame({ seed: 'ach-live', live: stories });
  assert.equal(st.desks.lantern.wireSource, 'live');
  print(st);
  assert.ok(got.unlocked.has('LIVE_WIRE'));
});

test('a game replayed from its log, or played without the tracker, earns nothing', async () => {
  const en = await makeEngine();
  const { got, sink } = fakeSink();
  trackAchievements(en, sink);
  const st = play(en, 'ach-replay', 'owner');
  en.replay(st.seed, st.log);
  assert.equal(got.calls, 0);
});

test('a broken sink never breaks the game', async () => {
  const en = await makeEngine();
  const boom = () => { throw new Error('boom'); };
  const warn = console.warn;
  console.warn = () => {};
  try {
    const st = play(en, 'ach-boom', 'straight', trackAchievements(en, () => ({ add: boom, set: boom, unlock: boom })));
    assert.equal(st.phase, 'over');
  } finally { console.warn = warn; }
});
