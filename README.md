# Scorer

A scoring app for parents who score youth baseball games. It runs in the browser on a tablet and works offline after the first visit, as long as it was opened over https (or on localhost). Games are stored only on the device (`localStorage`). "Save a backup" on the home screen writes all games and teams to one file, and "Open a file" merges it back: nothing is deleted, and the newer version of a game wins. The app is in English and German, with baseball terms left in English.

- Try it: https://matslangoh.github.io/baseball-scorer/ (demo games: https://matslangoh.github.io/baseball-scorer/demo.html)
- Start: `npm start`, then http://localhost:8080
- Demo games: http://localhost:8080/demo.html (made-up names; resets only the demo games). Rebuild with `node tools/demo.mjs`
- Tests: `npm test`

## How it works

- `js/engine.js` replays a list of events, so any play can be corrected, added or removed later.
- `js/rules.js` holds the presets and the SBO wording (version 2025.11). Each game keeps its own copy of the rules.
- `js/ground.js` holds the field distances with their sources and draws them to scale.
- `js/i18n.js` holds the German texts, looked up by the English text.
- Expert mode (switch in the game bar) adds pitch types, shortcuts for every result, runner plays, and type, contact and landing spot of batted balls. These are optional fields on the same events (`bb`, `q`, `spot`), so you can switch at any time during a game. `spot` is measured in base lengths from home plate.
- `fonts/` holds Barlow (SIL Open Font License, see `fonts/OFL.txt`), so nothing is loaded from the internet.
- On phones the game screen is a separate, simpler layout (`phone()` in `js/app.js`, `.ph` in `style.css`). Expert mode is for tablets.
- A correction (`adj`) sets outs, bases and the runs of the half inning (`rh`). Batters missed before it are stored in front of it, so filling them in later does not count anything twice.
- Every team has a pitcher on record; if nobody is chosen, the app adds "Pitcher 1".
- `js/backup.js` builds, checks and merges backup files.
- `js/sheet.js` draws the scoresheet, `js/stats.js` the statistics, `js/app.js` the screens.
- After any change raise the number in `sw.js`, otherwise tablets keep the old version.

## Known limits

- The scoresheet follows the German DBV layout, not an official Austrian form.
- Earned runs are an approximation and can be changed per run. The re-entry rule is not checked.
- Contact rate needs called and swinging strikes, so it only appears for games scored in expert mode.
