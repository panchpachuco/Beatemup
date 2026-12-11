'use strict';
// Asset loading and sprite drawing helpers.
const Assets = {
  sprites: {},   // name -> { img, white, tint, data }
  tiles: {},
  ui: {},
  total: 0, loaded: 0, ready: false,

  loadImage(src) {
    this.total++;
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { this.loaded++; resolve(img); };
      img.onerror = () => { this.loaded++; console.warn('failed', src); resolve(null); };
      img.src = src;
    });
  },

  async loadAll() {
    const jobs = [];
    for (const name of Object.keys(window.SPRITE_DATA)) {
      jobs.push(this.loadImage('assets/sprites/' + name + '.webp').then((img) => {
        this.sprites[name] = { img, data: window.SPRITE_DATA[name], white: null, tint: null };
      }));
    }
    for (const name of window.TILE_NAMES) {
      jobs.push(this.loadImage('assets/tiles/' + name + '.webp').then((img) => { this.tiles[name] = img; }));
    }
    jobs.push(this.loadImage('assets/ui/title.jpg').then((img) => { this.ui.title = img; }));
    const font = document.fonts ? Promise.all([
      document.fonts.load('16px PressStart', 'ABC'),
      document.fonts.load('16px PressStart', 'АБВ'),
    ]).catch(() => null) : Promise.resolve();
    await Promise.all(jobs.concat([font]));
    for (const name of Object.keys(this.sprites)) {
      const s = this.sprites[name];
      if (!s.img) continue;
      s.white = this.tinted(s.img, '#ffffff', 1);
    }
    const hero = this.sprites.hero;
    if (hero && hero.img) {
      hero.tint = this.tinted(hero.img, '#c04dff', 0.5);
      hero.fire = this.tinted(hero.img, '#ff6a2a', 0.28);
    }
    this.ready = true;
  },

  tinted(img, color, alpha) {
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    return c;
  },

  anim(name, anim) {
    const s = this.sprites[name];
    return s ? s.data.anims[anim] : null;
  },
};

// Draw one frame of a sprite. (x, y) is the anchor: centre of the feet.
// opts: { flip, scale, alpha, flash (0..1 white overlay), variant: 'tint'|'fire' }
function drawSprite(ctx, name, frameIdx, x, y, opts = {}) {
  const s = Assets.sprites[name];
  if (!s || !s.img) return;
  const f = s.data.frames[frameIdx];
  if (!f) return;
  const sc = (opts.scale || 1) * s.data.scale;
  const [fx, fy, fw, fh, ox, oy] = f;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (opts.flip) ctx.scale(-1, 1);
  if (opts.rot) ctx.rotate(opts.rot);
  ctx.globalAlpha = opts.alpha === undefined ? 1 : opts.alpha;
  const src = (opts.variant && s[opts.variant]) || s.img;
  ctx.drawImage(src, fx, fy, fw, fh, ox * sc, oy * sc, fw * sc, fh * sc);
  if (opts.flash > 0 && s.white) {
    ctx.globalAlpha = Math.min(1, opts.flash) * (opts.alpha === undefined ? 1 : opts.alpha);
    ctx.drawImage(s.white, fx, fy, fw, fh, ox * sc, oy * sc, fw * sc, fh * sc);
  }
  ctx.restore();
}

// Bounding box of a frame relative to the anchor (scaled), used for hit boxes and layout.
function frameBox(name, frameIdx, scale = 1) {
  const s = Assets.sprites[name];
  if (!s) return { x: -30, y: -100, w: 60, h: 100 };
  const f = s.data.frames[frameIdx];
  const sc = scale * s.data.scale;
  return { x: f[4] * sc, y: f[5] * sc, w: f[2] * sc, h: f[3] * sc };
}

// ---------- text helpers (pixel font) ----------
function txt(ctx, s, x, y, size = 16, color = '#fff', align = 'left', shadow = true) {
  ctx.font = size + 'px PressStart, monospace';
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  if (shadow) {
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillText(s, x + Math.max(2, size / 8), y + Math.max(2, size / 8));
  }
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

// Big title text with outline + vertical gradient, like the reference logo.
function bigText(ctx, s, x, y, size, c1, c2, outline = '#2a0b3d', align = 'center') {
  ctx.font = size + 'px PressStart, monospace';
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, size / 5);
  ctx.strokeStyle = outline;
  ctx.strokeText(s, x, y + size * 0.08);
  ctx.strokeText(s, x, y);
  const g = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
  g.addColorStop(0, c1); g.addColorStop(0.5, c1); g.addColorStop(0.52, c2); g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillText(s, x, y);
}

function fitText(ctx, s, maxW, size) {
  ctx.font = size + 'px PressStart, monospace';
  while (size > 8 && ctx.measureText(s).width > maxW) { size -= 2; ctx.font = size + 'px PressStart, monospace'; }
  return size;
}
