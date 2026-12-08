// ===== 05c_stages.js =====
// ---------- four more arenas: Robotics Lab, Space Station, Silicon Valley, Ancient Library ----------
const stGlow = (color, op = 1) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: op < 1, opacity: op, fog: false });
const stBeam = (color, op = .12) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
function stFloor(g, tex, o = {}) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), std(Object.assign({ map: tex, roughness: .5, metalness: .1 }, o)));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor); return floor;
}

// ---------- arena life: crowds, sweeping lights and parallax layers that react to the fight ----------
const ARENA = { fx: [], hype: 0 };
function arenaHype(v) { ARENA.hype = Math.min(1.3, Math.max(ARENA.hype, v)); }
function arenaUpdate(dt, t) { ARENA.hype = Math.max(0, ARENA.hype - dt * .3); for (const f of ARENA.fx) f(dt, t, ARENA.hype); }
// instanced crowd: body, head and two arms per person. Idle = breathing and swaying; hype = jumping, arms up, fist pumps
const _cm = new THREE.Matrix4(), _cm2 = new THREE.Matrix4(), _cm3 = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _ce = new THREE.Euler(), _cp = new THREE.Vector3(), _cs = new THREE.Vector3();
function makeCrowd(g, o) {
  const P = [], low = GFX.level === 'low';
  for (const r of o.rows) {
    const n = Math.round(r.n * (low ? .5 : 1));
    for (let i = 0; i < n; i++) {
      const x = r.x0 + (r.x1 - r.x0) * (i + .5) / n + rand(-.18, .18), z = r.z + rand(-.15, .15);
      if (o.skip && o.skip(x, z)) continue;
      P.push({ x, z, y: r.y || 0, s: rand(.88, 1.08) * (o.scale || 1), ry: Math.atan2(-x * .4, 8) + rand(-.3, .3), ph: rand(6.28), sp: rand(.85, 1.2), ex: rand(.55, 1.15), shy: rand(0, .5) });
    }
  }
  const N = P.length, mat = new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, vertexColors: true });
  const part = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => { geo.scale(sx, sy, sz); geo.translate(x, y, z); return geo; };
  // rounded, human-proportioned spectators (LOW keeps the cheap blocky version); soft baked shading darkens toward the feet
  const R = low ? { c: 2, r: 8, s: 12, h: 8 } : { c: 3, r: 12, s: 16, h: 10 }, ao = low ? null : y => .62 + .38 * clamp(y / 1.2, 0, 1);
  const shoe = x => low ? part(new THREE.BoxGeometry(.12, .07, .22), x, .035, .04) : part(new THREE.SphereGeometry(.07, 10, 6, 0, Math.PI * 2, 0, Math.PI * .5), x, .0, .045, .85, .75, 1.6);
  const legs = o.robes ? [[part(new THREE.CylinderGeometry(.17, .27, .95, R.r + 4), 0, .475, 0, 1, 1, .75), 0xd8d8d8]] :
    [[part(new THREE.CapsuleGeometry(.068, .7, R.c, R.r), .095, .43, 0, 1, 1, 1.08), o.pants ?? 0x343a48], [part(new THREE.CapsuleGeometry(.068, .7, R.c, R.r), -.095, .43, 0, 1, 1, 1.08), o.pants ?? 0x343a48],
     [shoe(.095), 0x1a1a1a], [shoe(-.095), 0x1a1a1a]];
  const body = mergeColored([...legs,
    [part(new THREE.CapsuleGeometry(.155, .38, R.c + 1, R.r + 2), 0, 1.13, 0, 1.22, 1, .72), 0xffffff], // torso (shirt colour per person)
    ...(low ? [] : [[part(new THREE.SphereGeometry(.16, R.r, 6, 0, Math.PI * 2, 0, Math.PI * .5), 0, 1.27, 0, 1.18, .55, .7), 0xffffff]]), // rounded shoulders
    [part(new THREE.CylinderGeometry(.045, .05, .12, R.r), 0, 1.47, 0), 0xe0b090]], ao);
  const head = mergeColored([[part(new THREE.SphereGeometry(.105, R.s, R.h), 0, 0, 0, .92, 1.12, 1), 0xffffff],
    [part(new THREE.SphereGeometry(.112, R.s, R.h - 2, 0, Math.PI * 2, 0, Math.PI * .55), 0, .02, -.012, .95, 1.1, 1.02), 0x3a2a20], // hair cap
    ...(low ? [] : [[part(new THREE.SphereGeometry(.02, 6, 4), .098, -.005, 0, .5, 1, .8), 0xffffff], [part(new THREE.SphereGeometry(.02, 6, 4), -.098, -.005, 0, .5, 1, .8), 0xffffff]])]); // ears
  const arm = mergeColored([[new THREE.CapsuleGeometry(.048, .5, R.c, low ? 6 : 10).translate(0, -.29, 0), 0xffffff]], low ? null : y => .8 + .2 * clamp(1 + y / .6, 0, 1));
  const mk = (geo) => { const m = new THREE.InstancedMesh(geo, mat, N); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(m); return m; };
  const B = mk(body), Hd = mk(head), AL = mk(arm), AR = mk(arm), c = new THREE.Color();
  P.forEach((p, i) => { c.set(pick(o.colors)); c.offsetHSL(0, 0, rand(-.06, .06)); B.setColorAt(i, c); AL.setColorAt(i, c); AR.setColorAt(i, c); c.set(pick(o.skin || [0xe0b090, 0xc89070, 0x8a5a3a, 0xf0c8a8, 0x6a4028])); Hd.setColorAt(i, c); });
  for (const m of [B, Hd, AL, AR]) m.instanceColor.needsUpdate = true;
  const place = (m, i, x, y, z, rx, ry, rz) => { _cp.set(x, y, z); _cq.setFromEuler(_ce.set(rx, ry, rz)); _cm2.compose(_cp, _cq, _cs.set(1, 1, 1)); m.setMatrixAt(i, _cm3.multiplyMatrices(_cm, _cm2)); };
  let odd = 0;
  ARENA.fx.push((dt, t, hype) => {
    if ((odd ^= 1) && (GFX.level === 'low' || GFX.level === 'medium')) return; // background crowd animates at 30 Hz on the lighter presets
    for (let i = 0; i < N; i++) {
      const p = P[i], hy = clamp(hype * p.ex, 0, 1.2), up = clamp(hy * 1.5 - p.shy, 0, 1);
      const jump = Math.max(0, Math.sin(t * 7.5 * p.sp + p.ph)) * .2 * clamp(hy - .35, 0, 1), sway = Math.sin(t * .9 * p.sp + p.ph) * .045 * (1 - up * .6);
      _cp.set(p.x, p.y + jump + Math.sin(t * 1.4 + p.ph) * .008, p.z); _cq.setFromEuler(_ce.set(0, p.ry, sway)); _cm.compose(_cp, _cq, _cs.setScalar(p.s));
      B.setMatrixAt(i, _cm);
      place(Hd, i, 0, 1.64, 0, Math.sin(t * 2 + p.ph) * .06 * (1 + up), 0, 0);
      const pump = Math.sin(t * 9 * p.sp + p.ph) * .3 * up, a = .12 + up * 2.75;
      place(AL, i, .215, 1.39, 0, -.15 * up, 0, a + pump); place(AR, i, -.215, 1.39, 0, -.15 * up, 0, -a - (p.ex > .9 ? pump : -pump));
    }
    for (const m of [B, Hd, AL, AR]) m.instanceMatrix.needsUpdate = true;
  });
  return { B, Hd, AL, AR, n: N };
}
// ---------- shared arena dressing for every stage: a light pool under the fight, drifting dust motes, soft light shafts ----------
// 3 draw calls in total; all motion runs in the vertex shaders off one time uniform; nothing casts shadows or allocates per frame
const DRESS_T = { value: 0 };
function dressStage(s) {
  const g = s.group, L = GFX.level, rim = s.rim || [0x38e1ff, 0xff6a3a];
  const cKey = new THREE.Color(s.key ?? 0xfff1e0), cA = new THREE.Color(rim[0]), cB = new THREE.Color(rim[1]), cAmb = new THREE.Color(s.ambient?.color ?? rim[0]);
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
  // 1) soft pool of light on the floor where the fight happens: grounds the fighters and pulls the eye to the centre
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(24, 10), new THREE.ShaderMaterial(Object.assign({
    uniforms: { cK: { value: cKey }, cA: { value: cA }, cB: { value: cB }, op: { value: s.poolOp ?? .2 }, t: DRESS_T },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 cK, cA, cB; uniform float op, t; varying vec2 vU; void main(){ float r = length(vU); float a = smoothstep(1.0, 0.0, r); a *= a; vec3 c = mix(cK, mix(cA, cB, smoothstep(-.8, .8, vU.x)), .45); gl_FragColor = vec4(c * a * op * (0.94 + 0.06 * sin(t * 1.7)), 1.0); }',
  }, add)));
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, .016, -.4); pool.renderOrder = 2; g.add(pool);
  // 2) dust motes / sparks hanging in the air, rising and swaying slowly (stage-tinted)
  const N = L === 'low' ? 120 : L === 'medium' ? 260 : 420, pos = new Float32Array(N * 3), sd = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos.set([rand(-17, 17), rand(0, 7), rand(-7, 3)], i * 3); sd.set([rand(.08, .35), rand(.3, 1.1), rand(0, 6.28)], i * 3); }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); mg.setAttribute('sd', new THREE.BufferAttribute(sd, 3));
  const motes = new THREE.Points(mg, new THREE.ShaderMaterial(Object.assign({
    uniforms: { c: { value: cAmb.clone().lerp(cKey, .35) }, t: DRESS_T, op: { value: s.moteOp ?? .85 } },
    vertexShader: 'uniform float t; attribute vec3 sd; varying float vA; void main(){ vec3 p = position; p.y = mod(p.y + t * sd.x, 7.0); p.x += sin(t * sd.y + sd.z) * .5; p.z += cos(t * sd.y * .8 + sd.z) * .35; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (0.05 + 0.07 * fract(sd.z * 3.7)) * 340.0 / -mv.z; vA = smoothstep(0.0, .8, p.y) * smoothstep(7.0, 5.5, p.y) * (0.45 + 0.55 * sin(t * 1.9 * sd.y + sd.z * 3.0) * sin(t * 1.9 * sd.y + sd.z * 3.0)); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 c; uniform float op; varying float vA; void main(){ float r = length(gl_PointCoord - .5); if (r > .5) discard; float a = smoothstep(.5, .0, r); gl_FragColor = vec4(c * 1.6, a * a * vA * op); }',
  }, add)));
  motes.frustumCulled = false; motes.renderOrder = 4; g.add(motes);
  // 3) soft light shafts falling behind the fighters in the stage's rim colours (skipped on LOW)
  if (L !== 'low') {
    const X = [-8.5, -3.2, 3.2, 8.5], V = [], U = [], C = [], S = [], I = [];
    X.forEach((x, k) => {
      const w = rand(1.8, 2.8), z = -2.3 - (k % 2) * .8, tilt = (x < 0 ? .22 : -.22) + rand(-.06, .06), top = 10, bot = -.2, col = k % 2 ? cB : cA, b = V.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const y = bot + (top - bot) * v, ww = w * (.55 + v * .7); V.push(x + (u - .5) * ww + Math.tan(tilt) * (y - top), y, z); U.push(u, v); C.push(col.r, col.g, col.b); S.push(k * 1.9 + rand(1)); }
      I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    });
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); sg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); sg.setAttribute('sd', new THREE.Float32BufferAttribute(S, 1)); sg.setIndex(I);
    const shafts = new THREE.Mesh(sg, new THREE.ShaderMaterial(Object.assign({
      uniforms: { t: DRESS_T, op: { value: s.shaftOp ?? .09 } }, side: THREE.DoubleSide,
      vertexShader: 'uniform float t; attribute float sd; attribute vec3 color; varying vec2 vU; varying vec3 vC; varying float vF; void main(){ vU = uv; vC = color; vF = 0.75 + 0.25 * sin(t * .7 + sd); vec3 p = position; p.x += sin(t * .23 + sd) * .45 * uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
      fragmentShader: 'uniform float op; varying vec2 vU; varying vec3 vC; varying float vF; void main(){ float e = 1.0 - abs(vU.x * 2.0 - 1.0); float a = e * e * e * pow(vU.y, 1.5) * smoothstep(0.0, .35, vU.y); gl_FragColor = vec4(vC * a * op * vF, 1.0); }',
    }, add)));
    shafts.frustumCulled = false; shafts.renderOrder = 3; g.add(shafts);
  }
  ARENA.fx.push((dt, t) => { DRESS_T.value = t; });
}
// moving spotlight beams with a light pool where they meet the floor; they speed up and flare with the crowd's hype
function mergeColored(parts, ao) { // [geometry, colour] list → one geometry with vertex colours (ao(y): optional baked shading by height)
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [geo, hex] of parts) { const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array, n = g.attributes.normal.array; c.set(hex);
    for (let i = 0; i < p.length; i += 3) { const k = ao ? ao(p[i + 1]) : 1; pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(c.r * k, c.g * k, c.b * k); } }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return out;
}
function beamMat(color, op) {
  return new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(color) }, op: { value: op } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = uv.y; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 c; uniform float op; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.5); float f = pow(vY, 1.6) * 0.85 + 0.15 * vY; gl_FragColor = vec4(c * e * f * op, 1.0); }' });
}
function sweepLights(g, o) {
  const pool = radialTex([[0, 'rgba(255,255,255,1)'], [.5, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]), L = [];
  o.pos.forEach(([x, y, z], i) => {
    const col = Array.isArray(o.color) ? o.color[i % o.color.length] : o.color, len = o.len || y * 1.25;
    const piv = new THREE.Group(); piv.position.set(x, y, z); g.add(piv);
    const geo = new THREE.CylinderGeometry(o.r0 ?? .12, o.r1 ?? 1.5, len, 28, 1, true); geo.translate(0, -len / 2, 0);
    const beam = new THREE.Mesh(geo, beamMat(col, (o.op ?? .07) * 9)); beam.renderOrder = 3; piv.add(beam);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 8), stGlow(col)); piv.add(lamp);
    const spot = new THREE.Mesh(new THREE.CircleGeometry(o.pool ?? 1.6, 32), new THREE.MeshBasicMaterial({ map: pool, color: col, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    spot.rotation.x = -Math.PI / 2; spot.renderOrder = 3; g.add(spot);
    L.push({ piv, beam, spot, ph: i * 1.7 + rand(1), base: o.op ?? .07, tilt: o.tilt ?? 0 });
  });
  const dir = new THREE.Vector3(); let acc = 0;
  ARENA.fx.push((dt, t, hype) => {
    acc += dt * (1 + hype * 2.2) * (o.speed || .6);
    for (const l of L) {
      l.piv.rotation.set(l.tilt + Math.cos(acc * .7 + l.ph) * (o.swayX ?? .25), 0, Math.sin(acc + l.ph) * (o.spread ?? .5));
      l.beam.material.uniforms.op.value = l.base * 9 * (1 + hype * .9); l.piv.updateMatrixWorld();
      dir.set(0, -1, 0).applyQuaternion(l.piv.quaternion); const k = -l.piv.position.y / Math.min(-.2, dir.y);
      l.spot.position.set(l.piv.position.x + dir.x * k, .02, l.piv.position.z + dir.z * k); l.spot.material.opacity = (o.poolOp ?? .22) * (1 + hype * .6);
    }
  });
}
// far scenery cards that slide with the camera (parallax: the further the layer, the more it follows the camera)
function parallaxCard(g, o) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), new THREE.MeshBasicMaterial({ map: o.tex, transparent: true, depthWrite: false, fog: false, color: o.color ?? 0xffffff, opacity: o.opacity ?? 1, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  m.position.set(o.x || 0, o.y, o.z); m.renderOrder = -1; g.add(m);
  ARENA.fx.push((dt, t) => { m.position.x = (o.x || 0) + camera.position.x * o.k + (o.drift ? t * o.drift : 0) % (o.w * .5); });
  return m;
}
function ridgeTex(cols, seed, opts = {}) { // layered mountain / treeline silhouettes with haze
  return canvasTex(2048, 512, (x, w, h) => {
    const n = makeNoise(seed, 32);
    cols.forEach((col, li) => {
      x.fillStyle = col; x.beginPath(); x.moveTo(0, h);
      for (let px = 0; px <= w; px += 4) { const u = px / w * 32; const yy = h * (opts.base ?? .55) + li * h * .12 - (n(u * (1 + li * .7), li * 7) - .3) * h * (opts.amp ?? .55) - (opts.trees && li === cols.length - 1 ? Math.abs(Math.sin(px * .9)) * 10 * n(u * 8, 3) : 0); x.lineTo(px, yy); }
      x.lineTo(w, h); x.closePath(); x.fill();
    });
  });
}
function rail(g, x0, x1, y, z, mat) { // safety railing with posts
  for (const yy of [y + .55, y + 1.05]) { const r = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, .05, .05), mat); r.position.set((x0 + x1) / 2, yy, z); g.add(r); }
  for (let x = x0; x <= x1 + .01; x += 2) { const p = new THREE.Mesh(new THREE.BoxGeometry(.05, 1.05, .05), mat); p.position.set(x, y + .52, z); g.add(p); }
}

