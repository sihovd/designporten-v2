/**
 * Draws the rift on one transparent canvas that lies above the two pages: the
 * tear with its printed layers, the room behind the page and the light. Where
 * a page itself is in view the canvas is clear, so the browser shows the real
 * page there. One triangle, one short program, no library.
 */
import { brennvidde, HELNING, rotasjon, tykkelse, type Flate, type Kamera } from './bane';

const HJORNER = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

const PIKSEL = `
precision highp float;
uniform vec2 uFlate;   // the page, CSS pixels
uniform float uPt;     // canvas pixels per CSS pixel
uniform float uF, uT, uTid, uFart;
uniform vec3 uKam;
uniform mat3 uRot;     // camera to world
const float LAG = 36.;

float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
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
  float L=uFlate.y*.47*mykt(-.01,.15,uTid+.03-.05*k);
  float apen=mykt(.08+.07*k,.37+.05*k,uTid);
  float lukk=mykt(.66+.14*k,.82+.13*k,uTid);
  float a=(m*.004+m*.30*apen*apen*(1.-.45*sin(3.1416*k)))*(1.-lukk);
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

vec3 rom(vec3 d){
  float a=atan(d.x,-d.z);          // 0 straight through, ±pi back towards the block
  float h=d.y;
  float mot=.5+.5*cos(a);
  vec3 c=mix(vec3(.055,.045,.085),vec3(.090,.060,.075),mot);
  // the light on the other side, and a cooler one behind the turn
  c+=vec3(1.,.48,.16)*.80*exp(-a*a*4.5-h*h*9.)*(1.-.75*mykt(.52,.72,uTid));
  float b=abs(a)-1.75;
  c+=vec3(.40,.18,.95)*.55*exp(-b*b*2.4-h*h*4.5);
  float e=abs(a)-3.1416;
  c+=vec3(.12,.50,.72)*.30*exp(-e*e*1.6-h*h*3.);
  // level lines, the layers of everything not printed yet
  float n=h*13.+1.5*sin(a*2.+.6)+.9*sin(a*5.-h*3.)+.5*sin(a*9.+h*7.+2.);
  float fl=abs(fract(n)-.5);
  float br=.035+.05*uFart;
  float linje=smoothstep(br,0.,fl)*(.35+.65*hash(floor(n+.5)));
  c+=linje*mix(vec3(1.,.62,.32),vec3(.55,.42,1.),mykt(.5,1.7,abs(a)))*.42*exp(-h*h*2.5);
  // dust, drawn out along the turn
  for(int i=0;i<3;i++){
    float fi=float(i);
    float n=26.+fi*17.;
    vec2 g=vec2(a*n/(1.+uFart*(2.2+fi)),h*n+fi*7.3);
    vec2 id=floor(g), r=fract(g)-.5;
    float t=hash2(id+fi*19.);
    vec2 o=vec2(hash2(id+3.1),hash2(id+8.7))-.5;
    float st=.05+.06*hash2(id+5.);
    float l=length((r-o*.7)*vec2(1.,1.));
    c+=mix(vec3(1.,.72,.45),vec3(.72,.66,1.),hash2(id+1.7))*step(.80,t)*smoothstep(st,0.,l)*(.9-.2*fi);
  }
  return c;
}

void main(){
  vec2 s=vec2(gl_FragCoord.x/uPt-uFlate.x*.5,uFlate.y*.5-gl_FragCoord.y/uPt);
  vec3 d=uRot*vec3(s,-uF);
  float lengde=length(d);
  vec3 farge=vec3(0.);
  float igjen=1.;    // light still travelling
  float side=0.;     // how much of the real page shows
  float ned=d.z<0.?1.:0.;
  float forH=1e4;    // the tear in the layer just passed
  bool inne=false;   // the ray has entered the block
  float m=min(uFlate.x,uFlate.y);
  float lys=mykt(.0,.10,uTid)*(1.-mykt(.90,.985,uTid));

  if(abs(d.z)>1e-4) for(int i=0;i<int(LAG);i++){
    float k=float(i)/(LAG-1.);
    if(ned<.5) k=1.-k;
    float t=(-uT*k-uKam.z)/d.z;
    if(t<=.004) { continue; }
    vec2 p=uKam.xy+d.xy*t;
    float px=t/uPt;   // one canvas pixel at that distance
    float r=ramme(p);
    float dekkR=clamp(.5+r/px,0.,1.);
    if(dekkR<=0.) { forH=1e4; continue; }
    float h=hull(p,k);
    float dekk=dekkR*clamp(.5-h/px,0.,1.);
    bool forside=i==0;   // the page itself
    // light leaking out along the edge
    float glo=exp(-abs(h)/(m*(.006+.02*lys)))*lys;
    if(forside){
      float skygge=.34*exp(-max(-h,0.)/(m*.05))*lys*mykt(.10,.34,uTid);
      float vri=1.-abs(uRot[2].z);  // a page seen from the side is darker
      skygge=max(skygge,.42*vri);
      float gl=glo*.8;
      farge+=igjen*dekk*vec3(1.,.66,.30)*gl;
      side+=igjen*dekk*(1.-skygge)*(1.-gl);
      igjen*=1.-dekk;
      inne=true;
    } else if(dekk>0.){
      vec3 c=lagfarge(k);
      float ao;
      if(forH>9e3||!inne) ao=.62;             // the side of the block
      else ao=mix(.26,1.08,clamp(forH/(m*.045),0.,1.));
      float kant=exp(-abs(h)/(m*.004+px*1.2));
      c=c*ao*(.62+.38*exp(-t*lengde/uF*.35))+kant*.30*(c+.25);
      c+=vec3(1.,.50,.18)*glo*.22;
      farge+=igjen*dekk*c;
      igjen*=1.-dekk;
    }
    forH=h;
    if(igjen<.01) break;
  }
  if(igjen>.005){
    vec3 c=rom(d/lengde);
    farge+=igjen*c;
  }
  float a=1.-side;
  gl_FragColor=vec4(min(farge,vec3(1.)),clamp(a,0.,1.));
}`;

