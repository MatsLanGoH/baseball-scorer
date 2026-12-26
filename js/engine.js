// The whole game is a list of events. reduce() replays them, so any event can be
// changed, inserted or removed later and everything else follows.
// No browser APIs in here: it also runs under node for the tests.

export const HITS = { '1B': 1, '2B': 2, '3B': 3, HR: 4 };
const NO_AB = new Set(['BB', 'IBB', 'HP', 'SH', 'SF', 'CI', '?', 'TIE']);
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];

const inc = (o, k, n = 1) => { o[k] = (o[k] || 0) + n; };
export const other = (t) => 1 - t;
export const when = (s) => `${s.inning}${s.half ? 'B' : 'T'}${s.paInHalf + 1}`;

function newLine() { return { r: 0, h: 0, e: 0, lob: 0, played: false }; }

function start(game) {
  const s = {
    rules: game.rules, inning: 1, half: 0, outs: 0, bases: [null, null, null, null],
    balls: 0, strikes: 0, pn: 0, order: [[], []], def: [{}, {}], dh: [false, false], idx: [0, 0], score: [0, 0],
    line: [[newLine()], [newLine()]], pas: [], rows: [[], []], col: [1, 1], cols: [[], []],
    pitcherRows: [[], []], bat: {}, pit: {}, fld: {}, cat: {}, teamDP: [0, 0],
    walks: 0, hbp: 0, runsHalf: 0, stranded: 0, paInHalf: 0, errOuts: 0, errFrom: {}, coachForce: null,
    halfOver: null, over: null, problems: [], opens: [], log: [], pending: [], started: false,
    lastPA: [null, null], pitchChange: null,
  };
  for (const t of [0, 1]) {
    s.order[t] = [...game.teams[t].order];
    s.def[t] = { ...game.teams[t].def }; if (s.def[t].DH) s.dh[t] = true;
    s.rows[t] = s.order[t].map((pid) => [{ pid, stints: [{ pos: posOf(s, t, pid), at: '1T1' }] }]);
  }
  s.cols[0].push({ inning: 1, first: true });
  s.cols[1].push({ inning: 1, first: true });
  return s;
}

export function posOf(s, t, pid) {
  for (const p in s.def[t]) if (s.def[t][p] === pid) return p;
  return '';
}
export const batTeam = (s) => s.half;
export const fldTeam = (s) => other(s.half);
export function batter(s) { const t = batTeam(s); const o = s.order[t]; return o.length ? o[s.idx[t] % o.length] : null; }
export function isCoach(s) {
  if (s.coachForce !== null) return s.coachForce;
  const r = s.rules;
  return (r.coachFrom > 0 && s.inning >= r.coachFrom) || (r.coachAfter > 0 && s.walks >= r.coachAfter);
}
export function pitcher(s) { return isCoach(s) ? 'COACH' : (s.def[fldTeam(s)]['1'] || null); }
const mode = (s) => (isCoach(s) ? 'C' : 'P');

function stat(map, pid, m) {
  if (!pid) return {};
  const key = m ? `${pid}|${m}` : pid;
  return (map[key] ||= {});
}
function pitStat(s) {
  const p = pitcher(s); const t = fldTeam(s);
  const id = p === 'COACH' ? `COACH${t}` : p;
  if (!id) return {};
  if (!s.pit[id]) { s.pit[id] = { team: t, first: when(s) }; s.pitcherRows[t].push({ pid: id, at: when(s) }); }
  return s.pit[id];
}
const pitId = (s) => { const p = pitcher(s); return p === 'COACH' ? `COACH${fldTeam(s)}` : p; };

function fielder(s, pos, what) {
  const t = fldTeam(s); const pid = s.def[t][String(pos)];
  if (pid) inc(stat(s.fld, pid), what);
}
// chain [6,4,3]: 6 and 4 assist, 3 puts out
function creditOut(s, chain) {
  if (!chain || !chain.length) return false;
  const po = chain[chain.length - 1];
  for (const p of new Set(chain.slice(0, -1))) if (p !== po || chain.length > 2) fielder(s, p, 'A');
  fielder(s, po, 'PO');
  return true;
}
function creditError(s, chain) {
  if (!chain || !chain.length) return;
  for (const p of new Set(chain.slice(0, -1))) fielder(s, p, 'A');
  fielder(s, chain[chain.length - 1], 'E');
}

