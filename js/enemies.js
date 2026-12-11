'use strict';
// Regular enemies: data-driven definitions + behaviour functions.

const ENEMY_TYPES = {
  bat: { sprite: 'bat', hp: 18, speed: 190, fly: 95, w: 70, h: 60, depth: 24, shadow: 26, score: 100, ai: 'flyer',
    walk: 'fly', walkFps: 14, hurt: 'hurt', death: 'death',
    attack: { anim: 'attack', fps: 12, dmg: 6, cooldown: 1.6 } },
  imp: { sprite: 'imp', hp: 24, speed: 170, fly: 90, w: 70, h: 80, depth: 24, shadow: 26, score: 180, ai: 'flyer',
    walk: 'fly', walkFps: 10, death: 'death',
    attack: { anim: 'dive', fps: 12, dmg: 9, cooldown: 2 },
    ranged: { anim: 'spit', fps: 8, fire: 2, proj: { kind: 'fireball', speed: 430, dmg: 8, r: 14 }, cooldown: 2.4 } },
  spider: { sprite: 'spider', hp: 28, speed: 105, w: 100, h: 60, depth: 22, shadow: 48, score: 150, ai: 'ranged',
    walk: 'walk', walkFps: 12, death: 'death', hurtFrame: ['attack', 0],
    pref: [170, 330],
    attack: { anim: 'attack', fps: 5, windup: 0.3, fire: 1, cooldown: 2, proj: { kind: 'acid', speed: 380, dmg: 8, r: 14, z: 35 } } },
  brood: { sprite: 'spider', scale: 0.5, hp: 8, speed: 170, w: 50, h: 34, depth: 16, shadow: 24, score: 20, ai: 'melee',
    walk: 'walk', walkFps: 18, death: 'death', hurtFrame: ['attack', 0],
    attack: { anim: 'attack', fps: 8, windup: 0.15, hit: [1], dmg: 4, range: 60, lunge: 220, cooldown: 1 } },
  archer: { sprite: 'archer', hp: 26, speed: 95, w: 56, h: 120, depth: 20, shadow: 32, score: 200, ai: 'ranged',
    walk: 'walk', walkFps: 6, hurt: 'hurt', death: 'death',
    pref: [380, 560],
    attack: { pre: 'aim', preFps: 7, anim: 'shoot', fps: 10, fire: 1, cooldown: 2.2, proj: { kind: 'arrow', speed: 720, dmg: 10, r: 12, z: 78, destructible: true } } },
  rat: { sprite: 'rat', hp: 32, speed: 125, w: 80, h: 90, depth: 20, shadow: 36, score: 220, ai: 'caster',
    walk: 'walk', walkFps: 10, hurt: 'hurt', death: 'death',
    pref: [240, 420],
    attack: { pre: 'cast', preFps: 6, anim: 'cloud', fps: 6, fire: 1, cooldown: 4.2 } },
  mimic: { sprite: 'mimic', hp: 55, speed: 120, w: 100, h: 90, depth: 24, shadow: 50, score: 400, ai: 'mimic',
    walk: 'wake', walkFps: 8, walkFrames: [3, 4], death: 'death', hurtFrame: ['attack', 3],
    attack: { anim: 'attack', fps: 9, windup: 0.25, hit: [1, 2], dmg: 12, range: 150, lunge: 380, cooldown: 1.4 },
    drops: ['coin', 'coin', 'coin', 'gem'] },
  armor: { sprite: 'armor', hp: 85, speed: 68, w: 70, h: 140, depth: 22, shadow: 40, score: 500, ai: 'melee',
    walk: 'walk', walkFps: 7, walkFrames: [0, 1, 2], death: 'death', hurtFrame: ['walk', 4], superArmor: true, block: 0.45,
    attack: { anim: 'attack', fps: 7, windup: 0.35, hit: [2], dmg: 15, range: 150, heavy: true, lunge: 60, cooldown: 1.8 } },
  golem: { sprite: 'golem', hp: 115, speed: 58, w: 110, h: 150, depth: 26, shadow: 60, score: 600, ai: 'melee',
    walk: 'walk', walkFps: 5, hurt: 'hurt', death: 'death', superArmor: true, explodes: true,
    attack: { pre: 'smash', preFps: 3, anim: 'burst', fps: 8, hit: [0], dmg: 18, range: 170, heavy: true, cooldown: 2.4, stomp: true } },
  ghost: { sprite: 'ghost', hp: 30, speed: 95, fly: 22, w: 70, h: 110, depth: 22, shadow: 30, score: 250, ai: 'ghost', alpha: 0.86,
    walk: 'fly', walkFps: 6, hurt: 'hurt', death: 'death',
    attack: { anim: 'scream', fps: 6, windup: 0.3, hit: [1], dmg: 10, range: 210, cooldown: 2.4 } },
  cultist: { sprite: 'cultist', hp: 36, speed: 90, w: 60, h: 125, depth: 20, shadow: 32, score: 260, ai: 'ranged',
    walk: 'walk', walkFps: 6, hurt: 'hurt', death: 'death',
    pref: [300, 480],
    attack: { pre: 'channel', preFps: 4, anim: 'magic', fps: 7, fire: 1, cooldown: 3, proj: { kind: 'orb', speed: 250, dmg: 10, r: 16, z: 75, homing: 1.3, life: 4.5 } } },
  pyromancer: { sprite: 'pyromancer', hp: 32, speed: 90, w: 60, h: 125, depth: 20, shadow: 32, score: 260, ai: 'ranged',
    walk: 'walk', walkFps: 6, hurt: 'hurt', death: 'death',
    pref: [320, 520],
    attack: { pre: 'windup', preFps: 4, anim: 'cast', fps: 8, fire: 1, cooldown: 2.6, proj: { kind: 'purple', speed: 430, dmg: 12, r: 17, z: 70 } } },
  eye: { sprite: 'eye', hp: 34, speed: 115, fly: 70, w: 80, h: 80, depth: 24, shadow: 30, score: 300, ai: 'beam',
    walk: 'fly', walkFps: 6, hurt: 'hurt', death: 'death',
    pref: [300, 520],
    attack: { dmg: 16, cooldown: 3.4 } },
  gargoyle: { sprite: 'gargoyle', hp: 60, speed: 120, fly: 50, w: 90, h: 110, depth: 24, shadow: 44, score: 450, ai: 'charger',
    walk: 'fly', walkFps: 8, walkFrames: [1, 2], hurt: 'hurt', death: 'death',
    attack: { anim: 'attack', fps: 9, hit: [1], dmg: 14, range: 130, cooldown: 1.6 } },
};

