// Random games: the books must balance whatever happens.
import test from 'node:test'; import assert from 'node:assert/strict';
import { reduce, suggest, tidy } from '../js/engine.js'; import { PRESETS } from '../js/rules.js'; import { sheetSvg } from '../js/sheet.js';
function rng(a) { return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32; }; }
for (const preset of ['u10', 'u10oem', 'u12', 'free']) test(`books balance: ${preset}`, () => {
  for (let seed = 1; seed <= 40; seed++) {
    const r = rng(seed * 7919); const pick = (l) => l[Math.floor(r() * l.length)]; const rules = { ...PRESETS.find((p) => p.id === preset).rules };
    const n = rules.fielders; const team = (k) => { const roster = Array.from({ length: n }, (_, i) => ({ id: k + i, no: i, name: k + i })); return { teamId: k, name: k, roster, order: roster.map((p) => p.id), def: Object.fromEntries(roster.map((p, i) => [i + 1, p.id])) }; };
    const g = { meta: { date: '2026-05-01' }, rules, teams: [team('a'), team('h')], events: [], er: {} }; let id = 0; const add = (e) => g.events.push({ id: `e${id++}`, ...e });
    for (let i = 0; i < 90; i++) {
      const s = reduce(g); if (s.halfOver) { add({ t: 'next' }); continue; }
      if (r() < 0.3) add({ t: 'pitch', r: s.strikes < 2 ? pick(['B', 'S', 'F', 'W']) : 'F' });
      const on = [3, 2, 1].filter((b) => s.bases[b]);
      if (on.length && r() < 0.15) { const b = on[0]; add({ t: 'run', moves: [r() < 0.5 ? { from: b, to: b + 1, how: pick(['SB', 'WP', 'PB']) } : { from: b, to: 0, how: 'CS', f: [2, 5] }] }); continue; }
      let k = pick(['1B', '1B', '2B', '3B', 'HR', 'BB', 'HP', 'K', 'K', 'GO', 'GO', 'FO', 'E', 'FC', 'SF', 'CI']); if ((k === 'FC' && !on.length) || (k === 'SF' && (!s.bases[3] || s.outs === 2))) k = 'GO';
      add(tidy({ t: 'play', k, f: { GO: [6, 3], FO: [8], SF: [9], E: [5], FC: [6, 4] }[k] || [], ...suggest(s, k) }));
    }
    const s = reduce(g); assert.deepEqual(s.problems, [], `${preset} ${seed}`);
    for (const t of [0, 1]) {
      const pas = s.pas.filter((p) => p.team === t); const live = s.half === t && !s.halfOver ? s.bases.filter(Boolean).length + s.stranded : 0;
      assert.equal(pas.length, s.line[t].reduce((a, l) => a + l.r + l.lob, 0) + pas.filter((p) => p.out).length + live, `PA ${preset} ${seed}`);
      assert.equal(s.line[t].reduce((a, l) => a + l.r, 0), s.score[t]);
      const ids = g.teams[1 - t].roster.map((p) => p.id); const outs = pas.filter((p) => p.out).length;
      assert.equal(ids.reduce((a, p) => a + ((s.fld[p] || {}).PO || 0), 0), outs, 'PO');
      const mine = Object.entries(s.pit).filter(([p]) => ids.includes(p) || p === `COACH${1 - t}`).map(([, p]) => p);
      assert.equal(mine.reduce((a, p) => a + (p.outs || 0), 0), outs, 'IP'); assert.equal(mine.reduce((a, p) => a + (p.R || 0), 0), s.score[t], 'R');
      assert.ok(mine.every((p) => (p.ER || 0) <= (p.R || 0)), 'ER'); assert.doesNotMatch(sheetSvg(g, s, t), /NaN|undefined|please check/, `sheet ${preset} ${seed}`);
    }
  }
});
