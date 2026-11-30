// The game's side of the live wire: whatever comes back is checked again, and anything malformed,
// late or refused falls back to the archive. (The engine's own tests cover the player's OpenRouter
// key, the relay and the archive in order: vendor/opencolumns, tests/wire.test.mjs upstream.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { game, engine } from './load.mjs';
import { storyTools } from '../vendor/opencolumns/src/story.js';
import { relayUrl, createWire, within } from '../vendor/opencolumns/src/wire.js';

const { repairWire, repairEnding, checkStory } = storyTools(game.world);
const bank = { stories: game.content.stories };
const raw = () => JSON.parse(JSON.stringify(bank.stories.slice(20, 31))).map(({ id, when, ...s }) => s);

test('a good wire is kept, re-identified for its day', () => {
  const w = repairWire({ stories: raw() }, 7);
  assert.equal(w.length, 11);
  assert.ok(w.every((s, i) => s.id === `live-7-${i + 1}` && checkStory(s).length === 0));
});

test('a bad wire is repaired or refused', () => {
  const list = raw();
  list[0].slants = list[0].slants.slice(0, 1);
  list[1].facts = 'A summit in Paris.';
  list[2].topic = 'astrology';
  list[3].slants[0].headline = 'A headline with {secret} in it';
  const w = repairWire({ stories: list }, 3);
  assert.equal(w.length, 8);
  assert.equal(repairWire({ stories: raw().slice(0, 5) }, 3), null);
  assert.equal(repairWire('nonsense', 3), null);
  assert.equal(repairWire({ stories: 'x' }, 3), null);
  assert.deepEqual(repairEnding({ title: 'T', paragraphs: [] }), null);
  assert.ok(repairEnding({ title: 'The end', paragraphs: ['a'.repeat(40), 'b'.repeat(40)] }));
});

test('the relay URL: the default, ?relay=, and ?relay=off', () => {
  assert.equal(relayUrl('', 'https://columninches.fantasymaps.org'), 'https://columninches.fantasymaps.org');
  assert.equal(relayUrl('?relay=http://127.0.0.1:9000/'), 'http://127.0.0.1:9000');
  assert.equal(relayUrl('?relay=off'), null);
});

test('an unreachable relay gives the archive, quickly', async () => {
  const en = await engine();
  const t0 = Date.now();
  const wire = createWire({ engine: en, relay: 'http://127.0.0.1:9', timeout: 2000 });
  const r = await wire.fetchDay(en.compact(en.newGame({ seed: 'down' })));
  assert.deepEqual(r, { stories: null, source: 'archive' });
  assert.equal(await within(new Promise(() => {}), 50, 'late'), 'late');
  assert.ok(Date.now() - t0 < 3000);
  assert.deepEqual(await createWire({ engine: en }).liveFor(en.newGame({ seed: 'x' }), 2, 'lantern'), { stories: null, source: 'off' });
});
