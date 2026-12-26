// Field setup: what to measure, in which order, with a drawing to scale (all values in metres).
// Sources: SBO F 2.11 (ABF), WBSC Official Rules of Baseball 2.1 to 2.6, Little League field layout.
import { T, num } from './i18n.js';

export const FIELDS = {
  U10: { ft: 60, base: 18.29, pitch: 13.11, back: 7.65, side: 7.65, lf: 54, cf: 69, hr: 54, circle: 2.5, half: true, double: true, box: [0.91, 1.83], coach: [1.22, 2.44], coachOff: 1.83 },
  U12: { ft: 60, base: 18.29, pitch: 14.02, back: 7.65, side: 7.65, lf: 61, cf: 76, hr: 61, double: true, box: [0.91, 1.83], coach: [1.22, 2.44], coachOff: 1.83 },
  U14: { ft: 80, base: 24.38, pitch: 16.46, back: 9.14, side: 9.14, lf: 84, cf: 96, hr: 70, min: 70, box: [1.22, 1.83], coach: [3.05, 6.1] },
  Adult: { ft: 90, base: 27.43, pitch: 18.44, back: 18, side: 18, lf: 98, cf: 122, box: [1.22, 1.83], coach: [3.05, 6.1], src: 'SBO D 2.1', small: { back: [10, 8, 7], side: [10, 8, 7], lf: [85, 76, 61] } },
};
export const fieldFor = (age) => (FIELDS[age] ? age : ['U16', 'U18'].includes(age) ? 'Adult' : 'U10');
const R2 = Math.SQRT2;
export const m = (v, d = 2) => `${num(v, d)} m`;

export function steps(cat) {
  const f = FIELDS[cat], diag = f.ft * 0.3048 * R2, off = f.pitch - diag / 2; const S = f.src || 'SBO F 2.11', W = 'WBSC 2.1–2.6', L = 'Little League'; const D = f.src ? W : S;
  const small = (k) => f.small && T('Smaller grounds, at least: category A {a} m, B {b} m, C {c} m.', { a: f.small[k][0], b: f.small[k][1], c: f.small[k][2] });
  return [
    { k: 'all', view: 'in', title: 'Overview', text: 'The main distances. Tap a step to see how to measure it.' },
    { k: 'back', view: 'home', v: m(f.back), title: 'Home plate', text: 'Place home plate with the point facing the backstop. Leave this distance to the backstop, at least 7 m.', extra: small('back'), src: S },
    { k: 'diag', view: 'in', v: m(diag), title: '2nd base', text: 'Measure from the back point of home plate straight towards centre field. The middle of 2nd base goes here.', src: 'calc' },
    { k: 'base', view: 'in', v: m(f.base), title: '1st and 3rd base', text: 'Hold one tape at home and one at 2nd base. Where both show this distance is the outer back corner of the base. The base lies inside the foul line.', src: D },
    { k: 'cross', view: 'in', v: m(diag), title: 'Check: 1st to 3rd', text: 'This should match the distance from home to 2nd base. If it doesn’t, the diamond isn’t square.', src: 'calc' },
    { k: 'pitch', view: 'in', v: m(f.pitch), title: "Pitcher's plate", text: 'From the back point of home plate to the front edge of the pitcher’s plate, on the line to 2nd base.', extra: T(off > 0 ? 'Quick check: {d} behind the line from 1st to 3rd base.' : 'Quick check: {d} in front of the line from 1st to 3rd base.', { d: m(Math.abs(off)) }), src: D },
    f.circle && { k: 'circle', view: 'in', v: m(f.circle, 1), title: "Pitcher's circle", text: 'Radius from the centre of the pitcher’s plate. When the ball is in this circle, runners must stop.', src: S },
    f.half && { k: 'half', view: 'in', v: m(f.ft * 0.1524), title: 'Halfway marks', text: 'Draw a short line across, halfway between all bases. It decides whether a runner may go on or must go back.', src: S },
    { k: 'boxes', view: 'box', v: `${num(f.box[0])} × ${num(f.box[1])} m`, title: "Batter's boxes", text: 'One on each side of home plate, 15 cm away from it, centred on the middle of the plate.', src: W },
    { k: 'lane', view: 'in', v: m(f.ft * 0.1524), title: 'Running lane to 1st', text: 'The second half of the way to 1st base. Draw a line 0.91 m outside the foul line.', src: W },
    f.double && { k: 'double', view: 'in', v: T('2 bases'), title: 'Double base at 1st', text: 'The white half lies in fair territory, the coloured half in foul territory. The runner uses the coloured one.', src: S },
    { k: 'coach', view: 'in', v: `${num(f.coach[0])} × ${num(f.coach[1])} m`, title: "Coach's boxes", text: f.coachOff ? 'Beside 1st and 3rd base in foul territory, 1.83 m from the foul line.' : 'Beside 1st and 3rd base in foul territory.', src: f.coachOff ? 'WBSC / Little League' : W },
    { k: 'side', view: 'full', v: m(f.side), title: 'Side fences', text: 'Free space from 1st and 3rd base to the fence or ropes, at least 7 m.', extra: small('side'), src: S },
    { k: 'lf', view: 'full', v: m(f.lf, 0), title: 'Fence left and right', text: 'From home plate along both foul lines.', extra: small('lf') || T('At least {d} everywhere in the outfield.', { d: m(f.min || f.lf, 0) }), src: S },
    { k: 'cf', view: 'full', v: m(f.cf, 0), title: 'Fence in centre', text: 'From home plate over 2nd base to the fence.', src: S },
    f.hr && { k: 'hr', view: 'full', v: m(f.hr, 0), title: 'Home run line', text: 'Must be clearly marked, for example with cones or a rope, if the fence is farther away.', src: S },
  ].filter(Boolean);
}

