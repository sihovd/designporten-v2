import { nettsti } from '@/lib/nettsti';
/**
 * Page texts: the words on the showroom pages, kept in one JSON file per page
 * (src/content/sider/<side>.json). They are the defaults Studio (the CMS on
 * one.com) starts from; editors change them there and inline on the page
 * (src/scripts/redigering.ts). This file describes every field once; the
 * build's validation and the tests are generated from it.
 *
 * Only words live here. Links, pictures, prices and anything a rule depends
 * on stay in code.
 */

export type Felt =
  /** One line or one paragraph of plain text. `lang` marks a long text. */
  | { type: 'tekst'; etikett: string; hint?: string; lang?: boolean; valgfri?: boolean }
  | { type: 'gruppe'; etikett: string; felt: Record<string, Felt> }
  | {
      type: 'liste';
      etikett: string;
      entall: string;
      felt: Record<string, Felt>;
      min?: number;
      max?: number;
      /** Field that names an entry in a list. */
      sammendrag: string;
    };

const linje = (etikett: string, hint?: string): Felt => ({ type: 'tekst', etikett, hint });
const avsnitt = (etikett: string, hint?: string): Felt => ({ type: 'tekst', etikett, hint, lang: true });
const gruppe = (etikett: string, felt: Record<string, Felt>): Felt => ({ type: 'gruppe', etikett, felt });

/** Search engine title and description: set in the file (not visible on the page). */
const meta = gruppe('Søkemotorer og deling', {
  tittel: linje('Sidetittel', 'Vises i fanen og i søkeresultater.'),
  beskrivelse: avsnitt('Beskrivelse', 'Én eller to setninger, helst under 160 tegn.'),
});

/** Image hero (BildeHelt) and page opening (SideHode). */
const helt = (medKnapp = 0) =>
  gruppe('Toppen av siden', {
    etikett: linje('Navn på kapittel 01'),
    tittel: linje('Tittel'),
    ingress: avsnitt('Ingress'),
    ...Object.fromEntries(
      Array.from({ length: medKnapp }, (_, i) => [`knapp${i + 1}`, linje(`Knapp ${i + 1}`)]),
    ),
  });

export interface Side {
  etikett: string;
  /** Path on the site, used by Studio and the tests. */
  sti: string;
  felt: Record<string, Felt>;
}

