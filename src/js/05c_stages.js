// ===== 05c_stages.js =====
// ---------- four more arenas: Robotics Lab, Space Station, Silicon Valley, Ancient Library ----------
// Crimson & Steel accents for theme-level pieces (floor rings, side lines, signage); each arena keeps its own mood colours
const TH = { red: themeHex('accent'), silver: themeHex('silver'), amber: themeHex('energy'), p1: themeHex('p1'), p2: themeHex('p2') };
const stGlow = (color, op = 1) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: op < 1, opacity: op, fog: false });
const stBeam = (color, op = .12) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
function stFloor(g, tex, o = {}) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), std(Object.assign({ map: tex, roughness: .5, metalness: .1 }, o)));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor); return floor;
}
const ST_MAT = {}; // materials shared by every visit (materials hold no GPU memory of their own; shaders compile once)
function stRawTex(w, h, draw) { // a canvas texture kept for the whole session (canvasTex ones made during a build are freed with the arena)
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.userData.keep = true; return t;
}

// ---------- static batching: set pieces that never move are merged into one mesh per material (one draw call each) ----------
function mergeGeos(list) { // non-indexed concat of position / normal / uv (+ colour when every part has one)
  const parts = list.map(g => g.index ? g.toNonIndexed() : g), withC = parts.every(g => g.attributes.color);
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = withC ? new Float32Array(n * 3) : null; let o = 0;
  for (const g of parts) { const a = g.attributes; P.set(a.position.array, o * 3); if (a.normal) N.set(a.normal.array, o * 3); if (a.uv) U.set(a.uv.array, o * 2); if (C) C.set(a.color.array, o * 3); o += a.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (C) out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  for (const g of parts) g.dispose(); for (const g of list) g.dispose(); return out;
}
const SB_CAST = 1, SB_RECV = 2;
function stBatch(g) {
  const L = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const api = {
    // the geometry is copied (rotation order XYZ, like an Object3D); flags: SB_CAST | SB_RECV
    add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx, flags = 0) {
      m4.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));
      const k = mat.uuid + '|' + flags; let b = L.get(k); if (!b) L.set(k, b = { mat, flags, list: [] });
      b.list.push(geo.clone().applyMatrix4(m4)); return api;
    },
    flush() {
      const out = [];
      for (const b of L.values()) { const m = new THREE.Mesh(mergeGeos(b.list), b.mat); m.castShadow = !!(b.flags & SB_CAST); m.receiveShadow = !!(b.flags & SB_RECV); m.matrixAutoUpdate = false; g.add(m); out.push(m); }
      L.clear(); return out;
    },
  };
  return api;
}
function geoGroups(geo, pick) { // the faces of a multi-material geometry whose material index passes pick(i)
  const idx = geo.index.array, out = []; for (const gr of geo.groups) if (pick(gr.materialIndex)) for (let i = gr.start; i < gr.start + gr.count; i++) out.push(idx[i]);
  const g2 = geo.clone(); g2.setIndex(out); g2.clearGroups(); return g2;
}
const paint = (geo, hex) => { const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };

// ---------- shared dressing pieces ----------
// fight-zone ring: crimson boundary, a thin inner ring in the arena's own colour, side lines in P1 red / P2 teal. One draw call.
function stRing(g, inner, r = 13.5) {
  const parts = [paint(new THREE.RingGeometry(r, r + .08, 128).rotateX(-Math.PI / 2), TH.red), paint(new THREE.RingGeometry(r - .34, r - .31, 128).rotateX(-Math.PI / 2), inner)];
  for (const s of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(.08, .02, 3).translate(s * 14.6, 0, 0), s < 0 ? TH.p1 : TH.p2));
  const m = new THREE.Mesh(mergeGeos(parts), ST_MAT.ring ||= new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }));
  m.position.y = .012; m.matrixAutoUpdate = false; m.updateMatrix(); g.add(m); return m;
}
// baked contact shadows under set pieces ([x, z, width, depth, rotY]): soft dark blobs, one instanced draw, no lights or shadow maps
let _aoTex = null;
function stAO(g, spots, op = .5) {
  if (!spots.length) return null;
  _aoTex ||= stRawTex(64, 64, (x) => { const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.5, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); });
  const mat = ST_MAT['ao' + op] ||= new THREE.MeshBasicMaterial({ map: _aoTex, color: 0x000000, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, spots.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  spots.forEach(([x, z, sx, sz, r = 0], i) => m.setMatrixAt(i, M.compose(v.set(x, .007, z), q.setFromAxisAngle(up, r), s.set(sx, 1, sz))));
  m.renderOrder = 1; g.add(m); return m;
}
// soft glow halos around small lights (candles, bulbs, beacons): one Points draw; [x, y, z, size, colour, flicker 0..1]
function stHalo(g, pts) {
  const n = pts.length, P = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n * 3), c = new THREE.Color();
  pts.forEach(([x, y, z, sz, hex, fl = 0], i) => { P.set([x, y, z], i * 3); c.set(hex); C.set([c.r, c.g, c.b], i * 3); S.set([sz, fl, i * 1.7 + x], i * 3); });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setAttribute('sd', new THREE.BufferAttribute(S, 3));
  const m = new THREE.Points(geo, ST_MAT.halo ||= new THREE.ShaderMaterial({ uniforms: { t: DRESS_T }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'uniform float t; attribute vec3 color; attribute vec3 sd; varying vec3 vC; varying float vF; void main(){ vC = color; vF = 1.0 - sd.y * (0.18 + 0.14 * sin(t * 11.0 + sd.z) + 0.08 * sin(t * 23.0 + sd.z * 2.3)); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = sd.x * 420.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vC; varying float vF; void main(){ float r = length(gl_PointCoord - .5) * 2.0; if (r > 1.0) discard; float a = exp(-r * r * 5.0) * 0.6 + 0.9 * exp(-r * r * 60.0); gl_FragColor = vec4(vC * a * vF, 1.0); }' }));
  m.frustumCulled = false; m.renderOrder = 4; g.add(m); return m;
}

