import { Sim, autopilot } from './sim.js';
import { THEMES } from './themes.js';
import { View, QUALITY } from './view.js';
import { Audio } from './audio.js';
import { Input } from './input.js';
import { UI } from './ui.js';

const DEV = location.hash.startsWith('#dev');
const store = { get(k, d) { try { return { ...d, ...JSON.parse(localStorage.getItem('voidbore.' + k) || '{}') }; } catch { return d; } }, set(k, v) { try { localStorage.setItem('voidbore.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const save = store.get('save', { unlocked: 1, resume: 1, won: false, scores: [] });
const set = store.get('settings', { quality: 'auto', mode: 'pilot', music: 0.6, sfx: 0.8, autofire: true, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, flash: !matchMedia('(prefers-reduced-motion: reduce)').matches, fps: false, open: false });

const canvas = document.getElementById('c');
let view; const quality = () => (set.quality === 'auto' ? autoQ : set.quality); let autoQ = 'high'; const softGPU = (() => { try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'); return /intel|uhd|iris|mali|adreno|swiftshader|vega/i.test(x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''); } catch { return true; } })(); if (softGPU) autoQ = 'medium'; // integrated graphics: medium effects, and never more than about 1.2 megapixels to begin with
const startPR = () => { if (set.quality === 'auto' && softGPU) view.setPR(Math.min(view.pr, Math.max(0.6, Math.sqrt(1.2e6 / (innerWidth * innerHeight))))); };
try { view = new View(canvas, quality()); } catch (e) { document.getElementById('ui').innerHTML = '<div id="fail"><h2>No WebGL 2 here</h2><p>Voidbore needs a browser with WebGL 2 and hardware acceleration turned on.</p></div>'; throw e; }
const audio = new Audio(), input = new Input(canvas);
let sim, mode = 'title', run = null, slow = 1, back = 'title', demoLeft = 0;
const unlocked = () => (set.open ? 20 : save.unlocked);

const applySettings = () => { view.shakeOn = set.shake ? 1 : 0; view.flashOn = set.flash ? 1 : 0; audio.music = set.music; audio.sfx = set.sfx; audio.volumes(); if (!set.fps) ui.fps(null); };
const enter = (sector) => { const t = THEMES[(sector - 1) % 20]; audio.theme(t.music); ui.palette(t); view.prewarm((sector % 20) + 1); };

function demo(sector = 1 + Math.floor(Math.random() * 20)) { sim = new Sim({ sector, god: true, endless: true }); demoLeft = 1; mode = 'title'; drain(); }
function title() { ui.show('title', { resume: Math.min(save.resume, unlocked()), unlocked: unlocked(), won: save.won || set.open, best: save.scores[0]?.score }); audio.muffle(false); slow = 1; if (mode !== 'title') demo(); ui.demo(sim.level); }
function start(sector, kind = 'campaign') { run = { from: sector, kind }; sim = new Sim({ sector, players: kind === 'coop' ? 2 : 1, shields: set.mode === 'classic' ? 0 : 1, endless: kind === 'endless' }); mode = 'play'; slow = 1; view.ents.clear(); audio.start(); audio.muffle(false); audio.event({ type: 'go' }); ui.show(null); ui.last = {}; drain(); }
function finish(name) {
  const d = { score: sim.score, passed: sim.passed, mult: sim.multiplier, final: sim.finalScore, level: sim.level, record: sim.finalScore > (save.scores[0]?.score || 0), why: { wall: 'Hit a force wall', beam: 'Caught in the beam', shot: 'Shot down', ufo: 'A wasp got through', cube: 'Rammed', twister: 'Cut down in the spiral', invader: 'A mantis got you', seeker: 'A lancer found you' }[sim.cause] || 'Ship lost' };
  if (d.final > 0) { save.scores.push({ score: d.final, mode: run.kind, from: run.from, to: sim.sector, at: Date.now() }); save.scores.sort((a, b) => b.score - a.score); save.scores.length = Math.min(10, save.scores.length); } store.set('save', save); mode = name; ui.show(name, d); audio.muffle(name === 'over');
}

const act = (a, x) => {
  if (a !== 'set') { audio.start(); audio.event({ type: 'ui' }); }
  switch (a) {
    case 'start': start(x); break; case 'coop': start(Math.min(save.resume, unlocked()), 'coop'); break; case 'endless': start(1, 'endless'); break;
    case 'retry': start(run.kind === 'endless' ? sim.sector : sim.level, run.kind); break;
    case 'onward': run.kind = 'endless'; sim.endless = true; sim.state = 'warp'; sim.stateT = 0; sim.emit('warp', { to: sim.sector + 1 }); mode = 'play'; ui.show(null); break;
    case 'title': title(); break; case 'pause': if (mode === 'play') { mode = 'pause'; ui.show('pause'); audio.muffle(true); } else if (mode === 'pause') ui.show('pause'); break; case 'resume': mode = 'play'; ui.show(null); audio.muffle(false); break;
    case 'sectors': ui.show('sectors', { unlocked: unlocked(), resume: Math.min(save.resume, unlocked()) }); break; case 'records': ui.show('records', { scores: save.scores }); break; case 'help': ui.show('help'); break;
    case 'settings': back = x || 'title'; ui.show('settings', { settings: set, back }); break;
    case 'set': { const [k, v] = x; set[k] = v; store.set('settings', set); applySettings(); if (k === 'quality') { autoQ = softGPU ? 'medium' : 'high'; view.setQuality(quality()); startPR(); view.prewarm((sim.level % 20) + 1); } break; }
  }
};
const ui = new UI(document.getElementById('ui'), act);
input.menu = (code, ev) => {
  if (code === 'Escape' || code === 'KeyP') { if (mode === 'play') act('pause'); else if (ui.cur === 'pause') act('resume'); else if (ui.cur === 'settings') act(back); else if (code === 'Escape' && ui.cur !== 'title') act('title'); return; }
  if (!ui.cur) return; if (ui.move(code)) ev?.preventDefault(); else if ((code === 'Space' || (!ev && code === 'Enter')) && document.activeElement?.tagName === 'BUTTON') { ev?.preventDefault(); document.activeElement.click(); }
};
addEventListener('resize', () => view.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (mode === 'play' && !DEV) act('pause'); audio.suspend(); } else audio.resume(); });
canvas.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') document.body.classList.add('touch'); });
canvas.addEventListener('webglcontextlost', () => { if (mode === 'play') mode = 'pause'; audio.suspend(); const f = document.createElement('div'); f.id = 'fail'; f.innerHTML = '<h2>The graphics driver reset</h2><p>Your sector is saved. Reload to carry on, and try a lower graphics setting if it happens again.</p><button class="back">Reload</button>'; f.querySelector('button').onclick = () => location.reload(); document.body.append(f); });
audio.onBeat = () => { view.beat = 1; };

// Runs later only if the same run is still on the same sector. Waits out a pause.
function later(ms, f) { const s = sim, n = sim.sector, go = () => { if (sim !== s || sim.sector !== n) return; if (mode === 'pause') setTimeout(go, 200); else f(); }; setTimeout(go, ms); }

function drain() {
  const live = mode !== 'title';
  for (const e of sim.events) {
    view.event(e, sim); if (live) audio.event(e);
    if (e.type === 'sector') { enter(e.sector); if (!live) { ui.demo(sim.level); continue; } if (run.kind !== 'endless' || e.sector <= 20) { save.unlocked = Math.max(save.unlocked, sim.level); save.resume = sim.level; store.set('save', save); } ui.say(sim.theme.name, sim.theme.boss === 'core' ? 'The gates will not open here' : e.sector === run.from && sim.passed === 0 ? 'Five gates to the exit' : `Sector ${e.sector}`); }
    if (!live) continue;
    if (e.type === 'boss') later(2100, () => mode === 'play' && ui.say({ saucer: 'Dreadnought', mother: 'Hive Queen', twins: 'The Twins', core: 'Event Horizon' }[e.kind], e.kind === 'core' ? 'Destroy every anchor' : 'Shoot it down, or take the gates'));
    if (e.type === 'ring') ui.toast(e.exit ? 'Sector clear' : `LV ${e.n > 4 ? 4 : e.n}`); if (e.type === 'lvlost') ui.toast('LV lost', true); if (e.type === 'shield') ui.toast('Shield lost', true); if (e.type === 'behind') ui.toast('Behind you', true); if (e.type === 'gainshield' || e.type === 'bossdead') ui.toast('Shield up'); if (e.type === 'bossphase') ui.say('Second ring', 'They turn the other way now', 1800); if (e.type === 'death') slow = 0.25;
    if (e.type === 'over') later(1300, () => sim.state === 'over' && finish('over')); if (e.type === 'won') { save.won = true; save.resume = 1; store.set('save', save); later(3200, () => sim.state === 'won' && finish('won')); }
  }
  sim.events.length = 0;
}

// Hold the frame rate by trading resolution first, then a quality tier (Auto only).
const perf = { t: 0, n: 0, slowFor: 0, fps: 60, f: [] };
function govern(dt) {
  perf.t += dt; perf.n++; perf.f.push(dt); if (perf.t < 1) return; perf.fps = perf.n / perf.t; perf.t = perf.n = 0;
  const typical = 1 / perf.f.sort((a, b) => a - b)[Math.floor(perf.f.length * 0.8)]; perf.f.length = 0; // steady speed: one hitch must not lower the quality
  if (set.fps) ui.fps(`${Math.round(perf.fps)} fps, ${Math.round(view.pr * 100)}% ${quality()}`); if (set.quality !== 'auto' || document.hidden || sim.stateT < 2.5) return; // ignore the moment a sector's shaders load
  if (typical < 54) { if (++perf.slowFor >= 2) { perf.slowFor = 0; if (view.pr > 0.52) view.setPR(Math.max(0.5, view.pr * (typical < 28 ? 0.76 : 0.88)));
    else if (autoQ !== 'low' && !perf.moving) { const next = autoQ === 'high' ? 'medium' : 'low'; perf.moving = true; // load the cheaper shaders first, then switch, so play does not freeze
      view.prewarm(sim.level, QUALITY[next]).finally(() => { perf.moving = false; if (set.quality !== 'auto') return; autoQ = next; view.setQuality(autoQ); view.setPR(Math.min(view.pr, 0.72)); view.prewarm((sim.level % 20) + 1); }); } } } else perf.slowFor = 0;
}
let prev = performance.now();
function advance(real) {
  slow = mode === 'play' && sim.state === 'over' ? Math.min(1, slow + real * 0.35) : 1; const dt = Math.min(real, 0.05) * slow, moving = mode !== 'pause';
  if (moving) { const n = Math.max(1, Math.ceil(dt / (1 / 90))), inp = mode === 'title' ? [autopilot(sim)] : DEV && window.vb.bot ? sim.players.map((_, i) => autopilot(sim, i)) : input.read(sim.players.length, set.autofire); for (let i = 0; i < n; i++) sim.step(dt / n, inp); drain(); }
  if (mode === 'title' && sim.state === 'warp') { ui.palette(THEMES[sim.sector % 20]); }
  if (mode === 'play') ui.update(sim); audio.intensity = sim.boss && !sim.boss.dead ? 1 : sim.gun / 5; view.frame(sim, moving ? dt : 0, real);
}
function loop(now) { requestAnimationFrame(loop); const real = Math.min(0.1, (now - prev) / 1000); if (real <= 0) return; prev = now; input.pollMenu(); advance(real); govern(real); }

startPR(); applySettings(); demo(DEV ? 1 : undefined); title(); if (DEV) window.vb = { get sim() { return sim; }, get mode() { return mode; }, view, act, start, set, save, perf, audio, advance, skip(secs, stop) { for (let t = 0; t < secs && !(stop && stop(sim)); t += 1 / 60) { sim.step(1 / 60, sim.players.map((_, i) => autopilot(sim, i))); drain(); } }, bot: false, THEMES };
requestAnimationFrame(loop);
