# UI session (ui3d): Crimson & Steel + human-sounding text

Not committed. Changed files (all mine per the brief): `src/style.css`, `src/body.html`, `src/js/07_game.js`,
`src/js/08_menu.js`, `src/js/08b_extras.js`, `src/js/09_intro.js`, display text only in `src/js/03b_chars.js`.
Not touched: `src/head.html`, `src/tail.html`, `src/js/00_theme.js`, and in `09_intro.js` the `loop()` function and boot order.

Test build: `python tools/build.py --out index.ui3d.html` → `game/index.ui3d.html`.
Note: port 8124 is currently held by another session's server that serves a *different* folder
(`…/414971735950/scratchpad/before`), so I tested on my own server at `http://127.0.0.1:8131/index.ui3d.html`.

Before/after screenshots (1280×720): shared notes folder → `ui3d-shots/` (01–08 are side-by-side, 09–18 after-only).

## What changed

**Colours.** `:root` now holds the Crimson & Steel palette (same values as `THEME`). The old variable names are kept
(`--p1`, `--p2`, `--gold`, `--glass`, `--edge`, `--ink`) so the JS that writes `var(--p1)` etc. keeps working. `--gold`
is now the amber energy colour. Hard-coded hexes in menu/HUD/intro JS now use `THEME.*` / `themeHex()`.
The 3D title is now silver "SCIENCE" over crimson "SHOWDOWN"; warp-tunnel equations, streaks, light shafts,
lightning and sparks use the theme colours. Fighter identity colours are unchanged.

**Layout.** Same positions, sizes, fonts, clip-path shapes and element IDs/classes. Two small fixes:
the arena list uses the compact `.mainmenu.tall` style so all 9 entries fit at 720p (it ran off the top before),
and the stage-select help text no longer overlaps.

**Look (less "AI poster").** The selected menu item is now a flat silver bar with a crimson edge instead of an orange
gradient plus glow. HP bars are flat warm silver (crimson lag bar, red when low) instead of a yellow-orange gradient.
Most glows and drop-shadows are gone; big titles (ROUND, FIGHT!, K.O., VS) keep a solid offset shadow
in crimson/black instead of blurred glows. Crimson is kept for the selected item edge, KO, rage, low HP and the
loading bar.

**Cheaper rendering (8 GB / integrated GPUs).**
- Removed every `backdrop-filter: blur()` (menu buttons, panels, select cards) and every `filter: drop-shadow/blur`
  (HP portraits `.pframe`, announcer, ROUND/FIGHT/K.O. splash, title, VS portraits, cut-in, loader logo).
  `grep` for `backdrop-filter|drop-shadow|blur` in `style.css` now returns nothing.
- Removed animated `background-position` (ultimate meter shine, cut-in speed lines → now `transform`) and `filter`
  pulses (`@keyframes pulse` now animates opacity).
- Loading screen: dropped 3 layers (`.g2` drift glow, second beam, scanline overlay).
- HUD (`07_game.js updateHUD`): each node is looked up once; widths/text go through `hudSet()`, which writes only when
  the value changed; widths are rounded so tiny changes don't cause a write every frame.
- Reduce flashing (`GFX.calm`): adds `body.calm`, which stops the looping pulses (low HP, timer hurry, ready meter,
  replay label, VS lightning flicker, cut-in lines).

**Small bug fixes found while testing (my files):**
- Skipping the intro jumped to the logo but left the warp tunnel on screen. Fixed in `Intro.anyKey()` (not `loop()`).
- The select-screen card showed "U / I / O" for special/skill/ultimate, but the default keys are I / O / P.
  It now shows the player's real keys (follows remapping). The controls panel also builds every key from `BINDS`
  (it used to hard-code "A D · W · S").

Checked: loads with no console errors. Every menu works with the keyboard (intro skip → title → VS CPU → select
both fighters → difficulty → arena → controls countdown → fight → Esc pause → move list → back; options and the
Reduce flashing toggle; Esc back to title). Not checked: the packaged Electron .exe itself (only the browser build).

## Rewritten text

