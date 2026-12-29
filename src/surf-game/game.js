// Golden Hour, the surf game from The AI Surfer. One bot, one wave.
// It draws into `root` (its own corner of the page), and stop() leaves nothing running.
import * as THREE from 'three';

/** @param o { rider, best, muted, onMute, onScore, onLeave } */
export function surfGame(root, o){
const $ = id => root.getElementById(id);
const stage = $('surf-stage');
const off = new AbortController(), signal = off.signal;
const clamp = (x,a,b)=> x<a?a:x>b?b:x;
const lerp = (a,b,t)=> a+(b-a)*t;
const rnd = (a,b)=> a+Math.random()*(b-a);
const PI = Math.PI, TAU = PI*2;
function smooth(a,b,x){ let t=(x-a)/(b-a); t=t<0?0:t>1?1:t; return t*t*(3-2*t); }
function wrapPi(a){ a=(a+PI)%TAU; if(a<0)a+=TAU; return a-PI; }

/* ============================================================
   THE WAVE — one function, mirrored exactly in JS and GLSL.
   World is the wave's own frame: crest sits near z=0, the face
   falls away toward +z (shore), water streams through at FLOW.
   ============================================================ */
const WF=10.5, WB=16, H0=7.5, FLOW=9;
let T = 0;        // sim time
let XB = -40;     // x position of the breaking curl; everything behind it is whitewater
function waveH(x){ return H0*(1+0.15*Math.sin(0.031*x+0.27*T)+0.08*Math.sin(0.077*x-0.19*T+1.3)); }
function crestZ(x){ return 1.4*Math.sin(0.021*x+0.13*T)+0.6*Math.sin(0.05*x-0.2*T+2.0); }
function brokenAmt(x){ return 1-smooth(XB-7,XB+1,x); }
function height(x,z){
  const s = z-crestZ(x), Hc = waveH(x);
  let pu;
  if(s>=0){ const q=Math.min(s/WF,1); pu=0.5*(1+Math.cos(PI*Math.pow(q,0.72))); }
  else { const r=s/WB; pu=Math.exp(-r*r); }
  let h = Hc*pu;
  const b = brokenAmt(x);
  if(b>0.001){
    const sb=s-4.5, wb=sb>0?8:13, rb=sb/wb;
    const lump=0.5+0.12*Math.sin(x*0.7+T*3.1)*Math.sin(z*0.6-T*2.3)+0.08*Math.sin(x*1.9-T*4.0+z);
    h = lerp(h, Hc*lump*Math.exp(-rb*rb), b);
  }
  const back = smooth(-22,-48,s);
  if(back>0){ const c=0.5+0.5*Math.cos(TAU*(s+6*Math.sin(x*0.008))/58); h += back*2.6*c*c*c; }
  const zf = z+FLOW*T;
  h += 0.07*Math.sin(0.83*x+0.6*zf+0.9*T)*Math.sin(0.51*zf-0.37*x);
  h += 0.04*Math.sin(1.7*x-1.3*zf+1.7);
  return h;
}
const _g = {x:0,z:0};
function grad(x,z){ const e=0.2, h=height(x,z); _g.x=(height(x+e,z)-h)/e; _g.z=(height(x,z+e)-h)/e; return _g; }

const GLSL_COMMON = `
uniform float uTime; uniform float uXb; uniform vec3 uSun;
#define PI 3.14159265
const float WF=10.5; const float WB=16.0; const float H0=7.5; const float FLOW=9.0;
float ss(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.0,1.0); return t*t*(3.0-2.0*t); }
float waveH(float x){ return H0*(1.0+0.15*sin(0.031*x+0.27*uTime)+0.08*sin(0.077*x-0.19*uTime+1.3)); }
float crestZ(float x){ return 1.4*sin(0.021*x+0.13*uTime)+0.6*sin(0.05*x-0.2*uTime+2.0); }
float brokenAmt(float x){ return 1.0-ss(uXb-7.0,uXb+1.0,x); }
float height(vec2 p){
  float x=p.x, z=p.y;
  float s=z-crestZ(x), Hc=waveH(x), pu;
  if(s>=0.0){ float q=min(s/WF,1.0); pu=0.5*(1.0+cos(PI*pow(q,0.72))); }
  else { float r=s/WB; pu=exp(-r*r); }
  float h=Hc*pu;
  float b=brokenAmt(x);
  if(b>0.001){
    float sb=s-4.5; float wb=sb>0.0?8.0:13.0; float rb=sb/wb;
    float lump=0.5+0.12*sin(x*0.7+uTime*3.1)*sin(z*0.6-uTime*2.3)+0.08*sin(x*1.9-uTime*4.0+z);
    h=mix(h,Hc*lump*exp(-rb*rb),b);
  }
  float back=ss(-22.0,-48.0,s);
  float c=0.5+0.5*cos(2.0*PI*(s+6.0*sin(x*0.008))/58.0);
  h+=back*2.6*c*c*c;
  float zf=z+FLOW*uTime;
  h+=0.07*sin(0.83*x+0.6*zf+0.9*uTime)*sin(0.51*zf-0.37*x);
  h+=0.04*sin(1.7*x-1.3*zf+1.7);
  return h;
}`;
const GLSL_NOISE = `
float hash(vec2 p){ uvec2 q=uvec2(ivec2(floor(p)))*uvec2(1597334673u,3812015801u); uint n=(q.x^q.y)*1597334673u; return float(n)*(1.0/4294967295.0); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y); }
float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+vec2(17.1,9.2); a*=0.5; } return s; }`;
const GLSL_SKY = `
vec3 skyBase(vec3 d){
  float y=clamp(d.y,0.0,1.0);
  vec3 hor=vec3(1.0,0.46,0.16), mid=vec3(0.80,0.27,0.38), up=vec3(0.27,0.15,0.42), zen=vec3(0.05,0.06,0.20);
  vec3 c=mix(hor,mid,ss(0.0,0.17,y)); c=mix(c,up,ss(0.09,0.40,y)); c=mix(c,zen,ss(0.30,0.9,y));
  float az=dot(normalize(uSun.xz),normalize(d.xz+vec2(1e-5)))*0.5+0.5;
  c*=mix(0.40,1.0,az*az);
  c=mix(c,c.bgr*0.7+vec3(0.02,0.0,0.06),(1.0-az)*0.38);
  float sd=max(dot(d,uSun),0.0);
  c+=vec3(1.0,0.40,0.10)*pow(sd,5.0)*0.55;
  c+=vec3(1.0,0.70,0.36)*pow(sd,50.0)*0.9;
  return c;
}`;

/* ============================================================  RENDERER  */
const canvas = $('c');
let renderer;
renderer = new THREE.WebGLRenderer({canvas, antialias:false, powerPreference:'high-performance'});
const HDR = renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.25, 14000);
const SUN = new THREE.Vector3(0.78,0.10,-0.62).normalize();
const U = { uTime:{value:0}, uXb:{value:XB}, uSun:{value:SUN} };