export function draw(cat, key) {
  const f = FIELDS[cat], u = f.base / R2, st = steps(cat).find((s) => s.k === key) || steps(cat)[0]; const view = st.view; const all = key === 'all';
  const V = { in: [-u - 7.5, -2 * u - 3.4, 2 * u + 15, 2 * u + 7.4], home: [-5.2, -3, 10.4, f.back + 4.4], box: [-2.3, -2.2, 4.6, 4], full: [-f.lf / R2 - 12, -f.cf - 4, f.lf * R2 + 24, f.cf + f.back + 9] }[view];
  const z = Math.max(V[2] * 0.8, V[3]) / 100; const on = (...k) => k.includes(key); const HOT = '#f8d23c'; let o = '', lab = '';
  const poly = (p, fill, x = '') => { o += `<polygon points="${p.map((q) => q.join(',')).join(' ')}" fill="${fill}" ${x}/>`; };
  const ln = (a, b, c = '#fff', w = 0.35, x = '') => { o += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c}" stroke-width="${w * z}" ${x}/>`; };
  const rc = (x, y, w, h, fill, stroke, rot = '') => { o += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${0.45 * z}" ${rot ? `transform="rotate(${rot})"` : ''}/>`; };
  const dim = (a, b, text, hot, q = 0.5) => { // measuring line with end marks and a label
    const c = hot ? HOT : '#12392b', dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, n = [-dy / l * 1.3 * z, dx / l * 1.3 * z]; ln(a, b, c, hot ? 1 : 0.6); for (const p of [a, b]) ln([p[0] - n[0], p[1] - n[1]], [p[0] + n[0], p[1] + n[1]], c, hot ? 1 : 0.6);
    const x = a[0] + dx * q, y = a[1] + dy * q, s = (hot ? 4.6 : 3.4) * z, w = text.length * s * 0.58 + 2 * z; lab += `<rect x="${x - w / 2}" y="${y - s * 0.75}" width="${w}" height="${s * 1.5}" rx="${s * 0.35}" fill="${hot ? HOT : '#fff'}"/><text x="${x}" y="${y + s * 0.36}" text-anchor="middle" font-size="${s}" font-weight="800" fill="#17201b">${text}</text>`;
  };
  const H = [0, 0], B1 = [u, -u], B2 = [0, -2 * u], B3 = [-u, -u], far = 400, k = 1 / R2;
  o += `<rect x="-400" y="-400" width="800" height="800" fill="${view === 'full' ? '#6d8b6a' : '#3c7a49'}"/>`;
  if (view === 'full') {
    const a = f.lf * k, c = f.cf, r = (a * a + (c - a) ** 2) / (2 * (c - a)); o += `<path d="M0 0 L${-a} ${-a} A${r} ${r} 0 0 1 ${a} ${-a}Z" fill="#4a8a57" stroke="${on('lf', 'cf') ? HOT : '#12392b'}" stroke-width="${z}"/>`;
    const e = f.side * R2, bk = f.back; o += `<path d="M${-a - e * 0.7} ${-a + e * 0.3} L${-bk * 0.9} ${bk} L${bk * 0.9} ${bk} L${a + e * 0.7} ${-a + e * 0.3}" fill="none" stroke="${on('side') ? HOT : '#12392b'}" stroke-width="${z}"/>`;
    if (on('hr')) { const q = f.hr * k; o += `<path d="M${-q} ${-q} A${f.hr} ${f.hr} 0 0 1 ${q} ${-q}" fill="none" stroke="${HOT}" stroke-width="${1.1 * z}" stroke-dasharray="${2.4 * z} ${1.6 * z}"/>`; }
  }
  if (view === 'in' || view === 'full') {
    o += `<path d="M0 ${1.6} L${-u - 1.8} ${-u} A${Math.hypot(u + 1.8, 0.6)} ${Math.hypot(u + 1.8, 0.6)} 0 1 1 ${u + 1.8} ${-u}Z" fill="#b97d51"/>`; poly([[0, -2.4], [u - 2.4, -u], [0, -2 * u + 2.4], [-u + 2.4, -u]], '#4a8a57');
    if (view === 'in') o += `<circle cx="0" cy="${-f.pitch}" r="${f.circle || 1.5}" fill="#b97d51" stroke="${on('circle') ? HOT : '#fff'}" stroke-width="${(on('circle') ? 1 : f.circle ? 0.4 : 0) * z}"/>`;
    const L = view === 'full' ? f.lf * k : far; ln(H, [L, -L], '#fff', 0.45); ln(H, [-L, -L], '#fff', 0.45);
    if (view === 'in') {
      if (f.half) for (const [a, b] of [[H, B1], [B1, B2], [B2, B3], [B3, H]]) { const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = [(b[1] - a[1]) / f.base * 0.9, (a[0] - b[0]) / f.base * 0.9]; ln([c[0] - d[0], c[1] - d[1]], [c[0] + d[0], c[1] + d[1]], on('half') ? HOT : '#fff', on('half') ? 1.2 : 0.4); }
      const q = 0.91 * k, a = u / 2; const lc = on('lane') ? HOT : '#fff', lw = on('lane') ? 1 : 0.4; ln([a, -a], [a + q, -a + q], lc, lw); ln([a + q, -a + q], [u + q, -u + q], lc, lw);
      const cw = f.coach[0], ch = f.coach[1], off = f.coachOff || 2.4, cc = on('coach') ? HOT : '#fff'; for (const s of [1, -1]) { const x = s * (u + off * k), y = -u + off * k; rc(s > 0 ? x : x - cw, y - ch, cw, ch, 'none', cc, `${s * 45} ${x} ${y}`); }
      const bs = Math.max(0.38, 1.5 * z); const bag = (x, y, c, dx = 0) => { o += `<rect x="${x - bs / 2 + dx}" y="${y - bs / 2}" width="${bs}" height="${bs}" fill="${c}" stroke="#12392b" stroke-width="${0.25 * z}" transform="rotate(45 ${x} ${y})"/>`; };
      bag(0, B2[1], '#fff'); bag(-u + bs * 0.7, -u, '#fff'); bag(u - bs * 0.7, -u, '#fff'); if (f.double) bag(u, -u + bs * 0.7, on('double') ? HOT : '#ff8a3c'); o += `<rect x="${-0.3 - z * 0.5}" y="${-f.pitch - 0.15 - z * 0.3}" width="${0.6 + z}" height="${0.15 + z * 0.3}" fill="#fff"/>`; poly([[0, 0], [z, -z], [z, -2 * z], [-z, -2 * z], [-z, -z]], '#fff');
      const lb = (x, y, t) => { lab += `<text x="${x}" y="${y}" text-anchor="middle" font-size="${3 * z}" font-weight="700" fill="#fff" stroke="#1c3a26" stroke-width="${0.7 * z}" paint-order="stroke">${t}</text>`; }; lb(0, -2 * u - 2.1 * z, '2B'); lb(u + 3.6 * z, -u - 1.6 * z, '1B'); lb(-u - 3.6 * z, -u - 1.6 * z, '3B'); lb(0, 4 * z, 'Home');
      if (all || on('base')) { dim(H, B1, m(f.base), on('base')); if (!all) { dim(H, B3, m(f.base), true); dim(B2, B1, m(f.base), true); dim(B2, B3, m(f.base), true); } }
      if (all || on('diag')) dim(H, B2, m(f.ft * 0.3048 * R2), on('diag'), 0.83); if (all || on('pitch')) dim(all ? [-3 * z, 0] : H, all ? [-3 * z, -f.pitch] : [0, -f.pitch], m(f.pitch), on('pitch'), 0.5);
      if (on('cross')) dim(B3, B1, m(f.ft * 0.3048 * R2), true); if (on('circle')) dim([0, -f.pitch], [f.circle, -f.pitch], m(f.circle, 1), true, 2.6); if (on('half', 'lane')) dim([u / 2 + 2.6 * z, -u / 2 + 2.6 * z], [u + 2.6 * z, -u + 2.6 * z], m(f.ft * 0.1524), true);
    } else { for (const b of [B1, B2, B3]) o += `<rect x="${b[0] - 1}" y="${b[1] - 1}" width="2" height="2" fill="#fff" transform="rotate(45 ${b})"/>`;
      if (on('side')) { const d = f.side * k; dim(B1, [u + d, -u + d], m(f.side), true, 1.6); dim(B3, [-u - d, -u + d], m(f.side), true, 1.6); }
      if (on('lf')) { const q = f.lf * k; dim(H, [q, -q], m(f.lf, 0), true, 0.72); dim(H, [-q, -q], m(f.lf, 0), true, 0.72); } if (on('cf')) dim(H, [0, -f.cf], m(f.cf, 0), true, 0.8); if (on('hr')) dim(H, [0, -f.hr], m(f.hr, 0), true, 0.8); }
  } else {
    o += `<circle cx="0" cy="-.2" r="3.05" fill="#b97d51"/>`; ln([1.5, -1.5], [far, -far]); ln([-1.5, -1.5], [-far, -far]); ln([-4, f.back], [4, f.back], on('back') ? HOT : '#12392b', 1.6);
    lab += `<text x="0" y="${f.back + 5 * z}" text-anchor="middle" font-size="${3.6 * z}" font-weight="700" fill="#fff">Backstop</text>`;
    const [bw, bl] = f.box, hot = on('boxes') ? HOT : '#fff'; for (const s of [1, -1]) { const x = s * (0.216 + 0.15); rc(s > 0 ? x : x - bw, -0.216 - bl / 2, bw, bl, 'none', hot); }
    poly([[0, 0], [0.216, -0.216], [0.216, -0.432], [-0.216, -0.432], [-0.216, -0.216]], '#fff', `stroke="#12392b" stroke-width="${0.2 * z}"`);
    if (on('back')) dim(H, [0, f.back], m(f.back), true); if (on('boxes')) { const x = 0.366, y = -0.216 - bl / 2; dim([x, y - 4 * z], [x + bw, y - 4 * z], m(bw), true); dim([x + bw + 9 * z, y], [x + bw + 9 * z, y + bl], m(bl), true); dim([-0.366, 0.16], [-0.216, 0.16], '15 cm', true, -3.2); }
  }
  return `<svg viewBox="${V.join(' ')}" preserveAspectRatio="xMidYMid meet" font-family="inherit" role="img" aria-label="${T(st.title)}">${o}${lab}</svg>`;
}
