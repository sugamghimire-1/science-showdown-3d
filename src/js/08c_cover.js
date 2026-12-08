// ===== 08c_cover.js =====
// ---------- opening: our own sports-broadcast style intro ----------
// The arena lights slam on, three fighters get a close-up each under the spotlights with a broadcast name card,
// then a line-up of five, then the logo (09_intro.js). The title menu after it is the original one (08_menu.js).
// Smoothness: no new lights (it re-aims the intro's three point lights, so no new shader variants), the fighters
// are cached sculpts built and compiled behind the loading screen (09_intro.js step 6), and the HTML cards only
// animate transform / opacity.

// close-ups first, then the line-up
const COVER_HEROES = [['jensen', 'guard'], ['einstein', 'point'], ['curie', 'taunt'], ['tesla', 'guard'], ['ada', 'point'], ['turing', 'taunt'], ['newton', 'guard'], ['davinci', 'point']];
const _cvA = new THREE.Vector3(), _cvB = new THREE.Vector3(), _cvX = new THREE.Vector3(1, 0, 0), _cvUp = new THREE.Vector3(0, 1, 0);
// shot list: [start, kind, hero index]. The logo lands at Intro.logoT (7 s).
const CINE_SHOTS = [[0, 'A', 0], [2.6, 'B', 1], [4.1, 'C', 2], [5.4, 'L', -1]];
const CoverStage = {
  built: false, on: false, heroes: [], flash: 0, X: 1.0, shot: -1,
  build() {
    if (this.built) return; this.built = true;
    const g = this.group = new THREE.Group(); g.visible = false; Intro.group.add(g);
    const X = this.X, add = (m) => { g.add(m); return m; };
    const glowMat = (map, color, op) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const radial = (stops) => canvasTex(128, 128, (x) => { const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [o, c] of stops) gr.addColorStop(o, c); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); });
    const soft = radial([[0, 'rgba(255,255,255,1)'], [.35, 'rgba(255,255,255,.42)'], [1, 'rgba(255,255,255,0)']]);
    // polished dark floor, light pools and a court marking under the hero
    const floor = add(new THREE.Mesh(new THREE.CircleGeometry(10, 64), new THREE.MeshStandardMaterial({ color: 0x09080b, roughness: .22, metalness: .85, envMapIntensity: .3 })));
    floor.rotation.x = -Math.PI / 2; floor.position.set(X, 0, -1);
    const pool = (r, c, op, y) => { const m = add(new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), glowMat(soft, c, op))); m.rotation.x = -Math.PI / 2; m.position.set(X, y, 0); m.userData.op = op; return m; };
    this.pools = [pool(1.25, 0xfff1e6, .5, .004), pool(3.6, themeHex('accent'), .28, .003)];
    const ringTex = canvasTex(512, 512, (x) => {
      x.clearRect(0, 0, 512, 512); x.translate(256, 256); x.strokeStyle = '#fff';
      x.lineWidth = 5; x.globalAlpha = .9; x.beginPath(); x.arc(0, 0, 232, 0, Math.PI * 2); x.stroke();
      x.lineWidth = 2; x.globalAlpha = .55; x.beginPath(); x.arc(0, 0, 200, 0, Math.PI * 2); x.stroke();
      for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, big = i % 6 === 0, l = big ? 22 : 9; x.globalAlpha = big ? .95 : .45; x.lineWidth = big ? 4 : 2; x.beginPath(); x.moveTo(Math.cos(a) * 205, Math.sin(a) * 205); x.lineTo(Math.cos(a) * (205 + l), Math.sin(a) * (205 + l)); x.stroke(); }
      x.globalAlpha = 1; x.lineWidth = 12; for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(0, 0, 246, i * 2.094 + .2, i * 2.094 + 1.15); x.stroke(); }
    });
    this.ring = add(new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.3), glowMat(ringTex, themeHex('accent'), .75)));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.set(X, .006, 0);
    // backdrop: a crimson glow and our slash marks
    const glow = add(new THREE.Mesh(new THREE.PlaneGeometry(13, 8), glowMat(soft, themeHex('accent'), .34))); glow.position.set(X + .3, 2.3, -6.5);
    const fadeV = canvasTex(16, 256, (x) => { const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 16, 256); });
    this.slashes = [[-1.7, themeHex('accent'), .55, .5], [.15, themeHex('silver'), .14, .2], [2.0, themeHex('accent'), .3, .32]].map(([dx, c, w, op]) => {
      const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, 15), glowMat(fadeV, c, op))); m.position.set(X + dx, 2.2, -5.2); m.rotation.z = -.42; m.userData.op = op; return m; });
    // arena spotlights: open cones with a view-dependent soft edge (one shader for all three)
    const beamMat = new THREE.ShaderMaterial({ uniforms: { col: { value: new THREE.Color(0xffffff) }, op: { value: .4 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: 'varying float vV; varying vec3 vN; varying vec3 vP;\nvoid main(){ vV = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform vec3 col; uniform float op; varying float vV; varying vec3 vN; varying vec3 vP;\nvoid main(){ float f = abs(dot(normalize(vN), normalize(-vP))); float a = f * f * mix(.16, 1.0, vV * vV) * smoothstep(0.0, .1, vV) * op; gl_FragColor = vec4(col, a);\n#include <colorspace_fragment>\n}' });
    const beam = (sx, sy, sz, tx, tz, r, c, op) => {
      const S = new THREE.Vector3(sx, sy, sz), T = new THREE.Vector3(tx, 0, tz), m = add(new THREE.Mesh(new THREE.CylinderGeometry(.05, r, S.distanceTo(T), 32, 1, true), beamMat.clone()));
      m.material.uniforms.col.value.set(c); m.material.uniforms.op.value = op; m.userData.op = op;
      m.position.copy(S).add(T).multiplyScalar(.5); m.quaternion.setFromUnitVectors(_cvUp, _cvA.copy(S).sub(T).normalize()); return m;
    };
    this.beams = [beam(X - 2.7, 7.6, -2.6, X - .1, .1, 1.05, 0xfff0e4, .36), beam(X + 2.9, 7.3, -1.9, X + .15, 0, .95, 0xffe2d6, .28), beam(X + .3, 8.2, -4.2, X, -.4, 1.45, themeHex('accent'), .3)];
    // haze: soft noise sheets drifting through the light
    const hazeTex = canvasTex(256, 128, (x) => {
      x.clearRect(0, 0, 256, 128);
      for (let i = 0; i < 46; i++) { const cx = rand(256), cy = rand(42, 86), r = rand(14, 36), a = rand(.1, .28).toFixed(2);
        for (const ox of [-256, 0, 256]) { const gr = x.createRadialGradient(cx + ox, cy, 0, cx + ox, cy, r); gr.addColorStop(0, 'rgba(255,255,255,' + a + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(cx + ox - r, cy - r, r * 2, r * 2); } }
    });
    this.haze = [[X, 1.1, -3.3, 14, 4.4, 0xd9c8c0, .22, .012], [X, .3, .9, 12, 2, 0xffffff, .1, -.018], [X - 1, 2.7, -5.6, 17, 6, themeHex('accent'), .24, .007]].map(([x, y, z, w, h, c, op, sp]) => {
      const t = hazeTex.clone(); t.wrapS = THREE.RepeatWrapping; t.offset.x = rand(1); t.needsUpdate = true;
      const m = add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), glowMat(t, c, op))); m.position.set(x, y, z); m.userData.sp = sp; m.userData.op = op; return m; });
    // dust motes hanging in the beams
    const N = 240, mp = new Float32Array(N * 3); for (let i = 0; i < N; i++) mp.set([rand(-2.4, 2.4), rand(.1, 4.4), rand(-3.2, 1.2)], i * 3);
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    this.motes = add(new THREE.Points(mg, new THREE.PointsMaterial({ color: 0xffe9dc, size: .02, map: soft, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }))); this.motes.position.x = X;
    // lens flare from a rig light in the top right: star, anamorphic streak and ghosts along the line through the centre
    const sp = (map, color, op) => new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }));
    const star = radial([[0, 'rgba(255,255,255,1)'], [.07, 'rgba(255,244,236,.95)'], [.25, 'rgba(255,170,160,.2)'], [1, 'rgba(0,0,0,0)']]);
    const ghost = radial([[0, 'rgba(255,255,255,.04)'], [.62, 'rgba(255,255,255,.12)'], [.84, 'rgba(255,255,255,.3)'], [1, 'rgba(0,0,0,0)']]);
    this.fix = new THREE.Vector3(X + 2.35, 3.15, -3.2);
    this.flareS = add(sp(star, 0xffffff, .9)); this.flareA = add(sp(Intro.flare.material.map, 0xffd8cc, .55));
    this.ghosts = [[.3, .22, themeHex('accent'), .35], [.62, .12, 0xffffff, .25], [1.2, .42, themeHex('silver'), .16], [1.45, .18, themeHex('accent'), .22]].map(([f, s, c, op]) => { const m = add(sp(ghost, c, op)); m.userData = { f, s, op }; return m; });
    for (const m of [this.flareS, this.flareA, ...this.ghosts]) m.renderOrder = 14;
    // the featured fighters (cached sculpts, so this is only rig + material setup)
    this.heroG = add(new THREE.Group());
    for (const [k, pose] of COVER_HEROES) {
      if (!CHARS[k]) continue;
      try {
        const h = makeHuman(CHARS[k].spec, k); h.root.traverse(o => { if (!o.isMesh) return; if (o.userData.shadowProxy) { o.visible = false; return; } o.castShadow = false; });
        const A = new Animator(h); A.target(pose); for (let i = 0; i < 40; i++) A.apply(1 / 30, 30);
        h.root.visible = false; this.heroG.add(h.root); this.heroes.push({ k, pose, h, A });
      } catch (e) { console.warn('cover hero', k, e); }
    }
  },
  // loader warm-up: every hero visible in front of the camera so its programs compile and its textures upload
  warm(on) {
    this.build(); this.group.visible = on;
    this.heroes.forEach((H, i) => { H.h.root.visible = on; if (on) H.h.root.position.set((i - 3.5) * .9, 0, -4); });
  },
  // broadcast overlay: a name card (lower third), a big line-up caption and the corner "live" bug
  overlay() {
    if (this.ov) return this.ov;
    const el = document.createElement('div'); el.id = 'bcast';
    el.innerHTML = '<div class="bc-bug"><i></i>SCIENCE SHOWDOWN<b>LIVE</b></div><div class="bc-lt"><div class="bc-no"></div><div class="bc-nm"><b></b><span></span></div></div><div class="bc-big"><b></b><span></span></div>';
    $('introUI').appendChild(el); return (this.ov = el);
  },
  cardOn(H, side) {
    const lt = this.overlay().querySelector('.bc-lt'), c = CHARS[H.k];
    lt.querySelector('.bc-no').textContent = String(ROSTER.findIndex(r => r.key === H.k) + 1).padStart(2, '0');
    lt.querySelector('b').textContent = c.full; lt.querySelector('span').textContent = c.tag;
    lt.className = 'bc-lt ' + side; void lt.offsetWidth; lt.classList.add('on');
  },
  cardOff() { this.ov?.querySelector('.bc-lt')?.classList.remove('on'); },
  bigOn(on) {
    const b = this.overlay().querySelector('.bc-big');
    if (on) { b.querySelector('b').textContent = ROSTER.length + ' FIGHTERS'; b.querySelector('span').textContent = 'ONE CHAMPION'; }
    b.classList.toggle('on', on);
  },
  once(id, t, at) { this._ev ||= new Set(); if (t >= at && !this._ev.has(id)) { this._ev.add(id); return true; } return false; },
  // called by Intro.update every frame while t < logoT
  cine(t, dt) {
    this.build(); const I = Intro, X = this.X, cam = camera;
    if (!this.on) { this.on = true; this.group.visible = true; this.overlay().classList.add('on'); this.shot = -1; this._ev = null; }
    I.tunnel.visible = false; I.sil.visible = false;
    let s = 0; for (let i = 0; i < CINE_SHOTS.length; i++) if (t >= CINE_SHOTS[i][0]) s = i;
    const [t0, kind, hi] = CINE_SHOTS[s], t1 = s + 1 < CINE_SHOTS.length ? CINE_SHOTS[s + 1][0] : I.logoT, len = t1 - t0, lt = t - t0;
    const u = clamp(lt / len, 0, 1), e = ease.io(u);
    if (s !== this.shot) { // hard cut
      this.shot = s; this.flash = 1; this.cardOff(); this.bigOn(false); this._carded = false;
      if (s > 0) { game.flash(.3); Audio.boom(1.1); }
      this.heroes.forEach(H => { H.h.root.visible = false; });
      if (kind === 'L') {
        this.heroes.slice(3, 8).forEach((H, i) => { const r = H.h.root; r.visible = true; r.position.set(X + (i - 2) * 1.05, 0, -Math.abs(i - 2) * .45); r.rotation.y = -(i - 2) * .18; H.A.target(H.pose); });
        Audio.riser(1.6);
      } else {
        const H = this.heroes[hi];
        if (H) { const r = H.h.root; r.visible = true; r.position.set(X, 0, 0); r.rotation.y = kind === 'B' ? .55 : -.18; H.A.target('guard'); for (let i = 0; i < 20; i++) H.A.apply(1 / 30, 30); H.A.target(H.pose); }
      }
    }
    // the lights come on one by one in the first shot; after that they are up
    const up = s > 0 ? 1 : clamp((t - .45) / .12, 0, 1), up2 = s > 0 ? 1 : clamp((t - .8) / .12, 0, 1);
    if (s === 0 && this.once('lt1', t, .45)) { Audio.boom(1.4); this.flash = .8; }
    if (s === 0 && this.once('lt2', t, .8)) { Audio.boom(1); this.flash = .8; }
    this.rig(t, dt, [up, up2, up2], .15 + .85 * up);
    // broadcast name card for each close-up, the big caption for the line-up
    const H = hi >= 0 ? this.heroes[hi] : null, cardTime = lt > (s === 0 ? 1.1 : .3) && lt < len - .15;
    if (H && cardTime && !this._carded) { this._carded = true; this.cardOn(H, kind === 'B' ? 'R' : 'L'); }
    else if (this._carded && !cardTime) { this._carded = false; this.cardOff(); }
    if (kind === 'L' && lt > .25 && !this._big) { this._big = true; this.bigOn(true); }
    if (kind !== 'L') this._big = false;
    // cameras
    if (kind === 'A') { // slow push-in from the chest to the face, low angle
      cam.position.set(X + lerp(.55, .22, e), lerp(1.2, 1.5, e), lerp(2.3, 1.15, e)); cam.lookAt(X, lerp(1.35, 1.58, e), 0);
    } else if (kind === 'B') { // tracking orbit round the side
      const a = lerp(1.15, .45, e), r = 1.9; cam.position.set(X + Math.sin(a) * r, 1.32, Math.cos(a) * r); cam.lookAt(X, 1.4, 0);
    } else if (kind === 'C') { // crane down to a hero angle
      cam.position.set(X - lerp(.5, .2, e), lerp(2.5, .75, e), lerp(2.0, 2.4, e)); cam.lookAt(X, lerp(1.1, 1.45, e), 0);
    } else { // line-up: pull back and up while the black hole opens behind them
      cam.position.set(X + Math.sin(t * .6) * .3, lerp(1.1, 1.8, e), lerp(3.2, 6.4, e)); cam.lookAt(X, lerp(1.15, 1.6, e), -2);
      const g = ease.out(u); I.bh.scale.setScalar(g * 5); I.bhGlow.scale.setScalar(g * 34);
    }
    cam.rotation.z = 0; cam.updateMatrixWorld();
    for (const Q of this.heroes) if (Q.h.root.visible) { Q.A.extra.setFromAxisAngle(_cvX, Math.sin(t * 1.7) * .025); Q.A.apply(dt, kind === 'L' ? 5 : 7); }
    this.flareFx(cam);
  },
  // the intro's three point lights become key, warm rim and cool rim; beams flicker and flare with each cut
  rig(t, dt, beamsUp, keyUp) {
    const I = Intro, X = this.X; this.flash = Math.max(0, this.flash - dt * 2.2); const fl = this.flash * this.flash;
    I.logoLight.position.set(X - .9, 2.5, 2.8); I.logoLight.intensity = (16 + fl * 26) * keyUp;
    I.rimL.position.set(X - 1.6, 2.6, -1.5); I.rimL.intensity = 30 + fl * 30;
    I.rimR.position.set(X + 1.8, 2.1, -1.1); I.rimR.intensity = 24 + fl * 30;
    this.flick = 1 + Math.sin(t * 7.3) * .03 + Math.sin(t * 2.1) * .04;
    this.beams.forEach((b, i) => { b.material.uniforms.op.value = b.userData.op * (this.flick + fl * .9) * beamsUp[i]; });
    for (const h of this.haze) h.material.map.offset.x += dt * h.userData.sp;
    this.pools[0].material.opacity = this.pools[0].userData.op * (1 + fl * .6) * keyUp; this.pools[1].material.opacity = this.pools[1].userData.op * keyUp;
    this.ring.rotation.z += dt * .05; this.motes.rotation.y += dt * .04;
    for (let i = 0; i < this.slashes.length; i++) this.slashes[i].material.opacity = this.slashes[i].userData.op * (.85 + Math.sin(t * .8 + i * 2) * .15) * keyUp;
  },
  // lens flare: ghosts sit on the line from the rig light through the screen centre
  flareFx(cam) {
    const fl = this.flash * this.flash; _cvA.copy(this.fix).project(cam);
    const px = _cvA.x, py = _cvA.y, vis = (_cvA.z < 1 ? clamp(1.25 - Math.max(Math.abs(px), Math.abs(py)), 0, 1) : 0) * (this.flick || 1);
    this.flareS.position.copy(this.fix); this.flareS.scale.setScalar(1.5 + fl * 1.2); this.flareS.material.opacity = .9 * vis;
    this.flareA.position.copy(this.fix); this.flareA.scale.set(9 + fl * 6, .3, 1); this.flareA.material.opacity = (.5 + fl * .4) * vis;
    for (const m of this.ghosts) { const u = m.userData; _cvB.set(px * (1 - 2 * u.f), py * (1 - 2 * u.f), .5).unproject(cam); m.position.copy(_cvB); m.scale.setScalar(u.s * _cvB.distanceTo(cam.position)); m.material.opacity = u.op * vis; }
  },
  // the logo has landed (or the intro was skipped / left): the stage goes away
  exit() {
    if (!this.on) return; this.on = false; this.group.visible = false; this.cardOff(); this.bigOn(false); this.ov?.classList.remove('on'); this._ev = null; this.shot = -1;
    for (const H of this.heroes) H.h.root.visible = false;
  },
};

