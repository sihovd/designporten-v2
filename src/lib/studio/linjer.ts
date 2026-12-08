/**
 * The quiet lines behind the Studio page (docs/design/studio.md, «The lines»).
 * Bundles of curves that share one long swell; each bundle opens and gathers
 * again along the way, and a short wave walks from line to line, so neighbours
 * follow each other like strings. Generated here, drawn once on the server.
 */

export const LINJEFLATE = { b: 1600, h: 1500 } as const;

export interface Linjevalg {
  /** Number of lines in the bundle. */
  antall: number;
  /** Widest distance between two lines. */
  avstand: number;
  /** Height of the bundle's middle at the left edge. */
  senter: number;
  /** How far the bundle falls from left to right. */
  fall: number;
  /** Phase offset for the whole bundle. */
  fase: number;
}

const a = (n: number) => String(Math.round(n * 10) / 10);

/** Height of line `i` at `x`. */
export function hoyde(i: number, x: number, v: Linjevalg): number {
  const u = x / LINJEFLATE.b;
  const plass = i - (v.antall - 1) / 2;
  // the bundle opens and gathers again along the way, like strings held at two ends
  const apning = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(u * Math.PI * 2 + v.fase * 2.3));
  return (
    v.senter +
    v.fall * u +
    // the long swell every line shares
    130 * Math.sin(u * Math.PI * 1.3 + v.fase) +
    plass * v.avstand * apning +
    // the harmony: a short wave whose phase walks from line to line
    10 * Math.sin(u * Math.PI * 3.2 + plass * 0.32 + v.fase)
  );
}

/** SVG path data for one line: a smooth curve through evenly spaced points. */
export function linjesti(i: number, v: Linjevalg, steg = 80): string {
  const punkter: [number, number][] = [];
  for (let x = -steg; x <= LINJEFLATE.b + steg; x += steg) punkter.push([x, hoyde(i, x, v)]);
  let d = `M${a(punkter[0]![0])} ${a(punkter[0]![1])}`;
  // Catmull-Rom through the points, written as cubic Béziers
  for (let n = 0; n < punkter.length - 1; n++) {
    const p0 = punkter[Math.max(0, n - 1)]!;
    const p1 = punkter[n]!;
    const p2 = punkter[n + 1]!;
    const p3 = punkter[Math.min(punkter.length - 1, n + 2)]!;
    d +=
      `C${a(p1[0] + (p2[0] - p0[0]) / 6)} ${a(p1[1] + (p2[1] - p0[1]) / 6)} ` +
      `${a(p2[0] - (p3[0] - p1[0]) / 6)} ${a(p2[1] - (p3[1] - p1[1]) / 6)} ${a(p2[0])} ${a(p2[1])}`;
  }
  return d;
}

export const linjefamilie = (v: Linjevalg): string[] =>
  Array.from({ length: v.antall }, (_, i) => linjesti(i, v));
