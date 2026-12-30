// Enemy and boss models, their layered material, and the armour shards they break into.
// Local axes: +z faces the player, +y points to the middle of the tube.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { part, join, lathe, box, plate } from './models.js';

const PI = Math.PI, TAU = PI * 2, DARK = '#14161c', STEEL = '#3d434f', PALE = '#8b93a2', PAINT = '#ffffff';
/** Body of revolution along z from [radius, z] points. */
const spin = (pts, seg = 36) => lathe(pts, seg).rotateX(PI / 2);
const tube = (pts, r, seg = 24, rad = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rad);
/** Curved horn or leg that thins toward its tip. */
function horn(pts, r0, r1 = 0.01, seg = 20, rad = 9) {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(cv, seg, 1, rad), P = g.attributes.position, c = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { cv.getPointAt(i / seg, c); const r = r0 + (r1 - r0) * (i / seg) ** 0.8; for (let k = 0; k <= rad; k++) { const j = i * (rad + 1) + k; P.setXYZ(j, c.x + (P.getX(j) - c.x) * r, c.y + (P.getY(j) - c.y) * r, c.z + (P.getZ(j) - c.z) * r); } }
  g.computeVertexNormals(); return g;
}
const both = (f) => [1, -1].flatMap(f);
const mir = (pts, s) => (s > 0 ? pts : pts.map(([x, y]) => [-x, y]).reverse());
const mir3 = (pts, s) => pts.map(([x, y, z]) => [x * s, y, z]);
const sphere = (r, a = 22, b = 16) => new THREE.SphereGeometry(r, a, b);
const out = (hull, glow) => ({ hull: join(hull), glow: join(glow) });

/** Wasp: forward-swept fighter with a single eye. The common enemy. */
function wasp() {
  const hull = [part(spin([[0, 1.42], [0.13, 1.3], [0.27, 0.95], [0.42, 0.35], [0.45, -0.1], [0.36, -0.65], [0.2, -1.05], [0, -1.12]]), { c: PAINT, m: 1, s: [1.15, 0.8, 1] }),
    part(spin([[0.28, 1.0], [0.36, 0.98], [0.38, 0.86], [0.31, 0.8]]), { c: DARK, s: [1.15, 0.85, 1] }),
    part(plate([[0, 0.95], [0.12, 0.2], [0.1, -0.5], [-0.1, -0.5], [-0.12, 0.2]], 0.5, 0.03), { c: STEEL, at: [0, 0.32, -0.15] }), part(box(0.5, 0.16, 1.1, 0.06), { c: DARK, at: [0, -0.3, -0.1] })];
  const glow = [part(sphere(0.15), { c: '#777', at: [0, 0.03, 1.3], s: [1.5, 0.75, 0.8] }), part(sphere(0.055), { c: '#fff', at: [0, 0.03, 1.42], s: [0.7, 1.5, 0.6] })];
  for (const s of [1, -1]) {
    const r = [0, 0, s * 0.2];
    hull.push(part(plate(mir([[0.3, 0.55], [0.95, 0.42], [1.55, -0.25], [1.95, -1.35], [1.78, -1.2], [1.25, -0.42], [0.75, -0.28], [0.3, -0.4]], s), 0.07, 0.04), { c: STEEL, rot: r }),
      part(plate(mir([[0.42, 0.42], [0.92, 0.3], [1.42, -0.28], [1.6, -0.72], [1.18, -0.36], [0.72, -0.18], [0.42, -0.22]], s), 0.06, 0.05), { c: PAINT, m: 1, at: [0, 0.1, 0], rot: r }),
      part(plate(mir([[0.5, 0.36], [0.8, 0.26], [0.98, 0.0], [0.72, -0.06], [0.5, -0.06]], s), 0.05, 0.03), { c: DARK, at: [0, 0.19, 0], rot: r }),
      part(horn(mir3([[0.3, -0.14, 0.7], [0.62, -0.3, 1.15], [0.5, -0.34, 1.7], [0.2, -0.28, 1.95]], s), 0.12), { c: PALE, wag: 0.05, ph: s }),
      part(spin([[0, 0.45], [0.13, 0.4], [0.2, 0.1], [0.2, -0.35], [0.15, -0.5]], 20), { c: DARK, at: [s * 0.52, 0.02, -0.72] }), part(new THREE.TorusGeometry(0.165, 0.04, 8, 22), { c: PALE, at: [s * 0.52, 0.02, -1.2] }));
    glow.push(part(tube(mir3([[0.72, -0.02, 0.33], [1.22, 0.16, 0.46], [1.62, 0.28, 0.98], [1.86, 0.35, 1.32]], s), 0.032, 16, 6), { c: '#fff' }), part(new THREE.CircleGeometry(0.14, 18), { c: '#fff', at: [s * 0.52, 0.02, -1.2], rot: [0, PI, 0] }), part(box(0.05, 0.04, 0.5, 0.015), { c: '#999', at: [s * 0.3, 0.24, 0.32], rot: [0, s * 0.18, 0] }));
  }
  return out(hull, glow);
}

