import { reduce, suggest, tidy, hints, posOf, batter, batTeam, fldTeam, chainText, moveText, HITS } from './engine.js';
import { parseRoster } from './roster.js';
import { validGame, notBackedUp, makeBackup, mergeBackup, addTeam } from './backup.js';
import { PRESETS, ruleGroups, SBO, matchesSbo, LEAGUE_TEAMS, PITCH, restDays } from './rules.js';
import { sheetSvg, esc } from './sheet.js';
import { collect, pitchesOnDay } from './stats.js';
import { T, setLang, getLang } from './i18n.js';
import { FIELDS, fieldFor, steps as groundSteps, draw as groundDraw } from './ground.js';
import { active, posText, place, swapPos, sub, enter as enterAt, endDH, before, settle, setOrder } from './lineup.js';

const $ = (q) => document.querySelector(q);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const clock = () => new Date().toTimeString().slice(0, 5);
const dmy = (x) => (x || '').split('-').reverse().join('.');
const range = (n, from = 1) => Array.from({ length: n }, (_, i) => i + from);

/* ---------- storage: everything stays on this device ---------- */
const KEY = 'scorer.';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch { toast(T('Saving failed. Please save the game as a file now.')); return false; } };
setLang(load('lang', 'en')); document.documentElement.lang = getLang();
let teams = load('teams', null) || LEAGUE_TEAMS.map(([name, short]) => ({ id: uid(), name, short, roster: [] }));
let games = load('index', []).map((id) => load('g.' + id, null)).filter(Boolean);
const saveTeams = () => store('teams', teams);
function saveGame(g, changed = true) { if (g.practice) return; if (changed) g.mod = Date.now(); store('g.' + g.id, g); store('index', games.map((x) => x.id)); }

/* ---------- view state ---------- */
const V = { screen: load('seen', false) ? 'home' : 'welcome', tab: 'play', cursor: null, dlg: null, split: '', team: null, setup: null, side: 0, hit: false, tour: null, src: null, expert: load('expert', load('swings', false)), ground: { cat: 'U10', key: 'all', from: 'home' } };
// Expert mode adds pitch types, shortcuts and batted-ball details. The practice inning is always simple.
// A phone gets its own simple game screen with everything in reach of the thumb.
const narrow = matchMedia('(max-width:560px)'); const phone = () => narrow.matches || Math.min(screen.width, screen.height) < 560;
const X = () => V.expert && !G?.practice && !phone();
let tapEv = null; // last click, for the landing spot on the field
const ICON = { back: 'M15 5l-7 7 7 7', undo: 'M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3', menu: 'M4 7h16M4 12h16M4 17h16', sheet: 'M5 3h14v18H5zM5 9h14M5 15h14M11 3v18', check: 'M5 12.5l4.5 4.5L19 7', flag: 'M6 21V4h11l-2.5 4L17 12H6', x: 'M6 6l12 12M18 6L6 18', dots: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', field: 'M12 21L2.5 11.5a13.4 13.4 0 0119 0zM12 21l-4.5-4.5L12 12l4.500 4.500z', team: 'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 010 6.500M18 14.500c2.300.8 3.500 2.700 3.500 5.500', chart: 'M4 20h16M7 20v-7M12 20V5M17 20v-10', play: 'M7 4.500v15l12-7.500z', runner: 'M4 12h14M13 6l6 6-6 6', swap: 'M4 8h15l-4-4M20 16H5l4 4' };
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[n]}"/></svg>`;
let G = null; let S = null; let undo = []; let redo = [];
const at = () => (V.cursor === null ? G.events.length : V.cursor);
const refresh = () => { if (G) S = reduce(G, at()); };
const full = () => (V.cursor === null ? S : reduce(G));
const pl = (pid, g = G) => { for (const t of g.teams) { const p = t.roster.find((x) => x.id === pid); if (p) return p; } return null; };
const pname = (p) => (p.anon ? T(p.name) : p.name);
const nm = (pid) => { if (String(pid).startsWith('COACH')) return 'Coach'; const p = pl(pid); return p ? `${p.no !== '' && p.no != null ? '#' + p.no + ' ' : ''}${pname(p)}` : '–'; };
const shortP = (p) => { if (!p) return ''; if (p.anon) return /^Pitcher/.test(p.name) ? p.name.replace('Pitcher', 'P') : T('Pl. {n}', { n: p.name.match(/\d+/)?.[0] ?? '' }); return p.name.split(' ')[0].slice(0, 9) || '#' + p.no; };
const short = (pid) => shortP(pl(pid));

function commit(fn) {
  undo.push(JSON.stringify([G.events, G.er, V.cursor])); if (undo.length > 80) undo.shift(); redo = []; V.hit = false;
  fn(); refresh(); saveGame(G);
}
function put(...evs) {
  for (const e of evs) {
    const ev = { id: uid(), at: Date.now(), ...e };
    if (V.cursor === null) G.events.push(ev); else { G.events.splice(V.cursor, 0, ev); V.cursor++; }
  }
}
const add = (...e) => { commit(() => put(...e)); render(); };
function restore(from, to) {
  V.hit = false; if (!from.length) return false; to.push(JSON.stringify([G.events, G.er, V.cursor]));
  [G.events, G.er, V.cursor] = JSON.parse(from.pop()); refresh(); saveGame(G); return true;
}

/* ---------- words: baseball terms stay English in every language ---------- */
const WORD = { K: 'Strikeout', BB: 'Walk', IBB: 'Intentional Walk', HP: 'Hit by Pitch', '1B': 'Single', '2B': 'Double', '3B': 'Triple', HR: 'Home Run', E: 'Error', FC: "Fielder's Choice", GO: 'Groundout', FO: 'Flyout', SH: 'Sacrifice Bunt', SF: 'Sacrifice Fly', CI: "Catcher's Interference", '?': 'Not sure' };
const MEANS = { K: 'three strikes', BB: 'four balls', HP: 'pitch hits the batter', '1B': 'safe at 1st', '2B': 'safe at 2nd', '3B': 'safe at 3rd', HR: 'all the way home', E: 'should be out, but a fielder made a mistake', FC: 'safe, because they got another runner out', GO: 'ball on the ground, out at 1st', FO: 'caught in the air', SH: 'bunts on purpose, runner moves up', SF: 'caught, but the runner on 3rd scores' };
const HOWS = { X: 'On the play', E: 'Error, would be out', e: 'Error, extra base', SB: 'Stolen Base', WP: 'Wild Pitch', PB: 'Passed Ball', FC: "Fielder's Choice", BK: 'Balk', ADJ: "Umpire's decision" };
const OUTHOW = { X: 'Throw or tag', CS: 'Caught Stealing', PK: 'Pickoff', AP: 'Appeal', OBR: 'Out by Rule' };
const BASE = ['Out', '1B', '2B', '3B', 'Home'];
const POSN = { 1: 'Pitcher', 2: 'Catcher', 3: '1st Base', 4: '2nd Base', 5: '3rd Base', 6: 'Shortstop', 7: 'Left Field', 8: 'Center Field', 9: 'Right Field', 10: '4th Outfielder', DH: 'Designated Hitter', '1/DH': 'Pitcher and DH' };
const inningName = (i, h) => T(h ? 'Bottom of inning {n}' : 'Top of inning {n}', { n: i });

function describe(ev, b) {
  switch (ev.t) {
    case 'play': {
      const outs = ev.moves.filter((m) => m.to === 0).map((m) => `${T('runner on {b} out', { b: m.from + 'B' })} ${(m.f || []).join('-')}`.trim());
      const how = ['GO', 'FO', 'E', 'SF', 'SH'].includes(ev.k) || (ev.k === 'K' && (ev.f || []).length > 1) ? ` ${chainText(ev.k, ev.f)}` : HITS[ev.k] && ev.f?.length ? ` ${T('to')} ${ev.f[0]}` : '';
      return `${nm(b.pid)}: ${T(WORD[ev.k])}${how}${ev.dp ? ' · Double Play' : ''}${outs.length ? ' · ' + outs.join(', ') : ''}`;
    }
    case 'run': return ev.moves.map((m) => `${b.on?.[m.from] ? nm(b.on[m.from]) + ',' : ''} ${T('Runner on {b}', { b: m.from + 'B' })} ${m.to === 0 ? 'out' : '→ ' + BASE[m.to]} (${moveText(m, b.slot + 1)})`).join(', ');
    case 'next': return `${T('Teams change sides')}${ev.reason ? ': ' + T(ev.reason) : ''}`;
    case 'lineup': return T('Players changed: {team}', { team: G.teams[ev.team].name });
    case 'coach': return T(ev.on ? 'Coach takes over pitching' : 'A kid pitches again');
    case 'adj': return T('Score and bases corrected');
    case 'bat': return T('Batter set to number {n}', { n: ev.slot + 1 });
    case 'pc': return `Pitch Count ${ev.n > 0 ? '+' : ''}${ev.n}: ${nm(ev.pid)}`;
    case 'note': return ev.text || T('Note');
    case 'end': return `${T('Game over:')} ${T(ev.reason)}`;
    default: return ev.t;
  }
}

