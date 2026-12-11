'use strict';
// Base actor, player, projectiles, pickups and chests.

class Actor {
  constructor(x, y) {
    this.x = x; this.y = y; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.dir = 1; this.scale = 1;
    this.sprite = null; this.anim = null; this.frames = null; this.frame = 0; this.animT = 0; this.fps = 10; this.loop = true; this.animDone = false;
    this.flash = 0; this.alpha = 1; this.dead = false; this.remove = false;
    this.w = 60; this.h = 150; this.depth = 20; this.shadow = 40;
  }
  // frames: optional custom frame list (indices into the anim)
  setAnim(name, fps = 10, loop = true, frames = null, force = false) {
    if (!force && this.anim === name && this.frames === frames) return;
    this.anim = name; this.fps = fps; this.loop = loop; this.frames = frames;
    this.frame = 0; this.animT = 0; this.animDone = false;
  }
  animList() {
    const list = Assets.anim(this.sprite, this.anim) || [0];
    return this.frames ? this.frames.map((i) => list[Math.min(i, list.length - 1)]) : list;
  }
  updateAnim(dt) {
    const n = this.animList().length;
    this.animT += dt;
    const step = 1 / this.fps;
    while (this.animT >= step) {
      this.animT -= step;
      this.frame++;
      if (this.frame >= n) {
        if (this.loop) this.frame = 0;
        else { this.frame = n - 1; this.animDone = true; }
      }
    }
  }
  get frameIndex() { const l = this.animList(); return l[Math.min(this.frame, l.length - 1)]; }
  drawShadow(ctx, camX) {
    const sx = this.x - camX;
    const k = Math.max(0.35, 1 - this.z / 300);
    ctx.fillStyle = `rgba(0,0,0,${0.38 * k * this.alpha})`;
    ctx.beginPath();
    ctx.ellipse(sx, this.y, this.shadow * k, this.shadow * 0.28 * k, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  draw(ctx, camX) {
    drawSprite(ctx, this.sprite, this.frameIndex, this.x - camX, this.y - this.z, {
      flip: this.dir < 0, scale: this.scale, alpha: this.alpha, flash: this.flash,
    });
  }
  // world-space overlap of an attack box with this actor's body
  overlaps(box) {
    return box.x1 > this.x - this.w / 2 && box.x0 < this.x + this.w / 2 &&
      Math.abs(box.y - this.y) < box.depth + this.depth &&
      box.z1 > this.z && box.z0 < this.z + this.h;
  }
}

// ---------------- player ----------------
const SUIT_IDLE = [3, 4, 5];
const JUMP_F = [[0], [1], [2], [3], [4]];
const COMBO = [
  { frames: [0, 1, 2, 4], fps: 22, active: [1, 2], dmg: 10, knock: 140, reach: 150 },
  { frames: [5, 3, 4], fps: 20, active: [1], dmg: 11, knock: 160, reach: 175 },
  { frames: [0, 1, 2, 3, 4, 5], fps: 18, active: [2, 3], dmg: 20, knock: 380, reach: 190, heavy: true },
];

class Player extends Actor {
  constructor(x, y) {
    super(x, y);
    this.sprite = 'hero';
    this.w = 56; this.h = 150; this.depth = 18; this.shadow = 42;
    this.maxHp = 100; this.hp = 100;
    this.energy = 0; this.fireTime = 0; this.suitTime = 0;
    this.invuln = 0; this.state = 'idle'; this.stateT = 0;
    this.combo = 0; this.comboWindow = 0; this.queued = false; this.hitSet = new Set();
    this.airAttacked = false; this.slow = 0; this.webbed = 0; this.burn = 0;
    this.setAnim('idle', 7);
  }

  get speedMul() {
    let m = this.suitTime > 0 ? 1.25 : 1;
    if (this.slow > 0) m *= 0.55;
    if (this.webbed > 0) m *= 0.25;
    return m;
  }
  get dmgMul() { return (this.fireTime > 0 ? 1.6 : 1) * (this.suitTime > 0 ? 2 : 1); }

  update(dt, game) {
    this.stateT += dt;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.invuln = Math.max(0, this.invuln - dt);
    this.comboWindow = Math.max(0, this.comboWindow - dt);
    this.slow = Math.max(0, this.slow - dt);
    this.webbed = Math.max(0, this.webbed - dt);
    if (this.fireTime > 0) { this.fireTime = Math.max(0, this.fireTime - dt); if (Math.random() < 0.3) Particles.ember(this.x + this.dir * 40, this.y, rand(40, 90)); }
    if (this.suitTime > 0) {
      this.suitTime = Math.max(0, this.suitTime - dt);
      if (Math.random() < 0.5) Particles.add({ x: this.x + rand(-30, 30), y: this.y, z: rand(10, 150), vz: rand(20, 80), life: 0.4, size: rand(2, 5), color: '#d68bff', kind: 'spark' });
    }
    const ix = Input.x, iy = Input.y;
    const spd = 300 * this.speedMul, spdY = 190 * this.speedMul;
    const st = this.state;

    if (st === 'dead') {
      this.updateAnim(dt);
      this.z = Math.max(0, this.z + this.vz * dt); this.vz -= 1800 * dt;
      this.x += this.vx * dt; this.vx *= 0.92;
      return;
    }
    if (st === 'victory') { this.updateAnim(dt); return; }

    if (st === 'power') {
      this.updateAnim(dt);
      if (this.animDone) {
        game.powerBlast(this);
        this.state = 'idle'; this.stateT = 0;
      }
      return;
    }

    if (st === 'hurt' || st === 'down') {
      this.x += this.vx * dt; this.vx *= Math.pow(0.02, dt);
      this.z = Math.max(0, this.z + this.vz * dt); this.vz -= 1800 * dt;
      this.updateAnim(dt);
      if (this.stateT > (st === 'down' ? 0.75 : 0.28) && this.z <= 0) { this.state = 'idle'; this.stateT = 0; }
      this.clampToView(game);
      return;
    }

    // special
    if (Input.hit('special') && this.energy >= 100 && this.z <= 0 && st !== 'attack') {
      this.energy = 0;
      this.state = 'power'; this.stateT = 0;
      this.setAnim('power', 6, false, [0, 1, 2, 1, 2]);
      this.invuln = 1.2;
      Sound.play('power');
      game.banner(T('power_on'), '#d68bff', 1.2);
      game.shake(6, 0.6);
      return;
    }

    if (st === 'jump') {
      this.x += this.vx * dt; this.y = clamp(this.y + iy * spdY * 0.6 * dt, FLOOR_TOP + 14, FLOOR_BOTTOM);
      this.vx = lerp(this.vx, ix * spd, dt * 4);
      if (Math.abs(ix) > 0.2 && this.anim !== 'slash') this.dir = sign(ix);
      this.z += this.vz * dt; this.vz -= 1750 * dt;
      if (Input.hit('attack') && !this.airAttacked) {
        this.airAttacked = true;
        this.hitSet.clear();
        this.setAnim('slash', 18, false, [1, 2, 3, 4]);
        this.attackDef = { active: [1, 2], dmg: 12, knock: 220, reach: 165, heavy: false };
        Sound.play(this.fireTime > 0 ? 'fireswing' : 'swing');
      }
      if (this.anim === 'slash') { this.updateAnim(dt); this.checkHits(game); }
      else {
        const f = this.vz > 250 ? 1 : this.vz > -150 ? 2 : 3;
        this.setAnim('jump', 1, false, JUMP_F[f]);
      }
      if (this.z <= 0) {
        this.z = 0; this.vz = 0; this.state = 'idle'; this.stateT = 0;
        this.setAnim('jump', 14, false, JUMP_F[4]); this.landT = 0.08;
        Particles.dust(this.x, this.y, 5);
        Sound.play('land');
      }
      this.clampToView(game);
      return;
    }

    if (st === 'attack') {
      this.updateAnim(dt);
      this.x += this.dir * 70 * dt * (this.frame < 2 ? 1 : 0);
      this.checkHits(game);
      if (Input.hit('attack')) this.queued = true;
      if (this.animDone) {
        if (this.queued && this.combo < 2) { this.startAttack(this.combo + 1); }
        else {
          this.state = 'idle'; this.stateT = 0;
          this.comboWindow = this.combo < 2 ? 0.32 : 0;
        }
      }
      this.clampToView(game);
      return;
    }

    // idle / run
    if (Input.hit('jump')) {
      this.state = 'jump'; this.stateT = 0; this.vz = 640; this.vx = ix * spd; this.airAttacked = false;
      if (this.webbed > 0) this.vz = 380;
      Sound.play('jump');
      Particles.dust(this.x, this.y, 4);
      return;
    }
    if (Input.hit('attack')) {
      this.startAttack(this.comboWindow > 0 ? this.combo + 1 : 0);
      return;
    }
    const moving = Math.abs(ix) > 0.15 || Math.abs(iy) > 0.15;
    this.x += ix * spd * dt;
    this.y = clamp(this.y + iy * spdY * dt, FLOOR_TOP + 14, FLOOR_BOTTOM);
    if (Math.abs(ix) > 0.15) this.dir = sign(ix);
    if (this.landT > 0) { this.landT -= dt; this.updateAnim(dt); }
    else if (moving) {
      this.setAnim('run', 13 * this.speedMul);
      this.updateAnim(dt);
      if (this.frame % 4 === 0 && this.animT < dt) Particles.dust(this.x - this.dir * 10, this.y, 1);
    } else {
      if (this.suitTime > 0) this.setAnim('power', 6, true, SUIT_IDLE);
      else this.setAnim('idle', 6);
      this.updateAnim(dt);
    }
    this.state = moving ? 'run' : 'idle';
    this.clampToView(game);
  }

  clampToView(game) {
    this.x = clamp(this.x, game.camX + 40, Math.min(game.camX + W - 40, game.world.length - 40));
  }

  startAttack(step) {
    step = step % 3;
    this.combo = step;
    this.state = 'attack'; this.stateT = 0;
    this.queued = false;
    this.hitSet.clear();
    const c = COMBO[step];
    this.attackDef = c;
    const fire = this.fireTime > 0;
    this.setAnim(fire ? 'fire' : 'slash', c.fps * (this.suitTime > 0 ? 1.2 : 1), false, c.frames, true);
    if (Math.abs(Input.x) > 0.3) this.dir = sign(Input.x);
    Sound.play(fire ? 'fireswing' : 'swing');
  }

  attackBox() {
    const c = this.attackDef;
    const reach = c.reach * (this.fireTime > 0 ? 1.12 : 1);
    const x0 = this.dir > 0 ? this.x - 20 : this.x - reach;
    const x1 = this.dir > 0 ? this.x + reach : this.x + 20;
    return { x0, x1, y: this.y, depth: 42, z0: this.z - 10, z1: this.z + 175 };
  }

  checkHits(game) {
    const c = this.attackDef;
    if (!c || !c.active.includes(this.frame)) return;
    const box = this.attackBox();
    const mul = this.dmgMul;
    for (const e of game.enemies) {
      if (e.dead || this.hitSet.has(e) || !e.hittable()) continue;
      if (e.overlaps(box)) {
        this.hitSet.add(e);
        const dmg = Math.round(c.dmg * mul * rand(0.9, 1.1));
        const res = e.takeHit(dmg, this.dir, c.knock, !!c.heavy, this.fireTime > 0 ? 'fire' : 'sword');
        if (res !== 'blocked') {
          this.energy = Math.min(100, this.energy + (this.suitTime > 0 ? 0 : 5));
          game.onPlayerHit(e, dmg, c.heavy);
        }
      }
    }
    for (const ch of game.chests) {
      if (!ch.opened && !this.hitSet.has(ch) && ch.overlaps(box)) { this.hitSet.add(ch); ch.hit(game); }
    }
    for (const p of game.projectiles) {
      if (p.owner === 'enemy' && p.destructible && box.x1 > p.x - p.r && box.x0 < p.x + p.r && Math.abs(p.y - this.y) < 50 && p.z < box.z1) {
        p.dead = true;
        Particles.spark(p.x, p.y, p.z, '#fff', 8, 250);
        game.score += 20;
      }
    }
  }

  takeHit(dmg, dir, knock = 120, heavy = false, kind = 'hit') {
    if (this.state === 'dead' || this.invuln > 0 || this.suitTime > 0 || this.state === 'power' || this.state === 'victory') return false;
    dmg = Math.max(1, Math.round(dmg * (1.2 + Game.stage * 0.08)));
    this.hp = Math.max(0, this.hp - dmg);
    this.flash = 1;
    this.invuln = heavy ? 1 : 0.55;
    Sound.play('hurt');
    Game.shake(heavy ? 10 : 5, 0.2);
    Particles.text(this.x, this.y, 170, '-' + dmg, '#ff5a5a', 18);
    if (kind === 'lava' || kind === 'fire') this.burn = 0.6;
    if (kind === 'ice' || kind === 'freeze') this.slow = Math.max(this.slow, 1.5);
    if (this.hp <= 0) { this.die(dir); return true; }
    if (this.state === 'attack' && !heavy && dmg < 8) return true; // shrug off chip damage mid-swing
    this.state = heavy ? 'down' : 'hurt';
    this.stateT = 0;
    this.vx = (dir || -this.dir) * knock;
    this.vz = heavy ? 380 : (this.z > 0 ? 100 : 0);
    this.setAnim('jump', 10, false, heavy ? [3, 4] : [0]);
    return true;
  }

  die(dir) {
    this.state = 'dead'; this.stateT = 0;
    this.vx = (dir || -this.dir) * 260; this.vz = 420;
    this.setAnim('jump', 6, false, [3, 4]);
    Sound.play('die');
  }

  draw(ctx, camX) {
    if (this.invuln > 0 && this.state !== 'power' && this.suitTime <= 0 && Math.floor(this.invuln * 20) % 2 === 0 && this.state !== 'hurt') return;
    let variant = null;
    if (this.suitTime > 0 && this.anim !== 'power') variant = 'tint';
    else if (this.burn > 0) variant = 'fire';
    const opts = { flip: this.dir < 0, flash: this.flash, variant };
    const sx = this.x - camX, sy = this.y - this.z;
    if (this.state === 'dead' && this.z <= 0) {
      opts.rot = -Math.PI / 2 * Math.min(1, this.stateT * 3) * (this.dir < 0 ? -1 : 1);
    }
    if (this.suitTime > 0 || this.state === 'power') {
      // aura
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(sx, sy - 80, 10, sx, sy - 80, 120);
      g.addColorStop(0, 'rgba(190,80,255,0.45)');
      g.addColorStop(1, 'rgba(190,80,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - 120, sy - 200, 240, 240);
      ctx.restore();
    }
    drawSprite(ctx, 'hero', this.frameIndex, sx, sy, opts);
    if (this.webbed > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(230,240,230,0.8)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(a) * 60, sy - 80 + Math.sin(a) * 70);
        ctx.lineTo(sx - Math.cos(a) * 60, sy - 80 - Math.sin(a) * 70);
        ctx.stroke();
      }
      ctx.beginPath(); ctx.ellipse(sx, sy - 80, 35, 45, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(sx, sy - 80, 58, 70, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    if (this.burn > 0) { this.burn -= 1 / 60; if (Math.random() < 0.5) Particles.ember(this.x, this.y, rand(10, 140)); }
  }
}

// ---------------- projectiles ----------------
class Projectile {
  constructor(o) {
    Object.assign(this, { x: 0, y: 0, z: 80, vx: 0, vy: 0, dmg: 10, r: 18, kind: 'fireball', life: 4, t: 0, owner: 'enemy', homing: 0, destructible: true, heavy: false }, o);
    this.dead = false;
    this.trail = [];
  }
  update(dt, game) {
    this.t += dt;
    if (this.homing && game.player.state !== 'dead') {
      const p = game.player;
      const ang = Math.atan2(p.y - this.y, p.x - this.x);
      const cur = Math.atan2(this.vy, this.vx);
      let d = ang - cur;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const na = cur + clamp(d, -this.homing * dt, this.homing * dt);
      const sp = Math.hypot(this.vx, this.vy);
      this.vx = Math.cos(na) * sp; this.vy = Math.sin(na) * sp;
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.zTarget !== undefined) this.z += (this.zTarget - this.z) * Math.min(1, dt * 2.5);
    this.trail.push([this.x, this.y - this.z]);
    if (this.trail.length > 8) this.trail.shift();
    if (this.t > this.life || this.y < FLOOR_TOP - 40 || this.y > FLOOR_BOTTOM + 40) this.dead = true;
    const p = game.player;
    if (!this.dead && Math.abs(p.x - this.x) < this.r + 24 && Math.abs(p.y - this.y) < this.r + 14 && this.z > p.z - 10 && this.z < p.z + p.h + 10) {
      if (p.takeHit(this.dmg, sign(this.vx), this.heavy ? 260 : 120, this.heavy, this.kind === 'ice' ? 'ice' : this.kind)) {
        if (this.kind === 'web') p.webbed = 2.2;
        if (this.kind === 'acid' || this.kind === 'orb') Particles.spark(this.x, this.y, this.z, '#9dff6a', 10, 200);
        this.dead = true;
        Particles.spark(this.x, this.y, this.z, this.kind === 'ice' ? '#bff2ff' : '#ffb050', 10, 260);
      }
    }
  }
  draw(ctx, camX) {
    const sx = this.x - camX, sy = this.y - this.z;
    ctx.save();
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(sx, this.y, this.r, this.r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    const k = this.kind;
    if (k === 'arrow') {
      const a = Math.atan2(this.vy, this.vx);
      ctx.translate(sx, sy); ctx.rotate(a);
      ctx.strokeStyle = '#c9a26a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(18, 0); ctx.stroke();
      ctx.fillStyle = '#e8e8f0';
      ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(14, -7); ctx.lineTo(14, 7); ctx.fill();
      ctx.fillStyle = '#d04040'; ctx.fillRect(-36, -5, 8, 10);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,190,80,0.6)'; ctx.beginPath(); ctx.arc(20, 0, 8, 0, Math.PI * 2); ctx.fill();
    } else if (k === 'web') {
      ctx.translate(sx, sy); ctx.rotate(this.t * 3);
      ctx.strokeStyle = '#e8f0e0'; ctx.lineWidth = 2;
      const R = this.r * 1.6;
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * R, Math.sin(a) * R); ctx.lineTo(-Math.cos(a) * R, -Math.sin(a) * R); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, R * 0.5, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.stroke();
    } else {
      const col = {
        fireball: ['#fff2a0', '#ff8a20', 'rgba(255,90,20,'],
        purple: ['#ffe0ff', '#d040ff', 'rgba(170,40,255,'],
        orb: ['#f0c0ff', '#7a20c0', 'rgba(110,20,180,'],
        acid: ['#eaffb0', '#5fd52a', 'rgba(90,220,40,'],
        ice: ['#ffffff', '#8fdcff', 'rgba(120,200,255,'],
      }[k] || ['#fff', '#f80', 'rgba(255,120,0,'];
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < this.trail.length; i++) {
        const [tx, ty] = this.trail[i];
        ctx.fillStyle = col[2] + (0.08 + i * 0.04) + ')';
        ctx.beginPath(); ctx.arc(tx - camX, ty, this.r * (0.4 + i / this.trail.length * 0.6), 0, Math.PI * 2); ctx.fill();
      }
      const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, this.r * 2.2);
      g.addColorStop(0, col[0]); g.addColorStop(0.35, col[1]); g.addColorStop(1, col[2] + '0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, this.r * 2.2, 0, Math.PI * 2); ctx.fill();
      if (k === 'fireball' || k === 'purple') {
        if (Math.random() < 0.5) Particles.add({ x: this.x, y: this.y, z: this.z, vx: -this.vx * 0.1 + rand(-40, 40), vz: rand(-40, 40), life: 0.3, size: rand(3, 6), color: col[1], kind: 'spark' });
      }
    }
    ctx.restore();
  }
}

// ---------------- pickups ----------------
const ICONS = {};
function pixelIcon(rows, palette, px = 4) {
  const c = document.createElement('canvas');
  c.width = rows[0].length * px; c.height = rows.length * px;
  const g = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (palette[ch]) { g.fillStyle = palette[ch]; g.fillRect(x * px, y * px, px, px); }
  }));
  return c;
}
function buildIcons() {
  ICONS.heart = pixelIcon([
    '.oo...oo.',
    'orro.orro',
    'orwrorrro',
    'orrrrrrro',
    '.orrrrro.',
    '..orrro..',
    '...oro...',
    '....o....',
  ], { o: '#2a0a12', r: '#ff3355', w: '#ffd0da' }, 5);
  ICONS.fire = pixelIcon([
    '..........oo',
    '.........oyo',
    '........oyro',
    '.......oyro.',
    '......oyro..',
    '.....oyro...',
    '..o.oyro....',
    '..ogoro.....',
    '...ogo......',
    '..ohogo.....',
    '.ohho.o.....',
    '.oo.........',
  ], { o: '#2a0a04', y: '#ffe680', r: '#ff6a1a', g: '#f0c030', h: '#7a4a20' }, 4);
  ICONS.sword = pixelIcon([
    '..........oo',
    '.........obo',
    '........obwo',
    '.......obwo.',
    '......obwo..',
    '.....obwo...',
    '..o.obwo....',
    '..ogowo.....',
    '...ogo......',
    '..ohogo.....',
    '.ohho.o.....',
    '.oo.........',
  ], { o: '#04102a', b: '#4ab8ff', w: '#e0f6ff', g: '#c0c8d8', h: '#4a3a30' }, 4);
  ICONS.gem = pixelIcon([
    '..oooo..',
    '.obwbbo.',
    'obbbbbbo',
    '.obbbbo.',
    '..obbo..',
    '...oo...',
  ], { o: '#0a1030', b: '#40e0ff', w: '#ffffff' }, 5);
  ICONS.bolt = pixelIcon([
    '...oooo',
    '..oppo.',
    '.oppo..',
    'oppppoo',
    '..oppo.',
    '.oppo..',
    'opo....',
    'oo.....',
  ], { o: '#1a0630', p: '#e07bff' }, 5);
}

