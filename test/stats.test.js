import test from 'node:test'; import assert from 'node:assert/strict';
import { collect } from '../js/stats.js'; import { PRESETS } from '../js/rules.js';
const side = (id) => { const roster = Array.from({ length: 9 }, (_, i) => ({ id: id + i, no: String(i + 1), name: id + i })); return { teamId: id, name: id, short: id, roster, order: roster.map((p) => p.id), def: Object.fromEntries(roster.map((p, i) => [String(i + 1), p.id])) }; };
const game = (events) => ({ id: 'g', meta: { date: '2026-05-01' }, rules: { ...PRESETS[0].rules }, teams: [side('A'), side('B')], er: {}, events: events.map((e, i) => ({ id: 'e' + i, ...e })) });
test('batted-ball details reach the right batter, simple plays are left out', () => {
  const c = collect([game([{ t: 'play', k: '1B', f: [7], bat: 1, moves: [], bb: 'L', q: 3, spot: [-1, 2] }, { t: 'play', k: 'FO', f: [8], bat: 0, moves: [] }, { t: 'play', k: 'FO', f: [8], bat: 0, moves: [], bb: 'F' }])], 'A');
  assert.deepEqual(c.balls.map((b) => [b.pid, b.bb, b.hit]), [['A0', 'L', true], ['A2', 'F', false]]); assert.equal(c.bat.A0.BB_ALL, 1); assert.equal(c.bat.A1.BB_ALL, undefined); assert.equal(c.bat.A0.AVG, 1);
});
test('batted balls respect the kid and coach pitch split', () => { const g = game([{ t: 'play', k: '1B', f: [7], bat: 1, moves: [], bb: 'L' }]); assert.equal(collect([g], 'A', 'P').balls.length, 1); assert.equal(collect([g], 'A', 'C').balls.length, 0); });