/* ---------- field drawing ---------- */
const XY = { 1: [50, 63], 2: [50, 89], 3: [71, 46], 4: [63, 34], 5: [29, 46], 6: [37, 34], 7: [17, 25], 8: [50, 15], 9: [83, 25], 10: [67, 15] };
const HOME = [50, 81], SIDE = 26.87; // home plate and base distance in drawing units
const toField = ([x, y]) => [HOME[0] + x * SIDE, HOME[1] - y * SIDE];
const DISC = (x, y, r, fill, ink, t, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/><text x="${x}" y="${y + r * 0.42}" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-size="${r * 1.3}" font-weight="700" fill="${ink}">${t}</text>`;
const ground = () => { // schematic, not to scale; the measured drawings are in ground.js
  const arc = (q, c, w) => { const k = q * Math.SQRT1_2; return `<path d="M${50 - k} ${81 - k}A${q} ${q} 0 0 1 ${50 + k} ${81 - k}" fill="none" stroke="${c}" stroke-width="${w}"/>`; };
  return `<path d="M50 81L-2.300 28.700A74 74 0 0 1 102.300 28.700Z" fill="#417f4e"/>${arc(41, '#4a8a57', 8)}${arc(57, '#4a8a57', 8)}${arc(71.800, '#b97d51', 4.400)}${arc(74.300, '#0b271d', 1)}<path d="M50 85.500L76.350 59.150A26.500 26.500 0 0 0 23.650 59.150Z" fill="#b97d51"/><circle cx="50" cy="81.500" r="4.600" fill="#b97d51"/><path d="M50 77.500L65.500 62L50 46.500L34.500 62Z" fill="#4a8a57"/><circle cx="50" cy="63" r="3.600" fill="#b97d51"/><path d="M50 81L-2.300 28.700M50 81L102.300 28.700" stroke="#fff" stroke-width=".45"/><path d="M50 82.200l1.300-1.300v-1.300h-2.600v1.300z" fill="#fff"/>`;
};
// act: what a tap on a fielder does. sel: highlighted position. hit: positions already tapped. spot: landing point.
function field({ def, n = 9, coach = false, act = '', name = short, sel = '', hit = [], bases = null, spot = null, spots = null, aim = false, dh = false }) {
  const pos = def ? [...Object.keys(XY).filter((p) => p <= Math.max(9, n)), ...(dh ? ['DH'] : [])] : []; const B = { 1: [69, 62], 2: [50, 43], 3: [31, 62] }; const big = !!act;
  let o = `<svg viewBox="-2 3 104 94" preserveAspectRatio="xMidYMid meet" overflow="visible" font-family="inherit">${ground()}`;
  if (aim) o += '<rect data-a="spot" x="-60" y="-60" width="220" height="220" fill="transparent" style="cursor:crosshair"/>';
  for (const b of [1, 2, 3]) o += `<rect x="${B[b][0] - 1.700}" y="${B[b][1] - 1.700}" width="3.400" height="3.400" fill="${bases?.[b] ? '#f8d23c' : '#fff'}" transform="rotate(45 ${B[b]})"/>`;
  for (const q of spots || []) { const [x, y] = toField(q.at); o += `<path d="M50 81L${x} ${y}" stroke="${q.c}" stroke-width=".5" opacity=".75"/><circle cx="${x}" cy="${y}" r="1.700" fill="${q.c}" stroke="#0b271d" stroke-width=".35"/>`; }
  for (const p of pos) {
    let [x, y] = XY[p] || [84, 84]; if (p === '8' && n >= 10) x = 33;
    const pid = def[p]; const c = p === '1' && coach && !big; const on = sel === p || hit.includes(+p) || c; const label = pid ? name(pid) : c ? 'Coach' : act.startsWith('pt') ? T('free') : ''; const free = big && act.startsWith('pt') && !pid && !on;
    o += `<g ${big ? `data-a="${act}:${p}" style="cursor:pointer"` : ''}>${big ? `<circle cx="${x}" cy="${y}" r="${aim ? 5.400 : 8.500}" fill="transparent"/>` : ''}${DISC(x, y - 1, big ? 4.900 : 3.500, on ? '#f8d23c' : free ? '#0b271d' : '#fff', free ? '#fff' : '#17201b', p, free ? 'stroke="#fff" stroke-width=".5" stroke-dasharray="1.500 1"' : '')}<text x="${x}" y="${y + (big ? 7.200 : 5.800)}" text-anchor="middle" font-size="3.400" font-weight="600" fill="#fff">${esc(label)}</text></g>`;
  }
  if (spot) { const [x, y] = toField(spot); o += `<g pointer-events="none"><path d="M50 81L${x} ${y}" stroke="#f8d23c" stroke-width=".7" stroke-dasharray="2 1.300"/><circle cx="${x}" cy="${y}" r="2" fill="#f8d23c" stroke="#17201b" stroke-width=".6"/></g>`; }
  if (bases) for (const b of [1, 2, 3]) if (bases[b]) {
    const [x, y] = B[b]; const p = pl(bases[b].pid) || {}; const t = `${p.no ?? ''} ${shortP(p)}`.trim().slice(0, 11); const w = Math.max(13, t.length * 2 + 5); const dy = b === 2 ? -6.200 : 6.600; const dx = b === 1 ? 5 : b === 3 ? -5 : 0;
    o += `<g data-a="runner:${b}" style="cursor:pointer"><rect x="${x + dx - w / 2 - 1.500}" y="${y + dy - 5}" width="${w + 3}" height="10" fill="transparent"/><rect x="${x + dx - w / 2}" y="${y + dy - 3.500}" width="${w}" height="7" rx="1" fill="#f8d23c"/><text x="${x + dx}" y="${y + dy + 1.400}" text-anchor="middle" font-size="4" font-weight="700" fill="#17201b">${esc(t)}</text></g>`;
  }
  return o + '</svg>';
}

function diamond(bases) { // phone: only the bases and who is on them
  const B = { 1: [75, 43], 2: [50, 18], 3: [25, 43] }, L = { 1: [76, 62], 2: [50, 6.5], 3: [24, 62] };
  let o = '<svg viewBox="0 -1 100 82" font-family="inherit"><path d="M50 68L75 43 50 18 25 43z" fill="#4a8a55" stroke="#fff" stroke-width="1.500"/><path d="M46.500 65.500h7v3.500l-3.500 3.500-3.500-3.500z" fill="#fff"/>';
  for (const b of [1, 2, 3]) {
    const r = bases[b]; const [x, y] = B[b]; o += `<rect x="${x - 6}" y="${y - 6}" width="12" height="12" fill="${r ? '#f8d23c' : '#fff'}" transform="rotate(45 ${x} ${y})"/>`; if (!r) continue;
    const p = pl(r.pid) || {}; const t = `${p.no ?? ''} ${shortP(p)}`.trim().slice(0, 8); const w = Math.max(20, t.length * 4.800 + 7); const lx = Math.max(w / 2, Math.min(100 - w / 2, L[b][0]));
    o += `<g data-a="runner:${b}" style="cursor:pointer"><rect x="${x - 17}" y="${b === 2 ? -1 : y - 11}" width="34" height="34" fill="transparent"/><rect x="${lx - w / 2}" y="${L[b][1] - 6.500}" width="${w}" height="13" rx="2" fill="#f8d23c"/><text x="${lx}" y="${L[b][1] + 3.300}" text-anchor="middle" font-size="9.500" font-weight="700" fill="#17201b">${esc(t)}</text></g>`;
  }
  return o + '</svg>';
}

/* ---------- small building blocks ---------- */
const back = (a = 'home') => `<button class="ghost bk" data-a="${a}">${ic('back')} ${T('Back')}</button>`;
const foot = (l, r = '') => `<div class="row foot">${l}<span class="sp"></span>${r}</div>`;
const closeB = (t = 'Close') => `<button data-a="close">${T(t)}</button>`;
const chips = (act, cur, list) => `<div class="row wrapy chips">${list.map(([v, l]) => `<button class="chip ${String(v) === String(cur) ? 'on' : ''}" data-a="${act}:${v}">${l}</button>`).join('')}</div>`;
const stepper = (label, key, val, step, zero) => `<div class="stp"><span class="sp">${label}</span><button data-a="rstep:${key}:${-step}" aria-label="${T('less')}" ${val <= 0 ? 'disabled' : ''}>−</button><b>${val === 0 && zero ? zero : val}</b><button data-a="rstep:${key}:${step}" aria-label="${T('more')}">+</button></div>`;
const toggle = (label, sub, key, on) => `<button class="tog ${on ? 'on' : ''}" data-a="rtog:${key}" role="switch" aria-checked="${!!on}"><span class="sp"><b>${label}</b><small>${sub}</small></span><i></i></button>`;

/* ---------- start screens ---------- */
const langSwitch = () => `<div class="seg lang">${[['en', 'English'], ['de', 'Deutsch']].map(([k, l]) => `<button class="${getLang() === k ? 'on' : ''}" data-a="lang:${k}">${l}</button>`).join('')}</div>`;
function welcome() {
  return `<div class="wl">${langSwitch()}<h1>${T('Baseball scoring for parents')}</h1><p>${T('Enter each play as it happens. The app works out the score and fills in the scoresheet.')}</p>
  <button class="big sun" data-a="practice"><b>${T('Try a practice inning')}</b><small>${T('Takes about two minutes and shows you where to tap.')}</small></button>
  <button class="big" data-a="skipIntro"><b>${T('Go straight to the app')}</b><small>${T('You can start the practice inning any time from the home screen.')}</small></button></div><div class="wr">${field({}).replace('viewBox="-2 3 104 94" preserveAspectRatio="xMidYMid meet"', 'viewBox="14 22 74 64" preserveAspectRatio="xMidYMid slice"')}</div>`;
}
const lineScore = (g, s, live = true) => { // innings, then runs, hits, errors
  const n = Math.max(g.rules.innings, s.inning, s.line[0].length); const sum = (q, k) => s.line[q].reduce((a, b) => a + (b[k] || 0), 0); const cur = (i) => (live && !s.ended && i + 1 === s.inning ? 'cur' : '');
  return `<table class="ls sc"><tr><th></th>${range(n).map((i) => `<th class="n ${cur(i - 1)}">${i}</th>`).join('')}<th class="t r1">R</th><th class="t">H</th><th class="t">E</th></tr>${[0, 1].map((q) => `<tr><td><span class="${live && !s.ended && s.half === q ? 'at' : ''}">${esc(g.teams[q].short || g.teams[q].name)}</span></td>${range(n).map((i) => `<td class="n ${cur(i - 1)}">${s.line[q][i - 1]?.played ? s.line[q][i - 1].r : ''}</td>`).join('')}<td class="t r1">${s.score[q]}</td><td class="t">${sum(q, 'h')}</td><td class="t">${sum(q, 'e')}</td></tr>`).join('')}</table>`;
};
const backupAt = () => load('backup', 0);
function backupBox() {
  const at = backupAt(), n = notBackedUp(games, at).length; const tab = 'standalone' in navigator && !navigator.standalone && navigator.maxTouchPoints > 1;
  return `<div class="bkb ${n ? 'due' : ''}"><div class="sp"><b>${at ? T('Last backup: {d}', { d: new Date(at).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' }) }) : T('No backup yet')}</b><small>${n ? `${T('Not backed up yet: {n}', { n })}. ` : ''}${T('Games and teams are stored only on this device.')}</small></div><button data-a="backup">${T('Save a backup')}</button></div>${tab ? `<p class="mut small">${T('On iPad and iPhone, add this page to the Home Screen and always open it from there. In a normal Safari tab, games can be deleted after a week without use. The Home Screen app starts empty, so save a backup here first and open it there.')}</p>` : ''}`;
}
function home() {
  const list = [...games].sort((a, b) => (b.meta.date + (b.meta.start || '')).localeCompare(a.meta.date + (a.meta.start || ''))).map((g) => [g, reduce(g)]); const cur = list.find(([, s]) => !s.ended);
  const nav = (a, i, t, h) => `<button class="nav" data-a="${a}">${ic(i)}<span><b>${T(t)}</b><small>${T(h)}</small></span></button>`; const op = (s) => (s.opens.length ? `<span class="tag">${T('{n} open', { n: s.opens.length })}</span>` : '<span></span>');
  const row = ([g, s]) => `<button class="game" data-a="open:${g.id}"><span class="mut small">${dmy(g.meta.date)}</span><span class="tm">${[0, 1].map((q) => `<span class="${s.ended && s.score[q] > s.score[1 - q] ? 'w' : ''}">${esc(g.teams[q].name)}</span><b>${s.score[q]}</b>`).join('')}</span>${op(s)}<span class="st">${s.ended ? 'Final' : inningName(s.inning, s.half)}</span></button>`;
  const rest = list.filter((x) => x !== cur);
  return `<header class="top"><h1>Scorer</h1>${langSwitch()}</header><div class="hm"><div>${cur ? `<button class="now" data-a="open:${cur[0].id}"><div class="row"><span class="sp">${esc(cur[0].teams[0].name)} @ ${esc(cur[0].teams[1].name)}<br><span class="small" style="color:#c4d5cb">${inningName(cur[1].inning, cur[1].half)}, ${cur[1].outs} ${cur[1].outs === 1 ? 'Out' : 'Outs'}</span></span>${op(cur[1])}<b class="go2">${T('Continue')}</b></div>${lineScore(...cur)}</button>` : ''}
  ${rest.length || !cur ? `<h2>${T('Games')}</h2>` : ''}${rest.length ? `<div class="list">${rest.map(row).join('')}</div>` : cur ? '' : `<p class="mut">${T('No games yet. Start by adding your players under Teams. You don’t need names for the other team.')}</p>`}
  ${backupBox()}</div>
  <div class="side"><button class="pri" data-a="newGame">${ic('plus')}${T('New game')}</button><div class="list">${nav('ground', 'field', 'Field setup', 'Distances for bases, lines and fences')}${nav('teams', 'team', 'Teams', 'Names and numbers')}${nav('season', 'chart', 'Season stats', 'Batting, pitching, fielding')}${nav('practice', 'play', 'Tutorial', 'A practice inning that shows you where to tap')}${nav('import', 'sheet', 'Open a file', 'A game or a backup')}</div></div></div>`;
}
function teamsScreen() {
  const t = teams.find((x) => x.id === V.team) || teams[0]; V.team = t?.id;
  return `<div class="wrap"><div class="row" style="margin-bottom:16px">${back(V.fromSetup ? 'backSetup' : 'home')}<h1 class="sp">Teams</h1><button data-a="addTeam">${ic('plus')} Team</button></div>
  ${phone() && t && !V.tpick ? `<div class="row"><b class="sp" style="font-size:19px">${esc(t.name)}</b><button data-a="tpick">${T('Other team')}</button></div>` : chips('team', V.team, teams.map((x) => [x.id, esc(x.name)]))}
  ${t ? `<div class="card" style="margin-top:14px"><div class="row" style="align-items:end;margin-bottom:14px"><label class="sp">${T('Team name')}<input data-c="tname" value="${esc(t.name)}"></label><label style="width:120px">${T('Short name')}<input data-c="tshort" value="${esc(t.short)}"></label></div>
  ${phone() ? t.roster.map((p) => `<div class="prow"><input inputmode="numeric" data-c="p:${p.id}:no" value="${esc(p.no)}" placeholder="${T('No.')}" aria-label="${T('No.')}"><input data-c="p:${p.id}:name" value="${esc(p.name)}" placeholder="Name" aria-label="Name" enterkeyhint="next"><button class="ghost" data-a="pmore:${p.id}" aria-label="${T('More')}" aria-expanded="${V.pmore === p.id}">${ic(V.pmore === p.id ? 'x' : 'dots')}</button>${V.pmore === p.id ? `<div class="pex"><label>${T('Pass no.')}<input data-c="p:${p.id}:pass" value="${esc(p.pass || '')}"></label><label>${T('Date of birth')}<input type="date" data-c="p:${p.id}:born" value="${esc(p.born || '')}"></label><button class="danger" data-a="delPlayer:${p.id}">${T('Remove')}</button></div>` : ''}</div>`).join('') : `<div class="row small mut" style="padding:0 2px 4px"><span style="width:74px">${T('No.')}</span><span class="sp">Name</span><span style="width:130px">${T('Pass no.')}</span><span style="width:160px">${T('Date of birth')}</span><span style="width:48px"></span></div>
  ${t.roster.map((p) => `<div class="row" style="margin-bottom:6px"><input style="width:74px" inputmode="numeric" data-c="p:${p.id}:no" value="${esc(p.no)}" aria-label="${T('No.')}"><input class="sp" data-c="p:${p.id}:name" value="${esc(p.name)}" aria-label="Name"><input style="width:130px" data-c="p:${p.id}:pass" value="${esc(p.pass || '')}" aria-label="${T('Pass no.')}"><input type="date" style="width:160px" data-c="p:${p.id}:born" value="${esc(p.born || '')}" aria-label="${T('Date of birth')}"><button class="ghost danger" data-a="delPlayer:${p.id}" aria-label="${T('Remove')}">${ic('x')}</button></div>`).join('')}`}
  <div class="row" style="margin-top:12px"><button class="pri" data-a="addPlayer">${ic('plus')} ${T('Player')}</button><button data-a="paste">${T('Paste a list')}</button></div></div>` : ''}</div>`;
}

/* ---------- field setup ---------- */
function groundScreen() {
  const q = V.ground, st = groundSteps(q.cat), i = Math.max(0, st.findIndex((s) => s.k === q.key)), s = st[i]; const src = (x) => (x === 'calc' ? T('calculated from the base distance') : x);
  return `<div class="gr"><div class="row wrapy grh">${back('groundBack')}<h1 class="sp">${T('Field setup')}</h1>${chips('gcat', q.cat, Object.keys(FIELDS).map((c) => [c, T(c === 'Adult' ? 'Adults' : c)]))}</div>
  <div class="grm"><div class="gdraw">${groundDraw(q.cat, s.k)}</div><div class="gside"><div class="gnow"><div class="mut small">${i ? T('Step {a} of {b}', { a: i, b: st.length - 1 }) : T(q.cat === 'Adult' ? 'Adults' : q.cat)}</div><h2>${T(s.title)}</h2>${s.v ? `<div class="gv">${s.v}</div>` : ''}<p>${T(s.text)}</p>${s.extra ? `<p>${s.extra}</p>` : ''}${s.src ? `<p class="mut small">${T('Source:')} ${src(s.src)}</p>` : ''}
  <div class="row"><button data-a="gstep:${i - 1}" ${i ? '' : 'disabled'} aria-label="${T('Back')}">${ic('back')}</button><button class="pri sp" data-a="gstep:${(i + 1) % st.length}">${T(i === 0 ? 'Start measuring' : i === st.length - 1 ? 'Done, back to overview' : 'Next step')}</button></div></div>
  <div class="list">${st.map((x, n) => `<button class="gli ${n === i ? 'on' : ''}" data-a="gstep:${n}"><span class="sp">${n ? n + '. ' : ''}${T(x.title)}</span><b>${x.v || ''}</b></button>`).join('')}</div></div></div></div>`;
}

/* ---------- new game: three short steps ---------- */
function newSetup() {
  const w = teams.find((t) => t.id === load('us', '')) || teams.find((t) => /wanderers/i.test(t.name)) || teams[0];
  V.setup = { step: 0, us: w?.id, them: null, first: 'home', ok: false, preset: 'u10', rules: { ...PRESETS[0].rules }, meta: { date: today(), place: 'Ballpark Spenadlwiese', no: '', league: 'Schülerliga Ost U10', umpires: '', scorer: load('scorer', ''), coachA: '', coachH: '' }, lu: [null, null], tab: 0 };
  fillLineups();
}
const LU = (t, order, def) => ({ teamId: t.id, name: t.name, short: t.short, roster: t.roster.length ? t.roster.map((p) => ({ ...p })) : range(9).map((k) => ({ id: uid(), no: '', name: `Player ${k}`, anon: true })), order, def, sel: null });
function fillLineups() { // lu[0] is always our team, lu[1] the opponent
  const u = V.setup; [u.us, u.them].forEach((id, i) => {
    if (u.lu[i]?.teamId === id) return; const t = teams.find((x) => x.id === id); if (!t) { u.lu[i] = null; return; }
    const L = LU(t, [], {}); const has = (p) => L.roster.some((r) => r.id === p); const last = [...games].reverse().map((g) => g.teams.find((x) => x.teamId === id)).find(Boolean);
    const known = (last?.order || []).filter(has); L.order = known.length ? known : L.roster.slice(0, u.rules.fielders).map((p) => p.id);
    if (known.length) for (const p in last.def) if (has(last.def[p])) L.def[p] = last.def[p]; if (!u.rules.dh) endDH(L);
    if (!known.length && t.roster.length) L.sel = 'p1'; u.lu[i] = L;
  });
}
function setupScreen() {
  const u = V.setup; const names = ['Teams', 'Rules', 'Players']; const body = [setupTeams, setupRules, setupPlayers][u.step](u);
  return `<div class="wrap"><div class="row" style="margin-bottom:14px">${back(u.step ? `step:${u.step - 1}` : 'home')}<h1 class="sp">${T('New game')}</h1></div>
  <div class="steps">${names.map((n, i) => `<button class="${i === u.step ? 'on' : ''}" data-a="step:${i}" ${i && !u.them ? 'disabled' : ''}>${i === 1 && u.ok ? ic('check') + ' ' : ''}${T(n)}</button>`).join('')}</div>${body}</div>`;
}
function setupTeams(u) {
  const m = (k, l, x = '') => `<label>${T(l)}<input data-c="meta:${k}" value="${esc(u.meta[k])}" ${x}></label>`; const us = teams.find((t) => t.id === u.us);
  return `<div class="card"><div class="row"><h2 class="sp" style="margin:0">${T('Our team')}: ${esc(us?.name || '')}</h2><button data-a="pickUs">${T('Change')}</button></div>${us && !us.roster.length ? `<div class="hint" style="margin-top:12px">${T('This team has no players yet. Enter them first, then come back here.')}</div><button class="pri" style="width:100%;margin-top:8px" data-a="toTeams">${T('Enter players')}</button>` : ''}${u.pick ? `<div style="margin-top:12px">${chips('us', u.us, teams.map((t) => [t.id, esc(t.name)]))}</div>` : ''}</div>
  <div class="card"><h2>${T('Who are you playing against?')}</h2>${chips('them', u.them, teams.filter((t) => t.id !== u.us).map((t) => [t.id, esc(t.name)]))}</div>
  <div class="card"><h2>${T('Who bats first?')}</h2><div class="picks two"><button class="pick ${u.first === 'home' ? 'on' : ''}" data-a="first:home"><b>${T('The other team')}</b><small>${T('We are the home team and start in the field')}</small></button><button class="pick ${u.first === 'away' ? 'on' : ''}" data-a="first:away"><b>${T('We do')}</b><small>${T('We are the away team')}</small></button></div></div>
  <details class="card"><summary>${T('Details for the scoresheet (can wait)')}</summary><div class="grid3" style="margin-top:12px">${m('date', 'Date', 'type="date"')}${m('place', 'Place')}${m('no', 'Game no.')}${m('league', 'League')}${m('umpires', 'Umpire')}${m('scorer', 'Scorer')}${m('coachA', 'Head coach away')}${m('coachH', 'Head coach home')}</div></details>
  <button class="pri next" data-a="step:1" ${u.them ? '' : 'disabled'}>${T(u.them ? 'Next: rules' : 'Pick the other team first')}</button>`;
}
function setupRules(u) {
  return `<h2>${T('Which kind of game?')}</h2><div class="picks">${PRESETS.map((p) => `<button class="pick ${u.preset === p.id ? 'on' : ''}" data-a="preset:${p.id}"><b>${T(p.name)}</b><small>${T(p.note)}</small></button>`).join('')}</div>
  <p class="mut" style="margin:16px 0 10px">${T('Check these with the umpire or the other coach before the game. Tap anything that needs changing.')} ${T('SBO: the rules of the Austrian federation for all leagues.')}</p>${rulesView(u.rules)}
  <button class="pri next" data-a="confirmRules">${T('Rules are right, next: players')}</button>`;
}
function setupPlayers(u) {
  const L = u.lu[u.tab]; const missing = !L.order.length;
  return `${chips('stab', u.tab, [0, 1].map((i) => [i, esc(u.lu[i].name)]))}<div class="card" style="margin-top:12px">${lineupEditor(L, u.tab, false)}</div>
  <button class="pri next" data-a="playBall" ${missing ? 'disabled' : ''}>Play Ball</button>`;
}

/* ---------- rules, as pictures instead of a form ---------- */
const R = () => (V.screen === 'setup' ? V.setup.rules : G.rules);
function rulesView(r) {
  const N = Math.max(9, r.innings); const strip = (f) => `<div class="strip">${range(N).map((i) => { const [c, l, a] = f(i); return a ? `<button class="${c}" data-a="${a}" aria-label="${T('Inning {n}', { n: i })}: ${l}"><b>${i}</b><small>${l}</small></button>` : `<div class="${c}"><b>${i}</b><small>${l}</small></div>`; }).join('')}</div>`;
  const inG = (i) => i <= r.innings; const isC = (i) => r.coachFrom > 0 && i >= r.coachFrom; const free = (i) => !r.inningMercy || i > r.innings - r.inningMercyFreeLast;
  const kids = r.coachFrom === 0 ? T('Kids pitch the whole game.') : r.coachFrom === 1 ? T('The coach pitches the whole game.') : T('Kids pitch until inning {a}, the coach from inning {b}.', { a: r.coachFrom - 1, b: r.coachFrom });
  const P = PITCH[r.age]; const rest = [[1, 0], ...[...P.rest].reverse()];
  const body = {
    length: () => `<p>${T('{n} innings. Tap an inning to change the length.', { n: r.innings })}</p>${strip((i) => [inG(i) ? 'in' : 'off', inG(i) ? '●' : '–', `rset:innings:${i}`])}<h3>${T('Time limit')}</h3>${chips('rset:timeLimit', r.timeLimit, [[0, T('None')], [60, '60 min'], [75, '75 min'], [90, '90 min'], [105, '105 min'], [120, '120 min']])}<h3>${T('Players in the field')}</h3>${chips('rset:fielders', r.fielders, [[9, '9'], [10, '10']])}${toggle(T('Tie-break in extra innings'), T('Each extra half inning starts with runners on 1st and 2nd'), 'tiebreak', r.tiebreak)}${toggle('Designated Hitter (DH)', T('Another player bats for the pitcher'), 'dh', r.dh)}`,
    pitching: () => `<p>${kids} ${T('Tap the inning where the coach starts.')}</p>${strip((i) => (inG(i) ? [isC(i) ? 'co' : 'kid', isC(i) ? 'Coach' : T('Kid'), `coachFrom:${i}`] : ['off', '–']))}${stepper(T('Coach takes over for the rest of the inning after this many walks and hit batters'), 'coachAfter', r.coachAfter, 1, T('never'))}${stepper(T('Most coach pitches per batter'), 'coachMax', r.coachMax, 1, T('no limit'))}`,
    runs: () => `<p>${r.inningMercy ? T('A half inning ends after {n} runs.', { n: r.inningMercy }) : T('No run limit per inning.')} ${r.mercyDiff ? T('The game ends early with a lead of {a} runs, from inning {b} on.', { a: r.mercyDiff, b: r.mercyAfter }) + (r.mercy2Diff ? ' ' + T('With a lead of {a} it already ends from inning {b} on.', { a: r.mercy2Diff, b: r.mercy2After }) : '') : T('No mercy rule.')}</p>${strip((i) => (inG(i) ? [free(i) ? 'kid' : 'in', free(i) ? '∞' : `max ${r.inningMercy}`] : ['off', '–']))}${stepper(T('Most runs per inning'), 'inningMercy', r.inningMercy, 1, T('no limit'))}${r.inningMercy ? stepper(T('Last innings without this limit'), 'inningMercyFreeLast', r.inningMercyFreeLast, 1, '0') : ''}${stepper(T('Lead that ends the game'), 'mercyDiff', r.mercyDiff, 1, T('off'))}${r.mercyDiff ? stepper(T('… not before inning'), 'mercyAfter', r.mercyAfter, 1) : ''}${r.mercyDiff && r.innings > 6 ? stepper(T('Bigger lead that ends it earlier'), 'mercy2Diff', r.mercy2Diff || 0, 5, T('off')) : ''}${r.mercyDiff && r.mercy2Diff ? stepper(T('… not before inning'), 'mercy2After', r.mercy2After || 0, 1) : ''}`,
    runners: () => `${toggle('Stealing', T('Runners may steal bases'), 'steal', r.steal)}${toggle('Wild Pitch / Passed Ball', T('Runners may advance when the catcher misses the ball'), 'wpAdvance', r.wpAdvance)}${toggle('Dropped Third Strike', T('Batter may run if the third strike is not caught'), 'dropped3', r.dropped3)}`,
    arms: () => `<h3>${T('Age group')}</h3>${chips('rage', r.age, Object.keys(PITCH).filter((a) => a !== 'Adult').map((a) => [a, a]))}${stepper(T('Most pitches per kid and day'), 'pitchLimit', r.pitchLimit, 5, T('no limit'))}<h3>${T('Days of rest after pitching')}</h3><div class="rest">${rest.map(([from, d], i) => `<div class="r${d}"><b>${d}</b><small>${from}${rest[i + 1] ? '–' + (rest[i + 1][0] - 1) : '+'} Pitches</small></div>`).join('')}</div>`,
  };
  return `<div class="rules">${ruleGroups(r.age).map((g) => { const ok = matchesSbo(g, r); const cite = !g.only || r.age === g.only; return `<section class="card rg"><div class="row"><h2 class="sp" style="margin:0">${T(g.title)}</h2>${ok === null || !cite ? '' : `<span class="tag ${ok ? 'good' : ''}">${ok ? ic('check') + ' ' + T('as in the SBO') : T('differs from the SBO')}</span>`}</div>${body[g.id]()}${cite ? `<button class="lnk" data-a="src:${g.id}">${T(V.src === g.id ? 'Hide the rule text' : 'Check the official rule')}</button>${V.src === g.id ? `<blockquote><p lang="de">${g.text}</p><p class="small">SBO ${SBO.version}, ${g.ref}, ${T('page')} ${g.page} · <a href="${SBO.url}#page=${g.page}" target="_blank" rel="noopener">${T('Open the PDF (needs internet)')}</a></p></blockquote>` : ''}` : ''}</section>`; }).join('')}</div>`;
}

/* ---------- players: tap two things to swap them ---------- */
function lineupEditor(L, i, ingame) {
  const n = R().fielders; const by = (pid) => L.roster.find((p) => p.id === pid); const pos = (pid) => posText(L, pid); const bench = L.roster.filter((p) => !active(L, p.id)); const dh = R().dh || !!L.def.DH; const arm = L.def.DH && !L.order.includes(L.def['1']) ? by(L.def['1']) : null; // the pitcher somebody bats for
  const selPos = L.sel?.[0] === 'p' && L.sel.length < 4 ? L.sel.slice(1) : ''; const selPl = selPos ? '' : L.sel; const free = range(n).filter((q) => !L.def[q]);
  const row = (p, k) => `<button class="li ${selPl === p.id || (selPos && L.def[selPos] === p.id) ? 'sel' : ''}" data-a="lt:${i}:${p.id}"><span class="n">${k ?? ''}</span><span class="p"><b>${esc(p.no)}</b> ${esc(pname(p))}</span><span class="ps">${k ? (pos(p.id) || '–') : ''}</span></button>`;
  const ask = selPos ? (L.def[selPos] ? T('{a} ({b}): now tap who takes over.', { a: esc(pname(by(L.def[selPos]) || {})), b: POSN[selPos] }) : T('Who plays {b}? Tap a name.', { b: `<b>${POSN[selPos]} (${selPos})</b>` })) : selPl ? T('{a}: now tap a player or a position.', { a: `<b>${esc(pname(by(selPl) || {}))}</b>` }) : T(ingame ? 'Tap two players to swap them. With a player from the bench it is a substitution.' : 'Tap two names to change the batting order, or a position and a name to place a player.');
  const seq = L.seq; const tools = seq ? '' : `<div class="row wrapy" style="margin-top:10px">${ingame ? '' : `<button data-a="seq:${i}">${T('Set the batting order')}</button>`}${L.def.DH ? `<button data-a="noDH:${i}">${T('No DH: the pitcher bats')}</button>` : ''}<button data-a="ladd:${i}">${ic('plus')} ${T('Player')}</button>${selPl ? `<button data-a="ledit:${i}">${T('Edit name')}</button>${ingame || (arm && arm.id === selPl) ? '' : L.order.includes(selPl) ? `<button data-a="lout:${i}">${T('To the bench')}</button>` : `<button data-a="lin:${i}">${T('Add to the batting order')}</button>`}` : ''}</div>`;
  if (seq) return `<div class="lsq"><div class="askl"><div class="row"><span class="sp">${T('Number {n} in the batting order: tap a name.', { n: `<b>${seq.length + 1}</b>` })}</span><button class="${seq.length ? 'pri' : ''}" data-a="seqEnd:${i}">${T(seq.length ? 'Done' : 'Cancel')}</button></div></div><div class="list">${L.roster.map((p) => { const k = seq.indexOf(p.id); return `<button class="li ${k >= 0 ? 'in' : ''}" data-a="lt:${i}:${p.id}"><span class="n">${k >= 0 ? k + 1 : ''}</span><span class="p"><b>${esc(p.no)}</b> ${esc(pname(p))}</span></button>`; }).join('')}</div></div>`;
  if (phone()) { // everything on one screen: positions as a strip that stays in place, names below
    const line = (p, k) => `<button class="li ${selPl === p.id || (selPos && L.def[selPos] === p.id) ? 'sel' : ''}" data-a="lt:${i}:${p.id}"><span class="n">${k ?? ''}</span><span class="p"><b>${esc(p.no)}</b> ${esc(pname(p))}</span>${k ? `<span class="pw">${pos(p.id) ? POSN[pos(p.id)] : T('no position')}</span><span class="ps">${pos(p.id)}</span>` : ''}</button>`;
    return `<div class="lph"><div class="askl">${ask}</div><div class="pstrip">${[...range(n), ...(dh ? ['DH'] : [])].map((q) => `<button class="${selPos === String(q) || (selPl && L.def[q] === selPl) ? 'sel' : L.def[q] ? 'in' : ''}" data-a="pt:${i}:${q}" aria-label="${POSN[q]}">${q}</button>`).join('')}</div></div><div class="list">${L.order.map((id, k) => line(by(id) || { id, name: '?', no: '' }, k + 1)).join('')}${arm ? line(arm, 'P') : ''}</div>${bench.length ? `<h3 class="bh">${T('Bench')}</h3><div class="list">${bench.map((p) => line(p)).join('')}</div>` : ''}${tools}`;
  }
  return `<div class="askl">${ask}</div><div class="lu"><div><div class="fieldbox">${field({ def: L.def, n, dh, act: `pt:${i}`, name: (x) => shortP(by(x)), sel: selPos || pos(selPl) })}</div>${free.length ? `<p class="small mut">${T('Nobody is playing {l} yet. You can start anyway.', { l: free.join(', ') })}</p>` : ''}</div>
  <div><div class="row small mut" style="padding:0 10px 4px"><span class="sp">${T('Batting order')}</span><span>Position</span></div><div class="list">${L.order.map((id, k) => row(by(id) || { id, name: '?', no: '' }, k + 1)).join('')}${arm ? row(arm, 'P') : ''}</div>${bench.length ? `<h3 style="margin:12px 0 6px">${T('Bench')}</h3><div class="list">${bench.map((p) => row(p)).join('')}</div>` : ''}
  ${tools}</div></div>`;
}
const Lof = (i) => (i === '9' ? V.dlg.L : V.setup.lu[i]);
function lineupTap(i, tok) {
  const L = Lof(i); if (L.seq) { const k = L.seq.indexOf(tok); if (k >= 0) L.seq.splice(k, 1); else L.seq.push(tok); if (L.seq.length === L.roster.length) A.seqEnd(i); return; } const live = i === '9'; const isP = (t) => t[0] === 'p' && t.length < 4; const a = L.sel; if (V.dlg) V.dlg.dirty = true;
  if (!a || a === tok) { L.sel = a === tok ? null : tok; return; } L.sel = null; const on = (x) => active(L, x); const was = before(L), started = live && G.events.length > 0;
  const put1 = (pid, q) => { const occ = L.def[q]; if (occ === pid) return; if (!on(pid)) { if (!enterAt(L, pid, q, live)) { toast(T('Tap the player who goes to the bench.')); L.sel = pid; return; } } else place(L, pid, q); if (!occ && isP(a)) { const n = range(R().fielders).find((k) => !L.def[k]); if (n) L.sel = 'p' + n; } };
  if (isP(a) && isP(tok)) { const x = a.slice(1), y = tok.slice(1), px = L.def[x], py = L.def[y]; if (!px && !py) { L.sel = tok; return; } if (px) place(L, px, y); else place(L, py, x); } else if (isP(a)) put1(tok, a.slice(1)); else if (isP(tok)) put1(a, tok.slice(1));
  else if (!on(a) && !on(tok)) L.sel = tok; else if (on(a) !== on(tok)) sub(L, a, tok); else if (live || !L.order.includes(a) || !L.order.includes(tok)) swapPos(L, a, tok); else { const x = L.order.indexOf(a), y = L.order.indexOf(tok); L.order[x] = tok; L.order[y] = a; }
  settle(L, started, was, R().fielders); if (live) warnLineup();
}
const warnLineup = () => { V.dlg.warn = lineupWarn(V.dlg.L, V.dlg.team); };

/* ---------- live game ---------- */
const minutes = () => { const f = G.events.find((e) => e.t !== 'lineup' && e.t !== 'note'); return f ? (Date.now() - f.at) / 6e4 : 0; };
let dayCache = null;
const ctx = () => { dayCache ||= pitchesOnDay(games, G.meta.date, G.id); return { minutes: S.ended ? 0 : minutes(), today: dayCache }; };

function bar() {
  const s = S; const n = full().opens.length; const g = V.tab === 'play';
  if (phone()) return `<div class="bar"><button data-a="${g ? 'home' : 'tab:play'}" aria-label="${T(g ? 'Home screen' : 'Back to the game')}">${ic('back')}</button><div class="sc psc">${[0, 1].map((q) => `<span class="${!s.ended && s.half === q ? 'at' : ''}">${esc((G.teams[q].short || G.teams[q].name).slice(0, 5))}</span><b>${s.score[q]}</b>`).join('')}</div>
  <div class="inn">${s.ended ? 'Final' : T(s.half ? 'Bottom {n}' : 'Top {n}', { n: s.inning })}<div class="outs">${[0, 1, 2].map((i) => `<span class="dot ${i < s.outs ? 'on' : ''}"></span>`).join('')} ${G.rules.timeLimit && !s.ended ? `${Math.floor(minutes())}/${G.rules.timeLimit} min` : 'Outs'}</div></div><span class="sp"></span>${n ? `<button class="openb" data-a="opens">${T('{n} open', { n })}</button>` : ''}<button data-a="undo" aria-label="${T('Undo')}">${ic('undo')}</button><button data-a="more" aria-label="${T('Menu')}">${ic('menu')}</button></div>`;
  return `<div class="bar"><button data-a="home" aria-label="${T('Home screen')}">${ic('back')}</button>${lineScore(G, s)}
  <div class="inn">${s.ended ? 'Final' : inningName(s.inning, s.half)}<div class="outs">${[0, 1, 2].map((i) => `<span class="dot ${i < s.outs ? 'on' : ''}"></span>`).join('')} Outs${G.rules.timeLimit && !s.ended ? ` · ${Math.floor(minutes())} / ${G.rules.timeLimit} min` : ''}</div></div>
  <span class="sp"></span>${n ? `<button class="openb" data-a="opens">${T('{n} open', { n })}</button>` : ''}${g && !G.practice && !s.ended ? `<button class="xp ${X() ? 'on' : ''}" data-a="expert" role="switch" aria-checked="${!!X()}"><i></i>${T('Expert')}</button>` : ''}<button data-a="undo" aria-label="${T('Undo')}">${ic('undo')}<span class="lbl">${T('Undo')}</span></button><button data-a="tab:${g ? 'sheet' : 'play'}">${ic(g ? 'sheet' : 'back')}<span class="${g ? 'lbl' : ''}">${T(g ? 'Scoresheet' : 'Back to the game')}</span></button><button data-a="more" aria-label="${T('Menu')}">${ic('menu')}<span class="lbl">${T('Menu')}</span></button></div>`;
}
function live() {
  const body = V.tab === 'play' ? playTab() : `<div class="scroll">${V.tab === 'sheet' ? sheetTab() : V.tab === 'log' ? logTab() : V.tab === 'rules' ? `<div class="wrap" style="padding-top:4px"><h1 style="margin-bottom:12px">${T('Rules of this game')}</h1>${rulesView(G.rules)}</div>` : statsBody([G], true)}</div>`;
  const nx = V.cursor === null ? null : G.events[V.cursor];
  return `${bar()}${V.cursor !== null ? `<div class="ins"><span class="sp">${nx ? T('Adding something you missed, before: {x}', { x: esc(describe(nx, reduce(G, V.cursor + 1).log.at(-1).before)) }) : T('Adding at the end')}</span><button data-a="insEnd">${T('Done, back to now')}</button></div>` : ''}${body}`;
}
const dots = (l, n, max, c) => `<div class="cd ${c}"><span>${l}</span>${range(max).map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div>`;
function playTab() {
  const s = S; const last = s.log.filter((l) => l.ev.t !== 'pitch').at(-1); const here = new Set(s.log.filter((l) => l.before.inning === s.inning && l.before.half === s.half).map((l) => l.ev.id)); const bad = s.problems.filter((p) => here.has(p.id)).slice(0, 2); const run = !s.ended && !s.halfOver && !s.over; const on = [1, 2, 3].some((b) => s.bases[b]);
  const ph = phone(); const left = `<div class="left">${ph ? '' : `<div class="fieldbox">${field({ def: s.def[fldTeam(s)], n: s.rules.fielders, coach: s.coach, bases: s.bases })}</div>`}
  ${last ? `<button class="last" data-a="evmenu:${last.ev.id}"><span class="sp"><small>${T('Last play')}</small>${esc(describe(last.ev, last.before))}</span><b>${T('Fix')}</b></button>` : ''}
  ${run ? `<div class="keys k2"><button data-a="runners" ${on ? '' : 'disabled'}>${ic('runner')}${T('A runner moved')}</button><button data-a="pos">${ic('swap')}${T('Change players')}</button></div>` : ''}</div>`;
  if (s.ended) return `<div class="main">${left}<div class="right"><div class="card"><h2>${T('Game over')}</h2><p style="font-size:30px;font-weight:800;margin:6px 0">${s.score[0]} : ${s.score[1]}</p><p class="mut">${esc(T(s.ended))}</p>${s.opens.length ? `<button class="hint" style="width:100%;margin-bottom:12px" data-a="opens">${T('Still to be checked: {n}. You can print anyway.', { n: s.opens.length })}</button>` : ''}${notBackedUp([G], backupAt()).length ? `<button class="hint" style="width:100%;margin-bottom:12px" data-a="backup">${T('This game is only on this device. Tap here to save a backup.')}</button>` : ''}<div class="list"><button class="pri" data-a="print">${T('Print scoresheet / PDF')}</button><button data-a="export">${T('Save game file')}</button><button data-a="league">${T('Pitch counts for the league')}</button></div></div>${pitchTable(s, true)}</div></div>`;
  if (!run) return `<div class="main">${left}<div class="right">${halfPanel(s)}</div></div>`;
  const b = s.batter, t = batTeam(s), o = s.order[t], slot = s.idx[t] % o.length; const p = s.pit[s.pitcher] || {}; const np = (p.NP || 0) + (ctx().today[s.pitcher] || 0);
  const next = nm(o[(slot + 1) % o.length]); const hs = [...hints(s, ctx()), ...bad.map((x) => ({ kind: 'bad', text: x.text, id: x.id }))];
  const card = `<div class="bat"><div class="row"><div class="sp"><small class="mut">${T('Now batting')}</small><div class="nm">${esc(nm(b))}</div><div class="small mut">${T('Next:')} ${esc(next)}</div></div><div>${dots('Balls', s.balls, 4, 'b')}${dots('Strikes', s.strikes, 3, 's')}</div></div>${X() ? pitchSeq() : ''}
  <button class="small mut pl" data-a="pitcher">${s.coach ? `<b class="tag">Coach Pitch</b>` : `${T('Pitching:')} <u>${esc(nm(s.pitcher))}</u>, ${np} Pitches${p.approx ? ` (${T('estimated')})` : ''}`}</button></div>`; const hs2 = hs.map((h) => h.id ? `<button class="hint bad" data-a="evmenu:${h.id}">${esc(T(h.text))} <u>${T('Fix')}</u></button>` : `<div class="hint ${h.kind}">${esc(T(h.text))}${h.kind === 'quiet' ? `. ${T('Only tell when asked.')}` : ''}</div>`).join('');
  if (ph) return `<div class="main pg ${V.hit ? 'hit' : ''}"><div class="pst"><div class="dia">${diamond(s.bases)}</div>${card}</div>${left}<div class="right">${hs2}${V.hit ? hitPanel(s) : pitchPanel(s)}</div></div>`;
  return `<div class="main">${left}<div class="right">${card}${hs2}${X() ? expertPanel(s) : V.hit ? hitPanel(s) : pitchPanel(s)}</div></div>`;
}
const opt = (k, c, a = `res:${k}`) => `<button class="${c}" data-a="${a}">${T(WORD[k])}<small>${T(MEANS[k])}</small></button>`;
function pitchPanel(s) {
  return `<h2 class="q">${T('What happened on this pitch?')}</h2>
  <div class="keys k3 tall"><button data-a="pitch:B">Ball<small>${T('outside, no swing')}</small></button><button data-a="pitch:T">Strike<small>${T('good pitch or missed swing')}</small></button><button data-a="pitch:F">Foul<small>${T('hit, but out of play')}</small></button></div>
  <button class="go" data-a="inplay">${T('Ball in play')}<small>${T('The batter hit it into the field')}</small></button>
  <div class="small mut ql">${T('If you’re not counting pitches, just tap the result:')}</div><div class="keys ${s.coach ? 'k1' : 'k3'}">${s.coach ? '' : opt('BB', 'soft')}${opt('K', 'soft')}${s.coach ? '' : opt('HP', 'soft')}</div>
  <button class="unk" data-a="missed">${T('I missed something / not sure')}</button>`;
}
// the pitches of the current plate appearance: B ball, C called, S swinging, F foul
function pitchSeq() {
  const l = []; for (let i = at() - 1; i >= 0 && !['play', 'next', 'bat', 'adj'].includes(G.events[i].t); i--) if (G.events[i].t === 'pitch') l.unshift(G.events[i].r);
  return `<div class="seq">${l.map((q) => `<i class="${q === 'B' ? '' : 's'}">${{ S: 'C', W: 'S', T: 'K' }[q] || q}</i>`).join('')}</div>`;
}
const CODE = { HP: 'HBP' };
function expertPanel(s) {
  const on = [1, 2, 3].filter((b) => s.bases[b]).length; const few = s.outs < 2; const c = s.coach;
  const key = (a, code, label, cl = '', dis = false) => `<button class="${cl}" data-a="${a}" ${dis ? 'disabled' : ''}><b>${code}</b><small>${T(label)}</small></button>`; const res = (k, cl, dis) => key(`res:${k}`, CODE[k] || k, WORD[k], cl, dis);
  return `<div class="keys k4 xk">${key('pitch:B', 'B', 'Ball')}${key('pitch:S', 'C', 'Called strike')}${key('pitch:W', 'S', 'Swinging strike')}${key('pitch:F', 'F', 'Foul')}</div>
  <div class="xh">${T('Batter safe')}</div><div class="keys k6 xk">${res('1B', 'g')}${res('2B', 'g')}${res('3B', 'g')}${res('HR', 'g')}${res('E', 'g')}${res('FC', 'g', !on)}</div>
  <div class="xh">${T('Batter out')}</div><div class="keys k5 xk">${res('GO', 'o')}${res('FO', 'o')}${res('K', 'o')}${res('SF', 'o', !(few && s.bases[3]))}${res('SH', 'o', !(few && on))}</div>
  <div class="xh">${T('Free base')}</div><div class="keys k4 xk lo">${res('BB', '', c)}${res('IBB', '', c)}${res('HP', '', c)}${res('CI', '')}</div>
  <div class="xh">${T('Runner on base')}</div><div class="keys k6 xk lo">${[['SB', 'Stolen Base'], ['CS', 'Caught Stealing'], ['PK', 'Pickoff'], ['WP', 'Wild Pitch'], ['PB', 'Passed Ball'], ['BK', 'Balk']].map(([k, l]) => key(`runx:${k}`, k, l, '', !on)).join('')}</div>
  <button class="unk" data-a="missed">${T('I missed something / not sure')}</button>`;
}
function hitPanel(s) {
  const on = [1, 2, 3].filter((b) => s.bases[b]); const few = s.outs < 2; const o = (k) => `<button data-a="res:${k}"><span>${T(WORD[k])}<small>${T(MEANS[k])}</small></span><i>${k}</i></button>`;
  return `<div class="row"><h2 class="q sp">${T('What happened to the batter?')}</h2><button data-a="nohit">${ic('back')} ${T('Back')}</button></div>
  <div class="hp"><div><h3 class="gt">${T('Safe')}</h3><div class="keys k1">${o('1B')}${o('2B')}${o('3B')}${o('HR')}${o('E')}${on.length ? o('FC') : ''}</div></div>
  <div><h3 class="rt">Out</h3><div class="keys k1">${o('GO')}${o('FO')}${few && s.bases[3] ? o('SF') : ''}${few && on.length ? o('SH') : ''}</div><button class="unk" style="width:100%;margin-top:12px" data-a="res:?"><span>${T('Not sure')}<small>${T('settle it later')}</small></span></button></div></div>`;
}
function halfPanel(s) {
  const t = batTeam(s); const l = s.line[t][s.inning - 1]; const nh = s.half ? [s.inning + 1, 0] : [s.inning, 1];
  return `${s.over ? `<div class="card"><h2>${T('The game may be over')}</h2><p>${esc(T(s.over))}</p><button class="pri" style="width:100%" data-a="end">${T('End the game')}</button></div>` : ''}
  <div class="card"><h2>${s.halfOver ? T('Teams change sides') : T('Keep playing?')}</h2><p style="font-size:19px">${s.halfOver ? esc(T(s.halfOver)) + '. ' : ''}${esc(G.teams[t].name)}: <b>${l.r}</b> ${l.r === 1 ? 'Run' : 'Runs'}, <b>${l.h}</b> ${l.h === 1 ? 'Hit' : 'Hits'}</p>
  ${s.halfOver ? `<p>${T('Did {team} change positions?', { team: esc(G.teams[t].name) })}</p><div class="list"><button class="${s.over ? '' : 'pri'} tallb" data-a="next">${T('No changes, continue')}<small>${inningName(...nh)}</small></button><button class="tallb" data-a="nextLineup:${t}">${T('Yes, change players')}</button></div>` : `<button style="width:100%" data-a="playOn">${T('Keep scoring')}</button>`}</div>
  ${s.opens.length ? `<div class="card"><h2>${T('Still to be checked')}</h2>${opensList(s)}</div>` : ''}`;
}
function pitchTable(s, card) {
  const rows = [0, 1].flatMap((t) => s.pitcherRows[t].filter((p) => !p.pid.startsWith('COACH')).map((p) => ({ t, pid: p.pid, n: (s.pit[p.pid].NP || 0) + ((ctx().today || {})[p.pid] || 0) }))); if (!rows.length) return '';
  const x = `<h2>Pitch Count</h2><div class="tw" style="margin:0"><table><tr><th>Pitcher</th><th>Team</th><th>${T('Pitches today')}</th><th>${T('Days of rest')}</th></tr>${rows.map((r) => `<tr><td>${esc(nm(r.pid))}</td><td>${esc(G.teams[r.t].short)}</td><td>${r.n}</td><td>${restDays(G.rules.age, r.n)}</td></tr>`).join('')}</table></div>`;
  return card ? `<div class="card">${x}</div>` : x;
}
const opensList = (s) => s.opens.map((o) => { const l = s.log.find((q) => q.ev.id === o.id); const ed = ['play', 'run'].includes(l.ev.t); return `<div class="op1"><b>${esc(T(o.text))}</b><div class="small mut">${inningName(l.before.inning, l.before.half)} · ${esc(describe(l.ev, l.before))}</div><div class="row" style="margin-top:8px">${ed ? `<button class="sp" data-a="edit:${o.id}">${T('Correct it')}</button>` : ''}<button class="sp" data-a="done:${o.id}">${T(l.ev.k === '?' ? 'Leave it unknown' : 'It is right as it is')}</button></div></div>`; }).join('');

const legend = (l) => `<table class="gl" style="margin-bottom:12px">${l.map(([a, b]) => `<tr><td><b>${a}</b></td><td>${T(b)}</td></tr>`).join('')}</table>`;
const SHEET_SIGNS = [['1B 2B 3B HR', 'Hit: the batter reached this base'], ['6-3', 'Out: 6 threw to 3. The numbers are the fielding positions'], ['F8', 'Fly ball caught by 8'], ['E5', 'Error by 5'], ['I II III', 'First, second and third out'], ['X4', 'Runner moved up when batter number 4 was at bat'], ['◆', 'Run scored. Half filled: unearned'], ['•', 'Each dot is one RBI'], ['K BB HP', 'Strikeout, Walk, Hit by Pitch'], ['SB CS PK WP PB', 'Stolen Base, Caught Stealing, Pickoff, Wild Pitch, Passed Ball'], ['*', 'Corrected by hand']];
const STAT_SIGNS = [['PA', 'Times at the plate'], ['AB', 'Times at the plate without walks, hit by pitch and sacrifices'], ['R', 'Runs scored'], ['H', 'Hits'], ['RBI', 'Runs that scored because of this batter'], ['AVG', 'Hits per at bat: .333 is one in three'], ['OBP', 'How often the batter reached base'], ['OPS, wOBA', 'Overall value of the batter, higher is better'], ['PO, A, E', 'Outs made, throws that led to an out, errors'], ['IP', 'Innings pitched'], ['ERA', 'Earned runs allowed per game']];
function sheetTab() {
  const s = full();
  return `<div class="row wrapy" style="margin-bottom:12px">${chips('side', V.side, [0, 1].map((i) => [i, esc(G.teams[i].name)]))}<span class="sp"></span><button data-a="meta">${T('Umpire, times, details')}</button><button class="pri" data-a="print">${T('Print / PDF')}</button></div><details><summary>${T('What do the signs mean?')}</summary>${legend(SHEET_SIGNS)}</details><p class="small mut" style="margin:0 0 8px">${T('Tap any box to correct that play.')}</p>${phone() ? `<button style="margin-bottom:8px" data-a="fit">${T(V.fit ? 'Larger' : 'Show the whole sheet')}</button>` : ''}<div class="${V.fit && phone() ? 'fit' : ''}" style="overflow-x:auto">${sheetSvg(G, s, V.side)}</div>`;
}
function logTab() {
  const s = full(); let o = ''; let key = ''; let pc = 0; const bad = Object.fromEntries(s.problems.map((p) => [p.id, p.text]));
  for (const { ev, before, after } of s.log) {
    const k = `${before.inning}${before.half}`; if (k !== key) { key = k; o += `<div class="half">${inningName(before.inning, before.half)} · ${esc(G.teams[before.half].name)}</div>`; pc = 0; }
    if (ev.t === 'pitch') { pc++; continue; }
    const run = after.score[0] + after.score[1] - before.score[0] - before.score[1]; const op = ev.open && !ev.open.done;
    o += `<button class="ev ${op ? 'op' : ''} ${bad[ev.id] ? 'pb' : ''}" data-a="evmenu:${ev.id}"><span class="t">${esc(describe(ev, before))}${op ? `<br><b class="small">${T('Open:')} ${esc(T(ev.open.text))}</b>` : ''}${bad[ev.id] ? `<br><b class="small danger">${esc(T(bad[ev.id]))}</b>` : ''}</span>${pc ? `<span class="small mut">${pc} P</span>` : ''}${run > 0 ? `<b>${after.score[0]}:${after.score[1]}</b>` : ''}${after.outs > before.outs ? `<span class="tag" style="background:var(--redbg);color:var(--red)">${after.outs} Out</span>` : ''}</button>`; pc = 0;
  }
  return `<h2>${T('All plays')}</h2><p class="mut">${T('Tap a play to correct it, or to add something you missed before it.')}</p>${o || `<p class="mut">${T('Nothing yet.')}</p>`}`;
}

/* ---------- statistics ---------- */
const f3 = (v) => (v == null ? '–' : v.toFixed(3).replace(/^0/, '')); const f2 = (v) => (v == null ? '–' : v.toFixed(2)); const pc = (v) => (v == null ? '–' : Math.round(v * 100) + ' %'); const n0 = (v) => v || 0;
function sprayView(c, name) {
  const ids = Object.keys(c.bat).filter((p) => c.bat[p].BB_ALL); if (!ids.length) return ''; if (V.spray && !ids.includes(V.spray)) V.spray = '';
  const l = c.balls.filter((b) => !V.spray || b.pid === V.spray), n = (f) => l.filter(f).length; const typed = n((b) => b.bb), rated = n((b) => b.q); const p = (a, b) => (b ? Math.round((a / b) * 100) + ' %' : '–'); const kv = (a, b) => `<div class="kv"><span>${a}</span><b>${b}</b></div>`;
  return `<h2>${T('Batted balls')}</h2>${chips('spray', V.spray || '', [['', T('Team')], ...ids.map((q) => [q, name(q)])])}<div class="spray" style="margin-top:10px"><div class="fieldbox">${field({ spots: l.filter((b) => b.spot).map((b) => ({ at: b.spot, c: b.hit ? '#f8d23c' : '#fff' })) })}</div><div><p class="small mut" style="margin:0 0 6px">${T('Yellow: hit. White: out or error.')}</p>${kv(T('Batted balls'), l.length)}${Object.entries(BBT).map(([k, t]) => kv(T(t), p(n((b) => b.bb === k), typed))).join('')}${kv(T('Hard contact'), p(n((b) => b.q === 3), rated))}</div></div>`;
}
function statsBody(gs, single) {
  const ids = single ? [G.teams[0].teamId, G.teams[1].teamId] : teams.map((t) => t.id).filter((id) => gs.some((g) => g.teams.some((t) => t.teamId === id)));
  if (!ids.includes(V.team)) V.team = ids.find((id) => /wanderers/i.test(teams.find((t) => t.id === id)?.name)) || ids[0]; if (!V.team) return `<details style="margin-bottom:8px"><summary>${T('What do the signs mean?')}</summary>${legend(STAT_SIGNS)}</details><p class="mut">${T('No games scored yet.')}</p>`;
  const c = collect(gs, V.team, gs.some((x) => x.rules.coachFrom || x.rules.coachAfter) ? V.split : ''); const name = (pid) => `${esc(c.names[pid].no)} ${esc(pname(c.names[pid]))}`; const nameOf = (id) => esc((single && G.teams.find((t) => t.teamId === id)?.name) || teams.find((t) => t.id === id)?.name || 'Team');
  const table = (rows, cols, sort) => { const k = Object.keys(rows).sort((a, b) => (rows[b][sort] || 0) - (rows[a][sort] || 0)); return `<div class="tw"><table><tr><th>${T('Player')}</th>${cols.map((q) => `<th>${q[0]}</th>`).join('')}</tr>${k.map((p) => `<tr><td>${name(p)}</td>${cols.map((q) => `<td>${q[1](rows[p])}</td>`).join('')}</tr>`).join('')}</table></div>`; };
  const g = (k) => [k, (x) => n0(x[k])]; const n = (gs[0]?.rules.fielders || 9) > 9 ? 10 : 9; const cp = gs.some((x) => x.rules.coachFrom || x.rules.coachAfter);
  const inn = (x, q) => { const v = ((x.outs || {})[q] || 0) / 3; return v ? (Number.isInteger(v) ? v : v.toFixed(1)) : ''; };
  return `<div class="row wrapy" style="margin-bottom:14px">${ids.map((id) => `<button class="chip ${id === V.team ? 'on' : ''}" data-a="team:${id}">${nameOf(id)}</button>`).join('')}<span class="sp"></span>${(cp ? [['', T('All pitches')], ['P', T('Kid pitches')], ['C', T('Coach pitches')]] : []).map(([k, l]) => `<button class="chip ${V.split === k ? 'on' : ''}" data-a="split:${k}">${l}</button>`).join('')}</div>
  <h2>Offense</h2>${table(c.bat, [g('G'), g('PA'), g('AB'), g('R'), g('H'), g('2B'), g('3B'), g('HR'), g('RBI'), g('BB'), g('K'), g('SB'), ['AVG', (x) => f3(x.AVG)], ['OBP', (x) => f3(x.OBP)], ['SLG', (x) => f3(x.SLG)], ['OPS', (x) => f3(x.OPS)], ['wOBA', (x) => f3(x.wOBA)], ['ISO', (x) => f3(x.ISO)], ['BABIP', (x) => f3(x.BABIP)], ['K%', (x) => pc(x.Kp)], ['BB%', (x) => pc(x.BBp)], [T('Contact%'), (x) => pc(x.CON)], ['P/PA', (x) => f2(x.PPA)]], 'PA')}
  ${sprayView(c, name)}
  <h2>Pitching</h2>${Object.keys(c.pit).length ? table(c.pit, [['IP', (x) => `${Math.floor(n0(x.outs) / 3)}.${n0(x.outs) % 3}`], ['Pitches', (x) => n0(x.NP)], ['Strike%', (x) => pc(x.STp)], g('BF'), g('H'), g('R'), g('ER'), g('BB'), g('K'), g('HP'), g('WP'), ['ERA', (x) => f2(x.ERA)], ['WHIP', (x) => f2(x.WHIP)], ['K/BF', (x) => pc(x.KBF)], ['P/BF', (x) => f2(x.PBF)]], 'NP') : `<p class="mut">${T('No data yet.')}</p>`}
  <h2>${T('Fielding and playing time')}</h2><p class="small mut">${T(cp ? 'Innings per position. “1C” is the kid at the pitcher’s spot while the coach pitches.' : 'Innings per position.')}</p>${Object.keys(c.fld).length ? table(c.fld, [g('PO'), g('A'), g('E'), g('DP'), ['FLD', (x) => f3(x.FLD)], ['Inn.', (x) => { const v = Object.values(x.outs || {}).reduce((a, b) => a + b, 0) / 3; return Number.isInteger(v) ? v : v.toFixed(1); }], ...['1', ...(cp ? ['1C'] : []), ...Array.from({ length: n - 1 }, (_, i) => String(i + 2))].map((q) => [q, (x) => inn(x, q)])], 'PO') : `<p class="mut">${T('No data yet.')}</p>`}
  <p class="small mut">${T('wOBA uses MLB weights, so only compare it within your own team. ERA is per {n} innings. After just a few plate appearances these numbers don’t say much.', { n: c.innings })}</p><button data-a="csv">${T('Save table (CSV)')}</button>`;
}
const seasonScreen = () => `<div class="wrap"><div class="row" style="margin-bottom:16px">${back()}<h1 class="sp">${T('Season stats')}</h1></div>${statsBody(games, false)}</div>`;

/* ---------- dialogs ---------- */
function openPlay(k, editId = null) {
  const i = editId ? G.events.findIndex((e) => e.id === editId) : at(); const s = reduce(G, i); const old = editId ? G.events[i] : null;
  const D = { type: 'play', s, i, editId, mode: old?.t === 'run' || k === 'run' ? 'run' : 'play', k: old?.k || k, f: [...(old?.f || [])], xf: [...(old?.xf || [])], bat: null, batHow: old?.batHow || '', xHow: old?.xHow || 'FC', fence: !!old?.fence, rbi: old?.rbi, open: old?.open && !old.open.done ? { ...old.open } : null, bb: old?.bb || null, q: old?.q || null, spot: old?.spot || null, moves: {}, target: 'bat', why: null };
  const src = old || (D.mode === 'run' ? { moves: [] } : suggest(s, k)); D.bat = src.bat ?? null; if (D.mode === 'run') D.how = old?.moves.find((m) => m.to)?.how || (s.rules.steal ? 'SB' : 'ADJ'), D.asked = !!old || s.rules.steal;
  for (const b of [1, 2, 3]) if (s.bases[b]) { const m = src.moves.find((x) => x.from === b); D.moves[b] = m ? { ...m, f: [...(m.f || [])], how: m.how || 'X' } : { from: b, to: b, f: [], how: 'X' }; }
  if (k === '?' && !old) D.open = { text: 'What happened?' };
  if (X() && !old) D.bb = { GO: 'G', FC: 'G', SH: 'G', FO: 'F', SF: 'F' }[k] || null;
  V.dlg = D; return D;
}
const BIP = new Set(['1B', '2B', '3B', 'HR', 'E', 'FC', 'GO', 'FO', 'SF', 'SH']); const BBT = { G: 'Ground', L: 'Line', F: 'Fly', P: 'Pop-up' };
function playDlg(D) {
  const s = D.s; const run = D.mode === 'run'; const pick = (act, v, o) => `<div class="row wrapy why">${Object.entries(o).map(([k, l]) => `<button class="chip ${k === v ? 'on' : ''}" data-a="${act}:${k}">${T(l)}</button>`).join('')}</div>`;
  const RH = s.rules.steal || s.rules.wpAdvance ? { SB: HOWS.SB, WP: HOWS.WP, PB: HOWS.PB, e: 'Error', BK: HOWS.BK, ADJ: HOWS.ADJ } : { e: 'Error', ADJ: HOWS.ADJ, SB: HOWS.SB, WP: HOWS.WP };
  const rows = [3, 2, 1].filter((b) => D.moves[b]).map((b) => {
    const m = D.moves[b]; const btn = (to, l, c = '') => `<button class="${m.to === to ? 'on' : ''} ${c}" data-a="mv:${b}:${to}">${l}</button>`; const moved = m.to !== b; const who = moved && (m.to === 0 || 'Ee'.includes(m.how));
    return `<div class="mv ${D.target === b ? 'on' : ''}" data-from="${b}"><div class="row"><b class="sp">${esc(nm(s.bases[b].pid))} <span class="mut">${T('was on {b}', { b: b + 'B' })}</span></b>${who ? `<button class="chain" data-a="target:${b}">${m.f.join('-') || (!run && m.to === 0 && D.k === 'FC' && D.f.length && Object.values(D.moves).filter((x) => x.to === 0).length === 1 ? D.f.join('-') : !run && m.to === 0 && D.f.length > 2 ? D.f.slice(0, -1).join('-') : T('who?'))}</button>` : ''}${moved && !run ? `<button class="lnk" data-a="why:${b}">${m.how === 'X' ? T('Reason') : T((m.to ? HOWS : OUTHOW)[m.how])}</button>` : ''}</div><div class="seg">${btn(b, T('stays'))}${[2, 3, 4].filter((x) => x > b).map((x) => btn(x, BASE[x])).join('')}${btn(0, 'Out', 'o')}</div>${D.why === b && moved ? pick(`how:${b}`, m.how, m.to ? HOWS : OUTHOW) : ''}${run && m.to === 0 ? pick(`how:${b}`, m.how, OUTHOW) : ''}</div>`;
  }).join('');
  let bat = '';
  if (!run) {
    const nat = HITS[D.k] || 1; const btn = (to, l, c = '') => `<button class="${D.bat === to ? 'on' : ''} ${c}" data-a="bat:${to}">${l}</button>`; const code = D.f.length ? (HITS[D.k] || D.k === 'FC' ? D.f.join('-') : chainText(D.k, D.f)) : '';
    bat = `<div class="mv ${D.target === 'bat' ? 'on' : ''}"><div class="row"><b class="sp">${esc(nm(batter(s)))} <span class="mut">${T('batter')}</span></b>${code || D.target !== 'bat' ? `<button class="chain" data-a="target:bat">${esc(code || T('who?'))}</button>` : ''}</div><div class="seg">${D.k === '?' ? btn(null, T("don't know")) : ''}${[1, 2, 3, 4].filter((b) => b >= nat).map((b) => btn(b, BASE[b])).join('')}${HITS[D.k] ? '' : btn(0, 'Out', 'o')}</div>
    ${D.k === 'K' && D.bat > 0 ? pick('batHow', D.batHow || 'WP', { WP: 'Wild Pitch', PB: 'Passed Ball', E2: 'Error Catcher' }) : ''}${D.k === 'SH' && D.bat > 0 ? pick('batHow', D.batHow || 'FC', { FC: "Fielder's Choice", E: 'Error' }) : ''}${D.k === 'SF' && D.bat > 0 ? `<div class="small mut" style="margin-top:8px">${T('Fly ball dropped: counts as an error of the fielder.')}</div>` : ''}${D.bat > nat && D.bat !== null && D.k !== 'HR' && D.k !== '?' ? `<div class="small mut" style="margin-top:8px">${T('Why farther than {b}?', { b: nat + 'B' })}</div>${pick('xHow', D.xHow, { FC: 'Throw went to another runner', e: 'Error' })}${D.xHow === 'e' ? `<button class="chain" data-a="target:x">${D.xf.length ? 'e' + D.xf.at(-1) : T('who?')}</button>` : ''}` : ''}
    ${D.k === 'HR' && s.rules.inningMercy ? toggleF(T('Over the fence'), T('All runs count, even above the limit'), D.fence) : ''}</div>`;
  }
  const noSteal = run && ((!s.rules.steal && D.how === 'SB') || (!s.rules.wpAdvance && ['WP', 'PB'].includes(D.how)));
  const label = run ? T('For an out or an error: tap the fielders involved') : D.target === 'x' ? T('Who made the error?') : D.target !== 'bat' ? T('Who got the runner from {b}? Tap in order.', { b: D.target + 'B' }) : HITS[D.k] ? T(X() ? 'Tap where the ball landed' : 'Where did the ball go? Tap the nearest fielder.') : D.k === 'E' ? T('Who made the error?') : D.k === 'FO' || D.k === 'SF' ? T('Who caught it?') : D.k === 'K' ? T('Only if the catcher threw to a base: tap the fielders.') : D.k === '?' ? T('Who had the ball? You can skip this.') : T('Who touched the ball? Tap in order.');
  const ball = X() && !run && BIP.has(D.k); const cur = D.target === 'bat' ? D.f : D.target === 'x' ? D.xf : D.moves[D.target]?.f || []; const kinds = V.dlg.pick;
  const who = `<div><h3><i class="no">${run ? 2 : 1}</i>${label}</h3><div class="fieldbox">${field({ def: s.def[fldTeam(s)], n: s.rules.fielders, act: 'chain', hit: cur, aim: ball, spot: ball ? D.spot : null })}</div><div class="row" style="margin-top:8px"><b class="sp">${cur.join(' → ')}</b><button data-a="chainDel" ${cur.length ? '' : 'style="visibility:hidden"'}>${T('Remove last')}</button></div>${ball ? `<div class="bbx"><div><label>${T('Type of ball')}</label><div class="seg">${Object.entries(BBT).map(([k, l]) => `<button class="${D.bb === k ? 'on' : ''}" data-a="bb:${k}">${T(l)}</button>`).join('')}</div></div><div><label>${T('Contact')}</label><div class="seg">${['Weak', 'Medium', 'Hard'].map((l, i) => `<button class="${D.q === i + 1 ? 'on' : ''}" data-a="bq:${i + 1}">${T(l)}</button>`).join('')}</div></div></div>` : ''}</div>`;
  const noBall = !run && ['BB', 'IBB', 'HP', 'CI'].includes(D.k) && D.target === 'bat';
  const moves = `<div class="mvs"><h3>${noBall ? '' : `<i class="no">${run ? 1 : 2}</i>`}${run ? T('Tap where each runner is now') : T('Check where everyone is now')}</h3>${run ? `<div class="small mut">${T('How?')}</div>${pick('rhow', D.asked && !D.outOnly ? D.how : '', RH)}` : ''}${bat}${rows}${noSteal ? `<div class="hint">${T('Not allowed under these rules. You can still save it if the umpire lets it stand.')}</div>` : ''}</div>`;
  return `<div class="dlg play"><div class="row dh" style="margin-bottom:12px"><h2 class="sp" style="margin:0">${run ? T('Which runner moved?') : T(WORD[D.k])}</h2>${D.editId && !run ? `<button data-a="kinds">${T('It was something else')}</button>` : ''}<button class="chip ${D.open ? 'on am' : ''}" data-a="dopen">${ic('flag')} ${T('Check later')}</button></div>
  ${kinds ? `<div class="row wrapy why" style="margin:0 0 12px">${Object.keys(WORD).map((k) => `<button class="chip ${k === D.k ? 'on' : ''}" data-a="kind:${k}">${T(WORD[k])}</button>`).join('')}</div>` : ''}
  ${D.open ? `<input style="margin-bottom:10px" data-c="dtext" value="${esc(T(D.open.text))}" aria-label="${T('Open question')}">` : ''}
  <div class="${noBall ? '' : 'pd'} ${run ? 'rv' : ''}">${noBall ? moves : run ? moves + who : who + moves}</div>
  ${foot(closeB('Cancel'), `<button class="pri save" data-a="savePlay">${T('Save')}</button>`)}</div>`;
}
const toggleF = (l, h, on) => `<button class="tog ${on ? 'on' : ''}" data-a="fence" role="switch" aria-checked="${on}"><span class="sp"><b>${l}</b><small>${h}</small></span><i></i></button>`;
function savePlay() {
  const D = V.dlg; const moves = Object.values(D.moves).filter((m) => m.to !== m.from).map((m) => ({ ...m, f: [...m.f] }));
  if (D.mode === 'run' && !moves.length) { toast(T('No runner has moved yet.')); return; }
  // one error or wild pitch counts once, further runners get it in brackets
  // (the same fielder on the same play is the same error, whatever the runners did with it)
  const extra = D.mode === 'play' && D.bat > (HITS[D.k] || 1) && D.k !== '?'; const seen = new Set(); const errs = [];
  if (D.mode === 'play' && (D.k === 'E' || (D.k === 'SF' && D.bat > 0) || (D.k === 'SH' && D.bat > 0 && D.batHow === 'E'))) errs.push(D.f.at(-1));
  for (const m of [...moves].sort((a, b) => (b.how === 'E') - (a.how === 'E') || b.from - a.from)) {
    delete m.par; if (m.to === 0 || !['E', 'e', 'WP', 'PB', 'BK'].includes(m.how)) continue;
    if (m.how === 'E' && D.k === 'E' && D.mode === 'play' && !m.f.length) m.f = [...D.f];
    if ('Ee'.includes(m.how)) { const f = m.f.at(-1); if (errs.length && (!f || errs.includes(f) || errs.includes(undefined))) m.par = true; else errs.push(f); } else { if (seen.has(m.how)) m.par = true; seen.add(m.how); }
  }
  let ev = D.mode === 'run' ? { t: 'run', moves } : { t: 'play', k: D.k, f: D.f, bat: D.bat, moves };
  if (D.mode === 'play') {
    if (['K', 'SH'].includes(D.k) && D.bat > 0) ev.batHow = D.batHow || (D.k === 'K' ? 'WP' : 'FC');
    if (extra) { ev.xHow = D.xHow; ev.xf = D.xf; } if (D.fence) ev.fence = true;
    if (typeof D.rbi === 'number') ev.rbi = D.rbi; if (BIP.has(D.k)) { if (D.bb) ev.bb = D.bb; if (D.q) ev.q = D.q; if (D.spot) ev.spot = D.spot; } ev = tidy(ev);
  }
  if (D.open) ev.open = { text: D.open.text || 'Not sure' };
  else if (D.mode === 'run' && !D.asked && moves.some((m) => m.to)) ev.open = { text: 'How did the runner move?' };
  else if (['GO', 'FO', 'E', 'SF'].includes(D.k) && D.mode === 'play' && !ev.f.length) ev.open = { text: 'Which fielder?' };
  else if (moves.some((m) => m.to === 0 && !m.f.length && !(D.k === 'FC' && ev.f?.length))) ev.open = { text: 'Who made the out?' };
  V.dlg = null;
  const wild = X() && !D.editId && D.mode === 'run' && moves.some((m) => ['WP', 'PB'].includes(m.how)) && G.events[at() - 1]?.t !== 'pitch';
  if (D.editId) { commit(() => { G.events[D.i] = { ...ev, id: D.editId, at: G.events[D.i].at }; }); const p = reduce(G).problems.length; render(); toast(p ? T('Saved. Later entries that no longer fit: {n}', { n: p }) : T('Saved. Later plays have been updated.'), p ? [T('Show'), () => { V.dlg = { type: 'evmenu', id: full().problems[0].id }; }] : null); } else { add(ev); if (wild && !S.halfOver) toast(T('Is this pitch counted yet?'), [T('Add a Ball'), () => add({ t: 'pitch', r: 'B' })]); }
}

const item = (a, t, h = '', c = '') => `<button class="it ${c}" data-a="${a}"><b>${t}</b>${h ? `<small>${h}</small>` : ''}</button>`;
const DLG = {
  play: playDlg,
  missed: () => `<div class="dlg sm"><h2>${T('What did you miss?')}</h2><div class="list">${item('res:?', T('What this batter did'), T('Saved as open. The next batter comes up.'))}${item('adj', T('Several plays'), T('Enter the current outs, runners and score, then carry on.'))}${item('flag', T("I don't understand the umpire's call"), T('Also for protests. You get a reminder at the side change.'))}${item('batter', T('A different kid is batting'), T('Pick who is really up.'))}${item('forgot', T('Something earlier in the game'), T('Pick the spot in the list of plays.'))}</div>${foot('', closeB('Cancel'))}</div>`,
  evmenu(D) {
    const s = full(); const l = s.log.find((x) => x.ev.id === D.id); if (!l) return ''; const e = l.ev; const pa = s.pas.find((p) => p.id === e.id); const bad = s.problems.filter((p) => p.id === e.id); const open = e.open && !e.open.done;
    return `<div class="dlg sm"><h2>${esc(describe(e, l.before))}</h2><p class="mut">${inningName(l.before.inning, l.before.half)}, Outs: ${l.before.outs}</p>${bad.map((b) => `<div class="hint bad" style="margin-bottom:8px">${esc(T(b.text))}</div>`).join('')}<div class="list">
    ${['play', 'run'].includes(e.t) ? item(`edit:${e.id}`, T('Correct this play'), '', 'pri') : ''}${e.t === 'lineup' ? item(`editLineup:${e.id}`, T('Correct the players'), '', 'pri') : ''}${item(`insert:${e.id}`, T('Something is missing before this'))}${open ? item(`done:${e.id}`, `${T('It is right as it is')}`, esc(T(e.open.text))) : item(`flag:${e.id}`, `${ic('flag')} ${T('Check later')}`)}${item(`del:${e.id}`, T('Delete'), e.t === 'play' ? T('Later batters move up by one.') : '', 'danger')}</div>
    ${e.t === 'play' ? `<details style="margin-top:12px" ${D.det ? 'open' : ''}><summary data-a="det">${T('RBI and earned runs')}</summary><div class="row" style="margin-top:8px"><span class="sp">RBI</span>${[0, 1, 2, 3, 4].map((n) => `<button class="${pa?.rbi === n ? 'pri' : ''}" data-a="rbi:${e.id}:${n}">${n}</button>`).join('')}</div>${pa?.run ? `<div class="seg" style="margin-top:8px"><button class="${pa.earned ? 'on' : ''}" data-a="er:${pa.id}:1">Earned Run</button><button class="${pa.earned ? '' : 'on'}" data-a="er:${pa.id}:0">Unearned Run</button></div>` : ''}</details>` : ''}${foot('', closeB())}</div>`;
  },
  flag(D) {
    const q = ["Umpire's call unclear", 'Protest or appeal', 'Does the run count?', 'Hit or error?', 'Which player was it?']; const l = D.id ? full().log.find((x) => x.ev.id === D.id) : S.log.filter((x) => x.ev.t !== 'pitch').at(-1); D.id ||= l?.ev.id;
    return `<div class="dlg sm"><h2>${T('Check later')}</h2><p class="mut">${l ? esc(describe(l.ev, l.before)) : T('About the game in general')}</p><div class="list">${q.map((t) => item(`setflag:${t}`, T(t))).join('')}<div class="row"><input class="sp" id="ft" placeholder="${T('Your own question')}" aria-label="${T('Your own question')}"><button class="pri" data-a="setflag:">${T('Save')}</button></div></div>${foot('', closeB('Cancel'))}</div>`;
  },
  opens() { const s = full(); return `<div class="dlg sm"><h2>${T('Still open')}</h2>${opensList(s) || `<p class="mut">${T('All settled.')}</p>`}${foot('', closeB())}</div>`; },
  adj(D) {
    const s = S; const t = batTeam(s); const on = D.bases[D.b];
    return `<div class="dlg sm"><h2>${T('How does it look on the field now?')}</h2><h3>Outs</h3><div class="seg">${[0, 1, 2, 3].map((n) => `<button class="${D.outs === n ? 'on' : ''}" data-a="aouts:${n}">${n}</button>`).join('')}</div>
    <h3 style="margin-top:16px">${T('Runners: tap a base, then the player')}</h3><div class="seg">${[1, 2, 3].map((b) => `<button class="${D.b === b ? 'on' : ''}" data-a="abase:${b}">${b}B<small>${D.bases[b] ? esc(short(D.bases[b])) : T('empty')}</small></button>`).join('')}</div>${D.b ? `<div class="row wrapy why"><button class="chip ${on ? '' : 'on'}" data-a="arun:">${T('empty')}</button>${s.order[t].map((p) => `<button class="chip ${on === p ? 'on' : ''}" data-a="arun:${p}">${esc(nm(p))}</button>`).join('')}</div>` : ''}
    <h3 style="margin-top:16px">Runs</h3>${[0, 1].map((i) => `<div class="stp"><span class="sp">${esc(G.teams[i].name)}</span><button data-a="aruns:${i}:-1">−</button><b>${s.score[i] + D.runs[i]}</b><button data-a="aruns:${i}:1">+</button></div>`).join('')}<h3 style="margin-top:16px">${T('Who is batting now?')}</h3><div class="row" style="margin-top:6px"><b class="sp">${esc(nm(s.order[t][D.next]))}</b><button data-a="anext">${T('Change')}</button></div>${D.pick ? `<div class="row wrapy why">${s.order[t].map((p, i) => `<button class="chip ${i === D.next ? 'on' : ''}" data-a="anext:${i}">${esc(nm(p))}</button>`).join('')}</div>` : ''}${D.next === s.idx[t] % s.order[t].length ? '' : `<p class="small mut" style="margin:6px 0 0">${T('The batters in between are saved as missed. You can fill them in later.')}</p>`}${foot(closeB('Cancel'), `<button class="pri save" data-a="saveAdj">${T('Save and go on')}</button>`)}</div>`;
  },
  batter(D) {
    const s = S; const t = batTeam(s); const n = s.order[t].length; const cur = s.idx[t] % n; if (D.to === undefined) return `<div class="dlg sm"><h2>${T('Who is batting?')}</h2><div class="grid2 two">${s.order[t].map((p, i) => `<button class="${i === cur ? 'pri' : ''}" style="text-align:left" data-a="bsel:${i}">${i + 1}. ${esc(nm(p))}</button>`).join('')}</div>${foot(`<button data-a="lineup:${t}">${T('Not in the list')}</button>`, closeB('Cancel'))}</div>`;
    const k = (D.to - cur + n) % n; return `<div class="dlg sm"><h2>${esc(nm(s.order[t][D.to]))}</h2><p>${k === 1 ? T('One batter in between has no entry.') : T('{n} batters in between have no entry.', { n: k })}</p><div class="list">${item('bmiss', T('I missed them'), T('Saved as open, to settle later.'), 'pri')}${item('bset', T('They did not bat'), T('Only change the batter.'))}</div>${foot('', closeB('Cancel'))}</div>`;
  },
  pitcher() {
    const s = S; const id = s.pitcher; const p = s.pit[id] || {};
    return `<div class="dlg sm"><h2>${T('Pitching:')} ${esc(nm(id))}</h2><div class="stp"><span class="sp">Pitch Count<small class="mut" style="display:block">${T('Only tell when asked.')}</small></span><button data-a="pc:-1">−</button><b>${p.NP || 0}</b><button data-a="pc:1">+</button></div>${s.coach ? '' : `<div class="list" style="margin-top:6px">${item(`lineup:${fldTeam(s)}`, T('New pitcher from the team'))}${item('newPitcher', T('New pitcher, name unknown'))}</div>`}<h3 style="margin-top:14px">${T('Until the end of this half inning')}</h3><div class="seg"><button class="${s.coach ? '' : 'on'}" data-a="coach:0">${T('A kid pitches')}</button><button class="${s.coach ? 'on' : ''}" data-a="coach:1">${T('The coach pitches')}</button></div>${foot('', closeB())}</div>`;
  },
  lineup(D) { return `<div class="dlg"><div class="row wrapy" style="margin-bottom:10px"><h2 class="sp" style="margin:0">${T('Change players')}</h2>${D.editId ? '' : chips('lteam', D.team, [0, 1].map((i) => [i, esc(G.teams[i].name)]))}</div>${D.warn?.length ? D.warn.map((w) => `<div class="hint quiet" style="margin-bottom:8px">${esc(w)}</div>`).join('') : ''}${lineupEditor(D.L, 9, true)}${foot(closeB('Cancel'), `<button class="pri save" data-a="saveLineup">${T('Save')}</button>`)}</div>`; },
  player(D) { return `<div class="dlg sm"><h2>${T(D.id ? 'Edit player' : 'New player')}</h2><div class="row"><label style="width:110px">${T('No.')}<input id="pno" inputmode="numeric" value="${esc(D.no || '')}"></label><label class="sp">Name<input id="pname" value="${esc(D.name || '')}"></label></div>${foot(`<button data-a="playerBack">${T('Cancel')}</button>`, `<button class="pri" data-a="savePlayer">${T('Save')}</button>`)}</div>`; },
  more(D) {
    const s = S; const run = !s.ended; return `<div class="dlg sm"><h2>${T('Menu')}</h2><div class="tiles two">${phone() ? item('tab:sheet', T('Scoresheet'), T('View or print'), 'full') : ''}${item('tab:log', T('All plays'), T('Correct or add'))}${item('tab:stats', T('Statistics'), T('This game'))}${item('tab:rules', T('Rules'), T('Look up or change'))}${item('groundG', T('Field setup'), T('Distances'))}${item('pitcher', 'Pitcher', T('Pitch count, coach or kid'))}${item('help', T('Help'), T('What the words mean'))}${item('export', T('Save game file'), T('Backup or hand over'))}${run ? item('end', T('End the game')) : item('reopen', T('Open the game again'))}${item('practice', T(G.practice ? 'Restart the tutorial' : 'Start the tutorial'), G.practice ? '' : T('Your game is saved. You come back to it afterwards.'), 'full')}</div>
    <details style="margin-top:14px" ${D.det ? 'open' : ''}><summary data-a="det">${T('More')}</summary><div class="list" style="margin-top:8px">${run ? item('lineup:' + fldTeam(s), T('Change players')) : ''}${item('note', T('Comment for the scoresheet'))}${item('meta', T('Umpire, times, details'))}${redo.length ? item('redo', T('Redo')) : ''}${!run || s.halfOver ? '' : item('forceNext', T('End this half inning early'))}${item('league', T('Pitch counts for the league'))}${item('delGame', T('Delete this game'), '', 'danger')}</div></details>${foot('', closeB())}</div>`;
  },
  help() { const w = [['Ball', 'outside, no swing'], ['Strike', 'good pitch or missed swing'], ['Foul', 'hit, but out of play'], ...['BB', 'K', 'HP', '1B', '2B', '3B', 'HR', 'GO', 'FO', 'E', 'FC', 'SF', 'SH'].map((k) => [WORD[k], MEANS[k]])]; return `<div class="dlg sm"><h2>${T('What the words mean')}</h2><table class="gl">${w.map(([a, b]) => `<tr><td><b>${a}</b></td><td>${T(b)}</td></tr>`).join('')}<tr><td><b>1–9</b></td><td>${range(9).map((n) => `${n} ${POSN[n]}`).join(', ')}</td></tr></table>${foot(`<button data-a="practice">${T('Start the tutorial')}</button>`, closeB())}</div>`; },
  end() { const o = [S.over, 'Time limit', 'Darkness', 'Rain', 'Forfeit', 'By agreement'].filter(Boolean); return `<div class="dlg sm"><h2>${T('Why does the game end?')}</h2><div class="list">${o.map((r, i) => item(`doEnd:${esc(r)}`, esc(T(r)), '', i || !S.over ? '' : 'pri')).join('')}</div>${foot('', closeB('Cancel'))}</div>`; },
  meta() { const f = [['date', 'Date', 'date'], ['place', 'Place'], ['no', 'Game no.'], ['league', 'League'], ['start', 'Start', 'time'], ['end', 'End', 'time'], ['umpires', 'Umpire'], ['scorer', 'Scorer'], ['coachA', 'Head coach away'], ['coachH', 'Head coach home'], ['crowd', 'Spectators']]; return `<div class="dlg sm"><h2>${T('Details for the scoresheet')}</h2><div class="grid2 two">${f.map(([k, l, t]) => `<label>${T(l)}<input type="${t || 'text'}" data-c="gmeta:${k}" value="${esc(G.meta[k] || '')}"></label>`).join('')}</div>${foot('', `<button class="pri" data-a="close">${T('Done')}</button>`)}</div>`; },
  confirm(D) { return `<div class="dlg sm"><h2>${esc(D.title)}</h2><p>${esc(D.text)}</p>${foot(closeB('Cancel'), `<button class="danger" data-a="yes">${esc(D.ok)}</button>`)}</div>`; },
  text(D) { return `<div class="dlg sm"><h2>${esc(D.title)}</h2>${D.help ? `<p class="mut small">${esc(D.help)}</p>` : ''}<textarea id="tx" rows="${D.rows || 3}">${esc(D.value || '')}</textarea>${D.fn ? foot(closeB('Cancel'), `<button class="pri" data-a="saveText">${T('Save')}</button>`) : foot('', closeB())}</div>`; },
  tourEnd() { return `<div class="dlg sm"><h2>${T('That is all you need')}</h2><p>${T('That covers most of a game. If you miss something, use the yellow button and carry on.')}</p><div class="list">${V.ret ? `<button class="pri" data-a="open:${V.ret}">${T('Back to your game')}</button>` : `<button class="pri" data-a="newGame">${T('Set up a real game')}</button>`}<button data-a="practice">${T('Restart the tutorial')}</button><button data-a="home">${T('Home screen')}</button></div></div>`; },
};

/* ---------- practice inning: the real app, with a pointer ---------- */
const TOUR = [
  ['.bar .sc', 'The score, inning and outs are up here and update as you go.'], ['.bat', 'This kid is batting now. The dots count balls and strikes.'],
  ['[data-a="pitch:B"]', 'The first pitch goes wide. Tap Ball.', 'pitch:B'], ['[data-a="inplay"]', 'Next pitch: the kid hits the ball into the field. Tap here.', 'inplay'],
  ['[data-a="res:1B"]', 'The ball lands in the outfield and the kid makes it to 1st base, so tap Single.', 'res:1B'], ['[data-a="chain:7"]', 'It went to left field. Tap fielder 7.', 'chain:7'], ['[data-a="savePlay"]', 'The batter is already on 1st base, so just tap Save.', 'savePlay'],
  ['[data-a="runner:1"]', 'The yellow label is your runner. Tap it only if a runner moves between two hits.'], ['[data-a="inplay"]', 'Next batter, first pitch: a ground ball.', 'inplay'], ['[data-a="res:GO"]', 'A fielder throws it to 1st base in time and the batter is out. Tap Groundout.', 'res:GO'],
  ['[data-a="chain:6"]', 'Tap the fielders in the order they had the ball, starting with the shortstop (6).', 'chain:6'], ['[data-a="chain:3"]', '… then 1st base, 3.', 'chain:3'], ['.mv[data-from="1"]', 'The app moved the runner to 2nd base. If that is wrong, you tap the right base here.'], ['[data-a="savePlay"]', 'Looks right. Save.', 'savePlay'],
  ['[data-a="missed"]', 'Someone starts talking to you and you miss a batter. Tap here.', 'missed'], ['[data-a="res:?"]', 'You missed what this batter did.', 'res:?'], ['[data-a="savePlay"]', 'You can leave this as it is and tap Save.', 'savePlay'],
  ['[data-a="opens"]', 'The missed play is listed here. Fill it in once you’ve asked someone. You’ll also be reminded when the teams change sides.'], ['[data-a="undo"]', 'If you tap the wrong thing, Undo takes back the last step.'],
];
const practiceGame = () => { const side = (name, sh, l) => { const roster = l.map((n, i) => ({ id: uid(), no: String(i + 1), name: n })); return { teamId: 'practice-' + sh, name, short: sh, roster, order: roster.map((p) => p.id), def: Object.fromEntries(roster.map((p, i) => [String(i + 1), p.id])) }; }; return { v: 1, id: 'practice', practice: true, meta: { date: today() }, rules: { ...PRESETS[0].rules }, teams: [side('Blue', 'BLU', ['Alex', 'Kim', 'Sam', 'Robin', 'Toni', 'Mika', 'Luca', 'Noa', 'Jona']), side('Red', 'RED', ['Charlie', 'Nico', 'Sascha', 'Lou', 'Andrea', 'Jo', 'Marlin', 'Finn', 'Ari'])], events: [], er: {} }; };
function placeTour() {
  const box = $('#tour'); if (!V.tour) { box.innerHTML = ''; return; } const [sel, text, act] = TOUR[V.tour.i]; const el = [...document.querySelectorAll(sel)].at(-1); if (!el) { box.innerHTML = ''; return; }
  el.scrollIntoView({ block: 'nearest' }); const r = el.getBoundingClientRect(), pad = 6, W = innerWidth, H = innerHeight; box.innerHTML = `<div class="hole" style="left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + 2 * pad}px;height:${r.height + 2 * pad}px"></div><div class="tip" role="status"><p>${T(text)}</p><div class="row"><button class="lnk" data-a="tourEnd">${T('Stop')}</button>${V.tour.i ? `<button class="lnk" data-a="practice">${T('Start over')}</button>` : ''}<span class="sp mut small">${V.tour.i + 1} / ${TOUR.length}</span>${act ? '' : `<button class="pri" data-a="tourNext">${T('Next')}</button>`}</div></div>`;
  const tip = box.querySelector('.tip'), w = tip.offsetWidth, h = tip.offsetHeight; const clamp = (v, a, b) => Math.max(a, Math.min(b, v)); let x = clamp(r.left + r.width / 2 - w / 2, 10, W - w - 10), y;
  if (r.bottom + h + 24 < H) y = r.bottom + 16; else if (r.top - h - 24 > 0) y = r.top - h - 16; else { y = clamp(r.top, 10, H - h - 10); x = r.right + w + 24 < W ? r.right + 16 : clamp(r.left - w - 16, 10, W - w - 10); } tip.style.left = x + 'px'; tip.style.top = y + 'px';
}

/* ---------- lineup helpers ---------- */
function lineupWarn(L, team) {
  const w = []; const p = L.def['1']; const now = new Set([...S.order[team], ...Object.values(S.def[team])]);
  if (G.events.length && S.def[team].DH && !L.def.DH) w.push(T('The DH is over for this team. From now on the pitcher bats.'));
  if (G.events.length && !S.dh[team] && L.def.DH) w.push(T('A DH has to be in the lineup from the start of the game.'));
  if (G.rules.age === 'Adult') { // whoever went out stays out
    const played = new Set([...S.rows[team].flat(), ...S.pitcherRows[team]].map((x) => x.pid)); for (const x of new Set([...L.order, ...Object.values(L.def)])) if (played.has(x) && !now.has(x)) w.push(T('{name} was already taken out and may not come back.', { name: nm(x) }));
    return w;
  }
  if (!p || S.coach) return w; const day = ctx().today; const cur = S.def[team]['1'];
  if (p !== cur && S.pit[p]) w.push(T('{name} already pitched in this game and may not return (SBO F 2.10.2).', { name: nm(p) })); else if (p !== cur && day[p]) w.push(T('{name} already pitched today.', { name: nm(p) }));
  if (((S.fld[p] || {}).outs || {})['2'] > 12) w.push(T('{name} caught more than 4 innings and may not pitch today.', { name: nm(p) }));
  for (const g of games) if (g.id !== G.id && g.meta.date < G.meta.date && p !== cur) { const n = (reduce(g).pit[p] || {}).NP || 0; const r = restDays(G.rules.age, n); const gap = Math.round((new Date(G.meta.date) - new Date(g.meta.date)) / 864e5); if (r && gap <= r) w.push(T('{name}: {n} pitches on {date}, needs {r} days of rest.', { name: nm(p), n, date: dmy(g.meta.date), r })); }
  const c = L.def['2']; const cn = c ? ((S.pit[c] || {}).NP || 0) + (day[c] || 0) : 0; if (cn > PITCH[G.rules.age].noCatchAfter) w.push(T('{name} threw {n} pitches and may not catch today.', { name: nm(c), n: cn }));
  return w;
}
function openLineup(t, editId) {
  const s = editId ? reduce(G, G.events.findIndex((e) => e.id === editId) + 1) : S;
  V.dlg = { type: 'lineup', team: t, editId, L: { name: G.teams[t].name, roster: G.teams[t].roster, order: [...s.order[t]], def: { ...s.def[t] }, sel: null } };
}

/* ---------- actions ---------- */
const file = (name, text, type) => { const f = new File([text], name, { type }); const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true; };
  // some browsers offer sharing but refuse the file type: download it then. Resolves to false if the person cancelled.
  return navigator.canShare?.({ files: [f] }) ? navigator.share({ files: [f] }).then(() => true, (e) => (e.name === 'AbortError' ? false : save())) : Promise.resolve(save()); };
const gname = () => `${G.meta.date}_${G.teams[0].short}-${G.teams[1].short}`.replace(/[^\w-]/g, '');
const ask = (title, text, ok, fn) => { V.dlg = { type: 'confirm', title: T(title), text, ok: T(ok), fn }; };
function enter(g) { G = g; V.screen = 'game'; V.tab = 'play'; V.cursor = null; V.playOn = false; V.hit = false; V.dlg = null; V.src = null; undo = []; redo = []; dayCache = null; refresh(); wake(); if (!g.practice) navigator.storage?.persist?.(); }
function quick(k) {
  const d = suggest(S, k); const ev = tidy({ t: 'play', k, f: [], ...d }); commit(() => put(ev));
  const id = (V.cursor === null ? G.events.at(-1) : G.events[V.cursor - 1]).id; render();
  const safe = k === 'K' && G.rules.dropped3; if (!V.tour) toast(`${T(WORD[k])}: ${nm(S.log.at(-1).before.pid)}`, safe ? [T('Batter was safe'), () => { const D = openPlay('K', id); D.bat = 1; D.batHow = 'WP'; }] : null);
}
const rulesChanged = () => { if (V.screen === 'setup') V.setup.ok = false; else { saveGame(G); refresh(); } };
const tourStep = (n) => { V.tour.i += n; if (V.tour.i >= TOUR.length) { V.tour = null; V.dlg = { type: 'tourEnd' }; } };
// 6-4-3 on a groundout: the forced runner is out where the middle fielder stands. Taken back if a fielder is removed.
const autoDP = (D) => {
  if (D.k !== 'GO' || D.mode !== 'play' || D.target !== 'bat' || D.s.outs > 1) return; const from = { 4: 1, 6: 1, 5: 2, 2: 3 }[D.f[1]]; const forced = from && [1, 2, 3].slice(0, from).every((b) => D.s.bases[b]);
  if (D.f.length === 3 && D.bat === 0 && forced && !Object.values(D.moves).some((m) => m.to === 0)) { D.dp = from; Object.assign(D.moves[from], { to: 0, how: 'X', f: [] }); } else if (D.f.length < 3 && D.dp) { Object.assign(D.moves[D.dp], { to: D.dp + 1, how: 'X', f: [] }); D.dp = null; }
};
// A pitcher without a name still needs an entry, otherwise the pitching statistics are lost. Not in the batting order.
const unknownPitcher = (L) => { const n = L.roster.filter((p) => /^Pitcher \d+$/.test(p.name)).length + 1; const p = { id: uid(), no: '', name: `Pitcher ${n}`, anon: true }; L.roster.push(p); return p.id; };
const missedBatters = (k) => Array.from({ length: k }, () => ({ t: 'play', k: '?', f: [], bat: null, moves: [], open: { text: 'Missed this batter' } }));
const A = {
  home() { V.screen = 'home'; V.dlg = null; V.tour = null; G = null; }, teams() { V.fromSetup = false; V.tpick = false; V.screen = 'teams'; V.team = teams.find((t) => /wanderers/i.test(t.name))?.id || teams[0]?.id; }, season() { V.screen = 'season'; }, team(id) { V.team = id; V.tpick = false; }, tpick() { V.tpick = true; }, toTeams() { V.team = V.setup.us; V.tpick = false; V.fromSetup = true; V.screen = 'teams'; }, backSetup() { V.fromSetup = false; V.screen = 'setup'; V.setup.lu = [null, null]; fillLineups(); },
  lang(k) { setLang(k); store('lang', k); document.documentElement.lang = k; }, skipIntro() { store('seen', true); A.home(); }, help() { V.dlg = { type: 'help' }; },
  // started during a game: remember which one, so the person lands there again
  practice() { store('seen', true); if (!G) V.ret = null; else if (!G.practice) V.ret = G.id; enter(practiceGame()); V.tour = { i: 0 }; }, tourNext() { tourStep(1); }, tourEnd() { V.tour = null; const g = games.find((x) => x.id === V.ret); if (g) enter(g); else A.home(); },
  ground() { V.ground.from = 'home'; V.ground.key = 'all'; V.screen = 'ground'; }, groundG() { V.ground = { cat: fieldFor(G.rules.age), key: 'all', from: 'game' }; V.dlg = null; V.screen = 'ground'; }, groundBack() { V.screen = V.ground.from; }, gcat(c) { V.ground.cat = c; if (!groundSteps(c).some((s) => s.k === V.ground.key)) V.ground.key = 'all'; }, gstep(i) { V.ground.key = groundSteps(V.ground.cat)[+i].k; },
  newGame() { V.dlg = null; V.tour = null; G = null; newSetup(); V.screen = 'setup'; }, open(id) { enter(games.find((g) => g.id === id)); }, tab(k) { V.tab = k; V.dlg = null; V.hit = false; }, side(n) { V.side = +n; }, split(k) { V.split = k; }, spray(p = '') { V.spray = p; }, close() { V.dlg = null; }, det() { V.dlg.det = !V.dlg.det; return false; },
  addTeam() { const t = { id: uid(), name: T('New team'), short: T('NEW'), roster: [] }; teams.push(t); V.team = t.id; saveTeams(); },
  addPlayer() { teams.find((t) => t.id === V.team).roster.push({ id: uid(), no: '', name: '' }); saveTeams(); render(); [...document.querySelectorAll('[data-c$=":no"]')].at(-1)?.focus(); return false; },
  fit() { V.fit = !V.fit; }, pmore(id) { V.pmore = V.pmore === id ? null : id; },
  delPlayer(id) { const t = teams.find((x) => x.id === V.team); const p = t.roster.find((x) => x.id === id); ask('Remove this player?', T('{name} is removed from the team. Games already scored stay as they are.', { name: p.name || T('This entry') }), 'Remove', () => { t.roster = t.roster.filter((x) => x.id !== id); saveTeams(); }); },
  paste() { V.dlg = { type: 'text', title: T('Paste a list'), help: T('One line per player: number, then name. For example: 7 Max M. You can also copy the roster table from the team’s page on baseballsoftball.at and paste it here.'), rows: 9, fn: (v) => { const t = teams.find((x) => x.id === V.team); for (const p of parseRoster(v)) if (!t.roster.some((x) => x.no === p.no && x.name === p.name)) t.roster.push({ id: uid(), ...p }); saveTeams(); } }; },
  step(i) { V.setup.step = +i; scrollTo(0, 0); }, pickUs() { V.setup.pick = !V.setup.pick; }, us(id) { const u = V.setup; u.us = id; u.pick = false; if (u.them === id) u.them = null; store('us', id); fillLineups(); }, them(id) { V.setup.them = id; fillLineups(); }, first(k) { V.setup.first = k; }, stab(i) { V.setup.tab = +i; },
  preset(id) { const p = PRESETS.find((x) => x.id === id); V.setup.preset = id; V.setup.rules = { ...p.rules }; const m = V.setup.meta; if (/^(Schülerliga Ost U1[02]|Bundesliga|)$/.test(m.league)) m.league = p.league || (['U10', 'U12'].includes(p.rules.age) && id !== 'free' ? `Schülerliga Ost ${p.rules.age}` : ''); V.setup.ok = false; }, confirmRules() { if (!R().dh) V.setup.lu.forEach((L) => L && endDH(L)); V.setup.ok = true; V.setup.step = 2; scrollTo(0, 0); },
  rset(k, v) { R()[k] = +v; rulesChanged(); }, rtog(k) { R()[k] = !R()[k]; rulesChanged(); }, rstep(k, d) { R()[k] = Math.max(0, R()[k] + +d); rulesChanged(); }, coachFrom(i) { const r = R(); r.coachFrom = r.coachFrom === +i ? (+i >= r.innings ? 0 : +i + 1) : +i; rulesChanged(); }, rage(a) { R().age = a; R().pitchLimit = PITCH[a].limit; rulesChanged(); }, src(id) { V.src = V.src === id ? null : id; },
  playBall() {
    const u = V.setup; if (u.lu.some((l) => !l?.order.length)) { toast(T('Both teams need a batting order.')); return; } store('scorer', u.meta.scorer); store('us', u.us);
    const g = { v: 1, id: uid(), meta: u.meta, rules: u.rules, teams: (u.first === 'home' ? [u.lu[1], u.lu[0]] : u.lu).map(({ sel, seq, ...l }) => l), events: [], er: {} }; for (const L of g.teams) L.def['1'] ||= unknownPitcher(L); games.push(g); saveGame(g); enter(g);
  },
  seq(i) { const L = Lof(i); L.seq = []; L.sel = null; },
  // tapped names come first, in that order; whoever was not tapped goes to the bench
  seqEnd(i) { const L = Lof(i); if (L.seq.length) { setOrder(L, L.seq); settle(L, false, {}, R().fielders); } L.seq = null; const f = range(R().fielders).find((q) => !L.def[q]); L.sel = f ? 'p' + f : null; },
  noDH(i) { endDH(Lof(i)); if (V.dlg) { V.dlg.dirty = true; warnLineup(); } },
  lt: lineupTap, pt(i, q) { lineupTap(i, 'p' + q); },
  lout(i) { const L = Lof(i); const pid = L.sel; L.order = L.order.filter((x) => x !== pid); for (const p in L.def) if (L.def[p] === pid) delete L.def[p]; L.sel = null; }, lin(i) { const L = Lof(i); L.order.push(L.sel); L.sel = null; },
  ladd(i) { V.dlg = { type: 'player', i, back: V.dlg }; }, ledit(i) { const L = Lof(i); const p = L.roster.find((x) => x.id === L.sel); V.dlg = { type: 'player', i, back: V.dlg, id: p.id, no: p.no, name: p.anon ? '' : p.name }; }, playerBack() { V.dlg = V.dlg.back; },
  savePlayer() {
    const D = V.dlg; if (!$('#pno').value.trim() && !$('#pname').value.trim()) { toast(T('Enter a number or a name.')); return false; } const no = $('#pno').value.trim(), name = $('#pname').value.trim() || `${T('No.')} ${no}`; V.dlg = D.back; const L = Lof(D.i); let p = L.roster.find((x) => x.id === D.id);
    if (p) { p.no = no; p.name = name; delete p.anon; } else { p = { id: uid(), no, name }; L.roster.push(p); if (!D.back) L.order.push(p.id); }
    const t = teams.find((x) => x.id === (L.teamId || G.teams[D.back.team].teamId)); if (t) { const q = t.roster.find((x) => x.id === p.id); if (q) Object.assign(q, p); else t.roster.push({ ...p }); saveTeams(); } if (G) saveGame(G); L.sel = null;
  },
  pitch(r) {
    commit(() => { put({ t: 'pitch', r }); refresh(); }); const k = S.strikes >= 3 && r !== 'F' ? 'K' : S.balls >= 4 && !S.coach ? 'BB' : null; if (!k) return;
    const snap = undo.pop(); quick(k); undo.pop(); undo.push(snap); return false;
  },
  inplay() { V.hit = true; }, nohit() { V.hit = false; }, missed() { V.dlg = { type: 'missed' }; }, forgot() { V.dlg = null; V.tab = 'log'; }, expert() { V.expert = !V.expert; V.hit = false; store('expert', V.expert); },
  runx(k) { const D = openPlay('run'); const on = [1, 2, 3].filter((b) => D.moves[b]); if (['CS', 'PK'].includes(k)) { D.outOnly = true; if (on.length === 1) { A.mv(on[0], 0); D.moves[on[0]].how = k; } return; } D.how = k; D.asked = true; if (on.length === 1 || k === 'BK') for (const b of on) { D.moves[b].to = b + 1; D.moves[b].how = k; } },
  bb(k) { V.dlg.bb = V.dlg.bb === k ? null : k; }, bq(n) { V.dlg.q = V.dlg.q === +n ? null : +n; },
  spot() { // stored in base lengths from home plate, so it does not depend on the drawing
    const D = V.dlg, v = tapEv.target.closest('svg'), p = new DOMPoint(tapEv.clientX, tapEv.clientY).matrixTransform(v.getScreenCTM().inverse()); const lim = (a) => Math.max(-3, Math.min(3, a)); D.spot = [lim((p.x - HOME[0]) / SIDE), lim((HOME[1] - p.y) / SIDE)].map((a) => Math.round(a * 100) / 100);
    if (D.target === 'bat' && !D.f.length && HITS[D.k]) { const near = Object.keys(XY).filter((q) => q <= D.s.rules.fielders).sort((a, b) => Math.hypot(XY[a][0] - p.x, XY[a][1] - p.y) - Math.hypot(XY[b][0] - p.x, XY[b][1] - p.y))[0]; D.f.push(+near); }
  },
  res(k) { V.dlg = null; if (['BB', 'HP', 'K', 'IBB', 'CI'].includes(k)) { quick(k); return false; } openPlay(k); }, runners() { openPlay('run'); },
  runner(b) { const D = openPlay('run'); b = +b; const go = (x) => { if (!D.moves[x]) return; if (x < 3) go(x + 1); D.moves[x].to = x + 1; D.moves[x].how = D.how; }; go(b); if ('Ee'.includes(D.how)) D.target = b; },
  mv(b, to) { const D = V.dlg; b = +b; to = +to; const m = D.moves[b]; const was = m.to; m.to = to; if (to === 0) { if (was !== 0) { m.f = []; m.how = D.mode === 'run' ? (D.s.rules.steal ? 'CS' : 'PK') : 'X'; } D.target = b; } else { if (was === 0 || was === b || D.mode === 'run') m.how = D.mode === 'run' ? D.how : 'X'; D.target = to !== b && 'Ee'.includes(m.how) ? b : D.target === b ? 'bat' : D.target; } },
  rhow(h) { const D = V.dlg; D.how = h; D.asked = true; D.outOnly = false; for (const m of Object.values(D.moves)) if (m.to && m.to !== m.from) { m.how = h; if ('Ee'.includes(h)) D.target = m.from; } }, why(b) { V.dlg.why = V.dlg.why === +b ? null : +b; }, how(b, v) { const D = V.dlg; D.moves[b].how = v; if ('Ee'.includes(v) || D.moves[b].to === 0) D.target = +b; D.why = null; },
  batHow(v) { V.dlg.batHow = v; }, xHow(v) { V.dlg.xHow = v; V.dlg.target = v === 'e' ? 'x' : 'bat'; }, fence() { V.dlg.fence = !V.dlg.fence; }, kinds() { V.dlg.pick = !V.dlg.pick; },
  kind(v) { const D = V.dlg; const n = openPlay(v, D.editId); const q = suggest(D.s, v); n.k = v; n.bat = q.bat; n.f = D.f; n.rbi = undefined; n.bb = D.bb; n.q = D.q; n.spot = D.spot; for (const b in n.moves) { const m = q.moves.find((x) => x.from === +b); n.moves[b] = m ? { ...m, f: m.f || [], how: m.how || 'X' } : { from: +b, to: +b, f: [], how: 'X' }; } n.open = D.k === '?' ? null : D.open; },
  bat(to) { const D = V.dlg; D.bat = to === 'null' ? null : +to; }, target(b) { V.dlg.target = ['bat', 'x'].includes(b) ? b : +b; },
  chain(p) { const D = V.dlg; if (X() && !D.spot && D.mode === 'play' && D.target === 'bat' && BIP.has(D.k)) D.spot = [(XY[p][0] - HOME[0]) / SIDE, (HOME[1] - XY[p][1]) / SIDE].map((a) => Math.round(a * 100) / 100); const c = D.target === 'bat' ? (D.mode === 'run' ? null : D.f) : D.target === 'x' ? D.xf : D.moves[D.target]?.f; if (!c) { toast(T('First tap where the runner is now.')); return; } if (D.target === 'x' || (D.target === 'bat' && (HITS[D.k] || D.k === 'E'))) c.length = 0; if (c.at(-1) !== +p) { c.push(+p); autoDP(D); } }, chainDel() { const D = V.dlg; (D.target === 'bat' ? D.f : D.target === 'x' ? D.xf : D.moves[D.target].f).pop(); autoDP(D); },
  dopen() { const D = V.dlg; D.open = D.open ? null : { text: "Umpire's call unclear" }; }, savePlay() { savePlay(); return false; },
  edit(id) { V.dlg = null; openPlay(null, id); }, cell(id) { V.dlg = { type: 'evmenu', id: G.events.some((e) => e.id === id) ? id : id.replace(/-t\d$/, '') }; }, evmenu(id) { V.dlg = { type: 'evmenu', id }; },
  insert(id) { let i = G.events.findIndex((e) => e.id === id); while (i > 0 && G.events[i - 1].t === 'pitch') i--; V.cursor = i; V.dlg = null; V.tab = 'play'; V.hit = false; refresh(); }, insEnd() { V.cursor = null; V.hit = false; refresh(); const p = S.problems.length; if (p) toast(T('{n} entries do not fit together. See All plays in the menu.', { n: p })); },
  del(id) { commit(() => { const i = G.events.findIndex((e) => e.id === id); let a = i; if (G.events[i].t === 'play') while (a > 0 && G.events[a - 1].t === 'pitch') a--; G.events.splice(a, i - a + 1); if (V.cursor !== null && V.cursor > a) V.cursor -= i - a + 1; }); V.dlg = null; toast(T('Deleted.'), [T('Undo'), () => restore(undo, redo)]); },
  er(id, v) { commit(() => { G.er[id] = v === '1'; }); }, rbi(id, n) { commit(() => { G.events.find((e) => e.id === id).rbi = +n; }); },
  flag(id) { V.dlg = { type: 'flag', id }; }, setflag(t) { const text = t || $('#ft').value.trim(); if (!text) return; const id = V.dlg.id; V.dlg = null; commit(() => { const e = G.events.find((x) => x.id === id); if (e) e.open = { text }; else put({ t: 'note', text: '', open: { text } }); }); toast(T('Saved. You find it at the top under “open”.')); },
  done(id) { blockTaps = Date.now() + 350; commit(() => { G.events.find((e) => e.id === id).open.done = true; }); if (V.dlg?.type === 'evmenu' || (V.dlg && !full().opens.length)) V.dlg = null; }, opens() { V.dlg = { type: 'opens' }; }, note() { V.dlg = { type: 'text', title: T('Comment'), help: T('Printed at the bottom of the scoresheet.'), fn: (v) => { if (v.trim()) { commit(() => put({ t: 'note', text: v.trim() })); } } }; },
  saveText() { const f = V.dlg.fn, v = $('#tx').value; V.dlg = null; f(v); }, yes() { const f = V.dlg.fn; V.dlg = null; f(); },
  undo() { if (V.hit) { V.hit = false; return; } if (!restore(undo, redo) && G.events.length) { redo.push(JSON.stringify([G.events, G.er, V.cursor])); G.events.pop(); V.cursor = null; refresh(); saveGame(G); } }, redo() { restore(redo, undo); V.dlg = null; }, more() { V.dlg = { type: 'more' }; },
  adj() { V.dlg = { type: 'adj', outs: S.outs, bases: [null, 1, 2, 3].map((b) => (b ? S.bases[b]?.pid || '' : null)), runs: [0, 0], b: null, next: S.idx[batTeam(S)] % S.order[batTeam(S)].length }; }, anext(i) { const D = V.dlg; if (i === undefined) D.pick = !D.pick; else { D.next = +i; D.pick = false; } }, aouts(n) { V.dlg.outs = +n; }, abase(b) { V.dlg.b = +b; }, arun(p = '') { const D = V.dlg; if (p) for (const b of [1, 2, 3]) if (D.bases[b] === p) D.bases[b] = ''; D.bases[D.b] = p; }, aruns(i, d) { const D = V.dlg; if (S.score[i] + D.runs[i] + +d >= 0) D.runs[i] += +d; },
  // missed batters go in before the correction, so filling them in later does not change the outs and runs entered here
  saveAdj() { const D = V.dlg, t = batTeam(S), n = S.order[t].length, k = (D.next - (S.idx[t] % n) + n) % n; V.dlg = null; const ev = { t: 'adj', outs: D.outs, bases: D.bases, runs: D.runs, rh: S.runsHalf + D.runs[t] }; if (!k) ev.open = { text: 'What happened here?' }; add(...missedBatters(k), ev); return false; },
  batter() { V.dlg = { type: 'batter' }; }, bsel(i) { if (+i === S.idx[batTeam(S)] % S.order[batTeam(S)].length) V.dlg = null; else V.dlg.to = +i; }, bset() { const slot = V.dlg.to; V.dlg = null; add({ t: 'bat', slot }); return false; },
  bmiss() { const t = batTeam(S), n = S.order[t].length, k = (V.dlg.to - (S.idx[t] % n) + n) % n; V.dlg = null; const i = at(), prev = G.events[i - 1]; if (prev?.t !== 'adj') { add(...missedBatters(k)); return false; }
    commit(() => { G.events.splice(i - 1, 0, ...missedBatters(k).map((e) => ({ id: uid(), at: Date.now(), ...e }))); if (V.cursor !== null) V.cursor += k; }); },
  pitcher() { V.dlg = { type: 'pitcher' }; }, newPitcher() { const t = fldTeam(S); V.dlg = null; add({ t: 'lineup', team: t, order: [...S.order[t]], def: { ...S.def[t], 1: unknownPitcher(G.teams[t]) } }); toast(T('New pitcher from now on.')); return false; }, pos() { openLineup(fldTeam(S)); }, pc(n) { commit(() => put({ t: 'pc', pid: S.pitcher, n: +n })); }, coach(on) { V.dlg = null; if ((on === '1') === !!S.coach) return; add({ t: 'coach', on: on === '1' }); return false; },
  lineup(t) { openLineup(+t); }, lteam(t) { const go = () => openLineup(+t); const D = V.dlg; if (D.dirty) ask('Leave without saving?', T('The changes to {team} are not saved yet.', { team: D.L.name }), 'Leave', go); else go(); }, editLineup(id) { openLineup(G.events.find((e) => e.id === id).team, id); }, saveLineup() { const { L, team, editId, dirty } = V.dlg; V.dlg = null; if (!dirty) return; const e = { t: 'lineup', team, order: L.order, def: L.def }; if (editId) commit(() => { const i = G.events.findIndex((x) => x.id === editId); G.events[i] = { ...G.events[i], ...e }; }); else if (!G.events.length) commit(() => { G.teams[team].order = L.order; G.teams[team].def = L.def; }); else add(e); },
  next() { add({ t: 'next', reason: S.halfOver }); return false; }, nextLineup(t) { commit(() => put({ t: 'next', reason: S.halfOver })); openLineup(+t); }, forceNext() { V.dlg = null; ask('End this half inning?', T('Only {n} outs are entered.', { n: S.outs }), 'End it', () => commit(() => put({ t: 'next', reason: 'ended early' }))); }, playOn() { V.playOn = true; },
  end() { V.dlg = { type: 'end' }; }, doEnd(r) { V.dlg = null; commit(() => put({ t: 'end', reason: r })); const f = G.events.find((e) => e.t !== 'lineup' && e.t !== 'note'); G.meta.start ||= f ? new Date(f.at).toTimeString().slice(0, 5) : ''; G.meta.end ||= clock(); const m = (x) => x.split(':')[0] * 60 + +x.split(':')[1]; if (G.meta.start) { const d = m(G.meta.end) - m(G.meta.start); if (d > 0) G.meta.dur = `${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}`; } saveGame(G); }, reopen() { V.dlg = null; commit(() => { G.events = G.events.filter((e) => e.t !== 'end'); }); },
  meta() { V.dlg = { type: 'meta' }; }, export() { V.dlg = null; file(`${gname()}.json`, JSON.stringify(G), 'application/json').then((ok) => { if (ok) toast(T('Game file created.')); }); },
  print() { const s = full(); V.dlg = null; render(); $('#print').innerHTML = [0, 1].map((t) => `<div class="pg">${sheetSvg(G, s, t)}</div>`).join(''); const old = document.title; document.title = `Scoresheet_${gname()}`; addEventListener('afterprint', () => { document.title = old; }, { once: true }); window.print(); return false; },
  league() { const s = full(); const rows = [0, 1].flatMap((t) => s.pitcherRows[t].filter((p) => !p.pid.startsWith('COACH')).map((p) => { const q = pl(p.pid); const [a, ...b] = q.name.split(' '); return [b.join(' ') || a, b.length ? a : '', dmy(q.born), G.rules.age, s.pit[p.pid].NP || 0, dmy(G.meta.date), G.meta.league].join('\t'); })); V.dlg = { type: 'text', title: T('Pitch counts for the league'), help: T('Copied. The columns match the federation’s table, so you can paste it straight in.'), rows: 6, value: rows.join('\n') }; navigator.clipboard?.writeText(rows.join('\n')).then(() => toast(T('Copied.')), () => {}); },
  delGame() { const g = G; if (g.practice) { A.home(); return; } ask('Delete this game?', T('The game is removed from this device. This cannot be undone.'), 'Delete for good', () => { games = games.filter((x) => x !== g); localStorage.removeItem(KEY + 'g.' + g.id); store('index', games.map((x) => x.id)); G = null; V.screen = 'home'; }); },
  backup() { const at = Date.now(); file(`Scorer-backup_${today()}.json`, JSON.stringify(makeBackup(teams, games, at)), 'application/json').then((ok) => { if (!ok) return; store('backup', at); render(); toast(T('Backup file created. Keep it somewhere other than this device.')); }); return false; },
  import() { const i = document.createElement('input'); i.type = 'file'; i.accept = '.json,application/json'; i.onchange = async () => { try { const g = JSON.parse(await i.files[0].text());
    if (g?.scorerBackup) { g.games?.forEach((x) => reduce(x)); const r = mergeBackup(teams, games, g); saveTeams(); games.forEach((x) => saveGame(x, false)); if (r.complete) store('backup', Math.max(backupAt(), g.at || 0)); render(); toast(T('Backup opened. New games: {a}, updated games: {u}.', { a: r.added, u: r.updated })); return; }
    if (!validGame(g)) throw 0; reduce(g); const put2 = () => { games = games.filter((x) => x.id !== g.id); games.push(g); for (const t of g.teams) addTeam(teams, games, { ...t, id: t.teamId }); saveTeams(); games.forEach((x) => saveGame(x, false)); }; if (games.some((x) => x.id === g.id)) ask('Replace this game?', T('This game is already on this device. The file replaces it.'), 'Replace', put2); else put2(); render(); } catch { toast(T('This is not a game file.')); } }; i.click(); return false; },
  csv() { const c = collect(G ? [G] : games, V.team, V.split); const k = ['G', 'PA', 'AB', 'R', 'H', '2B', '3B', 'HR', 'RBI', 'BB', 'HP', 'K', 'SH', 'SF', 'SB', 'CS', 'NP', 'AVG', 'OBP', 'SLG', 'OPS', 'wOBA', 'ISO', 'BABIP']; file('stats.csv', '\ufeff' + [['Nr', 'Name', ...k].join(';'), ...Object.keys(c.bat).map((p) => [c.names[p].no, `"${String(c.names[p].name).replace(/"/g, '""')}"`, ...k.map((x) => { const v = c.bat[p][x] ?? 0; return Number.isInteger(v) ? v : v.toFixed(3).replace('.', ','); })].join(';'))].join('\n'), 'text/csv'); return false; },
};
// changes in text fields
const C = {
  tname(v) { teams.find((t) => t.id === V.team).name = v; saveTeams(); }, tshort(v) { teams.find((t) => t.id === V.team).short = v; saveTeams(); return false; }, p(v, id, k) { teams.find((t) => t.id === V.team).roster.find((p) => p.id === id)[k] = v; saveTeams(); return false; },
  meta(v, k) { V.setup.meta[k] = v; return false; }, gmeta(v, k) { G.meta[k] = v; dayCache = null; saveGame(G); return false; }, dtext(v) { V.dlg.open.text = v; return false; },
};

/* ---------- plumbing ---------- */
let tt; function toast(text, act) { const t = $('#toast'); t.className = 'toast'; t.innerHTML = `<span>${esc(text)}</span>${act ? `<button>${act[0]}</button>` : ''}`; if (act) t.querySelector('button').onclick = () => { t.className = ''; t.innerHTML = ''; act[1](); render(); }; clearTimeout(tt); tt = setTimeout(() => { t.className = ''; t.innerHTML = ''; }, act ? 7000 : 3500); }
let lock; async function wake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not supported */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && G) { wake(); render(); } });
let blockTaps = 0; // the list moves up after an entry is settled: ignore a second tap that would hit the next one
let shown = '';
function render() {
  const app = $('#app'); const key = V.screen + V.tab + (V.setup?.step ?? ''); const keep = app.querySelector('.scroll,.right,.gside')?.scrollTop; const dk = $('#ov .dlg')?.scrollTop, dt = $('#ov .dlg')?.dataset.t; const wy = scrollY;
  if (S && V.playOn && G && !S.halfOver) S.over = null; if (S && S.halfOver) V.playOn = false; const inGame = V.screen === 'game';
  document.body.classList.toggle('ph', phone()); app.className = inGame ? 'live' : V.screen === 'ground' ? 'gnd' : V.screen === 'welcome' ? 'wel' : ''; app.innerHTML = { welcome, home, teams: teamsScreen, setup: setupScreen, season: seasonScreen, ground: groundScreen, game: live }[V.screen]();
  const sc = app.querySelector('.scroll,.right,.gside'); if (shown === key) { if (sc && keep) sc.scrollTop = keep; scrollTo(0, wy); } else { scrollTo(0, 0); if (sc && V.screen === 'game' && V.tab === 'log') sc.scrollTop = sc.scrollHeight; } shown = key;
  $('#ov').innerHTML = V.dlg ? `<div class="ov">${DLG[V.dlg.type](V.dlg)}</div>` : ''; const d = $('#ov .dlg'); if (d) { d.dataset.t = V.dlg.type; if (dk && dt === V.dlg.type) d.scrollTop = dk; } placeTour();
}
document.addEventListener('click', (e) => {
  tapEv = e; const el = e.target.closest('[data-a]'); if (!el || el.disabled || Date.now() < blockTaps) return; const t0 = $('#toast'); if (t0.className) { t0.className = ''; t0.innerHTML = ''; } const [f, ...a] = el.dataset.a.split(':'); if (!A[f]) return;
  if (V.tour && !/^tour|^practice$/.test(f)) { const want = TOUR[V.tour.i]?.[2]; if (el.dataset.a !== want) { e.preventDefault(); const t = $('#tour .tip'); if (t) { t.classList.remove('nudge'); void t.offsetWidth; t.classList.add('nudge'); } return; } tourStep(1); A[f](...a); render(); return; }
  if (A[f](...a) !== false) render();
});
document.addEventListener('change', (e) => { const el = e.target.closest('[data-c]'); if (!el) return; const [f, ...a] = el.dataset.c.split(':'); if (C[f](el.value, ...a, el) !== false) render(); });
// Enter jumps from number to name, then to the next player
document.addEventListener('keydown', (e) => {
  const m = e.key === 'Enter' && e.target.dataset?.c?.match(/^p:(.+):(no|name)$/); if (!m) return; e.preventDefault(); const l = [...document.querySelectorAll('[data-c$=":no"],[data-c$=":name"]')]; const nx = l[l.indexOf(e.target) + 1]; e.target.blur(); if (nx) nx.focus(); else A.addPlayer();
});
addEventListener('resize', placeTour); narrow.addEventListener('change', () => render());
setInterval(() => { if (G && V.screen === 'game' && V.tab === 'play' && !V.dlg && !V.tour && G.rules.timeLimit) render(); }, 30000);
if ('serviceWorker' in navigator && location.protocol !== 'file:') { const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !G && ['home', 'welcome'].includes(V.screen)) location.reload(); }); }
render();
// demo.html#practice and ./#practice open the practice inning directly
if (location.hash === '#practice') { history.replaceState(null, '', location.pathname); A.practice(); render(); }
