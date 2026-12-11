'use strict';
// Level backgrounds, hazards and particles.
const W = 1280, H = 720;
const FLOOR_TOP = 468, FLOOR_BOTTOM = 702;

function hash(n) { n = (n << 13) ^ n; return ((n * (n * n * 15731 + 789221) + 1376312589) & 0x7fffffff) / 0x7fffffff; }
function rand(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function sign(v) { return v < 0 ? -1 : 1; }

const THEMES = {
  dungeon: { torch: 'p', tint: '#d9c8ff', ambient: 'dust', glow: 'rgba(190,90,255,', fog: 'rgba(60,20,90,0.18)', floorDark: 0.5 },
  crypt: { torch: 'p', tint: '#9cc3ff', ambient: 'snow', glow: 'rgba(120,170,255,', fog: 'rgba(120,180,255,0.14)', floorDark: 0.45, frost: true },
  inferno: { torch: 'o', tint: '#ffb08a', ambient: 'ember', glow: 'rgba(255,120,40,', fog: 'rgba(255,80,20,0.16)', floorDark: 0.45, lava: true },
};

class World {
  constructor(level) {
    this.level = level;
    this.theme = THEMES[level.theme];
    this.length = level.length;
    this.time = 0;
    this.buildWall();
    this.buildFloor();
    this.decor = [];
    // pillars / torches / doors on a mid layer (parallax 0.85)
    const span = this.length * 0.85 + W;
    for (let i = 0, x = 160; x < span; i++, x += 470 + hash(i * 7) * 120) {
      const r = hash(i * 13 + level.seed);
      const pillar = r < 0.15 ? 'pillar2' : r < 0.55 ? 'pillar0' : r < 0.8 ? 'pillar1' : 'pillar4';
      this.decor.push({ kind: 'pillar', x, img: pillar });
      const tx = x + 230 + hash(i * 3) * 30;
      if (hash(i * 5 + 1) < 0.25) this.decor.push({ kind: 'door', x: tx - 50 });
      else if (hash(i * 5 + 2) < 0.35) this.decor.push({ kind: 'chains', x: tx - 20 });
      this.decor.push({ kind: 'torch', x: tx, ph: hash(i) * 10 });
    }
  }

  buildWall() {
    const T = 120, cols = 12, rows = 4;
    const c = document.createElement('canvas');
    c.width = cols * T; c.height = rows * T;
    const g = c.getContext('2d');
    const plain = ['wall00', 'wall01', 'wall10', 'wall11', 'wall13', 'wall23'];
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const h = hash(r * 31 + k * 17 + this.level.seed);
        let name = plain[Math.floor(h * plain.length)];
        if (r === rows - 1 && h > 0.86) name = 'wall20';
        else if (r === 1 && h > 0.9) name = 'wall21';
        const img = Assets.tiles[name];
        if (img) g.drawImage(img, k * T, r * T, T, T);
      }
    }
    // darken toward the top for depth
    const gr = g.createLinearGradient(0, 0, 0, c.height);
    gr.addColorStop(0, 'rgba(6,4,14,0.82)');
    gr.addColorStop(1, 'rgba(6,4,14,0.45)');
    g.fillStyle = gr;
    g.fillRect(0, 0, c.width, c.height);
    this.wall = c;
  }

  buildFloor() {
    const c = document.createElement('canvas');
    const fh = H - FLOOR_TOP + 20;
    c.width = 960; c.height = fh;
    const g = c.getContext('2d');
    const names = ['wall00', 'wall01', 'wall11', 'wall13', 'wall23'];
    let y = 0, row = 0;
    while (y < fh) {
      const th = 54 + row * 14;
      const tw = th * 1.25;
      const off = (row % 2) * tw * 0.5;
      for (let x = -tw; x < c.width + tw; x += tw) {
        const img = Assets.tiles[names[Math.floor(hash(row * 9 + Math.round(x)) * names.length)]];
        if (img) g.drawImage(img, x + off, y, tw, th);
      }
      y += th; row++;
    }
    const gr = g.createLinearGradient(0, 0, 0, fh);
    gr.addColorStop(0, 'rgba(5,4,12,0.7)');
    gr.addColorStop(0.3, `rgba(5,4,12,${this.theme.floorDark})`);
    gr.addColorStop(1, 'rgba(5,4,12,0.15)');
    g.fillStyle = gr;
    g.fillRect(0, 0, c.width, fh);
    this.floor = c;
  }

  update(dt) { this.time += dt; }

  drawBack(ctx, camX) {
    const t = this.time;
    // far wall (parallax 0.5)
    const wx = -((camX * 0.5) % this.wall.width);
    for (let x = wx; x < W; x += this.wall.width) ctx.drawImage(this.wall, Math.floor(x), -12);
    // mid layer decor (parallax 0.85)
    const mx = camX * 0.85;
    for (const d of this.decor) {
      const sx = d.x - mx;
      if (sx < -260 || sx > W + 260) continue;
      if (d.kind === 'pillar') {
        const img = Assets.tiles[d.img];
        if (!img) continue;
        const h = d.img === 'pillar4' ? 340 : 470;
        const w = img.width * (h / img.height);
        ctx.drawImage(img, sx - w / 2, FLOOR_TOP + 6 - h, w, h);
        ctx.fillStyle = 'rgba(8,6,16,0.35)';
        ctx.fillRect(sx - w / 2, FLOOR_TOP + 6 - h, w, h);
      } else if (d.kind === 'door') {
        const img = Assets.tiles.door;
        if (img) { const dw = 130, dh = dw * img.height / img.width; ctx.drawImage(img, sx, FLOOR_TOP + 4 - dh, dw, dh); }
      } else if (d.kind === 'chains') {
        const img = Assets.tiles.chains;
        if (img) ctx.drawImage(img, sx, 40, 70, 150);
      }
    }
    // torch glows (additive) then torches
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const d of this.decor) {
      if (d.kind !== 'torch') continue;
      const sx = d.x - mx;
      if (sx < -200 || sx > W + 200) continue;
      const fl = 0.75 + Math.sin(t * 9 + d.ph) * 0.1 + Math.sin(t * 23 + d.ph * 2) * 0.07;
      const r = 150 * fl;
      const gr = ctx.createRadialGradient(sx, 200, 4, sx, 200, r);
      gr.addColorStop(0, this.theme.glow + (0.5 * fl) + ')');
      gr.addColorStop(1, this.theme.glow + '0)');
      ctx.fillStyle = gr;
      ctx.fillRect(sx - r, 200 - r, r * 2, r * 2);
    }
    ctx.restore();
    for (const d of this.decor) {
      if (d.kind !== 'torch') continue;
      const sx = d.x - mx;
      if (sx < -80 || sx > W + 80) continue;
      const fr = Math.floor(t * 8 + d.ph) % 4;
      const img = Assets.tiles['torch' + this.theme.torch + fr];
      if (img) ctx.drawImage(img, sx - 34, 168, 68, 68 * img.height / img.width);
    }
    // ground: back edge + floor (parallax 1)
    const fx = -(camX % this.floor.width);
    for (let x = fx; x < W; x += this.floor.width) ctx.drawImage(this.floor, Math.floor(x), FLOOR_TOP - 20);
    // wall base shadow
    const sg = ctx.createLinearGradient(0, FLOOR_TOP - 40, 0, FLOOR_TOP + 30);
    sg.addColorStop(0, 'rgba(0,0,0,0)');
    sg.addColorStop(0.6, 'rgba(0,0,0,0.55)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, FLOOR_TOP - 40, W, 70);
    // stone kerb between wall and floor
    ctx.fillStyle = '#17131f';
    ctx.fillRect(0, FLOOR_TOP - 24, W, 8);
    ctx.fillStyle = 'rgba(160,150,190,0.18)';
    ctx.fillRect(0, FLOOR_TOP - 24, W, 2);
    // props along the wall base (parallax 1)
    for (let i = Math.floor(camX / 340) - 1; i < camX / 340 + 6; i++) {
      const h = hash(i * 11 + 3 + this.level.seed);
      if (h < 0.55) continue;
      const name = h < 0.7 ? 'barrel' : h < 0.8 ? 'barrel2' : h < 0.9 ? 'crate' : 'bones';
      const img = Assets.tiles[name];
      if (!img) continue;
      const sx = i * 340 + hash(i * 2) * 140 - camX;
      const pw = name === 'bones' ? 90 : name === 'crate' ? 62 : 58, ph = pw * img.height / img.width;
      ctx.drawImage(img, sx, FLOOR_TOP - 14 - ph + (name === 'bones' ? 10 : 0), pw, ph);
    }
    if (this.theme.lava) {
      // lava glow from below the floor
      const lg = ctx.createLinearGradient(0, H - 90, 0, H);
      lg.addColorStop(0, 'rgba(255,90,20,0)');
      lg.addColorStop(1, `rgba(255,90,20,${0.22 + Math.sin(t * 2) * 0.06})`);
      ctx.fillStyle = lg;
      ctx.fillRect(0, H - 90, W, 90);
    }
  }

  // colour grade the background only
  grade(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = this.theme.tint;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  drawFront(ctx) {
    ctx.fillStyle = this.theme.fog;
    ctx.fillRect(0, 0, W, H);
  }
}

