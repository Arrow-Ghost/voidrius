// Every model is built in code. Each enemy is one instanced "hull" (lit, vertex coloured) plus one instanced "glow" (HDR, feeds bloom).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
function part(g, { c = '#888', at = [0, 0, 0], rot = [0, 0, 0], s = 1 } = {}) {
  g = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const sc = Array.isArray(s) ? s : [s, s, s];
  g.applyMatrix4(M.compose(new THREE.Vector3(...at), Q.setFromEuler(E.set(...rot)), new THREE.Vector3(...sc)));
  const n = g.attributes.position.count, col = new THREE.Color(c), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const join = (list) => mergeGeometries(list, false);
const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg);
const box = (x, y, z, r = 0.08) => new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2.1, y / 2.1, z / 2.1));
/** Flat plate from an outline in the xz plane, bevelled. */
function plate(pts, h, bevel = 0.05) {
  const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  g.translate(0, 0, -h / 2); g.rotateX(-Math.PI / 2); return g;
}
const D = '#16181f', G = '#59606e', W = '#d9dee8';

function ufo(scale = 1) {
  const hull = [part(lathe([[0, -0.42], [0.55, -0.40], [0.95, -0.20], [1.62, -0.03], [1.70, 0.03], [1.55, 0.10], [0.92, 0.26], [0.70, 0.30], [0, 0.32]]), { c: '#8b93a3' }),
    part(new THREE.TorusGeometry(1.62, 0.07, 10, 48), { c: D, rot: [Math.PI / 2, 0, 0] })];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; hull.push(part(box(0.62, 0.05, 0.16, 0.02), { c: D, at: [Math.cos(a) * 1.18, 0.21, Math.sin(a) * 1.18], rot: [0, -a, -0.24] })); }
  const glow = [part(new THREE.SphereGeometry(0.60, 24, 12, 0, 6.3, 0, 1.6), { at: [0, 0.27, 0], s: [1, 0.95, 1], c: '#777' }),
    part(new THREE.TorusGeometry(0.72, 0.045, 8, 40), { at: [0, -0.36, 0], rot: [Math.PI / 2, 0, 0], c: '#fff' })];
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; glow.push(part(new THREE.SphereGeometry(0.095, 8, 6), { at: [Math.cos(a) * 1.38, -0.12, Math.sin(a) * 1.38], c: '#fff' })); }
  const o = { hull: join(hull), glow: join(glow) }; if (scale !== 1) { o.hull.scale(scale, scale, scale); o.glow.scale(scale, scale, scale); } return o;
}
function cube() {
  const hull = [], glow = [part(box(1.35, 1.35, 1.35, 0.1), { c: '#6a6a6a' })];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) hull.push(part(box(0.86, 0.86, 0.86, 0.13), { c: (x * y * z > 0) ? '#6c7484' : '#3a404c', at: [x * 0.48, y * 0.48, z * 0.48] }));
  for (const [a, b] of [[1, 2], [0, 2], [0, 1]]) for (const s of [-1, 1]) { const at = [0, 0, 0]; at[3 - a - b] = s * 0.93; hull.push(part(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 6), { c: D, at, rot: a === 1 ? [0, 0, Math.PI / 2] : a === 0 && b === 2 ? [0, 0, 0] : [Math.PI / 2, 0, 0] })); }
  return { hull: join(hull), glow: join(glow) };
}
function twister() {
  const hull = [part(new THREE.OctahedronGeometry(0.42, 0), { c: G, s: [1, 1, 1.7] })], glow = [];
  for (let k = 0; k < 3; k++) {
    const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = k * 2.0944 + t * 2.5; pts.push(new THREE.Vector3(Math.cos(a) * (0.25 + t * 0.95), Math.sin(a) * (0.25 + t * 0.95), 0.55 - t * 1.1)); }
    const cv = new THREE.CatmullRomCurve3(pts);
    hull.push(part(new THREE.TubeGeometry(cv, 22, 0.15, 6), { c: '#7d8698', s: [1, 1, 1] }));
    glow.push(part(new THREE.TubeGeometry(cv, 22, 0.07, 5), { c: '#fff', s: [1.13, 1.13, 1] }));
    glow.push(part(new THREE.SphereGeometry(0.17, 10, 8), { at: pts[14].toArray(), c: '#fff' }));
  }
  return { hull: join(hull), glow: join(glow) };
}
// Own voxel designs, mirrored left to right. o = hull, x = light
const BUG = ['..o....', '...oo..', '.oooooo', 'ooxxooo', 'ooxxooo', 'ooooooo', '.o.oo.o', 'o..o...'];
const QUEEN = ['o....o....', '.o..oo..oo', '..ooooooox', '.ooooooooo', 'ooxxxoooxx', 'ooxxxooxxx', 'oooooooooo', 'o.oooooooo', 'o.oo.oo.xx', '..o..o..oo', '.oo.oo....'];
function voxels(rows, s, dep) {
  const hull = [], glow = [], H = rows.length, Wd = rows[0].length, g = box(s * 0.96, s * 0.96, dep, s * 0.14);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '.') return; for (const m of [-1, 1]) {
    const at = [m * (Wd - x - 0.5) * s, (H / 2 - y - 0.5) * s, 0];
    if (ch === 'x') glow.push(part(g, { at, c: '#fff', s: [1, 1, 1.12] })); else hull.push(part(g, { at, c: (x + y) % 3 ? '#737c8d' : '#444b58', s: [1, 1, 0.85 + ((x * 7 + y * 3) % 4) * 0.12] }));
  } }));
  return { hull: join(hull), glow: join(glow) };
}
function seeker() {
  const hull = [part(new THREE.IcosahedronGeometry(0.62, 1), { c: '#3d4350' })], glow = [part(new THREE.TorusGeometry(0.72, 0.05, 8, 36), { c: '#fff' }), part(new THREE.SphereGeometry(0.26, 14, 10), { at: [0, 0, 0.52], c: '#fff' })];
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0]];
  for (const d of dirs) hull.push(part(new THREE.ConeGeometry(0.13, 0.55, 6), { c: W, at: d.map((v) => v * 0.86), rot: [0, 0, Math.atan2(d[1], d[0]) - Math.PI / 2] }));
  return { hull: join(hull), glow: join(glow) };
}
function core() {
  const hull = [part(new THREE.TorusGeometry(1.75, 0.22, 10, 48), { c: G }), part(new THREE.TorusGeometry(2.25, 0.10, 8, 48), { c: D, rot: [0.5, 0, 0] })], glow = [part(new THREE.IcosahedronGeometry(1.0, 1), { c: '#fff' })];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; hull.push(part(box(0.5, 0.34, 0.6, 0.06), { c: W, at: [Math.cos(a) * 1.8, Math.sin(a) * 1.8, 0], rot: [0, 0, a] })); }
  glow.push(part(new THREE.TorusGeometry(1.45, 0.05, 8, 48), { c: '#fff' }));
  return { hull: join(hull), glow: join(glow) };
}
function mothership() {
  const u = ufo(1.95), hull = [u.hull], glow = [u.glow];
  for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; hull.push(part(new THREE.CylinderGeometry(0.24, 0.42, 1.0, 8), { c: G, at: [Math.cos(a) * 1.7, -0.85, Math.sin(a) * 1.7] })); glow.push(part(new THREE.SphereGeometry(0.3, 12, 8), { c: '#fff', at: [Math.cos(a) * 1.7, -1.35, Math.sin(a) * 1.7] })); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; hull.push(part(new THREE.ConeGeometry(0.2, 0.9, 4), { c: W, at: [Math.cos(a) * 3.35, 0.05, Math.sin(a) * 3.35], rot: [0, -a, -Math.PI / 2] })); }
  hull.push(part(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), { c: W, at: [0, 2.1, 0] })); glow.push(part(new THREE.SphereGeometry(0.16, 10, 8), { c: '#fff', at: [0, 2.75, 0] }));
  return { hull: join(hull), glow: join(glow) };
}

