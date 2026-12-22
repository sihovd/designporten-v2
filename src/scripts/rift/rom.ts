/**
 * The two rooms the rift joins (docs/design/studio.md, «The rift»): Print's
 * workshop and the design studio, small 3D models with their light baked into
 * one picture each, made by verktoy/studiorom/. In both the page is a screen on
 * the desk, so that screen's frame and stand are made here, in the shape of the
 * page. Each room is drawn to a texture that the rift's own program looks up.
 */
import { brennvidde, rotasjon, tykkelse, type Flate, type Kamera } from './bane';

export interface Romdata {
  punkter: Int16Array;
  atlas: Uint16Array;
  trekanter: Uint16Array | Uint32Array;
  grupper: Uint8Array;
  bilde: ImageBitmap;
}

/** The middle screen in metres: as large as fits between its neighbours. */
export const SKJERM = { bredde: 0.62, hoyde: 0.6 };
const BORD = -0.38;

/** CSS pixels per metre in the studio. */
export const meter = (f: Flate) => Math.max(f.bredde / SKJERM.bredde, f.hoyde / SKJERM.hoyde);

/** Unpacks rom.bin: three counts, then x, y and z (quarter millimetres), atlas u and v, triangles, groups. */
export function lesNett(data: ArrayBuffer): Omit<Romdata, 'bilde'> {
  const [n = 0, m = 0, bytes = 2] = new Uint32Array(data, 0, 3);
  const flett = <T extends Int16Array | Uint16Array>(fra: T, til: T, akser: number) => {
    for (let a = 0; a < akser; a++) for (let i = 0; i < n; i++) til[i * akser + a] = fra[a * n + i] as number;
    return til;
  };
  let sted = 12;
  const punkter = flett(new Int16Array(data, sted, n * 3), new Int16Array(n * 3), 3);
  sted += n * 6;
  const atlas = flett(new Uint16Array(data, sted, n * 2), new Uint16Array(n * 2), 2);
  sted += n * 4;
  // sliced, because four-byte numbers may start in the middle of a word
  const indekser = data.slice(sted, sted + m * bytes);
  const trekanter = bytes === 4 ? new Uint32Array(indekser) : new Uint16Array(indekser);
  sted += m * bytes;
  return { punkter, atlas, trekanter, grupper: new Uint8Array(data, sted, n) };
}

export async function hentRom(nett: string, bilde: string): Promise<Romdata> {
  const hent = async (adresse: string) => {
    const svar = await fetch(adresse);
    if (!svar.ok || !svar.body) throw new Error(`Rift: ${svar.status}`);
    return svar;
  };
  const [data, atlas] = await Promise.all([
    hent(nett).then((s) =>
      new Response(
        (s.body as ReadableStream<BufferSource>).pipeThrough(new DecompressionStream('gzip')),
      ).arrayBuffer(),
    ),
    hent(bilde)
      .then((s) => s.blob())
      .then((b) => createImageBitmap(b)),
  ]);
  return { ...lesNett(data), bilde: atlas };
}

const PUNKT = `
attribute vec3 sted; attribute vec2 atlas; attribute float gruppe;
uniform mat4 uSe; uniform float uInn;
varying vec2 vAtlas; varying float vBak;
void main(){
  vec3 p=sted; vBak=p.y;
  p.x+=gruppe>1.5?-uInn:gruppe>.5?uInn:0.;   // the side screens, closer together on a narrow page
  vAtlas=vec2(atlas.x,1.-atlas.y); gl_Position=uSe*vec4(p,1.);
}`;
const FARGE = `
precision mediump float;
uniform sampler2D uAtlas; uniform float uSkjerm, uKlipp;
varying vec2 vAtlas; varying float vBak;
void main(){
  if(vBak*uKlipp>0.) discard;   // seen through the tear from behind: only what is in front of the screen
  gl_FragColor=vec4(uSkjerm>.5?vec3(.045,.042,.044)*vAtlas.x:texture2D(uAtlas,vAtlas).rgb,1.);
}`;

export type Side = 'print' | 'studio';

