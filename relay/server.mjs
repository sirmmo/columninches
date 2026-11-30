// The Column Inches relay: writes wire stories and endings with a language model on OpenRouter
// (any OpenAI-compatible API), checks them strictly, and hands them to the game in the browser.
//
//   POST /wire     a compact game state -> { stories: [8-12 stories in the bank's shape] }
//   POST /ending   a game's summary     -> { title, paragraphs }
//   GET  /healthz  -> { ok, model, ... }
//
// Only the game's own origins may call it; each IP and the whole service have rate limits, so the
// model costs stay bounded; answers are cached by a hash of the request. Configured by environment
// (see CONFIG below and README.md). Never logs the key or players' requests.
import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import OpenAI from 'openai';
import { GROUP_IDS, PARTY_IDS, FLAG_IDS, TOPIC_IDS } from '../js/world.js';
import { repairWire, repairEnding, WIRE_SCHEMA, ENDING_SCHEMA } from '../js/schema.js';
import { WIRE_SYSTEM, ENDING_SYSTEM, wireUser, endingUser } from './prompts.mjs';

export const DEFAULT_ORIGINS = 'https://ingmmo.com,https://*.builds.wavedashcdn.com,https://*.itch.zone,http://localhost,http://127.0.0.1';

/** The configuration from the environment. */
export function configFromEnv(env = process.env) {
  const num = (k, d) => (env[k] !== undefined && env[k] !== '' && Number.isFinite(Number(env[k])) ? Number(env[k]) : d);
  let key = env.OPENROUTER_API_KEY || '';
  const secret = env.OPENROUTER_KEY_FILE || '/run/secrets/openrouter_key';
  if (existsSync(secret)) key = readFileSync(secret, 'utf8').trim() || key;
  return {
    port: num('PORT', 8080),
    model: env.MODEL || 'anthropic/claude-haiku-5.5',
    baseURL: env.OPENAI_BASE_URL || 'https://openrouter.ai/api/v1',
    apiKey: key,
    origins: (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim()).filter(Boolean),
    perIp: num('RATE_PER_IP', 40),
    window: num('RATE_WINDOW_MS', 3600_000),
    dailyCap: num('DAILY_CAP', 400),
    cacheDir: env.CACHE_DIR || '',
    cacheMax: num('CACHE_MAX', 500),
    timeout: num('UPSTREAM_TIMEOUT_MS', 60_000),
    structured: env.STRUCTURED || 'auto',      // auto | json_schema | prompt
    trustProxy: env.TRUST_PROXY !== '0',
    maxBody: num('MAX_BODY', 16_384),
  };
}

// ---------------------------------------------------------------------------------------------
// Origins

/** Does an Origin header match the allowed list? `https://*.x.com` matches any subdomain; an
 * allowed `http://localhost` or `http://127.0.0.1` matches any port. */
