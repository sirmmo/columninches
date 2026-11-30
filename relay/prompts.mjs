// The prompts: a short system prompt per endpoint, the game's world in brief, and the request.
import { COUNTRY, TOPICS, GROUPS, PARTIES, FLAGS, PLACEHOLDERS } from '../js/world.js';

const world = () => [
  `Country: ${COUNTRY.name} (people: ${COUNTRY.people}; money: ${COUNTRY.currency}). Places: ${COUNTRY.places.join(', ')}. Neighbours: ${COUNTRY.neighbours.join(', ')}. Institutions: ${COUNTRY.institutions.join(', ')}.`,
  'Axes: econ -1 = the state, +1 = the market; soc -1 = liberty, +1 = order.',
  `Parties: ${Object.entries(PARTIES).map(([id, p]) => `${id} = ${p.name} (econ ${p.pos.econ}, soc ${p.pos.soc}, leader ${p.leader})`).join('; ')}.`,
  `Reader groups: ${Object.entries(GROUPS).map(([id, g]) => `${id} (${g.name}; cares about ${g.interests.join(', ')})`).join('; ')}.`,
  `Topics: ${Object.keys(TOPICS).join(', ')} (land = farming, fishing, the countryside).`,
  `Placeholders the text may use, filled in by the game: ${Object.entries(PLACEHOLDERS).map(([k, v]) => `{${k}} = ${v}`).join('; ')}.`,
].join('\n');

export const WIRE_SYSTEM = `You write the news wire for Column Inches, a game about editing a newspaper's front page in Ardesca, a small fictional modern country. The player chooses which stories to print and how to slant them.

Rules:
- Everything is fictional. Never name or allude to a real country, city, party, company, religion, organisation or person. Use Ardesca's places and invent the rest.
- Be even-handed: no party, group or side is simply right. Each slant is a fair caricature of how a partisan paper would tell the story.
- Nothing defamatory, hateful, sexual or gory; suitable for a general audience. Wit and warmth are welcome.
- Refer to the government only as {gov} and to the prime minister as "Prime Minister {pm}" (in headlines just "{pm}"); to the largest opposition party as {opp}.

${world()}

Each story: topic; importance 1-5 (5 is rare); facts (1-3 neutral sentences with a concrete detail); actors ("government", "party:<id>", "group:<id>", "company:<name>", "person:<name and role>", "institution:<name>", "foreign:<name>"); groups (1-4 reader group ids who care); 3-5 slants.
Each slant: id (short, lowercase), label (2-4 words, e.g. "Straight", "For the government", "Against the government", "For the workers", "For business", "Law and order", "For civil liberties"), headline (4-10 words, newspaper style, no full stop), lede (1-2 sentences, under 260 characters), spin (0 = faithful to the facts, 0.3 = selective, 0.6 = misleading, 0.9 = contradicts them), lean {econ, soc} (where the slant sits, each -1..1; straight about 0,0), gov (-1 attacks the government .. 1 flatters it).
Every story has one straight slant (spin 0-0.1). Give at least one partisan slant with low spin (0.15-0.3) and one with high spin (0.5+). Answer with JSON only, matching the schema.`;

export const ENDING_SYSTEM = `You write the ending of a game of Column Inches, in which the player edited a newspaper's front page for up to thirty days in Ardesca, a small fictional modern country.

Rules:
- Everything is fictional: never name or allude to a real country, party, organisation or person.
- Be even-handed and humane; no side is simply right. Suitable for a general audience. A dry, warm newspaper voice.
- Write a title (like a final headline, under 60 characters) and 3 or 4 short paragraphs (each under 120 words): what the country became, where the paper stands and how far it is believed, and what became of the editor (their savings and conscience). Reflect the facts you are given, including how the game ended.

${world()}

Answer with JSON only, matching the schema.`;

/** How many stories a request asks for: 8-12, fixed by the seed and the day. */
export function wireCount(req) {
  let h = 0;
  for (const c of `${req.seed}:${req.day}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 8 + (h % 5);
}

export function wireUser(req) {
  return `Write ${wireCount(req)} wire stories for day ${req.day} of 30, for ${req.paper}.
The state of the country (JSON):
${JSON.stringify({
    government: req.gov,
    owner: req.owner,
    readerGroups: req.groups,
    happening: req.flags.map((f) => FLAGS[f]),
    recentHeadlinesAndEvents: req.recent,
    topicsUsedLately: req.topics,
  })}
Make the stories fit this moment: follow up what is happening, and give the government's line and the readers' moods something to argue about. Vary topics (avoid repeating the recent ones), sizes and tone; include at least one importance 4-5 story and several small ones.`;
}

export function endingUser(req) {
  return `How the game ended (JSON):
${JSON.stringify(req)}
cause: "end" = all thirty editions printed; "fired" = the owner sacked the editor; "closed" = the government stopped the presses; "broke" = the editor ran out of money. shift = which way the country's opinion moved overall. cred and conscience run 0-1 and 0-100.`;
}
