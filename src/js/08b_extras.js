// ===== 08b_extras.js =====
// ---------- extras: move list, training tools, instant replay, arcade mode ----------
const MOVE_NAMES = {
  jab: 'Jab', cross: 'Cross', hook: 'Hook', kick: 'Mid Kick', hiKick: 'High Kick', upper: 'Uppercut', knee: 'Flying Knee', lowJab: 'Low Jab', sweep: 'Sweep',
  bx_jab: 'Snap Jab', bx_cross: 'Straight', bx_hook: 'Lead Hook', bx_body: 'Body Blow', bx_over: 'Overhand', bx_lowkick: 'Low Kick', bx_upper: 'Rising Uppercut',
  kr_punch: 'Reverse Punch', kr_punch2: 'Lead Punch', kr_side: 'Side Kick', kr_round: 'Roundhouse', kr_spin: 'Spinning Back Kick', kr_knee: 'Rising Knee', kr_axe: 'Axe Kick',
  br_hay: 'Haymaker', br_head: 'Headbutt', br_stomp: 'Stomp Kick', br_hammer: 'Double Hammer', br_shoulder: 'Shoulder Charge',
  el_palm: 'Palm Strike', el_palm2: 'Twin Palm', el_back: 'Spinning Backfist', el_crescent: 'Crescent Kick', el_rise: 'Rising Palm', el_lunge: 'Lunging Palm',
  ac_cart: 'Cartwheel Kick', ac_flip: 'Backflip Kick', ac_heel: 'Spinning Heel', throw: 'Throw', airPunch: 'Air Punch', airKick: 'Air Kick', pcrush: 'Power Crush (armored)',
};
const keyName = (b) => { const k = (BINDS[0][b] || [])[0] || b; return k.replace(/^Key|^Digit/, '').replace('Space', 'SPACE'); }; // the player's real key (follows remapping)
const BTN_LABEL = { get lp() { return keyName('lp'); }, get lk() { return keyName('lk'); }, get hp() { return keyName('hp'); } };
function moveRow(input, name) {
  const m = MOVES[name]; if (!m) return '';
  const h = m.hits && m.hits[0], dmg = m.hits ? Math.round(m.hits.reduce((s, x) => s + x.dmg, 0) * HP_SCALE) : (name === 'throw' ? 30 : '—'); // shown as real damage out of 250 HP
  const tags = [];
  if (m.hits && m.hits.some(x => x.launch)) tags.push('<b style="color:var(--gold)">LAUNCHER</b>');
  if (m.hits && m.hits.some(x => x.kd)) tags.push('<b style="color:var(--p1)">KNOCKDOWN</b>');
  if (m.spin || m.roll || m.flip) tags.push('SPIN');
  if (m.hits && m.hits.some(x => x.gb)) tags.push('<b style="color:var(--accent)">GUARD CRUSH</b>');
  if (m.armor) tags.push('<b style="color:var(--silver)">ARMOR</b>');
  if (m.hits && m.hits.length > 2) tags.push(m.hits.length + ' HITS');
  const lvl = h ? { h: 'HIGH', m: 'MID', l: '<b style="color:var(--p2)">LOW</b>' }[h.lvl] : (name === 'throw' ? 'THROW' : '');
  const hl = m.hits && m.hits[m.hits.length - 1], blockAdv = hl ? (hl.bs - (m.total - hl.f1)) : null; // frame advantage after the LAST hit
  return `<tr><td class="in">${input}</td><td>${MOVE_NAMES[name] || m.label || name}${m.ender ? ' <b style="color:var(--gold)">★ ' + m.ender + '</b>' : ''}</td><td>${lvl}</td><td>${h ? h.f0 + 'f' : name === 'throw' ? '6f' : '—'}</td><td>${dmg}</td><td>${blockAdv == null ? '—' : (blockAdv > 0 ? '+' : '') + blockAdv}</td><td>${tags.join(' ')}</td></tr>`;
}
function stringChain(start) { // follow the main string: same button first, then any follow-up
  const out = []; let name = start, guard = 0;
  while (name && guard++ < 5) { const m = MOVES[name]; if (!m || !m.cancel) break; const b = m.cancel.lp ? 'lp' : m.cancel.lk ? 'lk' : 'hp'; out.push([BTN_LABEL[b], m.cancel[b]]); name = m.cancel[b]; }
  return out;
}
function moveListHTML(f) {
  const ms = f.ms, c = f.c, st = STYLE_INFO[f.style], J = keyName('lp'), K = keyName('lk'), U = keyName('hp');
  let rows = moveRow(J, ms.lp) + moveRow(K, ms.lk) + moveRow(U, ms.hp)
    + moveRow('→ ' + J, ms.flp) + moveRow('→ ' + K, ms.flk) + moveRow('← ' + J, ms.blp) + moveRow('← ' + K, ms.blk)
    + moveRow('↓ ' + J, ms.dlp) + moveRow('↓ ' + K, ms.dlk) + moveRow('↓ ' + U, ms.dhp)
    + moveRow('↓→ ' + J, ms.qlp) + moveRow('↓→ ' + K, ms.qlk)
    + moveRow('→ ' + U, 'pcrush') + moveRow('← ' + U, ms.bhp) + moveRow(J + ' + ' + K, 'throw');
  for (const s of [ms.lp, ms.lk]) { let inp = s === ms.lp ? J : K; for (const [b, nx] of stringChain(s)) { inp += ' ' + b; rows += moveRow(inp, nx); } }
  rows += moveRow('↑ ' + J + ' (air)', 'airPunch') + moveRow('↑ ' + K + ' (air)', 'airKick');
  const swap = (t) => t.replace(/\bJ\b/g, J).replace(/\bK\b/g, K).replace(/\bU\b/g, U);
  const named = (NAMED_STRINGS[f.style] || []).map(([inp, n]) => '<b>' + swap(inp) + '</b> → ' + n).join(' &nbsp; ');
  return `<h2 style="margin-bottom:2px">${c.full.toUpperCase()}: MOVE LIST</h2><div style="color:var(--muted);font-weight:700;letter-spacing:1px;margin-bottom:10px">${st.name} style: ${st.desc.toLowerCase()}</div>
    <table class="ml"><tr><th>INPUT</th><th>MOVE</th><th>HITS</th><th>START</th><th>DMG</th><th>ON BLOCK</th><th></th></tr>${rows}</table>
    <div class="mlsp"><b>★ NAMED COMBO</b> ${named} &nbsp; (land it as part of a 3+ hit combo for extra meter)</div>
    <div class="mlsp"><b>${keyName('s1')}</b> ${c.sp.name} &nbsp; <b>${keyName('s2')}</b> ${c.sk.name} (${c.sk.desc}) &nbsp; <b>${keyName('ult')}</b> ${c.ult.name} (3 bars) &nbsp; <b>${keyName('guard')}</b> block or dash &nbsp; <b>${keyName('dodge')}</b> sidestep. Tap away to parry.</div>`;
}

