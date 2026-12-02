// Column Inches' achievements: what the player's own editions earn. achievements.json (at the
// root) lists them; the openachievements library (vendor/openachievements) keeps the progress and
// reports it. This module only decides what to report, from the engine's events (`on`) and the
// state around the player's own commands: the newsroom wraps each print and each morning in
// `printed` and `morning`, and outside them the engine's events are ignored. So a game replayed
// from a save, the simulator and the tests earn nothing. It reads the state and never changes the
// rules' results: the only thing it writes is `st.ach`, its own memo, which the engine never reads.
//
//   const ach = trackAchievements(engine, () => window.openachievements);
//   ach.printed(st, layout, () => engine.print(st, layout));
//   ach.morning(st, choice, () => engine.nextDay(st, {...}));

export const FIRED_EARLY_BY = 7;       // sacked by this edition: Clear Your Desk
export const SOLD_KEPT_FOR = 5;        // editions under the new owner: Under New Management
export const TRUSTED_ABOVE = 0.9;      // credibility: Paper of Record
export const ENDORSE_MIN = 0.12;       // how far from the centre the campaign's pages must lean
const CAMPAIGN = 3;                    // editions up to and including election night

const clone = (x) => JSON.parse(JSON.stringify(x));

/**
 * Tracks one engine. `sink()` returns the openachievements API (add, set, unlock) or nothing;
 * it is asked each time, so the library may load late or not at all.
 */
