// HDR pipeline: scene (MSAA, half float) -> bloom -> one combined finishing pass (distortion, blur, grade, tone map).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const FINISH = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uAsp: { value: 1 }, uWarp: { value: 0 }, uHurt: { value: 0 }, uFlash: { value: new THREE.Color(0, 0, 0) }, uWave: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uCA: { value: 1 }, uGrey: { value: 0 }, uExp: { value: 1 }, tLens: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: /* glsl */`
  varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT,uAsp,uWarp,uHurt,uCA,uGrey,uExp; uniform vec3 uFlash; uniform sampler2D tLens; uniform vec4 uWave[3];
  vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537, b=v*(.983729*v+.4329510)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  void main(){
    vec2 c = vUv-.5, uv = vUv;
    for(int i=0;i<3;i++){ vec4 w=uWave[i]; if(w.w<=0.) continue; vec2 e=(vUv-w.xy)*vec2(uAsp,1.); float l=length(e); float k=(l-w.z)/.07; uv -= normalize(e+1e-5)*exp(-k*k)*w.w*.045/vec2(uAsp,1.); }
    float r2 = dot(c,c); vec2 ca = c*r2*(.010*uCA+.05*uHurt+.03*uWarp); vec3 col;
    if (uWarp > .02) { col=vec3(0.); float j=h(gl_FragCoord.xy+fract(uT)); for(int i=0;i<7;i++){ float t=(float(i)+j)/7.*uWarp*.16; vec2 u=uv-c*t; col+=vec3(texture2D(tDiffuse,u-ca).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u+ca).b); } col/=7.; }
    else col = vec3(texture2D(tDiffuse,uv-ca).r, texture2D(tDiffuse,uv).g, texture2D(tDiffuse,uv+ca).b);
    { vec2 e = 1.5/vec2(textureSize(tLens,0)); col += (texture2D(tLens,uv+e).rgb+texture2D(tLens,uv-e).rgb+texture2D(tLens,uv+vec2(e.x,-e.y)).rgb+texture2D(tLens,uv+vec2(-e.x,e.y)).rgb)*.25; } // even out the quarter-size samples
    col += uFlash; col += vec3(.9,.05,.08)*uHurt*smoothstep(.12,.62,r2*1.6)*1.4;
    col *= uExp*(1.-smoothstep(.16,.95,r2*1.5)*.62);
    float g = dot(col,vec3(.25,.65,.1)); col = mix(col, vec3(g)*vec3(.82,.88,1.05)*.75, uGrey);
    col = aces(col*1.12); col = mix(col*12.92, 1.055*pow(max(col,1e-5),vec3(1./2.4))-.055, step(.0031308,col));
    col += (h(gl_FragCoord.xy+fract(uT*7.)*91.)-.5)*.022; gl_FragColor = vec4(col,1.);
  }`,
};

// Soft lens effects at quarter size: anamorphic streaks from bright points, and light shafts from the far end of the tube.
const LENS = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uAsp: { value: 1 }, uSun: { value: new THREE.Vector3(0.5, 0.5, 0) }, uStreak: { value: new THREE.Color('#7fb4ff') } },
  vertexShader: FINISH.vertexShader,
  fragmentShader: /* glsl */`
  varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT,uAsp; uniform vec3 uSun,uStreak;
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  void main(){
    float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec3 s=vec3(0.), g=vec3(0.); float w=1., ws=0.; vec2 dl=uSun.xy-vUv;
    for(int i=0;i<N;i++){ float t=(float(i)+j)/float(N), o=t*t*.20;
      vec3 a=max(texture2D(tDiffuse,vec2(vUv.x-o,vUv.y)).rgb-2.4,0.), b=max(texture2D(tDiffuse,vec2(vUv.x+o,vUv.y)).rgb-2.4,0.); s+=min(a+b,vec3(5.))*(1.-t);
      g+=min(max(texture2D(tDiffuse,vUv+dl*t*.9).rgb-.55,0.),vec3(1.6))*w; ws+=w; w*=.90; }
    vec3 c=dot(s,vec3(.34))*uStreak*.36/float(N) + g/ws*uSun.z*(.35+.65*(1.-smoothstep(0.,.75,length(dl*vec2(uAsp,1.)))));
    gl_FragColor=vec4(c,1.); }`,
};
class LensPass extends ShaderPass {
  constructor(n) { super({ ...LENS, defines: { N: n } }); this.needsSwap = false; this.rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, depthBuffer: false }); this.rt.texture.minFilter = this.rt.texture.magFilter = THREE.LinearFilter; }
  setSize(w, h) { this.rt.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)); }
  render(r, write, read) { super.render(r, this.rt, read); }
  dispose() { super.dispose(); this.rt.dispose(); }
}

export class Post {
  constructor(renderer, scene, camera, q) {
    this.r = renderer;
    const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: q.msaa });
    this.c = new EffectComposer(renderer, rt);
    this.c.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.6, 1.0);
    const bs = this.bloom.setSize.bind(this.bloom); this.bloom.setSize = (w, h) => bs(w * q.glow, h * q.glow); // glow is soft, so quarter resolution is enough
    if (q.bloom) this.c.addPass(this.bloom);
    if (q.lens) this.c.addPass(this.lens = new LensPass(q.lens));
    this.fin = new ShaderPass(FINISH); this.u = this.fin.uniforms; this.c.addPass(this.fin);
    this.u.tLens.value = this.lens ? this.lens.rt.texture : (this.none = new THREE.DataTexture(new Uint8Array(4), 1, 1)); if (this.none) this.none.needsUpdate = true;
    this.waves = [];
  }
  size(w, h, pr) { this.c.setPixelRatio(pr); this.c.setSize(w, h); this.u.uAsp.value = w / h; }
  wave(x, y, s = 1) { this.waves.push({ x, y, s, t: 0 }); if (this.waves.length > 3) this.waves.shift(); }
  sun(x, y, k, streak) { if (!this.lens) return; const u = this.lens.uniforms; u.uSun.value.set(x, y, k); u.uStreak.value.copy(streak); u.uAsp.value = this.u.uAsp.value; }
  render(dt, t) {
    this.u.uT.value = t % 100;
    this.waves = this.waves.filter((w) => (w.t += dt) < 0.75);
    for (let i = 0; i < 3; i++) { const w = this.waves[i]; if (w) this.u.uWave.value[i].set(w.x, w.y, w.t * 1.25, w.s * (1 - w.t / 0.75)); else this.u.uWave.value[i].set(0, 0, 0, 0); }
    this.c.render(dt);
  }
  dispose() { this.lens?.dispose(); this.none?.dispose(); this.bloom.dispose(); this.fin.dispose(); this.c.dispose(); }
}
