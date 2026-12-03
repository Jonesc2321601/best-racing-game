# Apex Circuit

[![competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Jonesc2321601/best-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Jonesc2321601/best-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A top-down night race you can play in a desktop browser tab. One canvas, no engine, no library,
no network: four cars, five laps, a red-and-white kerbed circuit under floodlights, and a HUD that
says exactly what a racing game has to say — the lap you are on, your speed in km/h, your place,
the live lap clock and your best lap.

Entry for [make.fun · best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000).

![Off the line at Apex Circuit](screenshots/01-launch.jpg)
![Mid-race: the pack through the south hairpin](screenshots/02-mid-race.jpg)
![Chase camera, side by side](screenshots/03-chase.jpg)
![The flag: lap 5/5, place 2/4, finish panel](screenshots/04-finish.jpg)

## Play

```sh
python -m http.server 8099        # any static server; ES modules need http, not file://
# then open http://127.0.0.1:8099/game/index.html
```

| Input | Action |
| --- | --- |
| `↑` / `W` | throttle |
| `↓` / `S` | brake, then reverse |
| `←` `→` / `A` `D` | steer |
| `R` | restart the race |

Three rivals drive the same circuit with a pure-pursuit line and a corner-speed limit, so the order
changes on track instead of freezing on the grid. Cross the chequered band five times and the finish
panel shows every lap, your total and your best.

## What is in here

```
game/index.html        the page: one canvas, the HUD panels, the finish panel
game/src/config.js     palette, circuit harmonics, car and race constants
game/src/track.js      the circuit: elliptic base + four harmonics, arclength, curvature, progress
game/src/car.js        car physics: forward/side grip, steering falloff, barrier contact, skid marks
game/src/driver.js     rival AI: pure pursuit with a corner-speed target
game/src/race.js       grid, countdown, lap counting, places, results
game/src/render.js     the whole scene: ground, kerbs, chequered line, pit lane, cars, camera
game/src/hud.js        lap / speed / place / clock / standings / finish panel
game/src/shots.js      the camera and simulation presets the screenshots are taken from
main.ts                the hand-in: copies game/ and screenshots/ to the output dir, writes dossier
screenshots/           the four frames above, 1280×800
vendor/makefun-game.ts make.fun's dossier builder, unmodified
```

## How the hand-in runs

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

It checks the things a scorer would refuse before it writes anything: three or four screenshots
that are real PNG/JPEG files within the size and pixel limits, each one painted rather than a blank
fill; the HUD ids and the canvas the reader must find in `game/index.html`; that nothing under
`game/` references an `http(s)` URL or a CSS `@import`; and the file-count and byte budget of the
game folder. Then it copies `game/`, `screenshots/` and writes `dossier.json` through the vendored
builder. It takes no arguments.

## Notes

- The circuit is generated from a centre line built out of harmonics of an ellipse, so the shape is
  mathematical rather than hand-placed: 2.2 k px of arclength, a 105 px tightest radius, 52 px of
  half-width.
- Corner entry speed for the AI is `sqrt(lateralAccel × radius)` with `lateralAccel = 430 px/s²`,
  which is what makes them brake into the hairpin and run 8.1–9.0 s laps.
- The scene is drawn with `requestAnimationFrame` and a fixed 1/120 s physics step; everything that
  moves is a function of simulated time, so a screenshot is reproducible from a preset instead of
  being a lucky frame.
- The camera kicks when the player touches a barrier, and that kick — with every HUD transition — is
  switched off under `prefers-reduced-motion: reduce`.
- MIT licensed. `main.ts` and the vendored dossier builder are the only TypeScript; the game itself
  is plain ES modules with no build step.