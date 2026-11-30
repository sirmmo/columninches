// The shape of a wire story, checked strictly (the bank's tests) or repaired (stories from the
// relay, which the relay repairs and the game checks again). Pure; shared with the relay.
//
// A story:
//   { id, topic, importance 1-5, facts, actors: ["government" | "party:<id>" | "group:<id>" |
//     "company:<name>" | "person:<name>" | "institution:<name>" | "foreign:<name>"],
//     groups: [<group id>...], slants: [3-5 slants], when?: conditions }
// A slant:
//   { id, label, headline (4-10 words), lede (1-2 sentences), spin 0-1,
//     lean: {econ, soc} each -1..1, or "gov" (sits with the government), gov -1..1 (against/for it) }
// Conditions (all optional, all must hold):
//   { govEcon: [lo, hi], govSoc: [lo, hi], ownerEcon: [lo, hi], ownerSoc: [lo, hi],
//     day: [lo, hi], flags: [flag...] (all on), noFlags: [flag...] (all off) }

import { TOPIC_IDS, GROUP_IDS, PARTY_IDS, FLAG_IDS, PLACEHOLDERS } from './world.js';

export const LIMITS = {
  slants: [3, 5],
  headlineWords: [4, 10],
  headlineChars: 90,
  ledeChars: [20, 280],
  factsChars: [20, 500],
  labelChars: [3, 32],
  actors: [1, 6],
  groups: [1, 5],
  wire: [8, 12],
};

const ID = /^[a-z0-9][a-z0-9-]{1,47}$/;
const SLANT_ID = /^[a-z0-9][a-z0-9-]{0,23}$/;
const ACTOR = /^(government|party:([a-z]+)|group:([a-z]+)|(company|person|institution|foreign):[^:]{2,60})$/;
const COND_RANGES = ['govEcon', 'govSoc', 'ownerEcon', 'ownerSoc', 'day'];

// Real places and bodies a fictional story must not name (whole words, any case).
const REAL = ['Afghanistan', 'Albania', 'Algeria', 'America', 'American', 'Argentina', 'Australia', 'Austria',
  'Belgium', 'Brazil', 'Britain', 'British', 'Bulgaria', 'Canada', 'Chile', 'China', 'Chinese', 'Colombia',
  'Croatia', 'Cuba', 'Denmark', 'Egypt', 'England', 'English', 'Ethiopia', 'Europe', 'European', 'Finland',
  'France', 'French', 'Germany', 'German', 'Greece', 'Hungary', 'India', 'Indonesia', 'Iran', 'Iraq',
  'Ireland', 'Israel', 'Italy', 'Italian', 'Japan', 'Kenya', 'Korea', 'Mexico', 'Moscow', 'Netherlands',
  'Nigeria', 'Norway', 'Pakistan', 'Palestine', 'Poland', 'Portugal', 'Romania', 'Russia', 'Russian',
  'Saudi', 'Scotland', 'Serbia', 'Spain', 'Spanish', 'Sweden', 'Switzerland', 'Syria', 'Taiwan', 'Turkey',
  'Ukraine', 'Ukrainian', 'USA', 'Venezuela', 'Vietnam', 'Washington', 'London', 'Paris', 'Berlin',
  'Beijing', 'Brussels', 'NATO', 'UN', 'United Nations', 'United States', 'Kremlin', 'Congress',
  'Democrat', 'Democrats', 'Republican', 'Republicans', 'Tory', 'Tories', 'Labour Party', 'Biden', 'Trump',
  'Putin', 'Xi', 'Macron', 'Obama', 'Christian', 'Muslim', 'Jewish', 'Hindu', 'Islam', 'Covid', 'COVID'];
const REAL_RE = new RegExp(`\\b(${REAL.map((w) => w.replace(/ /g, '\\s+')).join('|')})\\b`);

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const isStr = (x) => typeof x === 'string';
const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round2 = (x) => Math.round(x * 100) / 100;

/** Placeholders used in a text that are not allowed (an empty list if all is well). */
export function badPlaceholders(text) {
  const out = [];
  for (const m of text.matchAll(/\{([^}]*)\}/g)) if (!(m[1] in PLACEHOLDERS)) out.push(m[0]);
  return out;
}

/** The first real-world name a text mentions, or null. */
export function realName(text) {
  const m = REAL_RE.exec(text);
  return m ? m[1] : null;
}

