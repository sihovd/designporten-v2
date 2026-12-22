/**
 * VectorFold: one connected ribbon mesh in 3D, built backwards from the «dp» mark and driven by the
 * page's own scroll (docs/design/studio.md, «VectorFold»).
 *
 * The same faces are there the whole way and none ever detaches: every point has one place in the
 * logo and one on the stretched ribbon, and shared points are moved together. Each stop shows four
 * pictures at once beside its text. At the end the mesh gathers into the mark and the real vector
 * logo is laid exactly over it.
 *
 * This file is loaded only when the section comes near the screen (see start.ts). Without it, or
 * without WebGL 2, the section is its ordinary content.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  ColorManagement,
  CustomBlending,
  DepthTexture,
  DoubleSide,
  LinearSRGBColorSpace,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  NoBlending,
  OneFactor,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Sphere,
  UnsignedIntType,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { lagReise, myk, naermesteSted, sm, stegVed } from './reise';

/** A point of the mesh: x and y in the logo, s along the ribbon, t across it (0–1), w fold weight. */
type Nettpunkt = number[];
interface Flate {
  p: Nettpunkt[];
  /** Colour in the logo, 0–255. */
  c: number[];
  h: number;
  /** Picture faces only: which stop, and where the square starts along and across the ribbon. */
  stopp?: number;
  s0?: number;
  t0?: number;
}
export interface Nett {
  /** Width and length of the stretched ribbon. */
  W: number;
  L: number;
  /** Where along the ribbon the stops are. */
  stopp: number[];
  flater: Flate[];
  /** Shared edges and outline, as runs of points. */
  hengsler: Nettpunkt[][];
  ytter: Nettpunkt[][];
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const GR = Math.PI / 180;
// The logo file: whole picture 2684 × 1205, the mark is 731 wide and starts at x 976.6, its middle line is at y 357.
const LOGO_B = 2684;
const LOGO_H = 1205;
const MERKE_B = 731;
const MERKE_X = 976.6;
const MERKE_MIDT_X = 1342;
const MERKE_MIDT_Y = 357;

/**
 * Starts the journey in `rot` (the element with `data-vectorfold`). Returns false when the browser
 * cannot draw it; the section then stays as ordinary content.
 */
export function startVectorFoldMotor(rot: HTMLElement, data: Nett): boolean {
  const finn = <T extends HTMLElement>(navn: string) => rot.querySelector<T>(`[data-vf-${navn}]`);
  const stage = finn('scene');
  const wrap = finn('reise');
  const lerret = stage?.querySelector('canvas');
  const vindu = finn('vindu');
  const rulle = finn('rulle');
  const finale = finn('finale');
  const lmerke = finn('lmerke');
  const lord = finn('lord');
  const oppf = finn('oppfordring');
  const prikker = finn('prikker');
  const morkt = finn('morkt');
  if (!stage || !wrap || !lerret || !vindu || !rulle || !finale || !lmerke || !lord || !oppf || !prikker)
    return false;
  const punkter = [...rot.querySelectorAll<HTMLElement>('[data-vf-punkt]')];
  const tittel = finn('tittel');
  const rolig = matchMedia('(prefers-reduced-motion: reduce)');

  const S = data.stopp;
  const W = data.W;
  const L = data.L;
  const H = W / 2;
  const N_ST = S.length;
  if (punkter.length !== N_ST) return false;

  let renderer: WebGLRenderer;
  try {
    ColorManagement.enabled = false;
    renderer = new WebGLRenderer({
      canvas: lerret,
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return false;
  }

  // ---- the track: fixed in front of the camera. The ribbon glides through it like a snake --------
  // u = distance along the ribbon from the point in focus. u > 0 is what comes next (below, far away),
  // u < 0 is what has passed (up and out over the camera).
  const U0 = -1950;
  const DU = 2;
  const NU = Math.ceil(3900 / DU) + 2;
  const SPOR = new Float32Array(NU * 9); // position, normal, binormal
  const FOKUS = new Vector3(0, 0, -192);
  // The track is drawn as points on the screen with a depth: [x, y, depth], x and y in half screen
  // heights from the middle of the picture block. Above the pictures the ribbon folds back, recedes
  // and curls into a hook. Below it folds back, recedes and winds away to the lower right as a thin tail.
  const TAN = Math.tan(31 * GR);
  const PUNKTER = (
    [
      [-1.6, 3.2, 3400],
      [-0.9, 2.0, 1900],
      [-0.5, 1.35, 1050],
      [-0.34, 0.98, 740],
      [-0.3, 0.76, 650],
      [-0.14, 0.9, 590],
      [0.1, 0.97, 540],
      [0.3, 0.88, 500],
      [0.25, 0.7, 470],
      [0.06, 0.56, 430],
      [0.02, 0.52, 320],
      [0, 0.5, 235],
      [0, 0.46, 192],
      [0, 0.2, 192],
      [0, 0, 192],
      [0, -0.2, 192],
      [0, -0.46, 192],
      [0, -0.5, 235],
      [0.04, -0.52, 330],
      [0.14, -0.56, 470],
      [0.4, -0.62, 520],
      [0.44, -0.8, 570],
      [0.2, -0.88, 630],
      [0.42, -0.98, 720],
      [0.9, -0.9, 830],
      [1.35, -1.05, 1000],
      [2.0, -1.3, 1500],
      [3.2, -1.8, 2600],
      [5.0, -2.6, 4400],
    ] as [number, number, number][]
  ).map(([x, y, d]) => new Vector3(x * TAN * d, y * TAN * d, -d));
  const MIDT = 14; // index of the point in the middle of the pictures
  const vriAv = (u: number) =>
    (-16 + 10 * Math.sin(u / 300) + 30 * sm((Math.abs(u) - 160) / 260) * Math.sin(u / 170)) * GR;
  {
    // dense curve through the points, then even steps along its length, counted from the middle
    const tett: Vector3[] = [];
    const lengde = [0];
    const n = PUNKTER.length;
    const P = (i: number) => PUNKTER[Math.min(n - 1, Math.max(0, i))]!;
    let midtL = 0;
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < 80; j++) {
        const q = new Vector3();
        const m = j / 80;
        const m2 = m * m;
        const m3 = m2 * m;
        q.addScaledVector(P(i - 1), -0.5 * m3 + m2 - 0.5 * m)
          .addScaledVector(P(i), 1.5 * m3 - 2.5 * m2 + 1)
          .addScaledVector(P(i + 1), -1.5 * m3 + 2 * m2 + 0.5 * m)
          .addScaledVector(P(i + 2), 0.5 * m3 - 0.5 * m2);
        if (tett.length) lengde.push(lengde[lengde.length - 1]! + q.distanceTo(tett[tett.length - 1]!));
        if (i === MIDT && j === 0) midtL = lengde[lengde.length - 1]!;
        tett.push(q);
      }
    const pos: Vector3[] = [];
    let k = 0;
    for (let i = 0; i < NU; i++) {
      const l = Math.min(lengde[lengde.length - 1]!, Math.max(0, midtL + U0 + i * DU));
      while (k < tett.length - 2 && lengde[k + 1]! < l) k++;
      const m = (l - lengde[k]!) / Math.max(1e-6, lengde[k + 1]! - lengde[k]!);
      pos.push(tett[k]!.clone().lerp(tett[k + 1]!, Math.min(1, m)));
    }
    // the frame is carried along the curve without spinning, starting flat toward the camera at the pictures
    const i0 = Math.round(-U0 / DU);
    const t = new Vector3();
    const nn = new Vector3();
    const b2 = new Vector3();
    const tang = (i: number) =>
      t
        .copy(pos[Math.min(NU - 1, i + 1)]!)
        .sub(pos[Math.max(0, i - 1)]!)
        .normalize();
    const B: Vector3[] = new Array(NU);
    B[i0] = new Vector3(1, 0, 0);
    for (const steg of [1, -1])
      for (let i = i0 + steg; i >= 0 && i < NU; i += steg) {
        tang(i);
        const forrigeB = B[i - steg]!;
        const b = forrigeB.clone().addScaledVector(t, -forrigeB.dot(t));
        if (b.lengthSq() < 1e-8) b.copy(forrigeB);
        B[i] = b.normalize();
      }
    for (let i = 0; i < NU; i++) {
      tang(i);
      if (t.lengthSq() === 0) tang(i0);
      const vr = vriAv(U0 + i * DU);
      const b = B[i]!;
      const p = pos[i]!;
      nn.crossVectors(t, b);
      b2.copy(b).multiplyScalar(Math.cos(vr)).addScaledVector(nn, Math.sin(vr));
      nn.multiplyScalar(Math.cos(vr)).addScaledVector(b, -Math.sin(vr));
      SPOR.set([p.x, p.y, p.z, nn.x, nn.y, nn.z, b2.x, b2.y, b2.z], i * 9);
    }
  }
  /** How much the ribbon may fold here: nothing at a stop, full between. */
  function styrke(s: number) {
    let d = Infinity;
    for (const c of S) d = Math.min(d, Math.abs(s - c));
    return sm((d - H) / 70);
  }
  const LOGO = new Vector3(0, 0, -800);
  // ---- the way in: a second track that comes from the side, in the foreground, and bends down into the
  // first one at the pictures. The whole ribbon glides along it like a dragon: the head first, and the
  // body follows in the same path.
  const INN_LENGDE = 1100;
  const NE = Math.ceil(3400 / DU) + 2;
  const INNSPOR = new Float32Array(NE * 9); // index = distance back from the pictures
  {
    const R = 80;
    const TH = 85 * GR;
    const BUE = R * TH;
    const pos: Vector3[] = [];
    for (let i = 0; i < NE; i++) {
      const a = i * DU;
      const q = new Vector3(0, 0, FOKUS.z);
      if (a <= BUE) {
        q.x = -R * (1 - Math.cos(a / R));
        q.y = R * Math.sin(a / R);
      } else {
        const b = a - BUE;
        const ramp = sm(b / 260);
        q.x = -R * (1 - Math.cos(TH)) - Math.sin(TH) * b;
        q.y = R * Math.sin(TH) + Math.cos(TH) * b * 0.4 + 24 * Math.sin(b * 0.012) * ramp;
        q.z += 52 * Math.sin(b * 0.0075 + 0.6) * ramp;
      }
      pos.push(q);
    }
    const t = new Vector3();
    const nn = new Vector3();
    const b2 = new Vector3();
    const b = new Vector3(1, 0, 0);
    for (let i = 0; i < NE; i++) {
      // direction of travel, toward the pictures
      t.copy(pos[Math.max(0, i - 1)]!)
        .sub(pos[Math.min(NE - 1, i + 1)]!)
        .normalize();
      b.addScaledVector(t, -b.dot(t)).normalize();
      const vr = vriAv(-i * DU);
      const p = pos[i]!;
      nn.crossVectors(t, b);
      b2.copy(b).multiplyScalar(Math.cos(vr)).addScaledVector(nn, Math.sin(vr));
      nn.multiplyScalar(Math.cos(vr)).addScaledVector(b, -Math.sin(vr));
      INNSPOR.set([p.x, p.y, p.z, nn.x, nn.y, nn.z, b2.x, b2.y, b2.z], i * 9);
    }
  }

  // ---- geometry: every point knows its place in the logo and on the stretched ribbon -----------
  // pek: strength of the pointer swell, o: camera, d: pointer ray per unit depth
  const tilstand = { fase: 0, r: 0, fokus: S[0]!, pek: 0, inn: 0, ox: 0, oy: 0, oz: 0, dx: 0, dy: 0 };
  const LED = new Float64Array(9);
  /** src: lx, ly, s, t, w per point. */
  function plasser(src: Float32Array, pos: Float32Array) {
    const n = src.length / 5;
    const { fase, r, fokus, pek, inn, ox, oy, oz, dx, dy } = tilstand;
    const krok = 1 - sm(inn / 520);
    for (let i = 0; i < n; i++) {
      const lx = src[i * 5]!;
      const ly = src[i * 5 + 1]!;
      const s = src[i * 5 + 2]!;
      const t = src[i * 5 + 3]!;
      const w = src[i * 5 + 4]!;
      const u = s - fokus;
      const v = u - inn; // inn: how far the ribbon still has to glide before it is in place
      const f = Math.min(NU - 1.001, Math.max(0, (v - U0) / DU));
      const k = (f | 0) * 9;
      const m = f - (f | 0);
      const fe = Math.min(NE - 1.001, Math.max(0, -v / DU));
      const ke = (fe | 0) * 9;
      const me = fe - (fe | 0);
      // behind the pictures the ribbon lies on the way-in track. When it is nearly in place, that part curls up into the hook
      const paaInn = v < 0 && krok < 1;
      for (let j = 0; j < 9; j++) {
        let a = SPOR[k + j]! + (SPOR[k + 9 + j]! - SPOR[k + j]!) * m;
        if (paaInn) {
          const e = INNSPOR[ke + j]! + (INNSPOR[ke + 9 + j]! - INNSPOR[ke + j]!) * me;
          a = e + (a - e) * krok;
        }
        LED[j] = a;
      }
      const ro = (0.16 + 0.84 * sm((Math.abs(u) - 70) / 170)) * (1 - r); // calmer at the pictures in focus, never still
      const bolge = ro * 26 * Math.sin(u * 0.019 - fase);
      const sving = ro * 14 * Math.sin(u * 0.011 - fase * 0.6 + 1.3);
      const rull = ro * 0.38 * Math.cos(u * 0.019 - fase);
      const fold = w * styrke(s) * (1 - r) * 20 * (0.55 + 0.45 * Math.sin(s * 0.045 + fase * 0.5));
      const b = (0.5 - t) * W;
      const cr = Math.cos(rull);
      const sr = Math.sin(rull);
      const langsN = b * sr + fold * cr + bolge;
      const langsB = b * cr - fold * sr + sving;
      let x = LED[0]! + LED[3]! * langsN + LED[6]! * langsB;
      let y = LED[1]! + LED[4]! * langsN + LED[7]! * langsB;
      let z = LED[2]! + LED[5]! * langsN + LED[8]! * langsB;
      const rv = sm(r * 1.5 - 0.5 * (s / L));
      if (rv > 0) {
        const bue = Math.sin(Math.PI * rv) * 140;
        x = mix(x, LOGO.x + lx, rv);
        y = mix(y, LOGO.y + ly, rv);
        z = mix(z, LOGO.z, rv) + bue;
      }
      if (pek > 0.001) {
        // the mesh swells out around the pointer, like under a lens. Shared points move together, so nothing detaches
        const dyp = oz - z;
        const ax = x - (ox + dx * dyp);
        const ay = y - (oy + dy * dyp);
        const rad = dyp * 0.2;
        const a2 = (ax * ax + ay * ay) / (rad * rad);
        if (a2 < 1) {
          const sv = (1 - a2) * (1 - a2) * pek * (1 - sm((Math.abs(u) - 150) / 150));
          x += ax * 0.34 * sv;
          y += ay * 0.34 * sv;
          z += dyp * 0.085 * sv;
        }
      }
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
    }
  }
  const levende: { g: BufferGeometry; kilde: Float32Array }[] = [];
  function lagGeo(src: number[], ekstra: Record<string, [number[], number]> = {}) {
    const g = new BufferGeometry();
    const kilde = new Float32Array(src);
    g.setAttribute('position', new BufferAttribute(new Float32Array((kilde.length / 5) * 3), 3));
    for (const [k, [arr, n]] of Object.entries(ekstra))
      g.setAttribute(k, new BufferAttribute(new Float32Array(arr), n));
    g.boundingSphere = new Sphere(new Vector3(), 1e6);
    levende.push({ g, kilde });
    return g;
  }
  const tyngdepunkt = (p: Nettpunkt[]) => {
    const c = [0, 0, 0, 0, 0];
    for (const q of p) for (let k = 0; k < 5; k++) c[k] = c[k]! + q[k]! / p.length;
    return c;
  };

  const scene = new Scene();
  const VARM = [246 / 255, 243 / 255, 238 / 255];

  // faces
  const flatemat = new ShaderMaterial({
    uniforms: { uR: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    vertexShader:
      'attribute vec3 aLogo; attribute vec3 aReise; attribute float aAlfa; uniform float uR; varying vec4 vC; void main(){ vC = vec4(mix(aReise, aLogo, uR), mix(aAlfa, 1.0, uR)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec4 vC; void main(){ gl_FragColor = vC; }',
  });
  {
    const src: number[] = [];
    const logo: number[] = [];
    const reise: number[] = [];
    const alfa: number[] = [];
    for (const f of data.flater) {
      const n = f.p.length;
      const c = tyngdepunkt(f.p);
      const lc = f.c.map((v) => v / 255);
      const jc = f.h >= 4 ? VARM : lc;
      const ja = f.stopp !== undefined ? 0 : f.h >= 4 ? 0.05 : 0.2;
      for (let i = 0; i < n; i++)
        for (const p of [c, f.p[i]!, f.p[(i + 1) % n]!]) {
          src.push(...p);
          logo.push(...lc);
          reise.push(...jc);
          alfa.push(ja);
        }
    }
    const m = new Mesh(lagGeo(src, { aLogo: [logo, 3], aReise: [reise, 3], aAlfa: [alfa, 1] }), flatemat);
    m.renderOrder = 1;
    m.frustumCulled = false;
    scene.add(m);
  }

  // picture squares: four per stop. A picture the page has not given is drawn as a labelled placeholder.
  const plassholdertekst = rot.dataset.vfPlassholder ?? 'Plassholder';
  /** Draws a picture so it fills the square, or the placeholder when there is none. */
  function bildeflate(vist: number, nr: number, bilde?: HTMLImageElement) {
    const c = document.createElement('canvas');
    c.width = c.height = bilde ? 768 : 512;
    const x = c.getContext('2d')!;
    if (bilde) {
      const side = Math.min(bilde.naturalWidth, bilde.naturalHeight);
      x.drawImage(
        bilde,
        (bilde.naturalWidth - side) / 2,
        (bilde.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        768,
        768,
      );
    } else {
      x.scale(2, 2);
      const par = [
        ['#8438ed', '#1fa8e2'],
        ['#e66b19', '#8438ed'],
        ['#1fa8e2', '#2a2830'],
        ['#9b51e0', '#e66b19'],
        ['#2a2830', '#1fa8e2'],
      ][(vist + nr) % 5]!;
      const g = x.createLinearGradient(0, nr % 2 ? 256 : 0, 256, nr % 2 ? 0 : 256);
      g.addColorStop(0, par[0]!);
      g.addColorStop(1, par[1]!);
      x.fillStyle = g;
      x.fillRect(0, 0, 256, 256);
      x.fillStyle = 'rgba(20,19,23,.28)';
      x.fillRect(0, 0, 256, 256);
      x.strokeStyle = 'rgba(246,243,238,.35)';
      x.lineWidth = 2;
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(256, 256);
      x.moveTo(256, 0);
      x.lineTo(0, 256);
      x.stroke();
      x.fillStyle = '#f6f3ee';
      x.font = '700 22px system-ui, sans-serif';
      x.textAlign = 'center';
      x.fillText(plassholdertekst, 128, 122);
      x.font = '500 16px system-ui, sans-serif';
      x.fillText(`${vist + 1}.${nr + 1}`, 128, 148);
    }
    const t = new CanvasTexture(c);
    t.anisotropy = 8;
    return t;
  }
  const bilder: { mat: MeshBasicMaterial; stopp: number }[] = [];
  {
    const liste = data.flater
      .filter((f) => f.stopp !== undefined)
      .sort((a, b) => a.stopp! - b.stopp! || a.s0! - b.s0! || b.t0! - a.t0!);
    const teller = S.map(() => 0);
    for (const f of liste) {
      const src: number[] = [];
      const uv: number[] = [];
      const q = f.p;
      const n = q.length;
      const c = tyngdepunkt(q);
      for (let i = 0; i < n; i++)
        for (const p of [c, q[i]!, q[(i + 1) % n]!]) {
          src.push(...p);
          uv.push(1 - (p[3]! - f.t0!) / 0.5, 1 - (p[2]! - f.s0!) / H);
        }
      // the journey runs through the stops from the far end of the mesh, so the first stop shown is the last in the mesh
      const vist = N_ST - 1 - f.stopp!;
      const nr = teller[f.stopp!]!;
      teller[f.stopp!] = nr + 1;
      const mat = new MeshBasicMaterial({ map: bildeflate(vist, nr), side: DoubleSide, transparent: true });
      const m = new Mesh(lagGeo(src, { uv: [uv, 2] }), mat);
      m.renderOrder = 2;
      m.frustumCulled = false;
      scene.add(m);
      bilder.push({ mat, stopp: f.stopp! });
      let adresser: unknown = [];
      try {
        adresser = JSON.parse(punkter[vist]?.dataset.vfBilder ?? '[]');
      } catch {
        // a broken list means no pictures: the placeholders stay
      }
      const adresse = Array.isArray(adresser) ? adresser[nr] : undefined;
      if (typeof adresse === 'string' && adresse) {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          mat.map?.dispose();
          mat.map = bildeflate(vist, nr, img);
          mat.needsUpdate = true;
          skitten = true;
        };
        img.src = adresse;
      }
    }
  }

  // lines: shared edges (warm white) and the outline (orange)
  function linjer(kanter: Nettpunkt[][], farge: number, op: number) {
    const src: number[] = [];
    for (const k of kanter) for (let i = 0; i < k.length - 1; i++) src.push(...k[i]!, ...k[i + 1]!);
    const mat = new LineBasicMaterial({ color: farge, transparent: true, opacity: op });
    const l = new LineSegments(lagGeo(src), mat);
    l.renderOrder = 3;
    l.frustumCulled = false;
    scene.add(l);
    return { mat, op };
  }
  const strek = [linjer(data.hengsler, 0xf6f3ee, 0.55), linjer(data.ytter, 0xe66b19, 0.95)];

  // dust in light: a few slow particles, always in the same places (fixed seed)
  let fro = 20261209;
  const tilf = () => {
    fro = (fro + 0x6d2b79f5) | 0;
    let t = Math.imul(fro ^ (fro >>> 15), 1 | fro);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const stovscene = new Scene();
  const stov = new ShaderMaterial({
    uniforms: {
      uTid: { value: 0 },
      uSkala: { value: 1 },
      uSynlig: { value: 1 },
      uFokus: { value: 250 },
      uApt: { value: 1 },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    vertexShader:
      'attribute vec2 aFro; uniform float uTid, uSkala, uFokus, uApt; varying float vL; void main(){ vec3 p = position; float t = uTid * 0.12 * aFro.y + aFro.x; p += vec3(sin(t), cos(t * 0.8), sin(t * 0.6 + 1.0)) * 14.0; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float u = clamp((abs(-mv.z - uFokus) - 22.0) / 300.0, 0.0, 1.0) * uApt; float skarp = clamp(uSkala * (1.4 + aFro.y) * 300.0 / -mv.z, 1.5, 7.0); gl_PointSize = skarp + u * 22.0 * uSkala; vL = (0.3 + 0.3 * aFro.y) * skarp * skarp / (gl_PointSize * gl_PointSize) * (1.0 + 5.0 * u); }',
    fragmentShader:
      'uniform float uSynlig; varying float vL; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.55, d); gl_FragColor = vec4(vec3(1.0, 0.93, 0.82) * min(1.0, vL) * a * uSynlig, 0.0); }',
  });
  {
    const pos: number[] = [];
    const frov: number[] = [];
    for (let i = 0; i < 240; i++) {
      pos.push((tilf() - 0.5) * 900, (tilf() - 0.5) * 620, 40 - tilf() * 1100);
      frov.push(tilf() * 6.283, 0.5 + tilf());
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('aFro', new BufferAttribute(new Float32Array(frov), 2));
    const p = new Points(g, stov);
    p.frustumCulled = false;
    stovscene.add(p);
  }

  // ---- renderer and depth of field (blur behind and in front of the focus) ---------------------
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setClearColor(0x141317, 0); // see-through outside the mesh, so the ribbon can stand over the section above
  const NAER = 5;
  const FJERN = 12000;
  const kamera = new PerspectiveCamera(62, 1, NAER, FJERN);
  let rtA: WebGLRenderTarget | undefined;
  let rtB: WebGLRenderTarget | undefined;
  let dpr = 1;
  let bred = 1;
  let hoy = 1;
  let over = 0;
  let inn = 0;
  let ut = 1;
  // Two blur passes. The first also writes how much of each pixel the mesh covers to a second target,
  // so the finished picture is see-through wherever the mesh is not.
  const lagDof = (forst: boolean) =>
    new ShaderMaterial({
      uniforms: {
        tC: { value: null },
        tD: { value: null },
        tK: { value: null },
        px: { value: new Vector2() },
        dir: { value: new Vector2(forst ? 1 : 0, forst ? 0 : 1) },
        fokus: { value: 230 },
        omr: { value: 300 },
        rmax: { value: 12 },
        apt: { value: 1 },
        klar: { value: 1 },
      },
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
      precision highp float;
      ${forst ? 'layout(location = 1) out highp vec4 gDekk;' : ''}
      uniform sampler2D tC; uniform sampler2D tD; uniform sampler2D tK; uniform vec2 px; uniform vec2 dir;
      uniform float fokus, omr, rmax, apt, klar; varying vec2 vUv;
      // returns the colour with distance haze in rgb and the blur radius (0..1) in a. dekk: how much the mesh covers
      vec4 prove(vec2 uv, out float dekk){
        vec4 t = texture2D(tC, uv);
        ${
          forst
            ? `
        dekk = t.a;
        float d = texture2D(tD, uv).x;
        if (d >= 0.99999) return vec4(t.rgb, 0.0);
        float z = (2.0 * ${NAER}.0 * ${FJERN}.0) / ((${FJERN}.0 + ${NAER}.0) - (2.0 * d - 1.0) * (${FJERN}.0 - ${NAER}.0));
        float dis = clamp((z - fokus - 220.0) / 1500.0, 0.0, 0.8) * apt * klar;
        dekk *= 1.0 - dis; // far away the mesh fades into whatever colour the page has
        return vec4(t.rgb * (1.0 - dis), clamp((abs(z - fokus) - 42.0) / (z < fokus ? omr * 0.45 : omr * 3.0), 0.0, 1.0) * apt);`
            : `
        dekk = texture2D(tK, uv).x;
        return t;`
        }
      }
      void main(){
        vec3 sum = vec3(0.0); float vekt = 0.0, storst = 0.0, dsum = 0.0, dk = 0.0;
        for (int i = -12; i <= 12; i++) {
          float o = float(i) / 12.0 * rmax;
          vec4 t = prove(vUv + dir * px * o, dk);
          float c = t.a;
          float w = i == 0 ? 1.0 : clamp(1.0 - abs(o) / max(c * rmax, 0.001), 0.0, 1.0);
          sum += t.rgb * w; vekt += w; dsum += dk * w;
          storst = max(storst, c * step(0.001, w));
        }
        ${
          forst
            ? 'gl_FragColor = vec4(sum / vekt, storst); gDekk = vec4(dsum / vekt);'
            : 'gl_FragColor = vec4(sum / vekt, clamp(dsum / vekt, 0.0, 1.0)); // colour already weighted by cover, so the page shows through'
        }
      }`,
    });
  const dof1 = lagDof(true);
  const dof2 = lagDof(false);
  const dofs = [dof1, dof2];
  const flate = new Mesh(new PlaneGeometry(2, 2), dof1);
  const flatScene = new Scene();
  flatScene.add(flate);
  const flatKam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const GROV = matchMedia('(pointer: coarse)').matches;
  const reise = lagReise(N_ST, GROV);
  const { kum: KUM, intro: INTRO, tot: TOT, steder: STEDER } = reise;
  // The dragon comes in with its thin end first and keeps going the same way: the first stop is the one
  // that arrives first, and the journey ends at the rearmost part of the body.
  const REKKE = [...S].reverse();

  let skyv = 0.19;
  let andel = 0.65;
  let plass = 0.78;
  let sluttZ = 0;
  let sluttY = 0;
  let sentre: number[] = [];
  let vinduH = 1;
  let niva = 0;
  let treg = 0;
  let iRo = false;
  let innM = 1;
  let fart = 0;
  let pekMal = 0;
  let pekX = 0;
  let pekY = 0;
  let pmx = 0;
  let pmy = 0;
  let mal = 0;
  let p = 0;
  let skitten = true;
  let synlig = true;
  let tid = 0;
  let forrige = 0;
  let aktiv = -1;
  let snappPa = false;
  const pa = new Vector3();
  const pb = new Vector3();
  const pv = new Vector3();
  const maal = new Vector3();

  /** Where on the page a place in the journey (0–1) is. */
  const sideposisjon = (sted: number) =>
    scrollY + wrap.getBoundingClientRect().top + sted * (wrap.offsetHeight - innerHeight);
  const gaTil = (i: number) =>
    scrollTo({ top: sideposisjon(STEDER[i]!) + 1, behavior: rolig.matches ? 'auto' : 'smooth' });

  // stop dots: show where in the journey you are, and take you straight to a stop
  const knapper: HTMLButtonElement[] = [];
  const titler = [
    ...punkter.map((el) => el.querySelector('h3, h2')?.textContent?.trim() ?? ''),
    rot.dataset.vfLogonavn ?? 'Designporten',
  ];
  STEDER.forEach((_, i) => {
    const kn = prikker.appendChild(document.createElement('button'));
    kn.type = 'button';
    kn.setAttribute('aria-label', `${rot.dataset.vfGaTil ?? 'Gå til'} ${titler[i]}`);
    kn.addEventListener('click', () => gaTil(i));
    knapper.push(kn);
  });
  // a link reached with the keyboard may belong to a stop that is not showing: go there
  punkter.forEach((el, i) =>
    el.addEventListener('focusin', () => {
      if (Math.round(stegVed(reise, mal).kf) !== i || mal >= 1) gaTil(i);
    }),
  );

  // Touch: the browser's own scroll snap stops the page at every stop. The points lie along the tall
  // section: one where the section is a third of the way in, one per stop, the logo, and one where the
  // section is a third of the way out. Between the two outer points the stops hold the page; outside
  // them the page scrolls freely, so the text above and below can be read at any place.
  const KANT = 0.35;
  const snapper: HTMLElement[] = [];
  function plasserSnapp() {
    if (!GROV) return;
    const hoyde = wrap!.offsetHeight;
    const strekk = hoyde - innerHeight;
    const topper = [
      -KANT * innerHeight,
      ...STEDER.map((st) => st * strekk),
      hoyde - (1 - KANT) * innerHeight,
    ];
    topper.forEach((topp, i) => {
      let el = snapper[i];
      if (!el) {
        el = wrap!.appendChild(document.createElement('i'));
        el.className = i === 0 || i === topper.length - 1 ? 'vf__snapp' : 'vf__snapp vf__snapp--stopp';
        snapper[i] = el;
      }
      el.style.top = `${Math.round(topp)}px`;
    });
  }
  // A link to another place on the page must get there: the stops let go until that scroll is over.
  let fri = false;
  let friKlokke = 0;
  const slippEtter = () => {
    clearTimeout(friKlokke);
    friKlokke = window.setTimeout(() => {
      fri = false;
      les();
    }, 400);
  };
  if (GROV)
    document.addEventListener(
      'click',
      (h) => {
        const lenke = h.target instanceof Element ? h.target.closest('a[href*="#"]') : null;
        if (!lenke || !snappPa) return;
        fri = true;
        snappPa = false;
        document.documentElement.classList.remove('vf-snapp');
        slippEtter();
      },
      true,
    );

  function storrelse() {
    // the same length of scroll per stop on every screen
    wrap!.style.height = `${Math.round(innerHeight * (1 + TOT * 0.78))}px`;
    bred = stage!.clientWidth;
    hoy = stage!.clientHeight;
    // As sharp as the screen, up to about 1.5 million points to draw: a phone gets its fine screen used, a
    // big screen is held at 1.5. A slow machine first loses edge smoothing, then some sharpness (see tegn)
    dpr =
      Math.min(devicePixelRatio || 1, Math.max(1.5, Math.sqrt(1.5e6 / Math.max(1, bred * hoy)))) *
      [1, 1, 0.8, 0.65][niva]!;
    renderer.setPixelRatio(dpr);
    renderer.setSize(bred, hoy, false);
    const w = Math.round(bred * dpr);
    const h = Math.round(hoy * dpr);
    rtA?.dispose();
    rtB?.dispose();
    rtA = new WebGLRenderTarget(w, h, {
      depthTexture: new DepthTexture(w, h, UnsignedIntType),
      samples: niva ? 0 : 4,
    });
    rtB = new WebGLRenderTarget(w, h, { count: 2 });
    for (const d of dofs) {
      d.uniforms.px!.value.set(1 / w, 1 / h);
      d.uniforms.rmax!.value = 12 * dpr;
    }
    plasserSnapp();
    stov.uniforms.uSkala!.value = (dpr * hoy) / 800;
    kamera.aspect = bred / hoy;
    // the ribbon stands left of the text: a little further left on a narrow screen
    const bredSkjerm = bred >= 900;
    skyv = bredSkjerm ? 0.19 : 0.2;
    andel = bredSkjerm ? 0.65 : 0.5;
    plass = bredSkjerm ? 0.78 : 0.44;
    // the end: the whole logo in the middle of the screen with the call to action under it
    const lw = Math.min(bred * 0.84, 680, (hoy * 0.5 * LOGO_B) / LOGO_H);
    const lh = (lw * LOGO_H) / LOGO_B;
    const mpx = (lw * MERKE_B) / LOGO_B;
    const topp = (hoy - lh - oppf!.offsetHeight) / 2;
    sluttZ = LOGO.z + (MERKE_B * hoy) / (2 * TAN * mpx);
    sluttY = ((topp + (lh * MERKE_MIDT_Y) / LOGO_H - hoy / 2) * MERKE_B) / mpx;
    vinduH = vindu!.clientHeight;
    sentre = punkter.map((el) => el.offsetTop + el.offsetHeight / 2);
    kamera.updateProjectionMatrix();
    skitten = true;
  }

  function les() {
    const r = wrap!.getBoundingClientRect();
    const vh = Math.max(1, innerHeight);
    over = Math.min(hoy, Math.max(0, r.top)); // the canvas stays on the screen from the moment the section comes into view
    inn = Math.min(1, Math.max(0, r.top / vh));
    ut = Math.min(1, Math.max(0, r.bottom / vh));
    mal = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
    // from the section's own place on the screen: an observer's margin is ignored when the page is shown inside another page
    synlig = !document.hidden && r.top < innerHeight * 1.25 && r.bottom > -innerHeight * 0.25;
    if (rolig.matches) mal = naermesteSted(reise, mal); // reduced motion: rest only at a stop
    // The background stands still and changes colour: dark while the section is on the screen.
    const morke = (1 - myk(inn / 0.95)) * myk(ut / 0.95);
    if (morkt) morkt.style.opacity = morke.toFixed(3);
    document.documentElement.classList.toggle('vf-mork', morke > 0.5);
    // the stops hold the page only while the section is on the screen; the rest of the page scrolls freely
    if (fri) slippEtter(); // still on its way to the place a link pointed at
    const holder = GROV && !fri && r.top < KANT * innerHeight && r.bottom > (1 - KANT) * innerHeight;
    if (holder !== snappPa) {
      snappPa = holder;
      document.documentElement.classList.toggle('vf-snapp', holder);
    }
  }

  function tegn(na: number) {
    requestAnimationFrame(tegn);
    // Off the screen nothing is drawn, but first the ribbon gets to finish what it was doing (gliding out, for one).
    // data-vf-pause: only for tests on machines without a graphics card.
    if ((!synlig && iRo) || rot.hasAttribute('data-vf-pause')) return;
    const raa = (na - forrige) / 1000 || 0;
    const dt = Math.min(0.05, raa);
    forrige = na;
    // if the frames come slowly for a while, the picture is drawn coarser so the movement stays smooth
    if (raa < 0.25) {
      treg = raa > 0.024 ? treg + 1 : Math.max(0, treg - 1);
      if (treg > 40 && niva < 3) {
        niva++;
        treg = 0;
        storrelse();
      }
    }
    const forP = p;
    if (rolig.matches) {
      p = mal;
      fart = 0;
    } else {
      // Follows the scroll softly: eases in when it starts and out when it lands. The way in to the first
      // stop and the way out to the logo follow more slowly than the changes between stops.
      const rolig2 =
        inn > 0 ||
        Math.min(p, mal) * TOT < INTRO + 0.02 ||
        Math.max(p, mal) * TOT > INTRO + KUM[N_ST - 1]! + 0.02;
      const om = 2 / (rolig2 ? (GROV ? 0.5 : 0.36) : GROV ? 0.11 : 0.2);
      const xx = om * dt;
      const ex = 1 / (1 + xx + 0.48 * xx * xx + 0.235 * xx * xx * xx);
      const av = p - mal;
      const t2 = (fart + om * av) * dt;
      fart = (fart - om * t2) * ex;
      p = mal + (av + t2) * ex;
    }
    if (Math.abs(mal - p) < 0.00002 && Math.abs(fart) < 0.0005) {
      p = mal;
      fart = 0;
    }
    if (!rolig.matches) tid += dt;
    if (p === forP && !skitten && rolig.matches) return;
    skitten = false;

    innM += (inn - innM) * Math.min(1, dt * (GROV ? 2.6 : 4));
    const gli = 0.75 * (1 - innM) + 0.25 * Math.min(1, (p * TOT) / INTRO); // 0: not yet on the screen, 1: in place
    const { k, f, kf, r, merke, ord, oppfordring } = stegVed(reise, p);
    const siste = k === N_ST - 1;
    // the whole ribbon glides: the point in focus moves along the mesh from stop to stop
    tilstand.fokus = siste ? REKKE[k]! - 130 * sm(f / 0.4) : mix(REKKE[k]!, REKKE[k + 1]!, kf - k);
    tilstand.fase = tid * 0.55 + p * 30;
    tilstand.r = r;
    const trang = Math.max(1, plass / (kamera.aspect * andel));
    // the ribbon has its place on the screen and does not follow the page up
    kamera.setViewOffset(bred, hoy, bred * skyv * (1 - r), 0, bred, hoy);
    // on the way in the ribbon glides along its own track (INNSPOR): quick at first, so the head shows early, and soft at the end
    tilstand.inn = rolig.matches
      ? 0
      : INN_LENGDE * Math.pow(1 - gli, 2) * (1 - 0.5 * sm((gli - 0.8) / 0.2)) * (gli < 1 ? 1 : 0);
    lerret!.style.translate = `0 ${-over}px`;
    // the camera stands still; it only pulls back for the logo
    kamera.position.set(0, mix(0, sluttY, r), mix(-FOKUS.z * (trang - 1), sluttZ, r));
    maal.copy(kamera.position).z -= 100;
    kamera.lookAt(maal);
    scene.visible = merke < 1;
    kamera.updateMatrixWorld();
    // the pointer: a ray from the camera through the pointer, followed softly
    tilstand.pek += ((rolig.matches ? 0 : pekMal) * (1 - r) - tilstand.pek) * Math.min(1, dt * 6);
    pekX += (pmx - pekX) * Math.min(1, dt * 12);
    pekY += (pmy - pekY) * Math.min(1, dt * 12);
    pv.set((pekX / bred) * 2 - 1, 1 - (pekY / hoy) * 2, 0.5)
      .unproject(kamera)
      .sub(kamera.position);
    tilstand.ox = kamera.position.x;
    tilstand.oy = kamera.position.y;
    tilstand.oz = kamera.position.z;
    tilstand.dx = pv.x / -pv.z;
    tilstand.dy = pv.y / -pv.z;
    for (const { g, kilde } of levende) {
      const pos = g.getAttribute('position') as BufferAttribute;
      plasser(kilde, pos.array as Float32Array);
      pos.needsUpdate = true;
    }

    flatemat.uniforms.uR!.value = sm((r - 0.55) / 0.45);
    for (const s of strek) s.mat.opacity = s.op * (1 - sm((r - 0.7) / 0.3));
    for (const bl of bilder)
      bl.mat.opacity =
        (0.3 + 0.7 * sm(1.3 - Math.abs(tilstand.fokus - S[bl.stopp]!) / 260)) * (1 - sm(r / 0.5));
    stov.uniforms.uTid!.value = tid;
    stov.uniforms.uSynlig!.value = (1 - sm((r - 0.6) / 0.4)) * (1 - sm(inn / 0.8));
    for (const d of dofs) {
      d.uniforms.fokus!.value = kamera.position.z - FOKUS.z;
      d.uniforms.apt!.value = 1 - sm(r / 0.8);
    }

    renderer.setRenderTarget(rtA!);
    renderer.render(scene, kamera);
    flate.material = dof1;
    dof1.uniforms.tC!.value = rtA!.texture;
    dof1.uniforms.tD!.value = rtA!.depthTexture;
    renderer.setRenderTarget(rtB!);
    renderer.render(flatScene, flatKam);
    flate.material = dof2;
    dof2.uniforms.tC!.value = rtB!.textures[0];
    dof2.uniforms.tK!.value = rtB!.textures[1];
    renderer.setRenderTarget(null);
    renderer.render(flatScene, flatKam);
    stov.uniforms.uFokus!.value = dof1.uniforms.fokus!.value;
    stov.uniforms.uApt!.value = dof1.uniforms.apt!.value;
    renderer.autoClear = false;
    renderer.render(stovscene, kamera);
    renderer.autoClear = true;

    // the text window scrolls on its own, to the text that belongs to the stop in focus.
    // The text is light, so it waits until the background has turned dark.
    const lys = 1 - sm(inn / 0.55);
    const i0 = Math.min(punkter.length - 1, kf | 0);
    const i1 = Math.min(punkter.length - 1, i0 + 1);
    rulle!.style.translate = `0 ${(vinduH / 2 - mix(sentre[i0]!, sentre[i1]!, kf - i0)).toFixed(1)}px`;
    punkter.forEach((el, n) => {
      const op = Math.max(0, 1 - Math.abs(kf - n) * 2.2) * (1 - sm(r / 0.3)) * lys;
      el.style.opacity = op.toFixed(3);
      el.classList.toggle('er-fremme', op > 0.5);
    });
    if (tittel) tittel.style.opacity = ((1 - sm(r / 0.4)) * lys).toFixed(3);
    // the real logo is laid exactly over the mesh mark: two points of the mark are projected to the screen
    if (merke > 0) {
      // only while the logo shows. Hidden, it takes no room, so it can never make the page wider than the screen
      pa.set(LOGO.x + MERKE_X - MERKE_MIDT_X, LOGO.y, LOGO.z).project(kamera);
      pb.set(LOGO.x + MERKE_X + MERKE_B - MERKE_MIDT_X, LOGO.y, LOGO.z).project(kamera);
      const xa = ((pa.x + 1) / 2) * bred;
      const xb = ((pb.x + 1) / 2) * bred;
      const ya = ((1 - pa.y) / 2) * hoy;
      const lw = ((xb - xa) * LOGO_B) / MERKE_B;
      finale!.style.width = `${lw.toFixed(2)}px`;
      finale!.style.height = `${((lw * LOGO_H) / LOGO_B).toFixed(2)}px`;
      finale!.style.transform = `translate(${(xa - (lw * MERKE_X) / LOGO_B).toFixed(2)}px,${(ya - (lw * MERKE_MIDT_Y) / LOGO_B).toFixed(2)}px)`;
    } else if (finale!.style.width !== '0px') {
      finale!.style.width = '0px';
      finale!.style.height = '0px';
      finale!.style.transform = 'none';
    }
    finale!.style.visibility = merke > 0 ? 'visible' : 'hidden';
    lmerke!.style.opacity = merke.toFixed(3);
    lord!.style.opacity = ord.toFixed(3);
    lord!.style.translate = `0 ${((1 - ord) * 14).toFixed(1)}px`;
    oppf!.style.opacity = oppfordring.toFixed(3);
    oppf!.style.translate = `0 ${((1 - oppfordring) * 14).toFixed(1)}px`;
    oppf!.classList.toggle('er-fremme', oppfordring > 0.5);
    const naa = merke > 0.5 ? N_ST : Math.round(kf);
    if (naa !== aktiv) {
      aktiv = naa;
      rot.dataset.vfSteg = String(naa);
      knapper.forEach((kn, i) => {
        if (i === naa) kn.setAttribute('aria-current', 'true');
        else kn.removeAttribute('aria-current');
      });
    }
    prikker!.style.opacity = ((1 - sm(inn / 0.3)) * sm(ut / 0.3)).toFixed(3);
    iRo = p === mal && Math.abs(inn - innM) < 0.002 && tilstand.pek < 0.01;
    rot.dataset.vfIgjen = tilstand.inn.toFixed(0);
  }

  addEventListener('scroll', les, { passive: true });
  addEventListener('resize', () => {
    storrelse();
    les();
  });
  rolig.addEventListener('change', () => {
    les();
    skitten = true;
  });
  // the pointer makes the mesh swell where it is. A finger does the same while it rests on the screen
  const pek = (h: PointerEvent) => {
    const b = lerret.getBoundingClientRect();
    pmx = h.clientX - b.left;
    pmy = h.clientY - b.top;
    if (!pekMal) {
      pekX = pmx;
      pekY = pmy;
    }
    pekMal = 1;
  };
  stage.addEventListener('pointermove', pek, { passive: true });
  stage.addEventListener('pointerdown', pek, { passive: true });
  for (const n of ['pointerleave', 'pointercancel'])
    stage.addEventListener(n, () => {
      pekMal = 0;
    });
  stage.addEventListener('pointerup', (h) => {
    if (h.pointerType !== 'mouse') pekMal = 0;
  });
  document.addEventListener('visibilitychange', () => {
    les();
    forrige = performance.now();
  });
  rot.classList.add('er-3d');
  storrelse();
  les();
  p = mal;
  requestAnimationFrame(tegn);
  return true;
}
