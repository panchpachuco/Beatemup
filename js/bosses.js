'use strict';
// Bosses: Broodmother (stage 1), Frost Wyrm (stage 2), Lava Hydra and Dark Overlord (stage 3).

Object.assign(ENEMY_TYPES, {
  arachna: { sprite: 'arachna', scale: 1.25, hp: 800, speed: 150, w: 300, h: 180, depth: 40, shadow: 140, score: 5000, walk: 'idle', walkFps: 8, death: 'death', nameKey: 'boss_arachna' },
  wyrm: { sprite: 'wyrm', scale: 1.2, hp: 1100, speed: 170, fly: 40, w: 320, h: 220, depth: 44, shadow: 150, score: 8000, walk: 'idle', walkFps: 7, death: 'death', nameKey: 'boss_wyrm' },
  hydra: { sprite: 'hydra', scale: 1.25, hp: 800, speed: 90, w: 290, h: 250, depth: 46, shadow: 150, score: 6000, walk: 'idle', walkFps: 7, death: 'death', nameKey: 'boss_hydra' },
  demon: { sprite: 'demon', scale: 1.45, hp: 1700, speed: 110, w: 240, h: 400, depth: 40, shadow: 130, score: 15000, walk: 'idle', walkFps: 7, death: 'death', nameKey: 'boss_demon' },
});

class Boss extends Enemy {
  constructor(type, x, y) {
    super(type, x, y);
    this.boss = true;
    this.state = 'intro'; this.stateT = 0;
    this.action = null; this.actT = 0; this.nextT = 1.2;
    this.dir = -1;
    this.enraged = false;
    this.deathT = 0;
  }

  hittable() { return this.state !== 'intro' && !this.dead && !this.hidden; }

  get rage() { return this.enraged ? 0.7 : 1; }

  update(dt, game) {
    this.stateT += dt;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.ph += dt;
    const p = game.player;
    if (this.dead) {
      this.deathT += dt;
      this.updateAnim(dt);
      if (this.deathT < 2.4 && Math.random() < 0.35) {
        Particles.spark(this.x + rand(-this.w / 2, this.w / 2), this.y, this.z + rand(20, this.h), Math.random() < 0.5 ? '#ffd23a' : '#ff6a2a', 14, 320);
        if (Math.random() < 0.2) Sound.play('explode');
      }
      if (this.z > 0 && this.flying) this.z = Math.max(0, this.z - 60 * dt);
      if (this.deathT > 2.6) { this.alpha = Math.max(0, 1 - (this.deathT - 2.6) / 0.8); }
      if (this.deathT > 3.4 && !this.reported) { this.reported = true; this.remove = true; game.onBossDefeated(this); }
      return;
    }
    if (this.state === 'intro') {
      const tx = game.camX + W - this.introX;
      this.dir = -1;
      this.x = Math.max(tx, this.x - 160 * dt);
      this.updateAnim(dt);
      if (this.flying) this.z = this.baseZ + Math.sin(this.ph * 2) * 10;
      if (this.x <= tx + 1 && this.stateT > 1.2) {
        this.state = 'fight'; this.stateT = 0;
        this.onIntroDone(game);
      }
      return;
    }
    if (!this.enraged && this.hp < this.maxHp * 0.5) { this.enraged = true; this.onEnrage(game); }
    if (this.action) {
      this.actT += dt;
      this.action.call(this, dt, game);
    } else {
      this.idle(dt, game);
      this.nextT -= dt;
      if (this.nextT <= 0 && p.state !== 'dead') this.choose(game);
    }
    this.x = clamp(this.x, game.camX + this.w * 0.45, game.camX + W - this.w * 0.45);
    this.y = clamp(this.y, FLOOR_TOP + 20, FLOOR_BOTTOM - 4);
  }

  onIntroDone() { Sound.play('roar'); Game.shake(10, 0.6); }
  onEnrage() {}

  setAction(fn, anim, fps, frames = null, loop = false) {
    this.action = fn; this.actT = 0; this.hitDone = false; this.fired = 0;
    if (anim) this.setAnim(anim, fps, loop, frames, true);
  }
  endAction(delay = 1) {
    this.action = null;
    this.nextT = delay * this.rage * rand(0.8, 1.2);
    this.setWalk();
  }

