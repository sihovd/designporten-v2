/**
 * The scrap of the Print page that tears loose and dangles by a thread in the
 * rift (docs/design/studio.md, «The rift»). It is a small mesh with a real
 * picture of that bit of the page on it (utsnitt.ts). One draw call on top of the tear.
 */
import { brennvidde, FLIK_LOS, rotasjon, VARIGHET, type Flate, type Kamera } from './bane';

/** Where on the page the scrap sits: centre from the middle of the page, and size, CSS pixels. */
export function flikplass(flate: Flate) {
  const m = Math.min(flate.bredde, flate.hoyde);
  return { x: m * 0.05, y: -flate.hoyde * 0.2, bredde: m * 0.28, hoyde: m * 0.23 };
}

const KOLONNER = 14;
const RADER = 12;

/** `riften`: the uniforms and hull() of the tear, so the thread hangs from its real edge. */
export const flikprogram = (riften: string, helning: number) =>
  [
    `
precision highp float;
attribute vec3 p;            // place on the scrap, 0 to 1; z is 1 for the thread
uniform mat3 uTil;           // world to camera
uniform vec3 uKam;
uniform float uF, uTau;      // seconds since it came loose
uniform vec4 uPlass;
varying vec2 vP; varying float vLys, vTraad;
${riften}
void main(){
  float c=cos(${helning.toFixed(4)}), s=sin(${helning.toFixed(4)});
  float m=min(uFlate.x,uFlate.y);
  vec2 topp=uPlass.xy+vec2(-.32*uPlass.z,-.5*uPlass.w);
  // the edge of the tear beside the top corner
  vec2 lang=vec2(-s,c), tvers=vec2(c,s);
  vec2 q=lang*dot(topp,lang); float kant=0.;
  for(int i=0;i<40;i++){ float x=.012*m*float(i)-.10*m; if(hull(q-tvers*x,0.)>0.) kant=x; }
  vec2 feste=q-tvers*(kant+.012*m);
  float los=smoothstep(0.,.16,uTau);
  float demp=exp(-1.1*uTau);
  float sving=.85*demp*sin(7.2*uTau)+.10*sin(2.1*uTau);
  float vri=los*(1.05*demp*sin(4.3*uTau+.6)+.30);
  float traad=.13*m*los;
  vec2 ned=vec2(sin(sving),cos(sving));
  vec3 oppheng=vec3(mix(topp,feste+ned*traad,los),.02*m+.05*m*los);
  vec3 v;
  if(p.z>.5){
    vec3 fra=vec3(feste,.012*m);
    v=mix(fra,oppheng,p.y)+vec3((p.x-.5)*.0075*m,0.,0.)+vec3(.012*m*sin(p.y*3.1416)*demp,0.,0.);
    vLys=1.;
  } else {
    vec2 l=vec2((p.x-.18)*uPlass.z,p.y*uPlass.w);
    // curled a little, more at the free corner
    float b=los*(.10+.05*sin(6.*uTau));
    float r=p.x-.18+p.y*.5;
    float dyp=-b*r*r*uPlass.z;
    float cv=cos(vri), sv=sin(vri);
    vec3 d=vec3(l.x*cv+dyp*sv,l.y,dyp*cv-l.x*sv);
    float a=-sving*1.15*los-.35*los, ca=cos(a), sa=sin(a);
    v=oppheng+vec3(d.x*ca-d.y*sa,d.x*sa+d.y*ca,d.z);
    vLys=1.-.30*los*abs(sin(vri+b*r*2.));
  }
  vP=p.xy; vTraad=p.z;
  vec3 k=uTil*(v-uKam);
  gl_Position=vec4(k.x*2.*uF/uFlate.x,-k.y*2.*uF/uFlate.y,0.,-k.z);
}`,
    `
precision highp float;
uniform sampler2D uBit; uniform float uLos;
varying vec2 vP; varying float vLys, vTraad;
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
float rev(float x){ float i=floor(x); return mix(hash(i),hash(i+1.),x-i); }
void main(){
  if(vTraad>.5){ gl_FragColor=vec4(vec3(.93,.88,.80)*(.72+.28*sin(vP.y*90.+vP.x*5.)),1.); return; }
  // torn all the way round
  float e=min(min(vP.x-.10*rev(vP.y*7.)-.02*rev(vP.y*31.),1.-vP.x-.12*rev(vP.y*6.+40.)-.02*rev(vP.y*29.+7.)),
              min(vP.y-.09*rev(vP.x*8.+80.)-.02*rev(vP.x*33.),1.-vP.y-.13*rev(vP.x*6.+120.)-.02*rev(vP.x*30.+9.)));
  if(e<0.) discard;
  vec3 papir=vec3(.975,.96,.935);
  vec3 c=gl_FrontFacing?texture2D(uBit,vP).rgb:mix(papir,vec3(.56,.25,1.),.22+.10*sin(vP.y*70.));
  c=mix(c,papir,uLos*(1.-smoothstep(.008,.035,e)));     // white fibres along the edge
  gl_FragColor=vec4(c*vLys,1.);
}`,
  ] as const;

export interface Flik {
  tegn(k: Kamera, flate: Flate, t: number, settRift: (program: WebGLProgram) => void): void;
}

export function lagFlik(gl: WebGL2RenderingContext, program: WebGLProgram, bit: TexImageSource): Flik {
  const p: number[] = [];
  const rute = (x0: number, y0: number, x1: number, y1: number, z: number) =>
    p.push(x0, y0, z, x0, y1, z, x1, y0, z, x1, y0, z, x0, y1, z, x1, y1, z);
  for (let i = 0; i < 8; i++) rute(0, i / 8, 1, (i + 1) / 8, 1);
  for (let i = 0; i < KOLONNER; i++)
    for (let j = 0; j < RADER; j++) rute(i / KOLONNER, j / RADER, (i + 1) / KOLONNER, (j + 1) / RADER, 0);
  const nett = gl.createVertexArray();
  gl.bindVertexArray(nett);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(p), gl.STATIC_DRAW);
  const sted = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(sted);
  gl.vertexAttribPointer(sted, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  const bilde = gl.createTexture();
  gl.activeTexture(gl.TEXTURE3);
  gl.bindTexture(gl.TEXTURE_2D, bilde);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bit);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const u = (navn: string) => gl.getUniformLocation(program, navn);
  const uni = {
    til: u('uTil'),
    kam: u('uKam'),
    f: u('uF'),
    tau: u('uTau'),
    plass: u('uPlass'),
    bit: u('uBit'),
    los: u('uLos'),
  };
  return {
    tegn(k, flate, t, settRift) {
      // hangs on Print's side; gone from view once the camera is past it
      if (t < FLIK_LOS || k.z < Math.min(flate.bredde, flate.hoyde) * 0.08) return;
      gl.useProgram(program);
      settRift(program);
      const r = rotasjon(k);
      gl.uniformMatrix3fv(uni.til, true, r);
      gl.uniform3f(uni.kam, k.x, k.y, k.z);
      gl.uniform1f(uni.f, brennvidde(flate));
      const tau = Math.max(0, ((t - FLIK_LOS) * VARIGHET) / 1000);
      gl.uniform1f(uni.tau, tau);
      gl.uniform1f(uni.los, Math.min(1, tau * 8));
      const { x, y, bredde, hoyde } = flikplass(flate);
      gl.uniform4f(uni.plass, x, y, bredde, hoyde);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, bilde);
      gl.uniform1i(uni.bit, 3);
      gl.bindVertexArray(nett);
      gl.drawArrays(gl.TRIANGLES, 0, p.length / 3);
      gl.bindVertexArray(null);
    },
  };
}
