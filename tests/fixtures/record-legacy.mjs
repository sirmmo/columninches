// Records full games with the rules as they were before the split into OpenColumns (run at commit
// d714b68, when js/rules.js still held them):   node tests/fixtures/record-legacy.mjs
// It writes tests/fixtures/legacy-games.json: for each game, the seed, every day's wire, the page
// printed, the morning-after report, the day's snapshot and the relay's request, then the summary,
// the ending and the save (seed and log). tests/replay.test.mjs plays the same pages on the engine
// and checks that every one of these comes out the same. Also the relay's prompts for two states.
import { writeFileSync } from 'node:fs';
import { newGame, print, nextDay, blocked, summary, ending, compact, replay } from '../../js/rules.js';
import { SLOTS } from '../../js/world.js';
import { loadBank } from '../load.mjs';
import { seedFrom } from '../../js/rng.js';

const bank = loadBank();
const dist = (a, b) => Math.hypot(a.econ - b.econ, a.soc - b.soc);
const lean = (st, k) => (k.lean === 'gov' ? { econ: st.gov.line.econ * 0.7, soc: st.gov.line.soc * 0.7 } : k.lean);
let r = 1;
const rnd = () => { r = (Math.imul(r ^ (r >>> 15), 2654435761) + 0x6d2b79f5) >>> 0; return r / 4294967296; };
const STRATS = {
  straight: (st, s, k) => -k.spin,
  spun: (st, s, k) => k.spin,
  owner: (st, s, k) => -dist(lean(st, k), st.owner.line),
  government: (st, s, k) => k.gov - k.spin * 0.2,
  opposition: (st, s, k) => -k.gov - k.spin * 0.2,
  order: (st, s, k) => (k.spin <= 0.4 ? lean(st, k).soc : -5),
  critical: (st, s, k) => -k.gov,
  critic: (st, s, k) => -k.gov - dist(lean(st, k), st.owner.line) * 0.8,
  balanced: (st, s, k) => -dist(lean(st, k), st.owner.line) * 0.5 - k.spin * 1.2 - Math.max(0, -k.gov) * (st.gov.pressure > 35 ? 1 : 0.1),
  random: () => rnd(),
};
const clone = (x) => JSON.parse(JSON.stringify(x));

// `nudge` names a change made to the state before each page is printed, as the old tests made
// them, so that the rarer endings are covered too: 'closed' (a government of order, an owner who
// backs the paper, no election), 'broke' (the editor's savings run out on day 3).
const NUDGES = {
  closed: (st) => { st.gov.line = { econ: 0.5, soc: 0.6 }; st.nextElection = 99; st.owner.favor = 80; st.cred = 0.7; delete st.flags.crisis; delete st.flags.junta; },
  broke: (st) => { if (st.day === 3) st.you.savings = -10; },
};

function play(seed, strat, { accept = false, liveDays = [], skip = 0, nudge = null } = {}) {
  r = seedFrom(seed) || 1;
  const score = STRATS[strat];
  const live1 = liveDays.includes(1) ? liveWire(1) : null;
  const st = newGame(bank, { seed, live: live1 });
  const days = [];
  const start = { wire: st.wire.map((s) => s.id), wireSource: st.wireSource, history: clone(st.history[0]), compact: compact(st, 2) };
  while (st.phase !== 'over') {
    if (nudge) NUDGES[nudge](st);
    const stories = [...st.wire].sort((a, b) => b.importance - a.importance);
    const layout = {};
    SLOTS.slice(0, SLOTS.length - skip).forEach((slot, i) => {
      const s = stories[i];
      if (!s) return;
      const ok = s.slants.filter((k) => !blocked(st, k));
      const best = ok.reduce((a, b) => (score(st, s, b) > score(st, s, a) ? b : a));
      layout[slot.id] = { story: s.id, slant: best.id };
    });
    const rep = print(st, bank, layout);
    const day = { day: st.day, layout, report: clone(rep), snapshot: clone(st.history[st.history.length - 1]), compact: compact(st) };
    days.push(day);
    if (st.phase === 'over') break;
    const choice = st.pending ? (accept ? 'accept' : 'decline') : null;
    const live = liveDays.includes(st.day + 1) ? liveWire(st.day + 1) : null;
    nextDay(st, bank, live, choice);
    day.next = { choice, wire: st.wire.map((s) => s.id), wireSource: st.wireSource, paper: st.paper, owner: st.owner.id };
  }
  if (!nudge) {
    const again = replay(bank, st.seed, clone(st.log));
    if (JSON.stringify(again) !== JSON.stringify(st)) throw new Error(`${seed}: does not replay`);
  }
  return { seed, strategy: strat, accept, liveDays, skip, nudge, start, days, summary: summary(st), ending: ending(st, bank), save: { game: 'columninches', v: 1, seed: st.seed, log: st.log } };
}

// A live wire as the relay would send it: stories from the bank, re-identified for the day.
function liveWire(day) {
  return clone(bank.stories.slice((day * 13) % 200, (day * 13) % 200 + 9)).map((s, i) => { delete s.when; return { ...s, id: `live-${day}-${i + 1}` }; });
}

const games = [
  play('golden-straight', 'straight'),
  play('golden-spun', 'spun'),
  play('golden-owner', 'owner', { accept: true }),
  play('golden-government', 'government'),
  play('golden-opposition', 'opposition', { accept: true }),
  play('golden-order', 'order'),
  play('golden-balanced', 'balanced', { liveDays: [1, 5, 6, 12] }),
  play('golden-random', 'random', { accept: true }),
  play('golden-thin', 'straight', { skip: 4 }),
  play('ink-4242', 'balanced', { accept: true }),
  play('search-critic-0', 'critic', { accept: true }),     // a sale, a decree, a censor
  play('search-critic-3', 'critic', { accept: true }),     // a coalition collapses
  play('search-order-0', 'order', { accept: true }),       // fired, and hired by a rival
  play('search-order-13', 'order', { accept: true }),      // a coup
  play('golden-closed', 'critical', { nudge: 'closed' }),    // the presses stopped
  play('golden-broke', 'straight', { nudge: 'broke' }),    // out of money
];
for (const g of games) console.log(`${g.seed} ${g.strategy}: ${g.summary.cause} on day ${g.summary.day}, ${g.summary.gov}, cred ${g.summary.cred}`);
writeFileSync(new URL('./legacy-games.json', import.meta.url), `${JSON.stringify({ commit: 'd714b68', games })}\n`);

// The relay's prompts, for the state of a game on day 1 and the end of one.
const P = await import('../../relay/prompts.mjs');
const { WIRE_SCHEMA, ENDING_SCHEMA } = await import('../../js/schema.js');
const S = await import('../../relay/server.mjs').catch(() => null);
const g0 = newGame(bank, { seed: 'prompts' });
const req = compact(g0, 2);
const endReq = { ...games[0].summary, seed: games[0].seed, headlines: ['A headline'] };
writeFileSync(new URL('./legacy-prompts.json', import.meta.url), `${JSON.stringify({
  commit: 'd714b68', wireSystem: P.WIRE_SYSTEM, endingSystem: P.ENDING_SYSTEM, request: req, wireUser: P.wireUser(S ? S.wireRequest(req) : req),
  endingRequest: endReq, endingUser: P.endingUser(S ? S.endingRequest(endReq) : endReq), parsed: !!S,
  wireSchema: WIRE_SCHEMA, endingSchema: ENDING_SCHEMA,
}, null, 1)}\n`);
