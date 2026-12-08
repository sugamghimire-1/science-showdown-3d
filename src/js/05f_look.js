// ===== 05f_look.js =====
// ---------- the look: filmic grade without a post pass, realistic-fighter skin and cloth, stage haze, model warm-up ----------
// texture sharpness at grazing angles (the floor, sleeves seen edge-on), scaled by level and capped at what the GPU allows
function gfxAniso() { return Math.min(renderer.capabilities.getMaxAnisotropy() || 1, GFX.level === 'low' ? 2 : GFX.level === 'medium' ? 8 : 16); }

// ---- 1. LOW/MEDIUM draw straight to the canvas (no post pass, no extra full-screen pass): the HIGH/ULTRA grade runs at the end of
// every material's shader instead: ACES, a touch less saturation, cool shadows / warm highlights, a gentle S-curve and a vignette.
// HIGH/ULTRA render into a target with material tone mapping off, so there the PostFX pass does all of this as before.
const SS_VIEW = { x: 0, y: 0 }; // 1 / drawing-buffer size. A plain object: three's uniform cloning keeps the reference, so one write reaches every material
for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u && !u.ssView) u.ssView = { value: SS_VIEW }; }
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  `uniform vec2 ssView;
vec3 ssFitC( vec3 v ) { vec3 a = v * ( v + 0.0245786 ) - 0.000090537; vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; return a / b; }
vec3 CustomToneMapping( vec3 color ) {
	if ( ssView.x > 0.0 ) { vec2 c = gl_FragCoord.xy * ssView - 0.5; color *= 1.0 - 0.3 * dot( c, c ) * 2.2; }
	float L = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ); color = mix( vec3( L ), color, 0.9 );
	color *= mix( vec3( 0.95, 1.0, 1.06 ), vec3( 1.05, 1.0, 0.93 ), smoothstep( 0.05, 0.6, L / ( 1.0 + L ) ) );
	color *= toneMappingExposure / 0.6;
	color = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ) * color;
	color = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 ) * ssFitC( color );
	color = saturate( color ); return mix( color, color * color * ( 3.0 - 2.0 * color ), 0.2 );
}`);
renderer.toneMapping = THREE.CustomToneMapping;
function gradeView() { const pr = renderer.getPixelRatio(); SS_VIEW.x = 1 / Math.max(1, Math.floor(VIEW.w * pr)); SS_VIEW.y = 1 / Math.max(1, Math.floor(VIEW.h * pr)); }

// ---- 2. the realistic (Blender / MakeHuman) fighters. Patched into three's lighting chunk behind #ifdefs, next to SKIN_SSS:
// MODEL_SKIN: a soft grazing-angle sheen (the fine hair on skin catches the light at the silhouette) on top of the SSS wrap
// MODEL_CLOTH: fabric sheen at grazing angles in the cloth's own colour (cotton and wool read as cloth, not plastic)
(() => {
  const C = THREE.ShaderChunk, a = '\t#ifdef SKIN_SSS\n';
  if (!C.lights_physical_pars_fragment.includes('MODEL_SKIN') && C.lights_physical_pars_fragment.includes(a))
    C.lights_physical_pars_fragment = C.lights_physical_pars_fragment.replace(a,
      '\t#if defined( MODEL_SKIN ) || defined( MODEL_CLOTH )\n\t\t{ float fv = 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ); float nw = saturate( dot( geometryNormal, directLight.direction ) * 0.6 + 0.4 );\n' +
      '\t\t#ifdef MODEL_SKIN\n\t\t  reflectedLight.directSpecular += directLight.color * mix( material.diffuseColor, vec3( 1.0, 0.86, 0.8 ), 0.55 ) * ( RECIPROCAL_PI * 0.55 * fv * fv * fv * nw );\n' +
      '\t\t#else\n\t\t  reflectedLight.directSpecular += directLight.color * ( material.diffuseColor * 0.9 + 0.05 ) * ( RECIPROCAL_PI * 0.9 * fv * fv * nw );\n\t\t#endif\n\t\t}\n\t#endif\n' + a);
})();
const TEX_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap'];
// called on every fighter built from an imported model (and on its warm-up copy, so both compile to the same shader)
function modelLook(h) {
  if (!h || !h.model) return; const an = gfxAniso();
  h.root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      const n = m.name || '';
      if (/\.skin$/.test(n)) { if (!m.defines || !('MODEL_SKIN' in m.defines)) addDefine(m, 'SKIN_SSS', 'MODEL_SKIN'); m.roughness = Math.max(m.roughness ?? .5, .48); }
      else if (/\.outfit$/.test(n) && !(m.metalness > .3)) { if (!m.defines || !('MODEL_CLOTH' in m.defines)) addDefine(m, 'MODEL_CLOTH'); m.roughness = Math.max(m.roughness ?? .8, .7); m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, .45); }
      else if (/\.hair$/.test(n)) m.envMapIntensity = Math.min(m.envMapIntensity ?? 1, .35); // hair cards: no mirror-like env sheen
      for (const s of TEX_SLOTS) { const t = m[s]; if (t && t.isTexture && t.anisotropy !== an) { t.anisotropy = an; if (t.version > 0) t.needsUpdate = true; } } // textures are shared by every copy of the model
    }
  });
}