// ---------- training tools ----------
const INPUT_SYM = { left: '←', right: '→', up: '↑', down: '↓', lp: 'J', lk: 'K', hp: 'U', s1: 'I', s2: 'O', ult: 'P', guard: 'L', dodge: '⇄' };
const DUMMY_MODES = ['STAND', 'BLOCK ALL', 'CROUCH', 'JUMP', 'DODGE', 'FIGHT BACK'];
function trainingHTML(G) {
  const T = G.trainingInfo, p = G.f[0], hist = (G.pads[0].hist || []).slice(-12).map(h => `<span>${INPUT_SYM[h]}</span>`).join('');
  const adv = T.adv == null ? '—' : `<b style="color:${T.adv >= 0 ? THEME.p2 : THEME.p1}">${T.adv > 0 ? '+' : ''}${T.adv}</b> on ${T.advType}`;
  const rec = Training.recording ? `<b style="color:${THEME.accent}">● REC</b>` : Training.playing ? `<b style="color:${THEME.p2}">▶ PLAYING</b>` : (Training.rec.length ? (Training.rec.length / 60).toFixed(1) + 's recorded' : 'nothing recorded');
  return `<b>TRAINING</b>: ${p.c.name} (${STYLE_INFO[p.style].name.toLowerCase()})<br>Last move: ${T.move || '—'}, starts on frame ${T.start ?? '—'}, ${adv}<br>Combo: ${T.hits} hits, ${Math.round(T.last)} damage<br>
    <div class="ih">${hist}</div>[B] dummy does: <b style="color:var(--gold)">${DUMMY_MODES[G.cpu?.dummyMode || 0].toLowerCase()}</b> &nbsp; [H] hitboxes ${Training.boxes ? 'on' : 'off'}<br>[T] record &nbsp; [Y] play it back: ${rec} &nbsp; [Esc] menu`;
}

