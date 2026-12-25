import * as THREE from 'three';

export const SEA = { value: 0 };
export const SUN_DIR = new THREE.Vector3(-0.13, 0.075, -1).normalize();
export const HORIZON = new THREE.Color('#ff9f86');
/** The sea and sky shaders pick their colours exactly as seen on screen. */
const HORIZON_SEEN = HORIZON.clone().convertLinearToSRGB();

/** Centre of the rolling wave at x. Same math as the shader below. */
export const ridgeZ = (x: number, t: number) => -15 + 0.8 * Math.sin(x * 0.1 + t * 0.3);
const ridgeA = (x: number, t: number) => 2.5 * (0.74 + 0.26 * Math.sin(x * 0.13 + t * 0.35));

const ease = THREE.MathUtils.smoothstep;
/** 0 to 1: how far the wave has thrown over at x. Same as curl() in the shader. */
export const breaking = (x: number, t: number) => ease(Math.sin(x * 0.17 - t * 0.33) + 0.35 * Math.sin(x * 0.41 + t * 0.2), -0.35, 0.75);

/** How high the water is at a spot, for things that float, ride or splash. Same math as water() in the shader. */
export function seaHeight(x: number, z: number, t = SEA.value) {
  const d = z - ridgeZ(x, t), w = d > 0 ? 2 : 3.9, a = ridgeA(x, t);
  const swell = 0.1 * Math.sin(x * 0.45 + t * 0.9) + 0.09 * Math.sin(z * 0.7 + t * 1.1) + 0.05 * Math.sin(x * 1.1 - z * 0.6 + t * 1.6);
  return a * Math.exp(-((d / w) ** 2)) + swell * (1 - ease(z, -10, -6)) + 0.1 * Math.sin(t * 0.55) - 0.28 - breaking(x, t) * a * 0.42 * Math.exp(-(((d - 0.55) / 0.42) ** 2));
}

const NOISE = /* glsl */ `
  uniform float t;
  float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
  float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ return .5*noise(p)+.3*noise(p*2.1+7.)+.2*noise(p*4.3+3.); }
`;
/** The edge of the water as it slides up and down the sand. */
const EDGE = /* glsl */ `float edgeZ(float x){ return -6.5+.55*sin(t*.55)+.25*sin(x*.6+t*.4)+.2*sin(x*1.7); }`;
/** Sky colour in any direction, so the water reflects the very sky above it. */
const SKY = /* glsl */ `
  uniform vec3 sun; uniform vec3 horizon;
  vec3 air(float e){
    vec3 c=mix(horizon,vec3(.96,.40,.55),smoothstep(0.,.10,e));
    c=mix(c,vec3(.55,.27,.66),smoothstep(.07,.26,e));
    return mix(c,vec3(.17,.12,.42),smoothstep(.22,.62,e));
  }
`;
const WAVES = /* glsl */ `${NOISE}${EDGE}
  float rz(float x){ return -15. + .8*sin(x*.1+t*.3); }
  float ra(float x){ return 2.5*(.74+.26*sin(x*.13+t*.35)); }
  float ridge(vec2 p){ float d=p.y-rz(p.x); float w=d>0.?2.:3.9; return exp(-(d*d)/(w*w)); }
  /** How far the lip has thrown over, in sections that travel along the wave. */
  float curl(float x){ return smoothstep(-.35,.75,sin(x*.17-t*.33)+.35*sin(x*.41+t*.2)); }
  float swell(vec2 p){
    float calm=smoothstep(-6.,-10.,p.y);
    float s=.10*sin(p.x*.45+t*.9)+.09*sin(p.y*.7+t*1.1)+.05*sin(p.x*1.1-p.y*.6+t*1.6);
    return s*calm + .10*sin(t*.55);
  }
  vec3 water(vec2 p){
    float r=ridge(p), a=ra(p.x), d=p.y-rz(p.x), c=curl(p.x);
    float lip=smoothstep(.55,1.,r);
    float y=a*r+swell(p)-.28;
    // Throw the top forward, then let its front edge fall.
    y-=c*a*.42*exp(-pow((d-.55)/.42,2.));
    return vec3(p.x+.12*c*lip*sin(p.x*3.+t*2.), y, p.y+c*lip*1.55+lip*.35);
  }
`;

