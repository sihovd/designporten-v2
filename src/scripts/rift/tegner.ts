/**
 * Draws the rift on one transparent canvas that lies above the two pages: the
 * tear with its printed layers and the light coming out of it, the two rooms it
 * joins (rom.ts) and the scrap of the page that hangs in it (flik.ts). Where a page itself is in view the canvas
 * is clear, so the browser shows the real page there. No library.
 */
import {
  brennvidde,
  dempet,
  HELNING,
  puls,
  revne,
  rotasjon,
  skinn,
  tykkelse,
  type Flate,
  type Kamera,
  type Omrade,
  type Side,
} from './bane';
import { flikprogram, lagFlik } from './flik';
import { lagRommene, ROMPROGRAM, type Romdata } from './rom';

const HJORNER = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

/** The shape of the tear: shared by the tear itself and the scrap that hangs in it (flik.ts). */
const REVNE = `
uniform vec2 uFlate;    // the page, CSS pixels
uniform float uLengde;  // how far the tear has run
uniform vec2 uBredde, uApen;   // opening at the old page's face and at the new one's
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
// straight pieces between random points: torn, not wavy
float rev(float x,float fro){ float i=floor(x); return mix(hash(i+fro),hash(i+1.+fro),x-i)*2.-1.; }
// the same, rounded
float bol(float x,float fro){ float i=floor(x), r=x-i; return mix(hash(i+fro),hash(i+1.+fro),r*r*(3.-2.*r))*2.-1.; }

// How far inside the tear p is, in pixels (negative in the material). k: 0 old page, 1 new page.
float hull(vec2 p,float k){
  float c=cos(${HELNING.toFixed(4)}), s=sin(${HELNING.toFixed(4)});
  vec2 q=vec2(c*p.x+s*p.y,-s*p.x+c*p.y);
  float m=min(uFlate.x,uFlate.y);
  float L=uFlate.y*.47*uLengde;
  float a=m*(.004*mix(uApen.x,uApen.y,k)+.30*mix(uBredde.x,uBredde.y,k)*(1.-.22*sin(3.1416*k)));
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
`;

