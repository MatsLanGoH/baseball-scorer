import test from 'node:test'; import assert from 'node:assert/strict';
import { T, setLang, DE } from '../js/i18n.js'; import { steps, draw, FIELDS } from '../js/ground.js'; import { PRESETS, RULE_GROUPS, ruleGroups, matchesSbo } from '../js/rules.js';
test('English stays English, German finds its text and back', () => {
  setLang('en'); for (const k in DE) assert.equal(T(k), k); assert.equal(T('Mercy Rule (12 Runs)'), 'Mercy rule (12 runs)');
  setLang('de'); for (const k in DE) assert.equal(T(k), DE[k]); assert.equal(T('Mercy rule (12 runs)'), 'Mercy Rule (12 Runs)'); assert.equal(T('Pitch limit 65 reached (66)'), 'Pitch-Limit 65 erreicht (66)'); setLang('en');
});
test('translations keep their placeholders', () => { for (const k in DE) assert.deepEqual((DE[k].match(/\{\w+\}|#/g) || []).sort(), (k.match(/\{\w+\}|#/g) || []).sort(), k); });
test('field setup: SBO distances, square diamond, every step draws', () => {
  const v = (c, k) => steps(c).find((s) => s.k === k)?.v; assert.equal(v('U10', 'base'), '18.29 m'); assert.equal(v('U10', 'pitch'), '13.11 m'); assert.equal(v('U10', 'diag'), '25.86 m'); assert.equal(v('U12', 'pitch'), '14.02 m'); assert.equal(v('U14', 'base'), '24.38 m'); assert.equal(v('U12', 'circle'), undefined); assert.equal(v('Adult', 'base'), '27.43 m'); assert.equal(v('Adult', 'diag'), '38.79 m'); assert.equal(v('Adult', 'pitch'), '18.44 m');
  for (const c in FIELDS) for (const s of steps(c)) assert.doesNotMatch(draw(c, s.k), /NaN|undefined/, c + s.k);
});
test('presets agree with the SBO, changes are noticed', () => { for (const id of ['u16', 'u18', 'ad9', 'ad7']) { const r = PRESETS.find((p) => p.id === id).rules; for (const g of ruleGroups(r.age)) assert.equal(matchesSbo(g, r), true, g.id + id); } for (const g of RULE_GROUPS) for (const id of ['u10', 'u12', 'u14']) assert.equal(matchesSbo(g, PRESETS.find((p) => p.id === id).rules), true, g.id + id); assert.equal(matchesSbo(RULE_GROUPS[1], { ...PRESETS[0].rules, coachFrom: 4 }), false); });