| Where | Before | After |
|---|---|---|
| Loading subtitle | 22 LEGENDS · 8 ARENAS · ONE CHAMPION | a fighting game by the UARC robotics club |
| Loading status | STARTING ENGINE, SCULPTING THE LEGENDS, SUITING UP THE FIGHTERS, PREPARING THE OPENING, READY / ENTERING THE ARENA | Starting up, Sculpting the fighters, Getting everyone dressed, Setting up the intro, Ready / here we go (internal names kept for the log and `ss:` performance marks) |
| Loading details | 12 / 22 · JENSEN | 12 of 22: Jensen Huang |
| Loading tips | L GUARDS · SPACE DODGES / CHAIN NORMALS INTO NAMED FINISHERS FOR BONUS METER / FILL 3 BARS TO UNLEASH YOUR ULTIMATE / FORWARD + HEAVY IS A POWER CRUSH / DODGE AT THE LAST MOMENT TO SLOW TIME | Tip: hold L to block, Space to sidestep. / end a 3+ hit combo with a named finisher for extra meter. / your ultimate needs all 3 bars full. / forward + heavy soaks up a hit (power crush). / dodge right before a hit lands and time slows down. |
| Version | SCIENCE SHOWDOWN · V4.6 | Science Showdown v2.0 (matches package.json) |
| 3D title subtitle | 22 LEGENDS · 8 ARENAS | 22 FIGHTERS, 8 ARENAS |
| Skip hint | PRESS ANY KEY TO SKIP | Any key skips the intro / Any key skips (replay) |
| Main menu header | 22 LEGENDS · 8 ARENAS · ONE CHAMPION | WHAT ARE WE PLAYING? |
| Main menu | TEAM PLAY "2 players · one keyboard · settle it in person"; SINGLE PLAY "You vs the AI · Easy / Normal / Hard"; ARCADE "7 fights · face THE SINGULARITY · unlock your ending"; TRAINING "Free practice · infinite health & meter"; OPTIONS "Graphics · music · sound · controls"; CONTROLS "Moves, defense, stamina & combos" | 2 PLAYERS "Two of you, one keyboard. Settle it."; VS CPU "You against the computer. Pick how hard."; ARCADE "7 fights, then a boss. Each fighter has an ending."; TRAINING "Endless health and meter. Hit the dummy."; OPTIONS "Graphics, sound and keys"; CONTROLS "Which key does what"; QUIT "Back to the desktop" |
| Menu hint | W/S or ↑/↓ to choose · ENTER or J to confirm · M to mute | W/S or arrows to move, Enter or J to pick, M to mute |
| Options | SETTINGS header; "Softer hit flashes, no strobe or invert frames (photosensitivity)"; "ENTER cycles OFF → 100%"; "25 · 30 · 45 · … · unlimited"; graphics level blurbs with · | OPTIONS; "Softer hit flashes, no strobing. Turn on if flashing lights bother you"; "Enter steps from off up to 100%"; "Anything from 25 to 240, or unlimited"; "Fastest. No shadows, no glow" etc. |
| Remap | REMAP CONTROLS · PLAYER 1; EDITING PLAYER 1 · SWITCH TO PLAYER 2; PRESS A KEY FOR JUMP … | PLAYER 1 KEYS; SWITCH TO PLAYER 2; Press the new key for jump |
| Difficulty | CPU DIFFICULTY; Learning the ropes | HOW HARD?; Good for your first go |
| Arena list | SELECT ARENA; "Robot arms, live monitors & a test floor" …; RANDOM "Let fate decide" | PICK AN ARENA; "Robot arms and a test floor", "Server racks. Mind the cables", "Glass floor, black hole. Don't look down" …; RANDOM "Surprise me" |
| Character select | CHOOSE YOUR LEGEND; CHOOSE AFTER PLAYER 1; ANY OF THE 22 LEGENDS; STYLE · DESC IN CAPS | PICK YOUR FIGHTER; Waiting for player 1; Any of the 22, no take-backs; ELEGANT: flowing palm strikes |
| Select hints | Choose YOUR fighter: WASD / ARROWS · J or ENTER to confirm · mouse works too · ESC back | Pick your fighter with WASD or the arrows, then J or Enter. The mouse works too. |
| Countdown | STARTING IN 5 · PRESS ENTER TO SKIP | Starting in 5. Enter to skip |
| Controls panel | "Move · Jump (tap again = double jump) · Crouch", "THROW (beats blocking)", 🎮 GAMEPAD: …, "SPECIAL — recharges in 2.8 s (blue SPECIAL gauge)…" | "Move, jump (tap twice to double jump), crouch", "Throw (gets through blocks)", "Gamepad: …", plain sentences for stamina / parry / special / 20% health rage. Same facts (2.8 s, 20%, 10%). |
| Callouts | DODGE!, GUARD BREAK!, GRAB!, THROW BREAK!, POWER CRUSH!, POWER UP!, SPEED UP! | DODGED, GUARD BROKEN, GRABBED, ESCAPED, POWER CRUSH, POWER UP, SPEED UP (PARRY!, RAGE!, COUNTER HIT kept) |
| Combo grades | NICE! / GREAT! / AWESOME! / LEGENDARY! · 142 DAMAGE | nice / spicy / that was rude / okay, show-off · 142 damage |
| Announcer | TESLA WINS ROUND; RECORD FIRST (T) | ROUND TO TESLA; PRESS T TO RECORD |
| HUD | CPU · ELON | ELON (CPU) |
| Arcade | STAGE 3 / 7 CLEARED; FINAL BOSS · THE AI THAT ATE SCIENCE; ⚔ RIVAL MATCH · HARD; ENTER to continue | FIGHT 3 OF 7 DONE; The final boss. It has read every paper ever written.; Rival match! Difficulty: hard; Enter to carry on |
| Boss tagline | THE AI THAT ATE SCIENCE | Read every paper. Learned every move. |
| Ending | "…pulled the plug on THE SINGULARITY and saved every idea humanity ever had."; REAL SCIENCE:; THANKS FOR PLAYING · TRY ALL 22 ENDINGS | "…unplugged The Singularity. Science is safe, for now."; The real story:; THANKS FOR PLAYING! 22 ENDINGS TO FIND |
| Credits | "An original 3D fighting game · 22 legends · 8 arenas"; "respectful parody caricatures…" | "Our own 3D fighting game, with 22 fighters and 8 arenas"; "friendly parodies of real scientists and tech people…" (same disclaimer meaning) |
| Training panel | TRAINING · name (STYLE) / Last: … · start 7f · … / [B] Dummy: STAND · [H] Hitboxes: OFF | TRAINING: name (style) / Last move: …, starts on frame 7, … / [B] dummy does: stand  [H] hitboxes off |
| Move list | NAME — MOVE LIST; ★ NAMED COMBO … (finish it inside a 3+ hit combo for bonus meter) | NAME: MOVE LIST; ★ NAMED COMBO … (land it as part of a 3+ hit combo for extra meter) |
| Error | The 3D engine could not load. Please reinstall the game. | The 3D engine didn't start. Reinstalling the game usually fixes it. |