export function chainText(k, f) {
  f = f || [];
  const c = f.join('-') || '?';
  switch (k) {
    case 'GO': return f.length === 1 ? `U${f[0]}` : c;
    case 'FO': return f.length > 1 ? c : `F${c}`;
    case 'K': return f.length > 1 ? `K ${c}` : 'K';
    case 'SF': return `SF${c}`;
    case 'SH': return `SH ${f.length === 1 ? 'U' + f[0] : c}`;
    case 'E': return f.length > 1 ? `${f.slice(0, -1).join('-')}-E${f.at(-1)}` : `E${c}`;
    case 'CI': return 'CI e2';
    case 'OBR': return `OBR ${f.length === 1 ? 'U' + f[0] : c}`;
    default: return k;
  }
}
// Text for one advance or out of a runner; slot = batting position at the plate
export function moveText(m, slot) {
  const f = m.f || []; const c = f.join('-') || '?';
  const par = (x) => (m.par ? `(${x})` : x);
  if (m.to === 0) {
    switch (m.how) {
      case 'CS': return `CS ${c}`;
      case 'PK': return `PK ${c}`;
      case 'AP': return `AP ${c}`;
      case 'OBR': return `OBR ${f.length === 1 ? 'U' + f[0] : c}`;
      default: return f.length === 1 ? `U${f[0]}` : c;
    }
  }
  switch (m.how) {
    case 'E': return par(f.length > 1 ? `${f.slice(0, -1).join('-')}-E${f.at(-1)}` : `E${c}`);
    case 'e': return par(`e${c}`);
    case 'SB': return `SB${slot}`;
    case 'WP': case 'PB': case 'BK': return par(`${m.how}${slot}`);
    case 'FC': return 'FC';
    case 'ADJ': return '*';
    default: return `X${slot}`;
  }
}

function problem(s, ev, text) { s.problems.push({ id: ev.id, text }); }

function out(s, ev, pa, atBase, text, chain) {
  s.outs++;
  if (s.outs > 3) problem(s, ev, `That would be out number ${s.outs} in this half inning.`);
  pa.out = { n: s.outs, at: atBase };
  (pa.marks[atBase] ||= []).push(text);
  creditOut(s, chain);
  playedOut(s, 1);
}
// innings played and pitched are counted in outs
function playedOut(s, n) {
  const t = fldTeam(s); const coach = isCoach(s);
  for (const pos in s.def[t]) {
    if (pos === 'DH') continue; // bats, but does not play in the field
    const f = stat(s.fld, s.def[t][pos]);
    f.outs ||= {};
    inc(f.outs, pos === '1' && coach ? '1C' : pos, n);
  }
  inc(pitStat(s), 'outs', n);
}

function capped(s, ev) {
  const r = s.rules;
  if (!r.inningMercy || s.inning > r.innings - r.inningMercyFreeLast) return false;
  return s.runsHalf >= r.inningMercy && !(ev.k === 'HR' && ev.fence);
}

function score(s, ev, runner, text) {
  const t = batTeam(s); const pa = runner.pa;
  (pa.marks[4] ||= []).push(text);
  if (capped(s, ev)) { pa.marks[4].push('✕'); pa.reached = 3; pa.noCount = true; s.stranded++; return false; }
  pa.run = true; pa.reached = 4; pa.resp = runner.resp;
  s.score[t]++; s.runsHalf++; s.line[t][s.inning - 1].r++;
  inc(stat(s.bat, runner.pid, runner.m), 'R');
  if (runner.resp) inc(s.pit[runner.resp] || {}, 'R');
  s.pending.push(runner);
  return true;
}