export function makeSea(): THREE.Mesh {
  const W = 220, D = 250;
  const g = new THREE.PlaneGeometry(1, 1, W, D);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = 0.5 + p.getY(i);
    // Fine detail near shore, coarse out at the horizon.
    p.setXYZ(i, Math.sign(u) * (Math.abs(u) * 26 + Math.abs(u) ** 5 * 260), 0, -3.5 - v * 32 - v ** 7 * 300);
  }
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { t: SEA, horizon: { value: HORIZON_SEEN }, sun: { value: SUN_DIR } },
    vertexShader: `${WAVES}
      varying vec3 vP; varying vec3 vN; varying vec2 vQ; varying float vC;
      void main(){
        vec2 q=position.xz; float e=.08;
        vec3 p=water(q);
        vN=normalize(cross(water(q+vec2(0.,e))-p, water(q+vec2(e,0.))-p));
        vP=p; vQ=q; vC=curl(q.x);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `${WAVES}${SKY}
      varying vec3 vP; varying vec3 vN; varying vec2 vQ; varying float vC;
      void main(){
        vec2 q=vQ; float far=length(cameraPosition-vP);
        vec3 V=(cameraPosition-vP)/far;
        // Ripples at two sizes. They calm down with distance so the far water doesn't shimmer.
        float near=1./(1.+far*.028);
        vec2 a1=q*1.5+vec2(t*.45,t*.7), a2=q*vec2(3.6,4.4)-vec2(t*.8,-t*.5);
        vec2 rip=vec2(noise(a1)-noise(a1+vec2(.35,0.)),noise(a1)-noise(a1+vec2(0.,.35)))*.62
                +vec2(noise(a2)-noise(a2+vec2(.4,0.)),noise(a2)-noise(a2+vec2(0.,.4)))*.34;
        vec3 N=normalize(vN+vec3(rip.x,0.,rip.y)*(.35+near));
        if(dot(N,V)<0.) N=reflect(N,V);
        float d=q.y-rz(q.x), r=ridge(q);
        float depth=smoothstep(-5.,-26.,q.y);
        vec3 deep=mix(vec3(.08,.60,.66),vec3(.07,.16,.42),depth);
        // Low sun shining through the thin top of the wave.
        float thin=smoothstep(.35,1.,r)*smoothstep(-1.4,.5,d);
        vec3 col=mix(deep,vec3(.05,.46,.55),smoothstep(-.2,1.4,d)*r*.7);
        col+=vec3(.10,.62,.50)*thin*(.45+.35*noise(vec2(q.x*.8,vP.y*2.-t*.7)));
        // Streaks drawn up the face.
        col+=vec3(.16,.26,.24)*smoothstep(.55,.85,noise(vec2(q.x*2.6,vP.y*.8-t*1.1)))*r*smoothstep(-.1,1.1,d)*.55;
        vec3 R=reflect(-V,N); R.y=abs(R.y);
        float f=.03+.97*pow(1.-clamp(dot(N,V),0.,1.),4.);
        col=mix(col,air(R.y),clamp(f*.92,0.,.86));
        float s=max(dot(normalize(R),sun),0.);
        col+=vec3(1.,.66,.36)*(pow(s,420.)*1.5+pow(s,60.)*.30+pow(s,10.)*.05)*smoothstep(-6.,-10.,q.y);
        // Foam: the lip, the white water below it, trailing lace, and the slide up the sand.
        vec2 fl=q*1.5+vec2(t*.35,-t*.9);
        float n=fbm(fl), fine=fbm(q*4.6+vec2(-t*.2,-t*1.3));
        float crest=smoothstep(.72,.98,r)*smoothstep(-1.1,.1,d)*smoothstep(1.2,.3,d)*(.45+.55*vC);
        float base=exp(-pow((d-2.75)/.75,2.))*vC;
        float back=smoothstep(.25,.9,r)*smoothstep(.2,-2.6,d)*.35;
        float edge=edgeZ(q.x);
        float shore=smoothstep(1.2,0.,abs(q.y-edge+.6))+.55*smoothstep(.5,0.,abs(q.y-edge+2.6+.3*sin(q.x*.5+t*.3)))+.4*smoothstep(.4,0.,abs(q.y-edge+4.3+.3*sin(q.x*.4-t*.2)));
        float lace=1.-smoothstep(.0,.13,abs(noise(q*2.3+vec2(t*.15,-t*.4))-.5));
        float foam=smoothstep(.62,.86,fine*.55+n*.35+crest*.42)*step(.02,crest)
          +smoothstep(.42,.68,fine*.7+base*.5)*step(.03,base)*1.1
          +lace*back*.8+smoothstep(.4,.72,n*.35+fine*.3+shore*.42)*min(shore,1.)+lace*smoothstep(-13.,-7.,q.y)*.28;
        vec3 white=mix(vec3(.93,.74,.80),vec3(1.,.96,.93),.35+.65*fine)+vec3(.05,.02,0.);
        col=mix(col,white,clamp(foam,0.,.95));
        col=mix(col,horizon,smoothstep(-70.,-280.,q.y));
        gl_FragColor=vec4(col,1.);
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

/** Mist torn off the lip and splashes where it lands. All motion happens on the graphics chip. */
export function makeSpray(): THREE.Points {
  const N = 900, g = new THREE.BufferGeometry(), a = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) a[i] = Math.random();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { t: SEA, size: { value: 1 } },
    vertexShader: `${WAVES}
      uniform float size; varying float o;
      void main(){
        float life=fract(t*(.35+position.y*.4)+position.z), low=step(.55,position.y), x=(position.x-.5)*44.;
        float c=curl(x), h=fract(position.y*17.3), k=fract(position.z*31.7);
        vec3 p=water(vec2(x,rz(x)+mix(.35,2.7,low)));
        p.x+=(k-.5)*1.4*life;
        p.y+=mix(.1+life*(1.1+h)-life*life*1.7, life*(2.4+1.6*h)-life*life*3.6, low);
        p.z+=mix(-life*(1.+k*1.4), life*(.2+k*.9), low);
        vec4 v=modelViewMatrix*vec4(p,1.);
        o=c*smoothstep(0.,.12,life)*(1.-life)*.6;
        gl_PointSize=size*(.10+.22*k*(.5+life))/-v.z; gl_Position=projectionMatrix*v;
      }`,
    fragmentShader: 'varying float o; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(1.,.95,.93,o*smoothstep(.5,.1,d)); }',
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  const at = new THREE.Vector2();
  p.onBeforeRender = (r, _s, cam) => { m.uniforms.size.value = r.getDrawingBufferSize(at).y * (cam as THREE.PerspectiveCamera).projectionMatrix.elements[5]; };
  return p;
}

