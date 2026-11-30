// The rules of Column Inches: pure functions over a JSON game state. All randomness comes from
// the seeded generator kept in the state (js/rng.js), so a game replays exactly from its seed and
// its log of actions (including any live stories it received, which are kept in the log).
//
// A day:  newGame / nextDay draw the wire  ->  the player lays out the page  ->  print() works out
// the edition's effects and the night's events  ->  the morning-after report  ->  nextDay().
//
// The bank (stories, events, report lines, endings) is static data passed in, never saved.

import { GROUPS, GROUP_IDS, PARTIES, PARTY_IDS, OWNERS, PAPERS, BUYERS, SLOTS, JUNTA, GOV_LEAN_SHARE } from './world.js';
import { seedFrom, rand, randInt, pick, jitter, weighted } from './rng.js';
import { fill, govName } from './text.js';

/** Every number the rules use. */
export const RULES = {
  days: 30,
  electionEvery: 10,          // elections on days 10, 20, 30
  campaignDays: 3,            // the "election" flag is on this many days before
  wire: [8, 11],              // stories a day from the bank (the relay sends 8-12)
  topicCap: 2,                // at most this many stories of one topic on a day's wire
  // Circulation: each group's share of households that buys the paper moves toward a target.
  startReach: 0.32,
  reachRate: 0.4,
  reachBase: 0.12,
  reachInterest: 0.55,
  reachAgree: 0.15,
  reachCred: [0.45, 0.55],    // target x (a + b * credibility)
  offTopic: 0.35,             // interest from a story on a topic a group does not follow
  // Credibility.
  startCred: 0.7,
  spinCost: 0.1,              // per unit of slot weight, x (spin - 0.1)^1.5: framing is cheap, fiction dear
  straightGain: 0.02,         // per unit of slot weight of straight stories, x (1.1 - credibility)
  missedBig: 0.01,            // an importance-5 story left out
  // Opinion.
  push: 0.1,
  moodPush: 0.08,
  moodDecay: 0.92,
  homePull: 0.01,
  noise: 0.008,
  // The owner.
  startFavor: 60,
  ownerWeight: 14,            // x the page's average closeness to the line (0.55 - distance)
  ownerClose: 0.4,
  ownerSales: 60,             // x the relative change in circulation, at most +-4
  ownerDrift: 0.06,
  warn: [35, 20, 8],          // first warning, final warning, fired
  // The government.
  pressureCrit: 6,
  pressurePraise: 2,
  pressureDecay: 2,
  stages: [20, 40, 55, 70, 90], // call, warning, fine, censor, presses stopped
  censorBlocks: -0.4,
  coupSoc: 0.3,                // a coup becomes possible when the mean opinion is this far toward order         // the censor blocks slants this critical (gov <=)
  // You.
  startSavings: 120,
  salary: 30,
  living: 26,
  startConscience: 70,
};

export const STAGE_NAMES = ['Quiet', 'A call from the ministry', 'A formal warning', 'A fine', 'A censor in the newsroom', 'Presses stopped'];

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const r3 = (x) => Math.round(x * 1000) / 1000;
const dist = (a, b) => Math.hypot(a.econ - b.econ, a.soc - b.soc);
const pt = (econ, soc) => ({ econ: r3(clamp(econ, -1, 1)), soc: r3(clamp(soc, -1, 1)) });

/** Indexes the bank: { stories, events, lines, endings } -> the same plus `byId`. */
export function makeBank({ stories = [], events = { system: {}, world: [] }, lines = {}, endings = {} }) {
  const byId = new Map(stories.map((s) => [s.id, s]));
  return { stories, byId, events, lines, endings };
}

// ---------------------------------------------------------------------------------------------
// Starting

/** A new game: the country, the paper, the first day's wire (live stories if given). */
export function newGame(bank, { seed = 'columninches', live = null } = {}) {
  const st = {
    v: 1,
    seed: String(seed),
    rng: seedFrom(seed),
    day: 1,
    phase: 'layout',
    paper: 'lantern',
    owner: { id: PAPERS.lantern.owner, line: { ...OWNERS[PAPERS.lantern.owner].line }, interest: { ...OWNERS[PAPERS.lantern.owner].interest }, favor: RULES.startFavor, warnings: 0, lastWarn: 0 },
    gov: null,
    votes: {},
    groups: {},
    circulation: 0,
    cred: RULES.startCred,
    you: { savings: RULES.startSavings, conscience: RULES.startConscience, costs: 0 },
    flags: {},
    nextElection: RULES.electionEvery,
    used: [],
    recentTopics: [],
    sales: 0,
    offers: 0,
    wire: [],
    wireSource: 'bank',
    pending: null,
    report: null,
    over: null,
    history: [],
    log: [],
  };
  for (const id of GROUP_IDS) {
    const h = GROUPS[id].home;
    st.groups[id] = { pos: pt(h.econ + jitter(st, 0.1), h.soc + jitter(st, 0.1)), reach: RULES.startReach, mood: 0.1 };
  }
  st.circulation = circulationOf(st);
  const res = elect(st, 0.05);
  setGovernment(st, res);
  st.history.push(snapshot(st));
  drawWire(st, bank, live);
  st.log.push({ t: 'start', live: st.wireSource === 'live' ? st.wire : null });
  return st;
}

function snapshot(st) {
  const groups = {};
  for (const id of GROUP_IDS) groups[id] = { ...st.groups[id].pos };
  return {
    day: st.day, circulation: st.circulation, cred: r3(st.cred), favor: Math.round(st.owner.favor),
    pressure: Math.round(st.gov.pressure), gov: { ...st.gov.line }, owner: { ...st.owner.line }, groups,
    paper: st.paper, govName: govName(st), lean: null,
  };
}

