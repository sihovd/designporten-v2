/**
 * Draws the rift on one transparent canvas that lies above the two pages: the
 * tear with its printed layers, the lit room the Print page stands in, and the
 * studio on the other side (rom.ts). Where a page itself is in view the canvas
 * is clear, so the browser shows the real page there. No library.
 */
import { brennvidde, HELNING, rotasjon, tykkelse, type Flate, type Kamera } from './bane';
import { lagRom, ROMPROGRAM, type Romdata } from './rom';

const HJORNER = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

const PIKSEL = `
precision highp float;
uniform vec2 uFlate;   // the page, CSS pixels
uniform float uPt;     // canvas pixels per CSS pixel
uniform float uF, uT, uTid;
uniform vec3 uKam;
uniform mat3 uRot;     // camera to world
uniform vec2 uVist;    // whether the browser shows Print and Studio itself
uniform sampler2D uRom;  // the studio, already drawn for this camera (rom.ts)
const float LAG = 40.;   // printed layers through the block

float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
// straight pieces between random points: torn, not wavy
float rev(float x,float fro){ float i=floor(x); return mix(hash(i+fro),hash(i+1.+fro),x-i)*2.-1.; }
// the same, rounded
float bol(float x,float fro){ float i=floor(x), r=x-i; return mix(hash(i+fro),hash(i+1.+fro),r*r*(3.-2.*r))*2.-1.; }
float mykt(float a,float b,float x){ return smoothstep(a,b,x); }

// How far inside the tear p is, in pixels (negative in the material). k: 0 Print, 1 Studio.
float hull(vec2 p,float k){
  float c=cos(${HELNING.toFixed(4)}), s=sin(${HELNING.toFixed(4)});
  vec2 q=vec2(c*p.x+s*p.y,-s*p.x+c*p.y);
  float m=min(uFlate.x,uFlate.y);
  float L=uFlate.y*.47*mykt(-.01,.13,uTid+.03-.05*k);
  float apen=mykt(.07+.06*k,.33+.05*k,uTid);
  float lukk=mykt(.62+.13*k,.79+.14*k,uTid);
  float a=(m*.004+m*.30*apen*apen*(1.-.22*sin(3.1416*k)))*(1.-lukk);
  float x=q.y/m;
  float midt=m*(.050*bol(x*4.+3.,1.)+.014*rev(x*17.,5.)+.014*sin(k*5.+x*4.));
  float u=q.y/max(L,1.);
  float form=1.-u*u;
  if(form<=0.) return -length(vec2(abs(q.y)-L,q.x-midt))-2.;
  float side=sign(q.x-midt);
  float riv=1.+.26*bol(x*6.+side*31.+k*1.6,9.)+.09*rev(x*23.+side*13.+k*2.,3.)+.03*rev(x*61.+side*17.+k*9.,4.);
  float w=a*pow(form,.75)*riv-m*.0015;
  return (w-abs(q.x-midt))*.86;
}

float ramme(vec2 p){ vec2 d=uFlate*.5-abs(p); return min(d.x,d.y); }

// Paper at both faces, the two areas' colours through the thickness.
vec3 lagfarge(float k){
  vec3 papir=vec3(.98,.965,.94), lilla=vec3(.56,.25,1.), bla=vec3(.12,.66,.90), oransje=vec3(1.,.47,.12);
  vec3 c=mix(papir,lilla,mykt(.03,.20,k));
  c=mix(c,bla,mykt(.28,.50,k));
  c=mix(c,oransje,mykt(.56,.78,k));
  return mix(c,papir,mykt(.90,1.,k));
}

// ---- The room the Print page stands in: floor, walls, lamps and printed things ----
vec4 kulested(int i){   // position and size, in eye distances
  if(i==0) return vec4( .50, .12,  .42,.125);
  if(i==1) return vec4(-.62,-.30,  .30,.100);
  if(i==2) return vec4(-.46, .16, -.98,.170);
  if(i==3) return vec4( .60,-.24, -1.02,.120);
  if(i==4) return vec4( .16, .30, -1.55,.150);
  return vec4(-.20,-.36,-1.70,.110);
}
// further out on a wide page, so nothing stands in front of it at the start and the end
vec4 kule(int i){ vec4 k=kulested(i); k.x*=uFlate.x>uFlate.y?1.4:1.; return k; }
vec4 kasse(int i){  // standing boxes: centre x, z, half width, height
  if(i==0) return vec4(-.95,-1.35,.15,.62);
  if(i==1) return vec4( .98,-1.55,.17,.95);
  if(i==2) return vec4( .92,  .10,.13,.50);
  return vec4(-1.02, .20,.16,.85);
}
vec3 merkefarge(int i){
  float m=mod(float(i),3.);
  return m<.5?vec3(1.,.44,.10):m<1.5?vec3(.50,.20,.98):vec3(.10,.62,.86);
}
float gulvhoyde(){ return uFlate.y*.5/uF; }

struct Treff{ float t; vec3 n; vec3 c; float glod; float blank; };

void gjenstander(vec3 o,vec3 d,inout Treff h){
  for(int i=0;i<6;i++){
    vec4 k=kule(i); vec3 q=o-k.xyz;
    float b=dot(q,d), e=b*b-dot(q,q)+k.w*k.w;
    if(e>0.){ float t=-b-sqrt(e); if(t>.002&&t<h.t){
      vec3 n=(q+d*t)/k.w;
      // printed: fine rings round the ball
      float r=n.y*22.; n=normalize(n+vec3(0.,.34*sin(r*3.1416),0.));
      h=Treff(t,n,merkefarge(i),0.,1.);
    } }
  }
  float g=gulvhoyde();
  for(int i=0;i<4;i++){
    vec4 k=kasse(i);
    vec3 c=vec3(k.x,g-k.w*.5,k.y), s=vec3(k.z,k.w*.5,k.z);
    vec3 m=1./d, a=m*(o-c), b=abs(m)*s, t1=-a-b, t2=-a+b;
    float tn=max(max(t1.x,t1.y),t1.z), tf=min(min(t2.x,t2.y),t2.z);
    if(tn<tf&&tn>.002&&tn<h.t){
      vec3 n=-sign(d)*step(t1.yzx,t1.xyz)*step(t1.zxy,t1.xyz);
      float y=(o+d*tn).y;
      n=normalize(n+vec3(0.,.30*sin(y*140.),0.)*(1.-abs(n.y)));
      h=Treff(tn,n,mix(merkefarge(i+1),vec3(.9,.87,.84),.25),0.,.4);
    }
  }
}

void skall(vec3 o,vec3 d,inout Treff h){
  float g=gulvhoyde();
  vec3 lo=vec3(-1.55,-g-1.05,-2.55), hi=vec3(1.55,g,1.75);
  vec3 t3=(mix(lo,hi,step(0.,d))-o)/d;
  float t=min(t3.x,min(t3.y,t3.z));
  if(t>=h.t) return;
  vec3 p=o+d*t, n=vec3(0.), c; vec2 u; float glod=0.;
  if(t==t3.y){
    n.y=-sign(d.y); u=p.xz;
    if(d.y>0.){                                   // floor: tiles
      vec2 r=abs(fract(u*4.)-.5);
      float bredd=.012+t*.008;
      float f=smoothstep(.5-bredd,.5,max(r.x,r.y));
      c=mix(mix(vec3(.30,.26,.38),vec3(.235,.20,.31),mod(floor(u.x*4.)+floor(u.y*4.),2.)),vec3(.62,.50,.80),f*.7);
    } else {                                      // ceiling: long lamps
      c=vec3(.10,.09,.14);
      glod=smoothstep(.09,.07,abs(abs(u.x)-.62))*smoothstep(.40,.38,abs(fract(u.y*1.1)-.5));
    }
  } else {
    if(t==t3.x){ n.x=-sign(d.x); u=p.zy; } else { n.z=-sign(d.z); u=p.xy; }
    float r=abs(fract(u.x*2.4)-.5);
    c=mix(vec3(.36,.28,.50),vec3(.17,.12,.26),smoothstep(.46,.49,r));
    c*=.72+.28*sin(u.y*120.)*exp(-t*1.2);          // printed layers in the wall
    glod=.8*smoothstep(.035,.02,abs(abs(fract(u.x*1.2+.25)-.5)))*step(-g*.9,u.y)*step(u.y,g*.55);
    c+=vec3(.5,.36,.5)*exp(-abs(abs(fract(u.x*1.2+.25)-.5))*9.)*smoothstep(1.3,.2,abs(u.y+g*.2)/g);
  }
  h=Treff(t,n,c,glod,0.);
}

const vec3 LAMPE=vec3(.35,-1.15,-1.05);
vec3 lyssett(vec3 p,vec3 d,Treff h){
  float g=gulvhoyde();
  vec3 l=LAMPE-p; float av=length(l); l/=av;
  float diff=max(dot(h.n,l),0.);
  // soft shadows from the balls, and from the block
  float sky=1.;
  for(int i=0;i<6;i++){
    vec4 k=kule(i); vec3 q=k.xyz-p; float b=dot(q,l);
    if(b>k.w*.9) sky*=mix(.25,1.,smoothstep(k.w*.75,k.w*1.5,length(q-l*b)));
  }
  vec3 T=vec3(uFlate*.5/uF,uT/uF*.5);
  vec3 q=abs(p-vec3(0.,0.,-T.z))-T;
  float naer=length(max(q,0.));
  sky*=mix(.45,1.,smoothstep(0.,.22,naer));
  // dark where things meet the floor
  float bunn=mix(.55,1.,smoothstep(0.,.16,abs(g-p.y)+step(.9,abs(h.n.y))));
  if(h.n.y<-.9) for(int i=0;i<4;i++){
    vec4 k=kasse(i); vec2 e=abs(p.xz-k.xy)-k.z;
    bunn*=mix(.35,1.,smoothstep(0.,.16,length(max(e,0.))));
  }
  float glans=pow(max(dot(reflect(d,h.n),l),0.),28.);
  vec3 c=h.c*(vec3(.62,.57,.74)*(.70-.30*h.n.y)+vec3(1.75,1.58,1.42)*diff*sky/(.55+av*av*.55))*bunn;
  c+=vec3(1.,.92,.85)*glans*.5*sky*h.blank;
  // light falling out of the tear on both sides
  float apen=mykt(.08,.3,uTid)*(1.-mykt(.7,.92,uTid));
  c+=h.c*vec3(1.,.50,.18)*apen*.9*exp(-dot(p.xy,p.xy)*1.2)*exp(-max(naer,0.)*1.8);
  return c+h.glod*vec3(1.,.93,.86);
}
vec3 taake(vec3 c,float t){ return mix(vec3(.26,.18,.38),c,exp(-t*.22)); }

// The room along a ray; hull distance in t. The floor mirrors what stands on it.
vec3 rom(vec3 o,vec3 d,Treff h){
  if(h.t>90.) skall(o,d,h);
  vec3 p=o+d*h.t;
  vec3 c=lyssett(p,d,h);
  if(h.n.y<-.9&&abs(p.y-gulvhoyde())<.002){
    vec3 r=reflect(d,vec3(0.,-1.,0.));
    Treff s=Treff(99.,vec3(0.),vec3(0.),0.,0.);
    vec3 op=p-vec3(0.,.001,0.);
    gjenstander(op,r,s); if(s.t>90.) skall(op,r,s);
    float fr=.16+.5*pow(1.-abs(d.y),4.);
    c=mix(c,taake(lyssett(op+r*s.t,r,s),s.t),fr);
  }
  return taake(c,h.t);
}

void main(){
  vec2 s=vec2(gl_FragCoord.x/uPt-uFlate.x*.5,uFlate.y*.5-gl_FragCoord.y/uPt);
  vec3 d=uRot*vec3(s,-uF);
  d+=2e-3*step(abs(d),vec3(1e-3));       // never exactly along an axis: 1/d is used below
  float lengde=length(d);
  vec3 o=uKam/uF, e=d/lengde;            // the room is measured in eye distances
  vec3 farge=vec3(0.);
  float igjen=1.;    // light still travelling
  float side=0.;     // how much of the real page shows
  bool ned=d.z<0.;
  float m=min(uFlate.x,uFlate.y);
  float lys=mykt(.0,.10,uTid)*(1.-mykt(.88,.985,uTid));

  Treff ting=Treff(99.,vec3(0.),vec3(0.),0.,0.);
  bool bak=uKam.z<-uT*.5;                // which side the light comes from: Print's room or the studio
  if(!bak) gjenstander(o,e,ting);
  float stopp=ting.t*uF/lengde;          // nearest thing, on the block's scale

  // does the ray meet the block at all?
  vec3 bh=vec3(uFlate*.5+2.,uT*.5+1.), bo=uKam+vec3(0.,0.,uT*.5);
  vec3 bi=1./d, ba=bi*bo, bb=abs(bi)*bh;
  float inn=max(max(-ba.x-bb.x,-ba.y-bb.y),-ba.z-bb.z), ut=min(min(-ba.x+bb.x,-ba.y+bb.y),-ba.z+bb.z);

  if(inn<ut&&ut>0.&&inn<stopp){
    float t0=(ned?-uKam.z:-uT-uKam.z)/d.z;       // the page on this side
    bool inne=uKam.z<0.&&uKam.z>-uT;             // the camera is between the walls
    float t=inne?0.:inn, slutt=min(ut,stopp);
    bool vegg=true;                              // may still meet a wall
    if(!inne&&t0>0.&&t0<=stopp){
      vec2 p=uKam.xy+d.xy*t0;
      float px=t0/uPt;                           // one canvas pixel at that distance
      float dekkR=clamp(.5+ramme(p)/px,0.,1.);
      if(dekkR>0.){
        float h=hull(p,ned?0.:1.);
        float dekk=dekkR*clamp(.5-h/px,0.,1.);
        // light leaking out along the edge
        float gl=.8*exp(-abs(h)/(m*(.006+.02*lys)))*lys;
        float skygge=.34*exp(-max(-h,0.)/(m*.05))*lys*mykt(.10,.30,uTid);
        skygge=max(skygge,.55*(1.-abs(uRot[2].z)));  // a page seen from the side is darker
        float vist=ned?uVist.x:uVist.y;
        farge+=igjen*dekk*(vec3(1.,.66,.30)*gl+(1.-vist)*(1.-skygge)*(1.-gl)*vec3(.97,.955,.93));
        side+=igjen*dekk*(1.-skygge)*(1.-gl)*vist;
        igjen*=1.-dekk;
        t=t0;
      }
    }
    bool ytre=!inne&&ramme(uKam.xy+d.xy*(t+.001))<.5;   // came in through the outside
    // from the studio the block is a flat screen: its depth is only seen through the tear
    if(igjen>.01&&t<slutt&&!(ytre&&uKam.z<-uT*.5)){
      // walk along the ray until it meets the wall, or leaves by the other side
      float rundt=max(length(d.xy),1.), k=0., h=0.;
      vec3 p=vec3(0.);
      vegg=false;
      for(int i=0;i<56;i++){
        p=uKam+d*t;
        if(t>=slutt){ if(!ytre) bak=ned; break; }
        k=clamp(-p.z/uT,0.,1.);
        h=hull(p.xy,k);
        if(h<.25||i==55){ vegg=true; break; }
        t+=max(h*.55/lengde*max(1.,.55*lengde/rundt),.0006);
      }
      if(vegg){
        vec3 n;
        float dyp=ned?k:1.-k;
        float skygge=1.;
        if(ytre) n=abs(p.x)*uFlate.y>abs(p.y)*uFlate.x?vec3(sign(p.x),0.,0.):vec3(0.,sign(p.y),0.);
        else {
          float el=m*.010;
          vec2 g=vec2(hull(p.xy+vec2(el,0.),k)-h,hull(p.xy+vec2(0.,el),k)-h)/el;
          float gz=(hull(p.xy,k)-hull(p.xy,k+.02))/(.02*uT);
          n=normalize(vec3(g,gz));
          skygge=.62+.38*mykt(0.,.10,min(k,1.-k)+.04);
        }
        // the printed layers: a groove between each, gone when too fine to see
        float bred=t/uPt*LAG/uT;
        float rille=sin(k*LAG*6.2832)*(1.-mykt(.25,.7,bred));
        n=normalize(n+vec3(0.,0.,.55*rille));
        skygge*=1.-.22*max(-cos(k*LAG*6.2832),0.)*(1.-mykt(.25,.7,bred));
        vec3 c=lagfarge(floor(k*LAG+.5)/LAG);
        vec3 l1=normalize(vec3((p.z>-uT*.5?-.45:.55)*uF,-.55*uF,(p.z>-uT*.5?.75:-1.55)*uF)-p);
        vec3 l2=normalize(vec3(uKam.x,uKam.y-.12*uF,uKam.z)-p);         // a lamp by the camera
        vec3 q=c*(.40+.66*max(dot(n,l1),0.)+vec3(1.,.90,.80)*.55*max(dot(n,l2),0.))*skygge;
        q+=pow(max(dot(reflect(e,n),l2),0.),24.)*.22*skygge;
        q+=vec3(1.,.50,.18)*.10*exp(-min(k,1.-k)*30.)*lys;
        farge+=igjen*q;
        igjen=0.;
      }
    }
  }
  if(igjen>.005) farge+=igjen*(bak?texture2D(uRom,gl_FragCoord.xy/(uFlate*uPt)).rgb:rom(o,e,ting));
  gl_FragColor=vec4(min(farge,vec3(1.)),clamp(1.-side,0.,1.));
}`;