/** Turns plain sand into beach sand: grain, ripples, and a wet, shiny strip that follows the water. */
export function wetSand(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { t: SEA, sun: { value: SUN_DIR }, horizon: { value: HORIZON_SEEN } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;${NOISE}${EDGE}${SKY}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float sdist=length(cameraPosition-vW), sfine=1./(1.+sdist*.05);
        // Wet where the water has just been, drying as it draws back.
        float wet=smoothstep(2.3,.3,vW.z-edgeZ(vW.x)+(noise(vW.xz*.8)-.5)*.9);
        float grain=noise(vW.xz*46.)-.5, rip=sin(vW.z*7.+3.*noise(vW.xz*.55)+vW.x*.6);
        diffuseColor.rgb*=1.+(grain*.16*sfine+rip*.035*sfine+(fbm(vW.xz*.45)-.5)*.13)*(1.-wet);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.58,.54),wet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.32,wet);')
      .replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
        vec3 SV=normalize(cameraPosition-vW), SN=normalize(vec3((noise(vW.xz*2.)-.5)*.05,1.,(noise(vW.xz*2.+9.)-.5)*.07));
        vec3 SR=reflect(-SV,SN); float sg=max(dot(SR,sun),0.);
        gl_FragColor.rgb=mix(gl_FragColor.rgb,air(max(SR.y,0.))+vec3(1.,.6,.3)*pow(sg,50.)*.7,wet*clamp(.05+.75*pow(1.-max(dot(SN,SV),0.),3.),0.,.75));`);
  };
  return m;
}

export function makeSky(): THREE.Mesh {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { t: SEA, sun: { value: SUN_DIR }, horizon: { value: HORIZON_SEEN } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `${NOISE}${SKY}
      varying vec3 d;
      void main(){
        vec3 v=normalize(d); float e=max(v.y,0.);
        vec3 c=air(e);
        float az=atan(v.x,-v.z);
        // Two layers of cloud, their undersides lit by the sun.
        vec2 cp=vec2(az*4.2+t*.005,e*19.);
        float cl=fbm(cp+.6*noise(cp*1.7)), up=fbm(cp+vec2(.05,.42)+.6*noise(cp*1.7));
        float band1=smoothstep(.02,.07,e)*smoothstep(.36,.15,e), body=smoothstep(.40,.66,cl)*band1;
        float lit=clamp(.5+(cl-up)*3.,0.,1.), warm=exp(-abs(az-atan(sun.x,-sun.z))*1.3);
        vec3 cc=mix(vec3(.66,.33,.60),mix(vec3(1.,.62,.62),vec3(1.,.80,.60),warm),lit);
        c=mix(c,cc,body*.78);
        float wisp=smoothstep(.55,.8,fbm(vec2(az*2.2-t*.003,e*34.+az*3.)))*smoothstep(.10,.2,e)*smoothstep(.55,.3,e);
        c=mix(c,vec3(1.,.70,.76),wisp*.3);
        // The striped sun.
        vec2 q=vec2(az-atan(sun.x,-sun.z),(asin(v.y)-asin(sun.y)))/.135;
        float r=length(q), disc=smoothstep(1.,.985,r);
        float y=q.y, band=fract((y-1.)*3.6), cut=mix(.0,.46,smoothstep(.35,-.7,y));
        float stripe=smoothstep(cut-.02,cut+.02,band);
        vec3 sc=mix(vec3(1.,.80,.36),vec3(1.,.28,.55),smoothstep(-.55,.8,y));
        c+=vec3(1.,.42,.34)*.42*exp(-r*1.15);
        c=mix(c,sc,disc*stripe);
        vec2 g=vec2(az*42.,e*60.); float h=hash(floor(g)); vec2 f=fract(g)-.5;
        c+=step(.955,h)*smoothstep(.14,.0,length(f))*smoothstep(.24,.5,e)*(.6+.4*sin(t*1.5+h*90.));
        gl_FragColor=vec4(c,1.);
      }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), m);
  s.renderOrder = -1;
  return s;
}
