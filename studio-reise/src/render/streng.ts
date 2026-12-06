import { centerPath, ribbonSides } from '../geometri/baand';
import { PALETTES } from '../farge/oklch';
import { Motor } from '../motor/motor';
import { Bilde } from '../motor/typer';

/** Bilde → SVG-tekst. Brukes til stillbildene på prosjektsidene, laget ved bygging. */
export function bildeTilSvg(bilde: Bilde, w: number, h: number, prefiks: string, tittel: string): string {
  const defs: string[] = [];
  const baand: string[] = [];
  bilde.bands.forEach((b, j) => {
    if (b.vekt < 0.01) return;
    const id = `${prefiks}-${j}`;
    const stopp = b.stopp.map((c, q) => `<stop offset="${(q / (b.stopp.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('');
    defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${b.gx1.toFixed(1)}" y1="${b.gy1.toFixed(1)}" x2="${b.gx2.toFixed(1)}" y2="${b.gy2.toFixed(1)}">${stopp}</linearGradient>`);
    const s = ribbonSides(b.pts, b.corner, b.half, b.n);
    const g: string[] = [];
    if (b.dekk > 0.01) g.push(`<path d="${centerPath(b.pts, b.corner, b.n, true)}" fill="#f7f3ec" fill-opacity="${b.dekk.toFixed(2)}"/>`);
    if (b.fyll > 0.003) g.push(`<path d="${centerPath(b.pts, b.corner, b.n, true)}" fill="${b.stopp[2]}" fill-opacity="${(b.fyll * b.vekt).toFixed(3)}"/>`);
    if (s.back) g.push(`<path d="${s.back}" fill="url(#${id})"/><path d="${s.back}" fill="#2a1408" fill-opacity="0.22"/>`);
    if (s.front) g.push(`<path d="${s.front}" fill="url(#${id})"/>`);
    baand.push(`<g opacity="${b.vekt.toFixed(3)}">${g.join('')}</g>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${tittel}"><defs>${defs.join('')}</defs>${baand.join('')}</svg>`;
}

/** Stillbilde av én stasjon i et eget lerret. */
export function stasjonSvg(stasjon: string, w: number, h: number, tittel: string): string {
  const rect = { x: w * 0.06, y: h * 0.06, w: w * 0.88, h: h * 0.88 };
  const o = { w, vh: h, enhet: Math.min(1.3, Math.max(0.62, Math.min(w, h) / 820)), a: {} };
  const m = new Motor(o, [{ id: stasjon, rect }], { punkter: 160, ekko: 0 }, PALETTES[0]);
  return bildeTilSvg(m.stillbilde(0), w, h, `p-${stasjon}`, tittel);
}
