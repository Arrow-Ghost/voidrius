// Tunnel wall mesh and material. Two instances exist so a new sector can roll in behind a moving boundary.
import * as THREE from 'three';
import { GLSL_SPACE, APOTHEM, TAU } from './space.js';
import { NOISE, surfaceGLSL } from './surfaces.js';
import { THEMES } from './themes.js';

export const NL = 6;
const geoCache = new Map();
function tubeGeometry(sides) {
  if (geoCache.has(sides)) return geoCache.get(sides);
  const per = Math.max(1, Math.round(96 / sides)), nu = sides * per, nv = 110;
  const pos = new Float32Array((nu + 1) * (nv + 1) * 3); let k = 0;
  for (let j = 0; j <= nv; j++) {
    const t = j / nv, d = -16 + 266 * (0.45 * t + 0.55 * t * t);
    for (let i = 0; i <= nu; i++) { pos[k++] = (i / nu) * TAU; pos[k++] = d; pos[k++] = 0; }
  }
  const idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -110), 400);
  geoCache.set(sides, g); return g;
}

const VERT = /* glsl */`
${GLSL_SPACE}
varying float vTh, vD; varying vec3 vP;
void main(){ // shift angles so faces line up with polygon corners
  float th = position.x - 1.57079632679 - 3.14159265359/uSides; vTh = th; vD = position.y;
  vP = place(th, position.y, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.);
}`;

