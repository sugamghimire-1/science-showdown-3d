// ===== 03c_styles.js =====
// ---------- fighting styles (stances, Tekken-style 4-phase moves) + signature skills ----------
// Every move: anticipation (wind) -> strike ('back'/'snap' easing = overshoot) -> follow-through hold -> recovery into stance.
LIMB_OFS.head = [0, .14, .09];
const bx = (o) => P(o, SP.bxGuard), kr = (o) => P(o, SP.krGuard), br = (o) => P(o, SP.brGuard), el = (o) => P(o, SP.elGuard), ac = (o) => P(o, SP.acGuard);
const SP = {};
// --- BOXER: tight peek-a-boo, bouncing ---
SP.bxGuard = P({ hy: -.11, hips: [.08, -.4, 0], spine: [.1, .1, 0], chest: [.12, .15, 0], neck: [.05, .05, 0], head: [.15, .05, 0], shL: [-.4, 0, -.08], elL: [-2.55, 0, 0], haL: [.2, 0, 0], shR: [-.32, 0, .08], elR: [-2.6, 0, 0], haR: [.2, 0, 0], fl: [.08, .22, 0], fr: [-.12, -.24, 0] });
SP.bxGuardB = bx({ hy: -.15, chest: [.17, .15, 0], head: [.2, .05, 0] });
SP.bxJab = bx({ hips: [0, -.6, 0], chest: [.08, -.05, 0], shL: [-1.55, 0, -.2], elL: [-.05, 0, 0], haL: [0, 0, 0], hz: .05, fl: [.08, .28, 0] });
SP.bxBodyWind = bx({ hy: -.22, hips: [.15, -.5, 0], chest: [.2, -.25, 0], shL: [-.6, 0, .4], elL: [-1.8, 0, 0] });
SP.bxBody = bx({ hy: -.25, hips: [.2, -.1, 0], spine: [.2, .35, 0], chest: [.2, .45, 0], shL: [-1.1, 0, .6], elL: [-1.4, 0, 0], head: [.1, -.3, 0], hz: .06 });
SP.bxOverWind = bx({ chest: [-.1, .45, 0], shR: [.3, 0, .7], elR: [-1.9, 0, 0], hy: -.08 });
SP.bxOver = bx({ hips: [.1, .2, 0], spine: [.2, .3, 0], chest: [.25, .4, 0], shR: [-2.1, 0, -.2], elR: [-.5, 0, 0], head: [.1, -.3, 0], hz: .12, hy: -.12, fr: [-.09, -.15, 0] });
SP.bxLowWind = bx({ hips: [0, -.2, 0], thR: [-.3, 0, -.4], knR: [1.2, 0, 0], fr: null });
SP.bxLowKick = bx({ hips: [0, .35, -.1], chest: [.05, -.2, .1], thR: [-.9, 0, -.15], knR: [.3, 0, 0], ftR: [.3, 0, 0], fr: null, hy: -.08 });
// --- KARATE: deep front stance, lead hand open ---
SP.krGuard = P({ hy: -.15, hips: [0, -.75, 0], spine: [.02, .2, 0], chest: [0, .35, 0], head: [0, .2, 0], shL: [-1.15, 0, -.15], elL: [-.55, 0, 0], haL: [-.3, 0, 0], shR: [.1, 0, .3], elR: [-1.9, 0, 0], fl: [.08, .34, 0], fr: [-.12, -.34, 0], hand: [1, 0] });
SP.krGuardB = kr({ hy: -.17, chest: [.03, .35, 0] });
SP.krPunchWind = kr({ chest: [0, .55, 0], shR: [.3, 0, .35], elR: [-2.0, 0, 0] });
SP.krPunch = kr({ hips: [0, -.1, 0], spine: [.05, .1, 0], chest: [.05, 0, 0], shR: [-1.6, 0, .05], elR: [-.03, 0, 0], shL: [.1, 0, -.3], elL: [-1.9, 0, 0], head: [0, -.1, 0], hz: .08, hand: [0, 0] });
SP.krSideWind = kr({ hips: [0, .6, 0], thR: [-1.4, 0, -.2], knR: [2.3, 0, 0], ftR: [.8, 0, 0], fr: null, chest: [.1, -.3, 0], hy: -.08 });
SP.krSide = kr({ hips: [-.12, .4, -.22], spine: [.1, -.15, .12], chest: [.12, -.25, .12], thR: [-1.6, 0, -.15], knR: [.04, 0, 0], ftR: [1.0, 0, 0], fr: null, hy: -.06, hz: .08, shR: [.4, 0, .5], elR: [-1.2, 0, 0], shL: [-.7, 0, -.5], elL: [-1.6, 0, 0], head: [.05, -.35, 0] });
SP.krAxeWind = kr({ thR: [-2.4, 0, -.3], knR: [.3, 0, 0], fr: null, hips: [-.2, .2, 0], chest: [-.1, 0, 0], hy: -.03 });
SP.krAxe = kr({ thR: [-1.1, 0, -.1], knR: [.05, 0, 0], ftR: [.4, 0, 0], fr: null, hips: [.2, .2, 0], chest: [.25, 0, 0], hy: -.15, hz: .1 });
// --- BRAWLER: wide, heavy, shoulders forward ---
SP.brGuard = P({ hy: -.12, hips: [.15, -.3, 0], spine: [.2, .1, 0], chest: [.25, .15, 0], head: [.2, .05, 0], shL: [-.55, 0, .45], elL: [-1.5, 0, 0], shR: [-.55, 0, -.45], elR: [-1.5, 0, 0], fl: [.16, .22, 0], fr: [-.18, -.2, 0] });
SP.brGuardB = br({ hy: -.15, chest: [.3, .15, 0] });
SP.brHayWind = br({ chest: [.1, .7, 0], spine: [.1, .4, 0], hips: [.1, .1, 0], shR: [.2, 0, -1.4], elR: [-.8, 0, 0], head: [.1, -.2, 0], hy: -.15 });
SP.brHay = br({ hips: [.1, -.8, 0], spine: [.15, -.3, 0], chest: [.15, -.5, 0], shR: [-1.4, 0, .4], elR: [-.6, 0, 0], head: [.1, .5, 0], hz: .12, hy: -.13, fl: [.12, .34, 0] });
SP.brStompWind = br({ thL: [-1.6, 0, 0], knL: [2.2, 0, 0], fl: null, chest: [-.15, 0, 0], hy: -.05 });
SP.brStomp = br({ thL: [-1.45, 0, 0], knL: [.1, 0, 0], ftL: [.9, 0, 0], fl: null, chest: [-.25, 0, 0], spine: [-.1, 0, 0], hy: -.05, hz: -.04 });
SP.brHammerUp = br({ hy: 0, chest: [-.25, .1, 0], spine: [-.15, 0, 0], shL: [-2.9, 0, -.3], elL: [-.5, 0, 0], shR: [-2.9, 0, .3], elR: [-.5, 0, 0], head: [-.3, 0, 0] });
SP.brHammer = br({ hy: -.3, hips: [.35, 0, 0], spine: [.35, 0, 0], chest: [.3, 0, 0], shL: [-1.3, 0, -.25], elL: [-.1, 0, 0], shR: [-1.3, 0, .25], elR: [-.1, 0, 0], head: [.2, 0, 0], hz: .12, fl: [.12, .32, 0] });
SP.brHeadWind = br({ chest: [-.3, 0, 0], spine: [-.2, 0, 0], head: [-.4, 0, 0], hy: -.08 });
SP.brHead = br({ chest: [.4, 0, 0], spine: [.3, 0, 0], head: [.4, 0, 0], neck: [.2, 0, 0], hz: .14, hy: -.16, fl: [.12, .34, 0] });
// --- ELEGANT: upright, palm forward ---
SP.elGuard = P({ hy: -.05, hips: [0, -.65, 0], spine: [0, .2, 0], chest: [-.02, .38, 0], head: [0, .08, 0], shL: [-1.25, 0, -.12], elL: [-.85, 0, 0], haL: [-.7, 0, 0], shR: [-.45, 0, .25], elR: [-2.05, 0, 0], haR: [-.5, 0, 0], fl: [.07, .28, 0], fr: [-.1, -.26, 0], hand: [1, 1] });
SP.elGuardB = el({ hy: -.065, chest: [.02, .38, 0], shL: [-1.2, 0, -.12] });
SP.elPalmWind = el({ shL: [-.7, 0, -.1], elL: [-1.9, 0, 0], chest: [0, .55, 0] });
SP.elPalm = el({ hips: [0, -.8, 0], chest: [.02, .05, 0], shL: [-1.55, 0, -.15], elL: [-.05, 0, 0], haL: [-1.2, 0, 0], hz: .06, fl: [.08, .32, 0] });
SP.elPalm2 = el({ hips: [0, 0, 0], chest: [.03, .35, 0], shR: [-1.55, 0, .15], elR: [-.05, 0, 0], haR: [-1.2, 0, 0], shL: [-.5, 0, -.3], elL: [-2, 0, 0], hz: .08 });
SP.elBackWind = el({ chest: [0, -.4, 0], shL: [-.9, 0, .9], elL: [-1.8, 0, 0] });
SP.elBack = el({ hips: [0, .3, 0], chest: [0, .8, 0], shL: [-1.4, 0, 1.1], elL: [-.3, 0, 0], head: [0, -.5, 0], hand: [0, 1] });
SP.elCrescentWind = el({ thR: [-1.0, 0, -.8], knR: [.6, 0, 0], fr: null, hy: -.03 });
SP.elCrescent = el({ hips: [-.15, .5, -.3], thR: [-1.9, 0, .2], knR: [.05, 0, 0], ftR: [.5, 0, 0], fr: null, chest: [.1, -.2, .15], hy: -.02, shL: [-1, 0, -.8], elL: [-.6, 0, 0] });
SP.elRiseWind = el({ hy: -.25, hips: [.2, -.5, 0], chest: [.25, .2, 0], shL: [-.2, 0, -.2], elL: [-1.4, 0, 0], haL: [-1, 0, 0] });
SP.elRise = el({ hy: .0, hips: [-.08, -.55, 0], chest: [-.12, .05, 0], shL: [-1.78, 0, -.15], elL: [-.35, 0, 0], haL: [-1.2, 0, 0], head: [-.15, .1, 0], hz: .12, fl: [.08, .34, .02] });
// --- ACROBAT: low, springy ---
SP.acGuard = P({ hy: -.22, hips: [.2, -.4, 0], spine: [.15, .2, 0], chest: [.15, .2, 0], head: [-.05, .05, 0], shL: [-.6, 0, .3], elL: [-1.3, 0, 0], shR: [-.45, 0, -.35], elR: [-1.45, 0, 0], fl: [.12, .3, 0], fr: [-.14, -.3, 0], hand: [.6, .6] });
SP.acGuardB = ac({ hy: -.27, chest: [.2, .2, 0] });
SP.acCart = { shL: [-.1, 0, 2.9], shR: [-.1, 0, -2.9], thL: [0, 0, .9], thR: [0, 0, -.9], hand: [1, 1] };
SP.acFlipWind = ac({ hy: -.35, hips: [.3, 0, 0], chest: [.3, 0, 0], shL: [.5, 0, .2], elL: [-.5, 0, 0], shR: [.5, 0, -.2], elR: [-.5, 0, 0], fl: [.1, .1, 0], fr: [-.1, -.05, 0] });
SP.acFlip = ac({ hips: [-.3, 0, 0], thR: [-2.6, 0, 0], knR: [.1, 0, 0], thL: [-.3, 0, 0], knL: [1.4, 0, 0], fl: null, fr: null, shL: [-2.8, 0, .3], shR: [-2.8, 0, -.3], elL: [-.2, 0, 0], elR: [-.2, 0, 0], hy: .05, hand: [1, 1] });
// --- shared extras ---
SP.sidestep = P({ hy: -.14, hips: [.12, -.3, 0], spine: [.1, .1, 0], chest: [.12, .25, 0], shL: [-.7, 0, -.2], elL: [-2.2, 0, 0], shR: [-.5, 0, .3], elR: [-2.4, 0, 0], fl: [.1, .14, 0], fr: [-.12, -.18, 0] });
SP.guardBreak = P({ hy: -.04, chest: [-.35, 0, 0], spine: [-.15, 0, 0], head: [-.45, 0, 0], shL: [-.4, 0, 1.4], elL: [-.3, 0, 0], shR: [-.4, 0, -1.4], elR: [-.3, 0, 0], hand: [1, 1], hz: -.05 });
SP.stagger = P({ hy: -.08, chest: [-.25, .3, 0], head: [-.3, .2, 0], shL: [-.2, 0, .7], elL: [-.8, 0, 0], shR: [.1, 0, -.4], elR: [-.9, 0, 0], hand: [.8, .8], hz: -.06 });
SP.grabReach = P({ hips: [0, -.3, 0], chest: [.15, 0, 0], shL: [-1.45, 0, -.25], elL: [-.3, 0, 0], shR: [-1.45, 0, .25], elR: [-.3, 0, 0], hand: [1, 1], hz: .1, fl: [.08, .3, 0] });
SP.grabHold = P({ hy: -.1, chest: [.05, 0, 0], shL: [-1.2, 0, -.15], elL: [-1.0, 0, 0], shR: [-1.2, 0, .15], elR: [-1.0, 0, 0], hand: [.3, .3], hz: .06 });
SP.grabToss = P({ hy: -.2, hips: [-.3, 1.2, 0], spine: [-.2, .4, 0], chest: [-.25, .6, 0], shL: [-2.6, 0, .4], elL: [-.4, 0, 0], shR: [-2.6, 0, -.4], elR: [-.4, 0, 0], hand: [1, 1], head: [-.2, .3, 0] });
SP.channel = P({ hy: -.08, chest: [-.1, .2, 0], shL: [-1.3, 0, -.4], elL: [-.3, 0, 0], shR: [-1.3, 0, .4], elR: [-.3, 0, 0], haL: [-1, 0, 0], haR: [-1, 0, 0], hand: [1, 1] });
for (const k in SP) POSES[k] = compilePose(SP[k]);