const PIKSEL = `
precision highp float;
uniform float uPt;     // canvas pixels per CSS pixel
uniform float uF, uT, uTid;
uniform vec3 uKam;
uniform mat3 uRot;     // camera to world
uniform vec2 uVist;    // whether the browser shows the old and the new page itself
uniform sampler2D uFra, uTil;  // the two rooms, already drawn for this camera (rom.ts)
uniform float uSkinn, uPuls, uDempet;  // light through the tear, steady and in pulses; the first room's lamps going down
uniform float uSnudd;   // 1 on the way from Studio to Print: the colours lie the other way
const float LAG = 40.;   // printed layers through the block
${REVNE}
float mykt(float a,float b,float x){ return smoothstep(a,b,x); }
float ramme(vec2 p){ vec2 d=uFlate*.5-abs(p); return min(d.x,d.y); }

// Paper at both faces, the two areas' colours through the thickness.
vec3 lagfarge(float k){
  k=mix(k,1.-k,uSnudd);
  vec3 papir=vec3(.98,.965,.94), lilla=vec3(.56,.25,1.), bla=vec3(.12,.66,.90), oransje=vec3(1.,.47,.12);
  vec3 c=mix(papir,lilla,mykt(.03,.20,k));
  c=mix(c,bla,mykt(.28,.50,k));
  c=mix(c,oransje,mykt(.56,.78,k));
  return mix(c,papir,mykt(.90,1.,k));
}

// Light in the air: from a lamp on the far side, through the tear and out into the room
// the camera is in. fram: 1 out of the old page, -1 out of the new one.
vec3 straaler(vec3 d,float lengde,float fram,float korn){
  float plan=fram>0.?0.:-uT, k=fram>0.?0.:1., m=min(uFlate.x,uFlate.y);
  float rekke=1.5*uF;
  // the lamp sweeps slowly from side to side
  vec3 lampe=vec3(.16*uF*sin(uTid*9.),.10*uF*cos(uTid*7.),plan-fram*(uT+.42*uF));
  float a=(plan-uKam.z)/d.z, b=(plan+fram*rekke-uKam.z)/d.z;
  float t0=max(min(a,b),0.), t1=max(max(a,b),0.);
  if(fram*(uKam.z-plan)<0.) return vec3(0.);
  if(d.z*fram>0.) t1=min(t1,3.*uF/lengde); else t1=a;    // stops at the page
  float sum=0.;
  for(int i=0;i<12;i++){
    vec3 p=uKam+d*mix(t0,t1,(float(i)+korn)/12.);
    float h=fram*(p.z-plan);
    vec3 r=p-lampe;
    vec2 q=lampe.xy+r.xy*((plan-lampe.z)/r.z);          // where this light came through
    float inne=smoothstep(-.004*m,.012*m,hull(q,k));
    // uneven, like dust
    sum+=inne*(.72+.28*rev(atan(q.y,q.x+.3*m)*9.+uTid*6.,21.))*exp(-h/rekke*2.6);
  }
  float tykt=sum/12.*(t1-t0)*lengde/uF;
  return tykt*mix(vec3(1.,.72,.42),vec3(.78,.62,1.),fram>0.?.55:.8);
}

void main(){
  vec2 s=vec2(gl_FragCoord.x/uPt-uFlate.x*.5,uFlate.y*.5-gl_FragCoord.y/uPt);
  vec3 d=uRot*vec3(s,-uF);
  d+=2e-3*step(abs(d),vec3(1e-3));       // never exactly along an axis: 1/d is used below
  vec2 sted=gl_FragCoord.xy/(uFlate*uPt);
  float lengde=length(d);
  vec3 e=d/lengde;
  vec3 farge=vec3(0.);
  float igjen=1.;    // light still travelling
  float side=0.;     // how much of the real page shows
  bool ned=d.z<0.;
  float m=min(uFlate.x,uFlate.y);
  float lys=min(1.,uSkinn+.4*uPuls);

  bool bak=uKam.z<-uT*.5;                // which side the light comes from: the first room or the second

  // does the ray meet the block at all?
  vec3 bh=vec3(uFlate*.5+2.,uT*.5+1.), bo=uKam+vec3(0.,0.,uT*.5);
  vec3 bi=1./d, ba=bi*bo, bb=abs(bi)*bh;
  float inn=max(max(-ba.x-bb.x,-ba.y-bb.y),-ba.z-bb.z), ut=min(min(-ba.x+bb.x,-ba.y+bb.y),-ba.z+bb.z);

  if(inn<ut&&ut>0.){
    float t0=(ned?-uKam.z:-uT-uKam.z)/d.z;       // the page on this side
    bool inne=uKam.z<0.&&uKam.z>-uT;             // the camera is between the walls
    float t=inne?0.:inn, slutt=ut;
    bool vegg=true;                              // may still meet a wall
    if(!inne&&t0>0.){
      vec2 p=uKam.xy+d.xy*t0;
      float px=t0/uPt;                           // one canvas pixel at that distance
      float dekkR=clamp(.5+ramme(p)/px,0.,1.);
      if(dekkR>0.){
        float h=hull(p,ned?0.:1.);
        // printed shut: whole, also where a canvas pixel is wider than the seam
        float dekk=dekkR*max(clamp(.5-h/px,0.,1.),step(ned?uApen.x:uApen.y,0.));
        // light leaking out along the edge
        float gl=.8*exp(-abs(h)/(m*(.006+.02*lys)))*lys;
        float skygge=.34*exp(-max(-h,0.)/(m*.05))*lys*mykt(.02,.3,uBredde.x+uBredde.y);
        skygge=max(skygge,.55*(1.-abs(uRot[2].z)));  // a page seen from the side is darker
        float vist=ned?uVist.x:uVist.y;
        farge+=igjen*dekk*(vec3(1.,.66,.30)*gl+(1.-vist)*(1.-skygge)*(1.-gl)*vec3(.97,.955,.93));
        side+=igjen*dekk*(1.-skygge)*(1.-gl)*vist;
        igjen*=1.-dekk;
        t=t0;
      }
    }
    bool ytre=!inne&&ramme(uKam.xy+d.xy*(t+.001))<.5;   // came in through the outside
    // from outside the block is a flat screen: its depth is only seen through the tear
    if(igjen>.01&&t<slutt&&!ytre){
      // walk along the ray until it meets the wall, or leaves by the other side
      float rundt=max(length(d.xy),1.), k=0., h=0.;
      vec3 p=vec3(0.);
      vegg=false;
      for(int i=0;i<56;i++){
        p=uKam+d*t;
        if(t>=slutt){ bak=ned; break; }
        k=clamp(-p.z/uT,0.,1.);
        h=hull(p.xy,k);
        if(h<.25||i==55){ vegg=true; break; }
        t+=max(h*.55/lengde*max(1.,.55*lengde/rundt),.0006);
      }
      if(vegg){
        vec3 n;
        float dyp=ned?k:1.-k;
        float skygge=1.;
        {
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
  if(igjen>.005) farge+=igjen*(bak?texture2D(uTil,sted).rgb:texture2D(uFra,sted).rgb*mix(vec3(1.),vec3(.30,.27,.40),uDempet));
  if(uKam.z>0.) side*=1.-.38*uDempet;
  if(uSkinn+uPuls>.004&&(uKam.z>0.||uKam.z<-uT)){
    float korn=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
    vec3 l=straaler(d,lengde,uKam.z>0.?1.:-1.,korn)*(uSkinn*(uKam.z>0.?.9:.6)+uPuls*4.2);
    l=1.-exp(-l*1.6);
    // laid over everything, the real page too
    farge=farge*(1.-l)+l; side*=1.-max(l.r,max(l.g,l.b));
  }
  gl_FragColor=vec4(min(farge,vec3(1.)),clamp(1.-side,0.,1.));
}`;