// ---------- arena life: crowds, sweeping lights and parallax layers that react to the fight ----------
const ARENA = { fx: [], hype: 0 };
function arenaHype(v) { ARENA.hype = Math.min(1.3, Math.max(ARENA.hype, v)); }
function arenaUpdate(dt, t) { ARENA.hype = Math.max(0, ARENA.hype - dt * .3); for (const f of ARENA.fx) f(dt, t, ARENA.hype); }
// instanced crowd: body, head and two arms per person. Idle = breathing and swaying; hype = jumping, arms up, fist pumps.
// LOW: blocky people that stand still (posed once, no per-frame work); MEDIUM: light geometry at 30 Hz; HIGH: rounder people.
const _cm = new THREE.Matrix4(), _cm2 = new THREE.Matrix4(), _cm3 = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _ce = new THREE.Euler(), _cp = new THREE.Vector3(), _cs = new THREE.Vector3();
function makeCrowd(g, o) {
  const P = [], low = GFX.level === 'low', med = GFX.level === 'medium';
  for (const r of o.rows) {
    const n = Math.round(r.n * (low ? .5 : 1));
    for (let i = 0; i < n; i++) {
      const x = r.x0 + (r.x1 - r.x0) * (i + .5) / n + rand(-.18, .18), z = r.z + rand(-.15, .15);
      if (o.skip && o.skip(x, z)) continue;
      P.push({ x, z, y: r.y || 0, s: rand(.88, 1.08) * (o.scale || 1), ry: Math.atan2(-x * .4, 8) + rand(-.3, .3), ph: rand(6.28), sp: rand(.85, 1.2), ex: rand(.55, 1.15), shy: rand(0, .5) });
    }
  }
  const N = P.length, mat = ST_MAT.crowd ||= new THREE.MeshStandardMaterial({ roughness: .9, metalness: 0, vertexColors: true });
  const part = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => { geo.scale(sx, sy, sz); geo.translate(x, y, z); return geo; };
  // spectators are 8-12 m away: segment counts are sized for that distance (about half the triangles of a close-up body)
  const R = low || med ? { c: 2, r: 8, s: 12, h: 8 } : { c: 2, r: 10, s: 14, h: 9 }, ao = low ? null : y => .62 + .38 * clamp(y / 1.2, 0, 1);
  const shoe = x => low ? part(new THREE.BoxGeometry(.12, .07, .22), x, .035, .04) : part(new THREE.SphereGeometry(.07, 8, 4, 0, Math.PI * 2, 0, Math.PI * .5), x, .0, .045, .85, .75, 1.6);
  const legs = o.robes ? [[part(new THREE.CylinderGeometry(.17, .27, .95, R.r + 2), 0, .475, 0, 1, 1, .75), 0xd8d8d8]] :
    [[part(new THREE.CapsuleGeometry(.068, .7, R.c, R.r), .095, .43, 0, 1, 1, 1.08), o.pants ?? 0x343a48], [part(new THREE.CapsuleGeometry(.068, .7, R.c, R.r), -.095, .43, 0, 1, 1, 1.08), o.pants ?? 0x343a48],
     [shoe(.095), 0x1a1a1a], [shoe(-.095), 0x1a1a1a]];
  const body = mergeColored([...legs,
    [part(new THREE.CapsuleGeometry(.155, .38, R.c + 1, R.r + 2), 0, 1.13, 0, 1.22, 1, .72), 0xffffff], // torso (shirt colour per person)
    ...(low ? [] : [[part(new THREE.SphereGeometry(.16, R.r, 5, 0, Math.PI * 2, 0, Math.PI * .5), 0, 1.27, 0, 1.18, .55, .7), 0xffffff]]), // rounded shoulders
    [part(new THREE.CylinderGeometry(.045, .05, .12, R.r), 0, 1.47, 0), 0xe0b090]], ao);
  const head = mergeColored([[part(new THREE.SphereGeometry(.105, R.s, R.h), 0, 0, 0, .92, 1.12, 1), 0xffffff],
    [part(new THREE.SphereGeometry(.112, R.s, R.h - 2, 0, Math.PI * 2, 0, Math.PI * .55), 0, .02, -.012, .95, 1.1, 1.02), 0x3a2a20], // hair cap
    ...(low || med ? [] : [[part(new THREE.SphereGeometry(.02, 5, 3), .098, -.005, 0, .5, 1, .8), 0xffffff], [part(new THREE.SphereGeometry(.02, 5, 3), -.098, -.005, 0, .5, 1, .8), 0xffffff]])]); // ears
  const arm = mergeColored([[new THREE.CapsuleGeometry(.048, .5, low ? 1 : 2, low ? 6 : 8).translate(0, -.29, 0), 0xffffff]], low ? null : y => .8 + .2 * clamp(1 + y / .6, 0, 1));
  const mk = (geo) => { const m = new THREE.InstancedMesh(geo, mat, N); m.frustumCulled = false; if (!low) m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(m); return m; };
  const B = mk(body), Hd = mk(head), AL = mk(arm), AR = mk(arm), c = new THREE.Color();
  P.forEach((p, i) => { c.set(pick(o.colors)); c.offsetHSL(0, 0, rand(-.06, .06)); B.setColorAt(i, c); AL.setColorAt(i, c); AR.setColorAt(i, c); c.set(pick(o.skin || [0xe0b090, 0xc89070, 0x8a5a3a, 0xf0c8a8, 0x6a4028])); Hd.setColorAt(i, c); });
  for (const m of [B, Hd, AL, AR]) m.instanceColor.needsUpdate = true;
  const place = (m, i, x, y, z, rx, ry, rz) => { _cp.set(x, y, z); _cq.setFromEuler(_ce.set(rx, ry, rz)); _cm2.compose(_cp, _cq, _cs.set(1, 1, 1)); m.setMatrixAt(i, _cm3.multiplyMatrices(_cm, _cm2)); };
  const pose = (t, hype) => {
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
  };
  if (low) { pose(rand(10), 0); return { B, Hd, AL, AR, n: N }; } // LOW: posed once, never animated
  let odd = 0;
  ARENA.fx.push((dt, t, hype) => { if ((odd ^= 1) && med) return; pose(t, hype); }); // MEDIUM animates the background crowd at 30 Hz
  return { B, Hd, AL, AR, n: N };
}
// ---------- shared arena dressing for every stage: a light pool under the fight, drifting dust motes, soft light shafts ----------
// 3 draw calls in total; all motion runs in the vertex shaders off one time uniform; nothing casts shadows or allocates per frame
const DRESS_T = { value: 0 };
function dressStage(s) {
  const g = s.group, L = GFX.level, rim = s.rim || [0x38e1ff, 0xff6a3a];
  const cKey = new THREE.Color(s.key ?? 0xfff1e0), cA = new THREE.Color(rim[0]), cB = new THREE.Color(rim[1]), cAmb = new THREE.Color(s.ambient?.color ?? rim[0]);
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
  // 1) soft pool of light on the floor where the fight happens: key-light white in the middle, P1 red at the left start, P2 teal at the right
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(24, 10), new THREE.ShaderMaterial(Object.assign({
    uniforms: { cK: { value: cKey }, cA: { value: new THREE.Color(TH.p1) }, cB: { value: new THREE.Color(TH.p2) }, op: { value: s.poolOp ?? .2 }, t: DRESS_T },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 cK, cA, cB; uniform float op, t; varying vec2 vU; void main(){ float r = length(vU); float a = smoothstep(1.0, 0.0, r); a *= a; float side = smoothstep(.15, .85, abs(vU.x)); vec3 c = mix(cK, vU.x < 0.0 ? cA : cB, side * .5); gl_FragColor = vec4(c * a * op * (0.94 + 0.06 * sin(t * 1.7)), 1.0); }',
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
function mergeColored(parts, ao) { // [geometry, colour] list → one geometry with vertex colours (ao(y): optional baked shading by height)
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [geo, hex] of parts) { const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position.array, n = g.attributes.normal.array; c.set(hex);
    for (let i = 0; i < p.length; i += 3) { const k = ao ? ao(p[i + 1]) : 1; pos.push(p[i], p[i + 1], p[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(c.r * k, c.g * k, c.b * k); } }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return out;
}
// moving spotlight beams with a light pool where they meet the floor; they speed up and flare with the crowd's hype
function beamMat(color, op) {
  return new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(color) }, op: { value: op } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = uv.y; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 c; uniform float op; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.5); float f = pow(vY, 1.6) * 0.85 + 0.15 * vY; gl_FragColor = vec4(c * e * f * op, 1.0); }' });
}
let _poolTex = null;
function sweepLights(g, o) {
  // LOW skips the volumetric beam cones (big additive overdraw on integrated GPUs) and keeps the lamp + the moving floor pool
  const beams = GFX.level !== 'low', L = [];
  _poolTex ||= stRawTex(128, 128, (x) => { const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.5, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); });
  const lampGeo = new THREE.SphereGeometry(.16, 10, 6), spotGeo = new THREE.CircleGeometry(o.pool ?? 1.6, 28);
  o.pos.forEach(([x, y, z], i) => {
    const col = Array.isArray(o.color) ? o.color[i % o.color.length] : o.color, len = o.len || y * 1.25;
    const piv = new THREE.Group(); piv.position.set(x, y, z); g.add(piv);
    let beam = null;
    if (beams) { const geo = new THREE.CylinderGeometry(o.r0 ?? .12, o.r1 ?? 1.5, len, 20, 1, true); geo.translate(0, -len / 2, 0); beam = new THREE.Mesh(geo, beamMat(col, (o.op ?? .07) * 9)); beam.renderOrder = 3; piv.add(beam); }
    const lamp = new THREE.Mesh(lampGeo, stGlow(col)); piv.add(lamp);
    const spot = new THREE.Mesh(spotGeo, new THREE.MeshBasicMaterial({ map: _poolTex, color: col, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    spot.rotation.x = -Math.PI / 2; spot.renderOrder = 3; g.add(spot);
    L.push({ piv, beam, spot, ph: i * 1.7 + rand(1), base: o.op ?? .07, tilt: o.tilt ?? 0 });
  });
  const dir = new THREE.Vector3(); let acc = 0;
  ARENA.fx.push((dt, t, hype) => {
    acc += dt * (1 + hype * 2.2) * (o.speed || .6);
    for (const l of L) {
      l.piv.rotation.set(l.tilt + Math.cos(acc * .7 + l.ph) * (o.swayX ?? .25), 0, Math.sin(acc + l.ph) * (o.spread ?? .5));
      if (l.beam) l.beam.material.uniforms.op.value = l.base * 9 * (1 + hype * .9);
      l.piv.updateMatrixWorld();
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
  return canvasTex(GFX.level === 'low' ? 1024 : 2048, 512, (x, w, h) => {
    const n = makeNoise(seed, 32);
    cols.forEach((col, li) => {
      x.fillStyle = col; x.beginPath(); x.moveTo(0, h);
      for (let px = 0; px <= w; px += 4) { const u = px / w * 32; const yy = h * (opts.base ?? .55) + li * h * .12 - (n(u * (1 + li * .7), li * 7) - .3) * h * (opts.amp ?? .55) - (opts.trees && li === cols.length - 1 ? Math.abs(Math.sin(px * .9 * 2048 / w)) * 10 * n(u * 8, 3) : 0); x.lineTo(px, yy); }
      x.lineTo(w, h); x.closePath(); x.fill();
    });
  });
}
function rail(B, x0, x1, y, z, mat) { // safety railing with posts (into a static batch)
  const bar = new THREE.BoxGeometry(1, .05, .05), post = new THREE.BoxGeometry(.05, 1.05, .05);
  for (const yy of [y + .55, y + 1.05]) B.add(bar, mat, (x0 + x1) / 2, yy, z, 0, 0, 0, x1 - x0, 1, 1);
  for (let x = x0; x <= x1 + .01; x += 2) B.add(post, mat, x, y + .52, z);
}
// neon sign: a canvas card drawn additively, so it glows through the bloom without a light
function neonSign(lines, w = 1024, h = 256) {
  return canvasTex(w, h, (x) => {
    x.clearRect(0, 0, w, h); x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const [text, font, col, y, blur] of lines) { x.font = font; x.fillStyle = col; x.shadowColor = col; for (const b of [blur, blur * .4, 0]) { x.shadowBlur = b; x.fillText(text, w / 2, y); } }
  });
}

function buildRoboticsLab() {
  const g = new THREE.Group(), low = GFX.level === 'low', B = stBatch(g), ao = [];
  g.add(gradientSky([[0, '#0a1220'], [.5, '#1a2a3a'], [1, '#0a0e14']]));
  const tile = canvasTex(512, 512, (x, w, h) => { noiseFill(x, w, h, '#9aa2ab', .06, 3000); x.strokeStyle = '#9aa3ad'; x.lineWidth = 3; for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 256, 0); x.lineTo(i * 256, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 256); x.lineTo(w, i * 256); x.stroke(); } x.fillStyle = 'rgba(215,38,61,.22)'; x.fillRect(250, 0, 12, h); }, [40, 40]);
  const floor = stFloor(g, null, { metalness: .15 }); withSurface(floor.material, texEpoxy([28, 28], 0x5e666e), .6);
  // seams painted on the epoxy (test-zone grid)
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(36, 12), new THREE.MeshStandardMaterial({ map: tile, transparent: true, opacity: .35, roughness: .4, depthWrite: false })); grid.rotation.x = -Math.PI / 2; grid.position.y = .004; g.add(grid);
  // safety stripes around the test zone
  const stripe = canvasTex(256, 32, (x, w, h) => { for (let i = -2; i < 18; i++) { x.fillStyle = i % 2 ? '#111' : '#ffb000'; x.beginPath(); x.moveTo(i * 16, 0); x.lineTo(i * 16 + 16, 0); x.lineTo(i * 16, h); x.lineTo(i * 16 - 16, h); x.fill(); } }, [12, 1]);
  const stripeM = std({ map: stripe, roughness: .6 }), stripeG = new THREE.PlaneGeometry(36, .35);
  for (const z of [-3.2, 3.2]) B.add(stripeG, stripeM, 0, .012, z, -Math.PI / 2, 0, 0, 1, 1, 1, SB_RECV);
  // back wall with live monitors
  const wall = new THREE.Mesh(new THREE.BoxGeometry(70, 14, .5), withSurface(std({ color: 0xffffff, metalness: .5 }), texMetalPlate([16, 3], 0x5e6670, 23), 1)); wall.position.set(0, 7, -12); g.add(wall);
  // cable trays, pipes, workbenches and crates give the room scale
  const steelM = std({ color: 0x8a929c, roughness: .35, metalness: .9 }), crateM = withSurface(std({ color: 0xffffff }), texPlanks([1, 1], 0x8a6a40, 15), 1);
  const pipe = new THREE.CylinderGeometry(.18, .18, 70, 12);
  for (const y of [9.5, 10.4]) B.add(pipe, steelM, 0, y, -11.5, 0, 0, Math.PI / 2);
  B.add(new THREE.BoxGeometry(70, .12, .9), steelM, 0, 11.2, -11.2);
  const benchTop = std({ color: 0x3a3f46, roughness: .5, metalness: .4 }), boxM = [0x2a2e34, 0xc0c4c8, 0xff7a1a].map(c => std({ color: c, roughness: .4, metalness: .5 }));
  const topG = new THREE.BoxGeometry(4, .1, 1.4), legG = new THREE.BoxGeometry(.08, .95, .08), leds = [];
  for (const [x, z] of [[-18, -9], [17, -9.5]]) {
    B.add(topG, benchTop, x, .95, z, 0, 0, 0, 1, 1, 1, SB_CAST | SB_RECV);
    for (const [lx, lz] of [[-1.9, -.6], [1.9, -.6], [-1.9, .6], [1.9, .6]]) B.add(legG, steelM, x + lx, .47, z + lz);
    for (let k = 0; k < 3; k++) B.add(new THREE.BoxGeometry(.5, .3 + k * .1, .4), boxM[k], x - 1.2 + k * 1.1, 1.15 + k * .05, z, 0, 0, 0, 1, 1, 1, SB_CAST);
    ao.push([x, z, 5.2, 2.4]); leds.push([x - 1.2, 1.36, z + .21, .05, 0x7dff7a, .3], [x - .1, 1.41, z + .21, .05, TH.red, .6]);
  }
  const crateG = new THREE.BoxGeometry(1, 1, 1);
  for (const [x, z, s] of [[-24, -7, 1.2], [-22.6, -7.4, .9], [24, -7, 1.1], [22.7, -6.6, .8]]) { B.add(crateG, crateM, x, s / 2, z, 0, rand(.4), 0, s, s, s, SB_CAST | SB_RECV); ao.push([x, z, s * 2.1, s * 2.1]); }
  // monitors: ONE code texture shared by all seven screens (each starts at its own scroll offset, baked into its UVs)
  const code = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#021018'; x.fillRect(0, 0, w, h); x.font = '18px monospace'; for (let y = 0; y < 30; y++) { x.fillStyle = ['#38e1ff', '#7dff7a', '#ffd23f', '#e8e1d4'][y % 4]; x.fillText(Array.from({ length: 24 }, () => '01{}[]<>=+;ABCDEF'[(Math.random() * 17) | 0]).join(''), 10, 20 + y * 17); } });
  code.wrapT = THREE.RepeatWrapping;
  const scr = [], frameM = std({ color: 0x20262e, roughness: .4, metalness: .6 }), frameG = new THREE.BoxGeometry(4.5, 2.9, .15);
  for (let i = -3; i <= 3; i++) {
    const p = new THREE.PlaneGeometry(4.2, 2.6).translate(i * 6, 6.5, -11.7), uv = p.attributes.uv, off = Math.random();
    for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) + off); scr.push(p);
    B.add(frameG, frameM, i * 6, 6.5, -11.8);
  }
  const screens = new THREE.Mesh(mergeGeos(scr), new THREE.MeshBasicMaterial({ map: code, toneMapped: false })); g.add(screens);
  // ROBO FEST neon over the bay (crimson + warm silver)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), new THREE.MeshBasicMaterial({ map: neonSign([['ROBO FEST 5.0', 'bold 150px Oswald, Impact, sans-serif', '#ff3a50', 120, 34], ['TEST BAY 05  ·  ROBOTICS CLUB', '600 38px Oswald, sans-serif', '#e8e1d4', 222, 12]]), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  sign.position.set(0, 8.7, -11.68); g.add(sign);
  // ceiling light strips (warm steel white)
  const stripG = new THREE.BoxGeometry(.3, .08, 18), stripM = stGlow(0xeef0f4);
  for (let i = -4; i <= 4; i++) B.add(stripG, stripM, i * 4, 12, -3);
  // industrial robot arms (animated)
  const orange = std({ color: 0xff7a1a, roughness: .35, metalness: .4 }), dark = std({ color: 0x2a2e34, roughness: .4, metalness: .7 }), tipM = stGlow(TH.red);
  const arms = [], baseG = new THREE.CylinderGeometry(.9, 1.1, .8, 24), knuckG = new THREE.SphereGeometry(.36, 14, 10), upG = new THREE.BoxGeometry(.5, 3, .5), foreG = new THREE.BoxGeometry(.4, 2.4, .4), tipG = new THREE.SphereGeometry(.18, 12, 8);
  for (const [x, z, ph] of [[-8, -9, 0], [8, -9, 2], [-14, -8, 4], [14, -8, 1]]) {
    const base = new THREE.Group(); base.position.set(x, 0, z); g.add(base);
    B.add(baseG, dark, x, .4, z, 0, 0, 0, 1, 1, 1, SB_CAST); ao.push([x, z, 3.4, 3.4]);
    const turn = new THREE.Group(); turn.position.y = .8; base.add(turn);
    const shoulder = new THREE.Group(); shoulder.position.y = .5; turn.add(shoulder);
    const up = new THREE.Mesh(upG, orange); up.position.y = 1.5; up.castShadow = true; shoulder.add(up);
    const elbow = new THREE.Group(); elbow.position.y = 3; shoulder.add(elbow);
    const fore = new THREE.Mesh(foreG, orange); fore.position.y = 1.2; fore.castShadow = true; elbow.add(fore);
    const tip = new THREE.Mesh(tipG, tipM); tip.position.y = 2.5; elbow.add(tip);
    for (const j of [shoulder, elbow]) j.add(new THREE.Mesh(knuckG, dark));
    arms.push({ turn, shoulder, elbow, ph });
  }
  // charging pods with idle robots (crimson field)
  const ringG = new THREE.TorusGeometry(1.4, .06, 8, 40), ringM = stGlow(TH.red), podM = stBeam(TH.red, .14), podG = new THREE.CylinderGeometry(1.4, 1.4, 4, 28, 1, true);
  for (const x of [-22, 22]) { const pod = new THREE.Mesh(podG, podM); pod.position.set(x, 2, -6); g.add(pod); B.add(ringG, ringM, x, .05, -6, Math.PI / 2); ao.push([x, -6, 3.6, 3.6]); }
  // observation gantry with engineers watching the test (they cheer big hits)
  { const steel = std({ color: 0x5a626c, roughness: .4, metalness: .85 }), y = 2.9;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(42, .16, 1.9), withSurface(std({ color: 0xffffff, metalness: .6 }), texMetalPlate([10, 1], 0x4a525c, 25), 1)); deck.position.set(0, y, -10.7); g.add(deck);
    const postG = new THREE.BoxGeometry(.28, y, .28);
    for (let x = -20; x <= 20; x += 8) { B.add(postG, steel, x, y / 2, -9.9, 0, 0, 0, 1, 1, 1, SB_CAST); ao.push([x, -9.9, .9, .9]); }
    rail(B, -21, 21, y + .08, -9.82, std({ color: 0xffb000, roughness: .5, metalness: .3 }));
    makeCrowd(g, { rows: [{ x0: -20, x1: 20, z: -10.35, y: y + .08, n: 28 }, { x0: -19, x1: 19, z: -11.1, y: y + .08, n: 22 }], colors: [0xd8dce2, 0xd8dce2, 0xcfd6de, 0xb8d040, 0xe0802a, 0x2a3850, 0x5a6470, 0x34588a] });
    const beacons = [];
    for (const x of [-20, 20]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, .3, 16), stGlow(TH.amber)); b.position.set(x, y + 1.35, -9.82); g.add(b); beacons.push(b); }
    sweepLights(g, { pos: [[-19.8, y + 1.35, -9.6], [19.8, y + 1.35, -9.6]], color: TH.amber, len: 7, r1: 1.6, op: .035, spread: 1.1, swayX: .1, tilt: -.6, speed: 2.4, pool: 1.6, poolOp: .14 });
    sweepLights(g, { pos: [[-12, 11.8, -6], [-4, 11.8, -6.5], [4, 11.8, -6.5], [12, 11.8, -6]], color: [0x9fe6ff, TH.silver], len: 14, r1: 1.5, op: .03, spread: .3, swayX: .1, tilt: -.2, speed: .5, pool: 1.7, poolOp: .16 });
    ARENA.fx.push((dt, t, hy) => { for (let i = 0; i < 2; i++) beacons[i].material.color.setHSL(.075, .9, .32 + .26 * Math.max(0, Math.sin(t * (6 + hy * 8) + i * 3))); });
  }
  B.flush(); stAO(g, ao, .5); stHalo(g, leds);
  stRing(g, 0x38e1ff);
  return { group: g, fog: new THREE.Fog(0x1a2632, 30, 140), hemi: [0xbfd8ff, 0x303840, .3], key: 0xf2f6ff, keyI: 2.2, rim: [0xe0505e, 0x38d8e8], rimI: 1.4, bloom: .45, exposure: 1.02, floor, reflect: .55,
    ambient: { kind: 'rise', color: 0x9fe6ff, rate: 10 },
    update(t) {
      for (const a of arms) { a.turn.rotation.y = Math.sin(t * .6 + a.ph) * 1.2; a.shoulder.rotation.z = -.5 + Math.sin(t * .9 + a.ph) * .35; a.elbow.rotation.z = 1.2 + Math.sin(t * 1.3 + a.ph) * .5; }
      tipM.color.setHSL(.985, .85, .42 + Math.sin(t * 6) * .14);
      code.offset.y = t * .1;
    } };
}

