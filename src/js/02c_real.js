// ===== 02c_real.js =====
// ---------- REALISTIC style: sculpted signed-distance characters, meshed with surface nets and skinned to the rig ----------
// Bodies are ONE continuous skinned mesh (no seams at joints). Heads are sculpted from facial landmarks.
const REAL_CACHE = {};
// ---------- fighter shading, patched into three's shared lighting chunks behind #ifdefs (only materials with the define change) ----------
// SKIN_SSS: wrap lighting with a red-shifted fill at the light terminator (cheap subsurface look: skin stops reading as plastic)
// FIGHTER_AO: the baked AO in the vertex colour also occludes reflections, sheen and clearcoat (no shiny creases)
(() => {
  const C = THREE.ShaderChunk, a = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}';
  if (!C.lights_physical_pars_fragment.includes('SKIN_SSS') && C.lights_physical_pars_fragment.includes(a))
    C.lights_physical_pars_fragment = C.lights_physical_pars_fragment.replace(a, 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n' +
      '\t#ifdef SKIN_SSS\n\t\t{ float nl = dot( geometryNormal, directLight.direction ); float wr = saturate( ( nl + 0.5 ) / 1.5 );\n' +
      '\t\t  reflectedLight.directDiffuse += directLight.color * BRDF_Lambert( material.diffuseColor ) * vec3( 0.95, 0.3, 0.15 ) * max( wr - saturate( nl ), 0.0 ); }\n\t#endif\n}');
  if (!C.aomap_fragment.includes('FIGHTER_AO'))
    C.aomap_fragment += '\n#if defined( FIGHTER_AO ) && defined( USE_COLOR )\n\t{ float fao = vColor.g; float fNV = saturate( dot( geometryNormal, geometryViewDir ) );\n' +
      '\t  reflectedLight.indirectSpecular *= computeSpecularOcclusion( fNV, fao, material.roughness ); reflectedLight.directSpecular *= 0.4 + 0.6 * fao;\n' +
      '\t  #ifdef USE_SHEEN\n\t\tsheenSpecularIndirect *= fao; sheenSpecularDirect *= 0.4 + 0.6 * fao;\n\t  #endif\n\t  #ifdef USE_CLEARCOAT\n\t\tclearcoatSpecularIndirect *= fao;\n\t  #endif\n\t}\n#endif';
})();
const addDefine = (m, ...ds) => { m.defines = Object.assign({}, m.defines || {}); for (const d of ds) m.defines[d] = ''; m.needsUpdate = true; return m; };
const smin = (a, b, k) => { if (a === Infinity) return b; const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
const smax = (a, b, k) => -smin(-a, -b, k);
// primitive constructors: e = ellipsoid, c = round cone (capsule with two radii)
const PE = (cx, cy, cz, rx, ry, rz, k = .03, sub = false) => ({ t: 0, cx, cy, cz, rx, ry, rz, k, sub, box: [cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz] });
const PC = (a, b, r1, r2, k = .03, sub = false) => ({ t: 1, ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], r1, r2, k, sub,
  box: [Math.min(a[0] - r1, b[0] - r2), Math.min(a[1] - r1, b[1] - r2), Math.min(a[2] - r1, b[2] - r2), Math.max(a[0] + r1, b[0] + r2), Math.max(a[1] + r1, b[1] + r2), Math.max(a[2] + r1, b[2] + r2)] });
function sdPrim(q, x, y, z) {
  if (q.t === 0) { // ellipsoid (iq's bound)
    const px = (x - q.cx) / q.rx, py = (y - q.cy) / q.ry, pz = (z - q.cz) / q.rz;
    const k0 = Math.sqrt(px * px + py * py + pz * pz);
    const qx = px / q.rx, qy = py / q.ry, qz = pz / q.rz, k1 = Math.sqrt(qx * qx + qy * qy + qz * qz);
    return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(q.rx, q.ry, q.rz);
  }
  // round cone (iq)
  const bax = q.bx - q.ax, bay = q.by - q.ay, baz = q.bz - q.az, l2 = bax * bax + bay * bay + baz * baz, rr = q.r1 - q.r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pax = x - q.ax, pay = y - q.ay, paz = z - q.az, yy = pax * bax + pay * bay + paz * baz, zz = yy - l2;
  const xx0 = pax * l2 - bax * yy, xx1 = pay * l2 - bay * yy, xx2 = paz * l2 - baz * yy, x2 = xx0 * xx0 + xx1 * xx1 + xx2 * xx2;
  const y2 = yy * yy * l2, z2 = zz * zz * l2, kk = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(zz) * a2 * z2 > kk) return Math.sqrt(x2 + z2) * il2 - q.r2;
  if (Math.sign(yy) * a2 * y2 < kk) return Math.sqrt(x2 + y2) * il2 - q.r1;
  return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - q.r1;
}
// combine primitives in order (smooth union / smooth subtraction) with bounding-box culling for speed
function makeSDF(prims, extra) {
  const M = .06;
  return (x, y, z) => {
    let d = Infinity;
    for (let i = 0; i < prims.length; i++) {
      const q = prims[i], b = q.box;
      const ox = Math.max(b[0] - x, 0, x - b[3]), oy = Math.max(b[1] - y, 0, y - b[4]), oz = Math.max(b[2] - z, 0, z - b[5]);
      const out = Math.sqrt(ox * ox + oy * oy + oz * oz);
      if (q.sub) { if (out > q.k) continue; d = smax(d, -sdPrim(q, x, y, z), q.k); continue; }
      const di = out > M ? out : sdPrim(q, x, y, z);
      d = smin(d, di, q.k);
    }
    return extra ? extra(d, x, y, z) : d;
  };
}
// Surface Nets: smooth quad mesh from a signed distance function
function surfaceNets(f, lo, hi, h, exact) {
  const nx = Math.ceil((hi[0] - lo[0]) / h), ny = Math.ceil((hi[1] - lo[1]) / h), nz = Math.ceil((hi[2] - lo[2]) / h);
  const NX = nx + 1, NY = ny + 1, NZ = nz + 1, vals = new Float32Array(NX * NY * NZ);
  // coarse-to-fine: sample every 4th node first; only nodes near the surface get an exact evaluation
  const S = 4, cx = Math.ceil(nx / S) + 1, cy = Math.ceil(ny / S) + 1, cz = Math.ceil(nz / S) + 1, coarse = new Float32Array(cx * cy * cz), band = S * h * 1.9;
  for (let k = 0, q = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) coarse[q++] = f(lo[0] + i * S * h, lo[1] + j * S * h, lo[2] + k * S * h);
  let p = 0;
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const c = coarse[Math.round(i / S) + cx * (Math.round(j / S) + cy * Math.round(k / S))];
    vals[p++] = !exact && Math.abs(c) > band ? c : f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  }
  const V = (i, j, k) => vals[i + NX * (j + NY * k)];
  const cell = new Int32Array(nx * ny * nz).fill(-1), pos = [];
  const CO = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const v = V(i + CO[c][0], j + CO[c][1], k + CO[c][2]); cv[c] = v; if (v < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of ED) {
      if ((cv[a] < 0) === (cv[b] < 0)) continue;
      const t = cv[a] / (cv[a] - cv[b]);
      sx += CO[a][0] + (CO[b][0] - CO[a][0]) * t; sy += CO[a][1] + (CO[b][1] - CO[a][1]) * t; sz += CO[a][2] + (CO[b][2] - CO[a][2]) * t; n++;
    }
    cell[i + nx * (j + ny * k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / n) * h, lo[1] + (j + sy / n) * h, lo[2] + (k + sz / n) * h);
  }
  const C = (i, j, k) => cell[i + nx * (j + ny * k)], idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v0 = V(i, j, k), in0 = v0 < 0;
    if (j > 0 && k > 0 && (V(i + 1, j, k) < 0) !== in0) quad(C(i, j, k), C(i, j - 1, k), C(i, j - 1, k - 1), C(i, j, k - 1), !in0);
    if (i > 0 && k > 0 && (V(i, j + 1, k) < 0) !== in0) quad(C(i, j, k), C(i, j, k - 1), C(i - 1, j, k - 1), C(i - 1, j, k), !in0);
    if (i > 0 && j > 0 && (V(i, j, k + 1) < 0) !== in0) quad(C(i, j, k), C(i - 1, j, k), C(i - 1, j - 1, k), C(i, j - 1, k), !in0);
  }
  // smooth finish: two Taubin passes (smooth out the voxel stair-steps without shrinking), then every vertex is snapped
  // back onto the exact sculpted surface with one Newton step; normals come from the field gradient there
  const P = new Float32Array(pos), N = new Float32Array(pos.length), e = h * .6, I = new Uint32Array(idx), nv = P.length / 3;
  {
    const st = new Int32Array(nv + 1); for (let t = 0; t < I.length; t++) st[I[t] + 1] += 2;
    for (let v = 0; v < nv; v++) st[v + 1] += st[v];
    const nb = new Int32Array(st[nv]), fl = st.slice(0, nv);
    for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; nb[fl[a]++] = b; nb[fl[a]++] = c; nb[fl[b]++] = a; nb[fl[b]++] = c; nb[fl[c]++] = a; nb[fl[c]++] = b; }
    const T = new Float32Array(P.length);
    const lap = (src, dst, lam) => {
      for (let v = 0; v < nv; v++) {
        const s0 = st[v], s1 = st[v + 1], o = v * 3; if (s1 === s0) { dst[o] = src[o]; dst[o + 1] = src[o + 1]; dst[o + 2] = src[o + 2]; continue; }
        let ax = 0, ay = 0, az = 0; for (let q = s0; q < s1; q++) { const w = nb[q] * 3; ax += src[w]; ay += src[w + 1]; az += src[w + 2]; } const n = s1 - s0;
        dst[o] = src[o] + lam * (ax / n - src[o]); dst[o + 1] = src[o + 1] + lam * (ay / n - src[o + 1]); dst[o + 2] = src[o + 2] + lam * (az / n - src[o + 2]);
      }
    };
    for (let it = 0; it < 2; it++) { lap(P, T, .5); lap(T, P, -.53); }
  }
  for (let v = 0; v < P.length; v += 3) {
    let x = P[v], y = P[v + 1], z = P[v + 2];
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    const g2 = (gx * gx + gy * gy + gz * gz) / (4 * e * e); // |grad|^2
    if (g2 > 1e-6) { const step = Math.max(-h, Math.min(h, f(x, y, z) / Math.sqrt(g2))), l0 = Math.sqrt(gx * gx + gy * gy + gz * gz); P[v] = x - gx / l0 * step; P[v + 1] = y - gy / l0 * step; P[v + 2] = z - gz / l0 * step; }
    const l = Math.hypot(gx, gy, gz) || 1; N[v] = gx / l; N[v + 1] = gy / l; N[v + 2] = gz / l;
  }
  return { P, N, I };
}
// Ambient occlusion baked from the sculpt's own distance field (iq's normal-march AO): armpits, the neck, cloth creases,
// between the legs, eye sockets, ear bowls and nostrils get soft contact darkening. Done once in the sculpt worker; free at runtime.
function bakeAO(f, P, N, D, strength) {
  const n = P.length / 3, A = new Float32Array(n);
  let mx = 0, w = 1; for (let i = 0; i < D.length; i++) { mx += w * D[i]; w *= .65; }
  for (let v = 0; v < n; v++) {
    const o = v * 3; let occ = 0; w = 1;
    for (let i = 0; i < D.length; i++) { const d = D[i]; occ += w * Math.max(0, d - f(P[o] + N[o] * d, P[o + 1] + N[o + 1] * d, P[o + 2] + N[o + 2] * d)); w *= .65; }
    A[v] = clamp(1 - strength * occ / mx, 0, 1);
  }
  return A;
}
// AO -> vertex colour (slightly warm in the shadows, like light bleeding through skin and cloth); missing AO = white
function aoColor(A, n) {
  const c = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) { const a = A ? A[v] : 1; c[v * 3] = Math.pow(a, .82); c[v * 3 + 1] = a; c[v * 3 + 2] = Math.pow(a, 1.1); }
  return new THREE.BufferAttribute(c, 3);
}
// ---------- shadow proxies: the shadow pass draws a coarse copy (vertex clustering) instead of the full sculpt ----------
const SHADOW_PROXY_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
function clusterGeo(P, I, cell, si, sw) {
  const n = P.length / 3, map = new Int32Array(n), ids = new Map(), sum = [], first = [];
  for (let v = 0; v < n; v++) {
    const k = (Math.floor(P[v * 3] / cell) + 2048) + 4096 * ((Math.floor(P[v * 3 + 1] / cell) + 2048) + 4096 * (Math.floor(P[v * 3 + 2] / cell) + 2048));
    let c = ids.get(k); if (c === undefined) { c = ids.size; ids.set(k, c); sum.push(0, 0, 0, 0); first.push(v); }
    map[v] = c; sum[c * 4] += P[v * 3]; sum[c * 4 + 1] += P[v * 3 + 1]; sum[c * 4 + 2] += P[v * 3 + 2]; sum[c * 4 + 3]++;
  }
  const m = ids.size, pos = new Float32Array(m * 3), idx = [];
  for (let c = 0; c < m; c++) { const k = sum[c * 4 + 3]; pos[c * 3] = sum[c * 4] / k; pos[c * 3 + 1] = sum[c * 4 + 1] / k; pos[c * 3 + 2] = sum[c * 4 + 2] / k; }
  for (let t = 0; t < I.length; t += 3) { const a = map[I[t]], b = map[I[t + 1]], c = map[I[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  if (si) { const s = new Uint16Array(m * 4), w = new Float32Array(m * 4); for (let c = 0; c < m; c++) for (let q = 0; q < 4; q++) { s[c * 4 + q] = si[first[c] * 4 + q]; w[c * 4 + q] = sw[first[c] * 4 + q]; } g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(s, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4)); }
  g.computeBoundingSphere(); g.userData.keep = true; return g;
}
// box-projected UVs so tiling normal maps (leather, denim, pores, hair) work on generated meshes
function boxUV(P, N, s, mode) {
  const uv = new Float32Array(P.length / 3 * 2);
  for (let v = 0, w = 0; v < P.length; v += 3, w += 2) {
    const ax = Math.abs(N[v]), ay = Math.abs(N[v + 1]), az = Math.abs(N[v + 2]);
    if (mode === 'hair') { uv[w] = P[v] * s; uv[w + 1] = P[v + 2] * s + P[v + 1] * s * .5; continue; }
    if (ax >= ay && ax >= az) { uv[w] = P[v + 2] * s; uv[w + 1] = P[v + 1] * s; }
    else if (ay >= az) { uv[w] = P[v] * s; uv[w + 1] = P[v + 2] * s; }
    else { uv[w] = P[v] * s; uv[w + 1] = P[v + 1] * s; }
  }
  return uv;
}
function meshGeometry(m, uvScale, uvMode) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(boxUV(m.P, m.N, uvScale, uvMode), 2)); g.setIndex(new THREE.BufferAttribute(m.I, 1));
  g.userData.keep = true; return g;
}
const realRes = () => { const L = gfxSculptLevel(); return L === 'low' ? 1.6 : L === 'medium' ? 1.25 : 1; };

