// ===== 02_rig.js =====
// ---------- human rig: procedural mesh + skeleton of joints ----------
// Model space: +Y up, +Z forward (toward opponent), +X = character's LEFT.
// Positive X rotation swings a hanging limb backward, negative swings it forward.
const JN = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'thL', 'knL', 'ftL', 'thR', 'knR', 'ftR'];
const LEG = { hip: 0.98, thighX: 0.09, thighY: -0.06, L1: 0.44, L2: 0.41, ankle: 0.07 };
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();

function lathe(len, profile, seg = 18) {
  const pts = profile.map(([t, r]) => new THREE.Vector2(Math.max(r, 0.001), -t * len)).reverse();
  return new THREE.LatheGeometry(pts, seg);
}
function ell(rx, ry, rz, seg = 22) { const g = new THREE.SphereGeometry(1, seg, Math.round(seg * .7)); g.scale(rx, ry, rz); return g; }

// ---------- poses ----------
function compilePose(p) {
  const out = { q: {}, hy: p.hy || 0, hz: p.hz || 0, hx: p.hx || 0, fl: p.fl || null, fr: p.fr || null, hand: p.hand || [0, 0], pt: p.pt || 0 };
  for (const n of JN) { const e = p[n] || [0, 0, 0]; out.q[n] = new THREE.Quaternion().setFromEuler(_e.set(e[0], e[1], e[2])); }
  return out;
}
const FL0 = [.085, .24, 0], FR0 = [-.12, -.29, 0]; // bladed stance: lead foot forward, rear foot back, a little wider than the hips
const GUARD = {
  hips: [0, -.5, 0], spine: [.07, .16, 0], chest: [.09, .2, 0], neck: [.0, .08, 0], head: [.11, .06, 0], hy: -.1, // knees bent, weight forward, chin tucked
  shL: [-.56, 0, -.16], elL: [-2.1, 0, 0], haL: [.2, 0, 0],
  shR: [-.3, 0, .32], elR: [-2.45, 0, 0], haR: [.3, 0, 0],
  fl: FL0, fr: FR0,
};
const P = (over, base = GUARD) => Object.assign({}, base, over);
const POSE_SRC = {
  guard: GUARD,
  guardBreath: P({ chest: [.13, .2, 0], hy: -.118, shL: [-.52, 0, -.14], shR: [-.27, 0, .3] }),
  crouch: P({ hy: -.36, hips: [.25, -.5, 0], spine: [.15, .16, 0], chest: [.15, .2, 0], head: [-.25, .06, 0], fl: [.08, .2, 0], fr: [-.12, -.22, 0] }),
  block: P({ shL: [-.9, 0, -.25], elL: [-2.3, 0, 0], shR: [-.75, 0, .2], elR: [-2.5, 0, 0], head: [.25, .06, 0], chest: [.15, .3, 0], hy: -.1 }),
  crouchBlock: P({ hy: -.38, hips: [.3, -.5, 0], spine: [.2, .16, 0], chest: [.2, .25, 0], head: [.1, .06, 0], shL: [-.4, 0, -.3], elL: [-2.4, 0, 0], shR: [-.3, 0, .3], elR: [-2.5, 0, 0], fl: [.08, .2, 0], fr: [-.12, -.22, 0] }),
  // punches
  jabWind: P({ shL: [-.6, 0, -.1], elL: [-2.2, 0, 0], chest: [.06, .1, 0] }),
  jab: P({ hips: [0, -.65, 0], chest: [.05, -.05, 0], spine: [.04, .1, 0], shL: [-1.55, 0, -.25], elL: [-.08, 0, 0], haL: [0, 0, 0], head: [.06, .2, 0], hz: .04, fl: [.08, .26, 0] }),
  crossWind: P({ chest: [.06, .35, 0], hips: [0, -.4, 0] }),
  cross: P({ hips: [0, .05, 0], spine: [.05, .25, 0], chest: [.04, .35, 0], shR: [-1.55, 0, .2], elR: [-.06, 0, 0], haR: [0, 0, 0], shL: [-.4, 0, -.2], elL: [-2.3, 0, 0], head: [.06, -.3, 0], hz: .07, fr: [-.09, -.18, 0] }),
  hookWind: P({ chest: [.06, -.3, 0], spine: [.04, -.1, 0], shL: [-.6, 0, .6], elL: [-1.6, 0, 0] }),
  hook: P({ hips: [0, -.2, 0], spine: [.05, .35, 0], chest: [.05, .5, 0], shL: [-1.5, 0, .55], elL: [-1.05, 0, 0], haL: [0, 0, .3], head: [.06, -.45, 0], hz: .08, fl: [.09, .28, 0] }),
  upperWind: P({ hy: -.2, hips: [.2, -.3, 0], chest: [.25, -.2, 0], shR: [.2, 0, .3], elR: [-1.9, 0, 0], head: [-.1, .2, 0] }),
  upper: P({ hy: .0, hips: [.05, .2, 0], spine: [.05, .3, 0], chest: [-.05, .4, 0], shR: [-1.8, 0, .15], elR: [-1.35, 0, 0], haR: [-.3, 0, 0], shL: [-.3, 0, -.3], elL: [-2.2, 0, 0], head: [-.1, -.35, 0], hz: .1, fr: [-.1, -.15, .02] }),
  lowJab: P({ hy: -.36, hips: [.3, -.6, 0], chest: [.3, 0, 0], shL: [-1.1, 0, -.15], elL: [-.1, 0, 0], head: [-.1, .2, 0], fl: [.08, .24, 0], fr: [-.12, -.22, 0] }),
  // kicks (right / rear leg)
  kickWind: P({ hips: [0, -.2, 0], thR: [-.9, 0, -.2], knR: [1.8, 0, 0], ftR: [.4, 0, 0], fr: null, hy: -.04, shR: [.1, 0, .5], elR: [-1.6, 0, 0] }),
  kick: P({ hips: [-.1, .25, -.25], spine: [.1, -.1, .1], chest: [.1, -.2, .1], thR: [-1.65, 0, -.35], knR: [.12, 0, 0], ftR: [.5, 0, 0], fr: null, hy: -.02, hz: .06,
    shR: [.4, 0, .6], elR: [-1, 0, 0], shL: [-.9, 0, -.4], elL: [-2, 0, 0], head: [.1, -.3, 0] }),
  hiKickWind: P({ hips: [0, -.1, 0], thR: [-1.4, 0, -.4], knR: [2.1, 0, 0], fr: null, hy: -.02, shR: [.3, 0, .5] }),
  hiKick: P({ hips: [-.2, .9, -.55], spine: [.15, -.2, .3], chest: [.15, -.3, .25], thR: [-1.7, 0, -.35], knR: [.08, 0, 0], ftR: [.5, 0, 0], fr: null, hy: -.03, hz: .04,
    shR: [.7, 0, 1.0], elR: [-.6, 0, 0], shL: [-1.1, 0, -.6], elL: [-1.8, 0, 0], head: [.25, -.9, 0] }),
  sweep: P({ hy: -.48, hips: [.35, 1.2, 0], spine: [.25, .2, 0], chest: [.2, .2, 0], thR: [-1.45, 0, -.9], knR: [.15, 0, 0], ftR: [.4, 0, 0], fr: null, fl: [.0, .05, 0],
    shL: [-.2, 0, -1.1], elL: [-.4, 0, 0], shR: [-.5, 0, .8], elR: [-1.4, 0, 0], head: [-.2, -.9, 0] }),
  knee: P({ hips: [-.05, -.1, 0], thR: [-1.9, 0, -.1], knR: [2.2, 0, 0], ftR: [.6, 0, 0], fr: null, hz: .1, shL: [-1.2, 0, .2], elL: [-1.6, 0, 0], shR: [-1.2, 0, -.1], elR: [-1.6, 0, 0], chest: [.25, 0, 0] }),
  // air
  jump: P({ hy: .02, hips: [-.1, -.4, 0], thL: [-1.3, 0, 0], knL: [2.0, 0, 0], ftL: [.3, 0, 0], thR: [-.3, 0, 0], knR: [1.6, 0, 0], ftR: [.4, 0, 0], fl: null, fr: null }),
  airKick: P({ hips: [-.2, -.3, 0], thL: [-1.6, 0, 0], knL: [.1, 0, 0], ftL: [.5, 0, 0], thR: [-.4, 0, 0], knR: [1.9, 0, 0], fl: null, fr: null, shR: [.3, 0, .6], elR: [-1, 0, 0], shL: [-.2, 0, -.7] }),
  airPunch: P({ hips: [.1, -.6, 0], thL: [-1.0, 0, 0], knL: [1.8, 0, 0], thR: [-.4, 0, 0], knR: [1.6, 0, 0], fl: null, fr: null, shL: [-1.9, 0, -.2], elL: [-.1, 0, 0], chest: [.3, .1, 0] }),
  // dash / rush
  dash: P({ hy: -.12, hips: [.25, -.5, 0], spine: [.15, .16, 0], chest: [.2, .2, 0], shL: [.2, 0, -.2], elL: [-1.2, 0, 0], shR: [.4, 0, .3], elR: [-1.2, 0, 0] }),
  shoulder: P({ hy: -.12, hips: [.2, -1.2, 0], spine: [.15, -.2, 0], chest: [.2, -.25, 0], shL: [-.2, 0, -.2], elL: [-2.4, 0, 0], shR: [-.6, 0, .5], elR: [-2.4, 0, 0], head: [.1, .9, 0], hz: .1, fl: [.12, .32, 0], fr: [-.12, -.3, 0] }),
  elbow: P({ hips: [0, .3, 0], spine: [.05, .4, 0], chest: [.08, .55, 0], shR: [-1.6, 0, -.4], elR: [-2.6, 0, 0], shL: [-.3, 0, -.5], elL: [-2.3, 0, 0], head: [.06, -.6, 0], hz: .12 }),
  // specials
  throwWind: P({ chest: [.05, .55, 0], spine: [.04, .3, 0], shR: [-.4, 0, 1.4], elR: [-1.2, 0, 0], shL: [-1.3, 0, -.3], elL: [-.6, 0, 0], head: [.05, -.3, 0] }),
  throw: P({ chest: [.06, -.35, 0], spine: [.04, -.15, 0], hips: [0, -.7, 0], shR: [-1.6, 0, -.3], elR: [-.1, 0, 0], haR: [0, 0, 0], shL: [-.2, 0, -.6], elL: [-1.6, 0, 0], head: [.05, .3, 0], hz: .05 }),
  aim: P({ chest: [.02, .3, 0], spine: [.02, .2, 0], shR: [-1.55, 0, .25], elR: [-.05, 0, 0], shL: [-.4, 0, -.2], elL: [-2.2, 0, 0], head: [.05, -.3, 0] }),
  flame: P({ hy: -.1, chest: [.1, .35, 0], spine: [.05, .2, 0], shR: [-1.45, 0, .1], elR: [-.25, 0, 0], shL: [-1.35, 0, -.55], elL: [-.6, 0, 0], head: [.12, -.25, 0], fl: [.1, .3, 0], fr: [-.12, -.3, 0] }),
  point: P({ hy: -.02, chest: [-.15, .1, 0], spine: [-.05, .1, 0], shR: [-2.9, 0, .2], elR: [-.1, 0, 0], shL: [-.1, 0, -.2], elL: [-.6, 0, 0], head: [-.4, 0, 0], hand: [.6, 0], pt: 1 }),
  // reactions
  hitHigh: P({ head: [-.55, .3, .2], neck: [-.3, 0, 0], chest: [-.25, .3, 0], spine: [-.1, .1, 0], shL: [-.2, 0, -.6], elL: [-1.2, 0, 0], shR: [.1, 0, .7], elR: [-1, 0, 0], hz: -.05, hand: [.7, .7] }),
  hitMid: P({ hy: -.12, chest: [.55, .1, 0], spine: [.35, .1, 0], head: [.3, 0, 0], shL: [-.7, 0, -.1], elL: [-1.5, 0, 0], shR: [-.7, 0, .1], elR: [-1.5, 0, 0], hz: -.06 }),
  hitLow: P({ hy: -.15, hips: [.1, -.3, .15], chest: [.3, .2, -.2], head: [.2, 0, 0], shL: [-.3, 0, -.8], elL: [-.6, 0, 0], shR: [-.2, 0, .8], elR: [-.6, 0, 0] }),
  air: P({ hips: [-1.0, -.3, 0], spine: [-.3, 0, 0], chest: [-.3, 0, 0], head: [-.5, 0, 0], shL: [-2.6, 0, -.6], elL: [-.3, 0, 0], shR: [-2.6, 0, .6], elR: [-.3, 0, 0], thL: [-.5, 0, .1], knL: [.9, 0, 0], thR: [-.1, 0, -.1], knR: [.4, 0, 0], fl: null, fr: null, hand: [.8, .8] }),
  down: { hips: [-1.52, 0, 0], spine: [.05, 0, 0], chest: [.05, 0, 0], head: [.3, .4, 0], shL: [-.4, 0, 1.2], elL: [-.5, 0, 0], shR: [-.2, 0, -1.3], elR: [-.6, 0, 0], thL: [-.15, 0, .1], knL: [.3, 0, 0], thR: [.05, 0, -.12], knR: [.1, 0, 0], ftL: [-.4, 0, 0], ftR: [-.5, 0, 0], hy: -.83, hz: 0, hand: [.8, .8] },
  getup: P({ hy: -.45, hips: [.35, -.5, 0], spine: [.3, .1, 0], chest: [.25, .1, 0], shL: [.4, 0, -.4], elL: [-.3, 0, 0], shR: [-.5, 0, .3], elR: [-2, 0, 0], fl: [.12, .28, 0], fr: [-.1, -.25, 0], hand: [1, 0] }),
  // intro / win / ko
  win1: P({ hy: 0, hips: [0, -.1, 0], spine: [-.05, 0, 0], chest: [-.15, 0, 0], head: [-.3, 0, 0], shR: [-2.9, 0, .25], elR: [-.3, 0, 0], shL: [.2, 0, -.15], elL: [-.3, 0, 0], fl: [.11, .05, 0], fr: [-.11, -.05, 0] }),
  win2: P({ hy: 0, hips: [0, -.1, 0], chest: [-.1, 0, 0], head: [-.15, 0, 0], shL: [-.8, 1, .6], elL: [-1.9, 0, 0], shR: [-.8, -1, -.6], elR: [-1.9, 0, 0], fl: [.12, .05, 0], fr: [-.12, -.05, 0], hand: [1, 1] }), // open-arms victory: upper arms stay low so sleeves never fold across the chest
  armsCross: P({ hy: 0, hips: [0, -.05, 0], chest: [-.05, 0, 0], head: [-.1, -.2, 0], shL: [-.9, 0, -.55], elL: [-1.9, -.4, 0], shR: [-.85, 0, .55], elR: [-1.9, .4, 0], fl: [.12, .04, 0], fr: [-.12, -.04, 0], hand: [1, 1] }),
  ko: { hips: [-1.52, .2, 0], spine: [.1, 0, .05], chest: [.1, 0, 0], head: [.1, 1.0, 0], shL: [-.5, 0, 1.5], elL: [-.2, 0, 0], shR: [-.3, 0, -1.5], elR: [-.3, 0, 0], thL: [-.3, 0, .2], knL: [.6, 0, 0], thR: [0, 0, -.15], knR: [.1, 0, 0], ftL: [-.5, 0, 0], ftR: [-.6, 0, 0], hy: -.83, hand: [1, 1] },
  wave: P({ hy: -.01, hips: [0, -.15, 0], spine: [-.02, .05, 0], chest: [-.06, .1, 0], head: [-.05, -.1, .08], shR: [-.35, 0, -2.25], elR: [-.25, 0, -.5], haR: [0, 0, 0], shL: [.15, 0, .35], elL: [-.5, 0, 0], fl: [.11, .06, 0], fr: [-.11, -.04, 0], hand: [.7, 1] }),
  relax: P({ hy: 0, hips: [0, -.15, 0], spine: [-.02, .05, 0], chest: [-.04, .05, 0], head: [-.05, -.05, 0], shL: [.08, 0, -.12], elL: [-.35, 0, 0], shR: [.08, 0, .12], elR: [-.35, 0, 0], fl: [.11, .05, 0], fr: [-.11, -.06, 0], hand: [.6, .6] }),
  run: P({ hy: -.06, hips: [.12, -.25, 0], spine: [.18, .1, 0], chest: [.16, .1, 0], head: [-.22, -.1, 0], shL: [-.2, 0, -.1], elL: [-1.6, 0, 0], shR: [-.2, 0, .1], elR: [-1.6, 0, 0], hand: [1, 1] }),
  jumpRise: P({ hy: .02, hips: [.05, -.3, 0], spine: [-.05, .1, 0], chest: [-.08, .1, 0], head: [-.1, 0, 0], thL: [-.5, 0, 0], knL: [.5, 0, 0], ftL: [.6, 0, 0], thR: [.15, 0, 0], knR: [.35, 0, 0], ftR: [.6, 0, 0], shL: [-1.2, 0, -.3], elL: [-1.2, 0, 0], shR: [-.9, 0, .3], elR: [-1.4, 0, 0], fl: null, fr: null }),
  jumpFall: P({ hy: .0, hips: [-.05, -.35, 0], thL: [-.55, 0, .05], knL: [.7, 0, 0], ftL: [.3, 0, 0], thR: [-.2, 0, -.05], knR: [.55, 0, 0], ftR: [.3, 0, 0], shL: [-.7, 0, -.6], elL: [-1.4, 0, 0], shR: [-.5, 0, .6], elR: [-1.5, 0, 0], fl: null, fr: null }),
  taunt: P({ hy: -.04, chest: [-.05, .1, 0], shR: [-1.6, 0, .4], elR: [-.4, 0, 0], haR: [0, 0, 0], shL: [.1, 0, -.2], elL: [-.8, 0, 0], head: [-.05, -.3, 0], hand: [.4, 1] }),
};
const POSES = {};
for (const k in POSE_SRC) POSES[k] = compilePose(POSE_SRC[k]);

