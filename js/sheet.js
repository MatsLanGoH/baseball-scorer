// Draws the paper scoresheet (layout and notation as used in the DACH region) as SVG.
import { ROMAN, ip, posOf } from './engine.js';
import { T as tr } from './i18n.js';

export const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const W = 1400, H = 990, X0 = 18, X1 = 1382;
const OFF = ['PA', 'AB', 'R', 'RBI', 'H', '2B', '3B', 'HR', 'K', 'BB', 'HP', 'SH', 'SF', 'SB', 'CS'];
const PIT = ['BF', 'AB', 'R', 'ER', 'H', '2B', '3B', 'HR', 'K', 'BB', 'HP', 'SH', 'SF', 'WP', 'BK', 'NP'];

const sum = (s, pid) => { const o = {}; for (const m of ['P', 'C']) { const b = s.bat[`${pid}|${m}`] || {}; for (const k in b) o[k] = (o[k] || 0) + b[k]; } return o; };

export function cellSvg(pa, x, y, w, h) {
  const cx = x + w / 2, cy = y + h / 2, d = Math.min(w, h) * 0.19;
  const P = [[cx, cy + d], [cx + d, cy], [cx, cy - d], [cx - d, cy], [cx, cy + d]];
  let o = '';
  if (pa.open) o += `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${h - 3}" fill="#ffe9b8" stroke="#c77700" stroke-dasharray="4 3"/>`;
  if (pa.run) {
    o += `<polygon points="${P.slice(0, 4).join(' ')}" fill="${pa.earned ? '#111' : '#fff'}" stroke="#111" stroke-width="2"/>`;
    if (!pa.earned) o += `<polygon points="${P[0]} ${P[1]} ${P[2]}" fill="#111"/>`;
  } else {
    o += `<polygon points="${P.slice(0, 4).join(' ')}" fill="none" stroke="#bbb" stroke-width=".8"/>`;
    if (pa.reached) o += `<polyline points="${P.slice(0, pa.reached + 1).join(' ')}" fill="none" stroke="#111" stroke-width="2.4"/>`;
    if (pa.out && pa.reached && pa.out.at > pa.reached) { const a = P[pa.reached], b = P[pa.reached + 1]; o += `<line x1="${a[0]}" y1="${a[1]}" x2="${(a[0] + b[0]) / 2}" y2="${(a[1] + b[1]) / 2}" stroke="#111" stroke-width="2.4"/>`; }
  }
  if (pa.out) o += `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="15" font-weight="700" font-family="Georgia,serif">${ROMAN[pa.out.n] || pa.out.n}</text>`;
  const put = (i, tx, ty, anchor) => {
    const t = (pa.marks[i] || []).filter(Boolean).join(' '); if (!t) return;
    const size = Math.max(6.5, Math.min(11, (w * 0.86) / (t.length * 0.56)));
    o += `<text x="${tx}" y="${ty}" text-anchor="${anchor}" font-size="${size.toFixed(1)}" font-weight="600">${esc(t)}</text>`;
  };
  put(1, x + w - 3, y + h - 4, 'end'); put(2, x + w - 3, y + 11, 'end'); put(3, x + 3, y + 11, 'start'); put(4, x + 3, y + h - 4, 'start');
  for (let i = 0; i < pa.rbi; i++) o += `<circle cx="${x + w - 6 - i * 6}" cy="${y + h - 18}" r="2.1"/>`;
  if (pa.endHalf) o += `<line x1="${x + w - 9}" y1="${y + h + 7}" x2="${x + w + 7}" y2="${y + h - 9}" stroke="#111" stroke-width="2.2"/>`;
  if (pa.pitcherLine) { let q = `M${x} ${y}`; for (let i = 0; i < 6; i++) q += ` q${w / 24} ${i % 2 ? 5 : -5} ${w / 12} 0 t${w / 12} 0`; o += `<path d="${q}" fill="none" stroke="#111" stroke-width="1.6"/>`; }
  return o;
}

