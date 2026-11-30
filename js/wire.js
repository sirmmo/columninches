// The live wire: stories and endings written by a language model, through the relay on the
// author's server (relay/). The relay URL is https://columninches.fantasymaps.org, or ?relay=<url>
// (?relay=off for the archive only). Whatever comes back is checked again here (js/schema.js);
// anything late, refused or malformed is dropped and the game uses the bank, silently.
import { repairWire, repairEnding } from './schema.js';

const DEFAULT = 'https://columninches.fantasymaps.org';

export function relayUrl(search = typeof location !== 'undefined' ? location.search : '') {
  const q = new URLSearchParams(search).get('relay');
  if (q === null) return DEFAULT;
  if (q === '' || q === 'off' || q === 'none') return null;
  return q.replace(/\/+$/, '');
}

async function post(base, path, body, timeout) {
  if (!base || typeof fetch !== 'function') return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(`${base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** A day's live wire for a compact state (rules.compact), or null. */
export async function fetchWire(base, compactState, timeout = 60000) {
  const raw = await post(base, '/wire', compactState, timeout);
  return raw ? repairWire(raw, compactState.day) : null;
}

/** A live ending for a game's summary, or null. */
export async function fetchEnding(base, summary, timeout = 15000) {
  const raw = await post(base, '/ending', summary, timeout);
  return raw ? repairEnding(raw) : null;
}

/** Resolves to the promise's value, or to `fallback` after `ms`. */
export function within(promise, ms, fallback = null) {
  return Promise.race([promise, new Promise((r) => setTimeout(() => r(fallback), ms))]);
}
