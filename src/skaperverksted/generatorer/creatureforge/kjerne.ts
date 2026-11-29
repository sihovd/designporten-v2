/**
 * Creature Forge's plug-in core: everything except UI, so it can be tested.
 * `index.ts` adds the UI contributions.
 */
import { tomtDokument, type Dokument } from '../../core/dokument';
import type { GeneratorPlugin } from '../../core/generator';
import { standardPrinter } from '../../core/materialer';
import { byggCreature, type CfResultat } from './bygg';
import { meta } from './meta';
import { SKJEMA, tomtProsjekt } from './prosjekt';

export const PROTOTYPEMERKE = 'Prototype: leddene er ikke testprintet';

/** The control report that goes with every export: what was built, from what, and what is not known. */
export function kontrollrapport(dok: Dokument, r: CfResultat): string {
  return JSON.stringify(
    {
      verktoy: meta.navn,
      prosjekt: dok.navn,
      laget: new Date().toISOString(),
      enheter: 'mm',
      moduler: r.katalog,
      printposisjon: 'Liggende flatt på plata, alle ledd ferdig montert (print-in-place). Ingen støtte.',
      status: r.status,
      fysiskTestet: false,
      deler: r.deler.map((d) => ({
        id: d.id,
        navn: d.navn,
        farge: d.materialId,
        trekanter: d.mesh.indekser.length / 3,
      })),
      ledd: r.ledd.map((l) => ({ modul: l.modulId, vinkel: l.vinkel, maltGrense: l.grense })),
      funn: r.funn,
    },
    null,
    2,
  );
}

export const creatureKjerne: Omit<GeneratorPlugin, 'ui'> = {
  id: meta.id,
  navn: meta.navn,
  beskrivelse: meta.beskrivelse,
  status: meta.status,
  visninger: ['3d'],
  flate: 'lys',
  utviklingsgeometri: PROTOTYPEMERKE,
  nyttDokument(): Dokument {
    const dok = tomtDokument(meta.id, 'Min figur', {
      bredde: standardPrinter.plateBredde,
      dybde: standardPrinter.plateDybde,
      hoyde: standardPrinter.byggHoyde,
      printerProfilId: standardPrinter.id,
    });
    return { ...dok, parametre: tomtProsjekt() as unknown as Record<string, unknown> };
  },
  // Projects from the first prototype (base shapes and domes) cannot be built from modules; they
  // open empty (Sivert, 2026-11-29: «start helt på nytt»).
  lesInn(dok) {
    if ((dok.parametre as { skjema?: string }).skjema === SKJEMA) return dok;
    return { ...dok, parametre: tomtProsjekt() as unknown as Record<string, unknown> };
  },
  byggModell: (dok) => byggCreature(dok.parametre, dok.plate),
  eksport(dok, modell) {
    const r = modell as CfResultat;
    const rode = (r.funn ?? []).filter((f) => f.niva === 'feil');
    return {
      sperret: !r.deler.length
        ? 'Figuren er tom. Start med et hode.'
        : rode.length
          ? `Rett dette først: ${rode.map((f) => f.tittel).join('; ')}. Prosjektet kan fortsatt lagres.`
          : undefined,
      merknad:
        'Filene er i printposisjon: figuren ligger flatt på plata, i ett stykke, med leddene ferdig montert, og trenger ikke støtte. Ikke skaler modellen, for da krymper klaringen i leddene. Leddene er ikke testprintet, og figuren er ikke testet som leke.',
      stlPerDel: true,
      vedlegg: {
        navn: 'Kontrollrapport (JSON)',
        filnavn: `${dok.navn || 'figur'}-kontrollrapport.json`,
        innhold: kontrollrapport(dok, r),
        type: 'application/json',
      },
    };
  },
};
