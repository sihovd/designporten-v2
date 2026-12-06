/** Felles typer for motoren. Alt på siden er de samme tolv båndene (b0–b11). */
export const N = 128;
export const ANTALL = 12;

/**
 * Ett bånd i én tilstand. Et bånd er en polylinje (c) med en halvbredde-vektor per punkt (h).
 * Bredden kan altså peke hvor som helst: langs normalen gir et bånd, en fast vektor gir en
 * flate (vegg, tak, etasje), og en vektor som vokser fra null gir en fasett.
 */
export interface Form {
  c: Float32Array; // 2N, senterlinje i dokumentkoordinater
  h: Float32Array; // 2N, halvbredde-vektor
  tw: Float32Array; // N, vridning i radianer (bredden skaleres med cos, lyset følger vinkelen)
  lch: Float32Array; // 3N, farge i OKLCH
  a: Float32Array; // N, dekning
  glans: number; // 0 = matt, plan flate; 1 = silke
  myk: number; // kantuskarphet i px (dybde)
  z: number; // tegnerekkefølge, høyest foran
  skygge: number; // 0..1
  lev: number; // 0..1, hvor mye båndet lever (bølge, vridning, berøring)
}

export function nyForm(): Form {
  return {
    c: new Float32Array(N * 2), h: new Float32Array(N * 2), tw: new Float32Array(N), lch: new Float32Array(N * 3),
    a: new Float32Array(N).fill(1), glans: 1, myk: 0.6, z: 0, skygge: 0.5, lev: 1,
  };
}

export interface Rekt { x: number; y: number; w: number; h: number }

/** Det en stasjon får vite om siden: sitt eget anker (dokumentkoordinater) og visningen. */
export interface Plass { r: Rekt; vw: number; vh: number; smal: boolean }

export interface Stasjon { id: string; lag: (p: Plass) => Form[] }
