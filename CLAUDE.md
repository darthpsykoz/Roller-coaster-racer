# Roller Coaster Racer

A roller-coaster racing maze game. The player rides a pod through a maze of one-way
looping tracks and must find a route from the start to the finish. It runs in a web
browser (three.js, WebGL) and as an Android app that wraps the same web page.

The whole game is one self-contained HTML file. The Android app is a thin WebView
wrapper that shows that file offline.

## Game rules (design decisions, keep these unless told otherwise)

- **A level is a maze of loops.** Each loop is a one-way closed circuit inside one
  grid cell: a flat grid (2D) or stacked floors (3D).
- **Neighbouring loops can be joined:** east/west and north/south by lane-change
  crossovers (neighbours turn in opposite directions, checkerboard, so facing sides
  run the same way); up/down by ramps that run along the inside of a loop.
- **The maze graph must be strongly connected** (every loop can reach every other
  loop, no absorbing loops). Built as a random spanning tree with two-way corridors,
  plus one-way shortcuts, then some corridors made one-way only if still strongly
  connected.
- **Node rules:** start = 0 in / 1 out, split = 1 in / 2 out, merge = 2 in / 1 out,
  finish = in only. Never more than 3 tracks at a node.
- **Difficulty:** level N has 10 × N loops. Levels 1–5 are fixed mazes (fixed seeds);
  level 6+ generates a new maze each time. Player chooses 2D/3D (default 3D) and
  traffic on/off (default off).
- **AI pods** never leave their own loop and always run at the player's top speed,
  evenly spaced, so they never bunch up. The player's start loop never has traffic.
  AI pods give way to the player at merges; collisions are only ever the player's
  fault.
- **Cosmetic track shapes** (vertical loops, horizontal loops, corkscrews, camelbacks,
  inward weaves) sit on loop straights, at least 115 units from any switch, and only
  bend inward or upward so every loop stays inside its own cell box. They change edge
  lengths but never the maze. Each one is checked for 3D clearance and dropped if it
  doesn't fit.
- **Maps** (minimap and full map) always show the plain rectangular schematic, not
  the cosmetic shapes. 3D mazes show one panel per floor.
- **Controls:** throttle is always on; the player only brakes (↓ / Brake button).
  Lean is a toggle for the next switch (← → / ◀ ▶ buttons), cleared automatically
  after each switch; ↑ straightens. No jump (removed on purpose).
- **Physics:** gravity acts on the player only (AI is motorised). Too slow upside
  down = fall off; stalling on a steep climb = crash.
- **Determinism:** fixed simulation step (1/120 s), seeded randomness only, identical
  traffic at every ride start. Same inputs must give identical results, so records
  are comparable. Do not use Math.random in simulation code (visual effects are fine).

## Repository layout

- `app/src/main/assets/index.html`: the game (single file, three.js r128 inlined).
- `app/src/main/java/com/rollercoasterracer/game/MainActivity.kt`: Android WebView
  wrapper (full screen, offline, back gesture calls `window.racerBack()`).
- `.github/workflows/build-apk.yml`: builds a debug APK on every push; download it
  from the run's Artifacts.
- `README.md`: build and install instructions.

## Code map (inside index.html)

The script has two halves, split at the comment `DOM, RENDERING, GAME`:

1. **Core (no DOM):** random number generators and `hash01`; vector helpers `V`;
   `resample` and `computeFrames` (rotation-minimising frames, roll, banking, upright
   at both ends); `MAZE` constants and the maze generator (`mazeDims`, `makeCell`,
   `mazeLinks`, `generateMazeDef`); cosmetic features (`FEAT`, `planFeatures`,
   `loopEdgePts`, `spliceVLoop`, `spliceHLoop`); geometry (`sampleEdge`, `pointAt`);
   track model (`buildTrack`, `validateTrack`, `clearanceProblems`, `generateTrack`);
   simulation (`PLAYER`, `AI`, `GRAVITY`, `planAhead`, `aiAccel`, `stepWorld`,
   `updatePlayer`, `findCollision`, `initTraffic`).
2. **Browser side:** input, three.js scene (`buildWorld3`, `syncScene`, chase camera
   `updateCamera` that tucks in through loops), 2D minimap and full map
   (`buildMinimap`, `drawMap`, using each edge's `map` schematic), overlays and level
   menu (`renderMenu`, `openLevel`, `loadTrack`, `startRide`), and the fixed-step
   game loop.

Coordinates: map x/y with z = height; three.js uses (x, z, y). Track points carry a
full frame (`ux, uy, uz` = up vector) so loops can go upside down.

Best times are stored in localStorage under keys starting `switchback.maze.v1`
(the game's old name). Keep that prefix so players don't lose their records.

## Testing

The core half runs in Node without a browser: extract the script, cut it at
`DOM, RENDERING, GAME`, and eval it. Useful checks after changes:

- generate levels 1–10 in 2D and 3D: no rule violations (`problems`), no clearance
  problems, every loop reachable from the start and able to reach the finish;
- simulate traffic: zero AI-to-AI contacts, AI never leaves its loop;
- run the same scripted ride twice: identical end state (determinism);
- scripted rides with traffic: AI must never run into the player from behind.

## Building the app

Push to GitHub; the workflow builds `app-debug.apk`. Locally: `./gradlew assembleDebug`
(JDK 17+, Android SDK). The app targets API 36 (required by Google Play for new apps)
and runs on Android 8.0+.