function circulationOf(st) {
  let n = 0;
  for (const id of GROUP_IDS) n += GROUPS[id].size * st.groups[id].reach * 1000;
  return Math.round(n);
}

/** The size-weighted mean of the groups' positions. */
export function meanOpinion(st) {
  let e = 0; let s = 0; let n = 0;
  for (const id of GROUP_IDS) {
    const w = GROUPS[id].size;
    e += st.groups[id].pos.econ * w;
    s += st.groups[id].pos.soc * w;
    n += w;
  }
  return pt(e / n, s / n);
}

// ---------------------------------------------------------------------------------------------
// Elections and governments

/** Votes from the groups' opinions (and their mood toward the government): shares and the result. */
export function elect(st, noise = 0.02) {
  const votes = {};
  for (const p of PARTY_IDS) votes[p] = 0;
  let total = 0;
  for (const id of GROUP_IDS) {
    const g = st.groups[id];
    const w = PARTY_IDS.map((p) => {
      const d = dist(g.pos, PARTIES[p].pos);
      const inGov = st.gov && st.gov.kind !== 'junta' && st.gov.parties.includes(p);
      return Math.exp(-(d * d) / 0.22) * (inGov ? Math.exp(0.9 * g.mood) : 1);
    });
    const sum = w.reduce((a, b) => a + b, 0) || 1;
    PARTY_IDS.forEach((p, i) => { votes[p] += GROUPS[id].size * (w[i] / sum); });
    total += GROUPS[id].size;
  }
  for (const p of PARTY_IDS) votes[p] = Math.max(0.01, votes[p] / total + (noise ? jitter(st, noise) : 0));
  const sum = PARTY_IDS.reduce((a, p) => a + votes[p], 0);
  for (const p of PARTY_IDS) votes[p] = r3(votes[p] / sum);
  const order = [...PARTY_IDS].sort((a, b) => votes[b] - votes[a]);
  const top = order[0];
  if (votes[top] >= 0.45) return { votes, kind: 'single', parties: [top], line: { ...PARTIES[top].pos } };
  // A coalition: the nearest party to the winner that makes a majority with it, else the next largest.
  const others = order.slice(1).sort((a, b) => dist(PARTIES[a].pos, PARTIES[top].pos) - dist(PARTIES[b].pos, PARTIES[top].pos));
  const partner = others.find((p) => votes[top] + votes[p] > 0.5) || order[1];
  const a = votes[top]; const b = votes[partner];
  const line = pt((PARTIES[top].pos.econ * a + PARTIES[partner].pos.econ * b) / (a + b), (PARTIES[top].pos.soc * a + PARTIES[partner].pos.soc * b) / (a + b));
  return { votes, kind: 'coalition', parties: [top, partner], line };
}

function setGovernment(st, res) {
  const old = st.gov;
  st.votes = res.votes;
  st.gov = {
    kind: res.kind, parties: res.parties, line: { ...res.line },
    pressure: old ? r3(old.pressure * 0.4) : 0, stage: old ? old.stage : 0, since: st.day,
  };
  if (res.kind === 'coalition') st.flags.coalition = 99; else delete st.flags.coalition;
  delete st.flags.crisis;
}

function govChanged(a, b) {
  return a.kind !== b.kind || a.parties.join() !== b.parties.join();
}

/** The highest pressure stage this government will go to. */
export function stageCap(st) {
  const g = st.gov;
  if (g.kind === 'junta' || st.flags.decree) return 5;
  if (g.line.soc < -0.2) return 3;
  if (g.line.soc < 0.2) return 4;
  return 5;
}

// ---------------------------------------------------------------------------------------------
// The wire

/** Does the state meet a set of conditions (a story's or an event's `when`)? */
export function meets(st, when) {
  if (!when) return true;
  const inR = (x, r) => !r || (x >= r[0] && x <= r[1]);
  if (!inR(st.gov.line.econ, when.govEcon) || !inR(st.gov.line.soc, when.govSoc)) return false;
  if (!inR(st.owner.line.econ, when.ownerEcon) || !inR(st.owner.line.soc, when.ownerSoc)) return false;
  if (!inR(st.day, when.day)) return false;
  if (when.flags && !when.flags.every((f) => st.flags[f] > 0)) return false;
  if (when.noFlags && when.noFlags.some((f) => st.flags[f] > 0)) return false;
  // Event-only conditions.
  if (when.credMin !== undefined && st.cred < when.credMin) return false;
  if (when.credMax !== undefined && st.cred > when.credMax) return false;
  if (when.favorMax !== undefined && st.owner.favor > when.favorMax) return false;
  if (when.favorMin !== undefined && st.owner.favor < when.favorMin) return false;
  if (when.pressureMin !== undefined && st.gov.pressure < when.pressureMin) return false;
  if (when.govKind && when.govKind !== st.gov.kind) return false;
  if (when.meanSocMin !== undefined && meanOpinion(st).soc < when.meanSocMin) return false;
  if (when.meanSocMax !== undefined && meanOpinion(st).soc > when.meanSocMax) return false;
  return true;
}