// ---- 3. first fight with a model fighter: its shaders compile and its textures (~30 MB) upload WHILE the game waits for the model
// (RealGen.when / Models.prepare, i.e. on the select screen or the loading wait), not on the fight's first frame (was a 110+ ms freeze)
const _warmedModels = new Set();
{
  const prep = Models.prepare;
  Models.prepare = (keys) => prep(keys).then(() => warmModels(keys));
}
const _frame = () => new Promise(r => requestAnimationFrame(() => r()));
async function warmModels(keys) {
  if (GFX.style !== 'real') return;
  const todo = [...new Set(keys)].filter(k => k && CHARS[k] && Models.has(k) && !_warmedModels.has(k)); if (!todo.length) return;
  for (const k of todo) _warmedModels.add(k);
  const g = new THREE.Group(), texs = new Set(), insts = [];
  try {
    for (const k of todo) {
      const h = makeModelHuman(CHARS[k].spec, k); insts.push(h.modelInst); modelLook(h); addRim(h, CHARS[k].accent); g.add(h.root);
      h.root.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) for (const s of TEX_SLOTS) if (m[s] && m[s].isTexture && m[s].image) texs.add(m[s]); });
    }
    for (const i of insts) i.dispose(); // the warm copy never draws; its materials are left alive so the compiled programs stay referenced
    const prevRT = renderer.getRenderTarget(); let p = null;
    if (GFX.level === 'high' || GFX.level === 'ultra') renderer.setRenderTarget(composer.readBuffer); // those levels draw into a linear target
    try { p = renderer.compileAsync ? renderer.compileAsync(g, camera, scene) : (renderer.compile(g, camera, scene), null); } finally { renderer.setRenderTarget(prevRT); }
    for (const t of texs) { renderer.initTexture(t); await _frame(); } // one texture per frame: a short menu stutter at most, never one long freeze
    if (p) await Promise.race([p.catch(() => { }), new Promise(r => setTimeout(r, 3000))]);
  } catch (e) { console.warn('model warm-up failed', e); }
}

// ---- 4. stage atmosphere: two slow-drifting layers of mist behind the fighters (depth between the fight and the backdrop).
// Additive, no depth write, fogged; MEDIUM draws one layer, HIGH/ULTRA two, LOW none
let _hazeTex = null; const Haze = { m: [] };
function hazeTexture() {
  if (_hazeTex) return _hazeTex;
  const own = stageTexs; stageTexs = null; // shared by every arena: never freed with one
  try {
    _hazeTex = canvasTex(512, 128, (x, w, h) => {
      x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 70; i++) { // soft blobs, wrapped horizontally so the texture tiles
        const r = rand(18, 60), cx = rand(w), cy = h * (.45 + Math.random() * .5), a = rand(.05, .13);
        for (const ox of [-w, 0, w]) { const gr = x.createRadialGradient(cx + ox, cy, 0, cx + ox, cy, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(cx + ox - r, cy - r, r * 2, r * 2); }
      }
      x.globalCompositeOperation = 'destination-in'; const fade = x.createLinearGradient(0, 0, 0, h); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(.55, 'rgba(0,0,0,.8)'); fade.addColorStop(1, 'rgba(0,0,0,1)'); x.fillStyle = fade; x.fillRect(0, 0, w, h);
    });
    _hazeTex.wrapS = THREE.RepeatWrapping; _hazeTex.colorSpace = THREE.NoColorSpace;
  } finally { stageTexs = own; }
  return _hazeTex;
}
const _hzA = new THREE.Color(), _hzB = new THREE.Color();
function stageHaze(s) {
  Haze.m.length = 0; const L = GFX.level; if (L === 'low') return;
  const fogC = s.fog && s.fog.color ? s.fog.color : _hzB.set(0x000000);
  const c = _hzA.set(s.haze ?? 0x9aa4b4).lerp(fogC, .3), hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, Math.min(hsl.s, .25), Math.max(hsl.l, .45)); // a neutral mist leaning to the arena's fog colour
  const layers = L === 'medium' ? [[-5, .9, .2]] : [[-4.2, .7, .15], [-7.5, 1.6, .18]];
  for (const [z, y, op] of layers) {
    const t = hazeTexture().clone(); t.repeat.set(2.2, 1); t.needsUpdate = false; // shares the uploaded image; own offset per layer
    const m = new THREE.Mesh(new THREE.PlaneGeometry(70, 7), new THREE.MeshBasicMaterial({ map: t, color: c.clone(), transparent: true, opacity: op * (s.hazeK ?? 1), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true }));
    m.position.set(0, y + 1.6, z); m.renderOrder = -1; m.userData.v = (z > -6 ? .012 : -.008); s.group.add(m); Haze.m.push(m);
  }
  const su = stageUpdate; stageUpdate = (t) => { if (su) su(t); for (const m of Haze.m) m.material.map.offset.x = (t * m.userData.v) % 1; };
}
