// ===== 03d_combos.js =====
// ---------- v4.5 move expansion: 6 new inputs per style + named combo strings ----------
// New inputs (no new buttons):  ← J · ← K · ← U (guard crusher) · ↓ U · ↓→ J · ↓→ K (motion moves)
// Named strings: land the last hit of a string as part of a combo (3+ hits) for a callout and bonus meter.
// Damage here uses the same scale as the style moves in 03c (HP_SCALE is applied when the hit lands).
// h.gb = guard-crush multiplier: blocking it costs that many times the normal stamina.
const NM = (label, anim, total, hits, extra = {}) => Object.assign({ label, anim, total, k: 30, hits: hits.map(H), whoosh: 1 }, extra);
Object.assign(MOVES, {
  // ===== STREET: fast tech combos =====
  st_backfist: NM('Spinning Backfist', [[0, 'guard'], [4, 'crossWind'], [9, 'cross', 'snap'], [13, 'cross'], [24, 'guard']], 24,
    [{ f0: 9, f1: 12, limb: 'haR', dmg: 40, lvl: 'h', hs: 22, bs: 10, kb: 1.4, stop: 7, pow: 1.1, r: .2 }], { k: 32, spin: [2, 9, 1], lunge: [[2, 9, 1.6]], cancel: { lk: 'st_roundkick', lp: 'cross' } }),
  st_roundkick: NM('Circuit Breaker', [[0, 'hook'], [4, 'hiKickWind'], [11, 'hiKick', 'snap'], [16, 'hiKick'], [32, 'guard']], 32,
    [{ f0: 11, f1: 15, limb: 'ftR', dmg: 58, lvl: 'h', hs: 26, bs: 14, kb: 3.4, kd: true, stop: 11, pow: 1.6, r: .22 }], { spin: [2, 11, 1], lunge: [[3, 10, 1.8]], ender: 'CIRCUIT BREAKER', whoosh: 1.4 }),
  st_pushkick: NM('Push Kick', [[0, 'guard'], [4, 'kickWind'], [9, 'kick', 'snap'], [14, 'kick'], [26, 'guard']], 26,
    [{ f0: 9, f1: 13, limb: 'ftR', dmg: 44, lvl: 'm', hs: 20, bs: 12, kb: 3.4, stop: 7, pow: 1.2, r: .2 }], { lunge: [[3, 9, 1.4]] }),
  st_hammer: NM('Overclock Hammer', [[0, 'guard'], [8, 'brHammerUp', 'out'], [15, 'brHammer', 'snap'], [20, 'brHammer'], [38, 'guard']], 38,
    [{ f0: 14, f1: 18, limb: 'haR', dmg: 60, lvl: 'm', hs: 26, bs: 16, kb: 1.6, stop: 11, pow: 1.5, r: .26, gb: 2.2 }], { lunge: [[6, 14, 1.8]], quake: 15, whoosh: 1.3 }),
  st_slide: NM('Data Slide', [[0, 'crouch'], [4, 'sweep', 'snap'], [18, 'sweep'], [32, 'crouch']], 32,
    [{ f0: 6, f1: 16, limb: 'ftR', dmg: 46, lvl: 'l', hs: 22, bs: 14, kb: 2, kd: true, stop: 8, pow: 1.2, r: .24 }], { crouch: true, lunge: [[3, 16, 5.5]], whoosh: 1.2 }),
  st_rush: NM('Tech Rush', [[0, 'guard'], [5, 'jab'], [10, 'cross'], [16, 'hookWind'], [20, 'hook', 'snap'], [26, 'hook'], [40, 'guard']], 40,
    [{ f0: 6, f1: 8, limb: 'haL', dmg: 18, lvl: 'h', hs: 20, bs: 8, kb: .3, stop: 4, pow: .6 }, { f0: 11, f1: 13, limb: 'haR', dmg: 20, lvl: 'h', hs: 20, bs: 8, kb: .3, stop: 4, pow: .7 },
      { f0: 20, f1: 24, limb: 'haL', dmg: 32, lvl: 'h', hs: 24, bs: 12, kb: 2.6, stop: 9, pow: 1.3, r: .2 }], { k: 32, lunge: [[2, 22, 3.2]], cancel: { hp: 'upper' } }),
  st_flash: NM('Overdrive Kick', [[0, 'crouch'], [4, 'acFlipWind'], [8, 'acFlip', 'snap'], [24, 'acFlip'], [32, 'guard']], 32,
    [{ f0: 7, f1: 14, limb: 'ftR', dmg: 58, lvl: 'm', hs: 24, bs: 15, kb: 1, launch: 6.8, stop: 10, pow: 1.6, r: .27 }], { flip: [7, 24, 1], air: true, leap: { f: 6, vy: 5.6, vx: -.6 }, whoosh: 1.5 }),

  // ===== BOXER: pressure and body blows =====
  bx_shovel: NM('Shovel Hook', [[0, 'guard'], [4, 'bxBodyWind'], [9, 'bxBody', 'back'], [13, 'bxBody'], [24, 'guard']], 24,
    [{ f0: 9, f1: 12, limb: 'haR', dmg: 40, lvl: 'm', hs: 22, bs: 11, kb: 1, stop: 7, pow: 1, r: .2 }], { k: 34, lunge: [[3, 9, 1.6]], cancel: { lp: 'bx_hook', hp: 'bx_upper' } }),
  bx_check: NM('Check Hook', [[0, 'guard'], [4, 'crossWind'], [10, 'cross', 'back'], [14, 'cross'], [26, 'guard']], 26,
    [{ f0: 10, f1: 13, limb: 'haR', dmg: 46, lvl: 'h', hs: 24, bs: 12, kb: 2.8, stop: 8, pow: 1.2, r: .2 }], { lunge: [[2, 9, 1.6], [14, 22, -1.8]] }),
  bx_bomb: NM('Haymaker Bomb', [[0, 'guard'], [9, 'brHayWind', 'out'], [16, 'bxOver', 'snap'], [21, 'bxOver'], [38, 'guard']], 38,
    [{ f0: 15, f1: 19, limb: 'haR', dmg: 70, lvl: 'm', hs: 28, bs: 16, kb: 3.4, kd: true, stop: 12, pow: 1.7, r: .26, gb: 2.4 }], { k: 26, lunge: [[7, 16, 3.2]], whoosh: 1.5 }),
  bx_duck: NM('Smash Uppercut', [[0, 'crouch'], [5, 'upperWind'], [11, 'upper', 'snap'], [17, 'upper'], [34, 'guard']], 34,
    [{ f0: 10, f1: 15, limb: 'haR', dmg: 56, lvl: 'm', hs: 24, bs: 15, kb: 1.2, launch: 6.6, stop: 10, pow: 1.6, r: .24 }], { lunge: [[4, 12, 2.4]], cw: 15, hitOnly: true, cancel: { lp: 'bx_jab' } }),
  bx_rush: NM('Flurry Rush', [[0, 'guard'], [4, 'bxJab'], [8, 'cross'], [12, 'bxJab'], [16, 'cross'], [21, 'hookWind'], [25, 'hook', 'snap'], [40, 'guard']], 40,
    [{ f0: 5, f1: 6, limb: 'haL', dmg: 12, lvl: 'h', hs: 18, bs: 7, kb: .2, stop: 3, pow: .5 }, { f0: 9, f1: 10, limb: 'haR', dmg: 12, lvl: 'h', hs: 18, bs: 7, kb: .2, stop: 3, pow: .5 },
      { f0: 13, f1: 14, limb: 'haL', dmg: 12, lvl: 'h', hs: 18, bs: 7, kb: .2, stop: 3, pow: .5 }, { f0: 17, f1: 18, limb: 'haR', dmg: 14, lvl: 'h', hs: 18, bs: 7, kb: .2, stop: 3, pow: .6 },
      { f0: 25, f1: 28, limb: 'haL', dmg: 30, lvl: 'h', hs: 24, bs: 12, kb: 2.2, stop: 9, pow: 1.3, r: .2 }], { k: 36, lunge: [[2, 24, 2.4]], cancel: { lp: 'bx_dempsey' } }),
  bx_dempsey: NM('Dempsey Roll', [[0, 'hook'], [3, 'bxBodyWind'], [10, 'hook', 'snap'], [16, 'hook'], [32, 'guard']], 32,
    [{ f0: 9, f1: 14, limb: 'haL', dmg: 62, lvl: 'h', hs: 28, bs: 15, kb: 3.6, kd: true, stop: 12, pow: 1.8, r: .24 }], { spin: [2, 10, 1], lunge: [[2, 10, 3]], ender: 'DEMPSEY ROLL', whoosh: 1.5 }),
  bx_gazelle: NM('Gazelle Punch', [[0, 'crouch'], [6, 'dash'], [10, 'upperWind'], [15, 'upper', 'snap'], [21, 'upper'], [38, 'guard']], 38,
    [{ f0: 14, f1: 19, limb: 'haR', dmg: 62, lvl: 'm', hs: 26, bs: 16, kb: 1.2, launch: 6.4, stop: 11, pow: 1.7, r: .26 }], { lunge: [[4, 15, 5.5]], whoosh: 1.4 }),

  // ===== KARATE: long-range kicks =====
  kr_backfist: NM('Spinning Fist', [[0, 'guard'], [4, 'krPunchWind'], [10, 'krPunch', 'snap'], [14, 'krPunch'], [26, 'guard']], 26,
    [{ f0: 10, f1: 13, limb: 'haR', dmg: 44, lvl: 'h', hs: 22, bs: 11, kb: 1.4, stop: 8, pow: 1.1, r: .2 }], { spin: [2, 10, 1], lunge: [[2, 10, 1.8]], cancel: { lp: 'kr_punch2' } }),
  kr_front: NM('Front Snap Kick', [[0, 'guard'], [3, 'kickWind'], [7, 'kick', 'snap'], [11, 'kick'], [22, 'guard']], 22,
    [{ f0: 7, f1: 10, limb: 'ftR', dmg: 38, lvl: 'm', hs: 20, bs: 10, kb: 1.2, stop: 6, pow: 1, r: .18 }], { k: 32, lunge: [[2, 7, 1.4]], cancel: { lk: 'kr_round' } }),
  kr_heel: NM('Falling Heel', [[0, 'guard'], [7, 'krAxeWind'], [15, 'krAxe', 'snap'], [19, 'krAxe'], [36, 'guard']], 36,
    [{ f0: 14, f1: 18, limb: 'ftR', dmg: 64, lvl: 'm', hs: 28, bs: 16, kb: 1.2, kd: true, stop: 11, pow: 1.6, r: .25, gb: 2 }], { lunge: [[4, 13, 1.6]], whoosh: 1.4 }),
  kr_lowsweep: NM('Dragon Sweep', [[0, 'crouch'], [4, 'sweep', 'snap'], [16, 'sweep'], [32, 'crouch']], 32,
    [{ f0: 8, f1: 15, limb: 'ftR', dmg: 52, lvl: 'l', hs: 24, bs: 15, kb: 1.8, kd: true, stop: 9, pow: 1.3, r: .24 }], { crouch: true, spin: [2, 15, 1], lunge: [[2, 12, 1.4]], whoosh: 1.3 }),
  kr_palm: NM('Ki Palm Strike', [[0, 'guard'], [6, 'elPalmWind'], [12, 'elPalm', 'back'], [17, 'elPalm'], [32, 'guard']], 32,
    [{ f0: 11, f1: 15, limb: 'haL', dmg: 54, lvl: 'm', hs: 24, bs: 14, kb: 4.2, stop: 10, pow: 1.5, r: .24, gb: 1.6 }], { lunge: [[5, 13, 3.6]], whoosh: 1.2, cancel: { lk: 'kr_dragon' }, cw: 12, hitOnly: true }),
  kr_dragon: NM('Dragon Tail', [[0, 'elPalm'], [4, 'krSideWind'], [14, 'krSide', 'snap'], [20, 'krSide'], [38, 'guard']], 38,
    [{ f0: 13, f1: 18, limb: 'ftR', dmg: 66, lvl: 'h', hs: 30, bs: 16, kb: 4.2, kd: true, stop: 12, pow: 1.8, r: .27 }], { spin: [3, 14, 1], lunge: [[3, 14, 2.2]], ender: 'DRAGON TAIL', whoosh: 1.6 }),
  kr_tornado: NM('Tornado Kick', [[0, 'guard'], [4, 'hiKickWind'], [10, 'hiKick', 'snap'], [24, 'hiKick'], [34, 'guard']], 34,
    [{ f0: 9, f1: 13, limb: 'ftR', dmg: 30, lvl: 'h', hs: 22, bs: 10, kb: .6, stop: 6, pow: 1, r: .24 }, { f0: 17, f1: 22, limb: 'ftR', dmg: 46, lvl: 'h', hs: 28, bs: 14, kb: 3.6, kd: true, stop: 11, pow: 1.6, r: .26 }],
    { spin: [5, 22, 2], air: true, leap: { f: 5, vy: 5, vx: 2.4 }, whoosh: 1.6 }),

  // ===== BRAWLER: slow but devastating =====
  br_elbow: NM('Crushing Elbow', [[0, 'guard'], [5, 'shoulder'], [10, 'elbow', 'snap'], [15, 'elbow'], [28, 'guard']], 28,
    [{ f0: 10, f1: 14, limb: 'elR', dmg: 50, lvl: 'h', hs: 24, bs: 13, kb: 1.6, stop: 9, pow: 1.3, r: .24 }], { lunge: [[3, 10, 2]], cancel: { lp: 'br_hay' } }),
  br_boot: NM('Big Boot', [[0, 'guard'], [6, 'kickWind'], [12, 'kick', 'snap'], [17, 'kick'], [32, 'guard']], 32,
    [{ f0: 12, f1: 16, limb: 'ftR', dmg: 58, lvl: 'm', hs: 24, bs: 14, kb: 3.8, stop: 10, pow: 1.5, r: .24 }], { lunge: [[4, 12, 2.2]], whoosh: 1.3 }),
  br_slam: NM('Double Axe Slam', [[0, 'guard'], [11, 'brHammerUp', 'out'], [18, 'brHammer', 'snap'], [24, 'brHammer'], [44, 'guard']], 44,
    [{ f0: 17, f1: 22, limb: 'haR', dmg: 82, lvl: 'm', hs: 30, bs: 18, kb: 1.4, kd: true, stop: 14, pow: 1.9, r: .32, gb: 2.6 }], { lunge: [[8, 17, 2]], quake: 18, whoosh: 1.6 }),
  br_lowlariat: NM('Low Lariat', [[0, 'crouch'], [6, 'sweep', 'snap'], [18, 'sweep'], [36, 'crouch']], 36,
    [{ f0: 9, f1: 16, limb: 'ftR', dmg: 56, lvl: 'l', hs: 26, bs: 16, kb: 2, kd: true, stop: 10, pow: 1.4, r: .26 }], { crouch: true, spin: [3, 16, 1], whoosh: 1.4 }),
  br_charge: NM('Bull Charge', [[0, 'guard'], [5, 'dash'], [10, 'shoulder', 'snap'], [24, 'shoulder'], [40, 'guard']], 40,
    [{ f0: 10, f1: 23, limb: 'chest', dmg: 66, lvl: 'm', hs: 28, bs: 16, kb: 4.2, kd: true, stop: 12, pow: 1.8, r: .34 }], { k: 26, armor: [2, 14], lunge: [[4, 22, 8]], whoosh: 1.5 }),
  br_lariat: NM('Spinning Lariat', [[0, 'guard'], [5, 'crossWind'], [10, 'cross', 'snap'], [26, 'cross'], [40, 'guard']], 40,
    [{ f0: 11, f1: 15, limb: 'haR', dmg: 36, lvl: 'h', hs: 22, bs: 12, kb: .6, stop: 6, pow: 1.1, r: .3 }, { f0: 20, f1: 25, limb: 'haR', dmg: 50, lvl: 'h', hs: 28, bs: 15, kb: 3.6, kd: true, stop: 11, pow: 1.7, r: .3 }],
    { spin: [6, 26, 2], lunge: [[6, 24, 1.6]], whoosh: 1.6, cancel: { hp: 'br_wreck' } }),
  br_wreck: NM('Wrecking Ball', [[0, 'cross'], [6, 'brHammerUp', 'out'], [13, 'brHammer', 'snap'], [18, 'brHammer'], [40, 'guard']], 40,
    [{ f0: 12, f1: 17, limb: 'haR', dmg: 74, lvl: 'm', hs: 30, bs: 17, kb: 1, launch: 6.2, stop: 14, pow: 1.9, r: .32 }], { quake: 13, lunge: [[4, 12, 1.6]], ender: 'WRECKING BALL', whoosh: 1.6 }),

  // ===== ELEGANT: flowing palm strikes =====
  el_fan: NM('Reverse Fan', [[0, 'guard'], [4, 'elPalmWind'], [9, 'elPalm', 'snap'], [13, 'elPalm'], [24, 'guard']], 24,
    [{ f0: 9, f1: 12, limb: 'haL', dmg: 40, lvl: 'h', hs: 22, bs: 10, kb: 1.2, stop: 7, pow: 1.1, r: .22 }], { k: 34, spin: [2, 9, 1], lunge: [[2, 9, 1.6]], cancel: { lk: 'el_heel' } }),
  el_heel: NM('Heel Hook', [[0, 'elBack'], [4, 'elCrescentWind'], [10, 'elCrescent', 'snap'], [15, 'elCrescent'], [28, 'guard']], 28,
    [{ f0: 10, f1: 14, limb: 'ftR', dmg: 48, lvl: 'h', hs: 24, bs: 12, kb: 1.4, stop: 8, pow: 1.3, r: .22 }], { spin: [2, 10, 1], lunge: [[2, 10, 1.6]], cancel: { hp: 'el_lotus' } }),
  el_lotus: NM('Lotus Blossom', [[0, 'elCrescent'], [5, 'elRiseWind'], [11, 'elRise', 'back'], [17, 'elRise'], [36, 'guard']], 36,
    [{ f0: 9, f1: 15, limb: 'haL', dmg: 62, lvl: 'm', hs: 26, bs: 15, kb: 1.2, launch: 7, stop: 12, pow: 1.8, r: .28 }], { spin: [3, 11, 1], lunge: [[3, 12, 2.6]], ender: 'LOTUS BLOSSOM', whoosh: 1.5 }),
  el_kick: NM('Silk Push', [[0, 'guard'], [4, 'kickWind'], [9, 'kick', 'snap'], [13, 'kick'], [26, 'guard']], 26,
    [{ f0: 9, f1: 12, limb: 'ftR', dmg: 42, lvl: 'm', hs: 20, bs: 12, kb: 3.2, stop: 7, pow: 1.2, r: .2 }], { lunge: [[3, 9, 1.4]] }),
  el_drop: NM('Falling Crescent', [[0, 'guard'], [7, 'krAxeWind'], [14, 'krAxe', 'snap'], [18, 'krAxe'], [34, 'guard']], 34,
    [{ f0: 13, f1: 17, limb: 'ftR', dmg: 60, lvl: 'm', hs: 26, bs: 15, kb: 1.4, kd: true, stop: 11, pow: 1.5, r: .24, gb: 1.9 }], { lunge: [[4, 13, 1.6]], whoosh: 1.4 }),
  el_sweep: NM('Floating Sweep', [[0, 'crouch'], [4, 'sweep', 'snap'], [16, 'sweep'], [30, 'crouch']], 30,
    [{ f0: 7, f1: 14, limb: 'ftR', dmg: 46, lvl: 'l', hs: 22, bs: 14, kb: 1.6, kd: true, stop: 8, pow: 1.2, r: .24 }], { crouch: true, spin: [2, 14, 1], whoosh: 1.2 }),
  el_flurry: NM('Hundred Palms', [[0, 'guard'], [3, 'elPalm'], [7, 'elPalm2'], [11, 'elPalm'], [15, 'elPalm2'], [20, 'elPalmWind'], [24, 'elPalm', 'back'], [38, 'guard']], 38,
    [{ f0: 4, f1: 5, limb: 'haL', dmg: 10, lvl: 'h', hs: 18, bs: 7, kb: .2, stop: 3, pow: .5 }, { f0: 8, f1: 9, limb: 'haR', dmg: 10, lvl: 'm', hs: 18, bs: 7, kb: .2, stop: 3, pow: .5 },
      { f0: 12, f1: 13, limb: 'haL', dmg: 10, lvl: 'h', hs: 18, bs: 7, kb: .2, stop: 3, pow: .5 }, { f0: 16, f1: 17, limb: 'haR', dmg: 12, lvl: 'm', hs: 18, bs: 7, kb: .2, stop: 3, pow: .5 },
      { f0: 24, f1: 27, limb: 'haL', dmg: 30, lvl: 'm', hs: 24, bs: 12, kb: 3.2, stop: 9, pow: 1.4, r: .22 }], { k: 36, lunge: [[2, 24, 2]] }),
  el_phoenix: NM('Rising Phoenix', [[0, 'crouch'], [4, 'elCrescentWind'], [9, 'elCrescent', 'snap'], [24, 'elCrescent'], [32, 'guard']], 32,
    [{ f0: 8, f1: 15, limb: 'ftR', dmg: 56, lvl: 'm', hs: 24, bs: 15, kb: 1, launch: 6.8, stop: 10, pow: 1.6, r: .26 }], { flip: [7, 24, 1], air: true, leap: { f: 6, vy: 5.4, vx: -.4 }, whoosh: 1.5 }),

  // ===== ACROBAT: flips, spins and mix-ups =====
  ac_spinfist: NM('Whirl Fist', [[0, 'guard'], [4, 'crossWind'], [9, 'cross', 'snap'], [13, 'cross'], [24, 'guard']], 24,
    [{ f0: 9, f1: 12, limb: 'haR', dmg: 38, lvl: 'h', hs: 22, bs: 10, kb: 1.2, stop: 7, pow: 1, r: .2 }], { k: 34, spin: [2, 9, 1], lunge: [[2, 9, 2]], cancel: { lk: 'ac_scorpion' } }),
  ac_scorpion: NM('Scorpion Kick', [[0, 'hook'], [4, 'hiKickWind'], [11, 'hiKick', 'snap'], [16, 'hiKick'], [30, 'guard']], 30,
    [{ f0: 11, f1: 15, limb: 'ftR', dmg: 50, lvl: 'h', hs: 24, bs: 13, kb: 1.6, stop: 9, pow: 1.4, r: .22 }], { spin: [2, 11, 1], lunge: [[2, 10, 1.6]], cancel: { lk: 'ac_cyclone' } }),
  ac_cyclone: NM('Cyclone Flip', [[0, 'hiKick'], [4, 'acFlipWind'], [9, 'acFlip', 'snap'], [24, 'acFlip'], [34, 'guard']], 34,
    [{ f0: 9, f1: 15, limb: 'ftR', dmg: 60, lvl: 'm', hs: 26, bs: 15, kb: 1, launch: 7, stop: 12, pow: 1.8, r: .27 }], { flip: [8, 24, 1], air: true, leap: { f: 7, vy: 5.4, vx: -1 }, ender: 'CYCLONE', whoosh: 1.6 }),
  ac_springkick: NM('Spring Kick', [[0, 'guard'], [4, 'kickWind'], [8, 'kick', 'snap'], [12, 'kick'], [24, 'guard']], 24,
    [{ f0: 8, f1: 11, limb: 'ftR', dmg: 40, lvl: 'm', hs: 20, bs: 11, kb: 2.6, stop: 7, pow: 1.1, r: .2 }], { k: 34, lunge: [[2, 8, 1.6]] }),
  ac_moon: NM('Moonsault Slam', [[0, 'guard'], [5, 'acFlipWind'], [10, 'acFlip', 'snap'], [30, 'acFlip'], [40, 'guard']], 40,
    [{ f0: 18, f1: 30, limb: 'chest', dmg: 64, lvl: 'm', hs: 28, bs: 16, kb: 2, kd: true, stop: 12, pow: 1.7, r: .34, gb: 2 }], { flip: [8, 28, 1], air: true, leap: { f: 7, vy: 6, vx: 2.6 }, whoosh: 1.5 }),
  ac_breaker: NM('Breaker Sweep', [[0, 'crouch'], [4, 'sweep', 'snap'], [24, 'sweep'], [36, 'crouch']], 36,
    [{ f0: 6, f1: 11, limb: 'ftR', dmg: 28, lvl: 'l', hs: 20, bs: 12, kb: .4, stop: 5, pow: .9, r: .24 }, { f0: 16, f1: 22, limb: 'ftL', dmg: 40, lvl: 'l', hs: 24, bs: 15, kb: 1.8, kd: true, stop: 9, pow: 1.3, r: .24 }],
    { crouch: true, spin: [3, 23, 2], whoosh: 1.4 }),
  ac_rush: NM('Handspring Elbow', [[0, 'guard'], [4, 'acCart'], [18, 'shoulder'], [22, 'elbow', 'snap'], [28, 'elbow'], [42, 'guard']], 42,
    [{ f0: 22, f1: 27, limb: 'elR', dmg: 54, lvl: 'm', hs: 26, bs: 15, kb: 3.4, kd: true, stop: 11, pow: 1.6, r: .26 }], { roll: [4, 18, 1], lunge: [[4, 26, 4.2]], whoosh: 1.5 }),
  ac_corkscrew: NM('Corkscrew Kick', [[0, 'guard'], [4, 'hiKickWind'], [10, 'hiKick', 'snap'], [26, 'hiKick'], [36, 'guard']], 36,
    [{ f0: 12, f1: 22, limb: 'ftR', dmg: 62, lvl: 'h', hs: 28, bs: 15, kb: 3.8, kd: true, stop: 12, pow: 1.7, r: .26 }], { spin: [5, 24, 2], air: true, leap: { f: 5, vy: 4.8, vx: 3 }, whoosh: 1.6 }),
});
// new inputs per style: b = back, d = down, q = quarter-circle forward (↓ then →)
const STYLE_MS2 = {
  street: { blp: 'st_backfist', blk: 'st_pushkick', bhp: 'st_hammer', dhp: 'st_slide', qlp: 'st_rush', qlk: 'st_flash' },
  boxer: { blp: 'bx_shovel', blk: 'bx_check', bhp: 'bx_bomb', dhp: 'bx_duck', qlp: 'bx_rush', qlk: 'bx_gazelle' },
  karate: { blp: 'kr_backfist', blk: 'kr_front', bhp: 'kr_heel', dhp: 'kr_lowsweep', qlp: 'kr_palm', qlk: 'kr_tornado' },
  brawler: { blp: 'br_elbow', blk: 'br_boot', bhp: 'br_slam', dhp: 'br_lowlariat', qlp: 'br_charge', qlk: 'br_lariat' },
  elegant: { blp: 'el_fan', blk: 'el_kick', bhp: 'el_drop', dhp: 'el_sweep', qlp: 'el_flurry', qlk: 'el_phoenix' },
  acrobat: { blp: 'ac_spinfist', blk: 'ac_springkick', bhp: 'ac_moon', dhp: 'ac_breaker', qlp: 'ac_rush', qlk: 'ac_corkscrew' },
};
for (const s in STYLE_MS2) Object.assign(STYLE_MS[s], STYLE_MS2[s]);
// named strings, shown in the move list (inputs use the in-game button letters)
const NAMED_STRINGS = {
  street: [['← J, K', 'CIRCUIT BREAKER']], boxer: [['↓→ J, J', 'DEMPSEY ROLL']], karate: [['↓→ J, K', 'DRAGON TAIL']],
  brawler: [['↓→ K, U', 'WRECKING BALL']], elegant: [['← J, K, U', 'LOTUS BLOSSOM']], acrobat: [['← J, K, K', 'CYCLONE']],
};

