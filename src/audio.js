// All sound is synthesised live: a small step sequencer whose key, tempo and kit change per sector, plus effects.
const MODES = { minor: [0, 2, 3, 5, 7, 8, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], harmonic: [0, 2, 3, 5, 7, 8, 11], major: [0, 2, 4, 5, 7, 9, 11] };
const KITS = [
  { bass: 'sawtooth', lead: 'triangle', b: [0, , 0, , 0, , 7, , 0, , 0, , 5, , 3,], l: [0, 2, 4, 7, 4, 2, 4, 2], cut: 700, hat: 2 },
  { bass: 'square', lead: 'sawtooth', b: [0, 0, , 0, , 0, 0, , 0, 0, , 1, , 0, 6,], l: [0, 4, 7, 4, 8, 7, 4, 3], cut: 520, hat: 1 },
  { bass: 'sawtooth', lead: 'square', b: [0, , 0, 0, , 0, , 0, 4, , 4, 4, , 3, , 3], l: [7, 4, 2, 4, 7, 9, 7, 4], cut: 900, hat: 1 },
  { bass: 'square', lead: 'sawtooth', b: [0, , , 0, , , 0, , 1, , , 1, , , 0, 0], l: [0, 1, 4, 5, 7, 5, 4, 1], cut: 600, hat: 2 },
  { bass: 'sawtooth', lead: 'square', b: [0, , 7, , 0, , 7, , 5, , 12, , 4, , 11,], l: [4, 7, 9, 11, 9, 7, 4, 2], cut: 1100, hat: 2 },
];
const PROG = [0, 0, 5, 3, 0, 0, 6, 4];
const hz = (n) => 440 * 2 ** ((n - 69) / 12);