function storyTexts(s) {
  const out = [s.facts];
  for (const a of s.actors || []) out.push(String(a));
  for (const sl of s.slants || []) out.push(sl.label, sl.headline, sl.lede);
  return out.filter(isStr);
}

/** Every problem with a story, strictly (an empty list if it is valid). */
export function checkStory(s) {
  const err = [];
  const e = (m) => err.push(`${s && s.id ? s.id : '?'}: ${m}`);
  if (!s || typeof s !== 'object' || Array.isArray(s)) return ['?: not an object'];
  const known = new Set(['id', 'topic', 'importance', 'facts', 'actors', 'groups', 'slants', 'when']);
  for (const k of Object.keys(s)) if (!known.has(k)) e(`unknown field ${k}`);
  if (!isStr(s.id) || !ID.test(s.id)) e('bad id');
  if (!TOPIC_IDS.includes(s.topic)) e(`bad topic ${s.topic}`);
  if (!Number.isInteger(s.importance) || s.importance < 1 || s.importance > 5) e('importance must be 1-5');
  if (!isStr(s.facts) || s.facts.length < LIMITS.factsChars[0] || s.facts.length > LIMITS.factsChars[1]) e('facts length');
  if (!Array.isArray(s.actors) || s.actors.length < LIMITS.actors[0] || s.actors.length > LIMITS.actors[1]) e('actors count');
  else for (const a of s.actors) {
    const m = isStr(a) && ACTOR.exec(a);
    if (!m) e(`bad actor ${a}`);
    else if (m[2] && !PARTY_IDS.includes(m[2])) e(`unknown party ${a}`);
    else if (m[3] && !GROUP_IDS.includes(m[3])) e(`unknown group ${a}`);
  }
  if (!Array.isArray(s.groups) || s.groups.length < LIMITS.groups[0] || s.groups.length > LIMITS.groups[1]) e('groups count');
  else for (const g of s.groups) if (!GROUP_IDS.includes(g)) e(`unknown group ${g}`);
  if (Array.isArray(s.groups) && new Set(s.groups).size !== s.groups.length) e('repeated group');
  if (!Array.isArray(s.slants) || s.slants.length < LIMITS.slants[0] || s.slants.length > LIMITS.slants[1]) e('3-5 slants');
  else {
    const ids = new Set();
    for (const sl of s.slants) {
      for (const m of checkSlant(sl)) e(`slant ${sl && sl.id}: ${m}`);
      if (sl && ids.has(sl.id)) e(`repeated slant ${sl.id}`);
      if (sl) ids.add(sl.id);
    }
    if (!s.slants.some((sl) => sl && isNum(sl.spin) && sl.spin <= 0.1)) e('no straight slant (spin <= 0.1)');
    const heads = s.slants.map((sl) => sl && sl.headline);
    if (new Set(heads).size !== heads.length) e('repeated headline');
  }
  if (s.when !== undefined) for (const m of checkWhen(s.when)) e(`when: ${m}`);
  for (const t of storyTexts(s)) {
    const bad = badPlaceholders(t);
    if (bad.length) e(`unknown placeholder ${bad[0]}`);
    const real = realName(t);
    if (real) e(`names a real place or body: ${real}`);
  }
  return err;
}

function checkSlant(sl) {
  const err = [];
  if (!sl || typeof sl !== 'object') return ['not an object'];
  const known = new Set(['id', 'label', 'headline', 'lede', 'spin', 'lean', 'gov']);
  for (const k of Object.keys(sl)) if (!known.has(k)) err.push(`unknown field ${k}`);
  if (!isStr(sl.id) || !SLANT_ID.test(sl.id)) err.push('bad id');
  if (!isStr(sl.label) || sl.label.length < LIMITS.labelChars[0] || sl.label.length > LIMITS.labelChars[1]) err.push('label length');
  if (!isStr(sl.headline)) err.push('no headline');
  else {
    const n = words(sl.headline);
    if (n < LIMITS.headlineWords[0] || n > LIMITS.headlineWords[1]) err.push(`headline has ${n} words`);
    if (sl.headline.length > LIMITS.headlineChars) err.push('headline too long');
    if (/[.]$/.test(sl.headline.trim())) err.push('headline ends with a full stop');
  }
  if (!isStr(sl.lede) || sl.lede.length < LIMITS.ledeChars[0] || sl.lede.length > LIMITS.ledeChars[1]) err.push('lede length');
  if (!isNum(sl.spin) || sl.spin < 0 || sl.spin > 1) err.push('spin must be 0-1');
  if (sl.lean !== 'gov') {
    if (!sl.lean || typeof sl.lean !== 'object' || !isNum(sl.lean.econ) || !isNum(sl.lean.soc)
      || Math.abs(sl.lean.econ) > 1 || Math.abs(sl.lean.soc) > 1 || Object.keys(sl.lean).length !== 2) err.push('lean must be {econ, soc} in -1..1 or "gov"');
  }
  if (!isNum(sl.gov) || sl.gov < -1 || sl.gov > 1) err.push('gov must be -1..1');
  return err;
}

