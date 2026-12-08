// ===== 05_world.js =====
// ---------- renderer / scene ----------
const canvas = $('c');
// LOW draws without anti-aliasing: no 4x MSAA colour+depth buffer (on integrated graphics that is ~30 MB of shared system RAM
// and a resolve per frame). HIGH/ULTRA anti-alias in the post pass (FXAA); MEDIUM draws straight to the canvas and keeps MSAA.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: GFX.level !== 'low', powerPreference: 'high-performance', stencil: false });
// window size cached on resize: reading innerWidth/innerHeight inside the frame can force a style/layout flush after HUD writes
const VIEW = { w: innerWidth, h: innerHeight };
addEventListener('resize', () => { VIEW.w = innerWidth; VIEW.h = innerHeight; });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
// Filmic grade inside every material's own tone-mapping step (LOW/MEDIUM draw straight to the screen, with no post pass):
// the same ACES curve, grade (a touch less saturation, cool shadows, warm highlights), S-curve and vignette as the HIGH/ULTRA
// post pass, at zero extra cost: no full-screen pass, no extra render target. Imported GLB materials get it too.
// HIGH/ULTRA render into the composer's target, where three.js turns material tone mapping off, so nothing is applied twice.
const SS_VIEW = { value: new THREE.Vector2(0, 0) }; // 1/width, 1/height of the drawing buffer (0: no vignette)
{
  const C = THREE.ShaderChunk, from = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
  if (C.tonemapping_pars_fragment.includes(from)) C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(from, `uniform vec2 ssView;
vec3 ssFitT( vec3 v ) { vec3 a = v * ( v + 0.0245786 ) - 0.000090537; vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081; return a / b; }
vec3 CustomToneMapping( vec3 color ) {
	if ( ssView.x > 0.0 ) { vec2 c = gl_FragCoord.xy * ssView - 0.5; color *= 1.0 - 0.32 * dot( c, c ) * 2.2; }
	float L = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
	color = mix( vec3( L ), color, 0.9 ) * mix( vec3( 0.95, 1.0, 1.06 ), vec3( 1.05, 1.0, 0.93 ), smoothstep( 0.05, 0.6, L / ( 1.0 + L ) ) );
	color *= toneMappingExposure / 0.6;
	color = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ) * color;
	color = mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 ) * ssFitT( color );
	color = clamp( color, 0.0, 1.0 ); return mix( color, color * color * ( 3.0 - 2.0 * color ), 0.22 );
}`);
  // every material shares the one viewport uniform (a material's own onBeforeCompile still wins: it then just skips the vignette)
  const base = THREE.Material.prototype.onBeforeCompile;
  THREE.Material.prototype.onBeforeCompile = function (sh, r) { sh.uniforms.ssView = SS_VIEW; return base.call(this, sh, r); };
}
renderer.toneMapping = THREE.CustomToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, .05, 600);
camera.position.set(0, 1.5, 6);
const pmrem = new THREE.PMREMGenerator(renderer);
const baseEnv = pmrem.fromScene(new RoomEnvironment(), .04).texture; scene.environment = baseEnv;
let stageEnvRT = null;
// reflections + ambient light captured from the arena itself, so fighters and glossy floors pick up the stage's real colours
let envLevelLow = null; // which kind of environment map is current (LOW uses the cheap shared room one)
function stageEnvironment() {
  envLevelLow = GFX.level === 'low';
  if (!stageGroup || GFX.level === 'low') { scene.environment = baseEnv; return; }
  const tmp = new THREE.Scene(); tmp.background = scene.background;
  const lights = [hemi, key, rimA, rimB], parents = lights.map(l => l.parent);
  scene.remove(stageGroup); tmp.add(stageGroup); stageGroup.position.y = -1.3; lights.forEach(l => tmp.add(l));
  let rt = null; try { rt = pmrem.fromScene(tmp, .025, .1, 800); } catch (e) { rt = null; }
  lights.forEach((l, i) => (parents[i] || scene).add(l)); tmp.remove(stageGroup); stageGroup.position.y = 0; scene.add(stageGroup);
  if (stageEnvRT) stageEnvRT.dispose(); stageEnvRT = rt; scene.environment = rt ? rt.texture : baseEnv;
}
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .5, .42, .95);
{ const bs = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => bs(Math.max(2, Math.round(w * .5)), Math.max(2, Math.round(h * .5))); } // half-res bloom: ~2x cheaper, looks the same
composer.addPass(bloom);
// (no separate OutputPass: tone mapping + sRGB happen at the end of the PostFX pass, saving a full-screen pass per frame)
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});
// ---------- cinematic post-processing: chromatic aberration (pulses on hits), radial zoom blur, vignette, film grain ----------
const PostFX = {
  ab: 0, radial: 0, t: 0,
  pass: new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uExposure: { value: 1.05 }, rp: { value: new THREE.Vector2(1 / 1920, 1 / 1080) }, aa: { value: 1 }, time: { value: 0 }, ab: { value: 0 }, radial: { value: 0 }, vig: { value: .32 }, grain: { value: .018 }, flash: { value: 0 }, shC: { value: new THREE.Vector2(.5, .5) }, shR: { value: 0 }, shA: { value: 0 }, asp: { value: 1.6 },
      sat: { value: .9 }, contrast: { value: .22 }, sharp: { value: .3 }, tintS: { value: new THREE.Vector3(.95, 1.0, 1.06) }, tintH: { value: new THREE.Vector3(1.05, 1.0, .93) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uExposure;
      vec3 ssFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
      vec3 ssACES(vec3 c){ c *= uExposure / 0.6; c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c; c = ssFit(c); c = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c; return clamp(c, 0.0, 1.0); }
      uniform vec2 rp; uniform float aa, sharp, sat, contrast; uniform vec3 tintS, tintH;
      float lumaC(vec3 c){ float l = dot(c, vec3(0.299, 0.587, 0.114)); return l / (1.0 + l); } // compressed luma: stable on HDR input
      vec3 fxaa(vec2 uv){
        vec3 cM = texture2D(tDiffuse, uv).rgb;
        float lNW = lumaC(texture2D(tDiffuse, uv + vec2(-1.0, -1.0) * rp).rgb), lNE = lumaC(texture2D(tDiffuse, uv + vec2(1.0, -1.0) * rp).rgb);
        float lSW = lumaC(texture2D(tDiffuse, uv + vec2(-1.0, 1.0) * rp).rgb), lSE = lumaC(texture2D(tDiffuse, uv + vec2(1.0, 1.0) * rp).rgb), lM = lumaC(cM);
        float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
        if (lMax - lMin < max(0.0312, lMax * 0.125)) { float lA = (lNW + lNE + lSW + lSE) * .25; return cM * clamp(1.0 + sharp * (lM - lA) / max(lM, .02), .75, 1.35); } // flat area: light sharpening only
        vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
        float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125), rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);
        dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * rp;
        vec3 a = 0.5 * (texture2D(tDiffuse, uv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tDiffuse, uv + dir * (2.0 / 3.0 - 0.5)).rgb);
        vec3 b = a * 0.5 + 0.25 * (texture2D(tDiffuse, uv - dir * 0.5).rgb + texture2D(tDiffuse, uv + dir * 0.5).rgb);
        float lB = lumaC(b); return (lB < lMin || lB > lMax) ? a : b;
      }
      vec3 ssSRGB(vec3 v){ return mix(pow(v, vec3(0.41666)) * 1.055 - 0.055, v * 12.92, vec3(lessThanEqual(v, vec3(0.0031308)))); }
      uniform float time, ab, radial, vig, grain, flash, shR, shA, asp; uniform vec2 shC; varying vec2 vUv;
      float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv - .5, uv = vUv; vec3 col;
        if (shA > .001) { vec2 d = (vUv - shC) * vec2(asp, 1.); float r = length(d), k = (r - shR) / (.05 + shR * .25); uv -= d / max(r, 1e-4) / vec2(asp, 1.) * shA * k * exp(-k * k); } // heavy-hit shockwave ripple
        if (radial > .001) { vec3 acc = vec3(0.); for (int i = 0; i < 10; i++) { float s = 1. - radial * float(i) / 45.; acc += texture2D(tDiffuse, .5 + c * s).rgb; } col = acc / 10.; }
        else col = aa > 0.5 ? fxaa(uv) : texture2D(tDiffuse, uv).rgb;
        float a = ab * .009; // colour fringing only pulses on hits (always-on fringing re-adds jagged edges)
        if (a > .0003) { col.r = mix(col.r, texture2D(tDiffuse, vUv + c * a * 2.).r, .85); col.b = mix(col.b, texture2D(tDiffuse, vUv - c * a * 2.).b, .85); }
        col *= 1. - vig * dot(c, c) * 2.2;
        { float L = dot(col, vec3(.2126, .7152, .0722)); col = mix(vec3(L), col, sat); col *= mix(tintS, tintH, smoothstep(.05, .6, L / (1. + L))); } // grounded filmic grade: a touch less saturation, cool shadows, warm highlights
        col += (rnd(vUv * vec2(1280., 720.) + fract(time)) - .5) * grain;
        col += flash;
        vec3 o = ssACES(max(col, vec3(0.))); o = mix(o, o * o * (3. - 2. * o), contrast); // gentle S-curve
        gl_FragColor = vec4(ssSRGB(o), 1.);
      }`,
  }),
  shT: 1, shS: 0, _v: new THREE.Vector3(),
  shock(pos, s = 1) { // screen-space ripple from a world position (HIGH/ULTRA only: it lives in the post pass)
    if (GFX.calm) s *= .35; const v = this._v.copy(pos).project(camera); if (v.z > 1) return;
    this.pass.uniforms.shC.value.set(v.x * .5 + .5, v.y * .5 + .5); this.shT = 0; this.shS = Math.min(1.5, s);
  },
  kick(a) { this.ab = Math.min(GFX.calm ? .3 : 1.6, this.ab + a * (GFX.calm ? .25 : 1)); },
  update(dt, radialTarget = 0) {
    this.t += dt; this.ab *= Math.exp(-dt * 5); this.radial = lerp(this.radial, radialTarget, damp(6, dt));
    const u = this.pass.uniforms; u.time.value = this.t; u.ab.value = this.ab; u.radial.value = this.radial;
    this.shT = Math.min(1, this.shT + dt / .38); const q = 1 - this.shT; u.shR.value = .02 + this.shT * .32; u.shA.value = this.shS * .02 * q * q; u.asp.value = VIEW.w / VIEW.h;
  },
};
PostFX.pass.material.toneMapped = false; // tone mapping is done inside the shader (merged OutputPass)
composer.insertPass(PostFX.pass, 2);
// HIGH/ULTRA: ground-truth ambient occlusion (soft contact darkening in corners, under props, where feet meet the floor)
let gtao = null;
function setGTAO(on) {
  if (on && !gtao) {
    gtao = new GTAOPass(scene, camera, innerWidth, innerHeight);
    gtao.blendIntensity = .85;
    gtao.updateGtaoMaterial({ radius: .45, distanceExponent: 1.6, thickness: 1.5, scale: 1, samples: 8 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 8 });
    const setSz = gtao.setSize.bind(gtao); gtao.setSize = (w, h) => setSz(Math.max(1, w * .5 | 0), Math.max(1, h * .5 | 0)); gtao.setSize(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio()); // half-res AO: ~4x cheaper
    gtao.overrideVisibility = function () { // keep sprites, glows, particles and see-through FX out of the occlusion pass
      const cache = this._visibilityCache;
      this.scene.traverse(o => { cache.set(o, o.visible); const m = o.material; if (o.isPoints || o.isLine || o.isSprite || (m && !Array.isArray(m) && (m.depthWrite === false || (m.transparent && m.opacity < .99)))) o.visible = false; });
    };
    composer.insertPass(gtao, 1);
  } else if (!on && gtao) { composer.removePass(gtao); gtao.dispose(); gtao = null; }
}
// ULTRA: mirror floor under the stage's glossy floor
let reflector = null;
function setReflector(on) {
  if (on && !reflector && stageCfg && stageCfg.reflect) {
    reflector = new Reflector(new THREE.PlaneGeometry(90, 90), { textureWidth: innerWidth * .6 | 0, textureHeight: innerHeight * .6 | 0, color: 0x9a9aa8 });
    reflector.rotation.x = -Math.PI / 2; reflector.position.y = -.004; scene.add(reflector);
    if (stageCfg.floor) { stageCfg.floor.material.transparent = true; stageCfg.floor.material.opacity = stageCfg.reflect; stageCfg.floor.material.needsUpdate = true; }
  } else if (!on && reflector) {
    scene.remove(reflector); reflector.dispose(); reflector = null;
    if (stageCfg && stageCfg.floor) { stageCfg.floor.material.transparent = false; stageCfg.floor.material.opacity = 1; stageCfg.floor.material.needsUpdate = true; }
  }
}
// LOW: no shadows, no glow, no MSAA, 2 fewer lights, 0.75x resolution · MEDIUM: 1024 PCF shadows at 30 Hz, MSAA, no post ·
// HIGH: + half-res glow + cinematic post (FXAA) · ULTRA: + ambient occlusion, mirror floors, 2048 soft shadows, sharper
// ---------- dynamic resolution: when the GPU gets busy the 3D image renders at a lower resolution (HUD and text stay sharp) ----------
// driven by real GPU timings (EXT_disjoint_timer_query) when available, otherwise by missed frames
const DRS_MIN = .5;
const DRS = { scale: 1, ext: null, q: [], free: [], samples: [], cpu: [], cpuMs: 0, t: 0, last: 0, gpu: 0, gpuBound: true, miss: 0, frames: 0 };
try { DRS.ext = renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2'); } catch (e) { }
function basePixelRatio() { const L = GFX.level; return L === 'low' ? Math.min(devicePixelRatio, 1) * .75 : L === 'medium' ? Math.min(devicePixelRatio, 1) : L === 'high' ? Math.min(devicePixelRatio, 1.75) : Math.min(devicePixelRatio, 2); }
function renderScale() { return GFX.res === 'auto' ? DRS.scale : GFX.res / 100; }
function applyResolution() {
  const pr = basePixelRatio() * renderScale();
  renderer.setPixelRatio(pr); composer.setPixelRatio(pr); renderer.setSize(VIEW.w, VIEW.h); composer.setSize(VIEW.w, VIEW.h);
}
function drsTarget() { const c = GFX.fpsCap; if (!c) return 60; return fpsUnlocked() ? c : Math.min(c, 60); } // the frame rate the auto resolution aims to hold
function drsAdjust(now, heavy, light) { // heavy: over budget -> step down now; light: well under budget -> creep back up slowly
  let s = DRS.scale;
  if (heavy) s = Math.max(DRS_MIN, s * heavy); else if (light && s < 1 && now - DRS.last > 2500) s = Math.min(1, s + .05);
  if (Math.abs(s - DRS.scale) >= .025 || (heavy && s === DRS_MIN && DRS.scale !== s)) { DRS.scale = s; DRS.last = now; applyResolution(); }
}
const _byNum = (a, b) => a - b;
function drsPoll() {
  const gl = renderer.getContext(), ext = DRS.ext, now = performance.now();
  while (DRS.q.length && gl.getQueryParameter(DRS.q[0], gl.QUERY_RESULT_AVAILABLE)) {
    const q = DRS.q.shift(), ns = gl.getQueryParameter(q, gl.QUERY_RESULT), bad = gl.getParameter(ext.GPU_DISJOINT_EXT); DRS.free.push(q); // queries are reused, not re-created every frame
    if (!bad && ns > 0) DRS.samples.push(ns / 1e6);
  }
  if (now - DRS.t < 500 || DRS.samples.length < 10) return;
  DRS.t = now; const s = DRS.samples.sort(_byNum), p80 = s[Math.floor(s.length * .8)]; s.length = 0; DRS.gpu = p80;
  const c = DRS.cpu.sort(_byNum), cp80 = c.length ? c[Math.floor(c.length * .8)] : 0; c.length = 0; DRS.cpuMs = cp80;
  const budget = 1000 / drsTarget() * .78; // ~13 ms of GPU per 60 fps frame leaves room for the browser and the HUD
  const gpuBound = DRS.gpuBound = p80 > cp80 * 1.2 + 1.5; // otherwise the timer is mostly waiting on draw-call submission: lower resolution would only blur the image
  if (GFX.res !== 'auto') return;
  drsAdjust(now, p80 > budget && gpuBound ? Math.max(.75, Math.sqrt(budget / p80)) : 0, p80 < budget * .62 || !gpuBound);
}
function drsFrame(ms, now = performance.now()) { // called once per drawn frame by the main loop
  if (!GOV.test) govFrame(ms, now);
  if (DRS.ext || GFX.res !== 'auto') return;
  // fallback when GPU timers are unavailable: watch for missed frames (checked twice a second, bigger steps the worse it is).
  // A miss is a frame that took ~2 refreshes: an FPS cap below the screen's rate (60 on 75 Hz) gives uneven 13/27 ms frames that are fine
  const iv = 1000 / drsTarget(); if (ms > 250) return; DRS.frames++; if (ms > iv * 1.75) DRS.miss++;
  if (now - DRS.t < 500 || DRS.frames < 15) return; DRS.t = now;
  const r = DRS.miss / DRS.frames; DRS.miss = 0; DRS.frames = 0;
  drsAdjust(now, r > .5 ? .75 : r > .25 ? .82 : r > .1 ? .9 : 0, r === 0);
}
// ---------- quality governor: if even the lowest dynamic resolution can't hold the target frame rate during a fight (or the
// frame is CPU-bound, so resolution can't help), drop the graphics level one step, once per session. The new level's shaders are
// compiled in the background first (parallel shader compile), so the switch itself doesn't freeze the fight.
// Judged per second of fight: delivered frame rate under 90% of the target, or more than 10% of frames taking two refreshes.
const GOV = { done: false, n: 0, hitch: 0, bad: 0, t: 0, warm: 0, test: false, log: [] };
function govFrame(ms, now, G = window.Game) {
  if (GOV.done || GFX.res !== 'auto' || GFX.level === 'low') return;
  if (!G || G.screen !== 'fight' || G.paused || document.hidden || ms > 250) { GOV.n = GOV.hitch = GOV.bad = 0; GOV.t = now; GOV.warm = 0; return; } // menus, pauses, loading hitches don't count
  if (!GOV.warm) { GOV.warm = now; GOV.t = now; return; }
  if (now - GOV.warm < 4000) { GOV.n = GOV.hitch = 0; GOV.t = now; return; } // first 4 s of a fight: shader/texture warm-up stutters are not a slow PC
  GOV.n++; const tgt = drsTarget(); if (ms > 1000 / tgt * 1.75) GOV.hitch++;
  const el = now - GOV.t; if (el < 1000) return;
  const fps = GOV.n * 1000 / el, slow = fps < tgt * .9 || GOV.hitch > GOV.n * .2; GOV.n = GOV.hitch = 0; GOV.t = now;
  const budget = 1000 / tgt * .78; // resolution can't help any more: already at the floor, or the CPU really is busy submitting draws
  // (a fast GPU with a small GPU time is NOT evidence of a slow PC: require real CPU render cost before blaming the CPU)
  const stuck = DRS.scale <= DRS_MIN + .01 || !!(DRS.ext && DRS.gpu > 0 && !DRS.gpuBound && DRS.cpuMs > budget * .6);
  GOV.bad = slow && stuck ? GOV.bad + 1 : 0;
  if (GOV.test) GOV.log.push(Math.round(fps) + (slow ? 's' : '') + (stuck ? 'x' : ''));
  if (GOV.bad >= 3) govStepDown(); // ~3 s of a fight the dynamic resolution couldn't rescue
}
window.__perf = { DRS, GOV, HW, drsFrame, govFrame, govStepDown: () => govStepDown(), get level() { return GFX.level; } }; // diagnostics / perf tests
async function govStepDown() {
  GOV.done = true;
  const from = GFX.level, to = { ultra: 'high', high: 'medium', medium: 'low' }[from]; if (!to) return;
  if (!GOV.test) window.Game?.callout?.('GRAPHICS → ' + to.toUpperCase() + ' FOR SMOOTHER PLAY', 0, THEME.muted, 2.2); // small one-time note
  console.info('[graphics] ' + from.toUpperCase() + " can't hold " + drsTarget() + ' fps here (resolution ' + Math.round(renderScale() * 100) + '%, GPU ' + DRS.gpu.toFixed(1) + ' ms, CPU-bound: ' + !DRS.gpuBound + ') - switching to ' + to.toUpperCase() + ' for this session');
  try {
    gfxState(to); // build the new level's programs while the old ones keep drawing (both stay cached on each material)
    const prev = renderer.getRenderTarget(); let p = null;
    try { if (to === 'high' || to === 'ultra') renderer.setRenderTarget(composer.readBuffer); p = renderer.compileAsync ? renderer.compileAsync(scene, camera) : (renderer.compile(scene, camera), null); }
    finally { renderer.setRenderTarget(prev); gfxState(from); }
    if (p) await Promise.race([p.catch(() => { }), new Promise(r => setTimeout(r, 5000))]);
  } catch (e) { }
  if (GFX.level !== from) return; // the player picked a level in the meantime
  gfxGov = { from, to }; GFX.level = to; gfxSysLevel = GFX.levelBy === 'user' ? gfxSysLevel : to;
  DRS.scale = Math.max(DRS.scale, .85); applyGfx();
  try { window.Game && window.Game.warmGhosts && window.Game.warmGhosts(); } catch (e) { }
}
// everything about a level that changes shader programs: shadow map on/off/type/size and the light count
function gfxState(L) {
  const sh = L !== 'low', size = L === 'ultra' ? 2048 : 1024, stype = L === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = L !== 'medium'; renderer.shadowMap.needsUpdate = true;
  key.shadow.radius = L === 'ultra' ? 1 : 2.2; // soft PCF edge without the PCFSoft cost
  flashLight.visible = stagePt.visible = L !== 'low'; // LOW: hit flashes and the arena's accent point light are skipped (2 fewer lights per pixel)
  if (renderer.shadowMap.enabled !== sh || key.shadow.mapSize.x !== size || renderer.shadowMap.type !== stype) {
    renderer.shadowMap.enabled = sh; renderer.shadowMap.type = stype;
    if (key.shadow.mapSize.x !== size) { key.shadow.mapSize.set(size, size); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } }
    scene.traverse(o => { const m = o.material; if (!m) return; if (Array.isArray(m)) for (const x of m) x.needsUpdate = true; else m.needsUpdate = true; });
  }
}
function applyGfx() {
  const L = GFX.level;
  setReflector(false); setReflector(L === 'ultra'); setGTAO(L === 'ultra'); // AO costs 3-5 ms: ULTRA only so High stays smooth on laptops
  if (stageGroup && envLevelLow !== (L === 'low')) stageEnvironment(); // the arena's light probe only changes between LOW and the rest
  applyResolution();
  gfxState(L);
}
let _shF = 0;
function renderFrame() {
  const ext = DRS.ext, gl = ext && renderer.getContext(); let q = null;
  if (ext && DRS.q.length < 4) { q = DRS.free.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
  const t0 = performance.now();
  if (!renderer.shadowMap.autoUpdate && (++_shF & 1)) renderer.shadowMap.needsUpdate = true; // MEDIUM: shadow map refreshed at 30 Hz
  const pr = renderer.getPixelRatio();
  if (GFX.level === 'high' || GFX.level === 'ultra') { const u = PostFX.pass.uniforms; u.uExposure.value = renderer.toneMappingExposure; u.rp.value.set(1 / (VIEW.w * pr), 1 / (VIEW.h * pr)); composer.render(); }
  else { SS_VIEW.value.set(1 / Math.round(VIEW.w * pr), 1 / Math.round(VIEW.h * pr)); renderer.render(scene, camera); }
  if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); DRS.q.push(q); DRS.cpu.push(performance.now() - t0); }
  if (ext) drsPoll();
}
const _fxc = new THREE.Color(), _fxc2 = new THREE.Color(); // scratch colours (no per-frame allocation)
// ambient particles per stage (embers, data sparks, dust, cosmic swirl)
function ambientFX(fx, dt, t) {
  const a = stageCfg && stageCfg.ambient; if (!a || dt <= 0) return;
  const n = a.rate * dt * (GFX.level === 'low' ? .3 : GFX.level === 'medium' ? .6 : 1); const c = _fxc.set(a.color);
  for (let i = 0; i < n || Math.random() < n - i; i++) {
    const x = camera.position.x + rand(-9, 9), z = rand(-6, 3);
    if (a.kind === 'rise') fx.p.emit(x, rand(0, .5), z, rand(-.2, .2), rand(.6, 1.6), 0, rand(2, 4), rand(.03, .07), 0, c.r, c.g, c.b, -.05, .2);
    else if (a.kind === 'drift') fx.p.emit(x, rand(.2, 3), z, rand(1, 2.5), rand(-.2, .2), rand(-.3, .3), rand(2, 4), rand(.04, .09), .02, c.r, c.g, c.b, 0, .1);
    else if (a.kind === 'swirl') { const ang = rand(6.28), r = rand(3, 10); fx.p.emit(Math.cos(ang) * r + camera.position.x, rand(0, 5), Math.sin(ang) * r - 4, -Math.sin(ang) * 2, rand(-.1, .3), Math.cos(ang) * 2 - 1, rand(2, 4), rand(.03, .06), 0, c.r, c.g, c.b, 0, .05); }
    if (i > 20) break;
  }
}

// lights shared by all stages
const hemi = new THREE.HemisphereLight(0x9fb4ff, 0x1a1410, .5); scene.add(hemi);
const key = new THREE.DirectionalLight(0xfff1e0, 2.4);
key.position.set(3, 9, 6); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .02;
Object.assign(key.shadow.camera, { left: -8, right: 8, top: 6, bottom: -2, near: 1, far: 30 });
scene.add(key); scene.add(key.target);
const rimA = new THREE.DirectionalLight(0x38e1ff, 1.6); rimA.position.set(-6, 4, -6); scene.add(rimA);
const rimB = new THREE.DirectionalLight(0xff6a3a, 1.6); rimB.position.set(6, 4, -6); scene.add(rimB);
const flashLight = new THREE.PointLight(0xffaa55, 0, 12, 2); scene.add(flashLight);
// ONE light rig for every arena (hemi + 3 directional + 2 point): stages tune these instead of adding their own lights, so the
// light counts in the shader cache key never change and every lit shader compiles once for all arenas (not once per arena)
const stagePt = new THREE.PointLight(0xffa040, 0, 14, 2); scene.add(stagePt);
// soft contact shadow under each fighter (ambient occlusion where the feet meet the floor; the only grounding on LOW, where shadow maps are off)
const Contact = { m: [], tex: null };
function contactShadows(fs) {
  if (!Contact.tex) {
    Contact.tex = canvasTex(128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.35, 'rgba(0,0,0,.72)'); g.addColorStop(.7, 'rgba(0,0,0,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
    Contact.tex.colorSpace = THREE.NoColorSpace;
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: Contact.tex, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 1; m.frustumCulled = false; scene.add(m); Contact.m.push(m); }
    // a small, darker occlusion blob under each foot: the sole really touches the floor (fades as the foot lifts). Shares one material
    Contact.fm = new THREE.MeshBasicMaterial({ map: Contact.tex, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    Contact.feet = []; for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(geo, Contact.fm.clone()); m.renderOrder = 1; m.frustumCulled = false; scene.add(m); Contact.feet.push(m); }
  }
  const base = GFX.level === 'low' ? .62 : .42;
  for (let i = 0; i < 2; i++) {
    const m = Contact.m[i], f = fs[i], r = f && f.h && f.h.root;
    if (!r || !r.visible || !r.parent) { m.visible = false; Contact.feet[i * 2].visible = Contact.feet[i * 2 + 1].visible = false; continue; }
    const h = Math.max(0, f.y || 0), k = 1 / (1 + h * .9), down = f.state === 'down' || f.state === 'ko';
    m.visible = true; m.position.set(r.position.x, .015, r.position.z);
    m.scale.set((down ? 2.3 : 1.25) * (1 + h * .25), 1, (down ? 1.0 : .8) * (1 + h * .25));
    m.material.opacity = base * k * k;
    for (let s = 0; s < 2; s++) {
      const fm = Contact.feet[i * 2 + s], ft = f.h.j && f.h.j[s ? 'ftR' : 'ftL'];
      if (!ft || down) { fm.visible = false; continue; }
      ft.getWorldPosition(_cfp); const lift = Math.max(0, _cfp.y - .07), a = clamp(1 - lift / .22, 0, 1);
      fm.visible = a > .02; if (!fm.visible) continue;
      fm.position.set(_cfp.x + Math.sin(r.rotation.y) * .045, .016, _cfp.z + Math.cos(r.rotation.y) * .045); fm.rotation.y = r.rotation.y; fm.scale.set(.2 * (1 + lift * 2), 1, .36 * (1 + lift * 2));
      fm.material.opacity = .55 * a * a;
    }
  }
}
const _cfp = new THREE.Vector3();
// ---------- canvas texture helpers ----------
// anisotropic filtering per level: floors and walls seen at a grazing angle stay sharp instead of smearing (LOW keeps texture bandwidth down)
const gfxAniso = () => Math.min(renderer.capabilities.getMaxAnisotropy() || 1, GFX.level === 'low' ? 2 : GFX.level === 'medium' ? 8 : 16);
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = gfxAniso();
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  if (stageTexs) stageTexs.push(t); // made while an arena builds: freed with that arena
  return t;
}
function gradientSky(stops) {
  const tex = canvasTex(4, 512, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); for (const [p, c] of stops) g.addColorStop(p, c); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const m = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  return m;
}
function noiseFill(x, w, h, base, amt, n = 6000) {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) { const v = (Math.random() - .5) * amt; x.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
}
const std = (o) => new THREE.MeshStandardMaterial(o);

// ---------- stages ----------
const STAGES = [
  { name: 'NEON DATACENTER', song: 0, build: buildDatacenter },
  { name: 'STARBASE LAUNCHPAD', song: 1, build: buildLaunchpad },
  { name: 'MARS COLONY', song: 2, build: buildMars },
  { name: 'EVENT HORIZON', song: 3, build: buildEventHorizon },
];
let stageGroup = null, stageUpdate = null, stageCfg = null, stageTexs = null;
function loadStage(i) {
  setReflector(false);
  if (stageGroup) { scene.remove(stageGroup); disposeStage(stageGroup); }
  ARENA.fx = []; ARENA.hype = 0;
  stageTexs = []; let s;
  try { s = STAGES[i].build(); dressStage(s); } finally { if (s) s.group.userData.ownTex = stageTexs; stageTexs = null; }
  stageGroup = s.group; stageCfg = s; stageUpdate = s.update || null; scene.add(stageGroup);
  setReflector(GFX.level === 'ultra');
  if (s.fog && s.fog.isFogExp2) { const d = s.fog.density; s.fog = new THREE.Fog(s.fog.color, .35 / d, 1.9 / d); } // linear fog everywhere: one shader variant
  scene.fog = s.fog || new THREE.Fog(0x000000, 400, 600); scene.background = s.bg || null;
  const sp = s.point; stagePt.intensity = sp ? sp.i : 0; if (sp) { stagePt.color.set(sp.color); stagePt.distance = sp.d; stagePt.position.set(...sp.pos); }
  hemi.color.set(s.hemi?.[0] ?? 0x9fb4ff); hemi.groundColor.set(s.hemi?.[1] ?? 0x1a1410); hemi.intensity = s.hemi?.[2] ?? .5;
  key.color.set(s.key ?? 0xfff1e0); key.intensity = s.keyI ?? 2.4;
  rimA.color.set(s.rim?.[0] ?? 0x38e1ff); rimB.color.set(s.rim?.[1] ?? 0xff6a3a); rimA.intensity = rimB.intensity = s.rimI ?? 1.3;
  renderer.toneMappingExposure = s.exposure ?? 1.05; bloom.strength = s.bloom ?? .6;
  stageEnvironment(); shadowReceivers(stageGroup);
}
// stage meshes that a fighter's shadow can never reach skip the shadow-map lookups (receiveShadow is a uniform in r160: no new shader variant)
const _rcvBox = new THREE.Box3(new THREE.Vector3(-24, -1, -7), new THREE.Vector3(24, 8, 7)), _rcvS = new THREE.Sphere();
function shadowReceivers(g) {
  g.updateMatrixWorld(true);
  g.traverse(o => { if (!o.isMesh || !o.receiveShadow || !o.geometry) return;
    if (o.isInstancedMesh) o.computeBoundingSphere(); else if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const bs = o.isInstancedMesh ? o.boundingSphere : o.geometry.boundingSphere; if (!bs) return;
    if (!_rcvBox.intersectsSphere(_rcvS.copy(bs).applyMatrix4(o.matrixWorld))) o.receiveShadow = false; });
}
// geometry and the arena's own canvas textures (built fresh on every visit) are freed, so RAM / VRAM stay flat across arena switches.
// Materials are left alone: disposing them would release their shader programs and the next visit would compile them again.
function disposeStage(g) {
  g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  for (const t of g.userData.ownTex || []) t.dispose(); g.userData.ownTex = null;
}
function floorRing(group, color, r = 13.5) {
  const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + .08, 96), new THREE.MeshBasicMaterial({ color, toneMapped: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .012; group.add(ring);
  // line on the fight axis edges
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(.08, .02, 3), new THREE.MeshBasicMaterial({ color, toneMapped: false })); b.position.set(s * 14.6, .01, 0); group.add(b); }
}

function buildDatacenter() {
  const g = new THREE.Group();
  const tiles = canvasTex(512, 512, (x, w, h) => {
    noiseFill(x, w, h, '#14181f', .08, 3000);
    x.strokeStyle = '#05070a'; x.lineWidth = 6; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 128); x.lineTo(w, i * 128); x.stroke(); }
    x.fillStyle = '#0c0f14'; for (let i = 0; i < 16; i++) for (let k = 0; k < 6; k++) x.fillRect((i % 4) * 128 + 20 + k * 16, Math.floor(i / 4) * 128 + 60, 8, 8);
  }, [24, 24]);
  const glow = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.strokeStyle = '#0ff'; x.lineWidth = 2; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 128); x.lineTo(w, i * 128); x.stroke(); } }, [24, 24]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), withSurface(std({ color: 0xffffff, metalness: .55, emissive: 0x0a5a6a, emissiveMap: glow, emissiveIntensity: .3 }), texMetalPlate([100, 100], 0x2c333c, 22), .8));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
  floorRing(g, 0x2af0ff);
  // server racks (instanced)
  const ledTex = canvasTex(128, 256, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#0d0f12'; for (let r = 0; r < 40; r += 5) x.fillRect(4, 4 + r * 6.2, w - 8, 26); // server faceplates
    for (let r = 0; r < 40; r++) for (let c = 0; c < 10; c++) if (Math.random() < .2) { x.fillStyle = Math.random() < .8 ? '#2bff7a' : pick(['#3ac8ff', '#ffb030', '#ff3a3a']); x.fillRect(10 + c * 11, 6 + r * 6.2, 3, 2); }
  });
  ledTex.wrapT = THREE.RepeatWrapping;
  const rackMat = [std({ color: 0x0c0e12, roughness: .4, metalness: .8 }), std({ color: 0x0c0e12, roughness: .4, metalness: .8 }), std({ color: 0x0c0e12, roughness: .4, metalness: .8 }),
    std({ color: 0x0c0e12, roughness: .4, metalness: .8 }), std({ color: 0x07080a, roughness: .3, metalness: .6, emissive: 0xffffff, emissiveMap: ledTex, emissiveIntensity: 1.2 }), std({ color: 0x0c0e12 })];
  const rackGeo = new THREE.BoxGeometry(.9, 2.4, 1.1);
  const rows = [];
  for (const z of [-5.5, -9, -12.5]) for (let x = -24; x <= 24; x += 1.0) rows.push([x, z, 0]);
  const racks = new THREE.InstancedMesh(rackGeo, rackMat, rows.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  rows.forEach(([x, z, ry], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry); m4.compose(new THREE.Vector3(x, 1.2, z), q, new THREE.Vector3(1, 1 + (Math.random() < .2 ? .25 : 0), 1)); racks.setMatrixAt(i, m4); });
  g.add(racks);
  // ceiling light strips
  for (const z of [-3.6, -7.2, -10.8, 2.5]) for (let x = -20; x <= 20; x += 8) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(6, .06, .2), new THREE.MeshBasicMaterial({ color: 0xbff6ff, toneMapped: false }));
    l.position.set(x, 5.2, z); g.add(l);
  }
  // big hologram screen
  const holo = canvasTex(1024, 512, (x, w, h) => {
    x.fillStyle = '#020a12'; x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(42,240,255,.25)'; for (let i = 0; i < w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
    for (let i = 0; i < h; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
    x.font = 'bold 120px Bangers, Impact, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#6dff4a'; x.shadowColor = '#6dff4a'; x.shadowBlur = 30; x.fillText('SCIENCE', w / 2, 210);
    x.fillStyle = '#ff6a3a'; x.shadowColor = '#ff6a3a'; x.fillText('SHOWDOWN', w / 2, 340);
    x.font = '36px Oswald, sans-serif'; x.fillStyle = '#9ff'; x.shadowBlur = 10; x.fillText('COMPUTE  ▸  98.7 EXAFLOPS   TEMP 42°C   POWER NOMINAL', w / 2, 440);
  });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ map: holo, toneMapped: false, transparent: true, opacity: .9 }));
  screen.position.set(0, 4.9, -5.4); screen.scale.setScalar(.85); g.add(screen);
  const fog = new THREE.FogExp2(0x040912, .045);
  return { group: g, fog, bg: new THREE.Color(0x02050a), hemi: [0x8fc8ff, 0x101418, .55], key: 0xfff0e0, keyI: 2.4, rim: [0x2af0ff, 0x6dff4a], rimI: 1.1, bloom: .6, exposure: 1.15,
    floor, reflect: .8, ambient: { kind: 'rise', color: 0x38e1ff, rate: 22 },
    update(t) { ledTex.offset.y = Math.floor(t * 6) * .37; screen.material.opacity = .55 + Math.sin(t * 20) * .03 + (Math.random() < .01 ? -.4 : 0); } };
}

function buildLaunchpad() {
  const g = new THREE.Group();
  g.add(skyDome({ top: 0x16204a, horizon: 0xff9a5a, ground: 0x2a2026, cloud: 0xffc49a, cloudShade: 0x5a3c58, sun: 0xffd890, sunAz: .7, sunEl: .47, sunSize: 30, cover: .5, seed: 5 }));
  const conc = canvasTex(512, 512, (x, w, h) => { noiseFill(x, w, h, '#57534e', .14, 9000); for (let i = 0; i < 7; i++) { const g2 = x.createRadialGradient(rand(w), rand(h), 0, rand(w), rand(h), rand(30, 90)); g2.addColorStop(0, 'rgba(20,16,12,.35)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g2; x.fillRect(0, 0, w, h); } x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 4; x.strokeRect(0, 0, w, h); x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.stroke(); x.strokeStyle = 'rgba(255,200,0,.5)'; x.lineWidth = 8; x.beginPath(); x.moveTo(0, h * .9); x.lineTo(w, h * .9); x.stroke(); }, [30, 30]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), withSurface(std({ color: 0xffffff, metalness: 0 }), texConcrete([34, 34], 0x86807a, 2, 2), 1.2));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
  const pad = canvasTex(1024, 1024, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.strokeStyle = '#9a9894'; x.lineWidth = 22; x.beginPath(); x.arc(512, 512, 470, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 10; x.beginPath(); x.arc(512, 512, 400, 0, Math.PI * 2); x.stroke();
    x.save(); x.translate(512, 512); x.rotate(Math.PI / 4); x.fillStyle = '#8a8884'; x.fillRect(-300, -28, 600, 56); x.fillRect(-28, -300, 56, 600); x.restore();
    for (let a = 0; a < 48; a++) { x.save(); x.translate(512, 512); x.rotate(a / 48 * Math.PI * 2); x.fillStyle = a % 2 ? '#ffcc00' : '#111'; x.fillRect(486, -30, 34, 60); x.restore(); }
  });
  const padM = new THREE.Mesh(new THREE.PlaneGeometry(29, 29), std({ map: pad, transparent: true, roughness: .7 }));
  padM.rotation.x = -Math.PI / 2; padM.position.y = .01; padM.receiveShadow = true; g.add(padM);
  // the big rocket + tower
  const steel = std({ color: 0xc9ccd2, roughness: .22, metalness: 1 });
  const rocket = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 44, 40), steel); body.position.y = 22; rocket.add(body);
  const nose = new THREE.Mesh(new THREE.LatheGeometry([...Array(14)].map((_, i) => { const t = i / 13; return new THREE.Vector2(2.4 * Math.sqrt(1 - t * t) + .01, t * 9); }), 40), steel);
  nose.position.y = 44; rocket.add(nose);
  for (let i = 0; i < 4; i++) { const fin = new THREE.Mesh(new THREE.BoxGeometry(.3, 6, 3), steel); fin.position.set(Math.cos(i * Math.PI / 2) * 3, 4, Math.sin(i * Math.PI / 2) * 3); fin.rotation.y = -i * Math.PI / 2; rocket.add(fin); }
  rocket.position.set(18, 0, -36); g.add(rocket);
  const towerMat = std({ color: 0x2a2c30, roughness: .6, metalness: .7 });
  const tower = new THREE.Group();
  for (let y = 0; y < 52; y += 4) {
    for (const [px, pz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.25, 4, .25), towerMat); p.position.set(px, y + 2, pz); tower.add(p); }
    for (const r of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(4.2, .2, .2), towerMat); b.position.y = y; b.rotation.y = r; b.position.z = r ? 0 : 1.5; tower.add(b); const b2 = b.clone(); b2.position.z = r ? 0 : -1.5; if (r) { b2.position.x = 1.5; b.position.x = -1.5; } tower.add(b2); }
  }
  const redL = [];
  for (const y of [14, 28, 42, 53]) { const l = new THREE.Mesh(new THREE.SphereGeometry(.35, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false })); l.position.set(0, y, 0); tower.add(l); redL.push(l); }
  tower.position.set(25, 0, -36); g.add(tower);
  // flood lights
  for (const x of [-12, 12]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, 9, 10), towerMat); pole.position.set(x, 4.5, -8); g.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.6, .9, .3), new THREE.MeshBasicMaterial({ color: 0xfff3d0, toneMapped: false })); head.position.set(x, 9, -7.9); head.lookAt(0, 0, 0); g.add(head);
  }
  // fuel tanks, crates, barrier
  for (let i = 0; i < 5; i++) { const t = new THREE.Mesh(new THREE.CapsuleGeometry(1.2, 4, 8, 16), std({ color: 0x9a9a9a, roughness: .45, metalness: .5 })); t.rotation.z = Math.PI / 2; t.position.set(-22 + i * 3.2, 1.2, -16); g.add(t); }
  for (let i = 0; i < 18; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, .8, .5), std({ color: i % 2 ? 0xc89a00 : 0x222222, roughness: .6 })); b.position.set(-13 + i * 1.5, .4, -9.5); g.add(b); }
  const beams = []; for (const x of [-12, 12]) { const b = new THREE.Mesh(new THREE.ConeGeometry(2.4, 26, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); b.geometry.translate(0, -13, 0); b.position.set(x, 9, -7.9); g.add(b); beams.push(b); }
  const fog = new THREE.Fog(0x3a2a40, 30, 170);
  return { group: g, fog, hemi: [0xffb08a, 0x2a2440, .3], key: 0xffd2a8, keyI: 1.7, rim: [0x6a8cff, 0xff8a3a], rimI: 1.2, bloom: .35, exposure: .78,
    floor, reflect: .9, ambient: { kind: 'drift', color: 0xff8a40, rate: 16 },
    update(t) { const on = (t % 1.2) < .6; for (const l of redL) l.visible = on; for (let i = 0; i < beams.length; i++) { const b = beams[i]; b.rotation.z = Math.sin(t * .5 + i * 2) * .6 + (i ? -.5 : .5); b.rotation.x = .9 + Math.sin(t * .37 + i) * .2; } } };
}

function buildMars() {
  const g = new THREE.Group();
  g.add(skyDome({ top: 0x3a2622, horizon: 0xd8956a, ground: 0xa86848, cloud: 0xe8c4a4, cloudShade: 0x8a5a48, sun: 0xfff0e0, sunAz: .64, sunEl: .4, sunSize: 18, cover: .3, cloudAlpha: .45, seed: 8 }));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 16), new THREE.MeshBasicMaterial({ color: 0xb8a090, fog: false })); moon.position.set(40, 60, -200); g.add(moon);
  const sand = canvasTex(512, 512, (x, w, h) => noiseFill(x, w, h, '#b45a32', .14, 12000), [40, 40]);
  const geo = new THREE.PlaneGeometry(260, 260, 160, 160); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z * 1.6);
    const n = Math.sin(x * .07) * Math.cos(z * .09) * 2 + Math.sin(x * .21 + z * .13) * .8 + Math.sin(x * .02 - z * .03) * 6;
    pos.setY(i, Math.max(0, d - 14) / 30 * n + (z < -60 ? (Math.sin(x * .05) + 1) * 10 * Math.min(1, (-z - 60) / 40) : 0));
  }
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, withSurface(std({ color: 0xffffff }), texSand([60, 60], 0xc08a62, 31), 1.6)); ground.receiveShadow = true; g.add(ground);
  const marsRock = rockMat(0x7a3e26), rockGeos = [1, 2, 3, 4, 5].map(s => rockGeo(1, s));
  for (let i = 0; i < 70; i++) {
    const r = new THREE.Mesh(rockGeos[i % 5], marsRock); r.scale.setScalar(rand(.2, 1.4));
    let x, z; do { x = rand(-40, 40); z = rand(-40, 12); } while (z > -7 && Math.abs(x) < 34);
    r.position.set(x, 0, z); r.rotation.set(rand(.4), rand(3), rand(.4)); r.scale.y *= rand(.5, 1); r.receiveShadow = true; r.castShadow = r.position.distanceTo(new THREE.Vector3()) < 14; g.add(r);
  }
  // habitat
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xbfe6ff, roughness: .05, metalness: 0, transparent: true, opacity: .32, clearcoat: 1 });
  const white = std({ color: 0xe9e6e0, roughness: .5, metalness: .2 });
  const winM = new THREE.MeshBasicMaterial({ color: 0xffd28a, toneMapped: false });
  const domes = [[-14, -16, 6], [-4, -22, 4.5], [10, -18, 5.5], [22, -26, 7]], domeCore = std({ color: 0xf0e4d8, roughness: .6, emissive: 0xffa060, emissiveIntensity: .55 }); // warm lit interiors (was a point light per dome)
  for (const [x, z, r] of domes) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), glass); d.position.set(x, 0, z); g.add(d);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.05, .8, 40), white); base.position.set(x, .4, z); g.add(base);
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(r * .4, r * .45, r * .6, 16), domeCore); inner.position.set(x, r * .3, z); g.add(inner);
    for (let k = 0; k < 6; k++) { const w = new THREE.Mesh(new THREE.BoxGeometry(.5, .3, .05), winM); const a = k / 6 * Math.PI * 2; w.position.set(x + Math.cos(a) * r * .42, r * .35, z + Math.sin(a) * r * .42); w.lookAt(x, r * .35, z); g.add(w); }
  }
  for (let i = 0; i < 2; i++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 10, 20), white); t.rotation.z = Math.PI / 2; t.position.set(-9 + i * 14, 1, -19); g.add(t); }
  const panelM = std({ color: 0x0a1630, roughness: .2, metalness: .8, emissive: 0x05102a });
  for (let i = 0; i < 12; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(2.4, .06, 1.4), panelM); p.position.set(-30 + i * 2.8, 1.2, -9); p.rotation.x = -.5; g.add(p);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.2), white); leg.position.set(-30 + i * 2.8, .6, -9); g.add(leg); }
  // rover
  const rover = new THREE.Group(); const rb = new THREE.Mesh(new THREE.BoxGeometry(2.2, .6, 1.4), white); rb.position.y = .9; rover.add(rb);
  for (const [x, z] of [[-.8, -.8], [.8, -.8], [-.8, .8], [.8, .8]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, .25, 16), std({ color: 0x222, roughness: .9 })); w.rotation.x = Math.PI / 2; w.position.set(x, .35, z); rover.add(w); }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1), white); mast.position.set(.6, 1.6, 0); rover.add(mast);
  rover.position.set(-8, 0, -7); rover.rotation.y = .5; g.add(rover);
  const fog = new THREE.Fog(0xc89474, 25, 150);
  return { group: g, fog, hemi: [0xffe0c8, 0x6a4a34, .6], key: 0xfff0dc, keyI: 2.5, rim: [0xffb080, 0x80a0ff], bloom: .45, exposure: 1.0, ambient: { kind: 'drift', color: 0xd08860, rate: 30 } };
}

// ---------- black hole (shared by the Event Horizon stage, Hawking's prop and the title intro) ----------
// palette: white-hot core -> electric cyan -> violet -> magenta rim. The disk spins faster near the hole,
// the approaching side is brighter and bluer (doppler beaming), and a camera-facing lensed halo + photon ring wrap the shadow.
const BH_T = { value: 0 };
const BH_VERT = 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const BH_FRAG = `varying vec2 vP; uniform float uT, uR0, uR1, uR, uDop, uGain, uHalo, uSpin;
  uniform vec3 cA, cB, cC, cD;
  float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float nse(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int k = 0; k < 4; k++) { v += a * nse(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }
  void main(){
    float r = length(vP) / uR, a = atan(vP.y, vP.x);
    float u = clamp((r - uR0) / (uR1 - uR0), 0.0, 1.0);
    // flow-map crossfade: two shear phases of 4 s blended, so the swirl never winds up into fine rings however long it runs
    float ph1 = fract(uT * 0.25), ph2 = fract(uT * 0.25 + 0.5), w1 = 1.0 - abs(2.0 * ph1 - 1.0);
    float om = uSpin * 1.2 / (0.25 + u * 1.6);
    float c1 = cos(ph1 * 4.0 * om), s1 = sin(ph1 * 4.0 * om), c2 = cos(ph2 * 4.0 * om), s2 = sin(ph2 * 4.0 * om);
    vec2 q = vP / uR, p1 = mat2(c1, -s1, s1, c1) * q + floor(uT * 0.25) * 1.7, p2 = mat2(c2, -s2, s2, c2) * q + floor(uT * 0.25 + 0.5) * 2.3 + 5.0;
    float n = mix(fbm(p2 * 2.2), fbm(p1 * 2.2), w1);
    float n2 = mix(fbm(p2 * 6.5 + 3.0), fbm(p1 * 6.5 + 3.0), w1);
    float bands = 0.5 + 0.5 * sin(r * 15.0 + n * 11.0);
    float lum = (exp(-u * 3.6) * 1.05 + 0.07) * (0.25 + 1.1 * bands * n2 * (0.5 + n));
    lum *= smoothstep(0.0, 0.05, u) * smoothstep(1.0, 0.62, u);
    vec3 col = mix(cA, cB, smoothstep(0.0, 0.22, u)); col = mix(col, cC, smoothstep(0.2, 0.55, u)); col = mix(col, cD, smoothstep(0.5, 1.0, u));
    float d = sin(a);                                                      // +1 = side moving towards the viewer
    col *= 1.0 + uDop * d; col = mix(col, col * vec3(0.75, 0.95, 1.35), max(d, 0.0) * 0.45); col = mix(col, col * vec3(1.25, 0.6, 0.85), max(-d, 0.0) * 0.5);
    if (uHalo > 0.5) {                                                      // lensed image of the far side: strongest above and below the shadow
      lum *= 0.35 + 0.65 * pow(abs(sin(a)), 1.5);
      float pr = exp(-pow((r - 1.045) / 0.022, 2.0));                       // photon ring
      col += vec3(0.9, 0.9, 1.0) * pr * 1.3;
      lum += pr * 0.8;
    }
    gl_FragColor = vec4(col * lum * uGain, 1.0);
  }`;
function bhMat(R, r0, r1, o = {}) {
  return new THREE.ShaderMaterial({ vertexShader: BH_VERT, fragmentShader: BH_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false,
    uniforms: { uT: BH_T, uR: { value: R }, uR0: { value: r0 }, uR1: { value: r1 }, uDop: { value: o.dop ?? .55 }, uGain: { value: (o.gain ?? 1) * .62 }, uHalo: { value: o.halo ? 1 : 0 }, uSpin: { value: o.spin ?? 1 },
      cA: { value: new THREE.Color(.88, .95, 1.0) }, cB: { value: new THREE.Color(.42, .86, 1.0) }, cC: { value: new THREE.Color(.55, .3, 1.0) }, cD: { value: new THREE.Color(.95, .18, .62) } } });
}
let _bhGlowTex = null;
function makeBlackHole(R, o = {}) {
  const g = new THREE.Group(), seg = o.small ? 64 : 160;
  const hole = new THREE.Mesh(new THREE.SphereGeometry(R, o.small ? 24 : 48, o.small ? 16 : 32), new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false, fog: false })); g.add(hole);
  const disk = new THREE.Mesh(new THREE.RingGeometry(R * 1.18, R * 3.7, seg, 1), bhMat(R, 1.18, 3.7, o)); disk.rotation.x = Math.PI / 2 - (o.tilt ?? .2); g.add(disk);
  disk.onBeforeRender = () => { BH_T.value = performance.now() / 1000; };
  // camera-facing lensed halo + photon ring (re-aimed every frame so it always wraps the shadow)
  const halo = new THREE.Mesh(new THREE.RingGeometry(R * .98, R * 1.85, seg, 1), bhMat(R, 1.0, 1.85, Object.assign({}, o, { halo: true, gain: (o.gain ?? 1) * .9, dop: .35 })));
  const _q = new THREE.Quaternion();
  halo.onBeforeRender = (r, s, cam) => { g.getWorldQuaternion(_q).invert(); halo.quaternion.copy(_q.multiply(cam.quaternion)); halo.updateMatrixWorld(); };
  halo.frustumCulled = false; g.add(halo);
  _bhGlowTex ||= canvasTex(256, 256, (x, w, h) => { const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.16, 'rgba(255,255,255,.0)'); gr.addColorStop(.22, 'rgba(255,255,255,.45)'); gr.addColorStop(.45, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); });
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: _bhGlowTex, color: 0x7a46ff, transparent: true, opacity: o.glow ?? .55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  glow.scale.setScalar(R * 9); g.add(glow);
  const glow2 = new THREE.Sprite(glow.material.clone()); glow2.material.color.set(0xff2fa0); glow2.material.opacity = (o.glow ?? .55) * .45; glow2.scale.setScalar(R * 14); g.add(glow2);
  g.userData.bh = { disk, halo, glow };
  return g;
}
// ---------- EVENT HORIZON: glass platform beside a giant black hole ----------
function buildEventHorizon() {
  const g = new THREE.Group();
  g.add(gradientSky([[0, '#05010f'], [.4, '#120530'], [.55, '#2a0a40'], [.7, '#0a0420'], [1, '#020008']]));
  // starfield
  const N = GFX.level === 'low' ? 1500 : 4000, sp = new Float32Array(N * 3), sc = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const v = new THREE.Vector3(rand(-1, 1), rand(-.3, 1), rand(-1, 1)).normalize().multiplyScalar(rand(150, 260)); sp.set([v.x, v.y, v.z], i * 3); const w = rand(.6, 1); sc.set([w, w * rand(.8, 1), 1], i * 3); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(sc, 3));
  g.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.4, sizeAttenuation: false, vertexColors: true, toneMapped: false, fog: false })));
  // nebula clouds
  const neb = canvasTex(256, 256, (x, w, h) => { const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(.5, 'rgba(255,255,255,.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, w, h); });
  for (const [x, y, z, s, c] of [[-80, 40, -170, 130, 0x8a3aff], [90, 20, -180, 110, 0x3a6aff], [10, 70, -200, 160, 0xff3a8a], [-30, 5, -150, 90, 0x3affd8]]) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: neb, color: c, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.position.set(x, y, z); m.scale.setScalar(s); g.add(m);
  }
  // the black hole + accretion disk + photon ring
  const bh = makeBlackHole(13, { tilt: .2, glow: .35, gain: .85 }); bh.position.set(6, 16, -95); g.add(bh);
  // glass hex platform
  const hex = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#05060f'; x.fillRect(0, 0, w, h); x.strokeStyle = '#5ad8ff'; x.lineWidth = 3; const R = 40;
    for (let r = -1; r < 9; r++) for (let q = -1; q < 9; q++) { const cx = q * R * 1.5, cy = r * R * 1.732 + (q % 2) * R * .866; x.beginPath(); for (let k = 0; k <= 6; k++) { const a = k / 6 * 6.283; x.lineTo(cx + Math.cos(a) * R * .96, cy + Math.sin(a) * R * .96); } x.stroke(); } }, [10, 10]);
  const hexE = canvasTex(512, 512, (x, w, h) => { x.drawImage(hex.image, 0, 0); }, [10, 10]);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(19, 6), std({ map: hex, emissive: 0x2a8aff, emissiveMap: hexE, emissiveIntensity: .32, roughness: .16, metalness: .75 }));
  floor.rotation.x = -Math.PI / 2; floor.rotation.z = Math.PI / 6; floor.receiveShadow = true; g.add(floor);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(19, .15, 8, 6), glowMat(0x9a6aff)); rim.rotation.x = Math.PI / 2; rim.rotation.z = Math.PI / 6; rim.position.y = .05; g.add(rim);
  const under = new THREE.Mesh(new THREE.CylinderGeometry(19, 6, 6, 6, 1, true), std({ color: 0x0a0a18, metalness: .8, roughness: .3, side: THREE.DoubleSide })); under.position.y = -3.02; under.rotation.y = Math.PI / 6; g.add(under);
  const pylons = [];
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + Math.PI / 6, x = Math.cos(a) * 17.5, z = Math.sin(a) * 17.5 - 4; if (z > 2) continue;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.15, .3, 7, 8), std({ color: 0x1a1a2a, metalness: .9, roughness: .3 })); p.position.set(x, 3.5, z); g.add(p);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(.45, 16, 12), glowMat(0xb08aff)); orb.position.set(x, 7.2, z); g.add(orb); pylons.push(orb); }
  // drifting asteroids
  const rocks = [], rm = rockMat(0x4a4450), astGeos = [11, 12, 13].map(s => rockGeo(1, s));
  for (let i = 0; i < (GFX.level === 'low' ? 14 : 34); i++) { const r = new THREE.Mesh(astGeos[i % 3], rm); r.scale.setScalar(rand(.4, 2.6)); const a = rand(6.283), d = rand(26, 70);
    r.position.set(Math.cos(a) * d, rand(-6, 22), Math.sin(a) * d * .6 - 40); r.userData = { a, d, s: rand(.01, .04), y: r.position.y }; g.add(r); rocks.push(r); }
  const fog = new THREE.FogExp2(0x07031a, .006);
  return { group: g, fog, bg: new THREE.Color(0x020008), hemi: [0x9a8aff, 0x10081a, .55], key: 0xe8e0ff, keyI: 2.2, rim: [0xb07aff, 0x35d8ff], rimI: 1.6, bloom: .85, exposure: 1.0,
    floor, reflect: .72, ambient: { kind: 'swirl', color: 0xc09aff, rate: 26 },
    update(t) { for (let i = 0; i < pylons.length; i++) pylons[i].scale.setScalar(1 + Math.sin(t * 3 + i) * .15);
      for (const r of rocks) { r.userData.a += r.userData.s * .02; r.rotation.x += .003; r.rotation.y += .002; r.position.x = Math.cos(r.userData.a) * r.userData.d; r.position.z = Math.sin(r.userData.a) * r.userData.d * .6 - 40; r.position.y = r.userData.y + Math.sin(t + r.userData.d) * .5; } } };
}

// ---------- particles ----------
class Particles {
  constructor(n = 4000) {
    this.n = n; this.i = 0; this.count = 0; this.drawn = 0; this.attrs = ['position', 'color', 'size', 'alpha'];
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.size = new Float32Array(n); this.alpha = new Float32Array(n);
    this.vel = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n); this.grav = new Float32Array(n); this.drag = new Float32Array(n);
    this.s0 = new Float32Array(n); this.s1 = new Float32Array(n);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = geo;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { scale: { value: innerHeight } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA;
        void main(){ vC=color; vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*300.0/-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d=gl_PointCoord-.5; float r=length(d); if(r>.5) discard; float a=smoothstep(.5,0.,r); gl_FragColor=vec4(vC*(1.0+a*1.5),a*vA); }`,
    });
    this.points = new THREE.Points(geo, mat); this.points.frustumCulled = false; scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, life, size0, size1, r, g, b, grav = 0, drag = 0) {
    if (GFX.level === 'low' && Math.random() < .5) return;
    let i; if (this.count < this.n) i = this.count++; else { i = this.i; this.i = (this.i + 1) % this.n; } // full: recycle the oldest slots
    const k = i * 3, P = this.pos, V = this.vel, C = this.col;
    P[k] = x; P[k + 1] = y; P[k + 2] = z; V[k] = vx; V[k + 1] = vy; V[k + 2] = vz; C[k] = r; C[k + 1] = g; C[k + 2] = b;
    this.life[i] = life; this.max[i] = life; this.s0[i] = size0; this.s1[i] = size1; this.grav[i] = grav; this.drag[i] = drag; this.size[i] = size0; this.alpha[i] = 0;
  }
  kill(i) { // move the last live particle into slot i
    const j = --this.count; if (i === j) return;
    const a = i * 3, b = j * 3, P = this.pos, V = this.vel, C = this.col;
    for (let q = 0; q < 3; q++) { P[a + q] = P[b + q]; V[a + q] = V[b + q]; C[a + q] = C[b + q]; }
    this.life[i] = this.life[j]; this.max[i] = this.max[j]; this.s0[i] = this.s0[j]; this.s1[i] = this.s1[j]; this.grav[i] = this.grav[j]; this.drag[i] = this.drag[j]; this.size[i] = this.size[j]; this.alpha[i] = this.alpha[j];
  }
  update(dt) {
    const P = this.pos, V = this.vel;
    for (let i = 0; i < this.count;) {
      if ((this.life[i] -= dt) <= 0) { this.kill(i); continue; }
      const t = 1 - this.life[i] / this.max[i], k = i * 3, d = Math.exp(-this.drag[i] * dt);
      V[k] *= d; V[k + 1] = V[k + 1] * d - this.grav[i] * dt; V[k + 2] *= d;
      P[k] += V[k] * dt; P[k + 1] += V[k + 1] * dt; P[k + 2] += V[k + 2] * dt;
      if (P[k + 1] < .02 && this.grav[i] > 0) { P[k + 1] = .02; V[k + 1] *= -.3; }
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t; this.alpha[i] = t < .1 ? t * 10 : 1 - (t - .1) / .9;
      i++;
    }
    const c = this.count; this.geo.setDrawRange(0, c); this.points.visible = c > 0;
    if (c === 0 && this.drawn === 0) return; this.drawn = c;
    const at = this.geo.attributes;
    for (const a of this.attrs) { const A = at[a]; A.clearUpdateRanges(); A.addUpdateRange(0, c * A.itemSize); A.needsUpdate = true; }
  }
}