export function sheetSvg(game, s, t) {
  const T = game.teams[t], M = game.meta, opp = 1 - t; let o = '';
  const who = (pid) => { const p = T.roster.find((q) => q.id === pid) || {}; return p.anon ? { ...p, name: tr(p.name) } : p; };
  const txt = (x, y, v, a = 'start', size = 10, extra = '') => { o += `<text x="${x}" y="${y}" text-anchor="${a}" font-size="${size}" ${extra}>${esc(v)}</text>`; };
  const rect = (x, y, w, h, fill = 'none', sw = 0.8) => { o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="#222" stroke-width="${sw}"/>`; };
  const line = (x1, y1, x2, y2, sw = 0.8) => { o += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#222" stroke-width="${sw}"/>`; };
  const fit = (v, w, max = 10) => Math.max(5.5, Math.min(max, w / (String(v ?? '').length * 0.56 || 1)));

  // head
  rect(X0, 14, 390, 62, '#e9e9e9', 0);
  [0, 1].forEach((i) => { rect(X0 + 8, 24 + i * 27, 10, 10, '#fff'); if (i === t) txt(X0 + 13, 33 + i * 27, '✕', 'middle', 12, 'font-weight="700"'); txt(X0 + 24, 33 + i * 27, i ? tr('Home:') : tr('Away:'), 'start', 11); txt(X0 + 62, 33 + i * 27, game.teams[i].name, 'start', 15, 'font-weight="700"'); });
  const ln = Math.max(9, s.line[0].length), lw = 26, lx = 424;
  for (let i = 0; i < ln + 3; i++) {
    const big = i >= ln; const x = lx + Math.min(i, ln) * lw + Math.max(0, i - ln) * 34; const w = big ? 34 : lw;
    rect(x, 14, w, 14); rect(x, 28, w, 24); rect(x, 52, w, 24); txt(x + w / 2, 25, big ? 'RHE'[i - ln] : i + 1, 'middle', 9);
    for (const q of [0, 1]) {
      const L = s.line[q][i]; let v = '';
      if (big) v = i === ln ? s.score[q] : i === ln + 1 ? s.line[q].reduce((a, b) => a + b.h, 0) : s.line[q].reduce((a, b) => a + b.e, 0);
      else if (L && L.played) v = L.r; else if (q === 1 && s.ended && L && !L.played && s.line[0][i].played) v = 'X';
      txt(x + w / 2, 45 + q * 24, v, 'middle', 14, 'font-weight="700"');
    }
    if (i === ln) rect(x, 14, w, 62, 'none', 2.2);
  }
  const hx = lx + ln * lw + 116;
  rect(hx, 14, X1 - hx, 62, '#e9e9e9', 0);
  txt(hx + 8, 32, `${tr('Played on:')} ${(M.date || '').split('-').reverse().join('.')}`, 'start', 11); txt(hx + 170, 32, `${tr('at:')} ${M.place || ''}`, 'start', 11);
  txt(hx + 8, 50, `${tr('League:')} ${M.league || ''}`, 'start', 11); txt(hx + 300, 50, `${tr('Game no.:')} ${M.no || ''}`, 'start', 11);
  txt(hx + 8, 68, `${tr('Start:')} ${M.start || ''}`, 'start', 11); txt(hx + 110, 68, `${tr('End:')} ${M.end || ''}`, 'start', 11); txt(hx + 205, 68, `${tr('Duration:')} ${M.dur || ''}`, 'start', 11); txt(hx + 300, 68, `${tr('Spectators:')} ${M.crowd || ''}`, 'start', 11);

  // grid
  const y0 = 84, hh = 16, gy = y0 + hh, inOrder = new Set(s.rows[t].flat().map((p) => p.pid));
  // with a DH the pitchers do not bat: they get a row of their own below the batting order
  const arms = s.dh[t] ? [...new Map(s.pitcherRows[t].filter((p) => !p.pid.startsWith('COACH') && !inOrder.has(p.pid)).map((p) => [p.pid, { pid: p.pid, stints: [{ pos: '1', at: p.at }] }])).values()] : [];
  const B = Math.max(9, s.order[t].length), N = B + (arms.length ? 1 : 0), rh = 522 / N;
  const L = [['A', 18], ['PO', 19], ['E', 18], ['DP', 19], ['IP', 24], [tr('No.'), 25], ['Name', 140], [tr('Pass no.'), 58], ['Pos.', 22], ['in', 28], ['Pos.', 22], ['in', 28], ['', 22]];
  const lxs = []; let x = X0; for (const [n, w] of L) { lxs.push(x); rect(x, y0, w, hh, n === '' ? '#fff' : '#f3f3f3'); txt(x + w / 2, y0 + 11.5, n, 'middle', 8.5); x += w; }
  const cx0 = x, ow = 18, ox = X1 - OFF.length * ow, C = Math.max(10, s.cols[t].length), cw = (ox - cx0) / C;
  for (let c = 0; c < C; c++) { const col = s.cols[t][c]; rect(cx0 + c * cw, y0, cw, hh, '#f3f3f3'); txt(cx0 + c * cw + cw / 2, y0 + 12, col ? col.inning : '', 'middle', 10, 'font-weight="700"'); }
  OFF.forEach((k, i) => { rect(ox + i * ow, y0, ow, hh, '#f3f3f3'); txt(ox + i * ow + ow / 2, y0 + 11.5, k, 'middle', 8); });
  const tot = {}; const counted = new Set();
  for (let r = 0; r < N; r++) {
    const ry = gy + r * rh, bats = r < B, players = bats ? s.rows[t][r] || [] : arms;
    const need = players.reduce((a, p) => a + Math.max(1, Math.ceil(p.stints.length / 2)), 0), lines = Math.max(3, need), lh = rh / lines;
    for (let i = 0; i < lines; i++) { for (let c = 0; c < 12; c++) rect(lxs[c], ry + i * lh, L[c][1], lh, i === 0 && c >= 5 && c < 9 ? '#ededed' : 'none', 0.5); OFF.forEach((_, c) => rect(ox + c * ow, ry + i * lh, ow, lh, 'none', 0.5)); }
    rect(lxs[12], ry, 22, rh); txt(lxs[12] + 11, ry + rh / 2 + 6, bats ? r + 1 : 'P', 'middle', 16);
    for (let c = 0; c < C; c++) { rect(cx0 + c * cw, ry, cw, rh, bats ? 'none' : '#ededed', 0.8); if (!bats) continue; const d = Math.min(cw, rh) * 0.19, a = cx0 + c * cw + cw / 2, b = ry + rh / 2; o += `<polygon points="${a},${b + d} ${a + d},${b} ${a},${b - d} ${a - d},${b}" fill="none" stroke="#d5d5d5" stroke-width=".8"/>`; }
    let li = 0;
    for (const pl of players) {
      const p = who(pl.pid), f = s.fld[pl.pid] || {}, b = sum(s, pl.pid), ty = ry + li * lh + lh / 2 + 3.6, fs = Math.min(10, lh * 0.72);
      const outs = Object.values(f.outs || {}).reduce((a, v) => a + v, 0);
      [f.A, f.PO, f.E, f.DP, outs ? ip(outs) : ''].forEach((v, i) => txt(lxs[i] + L[i][1] / 2, ty, v || '', 'middle', fs));
      txt(lxs[5] + 12.5, ty, p.no ?? '', 'middle', fs, 'font-weight="700"'); txt(lxs[6] + 4, ty, p.name || '', 'start', Math.min(fs + 1, fit(p.name, 130, 11)), 'font-weight="600"'); txt(lxs[7] + 3, ty, p.pass || '', 'start', Math.min(fs, fit(p.pass, 52)));
      pl.stints.forEach((q, i) => { const yy = ty + Math.floor(i / 2) * lh, k = 8 + (i % 2) * 2; txt(lxs[k] + 11, yy, q.pos || '–', 'middle', fs); txt(lxs[k + 1] + 14, yy, q.at, 'middle', Math.min(fs, 8.5)); });
      if (bats) OFF.forEach((k, i) => { if (!counted.has(pl.pid)) tot[k] = (tot[k] || 0) + (b[k] || 0); txt(ox + i * ow + ow / 2, ty, b[k] || (k === 'PA' || k === 'AB' ? 0 : ''), 'middle', fs); });
      counted.add(pl.pid); li += Math.max(1, Math.ceil(pl.stints.length / 2));
    }
    line(X0, ry + rh, X1, ry + rh, 1.4);
  }
  s.cols[t].forEach((c, i) => { if (!c.first) line(cx0 + i * cw, y0, cx0 + i * cw, gy + N * rh, 3); });
  for (const pa of s.pas.filter((p) => p.team === t)) { const px = cx0 + (pa.col - 1) * cw, py = gy + pa.slot * rh; o += `<g data-a="cell:${pa.id}" class="cell"><rect x="${px + 0.6}" y="${py + 0.6}" width="${cw - 1.2}" height="${rh - 1.2}" fill="#fff"/>${cellSvg(pa, px, py, cw, rh)}</g>`; }

  // inning totals
  const sy = gy + N * rh, sh = 36; const T4 = { r: 0, h: 0, e: 0, lob: 0 };
  const lastCol = {}; s.cols[t].forEach((c, i) => { lastCol[c.inning] = i; });
  const cross = (px, a) => { line(px + cw / 2, sy + 4, px + cw / 2, sy + sh - 4, 0.6); line(px + 6, sy + sh / 2, px + cw - 6, sy + sh / 2, 0.6); if (a) [[a.r, 0.28, 14], [a.h, 0.72, 14], [a.e, 0.28, 31], [a.lob, 0.72, 31]].forEach(([v, q, yy]) => txt(px + cw * q, sy + yy, v, 'middle', 11, 'font-weight="600"')); };
  txt(cx0 - 6, sy + 14, 'R | H', 'end', 8); txt(cx0 - 6, sy + 30, 'E | LOB', 'end', 8);
  for (let c = 0; c < C; c++) {
    rect(cx0 + c * cw, sy, cw, sh); const col = s.cols[t][c]; const inn = col && lastCol[col.inning] === c ? s.line[t][col.inning - 1] : null;
    const v = inn && inn.played ? { r: inn.r, h: inn.h, lob: inn.lob, e: (s.line[opp][col.inning - 1] || {}).e || 0 } : null; cross(cx0 + c * cw, v);
  }
  s.line[t].forEach((i, n) => { T4.r += i.r; T4.h += i.h; T4.lob += i.lob; T4.e += (s.line[opp][n] || {}).e || 0; });
  // Errors are kept with the fielding team per inning, so the opponent's row is the one made against these batters.
  OFF.forEach((k, i) => { rect(ox + i * ow, sy, ow, sh); txt(ox + i * ow + ow / 2, sy + 9, k, 'middle', 6.5); txt(ox + i * ow + ow / 2, sy + 27, tot[k] || 0, 'middle', 11, 'font-weight="700"'); });

  // checks
  const oppPO = s.pas.filter((p) => p.team === t && p.out).length; const open = s.pas.filter((p) => p.team === t && p.k === '?').length;
  const tie = s.pas.filter((p) => p.team === t && p.k === 'TIE').length; const onNow = s.half === t && !s.halfOver && !s.ended ? s.bases.filter(Boolean).length : 0;
  const cy = sy + sh + 15; const g = (k) => tot[k] || 0; const left = g('AB') + g('BB') + g('HP') + g('SH') + g('SF') + s.pas.filter((p) => p.team === t && p.k === 'CI').length;
  const right = T4.r + T4.lob + oppPO + onNow - tie; const ok = left === g('PA') && right === g('PA') && !open;
  txt(cx0, cy, `${tr('Check sum:')}  AB ${g('AB')} + BB ${g('BB')} + HP ${g('HP')} + SH ${g('SH')} + SF ${g('SF')} = PA ${g('PA')}    |    R ${T4.r} + LOB ${T4.lob + onNow} + Outs ${oppPO}${tie ? ` − ${tr('tie-break runners')} ${tie}` : ''} = ${right}   ${ok ? '✓' : open ? `(${tr('{n} plate appearances open', { n: open })})` : `≠ ${tr('please check')}`}`, 'start', 10, `font-weight="600" fill="${ok ? '#111' : '#a33'}"`);
  txt(X0, cy, `Team: E ${s.line[t].reduce((a, b) => a + b.e, 0)}   DP ${s.teamDP[t]}`, 'start', 10);

  // pitchers
  const py = cy + 10, ph = 17, pw = 27, ps = X0 + 25 + 160 + 60 + 34; let q = X0;
  for (const [n, w] of [[tr('No.'), 25], ['Pitcher', 160], [tr('Pass no.'), 60], ['in', 34]]) { rect(q, py, w, ph, '#f3f3f3'); txt(q + w / 2, py + 12, n, 'middle', 9); q += w; }
  rect(ps, py, 30, ph, '#f3f3f3'); txt(ps + 15, py + 12, 'IP', 'middle', 9);
  PIT.forEach((k, i) => { rect(ps + 30 + i * pw, py, pw, ph, '#f3f3f3'); txt(ps + 30 + i * pw + pw / 2, py + 12, k === 'NP' ? 'Pitch.' : k, 'middle', 8.5); });
  const plist = s.pitcherRows[t]; const rows = Math.max(5, plist.length), prh = Math.min(20, 104 / rows);
  for (let i = 0; i < rows; i++) {
    const yy = py + ph + i * prh, pr = plist[i]; q = X0; for (const w of [25, 160, 60, 34, 30, ...PIT.map(() => pw)]) { rect(q, yy, w, prh, 'none', 0.5); q += w; }
    if (!pr) continue; const st = s.pit[pr.pid], coach = pr.pid.startsWith('COACH'), p = coach ? { name: 'Coach Pitch' } : who(pr.pid), ty = yy + prh / 2 + 3.5;
    txt(X0 + 12, ty, p.no ?? '', 'middle'); txt(X0 + 29, ty, p.name, 'start', 10.5, 'font-weight="600"'); txt(X0 + 189, ty, p.pass || '', 'start', 8.5); txt(X0 + 262, ty, pr.at, 'middle', 9); txt(ps + 15, ty, ip(st.outs), 'middle');
    PIT.forEach((k, j) => txt(ps + 30 + j * pw + pw / 2, ty, `${st[k] || 0}${k === 'NP' && st.approx && !coach ? '~' : ''}`, 'middle', 9.5));
  }
  // catchers
  const kx = ps + 30 + PIT.length * pw + 10, kw = 150; ['Catcher', 'PB', 'SB', 'CS'].forEach((n, i) => { const w = i ? 26 : kw, xx = kx + (i ? kw + (i - 1) * 26 : 0); rect(xx, py, w, ph, '#f3f3f3'); txt(xx + w / 2, py + 12, n, 'middle', 9); });
  const cats = T.roster.filter((p) => ((s.fld[p.id] || {}).outs || {})['2'] || s.cat[p.id]);
  for (let i = 0; i < 5; i++) { const yy = py + ph + i * 20; rect(kx, yy, kw, 20, 'none', 0.5); [0, 1, 2].forEach((j) => rect(kx + kw + j * 26, yy, 26, 20, 'none', 0.5)); const c = cats[i]; if (c) { txt(kx + 4, yy + 14, `${c.no ?? ''} ${c.name}`, 'start', 10); ['PB', 'SB', 'CS'].forEach((k, j) => txt(kx + kw + j * 26 + 13, yy + 14, (s.cat[c.id] || {})[k] || 0, 'middle', 10)); } }
  // officials and signatures
  const ux = kx + kw + 88; rect(ux, py, X1 - ux, 38, '#e9e9e9', 0.6); txt(ux + 5, py + 14, `Umpire: ${M.umpires || ''}`); txt(ux + 5, py + 30, `Scorer: ${M.scorer || ''}`);
  txt(ux + 5, py + 52, `${tr('Head coach away:')} ${M.coachA || ''}`); txt(ux + 5, py + 67, `${tr('Head coach home:')} ${M.coachH || ''}`);
  const sw = (X1 - ux - 30) / 3; ['Scorer', tr('Manager away'), tr('Manager home')].forEach((n, i) => { const xx = ux + 5 + i * (sw + 10); line(xx, py + 104, xx + sw, py + 104); txt(xx + sw / 2, py + 114, n, 'middle', 8.5); });
  // comments
  const ky = py + ph + 110; rect(X0, ky, X1 - X0, H - ky - 20, 'none', 0.8); txt(X0 + 5, ky + 12, tr('Comments'), 'start', 8.5);
  const notes = s.log.filter((l) => l.ev.t === 'note' && l.ev.text).map((l) => `${l.before.inning}${l.before.half ? 'B' : 'T'}: ${l.ev.text}`);
  if (s.ended) notes.push(`${tr('Game over:')} ${tr(s.ended)}`); if (s.opens.length) notes.unshift(tr('OPEN: {n} unresolved entries', { n: s.opens.length }));
  let nx = '', ny = ky + 12; for (const n of notes) { if ((nx + n).length > 215) { txt(X0 + 66, ny, nx, 'start', 9.5); ny += 13; nx = ''; } nx += (nx ? '  ·  ' : '') + n; } txt(X0 + 66, ny, nx, 'start', 9.5);
  txt(X1, H - 8, tr('~ Pitch count partly estimated. Not an official federation form.'), 'end', 7.5);
  return `<svg class="sheet" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="Helvetica,Arial,sans-serif" fill="#111"><rect width="${W}" height="${H}" fill="#fff"/>${o}</svg>`;
}
