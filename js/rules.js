// Rule presets. Source: ABF Spielbetriebsordnung 2025.11 (30.11.2025), Teil F.
// Everything here is a default: each game stores its own copy and may change any value.
export const SBO = { version: '2025.11', url: 'https://static.wbsc.org/uploads/federations/8/cms/documents/f80645a0-6f11-95f2-c5b0-75109c6c252c.pdf' };

// Rest days: [from pitches, days], highest first. SBO F 2.10.1
export const PITCH = {
  U8:  { limit: 50, rest: [[47, 3], [36, 2], [23, 1]], noCatchAfter: 26 },
  U10: { limit: 65, rest: [[61, 3], [46, 2], [30, 1]], noCatchAfter: 35 },
  U12: { limit: 75, rest: [[66, 3], [51, 2], [36, 1]], noCatchAfter: 41 },
  U14: { limit: 80, rest: [[66, 3], [51, 2], [36, 1]], noCatchAfter: 44 },
  U16: { limit: 85, rest: [[71, 3], [56, 2], [41, 1]], noCatchAfter: 46 },
  U18: { limit: 95, rest: [[76, 3], [61, 2], [46, 1]], noCatchAfter: 51 },
  Adult: { limit: 0, rest: [], noCatchAfter: Infinity },
};

const base = {
  innings: 6, fielders: 9, dh: false, mercyDiff: 10, mercyAfter: 4, mercy2Diff: 0, mercy2After: 0, inningMercy: 0, inningMercyFreeLast: 2,
  timeLimit: 0, tiebreak: false,
  coachFrom: 0, coachAfter: 0, coachMax: 0,
  steal: true, wpAdvance: true, dropped3: true, hbpWarn: 0,
  age: 'U12', pitchLimit: 75, reentry: true,
};
const u10 = { ...base, age: 'U10', pitchLimit: 65, coachFrom: 3, coachAfter: 3, steal: false, wpAdvance: false, dropped3: false, hbpWarn: 2 };
const adult = { ...base, age: 'Adult', pitchLimit: 0, dh: true, tiebreak: true, reentry: false };

export const PRESETS = [
  { id: 'u10', name: 'Schülerliga U10', note: 'Kids pitch innings 1 and 2, then the coach', rules: { ...u10, inningMercy: 5 } },
  { id: 'u10oem', name: 'ÖM U10', note: '10 fielders, 90 minutes, tie-break', rules: { ...u10, fielders: 10, inningMercy: 5, timeLimit: 90, tiebreak: true } },
  { id: 'u12', name: 'Schülerliga U12', note: 'Kids pitch the whole game', rules: { ...base, inningMercy: 5, hbpWarn: 2 } },
  { id: 'u14', name: 'Pony U14', note: '6 innings', rules: { ...base, inningMercy: 5, age: 'U14', pitchLimit: 80 } },
  { id: 'u16', name: 'Youth U16', note: '7 innings, DH', rules: { ...base, innings: 7, mercyAfter: 5, dh: true, age: 'U16', pitchLimit: 85 } },
  { id: 'u18', name: 'Juniors U18', note: '9 innings, DH', rules: { ...base, innings: 9, mercyAfter: 7, mercy2Diff: 20, mercy2After: 5, dh: true, age: 'U18', pitchLimit: 95 } },
  { id: 'ad9', name: 'Adults, 9 innings', note: 'Bundesliga: DH, tie-break', league: 'Bundesliga', rules: { ...adult, innings: 9, mercyAfter: 7, mercy2Diff: 20, mercy2After: 5 } },
  { id: 'ad7', name: 'Adults, 7 innings', note: 'DH, tie-break', rules: { ...adult, innings: 7, mercyAfter: 5, mercy2Diff: 15, mercy2After: 4 } },
  { id: 'cp', name: 'Coach pitch only', note: 'The coach pitches from inning 1', rules: { ...u10, coachFrom: 1, coachAfter: 0, inningMercy: 5 } },
  { id: 'free', name: 'Friendly game', note: 'No limits unless you set them', rules: { ...base, mercyDiff: 0, pitchLimit: 0 } },
];