export function ship() {
  const hull = [
    part(plate([[0, 2.0], [0.34, 0.9], [0.5, -0.5], [0.34, -1.15], [-0.34, -1.15], [-0.5, -0.5], [-0.34, 0.9]], 0.26, 0.09), { c: '#e4e9f2' }),
    part(plate([[0.3, 0.65], [1.75, -0.95], [1.78, -1.4], [1.1, -1.05], [0.3, -0.95]], 0.08, 0.035), { c: '#c5ccd9' }), part(plate([[-0.3, 0.65], [-0.3, -0.95], [-1.1, -1.05], [-1.78, -1.4], [-1.75, -0.95]], 0.08, 0.035), { c: '#c5ccd9' }),
    part(plate([[0.55, 0.15], [1.35, -0.72], [1.1, -0.86], [0.55, -0.6]], 0.13, 0.02), { c: '#22252e' }), part(plate([[-0.55, 0.15], [-0.55, -0.6], [-1.1, -0.86], [-1.35, -0.72]], 0.13, 0.02), { c: '#22252e' }),
    part(box(0.07, 0.62, 0.8, 0.03), { c: '#aeb6c6', at: [0.62, 0.3, 0.92], rot: [0.35, 0, -0.42] }), part(box(0.07, 0.62, 0.8, 0.03), { c: '#aeb6c6', at: [-0.62, 0.3, 0.92], rot: [0.35, 0, 0.42] }),
    part(new THREE.CylinderGeometry(0.25, 0.20, 0.62, 16), { c: '#2c3039', at: [0.3, 0.02, 1.2], rot: [Math.PI / 2, 0, 0] }), part(new THREE.CylinderGeometry(0.25, 0.20, 0.62, 16), { c: '#2c3039', at: [-0.3, 0.02, 1.2], rot: [Math.PI / 2, 0, 0] }),
    part(new THREE.CylinderGeometry(0.05, 0.06, 1.0, 8), { c: '#2c3039', at: [1.0, -0.06, -0.05], rot: [Math.PI / 2, 0, 0] }), part(new THREE.CylinderGeometry(0.05, 0.06, 1.0, 8), { c: '#2c3039', at: [-1.0, -0.06, -0.05], rot: [Math.PI / 2, 0, 0] }),
  ];
  const glow = [part(new THREE.CircleGeometry(0.19, 20), { c: '#fff', at: [0.3, 0.02, 1.53] }), part(new THREE.CircleGeometry(0.19, 20), { c: '#fff', at: [-0.3, 0.02, 1.53] }),
    part(box(0.035, 0.03, 1.5, 0.01), { c: '#888', at: [1.18, 0.07, 0.42], rot: [0, 0.74, 0] }), part(box(0.035, 0.03, 1.5, 0.01), { c: '#888', at: [-1.18, 0.07, 0.42], rot: [0, -0.74, 0] })];
  const glass = part(new THREE.SphereGeometry(0.3, 24, 14), { c: '#0a1626', at: [0, 0.2, -0.45], s: [0.8, 0.72, 2.2] });
  return { hull: join(hull), glow: join(glow), glass };
}

