// Instanced streak particles (sparks, trails) and debris, plus the sector's ambient air.
import * as THREE from 'three';

const VS = /* glsl */`attribute vec3 iP, iV; attribute vec4 iC; attribute float iS; varying vec4 vC; varying vec2 vU;
void main(){ vC=iC; vU=position.xy; vec4 c=viewMatrix*vec4(iP,1.); vec4 v=viewMatrix*vec4(iV,0.); vec2 dir=v.xy; float l=length(dir); vec2 ax=l>1e-4?dir/l:vec2(0.,1.); float st=1.+min(length(iV)*.045/max(iS,.02),14.)*min(1.,l/max(length(iV),1e-3)+.15);
  c.xy += (ax*position.y*st + vec2(-ax.y,ax.x)*position.x)*iS; gl_Position=projectionMatrix*c; }`;
const FS = /* glsl */`varying vec4 vC; varying vec2 vU; void main(){ float d=length(vU); if(d>1.) discard; float a=1.-d; gl_FragColor=vec4(vC.rgb*(a*a*1.4+pow(a,6.)*2.), vC.a*a); }`;

export class Sparks {
  constructor(n) {
    this.n = n; this.i = 0;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n); this.life = new Float32Array(n); this.max = new Float32Array(n); this.size = new Float32Array(n); this.drag = new Float32Array(n);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = { iP: new THREE.InstancedBufferAttribute(this.p, 3), iV: new THREE.InstancedBufferAttribute(this.v, 3), iC: new THREE.InstancedBufferAttribute(this.c, 4), iS: new THREE.InstancedBufferAttribute(this.s, 1) };
    for (const k in this.a) { this.a[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, this.a[k]); }
    g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  add(x, y, z, vx, vy, vz, col, k, size, life, drag = 1.5) {
    const i = this.i; this.i = (i + 1) % this.n; const j = i * 3;
    this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z; this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz;
    this.c[i * 4] = col.r * k; this.c[i * 4 + 1] = col.g * k; this.c[i * 4 + 2] = col.b * k; this.c[i * 4 + 3] = 1; this.size[i] = size; this.life[i] = this.max[i] = life; this.drag[i] = drag;
  }
  burst(pos, col, n, speed, size = 0.16, k = 2.5, vz = 0, life = 0.8) {
    for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u), s = speed * (0.25 + Math.random()); this.add(pos.x, pos.y, pos.z, Math.cos(a) * r * s, Math.sin(a) * r * s, u * s + vz, col, k * (0.5 + Math.random()), size * (0.5 + Math.random()), life * (0.4 + Math.random() * 0.8)); }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.s[i] = 0; continue; }
      this.life[i] -= dt; const j = i * 3, f = Math.exp(-this.drag[i] * dt); this.v[j] *= f; this.v[j + 1] *= f; this.v[j + 2] *= f;
      this.p[j] += this.v[j] * dt; this.p[j + 1] += this.v[j + 1] * dt; this.p[j + 2] += this.v[j + 2] * dt;
      const t = Math.max(0, this.life[i] / this.max[i]); this.c[i * 4 + 3] = Math.min(1, t * 2); this.s[i] = this.size[i] * (0.3 + 0.7 * t);
    }
    for (const k in this.a) this.a[k].needsUpdate = true;
  }
}

// kind: [count, size, colour (0 accent, 1 second, 2 white, 3 rainbow), brightness, drift, sway, stretch along travel, opacity softness]
const AIR = { dust: [260, 0.055, 2, 0.5, 1, 0.3, 0], ember: [420, 0.085, 0, 2.6, 1.15, 1.2, 0], spark: [240, 0.07, 0, 2.0, 1.2, 0.2, 0], snow: [520, 0.085, 2, 0.8, 1.05, 0.9, 0], spore: [300, 0.11, 0, 1.3, 1.0, 1.4, 0], bubble: [240, 0.14, 0, 0.8, 0.9, 1.6, 0], streak: [260, 0.045, 0, 1.6, 2.6, 0, 1], rain: [520, 0.03, 2, 0.8, 2.4, 0.3, 1], confetti: [260, 0.12, 3, 0.9, 1.05, 1.6, 0], sand: [600, 0.05, 1, 0.7, 1.9, 0.6, 1], goldleaf: [240, 0.09, 0, 1.5, 1.0, 1.4, 0], none: [0, 0, 0, 0, 0, 0, 0] };
export class Air {
  constructor() {
    const n = 600, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const r = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) r[i] = Math.random(); g.setAttribute('iR', new THREE.InstancedBufferAttribute(r, 4)); this.g = g;
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uZ: { value: 0 }, uSize: { value: 0.1 }, uSway: { value: 0 }, uLong: { value: 0 }, uC: { value: new THREE.Color() }, uK: { value: 1 }, uRain: { value: 0 }, uSp: { value: 0 }, uBend: { value: new THREE.Vector2() }, uFade: { value: 1 } },
      vertexShader: /* glsl */`attribute vec4 iR; uniform float uT,uZ,uSize,uSway,uLong,uRain,uSp; uniform vec2 uBend; uniform vec3 uC; varying vec3 vC; varying vec2 vU; varying float vA;
      void main(){ float d=mod(iR.z*130.-uZ*(.8+.4*iR.w),130.)-8.; float a=iR.x*6.283, r=2.2+6.6*sqrt(iR.y); vec3 p=vec3(cos(a)*r,sin(a)*r,-d); p.xy+=uSway*vec2(sin(uT*1.3+iR.w*40.),cos(uT*1.1+iR.x*50.)); p.xy+=uBend*max(d,0.)*max(d,0.);
        vC=mix(uC,.5+.5*cos(6.28*(iR.w+vec3(0.,.33,.67))),uRain); vU=position.xy; vA=smoothstep(125.,80.,d)*smoothstep(-8.,2.,d); float s=uSize*(.5+iR.w);
        vec4 c; if(uLong>.5){ vec4 q0=viewMatrix*vec4(p,1.), q1=viewMatrix*vec4(p-vec3(0.,0.,uSp*.028),1.); c=position.y>0.?q0:q1; vec2 dir=normalize(q0.xy/-q0.z-q1.xy/-q1.z+1e-5); c.xy+=vec2(-dir.y,dir.x)*position.x*s; } else { c=viewMatrix*vec4(p,1.); c.xy+=position.xy*s; }
        gl_Position=projectionMatrix*c; }`,
      fragmentShader: 'varying vec3 vC; varying vec2 vU; varying float vA; uniform float uK,uLong,uFade; void main(){ float a=uLong>.5?1.-abs(vU.x):max(0.,1.-length(vU)); gl_FragColor=vec4(vC*uK,a*a*vA*uFade); }' });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.z = 0;
  }
  set(theme, density = 1) {
    const [n, s, ci, k, drift, sway, long] = AIR[theme.air]; this.drift = drift; const u = this.m.uniforms;
    this.g.instanceCount = Math.floor(n * density); this.mesh.visible = n > 0; u.uSize.value = s; u.uSway.value = sway; u.uLong.value = long; u.uK.value = k; u.uRain.value = ci === 3 ? 1 : 0; u.uC.value.set(ci === 0 ? theme.accent : ci === 1 ? theme.accent : '#ffffff');
  }
  update(dt, t, speed, bend, fade) { this.z += speed * this.drift * dt; const u = this.m.uniforms; u.uT.value = t; u.uZ.value = this.z % 130000; u.uSp.value = speed * this.drift; u.uBend.value.copy(bend); u.uFade.value = fade; }
}