// ---------------- hazards ----------------
class SpikeTrap {
  constructor(x, y, offset = 0) {
    this.x = x; this.y = y; this.w = 130; this.h = 56;
    this.t = offset; this.cycle = 3.2; this.state = 'down';
  }
  update(dt, game) {
    this.t = (this.t + dt) % this.cycle;
    const prev = this.state;
    this.state = this.t < 1.7 ? 'down' : this.t < 2.2 ? 'warn' : 'up';
    if (this.state === 'up' && prev !== 'up' && Math.abs(this.x - game.player.x) < 700) Sound.play('spike');
    if (this.state === 'up') {
      const p = game.player;
      if (p.z < 18 && Math.abs(p.x - this.x) < this.w / 2 && Math.abs(p.y - this.y) < this.h / 2) {
        p.takeHit(12, p.x < this.x ? -1 : 1, 120, false, 'spike');
      }
      for (const e of game.enemies) {
        if (!e.flying && !e.dead && !e.boss && e.z < 18 && Math.abs(e.x - this.x) < this.w / 2 && Math.abs(e.y - this.y) < this.h / 2) {
          e.takeHit(8 * dt * 6, 0, 0, false);
        }
      }
    }
  }
  draw(ctx, camX) {
    const sx = this.x - camX;
    if (sx < -200 || sx > W + 200) return;
    const fr = this.state === 'down' ? 'spike0' : this.state === 'warn' ? 'spike1' : 'spike2';
    const img = Assets.tiles[fr];
    if (!img) return;
    const w = this.w, h = w * img.height / img.width;
    let jx = 0;
    if (this.state === 'warn') jx = Math.sin(this.t * 80) * 2;
    ctx.drawImage(img, sx - w / 2 + jx, this.y - h + 14, w, h);
  }
}

