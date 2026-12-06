/** Rektangel i dokumentkoordinater (CSS-piksler fra toppen av dokumentet). */
export interface Rect { x: number; y: number; w: number; h: number }

/**
 * Målt layout. Alle ankre er i dokumentkoordinater, så geometrien bor i dokumentet
 * og følger innholdet. Kameraet er bare en forskyvning med scrollposisjonen.
 */
export interface Oppsett {
  /** Viewportbredde og -høyde */
  w: number;
  vh: number;
  /** Skala for strekbredder: 1 ved ca. 820 px korteste side */
  enhet: number;
  a: Record<string, Rect>;
}

export interface Kvalitet { punkter: number; ekko: number }

export interface BaandBilde {
  id: string;
  forelder: string | null;
  n: number;
  pts: Float32Array;
  corner: Float32Array;
  half: Float32Array;
  vekt: number;
  fyll: number;
  /** Dekkende papirflate under fyllet (0..1): gir ekte overlapp i isometri */
  dekk: number;
  stopp: string[];
  gx1: number; gy1: number; gx2: number; gy2: number;
  ekko: Float32Array;
  ekkoAlfa: number;
}

export interface Bilde {
  stasjon: string;
  overgang: string;
  bands: BaandBilde[];
}

/** Stil per bånd. Interpoleres for seg, uavhengig av posisjon. */
export interface Stil {
  bredde: number; fyll: number; vekt: number;
  c0: number; c1: number; dl: number; cs: number; boelge: number;
  vri: number; ga: number; idle: number; avsmal: number; idleK: number;
  myk: number; tk: number; ramme: number; dekk: number;
}

export function tomStil(): Stil {
  return { bredde: 2, fyll: 0, vekt: 1, c0: 0.17, c1: 0.17, dl: 0, cs: 1, boelge: 0, vri: 0, ga: Math.PI / 2, idle: 0, avsmal: 0, idleK: 2, myk: 0, tk: 4, ramme: 0, dekk: 0 };
}
export const STIL_NOKLER = Object.keys(tomStil()) as (keyof Stil)[];

/** Posisjon langs reisen: stasjon i, overgang t (0 = står på stasjonen) og lokal hvile u. */
export interface Posisjon {
  i: number; t: number; u: number;
  /** Loddrett forskyvning av fra- og til-formen under en overgang (kamerakorreksjon) */
  dA?: number; dB?: number;
}
