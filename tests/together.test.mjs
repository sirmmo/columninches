// Playing together in Ardesca: the regional model with four playable papers, each in its own
// regions; reporters and their local stories; leaks; computer seats; a whole game at the table,
// replayed exactly; the newsroom's page diff. (The engine's tests cover the room and the store.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { engine } from './load.mjs';
import { createTable } from '../vendor/opencolumns/src/table.js';
import { pageCommands } from '../js/together.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const multi = await engine({ model: 'regional', days: '10' });
const W = multi.world;

test('four papers to play, each printed at home and sold in its own regions; one left for offers', () => {
  assert.deepEqual(W.start.playable, ['lantern', 'clarion', 'courier', 'ledger']);
  assert.equal(W.start.most, 4);
  assert.ok(W.paperIds.some((p) => !W.start.playable.includes(p)), 'a spare paper for hires and offers');
  const homes = new Set(W.start.playable.map((p) => W.papers[p].home));
  assert.equal(homes.size, 4, 'four home towns');
  for (const p of W.start.playable) {
    const r = W.papers[p].regions;
    assert.ok(r.includes(W.papers[p].home) && r.includes('port-selden') && r.length >= 4 && r.length <= 5, p);
  }
  const owners = new Set(W.start.playable.map((p) => W.papers[p].owner));
  assert.equal(owners.size, 4, 'four owners');
  assert.equal(W.rules.market.mode, 'regional');
  assert.equal(W.rules.wire.local, 'home');
  assert.ok(W.regions.every((r) => r.outline && r.outline.length >= 3), 'every region has its outline on the map');
  assert.ok(Array.isArray(W.country.coast));
});

test('the solo game keeps local stories off the daily wire: they come with a reporter', async () => {
  const solo = await engine();
  assert.equal(solo.world.rules.wire.local, 'reporter');
  const st = solo.newGame({ seed: 'local-off' });
  assert.ok(st.desks.lantern.wire.every((s) => !(s.when && s.when.regions)));
  const r = solo.send(st, 'lantern', 'the-marrows');
  assert.deepEqual(r.story.when.regions, ['the-marrows']);
  assert.equal(st.desks.lantern.scoops[r.story.id].region, 'the-marrows');
});

test('a source\'s leak in Ardesca: paid for, on the wire; false and printed, found out', async () => {
  const sure = await engine({ leak_chance: '1', leak_false: '1' });
  const st = sure.newGame({ seed: 'leaky' });
  const r = sure.send(st, 'lantern', 'kessick');
  assert.ok(r.leak, 'a source');
  assert.deepEqual(r.leak.choices.map((c) => c.id), ['pay-source', 'owe-source', 'refuse-source']);
  sure.decide(st, 'lantern', 'pay-source');
  assert.equal(st.desks.lantern.you.savings, 120 - 15);
  const leak = st.desks.lantern.wire.find((s) => st.desks.lantern.scoops[s.id] && st.desks.lantern.scoops[s.id].leak);
  const cred = st.desks.lantern.cred;
  sure.print(st, { lead: { story: leak.id, slant: leak.slants[0].id } });
  assert.ok(st.desks.lantern.report.events.some((e) => e.id === 'leak-exposed'));
  assert.ok(st.desks.lantern.cred < cred);
});

test('a game at the table: people and the computer, to the end, the same from its log', () => {
  const t = createTable(multi, { seed: 'table-1', papers: ['lantern', 'clarion', 'courier', 'ledger'], humans: ['lantern', 'courier'] });
  const regions = W.regionIds;
  let shared = 0;
  while (!t.over) {
    for (const seat of ['lantern', 'courier']) {
      const f = t.factionOf(seat);
      if (t.st.desks[seat].over) continue;
      const d = t.st.day;
      t.command({ op: 'send', faction: f, region: seat === 'lantern' ? regions[d % 8] : regions[(d + 4) % 8] });
      if (t.st.desks[seat].pending) t.command({ op: 'choose', faction: f, decision: t.st.desks[seat].pending.kind === 'leak' ? 'refuse-source' : 'decline' });
      const v = multi.view(t.st, seat);
      const stories = [...v.wire].sort((a, b) => b.importance - a.importance);
      W.slots.forEach((slot, i) => { if (stories[i]) t.command({ op: 'place', faction: f, slot: slot.id, story: stories[i].id, slant: stories[i].slants[0].id }); });
    }
    shared += Object.values(t.st.trips.regions).filter((x) => x.seats.length > 1).length;
    t.step();
  }
  assert.equal(t.st.phase, 'over');
  assert.equal(t.st.desks.clarion.history.length - 1, 10, 'the computer printed every day');
  assert.ok(t.st.log.filter((a) => a.t === 'send').length >= 30);
  const rows = multi.standings(t.st, 'mix');
  assert.equal(rows.length, 4);
  assert.deepEqual(multi.replay(t.st.seed, clone(t.st.log)), t.st);
  assert.ok(shared >= 0);
});

test('the newsroom\'s page changes as commands: moves, swaps, slants and removals', () => {
  const page = (cmds, start) => {
    const p = clone(start);
    for (const c of cmds) {
      if (c.op === 'unplace') delete p[c.slot];
      else { for (const [k, v] of Object.entries(p)) if (v.story === c.story) delete p[k]; p[c.slot] = { story: c.story, slant: c.slant }; }
    }
    return p;
  };
  const a = { lead: { story: 'x', slant: 's' }, col1: { story: 'y', slant: 's' } };
  for (const want of [
    { lead: { story: 'y', slant: 's' }, col1: { story: 'x', slant: 's' } },
    { b1: { story: 'x', slant: 's' } },
    { lead: { story: 'x', slant: 't' }, col1: { story: 'y', slant: 's' } },
    {},
    { lead: { story: 'z', slant: 's' }, col1: { story: 'y', slant: 's' }, b4: { story: 'x', slant: 's' } },
  ]) assert.deepEqual(page(pageCommands(a, want), a), want);
});
