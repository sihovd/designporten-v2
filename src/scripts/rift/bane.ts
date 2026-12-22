/**
 * The rift between Print and Studio (docs/design/studio.md, «The rift»): where
 * the camera is, and where that puts the two pages. The same way both ways.
 *
 * The page that is left (`fra`) is the front of a thick block of printed layers
 * and the page that is opened (`til`) is its back. The camera slides through a tear in the block, turns half way round
 * and stops exactly as far behind the block as it started in front of it, so
 * the first frame is the old page and the last one is the new page.
 *
 * World: x right, y down, z towards the visitor, CSS pixels. The old page lies
 * in z = 0 and the new one in z = −tykkelse. Pure arithmetic, no DOM.
 */

/** The whole sequence, in milliseconds (Sivert, 2026-12-22: a calmer turn, and more of the room). */
export const VARIGHET = 4000;

/** How much the tear leans; the camera rolls the same amount on its way through. */
export const HELNING = 0.24;

/** The two pages, and the room each of them is a screen in. */
export type Side = 'fra' | 'til';
export type Omrade = 'print' | 'studio';

export interface Flate {
  bredde: number;
  hoyde: number;
}

export interface Kamera {
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical axis, 0 towards the old page and −π towards the new one. */
  sving: number;
  rull: number;
}

/** 3×3 rotation, row by row, from world to camera. */
export type Rotasjon = readonly [number, number, number, number, number, number, number, number, number];

/** Eye distance that shows a page at its natural size; short, so the depth is strong. */
export const brennvidde = ({ bredde, hoyde }: Flate) => Math.max(bredde, hoyde) * 0.72;
export const tykkelse = (f: Flate) => brennvidde(f) * 0.42;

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

/**
 * The same curve with every change of speed rounded off: held still for a moment
 * at both ends and averaged over a sliding window, so it starts and stops softly
 * and still begins and ends exactly on its points.
 */
const VINDU = 0.07;
const PROVER = 8;
export function flyt(punkter: readonly (readonly [number, number])[], t: number): number {
  let sum = 0;
  let vekt = 0;
  for (let i = -PROVER; i <= PROVER; i++) {
    const v = 1 + Math.cos((Math.PI * i) / (PROVER + 1));
    const u = t + (VINDU * i) / PROVER;
    sum += v * kurve(punkter, (u - VINDU) / (1 - 2 * VINDU));
    vekt += v;
  }
  return sum / vekt;
}

/**
 * The camera at time t, 0–1: one unbroken movement. It drifts forward and a little
 * to the side, turns the whole way round while it is between the walls, backs
 * out into the other room, and lets the new page come up and fill the view. The turn never changes direction.
 */
export function kamera(t: number, flate: Flate): Kamera {
  const f = brennvidde(flate);
  const T = tykkelse(flate);
  const bred = flate.bredde > flate.hoyde;
  // furthest out: about 1 m from the old page's screen and 2.4 m from the new one's
  const uteFra = bred ? 2.3 : 2.5;
  const uteTil = bred ? 5.6 : 4.8;
  const pkt = (...p: [number, number][]) => flyt(p, t);
  return {
    x: pkt(
      [0, 0],
      [0.14, -f * 0.22],
      [0.3, 0],
      [0.4, 0],
      [0.68, -f * (bred ? 1.25 : 0.95)],
      [0.78, -f * (bred ? 1.2 : 0.9)],
      [1, 0],
    ),
    y: pkt([0, 0], [0.14, -f * 0.12], [0.31, 0], [0.4, 0], [0.7, -f * 0.36], [0.78, -f * 0.34], [1, 0]),
    z: pkt(
      [0, f],
      [0.15, f * uteFra],
      [0.2, f * uteFra * 0.92],
      [0.33, 0],
      [0.39, -T - f * 0.35],
      [0.64, -T - f * uteTil],
      [0.79, -T - f * uteTil * 0.97],
      [1, -T - f],
    ),
    // one calm half turn: it begins in the rift and goes on in the other room
    sving: -pkt(
      [0, 0],
      [0.14, 0.1],
      [0.32, 0.22],
      [0.54, Math.PI * 0.6],
      [0.7, Math.PI - 0.24],
      [0.8, Math.PI - 0.17],
      [1, Math.PI],
    ),
    rull: pkt([0, 0], [0.31, HELNING], [0.5, 0], [1, 0]),
  };
}