function checkWhen(w) {
  const err = [];
  if (!w || typeof w !== 'object' || Array.isArray(w)) return ['not an object'];
  for (const [k, v] of Object.entries(w)) {
    if (COND_RANGES.includes(k)) {
      if (!Array.isArray(v) || v.length !== 2 || !v.every(isNum) || v[0] > v[1]) err.push(`${k} must be [lo, hi]`);
    } else if (k === 'flags' || k === 'noFlags') {
      if (!Array.isArray(v) || !v.length) err.push(`${k} must be a list`);
      else for (const f of v) if (!FLAG_IDS.includes(f)) err.push(`unknown flag ${f}`);
    } else err.push(`unknown condition ${k}`);
  }
  return err;
}

/**
 * A story from outside (the model, via the relay) made valid, or null when it cannot be.
 * Numbers are clamped, text trimmed, bad slants dropped, unknown groups and actors removed, and
 * the conditions dropped (a live story is for the day it was asked for). `id` is set from `idBase`.
 */
export function repairStory(raw, idBase) {
  if (!raw || typeof raw !== 'object') return null;
  const text = (x, max) => (isStr(x) ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const s = {
    id: idBase,
    topic: TOPIC_IDS.includes(raw.topic) ? raw.topic : null,
    importance: isNum(raw.importance) ? clamp(Math.round(raw.importance), 1, 5) : 3,
    facts: text(raw.facts, LIMITS.factsChars[1]),
    actors: [],
    groups: [],
    slants: [],
  };
  if (!s.topic || s.facts.length < LIMITS.factsChars[0]) return null;
  for (const a of Array.isArray(raw.actors) ? raw.actors : []) {
    if (!isStr(a)) continue;
    const t = a.trim();
    const m = ACTOR.exec(t);
    if (!m || (m[2] && !PARTY_IDS.includes(m[2])) || (m[3] && !GROUP_IDS.includes(m[3]))) continue;
    if (!s.actors.includes(t) && s.actors.length < LIMITS.actors[1]) s.actors.push(t);
  }
  if (!s.actors.length) s.actors.push('government');
  for (const g of Array.isArray(raw.groups) ? raw.groups : []) {
    if (GROUP_IDS.includes(g) && !s.groups.includes(g) && s.groups.length < LIMITS.groups[1]) s.groups.push(g);
  }
  if (!s.groups.length) return null;
  const used = new Set();
  for (const r of Array.isArray(raw.slants) ? raw.slants : []) {
    if (s.slants.length >= LIMITS.slants[1] || !r || typeof r !== 'object') continue;
    let id = text(r.id, 24).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || `s${s.slants.length + 1}`;
    while (used.has(id)) id = `${id.slice(0, 20)}-${s.slants.length + 1}`;
    let headline = text(r.headline, LIMITS.headlineChars).replace(/[.]+$/, '');
    const n = words(headline);
    if (n < LIMITS.headlineWords[0] || n > 12) continue;
    if (n > LIMITS.headlineWords[1]) headline = headline.split(/\s+/).slice(0, LIMITS.headlineWords[1]).join(' ');
    const lede = text(r.lede, LIMITS.ledeChars[1]);
    if (lede.length < LIMITS.ledeChars[0]) continue;
    const label = text(r.label, LIMITS.labelChars[1]) || 'Slant';
    if (label.length < LIMITS.labelChars[0]) continue;
    let lean = null;
    if (r.lean === 'gov') lean = 'gov';
    else if (r.lean && isNum(r.lean.econ) && isNum(r.lean.soc)) lean = { econ: round2(clamp(r.lean.econ, -1, 1)), soc: round2(clamp(r.lean.soc, -1, 1)) };
    if (!lean) lean = { econ: 0, soc: 0 };
    const sl = {
      id, label, headline, lede,
      spin: round2(clamp(isNum(r.spin) ? r.spin : 0.5, 0, 1)),
      lean,
      gov: round2(clamp(isNum(r.gov) ? r.gov : 0, -1, 1)),
    };
    if ([sl.label, sl.headline, sl.lede].some((t) => badPlaceholders(t).length || realName(t))) continue;
    if (s.slants.some((o) => o.headline === sl.headline)) continue;
    used.add(id);
    s.slants.push(sl);
  }
  if (s.slants.length < LIMITS.slants[0]) return null;
  // There must be a straight version: the least spun one becomes it if none is straight enough.
  if (!s.slants.some((sl) => sl.spin <= 0.1)) {
    const least = s.slants.reduce((a, b) => (b.spin < a.spin ? b : a));
    if (least.spin > 0.3) return null;
    least.spin = 0.1;
  }
  if (badPlaceholders(s.facts).length || realName(s.facts) || s.actors.some((a) => realName(a))) return null;
  return checkStory(s).length ? null : s;
}

/** A day's wire from outside, repaired: the valid stories (8-12 of them), or null. */
export function repairWire(raw, day) {
  const list = Array.isArray(raw) ? raw : raw && Array.isArray(raw.stories) ? raw.stories : null;
  if (!list) return null;
  const out = [];
  for (const r of list) {
    if (out.length >= LIMITS.wire[1]) break;
    const s = repairStory(r, `live-${day}-${out.length + 1}`);
    if (s) out.push(s);
  }
  return out.length >= LIMITS.wire[0] ? out : null;
}

/** An ending from outside: { title, paragraphs: [2-5 strings] }, repaired, or null. */
export function repairEnding(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = isStr(raw.title) ? raw.title.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  const paras = (Array.isArray(raw.paragraphs) ? raw.paragraphs : [])
    .filter(isStr).map((p) => p.replace(/\s+/g, ' ').trim().slice(0, 900)).filter((p) => p.length >= 30).slice(0, 5);
  if (title.length < 3 || paras.length < 2) return null;
  if ([title, ...paras].some((t) => realName(t) || badPlaceholders(t).length)) return null;
  return { title, paragraphs: paras };
}

// JSON schemas for the model's structured output (response_format). Only what every provider's
// structured mode accepts: types, enums, required, no extra properties. Ranges are checked after.
const SLANT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'label', 'headline', 'lede', 'spin', 'lean', 'gov'],
  properties: {
    id: { type: 'string', description: 'short lowercase id, e.g. "straight", "pro-gov", "workers"' },
    label: { type: 'string', description: 'the slant in 2-4 words, e.g. "For the government"' },
    headline: { type: 'string', description: 'newspaper headline, 4-10 words, no full stop' },
    lede: { type: 'string', description: 'the first 1-2 sentences of the article' },
    spin: { type: 'number', description: '0 = matches the facts, 1 = contradicts them' },
    lean: {
      type: 'object',
      additionalProperties: false,
      required: ['econ', 'soc'],
      properties: {
        econ: { type: 'number', description: '-1 state .. 1 market' },
        soc: { type: 'number', description: '-1 liberty .. 1 order' },
      },
    },
    gov: { type: 'number', description: '-1 against the government .. 1 for it' },
  },
};

export const WIRE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['stories'],
  properties: {
    stories: {
      type: 'array',
      description: '8 to 12 stories',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['topic', 'importance', 'facts', 'actors', 'groups', 'slants'],
        properties: {
          topic: { type: 'string', enum: TOPIC_IDS },
          importance: { type: 'integer', description: '1 (minor) to 5 (huge)' },
          facts: { type: 'string', description: 'what actually happened, 1-3 neutral sentences' },
          actors: { type: 'array', items: { type: 'string' }, description: '"government", "party:<id>", "group:<id>", "company:<name>", "person:<name>", "institution:<name>" or "foreign:<name>"' },
          groups: { type: 'array', items: { type: 'string', enum: GROUP_IDS } },
          slants: { type: 'array', items: SLANT_SCHEMA, description: '3 to 5 slants, one of them straight' },
        },
      },
    },
  },
};

export const ENDING_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'paragraphs'],
  properties: {
    title: { type: 'string', description: 'a short title for the ending, like a final headline' },
    paragraphs: { type: 'array', items: { type: 'string' }, description: '3 or 4 paragraphs' },
  },
};
