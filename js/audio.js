'use strict';
// Synthesised 8-bit sound effects and chiptune music (WebAudio, no audio files).
const Sound = {
  ctx: null, master: null, sfxGain: null, musicGain: null, noise: null,
  enabled: true, song: null, songName: null, nextTime: 0, step: 0, timer: null,

  init() {
    try { this.enabled = localStorage.getItem('ascent_sound') !== 'off'; } catch (e) { /* ignore */ }
  },

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.55 : 0;
      this.master.connect(this.ctx.destination);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.7;
      this.sfxGain.connect(this.master);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.32;
      this.musicGain.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (this.pendingSong) { const s = this.pendingSong; this.pendingSong = null; this.songName = null; this.playMusic(s); }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  },

  toggle() {
    this.enabled = !this.enabled;
    try { localStorage.setItem('ascent_sound', this.enabled ? 'on' : 'off'); } catch (e) { /* ignore */ }
    if (this.master) this.master.gain.setTargetAtTime(this.enabled ? 0.55 : 0, this.ctx.currentTime, 0.02);
  },

  suspend(on) {
    if (!this.ctx) return;
    if (on) this.ctx.suspend(); else this.ctx.resume();
  },

  // ---------- primitives ----------
  tone(type, f0, f1, dur, vol = 0.3, when = 0, dest = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest || this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  },

  hiss(dur, vol = 0.3, filter = 'lowpass', f0 = 2000, f1 = 400, when = 0, q = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + when;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const fl = this.ctx.createBiquadFilter();
    fl.type = filter; fl.Q.value = q;
    fl.frequency.setValueAtTime(f0, t);
    fl.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(this.sfxGain);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  },

  // ---------- effects ----------
  play(name) {
    if (!this.ctx || !this.enabled) return;
    switch (name) {
      case 'swing': this.hiss(0.14, 0.22, 'bandpass', 900, 3200, 0, 2); break;
      case 'fireswing': this.hiss(0.25, 0.28, 'lowpass', 600, 3000); this.tone('sawtooth', 120, 60, 0.2, 0.08); break;
      case 'hit': this.tone('square', 200, 50, 0.1, 0.22); this.hiss(0.08, 0.25, 'lowpass', 3000, 500); break;
      case 'heavyhit': this.tone('square', 140, 35, 0.2, 0.28); this.hiss(0.16, 0.32, 'lowpass', 2500, 200); break;
      case 'block': this.tone('square', 900, 700, 0.08, 0.15); this.tone('triangle', 1400, 1300, 0.1, 0.1); break;
      case 'die': this.tone('square', 500, 80, 0.3, 0.18); this.hiss(0.3, 0.15, 'lowpass', 1200, 100); break;
      case 'jump': this.tone('square', 260, 620, 0.12, 0.12); break;
      case 'land': this.hiss(0.06, 0.12, 'lowpass', 600, 100); break;
      case 'pickup': [0, 0.07, 0.14].forEach((w, i) => this.tone('square', [784, 988, 1319][i], [784, 988, 1319][i], 0.1, 0.13, w)); break;
      case 'coin': this.tone('square', 988, 988, 0.06, 0.12); this.tone('square', 1319, 1319, 0.18, 0.12, 0.06); break;
      case 'powerup': for (let i = 0; i < 6; i++) this.tone('square', 330 * Math.pow(1.26, i), 330 * Math.pow(1.26, i), 0.09, 0.12, i * 0.06); break;
      case 'hurt': this.tone('sawtooth', 420, 90, 0.22, 0.2); break;
      case 'shoot': this.tone('square', 900, 260, 0.12, 0.1); break;
      case 'arrow': this.hiss(0.1, 0.15, 'highpass', 3000, 6000); this.tone('triangle', 700, 400, 0.08, 0.08); break;
      case 'fireball': this.hiss(0.35, 0.22, 'lowpass', 400, 1800); break;
      case 'laser': this.tone('sawtooth', 1400, 500, 0.5, 0.12); this.tone('square', 700, 260, 0.5, 0.08); break;
      case 'charge': this.tone('triangle', 200, 900, 0.6, 0.1); break;
      case 'explode': this.hiss(0.7, 0.4, 'lowpass', 1600, 60); this.tone('sine', 90, 30, 0.5, 0.35); break;
      case 'roar': this.tone('sawtooth', 110, 50, 0.9, 0.22); this.hiss(0.9, 0.25, 'bandpass', 300, 120, 0, 3); break;
      case 'power': this.tone('sawtooth', 120, 1200, 0.8, 0.14); this.hiss(0.8, 0.2, 'highpass', 800, 6000); this.tone('square', 600, 1800, 0.8, 0.06, 0.1); break;
      case 'chest': this.tone('square', 220, 200, 0.08, 0.18); this.tone('square', 330, 300, 0.08, 0.14, 0.05); break;
      case 'open': [523, 659, 784, 1047].forEach((f, i) => this.tone('square', f, f, 0.12, 0.12, i * 0.08)); break;
      case 'spike': this.tone('square', 1800, 900, 0.05, 0.1); this.hiss(0.08, 0.12, 'highpass', 3000, 5000); break;
      case 'scream': this.tone('sawtooth', 900, 1500, 0.4, 0.1); this.tone('sine', 1200, 600, 0.4, 0.08); break;
      case 'poison': this.hiss(0.5, 0.15, 'bandpass', 500, 1500, 0, 4); break;
      case 'freeze': this.hiss(0.6, 0.18, 'highpass', 2000, 7000); this.tone('triangle', 1600, 2400, 0.4, 0.06); break;
      case 'menu': this.tone('square', 660, 660, 0.05, 0.1); break;
      case 'select': this.tone('square', 660, 660, 0.06, 0.12); this.tone('square', 990, 990, 0.1, 0.12, 0.06); break;
      case 'stomp': this.tone('sine', 70, 30, 0.35, 0.4); this.hiss(0.25, 0.2, 'lowpass', 500, 80); break;
      default: break;
    }
  },

  // ---------- music ----------
  playMusic(name) {
    if (this.songName === name) return;
    this.songName = name;
    if (!this.ctx) { this.pendingSong = name; return; }
    this.stopMusic(true);
    this.songName = name;
    const song = SONGS[name];
    if (!song) return;
    this.song = song;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.timer = setInterval(() => this.schedule(), 30);
  },

  stopMusic(keepName) {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.song = null;
    if (!keepName) this.songName = null;
  },

  schedule() {
    if (!this.song || !this.ctx) return;
    const s = this.song;
    const stepDur = 60 / s.bpm / 2;
    while (this.nextTime < this.ctx.currentTime + 0.15) {
      const len = s.parts.lead.length;
      if (!s.loop && this.step >= len) { this.stopMusic(); return; }
      const i = this.step % len;
      if (this.enabled) {
        this.note(s.parts.lead, i, s.leadWave || 'square', 0.11, stepDur, s.transpose || 0, 0);
        this.note(s.parts.bass, i % s.parts.bass.length, 'triangle', 0.24, stepDur, s.transpose || 0);
        if (s.parts.arp) this.note(s.parts.arp, i % s.parts.arp.length, 'square', 0.04, stepDur * 0.5, s.transpose || 0, 0);
        const dr = s.parts.drums;
        if (dr) this.drum(dr[i % dr.length], this.nextTime);
      }
      this.nextTime += stepDur;
      this.step++;
    }
  },

  note(part, i, wave, vol, stepDur, transpose) {
    const tok = part[i];
    if (!tok || tok === '.' || tok === '-') return;
    let n = 1;
    while (part[(i + n) % part.length] === '-' && n < 16) n++;
    const f = noteFreq(tok, transpose);
    const t = this.nextTime;
    const dur = stepDur * n * 0.92;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.setValueAtTime(vol * 0.8, t + dur * 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.musicGain);
    o.start(t); o.stop(t + dur + 0.02);
  },

  drum(tok, t) {
    if (!tok || tok === '.') return;
    const mk = (type, f0, f1, dur, vol, filt, q = 1) => {
      const s = this.ctx.createBufferSource();
      s.buffer = this.noise;
      const fl = this.ctx.createBiquadFilter();
      fl.type = type; fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur); fl.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(fl); fl.connect(g); g.connect(this.musicGain);
      s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.01);
    };
    if (tok === 'k') {
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      o.connect(g); g.connect(this.musicGain); o.start(t); o.stop(t + 0.16);
    } else if (tok === 's') mk('bandpass', 1800, 900, 0.12, 0.35, null, 0.8);
    else if (tok === 'h') mk('highpass', 7000, 9000, 0.04, 0.12);
  },
};

