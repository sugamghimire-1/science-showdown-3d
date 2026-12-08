// ===== 05d_tex.js =====
// ---------- procedural texture lab: tileable fbm noise → realistic surfaces with matching bump (normal) and roughness maps ----------
// Everything is generated in code (no image files). Results are cached, so a stage only pays the cost the first time it loads.
const TEXLAB = {};
function makeNoise(seed, P) { // tileable value noise on a P×P lattice
  const g = new Float32Array(P * P); let s = (seed * 9301 + 49297) % 2147483647 || 1;
  for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647; }
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % P) + P) % P, y0 = ((yi % P) + P) % P, x1 = (x0 + 1) % P, y1 = (y0 + 1) % P;
    const a = g[y0 * P + x0], b = g[y0 * P + x1], c = g[y1 * P + x0], d = g[y1 * P + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
// fbm field in 0..1, tileable; base = lattice cells across the texture, sx/sy stretch (e.g. brushed metal, wood grain)
function fbm(W, H, base, oct, seed, sx = 1, sy = 1) {
  const out = new Float32Array(W * H), ns = [];
  for (let o = 0; o < oct; o++) ns.push(makeNoise(seed + o * 131, Math.max(1, Math.round(base * (1 << o)))));
  let mn = 1e9, mx = -1e9;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let v = 0, amp = .5; for (let o = 0; o < oct; o++) { const f = Math.max(1, Math.round(base * (1 << o))); v += ns[o](x / W * f * sx, y / H * f * sy) * amp; amp *= .5; }
    out[y * W + x] = v; if (v < mn) mn = v; if (v > mx) mx = v;
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn || 1);
  return out;
}
function texFrom(W, H, fill, srgb = true, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), img = x.createImageData(W, H), d = img.data;
  for (let y = 0, i = 0; y < H; y++) for (let xx = 0; xx < W; xx++, i += 4) { const p = fill(xx, y, y * W + xx); d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = 255; }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.anisotropy = texAniso();
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.userData.keep = true; return t; // cached for the session
}
// anisotropic filtering costs texture bandwidth on integrated graphics: 2x on LOW, 4x on MEDIUM, 8x above
const texAniso = () => GFX.level === 'low' ? 2 : GFX.level === 'medium' ? 4 : 8;
// normal map from a height field (Sobel), tileable
function heightNormal(h, W, H, strength, rep) {
  const at = (x, y) => h[((y + H) % H) * W + ((x + W) % W)];
  return texFrom(W, H, (x, y) => {
    const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
    const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
    let nx = -dx * strength, ny = dy * strength, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    return [(nx * .5 + .5) * 255, (ny * .5 + .5) * 255, (nz * .5 + .5) * 255];
  }, false, rep);
}
const hexRGB = (c) => { const k = new THREE.Color(c); return [k.r * 255, k.g * 255, k.b * 255]; };
const mixRGB = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mulRGB = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const texHit = (key, rep) => { const e = TEXLAB[key]; if (e) for (const t of Object.values(e)) t.repeat.set(rep[0], rep[1]); return e; }; // cache hit: skip the fbm noise work entirely
// builds {map, normalMap, roughnessMap} from per-pixel colour, height and roughness functions
function surface(key, W, H, rep, fn, nStrength = 2) {
  if (TEXLAB[key]) { for (const t of Object.values(TEXLAB[key])) t.repeat.set(rep[0], rep[1]); return TEXLAB[key]; }
  const col = new Array(W * H), hgt = new Float32Array(W * H), rgh = new Float32Array(W * H);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { const r = fn(x, y, i); col[i] = r[0]; hgt[i] = r[1]; rgh[i] = r[2]; }
  return (TEXLAB[key] = {
    map: texFrom(W, H, (x, y, i) => col[i], true, rep),
    normalMap: heightNormal(hgt, W, H, nStrength, rep),
    roughnessMap: texFrom(W, H, (x, y, i) => { const v = clamp(rgh[i], 0, 1) * 255; return [v, v, v]; }, false, rep),
  });
}
// apply a surface to a standard material (respects the LOW preset: colour only)
function withSurface(m, s, nScale = 1) {
  const an = texAniso(); for (const t of [s.map, s.normalMap, s.roughnessMap]) if (t && t.anisotropy !== an) { t.anisotropy = an; t.needsUpdate = true; } // follows the quality level (re-upload only on a change)
  m.map = s.map; if (GFX.level !== 'low') { m.normalMap = s.normalMap; m.normalScale = new THREE.Vector2(nScale, nScale); m.roughnessMap = s.roughnessMap; m.roughness = 1; }
  m.needsUpdate = true; return m;
}