/* ---------- sky ---------- */
const sky = new THREE.Mesh(new THREE.SphereGeometry(6000,48,24), new THREE.ShaderMaterial({
  side:THREE.BackSide, depthWrite:false, depthTest:false, uniforms:{uTime:U.uTime,uXb:U.uXb,uSun:U.uSun},
  vertexShader:`varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: GLSL_COMMON+GLSL_NOISE+GLSL_SKY+`
  varying vec3 vD;
  void main(){
    vec3 d=normalize(vD);
    vec3 col=skyBase(d);
    float sd=max(dot(d,uSun),0.0);
    float az=dot(normalize(uSun.xz),normalize(d.xz+vec2(1e-5)))*0.5+0.5;
    if(d.y>0.0){
      // stars up high, away from the sun
      vec2 sp=d.xz/(d.y+0.4)*90.0; float st=hash(sp);
      col+=vec3(0.9,0.85,1.0)*step(0.9975,st)*ss(0.25,0.7,d.y)*(1.0-az)*1.6;
      // two cloud decks, lit from underneath by the low sun
      vec2 cp=d.xz/(d.y+0.10);
      float n=fbm(cp*0.55+vec2(uTime*0.006,3.0));
      float n2=fbm(cp*1.7+vec2(-uTime*0.01,11.0));
      float dens=ss(0.47,0.80,n*0.72+n2*0.28)*ss(0.012,0.11,d.y);
      float edge=1.0-ss(0.5,0.85,n);
      vec3 lit=vec3(1.25,0.56,0.26), shade=vec3(0.30,0.13,0.30);
      vec3 cc=mix(shade,lit,clamp(pow(sd,1.6)*0.55+az*az*0.45+edge*0.25,0.0,1.0));
      cc=mix(cc,cc.bgr*0.5+vec3(0.08,0.03,0.12),(1.0-az)*0.5);
      col=mix(col,cc,dens*0.88);
      // high streaks
      float hi=ss(0.55,0.8,fbm(cp*vec2(0.25,1.1)+40.0))*ss(0.1,0.35,d.y)*0.35;
      col=mix(col,vec3(1.0,0.5,0.45)*mix(0.45,1.0,az),hi);
    }
    // the sun: a fat hot disc with a soft rim
    col+=vec3(1.0,0.80,0.50)*ss(0.99865,0.99905,sd)*10.0;
    col+=vec3(1.0,0.55,0.25)*ss(0.9955,0.9990,sd)*0.9;
    gl_FragColor=vec4(col,1.0);
  }`}));
sky.frustumCulled=false; sky.renderOrder=-10; scene.add(sky);

/* ---------- distant islands ---------- */
const islands = new THREE.Group(); scene.add(islands);
(function(){
  const mat = new THREE.MeshBasicMaterial({color:new THREE.Color().setRGB(0.13,0.05,0.10)});
  const defs=[[0.30,330,120],[0.47,210,70],[0.95,420,150],[1.22,160,60],[-0.35,300,95],[1.75,520,130]];
  for(const [ang,r,h] of defs){
    const g=new THREE.ConeGeometry(r,h,26,5); const p=g.attributes.position;
    for(let i=0;i<p.count;i++){ const y=p.getY(i); const k=1+0.35*Math.sin(p.getX(i)*0.03+ang*9)*Math.cos(p.getZ(i)*0.027);
      p.setX(i,p.getX(i)*k); p.setZ(i,p.getZ(i)*k*0.6); p.setY(i,y+(y<h*0.4?0:Math.sin(p.getX(i)*0.05)*h*0.12)); }
    const m=new THREE.Mesh(g,mat); const a=-ang; // angle from +x toward -z
    m.position.set(Math.cos(a)*3300, h*0.5-8, Math.sin(a)*3300); m.frustumCulled=false; islands.add(m);
  }
})();

/* ---------- birds ---------- */
const birds=[];
(function(){
  const mat=new THREE.MeshBasicMaterial({color:new THREE.Color().setRGB(0.10,0.04,0.09),side:THREE.DoubleSide});
  const wg=new THREE.BufferGeometry(); wg.setAttribute('position',new THREE.BufferAttribute(new Float32Array([0,0,-0.18, 0,0,0.22, 1.5,0,0.05]),3));
  for(let i=0;i<7;i++){ const b=new THREE.Group(); const l=new THREE.Mesh(wg,mat), r=new THREE.Mesh(wg,mat); r.scale.x=-1; b.add(l,r);
    b.userData={l,r,ph:Math.random()*9,ox:i*7-(i%2)*3,oz:-(i%3)*6-i*2,oy:(i%4)*1.4}; b.rotation.y=PI/2; scene.add(b); birds.push(b); }
})();

/* ---------- ocean ---------- */
function makeWaterGeo(nx,nz){
  const pos=new Float32Array((nx+1)*(nz+1)*3); let k=0;
  for(let j=0;j<=nz;j++){ const v=j/nz*2-1; const z=45*v+3400*Math.pow(v,5);
    for(let i=0;i<=nx;i++){ const u=i/nx*2-1; pos[k++]=140*u+3400*Math.pow(u,7); pos[k++]=0; pos[k++]=z; } }
  const idx=new Uint32Array(nx*nz*6); k=0;
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){ const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1; idx[k++]=a;idx[k++]=c;idx[k++]=b;idx[k++]=b;idx[k++]=c;idx[k++]=d; }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(pos,3)); g.setIndex(new THREE.BufferAttribute(idx,1)); return g;
}
const waterU = { uTime:U.uTime,uXb:U.uXb,uSun:U.uSun, uOffset:{value:new THREE.Vector2()}, uShadow:{value:new THREE.Vector4(0,0,0,1)} };
const water = new THREE.Mesh(makeWaterGeo(520,260), new THREE.ShaderMaterial({
  uniforms:waterU, side:THREE.DoubleSide,
  vertexShader: GLSL_COMMON+`
  uniform vec2 uOffset; varying vec2 vXZ; varying vec3 vW;
  void main(){
    vec2 xz=position.xz+uOffset;
    float d=length(xz-cameraPosition.xz);
    float h=height(xz)*(1.0-ss(280.0,700.0,d));
    vW=vec3(xz.x,h,xz.y); vXZ=xz;
    gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.0);
  }`,
  fragmentShader: GLSL_COMMON+GLSL_NOISE+GLSL_SKY+`
  uniform vec4 uShadow; varying vec2 vXZ; varying vec3 vW;
  void main(){
    vec2 p=vXZ; float e=0.15;
    float h0=height(p), hx=height(p+vec2(e,0.0)), hz=height(p+vec2(0.0,e));
    vec3 Ng=normalize(vec3(h0-hx,e,h0-hz));
    vec3 Vv=cameraPosition-vW; float dist=length(Vv); vec3 V=Vv/dist;
    vec2 fp=vec2(p.x,p.y+FLOW*uTime);
    float dfade=1.0/(1.0+dist*0.022);
    vec2 g=vec2(0.0);
    { vec2 q=fp*0.8+vec2(uTime*0.35,0.0); float n0=noise(q); g+=vec2(noise(q+vec2(0.4,0.0))-n0,noise(q+vec2(0.0,0.4))-n0)*1.5; }
    { vec2 q=fp*2.6-vec2(0.0,uTime*0.6); float n0=noise(q); g+=vec2(noise(q+vec2(0.4,0.0))-n0,noise(q+vec2(0.0,0.4))-n0)*0.75; }
    vec3 N=normalize(Ng+vec3(-g.x,0.0,-g.y)*(0.55*dfade+0.10));
    N=normalize(mix(N,vec3(0.0,1.0,0.0),ss(500.0,2400.0,dist)*0.9));
    float ndv=max(dot(N,V),0.0);
    float fres=0.03+0.97*pow(1.0-ndv,5.0);
    vec3 R=reflect(-V,N); R.y=abs(R.y)+0.015; R=normalize(R);
    vec3 refl=skyBase(R);
    float sd=max(dot(R,uSun),0.0);
    refl+=vec3(1.0,0.60,0.28)*(pow(sd,420.0)*14.0+pow(sd,36.0)*0.75);

    float s=p.y-crestZ(p.x), Hc=waveH(p.x);
    float hrel=clamp(h0/Hc,0.0,1.15);
    float b=brokenAmt(p.x);
    // water body: deep ink in the troughs, teal up the face
    vec3 deep=vec3(0.010,0.050,0.085), teal=vec3(0.015,0.20,0.24);
    vec3 body=mix(deep,teal,ss(0.0,0.9,hrel)*0.85+0.15*ndv);
    body*=0.65+0.55*max(dot(N,uSun),0.0);
    // sunlight glowing through the thin top of the wave
    float thin=ss(0.48,1.02,hrel)*ss(-3.0,0.5,s)*(1.0-b);
    float toward=pow(max(dot(-V,normalize(vec3(uSun.x,0.0,uSun.z))),0.0),2.0);
    body+=vec3(0.06,0.50,0.35)*thin*(0.26+0.80*toward)*(0.72+0.5*noise(fp*vec2(0.9,0.25)));
    body+=vec3(0.9,0.45,0.12)*thin*thin*toward*0.5;
    vec3 col=mix(body,refl,fres);

    // foam
    float fn=fbm(fp*0.55), fn2=fbm(fp*vec2(2.1,0.6)+3.0);
    float lipExt=1.0-ss(uXb+3.0,uXb+19.0,p.x);
    float foam=0.0;
    float crest=(1.0-ss(0.0,1.7,abs(s+0.4)))*(1.0-b);
    foam+=ss(0.42,0.72,crest*(0.45+fn2*1.1));
    foam+=ss(0.60,0.80,fbm(fp*vec2(1.5,0.2)))*0.30*ss(WF+7.0,2.0,s)*step(0.0,s)*(1.0-b);      // streaks drawn up the face
    float soup=b*ss(-17.0,-5.0,s)*(1.0-ss(13.0,30.0,s));
    foam+=ss(0.16,0.74,soup*(0.34+fn*1.15))*(0.86+0.14*fn2);
    float imp=lipExt*(1.0-b)*(1.0-ss(0.0,2.4,abs(s-7.3)))*ss(0.55,1.0,lipExt);
    foam+=ss(0.30,0.7,imp*(0.6+fn));
    foam+=ss(0.70,0.80,fn)*0.22*ss(0.0,1.0,dfade*6.0);
    foam+=ss(0.45,0.85,fn2)*(1.0-ss(0.0,2.2,abs(s-(WF+2.5))))*0.28*(1.0-b);                     // lace in the trough
    foam=clamp(foam,0.0,1.0);
    float fl=max(dot(Ng,uSun),0.0);
    vec3 foamCol=vec3(1.0,0.80,0.68)*(0.42+1.0*fl)+vec3(0.20,0.14,0.30);
    foamCol*=0.80+0.35*fn2;
    col=mix(col,foamCol,foam);
    // shade under the throwing lip, and the rider's shadow
    col*=1.0-0.38*lipExt*(1.0-b)*ss(9.5,6.5,s)*ss(0.3,2.0,s);
    col*=1.0-uShadow.z*(1.0-ss(uShadow.w*0.25,uShadow.w,length(p-uShadow.xy)));
    // haze into the horizon
    float fog=1.0-exp(-dist*dist*0.0000011);
    col=mix(col,skyBase(normalize(vec3(-V.x,0.02,-V.z))),clamp(fog,0.0,1.0));
    gl_FragColor=vec4(col,1.0);
  }`}));
water.frustumCulled=false; scene.add(water);

/* ---------- the throwing lip (the curl that chases you) ---------- */
const lip = new THREE.Mesh(new THREE.PlaneGeometry(1,1,110,30), new THREE.ShaderMaterial({
  uniforms:{uTime:U.uTime,uXb:U.uXb,uSun:U.uSun}, side:THREE.DoubleSide,
  vertexShader: GLSL_COMMON+`
  varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying float vExt; varying float vCol;
  vec3 lipPos(vec2 q,out float ext,out float col){
    float x=uXb-6.0+q.x*26.0;
    ext=1.0-ss(uXb+3.0,uXb+19.0,x);
    ext*=0.93+0.07*sin(x*1.3+uTime*2.7);
    col=ss(uXb-6.0,uXb+0.5,x);
    float cz=crestZ(x); float hc=height(vec2(x,cz));
    float Hc=waveH(x);
    float Rs=0.80*Hc*mix(0.30,1.0,col), Rv=0.47*Hc*mix(0.25,1.0,col);
    float a0=radians(125.0);
    float phi=a0-q.y*ext*radians(178.0);
    vec3 w=vec3(x, hc-sin(a0)*Rv+Rv*sin(phi)-0.05, cz-cos(a0)*Rs+Rs*cos(phi));
    w.y+=0.10*sin(x*2.3+q.y*9.0-uTime*5.0)*q.y*ext;
    w.z+=0.10*sin(x*1.7-uTime*3.0)*q.y*ext;
    return w;
  }
  void main(){
    vUv=uv; float e1,e2;
    vec3 w=lipPos(uv,vExt,vCol);
    vec3 wx=lipPos(uv+vec2(0.006,0.0),e1,e2), wy=lipPos(uv+vec2(0.0,0.012),e1,e2);
    vN=cross(wx-w,wy-w);
    vW=w;
    gl_Position=projectionMatrix*viewMatrix*vec4(w,1.0);
  }`,
  fragmentShader: GLSL_COMMON+GLSL_NOISE+GLSL_SKY+`
  varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying float vExt; varying float vCol;
  void main(){
    if(vExt<0.02||vCol<0.04) discard;
    float rag=noise(vec2(vW.x*2.2,uTime*2.5))*0.16+noise(vec2(vW.x*7.0,uTime*4.0))*0.07;
    if(vUv.y>0.985-rag) discard;
    vec3 V=normalize(cameraPosition-vW);
    vec3 N=normalize(vN+vec3(1e-5)); if(dot(N,V)<0.0) N=-N;
    float st=fbm(vec2(vW.x*1.1,vUv.y*vExt*7.0-uTime*2.2));
    float rib=fbm(vec2(vW.x*3.5,vUv.y*vExt*2.0-uTime*1.2));
    N=normalize(N+vec3(rib-0.5,0.0,0.0)*0.5);
    float ndv=max(dot(N,V),0.0);
    float toward=pow(max(dot(-V,uSun),0.0),2.0);
    vec3 col=mix(vec3(0.02,0.19,0.23),vec3(0.07,0.58,0.44),0.35+0.65*toward);
    col+=vec3(1.0,0.55,0.15)*pow(max(dot(-V,uSun),0.0),8.0)*0.9;
    col*=(0.75+0.4*ndv)*(0.72+0.55*rib);
    vec3 R=reflect(-V,N); R.y=abs(R.y);
    col=mix(col,skyBase(normalize(R)),0.06+0.55*pow(1.0-ndv,3.0));
    float edge=ss(0.80,0.985-rag,vUv.y);
    float foam=ss(0.56,0.80,st*0.85+edge*0.7)*(0.35+0.65*vUv.y)+(1.0-ss(0.0,0.07,vUv.y))*0.7+(1.0-ss(0.0,0.9,vCol));
    vec3 fc=vec3(1.0,0.82,0.70)*(0.5+0.9*max(dot(N,uSun),0.0)+0.5*toward)+vec3(0.18,0.13,0.28);
    col=mix(col,fc,clamp(foam,0.0,1.0));
    gl_FragColor=vec4(col,1.0);
  }`}));
lip.frustumCulled=false; scene.add(lip);

/* ---------- spray particles ---------- */
const PN = 4200;
const pPos=new Float32Array(PN*3), pDat=new Float32Array(PN*2), pVel=new Float32Array(PN*3), pLife=new Float32Array(PN), pMax=new Float32Array(PN), pSize=new Float32Array(PN), pGrav=new Float32Array(PN);
let pHead=0;
for(let i=0;i<PN;i++) pPos[i*3+1]=-999;
const pGeo=new THREE.BufferGeometry();
pGeo.setAttribute('position',new THREE.BufferAttribute(pPos,3).setUsage(THREE.DynamicDrawUsage));
pGeo.setAttribute('aDat',new THREE.BufferAttribute(pDat,2).setUsage(THREE.DynamicDrawUsage));
const pU={uPx:{value:600},uSun:U.uSun};
const points=new THREE.Points(pGeo,new THREE.ShaderMaterial({uniforms:pU,transparent:true,depthWrite:false,
  vertexShader:`attribute vec2 aDat; uniform float uPx; varying float vA; varying vec3 vP;
  void main(){ vec4 mv=viewMatrix*vec4(position,1.0); vA=aDat.y*smoothstep(0.6,3.5,-mv.z); vP=position;
    gl_PointSize=min(aDat.x*uPx/max(-mv.z,0.1),110.0); gl_Position=projectionMatrix*mv; }`,
  fragmentShader:`uniform vec3 uSun; varying float vA; varying vec3 vP;
  void main(){ float d=length(gl_PointCoord-0.5)*2.0; if(d>1.0) discard; float a=(1.0-d*d); a*=a*vA;
    vec3 V=normalize(cameraPosition-vP); float tw=pow(max(dot(-V,uSun),0.0),3.0);
    vec3 c=vec3(1.0,0.80,0.72)*0.95+vec3(1.4,0.75,0.25)*tw*0.9;
    gl_FragColor=vec4(c,a); }`}));
points.frustumCulled=false; points.renderOrder=5; scene.add(points);
function spawnP(x,y,z,vx,vy,vz,life,size,grav){
  const i=pHead; pHead=(pHead+1)%PN;
  pPos[i*3]=x;pPos[i*3+1]=y;pPos[i*3+2]=z; pVel[i*3]=vx;pVel[i*3+1]=vy;pVel[i*3+2]=vz;
  pLife[i]=life;pMax[i]=life;pSize[i]=size;pGrav[i]=grav===undefined?9:grav;
}
function updateParticles(dt){
  const dr=Math.exp(-dt*1.1);
  for(let i=0;i<PN;i++){
    if(pLife[i]<=0) continue;
    pLife[i]-=dt; const j=i*3;
    if(pLife[i]<=0){ pPos[j+1]=-999; pDat[i*2+1]=0; continue; }
    pVel[j+1]-=pGrav[i]*dt; pVel[j]*=dr; pVel[j+2]*=dr;
    pPos[j]+=pVel[j]*dt; pPos[j+1]+=pVel[j+1]*dt; pPos[j+2]+=pVel[j+2]*dt;
    const k=pLife[i]/pMax[i];
    pDat[i*2]=pSize[i]*(0.55+(1-k)*0.85);
    pDat[i*2+1]=Math.min(1,(1-k)*8)*k*Math.min(0.85,0.10/pSize[i]+0.13);
  }
  pGeo.attributes.position.needsUpdate=true; pGeo.attributes.aDat.needsUpdate=true;
}
function burst(n,x,y,z,spread,vx,vy,vz,vr,life,size){
  for(let i=0;i<n;i++) spawnP(x+rnd(-spread,spread),y+rnd(0,spread*0.5),z+rnd(-spread,spread),
    vx+rnd(-vr,vr),vy+rnd(-vr*0.3,vr),vz+rnd(-vr,vr),life*rnd(0.6,1.2),size*(Math.random()<0.25?rnd(0.8,1.6):rnd(0.15,0.5)));
}

/* ---------- the wake ribbon ---------- */
const TRN=90, trail=[];
const trPos=new Float32Array(TRN*2*3), trA=new Float32Array(TRN*2), trS=new Float32Array(TRN*2); for(let i=0;i<TRN;i++){trS[i*2]=-1;trS[i*2+1]=1;}
const trGeo=new THREE.BufferGeometry();
trGeo.setAttribute('position',new THREE.BufferAttribute(trPos,3).setUsage(THREE.DynamicDrawUsage));
trGeo.setAttribute('aA',new THREE.BufferAttribute(trA,1).setUsage(THREE.DynamicDrawUsage));
trGeo.setAttribute('aS',new THREE.BufferAttribute(trS,1));
(function(){ const idx=[]; for(let i=0;i<TRN-1;i++){ const a=i*2; idx.push(a,a+1,a+2,a+1,a+3,a+2); } trGeo.setIndex(idx); })();
const trailMesh=new THREE.Mesh(trGeo,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
  polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
  vertexShader:`attribute float aA; attribute float aS; varying float vA; varying float vS; varying vec3 vP; void main(){ vA=aA; vS=aS; vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }`,
  fragmentShader:GLSL_NOISE+`varying float vA; varying float vS; varying vec3 vP; void main(){ float e=1.0-vS*vS; float n=noise(vP.xz*2.5)*0.6+noise(vP.xz*7.0)*0.4;
    float a=vA*e*e*(0.55+0.45*n); gl_FragColor=vec4(vec3(1.0,0.84,0.74),a); }`}));
trailMesh.frustumCulled=false; trailMesh.renderOrder=3; scene.add(trailMesh);
function updateTrail(dt,emit,tx,tz){
  for(let i=trail.length-1;i>=0;i--){ const p=trail[i]; p.age+=dt; p.z-=FLOW*dt*0.8; if(p.age>1.7) trail.splice(i,1); }
  if(emit){
    const last=trail[trail.length-1];
    if(!last||Math.hypot(last.x-tx,last.z-tz)>0.3){ trail.push({x:tx,z:tz,age:0}); if(trail.length>TRN) trail.shift(); }
  } else if(trail.length && !trail[trail.length-1].cut){ trail[trail.length-1].cut=true; }
  const n=trail.length; let run=0;
  for(let i=0;i<n;i++){
    const p=trail[i], a=trail[Math.max(i-1,0)], b=trail[Math.min(i+1,n-1)];
    let dx=b.x-a.x, dz=b.z-a.z; const l=Math.hypot(dx,dz)||1; dx/=l; dz/=l;
    const w=0.20+p.age*0.45; const k=1-p.age/1.7;
    const x1=p.x-dz*w,z1=p.z+dx*w,x2=p.x+dz*w,z2=p.z-dx*w; const j=i*6;
    trPos[j]=x1;trPos[j+1]=height(x1,z1)+0.04;trPos[j+2]=z1; trPos[j+3]=x2;trPos[j+4]=height(x2,z2)+0.04;trPos[j+5]=z2;
    if(i===0||a.cut) run=0;
    let al=k*Math.sqrt(k)*0.5*Math.min(1,(n-1-i)*0.5+0.2)*Math.min(1,run*0.2); run++;
    if(p.cut||(i<n-1&&Math.hypot(b.x-p.x,b.z-p.z)>3)||(i>0&&a.cut)) al=0;
    trA[i*2]=al; trA[i*2+1]=al;
  }
  trGeo.setDrawRange(0,Math.max(0,(n-1)*6));
  trGeo.attributes.position.needsUpdate=true; trGeo.attributes.aA.needsUpdate=true;
}

/* ---------- lights + surfer ---------- */
const sunLight=new THREE.DirectionalLight(new THREE.Color().setRGB(1.0,0.62,0.34),3.0); sunLight.position.copy(SUN).multiplyScalar(50); scene.add(sunLight);
scene.add(new THREE.HemisphereLight(new THREE.Color().setRGB(0.85,0.45,0.60),new THREE.Color().setRGB(0.05,0.30,0.34),0.95));
const fill=new THREE.DirectionalLight(new THREE.Color().setRGB(1.0,0.60,0.62),0.75); fill.position.set(-0.5,0.5,0.9); scene.add(fill);

const boardG=new THREE.Group(), riderG=new THREE.Group(); scene.add(boardG,riderG);
boardG.add(o.rider.board); riderG.add(o.rider.body);
const _Y=new THREE.Vector3(0,1,0), _v1=new THREE.Vector3(), _v2=new THREE.Vector3(), _v3=new THREE.Vector3(), _v4=new THREE.Vector3();
const poseRider=o.rider.pose;

/* ---------- glowing sun orbs to collect ---------- */
const ON=36, orbs=[], oPos=new Float32Array(ON*3), oCol=new Float32Array(ON*3);
for(let i=0;i<ON;i++){ orbs.push({on:false,type:0,x:0,s:0,off:0}); oPos[i*3+1]=-999; }
const oGeo=new THREE.BufferGeometry();
oGeo.setAttribute('position',new THREE.BufferAttribute(oPos,3).setUsage(THREE.DynamicDrawUsage));
oGeo.setAttribute('aC',new THREE.BufferAttribute(oCol,3).setUsage(THREE.DynamicDrawUsage));
const orbPts=new THREE.Points(oGeo,new THREE.ShaderMaterial({uniforms:{uPx:pU.uPx,uTime:U.uTime},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec3 aC; uniform float uPx; uniform float uTime; varying vec3 vC; varying float vR;
  void main(){ vec4 mv=viewMatrix*vec4(position,1.0); vC=aC; vR=uTime*1.5+position.x;
    gl_PointSize=clamp(3.4*uPx/max(-mv.z,0.1),3.0,300.0); gl_Position=projectionMatrix*mv; }`,
  fragmentShader:`varying vec3 vC; varying float vR;
  void main(){ vec2 q=(gl_PointCoord-0.5)*2.0; float d=length(q); if(d>1.0) discard;
    float cs=cos(vR*0.3), sn=sin(vR*0.3); vec2 r=vec2(q.x*cs-q.y*sn,q.x*sn+q.y*cs);
    float core=1.0-smoothstep(0.16,0.26,d);
    float halo=pow(1.0-d,3.0)*0.55;
    float spark=(max(0.0,1.0-abs(r.x)*16.0)+max(0.0,1.0-abs(r.y)*16.0))*(1.0-d)*(0.55+0.25*sin(vR*4.0));
    gl_FragColor=vec4(vC*(core*1.6+halo+spark)+vec3(core*1.2),1.0); }`}));
