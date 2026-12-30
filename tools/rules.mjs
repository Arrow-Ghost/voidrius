// Checks the gun, power timer and gate rules one by one.
import { Sim, GUNS, GATE_EVERY, SEGMENT } from '../src/sim.js';
let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, x); if (!v) bad++; };
const dt = 1 / 120, quiet = (o = {}) => { const s = new Sim({ sector: 1, god: true, ...o }); s.wave = () => {}; s.addPillar = () => {}; return s; };
/** Runs until `stop`, steering through gates when take is true. */
function run(s, secs, take, stop = () => false) { const ev = []; for (let t = 0; t < secs; t += dt) { const r = s.rings.filter((x) => x.state === 0).sort((a, b) => a.d - b.d)[0]; if (r) s.players[0].th = take ? r.th : r.th + Math.PI; s.step(dt, [{ x: 0, fire: true }]); for (const e of s.events) ev.push({ t: s.time, ...e }); s.events.length = 0; if (stop(s, ev)) break; } return ev; }

let s = quiet(), ev = run(s, 80, true, (q, e) => e.some((x) => x.type === 'clear'));
const gates = ev.filter((e) => e.type === 'ring');
ok('sector starts on the base gun', ev.find((e) => e.type === 'fire').gun === 0);
ok('five gates end the sector', gates.length === 5 && ev.some((e) => e.type === 'clear'), gates.map((g) => g.t.toFixed(1)).join(' '));
ok('gates are about ten seconds apart', gates.slice(1).every((g, i) => Math.abs(g.t - gates[i].t - GATE_EVERY) < 0.6));
const guns = [0, 1, 2, 3, 4].map((g) => ev.filter((e) => e.type === 'fire' && e.gun === g).map((e) => e.t)), gap = guns.map((f) => (f.at(-1) - f[0]) / (f.length - 1));
ok('each gate gives the next gun', guns.every((f) => f.length > 5), GUNS.map((g) => g.name).join(', '));
ok('fire rates match the footage', gap.every((v, i) => Math.abs(v - GUNS[i].every) < 0.02), gap.map((v) => v.toFixed(2)).join(' '));
ok('barrels per gun are 1 1 2 3 2', GUNS.map((g) => g.lanes.length).join(' ') === '1 1 2 3 2'); ok('only the third gun fans out', GUNS.every((g, i) => g.lanes.some((l) => l[1]) === (i === 3)));
run(s, 3, true, (q) => q.sector === 2); ok('next sector starts on the base gun again', s.sector === 2 && s.gun === 0);

s = quiet(); run(s, 60, true, (q) => q.gun === 3); const t0 = s.time; ev = run(s, 60, false, (q) => q.gun === 0); const lost = ev.filter((e) => e.type === 'lvlost');
ok('missed gates drain one level at a time', lost.map((e) => e.gun).join(' ') === '2 1 0'); ok('a segment lasts about 17 s', Math.abs(s.time - t0 - 3 * SEGMENT) < 0.2, (s.time - t0).toFixed(1));
s = quiet(); run(s, 60, true, (q) => q.gun === 3); ev = run(s, 12, false, (q, e) => e.some((x) => x.type === 'miss')); ok('one missed gate alone does not drop the gun', s.gun === 3); run(s, 12, true, (q, e) => e.some((x) => x.type === 'ring')); ok('but it does cost progress', s.gun === 3, 'back to level 3, not 4');
s = quiet({ god: false }); run(s, 60, true, (q) => q.gun === 2); s.players[0].inv = 0; s.hurt(s.players[0], 'shot'); ok('a hit takes the shield and the whole gun', s.gun === 0 && s.players[0].shield === 0 && s.players[0].alive);
s = new Sim({ sector: 10, god: true }); const p = s.players[0]; p.inv = 0; s.enemies = []; const e = s.add('ufo', p.th, -10, { mode: 'over', om: 0, hold: 40, life: 9 }); s.wave = () => {}; let hit = 0; for (let i = 0; i < 40; i++) { s.step(dt, [{ x: 0 }]); hit += p.hits || 0; } ok('ships overtaking from behind cannot hit you', !hit && e.d > 0);
console.log(bad ? `FAILED ${bad}` : 'PASSED'); process.exitCode = bad ? 1 : 0;