// ----- the surfaces -----
function texConcrete(rep, tint = 0x8a8680, seed = 1, joints = 4) {
  { const e = texHit('concrete' + tint + seed + joints, rep); if (e) return e; }
  const W = 512, n = fbm(W, W, 4, 6, seed), st = fbm(W, W, 2, 4, seed + 7), sp = fbm(W, W, 64, 2, seed + 3), base = hexRGB(tint);
  return surface('concrete' + tint + seed + joints, W, W, rep, (x, y, i) => {
    const jx = Math.min(x % (W / joints), W / joints - x % (W / joints)), jy = Math.min(y % (W / joints), W / joints - y % (W / joints)), joint = Math.min(jx, jy) < 2 ? 1 : 0;
    const stain = clamp((st[i] - .55) * 3, 0, 1), k = .78 + n[i] * .32 - stain * .22 + (sp[i] - .5) * .12 - joint * .35;
    return [mulRGB(base, k), n[i] * .6 + sp[i] * .25 - joint * .8, .82 + n[i] * .14 - stain * .35];
  }, 3);
}
function texEpoxy(rep, tint = 0x6c747c, seed = 4) {
  { const e = texHit('epoxy' + tint, rep); if (e) return e; }
  const W = 512, n = fbm(W, W, 3, 5, seed), fl = fbm(W, W, 48, 2, seed + 1), sc = fbm(W, W, 6, 3, seed + 2, 1, 9), base = hexRGB(tint);
  // tyre arcs from test robots (tileable: circles centred inside the tile, wrapped)
  const arcs = [[150, 210, 120], [380, 330, 150], [260, 60, 90]], tyre = (x, y) => { let k = 0; for (const [cx, cy, r] of arcs) { const dx = Math.min(Math.abs(x - cx), W - Math.abs(x - cx)), dy = Math.min(Math.abs(y - cy), W - Math.abs(y - cy)), d = Math.abs(Math.hypot(dx, dy) - r); if (d < 5) k = Math.max(k, (1 - d / 5) * .5); } return k; };
  return surface('epoxy' + tint, W, W, rep, (x, y, i) => {
    const t = tyre(x, y) * clamp(n[i] * 1.6 - .2, 0, 1), s = clamp((sc[i] - .78) * 6, 0, 1) * .5;
    return [mulRGB(base, .9 + n[i] * .14 + (fl[i] - .5) * .06 - t * .22 + s * .12), n[i] * .12 + fl[i] * .05 - s * .1, .3 + n[i] * .25 + t * .3 + s * .2];
  }, 1.5);
}
function texPlanks(rep, tint = 0x6a4a2c, seed = 9) {
  { const e = texHit('planks' + tint, rep); if (e) return e; }
  const W = 512, H = 512, rows = 8, grain = fbm(W, H, 4, 5, seed, 1, 6), n = fbm(W, H, 8, 3, seed + 5), base = hexRGB(tint);
  return surface('planks' + tint, W, H, rep, (x, y, i) => {
    const r = Math.floor(y / (H / rows)), off = (r * 197) % W, px = (x + off) % W, seam = y % (H / rows) < 3 || px % 256 < 3 ? 1 : 0;
    const tone = .8 + ((r * 7919) % 13) / 13 * .35, g = Math.sin(grain[i] * 40 + px * .02) * .5 + .5;
    return [mulRGB(base, tone * (.82 + g * .22 + n[i] * .1) - seam * .5), g * .35 + n[i] * .2 - seam, .45 + g * .2 + seam * .3];
  }, 2.2);
}
function texPavers(rep, tint = 0xb8a88c, seed = 12) {
  { const e = texHit('pavers' + tint, rep); if (e) return e; }
  const W = 512, n = fbm(W, W, 6, 5, seed), big = fbm(W, W, 2, 3, seed + 2), base = hexRGB(tint), cw = 128, ch = 64;
  return surface('pavers' + tint, W, W, rep, (x, y, i) => {
    const r = Math.floor(y / ch), px = (x + (r % 2) * cw / 2) % W, c = Math.floor(px / cw), id = (r * 31 + c * 17) % 23;
    const gx = Math.min(px % cw, cw - px % cw), gy = Math.min(y % ch, ch - y % ch), grout = Math.min(gx, gy) < 3 ? 1 : 0, edge = Math.min(gx, gy) < 7 ? (7 - Math.min(gx, gy)) / 7 : 0;
    const k = .82 + id / 23 * .2 + n[i] * .18 - (big[i] > .62 ? (big[i] - .62) * .6 : 0);
    return [grout ? mulRGB(base, .45) : mulRGB(base, k), grout ? 0 : .6 + n[i] * .3 - edge * .3, grout ? .95 : .7 + n[i] * .2];
  }, 2.5);
}
function texMetalPlate(rep, tint = 0x4a525c, seed = 21) {
  { const e = texHit('metal' + tint, rep); if (e) return e; }
  const W = 512, br = fbm(W, W, 4, 5, seed, 8, 1), n = fbm(W, W, 3, 4, seed + 4), base = hexRGB(tint), P = 256;
  return surface('metal' + tint, W, W, rep, (x, y, i) => {
    const gx = Math.min(x % P, P - x % P), gy = Math.min(y % P, P - y % P), seam = Math.min(gx, gy) < 3 ? 1 : 0;
    const bolt = [[16, 16], [P - 16, 16], [16, P - 16], [P - 16, P - 16]].some(([bx, by]) => Math.hypot(x % P - bx, y % P - by) < 6) ? 1 : 0;
    const wear = clamp((n[i] - .6) * 2.5, 0, 1);
    return [mulRGB(base, .85 + br[i] * .25 + wear * .25 - seam * .5 + bolt * .3), br[i] * .15 - seam + bolt * .8, .38 + br[i] * .18 - wear * .15 + seam * .3];
  }, 2);
}
function texSand(rep, tint = 0xc0643a, seed = 31) {
  { const e = texHit('sand' + tint, rep); if (e) return e; }
  const W = 512, warp = fbm(W, W, 3, 4, seed), n = fbm(W, W, 10, 4, seed + 1), pb = fbm(W, W, 70, 1, seed + 2), base = hexRGB(tint);
  return surface('sand' + tint, W, W, rep, (x, y, i) => {
    const rip = Math.sin((y + warp[i] * 90) * .12) * .5 + .5, peb = pb[i] > .82 ? 1 : 0;
    return [mulRGB(base, .82 + rip * .12 + n[i] * .14 - peb * .25), rip * .5 + n[i] * .4 + peb * .6, .9 + n[i] * .08];
  }, 2.5);
}
function texGrass(rep, seed = 41) {
  { const e = texHit('grass' + seed, rep); if (e) return e; }
  const W = 512, n = fbm(W, W, 6, 5, seed), bl = fbm(W, W, 80, 2, seed + 1, 1, 3), dk = hexRGB(0x2f5a22), lt = hexRGB(0x6a8c3a);
  return surface('grass' + seed, W, W, rep, (x, y, i) => [mixRGB(dk, lt, clamp(n[i] * .7 + bl[i] * .5 - .1, 0, 1)), bl[i] * .7 + n[i] * .3, .92], 2.5);
}
function texGlassTower(seed = 51, tint = 0x6f8aa6) {
  if (TEXLAB['tower' + seed]) return TEXLAB['tower' + seed];
  const W = 256, H = 512, n = fbm(W, H, 2, 3, seed), base = hexRGB(tint), lit = hexRGB(0xf2dcae);
  const cols = 6, rows = 16, cw = W / cols, rh = H / rows; let s = seed;
  const on = []; for (let i = 0; i < cols * rows; i++) { s = (s * 16807) % 2147483647; on.push(s / 2147483647 < .05); }
  const col = new Array(W * H), rgh = new Float32Array(W * H), em = new Array(W * H);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const c = Math.floor(x / cw), r = Math.floor(y / rh), mull = x % cw < 2 || y % rh < 2 ? 1 : 0, sky = 1.1 - y / H * .45;
    const lw = on[r * cols + c] && !mull;
    col[i] = mull ? [38, 42, 48] : mulRGB(base, (.8 + n[i] * .1) * sky); rgh[i] = mull ? .5 : .04 + n[i] * .04; /* smooth glass reflects the sky */ em[i] = lw ? mulRGB(lit, .8) : [0, 0, 0];
  }
  return (TEXLAB['tower' + seed] = { map: texFrom(W, H, (x, y, i) => col[i]), roughnessMap: texFrom(W, H, (x, y, i) => { const v = rgh[i] * 255; return [v, v, v]; }, false), emissiveMap: texFrom(W, H, (x, y, i) => em[i]) });
}
// sky dome with fbm clouds and a sun glow (canvas row 0 = zenith, middle = horizon)
function cloudSky(o) {
  const W = GFX.level === 'low' ? 512 : 1024, H = W / 2, key = 'sky' + W + JSON.stringify(o); if (TEXLAB[key]) return TEXLAB[key];
  const n = fbm(W, H / 2, 6, 6, o.seed || 3, 1, 2.4), top = hexRGB(o.top), hor = hexRGB(o.horizon), gnd = hexRGB(o.ground ?? o.horizon), cl = hexRGB(o.cloud ?? 0xffffff), sh = hexRGB(o.cloudShade ?? 0x8a8a9a), sun = hexRGB(o.sun ?? 0xfff0d0);
  const sx = (o.sunAz ?? .25) * W, sy = (o.sunEl ?? .42) * H, sz = W / 1024; // sun / cloud-light sizes were tuned for 1024 wide
  const t = texFrom(W, H, (x, y) => {
    if (y > H / 2) return mixRGB(hor, gnd, Math.min(1, (y - H / 2) / (H * .12)));
    const v = y / (H / 2); let c = mixRGB(top, hor, Math.pow(v, 2.2));
    const dx = Math.min(Math.abs(x - sx), W - Math.abs(x - sx)), d = Math.hypot(dx, (y - sy) * 1.6);
    c = mixRGB(c, sun, clamp(Math.exp(-d / ((o.sunSize ?? 60) * sz)) * 1.1, 0, 1) * .9 + Math.exp(-d / (260 * sz)) * .25);
    const f = n[Math.min(H / 2 - 1, y) * W + x], cov = o.cover ?? .5, dens = clamp((f - (1 - cov)) * 3.2, 0, 1) * clamp((v - .08) * 4, 0, 1) * (1 - Math.pow(v, 6) * .6);
    const lightSide = clamp(1 - d / (500 * sz), 0, 1), cc = mixRGB(sh, cl, clamp(f * 1.4 - .2 + lightSide * .4, 0, 1));
    return mixRGB(c, cc, dens * (o.cloudAlpha ?? .9));
  });
  return (TEXLAB[key] = t);
}
function skyDome(o) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.MeshBasicMaterial({ map: cloudSky(o), side: THREE.BackSide, fog: false, depthWrite: false }));
  m.rotation.y = o.rot ?? 0; return m;
}

