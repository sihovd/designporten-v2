/** OKLCH-farger med gamut-håndtering ved chroma-reduksjon. */
export interface Oklch { l: number; c: number; h: number }

function toLinear(l: number, c: number, hDeg: number): [number, number, number] {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const L = l_ * l_ * l_;
  const M = m_ * m_ * m_;
  const S = s_ * s_ * s_;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
}

const inGamut = (r: number, g: number, b: number): boolean =>
  r >= -0.0005 && r <= 1.0005 && g >= -0.0005 && g <= 1.0005 && b >= -0.0005 && b <= 1.0005;

const enc = (v: number): number => {
  const x = Math.min(1, Math.max(0, v));
  return Math.round((x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055) * 255);
};

/** Konverter til sRGB. Utenfor gamut: behold lyshet og fargetone, reduser chroma (binærsøk). */
export function oklchToCss(l: number, c: number, h: number): string {
  let [r, g, b] = toLinear(l, c, h);
  if (!inGamut(r, g, b)) {
    let lo = 0;
    let hi = c;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      [r, g, b] = toLinear(l, mid, h);
      if (inGamut(r, g, b)) lo = mid;
      else hi = mid;
    }
    [r, g, b] = toLinear(l, lo, h);
  }
  return `rgb(${enc(r)},${enc(g)},${enc(b)})`;
}

/** Interpolasjon i OKLCH med korteste fargetonebane. */
export function lerpOklch(a: Oklch, b: Oklch, t: number, out: Oklch): Oklch {
  let dh = ((b.h - a.h) % 360 + 540) % 360 - 180;
  // Nær grå: la fargetonen følge den fargen som faktisk har chroma.
  if (a.c < 0.01) dh = 0;
  out.l = a.l + (b.l - a.l) * t;
  out.c = a.c + (b.c - a.c) * t;
  out.h = (a.c < 0.01 ? b.h : a.h) + dh * t;
  return out;
}

export interface Palette { name: string; label: string; stops: Oklch[] }

/**
 * Paletter er kuraterte baner gjennom OKLCH. Koordinat 0..1 langs banen;
 * nabostopp ligger nær hverandre i fargetone, så korteste bane er alltid den tilsiktede.
 */
export const PALETTES: Palette[] = [
  {
    name: 'opprinnelse',
    label: 'Opprinnelse (full)',
    stops: [
      { l: 0.83, c: 0.165, h: 84 }, // safran
      { l: 0.7, c: 0.2, h: 47 }, // oransje — opprinnelsen
      { l: 0.7, c: 0.18, h: 27 }, // korall
      { l: 0.6, c: 0.25, h: 354 }, // magenta
      { l: 0.5, c: 0.23, h: 303 }, // fiolett
      { l: 0.46, c: 0.21, h: 264 }, // kobolt
      { l: 0.77, c: 0.125, h: 196 }, // turkis
    ],
  },
  {
    name: 'varm',
    label: 'Varm analog',
    stops: [
      { l: 0.86, c: 0.15, h: 90 },
      { l: 0.76, c: 0.18, h: 66 },
      { l: 0.7, c: 0.2, h: 47 },
      { l: 0.68, c: 0.2, h: 32 },
      { l: 0.62, c: 0.23, h: 14 },
      { l: 0.56, c: 0.24, h: 356 },
      { l: 0.46, c: 0.2, h: 340 },
    ],
  },
  {
    name: 'kald',
    label: 'Kald kontrast',
    stops: [
      { l: 0.7, c: 0.2, h: 47 },
      { l: 0.62, c: 0.24, h: 5 },
      { l: 0.52, c: 0.23, h: 310 },
      { l: 0.46, c: 0.21, h: 270 },
      { l: 0.55, c: 0.17, h: 245 },
      { l: 0.72, c: 0.13, h: 210 },
      { l: 0.84, c: 0.1, h: 185 },
    ],
  },
  {
    name: 'mono',
    label: 'Monokrom oransje',
    stops: [
      { l: 0.86, c: 0.13, h: 78 },
      { l: 0.78, c: 0.17, h: 64 },
      { l: 0.72, c: 0.19, h: 52 },
      { l: 0.68, c: 0.2, h: 44 },
      { l: 0.6, c: 0.19, h: 40 },
      { l: 0.52, c: 0.16, h: 38 },
      { l: 0.42, c: 0.12, h: 36 },
    ],
  },
];

const tmp: Oklch = { l: 0, c: 0, h: 0 };

/** Farge langs paletten. dl = lyshetsjustering, cs = chroma-skala. */
export function paletteCss(p: Palette, coord: number, dl = 0, cs = 1): string {
  const x = Math.min(1, Math.max(0, coord)) * (p.stops.length - 1);
  const i = Math.min(p.stops.length - 2, Math.floor(x));
  lerpOklch(p.stops[i], p.stops[i + 1], x - i, tmp);
  return oklchToCss(Math.min(0.97, Math.max(0.2, tmp.l + dl)), tmp.c * cs, tmp.h);
}