// Earned runs, reconstructed without errors and passed balls. "v" is the base the
// runner would hold in a clean inning; it can still catch up on later hits.
// A relief pitcher gets no benefit from errors made before he came in (9.16 i).
const cleanOver = (s, r, outs) => outs + s.errOuts - (s.errFrom[r.resp] || 0) >= 3;
function settleEarned(s, outs) {
  for (const r of s.pending) if (r.v >= 4 && !r.never && !cleanOver(s, r, outs)) r.pa.earned = true;
}

function move(s, ev, m, slot) {
  const r = s.bases[m.from];
  if (!r) { problem(s, ev, `Nobody is on ${m.from}B at this point.`); return null; }
  const text = moveText(m, slot);
  s.bases[m.from] = null;
  if (m.to === 0) {
    const at = Math.min(m.at || m.from + 1, 4);
    out(s, ev, r.pa, m.how === 'PK' || m.how === 'AP' ? (m.at || m.from) : at, (ev.dp ? 'DP ' : '') + text, m.f);
    if (m.how === 'CS') inc(stat(s.bat, r.pid, r.m), 'CS');
    if (m.how === 'CS') inc(stat(s.cat, s.def[fldTeam(s)]['2']), 'CS');
    return { r, scored: false };
  }
  const n = m.to - m.from;
  const helped = m.how === 'E' || m.how === 'e' || m.how === 'PB';
  if (!helped) r.v += n;
  if (m.how === 'SB') { inc(stat(s.bat, r.pid, r.m), 'SB', n); inc(stat(s.cat, s.def[fldTeam(s)]['2']), 'SB', n); }
  if ((m.how === 'E' || m.how === 'e') && !m.par) {
    s.line[fldTeam(s)][s.inning - 1].e++;
    if (m.how === 'E') { s.errOuts++; r.never = true; creditError(s, m.f); } else creditError(s, (m.f || []).slice(-1));
  }
  if (!m.par && m.how === 'WP') inc(pitStat(s), 'WP');
  if (!m.par && m.how === 'BK') inc(pitStat(s), 'BK');
  if (!m.par && m.how === 'PB') inc(stat(s.cat, s.def[fldTeam(s)]['2']), 'PB');
  if (m.to >= 4) return { r, scored: score(s, ev, r, text) };
  (r.pa.marks[m.to] ||= []).push(text);
  r.pa.reached = Math.max(r.pa.reached, m.to);
  if (s.bases[m.to]) problem(s, ev, `Two runners on ${m.to}B.`);
  s.bases[m.to] = r;
  return { r, scored: false };
}

function resetCount(s) { s.balls = 0; s.strikes = 0; s.pn = 0; }

function newPA(s, ev, k) {
  const t = batTeam(s); const slot = s.idx[t] % s.order[t].length;
  // same batter twice in one half inning: move one column to the right
  if (s.pas.some((p) => p.team === t && p.inning === s.inning && p.slot === slot && p.col === s.col[t])) {
    s.col[t]++; s.cols[t].push({ inning: s.inning, first: false });
  }
  const pa = {
    id: ev.id, team: t, inning: s.inning, slot, pid: batter(s), pitcher: pitId(s), coach: isCoach(s), k, f: ev.f || [],
    marks: {}, reached: 0, out: null, run: false, earned: false, rbi: 0, col: s.col[t], open: !!ev.open, endHalf: false,
    pitcherLine: s.pitchChange === t, pitches: 0,
  };
  if (s.pitchChange === t) s.pitchChange = null;
  s.pas.push(pa); s.lastPA[t] = pa;
  return pa;
}

function isForceDP(ev) { return ev.dp && ev.k === 'GO' && ev.moves.some((m) => m.to === 0 && (!m.at || m.at === m.from + 1)); }