export function originAllowed(origin, allowed) {
  if (!origin || typeof origin !== 'string') return false;
  let u;
  try { u = new URL(origin); } catch { return false; }
  if (u.origin !== origin) return false;
  for (const a of allowed) {
    if (a === origin) return true;
    const m = /^(https?):\/\/\*\.(.+)$/.exec(a);
    if (m && u.protocol === `${m[1]}:` && u.hostname.endsWith(`.${m[2]}`) && !u.port) return true;
    if ((a === 'http://localhost' || a === 'http://127.0.0.1') && u.protocol === 'http:' && u.hostname === new URL(a).hostname) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------
// Requests

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const r2 = (x) => Math.round(Math.max(-1, Math.min(1, x)) * 100) / 100;
const str = (x, max) => (typeof x === 'string' ? x.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, max) : '');
const point = (p) => {
  if (!p || !isNum(p.econ) || !isNum(p.soc)) throw new Error('a line must be {econ, soc}');
  return { econ: r2(p.econ), soc: r2(p.soc) };
};

/** The /wire request, checked and reduced to what the prompt uses (numbers rounded, for the cache). */
export function wireRequest(b) {
  if (!b || typeof b !== 'object') throw new Error('expected a JSON object');
  if (!Number.isInteger(b.day) || b.day < 1 || b.day > 60) throw new Error('day must be 1-60');
  const seed = str(b.seed, 64);
  if (!seed) throw new Error('seed is required');
  const g = b.gov || {};
  if (!['single', 'coalition', 'junta'].includes(g.kind)) throw new Error('gov.kind');
  const parties = Array.isArray(g.parties) ? g.parties.filter((p) => PARTY_IDS.includes(p)).slice(0, 2) : [];
  const groups = {};
  for (const id of GROUP_IDS) {
    const x = b.groups && b.groups[id];
    if (!x || !isNum(x.econ) || !isNum(x.soc)) throw new Error(`groups.${id}`);
    groups[id] = { econ: r2(x.econ), soc: r2(x.soc), mood: r2(isNum(x.mood) ? x.mood : 0) };
  }
  return {
    day: b.day,
    seed,
    paper: str(b.paper, 40) || 'The Lantern',
    gov: { name: str(g.name, 80), kind: g.kind, parties, line: point(g.line) },
    owner: { name: str(b.owner && b.owner.name, 60), line: point(b.owner && b.owner.line) },
    groups,
    flags: (Array.isArray(b.flags) ? b.flags : []).filter((f) => FLAG_IDS.includes(f)).slice(0, 12).sort(),
    recent: (Array.isArray(b.recent) ? b.recent : []).map((x) => str(x, 140)).filter(Boolean).slice(0, 8),
    topics: (Array.isArray(b.topics) ? b.topics : []).filter((t) => TOPIC_IDS.includes(t)).slice(0, 12),
  };
}

/** The /ending request, checked and reduced. */
export function endingRequest(b) {
  if (!b || typeof b !== 'object') throw new Error('expected a JSON object');
  if (!['end', 'fired', 'closed', 'broke'].includes(b.cause)) throw new Error('cause');
  const n = (x, lo, hi) => (isNum(x) ? Math.max(lo, Math.min(hi, Math.round(x * 100) / 100)) : 0);
  return {
    seed: str(b.seed, 64),
    cause: b.cause,
    day: Math.round(n(b.day, 1, 60)),
    paper: str(b.paper, 40),
    owner: str(b.owner, 60),
    gov: str(b.gov, 80),
    govKind: ['single', 'coalition', 'junta'].includes(b.govKind) ? b.govKind : 'single',
    governments: (Array.isArray(b.governments) ? b.governments : []).map((x) => str(x, 80)).filter(Boolean).slice(0, 8),
    cred: n(b.cred, 0, 1),
    conscience: Math.round(n(b.conscience, 0, 100)),
    savings: Math.round(n(b.savings, -10000, 100000)),
    circulation: Math.round(n(b.circulation, 0, 10_000_000)),
    shift: ['none', 'state', 'market', 'liberty', 'order'].includes(b.shift) ? b.shift : 'none',
    paperLean: b.paperLean ? point(b.paperLean) : { econ: 0, soc: 0 },
    headlines: (Array.isArray(b.headlines) ? b.headlines : []).map((x) => str(x, 120)).filter(Boolean).slice(-12),
  };
}

// ---------------------------------------------------------------------------------------------
// Rate limits and the cache

export class Limits {
  constructor({ perIp, window, dailyCap }, now = () => Date.now()) {
    Object.assign(this, { perIp, window, dailyCap, now });
    this.hits = new Map();
    this.day = '';
    this.used = 0;
  }
  /** Seconds to wait if this IP is over its limit, else 0 (and the hit is counted). */
  ip(ip) {
    const t = this.now();
    const list = (this.hits.get(ip) || []).filter((x) => t - x < this.window);
    if (list.length >= this.perIp) {
      this.hits.set(ip, list);
      return Math.max(1, Math.ceil((list[0] + this.window - t) / 1000));
    }
    list.push(t);
    this.hits.set(ip, list);
    if (this.hits.size > 50_000) for (const [k, v] of this.hits) if (!v.some((x) => t - x < this.window)) this.hits.delete(k);
    return 0;
  }
  /** Takes one call to the model from today's allowance; false when it is spent. */
  upstream() {
    const today = new Date(this.now()).toISOString().slice(0, 10);
    if (today !== this.day) { this.day = today; this.used = 0; }
    if (this.used >= this.dailyCap) return false;
    this.used += 1;
    return true;
  }
}

export class Cache {
  constructor(max, dir) {
    this.max = max;
    this.dir = dir;
    this.mem = new Map();
    if (dir) mkdirSync(dir, { recursive: true });
  }
  get(key) {
    if (this.mem.has(key)) {
      const v = this.mem.get(key);
      this.mem.delete(key);
      this.mem.set(key, v);
      return v;
    }
    if (this.dir) {
      const f = join(this.dir, `${key}.json`);
      if (existsSync(f)) {
        try { const v = JSON.parse(readFileSync(f, 'utf8')); this.set(key, v, false); return v; } catch { /* a broken file: ask again */ }
      }
    }
    return undefined;
  }
  set(key, value, persist = true) {
    this.mem.set(key, value);
    while (this.mem.size > this.max) this.mem.delete(this.mem.keys().next().value);
    if (persist && this.dir) { try { writeFileSync(join(this.dir, `${key}.json`), JSON.stringify(value)); } catch { /* memory still has it */ } }
  }
}

// ---------------------------------------------------------------------------------------------
// The model

/** The JSON object in a model's reply (fences and chatter around it are dropped). */
export function parseJson(text) {
  if (typeof text !== 'string') return null;
  const t = text.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  try { return JSON.parse(t); } catch { /* look for the object inside */ }
  const a = t.indexOf('{');
  const b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; }
}

