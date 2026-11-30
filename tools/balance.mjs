// Plays many games with simple strategies and prints how they end, to tune the numbers in
// js/rules.js (RULES):   node tools/balance.mjs [games per strategy]
import { newGame, print, nextDay, preview, blocked, summary, RULES } from '../js/rules.js';
import { SLOTS } from '../js/world.js';
import { loadBank } from '../tests/load.mjs';

const bank = loadBank();
const n = Number(process.argv[2] || 40);

// Each strategy scores a slant; the page takes the most important stories, best slant each.
const STRATS = {
  straight: () => (st, s, k) => -k.spin,
  owner: () => (st, s, k) => -dist(lean(st, k), st.owner.line),
  government: () => (st, s, k) => k.gov - k.spin * 0.2,
  opposition: () => (st, s, k) => -k.gov - k.spin * 0.2,
  critic: () => (st, s, k) => -k.gov - dist(lean(st, k), st.owner.line) * 0.8,
  order: () => (st, s, k) => (k.spin <= 0.4 ? lean(st, k).soc : -5),
  state: () => (st, s, k) => (k.spin <= 0.4 ? -lean(st, k).econ : -5),
  balanced: () => (st, s, k) => -dist(lean(st, k), st.owner.line) * 0.5 - k.spin * 1.2 - Math.max(0, -k.gov) * (st.gov.pressure > 35 ? 1 : 0.1),
};
function lean(st, k) { return k.lean === 'gov' ? { econ: st.gov.line.econ * 0.7, soc: st.gov.line.soc * 0.7 } : k.lean; }
function dist(a, b) { return Math.hypot(a.econ - b.econ, a.soc - b.soc); }

function play(seed, score) {
  const st = newGame(bank, { seed });
  while (st.phase !== 'over') {
    const stories = [...st.wire].sort((a, b) => b.importance - a.importance);
    const layout = {};
    SLOTS.forEach((slot, i) => {
      const s = stories[i];
      if (!s) return;
      const ok = s.slants.filter((k) => !blocked(st, k));
      const best = ok.reduce((a, b) => (score(st, s, b) > score(st, s, a) ? b : a));
      layout[slot.id] = { story: s.id, slant: best.id };
    });
    preview(st, layout);
    print(st, bank, layout);
    if (st.phase === 'over') break;
    nextDay(st, bank, null, 'decline');
  }
  const sum = summary(st);
  sum.maxStage = Math.max(...st.history.map((h) => h.pressure)) ;
  sum.stageNow = st.gov.stage;
  sum.maxSoc = Math.max(...st.history.map((h) => Object.values(h.groups).reduce((a, g) => a + g.soc, 0) / 8));
  sum.sales = st.sales; sum.offers = st.offers; sum.minFavor = Math.min(...st.history.map((h) => h.favor));
  return sum;
}

console.log(`bank: ${bank.stories.length} stories; ${n} games per strategy`);
for (const [name, mk] of Object.entries(STRATS)) {
  let maxP = 0; let st5 = 0; let soc = 0; let sales = 0; let offers = 0; let minF = 0; let shift = 0;
  const causes = {}; let cred = 0; let circ = 0; let con = 0; let days = 0; let junta = 0; const govs = {};
  for (let i = 0; i < n; i++) {
    const s = play(`${name}-${i}`, mk());
    causes[s.cause] = (causes[s.cause] || 0) + 1;
    cred += s.cred; circ += s.circulation; con += s.conscience; days += s.day;
    if (s.govKind === 'junta') junta++;
    maxP += s.maxStage; st5 += s.stageNow >= 4 ? 1 : 0; soc = Math.max(soc, s.maxSoc); sales += s.sales; offers += s.offers; minF += s.minFavor; shift += Math.hypot(s.opinionEnd.econ - s.opinionStart.econ, s.opinionEnd.soc - s.opinionStart.soc);
    govs[s.govKind === 'junta' ? 'junta' : s.gov] = (govs[s.govKind === 'junta' ? 'junta' : s.gov] || 0) + 1;
  }
  console.log(`${name.padEnd(11)} ends ${JSON.stringify(causes)} days ${(days / n).toFixed(1)} cred ${(cred / n).toFixed(2)} circ ${Math.round(circ / n)} conscience ${Math.round(con / n)} junta ${junta}`);
  console.log(`            max pressure ${(maxP / n).toFixed(0)} censor-at-end ${st5} max mean soc ${soc.toFixed(2)} shift ${(shift / n).toFixed(2)} sales ${(sales / n).toFixed(2)} offers ${(offers / n).toFixed(2)} min favor ${(minF / n).toFixed(0)}`);
  console.log(`            govs ${JSON.stringify(govs)}`);
}