function buildRoboticsLab() {
  const g = new THREE.Group();
  g.add(gradientSky([[0, '#0a1220'], [.5, '#1a2a3a'], [1, '#0a0e14']]));
  const tile = canvasTex(512, 512, (x, w, h) => { noiseFill(x, w, h, '#9aa2ab', .06, 3000); x.strokeStyle = '#9aa3ad'; x.lineWidth = 3; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 256, 0); x.lineTo(i * 256, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 256); x.lineTo(w, i * 256); x.stroke(); } x.fillStyle = 'rgba(40,140,255,.25)'; x.fillRect(250, 0, 12, h); }, [40, 40]);
  const floor = stFloor(g, null, { metalness: .15 }); withSurface(floor.material, texEpoxy([28, 28], 0x5e666e), .6);
  // seams painted on the epoxy (test-zone grid)
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(36, 12), new THREE.MeshStandardMaterial({ map: tile, transparent: true, opacity: .35, roughness: .4, depthWrite: false })); grid.rotation.x = -Math.PI / 2; grid.position.y = .004; g.add(grid);
  // safety stripes around the test zone
  const stripe = canvasTex(256, 32, (x, w, h) => { for (let i = -2; i < 18; i++) { x.fillStyle = i % 2 ? '#111' : '#ffb000'; x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16 + 16, 0); x.lineTo(i * 16, h); x.lineTo(i * 16 - 16, h); x.fill(); } }, [12, 1]);
  for (const z of [-3.2, 3.2]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(36, .35), std({ map: stripe, roughness: .6 })); s.rotation.x = -Math.PI / 2; s.position.set(0, .012, z); g.add(s); }
  // back wall with live monitors
  const wall = new THREE.Mesh(new THREE.BoxGeometry(70, 14, .5), withSurface(std({ color: 0xffffff, metalness: .5 }), texMetalPlate([16, 3], 0x5e6670, 23), 1)); wall.position.set(0, 7, -12); wall.receiveShadow = true; g.add(wall);
  // cable trays, pipes, workbenches and crates give the room scale
  const steelM = std({ color: 0x8a929c, roughness: .35, metalness: .9 }), crateM = withSurface(std({ color: 0xffffff }), texPlanks([1, 1], 0x8a6a40, 15), 1);
  for (const y of [9.5, 10.4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, 70, 12), steelM); p.rotation.z = Math.PI / 2; p.position.set(0, y, -11.5); g.add(p); }
  const tray = new THREE.Mesh(new THREE.BoxGeometry(70, .12, .9), steelM); tray.position.set(0, 11.2, -11.2); g.add(tray);
  for (const [x, z] of [[-18, -9], [17, -9.5]]) { const bench = new THREE.Group(); bench.position.set(x, 0, z); g.add(bench);
    const top = new THREE.Mesh(new THREE.BoxGeometry(4, .1, 1.4), std({ color: 0x3a3f46, roughness: .5, metalness: .4 })); top.position.y = .95; top.castShadow = top.receiveShadow = true; bench.add(top);
    for (const [lx, lz] of [[-1.9, -.6], [1.9, -.6], [-1.9, .6], [1.9, .6]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.08, .95, .08), steelM); l.position.set(lx, .47, lz); bench.add(l); }
    for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.5, .3 + k * .1, .4), std({ color: [0x2a2e34, 0xc0c4c8, 0xff7a1a][k], roughness: .4, metalness: .5 })); b.position.set(-1.2 + k * 1.1, 1.15 + k * .05, 0); b.castShadow = true; bench.add(b); } }
  for (const [x, z, s] of [[-24, -7, 1.2], [-22.6, -7.4, .9], [24, -7, 1.1], [22.7, -6.6, .8]]) { const c = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateM); c.position.set(x, s / 2, z); c.rotation.y = rand(.4); c.castShadow = c.receiveShadow = true; g.add(c); }
  const code = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#021018'; x.fillRect(0, 0, w, h); x.font = '18px monospace'; for (let y = 0; y < 30; y++) { x.fillStyle = ['#38e1ff', '#7dff7a', '#ffd23f', '#9fb0ff'][y % 4]; x.fillText(Array.from({ length: 24 }, () => '01{}[]<>=+;ABCDEF'[(Math.random() * 17) | 0]).join(''), 10, 20 + y * 17); } });
  code.wrapT = THREE.RepeatWrapping;
  const screens = [];
  for (let i = -3; i <= 3; i++) { const sc = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.6), new THREE.MeshBasicMaterial({ map: code.clone(), toneMapped: false })); sc.material.map.needsUpdate = true; sc.material.map.offset.y = Math.random(); sc.position.set(i * 6, 6.5, -11.7); g.add(sc); screens.push(sc);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(4.5, 2.9, .15), std({ color: 0x20262e, roughness: .4, metalness: .6 })); fr.position.set(i * 6, 6.5, -11.8); g.add(fr); }
  // ceiling light strips
  for (let i = -4; i <= 4; i++) { const l = new THREE.Mesh(new THREE.BoxGeometry(.3, .08, 18), stGlow(0xdff4ff)); l.position.set(i * 4, 12, -3); g.add(l); }
  // industrial robot arms (animated)
  const orange = std({ color: 0xff7a1a, roughness: .35, metalness: .4 }), dark = std({ color: 0x2a2e34, roughness: .4, metalness: .7 });
  const arms = [];
  for (const [x, z, ph] of [[-8, -9, 0], [8, -9, 2], [-14, -8, 4], [14, -8, 1]]) {
    const base = new THREE.Group(); base.position.set(x, 0, z); g.add(base);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.9, 1.1, .8, 24), dark); b.position.y = .4; b.castShadow = true; base.add(b);
    const turn = new THREE.Group(); turn.position.y = .8; base.add(turn);
    const shoulder = new THREE.Group(); shoulder.position.y = .5; turn.add(shoulder);
    const up = new THREE.Mesh(new THREE.BoxGeometry(.5, 3, .5), orange); up.position.y = 1.5; up.castShadow = true; shoulder.add(up);
    const elbow = new THREE.Group(); elbow.position.y = 3; shoulder.add(elbow);
    const fore = new THREE.Mesh(new THREE.BoxGeometry(.4, 2.4, .4), orange); fore.position.y = 1.2; fore.castShadow = true; elbow.add(fore);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 10), stGlow(0x38e1ff)); tip.position.y = 2.5; elbow.add(tip);
    for (const j of [shoulder, elbow]) { const k = new THREE.Mesh(new THREE.SphereGeometry(.36, 16, 12), dark); j.add(k); }
    arms.push({ turn, shoulder, elbow, ph, tip });
  }
  // charging pods with idle robots
  for (const x of [-22, 22]) { const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 4, 24, 1, true), stBeam(0x38e1ff, .18)); pod.position.set(x, 2, -6); g.add(pod); const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, .06, 8, 32), stGlow(0x38e1ff)); ring.rotation.x = Math.PI / 2; ring.position.set(x, .05, -6); g.add(ring); }
  // observation gantry with engineers watching the test (they cheer big hits)
  { const steel = std({ color: 0x5a626c, roughness: .4, metalness: .85 }), y = 2.9;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(42, .16, 1.9), withSurface(std({ color: 0xffffff, metalness: .6 }), texMetalPlate([10, 1], 0x4a525c, 25), 1)); deck.position.set(0, y, -10.7); deck.receiveShadow = true; g.add(deck);
    for (let x = -20; x <= 20; x += 8) { const p = new THREE.Mesh(new THREE.BoxGeometry(.28, y, .28), steel); p.position.set(x, y / 2, -9.9); p.castShadow = true; g.add(p); }
    rail(g, -21, 21, y + .08, -9.82, std({ color: 0xffb000, roughness: .5, metalness: .3 }));
    makeCrowd(g, { rows: [{ x0: -20, x1: 20, z: -10.35, y: y + .08, n: 28 }, { x0: -19, x1: 19, z: -11.1, y: y + .08, n: 22 }], colors: [0xd8dce2, 0xd8dce2, 0xcfd6de, 0xb8d040, 0xe0802a, 0x2a3850, 0x5a6470, 0x34588a] });
    const beacons = [];
    for (const x of [-20, 20]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, .3, 16), stGlow(0xffa020)); b.position.set(x, y + 1.35, -9.82); g.add(b); beacons.push(b); }
    sweepLights(g, { pos: [[-19.8, y + 1.35, -9.6], [19.8, y + 1.35, -9.6]], color: 0xffa020, len: 7, r1: 1.6, op: .035, spread: 1.1, swayX: .1, tilt: -.6, speed: 2.4, pool: 1.6, poolOp: .14 });
    sweepLights(g, { pos: [[-12, 11.8, -6], [-4, 11.8, -6.5], [4, 11.8, -6.5], [12, 11.8, -6]], color: [0x6ae8ff, 0xffffff], len: 14, r1: 1.5, op: .03, spread: .3, swayX: .1, tilt: -.2, speed: .5, pool: 1.7, poolOp: .16 });
    ARENA.fx.push((dt, t, hy) => beacons.forEach((b, i) => { b.material.color.setHSL(.09, 1, .35 + .25 * Math.max(0, Math.sin(t * (6 + hy * 8) + i * 3))); }));
  }
  floorRing(g, 0x38e1ff);
  return { group: g, fog: new THREE.Fog(0x1a2632, 30, 140), hemi: [0xbfd8ff, 0x303840, .3], key: 0xf2f6ff, keyI: 2.2, rim: [0x38e1ff, 0xff8a3a], rimI: 1.4, bloom: .45, exposure: 1.02, floor, reflect: .55,
    ambient: { kind: 'rise', color: 0x38e1ff, rate: 10 },
    update(t) {
      for (const a of arms) { a.turn.rotation.y = Math.sin(t * .6 + a.ph) * 1.2; a.shoulder.rotation.z = -.5 + Math.sin(t * .9 + a.ph) * .35; a.elbow.rotation.z = 1.2 + Math.sin(t * 1.3 + a.ph) * .5; a.tip.material.color.setHSL(.53, 1, .5 + Math.sin(t * 6 + a.ph) * .2); }
      for (const s of screens) s.material.map.offset.y += .0016;
    } };
}

