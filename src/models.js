// Every model is built in code. Each enemy is one instanced "hull" (lit, vertex coloured) plus one instanced "glow" (HDR, feeds bloom).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
/** One coloured piece. m = material (0 bare metal, 1 painted armour, 2 living tissue), wag = how far it swings, ph = swing phase. */
export function part(g, { c = '#888', at = [0, 0, 0], rot = [0, 0, 0], s = 1, m = 0, wag = 0, ph = 0 } = {}) {
  g = g.index ? g.toNonIndexed() : g.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const sc = Array.isArray(s) ? s : [s, s, s];
  g.applyMatrix4(M.compose(new THREE.Vector3(...at), Q.setFromEuler(E.set(...rot)), new THREE.Vector3(...sc)));
  const n = g.attributes.position.count, col = new THREE.Color(c), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  // aux: material, swing, phase, and ambient occlusion from how far each surface faces away from the centre
  const x = new Float32Array(n * 4), P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < n; i++) { const px = P.getX(i), py = P.getY(i), pz = P.getZ(i), l = Math.hypot(px, py, pz) || 1, f = (px * N.getX(i) + py * N.getY(i) + pz * N.getZ(i)) / l; x.set([m, wag, ph, Math.min(1, 0.5 + 0.5 * Math.min(1, l * 0.9) * (0.55 + 0.45 * f) + 0.18 * f)], i * 4); }
  g.setAttribute('aux', new THREE.BufferAttribute(x, 4));
  return g;
}
export const join = (list) => mergeGeometries(list, false);
export const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg);
export const box = (x, y, z, r = 0.08) => new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2.1, y / 2.1, z / 2.1));
/** Flat plate from an outline in the xz plane, bevelled. */
export function plate(pts, h, bevel = 0.05) {
  const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3 });
  g.translate(0, 0, -h / 2); g.rotateX(-Math.PI / 2); return g;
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
  if (kind === 'shroom') for (let i = 0; i < 11; i++) { // fern fronds around the caps
    const a = i * 2.4 + rnd(i), r = 0.5 + rnd(i + 4) * 0.5, g = new THREE.PlaneGeometry(0.34, 1.5, 6, 10), P = g.attributes.position;
    for (let k = 0; k < P.count; k++) { const t = P.getY(k) / 1.5 + 0.5, x = P.getX(k), lobe = 0.35 + 0.65 * Math.abs(Math.sin(t * 17)); P.setXYZ(k, x * (1 - t) ** 0.6 * lobe * 1.7, 0.1 + t * 0.95 - t * t * 0.55 + Math.abs(x) * 0.25, t * 1.25); } g.computeVertexNormals(); g.rotateY(a);
    L.push(part(g, { c: i % 3 ? '#6fae4a' : '#a4d860', at: [Math.sin(a) * r * 0.3, 0, Math.cos(a) * r * 0.3], s: 0.8 + rnd(i + 9) * 0.35 })); }
  if (kind === 'lolly') for (let i = 0; i < 2; i++) { const x = i ? 0.5 : -0.4, z = i ? 0.4 : -0.5; L.push(part(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 8), { c: '#fff', at: [x, 0.4, z] }), part(new THREE.TorusGeometry(0.22, 0.13, 10, 24), { c: i ? '#9fd' : '#f9c', at: [x, 0.95, z] }), part(new THREE.SphereGeometry(0.2, 12, 8), { c: '#fff', at: [x, 0.95, z], s: [1, 1, 0.6] })); }
  if (!L.length) return null;
  return join(L);
}