function drawWire(st, bank, live) {
  if (Array.isArray(live) && live.length) {
    st.wire = live.map((s) => JSON.parse(JSON.stringify(s)));
    st.wireSource = 'live';
    for (const s of st.wire) st.used.push(s.id);
    return;
  }
  st.wireSource = 'bank';
  const used = new Set(st.used);
  const recent = new Map();
  st.recentTopics.slice(-2).flat().forEach((t) => recent.set(t, (recent.get(t) || 0) + 1));
  let pool = bank.stories.filter((s) => !used.has(s.id) && meets(st, s.when));
  const n = RULES.wire[0] + randInt(st, RULES.wire[1] - RULES.wire[0] + 1);
  if (pool.length < n * 1.5) {
    // The bank is running low: stories that came over the wire but never went to print may come
    // back (oldest first), as wires do.
    const printed = new Set(st.history.flatMap((h) => h.printed || []));
    const again = st.used.filter((id) => !printed.has(id)).map((id) => bank.byId.get(id)).filter((s) => s && meets(st, s.when));
    pool = pool.concat(again.slice(0, n * 2));
  }
  const picked = [];
  const perTopic = {};
  const weight = (s) => {
    let w = 1 + s.importance * 0.4;
    if (s.when && s.when.flags) w *= 5;
    else if (s.when) w *= 1.5;
    w *= recent.has(s.topic) ? 0.6 : 1;
    return (perTopic[s.topic] || 0) >= RULES.topicCap ? 0 : w;
  };
  while (picked.length < n && pool.length) {
    let ws = pool.map(weight);
    if (!ws.some((w) => w > 0)) ws = pool.map(() => 1);
    const i = weighted(st, ws);
    const s = pool[i];
    pool.splice(i, 1);
    if (picked.some((p) => p.id === s.id)) continue;
    picked.push(s);
    perTopic[s.topic] = (perTopic[s.topic] || 0) + 1;
  }
  // A lead-worthy story, if there is one to be had.
  if (!picked.some((s) => s.importance >= 4)) {
    const big = pool.filter((s) => s.importance >= 4);
    if (big.length && picked.length) picked[picked.length - 1] = pick(st, big);
  }
  st.wire = picked.map((s) => JSON.parse(JSON.stringify(s)));
  for (const s of st.wire) if (!st.used.includes(s.id)) st.used.push(s.id);
}

// ---------------------------------------------------------------------------------------------
// The page

/** Where a slant sits on the map: its lean, or (for "gov") with the government. */
export function leanOf(st, slant) {
  if (slant.lean === 'gov') return pt(st.gov.line.econ * GOV_LEAN_SHARE, st.gov.line.soc * GOV_LEAN_SHARE);
  return slant.lean;
}

/** Does the censor stop this slant? */
export function blocked(st, slant) {
  return st.flags.censor > 0 && slant.gov <= RULES.censorBlocks;
}

/** The placed stories of a layout ({ slotId: { story, slant } }), checked. Throws on a bad layout. */
export function placed(st, layout) {
  const out = [];
  const seen = new Set();
  for (const slot of SLOTS) {
    const p = layout && layout[slot.id];
    if (!p) continue;
    const story = st.wire.find((s) => s.id === p.story);
    if (!story) throw new Error(`${slot.id}: ${p.story} is not on today's wire`);
    if (seen.has(story.id)) throw new Error(`${story.id} is placed twice`);
    seen.add(story.id);
    const slant = story.slants.find((k) => k.id === p.slant);
    if (!slant) throw new Error(`${story.id}: no slant ${p.slant}`);
    if (blocked(st, slant)) throw new Error(`${story.id}: the censor blocks ${p.slant}`);
    out.push({ slot, story, slant, w: slot.w, lean: leanOf(st, slant) });
  }
  return out;
}

function closeness(lean, line) {
  return RULES.ownerClose - dist(lean, line);
}

/** What the page as laid out so far would do: its lean, and hints for the owner, ministry, credibility. */
export function preview(st, layout) {
  const list = placed(st, layout);
  const W = list.reduce((a, p) => a + p.w, 0);
  if (!W) return { lean: null, owner: 0, ministry: 0, spin: 0, count: 0 };
  let e = 0; let s = 0; let own = 0; let crit = 0; let spin = 0;
  for (const p of list) {
    e += p.lean.econ * p.w;
    s += p.lean.soc * p.w;
    own += closeness(p.lean, st.owner.line) * p.w;
    crit += p.w * (Math.max(0, -p.slant.gov) * (0.6 + p.story.importance / 10)) - p.w * Math.max(0, p.slant.gov) * 0.3;
    spin += p.w * p.slant.spin;
  }
  return { lean: pt(e / W, s / W), owner: r3(own / W), ministry: r3(crit), spin: r3(spin / W), count: list.length };
}

// ---------------------------------------------------------------------------------------------
// Printing