/** Ram: armoured drill that charges straight down a lane. */
function ram() {
  const hull = [part(new THREE.ConeGeometry(0.5, 1.15, 8, 3), { c: PALE, at: [0, 0, 1.25], rot: [PI / 2, 0, 0] })], glow = [part(new THREE.CylinderGeometry(0.42, 0.62, 1.9, 24), { c: '#444', rot: [PI / 2, 0, 0] })];
  [[0.62, 0.78, 0.5], [0.8, 0.98, 0.02], [0.92, 0.84, -0.48], [0.8, 0.5, -0.92]].forEach(([a, b, z], i) => hull.push(part(new THREE.CylinderGeometry(a, b, 0.36, 8, 1), { c: i % 2 ? DARK : STEEL, at: [0, 0, z], rot: [PI / 2, i * 0.2, 0] })));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4, c = Math.cos(a), s = Math.sin(a);
    hull.push(part(plate([[-0.3, 0.95], [0.3, 0.95], [0.5, 0.2], [0.36, -0.75], [0, -1.05], [-0.36, -0.75], [-0.5, 0.2]], 0.1, 0.05), { c: PAINT, m: 1, at: [c * 1.12, s * 1.12, 0.1], rot: [0, 0, a - PI / 2] }), part(plate([[-0.14, 0.7], [0.14, 0.7], [0.1, -0.62], [-0.1, -0.62]], 0.08, 0.02), { c: DARK, at: [c * 1.23, s * 1.23, 0.1], rot: [0, 0, a - PI / 2] }), part(box(0.16, 0.4, 0.3, 0.04), { c: STEEL, at: [c * 0.95, s * 0.95, 0], rot: [0, 0, a - PI / 2] }));
    glow.push(part(tube(Array.from({ length: 9 }, (_, k) => { const t = k / 8, b = a + t * 2.4, r = 0.51 * (1 - t) + 0.03; return [Math.cos(b) * r, Math.sin(b) * r, 0.7 + t * 1.12]; }), 0.035, 26, 5), { c: '#fff' }), part(box(0.05, 0.03, 1.3, 0.01), { c: '#fff', at: [c * 1.29, s * 1.29, 0.12], rot: [0, 0, a - PI / 2] })); }
  return out(hull, glow);
}