// ---------- wipe: an orange, cream and navy slash that covers a hard cut (into a fight, back to the title) ----------
const Wipe = {
  busy: false, el: null, fn: null,
  ok() { return !this.busy && !GFX.calm && !window.__noWipe; },
  run(fn) {
    if (!this.el) { this.el = document.createElement('div'); this.el.id = 'cvWipe'; this.el.innerHTML = '<i></i><i></i><i></i>'; document.body.appendChild(this.el); }
    const el = this.el; this.busy = true; this.fn = fn;
    el.className = ''; void el.offsetWidth; el.className = 'in';
    setTimeout(() => {
      const f = this.fn; this.fn = null;
      try { if (f) f(); } catch (e) { console.error(e); }
      el.className = 'out'; setTimeout(() => { if (el.className === 'out') el.className = ''; this.busy = false; }, 560);
    }, 340);
  },
};

// ---------- menu hooks: the original menu, plus the wipe and the special-thanks corner on the title ----------
const TITLE_SCREENS = ['title', 'settings', 'controlsInfo'];
const _menuShow = Menu.show;
Menu.show = function (name, arg) {
  const prev = this.cur;
  // leaving or entering the title backdrop: cut under the wipe
  if (prev && prev !== 'intro' && TITLE_SCREENS.includes(prev) !== TITLE_SCREENS.includes(name) && Wipe.ok()) return Wipe.run(() => this.show(name, arg));
  document.body.classList.toggle('cv-on', TITLE_SCREENS.includes(name)); // fight call-outs stay hidden behind the title
  if (TITLE_SCREENS.includes(name)) ANN.classList.remove('show', 'ko');
  _menuShow.call(this, name, arg);
  if (name === 'title') MENU.insertAdjacentHTML('beforeend', '<div class="cv-thanks">Special thanks to <b>@a_bn56</b> and <b>@sugg.aam</b></div>');
  // the VS screen hands over to the fight under the wipe too
  if (name === 'vs' && this.skip) {
    const sk = this.skip, w = () => { if (this.skip !== w) return; this.skip = null; if (Wipe.ok()) Wipe.run(sk); else sk(); };
    this.skip = w;
  }
};
