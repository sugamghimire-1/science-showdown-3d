// ===== 08_menu.js =====
﻿// ---------- menus ----------
const MENU = $('menu');
const IS_APP = !!(window.ssApp || navigator.userAgent.includes('Electron'));
const COLS = 6, RANDOM_TILE = ROSTER.length;
const MAIN_OPTS = [
  ['2p', '2 PLAYERS', 'Two of you, one keyboard. Settle it.'],
  ['cpu', 'VS CPU', 'You against the computer. Pick how hard.'],
  ['arcade', 'ARCADE', '7 fights, then a boss. Each fighter has an ending.'],
  ['training', 'TRAINING', 'Endless health and meter. Hit the dummy.'],
  ['settings', 'OPTIONS', 'Graphics, sound and keys'],
  ['controls', 'CONTROLS', 'Which key does what'],
  ['credits', 'CREDITS', 'Who made this'],
];
const Menu = {
  cur: null, idx: 0, opts: [], onPick: null, onBack: null, timer: null,
  render(html, opts, onPick, onBack) {
    MENU.classList.remove('hide'); MENU.innerHTML = html; this.opts = opts || []; this.idx = 0; this.onPick = onPick; this.onBack = onBack;
    MENU.querySelectorAll('.opt').forEach((el, i) => { el.onmouseenter = () => { if (this.idx !== i) { this.idx = i; this.mark(); Audio.ui(); } }; el.onclick = () => { this.idx = i; this.choose(); }; });
    this.mark();
  },
  mark() { MENU.querySelectorAll('.opt').forEach((el, i) => el.classList.toggle('sel', i === this.idx)); if (this.cur === 'stage' && this._stagePreview) this._stagePreview(this.opts[this.idx]); },
  choose() { Audio.ok(); if (this.onPick) this.onPick(this.opts[this.idx], this.idx); },
  hide() { MENU.classList.add('hide'); MENU.innerHTML = ''; },
  handleKeys() {
    const G = game;
    while (keyHits.length) {
      const k = keyHits.shift();
      if (Intro.on && (Intro.cinematic || Intro.waiting)) { if (!/^(Alt|Control|Shift|Meta|OS)/.test(k)) Intro.anyKey(); continue; } // a bare modifier (Alt+Tab) doesn't skip the opening
      if (Replay.on) { Replay.skip(); continue; }
      if (this.capture) { this.capture(k); continue; } // remap screen is waiting for a key
      if (k === 'KeyM') { const m = Audio.toggleMute(); if (G.screen === 'fight') G.announce(m ? 'MUTED' : 'SOUND ON', .6); continue; }
      if (k === 'F11' && !IS_APP) { toggleFullscreen(); continue; }
      if (G.screen === 'fight') {
        if (k === 'Escape' || (k === 'KeyP' && !BINDS.some(b => Object.values(b).some(a => a.includes('KeyP'))))) { if (G.paused) this.resume(); else this.pause(); continue; } // P only pauses if no move uses it
        if (G.paused) this.nav(k);
        if (G.mode === 'training' && !G.paused) {
          if (k === 'KeyH') { Training.boxes = !Training.boxes; G.announce('HITBOXES ' + (Training.boxes ? 'ON' : 'OFF'), .6); }
          if (k === 'KeyT') Training.toggleRec(G);
          if (k === 'KeyY') Training.togglePlay(G);
        }
        if (k === 'KeyB' && G.mode === 'training' && G.cpu) { G.cpu.dummyMode = (G.cpu.dummyMode + 1) % DUMMY_MODES.length; G.cpu.dummy = true; G.announce('DUMMY: ' + DUMMY_MODES[G.cpu.dummyMode], .8); }
        continue;
      }
      if (this.cur === 'select') { this.selectKeys(k); continue; }
      if (this.cur === 'controls' || this.cur === 'vs') { if (['Enter', 'Space', 'KeyJ', 'Digit1', 'Escape'].includes(k)) this.skip?.(); continue; }
      this.nav(k);
    }
  },
  nav(k) {
    if (['KeyW', 'ArrowUp'].includes(k)) { this.idx = (this.idx - 1 + this.opts.length) % this.opts.length; this.mark(); Audio.ui(); }
    else if (['KeyS', 'ArrowDown'].includes(k)) { this.idx = (this.idx + 1) % this.opts.length; this.mark(); Audio.ui(); }
    else if (['Enter', 'Space', 'KeyJ', 'Digit1', 'NumpadEnter'].includes(k)) this.choose();
    else if (['Escape', 'Backspace', 'KeyK'].includes(k) && this.onBack) { Audio.ui(); this.onBack(); }
  },
  show(name, arg) {
    document.body.classList.toggle('calm', !!GFX.calm); // reduced-motion CSS (no looping pulses / flicker)
    const G = game; this.cur = name; G.screen = name === 'fight' || (name === 'movelist' && this._fromPause) ? 'fight' : 'menu';
    if (['title', 'settings', 'controlsInfo'].includes(name)) Intro.enterTitle(); else Intro.leave();
    if (name === 'title') {
      G.showHUD(false); Audio.playSong(SONGS[4]); Arcade.stop(); window.__startPortraits?.();
      const opts = MAIN_OPTS.concat(IS_APP ? [['quit', 'QUIT', 'Back to the desktop']] : []);
      this.render(`<div class="mainmenu"><div class="tag2">WHAT ARE WE PLAYING?</div><div class="opts">${opts.map(o => `<div class="opt">${o[1]}<small>${o[2]}</small></div>`).join('')}</div></div>
        <div class="hint">W/S or arrows to move, Enter or J to pick, M to mute${IS_APP ? ', F11 for fullscreen' : ''}</div>`,
        opts.map(o => o[0]), (o) => {
          if (o === 'controls') return this.show('controlsInfo');
          if (o === 'settings') return this.show('settings');
          if (o === 'credits') return this.show('credits');
          if (o === 'quit') return window.close();
          G.mode = o; this.show('select');
        });
    } else if (name === 'settings') {
      const desc = { low: 'Fastest. No shadows, no glow', medium: 'Shadows, but no post effects', high: 'Soft shadows and bloom', ultra: 'Everything on, plus mirror floors' };
      const lbl = () => [[`GRAPHICS: ${GFX.level.toUpperCase()}`, desc[GFX.level]],
        [`REDUCE FLASHING: ${GFX.calm ? 'ON' : 'OFF'}`, 'Softer hit flashes, no strobing. Turn on if flashing lights bother you'],
        [`MUSIC: ${GFX.music ? GFX.music + '%' : 'OFF'}`, 'Enter steps from off up to 100%'], [`SFX VOLUME: ${GFX.sfx}%`, 'Hits, announcer and effects'], [`SCREEN SHAKE: ${GFX.shake}%`, 'How hard the camera shakes on big hits'],
        ['REMAP CONTROLS', 'Change the keys for either player'],
        [`FPS LIMIT: ${GFX.fpsCap ? GFX.fpsCap : 'UNLIMITED'}`, (GFX.fpsCap === 0 || GFX.fpsCap > 60) && window.ssApp && !fpsUnlocked() ? 'Restart the game to go above 60 FPS (this turns v-sync off)' : 'Anything from 25 to 240, or unlimited'],
        [`RESOLUTION: ${GFX.res === 'auto' ? 'AUTO' : GFX.res + '%'}`, GFX.res === 'auto' ? 'Drops the 3D resolution only when it has to' : 'Only the 3D scene. Text and HUD stay sharp'],
        [`SHOW FPS: ${GFX.fps ? 'ON' : 'OFF'}`, 'Frame rate and GPU time in the corner'], ['FULLSCREEN', 'Same as F11'], ['BACK', 'Main menu']];
      const draw = (keep) => {
        const i = this.idx;
        this.render(`<div class="mainmenu tall"><div class="tag2">OPTIONS</div><div class="opts">${lbl().map(l => `<div class="opt">${l[0]}<small>${l[1]}</small></div>`).join('')}</div></div>`,
          ['gfx', 'calm', 'music', 'sfx', 'shake', 'remap', 'cap', 'res', 'fps', 'fs', 'back'], (o) => {
            if (o === 'gfx') { GFX.level = { low: 'medium', medium: 'high', high: 'ultra', ultra: 'low' }[GFX.level]; saveGfx(); applyGfx(); draw(true); RealGen.start(); }
            else if (o === 'calm') { GFX.calm = !GFX.calm; saveGfx(); document.body.classList.toggle('calm', !!GFX.calm); draw(true); }
            else if (o === 'music' || o === 'sfx' || o === 'shake') { GFX[o] = GFX[o] >= 100 ? 0 : GFX[o] + 20; saveGfx(); Audio.applyVolumes(); if (o === 'shake') G.shake(.3); draw(true); }
            else if (o === 'remap') this.show('remap', 0);
            else if (o === 'style') {
              GFX.style = { real: 'toy', toy: 'classic', classic: 'real' }[GFX.style] || 'real'; saveGfx(); draw(true);
              const keys = G.f.map(f => f.key); RealGen.start();
              RealGen.when(keys).then(() => { G.spawnFighters(keys[0], keys[1]); G.f[0].reset(-1.2, 1); G.f[1].reset(1.2, -1); for (const f of G.f) { f.setState('intro'); f.introPose = f.c.intro; f.h.root.visible = false; } });
              RealGen.whenAll().then(() => makePortraits(p => { G.portraits = p; }));
            }
            else if (o === 'fps') { GFX.fps = !GFX.fps; $('fps').style.display = GFX.fps ? 'block' : 'none'; saveGfx(); draw(true); }
            else if (o === 'cap') { GFX.fpsCap = FPS_CAPS[(FPS_CAPS.indexOf(GFX.fpsCap) + 1) % FPS_CAPS.length]; saveGfx(); if (window.ssApp && window.ssApp.setFpsCap) window.ssApp.setFpsCap(GFX.fpsCap); draw(true); }
            else if (o === 'res') { GFX.res = { auto: 100, 100: 85, 85: 70, 70: 50, 50: 'auto' }[GFX.res] || 'auto'; if (GFX.res === 'auto') DRS.scale = 1; saveGfx(); applyResolution(); draw(true); }
            else if (o === 'fs') { toggleFullscreen(); }
            else this.show('title');
          }, () => this.show('title'));
        if (keep) { this.idx = i; this.mark(); }
      };
      draw();
    } else if (name === 'remap') { // press ENTER on an action, then the new key
      const p = arg || 0, acts = ['left', 'right', 'up', 'down', 'lp', 'lk', 's1', 's2', 'ult', 'guard', 'hp', 'dodge'];
      const label = { left: 'MOVE LEFT', right: 'MOVE RIGHT', up: 'JUMP', down: 'CROUCH', lp: 'PUNCH', lk: 'KICK', hp: 'HEAVY / LAUNCHER', s1: 'SPECIAL', s2: 'SKILL / PROJECTILE', ult: 'ULTIMATE', guard: 'BLOCK / DASH', dodge: 'SIDESTEP' };
      const keyName = (c) => (c || '').replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, '').replace('Numpad', 'NUM ');
      const opts = acts.map(a => [a, `${label[a]}: ${BINDS[p][a].map(keyName).join(' / ')}`]).concat([['swap', `SWITCH TO PLAYER ${2 - p}`], ['reset', 'RESET TO DEFAULTS'], ['back', 'BACK']]);
      const i0 = this.idx;
      this.render(`<div class="mainmenu" style="bottom:6vh"><div class="tag2">PLAYER ${p + 1} KEYS</div><div class="opts">${opts.map(o => `<div class="opt" style="font-size:20px;padding:5px 20px">${o[1]}</div>`).join('')}</div></div><div class="hint" id="remapHint">Pick an action, then press the new key. Esc goes back.</div>`,
        opts.map(o => o[0]), (o) => {
          if (o === 'back') return this.show('settings');
          if (o === 'reset') { resetBinds(); return this.show('remap', p); }
          if (o === 'swap') return this.show('remap', 1 - p);
          $('remapHint').textContent = `Press the new key for ${label[o].toLowerCase()}`; this.capture = (code) => { if (code !== 'Escape') { BINDS[p][o] = [code]; saveBinds(); Audio.ok(); } this.capture = null; const keep = this.idx; this.show('remap', p); this.idx = keep; this.mark(); };
        }, () => this.show('settings'));
      if (this._remapKeep) { this.idx = i0; this.mark(); }
    } else if (name === 'credits') {
      this.render(`<div class="panel credits"><h2>CREDITS</h2>
        <div class="cr"><b>SCIENCE SHOWDOWN</b><span>Our own 3D fighting game, with ${ROSTER.length} fighters and ${STAGES.length} arenas</span></div>
        <div class="cr"><b>GAME DESIGN &amp; DIRECTION</b><span>The Science Showdown team</span></div>
        <div class="cr"><b>CODE, 3D MODELS, ANIMATION, MUSIC &amp; SOUND</b><span>Built with Claude (Anthropic). Everything is made in code, no outside assets</span></div>
        <div class="cr"><b>3D ENGINE</b><span>three.js (MIT licence)</span></div>
        <div class="cr thanks"><b>SPECIAL THANKS</b><span>Special thanks to @a_bn56 and @sugg.aam</span></div>
        <div class="cr small">The fighters are friendly parodies of real scientists and tech people. We're not connected to, or endorsed by, any of them or their companies.</div></div>
        <div class="opts" style="margin-top:18px;min-width:240px"><div class="opt">BACK</div></div>`, ['back'], () => this.show('title'), () => this.show('title'));
    } else if (name === 'controlsInfo') {
      this.render(`<div class="panel">${controlsHTML()}</div><div class="opts" style="margin-top:20px;min-width:240px"><div class="opt">BACK</div></div>`, ['back'], () => this.show('title'), () => this.show('title'));
    } else if (name === 'select') {
      G.showHUD(false); Audio.playSong(SONGS[0]); this.sel = { c: [0, 8], lock: [false, false], phase: 0 }; G._selKeys = null;
      this.buildSelect();
    } else if (name === 'level') {
      const d = { EASY: 'Good for your first go', NORMAL: 'A fair fight', HARD: 'Blocks, dodges and punishes', INSANE: 'Reads everything you do' };
      this.render(`<div class="mainmenu"><div class="tag2">HOW HARD?</div><div class="opts">${Object.keys(LEVELS).map(l => `<div class="opt">${l}<small>${d[l]}</small></div>`).join('')}</div></div><div class="hint">Esc goes back</div>`,
        Object.keys(LEVELS), (o) => { G.level = o; this.show('stage'); }, () => this.show('select'));
      this.idx = Object.keys(LEVELS).indexOf(G.level); this.mark();
    } else if (name === 'stage') {
      const d = ['Robot arms and a test floor', 'Earth turning past the window', 'Palm trees, sunset, delivery drones', 'Old books and candlelight', 'Server racks. Mind the cables', 'Rocket on the pad at sunset', 'Red dust and glass domes', "Glass floor, black hole. Don't look down"];
      const preview = (i) => { if (typeof i === 'number' && G.stage !== i) { G.stage = i; loadStage(i); } };
      this.render(`<div class="mainmenu tall"><div class="tag2">PICK AN ARENA</div><div class="opts">${STAGES.map((s, i) => `<div class="opt">${s.name}<small>${d[i] || ''}</small></div>`).join('')}<div class="opt">RANDOM<small>Surprise me</small></div></div></div><div class="hint">Up and down to look around, Enter to fight, Esc to go back</div>`,
        [...STAGES.map((_, i) => i), 'r'], (o) => { if (o === 'r') { G.stage = (Math.random() * STAGES.length) | 0; loadStage(G.stage); } else preview(o); this.show('controls'); }, () => this.show(G.mode === 'cpu' ? 'level' : 'select'));
      this.idx = Math.min(G.stage, STAGES.length - 1); this.mark(); preview(this.idx);
      MENU.querySelectorAll('.opt').forEach((el, i) => { el.onmouseenter = () => { this.idx = i; MENU.querySelectorAll('.opt').forEach((e, j) => e.classList.toggle('sel', j === i)); preview(this.opts[i]); }; });
      this._stagePreview = preview;
    } else if (name === 'controls') {
      let n = 5; this.render(`<div class="panel">${controlsHTML()}<div style="text-align:center;margin-top:14px;font-family:var(--head);font-size:26px;letter-spacing:2px" id="cd">Starting in 5. Enter to skip</div></div>`, []);
      clearInterval(this.timer); this.timer = setInterval(() => { n--; const cd = $('cd'); if (cd) cd.textContent = `Starting in ${n}. Enter to skip`; if (n <= 0) this.skip?.(); }, 1000);
      this.skip = () => { clearInterval(this.timer); this.skip = null; this.show('vs'); };
    } else if (name === 'vs') {
      const [a, b] = G.f, P = { [a.key]: renderPortrait(a.key, 512), [b.key]: renderPortrait(b.key, 512) };
      let pts = ''; for (let y = 0; y <= 100; y += 5) pts += `${50 + (y % 10 ? 3 : -3) + rand(-2, 2)},${y} `;
      this.render(`<div class="vsx">
        <div class="half L">${P[a.key] ? `<img src="${P[a.key]}">` : ''}</div>
        <div class="half R">${P[b.key] ? `<img src="${P[b.key]}">` : ''}</div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="120"><polyline points="${pts}" fill="none" stroke="${THEME.silver}" stroke-width="1.5"/></svg>
        <div class="nmL" style="color:${a.c.color}">${a.c.full.toUpperCase()}<small>${a.c.tag} · ${STYLE_INFO[a.style].name}</small></div>
        <div class="nmR" style="color:${b.c.color}">${b.c.full.toUpperCase()}<small>${b.c.tag} · ${STYLE_INFO[b.style].name}</small></div>
        <div class="bigvs">VS</div><div class="stg">${STAGES[G.stage].name}</div><div class="vscd" id="vscd"></div></div>`, []);
      Audio.say(`${a.c.full} versus ${b.c.full}`, 1, .6); setTimeout(() => { Audio.boom(1.2); G.shake(.3); }, 480);
      let n = 4; const tick = () => { const el = $('vscd'); if (!el) return; n--; el.textContent = n > 0 ? n : 'FIGHT!'; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); Audio.ui(); if (n <= 0) { clearInterval(this.timer); setTimeout(() => this.skip?.(), 450); } };
      clearInterval(this.timer); setTimeout(tick, 900); setTimeout(() => { if (this.cur === 'vs') this.timer = setInterval(tick, 700); }, 900);
      this.skip = () => { clearInterval(this.timer); this.skip = null; this.hide(); this.cur = 'fight'; G.screen = 'fight'; G.startMatch(); };
    } else if (name === 'arcadeNext') {
      G.showHUD(false);
      const A = Arcade, nxt = A.ladder[A.idx], boss = nxt === 'BOSS';
      const steps = A.ladder.map((k, i) => `<span class="lad ${i < A.idx ? 'done' : i === A.idx ? 'now' : ''}">${k === 'BOSS' ? '☢' : (CHARS[k].name)}</span>`).join('');
      this.render(`<div class="panel" style="text-align:center;min-width:min(760px,90vw)"><h2>FIGHT ${A.idx} OF ${A.ladder.length} DONE</h2><div class="ladder">${steps}</div>
        <div class="sub" style="margin:18px 0 4px;font-size:26px">NEXT: <span style="color:${boss ? '#b48aff' : CHARS[nxt].color}">${boss ? 'THE SINGULARITY' : CHARS[nxt].full.toUpperCase()}</span></div>
        <div style="color:${A.isRival() ? THEME.accent : THEME.muted};font-weight:700;letter-spacing:1px;font-size:18px">${boss ? 'The final boss. It has read every paper ever written.' : A.isRival() ? 'Rival match! Difficulty: ' + LADDER_LEVELS[A.idx].toLowerCase() : 'Difficulty: ' + LADDER_LEVELS[A.idx].toLowerCase()}</div></div><div class="hint">Enter to carry on</div>`, ['go'], () => { clearTimeout(this.timer); A.next(); });
      if (A.isRival()) Audio.say('Rival match!', 1, .6);
      clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.cur === 'arcadeNext') A.next(); }, 3500);
    } else if (name === 'continue') {
      G.showHUD(false); let n = 9;
      this.render(`<div class="title" style="font-size:clamp(50px,8vw,120px)">CONTINUE?</div><div class="sub" id="cnt" style="font-size:60px">9</div>
        <div class="opts" style="min-width:300px"><div class="opt">CONTINUE<small>Have another go</small></div><div class="opt">GIVE UP<small>Back to the main menu</small></div></div>`,
        ['yes', 'no'], (o) => { clearInterval(this.timer); if (o === 'yes') Arcade.next(); else this.show('title'); });
      clearInterval(this.timer); this.timer = setInterval(() => { n--; const el = $('cnt'); if (el) el.textContent = n; Audio.ui(); if (n <= 0) { clearInterval(this.timer); this.show('title'); } }, 1000);
    } else if (name === 'ending') {
      const k = Arcade.player, c = CHARS[k], img = renderPortrait(k, 512); Arcade.stop(); G.showHUD(false);
      Audio.playSong(SONGS[4]); Audio.say(`${c.full}. Champion of science.`, .95, .6);
      this.render(`<div class="results" style="max-width:1100px">${img ? `<img class="vsimg" style="width:min(340px,30vw)" src="${img}">` : ''}<div style="max-width:620px">
        <div class="title" style="font-size:clamp(40px,6vw,90px);text-align:left">${c.name} ENDING</div>
        <div class="panel" style="padding:16px 22px;font-size:18px;font-weight:600;line-height:1.55">
          <p style="margin:0 0 10px">${c.full} unplugged <b style="color:#b48aff">The Singularity</b>. Science is safe, for now. “${pick(c.quotes)}”</p>
          <p style="margin:0;color:var(--gold)">The real story: <span style="color:var(--text)">${BIOS[k]}</span></p></div>
        <div class="sub" style="margin-top:14px;font-size:20px;letter-spacing:2px">THANKS FOR PLAYING! ${ROSTER.length} ENDINGS TO FIND</div>
        <div class="sub" style="margin-top:8px;font-size:16px;letter-spacing:2px;color:var(--gold)">SPECIAL THANKS TO <span style="color:var(--text)">@a_bn56 AND @sugg.aam</span></div></div></div>
        <div class="opts" style="margin-top:20px;min-width:300px"><div class="opt">MAIN MENU</div></div>`, ['title'], () => this.show('title'));
    } else if (name === 'movelist') { // opened from the pause menu; the fight stays paused underneath
      const f = G.f[arg || 0], back = () => { this._fromPause = false; this.pause(); };
      this.render(`<div class="panel" style="max-height:78vh;overflow:auto">${moveListHTML(f)}</div><div class="opts" style="margin-top:14px;min-width:260px"><div class="opt">${!arg ? 'NEXT: ' + G.f[1].c.name + ' MOVES' : 'BACK TO PAUSE'}</div></div>`,
        ['x'], () => { if (!arg) this.show('movelist', 1); else back(); }, back);
    } else if (name === 'results') {
      const champ = arg, loser = champ.opp; G.showHUD(false);
      const row = (lbl, k) => `<div class="h">${lbl}</div><div style="color:${champ.c.color}">${Math.round(champ.stats[k])}</div><div style="color:${loser.c.color}">${Math.round(loser.stats[k])}</div>`;
      const champImg = renderPortrait(champ.key, 384); G.resultFocus = champ; champ.setState('win'); champ.winPose ||= champ.c.wins[0]; champ.setMood('happy');
      this.render(`<div class="res2" style="--c:${champ.c.color}">
        <div class="rhead">${champImg ? `<img class="rport" src="${champImg}">` : ''}<div class="rtitle"><div class="rname">${champ.c.name} <span>WINS</span></div>
          <div class="rscore">${champ.wins} – ${loser.wins}</div></div></div>
        <div class="rquote">“${pick(champ.c.quotes)}”</div>
        <div class="panel rstats"><div class="stats"><div class="h">MATCH STATS</div><div class="h">${champ.c.name}</div><div class="h">${loser.c.name}</div>
        ${row('DAMAGE', 'dmg')}${row('MAX COMBO', 'maxCombo')}${row('PARRIES', 'parries')}${row('DODGES', 'dodges')}${row('ULTIMATES', 'ults')}</div></div>
        <div class="opts ropts"><div class="opt">REMATCH</div><div class="opt">CHARACTER SELECT</div><div class="opt">MAIN MENU</div></div></div>`,
        ['rematch', 'select', 'title'], (o) => {
          G.resultFocus = null;
          if (o === 'rematch') { this.hide(); this.cur = 'fight'; G.screen = 'fight'; G.startMatch(); }
          else this.show(o);
        });
    }
  },
  // ----- character select grid -----
  buildSelect() {
    const G = game, P = G.portraits;
    MENU.classList.remove('hide');
    MENU.innerHTML = `<div class="seltitle">PICK YOUR FIGHTER</div><div class="selwrap">
      <div class="scard" id="sc0"></div>
      <div class="sgrid">${ROSTER.map((r, i) => `<div class="tile" data-i="${i}" style="--c:${r.color}">${P[r.key] ? `<img src="${P[r.key]}">` : '<div class="noimg"></div>'}<span>${r.name}</span><b class="c1">1P</b><b class="c2">${G.mode === '2p' ? '2P' : 'CPU'}</b></div>`).join('')}
        <div class="tile rnd" data-i="${RANDOM_TILE}" style="--c:var(--gold)">?<span>RANDOM</span><b class="c1">1P</b><b class="c2">${G.mode === '2p' ? '2P' : 'CPU'}</b></div></div>
      <div class="scard r" id="sc1"></div></div>
      <div class="hint" id="shint"></div>`;
    MENU.querySelectorAll('.tile').forEach(t => {
      const i = +t.dataset.i;
      t.onmouseenter = () => { const p = this.activeMouse(); if (p >= 0 && this.sel.c[p] !== i) { this.sel.c[p] = i; Audio.ui(); this.updateSelect(); } };
      t.onclick = () => { const p = this.activeMouse(); if (p >= 0) { this.sel.c[p] = i; this.confirm(p); } };
    });
    this.updateSelect();
  },
  activeMouse() { const s = this.sel; if (game.mode === '2p') return !s.lock[0] ? 0 : !s.lock[1] ? 1 : -1; return s.phase === 0 ? 0 : !s.lock[1] ? 1 : -1; },
  charAt(i) { return ROSTER[i === RANDOM_TILE ? 0 : i]; },
  updateSelect() {
    const G = game, s = this.sel, two = G.mode === '2p';
    MENU.querySelectorAll('.tile').forEach(t => {
      const i = +t.dataset.i;
      t.classList.toggle('h1', s.c[0] === i); t.classList.toggle('h2', s.c[1] === i && (two || s.phase === 1));
      t.classList.toggle('l1', s.lock[0] && s.c[0] === i); t.classList.toggle('l2', s.lock[1] && s.c[1] === i);
    });
    for (const p of [0, 1]) {
      const el = $('sc' + p); if (!el) continue;
      const who = p === 0 ? 'PLAYER 1' : two ? 'PLAYER 2' : G.mode === 'training' ? 'DUMMY' : 'CPU';
      const hidden = p === 1 && !two && s.phase === 0;
      if (hidden) { el.innerHTML = `<div class="who" style="color:var(--p2)">${who}</div><div class="tag">Waiting for player 1</div>`; continue; }
      if (s.c[p] === RANDOM_TILE) { el.innerHTML = `<div class="who" style="color:${p ? 'var(--p2)' : 'var(--p1)'}">${who}</div><div class="nm" style="color:var(--gold)">RANDOM</div><div class="tag">Any of the ${ROSTER.length}, no take-backs</div>`; continue; }
      const c = ROSTER[s.c[p]], ch = CHARS[c.key], st = STYLE_INFO[ch.style];
      const bars = ['POWER', 'SPEED', 'RANGE', 'TECHNIQUE'].map((n, k) => `<span>${n}</span><u>${[1, 2, 3, 4, 5].map(v => `<i class="${v <= st.stats[k] ? 'on' : ''}"></i>`).join('')}</u>`).join('');
      el.innerHTML = `<div class="who" style="color:${p ? 'var(--p2)' : 'var(--p1)'}">${who} ${s.lock[p] ? '✔' : ''}</div><div class="nm" style="color:${c.color}">${c.full.toUpperCase()}</div><div class="tag">${c.tag}</div>
        <div class="stylebadge">${st.name}: ${st.desc.toLowerCase()}</div>
        <div class="mv"><b>${selKey(p, 's1')}</b> ${c.sp.name}<br><b>${selKey(p, 's2')}</b> ${ch.sk.name} <i>(${ch.sk.desc})</i><br><b>${selKey(p, 'ult')}</b> ${c.ult.name}</div><div class="bars">${bars}</div>`;
    }
    $('shint').innerHTML = two ? 'P1: WASD to move, J to lock in. &nbsp; P2: arrows to move, 1 to lock in. &nbsp; Esc goes back'
      : s.phase === 0 ? 'Pick your fighter with WASD or the arrows, then J or Enter. The mouse works too.' : 'Now pick the ' + (G.mode === 'training' ? 'dummy' : 'CPU') + '. Esc lets you re-pick yours.';
    // 3D preview of hovered fighters
    const k1 = this.charAt(s.c[0]).key, k2 = this.charAt(s.c[1]).key, showP2 = two || s.phase === 1;
    const want = k1 + (showP2 ? k2 : '-');
    if (G._selKeys !== want) {
      clearTimeout(this._spawnT); this._want = want;
      const spawnPreview = () => {
        if (this.cur !== 'select' || this._want !== want) return;
        G._selKeys = want; G.spawnFighters(k1, k2);
        G.f[0].reset(-2.05, 1); G.f[1].reset(2.05, -1); G.f[1].h.root.visible = showP2;
        for (const f of G.f) { f.setState('intro'); f.introPose = f.c.intro; }
        if (s.c[0] === RANDOM_TILE) G.f[0].h.root.visible = false; if (s.c[1] === RANDOM_TILE) G.f[1].h.root.visible = false;
      };
      this._spawnT = setTimeout(() => RealGen.when([k1, k2]).then(spawnPreview), 90); // never sculpt on the main thread while browsing
    }
  },
  move(p, k) {
    const s = this.sel, n = ROSTER.length + 1; let i = s.c[p];
    if (k === 'left') i = (i - 1 + n) % n; if (k === 'right') i = (i + 1) % n;
    if (k === 'up') i = i - COLS < 0 ? i : i - COLS; if (k === 'down') i = i + COLS >= n ? i : i + COLS;
    if (i !== s.c[p]) { s.c[p] = i; Audio.ui(); this.updateSelect(); }
  },
  confirm(p) {
    const G = game, s = this.sel;
    if (s.c[p] === RANDOM_TILE) s.c[p] = (Math.random() * ROSTER.length) | 0;
    s.lock[p] = true; Audio.ok(); Audio.say(ROSTER[s.c[p]].full, 1.05, .6);
    if (G.mode === 'arcade' && p === 0) { const k = ROSTER[s.c[0]].key; setTimeout(() => { G._selKeys = null; Arcade.start(k); }, 350); return; }
    if (G.mode !== '2p' && p === 0) { s.phase = 1; if (s.c[1] === s.c[0]) s.c[1] = (s.c[0] + 1) % ROSTER.length; }
    this.updateSelect();
    if (s.lock[0] && s.lock[1]) setTimeout(() => RealGen.when([ROSTER[s.c[0]].key, ROSTER[s.c[1]].key]).then(() => {
      G.sel = [ROSTER[s.c[0]].key, ROSTER[s.c[1]].key]; G.spawnFighters(G.sel[0], G.sel[1]); G._selKeys = null;
      G.f[0].reset(-1.2, 1); G.f[1].reset(1.2, -1); for (const f of G.f) { f.setState('intro'); f.introPose = f.c.intro; }
      this.show(G.mode === 'cpu' ? 'level' : 'stage');
    }), 350);
  },
  selectKeys(k) {
    const G = game, s = this.sel, two = G.mode === '2p';
    const dir1 = { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' }[k], dir2 = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[k];
    if (k === 'Escape' || k === 'Backspace') {
      Audio.ui();
      if (!two && s.phase === 1) { s.phase = 0; s.lock = [false, false]; return this.updateSelect(); }
      return this.show('title');
    }
    if (two) {
      if (dir1 && !s.lock[0]) this.move(0, dir1);
      if (dir2 && !s.lock[1]) this.move(1, dir2);
      if ((k === 'KeyJ') && !s.lock[0]) this.confirm(0);
      if ((k === 'Digit1' || k === 'Numpad1' || k === 'Enter') && !s.lock[1]) this.confirm(1);
    } else {
      const p = s.phase === 0 ? 0 : 1, d = dir1 || dir2;
      if (d && !s.lock[p]) this.move(p, d);
      if (['KeyJ', 'Enter', 'Space', 'Digit1'].includes(k) && !s.lock[p]) this.confirm(p);
    }
  },
  pause() {
    const G = game; G.paused = true; Audio.stopSong(); this.cur = 'fight'; G.screen = 'fight';
    this.render(`<div class="mainmenu" style="left:50%;transform:translateX(-50%);bottom:auto;top:20vh"><div class="tag2">PAUSED</div><div class="opts"><div class="opt">RESUME</div><div class="opt">MOVE LIST</div><div class="opt">RESTART MATCH</div><div class="opt">GRAPHICS: ${GFX.level.toUpperCase()}</div><div class="opt">CHARACTER SELECT</div><div class="opt">MAIN MENU</div></div></div>`,
      ['resume', 'moves', 'restart', 'gfx', 'select', 'title'], (o) => {
        if (o === 'resume') return this.resume();
        if (o === 'moves') { this._fromPause = true; return this.show('movelist', 0); }
        if (o === 'gfx') { GFX.level = { low: 'medium', medium: 'high', high: 'ultra', ultra: 'low' }[GFX.level]; saveGfx(); applyGfx(); MENU.querySelectorAll('.opt')[3].textContent = 'GRAPHICS: ' + GFX.level.toUpperCase(); return; }
        G.paused = false; this.hide(); G.events = []; G.endCine();
        if (o === 'restart') { this.cur = 'fight'; G.startMatch(); } else { G.showHUD(false); G.fighting = false; Arcade.stop(); this.show(o); }
      }, () => this.resume());
  },
  resume() { const G = game; G.paused = false; this.hide(); this.cur = 'fight'; Audio.playSong(SONGS[STAGES[G.stage].song]); },
};
function toggleFullscreen() {
  if (IS_APP && window.ssApp) return window.ssApp.toggleFullscreen();
  if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => { }); else document.exitFullscreen?.();
}
const ARROW_SYM = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };
function selKey(p, a) { const c = (BINDS[p][a] || [])[0] || ''; return ARROW_SYM[c] || c.replace(/^Key|^Digit|^Numpad/, '').replace('Space', 'SPACE'); } // first key bound to an action (follows remapping)
function controlsHTML() {
  const k = selKey, mv = (p) => `${k(p, 'left')} ${k(p, 'right')} · ${k(p, 'up')} · ${k(p, 'down')}`;
  return `<h2>CONTROLS</h2><div class="ctrl">
  <div style="display:block;border:0"><h3 style="color:var(--p1)">PLAYER 1</h3></div><div class="p2" style="display:block;border:0"><h3 style="color:var(--p2)">PLAYER 2</h3></div>
  <div>Move, jump (tap twice to double jump), crouch<b>${mv(0)}</b></div><div class="p2">Move, jump, crouch<b>${mv(1)}</b></div>
  <div>Punch, kick<b>${k(0, 'lp')} · ${k(0, 'lk')}</b></div><div class="p2">Punch, kick<b>${k(1, 'lp')} · ${k(1, 'lk')}</b></div>
  <div>Skill or projectile, special<b>${k(0, 's2')} · ${k(0, 's1')}</b></div><div class="p2">Skill, special<b>${k(1, 's2')} · ${k(1, 's1')}</b></div>
  <div>Block (hold) or dash (tap)<b>${k(0, 'guard')}</b></div><div class="p2">Block or dash<b>${k(1, 'guard')}</b></div>
  <div>Ultimate (needs 3 full bars), heavy<b>${k(0, 'ult')} · ${k(0, 'hp')}</b></div><div class="p2">Ultimate, heavy<b>${k(1, 'ult')} · ${k(1, 'hp')}</b></div>
  <div>Run: tap block, then hold forward<b>${k(0, 'guard')} then ${k(0, 'right')}</b></div><div class="p2">Run<b>${k(1, 'guard')} then ${k(1, 'right')}</b></div>
  <div>Sidestep<b>${k(0, 'dodge')}</b></div><div class="p2">Sidestep<b>${k(1, 'dodge')}</b></div>
  <div>Throw (gets through blocks)<b>${k(0, 'lp')} + ${k(0, 'lk')}</b></div><div class="p2">Throw<b>${k(1, 'lp')} + ${k(1, 'lk')}</b></div>
  </div>
  <div style="margin-top:8px;color:var(--muted);font-size:14px;font-weight:700;letter-spacing:.5px">Gamepad: X/□ punch, A/✕ kick, Y/△ heavy, B/○ dodge, LB/L1 special, RB/R1 skill, LT/RT ultimate, Start pauses</div><div style="margin-top:10px;font-size:15px;line-height:1.5;font-weight:600;color:var(--text)">
  Holding away from the other fighter also blocks (crouch to block lows). Blocking and dodging use <b style="color:var(--gold)">stamina</b>. Run out while blocking and your guard breaks.<br>
  Tap away just before a hit lands to <b style="color:var(--silver)">parry</b>. Your <b style="color:var(--gold)">special</b> recharges in 2.8 s (thin bar under stamina). Under 20% health you hit 10% harder.<br>
  Mix your combos up: the same move over and over does less damage. Esc pauses, M mutes.</div>`;
}