const frag = (i, q) => /* glsl */`
#define OCT ${q.oct}
${q.reflect ? '#define REFLECT' : ''}
#define VAP ${q.vap}
#define NS ${q.shadows}
#define NL ${NL}
varying float vTh, vD; varying vec3 vP;
uniform float uTime, uTravel, uFogD, uClipMin, uClipMax, uFlash, uBeat, uDetail;
uniform vec3 uBase, uAcc, uSec, uFog, uFar, uHead;
uniform vec4 uLP[NL]; uniform vec3 uLC[NL]; uniform vec3 uShip[2]; uniform vec4 uSh[NS+1]; uniform vec3 uVap;
${GLSL_SPACE}
float gAA; int gOct = OCT;
${NOISE}
${surfaceGLSL(i)}
Surf at(float th, float d){
  float t = th + 1.57079632679 + 3.14159265359/uSides; float a = fract(t/6.28318530718); float s = d + uTravel;
  float ph = a*6.28318530718; return surf(a, s, vec3(cos(ph)*10., sin(ph)*10., s), faceLocal(th)/(3.14159265359/uSides));
}
vec3 fogc(float d){ return mix(uFog, uFar, smoothstep(90., 235., d)*.55); }
float D(float nh, float r){ float a=r*r; a*=a; float k=nh*nh*(a-1.)+1.; return a/(3.1416*k*k); }
// Vapour lying along the walls and drifting through the bore, marched along the view ray.
// uVap: density, how tightly it hugs the wall, share left in the open middle.
vec4 vapour(vec3 to){
  vec3 rd=to-cameraPosition; float L=length(rd); rd/=L; float len=min(L,105.), T=1.; vec3 acc=vec3(0.); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for(int i=0;i<VAP;i++){ float t=(float(i)+j)/float(VAP); t=t*t*len+2.; float dt=2.*sqrt(t/len)/float(VAP)*len; vec3 p=cameraPosition+rd*min(t,L); float d=max(-p.z,0.); vec2 q=p.xy-uBend*d*d; float r=length(q)/uApo; float h=max(1.-r,0.);
    vec3 np=vec3(q*.14, (d+uTravel)*.05)+vec3(0.,uTime*.05,0.); float n=textureLod(uNoise,np*.34,0.).r;
#if VAP > 3
    n=n*.65+textureLod(uNoise,np*.9+.3,0.).r*.35;
#endif
    float dens=uVap.x*smoothstep(.40,.78,n)*(exp(-h*uVap.y)+uVap.z);
    float a=1.-exp(-dens*dt*.055); vec3 li=mix(uFog*1.3,uFar,.25+.45*smoothstep(20.,110.,d))*.62+uAcc*.05; vec3 e=uLP[1].xyz-p; li+=uLC[1]*.022/(1.+dot(e,e)*.10); e=uLP[2].xyz-p; li+=uLC[2]*.018/(1.+dot(e,e)*.08);
    acc+=T*a*li; T*=1.-a; }
  return vec4(acc,T);
}
void main(){
  if (vD < uClipMin || vD > uClipMax) discard;
  float d = max(vD,0.); vec3 V = normalize(cameraPosition - vP); 
  gAA = clamp(max(fwidth(vD)*.12, fwidth(vP.x)+fwidth(vP.y))*.12, .0015, .5);
  if (d > 45.) gOct = max(OCT-1,2); if (d > 100.) gOct = 2;
  Surf m = at(vTh, vD);
  float aw = vTh + uTwist*vD - faceLocal(vTh)*(1.-uRound);
  vec3 N = -vec3(cos(aw), sin(aw), 0.); N = normalize(N + vec3(0.,0.,-2.*dot(uBend*d, N.xy)));
  // bump from the height field's screen-space derivatives
  float fade = exp(-d*.022) * uDetail; vec3 sx = dFdx(vP), sy = dFdy(vP); vec3 r1 = cross(sy,N), r2 = cross(N,sx); float det = dot(sx,r1);
  vec2 dh = clamp(vec2(dFdx(m.h), dFdy(m.h)), -.6, .6) * fade; vec3 g = sign(det)*(dh.x*r1 + dh.y*r2); vec3 Nb = normalize(abs(det)*N - g);
  if (!(dot(Nb,Nb) > .5)) Nb = N;
  float nv = max(dot(Nb,V), .02); vec3 F0 = mix(vec3(.04), m.alb, m.metal); vec3 F = F0 + (1.-F0)*pow(1.-nv,5.)*(1.-m.rough*.8);
  vec3 dif = m.alb*(1.-m.metal), col = m.emi*(1.+.35*uBeat);
  // ambient: glow of the far end plus fog colour
  float toEnd = .5 + .5*dot(Nb, vec3(0.,0.,-1.)); float ao = 1.-.5*(1.-uRound)*smoothstep(.72,1.,abs(faceLocal(vTh))/(3.14159265359/uSides)); // corners see less light
  col += ao*(dif + F0*(.35+.9*m.metal))*(uFog*.9 + uFar*(.16+.28*toEnd) + uAcc*.05);
  if (d < 130.) for (int i=0;i<NL;i++){ // headlight, engine, bolts, blasts
    vec3 L = uLP[i].xyz - vP; float dd = dot(L,L), R = uLP[i].w; if (dd > R*R*9. || R <= 0.) continue; L *= inversesqrt(dd);
    float nl = max(dot(Nb,L),0.), at_ = 1./(1.+dd/(R*R)*6.); at_ *= at_; vec3 H = normalize(L+V); float rr = max(m.rough,.09);
    col += uLC[i]*at_*nl*(dif + F*min(D(max(dot(Nb,H),0.),rr)*.25, 6.));
  }
#ifdef REFLECT
  // one real bounce: trace the reflected ray across the tube and shade what it hits
  float gloss = (1.-m.rough); gloss *= gloss;
  if (d < 150. && gloss*max(F.x,max(F.y,F.z)) > .03) {
    vec3 R = reflect(-V, normalize(mix(N,Nb,.6))); vec2 P = vP.xy - uBend*d*d; float A = dot(R.xy,R.xy); float t = -2.*dot(P,R.xy)/max(A,1e-3);
    if (t > 0.) { vec3 Q = vec3(P + R.xy*t, vP.z + R.z*t); float qd = -Q.z; vec3 rc = fogc(qd);
      if (qd > -16. && qd < 170.) { float sv = gAA; gOct = 2; gAA = max(gAA*2., .02 + m.rough*.25); Surf k = at(atan(Q.y,Q.x) - uTwist*qd, qd); gAA = sv; rc = mix(rc, k.emi + k.alb*(uFog+uFar*.22), exp(-pow(max(qd,0.)*uFogD,1.4))); }
      col += min(rc, vec3(6.))*F*gloss*1.15; }
  }
#else
  col += F*(1.-m.rough)*fogc(80.)*.9;
#endif
  // contact shadow and engine wash under each ship
  for (int i=0;i<2;i++) if (uShip[i].z > 0.) { float da = mod(vTh-uShip[i].x+3.14159,6.28318)-3.14159; vec2 e = vec2(da*uApo/1.5, (vD+.2)/1.9); col *= 1.-.72*exp(-dot(e,e)*1.6)*uShip[i].z; }
#if NS > 0
  if (d < 110.) for (int i=0;i<NS;i++) if (uSh[i].w > 0.) { float da = mod(vTh-uSh[i].x+3.14159,6.28318)-3.14159; vec2 e = vec2(da*uApo, vD-uSh[i].y)/uSh[i].z; col *= 1.-uSh[i].w*exp(-dot(e,e)*1.3); } // soft shadows of enemies
#endif
  col += uAcc*uFlash*.25*(dif+.05);
  col = mix(fogc(d), col, exp(-pow(d*uFogD,1.5)));
#if VAP > 0
  { vec4 vp = vapour(vP); col = col*vp.a + vp.rgb; }
#endif
  float edge = min(abs(vD-uClipMin), abs(vD-uClipMax)); if (uClipMin > -15. || uClipMax < 240.) col += (uAcc+.4)*exp(-edge*.55)*3.;
  gl_FragColor = vec4(min(max(col,0.), vec3(24.)), 1.);
}`;

