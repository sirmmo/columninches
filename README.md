# Column Inches

A newspaper game for the browser. You are the night editor of a morning paper in Ardesca, a small,
argumentative and entirely fictional country. Every night the wire brings 8 to 12 stories; you choose
which go on the front page, how big, and how each one is told. Every slant moves somebody. Every lie
costs a little of the trust that makes the moving possible.

The owner wants the paper on their line. The government wants less criticism. The readers want the
truth, mostly. Thirty editions; elections on days 10, 20 and 30. Each morning you may send a reporter
anywhere in the country for a story nobody else has. Or play together: rival papers in the same
streets, on one device or online.

The stories come from a hand-written archive of 264, or are written for that day's state of the
country by a language model: through your own OpenRouter account if you connect it, else through
the game's relay.

Column Inches is built on [OpenColumns](https://ingmmo.com/opencolumns/), an engine for games about
editing the news under pressure, where everything is configured and measured
([sirmmo/opencolumns](https://github.com/sirmmo/opencolumns)). This repository holds what is Column
Inches' own: its world and its numbers (`game/`), its stories, its newsroom and its look.

Column Inches is inspired by Lucas Pope's [The Republia Times](https://dukope.com/) (2012), the
short game in which you edit a state newspaper's front page under the government's eye. It is its
own game, with its own country and rules; what it adds is the news written by a language model for
the day's state of the country, and an owner and a government whose politics move.

**Play:** https://ingmmo.com/columninches/ (the archive works anywhere; live news with your own
OpenRouter account works anywhere too; the relay answers the game's own sites).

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

Before the page, each morning: **send your reporter** (below).

## Reporters and the map of Ardesca

Beside the page, *The map of Ardesca* (the *Ardesca* tab on a phone) shows the eight regions, drawn
as a survey map: what you have seen today, what you saw days ago (hatched, with its age), your home
town, unrest, the papers' home towns. A region opens its page.

- **One reporter a morning.** Send them to any region: the trip comes back at once with that
  region's story, on your wire, marked *Exclusive*. From `game/stories/local.json` (five stories
  from each region, 40 in all), or written for that region by the model when live news is on.
- **An exclusive sells better**: its interest counts 1.4 times wherever the paper is read, and 2.4
  times in its own region (in the one-paper game, for each reader group by the share of it that lives
  there). If a rival's reporter went to the same region that day, the story is *Shared*: the same
  story for both, and its bonus is 0.4 of that.
- **The region's page** shows what the reporter saw: each group living there, how it leans and its
  mood toward the government, unrest and what the town is following (in the regional model), and the
  papers sold there with their copies there and what they led with. A region you have not visited
  since yesterday shows your last numbers, greyed, with their age ("as seen 4 days ago"); your home
  region is always up to date.
- **Leaks.** One trip in five (more where there is unrest, in the regional model that playing
  together uses) a source offers documents nobody else has:
  pay 15 crowns, take them as a favour owed (5 of conscience), or leave them. Three in ten are false;
  a false one printed is found out that night: 7 points of credibility and 4 of conscience. (These are
  in `game/reporters.col` and `params.toml`.)

The one-paper game is the released game: local stories reach its wire only with a reporter, so a game
in which you never send one plays exactly as before, and old saves replay the same.

## Playing together

*Play together* on the title screen. Four papers can play, each with its own masthead, owner, line,
home and regions, each a person's or the computer's:

| Paper | Printed in | Owner | Sold in |
|---|---|---|---|
| The Lantern | Port Selden | Cornelius Pell, shipping and property | Port Selden, Saltreach, Hallow Vale, Oldwater, the Marrows |
| The Clarion | Kessick | the Clarion Mutual, a readers' mutual | Kessick, Port Selden, Oldwater, Saltreach, the Marrows |
| The Courier | Lisle | the Dunmore Trust, a charitable trust | Lisle, Fennick, Port Selden, Oldwater |
| The Ledger | Fennick | Fennick Partners, an investment house | Fennick, Port Selden, the Marrows, Lisle |

(The Tidings stays free: rivals' offers and hires come from a paper nobody plays.) Choose who edits
each (you, a person, the computer, or nobody), the length (10, 20 or 30 days), how the winner is
decided and the seed. The game uses the regional model: each region is a market of its own, a paper
finds readers only where it is sold, and where several are sold the readers who would take them all
are shared out. Elections are decided by everyone's pages together.

- **A day.** Each editor reads their own morning-after report and **the other papers**: the rivals'
  front pages as printed that morning, with their exclusives, leaks and how far each story was
  spun (their sales and owners stay private). Then the reporter, then the page.
- **On this device.** A *Pass to the editor of…* curtain in the paper's colour comes down between
  editors; when the last is done, every paper is printed, the night falls, and the first editor's
  curtain comes down for the next morning. The game saves itself (`columninches.together` in
  `localStorage`); *Continue together* on the title screen goes back to it. With live news on, the
  wire is written for every paper.
- **Online.** *Open an online room* gives a code and an invite link (`?join=CODE`); friends sit at
  the papers you left for a person, the computer takes the rest. Pace: no time limit, or 3, 5 or 10
  minutes a day. Everyone lays out at once; the day ends when everyone has sent their page to press,
  or when the clock runs out (an unfinished page goes out as it stands; an editor who has lost the
  line does not hold the day up). A reload, or a line that comes back, rebuilds the game from the
  room's log, half-made page and all. After each day every browser sends a fingerprint of its game,
  and the server has everyone replay it if they differ.
- **The live wire online.** The host's browser, if the host has connected OpenRouter, writes each next
  day's wire for every paper (and a local story from every region, for the reporters), puts it in the
  relay's story store and shares its key with the room; every browser fetches the same stories. Without
  a key, or if the store cannot be reached, the game plays from the archive, which deals identically
  everywhere (a day's wire is live only if its key reached the room before the day began).
- **The winner**: most readers (copies over the whole game), most believed (credibility through the
  game, less for a paper that closed early), the country nearest your owner's line (how far opinion
  moved toward it: 50 if it did not move), or a mix of the three, weighed alike. The end screen ranks
  the papers.
- **Computer papers** lay out with the simulator's `partisan`, `balanced` or `straight` strategies,
  send their reporters where they sell and have looked least lately, and answer their choices; every
  browser computes the same pages.

Online games go through the Lilienstern game server (`wss://lilienstern.fantasymaps.org/ws`;
`?server=ws://…/ws` uses another, for tests). If it can't be reached, the page says so, and playing
together on one device still works, offline too. Playing together earns no achievements.

The save is kept in the browser. *Download the save* (menu or end screen) gives a small JSON file,
the seed and the log of your choices, which *Options › Load a saved game* replays exactly.
`?seed=<anything>` starts a given country; `?relay=off` leaves the relay out.

## Achievements

Fifteen achievements (two of them secret) and five stats, listed in `achievements.json`; the
newsroom's menu and the title screen open the list, and an unlock shows a clipping in the corner.
They are kept and reported by [openachievements](https://ingmmo.com/openachievements/)
(`vendor/openachievements/`, its browser host and WebAssembly core): saved in this browser
(`localStorage`, `openachievements:columninches`), sent to Wavedash when the game runs there, and,
if the player opts in from the list with an email (hashed in the browser, never stored), pinned as
badges on their wall at [Badge Collector](https://badgecollector.org) (client `columninches`).

| Achievement | When |
|---|---|
| Hot Off the Press | the first edition printed (stat `editions_printed` ≥ 1) |
| Thirty Mornings | the 30th edition of a month printed |
| Just the Facts | an edition with all seven slots filled, every story straight (spin ≤ 0.1) |
| On the Eve of the Poll | the same, printed on the night of an election (or a snap election) |
| Paper of Record | credibility above 90 after an edition |
| On Every Breakfast Table | 45,000 copies in a morning (stat `best_circulation`) |
| Passed by the Censor | a censor in the newsroom before an edition, gone after it, and you still at your desk |
| The Paper Endorses | an election won by the party nearest your pages' mean lean over the campaign (the last three editions up to election night), if they leaned at all (≥ 0.12 from the centre): it leads the new government |
| Kingmaker | an election changes the government; run again without noise on the groups' positions when the old government took office, it would have stayed; and your pages over its term leaned nearer the new government than the old |
| Under New Management | the paper sold, and five editions later you still edit it |
| Poached | hired by a rival: an offer accepted, or the sack with a rival taking you on |
| Stop the Presses | the ministry stops the presses |
| Live on the Wire | an edition printed from a live wire (your OpenRouter account or the relay) |
| The Directorate (secret) | a coup on the night of one of your editions |
| Clear Your Desk (secret) | the sack by day 7 (the warnings come two days apart, so day 6 is the earliest) |

Stats: editions printed, stories told straight, stories given a slant, best circulation, elections
covered. They count across games.

`js/achievements.js` decides what to report. The newsroom runs each print and each morning through
it (`printed`, `morning`); during those it listens to the engine's events (`on('election')`,
`'government'`, `'event'`, `'decision'`, `'over'`) and compares the state before and after. Outside
them it ignores the engine, so a game replayed from a save, the simulator and the tests earn
nothing; it never changes the rules' results (its only note, a sale's day, is kept in `st.ach`, which
the engine never reads), and if reporting fails the game goes on. `tests/achievements.test.mjs`
checks that, with a fake in place of the library.

The icons (`icons/achievements/*.png`, 256 × 256) are ink stamps on newsprint, drawn as SVG in
`art/achievements/icons.mjs` and rendered with `tools/render-art.mjs` (Playwright), which also
writes the same stamps as Badge Collector's badge art (`art/badges/`). To add an achievement: add it
to `achievements.json` (with `stat` and `threshold` for a count), unlock it in `js/achievements.js`,
draw its icon, then `openachievements check achievements.json`; for Wavedash,
`openachievements wavedash achievements.json` writes the Developer Portal's import, and
`openachievements badgecollector …` the badges for Badge Collector.

## Live news with your own OpenRouter account

*Live news: connect OpenRouter* (title screen, or the newsroom's menu) signs you in to
[OpenRouter](https://openrouter.ai) in a small window and makes a key for Column Inches, with a
credit limit of 1 dollar and an expiry of 30 days already filled in (change them there). From
then on each day's wire is written by the model you pick, from your account: you pay OpenRouter
directly, and the menu shows about what a day of play costs with each model (from OpenRouter's
public prices). The key is kept in the tab's memory only, never stored: after a reload, *Reconnect
OpenRouter* is one click. *Disconnect* forgets it; to cancel it for good, revoke it at
https://openrouter.ai/settings/keys.

The wire's stamp says where today's stories came from: *live · your OpenRouter*, *live · relay*
or *archive*. If OpenRouter refuses (no credit, a bad key, too many requests), a short line says
so and the day's wire comes from the relay or the archive.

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

**An edition's effects** (the numbers are in `game/params.toml`; the engine's built-in rules take
them through `game/game.toml`, and the night, the owner's and the government's reactions,
elections, crises, sales and world events, is in `game/owner.col`, `game/government.col` and
`game/world.col`):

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
the log as they arrive. `npm run simulate` (OpenColumns' simulator) plays many games with simple
strategies (straight, the owner's line, the government's, the opposition's...) to tune the numbers;
`npm run simulate -- --set reach_rate=0.5` tries a change without editing anything.

**Two models of Ardesca.** `game/classic.toml` (the default, `model = "classic"` in
`params.toml`) is the game as released: one country-wide market. `game/regional.toml` makes each
of the eight regions (Port Selden, Kessick, Hallow Vale, Lisle, Saltreach, the Marrows, Fennick,
Oldwater) a market of its own, with opinion and moods as GlassBox maps that spread between
neighbouring regions and unrest that builds where moods sour; try it with
`npm run simulate -- --set model=regional`. Playing together uses it, where each paper's regions
matter: `npm run simulate -- --set model=regional --papers lantern,clarion,courier,ledger --reporters
--match partisan:balanced:straight:owner` (the results are in OpenColumns' documentation, Measuring).

## The game folder and the archive

`game/` is an OpenColumns game folder: `game.toml` (the country, its axes, reader groups, regions,
parties, owners, papers, the front page's slots and flags; each region's outline and the coast,
for the map of Ardesca), `params.toml` (every number), the night in `.col` scripts (`reporters.col`:
sources and their leaks), `country.gbx` (GlassBox rules), and the content. `npm run check` loads it and
lists what it declares, or every problem with its file and line.

`game/stories/<topic>.json`: 264 stories, 22 in each of 12 topics (politics, economy, labour,
crime & courts, health, culture, sport, weather, abroad, scandal, human interest, land & sea), with
1,109 slants. Each has an importance, the facts, the actors, the groups who care and 3-5 slants;
each slant a headline, a lede, a spin, where it sits on the map (or "with the government") and how
it treats the government. About a third have conditions: the government's line (a privatisation
only under a market government), the owner's line, the day, or flags set by events (an election
campaign, a strike, a censor, a junta, a sale of the paper...). `game/events.json` holds the events'
titles and texts (what they do is in the `.col` scripts), `game/report.json` the morning-after lines
and `game/endings.json` the endings. The engine checks it all when it loads the game, as the tests do.

`game/stories/local.json`: 40 local stories, five from each region (`"when": { "regions": [...] }`),
each set there with local people and stakes, a straight slant and slanted ones for and against the
government and toward every side of the map: what a reporter brings back.

## The relay

The relay is OpenColumns' relay (`vendor/opencolumns/relay/server.mjs`), run with this game folder,
a small Node 22 service. It has two jobs:

- **The story store** for games played online: `POST /store` takes a day's wires (checked against the
  game's story rules, at most 384 kB) and returns their SHA-256; `GET /wire/<key>` gives them back. It
  needs no key, and runs as it is deployed now: **store only**, without the game's own key.
- **Live news with the game's own key**, optional now that players can bring their own: with the
  secret `openrouter_key` it asks a language model, through OpenRouter's OpenAI-compatible API (the
  `openai` package), for the next day's wire, local stories and endings. It builds the same prompts as
  the game does with the player's key (from `game/game.toml`'s world and its `[relay]` voice), word for
  word the prompts of the relay before the split. Without the key these answer 503.

- `POST /wire` takes a compact state (day, seed, the government and its line, the owner and theirs,
  each group's position and mood, what is happening, recent headlines and events, topics used
  lately) and returns `{ stories: [...] }`: 8-12 stories in exactly the bank's shape.
- `POST /local` takes the same and `regions`, and returns one local story from each.
- `POST /ending` takes the game's summary and returns `{ title, paragraphs }`.
- `POST /store`, `GET /wire/<key>`: the story store.
- `GET /healthz`: the model (none without a key), whether it has a key, the store, today's count of
  model calls.

The game asks for tomorrow's wire in the background while you lay out today's (and again, if an
election or a coup changed the government overnight), from your OpenRouter account if connected,
else from the relay. When you move on it waits at most three seconds, then uses the archive,
silently; the wire's stamp says which.

**Trust.**
- The prompts (`game/game.toml`'s `[relay]`, built by `vendor/opencolumns/src/prompts.js`) keep everything fictional, even-handed, non-defamatory and
  suitable for a general audience. Answers are requested with a strict JSON schema
  (`response_format: json_schema`, with OpenRouter told to route only to providers that support
  it); if the model refuses that, the relay asks for JSON in the prompt instead.
- Either way, every answer is parsed and repaired (the engine's `src/story.js`): numbers are clamped, text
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
| `STORE_DIR` / `STORE_MAX` | none / 2000 | the story store's volume, and wires kept in memory |
| `STORE_BODY` / `STORE_PER_IP` / `FETCH_PER_IP` | 393216 / 120 / 1200 | a stored wire's size; stores and fetches per IP per window |

A wire is about 3,000 tokens in and 6,000-8,000 out; multiply by your model's price on OpenRouter to
size `DAILY_CAP`. The same seed and state (rounded) reuse the cached answer.

**Deploying** on a single-node Docker Swarm with Traefik (network `traefik-public`, certresolver
`basic`):

```sh
sh tools/deploy-relay.sh      # builds relay/Dockerfile (the engine's relay + game/), deploys deploy/stack.yml
                              # as the stack "columninches": the store only, no key needed
curl https://columninches.fantasymaps.org/healthz      # "key": false, "store": true

# Later, with the game's own key (deploy/stack.keyed.yml on top):
printf %s 'sk-or-v1-…' | docker secret create openrouter_key -
RELAY_KEYED=1 sh tools/deploy-relay.sh
```

The key is read from the secret file `/run/secrets/openrouter_key` (or `OPENROUTER_API_KEY` when
run by hand); stored wires and cached answers live in the stack's `cache` volume (`/data/store`,
`/data/cache`). Locally, against a mock of the model's API:

```sh
node vendor/opencolumns/relay/test/mock-upstream.mjs 8831 game &
(cd vendor/opencolumns/relay && npm ci && PORT=8832 GAME_DIR=../../../game OPENAI_BASE_URL=http://127.0.0.1:8831 OPENROUTER_API_KEY=x node server.mjs) &
python3 -m http.server 8000      # then open http://127.0.0.1:8000/?relay=http://127.0.0.1:8832
                                 # or, for your own key against the mock: ?openrouter=http://127.0.0.1:8831
```

## Development

Plain HTML, CSS and JavaScript modules, no build step.

```sh
npm test                       # the rules, the archive, the wire, playing together, and the sixteen recorded games replayed identically
npm run check                  # the game folder loads and checks
npm run simulate -- --games 40 # strategies played many times (--set name=value, --strategies, --papers)
node tools/render-art.mjs http://127.0.0.1:8840/   # the icons and the covers, with Playwright (see the file)
npm ci --prefix vendor/opencolumns/relay && npm run test:relay   # the relay, against a mock of OpenRouter
sh tools/vendor-opencolumns.sh ../opencolumns                    # copy a newer engine into vendor/
```

- `game/` the game folder (above); `js/main.js` the newsroom; `js/map.js` the opinion map;
  `js/country.js` the map of Ardesca and the papers' looks; `js/together.js` playing together (the
  setup, the hot seat's curtain, online rooms, the end's ranking) on the engine's `table.js`;
  `js/net.js` the line to the game server; `js/install.js` the app install; `js/wavedash.js` the
  Wavedash hook; `js/achievements.js` what the player's editions earn (above), with
  `achievements.json`.
- `vendor/openachievements/` the openachievements browser host and core, built by its
  `tools/build-web.sh` (its commit in `vendor/openachievements/VERSION`).
- `art/` the sources of the achievement icons and the store art, rendered by `tools/render-art.mjs`;
  `store/` the store pages' cover art, screenshots and preview video (see `store/README.md`; not part
  of the game's builds).
- `vendor/opencolumns/` the engine, copied by `tools/vendor-opencolumns.sh` from an OpenColumns
  checkout (its version and commit in `vendor/opencolumns/VERSION`); nothing in it is edited here.
- `tests/replay.test.mjs` plays the games recorded with the rules before the split
  (`tests/fixtures/`, made by `tests/fixtures/record-legacy.mjs` at commit d714b68) and checks that
  every day comes out the same.
- `tools/wavedash.sh` and `tools/itch.sh` build the Wavedash and itch.io uploads (with
  `achievements.json` and the library; without `sw.js`, `art/` or `store/`;
  the game id for Wavedash is `game_id` in `wavedash.toml` or `WAVEDASH_GAME_ID_COLUMNINCHES`; the
  itch.io page is `sirmmo/columninches`). The GitHub Actions workflows test, deploy to Pages at
  https://ingmmo.com/columninches/ (stamping `sw.js` with the commit), and upload to Wavedash and
  itch.io by hand.

## Credits

Inspired by Lucas Pope's The Republia Times (2012).

Design, code and the archive's stories: Marco Montanari, with Claude (Anthropic). Live stories are
written by the model you pick with your OpenRouter account, or the one configured on the relay.
The engine is [OpenColumns](https://ingmmo.com/opencolumns/) (GPL-3.0-or-later), whose night runs
on a JavaScript port of [GlassBox](https://crates.io/crates/glassbox). Achievements:
[openachievements](https://ingmmo.com/openachievements/), MIT or Apache-2.0
(`vendor/openachievements/LICENSE-MIT.txt`).

Fonts, under the SIL Open Font License (texts in `fonts/`): Newsreader by Production Type,
UnifrakturMaguntia by j. 'mach' wust, Courier Prime by Alan Dague-Greene for Quote-Unquote Apps.

Code: GPL-3.0-or-later (see `LICENSE`).
