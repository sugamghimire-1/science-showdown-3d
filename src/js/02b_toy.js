// ===== 02b_toy.js =====
// ---------- toy-figure style: surface textures, big expressive heads, hands with fingers ----------
const TEX_CACHE = {};
// Procedural normal maps (height field -> normals) so cloth and leather catch the light like a real figure.
function normalTex(kind, size = 256) {
  if (TEX_CACHE['n_' + kind]) return TEX_CACHE['n_' + kind];
  const h = new Float32Array(size * size), idx = (x, y) => ((y + size) % size) * size + ((x + size) % size);
  const blob = (cx, cy, r, a) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = (x * x + y * y) / (r * r); if (d < 1) h[idx(cx + x, cy + y)] += a * (1 - d) * (1 - d); } };
  if (kind === 'leather') { for (let i = 0; i < 900; i++) blob(rand(size) | 0, rand(size) | 0, 2 + (rand(5) | 0), rand(-1, 1)); for (let i = 0; i < 40; i++) { let x = rand(size), y = rand(size), a = rand(6.3); for (let k = 0; k < 30; k++) { blob(x | 0, y | 0, 1, -.8); x += Math.cos(a) * 2; y += Math.sin(a) * 2; a += rand(-.4, .4); } } }
  else if (kind === 'denim') { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = Math.sin((x + y) * Math.PI * 2 / 6) * .6 + rand(-.25, .25); }
  else if (kind === 'knit') { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const u = x % 8, v = y % 10; h[y * size + x] = Math.cos((Math.abs(u - 4) / 4 + v / 10) * Math.PI) * .7 + rand(-.1, .1); } }
  else if (kind === 'hair') { for (let x = 0; x < size; x++) { const a = rand(-1, 1); for (let y = 0; y < size; y++) h[y * size + x] = a + Math.sin(y * .05 + x) * .1; } }
  else for (let i = 0; i < size * size; i++) h[i] = rand(-.4, .4); // fine fabric
  const c = document.createElement('canvas'); c.width = c.height = size; const x2 = c.getContext('2d'), img = x2.createImageData(size, size);
  const k = kind === 'leather' ? 2.2 : kind === 'hair' ? 1.4 : 1.6;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let nx = (h[idx(x - 1, y)] - h[idx(x + 1, y)]) * k, ny = (h[idx(x, y - 1)] - h[idx(x, y + 1)]) * k, nz = 1; const l = Math.hypot(nx, ny, nz);
    const p = (y * size + x) * 4; img.data[p] = (nx / l * .5 + .5) * 255; img.data[p + 1] = (ny / l * .5 + .5) * 255; img.data[p + 2] = (nz / l * .5 + .5) * 255; img.data[p + 3] = 255;
  }
  x2.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace;
  return (TEX_CACHE['n_' + kind] = t);
}
// Strand streaks for hair (multiplied with the hair colour)
function hairColorTex() {
  if (TEX_CACHE.hairc) return TEX_CACHE.hairc;
  const t = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { const v = 150 + (rand(105) | 0); x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = rand(1, 3); const sx = rand(w); x.beginPath(); x.moveTo(sx, 0); x.bezierCurveTo(sx + rand(-10, 10), h * .3, sx + rand(-10, 10), h * .7, sx + rand(-14, 14), h); x.stroke(); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return (TEX_CACHE.hairc = t);
}
function withNormal(m, kind, rep = 3, scale = .7) {
  if (GFX.level === 'low') return m;
  // one shared texture per (kind, repeat): every fighter used to clone its own, so each spawn uploaded ~8 more textures
  const key = 'nr_' + kind + '_' + rep; let t = TEX_CACHE[key];
  if (!t) { t = normalTex(kind).clone(); t.needsUpdate = true; t.repeat.set(rep, rep); TEX_CACHE[key] = t; }
  m.normalMap = t; m.normalScale = new THREE.Vector2(scale, scale); return m;
}

// ----- toy head: big round face, large eyes with highlights, eyelids, smile -----
function buildToyFace(H, spec, M, add, face, F) {
  add(H, ell(.104, .112, .106, 32), M.skin, 0, .112, -.004);            // cranium
  add(H, ell(.092, .078, .094, 28), M.skin, 0, .064, .012);              // full cheeks / jaw
  add(H, ell(.04, .03, .032), M.skin, 0, .03, .06);                      // chin
  add(H, ell(.019, .017, .019), M.skin, 0, .088, .108);                  // round button nose
  add(H, ell(.013, .022, .017), M.skin, 0, .102, .101);
  const blush = new THREE.MeshStandardMaterial({ color: 0xff8a80, transparent: true, opacity: .22, roughness: .8, depthWrite: false });
  for (const s of [-1, 1]) {
    add(H, ell(.016, .034, .026), M.skin, s * .104, .1, -.008);          // ears
    add(H, ell(.01, .02, .012), M.skin, s * .108, .098, -.004);
    add(H, ell(.024, .016, .01), blush, s * .055, .078, .09);            // rosy cheeks
    const eye = new THREE.Group(); eye.position.set(s * .038, .118, .088); H.add(eye);
    add(eye, ell(.024, .022, .014), M.eye);                              // sclera
    add(eye, ell(.014, .015, .006), M.iris, 0, -.001, .011);              // iris
    add(eye, ell(.007, .0075, .004), M.dark, 0, -.001, .016);             // pupil
    add(eye, new THREE.SphereGeometry(.0032, 8, 6), M.shine, s * -.005 + .003, .006, .019); // catch-light
    const lid = add(eye, new THREE.SphereGeometry(.0255, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.skin, 0, 0, -.001); lid.rotation.x = -.15; lid.scale.set(1, .2, .62);
    face.lids.push(lid); face.eyes.push(eye);
    face.brows.push(add(H, new THREE.CapsuleGeometry(.0065, .028, 4, 8), spec.hairStyle === 'bald' || spec.hairStyle === 'balding' ? M.facial : M.hair, s * .04, .152, .098, 0, 0, Math.PI / 2 + s * .12));
  }
  const mouth = new THREE.Group(); mouth.position.set(0, .05, .098); H.add(mouth);
  add(mouth, new THREE.TorusGeometry(.022, .0045, 6, 16, Math.PI * .8), M.lip, 0, .012, 0, 0, 0, Math.PI * 1.1); // smile
  face.mouth = mouth; face.toy = true;
}

// ----- hands with jointed fingers (fist / open / point) -----
// tapered finger segment hanging along -y: knuckle bulge at the top, rounded pad at the tip (no capsule "sausages")
function fingerSeg(len, r0, r1, tip) {
  const g = lathe(len + r0 * .7 + r1 * .7, tip
    ? [[0, .001], [.05, r0 * .78], [.14, r0], [.3, r0 * .93], [.62, r1 * 1.02], [.8, r1 * .96], [.9, r1 * .8], [.96, r1 * .55], [1, .001]]
    : [[0, .001], [.05, r0 * .8], [.15, r0 * 1.03], [.32, r0 * .94], [.7, r1], [.86, r1 * 1.02], [.95, r1 * .75], [1, .001]], 12);
  g.translate(0, r0 * .7, 0); g.scale(1, 1, .9); return g; // slightly flattened, like a real finger
}
// palm: a rounded box (superellipsoid) instead of an egg
function palmGeo(k) {
  const g = new THREE.SphereGeometry(1, 20, 14), p = g.attributes.position, sp = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, sp(p.getX(i), .8), sp(p.getY(i), .55), sp(p.getZ(i), .5));
  g.scale(.021 * k, .049 * k, .044 * k); g.computeVertexNormals(); return g;
}
function buildHand(ha, s, M, add, k) {
  add(ha, palmGeo(k), M.skin, 0, -.05 * k, .004);                              // palm
  add(ha, ell(.012 * k, .024 * k, .015 * k, 14), M.skin, -s * .007 * k, -.052 * k, .028 * k); // thumb pad (merged with the palm)
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const base = new THREE.Group(); base.position.set(0, -.093 * k, (i - 1.5) * .0215 * k + .004); ha.add(base);
    const len = [.03, .034, .032, .026][i] * k, r = [.0102, .0104, .0099, .0088][i] * k;
    add(base, fingerSeg(len, r, r * .93), M.skin);
    const mid = new THREE.Group(); mid.position.y = -len - .002 * k; base.add(mid);
    add(mid, fingerSeg(len * .95, r * .93, r * .8, true), M.skin);             // middle + tip phalanx
    fingers.push({ base, mid });
  }
  const tb = new THREE.Group(); tb.position.set(-s * .012 * k, -.03 * k, .04 * k); ha.add(tb);
  add(tb, fingerSeg(.03 * k, .0125 * k, .0112 * k), M.skin);
  const tm = new THREE.Group(); tm.position.y = -.036 * k; tb.add(tm);
  add(tm, fingerSeg(.024 * k, .0112 * k, .0094 * k, true), M.skin);
  return { fingers, thumb: { base: tb, mid: tm }, s };
}
// open: 0 = fist, 1 = flat hand; point: index finger straight
function poseHand(hd, open, point = 0) {
  const c = 1 - open, s = hd.s;
  hd.fingers.forEach((f, i) => {
    const cc = i === 1 && point > .5 ? 0 : c;
    f.base.rotation.set(open * (i - 1.5) * -.12, 0, -s * (cc * 1.75 + .05) - s * (open * (i - 1.5) * .04));
    f.mid.rotation.set(0, 0, -s * (cc * 1.95 + .1));
  });
  hd.thumb.base.rotation.set(-.5 - c * .9, 0, s * (.5 - c * 1.3));
  hd.thumb.mid.rotation.set(0, 0, -s * c * 1.1);
}