class Enemy extends Actor {
  constructor(type, x, y, opts = {}) {
    super(x, y);
    const d = ENEMY_TYPES[type];
    this.type = type; this.def = d;
    this.sprite = d.sprite; this.scale = d.scale || 1;
    this.hp = this.maxHp = Math.round(d.hp * (opts.hpMul || 1));
    this.w = d.w; this.h = d.h; this.depth = d.depth; this.shadow = d.shadow;
    this.baseZ = d.fly || 0; this.z = this.baseZ;
    this.flying = !!d.fly;
    this.state = opts.dormant ? 'dormant' : 'move'; this.stateT = 0;
    this.cool = rand(0.6, 1.6); this.yOff = rand(-14, 14); this.ph = rand(0, 6);
    this.alpha = d.alpha || 1; this.hpShow = 0; this.burnT = 0;
    this.dir = opts.dir || -1;
    this.setAnim(d.walk, d.walkFps, true, d.walkFrames || null);
    if (type === 'mimic') { this.state = 'dormant'; this.setAnim('idle', 1, true); }
    if (type === 'gargoyle' && opts.dormant) { this.setAnim('perch', 2, true); this.z = 0; }
  }

  hittable() { return this.state !== 'faded' && !(this.type === 'ghost' && this.alpha < 0.4); }

