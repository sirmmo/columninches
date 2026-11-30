# Column Inches

A newspaper game for the browser. You are the night editor of a morning paper in Ardesca, a small,
argumentative and entirely fictional country. Every night the wire brings 8 to 12 stories; you choose
which go on the front page, how big, and how each one is told. Every slant moves somebody. Every lie
costs a little of the trust that makes the moving possible.

The owner wants the paper on their line. The government wants less criticism. The readers want the
truth, mostly. Thirty editions; elections on days 10, 20 and 30.

The stories come from a hand-written archive of 264, or, when the game's relay answers, are written
for that day's state of the country by a language model.

Column Inches is inspired by Lucas Pope's [The Republia Times](https://dukope.com/) (2012), the
short game in which you edit a state newspaper's front page under the government's eye. It is its
own game, with its own country and rules; what it adds is the news written by a language model for
the day's state of the country, and an owner and a government whose politics move.

**Play:** https://ingmmo.com/columninches/ (the archive works anywhere; the live wire answers the
game's own sites).

## Install it

Column Inches installs as an app, in its own window with its own icon: in Chrome or Edge (Android,
Windows, macOS, Linux) choose *Install the app* on the title screen or in the newsroom menu, or the
browser's install icon; on an iPhone or iPad, open it in Safari and tap Share › Add to Home Screen.
Once it has loaded it plays offline, all of it, with the wire from the archive. A new version is
picked up on the next start with a connection.

## How to play

1. **Read the wire.** Each story has a topic, an importance (●●●○○) and the reader groups who care.
2. **Lay out the front page.** One lead, two columns, four briefs. Drag a story into a slot (or tap
   the story, then tap the slot). Drag it to another slot to move it, or back to the wire to drop it.
   You need not use everything.
3. **Choose the slant.** Tap a placed story: each version has its own headline and lede, a stamp for
   how far it bends the facts (*Faithful*, *Framed*, *Misleading*, *Fiction*), whether it flatters
   or attacks the government, and a small compass showing where it sits against the owner's line
   (diamond) and the government's (square). Under a censor, the harshest slants are struck out.
4. **Print.** Below the page, a forecast says how the owner, the ministry and your credibility will
   take it. The morning-after report tells you what happened, and what happened overnight.

The save is kept in the browser. *Download the save* (menu or end screen) gives a small JSON file,
the seed and the log of your choices, which *Options › Load a saved game* replays exactly.
`?seed=<anything>` starts a given country; `?relay=off` uses only the archive.

## The politics model

Two axes, each from −1 to 1: **economy** (the state ↔ the market) and **society** (liberty ↔ order).
Everything that has a politics, the reader groups, the parties, the owner, the government and each
slant, is a point on that map. The map in the newsroom shows the groups moving (with their recent
path), the share of each that reads your paper (the inked wedge), their mood toward the government
(green or red ring), the owner's line, the government's line and where today's page sits.

**Reader groups** (households, in thousands, and where they start): dockworkers 15 (−0.5, 0.05),
students 11 (−0.45, −0.55), shopkeepers 13 (0.5, 0), farmers & fishers 12 (0.15, 0.55),
pensioners 16 (0.05, 0.35), officials 9 (0.3, 0.3), clerks & brokers 10 (0.65, −0.35), nurses &
teachers 14 (−0.4, −0.2). Each follows four topics.

**Parties**: Commonweal (state, liberty), Hearth (state, order), Free Exchange (market, liberty),
Steadfast (market, order). None is right; each gets fair and unfair coverage in the stories.

**The page.** Slots weigh 1 (lead), 0.6 (each column) and 0.25 (each brief).

**An edition's effects** (all in `js/rules.js`, `RULES`):

- **Circulation.** Each group's readership share moves 40% of the way toward a target:
  `(0.12 + 0.55 × interest + 0.15 × agreement − dullness − missed) × (0.45 + 0.55 × credibility)`.
  Interest is the slot weight × importance of the stories, full for topics the group follows or
  stories about it (×1.3 for both), 0.35 otherwise. Agreement is how near the slants sit to the
  group. Dullness: no lead (0.15), the same lead topic as yesterday (0.05), a topic three times or
  more, empty slots (0.03 each), a page of trivia. Leaving out an importance-5 story costs 0.04 with
  the groups that care.
- **Credibility** (starts at 70): each slant costs `weight × 0.1 × (spin − 0.1)^1.5`, so framing is
  cheap and fiction dear; each straight story (spin ≤ 0.1) earns `weight × 0.02 × (1.1 − credibility)`;
  a missed big story costs 1. Low credibility means fewer readers and less influence.