function play(s, ev) {
  const t = batTeam(s);
  if (!s.order[t].length) { problem(s, ev, 'No lineup.'); return; }
  const k = ev.k; const slot = (s.idx[t] % s.order[t].length) + 1; const pid = batter(s); const m = mode(s);
  const moves = [...(ev.moves || [])].sort((a, b) => b.from - a.from);
  const p = pitStat(s); const b = stat(s.bat, pid, m);
  const pa = newPA(s, ev, k);
  const outsBefore = s.outs;

  // pitches that must have happened even if nobody tapped them
  let miss = 0;
  if (k === 'K') miss = Math.max(0, 3 - s.strikes);
  else if (k === 'BB') miss = Math.max(0, 4 - s.balls);
  else if (k !== 'IBB' && k !== '?' && !ev.noPitch) miss = 1;
  inc(p, 'NP', miss); if (k !== 'BB' && k !== 'HP') inc(p, 'ST', miss);
  if (k === 'K' && s.strikes < 3) p.approx = true;
  if (k === 'BB' && s.balls < 4) p.approx = true;
  pa.pitches = s.pn + miss;

  if (k !== '?') {
    inc(b, 'PA'); inc(p, 'BF'); inc(b, 'NP', pa.pitches);
    if (!NO_AB.has(k)) { inc(b, 'AB'); inc(p, 'AB'); }
    if (HITS[k]) { inc(b, 'H'); inc(p, 'H'); inc(b, 'TB', HITS[k]); s.line[t][s.inning - 1].h++; if (k !== '1B') { inc(b, k); inc(p, k); } }
    if (k === 'K') { inc(b, 'K'); inc(p, 'K'); }
    if (k === 'BB' || k === 'IBB') { inc(b, 'BB'); inc(p, 'BB'); s.walks++; }
    if (k === 'HP') { inc(b, 'HP'); inc(p, 'HP'); s.walks++; s.hbp++; }
    if (k === 'SH') { inc(b, 'SH'); inc(p, 'SH'); }
    if (k === 'SF') { inc(b, 'SF'); inc(p, 'SF'); }
    if (k === 'CI') { inc(b, 'CI'); inc(p, 'CI'); }
    if (k === 'GO' || (k === 'SH' && ev.bat === 0)) inc(b, 'GB'); if (k === 'FO' || k === 'SF') inc(b, 'FB');
    if (HITS[k] || ['GO', 'FO', 'E', 'FC', 'SF', 'SH'].includes(k)) inc(b, 'BIP');
  }

  let runs = 0; let dpOut = null;
  // the batter's out comes first in the books unless a runner was forced before him
  const runnerOutFirst = moves.some((x) => x.to === 0) && k === 'GO';
  const batterOut = () => {
    if (ev.bat !== 0) return;
    const chain = k === 'K' && !(ev.f || []).length ? [2] : ev.f;
    out(s, ev, pa, 1, (ev.dp ? 'DP ' : '') + chainText(k, ev.f), chain);
  };
  if (!runnerOutFirst) batterOut();
  // A runner may not land on a base that is still taken, so go from third to first.
  for (const mv of moves) {
    const x = move(s, ev, mv, slot);
    if (!x) continue;
    if (mv.to === 0 && k === 'FC') dpOut = x.r;
    if (x.scored && (!mv.how || mv.how === 'X') && (mv.from === 3 || !(k === 'E' || (k === 'SH' && ev.batHow === 'E')))) runs++; // on an error only the runner from third can be batted in
  }
  if (runnerOutFirst) batterOut();

  if (ev.bat > 0) {
    const r = { pid, pa, m, resp: pitId(s), v: 0, never: false };
    if (dpOut) { r.resp = dpOut.resp; r.v = 0; }
    const base = HITS[k] || 1;
    pa.reached = Math.min(ev.bat, 4);
    let label = k === 'K' ? `K ${ev.batHow || ''}`.trim() : chainText(k, ev.f);
    if (k === 'SF') label = `SF E${(ev.f || []).at(-1) ?? '?'}`;
    if (k === 'SH') label = `SH ${ev.batHow === 'E' ? 'E' + ((ev.f || []).at(-1) ?? '?') : 'FC'}`;
    (pa.marks[HITS[k] && k !== 'HR' ? base : k === 'HR' ? 4 : 1] ||= []).push(label);
    if (k === '?') { r.never = true; }
    if (k === 'E' || k === 'SF' || (k === 'SH' && ev.batHow === 'E')) { // SF with the batter safe: the fly was dropped
      r.never = true; s.errOuts++; s.line[fldTeam(s)][s.inning - 1].e++; creditError(s, ev.f);
    } else if (k === 'CI') { r.never = true; s.line[fldTeam(s)][s.inning - 1].e++; fielder(s, 2, 'E'); } else if (k === 'K') {
      if (ev.batHow === 'PB') { r.never = true; s.errOuts++; inc(stat(s.cat, s.def[fldTeam(s)]['2']), 'PB'); }
      if (ev.batHow === 'WP') { r.v = 1; inc(p, 'WP'); }
      if (ev.batHow === 'E2') { r.never = true; s.errOuts++; s.line[fldTeam(s)][s.inning - 1].e++; fielder(s, 2, 'E'); }
    } else r.v = base;
    // extra bases of the batter after the hit itself
    const natural = k === 'HR' ? 4 : base;
    if (ev.bat > natural) {
      const how = ev.xHow || 'FC';
      const xf = (ev.xf || []).at(-1); const same = [...(k === 'E' || k === 'SF' || (k === 'SH' && ev.batHow === 'E') ? [(ev.f || []).at(-1)] : []), ...moves.filter((x) => x.to && (x.how === 'E' || x.how === 'e') && !x.par).map((x) => (x.f || []).at(-1))].some((f) => !f || !xf || f === xf); // one fielder, one play: still the same error
      if (how === 'e') { if (!same) { s.line[fldTeam(s)][s.inning - 1].e++; creditError(s, (ev.xf || []).slice(-1)); } } else r.v += ev.bat - natural;
      const txt = how === 'e' ? `e${(ev.xf || []).at(-1) ?? '?'}` : 'FC';
      if (ev.bat < 4) (pa.marks[ev.bat] ||= []).push(txt); else pa.xText = txt;
    }
    if (ev.bat >= 4) {
      const t4 = k === 'HR' ? null : pa.xText || 'X';
      const had = pa.marks[4] ? [...pa.marks[4]] : [];
      const ok = score(s, ev, r, t4 || '');
      if (!t4) pa.marks[4] = had.concat(ok ? [] : ['✕']);
      if (ok && k === 'HR') runs++;
    } else {
      if (s.bases[ev.bat]) problem(s, ev, `Two runners on ${ev.bat}B.`);
      s.bases[ev.bat] = r;
    }
  }
  if (ev.dp) {
    s.teamDP[fldTeam(s)]++;
    const who = new Set([...(ev.bat === 0 ? ev.f || [] : []), ...moves.filter((x) => x.to === 0).flatMap((x) => x.f || [])]);
    for (const q of who) fielder(s, q, 'DP');
    if (k === 'GO') inc(b, 'GDP');
  }
  let rbi = runs;
  if (isForceDP(ev) || k === '?' || k === 'K' || (k === 'E' && outsBefore === 2)) rbi = 0;
  if (typeof ev.rbi === 'number') rbi = ev.rbi;
  pa.rbi = rbi; inc(b, 'RBI', rbi);
  // hits push back-filled runners along in the clean version of the inning
  // a runner thrown out after a hit or walk does not undo the runs that scored before him; an out of the batter or a force does
  const outsFor = ev.bat > 0 && k !== 'FC' ? outsBefore : s.outs;
  if (HITS[k]) for (const r of s.pending) if (r.v < 4 && r.pa !== pa && !cleanOver(s, r, outsFor)) r.v += HITS[k];
  settleEarned(s, outsFor);

  s.idx[t]++; s.paInHalf++; resetCount(s);
}

