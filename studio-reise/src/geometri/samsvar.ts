import { Contour, makeContour } from './kontur';

/** Fortegnsbestemt areal (y ned). Brukes til å normalisere omløpsretning. */
export function signedArea(c: Contour): number {
  let a = 0;
  const p = c.pts;
  for (let i = 0; i < c.n - 1; i++) a += p[i * 2] * p[i * 2 + 3] - p[i * 2 + 2] * p[i * 2 + 1];
  return a / 2;
}

export function isClosed(c: Contour, eps = 0.75): boolean {
  const p = c.pts;
  const e = (c.n - 1) * 2;
  return Math.hypot(p[0] - p[e], p[1] - p[e + 1]) < eps;
}

export function reversed(c: Contour): Contour {
  const o = makeContour(c.n);
  for (let i = 0; i < c.n; i++) {
    const j = c.n - 1 - i;
    o.pts[i * 2] = c.pts[j * 2];
    o.pts[i * 2 + 1] = c.pts[j * 2 + 1];
    o.corner[i] = c.corner[j];
  }
  return o;
}

/** Sirkulær forskyvning av en lukket kontur (siste punkt er duplikat av første). */
export function shifted(c: Contour, s: number): Contour {
  const m = c.n - 1;
  const o = makeContour(c.n);
  for (let i = 0; i < m; i++) {
    const j = (i + s) % m;
    o.pts[i * 2] = c.pts[j * 2];
    o.pts[i * 2 + 1] = c.pts[j * 2 + 1];
    o.corner[i] = c.corner[j];
  }
  o.pts[m * 2] = o.pts[0];
  o.pts[m * 2 + 1] = o.pts[1];
  o.corner[m] = o.corner[0];
  return o;
}

function centroid(c: Contour): [number, number] {
  let x = 0;
  let y = 0;
  for (let i = 0; i < c.n; i++) {
    x += c.pts[i * 2];
    y += c.pts[i * 2 + 1];
  }
  return [x / c.n, y / c.n];
}

/** Sum av kvadrert avstand punkt for punkt. relative = sammenlign form, ikke plassering. */
export function cost(a: Contour, b: Contour, relative = true): number {
  let ax = 0, ay = 0, bx = 0, by = 0;
  if (relative) {
    [ax, ay] = centroid(a);
    [bx, by] = centroid(b);
  }
  let s = 0;
  for (let i = 0; i < a.n; i++) {
    const dx = a.pts[i * 2] - ax - (b.pts[i * 2] - bx);
    const dy = a.pts[i * 2 + 1] - ay - (b.pts[i * 2 + 1] - by);
    s += dx * dx + dy * dy;
  }
  return s;
}

export interface Alignment {
  contour: Contour;
  shift: number;
  reversed: boolean;
  cost: number;
}

/**
 * Tilpass en fri lukket kontur til en fast referanse: normaliser omløpsretning og
 * finn den sirkulære startforskyvningen som minimerer avstanden.
 */
export function alignClosed(free: Contour, fixed: Contour): Alignment {
  let base = free;
  let rev = false;
  if (isClosed(fixed) && Math.sign(signedArea(free)) !== Math.sign(signedArea(fixed))) {
    base = reversed(free);
    rev = true;
  }
  const m = free.n - 1;
  const [fx, fy] = centroid(fixed);
  const [bx, by] = centroid(base);
  let best = 0;
  let bestCost = Infinity;
  const bp = base.pts;
  const fp = fixed.pts;
  for (let s = 0; s < m; s++) {
    let c = 0;
    for (let i = 0; i < m; i++) {
      const j = (i + s) % m;
      const dx = bp[j * 2] - bx - (fp[i * 2] - fx);
      const dy = bp[j * 2 + 1] - by - (fp[i * 2 + 1] - fy);
      c += dx * dx + dy * dy;
      if (c >= bestCost) break;
    }
    if (c < bestCost) {
      bestCost = c;
      best = s;
    }
  }
  return { contour: shifted(base, best), shift: best, reversed: rev, cost: bestCost };
}

/** Åpen bane mot fast referanse: sammenlign begge retninger. */
export function alignOpen(free: Contour, fixed: Contour, relative = false): Alignment {
  const r = reversed(free);
  const c0 = cost(free, fixed, relative);
  const c1 = cost(r, fixed, relative);
  return c1 < c0
    ? { contour: r, shift: 0, reversed: true, cost: c1 }
    : { contour: free, shift: 0, reversed: false, cost: c0 };
}

/** Antall selvkryssinger i senterlinjen (O(n²), kun for feilsøking). */
export function selfIntersections(pts: Float32Array, n: number): number {
  let count = 0;
  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i * 2], ay = pts[i * 2 + 1], bx = pts[i * 2 + 2], by = pts[i * 2 + 3];
    for (let j = i + 2; j < n - 1; j++) {
      if (i === 0 && j === n - 2) continue;
      const cx = pts[j * 2], cy = pts[j * 2 + 1], dx = pts[j * 2 + 2], dy = pts[j * 2 + 3];
      const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      const d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
      const d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
      const d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
      if (d1 * d2 < 0 && d3 * d4 < 0) count++;
    }
  }
  return count;
}
