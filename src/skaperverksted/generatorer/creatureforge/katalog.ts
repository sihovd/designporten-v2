/**
 * The module catalogue made in Blender (`scripts/creatureforge/lag_moduler.py`): which modules exist,
 * their connectors and outlines, the joint standard, and the swing measured for every pair. The
 * meshes are fetched once and kept.
 */
import { verkstedressurs } from '../../../lib/nettsti';

export type Kjonn = 'hann' | 'hunn';
export type Koblingstype = 'kjede' | 'lem';
export type Kategori = 'hode' | 'kropp' | 'hale' | 'lem';

/** A connector in the module's own frame: the joint axis at (x, y), the partner towards `vinkel` (degrees). */
export interface Kobling {
  id: string;
  kjonn: Kjonn;
  x: number;
  y: number;
  vinkel: number;
  type: Koblingstype;
}

export interface Modulinfo {
  id: string;
  navn: string;
  kategori: Kategori;
  fil: string;
  miniatyr: string;
  punkter: number;
  trekanter: number;
  boks: { min: [number, number, number]; maks: [number, number, number] };
  /** mm³ */
  volum: number;
  kontroll: { lukket: boolean; biter: number; volum: number };
  /** The outline on the plate (z = 0), counter-clockwise, in the module's frame. */
  fotavtrykk: [number, number][];
  koblinger: Kobling[];
}

/** How far a male module turns in a female connector before the parts come closer than the clearance. */
export interface Par {
  hunn: [string, string];
  hann: [string, string];
  speilet: boolean;
  minus: number;
  pluss: number;
  /** Smallest distance at 0° (mm). */
  avstand: number;
}

export interface Katalog {
  skjema: string;
  laget: string;
  enhet: 'mm';
  ledd: {
    id: string;
    klaring: number;
    midtHoyde: number;
    knokeRadius: number;
    knokeTopp: number;
    armHalvdiagonal: number;
    husRadius: number;
    friRadius: number;
    armLengde: number;
    typer: Record<Koblingstype, { kile: number; sving: number }>;
    hannKile: number;
  };
  moduler: Modulinfo[];
  par: Par[];
}

export interface Modulmesh {
  posisjoner: Float32Array;
  indekser: Uint32Array;
}

type Kilde = (fil: string) => Promise<ArrayBuffer>;

const nettkilde: Kilde = async (fil) => {
  const svar = await fetch(verkstedressurs(`creatureforge/${fil}`));
  if (!svar.ok) throw new Error(`Fant ikke ${fil} (${svar.status})`);
  return svar.arrayBuffer();
};

let kilde: Kilde = nettkilde;
let katalog: Promise<Katalog> | null = null;
const mesher = new Map<string, Promise<Modulmesh>>();

/** Where the files come from (tests read them from public/ on disk). */
export function settKilde(ny: Kilde | null): void {
  kilde = ny ?? nettkilde;
  katalog = null;
  mesher.clear();
}

export const miniatyrUrl = (m: Modulinfo): string => verkstedressurs(`creatureforge/${m.miniatyr}`);

export function hentKatalog(): Promise<Katalog> {
  katalog ??= kilde('moduler.json').then((b) => JSON.parse(new TextDecoder().decode(b)) as Katalog);
  katalog.catch(() => (katalog = null));
  return katalog;
}

export function hentMesh(m: Modulinfo): Promise<Modulmesh> {
  let p = mesher.get(m.id);
  if (!p) {
    p = kilde(m.fil).then((b) => ({
      posisjoner: new Float32Array(b, 0, m.punkter * 3),
      indekser: new Uint32Array(b, m.punkter * 12, m.trekanter * 3),
    }));
    p.catch(() => mesher.delete(m.id));
    mesher.set(m.id, p);
  }
  return p;
}

export const finnModul = (k: Katalog, id: string): Modulinfo | undefined =>
  k.moduler.find((m) => m.id === id);
export const finnKobling = (m: Modulinfo, id: string): Kobling | undefined =>
  m.koblinger.find((k) => k.id === id);

/**
 * The measured limit for a joint between a female connector and a male one (degrees each way). The
 * smaller side is used both ways, so a mirrored module never gets more than was measured.
 */
export function parGrense(
  k: Katalog,
  hunn: [string, string],
  hann: [string, string],
  speilet: boolean,
): number {
  const p =
    k.par.find(
      (x) =>
        x.hunn[0] === hunn[0] &&
        x.hunn[1] === hunn[1] &&
        x.hann[0] === hann[0] &&
        x.hann[1] === hann[1] &&
        x.speilet === speilet,
    ) ?? null;
  return p ? Math.min(p.minus, p.pluss) : 0;
}

export const KATEGORIER: { id: Kategori; navn: string }[] = [
  { id: 'hode', navn: 'Hoder' },
  { id: 'kropp', navn: 'Kropp' },
  { id: 'hale', navn: 'Hale' },
  { id: 'lem', navn: 'Lemmer' },
];

/** What a connector is called in the UI. */
export const KOBLINGSNAVN: Record<string, string> = {
  nakke: 'nakken',
  fram: 'fronten',
  bak: 'baksiden',
  venstre: 'venstre side',
  hoyre: 'høyre side',
  rot: 'roten',
};