function closeHalf(s) {
  const t = batTeam(s);
  s.line[t][s.inning - 1].lob = s.bases.filter(Boolean).length + s.stranded;
  s.line[t][s.inning - 1].played = true;
  const last = [...s.pas].reverse().find((p) => p.team === t && p.inning === s.inning);
  if (last) last.endHalf = true;
}

function checkEnds(s, ev) {
  const r = s.rules;
  if (s.halfOver) return;
  if (s.outs >= 3) s.halfOver = '3 outs';
  else if (r.inningMercy && s.inning <= r.innings - r.inningMercyFreeLast && s.runsHalf >= r.inningMercy) s.halfOver = `${r.inningMercy} runs in the inning`;
  s.over = gameOver(s);
  if (s.halfOver) closeHalf(s);
}

export function gameOver(s) {
  const r = s.rules; const [a, h] = s.score; const n = s.inning;
  const topDone = s.half === 0 && s.halfOver; const botDone = s.half === 1 && s.halfOver;
  for (const [lead, from] of [[r.mercyDiff, r.mercyAfter], [r.mercy2Diff, r.mercy2After]]) {
    if (!(lead > 0) || n < from) continue;
    if (h - a >= lead && (topDone || s.half === 1)) return `Mercy rule (${h - a} runs)`;
    if (a - h >= lead && botDone) return `Mercy rule (${a - h} runs)`;
  }
  if (n >= r.innings) {
    if (h > a && (topDone || s.half === 1)) return 'Home team leads in the last inning';
    if (botDone && h !== a) return 'Last inning complete';
  }
  return null;
}