/** Shuriken: three hooked blades around an eye. Flies in long spirals. */
function shuriken() {
  const hull = [part(spin([[0, 0.36], [0.2, 0.32], [0.36, 0.12], [0.38, -0.1], [0.24, -0.3], [0, -0.34]], 28), { c: DARK }), part(new THREE.TorusGeometry(0.34, 0.06, 10, 32), { c: PALE, at: [0, 0, 0.14] })], glow = [part(sphere(0.17), { c: '#666', at: [0, 0, 0.3], s: [1, 1, 0.6] }), part(sphere(0.06), { c: '#fff', at: [0, 0, 0.4] })];
  for (let k = 0; k < 3; k++) { const turn = (g) => g.rotateX(PI / 2).rotateZ((k / 3) * TAU);
    hull.push(part(turn(plate([[0.18, 0.2], [0.7, 0.42], [1.22, 0.26], [1.55, -0.18], [1.66, -0.78], [1.32, -0.34], [0.92, -0.08], [0.5, -0.12], [0.18, -0.2]], 0.09, 0.05)), { c: STEEL }), part(turn(plate([[0.34, 0.12], [0.72, 0.28], [1.14, 0.16], [1.38, -0.16], [1.05, -0.02], [0.66, 0.04], [0.34, -0.02]], 0.22, 0.04)), { c: PAINT, m: 1 }));
    glow.push(part(turn(tube([[0.5, 0, -0.42], [0.95, 0, -0.45], [1.36, 0, -0.14], [1.6, 0, 0.3], [1.68, 0, 0.8]], 0.035, 20, 6)), { c: '#fff' })); }
  return out(hull, glow);
}

function limbs(hull, n, r, reach, up, wag, thick, c = DARK) {
  for (let i = 0; i < n; i++) for (const s of [1, -1]) { const t = n > 1 ? i / (n - 1) - 0.5 : 0, z = t * r * 2.1;
    hull.push(part(horn(mir3([[r * 0.45, 0, z * 0.5], [reach * 0.55, up, z * 0.9], [reach * 0.9, up * 0.25, z * 1.25], [reach, -up * 1.2, z * 1.5 + 0.12]], s), thick, 0.015, 22, 8), { c, m: 2, wag, ph: i * 1.9 + (s > 0 ? 0 : PI) }), part(sphere(thick * 1.25, 12, 9), { c: STEEL, at: [s * reach * 0.55, up, z * 0.9], wag: wag * 0.6, ph: i * 1.9 + (s > 0 ? 0 : PI) })); }
}
/** Mantis: living gunner that hovers and fires. */
function mantis() {
  const hull = [part(sphere(0.55, 30, 20), { c: '#d8a0b0', m: 2, at: [0, 0.02, -0.62], s: [0.95, 0.78, 1.25] }), part(sphere(0.42, 28, 18), { c: DARK, m: 2, at: [0, 0.05, 0.12], s: [1, 0.85, 1.05] }), part(sphere(0.34, 26, 18), { c: PAINT, m: 1, at: [0, 0.1, 0.68], s: [1.2, 0.8, 0.95] }),
    ...[0, 1, 2].map((i) => part(new THREE.SphereGeometry(0.6 - i * 0.07, 28, 10, 0, TAU, 0, 1.15), { c: PAINT, m: 1, at: [0, 0.12, -0.25 - i * 0.42], s: [1.0, 0.82, 0.62], rot: [-0.28, 0, 0] }))], glow = [];
  limbs(hull, 3, 0.55, 1.5, 0.55, 0.13, 0.085);
  for (const s of [1, -1]) { hull.push(part(horn(mir3([[0.28, 0.0, 0.4], [0.82, 0.32, 0.85], [0.75, 0.05, 1.45], [0.28, -0.2, 1.75]], s), 0.13), { c: PALE, wag: 0.08, ph: s * 1.3 }), part(horn(mir3([[0.12, 0.32, 0.8], [0.3, 0.72, 0.95], [0.62, 0.9, 0.7]], s), 0.035), { c: DARK, wag: 0.1, ph: s }));
    glow.push(part(sphere(0.12, 14, 10), { c: '#888', at: [s * 0.24, 0.16, 0.92], s: [1.3, 0.8, 0.8] }), part(sphere(0.06, 10, 8), { c: '#fff', at: [s * 0.1, 0.27, 0.92] }), part(sphere(0.1, 12, 8), { c: '#aaa', at: [s * 0.34, 0.2, -0.75], s: [0.7, 0.6, 1.6] })); }
  return out(hull, glow);
}

