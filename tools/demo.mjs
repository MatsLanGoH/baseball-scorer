// Writes demo.json: made-up players, three finished games and one in progress.
import fs from 'node:fs';
import { reduce, suggest, tidy } from '../js/engine.js';
import { PRESETS } from '../js/rules.js';
let a = 20260501; const r = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; }; const pick = (l) => l[Math.floor(r() * l.length)];
const T = [['Vienna Wanderers', 'VWA', 'Max M.,Lena K.,Jonas P.,Emil S.,Nora B.,Paul W.,Ida R.,Leo F.,Theo H.,Mia G.,Ben T.,Clara Z.'], ['ASAK Firebirds', 'AA', 'Anton A.,Luis B.,Greta C.,Felix D.,Oskar E.,Hanna F.,Noah G.,Tim H.,Sofia I.,Jakob J.'], ['Vienna Hurricanes', 'VHU', 'Moritz A.,Ella B.,David C.,Simon D.,Laura E.,Fabian F.,Julia G.,Elias H.,Marie I.,Tobias J.'], ['Wr. Neustadt Diving Ducks', 'DD', '']];
const teams = T.map(([name, short, l]) => ({ id: `demo-${short}`, name, short, roster: l ? l.split(',').map((n, i) => ({ id: `demo-${short}-${i}`, no: String([7, 12, 3, 21, 5, 9, 14, 8, 2, 17, 11, 4][i]), name: n })) : [] }));
teams.push(...[['Schwechat Blue Bats', 'BB'], ['Traiskirchen Grasshoppers', 'TGH'], ['Vienna Metrostars', 'VMS']].map(([name, short]) => ({ id: `demo-${short}`, name, short, roster: [] })));
function game(n, date, ai, hi, stopAt) {
  const t0 = new Date(`${date}T10:00`).getTime(); let clock = stopAt ? Date.now() - 45 * 6e4 : t0; let id = 0;
  const side = (i) => { const t = teams[i]; const roster = t.roster.length ? t.roster.map((p) => ({ ...p })) : Array.from({ length: 9 }, (_, k) => ({ id: `demo-anon-${n}-${k}`, no: '', name: `Player ${k + 1}`, anon: true })); const k = t.roster.length ? n % 3 : 0; const order = [...roster.slice(k), ...roster.slice(0, k)].slice(0, 9).map((p) => p.id); return { teamId: t.id, name: t.name, short: t.short, roster, order, def: t.roster.length ? Object.fromEntries(order.map((p, i2) => [String(i2 + 1), p])) : {} }; };
  const g = { v: 1, id: `demo-${n}`, meta: { date, place: 'Ballpark Spenadlwiese', no: String(n * 7), league: 'Schülerliga Ost U10', umpires: 'Demo Umpire', scorer: 'Demo', coachA: '', coachH: '' }, rules: { ...PRESETS[0].rules }, teams: [side(ai), side(hi)], events: [], er: {} };
  const add = (e) => { clock += 20000; g.events.push({ id: `d${n}-${id++}`, at: clock, ...e }); return reduce(g); }; let s = reduce(g);
  while (id < 900) {
    if (s.over) { s = add({ t: 'end', reason: s.over }); break; }
    if (stopAt && s.inning === stopAt && s.half === 1 && s.outs === 1 && [1, 2, 3].some((b) => s.bases[b])) break;
    if (s.halfOver) {
      s = add({ t: 'next', reason: s.halfOver }); const f = 1 - s.half; const tm = g.teams[f];
      if (Object.keys(s.def[f]).length && s.inning > 1) { // rotate positions, second pitcher in inning two, one substitution later
        const order = [...s.order[f]]; const def = { ...s.def[f] }; const swap = (x, y) => { [def[x], def[y]] = [def[y], def[x]]; }; if (s.inning === 2) swap('1', '6'); else swap(pick(['3', '4', '5']), pick(['7', '8', '9']));
        if (s.inning === 4) { const b = tm.roster.find((p) => !order.includes(p.id)); const i = 8; if (b) { for (const p in def) if (def[p] === order[i]) def[p] = b.id; order[i] = b.id; } } s = add({ t: 'lineup', team: f, order, def });
      } continue;
    }
    let k = null; while (!k) { // one plate appearance, pitch by pitch
      const q = r();
      if (q < (s.coach ? 0.2 : 0.42)) { s = add({ t: 'pitch', r: 'B' }); if (s.balls >= 4 && !s.coach) k = 'BB'; } else if (q < 0.62) { s = add({ t: 'pitch', r: r() < 0.45 ? 'S' : 'W' }); if (s.strikes >= 3) k = 'K'; } else if (q < 0.74) s = add({ t: 'pitch', r: 'F' }); else if (q < 0.755 && !s.coach) k = 'HP';
      else k = pick(['1B', '1B', '1B', '1B', '2B', '2B', '3B', 'HR', 'GO', 'GO', 'GO', 'GO', 'GO', 'FO', 'FO', 'FO', 'E', 'E', 'FC']);
    }
    if (k === 'FC' && !s.bases[1]) k = 'GO'; const of = [7, 8, 9]; const f = { GO: pick([[6, 3], [4, 3], [5, 3], [1, 3], [3]]), FO: [pick([...of, 6, 4])], E: [pick([4, 5, 6, 9])], FC: pick([[6, 4], [4, 6]]), '1B': [pick(of)], '2B': [pick(of)], '3B': [pick([8, 9])], HR: [8] }[k] || [];
    s = add(tidy({ t: 'play', k, f, ...suggest(s, k) }));
  }
  if (stopAt) { const p = g.events.filter((e) => e.t === 'play'); const h = p.findLast((e) => e.k === '1B'); if (h) h.open = { text: 'Hit or error?' }; const o = p.find((e) => e.k === 'GO'); if (o) o.open = { text: "Umpire's call unclear" }; } else { g.meta.start = '10:00'; const m = Math.round((clock - t0) / 6e4); g.meta.end = `${10 + Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; g.meta.dur = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }
  s = reduce(g); console.log(date, g.teams.map((t) => t.short).join('@'), s.score.join(':'), `Inning ${s.inning}`, s.ended || 'läuft', `offen ${s.opens.length}`, `Probleme ${s.problems.length}`); if (s.problems.length) process.exitCode = 1; return g;
}
const day = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
fs.writeFileSync(new URL('../demo.json', import.meta.url), JSON.stringify({ teams, games: [game(1, '2026-05-09', 0, 1), game(2, '2026-05-30', 2, 0), game(3, '2026-06-13', 0, 3), game(4, day, 1, 0, 3)] }));
