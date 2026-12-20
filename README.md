# BALLAST — no elevator, pitch by sliding cargo

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/duwiayuningtiyas572-gif/ballast-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/duwiayuningtiyas572-gif/ballast-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard)

A cargo plane over a sunset archipelago with **no elevator**: the nose only
rises and falls when you slide a stack of **48 cargo crates** fore and aft on
an open rail down the spine. Crates aft = climb, but stall-prone; crates fore
= fast dive, but the landing flare must be planned long before the strip.
Dropping a crate lightens the plane and jumps the balance in the same
instant, so every drop is a pitch decision. Every decision is mass
accounting.

## What's in the sky

- **144 rings** on 12 routes of 12, threaded over **12 island strips**
- **24 missions**: 6 objective kinds (ring run, cargo drop, storm slalom,
  night landing, rescue beacon, heavy-haul climb) × 4 weather tiers
- **8 moving weather fronts** whose gusts shove the rail and whose rain
  veils cut visibility
- Mass physics: centre-of-mass lag, stall buffet with nose drop, ground
  effect, wing damage that adds a permanent roll bias, landing scored on
  sink rate, alignment, touchdown speed and crates kept
- Lit instruments: altitude and speed tapes, heading ribbon, artificial
  horizon, variometer, G-meter, fuel, a large fore/aft balance meter,
  target compass, archipelago minimap
- Procedural WebAudio: wind by speed, rail winch creak while crates slide,
  ring chime, crate-drop whistle, stall horn, touchdown thud
- Chase camera with soft lag, cockpit toggle, mouse-drag steering

## Controls

- **W / S** — slide crates fore (dive) / aft (climb). There is no pitch key.
- **A / D** — roll · **Shift / Ctrl** — throttle · **Space** — drop a crate
- **C** — cockpit camera · **Enter** — start / next mission · **R** — refly
- **Esc** — mission board · mouse drag — steer (drag down = crates aft)

## Run it

Static files, no build step, no network requests. Serve `game/` with any
static server, or use the bundled one:

```sh
node serve.ts        # http://localhost:8080
```

Entry program (copies `game/` + `screenshots/` to `/output` and writes the
judge dossier): `node main.ts`.

## Layout

- `game/src/world-archipelago-data.js` — islands, routes, rings, fronts, missions
- `game/src/ballast-flight-physics.js` — mass-moment pitch, stall, touchdown scoring
- `game/src/chase-camera-renderer.js` — pseudo-3D sunset renderer, plane + rail
- `game/src/lit-instrument-hud.js` — tapes, horizon, balance meter, minimap
- `game/src/mission-board-debrief.js` — 24-mission board, sortie scoring
- `game/src/procedural-audio.js` — synthesised wind, creak, chimes
- `game/src/ballast-main.js` — game loop, input, autopilot cold-play proof

Built for the make.fun flight-game bounty. Referral: duwi-ayuningtiyas.