orbPts.frustumCulled=false; orbPts.renderOrder=6; scene.add(orbPts);
let nextOrbX=90;
function spawnOrbs(){
  const X=nextOrbX; nextOrbX+=rnd(48,82);
  const free=orbs.filter(o=>!o.on); if(free.length<7) return;
  const air=Math.random()<0.42, ph=rnd(0,6), n=air?4:6;
  for(let i=0;i<n;i++){ const d=free[i]; d.on=true; d.type=air?1:0;
    if(air){ d.x=X+i*4.2; d.s=1.4+i*0.45; d.off=[2.2,3.8,4.4,3.4][i]; }
    else { d.x=X+i*4.4; d.s=5.3+3.0*Math.sin(i*0.75+ph); d.off=1.0; } }
}

/* ============================================================  POST FX (bloom + grade)  */
const fsCam=new THREE.OrthographicCamera(-1,1,1,-1,0,1), fsScene=new THREE.Scene();
const fsQuad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),null); fsQuad.frustumCulled=false; fsScene.add(fsQuad);
const FSV=`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }`;
const brightMat=new THREE.ShaderMaterial({uniforms:{t:{value:null},uTh:{value:HDR?1.0:0.82}},vertexShader:FSV,depthTest:false,depthWrite:false,
  fragmentShader:`uniform sampler2D t; uniform float uTh; varying vec2 vUv; void main(){ vec3 c=texture2D(t,vUv).rgb; float l=max(c.r,max(c.g,c.b));
    c*=max(l-uTh,0.0)/max(l,1e-4); gl_FragColor=vec4(min(c,vec3(12.0)),1.0); }`});
