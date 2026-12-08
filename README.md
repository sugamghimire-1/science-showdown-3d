# Science Showdown 3D

A 3D fighting game made by the UARC robotics club for our stall at Robo Fest 5.0.
22 fighters from science and tech, 8 arenas, two players on one keyboard or you against the CPU.

It runs as a Windows desktop app (Electron + three.js). No internet needed.

> Parody fan game, made for fun. Not affiliated with, or endorsed by, any company or person who appears in it.

## Play from source

You need [Node.js](https://nodejs.org) (for Electron) and Python 3 (for the build script).

```
npm install
npm start
```

F11 toggles fullscreen.

## Editing the game

The game ships as one file, `game/index.html`, but you edit the parts in `src/`:

| Path | What's in it |
|---|---|
| `src/style.css`, `src/*.html` | HUD, menus, loading screen |
| `src/js/00_theme.js` | colour theme (Crimson & Steel) |
| `src/js/01_core.js` … `09_intro.js` | the engine, fighters, arenas, menus, intro |

All `src/js/*.js` files are joined in name order into **one** module, so they share one scope (no imports between them).
After editing, rebuild:

```
python tools/build.py
```

`python tools/build.py --out index.test.html` writes a separate test build next to it.

## Character models

Any fighter can use a rigged 3D model instead of its sculpted body. Drop `<fighterKey>.glb` into `game/models/`, or into a `models` folder next to the exe.
The game maps the model's bones onto its own skeleton, so every move works. It handles Mixamo, Unreal, Rigify, Character Creator and VRoid rigs, in T-pose or A-pose.
See `game/models/README.md` for the details and the triangle budget.

All 22 fighters ship with realistic rigged models built in Blender with [MPFB](https://static.makehumancommunity.org/mpfb.html)
(MakeHuman for Blender) from the free CC0 MakeHuman system assets: real skin textures, eyes, hair and clothing, each recoloured
to the fighter's look, with painted facial hair, moustaches, glasses and fists added by `tools/blender/build_fighters.py`.
Models load only when their fighter is picked, so start-up stays fast.

## Performance

Built to hold 60 fps on 8 GB laptops with integrated graphics:

- picks a graphics level (low / medium / high / ultra) from the GPU, RAM and CPU on first launch, and keeps whatever you choose in Options
- dynamic resolution, plus a one-step quality drop if a fight still can't hold the target frame rate
- shared geometry and textures, and arenas free their textures when you leave

Notes from the latest optimisation and theme pass are in `docs/dev-notes/`.

## Credits

- [three.js](https://threejs.org) r160 (MIT), bundled in `game/three/`
- Electron
- Everything else: UARC robotics club

Special thanks to @a_bn56 and @sugg.aam
