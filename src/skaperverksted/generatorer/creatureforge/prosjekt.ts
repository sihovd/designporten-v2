/**
 * The stored project: the modules the figure is built of and how they hang together. A tree: one
 * root module lies free on the plate, every other module hangs on a connector of its parent.
 */
import { z } from 'zod';

export const SKJEMA = 'creatureforge/2';

export interface Feste {
  /** The parent module. */
  forelder: string;
  /** The parent's connector. */
  forelderKobling: string;
  /** This module's own connector. */
  kobling: string;
}

export interface Modul {
  id: string;
  /** Module id in the catalogue. */
  type: string;
  /** Material id. */
  farge: string;
  /** Mirrored about the joint's own axis (a leg for the other side). */
  speilet: boolean;
  /** The joint's angle (degrees); for the root, its rotation on the plate. */
  vinkel: number;
  /** Only the root: where it lies on the plate (mm). */
  posisjon?: [number, number];
  feste?: Feste;
}

export interface CfProsjekt {
  skjema: typeof SKJEMA;
  moduler: Modul[];
}

export const STANDARDFARGE = 'pla-lilla';

export const tomtProsjekt = (): CfProsjekt => ({ skjema: SKJEMA, moduler: [] });

const modulSkjema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  farge: z.string().min(1),
  speilet: z.boolean(),
  vinkel: z.number().finite().min(-180).max(180),
  posisjon: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  feste: z.object({ forelder: z.string(), forelderKobling: z.string(), kobling: z.string() }).optional(),
});

const prosjektSkjema = z.object({ skjema: z.literal(SKJEMA), moduler: z.array(modulSkjema) });

/** Structure only; that connectors exist and fit is checked against the catalogue when placing. */
export function valider(raw: unknown): { ok: true; p: CfProsjekt } | { ok: false; grunn: string } {
  const r = prosjektSkjema.safeParse(raw);
  if (!r.success) return { ok: false, grunn: 'Prosjektet har feil form.' };
  const p = r.data as CfProsjekt;
  const ider = new Set<string>();
  for (const m of p.moduler) {
    if (ider.has(m.id)) return { ok: false, grunn: 'To moduler har samme id.' };
    ider.add(m.id);
  }
  const rotter = p.moduler.filter((m) => !m.feste);
  if (p.moduler.length && rotter.length !== 1)
    return { ok: false, grunn: 'Figuren må ha nøyaktig én modul som ikke henger på en annen.' };
  const brukt = new Set<string>();
  for (const m of p.moduler) {
    if (!m.feste) continue;
    if (!ider.has(m.feste.forelder))
      return { ok: false, grunn: 'En modul henger på en modul som ikke finnes.' };
    const n = `${m.feste.forelder}/${m.feste.forelderKobling}`;
    if (brukt.has(n)) return { ok: false, grunn: 'To moduler henger i samme ledd.' };
    brukt.add(n);
  }
  // every module reaches the root (no loops)
  const per = new Map(p.moduler.map((m) => [m.id, m]));
  for (const m of p.moduler) {
    let x: Modul | undefined = m;
    for (let i = 0; x?.feste && i <= p.moduler.length; i++) x = per.get(x.feste.forelder);
    if (x?.feste) return { ok: false, grunn: 'Modulene henger i en ring.' };
  }
  return { ok: true, p };
}

/** The module and everything that hangs on it. */
export function etterkommere(p: CfProsjekt, id: string): Set<string> {
  const ut = new Set([id]);
  let endret = true;
  while (endret) {
    endret = false;
    for (const m of p.moduler)
      if (m.feste && ut.has(m.feste.forelder) && !ut.has(m.id)) {
        ut.add(m.id);
        endret = true;
      }
  }
  return ut;
}
