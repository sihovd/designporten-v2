/** OKLCH → sRGB med gamut-håndtering ved chroma-reduksjon. Hentet fra MorphForge (color/oklch.ts). */
export type Lch = [l: number, c: number, h: number];

function tilLinear(l: number, c: number, hDeg: number, ut: Float32Array | number[]): void {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const L = l_ * l_ * l_;
  const M = m_ * m_ * m_;
  const S = s_ * s_ * s_;
  ut[0] = 4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S;
  ut[1] = -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S;
  ut[2] = -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S;
}

const iGamut = (v: number[] | Float32Array): boolean =>
  v[0] >= -0.0005 && v[0] <= 1.0005 && v[1] >= -0.0005 && v[1] <= 1.0005 && v[2] >= -0.0005 && v[2] <= 1.0005;

const kod = (v: number): number => {
  const x = v < 0 ? 0 : v > 1 ? 1 : v;
  return x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
};

const tmp = [0, 0, 0];

/** Skriver sRGB 0..1 til ut[o..o+2]. Utenfor gamut: behold lyshet og fargetone, reduser chroma. */
export function oklchTilRgb(l: number, c: number, h: number, ut: Float32Array | number[], o = 0): void {
  tilLinear(l, c, h, tmp);
  if (!iGamut(tmp)) {
    let lav = 0;
    let hoy = c;
    for (let i = 0; i < 9; i++) {
      const midt = (lav + hoy) / 2;
      tilLinear(l, midt, h, tmp);
      if (iGamut(tmp)) lav = midt;
      else hoy = midt;
    }
    tilLinear(l, lav, h, tmp);
  }
  ut[o] = kod(tmp[0]);
  ut[o + 1] = kod(tmp[1]);
  ut[o + 2] = kod(tmp[2]);
}

export function oklchCss(l: number, c: number, h: number): string {
  const v = [0, 0, 0];
  oklchTilRgb(l, c, h, v);
  return `rgb(${Math.round(v[0] * 255)},${Math.round(v[1] * 255)},${Math.round(v[2] * 255)})`;
}

/** Kuraterte baner gjennom OKLCH. Nabostopp ligger nær hverandre i fargetone. */
export const PALETTER: Record<string, Lch[]> = {
  // safran → oransje (opprinnelsen) → korall → magenta → fiolett → kobolt → turkis
  full: [[0.84, 0.16, 84], [0.72, 0.19, 50], [0.69, 0.19, 28], [0.61, 0.24, 356], [0.52, 0.22, 305], [0.5, 0.2, 266], [0.76, 0.125, 198]],
  varm: [[0.88, 0.14, 88], [0.79, 0.17, 68], [0.72, 0.19, 50], [0.68, 0.2, 34], [0.63, 0.22, 16], [0.57, 0.23, 358], [0.48, 0.2, 340]],
  kald: [[0.72, 0.19, 50], [0.62, 0.23, 5], [0.53, 0.22, 310], [0.49, 0.2, 270], [0.57, 0.17, 245], [0.73, 0.13, 210], [0.85, 0.1, 185]],
  oransje: [[0.9, 0.11, 82], [0.82, 0.16, 68], [0.75, 0.185, 56], [0.7, 0.195, 47], [0.64, 0.19, 40], [0.56, 0.17, 36], [0.46, 0.13, 32]],
};

/** Farge langs en palett, koordinat 0..1. Korteste fargetonebane mellom nabostopp. */
export function palett(navn: string, k: number, dl = 0, cs = 1): Lch {
  const st = PALETTER[navn];
  const x = (k < 0 ? 0 : k > 1 ? 1 : k) * (st.length - 1);
  const i = Math.min(st.length - 2, Math.floor(x));
  const t = x - i;
  const a = st[i];
  const b = st[i + 1];
  const dh = (((b[2] - a[2]) % 360) + 540) % 360 - 180;
  return [a[0] + (b[0] - a[0]) * t + dl, (a[1] + (b[1] - a[1]) * t) * cs, a[2] + dh * t];
}
