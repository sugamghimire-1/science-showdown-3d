// ===== 09_intro.js =====
// ---------- opening cinematic + title backdrop ----------
// 0-1s sparks in darkness · 1-3.5s warp tunnel of equations · 3.5-5.5s lightning-lit silhouettes · 5.5-7s black hole erupts · 7s logo slam
const FONT_URL = './three/examples/fonts/helvetiker_bold.typeface.json';
// single-file build embeds the font JSON (no network, no file access)
const loadFont = (url, cb, p, e) => window.__FONT_JSON ? setTimeout(() => cb(new FontLoader().parse(window.__FONT_JSON))) : new FontLoader().load(url, cb, p, e);
const _im = new THREE.Matrix4(), _iq0 = new THREE.Quaternion(), _is = new THREE.Vector3(), _ip = new THREE.Vector3(), _ic = new THREE.Color();
const _iv = new THREE.Vector3(), _icols = [themeHex('accent'), themeHex('silver')], _icolsF = [themeHex('accent'), themeHex('silver'), themeHex('energy'), themeHex('p1')].map(c => new THREE.Color(c));
let _fadeOn = null; const $ifade = (on) => { on = !!on; if (on === _fadeOn) return; _fadeOn = on; document.getElementById('ifade')?.classList.toggle('on', on); };
let _brandOn = null; const $brand = (on) => { on = !!on; if (on === _brandOn) return; _brandOn = on; document.querySelector('#introUI .brand')?.classList.toggle('on', on); };
const Intro = {
  built: false, on: false, cinematic: false, waiting: false, t: 0, radial: 0, logoT: 7.0,
  build() {
    if (this.built) return; this.built = true;
    const g = this.group = new THREE.Group(); g.visible = false; scene.add(g);
    // starfield
    const N = 3000, p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const v = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(120, 220)); p.set([v.x, v.y, v.z], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.3, sizeAttenuation: false, toneMapped: false })));
    // warp tunnel: glowing equations + speed streaks
    const eqs = ['E = mc²', 'F = ma', '∇·E = ρ/ε₀', 'iħ ∂ψ/∂t = Ĥψ', 'λ = h/p', 'Σ', '∫ f(x) dx', '01001011', 'e^{iπ}+1=0', 'PV = nRT', 'ΔS ≥ 0', 'c = 299 792 458', 'GPU', '>> RUN', 'F = G·m₁m₂/r²', 'a² + b² = c²'];
    const cols = [THEME.accent, THEME.silver, THEME.energy, THEME.p2, THEME.p1, '#ffffff'];
    this.tunnel = new THREE.Group(); g.add(this.tunnel);
    // equations: ONE instanced draw from a white-glyph atlas, tinted per instance (was 110 sprites / up to 48 textures)
    const CW = 512, CH = 128, AC = 2, AR = Math.ceil(eqs.length / AC);
    const atlas = canvasTex(CW * AC, CH * AR, (x) => { x.clearRect(0, 0, CW * AC, CH * AR); x.font = 'bold 64px Rajdhani, Bahnschrift, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.shadowColor = '#fff'; x.shadowBlur = 20;
      eqs.forEach((txt, i) => x.fillText(txt, (i % AC) * CW + CW / 2, Math.floor(i / AC) * CH + CH / 2)); });
    atlas.colorSpace = THREE.NoColorSpace; atlas.anisotropy = 4;
    const NE = 110, eqMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: atlas }, cell: { value: new THREE.Vector2(1 / AC, 1 / AR) }, op: { value: .9 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: 'attribute vec2 aCell; attribute vec3 aCol; uniform vec2 cell; varying vec2 vUv; varying vec3 vCol;\nvoid main(){ vUv = aCell + uv * cell; vCol = aCol; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D map; uniform float op; varying vec2 vUv; varying vec3 vCol;\nvoid main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(vCol * t.rgb, t.a * op);\n#include <colorspace_fragment>\n}',
    });
    const em = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), eqMat, NE), cellA = new Float32Array(NE * 2), colA = new Float32Array(NE * 3);
    for (let i = 0; i < NE; i++) {
      const ei = i % eqs.length, sc = rand(1, 2.2), a = rand(Math.PI * 2), r = rand(2.2, 6);
      cellA[i * 2] = (ei % AC) / AC; cellA[i * 2 + 1] = 1 - (Math.floor(ei / AC) + 1) / AR; // canvas textures are flipped: row 0 sits at the top
      _ic.set(cols[i % cols.length]); colA[i * 3] = _ic.r; colA[i * 3 + 1] = _ic.g; colA[i * 3 + 2] = _ic.b;
      _ip.set(Math.cos(a) * r, Math.sin(a) * r, -rand(4, 160)); _is.set(2 * sc, sc / 2, 1); em.setMatrixAt(i, _im.compose(_ip, _iq0, _is));
    }
    em.geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cellA, 2)); em.geometry.setAttribute('aCol', new THREE.InstancedBufferAttribute(colA, 3));
    em.frustumCulled = false; this.tunnel.add(em); this.eqMat = eqMat;
    // speed streaks: ONE instanced draw (was 160 meshes), stretched per instance as the warp accelerates
    const NS = 160; this.streakData = new Float32Array(NS * 4); this.stretch = 0;
    this.streakMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(.02, .02, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), NS);
    for (let i = 0; i < NS; i++) { const a = rand(Math.PI * 2), r = rand(1.2, 7); this.streakData.set([Math.cos(a) * r, Math.sin(a) * r, -rand(0, 170), rand(2, 7)], i * 4); this.streakMesh.setColorAt(i, _ic.set(pick([themeHex('accent'), 0xffffff, themeHex('silver'), themeHex('energy')]))); }
    this.streakMesh.frustumCulled = false; this.tunnel.add(this.streakMesh); this.setStretch(1); this.makeRings();
    // silhouettes lit by lightning
    this.sil = new THREE.Group(); this.sil.position.z = -175; g.add(this.sil);
    const black = new THREE.MeshStandardMaterial({ color: 0x020203, roughness: .3, metalness: .55, envMapIntensity: 0 });
    const picks = ['einstein', 'jensen', 'tesla', 'elon', 'curie'];
    picks.forEach((k, i) => {
      const h = makeHuman(CHARS[k].spec, k); h.root.traverse(o => { if (o.isMesh) { if (o.userData.shadowProxy) { o.visible = false; return; } o.material = black; o.castShadow = false; } });
      const pose = POSES[['armsCross', 'guard', 'point', 'win2', 'taunt'][i]];
      for (const n of JN) h.j[n].quaternion.copy(pose.q[n]); h.j.hips.position.y = LEG.hip + pose.hy;
      h.root.position.set((i - 2) * 1.5, 0, -Math.abs(i - 2) * .6); h.root.rotation.y = (i - 2) * -.25; this.sil.add(h.root);
    });
    // floor sheen + god-ray backlights behind the line-up
    const shaft = canvasTex(64, 256, (x) => { const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 256);
      const h = x.createLinearGradient(0, 0, 64, 0); h.addColorStop(0, 'rgba(0,0,0,1)'); h.addColorStop(.5, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,1)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = h; x.fillRect(0, 0, 64, 256); });
    this.shafts = [];
    [[-4.2, themeHex('accent'), .35], [-1.4, themeHex('silver'), -.12], [1.6, themeHex('energy'), .15], [4.4, themeHex('p1'), -.3]].forEach(([x, c, r]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 14), new THREE.MeshBasicMaterial({ map: shaft, color: c, transparent: true, opacity: .0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      m.position.set(x, 5, -4); m.rotation.z = r; this.sil.add(m); this.shafts.push(m);
    });
    const sheen = new THREE.Mesh(new THREE.CircleGeometry(9, 48), new THREE.MeshStandardMaterial({ color: 0x05060a, roughness: .18, metalness: .9, envMapIntensity: .25 }));
    sheen.rotation.x = -Math.PI / 2; sheen.position.y = .002; this.sil.add(sheen);
    // anamorphic flare for the logo slam
    this.flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(256, 32, (x) => { x.clearRect(0, 0, 256, 32); x.save(); x.scale(1, 32 / 256); const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.12, 'rgba(255,226,214,.55)'); gr.addColorStop(.45, 'rgba(230,110,120,.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256); x.restore(); }),
      color: 0xf6e8de, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false, opacity: 0 }));
    this.flare.scale.set(30, 1.2, 1); this.flare.position.set(0, 2.9, -7.6); this.flare.renderOrder = 12; g.add(this.flare); this.flareT = 0;
    this.rimL = new THREE.PointLight(themeHex('accent'), 0, 30, 1.5); this.rimL.position.set(-3, 4, -180); g.add(this.rimL);
    this.rimR = new THREE.PointLight(themeHex('silver'), 0, 30, 1.5); this.rimR.position.set(3, 4, -180); g.add(this.rimR);
    this.bolts = [];
    // black hole
    this.bh = makeProp('blackhole', 1, 0xffa040); this.bh.position.set(0, 4, -40); this.bh.scale.setScalar(.01); g.add(this.bh);
    this.bhGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(128, 128, (x) => { const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,190,180,.7)'); gr.addColorStop(.4, 'rgba(215,38,61,.26)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); }),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.bhGlow.scale.setScalar(.01); this.bhGlow.position.copy(this.bh.position); g.add(this.bhGlow);
    this.rings = [];
    // logo (3D text if the font loads, otherwise a glowing sprite)
    this.logo = new THREE.Group(); this.logo.position.set(0, 2.9, -8); this.logo.visible = false; g.add(this.logo);
    const gold = new THREE.MeshStandardMaterial({ color: themeHex('accent'), metalness: .75, roughness: .28, emissive: 0x3a0610, emissiveIntensity: .7 }); // "SHOWDOWN": crimson
    const steel = new THREE.MeshStandardMaterial({ color: themeHex('silver'), metalness: 1, roughness: .2, emissive: 0x1a1418, emissiveIntensity: .6 }); // "SCIENCE": warm steel
    const edge = glowMat(themeHex('silver'));
    loadFont(FONT_URL, (font) => {
      const mk = (txt, size, mat, y) => {
        const geo = new TextGeometry(txt, { font, size, height: size * .32, curveSegments: 6, bevelEnabled: true, bevelThickness: size * .06, bevelSize: size * .04, bevelSegments: 3 });
        geo.computeBoundingBox(); geo.translate(-(geo.boundingBox.max.x - geo.boundingBox.min.x) / 2, 0, 0);
        const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = false; this.logo.add(m); return m;
      };
      mk('SCIENCE', .62, steel, .55); mk('SHOWDOWN', .82, gold, -.45);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(5.6, .05, .05), edge); bar.position.y = .38; this.logo.add(bar);
    }, undefined, () => { const s = textSprite('SCIENCE SHOWDOWN', THEME.accent, 1.8); this.logo.add(s); });
    const sub = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(ROSTER.length + ' FIGHTERS, ' + STAGES.length + ' ARENAS', 1024, 128, THEME.muted, null, 'bold 64px Rajdhani, Bahnschrift, sans-serif'), transparent: true, depthWrite: false, toneMapped: false }));
    sub.scale.set(4.4, .55, 1); sub.position.y = -1.05; this.logo.add(sub);
    this.logoLight = new THREE.PointLight(0xffd6c8, 0, 20, 1.5); this.logoLight.position.set(0, 3, -4); g.add(this.logoLight);
  },
  start() {
    this.build(); this.on = true; this.cinematic = true; this.waiting = false; this.t = 0; this.events = new Set(); Audio.unlock();
    this.show(true); $('introUI').classList.add('on'); $('pressKey').classList.remove('on'); $('skipHint').style.display = '';
    MENU.classList.add('hide'); Audio.stopSong();
  },
  show(on) {
    const G = game; G.introOn = on; this.group.visible = on;
    if (stageGroup) stageGroup.visible = !on;
    for (const f of G.f) f.h.root.visible = !on;
    if (on) { this._fog = scene.fog; this._bg = scene.background; scene.fog = null; scene.background = new THREE.Color(0x000000); }
    else if (this._fog !== undefined) { scene.fog = this._fog; scene.background = this._bg; }
  },
  enterTitle() {
    this.build();
    if (!this.on) { this.show(true); this.on = true; }
    this.cinematic = false; this.waiting = false; this.t = Math.max(this.t, this.logoT + 1.5);
    this.logo.visible = true; this.logo.position.z = -8; this.logo.scale.setScalar(1); this.bh.scale.setScalar(5); this.bhGlow.scale.setScalar(34);
    this.tunnel.visible = false; this.sil.visible = false; $('introUI').classList.remove('on');
  },
  leave() { $brand(false); $ifade(false); if (!this.on) return; this.on = false; this.cinematic = false; this.waiting = false; this.show(false); $('introUI').classList.remove('on'); },
  anyKey() {
    if (this.cinematic && this.t < this.logoT) { this.t = this.logoT - .05; this.events = new Set(['a', 'b', 'c', 'd', 'e']); this.tunnel.visible = false; this.sil.visible = false; $ifade(false); return; } // skip to the logo slam (the skipped beats would have hidden these)
    if (this.waiting) { this.waiting = false; Audio.ok(); Menu.show('title'); }
  },
  once(id, at) { if (this.t >= at && !this.events.has(id)) { this.events.add(id); return true; } return false; },
  update(dt) {
    if (!this.on) return;
    this.t += dt; const t = this.t, fx = game.fx;
    const cam = camera;
    // ---- cinematic beats ----
    if (this.cinematic) {
      if (this.once('a', .05)) { Audio.rumble(2.5); Audio.crackle(); }
      if (t < 1) { // sparks in the dark
        this.tunnel.visible = false; this.sil.visible = false;
        if (Math.random() < .5) fx.sparks(_iv.set(rand(-2, 2), rand(0, 3), -6), pick(_icols), 10, 3, .05);
        cam.position.set(0, 1.5, 0); cam.lookAt(0, 1.5, -10); this.radial = 0;
      } else if (t < 3.5) { // warp tunnel
        if (this.once('b', 1)) { Audio.riser(2.5); this.tunnel.visible = true; }
        const u = (t - 1) / 2.5, z = -ease.in(u) * 150;
        this.eqMat.uniforms.op.value = .9 * clamp((t - 1) / .35, 0, 1); // fade the tunnel in instead of popping
        cam.position.set(Math.sin(t * 3) * .15, 1.5 + Math.cos(t * 2.3) * .15, z); cam.rotation.set(0, 0, t * .4); cam.lookAt(0, 1.5, z - 10);
        this.radial = .4 + u * .9;
        this.setStretch(1 + u * 6);
      } else if (t < 5.5) { // lightning silhouettes
        if (this.once('c', 3.5)) { this.tunnel.visible = false; this.sil.visible = true; Audio.boom(1.4); game.flash(.9); }
        const u = (t - 3.5) / 2, s = u * u * (3 - 2 * u); // smoothstep dolly
        cam.position.set(Math.sin(s * 1.2) * 1.2, 1.3 + s * .3, -168 - s * 2); cam.lookAt(0, 1.2, -176);
        $ifade(t > 5.3); // dip to black before the cut to the black hole
        this.radial = lerp(this.radial, 0, .1);
        if (Math.random() < .07) this.strike();
        this.rimL.intensity *= .9; this.rimR.intensity *= .9;
        const glow = clamp((this.rimL.intensity + this.rimR.intensity) / 80, 0, 1);
        for (let i = 0; i < this.shafts.length; i++) this.shafts[i].material.opacity = .16 + glow * .5 + Math.sin(t * 3 + i) * .04;
      } else if (t < this.logoT) { // black hole erupts
        if (this.once('d', 5.5)) { this.sil.visible = false; Audio.rumble(1.6); }
        const u = (t - 5.5) / (this.logoT - 5.5), s = ease.out(u);
        $ifade(false);
        // ease into exactly the logo shot, so the slam has no camera jump
        cam.position.set(Math.sin(t) * .4 * (1 - s), 2.2, lerp(6, 4.5, s)); cam.lookAt(0, lerp(3.5, 2.3, s), lerp(-40, -12, s));
        this.bh.scale.setScalar(ease.out(u) * 5); this.bhGlow.scale.setScalar(ease.out(u) * 38);
        this.radial = u * .8;
        for (let i = 0; i < 6; i++) { const a = rand(6.28), r = rand(8, 20); fx.p.emit(Math.cos(a) * r, 4 + Math.sin(a) * r * .4, -40 + rand(-2, 2), -Math.cos(a) * r * 1.5, -Math.sin(a) * r * .6, 0, .5, .12, 0, 1, .6, .25); }
        if (this.once('e', this.logoT - .35)) { this.shock(); game.flash(1); }
      }
      if (this.once('f', this.logoT)) this.slam();
      if (t > this.logoT + .9 && !this.waiting) { this.waiting = true; $('pressKey').classList.add('on'); $('skipHint').style.display = 'none'; Audio.playSong(SONGS[4]); }
    }
    // ---- logo + title backdrop (after the slam) ----
    if (t >= this.logoT) {
      const u = clamp((t - this.logoT) / .35, 0, 1);
      this.logo.visible = true;
      this.logo.position.z = lerp(-70, -8, ease.back(u)); this.logo.rotation.y = Math.sin(t * .6) * .12 - (this.cinematic ? 0 : .18); this.logo.position.y = 2.9 + Math.sin(t * 1.3) * .08;
      // title mode: logo slides right to make room for the menu; the black hole drifts to the upper right
      const k = damp(2.5, dt);
      this.logo.position.x = lerp(this.logo.position.x, this.cinematic ? 0 : 2.7, k);
      this.bh.position.lerp(this.cinematic ? _v.set(0, 4, -40) : _v.set(9, 7.5, -46), k); this.bhGlow.position.copy(this.bh.position);
      const orbit = this.cinematic ? 0 : Math.sin((t - this.logoT) * .12) * .35;
      cam.position.set(Math.sin(orbit) * 2.5, 2.2 + Math.sin(t * .5) * .2, 4.5); cam.rotation.set(0, 0, 0); cam.lookAt(this.cinematic ? 0 : 1.1, 2.3, -12);
      this.radial = lerp(this.radial, 0, .08);
      this.logoLight.intensity = 6 + Math.sin(t * 4) * 2;
      if (Math.random() < .5) { const c = pick(_icolsF); fx.p.emit(rand(-6, 6), rand(-1, 6), rand(-14, -4), 0, rand(.2, .8), 0, rand(1.5, 3), rand(.04, .09), 0, c.r, c.g, c.b, -.05, .1); }
      if (Math.random() < .004) this.strike(true);
    }
    // animate shared bits
    if (this.bh.disk) this.bh.disk.rotation.z += dt * 1.5;
    for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.life -= dt; r.m.scale.setScalar(r.m.scale.x + dt * r.speed); r.m.material.opacity = Math.max(0, r.life); if (r.life <= 0) { r.m.material.opacity = 0; r.m.userData.busy = false; this.rings.splice(i, 1); } }
    for (let i = this.bolts.length - 1; i >= 0; i--) { const b = this.bolts[i]; b.life -= dt; if (b.life <= 0) { this.group.remove(b.m); b.m.geometry?.dispose(); this.bolts.splice(i, 1); } }
    if (this.flareT > 0) { this.flareT = Math.max(0, this.flareT - dt); const u = this.flareT / .9; this.flare.material.opacity = .85 * u * u; this.flare.scale.set(26 + (1 - u) * 16, .9 * u + .15, 1); }
    $brand(this.on && !this.cinematic || this.waiting);
    this.logoLight.intensity *= this.logo.visible ? 1 : .9;
  },
  strike(soft) {
    const x = rand(-5, 5), base = soft ? -14 : -178;
    const m = boltMesh(new THREE.Vector3(x, 14, base - 4), new THREE.Vector3(x + rand(-2, 2), soft ? -1 : 0, base), pick([0xf3efe8, 0xffc4cc]), .9);
    this.group.add(m); this.bolts.push({ m, life: .12 });
    if (!soft) { this.rimL.intensity = rand(30, 60); this.rimR.intensity = rand(30, 60); game.flash(.35); Audio.boom(.7); Audio.crackle(); }
    else { game.fx.light(new THREE.Vector3(x, 4, base), 0xf3efe8, 6); Audio.crackle(); }
  },
  setStretch(k) { // per-instance z scale of the warp streaks (skipped when it barely changed)
    if (Math.abs(k - this.stretch) < .02) return; this.stretch = k;
    const d = this.streakData, m = this.streakMesh;
    for (let i = 0; i < m.count; i++) { _ip.set(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); _is.set(1, 1, d[i * 4 + 3] * k); m.setMatrixAt(i, _im.compose(_ip, _iq0, _is)); }
    m.instanceMatrix.needsUpdate = true;
  },
  // pooled shock rings (built once; nothing is allocated at the climax of the cinematic)
  // the meshes stay "visible" at opacity 0 while idle, so the loader's warm-up compiles their shader
  makeRings() {
    if (this.ringPool) return; this.ringPool = []; const geo = new THREE.RingGeometry(.9, 1, 96);
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.position.set(0, -50, -30); m.userData.busy = false; this.group.add(m); this.ringPool.push(m); }
  },
  ring(color, x, y, z, s, life, speed) {
    this.makeRings();
    const m = this.ringPool.find(q => !q.userData.busy) || this.ringPool[0];
    m.material.color.set(color); m.position.set(x, y, z); m.scale.setScalar(s); m.userData.busy = true; this.rings.push({ m, life, speed });
  },
  shock() {
    for (let i = 0; i < 3; i++) this.ring([0xffffff, themeHex('energy'), themeHex('accent')][i], 0, 4, -38, 1 + i, 1.2, 40 + i * 15);
    Audio.boom(2.5);
  },
  slam() {
    this.logo.visible = true; this.flareT = .9; Audio.drop(); game.shake(.6); game.impact(); game.flash(.8); PostFX.kick(1.5);
    for (let i = 0; i < 4; i++) game.fx.sparks(_iv.set(rand(-3, 3), 2.9 + rand(-.6, .6), -8), pick([themeHex('accent'), themeHex('silver'), 0xffffff]), 50, 9, .08);
    this.ring(themeHex('accent'), 0, 2.9, -8.2, 1, .8, 18);
  },
};