/** Lancer: needle that hunts you. */
function lancer() {
  const hull = [part(spin([[0, 1.5], [0.05, 1.3], [0.16, 0.7], [0.27, 0.2], [0.27, -0.4], [0.16, -0.85], [0, -0.9]], 24), { c: PAINT, m: 1 }), part(new THREE.TorusGeometry(0.33, 0.055, 10, 30), { c: DARK, at: [0, 0, 0.12] }), part(new THREE.TorusGeometry(0.23, 0.045, 8, 26), { c: PALE, at: [0, 0, -0.72] })], glow = [part(new THREE.TorusGeometry(0.41, 0.028, 8, 32), { c: '#fff', at: [0, 0, 0.12] }), part(new THREE.CircleGeometry(0.17, 18), { c: '#fff', at: [0, 0, -0.92], rot: [0, PI, 0] })];
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; const turn = (g) => g.rotateZ(a); hull.push(part(turn(plate([[0.22, 0.75], [0.62, 0.62], [1.05, -0.35], [0.98, -0.62], [0.55, 0.05], [0.22, -0.1]], 0.045, 0.03)), { c: STEEL }), part(turn(plate([[0.26, 0.6], [0.52, 0.5], [0.72, 0.05], [0.26, 0.05]], 0.085, 0.02)), { c: DARK })); glow.push(part(turn(tube([[0.3, 0, 0.72], [0.62, 0, 0.0], [1.02, 0, 0.55]].map(([x, y, z], k) => [x, y, k === 1 ? -0.08 : z]), 0.022, 14, 5)), { c: '#fff' }), part(sphere(0.055, 10, 8), { c: '#fff', at: [Math.cos(a) * 1.0, Math.sin(a) * 1.0, 0.6] })); }
  return out(hull, glow);
}