/** Prints the edition: its effects, the night's events, the morning-after report. */
export function print(st, bank, layout) {
  if (st.phase !== 'layout') throw new Error('not laying out a page');
  const list = placed(st, layout);
  st.log.push({ t: 'print', day: st.day, layout: JSON.parse(JSON.stringify(layout)) });
  const rep = { day: st.day, lines: [], events: [], moves: [], election: null };
  const before = { circulation: st.circulation, cred: st.cred, favor: st.owner.favor, pressure: st.gov.pressure, savings: st.you.savings, conscience: st.you.conscience };
  const W = list.reduce((a, p) => a + p.w, 0);
  const prevPos = Object.fromEntries(GROUP_IDS.map((id) => [id, { ...st.groups[id].pos }]));

  // Circulation.
  const lastLead = st.recentTopics.length ? st.recentTopics[st.recentTopics.length - 1][0] : null;
  const topicCount = {};
  for (const p of list) topicCount[p.story.topic] = (topicCount[p.story.topic] || 0) + 1;
  let dull = 0;
  const lead = list.find((p) => p.slot.id === 'lead');
  if (!lead) dull += 0.15;
  else if (lead.story.topic === lastLead) dull += 0.05;
  for (const n of Object.values(topicCount)) if (n > 2) dull += 0.04 * (n - 2);
  dull += 0.03 * (SLOTS.length - list.length);
  if (list.length && list.every((p) => p.story.importance <= 2)) dull += 0.06;
  const missed = st.wire.filter((s) => s.importance >= 5 && !list.some((p) => p.story.id === s.id));
  for (const id of GROUP_IDS) {
    const g = st.groups[id];
    const info = GROUPS[id];
    let interest = 0; let agree = 0;
    for (const p of list) {
      const follows = info.interests.includes(p.story.topic);
      const named = p.story.groups.includes(id);
      const f = follows && named ? 1.3 : follows || named ? 1 : RULES.offTopic;
      interest += p.w * (p.story.importance / 5) * f;
      const m = Math.min(1, Math.hypot(p.lean.econ, p.lean.soc));
      agree += p.w * m * (0.7 - dist(p.lean, g.pos));
    }
    interest /= 3.2;
    agree = W ? agree / W : 0;
    let miss = 0;
    for (const s of missed) if (s.groups.includes(id) || info.interests.includes(s.topic)) miss += 0.04;
    const target = clamp((RULES.reachBase + RULES.reachInterest * interest + RULES.reachAgree * agree - dull - miss)
      * (RULES.reachCred[0] + RULES.reachCred[1] * st.cred), 0.02, 0.8);
    g.reach = r3(g.reach + (target - g.reach) * RULES.reachRate);
  }
  st.circulation = circulationOf(st);

  // Credibility.
  let spinCost = 0; let gain = 0;
  for (const p of list) {
    spinCost += p.w * Math.max(0, p.slant.spin - 0.1) ** 1.5 * RULES.spinCost;
    if (p.slant.spin <= 0.1) gain += p.w * RULES.straightGain * (1.1 - st.cred);
  }
  const cred0 = st.cred;
  st.cred = r3(clamp(st.cred - spinCost + gain - missed.length * RULES.missedBig, 0, 1));

  // Opinion and mood toward the government.
  for (const p of list) {
    const m = Math.min(1, Math.hypot(p.lean.econ, p.lean.soc));
    for (const id of GROUP_IDS) {
      const g = st.groups[id];
      const cares = p.story.groups.includes(id) || GROUPS[id].interests.includes(p.story.topic);
      const e = Math.min(1, g.reach * 2.5) * (cares ? 1 : 0.5);
      const k = RULES.push * p.w * cred0 * e * m;
      g.pos = pt(g.pos.econ + k * (p.lean.econ - g.pos.econ), g.pos.soc + k * (p.lean.soc - g.pos.soc));
      g.mood = r3(clamp(g.mood + RULES.moodPush * p.w * cred0 * e * p.slant.gov, -1, 1));
    }
  }
  for (const id of GROUP_IDS) {
    const g = st.groups[id];
    const h = GROUPS[id].home;
    g.pos = pt(g.pos.econ + (h.econ - g.pos.econ) * RULES.homePull + jitter(st, RULES.noise),
      g.pos.soc + (h.soc - g.pos.soc) * RULES.homePull + jitter(st, RULES.noise));
    g.mood = r3(g.mood * RULES.moodDecay);
  }

  // The owner.
  const pv = preview(st, layout);
  const salesChange = before.circulation ? (st.circulation - before.circulation) / before.circulation : 0;
  let dFavor = W ? RULES.ownerWeight * pv.owner : -6;
  dFavor += clamp(RULES.ownerSales * salesChange, -4, 4);
  if (!lead) dFavor -= 5;
  st.owner.favor = r3(clamp(st.owner.favor + dFavor, 0, 100));

  // The government.
  let crit = 0; let praise = 0;
  for (const p of list) {
    crit += p.w * Math.max(0, -p.slant.gov) * (0.6 + p.story.importance / 10);
    praise += p.w * Math.max(0, p.slant.gov);
  }
  let f = 0.5 + 0.7 * clamp(st.gov.line.soc + 0.5, 0, 1.5);
  if (st.gov.kind === 'junta') f *= 1.5;
  if (st.flags.decree) f *= 1.3;
  st.gov.pressure = r3(clamp(st.gov.pressure + RULES.pressureCrit * crit * f - RULES.pressurePraise * praise - RULES.pressureDecay, 0, 100));

  // You.
  let dCon = 0;
  for (const p of list) {
    dCon -= p.w * Math.max(0, p.slant.spin - 0.15) * 8;
    if (p.slant.spin <= 0.1 && p.story.importance >= 4) dCon += p.w * 1.5;
  }
  if (list.length && list.every((p) => p.slant.spin <= 0.3)) dCon += 1.5;
  if (st.flags.censor) dCon -= 1;
  st.you.conscience = r3(clamp(st.you.conscience + dCon, 0, 100));
  st.you.savings += RULES.salary - RULES.living - st.you.costs;

  // Bookkeeping.
  st.recentTopics.push(list.slice().sort((a, b) => b.w - a.w).map((p) => p.story.topic));
  if (st.recentTopics.length > 5) st.recentTopics.shift();

  // The night: flags run down, then the owner, the ministry, elections, the world.
  for (const k of Object.keys(st.flags)) {
    if (st.flags[k] < 90) st.flags[k] -= 1;
    if (st.flags[k] <= 0) {
      delete st.flags[k];
      if (k === 'crisis') resolveCrisis(st, bank, rep);
      if (k === 'decree') event(st, bank, rep, 'decree-ends');
    }
  }
  ownerReacts(st, bank, rep, dFavor);
  ministryReacts(st, bank, rep);
  if (!st.over) politics(st, bank, rep);
  if (!st.over) world(st, bank, rep);
  if (!st.over) ownerDrift(st);
  if (!st.over && st.you.savings < 0) {
    event(st, bank, rep, 'broke');
    st.over = { cause: 'broke', day: st.day };
  }
  if (!st.over && st.day >= RULES.days) st.over = { cause: 'end', day: st.day };

  // The report.
  rep.circulation = st.circulation; rep.dCirc = st.circulation - before.circulation;
  rep.cred = st.cred; rep.dCred = r3(st.cred - before.cred);
  rep.favor = Math.round(st.owner.favor); rep.dFavor = Math.round(st.owner.favor - before.favor);
  rep.pressure = Math.round(st.gov.pressure); rep.dPressure = Math.round(st.gov.pressure - before.pressure);
  rep.stage = st.gov.stage;
  rep.savings = st.you.savings; rep.dSavings = st.you.savings - before.savings;
  rep.conscience = Math.round(st.you.conscience); rep.dConscience = Math.round(st.you.conscience - before.conscience);
  for (const id of GROUP_IDS) {
    const d = { econ: r3(st.groups[id].pos.econ - prevPos[id].econ), soc: r3(st.groups[id].pos.soc - prevPos[id].soc) };
    if (Math.hypot(d.econ, d.soc) >= 0.015) rep.moves.push({ group: id, d });
  }
  rep.moves.sort((a, b) => Math.hypot(b.d.econ, b.d.soc) - Math.hypot(a.d.econ, a.d.soc));
  rep.lines = reportLines(st, bank, { list, missed, dull, spinCost, rep, lead });
  rep.printed = list.map((p) => ({ slot: p.slot.id, story: p.story.id, slant: p.slant.id, headline: fill(st, p.slant.headline), topic: p.story.topic }));
  const snap = snapshot(st);
  snap.day = st.day;
  snap.lean = pv.lean;
  snap.printed = list.map((p) => p.story.id);
  snap.headline = lead ? fill(st, lead.slant.headline) : null;
  st.history.push(snap);
  st.report = rep;
  st.phase = st.over ? 'over' : 'report';
  return rep;
}