// ---------- body ----------
const BODY_BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'thL', 'knL', 'ftL', 'thR', 'knR', 'ftR'];
const bodyKey = (F, B, res, top) => 'body5c|' + F + '|' + B.toFixed(2) + '|' + res + '|' + (top || 'tee');
function realBody(F, B, J, top) {
  const key = bodyKey(F, B, realRes(), top);
  if (REAL_CACHE[key]) return REAL_CACHE[key];
  return (REAL_CACHE[key] = bodyFromData(bodyData(F, B, J, realRes(), { top: top || 'tee' })));
}
function bodyFromData(d) {
  const g = meshGeometry(d, 7);
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(d.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(d.sw, 4));
  g.setAttribute('color', aoColor(d.A, d.P.length / 3));
  return { g, dom: d.dom, along: d.along, P: d.P, I: d.I, reg: d.reg, G: d.O && d.J ? garmentCtx(d.O, d.J) : null, proxy: clusterGeo(d.P, d.I, .03, d.si, d.sw) };
}
// bone segments of the bind pose (skin weights and garment zones share them)
function bodySegs(J) {
  const segs = { hips: [[0, .88, 0], [0, 1.03, 0]], spine: [[0, 1.03, 0], [0, 1.22, 0]], chest: [[0, 1.22, 0], [0, 1.5, 0]], neck: [[0, 1.5, 0], [0, 1.6, 0]], head: [[0, 1.6, 0], [0, 1.72, 0]] };
  for (const L of ['L', 'R']) {
    const S = J['sh' + L], E = J['el' + L], H = J['ha' + L], T = J['th' + L], K = J['kn' + L], A = J['ft' + L];
    segs['sh' + L] = [S, E]; segs['el' + L] = [E, H]; segs['ha' + L] = [H, [H[0] + (H[0] - E[0]) * .4, H[1] + (H[1] - E[1]) * .4, H[2]]];
    segs['th' + L] = [T, K]; segs['kn' + L] = [K, A]; segs['ft' + L] = [A, [A[0], A[1] - .05, A[2] + .1]];
  }
  return segs;
}
// ---------- garments, sculpted into the body as real thickness ----------
// Every outfit is a distance offset on the body: jackets stand ~1 cm off the shirt, hems and cuffs are real steps,
// collars and lapels are raised folds, an open jacket shows the tee recessed inside it, trousers hang straight from
// the knee, ribbed hems/cuffs and joint creases are small grooves. The same zone test picks each vertex's material,
// so colour borders sit exactly on the hems. Detail is shape at the existing mesh density (no extra triangles).
function garmentCtx(O, J) {
  const s = bodySegs(J), list = BODY_BONES.map(b => s[b]);
  return { O: O || {}, S: list, reg: 1, bi: 0, bt: 0 };
}
function garmentAt(G, x, y, z) {
  const S = G.S, top = G.O.top || 'tee';
  let bi = 0, bt = 0, bd = 1e9;
  for (let i = 0; i < S.length; i++) {
    const a = S[i][0], b = S[i][1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    let t = ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - a[0] - bx * t, dy = y - a[1] - by * t, dz = z - a[2] - bz * t, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < bd) { bd = d2; bi = i; bt = t; }
  }
  G.bi = bi; G.bt = bt;
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, ax = Math.abs(x);
  const torso = bi <= 2, neck = bi === 3 || bi === 4, upper = bi === 5 || bi === 8, fore = bi === 6 || bi === 9, hand = bi === 7 || bi === 10;
  const thigh = bi === 11 || bi === 14, shin = bi === 12 || bi === 15, foot = bi === 13 || bi === 16;
  const jacket = top === 'leather' || top === 'suit' || top === 'uniform', knit = top === 'sweater' || top === 'turtleneck' || top === 'hoodie';
  const long = top !== 'tee', robe = top === 'dress' || top === 'robe';
  const hem = top === 'suit' ? .87 : top === 'uniform' ? .9 : top === 'leather' ? .955 : knit ? .97 : robe ? .8 : 1.0; // where the top ends over the trousers
  const TH = top === 'leather' ? .011 : top === 'suit' || top === 'uniform' ? .008 : top === 'hoodie' ? .012 : top === 'sweater' ? .007 : top === 'turtleneck' ? .005 : robe ? .004 : .0035;
  const rib = (k) => -.0011 * (1 + Math.sin(Math.atan2(x, z) * k)); // vertical ribbing
  let reg = 1, th = 0;
  if (hand) { reg = 0; th = 0; }
  else if (shin || foot || ((thigh || bi === 0) && y < hem)) { // trousers (the hem is level: the groin is nearer the thigh bones, which made a V)
    reg = robe && !(shin || foot) ? 1 : 3;
    th = .006 + (shin ? .011 * Math.pow(bt, 1.2) : 0); // straight-leg drape below the knee
    if (thigh && bt > .8 || shin && bt < .14) th += .0014 * Math.sin((thigh ? bt - .8 : bt + .2) * 70) * (z < 0 ? 1.4 : .5); // knee creases (mostly behind)
    if (shin && bt > .86) th += .0016 * Math.sin(y * 260) + .002; // the break: folds where the hem sits on the shoe
    if (bi === 0) th += .002 * ss(.985, 1.0, y) * (1 - ss(1.02, 1.035, y)); // waistband
    if (foot) th = .002;
  } else if (neck) {
    if (top === 'turtleneck' || top === 'hoodie') { reg = y < 1.62 ? 1 : 0; th = reg ? (top === 'turtleneck' ? .009 + .0014 * Math.sin(y * 330) : .006) * (1 - ss(1.6, 1.62, y)) : 0; }
    else if (top === 'leather' && y < 1.565 && z < .03 - (y - 1.46) * .3) { reg = 1; th = .011 * (1 - ss(1.55, 1.565, y)) + .002; } // biker collar standing up at the back and sides
    else if ((top === 'suit' || top === 'uniform') && y < 1.53 && z < -.005) { reg = 1; th = .009 * (1 - ss(1.515, 1.53, y)); } // jacket collar behind the neck
    else { reg = y < 1.535 ? (['tee', 'sweater', 'dress', 'robe'].includes(top) ? 1 : 2) : 0;
      th = reg ? .003 + (y > 1.505 ? .003 : 0) : 0; } // shirt collar band with a folded edge
  } else if (upper || fore) { // sleeves
    if (top === 'tee' && (fore || bt > .45)) { reg = 0; th = 0; }
    else {
      reg = 1; th = TH * .78;
      if (top === 'tee') th += .0025 * ss(.36, .44, bt); // sleeve hem
      if (fore && bt > .84) th += knit ? .002 + rib(70) : jacket ? .0025 : .0015; // cuffs
      if (fore && bt < .18 || upper && bt > .86) th += .0015 * Math.sin((fore ? bt : bt - 1) * 55) * (z > 0 ? 1.2 : .4); // elbow creases (inside of the arm)
      if (upper && bt < .12) th += .001; // shoulder seam
    }
  } else { // torso above the hem
    reg = 1; th = TH;
    const open = top === 'leather' ? (z > .02 && y > 1.0 && ax < .052 + (y - 1.03) * .06) : (top === 'suit' && z > .02 && y > 1.28 && ax < (y - 1.26) * .5);
    if (open) { reg = 2; th = .0035; } // shirt / tee showing inside the open jacket
    else if (top === 'leather' || top === 'suit') { // lapels: a raised fold along the opening edge, widest at the chest
      const e = top === 'leather' ? ax - (.052 + (y - 1.03) * .06) : ax - (y - 1.26) * .5;
      const lw = top === 'leather' ? .045 : .036; // lapel width: a folded-back panel with a crisp outer edge
      if (z > 0 && e > 0 && e < lw + .006 && y > (top === 'leather' ? 1.2 : 1.27)) th += .0055 * (1 - ss(lw - .004, lw + .002, e)) * ss(top === 'leather' ? 1.2 : 1.27, top === 'leather' ? 1.26 : 1.31, y) * (1 - .3 * e / lw);
    }
    if (bi === 0 || bi === 1 && y < hem + .03) { const band = 1 - ss(hem + .025, hem + .035, y); th += band * (knit ? .0015 + rib(90) : .0018); } // hem step (+ ribbed band on knits)
    if (top === 'hoodie' && z > .05 && y > 1.02 && y < 1.15 && ax < .1) th += .004 * ss(.1, .085, ax); // kangaroo pocket
    if (top === 'leather' && y < hem) { reg = 3; th = .006; }
  }
  G.reg = reg; return th;
}
function bodyData(F, B, J, res, O) {
  const W = F ? 1.04 : B, sh = (n) => J[n], mk = F ? .55 : 1; // mk: how much muscle definition
  const pr = [];
  // torso
  pr.push(PE(0, .955, -.005, F ? .17 : .152 * W, .112, .112 * W, .06));
  for (const s of [-1, 1]) pr.push(PE(s * .07, .9, -.05, .08 * W, .082, .068, .05)); // glutes
  pr.push(PE(0, 1.12, 0, F ? .115 : .13 * B, .15, F ? .096 : .106 * B, .07)); // waist (narrow → V-taper)
  pr.push(PE(0, 1.36, 0, F ? .152 : .195 * B, .15, F ? .115 : .122 * B, .07));
  pr.push(PE(0, 1.41, -.02, F ? .155 : .19 * B, .11, F ? .095 : .105 * B, .06));
  for (const s of [-1, 1]) pr.push(F ? PE(s * .066, 1.335, .07, .064, .06, .056, .04) : PE(s * .07, 1.375, .06, .078, .06, .052, .05)); // pecs / bust
  for (const s of [-1, 1]) pr.push(PE(s * .108 * W, 1.25, -.03, .05 * W * mk + .01, .13, .05, .06)); // lats: the V from the armpit to the waist
  pr.push(PE(0, 1.17, .05, .085 * B, .09, .04 * mk + .01, .05)); // abdomen
  pr.push(PE(0, 1.5, -.012, F ? .11 : .135 * B, .058, F ? .068 : .08 * B, .05)); // trapezius
  for (const s of [-1, 1]) pr.push(PC([s * .02, 1.495, .045], [s * .15 * W, 1.52, .02], .016, .014, .03)); // collarbones
  pr.push(PC([0, 1.46, 0], [0, 1.66, .012], F ? .05 : .058, F ? .043 : .05, .05)); // neck
  // arms
  for (const L of ['L', 'R']) {
    const S = sh('sh' + L), E = sh('el' + L), H = sh('ha' + L), fk = F ? .84 : 1, at = (u, dz) => [S[0] + (E[0] - S[0]) * u, S[1] + (E[1] - S[1]) * u, S[2] + (E[2] - S[2]) * u + dz];
    pr.push(PE(S[0] * .96, S[1] - .022, S[2], .056 * (F ? .84 : B), .064, .058 * (F ? .88 : 1), .04)); // deltoid (rounded shoulder cap, not a pad)
    pr.push(PC(S, E, .048 * (F ? .86 : B), .04 * fk, .03));
    const bc = at(.5, .016), tr = at(.42, -.016); pr.push(PE(bc[0], bc[1], bc[2], .034 * B * fk, .07, .033 * fk, .03)); pr.push(PE(tr[0], tr[1], tr[2], .036 * B * fk, .085, .034 * fk, .03)); // biceps / triceps
    pr.push(PC(E, H, .044 * fk, .03 * fk, .025));
    const m = [E[0] + (H[0] - E[0]) * .25, E[1] + (H[1] - E[1]) * .25, E[2] + .004]; pr.push(PE(m[0], m[1], m[2], .043 * fk, .058, .041 * fk, .025)); // forearm muscle
  }
  // legs
  for (const L of ['L', 'R']) {
    const T = sh('th' + L), K = sh('kn' + L), A = sh('ft' + L), lk = F ? .9 : B, at = (u, dz) => [T[0] + (K[0] - T[0]) * u, T[1] + (K[1] - T[1]) * u, T[2] + (K[2] - T[2]) * u + dz];
    pr.push(PC(T, K, .1 * lk, .062, .05));
    const q = at(.38, .022), hm = at(.42, -.026); pr.push(PE(q[0], q[1], q[2], .07 * lk, .15, .066, .05)); pr.push(PE(hm[0], hm[1], hm[2], .066 * lk, .14, .06, .05)); // quads / hamstrings
    pr.push(PE(K[0], K[1] + .005, K[2] + .034, .032, .036, .024, .03)); // kneecap
    pr.push(PC(K, A, .062 * (F ? .9 : 1), .04 * (F ? .9 : 1), .04));
    pr.push(PE(K[0] + (A[0] - K[0]) * .3, K[1] + (A[1] - K[1]) * .3, K[2] - .024, .055 * (F ? .9 : 1), .11, .06 * (F ? .9 : 1), .04)); // calf
  }
  const G = garmentCtx(O, J);
  const f = makeSDF(pr, (d, x, y, z) => d > .03 ? d - .008 : d - garmentAt(G, x, y, z)), h = .0095 * res;
  const m = surfaceNets(f, [-.72, .03, -.26], [.72, 1.7, .27], h);
  const segs = bodySegs(J);
  const nv = m.P.length / 3, si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), dom = new Uint8Array(nv), along = new Float32Array(nv);
  const segD = (x, y, z, a, b) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2]; let t = ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz); t = clamp(t, 0, 1); return [Math.hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t), t]; };
  const ws = new Float32Array(BODY_BONES.length), ts = new Float32Array(BODY_BONES.length);
  for (let v = 0; v < nv; v++) {
    const x = m.P[v * 3], y = m.P[v * 3 + 1], z = m.P[v * 3 + 2];
    BODY_BONES.forEach((b, bi) => { const [d, t] = segD(x, y, z, segs[b][0], segs[b][1]); ws[bi] = 1 / Math.pow(d + .012, 7); ts[bi] = t; });
    const order = [...ws.keys()].sort((a, b) => ws[b] - ws[a]).slice(0, 4); let sum = 0; for (const o of order) sum += ws[o];
    order.forEach((o, n) => { si[v * 4 + n] = o; sw[v * 4 + n] = ws[o] / sum; });
    dom[v] = order[0]; along[v] = ts[order[0]];
  }
  const A = bakeAO(f, m.P, m.N, [.015, .035, .07, .12], .85);
  const reg = new Uint8Array(nv); for (let v = 0; v < nv; v++) { garmentAt(G, m.P[v * 3], m.P[v * 3 + 1], m.P[v * 3 + 2]); reg[v] = G.reg; }
  return { P: m.P, N: m.N, I: m.I, si, sw, dom, along, A, reg, O: O || { top: 'tee' }, J };
}
// ---------- shoes: a sculpted upper (heel counter, vamp, toe box, ankle opening, lace panel) on a separate sole ----------
// ft-bone space: ankle at the origin, toes along +z, the floor at y ≈ -.068 (same contact height as before)
const SHOE_CACHE = {};
function realShoe(style, F) {
  const key = style + '|' + (F ? 1 : 0); if (SHOE_CACHE[key]) return SHOE_CACHE[key];
  const sn = style === 'sneaker', w = F ? .9 : 1, top = sn ? -.046 : -.056, h = .0068;
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const up = [
    PE(0, -.03, -.03, .04 * w, .036, .045, .02), // heel counter
    PC([0, -.034, -.01], [0, top + .012, .125], (sn ? .047 : .042) * w, (sn ? .036 : .028) * w, .03), // vamp
    PE(0, top + .014, .135, (sn ? .046 : .04) * w, sn ? .026 : .02, sn ? .052 : .058, .02), // toe box (dress: longer, lower, slimmer)
    PC([0, -.045, -.012], [0, .008, -.008], .045 * w, .043 * w, .02), // ankle collar
  ];
  const fu = makeSDF(up, (d, x, y, z) => {
    d = smax(d, top - y, .004); // the upper stands on the sole
    if (y > -.004 && Math.abs(x) < .04 && z > -.04 && z < .05) d = smax(d, .036 * w - Math.hypot(x, (z + .005) * 1.1), .006); // ankle opening
    if (z > -.01 && z < .1) d -= ((sn ? .0022 : .0012) + (sn ? .0008 * Math.sin(z * 260) : 0)) * ss(.03, .018, Math.abs(x)) * ss(-.01, .005, z) * (1 - ss(.08, .1, z)); // tongue / lace panel (sneakers: laced rows)
    if (z > .1) d -= .0014 * ss(.1, .11, z) * ss(top + .03, top + .02, y); // toe cap seam ridge
    return d;
  });
  const fs = makeSDF([PE(0, (top - .068) / 2, .045, (sn ? .052 : .046) * w, (top + .068) / 2 + .01, (sn ? .136 : .14), .01)], (d, x, y, z) => {
    d = smax(d, y - top - .001, .002); d = smax(d, -.068 - y, .002); // flat top and tread
    if (!sn) d = smax(d, -.068 + .007 * ss(-.012, .006, z) * (1 - ss(.06, .085, z)) - y, .002); // dress shoe: heel block with the arch lifted behind the ball of the foot
    else d -= .0007 * Math.sin(Math.atan2(x, (z - .045) * .4) * 40) * ss(-.064, -.056, y); // sneaker midsole ribs
    return d;
  });
  const mk = (f, lo, hi) => { const m = surfaceNets(f, lo, hi, h); const g = meshGeometry(m, 9); g.setAttribute('color', aoColor(bakeAO(f, m.P, m.N, [.006, .014, .03], .7), m.P.length / 3)); return g; };
  return (SHOE_CACHE[key] = { upper: mk(fu, [-.065, top - .004, -.09], [.065, .025, .2]), sole: mk(fs, [-.065, -.075, -.1], [.065, top + .006, .2]) });
}
// material regions per character: 0 skin · 1 top · 2 inner (shirt/tee) · 3 pants
function bodyRegions(body, spec) {
  const top = spec.top || 'tee', long = top !== 'tee', P = body.P, nv = P.length / 3, reg = new Uint8Array(nv);
  const G = body.G;
  const regionAt = G ? (b, x, y, z) => (garmentAt(G, x, y, z), G.reg) : (b, x, y, z, t) => {
    let r = 1;
    if (b === 'head' || b === 'neck') r = (top === 'turtleneck' || top === 'hoodie') && y < 1.62 ? 1 : y < 1.535 ? (['tee', 'sweater', 'dress', 'robe'].includes(top) ? 1 : 2) : 0;
    else if (b === 'hips') r = top === 'dress' || top === 'robe' ? 1 : (y > 1.0 && z > -.2 && top !== 'leather' ? 1 : 3);
    else if (b === 'thL' || b === 'thR' || b === 'knL' || b === 'knR' || b === 'ftL' || b === 'ftR') r = 3;
    else if (b === 'elL' || b === 'elR' || b === 'haL' || b === 'haR') r = long ? 1 : 0;
    else if (b === 'shL' || b === 'shR') r = long || t < .45 ? 1 : 0;
    else { // chest & spine
      if (top === 'leather' && z > .02 && Math.abs(x) < .052 + (y - 1.03) * .06 && y > 1.0) r = 2; // open jacket shows the tee
      else if (['suit', 'uniform', 'sweater', 'shirt'].includes(top) && z > .02 && y > 1.28 && Math.abs(x) < (y - 1.26) * .5) r = 2;
      if (top === 'leather' && y < 1.03) r = 3;
    }
    return r;
  };
  if (G && body.reg) reg.set(body.reg);
  else for (let v = 0; v < nv; v++) reg[v] = regionAt(BODY_BONES[body.dom[v]], P[v * 3], P[v * 3 + 1], P[v * 3 + 2], body.along[v]);
  // Smooth borders: every edge whose ends lie in different regions is cut where the rule really changes (bisection),
  // and border triangles are split along those cuts. Whole triangles used to snap to one side: a sawtooth collar/cuff/waist.
  // Both triangles on an edge share its cut vertex, so there are no cracks.
  const I = body.I, edges = new Map(), ek = (a, b) => a < b ? a * nv + b : b * nv + a;
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = I[t + e], b = I[t + (e + 1) % 3]; if (reg[a] !== reg[b]) { const k = ek(a, b); if (!edges.has(k)) edges.set(k, [a, b, nv + edges.size]); } }
  const n2 = nv + edges.size, src = body.g.attributes, out = {};
  for (const k of ['position', 'normal', 'uv', 'color', 'skinIndex', 'skinWeight']) { const a = src[k]; out[k] = new a.array.constructor(n2 * a.itemSize); out[k].set(a.array); }
  const Pn = out.position, Nn = out.normal, U = out.uv, Cn = out.color, SI = out.skinIndex, SW = out.skinWeight, wm = new Map();
  for (const [a, b, q] of edges.values()) {
    let lo = 0, hi = 1; const ra = reg[a];
    for (let it = 0; it < 7; it++) {
      const s = (lo + hi) / 2, x = lerp(P[a * 3], P[b * 3], s), y = lerp(P[a * 3 + 1], P[b * 3 + 1], s), z = lerp(P[a * 3 + 2], P[b * 3 + 2], s);
      const near = s < .5 ? a : b, d = body.dom[near], t = body.dom[a] === body.dom[b] ? lerp(body.along[a], body.along[b], s) : body.along[near];
      if (regionAt(BODY_BONES[d], x, y, z, t) === ra) lo = s; else hi = s;
    }
    const s = (lo + hi) / 2;
    for (let c = 0; c < 3; c++) { Pn[q * 3 + c] = lerp(Pn[a * 3 + c], Pn[b * 3 + c], s); Nn[q * 3 + c] = lerp(Nn[a * 3 + c], Nn[b * 3 + c], s); Cn[q * 3 + c] = lerp(Cn[a * 3 + c], Cn[b * 3 + c], s); }
    const nl = Math.hypot(Nn[q * 3], Nn[q * 3 + 1], Nn[q * 3 + 2]) || 1; Nn[q * 3] /= nl; Nn[q * 3 + 1] /= nl; Nn[q * 3 + 2] /= nl;
    U[q * 2] = lerp(U[a * 2], U[b * 2], s); U[q * 2 + 1] = lerp(U[a * 2 + 1], U[b * 2 + 1], s);
    wm.clear(); for (let c = 0; c < 4; c++) { wm.set(SI[a * 4 + c], (wm.get(SI[a * 4 + c]) || 0) + SW[a * 4 + c] * (1 - s)); wm.set(SI[b * 4 + c], (wm.get(SI[b * 4 + c]) || 0) + SW[b * 4 + c] * s); }
    const top4 = [...wm.entries()].sort((p, r) => r[1] - p[1]).slice(0, 4), sum = top4.reduce((p, e) => p + e[1], 0) || 1;
    for (let c = 0; c < 4; c++) { SI[q * 4 + c] = top4[c] ? top4[c][0] : 0; SW[q * 4 + c] = top4[c] ? top4[c][1] / sum : 0; }
  }
  const buckets = [[], [], [], []], cut = (a, b) => edges.get(ek(a, b))[2];
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], ra = reg[a], rb = reg[b], rc = reg[c];
    if (ra === rb && rb === rc) { buckets[ra].push(a, b, c); continue; }
    if (ra !== rb && rb !== rc && ra !== rc) { buckets[ra].push(a, b, c); continue; } // three regions meet: rare, keep whole
    const [o, p, q] = rb === rc ? [a, b, c] : ra === rc ? [b, c, a] : [c, a, b]; // o is the odd one out; cyclic order keeps the winding
    const cp = cut(o, p), cq = cut(o, q);
    buckets[reg[o]].push(o, cp, cq); buckets[reg[p]].push(cp, p, q, cp, q, cq);
  }
  const g = new THREE.BufferGeometry();
  for (const k in out) g.setAttribute(k, new THREE.BufferAttribute(out[k], src[k].itemSize));
  const total = buckets.reduce((p, bk) => p + bk.length, 0), all = new Uint32Array(total); let o = 0;
  buckets.forEach((bk, r) => { all.set(bk, o); g.addGroup(o, bk.length, r); o += bk.length; });
  g.setIndex(new THREE.BufferAttribute(all, 1)); g.computeBoundingSphere();
  return g; // own copies of the attributes now (cut vertices are per outfit), so it is freed with the fighter
}

