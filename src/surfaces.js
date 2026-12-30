// One procedural wall material per sector.
// surf(): a = 0..1 around the tube, s = distance along it, p = seamless 3D noise coordinate, fl = -1..1 across a face.
export const NOISE = /* glsl */`
uniform highp sampler3D uNoise;
float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float h31(vec3 p){ p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return textureLod(uNoise,(i+f+.5)/48.,0.).r; }
float ridged(vec3 p){ float v=0., a=.55, k=1.; for(int i=0;i<OCT;i++){ if(i>=gOct) break; float n=1.-abs(2.*n3(p)-1.); n*=n; v+=a*n*k; k=clamp(n*1.6,0.,1.); p=p*2.07+vec3(3.1,1.7,7.7); a*=.5; } return v; } // ridged fractal: sharp crests, detail gathers on the ridges
float fbm(vec3 p){ float v=0., a=.5; for(int i=0;i<OCT;i++){ if(i>=gOct){ v+=a; break; } v+=a*n3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return v; }
// voronoi that wraps around the tube every N cells: x = edge distance, y = centre distance, zw = cell id
vec4 vor(vec2 x, float N){
  vec2 n=floor(x), f=fract(x), mg=vec2(0), mr=vec2(8), m2=vec2(8), m3=vec2(8); float d1=99., d2=99., d3=99.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j); vec2 c=n+g; c.x=mod(c.x,N); vec2 r=g+h22(c)*.8+.1-f; float d=dot(r,r);
    if(d<d1){ d3=d2;m3=m2; d2=d1;m2=mr; d1=d;mr=r;mg=g; } else if(d<d2){ d3=d2;m3=m2; d2=d;m2=r; } else if(d<d3){ d3=d;m3=r; } }
  float ed=min(dot(.5*(mr+m2),normalize(m2-mr)), dot(.5*(mr+m3),normalize(m3-mr)));
  vec2 id=n+mg; id.x=mod(id.x,N); return vec4(ed,sqrt(d1),id);
}
float aa(float d, float w){ float f=max(gAA,1e-4); return 1.-smoothstep(w-f,w+f,d); }          // filled where d < w
float gridl(float x, float w){ float d=abs(fract(x-.5)-.5); return aa(d,w); }                    // line at integers
`;

const S = [];
// 1 Hello World: polished navy hull, cyan frame lines, pulses running down the seams
S.push(`
  float seam=1.-abs(fl); vec2 g=vec2(fl*2., s/6.);
  float L=aa(seam,.02)+gridl(s/12.,.008)*.9; float t=gridl(g.x,.012)*.25+gridl(s/3.,.02)*.12;
  float pulse=pow(max(0.,sin(s*.05-uTime*3.)),24.);
  vec2 c=floor(vec2(a*uSides*4., s/3.)); float r=h21(c);
  o.alb=uBase*(.7+.7*r); o.rough=.16+.25*r; o.metal=.6; o.h=-.05*gridl(s/3.,.03)-.05*gridl(g.x,.03);
  o.emi=uAcc*(L*(.9+3.*pulse)+t*.5)+uSec*step(.965,r)*aa(abs(fract(s/3.)-.5),.12)*1.6*(.5+.5*sin(uTime*4.+r*80.));`);
// 2 Thermal Runaway
S.push(`
  vec3 q=p*.22; float w=n3(q*1.6); vec4 v=vor(vec2(a*14.+w*.6, s*.2+w), 14.); if(a*14.+w*.6>14.) v=vor(vec2(a*14.+w*.6-14., s*.2+w),14.);
  float n=fbm(p*.55); float crack=smoothstep(.10,.0,v.x-n*.035); float heat=.45+.55*sin(uTime*1.3+v.z*2.+v.w*5.+n*6.);
  float rg=ridged(p*.30); float ash=smoothstep(.35,.62,rg+n*.25); // splat glassy basalt and grey ash by height
  o.alb=mix(uBase*(.5+1.2*n),vec3(.115,.10,.098)*(.7+.6*n),ash); o.rough=mix(.34,.88,ash); o.h=n*.4+rg*1.3+smoothstep(0.,.3,v.x)*.6;
  vec3 lava=mix(uAcc*vec3(1.,.35,.15),uSec,crack*crack*heat); o.emi=lava*crack*(.55+1.5*heat*crack)+uAcc*.035*smoothstep(.30,0.,v.x);`);
