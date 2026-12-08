// ===== 08_menu.js =====
﻿// ---------- menus ----------
const MENU = $('menu');
const IS_APP = !!(window.ssApp || navigator.userAgent.includes('Electron'));
const COLS = 6, RANDOM_TILE = ROSTER.length;
const MAIN_OPTS = [
  ['2p', 'TEAM PLAY', '2 players · one keyboard · settle it in person'],
  ['cpu', 'SINGLE PLAY', 'You vs the AI · Easy / Normal / Hard'],
  ['arcade', 'ARCADE', '7 fights · face THE SINGULARITY · unlock your ending'],
  ['training', 'TRAINING', 'Free practice · infinite health & meter'],
  ['settings', 'OPTIONS', 'Graphics · music · sound · controls'],
  ['controls', 'CONTROLS', 'Moves, defense, stamina & combos'],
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
      if (Intro.on && (Intro.cinematic || Intro.waiting)) { Intro.anyKey(); continue; }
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
    const G = game; this.cur = name; G.screen = name === 'fight' || (name === 'movelist' && this._fromPause) ? 'fight' : 'menu';
    if (['title', 'settings', 'controlsInfo'].includes(name)) Intro.enterTitle(); else Intro.leave();
    if (name === 'title') {
      G.showHUD(false); Audio.playSong(SONGS[4]); Arcade.stop(); window.__startPortraits?.();
      const opts = MAIN_OPTS.concat(IS_APP ? [['quit', 'QUIT', 'Close the game']] : []);
      this.render(`<div class="mainmenu"><div class="tag2">${ROSTER.length} LEGENDS · ${STAGES.length} ARENAS · ONE CHAMPION</div><div class="opts">${opts.map(o => `<div class="opt">${o[1]}<small>${o[2]}</small></div>`).join('')}</div></div>
        <div class="hint">W/S or ↑/↓ to choose · ENTER or J to confirm · M to mute${IS_APP ? ' · F11 fullscreen' : ''}</div>`,
        opts.map(o => o[0]), (o) => {
          if (o === 'controls') return this.show('controlsInfo');
          if (o === 'settings') return this.show('settings');
          if (o === 'credits') return this.show('credits');
          if (o === 'quit') return window.close();
          G.mode = o; this.show('select');
        });
    } else if (name === 'settings') {
      const desc = { low: 'Fastest · no shadows, no glow', medium: 'Shadows · no post-processing', high: 'Soft shadows · bloom · cinematic post FX', ultra: 'Everything + mirror floors + max sharpness' };
      const lbl = () => [[`GRAPHICS: ${GFX.level.toUpperCase()}`, desc[GFX.level]],
        [`REDUCE FLASHING: ${GFX.calm ? 'ON' : 'OFF'}`, 'Softer hit flashes, no strobe or invert frames (photosensitivity)'],
        [`MUSIC: ${GFX.music ? GFX.music + '%' : 'OFF'}`, 'ENTER cycles OFF → 100%'], [`SFX VOLUME: ${GFX.sfx}%`, 'Hits, announcer and effects'], [`SCREEN SHAKE: ${GFX.shake}%`, 'Camera shake strength on big hits'],
        ['REMAP CONTROLS', 'Change keyboard keys for player 1 and player 2'],
        [`FPS LIMIT: ${GFX.fpsCap ? GFX.fpsCap : 'UNLIMITED'}`, (GFX.fpsCap === 0 || GFX.fpsCap > 60) && window.ssApp && !fpsUnlocked() ? 'Restart the game to go above 60 FPS (v-sync turns off)' : '25 · 30 · 45 · 60 · 75 · 90 · 120 · 144 · 165 · 240 · unlimited'],
        [`RESOLUTION: ${GFX.res === 'auto' ? 'AUTO' : GFX.res + '%'}`, GFX.res === 'auto' ? 'Lowers the 3D resolution only when needed to stay smooth' : '3D render resolution (HUD and text stay sharp)'],
        [`SHOW FPS: ${GFX.fps ? 'ON' : 'OFF'}`, 'Frame rate, GPU time and resolution in the corner'], ['FULLSCREEN', 'Toggle fullscreen (F11)'], ['BACK', 'Return to main menu']];
      const draw = (keep) => {
        const i = this.idx;
        this.render(`<div class="mainmenu tall"><div class="tag2">SETTINGS</div><div class="opts">${lbl().map(l => `<div class="opt">${l[0]}<small>${l[1]}</small></div>`).join('')}</div></div>`,
          ['gfx', 'calm', 'music', 'sfx', 'shake', 'remap', 'cap', 'res', 'fps', 'fs', 'back'], (o) => {
            if (o === 'gfx') { GFX.level = { low: 'medium', medium: 'high', high: 'ultra', ultra: 'low' }[GFX.level]; saveGfx(); applyGfx(); draw(true); RealGen.start(); }
            else if (o === 'calm') { GFX.calm = !GFX.calm; saveGfx(); draw(true); }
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
      const opts = acts.map(a => [a, `${label[a]}: ${BINDS[p][a].map(keyName).join(' / ')}`]).concat([['swap', `EDITING PLAYER ${p + 1} · SWITCH TO PLAYER ${2 - p}`], ['reset', 'RESET TO DEFAULTS'], ['back', 'BACK']]);
      const i0 = this.idx;
      this.render(`<div class="mainmenu" style="bottom:6vh"><div class="tag2">REMAP CONTROLS · PLAYER ${p + 1}</div><div class="opts">${opts.map(o => `<div class="opt" style="font-size:20px;padding:5px 20px">${o[1]}</div>`).join('')}</div></div><div class="hint" id="remapHint">ENTER on an action, then press the new key · ESC to go back</div>`,
        opts.map(o => o[0]), (o) => {
          if (o === 'back') return this.show('settings');
          if (o === 'reset') { resetBinds(); return this.show('remap', p); }
          if (o === 'swap') return this.show('remap', 1 - p);
          $('remapHint').textContent = `PRESS A KEY FOR ${label[o]} …`; this.capture = (code) => { if (code !== 'Escape') { BINDS[p][o] = [code]; saveBinds(); Audio.ok(); } this.capture = null; const keep = this.idx; this.show('remap', p); this.idx = keep; this.mark(); };
        }, () => this.show('settings'));
      if (this._remapKeep) { this.idx = i0; this.mark(); }
    } else if (name === 'credits') {
      this.render(`<div class="panel credits"><h2>CREDITS</h2>
        <div class="cr"><b>SCIENCE SHOWDOWN</b><span>An original 3D fighting game · 22 legends · 8 arenas</span></div>
        <div class="cr"><b>GAME DESIGN &amp; DIRECTION</b><span>The Science Showdown team</span></div>
        <div class="cr"><b>CODE · 3D MODELS · ANIMATION · MUSIC · SFX</b><span>Built with Claude (Anthropic), generated in code — no external assets</span></div>
        <div class="cr"><b>3D ENGINE</b><span>three.js (MIT licence)</span></div>
        <div class="cr thanks"><b>SPECIAL THANKS</b><span>@a_bn56</span><span>@sugg.aam</span></div>
        <div class="cr small">The fighters are respectful parody caricatures of real scientists and tech leaders. Not affiliated with or endorsed by them or their companies.</div></div>
        <div class="opts" style="margin-top:18px;min-width:240px"><div class="opt">BACK</div></div>`, ['back'], () => this.show('title'), () => this.show('title'));
    } else if (name === 'controlsInfo') {
      this.render(`<div class="panel">${controlsHTML()}</div><div class="opts" style="margin-top:20px;min-width:240px"><div class="opt">BACK</div></div>`, ['back'], () => this.show('title'), () => this.show('title'));
    } else if (name === 'select') {
      G.showHUD(false); Audio.playSong(SONGS[0]); this.sel = { c: [0, 8], lock: [false, false], phase: 0 }; G._selKeys = null;
      this.buildSelect();
    } else if (name === 'level') {
      const d = { EASY: 'Learning the ropes', NORMAL: 'A fair fight', HARD: 'Blocks, dodges & punishes', INSANE: 'Reads everything you do' };
      this.render(`<div class="mainmenu"><div class="tag2">CPU DIFFICULTY</div><div class="opts">${Object.keys(LEVELS).map(l => `<div class="opt">${l}<small>${d[l]}</small></div>`).join('')}</div></div><div class="hint">ESC to go back</div>`,
        Object.keys(LEVELS), (o) => { G.level = o; this.show('stage'); }, () => this.show('select'));
      this.idx = Object.keys(LEVELS).indexOf(G.level); this.mark();
    } else if (name === 'stage') {
      const d = ['Robot arms, live monitors & a test floor', 'Orbital window over a turning Earth', 'Sunset campus, palms & delivery drones', 'Candle-lit stacks & golden light shafts', 'Server racks & neon light', 'Rocket on the pad at sunset', 'Red dust & glass habitats', 'Glass platform beside a black hole'];
      const preview = (i) => { if (typeof i === 'number' && G.stage !== i) { G.stage = i; loadStage(i); } };
      this.render(`<div class="mainmenu"><div class="tag2">SELECT ARENA</div><div class="opts">${STAGES.map((s, i) => `<div class="opt">${s.name}<small>${d[i] || ''}</small></div>`).join('')}<div class="opt">RANDOM<small>Let fate decide</small></div></div></div><div class="hint">↑/↓ previews the arena live · ENTER to fight · ESC back</div>`,
        [...STAGES.map((_, i) => i), 'r'], (o) => { if (o === 'r') { G.stage = (Math.random() * STAGES.length) | 0; loadStage(G.stage); } else preview(o); this.show('controls'); }, () => this.show(G.mode === 'cpu' ? 'level' : 'select'));
      this.idx = Math.min(G.stage, STAGES.length - 1); this.mark(); preview(this.idx);
      MENU.querySelectorAll('.opt').forEach((el, i) => { el.onmouseenter = () => { this.idx = i; MENU.querySelectorAll('.opt').forEach((e, j) => e.classList.toggle('sel', j === i)); preview(this.opts[i]); }; });
      this._stagePreview = preview;
    } else if (name === 'controls') {
      let n = 5; this.render(`<div class="panel">${controlsHTML()}<div style="text-align:center;margin-top:14px;font-family:var(--head);font-size:26px;letter-spacing:2px" id="cd">STARTING IN 5 · PRESS ENTER TO SKIP</div></div>`, []);
      clearInterval(this.timer); this.timer = setInterval(() => { n--; const cd = $('cd'); if (cd) cd.textContent = `STARTING IN ${n} · PRESS ENTER TO SKIP`; if (n <= 0) this.skip?.(); }, 1000);
      this.skip = () => { clearInterval(this.timer); this.skip = null; this.show('vs'); };
    } else if (name === 'vs') {
      const [a, b] = G.f, P = { [a.key]: renderPortrait(a.key, 512), [b.key]: renderPortrait(b.key, 512) };
      let pts = ''; for (let y = 0; y <= 100; y += 5) pts += `${50 + (y % 10 ? 3 : -3) + rand(-2, 2)},${y} `;
      this.render(`<div class="vsx">
        <div class="half L">${P[a.key] ? `<img src="${P[a.key]}">` : ''}</div>
        <div class="half R">${P[b.key] ? `<img src="${P[b.key]}">` : ''}</div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" width="120"><polyline points="${pts}" fill="none" stroke="#fff6c0" stroke-width="1.5" style="filter:drop-shadow(0 0 4px #ffd23f)"/></svg>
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
      this.render(`<div class="panel" style="text-align:center;min-width:min(760px,90vw)"><h2>STAGE ${A.idx} / 7 CLEARED</h2><div class="ladder">${steps}</div>
        <div class="sub" style="margin:18px 0 4px;font-size:26px">NEXT: <span style="color:${boss ? '#b48aff' : CHARS[nxt].color}">${boss ? 'THE SINGULARITY' : CHARS[nxt].full.toUpperCase()}</span></div>
        <div style="color:${A.isRival() ? '#ff5a3c' : '#9fb0ff'};font-weight:700;letter-spacing:3px">${boss ? 'FINAL BOSS · THE AI THAT ATE SCIENCE' : A.isRival() ? '⚔ RIVAL MATCH · ' + LADDER_LEVELS[A.idx] : 'DIFFICULTY: ' + LADDER_LEVELS[A.idx]}</div></div><div class="hint">ENTER to continue</div>`, ['go'], () => { clearTimeout(this.timer); A.next(); });
      if (A.isRival()) Audio.say('Rival match!', 1, .6);
      clearTimeout(this.timer); this.timer = setTimeout(() => { if (this.cur === 'arcadeNext') A.next(); }, 3500);
    } else if (name === 'continue') {
      G.showHUD(false); let n = 9;
      this.render(`<div class="title" style="font-size:clamp(50px,8vw,120px)">CONTINUE?</div><div class="sub" id="cnt" style="font-size:60px">9</div>
        <div class="opts" style="min-width:300px"><div class="opt">CONTINUE<small>Retry this fight</small></div><div class="opt">GIVE UP<small>Back to the main menu</small></div></div>`,
        ['yes', 'no'], (o) => { clearInterval(this.timer); if (o === 'yes') Arcade.next(); else this.show('title'); });
      clearInterval(this.timer); this.timer = setInterval(() => { n--; const el = $('cnt'); if (el) el.textContent = n; Audio.ui(); if (n <= 0) { clearInterval(this.timer); this.show('title'); } }, 1000);
    } else if (name === 'ending') {
      const k = Arcade.player, c = CHARS[k], img = renderPortrait(k, 512); Arcade.stop(); G.showHUD(false);
      Audio.playSong(SONGS[4]); Audio.say(`${c.full}. Champion of science.`, .95, .6);
      this.render(`<div class="results" style="max-width:1100px">${img ? `<img class="vsimg" style="width:min(340px,30vw)" src="${img}">` : ''}<div style="max-width:620px">
        <div class="title" style="font-size:clamp(40px,6vw,90px);text-align:left">${c.name} ENDING</div>
        <div class="panel" style="padding:16px 22px;font-size:18px;font-weight:600;line-height:1.55">
          <p style="margin:0 0 10px">${c.full} pulled the plug on <b style="color:#b48aff">THE SINGULARITY</b> and saved every idea humanity ever had. “${pick(c.quotes)}”</p>
          <p style="margin:0;color:#ffd23f">REAL SCIENCE: <span style="color:#fff">${BIOS[k]}</span></p></div>
        <div class="sub" style="margin-top:14px;font-size:20px;letter-spacing:4px">THANKS FOR PLAYING · TRY ALL 22 ENDINGS</div>
        <div class="sub" style="margin-top:8px;font-size:16px;letter-spacing:4px;color:#ffd23f">SPECIAL THANKS · <span style="color:#fff">@a_bn56 · @sugg.aam</span></div></div></div>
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
    MENU.innerHTML = `<div class="seltitle">CHOOSE YOUR LEGEND</div><div class="selwrap">
      <div class="scard" id="sc0"></div>
      <div class="sgrid">${ROSTER.map((r, i) => `<div class="tile" data-i="${i}" style="--c:${r.color}">${P[r.key] ? `<img src="${P[r.key]}">` : '<div class="noimg"></div>'}<span>${r.name}</span><b class="c1">1P</b><b class="c2">${G.mode === '2p' ? '2P' : 'CPU'}</b></div>`).join('')}
        <div class="tile rnd" data-i="${RANDOM_TILE}" style="--c:#ffd23f">?<span>RANDOM</span><b class="c1">1P</b><b class="c2">${G.mode === '2p' ? '2P' : 'CPU'}</b></div></div>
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
      if (hidden) { el.innerHTML = `<div class="who" style="color:var(--p2)">${who}</div><div class="tag">CHOOSE AFTER PLAYER 1</div>`; continue; }
      if (s.c[p] === RANDOM_TILE) { el.innerHTML = `<div class="who" style="color:${p ? 'var(--p2)' : 'var(--p1)'}">${who}</div><div class="nm" style="color:var(--gold)">RANDOM</div><div class="tag">ANY OF THE 22 LEGENDS</div>`; continue; }
      const c = ROSTER[s.c[p]], ch = CHARS[c.key], st = STYLE_INFO[ch.style];
      const bars = ['POWER', 'SPEED', 'RANGE', 'TECHNIQUE'].map((n, k) => `<span>${n}</span><u>${[1, 2, 3, 4, 5].map(v => `<i class="${v <= st.stats[k] ? 'on' : ''}"></i>`).join('')}</u>`).join('');
      el.innerHTML = `<div class="who" style="color:${p ? 'var(--p2)' : 'var(--p1)'}">${who} ${s.lock[p] ? '✔' : ''}</div><div class="nm" style="color:${c.color}">${c.full.toUpperCase()}</div><div class="tag">${c.tag}</div>
        <div class="stylebadge">${st.name} · ${st.desc.toUpperCase()}</div>
        <div class="mv"><b>U</b> ${c.sp.name}<br><b>I</b> ${ch.sk.name} <i>— ${ch.sk.desc}</i><br><b>O</b> ${c.ult.name}</div><div class="bars">${bars}</div>`;
    }
    $('shint').innerHTML = two ? 'P1: WASD move · J confirm &nbsp;|&nbsp; P2: ARROWS move · 1 confirm &nbsp;|&nbsp; ESC back'
      : s.phase === 0 ? 'Choose YOUR fighter: WASD / ARROWS · J or ENTER to confirm · mouse works too · ESC back' : 'Now choose the ' + (G.mode === 'training' ? 'DUMMY' : 'CPU OPPONENT') + ': WASD / ARROWS · J or ENTER · ESC to re-pick';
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
function controlsHTML() {
  const k = (p, a) => (BINDS[p][a] || []).slice(0, 1).map(c => c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Arrow/, '').replace('Space', 'SPACE')).join('');
  return `<h2>CONTROLS</h2><div class="ctrl">
  <div style="display:block;border:0"><h3 style="color:var(--p1)">PLAYER 1</h3></div><div class="p2" style="display:block;border:0"><h3 style="color:var(--p2)">PLAYER 2</h3></div>
  <div>Move · Jump (tap again = double jump) · Crouch<b>A D · W · S</b></div><div class="p2">Move · Jump · Crouch<b>← → · ↑ · ↓</b></div>
  <div>Punch · Kick<b>${k(0, 'lp')} · ${k(0, 'lk')}</b></div><div class="p2">Punch · Kick<b>${k(1, 'lp')} · ${k(1, 'lk')}</b></div>
  <div>Projectile / skill · Special<b>${k(0, 's2')} · ${k(0, 's1')}</b></div><div class="p2">Projectile / skill · Special<b>${k(1, 's2')} · ${k(1, 's1')}</b></div>
  <div>Block (hold) · Dash (tap) · ↑/↓ + tap = sidestep<b>${k(0, 'guard')}</b></div><div class="p2">Block / Dash<b>${k(1, 'guard')}</b></div>
  <div>Ultimate (3 full bars) · Heavy / launcher<b>${k(0, 'ult')} · ${k(0, 'hp')}</b></div><div class="p2">Extra: Ultimate · Heavy<b>${k(1, 'ult')} · ${k(1, 'hp')}</b></div>
  <div>Run (dash, keep holding forward)<b>tap ${k(0, 'guard')} + hold D</b></div><div class="p2">Run<b>tap ${k(1, 'guard')} + hold →</b></div>
  <div>Also block: hold away · crouch for lows<b>A / S</b></div><div class="p2">Block<b>away / ↓</b></div>
  <div>THROW (beats blocking)<b>${k(0, 'lp')} + ${k(0, 'lk')}</b></div><div class="p2">Throw<b>${k(1, 'lp')} + ${k(1, 'lk')}</b></div>
  </div>
  <div style="margin-top:8px;color:#9fb0ff;font-size:14px;font-weight:700;letter-spacing:1px">🎮 GAMEPAD: X/□ punch · A/✕ kick · Y/△ launcher · B/○ dodge · LB/L1 special · RB/R1 skill · LT/RT ultimate · START pause</div><div style="margin-top:10px;font-size:15px;line-height:1.5;font-weight:600;color:#cfd6ff">
  <b style="color:var(--gold)">SPECIAL</b> — recharges in 2.8 s (blue SPECIAL gauge). <b style="color:var(--gold)">STAMINA</b> — blocking and dodging drain it; empty it while blocking = <b style="color:#ff5050">GUARD BREAK</b>.<br>
  <b style="color:#7ad8ff">PARRY</b> — tap away just before a hit lands. <b style="color:#ff4040">RAGE</b> — below 20% health you glow red and hit 10% harder.<br>
  Combos: chain punches, then kick / heavy. Repeated moves lose damage, so mix it up. &nbsp; Pause: ESC · Mute: M</div>`;
}
function controlsHTML_old() {
  return `<h2>CONTROLS</h2><div class="ctrl">
  <div style="display:block;border:0"><h3 style="color:var(--p1)">PLAYER 1</h3></div><div class="p2" style="display:block;border:0"><h3 style="color:var(--p2)">PLAYER 2</h3></div>
  <div>Move / Jump / Crouch<b>A D / W / S</b></div><div class="p2">Move / Jump / Crouch<b>← → / ↑ / ↓</b></div>
  <div>Block (hold away · crouch for lows)<b>A / S</b></div><div class="p2">Block<b>away / ↓</b></div>
  <div>Sidestep DODGE (hold S = other side)<b>SPACE</b></div><div class="p2">Sidestep dodge<b>0</b></div>
  <div>Punch · Kick · Launcher<b>J · K · L</b></div><div class="p2">Punch · Kick · Launcher<b>1 · 2 · 3</b></div>
  <div>→ or ↓ + attack = style moves<b>D/S + J/K</b></div><div class="p2">Style moves<b>→/↓ + 1/2</b></div>
  <div>Special · Signature skill<b>U · I</b></div><div class="p2">Special · Signature<b>4 · 5</b></div>
  <div>Ultimate (3 full bars)<b>O</b></div><div class="p2">Ultimate<b>6</b></div>
  <div>Dash<b>tap A A / D D</b></div><div class="p2">Dash<b>tap ← ← / → →</b></div>
  <div>THROW (beats blocking)<b>J + K</b></div><div class="p2">Throw<b>1 + 2</b></div>
  <div>Break a throw<b>press J or K fast</b></div><div class="p2">Break<b>1 or 2</b></div>
  </div>
  <div style="margin-top:8px;color:#9fb0ff;font-size:14px;font-weight:700;letter-spacing:1px">🎮 GAMEPAD: X/□ punch · A/✕ kick · Y/△ launcher · B/○ dodge · LB/L1 special · RB/R1 signature · LT/RT ultimate · START pause</div><div style="margin-top:12px;color:#c8d0f0;font-size:15px;font-weight:600;line-height:1.6">
  <b style="color:var(--gold)">STAMINA</b> — blocking and dodging drain the green bar. Empty it while blocking = <b style="color:#ff5050">GUARD BREAK</b>.<br>
  <b style="color:#7ad8ff">PARRY</b> — tap away from the opponent just before a hit lands: no stamina cost, they stagger.<br>
  <b style="color:#9affc8">DODGE</b> — SPACE sidesteps through attacks and projectiles; punish right after.<br>
  <b style="color:#ff4040">RAGE</b> — below 20% health you glow red and hit 10% harder. Never give up.<br>
  Combos: chain J J J, then K / L. Launch with L, juggle with J or K. &nbsp; Pause: ESC · Mute: M</div>`;
}

