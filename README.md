# Apex Line

[![make.fun — best racing game](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/caser0425/apex-line-racing/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/caser0425/apex-line-racing/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An entry to [make.fun's best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).

A short grand prix for the desktop browser: six cars, three laps, one quiet
circuit. Brake early, carry the speed, take the place.

- **Play it:** `node serve.ts`, then open http://localhost:8080 — or serve the
  `game/` folder with any static server and open `game/index.html`. It plays
  fully offline; every file it loads lives under `game/`.
- **Controls:** ↑/↓ accelerate and brake, ←/→ steer, Space handbrake (drift),
  R restart, P pause, M mute. WASD works too.
- **The race:** a countdown start, five AI drivers with their own lines and
  pace, live positions, lap and best times, a speed readout, a minimap, and a
  full classification when you cross the line for the third time.

## Layout

- `main.ts` — the hand-in program (Node 22): copies `game/` and
  `screenshots/` to `/output` and writes the dossier with the vendored library.
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged.
- `game/` — the game itself. `game/src/` is split by job: `track.js` (the
  circuit spline and lap geometry), `car.js` (car physics), `ai.js` (the AI
  drivers), `race.js` (grid, countdown, laps, results), `render.js` (canvas
  world, minimap and HUD), `input.js`, `audio.js` (WebAudio sounds),
  `shots.js` (screenshot staging), `config.js` (tuning and palette),
  `random.js` (seeded randomness), `main.js` (the frame loop).
- `screenshots/` — four real renders of the game, staged with `shots.json`.
- `serve.ts` — a tiny local static server for play-testing.

Original code, art and sounds; no assets from any existing game. MIT licensed.