/** When the page gives way: three jerks. Each lets one pulse of light out. */
export const RYKK = [0.05, 0.125, 0.2] as const;
/** The scrap of the page tears loose at the second one. */
export const FLIK_LOS = RYKK[1];

const mykt = (a: number, b: number, t: number) => {
  const s = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return s * s * (3 - 2 * s);
};

export interface Revne {
  /** How much of its height the tear has run, 0 to 1. */
  lengde: number;
  /** Opening at the old page's face and at the new one's, 0 to 1. */
  bredde: readonly [number, number];
  /** 1 until that face is printed shut again. */
  apen: readonly [number, number];
}

/** The tear at time t: it opens bit by bit, and is wide open before the camera is there. */
export function revne(t: number): Revne {
  const rykk = (vekter: readonly [number, number, number], u: number) =>
    vekter.reduce((sum, v, i) => sum + v * mykt(RYKK[i] as number, (RYKK[i] as number) + 0.022, u), 0);
  const vidde = (u: number) => rykk([0.04, 0.24, 0.16], u) + 0.56 * mykt(0.21, 0.34, u);
  const apen = [1 - mykt(0.66, 0.82, t), 1 - mykt(0.79, 0.95, t)] as const;
  return {
    lengde: rykk([0.42, 0.4, 0.18], t),
    bredde: [vidde(t) * apen[0], vidde(t - 0.015) * apen[1]],
    apen,
  };
}

/** Steady light through the tear, 0 to 1. */
export const skinn = (t: number) => mykt(0.04, 0.1, t) * (1 - mykt(0.74, 0.92, t));

/** How far the lamps in the first room go down while the light comes through the page, 0 to 1. */
export const dempet = (t: number) => mykt(0.02, 0.1, t) * (1 - mykt(0.7, 0.9, t));

/**
 * The pulses of light, 0 to 1. Three in all, and never more: WCAG 2.3.1 allows
 * at most three flashes within a second.
 */
export const puls = (t: number) =>
  RYKK.reduce((sum, r) => sum + mykt(r - 0.004, r + 0.012, t) * (1 - mykt(r + 0.014, r + 0.052, t)), 0);

export function rotasjon({ sving, rull }: Kamera): Rotasjon {
  const c = Math.cos(sving);
  const s = Math.sin(sving);
  const cr = Math.cos(rull);
  const sr = Math.sin(rull);
  // first undo the turn about y, then the roll about z
  return [cr * c, sr, -cr * s, -sr * c, cr, sr * s, s, 0, c];
}

/** `matrix3d(…)` for an element that fills the view, seen by the camera with its plane at z. */
export function sidematrise(k: Kamera, flate: Flate, side: Side): string {
  const f = brennvidde(flate);
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = rotasjon(k);
  // the back of the block is the page turned half round
  const v = side === 'fra' ? 1 : -1;
  const z = (side === 'fra' ? 0 : -tykkelse(flate)) - k.z;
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
export function synlig(k: Kamera, flate: Flate, side: Side): boolean {
  const n = brennvidde(flate) * 0.03;
  const dybde = side === 'fra' ? k.z : -tykkelse(flate) - k.z;
  if (dybde < n) return false;
  // depth of the page's two vertical edges in front of the camera
  const fram = side === 'fra' ? Math.cos(k.sving) : -Math.cos(k.sving);
  const kant = (x: number) => (x - k.x) * Math.sin(k.sving) + dybde * fram;
  return Math.min(kant(-flate.bredde / 2), kant(flate.bredde / 2)) > n;
}
