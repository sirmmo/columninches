// The archive (game/): every story's shape, slants and conditions; a JSON-schema check of all of
// it against the schema the model is given; the events, report lines and endings. The engine
// checks all of this when it loads the game (tools: node vendor/opencolumns/tools/check.mjs game);
// these are Column Inches' own expectations on top.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { game, GAME } from './load.mjs';
import { storyTools } from '../vendor/opencolumns/src/story.js';

const { checkStory, WIRE_SCHEMA, badPlaceholders, realName } = storyTools(game.world);
const TOPIC_IDS = game.world.topicIds;
// The national archive (the daily wire), and the local stories a reporter brings back.
const isLocal = (s) => !!(s.when && s.when.regions);
const all = game.content.stories;
const bank = { stories: all.filter((s) => !isLocal(s)) };
const local = all.filter(isLocal);
const { events, lines, endings } = game.content;
const storyFiles = () => game.world.content.stories.map((f) => [f.replace(/^stories\/|\.json$/g, ''), `${GAME}${f}`]);

/** A small JSON Schema checker: type, enum, required, properties, additionalProperties, items. */
function validate(schema, v, path = '$') {
  const err = [];
  const t = schema.type;
  const typeOk = t === 'object' ? v && typeof v === 'object' && !Array.isArray(v)
    : t === 'array' ? Array.isArray(v)
      : t === 'integer' ? Number.isInteger(v)
        : t === 'number' ? typeof v === 'number' && Number.isFinite(v)
          : t === 'string' ? typeof v === 'string' : true;
  if (!typeOk) return [`${path}: not ${t}`];
  if (schema.enum && !schema.enum.includes(v)) err.push(`${path}: ${v} not in enum`);
  if (t === 'object') {
    for (const k of schema.required || []) if (!(k in v)) err.push(`${path}.${k}: missing`);
    for (const [k, x] of Object.entries(v)) {
      if (schema.properties && schema.properties[k]) err.push(...validate(schema.properties[k], x, `${path}.${k}`));
      else if (schema.additionalProperties === false) err.push(`${path}.${k}: not allowed`);
    }
  }
  if (t === 'array' && schema.items) v.forEach((x, i) => err.push(...validate(schema.items, x, `${path}[${i}]`)));
  return err;
}

test('the bank holds at least 200 stories, at least 15 in every topic, with unique ids', () => {
  assert.ok(bank.stories.length >= 200, `${bank.stories.length}`);
  for (const t of TOPIC_IDS) assert.ok(bank.stories.filter((s) => s.topic === t).length >= 15, t);
  assert.equal(new Set(all.map((s) => s.id)).size, all.length);
  for (const [topic, f] of storyFiles().filter(([t]) => t !== 'local')) {
    for (const s of JSON.parse(readFileSync(f, 'utf8'))) assert.equal(s.topic, topic, s.id);
  }
});

test('every story is valid: shape, 3-5 slants with headlines and ledes, spin, lean, conditions', () => {
  const problems = all.flatMap(checkStory);
  assert.deepEqual(problems, []);
});

test('every story passes the JSON schema the relay gives the model (less its id and conditions)', () => {
  const item = WIRE_SCHEMA.properties.stories.items;
  const problems = [];
  for (const s of all) {
    const { id, when, ...rest } = s;
    // The model always writes a point; the bank may say "gov" (sits with the government).
    const copy = JSON.parse(JSON.stringify(rest));
    for (const k of copy.slants) if (k.lean === 'gov') k.lean = { econ: 0, soc: 0 };
    problems.push(...validate(item, copy, id));
  }
  assert.deepEqual(problems, []);
  assert.deepEqual(validate(WIRE_SCHEMA, { stories: [] }), []);
});

test('stories are honest about their slants: a straight one, a mild one, a spun one', () => {
  for (const s of bank.stories) {
    assert.ok(s.slants.some((k) => k.spin <= 0.1), `${s.id}: straight`);
    assert.ok(s.slants.some((k) => k.spin >= 0.4), `${s.id}: something spun`);
  }
  const pro = bank.stories.flatMap((s) => s.slants).filter((k) => k.gov >= 0.5).length;
  const anti = bank.stories.flatMap((s) => s.slants).filter((k) => k.gov <= -0.5).length;
  assert.ok(pro > 100 && anti > 100, `${pro} for, ${anti} against the government`);
  const leans = bank.stories.flatMap((s) => s.slants).map((k) => k.lean).filter((l) => l !== 'gov');
  for (const [axis, sign] of [['econ', 1], ['econ', -1], ['soc', 1], ['soc', -1]]) {
    assert.ok(leans.filter((l) => sign * l[axis] >= 0.4).length > 60, `${axis} ${sign}`);
  }
});

