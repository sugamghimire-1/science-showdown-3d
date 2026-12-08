// ===== 01_core.js =====
// ---------- utilities ----------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = arr => arr[(Math.random() * arr.length) | 0];
const damp = (k, dt) => 1 - Math.exp(-k * dt);
// HP is 250 for every fighter; regular hits, skills and ultimates are scaled to it. Character specials (sp) deal their exact listed damage.
const HP_SCALE = .25;
// ---------- motion: Anime.js easing curves in plain JS (works offline, no library) ----------
const EASE = {
  linear: t => t,
  inQuad: t => t * t,
  outQuad: t => 1 - (1 - t) * (1 - t),
  outCubic: t => 1 - Math.pow(1 - t, 3),
  inOutQuad: t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  outExpo: t => t >= 1 ? 1 : 1 - Math.pow(2, -10 * t),
  inExpo: t => t <= 0 ? 0 : Math.pow(2, 10 * t - 10),
  outBack: t => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
  inBack: t => 2.70158 * t * t * t - 1.70158 * t * t,
  outElastic: t => t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI / 3)) + 1,
};
// anim(target, { prop: to | [from, to] }, { duration, delay, easing, update, complete }) — an anime()-style tween on any JS object.
// Runs on its own real-time clock, so it keeps moving during hit-stop and slow motion.
const _tweens = []; let _twLast = 0;
function anim(target, props, o = {}) {
  const tw = { target, p: {}, dur: Math.max(1, o.duration ?? 400), delay: o.delay ?? 0, ease: EASE[o.easing || 'outExpo'] || EASE.outExpo, t: 0, update: o.update, complete: o.complete, started: false, props };
  _tweens.push(tw); if (_tweens.length === 1) { _twLast = 0; requestAnimationFrame(_twTick); }
  return tw;
}
function animStop(target) { for (let i = _tweens.length - 1; i >= 0; i--) if (_tweens[i].target === target) _tweens.splice(i, 1); }
function _twTick(now) {
  const dt = _twLast ? Math.min(50, now - _twLast) : 16; _twLast = now;
  for (let i = _tweens.length - 1; i >= 0; i--) {
    const tw = _tweens[i]; tw.t += dt; if (tw.t < tw.delay) continue;
    if (!tw.started) { tw.started = true; for (const k in tw.props) { const v = tw.props[k]; tw.p[k] = Array.isArray(v) ? v : [tw.target[k], v]; } }
    const u = clamp((tw.t - tw.delay) / tw.dur, 0, 1), e = tw.ease(u);
    for (const k in tw.p) tw.target[k] = tw.p[k][0] + (tw.p[k][1] - tw.p[k][0]) * e;
    if (tw.update) tw.update(tw.target, u);
    if (u >= 1) { _tweens.splice(i, 1); if (tw.complete) tw.complete(tw.target); }
  }
  if (_tweens.length) requestAnimationFrame(_twTick);
}
const ease = {
  lin: t => t,
  out: t => 1 - (1 - t) * (1 - t),
  in: t => t * t,
  io: t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  back: t => { const c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  snap: t => 1 - Math.pow(1 - t, 4),
};
const $ = id => document.getElementById(id);
const FPS = 60, DT = 1 / FPS;

// ---------- graphics settings (saved between sessions) ----------
const FPS_CAPS = [25, 30, 45, 60, 75, 90, 120, 144, 165, 240, 0];
const fpsUnlocked = () => !!(window.ssApp && window.ssApp.fpsUnlocked); // above 60 FPS needs the app restarted with v-sync off
// first run: pick a graphics level this PC can hold at 60 fps from its GPU / RAM / CPU (integrated graphics -> MEDIUM, very old or
// software rendering -> LOW, real graphics cards -> HIGH; ULTRA is never picked automatically). A level the player chose in the
// menu is saved as levelBy:'user' and always wins. The probe uses a throwaway WebGL context so the real renderer can be created
// with the right settings (no MSAA buffer on LOW).
const HW = (() => {
  const app = window.ssApp || {}, ram = app.ramGB || navigator.deviceMemory || 0, cores = app.cores || navigator.hardwareConcurrency || 4;
  let gpu = '';
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2', { powerPreference: 'high-performance' }) || c.getContext('webgl');
    if (gl) { const e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String((e && gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || ''); const lc = gl.getExtension('WEBGL_lose_context'); if (lc) lc.loseContext(); }
  } catch (e) { }
  const g = gpu.toLowerCase();
  let level, kind;
  if (!g || /swiftshader|llvmpipe|softpipe|software|basic render/.test(g)) { level = 'low'; kind = 'software'; }
  else if (/nvidia|geforce|quadro|rtx|gtx|radeon.*\b(rx|pro|r9)\b|arc\(tm\) a\d|\barc a\d/.test(g)) { level = 'high'; kind = 'discrete'; }
  else if (/radeon.*\b(6[5-9]0|7[4-9]0|8[4-9]0)m\b/.test(g)) { level = 'high'; kind = 'apu'; } // Radeon 680M / 780M / 890M class
  else if (/intel/.test(g)) { // Iris Xe, UHD, Arc iGPU, HD 510-630: MEDIUM · HD 2000-6000, HD 400/500 (Atom/Celeron), GMA: LOW
    kind = 'integrated'; const m = g.match(/hd graphics (\d{3,4})/);
    level = /uhd|iris|\barc|\bxe\b/.test(g) ? 'medium' : m && +m[1] >= 510 && +m[1] < 1000 ? 'medium' : 'low';
  }
  else if (/amd|radeon|ati /.test(g)) { level = /\br[2-7] graphics|hd [5-8]\d{3}/.test(g) ? 'low' : 'medium'; kind = 'integrated'; } // Vega / "Radeon(TM) Graphics" APUs
  else { level = 'medium'; kind = 'unknown'; } // Adreno, anything new: MEDIUM, the dynamic resolution + governor sort out the rest
  if ((ram && ram <= 4) || cores <= 2) level = 'low';
  else if (level === 'high' && ((ram && ram <= 8 && kind !== 'discrete') || cores <= 4)) level = 'medium'; // iGPU memory is system RAM
  return { gpu, kind, ram, cores, level };
})();
window.__ssHW = HW; // diagnostics (console)
const GFX = { level: HW.level, levelBy: 'auto', fps: false, style: 'real', calm: false, ver: 4, music: 80, sfx: 100, shake: 100, fpsCap: 60, res: 'auto' };
let gfxSysLevel = HW.level; // the level set by the game itself (auto-detect / quality governor), not by the player
try {
  const s = JSON.parse(localStorage.getItem('ss_gfx') || '{}');
  // keep the player's own choice; saves from v2.0.0 had no levelBy, and a saved 'high' there was usually just the old default
  if (['low', 'medium', 'high', 'ultra'].includes(s.level) && (s.levelBy === 'user' || (!s.levelBy && s.level !== 'high'))) { GFX.level = s.level; GFX.levelBy = 'user'; gfxSysLevel = null; }
  GFX.fps = !!s.fps; GFX.calm = !!s.calm;
  for (const k of ['music', 'sfx', 'shake']) if (typeof s[k] === 'number') GFX[k] = s[k];
  if (FPS_CAPS.includes(s.fpsCap)) GFX.fpsCap = s.fpsCap; // 0 = unlimited
  if (['auto', 100, 85, 70, 50].includes(s.res)) GFX.res = s.res;
  // v4 introduces the Realistic style as the default; older saves get upgraded once
  if (s.ver >= 4 && ['toy', 'classic', 'real'].includes(s.style)) GFX.style = s.style;
} catch (e) { }
let gfxGov = null; // { from, to } once the quality governor (05_world.js) has stepped the level down for this session
const gfxSculptLevel = () => gfxGov && GFX.level === gfxGov.to ? gfxGov.from : GFX.level; // fighter mesh detail ignores governor steps (no re-sculpt mid-session)
function saveGfx() {
  if (gfxGov && GFX.level !== gfxGov.to) gfxGov = null; // the player picked a level: the governor's step no longer applies
  if (!gfxGov && GFX.level !== gfxSysLevel) { GFX.levelBy = 'user'; gfxSysLevel = null; } // the menu changed it: from now on the player's choice
  const o = Object.assign({}, GFX); if (gfxGov) o.level = gfxGov.from; // a governor step lasts this session only
  try { localStorage.setItem('ss_gfx', JSON.stringify(o)); } catch (e) { }
}

// ---------- input ----------
const keys = Object.create(null);
const keyHits = [];
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (!keys[e.code]) keyHits.push(e.code);
  keys[e.code] = true;
  Audio.unlock();
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
addEventListener('pointerdown', () => Audio.unlock());

const BINDS = [
  { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], lp: ['KeyJ'], lk: ['KeyK'], hp: ['KeyU'], s1: ['KeyI'], s2: ['KeyO'], ult: ['KeyP'], guard: ['KeyL'], dodge: ['Space'] },
  { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'],
    lp: ['Digit1', 'Numpad1'], lk: ['Digit2', 'Numpad2'], s2: ['Digit3', 'Numpad3'], s1: ['Digit4', 'Numpad4'], guard: ['Digit5', 'Numpad5'], ult: ['Digit6', 'Numpad6'], hp: ['Digit7', 'Numpad7'], dodge: ['Digit0', 'Numpad0'] },
];
const BTNS = ['left', 'right', 'up', 'down', 'lp', 'lk', 'hp', 's1', 's2', 'ult', 'guard', 'dodge'];