const greebles = (n, r, y, seed) => Array.from({ length: n }, (_, i) => { const h = (k) => Math.abs(Math.sin((i + seed) * 12.9898 + k * 78.233) * 43758.5) % 1, a = (i / n) * TAU + h(1) * 0.1; return part(box(0.12 + h(2) * 0.24, 0.06 + h(3) * 0.2, 0.12 + h(4) * 0.3, 0.02), { c: h(5) > 0.6 ? PALE : h(5) > 0.3 ? STEEL : DARK, at: [Math.cos(a) * r, y + h(3) * 0.05, Math.sin(a) * r], rot: [0, -a, 0] }); });
/** Dreadnought: crowned warship. Boss of sectors 5 and 15. */
function dreadnought() {
  const hull = [part(lathe([[0, -0.85], [0.9, -0.78], [1.5, -0.45], [2.35, -0.22], [2.55, 0], [2.3, 0.2], [1.55, 0.36], [1.35, 0.6], [0.95, 0.82], [0, 0.95]], 12), { c: STEEL }), part(lathe([[1.36, 0.42], [2.2, 0.28], [2.32, 0.36], [1.42, 0.62]], 12), { c: PAINT, m: 1 }), part(lathe([[0.55, -0.86], [1.15, -0.8], [1.2, -1.0], [0.62, -1.12]], 32), { c: DARK }), ...greebles(30, 1.75, 0.36, 3), ...greebles(24, 1.15, 0.72, 9), ...greebles(26, 2.0, -0.42, 21)], glow = [part(sphere(0.62, 30, 20), { c: '#333', at: [0, 0.78, 0], s: [1, 0.62, 1] }), part(sphere(0.2, 16, 12), { c: '#fff', at: [0, 1.1, 0], s: [1, 0.4, 1] }), part(new THREE.TorusGeometry(2.5, 0.045, 8, 72), { c: '#fff', rot: [PI / 2, 0, 0] }), part(new THREE.TorusGeometry(0.88, 0.07, 8, 48), { c: '#fff', at: [0, -1.05, 0], rot: [PI / 2, 0, 0] })];
  for (let i = 0; i < 6; i++) hull.push(part(new THREE.TorusGeometry(0.66, 0.05, 8, 24, PI), { c: DARK, at: [0, 0.76, 0], rot: [0, (i / 6) * PI, 0], s: [1, 0.64, 1] })); // cage over the reactor
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, turn = (g) => g.rotateY(-a), big = i % 2 ? 0.8 : 1;
    hull.push(part(turn(plate([[2.0, 0.32], [2.75 * big + 0.2, 0.26], [3.75 * big, -0.5], [3.1 * big, -0.28], [2.0, -0.34]], 0.14, 0.06)), { c: PAINT, m: 1, at: [0, 0.06, 0] }), part(turn(plate([[1.9, 0.44], [2.6, 0.36], [3.1 * big, -0.1], [2.5, -0.38], [1.9, -0.44]], 0.12, 0.04)), { c: DARK, at: [0, -0.08, 0] }));
    glow.push(part(turn(tube([[2.3, 0.18, -0.2], [2.9 * big, 0.2, -0.1], [3.6 * big, 0.12, 0.42]], 0.04, 14, 6)), { c: '#fff' }));
    if (i % 2 === 0) { const c = Math.cos(a + 0.39), s = Math.sin(a + 0.39); hull.push(part(sphere(0.3, 18, 12), { c: STEEL, at: [c * 1.85, -0.5, s * 1.85] }), part(new THREE.CylinderGeometry(0.07, 0.1, 1.1, 12), { c: DARK, at: [c * 1.95, -0.98, s * 1.95] }), part(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 12), { c: PALE, at: [c * 1.95, -1.45, s * 1.95] })); glow.push(part(sphere(0.085, 10, 8), { c: '#fff', at: [c * 1.95, -1.56, s * 1.95] })); } }
  return out(hull, glow);
}
/** Queen: huge living boss of sector 10. */
function queen() {
  const hull = [part(sphere(1.25, 44, 30), { c: '#e0a0b8', m: 2, at: [0, 0.1, -1.4], s: [1.05, 0.85, 1.3] }), part(sphere(0.95, 40, 26), { c: DARK, m: 2, at: [0, 0.1, 0.1], s: [1.1, 0.85, 1] }), part(sphere(0.78, 38, 26), { c: PAINT, m: 1, at: [0, 0.2, 1.25], s: [1.2, 0.82, 1] }), ...[0, 1, 2, 3].map((i) => part(new THREE.SphereGeometry(1.36 - i * 0.12, 36, 12, 0, TAU, 0, 1.2), { c: PAINT, m: 1, at: [0, 0.25, -0.35 - i * 0.7], s: [1.05, 0.85, 0.55], rot: [-0.3, 0, 0] }))], glow = [];
  limbs(hull, 4, 1.25, 3.5, 1.25, 0.2, 0.19);
  for (const s of [1, -1]) {
    hull.push(part(horn(mir3([[0.55, 0.1, 1.6], [1.35, 0.35, 2.3], [1.2, 0, 3.1], [0.45, -0.3, 3.5]], s), 0.3, 0.02, 28, 12), { c: PALE, wag: 0.14, ph: s * 1.2 }), part(horn(mir3([[0.4, 0.75, 1.2], [0.95, 1.7, 1.1], [1.9, 2.2, 0.5], [2.5, 2.1, 0.1]], s), 0.22, 0.02, 26, 10), { c: STEEL }), part(horn(mir3([[0.25, 0.85, 0.9], [0.4, 1.75, 0.5], [0.8, 2.5, -0.2]], s), 0.16, 0.02, 22, 10), { c: STEEL }));
    glow.push(part(sphere(0.26, 20, 14), { c: '#666', at: [s * 0.52, 0.36, 1.82], s: [1.3, 0.7, 0.8] }), part(sphere(0.13, 14, 10), { c: '#888', at: [s * 0.22, 0.62, 1.8] }), part(sphere(0.11, 12, 9), { c: '#fff', at: [s * 0.8, 0.58, 1.52] }));
    for (let i = 0; i < 4; i++) glow.push(part(sphere(0.24 - i * 0.03, 16, 12), { c: '#333', at: [s * (1.05 - i * 0.12), 0.1, -0.9 - i * 0.5], s: [0.7, 0.8, 1.3] }));
  }
  return out(hull, glow);
}
/** Anchor: one of four turbines holding the final boss open. */
function anchor() {
  const hull = [part(new THREE.TorusGeometry(1.75, 0.2, 14, 64), { c: STEEL }), part(new THREE.TorusGeometry(2.2, 0.09, 10, 64), { c: PALE, rot: [0.45, 0, 0] }), part(new THREE.TorusGeometry(2.35, 0.07, 10, 64), { c: DARK, rot: [0, 0.5, 0] })], glow = [part(new THREE.IcosahedronGeometry(0.72, 3), { c: '#444' }), part(sphere(0.26), { c: '#fff', at: [0, 0, 0.62] }), part(new THREE.TorusGeometry(1.48, 0.045, 8, 64), { c: '#fff', at: [0, 0, 0.12] })];
  for (let i = 0; i < 4; i++) hull.push(part(new THREE.TorusGeometry(0.84, 0.06, 8, 48), { c: i % 2 ? DARK : PALE, rot: [0, (i / 4) * PI, 0] }));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, turn = (g) => g.rotateX(PI / 2).rotateZ(a); hull.push(part(turn(plate([[1.55, 0.3], [2.35, 0.2], [2.95, -0.25], [2.3, -0.2], [1.55, -0.3]], 0.34, 0.06)), { c: PAINT, m: 1 }), part(turn(plate([[0.95, 0.09], [1.6, 0.16], [1.6, -0.16], [0.95, -0.09]], 0.2, 0.03)), { c: DARK }), part(box(0.24, 0.3, 0.66, 0.04), { c: STEEL, at: [Math.cos(a + 0.39) * 1.78, Math.sin(a + 0.39) * 1.78, 0], rot: [0, 0, a + 0.39] })); glow.push(part(turn(tube([[1.9, -0.2, 0], [2.4, -0.2, 0.02], [2.8, -0.2, 0.18]], 0.035, 10, 6)), { c: '#fff' })); }
  return out(hull, glow);
}
export const buildEnemies = () => ({ ufo: wasp(), cube: ram(), twister: shuriken(), invader: mantis(), seeker: lancer(), saucer: dreadnought(), mother: queen(), core: anchor() });

