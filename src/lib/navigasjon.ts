import { nettsti } from '@/lib/nettsti';
/** Site structure. Source: docs/content/information-architecture.md. */

export interface NavPunkt {
  navn: string;
  href: string;
  /** The three paths stay visible at every desktop width. */
  sti?: boolean;
}

export const hovedmeny: readonly NavPunkt[] = [
  { navn: 'Vårt utvalg', href: nettsti('/produkter/'), sti: true },
  { navn: 'Skaperverksted', href: nettsti('/skaperverksted/'), sti: true },
  { navn: 'Spesialdesign', href: nettsti('/spesialdesign/'), sti: true },
  { navn: 'For bedrifter', href: nettsti('/bedrift/') },
  { navn: 'Inspirasjon', href: nettsti('/inspirasjon/') },
  { navn: 'Om', href: nettsti('/om/') },
  { navn: 'Kontakt', href: nettsti('/kontakt/') },
];

/** Designporten Studio (docs/design/studio.md): its own menu under /studio/. */
export const studiomeny: readonly NavPunkt[] = [
  { navn: 'Prosjekter', href: nettsti('/studio/prosjekter/'), sti: true },
  { navn: 'Tjenester', href: nettsti('/studio/tjenester/'), sti: true },
  { navn: 'Studio', href: nettsti('/studio/om/') },
  { navn: 'Lab', href: nettsti('/studio/lab/') },
  { navn: 'Kontakt', href: nettsti('/studio/kontakt/') },
];

export type Omrade = 'print' | 'studio';

/** The two areas, for the Print | Studio switch. Print keeps its root addresses. */
export const omrader: readonly { id: Omrade; navn: string; href: string }[] = [
  { id: 'print', navn: 'Print', href: nettsti('/') },
  { id: 'studio', navn: 'Studio', href: nettsti('/studio/') },
];

/** Which area a path belongs to. */
export function omradeFor(sti: string): Omrade {
  const studio = nettsti('/studio/');
  return sti === studio.slice(0, -1) || sti.startsWith(studio) ? 'studio' : 'print';
}

export const juridisk: readonly NavPunkt[] = [
  { navn: 'Personvern', href: nettsti('/personvern/') },
  { navn: 'Vilkår', href: nettsti('/vilkar/') },
  { navn: 'Frakt og levering', href: nettsti('/frakt-og-levering/') },
  { navn: 'Angrerett', href: nettsti('/angrerett/') },
];

/** True when `sti` (current path) is inside the section `href`. */
export function erAktiv(href: string, sti: string): boolean {
  if (href === '/') return sti === '/';
  return sti === href || sti.startsWith(href);
}