class LavaPool {
  constructor(x, y, w, h) { this.x = x; this.y = y; this.w = w; this.h = h; this.seed = Math.random() * 10; }
  update(dt, game) {
    const p = game.player;
    if (p.z < 6 && Math.abs(p.x - this.x) < this.w / 2 - 10 && Math.abs(p.y - this.y) < this.h / 2 - 6) {
      p.takeHit(8, 0, 0, false, 'lava');
    }
  }
  draw(ctx, camX, t) {
    const sx = this.x - camX;
    if (sx < -this.w || sx > W + this.w) return;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(sx, this.y, this.w / 2, this.h / 2, 0, 0, Math.PI * 2);
    ctx.clip();
    const a = Assets.tiles.lava10, b = Assets.tiles.lava00;
    const ts = 110;
    const ox = (t * 14) % ts;
    for (let x = sx - this.w / 2 - ts; x < sx + this.w / 2 + ts; x += ts) {
      for (let y = this.y - this.h / 2 - 10; y < this.y + this.h / 2; y += ts * 0.6) {
        if (a) ctx.drawImage(a, x + ox, y, ts, ts * 0.6);
        if (b) { ctx.globalAlpha = 0.5 + Math.sin(t * 2 + x * 0.01 + this.seed) * 0.4; ctx.drawImage(b, x + ox, y, ts, ts * 0.6); ctx.globalAlpha = 1; }
      }
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(40,20,10,0.9)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(sx, this.y, this.w / 2, this.h / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (Math.random() < 0.08) Particles.ember(this.x + rand(-this.w / 2, this.w / 2) * 0.8, this.y, 0);
  }
}

// lingering area damage: poison clouds, fire eruptions, ice spikes
class AreaHazard {
  constructor(o) {
    Object.assign(this, { delay: 0, life: 1, t: 0, dmg: 10, tick: 0.5, r: 70, kind: 'poison', hitT: 0, heavy: false }, o);
  }
  update(dt, game) {
    this.t += dt;
    if (this.t > this.delay + this.life) { this.dead = true; return; }
    if (this.t < this.delay) return;
    if (this.kind === 'fire' && !this.boomed) { this.boomed = true; Sound.play('explode'); game.shake(8, 0.3); }
    if (this.kind === 'ice' && !this.boomed) { this.boomed = true; Sound.play('freeze'); }
    this.hitT -= dt;
    const p = game.player;
    if (this.hitT <= 0 && p.z < (this.kind === 'poison' ? 120 : 60) && Math.abs(p.x - this.x) < this.r && Math.abs(p.y - this.y) < this.r * 0.45) {
      p.takeHit(this.dmg, sign(p.x - this.x), this.heavy ? 260 : 60, this.heavy, this.kind);
      this.hitT = this.tick;
    }
    if (this.kind === 'poison' && Math.random() < 0.3) Particles.add({ x: this.x + rand(-this.r, this.r) * 0.7, y: this.y + rand(-12, 12), z: rand(0, 50), vz: 30, life: 0.9, size: rand(10, 22), color: 'rgba(120,230,60,0.35)', kind: 'puff' });
  }
  draw(ctx, camX, t) {
    const sx = this.x - camX;
    if (this.t < this.delay) {
      // telegraph
      const k = this.t / this.delay;
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(this.t * 30);
      ctx.strokeStyle = this.kind === 'ice' ? '#9fe6ff' : this.kind === 'fire' ? '#ff6a2a' : '#8dff5a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(sx, this.y, this.r * k, this.r * 0.42 * k, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }
    const lt = this.t - this.delay;
    const fade = Math.min(1, (this.life - lt) / 0.3);
    if (this.kind === 'poison') {
      ctx.save();
      ctx.globalAlpha = 0.45 * fade;
      const g = ctx.createRadialGradient(sx, this.y - 30, 5, sx, this.y - 30, this.r * 1.2);
      g.addColorStop(0, 'rgba(160,255,80,0.9)');
      g.addColorStop(1, 'rgba(60,140,20,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(sx, this.y - 30, this.r * 1.2, this.r * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (this.kind === 'fire') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fade;
      const hgt = 220 * Math.min(1, lt * 6);
      const g = ctx.createLinearGradient(0, this.y - hgt, 0, this.y);
      g.addColorStop(0, 'rgba(255,200,60,0)');
      g.addColorStop(0.4, 'rgba(255,120,30,0.8)');
      g.addColorStop(1, 'rgba(255,240,160,0.95)');
      ctx.fillStyle = g;
      const w = this.r * (0.9 + Math.sin(t * 40) * 0.08);
      ctx.beginPath();
      ctx.moveTo(sx - w, this.y);
      ctx.quadraticCurveTo(sx - w * 0.3, this.y - hgt * 0.6, sx, this.y - hgt);
      ctx.quadraticCurveTo(sx + w * 0.3, this.y - hgt * 0.6, sx + w, this.y);
      ctx.fill();
      ctx.restore();
      if (Math.random() < 0.6) Particles.ember(this.x + rand(-30, 30), this.y, rand(0, 100));
    } else if (this.kind === 'ice') {
      ctx.save();
      ctx.globalAlpha = fade;
      const hgt = 120 * Math.min(1, lt * 8);
      for (let i = -2; i <= 2; i++) {
        const bx = sx + i * 16, h2 = hgt * (1 - Math.abs(i) * 0.22);
        ctx.fillStyle = i % 2 ? '#bff2ff' : '#7fd3ff';
        ctx.beginPath();
        ctx.moveTo(bx - 14, this.y);
        ctx.lineTo(bx + i * 4, this.y - h2);
        ctx.lineTo(bx + 14, this.y);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

// ---------------- particles ----------------
const Particles = {
  list: [],
  ambient: [],
  add(p) {
    p.t = 0;
    p.vx = p.vx || 0; p.vy = p.vy || 0; p.vz = p.vz || 0; p.z = p.z || 0;
    if (this.list.length < 700) this.list.push(p);
  },
  spark(x, y, z, color = '#fff6c0', n = 10, speed = 380) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = rand(0.3, 1) * speed;
      this.add({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(-30, 30), life: rand(0.15, 0.4), size: rand(2, 5), color, kind: 'spark', grav: 600 });
    }
  },
  ember(x, y, z) {
    this.add({ x: x + rand(-10, 10), y, z, vx: rand(-20, 20), vz: rand(60, 160), life: rand(0.6, 1.4), size: rand(2, 4), color: Math.random() < 0.5 ? '#ffb040' : '#ff5a1a', kind: 'spark', grav: -40 });
  },
  dust(x, y, n = 6) {
    for (let i = 0; i < n; i++) this.add({ x: x + rand(-20, 20), y: y + rand(-4, 4), z: rand(0, 10), vx: rand(-80, 80), vz: rand(10, 60), life: rand(0.3, 0.6), size: rand(6, 12), color: 'rgba(180,170,200,0.35)', kind: 'puff' });
  },
  text(x, y, z, s, color = '#fff', size = 16) {
    this.add({ x, y, z, vz: 90, life: 0.8, s, color, size, kind: 'text' });
  },
  ring(x, y, z, color, r = 120) {
    this.add({ x, y, z, life: 0.45, color, size: r, kind: 'ring' });
  },
  update(dt) {
    for (const p of this.list) {
      p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.grav) p.vz -= p.grav * dt;
      if (p.kind === 'puff') { p.vx *= 0.92; p.vz *= 0.95; }
      if (p.kind === 'coin' && p.z < 0) { p.z = 0; p.vz = -p.vz * 0.4; p.vx *= 0.6; }
    }
    this.list = this.list.filter((p) => p.t < p.life);
  },
  draw(ctx, camX) {
    for (const p of this.list) {
      const sx = p.x - camX, sy = p.y - p.z;
      const k = 1 - p.t / p.life;
      if (p.kind === 'spark') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.color;
        ctx.globalAlpha = k;
        ctx.fillRect(sx - p.size / 2, sy - p.size / 2, p.size, p.size);
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === 'puff') {
        ctx.globalAlpha = k;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * (1.5 - k * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'text') {
        ctx.globalAlpha = Math.min(1, k * 2);
        txt(ctx, p.s, sx, sy, p.size, p.color, 'center');
      } else if (p.kind === 'ring') {
        ctx.globalAlpha = k;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 6 * k + 1;
        ctx.beginPath();
        ctx.ellipse(sx, sy, p.size * (1 - k * 0.8), p.size * 0.4 * (1 - k * 0.8), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'shard') {
        ctx.globalAlpha = k;
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(p.t * 10);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  },
  // screen-space ambient (dust motes, snow, embers)
  updateAmbient(dt, kind) {
    const target = kind === 'snow' ? 70 : kind === 'ember' ? 50 : 30;
    while (this.ambient.length < target) {
      this.ambient.push({ x: rand(0, W), y: rand(-H, H), s: rand(1.5, 4), v: rand(0.4, 1), ph: rand(0, 6) });
    }
    for (const a of this.ambient) {
      a.ph += dt;
      if (kind === 'snow') { a.y += 50 * a.v * dt; a.x += Math.sin(a.ph) * 20 * dt - 10 * dt; }
      else if (kind === 'ember') { a.y -= 45 * a.v * dt; a.x += Math.sin(a.ph * 1.3) * 25 * dt; }
      else { a.y -= 6 * a.v * dt; a.x += Math.sin(a.ph * 0.5) * 8 * dt; }
      if (a.y > H + 10) { a.y = -10; a.x = rand(0, W); }
      if (a.y < -10) { a.y = H + 10; a.x = rand(0, W); }
      if (a.x < -10) a.x = W + 10; if (a.x > W + 10) a.x = -10;
    }
  },
  drawAmbient(ctx, kind, camX) {
    ctx.save();
    if (kind === 'ember') ctx.globalCompositeOperation = 'lighter';
    for (const a of this.ambient) {
      const x = ((a.x - camX * 0.2 * a.v) % (W + 20) + W + 20) % (W + 20) - 10;
      ctx.globalAlpha = kind === 'dust' ? 0.25 : 0.7;
      ctx.fillStyle = kind === 'snow' ? '#e6f4ff' : kind === 'ember' ? (a.s > 3 ? '#ff9a3a' : '#ff5a1a') : '#c8b8ff';
      ctx.fillRect(x, a.y, a.s, a.s);
    }
    ctx.restore();
  },
};