// ---------- boot ----------
const game = new GameCore();
window.Game = game;
window.__dbg = { THREE, Models, makeHuman, JN, camera, scene, POSES, MOVES, Menu, loadStage, renderer, Pad, CPU, CHARS, ROSTER, GFX, applyGfx, Intro, STAGES, Replay, Arcade, makeBoss, Training, BINDS, REAL_CACHE, renderFrame, composer, bloom, makeProp, makeBlackHole, DRS, applyResolution, get stageGroup() { return stageGroup; }, PostFX, keyLight: key, ARENA, arenaHype, H, HP_SCALE,
  // test helper: grid of face portraits
  faces(keys, W = 300) {
    const C = 6, R = Math.ceil(keys.length / C), r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W * C, W * 1.2 * R, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.setScissorTest(true);
    const sc = new THREE.Scene(); sc.environment = scene.environment; sc.background = new THREE.Color(0x40444c);
    sc.add(new THREE.HemisphereLight(0xcfd8ff, 0x302820, .9)); const k1 = new THREE.DirectionalLight(0xfff0e0, 2.6); k1.position.set(1.5, 2.5, 3); sc.add(k1); const k2 = new THREE.DirectionalLight(0x6ab8ff, 1.4); k2.position.set(-3, 2, -2); sc.add(k2);
    const cam = new THREE.PerspectiveCamera(26, 1 / 1.2, .02, 20);
    keys.forEach((key, i) => { const c = ROSTER.find(q => q.key === key), h = makeHuman(c.spec, key); sc.add(h.root); h.root.rotation.y = .3; h.root.updateMatrixWorld(true); const hp = new THREE.Vector3(); h.j.head.getWorldPosition(hp);
      const x = (i % C) * W, y = (R - 1 - Math.floor(i / C)) * W * 1.2; r.setViewport(x, y, W, W * 1.2); r.setScissor(x, y, W, W * 1.2); cam.position.set(hp.x + .18, hp.y + .1, hp.z + .62); cam.lookAt(hp.x, hp.y + .1, hp.z); r.render(sc, cam); sc.remove(h.root); disposeTree(h.root); });
    const url = r.domElement.toDataURL('image/jpeg', .88); r.dispose(); r.forceContextLoss?.(); return url;
  },
  // test helper: 4-view contact image of one fighter (face front, face 3/4, body front, body 3/4)
  setGTAO: (on) => setGTAO(on), realgen: () => RealGen.stats, rgdebug: () => RealGen.debug(), RealGen, hairData, headData, headParams,
  closeup(key, pose = 'guard', W = 384) {
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W * 4, W * 1.25, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.setScissorTest(true);
    const sc = new THREE.Scene(); sc.environment = scene.environment; sc.background = new THREE.Color(0x40444c);
    sc.add(new THREE.HemisphereLight(0xcfd8ff, 0x302820, .9)); const k1 = new THREE.DirectionalLight(0xfff0e0, 2.6); k1.position.set(1.5, 2.5, 3); sc.add(k1); const k2 = new THREE.DirectionalLight(0x6ab8ff, 1.4); k2.position.set(-3, 2, -2); sc.add(k2);
    const c = ROSTER.find(q => q.key === key), h = makeHuman(c.spec, key); sc.add(h.root);
    const A = new Animator(h); A.target(pose); for (let i = 0; i < 60; i++) A.apply(1 / 30, 30); h.root.updateMatrixWorld(true);
    const hp = new THREE.Vector3(); h.j.head.getWorldPosition(hp); const cam = new THREE.PerspectiveCamera(24, 1, .02, 20);
    const views = [[0, .1, .62, 0, .09, 26], [.42, .1, .5, 0, .09, 26], [0, -.75, 4.4, 0, -.8, 30], [2.6, -.6, 3.4, 0, -.8, 30]];
    views.forEach((v, i) => { r.setViewport(i * W, 0, W, W * 1.25); r.setScissor(i * W, 0, W, W * 1.25); cam.aspect = .8; cam.fov = v[5]; cam.updateProjectionMatrix(); cam.position.set(hp.x + v[0], hp.y + v[1], hp.z + v[2]); cam.lookAt(hp.x + v[3], hp.y + v[4], hp.z); r.render(sc, cam); });
    const url = r.domElement.toDataURL('image/jpeg', .88); disposeTree(h.root); r.dispose(); r.forceContextLoss?.(); return url;
  },
  // full-body check sheet: front, 3/4, back, torso close-up. pose = a pose name, or [move, frame] to freeze mid-move
  bodyshot(key, pose = 'guard', W = 360) {
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W * 4, W * 1.5, false); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.setScissorTest(true);
    const sc = new THREE.Scene(); sc.environment = scene.environment; sc.background = new THREE.Color(0x40444c);
    sc.add(new THREE.HemisphereLight(0xcfd8ff, 0x302820, .9)); const k1 = new THREE.DirectionalLight(0xfff0e0, 2.6); k1.position.set(1.5, 2.5, 3); sc.add(k1); const k2 = new THREE.DirectionalLight(0x6ab8ff, 1.4); k2.position.set(-3, 2, -2); sc.add(k2);
    const c = ROSTER.find(q => q.key === key), h = makeHuman(c.spec, key); sc.add(h.root);
    const A = new Animator(h);
    if (Array.isArray(pose)) { const mv = MOVES[pose[0]], an = mv.anim; let p = an[0][1]; for (const e of an) if (e[0] <= pose[1]) p = e[1]; A.target('guard'); for (let i = 0; i < 30; i++) A.apply(1 / 30, 30); A.target(p); for (let i = 0; i < 4; i++) A.apply(1 / 60, 30); }
    else { A.target(pose); for (let i = 0; i < 60; i++) A.apply(1 / 30, 30); }
    h.root.updateMatrixWorld(true);
    const hp = new THREE.Vector3(); h.j.hips.getWorldPosition(hp); const cam = new THREE.PerspectiveCamera(30, 1, .02, 20);
    const views = [[0, .0, 3.4, 0, .0], [2.4, .1, 2.4, 0, 0], [0, 0, -3.4, 0, 0], [.35, .4, 1.25, 0, .38]];
    views.forEach((v, i) => { r.setViewport(i * W, 0, W, W * 1.5); r.setScissor(i * W, 0, W, W * 1.5); cam.aspect = 1 / 1.5; cam.updateProjectionMatrix(); cam.position.set(hp.x + v[0], hp.y + v[1], hp.z + v[2]); cam.lookAt(hp.x + v[3], hp.y + v[4], hp.z); r.render(sc, cam); });
    const url = r.domElement.toDataURL('image/jpeg', .88); disposeTree(h.root); r.dispose(); r.forceContextLoss?.(); return url;
  },
  soak(frames, level = 'HARD', stage = 0, k1 = 'jensen', k2 = 'elon') {
    const G = game, log = { hits: 0, blocks: 0, rounds: [], errors: [], ults: 0, specials: 0 };
    Intro.leave(); G.mode = 'cpu'; G.level = level; G.spawnFighters(k1, k2); loadStage(stage); Menu.hide(); Menu.cur = 'fight'; G.screen = 'fight';
    G.f[0].pad = new Pad(null); const c0 = new CPU(G.f[0], level);
    const oH = G.resolveHit.bind(G); G.resolveHit = (s, d, h, p) => { const r = oH(s, d, h, p); r ? log.hits++ : log.blocks++; return r; };
    const oU = G.startUlt.bind(G); G.startUlt = f => { log.ults++; oU(f); };
    const oS = G.spawnSpecial.bind(G); G.spawnSpecial = (f, sp) => { log.specials++; oS(f, sp); };
    const oE = G.endRound.bind(G); G.endRound = w => { log.rounds.push(w ? w.c.name : 'draw'); oE(w); };
    const oR = G.results.bind(G); G.results = ch => { log.champ = ch.c.name; };
    G.startMatch(); G.noRender = true;
    for (let i = 0; i < frames && !log.champ; i++) {
      try { c0.update(G.frameNo); G.frame(1 / 60); } catch (e) { log.errors.push(String(e.stack || e).slice(0, 400)); if (log.errors.length > 3) break; }
    }
    G.noRender = false; G.resolveHit = oH; G.startUlt = oU; G.spawnSpecial = oS; G.endRound = oE; G.results = oR;
    log.hp = G.f.map(f => Math.round(f.hp)); return log;
  },
  cam(px, py, pz, lx, ly, lz) { game.updateCamera = () => { camera.position.set(px, py, pz); camera.lookAt(lx, ly, lz); }; } };