  idle(dt, game) {
    const p = game.player;
    this.dir = sign(p.x - this.x);
    if (this.flying) this.z = this.baseZ + Math.sin(this.ph * 2) * 12;
    const want = this.keepDist || 320;
    const side = this.x < p.x ? -1 : 1;
    const d = this.moveToward(p.x + side * want, p.y, dt, 0.8);
    this.updateAnim(dt * (d > 10 ? 1 : 0.6));
  }

  facePlayer(game) { this.dir = sign(game.player.x - this.x); }

  // horizontal cone/box in front of the boss
  hitFront(game, from, to, depth, dmg, heavy, kind) {
    const p = game.player;
    const x0 = this.dir > 0 ? this.x + from : this.x - to;
    const x1 = this.dir > 0 ? this.x + to : this.x - from;
    if (p.overlaps({ x0, x1, y: this.y, depth, z0: this.z - 20, z1: this.z + this.h })) {
      return p.takeHit(dmg, this.dir, heavy ? 320 : 160, heavy, kind);
    }
    return false;
  }

  draw(ctx, camX) {
    if (this.hidden) return;
    super.draw(ctx, camX);
  }
}

// ---------------- Broodmother ----------------
class Arachna extends Boss {
  constructor(x, y) { super('arachna', x, y); this.introX = 300; this.keepDist = 300; }
  choose(game) {
    const p = game.player, dx = Math.abs(p.x - this.x);
    const brood = game.enemies.filter((e) => e.type === 'brood' && !e.dead).length;
    const r = Math.random();
    this.facePlayer(game);
    if (dx < 260 && r < 0.55) this.setAction(this.skitter, 'idle', 16, null, true);
    else if (brood < 4 && r < 0.3) this.setAction(this.brood, 'brood', 3);
    else if (r < 0.6) this.setAction(this.acid, 'spit', 6, [0, 1, 2]);
    else if (r < 0.85) this.setAction(this.web, 'spit', 6, [3, 4, 5]);
    else this.setAction(this.skitter, 'idle', 16, null, true);
  }
  skitter(dt, game) {
    const p = game.player;
    if (this.actT < 0.35) { this.flash = 0.3 + Math.sin(this.actT * 40) * 0.2; this.updateAnim(dt); return; }
    if (!this.lunge) { this.lunge = { x: p.x, y: p.y }; Sound.play('scream'); }
    this.dir = sign(this.lunge.x - this.x);
    this.moveToward(this.lunge.x, this.lunge.y, dt, 2.3);
    this.updateAnim(dt);
    if (!this.hitDone && Math.abs(p.x - this.x) < this.w * 0.45 && Math.abs(p.y - this.y) < 36 && p.z < 80) {
      this.hitDone = true; p.takeHit(13, this.dir, 300, true);
    }
    if (this.actT > 1.4 || Math.hypot(this.lunge.x - this.x, this.lunge.y - this.y) < 10) { this.lunge = null; this.endAction(0.9); }
  }
  acid(dt, game) {
    this.updateAnim(dt);
    if (this.frame >= 2 && !this.fired) {
      this.fired = 1;
      const n = this.enraged ? 5 : 3;
      for (let i = 0; i < n; i++) this.fireProjectile({ kind: 'acid', speed: 400, dmg: 9, r: 16, z: 60 }, game, (i - (n - 1) / 2) * 0.22);
    }
    if (this.animDone && this.actT > 0.8) this.endAction(1.1);
  }
  web(dt, game) {
    this.updateAnim(dt);
    if (this.frame >= 1 && !this.fired) {
      this.fired = 1;
      this.fireProjectile({ kind: 'web', speed: 480, dmg: 5, r: 20, z: 60, destructible: true }, game);
    }
    if (this.animDone && this.actT > 0.8) this.endAction(1);
  }
  brood(dt, game) {
    this.updateAnim(dt);
    if (this.animDone && !this.fired) {
      this.fired = 1;
      Sound.play('poison');
      for (let i = 0; i < (this.enraged ? 4 : 3); i++) {
        const b = new Enemy('brood', this.x + rand(-80, 80), this.y + rand(-40, 40));
        b.cool = rand(0.5, 1.2);
        game.enemies.push(b);
        Particles.spark(b.x, b.y, 20, '#9dff6a', 6, 160);
      }
    }
    if (this.actT > 1.1) this.endAction(1.2);
  }
}

