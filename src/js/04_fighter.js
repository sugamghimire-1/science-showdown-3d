// ===== 04_fighter.js =====
// ---------- fighter ----------
const HURT = [['head', 0, .11, 0, .13], ['chest', 0, .1, 0, .2], ['spine', 0, 0, 0, .18], ['hips', 0, 0, 0, .17], ['knL', 0, 0, 0, .1], ['knR', 0, 0, 0, .1], ['ftL', 0, -.03, .05, .1], ['ftR', 0, -.03, .05, .1]];
const GRAV = 26, JUGGLE_GRAV = 21, FLOOR = 0;
const ACTIONABLE = new Set(['idle', 'walk', 'crouch', 'dash', 'run']);
const SPECIAL_CD = 168; // special recharges in 2.8 s
const _xAxis = new THREE.Vector3(1, 0, 0), _yAxis = new THREE.Vector3(0, 1, 0), _qa = new THREE.Quaternion();
// signature rim light: a fresnel edge glow in each fighter's own colour (the "Tekken / Street Fighter" finish).
// It is part of the normal shader (one shared program), so it costs almost nothing, unlike the old outline pass.
function addRim(h, color) {
  const u = { rimColor: { value: new THREE.Color(color ?? 0xffffff) }, rimGain: { value: 1 } }, mats = [];
  h.root.updateMatrixWorld(true); const ws = new THREE.Vector3();
  h.root.traverse(o => {
    if (!o.isMesh) return; const m = o.material, g = o.geometry;
    if (g) { if (!g.boundingSphere) g.computeBoundingSphere(); o.getWorldScale(ws); if (g.boundingSphere.radius * Math.max(ws.x, ws.y, ws.z) < .035) o.castShadow = false; } // eyes, lashes, teeth: no shadow draw
    if (!m || Array.isArray(m) || !m.isMeshStandardMaterial || m.transparent || mats.includes(m)) return; mats.push(m);
  });
  for (const m of mats) {
    const k = (h.model ? .32 : 1) * (m === h.M?.skin ? .8 : m === h.M?.hair ? .55 : 1); // imported realistic models: a subtle edge only
    m.onBeforeCompile = sh => {
      sh.uniforms.rimColor = u.rimColor; sh.uniforms.rimGain = u.rimGain; sh.uniforms.rimK = { value: k };
      sh.fragmentShader = 'uniform vec3 rimColor; uniform float rimGain; uniform float rimK;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n  { float fr = 1.0 - saturate(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += rimColor * (rimGain * rimK) * (0.26 * pow(fr, 2.2) + 0.9 * pow(fr, 5.0)); }');
    };
    m.customProgramCacheKey = () => 'rim1'; m.needsUpdate = true;
  }
  return u;
}
// every lit material of a fighter, for the white hit flash
function flashMats(root) { const out = []; root.traverse(o => { const m = o.material; if (o.isMesh && m && !Array.isArray(m) && m.emissive && !out.some(e => e.m === m)) out.push({ m, c: m.emissive.clone(), i: m.emissiveIntensity }); }); return out; }
const _white = new THREE.Color(1, 1, 1);
const _radialTexs = {}; // one texture per gradient, shared by every fighter (was 2 new textures per fighter per spawn, never freed)
function radialTex(stops) {
  const k = JSON.stringify(stops); if (_radialTexs[k]) return _radialTexs[k];
  const own = stageTexs; stageTexs = null; // shared: never freed with an arena
  try { return (_radialTexs[k] = canvasTex(128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [o, c] of stops) g.addColorStop(o, c); x.fillStyle = g; x.fillRect(0, 0, w, h); })); } finally { stageTexs = own; }
}
function addRot(q, axis, a) { if (a) { _qa.setFromAxisAngle(axis, a); q.multiply(_qa); } }
const STAMINA = { max: 100, regen: 18, delay: 40, dodge: 22, dash: 6 };
const SIDESTEP = { total: 22, inv0: 2, inv1: 15, dist: .8 };
const _wp = new THREE.Vector3(), _wp2 = new THREE.Vector3(), _zAxis = new THREE.Vector3(0, 0, 1);
const LIMB_PARENT = { haL: 'elL', haR: 'elR', ftL: 'knL', ftR: 'knR', knR: 'thR', knL: 'thL' };
// per-frame constants (hoisted so animate()/step() allocate nothing)
const NOT_VULN = new Set(['down', 'getup', 'ko', 'win', 'intro', 'ultLock', 'grabbed']), LEAN_STATES = new Set(['idle', 'walk', 'run', 'dash', 'land', 'attack']);
const RE_LIMB_R = /R$/, RE_LIMB_L = /L$/, RE_KICK = /^f|ft|foot|kn/i, _auraC = new THREE.Color();
let WALK_FEET = null; // [['L', FL0, 0], ['R', FR0, .5]], built on first use (FL0/FR0 live in the rig file)

