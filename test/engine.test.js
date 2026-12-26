import test from 'node:test';
import assert from 'node:assert/strict';
import { reduce, suggest, tidy, gameOver, hints } from '../js/engine.js';
import { PRESETS, restDays } from '../js/rules.js';
import { batLine, collect } from '../js/stats.js';

let n = 0;
const rules = (id, x = {}) => ({ ...PRESETS.find((p) => p.id === id).rules, ...x });
function game(r = rules('u12')) {
  const team = (k) => {
    const roster = Array.from({ length: 11 }, (_, i) => ({ id: `${k}${i + 1}`, no: i + 1, name: `${k}${i + 1}` }));
    return { teamId: k, name: k, roster, order: roster.slice(0, 9).map((p) => p.id), def: Object.fromEntries(roster.slice(0, 9).map((p, i) => [String(i + 1), p.id])) };
  };
  return { id: 'g', meta: { date: '2026-05-01' }, rules: r, teams: [team('a'), team('h')], events: [], er: {} };
}
const add = (g, e) => { g.events.push({ id: `e${++n}`, ...e }); return reduce(g); };
const play = (g, k, x = {}) => { const s = reduce(g); const d = suggest(s, k); return add(g, tidy({ t: 'play', k, f: [], ...d, ...x })); };
const pitch = (g, str) => { for (const r of str) add(g, { t: 'pitch', r }); };
const next = (g, x = {}) => add(g, { t: 'next', ...x });
const threeK = (g) => { for (let i = 0; i < 3; i++) play(g, 'K'); };

