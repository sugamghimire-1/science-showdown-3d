// ===== 02a_body.js =====
// ---------- procedural human body (clothes, hair, faces) ----------
// spec: { gender:'m'|'f', skin, hair, hairStyle, facial, facialColor, glasses:'round'|'rect', top, topColor(top), inner, tie, pants, shoe, sole, scale, bulk }
const SLEEVELESS_TOPS = new Set(['tee']);
function makeHuman(spec, key) {
  if (GFX.style === 'real') return Models.has(key) ? makeModelHuman(spec, key) : makeRealHuman(spec, key); // imported GLB model if there is one (02e_models.js)
  const root = new THREE.Group();
  const rig = new THREE.Group(); rig.scale.setScalar(spec.scale || 1); root.add(rig);
  const j = {}, F = spec.gender === 'f';
  const B = (spec.bulk || 1) * (F ? .88 : 1);
  const top = spec.top || 'tee';
  const phys = GFX.level !== 'low';
  const toy = (GFX.style || 'toy') === 'toy';
  const mat = (o, physical) => physical && phys ? new THREE.MeshPhysicalMaterial(o) : new THREE.MeshStandardMaterial(o);
  const M = {
    skin: toy
      ? mat({ color: spec.skin, roughness: .45, emissive: 0x4a1a0a, emissiveIntensity: .2, envMapIntensity: .55, ...(phys ? { clearcoat: .22, clearcoatRoughness: .55, sheen: .35, sheenColor: new THREE.Color(0xffa58a), sheenRoughness: .7 } : {}) }, true)
      : mat({ color: spec.skin, roughness: .6, emissive: 0x3a1408, emissiveIntensity: .25, envMapIntensity: .6, ...(phys ? { sheen: .25, sheenColor: new THREE.Color(0xff9a7a), sheenRoughness: .8 } : {}) }, true),
    shine: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    top: top === 'leather' ? mat({ color: spec.topColor, roughness: .48, metalness: 0, clearcoat: .35, clearcoatRoughness: .45, envMapIntensity: .6 }, true)
      : mat({ color: spec.topColor, roughness: top === 'suit' || top === 'uniform' ? .55 : .9, ...(phys && top !== 'suit' ? { sheen: .5, sheenColor: new THREE.Color(spec.topColor).offsetHSL(0, 0, .25), sheenRoughness: .9 } : {}) }, true),
    inner: new THREE.MeshStandardMaterial({ color: spec.inner ?? 0x2a2a2e, roughness: .85 }),
    tie: new THREE.MeshStandardMaterial({ color: spec.tie ?? 0x6a1010, roughness: .45 }),
    pants: new THREE.MeshStandardMaterial({ color: spec.pants, roughness: .82 }),
    shoe: mat({ color: spec.shoe ?? 0x0c0c0e, roughness: .35, clearcoat: .5 }, true),
    sole: new THREE.MeshStandardMaterial({ color: spec.sole ?? 0x161616, roughness: .7 }),
    hair: new THREE.MeshStandardMaterial({ color: spec.hair, roughness: .8, envMapIntensity: .4 }),
    facial: new THREE.MeshStandardMaterial({ color: spec.facialColor ?? spec.hair, roughness: .95 }),
    eye: new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: .2 }),
    iris: new THREE.MeshStandardMaterial({ color: spec.iris ?? 0x2a1a10, roughness: .1 }),
    lip: new THREE.MeshStandardMaterial({ color: spec.lip ?? (F ? 0xa83a40 : 0x8a4a40), roughness: .5 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xcfd3da, roughness: .25, metalness: 1 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xffc040, roughness: .25, metalness: 1 }),
    belt: new THREE.MeshStandardMaterial({ color: 0x15100c, roughness: .5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: .5 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .2, metalness: .6 }),
  };
  const add = (parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
  };
  const joint = (name, parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); j[name] = g; return g; };
  const longSleeve = !SLEEVELESS_TOPS.has(top);
  const T = M.top;
  // surface detail (normal maps): leather crinkle, knit, denim, fabric, hair strands
  withNormal(M.top, top === 'leather' ? 'leather' : ['sweater', 'turtleneck', 'hoodie'].includes(top) ? 'knit' : 'fabric', top === 'leather' ? 2 : 6, top === 'leather' ? .45 : .5);
  withNormal(M.pants, spec.pants && new THREE.Color(spec.pants).b > new THREE.Color(spec.pants).r * 1.15 ? 'denim' : 'fabric', 8, .55);
  withNormal(M.inner, 'fabric', 6, .4);
  if (phys) { M.hair.map = hairColorTex(); withNormal(M.hair, 'hair', 1, 1.2); M.hair.roughness = .6; }

  // ---------------- torso ----------------
  const hips = joint('hips', rig, 0, LEG.hip, 0);
  add(hips, ell(F ? .18 : .17 * B, .125, F ? .125 : .118 * B), M.pants, 0, -.02, 0);
  if (!['robe', 'dress'].includes(top)) {
    add(hips, new THREE.TorusGeometry(1, .08, 8, 32), M.belt, 0, .065, 0, Math.PI / 2).scale.set(F ? .168 : .158 * B, F ? .118 : .112 * B, .16);
    add(hips, new THREE.BoxGeometry(.05, .03, .012), M.metal, 0, .065, (F ? .12 : .118 * B));
  }
  const spine = joint('spine', hips, 0, .1, 0);
  const chest = joint('chest', spine, 0, .2, 0);
  const waistW = F ? .13 : .155 * B;
  add(spine, ell(waistW, .2, F ? .105 : .114 * B), top === 'leather' ? M.inner : T, 0, .05, 0);
  if (top === 'leather') { add(spine, ell(.16 * B, .2, .116 * B, 26), T, 0, .05, -.01); add(spine, ell(.06, .19, .06), M.inner, 0, .06, .07 * B); }
  if (top === 'hoodie') add(spine, new THREE.BoxGeometry(.2, .1, .02), T, 0, -.02, .112 * B); // front pocket
  add(chest, ell(F ? .175 : .205 * B, .175, F ? .125 : .13 * B, 26), T, 0, .1, 0);
  if (F) for (const s of [-1, 1]) add(chest, ell(.07, .065, .06), T, s * .065, .08, .085);
  add(chest, ell(F ? .13 : .16 * B, .06, .095 * B), T, 0, .24, -.01); // trapezius
  for (const s of [-1, 1]) add(chest, ell((F ? .07 : .088 * B), F ? .07 : .085, F ? .075 : .09), T, s * (F ? .165 : .19 * B), .205, 0); // shoulders
  const front = (F ? .125 : .13 * B);
  if (top === 'leather') {
    add(chest, ell(.075, .16, .07), M.inner, 0, .09, .07 * B);
    for (const s of [-1, 1]) {
      if (!toy) add(chest, new THREE.BoxGeometry(.07, .12, .012), T, s * .07, .2, .1 * B, -.35, 0, s * .45);
      // zipper tape with teeth down each open edge
      for (let i = 0; i < 14; i++) add(chest, new THREE.BoxGeometry(.008, .009, .006), M.metal, s * (.047 + (i % 2) * .003), .2 - i * .024, .118 * B + .003 - i * .0012, -.12, 0, s * .06);
      add(chest, new THREE.BoxGeometry(.05, .006, .004), M.dark, s * .13, .02, .122 * B, 0, s * -.3, 0); // pocket welt
    }
    add(chest, new THREE.TorusGeometry(.075, .02, 8, 24, Math.PI * 1.35), T, 0, .29, -.01, Math.PI / 2 - .2, 0, -Math.PI * .175).scale.set(1, 1, 1.6); // stand-up collar
    add(spine, new THREE.TorusGeometry(1, .09, 8, 28), T, 0, -.1, -.004, Math.PI / 2).scale.set(.162 * B, .118 * B, .25); // jacket hem band
  }
  if (top === 'suit' || top === 'uniform' || top === 'sweater') {
    // V opening with shirt (and tie for suits)
    add(chest, ell(.06, .13, .05), M.inner, 0, .14, front - .035);
    if (top === 'suit' && spec.tie !== null) add(chest, new THREE.BoxGeometry(.034, .2, .012), M.tie, 0, .08, front + .004, -.08);
    if (top !== 'sweater') for (const s of [-1, 1]) add(chest, new THREE.BoxGeometry(.06, .18, .01), T, s * .055, .14, front - .005, -.2, 0, s * .32);
    const btn = top === 'uniform' ? M.gold : M.dark;
    for (let i = 0; i < (top === 'uniform' ? 4 : 2); i++) add(chest, new THREE.SphereGeometry(.009, 8, 6), btn, top === 'uniform' ? .03 : 0, .02 - i * .06, front + .002);
    if (top === 'uniform') for (let i = 0; i < 4; i++) add(chest, new THREE.SphereGeometry(.009, 8, 6), btn, -.03, .02 - i * .06, front + .002);
  }
  if (top === 'shirt') { for (let i = 0; i < 4; i++) add(chest, new THREE.SphereGeometry(.007, 8, 6), M.metal, 0, .2 - i * .07, front + .003);
    for (const s of [-1, 1]) add(chest, new THREE.BoxGeometry(.06, .03, .02), T, s * .04, .265, .06, -.6, 0, s * .5); }
  if (top === 'tee') add(chest, new THREE.TorusGeometry(.055, .008, 6, 20), T, 0, .255, .045, Math.PI / 2 - .3);
  if (top === 'turtleneck') add(chest, new THREE.CylinderGeometry(.058, .066, .09, 16), T, 0, .29, 0);
  if (top === 'hoodie') { add(chest, new THREE.TorusGeometry(.09, .045, 10, 20, Math.PI * 1.3), T, 0, .27, -.05, Math.PI / 2 + .3, 0, Math.PI * 1.15);
    for (const s of [-1, 1]) add(chest, new THREE.CylinderGeometry(.004, .004, .14), M.inner, s * .03, .2, front + .005); }
  if (top === 'robe' || top === 'dress' || top === 'labcoat') {
    // long skirt / coat tails hanging from the waist (open at the front for coats)
    const open = top !== 'dress';
    const len = top === 'dress' ? .55 : .62, r0 = F ? .17 : .17 * B, r1 = top === 'dress' ? .3 : .26;
    const g = new THREE.LatheGeometry([...Array(8)].map((_, i) => { const t = i / 7; return new THREE.Vector2(lerp(r0, r1, Math.pow(t, .8)), -t * len); }).reverse(), 28, open ? .45 : 0, open ? Math.PI * 2 - .9 : Math.PI * 2);
    const skirt = add(hips, g, T, 0, .08, 0); skirt.material = T.clone(); skirt.material.side = THREE.DoubleSide;
    if (top === 'robe') add(hips, new THREE.TorusGeometry(1, .1, 8, 30), M.inner, 0, .07, 0, Math.PI / 2).scale.set(.17 * B, .12 * B, .2);
  }
  if (top === 'robe' && spec.inner != null) add(chest, ell(.05, .07, .03), M.inner, 0, .23, front - .02); // cravat / collar

  // ---------------- head ----------------
  const neck = joint('neck', chest, 0, .27, 0);
  add(neck, new THREE.CylinderGeometry(F ? .04 : .045, F ? .045 : .052, .12, 14), M.skin, 0, .02, 0);
  const head = joint('head', neck, 0, toy ? .035 : .07, toy ? .015 : .005);
  const hs = (F ? .94 : 1) * (toy ? 1.42 : 1);
  const H0 = new THREE.Group(); H0.scale.setScalar(hs); head.add(H0);
  const face = { eyes: [], brows: [], lids: [], mouth: null };
  if (toy) buildToyFace(H0, spec, M, add, face, F);
  else {
  add(H0, ell(.098, .115, .108, 28), M.skin, 0, .11, -.006);
  add(H0, ell(F ? .076 : .082, .07, .085), M.skin, 0, .058, .022); // jaw
  add(H0, ell(.034, .028, .03), M.skin, 0, .022, .072); // chin
  add(H0, ell(.016, .032, .022), M.skin, 0, .1, .1);
  add(H0, ell(.02, .016, .018), M.skin, 0, .082, .112);
  for (const s of [-1, 1]) {
    add(H0, ell(.012, .03, .022), M.skin, s * .097, .1, -.005);
    add(H0, ell(.017, .017, .012), M.eye, s * .036, .123, .093);
    add(H0, ell(.03, .012, .02), M.skin, s * .036, .1, .095);
    add(H0, new THREE.BoxGeometry(.036, .006, .012), F ? M.dark : M.belt, s * .036, .134, .1, 0, 0, s * -.12);
  }
  for (const s of [-1, 1]) {
    face.eyes.push(add(H0, ell(.01, .011, .006), M.iris, s * .036, .123, .104));
    face.brows.push(add(H0, new THREE.BoxGeometry(.04, F ? .006 : .009, .012), spec.facialColor && spec.hairStyle === 'bald' ? M.facial : M.hair, s * .038, .148, .1, 0, 0, s * -.08));
  }
  face.mouth = add(H0, new THREE.BoxGeometry(.042, .008, .01), M.lip, 0, .052, .096);
  }
  buildHair(H0, spec, M, add, toy);
  buildFacial(H0, spec, M, add);
  if (spec.glasses) buildGlasses(H0, spec.glasses, M, add, toy);

  // ---------------- arms ----------------
  const hands = {};
  for (const s of [1, -1]) {
    const L = s === 1 ? 'L' : 'R';
    const sh = joint('sh' + L, chest, s * (F ? .17 : .205 * B), .2, 0);
    const up = longSleeve ? T : M.skin, fo = longSleeve ? T : M.skin;
    const k = F ? .82 : B;
    add(sh, lathe(.28, [[0, .068 * k], [.25, .074 * k], [.55, .062 * k], [.9, .05 * (F ? .85 : 1)], [1, .048 * (F ? .85 : 1)]]), up);
    if (!longSleeve) add(sh, lathe(.15, [[0, .085 * B], [.5, .082 * B], [1, .076 * B]]), T);
    const el = joint('el' + L, sh, 0, -.28, 0);
    add(el, new THREE.SphereGeometry(F ? .042 : .049, 14, 10), up);
    add(el, lathe(.25, [[0, .05 * (F ? .85 : 1)], [.22, .056 * (F ? .85 : 1)], [.6, .043 * (F ? .85 : 1)], [1, .034 * (F ? .85 : 1)]]), fo);
    if (longSleeve) add(el, lathe(.035, [[0, .04], [1, .04]]), ['suit', 'uniform'].includes(top) ? M.inner : T, 0, -.21, 0);
    const ha = joint('ha' + L, el, 0, -.25, 0);
    hands[L] = buildHand(ha, s, M, add, (F ? .85 : 1) * (toy ? 1.18 : 1));
    poseHand(hands[L], 0);
  }
  // ---------------- legs ----------------
  for (const s of [1, -1]) {
    const L = s === 1 ? 'L' : 'R';
    const th = joint('th' + L, hips, s * LEG.thighX * (F ? .95 : B), LEG.thighY, 0);
    const lk = F ? .88 : B;
    add(th, new THREE.SphereGeometry(.1 * lk, 16, 12), M.pants);
    add(th, lathe(LEG.L1, [[0, .1 * lk], [.3, .098 * lk], [.75, .076 * (F ? .9 : 1)], [1, .064 * (F ? .9 : 1)]]), M.pants);
    const kn = joint('kn' + L, th, 0, -LEG.L1, 0);
    add(kn, new THREE.SphereGeometry(.064 * (F ? .9 : 1), 14, 10), M.pants);
    add(kn, lathe(LEG.L2, [[0, .064], [.25, .068], [.6, .055], [1, .05]].map(([t, r]) => [t, r * (F ? .88 : 1)])), M.pants);
    const ft = joint('ft' + L, kn, 0, -LEG.L2, 0);
    add(ft, ell(.052, .045, .125), M.shoe, 0, -.03, .045);
    add(ft, new THREE.BoxGeometry(.1, .025, .26), M.sole, 0, -.06, .045);
  }
  root.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return { root, rig, j, M, face, hands, toy };
}