class UpstreamError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function makeModel(cfg, client) {
  const openai = client || new OpenAI({
    baseURL: cfg.baseURL,
    apiKey: cfg.apiKey || 'missing',
    timeout: cfg.timeout,
    maxRetries: 1,
    defaultHeaders: { 'HTTP-Referer': 'https://ingmmo.com/columninches/', 'X-Title': 'Column Inches' },
  });
  const openrouter = /openrouter\.ai/.test(cfg.baseURL);
  let structured = cfg.structured !== 'prompt';     // switched off for good if the model refuses it
  return {
    get structured() { return structured; },
    async ask({ system, user, schema, name, maxTokens, seed }) {
      const base = {
        model: cfg.model,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        max_tokens: maxTokens,
        temperature: 0.9,
        seed,
      };
      const call = async (withSchema) => {
        const body = { ...base };
        if (withSchema) {
          body.response_format = { type: 'json_schema', json_schema: { name, strict: true, schema } };
          if (openrouter) body.provider = { require_parameters: true };
        } else {
          body.messages = [base.messages[0], { role: 'user', content: `${user}\n\nReply with one JSON object only, no prose, following this JSON schema:\n${JSON.stringify(schema)}` }];
        }
        const res = await openai.chat.completions.create(body, { timeout: cfg.timeout });
        return res && res.choices && res.choices[0] && res.choices[0].message ? res.choices[0].message.content : null;
      };
      try {
        return await call(structured);
      } catch (e) {
        const status = e && e.status;
        // The model (or every provider for it) does not do structured output: ask in the prompt.
        if (structured && cfg.structured === 'auto' && [400, 404, 422].includes(status)) {
          structured = false;
          return call(false);
        }
        if (e && (e.name === 'APIConnectionTimeoutError' || /timed? ?out/i.test(String(e.message)))) throw new UpstreamError(504, 'the model took too long');
        throw new UpstreamError(502, `the model failed${status ? ` (${status})` : ''}`);
      }
    },
  };
}

const seedNum = (s) => parseInt(createHash('sha256').update(s).digest('hex').slice(0, 8), 16) % 2_000_000_000;

// ---------------------------------------------------------------------------------------------
// The server

