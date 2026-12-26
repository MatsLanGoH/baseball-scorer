// Changing a lineup, with or without a Designated Hitter (DH).
// L.order: batting order. L.def: position -> player. With a DH the pitcher is only in L.def, not in the batting order.
// A pitcher who also bats as the DH stands under both '1' and 'DH'.
const inO = (L, pid) => L.order.includes(pid);
const both = (L) => !!L.def.DH && L.def['1'] === L.def.DH;
const at = (L, pid) => (L.def.DH === pid ? 'DH' : Object.keys(L.def).find((p) => L.def[p] === pid));
const slot = (L, old, pid) => { const i = L.order.indexOf(old); if (i >= 0) L.order[i] = pid; };

// in the game: in the batting order, or the pitcher somebody bats for
export const active = (L, pid) => inO(L, pid) || (!!L.def.DH && L.def['1'] === pid);
export const posText = (L, pid) => (both(L) && L.def.DH === pid ? '1/DH' : at(L, pid) || '');

export function place(L, pid, q) {
  const cur = L.def[q];
  if (q === 'DH' && L.def['1'] === pid) { if (cur && !inO(L, pid)) slot(L, cur, pid); L.def.DH = pid; return; } // the pitcher bats too
  if (both(L) && L.def.DH === pid) delete L.def.DH; // leaves the mound for the field
  const old = at(L, pid); if (old) delete L.def[old];
  L.def[q] = pid; if (cur && cur !== pid && old) L.def[old] = cur;
}
export function swapPos(L, a, b) {
  if (both(L) && [a, b].includes(L.def.DH) && at(L, a) && at(L, b)) delete L.def.DH;
  const pa = at(L, a), pb = at(L, b); if (pa) delete L.def[pa]; if (pb) delete L.def[pb]; if (pa) L.def[pa] = b; if (pb) L.def[pb] = a;
}
export function sub(L, a, b) {
  swapPos(L, a, b); const x = L.order.indexOf(a), y = L.order.indexOf(b); if (x >= 0) L.order[x] = b; if (y >= 0) L.order[y] = a;
}
// Somebody from the bench takes a position. False: it is not clear yet who goes out.
export function enter(L, pid, q, live) {
  const occ = L.def[q];
  if (occ) { if (q === '1' && both(L)) L.def['1'] = pid; else sub(L, occ, pid); return true; }
  if (q === 'DH' && inO(L, L.def['1'])) { slot(L, L.def['1'], pid); L.def.DH = pid; return true; } // bats for the pitcher
  if (live) return false;
  L.order.push(pid); place(L, pid, q); return true;
}
// No DH any more: the pitcher bats in that spot.
export function endDH(L) {
  const d = L.def.DH, p = L.def['1']; delete L.def.DH; if (d && p && !inO(L, p)) slot(L, d, p);
}
// Puts order and positions right after a change. was: { dh, both } before the change.
// Before the game the pitcher simply leaves the batting order. During the game the rules end the DH (rule 5.11).
export const before = (L) => ({ dh: L.def.DH, both: both(L) });
export function settle(L, live, was, size = 9) {
  const d = L.def.DH, p = L.def['1']; const field = Object.keys(L.def).filter((q) => q !== '1' && q !== 'DH').map((q) => L.def[q]);
  if (live && was.dh) {
    if (!was.both && (field.includes(was.dh) || (p === was.dh && d !== p))) { // the DH plays in the field or pitches
      delete L.def.DH; if (p !== was.dh && d && inO(L, d) && p && !inO(L, p)) slot(L, d, p);
    } else if (d && p !== d && inO(L, p)) { // a fielder pitches: the old pitcher bats for the DH if he stays in the field
      const f = field.find((x) => !inO(L, x)); if (f) slot(L, d, f); delete L.def.DH;
    }
    return;
  }
  if (!d || !p || p === d || !inO(L, p)) return;
  const miss = [...field, d].find((x) => !inO(L, x));
  if (miss) slot(L, p, miss); else if (L.order.length > size) { const last = L.order.pop(); if (last !== p) slot(L, p, last); }
}
export function setOrder(L, seq) {
  L.order = seq; if (L.def.DH && !inO(L, L.def.DH)) delete L.def.DH;
  for (const q in L.def) if (!inO(L, L.def[q]) && !(q === '1' && L.def.DH)) delete L.def[q];
}