class Fighter {
  constructor(game, idx, key, alt) {
    this.g = game; this.idx = idx; this.c = CHARS[key]; this.key = key;
    this.style = this.c.style || 'street'; this.ms = STYLE_MS[this.style]; this.alias = STYLE_ALIAS[this.style];
    const spec = alt ? Object.assign({}, this.c.spec, { topColor: 0x7a1e2a, pants: 0x2e2e38, inner: 0xd8d8d8 }) : this.c.spec;
    this.h = makeHuman(spec, key); this.anim = new Animator(this.h); modelLook(this.h); // model fighters: skin / cloth shading, sharp textures
    this.rim = addRim(this.h, this.c.accent); this.fmats = flashMats(this.h.root); this.flashT = -1; this.jerk = 0; this.rigBase = this.h.rig.scale.x; this.sq = { v: 0, vel: 0 };
    game.scene.add(this.h.root);
    // contact shadow (keeps fighters grounded) + aura glow for a full meter
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshBasicMaterial({ map: radialTex([[0, 'rgba(255,255,255,1)'], [.45, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]), color: 0x000000, transparent: true, opacity: .55, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.renderOrder = 2; this.h.root.add(this.shadow);
    this.aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex([[0, 'rgba(255,255,255,.9)'], [.35, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]), color: new THREE.Color(this.c.accent ?? 0xffffff), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    this.aura.scale.set(2.1, 2.7, 1); this.h.root.add(this.aura);
    this.hurtPts = HURT.map(h => ({ j: this.h.j[h[0]], o: new THREE.Vector3(h[1], h[2], h[3]), r: h[4], p: new THREE.Vector3() }));
    if (this.h.toy) { this.hurtPts[0].o.y = .16; this.hurtPts[0].r = .18; } // bigger toy head
    this.pad = new Pad(null); this.meter = 0; this.wins = 0; this.yaw = 0;
    this.stats = { maxCombo: 0, dmg: 0, parries: 0, dodges: 0, ults: 0 };
    this.reset(idx === 0 ? -1.6 : 1.6, idx === 0 ? 1 : -1);
  }
  get opp() { return this.g.f[1 - this.idx]; }
  hitFlash(sec = .085) { if (!GFX.calm) this.flashT = this.g.t + sec; }
  pz(n) { return (n && this.alias[n]) || n; }
  reset(x, face) {
    this.x = this.px = x; this.y = this.py = 0; this.z = this.pzz = 0; this.vx = 0; this.vy = 0; this.face = face; this.yaw = face * Math.PI / 2;
    this.hp = this.c.hp; this.state = 'idle'; this.st = 0; this.move = null; this.mf = 0; this.hitDone = new Set();
    this.combo = 0; this.comboDmg = 0; this.juggles = 0; this.timer = 0; this.react = 'hitMid'; this.spin = 0; this.walkPh = 0;
    this.blocking = false; this.mood = ''; this.introPose = null; this.winPose = null;
    this.dj = false; this.djF = 99; this.spCd = 0; this.gHold = 0; this.sp = { lean: 0, leanV: 0, rec: 0, recV: 0 }; this._fv = 0; this.koBounce = 0; this.landPow = 0;
    this.stamina = STAMINA.max; this.stamDelay = 0; this.buff = null; this.slowT = 0; this.rage = false; this.rageUsed = false;
    this.h.root.position.set(x, 0, 0); this.h.root.rotation.set(0, this.yaw, 0); this.h.rig.rotation.set(0, 0, 0); this.h.rig.position.set(0, 0, 0);
    this.frozen = 0; this.dropWings(); Trails.reset(this);
    this.setState('idle');
  }
  setState(s, timer = 0) { this.state = s; this.st = 0; this.timer = timer; }
  dropWings() { if (this.wings) { this.wings.parent?.remove(this.wings); this.wings = null; } }
  setMood(m) { if (m !== this.mood) { this.mood = m; setFace(this.h, m); } }
  grounded() { return this.y <= FLOOR + 1e-4 && this.vy <= 0; }
  holdBack() { return this.face > 0 ? this.pad.held.left : this.pad.held.right; }
  holdFwd() { return this.face > 0 ? this.pad.held.right : this.pad.held.left; }
  isAttacking() { return this.state === 'attack' && this.move && this.move.hits && this.mf < this.move.hits[this.move.hits.length - 1].f1; }
  dodging() { return this.state === 'sidestep' && this.st >= SIDESTEP.inv0 && this.st <= SIDESTEP.inv1; }
  vulnerable() { return !NOT_VULN.has(this.state) && !this.dodging(); }
  useStamina(n) { this.stamina = Math.max(0, this.stamina - n); this.stamDelay = STAMINA.delay; }

  startMove(name) {
    const m = MOVES[name]; if (!m) return;
    this.move = m; this.moveName = name; this.mf = 0; this.hitDone = new Set(); this.state = 'attack'; this.st = 0; this.connected = false; this._rushPop = false; this._grabTried = false; this._crushCalled = false;
    this.setMood('angry');
    if (m.whoosh) setTimeout(() => Audio.whoosh(m.whoosh), (m.hits ? m.hits[0].f0 - 2 : 6) * 16);
  }

  // ---- per-sim-step logic ----
  step(frame) {
    const g = this.g, pad = this.pad, opp = this.opp;
    this.px = this.x; this.py = this.y; this.pzz = this.z;
    this.st++;
    if (pad.held.down) this.dnF = frame; // for ↓→ motion inputs
    if (this.frozen > 0) this.frozen--;
    if (this.buff && --this.buff.t <= 0) this.buff = null;
    if (this.spCd > 0) this.spCd--; this.djF++;
    // stamina regen (faster with the speed buff)
    if (this.stamDelay > 0) this.stamDelay--;
    else if (this.state !== 'block' && this.state !== 'sidestep') this.stamina = Math.min(STAMINA.max, this.stamina + STAMINA.regen * DT * (this.buff?.kind === 'speed' ? 2 : 1));
    const canAct = g.fighting && !g.cine;
    const spd = this.buff?.kind === 'speed' ? 1.4 : 1;
    switch (this.state) {
      case 'idle': case 'walk': case 'crouch': {
        if (canAct && pad.take('dodge', frame, 5)) {
          if (this.stamina >= STAMINA.dodge) { this.useStamina(STAMINA.dodge); this.dodgeDir = pad.held.down ? 1 : -1; this.setState('sidestep', SIDESTEP.total); this.dodgeHit = false; Audio.whoosh(.8); this.vx *= .3; break; }
          else g.callout('NO STAMINA', this.idx, THEME.accent, .6);
        }
        if (canAct && this.tryAttack(frame)) break;
        if (canAct && pad.held.guard) this.gHold++;
        else if (this.gHold > 0) {
          const tap = this.gHold <= 9; this.gHold = 0;
          if (tap && canAct) {
            if (pad.held.up || pad.held.down) { if (this.stamina >= STAMINA.dodge) { this.useStamina(STAMINA.dodge); this.dodgeDir = pad.held.down ? 1 : -1; this.setState('sidestep', SIDESTEP.total); this.dodgeHit = false; Audio.whoosh(.8); this.vx *= .3; break; } }
            else { const fwd = !this.holdBack(); this.useStamina(STAMINA.dash); this.vx = (fwd ? 7.2 : -6.2) * this.face * spd; this.setState('dash', fwd ? 16 : 18); this.dashFwd = fwd; Audio.whoosh(.6); this.g.fx.dust(this.x, .35); break; }
          }
        }
        if (canAct && pad.take('up', frame, 4)) { this.jdir = this.holdFwd() ? 1 : this.holdBack() ? -1 : 0; this.setState('prejump', 3); break; }
        const d = canAct ? pad.takeDash(frame) : null;
        if (d) {
          const fwd = (d === 'right') === (this.face > 0);
          this.useStamina(STAMINA.dash);
          this.vx = (fwd ? 7.2 : -6.2) * this.face * spd; this.setState('dash', fwd ? 16 : 18); this.dashFwd = fwd; Audio.whoosh(.6); break;
        }
        const down = canAct && pad.held.down;
        if (down) { this.state = 'crouch'; this.vx *= .6; }
        else if (canAct && (this.holdFwd() || this.holdBack())) {
          this.state = 'walk';
          const sp = (this.holdFwd() ? this.c.walk : -this.c.back) * spd;
          this.vx = lerp(this.vx, sp * this.face, .35);
        } else { this.state = 'idle'; this.vx *= .7; }
        if (this.gHold > 4) { this.state = down ? 'crouch' : 'idle'; this.vx *= .5; }
        this.blocking = canAct && (this.holdBack() || down || this.gHold > 4);
        break;
      }
      case 'prejump': // short crouch before take-off (anticipation)
        this.vx *= .6;
        if (this.st >= this.timer) { this.sq.v = .085; this.sq.vel = 0; this.vy = 8.4; this.vx = (this.jdir > 0 ? 2.6 : this.jdir < 0 ? -2.4 : 0) * this.face * spd; this.y = .001; this.dj = false; this.setState('jump'); Audio.jump(); this.g.fx.dust(this.x, .3); }
        break;
      case 'run': {
        if (canAct && this.tryAttack(frame)) break;
        if (canAct && pad.take('up', frame, 4)) { this.jdir = 1; this.vy = 8.6; this.vx = 3.4 * this.face * spd; this.y = .001; this.dj = false; this.setState('jump'); Audio.jump(); break; }
        const close = Math.abs(opp.x - this.x) < .8;
        if (!canAct || !this.holdFwd() || close) { this.vx *= .5; this.setState('idle'); break; }
        this.vx = lerp(this.vx, 5.4 * this.face * spd, .25); this.blocking = false;
        if (this.st % 18 === 0) this.g.fx.dust(this.x, .2);
        break;
      }
      case 'sidestep': {
        const u = this.st / this.timer; this.z = this.dodgeDir * SIDESTEP.dist * Math.sin(Math.PI * Math.min(1, u)); this.vx *= .8;
        if (this.st > 12 && canAct && this.tryAttack(frame)) { this.z = 0; break; } // dodge-cancel into a punish
        if (this.st >= this.timer) { this.z = 0; this.setState('idle'); }
        break;
      }
      case 'dash':
        this.vx *= .88; this.blocking = false;
        if (this.st > 5 && canAct && this.tryAttack(frame)) break;
        if (this.st >= this.timer) this.setState(canAct && this.dashFwd && this.holdFwd() ? 'run' : 'idle');
        break;
      case 'jump':
        if (canAct && !this.move && !this.dj && this.st > 5 && pad.take('up', frame, 4)) { // double jump
          this.dj = true; this.djF = 0; this.vy = 7.4; this.vx = (this.holdFwd() ? 2.8 : this.holdBack() ? -2.6 : this.vx * this.face) * this.face * spd;
          Audio.jump(); this.g.fx.ring(new THREE.Vector3(this.x, this.y + .1, this.z), this.c.accent ?? 0xffffff, .55, .3); break;
        }
        if (canAct && !this.move) {
          if (pad.take('lp', frame, 6)) { this.startMove('airPunch'); this.state = 'jump'; }
          else if (pad.take('lk', frame, 6)) { this.startMove('airKick'); this.state = 'jump'; }
        }
        if (this.move) this.advanceMove(frame);
        break;
      case 'land':
        this.vx *= .6; if (this.st >= this.timer) this.setState('idle');
        break;
      case 'attack':
        if (!this.move) { this.setState(this.y > 0 ? 'jump' : 'idle'); break; }
        this.advanceMove(frame);
        break;
      case 'hit': case 'block':
        this.vx *= .86; this.timer--;
        if (this.timer <= 0) { this.setState('idle'); this.combo = 0; this.juggles = 0; this.setMood('neutral'); }
        break;
      case 'air':
        this.spin += (this.vy > 0 ? 6 : 3) * DT;
        break;
      case 'down':
        this.vx *= .85; this.timer--;
        if (this.timer <= 0 || (this.st > 18 && canAct && (pad.take('up', frame, 6) || pad.take('lp', frame, 6) || pad.take('lk', frame, 6)))) this.setState('getup', 22);
        break;
      case 'getup':
        this.timer--; if (this.timer <= 0) { this.setState('idle'); this.combo = 0; this.juggles = 0; this.setMood('neutral'); }
        break;
      case 'ko': this.vx *= .85; break;
      case 'ultLock': this.vx *= .8; break;
      case 'grabbed': { // held in a throw: mash punch or kick in time to break it
        const a = this.opp; this.vx = 0; this.x = a.x + a.face * .62; this.face = -a.face;
        if (this.st <= 20 && (pad.take('lp', frame, 6) || pad.take('lk', frame, 6))) { g.throwBreak(a, this); break; }
        if (a.state !== 'attack' || a.moveName !== 'throwHold') this.setState('idle');
        break;
      }
    }
    if (this.state !== 'sidestep') this.z *= .7;
    // physics
    const inAir = this.y > FLOOR || this.vy > 0;
    if (inAir && this.state !== 'ultLock') {
      this.vy -= (this.state === 'air' ? JUGGLE_GRAV : GRAV) * DT;
      this.x += this.vx * DT; this.y += this.vy * DT;
      if (this.y <= FLOOR) { this.y = FLOOR; this.onLand(); }
    } else {
      this.x += this.vx * DT;
    }
    if (this.state === 'ultLock') { this.y = Math.max(FLOOR, this.y + this.vy * DT); this.vy *= .9; }
    // facing
    if ((ACTIONABLE.has(this.state) || this.state === 'land') && this.grounded()) {
      const f = Math.sign(opp.x - this.x) || this.face; if (f !== this.face && Math.abs(opp.x - this.x) > .25) this.face = f;
    }
  }
  onLand() {
    const v = this.vy; this.vy = 0;
    if (this.state === 'air') {
      this.g.fx.dust(this.x, 1.6); Audio.land(); this.g.shake(.12); this.sq.v = -.13; this.sq.vel = 0;
      if (v < -7) this.g.fx.crack(this.x, 1);
      if (this.hp <= 0) { this.setState('ko'); this.setMood('ko'); this.koBounce = 1; this.g.fx.dust(this.x, 2); }
      else { this.setState('down', 46); }
      this.vx *= .4;
    } else if (this.state === 'ko') { }
    else {
      this.move = null; this.setState('land', 7); this.dropWings(); this.vx *= .3; Audio.land(); this.landPow = clamp(-v / 9, .3, 1.2); this.g.fx.dust(this.x, .7 + this.landPow * .8); this.sq.v = -.05 - this.landPow * .08; this.sq.vel = 0; this.dj = false;
      if (v < -2) this.setMood('neutral');
    }
  }
  tryAttack(frame) {
    const p = this.pad, c = this.c, ms = this.ms;
    if (p.take('ult', frame)) {
      if (this.meter >= 300 && !this.g.cine) { this.g.startUlt(this); return true; }
      if (this.rage && !this.rageUsed && !this.g.cine) { this.g.startUlt(this, true); return true; } // RAGE ART: consumes Rage
    }
    if (p.take('s1', frame)) {
      if (this.spCd > 0) { if (this.pad.bind) this.g.callout('SPECIAL NOT READY', this.idx, THEME.muted, .5); }
      else if (!this.g.projectiles.some(q => q.owner === this && q.kind !== 'trap')) { this.startMove(c.special1); this.spCd = SPECIAL_CD; return true; }
    }
    if (p.take('s2', frame)) {
      const sk = c.sk; if (sk && (sk.kind === 'trap' && this.g.projectiles.some(q => q.owner === this && q.kind === 'trap'))) return false;
      if (sk && sk.kind === 'buff' && this.buff) return false;
      this.startMove(c.special2); return true;
    }
    const down = p.held.down, fwd = this.holdFwd(), back = this.holdBack(), qcf = fwd && !down && frame - (this.dnF ?? -99) <= 12; // ↓ then → within 12 frames
    if (p.take('hp', frame)) { this.startMove(down && ms.dhp ? ms.dhp : fwd ? 'pcrush' : back && ms.bhp ? ms.bhp : ms.hp); return true; } // → U = Power Crush, ← U = guard crusher, ↓ U = low heavy
    if (p.take('lk', frame)) { this.startMove(down ? ms.dlk : qcf && ms.qlk ? ms.qlk : fwd ? ms.flk : back && ms.blk ? ms.blk : ms.lk); return true; }
    if (p.take('lp', frame)) { this.startMove(down ? ms.dlp : qcf && ms.qlp ? ms.qlp : fwd ? ms.flp : back && ms.blp ? ms.blp : ms.lp); return true; }
    return false;
  }
  advanceMove(frame) {
    const m = this.move; this.mf++;
    if (m.lunge) for (const [a, b, v] of m.lunge) if (this.mf >= a && this.mf <= b) this.vx = v * this.face * (this.buff?.kind === 'speed' ? 1.2 : 1);
    let lunging = false; if (m.lunge) for (let i = 0; i < m.lunge.length; i++) { const L = m.lunge[i]; if (this.mf >= L[0] && this.mf <= L[1] + 2) { lunging = true; break; } }
    if (!lunging && !m.air) this.vx *= .8;
    if (m.special && m.specialAt === this.mf) this.g.spawnSpecial(this, m.special);
    if (m.skillAt != null && (Array.isArray(m.skillAt) ? m.skillAt.includes(this.mf) : m.skillAt === this.mf)) this.g.skillFire(this, m.skill);
    if (m.teleportAt === this.mf) this.g.teleportBehind(this, m.skill);
    if (m.quake === this.mf) { this.g.fx.crack(this.x + this.face * .8, .8); this.g.fx.dust(this.x + this.face * .8, 1.2); this.g.shake(.15); Audio.boom(.5); }
    if (m.leap && this.mf === m.leap.f) {
      this.vy = m.leap.vy; this.vx = m.leap.vx * this.face; this.y = .001;
      if (m.dive) { // homing dive: split the distance between the rise and the dive
        const dx = Math.abs(this.opp.x - this.x) - .55, dir = Math.sign(this.opp.x - this.x) || this.face;
        this.vx = clamp(dx * .5 / .33, .5, 5) * dir; this._diveRemain = Math.max(0, dx * .5); this._diveDir = dir;
      }
      if (m.wings && !this.wings) { this.wings = makeProp('wings', 1); this.wings.position.set(0, .15, -.15); this.h.j.chest.add(this.wings); }
    }
    if (m.dive && this.mf === m.dive.f) {
      const dx = Math.abs(this.opp.x - this.x) - .5, dir = Math.sign(this.opp.x - this.x) || this._diveDir || this.face;
      const tLand = (m.dive.vy + Math.sqrt(m.dive.vy * m.dive.vy + 2 * GRAV * Math.max(.2, this.y))) / GRAV;
      this.vy = m.dive.vy; this.vx = clamp(Math.max(0, dx) / Math.max(.12, tLand), 2, 13) * dir; this.face = dir;
    }
    // throws: pressing punch + kick together turns the first frames of a normal into a grab
    if (this.mf <= 2 && !m.air && (this.moveName === this.ms.lp || this.moveName === this.ms.lk || this.moveName === this.ms.flp || this.moveName === this.ms.flk)) {
      const other = (this.moveName === this.ms.lp || this.moveName === this.ms.flp) ? 'lk' : 'lp';
      if (this.pad.take(other, frame, 3)) { this.startMove('throw'); return; }
    }
    if (m.grab && this.mf >= m.grab[0] && this.mf <= m.grab[1] && !this._grabTried) {
      const o = this.opp, d = Math.abs(o.x - this.x);
      if (d < 1.05 && o.grounded() && o.vulnerable() && !o.isAttacking() && !['air', 'down', 'getup'].includes(o.state)) { this._grabTried = true; this.g.startThrow(this, o); return; }
    }
    if (m.toss && this.mf === m.toss) this.g.finishThrow(this);
    if (this.wings) this.wings.rotation.z = Math.sin(this.mf * .6) * .2;
    if (m.rushFx && m.special && this.connected && !this._rushPop) { this._rushPop = true; this.g.fx.sparks(this.limbPoint('haR', new THREE.Vector3()), m.special.color, 30, 5, .08); }
    if (m.flame && this.mf >= m.flame[0] && this.mf <= m.flame[1]) this.flameStep();
    if (m.hits) this.checkHits();
    // string cancels
    if (m.cancel && this.g.fighting && (!m.hitOnly || this.connected)) {
      const cw = m.cw || (m.hits ? m.hits[0].f0 : 4);
      if (this.mf >= cw && this.mf <= m.total - 2) {
        for (const b in m.cancel) if (this.pad.take(b, frame, 10)) { this.startMove(m.cancel[b]); return; }
      }
    }
    if (this.mf >= m.total && !m.air) {
      this.move = null; this.setState(m.crouch && this.pad.held.down ? 'crouch' : 'idle'); this.setMood('neutral');
    }
    if (m.air && this.mf >= m.total) { this.move = null; if (this.state === 'attack') this.setState(this.y > 0 ? 'jump' : 'idle'); this.dropWings(); }
  }
  limbPoint(limb, out) {
    const o = LIMB_OFS[limb] || [0, 0, 0]; out.set(o[0], o[1], o[2]);
    return this.h.j[limb].localToWorld(out);
  }
  checkHits() {
    const m = this.move, opp = this.opp;
    for (let i = 0; i < m.hits.length; i++) {
      const h = m.hits[i];
      if (this.mf < h.f0 || this.mf > h.f1 || this.hitDone.has(i)) continue;
      const p = this.limbPoint(h.limb, _wp);
      if (opp.dodging()) { // would it have hit? then it's a successful dodge
        const save = opp.state; opp.state = 'idle'; const would = opp.hurtTest(p, h.r + .1); opp.state = save;
        if (would) { this.hitDone.add(i); this.g.onDodge(opp, this); }
        continue;
      }
      if (!opp.vulnerable()) continue;
      let hp = opp.hurtTest(p, h.r);
      if (!hp) { // point-blank: also test the middle of the striking limb (forearm / shin)
        const parent = LIMB_PARENT[h.limb];
        if (parent) { const mid = this.h.j[parent].getWorldPosition(_wp2).lerp(p, .5); hp = opp.hurtTest(mid, h.r * .9); }
      }
      if (hp) { this.hitDone.add(i); this.g.resolveHit(this, opp, h, hp); }
    }
  }
  hurtTest(p, r) {
    if (this.state === 'air') r += .1; // juggles are a bit more forgiving
    for (const hp of this.hurtPts) {
      hp.p.copy(hp.o); hp.j.localToWorld(hp.p);
      const dx = hp.p.x - p.x, dy = hp.p.y - p.y;
      if (dx * dx + dy * dy < (hp.r + r) * (hp.r + r)) return hp.p.clone().lerp(p, .5);
    }
    return null;
  }
  flameStep() {
    const g = this.g, hand = this.limbPoint('haR', _wp), col = this.move.skill?.color;
    g.fx.flame(hand, this.face, col);
    if (this.mf % 3 === 0) Audio.fire();
    if (this.mf % 7 === 0) {
      const opp = this.opp, dx = (opp.x - hand.x) * this.face;
      if (dx > -.1 && dx < 2.0 && opp.y < 1.4 && opp.vulnerable()) {
        const pt = new THREE.Vector3(opp.x, hand.y, 0);
        g.resolveHit(this, opp, H({ dmg: 14, lvl: 'm', hs: 16, bs: 10, kb: .8, stop: 2, pow: .4, chip: .25, fire: true }), pt);
      }
    }
  }

  // ---- visuals, every render frame ----
  T(a, b, t) { this.anim.target(this.pz(a), b ? this.pz(b) : null, t); }
  animate(dt, t) {
    const A = this.anim, s = this.state;
    if (this.frozen > 0) dt = 0; // Blue Screen Freeze: pose locks in place
    let k = 14;
    A.extra.identity();
    const bob = STYLE_BOB[this.style] || STYLE_BOB.street;
    switch (s) {
      case 'idle': { const b = .5 + .5 * Math.sin(t * bob[0] + this.idx); this.T('guard', 'guardBreath', b); k = 9 + bob[1] * 3;
        if (this.blocking && this.opp.isAttacking()) { this.T('block'); k = 26; } break; }
      case 'walk': {
        const fwd = this.vx * this.face;
        if (this.blocking && this.opp.isAttacking()) { this.T('block'); k = 26; break; }
        this.T('guard'); k = 12;
        this.walkPh += fwd * dt / .62;
        for (const [side, base, off] of (WALK_FEET ||= [['L', FL0, 0], ['R', FR0, .5]])) {
          let q = (this.walkPh + off) % 1; if (q < 0) q += 1;
          let z, lift;
          if (q < .5) { const u = q / .5; z = base[1] + .16 * (-1 + 2 * ease.io(u)); lift = Math.sin(u * Math.PI) * .07; }
          else { const u = (q - .5) / .5; z = base[1] + .16 * (1 - 2 * u); lift = 0; }
          A.setFoot(side, base[0], z, lift);
        }
        A.tHip.y += Math.abs(Math.sin(this.walkPh * Math.PI * 2)) * .015;
        break;
      }
      case 'crouch': this.T(this.holdBack() || this.opp.isAttacking() || this.gHold > 4 ? 'crouchBlock' : 'crouch'); k = 16; break;
      case 'prejump': this.T('crouch'); A.tHip.y -= .05; k = 34; break;
      case 'run': {
        const fwd = Math.abs(this.vx); this.T('run'); k = 14;
        this.walkPh += fwd * dt / 1.25;
        for (const [side, , off] of (WALK_FEET ||= [['L', FL0, 0], ['R', FR0, .5]])) {
          let q = (this.walkPh + off) % 1; if (q < 0) q += 1;
          let z, lift;
          if (q < .45) { const u = q / .45; z = .02 + .34 * (-1 + 2 * ease.io(u)); lift = Math.sin(u * Math.PI) * .17; }
          else { const u = (q - .45) / .55; z = .02 + .34 * (1 - 2 * u); lift = 0; }
          A.setFoot(side, side === 'L' ? .1 : -.1, z, lift);
        }
        A.tHip.y += Math.abs(Math.sin(this.walkPh * Math.PI * 2)) * .04 - .05;
        break;
      }
      case 'sidestep': this.T('sidestep'); k = 22; break;
      case 'dash': this.T(this.dashFwd ? 'dash' : 'getup'); k = 20; break;
      case 'jump': case 'land':
        if (this.move && s === 'jump') { this.sampleMove(); k = this.move.k || 26; }
        else if (s === 'jump') { // rise (stretched) → apex (tucked) → fall (legs reaching down)
          if (this.vy > 2.5) this.T('jumpRise', 'jump', clamp((8.4 - this.vy) / 6, 0, 1));
          else if (this.vy > -2.5) this.T('jump');
          else this.T('jump', 'jumpFall', clamp((-this.vy - 2.5) / 4, 0, 1));
          k = 16;
        }
        else { const u = this.st / this.timer; this.T('crouch', 'guard', ease.io(u)); A.tHip.y -= .07 * this.landPow * (1 - u); k = 28; }
        break;
      case 'attack': { // snap on the strike, ease into the wind-up and the recovery (anticipation + follow-through)
        this.sampleMove(); const m = this.move; k = m ? (m.k || 26) : 20;
        if (m && m.hits && m.hits.length) { const f0 = m.hits[0].f0, f1 = m.hits[m.hits.length - 1].f1; k = this.mf < f0 - 2 ? Math.max(18, k * .85) : this.mf <= f1 + 1 ? Math.max(42, k * 1.5) : 13; }
        break;
      }
      case 'hit': { const u = clamp(this.timer / 14, 0, 1); this.T('guard', this.react, u); k = this.st < 3 ? 40 : 14; break; }
      case 'block': this.T(this.react === 'crouchBlock' ? 'crouchBlock' : 'block'); k = 30; break;
      case 'air': this.T('air'); k = 12; break;
      case 'down': this.T('down'); k = 9; break;
      case 'getup': this.T('getup', 'guard', 1 - this.timer / 22); k = 12; break;
      case 'ko': this.T('ko'); k = 13; break;
      case 'ultLock': this.T(this.react); k = 30; break;
      case 'grabbed': this.T('hitHigh', 'stagger', .5); k = 24; break;
      case 'intro': { const u = this.st / 60; if (u < .35 && !this.g.cine) { this.T('relax'); k = 10; } else { this.T(this.introPose || this.c.intro); k = 7; } break; }
      case 'win': { this.T(this.winPose || this.c.wins[0]); k = 8; break; }
    }
    // idle weight shift / win bounce feed the hip target before solving
    if (s === 'idle') { A.tHip.x += Math.sin(t * .8 + this.idx * 2) * .022 + Math.sin(t * .31 + this.idx) * .01; A.tHip.y += Math.sin(t * 1.6 + this.idx) * .006; }
    if (s === 'win') { const ph = (t * 1.6) % 1; A.tHip.y += -Math.abs(Math.sin(ph * Math.PI)) * .05 + .02; }
    A.apply(dt, k);
    const J = this.h.j;
    if (dt > 0) this.secondary(dt, t, s);
    if ((s === 'intro' || s === 'win') && (this.introPose === 'wave' || this.winPose === 'wave')) { _q.setFromAxisAngle(_zAxis, Math.sin(t * 9) * .45); J.elR.quaternion.multiply(_q); }
    if (this.h.face.toy || this.h.face.real) { // natural blinking
      this.blinkT = (this.blinkT ?? rand(1, 4)) - dt;
      const closed = this.blinkT < 0;
      if (this.blinkT < -.11) this.blinkT = rand(2, 5);
      const base = this.h.face.lidBase ?? .22;
      if (this.h.face.real) this.h.face.setLid(closed && dt > 0 ? 1 : base); else for (const l of this.h.face.lids) l.scale.y = closed && dt > 0 ? 1 : base;
    }
    // root transform
    const targetYaw = this.g.resultFocus === this && Menu.cur === 'results' ? -.25 : this.face * Math.PI / 2; // the winner turns to the camera
    const turnK = (ACTIONABLE.has(s) || s === 'land' || s === 'idle') ? 14 : 4;
    this.yaw = lerp(this.yaw, targetYaw, damp(turnK, dt));
    const al = this.g.alpha, r = this.h.root;
    r.position.set(lerp(this.px ?? this.x, this.x, al), lerp(this.py ?? this.y, this.y, al), lerp(this.pzz ?? this.z, this.z, al)); r.rotation.y = this.yaw;
    if (this.g.hitstop > 0 && (s === 'hit' || s === 'air' || s === 'block')) r.position.x += (Math.random() - .5) * (s === 'block' ? .015 : .035); // impact shudder
    if (this.jerk) { r.position.x += this.jerk; this.jerk *= Math.exp(-dt * 13); if (Math.abs(this.jerk) < .001) this.jerk = 0; } // snaps back on impact, holds through hit-stop
    { const fl = clamp((this.flashT - this.g.t) / .085, 0, 1); // white hit flash
      if (fl > 0 || this._fl) { for (const e of this.fmats) { e.m.emissive.copy(e.c).multiplyScalar(e.i * (1 - fl)).lerp(_white, fl * .9); e.m.emissiveIntensity = fl > 0 ? 1 : e.i; if (fl <= 0) e.m.emissive.copy(e.c); } this._fl = fl > 0; } }
    // contact shadow stays on the floor and shrinks with height; aura when the ultimate is ready
    this.shadow.position.set(0, .012 - r.position.y, 0); const hgt = clamp(r.position.y / 2.2, 0, .7);
    this.shadow.scale.setScalar((s === 'ko' || s === 'down' ? 1.7 : 1) * (1 - hgt * .6)); this.shadow.material.opacity = .55 * (1 - hgt);
    const auraOn = (this.meter >= 300 || this.rage) && this.g.screen === 'fight';
    if (this.rim) { const fl2 = clamp((this.flashT - this.g.t) / .085, 0, 1); this.rim.rimGain.value = GFX.calm ? .6 : 1 + fl2 * 2.5 + (auraOn ? .6 + Math.sin(t * 7) * .4 : 0); }
    this.aura.material.color.set(this.rage && this.meter < 300 ? 0xff2020 : (this.c.accent ?? 0xffffff));
    this.aura.material.opacity = lerp(this.aura.material.opacity, auraOn ? .3 + Math.sin(t * 7) * .1 : 0, damp(6, dt || .016));
    this.aura.visible = this.aura.material.opacity > .01; this.aura.position.set(0, 1.0, 0); this.aura.scale.set(2.1 + Math.sin(t * 5) * .1, 2.7, 1);
    // whole-body rotations: spins, cartwheels, flips (pivot at the hips), and the juggle backflip
    const rig = this.h.rig, m = s === 'attack' || (s === 'jump' && this.move) ? this.move : null, piv = LEG.hip;
    rig.rotation.set(0, 0, 0); rig.position.set(0, 0, 0);
    if (m && m.spin) rig.rotation.y = -Math.PI * 2 * m.spin[2] * ease.io(this.prog(m.spin));
    else if (m && m.roll) { const a = Math.PI * 2 * ease.io(this.prog(m.roll)); rig.rotation.z = a; rig.position.set(piv * Math.sin(a), piv - piv * Math.cos(a), 0); }
    else if (m && m.flip) { const a = -Math.PI * 2 * ease.io(this.prog(m.flip)); rig.rotation.x = a; rig.position.set(0, piv - piv * Math.cos(a), -piv * Math.sin(a)); }
    else if (s === 'jump' && this.djF < 26 && !m) { const a = -Math.PI * 2 * ease.io(this.djF / 26); rig.rotation.x = a; rig.position.set(0, piv - piv * Math.cos(a), -piv * Math.sin(a)); }
    else if (s === 'ko' && this.koBounce > 0) { this.koBounce = Math.max(0, this.koBounce - dt * 2.2); rig.position.y = Math.abs(Math.sin(this.koBounce * Math.PI * 2)) * this.koBounce * .14; }
    else if (s === 'air') { this.airRot = lerp(this.airRot || 0, -Math.min(this.spin, 1.0), damp(8, dt)); rig.rotation.x = this.airRot; }
    else this.airRot = lerp(this.airRot || 0, 0, damp(10, dt)), rig.rotation.x = this.airRot;
    if (dt > 0) { const q = this.sq; q.vel += (-q.v * 300 - q.vel * 15) * dt; q.v += q.vel * dt; }
    { const sv = clamp(this.sq.v, -.16, .12), b = this.rigBase; rig.scale.set(b * (1 - sv * .45), b * (1 + sv), b * (1 - sv * .45)); }
    r.updateMatrixWorld(true);
    // aura: ultimate ready, buffed, or in RAGE (red)
    if (dt > 0 && (this.meter >= 300 || this.buff || this.rage || this.boss) && this.g.screen === 'fight' && Math.random() < (GFX.level === 'low' ? .25 : .7)) {
      const c = _auraC.set(this.buff ? this.c.sk.color : this.rage && this.meter < 300 ? 0xff2020 : this.c.accent);
      this.g.fx.p.emit(this.x + rand(-.35, .35), rand(.1, 1.7), this.z + rand(-.3, .3), 0, rand(.8, 2), 0, rand(.4, .8), .09, 0, c.r, c.g, c.b, -1, .5);
    }
    if (dt > 0 && this.slowT > 0 && Math.random() < .5) this.g.fx.p.emit(this.x + rand(-.4, .4), rand(.3, 1.8), this.z, 0, .2, 0, .6, .12, 0, .6, .4, 1);
    // pooled motion trail on kicks / spinning moves (05e_trails.js)
    Trails.update(this, m, dt);
  }
  // procedural layers on top of the pose: momentum lean, hit recoil, breathing, walk/run arm swing
  secondary(dt, t, s) {
    const J = this.h.j, sp = this.sp, fv = this.vx * this.face;
    const acc = clamp((fv - this._fv) / dt, -60, 60); this._fv = fv;
    const tgt = LEAN_STATES.has(s) ? clamp(-acc * .006, -.22, .22) : 0;
    sp.leanV += ((tgt - sp.lean) * 110 - sp.leanV * 11) * dt; sp.lean += sp.leanV * dt;
    sp.recV += (-sp.rec * 170 - sp.recV * 10) * dt; sp.rec += sp.recV * dt;
    addRot(J.spine.quaternion, _xAxis, sp.lean * .45 + sp.rec * .35);
    addRot(J.chest.quaternion, _xAxis, sp.lean * .35 + sp.rec * .5);
    addRot(J.head.quaternion, _xAxis, -sp.lean * .4 + sp.rec * .9);
    if (s === 'attack' && this.move && this.move.hits && this.move.hits[0]) { // anticipation: pull the striking side back before the hit, overshoot after
      const h0 = this.move.hits[0], lb = h0.limb || '', side = RE_LIMB_R.test(lb) ? -1 : RE_LIMB_L.test(lb) ? 1 : 0, kick = RE_KICK.test(lb);
      let a = 0; if (this.mf < h0.f0) a = -Math.sin(clamp(this.mf / Math.max(1, h0.f0), 0, 1) * Math.PI * .5) * .16; else if (this.mf <= h0.f1 + 6) a = Math.sin(clamp((this.mf - h0.f0) / (h0.f1 + 6 - h0.f0), 0, 1) * Math.PI) * .1;
      if (side) addRot(J.chest.quaternion, _yAxis, a * side * (kick ? .5 : 1));
      addRot(J.spine.quaternion, _xAxis, (this.mf < h0.f0 ? -1 : 1) * Math.abs(a) * .35);
    }
    if (s === 'idle' || s === 'intro') { const b = Math.sin(t * 2.3 + this.idx); addRot(J.head.quaternion, _yAxis, Math.sin(t * .45 + this.idx * 3) * .05); addRot(J.chest.quaternion, _xAxis, b * .022); addRot(J.shL.quaternion, _xAxis, -b * .03); addRot(J.shR.quaternion, _xAxis, -b * .03); addRot(J.head.quaternion, _xAxis, -b * .018); }
    if (s === 'walk' || s === 'run') {
      const ph = Math.sin(this.walkPh * Math.PI * 2), amp = s === 'run' ? 1 : .45;
      addRot(J.shL.quaternion, _xAxis, ph * .55 * amp); addRot(J.shR.quaternion, _xAxis, -ph * .55 * amp);
      addRot(J.chest.quaternion, _yAxis, ph * .1 * amp); addRot(J.hips.quaternion, _yAxis, -ph * .08 * amp); addRot(J.head.quaternion, _yAxis, -ph * .06 * amp);
    }
    if (s === 'win') { // looping celebration on top of the win pose
      const w = this.winPose || this.c.wins[0], ph = t * 3.2;
      if (w === 'win1' || w === 'point') { addRot(J.shR.quaternion, _xAxis, Math.sin(ph * 1.4) * .35); addRot(J.elR.quaternion, _xAxis, -Math.max(0, Math.sin(ph * 1.4)) * .6); }
      else if (w === 'win2') { const f = Math.sin(ph * 1.1); addRot(J.elL.quaternion, _xAxis, f * .35); addRot(J.elR.quaternion, _xAxis, f * .35); addRot(J.chest.quaternion, _xAxis, -Math.abs(f) * .08); }
      else if (w === 'armsCross') { addRot(J.head.quaternion, _xAxis, Math.sin(ph * .9) * .12); addRot(J.chest.quaternion, _yAxis, Math.sin(ph * .45) * .1); }
      else if (w === 'taunt') { addRot(J.shR.quaternion, _yAxis, Math.sin(ph * 1.6) * .25); addRot(J.head.quaternion, _yAxis, Math.sin(ph * .8) * .15); }
      else addRot(J.chest.quaternion, _yAxis, Math.sin(ph * .6) * .12);
    }
  }
  prog(rng) { return clamp((this.mf - rng[0]) / (rng[1] - rng[0]), 0, 1); }
  sampleMove() {
    const m = this.move, a = m.anim, f = this.mf;
    let i = 0; while (i < a.length - 1 && a[i + 1][0] <= f) i++;
    if (i >= a.length - 1) { this.T(a[a.length - 1][1]); return; }
    const k0 = a[i], k1 = a[i + 1], u = (f - k0[0]) / (k1[0] - k0[0]);
    this.T(k0[1], k1[1], (ease[k1[2] || 'out'])(clamp(u, 0, 1)));
  }
}