- **Opinion.** Each placed slant pulls each group toward where it sits, by
  `0.1 × weight × credibility × exposure × strength`, where exposure grows with the group's
  readership (halved for topics it ignores) and strength is how far the slant is from the centre
  (straight reporting moves nobody). Slants for or against the government also shift each group's
  mood toward it. Groups drift 1% a day back home, with a little noise; events push them too.
- **The owner** (favour 0-100, starts at 60) gains `14 × (0.4 − distance)` averaged over the page's
  slants and their weights, plus up to ±4 for rising or falling sales; an empty lead costs 5.
  Favour under 35: a warning; under 20 (two days later): a final warning and 20 crowns docked;
  under 8 (two days later): fired. If your credibility is at least 40, a rival paper hires you,
  with its own owner and line; otherwise the game ends. Favour back above 55 clears the warnings;
  above 85, the odd 25-crown bonus. The owner's line drifts 6% a day toward their interests (which
  events move), and changes outright when the paper is **sold** (from day 7, 5% a day, 12% when
  sales are under 15,000; twice at most). A rival may also **offer** you a job (4% a day, twice
  at most): a choice for the morning.
- **The government** (pressure 0-100) adds `6 × Σ weight × criticism × (0.6 + importance/10)`,
  scaled by its tolerance (0.5 for a government of liberty up to 1.55 for one of order; ×1.5 for a
  junta, ×1.3 under a decree), less 2 per unit of praise and 2 a day. One step a night as it
  crosses 20, 40, 55, 70 and 90: a call from the ministry, a formal warning, a fine (the owner
  docks 15 crowns from you and cools by 10), a **censor** in the newsroom (slants with
  gov ≤ −0.4 are struck out), and the **presses stopped** (the game ends). A government of liberty
  (society < −0.2) stops at the fine; a centrist one (< 0.2) at the censor. Pressure 12 below a
  step takes it back down; a new government brings it to 40%.
- **Elections** on days 10, 20 and 30, with a three-day campaign. Each group splits its vote by
  closeness to each party (`exp(−d²/0.22)`), the government's parties weighted by
  `exp(0.9 × mood)`. A party with 45% governs alone; otherwise with the nearest party that makes a
  majority, at the vote-weighted mean of their positions. Between elections: **coalition crises**
  (3-7% a day; half end in a snap election three days on), **reshuffles** (3%, the line moves a
  little), **emergency decrees** (a government of order facing strikes, protests or border
  trouble, 12%), and, rarely, a **coup** when the country's mean opinion passes 0.3 toward order
  under a government of order (6% a day, more in a crisis): the National Directorate governs,
  elections are suspended.
- **You.** Savings start at 120 crowns; the salary leaves 4 a day after the rent, less any rise.
  Conscience (starts at 70) falls by `8 × weight × (spin − 0.15)` and rises with straight reporting
  of big stories. Running out of money ends the game.
- **Events.** 33 world events (strikes, protests, storms, floods, a drought, a slump, a boom,
  trouble on the border, scandals, the Lisle festival, the cup final, a fever, the owner's new
  interests, family matters, prizes, lawyers' letters…) set flags that bring their own stories to
  the wire.
- **The end.** After 30 editions, or when you are fired, broke, or the presses are stopped. The
  ending reflects what the country became (who governs, which way opinion moved), where the paper
  stands and how far it is believed, and your savings and conscience; written by the model when the
  relay answers, else from the archive.

The rules are pure functions over a JSON state, and all randomness comes from a seeded generator
kept in the state, so a game replays exactly from its seed and its log; live stories are recorded in
the log as they arrive. `node tools/balance.mjs` plays a few hundred games with simple strategies
(straight, the owner's line, the government's, the opposition's...) to tune the numbers.

## The bank

`data/stories/<topic>.json`: 264 stories, 22 in each of 12 topics (politics, economy, labour,
crime & courts, health, culture, sport, weather, abroad, scandal, human interest, land & sea), with
1,109 slants. Each has an importance, the facts, the actors, the groups who care and 3-5 slants;
each slant a headline, a lede, a spin, where it sits on the map (or "with the government") and how
it treats the government. About a third have conditions: the government's line (a privatisation
only under a market government), the owner's line, the day, or flags set by events (an election
campaign, a strike, a censor, a junta, a sale of the paper...). `data/events.json` holds the events,
`data/report.json` the morning-after lines and `data/endings.json` the endings.
`node tools/check-bank.mjs` checks it all, as the tests do.

## The live wire: the relay

`relay/` is a small Node 22 service (`relay/server.mjs`) that asks a language model, through
OpenRouter's OpenAI-compatible API (the `openai` package), for the next day's wire and for endings.

- `POST /wire` takes a compact state (day, seed, the government and its line, the owner and theirs,
  each group's position and mood, what is happening, recent headlines and events, topics used
  lately) and returns `{ stories: [...] }`: 8-12 stories in exactly the bank's shape.