// 3 Circuit Board: truchet copper traces with moving signals
S.push(`
  float N=uSides*5.; vec2 x=vec2(a*N, s*.5); vec2 c=floor(x), f=fract(x)-.5; float r=h21(c);
  if(r>.5) f.x=-f.x; float d1=abs(length(f+.5)-.5), d2=abs(length(f-.5)-.5); float d=min(d1,d2);
  float tr=aa(d,.055), hole=0.; if(h21(c+7.)>.86){ float l=length(f); tr=max(tr,aa(l,.26)); hole=aa(l,.12);} tr*=1.-hole;
  float sig=pow(max(0.,sin(s*.22-uTime*7.+floor(a*uSides)*2.1)),30.);
  o.alb=mix(uBase*(.75+.5*n3(p*2.)),uSec*.75,tr); o.metal=tr*.9; o.rough=mix(.42,.22,tr); o.h=tr*.12-hole*.2;
  o.emi=uAcc*tr*(.10+3.2*sig)+uAcc*aa(1.-abs(fl),.012)*1.4+vec3(1.,.2,.1)*hole*step(.96,h21(c+3.))*3.*step(.5,fract(uTime+r*9.));`);
// 4 Cold Boot
S.push(`
  float n=fbm(p*.3), m=1.-abs(2.*fbm(p*.42+7.)-1.); float ck=smoothstep(.955,1.,m); vec4 v=vor(vec2(a*10.,s*.13+n*.4),10.);
  float ed=smoothstep(.05,0.,v.x);
  float rg=ridged(p*.26+2.), snow=smoothstep(.42,.66,rg); o.alb=mix(mix(uSec*.45,uBase,n*1.2)+ck*.22+ed*.12,vec3(.74,.82,.88),snow*.55); o.rough=mix(.05+.25*n*n,.7,snow); o.h=n*.7+rg*.9-ed*.3; // clear ice, packed snow on the ridges
  o.metal=0.;
  o.emi=uSec*(.16+.30*pow(1.-n,3.))+uAcc*ck*.14+uAcc*step(.9975,h21(floor(vec2(a*220.,s*3.4))))*2.*(.5+.5*sin(uTime*5.+s*9.+a*90.));`);
// 5 Honeypot: breathing hex cells
S.push(`
  float N=uSides*4.; vec2 x=vec2(a*N, s*.367*1.1547); x.x+=.5*mod(floor(x.y),2.); vec2 c=floor(x); c.x=mod(c.x,N); vec2 f=fract(x)-.5; f=abs(f);
  float hx=max(f.x, f.y*.92+f.x*.28); float r=h21(c); float br=.5+.5*sin(uTime*2.+r*6.28+s*.05); float wall=smoothstep(.38,.47,hx);
  o.alb=mix(uBase*(.35+.5*r),uBase*1.7,wall); o.rough=mix(.12,.5,wall); o.h=wall*.5+(1.-wall)*.25*br*(1.-hx*2.);
  o.emi=mix(uAcc*(.05+.5*br*br)*step(.45,r)+uSec*step(.93,r)*(1.2+1.6*br),uAcc*.04,wall)*(1.-hx*.9)+uAcc*aa(abs(hx-.40),.012)*.55;`);
