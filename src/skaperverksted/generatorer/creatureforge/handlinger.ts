/** Undoable project changes. Every change goes through the workbench history with a Norwegian name. */
import type { Arbeidsbenk } from '../../core/arbeidsbenk';
import type { Dokument } from '../../core/dokument';
import { finnModul, type Katalog } from './katalog';
import { endreModul, leggTil, slett } from './plassering';
import type { CfProsjekt, Modul } from './prosjekt';
import { tilstand } from './tilstand';

export const les = (dok: Dokument): CfProsjekt => dok.parametre as unknown as CfProsjekt;

function endre(benk: Arbeidsbenk, navn: string, f: (p: CfProsjekt) => CfProsjekt, slaSammen?: string): void {
  benk.endre({
    navn,
    slaSammen,
    anvend: (d) => {
      const ny = f(les(d));
      return ny === les(d) ? d : { ...d, parametre: ny as unknown as Record<string, unknown> };
    },
  });
}

const modulnavn = (k: Katalog, p: CfProsjekt, id: string) => {
  const m = p.moduler.find((x) => x.id === id);
  return (m && finnModul(k, m.type)?.navn.toLowerCase()) ?? 'modulen';
};

/** Places a module (on an empty plate, or on a free connector). Returns whether it was placed. */
export function plasserModul(
  benk: Arbeidsbenk,
  k: Katalog,
  type: string,
  ved?: { modulId: string; kobling: string },
): boolean {
  const r = leggTil(les(benk.dok), k, type, ved);
  if (!r.ok) {
    benk.melde(r.grunn);
    return false;
  }
  const navn = finnModul(k, type)?.navn.toLowerCase() ?? 'modul';
  endre(benk, `La til ${navn}`, () => r.p);
  const t = tilstand(benk);
  t.valgt.value = r.id;
  t.plasser.value = null;
  benk.melde(`La til ${navn}.`);
  return true;
}

export function slettModul(benk: Arbeidsbenk, k: Katalog, id: string): void {
  const p = les(benk.dok);
  if (!p.moduler.some((m) => m.id === id)) return;
  endre(benk, `Slettet ${modulnavn(k, p, id)}`, (q) => slett(q, id));
  tilstand(benk).valgt.value = null;
}

export function settModul(
  benk: Arbeidsbenk,
  k: Katalog,
  id: string,
  hva: string,
  endring: Partial<Modul>,
  slaSammen?: string,
): void {
  endre(
    benk,
    `${hva} ${modulnavn(k, les(benk.dok), id)}`,
    (p) => endreModul(p, id, endring),
    slaSammen && `${slaSammen}:${id}`,
  );
}

/** The whole figure in one colour. */
export function settFargeAlle(benk: Arbeidsbenk, farge: string): void {
  endre(benk, 'Ny farge på hele figuren', (p) => ({
    ...p,
    moduler: p.moduler.map((m) => ({ ...m, farge })),
  }));
}