function rockGeo(r, seed = 1) {
  const g = new THREE.IcosahedronGeometry(r, 3), p = g.attributes.position, n = makeNoise(seed, 16), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const d = v.clone().normalize(); const k = 1 + (n(d.x * 3 + 8, d.y * 3 + d.z * 2 + 8) - .5) * .55 + (n(d.x * 9 + 3, d.z * 9 + 3) - .5) * .15; v.copy(d).multiplyScalar(r * k); v.y *= .72; p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
function rockMat(tint) { return withSurface(std({ color: 0xffffff }), texConcrete([2, 2], tint, 77, 1), 1.4); }

// warm the arena texture cache in idle moments after start-up, so the first visit to each arena (or scrolling through
// them on Stage Select) doesn't hitch. Keys/arguments must match the stage builders exactly.
function arenaTexJobs() { // shared by warmTextures (idle) and warmTexturesNow (loading screen); add new arena textures here
  return [() => texEpoxy([28, 28], 0x5e666e), () => texMetalPlate([16, 3], 0x5e6670, 23), () => texPlanks([1, 1], 0x8a6a40, 15),
    () => texMetalPlate([30, 30], 0x3c444e, 24), () => earthTex(), () => cloudSky({ top: 0x2a5aa8, horizon: 0xffcf9a, ground: 0x5a6048, cloud: 0xfff4e8, cloudShade: 0x9aa0b4, sun: 0xffe6b0, sunAz: .82, sunEl: .44, sunSize: 26, cover: .42, seed: 14 }),
    () => texPavers([30, 30], 0xbaa98a), () => texGrass([40, 15]), ...[14, 18, 16, 12, 26].map(w => () => texGlassTower(51 + w)), () => texPlanks([20, 20], 0x6a4428),
    () => texMetalPlate([100, 100], 0x2c333c, 22), () => cloudSky({ top: 0x16204a, horizon: 0xff9a5a, ground: 0x2a2026, cloud: 0xffc49a, cloudShade: 0x5a3c58, sun: 0xffd890, sunAz: .7, sunEl: .47, sunSize: 30, cover: .5, seed: 5 }),
    () => texConcrete([34, 34], 0x86807a, 2, 2), () => cloudSky({ top: 0x3a2622, horizon: 0xd8956a, ground: 0xa86848, cloud: 0xe8c4a4, cloudShade: 0x8a5a48, sun: 0xfff0e0, sunAz: .64, sunEl: .4, sunSize: 18, cover: .3, cloudAlpha: .45, seed: 8 }),
    () => texSand([60, 60], 0xc08a62, 31), () => texConcrete([2, 2], 0x7a3e26, 77, 1), () => texConcrete([2, 2], 0x4a4450, 77, 1)];
}
// loading screen: run every job back to back, yielding between them so the loader keeps animating; onStep(i, n) after each
async function warmTexturesNow(onStep) {
  const jobs = arenaTexJobs(), n = jobs.length;
  for (let i = 0; i < n; i++) { try { jobs[i](); } catch (e) { } if (onStep) try { onStep(i, n); } catch (e) { } await new Promise(r => setTimeout(r, 0)); }
}
function warmTextures() {
  const jobs = arenaTexJobs();
  // each job blocks ~100 ms: never during a fight screen (intro, rounds, KO cam), only on menus, and spaced out so menus stay fluid
  let i = 0; const next = () => { if (i >= jobs.length) return; if (game.screen === 'fight' || Replay.on) { setTimeout(next, 2000); return; } try { jobs[i++](); } catch (e) { } setTimeout(next, 450); };
  setTimeout(next, 500);
}

window.__tex = { TEXLAB, warmTexturesNow, arenaTexJobs }; // test hook (perf harness)