export const sider = {
  forside: {
    etikett: 'Forsiden',
    sti: '/',
    felt: {
      meta,
      helt: helt(2),
      populaere: gruppe('Populære produkter', {
        etikett: linje('Liten etikett'),
        tittel: linje('Tittel'),
        lenke: linje('Lenke til hele utvalget'),
      }),
      snarveier: {
        type: 'liste',
        etikett: 'Snarveier',
        entall: 'Snarvei',
        min: 3,
        max: 3,
        sammendrag: 'tittel',
        felt: { etikett: linje('Liten etikett'), tittel: linje('Tittel'), tekst: linje('Tekst') },
      },
      prosess: gruppe('Prosessen', { etikett: linje('Liten etikett'), tittel: linje('Tittel') }),
      portal: gruppe('Skaperverksted', {
        etikett: linje('Liten etikett'),
        tittel: linje('Tittel'),
        ingress: avsnitt('Ingress'),
        knapp: linje('Knapp'),
      }),
    },
  },
  om: {
    etikett: 'Om Designporten',
    sti: nettsti('/om/'),
    felt: {
      meta,
      topp: gruppe('Toppen av siden', {
        etikett: linje('Liten etikett'),
        tittel: linje('Tittel'),
        ingress: avsnitt('Ingress'),
      }),
      historie: {
        type: 'liste',
        etikett: 'Historien',
        entall: 'Avsnitt',
        min: 1,
        max: 8,
        sammendrag: 'tekst',
        felt: { tekst: avsnitt('Avsnitt', 'Det første avsnittet vises med stor skrift.') },
      },
      profil: gruppe('Personen bak', {
        etikett: linje('Liten etikett'),
        tittel: linje('Navn'),
        avsnitt1: avsnitt('Avsnitt 1'),
        avsnitt2: avsnitt('Avsnitt 2'),
        knapp1: linje('Knapp 1'),
        knapp2: linje('Knapp 2'),
      }),
      lager: gruppe('Det vi lager', {
        etikett: linje('Liten etikett'),
        tittel: linje('Tittel'),
        punkter: {
          type: 'liste',
          etikett: 'Punkter',
          entall: 'Punkt',
          min: 1,
          max: 8,
          sammendrag: 'navn',
          felt: { navn: linje('Navn'), tekst: linje('Tekst') },
        },
      }),
    },
  },
  spesialdesign: {
    etikett: 'Spesialdesign',
    sti: nettsti('/spesialdesign/'),
    felt: {
      meta,
      helt: helt(),
      innganger: gruppe('Hvem er du?', {
        tittel: linje('Tittel'),
        privat: gruppe('Privatkunde', {
          etikett: linje('Liten etikett'),
          tittel: linje('Tittel'),
          tekst: avsnitt('Tekst'),
          knapp: linje('Knapp'),
        }),
        bedrift: gruppe('Bedriftskunde', {
          etikett: linje('Liten etikett'),
          tittel: linje('Tittel'),
          tekst: avsnitt('Tekst'),
          knapp: linje('Knapp'),
        }),
        merknad: avsnitt('Merknad under kortene', 'Lenken «for bedrifter» legges til etter teksten.'),
      }),
      prosess: gruppe('Prosessen', { etikett: linje('Liten etikett'), tittel: linje('Tittel') }),
    },
  },
  bedrift: {
    etikett: 'For bedrifter',
    sti: nettsti('/bedrift/'),
    felt: {
      meta,
      helt: helt(1),
      tjenester: gruppe('Tjenester', {
        etikett: linje('Liten etikett'),
        tittel: linje('Tittel'),
        sendEtikett: linje('Etikett foran «send oss»'),
        liste: {
          type: 'liste',
          etikett: 'Tjenester',
          entall: 'Tjeneste',
          min: 1,
          max: 12,
          sammendrag: 'navn',
          felt: {
            navn: linje('Navn'),
            tekst: avsnitt('Tekst'),
            send: avsnitt('Hva de bør sende oss'),
          },
        },
      }),
      avslutning: gruppe('Avslutning', {
        tittel: linje('Tittel'),
        tekst: avsnitt('Tekst'),
        knapp: linje('Knapp'),
      }),
    },
  },
  kontakt: {
    etikett: 'Kontakt',
    sti: nettsti('/kontakt/'),
    felt: {
      meta,
      helt: helt(),
      skjema: gruppe('Boksen ved siden av skjemaet', {
        etikett: linje('Liten etikett'),
        tekst: avsnitt('Tekst'),
        lenke: linje('Lenke'),
      }),
    },
  },
  // Designporten Studio (docs/design/studio.md). Texts marked as drafts until Sivert writes them.
  'studio-forside': {
    etikett: 'Studio: forsiden',
    sti: nettsti('/studio/'),
    felt: {
      meta,
      helt: gruppe('Toppen av siden', {
        etikett: linje('Navn på kapittel 01'),
        tittel: linje('Tittel'),
        aksent: linje('Slutten av tittelen', 'Står i oransje rett etter tittelen, for eksempel et punktum.'),
        ingress: avsnitt('Ingress'),
        knapp1: linje('Knapp 1'),
        knapp2: linje('Knapp 2'),
      }),
      scener: {
        type: 'liste',
        etikett: 'Tjenestene (én per scene i motivet)',
        entall: 'Tjeneste',
        min: 5,
        max: 5,
        sammendrag: 'navn',
        felt: {
          navn: linje('Navn'),
          tittel: linje('Tittel'),
          tekst: avsnitt('Tekst'),
          bilde: linje('Beskrivelse av bildet', 'Leses opp av skjermlesere.'),
        },
      },
      kontroll: gruppe('Glideren under «Programvare»', {
        etikett: linje('Tekst over glideren'),
        navn: linje('Navn på glideren'),
      }),
      motiv: gruppe('Motivet', {
        portal: linje('Beskrivelse av portalen', 'Leses opp av skjermlesere.'),
        samtale: linje('Beskrivelse av bildet ved kontakt', 'Leses opp av skjermlesere.'),
        indeks: linje('Navn på hurtiglenkene ved motivet'),
      }),
      kapitler: gruppe('Kapitlene (navnene på de andre kapitlene er etikettene i hver del)', {
        navn: linje('Navn på kapittellisten', 'Leses opp av skjermlesere.'),
        kompetanse: linje('Navn på kapittel 02'),
      }),
      tilbudshode: gruppe('Tilbudet: overskrift', {
        etikett: linje('Liten etikett'),
        tittel: linje('Tittel'),
      }),
      tilbud: {
        type: 'liste',
        etikett: 'Tilbudet (minispill, programvare, reklame, nettside)',
        entall: 'Tilbud',
        min: 4,
        max: 4,
        sammendrag: 'tittel',
        felt: {
          tittel: linje('Tittel'),
          tekst: avsnitt('Tekst'),
          eksempel: avsnitt('Eksempel'),
          lenke: { type: 'tekst', etikett: 'Lenketekst', valgfri: true },
        },
      },
      spill: gruppe('Eksempelspillet', {
        merke: linje('Merkelapp'),
        hjelp: linje('Forklaring'),
        start: linje('Startknapp'),
        igjen: linje('Knapp etter en runde'),
        mal: linje('Navn på det du skal treffe', 'Leses opp av skjermlesere.'),
        resultat: linje('Resultat', 'Står etter antall treff.'),
      }),
      prosjekter: gruppe('Tidligere arbeider', {
        etikett: linje('Liten etikett'),
        tittel: linje('Tittel'),
        paVei: linje('Overskrift over prosjekter som ikke er klare'),
        merknad: avsnitt('Tekst under prosjektene som ikke er klare'),
        lenke: linje('Lenke til alle prosjekter'),
      }),
      vectorfold: gruppe('Porteføljen i 3D (VectorFold)', {
        navn: linje('Navn på porteføljen', 'Leses opp av skjermlesere.'),
        oppfordring: linje('Setning under logoen til slutt'),
        lenke: linje('Lenke under logoen (går til kontaktskjemaet)'),
        stoppnavn: linje('Navn på raden med stoppknapper', 'Leses opp av skjermlesere.'),
        gaTil: linje('Ordene foran navnet på hver stoppknapp', 'Leses opp av skjermlesere.'),
        plassholder: linje('Står på bilder som ikke er lagt inn ennå'),
      }),
      arbeider: {
        type: 'liste',
        etikett: 'Arbeider som kan åpnes',
        entall: 'Arbeid',
        min: 4,
        max: 4,
        sammendrag: 'navn',
        felt: { navn: linje('Navn'), tekst: avsnitt('Tekst'), lenke: linje('Lenketekst') },
      },
      prosjektliste: {
        type: 'liste',
        etikett: 'Prosjektnavn',
        entall: 'Prosjekt',
        min: 1,
        max: 12,
        sammendrag: 'navn',
        felt: { navn: linje('Navn') },
      },
      kalkulator: gruppe('Priskalkulatoren (prisene står i src/lib/studio/priser.ts)', {
        etikett: linje('Liten etikett'),
        tittel: linje('Tittel'),
        tekst: avsnitt('Tekst'),
        hva: linje('Spørsmål over listen'),
        anslag: linje('Tekst over summen'),
        tom: linje('Tekst før noe er valgt'),
        tilbud: linje('Ved produkter over 15 000 kr'),
        tilbudsvar: linje('Svaret når valgene er over 15 000 kr'),
        forbehold: avsnitt('Forbehold under summen'),
        utkast: linje('Merking mens tallene ikke er godkjent'),
        knapp: linje('Knapp'),
      }),
      kontakt: gruppe('Kontakt', {
        etikett: linje('Liten etikett'),
        tittel: linje('Tittel'),
        tekst: avsnitt('Tekst'),
      }),
    },
  },
  'studio-prosjekter': {
    etikett: 'Studio: prosjekter',
    sti: nettsti('/studio/prosjekter/'),
    felt: { meta, helt: helt(), tom: avsnitt('Tekst før noen prosjekter er publisert') },
  },
  'studio-tjenester': {
    etikett: 'Studio: tjenester',
    sti: nettsti('/studio/tjenester/'),
    felt: {
      meta,
      helt: helt(),
      tjenester: {
        type: 'liste',
        etikett: 'Tjenester',
        entall: 'Tjeneste',
        min: 1,
        max: 12,
        sammendrag: 'navn',
        felt: { navn: linje('Navn'), tekst: avsnitt('Tekst') },
      },
      avslutning: gruppe('Avslutning', {
        tittel: linje('Tittel'),
        tekst: avsnitt('Tekst'),
        knapp: linje('Knapp'),
      }),
    },
  },
  'studio-om': {
    etikett: 'Studio: om Studio',
    sti: nettsti('/studio/om/'),
    felt: { meta, helt: helt(), tekst: avsnitt('Tekst') },
  },
  'studio-lab': {
    etikett: 'Studio: Lab',
    sti: nettsti('/studio/lab/'),
    felt: { meta, helt: helt(), tom: avsnitt('Tekst før noe er publisert') },
  },
  'studio-kontakt': {
    etikett: 'Studio: kontakt',
    sti: nettsti('/studio/kontakt/'),
    felt: { meta, helt: helt() },
  },
} satisfies Record<string, Side>;

export type SideId = keyof typeof sider;
export const sideIder = Object.keys(sider) as SideId[];

/** Where a page's texts live in the repository. */
export const sideFil = (id: SideId) => `src/content/sider/${id}.json`;