Character taglines (`03b_chars.js`, `tag:` only): THE CHIP KING → Sells the chips. Keeps the jacket. ·
MASTER OF LIGHTNING → Brought his own lightning · THE RELATIVE GENIUS → Hair by physics · LORD OF GRAVITY →
Discovered falling, more or less · THE CODEBREAKER → Cracked Enigma. Cracks jaws. · THE FIRST PROGRAMMER → Wrote code
before computers existed · THE RADIANT ONE → Literally glows · MASTER OF THE COSMOS → Knows how black holes leak ·
THE ROCKET MAN → Rockets go up. Usually. · THE RENAISSANCE MAN → Painter, inventor, show-off · THE ENGINE MAKER →
Built a computer out of gears · THE ADMIRAL OF CODE → Found an actual bug in the computer · THE VISIONARY → Black
turtleneck, big reveals · THE BILLIONAIRE CODER → Has updates to install · THE KERNEL HACKER → Says exactly what he
thinks · WEAVER OF THE WEB → Gave the web away for free · THE HUMAN COMPUTER → Did the NASA maths by hand · THE
WIZARD OF MENLO PARK → Over 1,000 patents. Wants more. · THE GREAT CONNECTOR → Made the first phone call · THE AI
ARCHITECT → Runs the chatbot company · THE SEARCH MASTER → Will find you · THE SOCIAL FIGHTER → Moves fast, breaks things.
Win quotes, move names and bios are unchanged.

## For the coordinator (changes in files I don't own)

1. `src/js/04_fighter.js` line ~108: `g.callout('NO STAMINA', this.idx, '#ff5050', .6)` →
   `g.callout('NO STAMINA', this.idx, THEME.accent, .6)`. Old red, not in the palette.
2. `src/js/04_fighter.js` line ~239: `g.callout('SPECIAL RECHARGING', this.idx, '#9fb0ff', .5)` →
   `g.callout('SPECIAL NOT READY', this.idx, THEME.muted, .5)`. Old periwinkle colour. The shorter text fits the callout better.

## Follow-ups (not fixed: out of scope)

- `src/js/08b_extras.js` `Arcade.next()`: the comment ends in `// the boss always fights at the black hole loadStage(G.stage);`.
  The `loadStage` call is inside the comment, so arcade fights never load their arena: they use whatever arena was last
  loaded. This was already in the baseline. The fix is to move `loadStage(G.stage);` out of the comment. I left it alone
  because it changes gameplay.
- The announcer at `clamp(60px,10vw,170px)` overflows the screen width for long text like "ROUND TO K. JOHNSON". That is
  the same size as before ("K. JOHNSON WINS ROUND" overflowed too). If you want it fixed, shrinking `#announce` to ~8vw is
  the safe change.