test('walk with bases loaded forces in a run and an RBI', () => {
  const g = game(); let s;
  for (let i = 0; i < 4; i++) s = play(g, 'BB');
  assert.deepEqual(s.score, [1, 0]); assert.equal(s.pas[3].rbi, 1); assert.equal(s.pas[0].marks[4][0], 'X4');
  assert.deepEqual([1, 2, 3].map((b) => s.bases[b].pid), ['a4', 'a3', 'a2']);
});
test('walk with a runner on second only moves nobody', () => {
  const g = game(); play(g, '2B'); const s = play(g, 'BB');
  assert.equal(s.bases[2].pid, 'a1'); assert.equal(s.bases[1].pid, 'a2');
});
test('6-4-3 double play typed as one chain', () => {
  const g = game(); play(g, '1B'); const s = play(g, 'GO', { f: [6, 4, 3], bat: 0, moves: [{ from: 1, to: 0 }] });
  assert.equal(s.outs, 2); assert.equal(s.pas[0].marks[2][0], 'DP 6-4'); assert.equal(s.pas[1].marks[1][0], 'DP 4-3');
  assert.equal(s.pas[0].out.n, 1); assert.equal(s.pas[1].out.n, 2);
  assert.deepEqual([s.fld.h6.A, s.fld.h4.A, s.fld.h4.PO, s.fld.h3.PO, s.fld.h4.DP], [1, 1, 1, 1, 1]);
  assert.equal(s.teamDP[1], 1);
});
test('fielders choice: the out belongs to the runner', () => {
  const g = game(); play(g, '1B'); const s = play(g, 'FC', { f: [5, 4] });
  assert.equal(s.outs, 1); assert.equal(s.pas[0].marks[2][0], '5-4'); assert.equal(s.pas[1].marks[1][0], 'FC'); assert.equal(s.bases[1].pid, 'a2');
});
test('put outs equal three times innings', () => {
  const g = game(); play(g, 'K'); play(g, 'GO', { f: [6, 3] }); const s = play(g, 'FO', { f: [8] });
  assert.equal(Object.values(s.fld).reduce((a, f) => a + (f.PO || 0), 0), 3); assert.equal(s.pit.h1.outs, 3); assert.equal(s.halfOver, '3 outs');
});
test('unearned run after error, earned otherwise', () => {
  const g = game(); play(g, 'E', { f: [6] }); play(g, 'HR'); const s = reduce(g);
  assert.equal(s.pas[0].earned, false); assert.equal(s.pas[1].earned, true); assert.equal(s.pit.h1.ER, 1); assert.equal(s.pit.h1.R, 2); assert.equal(s.line[1][0].e, 1);
});
test('two outs plus an error: everything afterwards is unearned', () => {
  const g = game(); play(g, 'K'); play(g, 'K'); play(g, 'E', { f: [4] }); const s = play(g, 'HR');
  assert.equal(s.pit.h1.ER || 0, 0); assert.equal(s.pit.h1.R, 2);
});
test('manual earned decision wins', () => {
  const g = game(); play(g, 'E', { f: [6] }); play(g, 'HR'); g.er[g.events[0].id] = true;
  assert.equal(reduce(g).pit.h1.ER, 2);
});
test('pitch count adds the pitches nobody tapped', () => {
  const g = game(); pitch(g, 'BSF'); play(g, '1B'); let s = reduce(g); assert.equal(s.pit.h1.NP, 4); assert.equal(s.pit.h1.ST, 3);
  play(g, 'K'); s = reduce(g); assert.equal(s.pit.h1.NP, 7); assert.equal(s.pit.h1.approx, true);
  pitch(g, 'SFFFW'); s = play(g, 'K'); assert.equal(s.pit.h1.NP, 12);
});
test('U10: coach takes over after three walks, and from inning three', () => {
  const g = game(rules('u10')); play(g, 'BB'); play(g, 'HP'); let s = reduce(g); assert.equal(s.coach, false);
  s = play(g, 'BB'); assert.equal(s.coach, true); assert.equal(s.pitcher, 'COACH1');
  threeK(g); s = next(g); assert.equal(s.coach, false); threeK(g); next(g); threeK(g); next(g); threeK(g); s = next(g);
  assert.equal(s.inning, 3); assert.equal(s.coach, true);
  play(g, '1B'); s = reduce(g); assert.equal(s.pit.COACH1.H, 1); assert.equal(s.pit.h1.H || 0, 0);
});
test('five run limit: extra runs do not count unless over the fence', () => {
  for (const fence of [false, true]) {
    const g = game(rules('u10')); for (let i = 0; i < 6; i++) play(g, '1B'); play(g, '1B'); let s = reduce(g); assert.equal(s.score[0], 4);
    s = play(g, 'HR', { fence }); assert.equal(s.score[0], fence ? 8 : 5); assert.match(s.halfOver, /5 runs/);
  }
});
test('no run limit in the last two innings', () => {
  const g = game(rules('u10', { innings: 2 })); for (let i = 0; i < 9; i++) play(g, '1B'); assert.equal(reduce(g).score[0], 6);
});
test('mercy after 3.5 innings when home leads by ten, not for nine', () => {
  for (const [runs, over] of [[10, true], [9, false]]) {
    const g = game(); for (let i = 0; i < 7; i++) { threeK(g); if (i < 6) next(g); }
    g.events.push({ id: 'x' + runs, t: 'adj', runs: [0, runs] }); assert.equal(!!gameOver(reduce(g)), over);
  }
});
test('visitors ahead by ten need the full fourth inning', () => {
  const g = game(); for (let i = 0; i < 7; i++) { threeK(g); if (i < 6) next(g); }
  add(g, { t: 'adj', runs: [12, 0] }); assert.equal(gameOver(reduce(g)), null); next(g); threeK(g); assert.match(gameOver(reduce(g)), /Mercy/);
});
test('inserting a forgotten batter shifts the ones after', () => {
  const g = game(); play(g, 'K'); play(g, '1B'); g.events.splice(1, 0, { id: 'ins', t: 'play', k: '?', bat: null, moves: [], f: [] });
  const s = reduce(g); assert.equal(s.pas[2].pid, 'a3'); assert.equal(s.bases[1].pid, 'a3'); assert.equal(s.bat['a2|P']?.PA || 0, 0);
});
test('changing an old play that breaks a later one is reported, not lost', () => {
  const g = game(); play(g, '1B'); play(g, 'GO', { f: [4, 3] }); g.events[0] = { ...g.events[0], k: 'K', bat: 0, moves: [] };
  const s = reduce(g); assert.equal(s.outs, 2); assert.equal(s.problems.length, 1); assert.equal(s.problems[0].id, g.events[1].id);
});
test('open question stays listed until done', () => {
  const g = game(); play(g, '1B', { open: { text: 'Hit or error?' } }); assert.equal(reduce(g).opens.length, 1);
  g.events[0].open.done = true; assert.equal(reduce(g).opens.length, 0);
});
test('position and pitcher change is written like on paper', () => {
  const g = game(); play(g, 'K'); play(g, 'K');
  const d = { ...g.teams[1].def, 1: 'h6', 6: 'h1' }; let s = add(g, { t: 'lineup', team: 1, order: g.teams[1].order, def: d });
  assert.deepEqual(s.rows[1][0][0].stints, [{ pos: '1', at: '1T1' }, { pos: '6', at: '1T3' }]);
  s = play(g, 'K'); assert.equal(s.pit.h6.K, 1); assert.equal(s.pas[2].pitcherLine, true); assert.equal(s.fld.h1.outs['6'], 1);
});
test('pinch runner scores, original batter keeps the hit', () => {
  const g = game(); play(g, '3B'); const o = [...g.teams[0].order]; o[0] = 'a10';
  add(g, { t: 'lineup', team: 0, order: o, def: g.teams[0].def }); const s = play(g, '1B');
  assert.equal(s.bat['a10|P'].R, 1); assert.equal(s.bat['a1|P'].H, 1); assert.equal(s.bat['a1|P'].R || 0, 0);
});
test('batting around opens a second column', () => {
  const g = game(); for (let i = 0; i < 10; i++) play(g, '1B'); let s = reduce(g);
  assert.equal(s.pas[0].col, 1); assert.equal(s.pas[9].col, 2); threeK(g); next(g); threeK(g); next(g); s = play(g, 'K'); assert.equal(s.pas.at(-1).col, 3);
});
test('PA = R + LOB + opponent put outs', () => {
  const g = game(); play(g, '1B'); play(g, '2B'); play(g, 'K'); play(g, 'BB'); play(g, 'K'); const s = play(g, 'FO', { f: [7] });
  const l = s.line[0][0]; assert.equal(s.pas.length, l.r + l.lob + 3);
});
test('tie-break puts the last two batters on base', () => {
  const g = game(rules('u10oem', { innings: 1, coachFrom: 0 })); threeK(g); next(g); threeK(g); const s = next(g);
  assert.equal(s.inning, 2); assert.equal(s.bases[2].pid, 'a2'); assert.equal(s.bases[1].pid, 'a3'); assert.equal(s.batter, 'a4');
});
test('wild pitch with two runners counts once', () => {
  const g = game(); play(g, '1B'); play(g, 'BB'); const s = add(g, { t: 'run', moves: [{ from: 2, to: 3, how: 'WP' }, { from: 1, to: 2, how: 'WP', par: true }] });
  assert.equal(s.pit.h1.WP, 1); assert.equal(s.pas[1].marks[2][0], '(WP3)');
});
test('caught stealing ends the inning, same batter leads off next time', () => {
  const g = game(); play(g, 'K'); play(g, 'K'); play(g, '1B'); let s = add(g, { t: 'run', moves: [{ from: 1, to: 0, how: 'CS', f: [2, 6] }] });
  assert.equal(s.halfOver, '3 outs'); next(g); threeK(g); s = next(g); assert.equal(s.batter, 'a4');
});
test('rest days follow the SBO table', () => {
  assert.deepEqual([29, 30, 45, 46, 60, 61].map((x) => restDays('U10', x)), [0, 1, 1, 2, 2, 3]);
});
test('pitch limit hint is quiet', () => {
  const g = game(); add(g, { t: 'pc', pid: 'h1', n: 80 }); assert.equal(hints(reduce(g))[0].kind, 'quiet');
});
test('batting line', () => {
  const b = batLine({ PA: 5, AB: 4, H: 2, '2B': 1, TB: 3, BB: 1, K: 1 });
  assert.equal(b.AVG, 0.5); assert.equal(b.OBP, 0.6); assert.equal(b.SLG, 0.75); assert.equal(+b.BABIP.toFixed(3), 0.667);
});
test('season adds games and splits coach pitching', () => {
  const g = game(rules('cp')); play(g, '1B'); const h = game(); play(h, 'K');
  assert.equal(collect([g, h], 'a').bat.a1.PA, 2); assert.equal(collect([g, h], 'a', 'C').bat.a1.AVG, 1); assert.equal(collect([g, h], 'a', 'P').bat.a1.AVG, 0);
});
test('filling in batters missed before a correction does not change its outs, runners and runs', () => {
  const g = game(); const miss = () => ({ t: 'play', k: '?', f: [], bat: null, moves: [], open: { text: 'x' } }); play(g, '1B'); for (let i = 0; i < 3; i++) add(g, miss());
  let s = add(g, { t: 'adj', outs: 2, bases: [null, '', 'a4', ''], runs: [1, 0], rh: 1 }); const now = (q) => [q.outs, q.score, q.runsHalf, q.bases[2]?.pid, q.bases[1], q.halfOver, q.batter]; const want = now(s); assert.deepEqual(want, [2, [1, 0], 1, 'a4', null, null, 'a5']);
  const e = g.events.filter((x) => x.k === '?'); Object.assign(e[0], { k: 'K', bat: 0 }); s = reduce(g); assert.deepEqual(now(s), want); assert.equal(s.problems.length, 0);
  Object.assign(e[1], { k: '3B', bat: 3, moves: [{ from: 1, to: 4, how: 'X' }] }); s = reduce(g); assert.deepEqual(now(s), want); assert.equal(s.problems.length, 0); play(g, 'K'); assert.equal(reduce(g).halfOver, '3 outs');
});
// Found by replaying the 2026 Bundesliga season against the official box scores
test('run before a runner is thrown out for the third out stays earned', () => {
  const g = game(); play(g, 'K'); play(g, 'K'); play(g, '2B'); play(g, 'BB'); const s = play(g, '1B', { moves: [{ from: 2, to: 4 }, { from: 1, to: 0, at: 3, f: [7, 5] }] });
  assert.equal(s.outs, 3); assert.deepEqual(s.score, [1, 0]); assert.equal(s.pit.h1.ER, 1);
});
test('run on a groundout that would have been the third out is unearned', () => {
  const g = game(); play(g, 'K'); play(g, '3B'); play(g, 'E', { f: [6], moves: [] }); const s = play(g, 'GO', { f: [4, 3], moves: [{ from: 3, to: 4 }, { from: 1, to: 2 }] });
  assert.deepEqual(s.score, [1, 0]); assert.equal(s.pit.h1.ER || 0, 0);
});
test('a new pitcher gets no benefit from errors made before', () => {
  const g = game(); play(g, 'K'); play(g, 'K'); play(g, 'E', { f: [6] }); const s0 = reduce(g); add(g, { t: 'lineup', team: 1, order: s0.order[1], def: { ...s0.def[1], 1: 'h10' } });
  const s = play(g, 'HR'); assert.equal(s.pit.h10.ER, 1); assert.equal(s.pit.h1.ER || 0, 0);
});
test('error: RBI only for the runner from third, runner saved by an error is unearned', () => {
  const g = game(); play(g, '2B'); let s = play(g, 'E', { f: [6], moves: [{ from: 2, to: 4 }] }); assert.equal(s.pas[1].rbi, 0);
  const h = game(); play(h, '3B'); s = play(h, 'E', { f: [6], moves: [{ from: 3, to: 4 }] }); assert.equal(s.pas[1].rbi, 1);
  const f = game(); play(f, 'BB'); play(f, 'FC', { f: [], moves: [{ from: 1, to: 2, how: 'E', f: [6] }] }); s = play(f, 'HR'); assert.equal(s.pas[0].earned, false);
});
test('dropped sacrifice fly: no at-bat, RBI and error', () => {
  const g = game(); play(g, '3B'); const s = play(g, 'SF', { f: [8], bat: 1 });
  assert.equal(s.bases[1].pid, 'a2'); assert.equal(s.outs, 0); assert.equal(s.bat['a2|P'].AB || 0, 0); assert.equal(s.bat['a2|P'].SF, 1); assert.equal(s.pas[1].rbi, 1); assert.equal(s.line[1][0].e, 1); assert.equal(s.pas[1].marks[1][0], 'SF E8');
});
test('batter goes on to 2nd on the same error: one error, two fielders: two errors', () => {
  const g = game(); let s = play(g, 'E', { f: [5], bat: 2, xHow: 'e', xf: [5] }); assert.equal(s.line[1][0].e, 1);
  s = play(g, 'E', { f: [5], bat: 2, moves: [{ from: 2, to: 4 }], xHow: 'e', xf: [9] }); assert.equal(s.line[1][0].e, 3);
});
test('single, ball gets past the outfielder, everybody moves up: one error', () => {
  const g = game(); play(g, '1B'); const s = play(g, '1B', { f: [7], bat: 2, xHow: 'e', xf: [7], moves: [{ from: 1, to: 3, how: 'e', f: [7] }] });
  assert.equal(s.line[1][0].e, 1); assert.equal(s.fld.h7.E, 1); assert.equal(s.bases[2].pid, 'a2');
});
