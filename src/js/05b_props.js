// ===== 05b_props.js =====
// ---------- props for specials & ultimates ----------
const glowMat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: o < 1, opacity: o, blending: o < 1 ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: o >= 1 });
// Props are spawned and dropped all fight long (scene.remove, never disposed), so every GPU resource they use is made ONCE and
// shared: textures are cached by content, geometries are de-duplicated by shape. Materials stay per-instance (no GPU memory).
const PROP_TEX = {}, PROP_GEO = new Map();
function propTex(key, w, h, draw) { // cached canvas texture (not tied to an arena's lifetime)
  let t = PROP_TEX[key]; if (t) return t;
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.keep = true;
  return (PROP_TEX[key] = t);
}
function textTex(text, w = 512, h = 256, fg = '#fff', bg = null, font = 'bold 120px Bangers, Impact, sans-serif') {
  return propTex(['txt', text, w, h, fg, bg, font].join('|'), w, h, (x) => { if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = fg; x.shadowColor = fg; x.shadowBlur = 20; x.fillText(text, w / 2, h / 2); });
}
// swap every geometry in a freshly built prop for the cached twin of the same shape (type + parameters + bounds + vertex count)
const _pgBox = new THREE.Box3();
function shareGeometry(root) {
  root.traverse(o => {
    const g = o.geometry; if (!o.isMesh || !g || g.userData.keep) return;
    if (!g.boundingBox) g.computeBoundingBox(); _pgBox.copy(g.boundingBox);
    let p = ''; try { p = JSON.stringify(g.parameters || {}); } catch (e) { return; }
    const r = v => Math.round(v * 1e4), k = g.type + p + '|' + g.attributes.position.count + '|' + [_pgBox.min.x, _pgBox.min.y, _pgBox.min.z, _pgBox.max.x, _pgBox.max.y, _pgBox.max.z].map(r).join(',');
    const hit = PROP_GEO.get(k);
    if (hit) { o.geometry = hit; g.dispose(); } else { g.userData.keep = true; PROP_GEO.set(k, g); }
  });
  return root;
}
function textSprite(text, color = '#fff', scale = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(text, 1024, 256, color), transparent: true, depthWrite: false, toneMapped: false }));
  s.scale.set(4 * scale, 1 * scale, 1); return s;
}
// lightning: every bolt has its own random tube. Bolts are dropped with scene.remove (sometimes inside a parent group), so each
// frees its geometry when it is removed, and any bolt older than 3 s is freed anyway (three re-uploads it if it is still drawn)
const BOLTS = [];
function boltMesh(from, to, color = 0x9fd8ff, jag = .35) {
  const now = performance.now(); while (BOLTS.length && now - BOLTS[0].t > 3000) BOLTS.shift().g.dispose();
  const pts = [], n = 10;
  for (let i = 0; i <= n; i++) { const p = new THREE.Vector3().lerpVectors(from, to, i / n); if (i > 0 && i < n) p.add(new THREE.Vector3(rand(-jag, jag), rand(-jag, jag) * .4, rand(-jag, jag))); pts.push(p); }
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 20, .035, 5, false), m = new THREE.Mesh(g, glowMat(color));
  BOLTS.push({ g, t: now }); m.addEventListener('removed', () => g.dispose());
  return m;
}
const PROP_CACHE = {};
function makeProp(type, scale = 1, color = 0xffffff) {
  const g = new THREE.Group(); let m;
  const S = std;
  switch (type) {
    case 'gpu': return shareGeometry(makeGPU(scale));
    case 'chip': { const c = (PROP_TEX.chipTpl ||= makeChip()); const k = c.clone(); k.traverse(o => { if (o.isMesh) o.castShadow = true; }); return k; } // one shared die texture, not one per drop
    case 'rocket': return shareGeometry(makeRocket(scale));
    case 'starship': return shareGeometry(makeStarship());
    case 'apple': {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(.12, 20, 16), S({ color: 0xd01818, roughness: .35 })));
      g.children[0].scale.set(1, .9, 1);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(.008, .01, .07), S({ color: 0x4a2a10 })); st.position.y = .13; g.add(st);
      const lf = new THREE.Mesh(ell(.04, .008, .02), S({ color: 0x2a8a20 })); lf.position.set(.03, .14, 0); lf.rotation.z = .5; g.add(lf);
      break;
    }
    case 'spark': case 'orb': case 'warp': {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(.13, 18, 14), glowMat(0xffffff)));
      g.add(new THREE.Mesh(new THREE.SphereGeometry(.22, 18, 14), glowMat(color, .45)));
      if (type === 'warp') g.add(new THREE.Mesh(new THREE.TorusGeometry(.28, .02, 8, 30), glowMat(color)));
      if (type === 'spark') for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(.4, .015, .015), glowMat(color)); s.rotation.set(rand(3), rand(3), rand(3)); g.add(s); }
      g.spin = 6; break;
    }
    case 'glitch': {
      const t = propTex('p_glitch', 64, 64, (x) => { for (let i = 0; i < 64; i++) { x.fillStyle = pick(['#38e1ff', '#000', '#ff3cff', '#fff', '#062030']); x.fillRect((i % 8) * 8, Math.floor(i / 8) * 8, 8, 8); } });
      t.magFilter = THREE.NearestFilter;
      g.add(new THREE.Mesh(new THREE.BoxGeometry(.3, .3, .3), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }))); g.spin = 4; break;
    }
    case 'code': {
      const lines = ['10110101', 'MOV AX,1', 'if(x){', 'GOTO 10', '01001110', 'COMPILE', '0xDEADBEEF', 'return;'];
      m = new THREE.Mesh(new THREE.PlaneGeometry(.6, .3), new THREE.MeshBasicMaterial({ map: textTex(pick(lines), 512, 256, '#' + new THREE.Color(color).getHexString(), 'rgba(0,10,20,.7)', 'bold 64px monospace'), transparent: true, side: THREE.DoubleSide, toneMapped: false }));
      g.add(m); g.face = true; break;
    }
    case 'phone': {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(.09, .18, .012), S({ color: 0x18181c, metalness: .8, roughness: .2 })));
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(.08, .165), glowMat(0x6ab8ff)); sc.position.z = .007; g.add(sc); g.spin = 9; break;
    }
    case 'bluescreen': {
      const t = propTex('p_bluescreen', 512, 320, (x) => { x.fillStyle = '#1a5ad8'; x.fillRect(0, 0, 512, 320); x.fillStyle = '#fff'; x.font = 'bold 110px sans-serif'; x.fillText(':(', 40, 130); x.font = '26px sans-serif'; x.fillText('Your opponent ran into a problem', 40, 200); x.fillText('and needs to restart. 100% FROZEN', 40, 240); });
      g.add(new THREE.Mesh(new THREE.PlaneGeometry(.7, .44), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, toneMapped: false }))); g.face = true; break;
    }
    case 'bulb': {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(.1, 18, 14), glowMat(0xfff2a0)));
      g.add(new THREE.Mesh(new THREE.SphereGeometry(.16, 18, 14), glowMat(0xffe85a, .35)));
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.045, .04, .07, 12), S({ color: 0xb0a080, metalness: 1, roughness: .3 })); base.position.y = -.11; g.add(base); g.spin = 3; break;
    }
    case 'ring': for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.15 + i * .09, .015, 8, 30), glowMat(color)); r.rotation.y = Math.PI / 2; r.position.x = -i * .08; g.add(r); } break;
    case 'bubble': {
      const t = propTex('p_bubble', 512, 256, (x) => { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(10, 10, 492, 180, 40); x.fill(); x.beginPath(); x.moveTo(80, 185); x.lineTo(50, 250); x.lineTo(140, 185); x.fill();
        x.fillStyle = '#0a8a60'; x.font = 'bold 56px monospace'; x.fillText('> prompt_', 40, 120); });
      g.add(new THREE.Mesh(new THREE.PlaneGeometry(.6, .3), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, toneMapped: false }))); g.face = true; break;
    }
    case 'magnifier': {
      const r = new THREE.Mesh(new THREE.TorusGeometry(.12, .02, 10, 30), S({ color: 0xffcc33, metalness: .9, roughness: .2 })); g.add(r);
      g.add(new THREE.Mesh(new THREE.CircleGeometry(.11, 24), glowMat(0x9fe0ff, .5)));
      const h = new THREE.Mesh(new THREE.CylinderGeometry(.02, .025, .2), S({ color: 0x222 })); h.position.set(.13, -.13, 0); h.rotation.z = Math.PI / 4; g.add(h); g.spin = 5; break;
    }
    case 'like': {
      const sh = new THREE.Shape(); sh.moveTo(0, -.12); sh.bezierCurveTo(-.2, 0, -.12, .14, 0, .05); sh.bezierCurveTo(.12, .14, .2, 0, 0, -.12);
      g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .04, bevelEnabled: true, bevelSize: .01, bevelThickness: .01 }), glowMat(0x4a8cff))); break;
    }
    case 'gear': {
      const sh = new THREE.Shape(), n = 10;
      for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * Math.PI * 2, r = i % 2 ? .1 : .14; const a2 = a + Math.PI / (n * 2); if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); sh.lineTo(Math.cos(a2) * r, Math.sin(a2) * r); }
      const hole = new THREE.Path(); hole.absarc(0, 0, .04, 0, Math.PI * 2, true); sh.holes.push(hole);
      g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .04, bevelEnabled: false }), S({ color: 0xc8a040, metalness: 1, roughness: .3 }))); g.spin = 6; break;
    }
    case 'penguin': {
      const body = new THREE.Mesh(ell(.1, .15, .09), S({ color: 0x111111, roughness: .5 })); g.add(body);
      const belly = new THREE.Mesh(ell(.075, .12, .05), S({ color: 0xf2f2f2, roughness: .6 })); belly.position.z = .05; g.add(belly);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.07, 14, 10), S({ color: 0x111111 })); head.position.y = .17; g.add(head);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(.025, .06, 8), S({ color: 0xffb020 })); beak.position.set(0, .16, .075); beak.rotation.x = Math.PI / 2; g.add(beak);
      for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.012, 8, 6), S({ color: 0xffffff })); e.position.set(s * .025, .19, .06); g.add(e);
        const f = new THREE.Mesh(ell(.035, .01, .05), S({ color: 0xffb020 })); f.position.set(s * .04, -.15, .03); g.add(f); }
      break;
    }
    case 'globe': {
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(.5, 2), new THREE.MeshBasicMaterial({ color, wireframe: true, toneMapped: false })));
      g.add(new THREE.Mesh(new THREE.SphereGeometry(.47, 24, 16), glowMat(color, .25))); g.spin = 1.5; break;
    }
    case 'web': {
      const w = new THREE.Group();
      for (let i = 0; i < 4; i++) w.add(new THREE.Mesh(new THREE.TorusGeometry(.06 + i * .06, .006, 4, 12), glowMat(color)));
      for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(.5, .008, .008), glowMat(color)); s.rotation.z = i / 6 * Math.PI; w.add(s); }
      w.rotation.y = Math.PI / 2; g.add(w); g.spinX = 4; break;
    }
    case 'satellite': {
      g.add(new THREE.Mesh(new THREE.BoxGeometry(.6, .6, .8), S({ color: 0xd8c070, metalness: .9, roughness: .3 })));
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(1.6, .04, .6), S({ color: 0x1a2a6a, metalness: .6, roughness: .2, emissive: 0x0a1030 })); p.position.x = s * 1.15; g.add(p); }
      const d = new THREE.Mesh(new THREE.ConeGeometry(.3, .3, 20, 1, true), S({ color: 0xeeeeee, side: THREE.DoubleSide })); d.position.y = .45; g.add(d); break;
    }
    case 'money': {
      const t = propTex('p_money', 256, 128, (x) => { x.fillStyle = '#7fbf7a'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#2a5a2a'; x.lineWidth = 6; x.strokeRect(6, 6, 244, 116); x.fillStyle = '#1a4a1a'; x.font = 'bold 70px serif'; x.textAlign = 'center'; x.fillText('$100', 128, 90); });
      g.add(new THREE.Mesh(new THREE.PlaneGeometry(.32, .16), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .8 }))); g.flutter = true; break;
    }
    case 'moneystack': {
      const t = propTex('p_moneystack', 256, 128, (x) => { x.fillStyle = '#7fbf7a'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#1a4a1a'; x.font = 'bold 70px serif'; x.textAlign = 'center'; x.fillText('$$$', 128, 90); });
      g.add(new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.2), new THREE.MeshStandardMaterial({ map: t, roughness: .8 }))); break;
    }
    case 'bug': {
      g.add(new THREE.Mesh(ell(.06, .04, .09), S({ color: 0x2a3a10, roughness: .3, metalness: .4 })));
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .09), S({ color: 0x111 })); l.position.set(s * .06, -.02, (i - 1) * .04); l.rotation.z = s * 1.1; g.add(l); }
      for (const s of [-1, 1]) { const w = new THREE.Mesh(ell(.05, .005, .03), glowMat(0x9aff60, .5)); w.position.set(s * .05, .04, 0); g.add(w); }
      g.buzz = true; break;
    }
    case 'frame': {
      const t = propTex('p_frame', 512, 384, (x) => { const gr = x.createLinearGradient(0, 0, 0, 384); gr.addColorStop(0, '#5a7a9a'); gr.addColorStop(1, '#3a4a2a'); x.fillStyle = gr; x.fillRect(0, 0, 512, 384);
        x.fillStyle = '#3a2418'; x.beginPath(); x.ellipse(256, 230, 90, 140, 0, 0, Math.PI * 2); x.fill(); x.fillStyle = '#e0b890'; x.beginPath(); x.ellipse(256, 150, 55, 70, 0, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#2a1810'; x.beginPath(); x.ellipse(256, 115, 62, 50, 0, Math.PI, 0); x.fill(); x.fillStyle = '#5a3a2a'; x.fillRect(236, 175, 40, 6); });
      g.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 1.5), new THREE.MeshStandardMaterial({ map: t, roughness: .7 })));
      const fr = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.8, .15), S({ color: 0xc89a30, metalness: 1, roughness: .3 })); fr.position.z = -.08; g.add(fr); break;
    }
    case 'paint': { const c = pick([0xff3030, 0x30a0ff, 0xffd030, 0x30ff80, 0xff60e0]); g.add(new THREE.Mesh(new THREE.SphereGeometry(.12, 14, 10), S({ color: c, roughness: .2, emissive: c, emissiveIntensity: .4 }))); break; }
    case 'engine': {
      const brass = S({ color: 0xc8a040, metalness: 1, roughness: .3 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, .2, 1.2), brass); base.position.y = -.9; g.add(base);
      for (let c = 0; c < 5; c++) { const col = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.8), brass); col.position.set(-1 + c * .5, 0, 0); g.add(col);
        for (let k = 0; k < 6; k++) { const gr = makeProp('gear', 1.2); gr.rotation.x = Math.PI / 2; gr.position.set(-1 + c * .5, -.7 + k * .3, 0); g.add(gr); } }
      const top = base.clone(); top.position.y = .9; g.add(top); break;
    }
    case 'blackhole': {
      const bh = makeBlackHole(.22, { small: true, tilt: .35, spin: 2.5, gain: 1.25, glow: .5 }); g.add(bh); g.disk = bh.userData.bh.disk; break;
    }
    case 'rings': for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.6, .025, 8, 48), glowMat(color)); r.rotation.set(rand(3), rand(3), 0); g.add(r); } g.spinAll = true; break;
    case 'cage': g.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 1.4), new THREE.MeshBasicMaterial({ color, wireframe: true, toneMapped: false })));
      g.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 1.4), glowMat(color, .12))); break;
    case 'tower': {
      const metal = S({ color: 0x8a8a90, metalness: .9, roughness: .35 });
      const col = new THREE.Mesh(new THREE.CylinderGeometry(.18, .35, 4, 16), metal); col.position.y = 2; g.add(col);
      for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.TorusGeometry(.3, .04, 8, 24), S({ color: 0xc87a30, metalness: 1, roughness: .3 })); c.rotation.x = Math.PI / 2; c.position.y = .6 + i * .5; g.add(c); }
      const top = new THREE.Mesh(new THREE.TorusGeometry(.6, .25, 16, 32), metal); top.rotation.x = Math.PI / 2; top.position.y = 4.2; g.add(top);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(.5, 16, 12), glowMat(0x9fd8ff, .5)); glow.position.y = 4.2; g.add(glow); g.top = new THREE.Vector3(0, 4.2, 0); break;
    }
    case 'oldphone': {
      const black = S({ color: 0x111111, roughness: .3, metalness: .3 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, .9, 1.2), black); g.add(body);
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .06, 24), S({ color: 0xd8d8d8, metalness: .8, roughness: .2 })); dial.rotation.x = Math.PI / 2 - .4; dial.position.set(0, .2, .62); g.add(dial);
      const hand = new THREE.Mesh(new THREE.CapsuleGeometry(.18, 1.6, 6, 12), black); hand.rotation.z = Math.PI / 2; hand.position.y = .7; g.add(hand); break;
    }
    case 'ball': {
      const t = propTex('p_ball', 512, 256, (x) => { const cs = ['#e8453c', '#f9bb2d', '#3aa757', '#4285f4']; for (let i = 0; i < 4; i++) { x.fillStyle = cs[i]; x.fillRect(i * 128, 0, 128, 256); } });
      g.add(new THREE.Mesh(new THREE.SphereGeometry(.8, 32, 24), S({ map: t, roughness: .25, metalness: .2 })));
      g.add(new THREE.Mesh(new THREE.SphereGeometry(.84, 32, 24), glowMat(0xffffff, .12))); g.spin = 8; break;
    }
    case 'stock': {
      const sh = new THREE.Shape(); sh.moveTo(-.12, .6); sh.lineTo(.12, .6); sh.lineTo(.12, 0); sh.lineTo(.3, 0); sh.lineTo(0, -.4); sh.lineTo(-.3, 0); sh.lineTo(-.12, 0);
      g.add(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .12, bevelEnabled: true, bevelSize: .02, bevelThickness: .02 }), S({ color: 0xff2020, emissive: 0xaa0000, emissiveIntensity: .6, roughness: .3 })));
      const lbl = textSprite('-99%', '#ff4040', .35); lbl.position.y = .85; g.add(lbl); break;
    }
    case 'wings': {
      for (const s of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .45, 4, 1), new THREE.MeshStandardMaterial({ color: 0xe8d8b0, side: THREE.DoubleSide, roughness: .8, transparent: true, opacity: .9 }));
        w.position.x = s * .6; w.rotation.y = s * .2; g.add(w);
        for (let k = 0; k < 4; k++) { const rib = new THREE.Mesh(new THREE.BoxGeometry(.015, .45, .015), S({ color: 0x6a4a2a })); rib.position.set(s * (.15 + k * .3), 0, .01); g.add(rib); }
      }
      break;
    }
    case 'text': g.add(textSprite('E = mc²', '#fff3a0', 1)); break;
    default: g.add(new THREE.Mesh(new THREE.SphereGeometry(.15, 14, 10), glowMat(color)));
  }
  g.scale.multiplyScalar(scale);
  g.traverse(o => { if (o.isMesh && !(o.material && o.material.toneMapped === false)) o.castShadow = true; });
  return shareGeometry(g);
}
function animateProp(m, dt, t) {
  if (m.spin) m.rotation.y += m.spin * dt;
  if (m.spinX) m.rotation.x += m.spinX * dt;
  if (m.flutter) { m.rotation.x += 7 * dt; m.rotation.z = Math.sin(t * 9 + m.id) * .6; }
  if (m.buzz) m.position.y += Math.sin(t * 40 + m.id) * .01;
  if (m.disk) m.disk.rotation.z += 4 * dt;
  if (m.spinAll) m.children.forEach((c, i) => { c.rotation.x += (1 + i) * dt * 2; c.rotation.y += (2 - i * .5) * dt * 2; });
  if (m.face) m.quaternion.copy(camera.quaternion);
  if (m.fans) m.fans.forEach(f => f.rotation.y += 30 * dt);
}