export const buildEnemies = () => ({ ufo: ufo(), cube: cube(), twister: twister(), invader: voxels(BUG, 0.2, 0.5), seeker: seeker(), saucer: mothership(), mother: voxels(QUEEN, 0.36, 1.1), core: core() });

/** Rounded gate frame that stands on the wall, opening toward the ship. */
export function gate() {
  const w = 3.3, h = 3.9, r = 0.8, y0 = -0.15, p = new THREE.CurvePath(), v = (x, y) => new THREE.Vector3(x, y, 0);
  const seg = (a, b) => p.add(new THREE.LineCurve3(a, b)), arc = (a, c, b) => p.add(new THREE.QuadraticBezierCurve3(a, c, b));
  seg(v(-w + r, y0), v(w - r, y0)); arc(v(w - r, y0), v(w, y0), v(w, y0 + r)); seg(v(w, y0 + r), v(w - 0.5, h - r)); arc(v(w - 0.5, h - r), v(w - 0.6, h), v(w - 0.6 - r, h));
  seg(v(w - 0.6 - r, h), v(-w + 0.6 + r, h)); arc(v(-w + 0.6 + r, h), v(-w + 0.6, h), v(-w + 0.5, h - r)); seg(v(-w + 0.5, h - r), v(-w, y0 + r)); arc(v(-w, y0 + r), v(-w, y0), v(-w + r, y0));
  const frame = new THREE.TubeGeometry(p, 120, 0.2, 8, true), inner = new THREE.TubeGeometry(p, 120, 0.075, 6, true); inner.scale(0.93, 0.93, 1); inner.translate(0, 0.13, 0);
  return { frame: part(frame, { c: '#aab2c2' }), glow: join([part(inner, { c: '#fff' }), part(inner, { c: '#777', at: [0, 0, 0.5] }), part(inner, { c: '#777', at: [0, 0, -0.5] })]) };
}

