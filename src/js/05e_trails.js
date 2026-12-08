// ===== 05e_trails.js =====
// ---------- motion trails on kicks / spins + named-finisher flash ----------
// One pooled additive ribbon per fighter (fixed ring buffer, no per-frame allocation), plus a pooled
// light-streak burst and a ground shock ring for named combo finishers. All four meshes share ONE
// RawShaderMaterial program (raw, so its cache key doesn't depend on the render target), compiled at load.
const Trails = (() => {
  const SUB = 3, MAXS = 12 * SUB; // ring slots: 12 limb positions, each preceded by 2 Catmull-Rom in-betweens
  const STEP = 1 / 75;      // commit at most ~75 Hz so trail length doesn't scale with an unlocked fps
  const VS = `precision highp float;
uniform mat4 modelViewMatrix; uniform mat4 projectionMatrix; uniform float uMode; uniform float uT; uniform float uScale; uniform float uRot;
attribute vec3 position; attribute vec2 aUV; varying vec2 vUV; varying float vF;
void main(){
  vUV = aUV; vF = 1.0;
  if (uMode < .5) { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); return; }
  float t = clamp(uT, 0.0, 1.0), e = 1.0 - (1.0 - t) * (1.0 - t) * (1.0 - t);
  if (uMode < 1.5) {
    float r0 = .1 + e * 1.15 * position.y, r1 = r0 + (.3 + .95 * position.y) * (1.0 - t * .75);
    float r = mix(r0, r1, aUV.x), w = .045 * (1.0 - aUV.x) * (1.0 - t * .6) * (.5 + position.y), a = position.x + uRot;
    vec2 d = vec2(cos(a), sin(a)); vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mv.xy += (d * r + vec2(-d.y, d.x) * w * aUV.y) * uScale;
    vF = (1.0 - t) * (1.0 - t); gl_Position = projectionMatrix * mv; return;
  }
  float R = uScale * (.12 + e), th = uScale * (.08 + .22 * (1.0 - t));
  vF = pow(1.0 - t, 1.4);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * (R + aUV.y * th * .5), 0.0, 1.0);
}`;
  const FS = `precision highp float;
uniform vec3 uColor; uniform float uMode; uniform float uGain; uniform float uOut; varying vec2 vUV; varying float vF;
void main(){
  float a;
  if (uMode < .5) { float edge = 1.0 - vUV.y; a = vUV.x * (.15 + .85 * edge * edge); }
  else if (uMode < 1.5) { a = vF * (1.0 - vUV.x * .75) * (1.0 - abs(vUV.y)); }
  else { float k = 1.0 - abs(vUV.y); a = vF * k * k; }
  vec3 c = (uColor + vec3(a * a * .9)) * a * uGain;
  if (uOut > .5) c = pow(c, vec3(.4545));
  gl_FragColor = vec4(c, 1.0);
}`;
  const mkMat = (mode, gain, depthTest = true) => new THREE.RawShaderMaterial({
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, depthTest, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uMode: { value: mode }, uT: { value: 0 }, uScale: { value: 1 }, uRot: { value: 0 }, uColor: { value: new THREE.Color(1, 1, 1) }, uGain: { value: gain }, uOut: { value: 0 } },
  });
  const mkMesh = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.visible = false; m.matrixAutoUpdate = true; scene.add(m); return m; };
  const outSRGB = () => (GFX.level === 'high' || GFX.level === 'ultra') ? 0 : 1; // composer path stays linear; direct path writes to the canvas
  const setAccent = (col, hex) => { col.set(hex ?? 0xffffff); const mx = Math.max(col.r, col.g, col.b, .05); col.multiplyScalar(1 / mx); }; // dark accents still glow

  // --- per-fighter ribbons (pooled by fighter index, survive respawns) ---
  const idx = []; for (let k = 0; k < MAXS - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const pool = [0, 1].map(() => {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(MAXS * 2 * 3), uv = new Float32Array(MAXS * 2 * 2);
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aUV', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(idx);
    const mat = mkMat(0, 1.55);
    return { mesh: mkMesh(g, mat, 3), mat, pos, uv, tip: new Float32Array(MAXS * 3), base: new Float32Array(MAXS * 3), inten: new Float32Array(MAXS), h: 0, n: 0, acc: 0, idle: 0, limb: null, stamp: 0 };
  });

  // --- finisher: light streaks (view-facing burst) + ground shock ring ---
  const K = 14, sg = new THREE.BufferGeometry(), sp = new Float32Array(K * 4 * 3), su = new Float32Array(K * 4 * 2), si = [];
  for (let i = 0; i < K; i++) {
    const ang = i / K * Math.PI * 2 + (Math.random() - .5) * .35, len = .45 + Math.random() * .55;
    for (let v = 0; v < 4; v++) { sp.set([ang, len, 0], (i * 4 + v) * 3); su.set([v >> 1, (v & 1) ? 1 : -1], (i * 4 + v) * 2); }
    const b = i * 4; si.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aUV', new THREE.BufferAttribute(su, 2)); sg.setIndex(si);
  const streak = { mesh: mkMesh(sg, mkMat(1, 2.6, false), 11), t: 1, life: .4 };
  const SEG = 64, rg = new THREE.BufferGeometry(), rp = new Float32Array(SEG * 2 * 3), ru = new Float32Array(SEG * 2 * 2), ri = [];
  for (let i = 0; i < SEG; i++) {
    const a = i / SEG * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    rp.set([c, s, 0, c, s, 0], i * 6); ru.set([0, -1, 0, 1], i * 4);
    const p = i * 2, q = ((i + 1) % SEG) * 2; ri.push(p, p + 1, q, p + 1, q + 1, q);
  }
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('aUV', new THREE.BufferAttribute(ru, 2)); rg.setIndex(ri);
  const shock = { mesh: mkMesh(rg, mkMat(2, 1.7), 3), t: 1, life: .5 }; shock.mesh.rotation.x = -Math.PI / 2;

  // warm the single shared program now, so the first trail / finisher never hitches on a shader compile
  try { for (const m of [pool[0].mesh, pool[1].mesh, streak.mesh, shock.mesh]) renderer.compile(m, camera); } catch (e) { }

  const bursts = [streak, shock];
  const _tip = new THREE.Vector3(), _base = new THREE.Vector3();
  let tick = 0;

  // the hit whose limb should streak right now: kicks, and any hit of a spin/roll/flip or big-whoosh move
  function activeHit(m, mf) {
    const rot = m.spin || m.roll || m.flip, big = !!rot || (m.whoosh || 0) >= 1.3, H = m.hits;
    for (let i = 0; i < H.length; i++) {
      const h = H[i]; if (mf > h.f1 + 2) continue;
      const L = h.limb; if (!L) return null;
      const c0 = L.charCodeAt(0), kick = c0 === 102 || (c0 === 107 && L.charCodeAt(1) === 110); // ft* / kn*
      if (!big && !kick) return null;
      return mf >= (rot ? Math.min(h.f0 - 3, rot[0]) : h.f0 - 3) ? h : null;
    }
    return null;
  }
  function push(R, tx, ty, tz, bx, by, bz, it) {
    const s = R.h = (R.h + 1) % MAXS, o = s * 3;
    R.tip[o] = tx; R.tip[o + 1] = ty; R.tip[o + 2] = tz; R.base[o] = bx; R.base[o + 1] = by; R.base[o + 2] = bz; R.inten[s] = it;
    if (R.n < MAXS) R.n++;
  }
  // Catmull-Rom in-betweens from the newest stored sample p1 to the new sample p0 (p2 = the one before p1,
  // the far tangent extrapolated as p3 = 2*p0 - p1); weights precomputed for t = 1/3, 2/3
  const CW = []; for (let k = 1; k < SUB; k++) { const t = k / SUB, t2 = t * t, t3 = t2 * t; CW.push(.5 * (-t + 2 * t2 - t3), .5 * (2 - 4 * t2 + 2 * t3), .5 * (t + 2 * t2 - t3)); }
  function sample(R, tx, ty, tz, bx, by, bz, it) {
    if (R.n >= 1) {
      const T = R.tip, B = R.base, o1 = R.h * 3, o2 = (R.n > SUB ? (R.h - SUB + MAXS) % MAXS : R.h) * 3, i1 = R.inten[R.h]; // p2 = previous real limb position
      for (let k = 0; k < CW.length; k += 3) {
        const a = CW[k], b = CW[k + 1], c = CW[k + 2], t = (k / 3 + 1) / SUB;
        push(R, a * T[o2] + b * T[o1] + c * tx, a * T[o2 + 1] + b * T[o1 + 1] + c * ty, a * T[o2 + 2] + b * T[o1 + 2] + c * tz,
          a * B[o2] + b * B[o1] + c * bx, a * B[o2 + 1] + b * B[o1 + 1] + c * by, a * B[o2 + 2] + b * B[o1 + 2] + c * bz, i1 + (it - i1) * t);
      }
    }
    push(R, tx, ty, tz, bx, by, bz, it);
  }
  function writeMesh(R) {
    const cap = GFX.level === 'low' ? MAXS >> 1 : MAXS, n = Math.min(R.n, cap);
    if (n < 2) { R.mesh.visible = false; return; }
    const P = R.pos, U = R.uv, T = R.tip, B = R.base;
    for (let k = 0; k < n; k++) {
      const s = (R.h - k + MAXS) % MAXS, o = s * 3, age = k / (cap - 1), fade = Math.pow(1 - age, 1.5) * R.inten[s], w = 1 - .8 * age;
      const v = k * 6, u = k * 4, tx = T[o], ty = T[o + 1], tz = T[o + 2];
      P[v] = tx; P[v + 1] = ty; P[v + 2] = tz;
      P[v + 3] = tx + (B[o] - tx) * w; P[v + 4] = ty + (B[o + 1] - ty) * w; P[v + 5] = tz + (B[o + 2] - tz) * w;
      U[u] = fade; U[u + 1] = 0; U[u + 2] = fade; U[u + 3] = 1;
    }
    const g = R.mesh.geometry; g.attributes.position.needsUpdate = true; g.attributes.aUV.needsUpdate = true;
    g.setDrawRange(0, (n - 1) * 6); R.mesh.visible = true;
  }

  return {
    // called from Fighter.animate() after the rig's world matrices are final; m = the move being animated (or null)
    update(f, m, dt) {
      const R = pool[f.idx & 1]; if (!R) return;
      R.stamp = tick;
      const h = m && m.hits && !GFX.calm ? activeHit(m, f.mf) : null, joint = h && f.h.j[h.limb];
      if (h && !joint) return;
      if (h && h.limb !== R.limb) { R.n = 0; R.acc = STEP; R.limb = h.limb; setAccent(R.mat.uniforms.uColor.value, f.c.accent); R.mat.uniforms.uOut.value = outSRGB(); }
      if (!h && R.n === 0) { if (R.mesh.visible) R.mesh.visible = false; return; }
      if (dt <= 0) return; // hit-stop / pause: the trail holds in place
      R.acc += dt; if (R.acc < STEP) return; R.acc = Math.min(R.acc - STEP, STEP);
      const limb = h ? h.limb : R.limb, j = f.h.j[limb]; if (!j) { R.n = 0; R.mesh.visible = false; return; }
      f.limbPoint(limb, _tip);
      if (h) {
        R.idle = 0; const par = LIMB_PARENT[limb];
        if (par && f.h.j[par]) _base.setFromMatrixPosition(f.h.j[par].matrixWorld).lerp(_tip, .45); else _base.set(_tip.x, _tip.y - .22, _tip.z);
        sample(R, _tip.x, _tip.y, _tip.z, _base.x, _base.y, _base.z, 1);
      } else { // active window over: keep following the limb at zero width/alpha so the tail retracts smoothly
        if (++R.idle > (GFX.level === 'low' ? 6 : 12)) { R.n = 0; R.limb = null; R.mesh.visible = false; return; }
        sample(R, _tip.x, _tip.y, _tip.z, _tip.x, _tip.y, _tip.z, 0);
      }
      writeMesh(R);
    },
    reset(f) {
      const R = pool[f.idx & 1]; if (!R) return;
      R.n = 0; R.acc = 0; R.idle = 0; R.limb = null; R.mesh.visible = false; setAccent(R.mat.uniforms.uColor.value, f.c && f.c.accent);
    },
    // named combo finisher landed: light streaks at the impact + a shock ring along the floor, in the attacker's accent
    finisher(point, color, def) {
      const calm = GFX.calm, out = outSRGB();
      if (!calm) {
        const u = streak.mesh.material.uniforms; setAccent(u.uColor.value, color); u.uOut.value = out; u.uRot.value = Math.random() * 6.283; u.uScale.value = 1.15; u.uT.value = 0;
        streak.mesh.position.set(point.x, point.y, point.z + .2); streak.t = 0; streak.mesh.visible = true;
      }
      const v = shock.mesh.material.uniforms; setAccent(v.uColor.value, color); v.uOut.value = out; v.uGain.value = calm ? .6 : 1.7; v.uScale.value = 2.6; v.uT.value = 0;
      shock.mesh.position.set(def ? def.x : point.x, .03, def ? def.z || 0 : point.z); shock.t = 0; shock.mesh.visible = true;
      if (typeof PostFX !== 'undefined' && PostFX.shock) PostFX.shock(point, 1.35); // screen ripple (HIGH/ULTRA post pass; softened under GFX.calm)
    },
    tick(dt) {
      tick++;
      for (let i = 0; i < 2; i++) { const R = pool[i]; if (R.mesh.visible && tick - R.stamp > 3) { R.n = 0; R.limb = null; R.mesh.visible = false; } } // fighter stopped animating (replay, menus)
      for (let i = 0; i < 2; i++) { const e = bursts[i]; if (e.mesh.visible) { e.t += dt / e.life; if (e.t >= 1) e.mesh.visible = false; else e.mesh.material.uniforms.uT.value = e.t; } }
    },
    pool, streak, shock,
  };
})();
// advance the finisher flash with the rest of the effects (also runs during hit-stop and replays)
{ const fxUpdate = FX.prototype.update; FX.prototype.update = function (dt) { fxUpdate.call(this, dt); Trails.tick(dt); }; }

window.__trails = Trails; // test/debug handle

