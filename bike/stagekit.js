// バイクバトル: ステージを組み立てる道具（2026-12-22）
// ・質感（木・砂・氷・アスファルトなど）は、始めに GPU で高い解像度の絵に焼く（色 + 凹凸・ざらつき・影の 2 まい組）。継ぎ目なし
// ・しま模様は頂点の色ではなく、画素ごとに計算する（近づいてもぼけない）
// ・動かない物は 1 つの材質にまとめ、方角ごとのかたまりにして描く
import * as THREE from "three";
export const PI = Math.PI, TAU = PI * 2;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
export function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const NOISE = `
float H(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 H2(vec2 p){ return vec2(H(p),H(p+57.)); }
float N(vec2 p,vec2 P){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(H(mod(i,P)),H(mod(i+vec2(1,0),P)),f.x),mix(H(mod(i+vec2(0,1),P)),H(mod(i+vec2(1,1),P)),f.x),f.y); }
float F(vec2 u,vec2 f,int o){ float s=0.,a=.5,t=0.; for(int i=0;i<8;i++){ if(i>=o)break; s+=a*N(u*f+f*float(i)*3.,f); t+=a; a*=.5; f*=2.; } return s/t; }
float F(vec2 u,float f,int o){ return F(u,vec2(f),o); }
float RG(vec2 u,float f,int o){ float s=0.,a=.5,t=0.; vec2 q=vec2(f); for(int i=0;i<8;i++){ if(i>=o)break; s+=a*(1.-abs(2.*N(u*q+q*float(i)*5.,q)-1.)); t+=a; a*=.5; q*=2.; } return s/t; }
vec4 VO(vec2 p,vec2 P){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; vec2 w=vec2(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,P),o=H2(c)*.86+.07,d=g+o-f; float e=dot(d,d); if(e<a){ b=a; a=e; id=H(c+19.); w=d; } else if(e<b) b=e; } return vec4(sqrt(a),sqrt(b),id,atan(w.y,w.x)); }
float SS(float a,float b,float x){ return smoothstep(a,b,x); }
float RB(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
`;
// 質感: [1 まいの大きさ (m), GLSL]。u = 0〜1、c = 色 (sRGB)、h = 高さ (1 まいの大きさが 1)、r = ざらつき、a = すき間の影、e = 光る・色を付けない所
export const SURF = {
  vinyl: [4, `float w=F(u,3.,5); h=.0035*w+.0002*F(u,64.,3); c=vec3(.95+.05*w); r=.26+.16*F(u,6.,4);`],
  rubber: [1.8, `vec4 v=VO(u*72.,vec2(72)); vec4 v2=VO(u*39.+.5,vec2(39)); c=vec3(.80+.16*v.z)*(.94+.1*F(u,3.,4)); c*=mix(1.,.6,step(.93,v2.z)*SS(.5,.3,v2.x)); c=mix(c,vec3(1.),step(v2.z,.05)*SS(.45,.3,v2.x)*.7); h=.0035*(1.-v.x); r=.78; a=.72+.28*SS(.7,.2,v.x);`],
  asphalt: [2.6, `vec4 v=VO(u*95.,vec2(95)),v2=VO(u*48.,vec2(48)); float m=F(u,3.,5); c=vec3(.31+.20*v.z*v.z)*(.84+.3*m); c+=vec3(.20)*step(.955,v2.z)*SS(.45,.25,v2.x); c=mix(c,c*vec3(.93,.97,1.06),.7); h=.0026*(1.-v.x)+.004*m; r=.82+.12*v.z; a=.7+.3*SS(.7,.2,v.x);`],
  concrete: [5, `float m=F(u,2.,7),k=F(u,24.,4); c=vec3(.78+.2*(m-.5)+.07*(k-.5)); vec4 v=VO(u*46.,vec2(46)); float p=step(.93,v.z)*SS(.3,.14,v.x); c*=1.-.35*p; h=.0012*k-.0016*p+.001*m; float cr=SS(.035,.0,abs(F(u+.04*F(u,5.,4),3.,6)-.5)); cr*=SS(.52,.62,F(u+.3,2.,3)); c*=1.-.32*cr; h-=.0018*cr; r=.62+.25*k; a=1.-.4*p;`],
  wood: [2, `float w=N(u*vec2(3.,2.),vec2(3,2)); float g=F(u+vec2(.05*w,0),vec2(46.,2.),4),q=fract(u.x*5.+.9*F(u,vec2(3.,1.),3)*2.); float rr=SS(.0,.5,q)*SS(1.,.62,q); c=vec3(.99,.975,.96)*(.83+.12*rr+.16*(g-.5)); h=.0011*g+.0007*rr; r=.48+.2*g;`],
  plank: [2.4, `float n=6.,id=floor(u.x*n),f=fract(u.x*n),o=H(vec2(id,3.)); vec2 q=vec2(u.x,fract(u.y+o)); float g=F(q+vec2(id*.13,0),vec2(60.,2.),4),w=F(q+id*.3,vec2(6.,2.),4); float ed=min(f,1.-f)/n, en=min(q.y,1.-q.y); float gap=SS(.0052,.0022,ed)+SS(.0042,.0018,en); c=vec3(.99,.96,.92)*(.70+.24*o+.28*(g-.5)+.2*(w-.5)); vec2 nl=vec2(ed*1.-.03,min(abs(en-.03),9.)); float nn=SS(.007,.005,length(nl)); c=mix(c,vec3(.32),nn*.8); c*=1.-.82*clamp(gap,0.,1.); h=.0045*(1.-clamp(gap,0.,1.))+.0012*g; r=.5+.25*g; a=1.-.6*clamp(gap,0.,1.);`],
  grass: [3, `float b=0.,t=0.; for(int k=0;k<7;k++){ float K=float(k),f=26.+K*3.; vec4 v=VO(u*f+K*.37,vec2(f)); float an=v.z*TAU+K; vec2 d=v.x*vec2(cos(v.w),sin(v.w)); float l=dot(d,vec2(cos(an),sin(an))),s=dot(d,vec2(-sin(an),cos(an))); float bl=SS(.11,.02,abs(s+.35*l*l))*SS(.62,.3,abs(l)); float hh=(K+1.)/7.*(.6+.4*fract(v.z*7.)); if(bl*hh>b){ b=bl*hh; t=fract(v.z*13.); } } float m=F(u,3.,4); c=mix(vec3(.24,.44,.13),mix(vec3(.44,.72,.22),vec3(.68,.88,.34),t),SS(.03,.65,b)); c*=.88+.24*m; h=.012*b; r=.86; a=.62+.38*SS(.05,.5,b);`],
  sand: [4.5, `float w=F(u,3.,4),y=u.y*15.+2.6*(w-.5)*2.+.6*N(u*vec2(9.,5.),vec2(9,5)); float s=fract(y),rp=SS(0.,.72,s)*SS(1.,.76,s); float g=H(floor(u*760.)),g2=N(u*300.,vec2(300)); c=mix(vec3(.80,.66,.45),vec3(.95,.84,.62),.35+.45*rp+.3*(w-.5)); c*=.93+.13*g2; c=mix(c,vec3(.55,.42,.3),step(.985,g)*.7); c=mix(c,vec3(1.,.97,.9),step(g,.012)*.8); h=.0058*rp*(.4+.9*w)+.0005*g2; r=.88; a=.8+.2*rp;`],
  choco: [4, `vec2 q=fract(u*2.)-.5; float d=RB(q,vec2(.462),.05); float bv=SS(0.,-.085,d),in2=SS(-.13,-.15,d); float ed=length(max(abs(q)-.17,0.)); vec2 p=q*2.6; p.y=-p.y+.12; float ht=(length(vec2(abs(p.x)*.92-.22,p.y-.18))-.27); ht=min(ht,RB(vec2(abs(p.x)+p.y*.92,0.)-vec2(-.02,0),vec2(.02),.0)+step(.22,p.y)); float em=SS(.02,-.02,max(abs(p.x)+abs(p.y+.02)*1.08-.52,-9.)); float m=F(u,4.,5); c=mix(vec3(.17,.085,.05),vec3(.40,.215,.125),SS(.02,-.03,d)); c*=.9+.22*m; h=.034*bv-.006*in2+.007*em*in2+.0008*m; r=.24+.22*m+.4*SS(-.01,.02,d); a=.35+.65*SS(.03,-.05,d);`],
  biscuit: [2.4, `float m=F(u,3.,6),k=F(u,28.,3); vec4 v=VO(u*22.,vec2(22)); float p=step(.72,v.z)*SS(.36,.14,v.x); c=mix(vec3(.72,.44,.19),vec3(.95,.74,.43),.25+.75*m); c*=.92+.14*k; c=mix(c,vec3(.42,.22,.08),p*.75); h=.004*m+.0016*k-.006*p; r=.82; a=1.-.5*p;`],
  cream: [3, `float m=F(u+.08*F(u,3.,3),vec2(3.),5); c=vec3(.93+.07*m); h=.010*m; r=.34+.12*m;`],
  waffle: [2, `vec2 q=fract(u*4.)-.5; float d=RB(q,vec2(.36),.06),bv=SS(.07,-.05,d),m=F(u,4.,5); c=mix(vec3(.93,.66,.30),vec3(.74,.43,.14),bv)*(.86+.28*m); h=-.03*bv+.002*m; r=.62; a=1.-.5*bv;`],
  ice: [9, `float m=F(u,2.,6),q=RG(u+.05*F(u,4.,4),3.,5),cr=SS(.90,.985,q); vec2 w=u+.02*F(u,6.,3); vec4 v=VO(w*5.,vec2(5)); float ck=SS(.03,.0,v.y-v.x)*SS(.35,.6,F(u+.5,3.,3)); c=mix(vec3(.50,.74,.90),vec3(.80,.93,.99),m); c=mix(c,vec3(.97,.99,1.),.55*cr+.75*ck); vec4 b=VO(u*60.,vec2(60)); c=mix(c,vec3(1.),step(.93,b.z)*SS(.3,.2,b.x)*.35*SS(.45,.6,m)); float s=0.; for(int k=0;k<9;k++){ float K=float(k); vec2 o=H2(vec2(K,4.)),p=fract(u-o+.5)-.5; float R=.12+.3*H(vec2(K,9.)),an=atan(p.y,p.x); s=max(s,SS(.0016,.0004,abs(length(p)-R))*SS(.2,.6,sin(an+K*2.1))*SS(.5,.4,length(p))); } c=mix(c,vec3(1.),s*.7); h=.0004*m-.0009*ck-.0006*s; r=.07+.22*SS(.5,.75,m)+.35*max(ck,s);`],
  snow: [4, `float m=F(u,3.,7),k=F(u,60.,2); c=vec3(.90,.94,.985)+.09*(m-.3); h=.014*m+.0012*k; r=.86-.25*step(.992,H(floor(u*512.))); a=.8+.2*m;`],
  rock: [7, `vec2 w=u+.1*vec2(F(u,3.,4),F(u+.5,3.,4)); float m=RG(w,3.,6),k=F(u,10.,5); vec4 v=VO(w*7.,vec2(7)); float ed=SS(0.,.12,v.y-v.x); c=mix(vec3(.42,.39,.37),vec3(.74,.70,.65),.65*k+.4*(m-.4))*(.82+.24*v.z); h=.03*m+.02*ed*v.z+.005*k; r=.88; a=.45+.35*ed+.2*k;`],
  brick: [2, `vec2 q=u*vec2(4.,8.); q.x+=.5*mod(floor(q.y),2.); vec2 i=vec2(mod(floor(q.x),4.),floor(q.y)),f=fract(q)-.5; float d=RB(f*vec2(.5,.25),vec2(.236,.109),.012),b=SS(.004,-.006,d),k=F(u,18.,4); c=mix(vec3(.80,.78,.74),vec3(.72+.26*H(i)),b)*(.84+.3*k); h=.007*b+.0015*k; r=.82; a=.6+.4*b;`],
  fabric: [2.4, `vec2 q=u*150.; float w=.5+.5*sin(q.x*TAU)*sin(q.y*TAU),f=F(u,vec2(5.,1.),4),m=F(u,2.,4); c=vec3(.84+.1*w+.12*(f-.5)); h=.0003*w+.012*f; r=.88; a=.9+.1*w;`],
  metal: [2, `float g=N(u*vec2(4.,420.),vec2(4,420)),m=F(u,3.,5); float s=0.; for(int k=0;k<6;k++){ float K=float(k); vec2 o=H2(vec2(K,7.)),p=fract(u-o+.5)-.5; float an=K*1.7; s=max(s,SS(.0014,.0003,abs(dot(p,vec2(sin(an),cos(an)))))*SS(.2,.05,abs(dot(p,vec2(cos(an),-sin(an)))))); } c=vec3(.88+.07*g+.05*m); c=mix(c,vec3(1.),s*.4); h=.0002*g-.0004*s; r=.30+.14*g+.14*m+.2*s;`],
  plaster: [3, `float m=F(u,3.,6),k=F(u,40.,3); c=vec3(.90+.12*(m-.5)+.06*(k-.5)); h=.0011*k+.001*m; r=.74+.12*k;`],
  shingle: [2.4, `vec2 q=u*vec2(6.,8.); float ro=floor(q.y); q.x+=.5*mod(ro,2.); vec2 i=vec2(mod(floor(q.x),6.),ro),f=fract(q); float e=.16*pow(abs(f.x-.5)*2.,2.6),y=f.y-e,gap=SS(.06,.02,min(f.x,1.-f.x)),lip=SS(.0,.10,y); float k=F(u,20.,4); c=vec3(.72+.24*H(i+3.))*(.8+.36*k)*(.62+.38*lip); h=.022*(1.-f.y)*lip-.008*gap; r=.68; a=.45+.55*lip*(1.-.6*gap);`],
  fur: [2.2, `float a1=F(u,vec2(70.,11.),4),b1=F(u+.3,vec2(110.,17.),3),m=F(u,5.,4); c=vec3(.70+.34*a1+.12*(m-.5)); h=.006*a1+.003*b1+.01*m; r=.95; a=.62+.38*a1;`],
  leaf: [1.8, `float b=0.,t=0.; for(int k=0;k<8;k++){ float K=float(k),f=9.+K; vec4 v=VO(u*f+K*.41,vec2(f)); float an=v.z*TAU*3.+K; vec2 d=v.x*vec2(cos(v.w),sin(v.w)); float l=dot(d,vec2(cos(an),sin(an))),s=abs(dot(d,vec2(-sin(an),cos(an)))); float w=.24*(1.-pow(abs(l)/.56,1.8)); float bl=SS(0.,.05,w-s); float hh=(K+1.)/8.; if(bl>0.&&hh>b){ b=hh*bl; t=fract(v.z*17.)-.35*SS(.035,.0,s); } } c=mix(vec3(.46,.49,.44),vec3(1.,1.,.97)*(.80+.32*t),SS(.05,.5,b)); h=.045*b; r=.66; a=.55+.45*SS(.1,.8,b);`],
  cobble: [3.2, `vec2 w=u+.006*F(u,9.,3); vec4 v=VO(w*vec2(9.),vec2(9)); float d=v.y-v.x,b=SS(.02,.20,d),k=F(u,24.,4); c=mix(vec3(.20),vec3(.50+.40*v.z),SS(.03,.12,d))*(.8+.36*k); h=.016*b+.002*k; r=.46+.35*k; a=.4+.6*b;`],
  tile: [2, `vec2 q=fract(u*4.)-.5; vec2 i=floor(u*4.); float d=RB(q,vec2(.475),.03),b=SS(.0,-.025,d),k=F(u,12.,4); c=mix(vec3(.55),vec3(.90+.10*H(i)),b)*(.95+.08*k); h=.004*b; r=mix(.85,.16+.12*k,b); a=.7+.3*b;`],
  facade: [12, `vec2 q=fract(u*4.)-.5,i=floor(u*4.); float fr=RB(q-vec2(0,.02),vec2(.31,.36),.02),gl=RB(q-vec2(0,.02),vec2(.27,.32),.01),mu=min(abs(q.x),abs(q.y-.08)); float g=SS(.004,-.004,gl)*SS(.010,.016,mu),sil=SS(.004,-.004,RB(q-vec2(0,-.375),vec2(.36,.028),.01)); float k=F(u,20.,4),m=F(u,3.,5); c=vec3(.80+.16*(m-.5)+.06*(k-.5)); float f1=SS(.004,-.004,fr); c=mix(c,vec3(.99),max(f1,sil)); vec3 gc=mix(vec3(.16,.26,.36),vec3(.42,.60,.74),clamp(q.y+.45+.25*H(i),0.,1.)); float cu=step(.55,H(i+5.))*SS(.12,.16,abs(q.x)+.03*sin(q.y*40.)); gc=mix(gc,vec3(.80,.78,.74),cu*.6); c=mix(c,gc,g); e=g*(.25+.75*H(i+9.))*step(.35,H(i+2.)); h=.006*sil+.0035*f1*(1.-g)-.004*g+.0006*k; r=mix(.8,.07+.3*cu,g); a=1.-.35*SS(.05,.0,abs(fr));`],
  studs: [2, `vec2 q=fract(u*4.)-.5; float d=length(q)-.30,b=SS(.02,-.03,d); c=vec3(.96); h=.045*b; r=.25; a=mix(1.,.72,SS(.10,.0,abs(d-.03))*(1.-b));`],
  paper: [30, `float s=SS(.30,.32,abs(fract(u.x*12.)-.5)*1.),m=F(u,30.,3); vec2 q=fract(u*vec2(12.,8.)+vec2(.0,.5*mod(floor(u.x*12.),2.)))-.5; float st=length(q*vec2(1.,1.5)); float an=atan(q.y*1.5,q.x),sr=.13*(1.+.35*cos(an*5.)); c=mix(vec3(.96),vec3(.86),s); c=mix(c,vec3(1.06,1.0,.72),SS(.02,-.0,st-sr)*(1.-s)); c*=.98+.03*m; r=.9;`],
};
// ---------- 焼く ----------
const _bs = new THREE.Scene(), _bc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), _bg = new THREE.PlaneGeometry(2, 2);
export class Surfaces {
  constructor(renderer, size, aniso) { this.R = renderer; this.size = size; this.aniso = aniso; this.ids = {}; this.alb = this.nrm = null; this.key = ""; this.M = {}; this.cache = {}; this.U = { uAlb: { value: null }, uNrm: { value: null }, uTime: { value: 0 }, uNight: { value: 0 }, uAoM: { value: null }, uHalf: { value: 100 }, uLitM: { value: null } }; }
  mesh(n) {   // 質感 1 つを焼く板（シェーダーは一度作ったら使い回す）
    if (this.M[n]) return this.M[n];
    const m = new THREE.Mesh(_bg, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uM: { value: 0 } }, vertexShader: "varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }",
      fragmentShader: `precision highp float; varying vec2 vU; uniform float uM; const float TAU=6.2831853; ${NOISE}
void S(vec2 u, out vec3 c, out float h, out float r, out float a, out float e){ c=vec3(1.); h=0.; r=.5; a=1.; e=0.; { ${SURF[n][1]} } }
void main(){ vec3 c; float h,r,a,e; S(vU,c,h,r,a,e);
  if(uM<.5) gl_FragColor=vec4(clamp(c,0.,1.),clamp(e,0.,1.)); else if(uM<1.5) gl_FragColor=vec4(fract(clamp(h*.5+.25,0.,.999999)*vec3(1.,255.,65025.))-vec3(1.,1.,0.)*fract(clamp(h*.5+.25,0.,.999999)*vec3(255.,65025.,0.))/255.,1.); else gl_FragColor=vec4(clamp(r,0.,1.),clamp(a,0.,1.),0.,1.); }` })); m.frustumCulled = false; return this.M[n] = m;
  }
  bump() {   // 高さの絵 → 凹凸の絵（どの質感も同じシェーダー）
    if (this.B) return this.B; const mk = () => new THREE.WebGLRenderTarget(this.size, this.size, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    this.th = mk(); this.tr = mk(); this.B = new THREE.Mesh(_bg, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tH: { value: this.th.texture }, tR: { value: this.tr.texture } }, vertexShader: "varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }",
      fragmentShader: `precision highp float; varying vec2 vU; uniform sampler2D tH,tR; float h(vec2 u){ return dot(texture2D(tH,u).rgb,vec3(1.,1./255.,1./65025.))*2.; }
void main(){ float E=1./${this.size}.,a=h(vU); vec3 n=normalize(vec3((a-h(vU+vec2(E,0.)))/E,(a-h(vU+vec2(0.,E)))/E,1.)); gl_FragColor=vec4(n.xy*.5+.5,texture2D(tR,vU).rg); }` })); this.B.frustumCulled = false; return this.B;
  }
  warm(names, rt) {   // シェーダーの準備をまとめて始める（ブラウザが並列に進める。待たない）
    const R = this.R, old = R.getRenderTarget(), l = names.filter(n => !this.M[n]).map(n => this.mesh(n)); if (!l.length) return;
    const t = rt || (this.wt = this.wt || new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false })), tm = R.toneMapping; R.toneMapping = THREE.NoToneMapping; R.setRenderTarget(t); _bs.add(...l); R.compile(_bs, _bc); _bs.remove(...l); R.setRenderTarget(old); R.toneMapping = tm;
  }
  use(names) {   // このステージで使う質感だけを焼く
    const key = names.join(); if (key === this.key) return; this.key = key; if (this.alb) { this.alb.dispose(); this.nrm.dispose(); }
    this.ids = {}; names.forEach((n, i) => this.ids[n] = i);
    const S = this.size, R = this.R, gl = R.getContext(), mk = () => { const t = new THREE.WebGLArrayRenderTarget(S, S, names.length, { depthBuffer: false }); Object.assign(t.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: this.aniso, colorSpace: THREE.NoColorSpace }); return t; };
    this.alb = mk(); this.nrm = mk(); this.warm(names);
    const old = R.getRenderTarget(), ac = R.autoClear, sh = R.shadowMap.enabled, tm = R.toneMapping; R.shadowMap.enabled = false; R.toneMapping = THREE.NoToneMapping;
    const dr = (m, t, i) => { _bs.add(m); R.setRenderTarget(t, i); R.render(_bs, _bc); _bs.remove(m); }, B = this.bump(); for (const t of [this.alb, this.nrm]) { R.setRenderTarget(t, 0); t.texture.generateMipmaps = false; }   // 入れ物を作ったあと、縮小版は自分で作る（配列の絵には three が対応していないため）
    names.forEach((n, i) => { const m = this.mesh(n), u = m.material.uniforms.uM; u.value = 0; dr(m, this.alb, i); u.value = 1; dr(m, this.th); u.value = 2; dr(m, this.tr); dr(B, this.nrm, i); });
    for (const t of [this.alb, this.nrm]) {
      R.state.bindTexture(gl.TEXTURE_2D_ARRAY, R.properties.get(t.texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); R.state.unbindTexture();
    }
    R.setRenderTarget(old); R.autoClear = ac; R.shadowMap.enabled = sh; R.toneMapping = tm;
    this.U.uAlb.value = this.alb.texture; this.U.uNrm.value = this.nrm.texture;
  }
}
// ---------- 材質 ----------
const PERT = `
uniform highp sampler2DArray uAlb, uNrm; uniform float uTime, uNight;
vec3 g22(vec3 c){ return pow(c, vec3(2.2)); }
vec3 pert(vec3 N, vec3 eye, vec2 uv, vec2 nx){ vec3 q0=dFdx(eye),q1=dFdy(eye); vec2 s0=dFdx(uv),s1=dFdy(uv); vec3 a=cross(q1,N),b=cross(N,q0),T=a*s0.x+b*s1.x,B=a*s0.y+b*s1.y; float d=max(dot(T,T),dot(B,B)),k=d==0.?0.:inversesqrt(d); return normalize(T*(nx.x*k)+B*(nx.y*k)+N*sqrt(max(.05,1.-dot(nx,nx)))); }
`;
const AOF = `reflectedLight.indirectDiffuse*=sAo; reflectedLight.indirectSpecular*=sAo; reflectedLight.directDiffuse*=mix(1.,sAo,.3); reflectedLight.directSpecular*=sAo;`;
const RIM = `{ float rk=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.); outgoingLight+=diffuseColor.rgb*rk*sRim; }\n#include <opaque_fragment>`;
export function stageMat(sf, o = {}) {
  const ck = "stage" + (o.side ?? 0); if (sf.cache[ck]) return sf.cache[ck];
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, sf.U);
    sh.vertexShader = "attribute vec4 ca, cb, srf, mt; varying vec4 vSrf, vMt; varying vec3 vCa, vCb; varying float vAo; uniform float uTime;\n" + sh.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vCa=pow(ca.rgb,vec3(2.2)); vCb=pow(cb.rgb,vec3(2.2)); vAo=ca.a; vSrf=srf; vMt=mt;
      if(mt.w>0.){ vec3 wq=position;
      #ifdef USE_INSTANCING
        wq=(instanceMatrix*vec4(position,1.)).xyz;
      #endif
        float s1=sin(uTime*1.9+wq.x*.35+wq.z*.27),s2=sin(uTime*3.1+wq.x*.9+wq.y*.7); transformed.x+=mt.w*(s1*.5+s2*.18); transformed.z+=mt.w*(s1*.3-s2*.2); }`);
    sh.fragmentShader = "varying vec4 vSrf, vMt; varying vec3 vCa, vCb; varying float vAo;\n" + PERT + sh.fragmentShader
      .replace("#include <map_fragment>", `vec4 tA=texture(uAlb,vSrf.xyz),tN=texture(uNrm,vSrf.xyz); float sF=vSrf.w,sK=clamp(.5+sin(6.2831853*sF)/max(fwidth(sF)*6.2831853,1e-4),0.,1.);
        vec3 tint=mix(vCb,vCa,sK); diffuseColor.rgb=g22(tA.rgb)*mix(tint,vec3(1.),step(.02,tA.a)); float sAo=tN.a*vAo, sRim=.10;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(tN.b*vMt.y*2.,.045,1.);").replace("#include <metalnessmap_fragment>", "float metalnessFactor=vMt.x;")
      .replace("#include <normal_fragment_maps>", "normal=pert(normal,-vViewPosition,vSrf.xy,(tN.xy*2.-1.)*faceDirection);")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance=diffuseColor.rgb*vMt.z*6.+g22(vec3(1.,.80,.48))*tA.a*uNight*1.5;")
      .replace("#include <aomap_fragment>", AOF).replace("#include <opaque_fragment>", RIM);
  };
  m.customProgramCacheKey = () => ck; m.userData.stage = m.userData.keep = 1; return sf.cache[ck] = m;
}
// 床: ステージごとの GLSL（world の xz から色・ざらつき・凹凸を決める）
// ノイズは 256×256 の小さな絵から読む（1 つの点に、まわり 4 つの値を入れておく）
let NZT = null; export const nzTex = () => { if (NZT) return NZT; const n = 256, h = new Uint8Array(n * n), R = rng(77), d = new Uint8Array(n * n * 4); for (let i = 0; i < h.length; i++) h[i] = R() * 256; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4, a = (x + 1) % n, b = (y + 1) % n; d[o] = h[y * n + x]; d[o + 1] = h[y * n + a]; d[o + 2] = h[b * n + x]; d[o + 3] = h[b * n + a]; } NZT = new THREE.DataTexture(d, n, n); NZT.needsUpdate = true; return NZT; };
let FZT = null; const fzTex = () => { if (FZT) return FZT; nzTex(); const n = 512, D = NZT.image.data, d = new Uint8Array(n * n * 4), k = (x, y, P) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const h = (i, j) => D[((j % P + 60) * 256 + (i % P)) * 4]; const p = h(a, b), q = h(a + 1, b); return (p + (q - p) * u) * (1 - v) + (h(a, b + 1) + (h(a + 1, b + 1) - h(a, b + 1)) * u) * v; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; d[o] = 0.55 * k(x / 16, y / 16, 32) + 0.29 * k(x / 8, y / 8, 64) + 0.16 * k(x / 4, y / 4, 128); d[o + 3] = 255; } FZT = new THREE.DataTexture(d, n, n); Object.assign(FZT, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, needsUpdate: true }); return FZT; };   // 3 段かさねたノイズ（1 回で読める）
export const NZL = `uniform highp sampler2D uNz; float nz(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); ivec2 q=ivec2(i)&255; vec4 v=texelFetch(uNz,q,0); return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y); }
float H(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 H2(vec2 p){ return vec2(H(p),H(p+57.)); }
`;
const FLOORLIB = `
struct Sf{ vec3 c; vec2 n; float r; float a; float m; float e; };
${NZL}uniform sampler2D uFz; float fz(vec2 p){ return texture2D(uFz,p/32.).r; }
Sf T(float l, vec2 uv){ vec4 a=texture(uAlb,vec3(uv,l)),b=texture(uNrm,vec3(uv,l)); return Sf(g22(a.rgb),b.xy*2.-1.,b.b,b.a,0.,0.); }
void mx(inout Sf s, Sf t, float k){ s.c=mix(s.c,t.c,k); s.n=mix(s.n,t.n,k); s.r=mix(s.r,t.r,k); s.a=mix(s.a,t.a,k); s.m=mix(s.m,t.m,k); s.e=mix(s.e,t.e,k); }
Sf T2(float l, vec2 uv){ Sf s=T(l,uv); vec2 q=mat2(.8,.6,-.6,.8)*uv*.71+.37; Sf t=T(l,q); t.n=mat2(.8,-.6,.6,.8)*t.n; mx(s,t,smoothstep(.38,.62,nz(uv*.45+11.))); return s; }   // くり返しが目立たないように 2 まいをまぜる
float aa(float d){ return clamp(.5-d/max(fwidth(d),1e-4),0.,1.); }
void pnt(inout Sf s, vec3 c, float k, float ro){ s.c=mix(s.c,g22(c)*(.55+.45*clamp(dot(s.c,vec3(.6))/.45,.4,1.3)),k); s.r=mix(s.r,ro,k*.8); s.n*=1.-.45*k; }
float RB2(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
vec2 rot(vec2 p,float a){ float c=cos(a),s=sin(a); return vec2(c*p.x-s*p.y,s*p.x+c*p.y); }
`;
export function floorMat(sf, code, uni = {}, terra = 0, names = Object.keys(sf.ids)) {   // terra: 山・島（面の向きも使える）
  let lay = ""; names.forEach((k, i) => { lay += `const float L_${k}=${i}.;\nconst float M_${k}=${SURF[k][0].toFixed(3)};\n`; });
  const ck = "floor" + terra + code + lay, old = sf.cache[ck]; if (old) { for (const k in uni) old.userData.uni[k].value = uni[k].value; return old; }
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.userData.uni = uni; m.userData.terra = terra;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, sf.U, uni, { uNz: { value: nzTex() }, uFz: { value: fzTex() } }); const ud = Object.keys(uni).map(k => `uniform float ${k};`).join("");
    sh.vertexShader = "varying vec3 vWp, vNw;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vWp=(modelMatrix*vec4(position,1.)).xyz; vNw=normal;");
    sh.fragmentShader = "varying vec3 vWp, vNw;\n" + PERT + "uniform sampler2D uAoM, uLitM; uniform float uHalf;\n" + ud + lay + FLOORLIB + (terra ? `Sf T3(float l,float M,vec3 W,vec3 N){ vec3 w=pow(abs(N),vec3(4.)); w/=w.x+w.y+w.z; Sf s=Sf(vec3(0.),vec2(0.),0.,0.,0.,0.); Sf a=T(l,W.xz/M),b=T(l,W.zy/M),c=T(l,W.xy/M); s.c=a.c*w.y+b.c*w.x+c.c*w.z; s.n=a.n*w.y+b.n*w.x+c.n*w.z; s.r=a.r*w.y+b.r*w.x+c.r*w.z; s.a=a.a*w.y+b.a*w.x+c.a*w.z; return s; }
` : "") + `void GROUND(vec2 P, inout Sf s){ { ${code} } }\n` + sh.fragmentShader
      .replace("#include <map_fragment>", `Sf S0=Sf(vec3(.5),vec2(0.),.8,1.,0.,0.); vec2 gP=vWp.xz; GROUND(gP,S0); vec2 mU=gP/(2.*uHalf)+.5; ${terra ? "float oc=0.; vec3 lit=vec3(0.);" : "float oc=texture2D(uAoM,mU).r; vec3 lit=texture2D(uLitM,mU).rgb;"} float sAo=S0.a*(1.-.72*oc), sRim=0.; diffuseColor.rgb=S0.c;`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(S0.r,.045,1.);").replace("#include <metalnessmap_fragment>", "float metalnessFactor=S0.m;")
      .replace("#include <normal_fragment_maps>", terra ? "{ vec3 nw=normalize(vNw),tx=normalize(vec3(nw.y,-nw.x,0.)+1e-4),tz=cross(tx,nw); normal=normalize((viewMatrix*vec4(normalize(nw+tx*S0.n.x-tz*S0.n.y),0.)).xyz); }" : "normal=normalize((viewMatrix*vec4(S0.n.x,sqrt(max(.05,1.-dot(S0.n,S0.n))),S0.n.y,0.)).xyz);")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance=S0.c*S0.e+S0.c*g22(lit)*15.*uNight;").replace("#include <aomap_fragment>", AOF).replace("#include <opaque_fragment>", RIM);
  };
  m.customProgramCacheKey = () => ck; m.userData.stage = m.userData.keep = 1; return sf.cache[ck] = m;
}
// ---------- 形をためる箱 ----------
const _c = new THREE.Color(), _n3 = new THREE.Matrix3(), _p = new THREE.Vector3(), _nn = new THREE.Vector3();
const rgb = c => { _c.set(c); return [_c.r, _c.g, _c.b].map(v => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))); };   // sRGB のまま入れて、シェーダーで直す
function weld(g) {   // 同じ頂点をまとめる
  const n = g.n, F = g.pos, I = new Int32Array(F.buffer), S = g.srf, J = new Int32Array(S.buffer), W = [g.nor, g.ca, g.cb, g.mt].map(a => new Uint32Array(a.buffer));
  let cap = 16; while (cap < n * 2) cap *= 2; const tab = new Int32Array(cap).fill(-1), first = new Uint32Array(n), id = new Uint32Array(n), mask = cap - 1; let m = 0;
  for (let i = 0; i < n; i++) {
    const a = i * 3, b = i * 4; let h = 0; for (let k = 0; k < 3; k++) h = Math.imul(h ^ I[a + k], 0x5bd1e995) ^ h >>> 13; for (let k = 0; k < 4; k++) h = Math.imul(h ^ J[b + k] ^ W[k][i], 0x5bd1e995) ^ h >>> 13; let p = (h ^ h >>> 15) & mask;
    for (;;) { const e = tab[p]; if (e < 0) { tab[p] = m; id[i] = m; first[m++] = i; break; } const f = first[e], fa = f * 3, fb = f * 4; if (I[fa] === I[a] && I[fa + 1] === I[a + 1] && I[fa + 2] === I[a + 2] && J[fb] === J[b] && J[fb + 1] === J[b + 1] && J[fb + 2] === J[b + 2] && J[fb + 3] === J[b + 3] && W[0][f] === W[0][i] && W[1][f] === W[1][i] && W[2][f] === W[2][i] && W[3][f] === W[3][i]) { id[i] = e; break; } p = (p + 1) & mask; }
  }
  const G = new THREE.BufferGeometry(), pk = (s, w, T) => { const A = new T(m * w); for (let i = 0; i < m; i++) for (let k = 0, f = first[i] * w; k < w; k++) A[i * w + k] = s[f + k]; return A; };
  G.setAttribute("position", new THREE.BufferAttribute(pk(F, 3, Float32Array), 3)); G.setAttribute("srf", new THREE.BufferAttribute(pk(S, 4, Float32Array), 4)); G.setAttribute("normal", new THREE.BufferAttribute(pk(g.nor, 4, Int8Array), 4, true));
  for (const k of ["ca", "cb", "mt"]) G.setAttribute(k, new THREE.BufferAttribute(pk(g[k], 4, Uint8Array), 4, true)); G.setIndex(new THREE.BufferAttribute(m > 65535 ? id : new Uint16Array(id), 1)); G.computeBoundingSphere(); return G;
}
const BK = { pos: [Float32Array, 3], nor: [Int8Array, 4], srf: [Float32Array, 4], ca: [Uint8Array, 4], cb: [Uint8Array, 4], mt: [Uint8Array, 4] };
const bin = () => { const b = { n: 0, cap: 4096 }; for (const k in BK) b[k] = new BK[k][0](4096 * BK[k][1]); return b; };
const room = (b, m) => { if (b.n + m <= b.cap) return b; while (b.cap < b.n + m) b.cap *= 2; for (const k in BK) { const a = new BK[k][0](b.cap * BK[k][1]); a.set(b[k].subarray(0, b.n * BK[k][1])); b[k] = a; } return b; };
// 色の境目をくっきりさせる: fn(色, x, y, z) が三角形の中で変わる所だけを細かく割って、三角形ごとに 1 色にする
export function crisp(g, fn, min = 0.07) {
  const n = g.index ? g.toNonIndexed() : g, P = n.attributes.position.array, N = n.attributes.normal.array, c = new THREE.Color();
  if (fn.flat) { fn(c, 0, 0, 0); const C = new Float32Array(P.length); for (let i = 0; i < C.length; i += 3) { C[i] = c.r; C[i + 1] = c.g; C[i + 2] = c.b; } const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.BufferAttribute(P.slice(), 3)); o.setAttribute("normal", new THREE.BufferAttribute(N.slice(), 3)); o.setAttribute("color", new THREE.BufferAttribute(C, 3)); return o; }
  const op = [], on = [], oc = [], k = (x, y, z) => { fn(c, x, y, z); return c.r * 7.31 + c.g * 3.17 + c.b; };
  const rec = (ax, ay, az, bx, by, bz, dx, dy, dz, A0, A1, A2, B0, B1, B2, D0, D1, D2, dep) => {
    const mx = (ax + bx + dx) / 3, my = (ay + by + dy) / 3, mz = (az + bz + dz) / 3, e = 0.02, h = k(mx, my, mz), r = c.r, q = c.g, b = c.b;
    if (dep < 6 && (k(ax + (mx - ax) * e, ay + (my - ay) * e, az + (mz - az) * e) !== h || k(bx + (mx - bx) * e, by + (my - by) * e, bz + (mz - bz) * e) !== h || k(dx + (mx - dx) * e, dy + (my - dy) * e, dz + (mz - dz) * e) !== h) && Math.max(Math.hypot(ax - bx, ay - by, az - bz), Math.hypot(bx - dx, by - dy, bz - dz), Math.hypot(ax - dx, ay - dy, az - dz)) > min) {
      const px = (ax + bx) / 2, py = (ay + by) / 2, pz = (az + bz) / 2, qx = (bx + dx) / 2, qy = (by + dy) / 2, qz = (bz + dz) / 2, rx = (dx + ax) / 2, ry = (dy + ay) / 2, rz = (dz + az) / 2, P0 = (A0 + B0) / 2, P1 = (A1 + B1) / 2, P2 = (A2 + B2) / 2, Q0 = (B0 + D0) / 2, Q1 = (B1 + D1) / 2, Q2 = (B2 + D2) / 2, R0 = (D0 + A0) / 2, R1 = (D1 + A1) / 2, R2 = (D2 + A2) / 2; dep++;
      rec(ax, ay, az, px, py, pz, rx, ry, rz, A0, A1, A2, P0, P1, P2, R0, R1, R2, dep); rec(px, py, pz, bx, by, bz, qx, qy, qz, P0, P1, P2, B0, B1, B2, Q0, Q1, Q2, dep); rec(rx, ry, rz, qx, qy, qz, dx, dy, dz, R0, R1, R2, Q0, Q1, Q2, D0, D1, D2, dep); rec(px, py, pz, qx, qy, qz, rx, ry, rz, P0, P1, P2, Q0, Q1, Q2, R0, R1, R2, dep); return;
    }
    op.push(ax, ay, az, bx, by, bz, dx, dy, dz); on.push(A0, A1, A2, B0, B1, B2, D0, D1, D2); oc.push(r, q, b, r, q, b, r, q, b);
  };
  for (let i = 0; i < P.length; i += 9) rec(P[i], P[i + 1], P[i + 2], P[i + 3], P[i + 4], P[i + 5], P[i + 6], P[i + 7], P[i + 8], N[i], N[i + 1], N[i + 2], N[i + 3], N[i + 4], N[i + 5], N[i + 6], N[i + 7], N[i + 8], 0);
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(op, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(on, 3)); o.setAttribute("color", new THREE.Float32BufferAttribute(oc, 3)); return o;
}
const V3i = [0, 0, 0];
export class Kit {
  constructor(sf, o = {}) { this.sf = sf; this.m = new THREE.Matrix4(); this.st = []; this.bins = new Map(); this.sec = o.sec || 10; this.flag = ""; this.y0 = 0; this.out = 1e9; }   // out: これより外は影を作らず受けもしない
  at(x, y, z, ry, fn, s = 1) { this.st.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(Array.isArray(ry) ? new THREE.Euler(...ry, "YXZ") : new THREE.Euler(0, ry || 0, 0)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s))); fn(this); this.m = this.st.pop(); return this; }
  // g: 形、s: 質感、c: 色（関数なら頂点ごとのなめらかな色）
  // o: c2 と f → しま模様（f(x,y,z) の小数部が 0〜0.5 なら c、0.5〜1 なら c2）、me 金属、ro ざらつき（1 = 質感のまま）、em 光る強さ (0〜1)、sw 風のゆれ、uv: "box" | "cyl" | [u の倍率, v の倍率]（元の uv）、sc 質感の大きさの倍率、ao: 足もとの影の高さ (0 = なし)
  add(g, s, c, o = {}) {
    const X = g.index && g.index.array, P = g.attributes.position.array, Nn = g.attributes.normal.array, U = g.attributes.uv && g.attributes.uv.array, n = X ? X.length : P.length / 3, L = this.sf.ids[s] ?? 0; if (this.sf.ids[s] == null) console.warn("質感がない: " + s);
    const T = SURF[s][0] * (o.sc || 1), fn = typeof c === "function", ca = fn ? null : rgb(c), cb = o.c2 != null ? rgb(o.c2) : ca, M = this.m.elements, uvm = o.uv || "box", mt = [Math.round((o.me || 0) * 255), Math.round(clamp((o.ro ?? 1) * 0.5, 0, 1) * 255), Math.round(clamp((o.em || 0) / 1.5, 0, 1) * 255), Math.round(clamp(o.sw || 0, 0, 1) * 255)];
    _p.set(0, 0, 0); if (n) _p.set(P[0], P[1], P[2]).applyMatrix4(this.m); const pr = Math.hypot(_p.x, _p.z), pa = (Math.atan2(_p.z, _p.x) + PI) / TAU, key = this.flag ? "far" + Math.floor(pa * 5.999) : pr > this.out ? "out" + Math.floor(pa * 7.999) : pr < 34 ? "c" : "s" + Math.floor(pa * (this.sec - 0.001));
    let B = this.bins.get(key); if (!B) this.bins.set(key, B = bin()); _n3.getNormalMatrix(this.m); const aoh = o.ao ?? 0.9, det = this.m.determinant() < 0; let cyR = 1, nT = 1; if (uvm === "cyl") { for (let i = 0; i < P.length; i += 9) cyR = Math.max(cyR, Math.hypot(P[i], P[i + 2])); nT = Math.max(1, Math.round(cyR * TAU / T)); }
    room(B, n); let vi = B.n; B.n += n; const Bp = B.pos, Bn = B.nor, Bs = B.srf, Ba = B.ca, Bb = B.cb, Bm = B.mt;
    const f3 = [0, 0, 0], u3 = [0, 0, 0, 0, 0, 0];
    for (let t = 0; t < n; t += 3) {
      V3i[0] = (X ? X[t] : t) * 3; V3i[1] = (X ? X[t + 1] : t + 1) * 3; V3i[2] = (X ? X[t + 2] : t + 2) * 3; const a = V3i[0], a1 = V3i[1], a2 = V3i[2], nx = Math.abs(Nn[a] + Nn[a1] + Nn[a2]), ny = Math.abs(Nn[a + 1] + Nn[a1 + 1] + Nn[a2 + 1]), nz = Math.abs(Nn[a + 2] + Nn[a1 + 2] + Nn[a2 + 2]), ax = ny > nx * 0.9 && ny > nz * 0.9 ? 1 : nx > nz ? 0 : 2;
      for (let k = 0; k < 3; k++) {
        const i = V3i[k], w2 = i / 3 * 2, x = P[i], y = P[i + 1], z = P[i + 2]; let u, v;
        if (uvm === "box") { if (ax === 1) { u = x; v = z; } else if (ax === 0) { u = z; v = y; } else { u = x; v = y; } u /= T; v /= T; }
        else if (uvm === "cyl") { u = Math.atan2(z, x) / TAU * nT; v = ax === 1 && ny > 2 * Math.max(nx, nz) ? Math.hypot(x, z) / T : y / T; if (k && u - u3[0] > nT / 2) u -= nT; else if (k && u - u3[0] < -nT / 2) u += nT; }
        else { u = U[w2] * uvm[0] / T; v = U[w2 + 1] * uvm[1] / T; }
        u3[k * 2] = u; u3[k * 2 + 1] = v;
        if (o.f) { let q = o.f(x, y, z, U ? U[w2] : 0, U ? U[w2 + 1] : 0); if (k) { const d = q - f3[0]; if (Math.abs(d) > 0.5) q -= Math.round(d); } f3[k] = q; } else f3[k] = 0.25;
      }
      for (let kk = 0; kk < 3; kk++) {
        const k = det ? 2 - kk : kk, i = V3i[k], x = P[i], y = P[i + 1], z = P[i + 2], wy = M[1] * x + M[5] * y + M[9] * z + M[13], v3 = vi * 3, v4 = vi * 4; vi++;
        Bp[v3] = M[0] * x + M[4] * y + M[8] * z + M[12]; Bp[v3 + 1] = wy; Bp[v3 + 2] = M[2] * x + M[6] * y + M[10] * z + M[14]; { const p = Nn[i], q = Nn[i + 1], w = Nn[i + 2], E = _n3.elements, X1 = E[0] * p + E[3] * q + E[6] * w, Y1 = E[1] * p + E[4] * q + E[7] * w, Z1 = E[2] * p + E[5] * q + E[8] * w, l = 127 / (Math.sqrt(X1 * X1 + Y1 * Y1 + Z1 * Z1) || 1); Bn[v4] = Math.round(X1 * l); Bn[v4 + 1] = Math.round(Y1 * l); Bn[v4 + 2] = Math.round(Z1 * l); }
        Bs[v4] = u3[k * 2]; Bs[v4 + 1] = u3[k * 2 + 1]; Bs[v4 + 2] = L; Bs[v4 + 3] = f3[k]; let q = ca; if (fn) q = rgb(c(x, y, z)); const e = cb || q, ao = aoh ? Math.round(255 * (0.42 + 0.58 * clamp((wy - this.y0) / aoh, 0, 1) ** 0.7)) : 255;
        for (let j = 0; j < 3; j++) { Ba[v4 + j] = q[j]; Bb[v4 + j] = e[j]; Bm[v4 + j] = mt[j]; } Ba[v4 + 3] = ao; Bb[v4 + 3] = 255; Bm[v4 + 3] = mt[3];
      }
    }
    g.dispose(); return this;
  }
  old(g, pick) {   // 前の作り方（頂点の色）の形を、色ごとに質感を決めて入れる。三角形ごとに 1 色
    const n = g.index ? g.toNonIndexed() : g, P = n.attributes.position.array, N = n.attributes.normal.array, C = n.attributes.color.array, by = new Map(), hx = new Map();
    for (let t = 0; t < P.length; t += 9) { const r = (C[t] + C[t + 3] + C[t + 6]) / 3, gg = (C[t + 1] + C[t + 4] + C[t + 7]) / 3, b = (C[t + 2] + C[t + 5] + C[t + 8]) / 3, key = r * 7.31 + gg * 3.17 + b; let h = hx.get(key); if (h == null) { _c.setRGB(r, gg, b); hx.set(key, h = _c.getHex()); } let B = by.get(h); if (!B) by.set(h, B = [[], []]); const p = B[0], q = B[1]; for (let k = 0; k < 9; k++) { p.push(P[t + k]); q.push(N[t + k]); } }
    for (const [h, [p, q]] of by) { const e = new THREE.BufferGeometry(); e.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); e.setAttribute("normal", new THREE.Float32BufferAttribute(q, 3)); const [s, o] = pick(h); this.add(e, s, o && o.c != null ? o.c : h, o || {}); } return this;
  }
  inst(fn, list, o = {}) {   // 同じ物をたくさん置く: fn(K) で 1 つ作り、list = [[x, y, z, ry, 大きさ, 色]…]
    const K = new Kit(this.sf); K.sec = 1; K.y0 = -1e9; fn(K); let B = null; for (const b of K.bins.values()) { if (!B) B = b; else { room(B, b.n); for (const k in BK) B[k].set(b[k].subarray(0, b.n * BK[k][1]), B.n * BK[k][1]); B.n += b.n; } }
    (this.insts || (this.insts = [])).push([weld(B), list, o]); return this;
  }
  build(group, mat, o = {}) {
    let tri = 0;
    for (const [k, B] of this.bins) { const G = weld(B), m = new THREE.Mesh(G, mat), far = k.startsWith("far"), out = far || k.startsWith("out"); tri += G.index.count / 3; m.castShadow = m.receiveShadow = !out; m.renderOrder = far ? 3 : out ? 2 : 1; m.matrixAutoUpdate = false; group.add(m); }   // 近い物から描く（かくれる所をぬらない）
    for (const [G, list, q] of this.insts || []) {
      const out = q.far || list.every(e => Math.hypot(e[0], e[2]) > this.out);
      const S = q.sec || 6, by = Array.from({ length: S }, () => []); for (const e of list) by[Math.min(S - 1, Math.floor((Math.atan2(e[2], e[0]) + PI) / TAU * S))].push(e);
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), col = list.some(e => e[5] != null);
      for (const L of by) { if (!L.length) continue; const im = new THREE.InstancedMesh(G, mat, L.length); L.forEach((e, i) => { const s = e[4] ?? 1; M.compose(_p.set(e[0], e[1], e[2]), Q.setFromEuler(E.set(0, e[3] || 0, 0)), Array.isArray(s) ? _nn.set(...s) : _nn.set(s, s, s)); im.setMatrixAt(i, M); if (col) im.setColorAt(i, _c.set(e[5] ?? 0xffffff)); }); im.castShadow = im.receiveShadow = !out; im.renderOrder = out ? 2 : 1; im.computeBoundingSphere(); im.matrixAutoUpdate = false; group.add(im); tri += G.index.count / 3 * L.length; }
    }
    this.bins.clear(); return tri;
  }
}
// ---------- 形 ----------
export function rbox(w, h, d, r = 0.06, s = 1) {   // 角の丸い箱（ごく小さい丸みは、ただの箱にする）
  if (r < 0.045) return new THREE.BoxGeometry(w, h, d);
  const N = 2 * s + 1, g = new THREE.BoxGeometry(1, 1, 1, N, N, N), p = g.attributes.position.array, q = g.attributes.normal.array, H = [w / 2, h / 2, d / 2]; r = Math.min(r, H[0], H[1], H[2]);
  for (let i = 0; i < p.length; i += 3) { let l = 0; const v = [0, 0, 0], e = [0, 0, 0]; for (let k = 0; k < 3; k++) { const j = Math.round((p[i + k] + 0.5) * N), c = j <= s ? -H[k] + r * j / s : H[k] - r * (N - j) / s; e[k] = clamp(c, -(H[k] - r), H[k] - r); v[k] = c - e[k]; l += v[k] * v[k]; } l = Math.sqrt(l) || 1; for (let k = 0; k < 3; k++) { q[i + k] = v[k] / l; p[i + k] = e[k] + v[k] / l * r; } }
  return g;
}
let LOD = 1; export const setLOD = k => { LOD = k; }; const sg = (n, m) => LOD === 1 || n <= m ? n : Math.max(m, Math.round(n * LOD));   // 丸い物の面の数。スマホでは減らす
export const V2 = (x, y) => new THREE.Vector2(x, y), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const cyl = (a, b, h, seg = 24, hs = 1, open = false) => new THREE.CylinderGeometry(a, b, h, sg(seg, 8), hs, open);
export const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(p => V2(p[0], p[1])), sg(seg, 14));
export const sph = (r, a = 24, b = 16) => new THREE.SphereGeometry(r, sg(a, 7), sg(b, 5));
export const dome = (r, a = 32, b = 12) => new THREE.SphereGeometry(r, sg(a, 10), sg(b, 4), 0, TAU, 0, PI / 2);
export const torus = (R, r, a = 12, b = 48, arc = TAU) => new THREE.TorusGeometry(R, r, sg(a, 6), sg(b, 16), arc);
export const ring = (R, r, b = 96, a = 10) => torus(R, r, a, b).rotateX(PI / 2);
export const cone = (r, h, seg = 24, hs = 1) => new THREE.ConeGeometry(r, h, sg(seg, 8), hs);
export const tube = (pts, r, seg = 40, rs = 10, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V3(...p)), closed), sg(seg, 12), r, sg(rs, 5), closed);
export function rod(a, b, r, seg = 8) { const A = V3(...a), B = V3(...b), g = new THREE.CylinderGeometry(r, r, Math.max(0.01, A.distanceTo(B)), seg, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), B.clone().sub(A).normalize())); return g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); }
export function ext(pts, d, bv = 0, cs = 8) { const s = Array.isArray(pts) ? new THREE.Shape(pts.map(p => V2(p[0], p[1]))) : pts; return new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, d - 2 * bv), bevelEnabled: bv > 0, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 2, curveSegments: cs }).translate(0, 0, -(d - 2 * bv) / 2); }
export const roof = (w, h, d, t = 0.25) => ext([[-w / 2, 0], [0, h], [w / 2, 0], [w / 2 - t, 0], [0, h - t * 1.2], [-w / 2 + t, 0]], d);
export function star(r, d, n = 5, k = 0.45) { const p = []; for (let i = 0; i < n * 2; i++) { const a = i / n * PI + PI / 2, q = i % 2 ? r * k : r; p.push([Math.cos(a) * q, Math.sin(a) * q]); } return ext(p, d, Math.min(d * 0.3, r * 0.1), 1); }
export function height(nx, nz, w, d, f) {   // 地形（山・丘）
  const g = new THREE.PlaneGeometry(w, d, nx, nz).rotateX(-PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, f(p.getX(i), p.getZ(i))); g.computeVertexNormals(); return g;
}
export function jnoise(seed) { const h = (x, y) => { let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + seed; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }; const n = (x, y) => { const a = Math.floor(x), b = Math.floor(y); let u = x - a, v = y - b; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(h(a, b), h(a + 1, b), u), lerp(h(a, b + 1), h(a + 1, b + 1), u), v); }; return (x, y, o = 5) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * n(x, y); t += a; a *= 0.5; x = x * 2.03 + 5.1; y = y * 2.03 + 1.7; } return s / t; }; }
export function blob(r, k = 0.15, det = 3, seed = 1) {   // でこぼこした玉（茂み・岩・雲）
  if (LOD < 1 && det > 2) det--; const g = new THREE.IcosahedronGeometry(r, det), p = g.attributes.position.array, q = g.attributes.normal.array, s = seed * 1.7;
  const f = (x, y, z) => 1 + k * (Math.sin(x * 2.1 + s) * Math.cos(z * 1.9 - y * 1.3 + s) + 0.55 * Math.sin(y * 3.7 + x * 2.9 + s * 2) + 0.35 * Math.cos(z * 5.3 - x * 4.1 + s));
  for (let i = 0; i < p.length; i += 3) { const x = p[i] / r, y = p[i + 1] / r, z = p[i + 2] / r, e = 0.02, m = f(x, y, z); let gx = (f(x + e, y, z) - m) / e, gy = (f(x, y + e, z) - m) / e, gz = (f(x, y, z + e) - m) / e; const d = gx * x + gy * y + gz * z; gx -= d * x; gy -= d * y; gz -= d * z; let a = x * m - gx, b = y * m - gy, c = z * m - gz; const l = Math.hypot(a, b, c); q[i] = a / l; q[i + 1] = b / l; q[i + 2] = c / l; p[i] = x * r * m; p[i + 1] = y * r * m; p[i + 2] = z * r * m; }
  return g;
}
// ---------- 水 ----------
export function waterMat(o, sf) {   // deep / shallow の色、foam: 岸の泡、w(x, z) = 岸までの近さ（頂点の値 wd: 0 = 岸、1 = 沖）
  const ck = "water" + (o.amp ?? "") + (o.a0 ?? "") + (o.a1 ?? "") + (o.far || 0); if (sf && sf.cache[ck]) return sf.cache[ck];
  const U = { uTime: { value: 0 }, uDeep: { value: new THREE.Color(o.deep) }, uShal: { value: new THREE.Color(o.shallow) } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.06, metalness: 0, transparent: true, depthWrite: o.far ? true : false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); m.userData.U = U; m.userData.stage = 1;
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, { uNz: { value: nzTex() } });
    sh.vertexShader = "attribute float wd; varying float vWd; varying vec3 vWp;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vWd=wd; vWp=(modelMatrix*vec4(position,1.)).xyz;");
    sh.fragmentShader = "varying float vWd; varying vec3 vWp; uniform float uTime; uniform vec3 uDeep,uShal; float wK;\n" + NZL + `
float wn(vec2 p){ return nz(p); } float wh(vec2 p){ float t=uTime; return .5*wn(p*.35+t*vec2(.25,.17))+.28*wn(p*.8-t*vec2(.3,-.35))+.16*wn(p*1.9+t*vec2(-.6,.5))+.07*wn(p*4.3+t*vec2(.9,.7)); }\n` + sh.fragmentShader
      .replace("#include <map_fragment>", `vec2 P=vWp.xz; float ds=length(vViewPosition),lf=1./(1.+ds*.02); float h0=wh(P),hx=wh(P+vec2(.18,0.)),hz=wh(P+vec2(0.,.18)); vec2 gr=vec2(hx-h0,hz-h0)/.18*${(o.amp ?? 0.55).toFixed(2)}*lf; float dp=clamp(vWd,0.,1.);
        diffuseColor.rgb=mix(uShal,uDeep,smoothstep(0.,1.,dp)); float ca=pow(1.-abs(2.*wn(P*.7+gr*2.+uTime*.2)-1.),9.)+pow(1.-abs(2.*wn(P*.9-gr*2.-uTime*.23+9.)-1.),9.); diffuseColor.rgb+=ca*.20*(1.-dp)*lf;
        float sw=sin(uTime*.8)*.02, fo=smoothstep(.10+sw,.02+sw,vWd+.05*(wn(P*2.2+uTime*.4)-.5)); fo=max(fo,smoothstep(.012,.0,abs(vWd-.20-.05*sin(uTime*.5+P.x*.08)+.07*(wn(P*1.4)-.5)))*.6); fo*=.6+.4*wn(P*6.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96),clamp(fo,0.,1.)); wK=fo; diffuseColor.a=mix(${(o.a0 ?? 0.55).toFixed(2)},${(o.a1 ?? 0.95).toFixed(2)},smoothstep(0.,.6,dp)); diffuseColor.a=max(diffuseColor.a,fo);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.07,.7,clamp(wK,0.,1.));").replace("#include <normal_fragment_maps>", "normal=normalize((viewMatrix*vec4(-gr.x,1.,-gr.y,0.)).xyz);"); };
  m.customProgramCacheKey = () => ck; if (sf) { m.userData.keep = 1; sf.cache[ck] = m; } return m;
}
export function waterGeo(g, wd) { const p = g.attributes.position, a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = wd(p.getX(i), p.getZ(i)); g.setAttribute("wd", new THREE.BufferAttribute(a, 1)); return g; }
