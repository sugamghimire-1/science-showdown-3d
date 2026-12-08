// ===== 06_cpu.js =====
// ---------- CPU opponent ----------
// str = chance to follow a string cancel through when the move hits (a third of that when it is blocked)
const LEVELS = {
  EASY: { react: 24, block: .12, aggr: .3, combo: .15, read: .3, str: .2 },
  NORMAL: { react: 15, block: .42, aggr: .5, combo: .5, read: .55, str: .6 },
  HARD: { react: 9, block: .68, aggr: .65, combo: .8, read: .78, str: .85 },
  INSANE: { react: 5, block: .9, aggr: .78, combo: 1, read: .95, str: .95 },
};
// string routing: for each move with cancels, the button that leads (through more cancels) to a named finisher (m.ender)
const ENDER_ROUTE = {};
{
  const reach = (n, seen) => { const m = MOVES[n]; if (!m || seen.has(n)) return false; if (m.ender) return true; seen.add(n); for (const b in m.cancel || {}) if (reach(m.cancel[b], seen)) return true; return false; };
  for (const n in MOVES) for (const b in MOVES[n].cancel || {}) if (reach(MOVES[n].cancel[b], new Set([n]))) { ENDER_ROUTE[n] = b; break; }
}
// per style: the input that opens its named string (e.g. street ← J, boxer ↓→ J), and its longest-lunging new move (a gap closer used from mid range)
const MS2_INPUT = { blp: 'back+lp', blk: 'back+lk', bhp: 'back+hp', dhp: 'down+hp', qlp: 'qcf+lp', qlk: 'qcf+lk' };
const STRING_OPENER = {}, STYLE_LUNGE = {};
for (const s in STYLE_MS2) {
  let bd = 1;
  for (const k in STYLE_MS2[s]) {
    const n = STYLE_MS2[s][k], m = MOVES[n];
    if (!STRING_OPENER[s] && ENDER_ROUTE[n]) STRING_OPENER[s] = MS2_INPUT[k];
    const d = (m.lunge || []).reduce((a, [x, y, v]) => a + Math.max(0, v) * (y - x + 1) / 60, 0); // metres covered
    if (d > bd) { bd = d; STYLE_LUNGE[s] = { input: MS2_INPUT[k], reach: .9 + d * .85 }; }
  }
}
class CPU {
  constructor(f, level, dummy = false) { this.f = f; this.L = LEVELS[level] || LEVELS.NORMAL; this.dummy = dummy; this.dummyMode = 0; this.plan = null; this.planT = 0; this.seenMove = null; this.blockDecision = null; this.wait = 0; }
  get dummyBlock() { return this.dummyMode === 1; }
  press(b, frame) { this.f.pad.buf[b] = frame; }
  // a button with an optional direction: 'lp', 'back+lp', 'down+hp', 'fwd+lk', 'qcf+lk' (↓→ simulated)
  input(b, frame) {
    const f = this.f, pad = f.pad, fwd = f.face > 0 ? 'right' : 'left', back = f.face > 0 ? 'left' : 'right';
    if (b.startsWith('down+')) { pad.held.down = true; this.press(b.slice(5), frame); }
    else if (b.startsWith('fwd+')) { pad.held[fwd] = true; this.press(b.slice(4), frame); }
    else if (b.startsWith('back+')) { pad.held[back] = true; this.press(b.slice(5), frame); }
    else if (b.startsWith('qcf+')) { f.dnF = frame - 4; pad.held[fwd] = true; this.press(b.slice(4), frame); }
    else this.press(b, frame);
  }
  // string follow-through: once per move, decide whether to continue; when the move connects, press the cancel
  // button inside the window (heading for the style's named finisher when the string has one)
  stringStep(frame) {
    const f = this.f, m = f.move, L = this.L;
    if (!this.sx || this.sx.m !== m || f.mf < this.sx.mf) {
      const opts = Object.keys(m.cancel || {}), route = ENDER_ROUTE[f.moveName];
      this.sx = { m, mf: f.mf, btn: opts.length ? (route && Math.random() < .85 ? route : pick(opts)) : null, roll: Math.random(), delay: Math.round(rand(0, L.react * .3)), at: -1, done: false };
    }
    const s = this.sx; s.mf = f.mf;
    if (!s.btn || s.done || !f.connected) return false;
    const n = m.hits ? m.hits.length : 0; // multi-hit moves: let every hit land before cancelling, so the combo count reaches the finisher
    if (n > 1 && !f.hitDone.has(n - 1) && f.mf <= m.hits[n - 1].f1) return false;
    const st = f.opp.state, hit = st === 'hit' || st === 'air' || st === 'down';
    if (s.roll >= (hit ? L.str : L.str * .33)) return false;
    if (s.at < 0) s.at = f.mf;
    const cw = m.cw || (m.hits ? m.hits[0].f0 : 4);
    if (f.mf < s.at + s.delay || f.mf < cw - 8 || f.mf > m.total - 3) return false;
    this.press(s.btn, frame); s.done = true; return true;
  }
  update(frame) {
    const f = this.f, o = f.opp, pad = f.pad, L = this.L, g = f.g;
    for (const b of BTNS) pad.held[b] = false;
    if (!g.fighting || g.cine) return;
    const fwd = f.face > 0 ? 'right' : 'left', back = f.face > 0 ? 'left' : 'right';
    const dist = Math.abs(o.x - f.x);
    if (f.state === 'grabbed') { if (!this.dummy && Math.random() < L.read * .032) this.press(Math.random() < .5 ? 'lp' : 'lk', frame); return; }
    // throw a turtle: close range and the opponent keeps blocking
    if (!this.dummy && ACTIONABLE.has(f.state) && dist < .95 && (o.state === 'block' || o.blocking) && Math.random() < .02 + L.combo * .03) { this.press('lp', frame); this.press('lk', frame); return; }
    if (this.dummy && Training.playing) { Training.play(f); return; }
    if (this.dummy && this.dummyMode !== 5) { // training dummy behaviours: STAND, BLOCK ALL, CROUCH, JUMP, DODGE (5 = FIGHT BACK uses the real AI)
      const mode = this.dummyMode;
      if (mode === 1 && o.isAttacking()) { const lv = o.move.hits[0].lvl; if (lv === 'l') pad.held.down = true; else pad.held[back] = true; }
      if (mode === 1 && f.state === 'grabbed' && Math.random() < .1) this.press('lp', frame);
      if (mode === 2) pad.held.down = true;
      if (mode === 3 && frame % 70 === 0) this.press('up', frame);
      if (mode === 4 && o.isAttacking() && this.seenMove !== o.move) { this.seenMove = o.move; this.press('dodge', frame); }
      return;
    }
    // --- defence: react to opponent's attack ---
    let incoming = null; // (plain loop: runs every sim step)
    for (let i = 0; i < g.projectiles.length; i++) { const p = g.projectiles[i]; if (p.owner === o && Math.abs(p.x - f.x) < 3.2 && Math.sign(f.x - p.x) === Math.sign(p.vx)) { incoming = p; break; } }
    if ((o.isAttacking() && dist < 2.6) || incoming) {
      const id = incoming ? incoming : o.move;
      if (this.seenMove !== id) { this.seenMove = id; this.blockDecision = { at: frame + L.react * .5, block: Math.random() < L.block, jump: incoming && Math.random() < .2 * L.read, dodge: Math.random() < L.read * .35 && f.stamina > 35 }; }
      const d = this.blockDecision;
      if (frame >= d.at && d.block && ACTIONABLE.has(f.state)) {
        if (d.dodge) { this.press('dodge', frame); if (Math.random() < .5) pad.held.down = true; d.dodge = false; return; }
        if (d.jump) { this.press('up', frame); return; }
        if (f.stamina < 14 && !incoming) { f.pad.dash = { dir: back, frame }; return; } // out of stamina: back off instead of blocking
        const lv = incoming ? 'm' : (o.move.hits.find(h => o.mf <= h.f1) || o.move.hits[0]).lvl;
        const right = Math.random() < L.read;
        if (lv === 'l' ? right : !right && lv !== 'h') pad.held.down = true; else pad.held[back] = true;
        if (lv === 'h' && Math.random() < L.read * .5) { pad.held.down = true; pad.held[back] = false; }
        return;
      }
    }
    // --- offence: continue strings, juggle, punish ---
    if (f.state === 'attack' && f.move) { if (this.stringStep(frame)) return; }
    if (ACTIONABLE.has(f.state)) {
      const opener = STRING_OPENER[f.style];
      // juggle / link into the named string so its finisher lands as hit 3+ of a combo
      if (o.state === 'air' && dist < 1.8 && Math.random() < L.combo * .5) { if (opener && Math.random() < L.str * .7) this.input(opener, frame); else this.press(pick(['lp', 'lk', 'lp']), frame); return; }
      if (o.state === 'hit' && o.timer >= 11 && o.combo > 0 && dist < 1.3 && Math.random() < L.combo * .35) { this.input(opener && Math.random() < L.str * .6 ? opener : 'lp', frame); return; }
      if (o.state === 'attack' && o.move && o.move.hits && o.mf > o.move.hits[o.move.hits.length - 1].f1 + 2 && dist < 1.6 && Math.random() < L.combo * .4) { this.press('hp', frame); return; }
      if (f.meter >= 300 && dist < 4.5 && Math.random() < .02 + L.aggr * .02) { this.press('ult', frame); return; }
    }
    if (--this.planT <= 0 || !this.plan) {
      this.planT = Math.round(L.react + rand(6, 20));
      const r = Math.random();
      if (dist > 3.6) this.plan = r < .12 * L.aggr + .05 ? 's1' : r < .45 ? 'dash' : 'fwd';
      else if (dist > 1.35 && STYLE_LUNGE[f.style] && dist < STYLE_LUNGE[f.style].reach && Math.random() < L.aggr * .14) this.plan = 'lunge';
      else if (dist > 1.35) this.plan = r < L.aggr * .75 ? 'fwd' : r < L.aggr * .75 + .05 ? 's1' : r < .88 ? 'wait' : 'back';
      else this.plan = r < L.aggr ? 'attack' : r < L.aggr + .2 ? 'back' : 'wait';
    }
    if (!ACTIONABLE.has(f.state)) return;
    switch (this.plan) {
      case 'fwd': pad.held[fwd] = true; break;
      case 'back': pad.held[back] = true; break;
      case 'dash': f.pad.dash = { dir: fwd, frame }; this.plan = 'fwd'; break;
      case 's1': if (!g.projectiles.some(p => p.owner === f)) this.press('s1', frame); this.plan = 'wait'; break;
      case 'lunge': this.input(STYLE_LUNGE[f.style].input, frame); this.plan = 'wait'; this.planT = L.react; break;
      case 'wait': if (Math.random() < .3) pad.held[back] = true; break;
      case 'attack': {
        const r = Math.random();
        const b = STRING_OPENER[f.style] && Math.random() < L.str * .14 ? STRING_OPENER[f.style] : r < .22 ? 'lp' : r < .37 ? 'lk' : r < .46 ? 'hp' : r < .53 ? 'down+lk' : r < .57 ? 'fwd+lk' : r < .61 ? 'fwd+hp' : r < .67 ? 's2' : r < .71 ? 'down+lp' : r < .76 ? 'back+lp' : r < .8 ? 'back+lk' : r < .84 ? 'back+hp' : r < .89 ? 'down+hp' : r < .95 ? 'qcf+lp' : 'qcf+lk';
        this.input(b, frame);
        this.plan = Math.random() < .5 ? 'wait' : 'back'; this.planT = L.react;
      }
    }
  }
}


