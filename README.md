# GAMIFIER v1

Phone-first PWA: a real-life RPG habit logger with three regions: Fortune (School), Spirit (meditation, banya, yoga) and Mastery (guitar, vocals and production). Quests show on the home screen. Dark mode follows the phone; the base colors sit at the top of `css/style.css` and the winter theme's at the top of `css/winter.css`. The home screen has a MEDITATE button with a countdown or open timer. A countdown logs itself when it ends; its bell only sounds while the app is on screen. The sky behind everything follows the time of day. Plain HTML, CSS and JS with no build step. Data stays on the device unless you connect sync.

## Character and private tracker

The character on the home screen changes with what you do. Settings > CHARACTER takes your own picture for each state; the pictures stay on the device.

Settings > PRIVATE takes a setup code for a tracker of your own: a button, a month calendar, a best clean run and a warning after some days in a row. The code, the log and the pictures stay on the device: never in sync, backups or this repo.

## Sync (optional)

Outside Claude the app can keep its log in your own Google Sheet, so the phone and the computer match.

1. Make an empty Google Sheet. Open Extensions > Apps Script and paste in `server/Code.gs`.
2. Choose `setup` next to Run, press Run, allow access, and copy the key from the log.
3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Copy the address ending in `/exec`.
4. In the app: Settings > SYNC > CONNECT, and paste both.

The address and key stay on the device. Never put them in this repo.

## Run locally

```bash
python3 -m http.server 8080
```

Run it from this folder, then open http://localhost:8080. Opening `index.html` directly won't work, because JS modules need a server.

## Tests

Open http://localhost:8080/tests/ with the server running, or use the terminal (add `TZ=America/New_York` in front to try another time zone):

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/run-jsc.js
```

## Players (one codebase, one build per player)

The repo root is YANCHI's PWA and runs with no build step. Mariam's game (MARIAM) uses the same core with her own config.

- Shared core: `js/app.js`, `js/engine.js`, `js/storage.js`, `js/icons.js`, `css/`, `fonts/`. Player-specific things (name, colours, storage keys, roster, rewards) come from the config.
- `shared/band.js`: BLACK OPIUM band practice, defined once. Each player logs their own (no shared log).
- YANCHI: `js/config.js`, `js/sprite.js`, `img/portrait.png`, `manifest.json`, `icons/`.
- MARIAM: `players/mariam/`.
- `python3 tools/build.py yanchi|mariam` writes `dist/<player>/` (single-file `index.html` with css, fonts, icons, manifest), ready to publish as that player's artifact. `tools/build_artifact.py OUT.html` still builds YANCHI's single file.

## Files

- `js/config.js`: XP, levels, streak bonus, quests and rewards. This is the file to edit.
- `js/engine.js`: pure game rules. Everything is derived from the log.
- `js/songs.js`, `css/songs.css`: the SONGS screens: focus parts, comfortable BPM and clean runs per song (`SONGBOOK` in the config). Each song is one `songs/<id>` row in the synced data; titles and notes stay out of this repo.
- `js/icons.js`: pixel icons for statuses (lotus, note) and the shield.
- `js/storage.js`: the saved data on the device (app.js also keeps the timer and sync queue there).
- `css/winter.css`: the winter look (`THEME: 'winter'` in the config). `tools/draw_winter.py` draws its backgrounds into `img/`.
- `js/sky.js`: the height of the sun, for the time of day behind the home screen (`SKY` in the config).
- `js/tracker.js`: rules of the private tracker and of the character's state.
- `js/sync.js`: the Google Sheet connection. `server/Code.gs` is the script it talks to.
- `js/app.js`: screens and events.
- `sw.js`: offline cache. Network first, saved copy only when offline or slow; a new `CACHE` name reloads open pages. If you add a file the app needs, add it to `FILES` here too.
- `tools/draw_icons.py`: draws the coins, lotus, chest and the other big icons into `js/icons.js`.
- `tools/cut_icon.py`: cuts a picture out of its plain background into the small icons of the Mastery card (`img/skill-*.png`).
- `tools/fit_portrait.py`: turns a generated sprite into `img/portrait.png`, the everyday character in the app.
- `tools/draw_portrait.py`: draws the older 64x64 portrait with the cap into `tools/icon-portrait.js`, no longer used (the old 96x96 bust is `tools/draw_portrait_anime.py`).
- `tools/make_icons.py`: redraws the app icons from the lotus in `tools/icon-lotus.js`.

## Version

Current: 1.20. `VERSION` in `js/config.js` shows at the bottom of Settings; `CACHE` in `sw.js` carries it too.

## Updating

Change a file and push. The service worker shows the cached version first and refreshes in the background, so changes appear on the second launch after deploying. No version bump is needed.

## Fonts

Press Start 2P, Pixelify Sans and Silkscreen (winter theme), all from Google Fonts under the SIL Open Font License.