function nextHalf(s, ev) {
  if (!s.halfOver) {
    closeHalf(s);
    if (!ev.reason) problem(s, ev, `Half inning ended with only ${s.outs} outs.`);
  }
  s.half = other(s.half); if (s.half === 0) s.inning++;
  const t = batTeam(s);
  if (!s.line[t][s.inning - 1]) s.line[t][s.inning - 1] = newLine();
  if (!s.line[other(t)][s.inning - 1]) s.line[other(t)][s.inning - 1] = newLine();
  if (s.inning > 1) { s.col[t]++; s.cols[t].push({ inning: s.inning, first: true }); }
  s.outs = 0; s.bases = [null, null, null, null]; resetCount(s);
  s.walks = 0; s.hbp = 0; s.runsHalf = 0; s.stranded = 0; s.paInHalf = 0; s.errOuts = 0; s.errFrom = {}; s.pending = []; s.coachForce = null; s.halfOver = null; s.over = null;
  if (s.rules.tiebreak && (s.inning > s.rules.innings || ev.tie) && s.order[t].length > 1) {
    const n = s.order[t].length; const keep = s.idx[t];
    for (const [back, b] of [[2, 2], [1, 1]]) {
      s.idx[t] = keep - back + n * 2;
      const pa = newPA(s, { id: `${ev.id}-t${b}` }, 'TIE'); pa.reached = b; pa.marks[b] = ['TIE'];
      s.bases[b] = { pid: pa.pid, pa, m: mode(s), resp: pitId(s), v: 0, never: true };
    }
    s.idx[t] = keep;
  }
}

function lineup(s, ev) {
  const t = ev.team; const at = s.halfOver && s.half !== t ? `${s.inning + (s.half ? 1 : 0)}${s.half ? 'T' : 'B'}1` : when(s);
  const oldP = s.def[t]['1'];
  ev.order.forEach((pid, i) => {
    const old = s.order[t][i];
    if (old === undefined) { s.rows[t][i] = [{ pid, stints: [{ pos: '', at }] }]; return; }
    if (old !== pid) {
      s.rows[t][i].push({ pid, stints: [], sub: true });
      for (const r of s.bases) if (r && r.pid === old && batTeam(s) === t) r.pid = pid;
    }
  });
  if (ev.order.length < s.order[t].length) s.idx[t] %= s.order[t].length;
  s.order[t] = [...ev.order]; s.def[t] = { ...ev.def }; if (s.def[t].DH) s.dh[t] = true;
  s.order[t].forEach((pid, i) => {
    const row = s.rows[t][i].at(-1); const pos = posOf(s, t, pid); const last = row.stints.at(-1);
    if (!last || last.pos !== pos) {
      if (last && last.at === at) last.pos = pos; else row.stints.push({ pos, at });
    }
  });
  if (oldP !== s.def[t]['1'] && oldP && !isCoach(s) && s.half !== t && s.paInHalf > 0) s.pitchChange = other(t);
}

