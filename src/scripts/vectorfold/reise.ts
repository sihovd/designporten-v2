/**
 * VectorFold: how the scroll position maps to the journey (docs/design/studio.md, «VectorFold»).
 *
 * The journey is one stretch that finishes the way in, then one stretch per stop.
 * The last stretch is longer: there the mesh gathers into the logo. This file is
 * pure arithmetic, so the rules can be tested without a browser.
 */

const klem = (x: number) => Math.min(1, Math.max(0, x));
/** Ease in and out, softer than smoothstep. */
export const myk = (x: number) => {
  x = klem(x);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/** Smoothstep. */
export const sm = (x: number) => {
  x = klem(x);
  return x * x * (3 - 2 * x);
};

export interface Reise {
  /** Number of stops. */
  antall: number;
  /**
   * Touch screen: the browser itself stops the page at every stop (scroll snap),
   * so a whole stretch is change. With a mouse a stop rests for the first half of its stretch.
   */
  grov: boolean;
  /** Length of each stop's stretch. */
  vekt: number[];
  /** Where each stretch starts; one entry more than `vekt`. */
  kum: number[];
  /** Length of the first stretch, which finishes the way in. */
  intro: number;
  /** Whole length. */
  tot: number;
  /** Where along the journey (0–1) each stop rests; the last entry is the logo. */
  steder: number[];
}

export function lagReise(antall: number, grov: boolean): Reise {
  const vekt: number[] = [];
  const kum = [0];
  for (let k = 0; k < antall; k++) {
    const siste = k === antall - 1;
    vekt.push(grov ? (siste ? 2 : 1) : siste ? 3.6 : 1.6);
    kum.push(kum[k]! + vekt[k]!);
  }
  const intro = grov ? 0.35 : 0.6;
  const tot = kum[antall]! + intro;
  const steder = [...kum.slice(0, antall).map((k) => (intro + k) / tot), 1];
  return { antall, grov, vekt, kum, intro, tot, steder };
}

export interface Steg {
  /** The stop the journey is at or leaving. */
  k: number;
  /** How far through that stop's stretch, 0–1. */
  f: number;
  /** Stop number with the eased change to the next added, 0 to `antall - 1`. */
  kf: number;
  /** How far the mesh has gathered into the logo, 0–1. */
  r: number;
  /** Opacity of the real logo mark, the wordmark and the call to action, each 0–1. */
  merke: number;
  ord: number;
  oppfordring: number;
}

/** Where the journey stands at `p` (0–1 through the whole journey). */
export function stegVed(reise: Reise, p: number): Steg {
  const { antall, grov, vekt, kum, intro, tot } = reise;
  const x = Math.max(0, klem(p) * tot - intro);
  let k = 0;
  while (k < antall - 1 && x >= kum[k + 1]!) k++;
  const f = Math.min(1, (x - kum[k]!) / vekt[k]!);
  const siste = k === antall - 1;
  // the last stop has nothing to change to: it only gathers into the logo
  const e = siste ? 0 : grov ? myk(f) : myk((f - 0.52) / 0.42);
  const etter = grov ? 0.1 : 0.14;
  return {
    k,
    f,
    kf: k + e,
    r: siste ? (grov ? sm((f - 0.04) / 0.5) : sm((f - 0.12) / 0.46)) : 0,
    merke: siste ? sm((f - 0.46 - etter) / 0.07) : 0,
    ord: siste ? sm((f - 0.51 - etter) / 0.07) : 0,
    oppfordring: siste ? sm((f - 0.59 - etter) / 0.07) : 0,
  };
}

/** Reduced motion: the journey rests only at a stop, the one nearest to `p`. The logo counts as a stop. */
export function naermesteSted(reise: Reise, p: number): number {
  return reise.steder.reduce((a, b) => (Math.abs(b - p) < Math.abs(a - p) ? b : a), reise.steder[0]!);
}