export function trackAchievements(engine, sink) {
  const W = engine.world;
  const R = engine.rules;
  const axes = W.axisIds;
  const dist = (a, b) => Math.hypot(...axes.map((x) => (a[x] || 0) - (b[x] || 0)));
  const sameParties = (a, b) => a.kind === b.kind && a.parties.join() === b.parties.join();
  let night = null;                    // what the player's command in progress has seen

  const report = (fn) => {
    const oa = sink();
    if (!oa) return;
    try { fn(oa); } catch (e) { console.warn('achievements:', e); }
  };
  const unlock = (id) => report((oa) => oa.unlock(id));

  // The engine's events, heard only during the player's own print or morning.
  engine.on('election', (e) => { if (night) night.elections.push(e); });
  engine.on('government', (e) => { if (night && e.coup) night.coup = true; });
  engine.on('event', (e) => { if (night) night.events.push(e.id); });
  engine.on('decision', (e) => { if (night) night.decision = e.decision; });
  engine.on('over', (e) => { if (night) night.over = e.cause; });

  /** The game's memo, kept in the state (and so in the save). */
  const memo = (st) => st.ach || (st.ach = { sold: null });

  /**
   * Would the government have changed with opinion where it stood when this government took
   * office? The election run again without noise, on the groups' positions then and their moods
   * before tonight: if the old government would have stayed, and with tonight's positions it
   * goes, opinion made the change. The paper's part: its pages over the term leaned nearer the
   * new government than the old one.
   */
  function movedByThePaper(st, desk, before, gov) {
    const start = desk.history.find((h) => h.day === before.gov.since) || desk.history[0];
    const at = (groups) => {
      const markets = {};
      for (const m of W.markets) {
        markets[m.id] = {};
        for (const id of W.groupIds) markets[m.id][id] = { pos: { ...groups[id] }, mood: before.markets[m.id][id].mood };
      }
      return engine.elect({ markets, gov: before.gov }, 0);
    };
    const then = at(start.groups);
    const now = at(engine.groupPositions(st));
    if (!sameParties(then, before.gov) || sameParties(now, before.gov) || !sameParties(now, gov)) return false;
    const pages = desk.history.filter((h) => h.lean && h.day > before.gov.since);
    if (!pages.length) return false;
    const lean = Object.fromEntries(axes.map((a) => [a, pages.reduce((s, h) => s + h.lean[a], 0) / pages.length]));
    return dist(lean, gov.line) < dist(lean, before.gov.line);
  }

  /** The party nearest the paper's pages in the campaign, if they leaned at all. */
  function endorsed(desk, day) {
    const pages = desk.history.filter((h) => h.lean && h.day > day - CAMPAIGN && h.day <= day);
    if (!pages.length) return null;
    const lean = Object.fromEntries(axes.map((a) => [a, pages.reduce((s, h) => s + h.lean[a], 0) / pages.length]));
    if (dist(lean, {}) < ENDORSE_MIN) return null;
    return W.partyIds.reduce((a, b) => (dist(W.parties[b].pos, lean) < dist(W.parties[a].pos, lean) ? b : a));
  }

  /** Runs the player's command, hearing the engine's events meanwhile; never fails for us. */
  function during(look, command, then) {
    let before = null;
    try { before = look(); } catch (e) { console.warn('achievements:', e); }
    night = { elections: [], events: [], coup: false, over: null, decision: null };
    let seen;
    try { command(); } finally { seen = night; night = null; }
    if (!before) return;
    try { then(before, seen); } catch (e) { console.warn('achievements:', e); }
  }

  return {
    /** The player prints an edition: `print()` runs the engine's print. */
    printed(st, layout, print) {
      const seat = st.seats[0];
      during(() => {
        const desk = engine.desk(st, seat);
        const list = engine.placed(st, layout, seat);
        return {
          desk,
          day: st.day,
          placed: list.length,
          straight: list.filter((p) => p.slant.spin <= R.credibility.straight).length,
          gov: clone(st.gov),
          markets: clone(st.markets),
          censor: !!desk.flags.censor,
          live: desk.wireSource === 'live',
        };
      }, print, (before, seen) => {
        const { desk, day, placed, straight } = before;
        const m = memo(st);
        const full = placed === W.slots.length;
        const allStraight = placed > 0 && straight === placed;
        const sacked = seen.over === 'fired' || seen.events.includes('fired-hired');

        report((oa) => {
          oa.add('editions_printed', 1);
          if (straight) oa.add('straight_stories', straight);
          if (placed - straight) oa.add('slanted_stories', placed - straight);
          oa.set('best_circulation', desk.circulation);
          if (seen.elections.length) oa.add('elections_covered', seen.elections.length);
        });
        if (full && allStraight) unlock('JUST_THE_FACTS');
        if (full && allStraight && seen.elections.length) unlock('ELECTION_EVE');
        if (desk.cred > TRUSTED_ABOVE) unlock('PAPER_OF_RECORD');
        if (before.live && placed) unlock('LIVE_WIRE');
        if (day === W.days) unlock('THIRTY_MORNINGS');
        if (before.censor && !desk.flags.censor && !desk.over) unlock('PASSED_BY_THE_CENSOR');
        if (seen.coup) unlock('THE_DIRECTORATE');
        if (seen.over === 'closed') unlock('STOP_THE_PRESSES');
        if (sacked && day <= FIRED_EARLY_BY) unlock('CLEAR_YOUR_DESK');
        if (seen.events.includes('fired-hired')) unlock('POACHED');
        for (const e of seen.elections) {
          const backed = endorsed(desk, day);
          if (backed && e.gov.parties[0] === backed) unlock('THE_PAPER_ENDORSES');
          if (e.changed && movedByThePaper(st, desk, before, { ...e.gov, line: st.gov.line })) unlock('KINGMAKER');
        }
        // A sale: the job is kept if, some editions on, you still edit the same paper.
        if (seen.events.includes('sold')) m.sold = { day, paper: desk.paper };
        if (m.sold && desk.paper !== m.sold.paper) m.sold = null;
        if (m.sold && !desk.over && day - m.sold.day >= SOLD_KEPT_FOR) { unlock('UNDER_NEW_MANAGEMENT'); m.sold = null; }
      });
    },

    /** The player moves on to the next morning, having answered an offer with `choice`. */
    morning(st, choice, next) {
      during(() => {
        const desk = engine.desk(st, st.seats[0]);
        return { desk, paper: desk.paper };
      }, next, ({ desk, paper }, seen) => {
        if (choice === 'accept' && seen.decision === 'accept' && desk.paper !== paper) unlock('POACHED');
      });
    },
  };
}