const blurMat=new THREE.ShaderMaterial({uniforms:{t:{value:null},uD:{value:new THREE.Vector2()}},vertexShader:FSV,depthTest:false,depthWrite:false,
  fragmentShader:`uniform sampler2D t; uniform vec2 uD; varying vec2 vUv; void main(){
    vec3 c=texture2D(t,vUv).rgb*0.227;
    c+=(texture2D(t,vUv+uD*1.385).rgb+texture2D(t,vUv-uD*1.385).rgb)*0.316;
    c+=(texture2D(t,vUv+uD*3.231).rgb+texture2D(t,vUv-uD*3.231).rgb)*0.0703;
    gl_FragColor=vec4(c,1.0); }`});
const compMat=new THREE.ShaderMaterial({uniforms:{t:{value:null},b1:{value:null},b2:{value:null},uTime:U.uTime,uFlash:{value:0},uHdr:{value:HDR?1:0}},vertexShader:FSV,depthTest:false,depthWrite:false,
  fragmentShader:`uniform sampler2D t,b1,b2; uniform float uTime,uFlash,uHdr; varying vec2 vUv;
  void main(){
    vec2 uv=vUv; vec2 cc=uv-0.5;
    vec3 c=texture2D(t,uv).rgb;
    vec3 bl=texture2D(b1,uv).rgb*0.34+texture2D(b2,uv).rgb*0.42;
    c+=bl*mix(1.6,1.0,uHdr);
    c*=1.06+uFlash;
    c=(c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14);
    c=mix(c,c*c*(3.0-2.0*c),0.25);
    float v=length(cc*vec2(1.1,1.0)); c*=mix(1.0,0.50,smoothstep(0.38,0.95,v));
    c=pow(clamp(c,0.0,1.0),vec3(1.0/2.2));
    float n=fract(sin(dot(uv*vec2(1920.0,1080.0)+uTime*61.0,vec2(12.9898,78.233)))*43758.5453);
    c+=(n-0.5)*0.018;
    gl_FragColor=vec4(c,1.0);
  }`});
let rtScene,rtA1,rtA2,rtB1,rtB2, pixelRatio=Math.min(window.devicePixelRatio||1,1.75);
function mkRT(w,h,ms){ return new THREE.WebGLRenderTarget(w,h,{type:HDR?THREE.HalfFloatType:THREE.UnsignedByteType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,
  depthBuffer:!!ms,samples:ms?4:0}); }
function resize(){
  const w=Math.max(2,stage.clientWidth),h=Math.max(2,stage.clientHeight);
  renderer.setPixelRatio(1); renderer.setSize(w,h,false);
  const W=Math.max(2,Math.round(w*pixelRatio)),H=Math.max(2,Math.round(h*pixelRatio));
  canvas.width=W; canvas.height=H; renderer.setViewport(0,0,W,H);
  [rtScene,rtA1,rtA2,rtB1,rtB2].forEach(r=>r&&r.dispose());
  rtScene=mkRT(W,H,true); rtA1=mkRT(W>>1,H>>1); rtA2=mkRT(W>>1,H>>1); rtB1=mkRT(W>>3,H>>3); rtB2=mkRT(W>>3,H>>3);
  camera.aspect=w/h; camera.updateProjectionMatrix();
}
const watch=new ResizeObserver(()=>resize()); watch.observe(stage); resize();
function pass(mat,target){ fsQuad.material=mat; renderer.setRenderTarget(target); renderer.render(fsScene,fsCam); }
function renderFrame(){
  pU.uPx.value=rtScene.height/(2*Math.tan(camera.fov*PI/360));
  renderer.setRenderTarget(rtScene); renderer.render(scene,camera);
  brightMat.uniforms.t.value=rtScene.texture; pass(brightMat,rtA1);
  blurMat.uniforms.t.value=rtA1.texture; blurMat.uniforms.uD.value.set(1/rtA1.width,0); pass(blurMat,rtA2);
  blurMat.uniforms.t.value=rtA2.texture; blurMat.uniforms.uD.value.set(0,1/rtA1.height); pass(blurMat,rtA1);
  blurMat.uniforms.t.value=rtA1.texture; blurMat.uniforms.uD.value.set(1/rtB1.width,0); pass(blurMat,rtB2);
  blurMat.uniforms.t.value=rtB2.texture; blurMat.uniforms.uD.value.set(0,1/rtB1.height); pass(blurMat,rtB1);
  blurMat.uniforms.t.value=rtB1.texture; blurMat.uniforms.uD.value.set(1.6/rtB1.width,0); pass(blurMat,rtB2);
  blurMat.uniforms.t.value=rtB2.texture; blurMat.uniforms.uD.value.set(0,1.6/rtB1.height); pass(blurMat,rtB1);
  compMat.uniforms.t.value=rtScene.texture; compMat.uniforms.b1.value=rtA1.texture; compMat.uniforms.b2.value=rtB1.texture;
  pass(compMat,null);
}

/* ============================================================  AUDIO (all synthesised)  */
const A={ctx:null,muted:!!o.muted,beat8:0};
// Sound on or off (M, or the speaker button), remembered on this computer.
function setMuted(m){
  A.muted=!!m; if(A.master) A.master.gain.value=A.muted?0:0.9;
  o.onMute(A.muted);
  const b=$('muteBtn'); if(b){ b.textContent=A.muted?'🔇':'🔊'; b.setAttribute('aria-label',A.muted?'Sound is off. Turn sound on':'Sound is on. Turn sound off'); b.setAttribute('aria-pressed',A.muted?'true':'false'); }
  const h=$('mute'); if(h) h.firstChild.nodeValue=A.muted?'M · SOUND OFF   P · PAUSE   R · RESTART':'M · SOUND   P · PAUSE   R · RESTART';
}
function audioInit(){
  if(A.ctx){ if(A.ctx.state==='suspended') A.ctx.resume().catch(()=>{}); return; }
  const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
  try{
    const ctx=A.ctx=new AC();
    A.master=ctx.createGain(); A.master.gain.value=A.muted?0:0.9; A.master.connect(ctx.destination);
    const len=ctx.sampleRate*2, buf=ctx.createBuffer(1,len,ctx.sampleRate), d=buf.getChannelData(0);
    for(let i=0;i<len;i++) d[i]=Math.random()*2-1;
    A.noise=buf;
    const loop=(type,f,q,g)=>{ const s=ctx.createBufferSource(); s.buffer=buf; s.loop=true; const fl=ctx.createBiquadFilter(); fl.type=type; fl.frequency.value=f; fl.Q.value=q;
      const gn=ctx.createGain(); gn.gain.value=g; s.connect(fl); fl.connect(gn); gn.connect(A.master); s.start(); return {f:fl,g:gn}; };
    A.ocean=loop('lowpass',380,0.3,0.20); A.rush=loop('bandpass',2400,0.5,0.0); A.wind=loop('bandpass',700,1.2,0.0); A.roar=loop('lowpass',160,0.7,0.0);
    A.mus=ctx.createGain(); A.mus.gain.value=0.55; A.mus.connect(A.master);
    const dl=ctx.createDelay(1); dl.delayTime.value=0.489; const fb=ctx.createGain(); fb.gain.value=0.36; A.send=ctx.createGain(); A.send.gain.value=0.5;
    A.send.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(A.mus);
    A.nextBeat=ctx.currentTime+0.3; A.beat=0; A.beat8=setInterval(musicTick,110);
  }catch(e){ A.ctx=null; }
}
function tone(f,t0,dur,type,vol,f2,dest){ const c=A.ctx; if(!c) return; const o=c.createOscillator(), g=c.createGain(); o.type=type||'sine';
  o.frequency.setValueAtTime(f,t0); if(f2) o.frequency.exponentialRampToValueAtTime(f2,t0+dur);
  g.gain.setValueAtTime(0.0001,t0); g.gain.exponentialRampToValueAtTime(vol,t0+0.012); g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
  o.connect(g); g.connect(dest||A.master); o.start(t0); o.stop(t0+dur+0.05); return g; }
