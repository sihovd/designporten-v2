/**
 * The rift from Print to Studio (docs/design/studio.md, «The rift»): where the
 * camera is, and where that puts the two pages.
 *
 * Print is the front of a thick block of printed layers and Studio is its
 * back. The camera slides through a tear in the block, turns half way round
 * and stops exactly as far behind the block as it started in front of it, so
 * the first frame is the Print page and the last one is the Studio page.
 *
 * World: x right, y down, z towards the visitor, CSS pixels. Print lies in
 * z = 0 and Studio in z = −tykkelse. Pure arithmetic, no DOM.
 */

/** The whole sequence, in milliseconds (Sivert, 2026-12-22: three seconds). */
export const VARIGHET = 3000;

/** How much the tear leans; the camera rolls the same amount on its way through. */
export const HELNING = 0.24;

export interface Flate {
  bredde: number;
  hoyde: number;
}

export interface Kamera {
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical axis, 0 towards Print and π towards Studio. */
  sving: number;
  rull: number;
}

/** 3×3 rotation, row by row, from world to camera. */
export type Rotasjon = readonly [number, number, number, number, number, number, number, number, number];

/** Eye distance that shows a page at its natural size. */
export const brennvidde = ({ bredde, hoyde }: Flate) => Math.max(bredde, hoyde) * 1.05;
export const tykkelse = (f: Flate) => brennvidde(f) * 0.48;

export function mykt(fra: number, til: number, t: number): number {
  const x = Math.min(1, Math.max(0, (t - fra) / (til - fra)));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** Smooth curve through the points without overshoot (monotone cubic, Fritsch–Carlson). */
export function kurve(punkter: readonly (readonly [number, number])[], t: number): number {
  const pkt = (i: number) => punkter[i] as readonly [number, number];
  const n = punkter.length;
  if (t <= pkt(0)[0]) return pkt(0)[1];
  if (t >= pkt(n - 1)[0]) return pkt(n - 1)[1];
  const stigning = (i: number) => (pkt(i + 1)[1] - pkt(i)[1]) / (pkt(i + 1)[0] - pkt(i)[0]);
  const tangent = (i: number) => {
    if (i === 0 || i === n - 1) return 0;
    const a = stigning(i - 1);
    const b = stigning(i);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  let i = 0;
  while (t > pkt(i + 1)[0]) i++;
  const [t0, v0] = pkt(i);
  const [t1, v1] = pkt(i + 1);
  const h = t1 - t0;
  const s = (t - t0) / h;
  const s2 = s * s;
  const s3 = s2 * s;
  return (
    (2 * s3 - 3 * s2 + 1) * v0 +
    (s3 - 2 * s2 + s) * h * tangent(i) +
    (-2 * s3 + 3 * s2) * v1 +
    (s3 - s2) * h * tangent(i + 1)
  );
}

/** The camera at time t, 0–1. */
export function kamera(t: number, flate: Flate): Kamera {
  const f = brennvidde(flate);
  const T = tykkelse(flate);
  return {
    // swings a little out while turning, like someone stepping round a door
    x: flate.bredde * 0.1 * Math.sin(Math.PI * mykt(0.48, 1, t)),
    y: 0,
    z: kurve(
      [
        [0, f],
        [0.1, f * 0.985],
        [0.29, f * 0.36],
        // slowest between the walls
        [0.4, f * 0.02],
        [0.53, -T * 0.86],
        [0.61, -T - f * 0.42],
        [0.72, -T - f * 0.96],
        [0.84, -T - f * 1.03],
        [1, -T - f],
      ],
      t,
    ),
    sving: Math.PI * mykt(0.44, 0.9, t),
    rull: HELNING * mykt(0.12, 0.38, t) * (1 - mykt(0.46, 0.8, t)),
  };
}

export function rotasjon({ sving, rull }: Kamera): Rotasjon {
  const c = Math.cos(sving);
  const s = Math.sin(sving);
  const cr = Math.cos(rull);
  const sr = Math.sin(rull);
  // first undo the turn about y, then the roll about z
  return [cr * c, sr, -cr * s, -sr * c, cr, sr * s, s, 0, c];
}

/** `matrix3d(…)` for an element that fills the view, seen by the camera with its plane at z. */
export function sidematrise(k: Kamera, flate: Flate, side: 'print' | 'studio'): string {
  const f = brennvidde(flate);
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = rotasjon(k);
  // the back of the block is the page turned half round
  const v = side === 'print' ? 1 : -1;
  const z = (side === 'print' ? 0 : -tykkelse(flate)) - k.z;
  // column by column; the fourth row divides by the depth in front of the camera (−z) over f
  const kolonne = (x: number, y: number, dybde: number) => [x, y, dybde, -dybde / f];
  const tall = [
    ...kolonne(xx * v, yx * v, zx * v),
    ...kolonne(xy, yy, zy),
    ...kolonne(xz * v, yz * v, zz * v),
    ...kolonne(xz * z - xx * k.x - xy * k.y, yz * z - yx * k.x - yy * k.y, zz * z - zx * k.x - zy * k.y),
  ];
  return `matrix3d(${tall.map((n) => +n.toFixed(7)).join(',')})`;
}

/**
 * Whether the page can be drawn: the camera is on its own side of the block, and
 * no part of it reaches behind the camera (browsers draw that differently).
 */
export function synlig(k: Kamera, flate: Flate, side: 'print' | 'studio'): boolean {
  const n = brennvidde(flate) * 0.03;
  if (side === 'print') return k.z > n;
  const dybde = -tykkelse(flate) - k.z;
  if (dybde < n) return false;
  // depth of the page's nearest and farthest vertical edge in front of the camera
  const kant = (x: number) => (x - k.x) * Math.sin(k.sving) - dybde * Math.cos(k.sving);
  return Math.min(kant(-flate.bredde / 2), kant(flate.bredde / 2)) > n;
}