// ---------- head (sculpted; head-joint local space: +y up, +z = face forward) ----------
function headPrims(hp) {
  const w = hp.w, j = hp.jaw, n = hp.nose, sm = hp.smile, pr = [];
  pr.push(PE(0, .115, -.015, .074 * w, .094 * hp.crown, .097, .03)); // cranium
  pr.push(PE(0, .089, .024, .049 * w, .046, .066, .03)); // mid-face
  pr.push(PE(0, .046, .02, .04 * w * j, .041, .057, .03)); // lower face (slimmer: the old one puffed the cheeks)
  for (const s of [-1, 1]) {
    pr.push(PC([s * .055 * w * j, .07, -.026], [s * .024 * hp.chin, .012, .052], .012 * j, .0104, .028)); // jaw line
    pr.push(PE(s * .05 * w * j, .05, -.014, .0105 * j, .015, .019, .02)); // jaw angle (gonion): a real corner instead of a U-shaped jaw
    pr.push(PE(s * .048 * w, .096 + sm * .004, .041 + sm * .003, .0165 * hp.cheek, .0108 * hp.cheek, .017, .028)); // cheekbone, higher and leaner
    pr.push(PE(s * .033, .101, .071, .018, .014, .013, .02)); // orbit (fills around the eye so it doesn't bulge), set back so the eye sits in a socket
    pr.push(PE(s * .059 * w, .113, .052, .011, .013, .012, .02, true)); // temple hollow
    pr.push(PE(s * .077 * w, .098, -.008, .0105, .026 * hp.ear, .016, .01)); // ear
    pr.push(PC([s * .0835 * w, .118 * hp.ear + .0 , -.006], [s * .0815 * w, .078, -.004], .0032, .0026, .004)); // ear rim (helix)
  }
  pr.push(PE(0, .011, .063, .024 * hp.chin, .017, .016, .025)); // chin, broader and squarer
  pr.push(PC([-.04, .127, .08], [.04, .127, .08], .0104 * hp.brow, .0104 * hp.brow, .025)); // brow ridge, overhangs the eyes (socket depth)
  pr.push(PC([0, .118, .084], [0, .084, .103 * n], .0062 * hp.bridge, .009, .012)); // nose bridge from a deeper root
  pr.push(PE(0, .0798, .1042 * n, .0097 * hp.noseW, .0096, .0094, .01)); // nose tip
  for (const s of [-1, 1]) pr.push(PE(s * .0105 * hp.noseW, .0755, .0955, .0072, .0062, .007, .008)); // nostril wings
  const cy = .0462 + sm * .0045; // mouth corners lift with the smile
  for (const s of [-1, 1]) pr.push(PC([0, .0503, .0852], [s * .0195, cy + .0012, .0798], .0034 * hp.lips, .0018, .009)); // upper lip (less pout)
  pr.push(PE(0, .0405, .0815, .0145, .0041 * hp.lips, .0042, .009)); // lower lip
  pr.push(PC([0, -.07, -.012], [0, .05, 0], hp.neck, hp.neck * .92, .04)); // neck
  for (const s of [-1, 1]) {
    pr.push(PE(s * .032, .1035, .0905, .0156, .0094 * hp.eyeH, .0118, .005, true)); // eye opening
    pr.push(PC([0, .0458, .0905], [s * .019, cy + .0004, .0825], .0009, .0004, .004, true)); // mouth line
    pr.push(PE(s * .0795 * w, .1, -.003, .0052, .017 * hp.ear, .009, .004, true)); // ear bowl
  }
  return pr;
}
const headKey = (hp, res) => 'head|' + JSON.stringify(hp) + '|' + res;
function headData(hp, res) { const f = makeSDF(headPrims(hp)), m = surfaceNets(f, [-.105, -.075, -.125], [.105, .24, .14], .0026 * res); m.A = bakeAO(f, m.P, m.N, [.003, .007, .013, .022], .9); return m; }
function headFromData(d, hp) { const g = meshGeometry(d, 40); return { g, P: d.P, A: d.A, f: makeSDF(headPrims(hp)), proxy: clusterGeo(d.P, d.I, .014) }; }
function realHead(hp) {
  const key = headKey(hp, realRes());
  if (REAL_CACHE[key]) return REAL_CACHE[key];
  return (REAL_CACHE[key] = headFromData(headData(hp, realRes()), hp));
}
// find the skin surface in front of (x, y) so brows, lashes and the mouth line sit ON the face
function surfZ(f, x, y) {
  let z = .14; while (z > -.02 && f(x, y, z) > 0) z -= .002;
  let a = z, b = z + .002; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (f(x, y, m) > 0) b = m; else a = m; }
  return (a + b) / 2;
}
// hairline height on the forehead per hair style (matches faceCut in hairPrims), used to fade the hair onto the skin
const HAIRLINE = { swept: .188, quiff: .19, side: .186, short: .19, wild: .172, long: .176, wig: .182, bun: .19, curly: .188 };
// per-vertex face colouring: lips, cheeks, beard shadow, eyelid creases
function headColors(head, spec, hp) {
  const P = head.P, n = P.length / 3, c = new Float32Array(n * 3), base = new THREE.Color(spec.skin), lip = new THREE.Color(spec.lip ?? (spec.gender === 'f' ? 0xb8565a : 0xa8625a)), blush = new THREE.Color(0xd8705a);
  const stub = spec.facial === 'stubble' || spec.gender !== 'f' ? new THREE.Color(spec.facialColor ?? 0x3a3a40) : null, tmp = new THREE.Color(), sm = hp.smile, age = hp.age ?? .3;
  const hs = spec.hairStyle || 'short', hl = HAIRLINE[hs], hairC = new THREE.Color(spec.hair), line = new THREE.Color(spec.skin).multiplyScalar(.62);
  const hash = (x, y, z) => { const h = Math.sin(x * 12989.8 + y * 78233.1 + z * 37719.3) * 43758.5453; return h - Math.floor(h); };
  for (let v = 0; v < n; v++) {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], ax = Math.abs(x);
    tmp.copy(base);
    const ly = .0452 + sm * .0045 * Math.min(1, (ax / .019) ** 2);
    const lipW = Math.exp(-(x * x) / .00038 - Math.pow((y - ly) / .0075, 2)) * (z > .078 ? 1 : 0); tmp.lerp(lip, clamp(lipW * 1.1, 0, .7));
    const nos = Math.exp(-Math.pow((ax - .0072) / .0028, 2) - Math.pow((y - .0712) / .0018, 2)) * (z > .085 ? 1 : 0); tmp.multiplyScalar(1 - nos * .55); // nostrils
    const seam = Math.exp(-Math.pow((y - (ly + .0005)) / .0011, 2)) * clamp(1.2 - Math.pow(ax / .0205, 4), 0, 1) * (z > .078 ? 1 : 0); tmp.multiplyScalar(1 - seam * .5); // lip seam
    const ch = Math.exp(-Math.pow((ax - .046) / .024, 2) - Math.pow((y - .084) / .022, 2)) * (z > .04 ? 1 : 0); tmp.lerp(blush, ch * .07); // faint warmth, not a painted blush
    const nose = Math.exp(-(x * x) / .0002 - Math.pow((y - .083) / .012, 2)) * (z > .09 ? 1 : 0); tmp.lerp(blush, nose * .06);
    if (stub && y < .068 && z > .0 && ax < .07 && lipW < .2) { const sk = spec.facial === 'stubble' ? .34 : .1, k = clamp((.068 - y) / .026, 0, 1) * clamp((z - .005) / .03, 0, 1) * clamp((.072 - ax) / .02, 0, 1);
      tmp.lerp(stub, sk * k * (.7 + hash(x, y, z) * .6)); } // speckled shadow of shaved hair
    if (hl && z > .0) { const fy = y - (hl - .013); if (fy > -.014 && ax < .07) tmp.lerp(hairC, clamp((fy + .014) / .014, 0, 1) * .38 * (.6 + hash(x, z, y) * .8)); } // soft hairline: fine hairs, not a painted edge
    if (age > .05) { // age lines
      const fh = clamp((y - .133) / .006, 0, 1) * clamp((.168 - y) / .01, 0, 1) * (z > .07 ? 1 : 0) * clamp(1 - ax / .055, 0, 1), wave = Math.pow(Math.abs(Math.sin(y * 640 + Math.sin(x * 60) * .8)), 8);
      const crow = Math.exp(-Math.pow((ax - .054) / .006, 2) - Math.pow((y - .102) / .009, 2)) * Math.pow(Math.abs(Math.sin(Math.atan2(y - .102, ax - .045) * 7)), 6);
      const nlx = .0165 + (.071 - y) * .45, nl = y < .074 && y > .04 ? Math.exp(-Math.pow((ax - nlx) / .0024, 2)) * (z > .06 ? 1 : 0) : 0;
      const bag = Math.exp(-Math.pow((ax - .033) / .012, 2) - Math.pow((y - .0885) / .0045, 2)) * (z > .07 ? 1 : 0);
      tmp.lerp(line, clamp(fh * wave * .5 + crow * .5 + nl * .4 + bag * .14, 0, 1) * age);
    }
    const crease = Math.exp(-Math.pow((ax - .032) / .014, 2) - Math.pow((y - .1155) / .004, 2)) * (z > .07 ? 1 : 0); tmp.multiplyScalar(1 - crease * .16);
    const under = Math.exp(-Math.pow((ax - .032) / .013, 2) - Math.pow((y - .0915) / .005, 2)) * (z > .07 ? 1 : 0); tmp.multiplyScalar(1 - under * .07);
    const a = head.A ? head.A[v] : 1; // baked AO, warm in the shadows (skin scatters red light)
    c[v * 3] = tmp.r * Math.pow(a, .8); c[v * 3 + 1] = tmp.g * a; c[v * 3 + 2] = tmp.b * Math.pow(a, 1.12);
  }
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, head.g.getAttribute(k));
  g.setIndex(head.g.getIndex()); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.userData.keep = true;
  return g;
}

