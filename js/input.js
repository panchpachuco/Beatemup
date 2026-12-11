'use strict';
// Keyboard, gamepad and touch input merged into one virtual controller.
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  KeyJ: 'attack', KeyZ: 'attack', KeyK: 'jump', KeyX: 'jump', Space: 'jump',
  KeyL: 'special', KeyC: 'special', Escape: 'pause', KeyP: 'pause',
  Enter: 'confirm', NumpadEnter: 'confirm', Backspace: 'back',
};
const BUTTONS = ['left', 'right', 'up', 'down', 'attack', 'jump', 'special', 'pause', 'confirm', 'back'];

const Input = {
  keys: {}, state: {}, prev: {}, x: 0, y: 0,
  touchActive: false, touches: new Map(), stick: null, taps: [], canvas: null,
  pad: {}, usingPad: false,

  // touch layout in canvas coordinates
  layout: {
    attack: { x: 1150, y: 600, r: 72 },
    jump: { x: 1010, y: 640, r: 56 },
    special: { x: 1172, y: 448, r: 50 },
    pause: { x: 1236, y: 44, r: 30 },
  },
  stickRadius: 74,

  init(canvas) {
    this.canvas = canvas;
    window.addEventListener('keydown', (e) => {
      const b = KEYMAP[e.code];
      if (b) { this.keys[b] = true; e.preventDefault(); }
      if (e.code === 'Enter' || e.code === 'Space') this.keys.confirm = true;
      this.touchActive = false;
      Sound.unlock();
    });
    window.addEventListener('keyup', (e) => {
      const b = KEYMAP[e.code];
      if (b) this.keys[b] = false;
      if (e.code === 'Enter' || e.code === 'Space') this.keys.confirm = false;
    });
    window.addEventListener('blur', () => { this.keys = {}; this.touches.clear(); this.stick = null; });

    const opts = { passive: false };
    canvas.addEventListener('pointerdown', (e) => this.onDown(e), opts);
    canvas.addEventListener('pointermove', (e) => this.onMove(e), opts);
    canvas.addEventListener('pointerup', (e) => this.onUp(e), opts);
    canvas.addEventListener('pointercancel', (e) => this.onUp(e), opts);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  },

  toCanvas(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * 1280, y: (e.clientY - r.top) / r.height * 720 };
  },

  onDown(e) {
    e.preventDefault();
    Sound.unlock();
    const p = this.toCanvas(e);
    if (e.pointerType === 'touch' || e.pointerType === 'pen') this.touchActive = true;
    try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    this.taps.push(p);
    if (this.touchActive && !this.fsTried && typeof Game !== 'undefined' && Game.state === 'title') {
      this.fsTried = true;
      const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req && !document.fullscreenElement) {
        try {
          const pr = req.call(el);
          if (pr && pr.then) pr.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (err) { /* ignore */ } }).catch(() => {});
        } catch (err) { /* ignore */ }
      }
    }
    let role = null;
    if (this.touchActive) {
      for (const k of ['attack', 'jump', 'special', 'pause']) {
        const b = this.layout[k];
        if (Math.hypot(p.x - b.x, p.y - b.y) < b.r * 1.25) { role = k; break; }
      }
      if (!role && p.x < 640 && !this.stick) {
        role = 'stick';
        this.stick = { id: e.pointerId, ox: p.x, oy: p.y, x: p.x, y: p.y };
      }
    }
    this.touches.set(e.pointerId, { role, x: p.x, y: p.y });
  },

  onMove(e) {
    const t = this.touches.get(e.pointerId);
    if (!t) return;
    e.preventDefault();
    const p = this.toCanvas(e);
    t.x = p.x; t.y = p.y;
    if (t.role === 'stick' && this.stick) {
      const s = this.stick;
      let dx = p.x - s.ox, dy = p.y - s.oy;
      const d = Math.hypot(dx, dy), R = this.stickRadius;
      if (d > R * 1.6) { // drag the stick origin along
        s.ox = p.x - dx / d * R * 1.6; s.oy = p.y - dy / d * R * 1.6;
      }
      s.x = p.x; s.y = p.y;
    }
  },

  onUp(e) {
    const t = this.touches.get(e.pointerId);
    if (t && t.role === 'stick') this.stick = null;
    this.touches.delete(e.pointerId);
  },

  pollPad() {
    this.pad = {};
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      const b = (i) => gp.buttons[i] && gp.buttons[i].pressed;
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      const p = this.pad;
      p.left = p.left || b(14) || ax < -0.4;
      p.right = p.right || b(15) || ax > 0.4;
      p.up = p.up || b(12) || ay < -0.4;
      p.down = p.down || b(13) || ay > 0.4;
      p.attack = p.attack || b(2) || b(1) || b(5) || b(7);
      p.jump = p.jump || b(0);
      p.special = p.special || b(3) || b(4) || b(6);
      p.pause = p.pause || b(9);
      p.confirm = p.confirm || b(0) || b(9);
      p.back = p.back || b(1) || b(8);
      if (Math.abs(ax) > 0.25 || Math.abs(ay) > 0.25) { p.ax = ax; p.ay = ay; }
      if (gp.buttons.some((bt) => bt.pressed) || p.ax !== undefined) { this.usingPad = true; this.touchActive = false; }
    }
  },

  update() {
    this.pollPad();
    this.prev = this.state;
    const s = {};
    for (const b of BUTTONS) s[b] = !!(this.keys[b] || this.pad[b]);
    // touch buttons
    for (const t of this.touches.values()) {
      if (t.role && t.role !== 'stick') s[t.role] = true;
    }
    let x = (s.right ? 1 : 0) - (s.left ? 1 : 0);
    let y = (s.down ? 1 : 0) - (s.up ? 1 : 0);
    if (this.pad.ax !== undefined) { x = this.pad.ax; y = this.pad.ay; }
    if (this.stick) {
      const dx = (this.stick.x - this.stick.ox) / this.stickRadius;
      const dy = (this.stick.y - this.stick.oy) / this.stickRadius;
      const m = Math.hypot(dx, dy);
      if (m > 0.22) {
        const k = Math.min(1, m) / m;
        x = dx * k; y = dy * k;
        if (x < -0.5) s.left = true; if (x > 0.5) s.right = true;
        if (y < -0.5) s.up = true; if (y > 0.5) s.down = true;
      }
    }
    const m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    this.x = x; this.y = y;
    this.state = s;
  },

  down(b) { return !!this.state[b]; },
  hit(b) { return !!this.state[b] && !this.prev[b]; },
  confirmHit() { return this.hit('confirm') || this.hit('attack'); },
  consumeTaps() { const t = this.taps; this.taps = []; return t; },
};