function pitch(s, ev) {
  const p = pitStat(s); const b = stat(s.bat, batter(s), mode(s));
  inc(p, 'NP'); s.pn++; s.started = true;
  if (ev.r === 'B') { s.balls++; } else {
    inc(p, 'ST'); inc(b, 'SEEN');
    if (ev.r === 'F') { inc(b, 'SW'); if (s.strikes < 2) s.strikes++; } else { if (ev.r === 'W') { inc(b, 'SW'); inc(b, 'MISS'); } if (ev.r === 'T') inc(b, 'UNK'); s.strikes++; }
  }
}

function adjust(s, ev) {
  if (typeof ev.outs === 'number') { playedOut(s, ev.outs - s.outs); s.outs = ev.outs; }
  if (ev.bases) {
    const t = batTeam(s); const next = [null, null, null, null];
    for (const b of [1, 2, 3]) {
      const pid = ev.bases[b]; if (!pid) continue;
      let r = s.bases.find((x) => x && x.pid === pid);
      if (!r) {
        // attach to the latest plate appearance of that player, else open a new box
        const pa = [...s.pas].reverse().find((x) => x.pid === pid && x.inning === s.inning && x.team === t && !x.run);
        r = { pid, pa: pa || { id: ev.id, marks: {}, reached: 0, slot: 0, team: t }, m: mode(s), resp: pitId(s), v: 0, never: true };
        r.pa.out = null;
      }
      if (r.pa.reached < b) { r.pa.reached = b; (r.pa.marks[b] ||= []).push('*'); }
      next[b] = r;
    }
    s.bases = next;
  }
  for (const t of [0, 1]) {
    // rh = runs of the batting team in this half: a total, so plays filled in before the correction are not counted twice
    const d = t === batTeam(s) && typeof ev.rh === 'number' ? ev.rh - s.runsHalf : (ev.runs || [])[t] || 0;
    if (d) { s.score[t] += d; s.line[t][s.inning - 1].r += d; if (t === batTeam(s)) s.runsHalf += d; }
  }
}

function apply(s, ev) {
  if (ev.open && !ev.open.done) s.opens.push({ id: ev.id, text: ev.open.text });
  const needsPlay = ev.t === 'pitch' || ev.t === 'play' || ev.t === 'run';
  if (needsPlay) s.errFrom[pitId(s)] ??= s.errOuts;
  if (needsPlay && s.halfOver) problem(s, ev, 'Entry after the half inning was over.');
  switch (ev.t) {
    case 'pitch': pitch(s, ev); break;
    case 'pc': { const p = s.pit[ev.pid] || pitStat(s); inc(p, 'NP', ev.n); break; }
    case 'play': s.started = true; play(s, ev); checkEnds(s, ev); break;
    case 'run': {
      const t = batTeam(s); const slot = (s.idx[t] % Math.max(1, s.order[t].length)) + 1;
      const outs = s.outs;
      for (const m of [...ev.moves].sort((a, b) => b.from - a.from)) move(s, ev, m, slot);
      settleEarned(s, outs);
      if (s.outs >= 3 && !s.halfOver) resetCount(s);
      checkEnds(s, ev); break;
    }
    case 'next': nextHalf(s, ev); break;
    case 'bat': s.idx[batTeam(s)] = ev.slot; resetCount(s); break;
    case 'lineup': lineup(s, ev); break;
    case 'coach': s.coachForce = ev.on; break;
    case 'adj': adjust(s, ev); checkEnds(s, ev); break;
    case 'end': s.ended = ev.reason || 'Ended'; if (!s.halfOver) closeHalf(s); break;
    default: break; // note
  }
}

export function reduce(game, upTo = game.events.length) {
  const s = start(game);
  for (let i = 0; i < Math.min(upTo, game.events.length); i++) {
    const ev = game.events[i];
    const before = { inning: s.inning, half: s.half, outs: s.outs, score: [...s.score], pid: batter(s), on: s.bases.map((r) => r && r.pid), balls: s.balls, strikes: s.strikes, slot: s.idx[s.half] };
    apply(s, ev);
    s.log.push({ ev, before, after: { outs: s.outs, score: [...s.score] } });
  }
  // earned runs last, so a manual decision always wins
  for (const pa of s.pas) if (pa.run) {
    const o = (game.er || {})[pa.id];
    if (typeof o === 'boolean') pa.earned = o;
    const p = s.pit[pa.resp]; if (p && pa.earned) inc(p, 'ER');
  }
  s.coach = isCoach(s); s.batter = batter(s); s.pitcher = pitId(s);
  return s;
}

