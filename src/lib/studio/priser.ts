/**
 * Prices for the Studio calculator (docs/design/studio.md, «The calculator»).
 *
 * These are Sivert's own price ranges, given 2026-12-08. They replaced the
 * market-based estimates that stood here as a draft. Change a figure here and
 * nothing else needs editing.
 *
 * Prices are not fixed (Sivert, same day): the page shows a «fra» price only
 * up to `tilbudsgrense`. Everything above goes to the contact form for a
 * non-binding offer, and no figure is shown. The upper ends (`til`) are kept
 * here for his own reference and are never shown on the page.
 */

export interface Produkt {
  id: string;
  navn: string;
  /** Lowest and highest price in kroner. */
  fra: number;
  til: number;
}

export interface Gruppe {
  navn: string;
  produkter: Produkt[];
}

export const priser = {
  /** True when Sivert has approved the figures; false shows a draft label on the page. */
  bekreftet: true,
  /** Above this many kroner the page shows no price, only the way to an offer. */
  tilbudsgrense: 15000,
  grupper: [
    {
      navn: 'Nettsider',
      produkter: [
        { id: 'bedriftsnettside', navn: 'Profesjonell bedriftsnettside', fra: 15000, til: 30000 },
        { id: 'interaktiv-nettside', navn: 'Kreativ interaktiv nettside', fra: 30000, til: 75000 },
        { id: '3d-nettside', navn: 'Eksklusiv animert 3D-nettside', fra: 50000, til: 120000 },
      ],
    },
    {
      navn: 'Konfiguratorer og webapplikasjoner',
      produkter: [
        { id: 'produktkonfigurator', navn: 'Produktkonfigurator', fra: 35000, til: 100000 },
        { id: '3d-konfigurator', navn: 'Avansert 3D-konfigurator', fra: 60000, til: 200000 },
        { id: 'webapplikasjon', navn: 'Skreddersydd webapplikasjon', fra: 40000, til: 200000 },
      ],
    },
    {
      navn: 'Spill',
      produkter: [
        { id: 'minispill', navn: 'Profiltilpasset minispill', fra: 10000, til: 25000 },
        { id: '2d-spill', navn: 'Originalt 2D-spill', fra: 25000, til: 60000 },
        { id: '3d-spill', navn: 'Originalt 3D-spill', fra: 45000, til: 150000 },
        { id: 'laeringsspill', navn: 'Større læringsspill', fra: 80000, til: 250000 },
      ],
    },
  ] satisfies Gruppe[],
};

export interface Anslag {
  /** Sum of the lowest prices; null when it is above the limit and an offer is the answer. */
  fra: number | null;
  /** The chosen products by name, for the enquiry. */
  linjer: string[];
}

export const kr = (n: number): string => `${new Intl.NumberFormat('nb-NO').format(n)} kr`;

/** The «fra» price shown for one product, or null when it goes to an offer. */
export const fraPris = (pr: Produkt, p = priser): number | null =>
  pr.fra <= p.tilbudsgrense ? pr.fra : null;

/** What the chosen products come to; null when nothing is chosen. */
export function anslag(valgt: string[], p = priser): Anslag | null {
  let fra = 0;
  const linjer: string[] = [];
  for (const g of p.grupper) {
    for (const pr of g.produkter) {
      if (!valgt.includes(pr.id)) continue;
      fra += pr.fra;
      linjer.push(pr.navn);
    }
  }
  if (linjer.length === 0) return null;
  return { fra: fra <= p.tilbudsgrense ? fra : null, linjer };
}