export class Audio {
  constructor() { this.music = 0.6; this.sfx = 0.8; this.on = false; this.step = 0; this.duck = 1; this.intensity = 0; this.onBeat = () => {}; }
  start() {
    if (this.on) { this.ctx.resume(); return; }
    const C = (this.ctx = new (window.AudioContext || window.webkitAudioContext)()); this.on = true;
    this.master = C.createDynamicsCompressor(); this.master.threshold.value = -14; this.master.ratio.value = 5; this.master.connect(C.destination);
    this.mBus = C.createGain(); this.mFilt = C.createBiquadFilter(); this.mFilt.type = 'lowpass'; this.mFilt.frequency.value = 18000; this.mBus.connect(this.mFilt).connect(this.master);
    this.sBus = C.createGain(); this.sBus.connect(this.master);
    const len = C.sampleRate * 1.6, ir = C.createBuffer(2, len, C.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    this.rev = C.createConvolver(); this.rev.buffer = ir; const rg = C.createGain(); rg.gain.value = 0.3; this.rev.connect(rg).connect(this.master);
    this.dl = C.createDelay(1); this.dl.delayTime.value = 0.28; const fb = C.createGain(); fb.gain.value = 0.36; this.dl.connect(fb).connect(this.dl); const dg = C.createGain(); dg.gain.value = 0.35; this.dl.connect(dg).connect(this.mBus);
    const nb = C.createBuffer(1, C.sampleRate, C.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; this.noiseBuf = nb;
    this.volumes(); this.next = C.currentTime + 0.1; this.timer = setInterval(() => this.tick(), 40);
  }
  volumes() { if (!this.on) return; const t = this.ctx.currentTime; this.mBus.gain.setTargetAtTime(this.music * 0.55, t, 0.05); this.sBus.gain.setTargetAtTime(this.sfx, t, 0.05); }
  theme(m) { this.m = m; if (this.on) this.dl.delayTime.setTargetAtTime((60 / m.bpm) * 0.75, this.ctx.currentTime, 0.05); }
  muffle(on) { if (this.on) this.mFilt.frequency.setTargetAtTime(on ? 420 : 18000, this.ctx.currentTime, 0.12); }
  suspend() { if (this.on) this.ctx.suspend(); }
  resume() { if (this.on) this.ctx.resume(); }

  tone(type, f, t, dur, g, { to, dest = this.sBus, cut, q = 1, att = 0.004, det = 0, rev = 0 } = {}) {
    const C = this.ctx, o = C.createOscillator(), a = C.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + att); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); let n = o; if (cut) { const fl = C.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = q; fl.frequency.setValueAtTime(cut, t); fl.frequency.exponentialRampToValueAtTime(Math.max(80, cut * 0.25), t + dur); o.connect(fl); n = fl; }
    n.connect(a); a.connect(dest); if (rev) { const r = C.createGain(); r.gain.value = rev; a.connect(r).connect(this.rev); } o.start(t); o.stop(t + dur + 0.05);
  }
  noise(t, dur, g, { f = 2000, to, type = 'bandpass', q = 0.8, dest = this.sBus, rev = 0 } = {}) {
    const C = this.ctx, s = C.createBufferSource(), fl = C.createBiquadFilter(), a = C.createGain(); s.buffer = this.noiseBuf; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
    a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(fl).connect(a).connect(dest); if (rev) { const r = C.createGain(); r.gain.value = rev; a.connect(r).connect(this.rev); } s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  tick() {
    if (!this.m || this.ctx.state !== 'running') return; const C = this.ctx; if (this.next < C.currentTime - 0.3) this.next = C.currentTime + 0.05;
    const s16 = 60 / this.m.bpm / 4; while (this.next < C.currentTime + 0.14) { this.play(this.step, this.next, s16); this.step = (this.step + 1) % 256; this.next += s16; }
  }
  play(i, t, d) {
    const K = KITS[this.m.kit], sc = MODES[this.m.mode], bar = Math.floor(i / 16), k = i % 16, ch = PROG[bar % 8], D = { dest: this.mBus }, note = (deg, oct = 0) => { const n = deg + ch; return this.m.root + 12 * (oct + Math.floor(n / 7)) + sc[((n % 7) + 7) % 7]; };
    if (k % 4 === 0) { this.tone('sine', 150, t, 0.22, 0.95, { to: 42, ...D }); this.noise(t, 0.02, 0.25, { f: 3000, ...D }); setTimeout(() => this.onBeat(), Math.max(0, (t - this.ctx.currentTime) * 1000)); }
    if (k === 4 || k === 12) { this.noise(t, 0.16, 0.42, { f: 1900, q: 0.6, rev: 0.25, ...D }); this.tone('triangle', 210, t, 0.09, 0.25, { to: 120, ...D }); }
    if (k % K.hat === 0) this.noise(t, k % 4 === 2 ? 0.09 : 0.03, k % 4 === 2 ? 0.17 : 0.08, { f: 9000, type: 'highpass', ...D });
    const b = K.b[k]; if (b !== undefined) { const f = hz(note(b > 7 ? b - 5 : b, -1)); this.tone(K.bass, f, t, d * 1.7, 0.30, { cut: K.cut * (1 + this.intensity), q: 7, ...D }); this.tone('sine', f, t, d * 1.6, 0.25, D); }
    if (bar % 4 !== 0 || this.intensity > 0.5) { if (k % 2 === 0 || this.intensity > 0.5) { const n = K.l[(i + bar) % 8]; const g = 0.075; this.tone(K.lead, hz(note(n, 1 + (bar % 8 > 5 ? 1 : 0))), t, d * 1.9, g, { cut: 2600, q: 2, dest: this.dl }); this.tone(K.lead, hz(note(n, 1)), t, d * 1.5, g, { cut: 2200, q: 2, ...D }); } }
    if (k === 0) for (const n of [0, 2, 4]) for (const det of [-8, 8]) this.tone('sawtooth', hz(note(n, 0)), t, d * 16, 0.040, { cut: 1300, att: 0.12, det, rev: 0.5, ...D });
  }

  event(e) {
    if (!this.on || this.ctx.state !== 'running') return; const t = this.ctx.currentTime, T = this.tone.bind(this), N = this.noise.bind(this);
    switch (e.type) {
      case 'fire': { const g = e.gun || 0, f = [900, 1150, 1050, 980, 1350][g], v = [0.05, 0.055, 0.06, 0.066, 0.045][g]; // each gun has its own weight
        T('square', f, t, 0.09, v, { to: f * 0.2, cut: 4200 }); T('sine', 300 + g * 40, t, 0.07, 0.09, { to: 90 }); N(t, 0.025, 0.05 + g * 0.012, { f: 5200, type: 'highpass' }); if (g === 2 || g === 4) T('square', f * 1.5, t + 0.012, 0.07, v * 0.6, { to: f * 0.3, cut: 5000 }); if (g === 3) T('sawtooth', f * 0.5, t, 0.14, 0.05, { to: 110, cut: 2400 }); break; }
      case 'hit': case 'bosshit': N(t, 0.05, 0.16, { f: 4200 }); T('triangle', 700, t, 0.05, 0.09, { to: 400 }); break;
      case 'clang': N(t, 0.05, 0.08, { f: 6000 }); break;
      case 'kill': { if (e.quiet) break; const far = Math.min(1, 30 / Math.max(30, e.e?.d || 30)), k = 0.45 + 0.55 * far; // crack, body, sub thump and falling metal
        N(t, 0.05, 0.4 * k, { f: 3800, type: 'highpass' }); N(t, 0.42, 0.5 * k, { f: 1700, to: 90, type: 'lowpass', rev: 0.35 }); T('sine', 130, t, 0.32, 0.5 * k, { to: 34 }); T('sawtooth', 260, t, 0.2, 0.11 * k, { to: 44, cut: 1500 }); for (let i = 0; i < 3; i++) { const q = 1400 + Math.random() * 2600; T('triangle', q, t + 0.07 + i * 0.055 + Math.random() * 0.03, 0.16, 0.03 * k, { to: q * 0.82, rev: 0.6 }); } break; }
      case 'tell': T('sawtooth', 620, t, 0.16, 0.05, { to: 1240, cut: 3600, q: 4 }); break;
      case 'rush': N(t, 0.5, 0.16, { f: 700, to: 3600, q: 1.6 }); T('sawtooth', 130, t, 0.42, 0.10, { to: 330, cut: 1500, q: 3 }); break;
      case 'ambush': N(t, 0.24, 0.3, { f: 2600, to: 300, type: 'lowpass', rev: 0.4 }); T('square', 190, t, 0.22, 0.09, { to: 520, cut: 2200 }); break;
      case 'behind': for (let i = 0; i < 3; i++) T('square', 880, t + i * 0.13, 0.08, 0.075, { to: 860, cut: 3000 }); N(t + 0.1, 0.9, 0.22, { f: 300, to: 2400, q: 1.2 }); break;
      case 'lvlost': [0, -4, -9].forEach((n, i) => T('sawtooth', 440 * 2 ** (n / 12), t + i * 0.09, 0.2, 0.09, { cut: 1700, rev: 0.4 })); break;
      case 'ring': { const r = hz((this.m?.root || 45) + 24); [0, 4, 7, 12, 16].forEach((n, i) => T('triangle', r * 2 ** ((n + (e.n - 1) * 2) / 12), t + i * 0.045, 0.42, 0.17, { rev: 0.7 })); N(t, 0.3, 0.1, { f: 5000, to: 11000 }); break; }
      case 'miss': T('triangle', 220, t, 0.25, 0.14, { to: 140 }); break;
      case 'eshoot': T('sawtooth', 520, t, 0.16, 0.07, { to: 150, cut: 2000 }); break;
      case 'bossfire': T('sawtooth', 190, t, 0.24, 0.15, { to: 60, cut: 1600 }); break;
      case 'beamwarn': T('sine', 880, t, 0.8, 0.09, { to: 1760 }); break;
      case 'beam': T('sawtooth', 90, t, 0.85, 0.24, { cut: 2400, q: 6 }); N(t, 0.8, 0.18, { f: 1200, to: 500 }); break;
      case 'shield': N(t, 0.5, 0.5, { f: 900, to: 150, type: 'lowpass', rev: 0.4 }); T('square', 720, t, 0.4, 0.13, { to: 90, cut: 3000 }); break;
      case 'gainshield': case 'revive': [0, 7, 12].forEach((n, i) => T('sine', 520 * 2 ** (n / 12), t + i * 0.07, 0.4, 0.15, { rev: 0.5 })); break;
      case 'death': N(t, 1.5, 0.85, { f: 2600, to: 60, type: 'lowpass', rev: 0.8 }); T('sawtooth', 320, t, 1.1, 0.3, { to: 28, cut: 2000 }); T('sine', 90, t, 0.9, 0.7, { to: 26 }); break;
      case 'bosspart': N(t, 0.9, 0.6, { f: 1800, to: 70, type: 'lowpass', rev: 0.6 }); T('sine', 110, t, 0.7, 0.6, { to: 30 }); break;
      case 'bossdead': for (let i = 0; i < 5; i++) N(t + i * 0.13, 1.1, 0.5, { f: 2400 - i * 300, to: 50, type: 'lowpass', rev: 0.7 }); T('sine', 120, t, 1.6, 0.8, { to: 22 }); break;
      case 'boss': for (let i = 0; i < 3; i++) T('sawtooth', 160, t + i * 0.42, 0.34, 0.2, { to: 240, cut: 1500, rev: 0.5 }); break;
      case 'clear': [0, 4, 7, 12, 19].forEach((n, i) => T('sawtooth', hz((this.m?.root || 45) + 12 + n), t + i * 0.06, 0.6, 0.09, { cut: 3000, rev: 0.6 })); break;
      case 'warp': N(t, 2.1, 0.32, { f: 220, to: 6500, q: 1.4, rev: 0.5 }); T('sawtooth', 55, t, 2.0, 0.14, { to: 440, cut: 2600 }); break;
      case 'ui': T('triangle', 660, t, 0.06, 0.1); break;
      case 'go': T('triangle', 520, t, 0.12, 0.14, { to: 1040, rev: 0.4 }); break;
    }
  }
}