// ---------- animator: smooth blending + leg IK ----------
class Animator {
  constructor(h) {
    this.h = h; this.cur = {}; this.tq = {};
    for (const n of JN) { this.cur[n] = new THREE.Quaternion(); this.tq[n] = new THREE.Quaternion(); }
    this.hipOff = new THREE.Vector3(0, -.07, 0); this.tHip = new THREE.Vector3();
    this.feet = { L: new THREE.Vector3(FL0[0], LEG.ankle, FL0[1]), R: new THREE.Vector3(FR0[0], LEG.ankle, FR0[1]) };
    this.tFeet = { L: new THREE.Vector3(), R: new THREE.Vector3() };
    this.ikW = { L: 1, R: 1 }; this.tIk = { L: 1, R: 1 };
    this.extra = new THREE.Quaternion();
    this.hand = [0, 0]; this.tHand = [0, 0]; this.pt = 0; this.tPt = 0;
  }
  // set target from a blend of two poses (a->b by t)
  target(a, b = null, t = 0) {
    const A = POSES[a] || a, Bp = b ? (POSES[b] || b) : null;
    for (const n of JN) { if (Bp) this.tq[n].slerpQuaternions(A.q[n], Bp.q[n], t); else this.tq[n].copy(A.q[n]); }
    const hy = Bp ? lerp(A.hy, Bp.hy, t) : A.hy, hz = Bp ? lerp(A.hz, Bp.hz, t) : A.hz, hx = Bp ? lerp(A.hx, Bp.hx, t) : A.hx;
    this.tHip.set(hx, hy, hz);
    for (let i = 0; i < 2; i++) this.tHand[i] = Bp ? lerp(A.hand[i], Bp.hand[i], t) : A.hand[i];
    this.tPt = Bp ? lerp(A.pt, Bp.pt, t) : A.pt;
    for (const s of ['L', 'R']) {
      const fa = s === 'L' ? A.fl : A.fr, fb = Bp ? (s === 'L' ? Bp.fl : Bp.fr) : fa;
      const f = fb && t > .5 ? fb : (fa || fb);
      if (fa && fb) { this.tFeet[s].set(lerp(fa[0], fb[0], t), LEG.ankle + lerp(fa[2], fb[2], t), lerp(fa[1], fb[1], t)); this.tIk[s] = 1; }
      else if (f && ((t <= .5 && fa) || (t > .5 && fb))) { this.tFeet[s].set(f[0], LEG.ankle + f[2], f[1]); this.tIk[s] = 1; }
      else this.tIk[s] = 0;
    }
  }
  setFoot(s, x, z, lift) { this.tFeet[s].set(x, LEG.ankle + lift, z); }
  apply(dt, k = 18) {
    const a = damp(k, dt), j = this.h.j;
    if (this.h.hands && this.h.hands.L) {
      const ha = damp(Math.max(k, 14), dt);
      this.hand[0] = lerp(this.hand[0], this.tHand[0], ha); this.hand[1] = lerp(this.hand[1], this.tHand[1], ha); this.pt = lerp(this.pt, this.tPt, ha);
      poseHand(this.h.hands.L, this.hand[0]); poseHand(this.h.hands.R, this.hand[1], this.pt);
    }
    for (const n of JN) { this.cur[n].slerp(this.tq[n], a); j[n].quaternion.copy(this.cur[n]); }
    this.hipOff.lerp(this.tHip, a);
    j.hips.position.set(this.hipOff.x, LEG.hip + this.hipOff.y, this.hipOff.z);
    j.chest.quaternion.multiply(this.extra);
    for (const s of ['L', 'R']) {
      this.ikW[s] = lerp(this.ikW[s], this.tIk[s], damp(k * .8, dt));
      if (this.tIk[s]) this.feet[s].lerp(this.tFeet[s], damp(k * 1.4, dt));
      if (this.ikW[s] > .01) this.solveLeg(s, this.ikW[s]);
    }
  }
  solveLeg(s, w) {
    const j = this.h.j, hips = j.hips, th = j['th' + s], kn = j['kn' + s], ft = j['ft' + s];
    const H = _v.copy(th.position).applyQuaternion(hips.quaternion).add(hips.position);
    const D = _v2.copy(this.feet[s]).sub(H);
    _q.copy(hips.quaternion).invert(); D.applyQuaternion(_q);
    const L1 = LEG.L1, L2 = LEG.L2;
    let d = D.length(); d = clamp(d, .05, (L1 + L2) * .999);
    const dir = D.normalize();
    const knee = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
    const alpha = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
    const tz = Math.asin(clamp(dir.x, -1, 1)), tx = Math.atan2(-dir.z, -dir.y) - alpha;
    _e.set(tx, 0, tz); _q.setFromEuler(_e); th.quaternion.slerp(_q, w);
    _e.set(knee, 0, 0); _q.setFromEuler(_e); kn.quaternion.slerp(_q, w);
    _e.setFromQuaternion(hips.quaternion, 'XYZ');
    _e.set(-(tx + knee + _e.x), 0, 0); _q.setFromEuler(_e); ft.quaternion.slerp(_q, w);
  }
}