  takeHit(dmg, dir, knock, heavy, kind) {
    if (this.dead) return 'none';
    if (this.state === 'dormant') this.wake();
    // armoured enemies block hits from the front when not attacking
    if (this.def.block && this.state !== 'attack' && dir === -this.dir && !heavy && Math.random() < this.def.block) {
      Sound.play('block');
      Particles.spark(this.x + this.dir * 30, this.y, 80, '#cfe8ff', 8, 260);
      this.blockT = 0.3;
      this.setAnim(this.def.hurtFrame[0], 1, false, [this.def.hurtFrame[1]]);
      this.cool = Math.min(this.cool, 0.3);
      return 'blocked';
    }
    this.hp -= dmg;
    this.flash = 1; this.hpShow = 2.5;
    if (kind === 'fire') this.burnT = 2;
    Particles.text(this.x, this.y, this.z + this.h + 10, String(dmg), heavy ? '#ffd23a' : '#fff', heavy ? 22 : 16);
    if (this.hp <= 0) { this.die(dir, knock); return 'kill'; }
    if (this.boss) return 'hit';
    if (!this.def.superArmor || heavy) {
      this.state = heavy && !this.flying ? 'down' : 'hurt';
      this.stateT = 0;
      this.vx = dir * knock * (this.def.superArmor ? 0.5 : 1);
      if (heavy && !this.flying) this.vz = 330;
      this.setHurtAnim();
    } else {
      this.x += dir * 6;
    }
    return 'hit';
  }

  setHurtAnim() {
    const d = this.def;
    if (d.hurt) this.setAnim(d.hurt, 6, false, null, true);
    else if (d.hurtFrame) this.setAnim(d.hurtFrame[0], 1, false, [d.hurtFrame[1]], true);
  }

  die(dir, knock) {
    this.dead = true; this.state = 'dead'; this.stateT = 0;
    this.vx = (dir || 0) * (knock || 100) * 0.6;
    this.vz = this.flying ? 0 : 200;
    this.setAnim(this.def.death, 7, false, null, true);
    Sound.play(this.def.explodes ? 'explode' : 'die');
    Game.onEnemyKilled(this);
    if (this.def.explodes) {
      Game.addHazard(new AreaHazard({ x: this.x, y: this.y, kind: 'fire', delay: 0.35, life: 0.5, dmg: 15, r: 120, tick: 1, heavy: true }));
    }
  }

  wake() {
    if (this.state !== 'dormant') return;
    if (this.type === 'mimic') {
      this.state = 'waking'; this.stateT = 0;
      this.setAnim('wake', 8, false, null, true);
      Sound.play('roar');
    } else {
      this.state = 'waking'; this.stateT = 0;
      this.setAnim('fly', 6, false, [0, 1], true);
    }
  }

  update(dt, game) {
    this.stateT += dt;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.hpShow = Math.max(0, this.hpShow - dt);
    this.cool -= dt;
    this.ph += dt;
    if (this.burnT > 0 && !this.dead) {
      this.burnT -= dt;
      this.burnTick = (this.burnTick || 0) - dt;
      if (this.burnTick <= 0) { this.burnTick = 0.5; this.hp -= 2; if (this.hp <= 0) this.die(0, 0); }
      if (Math.random() < 0.4) Particles.ember(this.x + rand(-20, 20), this.y, this.z + rand(10, this.h));
    }
    if (this.dead) {
      this.updateAnim(dt);
      this.x += this.vx * dt; this.vx *= 0.9;
      if (this.flying) { this.z = Math.max(0, this.z - 160 * dt); }
      else { this.z = Math.max(0, this.z + this.vz * dt); this.vz -= 1400 * dt; }
      if (this.animDone || !this.def.death) {
        this.fadeT = (this.fadeT || 0) + dt;
        this.alpha = Math.max(0, (this.def.alpha || 1) * (1 - this.fadeT / 0.7));
        if (this.fadeT > 0.7) this.remove = true;
      }
      return;
    }
    const p = game.player;
    if (this.state === 'dormant') {
      this.updateAnim(dt);
      const dist = Math.abs(p.x - this.x);
      if (dist < (this.type === 'mimic' ? 230 : 400) && Math.abs(p.y - this.y) < 160) this.wake();
      return;
    }
    if (this.state === 'waking') {
      this.updateAnim(dt);
      this.dir = sign(p.x - this.x);
      if (this.type === 'gargoyle') this.z = Math.min(this.baseZ, this.z + 120 * dt);
      if (this.animDone) { this.state = 'move'; this.stateT = 0; this.cool = 0.4; this.setWalk(); }
      return;
    }
    if (this.state === 'hurt' || this.state === 'down') {
      this.updateAnim(dt);
      this.x += this.vx * dt; this.vx *= Math.pow(0.01, dt);
      if (!this.flying) { this.z = Math.max(0, this.z + this.vz * dt); this.vz -= 1500 * dt; }
      if (this.stateT > (this.state === 'down' ? 0.85 : 0.32) && (this.flying || this.z <= 0)) {
        if (this.state === 'down') this.cool = Math.max(this.cool, 0.5);
        this.state = 'move'; this.stateT = 0; this.setWalk();
      }
      this.keepInside(game);
      return;
    }
    if (this.blockT > 0) { this.blockT -= dt; if (this.blockT <= 0) this.setWalk(); return; }
    (ENEMY_AI[this.def.ai] || ENEMY_AI.melee)(this, dt, game);
    this.separate(game);
    this.keepInside(game);
  }