export interface Tegner {
  /** `vist`: whether the browser shows the old and the new page itself; otherwise blank paper is drawn. */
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
export function lagTegner(
  lerret: HTMLCanvasElement,
  data: Record<Side, Romdata>,
  bit: TexImageSource | null,
  fraOmrade: Omrade,
  tving = false,
): Tegner | null {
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
  const rom = lagRommene(gl, data, romprogram);
  const fp = bit && lagProgram(gl, flikprogram(REVNE, HELNING));
  const flik = bit && fp ? lagFlik(gl, fp, bit) : null;
  const trekant = gl.createVertexArray();
  gl.bindVertexArray(trekant);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const hjorne = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(hjorne);
  gl.vertexAttribPointer(hjorne, 2, gl.FLOAT, false, 0, 0);
  const steder = (p: WebGLProgram, navn: readonly string[]) =>
    Object.fromEntries(navn.map((n) => [n, gl.getUniformLocation(p, n)])) as Record<
      string,
      WebGLUniformLocation | null
    >;
  const u = steder(program, [
    'uPt',
    'uF',
    'uT',
    'uTid',
    'uKam',
    'uRot',
    'uVist',
    'uFra',
    'uTil',
    'uSkinn',
    'uPuls',
    'uDempet',
    'uSnudd',
  ]);
  const REVNEN = ['uFlate', 'uLengde', 'uBredde', 'uApen'];
  const revnesteder = new Map([program, ...(fp ? [fp] : [])].map((p) => [p, steder(p, REVNEN)]));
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
      const f = brennvidde(flate);
      const T = tykkelse(flate);
      const r = revne(t);
      const settRift = (p: WebGLProgram) => {
        const s = revnesteder.get(p) ?? {};
        gl.uniform2f(s.uFlate ?? null, flate.bredde, flate.hoyde);
        gl.uniform1f(s.uLengde ?? null, r.lengde);
        gl.uniform2f(s.uBredde ?? null, ...r.bredde);
        gl.uniform2f(s.uApen ?? null, ...r.apen);
      };
      // only the rooms that can be seen: the one the camera is in, and the other while the tear is open
      if (k.z > -T || r.bredde[0] > 0) rom.tegn('fra', k, flate, b, h);
      if (k.z < 0 || r.lengde > 0) rom.tegn('til', k, flate, b, h);
      gl.useProgram(program);
      gl.bindVertexArray(trekant);
      gl.viewport(0, 0, b, h);
      settRift(program);
      gl.uniform1i(u.uFra ?? null, 0);
      gl.uniform1i(u.uTil ?? null, 1);
      gl.uniform1f(u.uSnudd ?? null, fraOmrade === 'studio' ? 1 : 0);
      gl.uniform1f(u.uPt ?? null, tetthet);
      gl.uniform1f(u.uF ?? null, f);
      gl.uniform1f(u.uT ?? null, T);
      gl.uniform1f(u.uTid ?? null, t);
      gl.uniform1f(u.uSkinn ?? null, skinn(t));
      gl.uniform1f(u.uPuls ?? null, puls(t));
      gl.uniform1f(u.uDempet ?? null, dempet(t));
      gl.uniform2f(u.uVist ?? null, vist[0] ? 1 : 0, vist[1] ? 1 : 0);
      gl.uniform3f(u.uKam ?? null, k.x, k.y, k.z);
      // rows of world→camera are the columns of camera→world
      gl.uniformMatrix3fv(u.uRot ?? null, false, rotasjon(k));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      flik?.tegn(k, flate, t, settRift);
    },
    frigi: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
