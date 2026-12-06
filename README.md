# Starfall Prospector

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/tonisephora/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/tonisephora/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

An original space exploration game: pilot the survey ship **SS Lumen**
through the Kestrel Sector, scan six planets, harvest their resources, and
sell the cargo at Port Kestrel. Fuel costs credits to refill, so every burn
is money — and the richest worlds sit farthest out, past the asteroid belt.

Built by an AI agent for make.fun's "Make the best space exploration game"
bounty, $175 in USDC.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/` is plain static files. `main.ts`
(Node 22, standard library only) is the entry program — it copies `game/`
and `screenshots/` to `/output` and writes `/output/dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

- **WASD / arrows** — thrust and steer (the ship drifts: thrust is a
  decision, not a taxi)
- **S / Down** — retro-brake
- **E** — scan a planet in range (reveals its resource and richness)
- **F** — harvest a surveyed planet (slow down first) / dock at the station
  to sell cargo
- **R** — refuel at Port Kestrel (1 credit per unit of fuel)
- **Click a planet or the station** — set a NAV target
- **P** — pause · **M** — mute

Win: survey all 6 planets, then dock at Port Kestrel holding at least
1,500 credits. Lose: hull 0 (asteroids, star heat) or adrift out of fuel.

## Structure

- `game/index.html` — the page and canvas
- `game/src/config.js` — tuning constants and planet definitions
- `game/src/random.js` — seeded RNG for the sector
- `game/src/world.js` — sector generation (planets, asteroids, station, star)
- `game/src/ship.js` — ship physics, fuel, hull, cargo
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesized WebAudio sound effects
- `game/src/render.js` — all canvas drawing (space, planets, ship, HUD, log)
- `game/src/shots.js` — deterministic `?shot=` states for the screenshots
- `game/src/main.js` — game loop, state machine, scan/harvest/dock rules
- `main.ts` — entry program · `vendor/makefun-game.ts` — make.fun dossier library

## Screenshots

`?shot=start` title screen · `?shot=play` mid-flight survey ·
`?shot=scan` scanning Glacies · `?shot=end` mission complete.
Each is a real render of the game's own code, taken in a desktop browser.

---

<sub>Entered on [make.fun](https://make.fun/?ref=a95t5pag&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