/** Scenery that grows from the walls. Always lower than the ship's hover height. */
export function prop(kind) {
  const L = [];
  const rnd = (i) => { const x = Math.sin(i * 127.1 + 3.3) * 43758.5; return x - Math.floor(x); };
  if (kind === 'crystal') for (let i = 0; i < 6; i++) L.push(part(new THREE.ConeGeometry(0.16 + rnd(i) * 0.16, 0.8 + rnd(i + 9) * 0.6, 6), { c: '#fff', at: [(rnd(i + 1) - 0.5) * 1.5, 0.35, (rnd(i + 2) - 0.5) * 1.8], rot: [(rnd(i + 3) - 0.5) * 1.1, i, (rnd(i + 4) - 0.5) * 1.1] }));
  else if (kind === 'rock') for (let i = 0; i < 4; i++) { const g = new THREE.IcosahedronGeometry(0.5 + rnd(i) * 0.5, 1); const a = g.attributes.position; for (let k = 0; k < a.count; k++) { const f = 0.78 + 0.35 * rnd(Math.round(a.getX(k) * 50) + Math.round(a.getY(k) * 50) * 3 + Math.round(a.getZ(k) * 50) * 7); a.setXYZ(k, a.getX(k) * f, a.getY(k) * f * 0.7, a.getZ(k) * f); } g.computeVertexNormals(); L.push(part(g, { c: i % 2 ? '#aaa' : '#ddd', at: [(rnd(i + 5) - 0.5) * 2, 0, (rnd(i + 6) - 0.5) * 2.2] })); }
  else if (kind === 'chip') { L.push(part(box(1.7, 0.3, 2.3, 0.05), { c: '#2a2f2c', at: [0, 0.22, 0] })); for (let i = 0; i < 8; i++) for (const s of [-1, 1]) L.push(part(box(0.28, 0.07, 0.12, 0.02), { c: '#ffe2a0', at: [s * 0.95, 0.12, -0.95 + i * 0.27] })); for (let i = 0; i < 3; i++) L.push(part(new THREE.CylinderGeometry(0.2, 0.2, 0.7, 14), { c: '#8fb', at: [-1.6 + i * 0.1, 0.35, -0.7 + i * 0.7] })); }
  else if (kind === 'pipe') { for (const x of [-0.5, 0, 0.5]) L.push(part(new THREE.CylinderGeometry(0.17, 0.17, 7, 12), { c: x ? '#999' : '#c98', at: [x, 0.35, 0], rot: [Math.PI / 2, 0, 0] })); for (const z of [-2.6, 0, 2.6]) L.push(part(box(1.6, 0.62, 0.3, 0.05), { c: '#555', at: [0, 0.3, z] })); L.push(part(new THREE.TorusGeometry(0.4, 0.07, 8, 20), { c: '#f64', at: [0, 0.95, 1], rot: [Math.PI / 2, 0, 0] })); }
  else if (kind === 'pillar') { L.push(part(box(1.2, 0.3, 1.2, 0.05), { c: '#ddd', at: [0, 0.12, 0] }), part(new THREE.CylinderGeometry(0.3, 0.42, 0.95, 10), { c: '#fff', at: [0, 0.6, 0] }), part(new THREE.OctahedronGeometry(0.32), { c: '#fff', at: [0, 1.2, 0] })); }
  else if (kind === 'fin') L.push(part(plate([[0, 1.6], [0.13, -1.4], [-0.13, -1.4]], 0.75, 0.04), { c: '#bbb', at: [0, 0.35, 0] }), part(box(0.7, 0.18, 2.8, 0.05), { c: '#777', at: [0, 0.08, 0.2] }));
  else if (kind === 'pod') for (let i = 0; i < 5; i++) L.push(part(new THREE.SphereGeometry(0.28 + rnd(i) * 0.3, 14, 10), { c: i % 2 ? '#fbb' : '#fff', at: [(rnd(i + 2) - 0.5) * 1.7, 0.2, (rnd(i + 8) - 0.5) * 1.9], s: [1, 1.3, 1] }));
  else if (kind === 'coral') for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.2 + rnd(i) * 0.6; L.push(part(new THREE.CylinderGeometry(0.06, 0.13, 1.0, 7), { c: '#fdd', at: [Math.cos(a) * r, 0.4, Math.sin(a) * r], rot: [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6] }), part(new THREE.SphereGeometry(0.13, 8, 6), { c: '#fff', at: [Math.cos(a) * (r + 0.28), 0.84, Math.sin(a) * (r + 0.28)] })); }
  else if (kind === 'shroom') for (let i = 0; i < 4; i++) { const x = (rnd(i) - 0.5) * 1.8, z = (rnd(i + 3) - 0.5) * 1.8, k = 0.6 + rnd(i + 6) * 0.6; L.push(part(new THREE.CylinderGeometry(0.08 * k, 0.14 * k, 0.8 * k, 8), { c: '#eed', at: [x, 0.38 * k, z] }), part(new THREE.SphereGeometry(0.42 * k, 18, 8, 0, 6.3, 0, 1.7), { c: '#fb8', at: [x, 0.72 * k, z], s: [1, 0.7, 1] })); }
  else if (kind === 'lolly') for (let i = 0; i < 2; i++) { const x = i ? 0.5 : -0.4, z = i ? 0.4 : -0.5; L.push(part(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), { c: '#fff', at: [x, 0.4, z] }), part(new THREE.TorusGeometry(0.22, 0.13, 10, 24), { c: i ? '#9fd' : '#f9c', at: [x, 0.95, z] }), part(new THREE.SphereGeometry(0.2, 12, 8), { c: '#fff', at: [x, 0.95, z], s: [1, 1, 0.6] })); }
  else return null;
  return join(L);
}
