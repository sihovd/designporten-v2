/**
 * Geometry for the Studio motif (docs/design/studio.md, «Motivet»).
 *
 * Every element is one closed path built from four corners with a rounding
 * radius. A circle, a rounded rectangle, a diamond, an isometric face and a
 * thick line are all the same structure (four corner arcs and four edges), so
 * any of them can be interpolated into any other number by number.
 */

/** x0,y0 … x3,y3: four corners, clockwise. */
export type Hjorner = readonly [number, number, number, number, number, number, number, number];

export interface Form {
  p: Hjorner;
  /** Corner radius, clamped to half of the shorter neighbouring edge. */
  r: number;
}

export const rekt = (x: number, y: number, b: number, h: number, r = 0): Form => ({
  p: [x, y, x + b, y, x + b, y + h, x, y + h],
  r,
});

export const sirkel = (cx: number, cy: number, r: number): Form => rekt(cx - r, cy - r, 2 * r, 2 * r, r);

/** Diamond: top, right, bottom, left. */
export const rombe = (cx: number, cy: number, b: number, h: number, r = 0): Form => ({
  p: [cx, cy - h, cx + b, cy, cx, cy + h, cx - b, cy],
  r,
});

export const fir = (p: Hjorner, r = 0): Form => ({ p, r });

/** A line with thickness `t` and round ends. */
export function linje(x1: number, y1: number, x2: number, y2: number, t: number): Form {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * (t / 2);
  const ny = (dx / l) * (t / 2);
  return {
    p: [x1 - nx, y1 - ny, x2 - nx, y2 - ny, x2 + nx, y2 + ny, x1 + nx, y1 + ny],
    r: t / 2,
  };
}

/** Bézier handle length for a quarter circle. */
const KAPPA = 0.5523;

/** 32 numbers: per corner the arc's start, two handles and end. */
export function tall(f: Form): number[] {
  const ut: number[] = [];
  for (let i = 0; i < 4; i++) {
    const x = f.p[i * 2]!;
    const y = f.p[i * 2 + 1]!;
    const fx = f.p[((i + 3) % 4) * 2]!;
    const fy = f.p[((i + 3) % 4) * 2 + 1]!;
    const nx = f.p[((i + 1) % 4) * 2]!;
    const ny = f.p[((i + 1) % 4) * 2 + 1]!;
    const lf = Math.hypot(fx - x, fy - y);
    const ln = Math.hypot(nx - x, ny - y);
    const r = Math.max(0, Math.min(f.r, lf / 2, ln / 2));
    const sx = lf ? x + ((fx - x) / lf) * r : x;
    const sy = lf ? y + ((fy - y) / lf) * r : y;
    const ex = ln ? x + ((nx - x) / ln) * r : x;
    const ey = ln ? y + ((ny - y) / ln) * r : y;
    ut.push(
      sx,
      sy,
      sx + (x - sx) * KAPPA,
      sy + (y - sy) * KAPPA,
      ex + (x - ex) * KAPPA,
      ey + (y - ey) * KAPPA,
      ex,
      ey,
    );
  }
  return ut;
}

const a = (n: number) => String(Math.round(n * 10) / 10);

/** SVG path data for 32 numbers from `tall()`. */
export function sti(t: readonly number[]): string {
  let d = '';
  for (let i = 0; i < 4; i++) {
    const o = i * 8;
    d +=
      `${i === 0 ? 'M' : 'L'}${a(t[o]!)} ${a(t[o + 1]!)}` +
      `C${a(t[o + 2]!)} ${a(t[o + 3]!)} ${a(t[o + 4]!)} ${a(t[o + 5]!)} ${a(t[o + 6]!)} ${a(t[o + 7]!)}`;
  }
  return d + 'Z';
}

export type Rgb = readonly [number, number, number];

export function rgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const farge = (c: Rgb): string => `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])})`;

export const mellom = (fra: number, til: number, t: number): number => fra + (til - fra) * t;

/** Smooth start and stop. */
export const myk = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** One element in one scene, ready to draw or interpolate. */
export interface Tilstand {
  form: number[];
  fyll: Rgb;
  /** Fill opacity. */
  fo: number;
  strek: Rgb;
  /** Stroke width; 0 is no stroke. */
  sw: number;
  /** Opacity of the whole element. */
  o: number;
}

export function blandet(fra: Tilstand, til: Tilstand, t: number): Tilstand {
  if (t <= 0) return fra;
  if (t >= 1) return til;
  // An element that is hidden at one end takes the visible end's colour, so it does not flash through grey.
  const fyllFra = fra.o === 0 ? til.fyll : fra.fyll;
  const fyllTil = til.o === 0 ? fra.fyll : til.fyll;
  const strekFra = fra.o === 0 || fra.sw === 0 ? til.strek : fra.strek;
  const strekTil = til.o === 0 || til.sw === 0 ? fra.strek : til.strek;
  return {
    form: fra.form.map((v, i) => mellom(v, til.form[i]!, t)),
    fyll: [0, 1, 2].map((i) => mellom(fyllFra[i]!, fyllTil[i]!, t)) as unknown as Rgb,
    fo: mellom(fra.fo, til.fo, t),
    strek: [0, 1, 2].map((i) => mellom(strekFra[i]!, strekTil[i]!, t)) as unknown as Rgb,
    sw: mellom(fra.sw, til.sw, t),
    o: mellom(fra.o, til.o, t),
  };
}

/** Attributes for one <path>. */
export function attributter(t: Tilstand): Record<string, string> {
  return {
    d: sti(t.form),
    fill: farge(t.fyll),
    'fill-opacity': a(t.fo * 100) === '100' ? '1' : String(Math.round(t.fo * 100) / 100),
    stroke: t.sw > 0.01 ? farge(t.strek) : 'none',
    'stroke-width': a(t.sw),
    opacity: String(Math.round(t.o * 100) / 100),
  };
}