export function createRelay(cfg, { client, now } = {}) {
  const limits = new Limits(cfg, now);
  const cache = new Cache(cfg.cacheMax, cfg.cacheDir);
  const model = makeModel(cfg, client);
  const inflight = new Map();
  const stats = { wire: 0, ending: 0, cached: 0, rejected: 0 };

  async function answer(kind, req) {
    const key = createHash('sha256').update(`${kind}\n${cfg.model}\n${JSON.stringify(req)}`).digest('hex');
    const hit = cache.get(key);
    if (hit) { stats.cached += 1; return hit; }
    if (inflight.has(key)) return inflight.get(key);
    const job = (async () => {
      if (!limits.upstream()) throw new UpstreamError(429, 'the daily allowance is spent');
      let result = null;
      if (kind === 'wire') {
        const text = await model.ask({ system: WIRE_SYSTEM, user: wireUser(req), schema: WIRE_SCHEMA, name: 'wire', maxTokens: 9000, seed: seedNum(`${req.seed}:${req.day}`) });
        const stories = repairWire(parseJson(text), req.day);
        if (stories) result = { stories };
      } else {
        const text = await model.ask({ system: ENDING_SYSTEM, user: endingUser(req), schema: ENDING_SCHEMA, name: 'ending', maxTokens: 1500, seed: seedNum(`${req.seed}:end`) });
        result = repairEnding(parseJson(text));
      }
      if (!result) { stats.rejected += 1; throw new UpstreamError(502, 'the model gave an answer that does not fit'); }
      stats[kind] += 1;
      cache.set(key, result);
      return result;
    })();
    inflight.set(key, job);
    try { return await job; } finally { inflight.delete(key); }
  }

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    const allowed = originAllowed(origin, cfg.origins);
    const send = (status, body, extra = {}) => {
      const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'Origin', ...extra };
      if (allowed) headers['access-control-allow-origin'] = origin;
      res.writeHead(status, headers);
      res.end(body === null ? '' : JSON.stringify(body));
    };
    const url = new URL(req.url, 'http://relay');
    if (req.method === 'GET' && url.pathname === '/healthz') {
      return send(200, { ok: true, model: cfg.model, structured: model.structured, key: !!cfg.apiKey, today: limits.used, cap: cfg.dailyCap, ...stats });
    }
    if (url.pathname !== '/wire' && url.pathname !== '/ending') return send(404, { error: 'not found' });
    if (!allowed) return send(403, { error: 'origin not allowed' });
    if (req.method === 'OPTIONS') {
      return send(204, null, { 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' });
    }
    if (req.method !== 'POST') return send(405, { error: 'POST only' }, { allow: 'POST, OPTIONS' });
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    const ip = (cfg.trustProxy && fwd.length ? fwd[fwd.length - 1] : req.socket.remoteAddress) || 'unknown';
    const wait = limits.ip(ip);
    if (wait) return send(429, { error: 'too many requests' }, { 'retry-after': String(wait) });
    let body;
    try {
      body = JSON.parse(await readBody(req, cfg.maxBody));
    } catch (e) {
      return send(e.status || 400, { error: e.status ? e.message : 'bad JSON' });
    }
    let parsed;
    try {
      parsed = url.pathname === '/wire' ? wireRequest(body) : endingRequest(body);
    } catch (e) {
      return send(400, { error: `bad request: ${e.message}` });
    }
    try {
      const out = await answer(url.pathname.slice(1), parsed);
      return send(200, out);
    } catch (e) {
      const status = e instanceof UpstreamError ? e.status : 500;
      return send(status, { error: e instanceof UpstreamError ? e.message : 'internal error' }, status === 429 ? { 'retry-after': '3600' } : {});
    }
  });
  server.requestTimeout = cfg.timeout + 15_000;
  server.headersTimeout = 15_000;
  return server;
}

function readBody(req, max) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let over = false;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > max) over = true;   // keep reading (and dropping) so the answer still gets through
      else chunks.push(c);
    });
    req.on('end', () => {
      if (!over) return resolve(Buffer.concat(chunks).toString('utf8'));
      const e = new Error('request too large');
      e.status = 413;
      return reject(e);
    });
    req.on('error', reject);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const cfg = configFromEnv();
  if (!cfg.apiKey) console.warn('No API key (the secret openrouter_key or OPENROUTER_API_KEY): every request will fail upstream.');
  createRelay(cfg).listen(cfg.port, () => console.log(`relay on :${cfg.port}, model ${cfg.model}, ${cfg.baseURL}`));
  for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => process.exit(0));
}
