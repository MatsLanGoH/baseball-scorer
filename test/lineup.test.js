import test from 'node:test'; import assert from 'node:assert/strict';
import { place, swapPos, sub, enter, endDH, settle, before, setOrder, active, posText } from '../js/lineup.js';
import { reduce } from '../js/engine.js'; import { PRESETS } from '../js/rules.js'; import { sheetSvg } from '../js/sheet.js';
// a1..a9 bat, a9 plays nowhere but DH, p pitches
const base = () => { const L = { order: [], def: { 1: 'p', DH: 'a9' } }; for (let i = 1; i < 10; i++) L.order.push('a' + i); for (let q = 2; q < 10; q++) L.def[q] = 'a' + (q - 1); return L; };
const ok = (L) => { const seen = [...L.order]; assert.equal(new Set(seen).size, 9, seen.join()); assert.equal(seen.length, 9); for (const q in L.def) if (!(q === '1' && L.def.DH)) assert.ok(L.order.includes(L.def[q]), `${q} ${L.def[q]} bats`); if (!L.def.DH) assert.ok(L.order.includes(L.def['1'])); else if (L.def['1'] !== L.def.DH) assert.ok(!L.order.includes(L.def['1'])); };
const go = (L, live, fn) => { const w = before(L); fn(L); settle(L, live, w); return L; };
test('naming a DH before the game takes the pitcher out of the batting order', () => {
  const L = { order: ['p', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8'], def: { 1: 'p' } }; for (let q = 2; q < 10; q++) L.def[q] = 'a' + (q - 1);
  go(L, false, (l) => enter(l, 'x', 'DH', false)); ok(L); assert.equal(L.order[0], 'x'); assert.ok(active(L, 'p')); endDH(L); ok(L); assert.equal(L.order[0], 'p');
});
test('a fielder as DH first, then somebody new for the field', () => {
  const L = { order: ['p', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8'], def: { 1: 'p' } }; for (let q = 2; q < 10; q++) L.def[q] = 'a' + (q - 1);
  go(L, false, (l) => place(l, 'a8', 'DH')); go(L, false, (l) => enter(l, 'x', '9', false)); ok(L); assert.equal(L.order[0], 'x'); assert.equal(L.def.DH, 'a8');
});
test('before the game pitcher and fielder swap, the DH stays', () => { const L = go(base(), false, (l) => place(l, 'a5', '1')); ok(L); assert.equal(L.def.DH, 'a9'); assert.equal(L.order[4], 'p'); });
test('new pitcher and pinch hitter for the DH keep the DH', () => {
  const L = go(base(), true, (l) => enter(l, 'q', '1', true)); ok(L); assert.equal(L.def['1'], 'q'); assert.equal(L.def.DH, 'a9'); go(L, true, (l) => sub(l, 'a9', 'x')); ok(L); assert.equal(L.def.DH, 'x'); assert.equal(L.order[8], 'x');
});
test('the DH goes into the field: the pitcher bats for the player who leaves', () => { const L = go(base(), true, (l) => place(l, 'a9', '6')); ok(L); assert.equal(L.def.DH, undefined); assert.equal(L.order[4], 'p'); assert.equal(L.def['6'], 'a9'); });
test('a fielder pitches: the old pitcher takes the spot of the DH', () => { const L = go(base(), true, (l) => place(l, 'a5', '1')); ok(L); assert.equal(L.def.DH, undefined); assert.equal(L.order[8], 'p'); assert.equal(L.def['6'], 'p'); });
test('the DH pitches: no DH any more', () => { const L = go(base(), true, (l) => swapPos(l, 'p', 'a9')); ok(L); assert.equal(L.def['1'], 'a9'); assert.equal(L.def.DH, undefined); });
test('pitcher who bats as DH stays in as DH after a new pitcher comes', () => {
  const L = { order: ['p', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8'], def: { 1: 'p' } }; for (let q = 2; q < 10; q++) L.def[q] = 'a' + (q - 1);
  go(L, false, (l) => place(l, 'p', 'DH')); ok(L); assert.equal(posText(L, 'p'), '1/DH'); go(L, true, (l) => enter(l, 'q', '1', true)); ok(L); assert.equal(L.def.DH, 'p'); assert.equal(L.def['1'], 'q'); assert.equal(posText(L, 'p'), 'DH');
});
test('a new batting order keeps pitcher and DH', () => { const L = base(); setOrder(L, [...L.order].reverse()); settle(L, false, {}); ok(L); assert.equal(L.def['1'], 'p'); assert.equal(L.def.DH, 'a9'); });
test('any order of changes leaves nine batters and one pitcher', () => {
  let x = 7; const rnd = (n) => (x = (x * 48271) % 2147483647) % n; const all = [...base().order, 'p', 'x', 'y', 'z'];
  for (let g = 0; g < 400; g++) { const L = base(); const live = g % 2 > 0; for (let k = 0; k < 12; k++) go(L, live, (l) => { const a = all[rnd(13)], q = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'DH'][rnd(l.def.DH ? 10 : 9)]; if (l.def[q] === a) return; if (active(l, a)) place(l, a, q); else enter(l, a, q, live); }); assert.equal(new Set(L.order).size, 9, JSON.stringify(L)); if (L.def['1'] && !L.def.DH) assert.ok(L.order.includes(L.def['1']) , JSON.stringify(L)); }
});
const adult = (id) => PRESETS.find((p) => p.id === id).rules;
const team = (n) => { const L = base(); const m = (p) => n + p; return { name: n, roster: [...L.order, 'p', 'q'].map((p) => ({ id: m(p), no: '', name: m(p) })), order: L.order.map(m), def: Object.fromEntries(Object.entries(L.def).map(([q, p]) => [q, m(p)])) }; };
test('DH in a game: no fielding innings, pitchers get their own row on the sheet', () => {
  const g = { meta: {}, rules: adult('ad9'), teams: [team('v'), team('h')], events: ['GO', 'GO', 'GO'].map((k, i) => ({ id: 'e' + i, t: 'play', k, f: [6, 3], bat: 0, moves: [] })) }; const s = reduce(g);
  assert.equal(s.fld.ha9?.outs, undefined); assert.equal(s.fld.hp.outs['1'], 3); assert.equal(s.rows[1][8][0].stints[0].pos, 'DH'); const svg = sheetSvg(g, s, 1); assert.match(svg, />hp</); assert.match(svg, />P</); assert.doesNotMatch(svg, /NaN|undefined/);
});
test('two mercy levels: 20 after five, 10 after seven, 15 after four in a short game', () => {
  const at = (id, inning, lead) => { const g = { meta: {}, rules: adult(id), teams: [team('v'), team('h')], events: [{ id: 'x', t: 'adj', inning, half: 1, outs: 2, bases: {}, score: [lead, 0] }] }; const s = reduce(g); s.score = [lead, 0]; s.inning = inning; s.half = 1; s.halfOver = '3 outs'; return s; };
  return import('../js/engine.js').then(({ gameOver }) => { const y = (...a) => !!gameOver(at(...a)); assert.deepEqual([y('ad9', 5, 19), y('ad9', 5, 20), y('ad9', 4, 25), y('ad9', 6, 10), y('ad9', 7, 9), y('ad9', 7, 10), y('ad7', 4, 14), y('ad7', 4, 15), y('ad7', 5, 10), y('u16', 4, 30)], [false, true, false, false, false, true, false, true, true, false]); });
});
