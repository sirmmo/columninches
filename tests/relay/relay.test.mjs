// Column Inches' relay: the engine's relay (vendor/opencolumns/relay) with this game folder,
// against the engine's mock of OpenRouter. Needs the relay's dependencies:
//   npm ci --prefix vendor/opencolumns/relay && npm run test:relay
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRelay, configFromEnv, DEFAULT_ORIGINS, originAllowed } from '../../vendor/opencolumns/relay/server.mjs';
import { startMock } from '../../vendor/opencolumns/relay/test/mock-upstream.mjs';
import { game, engine, GAME } from '../load.mjs';

test('the relay writes Column Inches\' wire and endings, checked by its own rules', async (t) => {
  const mock = await startMock(0, { dir: GAME });
  const relay = createRelay(configFromEnv({ OPENAI_BASE_URL: `http://127.0.0.1:${mock.port}`, OPENROUTER_API_KEY: 'test', OPENROUTER_KEY_FILE: '/nonexistent', MODEL: 'test/model' }), game);
  await new Promise((r) => relay.listen(0, '127.0.0.1', r));
  t.after(() => { relay.closeAllConnections(); relay.close(); mock.server.closeAllConnections(); mock.server.close(); });
  const base = `http://127.0.0.1:${relay.address().port}`;
  const en = await engine();
  const st = en.newGame({ seed: 'relay' });
  const post = (path, body) => fetch(`${base}${path}`, { method: 'POST', headers: { origin: 'https://ingmmo.com', 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const res = await post('/wire', en.compact(st));
  assert.equal(res.status, 200);
  const { stories } = await res.json();
  assert.ok(stories.length >= 8 && stories.length <= 12);
  for (const s of stories) assert.deepEqual(en.tools.checkStory(s), []);
  assert.match(mock.state.bodies[0].messages[0].content, /^You write the news wire for Column Inches/);
  assert.match(mock.state.bodies[0].messages[1].content, /for day 2 of 30, for The Lantern/);
  st.desks.lantern.over = { cause: 'broke', day: 9 };
  const end = await post('/ending', { ...en.summary(st), seed: 'relay', headlines: [] });
  assert.equal(end.status, 200);
  const health = await (await fetch(`${base}/healthz`)).json();
  assert.equal(health.game, 'Column Inches');
  // The game's origins, as deploy/stack.yml lists them.
  for (const o of ['https://ingmmo.com', 'https://x.builds.wavedashcdn.com', 'https://html.itch.zone', 'http://localhost:8000']) assert.ok(originAllowed(o, DEFAULT_ORIGINS.split(',')), o);
});