function nz(t0,dur,type,f,f2,vol,q){ const c=A.ctx; if(!c) return; const s=c.createBufferSource(); s.buffer=A.noise; s.loop=true; const fl=c.createBiquadFilter(); fl.type=type; fl.Q.value=q||0.7;
  fl.frequency.setValueAtTime(f,t0); if(f2) fl.frequency.exponentialRampToValueAtTime(f2,t0+dur); const g=c.createGain();
  g.gain.setValueAtTime(0.0001,t0); g.gain.exponentialRampToValueAtTime(vol,t0+0.02); g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
  s.connect(fl); fl.connect(g); g.connect(A.master); s.start(t0,Math.random()); s.stop(t0+dur+0.05); }
const PENTA=[523.25,587.33,659.25,783.99,880,1046.5,1174.66,1318.5,1568,1760,2093];
function sfx(name,k){
  const c=A.ctx; if(!c) return; const t=c.currentTime; k=k||0;
  if(name==='pump'){ nz(t,0.2,'bandpass',700,2600,0.16); tone(170,t,0.16,'sine',0.14,330); }
  else if(name==='launch'){ nz(t,0.55,'bandpass',500,3400,0.22); tone(260,t,0.4,'triangle',0.10,880); }
  else if(name==='boost'){ nz(t,0.7,'bandpass',600,5000,0.28); tone(220,t,0.5,'sawtooth',0.06,1320); tone(330,t,0.5,'triangle',0.10,1760); }
  else if(name==='land'){ nz(t,0.35,'lowpass',900,150,0.45); const i=Math.min(k,7); for(let n=0;n<3;n++){ tone(PENTA[i+n],t+0.05+n*0.07,0.5,'triangle',0.13); tone(PENTA[i+n]*2,t+0.05+n*0.07,0.3,'sine',0.04,null,A.send); } }
  else if(name==='perfect'){ for(let n=0;n<5;n++) tone(PENTA[5+n],t+0.26+n*0.045,0.45,'sine',0.07,null,A.send); }
  else if(name==='thud'){ nz(t,0.3,'lowpass',700,120,0.4); }
  else if(name==='wipe'){ nz(t,1.3,'lowpass',2600,160,0.7); tone(220,t,0.7,'sawtooth',0.12,45); tone(110,t,0.9,'sine',0.3,35); }
  else if(name==='orb'){ tone(880*Math.pow(1.122,Math.min(k,8)),t,0.3,'sine',0.14); tone(1760*Math.pow(1.122,Math.min(k,8)),t+0.04,0.35,'triangle',0.06,null,A.send); }
  else if(name==='slash'){ nz(t,0.45,'highpass',2500,5000,0.26); tone(660,t,0.2,'triangle',0.08,990); }
  else if(name==='lost'){ tone(440,t,0.3,'triangle',0.10,220); }
  else if(name==='start'){ [0,2,4,5].forEach((n,i)=>tone(PENTA[n],t+i*0.08,0.5,'triangle',0.12)); nz(t,0.8,'bandpass',400,2000,0.15); }
  else if(name==='barrel'){ tone(196,t,1.0,'sine',0.14,392); }
}
const CH=[[174.61,220,261.63,329.63],[130.81,196,246.94,329.63],[110,196,261.63,329.63],[98,146.83,246.94,293.66]];
const ARP=[0,2,3,2,1,3,2,3];
function musicTick(){
  const c=A.ctx; if(!c||c.state!=='running') return; const d8=0.326;
  if(A.nextBeat<c.currentTime-1) A.nextBeat=c.currentTime+0.1;
  while(A.nextBeat<c.currentTime+0.35){
    const t=A.nextBeat, b=A.beat, ch=CH[Math.floor(b/16)%4];
    if(b%16===0){ for(const f of ch) for(const det of [-7,7]){ const o=c.createOscillator(), fl=c.createBiquadFilter(), g=c.createGain(); o.type='sawtooth'; o.frequency.value=f; o.detune.value=det;
        fl.type='lowpass'; fl.frequency.value=620; g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(0.022,t+1.2); g.gain.setValueAtTime(0.022,t+d8*13); g.gain.linearRampToValueAtTime(0.0001,t+d8*16.6);
        o.connect(fl); fl.connect(g); g.connect(A.mus); o.start(t); o.stop(t+d8*17); } }
    if(b%8===0) tone(ch[0]/2,t,d8*6,'sine',0.16,null,A.mus);
    if(b%2===0||b%8===7){ const f=ch[ARP[b%8]]*2; tone(f,t,0.32,'triangle',0.05,null,A.mus); tone(f,t,0.3,'triangle',0.035,null,A.send); }
    A.beat++; A.nextBeat+=d8;
  }
}

/* ============================================================  GAME STATE  */
const GA=21;           // gravity in the air
const TH_LAND=0.45;    // heading you land with: angled down the face
const COMBO_TIME=7.5;
let state='menu', paused=false, runT=0, overT=0, timeScale=1, shake=0, flash=0;
let score=0, shown=0, combo=0, comboT=0, best=o.best||0;
let stats={trick:0,combo:1,air:0,dist:0};
let barrelT=0, inBarrel=false, hintT=0, orbChain=0, orbChainT=0, x0=0;
const S={x:0,z:5,y:0,yv:0,th:0.3,om:0,v:14,air:false,vx:0,vy:0,vz:0,spin:0,flip:0,yaw0:0,pitch0:0,tAir:1,airT:0,y0:0,maxH:0,grabT:0,grabbing:0,
  boostT:0,pumpCd:0,crouch:0.35,kick:0,bank:0,yawOff:0,slashArm:0,vLaunch:0,armsUp:0,boosted:false,lastSteer:0};
const Wp={rp:new THREE.Vector3(),rv:new THREE.Vector3(),bp:new THREE.Vector3(),bv:new THREE.Vector3(),ra:new THREE.Vector3(1,0,0),rspin:0,bspin:0,sunk:false,t:0};
const key={left:false,right:false,up:false,down:false,space:false}, latch={left:false,right:false,up:false,down:false,space:false};
const inp=k=>key[k]&&!latch[k];
$('best').textContent='BEST '+best.toLocaleString();

function popup(t,s,cls){
  const el=document.createElement('div'); el.className='pop '+(cls||''); el.innerHTML='<div class="t">'+t+'</div>'+(s?'<div class="s">'+s+'</div>':'');
  const box=$('popups'); box.prepend(el); while(box.children.length>3) box.lastChild.remove();
  setTimeout(()=>el.remove(),1900);
}
let scoreFrac=0;
function addScore(n){ scoreFrac+=n; const w=Math.floor(scoreFrac); score+=w; scoreFrac-=w; }
function bumpCombo(){ combo=Math.min(combo+1,9); comboT=COMBO_TIME; stats.combo=Math.max(stats.combo,combo+1);
  const cb=$('comboBox'); cb.classList.remove('bump'); void cb.offsetWidth; cb.classList.add('bump'); }
const mult=()=>combo+1;

