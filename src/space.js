// Tunnel coordinates: th = angle around the tube, d = distance ahead of the ship, h = height above the wall.
export const APOTHEM = 10;
export const TAU = Math.PI * 2;
export const HOVER = 1.55;

export const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

/** Signed angle from the centre of the polygon face that th sits on. A face is centred at -PI/2. */
export function faceLocal(th, sides) {
  const s = TAU / sides;
  let l = (th + Math.PI / 2 + s / 2) % s;
  if (l < 0) l += s;
  return l - s / 2;
}

/** Wall radius at an angle, for a polygon blended toward a circle by `round`. */
export function wallRadius(th, sides, round) {
  const poly = APOTHEM / Math.cos(faceLocal(th, sides));
  return lerp(poly, APOTHEM * 1.04, round);
}

/** Current tunnel shape shared by the renderer. Purely visual: gameplay only uses th and d. */
export const shape = { sides: 8, round: 0, bx: 0, by: 0, twist: 0 };

export function place(out, th, d, h, sh = shape) {
  const a = th + sh.twist * d;
  const r = wallRadius(th, sh.sides, sh.round) - h;
  const q = d > 0 ? d * d : 0;
  out.x = Math.cos(a) * r + sh.bx * q;
  out.y = Math.sin(a) * r + sh.by * q;
  out.z = -d;
  return out;
}

/** Roll about z that points an object's +Y at the tunnel axis, leaning toward the flat face normal. */
export function rollAt(th, d, sh = shape) {
  const flat = faceLocal(th, sh.sides) * (1 - sh.round) * 0.8;
  return th - flat + sh.twist * d + Math.PI / 2;
}

export const GLSL_SPACE = /* glsl */`
uniform float uSides, uRound, uTwist, uApo;
uniform vec2 uBend;
float faceLocal(float th){ float s = 6.28318530718/uSides; return mod(th + 1.57079632679 + s*.5, s) - s*.5; }
float wallR(float th){ return mix(uApo/cos(faceLocal(th)), uApo*1.04, uRound); }
vec3 place(float th, float d, float h){
  float a = th + uTwist*d; float r = wallR(th) - h; float q = max(d,0.); q*=q;
  return vec3(cos(a)*r + uBend.x*q, sin(a)*r + uBend.y*q, -d);
}
`;
