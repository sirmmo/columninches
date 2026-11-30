// Filling a text's placeholders ({pm}, {gov}, {opp}, {paper}, {owner}, and any extras) from the
// game state. Pure.
import { PARTIES, PAPERS, OWNERS, JUNTA } from './world.js';

/** The government as a phrase: "the Commonweal government", "the Steadfast-Hearth coalition". */
export function govName(st) {
  const g = st.gov;
  if (g.kind === 'junta') return JUNTA.name;
  if (g.kind === 'coalition') return `the ${g.parties.map((p) => PARTIES[p].name).join('–')} coalition`;
  return `the ${PARTIES[g.parties[0]].name} government`;
}

/** The prime minister's surname (or the general's). */
export function pmName(st) {
  return st.gov.kind === 'junta' ? JUNTA.pm : PARTIES[st.gov.parties[0]].pm;
}

/** The largest party outside the government, by the last vote. */
export function oppName(st) {
  let best = null;
  for (const [p, share] of Object.entries(st.votes || {})) {
    if (st.gov.kind !== 'junta' && st.gov.parties.includes(p)) continue;
    if (!best || share > best[1]) best = [p, share];
  }
  return best ? PARTIES[best[0]].name : 'the opposition';
}

export function placeholders(st) {
  return {
    pm: pmName(st),
    gov: govName(st),
    opp: oppName(st),
    paper: PAPERS[st.paper].name,
    owner: OWNERS[st.owner.id].name,
  };
}

/** A text with its placeholders filled; a phrase that starts a sentence gets a capital. */
export function fill(st, text, extra = {}) {
  if (typeof text !== 'string') return '';
  const vals = { ...placeholders(st), ...extra };
  if (st.gov.kind === 'junta') text = text.replace(/\b[Pp]rime [Mm]inister \{pm\}/g, 'General {pm}');
  return text.replace(/\{(\w+)\}/g, (m, k, at, whole) => {
    if (!(k in vals)) return m;
    const v = String(vals[k]);
    const before = whole.slice(0, at).trimEnd();
    return before === '' || /[.!?:"“]$/.test(before) ? v.charAt(0).toUpperCase() + v.slice(1) : v;
  });
}