const NOTE_IDX = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
function noteFreq(tok, transpose) {
  const m = /^([A-G][#b]?)(\d)$/.exec(tok);
  if (!m) return 440;
  const midi = 12 * (parseInt(m[2], 10) + 1) + NOTE_IDX[m[1]] + (transpose || 0);
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function P(s) { return s.trim().split(/\s+/); }

const DUNGEON = {
  lead: P(`D4 - F4 A4 D5 - C5 A4  Bb4 - A4 F4 G4 - - -  C5 - Bb4 A4 G4 - E4 -  A4 - - - E4 F4 G4 -
           D5 - C5 A4 F4 - A4 -  Bb4 - D5 - F5 - E5 D5  C5 - E5 - G5 - F5 E5  D5 - - - A4 - - -`),
  bass: P(`D2 D3 D2 D3 D2 D3 D2 D3  Bb1 Bb2 Bb1 Bb2 Bb1 Bb2 Bb1 Bb2  C2 C3 C2 C3 C2 C3 C2 C3  A1 A2 A1 A2 A1 A2 C#3 A2`),
  drums: P(`k h s h k k s h`),
};
const CRYPT = {
  lead: P(`E5 - - B4 C5 - D5 -  E5 - G5 - F#5 - E5 -  D5 - - A4 B4 - C5 -  B4 - - - - - - -
           E5 - - B4 C5 - D5 -  E5 - G5 - B5 - A5 G5  F#5 - D5 - E5 - C5 -  B4 - - - . . . .`),
  bass: P(`E2 - B2 - E3 - B2 -  C2 - G2 - C3 - G2 -  D2 - A2 - D3 - A2 -  B1 - F#2 - B2 - F#2 -`),
  arp: P(`E4 G4 B4 E5 B4 G4`),
  drums: P(`k . h . s . h .`),
};
const BOSS = {
  lead: P(`E4 E4 G4 E4 A4 E4 Bb4 A4  E4 E4 G4 E4 D5 C5 B4 G4  E4 E4 G4 E4 A4 E4 Bb4 A4  B4 - D5 - E5 - - -`),
  bass: P(`E2 E2 E3 E2 E2 E2 D3 E2  C2 C2 C3 C2 D2 D2 D3 D2`),
  drums: P(`k h s h k s s h`),
};
const TITLE = {
  lead: P(`A4 - - - E5 - - - D5 - C5 - B4 - G4 -  A4 - - - C5 - E5 - A5 - G5 - E5 - - -
           F5 - - - E5 - - - D5 - C5 - B4 - C5 -  B4 - - - G#4 - - - A4 - - - - - - -`),
  bass: P(`A2 - E3 - A2 - E3 -  F2 - C3 - F2 - C3 -  D2 - A2 - D2 - A2 -  E2 - B2 - E2 - G#2 -`),
  arp: P(`A4 C5 E5 A5 E5 C5`),
  drums: P(`k . h . s . h h`),
};

const SONGS = {
  title: { bpm: 112, loop: true, parts: TITLE },
  stage1: { bpm: 132, loop: true, parts: DUNGEON },
  stage2: { bpm: 118, loop: true, parts: CRYPT, leadWave: 'triangle' },
  stage3: { bpm: 148, loop: true, parts: DUNGEON, transpose: 2, leadWave: 'sawtooth' },
  boss: { bpm: 168, loop: true, parts: BOSS },
  clear: { bpm: 200, loop: false, parts: { lead: P(`C5 E5 G5 C6 - G5 C6 - - - . .`), bass: P(`C3 - - - G2 - C3 - - - . .`) } },
  victory: { bpm: 150, loop: true, parts: { lead: P(`C5 - E5 - G5 - C6 - B5 - G5 - A5 - - -  F5 - A5 - C6 - F6 - E6 - C6 - D6 - - -`), bass: P(`C3 - G2 - C3 - G2 -  A2 - E2 - A2 - E2 -  F2 - C3 - F2 - C3 -  G2 - D3 - G2 - B2 -`), drums: P(`k h s h`) } },
  gameover: { bpm: 90, loop: false, parts: { lead: P(`E5 - D5 - C5 - B4 - A4 - - - - - . .`), bass: P(`A2 - - - E2 - - - A1 - - - - - . .`) } },
};

Sound.init();