function eventText(st, bank, id, extra) {
  const e = bank.events.system && bank.events.system[id];
  const t = e ? e.text : id;
  const text = Array.isArray(t) ? pick(st, t) : t;
  return { id, title: fill(st, e ? e.title : id, extra), text: fill(st, text, extra) };
}

function event(st, bank, rep, id, extra = {}, more = {}) {
  const e = { ...eventText(st, bank, id, extra), ...more };
  rep.events.push(e);
  return e;
}

function ownerReacts(st, bank, rep, dFavor) {
  const o = st.owner;
  const [w1, w2, w3] = RULES.warn;
  if (o.warnings === 0 && o.favor < w1) {
    o.warnings = 1; o.lastWarn = st.day;
    event(st, bank, rep, 'owner-warning');
  } else if (o.warnings === 1 && o.favor < w2 && st.day - o.lastWarn >= 2) {
    o.warnings = 2; o.lastWarn = st.day;
    st.you.savings -= 20;
    event(st, bank, rep, 'owner-final');
  } else if (o.warnings === 2 && o.favor < w3 && st.day - o.lastWarn >= 2) {
    fired(st, bank, rep);
  } else if (o.warnings > 0 && o.favor >= 55) {
    o.warnings = 0;
    event(st, bank, rep, 'owner-relents');
  } else if (o.favor >= 85 && dFavor > 0 && !st.history.slice(-4).some((h) => h.bonus)) {
    st.you.savings += 25;
    st.history[st.history.length - 1].bonus = true;
    event(st, bank, rep, 'owner-bonus');
  }
}

function fired(st, bank, rep) {
  const rivals = Object.keys(PAPERS).filter((p) => p !== st.paper);
  if (st.cred >= 0.4 && st.offers < 3) {
    const to = pick(st, rivals);
    const from = PAPERS[st.paper].name;
    switchPaper(st, to, 50);
    st.offers += 1;
    event(st, bank, rep, 'fired-hired', { old: from, rival: PAPERS[to].name });
  } else {
    event(st, bank, rep, 'fired');
    st.over = { cause: 'fired', day: st.day };
  }
}

function switchPaper(st, paper, favor) {
  st.paper = paper;
  const id = PAPERS[paper].owner;
  st.owner = { id, line: { ...OWNERS[id].line }, interest: { ...OWNERS[id].interest }, favor, warnings: 0, lastWarn: st.day };
  for (const gid of GROUP_IDS) st.groups[gid].reach = r3(st.groups[gid].reach * 0.5 + 0.1);
  st.circulation = circulationOf(st);
}

function ministryReacts(st, bank, rep) {
  const g = st.gov;
  const ids = ['ministry-call', 'ministry-warning', 'ministry-fine', 'censor-arrives', 'presses-stopped'];
  if (g.stage < stageCap(st) && g.pressure >= RULES.stages[g.stage]) {
    g.stage += 1;
    event(st, bank, rep, ids[g.stage - 1]);
    if (g.stage === 3) { st.owner.favor = clamp(st.owner.favor - 10, 0, 100); st.you.savings -= 15; }
    if (g.stage === 4) st.flags.censor = 99;
    if (g.stage === 5) st.over = { cause: 'closed', day: st.day };
  } else if (g.stage > 0 && g.pressure < RULES.stages[g.stage - 1] - 12) {
    g.stage -= 1;
    if (g.stage === 3 && st.flags.censor) { delete st.flags.censor; event(st, bank, rep, 'censor-leaves'); }
  }
  if (g.stage > stageCap(st)) {
    g.stage = stageCap(st);
    if (g.stage < 4 && st.flags.censor) { delete st.flags.censor; event(st, bank, rep, 'censor-leaves'); }
  }
}

