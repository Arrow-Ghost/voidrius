// DOM overlay: HUD, menus, sector map. The canvas underneath never stops rendering.
import { THEMES } from './themes.js';
import { GUNS, MAX_GUN } from './sim.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
const pad = (n, w = 2) => String(n).padStart(w, '0');
const fmt = (n) => n.toLocaleString('en-US');

/** Little nested-polygon portrait of a sector, drawn from its real cross-section and palette. */
function portrait(t) {
  const pts = (r, tw) => Array.from({ length: t.sides }, (_, i) => { const a = -Math.PI / 2 + Math.PI / t.sides + (i / t.sides) * 6.2832 + Math.PI + tw; return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`; }).join(' ');
  let s = ''; for (let i = 0; i < 7; i++) { const r = 74 * 0.66 ** i; s += `<polygon points="${pts(r, t.twist * i * 9)}" fill="${i % 2 ? t.fog : t.base}" fill-opacity=".85" stroke="${i % 3 === 2 ? t.second : t.accent}" stroke-width="${(1.9 * 0.8 ** i).toFixed(2)}"/>`; }
  return `<svg viewBox="8 18 84 64" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="100" height="100" fill="${t.fog}"/>${s}<circle cx="50" cy="50" r="4" fill="${t.far}"/></svg>`;
}

export class UI {
  constructor(root, act) {
    this.root = root; this.act = act; this.cur = null; this.last = {};
    root.innerHTML = `
    <div id="hud" hidden>
      <div class="tl"><span class="lab">Sector</span><b id="h-sec">01</b><span id="h-name"></span></div>
      <div class="mid"><div id="h-rings" role="img" aria-label="Gun power"></div><div id="h-boss" hidden><span></span><i></i></div></div>
      <div class="tr"><span class="lab">Score</span><b id="h-score">0</b><span id="h-mult"></span></div>
      <div id="h-shield"></div><div id="h-fps" hidden></div>
      <button id="h-pause" aria-label="Pause">II</button>
    </div>
    <div id="banner" aria-live="polite"></div><div id="toast" aria-live="polite"></div><div id="screen"></div>`;
    this.hud = $('#hud'); this.screen = $('#screen'); this.banner = $('#banner'); this.toastE = $('#toast');
    $('#h-rings').innerHTML = '<i><u></u></i>'.repeat(MAX_GUN); this.fills = [...document.querySelectorAll('#h-rings u')]; $('#h-pause').onclick = () => act('pause');
  }
  palette(t) { const s = document.documentElement.style; s.setProperty('--acc', t.accent); s.setProperty('--ring', t.ring); s.setProperty('--foe', t.enemy); s.setProperty('--fog', t.fog); }

  show(name, data = {}) {
    this.cur = name; const S = this.screen; S.className = name || ''; S.innerHTML = ''; this.hud.hidden = !(name === null || name === 'pause' || name === 'over' || name === 'won'); if (name) { this.banner.className = ''; this.toastE.className = ''; } if (!name) return; this[name](S, data);
    const f = S.querySelector('[data-first]') || S.querySelector('button'); if (f) f.focus({ preventScroll: true });
  }
  btn(label, action, arg, { sub, first, off } = {}) { const b = el('button', 'item', `<span>${label}</span>${sub ? `<small>${sub}</small>` : ''}`); if (first) b.dataset.first = 1; if (off) b.disabled = true; b.onclick = () => this.act(action, arg); return b; }
  list(...b) { const n = el('nav', 'menu'); n.append(...b.filter(Boolean)); return n; }

  title(S, d) {
    this.d = d; let n = 0; const word = (w) => [...w].map((c) => `<span style="--i:${n};--z:${(1 + ((n++ * 5) % 4) * 0.55).toFixed(2)}">${c}</span>`).join('');
    const L = el('div', 'left'); L.append(el('h1', this.seen ? '' : 'in', `<span class="sr">Voidrius</span><span aria-hidden="true">${word('VOIDRIUS')}</span>`)); this.seen = true;
    const go = this.btn('Launch', 'launch', null, { first: 1, sub: ' ' }); go.classList.add('go'); const m = this.list(go, this.btn('Sector map', 'sectors'), d.touch ? null : this.btn('Two pilots', 'coop'), this.btn('Endless', 'endless', null, { off: !d.won }), this.btn('Records', 'records'), this.btn('Settings', 'settings'), this.btn('How to fly', 'help')); if (!d.won) m.querySelector(':disabled').title = 'Clear sector 20 to open'; L.append(m);
    const C = el('section', 'card', '<p class="n"></p><h2></h2><p class="a"></p><p class="s"></p>'); C.setAttribute('aria-live', 'polite');
    const D = el('div', 'dial', THEMES.map((t, k) => `<i class="${k < d.unlocked ? '' : 'shut'}${t.boss ? ' boss' : ''}" style="--c:${t.accent}"><b>${pad(k + 1)}</b></i>`).join('')); Object.assign(D, { tabIndex: 0 }); for (const [k, v] of [['role', 'slider'], ['aria-label', 'Preview a sector'], ['aria-valuemin', 1], ['aria-valuemax', 20]]) D.setAttribute(k, v);
    const at = (e) => { const cells = [...D.children]; let k = cells.findIndex((c) => e.clientX < c.getBoundingClientRect().right); if (k < 0) k = 19; if (k + 1 !== this.sel) this.act('pick', k + 1); };
    D.onpointerdown = (e) => { D.setPointerCapture(e.pointerId); at(e); }; D.onpointermove = (e) => { if (D.hasPointerCapture(e.pointerId)) at(e); };
    S.append(L, C, D, el('p', 'fly', `<span>${d.touch ? 'Hold a side to fly' : 'Move the mouse to fly'}</span>${d.best ? `<span>Best ${fmt(d.best)}</span>` : ''}`)); this.demo(d.sel);
  }
  /** Points the title screen at a sector: dial, card and what Launch will start. */
  demo(sector) {
    this.sel = sector; if (this.cur !== 'title') return; const S = this.screen, t = THEMES[sector - 1], open = sector <= this.d.unlocked, D = S.querySelector('.dial'); if (!D) return;
    [...D.children].forEach((c, i) => c.classList.toggle('on', i === sector - 1)); D.setAttribute('aria-valuenow', sector); D.setAttribute('aria-valuetext', `${sector}, ${t.name}`);
    const C = S.querySelector('.card'); C.querySelector('.n').textContent = `Sector ${pad(sector)}${t.boss ? ', boss' : ''}`; C.querySelector('h2').textContent = t.name; C.querySelector('.a').textContent = t.about; C.querySelector('.s').textContent = open ? '' : `Locked. Clear sector ${pad(sector - 1)} to open it.`; C.classList.remove('sw'); void C.offsetWidth; C.classList.add('sw');
    const to = open ? sector : this.d.resume; S.querySelector('.go small').textContent = `${pad(to)} ${THEMES[to - 1].name}`; this.palette(t);
  }
  flying(on) { const e = this.screen.querySelector('.fly span'); if (e && this.wasFly !== on) { this.wasFly = on; e.textContent = on ? 'You have the controls' : this.d.touch ? 'Hold a side to fly' : 'Move the mouse to fly'; e.classList.toggle('on', on); } }
  head(S, title, back = 'title') { const h = el('header', '', `<h2>${title}</h2>`); const b = el('button', 'back', 'Back'); b.onclick = () => this.act(back); h.append(b); S.append(h); }
  sectors(S, d) {
    this.head(S, 'Sector map'); const g = el('div', 'grid');
    THEMES.forEach((t, i) => { const n = i + 1, open = n <= d.unlocked, b = el('button', 'tile', `${portrait(t)}<span class="n">${pad(n)}</span><span class="t">${open ? t.name : 'Locked'}</span>${t.boss ? '<em>Boss</em>' : ''}`); b.style.setProperty('--c', t.accent); b.disabled = !open; if (n === d.resume) b.dataset.first = 1; b.onclick = () => this.act('start', n); g.append(b); });
    S.append(g);
  }
  records(S, d) { this.head(S, 'Records'); if (!d.scores.length) { S.append(el('p', 'note', 'No runs yet. Finish one and it lands here.')); return; } const t = el('table', '', '<tr><th>Score</th><th>Mode</th><th>From</th><th>Reached</th><th>Date</th></tr>' + d.scores.map((s) => `<tr><td>${fmt(+s.score)}</td><td>${s.mode === 'coop' ? 'Two pilots' : s.mode === 'endless' ? 'Endless' : 'Campaign'}</td><td>${pad(+s.from)}</td><td>${pad(+s.to)}</td><td>${new Date(+s.at).toLocaleDateString()}</td></tr>`).join('')); S.append(t); }
  settings(S, d) {
    this.head(S, 'Settings', d.back); const s = d.settings, f = el('div', 'form');
    const pick = (k, label, opts, note) => { const r = el('div', 'row', `<span>${label}${note ? `<small>${note}</small>` : ''}</span>`), g = el('div', 'seg'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label); for (const [v, n] of opts) { const b = el('button', '', n); b.setAttribute('aria-pressed', s[k] === v); b.onclick = () => { this.act('set', [k, v]); g.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); }; g.append(b); } r.append(g); f.append(r); };
    const slide = (k, label) => { const r = el('label', 'row', `<span>${label}</span>`), i = el('input'); i.type = 'range'; i.min = 0; i.max = 1; i.step = 0.05; i.value = s[k]; i.oninput = () => this.act('set', [k, +i.value]); r.append(i); f.append(r); };
    const onoff = [[true, 'On'], [false, 'Off']];
    pick('quality', 'Graphics', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], 'Auto adjusts resolution to hold 60 fps'); pick('mode', 'Damage', [['pilot', 'Pilot'], ['classic', 'Classic']], 'Pilot starts with a shield. Classic is one hit.');
    slide('music', 'Music'); slide('sfx', 'Effects'); pick('autofire', 'Auto-fire', onoff); if (d.touch) { pick('buzz', 'Vibration', onoff); if (d.full) pick('full', 'Full screen', onoff); } pick('shake', 'Camera shake', onoff); pick('flash', 'Bright flashes', onoff); pick('fps', 'Show frame rate', onoff); pick('open', 'Open every sector', onoff, 'Skips unlocking'); S.append(f);
  }
  help(S, d) {
    const keys = d.touch ? '<dt>Steer</dt><dd>Hold the left or right side of the screen.</dd><dt>Fire</dt><dd>Automatic.</dd><dt>Pause</dt><dd>The button at the top right.</dd>' : null;
    this.head(S, 'How to fly'); S.append(el('div', 'how', `
      <dl>${keys || `<dt>Steer</dt><dd><kbd>A</kbd> <kbd>D</kbd> or <kbd>&larr;</kbd> <kbd>&rarr;</kbd>. On a phone, hold either side of the screen.</dd><dt>Fire</dt><dd>Automatic. To fire by hand, turn off Auto-fire in Settings and hold <kbd>Space</kbd>.</dd><dt>Pause</dt><dd><kbd>Esc</kbd></dd><dt>Two pilots</dt><dd>Pilot 1 uses <kbd>A</kbd> <kbd>D</kbd> and <kbd>W</kbd>. Pilot 2 uses <kbd>&larr;</kbd> <kbd>&rarr;</kbd> and <kbd>&uarr;</kbd>.</dd><dt>Gamepad</dt><dd>Stick or D-pad, any face button to fire.</dd>`}</dl>
      <dl><dt>Gates</dt><dd>One passes every ten seconds. Each of the first four upgrades your gun, and the fifth ends the sector.</dd><dt>Gun power</dt><dd>The bar at the top drains. When a segment runs out you lose a gun level, so a missed gate costs you. A hit costs the whole gun.</dd><dt>Score</dt><dd>Later sectors pay more, and every sector passed adds 0.1 to your multiplier.</dd><dt>Bosses</dt><dd>Sectors 5, 10, 15 and 20. Destroying one earns a shield. You can slip past the first three by taking the gates.</dd><dt>Force walls</dt><dd>They cannot be shot. Find the gap.</dd></dl>`));
  }
  pause(S) { S.append(el('h2', '', 'Paused'), this.list(this.btn('Resume', 'resume', null, { first: 1 }), this.btn('Restart sector', 'retry'), this.btn('Settings', 'settings', 'pause'), this.btn('Quit to title', 'title'))); }
  tally(d) { return `<p class="sum"><span>${fmt(d.score)}</span> points, ${d.passed} ${d.passed === 1 ? 'sector' : 'sectors'} passed, &times;${d.mult.toFixed(1)}</p><p class="final">${fmt(d.final)}</p>${d.record ? '<p class="rec">New best</p>' : ''}`; }
  over(S, d) { S.append(el('h2', '', d.why), el('div', '', this.tally(d)), this.list(this.btn(`Retry sector ${pad(d.level)}`, 'retry', null, { first: 1 }), this.btn('Sector map', 'sectors'), this.btn('Quit to title', 'title'))); }
  won(S, d) { S.append(el('h2', '', 'You made it through the hole'), el('div', '', this.tally(d)), this.list(this.btn('Keep going, endless', 'onward', null, { first: 1 }), this.btn('Quit to title', 'title'))); }

  say(big, small, ms = 2200) { this.banner.innerHTML = ''; this.banner.append(el('strong', '', big)); if (small) this.banner.append(el('span', '', small)); this.banner.className = ''; void this.banner.offsetWidth; this.banner.className = 'on'; clearTimeout(this.bt); this.bt = setTimeout(() => (this.banner.className = ''), ms); }
  toast(t, bad) { this.toastE.textContent = t; this.toastE.style.color = bad ? 'color-mix(in srgb, var(--foe) 45%, #fff)' : ''; this.toastE.className = ''; void this.toastE.offsetWidth; this.toastE.className = 'on'; }
  set(id, v, f) { if (this.last[id] !== v) { this.last[id] = v; f(v); } }
  update(sim) {
    const s = this.set.bind(this);
    s('sec', sim.sector, (v) => { $('#h-sec').textContent = pad(v); $('#h-name').textContent = sim.theme.name; }); s('score', sim.score, (v) => ($('#h-score').textContent = fmt(v))); s('mult', sim.multiplier.toFixed(1), (v) => ($('#h-mult').textContent = `×${v}`));
    const g = sim.gun;
    this.fills.forEach((e, i) => { const f = Math.max(0, Math.min(1, sim.power - i)); e.style.transform = `scaleX(${f.toFixed(3)})`; });
    s('low', g > 0 && sim.power - (g - 1) < 0.25, (v) => $('#h-rings').classList.toggle('low', v));
    s('gun', g, () => $('#h-rings').setAttribute('aria-label', `Gun level ${g}, ${GUNS[g].name}`));
    const B = sim.boss, hp = B && !B.dead ? Math.ceil(sim.bossHp() * 200) / 2 : -1; s('boss', hp, (v) => { $('#h-boss').hidden = v < 0; if (v >= 0) { $('#h-boss i').style.transform = `scaleX(${v / 100})`; $('#h-boss span').textContent = { saucer: 'Dreadnought', mother: 'Hive Queen', twins: 'The Twins', core: 'Event Horizon' }[B.kind]; } });
    s('sh', sim.players.map((p) => (p.alive ? p.shield : 'x')).join(), () => { $('#h-shield').innerHTML = sim.players.map((p, i) => `<div>${sim.players.length > 1 ? `<span>P${i + 1}</span>` : ''}${p.alive ? '<i class="on"></i>'.repeat(p.shield) + '<i></i>'.repeat(3 - p.shield) : (sim.players.length > 1 ? '<span>Out until next sector</span>' : '')}</div>`).join(''); });
  }
  fps(v) { const e = $('#h-fps'); e.hidden = v === null; if (v !== null) e.textContent = v; }
  move(code) {
    if (this.cur === 'title' && (code === 'ArrowLeft' || code === 'ArrowRight')) { const n = this.sel + (code === 'ArrowRight' ? 1 : -1); if (n >= 1 && n <= 20) this.act('pick', n); return true; }
    const it = [...this.screen.querySelectorAll('button:not(:disabled),input')]; if (!it.length) return false; const i = it.indexOf(document.activeElement); if (document.activeElement?.type === 'range' && (code === 'ArrowLeft' || code === 'ArrowRight')) return false;
    const cols = this.cur === 'sectors' && i > 0 ? getComputedStyle(this.screen.querySelector('.grid')).gridTemplateColumns.split(' ').length : 1; const horiz = ['sectors', 'settings'].includes(this.cur); let n = i;
    if (code === 'ArrowDown') n = i + cols; else if (code === 'ArrowUp') n = i - cols; else if (horiz && code === 'ArrowRight') n = i + 1; else if (horiz && code === 'ArrowLeft') n = i - 1; else return false;
    it[Math.max(0, Math.min(it.length - 1, n))].focus(); return true;
  }
}
