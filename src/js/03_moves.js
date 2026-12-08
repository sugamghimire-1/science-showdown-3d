// ===== 03_moves.js =====
// ---------- moves ----------
// anim: [[frame, pose, easing?]]  hits: [{f0, f1, limb, dmg, lvl:'h'|'m'|'l', hs, bs, kb, launch, kd, stop, pow, r}]
// cancel: {button: moveName} allowed from frame `cw` (default first active) to end-2
const LIMB_OFS = {
  haL: [0, -.06, .01], haR: [0, -.06, .01], ftL: [0, -.04, .12], ftR: [0, -.04, .12], knR: [0, 0, .06], knL: [0, 0, .06],
  elR: [0, 0, 0], elL: [0, 0, 0], chest: [0, .12, .12], shL: [0, 0, .05],
};
const H = (o) => Object.assign({ dmg: 5, lvl: 'm', hs: 16, bs: 10, kb: 1.6, launch: 0, kd: false, stop: 5, pow: 1, r: .14 }, o);
const MOVES = {
  jab: { anim: [[0, 'guard'], [3, 'jabWind'], [6, 'jab'], [11, 'jab'], [19, 'guard']], total: 19, k: 34, lunge: [[2, 7, 1.4]],
    hits: [H({ f0: 6, f1: 9, limb: 'haL', dmg: 5, lvl: 'h', hs: 17, bs: 9, kb: .7, stop: 4, pow: .6, r: .16 })], cancel: { lp: 'cross', lk: 'kick', hp: 'upper' }, whoosh: .5 },
  cross: { anim: [[0, 'jab'], [3, 'crossWind'], [7, 'cross'], [12, 'cross'], [22, 'guard']], total: 22, k: 32, lunge: [[3, 9, 1.6]],
    hits: [H({ f0: 7, f1: 10, limb: 'haR', dmg: 7, lvl: 'h', hs: 19, bs: 10, kb: .9, stop: 5, pow: .8, r: .16 })], cancel: { lp: 'hook', lk: 'kick', hp: 'upper' }, whoosh: .7 },
  hook: { anim: [[0, 'cross'], [4, 'hookWind'], [9, 'hook'], [13, 'hook'], [26, 'guard']], total: 26, k: 30, lunge: [[3, 10, 2.4]],
    hits: [H({ f0: 9, f1: 13, limb: 'haL', dmg: 9, lvl: 'h', hs: 21, bs: 11, kb: 1.2, stop: 7, pow: 1.1, r: .2 })], cancel: { lk: 'hiKick', hp: 'upper' }, whoosh: 1 },
  kick: { anim: [[0, 'guard'], [5, 'kickWind'], [10, 'kick', 'snap'], [15, 'kick'], [28, 'guard']], total: 28, k: 30, lunge: [[4, 10, 1.3]],
    hits: [H({ f0: 10, f1: 14, limb: 'ftR', dmg: 9, lvl: 'm', hs: 21, bs: 12, kb: 1.5, stop: 7, pow: 1.1, r: .17 })], cancel: { lk: 'hiKick', hp: 'upper' }, whoosh: 1 },
  hiKick: { anim: [[0, 'kick'], [5, 'hiKickWind'], [11, 'hiKick', 'snap'], [16, 'hiKick'], [32, 'guard']], total: 32, k: 28, lunge: [[3, 10, 1.6]],
    hits: [H({ f0: 11, f1: 15, limb: 'ftR', dmg: 12, lvl: 'h', hs: 24, bs: 13, kb: 1.6, stop: 9, pow: 1.4, r: .19 })], cancel: { hp: 'upper' }, whoosh: 1.3 },
  upper: { anim: [[0, 'guard'], [6, 'upperWind'], [13, 'upper', 'snap'], [18, 'upper'], [34, 'guard']], total: 34, k: 30, lunge: [[5, 14, 2.8]], cw: 16, hitOnly: true,
    hits: [H({ f0: 10, f1: 16, limb: 'haR', dmg: 12, lvl: 'm', hs: 24, bs: 14, kb: 1.4, launch: 6.4, stop: 10, pow: 1.6, r: .23 })], cancel: { lp: 'jab', lk: 'kick' }, whoosh: 1.2 },
  knee: { anim: [[0, 'guard'], [5, 'knee', 'snap'], [12, 'knee'], [26, 'guard']], total: 26, k: 30, lunge: [[2, 10, 2.6]], cw: 12, hitOnly: true,
    hits: [H({ f0: 7, f1: 11, limb: 'knR', dmg: 11, lvl: 'm', hs: 22, bs: 12, kb: 1.2, launch: 5.4, stop: 9, pow: 1.3, r: .2 })], cancel: { lp: 'jab', lk: 'kick' }, whoosh: 1 },
  lowJab: { anim: [[0, 'crouch'], [4, 'lowJab'], [9, 'lowJab'], [17, 'crouch']], total: 17, k: 34, crouch: true,
    hits: [H({ f0: 5, f1: 8, limb: 'haL', dmg: 4, lvl: 'l', hs: 13, bs: 8, kb: 1.2, stop: 4, pow: .5 })], cancel: { lp: 'lowJab' } },
  sweep: { anim: [[0, 'crouch'], [6, 'sweep', 'snap'], [16, 'sweep'], [34, 'crouch']], total: 34, k: 28, crouch: true,
    hits: [H({ f0: 9, f1: 15, limb: 'ftR', dmg: 10, lvl: 'l', hs: 24, bs: 14, kb: 1.4, kd: true, stop: 8, pow: 1.2, r: .2 })], whoosh: 1 },
  airKick: { anim: [[0, 'jump'], [4, 'airKick', 'snap'], [40, 'airKick']], total: 40, k: 30, air: true,
    hits: [H({ f0: 5, f1: 30, limb: 'ftL', dmg: 9, lvl: 'h', hs: 20, bs: 12, kb: 2.4, stop: 7, pow: 1.1, r: .19 })], whoosh: 1 },
  airPunch: { anim: [[0, 'jump'], [3, 'airPunch', 'snap'], [40, 'airPunch']], total: 40, k: 32, air: true,
    hits: [H({ f0: 4, f1: 24, limb: 'haL', dmg: 7, lvl: 'h', hs: 18, bs: 10, kb: 2, stop: 6, pow: .9, r: .17 })], whoosh: .7 },
  // ----- Jensen -----
  gpuThrow: { anim: [[0, 'guard'], [8, 'throwWind'], [14, 'throw', 'snap'], [24, 'throw'], [36, 'guard']], total: 36, k: 26, spawn: { f: 14, type: 'gpu' }, whoosh: 1 },
  jacketRush: { anim: [[0, 'guard'], [6, 'dash'], [10, 'shoulder'], [22, 'shoulder'], [26, 'elbow', 'snap'], [34, 'elbow'], [50, 'guard']], total: 50, k: 26,
    lunge: [[6, 22, 7.5], [24, 28, 3]],
    hits: [H({ f0: 10, f1: 21, limb: 'chest', dmg: 7, lvl: 'm', hs: 26, bs: 14, kb: .4, stop: 6, pow: 1, r: .32 }),
      H({ f0: 26, f1: 31, limb: 'elR', dmg: 11, lvl: 'm', hs: 26, bs: 16, kb: 4.2, kd: true, stop: 10, pow: 1.6, r: .26 })], whoosh: 1.2, meterCost: 0 },
  // ----- Elon -----
  rocket: { anim: [[0, 'guard'], [8, 'aim'], [30, 'aim'], [38, 'guard']], total: 38, k: 24, spawn: { f: 14, type: 'rocket' } },
  flamethrower: { anim: [[0, 'guard'], [8, 'flame'], [54, 'flame'], [64, 'guard']], total: 64, k: 22, flame: [10, 52] },
  // ----- ultimates (scripted elsewhere) -----
  ult: { anim: [[0, 'guard'], [10, 'point', 'out'], [60, 'point']], total: 60, k: 18, ult: true },
};