const STYLE_ALIAS = {
  street: {}, boxer: { guard: 'bxGuard', guardBreath: 'bxGuardB' }, karate: { guard: 'krGuard', guardBreath: 'krGuardB' },
  brawler: { guard: 'brGuard', guardBreath: 'brGuardB' }, elegant: { guard: 'elGuard', guardBreath: 'elGuardB' }, acrobat: { guard: 'acGuard', guardBreath: 'acGuardB' },
};
const STYLE_BOB = { street: [2.6, 1], boxer: [5.2, 2.2], karate: [1.6, .6], brawler: [2, 1.2], elegant: [1.8, .7], acrobat: [4, 1.8] };
const STYLE_MS = {
  street: { lp: 'jab', lk: 'kick', hp: 'upper', flp: 'cross', flk: 'knee', dlp: 'lowJab', dlk: 'sweep' },
  boxer: { lp: 'bx_jab', lk: 'bx_lowkick', hp: 'bx_upper', flp: 'bx_over', flk: 'knee', dlp: 'bx_body', dlk: 'sweep' },
  karate: { lp: 'kr_punch', lk: 'kr_side', hp: 'kr_knee', flp: 'kr_punch', flk: 'kr_axe', dlp: 'lowJab', dlk: 'sweep' },
  brawler: { lp: 'br_hay', lk: 'br_stomp', hp: 'br_hammer', flp: 'br_shoulder', flk: 'knee', dlp: 'lowJab', dlk: 'sweep' },
  elegant: { lp: 'el_palm', lk: 'el_crescent', hp: 'el_rise', flp: 'el_lunge', flk: 'knee', dlp: 'lowJab', dlk: 'sweep' },
  acrobat: { lp: 'jab', lk: 'ac_cart', hp: 'ac_flip', flp: 'cross', flk: 'ac_heel', dlp: 'lowJab', dlk: 'sweep' },
};
const STYLE_INFO = {
  street: { name: 'STREET', desc: 'Fast tech combos', stats: [3, 4, 3, 2] },
  boxer: { name: 'BOXER', desc: 'Punch pressure & body blows', stats: [4, 4, 2, 2] },
  karate: { name: 'KARATE', desc: 'Long-range kicks', stats: [3, 3, 5, 3] },
  brawler: { name: 'BRAWLER', desc: 'Slow but devastating', stats: [5, 2, 3, 2] },
  elegant: { name: 'ELEGANT', desc: 'Flowing palm strikes', stats: [3, 4, 3, 3] },
  acrobat: { name: 'ACROBAT', desc: 'Flips, spins & mix-ups', stats: [3, 5, 3, 5] },
};
// helper: one-hit move
const M1 = (anim, total, hit, extra = {}) => Object.assign({ anim, total, k: 30, hits: [H(hit)], whoosh: 1 }, extra);
Object.assign(MOVES, {
  // BOXER
  bx_jab: M1([[0, 'guard'], [3, 'jabWind'], [6, 'bxJab', 'back'], [10, 'bxJab'], [17, 'guard']], 17, { f0: 6, f1: 9, limb: 'haL', dmg: 24, lvl: 'h', hs: 18, bs: 9, kb: .6, stop: 4, pow: .6, r: .16 }, { k: 36, lunge: [[2, 6, 1.6]], cancel: { lp: 'bx_cross', hp: 'bx_upper', lk: 'bx_lowkick' }, whoosh: .5 }),
  bx_cross: M1([[0, 'bxJab'], [3, 'crossWind'], [7, 'cross', 'back'], [11, 'cross'], [21, 'guard']], 21, { f0: 7, f1: 10, limb: 'haR', dmg: 36, lvl: 'h', hs: 20, bs: 10, kb: .8, stop: 5, pow: .8, r: .17 }, { k: 34, lunge: [[3, 9, 1.8]], cancel: { lp: 'bx_hook', hp: 'bx_upper' }, whoosh: .7 }),
  bx_hook: M1([[0, 'cross'], [4, 'hookWind'], [9, 'hook', 'back'], [13, 'hook'], [24, 'guard']], 24, { f0: 9, f1: 13, limb: 'haL', dmg: 44, lvl: 'h', hs: 22, bs: 11, kb: 1, stop: 7, pow: 1.1, r: .2 }, { lunge: [[3, 10, 2.2]], cancel: { lp: 'bx_body', hp: 'bx_upper' } }),
  bx_body: M1([[0, 'hook'], [5, 'bxBodyWind'], [10, 'bxBody', 'back'], [14, 'bxBody'], [26, 'guard']], 26, { f0: 10, f1: 14, limb: 'haL', dmg: 52, lvl: 'm', hs: 26, bs: 12, kb: 1.6, stop: 9, pow: 1.3, r: .22 }, { lunge: [[4, 10, 1.6]], cancel: { hp: 'bx_upper' } }),
  bx_over: M1([[0, 'guard'], [7, 'bxOverWind'], [14, 'bxOver', 'back'], [18, 'bxOver'], [32, 'guard']], 32, { f0: 12, f1: 17, limb: 'haR', dmg: 62, lvl: 'h', hs: 26, bs: 14, kb: 2.4, stop: 10, pow: 1.5, r: .25 }, { lunge: [[5, 14, 3.8]], whoosh: 1.3 }),
  bx_lowkick: M1([[0, 'guard'], [5, 'bxLowWind'], [10, 'bxLowKick', 'snap'], [14, 'bxLowKick'], [26, 'guard']], 26, { f0: 10, f1: 14, limb: 'ftR', dmg: 40, lvl: 'l', hs: 22, bs: 12, kb: 1.2, stop: 6, pow: 1, r: .2 }, { lunge: [[3, 9, 1.2]], cancel: { lk: 'kick' } }),
  bx_upper: M1([[0, 'guard'], [4, 'upperWind'], [10, 'upper', 'back'], [16, 'upper'], [34, 'guard']], 34, { f0: 9, f1: 15, limb: 'haR', dmg: 66, lvl: 'm', hs: 24, bs: 14, kb: 1.4, launch: 6.4, stop: 10, pow: 1.6, r: .23 }, { lunge: [[4, 12, 2.8]], cw: 15, hitOnly: true, cancel: { lp: 'bx_jab', lk: 'kick' } }),
  // KARATE
  kr_punch: M1([[0, 'guard'], [4, 'krPunchWind'], [8, 'krPunch', 'back'], [12, 'krPunch'], [22, 'guard']], 22, { f0: 8, f1: 11, limb: 'haR', dmg: 38, lvl: 'm', hs: 20, bs: 10, kb: 1, stop: 6, pow: .9, r: .17 }, { k: 34, lunge: [[3, 9, 2.2]], cancel: { lk: 'kr_round', lp: 'kr_punch2', hp: 'kr_knee' } }),
  kr_punch2: M1([[0, 'krPunch'], [3, 'jabWind'], [6, 'jab', 'back'], [10, 'jab'], [18, 'guard']], 18, { f0: 6, f1: 9, limb: 'haL', dmg: 26, lvl: 'h', hs: 18, bs: 9, kb: .6, stop: 4, pow: .6, r: .16 }, { k: 34, lunge: [[2, 6, 1.6]], cancel: { lk: 'kr_round' }, whoosh: .5 }),
  kr_side: M1([[0, 'guard'], [6, 'krSideWind'], [12, 'krSide', 'snap'], [17, 'krSide'], [32, 'guard']], 32, { f0: 11, f1: 17, limb: 'ftR', dmg: 52, lvl: 'm', hs: 22, bs: 12, kb: 2.6, stop: 8, pow: 1.2, r: .24 }, { k: 30, lunge: [[4, 12, 2.4]], cancel: { lk: 'kr_round' } }),
  kr_round: M1([[0, 'guard'], [5, 'hiKickWind'], [11, 'hiKick', 'snap'], [16, 'hiKick'], [30, 'guard']], 30, { f0: 11, f1: 15, limb: 'ftR', dmg: 58, lvl: 'h', hs: 24, bs: 13, kb: 1.6, stop: 9, pow: 1.4, r: .2 }, { k: 28, lunge: [[3, 10, 1.6]], cancel: { lk: 'kr_spin' }, whoosh: 1.3 }),
  kr_spin: M1([[0, 'hiKick'], [4, 'krSideWind'], [16, 'krSide', 'snap'], [22, 'krSide'], [40, 'guard']], 40, { f0: 15, f1: 20, limb: 'ftR', dmg: 70, lvl: 'h', hs: 30, bs: 16, kb: 4, kd: true, stop: 12, pow: 1.7, r: .26 }, { k: 30, spin: [4, 16, 1], lunge: [[4, 16, 1.8]], whoosh: 1.5 }),
  kr_knee: M1([[0, 'guard'], [5, 'knee', 'snap'], [12, 'knee'], [28, 'guard']], 28, { f0: 6, f1: 11, limb: 'knR', dmg: 60, lvl: 'm', hs: 24, bs: 12, kb: 1.2, launch: 6.4, stop: 10, pow: 1.5, r: .22 }, { lunge: [[2, 10, 2.8]], cw: 12, hitOnly: true, cancel: { lp: 'kr_punch2', lk: 'kick' } }),
  kr_axe: M1([[0, 'guard'], [6, 'krAxeWind'], [14, 'krAxe', 'snap'], [18, 'krAxe'], [34, 'guard']], 34, { f0: 13, f1: 17, limb: 'ftR', dmg: 62, lvl: 'm', hs: 28, bs: 15, kb: 1, kd: true, stop: 10, pow: 1.5, r: .24 }, { lunge: [[4, 12, 1.5]] }),
  // BRAWLER
  br_hay: M1([[0, 'guard'], [7, 'brHayWind'], [14, 'brHay', 'back'], [19, 'brHay'], [34, 'guard']], 34, { f0: 13, f1: 17, limb: 'haR', dmg: 62, lvl: 'h', hs: 26, bs: 15, kb: 2, stop: 10, pow: 1.5, r: .26 }, { k: 26, lunge: [[6, 14, 2.4]], cancel: { lp: 'br_head', hp: 'br_hammer' }, whoosh: 1.4 }),
  br_head: M1([[0, 'brHay'], [5, 'brHeadWind'], [10, 'brHead', 'back'], [14, 'brHead'], [28, 'guard']], 28, { f0: 9, f1: 13, limb: 'head', dmg: 50, lvl: 'h', hs: 24, bs: 13, kb: 1.6, stop: 9, pow: 1.3, r: .2 }, { lunge: [[4, 10, 2]], cancel: { hp: 'br_hammer' } }),
  br_stomp: M1([[0, 'guard'], [6, 'brStompWind'], [12, 'brStomp', 'snap'], [16, 'brStomp'], [30, 'guard']], 30, { f0: 11, f1: 15, limb: 'ftL', dmg: 54, lvl: 'm', hs: 22, bs: 13, kb: 3.2, stop: 9, pow: 1.3, r: .22 }, { lunge: [[5, 12, 1.6]] }),
  br_hammer: M1([[0, 'guard'], [9, 'brHammerUp', 'out'], [16, 'brHammer', 'snap'], [21, 'brHammer'], [40, 'guard']], 40, { f0: 15, f1: 20, limb: 'haR', dmg: 78, lvl: 'm', hs: 28, bs: 16, kb: 1, launch: 5.2, stop: 13, pow: 1.8, r: .3 }, { lunge: [[8, 16, 2.2]], cw: 22, hitOnly: true, cancel: { lp: 'jab' }, whoosh: 1.5, quake: 16 }),
  br_shoulder: M1([[0, 'guard'], [6, 'dash'], [10, 'shoulder', 'snap'], [20, 'shoulder'], [34, 'guard']], 34, { f0: 10, f1: 19, limb: 'chest', dmg: 56, lvl: 'm', hs: 26, bs: 15, kb: 3.5, kd: true, stop: 10, pow: 1.5, r: .32 }, { lunge: [[5, 18, 6]] }),
  // ELEGANT
  el_palm: M1([[0, 'guard'], [3, 'elPalmWind'], [7, 'elPalm', 'back'], [11, 'elPalm'], [19, 'guard']], 19, { f0: 7, f1: 10, limb: 'haL', dmg: 28, lvl: 'h', hs: 18, bs: 9, kb: .6, stop: 5, pow: .7, r: .17 }, { k: 34, lunge: [[2, 7, 1.8]], cancel: { lp: 'el_palm2', lk: 'el_crescent', hp: 'el_rise' }, whoosh: .6 }),
  el_palm2: M1([[0, 'elPalm'], [3, 'crossWind'], [7, 'elPalm2', 'back'], [11, 'elPalm2'], [21, 'guard']], 21, { f0: 7, f1: 10, limb: 'haR', dmg: 34, lvl: 'm', hs: 20, bs: 10, kb: .8, stop: 5, pow: .8, r: .17 }, { k: 34, lunge: [[3, 8, 1.8]], cancel: { lp: 'el_back', hp: 'el_rise' }, whoosh: .7 }),
  el_back: M1([[0, 'elPalm2'], [4, 'elBackWind'], [14, 'elBack', 'snap'], [18, 'elBack'], [30, 'guard']], 30, { f0: 12, f1: 17, limb: 'haL', dmg: 50, lvl: 'h', hs: 26, bs: 14, kb: 2.6, kd: true, stop: 10, pow: 1.5, r: .26 }, { spin: [3, 14, 1], lunge: [[3, 14, 1.8]], whoosh: 1.4 }),
  el_crescent: M1([[0, 'guard'], [5, 'elCrescentWind'], [11, 'elCrescent', 'snap'], [16, 'elCrescent'], [30, 'guard']], 30, { f0: 11, f1: 15, limb: 'ftR', dmg: 52, lvl: 'h', hs: 24, bs: 13, kb: 1.6, stop: 8, pow: 1.3, r: .22 }, { lunge: [[3, 10, 1.5]], cancel: { lk: 'hiKick' } }),
  el_rise: M1([[0, 'guard'], [5, 'elRiseWind'], [11, 'elRise', 'back'], [16, 'elRise'], [34, 'guard']], 34, { f0: 7, f1: 15, limb: 'haL', dmg: 64, lvl: 'm', hs: 24, bs: 14, kb: 1.4, launch: 6.4, stop: 10, pow: 1.5, r: .27 }, { lunge: [[4, 13, 3.4]], cw: 15, hitOnly: true, cancel: { lp: 'el_palm', lk: 'kick' } }),
  el_lunge: M1([[0, 'guard'], [6, 'elPalmWind'], [12, 'elPalm', 'back'], [17, 'elPalm'], [30, 'guard']], 30, { f0: 11, f1: 15, limb: 'haL', dmg: 46, lvl: 'm', hs: 22, bs: 12, kb: 2.2, stop: 8, pow: 1.2, r: .2 }, { lunge: [[5, 13, 5.5]] }),
  // ACROBAT
  ac_cart: { anim: [[0, 'guard'], [4, 'acCart'], [26, 'acCart'], [34, 'guard']], total: 34, k: 24, roll: [4, 26, 1], lunge: [[4, 26, 3]], whoosh: 1.2,
    hits: [H({ f0: 9, f1: 13, limb: 'ftL', dmg: 30, lvl: 'm', hs: 22, bs: 10, kb: .4, stop: 5, pow: .9, r: .24 }), H({ f0: 17, f1: 22, limb: 'ftR', dmg: 40, lvl: 'm', hs: 24, bs: 12, kb: 2, stop: 8, pow: 1.3, r: .24 })], cancel: { lk: 'ac_heel' } },
  ac_flip: M1([[0, 'guard'], [5, 'acFlipWind'], [10, 'acFlip', 'snap'], [24, 'acFlip'], [34, 'guard']], 34, { f0: 10, f1: 16, limb: 'ftR', dmg: 64, lvl: 'm', hs: 24, bs: 14, kb: 1, launch: 6.6, stop: 10, pow: 1.6, r: .26 }, { flip: [8, 26, 1], air: true, leap: { f: 8, vy: 5.2, vx: -1.2 }, whoosh: 1.4 }),
  ac_heel: M1([[0, 'guard'], [4, 'hiKickWind'], [14, 'hiKick', 'snap'], [18, 'hiKick'], [34, 'guard']], 34, { f0: 12, f1: 17, limb: 'ftR', dmg: 60, lvl: 'h', hs: 28, bs: 15, kb: 3.6, kd: true, stop: 11, pow: 1.6, r: .24 }, { spin: [3, 14, 1], lunge: [[3, 14, 2]], whoosh: 1.5 }),
  // POWER CRUSH (→ + L, every style): armored from frame 4 to 15 against highs & mids, then a heavy knockdown blow
  pcrush: M1([[0, 'guard'], [6, 'crossWind'], [14, 'brHayWind'], [18, 'cross', 'back'], [24, 'cross'], [42, 'guard']], 42, { f0: 18, f1: 22, limb: 'haR', dmg: 72, lvl: 'm', hs: 28, bs: 16, kb: 3.2, kd: true, stop: 12, pow: 1.7, r: .26 }, { k: 26, armor: [4, 17], lunge: [[12, 20, 3.2]], whoosh: 1.4 }),
  // THROW: punch + kick together. Grab window f6-10; on success the throwHold plays and the opponent can break in the first 20 frames.
  throw: { anim: [[0, 'guard'], [5, 'grabReach', 'snap'], [12, 'grabReach'], [34, 'guard']], total: 34, k: 32, grab: [6, 10], whoosh: .8 },
  throwHold: { anim: [[0, 'grabHold'], [22, 'grabHold'], [30, 'grabToss', 'snap'], [40, 'grabToss'], [54, 'guard']], total: 54, k: 24, toss: 30 },
  // counter visual (no hitbox: damage is applied by the counter logic)
  ctrStrike: { anim: [[0, 'block'], [3, 'upperWind'], [7, 'upper', 'snap'], [16, 'upper'], [28, 'guard']], total: 28, k: 34 },
});
for (const k of ['jab', 'cross', 'hook', 'kick', 'hiKick', 'upper', 'knee', 'lowJab', 'sweep']) MOVES[k].hits.forEach(h => { });