/** Blender's metres (x right, y away, z up) to clip space, column by column. */
export function romkamera(k: Kamera, flate: Flate, side: Side): number[] {
  const m = meter(flate);
  const f = brennvidde(flate);
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = rotasjon(k);
  // the studio is turned half round, like the page on its screen
  const v = side === 'print' ? m : -m;
  const o = [-k.x, -k.y, (side === 'print' ? 0 : -tykkelse(flate)) - k.z] as const;
  const rad = (a: number, b: number, c: number) =>
    [a * v, -c * v, -b * m, a * o[0] + b * o[1] + c * o[2]] as const;
  const x = rad(xx, xy, xz);
  const y = rad(yx, yy, yz);
  const z = rad(zx, zy, zz);
  const naer = 0.015 * m;
  const fjern = 12 * m;
  const A = (fjern + naer) / (fjern - naer);
  const B = (-2 * fjern * naer) / (fjern - naer);
  const ut: number[] = [];
  for (let i = 0; i < 4; i++) {
    const w = -(z[i] as number);
    ut.push(
      ((x[i] as number) * 2 * f) / flate.bredde,
      (-(y[i] as number) * 2 * f) / flate.hoyde,
      A * w + (i === 3 ? B : 0),
      w,
    );
  }
  return ut;
}

/** Frame and stand of the middle screen; the second number per point is its brightness. */
function skjermramme(flate: Flate): Float32Array {
  const m = meter(flate);
  const b = flate.bredde / m / 2;
  const h = flate.hoyde / m / 2;
  const ut: number[] = [];
  const boks = (x: number, y0: number, y1: number, z0: number, z1: number) => {
    const flater: [number, [number, number, number][]][] = [
      [1, [[-x, y0, z0], [x, y0, z0], [x, y0, z1], [-x, y0, z1]]], // prettier-ignore
      [1.8, [[-x, y0, z1], [x, y0, z1], [x, y1, z1], [-x, y1, z1]]], // prettier-ignore
      [0.7, [[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]]], // prettier-ignore
      [0.7, [[-x, y1, z0], [-x, y0, z0], [-x, y0, z1], [-x, y1, z1]]], // prettier-ignore
    ];
    for (const [lys, p] of flater)
      for (const i of [0, 1, 2, 0, 2, 3]) ut.push(...(p[i] as [number, number, number]), lys);
  };
  boks(b + 0.008, 0.002, 0.03, -h - 0.01, h + 0.008);
  boks(0.03, 0.05, 0.08, BORD, -h + 0.05);
  boks(0.12, -0.03, 0.15, BORD, BORD + 0.012);
  return new Float32Array(ut);
}

export interface Rommene {
  /** Draws one room for this camera; its texture stays in unit 0 (print) or 1 (studio). */
  tegn(side: Side, k: Kamera, flate: Flate, bredde: number, hoyde: number): void;
}