function resetRun(){
  T=T%600; S.x=0; XB=-34; x0=0;
  const cz=crestZ(0); S.z=cz+2.2; S.th=0.75; S.om=0; S.v=11; S.air=false; S.spin=0; S.flip=0; S.yawOff=0; S.bank=0; S.boostT=0; S.pumpCd=0; S.kick=1; S.slashArm=0; S.grabbing=0; S.armsUp=0;
  S.y=S.yv=height(S.x,S.z);
  score=0; scoreFrac=0; shown=0; combo=0; comboT=0; runT=0; barrelT=0; inBarrel=false; orbChain=0; stats={trick:0,combo:1,air:0,dist:0};
  trail.length=0; orbs.forEach(o=>{o.on=false;}); nextOrbX=70;
  riderG.visible=true; timeScale=1; shake=0;
  for(const k in latch) latch[k]=key[k];
}
// A best ride counts even if you leave or start again before the wave is over.
function keepBest(){ if(score<=best) return false; best=score; o.onScore(best); $('best').textContent='BEST '+best.toLocaleString(); return true; }
function startRun(){
  if(state==='play') keepBest();
  stage.focus({preventScroll:true});
  $('touch').style.visibility='';   // the phone buttons show only while surfing (they'd cover the menu and score buttons)
  audioInit(); resetRun(); state='play'; hintT=0;
  $('menu').classList.add('hidden'); $('over').classList.add('hidden'); $('hud').classList.remove('off'); $('hint').classList.remove('off');
  $('popups').innerHTML=''; sfx('start'); popup('DROP IN!','carve up the face and launch','aqua');
}
function pump(){
  if(S.pumpCd>0) return; S.pumpCd=0.36;
  S.v+=3.6*(1-S.v/42); S.kick=1; sfx('pump');
  const s=S.z-crestZ(S.x);
  if(s<5.2&&Math.sin(S.th)<-0.15) S.boostT=0.9;
  const c=Math.cos(S.th), sn=Math.sin(S.th);
  burst(14,S.x-c*0.9,S.y+0.1,S.z-sn*0.9,0.3,-c*3,2.5,-sn*3,2.2,0.6,0.45);
}
function launch(){
  const sinUp=Math.max(0,-Math.sin(S.th));
  let vy=2.6+0.62*S.v*sinUp;
  S.boosted=(S.boostT>0||key.space)&&sinUp>0.25;
  if(S.boosted) vy=vy*1.3+2.6;
  vy=Math.min(vy,21.5);
  S.vLaunch=S.v; S.vx=Math.max(S.v*Math.cos(S.th),0.62*S.v);
  let Tg=2*vy/GA, zL=S.z;
  for(let i=0;i<3;i++){ const xl=S.x+S.vx*Tg; zL=crestZ(xl)+4.3; const hl=height(xl,zL); Tg=(vy+Math.sqrt(Math.max(vy*vy+2*GA*(S.y-hl),0)))/GA; }
  S.vz=(zL-S.z)/Tg; S.vy=vy; S.tAir=Tg; S.air=true; S.airT=0; S.spin=0; S.flip=0; S.grabT=0; S.maxH=0; S.y0=S.y;
  S.yaw0=S.th; const g=grad(S.x,S.z); S.pitch0=Math.atan(Math.max(0,-(g.x*Math.cos(S.th)+g.z*Math.sin(S.th))))*0.8; S.boostT=0;
  for(const k in latch) latch[k]=key[k];
  if(vy>7){ sfx(S.boosted?'boost':'launch'); if(S.boosted&&state==='play'){ popup('BOOST!','','small aqua'); flash=0.12; } }
  burst(S.boosted?70:36,S.x,S.y+0.2,S.z,0.6,S.vx*0.45,vy*0.5,-2.5,3.2,0.9,0.7);
}
function trickNames(){
  const half=Math.round(Math.abs(S.spin)/PI), flips=Math.round(Math.abs(S.flip)/TAU), names=[]; let pts=0;
  if(S.grabT>0.25){ names.push('Indy Grab'); pts+=150+S.grabT*380; }
  if(flips>0){ names.push(['','','Double ','Triple ','Quad '][Math.min(flips,4)]+(S.flip>0?'Backflip':'Frontflip')); pts+=700*flips*(1+0.35*(flips-1)); }
  if(half>0){ names.push(String(half*180)); pts+=220*half*(1+0.2*(half-1)); }
  return {names,pts,half,flips};
}
function land(){
  const spinRes=S.spin-Math.round(S.spin/PI)*PI, flipRes=S.flip-Math.round(S.flip/TAU)*TAU;
  const gap=S.x-XB;
  if(state==='play'){
    if(Math.abs(flipRes)>0.80) return wipeout(Math.abs(flipRes)>2.2?'Landed on your head':'Over-rotated the flip');
    if(Math.abs(spinRes)>0.66) return wipeout('Landed sideways');
    if(gap<1.2) return wipeout('Landed in the whitewater');
  }
  const tr=trickNames(); let pts=tr.pts; const names=tr.names;
  const airBonus=Math.round(S.maxH*38);
  if(!names.length){ if(S.airT>0.75){ names.push(S.maxH>5?'Big Air':'Air'); pts=60+airBonus; } } else pts+=airBonus;
  const perfect=Math.abs(spinRes)<0.22&&Math.abs(flipRes)<0.25&&(tr.half>0||tr.flips>0);
  const sketchy=Math.abs(spinRes)>0.45||Math.abs(flipRes)>0.55;
  S.air=false; S.th=TH_LAND; S.om=0;
  S.v=clamp(Math.max(S.vLaunch*0.94,Math.hypot(S.vx,S.vz))+0.10*Math.abs(S.vy),8,34)*(sketchy?0.78:1);
  S.yawOff=wrapPi(spinRes+(tr.half%2?PI:0)); S.kick=1.4; S.grabbing=0;
  shake=Math.min(0.5,0.12+Math.abs(S.vy)*0.02);
  S.y=S.yv=height(S.x,S.z);
  burst(110+Math.min(120,Math.abs(S.vy)*8|0),S.x,S.y+0.1,S.z,0.7,S.vx*0.35,3.5,1.5,5.5,0.9,0.8);
  if(state!=='play'){ return; }
  stats.air=Math.max(stats.air,S.airT);
  if(pts>0){
    if(perfect) pts*=1.3; if(sketchy) pts*=0.6;
    const m=mult(), total=Math.round(pts/10)*10*m;
    addScore(total); stats.trick=Math.max(stats.trick,total);
    popup(names.join(' + '),'+'+total.toLocaleString()+(m>1?'  ·  ×'+m:'')+(perfect?'  ·  PERFECT':sketchy?'  ·  sketchy':''),names.length>1||total>=1500?'':'');
    sfx('land',combo); if(perfect){ sfx('perfect'); flash=0.10; }
    if(tr.names.length&&names[0]!=='Air'&&names[0]!=='Big Air') bumpCombo(); else if(combo>0) comboT=Math.max(comboT,COMBO_TIME*0.6);
  } else sfx('thud');
}
function wipeout(why){
  if(state!=='play') return;
  const vx=S.air?S.vx:S.v*Math.cos(S.th), vz=S.air?S.vz:S.v*Math.sin(S.th);
  state='wipe'; overT=0; timeScale=0.3; shake=0.7; flash=0.25; S.air=false; inBarrel=false;
  Wp.rp.copy(riderG.position); Wp.bp.copy(boardG.position);
  Wp.rv.set(vx*0.55,6,vz*0.4+2); Wp.bv.set(vx*0.8+rnd(-2,2),9,vz*0.4-4);
  Wp.ra.set(rnd(-1,1),rnd(-0.3,0.3),rnd(-1,1)).normalize(); Wp.rspin=rnd(7,11); Wp.bspin=rnd(8,13); Wp.sunk=false; Wp.t=0;
  burst(340,S.x,S.y+0.3,S.z,1.2,vx*0.3,6,0,8,1.3,1.0);
  sfx('wipe'); $('why').textContent=why;
  $('airText').classList.remove('on'); $('barrel').classList.remove('on'); $('danger').classList.remove('on');
  stats.dist=Math.round(S.x-x0);
}
function showOver(){
  state='over'; overT=0;
  const nb=keepBest();
  $('final').textContent=score.toLocaleString(); $('newBest').textContent=nb?'★ NEW BEST ★':'BEST '+best.toLocaleString();
  $('best').textContent='BEST '+best.toLocaleString();
  $('stTrick').textContent=stats.trick.toLocaleString(); $('stCombo').textContent='×'+stats.combo; $('stAir').textContent=stats.air.toFixed(1)+'s'; $('stDist').textContent=stats.dist+'m';
  $('over').classList.remove('hidden'); $('hud').classList.add('off'); $('touch').style.visibility='hidden';
}

/* ---------- riding ---------- */
function rideUpdate(dt,steer,brake,auto){
  S.om+=(steer*2.55-S.om)*Math.min(1,dt*9);
  S.th+=S.om*dt;
  if(!steer&&!auto){ const tg=clamp((6.5-(S.z-crestZ(S.x)))*0.13,-0.5,0.35); S.th+=clamp(tg-S.th,-0.6*dt,0.6*dt); }   // hands-off: the board trims itself back to the pocket
  if(S.th>1.34){S.th=1.34;if(S.om>0)S.om=0;} if(S.th<-1.34){S.th=-1.34;if(S.om<0)S.om=0;}
  const g=grad(S.x,S.z), dx=Math.cos(S.th), dz=Math.sin(S.th);
  const along=g.x*dx+g.z*dz, steep=Math.min(1,Math.hypot(g.x,g.z)/0.8);
  let acc=-13*along+5.4*steep-0.0125*S.v*S.v-0.5;
  if(brake&&S.v>9) acc-=9;
  S.v=clamp(S.v+acc*dt,4,36);
  S.x+=S.v*dx*dt; S.z+=S.v*dz*dt;
  const cz=crestZ(S.x); let s=S.z-cz;
  if(s>20){ S.z=cz+20; s=20; if(S.th>0) S.th=Math.max(0,S.th-3*dt); }
  S.y=height(S.x,S.z); S.yv+=(S.y-S.yv)*Math.min(1,dt*22);
  S.pumpCd-=dt; S.boostT-=dt; S.slashArm-=dt;
  // lip slash: charge up the face, then whip it back down right at the top
  if(s<5&&S.th<-0.3) S.slashArm=0.9;
  if(S.slashArm>0&&S.th>-0.05&&S.om>1.2&&s<6){
    S.slashArm=0;
    for(let i=0;i<110;i++) spawnP(S.x+rnd(-0.8,0.8),S.y+0.3,S.z+rnd(-0.6,0.3),S.v*0.45+rnd(-3,5),rnd(4,11),rnd(-9,-2),rnd(0.7,1.3),Math.random()<0.7?rnd(0.12,0.4):rnd(0.6,1.2),11);
    if(state==='play'){ const p=150*mult(); addScore(p); popup('Lip Slash','+'+p,'small'); comboT=Math.max(comboT,COMBO_TIME*0.7); sfx('slash'); shake=Math.max(shake,0.12); }
  }
  // spray off the tail
  const tx=S.x-dx*0.95, tz=S.z-dz*0.95;
  const rate=(S.v*7+Math.abs(S.om)*S.v*10)*dt; let n=Math.floor(rate)+(Math.random()<rate%1?1:0);
  while(n-->0){ const side=-Math.sign(S.om||1)*rnd(0.2,1)*Math.abs(S.om)*2.2;
    spawnP(tx+rnd(-0.2,0.2),S.y+0.08,tz+rnd(-0.2,0.2),-dx*S.v*0.15-dz*side+rnd(-1,1),rnd(1.2,3.2)+Math.abs(S.om)*1.6,-dz*S.v*0.15+dx*side+rnd(-1,1)-1.5,rnd(0.3,0.75),Math.random()<0.8?rnd(0.08,0.26):rnd(0.4,0.8)); }
  if(s<0.9&&dz<0&&!auto) launch();
  return s;
}
function airUpdate(dt){
  S.airT+=dt; S.vy-=GA*dt; S.x+=S.vx*dt; S.y+=S.vy*dt; S.z+=S.vz*dt; S.yv=S.y;
  S.maxH=Math.max(S.maxH,S.y-S.y0);
  const sp=(inp('right')?1:0)-(inp('left')?1:0), fl=(inp('up')?1:0)-(inp('down')?1:0);
  if(sp) S.spin+=sp*6.7*dt; else { const t=Math.round(S.spin/PI)*PI; S.spin+=clamp(t-S.spin,-3.2*dt,3.2*dt); }
  if(fl) S.flip+=fl*5.7*dt; else { const t=Math.round(S.flip/TAU)*TAU; if(Math.abs(t-S.flip)<1.25) S.flip+=clamp(t-S.flip,-2.8*dt,2.8*dt); }
  S.lastSteer=sp;
  const gr=inp('space')?1:0; S.grabbing+=(gr-S.grabbing)*Math.min(1,dt*12); if(gr) S.grabT+=dt;
  if(Math.random()<dt*30) spawnP(S.x+rnd(-0.5,0.5),S.y+rnd(-0.2,0.3),S.z+rnd(-0.4,0.4),S.vx*0.5,rnd(-1,1),rnd(-1,1),0.5,0.3,6);
  if(S.airT>0.12&&S.vy<0&&S.y<=height(S.x,S.z)+0.03) land();
}