// ---------- hair: shells + strand clumps that follow the skull, so styles read as combed hair, not helmets ----------
// scalp point: th tilts toward the ears (left/right), ps sweeps front(+)/back(-), lift = height above the skull
function scalpPt(th, ps, lift, w) { return [(.074 * w + lift) * Math.sin(th), .115 + (.094 + lift) * Math.cos(th) * Math.cos(ps), -.015 + (.097 + lift) * Math.cos(th) * Math.sin(ps)]; }
function strand(pr, w, pts, r0, r1, k = .011) {
  const jit = 1 + Math.sin(pts[0][0] * 37.1 + pts[0][1] * 11.3) * .22; // break up regular rows
  const sub = []; // resample the path smoothly so segment joints don't make ridges
  for (let i = 0; i < pts.length - 1; i++) for (let q = 0; q < 2; q++) { const t = q / 2, a = pts[i], b = pts[i + 1]; sub.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t) * (i || q ? jit : 1)]); }
  { const l = pts[pts.length - 1]; sub.push([l[0], l[1], l[2] * jit]); }
  const P = sub.map(p => scalpPt(p[0], p[1], p[2], w)), n = P.length - 1, rs = 1.22;
  for (let i = 0; i < n; i++) pr.push(PC(P[i], P[i + 1], lerp(r0, r1, i / n) * rs, lerp(r0, r1, (i + 1) / n) * rs, i ? .0008 : k)); // hard joins inside a strand (no bulges)
}
function hairPrims(st, w) {
  const pr = [];
  const cap = (side, top, k = .02) => pr.push(PE(0, .115 + (top - side) / 2, -.016, .074 * w + side, .094 + (top + side) / 2, .097 + side, k));
  const faceCut = (hl) => {
    pr.push(PE(0, hl - .1, .14, .13, .1, .1, .01, true)); // forehead
    for (const s of [-1, 1]) pr.push(PE(s * .056, hl - .012, .108, .024, .03, .05, .01, true)); // temples recede slightly (natural M hairline)
  };
  const sideCut = () => { for (const s of [-1, 1]) pr.push(PE(s * .1, .05, .012, .045, .062, .1, .012, true)); pr.push(PE(0, -.03, -.04, .2, .066, .2, .02, true)); };
  let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  switch (st) {
    case 'bald': return null;
    case 'swept': // combed straight back with volume at the front (Jensen)
      cap(.008, .019, .024);
      for (let i = -8; i <= 8; i++) { const th = i * .12, sd2 = 1 - Math.abs(i) / 10.3;
        strand(pr, w, [[th, 1.1, .003], [th, .86, .011 * sd2 + .005], [th, .45, .014 * sd2 + .004], [th * 1.03, -.15, .012 * sd2 + .004], [th * 1.06, -.85, .008 * sd2 + .003], [th * 1.1, -1.5, .004]], .0098, .0068); }
      faceCut(.188); sideCut(); break;
    case 'quiff': // short sides, tall front
      cap(.006, .017, .024);
      for (let i = -6; i <= 6; i++) { const th = i * .133, sd2 = 1 - Math.abs(i) / 8.2;
        strand(pr, w, [[th, 1.12, .006], [th, .95, .03 * sd2 + .006], [th, .55, .024 * sd2 + .005], [th, -.1, .014 * sd2 + .004], [th, -.9, .007], [th, -1.5, .004]], .011, .007); }
      faceCut(.19); sideCut(); break;
    case 'side': { // side parting, combed across
      cap(.008, .018, .024); const part = .42;
      for (const ps of [1.05, .88, .7, .52, .34, .16, -.02, -.2, -.4, -.6, -.82]) {
        strand(pr, w, [[part - .04, ps, .012], [part - .45, ps + .02, .016], [part - .9, ps, .013], [-1.25, ps - .05, .007]], .0105, .007);
        strand(pr, w, [[part + .04, ps, .01], [part + .5, ps, .009], [1.25, ps - .05, .005]], .009, .006);
      }
      faceCut(.186); sideCut(); break;
    }
    case 'short': // short and neat, slightly textured
      cap(.007, .014, .022);
      for (let i = -8; i <= 8; i++) { const th = i * .125; strand(pr, w, [[th, 1.08, .004], [th, .7, .009], [th, .1, .008], [th, -.7, .006], [th, -1.4, .004]], .0085, .006, .005); }
      faceCut(.19); sideCut(); break;
    case 'balding': // horseshoe of hair round the sides and back
      cap(.006, .006); faceCut(.17); sideCut(); pr.push(PE(0, .21, .015, .07, .072, .1, .02, true));
      for (const s of [-1, 1]) for (const ps of [-.1, -.6, -1.1, -1.6]) strand(pr, w, [[s * 1.18, ps + .25, .006], [s * 1.25, ps, .008], [s * 1.28, ps - .25, .005]], .0095, .007);
      break;
    case 'wild': // big untamed cloud, thinner on top (Einstein)
      cap(.012, .008);
      for (let i = 0; i < 70; i++) { const s = rnd() < .5 ? -1 : 1, th = s * (.45 + rnd() * 1.1), ps = .6 - rnd() * 3.0, L = .018 + rnd() * .026;
        pr.push(PC(scalpPt(th, ps, .002, w), scalpPt(th * 1.06, ps - .12, L, w), .017, .012 + rnd() * .004, .02)); }
      for (let i = 0; i < 12; i++) { const th = (rnd() - .5) * 1.1, ps = .5 - rnd() * 1.6; pr.push(PC(scalpPt(th, ps, .002, w), scalpPt(th, ps - .25, .02 + rnd() * .018, w), .013, .007, .016)); }
      faceCut(.172); break;
    case 'long': // shoulder-length (da Vinci)
      cap(.008, .012);
      for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1, ps = .3 - (i >> 1) * .3, a = scalpPt(s * 1.12, ps, .006, w); pr.push(PC(a, [a[0] * 1.15, -.13 + rnd() * .03, a[2] - .02], .02, .016, .02)); }
      faceCut(.176); break;
    case 'wig': // long curled powdered wig (Newton)
      cap(.016, .018);
      for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1, ps = .45 - (i >> 1) * .24, a = scalpPt(s * 1.18, ps, .01, w); pr.push(PC(a, [a[0] * 1.2, -.11 + rnd() * .04, a[2] - .015], .024, .02, .022)); }
      faceCut(.182); break;
    case 'bun': // pulled back into a bun
      cap(.006, .012, .022);
      for (let i = -8; i <= 8; i++) { const th = i * .125; strand(pr, w, [[th * .5, 1.1, .004], [th, .7, .007], [th, 0, .008], [th * .7, -.9, .007], [th * .3, -1.6, .012]], .009, .007, .005); }
      { const b = scalpPt(0, -1.72, .03, w); pr.push(PE(b[0], b[1], b[2], .034, .032, .03, .012)); }
      faceCut(.19); sideCut(); break;
    case 'curly': // short tight curls
      cap(.012, .017, .022);
      for (let i = 0; i < 46; i++) { const th = (rnd() * 2 - 1) * 1.25, ps = 1.0 - rnd() * 3.0, p = scalpPt(th, ps, .01, w); pr.push(PE(p[0], p[1], p[2], .0125, .0125, .0125, .006)); }
      faceCut(.188); sideCut(); break;
    default: cap(.006, .009); faceCut(.19); sideCut();
  }
  return pr;
}
const hairKey = (st, w, res) => 'hair2|' + st + '|' + w + '|' + res;
function realHair(st, w) {
  const key = hairKey(st, w, realRes());
  if (key in REAL_CACHE) return REAL_CACHE[key];
  return (REAL_CACHE[key] = hairGeometry(hairData(st, w, realRes())));
}
// hair / beard mesh + baked AO colour + its shadow proxy
function hairGeometry(d, uvScale = 25) {
  if (!d) return null;
  const g = meshGeometry(d, uvScale, 'hair'); g.setAttribute('color', aoColor(d.A, d.P.length / 3)); g.userData.proxy = clusterGeo(d.P, d.I, .014); return g;
}
function hairData(st, w, res) {
  const pr = hairPrims(st, w); if (!pr) return null;
  const curl = st === 'wild' || st === 'curly' || st === 'wig';
  const f = makeSDF(pr, curl ? (d, x, y, z) => d - Math.sin(x * 210 + z * 60) * Math.sin(y * 230) * Math.sin(z * 190) * .0018 : (d, x, y, z) => d - Math.sin(x * 520 + z * 40) * .00035 - Math.sin(x * 1100 + y * 90) * .00018);
  const low = st === 'long' || st === 'wig' ? -.15 : -.01;
  const X = curl ? .165 : .13; // wild / curly styles reach past the ears: a tighter box sliced holes in them
  const m = surfaceNets(f, [-X, low, -.18], [X, curl ? .3 : .275, .16], .003 * res);
  // AO: self-occlusion between clumps, plus darker roots near the scalp (gives the hair depth instead of a painted shell)
  const A = bakeAO(f, m.P, m.N, [.004, .009, .016], .8), scalp = PE(0, .115, -.015, .074 * w, .094, .097);
  for (let v = 0; v < A.length; v++) A[v] *= .5 + .5 * clamp(sdPrim(scalp, m.P[v * 3], m.P[v * 3 + 1], m.P[v * 3 + 2]) / .016, 0, 1);
  m.A = A; return m;
}
const beardKey = (kind, res) => 'beard|' + kind + '|' + res;
function realFacialHair(kind) {
  const key = beardKey(kind, realRes());
  if (key in REAL_CACHE) return REAL_CACHE[key];
  const d = beardData(kind, realRes());
  return (REAL_CACHE[key] = hairGeometry(d, 30));
}
function beardData(kind, res) {
  const pr = [];
  if (kind === 'mustache' || kind === 'bushy' || kind === 'beard' || kind === 'fullbeard') { const r = kind === 'bushy' ? .0085 : .0062; pr.push(PC([-.026, .057, .099], [0, .0605, .106], r * .7, r, .01)); pr.push(PC([0, .0605, .106], [.026, .057, .099], r, r * .7, .01)); }
  if (kind === 'beard' || kind === 'fullbeard') {
    pr.push(PE(0, .03, .043, .07, kind === 'fullbeard' ? .085 : .06, .066, .02));
    if (kind === 'fullbeard') pr.push(PE(0, -.025, .062, .045, .05, .035, .03));
    pr.push(PE(0, .104, .108, .1, .052, .09, .01, true)); pr.push(PE(0, .045, .106, .024, .012, .02, .006, true));
  }
  if (kind === 'sideburns') for (const s of [-1, 1]) pr.push(PE(s * .074, .085, .02, .009, .035, .015, .01));
  if (!pr.length) return null;
  return surfaceNets(makeSDF(pr, (d, x, y, z) => d - Math.sin(x * 400) * Math.sin(y * 380) * .0006), [-.1, -.09, -.04], [.1, .14, .15], .0024 * res);
}
// face parameters: Jensen is hand-tuned (hero); everyone else gets a stable variation from their key
const HEAD_DEFAULT = { w: 1, jaw: 1, chin: 1, nose: 1, noseW: 1, bridge: 1, cheek: 1, brow: 1, lips: 1, ear: 1, crown: 1, eyeH: 1, neck: .047, smile: .25, age: .3 };
const HERO_HEADS = { jensen: { w: 1.04, jaw: 1.03, chin: .95, nose: .97, noseW: 1.1, bridge: .8, cheek: 1.12, brow: .95, lips: .95, ear: 1.02, crown: 1.0, eyeH: .86, neck: .05, smile: .7, age: .5, noGlasses: true },
  elon: { w: .97, jaw: 1.1, chin: 1.12, nose: 1.0, noseW: .95, bridge: 1.05, cheek: .95, brow: 1.0, lips: .92, crown: 1.04, eyeH: .92, smile: .35 },
  tesla: { w: .92, jaw: .9, chin: 1.08, nose: 1.04, noseW: .9, bridge: 1.1, cheek: 1.05, brow: 1.05, lips: .85, crown: 1.05, eyeH: .95, smile: .15 },
  einstein: { w: 1.03, jaw: .98, chin: .95, nose: 1.06, noseW: 1.2, bridge: .95, cheek: 1.1, brow: 1.15, lips: .95, eyeH: .85, smile: .4 },
  newton: { w: .96, jaw: .95, chin: 1.08, nose: 1.08, noseW: 1.0, bridge: 1.15, cheek: .95, lips: .9, eyeH: .95, smile: .1 },
  jobs: { w: .93, jaw: .93, chin: 1.0, nose: 1.02, noseW: .95, bridge: 1.05, cheek: 1.0, lips: .85, eyeH: .9, smile: .3 },
  gates: { w: 1.0, jaw: .96, chin: .9, nose: .96, noseW: .95, bridge: .95, cheek: 1.05, lips: 1.0, eyeH: 1.0, smile: .5 },
  zuck: { w: .99, jaw: .97, chin: .95, nose: .97, noseW: .95, bridge: .95, cheek: 1.0, lips: .95, eyeH: 1.05, smile: .2 },
  hawking: { w: .95, jaw: .9, chin: .92, nose: .98, noseW: .95, cheek: 1.0, lips: 1.0, eyeH: 1.0, smile: .55 },
  altman: { w: .96, jaw: .95, chin: .95, nose: .97, noseW: .95, cheek: 1.0, lips: .95, eyeH: 1.08, smile: .3 } };