// ---------------- Frost Wyrm ----------------
class Wyrm extends Boss {
  constructor(x, y) { super('wyrm', x, y); this.introX = 330; this.keepDist = 380; }
  onIntroDone(game) { super.onIntroDone(game); Sound.play('freeze'); }
  choose(game) {
    const p = game.player, dx = Math.abs(p.x - this.x), dy = Math.abs(p.y - this.y);
    this.facePlayer(game);
    const r = Math.random();
    if (dy < 50 && dx < 560 && r < 0.4) this.setAction(this.breath, 'breath', 6);
    else if (r < 0.62) this.setAction(this.slam, 'slam', 5);
    else if (r < 0.82) this.setAction(this.dive, 'idle', 12, null, true);
    else this.setAction(this.shards, 'breath', 8, [0, 1, 2]);
  }
  breath(dt, game) {
    const p = game.player;
    this.z = this.baseZ + Math.sin(this.ph * 2) * 6;
    if (this.actT < 0.8) this.y += clamp(p.y - this.y, -80 * dt, 80 * dt);
    if (this.frame < 5 || this.animDone === false) this.updateAnim(dt);
    if (this.frame >= 2) {
      if (!this.fired) { this.fired = 1; Sound.play('freeze'); }
      this.tickT = (this.tickT || 0) - dt;
      if (this.tickT <= 0) {
        this.tickT = 0.25;
        if (this.hitFront(game, 80, 640, 50, 6, false, 'ice')) p.slow = 2;
      }
      if (Math.random() < 0.8) Particles.add({ x: this.x + this.dir * rand(150, 520), y: this.y + rand(-30, 30), z: this.z + rand(40, 120), vx: this.dir * rand(100, 300), life: 0.4, size: rand(3, 6), color: '#e6f8ff', kind: 'shard' });
    }
    if (this.actT > 2) this.endAction(1.1);
  }
  slam(dt, game) {
    const p = game.player;
    this.updateAnim(dt);
    if (this.frame >= 1 && !this.fired) {
      this.fired = 1;
      game.shake(8, 0.4); Sound.play('stomp');
      const n = this.enraged ? 8 : 6;
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        game.addHazard(new AreaHazard({ x: this.x + this.dir * (150 + i * 105), y: lerp(this.y, p.y, k), kind: 'ice', delay: 0.35 + i * 0.09, life: 0.55, dmg: 14, r: 55, tick: 1, heavy: true }));
      }
    }
    if (this.animDone && this.actT > 1.4) this.endAction(1);
  }
  dive(dt, game) {
    const p = game.player;
    if (!this.diveDir) {
      this.diveDir = this.dir;
      this.diveY = p.y;
    }
    if (this.actT < 0.5) {
      this.flash = 0.3 + Math.sin(this.actT * 40) * 0.2;
      this.y += clamp(this.diveY - this.y, -300 * dt, 300 * dt);
      this.updateAnim(dt);
      return;
    }
    this.dir = this.diveDir;
    this.x += this.dir * 720 * dt;
    this.z = 20;
    this.updateAnim(dt);
    if (!this.hitDone && Math.abs(p.x - this.x) < 120 && Math.abs(p.y - this.y) < 40 && p.z < 120) {
      this.hitDone = true; p.takeHit(16, this.dir, 340, true, 'ice');
    }
    if (Math.random() < 0.7) Particles.add({ x: this.x - this.dir * 120, y: this.y, z: rand(20, 150), vx: -this.dir * 150, life: 0.4, size: rand(3, 6), color: '#bff2ff', kind: 'shard' });
    const edge = this.dir > 0 ? game.camX + W - this.w * 0.45 : game.camX + this.w * 0.45;
    if ((this.dir > 0 && this.x >= edge) || (this.dir < 0 && this.x <= edge) || this.actT > 2.2) {
      this.diveDir = 0; this.endAction(1);
    }
  }
  shards(dt, game) {
    this.updateAnim(dt);
    if (this.frame >= 2 && !this.fired) {
      this.fired = 1;
      Sound.play('freeze');
      const n = this.enraged ? 7 : 5;
      for (let i = 0; i < n; i++) this.fireProjectile({ kind: 'ice', speed: 460, dmg: 9, r: 14, z: 90 }, game, (i - (n - 1) / 2) * 0.18);
    }
    if (this.actT > 1.1) this.endAction(1);
  }
  onEnrage(game) { Sound.play('roar'); game.shake(10, 0.6); }
}