  setWalk() { this.setAnim(this.def.walk, this.def.walkFps, true, this.def.walkFrames || null); }

  keepInside(game) {
    this.y = clamp(this.y, FLOOR_TOP + 12, FLOOR_BOTTOM);
    if (game.locked) this.x = clamp(this.x, game.camX - 120, game.camX + W + 120);
  }

  separate(game) {
    for (const o of game.enemies) {
      if (o === this || o.dead || o.boss) continue;
      const dx = this.x - o.x, dy = this.y - o.y;
      if (Math.abs(dx) < 50 && Math.abs(dy) < 18) {
        this.x += (dx === 0 ? rand(-1, 1) : sign(dx)) * 40 * (1 / 60);
        this.y += (dy === 0 ? rand(-1, 1) : sign(dy)) * 30 * (1 / 60);
      }
    }
  }

  moveToward(tx, ty, dt, mul = 1) {
    const dx = tx - this.x, dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 6) return d;
    const sp = this.def.speed * mul;
    this.x += dx / d * Math.min(d, sp * dt);
    this.y += dy / d * Math.min(d, sp * 0.7 * dt);
    return d;
  }

  // start an attack sequence (optional pre-animation, then main animation)
  startAttack(atk) {
    this.state = 'attack'; this.stateT = 0; this.atk = atk; this.hitDone = false; this.fired = false;
    this.windup = atk.windup || 0;
    if (atk.pre) { this.phase = 'pre'; this.setAnim(atk.pre, atk.preFps, false, null, true); }
    else { this.phase = 'main'; this.setAnim(atk.anim, atk.fps, false, atk.frames || null, true); }
  }

  // advance an attack; returns true while still attacking
  runAttack(dt, game, onFire) {
    const atk = this.atk;
    if (this.windup > 0) {
      this.windup -= dt;
      this.flash = Math.max(this.flash, 0.25 + Math.sin(this.stateT * 40) * 0.2);
      return true;
    }
    this.updateAnim(dt);
    if (this.phase === 'pre') {
      if (this.animDone) { this.phase = 'main'; this.setAnim(atk.anim, atk.fps, false, atk.frames || null, true); }
      return true;
    }
    if (atk.lunge && this.frame >= 1 && this.frame <= 2) this.x += this.dir * atk.lunge * dt;
    const p = game.player;
    if (atk.hit && !this.hitDone && atk.hit.includes(this.frame)) {
      this.hitDone = true;
      if (atk.stomp) {
        Sound.play('stomp'); game.shake(10, 0.3);
        Particles.ring(this.x + this.dir * 80, this.y, 2, 'rgba(255,140,60,0.9)', atk.range);
        Particles.dust(this.x + this.dir * 90, this.y, 12);
      }
      const x0 = this.dir > 0 ? this.x - 10 : this.x - atk.range;
      const x1 = this.dir > 0 ? this.x + atk.range : this.x + 10;
      if (p.overlaps({ x0, x1, y: this.y, depth: atk.stomp ? 55 : 32, z0: this.z - 20, z1: this.z + this.h + 30 })) {
        p.takeHit(atk.dmg, this.dir, atk.heavy ? 280 : 150, !!atk.heavy);
      }
    }
    if (atk.fire !== undefined && !this.fired && this.frame >= atk.fire) {
      this.fired = true;
      if (onFire) onFire(); else this.fireProjectile(atk.proj, game);
    }
    if (this.animDone) {
      this.state = 'move'; this.stateT = 0; this.cool = atk.cooldown * rand(0.85, 1.25);
      this.setWalk();
      return false;
    }
    return true;
  }

  fireProjectile(pr, game, angleOff = 0) {
    const p = game.player;
    const z = pr.z !== undefined ? pr.z + this.z : this.z + this.h * 0.55;
    const sx = this.x + this.dir * this.w * 0.5;
    let ang = Math.atan2((p.y - this.y) * 0.6, p.x - sx);
    if (Math.abs(Math.cos(ang)) < 0.5) ang = this.dir > 0 ? 0 : Math.PI;
    if (sign(Math.cos(ang)) !== this.dir) ang = this.dir > 0 ? 0 : Math.PI;
    ang += angleOff;
    game.projectiles.push(new Projectile({
      x: sx, y: this.y, z, vx: Math.cos(ang) * pr.speed, vy: Math.sin(ang) * pr.speed,
      dmg: pr.dmg, r: pr.r || 16, kind: pr.kind, homing: pr.homing || 0, life: pr.life || 3.5,
      destructible: pr.destructible !== false, heavy: pr.heavy,
    }));
    Sound.play(pr.kind === 'arrow' ? 'arrow' : pr.kind === 'fireball' || pr.kind === 'purple' ? 'fireball' : 'shoot');
  }

  draw(ctx, camX) {
    if (this.state === 'attack' && this.windup > 0) {
      txt(ctx, '!', this.x - camX, this.y - this.z - this.h - 40, 22, '#ff4040', 'center');
    }
    super.draw(ctx, camX);
    if (this.hpShow > 0 && !this.dead && !this.boss) {
      const bw = 60, sx = this.x - camX - bw / 2, sy = this.y - this.z - this.h - 22;
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(sx - 2, sy - 2, bw + 4, 9);
      ctx.fillStyle = '#ff3b4a'; ctx.fillRect(sx, sy, bw * Math.max(0, this.hp / this.maxHp), 5);
    }
  }
}