// ---------- training: hitbox visualizer (H) + dummy record / playback (T / Y) ----------
const Training = {
  boxes: false, pool: [], recording: false, playing: false, rec: [], idx: 0,
  sphere(i, color) {
    let m = this.pool[i];
    if (!m) { m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ wireframe: true, transparent: true, opacity: .7, depthTest: false, toneMapped: false })); m.renderOrder = 999; scene.add(m); this.pool[i] = m; }
    m.material.color.set(color); m.visible = true; return m;
  },
  updateBoxes(G) {
    let n = 0;
    if (this.boxes && G.mode === 'training' && G.screen === 'fight') {
      for (const f of G.f) for (const hp of f.hurtPts) { const p = hp.o.clone(); hp.j.localToWorld(p); const m = this.sphere(n++, f.dodging() ? 0x6060ff : 0x40ff80); m.position.copy(p); m.scale.setScalar(hp.r); }
      for (const f of G.f) if (f.state === 'attack' && f.move?.hits) for (const h of f.move.hits) if (f.mf >= h.f0 && f.mf <= h.f1) { const m = this.sphere(n++, 0xff3030); f.limbPoint(h.limb, m.position); m.scale.setScalar(h.r); }
    }
    for (let i = n; i < this.pool.length; i++) this.pool[i].visible = false;
  },
  record(G) { // record player 1's inputs with directions stored relative to facing
    const p = G.f[0], h = G.pads[0].held, fwd = p.face > 0 ? 'right' : 'left', back = p.face > 0 ? 'left' : 'right';
    this.rec.push({ fwd: !!h[fwd], back: !!h[back], up: !!h.up, down: !!h.down, lp: !!h.lp, lk: !!h.lk, hp: !!h.hp, s1: !!h.s1, s2: !!h.s2, ult: !!h.ult, dodge: !!h.dodge });
    if (this.rec.length > 600) this.toggleRec(G);
  },
  play(f) { // drive the dummy from the recording, mirrored to its facing
    if (!this.rec.length) return; const r = this.rec[this.idx++ % this.rec.length], pad = f.pad;
    const fwd = f.face > 0 ? 'right' : 'left', back = f.face > 0 ? 'left' : 'right';
    pad.held[fwd] = r.fwd; pad.held[back] = r.back; for (const k of ['up', 'down', 'lp', 'lk', 'hp', 's1', 's2', 'ult', 'dodge']) pad.held[k] = r[k];
  },
  toggleRec(G) { this.recording = !this.recording; if (this.recording) { this.rec = []; this.playing = false; G.announce('RECORDING', .7); } else G.announce(`RECORDED ${(this.rec.length / 60).toFixed(1)}s`, .8); },
  togglePlay(G) { if (!this.rec.length) return G.announce('PRESS T TO RECORD', .8); this.playing = !this.playing; this.recording = false; this.idx = 0; G.announce(this.playing ? 'PLAYBACK ON' : 'PLAYBACK OFF', .7); },
};
const RIVALS = { jensen: 'elon', elon: 'zuck', zuck: 'elon', tesla: 'edison', edison: 'tesla', jobs: 'gates', gates: 'jobs', newton: 'einstein', einstein: 'newton', turing: 'hopper', hopper: 'turing',
  ada: 'babbage', babbage: 'ada', curie: 'hawking', hawking: 'curie', altman: 'pichai', pichai: 'altman', torvalds: 'gates', bernerslee: 'zuck', kjohnson: 'hopper', bell: 'edison', davinci: 'newton' };