function politics(st, bank, rep) {
  const g = st.gov;
  // Elections.
  if (g.kind !== 'junta' && st.day === st.nextElection) {
    const old = { kind: g.kind, parties: [...g.parties] };
    const oldName = govName(st);
    const res = elect(st);
    setGovernment(st, res);
    st.flags.postelection = 3;
    delete st.flags.election;
    const changed = govChanged(old, st.gov);
    if (changed) {
      st.gov.stage = Math.min(st.gov.stage, 2);
      if (st.flags.censor) { delete st.flags.censor; }
      for (const id of GROUP_IDS) st.groups[id].mood = 0.15;
    }
    st.nextElection = st.day + RULES.electionEvery;
    rep.election = { votes: res.votes, gov: { kind: res.kind, parties: res.parties }, changed };
    event(st, bank, rep, changed ? 'election-change' : 'election-same', { old: oldName, result: resultLine(res.votes) });
  } else if (g.kind !== 'junta' && st.nextElection - st.day === RULES.campaignDays && st.nextElection <= RULES.days) {
    st.flags.election = RULES.campaignDays;
    event(st, bank, rep, 'campaign', { date: `day ${st.nextElection}` });
  }
  if (st.gov.kind === 'junta') return;
  // Coalition crises.
  if (st.gov.kind === 'coalition' && !st.flags.crisis && !st.flags.election && st.day - st.gov.since >= 3) {
    const [a, b] = st.gov.parties;
    const apart = dist(PARTIES[a].pos, PARTIES[b].pos);
    if (rand(st) < (apart > 0.9 ? 0.07 : 0.03)) {
      st.flags.crisis = 3;
      event(st, bank, rep, 'coalition-crisis');
    }
  }
  // Reshuffles.
  if (rand(st) < 0.03 && st.day - st.gov.since >= 3) {
    st.gov.line = pt(st.gov.line.econ + jitter(st, 0.12), st.gov.line.soc + jitter(st, 0.12));
    st.flags.reshuffle = 2;
    event(st, bank, rep, 'reshuffle');
  }
  // Emergency decrees, from governments of order when the streets are restless.
  if (!st.flags.decree && st.gov.line.soc > 0.4 && (st.flags.protest || st.flags.strike || st.flags.border) && rand(st) < 0.12) {
    st.flags.decree = 6;
    event(st, bank, rep, 'decree');
  }
  // A coup, rarely, when the country has swung far toward order.
  const mean = meanOpinion(st);
  if (st.day >= 5 && mean.soc > RULES.coupSoc && st.gov.line.soc > 0.25 && rand(st) < 0.06 + (st.flags.crisis || st.flags.decree ? 0.06 : 0)) {
    const oldName = govName(st);
    st.gov = { kind: 'junta', parties: [], line: pt(st.gov.line.econ * 0.5, 0.95), pressure: Math.max(st.gov.pressure, 50), stage: Math.max(st.gov.stage, 2), since: st.day };
    st.flags.junta = 99;
    for (const k of ['coalition', 'crisis', 'election', 'reshuffle']) delete st.flags[k];
    for (const id of GROUP_IDS) st.groups[id].mood = 0;
    event(st, bank, rep, 'coup', { old: oldName, general: JUNTA.leader });
  }
}

function resultLine(votes) {
  return PARTY_IDS.slice().sort((a, b) => votes[b] - votes[a]).map((p) => `${PARTIES[p].name} ${Math.round(votes[p] * 100)}%`).join(', ');
}

function resolveCrisis(st, bank, rep) {
  if (st.gov.kind !== 'coalition') return;
  if (rand(st) < 0.5) {
    // The coalition falls: a snap election in three days, if before the one due.
    const snap = st.day + 3;
    if (snap < st.nextElection && snap <= RULES.days) {
      st.nextElection = snap;
      st.flags.election = 3;
    }
    event(st, bank, rep, 'coalition-collapse', { date: `day ${st.nextElection}` });
  } else {
    const junior = PARTIES[st.gov.parties[1]].pos;
    st.gov.line = pt(st.gov.line.econ + (junior.econ - st.gov.line.econ) * 0.2, st.gov.line.soc + (junior.soc - st.gov.line.soc) * 0.2);
    event(st, bank, rep, 'coalition-mended');
  }
}

function world(st, bank, rep) {
  // The paper is sold (at most twice), more likely when it is losing readers.
  if (st.day >= 7 && st.sales < 2 && !st.flags.sold && !st.pending) {
    const chance = st.circulation < 15000 ? 0.12 : 0.05;
    if (rand(st) < chance) {
      const buyers = BUYERS.filter((b) => b !== st.owner.id);
      const b = pick(st, buyers);
      const old = OWNERS[st.owner.id].name;
      st.owner = { id: b, line: { ...OWNERS[b].line }, interest: { ...OWNERS[b].interest }, favor: 55, warnings: 0, lastWarn: st.day };
      st.sales += 1;
      st.flags.sold = 5;
      event(st, bank, rep, 'sold', { old, buyer: OWNERS[b].name, desc: OWNERS[b].desc });
      return;
    }
  }
  // A rival paper's offer: a choice for the morning.
  if (st.day >= 5 && st.day <= RULES.days - 3 && st.offers < 2 && !st.pending && st.cred >= 0.45 && rand(st) < 0.04) {
    const rivals = Object.keys(PAPERS).filter((p) => p !== st.paper);
    const to = pick(st, rivals);
    st.offers += 1;
    const owner = OWNERS[PAPERS[to].owner];
    st.pending = { kind: 'offer', paper: to };
    event(st, bank, rep, 'rival-offer', { rival: PAPERS[to].name, rivalOwner: owner.name, rivalDesc: owner.desc }, {
      choices: [
        { id: 'accept', label: `Join ${PAPERS[to].name}` },
        { id: 'decline', label: `Stay at ${PAPERS[st.paper].name}` },
      ],
    });
  }
  // World events from the bank, at most two a night.
  let n = 0;
  st.seenEvents = st.seenEvents || [];
  for (const e of bank.events.world || []) {
    if (n >= 2) break;
    if (e.once !== false && st.seenEvents.includes(e.id)) continue;
    if (!meets(st, e.when)) continue;
    if (rand(st) >= (e.chance || 0.03)) continue;
    n += 1;
    st.seenEvents.push(e.id);
    applyEffects(st, e.effects || {});
    const text = Array.isArray(e.text) ? pick(st, e.text) : e.text;
    rep.events.push({ id: e.id, title: fill(st, e.title), text: fill(st, text), world: true });
  }
}

