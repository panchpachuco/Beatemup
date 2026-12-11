'use strict';
// Game states, main loop, HUD and menus.
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function loadNum(key, def) { try { const v = parseInt(localStorage.getItem(key), 10); return isNaN(v) ? def : v; } catch (e) { return def; } }
function saveNum(key, v) { try { localStorage.setItem(key, String(v)); } catch (e) { /* ignore */ } }

const Game = {
  state: 'loading', t: 0, stateT: 0,
  stage: 0, score: 0, stageStartScore: 0, hiScore: loadNum('ascent_hiscore', 20000), lives: 3,
  camX: 0, lockX: null, locked: false, shakeAmp: 0, shakeT: 0, hitstop: 0, slowT: 0,
  enemies: [], projectiles: [], pickups: [], chests: [], hazards: [], spikes: [], lava: [],
  player: null, world: null, level: null, section: -1, waveIdx: 0, waveDelay: 0, boss: null,
  banners: [], combo: 0, comboT: 0, goT: 0, fade: 1, fadeTarget: 0, menuSel: 0, menuItems: [],
  stageTime: 0, tally: null, overlay: null, white: 0, fireworks: [], maxStage: loadNum('ascent_stage', 1), readyShown: false,

  // ---------- setup ----------
  init() {
    Input.init(canvas);
    window.addEventListener('resize', () => this.resize());
    this.resize();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { if (this.state === 'play') this.setState('pause'); Sound.suspend(true); }
      else Sound.suspend(false);
    });
    buildIcons();
    this.overlay = this.buildOverlay();
    let last = performance.now(), acc = 0;
    const frame = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += dt;
      Input.update();
      let steps = 0;
      const step = 1 / 60;
      while (acc >= step && steps < 5) {
        this.update(step);
        Input.prev = Object.assign({}, Input.state);
        acc -= step; steps++;
      }
      if (steps === 5) acc = 0;
      this.render();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    Assets.loadAll().then(() => this.setState('title'));
  },

  resize() {
    const s = Math.min(window.innerWidth / W, window.innerHeight / H);
    canvas.style.width = Math.floor(W * s) + 'px';
    canvas.style.height = Math.floor(H * s) + 'px';
  },

  buildOverlay() {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,0.13)';
    for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
    const v = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
    return c;
  },

  setState(s) {
    this.state = s; this.stateT = 0; this.menuSel = 0;
    if (s === 'title') { Sound.playMusic('title'); this.fade = 1; this.fadeTarget = 0; }
    if (s === 'pause') Sound.play('menu');
  },

  // ---------- stage flow ----------
  newGame(stage = 0) {
    this.score = 0; this.lives = 3;
    this.stageStartScore = 0;
    this.startStage(stage);
  },

  startStage(n) {
    this.stage = n;
    this.level = LEVELS[n];
    this.stageStartScore = this.score;
    this.setState('intro');
    this.fade = 1; this.fadeTarget = 0;
    Sound.stopMusic();
    Sound.play('select');
  },

  buildStage() {
    const L = this.level;
    this.world = new World(L);
    this.camX = 0; this.lockX = null; this.locked = false;
    this.enemies = []; this.projectiles = []; this.pickups = []; this.hazards = []; this.banners = [];
    Particles.list = []; Particles.ambient = [];
    this.chests = L.chests.map((c) => new Chest(c.x, c.y, c.items));
    this.spikes = L.spikes.map((s) => new SpikeTrap(s.x, s.y, s.o || 0));
    this.lava = L.lava.map((l) => new LavaPool(l.x, l.y, l.w, l.h));
    for (const d of L.dormant) this.enemies.push(new Enemy(d.t, d.x, d.y, { dormant: true }));
    const prev = this.player;
    this.player = new Player(220, 590);
    if (prev && this.carryEnergy) this.player.energy = prev.energy;
    this.carryEnergy = false;
    this.section = -1; this.waveIdx = 0; this.boss = null;
    this.stageTime = 0; this.combo = 0; this.comboT = 0; this.goT = 0;
    Sound.playMusic(L.music);
    this.banner(T('go'), '#ffe066', 1.2);
  },

  shake(a, t) { this.shakeAmp = Math.max(this.shakeAmp, a); this.shakeT = Math.max(this.shakeT, t); },
  addHazard(h) { this.hazards.push(h); },
  banner(text, color = '#fff', time = 1.6, size = 54) { this.banners.push({ text, color, time, t: 0, size }); },

  spawn(type, side) {
    const left = side === 'L' || (side === undefined && Math.random() < 0.35);
    const x = left ? this.camX - 90 : this.camX + W + 90;
    const y = rand(FLOOR_TOP + 30, FLOOR_BOTTOM - 10);
    const e = new Enemy(type, x, y, { dir: left ? 1 : -1, hpMul: 1.1 + this.stage * 0.12 });
    if (type === 'gargoyle') { e.z = e.baseZ; }
    this.enemies.push(e);
    return e;
  },

  aliveCount() { return this.enemies.filter((e) => !e.dead && e.state !== 'dormant').length; },

  updateSections(dt) {
    const L = this.level, p = this.player;
    if (!this.locked) {
      const next = L.sections[this.section + 1];
      if (next && p.x >= next.x) {
        this.section++;
        this.waveIdx = 0; this.waveDelay = 0.3;
        this.locked = true;
        this.lockX = next.final ? L.length - W : Math.min(L.length - W, Math.max(this.camX, next.x - 560));
        this.goT = 0;
        if (next.boss) this.startBoss(next);
      }
      return;
    }
    const sec = L.sections[this.section];
    if (sec.boss) return; // ends when the boss dies
    if (this.aliveCount() > 0) return;
    this.waveDelay -= dt;
    if (this.waveDelay > 0) return;
    if (this.waveIdx < sec.waves.length) {
      const wave = sec.waves[this.waveIdx++];
      wave.forEach((t, i) => this.spawn(t, i % 2 === 0 ? 'R' : (Math.random() < 0.5 ? 'L' : 'R')));
      this.waveDelay = 0.8;
    } else {
      this.unlock();
    }
  },

  unlock() {
    this.locked = false; this.lockX = null;
    this.goT = 3;
    Sound.play('select');
  },

  startBoss(sec) {
    const Cls = BOSS_CLASSES[sec.boss];
    const b = new Cls(this.lockX + W + 220, 590);
    b.final = !!sec.final;
    this.boss = b;
    this.enemies.push(b);
    this.banner(T('boss_encounter'), '#ff9a3a', 2.4, 58);
    Sound.playMusic('boss');
    Sound.play('roar');
    this.shake(6, 1);
  },

  onEnemyKilled(e) {
    this.score += e.def.score || 100;
    if (e.boss) { this.slowT = 1.4; this.hitstop = 0.2; this.shake(16, 1.2); this.white = 0.6; return; }
    const drops = e.def.drops;
    if (drops) for (const d of drops) this.pickups.push(new Pickup(e.x, e.y, d, 40));
    else {
      const r = Math.random();
      if (r < 0.07) this.pickups.push(new Pickup(e.x, e.y, 'heart', 40));
      else if (r < 0.1) this.pickups.push(new Pickup(e.x, e.y, 'energy', 40));
      else if (r < 0.36) this.pickups.push(new Pickup(e.x, e.y, 'coin', 40));
    }
  },

  onBossDefeated(b) {
    this.boss = null;
    if (b.final) {
      for (const e of this.enemies) if (!e.dead && e !== b) e.die(0, 0);
      for (const pr of this.projectiles) pr.dead = true;
      this.player.state = 'victory';
      this.player.setAnim('jump', 1, false, JUMP_F[2]);
      setTimeout(() => {
        if (this.stage === LEVELS.length - 1) this.toVictory();
        else this.toStageClear();
      }, 1400);
      Sound.stopMusic();
      Sound.playMusic('clear');
      this.banner(T('stage_clear'), '#ffe066', 2.5, 50);
    } else {
      this.unlock();
      Sound.playMusic(this.level.music);
    }
  },

  onPlayerHit(e, dmg, heavy) {
    this.hitstop = heavy ? 0.085 : 0.045;
    Sound.play(heavy ? 'heavyhit' : 'hit');
    if (heavy) this.shake(6, 0.15);
    const fire = this.player.fireTime > 0;
    Particles.spark(e.x, e.y, e.z + e.h * 0.55, fire ? '#ffa040' : '#bfe8ff', heavy ? 16 : 9, heavy ? 480 : 360);
    this.combo++; this.comboT = 1.6;
    this.score += 10 * Math.min(10, this.combo);
  },

  powerBlast(p) {
    this.white = 0.8;
    this.shake(16, 0.7);
    Sound.play('explode');
    Particles.ring(p.x, p.y, 10, 'rgba(210,120,255,1)', 520);
    Particles.ring(p.x, p.y, 10, 'rgba(255,255,255,0.9)', 320);
    for (const e of this.enemies) {
      if (e.dead || e.state === 'dormant' || !e.hittable()) continue;
      if (e.x > this.camX - 40 && e.x < this.camX + W + 40) {
        e.takeHit(e.boss ? 70 : 45, sign(e.x - p.x), 420, true, 'power');
      }
    }
    for (const pr of this.projectiles) if (pr.owner === 'enemy') pr.dead = true;
    p.suitTime = 10;
  },

  collect(it) {
    const p = this.player;
    switch (it.type) {
      case 'coin': this.score += 100; Sound.play('coin'); Particles.text(it.x, it.y, 60, '+100', '#ffd23a', 14); break;
      case 'gem': this.score += 500; Sound.play('pickup'); Particles.text(it.x, it.y, 60, '+500', '#40e0ff', 16); break;
      case 'heart': {
        const before = p.hp; p.hp = Math.min(p.maxHp, p.hp + 30);
        Sound.play('pickup'); Particles.text(it.x, it.y, 80, T('hp_up', p.hp - before), '#ff6680', 16);
        if (p.hp === before) this.score += 300;
        break;
      }
      case 'fire': p.fireTime = 25; Sound.play('powerup'); this.banner(T('atk_up'), '#ff9a3a', 1.4, 48); this.white = 0.25; break;
      case 'energy': p.energy = Math.min(100, p.energy + 50); Sound.play('powerup'); break;
      case 'life': this.lives++; Sound.play('powerup'); Particles.text(it.x, it.y, 80, '1UP', '#8aff8a', 20); break;
      default: break;
    }
  },

  toStageClear() {
    const p = this.player;
    const hpB = p.hp * 30, tB = Math.max(0, Math.round(300 - this.stageTime)) * 20;
    this.tally = { score: this.score, hp: hpB, time: tB, shown: 0 };
    this.score += hpB + tB;
    this.maxStage = Math.max(this.maxStage, Math.min(LEVELS.length, this.stage + 2));
    saveNum('ascent_stage', this.maxStage);
    this.saveHi();
    this.setState('clear');
  },

  toVictory() {
    const p = this.player;
    this.score += p.hp * 30 + Math.max(0, Math.round(300 - this.stageTime)) * 20;
    this.newRecord = this.score > this.hiScore;
    this.saveHi();
    this.fireworks = [];
    this.setState('victory');
    Sound.playMusic('victory');
  },

  saveHi() {
    if (this.score > this.hiScore) { this.hiScore = this.score; saveNum('ascent_hiscore', this.hiScore); }
  },

  respawnOrEnd() {
    if (this.lives > 0) {
      this.lives--;
      const p = this.player;
      p.hp = p.maxHp; p.state = 'idle'; p.stateT = 0; p.z = 0; p.vz = 0; p.vx = 0;
      p.invuln = 2.5; p.x = this.camX + 300; p.y = 590; p.webbed = 0; p.slow = 0;
      p.setAnim('idle', 6, true, null, true);
      for (const pr of this.projectiles) pr.dead = true;
      Particles.ring(p.x, p.y, 5, 'rgba(255,255,255,0.9)', 200);
      Sound.play('powerup');
    } else {
      this.saveHi();
      this.setState('gameover');
      Sound.playMusic('gameover');
    }
  },

  // ---------- update ----------
  update(dt) {
    this.t += dt; this.stateT += dt;
    this.fade += (this.fadeTarget - this.fade) * Math.min(1, dt * 6);
    this.white = Math.max(0, this.white - dt * 2);
    const taps = Input.consumeTaps();
    switch (this.state) {
      case 'loading': break;
      case 'title': this.updateTitle(dt, taps); break;
      case 'controls': if (Input.hit('back') || Input.hit('pause') || Input.confirmHit() || Input.hit('jump') || taps.length) { Sound.play('menu'); this.setState('title'); } break;
      case 'intro':
        if (this.stateT > 2.4 || (this.stateT > 0.6 && (Input.confirmHit() || taps.length))) { this.buildStage(); this.setState('play'); }
        break;
      case 'play': this.updatePlay(dt, taps); break;
      case 'pause': this.updatePause(dt, taps); break;
      case 'clear': this.updateClear(dt, taps); break;
      case 'gameover': this.updateGameOver(dt, taps); break;
      case 'victory': this.updateVictory(dt, taps); break;
      default: break;
    }
  },

  titleItems() {
    const items = [];
    if (this.maxStage > 1) items.push({ id: 'continue', label: T('menu_continue', this.maxStage) });
    items.push({ id: 'start', label: T('menu_start') });
    items.push({ id: 'lang', label: T('menu_lang') });
    items.push({ id: 'sound', label: T('menu_sound', Sound.enabled ? T('on') : T('off')) });
    items.push({ id: 'controls', label: T('menu_controls') });
    if (document.fullscreenEnabled || document.webkitFullscreenEnabled) items.push({ id: 'fullscreen', label: T('menu_fullscreen') });
    return items;
  },

  menuNav(items, taps, layout) {
    if (Input.hit('up')) { this.menuSel = (this.menuSel + items.length - 1) % items.length; Sound.play('menu'); }
    if (Input.hit('down')) { this.menuSel = (this.menuSel + 1) % items.length; Sound.play('menu'); }
    this.menuSel = clamp(this.menuSel, 0, items.length - 1);
    for (const tp of taps) {
      for (let i = 0; i < items.length; i++) {
        const r = layout(i);
        if (tp.x > r.x && tp.x < r.x + r.w && tp.y > r.y && tp.y < r.y + r.h) { this.menuSel = i; return items[i].id; }
      }
    }
    if (Input.confirmHit()) return items[this.menuSel].id;
    if ((Input.hit('left') || Input.hit('right')) && ['lang', 'sound'].includes(items[this.menuSel].id)) return items[this.menuSel].id;
    return null;
  },

  titleLayout(n) { return (i) => ({ x: 390, y: 486 + i * 36 - (n > 5 ? 14 : 0), w: 500, h: 32 }); },

  updateTitle(dt, taps) {
    if (this.stateT < 0.3) return;
    const items = this.titleItems();
    const act = this.menuNav(items, taps, this.titleLayout(items.length));
    if (!act) return;
    Sound.unlock();
    switch (act) {
      case 'start': this.newGame(0); break;
      case 'continue': this.newGame(this.maxStage - 1); break;
      case 'lang': I18n.toggle(); Sound.play('menu'); break;
      case 'sound': Sound.toggle(); Sound.play('menu'); break;
      case 'controls': Sound.play('select'); this.setState('controls'); break;
      case 'fullscreen': this.toggleFullscreen(); break;
      default: break;
    }
  },

  toggleFullscreen() {
    const d = document, el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) {
      const pr = req.call(el);
      if (pr && pr.then) pr.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* ignore */ } }).catch(() => {});
    }
  },

  updatePlay(dt, taps) {
    if (Input.hit('pause') || Input.hit('back')) { this.setState('pause'); return; }
    if (this.hitstop > 0) { this.hitstop -= dt; return; }
    if (this.slowT > 0) { this.slowT -= dt; dt *= 0.35; }
    const p = this.player;
    this.stageTime += dt;
    this.world.update(dt);
    p.update(dt, this);
    if (p.state === 'dead' && p.stateT > 1.8) { this.respawnOrEnd(); if (this.state !== 'play') return; }
    for (const e of this.enemies) {
      const near = e.x > this.camX - 600 && e.x < this.camX + W + 600;
      if (near || !e.dead) { if (near || e.state !== 'dormant') e.update(dt, this); }
    }
    this.enemies = this.enemies.filter((e) => !e.remove);
    for (const pr of this.projectiles) pr.update(dt, this);
    this.projectiles = this.projectiles.filter((x) => !x.dead);
    for (const it of this.pickups) it.update(dt, this);
    this.pickups = this.pickups.filter((x) => !x.dead);
    for (const c of this.chests) c.update(dt);
    for (const s of this.spikes) s.update(dt, this);
    for (const l of this.lava) l.update(dt, this);
    for (const h of this.hazards) h.update(dt, this);
    this.hazards = this.hazards.filter((h) => !h.dead);
    Particles.update(dt);
    Particles.updateAmbient(dt, this.world.theme.ambient);
    this.updateSections(dt);
    // camera
    if (this.locked && this.lockX !== null) {
      this.camX += (this.lockX - this.camX) * Math.min(1, dt * 4);
    } else {
      const target = clamp(p.x - 540, 0, this.level.length - W);
      if (target > this.camX) this.camX += (target - this.camX) * Math.min(1, dt * 6);
    }
    this.shakeT = Math.max(0, this.shakeT - dt);
    if (this.shakeT <= 0) this.shakeAmp = 0;
    this.comboT = Math.max(0, this.comboT - dt);
    if (this.comboT <= 0) this.combo = 0;
    this.goT = Math.max(0, this.goT - dt);
    for (const b of this.banners) b.t += dt;
    this.banners = this.banners.filter((b) => b.t < b.time);
    if (p.energy >= 100 && !this.readyShown) { this.readyShown = true; this.banner(T('power_ready'), '#d68bff', 1.2, 36); Sound.play('powerup'); }
    if (p.energy < 100) this.readyShown = false;
  },

  pauseItems() {
    return [
      { id: 'resume', label: T('resume') },
      { id: 'sound', label: T('menu_sound', Sound.enabled ? T('on') : T('off')) },
      { id: 'lang', label: T('menu_lang') },
      { id: 'quit', label: T('quit') },
    ];
  },
  pauseLayout() { return (i) => ({ x: 390, y: 300 + i * 52, w: 500, h: 44 }); },

  updatePause(dt, taps) {
    if (this.stateT > 0.15 && (Input.hit('pause') || Input.hit('back'))) { this.state = 'play'; return; }
    const act = this.menuNav(this.pauseItems(), taps, this.pauseLayout());
    if (act === 'resume') this.state = 'play';
    else if (act === 'sound') Sound.toggle();
    else if (act === 'lang') I18n.toggle();
    else if (act === 'quit') { this.saveHi(); this.setState('title'); }
  },

  updateClear(dt, taps) {
    const tl = this.tally;
    tl.shown = Math.min(1, this.stateT / 2);
    if (this.stateT > 1.2 && (Input.confirmHit() || taps.length)) {
      this.carryEnergy = true;
      this.startStage(this.stage + 1);
    }
  },

  updateGameOver(dt, taps) {
    if (this.stateT < 1) return;
    const items = [{ id: 'retry', label: T('retry') }, { id: 'quit', label: T('quit') }];
    const act = this.menuNav(items, taps, (i) => ({ x: 390, y: 420 + i * 56, w: 500, h: 46 }));
    if (act === 'retry') { this.score = this.stageStartScore; this.lives = 3; this.startStage(this.stage); }
    else if (act === 'quit') this.setState('title');
  },

  updateVictory(dt, taps) {
    if (Math.random() < dt * 2.5) {
      const colors = ['#ff4fd8', '#ffd23a', '#4ff0ff', '#7dff6a', '#ff6a3a', '#b48cff'];
      this.fireworks.push({ x: rand(150, W - 150), y: H, ty: rand(90, 320), c: colors[Math.floor(Math.random() * colors.length)], t: 0, burst: null });
    }
    for (const f of this.fireworks) {
      f.t += dt;
      if (!f.burst) {
        f.y -= 700 * dt;
        if (f.y <= f.ty) {
          f.burst = [];
          for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, s = rand(120, 260); f.burst.push({ x: f.x, y: f.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s }); }
          f.bt = 0;
          Sound.play('explode');
        }
      } else {
        f.bt += dt;
        for (const b of f.burst) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 120 * dt; b.vx *= 0.98; b.vy *= 0.98; }
      }
    }
    this.fireworks = this.fireworks.filter((f) => !f.burst || f.bt < 1.6);
    if (this.stateT > 3 && (Input.confirmHit() || taps.length)) {
      this.maxStage = 1; saveNum('ascent_stage', 1);
      this.setState('title');
    }
  },

  // ---------- render ----------
  render() {
    ctx.imageSmoothingEnabled = true;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    switch (this.state) {
      case 'loading': this.drawLoading(); break;
      case 'title': this.drawTitle(); break;
      case 'controls': this.drawTitle(true); this.drawControls(); break;
      case 'intro': this.drawIntro(); break;
      case 'play': case 'pause': this.drawPlay(); if (this.state === 'pause') this.drawPause(); break;
      case 'clear': this.drawPlay(true); this.drawClear(); break;
      case 'gameover': this.drawPlay(true); this.drawGameOver(); break;
      case 'victory': this.drawVictory(); break;
      default: break;
    }
    if (this.white > 0) { ctx.fillStyle = `rgba(255,255,255,${this.white})`; ctx.fillRect(0, 0, W, H); }
    ctx.drawImage(this.overlay, 0, 0);
    if (this.fade > 0.01) { ctx.fillStyle = `rgba(0,0,0,${this.fade})`; ctx.fillRect(0, 0, W, H); }
  },

  drawLoading() {
    const k = Assets.total ? Assets.loaded / Assets.total : 0;
    txt(ctx, T('loading'), W / 2, H / 2 - 40, 20, '#e9d7ff', 'center');
    ctx.strokeStyle = '#8a6aff'; ctx.lineWidth = 3;
    ctx.strokeRect(W / 2 - 200, H / 2, 400, 24);
    ctx.fillStyle = '#c04dff';
    ctx.fillRect(W / 2 - 196, H / 2 + 4, 392 * k, 16);
  },

  drawTitle(dim) {
    const img = Assets.ui.title;
    const zoom = 1 + Math.sin(this.t * 0.2) * 0.01;
    if (img) ctx.drawImage(img, W / 2 - W * zoom / 2, H / 2 - H * zoom / 2, W * zoom, H * zoom);
    // lightning flash
    const lt = this.t % 5.3;
    if (lt < 0.12 || (lt > 0.2 && lt < 0.26)) { ctx.fillStyle = 'rgba(200,240,255,0.18)'; ctx.fillRect(0, 0, W, H); }
    // embers
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) {
      const x = (hash(i) * W + this.t * 12 * (0.5 + hash(i + 9))) % W;
      const y = H - ((this.t * 30 * (0.4 + hash(i + 3)) + hash(i + 5) * H) % H);
      ctx.fillStyle = i % 2 ? 'rgba(255,140,60,0.6)' : 'rgba(200,120,255,0.6)';
      ctx.fillRect(x, y, 3, 3);
    }
    ctx.restore();
    // cover the baked-in prompt and score with our menu panel
    const g = ctx.createLinearGradient(0, 430, 0, H);
    g.addColorStop(0, 'rgba(8,5,18,0)'); g.addColorStop(0.15, 'rgba(8,5,18,1)'); g.addColorStop(1, 'rgba(8,5,18,1)');
    ctx.fillStyle = g; ctx.fillRect(0, 430, W, H - 430);
    ctx.strokeStyle = 'rgba(190,120,255,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(300, 478); ctx.lineTo(980, 478); ctx.stroke();
    if (dim) return;
    const items = this.titleItems();
    const lay = this.titleLayout(items.length);
    items.forEach((it, i) => {
      const r = lay(i), sel = i === this.menuSel;
      const size = fitText(ctx, it.label, 470, 18);
      if (sel) {
        const blink = Math.sin(this.t * 8) > 0;
        txt(ctx, '▶', r.x + 10 + (blink ? 4 : 0), r.y + 7, 18, '#ffd23a');
        txt(ctx, '◀', r.x + r.w - 28 - (blink ? 4 : 0), r.y + 7, 18, '#ffd23a');
      }
      txt(ctx, it.label, W / 2, r.y + 8, size, sel ? '#ffd23a' : '#cfc3e6', 'center');
    });
    txt(ctx, T('hiscore', String(this.hiScore).padStart(6, '0')), W - 24, H - 26, 12, '#e9d7ff', 'right');
    txt(ctx, 'v1.0', 24, H - 26, 10, '#7a6a9a');
  },

  drawControls() {
    ctx.fillStyle = 'rgba(6,4,14,0.88)'; ctx.fillRect(0, 0, W, H);
    bigText(ctx, T('controls_title'), W / 2, 90, 40, '#7ff6ff', '#e06cff');
    const rows = [['c_move', 'c_keys_move'], ['c_attack', 'c_keys_attack'], ['c_jump', 'c_keys_jump'], ['c_special', 'c_keys_special'], ['c_pause', 'c_keys_pause']];
    rows.forEach(([a, b], i) => {
      txt(ctx, T(a), 300, 170 + i * 50, 18, '#ffd23a');
      txt(ctx, T(b), 620, 170 + i * 50, 18, '#ffffff');
    });
    txt(ctx, T('c_pad'), W / 2, 440, 14, '#cfc3e6', 'center');
    txt(ctx, T('c_touch'), W / 2, 475, 14, '#cfc3e6', 'center');
    const s = fitText(ctx, T('c_tips'), 1180, 13);
    txt(ctx, T('c_tips'), W / 2, 530, s, '#d68bff', 'center');
    if (Math.sin(this.t * 5) > -0.3) txt(ctx, '◀ ' + T('back'), W / 2, 620, 18, '#ffd23a', 'center');
  },

  drawIntro() {
    ctx.fillStyle = '#07050d'; ctx.fillRect(0, 0, W, H);
    const L = this.level;
    const k = Math.min(1, this.stateT * 2);
    bigText(ctx, T('stage', this.stage + 1), W / 2, H / 2 - 60, 56 * k + 1, '#7ff6ff', '#e06cff');
    const nm = T(L.nameKey);
    txt(ctx, nm, W / 2, H / 2 + 20, 28, '#ffd23a', 'center');
    // hero portrait running across
    const x = -100 + (this.stateT / 2.4) * (W + 200);
    const runA = Assets.anim('hero', 'run');
    if (runA) drawSprite(ctx, 'hero', runA[Math.floor(this.t * 13) % runA.length], x, H - 90, { scale: 0.8 });
    txt(ctx, T('lives', this.lives), W / 2, H / 2 + 90, 16, '#ffffff', 'center');
  },

  drawPlay(frozen) {
    const p = this.player, w = this.world;
    let sx = 0, sy = 0;
    if (this.shakeAmp > 0) { sx = rand(-1, 1) * this.shakeAmp; sy = rand(-1, 1) * this.shakeAmp; }
    ctx.save();
    ctx.translate(sx, sy);
    const camX = Math.round(this.camX);
    w.drawBack(ctx, camX);
    for (const l of this.lava) l.draw(ctx, camX, w.time);
    for (const s of this.spikes) s.draw(ctx, camX);
    w.grade(ctx);
    for (const h of this.hazards) if (h.kind !== 'fire' || h.t < h.delay) h.draw(ctx, camX, w.time);
    // shadows then y-sorted actors
    const actors = [p, ...this.enemies, ...this.chests].filter((a) => a.x > camX - 400 && a.x < camX + W + 400);
    for (const a of actors) if (a.drawShadow) a.drawShadow(ctx, camX);
    const list = actors.concat(this.pickups, this.projectiles);
    list.sort((a, b) => a.y - b.y);
    for (const a of list) a.draw(ctx, camX);
    for (const h of this.hazards) if (h.kind === 'fire' && h.t >= h.delay) h.draw(ctx, camX, w.time);
    Particles.draw(ctx, camX);
    w.drawFront(ctx);
    Particles.drawAmbient(ctx, w.theme.ambient, camX);
    ctx.restore();
    this.drawHUD();
    for (const b of this.banners) {
      const k = b.t < 0.2 ? b.t / 0.2 : b.t > b.time - 0.3 ? (b.time - b.t) / 0.3 : 1;
      ctx.globalAlpha = clamp(k, 0, 1);
      const size = fitText(ctx, b.text, 1100, b.size);
      bigText(ctx, b.text, W / 2, 250, size * (0.8 + 0.2 * clamp(k, 0, 1)), '#fff4b0', b.color, '#1a0820');
      ctx.globalAlpha = 1;
    }
    if (this.goT > 0 && !this.locked && Math.floor(this.goT * 3) % 2 === 0) {
      bigText(ctx, T('go') + ' ▶', W - 200, 300, 40, '#fff4b0', '#ffd23a', '#1a0820');
    }
    if (!frozen && Input.touchActive && this.state === 'play') this.drawTouch();
  },

  drawHUD() {
    const p = this.player;
    // portrait
    ctx.fillStyle = 'rgba(10,6,20,0.8)'; ctx.fillRect(16, 14, 76, 76);
    ctx.strokeStyle = '#9a86c8'; ctx.lineWidth = 3; ctx.strokeRect(16, 14, 76, 76);
    const s = Assets.sprites.hero;
    if (s && s.img) {
      const f = s.data.frames[s.data.anims.idle[0]];
      ctx.save(); ctx.beginPath(); ctx.rect(19, 17, 70, 70); ctx.clip();
      ctx.drawImage(p.suitTime > 0 ? s.tint : s.img, f[0] + f[2] * 0.12, f[1], f[2] * 0.76, f[2] * 0.76, 19, 17, 70, 70);
      ctx.restore();
    }
    txt(ctx, T('hero'), 104, 14, 12, '#ffffff');
    // HP bar
    this.bar(104, 32, 250, 16, p.hp / p.maxHp, '#ff3b4a', '#8a0d1c');
    txt(ctx, `${T('hp')} ${Math.ceil(p.hp)}/${p.maxHp}`, 110, 35, 10, '#fff', 'left', false);
    // power bar
    const full = p.energy >= 100;
    const pc = full ? (Math.sin(this.t * 10) > 0 ? '#e07bff' : '#ffffff') : '#5fe05a';
    this.bar(104, 54, 250, 12, p.energy / 100, pc, '#1d5a1a');
    txt(ctx, T('power'), 110, 55, 9, '#fff', 'left', false);
    txt(ctx, T('level', String(this.stage + 1).padStart(2, '0')), 104, 74, 12, '#e9d7ff');
    txt(ctx, T('lives', this.lives), 54, 96, 12, '#ffffff', 'center');
    // power-ups
    let ix = 16;
    if (p.fireTime > 0) {
      this.iconBox(ix, 118, ICONS.fire, Math.ceil(p.fireTime), '#ff9a3a');
      txt(ctx, T('atk_up'), ix + 60, 130, 12, '#ff9a3a');
      ix += 160;
    } else {
      this.iconBox(ix, 118, ICONS.sword, null, '#4ab8ff');
      ix += 60;
    }
    if (p.suitTime > 0) this.iconBox(ix, 118, ICONS.bolt, Math.ceil(p.suitTime), '#d68bff');
    // scores
    txt(ctx, T('score', String(this.score).padStart(6, '0')), 24, H - 30, 14, '#ffffff');
    txt(ctx, T('hiscore', String(Math.max(this.hiScore, this.score)).padStart(6, '0')), W - 24, H - 30, 14, '#ffffff', 'right');
    // boss bar
    const b = this.boss;
    if (b) {
      const right = Input.touchActive ? W - 90 : W - 24;
      const bw = 440;
      const label = T('boss', T(b.def.nameKey)) + ' - HP';
      txt(ctx, label, right, 16, fitText(ctx, label, bw, 12), '#ffffff', 'right');
      this.bar(right - bw, 36, bw, 18, Math.max(0, b.hp) / b.maxHp, b.enraged ? '#ff2a5a' : '#e0203a', '#4a0a14', true);
    }
    // combo
    if (this.combo >= 3) {
      const k = Math.min(1, this.comboT);
      ctx.globalAlpha = k;
      bigText(ctx, String(this.combo), W - 120, 150, 44, '#fff4b0', '#ffd23a', '#2a0b10');
      txt(ctx, T('combo', '').trim(), W - 120, 180, 12, '#ffd23a', 'center');
      ctx.globalAlpha = 1;
    }
  },

  bar(x, y, w, h, k, c1, c2, segments) {
    ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    ctx.fillStyle = c2; ctx.fillRect(x, y, w, h);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, c1); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.fillRect(x, y, w * clamp(k, 0, 1), h);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x, y + h - 3, w * clamp(k, 0, 1), 3);
    if (segments) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; for (let i = 1; i < 20; i++) ctx.fillRect(x + w * i / 20, y, 2, h); }
    ctx.strokeStyle = '#c9b8f0'; ctx.lineWidth = 2; ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
  },

  iconBox(x, y, icon, num, color) {
    ctx.fillStyle = 'rgba(10,6,20,0.8)'; ctx.fillRect(x, y, 52, 52);
    ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.strokeRect(x, y, 52, 52);
    if (icon) ctx.drawImage(icon, x + 26 - icon.width / 2, y + 26 - icon.height / 2);
    if (num !== null && num !== undefined) txt(ctx, String(num), x + 50, y + 38, 12, '#fff', 'right');
  },

  drawTouch() {
    const L = Input.layout;
    ctx.save();
    const btn = (b, label, color, on) => {
      ctx.globalAlpha = on ? 0.55 : 0.32;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.95;
      txt(ctx, label, b.x, b.y - 7, label.length > 3 ? 11 : 14, '#ffffff', 'center');
    };
    btn(L.attack, T('btn_atk'), '#c0304a', Input.down('attack'));
    btn(L.jump, T('btn_jump'), '#3070c0', Input.down('jump'));
    const full = this.player && this.player.energy >= 100;
    btn(L.special, T('btn_pwr'), full ? '#c04dff' : '#4a3a5a', Input.down('special'));
    // pause
    ctx.globalAlpha = 0.6; ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(L.pause.x, L.pause.y, L.pause.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(L.pause.x - 9, L.pause.y - 11, 6, 22); ctx.fillRect(L.pause.x + 3, L.pause.y - 11, 6, 22);
    // stick
    const st = Input.stick;
    const ox = st ? st.ox : 170, oy = st ? st.oy : 580;
    ctx.globalAlpha = st ? 0.4 : 0.2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ox, oy, Input.stickRadius, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.6;
    let kx = ox, ky = oy;
    if (st) {
      const dx = st.x - st.ox, dy = st.y - st.oy, d = Math.hypot(dx, dy), m = Math.min(d, Input.stickRadius);
      if (d > 0) { kx = ox + dx / d * m; ky = oy + dy / d * m; }
    }
    ctx.beginPath(); ctx.arc(kx, ky, 34, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },

  drawPause() {
    ctx.fillStyle = 'rgba(6,4,14,0.72)'; ctx.fillRect(0, 0, W, H);
    bigText(ctx, T('paused'), W / 2, 200, 56, '#7ff6ff', '#e06cff');
    const items = this.pauseItems(), lay = this.pauseLayout();
    items.forEach((it, i) => {
      const r = lay(i), sel = i === this.menuSel;
      if (sel) { ctx.fillStyle = 'rgba(255,210,58,0.15)'; ctx.fillRect(r.x, r.y, r.w, r.h); }
      txt(ctx, it.label, W / 2, r.y + 13, fitText(ctx, it.label, 480, 18), sel ? '#ffd23a' : '#cfc3e6', 'center');
    });
  },

  drawClear() {
    ctx.fillStyle = 'rgba(6,4,14,0.78)'; ctx.fillRect(0, 0, W, H);
    bigText(ctx, T('stage_clear'), W / 2, 150, fitText(ctx, T('stage_clear'), 1100, 56), '#fff4b0', '#ffd23a', '#2a0b10');
    const tl = this.tally, k = tl.shown;
    const rows = [[T('score', ''), tl.score], [T('bonus_hp'), Math.round(tl.hp * k)], [T('bonus_time'), Math.round(tl.time * k)], [T('total'), Math.round(tl.score + (tl.hp + tl.time) * k)]];
    rows.forEach(([a, v], i) => {
      const y = 270 + i * 60;
      txt(ctx, a.replace(':', '').trim(), 330, y, 20, i === 3 ? '#ffd23a' : '#cfc3e6');
      txt(ctx, String(v).padStart(7, '0'), 950, y, 20, i === 3 ? '#ffd23a' : '#ffffff', 'right');
    });
    if (this.stateT > 1.2 && Math.sin(this.t * 6) > -0.2) txt(ctx, Input.touchActive ? T('tap_any') : T('press_any'), W / 2, 560, 16, '#ffffff', 'center');
  },

  drawGameOver() {
    ctx.fillStyle = `rgba(20,0,6,${Math.min(0.8, this.stateT)})`; ctx.fillRect(0, 0, W, H);
    bigText(ctx, T('gameover'), W / 2, 250, fitText(ctx, T('gameover'), 1100, 64), '#ffb0b0', '#ff2a4a', '#1a0006');
    if (this.stateT < 1) return;
    const items = [T('retry'), T('quit')];
    items.forEach((s, i) => {
      const sel = i === this.menuSel, y = 420 + i * 56;
      if (sel) { ctx.fillStyle = 'rgba(255,210,58,0.15)'; ctx.fillRect(390, y, 500, 46); }
      txt(ctx, s, W / 2, y + 14, 18, sel ? '#ffd23a' : '#cfc3e6', 'center');
    });
  },

  drawVictory() {
    // background: final stage arena, darkened
    if (this.world) {
      ctx.save();
      this.world.drawBack(ctx, Math.round(this.camX));
      this.world.grade(ctx);
      ctx.restore();
    }
    ctx.fillStyle = 'rgba(8,4,20,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const f of this.fireworks) {
      ctx.fillStyle = f.c;
      if (!f.burst) { ctx.fillRect(f.x - 2, f.y - 2, 4, 10); continue; }
      ctx.globalAlpha = Math.max(0, 1 - f.bt / 1.6);
      for (const b of f.burst) ctx.fillRect(b.x - 2, b.y - 2, 4, 4);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // confetti
    for (let i = 0; i < 60; i++) {
      const x = (hash(i) * W + Math.sin(this.t + i) * 30) % W;
      const y = (hash(i + 99) * H + this.t * (60 + hash(i + 7) * 80)) % H;
      ctx.fillStyle = ['#ff4fd8', '#ffd23a', '#4ff0ff', '#7dff6a'][i % 4];
      ctx.fillRect(x, y, 6, 10);
    }
    const k = Math.min(1, this.stateT * 1.5);
    bigText(ctx, T('victory'), W / 2, 160, 84 * k + 1, '#fff4b0', '#ffb020', '#3a1404');
    txt(ctx, T('all_cleared'), W / 2, 230, 20, '#ffe080', 'center');
    const jump = Assets.anim('hero', 'jump');
    if (jump) drawSprite(ctx, 'hero', jump[2], W / 2, 520 + Math.sin(this.t * 4) * 10, { scale: 1 });
    txt(ctx, T('final_score'), W / 2, 560, 18, '#ffffff', 'center');
    bigText(ctx, String(this.score).padStart(6, '0'), W / 2, 610, 40, '#fff4b0', '#ffd23a', '#3a1404');
    if (this.newRecord && Math.sin(this.t * 8) > 0) txt(ctx, T('new_record'), W / 2, 650, 16, '#7dff6a', 'center');
    if (this.stateT > 3 && Math.sin(this.t * 5) > -0.2) txt(ctx, Input.touchActive ? T('tap_any') : T('press_any'), W / 2, 680, 12, '#cfc3e6', 'center');
  },
};

Game.init();