// ---------- per-character style + signature skill (I button) ----------
const SKILLS = {
  jensen: { style: 'street', sk: { name: 'LEATHER JACKET RUSH', kind: 'rush', prop: 'gpu', dmg: 85, color: 0x6dff4a, desc: 'Charging tackle into an elbow' } },
  tesla: { style: 'elegant', sk: { name: 'AC OVERLOAD', kind: 'beam', bolt: true, dmg: 80, color: 0x7fc8ff, desc: 'Lightning beam across the arena' } },
  einstein: { style: 'acrobat', sk: { name: 'TIME DILATION', kind: 'slow', prop: 'warp', dmg: 40, color: 0xc08aff, speed: 6, desc: 'Slows the opponent to half speed' } },
  newton: { style: 'brawler', sk: { name: 'THIRD LAW COUNTER', kind: 'counter', dmg: 90, color: 0xff5a5a, desc: 'Every action, an equal & opposite reaction' } },
  turing: { style: 'karate', sk: { name: 'BOMBE BARRAGE', kind: 'barrage', prop: 'glitch', dmg: 28, color: 0x38e1ff, speed: 8, desc: 'Three glitch cubes in a row' } },
  ada: { style: 'elegant', sk: { name: 'ANALYTICAL SPIRAL', kind: 'rush', prop: 'code', dmg: 82, color: 0xff7ad9, spin: true, desc: 'Spinning palm flurry' } },
  curie: { style: 'elegant', sk: { name: 'HALF-LIFE MINE', kind: 'trap', prop: 'orb', dmg: 85, color: 0x7dff4a, desc: 'Radioactive mine on the floor' } },
  hawking: { style: 'elegant', sk: { name: 'HAWKING RADIATION', kind: 'beam', dmg: 82, color: 0xffa040, desc: 'Particle beam from the event horizon' } },
  elon: { style: 'boxer', sk: { name: 'NOT-A-FLAMETHROWER', kind: 'flame', dmg: 14, color: 0xff7a20, desc: 'Close-range fire stream' } },
  davinci: { style: 'acrobat', sk: { name: 'VITRUVIAN WHIRL', kind: 'rush', prop: 'paint', dmg: 82, color: 0xe8c070, spin: true, desc: 'Spinning masterpiece flurry' } },
  babbage: { style: 'brawler', sk: { name: 'GEAR GRINDER', kind: 'barrage', prop: 'gear', dmg: 28, color: 0xc8a070, speed: 7, desc: 'Three spinning brass gears' } },
  hopper: { style: 'elegant', sk: { name: 'DEBUG STOMP', kind: 'quake', prop: 'bug', dmg: 70, color: 0x9aff60, desc: 'Ground wave — must be blocked low' } },
  jobs: { style: 'street', sk: { name: 'ONE MORE THING', kind: 'counter', dmg: 90, color: 0xffffff, desc: 'Counter stance with a surprise' } },
  gates: { style: 'boxer', sk: { name: 'CTRL-ALT-DEL', kind: 'teleport', dmg: 78, color: 0x3a8aff, desc: 'Reboot behind the opponent' } },
  torvalds: { style: 'karate', sk: { name: 'KERNEL PANIC', kind: 'burst', dmg: 75, color: 0xffd23f, desc: 'Stunning shockwave burst' } },
  bernerslee: { style: 'karate', sk: { name: 'HYPERLINK', kind: 'teleport', dmg: 78, color: 0x5ad0ff, desc: 'Link-jump behind the opponent' } },
  kjohnson: { style: 'elegant', sk: { name: 'SLINGSHOT ORBIT', kind: 'dive', dmg: 82, color: 0xffe08a, desc: 'Gravity-assist dive kick' } },
  edison: { style: 'boxer', sk: { name: 'DIRECT CURRENT', kind: 'burst', dmg: 78, color: 0xffe85a, electric: true, desc: 'Electric burst around the body' } },
  bell: { style: 'karate', sk: { name: 'SONIC BOOM', kind: 'quake', prop: 'ring', dmg: 70, color: 0xd8a0ff, desc: 'Sound wave along the floor — low' } },
  altman: { style: 'street', sk: { name: 'SCALING LAW', kind: 'buff', buff: 'dmg', color: 0x10e0a0, desc: '+35% damage for 7 seconds' } },
  pichai: { style: 'street', sk: { name: 'AUTOCOMPLETE', kind: 'rush', prop: 'magnifier', dmg: 84, color: 0xffcc33, desc: 'Auto-combo that finishes itself' } },
  zuck: { style: 'boxer', sk: { name: 'MOVE FAST', kind: 'buff', buff: 'speed', color: 0x4a8cff, desc: 'Speed boost & faster stamina for 7s' } },
};
function buildSkillMove(sk) {
  const base = { skill: sk, whoosh: 1 };
  switch (sk.kind) {
    case 'rush': {
      const spin = sk.spin;
      return Object.assign(base, { anim: [[0, 'guard'], [6, 'dash'], [12, 'jab'], [16, 'cross'], [20, 'hook'], [26, 'upperWind'], [32, 'upper', 'snap'], [40, 'upper'], [54, 'guard']], total: 54, k: 30,
        lunge: [[4, 14, 6.5], [26, 32, 3]], rushFx: true, special: sk, spin: spin ? [12, 24, 1] : null,
        hits: [H({ f0: 12, f1: 15, limb: 'haL', dmg: Math.round(sk.dmg * .2), lvl: 'm', hs: 22, bs: 10, kb: .3, stop: 4, pow: .7, r: .24 }),
          H({ f0: 16, f1: 19, limb: 'haR', dmg: Math.round(sk.dmg * .2), lvl: 'm', hs: 22, bs: 10, kb: .3, stop: 4, pow: .7, r: .24 }),
          H({ f0: 20, f1: 23, limb: 'haL', dmg: Math.round(sk.dmg * .2), lvl: 'm', hs: 24, bs: 10, kb: .3, stop: 4, pow: .7, r: .24 }),
          H({ f0: 32, f1: 37, limb: 'haR', dmg: Math.round(sk.dmg * .4), lvl: 'm', hs: 26, bs: 16, kb: 2, launch: 5.5, stop: 10, pow: 1.6, r: .26 })] });
    }
    case 'dive': return Object.assign(base, { anim: [[0, 'guard'], [6, 'jump'], [20, 'airKick', 'snap'], [70, 'airKick']], total: 70, k: 24, air: true, leap: { f: 4, vy: 8.5, vx: 1.5 }, dive: { f: 24, vy: -7, vx: 7.5 },
      hits: [H({ f0: 22, f1: 68, limb: 'ftL', dmg: sk.dmg, lvl: 'h', hs: 24, bs: 14, kb: 3.5, kd: true, stop: 10, pow: 1.5, r: .32, color: sk.color })] });
    case 'flame': return Object.assign(base, { anim: [[0, 'guard'], [8, 'flame'], [54, 'flame'], [64, 'guard']], total: 64, k: 22, flame: [10, 52], whoosh: 0 });
    case 'counter': return Object.assign(base, { anim: [[0, 'guard'], [4, 'block'], [40, 'block'], [46, 'guard']], total: 46, k: 30, counter: [3, 34], whoosh: 0 });
    case 'teleport': return Object.assign(base, { anim: [[0, 'guard'], [6, 'crouch'], [14, 'crouch'], [17, 'elbow', 'snap'], [25, 'elbow'], [40, 'guard']], total: 40, k: 30, teleportAt: 12,
      hits: [H({ f0: 16, f1: 22, limb: 'elR', dmg: sk.dmg, lvl: 'm', hs: 28, bs: 16, kb: 3.5, kd: true, stop: 11, pow: 1.6, r: .3, color: sk.color })], whoosh: 1.3 });
    case 'burst': return Object.assign(base, { anim: [[0, 'guard'], [6, 'crouch'], [12, 'win2', 'snap'], [24, 'win2'], [36, 'guard']], total: 36, k: 30, skillAt: 12 });
    case 'buff': return Object.assign(base, { anim: [[0, 'guard'], [8, 'channel'], [16, 'win1', 'snap'], [34, 'win1'], [42, 'guard']], total: 42, k: 26, skillAt: 16, whoosh: 0 });
    case 'trap': return Object.assign(base, { anim: [[0, 'guard'], [6, 'crouch'], [12, 'lowJab', 'snap'], [20, 'lowJab'], [28, 'guard']], total: 28, k: 30, skillAt: 12 });
    case 'beam': return Object.assign(base, { anim: [[0, 'guard'], [8, 'channel'], [14, 'aim', 'snap'], [36, 'aim'], [44, 'guard']], total: 44, k: 28, skillAt: 14 });
    case 'barrage': return Object.assign(base, { anim: [[0, 'guard'], [6, 'throwWind'], [10, 'throw', 'snap'], [14, 'throwWind'], [18, 'throw', 'snap'], [22, 'throwWind'], [26, 'throw', 'snap'], [40, 'guard']], total: 40, k: 32, skillAt: [10, 18, 26] });
    default: return Object.assign(base, { anim: [[0, 'guard'], [8, 'throwWind'], [14, 'throw', 'snap'], [24, 'throw'], [36, 'guard']], total: 36, k: 26, skillAt: 14 }); // slow, quake
  }
}
for (const key in SKILLS) {
  const c = CHARS[key], s = SKILLS[key];
  c.style = s.style; c.sk = s.sk; c.s2Name = s.sk.name; c.special2 = 'sk_' + key;
  MOVES['sk_' + key] = buildSkillMove(s.sk);
  // style-appropriate intro, with Jensen keeping his wave
  if (key !== 'jensen') c.intro = { boxer: 'bxGuard', karate: 'krGuard', brawler: 'armsCross', elegant: 'taunt', acrobat: 'win2', street: 'point' }[s.style];
  const st = STYLE_INFO[s.style].stats; c.stats = st.slice();
}

