// ===== 02e_models.js =====
// ---------- imported character models (rigged GLB) ----------
// Put a rigged humanoid at game/models/<fighterKey>.glb (shipped with the game) or in a "models" folder next to
// ScienceShowdown.exe (drop-in, no rebuild), e.g. models/jensen.glb, and that fighter uses it in the realistic style.
// The game keeps animating its own invisible skeleton (moves, IK, hit boxes and props all use it); just before each render the
// model's bones are posed to match it (retargeting). Works with the usual rigs: Mixamo, Unreal, Blender/Rigify, Character Creator,
// VRoid, in T-pose or A-pose, any scale (cm or m) and facing either way. Fighters without a model keep their sculpted look.
// Budget: keep a model under ~60k triangles and ~2k textures, or the laptop iGPU drops frames with two fighters on screen.
const Models = (() => {
  const src = {};               // fighter key -> { scene, tris }
  const live = new Set();       // bound instances that need syncing before a render
  const loader = new GLTFLoader();
  const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _va = new THREE.Vector3(), _vb = new THREE.Vector3();

  // ---- bone names -> game joints ----
  const norm = (name) => {
    let n = String(name).split(/[:|]/).pop().toLowerCase();
    n = n.replace(/^(mixamorig\d*|cc_base_|bip0*1|j_bip_|def-|org-|mch-|armature_)/, '');
    return n;
  };
  const sideOf = (n) => {
    if (/(^|[_.\s-])(l|left)($|[_.\s-])|^left|left$/.test(n)) return 'L'; // names are lowercased already
    if (/(^|[_.\s-])(r|right)($|[_.\s-])|^right|right$/.test(n)) return 'R';
    if (n.includes('left')) return 'L'; if (n.includes('right')) return 'R';
    return '';
  };
  const baseOf = (n) => n.replace(/left|right/g, '').replace(/(^|[_.\s-])(l|r)(?=$|[_.\s-])/g, '$1').replace(/[^a-z0-9]/g, '').replace(/^0+/, '');
  const LIMB = { // base names per game joint (sided)
    sh: ['arm', 'upperarm', 'uparm', 'armupper'], el: ['forearm', 'lowerarm', 'elbow', 'armlower'], ha: ['hand', 'wrist'],
    th: ['upleg', 'thigh', 'upperleg', 'hip', 'legupper'], kn: ['leg', 'calf', 'shin', 'lowerleg', 'knee', 'leglower'], ft: ['foot', 'ankle'],
    toe: ['toebase', 'toe', 'toes', 'ball', 'toe0'],
  };
  function mapBones(rootObj) {
    const bones = []; rootObj.traverse(o => { if (o.isBone) bones.push(o); });
    const depth = (b) => { let d = 0; for (let p = b.parent; p; p = p.parent) d++; return d; };
    const info = bones.map(b => { const n = norm(b.name); return { b, side: sideOf(n), base: baseOf(n), d: depth(b) }; });
    const pick = (f) => info.filter(f).sort((a, b) => a.d - b.d)[0]?.b || null;
    const map = {};
    map.hips = pick(i => !i.side && /^(hips?|pelvis|roothips)$/.test(i.base));
    const spines = info.filter(i => !i.side && /^(spine\d*|chest|upperchest|torso\d*)$/.test(i.base)).sort((a, b) => a.d - b.d);
    if (spines.length) {
      map.spine = spines[0].b;
      const chest = spines.find(i => /chest/.test(i.base) && i.b !== map.spine) || (spines.length > 1 ? spines[spines.length - 1] : null);
      if (chest) map.chest = chest.b;
    }
    map.neck = pick(i => !i.side && /^neck\d*$/.test(i.base));
    map.head = pick(i => !i.side && /^head$/.test(i.base));
    for (const s of ['L', 'R']) for (const k in LIMB) { const b = pick(i => i.side === s && LIMB[k].includes(i.base)); if (b) map[k + s] = b; }
    // 'hip.L' style rigs name the thigh "hip": never let the pelvis and a thigh be the same bone
    return map;
  }
  const REQUIRED = ['hips', 'spine', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'thL', 'knL', 'ftL', 'thR', 'knR', 'ftR'];

  // Models are listed at start-up but only parsed when a fight needs them (each one decodes ~30 MB of textures),
  // and at most KEEP of them stay in memory.
  const avail = new Set(), lru = [], pending = {}; const KEEP = 4;
  async function init() {
    const app = window.ssApp; if (!app || !app.listModels) return [];
    let keys = []; try { keys = await app.listModels(); } catch (e) { return []; }
    for (const key of keys) { if (CHARS[key]) avail.add(key); else console.warn('model ' + key + '.glb: no fighter with that key'); }
    // pose the models right before any scene renders (after three has updated the game skeleton's world matrices)
    THREE.Scene.prototype.onBeforeRender = function () { if (live.size) for (const m of live) if (m.inScene(this)) m.sync(); };
    return [...avail];
  }
  async function load(key) {
    try {
      const bytes = await window.ssApp.readModel(key); if (!bytes) return;
      const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const gltf = await new Promise((res, rej) => loader.parse(buf, '', res, rej));
      const scene = gltf.scene || gltf.scenes[0], map = mapBones(scene), miss = REQUIRED.filter(n => !map[n]);
      if (miss.length) { console.warn('model ' + key + '.glb: rig not recognised (missing ' + miss.join(', ') + '), using the sculpted fighter'); avail.delete(key); return; }
      let tris = 0; scene.traverse(o => { if (o.isMesh) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
      if (tris > 80000) console.warn('model ' + key + '.glb has ' + Math.round(tris / 1000) + 'k triangles: aim for under 60k or fights may drop frames');
      src[key] = { scene, tris };
    } catch (e) { console.warn('model ' + key + '.glb failed to load', e); avail.delete(key); }
  }
  const top = (m) => { let o = m.root; while (o.parent) o = o.parent; return o; };
  function inUse(key) { for (const m of live) if (m.key === key) return true; return false; }
  function evict(keep) {
    for (const m of [...live]) if (top(m) !== scene) live.delete(m); // fighters already thrown away (or in a one-off preview scene)
    while (lru.length > KEEP) {
      const i = lru.findIndex(k => !keep.includes(k) && !inUse(k)); if (i < 0) return;
      const key = lru.splice(i, 1)[0], S = src[key]; delete src[key];
      if (S) S.scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material)) { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); } } });
    }
  }
  // load the models these fighters need (call before spawning them); resolves when they are ready
  function prepare(keys) {
    const want = keys.filter(k => k && avail.has(k));
    for (const k of want) { const i = lru.indexOf(k); if (i >= 0) lru.splice(i, 1); lru.push(k); }
    return Promise.all(want.map(k => src[k] ? null : (pending[k] ||= load(k).finally(() => { delete pending[k]; })))).then(() => evict(want));
  }
  const ready = (keys) => keys.every(k => !k || !avail.has(k) || !!src[k]);

  // ---- fists: curl the model's finger bones once (they ride along with the hand from then on) ----
  const FING = /(index|middle|ring|pinky|little|thumb)/;
  function curlFingers(model) {
    model.updateMatrixWorld(true);
    const bones = []; model.traverse(o => { if (o.isBone && FING.test(norm(o.name))) bones.push(o); });
    for (const s of ['L', 'R']) {
      const mine = bones.filter(b => sideOf(norm(b.name)) === s), find = (f) => mine.filter(b => norm(b.name).includes(f)).sort((a, b) => depthOf(a) - depthOf(b));
      const idx = find('index'), pk = find('pinky').length ? find('pinky') : find('little'), th = find('thumb');
      if (!idx.length || !pk.length) continue;
      if (idx.length >= 3) { const a = wpos(idx[1]).sub(wpos(idx[0])).normalize(), b = wpos(idx[2]).sub(wpos(idx[1])).normalize(); if (a.dot(b) < .6) continue; } // already a fist
      const side = wpos(pk[0]).sub(wpos(idx[0])).normalize(), thumbTip = th.length ? wpos(th[th.length - 1]) : null;
      const curl = (chain, angs, thumb) => {
        for (let i = 0; i < chain.length; i++) {
          const b = chain[i], kid = chain[i + 1] || b.children.find(c => c.isBone); model.updateMatrixWorld(true);
          const p0 = wpos(b), dir = kid ? wpos(kid).sub(p0).normalize() : new THREE.Vector3(0, 1, 0).applyQuaternion(b.getWorldQuaternion(_qa)).normalize();
          let palm = new THREE.Vector3().crossVectors(dir, side).normalize();
          if (thumbTip && palm.dot(thumbTip.clone().sub(wpos(idx[0]))) < 0) palm.negate();
          const axis = new THREE.Vector3().crossVectors(dir, palm).normalize(), q = new THREE.Quaternion().setFromAxisAngle(axis, angs[i] * (thumb ? .6 : 1));
          const wq = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(q);
          b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq));
        }
      };
      for (const f of ['index', 'middle', 'ring', pk === find('pinky') ? 'pinky' : 'little']) curl(find(f), [1.35, 1.6, 1.1]);
      // thumb: swing it across the curled fingers (toward the middle finger's middle knuckle), then bend its tip
      const mid = find('middle');
      if (th.length >= 2 && mid.length >= 2) {
        model.updateMatrixWorld(true);
        const b = th[0], from = wpos(th[th.length - 1]).sub(wpos(b)).normalize(), to = wpos(mid[1]).sub(wpos(b)).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(from, to); q.slerp(new THREE.Quaternion(), .25);
        const wq = b.getWorldQuaternion(new THREE.Quaternion()).premultiply(q); b.quaternion.copy(b.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq));
        curl(th.slice(1), [.35, .55]);
      }
    }
    model.updateMatrixWorld(true);
  }
  const wpos = (o) => o.getWorldPosition(new THREE.Vector3());
  const depthOf = (b) => { let d = 0; for (let p = b.parent; p; p = p.parent) d++; return d; };

  // ---- one fighter instance ----
  function bind(key, h) {
    const S = src[key], model = SkeletonUtils.clone(S.scene), wrap = new THREE.Group(); wrap.add(model); h.root.add(wrap);
    const map = mapBones(model), j = h.j;
    model.traverse(o => {
      if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone(); // own copy: rim colour and hit flash are per fighter
      for (const m of [].concat(o.material)) {
        if (m.envMapIntensity !== undefined) m.envMapIntensity = Math.min(m.envMapIntensity, .6);
        if (m.transparent || m.alphaTest > 0) { m.transparent = false; m.alphaTest = /beard/.test(m.name) ? .42 : .5; m.depthWrite = true; m.side = THREE.DoubleSide; } // hair cards: cut-out, no sorting
        if (/\.skin$/.test(m.name)) h.M.skin = m; else if (/\.hair$/.test(m.name)) h.M.hair = m;
      }
    });
    curlFingers(model); // open hands become fists (our Blender-built fighters already ship with fists and are left alone)
    // 1. game skeleton in its rest stance (identity joints: arms and legs straight down)
    for (const n of JN) j[n].quaternion.identity(); j.hips.position.set(0, LEG.hip, 0); h.root.updateMatrixWorld(true);
    const wp = (o) => o.getWorldPosition(new THREE.Vector3()), local = (v) => h.root.worldToLocal(v.clone());
    // 2. face the model along +z (game convention: the character's left is +x)
    wrap.updateMatrixWorld(true);
    if (wp(map.thL).x < wp(map.thR).x) { wrap.rotation.y = Math.PI; wrap.updateMatrixWorld(true); }
    // 3. scale so the hips sit at the game's hip height (feet then land on the floor), and stand it on the ground under the hips
    const box = new THREE.Box3().setFromObject(model, true), hipY = local(wp(map.hips)).y - local(_va.set(0, box.min.y, 0)).y;
    const gHip = local(wp(j.hips)).y, s = gHip / Math.max(hipY, 1e-4); wrap.scale.setScalar(s); wrap.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(model, true), hp = local(wp(map.hips));
    wrap.position.x -= hp.x; wrap.position.z -= hp.z; wrap.position.y -= local(_va.set(0, box2.min.y, 0)).y; wrap.updateMatrixWorld(true);
    // 4. bend the game skeleton into the model's rest pose (T or A), limb by limb, so both rests match
    const pairs = [['spine', 'chest'], ['chest', 'neck'], ['neck', 'head'], ['shL', 'elL'], ['elL', 'haL'], ['shR', 'elR'], ['elR', 'haR'], ['thL', 'knL'], ['knL', 'ftL'], ['thR', 'knR'], ['knR', 'ftR']];
    for (const [a, b] of pairs) {
      if (!map[a] || !map[b]) continue;
      const dG = wp(j[b]).sub(wp(j[a])).normalize(), dM = wp(map[b]).sub(wp(map[a])).normalize();
      const sw = new THREE.Quaternion().setFromUnitVectors(dG, dM), wq = j[a].getWorldQuaternion(new THREE.Quaternion()).premultiply(sw);
      j[a].quaternion.copy(j[a].parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq)); h.root.updateMatrixWorld(true);
    }
    // 5. per bone: the fixed rotation from game joint to model bone (C = inverse(joint) * bone), in this matched rest
    const order = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'elL', 'haL', 'shR', 'elR', 'haR', 'thL', 'knL', 'ftL', 'thR', 'knR', 'ftR'];
    const links = order.filter(n => map[n] && j[n]).map(n => ({ n, bone: map[n], j: j[n], C: j[n].getWorldQuaternion(new THREE.Quaternion()).invert().multiply(map[n].getWorldQuaternion(new THREE.Quaternion())) }));
    const hipOff = wp(map.hips).sub(wp(j.hips)); h.root.worldToLocal(hipOff.add(h.root.getWorldPosition(new THREE.Vector3()))); // offset in root space
    for (const n of JN) j[n].quaternion.identity(); // back to neutral; the Animator takes over from here
    const inst = {
      wrap, model, key, root: h.root,
      inScene(scene) { let o = h.root; while (o.parent) o = o.parent; return o === scene; },
      sync() {
        if (!wrap.visible || !h.root.visible) return;
        for (const L of links) {
          const want = L.j.getWorldQuaternion(_qa).multiply(L.C), par = L.bone.parent.getWorldQuaternion(_qb).invert();
          L.bone.quaternion.copy(par.multiply(want));
          if (L.n === 'hips') { L.j.getWorldPosition(_va); _vb.copy(hipOff).applyQuaternion(h.root.getWorldQuaternion(_qb)); _va.add(_vb); L.bone.parent.worldToLocal(_va); L.bone.position.copy(_va); }
        }
        wrap.updateMatrixWorld(true);
      },
      dispose() { live.delete(inst); },
    };
    live.add(inst);
    h.root.addEventListener('removed', () => live.delete(inst)); h.root.addEventListener('added', () => live.add(inst));
    return inst;
  }

  return { init, prepare, ready, has: (key) => !!src[key], available: (key) => avail.has(key), bind, info: () => Object.fromEntries(Object.entries(src).map(([k, v]) => [k, Math.round(v.tris)])), live, mapBones };
})();

// fights wait for their fighters' models the same way they wait for background sculpts
{ const when = RealGen.when, ready = RealGen.ready;
  RealGen.when = (keys, urgent) => Promise.all([when(keys, urgent), Models.prepare(keys.filter(Boolean))]).then(() => { });
  RealGen.ready = (keys) => ready(keys) && Models.ready(keys); }

// a fighter built around an imported model: the game's joints (invisible) + the model, with the same API as makeRealHuman
function makeModelHuman(spec, key) {
  const root = new THREE.Group(), rig = new THREE.Group(); rig.scale.setScalar(spec.scale || 1); root.add(rig);
  const j = {}; realSkeleton(spec, root, rig, j);
  const dummy = () => new THREE.Object3D();
  const face = { real: true, eyes: [], brows: [], lids: [], lows: [], mouth: dummy(), open: dummy(), lidBase: .2, squint: 0, squint0: 0, setLid() { } };
  const h = { root, rig, j, M: {}, face, hands: null, toy: false, real: true, model: true, skin: null };
  h.modelInst = Models.bind(key, h);
  return h;
}
