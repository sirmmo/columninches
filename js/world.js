// The world of Column Inches: the Republic of Ardesca, a fictional modern country, its reader
// groups, parties, papers and owners. Everything here is invented. Pure data, shared by the
// game, the tests and the relay (which copies this file into its image).
//
// Politics sits on two axes, each from -1 to 1:
//   econ: -1 the state ............ +1 the market
//   soc:  -1 liberty .............. +1 order

export const COUNTRY = {
  name: 'Ardesca',
  people: 'Ardescans',
  capital: 'Port Selden',
  currency: 'crowns',
  places: ['Port Selden', 'Kessick', 'Hallow Vale', 'Lisle', 'Saltreach', 'the Marrows', 'Fennick', 'Oldwater'],
  neighbours: ['Vostra', 'Orlesk', 'the Merrow Isles'],
  institutions: ['the Assembly', 'the High Bench', 'the Ministry of Information', 'the National Bank',
    'Ardescan Rail', 'the Harbour Board', 'the Selden Constabulary'],
};

/** Topics a story can have, with a short label. */
export const TOPICS = {
  politics: 'Politics',
  economy: 'Economy',
  labour: 'Labour',
  crime: 'Crime & courts',
  health: 'Health',
  culture: 'Culture',
  sport: 'Sport',
  weather: 'Weather',
  foreign: 'Abroad',
  scandal: 'Scandal',
  human: 'Human interest',
  land: 'Land & sea',
};
export const TOPIC_IDS = Object.keys(TOPICS);

/** The reader groups: where they stand at home, how many households (thousands), what they read. */
export const GROUPS = {
  dockworkers: { name: 'Dockworkers', home: { econ: -0.5, soc: 0.05 }, size: 15, interests: ['labour', 'economy', 'sport', 'crime'], place: 'Port Selden' },
  students: { name: 'Students', home: { econ: -0.45, soc: -0.55 }, size: 11, interests: ['politics', 'culture', 'foreign', 'scandal'], place: 'Lisle' },
  shopkeepers: { name: 'Shopkeepers', home: { econ: 0.5, soc: 0.0 }, size: 13, interests: ['economy', 'crime', 'weather', 'human'], place: 'Fennick' },
  farmers: { name: 'Farmers & fishers', home: { econ: 0.15, soc: 0.55 }, size: 12, interests: ['land', 'weather', 'economy', 'foreign'], place: 'Hallow Vale' },
  pensioners: { name: 'Pensioners', home: { econ: 0.05, soc: 0.35 }, size: 16, interests: ['health', 'crime', 'human', 'weather'], place: 'Oldwater' },
  officials: { name: 'Officials', home: { econ: 0.3, soc: 0.3 }, size: 9, interests: ['politics', 'economy', 'scandal', 'foreign'], place: 'Port Selden' },
  brokers: { name: 'Clerks & brokers', home: { econ: 0.65, soc: -0.35 }, size: 10, interests: ['economy', 'foreign', 'politics', 'sport'], place: 'Port Selden' },
  carers: { name: 'Nurses & teachers', home: { econ: -0.4, soc: -0.2 }, size: 14, interests: ['health', 'labour', 'human', 'culture'], place: 'Kessick' },
};
export const GROUP_IDS = Object.keys(GROUPS);

/** The parties, one in each corner of the map. `pm` is the surname their prime minister goes by. */
export const PARTIES = {
  commonweal: { name: 'Commonweal', full: 'the Commonweal Party', pos: { econ: -0.6, soc: -0.45 }, leader: 'Mira Castellane', pm: 'Castellane', colour: '#2f6f62' },
  hearth: { name: 'Hearth', full: 'the Hearth Party', pos: { econ: -0.4, soc: 0.6 }, leader: 'Tobias Wrenfield', pm: 'Wrenfield', colour: '#8a3b2e' },
  exchange: { name: 'Free Exchange', full: 'the Free Exchange Party', pos: { econ: 0.6, soc: -0.45 }, leader: 'Lucan Ferro', pm: 'Ferro', colour: '#b0802a' },
  steadfast: { name: 'Steadfast', full: 'the Steadfast Party', pos: { econ: 0.55, soc: 0.55 }, leader: 'Helena Marrick', pm: 'Marrick', colour: '#2d4a7a' },
};
export const PARTY_IDS = Object.keys(PARTIES);

/** The military council that takes over after a coup. */
export const JUNTA = { name: 'the National Directorate', leader: 'General Aurel Stane', pm: 'Stane' };