const col = (hex) => new THREE.Color(hex);
const matCache = new Map();
/** Shared across both tubes and the warp: lights, time and ship positions. */
const NS = 48, nd = new Uint16Array(NS ** 3);
{ let a = 1234567; for (let i = 0; i < nd.length; i++) { a = (Math.imul(a, 1664525) + 1013904223) | 0; nd[i] = THREE.DataUtils.toHalfFloat(((a >>> 8) & 0xffff) / 65535); } }
const noiseTex = new THREE.Data3DTexture(nd, NS, NS, NS);
Object.assign(noiseTex, { format: THREE.RedFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
export const shared = {
  uNoise: { value: noiseTex },
  uTime: { value: 0 }, uFlash: { value: 0 }, uBeat: { value: 0 }, uHead: { value: new THREE.Vector3() }, uDetail: { value: 1 },
  uLP: { value: Array.from({ length: NL }, () => new THREE.Vector4()) }, uLC: { value: Array.from({ length: NL }, () => new THREE.Vector3()) },
  uShip: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uSh: { value: Array.from({ length: 9 }, () => new THREE.Vector4()) },
};
// density, wall hug, share in the open. Storm clouds fill the bore; clean sectors get a trace.
const VAPOUR = { 1: [0.45, 8, 0.03], 2: [0.7, 6, 0.06], 4: [0.7, 6, 0.08], 6: [0.8, 4, 0.12], 8: [0.55, 7, 0.04], 10: [2.0, 2.2, 0.5], 12: [0.35, 9, 0.02], 13: [0.35, 8, 0.02], 14: [1.0, 5, 0.12], 15: [0.4, 9, 0.02], 16: [0.8, 6, 0.08], 17: [0.45, 6, 0.06], 19: [1.0, 4, 0.12], 20: [0.6, 4, 0.12] };
export function tunnelMaterial(level, q) {
  const key = `${level}|${q.oct}|${q.reflect}|${q.vap}|${q.shadows}`; if (matCache.has(key)) return matCache.get(key);
  const t = THEMES[level - 1];
  const m = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: frag(level - 1, q), side: THREE.DoubleSide,
    uniforms: { ...shared,
      uSides: { value: t.sides }, uRound: { value: t.round }, uTwist: { value: t.twist }, uApo: { value: APOTHEM }, uBend: { value: new THREE.Vector2() },
      uTravel: { value: 0 }, uVap: { value: new THREE.Vector3(...(VAPOUR[level] || [0.35, 8, 0.03])) }, uFogD: { value: t.fogD }, uClipMin: { value: -16 }, uClipMax: { value: 260 },
      uBase: { value: col(t.base) }, uAcc: { value: col(t.accent) }, uSec: { value: col(t.second) }, uFog: { value: col(t.fog) }, uFar: { value: col(t.far) } },
  });
  matCache.set(key, m); return m;
}
export function makeTube() { const m = new THREE.Mesh(tubeGeometry(8), new THREE.MeshBasicMaterial()); m.frustumCulled = false; m.visible = false; m.renderOrder = 0.5; return m; }
export function setTube(mesh, level, q) { mesh.geometry = tubeGeometry(THEMES[level - 1].sides); mesh.material = tunnelMaterial(level, q); mesh.userData.level = level; mesh.visible = true; }
