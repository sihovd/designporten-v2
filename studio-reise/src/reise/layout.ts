import { STASJONER, StasjonInn } from '../motor/motor';
import { Oppsett, Rect } from '../motor/typer';

export interface Kapittel { id: string; el: HTMLElement; topp: number; hoyde: number }

export interface Maaling {
  oppsett: Oppsett;
  stasjoner: StasjonInn[];
  /** Minste halve hvilelengde per stasjon (viewporthøyder) */
  kapitler: Kapittel[];
  dokH: number;
  maksScroll: number;
}

const dok = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { x: r.left + window.scrollX, y: r.top + window.scrollY, w: r.width, h: r.height };
};

/**
 * LayoutRegistry: måler HTML-ankrene i dokumentkoordinater. Kjøres ved oppstart, når
 * skriftene er lastet, ved resize og når innholdet endrer høyde. Aldri per bilde.
 */
export function maal(): Maaling {
  const w = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const a: Record<string, Rect> = {};
  document.querySelectorAll<HTMLElement>('[data-anker]').forEach((el) => {
    a[el.dataset.anker!] = dok(el);
  });
  const stasjoner: StasjonInn[] = [];
  document.querySelectorAll<HTMLElement>('[data-stasjon]').forEach((el) => {
    const id = el.dataset.stasjon!;
    if (!STASJONER[id]) return;
    const r = dok(el);
    if (r.w < 4 || r.h < 4) return;
    stasjoner.push({ id, rect: r });
  });
  const kapitler: Kapittel[] = Array.from(document.querySelectorAll<HTMLElement>('[data-kapittel]')).map((el) => {
    const r = dok(el);
    return { id: el.dataset.kapittel!, el, topp: r.y, hoyde: r.h };
  });
  const dokH = document.documentElement.scrollHeight;
  return {
    oppsett: { w, vh, enhet: Math.min(1.3, Math.max(0.62, Math.min(w, vh) / 820)), a },
    stasjoner,
    kapitler,
    dokH,
    maksScroll: Math.max(1, dokH - vh),
  };
}
