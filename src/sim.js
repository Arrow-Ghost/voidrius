// Pure game logic. No rendering or audio: it exposes state plus an event queue, so it can run headless.
import { THEMES, RINGS_PER_SECTOR } from './themes.js';
import { APOTHEM, TAU, wrap, clamp } from './space.js';

export const SPAWN_D = 210;
const SHIP_W = 0.8;
const BULLET_V = 210;
const LAST = THEMES.length;

const TYPES = {
  ufo:     { w: 1.55, dep: 1.4, hp: 1, pts: 10, v: 0.85 },
  cube:    { w: 1.45, dep: 1.4, hp: 3, pts: 15, v: 1.0 },
  twister: { w: 1.05, dep: 1.0, hp: 2, pts: 20, v: 1.05 },
  invader: { w: 1.45, dep: 1.2, hp: 2, pts: 25, v: 0.9 },
  seeker:  { w: 0.95, dep: 1.0, hp: 2, pts: 30, v: 0.8 },
};

export function sectorSpeed(sector) {
  const inLoop = (sector - 1) % LAST, loop = Math.floor((sector - 1) / LAST);
  return 44 + inLoop * 1.75 + loop * 14;
}

export class Sim {
  constructor({ sector = 1, players = 1, shields = 1, endless = false, rng = Math.random, god = false } = {}) {
    this.rng = rng;
    this.endless = endless;
    this.god = god;
    this.startShields = shields;
    this.events = [];
    this.players = [];
    for (let i = 0; i < players; i++) {
      this.players.push({
        id: i, th: -Math.PI / 2 + (players === 2 ? (i ? 0.6 : -0.6) : 0), vel: 0,
        alive: true, shield: shields, inv: 2, cool: 0, roll: 0,
      });
    }
    this.score = 0; this.passed = 0; this.kills = 0; this.time = 0; this.ringStreak = 0;
    this.travel = 0; this.nextId = 1;
    this.begin(sector);
  }

  get multiplier() { return 1 + this.passed * 0.1; }
  get finalScore() { return Math.round(this.score * this.multiplier); }
  emit(type, data = {}) { this.events.push({ type, ...data }); }
  rand(a, b) { return a + this.rng() * (b - a); }
  pick(list) { return list[Math.floor(this.rng() * list.length)]; }

  begin(sector) {
    this.sector = sector;
    this.theme = THEMES[(sector - 1) % LAST];
    this.level = ((sector - 1) % LAST) + 1;
    this.loop = Math.floor((sector - 1) / LAST);
    this.diff = clamp((this.level - 1) / (LAST - 1) + this.loop * 0.35, 0, 2);
    this.baseSpeed = sectorSpeed(sector);
    this.speed = this.baseSpeed;
    this.enemies = []; this.bullets = []; this.shots = []; this.rings = []; this.walls = []; this.beams = [];
    this.boss = null;
    this.got = 0;
    this.state = 'play'; this.stateT = 0;
    this.waveT = 1.4; this.ringT = this.theme.boss ? 5 : 3.2;
    this.lastWall = 0;
    this.queue = [];
    if (this.theme.boss) this.spawnBoss(this.theme.boss);
    for (const p of this.players) if (!p.alive) { p.alive = true; p.shield = 0; p.inv = 2.5; this.emit('revive', { p }); }
    this.emit('sector', { sector });
  }

  // ---- spawning -------------------------------------------------------------------------------
  add(type, th, d = SPAWN_D, extra = {}) {
    const t = TYPES[type];
    const e = { id: this.nextId++, type, th, d, hp: t.hp, w: t.w, dep: t.dep, pts: t.pts, v: t.v, t: this.rand(0, 6), age: 0, hit: 0, vth: 0, amp: 0, freq: 0, cool: this.rand(0.4, 1.6), roll: 0, ...extra };
    e.th0 = th;
    this.enemies.push(e);
    return e;
  }

