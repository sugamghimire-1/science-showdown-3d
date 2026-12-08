# gfx3d notes (arenas / props / textures)

Files changed: src/js/05c_stages.js, 05b_props.js, 05d_tex.js. Not touched: 02_rig, 02a_body, 02b_toy, 05e_trails (cut for usage budget).
Shots + baseline CSV: side-session-notes/<parent>/gfx3d-shots/ (before/ = 12 shots, after/ = robotics lab).

## Changes
- Arenas (05c): static set pieces merged per material (stBatch); console lights, debris, candle flames instanced;
  bookshelves merged into 2 meshes; one shared monitor texture instead of 7 clones; palm crowns = 1 mesh each with shaped fronds.
- Crowds: ~45% fewer triangles on high; LOW crowd is posed once and never animated; MEDIUM uses the light mesh.
- LOW skips sweep-light beam cones (additive overdraw) and the space-window sheen.
- New cheap dressing: baked contact-shadow blobs (1 instanced draw/arena), glow halos for candles/bulbs/LEDs (1 Points draw),
  ROBO FEST 5.0 neon sign in the lab, string lights in Silicon Valley, glass sheen on the station window.
- Theme: floor ring = crimson + inner ring in arena colour, side lines P1 red / P2 teal (1 draw instead of 3); floor light pool
  tinted P1 red left / P2 teal right; crimson accents (lab pods/tips, station markers, umbrellas, library rug); amber beacons.
- Props (05b): geometry de-duplicated by shape, prop textures cached, chip prop shares one die texture, lightning bolt
  geometry freed on remove / after 3 s. Stops the per-fight GPU geometry growth (baseline: 456 -> 1340 over 16 fights).
- Textures (05d): anisotropy 2/4/8 by tier, sky + earth 512 wide on LOW, tyre scuffs on lab epoxy, cached textures marked keep.

## Numbers (manual frame driver, 400-600 frames of scripted combat, this PC)
| arena / tier | stage calls before -> after | stage tris before -> after | avg / p99 ms before -> after |
|---|---|---|---|
| Robotics Lab low  | 47 -> 7*  | 29.8k -> 26.6k | 6.92/18.8 -> 5.99/16.5 |
| Ancient Library high | 63 -> 39 | 60.4k -> 44.4k | 9.10/23.3 -> 8.43/18.2 |
| GPU geometries after a run of fights | grew 456 -> 1340 | flat (412 -> 417) | |
*fight camera; wide shot of the lab on high = 53 calls. After-numbers include other sessions' in-progress edits. No console errors.

## For the coordinator / engine session (05_world.js)
- The 4 world arenas still use floorRing() with their own colours; for the theme, swap to stRing(g, <arenaColour>) from 05c.
- makeChip() creates a 512 canvas texture per call (cached in 05b now via a template, but the function itself still leaks if called directly).