// apparent age 0..1 (as each person is usually pictured): forehead lines, crow's feet, smile lines, under-eye shadows
const HEAD_AGE = { jensen: .5, tesla: .35, einstein: .9, newton: .55, turing: .2, ada: .05, curie: .45, hawking: .55, elon: .4, davinci: .9, babbage: .7, hopper: .85,
  jobs: .5, gates: .55, torvalds: .45, bernerslee: .6, kjohnson: .75, edison: .6, bell: .7, altman: .25, pichai: .4, zuck: .15 };
const HERO_EXTRA = { // likeness tweaks for the rest of the roster (same knobs as HERO_HEADS)
  turing: { w: .95, jaw: .96, chin: 1.0, nose: 1.02, noseW: .95, bridge: 1.05, cheek: 1.0, brow: 1.05, lips: .95, eyeH: .95, smile: .2 },
  davinci: { w: .98, jaw: 1.0, chin: 1.0, nose: 1.1, noseW: 1.05, bridge: 1.15, cheek: .95, brow: 1.15, lips: .85, eyeH: .85, smile: .05 },
  babbage: { w: 1.02, jaw: 1.04, chin: 1.04, nose: 1.04, noseW: 1.08, bridge: 1.0, cheek: 1.0, brow: 1.1, lips: .85, eyeH: .9, smile: .05 },
  edison: { w: 1.02, jaw: 1.05, chin: 1.0, nose: 1.0, noseW: 1.1, bridge: .95, cheek: 1.05, brow: 1.1, lips: .9, eyeH: .92, smile: .2 },
  bell: { w: 1.0, jaw: 1.0, chin: 1.0, nose: 1.06, noseW: 1.05, bridge: 1.05, cheek: 1.0, brow: 1.1, lips: .9, eyeH: .9, smile: .15 },
  torvalds: { w: 1.03, jaw: 1.02, chin: .95, nose: .98, noseW: 1.1, bridge: .95, cheek: 1.08, brow: 1.0, lips: .95, eyeH: .95, smile: .35 },
  bernerslee: { w: .95, jaw: .92, chin: 1.0, nose: 1.05, noseW: .95, bridge: 1.1, cheek: .95, brow: 1.05, lips: .9, eyeH: 1.0, smile: .4 },
  pichai: { w: 1.0, jaw: .98, chin: .95, nose: 1.02, noseW: 1.05, bridge: .95, cheek: 1.05, brow: 1.0, lips: 1.0, eyeH: .98, smile: .55 } };
