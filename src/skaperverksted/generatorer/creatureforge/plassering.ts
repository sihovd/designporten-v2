/**
 * Where every module lies on the plate. Everything turns about vertical axes, so a placement is a 2D
 * affine map (rotation, translation and, for a mirrored module, a reflection); z is untouched.
 *
 * A child hangs on its parent like this: the joint's frame is the parent's connector turned by the
 * joint angle; the child's own connector is laid on it facing back (turned 180°), mirrored about
 * the joint's axis line when the child is mirrored.
 */
import { finnKobling, finnModul, parGrense, type Katalog, type Kobling, type Modulinfo } from './katalog';
import { etterkommere, STANDARDFARGE, type CfProsjekt, type Modul } from './prosjekt';
import { kolliderer, verdensomriss } from './kollisjon';

/** x' = a·x + c·y + e, y' = b·x + d·y + f */
export type Affin = [number, number, number, number, number, number];

export const ENHET: Affin = [1, 0, 0, 1, 0, 0];
export const gang = (m: Affin, n: Affin): Affin => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
export const rot = (grader: number): Affin => {
  const v = (grader * Math.PI) / 180;
  return [Math.cos(v), Math.sin(v), -Math.sin(v), Math.cos(v), 0, 0];
};
export const flytt = (x: number, y: number): Affin => [1, 0, 0, 1, x, y];
export const SPEIL: Affin = [1, 0, 0, -1, 0, 0];
export const invers = (m: Affin): Affin => {
  const det = m[0] * m[3] - m[1] * m[2];
  const a = m[3] / det,
    b = -m[1] / det,
    c = -m[2] / det,
    d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
};
export const anvend = (m: Affin, x: number, y: number): [number, number] => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];
export const speilvendt = (m: Affin): boolean => m[0] * m[3] - m[1] * m[2] < 0;

/** A connector's frame in its module: the axis at the origin, the partner towards +x. */
export const koblingsramme = (k: Kobling): Affin => gang(flytt(k.x, k.y), rot(k.vinkel));

export interface Plassert {
  modul: Modul;
  info: Modulinfo;
  M: Affin;
}

export interface Oppsett {
  moduler: Map<string, Plassert>;
  /** Modules that could not be placed (unknown module or connector) and why. */
  feil: { id: string; grunn: string }[];
}

/** Angles to use instead of the stored ones (the wiggle preview). */
export type Vinkler = Map<string, number>;

export function plasser(p: CfProsjekt, k: Katalog, vinkler?: Vinkler): Oppsett {
  const moduler = new Map<string, Plassert>();
  const feil: Oppsett['feil'] = [];
  const vinkel = (m: Modul) => vinkler?.get(m.id) ?? m.vinkel;
  let igjen = p.moduler.filter((m) => {
    const info = finnModul(k, m.type);
    if (!info) feil.push({ id: m.id, grunn: `Modulen «${m.type}» finnes ikke i katalogen.` });
    return !!info;
  });
  // parents before children
  for (let runde = 0; igjen.length && runde <= p.moduler.length; runde++) {
    igjen = igjen.filter((m) => {
      const info = finnModul(k, m.type)!;
      if (!m.feste) {
        const [x, y] = m.posisjon ?? [0, 0];
        moduler.set(m.id, {
          modul: m,
          info,
          M: gang(gang(flytt(x, y), rot(vinkel(m))), m.speilet ? SPEIL : ENHET),
        });
        return false;
      }
      const f = moduler.get(m.feste.forelder);
      if (!f) return true;
      const kf = finnKobling(f.info, m.feste.forelderKobling);
      const kb = finnKobling(info, m.feste.kobling);
      if (!kf || !kb || kf.kjonn === kb.kjonn) {
        feil.push({ id: m.id, grunn: `${info.navn} passer ikke i leddet den henger i.` });
        return false;
      }
      const ledd = gang(gang(f.M, koblingsramme(kf)), rot(vinkel(m)));
      const M = gang(gang(gang(ledd, rot(180)), m.speilet ? SPEIL : ENHET), invers(koblingsramme(kb)));
      moduler.set(m.id, { modul: m, info, M });
      return false;
    });
  }
  for (const m of igjen) feil.push({ id: m.id, grunn: 'Modulen henger ikke på resten av figuren.' });
  return { moduler, feil };
}