// 6 Drift Current: caustics over coral sand
S.push(`
  vec3 q=p*.32; float t=uTime*.7; q+=.6*vec3(sin(q.y+t),sin(q.z*1.1-t),sin(q.x+t*.8)); q+=.45*vec3(sin(q.z*2.-t),sin(q.x*2.1+t),sin(q.y*1.9));
  float ca=pow(1.-abs(sin(q.x*1.5+q.z)*cos(q.y*1.5-q.z*.6)),7.); float n=fbm(p*.5);
  vec2 dc=floor(vec2(a*70.,s*1.1)); float r=h21(dc); vec2 df=fract(vec2(a*70.,s*1.1))-.5; float dot_=step(.93,r)*smoothstep(.3,.0,length(df));
  o.alb=uBase*(.35+1.1*n); o.rough=.35+.4*n; o.h=n*1.2;
  o.emi=uAcc*ca*.55+mix(uAcc,uSec,fract(r*17.))*dot_*(1.+2.*sin(uTime*2.+r*60.)*sin(uTime*2.+r*60.))+uSec*.03;`);
// 7 Smart Grid
S.push(`
  float gx=gridl(a*uSides*6.,.028), gy=gridl(s/5.,.022); float g=max(gx,gy); float gl=exp(-9.*abs(fract(a*uSides*6.-.5)-.5))+exp(-9.*abs(fract(s/5.-.5)-.5));
  float up=.5+.5*sin(a*6.2831); vec3 col=mix(uAcc,uSec,up); float sun=step(.0,sin(s*.8+pow(up,2.)*14.))*smoothstep(.72,.95,up);
  o.alb=uBase+vec3(.02,0.,.04); o.rough=.08; o.metal=.35; o.h=-g*.06;
  o.emi=col*(g*1.5+gl*.09)+mix(uAcc,uSec,.7)*sun*.75+vec3(.4,.8,1.)*aa(1.-abs(fl),.018)*1.7;`);
// 8 Legacy Code
S.push(`
  float N=uSides*2.; vec2 x=vec2(a*N,s/7.); vec2 c=floor(x), f=fract(x); vec2 e=min(f,1.-f)*vec2(1.,1.8); float ed=min(e.x,e.y); float r=h21(c);
  float rust=smoothstep(.42,.68,fbm(p*.6)+r*.12); vec2 rv=abs(fract(x)-.5)-vec2(.42,.44); float riv=smoothstep(.028,.018,length(rv*vec2(1.,1.8)));
  float hz=step(.86,r)*step(.5,fract(f.x*3.+f.y*5.)); float seam=smoothstep(.03,.0,ed);
  o.alb=mix(vec3(.30,.31,.32)*(.7+.5*r),uBase*vec3(1.1,.6,.35)*(.6+n3(p*3.)),rust); o.alb=mix(o.alb,mix(vec3(.02),uSec*vec3(1.,.8,.2),.9)*.8,hz*(1.-rust)*.9); o.alb*=1.-seam*.8;
  o.metal=.95*(1.-rust); o.rough=mix(.28,.85,rust); o.h=-seam*.4+riv*.25+rust*.12;
  float sl=smoothstep(.62,.9,n3(vec3(p.xy*.35,s*.16+uTime*.25))); o.emi=uAcc*(seam*sl*3.+sl*sl*.22*smoothstep(.12,0.,ed));`);
// 9 Cipher Vault: stepped meander relief and lit glyphs
S.push(`
  float N=uSides*3.; vec2 x=vec2(a*N,s/5.); vec2 c=floor(x), f=fract(x)-.5; float r=h21(c); float m=max(abs(f.x),abs(f.y)); float st=floor(m*10.)/10.;
  float cut=step(.0,f.x*(r>.5?1.:-1.))*step(abs(f.y),.06); float gr=abs(fract(m*5.+.5)-.5)*2.; float g=smoothstep(.55,.8,gr)*(1.-cut);
  vec2 k=floor(f*9.+.5); float gly=step(.55,h21(vec2(abs(k.x),k.y)+c*13.))*step(max(abs(k.x),abs(k.y)),2.5); float isg=step(.78,r);
  o.alb=uBase*(.55+.55*g+.25*n3(p*1.5)); o.metal=1.; o.rough=.20+.22*n3(p*2.)+.2*(1.-g); o.h=mix(g*.32,gly*.3,isg);
  o.emi=uAcc*isg*gly*(.9+1.3*sin(uTime*1.5+r*40.)*sin(uTime*1.5+r*40.))+uAcc*aa(1.-abs(fl),.012)*.9;`);