// ---------- saved key bindings (remap screen) ----------
const DEFAULT_BINDS = JSON.parse(JSON.stringify(BINDS));
try { const s = JSON.parse(localStorage.getItem('ss_keys2') || 'null'); if (s) { Object.assign(BINDS[0], s.p1 || {}); Object.assign(BINDS[1], s.p2 || {}); } } catch (e) { }
function saveBinds() { try { localStorage.setItem('ss_keys2', JSON.stringify({ p1: BINDS[0], p2: BINDS[1] })); } catch (e) { } }
function resetBinds() { for (const i of [0, 1]) for (const k in DEFAULT_BINDS[i]) BINDS[i][k] = DEFAULT_BINDS[i][k].slice(); saveBinds(); }
// controller rumble on hits (dual-rumble where supported)
function rumble(slot, strong, weak, ms = 120) {
  try { let n = 0; for (const gp of (navigator.getGamepads ? navigator.getGamepads() : [])) { if (!gp || !gp.connected) continue; if (n++ !== slot) continue; gp.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }); } } catch (e) { }
}
// ---------- gamepads (standard Xbox / PlayStation mapping) ----------
// X/□ punch · A/✕ kick · Y/△ launcher · B/○ dodge · LB/L1 special · RB/R1 signature · LT/RT ultimate · d-pad or left stick move · START pause
const GP = [null, null], GP_PREV = [{}, {}];
const GP_MAP = { lp: [2], lk: [0], hp: [3], dodge: [1], s1: [4], s2: [5], ult: [6, 7] };
let gpCount = 0; // Chromium only reports a pad after its first button press, which also fires this event
addEventListener('gamepadconnected', () => gpCount++); addEventListener('gamepaddisconnected', () => { gpCount = Math.max(0, gpCount - 1); });
function pollGamepads(inFight) {
  GP[0] = GP[1] = null; if (!gpCount) return; // no controller: skip the per-frame getGamepads() array
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  let slot = 0;
  for (const gp of pads) {
    if (!gp || !gp.connected || slot > 1) continue;
    const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const h = { left: b(14) || ax < -.45, right: b(15) || ax > .45, up: b(12) || ay < -.6, down: b(13) || ay > .6 };
    for (const k in GP_MAP) h[k] = GP_MAP[k].some(b);
    GP[slot] = h;
    // menus: turn pad presses into key presses (edge-triggered) so every screen works with a controller
    const prev = GP_PREV[slot], emit = (cond, code) => { if (cond && !prev[code]) { keyHits.push(code); Audio.unlock(); } prev[code] = cond; };
    const P1 = slot === 0;
    emit(h.up, P1 ? 'KeyW' : 'ArrowUp'); emit(h.down, P1 ? 'KeyS' : 'ArrowDown'); emit(h.left, P1 ? 'KeyA' : 'ArrowLeft'); emit(h.right, P1 ? 'KeyD' : 'ArrowRight');
    emit(b(0) && !inFight, P1 ? 'KeyJ' : 'Digit1'); emit(b(1) && !inFight, 'Escape'); emit(b(9), 'Escape'); emit(b(2) && !inFight, P1 ? 'KeyJ' : 'Digit1');
    slot++;
  }
}
class Pad {
  constructor(bind, slot) { this.bind = bind; this.slot = slot; this.held = {}; this.prev = {}; this.buf = {}; this.lastTap = { left: -99, right: -99 }; this.dash = null; }
  read() { // runs every sim step: plain loops, no closures
    if (this.bind) for (let i = 0; i < BTNS.length; i++) { const b = BTNS[i], ks = this.bind[b]; let on = false; for (let j = 0; j < ks.length; j++) if (keys[ks[j]]) { on = true; break; } this.held[b] = on; }
    const gp = this.slot != null ? GP[this.slot] : null;
    if (gp) for (const b of BTNS) if (gp[b]) this.held[b] = true;
  }
  update(frame) {
    this.read();
    for (const b of BTNS) {
      if (this.held[b] && !this.prev[b]) {
        this.buf[b] = frame;
        if (this.bind) { (this.hist || (this.hist = [])).push(b); if (this.hist.length > 30) this.hist.shift(); } // training input history
        if (b === 'left' || b === 'right') {
          if (frame - this.lastTap[b] < 14) this.dash = { dir: b, frame };
          this.lastTap[b] = frame;
        }
      }
      this.prev[b] = this.held[b];
    }
  }
  take(b, frame, win = 8) { const t = this.buf[b]; if (t != null && frame - t <= win) { this.buf[b] = null; return true; } return false; }
  takeDash(frame) { if (this.dash && frame - this.dash.frame <= 4) { const d = this.dash.dir; this.dash = null; return d; } return null; }
  clear() { this.buf = {}; this.dash = null; for (const b of BTNS) this.held[b] = false; }
}