/** A connector on the plate: the axis point and the direction towards the partner (degrees). */
export function koblingIVerden(pl: Plassert, k: Kobling): { x: number; y: number; retning: number } {
  const R = gang(pl.M, koblingsramme(k));
  return { x: R[4], y: R[5], retning: (Math.atan2(R[1], R[0]) * 180) / Math.PI };
}

export interface LedigKobling {
  modulId: string;
  kobling: Kobling;
}

/** Connectors nothing hangs on, on modules that are placed. */
export function ledige(p: CfProsjekt, oppsett: Oppsett): LedigKobling[] {
  const brukt = new Set<string>();
  for (const m of p.moduler)
    if (m.feste) {
      brukt.add(`${m.feste.forelder}/${m.feste.forelderKobling}`);
      brukt.add(`${m.id}/${m.feste.kobling}`);
    }
  const ut: LedigKobling[] = [];
  for (const [id, pl] of oppsett.moduler)
    for (const k of pl.info.koblinger) if (!brukt.has(`${id}/${k.id}`)) ut.push({ modulId: id, kobling: k });
  return ut;
}

/** The connector a new module uses to hang on `mal`: one of the other sex, the same kind first. */
export function valgtKobling(info: Modulinfo, mal: Kobling): Kobling | undefined {
  const motsatt = info.koblinger.filter((k) => k.kjonn !== mal.kjonn);
  return motsatt.find((k) => k.type === mal.type) ?? motsatt[0];
}

/** The measured limit of the joint a module hangs in (degrees each way); null for the root. */
export function leddgrense(k: Katalog, oppsett: Oppsett, id: string): number | null {
  const pl = oppsett.moduler.get(id);
  const f = pl?.modul.feste && oppsett.moduler.get(pl.modul.feste.forelder);
  if (!pl || !f || !pl.modul.feste) return null;
  const kf = finnKobling(f.info, pl.modul.feste.forelderKobling);
  const kb = finnKobling(pl.info, pl.modul.feste.kobling);
  if (!kf || !kb) return null;
  // the pair was measured with the male module mirrored or not relative to the female one
  const speilet = speilvendt(f.M) !== speilvendt(pl.M);
  return kf.kjonn === 'hunn'
    ? parGrense(k, [f.info.id, kf.id], [pl.info.id, kb.id], speilet)
    : parGrense(k, [pl.info.id, kb.id], [f.info.id, kf.id], speilet);
}

/** What each module is called: «Kroppsledd», «Kroppsledd 2» … in the order they were added. */
export function navngi(p: CfProsjekt, k: Katalog): Map<string, string> {
  const antall = new Map<string, number>();
  const ut = new Map<string, string>();
  for (const m of p.moduler) {
    const info = finnModul(k, m.type);
    if (!info) continue;
    const n = (antall.get(info.id) ?? 0) + 1;
    antall.set(info.id, n);
    ut.set(m.id, n === 1 ? info.navn : `${info.navn} ${n}`);
  }
  return ut;
}

export type Resultat = { ok: true; p: CfProsjekt; id: string } | { ok: false; grunn: string };