// 10 Cloud Burst: storm walls lit from inside by lightning
S.push(`
  vec3 q=vec3(p.xy*.18,p.z*.06); q.z-=uTime*.12; float w=fbm(q*1.2+uTime*.05); float n=fbm(q+w*1.6); float cell=n3(vec3(p.xy*.07,s*.02)); 
  float tm=floor(uTime*2.6); float fl2=step(.62,h11(tm))*exp(-7.*fract(uTime*2.6))*smoothstep(.35,.8,n3(vec3(p.xy*.10,s*.028+tm*7.)));
  float bolt=smoothstep(.035,0.,abs(fbm(vec3(p.xy*.22,s*.09)+tm*3.)-.47))*fl2;
  o.alb=uBase*(.25+1.5*n*n); o.rough=.95; o.h=n*2.6; o.emi=mix(uAcc,uSec,cell)*(fl2*n*2.6+bolt*8.)+uBase*(.10+.75*n*n)+uAcc*pow(n,4.)*.35;`);
// 11 Crystal Oscillator: faceted crystal
S.push(`
  vec4 v=vor(vec2(a*16.,s*.25),16.); vec2 t=h22(v.zw+3.)-.5; float r=h21(v.zw); vec2 f=vec2(a*16.,s*.25); float pl=dot(f-v.zw,t)*1.6;
  vec4 v2=vor(vec2(a*48.,s*.75),48.); float ed=smoothstep(.045,.0,v.x);
  o.alb=mix(uBase*.5,uBase*1.5,r); o.rough=.07+.12*h21(v2.zw); o.metal=.15; o.h=pl*1.6+v2.y*.12;
  float inner=pow(clamp(1.-v.y,0.,1.),3.); o.emi=mix(uAcc,uSec,r)*(inner*(.35+.65*step(.7,r)*(1.+sin(uTime*1.8+r*50.)))+ed*.5);`);
// 12 Karnaugh Map: warped op-art, red seam
S.push(`
  float w=sin(s*.09)*1.1+sin(s*.037+a*12.566)*.9; float x=a*uSides*4.+w; float y=s/5.+.6*sin(a*12.566+s*.05);
  float fx=abs(fract(x)-.5)-.25, fy=abs(fract(y)-.5)-.25; float q=clamp(fx/max(gAA*1.5,.004),-1.,1.)*clamp(fy/max(gAA*1.5,.004),-1.,1.); float k=.5+.5*q;
  o.alb=mix(uSec,uBase*.82,k); o.rough=mix(.06,.22,k); o.metal=0.; o.h=k*.10; o.emi=vec3(1.,.05,.07)*aa(1.-abs(fl),.012)*2.4+uBase*k*.05;`);
// 13 Syntactic Sugar: candy stripes, icing and sprinkles
S.push(`
  float x=a*10.+s*.085; float f=fract(x); float id=mod(floor(x),5.); vec3 c=id<1.?uBase:id<2.?uSec:id<3.?vec3(.45,.95,.85):id<4.?uSec:vec3(1.,.80,.42);
  float e=min(f,1.-f); vec2 y=vec2(a*90.,s*1.45); vec2 yc=floor(y); float r=h21(yc); vec2 yf=fract(y)-.5; float an=r*6.28; yf=mat2(cos(an),-sin(an),sin(an),cos(an))*yf;
  float sp=step(.86,r)*(1.-smoothstep(.10,.15,length(vec2(max(abs(yf.x)-.2,0.),yf.y)))); vec3 sc=.55+.45*cos(6.28*(fract(r*37.)+vec3(0.,.33,.67)));
  o.alb=mix(c,sc,sp)*.50; o.rough=.10+.1*sp; o.h=smoothstep(0.,.18,e)*.45+sp*.14; o.emi=o.alb*.05+vec3(1.)*aa(e,.015)*.10;`);
