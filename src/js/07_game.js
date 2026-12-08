// ===== 07_game.js =====
// ---------- game ----------
const ANN = $('announce');
// HUD writes go through hudSet: a value that didn't change since the last frame never touches the DOM (no style/layout work)
const _hudC = new WeakMap();
function hudSet(el, prop, v) { let c = _hudC.get(el); if (!c) _hudC.set(el, c = {}); if (c[prop] === v) return; c[prop] = v; if (prop === 'text') el.textContent = v; else el.style[prop] = v; }
const STAGE_HALF = 14, MAX_SEP = 9;
class GameCore {
  constructor() {
    this.scene = scene; this.fx = new FX(); this.f = []; this.projectiles = [];
    this.pads = [new Pad(BINDS[0], 0), new Pad(BINDS[1], 1)];
    this.mode = 'cpu'; this.level = 'NORMAL'; this.stage = 0; this.sel = ['jensen', 'elon'];
    this.screen = 'title'; this.fighting = false; this.cine = null; this.hitstop = 0; this.slow = 0; this.slowScale = 1;
    this.frameNo = 0; this.acc = 0; this.alpha = 1; this.t = 0; this.shakeAmt = 0; this.camPos = new THREE.Vector3(0, 1.6, 7); this.camLook = new THREE.Vector3(0, 1, 0);
    this.round = 1; this.timer = 90; this.timerAcc = 0; this.paused = false; this.cpu = null; this.events = [];
    this.trainingInfo = { last: 0, hits: 0 }; this.portraits = {}; this.temps = []; this._fov = { m: 1 };
  }
  updateTemps(dt) {
    for (const t of this.temps) { t.life -= dt; if (t.beam) t.m.traverse(o => { if (o.material) o.material.opacity = Math.max(0, t.life / .35); }); if (t.life <= 0) scene.remove(t.m); }
    this.temps = this.temps.filter(t => t.life > 0);
  }
  spawnFighters(k1, k2) {
    for (const f of this.f) { scene.remove(f.h.root); disposeTree(f.h.root); }
    this.f = [new Fighter(this, 0, k1, false), new Fighter(this, 1, k2, k1 === k2)];
    this.f[0].pad = this.pads[0];
    if (this.mode === '2p') { this.f[1].pad = this.pads[1]; this.cpu = null; }
    else { this.f[1].pad = new Pad(null); this.cpu = new CPU(this.f[1], this.level, this.mode === 'training'); }
    { const an = gfxAniso(); for (const f of this.f) f.h.root.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; // fighter + imported model textures: sharp at an angle too
      for (const m of ms) for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) if (t && t.isTexture && t.anisotropy < an) { t.anisotropy = an; t.needsUpdate = true; } }); }
    this.warmGhosts(); this.prewarmHUD();
  }
  // the HUD's first paint (layers, gradients, glyphs, portraits) costs ~200 ms of GPU raster on integrated graphics, and a
  // display:none HUD loses its painted tiles. Once fighters are picked the HUD stays resident at 0.2% opacity (invisible, no
  // pointer events) instead of display:none, so the match start shows it without a hitch
  prewarmHUD() { this._hudWarm = true; try { this.updateHUD(true); } catch (e) { } this.hudWarmStyle(!$('hud').classList.contains('on')); }
  hudWarmStyle(warm) { const el = $('hud').style; if (warm) { el.display = 'block'; el.opacity = '.002'; el.animation = 'none'; } else el.display = el.opacity = el.animation = ''; }
  // the additive "ghost" shader (afterimages, ult ghosts) carries the fighters' mesh flags in its program key: build it in the
  // background as soon as fighters exist (loading screen, character select), not at the first dodge or at match start
  warmGhosts() {
    try {
      const mt = this._ghostMat || (this._ghostMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      const warm = new THREE.Group(); for (const f of this.f) { const gh = f.h.root.clone(true); gh.traverse(o => { if (o.userData.shadowProxy) { o.visible = false; return; } if (o.isMesh) o.material = mt; }); warm.add(gh); }
      const prevRT = renderer.getRenderTarget(); if (GFX.level === 'high' || GFX.level === 'ultra') renderer.setRenderTarget(composer.readBuffer);
      try { if (renderer.compileAsync) renderer.compileAsync(warm, camera, scene).catch(() => { }); else renderer.compile(warm, camera, scene); } finally { renderer.setRenderTarget(prevRT); }
    } catch (e) { }
  }
  later(sec, fn) { this.events.push({ t: this.t + sec, fn }); }
  // ----- round flow -----
  startMatch() {
    this.events = [];
    for (const f of this.f) renderPortrait(f.key, 512); // pre-render hi-res cut-in portraits (cached)
    for (const f of this.f) { f.wins = 0; f.meter = this.mode === 'training' ? 300 : 0; f.stats = { maxCombo: 0, dmg: 0, parries: 0, dodges: 0, ults: 0 }; }
    this.round = 1; this.showHUD(true); Audio.playSong(SONGS[STAGES[this.stage].song]); this.startRound(true);
    // pre-warm every shader the fight will need (scene + the additive afterimage/finisher ghosts), so no hitch on the first dodge or ultimate
    try { const warm = new THREE.Group(), mt = this._ghostMat || (this._ghostMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      for (const f of this.f) { const gh = f.h.root.clone(true); gh.traverse(o => { if (o.userData.shadowProxy) { o.visible = false; return; } if (o.isMesh) o.material = mt; }); warm.add(gh); }
      // every prop the two fighters' specials and ultimates can spawn, so the first special never stutters
      const props = new Set(['rings', 'ring']); for (const f of this.f) { const c = f.c; if (c.sp && c.sp.prop) props.add(c.sp.prop + '|' + (c.sp.color ?? 0xffffff)); const u = c.ult || {}; if (u.fin && u.fin.prop) props.add(u.fin.prop + '|' + (u.fin.color ?? 0xffffff)); if (u.rain && u.rain.prop) props.add(u.rain.prop + '|' + (u.rain.color ?? 0xffffff)); }
      for (const p of props) { try { const [k, col] = p.split('|'); warm.add(makeProp(k, 1, +(col ?? 0xffffff))); } catch (e) { } }
      // compiled against the scene's lights without ever being added to it: the full-detail ghost clones are never drawn or shadow-rendered while the shaders build
      // HIGH/ULTRA draw through the composer into a linear render target: compile those variants (not the canvas ones) or every program builds twice
      const prevRT = renderer.getRenderTarget(); if (GFX.level === 'high' || GFX.level === 'ultra') renderer.setRenderTarget(composer.readBuffer);
      // only what the fight draws: hidden top-level objects (the opening cinematic's set, menus' 3D bits) are detached for the
      // synchronous program-creation part of compile, otherwise their never-drawn variants get built (and stall) at match start
      const hidden = scene.children.filter(o => !o.visible); for (const o of hidden) scene.remove(o);
      try { if (renderer.compileAsync) { renderer.compileAsync(scene, camera).catch(() => { }); renderer.compileAsync(warm, camera, scene).catch(() => { }); } else { renderer.compile(scene, camera); renderer.compile(warm, camera, scene); } } finally { renderer.setRenderTarget(prevRT); for (const o of hidden) scene.add(o); } } catch (e) { }
  }
  clearProjectiles() { for (const p of this.projectiles) scene.remove(p.mesh); this.projectiles = []; for (const t of this.temps) scene.remove(t.m); this.temps = []; $('callouts').innerHTML = ''; }
  startRound(intro) {
    this.fighting = false; this.endCine(); this.clearProjectiles();
    this.f[0].reset(-1.7, 1); this.f[1].reset(1.7, -1); animStop(this._fov); this._fov.m = 1; this.timer = 90; this.timerAcc = 0; this.slow = 0; this.koDone = false; Replay.reset();
    for (const f of this.f) f.pad.clear();
    this.updateHUD(true);
    if (this.mode === 'training') { this.fighting = true; return; }
    if (intro) {
      for (const f of this.f) { f.setState('intro'); f.introPose = f.c.intro; }
      this.introCam = 0;
      this.later(.4, () => Audio.say(`${this.f[0].c.full} versus ${this.f[1].c.full}`, 1, .6));
      this.later(2.6, () => { for (const f of this.f) f.setState('idle'); this.introCam = null; this.announceRound(); });
    } else this.announceRound();
  }
  announceRound() {
    const final = this.f[0].wins === 1 && this.f[1].wins === 1;
    roundCall(final ? 'FINAL ROUND' : 'ROUND ' + this.round); Audio.say(final ? 'Final round' : 'Round ' + this.round); Audio.boom(.5);
    this.later(1.35, () => { fightCall(); Audio.say('Fight!', 1.1, .7); Audio.boom(.9); this.flash(.3); this.shake(.18); arenaHype(.8); Audio.cheer(.8); this.fighting = true; });
  }
  announce(text, dur = 1, ko = false) {
    ANN.textContent = text; ANN.classList.toggle('ko', ko); ANN.classList.add('show');
    clearTimeout(this._annT); this._annT = setTimeout(() => ANN.classList.remove('show'), dur * 1000);
  }
  onKO(loser) {
    if (this.koDone) return; this.koDone = true; this.fighting = false; this.lastRoundKO = true; Replay.mark(this.t);
    const winner = loser.opp; this.slow = 1.8; this.slowScale = .25; this.hitstop = Math.max(this.hitstop, 9); // freeze on the final blow, then slow motion
    koSplash(); Audio.say('K.O.!', .8, .5); Audio.koBoom(); this.flash(.85); this.shake(.45); arenaHype(1.3);
    animStop(this._fov); anim(this._fov, { m: .87 }, { duration: 1100, easing: 'outExpo' }); // camera pushes in on the K.O.
    this.koCam = { target: loser, t: 0 };
    this.later(2.6, () => this.endRound(winner));
  }
  timeUp() {
    this.fighting = false; this.lastRoundKO = false; const [a, b] = this.f;
    this.announce('TIME!', 1.4); Audio.say('Time!');
    this.later(1.6, () => this.endRound(a.hp === b.hp ? null : a.hp > b.hp ? a : b));
  }
  endRound(winner) {
    this.koCam = null; animStop(this._fov); anim(this._fov, { m: 1 }, { duration: 700, easing: 'inOutQuad' });
    if (winner) arenaHype(.9);
    if (winner) {
      winner.wins++;
      if (winner.state !== 'ko') { winner.setState('win'); winner.winPose = winner.c.wins[winner.wins - 1] || winner.c.wins[0]; winner.setMood('happy'); }
    }
    this.updateHUD(true);
    const champ = this.f.find(f => f.wins >= 2);
    if (champ) {
      this.later(.4, () => { this.announce(champ.c.name + ' WINS', 2.4); Audio.say(champ.c.full + ' wins. ' + pick(champ.c.quotes), .95, .6); });
      // instant replay of the match-winning blow, then results (skippable with any key)
      this.later(1.9, () => { if (this.mode !== 'training' && !this.noRender && this.lastRoundKO) Replay.play(this, () => this.results(champ)); else this.later(1.6, () => this.results(champ)); });
    } else {
      if (winner) this.later(.3, () => this.announce('ROUND TO ' + winner.c.name, 1.4));
      this.round++; this.later(2.4, () => this.startRound(false));
    }
  }
  // ----- combat -----
  resolveHit(src, def, h, point) {
    const att = src.projectile ? src.owner : src;
    const dir = Math.sign(def.x - src.x) || att.face;
    const crouch = def.pad.held.down || def.state === 'crouch';
    const canBlock = (ACTIONABLE.has(def.state) || def.state === 'block') && def.grounded() && (src.x - def.x) * def.face > 0;
    const holding = def.holdBack() || def.pad.held.down;
    src.connected = true;
    // --- power crush: armored startup absorbs a high/mid hit (takes reduced damage, keeps attacking) ---
    if (def.state === 'attack' && def.move?.armor && def.mf >= def.move.armor[0] && def.mf <= def.move.armor[1] && h.lvl !== 'l' && !h.unblockable) {
      const dmg = Math.max(1, Math.round(h.dmg * (h.fixed ? 1 : HP_SCALE) * att.c.dmg * .5)); def.hp = Math.max(1, def.hp - dmg); this.dmgPop(point, dmg, false);
      this.hitstop = 6; this.fx.sparks(point, 0xffb030, 26, 4, .07); this.fx.ring(point, 0xffb030, 1, .25); Audio.block(); Audio.hit(.6);
      if (!def._crushCalled) { def._crushCalled = true; this.callout('POWER CRUSH', def.idx, THEME.energy, .9); }
      return false;
    }
    // --- counter stance (Third Law Counter / One More Thing) ---
    if (def.state === 'attack' && def.move?.counter && def.mf >= def.move.counter[0] && def.mf <= def.move.counter[1] && !h.unblockable && !src.projectile) {
      const sk = def.move.skill; this.callout('COUNTER!', def.idx, '#' + new THREE.Color(sk.color).getHexString(), 1);
      this.slow = .35; this.slowScale = .3; this.flash(.5); Audio.hit(1.8); Audio.say(def.key === 'jobs' ? 'One more thing.' : 'Equal and opposite!', 1.1, .7);
      def.startMove('ctrStrike'); def.face = Math.sign(att.x - def.x) || def.face;
      this.resolveHit(def, att, H({ dmg: sk.dmg, lvl: 'm', hs: 30, kb: 1.4, launch: 7, stop: 14, pow: 2, unblockable: true, color: sk.color }), att.limbPoint('chest', new THREE.Vector3()));
      return false;
    }
    // --- parry: tapped back within 6 frames before the hit ---
    const backBtn = def.face > 0 ? 'left' : 'right', tap = def.pad.buf[backBtn];
    const cpuParry = def.pad.bind !== null || (this.cpu && this.cpu.f === def && !this.cpu.dummy && Math.random() < this.cpu.L.read * .22);
    if (canBlock && cpuParry && !h.unblockable && h.lvl !== 'l' && tap != null && this.frameNo - tap <= 5 && def.holdBack()) {
      def.pad.buf[backBtn] = null; def.setState('block', 6); def.react = 'block';
      def.stamina = Math.min(STAMINA.max, def.stamina + 10); def.meter = Math.min(300, def.meter + 25); def.stats.parries++;
      if (!src.projectile) { att.move = null; att.setState('hit', 26); att.react = 'stagger'; att.vx = -dir * 1.5; }
      this.hitstop = 10; this.fx.parry(point); Audio.parry(); this.callout('PARRY!', def.idx, THEME.silver, .9); this.shake(.1);
      return false;
    }
    let blocked = false;
    if (canBlock && holding && !h.unblockable) blocked = h.lvl === 'l' ? crouch : h.lvl === 'm' ? !crouch : true;
    if (blocked) {
      const cost = (8 + h.dmg * .2) * (h.gb || 1); // guard crushers (h.gb) drain much more stamina
      if (def.stamina < cost) { // --- guard break ---
        def.stamina = 0; def.stamDelay = 70; def.setState('hit', 44); def.react = 'guardBreak'; def.vx = dir * 1.6; def.setMood('hurt');
        this.hitstop = 12; this.fx.shatter(point); Audio.shatter(); this.callout('GUARD BROKEN', def.idx, THEME.accent, 1.1); this.shake(.25); this.impact();
        return false;
      }
      def.useStamina(cost);
      if (this.mode === 'training' && !src.projectile && att.move) Object.assign(this.trainingInfo, { move: MOVE_NAMES[att.moveName] || att.moveName, start: att.move.hits?.[0]?.f0, adv: h.bs - (att.move.total - att.mf), advType: 'BLOCK' });
      def.setState('block', h.bs); def.react = crouch ? 'crouchBlock' : 'block'; def.vx = dir * h.kb * .75;
      if (Math.abs(att.x - def.x) < 1.2 && !src.projectile) att.vx = -dir * .8;
      if (h.chip) { const cd = Math.min(def.hp - 1, h.dmg * h.chip * (h.fixed ? 1 : HP_SCALE)); if (cd > 0) { att.stats.dmg += Math.round(cd); def.hp -= cd; } }
      this.hitstop = Math.max(3, Math.round(h.stop * .6)); this.fx.block(point); Audio.block(); if (def.sp) def.sp.recV -= 2.5;
      def.meter = Math.min(300, def.meter + 15); att.meter = Math.min(300, att.meter + 10);
      return false;
    }
    // counter hit: interrupted the opponent's attack during its startup
    const counterHit = def.state === 'attack' && def.move && def.move.hits && def.mf < def.move.hits[0].f0;
    if (counterHit) this.callout('COUNTER HIT', att.idx, THEME.energy, .8);
    const scale = (def.combo === 0 ? 1 : Math.max(.35, 1 - def.combo * .11)) * (counterHit ? 1.2 : 1) * (att.buff?.kind === 'dmg' ? 1.35 : 1) * (att.rage ? 1.1 : 1);
    // anti-spam: the same move landing again and again inside 2.5 s loses damage (combos must be varied)
    const mv = src.projectile ? 'proj' : att.moveName; att._rep = att._rep && att._rep.mv === mv && this.frameNo - att._rep.f < 150 ? { mv, f: this.frameNo, n: att._rep.n + 1 } : { mv, f: this.frameNo, n: 0 };
    const rep = att._rep.n >= 2 ? Math.max(.4, 1 - (att._rep.n - 1) * .2) : 1;
    const dmg = h.fixed ? h.dmg : Math.max(1, Math.round(h.dmg * att.c.dmg * scale * rep * HP_SCALE)), mdmg = h.fixed ? dmg : dmg / HP_SCALE;
    if (h.effect === 'slow') def.slowT = 240;
    att.stats.dmg += Math.min(dmg, Math.max(0, def.hp)); this.dmgPop(point, dmg, counterHit);
    // RAGE: below 20% health the fighter glows red and hits 10% harder
    if (!def.rage && def.hp - dmg > 0 && def.hp - dmg < def.c.hp * .2 && this.mode !== 'training') {
      def.rage = true; this.later(.15, () => { this.callout('RAGE!', def.idx, THEME.accent, 1.2); Audio.boom(.6); this.fx.ring(def.limbPoint('chest', new THREE.Vector3()), 0xff2020, 2.2, .5); });
    }
    if (def.sp) def.sp.recV -= 5 + h.pow * 5; if (att.sp) att.sp.recV += 1.5;
    def.hp = Math.max(0, def.hp - dmg); def.combo++; def.comboDmg = (def.combo === 1 ? 0 : def.comboDmg) + dmg;
    const airborne = def.state === 'air' || def.y > .05;
    def.move = null; def.setMood('hurt'); def.dropWings?.();
    let hs = h.hs + (h.effect === 'stun' || h.effect === 'root' ? 22 : h.effect === 'freeze' ? 40 : 0);
    if (def.hp <= 0) { def.setState('air'); def.vy = 6.5; def.vx = dir * 3.4; def.y = Math.max(def.y, .01); def.spin = 0; this.onKO(def); }
    else if (airborne) { def.setState('air'); def.juggles++; def.vy = def.juggles > 6 ? Math.min(def.vy, 0) : h.launch ? h.launch * .6 : Math.max(2.4, 4.8 - def.juggles * .45); def.vx = dir * (.5 + h.kb * .15); }
    else if (h.launch) { def.setState('air'); def.vy = h.launch; def.vx = dir * .6; def.y = .01; def.spin = 0; def.juggles = 0; }
    else if (h.kd) { def.setState('air'); def.vy = 4.2; def.vx = dir * h.kb; def.y = .01; def.spin = 0; }
    else { def.setState('hit', hs); def.react = h.lvl === 'h' ? 'hitHigh' : h.lvl === 'l' ? 'hitLow' : 'hitMid'; def.vx = dir * h.kb; }
    if (h.effect === 'freeze' && def.hp > 0) { def.frozen = 40; this.fx.sparks(point, 0x9fd0ff, 40, 4, .08); }
    att.meter = Math.min(300, att.meter + mdmg * .3); def.meter = Math.min(300, def.meter + mdmg * .14);
    // impact: hit-stop (~50 ms light, ~83 ms heavy), white flash on the struck fighter, body snaps back, camera kick, crowd reacts
    this.hitstop = Math.max(this.hitstop, hitStopFrames(h)); this.shake(.03 + h.pow * .06);
    def.hitFlash(); def.jerk = dir * Math.min(.13, .035 + h.pow * .04); this.fovKick(h.pow); if (h.pow >= 1) arenaHype(h.pow * .32);
    this.fx.hit(point, h.pow, h.color || (h.fire ? 0xff7a20 : 0xffd36a)); Audio.hit(h.pow);
    if (h.pow >= 1.4) this.impact();
    this.showCombo(att, def); att.stats.maxCombo = Math.max(att.stats.maxCombo, def.combo);
    // named string finisher landed inside a real combo: callout, bonus meter, extra punch
    if (!src.projectile && att.move && att.move.ender && def.combo >= 3 && h === att.move.hits[att.move.hits.length - 1]) {
      this.callout(att.move.ender + '!', att.idx, '#' + new THREE.Color(att.c.accent ?? themeHex('energy')).getHexString(), 1.3); att.meter = Math.min(300, att.meter + 40);
      this.hitstop = Math.max(this.hitstop, 10); this.fovKick(1.8); arenaHype(.8); this.fx.ring(point, att.c.accent ?? themeHex('energy'), 1.6, .4); Audio.cheer && Audio.cheer(1);
      Trails.finisher(point, att.c.accent ?? themeHex('energy'), def); // light streaks + ground shock ring
    }
    Replay.hit(this, point, h.pow, h.color || (h.fire ? 0xff7a20 : 0xffd36a));
    if (def.pad.slot != null) rumble(def.pad.slot, .35 + h.pow * .35, .5, 90 + h.pow * 70); // controller feedback
    if (att.pad.slot != null) rumble(att.pad.slot, .1, .25 + h.pow * .15, 60);
    if (this.mode === 'training' && !src.projectile && att.move) Object.assign(this.trainingInfo, { move: MOVE_NAMES[att.moveName] || att.moveName, start: att.move.hits?.[0]?.f0,
      adv: def.state === 'hit' ? hs - (att.move.total - att.mf) : null, advType: def.state === 'hit' ? 'HIT' : def.state === 'air' ? 'LAUNCH' : 'KD' });
    if (this.mode === 'training') { this.trainingInfo.last = def.comboDmg; this.trainingInfo.hits = def.combo; }
    return true;
  }
  onDodge(def, att) {
    if (def.dodgeHit) return; def.dodgeHit = true; def.stats.dodges++;
    this.callout('DODGED', def.idx, THEME.text, .8); this.slow = .25; this.slowScale = .35; Audio.whoosh(1.4);
    def.meter = Math.min(300, def.meter + 10); this.fx.afterimage(def);
  }
  callout(text, idx, color = THEME.text, dur = .9) {
    const el = document.createElement('div'); el.className = 'callout ' + (idx === 0 ? 'l' : 'r'); el.textContent = text; el.style.color = color;
    $('callouts').appendChild(el); setTimeout(() => el.remove(), dur * 1000 + 400);
  }
  dmgPop(point, dmg, big) {
    if (!point || GFX.level === 'low') return;
    const v = point.clone().project(camera); if (v.z > 1) return;
    const el = document.createElement('div'); el.className = 'dmgpop' + (big ? ' big' : '') + (dmg >= 40 ? ' huge' : dmg >= 15 ? ' mid' : ''); el.textContent = dmg;
    el.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; el.style.top = ((1 - v.y) / 2 * innerHeight) + 'px';
    $('callouts').appendChild(el); const dx = rand(-36, 36);
    anim({ k: 0 }, { k: [0, 1] }, { duration: 900, easing: 'outCubic', update: (o, u) => {
      const s = u < .16 ? 2 - EASE.outBack(u / .16) : 1 - (u - .16) * .15;
      el.style.transform = `translate(calc(-50% + ${dx * o.k}px), calc(-50% - ${o.k * 80}px)) scale(${s})`; el.style.opacity = u > .72 ? 1 - (u - .72) / .28 : 1;
    }, complete: () => el.remove() });
  }
  // ----- signature skills (I button) -----
  skillFire(f, sk) {
    const o = f.opp, hand = f.limbPoint('haR', new THREE.Vector3()), col = new THREE.Color(sk.color);
    const hit = (dmg, extra = {}) => H(Object.assign({ dmg, lvl: 'm', hs: 26, bs: 14, kb: 2.6, stop: 10, pow: 1.5, chip: .2, r: .25, color: sk.color }, extra));
    switch (sk.kind) {
      case 'beam': {
        const y = clamp(hand.y, 1.0, 1.45), len = 9, from = new THREE.Vector3(hand.x, y, 0), to = new THREE.Vector3(hand.x + f.face * len, y, 0);
        const g = new THREE.Group();
        if (sk.bolt) for (let i = 0; i < 3; i++) g.add(boltMesh(from, to, sk.color, .25));
        else { const core = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, len, 12), glowMat(0xfff4e0)); const glow = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, len, 16), glowMat(sk.color, .35));
          for (const m of [core, glow]) { m.rotation.z = Math.PI / 2; m.position.set(hand.x + f.face * len / 2, y, 0); g.add(m); } }
        scene.add(g); this.temps.push({ m: g, life: .35, beam: true });
        this.fx.light(from, sk.color, 14); Audio.laser(); this.shake(.12);
        const dx = (o.x - hand.x) * f.face;
        if (dx > -.2 && dx < len && o.vulnerable() && Math.abs(o.y) < 1.2) this.resolveHit(f, o, hit(sk.dmg), new THREE.Vector3(o.x, y, 0));
        else if (dx > -.2 && dx < len && o.dodging()) this.onDodge(o, f);
        break;
      }
      case 'slow': this.spawnSpecial(f, { kind: 'proj', prop: sk.prop, dmg: sk.dmg, color: sk.color, speed: sk.speed, effect: 'slow', scale: 1.4 }); break;
      case 'barrage': this.spawnSpecial(f, { kind: 'proj', prop: sk.prop, dmg: sk.dmg, color: sk.color, speed: sk.speed, scale: 1.2, multi: true }); break;
      case 'quake': this.spawnSpecial(f, { kind: 'quake', prop: sk.prop, dmg: sk.dmg, color: sk.color }); break;
      case 'trap': this.spawnSpecial(f, { kind: 'trap', prop: sk.prop, dmg: sk.dmg, color: sk.color }); break;
      case 'burst': {
        const c = f.limbPoint('chest', new THREE.Vector3());
        this.fx.ring(c, sk.color, 3, .4); this.fx.ring(c, 0xffffff, 2, .3); this.fx.sparks(c, sk.color, 60, 7, .09); this.fx.light(c, sk.color, 16); Audio.boom(.8); Audio.laser();
        if (sk.electric) for (let i = 0; i < 4; i++) { const m = boltMesh(c, c.clone().add(new THREE.Vector3(rand(-1.4, 1.4), rand(-1, 1), rand(-.5, .5))), sk.color, .15); scene.add(m); this.temps.push({ m, life: .2 }); }
        if (Math.abs(o.x - f.x) < 1.7 && o.vulnerable()) this.resolveHit(f, o, hit(sk.dmg, { effect: 'stun', kb: 3, unblockable: false }), o.limbPoint('chest', new THREE.Vector3()));
        break;
      }
      case 'buff': {
        f.buff = { kind: sk.buff, t: 420 }; this.callout(sk.buff === 'dmg' ? 'POWER UP' : 'SPEED UP', f.idx, '#' + col.getHexString(), 1);
        const c = f.limbPoint('chest', new THREE.Vector3()); this.fx.ring(c, sk.color, 2.5, .5); this.fx.sparks(c, sk.color, 50, 5, .08); Audio.ready();
        break;
      }
    }
  }
  // ----- throws -----
  startThrow(att, def) {
    att.startMove('throwHold'); att.vx = 0;
    def.move = null; def.setState('grabbed'); def.setMood('hurt'); def.pad.buf.lp = def.pad.buf.lk = null;
    this.hitstop = 6; Audio.block(); this.fx.sparks(def.limbPoint('chest', new THREE.Vector3()), 0xffffff, 16, 3, .05);
    this.callout('GRABBED', att.idx, THEME.text, .6);
  }
  finishThrow(att) {
    const def = att.opp; if (def.state !== 'grabbed') return;
    const pt = def.limbPoint('chest', new THREE.Vector3());
    def.setState('idle'); // let resolveHit treat it as a clean hit
    this.resolveHit(att, def, H({ dmg: 120, lvl: 'm', hs: 30, kb: 1, launch: 6, stop: 12, pow: 1.8, unblockable: true, color: att.c.accent }), pt);
    if (def.hp > 0) { def.vx = -att.face * 3.2; def.vy = 6.5; def.y = Math.max(def.y, .6); } // tossed over the shoulder
    this.fx.crack(att.x - att.face * 1.4, .9); this.shake(.35);
  }
  throwBreak(att, def) {
    for (const f of [att, def]) { f.move = null; f.setState('hit', 16); f.react = 'stagger'; f.vx = (f === att ? -1 : 1) * att.face * 3.2; }
    this.hitstop = 8; Audio.parry(); this.flash(.25);
    this.fx.ring(def.limbPoint('chest', new THREE.Vector3()), 0xffffff, 1.4, .3); this.callout('ESCAPED', def.idx, THEME.text, 1);
  }
  teleportBehind(f, sk) {
    const o = f.opp, side = Math.sign(o.x - f.x) || f.face;
    this.fx.sparks(f.limbPoint('chest', new THREE.Vector3()), sk.color, 40, 4, .08); this.fx.afterimage(f);
    f.x = clamp(o.x + side * .85, -STAGE_HALF, STAGE_HALF); f.px = f.x; f.face = -side; f.yaw = f.face * Math.PI / 2;
    this.fx.sparks(new THREE.Vector3(f.x, 1.1, 0), sk.color, 40, 4, .08); Audio.laser(); this.flash(.25);
  }
  showCombo(att, def) {
    const el = $(att.idx === 0 ? 'c1' : 'c2');
    if (def.combo >= 2) {
      const n = def.combo, grade = n >= 10 ? 'okay, show-off' : n >= 7 ? 'that was rude' : n >= 5 ? 'spicy' : n >= 3 ? 'nice' : '';
      el.innerHTML = `<b>${n}</b> HITS<small>${grade ? '<i>' + grade + '</i>' : ''}${Math.round(def.comboDmg)} damage</small>`; el.style.opacity = 1;
      el.classList.toggle('hot', n >= 5); const st = el._st || (el._st = { s: 1 }); animStop(st); st.s = 1.75;
      anim(st, { s: 1 }, { duration: 520, easing: 'outElastic', update: o => { el.style.transform = `scale(${o.s}) rotate(${(o.s - 1) * (att.idx ? 8 : -8)}deg)`; } });
      clearTimeout(el._t); el._t = setTimeout(() => el.style.opacity = 0, 1400);
    }
  }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a * GFX.shake / 100); }
  fovKick(pow) { if (pow < 1.15 || this.koCam || this.cine) return; const s = this._fov; animStop(s); s.m = 1 - Math.min(.07, pow * .028); anim(s, { m: 1 }, { duration: 320, easing: 'outQuad' }); }
  flash(a = .7) { if (GFX.calm) a *= .12; const f = $('flash'); f.style.transition = 'none'; f.style.opacity = a; requestAnimationFrame(() => { f.style.transition = 'opacity .35s'; f.style.opacity = 0; }); }
  impact() { if (GFX.calm) return; canvas.classList.add('impact'); setTimeout(() => canvas.classList.remove('impact'), 55); setTimeout(() => { canvas.classList.add('impact'); setTimeout(() => canvas.classList.remove('impact'), 40); }, 95); }

  // ----- specials -----
  spawnSpecial(f, sp) {
    const o = f.opp, hand = f.limbPoint('haR', new THREE.Vector3());
    const hit = H({ dmg: sp.dmg, fixed: true, lvl: 'm', hs: 22, bs: 12, kb: 2.4, stop: 7, pow: 1.1, chip: .15, r: .22, effect: sp.effect, color: sp.color });
    const add = (o2) => { scene.add(o2.mesh); o2.mesh.id2 = Math.random() * 10; this.projectiles.push(Object.assign({ owner: f, projectile: true, life: 4, sp, hit }, o2)); };
    if (sp.kind === 'proj') {
      const mesh = makeProp(sp.prop, sp.scale || 1.2, sp.color);
      add({ kind: 'proj', mesh, x: hand.x + f.face * .25, y: clamp(hand.y, 1.05, 1.45), vx: f.face * (sp.speed || 7), vy: 0, base: clamp(hand.y, 1.05, 1.45) });
      if (sp.prop === 'phone' || sp.prop === 'magnifier') mesh.rotation.z = f.face * .3;
      Audio.whoosh(1);
    } else if (sp.kind === 'arc') {
      const mesh = makeProp(sp.prop, 1.2, sp.color), T = 1.0, dx = clamp(o.x - hand.x, -6, 6);
      add({ kind: 'arc', mesh, x: hand.x, y: hand.y + .2, vx: dx / T, vy: 6.5, grav: 13 });
      Audio.whoosh(1);
    } else if (sp.kind === 'drop') {
      const n = sp.n || 1;
      for (let i = 0; i < n; i++) {
        const mesh = makeProp(sp.prop, sp.scale || 1.5, sp.color);
        const h2 = Object.assign({}, hit, { dmg: sp.dmg, kb: 1.2, hs: n > 1 ? 18 : 26, kd: n === 1, stop: n > 1 ? 4 : 10, pow: n > 1 ? .8 : 1.6 });
        if (sp.prop === 'rocket') mesh.rotation.z = -Math.PI / 2;
        add({ kind: 'drop', mesh, x: o.x + (n > 1 ? (i - (n - 1) / 2) * .45 + rand(-.15, .15) : 0), y: 6.5 + i * .9, vx: 0, vy: -2, grav: 22, hit: h2, delay: i * 6 });
        mesh.visible = false;
      }
      Audio.laser();
    } else if (sp.kind === 'quake') {
      const mesh = makeProp(sp.prop === 'ring' ? 'ring' : 'rings', sp.prop === 'ring' ? 1.4 : .5, sp.color);
      add({ kind: 'quake', mesh, x: f.x + f.face * .8, y: .25, vx: f.face * 6.5, vy: 0, life: 1.6, hit: Object.assign({}, hit, { lvl: 'l', hs: 26, kd: true, kb: 1.5, pow: 1.3, stop: 9 }) });
      Audio.boom(.6); this.shake(.1);
    } else if (sp.kind === 'trap') {
      const mesh = makeProp(sp.prop, .9, sp.color);
      add({ kind: 'trap', mesh, x: clamp(f.x + f.face * 2.2, -STAGE_HALF, STAGE_HALF), y: .12, vx: 0, vy: 0, life: 7, arm: 30, hit: Object.assign({}, hit, { lvl: 'l', launch: 6.5, pow: 1.6, stop: 11, kb: 1 }) });
      Audio.ui();
    } else if (sp.kind === 'pull') {
      const mesh = makeProp('blackhole', 1.1, sp.color);
      add({ kind: 'pull', mesh, x: f.x + f.face * 1.5, y: 1.1, vx: 0, vy: 0, life: 1.4, hit: Object.assign({}, hit, { kb: .5, hs: 30, pow: 1.4, stop: 9 }) });
      Audio.noise(1.2, .25, 150, 900, .7);
    }
  }
  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      const o = p.owner.opp, m = p.mesh;
      if (p.delay > 0) { p.delay--; continue; }
      m.visible = true;
      if (p.kind === 'proj') {
        p.x += p.vx * DT;
        if (p.sp.wobble) p.y = p.base + Math.sin(p.life * 12) * .18;
        if (p.sp.prop === 'rocket') p.vx = clamp(p.vx + p.owner.face * .3, -11, 11);
      } else if (p.kind === 'quake') {
        p.x += p.vx * DT; if (Math.random() < .8) this.fx.dust(p.x, .35);
        if (Math.random() < .5) { const c = _projC.set(p.sp.color); this.fx.p.emit(p.x, .1, rand(-.3, .3), 0, rand(1, 3), 0, .4, .12, 0, c.r, c.g, c.b); }
      } else if (p.kind === 'trap') {
        if (p.arm > 0) p.arm--;
        m.visible = p.arm > 0 || Math.floor(p.life * 6) % 2 === 0 || p.life > 1.5;
        if (Math.random() < .3) { const c = _projC.set(p.sp.color); this.fx.p.emit(p.x, .2, 0, 0, rand(.5, 1.5), 0, .5, .08, 0, c.r, c.g, c.b); }
        if (p.arm <= 0 && o.grounded() && o.vulnerable() && Math.abs(o.x - p.x) < .55) {
          p.dead = true; this.resolveHit(p, o, p.hit, new THREE.Vector3(p.x, .6, 0)); this.fx.explode(m.position, 1.4, p.sp.color); this.fx.crack(p.x, .8); Audio.boom(1.2);
        }
        if (p.life < DT) { this.fx.explode(m.position, .4, p.sp.color); }
      } else if (p.kind === 'arc' || p.kind === 'drop') {
        p.vy -= p.grav * DT; p.x += p.vx * DT; p.y += p.vy * DT;
        if (p.kind === 'arc' && Math.random() < .7) this.fx.trail(m.position, 0xffffff, .06);
      } else if (p.kind === 'pull') {
        const d = p.x - o.x;
        if (o.vulnerable() && Math.abs(d) < 5 && !p.done) { o.x += Math.sign(d) * Math.min(Math.abs(d), 3.2 * DT); if (o.state === 'idle' || o.state === 'walk') o.vx = 0; }
        for (let i = 0; i < 3; i++) { const a = rand(Math.PI * 2), r = rand(.8, 1.6); this.fx.p.emit(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 0, -Math.cos(a) * r * 3, -Math.sin(a) * r * 3, 0, .3, .07, 0, 1, .55, .2); }
        if (!p.done && Math.abs(d) < .55 && o.vulnerable()) { p.done = true; this.resolveHit(p, o, p.hit, new THREE.Vector3(o.x, 1.2, 0)); this.fx.explode(m.position, 1, p.sp.color); Audio.boom(1); p.life = Math.min(p.life, .25); }
        m.scale.setScalar(1.1 * Math.min(1, (1.4 - p.life) * 4 + .1));
      }
      p.life -= DT;
      m.position.set(p.x, p.y, 0);
      animateProp(m, DT, this.t);
      if (p.kind === 'proj') { m.rotation.y = p.sp.prop === 'rocket' ? (p.vx > 0 ? 0 : Math.PI) : m.rotation.y; this.fx.trail(m.position, p.sp.color, .1); }
      if (p.kind !== 'pull' && p.kind !== 'trap' && !p.dead) {
        if (o.dodging()) { const save = o.state; o.state = 'idle'; if (o.hurtTest(m.position, .3)) this.onDodge(o, p.owner); o.state = save; }
        else if (o.vulnerable()) {
          const pt = o.hurtTest(m.position, p.kind === 'drop' ? .28 : p.kind === 'quake' ? .3 : .22);
          if (pt) { this.resolveHit(p, o, p.hit, pt); p.dead = true; this.fx.explode(m.position, .6, p.sp.color); Audio.boom(.6); }
        }
      }
      if (p.kind === 'drop' && p.y < .15) { p.dead = true; this.fx.explode(m.position, .5, p.sp.color); this.fx.dust(p.x, .6); Audio.boom(.4); }
      if (p.kind === 'arc' && p.y < .1) { p.dead = true; this.fx.explode(m.position, .6, p.sp.color); }
      if (p.kind === 'quake') m.position.y = .25;
      for (const q of this.projectiles) if (q !== p && q.owner !== p.owner && !q.dead && q.kind === 'proj' && p.kind === 'proj' && Math.abs(q.x - p.x) < .4 && Math.abs(q.y - p.y) < .5) { p.dead = q.dead = true; this.fx.explode(m.position, .7); Audio.boom(.7); }
      if (p.life <= 0 || Math.abs(p.x) > STAGE_HALF + 4) p.dead = true;
    }
    this.projectiles = this.projectiles.filter(p => { if (p.dead) { scene.remove(p.mesh); } return !p.dead; });
  }

  // ----- ultimates (data-driven cinematic) -----
  startUlt(f, rageArt) {
    const o = f.opp, u = f.c.ult;
    if (rageArt) { f.rage = false; f.rageUsed = true; } else f.meter -= 300;
    f.stats.ults++;
    this.cine = { f, o, u, t: 0, step: 0, objs: [], ticks: 0, mul: rageArt ? .6 : 1 };
    if (rageArt) this.callout('RAGE ART!', f.idx, THEME.accent, 1.2);
    f.setState('intro'); f.introPose = 'point'; f.vx = 0; f.setMood('angry'); f.dropWings?.();
    const cut = $('cutin'); cut.querySelector('.who').textContent = f.c.full.toUpperCase(); cut.querySelector('.what').textContent = (rageArt ? 'RAGE ART: ' : '') + u.name;
    const pimg = HIRES[f.key + '|' + GFX.style + '|512'] || this.portraits[f.key];
    const img = cut.querySelector('img'); if (pimg) { img.src = pimg; img.style.display = ''; } else img.style.display = 'none';
    cut.classList.remove('on'); void cut.offsetWidth; cut.classList.add('on'); cut.style.borderColor = f.c.color;
    Audio.ready(); Audio.say(u.line, 1, .6); this.flash(.5);
    const fin = u.fin; this.cine.endT = fin.type === 'vortex' ? 2.5 + fin.ticks * .13 + 1.1 : fin.type === 'clones' ? 2.5 + fin.n * .3 + 1.1 : 3.9;
  }
  endCine() {
    const c = this.cine; if (!c) return;
    for (const ob of c.objs) if (ob.m && ob.m.parent) scene.remove(ob.m);
    $('cutin').classList.remove('on'); restoreStageLights(); this.cine = null;
  }
  updateCine(dt) {
    const c = this.cine; if (!c) return; const { f, o, u } = c, fin = u.fin; const prevT = c.t; c.t += dt;
    const at = s => prevT < s && c.t >= s;
    const tgt = () => new THREE.Vector3(o.x, o.y + 1.2, 0);
    const hitO = (dmg, pow, color, pt) => {
      if (o.hp <= 0) return;
      dmg *= (c.mul || 1) * HP_SCALE;
      if (c.blocked) { f.stats.dmg += Math.round(Math.min(o.hp - 1, dmg * .15)); o.hp = Math.max(1, o.hp - dmg * .15); this.fx.block(pt); Audio.block(); o.react = 'block'; }
      else { f.stats.dmg += Math.round(Math.min(o.hp, dmg)); o.hp = Math.max(0, o.hp - dmg); o.combo++; o.comboDmg = (o.combo === 1 ? 0 : o.comboDmg) + dmg; o.react = o.combo % 2 ? 'hitHigh' : 'hitMid'; o.setMood('hurt'); o.hitFlash(); o.jerk = f.face * .06 * Math.min(2, pow); this.fx.hit(pt, pow, color); Audio.hit(pow); this.showCombo(f, o); this.dmgPop(pt, Math.round(dmg), pow > 1.5); arenaHype(.6 + pow * .2); }
      this.shake(.08 * pow);
    };
    const launch = (vy = 7) => { if (!c.blocked) { o.setState('air'); o.vy = vy; o.vx = f.face * 3; o.y = Math.max(o.y, .02); o.spin = 0; } };
    const finale = (pos, scale, color) => { this.fx.explode(pos, scale, color); this.fx.explode(new THREE.Vector3(o.x, .4, 0), scale * .6, 0xffd060); Audio.boom(2.2); this.impact(); this.shake(.7); this.flash(.9); };
    if (at(.95)) {
      $('cutin').classList.remove('on');
      c.blocked = ACTIONABLE.has(o.state) && o.grounded() && (o.holdBack() || o.pad.held.down);
      if (o.vulnerable() || o.state === 'down') { o.setState('ultLock'); o.react = c.blocked ? 'block' : 'hitMid'; o.vx = 0; o.move = null; }
      hemi.intensity *= .4; key.intensity *= .5;
    }
    // --- rain phase ---
    const r = u.rain;
    if (r && c.t > 1.0 && c.t < 2.25 && c.step < r.n && c.t > 1.0 + c.step * (1.2 / r.n)) {
      c.step++;
      if (r.prop === 'bolt') {
        const from = new THREE.Vector3(o.x + rand(-1.5, 1.5), 9, rand(-1, 1)), to = tgt();
        const m = boltMesh(from, to, r.color); scene.add(m); c.objs.push({ m, kind: 'flash', life: .14 });
        hitO(r.dmg, 1, r.color, to); this.fx.light(to, r.color, 10); Audio.laser();
      } else {
        const m = makeProp(r.prop, r.scale || 1.4, r.color); m.id2 = c.step;
        if (r.from === 'side') { m.position.set(o.x - f.face * rand(6, 8), rand(.8, 3), rand(-1, 1)); if (r.prop === 'rocket') m.rotation.y = f.face > 0 ? 0 : Math.PI; c.objs.push({ m, kind: 'fly', from: m.position.clone(), t: 0, r }); }
        else { m.position.set(o.x + rand(-.4, .4), 7 + rand(2), rand(-.3, .3)); if (r.prop === 'rocket') m.rotation.z = -Math.PI / 2; c.objs.push({ m, kind: 'fall', vy: -12, r }); }
        scene.add(m);
      }
    }
    // --- finisher ---
    if (at(2.35)) {
      if (fin.type === 'slam') {
        const m = makeProp(fin.prop, fin.scale || 1, fin.color); m.position.set(o.x, 15, 0);
        if (fin.prop === 'starship') m.rotation.z = Math.PI;
        if (fin.prop === 'frame') m.rotation.x = -.2;
        scene.add(m); c.objs.push({ m, kind: 'slam', vy: -8, off: { starship: 4.2, engine: 2.3, chip: 2.0, satellite: 1.8, frame: 1.8, apple: 2.2, penguin: 2.2, moneystack: 1.8, oldphone: 1.6 }[fin.prop] ?? 2 });
        if (fin.text) { const s = textSprite(fin.text, '#' + new THREE.Color(fin.color).getHexString(), 1.2); s.position.set(o.x, 3.4, 0); scene.add(s); c.objs.push({ m: s, kind: 'flash', life: 1.4 }); }
        Audio.noise(1.4, .3, 200, 1200, .7);
      } else if (fin.type === 'blast') {
        let m;
        if (fin.prop === 'text') m = textSprite(fin.text || 'BOOM', '#' + new THREE.Color(fin.color).getHexString(), 1.4);
        else if (fin.prop === 'wave') m = makeProp('rings', 1.5, fin.color);
        else m = makeProp(fin.prop, fin.scale || 2, fin.color);
        if (fin.behind) { m.position.set(f.x - f.face * 1.8, 0, -.6); c.tower = m; }
        else m.position.set(o.x, o.y + (fin.prop === 'text' ? 3 : 1.3), 0);
        m.scale.multiplyScalar(.01); c.grow = m; scene.add(m); c.objs.push({ m, kind: 'grow', target: fin.prop === 'text' ? 1 : 1 });
        if (fin.text && fin.prop !== 'text') { const s = textSprite(fin.text, '#' + new THREE.Color(fin.color).getHexString(), 1.2); s.position.set(o.x, 3.4, 0); scene.add(s); c.objs.push({ m: s, kind: 'flash', life: 1.3 }); }
        Audio.noise(.8, .3, 300, 2000, .7);
      } else if (fin.type === 'vortex') {
        const m = makeProp(fin.prop, fin.scale || 1.6, fin.color); m.position.set(o.x, o.y + 1.1, 0); scene.add(m); c.objs.push({ m, kind: 'vortex' }); c.vortex = m;
        Audio.noise(1.5, .3, 150, 900, .7);
      } else if (fin.type === 'clones') {
        for (let i = 0; i < fin.n; i++) {
          const ghost = f.h.root.clone(true); ghost.traverse(x => { if (x.userData.shadowProxy) { x.visible = false; return; } if (x.isMesh) { x.material = new THREE.MeshBasicMaterial({ color: fin.color, transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }); x.castShadow = false; } });
          const side = i % 2 ? 1 : -1; ghost.position.set(o.x + side * 4, 0, rand(-.4, .4)); ghost.rotation.y = -side * Math.PI / 2; ghost.visible = false;
          scene.add(ghost); c.objs.push({ m: ghost, kind: 'clone', side, start: 2.45 + i * .3, done: false });
        }
      } else if (fin.type === 'throw') {
        const m = makeProp(fin.prop, 1, fin.color); m.position.set(f.x + f.face * .6, 1.4, 0); scene.add(m); c.objs.push({ m, kind: 'throw', vx: f.face * 11 });
        f.introPose = 'throw'; Audio.whoosh(2);
      }
    }
    // tesla-style bolts from tower before the blast
    if (fin.behind && c.tower && (at(2.55) || at(2.7) || at(2.85))) {
      const from = c.tower.position.clone().add(new THREE.Vector3(0, 4.2 * (fin.scale || 2) * .5, 0));
      const m = boltMesh(from, tgt(), fin.color, .5); scene.add(m); c.objs.push({ m, kind: 'flash', life: .12 }); Audio.laser(); this.fx.light(tgt(), fin.color, 12);
    }
    if ((fin.type === 'blast') && at(2.95)) { hitO(fin.dmg, 2, fin.color, tgt()); finale(tgt(), 3, fin.color); launch(7); }
    if (fin.type === 'vortex' && c.vortex) {
      const t0 = 2.5; const k = Math.floor((c.t - t0) / .13);
      if (c.t > t0 && k > c.ticks - 1 && c.ticks < fin.ticks) { c.ticks++; hitO(fin.tick, .8, fin.color, tgt()); }
      if (c.ticks >= fin.ticks && !c.vDone) { c.vDone = true; hitO(fin.dmg, 2, fin.color, tgt()); finale(tgt(), 2.6, fin.color); launch(7.5); scene.remove(c.vortex); }
      if (o.state === 'ultLock') o.y = Math.min(.6, o.y + dt * .8);
    }
    // --- animate objects ---
    for (const ob of c.objs) {
      if (ob.done) continue; const m = ob.m;
      if (m.isGroup) animateProp(m, dt, this.t);
      if (ob.kind === 'flash') { ob.life -= dt; if (ob.life <= 0) { ob.done = true; scene.remove(m); } }
      else if (ob.kind === 'fall') {
        ob.vy -= 30 * dt; m.position.y += ob.vy * dt; m.rotation.x += 3 * dt; this.fx.trail(m.position, ob.r.color, .14);
        if (m.position.y < o.y + 1.4) { ob.done = true; hitO(ob.r.dmg, .9, ob.r.color, tgt()); this.fx.explode(m.position, .45, ob.r.color); scene.remove(m); }
      } else if (ob.kind === 'fly') {
        ob.t += dt * 2.4; const to = tgt(); m.position.lerpVectors(ob.from, to, Math.min(1, ob.t)); this.fx.trail(m.position, ob.r.color, .18);
        if (ob.t >= 1) { ob.done = true; hitO(ob.r.dmg, 1, ob.r.color, to); this.fx.explode(to, .7, ob.r.color); Audio.boom(.6); scene.remove(m); }
      } else if (ob.kind === 'slam') {
        ob.vy -= 30 * dt; m.position.y += ob.vy * dt;
        if (fin.prop === 'starship' && m.glow) { m.glow.scale.y = 1 + Math.random() * .5; for (let i = 0; i < 3; i++) this.fx.trail(_v.set(m.position.x + rand(-.4, .4), m.position.y + 4, rand(-.4, .4)), 0x9fd0ff, .4); }
        if (!ob.hit && m.position.y < o.y + ob.off) { ob.hit = true; hitO(fin.dmg, 2, fin.color, tgt()); finale(new THREE.Vector3(o.x, 1, 0), 2.6, fin.color); launch(7);
          if (fin.prop === 'starship') { ob.done = true; scene.remove(m); } }
        if (m.position.y < ob.off * .5) { m.position.y = ob.off * .5; ob.vy = 0; if (ob.hit) ob.done = true; }
      } else if (ob.kind === 'grow') {
        const s = Math.min(1, (c.t - 2.35) / .5); const base = fin.prop === 'text' ? 1 : (fin.scale || 2) * (fin.prop === 'wave' ? 1.5 : 1);
        if (fin.prop === 'text') m.scale.set(4 * fin.scale * ease.back(s) / 3, fin.scale * ease.back(s) / 3, 1);
        else m.scale.setScalar(Math.max(.01, base * ease.back(s)));
        if (c.t > 3.0 && !fin.behind) { m.material && (m.material.opacity = Math.max(0, 1 - (c.t - 3) * 2)); if (c.t > 3.3) { ob.done = true; scene.remove(m); } }
      } else if (ob.kind === 'clone') {
        if (c.t >= ob.start) {
          m.visible = true; const u2 = (c.t - ob.start) / .3; m.position.x = o.x + ob.side * (4 - 8 * Math.min(1, u2));
          if (!ob.hit && u2 > .5) { ob.hit = true; hitO(fin.tick, 1.1, fin.color, tgt()); }
          if (u2 >= 1) { ob.done = true; scene.remove(m); }
        }
        if (!c.cDone && c.objs.filter(x => x.kind === 'clone').every(x => x.done)) { c.cDone = true; hitO(fin.dmg, 2, fin.color, tgt()); finale(tgt(), 2.4, fin.color); launch(7); }
      } else if (ob.kind === 'throw') {
        m.position.x += ob.vx * dt; m.rotation.z -= 10 * dt * Math.sign(ob.vx);
        if (!ob.hit && Math.abs(m.position.x - o.x) < .9) { ob.hit = true; ob.done = true; hitO(fin.dmg, 2, fin.color, tgt()); finale(m.position.clone(), 2.6, fin.color); launch(7.5); scene.remove(m); }
      }
    }
    if (c.t >= c.endT) {
      if (c.tower) scene.remove(c.tower);
      this.endCine();
      f.setState('idle'); f.setMood('neutral');
      if (o.state === 'ultLock') o.setState(c.blocked ? 'idle' : 'hit', 10);
      if (o.hp <= 0) { if (o.state !== 'air' && o.state !== 'ko') { o.setState('air'); o.vy = 5; o.vx = f.face * 3; o.y = .02; } this.onKO(o); }
    }
  }
  // ----- per-frame -----
  simStep() {
    for (const p of this.pads) p.update(this.frameNo);
    if (this.hitstop > 0) { this.hitstop--; return; }
    this.frameNo++;
    for (const f of this.f) if (f.pad.bind === null) f.pad.update(this.frameNo);
    if (this.cpu) this.cpu.update(this.frameNo);
    for (const f of this.f) {
      if (f.slowT > 0) { f.slowT--; if (this.frameNo % 2) { f.px = f.x; f.py = f.y; continue; } } // Time Dilation: half speed
      f.step(this.frameNo);
    }
    this.updateProjectiles();
    const [a, b] = this.f, dx = b.x - a.x, minD = .58;
    if (Math.abs(dx) < minD && Math.abs(a.y - b.y) < 1.3 && !['down', 'ko'].includes(a.state) && !['down', 'ko'].includes(b.state)) {
      const push = (minD - Math.abs(dx)) / 2 * (Math.sign(dx) || 1); a.x -= push; b.x += push;
    }
    for (const f of this.f) f.x = clamp(f.x, -STAGE_HALF, STAGE_HALF);
    const sep = b.x - a.x; if (Math.abs(sep) > MAX_SEP) { const fix = (Math.abs(sep) - MAX_SEP) / 2 * Math.sign(sep); a.x += fix; b.x -= fix; }
    if (this.fighting && this.mode !== 'training' && !this.cine) {
      if (++this.timerAcc >= 60) { this.timerAcc = 0; this.timer--; if (this.timer <= 0) { this.timer = 0; this.timeUp(); } }
    }
    if (this.mode === 'training') { this.trainingStep(); if (Training.recording) Training.record(this); }
  }
  trainingStep() {
    const [p, d] = this.f; p.meter = 300;
    if (d.state === 'idle' && d.st > 50) d.hp = d.c.hp;
    if (p.hp < p.c.hp && p.state === 'idle' && p.st > 50) p.hp = p.c.hp;
    if (this.frameNo % 6 === 0) $('training').innerHTML = trainingHTML(this);
  }
  updateCamera(dt) {
    if (this.introOn) return; // the intro drives the camera itself
    const [a, b] = this.f; if (!a) return;
    const pos = _v2, look = _v3;
    if (this.screen !== 'fight') {
      if (Menu.cur === 'results' && this.resultFocus) { const c = this.resultFocus; pos.set(c.x - .7, 1.2, 3.7); look.set(c.x - 1.15, 1.0, 0); }
      else if (Menu.cur === 'select') { pos.set(0, 1.3, 5.4); look.set(0, 1.25, 0); }
      else { const t = this.t * .12; pos.set(Math.sin(t) * 6.5, 1.7, Math.cos(t) * 6.5 + 1); look.set(0, 1.05, 0); }
    } else if (this.cine) {
      const c = this.cine, o = c.o, f = c.f;
      if (c.t < .95) { pos.set(f.x + f.face * 1.6, 1.65, 1.9); look.set(f.x, 1.5, 0); }
      else { const u = Math.min(c.t - .95, 2.5); pos.set(o.x - f.face * (2.6 + u * .8), 1.0 + u * .5, 4.6 + u * 1.2); look.set(o.x, 1.5 + u * .4, 0); }
    } else if (this.introCam != null) {
      // one continuous eased move (no cut), 3/4 front views: push in on P1 -> glide across -> push in on P2 -> pull back into the exact fight framing
      this.introCam += dt; const u = Math.min(1, this.introCam / 2.6), ss = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
      const g = ss(.32, .55, u), out = ss(.7, 1, u), push = u < .55 ? ss(0, .32, u) : ss(.55, .72, u), side = 1 - 2 * g;
      const fx = a.x + (b.x - a.x) * g, mid = (a.x + b.x) / 2, sep = Math.abs(a.x - b.x);
      const cx = fx + side * (1.15 - push * .35), cz = 2.25 - push * .3 + Math.sin(g * Math.PI) * .9; // the glide swings back a little
      pos.set(cx + (mid - cx) * out, 1.55 + (1.38 - 1.55) * out, cz + (3.7 + sep * .58 - cz) * out);
      look.set(fx + (mid - fx) * out, 1.35 + (1.0 - 1.35) * out, 0);
      if (this.introCam === dt) { this.camPos.copy(pos); this.camLook.copy(look); } // open on the first shot (a clean cut, not a whip-pan from the menu camera)
    } else if (this.koCam) {
      const l = this.koCam.target; pos.set(l.x - l.face * .5, 1.0, 3.2); look.set(l.x, .7, 0);
    } else {
      const mid = (a.x + b.x) / 2, sep = Math.abs(a.x - b.x), hy = Math.max(a.y, b.y);
      pos.set(mid, 1.38 + hy * .3, 3.7 + sep * .58); look.set(mid, 1.0 + hy * .35, 0);
    }
    const k = this.cine || this.koCam || this.introCam != null ? 5 : 4;
    this.camPos.lerp(pos, damp(k, dt)); this.camLook.lerp(look, damp(k + 2, dt));
    camera.position.copy(this.camPos);
    if (this.shakeAmt > .001) { camera.position.x += rand(-1, 1) * this.shakeAmt; camera.position.y += rand(-1, 1) * this.shakeAmt; this.shakeAmt *= Math.exp(-dt * 10); }
    camera.lookAt(this.camLook);
    const fv = 36 * (this.screen === 'fight' ? this._fov.m : 1); if (Math.abs(camera.fov - fv) > 1e-3) { camera.fov = fv; camera.updateProjectionMatrix(); }
    key.position.set(this.camLook.x + 3, 9, 6); key.target.position.set(this.camLook.x, 0, 0);
    { // shadow frustum hugs the fighters: the same shadow map covers ~half the width when they are close, so shadows are up to 2x sharper for free
      const [a, b] = this.f, sc = key.shadow.camera, want = this.screen === 'fight' && a && b && !this.cine ? clamp(Math.abs(a.x - b.x) * .5 + 2.6, 4, 8) : 8;
      const hw = Math.abs(sc.right - want) < .01 ? want : lerp(sc.right, want, damp(3, dt));
      if (hw !== sc.right) { sc.left = -hw; sc.right = hw; sc.updateProjectionMatrix(); }
    }
  }
  frame(dt) {
    this.t += dt;
    pollGamepads(this.screen === 'fight' && !this.paused);
    for (let i = this.events.length - 1; i >= 0; i--) if (this.t >= this.events[i].t) { const e = this.events[i]; this.events.splice(i, 1); e.fn(); }
    Menu.handleKeys();
    if (Replay.on) { Replay.update(this, dt); if (stageUpdate) stageUpdate(this.t); arenaUpdate(dt, this.t); Audio.crowdTick(false, dt); PostFX.update(dt, .15); if (!this.noRender) renderFrame(); return; }
    if (this.screen === 'fight' && !this.paused) {
      let scale = 1;
      if (this.slow > 0) { this.slow -= dt; scale = this.slowScale; }
      if (this.cine && this.cine.t < .95) scale = .15;
      this.acc += dt * scale;
      let n = 0; while (this.acc >= DT && n < 5) { this.acc -= DT; this.simStep(); n++; }
      if (n >= 5) this.acc = 0;
      this.alpha = clamp(this.acc / DT, 0, 1);
      const adt = this.hitstop > 0 ? 0 : dt * scale;
      for (const f of this.f) f.animate(adt, this.t);
      if ((this.fighting || this.koCam) && this.mode !== 'training') Replay.record(this);
      this.updateCine(dt);
      this.updateTemps(dt * scale);
      this.fx.update(dt * scale);
      this.updateHUD();
    } else if (this.screen !== 'fight') {
      this.alpha = 1;
      for (const f of this.f) f.animate(dt, this.t);
      this.fx.update(dt);
    }
    if (this.introOn) Intro.update(dt);
    Training.updateBoxes(this);
    this.updateCamera(dt); contactShadows(this.f);
    if (stageUpdate) stageUpdate(this.t);
    arenaUpdate(dt, this.t); Audio.crowdTick(this.screen === 'fight' && !this.paused && !Replay.on && this.mode !== 'training', dt);
    const c = this.cine, radial = this.introOn ? Intro.radial : c && (c.t < .95 || (c.t > 2.3 && c.t < 3.05)) ? 1 : this.koCam && this.slow > 0 ? .7 : 0;
    PostFX.update(dt, radial);
    if (this.screen === 'fight' && !this.paused) ambientFX(this.fx, dt, this.t);
    if (!this.noRender) renderFrame();
    if (GFX.fps) { this._fc = (this._fc || 0) + 1; this._ft = (this._ft || 0) + dt; if (this._ft > .5) { $('fps').textContent = Math.round(this._fc / this._ft) + ' FPS' + (DRS.gpu ? ' · GPU ' + DRS.gpu.toFixed(1) + ' ms' : '') + ' · ' + Math.round(renderScale() * 100) + '% RES · ' + GFX.level.toUpperCase(); this._fc = 0; this._ft = 0; } }
  }
  showHUD(on) { $('hud').classList.toggle('on', on); if (this._hudWarm) this.hudWarmStyle(!on); $('training').style.display = on && this.mode === 'training' ? 'block' : 'none'; $('timer').style.visibility = this.mode === 'training' ? 'hidden' : ''; }
  updateHUD(full) {
    const [a, b] = this.f; if (!a) return;
    if (full) {
      $('n1').textContent = a.c.name; $('n2').textContent = b.c.name + (this.mode === 'cpu' ? ' (CPU)' : '');
      $('n1').style.color = a.c.color; $('n2').style.color = b.c.color;
      for (const [i, f] of [[1, a], [2, b]]) {
        $('r' + i).innerHTML = [0, 1].map(k => `<div class="pip ${f.wins > k ? 'won' : ''}"></div>`).join('');
        const im = $('pt' + i); if (this.portraits[f.key]) { im.src = this.portraits[f.key]; im.style.visibility = ''; } else im.style.visibility = 'hidden';
        $('pf' + i).style.setProperty('--c', f.c.color); $('b' + i).textContent = STYLE_INFO[f.style].name; $('b' + i).style.color = f.c.color;
      }
      $('rl').textContent = this.mode === 'training' ? 'TRAINING' : (a.wins === 1 && b.wins === 1 ? 'FINAL' : 'ROUND ' + this.round);
    }
    const EL = this._hudE || (this._hudE = {}), E = id => EL[id] || (EL[id] = $(id)); // HUD nodes are static: look them up once
    const PR = this._hudP || (this._hudP = [[1, null], [2, null]]); PR[0][1] = a; PR[1][1] = b; // (no per-frame arrays)
    for (const [i, f] of PR) {
      const s = f.stamina / STAMINA.max; hudSet(E('s' + i), 'width', 'calc(' + Math.round(s * 200) / 2 + '% - 2px)');
      const sw = E('sw' + i); sw.classList.toggle('mid', s < .5 && s >= .22); sw.classList.toggle('low', s < .22);
      const bf = E('bf' + i);
      hudSet(bf, 'text', f.buff ? (f.buff.kind === 'dmg' ? 'POWER ▲' : 'SPEED ▲') + ' ' + Math.ceil(f.buff.t / 60) : f.slowT > 0 ? 'SLOWED' : f.rage ? 'RAGE' : '');
      hudSet(bf, 'color', f.rage && !f.buff && !(f.slowT > 0) ? THEME.accent : '');
    }
    E('timer').classList.toggle('hurry', this.timer <= 10 && this.mode !== 'training');
    const now = this.t, hdt = Math.min(.05, Math.max(0, now - (this._hudT ?? now))); this._hudT = now;
    for (const [i, f] of PR) {
      const pct = Math.max(0, f.hp / f.c.hp * 100);
      E('lowhp' + i).classList.toggle('on', pct < 25 && pct > 0 && this.fighting);
      const sg = 1 - (f.spCd || 0) / SPECIAL_CD; hudSet(E('g' + i), 'width', Math.round(sg * 100) + '%'); E('sg' + i).classList.toggle('full', sg >= 1);
      const fill = E('h' + i); hudSet(fill, 'width', pct.toFixed(1) + '%'); fill.classList.toggle('low', pct < 25);
      if (f._lag == null || pct >= f._lag) { f._lag = pct; f._lagHold = 0; }
      else { if (f._lastPct != null && pct < f._lastPct) { f._lagHold = now + .55; const box = fill.parentNode; box.classList.add('hit'); clearTimeout(box._t); box._t = setTimeout(() => box.classList.remove('hit'), 110); }
        if (now > f._lagHold) f._lag = Math.max(pct, f._lag - Math.max((f._lag - pct) * 3.2, 9) * hdt); }
      f._lastPct = pct; hudSet(E('l' + i), 'width', f._lag.toFixed(1) + '%');
      const m = E('m' + i), segs = m._segs || (m._segs = [...m.querySelectorAll('.seg')]);
      for (let k = 0; k < segs.length; k++) { const v = clamp((f.meter - k * 100) / 100, 0, 1); hudSet(segs[k].firstChild, 'width', Math.round(v * 200) / 2 + '%'); segs[k].classList.toggle('full', v >= 1); }
      const ready = f.meter >= 300;
      if (ready && !m.classList.contains('ready') && this.fighting) Audio.ready();
      m.classList.toggle('ready', ready);
    }
    hudSet(E('timer'), 'text', String(Math.ceil(this.timer)));
  }
  results(champ) { this.fighting = false; Audio.stopSong(); if (Arcade.on) Arcade.onResult(champ); else Menu.show('results', champ); }
}
const _projC = new THREE.Color(); // scratch colour for projectile trails
function restoreStageLights() { const s = stageCfg || {}; hemi.intensity = s.hemi?.[2] ?? .5; key.intensity = s.keyI ?? 2.4; }
function disposeTree(o) { o.traverse(x => { if (x.isMesh && !x.geometry?.userData.keep) { x.geometry?.dispose(); } }); } // cached sculpted meshes are shared