// ---------------- behaviours ----------------
function sideTarget(e, p, dist) {
  const side = e.x < p.x ? -1 : 1;
  return { x: p.x + side * dist, y: p.y + e.yOff };
}

function meleeSlots(game) {
  let n = 0;
  for (const e of game.enemies) if (!e.dead && e.state === 'attack' && !e.boss) n++;
  return n;
}

const ENEMY_AI = {
  melee(e, dt, game) {
    const p = game.player, atk = e.def.attack;
    if (e.state === 'attack') { e.runAttack(dt, game); return; }
    e.dir = sign(p.x - e.x);
    const dx = Math.abs(p.x - e.x), dy = Math.abs(p.y - e.y);
    if (e.cool <= 0 && dx < atk.range * 0.9 && dy < 26 && p.state !== 'dead' && meleeSlots(game) < 3) {
      e.startAttack(atk);
      return;
    }
    const t = sideTarget(e, p, atk.range * 0.7);
    const d = e.moveToward(t.x, t.y, dt);
    if (d > 8) { e.setWalk(); e.updateAnim(dt); }
    else e.updateAnim(dt * 0.3);
  },

  ranged(e, dt, game) {
    const p = game.player, atk = e.def.attack;
    if (e.state === 'attack') { e.runAttack(dt, game); return; }
    e.dir = sign(p.x - e.x);
    const dx = Math.abs(p.x - e.x), dy = Math.abs(p.y - e.y);
    const [mn, mx] = e.def.pref;
    const onScreen = e.x > game.camX + 30 && e.x < game.camX + W - 30;
    if (e.cool <= 0 && dx > mn * 0.7 && dx < mx * 1.2 && dy < 40 && onScreen && p.state !== 'dead') {
      e.startAttack(atk);
      return;
    }
    const want = clamp(dx, mn, mx);
    const t = sideTarget(e, p, want);
    // ranged enemies also stay on screen
    t.x = clamp(t.x, game.camX + 70, game.camX + W - 70);
    const d = e.moveToward(t.x, t.y, dt);
    if (d > 8) { e.setWalk(); e.updateAnim(dt); } else e.updateAnim(dt * 0.4);
  },

  caster(e, dt, game) {
    const p = game.player;
    if (e.state === 'attack') {
      e.runAttack(dt, game, () => {
        Sound.play('poison');
        game.addHazard(new AreaHazard({ x: p.x + p.vx * 0.3, y: p.y, kind: 'poison', delay: 0.6, life: 2.6, dmg: 4, tick: 0.45, r: 85 }));
      });
      return;
    }
    ENEMY_AI.ranged(e, dt, game);
  },

  mimic(e, dt, game) { ENEMY_AI.melee(e, dt, game); },

  flyer(e, dt, game) {
    const p = game.player, d = e.def;
    if (e.state === 'swoop') {
      e.updateAnim(dt);
      const k = e.stateT / 0.55;
      e.x += e.swoopVx * dt; e.y += e.swoopVy * dt;
      e.z = lerp(e.baseZ, 22, Math.sin(Math.min(1, k) * Math.PI));
      if (!e.hitDone && Math.abs(p.x - e.x) < 50 && Math.abs(p.y - e.y) < 30 && p.z < e.z + 60) {
        e.hitDone = true;
        p.takeHit(d.attack.dmg, sign(e.swoopVx), 140, false);
      }
      if (e.stateT > 0.55) { e.state = 'move'; e.stateT = 0; e.cool = d.attack.cooldown * rand(0.8, 1.3); e.setWalk(); }
      return;
    }
    if (e.state === 'attack') {
      e.runAttack(dt, game);
      return;
    }
    e.z = e.baseZ + Math.sin(e.ph * 3) * 12;
    e.dir = sign(p.x - e.x);
    const dx = Math.abs(p.x - e.x), dy = Math.abs(p.y - e.y);
    if (e.cool <= 0 && p.state !== 'dead') {
      if (d.ranged && dx > 260 && dy < 40) {
        e.startAttack(Object.assign({}, d.ranged, { cooldown: d.ranged.cooldown }));
        return;
      }
      if (dx < 230 && dy < 60) {
        e.state = 'swoop'; e.stateT = 0; e.hitDone = false;
        const tx = p.x + sign(p.x - e.x) * 60;
        e.swoopVx = (tx - e.x) / 0.55; e.swoopVy = (p.y - e.y) / 0.55;
        e.setAnim(d.attack.anim, d.attack.fps, true, null, true);
        Sound.play('swing');
        return;
      }
    }
    const t = sideTarget(e, p, d.ranged ? 320 : 170);
    t.y += Math.sin(e.ph) * 30;
    e.moveToward(t.x, t.y, dt);
    e.updateAnim(dt);
  },

  ghost(e, dt, game) {
    const p = game.player, d = e.def;
    e.z = e.baseZ + Math.sin(e.ph * 2) * 10;
    if (e.state === 'fadeout') {
      e.alpha = Math.max(0, d.alpha * (1 - e.stateT / 0.4));
      if (e.stateT > 0.45) {
        const side = Math.random() < 0.5 ? -1 : 1;
        e.x = clamp(p.x + side * 170, game.camX + 80, game.camX + W - 80);
        e.y = clamp(p.y + rand(-30, 30), FLOOR_TOP + 20, FLOOR_BOTTOM);
        e.state = 'fadein'; e.stateT = 0;
      }
      return;
    }
    if (e.state === 'fadein') {
      e.alpha = Math.min(d.alpha, d.alpha * e.stateT / 0.4);
      if (e.stateT > 0.4) { e.state = 'move'; e.stateT = 0; e.cool = 0.5; e.setWalk(); }
      return;
    }
    if (e.state === 'attack') {
      if (e.phase === 'main' && e.frame === 1 && !e.screamed) {
        e.screamed = true; Sound.play('scream');
        for (let i = 0; i < 3; i++) setTimeout(() => Particles.ring(e.x + e.dir * (60 + i * 50), e.y, e.z + 60, 'rgba(180,255,255,0.8)', 40 + i * 25), i * 80);
      }
      if (!e.runAttack(dt, game)) e.screamed = false;
      return;
    }
    e.teleT = (e.teleT || rand(3, 5)) - dt;
    if (e.teleT <= 0) { e.teleT = rand(4, 6); e.state = 'fadeout'; e.stateT = 0; e.setAnim('fade', 6, false, null, true); return; }
    ENEMY_AI.melee(e, dt, game);
  },

  beam(e, dt, game) {
    const p = game.player, d = e.def;
    e.z = e.baseZ + Math.sin(e.ph * 2.5) * 10;
    if (e.state === 'charge') {
      e.updateAnim(dt);
      if (e.stateT > 0.85) {
        e.state = 'laser'; e.stateT = 0; e.hitDone = false;
        e.setAnim('laser', 1, false, null, true);
        Sound.play('laser');
        game.shake(4, 0.3);
      }
      return;
    }
    if (e.state === 'laser') {
      if (!e.hitDone && e.stateT > 0.05) {
        const inFront = e.dir > 0 ? p.x > e.x : p.x < e.x;
        if (inFront && Math.abs(p.x - e.x) < 950 && Math.abs(p.y - e.y) < 30 && p.z < e.z + 60) {
          e.hitDone = true;
          p.takeHit(d.attack.dmg, e.dir, 200, false, 'laser');
        }
      }
      if (e.stateT > 0.5) { e.state = 'move'; e.stateT = 0; e.cool = d.attack.cooldown * rand(0.85, 1.2); e.setWalk(); }
      return;
    }
    e.dir = sign(p.x - e.x);
    const dx = Math.abs(p.x - e.x), dy = Math.abs(p.y - e.y);
    const onScreen = e.x > game.camX + 40 && e.x < game.camX + W - 40;
    if (e.cool <= 0 && dy < 14 && dx > 200 && dx < 700 && onScreen && p.state !== 'dead') {
      e.state = 'charge'; e.stateT = 0;
      e.setAnim('charge', 4, false, null, true);
      Sound.play('charge');
      return;
    }
    const t = sideTarget(e, p, clamp(dx, d.pref[0], d.pref[1]));
    t.x = clamp(t.x, game.camX + 80, game.camX + W - 80);
    t.y = p.y;
    e.moveToward(t.x, t.y, dt);
    e.updateAnim(dt);
  },

  charger(e, dt, game) {
    const p = game.player, d = e.def;
    if (e.state === 'windupCharge') {
      e.updateAnim(dt);
      e.flash = Math.max(e.flash, 0.3 + Math.sin(e.stateT * 40) * 0.2);
      if (e.stateT > 0.5) {
        e.state = 'dash'; e.stateT = 0; e.hitDone = false;
        e.setAnim('fly', 1, false, [5], true);
        Sound.play('swing');
      }
      return;
    }
    if (e.state === 'dash') {
      e.x += e.dir * 640 * dt;
      if (Math.random() < 0.6) Particles.add({ x: e.x - e.dir * 50, y: e.y, z: e.z + rand(20, 90), vx: -e.dir * 200, life: 0.25, size: rand(2, 4), color: '#cfcfd8', kind: 'spark' });
      if (!e.hitDone && Math.abs(p.x - e.x) < 60 && Math.abs(p.y - e.y) < 32 && p.z < e.z + e.h) {
        e.hitDone = true;
        p.takeHit(d.attack.dmg, e.dir, 300, true);
      }
      const past = e.dir > 0 ? e.x > p.x + 220 : e.x < p.x - 220;
      if (e.stateT > 1 || past || e.x < game.camX - 60 || e.x > game.camX + W + 60) {
        e.state = 'move'; e.stateT = 0; e.cool = d.attack.cooldown * rand(0.9, 1.4); e.setWalk();
      }
      return;
    }
    if (e.state === 'attack') { e.runAttack(dt, game); return; }
    e.z = e.baseZ + Math.sin(e.ph * 2) * 8;
    e.dir = sign(p.x - e.x);
    const dx = Math.abs(p.x - e.x), dy = Math.abs(p.y - e.y);
    if (e.cool <= 0 && p.state !== 'dead') {
      if (dx < 130 && dy < 26) { e.startAttack(d.attack); return; }
      if (dx > 260 && dy < 20) {
        e.state = 'windupCharge'; e.stateT = 0;
        e.setAnim('fly', 6, false, [2, 3], true);
        return;
      }
    }
    const t = sideTarget(e, p, 340);
    t.x = clamp(t.x, game.camX + 80, game.camX + W - 80);
    t.y = p.y;
    e.moveToward(t.x, t.y, dt);
    e.updateAnim(dt);
  },
};
