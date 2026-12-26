/**
 * Shop settings as the build ships them; on one.com Studio → Butikk og betaling changes them. Card payment is only
 * offered when Sivert has switched it on here AND the Stripe keys exist on the
 * server. Shipping options are his to set; none are invented (CLAUDE.md §3).
 */
import { z } from 'zod';
import raa from '@/content/butikk/innstillinger.json';
import { formaterKroner } from './kurv';

export const fraktSkjema = z.object({
  /** Shown in Stripe Checkout, e.g. «Posten, levert i postkassen». */
  navn: z.string().trim().min(2).max(80),
  /** Price in øre, all the customer pays. 0 = free (for example pickup). */
  prisOre: z.number().int().min(0),
  /** Delivery estimate in working days, shown in Checkout when both are set. */
  dagerMin: z.number().int().min(1).max(60).nullable().default(null),
  dagerMaks: z.number().int().min(1).max(60).nullable().default(null),
});

export const butikkSkjema = z.object({
  /** Main switch for card payment through Stripe Checkout. */
  betaling: z.boolean(),
  frakt: z.array(fraktSkjema).max(5),
});

export type Frakt = z.infer<typeof fraktSkjema>;
export type Butikkinnstillinger = z.infer<typeof butikkSkjema>;

export const butikk: Butikkinnstillinger = butikkSkjema.parse(raa);

/**
 * One shipping option in words, for /frakt-og-levering/. The one.com server
 * writes the same three texts from Studio's options (dp_katalog_frakt() in
 * php/api/_katalog.php).
 */
export function fraktlinje(f: Frakt): { navn: string; pris: string; tid: string | null } {
  const maks = f.dagerMin && f.dagerMaks ? Math.max(f.dagerMin, f.dagerMaks) : null;
  return {
    navn: f.navn,
    pris: f.prisOre === 0 ? 'Gratis' : formaterKroner(f.prisOre),
    tid:
      maks === null
        ? null
        : maks === f.dagerMin
          ? `${maks} ${maks === 1 ? 'virkedag' : 'virkedager'}`
          : `${f.dagerMin}–${maks} virkedager`,
  };
}
