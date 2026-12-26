// One file with all games and teams, and merging such a file into what is already on the device.
const id = (x) => typeof x === 'string' && /^[\w-]{1,60}$/.test(x);
export const validGame = (g) => !!g && id(g.id) && Array.isArray(g.events) && g.events.every((e) => e && id(e.id)) && Array.isArray(g.teams) && g.teams.length === 2 && g.teams.every((t) => t && id(t.teamId) && Array.isArray(t.roster) && t.roster.every((p) => p && id(p.id)));
export const lastChange = (g) => g.mod || g.events.at(-1)?.at || 0;
export const isDemo = (g) => g.id.startsWith('demo-');
export const notBackedUp = (games, at) => games.filter((g) => !isDemo(g) && lastChange(g) > at);
export const makeBackup = (teams, games, at) => ({ scorerBackup: 1, at, teams, games });

// Adds a team. An empty team with the same name is filled instead of having it twice. fill also adds missing players to a known team.
export function addTeam(teams, games, t, fill = false) {
  const roster = t.roster.filter((p) => !p.anon).map((p) => ({ ...p })); const known = teams.find((x) => x.id === t.id);
  if (known) { if (fill) for (const p of roster) if (!known.roster.some((x) => x.id === p.id || (x.no === p.no && x.name === p.name))) known.roster.push(p); return; }
  const named = teams.filter((x) => x.name === t.name); if (fill && named.length && !roster.length) return;
  const same = named.find((x) => !x.roster.length);
  if (same) { for (const g of games) for (const q of g.teams) if (q.teamId === same.id) q.teamId = t.id; same.id = t.id; same.roster = roster; } else teams.push({ id: t.id, name: t.name, short: t.short, roster });
}
// Nothing on the device is deleted. If a game exists in both places, the version changed last is kept.
export function mergeBackup(teams, games, file) {
  if (!file?.scorerBackup || !Array.isArray(file.games) || !Array.isArray(file.teams) || !file.games.every(validGame) || !file.teams.every((t) => t && id(t.id) && Array.isArray(t.roster) && t.roster.every((p) => p && id(p.id)))) throw new Error('not a backup');
  let added = 0, updated = 0;
  for (const g of file.games) { const i = games.findIndex((x) => x.id === g.id); if (i < 0) { games.push(g); added++; } else if (lastChange(g) > lastChange(games[i])) { games[i] = g; updated++; } }
  for (const t of file.teams) addTeam(teams, games, t, true);
  for (const g of file.games) for (const t of g.teams) addTeam(teams, games, { ...t, id: t.teamId });
  return { added, updated, complete: games.every((g) => isDemo(g) || file.games.some((x) => x.id === g.id && lastChange(x) === lastChange(g))) };
}
