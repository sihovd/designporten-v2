/**
 * Price estimates for the Studio calculator (docs/design/studio.md, «The calculator»).
 *
 * THESE ARE NOT DESIGNPORTEN'S PRICES. Sivert asked (2026-12-08) for starting
 * figures based on what comparable providers publish. Every number below is a
 * market-based estimate that he can change here; nothing else needs editing.
 * While `bekreftet` is false the page says the figures are a draft.
 *
 * Sources, read 2026-12-08 (all NOK excl. VAT unless noted):
 * - markly.no/blogg/hva-koster-en-nettside: simple business site 35 000–70 000,
 *   medium 70 000–150 000, webshop 80 000–200 000, custom 150 000–500 000+;
 *   design process 20 000–50 000; agency development 1 200–1 800 kr/h;
 *   maintenance 1 500–5 000 kr/month.
 * - innovena.no/artikler/nettside/hvor-mye-koster-en-nettside: simple business
 *   site 30 000–80 000, standard 80 000–200 000, webshop 100 000–350 000;
 *   agencies 900–1 800 kr/h, freelancers and consultants 600–1 200 kr/h;
 *   running costs 500–3 000 kr/month.
 * - gametactics.io/blog/branded-game-development-cost: playable ad from
 *   USD 2 000, simple branded web mini-game from USD 6 000, campaign game with
 *   leaderboard and rewards: custom quote.
 *
 * Where no source gives a figure the number is Claude's own estimate from the
 * hourly rates above, and says so.
 */

export type Storrelse = 'lite' | 'middels' | 'stort';

export interface Tjeneste {
  id: string;
  navn: string;
  /** What each size means, and its starting figure. */
  storrelser: Record<Storrelse, { navn: string; hva: string; kr: number }>;
  /** Where the figures come from, for the page and for Sivert. */
  grunnlag: string;
}

export interface Tillegg {
  id: string;
  navn: string;
  hva: string;
  kr: number;
  /** Charged every month instead of once. */
  perManed?: boolean;
  grunnlag: string;
}

export const priser = {
  /** Set to true when Sivert has approved the figures. */
  bekreftet: false,
  /** The estimate is shown as a range around the sum. */
  spenn: { ned: 0.85, opp: 1.25 },
  tjenester: [
    {
      id: 'minispill',
      navn: 'Minispill som reklame',
      storrelser: {
        lite: { navn: 'Lite', hva: 'Ett enkelt spill på en kjent spillidé', kr: 20000 },
        middels: { navn: 'Middels', hva: 'Eget spill med egen grafikk', kr: 60000 },
        stort: { navn: 'Stort', hva: 'Kampanje med toppliste og premier', kr: 120000 },
      },
      grunnlag:
        'Spillbar annonse fra ca. 2 000 dollar og enkelt merkevarespill fra ca. 6 000 dollar hos spillstudioer. Det største trinnet er Claudes anslag.',
    },
    {
      id: 'programvare',
      navn: 'Programvare som sparer et steg',
      storrelser: {
        lite: { navn: 'Lite', hva: 'Ett steg automatisert, rundt 20 timer', kr: 20000 },
        middels: { navn: 'Middels', hva: 'Et lite verktøy, rundt 60 timer', kr: 60000 },
        stort: { navn: 'Stort', hva: 'Et verktøy med flere deler, rundt 150 timer', kr: 150000 },
      },
      grunnlag:
        'Timepris 600–1 200 kr hos frilansere og 900–1 800 kr hos byråer. Timetallene er Claudes anslag.',
    },
    {
      id: 'reklame',
      navn: 'Reklame som engasjerer',
      storrelser: {
        lite: { navn: 'Lite', hva: 'Ett interaktivt element på en side', kr: 15000 },
        middels: { navn: 'Middels', hva: 'En egen kampanjeside', kr: 40000 },
        stort: { navn: 'Stort', hva: 'Kampanje i flere deler', kr: 90000 },
      },
      grunnlag:
        'Enkle bedriftssider koster 30 000–80 000 kr hos byråer. Trinnene er Claudes anslag ut fra timepris.',
    },
    {
      id: 'nettside',
      navn: 'Nettside med CMS',
      storrelser: {
        lite: { navn: 'Lite', hva: 'Enkel bedriftsside du redigerer selv', kr: 35000 },
        middels: { navn: 'Middels', hva: 'Større nettside med flere sidetyper', kr: 90000 },
        stort: { navn: 'Stort', hva: 'Skreddersydd løsning', kr: 180000 },
      },
      grunnlag:
        'Enkel bedriftsside 30 000–80 000 kr, standard 80 000–200 000 kr, skreddersøm fra 150 000 kr.',
    },
  ] satisfies Tjeneste[],
  tillegg: [
    {
      id: 'crm',
      navn: 'CRM i samme løsning',
      hva: 'Henvendelser og kunder samlet på ett sted',
      kr: 30000,
      grunnlag: 'Claudes anslag: 20–40 timer til vanlig timepris.',
    },
    {
      id: 'butikk',
      navn: 'Nettbutikk',
      hva: 'Produkter, handlekurv og betaling',
      kr: 60000,
      grunnlag: 'Nettbutikk koster 80 000–200 000 kr hos byråer, mot 35 000–70 000 kr for en enkel side.',
    },
    {
      id: 'design',
      navn: 'Design fra bunnen',
      hva: 'Eget uttrykk, ikke en mal',
      kr: 25000,
      grunnlag: 'Designprosess 20 000–50 000 kr hos byråer.',
    },
    {
      id: 'drift',
      navn: 'Drift og vedlikehold',
      hva: 'Oppdateringer, sikkerhetskopi og små endringer',
      kr: 1500,
      perManed: true,
      grunnlag: 'Drift og vedlikehold 500–3 000 kr i måneden.',
    },
  ] satisfies Tillegg[],
};

export interface Valg {
  /** Chosen services with their size. */
  tjenester: Record<string, Storrelse>;
  /** Chosen add-ons. */
  tillegg: string[];
}

export interface Anslag {
  fra: number;
  til: number;
  /** Monthly cost on top, 0 when none. */
  perManed: number;
  /** One line per chosen thing, for the enquiry. */
  linjer: string[];
}

const rund = (n: number) => Math.round(n / 1000) * 1000;

export const kr = (n: number): string => `${new Intl.NumberFormat('nb-NO').format(n)} kr`;

/** The estimate for a set of choices; null when nothing is chosen. */
export function anslag(valg: Valg, p = priser): Anslag | null {
  let sum = 0;
  let perManed = 0;
  const linjer: string[] = [];
  for (const t of p.tjenester) {
    const s = valg.tjenester[t.id];
    if (!s) continue;
    sum += t.storrelser[s].kr;
    linjer.push(`${t.navn}: ${t.storrelser[s].navn.toLowerCase()} (${t.storrelser[s].hva.toLowerCase()})`);
  }
  if (linjer.length === 0) return null;
  for (const t of p.tillegg) {
    if (!valg.tillegg.includes(t.id)) continue;
    if (t.perManed) perManed += t.kr;
    else sum += t.kr;
    linjer.push(`Tillegg: ${t.navn}`);
  }
  return { fra: rund(sum * p.spenn.ned), til: rund(sum * p.spenn.opp), perManed, linjer };
}
