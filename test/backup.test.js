import test from 'node:test'; import assert from 'node:assert/strict'; import { mergeBackup, makeBackup, notBackedUp } from '../js/backup.js';
const pl = (i) => ({ id: 'p' + i, no: String(i), name: 'P' + i }); const team = (id, name, n = 2) => ({ id, name, short: name.slice(0, 3), roster: Array.from({ length: n }, (_, i) => pl(id + i)) });
const game = (id, mod, a = 'A', h = 'H') => ({ id, mod, events: [{ id: 'e1', t: 'pitch', r: 'B' }], teams: [a, h].map((t) => ({ teamId: t, name: t, short: t, roster: [pl(t + 0)] })) }); const copy = (x) => JSON.parse(JSON.stringify(x));
test('a new device gets everything back, empty teams with the same name are filled', () => {
  const f = copy(makeBackup([team('A', 'A'), team('H', 'H')], [game('g1', 5), game('g2', 6)], 9)); const teams = [{ id: 'x1', name: 'A', short: 'A', roster: [] }], games = [];
  const r = mergeBackup(teams, games, f); assert.deepEqual([r.added, r.updated, r.complete], [2, 0, true]); assert.deepEqual(teams.map((t) => [t.id, t.roster.length]), [['A', 2], ['H', 2]]);
});
test('the newer version of a game wins and nothing else is lost', () => {
  const f = copy(makeBackup([team('A', 'A')], [game('g1', 5), game('g2', 50)], 9)); const games = [game('g1', 20), game('g2', 6), game('g3', 1)], teams = [team('A', 'A', 3)];
  const r = mergeBackup(teams, games, f); assert.deepEqual(games.map((g) => [g.id, g.mod]), [['g1', 20], ['g2', 50], ['g3', 1]]); assert.deepEqual([r.added, r.updated, r.complete], [0, 1, false]); assert.equal(teams[0].roster.length, 3);
  const again = JSON.stringify([teams, games]); mergeBackup(teams, games, copy(f)); assert.equal(JSON.stringify([teams, games]), again);
});
test('damaged or foreign files change nothing', () => { for (const f of [null, {}, { scorerBackup: 1, teams: [], games: [{ id: 'x' }] }, { scorerBackup: 1, teams: [], games: [{ ...game('g1', 1), id: '"><img>' }] }]) { const games = [game('g', 1)], teams = []; assert.throws(() => mergeBackup(teams, games, f)); assert.equal(games.length, 1); } });
test('reminder counts changed games, not the demo', () => assert.deepEqual(notBackedUp([game('g1', 5), game('g2', 15), game('demo-1', 99)], 10).map((g) => g.id), ['g2']));
