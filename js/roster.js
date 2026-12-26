// Turns pasted text into players: "7 Max M." per line, or the roster table copied from baseballsoftball.at
// (number, "SURNAME First", position, bats/throws, year of birth; only number and name are used).
const title = (w) => w.toLowerCase().replace(/(^|[-'’])\p{L}/gu, (c) => c.toUpperCase());
const nameOrder = (n) => { // "VAN MUSTER Max" -> "Max Van Muster"
  const w = n.split(/\s+/); let i = 0; while (i < w.length && /\p{Lu}{2}/u.test(w[i]) && w[i] === w[i].toUpperCase()) i++;
  return i && i < w.length ? [...w.slice(i), ...w.slice(0, i).map(title)].join(' ') : n;
};
export function parseRoster(text) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()); const rows = lines.map((l) => l.split('\t').map((c) => c.trim())).filter((c) => c.length > 2 && c[0] !== '#');
  const list = rows.length ? rows.map((c) => ({ no: c[0].replace(/\D/g, ''), name: nameOrder(c[1]) })) : lines.map((l) => { const m = l.match(/^#?(\d*)[\s,;.]*(.*)$/); return { no: m[1], name: m[2].trim() }; });
  return list.filter((p) => p.no || p.name);
}
