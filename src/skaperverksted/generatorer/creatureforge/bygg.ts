/**
 * The build: the modules' Blender meshes laid out on the plate, and the checks. Nothing is generated
 * here; the geometry and its joint clearances come from the catalogue.
 */
import type { ModellDel } from '../../geometri/mesh';
import { finnKobling, hentKatalog, hentMesh, type Katalog } from './katalog';
import {
  koblingIVerden,
  kollisjoner,
  leddgrense,
  navngi,
  plasser,
  speilvendt,
  type Affin,
  type Oppsett,
} from './plassering';
import { valider, type CfProsjekt } from './prosjekt';

export type Niva = 'feil' | 'advarsel' | 'info';

export interface Funn {
  regel: string;
  niva: Niva;
  tittel: string;
  tekst: string;
  modulId?: string;
}

export interface Leddinfo {
  /** The module that hangs in the joint. */
  modulId: string;
  /** The joint's axis on the plate. */
  x: number;
  y: number;
  vinkel: number;
  /** Measured limit, degrees each way. */
  grense: number;
}

export interface CfResultat {
  deler: ModellDel[];
  advarsler: [];
  funn: Funn[];
  status: 'gronn' | 'gul' | 'rod';
  ledd: Leddinfo[];
  /** Each module's placement, for the overlay and the wiggle. */
  plassering: Record<string, Affin>;
  katalog: string;
}

const tom = (funn: Funn[]): CfResultat => ({
  deler: [],
  advarsler: [],
  funn,
  status: funn.some((f) => f.niva === 'feil') ? 'rod' : 'gronn',
  ledd: [],
  plassering: {},
  katalog: '',
});

/** A module's mesh on the plate. A mirrored module turns its triangles round to stay outward. */
function legg(
  pos: Float32Array,
  ind: Uint32Array,
  M: Affin,
): { posisjoner: Float32Array; indekser: Uint32Array } {
  const ut = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i]!,
      y = pos[i + 1]!;
    ut[i] = M[0] * x + M[2] * y + M[4];
    ut[i + 1] = M[1] * x + M[3] * y + M[5];
    ut[i + 2] = pos[i + 2]!;
  }
  let indekser = ind;
  if (speilvendt(M)) {
    indekser = new Uint32Array(ind.length);
    for (let i = 0; i < ind.length; i += 3) {
      indekser[i] = ind[i]!;
      indekser[i + 1] = ind[i + 2]!;
      indekser[i + 2] = ind[i + 1]!;
    }
  }
  return { posisjoner: ut, indekser };
}

export async function byggCreature(
  raw: unknown,
  plate?: { bredde: number; dybde: number },
): Promise<CfResultat> {
  const v = valider(raw);
  if (!v.ok)
    return tom([
      { regel: 'CF-PROSJEKT-01', niva: 'feil', tittel: 'Prosjektet kan ikke leses', tekst: v.grunn },
    ]);
  let k: Katalog;
  try {
    k = await hentKatalog();
  } catch {
    return tom([
      {
        regel: 'CF-KATALOG-01',
        niva: 'feil',
        tittel: 'Modulene kunne ikke lastes',
        tekst: 'Sjekk nettforbindelsen og last siden på nytt.',
      },
    ]);
  }
  return byggMedKatalog(
    v.p,
    k,
    plate,
    await Promise.all(
      v.p.moduler.map(async (m) => {
        const info = k.moduler.find((x) => x.id === m.type);
        return info ? ([m.id, await hentMesh(info)] as const) : null;
      }),
    ).then((l) => new Map(l.filter((x) => x !== null))),
  );
}