  target() {
    const live = this.players.filter((p) => p.alive);
    return live.length ? this.pick(live) : this.players[0];
  }

  wave() {
    const L = this.level, k = this.diff, th = this.target().th;
    const table = [['ufoLine', L < 4 ? 5 : 3], ['ufoSnake', 3]];
    if (L >= 2) table.push(['cubes', 3]);
    if (L >= 4) table.push(['invaders', 3]);
    if (L >= 6) table.push(['twister', 2.5]);
    if (L >= 7) table.push(['wall', 2.5]);
    if (L >= 8) table.push(['seekers', 2]);
    if (L >= 11) table.push(['cubeRing', 1.5]);
    let sum = table.reduce((s, x) => s + x[1], 0) * this.rng(), name = 'ufoLine';
    for (const [n, w] of table) { sum -= w; if (sum <= 0) { name = n; break; } }
    if (name === this.prevWave && this.rng() < 0.6) name = 'ufoSnake';
    this.prevWave = name;
    const dir = this.rng() < 0.5 ? -1 : 1;
    switch (name) {
      case 'ufoLine': {
        const n = 3 + Math.floor(k * 3 + this.rng() * 1.5);
        const c = th + this.rand(-0.8, 0.8);
        for (let i = 0; i < n; i++) this.add('ufo', c + (i - (n - 1) / 2) * 0.62, SPAWN_D + i * 5, { amp: 0.12 + k * 0.22, freq: 1.2 + k });
        break;
      }
      case 'ufoSnake': {
        const n = 5 + Math.floor(k * 4);
        const c = th + this.rand(-1.5, 1.5);
        for (let i = 0; i < n; i++) this.add('ufo', c, SPAWN_D + i * 11, { vth: dir * (0.25 + k * 0.45), t: 0 });
        break;
      }
      case 'cubes': {
        const n = 3 + Math.floor(k * 3);
        for (let i = 0; i < n; i++) this.add('cube', th + this.rand(-1.7, 1.7), SPAWN_D + i * 13, { vth: this.rand(-0.15, 0.15) * (1 + k * 2) });
        break;
      }
      case 'cubeRing': { // a closing ring with one gap
        const n = 9, gap = Math.floor(this.rng() * n), spin = dir * 0.12 * (1 + k);
        for (let i = 0; i < n; i++) if (i !== gap && i !== (gap + 1) % n) this.add('cube', (i / n) * TAU, SPAWN_D, { vth: spin });
        break;
      }
      case 'invaders': {
        const n = 3 + Math.floor(k * 2.4), rows = k > 0.6 ? 2 : 1;
        for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
          this.add('invader', th + (i - (n - 1) / 2) * 0.48, SPAWN_D + r * 12, { hold: 78 + r * 12, holdT: 3.2 - k, cool: this.rand(0.5, 2.4), march: dir });
        }
        break;
      }
      case 'twister': { // corkscrew that always starts in front of the player; the safe lane trails it
        const n = 12 + Math.floor(k * 8);
        for (let i = 0; i < n; i++) this.add('twister', th + dir * i * 0.42, SPAWN_D + i * 6.5, { vth: -dir * 0.55, t: i * 0.3 });
        break;
      }
      case 'seekers': {
        const n = 2 + Math.floor(k * 3);
        for (let i = 0; i < n; i++) this.add('seeker', th + this.rand(-2.4, 2.4), SPAWN_D + i * 14, { home: 0.35 + k * 0.4 });
        break;
      }
      case 'wall': {
        const n = k > 0.55 ? 2 : 1;
        let g = th + this.rand(-1.2, 1.2);
        for (let i = 0; i < n; i++) { this.addWall(g, SPAWN_D + i * 75, k); g += this.rand(-1.0, 1.0); }
        break;
      }
    }
  }

  addWall(gapTh, d, k) {
    // keep a wall clear of any gate close to it by opening its gap on that gate
    const near = this.rings.find((r) => Math.abs(r.d - d) < 30);
    if (near) gapTh = near.th;
    const gap = 1.15 - k * 0.3;
    this.walls.push({ id: this.nextId++, th: gapTh + gap / 2, len: TAU * (0.45 + 0.25 * k), d, spin: near ? 0 : (k > 0.5 ? this.rand(-0.35, 0.35) : 0), side: 1 });
  }

  addRing() {
    const p = this.target();
    let th = p.th + this.rand(-1.5, 1.5);
    for (const w of this.walls) if (Math.abs(w.d - SPAWN_D) < 30) th = w.th - 0.5;
    this.rings.push({ id: this.nextId++, th: wrap(th), d: SPAWN_D, state: 0, t: 0 });
  }

  // ---- bosses ---------------------------------------------------------------------------------
  spawnBoss(kind) {
    const scale = 1 + this.loop * 0.6;
    const part = (th, w, hp) => ({ th, w, hp: Math.round(hp * scale), max: Math.round(hp * scale), hit: 0, alive: true });
    const b = { kind, d: 330, hold: 82, age: 0, th: -Math.PI / 2, t: 0, cool: 2.5, phase: 1, step: 0, dead: false, parts: [] };
    if (kind === 'saucer') b.parts = [part(0, 3.1, 120)];
    if (kind === 'mother') b.parts = [part(0, 3.5, 170)];
    if (kind === 'twins') b.parts = [part(-0.75, 2.8, 85), part(0.75, 2.8, 85)];
    if (kind === 'core') { b.hold = 92; b.parts = [0, 1, 2, 3].map((i) => part((i * TAU) / 4, 2.4, 26)); b.phases = 2; }
    b.total = b.parts.reduce((s, p) => s + p.max, 0) * (b.phases || 1);
    this.boss = b;
    this.emit('boss', { kind });
  }

  bossHp() {
    const b = this.boss; if (!b) return 0;
    const now = b.parts.reduce((s, p) => s + Math.max(0, p.hp), 0);
    const later = b.kind === 'core' && b.phase === 1 ? b.total / 2 : 0;
    return (now + later) / b.total;
  }

  shoot(th, d, vth = 0, v = 0.75) { this.shots.push({ id: this.nextId++, th, d, vth, v: this.baseSpeed * v + 18, t: 0 }); }
  beam(th, w, warn, life, spin = 0, part = null) { this.beams.push({ id: this.nextId++, th, w, warn, life, spin, t: 0, on: false, part }); this.emit('beamwarn', { th }); }

  updateBoss(dt) {
    const b = this.boss; if (!b || b.dead) return;
    b.age += dt; b.t += dt; b.cool -= dt;
    b.d = Math.max(b.hold, b.d - dt * 140);
    const p = this.target(), rage = this.bossHp() < 0.5, k = this.diff;
    for (const q of b.parts) q.hit = Math.max(0, q.hit - dt * 6);
    if (b.kind === 'core') {
      b.th += dt * (b.phase === 1 ? 0.3 : -0.42);
    } else {
      const want = wrap(p.th - b.th), sp = (rage ? 1.15 : 0.75) * (b.kind === 'mother' ? 0.8 : 1);
      b.th += clamp(want, -1, 1) * sp * dt + Math.sin(b.t * 0.9) * 0.6 * dt;
    }
    if (b.d > b.hold + 1 || b.cool > 0) return;
    const live = b.parts.filter((q) => q.alive);
    const src = b.parts.length > 1 ? this.pick(live) : live[0];
    const sth = b.th + src.th;
    b.step++;
    this.emit('bossfire', { th: sth, d: b.d });
    if (b.kind === 'saucer') {
      if (b.step % 4 === 0) { for (let i = -1; i <= 1; i++) this.add('ufo', b.th + i * 0.7, b.d - 4, { amp: 0.2, freq: 2 }); b.cool = 1.6; }
      else if (rage && b.step % 4 === 2) { this.beam(b.th, 0.17, 0.9, 0.9, 0, src); b.cool = 2.1; }
      else { const n = rage ? 5 : 3; for (let i = 0; i < n; i++) this.shoot(sth, b.d - 3, (i - (n - 1) / 2) * 0.2); b.cool = rage ? 0.95 : 1.3; }
    } else if (b.kind === 'mother') {
      if (b.step % 5 === 0) { for (let i = -1; i <= 1; i++) this.add('invader', b.th + i * 0.55, b.d - 4, { hold: 60, holdT: 1.4, cool: this.rand(0.4, 1.2), march: i || 1 }); b.cool = 2; }
      else if (b.step % 5 === 3) { // shot curtain with a gap
        const gap = this.rand(-0.7, 0.7); for (let i = -6; i <= 6; i++) { const a = i * 0.24; if (Math.abs(a - gap) > 0.34) this.shoot(b.th + a, b.d - 3, 0, 0.6); } b.cool = rage ? 1.5 : 2;
      } else { for (let i = 0; i < 3; i++) this.queue.push({ at: this.time + i * 0.16, fn: () => { if (this.boss && !this.boss.dead) this.shoot(this.boss.th, this.boss.d - 3, 0, 1); } }); b.cool = rage ? 0.9 : 1.25; }
    } else if (b.kind === 'twins') {
      if (b.step % 5 === 0) { for (const q of live) this.beam(b.th + q.th, 0.14, 1.1, 0.8, 0, q); b.cool = 2.4; }
      else { const n = live.length === 1 ? 4 : 3; for (let i = 0; i < n; i++) this.shoot(sth, b.d - 3, (i - (n - 1) / 2) * 0.24, 0.8); b.cool = live.length === 1 ? 1.0 : 1.15; }
    } else if (b.kind === 'core') {
      if (b.step % 6 === 0) { const s = b.phase === 1 ? 0.35 : -0.5; for (let i = 0; i < 2 + b.phase; i++) this.beam(p.th + 0.55 + (i * TAU) / (2 + b.phase), 0.13, 1.1, 2.0, s); b.cool = 2.9; }
      else if (b.step % 6 === 3) { this.add('seeker', sth, b.d - 4, { home: 0.6 }); this.add('seeker', sth + Math.PI, b.d - 4, { home: 0.6 }); b.cool = 1.1; }
      else { const n = b.phase === 1 ? 4 : 6; for (let i = 0; i < n; i++) this.shoot(b.th + (i * TAU) / n, b.d - 3, 0.28 * (b.phase === 1 ? 1 : -1), 0.6); b.cool = b.phase === 1 ? 0.85 : 0.7; }
    }
    b.cool *= 1.15 - k * 0.25;
  }

  hitBoss(q) {
    const b = this.boss;
    q.hp--; q.hit = 1;
    this.emit('bosshit', { th: b.th + q.th, d: b.d });
    if (q.hp > 0) return;
    q.alive = false;
    this.beams = this.beams.filter((x) => x.part !== q);
    this.emit('bosspart', { th: b.th + q.th, d: b.d });
    this.score += 250 * this.level;
    if (b.parts.some((x) => x.alive)) return;
    if (b.kind === 'core' && b.phase === 1) {
      b.phase = 2; b.cool = 2; this.shots = []; this.beams = [];
      for (const x of b.parts) { x.alive = true; x.hp = x.max; }
      this.emit('bossphase');
      return;
    }
    b.dead = true;
    this.score += 1000 * this.level;
    for (const p of this.players) if (p.alive) p.shield = Math.min(3, p.shield + 1);
    this.emit('bossdead', { th: b.th, d: b.d, kind: b.kind });
    this.clear();
  }

  // ---- flow -----------------------------------------------------------------------------------
  clear() {
    if (this.state !== 'play') return;
    for (const e of this.enemies) this.emit('kill', { e, quiet: true });
    this.enemies = []; this.shots = []; this.walls = []; this.beams = []; this.queue = [];
    this.passed++;
    this.score += 100 * this.level;
    this.emit('clear', { sector: this.sector });
    this.stateT = 0;
    if (this.level === LAST && !this.endless) { this.state = 'won'; this.emit('won'); }
    else { this.state = 'warp'; this.emit('warp', { to: this.sector + 1 }); }
  }

  hurt(p, cause) {
    if (!p.alive || p.inv > 0 || this.state !== 'play') return false;
    if (this.god) { p.inv = 0.6; p.hits = (p.hits || 0) + 1; return false; }
    if (p.shield > 0) { p.shield--; p.inv = 1.6; this.emit('shield', { p, cause }); return true; }
    p.alive = false; this.cause = cause;
    this.emit('death', { p, cause });
    if (!this.players.some((x) => x.alive)) { this.state = 'over'; this.stateT = 0; this.emit('over'); }
    return true;
  }

  damage(e, n = 1) {
    e.hp -= n; e.hit = 1;
    if (e.hp > 0) { this.emit('hit', { e }); return; }
    e.gone = true; this.kills++;
    this.score += e.pts * this.level;
    this.emit('kill', { e });
  }

  /** inputs: array of { x: -1..1, fire: bool } per player */
  step(dt, inputs) {
    this.time += dt; this.stateT += dt;
    const S = this.state;
    const mult = S === 'warp' ? 1 + Math.sin(Math.min(1, this.stateT / 2.2) * Math.PI) * 3.2 : S === 'over' ? Math.max(0.12, 1 - this.stateT * 0.8) : 1;
    this.speed = this.baseSpeed * mult;
    this.travel += this.speed * dt;

    this.players.forEach((p, i) => {
      if (!p.alive) return;
      const inp = inputs[i] || { x: 0 };
      p.inv = Math.max(0, p.inv - dt);
      const want = inp.x * 3.5;
      p.vel += clamp(want - p.vel, -30 * dt, 30 * dt);
      p.th = wrap(p.th + p.vel * dt);
      p.roll = p.vel / 3.5;
      p.cool -= dt;
      if (inp.fire && p.cool <= 0 && (S === 'play')) {
        p.cool = 0.115;
        this.bullets.push({ id: this.nextId++, th: p.th, d: 2, p: i });
        this.emit('fire', { p });
      }
    });

    if (S === 'warp' && this.stateT >= 2.2) { this.begin(this.sector + 1); return; }
    if (S === 'play') {
      this.waveT -= dt; this.ringT -= dt;
      const bossy = this.boss && !this.boss.dead;
      if (!bossy && this.waveT <= 0) { this.wave(); this.waveT = this.rand(2.3, 3.0) - Math.min(1.1, this.diff * 0.9); }
      if (this.ringT <= 0) { this.addRing(); this.ringT = bossy ? 8.5 : 5.2; }
      this.updateBoss(dt);
      for (const q of this.queue) if (q.at <= this.time) { q.fn(); q.done = true; }
      this.queue = this.queue.filter((q) => !q.done);
    }

    // player bullets: swept against everything they pass this step
    for (const b of this.bullets) {
      const d0 = b.d; b.d += BULLET_V * dt;
      let best = null, bd = 1e9;
      for (const e of this.enemies) {
        if (e.gone || e.d - e.dep > b.d || e.d + e.dep < d0 - 4 || e.d < 1) continue;
        if (Math.abs(wrap(e.th - b.th)) * APOTHEM < e.w + 0.45 && e.d < bd) { best = e; bd = e.d; }
      }
      for (const w of this.walls) if (w.d >= d0 - 2 && w.d <= b.d && w.d < bd && this.inWall(w, b.th)) { best = w; bd = w.d; }
      if (best) {
        b.gone = true;
        if (best.type) this.damage(best); else this.emit('clang', { th: b.th, d: best.d });
        continue;
      }
      const B = this.boss;
      if (B && !B.dead && b.d >= B.d - 3 && d0 <= B.d + 3) {
        for (const q of B.parts) if (q.alive && Math.abs(wrap(B.th + q.th - b.th)) * APOTHEM < q.w + 0.3) { b.gone = true; this.hitBoss(q); break; }
      }
      if (b.d > 230) b.gone = true;
    }

    const closing = this.speed;
    for (const e of this.enemies) {
      e.age += dt; e.t += dt; e.hit = Math.max(0, e.hit - dt * 7);
      let v = closing * e.v;
      if (e.type === 'invader' && e.holdT > 0 && e.d <= e.hold) {
        v = 0; e.holdT -= dt; e.th += e.march * Math.sin(e.age * 1.6) * 0.5 * dt;
        e.cool -= dt;
        if (e.cool <= 0 && S === 'play') { this.shoot(e.th, e.d - 1.5, 0, 0.7); this.emit('eshoot', { th: e.th, d: e.d }); e.cool = this.rand(1.2, 2.4) - this.diff * 0.5; }
      } else if (e.type === 'invader' && e.holdT <= 0) v = closing * 1.25;
      if (e.type === 'seeker' && e.d > 16) e.th += clamp(wrap(this.nearest(e.th).th - e.th), -1, 1) * e.home * dt * 1.6;
      e.d -= v * dt;
      e.th0 += e.vth * dt;
      if (e.amp) e.th = e.th0 + Math.sin(e.t * e.freq) * e.amp; else if (e.vth) e.th += e.vth * dt;
      if (e.d < e.dep + 1 && e.d > -e.dep - 0.6) for (const p of this.players) {
        if (p.alive && Math.abs(wrap(e.th - p.th)) * APOTHEM < e.w * 0.82 + SHIP_W * 0.7 && this.hurt(p, e.type)) { e.gone = true; this.emit('kill', { e, quiet: true }); break; }
      }
      if (e.d < -16) e.gone = true;
    }

    for (const s of this.shots) {
      const d0 = s.d; s.t += dt; s.d -= s.v * dt; s.th += s.vth * dt;
      if (s.d < 1 && d0 > -0.8) for (const p of this.players) if (p.alive && Math.abs(wrap(s.th - p.th)) * APOTHEM < 0.45 + SHIP_W * 0.7 && this.hurt(p, 'shot')) s.gone = true;
      if (s.d < -14) s.gone = true;
    }

    for (const w of this.walls) {
      const d0 = w.d; w.d -= closing * dt; w.th += w.spin * dt;
      if (d0 > 0 && w.d <= 0) for (const p of this.players) if (p.alive && this.inWall(w, p.th, 0.05)) this.hurt(p, 'wall');
      if (w.d < -14) w.gone = true;
    }

    for (const b of this.beams) {
      b.t += dt; b.th += b.spin * dt * (b.t > b.warn ? 1 : 0.0);
      if (b.part && this.boss) b.th = b.t < b.warn * 0.4 ? this.boss.th + b.part.th : b.th;
      const on = b.t > b.warn && b.t < b.warn + b.life;
      if (on && !b.on) this.emit('beam', { th: b.th });
      b.on = on;
      if (on) for (const p of this.players) if (p.alive && Math.abs(wrap(b.th - p.th)) < b.w * 0.8 + 0.035) this.hurt(p, 'beam');
      if (b.t > b.warn + b.life + 0.25) b.gone = true;
    }

    for (const r of this.rings) {
      const d0 = r.d; r.d -= closing * dt; r.t += dt;
      if (r.state === 0 && d0 > 0 && r.d <= 0) {
        const p = this.players.find((x) => x.alive && Math.abs(wrap(r.th - x.th)) < 0.36);
        if (p && (S === 'play')) {
          r.state = 1; this.got++; this.ringStreak++;
          const pts = 50 * this.level * Math.min(5, this.ringStreak);
          this.score += pts;
          this.emit('ring', { p, th: r.th, n: this.got, pts });
          if (this.theme.boss === 'core' && !this.boss.dead) {
            if (this.got % 2 === 0) { p.shield = Math.min(3, p.shield + 1); this.emit('gainshield', { p }); }
          } else if (this.got >= RINGS_PER_SECTOR) this.clear();
        } else { r.state = 2; this.ringStreak = 0; this.emit('miss'); }
      }
      if (r.d < -16) r.gone = true;
    }

    for (const k of ['enemies', 'bullets', 'shots', 'walls', 'beams', 'rings']) if (this[k].some((x) => x.gone)) this[k] = this[k].filter((x) => !x.gone);
  }

  nearest(th) {
    let best = this.players[0], bd = 9;
    for (const p of this.players) if (p.alive) { const a = Math.abs(wrap(p.th - th)); if (a < bd) { bd = a; best = p; } }
    return best;
  }

  inWall(w, th, pad = 0) {
    let a = (th - w.th) % TAU; if (a < 0) a += TAU;
    return a > pad && a < w.len - pad;
  }
}

