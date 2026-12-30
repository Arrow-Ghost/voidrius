// Low city on the walls of Smart Grid (sector 7). Placed on the GPU: the vertex shader bends every block along the tube,
// and the fragment shader draws a lit room behind each window (interior mapping).
import * as THREE from 'three';
import { GLSL_SPACE, APOTHEM } from './space.js';

const LEN = 224;
export function makeCity(shared) {
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry(); g.index = box.index; g.setAttribute('position', box.attributes.position); g.setAttribute('normal', box.attributes.normal);
  const A = [], B = []; // A: face, x, s, seed   B: width, height, length, base height (negative base marks traffic)
  for (let f = 0; f < 4; f++) for (let lot = -3; lot <= 3; lot++) { const x = lot * 2.55;
    for (let s = 0; s < LEN; s += 3.2) { if (rnd() < 0.16) continue; const w = 1.0 + rnd() * 0.75, h = 0.22 + rnd() * rnd() * 0.78, l = 1.5 + rnd() * 1.2, ox = (rnd() - 0.5) * 0.25, id = rnd();
      A.push(f, x + ox, s, id); B.push(w, h, l, 0); // podium
      if (h > 0.42) { A.push(f, x + ox + (rnd() - 0.5) * 0.2, s + (rnd() - 0.5) * 0.4, rnd()); B.push(w * 0.62, 0.2 + rnd() * 0.24, l * 0.6, h); } } // set-back tower
    if (lot < 3) for (let i = 0; i < 9; i++) { A.push(f, x + 1.27 + (i % 2 ? 0.14 : -0.14), rnd() * LEN, i % 2 ? 1 : 0); B.push(0.1, 0.06, 0.42, -1); } } // traffic
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = A.length / 4;
  const m = new THREE.ShaderMaterial({
    uniforms: { uSides: { value: 4 }, uRound: { value: 0 }, uTwist: { value: 0 }, uApo: { value: APOTHEM }, uBend: { value: new THREE.Vector2() }, uT: shared.uTime, uTravel: { value: 0 }, uFog: { value: new THREE.Color() }, uFogD: { value: 0.01 }, uAcc: { value: new THREE.Color() }, uSec: { value: new THREE.Color() } },
    vertexShader: `${GLSL_SPACE} attribute vec4 iA, iB; uniform float uTravel, uT; varying vec3 vL, vN, vV, vS; varying float vId, vCar, vD;
      void main(){ vCar=step(iB.w,-.5); float dir=iA.w*2.-1.; float s=iA.z-uTravel+vCar*uT*(dir>0.?16.:-9.); float d0=mod(s,${LEN}.)-16.; vec3 p=position*vec3(iB.x,iB.y,iB.z); float d=d0-p.z; float base=max(iB.w,0.)+vCar*.03;
        float fc=-1.57079632679+iA.x*1.57079632679; float th=fc+atan((iA.y+p.x)/uApo); vec3 w=place(th,d,p.y+base);
        float a=fc+uTwist*d; vec3 T=vec3(-sin(a),cos(a),0.), N=-vec3(cos(a),sin(a),0.); vec3 V=w-cameraPosition; vV=vec3(dot(V,T),dot(V,N),V.z);
        vL=vec3(p.x,p.y,p.z); vS=iB.xyz; vN=normal; vId=mix(iA.w, iA.w, vCar); vD=d; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader: `varying vec3 vL, vN, vV, vS; varying float vId, vCar, vD; uniform vec3 uFog, uAcc, uSec; uniform float uFogD, uT;
      float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec3 c; if(vCar>.5){ c=vId>.5?vec3(4.,3.4,2.6):vec3(4.,.35,.25); }
        else { vec3 rd=normalize(vV); float top=step(.5,vN.y); vec3 wall=mix(vec3(.030,.018,.055),vec3(.075,.045,.10),h2(vec2(vId,1.)));
          if(top>.5){ vec2 e=vS.xz*.5-abs(vL.xz); float edge=min(e.x,e.y); c=wall*1.3+mix(uAcc,uSec,vId)*(1.-smoothstep(.02,.05,edge))*1.5; vec2 k=abs(fract(vL.xz*3.+vId*9.)-.5); c+=wall*1.4*step(max(k.x,k.y),.22); }
          else { bool sx=abs(vN.x)>.5; vec2 uv=sx?vec2(vL.z,vL.y):vec2(vL.x,vL.y); vec3 r=sx?vec3(rd.z,rd.y,-rd.x*vN.x):vec3(rd.x,rd.y,-rd.z*vN.z); r.z=max(r.z,.05);
            vec2 cs=vec2(.17,.135), q=uv/cs, id=floor(q), f=fract(q); float rn=h2(id+vId*91.), lit=step(.42,rn);
            // walk the view ray into the room and shade the first surface it reaches
            vec3 o=vec3(f*cs,0.), inv=1./(abs(r)+1e-4)*sign(r); float tx=((r.x>0.?cs.x:0.)-o.x)/r.x, ty=((r.y>0.?cs.y:0.)-o.y)/r.y, tz=.16/r.z; float t=min(min(tx,ty),tz); vec3 hp=o+r*t;
            vec3 warm=mix(vec3(1.,.62,.28),mix(uAcc,vec3(.5,.8,1.),step(.8,h2(id+3.))),step(.72,h2(id+7.))); float sh=t==tz?.75:(t==ty?(r.y>0.?1.25:.35):.55); sh*=1.-.5*hp.z/.16; float furn=step(hp.y,.045+.05*h2(id+5.))*step(.10,hp.z)*.6; vec3 room=warm*(sh-furn*.4)*lit*(.8+.9*h2(id+9.))+vec3(.012,.012,.03);
            float win=step(.14,f.x)*step(f.x,.86)*step(.2,f.y)*step(f.y,.84); float px=max(fwidth(q.x),fwidth(q.y)); float far=smoothstep(.35,1.1,px); vec3 near=mix(wall,room+vec3(.10,.04,.12)*pow(1.-r.z,3.),win); c=mix(near,mix(wall,warm*.42,.33),far); c+=mix(uAcc,uSec,vId)*(1.-smoothstep(.012,.03,vS.y-vL.y))*1.1; }
        }
        float d=max(vD,0.); gl_FragColor=vec4(mix(uFog,c,exp(-pow(d*uFogD,1.5))),1.); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; return mesh;
}