// ---------- instant replay of the match-winning K.O. ----------
const Replay = {
  buf: [], events: [], on: false, clock: 0, speed: .42, span: 2.8,
  reset() { this.buf = []; this.events = []; this.koT = null; },
  mark(t) { this.koT = t; },
  record(G) {
    if (this.on || !G.f.length || (this.koT != null && G.t > this.koT + 1.6)) return;
    this.buf.push({ t: G.t, f: G.f.map(f => { const j = f.h.j; return { p: f.h.root.position.toArray(), ry: f.h.root.rotation.y, rr: [f.h.rig.rotation.x, f.h.rig.rotation.y, f.h.rig.rotation.z], rp: f.h.rig.position.toArray(), hp: j.hips.position.toArray(), q: JN.map(n => j[n].quaternion.toArray()) }; }) });
    while (this.buf.length && G.t - this.buf[0].t > 6) this.buf.shift();
    while (this.events.length && G.t - this.events[0].t > 6) this.events.shift();
  },
  hit(G, p, pow, color) { if (!this.on && p) this.events.push({ t: G.t, p: p.clone(), pow, color, done: false }); },
  play(G, done) {
    // replay the window around the knockout blow: ~1.7s before it, ~1.1s of slow-mo after
    const last = this.buf.length ? this.buf[this.buf.length - 1].t : 0, k = this.koT ?? last;
    const start = k - 1.7, end = Math.min(last, k + 1.1);
    this.frames = this.buf.filter(s => s.t >= start && s.t <= end); if (this.frames.length < 10) return done();
    this.t1 = end;
    this.t0 = this.frames[0].t; this.t1 = this.frames[this.frames.length - 1].t; this.clock = 0; this.on = true; this.done = done;
    for (const e of this.events) e.done = e.t < this.t0;
    for (const p of G.projectiles) p.mesh.visible = false;
    G.showHUD(false); $('replay').classList.add('on'); ANN.classList.remove('show'); $('callouts').innerHTML = ''; Audio.say('Instant replay', 1, .6); this.ang = rand(-.6, .6);
  },
  skip() { if (this.on) this.clock = 1e9; },
  update(G, dt) {
    this.clock += dt * this.speed; const t = this.t0 + this.clock;
    if (t >= this.t1) { this.on = false; $('replay').classList.remove('on'); const d = this.done; this.done = null; d && d(); return; }
    let i = 0; while (i < this.frames.length - 2 && this.frames[i + 1].t <= t) i++;
    const A = this.frames[i], B = this.frames[i + 1] || A, u = B.t > A.t ? clamp((t - A.t) / (B.t - A.t), 0, 1) : 0;
    G.f.forEach((f, k) => {
      const a = A.f[k], b = B.f[k], j = f.h.j, r = f.h.root, rig = f.h.rig;
      r.position.set(lerp(a.p[0], b.p[0], u), lerp(a.p[1], b.p[1], u), lerp(a.p[2], b.p[2], u)); r.rotation.y = lerp(a.ry, b.ry, u);
      rig.rotation.set(lerp(a.rr[0], b.rr[0], u), lerp(a.rr[1], b.rr[1], u), lerp(a.rr[2], b.rr[2], u)); rig.position.set(lerp(a.rp[0], b.rp[0], u), lerp(a.rp[1], b.rp[1], u), lerp(a.rp[2], b.rp[2], u));
      j.hips.position.set(lerp(a.hp[0], b.hp[0], u), lerp(a.hp[1], b.hp[1], u), lerp(a.hp[2], b.hp[2], u));
      JN.forEach((n, qi) => { _q.fromArray(a.q[qi]); _q2.fromArray(b.q[qi]); j[n].quaternion.slerpQuaternions(_q, _q2, u); });
      r.updateMatrixWorld(true);
    });
    for (const e of this.events) if (!e.done && e.t <= t) { e.done = true; G.fx.hit(e.p, e.pow, e.color); Audio.hit(e.pow); G.shake(.05 * e.pow); }
    // low orbiting cinematic camera
    const pa = G.f[0].h.root.position, pb = G.f[1].h.root.position, mx = (pa.x + pb.x) / 2, sep = Math.abs(pa.x - pb.x);
    const ang = this.ang + this.clock * 1.1, R = 2.6 + sep * .45;
    camera.position.set(mx + Math.sin(ang) * R, .75 + Math.sin(this.clock * 2) * .1, Math.cos(ang) * R); camera.lookAt(mx, 1.0, 0);
    G.fx.update(dt * this.speed);
  },
};