export function lagRommene(
  gl: WebGL2RenderingContext,
  data: Record<Side, Romdata>,
  program: WebGLProgram,
): Rommene {
  const sted = {
    punkt: gl.getAttribLocation(program, 'sted'),
    atlas: gl.getAttribLocation(program, 'atlas'),
    gruppe: gl.getAttribLocation(program, 'gruppe'),
    se: gl.getUniformLocation(program, 'uSe'),
    inn: gl.getUniformLocation(program, 'uInn'),
    skjerm: gl.getUniformLocation(program, 'uSkjerm'),
    klipp: gl.getUniformLocation(program, 'uKlipp'),
    bilde: gl.getUniformLocation(program, 'uAtlas'),
  };
  const lager = (type: number, innhold: ArrayBufferView) => {
    gl.bindBuffer(type, gl.createBuffer());
    gl.bufferData(type, innhold as ArrayBufferView<ArrayBuffer>, gl.STATIC_DRAW);
  };
  const skarp = gl.getExtension('EXT_texture_filter_anisotropic');

  const last = (rom: Romdata, enhet: number) => {
    const nett = gl.createVertexArray();
    gl.bindVertexArray(nett);
    lager(gl.ARRAY_BUFFER, rom.punkter);
    gl.enableVertexAttribArray(sted.punkt);
    gl.vertexAttribPointer(sted.punkt, 3, gl.SHORT, false, 0, 0);
    lager(gl.ARRAY_BUFFER, rom.atlas);
    gl.enableVertexAttribArray(sted.atlas);
    gl.vertexAttribPointer(sted.atlas, 2, gl.UNSIGNED_SHORT, true, 0, 0);
    lager(gl.ARRAY_BUFFER, rom.grupper);
    gl.enableVertexAttribArray(sted.gruppe);
    gl.vertexAttribPointer(sted.gruppe, 1, gl.UNSIGNED_BYTE, false, 0, 0);
    lager(gl.ELEMENT_ARRAY_BUFFER, rom.trekanter);
    gl.bindVertexArray(null);

    const atlas = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, rom.bilde);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // the pieces lie close together in the picture: coarser steps would mix them
    gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 1.6);
    if (skarp) gl.texParameterf(gl.TEXTURE_2D, skarp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return {
      nett,
      atlas,
      enhet,
      antall: rom.trekanter.length,
      type: rom.trekanter instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
      // drawn with smooth edges, then copied to a texture. Not shared between the
      // rooms: some drivers put off the copy until the next room is drawn over it
      glatt: gl.createFramebuffer(),
      farge: gl.createRenderbuffer(),
      dybde: gl.createRenderbuffer(),
      kopi: gl.createFramebuffer(),
      ferdig: gl.createTexture(),
    };
  };
  const rom = { print: last(data.print, 0), studio: last(data.studio, 1) };

  const skjerm = gl.createVertexArray();
  let skjermpunkter = 0;
  let skjermFor = '';
  const lagSkjerm = (flate: Flate) => {
    const p = skjermramme(flate);
    gl.bindVertexArray(skjerm);
    lager(gl.ARRAY_BUFFER, p);
    gl.enableVertexAttribArray(sted.punkt);
    gl.vertexAttribPointer(sted.punkt, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(sted.atlas);
    gl.vertexAttribPointer(sted.atlas, 1, gl.FLOAT, false, 16, 12);
    gl.disableVertexAttribArray(sted.gruppe);
    gl.vertexAttrib1f(sted.gruppe, 0);
    skjermpunkter = p.length / 4;
  };

  let bredde = 0;
  let hoyde = 0;
  const storrelse = (b: number, h: number) => {
    bredde = b;
    hoyde = h;
    const prover = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number);
    for (const { enhet, glatt, farge, dybde, kopi, ferdig } of [rom.print, rom.studio]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, glatt);
      gl.bindRenderbuffer(gl.RENDERBUFFER, farge);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, prover, gl.RGBA8, b, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, farge);
      gl.bindRenderbuffer(gl.RENDERBUFFER, dybde);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, prover, gl.DEPTH_COMPONENT24, b, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, dybde);
      gl.activeTexture(gl.TEXTURE0 + enhet);
      gl.bindTexture(gl.TEXTURE_2D, ferdig);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, b, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, kopi);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ferdig, 0);
    }
  };

  return {
    tegn(side, k, flate, b, h) {
      const form = `${flate.bredde}x${flate.hoyde}`;
      if (form !== skjermFor) {
        skjermFor = form;
        lagSkjerm(flate);
      }
      if (b !== bredde || h !== hoyde) storrelse(b, h);
      const { nett, atlas, antall, type, glatt, kopi } = rom[side];
      const bilde = romkamera(k, flate, side);
      const bakfra = side === 'print' ? k.z < 0 : k.z > -tykkelse(flate);
      gl.useProgram(program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, glatt);
      gl.viewport(0, 0, b, h);
      gl.enable(gl.DEPTH_TEST);
      // close to the walls, so hairline gaps between the pieces do not show
      gl.clearColor(0.42, 0.32, 0.26, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, atlas);
      gl.uniform1i(sted.bilde, 2);
      gl.uniform1f(sted.skjerm, 0);
      gl.uniform1f(sted.klipp, bakfra ? 1 : 0);
      // whole quarter millimetres in the file
      gl.uniformMatrix4fv(
        sted.se,
        false,
        bilde.map((v, i) => (i < 12 ? v / 4000 : v)),
      );
      gl.uniform1f(sted.inn, Math.max(0, SKJERM.bredde - flate.bredde / meter(flate)) * 0.5 * 4000);
      gl.bindVertexArray(nett);
      gl.drawElements(gl.TRIANGLES, antall, type, 0);
      if (!bakfra) {
        // from the front only: the camera goes in and out through these screens
        gl.uniformMatrix4fv(sted.se, false, bilde);
        gl.uniform1f(sted.skjerm, 1);
        gl.bindVertexArray(skjerm);
        gl.drawArrays(gl.TRIANGLES, 0, skjermpunkter);
      }
      gl.disable(gl.DEPTH_TEST);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, glatt);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, kopi);
      gl.blitFramebuffer(0, 0, b, h, 0, 0, b, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindVertexArray(null);
    },
  };
}

export const ROMPROGRAM = [PUNKT, FARGE] as const;
