// Loads the bank (data/): the wire stories by topic, the events, the report lines and the endings.
import { TOPIC_IDS } from './world.js';
import { makeBank } from './rules.js';

const get = async (path) => {
  const res = await fetch(new URL(`../data/${path}`, import.meta.url));
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
};

export async function loadBank() {
  const [lists, events, lines, endings] = await Promise.all([
    Promise.all(TOPIC_IDS.map((t) => get(`stories/${t}.json`).catch(() => []))),
    get('events.json'), get('report.json'), get('endings.json'),
  ]);
  return makeBank({ stories: lists.flat(), events, lines, endings });
}
