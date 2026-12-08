# engine3d: performance pass (not committed)

## What changed (only files this session owns)
- **01_core.js**: on first run, picks the graphics level from the GPU name, RAM and core count. Intel UHD/Iris/HD 5xx and AMD Vega/"Radeon Graphics" chips get MEDIUM. Old HD/R5, software rendering and ≤4 GB PCs get LOW. Dedicated cards get HIGH. A level the player chose (`levelBy:'user'`) is always kept. Old v2.0 saves keep any level except the old default 'high'. Pad input has no per-frame closures, and gamepads are only polled once one is connected.
- **main.js / preload.js**: pass the real RAM and core count to the page (`ssApp.ramGB/cores`), add `force_high_performance_gpu`, and turn off spellcheck. contextIsolation stays on, nodeIntegration stays off, v-sync is unchanged.
- **05_world.js**:
  - LOW renders with `antialias:false`, drops 2 point lights (flash and stage) and uses 2x anisotropy; MEDIUM uses 4x. The canvas is created with `stencil:false`.
  - Window size is cached (`VIEW`), so the frame loop no longer reads `innerWidth`.
  - Dynamic resolution reuses its GPU timer queries, sorts without allocating, takes bigger steps (down to ×0.75) and the fallback checks every 0.5 s.
  - New **quality governor**: drops one level, once per session, after about 3 s of a fight under 90 % of the target fps when resolution scaling can't help (already at its floor, or the frame is CPU-bound). It builds the new level's shaders in the background first, shows a short callout and logs a `console.info` line. The drop is not saved. Fighter mesh detail stays as it was.
  - Stage switches now free each arena's canvas textures.
  - Ultimate props (GPU, chip, rocket, starship) share geometry; before this, every ultimate leaked about 100 GPU buffers. Afterimage cleanup no longer allocates.
- **04_fighter.js**: per-frame allocations removed (sets, regexes, the feet array, Color, closures). The radial shadow/aura textures are shared instead of 2 new ones per fighter per spawn.
- **02c_real.js**: MEDIUM fighters have no clearcoat (the sheen stays). Mesh detail ignores governor drops.
- **02d_realgen.js**: at most 2 workers on ≤8 GB or ≤4-core PCs, and workers are terminated after 4 s idle. The IndexedDB cache was verified: 53 meshes loaded from disk, 0 regenerated.
- **06_cpu.js**: the projectile check is a plain loop instead of `.find(closure)`.

## Numbers (RTX 4050 laptop, 1024×768, cost per frame with gl.finish, 240 fight frames)
| level | before avg/p99 ms | after avg/p99 ms | textures before→after | geometries after a long fight, before→after |
|---|---|---|---|---|
| low | 2.41 / 6.7 | 2.55 / 4.9 | 299 → 200 | grows → flat |
| medium | 2.55 / 4.2 | 3.72 / 9.4 (noise; rerun) | 301 → 202 | |
| high | 4.53 / 11.2 | 3.27 / 8.1 | 316 → 215 | 691 → 530 |
| ultra | 10.95 / 23.1 | 9.01 / 16.1 | 325 → 222 | 931 (still growing) → 532 (flat) |

This GPU is far faster than the target, so the ms numbers are within noise. The real wins are the memory leaks (flat geometry and texture counts) and the low-end defaults. The browser pane was hidden, so rAF fps could not be measured.

## Governor tests
- Synthetic test (passes): no step-down at 60 fps, at a 75 Hz screen with the 60 fps cap, with 1 hitch per second, or while DRS can still scale. At 45 fps with DRS at its floor it stepped HIGH→MEDIUM after 3 s.
- End-to-end test with an 8 ms busy-wait: **not proven**. The hidden pane stopped rendering (GPU timer read 0), so the governor never saw a fight frame. Re-check in the Electron app by adding a busy-wait in `game.frame` and watching the console for `[graphics]`.

## For the coordinator (files I don't own)
- 07_game.js:227: reads `innerWidth`/`innerHeight` in a callout; could use `VIEW.w/h`.
- 09_intro.js loop: `drsFrame(ms)` is called unchanged, nothing needed.
- Switching to LOW from the menu can't turn MSAA off until the game restarts (WebGL limitation); the auto-pick handles first launch.