function setFace(h, mood) {
  const f0 = h.face;
  if (f0.real) { // realistic: brows, eyelids (0 open … 1 closed), squint, mouth width / opening
    const m = { neutral: [0, .2, 1, 0, 0], angry: [.2, .34, .94, 0, -.0025], hurt: [-.2, .5, 1, .9, .0015], happy: [-.06, .3, 1.07, 0, .0008], ko: [-.1, 1, .95, .5, 0] }[mood] || [0, .2, 1, 0, 0];
    f0.brows.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.z = s * m[0]; b.userData.y0 ??= b.position.y; b.position.y = b.userData.y0 + m[4]; });
    f0.lidBase = m[1]; f0.squint = mood === 'happy' ? .9 : mood === 'hurt' ? .2 : f0.squint0; f0.setLid(m[1]);
    f0.mouth.scale.set(m[2], 1, 1); f0.open.visible = m[3] > .05; f0.open.scale.y = Math.max(.01, m[3]);
    return;
  }
  if (f0.toy) {
    const m = { neutral: [0, .22, 1, 1, 0], angry: [.35, .5, 1.1, 1, 1], hurt: [-.35, .85, 1, 2.4, 1], happy: [-.15, .4, 1.35, 1.5, 0], ko: [-.2, 1, .9, 1.5, 1] }[mood] || [0, .22, 1, 1, 0];
    f0.brows[0].rotation.z = Math.PI / 2 - .12 - m[0]; f0.brows[1].rotation.z = Math.PI / 2 + .12 + m[0];
    f0.lidBase = m[1]; for (const l of f0.lids) l.scale.y = m[1];
    f0.mouth.scale.set(m[2], m[3], 1); f0.mouth.rotation.z = m[4] ? Math.PI : 0; f0.mouth.position.y = m[4] ? .038 : .05;
    return;
  }
  const f = h.face; const m = { neutral: [-.08, 1, 1, 1], angry: [.35, .75, 1.3, 1.6], hurt: [-.4, .25, .8, 3.2], happy: [-.2, .9, 1.4, 2.4], ko: [-.2, .1, .8, 2] }[mood] || [-.08, 1, 1, 1];
  f.brows[0].rotation.z = m[0]; f.brows[1].rotation.z = -m[0];
  f.brows[0].position.y = f.brows[1].position.y = mood === 'angry' ? .143 : .15;
  for (const e of f.eyes) e.scale.y = m[1];
  f.mouth.scale.set(m[2], m[3], 1);
}