export function byggMedKatalog(
  p: CfProsjekt,
  k: Katalog,
  plate: { bredde: number; dybde: number } | undefined,
  mesher: Map<string, { posisjoner: Float32Array; indekser: Uint32Array }>,
): CfResultat {
  const oppsett: Oppsett = plasser(p, k);
  const funn: Funn[] = [];
  for (const f of oppsett.feil)
    funn.push({
      regel: 'CF-PROSJEKT-02',
      niva: 'feil',
      tittel: 'En modul passer ikke',
      tekst: f.grunn,
      modulId: f.id,
    });

  const navn = navngi(p, k);

  const deler: ModellDel[] = [];
  const plassering: Record<string, Affin> = {};
  for (const m of p.moduler) {
    const pl = oppsett.moduler.get(m.id);
    const mesh = mesher.get(m.id);
    if (!pl || !mesh) continue;
    plassering[m.id] = pl.M;
    deler.push({
      id: m.id,
      navn: navn.get(m.id)!,
      materialId: m.farge,
      mesh: legg(mesh.posisjoner, mesh.indekser, pl.M),
    });
  }

  // joints within what was measured
  const ledd: Leddinfo[] = [];
  for (const m of p.moduler) {
    const pl = oppsett.moduler.get(m.id);
    const f = m.feste && oppsett.moduler.get(m.feste.forelder);
    if (!pl || !f || !m.feste) continue;
    const kf = finnKobling(f.info, m.feste.forelderKobling)!;
    const s = koblingIVerden(f, kf);
    const grense = leddgrense(k, oppsett, m.id) ?? 0;
    ledd.push({ modulId: m.id, x: s.x, y: s.y, vinkel: m.vinkel, grense });
    if (Math.abs(m.vinkel) > grense)
      funn.push({
        regel: 'CF-SVING-01',
        niva: 'feil',
        tittel: `${navn.get(m.id)} er vridd for langt`,
        tekst: `Leddet er vridd ${Math.round(m.vinkel)}°, men er bare målt fritt til ±${grense}°. Vri det tilbake.`,
        modulId: m.id,
      });
  }

  // modules that are not joined must keep the clearance
  for (const c of kollisjoner(p, k))
    funn.push({
      regel: 'CF-KOLL-01',
      niva: 'feil',
      tittel: `${navn.get(c.a)} og ${navn.get(c.b)} kommer borti hverandre`,
      tekst:
        c.avstand > 0
          ? `De er bare ${c.avstand.toFixed(2).replace('.', ',')} mm fra hverandre (minst ${String(k.ledd.klaring).replace('.', ',')} mm), så de kan printes fast sammen. Vri et ledd eller flytt en modul.`
          : 'De overlapper, så de printes fast sammen. Vri et ledd eller flytt en modul.',
      modulId: c.b,
    });

  // the plate
  if (plate && deler.length) {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const d of deler)
      for (let i = 0; i < d.mesh.posisjoner.length; i += 3) {
        x0 = Math.min(x0, d.mesh.posisjoner[i]!);
        x1 = Math.max(x1, d.mesh.posisjoner[i]!);
        y0 = Math.min(y0, d.mesh.posisjoner[i + 1]!);
        y1 = Math.max(y1, d.mesh.posisjoner[i + 1]!);
      }
    const b = x1 - x0,
      h = y1 - y0;
    const passer = (b <= plate.bredde && h <= plate.dybde) || (h <= plate.bredde && b <= plate.dybde);
    if (!passer)
      funn.push({
        regel: 'CF-PLATE-01',
        niva: 'advarsel',
        tittel: 'Figuren er større enn plata',
        tekst: `Figuren er ${Math.round(b)} × ${Math.round(h)} mm, plata ${plate.bredde} × ${plate.dybde} mm. Vri leddene så den krøller seg, eller bruk færre moduler.`,
      });
  }

  if (deler.length)
    funn.push({
      regel: 'CF-INFO-01',
      niva: 'info',
      tittel: 'Ikke fysisk testet',
      tekst: `Leddstandarden ${k.ledd.id} (klaring ${String(k.ledd.klaring).replace('.', ',')} mm) er ikke testprintet. Svingvinklene er målt i Blender, ikke på en print.`,
    });

  return {
    deler,
    advarsler: [],
    funn,
    status: funn.some((f) => f.niva === 'feil')
      ? 'rod'
      : funn.some((f) => f.niva === 'advarsel')
        ? 'gul'
        : 'gronn',
    ledd,
    plassering,
    katalog: k.laget,
  };
}