renderer.debug.checkShaderErrors = false; // production: no per-program info-log round trips (sync GPU waits)
GFX.style = 'real'; // always the sculpted, figure-like fighters (no toy/classic placeholders)
applyGfx();
$('fps').style.display = GFX.fps ? 'block' : 'none';
window.__booted = true; // the engine is up: the loader below takes it from here (first launch sculpting can take a while)
loadStage(0);
RealGen.start();
function spawnTitleFighters() { game.spawnFighters('jensen', 'elon'); game.f[0].reset(-1.2, 1); game.f[1].reset(1.2, -1); for (const f of game.f) { f.setState('intro'); f.introPose = f.c.intro; } }
addEventListener('pointerdown', () => { if (Intro.on && (Intro.cinematic || Intro.waiting)) Intro.anyKey(); });
let last = performance.now(), capNext = 0, rafPrev = 0;
const PACE = { iv: 1000 / 60, draws: 0, skips: 0 }; // measured display refresh interval (median-ish running estimate)
window.__pace = PACE; // perf tests: drawn frames vs. frames held back by the FPS cap
function loop(now) {
  requestAnimationFrame(loop);
  { const d = now - rafPrev; rafPrev = now; if (d > 4 && d < 50) PACE.iv += clamp(d - PACE.iv, -.25, .25) * .05; } // slow, outlier-proof tracking of the vsync interval
  // FPS limit (game logic runs on a fixed 60 Hz step, so it plays the same at any frame rate). A cap at or above the screen's own
  // refresh rate is left to v-sync: the cap's exact 16.667 ms schedule drifts against a 60.0x Hz panel and used to skip a frame
  // every second or two (a visible micro-stutter).
  if (GFX.fpsCap && 1000 / GFX.fpsCap > PACE.iv * 1.04) { const iv = 1000 / GFX.fpsCap; if (now + 1.5 < capNext) { PACE.skips++; return; } capNext = now - capNext > iv ? now + iv : capNext + iv; }
  PACE.draws++;
  const ms = now - last; drsFrame(ms);
  const dt = clamp(ms / 1000, 0, .05); last = now;
  try { game.frame(dt); } catch (e) { console.error(e); }
}