/* ---------- orientation of board + rider ---------- */
const _m=new THREE.Matrix4(), _q=new THREE.Quaternion(), _f=new THREE.Vector3(), _n=new THREE.Vector3(), _r=new THREE.Vector3();
const _X=new THREE.Vector3(1,0,0), _Z=new THREE.Vector3(0,0,1);
function placeSurfer(dt){
  if(S.air){
    const k=smooth(0,1,S.airT/S.tAir);
    const yaw=lerp(S.yaw0,TH_LAND,k)+S.spin, pitch=lerp(S.pitch0,-0.42,k)+S.flip;
    _f.set(Math.cos(yaw),0,Math.sin(yaw)); _r.crossVectors(_f,_Y); _m.makeBasis(_f,_Y,_r);
    boardG.quaternion.setFromRotationMatrix(_m);
    boardG.quaternion.multiply(_q.setFromAxisAngle(_Z,pitch)).multiply(_q.setFromAxisAngle(_X,S.lastSteer*0.3));
    _v3.set(0,0.55,0).applyQuaternion(boardG.quaternion);
    boardG.position.set(S.x-_v3.x,S.y+0.55-_v3.y+0.06,S.z-_v3.z);
  } else {
    const g=grad(S.x,S.z); _n.set(-g.x,1,-g.z).normalize();
    S.yawOff*=Math.exp(-dt*9);
    const yaw=S.th+S.yawOff;
    _f.set(Math.cos(yaw),0,Math.sin(yaw)); _f.addScaledVector(_n,-_f.dot(_n)).normalize(); _r.crossVectors(_f,_n); _m.makeBasis(_f,_n,_r);
    boardG.quaternion.setFromRotationMatrix(_m);
    S.bank+=(clamp(S.om*0.26*(0.5+S.v/26),-0.75,0.75)-S.bank)*Math.min(1,dt*10);
    boardG.quaternion.multiply(_q.setFromAxisAngle(_X,S.bank));
    boardG.position.set(S.x,S.yv+0.05,S.z);
  }
  riderG.position.copy(boardG.position); riderG.quaternion.copy(boardG.quaternion);
  S.kick=Math.max(0,S.kick-dt*3.2);
  const tuck=S.air?(Math.abs(S.flip%TAU)>0.3||S.grabbing>0.3?0.85:0.35):0;
  const cT=S.air?tuck:clamp(0.36+S.kick*0.5+Math.abs(S.om)*0.10+(S.boostT>0?0.3:0),0,1);
  S.crouch+=(cT-S.crouch)*Math.min(1,dt*12);
  S.armsUp+=((S.air?1:Math.min(1,Math.abs(S.om)*0.25))-S.armsUp)*Math.min(1,dt*8);
  poseRider(S.crouch,S.armsUp,S.grabbing,S.air?0:-S.bank*0.25,T,false);
}
function wipeUpdate(dt){
  Wp.t+=dt;
  Wp.bv.y-=18*dt; Wp.bp.addScaledVector(Wp.bv,dt);
  const hb=height(Wp.bp.x,Wp.bp.z);
  if(Wp.bp.y<hb+0.05){ Wp.bp.y=hb+0.05; Wp.bv.y=0; Wp.bv.x*=Math.exp(-dt*2.5); Wp.bv.z=Wp.bv.z*Math.exp(-dt*2.5)-FLOW*0.25*dt; Wp.bspin*=Math.exp(-dt*4); }
  boardG.position.copy(Wp.bp); boardG.quaternion.multiply(_q.setFromAxisAngle(_v4.set(0.3,1,0.5).normalize(),Wp.bspin*dt));
  if(!Wp.sunk){
    Wp.rv.y-=18*dt; Wp.rp.addScaledVector(Wp.rv,dt);
    riderG.position.copy(Wp.rp); riderG.quaternion.multiply(_q.setFromAxisAngle(Wp.ra,Wp.rspin*dt));
    poseRider(0.3,1,0,0,T,true);
    if(Wp.rp.y<height(Wp.rp.x,Wp.rp.z)-0.2&&Wp.rv.y<0){ Wp.sunk=true; riderG.visible=false; burst(300,Wp.rp.x,Wp.rp.y+0.4,Wp.rp.z,0.9,Wp.rv.x*0.3,7,0,8,1.3,1.0); sfx('thud'); shake=0.4; }
  }
  S.x+=(Wp.rp.x-S.x)*Math.min(1,dt*5); S.z+=(Wp.rp.z-S.z)*Math.min(1,dt*3); S.y=S.yv=Math.max(height(S.x,S.z),Math.min(Wp.rp.y,S.yv));
}

/* ---------- camera ---------- */
const camP=new THREE.Vector3(-12,6,16), camL=new THREE.Vector3(6,2,2), _c1=new THREE.Vector3(), _c2=new THREE.Vector3(), _c3=new THREE.Vector3();
let camInit=false, fov=60;
function updateCamera(dt){
  const cz=crestZ(S.x), gap=S.x-XB;
  if(state==='menu'){
    const sw=Math.sin(T*0.17);
    _c1.set(S.x-12.5+sw*2,5.2+sw*0.8,cz+17.5); _c2.set(S.x+7,3.4,cz+1.5);
  } else if(state==='wipe'||state==='over'){
    _c1.set(S.x-10,S.yv+4.5,cz+16); _c2.set(S.x+1,S.yv+0.8,S.z);
  } else {
    const yb=S.air?lerp(S.y0,S.y,0.55):S.yv;
    _c1.set(S.x-6.9,Math.max(yb+2.2,2.8),S.z+lerp(6.6,4.4,smooth(2,16,S.z-cz)));
    _c2.set(S.x+5.5,(S.air?S.y*0.75+S.y0*0.25:S.yv)+1.3,S.z-1.9);
    const bf=S.air?0:smooth(22,14,gap);
    if(bf>0){ const sx=S.z-cz, cxx=Math.max(S.x-4.6,XB+1.3), cs=clamp(sx+1.6,3.2,7.0), czz=crestZ(cxx)+cs;
      _c3.set(cxx,height(cxx,czz)+1.45,czz); _c1.lerp(_c3,bf); _c3.set(S.x+8,S.yv+1.0,S.z-0.3); _c2.lerp(_c3,bf); }
  }
  if(!camInit){ camP.copy(_c1); camL.copy(_c2); camInit=true; }
  const kx=1-Math.exp(-dt*9), ky=1-Math.exp(-dt*3.6), kz=1-Math.exp(-dt*(3.2+(state==='play'?smooth(20,10,gap)*5:0)));
  camP.x+=(_c1.x-camP.x)*kx; camP.y+=(_c1.y-camP.y)*ky; camP.z+=(_c1.z-camP.z)*kz;
  camL.x+=(_c2.x-camL.x)*kx; camL.y+=(_c2.y-camL.y)*(1-Math.exp(-dt*6)); camL.z+=(_c2.z-camL.z)*(1-Math.exp(-dt*5));
  camP.y=Math.max(camP.y,height(camP.x,camP.z)+1.0);
  camera.position.copy(camP);
  shake=Math.max(0,shake-dt*1.1);
  if(shake>0){ camera.position.x+=rnd(-1,1)*shake*0.5; camera.position.y+=rnd(-1,1)*shake*0.5; camera.position.z+=rnd(-1,1)*shake*0.3; }
  camera.lookAt(camL);
  const fT=state==='menu'?52:clamp(60+(S.v-14)*0.75+(S.air?5:0)+(state==='play'&&!S.air?smooth(20,8,S.x-XB)*16:0),58,84);
  fov+=(fT-fov)*Math.min(1,dt*3); if(Math.abs(camera.fov-fov)>0.02){ camera.fov=fov; camera.updateProjectionMatrix(); }
  camera.rotateZ(clamp(-S.bank*0.06,-0.05,0.05));
}

/* ---------- ambient emitters: spindrift off the crest, the lip exploding, whitewater mist ---------- */
function emitAmbient(dt){
  const cx=camera.position.x;
  let n=220*dt; n=Math.floor(n)+(Math.random()<n%1?1:0);
  while(n-->0){ const x=Math.max(XB+2,cx-8)+Math.random()*Math.random()*150; const cz=crestZ(x), h=height(x,cz+0.3);
    spawnP(x,h+0.1,cz+rnd(-0.6,0.8),rnd(-1,2),rnd(1.5,4.2),rnd(-7,-3),rnd(0.8,1.7),rnd(0.5,1.5),3.5); }
  n=300*dt; n=Math.floor(n)+(Math.random()<n%1?1:0);
  while(n-->0){ const x=XB+rnd(-2,10); const cz=crestZ(x), z=cz+7.3+rnd(-1.6,1.4);
    spawnP(x,height(x,z)+0.3,z,rnd(-1,4),rnd(3,10),rnd(1,6.5),rnd(0.7,1.4),Math.random()<0.5?rnd(0.15,0.4):rnd(0.6,1.5),9); }
  n=260*dt; n=Math.floor(n)+(Math.random()<n%1?1:0);
  while(n-->0){ const x=XB-Math.random()*Math.random()*70; const cz=crestZ(x), z=cz+rnd(-1,16);
    spawnP(x,height(x,z)+0.2,z,rnd(-1,2),rnd(1,5.5),rnd(-1,3),rnd(0.8,1.8),rnd(1.0,2.8),5); }
}