function headParams(key, spec) {
  const age = HEAD_AGE[key] ?? HEAD_DEFAULT.age, hero = HERO_HEADS[key] || HERO_EXTRA[key];
  if (hero) { const o = Object.assign({}, HEAD_DEFAULT, { age }, hero); delete o.noGlasses; if (HERO_EXTRA[key] && spec.gender === 'f') o.neck = .041; return o; }
  let hsh = 0; for (const ch of key) hsh = (hsh * 31 + ch.charCodeAt(0)) | 0;
  const r = (i, a) => 1 + (((hsh >> (i * 3)) & 7) / 7 - .5) * a;
  const F = spec.gender === 'f';
  return Object.assign({}, HEAD_DEFAULT, { w: (F ? .95 : 1) * r(0, .08), jaw: (F ? .9 : 1) * r(1, .1), chin: r(2, .2), nose: (F ? .95 : 1) * r(3, .1), noseW: (F ? .9 : 1) * r(4, .16), bridge: r(5, .2), cheek: r(6, .2), brow: F ? .75 : r(7, .2), lips: F ? 1.15 : r(8, .2), neck: F ? .041 : .047, age, smile: +(.18 + (((hsh >> 9) & 7) / 7) * .32).toFixed(2) });
}
// skin micro-detail: pores and fine creases as a tileable normal map (face UVs are box-mapped, ~0.25 mm per texel)
function poreTex() {
  if (TEX_CACHE.pores) return TEX_CACHE.pores;
  const S = 256, h = new Float32Array(S * S), id = (x, y) => ((y + S) % S) * S + ((x + S) % S);
  for (let i = 0; i < 2600; i++) { const cx = rand(S) | 0, cy = rand(S) | 0, r = rand() < .8 ? 1 : 2, d = rand(.5, 1); for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) h[id(cx + x, cy + y)] -= d * (1 - (x * x + y * y) / (r * r + 1)); }
  for (let i = 0; i < 90; i++) { let x = rand(S), y = rand(S); const a = rand(6.28); for (let k = 0; k < 14; k++) { h[id(x | 0, y | 0)] -= .35; x += Math.cos(a) * 1.3; y += Math.sin(a) * 1.3; } } // fine creases
  for (let i = 0; i < S * S; i++) h[i] += rand(-.12, .12);
  const c = document.createElement('canvas'); c.width = c.height = S; const x2 = c.getContext('2d'), img = x2.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let nx = (h[id(x - 1, y)] - h[id(x + 1, y)]) * 1.3, ny = (h[id(x, y - 1)] - h[id(x, y + 1)]) * 1.3; const l = Math.hypot(nx, ny, 1), p = (y * S + x) * 4;
    img.data[p] = (nx / l * .5 + .5) * 255; img.data[p + 1] = (ny / l * .5 + .5) * 255; img.data[p + 2] = (1 / l * .5 + .5) * 255; img.data[p + 3] = 255; }
  x2.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.repeat.set(.45, .45); t.anisotropy = 4;
  return (TEX_CACHE.pores = t);
}
// iris in polar layout (top row = pupil centre, bottom = limbal ring) for a cap that hugs the eyeball
const IRIS_TEX = {};
function irisTex(col) {
  if (IRIS_TEX[col]) return IRIS_TEX[col];
  return (IRIS_TEX[col] = canvasTex(64, 128, (x, w, h) => {
    const c = new THREE.Color(col), hsl = {}; c.getHSL(hsl);
    for (let y = 0; y < h; y++) {
      const r = y / h;
      if (r < .36) x.fillStyle = '#060506';
      else { const t = (r - .36) / .64, l = clamp(hsl.l * (1.35 - .6 * t) + (t > .86 ? -.12 : 0), .02, .7); x.fillStyle = `hsl(${hsl.h * 360},${hsl.s * 100}%,${l * 100}%)`; }
      x.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 220; i++) { const xx = rand(w); x.strokeStyle = rand() < .5 ? `rgba(255,240,220,${rand(.05, .2)})` : `rgba(0,0,0,${rand(.08, .26)})`; x.lineWidth = rand(.5, 1.4); x.beginPath(); x.moveTo(xx, h * .37); x.quadraticCurveTo(xx + rand(-3, 3), h * .65, xx + rand(-2, 2), h * .95); x.stroke(); } // radial fibres
    x.fillStyle = `hsla(${hsl.h * 360 + 20},${hsl.s * 60}%,${Math.min(80, hsl.l * 150 + 18)}%,.35)`; for (let i = 0; i < 24; i++) x.fillRect(rand(w), h * rand(.42, .52), rand(2, 5), rand(2, 5)); // collarette ring
    for (let i = 0; i < 18; i++) { x.fillStyle = `rgba(0,0,0,${rand(.15, .35)})`; x.fillRect(rand(w), h * rand(.5, .8), rand(1.5, 3.5), rand(3, 7)); } // crypts
    const g = x.createLinearGradient(0, h * .8, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.88)'); x.fillStyle = g; x.fillRect(0, h * .8, w, h * .2); // limbal ring
  }));
}
// sphere cap (pole facing +z) used for the iris and cornea
function capGeo(r, ang, seg = 28) { const g = new THREE.SphereGeometry(r, seg, 8, 0, Math.PI * 2, 0, ang); g.rotateX(Math.PI / 2); return g; }
// brow made of short hair strokes in 3 staggered rows: thick at the inner end (strokes point up), thin and flat at the tail
function browStrokes(bg, pts, bw, mat, s) {
  const geo = new THREE.CapsuleGeometry(1, 1, 2, 5); // unit stroke, scaled per hair (shared geometry, merged later)
  for (let row = -1; row <= 1; row++) for (let i = 0; i < 13; i++) {
    const u = (i + (row === 0 ? .5 : 0)) / 13, k = u * 7, a = pts[Math.min(6, k | 0)], b = pts[Math.min(7, (k | 0) + 1)], t = k - (k | 0);
    const p = [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + row * .0012 * bw * (1 - u * .5), lerp(a[2], b[2], t) - Math.abs(row) * .0003];
    const ang = lerp(.62, .1, Math.pow(u, .6)) + row * .07, len = lerp(.0068, .005, u) * Math.min(1.25, bw), r = lerp(.00105, .0007, u) * Math.min(1.3, bw);
    if (u > .9 && row !== 0) continue; // tail thins out
    const o = new THREE.Mesh(geo, mat); o.position.set(p[0], p[1], p[2]); o.scale.set(r, len * .5, r * .55);
    o.rotation.set(0, 0, -s * (Math.PI / 2 - ang)); bg.add(o);
  }
}
// thin capsule between two points (brows, lash lines)
function segMesh(parent, a, b, r0, mat) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const o = new THREE.Mesh(new THREE.CapsuleGeometry(r0, L, 3, 8), mat); o.position.copy(A).add(B).multiplyScalar(.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); parent.add(o); return o;
}

// skeleton (identical layout to makeHuman so poses, IK and hitboxes are shared), posed in the A-pose bind; returns bind-pose joint positions
function realSkeleton(spec, root, rig, j) {
  const F = spec.gender === 'f', B = spec.bulk || 1;
  const joint = (name, parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); j[name] = g; return g; };
  const hips = joint('hips', rig, 0, LEG.hip, 0), spine = joint('spine', hips, 0, .1, 0), chest = joint('chest', spine, 0, .2, 0);
  const neck = joint('neck', chest, 0, .27, 0); joint('head', neck, 0, .07, .005);
  for (const s of [1, -1]) { const L = s === 1 ? 'L' : 'R'; const sh = joint('sh' + L, chest, s * (F ? .17 : .205 * B), .2, 0); const el = joint('el' + L, sh, 0, -.28, 0); joint('ha' + L, el, 0, -.25, 0); }
  for (const s of [1, -1]) { const L = s === 1 ? 'L' : 'R'; const th = joint('th' + L, hips, s * LEG.thighX * (F ? .95 : B), LEG.thighY, 0); const kn = joint('kn' + L, th, 0, -LEG.L1, 0); joint('ft' + L, kn, 0, -LEG.L2, 0); }
  j.shL.rotation.z = .75; j.shR.rotation.z = -.75; j.thL.rotation.z = .06; j.thR.rotation.z = -.06;
  root.updateMatrixWorld(true);
  const J = {}; for (const n of JN) { const v = j[n].getWorldPosition(new THREE.Vector3()); rig.worldToLocal(v); J[n] = [v.x, v.y, v.z]; }
  return J;
}
// the sculpt jobs one fighter needs: [cache key, kind, args]
function realParts(spec, key, res) {
  const F = spec.gender === 'f', B = spec.bulk || 1, hp = headParams(key || '', spec), w = +(hp.w).toFixed(2), parts = [];
  const root = new THREE.Group(), rig = new THREE.Group(); root.add(rig);
  const top = spec.top || 'tee';
  parts.push([bodyKey(F, F ? 1 : B, res, top), 'body', [F, F ? 1 : B, realSkeleton(spec, root, rig, {}), res, { top }]]);
  parts.push([headKey(hp, res), 'head', [hp, res]]);
  parts.push([hairKey(spec.hairStyle || 'short', w, res), 'hair', [spec.hairStyle || 'short', w, res]]);
  if (spec.facial && spec.facial !== 'stubble') parts.push([beardKey(spec.facial, res), 'beard', [spec.facial, res]]);
  return parts;
}