function earthTex() {
  if (TEXLAB.earth) return TEXLAB.earth;
  const W = 1024, H = 512, land = fbm(W, H, 4, 6, 61), clouds = fbm(W, H, 6, 5, 62, 1, 2), dry = fbm(W, H, 3, 4, 63);
  const deep = hexRGB(0x0a2a5c), shelf = hexRGB(0x1d5f9c), green = hexRGB(0x3a6a2e), desert = hexRGB(0xb09060), ice = hexRGB(0xf0f4f8);
  return (TEXLAB.earth = texFrom(W, H, (x, y, i) => {
    const lat = Math.abs(y / H - .5) * 2, l = land[i] - lat * .05;
    let c = l > .56 ? mixRGB(green, desert, clamp((dry[i] - .45) * 2.5 + (1 - lat) * .2, 0, 1)) : mixRGB(deep, shelf, clamp((l - .4) * 5, 0, 1));
    if (lat > .86) c = ice;
    const cl = clamp((clouds[i] - .52) * 3.5, 0, 1); return mixRGB(c, [255, 255, 255], cl * .85);
  }));
}
function buildSpaceStation() {
  const g = new THREE.Group();
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...Array(2400)].flatMap(() => { const a = rand(6.28), b = rand(-1, 1), r = 250; return [Math.cos(a) * Math.sqrt(1 - b * b) * r, b * r, Math.sin(a) * Math.sqrt(1 - b * b) * r]; }), 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: false, fog: false }));
  g.add(stars);
  // the planet carries its own sun (day/night terminator) in its shader: no extra scene light, so the shared light rig stays identical across arenas
  const earth = new THREE.Mesh(new THREE.SphereGeometry(60, 96, 64), new THREE.ShaderMaterial({ fog: false,
    uniforms: { map: { value: earthTex() }, sun: { value: new THREE.Vector3(-160, 78, 80).normalize() }, night: { value: new THREE.Color(0x05101e) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform vec3 sun, night; varying vec2 vUv; varying vec3 vN; void main(){ vec3 c = texture2D(map, vUv).rgb; float l = max(dot(normalize(vN), sun), 0.0); gl_FragColor = vec4(c * (l * 2.1 + .05) + night * .3, 1.0);' + String.fromCharCode(10) + '#include <tonemapping_fragment>' + String.fromCharCode(10) + '#include <colorspace_fragment>' + String.fromCharCode(10) + '}' }));
  earth.position.set(10, -38, -140); g.add(earth);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(62.5, 48, 32), new THREE.MeshBasicMaterial({ color: 0x5aa8ff, transparent: true, opacity: .18, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false })); atmo.position.copy(earth.position); g.add(atmo);
  const sunL = new THREE.Mesh(new THREE.CircleGeometry(5, 32), stGlow(0xfff4dd)); sunL.position.set(-120, 60, -230); g.add(sunL);
  const panel = canvasTex(512, 512, (x, w, h) => { noiseFill(x, w, h, '#3a414c', .08, 4000); x.strokeStyle = '#1a1e24'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6); x.strokeRect(w / 4, h / 4, w / 2, h / 2); x.fillStyle = '#20252c'; for (let i = 0; i < 8; i++) x.fillRect(40 + i * 56, 30, 30, 10); }, [30, 30]);
  const glow = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.strokeStyle = '#3ab0ff'; x.lineWidth = 3; x.strokeRect(3, 3, w - 6, h - 6); }, [30, 30]);
  const floor = stFloor(g, null, { metalness: .7, emissive: 0x2a8cff, emissiveMap: glow, emissiveIntensity: .35 }); withSurface(floor.material, texMetalPlate([30, 30], 0x3c444e, 24), 1);
  // the window frame: big ribs that frame the planet
  const hull = std({ color: 0xb8c0cc, roughness: .35, metalness: .8 });
  for (const i of [-3.5, -2.5, -1.5, -.5, .5, 1.5, 2.5, 3.5]) { const rib = new THREE.Mesh(new THREE.BoxGeometry(.8, 18, 1), hull); rib.position.set(i * 9, 8, -14); rib.castShadow = true; g.add(rib); }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(70, 1.2, 1.5), hull); lintel.position.set(0, 16.5, -14); g.add(lintel);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(70, 1.6, 2.2), hull); sill.position.set(0, .8, -14); sill.receiveShadow = true; g.add(sill);
  for (let i = -30; i <= 30; i += 2.5) { const l = new THREE.Mesh(new THREE.BoxGeometry(1.2, .12, .1), stGlow(i % 5 ? 0x3ab0ff : 0xffb040)); l.position.set(i, 1.65, -12.85); g.add(l); }
  // consoles with blinking lights
  const blinks = [];
  for (const x of [-16, -8, 8, 16]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(3, 1.2, 1.2), std({ color: 0x2a3038, roughness: .4, metalness: .6 })); c.position.set(x, .6, -10.5); c.castShadow = true; g.add(c);
    for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.2, .08, .2), stGlow([0x3ab0ff, 0xff4040, 0x7dff7a][i % 3])); b.position.set(x - 1.1 + i * .44, 1.24, -10.2); g.add(b); blinks.push(b); }
  }
  // floating crates / tool drifting in zero-g behind the glass
  const debris = [];
  for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(1, .6, .8), std({ color: 0xd8d8d8, roughness: .5, metalness: .5 })); d.position.set(-30 + i * 12, 6 + rand(4), -40 - rand(20)); g.add(d); debris.push(d); }
  // crew watching from the observation window
  makeCrowd(g, { rows: [{ x0: -26, x1: 26, z: -12.35, n: 30 }, { x0: -22, x1: 22, z: -11.65, n: 14 }], colors: [0xd86a24, 0xd86a24, 0xc8ccd2, 0x2e4e86, 0x2a7070, 0x3a3f48], pants: 0x2a2e36, skip: (x, z) => z > -11.9 && [-16, -8, 8, 16].some(c => Math.abs(x - c) < 1.8) });
  // parallax: nebula band far away, a distant orbital station closer in
  parallaxCard(g, { tex: canvasTex(1024, 512, (x, w, h) => { for (let i = 0; i < 70; i++) { const gx = rand(w), gy = h * .5 + rand(-.25, .25) * h * (1 - Math.abs(gx / w - .5)), r = rand(40, 160), gr = x.createRadialGradient(gx, gy, 0, gx, gy, r); const c = pick(['120,60,200', '40,120,255', '255,80,160', '60,200,255']); gr.addColorStop(0, `rgba(${c},.10)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); } }), w: 520, h: 260, x: -40, y: 70, z: -235, k: .9, add: true, opacity: .9 });
  parallaxCard(g, { tex: canvasTex(1024, 256, (x, w, h) => { x.fillStyle = '#1a2230'; x.fillRect(80, 118, 860, 18); for (let i = 0; i < 6; i++) { x.fillRect(120 + i * 140, 60, 60, 136); x.fillStyle = '#2a3a5a'; x.fillRect(100 + i * 140, 40, 100, 24); x.fillRect(100 + i * 140, 190, 100, 24); x.fillStyle = '#1a2230'; } x.beginPath(); x.arc(512, 127, 48, 0, 7); x.fill(); x.fillStyle = '#ffd890'; for (let i = 0; i < 18; i++) x.fillRect(rand(100, 920), rand(110, 140), 4, 3); }), w: 60, h: 15, x: -35, y: 24, z: -95, k: .55, drift: .4, opacity: .95 });
  sweepLights(g, { pos: [[-10, 15.5, -8], [0, 15.5, -8.5], [10, 15.5, -8]], color: [0x3ab0ff, 0xbfe6ff], len: 18, r1: 1.8, op: .028, spread: .3, swayX: .1, tilt: -.25, speed: .45, pool: 2, poolOp: .16 });
  floorRing(g, 0x3ab0ff);
  return { group: g, fog: new THREE.Fog(0x0a1424, 40, 260), bg: new THREE.Color(0x000006), hemi: [0x9ac8ff, 0x101828, .45], key: 0xfff4e0, keyI: 2.7, rim: [0x3ab0ff, 0xffb040], rimI: 1.5, bloom: .55, exposure: .95, floor, reflect: .7,
    ambient: { kind: 'drift', color: 0x9ad8ff, rate: 6 },
    update(t) {
      earth.rotation.y = t * .02; blinks.forEach((b, i) => { b.visible = Math.sin(t * (2 + i % 4) + i) > -.3; });
      debris.forEach((d, i) => { d.rotation.x = t * .2 + i; d.rotation.y = t * .13 + i; d.position.y += Math.sin(t * .5 + i) * .003; });
    } };
}

function buildSiliconValley() {
  const g = new THREE.Group();
  g.add(skyDome({ top: 0x2a5aa8, horizon: 0xffcf9a, ground: 0x5a6048, cloud: 0xfff4e8, cloudShade: 0x9aa0b4, sun: 0xffe6b0, sunAz: .82, sunEl: .44, sunSize: 26, cover: .42, seed: 14 }));
  const plaza = canvasTex(512, 512, (x, w, h) => { noiseFill(x, w, h, '#c8b89c', .07, 5000); x.strokeStyle = 'rgba(80,60,40,.45)'; x.lineWidth = 3; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 128); x.lineTo(w, i * 128); x.stroke(); } }, [36, 36]);
  const floor = stFloor(g, null, {}); withSurface(floor.material, texPavers([30, 30], 0xbaa98a), 1.2);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(160, 60), withSurface(std({ color: 0xffffff }), texGrass([40, 15]), 1.5)); grass.rotation.x = -Math.PI / 2; grass.position.set(0, .005, -45); grass.receiveShadow = true; g.add(grass);
  // glass office buildings (window grids)
  const win = canvasTex(256, 512, (x, w, h) => { x.fillStyle = '#1a2a3a'; x.fillRect(0, 0, w, h); for (let r = 0; r < 24; r++) for (let c = 0; c < 6; c++) { x.fillStyle = Math.random() < .18 ? '#e8d4a8' : `rgb(${70 + rand(25)},${95 + rand(25)},${120 + rand(30)})`; x.fillRect(8 + c * 41, 8 + r * 21, 33, 15); } });
  const bld = [];
  for (const [x, z, w, h, d] of [[-40, -70, 14, 22, 10], [-16, -85, 18, 30, 12], [14, -80, 16, 26, 12], [40, -68, 12, 18, 10], [0, -110, 26, 40, 14]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), (() => { const T = texGlassTower(51 + w); return std({ map: T.map, roughnessMap: T.roughnessMap, roughness: 1, color: 0xd8e6f4, metalness: .8, emissive: 0xffffff, emissiveMap: T.emissiveMap, emissiveIntensity: .35, envMapIntensity: 1.1 }); })());
    m.position.set(x, h / 2, z); m.castShadow = true; g.add(m); bld.push(m);
  }
  // hills
  for (let i = 0; i < 7; i++) { const hill = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x6a7a4a, roughness: 1 })); hill.scale.set(1.6, .35, 1); hill.position.set(-120 + i * 40, 0, -150 - (i % 2) * 20); g.add(hill); }
  // palm trees
  const trunkM = withSurface(std({ color: 0xffffff }), surface('palmbark', 128, 256, [1, 3], (x, y, i) => { const ring = Math.pow(Math.abs(Math.sin(y * .25)), 6); return [mulRGB(hexRGB(0x8a6a4a), .75 + (1 - ring) * .3 - ((x * 7 + y * 3) % 11) / 60), 1 - ring, .9]; }, 3), 1.5), leafM = std({ color: 0x3a7a2a, roughness: .8, side: THREE.DoubleSide });
  const palms = [];
  for (const [x, z] of [[-11, -7], [11, -7], [-18, -12], [18, -12], [-6, -14], [6, -14]]) {
    const p = new THREE.Group(); p.position.set(x, 0, z); g.add(p);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.18, .3, 7, 10), trunkM); trunk.position.y = 3.5; trunk.rotation.z = .06; trunk.castShadow = true; p.add(trunk);
    const crown = new THREE.Group(); crown.position.set(.2, 7, 0); p.add(crown);
    for (let i = 0; i < 8; i++) { const leaf = new THREE.Mesh(new THREE.PlaneGeometry(.7, 3.4), leafM); leaf.position.set(0, 0, 0); leaf.geometry.translate(0, 1.7, 0); leaf.rotation.set(1.1, i / 8 * Math.PI * 2, 0, 'YXZ'); leaf.castShadow = true; crown.add(leaf); }
    palms.push(crown);
  }
  // delivery drones circling
  const drones = [];
  for (let i = 0; i < 4; i++) { const d = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(.6, .15, .6), std({ color: 0xeeeeee, roughness: .3 })); d.add(body);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .02, 12), stBeam(0xffffff, .35)); r.position.set(a * .4, .1, b * .4); d.add(r); }
    const led = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), stGlow(i % 2 ? 0xff3030 : 0x30ff60)); led.position.y = -.1; d.add(led); g.add(d); drones.push(d); }
  // café tables + benches
  for (const x of [-24, -20, 20, 24]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, .05, 20), std({ color: 0xffffff, roughness: .4 })); t.position.set(x, .75, -9); g.add(t); const leg = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .75, 8), std({ color: 0x333333 })); leg.position.set(x, .37, -9); g.add(leg); const um = new THREE.Mesh(new THREE.ConeGeometry(1.4, .6, 12), std({ color: x < 0 ? 0xff5a3c : 0x38a8ff, roughness: .7, side: THREE.DoubleSide })); um.position.set(x, 2.6, -9); g.add(um); }
  // spectators on the lawn behind a rope line
  { const post = std({ color: 0xc8a050, roughness: .3, metalness: 1 }), rope = std({ color: 0x8a1a1a, roughness: .7 });
    for (let x = -18; x <= 18; x += 3) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.05, .07, 1, 10), post); p.position.set(x, .5, -8.4); g.add(p); }
    const r = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 36, 6), rope); r.rotation.z = Math.PI / 2; r.position.set(0, .9, -8.4); g.add(r);
    makeCrowd(g, { rows: [{ x0: -17, x1: 17, z: -9.1, n: 24 }, { x0: -18, x1: 18, z: -9.9, n: 24 }, { x0: -16, x1: 16, z: -10.7, n: 20 }], colors: [0x2a2a2e, 0x3a5a9a, 0xa83a3a, 0xd8d8d4, 0x4a6a3a, 0xc89030, 0x5a4a7a, 0x2a6a74, 0xb06a88, 0x6a6a6a], skip: (x, z) => Math.abs(Math.abs(x) - 11) < .9 && z > -9.6 });
    // festival light poles with warm spots
    for (const x of [-21, 21]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, 9, 10), std({ color: 0x2a2a2e, roughness: .4, metalness: .8 })); p.position.set(x, 4.5, -7); p.castShadow = true; g.add(p); }
    sweepLights(g, { pos: [[-21, 9, -6.8], [21, 9, -6.8]], color: 0xfff0d0, len: 12, r1: 1.8, op: .025, spread: .25, swayX: .1, tilt: -.3, speed: .4, pool: 2, poolOp: .12 });
    // parallax: far blue mountains, a nearer green ridge with trees
    parallaxCard(g, { tex: ridgeTex(['rgba(150,160,190,.85)', 'rgba(120,135,165,.9)'], 71, { base: .5, amp: .5 }), w: 640, h: 90, x: 0, y: 26, z: -215, k: .85, opacity: .95 });
    parallaxCard(g, { tex: ridgeTex(['rgba(90,110,80,1)', 'rgba(60,80,52,1)'], 72, { base: .62, amp: .4, trees: true }), w: 420, h: 50, x: 0, y: 12, z: -150, k: .62 });
  }
  floorRing(g, 0xffb040);
  return { group: g, fog: new THREE.Fog(0xd8c0a0, 40, 220), hemi: [0xbfd8ff, 0x5a4a30, .7], key: 0xffe2b8, keyI: 2.8, rim: [0xffb070, 0x6aa8ff], rimI: 1.0, bloom: .3, exposure: .95, floor,
    ambient: { kind: 'drift', color: 0xfff0c0, rate: 8 },
    update(t) {
      palms.forEach((c, i) => { c.rotation.z = Math.sin(t * 1.1 + i) * .05; c.rotation.x = Math.sin(t * .8 + i * 2) * .04; });
      drones.forEach((d, i) => { const a = t * (.25 + i * .05) + i * 1.6, r = 14 + i * 3; d.position.set(Math.cos(a) * r, 6 + i * 1.5 + Math.sin(t * 2 + i) * .3, -18 + Math.sin(a) * 6); d.rotation.y = -a; });
    } };
}

function buildAncientLibrary() {
  const g = new THREE.Group();
  g.add(gradientSky([[0, '#140c08'], [.5, '#2a1a10'], [1, '#0a0604']]));
  const planks = canvasTex(512, 512, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = `rgb(${90 + rand(30)},${55 + rand(18)},${30 + rand(12)})`; x.fillRect(0, i * 64, w, 64); for (let k = 0; k < 40; k++) { x.strokeStyle = 'rgba(40,20,10,.25)'; x.beginPath(); const y = i * 64 + rand(64); x.moveTo(0, y); x.bezierCurveTo(w * .3, y + rand(-4, 4), w * .6, y + rand(-4, 4), w, y + rand(-3, 3)); x.stroke(); } x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, i * 64, w, 3); x.fillRect((i * 173) % w, i * 64, 3, 64); } }, [24, 24]);
  const floor = stFloor(g, null, { metalness: .05 }); withSurface(floor.material, texPlanks([20, 20], 0x6a4428), .45);
  const rug = canvasTex(512, 256, (x, w, h) => { x.fillStyle = '#4a1216'; x.fillRect(0, 0, w, h); x.strokeStyle = '#a8803a'; x.lineWidth = 8; x.strokeRect(14, 14, w - 28, h - 28); x.lineWidth = 3; x.strokeRect(34, 34, w - 68, h - 68); x.strokeStyle = 'rgba(168,128,58,.6)'; x.lineWidth = 3; for (let i = 0; i < 5; i++) { x.beginPath(); x.ellipse(w / 2, h / 2, 40 + i * 30, 18 + i * 14, 0, 0, 7); x.stroke(); } for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,0,0,${rand(.05, .15)})`; x.fillRect(rand(w), rand(h), 2, 2); } /* worn woven pattern */ });
  const rugM = new THREE.Mesh(new THREE.PlaneGeometry(16, 5), std({ map: rug, roughness: .95 })); rugM.rotation.x = -Math.PI / 2; rugM.position.y = .01; rugM.receiveShadow = true; g.add(rugM);
  // towering bookshelves
  const books = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#2a160a'; x.fillRect(0, 0, w, h); for (let r = 0; r < 6; r++) { let cx = 6; while (cx < w - 10) { const bw = 8 + rand(14), bh = 60 + rand(20); x.fillStyle = `hsl(${[0, 8, 18, 28, 35, 140, 210][(Math.random() * 7) | 0]},${18 + rand(30)}%,${12 + rand(18)}%)`; /* leather & cloth bindings */ x.fillRect(cx, r * 85 + 85 - bh - 4, bw, bh); x.fillStyle = 'rgba(230,190,90,.6)'; x.fillRect(cx + 1, r * 85 + 85 - bh + 8, bw - 2, 2); cx += bw + 1; } x.fillStyle = '#4a2a14'; x.fillRect(0, r * 85 + 81, w, 6); } }, [1, 1]);
  const shelfM = std({ map: books, roughness: .8 }), woodM = std({ color: 0x3a2010, roughness: .6 });
  for (let i = -4; i <= 4; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(5.6, 11, 1.2), [woodM, woodM, woodM, woodM, shelfM, woodM]); s.position.set(i * 6, 5.5, -11); s.castShadow = s.receiveShadow = true; g.add(s); }
  for (const x of [-27, 27]) for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.2, 11, 5.6), [shelfM, shelfM, woodM, woodM, woodM, woodM]); s.position.set(x, 5.5, -7 + k * 6); s.castShadow = true; g.add(s); }
  // gallery balcony + arched windows above with light shafts
  const balc = new THREE.Mesh(new THREE.BoxGeometry(56, .5, 3), woodM); balc.position.set(0, 11.2, -10.6); g.add(balc);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(60, 12, .5), std({ color: 0x4a3a2a, roughness: .9 })); wall.position.set(0, 17, -12); g.add(wall);
  const shafts = [];
  for (let i = -2; i <= 2; i++) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(3, 6), stGlow(0xffe8b0)); w.position.set(i * 11, 17, -11.7); g.add(w);
    const arch = new THREE.Mesh(new THREE.CircleGeometry(1.5, 24, 0, Math.PI), stGlow(0xffe8b0)); arch.position.set(i * 11, 20, -11.7); g.add(arch);
    const shaft = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 26), stBeam(0xffd890, .07)); shaft.position.set(i * 11 + 4, 9, -4); shaft.rotation.set(-.55, 0, .35); g.add(shaft); shafts.push(shaft);
  }
  // chandeliers with flickering candles
  const flames = [];
  for (const x of [-9, 9]) {
    const ch = new THREE.Group(); ch.position.set(x, 9, -3); g.add(ch);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, .06, 8, 32), std({ color: 0xc8a050, roughness: .3, metalness: 1 })); ring.rotation.x = Math.PI / 2; ch.add(ring);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 4, 6), std({ color: 0x8a7040, metalness: 1, roughness: .4 })); chain.position.y = 2; ch.add(chain);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const c = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .3, 8), std({ color: 0xf0e8d0 })); c.position.set(Math.cos(a) * 1.2, .15, Math.sin(a) * 1.2); ch.add(c);
      const f = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), stGlow(0xffb040)); f.scale.y = 1.8; f.position.set(Math.cos(a) * 1.2, .38, Math.sin(a) * 1.2); ch.add(f); flames.push(f); }
  }
  // globe + telescope + reading desk
  const globe = new THREE.Mesh(new THREE.SphereGeometry(.7, 32, 20), std({ map: earthTex(), roughness: .5 })); globe.position.set(-14, 1.9, -6); g.add(globe);
  const gst = new THREE.Mesh(new THREE.CylinderGeometry(.08, .4, 1.2, 12), woodM); gst.position.set(-14, .6, -6); g.add(gst);
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(.12, .2, 2.4, 16), std({ color: 0xc8a050, roughness: .25, metalness: 1 })); scope.position.set(14, 2, -6); scope.rotation.z = .9; g.add(scope);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(3, .2, 1.4), woodM); desk.position.set(18, 1, -8); desk.castShadow = true; g.add(desk);
  // scholars gathered in front of the stacks
  makeCrowd(g, { rows: [{ x0: -12, x1: 12, z: -9.3, n: 16 }, { x0: -13, x1: 13, z: -9.95, n: 16 }], colors: [0x3a2418, 0x4a1418, 0x1a2238, 0x2a2a2a, 0x5a4a30, 0x6a5a40, 0x2a3a2a], robes: true });
  sweepLights(g, { pos: [[-7, 10.9, -8.8], [7, 10.9, -8.8], [0, 10.9, -8.8]], color: 0xffc870, len: 13, r1: 1.8, op: .03, spread: .3, swayX: .1, tilt: -.25, speed: .3, pool: 2, poolOp: .16 });
  floorRing(g, 0xd8a848);
  return { group: g, point: { color: 0xffa040, i: 30, d: 24, pos: [0, 8.6, -3] }, fog: new THREE.Fog(0x2a1a10, 18, 90), hemi: [0xffd8a0, 0x3a2414, .6], key: 0xffd8a0, keyI: 2.4, rim: [0xffb040, 0x6a8cff], rimI: 1.2, bloom: .5, exposure: 1.1, floor, reflect: .4,
    ambient: { kind: 'drift', color: 0xffd890, rate: 9 },
    update(t) {
      flames.forEach((f, i) => { const s = .8 + Math.sin(t * 13 + i * 2.3) * .15 + Math.sin(t * 29 + i) * .08; f.scale.set(s, 1.8 * s, s); });
      stagePt.intensity = 30 + Math.sin(t * 11) * 3 + Math.sin(t * 23) * 2; // chandelier candle flicker
      shafts.forEach((s, i) => { s.material.opacity = .06 + Math.sin(t * .4 + i) * .02; });
      globe.rotation.y = t * .3;
    } };
}

STAGES.unshift(
  { name: 'ROBOTICS LAB', song: 0, build: buildRoboticsLab },
  { name: 'SPACE STATION', song: 3, build: buildSpaceStation },
  { name: 'SILICON VALLEY', song: 1, build: buildSiliconValley },
  { name: 'ANCIENT LIBRARY', song: 2, build: buildAncientLibrary },
);

