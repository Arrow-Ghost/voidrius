// Draws the simulation. Reads Sim state every frame and turns sim events into light, sparks and shockwaves.
import * as THREE from 'three';
import { THEMES } from './themes.js';
import { shape, place, rollAt, wallRadius, wrap, damp, clamp, lerp, TAU, HOVER, APOTHEM, GLSL_SPACE } from './space.js';
import { makeTube, setTube, tunnelMaterial, shared, NL } from './tunnel.js';
import { buildEnemies, layered, shards } from './foes.js';
import { ship as shipModel, gate as gateModel, prop as propModel } from './models.js';
import { Sparks, Air } from './particles.js';
import { Post } from './post.js';
import { makeCity } from './city.js';

export const QUALITY = {
  low: { oct: 2, reflect: false, msaa: 0, bloom: true, glow: 0.3, pr: 0.7, air: 0.5, vap: 0, shadows: 2, lens: 6 },
  medium: { oct: 3, reflect: false, msaa: 2, bloom: true, glow: 0.34, pr: 1, air: 0.8, vap: 2, shadows: 2, lens: 6 },
  high: { oct: 4, reflect: true, msaa: 4, bloom: true, glow: 0.5, pr: 1.25, air: 1, vap: 6, shadows: 8, lens: 12 },
  ultra: { oct: 5, reflect: true, msaa: 4, bloom: true, glow: 0.5, pr: 2, air: 1, vap: 10, shadows: 8, lens: 16 },
};
const SIZE = { ufo: 1.42, cube: 1.3, twister: 1.3, invader: 1.45, seeker: 1.4 };
const BOLT = [[0.9, 0.6], [1.35, 1.1], [1.25, 1.0], [1.3, 1.0], [1.6, 1.5]]; // thickness and length of a bolt per gun level
const RIBS = new Set([1, 3, 7, 8, 9, 15, 17, 18]);
const HEIGHT = { ufo: 1.9, cube: 1.75, twister: 1.6, invader: 1.9, seeker: 1.6 };
const v = new THREE.Vector3(), v2 = new THREE.Vector3(), m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eu = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), c1 = new THREE.Color(), c2 = new THREE.Color(), white = new THREE.Color('#fff');
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function inst(geo, mat, n) { const m = new THREE.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, c1.set(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; return m; }

export class View {
  constructor(canvas, quality) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.r.toneMapping = THREE.NoToneMapping; this.r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(74, 1, 0.3, 420);
    this.scene.fog = new THREE.FogExp2(0, 0.01);
    this.q = { ...QUALITY[quality] }; this.t = 0; this.trauma = 0; this.shakeOn = 1; this.flashOn = 1; this.camTh = -Math.PI / 2; this.camV = 0; this.bend = new THREE.Vector2(); this.warpK = 0; this.beat = 0; this.blasts = []; this.ents = new Map(); this.envs = new Map(); this.level = 0; this.grey = 0; this.hurt = 0; this.flash = new THREE.Color(0, 0, 0); this.ringFx = [];
    this.build(); this.post = new Post(this.r, this.scene, this.cam, this.q); this.pr = Math.min(this.q.pr, devicePixelRatio || 1);
    this.resize();
  }

  build() {
    const S = this.scene;
    this.tA = makeTube(); this.tB = makeTube(); S.add(this.tA, this.tB);
    this.hemi = new THREE.HemisphereLight('#fff', '#223', 0.7); this.sun = new THREE.DirectionalLight('#fff', 0.9); this.sun.position.set(0, 2, 9); this.pt = new THREE.PointLight('#fff', 0, 60, 1.6); S.add(this.hemi, this.sun, this.pt);
    this.rimE = { value: new THREE.Color() }; this.rimS = { value: new THREE.Color() };
    this.paintE = { value: new THREE.Color() }; this.paintS = { value: new THREE.Color('#dfe6f2') };
    this.matE = layered({ rim: this.rimE, paint: this.paintE, time: shared.uTime, self: 0.42 }); this.matE.fog = false; this.matE.envMapIntensity = 1.2; /* enemies must read against any wall */ this.matG = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    const models = buildEnemies(); this.pool = {};
    for (const k in models) { const n = ['saucer', 'mother', 'core'].includes(k) ? 4 : 70; this.pool[k] = { hull: inst(models[k].hull, this.matE, n), glow: inst(models[k].glow, this.matG, n), n: 0 }; S.add(this.pool[k].hull, this.pool[k].glow); }

    // ships
    const sm = shipModel(); this.ships = [];
    this.flameU = { uT: shared.uTime, uC: { value: new THREE.Color() }, uK: { value: 1 } };
    const flameM = new THREE.ShaderMaterial({ uniforms: this.flameU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float vY; varying vec3 vN,vE; uniform float uT,uK; void main(){ vY=uv.y; vec3 p=position; p.xz*=1.+.12*sin(uT*60.+p.y*9.); p.y*=uK*(.9+.1*sin(uT*47.)); vec4 c=modelViewMatrix*vec4(p,1.); vN=normalMatrix*normal; vE=-c.xyz; gl_Position=projectionMatrix*c; }',
      fragmentShader: 'varying float vY; varying vec3 vN,vE; uniform vec3 uC; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vE))),1.5); float a=(1.-vY); float di=pow(.5+.5*cos(vY*31.),7.)*pow(f,2.)*(1.-vY)*step(.04,vY); vec3 c=mix(uC*2.2,vec3(3.5),pow(a,5.)*f)+vec3(5.,4.4,4.)*di; gl_FragColor=vec4(c,min(1.,a*a*f+di)); }' /* bright diamonds where the exhaust shocks stand still */ });
    const cone = new THREE.CylinderGeometry(0.02, 0.17, 2.4, 14, 6, true); cone.translate(0, 1.2, 0);
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group(), hull = new THREE.Mesh(sm.hull, layered({ rim: this.rimS, paint: this.paintS, time: shared.uTime, scale: 1.3 })), glow = new THREE.Mesh(sm.glow, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })), glass = new THREE.Mesh(sm.glass, new THREE.MeshPhysicalMaterial({ color: '#0b1a2c', metalness: 0.2, roughness: 0.03, clearcoat: 1, envMapIntensity: 2.4 }));
      hull.material.envMapIntensity = 0.75; hull.material.fog = false;
      g.add(hull, glow, glass);
      for (const x of [0.3, -0.3]) { const f = new THREE.Mesh(cone, flameM); f.rotation.x = Math.PI / 2; f.position.set(x, 0.02, 1.5); f.renderOrder = 6; g.add(f); }
      const sh = new THREE.Mesh(new THREE.SphereGeometry(2.05, 40, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: shared.uTime, uC: { value: new THREE.Color() }, uK: { value: 0 } },
        vertexShader: 'varying vec3 vN,vE,vO; void main(){ vO=position; vec4 c=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vE=-c.xyz; gl_Position=projectionMatrix*c; }',
        fragmentShader: 'varying vec3 vN,vE,vO; uniform vec3 uC; uniform float uK,uT; void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vE))),3.); vec3 q=abs(fract(vO*1.5+.5)-.5); float h=smoothstep(.07,.0,min(q.x,min(q.y,q.z))); float s=smoothstep(.12,.0,abs(fract(vO.z*.25-uT*.7)-.5)); gl_FragColor=vec4(uC*(f*1.6+h*(.10+s*.6)+uK*(f*3.+h)), min(1.,f+h*.4)); }' }));
      sh.scale.set(1, 0.62, 1.15); sh.renderOrder = 7; g.add(sh); g.userData = { hull, glow, glass, sh, roll: 0, bank: 0 }; g.visible = false; this.ships.push(g); S.add(g);
    }

    // wingtip vortices: two ribbons per ship, drawn from where the tips have been
    this.vort = Array.from({ length: 4 }, () => { const n = 26, g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(n * 4), 2).setUsage(THREE.DynamicDrawUsage)); for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color() } }, vertexShader: 'attribute vec2 aA; varying vec2 vA; void main(){ vA=aA; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vA; uniform vec3 uC; void main(){ float e=1.-abs(vA.x); gl_FragColor=vec4(uC*(e*e+.6*pow(e,8.)),vA.y); }' })); m.frustumCulled = false; m.visible = false; m.renderOrder = 6; m.userData.h = []; S.add(m); return m; });
    // vapour cone that snaps on around the ship at full warp
    { const c = new THREE.CylinderGeometry(0.5, 3.4, 2.6, 56, 10, true); c.rotateX(Math.PI / 2); c.translate(0, 0, 0.4); this.coneV = new THREE.Mesh(c, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0 }, uT: shared.uTime }, vertexShader: 'varying vec2 vU; varying vec3 vN,vE; void main(){ vU=uv; vec4 c=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vE=-c.xyz; gl_Position=projectionMatrix*c; }', fragmentShader: 'varying vec2 vU; varying vec3 vN,vE; uniform float uK,uT; float n(vec2 p){ return .5+.25*sin(p.x*37.+uT*9.+sin(p.y*21.-uT*31.)*2.)+.25*sin(p.x*83.-p.y*33.+uT*43.); } void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vE))),1.4); float a=smoothstep(0.,.25,vU.y)*smoothstep(1.,.55,vU.y); gl_FragColor=vec4(vec3(.85,.93,1.)*(.35+f)*n(vU)*1.1, a*uK*.75); }' })); this.coneV.visible = false; this.coneV.renderOrder = 6; S.add(this.coneV); }
    // armour plates thrown off by destroyed enemies
    this.frag = shards().map((g) => { const m = inst(g, this.matE, 46); S.add(m); return m; }); this.bits = [];
    this.city = makeCity(shared); S.add(this.city);

    // bolts and shots
    const bolt = new THREE.CapsuleGeometry(0.085, 2.6, 3, 8); bolt.rotateX(Math.PI / 2);     this.bolts = inst(bolt, new THREE.MeshBasicMaterial({ fog: false }), 140);
    this.shotA = inst(new THREE.IcosahedronGeometry(0.42, 2), new THREE.MeshBasicMaterial({ fog: false }), 120); this.shotB = inst(new THREE.TorusGeometry(0.72, 0.07, 6, 24), new THREE.MeshBasicMaterial({ fog: false }), 120);
    S.add(this.bolts, this.shotA, this.shotB);

    // gates
    const gm = gateModel(); this.gates = [];
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group(), film = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 3.9), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: shared.uTime, uC: { value: new THREE.Color() }, uK: { value: 1 } }, vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 vU; uniform vec3 uC; uniform float uT,uK; void main(){ float l=length(vU*vec2(1.,.8)); float e=smoothstep(1.,.8,max(abs(vU.x),abs(vU.y))); float r=pow(.5+.5*sin(l*17.+uT*7.),8.); float s=.5+.5*sin(vU.y*70.+uT*11.); gl_FragColor=vec4(uC*(.16+r*.65+s*.07+pow(l,3.)*.4)*uK, e*.85); }' }));
      film.position.y = 1.9; film.renderOrder = 3;
      const frame = new THREE.Mesh(gm.frame, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.22 })), glow = new THREE.Mesh(gm.glow, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
      g.add(frame, glow, film); g.userData = { frame, glow, film }; g.visible = false; this.gates.push(g); S.add(g);
    }

    // energy walls and beams follow the tunnel in the vertex shader
    const strip = (nu, nv) => { const g = new THREE.PlaneGeometry(1, 1, nu, nv); g.translate(0.5, 0.5, 0); return g; };
    const space = () => ({ uSides: { value: 8 }, uRound: { value: 0 }, uTwist: { value: 0 }, uApo: { value: APOTHEM }, uBend: { value: new THREE.Vector2() }, uT: shared.uTime, uC: { value: new THREE.Color() }, uTh: { value: 0 }, uD: { value: 0 }, uLen: { value: 1 }, uK: { value: 1 } });
    this.walls = Array.from({ length: 5 }, () => { const m = new THREE.Mesh(strip(96, 6), new THREE.ShaderMaterial({ uniforms: space(), transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `${GLSL_SPACE} varying vec2 vU; uniform float uTh,uD,uLen; void main(){ vU=vec2(uv.x*uLen*2.2,uv.y); vec3 p=place(uTh+uv.x*uLen,uD,uv.y*3.7-.1); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: 'varying vec2 vU; uniform vec3 uC; uniform float uT,uLen,uK; void main(){ vec2 x=vec2(vU.x*2.4,vU.y*3.2); x.x+=.5*mod(floor(x.y),2.); vec2 f=abs(fract(x)-.5); float hx=max(f.x,f.y*.92+f.x*.28); float g=smoothstep(.40,.47,hx); float top=smoothstep(.10,.0,abs(vU.y-.96)); float bot=smoothstep(.07,.0,vU.y-.02); float en=min(vU.x,uLen*2.2-vU.x); float side=smoothstep(.09,.0,en); float sc=pow(.5+.5*sin(vU.y*9.-uT*8.),6.); float e=top+bot+side*1.6; gl_FragColor=vec4(uC*(.18+g*.8+sc*.35+e*3.2)*uK, clamp(.46+g*.3+e,0.,1.)); }' })); m.frustumCulled = false; m.visible = false; m.renderOrder = 2; S.add(m); return m; });
    this.beams = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(strip(6, 60), new THREE.ShaderMaterial({ uniforms: { ...space(), uW: { value: 0.1 }, uOn: { value: 0 }, uFrom: { value: 80 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: `${GLSL_SPACE} varying vec2 vU; uniform float uTh,uW,uOn,uFrom,uT; void main(){ vU=vec2(uv.x*2.-1.,uv.y); float d=mix(-12.,uFrom,uv.y); float w=uW*(uOn>.5?1.35+.12*sin(uT*70.+d*.4):.5); vec3 p=place(uTh+vU.x*w,d,.55+1.2*(1.-vU.x*vU.x)*uOn); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: 'varying vec2 vU; uniform vec3 uC; uniform float uT,uOn,uK; void main(){ float x=abs(vU.x); float n=.75+.25*sin(vU.y*160.-uT*60.); vec3 c=uOn>.5?uC*3.4*pow(1.-x,1.5)*n+vec3(4.)*pow(1.-x,7.):uC*(1.6*smoothstep(.9,1.,x)+.35*step(.5,fract(vU.y*24.-uT*4.))*(1.-x)+.12); gl_FragColor=vec4(c*uK, 1.-smoothstep(.9,1.,x)*uOn); }' })); m.frustumCulled = false; m.visible = false; m.renderOrder = 3; S.add(m); return m; });

    this.sparks = new Sparks(1400); this.air = new Air(); S.add(this.sparks.mesh, this.air.mesh);
    // light at the end of the tunnel (or the hole itself, in the last sector)
    this.end = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color() }, uK: { value: 0.6 }, uHole: { value: 0 }, uT: shared.uTime }, vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 vU; uniform vec3 uC; uniform float uK,uHole,uT; void main(){ float l=length(vU); if(l>1.) discard; float f=pow(1.-l,2.4); vec3 c=uC*f*uK; if(uHole>.5){ float a=atan(vU.y,vU.x); float r=smoothstep(.20,.235,l)*exp(-(l-.23)*9.); c=uC*r*2.6*(.65+.35*sin(a*3.+uT*2.-l*24.))+vec3(1.6,1.5,1.4)*smoothstep(.025,.0,abs(l-.225))*1.6; } gl_FragColor=vec4(c,1.); }' }));
    this.end.renderOrder = 1; S.add(this.end);
    this.matProp = new THREE.MeshStandardMaterial({ vertexColors: true }); this.matRib = new THREE.MeshStandardMaterial({ metalness: 0.92, roughness: 0.28, side: THREE.DoubleSide }); this.matRibG = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: true });
    this.pm = new THREE.PMREMGenerator(this.r);
  }

  env(level) {
    if (this.envs.has(level)) return this.envs.get(level);
    const t = THEMES[level - 1], s = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(t.fog) }, b: { value: new THREE.Color(t.far) }, c: { value: new THREE.Color(t.accent) } }, vertexShader: 'varying vec3 p; void main(){ p=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec3 p; uniform vec3 a,b,c; void main(){ float r=atan(p.y,p.x); float s=smoothstep(.85,.97,abs(sin(r*4.)))*smoothstep(.95,.3,abs(p.z)); gl_FragColor=vec4(a*.8+vec3(.05)+b*(.35+1.6*pow(max(0.,-p.z),6.))+c*s*2.2+vec3(3.2)*smoothstep(.90,.97,p.z)+vec3(1.4)*smoothstep(.82,.9,p.y),1.); }' })); s.add(sky);
    const rt = this.pm.fromScene(s, 0.02); sky.geometry.dispose(); sky.material.dispose(); this.envs.set(level, rt);
    if (this.envs.size > 3) { const k = this.envs.keys().next().value; if (k !== level) { this.envs.get(k).dispose(); this.envs.delete(k); } }
    return rt;
  }

  /** Build a sector's GPU programs ahead of time so entering it does not hitch. */
  prewarm(level, q = this.q) {
    const s = new THREE.Scene(), m = makeTube(); setTube(m, level, q); s.add(m);
    const old = this.r.getRenderTarget(); this.r.setRenderTarget(this.post.c.renderTarget1); const p = this.r.compileAsync(s, this.cam); this.r.setRenderTarget(old); return p;
  }

  setLevel(level) {
    this.level = level; const t = THEMES[level - 1]; this.theme = t;
    setTube(this.tA, level, this.q); this.tB.visible = false; this.look(t, level);
    if (!this.warm) { this.warm = true; const old = this.r.getRenderTarget(); this.r.setRenderTarget(this.post.c.renderTarget1); this.r.compile(this.scene, this.cam); this.r.setRenderTarget(old); } // enemies, shards and trails, before any of them appear
  }
  look(t, level) {
    this.city.visible = level === 7;
    Object.assign(shape, { sides: t.sides, round: t.round, twist: t.twist });
    this.scene.fog.color.set(t.fog); this.scene.fog.density = t.fogD * 0.8; this.scene.environment = this.env(level).texture;
    this.rimE.value.set(t.enemy).multiplyScalar(1.5); this.paintE.value.set(t.enemy); { const h = {}; this.paintE.value.getHSL(h); this.paintE.value.setHSL(h.h, Math.min(1, h.s * 0.95), clamp(h.l * 0.72, 0.2, 0.55)); } this.rimS.value.set(t.accent).multiplyScalar(0.32); this.colE = new THREE.Color(t.enemy); this.colA = new THREE.Color(t.accent); this.colR = new THREE.Color(t.ring);
    this.hemi.color.set(t.far).lerp(c1.set('#fff'), 0.4); this.hemi.groundColor.set(t.fog); this.flameU.uC.value.set(t.accent).lerp(c1.set('#5ab8ff'), 0.35);
    this.end.material.uniforms.uC.value.set(t.far); this.end.material.uniforms.uHole.value = level === 20 ? 1 : 0; this.end.material.uniforms.uK.value = level === 14 || level === 13 ? 0.35 : 0.8;
    this.air.set(t, this.q.air);
    if (this.prop) { this.scene.remove(this.prop); this.prop.geometry.dispose(); this.prop.dispose(); this.prop = null; }
    const pg = propModel(t.prop);
    if (pg) { this.prop = new THREE.InstancedMesh(pg, this.matProp, 40); this.prop.frustumCulled = false; this.scene.add(this.prop);
      const soft = ['crystal', 'pod', 'coral', 'shroom', 'lolly'].includes(t.prop), M = this.matProp; M.color.set(t.base).lerp(c1.set(t.accent), soft ? 0.5 : 0.12); if (t.prop === 'lolly') M.color.set('#ffffff'); if (t.prop === 'chip') M.color.set('#dddddd'); M.emissive.set(t.accent).multiplyScalar(t.prop === 'crystal' ? 0.22 : soft ? 0.08 : 0.0); M.metalness = ['fin', 'pipe', 'pillar'].includes(t.prop) ? 0.85 : 0; M.roughness = t.prop === 'crystal' ? 0.06 : t.prop === 'rock' ? 0.9 : soft ? 0.25 : 0.4; }
    for (const k of ['rib', 'ribG']) if (this[k]) { this.scene.remove(this[k]); this[k].geometry.dispose(); this[k].dispose(); this[k] = null; }
    if (RIBS.has(level)) { this.rib = new THREE.InstancedMesh(ribGeo(t, 0.52, 0.0, 0.42), this.matRib, 7); this.ribG = new THREE.InstancedMesh(ribGeo(t, 0.60, 0.50, 0.12), this.matRibG, 7); this.rib.frustumCulled = this.ribG.frustumCulled = false; this.scene.add(this.rib, this.ribG); this.matRib.color.set(t.base).lerp(c1.set('#59606e'), 0.4); this.matRibG.color.set(t.accent).multiplyScalar(1.7); }
  }
  startWarp(level) { this.next = level; setTube(this.tB, level, this.q); this.swapped = false; this.env(level); }

  light(pos, col, k, R, life) { this.blasts.push({ p: pos.clone(), c: col.clone().multiplyScalar(k), R, life, t: 0 }); if (this.blasts.length > 14) this.blasts.shift(); }
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  wave(pos, s) { v2.copy(pos).project(this.cam); if (v2.z < 1) this.post.wave(v2.x / 2 + 0.5, v2.y / 2 + 0.5, s); }

  event(e, sim) {
    const P = new THREE.Vector3(), B = this.colE || new THREE.Color('#fff');
    switch (e.type) {
      case 'kill': { place(P, e.e.th, e.e.d, HEIGHT[e.e.type]); const far = smooth(14, 75, e.e.d), k = 0.25 + 0.75 * far, n = Math.round((e.quiet ? 14 : 34) * k); // close to the ship everything shrinks, so it never hides what comes next
        this.sparks.burst(P, B, n, 20 * (0.5 + 0.5 * far), 0.17 * (0.65 + 0.35 * far), 3, 14 * far); if (far > 0.4) this.sparks.burst(P, c1.set('#fff'), n >> 2, 10, 0.4 * far, 3, 8, 0.25); this.light(P, B, 26 * k, 13, 0.4);
        if (!e.quiet && e.e.d < 130) this.shatter(P, Math.max(2, Math.round((e.e.elite ? 12 : 7) * k)), 0.5 + 0.5 * far, 0.3 + 0.7 * far); if (e.e.d < 90 && !e.quiet) { this.shake(0.06 * far); this.wave(P, 0.22 * far); } break; }
      case 'ambush': place(P, e.th, e.d, 0.4); this.sparks.burst(P, B, 34, 16, 0.2, 4, 6, 0.6); this.light(P, B, 40, 14, 0.5); this.wave(P, 0.5); break;
      case 'tell': place(P, e.th, e.d, 1.9); this.light(P, c1.set('#ffffff'), 18, 9, 0.3); break;
      case 'lvlost': this.hurt = Math.max(this.hurt, 0.25); break;
      case 'hit': place(P, e.e.th, e.e.d - 1, HEIGHT[e.e.type]); this.sparks.burst(P, c1.set('#fff'), e.e.d < 35 ? 3 : 6, 12, e.e.d < 35 ? 0.07 : 0.11, 3, e.e.d < 35 ? 2 : 16, 0.3); break;
      case 'clang': place(P, e.th, e.d - 0.5, 1.6); this.sparks.burst(P, B, 5, 10, 0.1, 3, 12, 0.25); break;
      case 'ring': { place(P, e.th, 0, 1.9); this.sparks.burst(P, this.colR, 60, 24, 0.17, 3, 4, 0.9); this.light(P, this.colR, 40, 18, 0.6); shared.uFlash.value = 1.6; this.wave(P, 0.7); this.ringFx.push(e.th); break; }
      case 'shield': case 'death': { const p = e.p; place(P, p.th, 0, HOVER); const big = e.type === 'death'; this.sparks.burst(P, big ? c1.set('#ffb060') : this.colA, big ? 170 : 70, big ? 30 : 22, big ? 0.26 : 0.17, 4, 0, big ? 1.5 : 0.8); if (big) { this.sparks.burst(P, c1.set('#ffffff'), 50, 14, 0.6, 3, 0, 0.35); this.sparks.burst(P, this.colA, 60, 40, 0.13, 4, 0, 1.2); } this.light(P, c1.set(big ? '#ff9a4a' : '#ffffff'), 60, 24, 0.8); this.shake(big ? 1 : 0.6); this.hurt = big ? 1 : 0.7; this.wave(P, 1.3); this.ships[p.id].userData.sh.material.uniforms.uK.value = 3; break; }
      case 'gainshield': case 'revive': this.ships[e.p.id].userData.sh.material.uniforms.uK.value = 2.5; break;
      case 'bosshit': place(P, e.th, e.d - 2, 4.2); this.sparks.burst(P, c1.set('#fff'), 4, 14, 0.14, 3, 20, 0.3); break;
      case 'bossfire': place(P, e.th, e.d - 3, 3.4); this.light(P, B, 26, 16, 0.3); break;
      case 'bosspart': case 'bossdead': { place(P, e.th, e.d, 4.2); const big = e.type === 'bossdead'; for (let i = 0; i < (big ? 5 : 2); i++) { v.copy(P).add(v2.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3)); this.sparks.burst(v, i % 2 ? B : c1.set('#ffd9a0'), 60, 42, 0.42, 4, 30, 1.4); } this.sparks.burst(P, c1.set('#fff'), 40, 20, 1.3, 3, 10, 0.5); this.light(P, B, 160, 50, 1.2); this.shake(big ? 1 : 0.55); this.wave(P, 1.6); for (let i = 0; i < (big ? 3 : 1); i++) this.shatter(P, 26, 2.6); if (big && this.flashOn) this.flash.set(0.7, 0.7, 0.7); break; }
      case 'bossphase': this.shake(0.9); this.hurt = 0.3; break;
      case 'beam': this.shake(0.25); break;
      case 'warp': this.startWarp(((e.to - 1) % 20) + 1); this.shake(0.3); break;
      case 'sector': { const l = ((e.sector - 1) % 20) + 1; if (this.level !== l || this.tB.visible) this.setLevel(l); break; }
    }
  }

  shatter(pos, n, s, push = 1) { for (let i = 0; i < n; i++) { const r = () => Math.random() - 0.5; this.bits.push({ x: pos.x + r() * 1.5 * s, y: pos.y + r() * 1.5 * s, z: pos.z + r() * 2 * s, vx: r() * 26, vy: r() * 26, vz: (6 + Math.random() * 34) * push, q: new THREE.Quaternion().setFromEuler(eu.set(r() * 6, r() * 6, r() * 6)), ax: new THREE.Vector3(r(), r(), r()).normalize(), w: 5 + Math.random() * 14, s: s * (0.45 + Math.random() * 0.75), t: 0, life: 0.7 + Math.random() * 0.7 }); } if (this.bits.length > 138) this.bits.splice(0, this.bits.length - 138); }
  put(mesh, i, th, d, h, rot, s, col) {
    place(v, th, d, h); mesh.setMatrixAt(i, m4.compose(v, q1, typeof s === 'number' ? sc.setScalar(s) : s)); if (col) mesh.setColorAt(i, col);
  }

  frame(sim, dt, real) {
    this.t += dt; const t = this.t, T = this.theme; shared.uTime.value = t % 3600;
    const warping = sim.state === 'warp', wt = sim.stateT;
    // tunnel shape drifts slowly; long sector-specific curves
    const b = T.bend * 0.00042; const bx = (Math.sin(t * 0.21) + Math.sin(t * 0.13 + 2)) * b, by = (Math.cos(t * 0.17) + Math.sin(t * 0.11 + 1)) * b;
    this.bend.x = damp(this.bend.x, bx, 1.5, dt); this.bend.y = damp(this.bend.y, by, 1.5, dt); shape.bx = this.bend.x; shape.by = this.bend.y;
    for (const tb of [this.tA, this.tB]) if (tb.visible) { const u = tb.material.uniforms; u.uTravel.value = sim.travel % 60000; u.uBend.value.copy(this.bend); u.uClipMin.value = -16; u.uClipMax.value = 260; }
    if (warping && this.tB.visible) { const k = clamp((wt - 0.25) / 1.6, 0, 1), cut = lerp(255, -17, k * k * (3 - 2 * k)); this.tA.material.uniforms.uClipMax.value = cut; this.tB.material.uniforms.uClipMin.value = cut; if (cut < 60 && !this.swapped) { this.swapped = true; const nt = THEMES[this.next - 1]; this.theme = nt; this.look(nt, this.next); if (this.flashOn) this.flash.copy(this.colA).multiplyScalar(0.35); } }
    this.warpK = damp(this.warpK, warping ? Math.sin(clamp(wt / 2.2, 0, 1) * Math.PI) : 0, 9, dt);

    // camera rides behind the ship and rolls with it; co-op keeps it level
    const solo = sim.players.length === 1, p0 = sim.players[0];
    // The camera swings after the ship on a critically damped spring, so turns start and stop gently.
    const want = solo ? p0.th : -Math.PI / 2; for (let k = Math.max(1, Math.ceil(dt * 240)), h = dt / k, w = 21; k-- > 0;) { this.camV += (w * w * wrap(want - this.camTh) - 2 * w * this.camV) * h; this.camTh = wrap(this.camTh + this.camV * h); }
    // Each ship glides on a rounded path instead of tracing every corner of the tube.
    for (const [k, p] of sim.players.entries()) { const u = this.ships[k].userData, r = wallRadius(p.th, shape.sides, Math.max(shape.round, 0.45)) - HOVER; u.rad = u.rad === undefined ? r : damp(u.rad, r, 7, dt); }
    // Ride the camera up and down with the ship, which keeps it level on screen while it slides sideways.
    const drop = solo ? clamp(this.ships[0].userData.rad * Math.cos(wrap(p0.th - this.camTh)) - (APOTHEM - HOVER), -3, 3.6) : 0;
    // The title screen lifts the picture so the ship clears the sector dial; it settles back at launch.
    const lift = damp(this.liftNow || 0, this.lift || 0, 5, real); this.liftNow = lift; if (lift > 0.001) this.cam.setViewOffset(this.w, this.h, 0, lift * this.h, this.w, this.h); else if (this.cam.view?.enabled) this.cam.clearViewOffset();
    const asp = this.cam.aspect, cr = solo ? 3.1 + drop : 0, ca = this.camTh; this.trauma = Math.max(0, this.trauma - real * 1.5); const sh = this.trauma * this.trauma * this.shakeOn * 0.55;
    const nx = Math.sin(t * 71) * sh, ny = Math.sin(t * 83 + 2) * sh, tall = clamp((1.25 - asp) / 0.75, 0, 1), back = lerp(solo ? 11.2 : 13, 17, tall) - this.warpK * 1.6; // narrow screens step back to see the same width
    this.cam.position.set(Math.cos(ca) * cr + nx, Math.sin(ca) * cr + ny, back); this.cam.up.set(-Math.cos(ca) + Math.sin(t * 57) * sh * 0.08, -Math.sin(ca), 0);
    v.set(this.bend.x * 3000 + Math.cos(ca) * (1.2 + drop), this.bend.y * 3000 + Math.sin(ca) * (1.2 + drop), -60); this.cam.lookAt(v);
    const fov = lerp(72, 88, tall) + this.warpK * 24; if (Math.abs(fov - this.cam.fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); } this.cam.updateMatrixWorld();

    // ships
    const LP = shared.uLP.value, LC = shared.uLC.value; let nl = 0; const L = (x, y, z, R, c, k) => { if (nl >= NL) return; LP[nl].set(x, y, z, R); LC[nl].set(c.r * k, c.g * k, c.b * k); nl++; };
    this.ships.forEach((g, i) => {
      const p = sim.players[i], u = shared.uShip.value[i]; g.visible = !!p && p.alive; u.set(p ? p.th : 0, 0, g.visible ? 1 : 0); if (!g.visible) return;
      const U = g.userData, seg = TAU / shape.sides, lean = (Math.sin((p.th + Math.PI / 2) * shape.sides) * seg / TAU) * (1 - shape.round) * 0.45; U.roll = p.th - lean + Math.PI / 2; U.bank = damp(U.bank, p.roll, 8, dt); // leans toward each face without a jump at the corners
      const rr = U.rad - Math.sin(t * 2.6 + i) * 0.06; v.set(Math.cos(p.th) * rr, Math.sin(p.th) * rr, 0); g.position.copy(v); g.position.z -= this.warpK * 3;
      g.quaternion.setFromAxisAngle(Z, U.roll).multiply(q2.setFromEuler(eu.set(0.03, -U.bank * 0.28, -U.bank * 0.55)));
      const blink = p.inv > 0 && Math.sin(p.inv * 34) > 0.35; U.hull.visible = U.glass.visible = !blink; U.glow.material.color.copy(this.colA).multiplyScalar(3.2); if (i) U.hull.material.color.set('#d08a5c');
      const su = U.sh.material.uniforms; su.uK.value = damp(su.uK.value, 0, 4, dt); su.uC.value.copy(this.colA).multiplyScalar(0.22 + 0.16 * p.shield + su.uK.value * 0.5); U.sh.visible = p.shield > 0 || su.uK.value > 0.05;
      place(v2, p.th, 16, 5); L(v2.x, v2.y, v2.z, 34, c1.set('#fff'), 1.5); L(v.x, v.y, v.z + 2.5, 9, this.colA, 5 + this.warpK * 12);
      for (const sx of [0.3, -0.3]) if (Math.random() < 0.55 && dt > 0) { v2.set(sx, 0.02, 2.4).applyQuaternion(g.quaternion).add(g.position); this.sparks.add(v2.x, v2.y, v2.z, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, 26, this.colA, 1.6, 0.07, 0.3, 0.5); }
    });
    this.flameU.uK.value = 0.85 + this.warpK * 1.7;

    // enemies
    for (const k in this.pool) this.pool[k].n = 0;
    const draw = (kind, id, th, d, h, local, hit, scale = 1, elite = false) => {
      const P = this.pool[kind], i = P.n; if (i >= P.hull.instanceMatrix.count) return; P.n++;
      const tr = rollAt(th, d); let r = this.ents.get(id); if (!r) { r = { roll: tr }; this.ents.set(id, r); } r.roll += wrap(tr - r.roll) * (1 - Math.exp(-16 * dt)); r.seen = t;
      q1.setFromAxisAngle(Z, r.roll).multiply(q2.setFromEuler(local)); place(v, th, d, h); m4.compose(v, q1, sc.setScalar(scale));
      hit *= 0.3 + 0.7 * smooth(14, 75, d); // the white hit flash is softer up close too
      P.hull.setMatrixAt(i, m4); P.glow.setMatrixAt(i, m4); P.hull.setColorAt(i, c1.setScalar(1 + hit * 7)); const far = 1 + smooth(60, 190, d) * 0.8; P.glow.setColorAt(i, c1.copy(this.colE).lerp(white, elite ? 0.75 : 0).multiplyScalar((3 + hit * 4) * far));
    };
    let nsh = 0;
    for (const e of sim.enemies) {
      const grow = smooth(0, 0.35, e.age) * (e.elite ? 1.75 : SIZE[e.type]), a = e.age + e.id, rush = e.mode === 'rush';
      // sprung attitude: bank into sideways motion, rear up before a dive, turn round after overtaking
      let R = this.ents.get(e.id); if (R && dt > 0) { const vth = wrap(e.th - (R.th ?? e.th)) / dt; R.bk ??= 0; R.bv ??= 0; R.yaw ??= e.mode === 'over' ? Math.PI : 0; R.pt ??= 0; R.bv += (clamp(-vth * 0.55, -1.1, 1.1) - R.bk) * 90 * dt - R.bv * 11 * dt; R.bk += R.bv * dt; R.yaw = damp(R.yaw, e.mode === 'over' ? Math.PI : 0, 4, dt); R.pt = damp(R.pt, e.mode === 'tell' ? -0.55 : rush ? 0.22 : 0.16, 9, dt); R.th = e.th; }
      const bk = R?.bk || 0, yaw = R?.yaw ?? (e.mode === 'over' ? Math.PI : 0), pt = R?.pt ?? 0.16;
      if (e.type === 'ufo') eu.set(pt + Math.sin(a * 2.1) * 0.05, yaw, bk + Math.sin(a * 1.7) * 0.06); else if (e.type === 'cube') eu.set(0, 0, a * (rush ? 9 : 3)); else if (e.type === 'twister') eu.set(0.1, 0, a * 7); else if (e.type === 'invader') eu.set(0.2 + Math.sin(a * 2.3) * 0.08, Math.sin(a * 1.6) * 0.3, bk + Math.sin(a * 3) * 0.06); else eu.set(0, 0, a * 5);
      if (rush && dt > 0 && e.d < 120) { place(v2, e.th, e.d + 1.6, HEIGHT[e.type]); for (const o of [-0.5, 0.5]) this.sparks.add(v2.x + o * Math.cos(rollAt(e.th, e.d)), v2.y + o * Math.sin(rollAt(e.th, e.d)), v2.z, 0, 0, 12, this.colE, 2.4, 0.11, 0.28, 0.4); }
      if (nsh < this.q.shadows && e.d > 0 && e.d < 105) shared.uSh.value[nsh++].set(e.th, e.d, e.type === 'cube' ? 1.5 : 1.8, 0.62 * smooth(105, 60, e.d));
      draw(e.type, e.id, e.th, e.d, HEIGHT[e.type] + Math.sin(a * 3) * 0.1, eu.clone(), e.hit, grow, e.elite);
    }
    const B = sim.boss; if (B && !B.dead) for (const q of B.parts) if (q.alive && nsh < this.q.shadows) shared.uSh.value[nsh++].set(B.th + q.th, B.d, 4, 0.6);
    for (; nsh < 9; nsh++) shared.uSh.value[nsh].w = 0;
    if (B && !B.dead) B.parts.forEach((q, i) => { if (!q.alive) return; const a = B.age; const kind = B.kind === 'twins' ? 'saucer' : B.kind;
      if (kind === 'saucer') eu.set(0.72 + Math.sin(a * 1.3) * 0.1, a * 0.7, Math.sin(a * 1.7) * 0.12); else if (kind === 'mother') eu.set(0.3 + Math.sin(a * 1.2) * 0.07, Math.sin(a * 0.9) * 0.35, Math.sin(a * 1.4) * 0.1); else eu.set(0, Math.sin(a * 1.1 + i) * 0.5, a * (i % 2 ? 1 : -1));
      draw(kind, 'b' + i, B.th + q.th, B.d, 4.0 + Math.sin(a * 2 + i) * 0.25, eu.clone(), q.hit * 0.5, kind === 'mother' ? 1.9 : 1.5); place(v, B.th + q.th, B.d - 3, 3.5); if (i < 2) L(v.x, v.y, v.z, 15, this.colE, 9); });
    for (const k in this.pool) { const P = this.pool[k]; for (const m of [P.hull, P.glow]) { m.count = P.n; if (P.n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } } }
    if (this.ents.size > 200) for (const [k, r] of this.ents) if (t - r.seen > 1) this.ents.delete(k);

    // bolts, shots
    let n = 0; const boltC = c1.copy(this.colA).lerp(new THREE.Color('#fff'), 0.35).multiplyScalar(4.2);
    for (const s of sim.bullets) { if (n >= 140) break; const bs = BOLT[s.gun || 0]; q1.setFromAxisAngle(Z, rollAt(s.th, s.d)); this.put(this.bolts, n++, s.th, s.d, 1.6, 0, sc.set(bs[0], bs[0], bs[1]), boltC); }
    this.bolts.count = n; this.bolts.instanceMatrix.needsUpdate = true; this.bolts.instanceColor.needsUpdate = true;
    if (sim.bullets.length) { const s = sim.bullets[sim.bullets.length - 1]; place(v, s.th, s.d + 2, 1.8); L(v.x, v.y, v.z, 8, this.colA, 7); }
    n = 0; const w1 = new THREE.Color(5, 5, 5), e1 = this.colE.clone().multiplyScalar(3);
    for (const s of sim.shots) { if (n >= 120) break; q1.setFromAxisAngle(Z, s.t * 5); this.put(this.shotA, n, s.th, s.d, 1.6, 0, 1 + 0.15 * Math.sin(s.t * 30), w1); this.put(this.shotB, n++, s.th, s.d, 1.6, 0, 1, e1); }
    for (const m of [this.shotA, this.shotB]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }

    // gates
    this.gates.forEach((g, i) => { const r = sim.rings[i]; g.visible = !!r && r.d > -2.2; if (!g.visible) return; /* gone before it can fill the camera */ const U = g.userData; place(v, r.th, r.d, 0); g.position.copy(v); g.quaternion.setFromAxisAngle(Z, rollAt(r.th, r.d)); const got = r.state === 1, miss = r.state === 2, pu = 1 + 0.25 * Math.sin(t * 6); const k = got ? 1 + -r.d * 0.12 : 1; g.scale.setScalar(k); U.glow.material.color.copy(miss ? c1.set('#334') : this.colR).multiplyScalar(got ? 6 : 2.7 * pu); U.film.visible = !miss; U.film.material.uniforms.uC.value.copy(this.colR); U.film.material.uniforms.uK.value = got ? 2.5 : 0.75 + 0.5 * smooth(120, 20, r.d); if (i === 0 && r.state === 0) { place(v, r.th, r.d, 2); L(v.x, v.y, v.z, 13, this.colR, 6); } });
    const S = (u, o) => { u.uSides.value = shape.sides; u.uRound.value = shape.round; u.uTwist.value = shape.twist; u.uBend.value.copy(this.bend); u.uC.value.copy(this.colE); u.uTh.value = o.th; };
    this.walls.forEach((m, i) => { const w = sim.walls[i]; m.visible = !!w; if (!w) return; const u = m.material.uniforms; S(u, w); u.uD.value = w.d; u.uLen.value = w.len; u.uK.value = 1 + smooth(120, 10, w.d) * 0.5; });
    this.beams.forEach((m, i) => { const w = sim.beams[i]; m.visible = !!w; if (!w) return; const u = m.material.uniforms; S(u, w); u.uW.value = w.w; u.uOn.value = w.on ? 1 : 0; u.uFrom.value = B ? B.d : 200; u.uK.value = w.on ? 1 : w.t > w.warn ? Math.max(0, 1 - (w.t - w.warn - w.life) * 5) * 0.5 : 0.6 + 0.4 * Math.sin(w.t * 30); if (w.on) { place(v, w.th, 8, 2); L(v.x, v.y, v.z, 20, this.colE, 12); } });

    // vortices off the wingtips, stronger the harder the turn
    this.vort.forEach((m, k) => { const g = this.ships[k >> 1], p = sim.players[k >> 1]; if (!g.visible) { m.visible = false; m.userData.h.length = 0; return; } const H = m.userData.h; if (dt > 0) { for (const q of H) q.z += 62 * dt; v2.set(k % 2 ? 1.8 : -1.8, 0.02, 1.25).applyQuaternion(g.quaternion).add(g.position); H.unshift({ x: v2.x, y: v2.y, z: v2.z, a: Math.min(1, Math.abs(p.vel) / 3.2) ** 1.5 * 0.34 + this.warpK * 0.5 }); if (H.length > 26) H.length = 26; }
      m.visible = H.length > 2; if (!m.visible) return; const P = m.geometry.attributes.position.array, A = m.geometry.attributes.aA.array, tx = Math.cos(rollAt(p.th, 0)), ty = Math.sin(rollAt(p.th, 0)); for (let i = 0; i < 26; i++) { const q = H[Math.min(i, H.length - 1)], f = i / 25, w = 0.05 + f * 0.16; P.set([q.x - tx * w, q.y - ty * w, q.z, q.x + tx * w, q.y + ty * w, q.z], i * 6); const al = q.a * (1 - f) ** 1.3; A.set([-1, al, 1, al], i * 4); } m.geometry.attributes.position.needsUpdate = m.geometry.attributes.aA.needsUpdate = true; m.material.uniforms.uC.value.copy(this.colA).lerp(white, 0.6).multiplyScalar(1.1); });
    { const k = smooth(0.35, 0.95, this.warpK); this.coneV.visible = k > 0.01 && this.ships[0].visible; if (this.coneV.visible) { this.coneV.position.copy(this.ships[0].position); this.coneV.quaternion.copy(this.ships[0].quaternion); this.coneV.material.uniforms.uK.value = k; } }
    // broken armour
    { const cnt = [0, 0, 0]; for (const b of this.bits) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.q.premultiply(q1.setFromAxisAngle(b.ax, b.w * dt)); } this.bits = this.bits.filter((b) => b.t < b.life && b.z < 9); this.bits.forEach((b, i) => { const k = i % 3, n = cnt[k]++; if (n >= 46) return; const f = 1 - b.t / b.life; v.set(b.x, b.y, b.z); this.frag[k].setMatrixAt(n, m4.compose(v, b.q, sc.setScalar(b.s * Math.min(1, f * 2.5)))); this.frag[k].setColorAt(n, c1.setScalar(1 + f * f * 5)); }); this.frag.forEach((m, k) => { m.count = Math.min(46, cnt[k]); m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }); }
    if (this.city.visible) { const u = this.city.material.uniforms; u.uTravel.value = sim.travel % 60000; u.uBend.value.copy(this.bend); u.uTwist.value = shape.twist; u.uFog.value.set(T.fog); u.uFogD.value = T.fogD; u.uAcc.value.set(T.accent); u.uSec.value.set(T.second); }
    // scenery
    if (this.prop) { const n = this.prop.count, gap = 5.6, len = n * gap; for (let i = 0; i < n; i++) { const raw = i * gap - sim.travel, wr = Math.floor((raw + 14) / len), d = raw - wr * len, h = Math.abs(Math.sin((i + wr * 37) * 78.233) * 43758.5) % 1, th = h * TAU; q1.setFromAxisAngle(Z, rollAt(th, d)).multiply(q2.setFromEuler(eu.set(0, T.prop === 'pipe' || T.prop === 'fin' || T.prop === 'chip' ? 0 : h * 40, 0))); place(v, th, d, 0); this.prop.setMatrixAt(i, m4.compose(v, q1, sc.setScalar(0.75 + 0.4 * ((h * 13) % 1)))); } this.prop.instanceMatrix.needsUpdate = true; this.prop.visible = !warping || this.swapped; }
    if (this.rib) { const gap = 34, len = 7 * gap; for (let i = 0; i < 7; i++) { const raw = i * gap - sim.travel, d = raw - Math.floor((raw + 14) / len) * len, q = d > 0 ? d * d : 0; m4.makeRotationZ(shape.twist * d).setPosition(this.bend.x * q, this.bend.y * q, -d); this.rib.setMatrixAt(i, m4); this.ribG.setMatrixAt(i, m4); } this.rib.instanceMatrix.needsUpdate = this.ribG.instanceMatrix.needsUpdate = true; }
    { const d = 235; this.end.position.set(this.bend.x * d * d, this.bend.y * d * d, -d); this.end.scale.setScalar(this.end.material.uniforms.uHole.value ? 26 : 34); this.end.quaternion.copy(this.cam.quaternion); this.end.visible = !warping; }
    this.air.update(dt, t, sim.speed, this.bend, 1); this.sparks.update(dt);

    // transient lights, brightest first
    for (const x of this.blasts) x.t += dt; this.blasts = this.blasts.filter((x) => x.t < x.life); this.blasts.sort((x, y) => (1 - y.t / y.life) * y.R - (1 - x.t / x.life) * x.R);
    let ptk = 0; for (const x of this.blasts) { x.p.z += sim.speed * dt * 0.6; const k = 1 - x.t / x.life; L(x.p.x, x.p.y, x.p.z, x.R, x.c, k * k); if (!ptk) { ptk = 1; this.pt.position.copy(x.p); this.pt.color.copy(x.c); this.pt.intensity = k * k * 8; } } if (!ptk) this.pt.intensity = 0;
    for (; nl < NL; nl++) LP[nl].w = 0;
    shared.uFlash.value = damp(shared.uFlash.value, 0, 4, dt) * this.flashOn; this.beat = damp(this.beat, 0, 6, real); shared.uBeat.value = this.beat;

    const F = this.post.u; v.copy(this.end.position).project(this.cam); this.post.sun(v.x / 2 + 0.5, v.y / 2 + 0.5, warping ? 0 : 0.42, c2.copy(this.colA).lerp(c1.set('#8fb8ff'), 0.6)); this.hurt = damp(this.hurt, 0, 2.2, real); this.flash.multiplyScalar(Math.exp(-5 * real)); F.uWarp.value = this.warpK; F.uHurt.value = this.hurt * (this.flashOn ? 1 : 0.4); F.uFlash.value.copy(this.flash); this.grey = damp(this.grey, sim.state === 'over' ? 0.85 : 0, 2.5, real); F.uGrey.value = this.grey;
    this.r.info.reset(); this.post.render(real, t);
  }

  resize(w = innerWidth, h = innerHeight) { this.w = w; this.h = h; this.r.setPixelRatio(this.pr); this.r.setSize(w, h, false); this.post.size(w, h, this.pr); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  setPR(pr) { if (Math.abs(pr - this.pr) < 0.01) return; this.pr = pr; this.resize(this.w, this.h); }
  setQuality(name) { this.q = { ...QUALITY[name] }; this.post.dispose(); this.post = new Post(this.r, this.scene, this.cam, this.q); this.pr = Math.min(this.q.pr, devicePixelRatio || 1); this.resize(this.w, this.h); if (this.level) setTube(this.tA, this.level, this.q); if (this.tB.visible) setTube(this.tB, this.next, this.q); if (this.theme) this.air.set(this.theme, this.q.air); }
}

/** Frame that hugs the tunnel cross-section: `out`..`inn` metres in from the wall, `dep` deep. */
function ribGeo(t, inn, out, dep) {
  const per = Math.max(1, Math.round(72 / t.sides)), n = t.sides * per, pos = [], idx = [], off = -Math.PI / 2 - Math.PI / t.sides;
  for (let i = 0; i <= n; i++) { const th = off + (i / n) * TAU, r = wallRadius(th, t.sides, t.round), c = Math.cos(th), s = Math.sin(th); for (const [k, z] of [[out, dep], [inn, dep], [inn, -dep], [out, -dep]]) pos.push(c * (r - k), s * (r - k), z); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 4; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals(); return g;
}
