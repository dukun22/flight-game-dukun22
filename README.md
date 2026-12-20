# Canyon Ace — Ring Run

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/dukun22/flight-game-dukun22/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/dukun22/flight-game-dukun22/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Playable in browser](https://img.shields.io/badge/playable-static%20files-blue)](https://github.com/dukun22/flight-game-dukun22)

A pseudo-3D ring-run flight game for the desktop browser. Thread glowing
rings over a sunset canyon, a volcanic caldera lake, a whiteout ridge and a
moonlit shoreline — then keep going through dunes, jungle falls, a neon
harbour, an aurora fjord, a tempest coast and a championship dawn summit.

**10 named courses · 145 rings · chase + cockpit cameras · tower radio ·
combo scoring · fuel / hull / timer pressure · unlock progression ·
synthesised WebAudio engine, wind and ring chimes. No network, no assets,
static files only.**

![Ember Canyon at sunset](screenshots/1-canyon-sunset.jpg)

## How to play

Open `game/index.html` in a desktop browser (or serve the folder, e.g.
`npx serve game`). Everything runs offline.

| Input | Action |
| --- | --- |
| `W A S D` / arrow keys | Pitch and roll |
| Mouse move | Steer toward the pointer |
| Hold mouse / `SHIFT` | Boost throttle |
| Mouse wheel | Throttle trim |
| `SPACE` | Barrel roll (+150 style, brief scrape shield) |
| `C` | Chase ⇄ cockpit camera |
| `P` | Pause |
| `M` | Mute |
| `R` | Fly again after a run |
| `ESC` | Back to courses |
| `1`–`0`, `ENTER` | Pick a course on the menu |

Gold rings score 500 plus combo and centre-line bonuses; a barrel roll
(`SPACE`) adds 150 style points and briefly shields you from scrapes. Green bonus rings
refill fuel and time. The finish ring pays a time-and-hull bonus and unlocks
the next course. Scraping canyon walls or terrain costs hull; running out of
time, fuel or hull ends the flight. The HUD always shows **ALT / SPEED /
HDG**, ring progress, score, timer, a course minimap and tower radio.

## Courses

1. **Ember Canyon** — sunset slalom between red walls (12 rings)
2. **Caldera Lake** — cockpit run over a volcanic lake (13)
3. **Whiteout Ridge** — storm dive through snowy peaks (14)
4. **Moonlit Shoreline** — night landing past the runway lights (12)
5. **Dune Sea** — heat shimmer over endless dunes (14)
6. **Emerald Falls** — waterfalls and canopy (15)
7. **Neon Harbor** — dusk weave between harbour towers (15)
8. **Aurora Fjord** — green fire over black water (16)
9. **Tempest Coast** — rain squalls and a rolling sea (16)
10. **First Light Summit** — the championship dawn climb (18)

## Screenshots

Deterministic renders of the real game (`game/index.html?shot=1` … `?shot=4`,
1280×480): canyon sunset with the gold ring ahead, lit cockpit over the
caldera lake, whiteout storm dive, and the moonlit runway approach.

## Build / dossier

Node 22, no dependencies:

```sh
node main.ts
```

This copies `game/` and `screenshots/` into `/output` and writes
`/output/dossier.json` using the vendored `vendor/makefun-game.ts`
(`buildDossier`), per the make.fun bounty format
(`best-flight-game-20261219-1200`).

## Layout

- `game/index.html` — page shell
- `game/style.css` — framing only; the game is one canvas
- `game/src/main.js` — state, input, HUD, menus, scoring, progression
- `game/src/art.js` — Canvas 2D pseudo-3D renderer (terrain, rings,
  aircraft, cockpit)
- `game/src/courses.js` — the ten courses, palettes, radio scripts
- `game/src/audio.js` — WebAudio engine / wind / chimes
- `vendor/makefun-game.ts` — make.fun dossier library, copied unchanged
- `main.ts` — entry builder

## License

MIT — see [LICENSE](LICENSE).
