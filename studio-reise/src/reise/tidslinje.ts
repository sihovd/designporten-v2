import { Posisjon, Rect } from '../motor/typer';

export interface Hold { a: number; b: number }

/**
 * JourneyTimeline: hver stasjon holdes stille (bortsett fra sin egen lokale hvile u) mens
 * ankeret passerer midten av skjermen. Mellom to hold morpher geometrien. Grensene regnes
 * ut fra målte ankre; ingen scrollgrenser er hardkodet.
 */
export function lagHold(rects: Rect[], hvile: number[], vh: number, maksScroll: number): Hold[] {
  const F = vh * 0.5;
  const hold = rects.map((r, i) => {
    const c = r.y + r.h / 2;
    const half = Math.max(vh * hvile[i], (r.h - vh * 0.55) / 2);
    return { a: c - F - half, b: c - F + half };
  });
  if (!hold.length) return hold;
  hold[0].a = Math.min(hold[0].a, 0);
  hold[0].b = Math.max(hold[0].b, Math.min(vh * 0.22, maksScroll));
  const sist = hold[hold.length - 1];
  sist.a = Math.min(sist.a, maksScroll - vh * 0.08);
  sist.b = Math.max(sist.b, maksScroll + 1);
  // Overlappende hold deles på midten, med en minste overgang.
  const minGap = vh * 0.22;
  for (let i = 0; i < hold.length - 1; i++) {
    const A = hold[i];
    const B = hold[i + 1];
    if (B.a - A.b < minGap) {
      const mid = (A.b + B.a) / 2;
      A.b = Math.max(A.a, mid - minGap / 2);
      B.a = Math.min(B.b, mid + minGap / 2);
    }
  }
  return hold;
}

export function posisjon(y: number, hold: Hold[]): Posisjon {
  const n = hold.length;
  if (!n) return { i: 0, t: 0, u: 0 };
  for (let i = 0; i < n; i++) {
    const h = hold[i];
    if (y < h.a) {
      if (i === 0) return { i: 0, t: 0, u: 0 };
      const p = hold[i - 1];
      const D = Math.max(1, h.a - p.b);
      const t = Math.min(1, Math.max(0, (y - p.b) / D));
      // Kamera: formen følger siden i starten og slutten av overgangen og bæres med
      // deg i midten, så den aldri flyr ut av bildet. Farten er lik sidens i begge ender.
      const ms = t * t * (3 - 2 * t);
      const c = D * (-t * (1 - ms) + (1 - t) * ms);
      return { i: i - 1, t, u: 1, dA: y - p.b + c, dB: y - h.a + c };
    }
    if (y <= h.b) return { i, t: 0, u: h.b > h.a ? (y - h.a) / (h.b - h.a) : 0.5 };
  }
  return { i: n - 1, t: 0, u: 1 };
}