// ---------- arcade mode: 7 fights, then THE SINGULARITY ----------
const BIOS = {
  jensen: 'Co-founded NVIDIA in 1993. Its graphics chips (GPUs) became the engines of modern AI.',
  tesla: 'Pioneered alternating-current (AC) power systems and the induction motor that run our grids today.',
  einstein: 'Developed the theory of relativity and won the 1921 Nobel Prize for explaining the photoelectric effect.',
  newton: 'Formulated the three laws of motion and universal gravitation, and co-invented calculus.',
  turing: 'Helped break the Enigma code in WWII and laid the foundations of computer science and AI.',
  ada: 'Wrote the first published algorithm intended for a machine — Babbage’s Analytical Engine, in 1843.',
  curie: 'Discovered polonium and radium, and was the first person to win Nobel Prizes in two different sciences.',
  hawking: 'Showed that black holes are not completely black — they glow with what we now call Hawking radiation.',
  elon: 'Co-founded SpaceX, whose reusable rockets dramatically cut the cost of reaching orbit.',
  davinci: 'Renaissance genius who sketched flying machines, anatomy and engineering centuries ahead of his time.',
  babbage: 'Designed the Difference Engine and the Analytical Engine — the first design for a general-purpose computer.',
  hopper: 'Built one of the first compilers, helped create COBOL, and popularized the word “debugging”.',
  jobs: 'Co-founded Apple and led the launches of the Macintosh, the iPod and the iPhone.',
  gates: 'Co-founded Microsoft and helped bring personal-computer software to millions of homes.',
  torvalds: 'Created the Linux kernel in 1991 — it now runs most servers and every Android phone — and later Git.',
  bernerslee: 'Invented the World Wide Web in 1989 while working at CERN, and gave it away for free.',
  kjohnson: 'NASA mathematician whose orbital calculations helped send astronauts into space and bring them home.',
  edison: 'Prolific inventor of the phonograph and a practical electric-lighting system, with over 1,000 US patents.',
  bell: 'Received the first US patent for the telephone in 1876.',
  altman: 'Leads OpenAI, the company behind ChatGPT.',
  pichai: 'Leads Google and Alphabet, and earlier led the team that built the Chrome browser.',
  zuck: 'Co-founded Facebook in 2004, now part of Meta.',
};
const LADDER_LEVELS = ['EASY', 'NORMAL', 'NORMAL', 'HARD', 'HARD', 'HARD', 'INSANE'];
const Arcade = {
  on: false, idx: 0, ladder: [], player: null,
  start(playerKey) {
    this.on = true; this.idx = 0; this.player = playerKey;
    const rival = RIVALS[playerKey];
    const pool = CHAR_KEYS.filter(k => k !== playerKey && k !== rival).sort(() => Math.random() - .5);
    this.ladder = pool.slice(0, 5).concat([rival || pool[5], 'BOSS']); this.next(); // fight 6 is your historical rival
  },
  isRival() { return this.ladder[this.idx] === RIVALS[this.player];
  },
  stop() { this.on = false; },
  next() {
    const G = game, opp = this.ladder[this.idx], boss = opp === 'BOSS';
    G.mode = 'cpu'; G.level = LADDER_LEVELS[this.idx];
    const oppKey = boss ? pick(CHAR_KEYS.filter(k => k !== this.player)) : opp;
    if (!RealGen.ready([this.player, oppKey])) { RealGen.when([this.player, oppKey]).then(() => this.next()); return; } // wait for background sculpts
    G.spawnFighters(this.player, oppKey); if (boss) makeBoss(G.f[1]);
    G.f[0].reset(-1.2, 1); G.f[1].reset(1.2, -1); for (const f of G.f) { f.setState('intro'); f.introPose = f.c.intro; }
    G.stage = boss ? Math.max(0, STAGES.findIndex(s => s.name === 'EVENT HORIZON')) : this.idx % STAGES.length; // the boss always fights at the black hole loadStage(G.stage);
    Menu.show('vs');
  },
  onResult(champ) {
    if (champ.idx === 0) { this.idx++; if (this.idx >= this.ladder.length) return Menu.show('ending'); Menu.show('arcadeNext'); }
    else Menu.show('continue');
  },
};
// THE SINGULARITY: a chrome AI copy of a legend, tougher and faster
function makeBoss(f) {
  f.boss = true;
  f.c = Object.assign({}, f.c, { hp: 350, dmg: 1.15, name: 'SINGULARITY', full: 'The Singularity', color: '#b48aff', accent: 0xb48aff, tag: 'Read every paper. Learned every move.', quotes: ['I have read everything you ever wrote.', 'Your genius is now training data.'] });
  const chrome = new THREE.MeshPhysicalMaterial({ color: 0xb9b2ff, metalness: 1, roughness: .12, emissive: 0x2a0a5a, emissiveIntensity: .6, clearcoat: 1, iridescence: GFX.level === 'low' ? 0 : .9 });
  f.h.root.traverse(o => { if (o.isMesh && !o.userData.shadowProxy && !(o.material && o.material.toneMapped === false)) o.material = chrome; });
  f.meter = 150;
}