export interface Tegner {
  /** `vist`: whether the browser shows Print and Studio itself; otherwise blank paper is drawn. */
  tegn(k: Kamera, flate: Flate, t: number, vist: readonly [boolean, boolean]): void;
  /** Canvas pixels per CSS pixel; lowered when the phone cannot keep up. */
  settTetthet(tetthet: number): void;
  frigi(): void;
}

function lagProgram(
  gl: WebGL2RenderingContext,
  [hjorner, piksel]: readonly [string, string],
): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, kode] of [
    [gl.VERTEX_SHADER, hjorner],
    [gl.FRAGMENT_SHADER, piksel],
  ] as const) {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, kode);
    gl.compileShader(sh);
    gl.attachShader(program, sh);
  }
  gl.linkProgram(program);
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  if (import.meta.env?.DEV)
    console.warn(
      'Rift:',
      gl.getAttachedShaders(program)?.map((s) => gl.getShaderInfoLog(s)),
    );
  return null;
}

/** null when the browser cannot draw this on a graphics card (`tving`: draw it anyway, for tests). */
export function lagTegner(lerret: HTMLCanvasElement, data: Romdata, tving = false): Tegner | null {
  const gl = lerret.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: !tving,
  });
  if (!gl) return null;
  const program = lagProgram(gl, [HJORNER, PIKSEL]);
  const romprogram = lagProgram(gl, ROMPROGRAM);
  if (!program || !romprogram) return null;
  const rom = lagRom(gl, data, romprogram);
  const trekant = gl.createVertexArray();
  gl.bindVertexArray(trekant);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const hjorne = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(hjorne);
  gl.vertexAttribPointer(hjorne, 2, gl.FLOAT, false, 0, 0);
  const u = (navn: string) => gl.getUniformLocation(program, navn);
  const sted = {
    flate: u('uFlate'),
    pt: u('uPt'),
    f: u('uF'),
    T: u('uT'),
    tid: u('uTid'),
    vist: u('uVist'),
    kam: u('uKam'),
    rot: u('uRot'),
    rom: u('uRom'),
  };
  let tetthet = 1;

  return {
    settTetthet: (v) => (tetthet = v),
    tegn(k, flate, t, vist) {
      const b = Math.round(flate.bredde * tetthet);
      const h = Math.round(flate.hoyde * tetthet);
      if (lerret.width !== b || lerret.height !== h) {
        lerret.width = b;
        lerret.height = h;
      }
      rom.tegn(k, flate, b, h);
      gl.useProgram(program);
      gl.bindVertexArray(trekant);
      gl.viewport(0, 0, b, h);
      gl.uniform1i(sted.rom, 0);
      gl.uniform2f(sted.flate, flate.bredde, flate.hoyde);
      gl.uniform1f(sted.pt, tetthet);
      gl.uniform1f(sted.f, brennvidde(flate));
      gl.uniform1f(sted.T, tykkelse(flate));
      gl.uniform1f(sted.tid, t);
      gl.uniform2f(sted.vist, vist[0] ? 1 : 0, vist[1] ? 1 : 0);
      gl.uniform3f(sted.kam, k.x, k.y, k.z);
      // rows of world→camera are the columns of camera→world
      gl.uniformMatrix3fv(sted.rot, false, rotasjon(k));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    frigi: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
