// HDR pipeline: scene (MSAA, half float) -> bloom -> one combined finishing pass (distortion, blur, grade, tone map).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const FINISH = {
  uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uAsp: { value: 1 }, uWarp: { value: 0 }, uHurt: { value: 0 }, uFlash: { value: new THREE.Color(0, 0, 0) }, uWave: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uCA: { value: 1 }, uGrey: { value: 0 }, uExp: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: /* glsl */`
  varying vec2 vUv; uniform sampler2D tDiffuse; uniform float uT,uAsp,uWarp,uHurt,uCA,uGrey,uExp; uniform vec3 uFlash; uniform vec4 uWave[3];
  vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537, b=v*(.983729*v+.4329510)+.238081; v=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
  float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  void main(){
    vec2 c = vUv-.5, uv = vUv;
    for(int i=0;i<3;i++){ vec4 w=uWave[i]; if(w.w<=0.) continue; vec2 e=(vUv-w.xy)*vec2(uAsp,1.); float l=length(e); float k=(l-w.z)/.07; uv -= normalize(e+1e-5)*exp(-k*k)*w.w*.045/vec2(uAsp,1.); }
    float r2 = dot(c,c); vec2 ca = c*r2*(.010*uCA+.05*uHurt+.03*uWarp); vec3 col;
    if (uWarp > .02) { col=vec3(0.); float j=h(gl_FragCoord.xy+fract(uT)); for(int i=0;i<7;i++){ float t=(float(i)+j)/7.*uWarp*.16; vec2 u=uv-c*t; col+=vec3(texture2D(tDiffuse,u-ca).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u+ca).b); } col/=7.; }
    else col = vec3(texture2D(tDiffuse,uv-ca).r, texture2D(tDiffuse,uv).g, texture2D(tDiffuse,uv+ca).b);
    col += uFlash; col += vec3(.9,.05,.08)*uHurt*smoothstep(.12,.62,r2*1.6)*1.4;
    col *= uExp*(1.-smoothstep(.16,.95,r2*1.5)*.62);
    float g = dot(col,vec3(.25,.65,.1)); col = mix(col, vec3(g)*vec3(.82,.88,1.05)*.75, uGrey);
    col = aces(col*1.12); col = mix(col*12.92, 1.055*pow(max(col,1e-5),vec3(1./2.4))-.055, step(.0031308,col));
    col += (h(gl_FragCoord.xy+fract(uT*7.)*91.)-.5)*.022; gl_FragColor = vec4(col,1.);
  }`,
};

export class Post {
  constructor(renderer, scene, camera, q) {
    this.r = renderer;
    const rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples: q.msaa });
    this.c = new EffectComposer(renderer, rt);
    this.c.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.6, 1.0);
    const bs = this.bloom.setSize.bind(this.bloom); this.bloom.setSize = (w, h) => bs(w * 0.5, h * 0.5); // glow is soft, so quarter resolution is enough
    if (q.bloom) this.c.addPass(this.bloom);
    this.fin = new ShaderPass(FINISH); this.u = this.fin.uniforms; this.c.addPass(this.fin);
    this.waves = [];
  }
  size(w, h, pr) { this.c.setPixelRatio(pr); this.c.setSize(w, h); this.u.uAsp.value = w / h; }
  wave(x, y, s = 1) { this.waves.push({ x, y, s, t: 0 }); if (this.waves.length > 3) this.waves.shift(); }
  render(dt, t) {
    this.u.uT.value = t % 100;
    this.waves = this.waves.filter((w) => (w.t += dt) < 0.75);
    for (let i = 0; i < 3; i++) { const w = this.waves[i]; if (w) this.u.uWave.value[i].set(w.x, w.y, w.t * 1.25, w.s * (1 - w.t / 0.75)); else this.u.uWave.value[i].set(0, 0, 0, 0); }
    this.c.render(dt);
  }
  dispose() { this.bloom.dispose(); this.fin.dispose(); this.c.dispose(); }
}