// ---------- audio (all synthesized) ----------
const Audio = {
  ctx: null, master: null, music: null, sfx: null, muted: false, musicTimer: null, step: 0, nextT: 0, song: null,
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C();
      this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; this.master.connect(this.ctx.destination);
      const comp = this.ctx.createDynamicsCompressor(); comp.connect(this.master);
      this.sfx = this.ctx.createGain(); this.sfx.connect(comp);
      this.music = this.ctx.createGain(); this.music.connect(comp); this.applyVolumes();
      const len = this.ctx.sampleRate; this.noiseBuf = this.ctx.createBuffer(1, len, len);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (this.song) this.playSong(this.song);
    } catch (e) { this.ctx = null; }
  },
  applyVolumes() { if (!this.ctx) return; this.sfx.gain.value = .9 * GFX.sfx / 100; this.music.gain.value = .32 * GFX.music / 100; },
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.8; if (this.muted) speechSynthesis?.cancel(); return this.muted; },
  tone(freq, dur, type = 'sine', vol = .3, slide = 0, dest) {
    if (!this.ctx) return; const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + .02);
  },
  noise(dur, vol = .3, f0 = 2000, f1 = 400, q = 1, dest, when = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime + when, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noiseBuf; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || this.sfx); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
  },
  hit(power = 1) { // punch thud: low body thump + skin smack + crunch; heavy hits add a sub boom
    this.tone(120 - power * 25, .14 + power * .07, 'sine', .7 + power * .12, .4); this.tone(260, .05, 'triangle', .25, .5);
    this.noise(.05 + power * .03, .55, 4200, 900, .9); this.noise(.1 + power * .04, .35, 1400, 300, 1.2);
    if (power > 1.1) { this.tone(55, .35 + power * .1, 'sine', .55, .6); this.noise(.32, .32, 700, 60, .6); }
    if (power > 1.2) this.cheer(Math.min(1, power * .35));
  },
  block() { // metallic clink: two detuned bell partials + a bright tick
    this.tone(1760, .16, 'triangle', .16, .97); this.tone(2637, .11, 'sine', .11, .98); this.tone(5200, .04, 'sine', .06, 1);
    this.noise(.04, .32, 7000, 4000, 4); this.tone(180, .05, 'sine', .2, .6);
  },
  // crowd ambience: looping filtered noise "murmur" whose level follows the action (only during a fight)
  crowdStart() {
    if (!this.ctx || this.crowd) return; const c = this.ctx;
    const len = c.sampleRate * 3, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = .997 * b0 + w * .03; b1 = .985 * b1 + w * .05; b2 = .95 * b2 + w * .1; d[i] = (b0 + b1 + b2) * (.6 + .4 * Math.sin(i / c.sampleRate * 2.1 * Math.PI) * Math.sin(i / c.sampleRate * 0.7 * Math.PI)); }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 700; f1.Q.value = .6;
    const f2 = c.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 1600; f2.gain.value = 6; f2.Q.value = 1;
    const g = c.createGain(); g.gain.value = 0; src.connect(f1); f1.connect(f2); f2.connect(g); g.connect(this.sfx); src.start();
    this.crowd = { src, f1, g, level: 0, hype: 0 };
  },
  cheer(a = .5) { if (this.crowd) this.crowd.hype = Math.min(1.2, Math.max(this.crowd.hype, a)); },
  crowdTick(on, dt) {
    if (!this.ctx) return; if (on && !this.crowd) this.crowdStart(); const cr = this.crowd; if (!cr) return;
    cr.hype = Math.max(0, cr.hype - dt * .45);
    const tgt = on ? .1 + cr.hype * .55 : 0; cr.level += (tgt - cr.level) * Math.min(1, dt * (tgt > cr.level ? 9 : 2.5));
    cr.g.gain.setTargetAtTime(cr.level, this.ctx.currentTime, .05); cr.f1.frequency.setTargetAtTime(650 + cr.hype * 700, this.ctx.currentTime, .1);
  },
  koBoom() { // the big K.O.: impact crack, sub drop, rumble and an echo tail, then the crowd erupts
    if (!this.ctx) return; const c = this.ctx;
    const echo = c.createDelay(1); echo.delayTime.value = .23; const fb = c.createGain(); fb.gain.value = .38; const wet = c.createGain(); wet.gain.value = .5;
    echo.connect(fb); fb.connect(echo); echo.connect(wet); wet.connect(this.sfx); setTimeout(() => { try { fb.disconnect(); wet.disconnect(); } catch (e) { } }, 3500);
    this.tone(48, 1.8, 'sine', 1, .45, echo); this.tone(48, 1.8, 'sine', .9, .45);
    this.noise(.12, .9, 6000, 1200, .7); this.noise(1.4, .7, 1500, 40, .5, echo); this.tone(96, .9, 'sawtooth', .14, .3, echo);
    setTimeout(() => this.cheer(1.2), 250);
    for (let i = 0; i < 3; i++) setTimeout(() => this.tone(2200 + rand(600), .35, 'sine', .05, 1.25), 700 + i * 260); // whistles
  },
  whoosh(p = 1) { this.noise(.12 + p * .05, .14 + p * .05, 400, 2600, 1.4); },
  jump() { this.noise(.08, .1, 600, 1500, 1); },
  land() { this.tone(80, .08, 'sine', .3, .6); this.noise(.06, .15, 500, 200, 1); },
  boom(big = 1) { this.tone(70, .5 * big, 'sine', .7, .3); this.noise(.6 * big, .6, 1200, 60, .5); },
  fire() { this.noise(.18, .16, 900, 500, .4); },
  laser() { this.tone(1200, .25, 'sawtooth', .12, .25); },
  ui() { this.tone(660, .05, 'square', .1, 1.3); },
  parry() { this.tone(1800, .25, 'triangle', .25, .5); this.tone(2400, .15, 'sine', .15, .7); this.noise(.1, .3, 8000, 4000, 2); },
  shatter() { for (let i = 0; i < 5; i++) setTimeout(() => this.tone(2000 + rand(2500), .12, 'square', .06, .3), i * 25); this.noise(.4, .5, 6000, 1500, .8); this.tone(90, .4, 'sine', .5, .4); },
  rumble(d = 2) { this.noise(d, .45, 120, 40, .4); this.tone(42, d, 'sine', .5, .8); },
  riser(d = 2) { this.noise(d, .2, 300, 6000, 1.2); this.tone(120, d, 'sawtooth', .06, 6); },
  drop() { this.tone(55, 1.4, 'sine', .9, .35); this.noise(1.2, .6, 900, 40, .5); this.tone(110, .6, 'square', .12, .4); },
  crackle() { for (let i = 0; i < 8; i++) setTimeout(() => this.noise(.03, .4, 5000 + rand(3000), 2000, 3), rand(400)); },
  ok() { this.tone(520, .08, 'square', .12); setTimeout(() => this.tone(780, .12, 'square', .12), 70); },
  ready() { this.tone(880, .1, 'triangle', .2); setTimeout(() => this.tone(1320, .2, 'triangle', .2), 90); },
  say(text, rate = .95, pitch = .55) {
    if (this.muted || !window.speechSynthesis) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = rate; u.pitch = pitch; u.volume = 1; speechSynthesis.speak(u); } catch (e) { }
  },
  // simple step sequencer: songs = {bpm, root, scale pattern}
  playSong(song) {
    this.song = song; if (!this.ctx) return; this.stopSong(); this.step = 0; this.nextT = this.ctx.currentTime + .1;
    this.musicTimer = setInterval(() => this.schedule(), 25);
  },
  stopSong() { if (this.musicTimer) clearInterval(this.musicTimer); this.musicTimer = null; },
  schedule() {
    const s = this.song, spb = 60 / s.bpm / 4;
    while (this.nextT < this.ctx.currentTime + .12) {
      const st = this.step % 32, t = this.nextT, bar = Math.floor(this.step / 32) % 4;
      const root = s.root * Math.pow(2, s.prog[bar] / 12);
      if (s.kick.includes(st % 16)) this.drum('kick', t);
      if (s.snare.includes(st % 16)) this.drum('snare', t);
      if (st % 2 === 0) this.drum('hat', t, st % 4 === 2 ? .07 : .035);
      const b = s.bass[st]; if (b != null) this.synth(root * Math.pow(2, b / 12) / 2, spb * 1.8, 'sawtooth', .16, t, 700);
      const l = s.lead[st + (bar % 2) * 32]; if (l != null) this.synth(root * 2 * Math.pow(2, l / 12), spb * 1.6, 'square', .05, t, 2400);
      this.nextT += spb; this.step++;
    }
  },
  synth(freq, dur, type, vol, t, cut) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), f = this.ctx.createBiquadFilter();
    o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(cut * .3, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.music); o.start(t); o.stop(t + dur + .02);
  },
  drum(kind, t, v = .05) {
    const c = this.ctx;
    if (kind === 'kick') { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + .12); g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g); g.connect(this.music); o.start(t); o.stop(t + .26); }
    else { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; f.type = kind === 'hat' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'hat' ? 7000 : 1800;
      const d = kind === 'hat' ? .04 : .16; g.gain.setValueAtTime(kind === 'hat' ? v : .4, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(f); f.connect(g); g.connect(this.music); s.start(t, Math.random() * .5); s.stop(t + d + .01); }
  },
};
const SONGS_EXTRA = [
  { bpm: 150, root: 73.4, prog: [0, 1, -2, -4], kick: [0, 4, 8, 10, 12], snare: [4, 12], bass: [0, 0, 12, 0, 0, 12, 0, 13, 0, 0, 12, 0, 10, 0, 12, 13, 0, 0, 12, 0, 0, 12, 0, 13, 0, 0, 15, 0, 13, 12, 10, 7],
    lead: [12, null, 13, null, 15, null, 13, null, 12, null, null, null, 8, null, 7, null, 12, null, null, null, null, null, null, null, 19, null, 18, null, 15, null, 13, null,
      24, null, null, 22, null, null, 20, null, 19, null, 18, null, 15, null, 13, null, 12, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null] },
  { bpm: 95, root: 55, prog: [0, 0, -2, 3], kick: [0, 10], snare: [8], bass: [0, null, null, null, null, null, null, null, 0, null, null, null, 3, null, null, null, 0, null, null, null, null, null, null, null, -2, null, null, null, null, null, 5, null],
    lead: [24, null, null, null, null, null, null, null, 27, null, null, null, null, null, 26, null, 24, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
      31, null, null, null, 29, null, null, null, 27, null, null, null, 26, null, null, null, 24, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null] },
];
const SONGS = [
  { bpm: 132, root: 110, prog: [0, 0, 3, -2], kick: [0, 4, 8, 12], snare: [4, 12], bass: [0, null, 0, 12, null, 0, 10, null, 0, null, 0, 12, null, 7, 10, null, 0, null, 0, 12, null, 0, 10, null, 3, null, 5, null, 7, null, 10, 12],
    lead: [12, null, null, 15, null, null, 17, null, 19, null, 17, null, 15, null, 12, null, null, null, 10, null, 12, null, null, null, null, null, null, null, null, null, null, null,
      19, null, null, 17, null, null, 15, null, 17, null, 19, null, 22, null, 24, null, null, null, 22, null, 19, null, null, null, null, null, null, null, null, null, null, null] },
  { bpm: 140, root: 98, prog: [0, 5, 3, 7], kick: [0, 3, 8, 11], snare: [4, 12], bass: [0, 0, 12, 0, 0, 12, 0, 10, 0, 0, 12, 0, 7, 0, 10, 12, 0, 0, 12, 0, 0, 12, 0, 10, 0, 0, 12, 0, 15, 14, 12, 10],
    lead: [0, null, 7, null, 12, null, 7, null, 14, null, 12, null, 7, null, 5, null, 7, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null,
      12, null, 14, null, 15, null, 14, null, 12, null, 10, null, 7, null, 10, null, 12, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null] },
  { bpm: 118, root: 82.4, prog: [0, -4, -2, -5], kick: [0, 6, 8, 14], snare: [4, 12], bass: [0, null, null, 0, null, null, 7, null, 0, null, null, 0, null, 12, 10, null, 0, null, null, 0, null, null, 7, null, 0, null, 3, null, 5, null, 7, null],
    lead: [7, null, null, null, 10, null, null, null, 12, null, null, null, 15, null, 14, null, 12, null, null, null, null, null, null, null, 10, null, null, null, 7, null, null, null,
      15, null, null, null, 14, null, null, null, 12, null, null, null, 10, null, 12, null, 7, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null] },
];
SONGS.push(...SONGS_EXTRA); // 3 = Event Horizon, 4 = menu theme

