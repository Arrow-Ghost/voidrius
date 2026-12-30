// Keyboard, gamepad and touch, reduced to { x, fire } per player.
export class Input {
  constructor(el) {
    this.k = new Set(); this.touch = new Map(); this.menu = () => {}; this.touchUsed = false; this.pad = {};
    addEventListener('keydown', (e) => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code) && e.target.tagName !== 'INPUT') e.preventDefault(); if (!e.repeat) { this.k.add(e.code); this.menu(e.code, e); } });
    addEventListener('keyup', (e) => this.k.delete(e.code)); addEventListener('blur', () => this.k.clear());
    const T = (e) => { if (e.pointerType === 'mouse') return; this.touchUsed = true; if (e.type === 'pointerdown' || this.touch.has(e.pointerId)) this.touch.set(e.pointerId, e.clientX); };
    el.addEventListener('pointerdown', T); el.addEventListener('pointermove', T); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => this.touch.delete(e.pointerId));
  }
  read(players, auto) {
    const K = this.k, ax = (l, r) => (r.some((c) => K.has(c)) ? 1 : 0) - (l.some((c) => K.has(c)) ? 1 : 0); let tx = 0;
    for (const x of this.touch.values()) tx = x < innerWidth / 2 ? -1 : 1;
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const gp = (i) => { const p = pads[i]; if (!p) return { x: 0, f: false }; let x = Math.abs(p.axes[0]) > 0.18 ? p.axes[0] : 0; if (p.buttons[14]?.pressed) x = -1; if (p.buttons[15]?.pressed) x = 1; return { x, f: [0, 1, 2, 3, 5, 7].some((b) => p.buttons[b]?.pressed) }; };
    const clip = (v) => Math.max(-1, Math.min(1, v));
    if (players === 2) { const a = gp(0), b = gp(1); return [{ x: clip(ax(['KeyA'], ['KeyD']) + a.x), fire: auto || K.has('KeyW') || K.has('Space') || a.f }, { x: clip(ax(['ArrowLeft'], ['ArrowRight']) + b.x), fire: auto || K.has('ArrowUp') || K.has('Enter') || b.f }]; }
    const a = gp(0); return [{ x: clip(ax(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']) + tx + a.x), fire: auto || this.touch.size > 0 || K.has('Space') || K.has('KeyW') || K.has('ArrowUp') || a.f }];
  }
  /** Gamepad buttons as menu key codes, edge triggered. */
  pollMenu() {
    const p = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null; if (!p) return; const now = { Enter: p.buttons[0]?.pressed, Escape: p.buttons[1]?.pressed || p.buttons[9]?.pressed, ArrowUp: p.buttons[12]?.pressed || p.axes[1] < -0.6, ArrowDown: p.buttons[13]?.pressed || p.axes[1] > 0.6, ArrowLeft: p.buttons[14]?.pressed || p.axes[0] < -0.6, ArrowRight: p.buttons[15]?.pressed || p.axes[0] > 0.6 };
    for (const k in now) { if (now[k] && !this.pad[k]) this.menu(k, null); this.pad[k] = now[k]; }
  }
}
