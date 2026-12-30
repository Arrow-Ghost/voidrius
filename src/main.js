import { Sim, autopilot } from './sim.js';
import { THEMES } from './themes.js';
import { View, QUALITY } from './view.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';

const DEV = location.hash.startsWith('#dev');
const store = { get(k, d) { try { return { ...d, ...JSON.parse(localStorage.getItem('voidrius.' + k) || localStorage.getItem('voidbore.' + k) || '{}') /* the second key is from before the rename */ }; } catch { return d; } }, set(k, v) { try { localStorage.setItem('voidrius.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const save = store.get('save', { unlocked: 1, resume: 1, won: false, scores: [] });
const set = store.get('settings', { quality: 'auto', mode: 'pilot', music: 0.6, sfx: 0.8, autofire: true, buzz: true, full: true, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, flash: !matchMedia('(prefers-reduced-motion: reduce)').matches, fps: false, open: false });

const canvas = document.getElementById('c');
let view; const quality = () => (set.quality === 'auto' ? autoQ : set.quality); let autoQ = 'high'; const softGPU = (() => { try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'); return /intel|uhd|iris|mali|adreno|swiftshader|vega/i.test(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''); } catch { return true; } })(); if (softGPU) autoQ = 'medium'; // integrated graphics: medium effects, and never more than about 1.2 megapixels to begin with
const MOBILE = matchMedia('(hover: none) and (pointer: coarse)').matches; if (MOBILE) { document.body.classList.add('touch'); autoQ = (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4 ? 'low' : 'medium'; }
// Phones have dense screens, so they render above one pixel per CSS pixel, within a fixed budget of pixels.
const startPR = () => { if (MOBILE && set.quality !== 'auto') return view.setPR(Math.min(devicePixelRatio || 1, view.q.pr * 1.6)); if (set.quality !== 'auto' || !softGPU && !MOBILE) return; const want = Math.sqrt((MOBILE ? 0.9e6 : 1.2e6) / (innerWidth * innerHeight)); view.setPR(Math.min(devicePixelRatio || 1, MOBILE ? 2 : 1, Math.max(0.6, want))); };
const floorPR = () => (MOBILE ? Math.min(0.85, devicePixelRatio || 1) : 0.52);
try { view = new View(canvas, quality()); } catch (e) { document.getElementById('ui').innerHTML = '<div id="fail"><h2>No WebGL 2 here</h2><p>Voidrius needs a browser with WebGL 2 and hardware acceleration turned on.</p></div>'; throw e; }
const audio = new Audio(), input = new Input(canvas);
let sim, mode = 'title', run = null, slow = 1, back = 'title';
const unlocked = () => (set.open ? 20 : save.unlocked);

const applySettings = () => { view.shakeOn = set.shake ? 1 : 0; view.flashOn = set.flash ? 1 : 0; audio.music = set.music; audio.sfx = set.sfx; audio.volumes(); if (!set.fps) ui.fps(null); };
const enter = (sector) => { const t = THEMES[(sector - 1) % 20]; audio.theme(t.music); ui.palette(t); view.prewarm((sector % 20) + 1); };

// The title screen is a live, unbeatable flight. The autopilot flies until the player takes over.
function demo(sector) { sim = new Sim({ sector, god: true, endless: true }); sim.clear = () => {}; sim.players[0].inv = 0; mode = 'title'; drain(); }
let wanted = 0;
/** Warps the title flight to another sector once its shaders are ready. Quick scrubbing only loads the last stop. */
function pick(n) {
  wanted = n; ui.demo(n); audio.event({ type: 'ui' }); clearTimeout(pick.t);
  pick.t = setTimeout(() => { if (mode !== 'title' || n !== wanted || (sim.sector === n && sim.state === 'play')) return; view.prewarm(n).finally(() => { if (mode !== 'title' || n !== wanted) return; sim.enemies = []; sim.shots = []; sim.walls = []; sim.beams = []; sim.rings = []; sim.boss = null; sim.queue = []; sim.sector = n - 1; sim.state = 'warp'; sim.stateT = 0.3; sim.emit('warp', { to: n }); }); }, 160);
}
// Hands on the title flight: the mouse steers by how far it sits from the middle, a finger by the side it holds, or A and D.
const hand = { x: 0, t: -9, down: false };
addEventListener('pointermove', (e) => { const n = (e.clientX / innerWidth) * 2 - 1, r = document.documentElement.style; r.setProperty('--mx', n.toFixed(3)); r.setProperty('--my', ((e.clientY / innerHeight) * 2 - 1).toFixed(3)); if (mode !== 'title' || (e.pointerType !== 'mouse' && !hand.down) || e.target.closest?.('button, .dial, h1')) return; hand.x = e.pointerType === 'mouse' ? Math.sign(n) * Math.min(1, Math.max(0, Math.abs(n) - 0.08) * 1.7) : Math.sign(n); hand.t = performance.now() / 1000; });
addEventListener('pointerdown', (e) => { if (mode !== 'title' || e.pointerType === 'mouse' || e.target.closest?.('button, .dial')) return; hand.down = true; hand.x = e.clientX < innerWidth / 2 ? -1 : 1; hand.t = performance.now() / 1000; });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { hand.down = false; });
function titleInput() {
  const k = input.k, key = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), now = performance.now() / 1000; if (key) { hand.x = key; hand.t = now; } else if (hand.keyed) hand.x = 0; hand.keyed = !!key; if (hand.down) hand.t = now;
  view.lift = innerWidth < innerHeight ? 0.15 : 0.12; const mine = ui.cur === 'title' && now - hand.t < 2.2; ui.flying(mine); return [mine ? { x: hand.x, fire: true } : autopilot(sim)];
}
function title() { ui.show('title', { touch: MOBILE, resume: Math.min(save.resume, unlocked()), unlocked: unlocked(), won: save.won || set.open, best: save.scores[0]?.score, sel: mode === 'title' && sim ? wanted || sim.level : Math.min(save.resume, unlocked()) }); audio.muffle(false); slow = 1; if (mode !== 'title') { wanted = Math.min(save.resume, unlocked()); demo(wanted); } }
function start(sector, kind = 'campaign') { run = { from: sector, kind }; sim = new Sim({ sector, players: kind === 'coop' ? 2 : 1, shields: set.mode === 'classic' ? 0 : 1, endless: kind === 'endless' }); mode = 'play'; slow = 1; view.lift = 0; view.ents.clear(); audio.start(); audio.muffle(false); audio.event({ type: 'go' }); fill(); keepAwake(true); ui.show(null); ui.last = {}; drain(); }
function finish(name) {
  const d = { score: sim.score, passed: sim.passed, mult: sim.multiplier, final: sim.finalScore, level: sim.level, record: sim.finalScore > (save.scores[0]?.score || 0), why: { wall: 'Hit a force wall', beam: 'Caught in the beam', shot: 'Shot down', ufo: 'A wasp got through', cube: 'Rammed', twister: 'Cut down in the spiral', invader: 'A mantis got you', seeker: 'A lancer found you' }[sim.cause] || 'Ship lost' };
  if (d.final > 0) { save.scores.push({ score: d.final, mode: run.kind, from: run.from, to: sim.sector, at: Date.now() }); save.scores.sort((a, b) => b.score - a.score); save.scores.length = Math.min(10, save.scores.length); } store.set('save', save); mode = name; keepAwake(false); ui.show(name, d); audio.muffle(name === 'over');
}

// Phone comforts. Each one is optional and fails quietly where the browser lacks it.
let awake = null; const keepAwake = async (on) => { try { if (on && !awake && MOBILE) awake = await navigator.wakeLock.request('screen'); else if (!on && awake) { const w = awake; awake = null; await w.release(); } } catch { awake = null; } };
const buzz = (p) => { if (MOBILE && set.buzz) try { navigator.vibrate?.(p); } catch { /* not allowed */ } };
const fill = () => { if (MOBILE && set.full && document.fullscreenEnabled && !document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); };

const act = (a, x) => {
  if (a !== 'set' && a !== 'pick') { audio.start(); audio.event({ type: 'ui' }); }
  switch (a) {
    case 'start': start(x); break; case 'pick': pick(x); break; case 'launch': start(wanted && wanted <= unlocked() ? wanted : Math.min(save.resume, unlocked())); view.warpK = 1; break; case 'coop': start(Math.min(save.resume, unlocked()), 'coop'); break; case 'endless': start(1, 'endless'); break;
    case 'retry': start(run.kind === 'endless' ? sim.sector : sim.level, run.kind); break;
    case 'onward': run.kind = 'endless'; sim.endless = true; sim.state = 'warp'; sim.stateT = 0; sim.emit('warp', { to: sim.sector + 1 }); mode = 'play'; ui.show(null); break;
    case 'title': title(); break; case 'pause': if (mode === 'play') { mode = 'pause'; ui.show('pause'); audio.muffle(true); } else if (mode === 'pause') ui.show('pause'); break; case 'resume': mode = 'play'; ui.show(null); audio.muffle(false); break;
    case 'sectors': ui.show('sectors', { unlocked: unlocked(), resume: Math.min(save.resume, unlocked()) }); break; case 'records': ui.show('records', { scores: save.scores }); break; case 'help': ui.show('help', { touch: MOBILE }); break;
    case 'settings': back = x || 'title'; ui.show('settings', { settings: set, back, touch: MOBILE, full: !!document.fullscreenEnabled }); break;
    case 'set': { const [k, v] = x; set[k] = v; store.set('settings', set); applySettings(); if (k === 'full' && !v && document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (k === 'quality') { autoQ = MOBILE || softGPU ? 'medium' : 'high'; view.setQuality(quality()); startPR(); view.prewarm((sim.level % 20) + 1); } break; }
  }
};
const ui = new UI(document.getElementById('ui'), act);
input.menu = (code, ev) => {
  if (code === 'Escape' || code === 'KeyP') { if (mode === 'play') act('pause'); else if (ui.cur === 'pause') act('resume'); else if (ui.cur === 'settings') act(back); else if (code === 'Escape' && ui.cur !== 'title') act('title'); return; }
  if (!ui.cur) return; if (ui.cur === 'title' && (code === 'Enter' || code === 'Space') && document.activeElement?.tagName !== 'BUTTON') { ev?.preventDefault(); act('launch'); return; }
  if (ui.move(code)) ev?.preventDefault(); else if ((code === 'Space' || (!ev && code === 'Enter')) && document.activeElement?.tagName === 'BUTTON') { ev?.preventDefault(); document.activeElement.click(); }
};
addEventListener('resize', () => { view.resize(); if (perf.f.length < 1e4 && MOBILE) startPR(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'play' && !DEV) act('pause'); audio.suspend(); awake = null; } else { audio.resume(); if (mode === 'play') keepAwake(true); } });
canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') document.body.classList.add('touch'); });
canvas.addEventListener('webglcontextlost', () => { if (mode === 'play') mode = 'pause'; audio.suspend(); const f = document.createElement('div'); f.id = 'fail'; f.innerHTML = '<h2>The graphics driver reset</h2><p>Your sector is saved. Reload to carry on, and try a lower graphics setting if it happens again.</p><button class="back">Reload</button>'; f.querySelector('button').onclick = () => location.reload(); document.body.append(f); });
audio.onBeat = () => { view.beat = 1; if (mode === 'title') { const r = document.documentElement.style; r.setProperty('--beat', 1); setTimeout(() => r.setProperty('--beat', 0), 110); } };

// Runs later only if the same run is still on the same sector. Waits out a pause.
function later(ms, f) { const s = sim, n = sim.sector, go = () => { if (sim !== s || sim.sector !== n) return; if (mode === 'pause') setTimeout(go, 200); else f(); }; setTimeout(go, ms); }

function drain() {
  const live = mode !== 'title';
  for (const e of sim.events) {
    view.event(e, sim); if (live) audio.event(e);
    if (e.type === 'sector') { enter(e.sector); if (!live) continue; if (run.kind !== 'endless' || e.sector <= 20) { save.unlocked = Math.max(save.unlocked, sim.level); save.resume = sim.level; store.set('save', save); } ui.say(sim.theme.name, sim.theme.boss === 'core' ? 'The gates will not open here' : e.sector === run.from && sim.passed === 0 ? MOBILE ? 'Hold the left or right side to steer' : 'Five gates to the exit' : `Sector ${e.sector}`); }
    if (!live) continue;
    if (e.type === 'boss') later(2100, () => mode === 'play' && ui.say({ saucer: 'Dreadnought', mother: 'Hive Queen', twins: 'The Twins', core: 'Event Horizon' }[e.kind], e.kind === 'core' ? 'Destroy every anchor' : 'Shoot it down, or take the gates'));
    if (e.type === 'ring') ui.toast(e.exit ? 'Sector clear' : `LV ${e.n > 4 ? 4 : e.n}`); if (e.type === 'lvlost') ui.toast('LV lost', true); if (e.type === 'shield') ui.toast('Shield lost', true); if (e.type === 'behind') ui.toast('Behind you', true); if (e.type === 'gainshield' || e.type === 'bossdead') ui.toast('Shield up'); if (e.type === 'bossphase') ui.say('Second ring', 'They turn the other way now', 1800); if (e.type === 'death') { slow = 0.25; buzz([60, 40, 160]); } if (e.type === 'shield') buzz(90); if (e.type === 'ring') buzz(18);
    if (e.type === 'over') later(1300, () => sim.state === 'over' && finish('over')); if (e.type === 'won') { save.won = true; save.resume = 1; store.set('save', save); later(3200, () => sim.state === 'won' && finish('won')); }
  }
  sim.events.length = 0;
}

// Hold the frame rate by trading resolution first, then a quality tier (Auto only).
const perf = { t: 0, n: 0, slowFor: 0, fps: 60, f: [], good: 0, cap: 0 };
function govern(dt) {
  perf.t += dt; perf.n++; perf.f.push(dt); if (perf.t < 1) return; perf.fps = perf.n / perf.t; perf.t = perf.n = 0;
  const typical = 1 / perf.f.sort((a, b) => a - b)[Math.floor(perf.f.length * 0.8)]; perf.f.length = 0; // steady speed: one hitch must not lower the quality
  if (set.fps) ui.fps(`${Math.round(perf.fps)} fps, ${Math.round(view.pr * 100)}% ${quality()}`); if (set.quality !== 'auto' || document.hidden || sim.stateT < 2.5) return; // ignore the moment a sector's shaders load
  if (typical < 54) { if (++perf.slowFor >= 2) { perf.slowFor = 0; perf.cap = view.pr * 0.96; if (view.pr > floorPR()) view.setPR(Math.max(floorPR() * 0.96, view.pr * (typical < 28 ? 0.76 : 0.88)));
    else if (autoQ !== 'low' && !perf.moving) { const next = autoQ === 'high' ? 'medium' : 'low'; perf.moving = true; // load the cheaper shaders first, then switch, so play does not freeze
      view.prewarm(sim.level, QUALITY[next]).finally(() => { perf.moving = false; if (set.quality !== 'auto') return; autoQ = next; const was = view.pr; view.setQuality(autoQ); view.setPR(was * 1.12); view.prewarm((sim.level % 20) + 1); }); } } } else { perf.slowFor = 0; if (MOBILE && typical > 57 && ++perf.good >= 6) { perf.good = 0; const up = Math.min(2, devicePixelRatio || 1, view.pr * 1.1); if (up < (perf.cap || 9) && up > view.pr) view.setPR(up); } } // room to spare: sharpen, but never past a level that was too slow
}
let prev = performance.now();
function advance(real) {
  slow = mode === 'play' && sim.state === 'over' ? Math.min(1, slow + real * 0.35) : 1; const dt = Math.min(real, 0.05) * slow, moving = mode !== 'pause';
  if (moving) { const n = Math.max(1, Math.ceil(dt / (1 / 90))), inp = mode === 'title' ? titleInput() : DEV && window.vb.bot ? sim.players.map((_, i) => autopilot(sim, i)) : input.read(sim.players.length, set.autofire); for (let i = 0; i < n; i++) sim.step(dt / n, inp); drain(); }
  if (mode === 'play') ui.update(sim); audio.intensity = sim.boss && !sim.boss.dead ? 1 : sim.gun / 5; view.frame(sim, moving ? dt : 0, real);
}
function loop(now) { requestAnimationFrame(loop); const real = Math.min(0.1, (now - prev) / 1000); if (real <= 0) return; prev = now; input.pollMenu(); advance(real); govern(real); }

startPR(); applySettings(); wanted = Math.min(save.resume, unlocked()); demo(wanted); title(); if (DEV) window.vb = { get sim() { return sim; }, get mode() { return mode; }, view, act, start, set, save, perf, audio, advance, skip(secs, stop) { for (let t = 0; t < secs && !(stop && stop(sim)); t += 1 / 60) { sim.step(1 / 60, sim.players.map((_, i) => autopilot(sim, i))); drain(); } }, bot: false, THEMES };
requestAnimationFrame(loop);