class Pickup {
  constructor(x, y, type, z = 40) {
    this.x = x; this.y = y; this.z = z; this.type = type;
    this.vz = 300; this.vx = rand(-80, 80); this.t = 0; this.dead = false;
  }
  update(dt, game) {
    this.t += dt;
    this.x += this.vx * dt; this.vx *= 0.94;
    this.z += this.vz * dt; this.vz -= 1200 * dt;
    if (this.z < 0) { this.z = 0; this.vz = Math.abs(this.vz) > 80 ? -this.vz * 0.4 : 0; }
    this.y = clamp(this.y, FLOOR_TOP + 14, FLOOR_BOTTOM);
    const p = game.player;
    if (this.t > 0.3 && p.state !== 'dead' && Math.abs(p.x - this.x) < 55 && Math.abs(p.y - this.y) < 34 && p.z < 60) {
      this.dead = true;
      game.collect(this);
    }
    if (this.t > 14) this.dead = true;
  }
  draw(ctx, camX) {
    const sx = this.x - camX, bob = this.z > 0 ? 0 : Math.sin(this.t * 4) * 4, sy = this.y - this.z - 18 - bob;
    if (this.t > 11 && Math.floor(this.t * 10) % 2) return;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(sx, this.y, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
    if (this.type === 'coin') {
      const w = Math.abs(Math.cos(this.t * 5)) * 13 + 2;
      ctx.fillStyle = '#7a4a08'; ctx.beginPath(); ctx.ellipse(sx, sy, w + 2, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd23a'; ctx.beginPath(); ctx.ellipse(sx, sy, w, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff6b0'; ctx.fillRect(sx - w * 0.4, sy - 8, Math.max(1, w * 0.3), 8);
      return;
    }
    const icon = { heart: ICONS.heart, fire: ICONS.fire, gem: ICONS.gem, energy: ICONS.bolt, life: ICONS.heart }[this.type];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = { heart: 'rgba(255,60,90,', fire: 'rgba(255,120,30,', gem: 'rgba(60,200,255,', energy: 'rgba(200,90,255,', life: 'rgba(120,255,120,' }[this.type];
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, 46);
    g.addColorStop(0, glow + (0.45 + Math.sin(this.t * 6) * 0.15) + ')'); g.addColorStop(1, glow + '0)');
    ctx.fillStyle = g; ctx.fillRect(sx - 46, sy - 46, 92, 92);
    ctx.restore();
    if (icon) ctx.drawImage(icon, sx - icon.width / 2, sy - icon.height / 2);
    if (this.type === 'life') txt(ctx, '1UP', sx, sy - 40, 12, '#8aff8a', 'center');
  }
}

// ---------------- chests ----------------
class Chest {
  constructor(x, y, contents) {
    this.x = x; this.y = y; this.z = 0; this.contents = contents || ['coin', 'coin', 'coin'];
    this.hp = 3; this.opened = false; this.shake = 0; this.t = 0;
    this.w = 100; this.h = 90; this.depth = 26;
  }
  overlaps(box) { return Actor.prototype.overlaps.call(this, box); }
  hit(game) {
    this.hp--; this.shake = 0.25;
    Sound.play('chest');
    Particles.spark(this.x, this.y, 50, '#ffd86a', 8, 220);
    if (this.hp <= 0) {
      this.opened = true; this.t = 0;
      Sound.play('open');
      for (const c of this.contents) game.pickups.push(new Pickup(this.x + rand(-20, 20), this.y + rand(-6, 6), c, 70));
      for (let i = 0; i < 14; i++) Particles.add({ x: this.x, y: this.y, z: 60, vx: rand(-200, 200), vz: rand(150, 420), life: 0.8, size: rand(4, 7), color: '#ffd23a', kind: 'spark', grav: 900 });
      game.score += 100;
    }
  }
  update(dt) { this.t += dt; this.shake = Math.max(0, this.shake - dt); }
  drawShadow(ctx, camX) {
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(this.x - camX, this.y, 58, 14, 0, 0, Math.PI * 2); ctx.fill();
  }
  draw(ctx, camX) {
    const name = !this.opened ? (this.hp < 3 ? 'chest1' : 'chest0') : (this.t < 1.2 ? 'chest2' : 'chest3');
    const img = Assets.tiles[name];
    if (!img) return;
    const w = 116, h = w * img.height / img.width;
    const jx = this.shake > 0 ? Math.sin(this.shake * 90) * 5 : 0;
    ctx.drawImage(img, this.x - camX - w / 2 + jx, this.y - h + 6, w, h);
    if (!this.opened && Math.sin(this.t * 3) > 0.92) Particles.add({ x: this.x + rand(-40, 40), y: this.y, z: rand(20, 80), life: 0.4, size: 3, color: '#fff6b0', kind: 'spark' });
  }
}