// ---------------- Lava Hydra ----------------
class Hydra extends Boss {
  constructor(x, y) { super('hydra', x, y); this.introX = 260; this.keepDist = 0; }
  onIntroDone(game) { super.onIntroDone(game); for (let i = 0; i < 20; i++) Particles.ember(this.x + rand(-120, 120), this.y, rand(0, 40)); }
  idle(dt, game) {
    const p = game.player;
    this.dir = -1;
    const tx = game.camX + W - 290;
    this.x += clamp(tx - this.x, -60 * dt, 60 * dt);
    this.y += clamp(p.y - this.y, -50 * dt, 50 * dt);
    this.updateAnim(dt);
    if (Math.random() < 0.15) Particles.ember(this.x + rand(-120, 100), this.y, rand(0, 30));
  }
  choose(game) {
    const p = game.player, dx = Math.abs(p.x - this.x);
    this.dir = -1;
    const r = Math.random();
    if (dx < 260 && r < 0.6) this.setAction(this.bite, 'crush', 6, [0, 1, 2]);
    else if (r < 0.55) this.setAction(this.triple, 'blast', 7);
    else this.setAction(this.crush, 'crush', 4);
  }
  triple(dt, game) {
    this.updateAnim(dt);
    if (this.frame >= 2 && this.fired < (this.enraged ? 2 : 1) && this.actT > 0.4 + this.fired * 0.5) {
      this.fired++;
      Sound.play('fireball');
      const p = game.player;
      [-75, 0, 75].forEach((oy, i) => {
        const y = clamp(p.y + oy, FLOOR_TOP + 20, FLOOR_BOTTOM - 4);
        game.projectiles.push(new Projectile({ x: this.x - 190, y, z: 100, vx: -440 + i * 20, vy: 0, dmg: 12, r: 20, kind: 'fireball', life: 3.5 }));
      });
    }
    if (this.animDone && this.actT > 1.4) this.endAction(1.2);
  }
  crush(dt, game) {
    this.updateAnim(dt);
    if (this.frame >= 1 && !this.fired) {
      this.fired = 1;
      game.shake(8, 0.5); Sound.play('stomp');
      const p = game.player;
      const n = this.enraged ? 5 : 3;
      game.addHazard(new AreaHazard({ x: p.x, y: p.y, kind: 'fire', delay: 0.8, life: 0.6, dmg: 16, r: 70, tick: 1, heavy: true }));
      for (let i = 1; i < n; i++) {
        game.addHazard(new AreaHazard({ x: clamp(p.x + rand(-380, 380), game.camX + 80, game.camX + W - 300), y: rand(FLOOR_TOP + 30, FLOOR_BOTTOM - 10), kind: 'fire', delay: 0.8 + i * 0.2, life: 0.6, dmg: 16, r: 70, tick: 1, heavy: true }));
      }
    }
    if (this.animDone && this.actT > 1.6) this.endAction(1.1);
  }
  bite(dt, game) {
    if (this.actT < 0.35) { this.flash = 0.3 + Math.sin(this.actT * 40) * 0.2; return; }
    this.updateAnim(dt);
    if (this.frame >= 1 && !this.hitDone) {
      this.hitDone = true;
      Sound.play('heavyhit');
      this.hitFront(game, 0, 310, 50, 16, true, 'fire');
      Particles.ring(this.x - 200, this.y, 5, 'rgba(255,140,60,0.9)', 120);
    }
    if (this.animDone && this.actT > 0.9) this.endAction(1);
  }
}

