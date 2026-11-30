// A stand-in for OpenRouter in the tests (and for trying the game with a "live" wire locally):
// an OpenAI-compatible POST /chat/completions that answers with stories taken from the bank.
//   node relay/test/mock-upstream.mjs [port]      (then run the relay with OPENAI_BASE_URL=http://127.0.0.1:<port>)
// Its behaviour is set with POST /__mode {"mode": ...}: ok, messy, garbage, few, no-schema, slow, fail.
import http from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const dir = new URL('../../data/stories/', import.meta.url);
export const BANK = readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));

function stories(n, day) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = structuredClone(BANK[(day * 37 + i * 11) % BANK.length]);
    delete s.id;
    delete s.when;
    s.facts = `${s.facts}`;
    out.push(s);
  }
  return out;
}

function messy(n, day) {
  const list = stories(n + 4, day);
  list[0].importance = 9;                                 // clamped to 5
  list[0].slants[0].spin = 1.7;                           // clamped
  list[0].slants[0].extra = 'x';                          // dropped
  list[1].groups = ['dockworkers', 'pirates'];            // pirates dropped
  list[1].slants[1].headline += '.';                      // full stop dropped
  list[2].slants = list[2].slants.slice(0, 2);            // too few slants: the story goes
  list[3].facts = 'Ministers met their counterparts in France to talk about fish.'; // a real country: the story goes
  list[4].slants.forEach((k) => { k.lean = { econ: 3, soc: -4 }; });              // clamped
  list[5].actors = ['party:nonsense', 'company:Grell Shipping'];                  // the unknown party goes
  return list;
}

export function startMock(port = 0) {
  const state = { mode: 'ok', calls: 0, bodies: [] };
  const server = http.createServer((req, res) => {
    let data = '';
    req.on('data', (c) => { data += c; });
    req.on('end', async () => {
      if (req.url === '/__mode') { Object.assign(state, JSON.parse(data || '{}')); res.end('{}'); return; }
      if (req.url === '/__state') { res.end(JSON.stringify({ calls: state.calls, mode: state.mode })); return; }
      if (!req.url.endsWith('/chat/completions')) { res.writeHead(404); res.end('{}'); return; }
      state.calls += 1;
      const body = JSON.parse(data);
      state.bodies.push(body);
      const reply = (status, obj) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
      if (state.mode === 'fail') return reply(500, { error: { message: 'upstream down' } });
      if (state.mode === 'no-schema' && body.response_format) return reply(400, { error: { message: 'response_format is not supported' } });
      if (state.mode === 'slow') await new Promise((r) => setTimeout(r, state.delay || 3000));
      const sys = body.messages[0].content;
      const user = body.messages[body.messages.length - 1].content;
      let content;
      if (/ending of a game/.test(sys)) {
        content = JSON.stringify({ title: 'The presses roll on', paragraphs: [
          'Ardesca came through the month a little wiser and a good deal more argumentative, which is how its people like it.',
          'The paper ends the month believed by most of its readers, a fact its owner finds both useful and inconvenient.',
          'The editor has some savings, a tolerable conscience, and a standing table at the cafe across from the print works.'] });
      } else {
        const m = /Write (\d+) wire stories for day (\d+)/.exec(user);
        const n = m ? Number(m[1]) : 10; const day = m ? Number(m[2]) : 1;
        const list = state.mode === 'messy' ? messy(n, day) : state.mode === 'few' ? stories(3, day) : stories(n, day);
        content = state.mode === 'garbage' ? 'Sorry, I cannot help with that.' : JSON.stringify({ stories: list });
        if (!body.response_format && state.mode !== 'garbage') content = `Here you are:\n\`\`\`json\n${content}\n\`\`\``;
      }
      reply(200, { id: 'mock', object: 'chat.completion', model: body.model, choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }] });
    });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, state, port: server.address().port })));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { port } = await startMock(Number(process.argv[2] || 0));
  console.log(`mock upstream on http://127.0.0.1:${port}`);
}
