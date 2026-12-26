// Sabermetrics on top of the engine's counters. Works for one game or a season.
import { reduce } from './engine.js';

const add = (a, b) => { for (const k in b) { if (typeof b[k] === 'number') a[k] = (a[k] || 0) + b[k]; else if (k === 'outs' && b[k]) a[k] = add(a[k] || {}, b[k]); } return a; };
const div = (a, b) => (b ? a / b : null);

// Fixed linear weights (MLB average). Good for comparing within a team, not across leagues.
const W = { BB: 0.69, HP: 0.72, S: 0.88, D: 1.25, T: 1.58, HR: 2.03 };

export function batLine(b) {
  const g = (k) => b[k] || 0; const singles = g('H') - g('2B') - g('3B') - g('HR');
  const obp = div(g('H') + g('BB') + g('HP'), g('AB') + g('BB') + g('HP') + g('SF')); const slg = div(g('TB'), g('AB'));
  return {
    ...b, AVG: div(g('H'), g('AB')), OBP: obp, SLG: slg, OPS: obp === null ? null : obp + (slg || 0),
    ISO: slg === null ? null : slg - g('H') / g('AB'),
    BABIP: div(g('H') - g('HR'), g('AB') - g('K') - g('HR') + g('SF')),
    wOBA: div(W.BB * g('BB') + W.HP * g('HP') + W.S * singles + W.D * g('2B') + W.T * g('3B') + W.HR * g('HR'), g('AB') + g('BB') + g('SF') + g('HP')),
    Kp: div(g('K'), g('PA')), BBp: div(g('BB'), g('PA')), CON: g('UNK') ? null : g('SW') || g('BIP') ? 1 - g('MISS') / (g('SW') + g('BIP')) : null, PPA: div(g('NP'), g('PA')),
  };
}
export function pitLine(p, innings) {
  const g = (k) => p[k] || 0; const i = g('outs') / 3;
  return { ...p, ERA: div(g('ER') * innings, i), WHIP: div(g('BB') + g('H'), i), STp: div(g('ST'), g('NP')), KBB: div(g('K'), g('BB')), KBF: div(g('K'), g('BF')), PBF: div(g('NP'), g('BF')) };
}
export function fldLine(f) { const n = (f.PO || 0) + (f.A || 0) + (f.E || 0); return { ...f, FLD: n ? ((f.PO || 0) + (f.A || 0)) / n : null }; }

// split: '' all, 'P' kid pitching, 'C' coach pitching
export function collect(games, teamId, split = '') {
  const out = { bat: {}, pit: {}, fld: {}, names: {}, balls: [], games: 0, innings: 6 };
  for (const g of games) for (const t of [0, 1]) {
    if (g.teams[t].teamId !== teamId) continue;
    const s = reduce(g); out.games++; out.innings = g.rules.innings;
    const ids = new Set(g.teams[t].roster.map((p) => { out.names[p.id] = p; return p.id; }));
    const seen = new Set();
    for (const key in s.bat) {
      const [pid, m] = key.split('|'); if (!ids.has(pid) || (split && m !== split)) continue;
      add(out.bat[pid] ||= {}, s.bat[key]); if (s.bat[key].PA && !seen.has(pid)) { seen.add(pid); out.bat[pid].G = (out.bat[pid].G || 0) + 1; }
    }
    const plays = Object.fromEntries(g.events.filter((e) => e.bb || e.q || e.spot).map((e) => [e.id, e])); // expert mode only
    for (const pa of s.pas) { const e = plays[pa.id]; if (e && pa.team === t && ids.has(pa.pid) && (!split || (pa.coach ? 'C' : 'P') === split) && out.bat[pa.pid]) { out.balls.push({ pid: pa.pid, bb: e.bb, q: e.q, spot: e.spot, hit: ['1B', '2B', '3B', 'HR'].includes(e.k) }); add(out.bat[pa.pid], { BB_ALL: 1 }); } }
    for (const pid in s.pit) if (ids.has(pid)) add(out.pit[pid] ||= {}, s.pit[pid]);
    for (const pid in s.fld) if (ids.has(pid)) add(out.fld[pid] ||= {}, s.fld[pid]);
  }
  for (const k in out.bat) out.bat[k] = batLine(out.bat[k]);
  for (const k in out.pit) out.pit[k] = pitLine(out.pit[k], out.innings);
  for (const k in out.fld) out.fld[k] = fldLine(out.fld[k]);
  return out;
}

export function pitchesOnDay(games, date, exceptId) {
  const n = {};
  for (const g of games) if (g.id !== exceptId && g.meta.date === date) { const s = reduce(g); for (const p in s.pit) n[p] = (n[p] || 0) + (s.pit[p].NP || 0); }
  return n;
}