// ---------------- Dark Overlord ----------------
class Demon extends Boss {
  constructor(x, y) { super('demon', x, y); this.introX = 320; this.keepDist = 330; this.rageCount = 0; }
  takeHit(dmg, dir, knock, heavy, kind) {
    if (this.shielding) {
      Sound.play('block');
      Particles.spark(this.x + this.dir * 60, this.y, 150, '#ffb060', 10, 300);
      this.countered = true;
      return 'blocked';
    }
    return super.takeHit(dmg, dir, knock, heavy, kind);
  }
  idle(dt, game) {
    super.idle(dt, game);
    this.z = Math.sin(this.ph * 2) * 6 + 6;
    if (Math.random() < 0.1) Particles.ember(this.x + rand(-80, 80), this.y, rand(40, 260));
  }
  choose(game) {
    const p = game.player, dx = Math.abs(p.x - this.x), dy = Math.abs(p.y - this.y);
    this.facePlayer(game);
    if (this.hp < this.maxHp * (0.5 - this.rageCount * 0.25) && this.rageCount < 2) { this.rageCount++; this.setAction(this.roar, 'roar', 1); return; }
    const r = Math.random();
    if (dx < 260 && dy < 60 && r < 0.5) this.setAction(this.claw, 'claw', 8);
    else if (r < 0.15) this.setAction(this.shield, 'shield', 1);
    else if (dy < 60 && dx < 560 && r < 0.45) this.setAction(this.breath, 'breath', 6);
    else if (r < 0.8) this.setAction(this.fireballs, 'cast', 7);
    else this.setAction(this.eruption, 'cast', 7, [0, 1, 2]);
  }
  claw(dt, game) {
    if (this.actT < 0.3) { this.flash = 0.3 + Math.sin(this.actT * 40) * 0.2; return; }
    this.updateAnim(dt);
    if (this.frame === 1) this.x += this.dir * 260 * dt;
    if (this.frame >= 1 && !this.hitDone) {
      this.hitDone = true;
      Sound.play('swing');
      this.hitFront(game, -20, 320, 50, 18, true, 'hit');
    }
    if (this.animDone && this.actT > 0.8) this.endAction(0.9);
  }
  shield(dt, game) {
    this.shielding = true;
    if (this.countered && this.actT > 0.3) {
      this.shielding = false; this.countered = false;
      this.facePlayer(game);
      this.setAction(this.claw, 'claw', 9);
      return;
    }
    if (this.actT > 1.5) { this.shielding = false; this.countered = false; this.endAction(0.6); }
  }
  breath(dt, game) {
    const p = game.player;
    if (this.actT < 0.8) this.y += clamp(p.y - this.y, -70 * dt, 70 * dt);
    this.updateAnim(dt);
    if (this.frame <= 3) {
      if (!this.fired) { this.fired = 1; Sound.play('fireswing'); Sound.play('fireball'); }
      this.tickT = (this.tickT || 0) - dt;
      if (this.tickT <= 0) { this.tickT = 0.22; this.hitFront(game, 60, 600 - this.frame * 70, 55, 7, false, 'fire'); }
      if (Math.random() < 0.8) Particles.ember(this.x + this.dir * rand(100, 450), this.y + rand(-30, 30), rand(80, 200));
    }
    if (this.animDone && this.actT > 1.2) this.endAction(1);
  }
  fireballs(dt, game) {
    this.updateAnim(dt);
    if (this.frame >= 3 && !this.fired) {
      this.fired = 1;
      const n = this.enraged ? 5 : 3;
      for (let i = 0; i < n; i++) {
        this.fireProjectile({ kind: 'purple', speed: 380, dmg: 13, r: 22, z: 290 }, game, (i - (n - 1) / 2) * 0.2);
      }
      const last = game.projectiles.slice(-n);
      for (const pr of last) pr.zTarget = 80;
    }
    if (this.animDone && this.actT > 1) this.endAction(1.1);
  }
  eruption(dt, game) {
    this.updateAnim(dt);
    if (this.frame >= 2 && !this.fired) {
      this.fired = 1;
      const p = game.player;
      for (let i = 0; i < (this.enraged ? 5 : 3); i++) {
        game.addHazard(new AreaHazard({ x: clamp(p.x + (i === 0 ? 0 : rand(-350, 350)), game.camX + 70, game.camX + W - 70), y: i === 0 ? p.y : rand(FLOOR_TOP + 30, FLOOR_BOTTOM - 10), kind: 'fire', delay: 0.75 + i * 0.15, life: 0.6, dmg: 15, r: 70, tick: 1, heavy: true }));
      }
    }
    if (this.actT > 1.3) this.endAction(1);
  }
  roar(dt, game) {
    if (!this.fired) {
      this.fired = 1;
      Sound.play('roar'); game.shake(14, 1);
      game.banner('!!!', '#ff4040', 0.8);
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const imp = new Enemy('imp', game.camX + (side < 0 ? -60 : W + 60), rand(FLOOR_TOP + 40, FLOOR_BOTTOM - 20));
        game.enemies.push(imp);
      }
    }
    if (Math.random() < 0.6) Particles.ember(this.x + rand(-120, 120), this.y, rand(0, 300));
    if (this.actT > 1.3) this.endAction(0.8);
  }
}

const BOSS_CLASSES = { arachna: Arachna, wyrm: Wyrm, hydra: Hydra, demon: Demon };