export interface Tegner {
  tegn(k: Kamera, flate: Flate, t: number, fart: number): void;
  /** Canvas pixels per CSS pixel; lowered when the phone cannot keep up. */
  settTetthet(tetthet: number): void;
  frigi(): void;
}

/** null when the browser cannot draw this on a graphics card (or `tving` is off). */
export function lagTegner(lerret: HTMLCanvasElement, tving = false): Tegner | null {
  const gl = lerret.getContext('webgl', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
    failIfMajorPerformanceCaveat: !tving,
  });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, kode] of [
    [gl.VERTEX_SHADER, HJORNER],
    [gl.FRAGMENT_SHADER, PIKSEL],
  ] as const) {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, kode);
    gl.compileShader(sh);
    gl.attachShader(program, sh);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (import.meta.env?.DEV || tving)
      console.warn(
        'Rift:',
        gl.getAttachedShaders(program)?.map((s) => gl.getShaderInfoLog(s)),
      );
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  const u = (navn: string) => gl.getUniformLocation(program, navn);
  const sted = {
    flate: u('uFlate'),
    pt: u('uPt'),
    f: u('uF'),
    T: u('uT'),
    tid: u('uTid'),
    fart: u('uFart'),
    kam: u('uKam'),
    rot: u('uRot'),
  };
  let tetthet = 1;

  return {
    settTetthet: (v) => (tetthet = v),
    tegn(k, flate, t, fart) {
      const b = Math.round(flate.bredde * tetthet);
      const h = Math.round(flate.hoyde * tetthet);
      if (lerret.width !== b || lerret.height !== h) {
        lerret.width = b;
        lerret.height = h;
      }
      gl.viewport(0, 0, b, h);
      gl.uniform2f(sted.flate, flate.bredde, flate.hoyde);
      gl.uniform1f(sted.pt, tetthet);
      gl.uniform1f(sted.f, brennvidde(flate));
      gl.uniform1f(sted.T, tykkelse(flate));
      gl.uniform1f(sted.tid, t);
      gl.uniform1f(sted.fart, fart);
      gl.uniform3f(sted.kam, k.x, k.y, k.z);
      // rows of world→camera are the columns of camera→world
      gl.uniformMatrix3fv(sted.rot, false, rotasjon(k));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    frigi: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}