function buildHair(H, spec, M, add, toy) {
  const st = spec.hairStyle || 'short', hm = M.hair;
  const R = toy ? 1.06 : 1;
  const cap = (th = 1.45, sx = .95, sy = 1.04, sz = 1.05, r = .113) => add(H, new THREE.SphereGeometry(r * R, 30, 18, 0, Math.PI * 2, 0, th), hm, 0, .118, -.01).scale.set(sx, sy, sz);
  const back = () => add(H, ell(.1 * R, .075, .07 * R), hm, 0, .12, -.055);
  switch (st) {
    case 'swept': // sculpted, swept-back silver hair with a side part and volume on top
      if (toy) { sculptHair(H, hm, add, { r: .118, vol: .22, front: .9, grooves: 26, depth: .018, part: -.35 }); back(); }
      else { cap(1.45, .94, 1.02, 1.05, .112); add(H, ell(.075, .03, .06), hm, 0, .21, .035, -.3); back(); }
      break;
    case 'quiff': if (toy) { sculptHair(H, hm, add, { r: .12, vol: .3, front: 1, grooves: 22, depth: .02, part: .5 }); back(); break; }
      cap(1.5, .95, 1.06, 1.05, .115); add(H, ell(.082, .04, .06), hm, .012, .215, .045, -.45, 0, .12); back(); break;
    case 'short': if (toy) { sculptHair(H, hm, add, { r: .116, vol: .09, front: .6, grooves: 34, depth: .01, theta: 1.4 }); back(); break; }
      cap(1.35); add(H, ell(.07, .022, .04), hm, 0, .2, .07, -.4); back(); break;
    case 'side': if (toy) { sculptHair(H, hm, add, { r: .117, vol: .12, front: .5, grooves: 28, depth: .013, part: -.6 }); back(); break; }
      cap(1.42); add(H, ell(.06, .03, .085), hm, -.035, .215, .005, 0, 0, .25); add(H, ell(.05, .025, .07), hm, .045, .21, .01, 0, 0, -.2); back(); break;
    case 'balding': add(H, new THREE.SphereGeometry(.114, 24, 12, Math.PI * .25, Math.PI * 1.5, 1.05, .85), hm, 0, .118, -.01); break;
    case 'bald': break;
    case 'wild': cap(1.4, .98, 1.04, 1.06, .115);
      for (let i = 0; i < 22; i++) { const a = rand(Math.PI * 2), e = rand(.2, 1.4); add(H, ell(rand(.03, .05), rand(.025, .045), rand(.03, .05)), hm, Math.sin(e) * Math.cos(a) * .12, .12 + Math.cos(e) * .11, Math.sin(e) * Math.sin(a) * .12 - .02); } break;
    case 'long': cap(1.5); back(); add(H, ell(.1, .13, .05), hm, 0, .02, -.07);
      for (const s of [-1, 1]) add(H, ell(.03, .11, .05), hm, s * .09, .04, -.02); break;
    case 'wig': cap(1.5, .98, 1.05, 1.06, .118);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add(H, new THREE.SphereGeometry(.036, 12, 10), hm, s * .1, .11 - i * .045, -.02 - i * .008);
      for (let i = 0; i < 3; i++) add(H, new THREE.SphereGeometry(.045, 12, 10), hm, (i - 1) * .06, .06, -.08); break;
    case 'bun': cap(1.5, .94, 1.0, 1.02, .112); add(H, new THREE.SphereGeometry(.05, 16, 12), hm, 0, .18, -.09); break;
    case 'curly': cap(1.4, .97, 1.03, 1.05, .114);
      for (let i = 0; i < 16; i++) { const a = rand(Math.PI * 2), e = rand(0, 1.1); add(H, new THREE.SphereGeometry(.028, 10, 8), hm, Math.sin(e) * Math.cos(a) * .105, .13 + Math.cos(e) * .1, Math.sin(e) * Math.sin(a) * .105 - .01); } break;
  }
}
// One-piece sculpted hair shell like a vinyl figure: volume swept up at the front, carved strand grooves, optional side part.
function sculptHair(H, m, add, o) {
  const g = new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, o.theta || 1.5), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const n = v.clone().normalize();
    const top = Math.max(0, n.y), front = Math.max(0, n.z), az = Math.atan2(n.x, n.z);
    let s = 1 + o.vol * Math.pow(top, 1.4) * (.35 + .65 * front * o.front);
    s += Math.sin(az * o.grooves + n.y * 3) * o.depth * Math.min(1, top * 1.6);           // strand grooves
    if (o.part) s -= Math.exp(-Math.pow((az - o.part) * 7, 2)) * .03 * top;                // side part
    const hl = o.hairline ?? .68; // keep the forehead clear: tuck the front edge inside the skull
    if (n.z > .15 && n.y < hl) s -= Math.min(1, (hl - n.y) / .1) * Math.min(1, (n.z - .15) / .2) * .2;
    v.copy(n).multiplyScalar(s); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const mesh = add(H, g, m, 0, .118, -.012); mesh.scale.set(o.r * .95, o.r * 1.0, o.r * 1.07); return mesh;
}
// a sculpted hair lock running from point a to point b
function clump(H, m, add, a, b, r) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A), len = d.length();
  const o = add(H, new THREE.CapsuleGeometry(r, len, 6, 12), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return o;
}
function buildFacial(H, spec, M, add) {
  const f = spec.facial; if (!f) return;
  const m = M.facial;
  if (f === 'stubble') add(H, ell(.084, .066, .084), new THREE.MeshStandardMaterial({ color: spec.facialColor ?? 0x3b2f2a, roughness: 1, transparent: true, opacity: .35 }), 0, .056, .024);
  if (f === 'mustache' || f === 'bushy' || f === 'beard' || f === 'fullbeard') add(H, ell(f === 'bushy' ? .045 : .036, f === 'bushy' ? .016 : .011, .016), m, 0, .068, .105);
  if (f === 'beard' || f === 'fullbeard') {
    add(H, ell(.086, .072, .086), m, 0, .05, .022).scale.y = f === 'fullbeard' ? 1.25 : 1;
    if (f === 'fullbeard') add(H, ell(.055, .07, .045), m, 0, -.02, .07);
    face_mouth_fix: H.children.forEach(c => { if (c.material === M.lip) c.position.z += .012; });
  }
  if (f === 'sideburns') for (const s of [-1, 1]) add(H, new THREE.BoxGeometry(.016, .07, .03), m, s * .092, .085, .01);
}
function buildGlasses(H, kind, M, add, toy) {
  const ex = toy ? .038 : .036, ey = toy ? .118 : .123, ez = toy ? .116 : .112, k = toy ? 1.3 : 1;
  const lens = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: .12, roughness: 0, metalness: 0, clearcoat: 1, depthWrite: false });
  for (const s of [-1, 1]) {
    if (kind === 'half') { // browline / half-rim: thick top bar, thin lower wire
      add(H, new THREE.TorusGeometry(.027 * k, .0055 * k, 6, 18, Math.PI), M.glass, s * ex, ey, ez).scale.set(1.15, .72, 1);
      add(H, new THREE.TorusGeometry(.027 * k, .0018 * k, 4, 18, Math.PI), M.metal, s * ex, ey, ez, 0, 0, Math.PI).scale.set(1.15, .72, 1);
    } else {
      const g = kind === 'round' ? new THREE.TorusGeometry(.022 * k, .003 * k, 6, 20) : new THREE.TorusGeometry(.026 * k, .003 * k, 4, 4);
      const r = add(H, g, M.glass, s * ex, ey, ez, 0, 0, kind === 'round' ? 0 : Math.PI / 4);
      if (kind !== 'round') r.scale.set(1.15, .75, 1);
    }
    add(H, new THREE.CircleGeometry(.026 * k, 20), lens, s * ex, ey, ez - .001).scale.set(1.15, kind === 'round' ? 1 : .75, 1);
    add(H, new THREE.BoxGeometry(.004, .004, .1), M.glass, s * (toy ? .1 : .062), ey + .006, ez - .05);
  }
  add(H, new THREE.BoxGeometry(.022 * k, .004, .004), M.glass, 0, ey + .003, ez + .001);
}