// 14 Sandbox
S.push(`
  float n=fbm(p*.10); float rp=sin(s*1.3+n*22.+sin(a*18.85)*1.2); float rp2=sin(s*4.1+n*50.); float g=h21(floor(vec2(a*900.,s*14.)));
  float rg=ridged(p*.11+4.), rock=smoothstep(.46,.60,rg); float st=.5+.5*sin(p.x*1.7+p.y*1.7+n*9.+s*.15); // wind-cut sandstone breaks through the sand
  vec3 sand=mix(uSec*1.1,uBase,.45+.35*rp*.6+.35*n)*(.88+.16*g), stone=mix(uSec*.55,uSec*1.25,st); o.alb=mix(sand,stone,rock); o.rough=mix(.85,.62,rock); o.h=mix(rp*.34+rp2*.05,st*.22+ridged(p*.5)*.5,rock)+n*1.2+rg*1.6; o.emi=o.alb*.10+uAcc*step(.9972,g)*1.5*(.5+.5*sin(uTime*3.+s));`);
// 15 Race Condition: falling 3x5 glyph columns
S.push(`
  float N=uSides*7.; vec2 x=vec2(a*N,s*.55); float col=floor(x.x); float sp=2.+6.*h11(col+3.); float row=floor(x.y); vec2 f=vec2(fract(x.x)*5.-1.,fract(x.y)*7.-1.); vec2 k=floor(f);
  float on=step(0.,k.x)*step(k.x,2.)*step(0.,k.y)*step(k.y,4.); float ch=floor(uTime*3.*h21(vec2(col,row))+h21(vec2(row,col))*40.); float bit=step(.45,h21(k+vec2(ch*3.1+col,row*1.7)))*on;
  float tail=fract((row/.55+uTime*sp*5.)/70.+h11(col)*7.); float br=pow(tail,5.); float head=smoothstep(.975,.99,tail);
  o.alb=uBase; o.rough=.10; o.metal=.5; o.h=bit*.03; o.emi=(uAcc*(br*1.5+.05)+uSec*head*3.)*bit+uAcc*aa(1.-abs(fl),.01)*.8;`);
// 16 Random Forest: moss, roots and glowing caps
S.push(`
  float n=fbm(p*.5), m=fbm(p*1.4+4.); vec3 q=p*.17+.5*n; float rt=1.-abs(2.*n3(q)-1.); float root=smoothstep(.90,.985,rt); float vein=smoothstep(.975,1.,rt);
  vec2 y=vec2(a*34.,s*.55); vec2 c=floor(y); float r=h21(c); vec2 f=fract(y)-.5-(h22(c)-.5)*.5; float cap=step(.80,r)*smoothstep(.24,.17,length(f));
  o.alb=mix(mix(vec3(.10,.07,.035),uBase,smoothstep(.3,.6,n)),uBase*vec3(1.6,1.7,.7),m*m); o.alb=mix(o.alb,vec3(.16,.10,.05),root); o.alb=mix(o.alb,uSec*.6,cap); o.rough=.85-.4*cap; o.h=n*1.1+m*.35+root*.7+cap*.3;
  float pu=.5+.5*sin(uTime*1.6-s*.12); o.emi=uAcc*vein*(.35+2.2*pu*pu)+uSec*cap*(.5+.9*sin(uTime+r*30.)*sin(uTime+r*30.))*(.4+1.6*length(f)*3.);`);