// What the SBO itself says, so a rule can be checked at the field without network.
// text: original German wording (shortened with …). keys: values compared with the SBO.
export const RULE_GROUPS = [
  { id: 'length', title: 'Game length', keys: ['innings'], ref: 'F 2.3.1 / 2.3.2', page: 47, text: 'Pony U14, Schüler U12 und Schüler U10: Sechs Innings mit Mercy-Rule (mehr als neun Runs nach 4 Innings). Regulation Game: Vier Innings bzw. 3,5 Innings, wenn zum diesem Zeitpunkt das Heimteam in Führung liegt. … Bei Turnieren kann eine Reduzierung der Inninganzahl auf die für ein Regulation Game erforderliche Anzahl vorgenommen werden.' },
  { id: 'pitching', title: 'Who pitches', keys: ['coachFrom', 'coachAfter', 'coachMax'], ref: 'F 2.8', page: 48, only: 'U10', text: 'Die ersten beiden Innings eines Spieles sind von den Spielern selbst zu pitchen (Pitchingdistanz 43 Fuß). Ab dem 3. Inning übernimmt der Coach der eigenen Mannschaft das Pitching für den Rest des Spieles. … in Summe drei Base on Balls oder Hit by Pitches erreicht, übernimmt … der Coach das Pitchen für den Rest dieses Innings. … Beim Coach Pitching gibt es keine Base on Balls oder Hit-by-Pitch; es zählen auch die gecallten Strikes.' },
  { id: 'runs', title: 'Run limits', keys: ['mercyDiff', 'mercyAfter', 'mercy2Diff', 'mercy2After', 'inningMercy', 'inningMercyFreeLast'], ref: 'F 2.3.1 / 2.3.3', page: 47, text: 'Mercy-Rule (mehr als neun Runs nach 4 Innings). … kann zusätzlich zur obigen Mercy-Rule … die Inning-Mercy-Rule angewandt werden: fünf Runs pro Inning; bei Out-of-the-Park Homerun gelten alle Runs. Die beiden letzten regulär angesetzten Innings sind ohne Inning Mercy Rule zu spielen.' },
  { id: 'runners', title: 'Runners', keys: ['steal', 'wpAdvance', 'dropped3'], ref: 'F 2.8', page: 48, only: 'U10', text: 'Es gibt kein Stealing und kein Vorrücken auf einen Wild Pitch oder Passed Ball. … Wird der dritte Strike nicht gefangen, ist der Batter automatisch out. … Abstand von der Base darf erst genommen werden, wenn der Pitch die Plate erreicht.' },
  { id: 'arms', title: 'Protecting young pitchers', keys: ['pitchLimit'], ref: 'F 2.10', page: 49, text: 'Die maximale Anzahl an Pitches, die ein Pitcher pro Tag werfen darf: … Pony U14 80, Schüler U12 75, Schüler U10 65, Kinder U8 50. … Erreicht ein Pitcher während eines Batters, auf den er pitcht, das maximale Tageslimit, darf er diese Plate Appearance beenden. … Der Scorer darf von sich aus keine Informationen zum Pitch Count … kommunizieren.' },
];
// Older age groups have their own passages.
const F16 = 'Jugend U16: Sieben Innings mit Mercy-Rule (mehr als neun Runs nach fünf Innings). Mindestinnings für ein Regulation Game: Vier Innings bzw. 3,5 Innings, wenn zum diesem Zeitpunkt das Heimteam in Führung liegt.';
const F18 = 'Junioren U18: Neun Innings mit Mercy-Rule (mehr als 19 Runs nach fünf Innings, mehr als neun Runs nach sieben Innings). Mindestinnings für ein Regulation Game: Fünf Innings bzw. 4,5 Innings, wenn zum diesem Zeitpunkt das Heimteam in Führung liegt.';
const OLDER = {
  U16: { length: { ref: 'F 2.3.1', page: 47, text: F16 }, runs: { ref: 'F 2.3.1', page: 47, text: F16 } },
  U18: { length: { ref: 'F 2.3.1', page: 47, text: F18 }, runs: { ref: 'F 2.3.1', page: 47, text: F18 } },
  Adult: {
    length: { ref: 'D 4.2', page: 37, text: '1. Bundesliga Baseball: Alle Spiele, sowohl im Grunddurchgang als auch in den Playoffs, sind immer auf neun Innings angesetzt.' },
    runs: { ref: 'D 1.3', page: 33, text: 'Mercy-Rule für neun Inning Spiele: Führt eine Mannschaft nach fünf (Heimmannschaft nach 4½) Innings mit mehr als 19 Runs Differenz oder nach sieben (Heimmannschaft nach 6½) Innings mit mehr als neun Runs Differenz, so wird das Spiel zu ihren Gunsten abgebrochen. Mercy-Rule für sieben Inning Spiele: Führt eine Mannschaft nach vier (Heimmannschaft nach 3½) Innings mit mehr als 14 Runs Differenz oder nach fünf (Heimmannschaft nach 4½) Innings mit mehr als neun (oder mehr abh. von Liga) Runs Differenz, so wird das Spiel zu ihren Gunsten abgebrochen.' },
  },
};
// The groups that matter for this age, each with its rule text.
export const ruleGroups = (age) => RULE_GROUPS.filter((g) => !(g.id === 'pitching' && OLDER[age]) && !(g.id === 'arms' && age === 'Adult')).map((g) => ({ ...g, ...OLDER[age]?.[g.id] }));
const OF_AGE = { U10: 'u10', U12: 'u12', U14: 'u14', U16: 'u16', U18: 'u18' };
// true: as in the SBO, false: different, null: the SBO sets no value for this age group
export function matchesSbo(group, r) {
  if (group.id === 'arms') return r.pitchLimit === (PITCH[r.age] || {}).limit;
  const p = PRESETS.find((x) => x.id === (r.age === 'Adult' ? `ad${r.innings}` : OF_AGE[r.age])); if (!p) return null;
  return group.keys.every((k) => r[k] === p.rules[k] || (!r[k] && !p.rules[k]) || (k === 'inningMercy' && r[k] === 0) || (k === 'inningMercyFreeLast' && !r.inningMercy));
}

export function restDays(age, pitches) {
  for (const [from, days] of (PITCH[age] || PITCH.U12).rest) if (pitches >= from) return days;
  return 0;
}

export const LEAGUE_TEAMS = [
  ['Vienna Wanderers', 'VWA'], ['ASAK Firebirds', 'AA'], ['Vienna Hurricanes', 'VHU'], ['Wr. Neustadt Diving Ducks', 'DD'],
  ['Schwechat Blue Bats', 'BB'], ['Traiskirchen Grasshoppers', 'TGH'], ['Vienna Metrostars', 'VMS'],
];
