/**
 * Do two modules come closer than the clearance? Every module is a vertical prism over its outline
 * on the plate (the rounding on top only makes it smaller), so it is enough to compare outlines.
 */
import type { Affin } from './plassering';

export interface Omriss {
  pk: Float64Array;
  min: [number, number];
  maks: [number, number];
}

export function verdensomriss(fot: [number, number][], M: Affin): Omriss {
  const pk = new Float64Array(fot.length * 2);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  fot.forEach(([x, y], i) => {
    const X = M[0] * x + M[2] * y + M[4],
      Y = M[1] * x + M[3] * y + M[5];
    pk[2 * i] = X;
    pk[2 * i + 1] = Y;
    x0 = Math.min(x0, X);
    y0 = Math.min(y0, Y);
    x1 = Math.max(x1, X);
    y1 = Math.max(y1, Y);
  });
  return { pk, min: [x0, y0], maks: [x1, y1] };
}

function inni(o: Omriss, x: number, y: number): boolean {
  const p = o.pk,
    n = p.length / 2;
  let inne = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[2 * i]!,
      yi = p[2 * i + 1]!,
      xj = p[2 * j]!,
      yj = p[2 * j + 1]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inne = !inne;
  }
  return inne;
}

function punktLinje(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax,
    dy = by - ay;
  const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** The distance between the outlines when it is below `klaring` (0 if they overlap), otherwise null. */
export function kolliderer(a: Omriss, b: Omriss, klaring: number): number | null {
  const m = klaring - 0.02;
  if (a.min[0] > b.maks[0] + m || b.min[0] > a.maks[0] + m) return null;
  if (a.min[1] > b.maks[1] + m || b.min[1] > a.maks[1] + m) return null;
  if (inni(b, a.pk[0]!, a.pk[1]!) || inni(a, b.pk[0]!, b.pk[1]!)) return 0;
  let minst = Infinity;
  const kant = (o: Omriss, i: number) => {
    const n = o.pk.length / 2,
      j = (i + 1) % n;
    return [o.pk[2 * i]!, o.pk[2 * i + 1]!, o.pk[2 * j]!, o.pk[2 * j + 1]!] as const;
  };
  // every vertex of one against the edges of the other near it (vertices are about 1 mm apart)
  for (const [p, q] of [
    [a, b],
    [b, a],
  ] as const) {
    const n = p.pk.length / 2,
      nq = q.pk.length / 2;
    for (let i = 0; i < n; i++) {
      const x = p.pk[2 * i]!,
        y = p.pk[2 * i + 1]!;
      if (x < q.min[0] - m || x > q.maks[0] + m || y < q.min[1] - m || y > q.maks[1] + m) continue;
      for (let j = 0; j < nq; j++) {
        const [ax, ay, bx, by] = kant(q, j);
        const d = punktLinje(x, y, ax, ay, bx, by);
        if (d < minst) minst = d;
      }
      if (inni(q, x, y)) return 0;
    }
  }
  return minst < m ? minst : null;
}