test('local stories: at least four from every region, each set there, honest about its slants', () => {
  const W = game.world;
  for (const r of W.regions) {
    const mine = local.filter((s) => s.when.regions.includes(r.id));
    assert.ok(mine.length >= 4, `${r.id}: ${mine.length}`);
    for (const s of mine) {
      assert.deepEqual(Object.keys(s.when), ['regions'], `${s.id}: only its region, so it fits any day`);
      const names = [r.name.replace(/^the /, ''), ...r.places.map((p) => p.replace(/^the /, ''))];
      assert.ok(names.some((n) => s.facts.includes(n)), `${s.id}: the facts say where`);
      assert.ok(s.slants.some((k) => k.spin <= 0.1), `${s.id}: straight`);
      assert.ok(s.slants.some((k) => k.spin >= 0.3), `${s.id}: something slanted`);
    }
  }
  // Even-handed: as many slants for the government as against it, and every side of the map.
  const sl = local.flatMap((s) => s.slants);
  const pro = sl.filter((k) => k.gov >= 0.3).length;
  const anti = sl.filter((k) => k.gov <= -0.3).length;
  assert.ok(Math.abs(pro - anti) <= 8, `${pro} for, ${anti} against`);
  for (const [axis, sign] of [['econ', 1], ['econ', -1], ['soc', 1], ['soc', -1]]) {
    assert.ok(sl.filter((k) => k.lean !== 'gov' && sign * k.lean[axis] >= 0.3).length >= 10, `${axis} ${sign}`);
  }
});

test('conditions can be met, and every flag the events set has stories', () => {
  for (const s of bank.stories) {
    if (!s.when) continue;
    for (const k of ['govEcon', 'govSoc', 'ownerEcon', 'ownerSoc']) if (s.when[k]) assert.ok(s.when[k][0] <= 1 && s.when[k][1] >= -1, s.id);
    if (s.when.day) assert.ok(s.when.day[0] <= 30, s.id);
  }
  const used = new Set(bank.stories.flatMap((s) => (s.when && s.when.flags) || []));
  for (const f of ['election', 'postelection', 'strike', 'protest', 'storm', 'flood', 'drought', 'slump', 'boom', 'border', 'scandal', 'festival', 'cup', 'fever', 'censor', 'decree', 'junta', 'sold']) {
    assert.ok(used.has(f), `no story for ${f}`);
  }
  const evergreen = bank.stories.filter((s) => !s.when).length / bank.stories.length;
  assert.ok(evergreen > 0.6, `${evergreen}`);
});

test('events: every one the scripts raise has text; world events are well formed', () => {
  const raised = new Set();
  for (const b of [...game.script.events, ...game.script.decisions]) for (const x of b.effects) if (x.id) raised.add(x.id);
  for (const id of ['offer-accepted', 'offer-declined']) raised.add(id);   // shown by the game itself
  for (const id of raised) {
    const e = events.system[id] || events.world.find((w) => w.id === id);
    assert.ok(e && e.title && e.text, id);
    for (const t of [].concat(e.text, e.title)) assert.equal(realName(t), null, id);
  }
  const ids = new Set();
  assert.ok(events.world.length >= 25);
  for (const e of events.world) {
    assert.ok(!ids.has(e.id), e.id); ids.add(e.id);
    assert.ok(e.title && e.text, e.id);
    assert.deepEqual(badPlaceholders([].concat(e.text, e.title).join(' ')), [], e.id);
  }
  // Each world event in world.col: at most once a game, with a small chance a night.
  const world = game.script.events.filter((e) => e.phase === 'world' && e.file === 'world.col');
  assert.ok(world.length >= 25);
  for (const e of world) {
    assert.ok(e.once, e.name);
    const chance = e.conds.find((c) => c.t === 'chance');
    assert.ok(chance && chance.p > 0 && chance.p < 0.2, e.name);
  }
});

test('report lines and endings cover every case', () => {
  for (const [k, subs] of [['sales', ['up', 'flat', 'down']], ['cred', ['rose', 'steady', 'fell', 'low']], ['owner', ['pleased', 'content', 'cool', 'angry']], ['ministry', ['annoyed', 'quiet']], ['conscience', ['uneasy', 'clear']]]) {
    for (const s of subs) assert.ok(lines[k][s].length >= 2, `${k}.${s}`);
  }
  for (const k of ['nolead', 'dull', 'missed']) assert.ok(lines[k].length >= 2, k);
  for (const part of ['title', 'country', 'paper', 'you']) assert.ok(endings[part].length >= 3, part);
  for (const cause of ['end', 'fired', 'closed', 'broke']) {
    assert.ok(endings.title.some((x) => !x.when.cause || x.when.cause.includes(cause)), cause);
  }
  for (const part of ['country', 'paper', 'you']) assert.ok(endings[part].some((x) => !x.when), `${part} has a default`);
});