/** Owners: a line (where they want the paper) and an interest (where their money pulls the line). */
export const OWNERS = {
  pell: { name: 'Cornelius Pell', desc: 'a shipping and property magnate', line: { econ: 0.35, soc: 0.15 }, interest: { econ: 0.55, soc: 0.2 } },
  varden: { name: 'the Varden Group', desc: 'a telecoms company in a hurry', line: { econ: 0.6, soc: -0.3 }, interest: { econ: 0.7, soc: -0.4 } },
  brask: { name: 'Dame Ottilie Brask', desc: 'old money from the Marrows', line: { econ: 0.25, soc: 0.6 }, interest: { econ: 0.3, soc: 0.7 } },
  coop: { name: 'the Staff Trust', desc: 'the newsroom, after a buy-out', line: { econ: -0.35, soc: -0.3 }, interest: { econ: -0.3, soc: -0.4 } },
  halberd: { name: 'Halberd Energy', desc: 'a power company with a pipeline to build', line: { econ: 0.5, soc: 0.4 }, interest: { econ: 0.6, soc: 0.45 } },
  pressfund: { name: "the Dockers' Press Fund", desc: 'a fund backed by the harbour unions', line: { econ: -0.55, soc: 0.2 }, interest: { econ: -0.6, soc: 0.25 } },
  dunmore: { name: 'the Dunmore Trust', desc: 'a charitable trust with opinions', line: { econ: -0.35, soc: -0.35 }, interest: { econ: -0.4, soc: -0.4 } },
  rennick: { name: 'Agathe Rennick', desc: 'a retired judge with a fortune', line: { econ: 0.4, soc: 0.5 }, interest: { econ: 0.35, soc: 0.6 } },
  clarion: { name: 'the Clarion Mutual', desc: "a readers' mutual from Kessick", line: { econ: -0.5, soc: 0.35 }, interest: { econ: -0.5, soc: 0.45 } },
  fennick: { name: 'Fennick Partners', desc: 'an investment house', line: { econ: 0.65, soc: -0.2 }, interest: { econ: 0.75, soc: -0.2 } },
};

/** Papers: you start at the Lantern; the others may offer you a job. */
export const PAPERS = {
  lantern: { name: 'The Lantern', owner: 'pell', motto: 'A light on Port Selden since 1871' },
  courier: { name: 'The Courier', owner: 'dunmore', motto: 'News without fear, most days' },
  tidings: { name: 'The Tidings', owner: 'rennick', motto: 'Steady news for steady people' },
  clarion: { name: 'The Clarion', owner: 'clarion', motto: 'Rung every morning in Kessick' },
  ledger: { name: 'The Ledger', owner: 'fennick', motto: 'The country, by the numbers' },
};
/** Who may buy the paper when it is sold. */
export const BUYERS = ['varden', 'brask', 'coop', 'halberd', 'pressfund'];

/** The front page: a lead, two columns, four briefs. `w` is how much each slot weighs. */
export const SLOTS = [
  { id: 'lead', name: 'Lead', w: 1.0 },
  { id: 'col1', name: 'Column', w: 0.6 },
  { id: 'col2', name: 'Column', w: 0.6 },
  { id: 'b1', name: 'Brief', w: 0.25 },
  { id: 'b2', name: 'Brief', w: 0.25 },
  { id: 'b3', name: 'Brief', w: 0.25 },
  { id: 'b4', name: 'Brief', w: 0.25 },
];

/** Flags that events set for a while; stories may require (or exclude) them. */
export const FLAGS = {
  election: 'an election campaign is on',
  postelection: 'an election has just been held',
  coalition: 'a coalition governs',
  crisis: 'the coalition is in crisis',
  reshuffle: 'the cabinet was just reshuffled',
  sold: 'the paper was just sold',
  censor: 'a censor sits in the newsroom',
  decree: 'an emergency decree is in force',
  junta: 'the military governs',
  strike: 'a strike is on',
  protest: 'protests are on the streets',
  storm: 'a storm has hit',
  flood: 'rivers have flooded',
  drought: 'a drought',
  slump: 'the economy is slumping',
  boom: 'the economy is booming',
  border: 'tension on the border with Vostra',
  scandal: 'a scandal is unfolding',
  festival: 'the Lisle festival is on',
  cup: 'the Harbour Cup final is near',
  fever: 'a fever is going round',
};
export const FLAG_IDS = Object.keys(FLAGS);

/** Placeholders a story's text may use, filled in when it is shown. */
export const PLACEHOLDERS = {
  pm: "the prime minister's surname (\"Castellane\")",
  gov: 'the government (\"the Commonweal government\", \"the Steadfast-Hearth coalition\")',
  opp: 'the largest opposition party (\"Steadfast\")',
  paper: 'your paper (\"The Lantern\")',
  owner: "the paper's owner (\"Cornelius Pell\")",
};

/** Where a "for the government" slant sits when a story says `lean: "gov"`: this share of the government's line. */
export const GOV_LEAN_SHARE = 0.7;