- `POST /ending` takes the game's summary and returns `{ title, paragraphs }`.
- `GET /healthz`: the model, whether structured output is on, today's count of model calls.

The game asks for tomorrow's wire in the background while you lay out today's (and again, if an
election or a coup changed the government overnight). When you move on it waits at most three
seconds, then uses the archive, silently; the wire's stamp says *live* or *archive*.

**Trust.**
- The prompts (`relay/prompts.mjs`) keep everything fictional, even-handed, non-defamatory and
  suitable for a general audience. Answers are requested with a strict JSON schema
  (`response_format: json_schema`, with OpenRouter told to route only to providers that support
  it); if the model refuses that, the relay asks for JSON in the prompt instead.
- Either way, every answer is parsed and repaired (`js/schema.js`): numbers are clamped, text
  trimmed, unknown groups, parties and placeholders and real-world names dropped, bad slants and
  stories removed. A wire with fewer than 8 good stories is rejected (502), never passed on. The
  game checks again.
- Only the game's origins may call it: `https://ingmmo.com`, `https://*.builds.wavedashcdn.com`
  (Wavedash), `https://*.itch.zone` (itch.io), and `http://localhost` / `http://127.0.0.1` on any
  port for tests. CORS answers echo only those.

**Cost limits** (environment, see `deploy/stack.yml`):

| Variable | Default | |
|---|---|---|
| `MODEL` | `anthropic/claude-haiku-5.5` | any OpenRouter model id |
| `RATE_PER_IP` / `RATE_WINDOW_MS` | 40 / 1 hour | requests per IP (a whole game is about 31) |
| `DAILY_CAP` | 400 | calls to the model per UTC day, for everyone |
| `UPSTREAM_TIMEOUT_MS` | 60000 | per call |
| `CACHE_DIR` / `CACHE_MAX` | none / 500 | answers cached by a hash of the request, in memory and on a volume |
| `ALLOWED_ORIGINS` | as above | comma-separated |
| `MAX_BODY` | 16384 | bytes |

A wire is about 3,000 tokens in and 6,000-8,000 out; multiply by your model's price on OpenRouter to
size `DAILY_CAP`. The same seed and state (rounded) reuse the cached answer.

**Deploying** on a single-node Docker Swarm with Traefik (network `traefik-public`, certresolver
`basic`):

```sh
printf %s 'sk-or-v1-…' | docker secret create openrouter_key -
sh tools/deploy-relay.sh      # builds relay/Dockerfile, deploys deploy/stack.yml as the stack "columninches"
curl https://columninches.fantasymaps.org/healthz
```

The key is read from the secret file `/run/secrets/openrouter_key` (or `OPENROUTER_API_KEY` when
run by hand). Locally, against a mock of the model's API:

```sh
node relay/test/mock-upstream.mjs 8831 &
(cd relay && npm install && PORT=8832 OPENAI_BASE_URL=http://127.0.0.1:8831 OPENROUTER_API_KEY=x node server.mjs) &
python3 -m http.server 8000      # then open http://127.0.0.1:8000/?relay=http://127.0.0.1:8832
```

## Development

Plain HTML, CSS and JavaScript modules, no build step.

```sh
npm test                       # the rules, the bank, the game's side of the wire (node --test)
cd relay && npm ci && npm test # the relay against the mock upstream
node tools/check-bank.mjs      # the bank, with counts
node tools/balance.mjs 40      # strategies played many times
```

- `js/rules.js` the rules; `js/world.js` the country; `js/schema.js` the story shape, its checks and
  repairs, and the JSON schemas the model is given; `js/rng.js` the seeded generator; `js/text.js`
  placeholders; `js/main.js` the newsroom; `js/map.js` the opinion map; `js/wire.js` the relay
  client; `js/install.js` the app install; `js/wavedash.js` the Wavedash hook.
- `tools/wavedash.sh` and `tools/itch.sh` build the Wavedash and itch.io uploads (without `sw.js`;
  the game id for Wavedash is `game_id` in `wavedash.toml` or `WAVEDASH_GAME_ID_COLUMNINCHES`; the
  itch.io page is `sirmmo/columninches`). The GitHub Actions workflows test, deploy to Pages
  (stamping `sw.js` with the commit), and upload to Wavedash and itch.io by hand.

## Credits

Inspired by Lucas Pope's The Republia Times (2012).

Design, code and the archive's stories: Marco Montanari, with Claude (Anthropic). Live stories are
written by the model configured on the relay.

Fonts, under the SIL Open Font License (texts in `fonts/`): Newsreader by Production Type,
UnifrakturMaguntia by j. 'mach' wust, Courier Prime by Alan Dague-Greene for Quote-Unquote Apps.

Code: GPL-3.0-or-later (see `LICENSE`).