// ---------- portraits (rendered once with a small offscreen renderer) ----------
// a single high-res portrait (used by the VS and results screens)
const HIRES = {};
function renderPortrait(key, size = 512) {
  const k = key + '|' + GFX.style + '|' + size; if (HIRES[k]) return HIRES[k];
  let url = null;
  try { makePortraits(p => { url = p[key]; }, size, [ROSTER.find(r => r.key === key)], true); } catch (e) { url = null; }
  return (HIRES[k] = url || game.portraits[key]);
}
// ONE offscreen renderer for every portrait, kept alive (creating a WebGL context costs 300-500 ms each time)
let _PR = null;
function portraitRig() {
  if (_PR) return _PR;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true, powerPreference: 'low-power' });
  r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xcfd8ff, 0x302820, .9));
  const k1 = new THREE.DirectionalLight(0xfff0e0, 2.6); k1.position.set(1.5, 2.5, 3); sc.add(k1);
  const k2 = new THREE.DirectionalLight(0x6ab8ff, 1.6); k2.position.set(-3, 2, -2); sc.add(k2);
  return (_PR = { r, sc, cam: new THREE.PerspectiveCamera(26, 1, .05, 20), size: 0 });
}
const _idle = (fn) => window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 600 }) : setTimeout(fn, 16);
function makePortraits(done, sizeArg, list, sync) {
  const size = sizeArg || 160, P = portraitRig(), r = P.r, sc = P.sc, cam = P.cam;
  sc.environment = scene.environment;
  const out = {}; let i = 0; const L = list || ROSTER;
  const next = () => {
    if (i >= L.length) { done(out); return; }
    if (!sync && game.screen === 'fight' && !game.paused) { setTimeout(() => _idle(next), 500); return; } // never steal frames from a fight
    if (P.size !== size) { r.setSize(size, size, false); P.size = size; }
    const c = L[i++], h = makeHuman(c.spec, c.key); sc.add(h.root);
    for (const n of JN) h.j[n].quaternion.copy(POSES.guard.q[n]);
    h.j.hips.position.y = LEG.hip - .07; h.root.rotation.y = .35; h.root.updateMatrixWorld(true);
    const hp = new THREE.Vector3(); h.j.head.getWorldPosition(hp);
    if (h.toy) { cam.position.set(hp.x + .3, hp.y + .2, hp.z + 1.25); cam.lookAt(hp.x, hp.y + .12, hp.z); }
    else { cam.position.set(hp.x + .25, hp.y + .1, hp.z + .95); cam.lookAt(hp.x, hp.y + .06, hp.z); }
    r.render(sc, cam); out[c.key] = r.domElement.toDataURL('image/png');
    sc.remove(h.root); disposeTree(h.root);
    if (sync) next(); else _idle(next);
  };
  if (sync) next(); else _idle(next);
}