// Suggested runner movement for a result, so most plays need no extra tap.
export function suggest(s, k) {
  const on = [1, 2, 3].filter((b) => s.bases[b]); const forced = [];
  for (let b = 1; b <= 3 && s.bases[b]; b++) forced.push(b);
  const by = (n, list) => list.map((b) => ({ from: b, to: Math.min(4, b + n) }));
  switch (k) {
    case 'BB': case 'IBB': case 'HP': case 'CI': return { bat: 1, moves: by(1, forced) };
    case '1B': return { bat: 1, moves: by(1, on) };
    case '2B': return { bat: 2, moves: by(2, on) };
    case '3B': return { bat: 3, moves: by(3, on) };
    case 'HR': return { bat: 4, moves: by(4, on) };
    case 'E': return { bat: 1, moves: by(1, forced).map((m) => ({ ...m, how: s.outs === 2 ? 'E' : 'X', par: s.outs === 2 })) };
    case 'FC': {
      const lead = forced.at(-1) ?? on.at(-1); if (!lead) return { bat: 1, moves: [] };
      return { bat: 1, moves: [...by(1, forced.filter((b) => b !== lead)), { from: lead, to: 0 }] };
    }
    case 'GO': return { bat: 0, moves: s.outs < 2 ? by(1, forced) : [] };
    case 'SH': return { bat: 0, moves: by(1, on) };
    case 'SF': return { bat: 0, moves: s.bases[3] ? [{ from: 3, to: 4 }] : [] };
    case '?': return { bat: null, moves: [] };
    default: return { bat: 0, moves: [] };
  }
}

// "6-4-3" typed as one chain becomes two outs: 6-4 on the runner, 4-3 on the batter.
export function tidy(ev) {
  if (ev.t !== 'play') return ev;
  const outs = ev.moves.filter((m) => m.to === 0); const f = ev.f || [];
  if (outs.length === 1 && !(outs[0].f || []).length) {
    if (ev.k === 'FC' && f.length) { outs[0].f = f; ev.f = []; }
    else if (ev.bat === 0 && f.length >= 3 && ev.k === 'GO') { outs[0].f = f.slice(0, -1); ev.f = f.slice(-2); }
    else if (ev.bat === 0 && f.length >= 2 && ev.k === 'FO') { outs[0].f = f; ev.f = f.slice(0, 1); }
  }
  ev.dp = outs.length + (ev.bat === 0 ? 1 : 0) === 2;
  return ev;
}

// Things the scorer should know right now. quiet = do not announce (SBO F 2.10.3).
export function hints(s, ctx = {}) {
  const r = s.rules; const h = []; const p = s.pit[s.pitcher];
  if (r.coachMax && s.coach && s.pn >= r.coachMax) h.push({ kind: 'warn', text: `${s.pn} coach pitches to this batter` });
  if (r.hbpWarn && s.hbp >= r.hbpWarn && !s.coach) h.push({ kind: 'warn', text: `${s.hbp} batters hit: the umpire may ask for a new pitcher` });
  if (p && !s.coach && r.pitchLimit) {
    const n = (p.NP || 0) + ((ctx.today || {})[s.pitcher] || 0);
    if (n >= r.pitchLimit) h.push({ kind: 'quiet', text: `Pitch limit ${r.pitchLimit} reached (${n})` });
    else if (n >= r.pitchLimit - 10) h.push({ kind: 'quiet', text: `${r.pitchLimit - n} pitches left until the limit` });
  }
  if (r.timeLimit && ctx.minutes >= r.timeLimit) h.push({ kind: 'warn', text: `Time limit of ${r.timeLimit} min reached: no new inning` });
  return h;
}

const ip = (outs) => `${Math.floor((outs || 0) / 3)}.${(outs || 0) % 3}`;
export { ip };