/** Jagged plates an enemy breaks into. */
export function shards() {
  return [1, 2, 3].map((k) => { const h = (i) => (Math.abs(Math.sin(i * 91.7 + k * 13.1) * 43758.5) % 1) - 0.5, pts = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(h(i) * 1.1, h(i + 20) * 0.26, h(i + 40) * 0.8)); return part(new ConvexGeometry(pts), { c: k === 1 ? PAINT : k === 2 ? STEEL : DARK, m: k === 1 ? 1 : 0 }); });
}

/**
 * Layered physical material shared by enemies and the player's ship: base metal, paint, clear coat.
 * Procedural maps from object space: panel lines and rivets (normal), wear and grime (roughness, metalness),
 * baked occlusion, a rim light, and light bleeding through living tissue.
 */
export function layered({ rim, paint, time, scale = 1, self = 0 }) {
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.85 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uRim: rim, uPaint: paint, uT: time, uSelf: { value: self } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aux; varying vec4 vAux; varying vec3 vObj; uniform float uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvAux=aux; vObj=position*${scale.toFixed(2)}; if(aux.y>0.){ float w=sin(uT*7.+aux.z)*aux.y*length(position.xy); transformed.y+=w; transformed.z+=cos(uT*7.+aux.z)*aux.y*.6*length(position.xy); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vAux; varying vec3 vObj; uniform vec3 uRim, uPaint; uniform float uSelf;
      float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
      float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+1.),f.x),f.y),f.z); }
      vec4 gLay; // groove, wear, grime, height
      void layers(){
        // large plates of uneven size; some are split again
        vec3 q=vObj*1.25+vec3(.5,0.,.31); q.x=abs(vObj.x)*1.25+.12; float row=floor(q.z); q.x+=h31(vec3(row,2.,7.))*.8; vec2 id=vec2(floor(q.x),row); vec2 f=fract(q.xz); float hh_=h31(vec3(id,1.));
        if(hh_>.45){ f.x=fract(f.x*2.); id.x+=.5*step(.5,fract(q.x)); } if(hh_<.3){ f.y=fract(f.y*2.); id.y+=.5*step(.5,fract(q.z)); }
        float px=max(fwidth(q.x)+fwidth(q.z),.01); vec2 b=min(f,1.-f)*vec2(hh_>.45?.5:1., hh_<.3?.5:1.); float e=min(b.x,b.y);
        float groove=(1.-smoothstep(.006,.006+px*1.2,e))*clamp(.045/px,0.,1.); float lip=(1.-smoothstep(.02,.05+px,e))*clamp(.05/px,0.,1.);
        float n=vn(vObj*5.)*.55+vn(vObj*13.)*.45; float tone=h31(vec3(id,3.));
        gLay=vec4(groove, smoothstep(.70,.78,n+lip*.10), smoothstep(.35,.85,vn(vObj*1.7+5.)), -groove*.35+lip*.06+(tone-.5)*.03);
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        layers(); float painted=step(.5,vAux.x)*step(vAux.x,1.5), tissue=step(1.5,vAux.x);
        vec3 baseC=diffuseColor.rgb; if(painted>.5) baseC=mix(uPaint*baseC*(.82+.36*h31(floor(vObj*1.25)+.5)), vec3(.34,.35,.38), gLay.y*.8);
        if(tissue>.5) baseC=mix(baseC*.75, baseC*mix(uPaint,vec3(1.),.35), vn(vObj*5.)); else baseC*=1.-gLay.x*.6;
        diffuseColor.rgb=baseC*mix(1.,.55,gLay.z*.6);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(.26,.52,gLay.z), mix(.42,.30,gLay.y), painted); if(tissue>.5) roughnessFactor=.38+.2*vn(vObj*11.);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(.92, mix(.12,.95,gLay.y), painted)*(1.-tissue);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hh=tissue>.5 ? vn(vObj*9.)*.22 : gLay.w*.16; vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition), r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1); vec2 dh=clamp(vec2(dFdx(hh),dFdy(hh)),-.08,.08); vec3 nn=abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2); if(dot(nn,nn)>1e-14) normal=normalize(nn); }`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=painted*(1.-gLay.y)+tissue*.55;')
      .replace('#include <opaque_fragment>', `float fr_=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.6); outgoingLight*=mix(.12,1.,smoothstep(.45,1.,vAux.w)); outgoingLight+=uRim*fr_*mix(.55,1.,vAux.w); outgoingLight+=uPaint*uSelf*(painted*.9+.1)*(1.-gLay.x)*vAux.w;
        if(tissue>.5) outgoingLight+=uPaint*(.10+.55*pow(1.-abs(dot(normal,normalize(vViewPosition))),1.4))*(.6+.4*vn(vObj*3.)); // light through thin tissue
        #include <opaque_fragment>`);
  };
  return m;
}