// ---------- loader: everything the game needs is prepared behind the UARC loading screen ----------
// The screen itself animates with compositor-only CSS (transform/opacity), so it stays at full frame rate while
// this runs. Work is split into small steps that yield back to the browser in between.
const Loader = (() => {
  const el = $('loading'), fill = el.querySelector('.lfill'), pct = $('lpct'), stat = $('lstat'), det = $('ldet');
  let shown = 0; const t0 = performance.now(), log = [];
  const LABEL = { 'LOADING FONTS': 'Loading fonts', 'SCULPTING THE LEGENDS': 'Sculpting the fighters', 'LOADING PORTRAITS': 'Loading portraits', 'PAINTING PORTRAITS': 'Painting portraits',
    'BAKING ARENA TEXTURES': 'Baking arena textures', 'BUILDING THE ARENAS': 'Building the arenas', 'SUITING UP THE FIGHTERS': 'Getting everyone dressed', 'PREPARING THE OPENING': 'Setting up the intro', READY: 'Ready' };
  return {
    log,
    set(p, s, d) {
      p = clamp(p, 0, 1);
      if (p > shown + .002 || p === 1) { shown = p; fill.style.transform = 'scaleX(' + p.toFixed(4) + ')'; pct.textContent = Math.floor(p * 100) + '%'; }
      if (s != null && stat.textContent !== (LABEL[s] || s)) { stat.textContent = LABEL[s] || s; log.push(s + ' @' + Math.round(performance.now() - t0)); try { performance.mark('ss:' + s); } catch (e) { } }
      if (d != null && det.textContent !== d) det.textContent = d;
    },
    async close(minMs) {
      this.set(1, 'READY', 'here we go'); el.classList.add('done');
      const wait = Math.max(450, minMs - performance.now()); await new Promise(r => setTimeout(r, wait));
      el.classList.add('out'); el.style.pointerEvents = 'none'; setTimeout(() => { el.style.display = 'none'; }, 760);
    },
  };
})();
window.__loader = Loader;
// small IndexedDB store for painted portraits (data URLs); fails silently, the loader then just paints them
const PortraitCache = (() => {
  let dbP = null;
  const db = () => dbP || (dbP = new Promise(res => {
    setTimeout(() => res(null), 2000);
    try { const r = indexedDB.open('science-showdown-portraits', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); } catch (e) { res(null); }
  }));
  return {
    get: (k) => db().then(d => d && new Promise(res => { setTimeout(() => res(null), 1500); try { const q = d.transaction('p').objectStore('p').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } })),
    put: (k, v) => db().then(d => { try { if (d) d.transaction('p', 'readwrite').objectStore('p').put(v, k); } catch (e) { } }),
  };
})();
const yieldNow = () => new Promise(r => setTimeout(r, 0));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
// compile programs for the target the game really draws into: through the composer (high/ultra) that's a linear
// render target, so compiling against the canvas would build sRGB variants that are never used
// Compiles are throttled to a few at a time: a whole stage at once floods ANGLE's compile threads and the
// compositor (the loading screen's animation) misses frames.
async function warmCompile() {
  const viaComposer = GFX.level === 'high' || GFX.level === 'ultra', prev = renderer.getRenderTarget();
  const reps = new Map(); // one object per material + mesh kind is enough: the rest share its program
  scene.traverseVisible(o => { if (!o.material || Array.isArray(o.material)) { if (o.material) reps.set(o.uuid, o); return; } const k = o.material.uuid + (o.isSkinnedMesh ? 's' : '') + (o.isInstancedMesh ? 'i' : '') + (o.isPoints ? 'p' : '') + (o.isSprite ? 'S' : ''); if (!reps.has(k)) reps.set(k, o); });
  scene.traverse(o => { if (o.material && !o.visible && !Array.isArray(o.material) && !reps.has(o.material.uuid)) reps.set(o.material.uuid, o); });
  const list = [...reps.values()], K = 3;
  try {
    for (let i = 0; i < list.length; i += K) {
      const P0 = renderer.info.programs.length;
      if (viaComposer) renderer.setRenderTarget(composer.readBuffer);
      const batch = list.slice(i, i + K).map(o => renderer.compileAsync ? renderer.compileAsync(o, camera, scene) : (renderer.compile(o, camera, scene), null));
      renderer.setRenderTarget(prev);
      await Promise.all(batch);
      if (renderer.info.programs.length > P0) await sleep(16);
    }
  } finally { renderer.setRenderTarget(prev); }
}
// a warm-up frame into a tiny target: uploads textures, builds shadow / leftover programs, costs almost no GPU time
// (program keys don't depend on target size, only on canvas-vs-render-target, so this matches the real frame)
const _warmRT = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType });
function warmRender() {
  const viaComposer = GFX.level === 'high' || GFX.level === 'ultra', prev = renderer.getRenderTarget();
  if (viaComposer) { renderer.setRenderTarget(_warmRT); renderer.render(scene, camera); }
  else { const v = renderer.getViewport(new THREE.Vector4()); renderer.setRenderTarget(null); renderer.setViewport(0, 0, 16, 16); renderer.render(scene, camera); renderer.setViewport(v); }
  renderer.setRenderTarget(prev);
}
// upload this scene's textures under a per-frame pixel budget, giving the compositor frames in between
// (one upload per frame wasted ~1 s per arena on tiny 256 px maps; big ones still get a frame of their own)
async function warmTextures3D() {
  const list = []; scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k in m) { const v = m[k]; if (v && v.isTexture && !v.__warm) { v.__warm = 1; list.push(v); } } });
  const px = (t) => { const i = t.image; const w = i && (i.width || i.videoWidth) || 256, h = i && (i.height || i.videoHeight) || 256; return w * h * (t.isCubeTexture ? 6 : 1) * (t.generateMipmaps === false ? 1 : 1.33); };
  let budget = 0;
  for (let i = 0; i < list.length; i++) {
    const p = px(list[i]); if (budget > 0 && budget + p > 1.1e6) { await sleep(16); budget = 0; }
    renderer.initTexture(list[i]); budget += p;
  }
  if (budget) await sleep(16);
  return list.length;
}
async function preloadAll() {
  const L = Loader, keys = ROSTER.map(r => r.key), name = (k) => CHARS[k]?.full || k;
  let base = 0; const step = (w, frac, s, d) => L.set(base + w * frac, s, d);
  // 1. fonts (3%)
  L.set(0, 'LOADING FONTS', 'Bangers and Rajdhani');
  if (document.fonts && document.fonts.load) await Promise.race([Promise.all([document.fonts.load('40px Bangers'), document.fonts.load('20px Rajdhani')]).catch(() => { }), sleep(2500)]);
  base = .03;
  try { const got = await Models.init(); if (got.length) console.info('character models: ' + got.join(', ')); } catch (e) { console.warn('character models', e); } // game/models/<key>.glb
  // 2. sculpt all 22 fighters (worker threads, cached in IndexedDB after the first launch) (40%)
  { let done = false; RealGen.whenAll().then(() => { done = true; });
    const ready = [], left = keys.slice();
    while (!done) {
      for (let i = left.length - 1; i >= 0; i--) if (RealGen.ready([left[i]])) ready.push(left.splice(i, 1)[0]); // ready() builds a skeleton: only re-check the ones still missing
      step(.40, ready.length / keys.length, 'SCULPTING THE LEGENDS', ready.length + ' of ' + keys.length + (ready.length ? ': ' + name(ready[ready.length - 1]) : '')); await sleep(250);
    }
    step(.40, 1, 'SCULPTING THE LEGENDS', keys.length + ' of ' + keys.length); }
  base = .43; spawnTitleFighters(); await yieldNow();
  // 3. portraits: select / HUD size and the 512 px VS / results size (16%)
  // Painting needs a GPU read-back per image (stalls the GPU process, so the loader would drop frames): after the first
  // launch they come from an IndexedDB cache, keyed by the sculpt version, so they are only painted once.
  { const out = {}, ver = 'p1|' + (RealGen.ver || '') + realRes() + '|';
    for (let i = 0; i < ROSTER.length; i++) {
      const c = ROSTER[i], hiKey = c.key + '|' + GFX.style + '|512', spec = JSON.stringify(c.spec);
      let h = 5381; for (let j = 0; j < spec.length; j++) h = (h * 33 + spec.charCodeAt(j)) | 0; // a changed look re-paints
      const ck = ver + c.key + '|' + (h >>> 0).toString(36);
      const hit = await PortraitCache.get(ck);
      if (hit && hit.small && hit.big) { out[c.key] = hit.small; HIRES[hiKey] = hit.big; step(.16, (i + 1) / ROSTER.length, 'LOADING PORTRAITS', name(c.key)); continue; }
      step(.16, i / ROSTER.length, 'PAINTING PORTRAITS', name(c.key));
      await new Promise(res => makePortraits(p => { Object.assign(out, p); res(); }, 160, [c], true));
      await sleep(34); let big = null; try { big = renderPortrait(c.key, 512); } catch (e) { } // VS / results screen size: no render at match start
      if (out[c.key] && big && big !== out[c.key]) PortraitCache.put(ck, { small: out[c.key], big });
      await sleep(34);
    }
    game.portraits = out; }
  base = .59;
  // 4. arena textures (12%)
  if (typeof warmTexturesNow === 'function') { step(.12, 0, 'BAKING ARENA TEXTURES', ''); try { await warmTexturesNow((i, n) => step(.12, (i + 1) / n, 'BAKING ARENA TEXTURES', (i + 1) + ' of ' + n)); } catch (e) { console.warn(e); } }
  base = .71;
  // 5. build every arena once and pre-compile every shader / upload every texture, fighters included (22%)
  { const f = game.f, n = STAGES.length;
    for (let i = 0; i < n; i++) {
      step(.22, i / n, 'BUILDING THE ARENAS', STAGES[i].name || 'ARENA ' + (i + 1)); await yieldNow();
      try {
        const T0 = performance.now(), P0 = renderer.info.programs.length;
        loadStage(i); f[0].reset(-1.2, 1); f[1].reset(1.2, -1); for (const q of f) q.h.root.visible = true;
        camera.position.set(0, 1.7, 7); camera.lookAt(0, 1.15, 0); camera.updateMatrixWorld();
        const T1 = performance.now();
        await warmCompile();
        const T2 = performance.now(), P1 = renderer.info.programs.length; await sleep(18);
        const nt = await warmTextures3D();
        await sleep(18); const T26 = performance.now(); warmRender(); const T3 = performance.now(); // first frame: shadow programs + anything left
        L.log.push('stage' + i + ' build ' + Math.round(T1 - T0) + ' compile ' + Math.round(T2 - T1) + '(+' + (P1 - P0) + ') tex' + nt + ' render ' + Math.round(T3 - T26) + '(+' + (renderer.info.programs.length - P1) + ')');
      } catch (e) { console.warn('arena warm-up', i, e); }
      await yieldNow();
    }
    // every fighter's own materials (outfits, props, skins) on the shared light rig
    loadStage(0);
    for (let i = 0; i < keys.length; i += 2) {
      step(.22, .9 + .1 * i / keys.length, 'SUITING UP THE FIGHTERS', name(keys[i]) + (keys[i + 1] ? ' and ' + name(keys[i + 1]) : ''));
      try { game.spawnFighters(keys[i], keys[i + 1] || keys[0]); game.f[0].reset(-1.2, 1); game.f[1].reset(1.2, -1); camera.position.set(0, 1.7, 7); camera.lookAt(0, 1.15, 0); camera.updateMatrixWorld(); await warmCompile(); await warmTextures3D(); warmRender(); } catch (e) { console.warn('fighter warm-up', e); }
      await yieldNow();
    }
    spawnTitleFighters(); }
  base = .93;
  // 6. the opening cinematic (7%)
  step(.07, 0, 'PREPARING THE OPENING', '');
  Intro.build(); Intro.show(true); for (const q of game.f) q.h.root.visible = false;
  try { camera.position.set(0, 1.5, 0); camera.lookAt(0, 1.5, -10); await warmCompile(); await warmTextures3D(); await sleep(18); renderFrame(); } catch (e) { } // one full frame: composer / post passes
  Intro.show(false); await yieldNow();
  step(.07, 1, 'PREPARING THE OPENING', '');
}
preloadAll().catch(e => console.error('preload', e)).then(async () => {
  window.__startPortraits = () => { }; // portraits are already painted
  if (typeof warmTexturesNow !== 'function') setTimeout(warmTextures, 4000); // older texture path: idle-time warm-up after the intro
  window.__loaded = true;
  await Loader.close(4600); // the UARC ident + title always get their full moment
  try { performance.mark('ss:INTRO'); } catch (e) { }
  Intro.start(); game.screen = 'menu'; Menu.cur = 'intro';
  last = performance.now(); // no giant first frame (keeps dynamic resolution from dropping)
  requestAnimationFrame(loop);
});