/** Autopilot used for the title-screen demo and for automated tests. */
export function autopilot(sim, i = 0) {
  const p = sim.players[i];
  if (!p || !p.alive) return { x: 0, fire: false };
  const sp = Math.max(20, sim.speed);
  const threats = [];
  for (const e of sim.enemies) { const v = e.type === 'invader' && e.holdT <= 0 ? sp * 1.25 : sp * e.v; const t = (e.d - e.dep - 1) / v; if (t < 1.7 && e.d > -2) threats.push([t, e.amp ? e.th : e.th + e.vth * Math.max(0, t), (e.w + 1.1) / APOTHEM, 2.4 / v]); }
  for (const s of sim.shots) { const t = s.d / s.v; if (t < 1.4 && s.d > -1) threats.push([t, s.th + s.vth * Math.max(0, t), 0.16, 0.05]); }
  for (const b of sim.beams) if (b.t < b.warn + b.life) threats.push([Math.max(0, b.warn - b.t), b.th + b.spin * 0.25, b.w + 0.14, b.life]);
  const walls = sim.walls.filter((w) => w.d > 0 && w.d / sp < 1.9);
  const ring = sim.rings.filter((r) => r.state === 0 && r.d > 0).sort((a, b) => a.d - b.d)[0];
  const B = sim.boss;
  let best = 0, bc = 1e9;
  for (let k = -24; k <= 24; k++) {
    const off = k * 0.085, th = p.th + off, reach = Math.abs(off) / 3.2;
    let c = Math.abs(off) * 0.6;
    for (const [t, eth, w, hold] of threats) {
      const da = Math.abs(wrap(eth - th));
      if (da < w) c += 60 / (0.25 + Math.max(0, t));
      // being mid-move when it arrives counts too
      if (t < reach) { const at = p.th + Math.sign(off) * 3.2 * Math.max(0, t); if (Math.abs(wrap(eth - at)) < w) c += 50; const at2 = p.th + Math.sign(off) * 3.2 * Math.max(0, t + hold); if (Math.abs(wrap(eth - at2)) < w) c += 25; }
    }
    for (const w of walls) if (sim.inWall({ ...w, th: w.th + w.spin * (w.d / sp) }, th, -0.09)) c += 45 / (0.3 + w.d / sp);
    if (ring) { const t = ring.d / sp; if (t < 2.4) c += Math.max(0, Math.abs(wrap(ring.th - th)) - 0.2) * (t < 1.3 ? 14 : 6); }
    if (B && !B.dead) { let m = 9; const lead = B.kind === 'core' ? (B.phase === 1 ? 0.3 : -0.42) * B.d / BULLET_V : 0; for (const q of B.parts) if (q.alive) m = Math.min(m, Math.abs(wrap(B.th + q.th + lead - th))); c += m * 2; }
    if (c < bc) { bc = c; best = off; }
  }
  return { x: Math.abs(best) < 0.04 ? 0 : clamp(best * 6, -1, 1), fire: true };
}