// ---------- arcade presentation (motion follows Anime.js easing curves via anim()) ----------
function hitStopFrames(h) { return h.pow >= 2 ? Math.min(Math.max(h.stop, 6), 9) : h.pow >= 1.2 ? 5 : h.pow >= .85 ? 4 : 3; } // 60 fps frames: 3 = 50 ms, 5 = 83 ms
function splashText(text, cls) {
  const el = $('rintro'); el.className = cls; el.innerHTML = ''; el.style.opacity = 1; el.style.transform = ''; const tok = el._tok = {};
  const line = document.createElement('div'); line.className = 'txt'; el.appendChild(line);
  const spans = [...text].map(ch => { const s = document.createElement('span'); s.textContent = ch === ' ' ? '\u00a0' : ch; line.appendChild(s); return s; });
  // each letter (and the whole splash) gets its own compositor layer: the per-frame scale/rotate/shake then only moves
  // already-painted layers on the GPU, instead of re-painting giant glyphs every frame (the K.O. / ROUND hitches)
  if (SPLASH_LAYERS.on) { el.style.willChange = 'transform, opacity'; line.style.willChange = 'transform'; for (const s of spans) s.style.willChange = 'transform, opacity'; }
  return { el, spans, tok, live: () => el._tok === tok };
}
function splashOut(sp, delay, dur = 300, grow = .35) {
  anim({ k: 1 }, { k: [1, 0] }, { delay, duration: dur, easing: 'inQuad', update: o => { if (!sp.live()) return; sp.el.style.opacity = o.k; sp.el.style.transform = `scale(${1 + (1 - o.k) * grow})`; } });
}
function streaks(sp, color) { // light streaks that wipe across behind the text
  for (let i = 0; i < 3; i++) {
    const b = document.createElement('div'); b.className = 'streak'; b.style.top = (34 + i * 16) + '%'; b.style.background = `linear-gradient(90deg,transparent,${color},#fff,${color},transparent)`; sp.el.prepend(b);
    anim({ k: 0 }, { k: [0, 1] }, { delay: i * 70, duration: 650, easing: 'outExpo', update: o => { b.style.transform = `translateX(${-120 + o.k * 240}%) scaleY(${1 - o.k * .6})`; b.style.opacity = 1 - o.k * .8; } });
  }
}
function roundCall(text) { // "ROUND 1": letters drop in one after another (stagger 45 ms, outBack)
  const sp = splashText(text, 'round'); streaks(sp, THEME.silver);
  sp.spans.forEach((s, i) => anim({ k: 0 }, { k: [0, 1] }, { delay: i * 45, duration: 560, easing: 'outBack', update: o => { s.style.transform = `translateY(${(1 - o.k) * -90}px) scale(${2.4 - 1.4 * o.k})`; s.style.opacity = clamp(o.k * 1.8, 0, 1); } }));
  splashOut(sp, 1050, 260, .25);
}
function fightCall() { // "FIGHT!": elastic burst + shockwave ring
  const sp = splashText('FIGHT!', 'fight'); streaks(sp, THEME.accent);
  const ring = document.createElement('div'); ring.className = 'shock'; sp.el.appendChild(ring);
  anim({ k: 0 }, { k: [0, 1] }, { duration: 750, easing: 'outElastic', update: o => { if (sp.live()) sp.el.querySelector('.txt').style.transform = `scale(${.25 + .75 * o.k})`; } });
  anim({ k: 0 }, { k: [0, 1] }, { duration: 650, easing: 'outExpo', update: o => { ring.style.transform = `translate(-50%,-50%) scale(${.15 + o.k * 3.2})`; ring.style.opacity = 1 - o.k; } });
  splashOut(sp, 820, 320, .5);
}
const SPLASH_LAYERS = { on: true };
window.__splash = { SPLASH_LAYERS, roundCall: t => roundCall(t), fightCall: () => fightCall(), koSplash: () => koSplash() }; // perf tests
function koSplash() { // giant K . O slammed in letter by letter, trembles, holds, fades
  const sp = splashText('K.O.', 'ko'); streaks(sp, THEME.accent);
  const ring = document.createElement('div'); ring.className = 'shock red'; sp.el.appendChild(ring);
  anim({ k: 0 }, { k: [0, 1] }, { duration: 800, easing: 'outExpo', update: o => { ring.style.transform = `translate(-50%,-50%) scale(${.2 + o.k * 4})`; ring.style.opacity = 1 - o.k; } });
  sp.spans.forEach((s, i) => anim({ k: 0 }, { k: [0, 1] }, { delay: i * 85, duration: 430, easing: 'outExpo', update: o => { s.style.transform = `scale(${4.2 - 3.2 * o.k}) rotate(${(1 - o.k) * (i % 2 ? 14 : -14)}deg)`; s.style.opacity = clamp(o.k * 2.2, 0, 1); } }));
  anim({ k: 0 }, { k: [0, 1] }, { delay: 420, duration: 1000, easing: 'linear', update: o => { if (!sp.live()) return; const a = (1 - o.k) * 7; sp.el.style.transform = `translate(${rand(-a, a)}px,${rand(-a, a)}px)`; } });
  splashOut(sp, 2000, 380, .4);
}

