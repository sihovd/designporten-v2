/**
 * Tegner båndene med WebGL. Hvert bånd er én trekantstripe; lys, glans, bakside og
 * kantuskarphet (dybde) regnes ut per piksel i shaderen. Det erstatter SVG-filtrene og
 * blandingsmodusene i MorphForge runde 2, som var den målte kostnaden der.
 *
 * Finnes ikke WebGL, returnerer lagTegner null og siden går i stille modus med ferdige bilder.
 */
import { Tilstand } from '../motor/motor';
import { ANTALL, N } from '../motor/typer';

const VS = `
attribute vec2 a_pos;
attribute vec2 a_ret;
attribute float a_v;
attribute vec4 a_farge;
attribute vec4 a_par; // vridning, glans, mykhet, halvbredde
attribute float a_side;
attribute float a_ende;
uniform vec2 u_visning;
uniform vec2 u_flytt;
uniform mediump float u_modus;
varying float v_v;
varying vec4 v_farge;
varying vec4 v_par;
varying float v_side;
varying float v_ende;
void main() {
  vec2 p = a_pos + u_flytt;
  vec4 par = a_par;
  if (u_modus > 0.5) {
    p += a_ret * a_v * 9.0 + vec2(-7.0, 13.0);
    par.w += 9.0;
    par.z += 15.0;
  }
  v_v = a_v;
  v_farge = a_farge;
  v_par = par;
  v_side = a_side;
  v_ende = a_ende;
  gl_Position = vec4(p.x / u_visning.x * 2.0 - 1.0, 1.0 - p.y / u_visning.y * 2.0, 0.0, 1.0);
}`;

const FS = `
precision mediump float;
uniform float u_modus;
uniform float u_styrke;
uniform float u_px;
varying float v_ende;
varying float v_v;
varying vec4 v_farge;
varying vec4 v_par;
varying float v_side;
void main() {
  float d = (1.0 - abs(v_v)) * v_par.w;
  // Kantene glattes her (ikke med MSAA, som er dyrt uten GPU): langs sidene og ved endene.
  float kant = smoothstep(0.0, max(v_par.z, u_px), d) * smoothstep(0.0, u_px, v_ende);
  if (u_modus > 0.5) {
    float al = kant * kant * u_styrke * v_farge.a * 0.2;
    gl_FragColor = vec4(vec3(0.24, 0.1, 0.06) * al, al);
    return;
  }
  float glans = v_par.y;
  float vinkel = v_par.x + v_v * 0.62 * glans;
  float lys = 0.5 + 0.5 * cos(vinkel - 0.3);
  float skygg = mix(1.0, 0.62 + 0.46 * lys + v_v * v_side * 0.13, glans);
  vec3 farge = v_farge.rgb * skygg;
  float bak = (1.0 - smoothstep(-0.25, 0.1, cos(v_par.x))) * glans;
  farge = mix(farge, farge * vec3(0.8, 0.66, 0.82), bak);
  farge *= 1.0 + 0.022 * glans * sin(v_v * v_par.w * 0.85) / (1.0 + v_par.z * 0.5);
  farge += vec3(1.0, 0.96, 0.9) * pow(lys, 16.0) * 0.26 * glans;
  float al = kant * v_farge.a;
  gl_FragColor = vec4(farge * al, al);
}`;

const FLYT = 15; // tall per hjørne
const LX = 0.6;
const LY = -0.8; // lyset står oppe til høyre

export interface Tegner {
  tegn(t: Tilstand, bredde: number, hoyde: number, flyttY: number, skygger: boolean): void;
  storrelse(bredde: number, hoyde: number, dpr: number): void;
  tapt(): boolean;
}

