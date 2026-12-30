// Headless rules test: the autopilot plays every sector. Fails if a sector cannot be cleared.
// Sectors run in parallel workers, limited to half the CPU threads.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Sim, autopilot } from '../src/sim.js';
import { THEMES } from '../src/themes.js';
const mul = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SEEDS = 12, dt = 1 / 60, LIMIT = 260;

/** `lag` plays with human reaction time: it steers to a spot chosen from what it saw that many frames ago. */
function play(opts, limit, stop, lag = 0) {
  const sim = new Sim(opts); let t = 0; const seen = {};
  let inp = []; const wait = [];
  for (let f = 0; t < limit; f++) {
    if (f % 2 === 0) { wait.push(sim.players.map((_, i) => autopilot(sim, i))); if (wait.length > lag / 2) inp = wait.shift(); }
    if (lag) inp.forEach((q, i) => { if (q.to !== undefined) { const p = sim.players[i], a = Math.atan2(Math.sin(q.to - p.th), Math.cos(q.to - p.th)); q.x = Math.abs(a) < 0.04 ? 0 : Math.max(-1, Math.min(1, a * 6)); } });
    sim.step(dt, inp); t += dt;
    for (const e of sim.events) seen[e.type] = (seen[e.type] || 0) + 1;
    sim.events.length = 0;
    if (!sim.players.every((p) => Number.isFinite(p.th))) throw new Error('NaN');
    if (stop(sim, seen)) return { sim, t, seen, done: true };
  }
  return { sim, t, seen, done: false };
}
function sector(s) {
  let clear = 0, hits = 0, time = 0, boss = 0, live = 0, human = 0, kills = 0; const by = {};
  for (let k = 0; k < SEEDS; k++) {
    const a = play({ sector: s, god: true, rng: mul(s * 1000 + k) }, LIMIT, (_, e) => e.clear);
    clear += a.done; boss += !!a.seen.bossdead; hits += a.sim.players[0].hits || 0; time += a.t;
    const b = play({ sector: s, shields: 1, rng: mul(s * 1000 + k) }, LIMIT, (m, e) => e.clear || m.state === 'over');
    live += !!b.seen.clear;
    const c = play({ sector: s, shields: 1, rng: mul(s * 1000 + k) }, LIMIT, (m, e) => e.clear || m.state === 'over', 14); human += !!c.seen.clear; if (!c.seen.clear) by[c.sim.by] = (by[c.sim.by] || 0) + 1; kills += a.sim.kills;
  }
  const pc = (x) => Math.round((x / SEEDS) * 100) + '%';
  return { ok: clear === SEEDS, line: [String(s).padStart(2), THEMES[s - 1].name.padEnd(16), 'clear', pc(clear).padStart(4), ' hits/run', (hits / SEEDS).toFixed(1).padStart(4), ' time', (time / SEEDS).toFixed(0).padStart(3) + 's', ' boss-kill', (THEMES[s - 1].boss ? pc(boss) : '-').padStart(4), ' kills', (kills / SEEDS).toFixed(0).padStart(3), ' survive: perfect', pc(live).padStart(4), ' human-speed', pc(human).padStart(4), ' deaths', Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, n]) => k + ':' + n).join(' ')].join(' ') };
}
function campaign() {
  const r = play({ sector: 1, players: 2, god: true, rng: mul(7) }, 3600, (m) => m.state === 'won');
  return { ok: r.done, line: `co-op campaign: ${r.sim.state}, passed ${r.sim.passed} in ${(r.t / 60).toFixed(1)} min` };
}
function endless() {
  const r = play({ sector: 20, endless: true, god: true, rng: mul(9) }, 600, (m) => m.sector >= 22);
  return { ok: r.done, line: `endless loop reaches sector ${r.sim.sector}` };
}

if (isMainThread) {
  const jobs = ['campaign', 'endless', ...THEMES.map((_, i) => 20 - i)], out = {}; let bad = 0;
  const total = jobs.length;
  await Promise.all(Array.from({ length: Math.max(2, Math.floor(cpus().length / 2)) }, () => new Promise((res, rej) => {
    const w = new Worker(fileURLToPath(import.meta.url));
    const next = () => { const j = jobs.shift(); if (j === undefined) { w.terminate(); res(); } else w.postMessage(j); };
    w.on('message', ({ j, r }) => { out[j] = r; if (!r.ok) bad++; next(); }); w.on('error', rej); next();
  })));
  for (let i = 1; i <= 20; i++) console.log(out[i].line);
  console.log(out.campaign.line); console.log(out.endless.line);
  console.log(bad ? `FAILED: ${bad} of ${total}` : `PASSED: ${total} of ${total}`);
  process.exit(bad ? 1 : 0);
} else {
  parentPort.on('message', (j) => parentPort.postMessage({ j, r: j === 'campaign' ? campaign() : j === 'endless' ? endless() : sector(j) }));
}