function earthTex() {
  const W = GFX.level === 'low' ? 512 : 1024, H = W / 2, key = 'earth' + W;
  if (TEXLAB[key]) return TEXLAB[key];
  const land = fbm(W, H, 4, 6, 61), clouds = fbm(W, H, 6, 5, 62, 1, 2), dry = fbm(W, H, 3, 4, 63);
  const deep = hexRGB(0x0a2a5c), shelf = hexRGB(0x1d5f9c), green = hexRGB(0x3a6a2e), desert = hexRGB(0xb09060), ice = hexRGB(0xf0f4f8);
  return (TEXLAB[key] = texFrom(W, H, (x, y, i) => {
    const lat = Math.abs(y / H - .5) * 2, l = land[i] - lat * .05;
    let c = l > .56 ? mixRGB(green, desert, clamp((dry[i] - .45) * 2.5 + (1 - lat) * .2, 0, 1)) : mixRGB(deep, shelf, clamp((l - .4) * 5, 0, 1));
    if (lat > .86) c = ice;
    const cl = clamp((clouds[i] - .52) * 3.5, 0, 1); return mixRGB(c, [255, 255, 255], cl * .85);
  }));
}
function buildSpaceStation() {
  const g = new THREE.Group(), low = GFX.level === 'low', B = stBatch(g), ao = [];
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...Array(low ? 1400 : 2400)].flatMap(() => { const a = rand(6.28), b = rand(-1, 1), r = 250; return [Math.cos(a) * Math.sqrt(1 - b * b) * r, b * r, Math.sin(a) * Math.sqrt(1 - b * b) * r]; }), 3)), new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: false, fog: false }));
  g.add(stars);
  // the planet carries its own sun (day/night terminator) in its shader: no extra scene light, so the shared light rig stays identical across arenas
  const earth = new THREE.Mesh(new THREE.SphereGeometry(60, low ? 48 : 72, low ? 32 : 48), new THREE.ShaderMaterial({ fog: false,
    uniforms: { map: { value: earthTex() }, sun: { value: new THREE.Vector3(-160, 78, 80).normalize() }, night: { value: new THREE.Color(0x05101e) } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D map; uniform vec3 sun, night; varying vec2 vUv; varying vec3 vN; void main(){ vec3 c = texture2D(map, vUv).rgb; float l = max(dot(normalize(vN), sun), 0.0); gl_FragColor = vec4(c * (l * 2.1 + .05) + night * .3, 1.0);' + String.fromCharCode(10) + '#include <tonemapping_fragment>' + String.fromCharCode(10) + '#include <colorspace_fragment>' + String.fromCharCode(10) + '}' }));
  earth.position.set(10, -38, -140); g.add(earth);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(62.5, 40, 24), new THREE.MeshBasicMaterial({ color: 0x5aa8ff, transparent: true, opacity: .18, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false })); atmo.position.copy(earth.position); g.add(atmo);
  const sunL = new THREE.Mesh(new THREE.CircleGeometry(5, 32), stGlow(0xfff4dd)); sunL.position.set(-120, 60, -230); g.add(sunL);
  const glow = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.strokeStyle = '#3ab0ff'; x.lineWidth = 3; x.strokeRect(3, 3, w - 6, h - 6); }, [30, 30]);
  const floor = stFloor(g, null, { metalness: .7, emissive: 0x2a8cff, emissiveMap: glow, emissiveIntensity: .35 }); withSurface(floor.material, texMetalPlate([30, 30], 0x3c444e, 24), 1);
  // the window frame: big ribs that frame the planet (one merged mesh)
  const hull = std({ color: 0xb8c0cc, roughness: .35, metalness: .8 }), ribG = new THREE.BoxGeometry(.8, 18, 1);
  for (const i of [-3.5, -2.5, -1.5, -.5, .5, 1.5, 2.5, 3.5]) B.add(ribG, hull, i * 9, 8, -14);
  B.add(new THREE.BoxGeometry(70, 1.2, 1.5), hull, 0, 16.5, -14);
  B.add(new THREE.BoxGeometry(70, 1.6, 2.2), hull, 0, .8, -14, 0, 0, 0, 1, 1, 1, SB_RECV);
  // sill light strip: station blue with crimson markers every 5 m
  const lightG = new THREE.BoxGeometry(1.2, .12, .1), blueM = stGlow(0x3ab0ff), redM = stGlow(TH.red);
  for (let i = -30; i <= 30; i += 2.5) B.add(lightG, i % 5 ? blueM : redM, i, 1.65, -12.85);
  // glass: a faint sheen over the window so it reads as a pane, not an opening (skipped on LOW)
  if (!low) {
    const sheen = canvasTex(512, 256, (x, w, h) => { x.clearRect(0, 0, w, h); for (const [a, b, o] of [[.08, .16, .10], [.22, .25, .06], [.58, .7, .08], [.76, .79, .05]]) { const gr = x.createLinearGradient(w * a, 0, w * b + h * .6, h); gr.addColorStop(0, 'rgba(180,215,255,0)'); gr.addColorStop(.5, `rgba(180,215,255,${o})`); gr.addColorStop(1, 'rgba(180,215,255,0)'); x.fillStyle = gr; x.beginPath(); x.moveTo(w * a, 0); x.lineTo(w * b, 0); x.lineTo(w * b - h * .5, h); x.lineTo(w * a - h * .5, h); x.fill(); } });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(70, 15), new THREE.MeshBasicMaterial({ map: sheen, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })); glass.position.set(0, 9, -13.55); g.add(glass);
  }
  // consoles with blinking lights (all 24 lights are one instanced draw)
  const conM = std({ color: 0x2a3038, roughness: .4, metalness: .6 }), conG = new THREE.BoxGeometry(3, 1.2, 1.2), bl = [];
  for (const x of [-16, -8, 8, 16]) { B.add(conG, conM, x, .6, -10.5, 0, 0, 0, 1, 1, 1, SB_CAST); ao.push([x, -10.5, 4, 2.2]); for (let i = 0; i < 6; i++) bl.push([x - 1.1 + i * .44, 1.24, -10.2, [0x3ab0ff, TH.red, 0x7dff7a][i % 3]]); }
  const blinks = new THREE.InstancedMesh(new THREE.BoxGeometry(.2, .08, .2), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), bl.length), _m = new THREE.Matrix4(), _c = new THREE.Color(), on = bl.map(() => true);
  bl.forEach(([x, y, z, c], i) => { blinks.setMatrixAt(i, _m.makeTranslation(x, y, z)); blinks.setColorAt(i, _c.set(c)); }); g.add(blinks);
  // floating crates / tools drifting in zero-g behind the glass (one instanced draw)
  const debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .6, .8), std({ color: 0xd8d8d8, roughness: .5, metalness: .5 }), 6), dP = [];
  for (let i = 0; i < 6; i++) dP.push(new THREE.Vector3(-30 + i * 12, 6 + rand(4), -40 - rand(20)));
  debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage); debris.frustumCulled = false; g.add(debris);
  const _dq = new THREE.Quaternion(), _de = new THREE.Euler(), _ds = new THREE.Vector3(1, 1, 1), _dv = new THREE.Vector3();
  // crew watching from the observation window
  makeCrowd(g, { rows: [{ x0: -26, x1: 26, z: -12.35, n: 30 }, { x0: -22, x1: 22, z: -11.65, n: 14 }], colors: [0xd86a24, 0xd86a24, 0xc8ccd2, 0x2e4e86, 0x2a7070, 0x3a3f48], pants: 0x2a2e36, skip: (x, z) => z > -11.9 && [-16, -8, 8, 16].some(c => Math.abs(x - c) < 1.8) });
  // parallax: nebula band far away, a distant orbital station closer in
  parallaxCard(g, { tex: canvasTex(1024, 512, (x, w, h) => { for (let i = 0; i < 70; i++) { const gx = rand(w), gy = h * .5 + rand(-.25, .25) * h * (1 - Math.abs(gx / w - .5)), r = rand(40, 160), gr = x.createRadialGradient(gx, gy, 0, gx, gy, r); const c = pick(['120,60,200', '40,120,255', '215,38,61', '60,200,255']); gr.addColorStop(0, `rgba(${c},.10)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); } }), w: 520, h: 260, x: -40, y: 70, z: -235, k: .9, add: true, opacity: .9 });
  parallaxCard(g, { tex: canvasTex(1024, 256, (x, w, h) => { x.fillStyle = '#1a2230'; x.fillRect(80, 118, 860, 18); for (let i = 0; i < 6; i++) { x.fillRect(120 + i * 140, 60, 60, 136); x.fillStyle = '#2a3a5a'; x.fillRect(100 + i * 140, 40, 100, 24); x.fillRect(100 + i * 140, 190, 100, 24); x.fillStyle = '#1a2230'; } x.beginPath(); x.arc(512, 127, 48, 0, 7); x.fill(); x.fillStyle = '#ffd890'; for (let i = 0; i < 18; i++) x.fillRect(rand(100, 920), rand(110, 140), 4, 3); x.fillStyle = '#ff3a50'; x.fillRect(86, 124, 5, 5); x.fillRect(934, 124, 5, 5); }), w: 60, h: 15, x: -35, y: 24, z: -95, k: .55, drift: .4, opacity: .95 });
  sweepLights(g, { pos: [[-10, 15.5, -8], [0, 15.5, -8.5], [10, 15.5, -8]], color: [0x3ab0ff, 0xbfe6ff], len: 18, r1: 1.8, op: .028, spread: .3, swayX: .1, tilt: -.25, speed: .45, pool: 2, poolOp: .16 });
  B.flush(); stAO(g, ao, .45);
  stHalo(g, [...[-30, -15, 0, 15, 30].map(x => [x, 1.7, -12.75, .22, TH.red, .15]), [-120, 60, -229, 40, 0xfff0d8, 0]]);
  stRing(g, 0x3ab0ff);
  return { group: g, fog: new THREE.Fog(0x0a1424, 40, 260), bg: new THREE.Color(0x000006), hemi: [0x9ac8ff, 0x101828, .45], key: 0xfff4e0, keyI: 2.7, rim: [0xe0506a, 0x3ab0ff], rimI: 1.5, bloom: .55, exposure: .95, floor, reflect: .7,
    ambient: { kind: 'drift', color: 0x9ad8ff, rate: 6 },
    update(t) {
      earth.rotation.y = t * .02;
      let dirty = false; for (let i = 0; i < bl.length; i++) { const v = Math.sin(t * (2 + i % 4) + i) > -.3; if (v !== on[i]) { on[i] = v; const b = bl[i]; blinks.setMatrixAt(i, v ? _m.makeTranslation(b[0], b[1], b[2]) : _m.makeScale(0, 0, 0)); dirty = true; } }
      if (dirty) blinks.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 6; i++) { const p = dP[i]; p.y += Math.sin(t * .5 + i) * .003; _dq.setFromEuler(_de.set(t * .2 + i, t * .13 + i, 0)); debris.setMatrixAt(i, _m.compose(_dv.copy(p), _dq, _ds)); }
      debris.instanceMatrix.needsUpdate = true;
    } };
}

// palm frond: tapered, folded along the rib and drooping toward the tip, with a darker base (vertex colours)
function frondGeo() {
  const geo = new THREE.PlaneGeometry(.75, 3.4, 2, 8); geo.translate(0, 1.7, 0);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), a = new THREE.Color(0x2c5a1e), b = new THREE.Color(0x5a9a34), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), u = y / 3.4, w = Math.sin(Math.min(1, u * 1.3 + .08) * Math.PI) * (1 - u * .35);
    p.setXYZ(i, x * w, y, -u * u * 1.5 + Math.abs(x * w) * .45);
    c.copy(a).lerp(b, Math.min(1, u * 1.4)); col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals(); return geo;
}
function buildSiliconValley() {
  const g = new THREE.Group(), low = GFX.level === 'low', B = stBatch(g), ao = [];
  g.add(skyDome({ top: 0x2a5aa8, horizon: 0xffcf9a, ground: 0x5a6048, cloud: 0xfff4e8, cloudShade: 0x9aa0b4, sun: 0xffe6b0, sunAz: .82, sunEl: .44, sunSize: 26, cover: .42, seed: 14 }));
  const floor = stFloor(g, null, {}); withSurface(floor.material, texPavers([30, 30], 0xbaa98a), 1.2);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(160, 60), withSurface(std({ color: 0xffffff }), texGrass([40, 15]), 1.5)); grass.rotation.x = -Math.PI / 2; grass.position.set(0, .005, -45); grass.receiveShadow = true; g.add(grass);
  // glass office buildings (window grids)
  for (const [x, z, w, h, d] of [[-40, -70, 14, 22, 10], [-16, -85, 18, 30, 12], [14, -80, 16, 26, 12], [40, -68, 12, 18, 10], [0, -110, 26, 40, 14]]) {
    const T = texGlassTower(51 + w);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std({ map: T.map, roughnessMap: T.roughnessMap, roughness: 1, color: 0xd8e6f4, metalness: .8, emissive: 0xffffff, emissiveMap: T.emissiveMap, emissiveIntensity: .35, envMapIntensity: 1.1 }));
    m.position.set(x, h / 2, z); g.add(m);
  }
  // hills (one merged mesh)
  const hillG = new THREE.SphereGeometry(40, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), hillM = std({ color: 0x6a7a4a, roughness: 1 });
  for (let i = 0; i < 7; i++) B.add(hillG, hillM, -120 + i * 40, 0, -150 - (i % 2) * 20, 0, 0, 0, 1.6, .35, 1);
  // palm trees: trunks merged, each crown one mesh (8 shaped fronds) that sways
  const trunkM = withSurface(std({ color: 0xffffff }), surface('palmbark', 128, 256, [1, 3], (x, y, i) => { const ring = Math.pow(Math.abs(Math.sin(y * .25)), 6); return [mulRGB(hexRGB(0x8a6a4a), .75 + (1 - ring) * .3 - ((x * 7 + y * 3) % 11) / 60), 1 - ring, .9]; }, 3), 1.5);
  const leafM = std({ color: 0xffffff, vertexColors: true, roughness: .75, side: THREE.DoubleSide }), frond = frondGeo(), trunkG = new THREE.CylinderGeometry(.18, .3, 7, 10), palms = [], m4 = new THREE.Matrix4(), eu = new THREE.Euler();
  for (const [x, z] of [[-11, -7], [11, -7], [-18, -12], [18, -12], [-6, -14], [6, -14]]) {
    B.add(trunkG, trunkM, x, 3.5, z, 0, 0, .06, 1, 1, 1, SB_CAST); ao.push([x, z, 1.6, 1.6]);
    const parts = []; for (let i = 0; i < 8; i++) parts.push(frond.clone().applyMatrix4(m4.makeRotationFromEuler(eu.set(.95 + (i % 2) * .25, i / 8 * Math.PI * 2 + rand(-.12, .12), 0, 'YXZ'))));
    const crown = new THREE.Mesh(mergeGeos(parts), leafM); crown.position.set(x + .2, 7, z); crown.castShadow = true; g.add(crown); palms.push(crown);
  }
  frond.dispose();
  // delivery drones circling (body + rotors merged per drone)
  const drones = [], droneM = std({ color: 0xeeeeee, roughness: .3 }), rotorM = stBeam(0xffffff, .35), rotorG = [];
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) rotorG.push(new THREE.CylinderGeometry(.22, .22, .02, 12).translate(a * .4, .1, b * .4));
  const rotorsG = mergeGeos(rotorG), droneG = new THREE.BoxGeometry(.6, .15, .6), ledG = new THREE.SphereGeometry(.06, 8, 6), ledM = [stGlow(TH.red), stGlow(0x30ff60)];
  for (let i = 0; i < 4; i++) { const d = new THREE.Group(); d.add(new THREE.Mesh(droneG, droneM)); d.add(new THREE.Mesh(rotorsG, rotorM)); const led = new THREE.Mesh(ledG, ledM[i % 2 ? 0 : 1]); led.position.y = -.1; d.add(led); g.add(d); drones.push(d); }
  // café tables: umbrellas in P1 red (left) and P2 teal (right)
  const topM = std({ color: 0xffffff, roughness: .4 }), legM = std({ color: 0x333333 }), umM = [TH.p1, TH.p2].map(c => std({ color: c, roughness: .7, side: THREE.DoubleSide }));
  for (const x of [-24, -20, 20, 24]) { B.add(new THREE.CylinderGeometry(.6, .6, .05, 20), topM, x, .75, -9, 0, 0, 0, 1, 1, 1, SB_CAST); B.add(new THREE.CylinderGeometry(.05, .05, .75, 8), legM, x, .37, -9); B.add(new THREE.ConeGeometry(1.4, .6, 12), umM[x < 0 ? 0 : 1], x, 2.6, -9, 0, 0, 0, 1, 1, 1, SB_CAST); ao.push([x, -9, 2.4, 2.4]); }
  // spectators on the lawn behind a rope line
  { const post = std({ color: 0xc8a050, roughness: .3, metalness: 1 }), rope = std({ color: 0x8a1a24, roughness: .7 }), postG = new THREE.CylinderGeometry(.05, .07, 1, 10);
    for (let x = -18; x <= 18; x += 3) B.add(postG, post, x, .5, -8.4);
    B.add(new THREE.CylinderGeometry(.025, .025, 36, 6), rope, 0, .9, -8.4, 0, 0, Math.PI / 2);
    makeCrowd(g, { rows: [{ x0: -17, x1: 17, z: -9.1, n: 24 }, { x0: -18, x1: 18, z: -9.9, n: 24 }, { x0: -16, x1: 16, z: -10.7, n: 20 }], colors: [0x2a2a2e, 0x3a5a9a, 0xa83a3a, 0xd8d8d4, 0x4a6a3a, 0xc89030, 0x5a4a7a, 0x2a6a74, 0xb06a88, 0x6a6a6a], skip: (x, z) => Math.abs(Math.abs(x) - 11) < .9 && z > -9.6 });
    // festival light poles with warm spots, and a string of bulbs sagging between them
    const poleM = std({ color: 0x2a2a2e, roughness: .4, metalness: .8 }), poleG = new THREE.CylinderGeometry(.12, .16, 9, 10);
    for (const x of [-21, 21]) { B.add(poleG, poleM, x, 4.5, -7, 0, 0, 0, 1, 1, 1, SB_CAST); ao.push([x, -7, 1.2, 1.2]); }
    sweepLights(g, { pos: [[-21, 9, -6.8], [21, 9, -6.8]], color: 0xfff0d0, len: 12, r1: 1.8, op: .025, spread: .25, swayX: .1, tilt: -.3, speed: .4, pool: 2, poolOp: .12 });
    const sag = x => 8.3 - 2.9 * (1 - (x / 21) * (x / 21)), bulbs = [], cols = [TH.amber, TH.silver, TH.amber, TH.red];
    for (let i = 1; i < 32; i++) { const x = -21 + i * 42 / 32; bulbs.push([x, sag(x) - .12, -7, .34, cols[i % 4], .12]); }
    if (!low) { const pts = []; for (let i = 0; i <= 48; i++) { const x = -21 + i * 42 / 48; pts.push(new THREE.Vector3(x, sag(x), -7)); } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .012, 4), legM)); }
    stHalo(g, bulbs);
    // parallax: far blue mountains, a nearer green ridge with trees
    parallaxCard(g, { tex: ridgeTex(['rgba(150,160,190,.85)', 'rgba(120,135,165,.9)'], 71, { base: .5, amp: .5 }), w: 640, h: 90, x: 0, y: 26, z: -215, k: .85, opacity: .95 });
    parallaxCard(g, { tex: ridgeTex(['rgba(90,110,80,1)', 'rgba(60,80,52,1)'], 72, { base: .62, amp: .4, trees: true }), w: 420, h: 50, x: 0, y: 12, z: -150, k: .62 });
  }
  B.flush(); stAO(g, ao, .38);
  stRing(g, 0xffb040);
  return { group: g, fog: new THREE.Fog(0xd8c0a0, 40, 220), hemi: [0xbfd8ff, 0x5a4a30, .7], key: 0xffe2b8, keyI: 2.8, rim: [0xffb070, 0x6ac0d0], rimI: 1.0, bloom: .3, exposure: .95, floor,
    ambient: { kind: 'drift', color: 0xfff0c0, rate: 8 },
    update(t) {
      for (let i = 0; i < palms.length; i++) { const c = palms[i]; c.rotation.z = Math.sin(t * 1.1 + i) * .05; c.rotation.x = Math.sin(t * .8 + i * 2) * .04; }
      for (let i = 0; i < 4; i++) { const d = drones[i], a = t * (.25 + i * .05) + i * 1.6, r = 14 + i * 3; d.position.set(Math.cos(a) * r, 6 + i * 1.5 + Math.sin(t * 2 + i) * .3, -18 + Math.sin(a) * 6); d.rotation.y = -a; }
    } };
}

function buildAncientLibrary() {
  const g = new THREE.Group(), low = GFX.level === 'low', B = stBatch(g), ao = [];
  g.add(gradientSky([[0, '#140c08'], [.5, '#2a1a10'], [1, '#0a0604']]));
  const floor = stFloor(g, null, { metalness: .05 }); withSurface(floor.material, texPlanks([20, 20], 0x6a4428), .45);
  // crimson reading-room rug with amber trim
  const rug = canvasTex(512, 256, (x, w, h) => { x.fillStyle = '#5a1420'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c9924a'; x.lineWidth = 8; x.strokeRect(14, 14, w - 28, h - 28); x.lineWidth = 3; x.strokeRect(34, 34, w - 68, h - 68); x.strokeStyle = 'rgba(201,146,74,.6)'; x.lineWidth = 3; for (let i = 0; i < 5; i++) { x.beginPath(); x.ellipse(w / 2, h / 2, 40 + i * 30, 18 + i * 14, 0, 0, 7); x.stroke(); } for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(0,0,0,${rand(.05, .15)})`; x.fillRect(rand(w), rand(h), 2, 2); } /* worn woven pattern */ });
  const rugM = new THREE.Mesh(new THREE.PlaneGeometry(16, 5), std({ map: rug, roughness: .95 })); rugM.rotation.x = -Math.PI / 2; rugM.position.y = .01; rugM.receiveShadow = true; g.add(rugM);
  // towering bookshelves: every shelf is merged into two meshes (book faces, wood faces)
  const books = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#2a160a'; x.fillRect(0, 0, w, h); for (let r = 0; r < 6; r++) { let cx = 6; while (cx < w - 10) { const bw = 8 + rand(14), bh = 60 + rand(20); x.fillStyle = `hsl(${[0, 8, 18, 28, 35, 140, 210, 352][(Math.random() * 8) | 0]},${18 + rand(30)}%,${12 + rand(18)}%)`; /* leather & cloth bindings */ x.fillRect(cx, r * 85 + 85 - bh - 4, bw, bh); x.fillStyle = 'rgba(230,190,90,.6)'; x.fillRect(cx + 1, r * 85 + 85 - bh + 8, bw - 2, 2); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(cx + bw - 1, r * 85 + 85 - bh - 4, 1, bh); cx += bw + 1; } const sh = x.createLinearGradient(0, r * 85, 0, r * 85 + 85); sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(.35, 'rgba(0,0,0,0)'); x.fillStyle = sh; x.fillRect(0, r * 85, w, 85); /* baked shadow under each shelf board */ x.fillStyle = '#4a2a14'; x.fillRect(0, r * 85 + 81, w, 6); } }, [1, 1]);
  const shelfM = std({ map: books, roughness: .8 }), woodM = std({ color: 0x3a2010, roughness: .6 });
  const back = new THREE.BoxGeometry(5.6, 11, 1.2), side = new THREE.BoxGeometry(1.2, 11, 5.6);
  const backBooks = geoGroups(back, i => i === 4), backWood = geoGroups(back, i => i !== 4), sideBooks = geoGroups(side, i => i < 2), sideWood = geoGroups(side, i => i >= 2);
  for (let i = -4; i <= 4; i++) { B.add(backBooks, shelfM, i * 6, 5.5, -11, 0, 0, 0, 1, 1, 1, SB_CAST | SB_RECV); B.add(backWood, woodM, i * 6, 5.5, -11, 0, 0, 0, 1, 1, 1, SB_CAST); ao.push([i * 6, -10.2, 6.4, 1.8]); }
  for (const x of [-27, 27]) for (let k = 0; k < 3; k++) { B.add(sideBooks, shelfM, x, 5.5, -7 + k * 6); B.add(sideWood, woodM, x, 5.5, -7 + k * 6); ao.push([x - Math.sign(x) * .9, -7 + k * 6, 1.8, 6.2]); }
  // gallery balcony + arched windows above with light shafts
  B.add(new THREE.BoxGeometry(56, .5, 3), woodM, 0, 11.2, -10.6);
  B.add(new THREE.BoxGeometry(60, 12, .5), std({ color: 0x4a3a2a, roughness: .9 }), 0, 17, -12);
  const shafts = [], winM = stGlow(0xffe8b0), winG = new THREE.PlaneGeometry(3, 6), archG = new THREE.CircleGeometry(1.5, 24, 0, Math.PI), shaftG = new THREE.PlaneGeometry(3.2, 26);
  for (let i = -2; i <= 2; i++) {
    B.add(winG, winM, i * 11, 17, -11.7); B.add(archG, winM, i * 11, 20, -11.7);
    const shaft = new THREE.Mesh(shaftG, stBeam(0xffd890, .07)); shaft.position.set(i * 11 + 4, 9, -4); shaft.rotation.set(-.55, 0, .35); g.add(shaft); shafts.push(shaft);
  }
  // chandeliers: brass ring + chain merged, 16 candles merged, 16 flames in one instanced draw, candle glow halos
  const brass = std({ color: 0xc8a050, roughness: .3, metalness: 1 }), chainM = std({ color: 0x8a7040, metalness: 1, roughness: .4 }), waxM = std({ color: 0xf0e8d0 });
  const ringG = new THREE.TorusGeometry(1.2, .06, 8, 32), chainG = new THREE.CylinderGeometry(.03, .03, 4, 6), candleG = new THREE.CylinderGeometry(.05, .05, .3, 8), fl = [], halos = [];
  for (const x of [-9, 9]) {
    B.add(ringG, brass, x, 9, -3, Math.PI / 2); B.add(chainG, chainM, x, 11, -3);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, cx = x + Math.cos(a) * 1.2, cz = -3 + Math.sin(a) * 1.2; B.add(candleG, waxM, cx, 9.15, cz); fl.push([cx, 9.38, cz]); halos.push([cx, 9.42, cz, .55, 0xffa848, .8]); }
  }
  const flames = new THREE.InstancedMesh(new THREE.SphereGeometry(.06, 8, 6), stGlow(0xffb040), fl.length); flames.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(flames);
  const _fm = new THREE.Matrix4(), _fq = new THREE.Quaternion(), _fs = new THREE.Vector3(), _fp = new THREE.Vector3();
  // globe + telescope + reading desk
  const globe = new THREE.Mesh(new THREE.SphereGeometry(.7, 32, 20), std({ map: earthTex(), roughness: .5 })); globe.position.set(-14, 1.9, -6); g.add(globe);
  B.add(new THREE.CylinderGeometry(.08, .4, 1.2, 12), woodM, -14, .6, -6, 0, 0, 0, 1, 1, 1, SB_CAST); ao.push([-14, -6, 1.6, 1.6]);
  B.add(new THREE.CylinderGeometry(.12, .2, 2.4, 16), brass, 14, 2, -6, 0, 0, .9);
  B.add(new THREE.BoxGeometry(3, .2, 1.4), woodM, 18, 1, -8, 0, 0, 0, 1, 1, 1, SB_CAST); ao.push([18, -8, 3.6, 2]);
  // scholars gathered in front of the stacks
  makeCrowd(g, { rows: [{ x0: -12, x1: 12, z: -9.3, n: 16 }, { x0: -13, x1: 13, z: -9.95, n: 16 }], colors: [0x3a2418, 0x5a1420, 0x1a2238, 0x2a2a2a, 0x5a4a30, 0x6a5a40, 0x2a3a2a], robes: true });
  sweepLights(g, { pos: [[-7, 10.9, -8.8], [7, 10.9, -8.8], [0, 10.9, -8.8]], color: 0xffc870, len: 13, r1: 1.8, op: .03, spread: .3, swayX: .1, tilt: -.25, speed: .3, pool: 2, poolOp: .16 });
  B.flush(); stAO(g, ao, .55); stHalo(g, halos);
  stRing(g, TH.amber);
  return { group: g, point: { color: 0xffa040, i: 30, d: 24, pos: [0, 8.6, -3] }, fog: new THREE.Fog(0x2a1a10, 18, 90), hemi: [0xffd8a0, 0x3a2414, .6], key: 0xffd8a0, keyI: 2.4, rim: [0xffb040, 0x6a8cff], rimI: 1.2, bloom: .5, exposure: 1.1, floor, reflect: .4,
    ambient: { kind: 'drift', color: 0xffd890, rate: 9 },
    update(t) {
      for (let i = 0; i < fl.length; i++) { const s = .8 + Math.sin(t * 13 + i * 2.3) * .15 + Math.sin(t * 29 + i) * .08, p = fl[i]; flames.setMatrixAt(i, _fm.compose(_fp.set(p[0], p[1], p[2]), _fq, _fs.set(s, 1.8 * s, s))); }
      flames.instanceMatrix.needsUpdate = true;
      stagePt.intensity = 30 + Math.sin(t * 11) * 3 + Math.sin(t * 23) * 2; // chandelier candle flicker
      for (let i = 0; i < shafts.length; i++) shafts[i].material.opacity = .06 + Math.sin(t * .4 + i) * .02;
      globe.rotation.y = t * .3;
    } };
}

STAGES.unshift(
  { name: 'ROBOTICS LAB', song: 0, build: buildRoboticsLab },
  { name: 'SPACE STATION', song: 3, build: buildSpaceStation },
  { name: 'SILICON VALLEY', song: 1, build: buildSiliconValley },
  { name: 'ANCIENT LIBRARY', song: 2, build: buildAncientLibrary },
);