// ---------- fewer draw calls: sibling meshes on the same joint with the same material become one mesh ----------
// (each fighter is ~65 small parts; every one cost a draw call in the main pass and again in the shadow pass)
// Anything the face/hand code moves on its own (lids, brows, eyes, mouth, fingers) is referenced from those objects and is left alone.
function mergeStaticMeshes(root, refRoots) {
  const keep = new Set(), seen = new Set();
  const walk = (v, d) => { if (!v || typeof v !== 'object' || seen.has(v) || d > 4) return; seen.add(v); if (v.isObject3D) { keep.add(v); return; } for (const k in v) walk(v[k], d + 1); };
  for (const r of refRoots) walk(r, 0);
  const groups = new Map();
  root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || keep.has(o) || o.children.length || !o.visible || Array.isArray(o.material) || o.morphTargetInfluences || !o.parent) return;
    const g = o.geometry, names = Object.keys(g.attributes).sort().join(','); if (g.morphAttributes && Object.keys(g.morphAttributes).length) return;
    const key = o.parent.uuid + '|' + o.material.uuid + '|' + names + '|' + (g.index ? 1 : 0) + '|' + o.castShadow + o.receiveShadow + o.renderOrder;
    (groups.get(key) || groups.set(key, []).get(key)).push(o);
  });
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const names = Object.keys(list[0].geometry.attributes), indexed = !!list[0].geometry.index;
    let nv = 0, ni = 0; for (const o of list) { nv += o.geometry.attributes.position.count; if (indexed) ni += o.geometry.index.count; }
    const out = new THREE.BufferGeometry(), arrs = {};
    for (const n of names) { const a = list[0].geometry.attributes[n]; arrs[n] = new Float32Array(nv * a.itemSize); }
    const idx = indexed ? (nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)) : null;
    let vo = 0, io = 0; const nm = new THREE.Matrix3();
    for (const o of list) {
      o.updateMatrix(); const g = o.geometry.clone(); g.applyMatrix4(o.matrix); // into the shared parent's space
      for (const n of names) { const a = g.attributes[n], sz = a.itemSize; for (let i = 0; i < a.count; i++) for (let c = 0; c < sz; c++) arrs[n][(vo + i) * sz + c] = a.getComponent(i, c); }
      if (indexed) { const ix = g.index; for (let i = 0; i < ix.count; i++) idx[io++] = ix.getX(i) + vo; }
      vo += g.attributes.position.count; g.dispose();
    }
    for (const n of names) out.setAttribute(n, new THREE.BufferAttribute(arrs[n], list[0].geometry.attributes[n].itemSize, list[0].geometry.attributes[n].normalized));
    if (idx) out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingSphere();
    const a = list[0], m = new THREE.Mesh(out, a.material); m.castShadow = a.castShadow; m.receiveShadow = a.receiveShadow; m.renderOrder = a.renderOrder; m.userData.merged = list.length;
    a.parent.add(m); for (const o of list) o.parent.remove(o);
  }
}

// ---------- one draw per hand: the palm and 10 finger segments become ONE skinned mesh ----------
// A bone sits on every finger group, so poseHand() keeps working unchanged (it rotates the groups; the bones follow).
// Each vertex belongs 100% to its segment's bone, so it looks exactly like the separate meshes did. Was 11 draws per hand.
function skinHand(hd, ha, mat) {
  const groups = [ha]; for (const f of hd.fingers) groups.push(f.base, f.mid); groups.push(hd.thumb.base, hd.thumb.mid);
  const parts = []; groups.forEach((g, bi) => { for (const o of g.children) if (o.isMesh && !o.isSkinnedMesh && o.material === mat && o.geometry.index && o.geometry.getAttribute('uv') && o.geometry.getAttribute('color')) parts.push([o, bi]); });
  if (parts.length < 3) return null;
  ha.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(ha.matrixWorld).invert(), rel = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  let nv = 0, ni = 0; for (const [o] of parts) { nv += o.geometry.attributes.position.count; ni += o.geometry.index.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), C = new Float32Array(nv * 3), SI = new Uint16Array(nv * 4), SW = new Float32Array(nv * 4), I = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const [o, bi] of parts) {
    const g = o.geometry, pa = g.attributes.position, na = g.attributes.normal, ua = g.attributes.uv, ca = g.attributes.color, ix = g.index;
    rel.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(rel);
    for (let i = 0; i < pa.count; i++) {
      const q = vo + i; v.fromBufferAttribute(pa, i).applyMatrix4(rel); P[q * 3] = v.x; P[q * 3 + 1] = v.y; P[q * 3 + 2] = v.z;
      v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); N[q * 3] = v.x; N[q * 3 + 1] = v.y; N[q * 3 + 2] = v.z;
      UV[q * 2] = ua.getX(i); UV[q * 2 + 1] = ua.getY(i); C[q * 3] = ca.getX(i); C[q * 3 + 1] = ca.getY(i); C[q * 3 + 2] = ca.getZ(i);
      SI[q * 4] = bi; SW[q * 4] = 1;
    }
    for (let i = 0; i < ix.count; i++) I[io++] = ix.getX(i) + vo;
    vo += pa.count; o.parent.remove(o); g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(UV, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(C, 3)); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingSphere();
  const bones = groups.map(g => { const b = new THREE.Bone(); g.add(b); return b; });
  const sk = new THREE.SkinnedMesh(geo, mat); sk.castShadow = sk.receiveShadow = true; sk.frustumCulled = false; ha.add(sk);
  ha.updateWorldMatrix(false, true); sk.bind(new THREE.Skeleton(bones));
  return sk;
}

