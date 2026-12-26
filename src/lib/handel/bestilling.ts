/**
 * The order request: what the cart page sends and the server route accepts.
 * Shared by client and server so both validate the same way.
 */
import { z } from 'zod';

/** A Skaperverksted design attached to a cart line (see skaperverksted/core/lagring.ts). */
export const designSkjema = z.object({
  id: z.string().regex(/^design_[a-z0-9]+$/),
  generator: z.string().regex(/^[a-z0-9-]{1,40}$/),
  navn: z.string().trim().min(1).max(120),
  /** Plain-language summary lines (size, layers, colours). */
  sammendrag: z.array(z.string().max(400)).max(30),
  /** The document JSON; checked against the document model on the server. */
  dokument: z.unknown(),
});

export const bestillingslinjeSkjema = z.object({
  produktId: z.string().min(1).max(100),
  /** Line name as shown in the cart; the server uses the catalogue name for products. */
  navn: z.string().trim().max(160).optional(),
  antall: z.number().int().min(1).max(999),
  valg: z.record(z.string().max(40), z.string().max(300)),
  design: designSkjema.optional(),
});

/** Cart lines from Skaperverksted use produktId `skaperverksted-<generator>`. */
export const DESIGN_PREFIKS = 'skaperverksted-';

export function erDesignlinje(l: { produktId: string; designId?: string; design?: unknown }): boolean {
  return l.produktId.startsWith(DESIGN_PREFIKS) || !!l.designId || !!l.design;
}

export const bestillingSkjema = z.object({
  navn: z.string().trim().min(2, 'Skriv navnet ditt.').max(120),
  epost: z.string().trim().pipe(z.email('Skriv en gyldig e-postadresse.')),
  telefon: z.string().trim().max(40).default(''),
  melding: z.string().trim().max(4000).default(''),
  linjer: z.array(bestillingslinjeSkjema).min(1, 'Handlekurven er tom.').max(50),
  /** Honeypot. People never see or fill it. */
  nettside: z.string().max(0).default(''),
  /** The same for every try with this cart (nyNokkel in src/lib/skjema/nokkel.ts). */
  idem: z.string().max(64).optional(),
});

export type Bestilling = z.infer<typeof bestillingSkjema>;
export type Bestillingslinje = z.infer<typeof bestillingslinjeSkjema>;
export type Designvedlegg = z.infer<typeof designSkjema>;

export type Bestillingssvar =
  | { ok: true; referanse: string; kanal: 'epost' | 'fil' }
  | { ok: false; grunn: string; felt?: Record<string, string> };

/** First error message per field, for showing next to the inputs. */
export function feltfeil(feil: z.ZodError): Record<string, string> {
  const ut: Record<string, string> = {};
  for (const i of feil.issues) {
    const felt = String(i.path[0] ?? 'skjema');
    if (!ut[felt]) ut[felt] = i.message;
  }
  return ut;
}
