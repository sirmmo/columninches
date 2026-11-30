// Loads the bank from disk for the tests and tools.
import { readFileSync, existsSync } from 'node:fs';
import { TOPIC_IDS } from '../js/world.js';
import { makeBank } from '../js/rules.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../data/${p}`, import.meta.url), 'utf8'));

export function storyFiles() {
  return TOPIC_IDS.map((t) => [t, new URL(`../data/stories/${t}.json`, import.meta.url)]).filter(([, f]) => existsSync(f));
}

export function loadBank() {
  const stories = storyFiles().flatMap(([, f]) => JSON.parse(readFileSync(f, 'utf8')));
  return makeBank({ stories, events: read('events.json'), lines: read('report.json'), endings: read('endings.json') });
}