/** Applies an event's effects to the state. */
export function applyEffects(st, fx) {
  for (const [k, v] of Object.entries(fx.flags || {})) {
    if (v > 0) st.flags[k] = Math.max(st.flags[k] || 0, v); else delete st.flags[k];
  }
  const groups = fx.groups || GROUP_IDS;
  if (fx.push) for (const id of groups) {
    const g = st.groups[id];
    g.pos = pt(g.pos.econ + (fx.push.econ || 0), g.pos.soc + (fx.push.soc || 0));
  }
  if (fx.mood) for (const id of groups) st.groups[id].mood = r3(clamp(st.groups[id].mood + fx.mood, -1, 1));
  if (fx.gov) st.gov.line = pt(st.gov.line.econ + (fx.gov.econ || 0), st.gov.line.soc + (fx.gov.soc || 0));
  if (fx.interest) st.owner.interest = pt(st.owner.interest.econ + (fx.interest.econ || 0), st.owner.interest.soc + (fx.interest.soc || 0));
  if (fx.savings) st.you.savings += fx.savings;
  if (fx.costs) st.you.costs += fx.costs;
  if (fx.conscience) st.you.conscience = clamp(st.you.conscience + fx.conscience, 0, 100);
  if (fx.cred) st.cred = r3(clamp(st.cred + fx.cred, 0, 1));
  if (fx.favor) st.owner.favor = clamp(st.owner.favor + fx.favor, 0, 100);
  if (fx.pressure) st.gov.pressure = clamp(st.gov.pressure + fx.pressure, 0, 100);
  if (fx.reach) for (const id of groups) st.groups[id].reach = r3(clamp(st.groups[id].reach * fx.reach, 0.02, 0.8));
}

function ownerDrift(st) {
  const o = st.owner;
  o.line = pt(o.line.econ + (o.interest.econ - o.line.econ) * RULES.ownerDrift + jitter(st, 0.015),
    o.line.soc + (o.interest.soc - o.line.soc) * RULES.ownerDrift + jitter(st, 0.015));
}

function reportLines(st, bank, { list, missed, dull, spinCost, rep, lead }) {
  const L = bank.lines || {};
  const out = [];
  const say = (k, sub, extra) => {
    const v = L[k] && (sub ? L[k][sub] : L[k]);
    if (Array.isArray(v) && v.length) out.push({ k, text: fill(st, pick(st, v), extra) });
  };
  const place = lead ? GROUPS[lead.story.groups[0]].place : 'Port Selden';
  const headline = lead ? fill(st, lead.slant.headline) : '';
  const pct = rep.dCirc / Math.max(1, st.circulation - rep.dCirc);
  say('sales', pct > 0.04 ? 'up' : pct < -0.04 ? 'down' : 'flat', { headline, place });
  if (!lead) say('nolead');
  else if (dull >= 0.05) say('dull');
  if (missed.length) say('missed', null, { headline: fill(st, missed[0].slants[0].headline) });
  say('cred', rep.dCred <= -0.04 ? 'fell' : rep.dCred > 0.005 ? 'rose' : 'steady');
  if (st.cred < 0.3) say('cred', 'low');
  const d = rep.dFavor;
  say('owner', d >= 4 ? 'pleased' : d <= -6 ? 'angry' : d < 0 ? 'cool' : 'content');
  if (rep.dPressure >= 6 && !rep.events.some((e) => e.id.startsWith('ministry') || e.id === 'censor-arrives')) say('ministry', 'annoyed');
  else if (rep.dPressure <= -3 && st.gov.pressure < 15) say('ministry', 'quiet');
  if (rep.dConscience <= -3) say('conscience', 'uneasy');
  else if (rep.dConscience >= 2) say('conscience', 'clear');
  return out;
}

// ---------------------------------------------------------------------------------------------
// The next day

/** Answers the morning's pending choice (a rival's offer), if any. */
export function choose(st, bank, id) {
  const p = st.pending;
  if (!p) return null;
  st.pending = null;
  if (p.kind === 'offer' && id === 'accept') {
    switchPaper(st, p.paper, 60);
    st.you.savings += 40;
    return 'accepted';
  }
  if (p.kind === 'offer') {
    st.owner.favor = clamp(st.owner.favor + 4, 0, 100);
    return 'declined';
  }
  return null;
}