let teller = 0;
export const nyModulId = (): string =>
  `m_${Date.now().toString(36)}${(teller++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Adds a module: on an empty plate as the root, otherwise on a free connector. A limb is mirrored
 * when that makes it point the same way as its parent's front (a leg on the right side then also
 * has its foot forwards). Refused when there is no room.
 */
export function leggTil(
  p: CfProsjekt,
  k: Katalog,
  type: string,
  ved?: { modulId: string; kobling: string },
  farge?: string,
): Resultat {
  const info = finnModul(k, type);
  if (!info) return { ok: false, grunn: 'Den modulen finnes ikke.' };
  const id = nyModulId();
  const rot0 = p.moduler.find((m) => !m.feste);
  const fargeValg = farge ?? rot0?.farge ?? STANDARDFARGE;
  if (!ved) {
    if (p.moduler.length) return { ok: false, grunn: 'Velg et ledig ledd å feste modulen på.' };
    return {
      ok: true,
      id,
      p: { ...p, moduler: [{ id, type, farge: fargeValg, speilet: false, vinkel: 0, posisjon: [0, 0] }] },
    };
  }
  const oppsett = plasser(p, k);
  const f = oppsett.moduler.get(ved.modulId);
  const kf = f && finnKobling(f.info, ved.kobling);
  if (!f || !kf) return { ok: false, grunn: 'Fant ikke leddet.' };
  if (!ledige(p, oppsett).some((l) => l.modulId === ved.modulId && l.kobling.id === kf.id))
    return { ok: false, grunn: 'Det leddet er allerede i bruk.' };
  const kb = valgtKobling(info, kf);
  if (!kb) return { ok: false, grunn: `${info.navn} har ikke et ledd som passer der.` };
  const lag = (speilet: boolean): CfProsjekt => ({
    ...p,
    moduler: [
      ...p.moduler,
      {
        id,
        type,
        farge: fargeValg,
        speilet,
        vinkel: 0,
        feste: { forelder: f.modul.id, forelderKobling: kf.id, kobling: kb.id },
      },
    ],
  });
  let ny = lag(false);
  if (info.kategori === 'lem') {
    const pl = plasser(ny, k).moduler.get(id)!;
    // the module's own front (+x) against the parent's front
    const fram = pl.M[0] * f.M[0] + pl.M[1] * f.M[1];
    if (fram < 0) ny = lag(true);
  }
  const hvem = kollisjoner(ny, k).find((x) => x.a === id || x.b === id);
  if (hvem) {
    const annen = ny.moduler.find((m) => m.id === (hvem.a === id ? hvem.b : hvem.a));
    const navn = annen && finnModul(k, annen.type)?.navn;
    return {
      ok: false,
      grunn: `Ikke plass der: ${info.navn.toLowerCase()} ville kommet borti ${navn?.toLowerCase() ?? 'en annen modul'}.`,
    };
  }
  return { ok: true, id, p: ny };
}

export function slett(p: CfProsjekt, id: string): CfProsjekt {
  const borte = etterkommere(p, id);
  return { ...p, moduler: p.moduler.filter((m) => !borte.has(m.id)) };
}

export function endreModul(p: CfProsjekt, id: string, endring: Partial<Modul>): CfProsjekt {
  return { ...p, moduler: p.moduler.map((m) => (m.id === id ? { ...m, ...endring } : m)) };
}

/** Pairs of modules that are not joined to each other but come closer than the clearance. */
export function kollisjoner(
  p: CfProsjekt,
  k: Katalog,
  vinkler?: Vinkler,
): { a: string; b: string; avstand: number }[] {
  const oppsett = plasser(p, k, vinkler);
  const naboer = new Set<string>();
  for (const m of p.moduler)
    if (m.feste) {
      naboer.add(`${m.id}|${m.feste.forelder}`);
      naboer.add(`${m.feste.forelder}|${m.id}`);
    }
  const omriss = [...oppsett.moduler.values()].map((pl) => ({
    id: pl.modul.id,
    ...verdensomriss(pl.info.fotavtrykk, pl.M),
  }));
  const ut: { a: string; b: string; avstand: number }[] = [];
  for (let i = 0; i < omriss.length; i++)
    for (let j = i + 1; j < omriss.length; j++) {
      const a = omriss[i]!,
        b = omriss[j]!;
      if (naboer.has(`${a.id}|${b.id}`)) continue;
      const d = kolliderer(a, b, k.ledd.klaring);
      if (d !== null) ut.push({ a: a.id, b: b.id, avstand: d });
    }
  return ut;
}
