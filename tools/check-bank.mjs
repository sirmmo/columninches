// Checks the bank of wire stories (data/stories/<topic>.json) and prints counts:
//   node tools/check-bank.mjs [topic...]
// Exits non-zero if any story is invalid. The tests run the same checks (tests/bank.test.mjs).
import { readFileSync, existsSync } from 'node:fs';
import { checkStory } from '../js/schema.js';
import { TOPIC_IDS } from '../js/world.js';

const root = new URL('../data/stories/', import.meta.url);
const topics = process.argv.slice(2).length ? process.argv.slice(2) : TOPIC_IDS;
const ids = new Map();
let errors = 0;
let total = 0;
for (const t of topics) {
  const f = new URL(`${t}.json`, root);
  if (!existsSync(f)) { console.log(`${t}: (no file)`); continue; }
  let list;
  try { list = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { console.log(`${t}: bad JSON: ${e.message}`); errors++; continue; }
  if (!Array.isArray(list)) { console.log(`${t}: not a list`); errors++; continue; }
  let cond = 0;
  let slants = 0;
  for (const s of list) {
    const errs = checkStory(s);
    if (s && s.topic !== t) errs.push(`${s.id}: topic ${s.topic} in ${t}.json`);
    if (s && ids.has(s.id)) errs.push(`${s.id}: id also in ${ids.get(s.id)}`);
    if (s) ids.set(s.id, t);
    for (const m of errs) console.log(`  ${m}`);
    errors += errs.length;
    if (s && s.when) cond++;
    slants += s && Array.isArray(s.slants) ? s.slants.length : 0;
  }
  total += list.length;
  console.log(`${t}: ${list.length} stories, ${slants} slants, ${cond} with conditions`);
}
console.log(`total: ${total} stories, ${errors} problems`);
process.exit(errors ? 1 : 0);