/** Starts the next day: answers any pending choice, draws the wire (live stories if given). */
export function nextDay(st, bank, live = null, choice = null) {
  if (st.phase !== 'report') throw new Error('no report to move on from');
  const answer = st.pending ? (choice || 'decline') : null;
  if (answer) choose(st, bank, answer);
  st.day += 1;
  drawWire(st, bank, live);
  st.phase = 'layout';
  st.log.push({ t: 'next', day: st.day, live: st.wireSource === 'live' ? st.wire : null, choice: answer });
  return st;
}

/** The game again from its seed and its log of actions. */
export function replay(bank, seed, log) {
  let st = null;
  for (const a of log) {
    if (a.t === 'start') st = newGame(bank, { seed, live: a.live });
    else if (a.t === 'print') print(st, bank, a.layout);
    else if (a.t === 'next') nextDay(st, bank, a.live, a.choice);
  }
  return st;
}

/** Has the government changed between two states (so a wire asked for under the old one is stale)? */
export function sameGovernment(a, b) {
  return !govChanged(a.gov, b.gov);
}

// ---------------------------------------------------------------------------------------------
// The end

/** The facts of the ending, for the bank's endings and for the relay. */
export function summary(st) {
  const first = st.history[0];
  const meanStart = mean(first.groups);
  const meanEnd = meanOpinion(st);
  const de = meanEnd.econ - meanStart.econ;
  const ds = meanEnd.soc - meanStart.soc;
  const shift = Math.hypot(de, ds) < 0.06 ? 'none' : Math.abs(de) > Math.abs(ds) ? (de < 0 ? 'state' : 'market') : (ds < 0 ? 'liberty' : 'order');
  const leans = st.history.filter((h) => h.lean);
  const avgLean = leans.length ? pt(leans.reduce((a, h) => a + h.lean.econ, 0) / leans.length, leans.reduce((a, h) => a + h.lean.soc, 0) / leans.length) : pt(0, 0);
  const govs = [];
  for (const h of st.history) if (govs[govs.length - 1] !== h.govName) govs.push(h.govName);
  return {
    cause: st.over ? st.over.cause : 'end',
    day: st.day,
    paper: PAPERS[st.paper].name,
    owner: OWNERS[st.owner.id].name,
    gov: govName(st),
    govKind: st.gov.kind,
    govParty: st.gov.parties[0] || null,
    governments: govs,
    cred: r3(st.cred),
    conscience: Math.round(st.you.conscience),
    savings: st.you.savings,
    circulation: st.circulation,
    shift,
    opinionStart: meanStart,
    opinionEnd: meanEnd,
    paperLean: avgLean,
    favor: Math.round(st.owner.favor),
    pressure: Math.round(st.gov.pressure),
    stage: st.gov.stage,
  };
}

function mean(groups) {
  let e = 0; let s = 0; let n = 0;
  for (const id of GROUP_IDS) { e += groups[id].econ * GROUPS[id].size; s += groups[id].soc * GROUPS[id].size; n += GROUPS[id].size; }
  return pt(e / n, s / n);
}

function endingMatches(sum, when) {
  if (!when) return true;
  if (when.cause && !when.cause.includes(sum.cause)) return false;
  if (when.govKind && when.govKind !== sum.govKind) return false;
  if (when.govParty && when.govParty !== sum.govParty) return false;
  if (when.shift && !when.shift.includes(sum.shift)) return false;
  if (when.credMin !== undefined && sum.cred < when.credMin) return false;
  if (when.credMax !== undefined && sum.cred > when.credMax) return false;
  if (when.conMin !== undefined && sum.conscience < when.conMin) return false;
  if (when.conMax !== undefined && sum.conscience > when.conMax) return false;
  if (when.savingsMin !== undefined && sum.savings < when.savingsMin) return false;
  if (when.savingsMax !== undefined && sum.savings > when.savingsMax) return false;
  return true;
}

/** The ending from the bank: a title and paragraphs, chosen by the summary. */
export function ending(st, bank) {
  const sum = summary(st);
  const E = bank.endings || {};
  const part = (k) => {
    const list = (E[k] || []).filter((x) => endingMatches(sum, x.when));
    if (!list.length) return null;
    // The most specific match wins; ties go to the seeded generator, which is not advanced.
    const score = (x) => Object.keys(x.when || {}).length;
    const top = Math.max(...list.map(score));
    const best = list.filter((x) => score(x) === top);
    return best[seedFrom(`${st.seed}:${k}`) % best.length].text;
  };
  const extra = { shift: sum.shift, governments: sum.governments.join(', then '), circulation: sum.circulation.toLocaleString('en'), savings: sum.savings };
  const paras = ['country', 'paper', 'you'].map(part).filter(Boolean).map((t) => fill(st, t, extra));
  return { title: fill(st, part('title') || 'The last edition', extra), paragraphs: paras, summary: sum, source: 'archive' };
}

/** A compact view of the state for the relay: what the wire for `day` should know. */
export function compact(st, day = st.day + 1) {
  const groups = {};
  for (const id of GROUP_IDS) groups[id] = { econ: st.groups[id].pos.econ, soc: st.groups[id].pos.soc, mood: st.groups[id].mood };
  const recent = [];
  for (const h of st.history.slice(-3)) if (h.headline) recent.push(h.headline);
  for (const e of (st.report && st.report.events) || []) recent.push(e.title);
  return {
    day,
    seed: st.seed,
    paper: PAPERS[st.paper].name,
    gov: { name: govName(st), kind: st.gov.kind, parties: st.gov.parties, line: { ...st.gov.line } },
    owner: { name: OWNERS[st.owner.id].name, line: { ...st.owner.line } },
    groups,
    flags: Object.keys(st.flags).filter((k) => st.flags[k] > 0).sort(),
    recent: recent.slice(-6),
    topics: [...new Set(st.recentTopics.slice(-3).flat())],
  };
}