// ---------- the realistic human (same joints/API as makeHuman) ----------
function makeRealHuman(spec, key) {
  const root = new THREE.Group(), rig = new THREE.Group(); rig.scale.setScalar(spec.scale || 1); root.add(rig);
  const j = {}, F = spec.gender === 'f', B = spec.bulk || 1, top = spec.top || 'tee', phys = GFX.level !== 'low';
  const coat = GFX.level === 'high' || GFX.level === 'ultra'; // MEDIUM: cloth sheen yes, clearcoat no (a second specular lobe per pixel; on skin it was barely visible)
  const cc = (o) => coat ? o : {};
  const mat = (o) => phys ? new THREE.MeshPhysicalMaterial(o) : new THREE.MeshStandardMaterial(o);
  const hairCol = new THREE.Color(spec.hair), browCol = new THREE.Color(spec.brow ?? spec.facialColor ?? spec.hair).multiplyScalar(spec.brow ? 1 : hairCol.getHSL({}).l > .45 ? .42 : .75);
  const M = {
    skin: mat({ color: spec.skin, roughness: .55, envMapIntensity: .45, ...(phys ? { sheen: .25, sheenColor: new THREE.Color(0xff9a80), sheenRoughness: .6, ...cc({ clearcoat: .04, clearcoatRoughness: .5 }) } : {}) }),
    face: mat({ color: 0xffffff, vertexColors: true, roughness: .5, envMapIntensity: .45, ...(phys ? { sheen: .3, sheenColor: new THREE.Color(0xff9a80), sheenRoughness: .55, ...cc({ clearcoat: .06, clearcoatRoughness: .45 }) } : {}) }),
    top: top === 'leather' ? mat({ color: spec.topColor, roughness: .46, metalness: 0, envMapIntensity: .55, ...(phys ? { ...cc({ clearcoat: .3, clearcoatRoughness: .42 }) } : {}) })
      : mat({ color: spec.topColor, roughness: top === 'suit' || top === 'uniform' ? .62 : .9, envMapIntensity: .5, ...(phys && top !== 'suit' ? { sheen: .45, sheenColor: new THREE.Color(spec.topColor).offsetHSL(0, 0, .22), sheenRoughness: .9 } : {}) }),
    inner: mat({ color: spec.inner ?? 0x2a2a2e, roughness: .95, envMapIntensity: .4, ...(phys ? { sheen: .35, sheenColor: new THREE.Color(spec.inner ?? 0x2a2a2e).offsetHSL(0, 0, .2), sheenRoughness: .85 } : {}) }),
    tie: new THREE.MeshStandardMaterial({ color: spec.tie ?? 0x6a1010, roughness: .45 }),
    pants: mat({ color: spec.pants, roughness: .88, envMapIntensity: .45, ...(phys ? { sheen: .3, sheenColor: new THREE.Color(spec.pants).offsetHSL(0, 0, .16), sheenRoughness: .8 } : {}) }), // cloth sheen: soft grazing-angle glow
    shoe: mat({ color: spec.shoe ?? 0x0c0c0e, roughness: .32, ...(phys ? { ...cc({ clearcoat: .6, clearcoatRoughness: .25 }) } : {}) }),
    sole: new THREE.MeshStandardMaterial({ color: spec.sole ?? 0x1e1e1e, roughness: .7 }),
    hair: mat({ color: spec.hair, roughness: .64, envMapIntensity: .4, ...(phys ? { sheen: .6, sheenColor: hairCol.clone().offsetHSL(0, 0, .18), sheenRoughness: .4 } : {}) }),
    facial: mat({ color: spec.facialColor ?? spec.hair, roughness: .7, ...(phys ? { sheen: .8, sheenColor: new THREE.Color(spec.facialColor ?? spec.hair), sheenRoughness: .4 } : {}) }),
    eye: new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: .3, clearcoat: .5, clearcoatRoughness: .15, envMapIntensity: .35 }),
    brow: mat({ color: browCol, roughness: .85 }),
    iris: new THREE.MeshStandardMaterial({ map: irisTex(spec.iris ?? 0x4a2c18), roughness: .35 }),
    cornea: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .16, roughness: 0, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 1.4, depthWrite: false }), // wet, reflective eye surface
    lash: new THREE.MeshStandardMaterial({ color: 0x120c0a, roughness: .8 }),
    lip: new THREE.MeshStandardMaterial({ color: 0x3a1a18, roughness: .7 }),
    mouthIn: new THREE.MeshStandardMaterial({ color: 0x2a0a0a, roughness: .9 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xbfc3ca, roughness: .3, metalness: 1 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xffc040, roughness: .25, metalness: 1 }),
    belt: new THREE.MeshStandardMaterial({ color: 0x15100c, roughness: .45 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: .5 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .2, metalness: .6 }),
    shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  };
  withNormal(M.top, top === 'leather' ? 'leather' : ['sweater', 'turtleneck', 'hoodie'].includes(top) ? 'knit' : 'fabric', 1, top === 'leather' ? .45 : .45);
  withNormal(M.pants, new THREE.Color(spec.pants).b > new THREE.Color(spec.pants).r * 1.15 ? 'denim' : 'fabric', 1.4, .5);
  withNormal(M.inner, 'fabric', 1, .35);
  if (phys) { withNormal(M.skin, 'skin', 1, .16); M.face.normalMap = poreTex(); M.face.normalScale = new THREE.Vector2(.2, .2); M.hair.map = hairColorTex(); withNormal(M.hair, 'hair', .35, hairCol.getHSL({}).l > .45 ? .28 : .5); withNormal(M.facial, 'hair', .4, 1); }
  for (const m of [M.skin, M.top, M.inner, M.pants, M.hair]) { m.vertexColors = true; addDefine(m, 'FIGHTER_AO'); } // baked AO lives in the vertex colours
  addDefine(M.skin, 'SKIN_SSS'); addDefine(M.face, 'SKIN_SSS');
  if (phys) { M.hair.anisotropy = .55; M.hair.anisotropyRotation = Math.PI / 2; M.hair.roughness = .5; } // stretched highlight along the strands (hair UVs run v along them)
  const add = (parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; };
  // the full-res sculpt is drawn only in the main pass; a coarse copy (~10x fewer triangles) casts its shadow
  const shadowOnly = (parent, geo) => { if (!geo) return; const o = new THREE.Mesh(geo, SHADOW_PROXY_MAT); o.castShadow = true; o.receiveShadow = false; o.userData.shadowProxy = true; parent.add(o); };
  const J = realSkeleton(spec, root, rig, j), { hips, spine, chest, head } = j;
  const body = realBody(F, F ? 1 : B, J, top);
  const bones = BODY_BONES.map(n => { const b = new THREE.Bone(); j[n].add(b); return b; });
  const skin = new THREE.SkinnedMesh(bodyRegions(body, spec), [M.skin, M.top, M.inner, M.pants]);
  skin.castShadow = false; skin.receiveShadow = true; skin.frustumCulled = false; rig.add(skin);
  const skinShadow = new THREE.SkinnedMesh(body.proxy, SHADOW_PROXY_MAT); skinShadow.castShadow = true; skinShadow.frustumCulled = false; skinShadow.userData.shadowProxy = true; rig.add(skinShadow);
  root.updateMatrixWorld(true); skin.bind(new THREE.Skeleton(bones)); skinShadow.bind(skin.skeleton, skin.bindMatrix);
  for (const n of ['shL', 'shR', 'thL', 'thR']) j[n].rotation.set(0, 0, 0);
  // ----- head -----
  const hp = headParams(key || '', spec), H = realHead(hp), sm = hp.smile;
  add(head, headColors(H, spec, hp), M.face).castShadow = false; shadowOnly(head, H.proxy);
  const face = { eyes: [], brows: [], lids: [], lows: [], mouth: null, open: null, real: true, lidBase: .2, squint: sm * .5, squint0: sm * .5 };
  // eyelids rotate around the eyeball centre (like a real lid): v = 0 wide open … 1 closed
  face.setLid = (v) => { for (const l of face.lids) l.rotation.x = lerp(-.6, .27, v); for (const l of face.lows) l.rotation.x = lerp(.41, .24, face.squint); };
  const skinTone = new THREE.Color(spec.skin);
  const lidGeo = (lower) => {
    const g = new THREE.SphereGeometry(.0127, 30, 10, 0, Math.PI * 2, lower ? Math.PI / 2 : 0, Math.PI / 2), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const y = Math.abs(g.attributes.position.getY(i)) / .0127, k = lower ? .92 - y * .04 : .86 + y * .08; col[i * 3] = skinTone.r * k; col[i * 3 + 1] = skinTone.g * k * .97; col[i * 3 + 2] = skinTone.b * k * .96; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.scale(1.16, 1, 1); return g;
  };
  const eyeGeo = (() => { const g = new THREE.SphereGeometry(.0118, 28, 18), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i) / .0118, x = Math.abs(g.attributes.position.getX(i)) / .0118, k = .86 - Math.max(0, y) * .22 - Math.max(0, -y) * .06, pk = Math.pow(x, 3); col[i * 3] = k * (.96 + pk * .08); col[i * 3 + 1] = k * (.89 - pk * .14); col[i * 3 + 2] = k * (.84 - pk * .14); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; })();
  for (const s of [-1, 1]) {
    const eye = new THREE.Group(); eye.position.set(s * .032, .1035, .0802); head.add(eye);
    add(eye, eyeGeo, M.eye);
    add(eye, capGeo(.01185, .47), M.iris);
    add(eye, capGeo(.0121, .62), M.cornea);
    add(eye, new THREE.SphereGeometry(.0007, 8, 6), M.shine, .0022, .0026, .0118);
    const up = new THREE.Group(); eye.add(up); add(up, lidGeo(false), M.face);
    const lash = add(up, new THREE.TorusGeometry(.0127, .00118, 5, 30, Math.PI), M.lash, 0, 0, 0, Math.PI / 2, 0, 0); lash.scale.set(1.16, 1, 1); // denser upper lash line frames the eye
    const lo = new THREE.Group(); eye.add(lo); add(lo, lidGeo(true), M.face);
    add(lo, new THREE.TorusGeometry(.0127, .0004, 4, 30, Math.PI), M.lash, 0, 0, 0, Math.PI / 2, 0, 0).scale.set(1.16, 1, 1);
    face.lids.push(up); face.lows.push(lo); face.eyes.push(eye);
    // brow: tapered hair strokes laid on the brow ridge
    const bg = new THREE.Group(), bc = [s * .033, .1295, 0]; bc[2] = surfZ(H.f, bc[0], bc[1]); bg.position.set(...bc); head.add(bg);
    const pts = []; for (let i = 0; i <= 7; i++) { const u = i / 7, dx = -.019 + u * .037, dy = .0022 - Math.pow((u - .55) / .55, 2) * .0052, x = s * (.033 + dx), y = .1295 + dy; pts.push([x - bc[0], y - bc[1], surfZ(H.f, x, y) + .0011 - bc[2]]); }
    const bw = (F ? .7 : 1.15) * hp.brow;
    browStrokes(bg, pts, bw, M.brow, s);
    face.brows.push(bg);
  }
  // mouth: a dark line in the lip groove that follows the smile, plus an interior that opens for shouts
  const mouth = new THREE.Group(); mouth.position.set(0, .0455, surfZ(H.f, 0, .0458)); head.add(mouth);
  const curve = [];
  for (let i = -6; i <= 6; i++) { const x = i / 6 * .0196, y = .0458 + sm * .0045 * (x / .0196) ** 2; curve.push(new THREE.Vector3(x, y - .0455, surfZ(H.f, x, y) + .0006 - mouth.position.z)); }
  
  face.open = add(mouth, ell(.0125, .0065, .005), M.mouthIn, 0, -.002, -.003); face.open.scale.y = .01; face.open.visible = false;
  face.mouth = mouth; face.setLid(face.lidBase);
  const hairG = realHair(spec.hairStyle || 'short', +(hp.w).toFixed(2)); if (hairG) { add(head, hairG, M.hair).castShadow = false; shadowOnly(head, hairG.userData.proxy); }
  const fh = spec.facial && spec.facial !== 'stubble' ? realFacialHair(spec.facial) : null; if (fh) { add(head, fh, M.facial).castShadow = false; shadowOnly(head, fh.userData.proxy); }
  if (spec.glasses && !(HERO_HEADS[key] && HERO_HEADS[key].noGlasses)) {
    const gz = surfZ(H.f, 0, .104) + .006;
    for (const s of [-1, 1]) {
      if (spec.glasses === 'round') add(head, new THREE.TorusGeometry(.019, .0016, 6, 24), M.glass, s * .032, .104, gz);
      else { const fr = new THREE.Group(); fr.position.set(s * .032, .104, gz); fr.scale.set(1.25, .72, 1); head.add(fr); add(fr, new THREE.TorusGeometry(.021, .0016, 4, 4), M.glass, 0, 0, 0, 0, 0, Math.PI / 4); }
      add(head, new THREE.BoxGeometry(.0025, .0025, .1), M.glass, s * .057, .107, gz - .05);
    }
    add(head, new THREE.BoxGeometry(.016, .0025, .0025), M.glass, 0, .106, gz + .001);
  }
  // ----- hands + shoes -----
  const hands = {};
  for (const s of [1, -1]) { const L = s === 1 ? 'L' : 'R'; hands[L] = buildHand(j['ha' + L], s, M, add, F ? .82 : .95); poseHand(hands[L], 0);
    if (['suit', 'uniform'].includes(top)) add(j['el' + L], new THREE.CylinderGeometry(.0335, .033, .022, 18, 1, true), M.inner, 0, -.236, 0).material.side = THREE.DoubleSide; } // shirt cuff showing past the jacket sleeve
  const shoe = realShoe(spec.shoeStyle || 'dress', F);
  for (const s of [1, -1]) { const L = s === 1 ? 'L' : 'R'; const ft = j['ft' + L]; add(ft, shoe.upper, M.shoe); add(ft, shoe.sole, M.sole); }
  // ----- clothing details -----
  const front = F ? .12 : .128 * B;
  // the sculpted chest's real front surface at (x, y) in chest space: trims used to sit at a fixed depth and floated 2-3 cm off the body
  const CY = J.chest[1], BP = body.P;
  const frontZ = (x, y, r = .013) => { const ry = CY + y; let best = -1; for (let v = 0; v < BP.length; v += 3) { const dx = BP[v] - x, dy = BP[v + 1] - ry; if (dx < r && dx > -r && dy < r && dy > -r && BP[v + 2] > best) best = BP[v + 2]; } return best > 0 ? best : front; };
  // collar, lapels, hems and cuffs are sculpted into the body (garmentAt); only hardware is added here
  if (top === 'leather') { // open biker jacket: zip teeth along both opening edges, slanted hand-warmer pocket welts
    for (const s of [-1, 1]) {
      for (let k = 0; k < 8; k++) { const y = -.17 + (k + .5) * .052, x = s * (.052 + (CY + y - 1.03) * .06 + .004); add(chest, new THREE.BoxGeometry(.004, .054, .003), M.metal, x, y, frontZ(x, y, .009) + .0005); }
      add(chest, new THREE.BoxGeometry(.055, .005, .003), M.dark, s * .115, -.03, frontZ(s * .115, -.03) + .0005, 0, 0, s * -.9); // pocket welt
    }
  }
  if (['suit', 'uniform'].includes(top)) {
    if (top === 'suit' && spec.tie !== null) { add(chest, new THREE.BoxGeometry(.03, .2, .008), M.tie, 0, .09, frontZ(0, .09, .03) + .004, -.06); add(chest, new THREE.BoxGeometry(.03, .025, .016), M.tie, 0, .2, frontZ(0, .2) + .004); }
    if (top === 'suit') for (let i = 0; i < 2; i++) add(chest, new THREE.CylinderGeometry(.0065, .0065, .003, 12), M.dark, 0, -.02 - i * .07, frontZ(0, -.02 - i * .07, .02) + .0025, Math.PI / 2); // jacket buttons
    if (top === 'uniform') for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { // lapel in 4 pieces that follow the chest's curve (one flat plank stuck out)
      const u = (k - 1.5) * .043, x = s * .05 - s * Math.sin(.32) * u, y = .15 + Math.cos(.32) * u;
      add(chest, new THREE.BoxGeometry(.05, .046, .005), M.top, x, y, frontZ(x, y, .012) + .0025, -.1, 0, s * .32);
    }
    if (top === 'uniform') for (let i = 0; i < 4; i++) for (const s of [-1, 1]) add(chest, new THREE.SphereGeometry(.008, 8, 6), M.gold, s * .03, .02 - i * .06, frontZ(s * .03, .02 - i * .06) + .002);
  }
  if (['dress', 'robe', 'labcoat'].includes(top)) {
    const open = top !== 'dress', len = top === 'dress' ? .64 : .62, r0 = .175, r1 = top === 'dress' ? .3 : .26;
    const g = new THREE.LatheGeometry([...Array(8)].map((_, i) => { const t = i / 7; return new THREE.Vector2(lerp(r0, r1, Math.pow(t, .8)), -t * len); }).reverse(), 28, open ? .45 : 0, open ? Math.PI * 2 - .9 : Math.PI * 2);
    if (!open) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), t = -y / len, a = Math.atan2(x, z), k = 1 + Math.sin(a * 13) * .045 * t; p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); } // soft folds
    const sk = add(hips, g, M.top.clone(), 0, .08, 0, 0, Math.PI, 0); sk.material.side = THREE.DoubleSide; // seam at the back
  }
  if (top === 'hoodie') add(chest, new THREE.TorusGeometry(.085, .04, 10, 20, Math.PI * 1.3), M.top, 0, .27, -.05, Math.PI / 2 + .3, 0, Math.PI * 1.15);
  if (top === 'tee') add(hips, new THREE.TorusGeometry(1, .07, 8, 32), M.belt, 0, .06, 0, Math.PI / 2).scale.set(.16 * (F ? 1.02 : B), .116 * (F ? 1.02 : B), .16);
  mergeStaticMeshes(root, [face, hands]);
  root.traverse(o => {
    if (!o.isMesh) return; o.frustumCulled = false; const g = o.geometry; if (g) g.userData.keep = g.userData.keep || false;
    if (o.material === SHADOW_PROXY_MAT) { o.userData.shadowProxy = true; return; } // (merged proxies lose the flag)
    // parts that share an AO material but have no baked AO (hands, collars, cuffs, skirts) get plain white vertex colours
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    if (g && !g.getAttribute('color') && ms.some(m => m && m.vertexColors)) g.setAttribute('color', aoColor(null, g.attributes.position.count));
  });
  for (const L of ['L', 'R']) skinHand(hands[L], j['ha' + L], M.skin);
  return { root, rig, j, M, face, hands, toy: false, real: true, skin };
}