export function lagTegner(lerret: HTMLCanvasElement): Tegner | null {
  const gl = lerret.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const lag = (type: number, kilde: string): WebGLShader | null => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, kilde);
    gl.compileShader(s);
    if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s;
    console.warn('Shader:', gl.getShaderInfoLog(s));
    return null;
  };
  const vs = lag(gl.VERTEX_SHADER, VS);
  const fs = lag(gl.FRAGMENT_SHADER, FS);
  const prog = gl.createProgram();
  if (!vs || !fs || !prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn('Program:', gl.getProgramInfoLog(prog));
    return null;
  }
  gl.useProgram(prog);

  const data = new Float32Array(ANTALL * N * 2 * FLYT);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  const B = FLYT * 4;
  const attr = (navn: string, antall: number, forskyv: number): void => {
    const loc = gl.getAttribLocation(prog, navn);
    if (loc < 0) return;
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, antall, gl.FLOAT, false, B, forskyv * 4);
  };
  attr('a_pos', 2, 0);
  attr('a_ret', 2, 2);
  attr('a_v', 1, 4);
  attr('a_farge', 4, 5);
  attr('a_par', 4, 9);
  attr('a_side', 1, 13);
  attr('a_ende', 1, 14);
  const uVisning = gl.getUniformLocation(prog, 'u_visning');
  const uFlytt = gl.getUniformLocation(prog, 'u_flytt');
  const uModus = gl.getUniformLocation(prog, 'u_modus');
  const uStyrke = gl.getUniformLocation(prog, 'u_styrke');
  const uPx = gl.getUniformLocation(prog, 'u_px');
  const lengde = new Float32Array(N);
  let piksel = 1;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.DEPTH_TEST);

  let mistet = false;
  lerret.addEventListener('webglcontextlost', (ev) => {
    ev.preventDefault();
    mistet = true;
  });

  const rekke = Array.from({ length: ANTALL }, (_, i) => i);

  return {
    tapt: () => mistet,
    storrelse(bredde, hoyde, dpr) {
      piksel = 1.25 / dpr;
      const w = Math.max(1, Math.round(bredde * dpr));
      const h = Math.max(1, Math.round(hoyde * dpr));
      if (lerret.width !== w || lerret.height !== h) {
        lerret.width = w;
        lerret.height = h;
      }
      gl.viewport(0, 0, w, h);
    },
    tegn(t, bredde, hoyde, flyttY, skygger) {
      let o = 0;
      for (let b = 0; b < ANTALL; b++) {
        const f = t.baand[b];
        const rgb = t.rgb[b];
        // Avstand langs båndet til nærmeste ende. Lukkede bånd (endene møtes) har ingen ende å glatte.
        lengde[0] = 0;
        for (let j = 1; j < N; j++) lengde[j] = lengde[j - 1] + Math.hypot(f.c[j * 2] - f.c[j * 2 - 2], f.c[j * 2 + 1] - f.c[j * 2 - 1]);
        const total = lengde[N - 1];
        const lukket = Math.hypot(f.c[0] - f.c[N * 2 - 2], f.c[1] - f.c[N * 2 - 1]) < 1.5;
        for (let j = 0; j < N; j++) {
          const ende = lukket ? 1e4 : Math.min(lengde[j], total - lengde[j]);
          // Et bånd sett rett fra kanten har fortsatt litt tykkelse, så det ikke blir prikkete.
          const c0 = Math.cos(f.tw[j]);
          const cw = (c0 < 0 ? -1 : 1) * Math.sqrt(c0 * c0 + 0.0045);
          const hx = f.h[j * 2];
          const hy = f.h[j * 2 + 1];
          const hl = Math.hypot(hx, hy);
          const rx = hl > 1e-4 ? hx / hl : 0;
          const ry = hl > 1e-4 ? hy / hl : 0;
          const fortegn = Math.max(-1, Math.min(1, c0 * 5));
          const hw = hl * Math.abs(cw);
          const side = (rx * LX + ry * LY) * fortegn;
          for (let k = 0; k < 2; k++) {
            const v = k === 0 ? 1 : -1;
            data[o++] = f.c[j * 2] + hx * cw * v;
            data[o++] = f.c[j * 2 + 1] + hy * cw * v;
            data[o++] = rx * fortegn;
            data[o++] = ry * fortegn;
            data[o++] = v;
            data[o++] = rgb[j * 3];
            data[o++] = rgb[j * 3 + 1];
            data[o++] = rgb[j * 3 + 2];
            data[o++] = f.a[j];
            data[o++] = f.tw[j];
            data[o++] = f.glans;
            data[o++] = f.myk;
            data[o++] = hw;
            data[o++] = side;
            data[o++] = ende;
          }
        }
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(uVisning, bredde, hoyde);
      gl.uniform2f(uFlytt, 0, -flyttY);
      gl.uniform1f(uPx, piksel);
      rekke.sort((a, b) => t.baand[a].z - t.baand[b].z || a - b);
      for (const b of rekke) {
        const f = t.baand[b];
        if (skygger && f.skygge > 0.02) {
          gl.uniform1f(uModus, 1);
          gl.uniform1f(uStyrke, f.skygge);
          gl.drawArrays(gl.TRIANGLE_STRIP, b * N * 2, N * 2);
        }
        gl.uniform1f(uModus, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, b * N * 2, N * 2);
      }
    },
  };
}