// 17 Graph Coloring: leaded stained glass lit from behind
S.push(`
  vec4 v=vor(vec2(a*uSides*3.,s*.30),uSides*3.); float r=h21(v.zw); vec3 hue=.5+.5*cos(6.28*(r*.9+vec3(.0,.36,.62))); hue=pow(hue,vec3(1.7))+.03; float lead=smoothstep(.055,.035,v.x);
  vec2 ro=vec2(fl*.5,mod(s,28.)-14.); float rr=length(ro*vec2(7.,1.)); float an=atan(ro.y,ro.x*7.); float rose=aa(abs(rr-5.2),.32)+aa(abs(rr-3.4-.5*cos(an*8.)),.22); lead=max(lead,min(1.,rose)); lead=max(lead,smoothstep(.95,.965,abs(fl)));
  float lit=.45+.55*n3(vec3(p.xy*.12,s*.05-uTime*.25)); o.alb=mix(hue*.35,vec3(.05,.05,.06),lead); o.metal=lead*.9; o.rough=mix(.07,.35,lead); o.h=lead*.22+.06*n3(p*2.5);
  o.emi=hue*(1.-lead)*lit*(.34+.55*step(.75,r))+uAcc*aa(abs(rr-5.2),.10)*1.6*step(rr,6.);`);
// 18 Breakdown Voltage: black marble mended with gold
S.push(`
  float n=fbm(p*.35); float vn=smoothstep(.95,1.,1.-abs(2.*fbm(p*.22+n*1.3)-1.)); vec4 v=vor(vec2(a*9.+n*.35,s*.12+n*.5),9.); if(a*9.+n*.35>9.) v=vor(vec2(a*9.+n*.35-9.,s*.12+n*.5),9.);
  float g=smoothstep(.040,.022,v.x-.012*n3(p*2.)); o.alb=mix(uBase*(.6+n)+vn*.10,uAcc*.95,g); o.metal=g; o.rough=mix(.035,.20,g); o.h=g*.22;
  float gl=pow(max(0.,sin(s*.07-uTime*2.4)),16.); o.emi=uAcc*g*(.16+2.6*gl)+uSec*.0;`);
// 19 Stack Overflow: flowing plasma
S.push(`
  vec3 q=p*vec3(.20,.20,.13); q.z-=uTime*.5; float w=fbm(q); float n=fbm(q*1.5+w*2.6+uTime*.12); float fil=1.-abs(2.*n-1.); fil=pow(fil,5.);
  vec3 hot=mix(uSec*.35,uBase,smoothstep(.2,.55,n)); hot=mix(hot,uAcc,smoothstep(.5,.85,n+fil*.2)); o.alb=vec3(.1,.03,.01); o.rough=1.; o.h=n; 
  o.emi=hot*(.05+.62*n*n*n*1.6+.85*fil*fil);`);
// 20 /dev/null: lensed starfield, accretion bands falling inward
S.push(`
  float fall=uTime*.9; vec2 y=vec2(a*90.,s*.7); vec2 c=floor(y); float r=h21(c); vec2 f=fract(y)-.5-(h22(c)-.5)*.6; float st=step(.90,r)*smoothstep(.13,.0,length(f*vec2(1.,.6)))*(.5+.5*sin(uTime*3.+r*90.));
  float sw=a*6.2831*3.+s*.045+uTime*1.2; float bn=fbm(vec3(cos(sw)*1.6,sin(sw)*1.6,s*.05+fall)); float band=pow(max(0.,sin(sw)*.5+.5),5.)*smoothstep(.25,.75,bn);
  float rg=pow(max(0.,sin(s*.105+fall*2.)),60.); o.alb=uBase; o.rough=.06; o.metal=.3; o.h=0.;
  o.emi=vec3(.8,.9,1.)*st*2.6+mix(uAcc,uSec,bn)*band*1.25+uSec*rg*1.1+uAcc*gridl(a*24.,.012)*.10;`);

export const SURFACE_COUNT = S.length;
export const surfaceGLSL = (i) => /* glsl */`
struct Surf { vec3 alb; vec3 emi; float rough; float metal; float h; };
Surf surf(float a, float s, vec3 p, float fl){
  Surf o; o.alb=uBase; o.emi=vec3(0.); o.rough=.5; o.metal=0.; o.h=0.;
  ${S[i]}
  return o;
}`;