class FX {
  constructor() {
    this.p = new Particles(5000);
    this.rings = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(.7, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.visible = false; scene.add(m); this.rings.push({ m, t: 0, life: 1, s: 1 });
    }
    this.ri = 0; this.flashT = 0;
    const star = canvasTex(256, 256, (x, w, h) => { x.translate(128, 128); const g = x.createRadialGradient(0, 0, 0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.18, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-128, -128, 256, 256);
      x.fillStyle = 'rgba(255,255,255,.95)'; for (let i = 0; i < 12; i++) { x.rotate(Math.PI / 6); const L = i % 2 ? 70 : 126; x.beginPath(); x.moveTo(0, -7); x.lineTo(L, 0); x.lineTo(0, 7); x.fill(); } });
    this.bursts = []; for (let i = 0; i < 6; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: star, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false })); s.visible = false; s.renderOrder = 10; scene.add(s); this.bursts.push({ s, t: 0, life: .16, size: 1 }); }
    this.bi = 0;
  }
  burst(pos, color, size = 1) { const b = this.bursts[this.bi]; this.bi = (this.bi + 1) % this.bursts.length; b.s.position.set(pos.x, pos.y, pos.z + .4); b.s.material.color.set(color); b.s.material.rotation = rand(6.28); b.t = 0; b.size = size; b.s.visible = true; }
  ring(pos, color, size = 1, life = .25) {
    const r = this.rings[this.ri]; this.ri = (this.ri + 1) % this.rings.length;
    r.m.position.copy(pos); r.m.material.color.set(color); r.t = 0; r.life = life; r.s = size; r.m.visible = true;
  }
  sparks(pos, color, n = 24, speed = 6, size = .07) {
    const c = _fxc.set(color);
    for (let i = 0; i < n; i++) {
      const a = rand(Math.PI * 2), e = rand(-1, 1), s = rand(.3, 1) * speed;
      this.p.emit(pos.x, pos.y, pos.z + .3, Math.cos(a) * s, Math.sin(a) * s * .8 + e, rand(-1, 1) * s * .4, rand(.15, .4), size * rand(.6, 1.4), 0, c.r, c.g, c.b, 9, 3);
    }
    this.p.emit(pos.x, pos.y, pos.z + .3, 0, 0, 0, .12, size * 9, size * 14, c.r, c.g, c.b);
  }
  hit(pos, pow, color = 0xffd36a) {
    PostFX.kick(pow * .45);
    if (pow >= 1.3) for (let i = 0; i < 18 * pow; i++) { const a = rand(Math.PI * 2), s = rand(3, 9); this.p.emit(pos.x, pos.y, pos.z + .3, Math.cos(a) * s, Math.sin(a) * s, rand(-2, 2), rand(.15, .3), .05, .01, 1, 1, 1, 0, 6); }
    this.burst(pos, color, .45 + pow * .5);
    this.sparks(pos, color, 20 + pow * 30, 4.5 + pow * 6, .06 + pow * .035);
    this.sparks(pos, 0xffffff, 6 + pow * 6, 3 + pow * 3, .04);
    this.ring(pos, color, .18 + pow * .2, .14 + pow * .04);
    if (pow > 1.2) { this.ring(pos, 0xffffff, .35 + pow * .15, .2); this.light(pos, color, 5 * pow); }
    if (pow >= 1.5) PostFX.shock(pos, (pow - 1.2) * 1.4);
  }
  block(pos) { this.sparks(pos, 0x6ab8ff, 16, 4, .05); this.ring(pos, 0x6ab8ff, .45, .15); }
  dust(x, amt = 1) {
    for (let i = 0; i < 10 * amt; i++) { const a = rand(6.283), s = rand(1.5, 3.2) * Math.min(1.4, amt + .4); this.p.emit(x + Math.cos(a) * .15, .05, Math.sin(a) * .15, Math.cos(a) * s, rand(.1, .5), Math.sin(a) * s * .6, rand(.35, .6), .1, .38 * amt, .42, .38, .33, .5, 3.5); }
    for (let i = 0; i < 18 * amt; i++) this.p.emit(x + rand(-.3, .3), .05, rand(-.3, .3), rand(-2, 2), rand(.3, 1.4), rand(-1.5, 1.5), rand(.4, .9), .12, .5 * amt, .35, .3, .26, 1, 2.5);
  }
  flame(hand, face, col) {
    const cc = col ? _fxc2.set(col) : null;
    for (let i = 0; i < 7; i++) {
      const sp = rand(5, 8), c = Math.random();
      if (cc && col !== 0xff7a20) this.p.emit(hand.x + face * .1, hand.y, hand.z, face * sp + rand(-.5, .5), rand(-.6, .9), rand(-.6, .6), rand(.22, .34), .08, rand(.35, .6), c < .3 ? 1 : cc.r, c < .3 ? 1 : cc.g, c < .3 ? 1 : cc.b, -2, 1.2);
      else this.p.emit(hand.x + face * .1, hand.y, hand.z, face * sp + rand(-.5, .5), rand(-.6, .9), rand(-.6, .6), rand(.22, .34), .08, rand(.35, .6), 1, c < .3 ? .9 : .45 + c * .2, c < .15 ? .5 : .08, -2, 1.2);
    }
  }
  parry(pos) { this.ring(pos, 0x7ad8ff, 1.2, .3); this.ring(pos, 0xffffff, .7, .2); this.sparks(pos, 0xbfeaff, 40, 7, .07); this.light(pos, 0x7ad8ff, 12); PostFX.kick(.6); }
  shatter(pos) {
    this.ring(pos, 0xff4040, 1.6, .35); this.light(pos, 0xff4040, 14); PostFX.kick(1); PostFX.shock(pos, 1);
    for (let i = 0; i < 46; i++) { const a = rand(Math.PI * 2), s = rand(2, 8); this.p.emit(pos.x, pos.y, pos.z + .3, Math.cos(a) * s, Math.sin(a) * s + 2, rand(-2, 2), rand(.4, .9), rand(.06, .14), .02, .75, .9, 1, 14, 1.5); }
  }
  crack(x, size = 1) {
    if (!this.crackTex) this.crackTex = canvasTex(256, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(10,8,6,.9)'; c.lineCap = 'round';
      for (let i = 0; i < 9; i++) { let px = 128, py = 128, a = i / 9 * Math.PI * 2 + rand(-.2, .2); c.lineWidth = 5; c.beginPath(); c.moveTo(px, py);
        for (let k = 0; k < 7; k++) { px += Math.cos(a) * rand(10, 18); py += Math.sin(a) * rand(10, 18); a += rand(-.5, .5); c.lineWidth = Math.max(1, 5 - k * .7); c.lineTo(px, py); } c.stroke(); }
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 50); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    if (!this.cracks) this.cracks = [];
    let d = this.cracks.find(k => k.life <= 0);
    if (!d) { if (this.cracks.length >= 6) d = this.cracks.shift(); else d = { m: new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.crackTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })) }; d.m.rotation.x = -Math.PI / 2; scene.add(d.m); this.cracks.push(d); }
    d.m.position.set(x, .02, 0); d.m.scale.setScalar(1.8 * size); d.m.rotation.z = rand(6.28); d.life = 4; d.m.material.opacity = 1; d.m.visible = true;
  }
  afterimage(f) {
    if (GFX.level === 'low') return;
    const ghost = f.h.root.clone(true), mat = new THREE.MeshBasicMaterial({ color: f.c.accent, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    ghost.traverse(o => { if (o.userData.shadowProxy) { o.visible = false; return; } if (o.isMesh) { o.material = mat; o.castShadow = false; } });
    scene.add(ghost); if (!this.ghosts) this.ghosts = []; this.ghosts.push({ m: ghost, mat, life: .45 });
  }
  explode(pos, scale = 1, color = 0xff8a30) {
    const c = _fxc.set(color);
    for (let i = 0; i < 70 * scale; i++) {
      const a = rand(Math.PI * 2), e = rand(-1, 1), s = rand(1, 7) * scale;
      this.p.emit(pos.x, pos.y, pos.z, Math.cos(a) * s * Math.sqrt(1 - e * e), Math.abs(e) * s + 1, Math.sin(a) * s * .6, rand(.3, .8), .15 * scale, rand(.4, .9) * scale, c.r, c.g * rand(.6, 1.1), c.b, 2, 2.5);
    }
    for (let i = 0; i < 25 * scale; i++) this.p.emit(pos.x + rand(-.4, .4) * scale, pos.y, pos.z + rand(-.4, .4), rand(-1, 1), rand(.5, 2) * scale, rand(-1, 1), rand(.8, 1.6), .3 * scale, 1.2 * scale, .25, .18, .15, -.5, 1);
    this.ring(pos, color, 1.4 * scale, .35); this.light(pos, color, 14 * scale);
  }
  trail(pos, color, size = .1) { const c = _fxc.set(color); this.p.emit(pos.x, pos.y, pos.z, rand(-.3, .3), rand(-.3, .3), rand(-.3, .3), .3, size, 0, c.r, c.g, c.b); }
  light(pos, color, i) { flashLight.position.copy(pos); flashLight.position.z += .8; flashLight.color.set(color); flashLight.intensity = Math.max(flashLight.intensity, i); }
  update(dt) {
    this.p.update(dt);
    for (const r of this.rings) if (r.m.visible) {
      r.t += dt; const u = r.t / r.life; if (u >= 1) { r.m.visible = false; continue; }
      r.m.scale.setScalar(r.s * (.3 + ease.out(u) * 1.2)); r.m.material.opacity = 1 - u; r.m.quaternion.copy(camera.quaternion);
    }
    flashLight.intensity *= Math.exp(-dt * 9);
    for (const b of this.bursts) if (b.s.visible) { b.t += dt; const u = b.t / b.life; if (u >= 1) { b.s.visible = false; continue; } b.s.scale.setScalar(b.size * (.5 + u * 1.1)); b.s.material.opacity = 1 - u * u; }
    if (this.cracks) for (const d of this.cracks) if (d.life > 0) { d.life -= dt; d.m.material.opacity = Math.min(1, d.life); if (d.life <= 0) d.m.visible = false; }
    if (this.ghosts) for (let i = this.ghosts.length - 1; i >= 0; i--) { const g = this.ghosts[i]; g.life -= dt; g.mat.opacity = Math.max(0, g.life / .45 * .5); g.m.position.y += dt * .3; if (g.life <= 0) { scene.remove(g.m); this.ghosts.splice(i, 1); } }
  }
}

// ---------- props: projectiles & ultimate objects ----------
// these are rebuilt for every special / ultimate and dropped with scene.remove: their geometry is swapped for one shared copy per
// part (marked keep, so disposeTree leaves it alone), otherwise every ultimate left ~100 GPU buffers behind for the rest of the session
const _propGeo = {};
function keepGeos(key, root) {
  const list = _propGeo[key] || (_propGeo[key] = []); let i = 0;
  root.traverse(o => { if (!o.isMesh || !o.geometry) return; const c = list[i]; if (c) { if (c !== o.geometry) { o.geometry.dispose(); o.geometry = c; } } else { o.geometry.userData.keep = true; list[i] = o.geometry; } i++; });
  return root;
}
let _chipTex = null;
function makeGPU(scale = 1) {
  const g = new THREE.Group();
  const pcb = new THREE.Mesh(new THREE.BoxGeometry(.42, .04, .2), std({ color: 0x1b2a1e, roughness: .4, metalness: .5, emissive: 0x6dff4a, emissiveIntensity: .25 }));
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(.4, .05, .18), std({ color: 0x1a1a1c, roughness: .3, metalness: .9 })); shroud.position.y = .045;
  g.add(pcb, shroud);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(.43, .012, .012), new THREE.MeshBasicMaterial({ color: 0x6dff4a, toneMapped: false })); edge.position.set(0, .07, .09); g.add(edge);
  g.fans = [];
  for (const x of [-.1, .1]) {
    const fan = new THREE.Group(); fan.position.set(x, .072, 0);
    fan.add(new THREE.Mesh(new THREE.TorusGeometry(.075, .008, 6, 20), std({ color: 0x444, metalness: .8, roughness: .3 })).rotateX(Math.PI / 2));
    for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.065, .004, .022), std({ color: 0x0c0c0c })); b.position.x = .035; const piv = new THREE.Group(); piv.rotation.y = i / 7 * Math.PI * 2; b.rotation.x = .5; piv.add(b); fan.add(piv); }
    g.add(fan); g.fans.push(fan);
  }
  g.scale.setScalar(scale); g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return keepGeos('gpu', g);
}
function makeRocket(scale = 1) {
  const g = new THREE.Group(), white = std({ color: 0xf2f2f2, roughness: .3, metalness: .4 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .36, 14), white); body.rotation.z = Math.PI / 2; g.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(.055, .14, 14), white); nose.rotation.z = -Math.PI / 2; nose.position.x = .25; g.add(nose);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(.1, .004, .07), std({ color: 0x222 })); f.position.x = -.14; f.rotation.x = i * Math.PI / 4 * 2; f.position.y = 0; g.add(f); }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(.05, .26, 12), new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false, transparent: true, opacity: .9, blending: THREE.AdditiveBlending }));
  flame.rotation.z = Math.PI / 2; flame.position.x = -.31; g.add(flame); g.flame = flame;
  g.scale.setScalar(scale); return keepGeos('rocket', g);
}
function makeChip() {
  const g = new THREE.Group();
  const own = stageTexs; stageTexs = null; // one shared die texture for every chip (not tied to an arena)
  const die = _chipTex || (_chipTex = canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#121418'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#6dff4a'; x.lineWidth = 3; for (let i = 0; i < 26; i++) { x.beginPath(); const a = rand(w), b = rand(h); x.moveTo(a, b); x.lineTo(a + rand(-200, 200), b); x.lineTo(a + rand(-200, 200), b + rand(-200, 200)); x.stroke(); }
    x.fillStyle = '#1e2a20'; x.fillRect(120, 120, 272, 272); x.strokeRect(120, 120, 272, 272);
    x.font = 'bold 72px Oswald, sans-serif'; x.fillStyle = '#6dff4a'; x.textAlign = 'center'; x.fillText('AI-9000', 256, 270); x.font = '28px Oswald'; x.fillText('TENSOR CORE', 256, 320);
  })); stageTexs = own;
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, .3, 2.4), [std({ color: 0x18181c, metalness: .7, roughness: .3 }), std({ color: 0x18181c, metalness: .7, roughness: .3 }), std({ map: die, emissive: 0xffffff, emissiveMap: die, emissiveIntensity: 1.4 }), std({ color: 0x18181c }), std({ color: 0x18181c, metalness: .7, roughness: .3 }), std({ color: 0x18181c, metalness: .7, roughness: .3 })]);
  g.add(top);
  const gold = std({ color: 0xffc040, metalness: 1, roughness: .25 });
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) {
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(.08, .05, .3), gold); p1.position.set(-1.05 + i * .19, -.12, s * 1.32); g.add(p1);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(.3, .05, .08), gold); p2.position.set(s * 1.32, -.12, -1.05 + i * .19); g.add(p2);
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return keepGeos('chip', g);
}
function makeStarship() {
  const g = new THREE.Group(), steel = std({ color: 0xd4d7dd, metalness: 1, roughness: .2 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, 6, 32), steel); g.add(body);
  const nose = new THREE.Mesh(new THREE.LatheGeometry([...Array(12)].map((_, i) => { const t = i / 11; return new THREE.Vector2(.9 * Math.sqrt(1 - t * t) + .01, t * 2.6); }), 32), steel);
  nose.position.y = 3; g.add(nose);
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(.12, 1.8, 1.2), steel); f.position.set(s * 1, -2, 0); g.add(f); const f2 = new THREE.Mesh(new THREE.BoxGeometry(.1, 1, .8), steel); f2.position.set(s * .9, 3.4, 0); g.add(f2); }
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(.6, .3, 1.6, 20), new THREE.MeshBasicMaterial({ color: 0x9fd0ff, toneMapped: false, transparent: true, opacity: .8, blending: THREE.AdditiveBlending }));
  glow.position.y = -3.8; g.add(glow); g.glow = glow;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return keepGeos('starship', g);
}

