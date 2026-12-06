/**
 * Layoutregisteret: HTML eier layouten, geometrien følger. Måler ankrene (data-stasjon) og
 * kapitlene (data-kapittel) i dokumentkoordinater. Kalles ved resize, fontlast og når
 * innholdet endrer høyde, aldri per bilde.
 */
import { Plass } from '../motor/typer';

export interface Maaling { plasser: Plass[]; sentre: number[]; kapitler: { id: string; topp: number }[]; vw: number; vh: number }

export function maal(stasjonsIder: string[]): Maaling {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const sy = window.scrollY;
  const smal = vw < 820;
  const plasser: Plass[] = [];
  const sentre: number[] = [];
  for (const id of stasjonsIder) {
    const el = document.querySelector<HTMLElement>(`[data-stasjon="${id}"]`);
    const b = el ? el.getBoundingClientRect() : new DOMRect(0, 0, vw, vh);
    const r = { x: b.left, y: b.top + sy, w: Math.max(40, b.width), h: Math.max(40, b.height) };
    plasser.push({ r, vw, vh, smal });
    sentre.push(r.y + r.h / 2);
  }
  // Stasjonene må ligge i stigende rekkefølge nedover siden for at reisen skal være entydig.
  for (let i = 1; i < sentre.length; i++) if (sentre[i] <= sentre[i - 1] + 1) sentre[i] = sentre[i - 1] + 1;
  const kapitler = Array.from(document.querySelectorAll<HTMLElement>('[data-kapittel]')).map((el) => ({
    id: el.dataset.kapittel ?? '',
    topp: el.getBoundingClientRect().top + sy,
  }));
  return { plasser, sentre, kapitler, vw, vh };
}