/* ============================================================  MAIN STEP  */
function step(dt){
  T+=dt;
  if(state==='menu'){
    const s=S.z-crestZ(S.x), sT=5.4+2.7*Math.sin(T*0.8), thT=clamp((sT-s)*0.24,-0.85,0.85);
    if(S.air) airUpdate(dt); else rideUpdate(dt,clamp((thT-S.th)*3,-1,1),false,true);
    XB=S.x-27; placeSurfer(dt);
  } else if(state==='play'){
    runT+=dt; hintT+=dt;
    let s=5;
    if(S.air) airUpdate(dt);
    else s=rideUpdate(dt,(key.right?1:0)-(key.left?1:0),key.down,false);
    // the breaking curl hunts you down, a little faster every minute
    const vb=11.5+Math.min(runT*0.055,8.5);
    XB+=vb*dt; if(S.x-XB>44) XB=S.x-44;
    const gap=S.x-XB;
    if(state==='play'){
      if(!S.air&&gap<1.0) wipeout('Swallowed by the foam ball');
      else {
        const under=!S.air&&gap<11.5, tube=under&&s>1.5&&s<8.6;
        if(tube){ if(!inBarrel){ inBarrel=true; barrelT=0; sfx('barrel'); } barrelT+=dt; addScore(240*dt*mult()); comboT=Math.max(comboT,2.5); }
        else if(inBarrel&&!under){ inBarrel=false; if(barrelT>0.8){ const p=Math.round(barrelT*30)*10*mult(); addScore(p); stats.trick=Math.max(stats.trick,p); popup('Barrel Escape!',barrelT.toFixed(1)+'s  ·  +'+p.toLocaleString(),'aqua'); bumpCombo(); sfx('land',combo); } }
        addScore(S.v*dt*0.6);
        if(!S.air&&!inBarrel&&combo>0){ comboT-=dt; if(comboT<=0){ if(combo>=2){ popup('Combo lost','','small bad'); sfx('lost'); } combo=0; } }
      }
    }
    if(state==='play') placeSurfer(dt);
  } else {
    overT+=dt; wipeUpdate(dt);
    XB+=9*dt;
    if(state==='wipe'&&overT>1.5) showOver();
  }
  timeScale+=(1-timeScale)*Math.min(1,dt*2.2);

  // orbs
  if(state==='play'&&S.x+130>nextOrbX) spawnOrbs();
  orbChainT-=dt; if(orbChainT<=0) orbChain=0;
  for(let i=0;i<ON;i++){ const d=orbs[i], j=i*3;
    if(d.on&&(d.x<S.x-18||d.x<XB+2)) d.on=false;
    if(!d.on){ oPos[j+1]=-999; continue; }
    const cz=crestZ(d.x), z=cz+d.s; const y=d.type?waveH(d.x)+d.off:height(d.x,z)+d.off+0.15*Math.sin(T*3+d.x);
    oPos[j]=d.x; oPos[j+1]=y; oPos[j+2]=z;
    if(d.type){ oCol[j]=1.5; oCol[j+1]=0.32; oCol[j+2]=0.85; } else { oCol[j]=1.5; oCol[j+1]=0.85; oCol[j+2]=0.2; }
    if(state==='play'){ const dx=d.x-S.x, dy=y-(S.y+0.8), dz=z-S.z;
      if(dx*dx+dy*dy+dz*dz<(d.type?4.6:3.4)){ d.on=false; oPos[j+1]=-999; orbChain++; orbChainT=2.5;
        const p=(d.type?250:60)*mult(); addScore(p); sfx('orb',orbChain); if(combo>0) comboT=Math.min(COMBO_TIME,comboT+(d.type?1.5:0.35));
        burst(18,d.x,y,z,0.2,S.air?S.vx*0.5:S.v*0.4,2,0,3.5,0.5,0.3);
        if(d.type) popup('Sky Orb','+'+p,'small'); } }
  }
  oGeo.attributes.position.needsUpdate=true; oGeo.attributes.aC.needsUpdate=true;

  emitAmbient(dt); updateParticles(dt);
  const riding=(state==='play'||state==='menu')&&!S.air;
  updateTrail(dt,riding,S.x-Math.cos(S.th)*0.95,S.z-Math.sin(S.th)*0.95);
  updateCamera(dt);

  // uniforms + followers
  U.uTime.value=T; U.uXb.value=XB;
  waterU.uOffset.value.set(camera.position.x+70,6);
  const hUnder=height(S.x,S.z), ah=Math.max(0,S.y-hUnder);
  waterU.uShadow.value.set(S.x-ah*0.5,S.z+ah*0.35,state==='wipe'||state==='over'?0:0.42/(1+ah*0.12),1.3+ah*0.22);
  sky.position.copy(camera.position); islands.position.set(camera.position.x,0,camera.position.z);
  for(let i=0;i<birds.length;i++){ const b=birds[i], d=b.userData; const f=Math.sin(T*6.5+d.ph)*0.6;
    d.l.rotation.z=f; d.r.rotation.z=-f;
    b.position.set(camera.position.x+85+d.ox+18*Math.sin(T*0.06+1),19+d.oy+2*Math.sin(T*0.4+d.ph)+f*0.3,-48+d.oz+14*Math.sin(T*0.045)); }
  flash=Math.max(0,flash-dt*0.6); compMat.uniforms.uFlash.value=flash;
}

/* ---------- HUD + sound each frame ---------- */
let lastMult=1;
function updateHud(dt){
  shown+=(score-shown)*Math.min(1,dt*10); if(score-shown<1) shown=score;
  $('score').textContent=Math.round(shown).toLocaleString();
  const m=mult();
  if(m!==lastMult){ $('mult').textContent='×'+m; const cb=$('comboBox'); cb.classList.toggle('hot',m>=3&&m<6); cb.classList.toggle('fire',m>=6); lastMult=m; }
  $('comboBar').firstChild.style.width=(combo>0?clamp(comboT/COMBO_TIME,0,1)*100:0)+'%';
  $('speedBar').firstChild.style.width=clamp((S.air?Math.hypot(S.vx,S.vz):S.v)/34,0,1)*100+'%';
  $('speedVal').firstChild.nodeValue=Math.round((S.air?Math.hypot(S.vx,S.vz):S.v)*1.7);
  const at=$('airText');
  if(state==='play'&&S.air&&S.airT>0.15){ const tr=trickNames(); const live=tr.names.join(' + ');
    at.innerHTML=(live?'<b>'+live+'</b>':'AIR')+' &nbsp;'+S.airT.toFixed(1)+'s'; at.classList.add('on'); } else at.classList.remove('on');
  $('barrel').classList.toggle('on',state==='play'&&inBarrel);
  if(inBarrel) $('barrel').textContent='TUBE RIDE  '+barrelT.toFixed(1)+'s';
  $('danger').classList.toggle('on',state==='play'&&!inBarrel&&!S.air&&S.x-XB<17&&S.x-XB>=11.5);
  if(hintT>14) $('hint').classList.add('off');
  if(A.ctx){ const t=A.ctx.currentTime, v=S.air?0:S.v, play=state==='play'||state==='menu';
    A.rush.g.gain.setTargetAtTime(play?clamp(v/34,0,1)*0.10+Math.abs(S.om)*0.02:0,t,0.1);
    A.rush.f.frequency.setTargetAtTime(1500+v*70,t,0.1);
    A.wind.g.gain.setTargetAtTime(S.air&&play?0.13:0,t,0.12);
    A.roar.g.gain.setTargetAtTime(clamp(1-(S.x-XB)/40,0,1)*0.55,t,0.2);
    A.ocean.g.gain.setTargetAtTime(0.18+0.05*Math.sin(T*0.5),t,0.3); }
}

/* ============================================================  INPUT  */
const MAP={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',Space:'space'};
// Space and Enter press whichever of our buttons has the focus, instead of playing.
const onButton=e=>(e.code==='Space'||e.code==='Enter')&&e.composedPath()[0]?.tagName==='BUTTON';
function onPress(k){
  audioInit();
  if(k==='space'){
    if(state==='menu') return startRun();
    if(state==='over'){ if(overT>0.5) startRun(); return; }
    if(state==='play'&&!paused&&!S.air) pump();
  }
}
function setPaused(p){ if(p===paused||(state!=='play'&&p)) return; paused=p; stage.focus({preventScroll:true}); $('pause').classList.toggle('hidden',!p); if(A.ctx){ p?A.ctx.suspend().catch(()=>{}):A.ctx.resume().catch(()=>{}); } }
window.addEventListener('keydown',e=>{
  if(onButton(e)||e.metaKey||e.ctrlKey||e.altKey) return;
  const k=MAP[e.code];
  if(k){ e.preventDefault(); if(!key[k]){ key[k]=true; onPress(k); } return; }
  if(e.repeat) return;
  if(e.code==='Enter'){ if(state==='menu'||(state==='over'&&overT>0.5)) startRun(); }
  else if(e.code==='KeyR'){ if(state!=='menu'){ setPaused(false); startRun(); } }
  else if(e.code==='KeyP'){ setPaused(!paused); }
  else if(e.code==='Escape'){ e.preventDefault(); if(state==='play'&&!paused) setPaused(true); else o.onLeave(); }
  else if(e.code==='KeyM'){ setMuted(!A.muted); }
},{signal});
window.addEventListener('keyup',e=>{ const k=MAP[e.code]; if(k){ key[k]=false; latch[k]=false; } },{signal});
const away=()=>{ for(const k in key){ key[k]=false; latch[k]=false; } if(state==='play') setPaused(true); };
window.addEventListener('blur',away,{signal}); document.addEventListener('visibilitychange',()=>{ if(document.hidden) away(); },{signal});
$('resumeBtn').addEventListener('click',()=>setPaused(false));
for(const b of root.querySelectorAll('.home')) b.addEventListener('click',()=>o.onLeave());
$('goBtn').addEventListener('click',()=>{ if(state==='menu') startRun(); });
$('muteBtn').addEventListener('click',e=>{ audioInit(); setMuted(!A.muted); e.currentTarget.blur(); });
setMuted(A.muted);
$('againBtn').addEventListener('click',()=>{ if(state==='over') startRun(); });
if('ontouchstart' in window){
  stage.classList.toggle('thumbs',matchMedia('(pointer:coarse)').matches);
  $('touch').style.display='block'; $('touch').style.visibility='hidden'; $('goBtn').textContent='TAP TO DROP IN'; $('againBtn').textContent='TAP · PADDLE BACK OUT';
  document.querySelectorAll('#touch button').forEach(b=>{ const k=b.dataset.k;
    b.addEventListener('pointerdown',e=>{ e.preventDefault(); if(!key[k]){ key[k]=true; onPress(k); } });
    const up=e=>{ e.preventDefault(); key[k]=false; latch[k]=false; }; b.addEventListener('pointerup',up); b.addEventListener('pointercancel',up); b.addEventListener('pointerleave',up); });
}

/* ============================================================  LOOP  */
resetRun(); S.th=0.2; S.v=15; S.z=crestZ(0)+5; S.kick=0;
let lastT=performance.now(), slowAcc=0, slowN=0, lastDraw=0, next=0;
const began=lastT;
function frame(now){
  next=requestAnimationFrame(frame);
  // Paused: a few frames a second is plenty, and saves battery.
  if(paused&&now-lastDraw<250){ lastT=now; return; }
  lastDraw=now;
  let rdt=(now-lastT)/1000; lastT=now;
  if(rdt>0.25) rdt=0.016;                 // tab was hidden
  // drop resolution a notch if this machine is struggling
  const idle=paused;     // idle frames are slow on purpose: don't count them
  if(!idle){ slowAcc+=rdt; slowN++; }
  if(slowN>=90){ const avg=slowAcc/slowN; if(now-began>6000&&avg>1/38&&pixelRatio>0.65){ pixelRatio=Math.max(0.6,pixelRatio*0.82); resize(); } slowAcc=0; slowN=0; }
  if(!paused){
    let dt=Math.min(rdt,0.05)*timeScale;
    const sub=dt>0.02?2:1; for(let i=0;i<sub;i++) step(dt/sub);
    updateHud(rdt);
  }
  renderFrame();
}
next=requestAnimationFrame(frame);
function stop(){
  if(state==='play'||state==='wipe') keepBest();
  off.abort(); watch.disconnect(); cancelAnimationFrame(next); clearInterval(A.beat8);
  if(A.ctx) A.ctx.close().catch(()=>{});
  // This lets go of the bot's shared parts too. The beach loads them again by itself.
  scene.traverse(m=>{ m.geometry?.dispose(); if(m.material) m.material.dispose(); });
  fsQuad.geometry.dispose(); [brightMat,blurMat,compMat].forEach(m=>m.dispose());
  [rtScene,rtA1,rtA2,rtB1,rtB2].forEach(t=>t.dispose());
  renderer.dispose(); renderer.forceContextLoss();
}
return {stop,S,key,step,renderFrame,setPaused,start:startRun,wipeout,launch,crestZ,scene,get state(){return state;},get score(){return score;},get paused(){return paused;},get audio(){return A.ctx?.state;},get XB(){return XB;},set XB(v){XB=v;}};
}
