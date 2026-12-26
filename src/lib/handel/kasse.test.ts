import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { sjekkSignatur } from '@/server/stripe';
import { butikkSkjema } from './butikk';
import {
  hvorforIkkeKort,
  lagKasse,
  navnMedValg,
  stripeParametre,
  varerFraMetadata,
  varerTilMetadata,
  type Kasselinje,
} from './kasse';
import { tilVisning, type ProduktVisning } from './visning';

const grunn = {
  navn: 'Spiralvase',
  status: 'bekreftet' as const,
  kategori: 'interior' as const,
  kortBeskrivelse: 'Kort.',
  beskrivelse: 'Lang.',
  bilde: 'spiralvase' as const,
  mal: null,
  prisOre: 24900,
  materialer: ['PLA', 'PETG'],
  farger: ['pla-lilla', 'pla-cyan'],
  egenTekst: { maksTegn: 5, tilleggOre: 5000 },
  generator: null,
  rekkefolge: 1,
  lagtTil: new Date('2026-09-28'),
};
const katalog: Record<string, ProduktVisning> = {
  vase: tilVisning('vase', grunn),
  plass: tilVisning('plass', { ...grunn, navn: 'Plassholder', status: 'plassholder' }),
  upris: tilVisning('upris', { ...grunn, navn: 'Uten pris', prisOre: null }),
  medTekst: tilVisning('medTekst', { ...grunn, egenTekst: { maksTegn: 20, tilleggOre: 0 } }),
  utenTillegg: tilVisning('utenTillegg', { ...grunn, egenTekst: { maksTegn: 20, tilleggOre: null } }),
};
const finn = (id: string) => katalog[id];
const kunde = { navn: 'Ola Nordmann', epost: 'ola@example.no', telefon: '', melding: '', nettside: '' };
const linje = (
  produktId: string,
  valg: Record<string, string> = { farge: 'pla-lilla', materiale: 'PLA' },
) => ({
  produktId,
  antall: 2,
  valg,
});

describe('kasse', () => {
  it('allows card only for confirmed, priced products', () => {
    expect(hvorforIkkeKort([linje('vase')], finn)).toBeNull();
    expect(hvorforIkkeKort([linje('vase'), linje('plass')], finn)).toMatch(/ikke klart for salg/);
    expect(hvorforIkkeKort([linje('upris')], finn)).toMatch(/ingen fastsatt pris/);
    expect(hvorforIkkeKort([linje('skaperverksted-lampe')], finn)).toMatch(/forespørsel/);
    expect(hvorforIkkeKort([], finn)).toMatch(/tom/);
  });

  it('prices from the catalogue, including the text surcharge', () => {
    const k = lagKasse(
      {
        ...kunde,
        linjer: [linje('vase'), linje('vase', { farge: 'pla-cyan', materiale: 'PETG', tekst: 'Ola' })],
      },
      finn,
    );
    expect(k.ok).toBe(true);
    if (!k.ok) return;
    expect(k.linjer.map((l) => l.enhetOre)).toEqual([24900, 29900]);
    expect(k.sumOre).toBe(2 * 24900 + 2 * 29900);
    expect(k.linjer[1]?.beskrivelse).toBe('Farge: Cyan, Materiale: PETG, Tekst: «Ola»');
  });

  it('takes text that is included in the price (0), and refuses text without a set price', () => {
    const valg = { farge: 'pla-lilla', materiale: 'PLA', tekst: '  Ola \n Nordmann ' };
    const k = lagKasse({ ...kunde, linjer: [linje('medTekst', valg)] }, finn);
    if (!k.ok) throw new Error(k.grunn);
    expect(k.linjer[0]?.enhetOre).toBe(24900);
    // one line of text, whatever was typed: it is printed, and it travels in metadata lines
    expect(k.linjer[0]?.beskrivelse).toBe('Farge: Lilla, Materiale: PLA, Tekst: «Ola Nordmann»');
    expect(hvorforIkkeKort([linje('utenTillegg', valg)], finn)).toMatch(/ingen fastsatt pris/);
  });

  it('rejects unknown choices and too long text', () => {
    expect(
      lagKasse({ ...kunde, linjer: [linje('vase', { farge: 'svart', materiale: 'PLA' })] }, finn).ok,
    ).toBe(false);
    expect(
      lagKasse(
        { ...kunde, linjer: [linje('vase', { farge: 'pla-lilla', materiale: 'PLA', tekst: 'For lang' })] },
        finn,
      ).ok,
    ).toBe(false);
  });

  it('builds Checkout parameters in NOK with the shop shipping options', () => {
    const k = lagKasse({ ...kunde, linjer: [linje('vase')] }, finn);
    if (!k.ok) throw new Error(k.grunn);
    const p = stripeParametre(
      k.linjer,
      kunde,
      [{ navn: 'Henting', prisOre: 0, dagerMin: null, dagerMaks: null }],
      'https://x.no',
      'DP-1',
    );
    expect(p.get('mode')).toBe('payment');
    expect(p.get('line_items[0][price_data][unit_amount]')).toBe('24900');
    expect(p.get('line_items[0][price_data][currency]')).toBe('nok');
    expect(p.get('line_items[0][quantity]')).toBe('2');
    expect(p.get('shipping_options[0][shipping_rate_data][display_name]')).toBe('Henting');
    expect(p.get('success_url')).toBe('https://x.no/handlekurv/betalt/?okt={CHECKOUT_SESSION_ID}');
    expect(p.get('client_reference_id')).toBe('DP-1');
    // Stripe's line items only give the name back, so the choices travel with the session
    expect(p.get('metadata[varer1]')).toBe('2 × Spiralvase: Farge: Lilla, Materiale: PLA');
    // charged at once, withdrawal and terms are told above the pay button
    const merknad = p.get('custom_text[submit][message]') ?? '';
    expect(merknad).toContain('[vilkårene](https://x.no/vilkar/)');
    expect(merknad).toContain('[angreretten](https://x.no/angrerett/)');
    expect(merknad.length).toBeLessThanOrEqual(1200);
  });

  it('ships valid shop settings: card payment only with real shipping options', async () => {
    // Sivert switches card payment on himself in Studio (CLAUDE.md rule 5);
    // the file must stay valid, and «on» is only allowed with shipping set up.
    const fil = await import('@/content/butikk/innstillinger.json');
    const b = butikkSkjema.parse(fil.default);
    if (b.betaling) expect(b.frakt.length).toBeGreaterThan(0);
    for (const f of b.frakt) {
      expect(f.navn.trim()).not.toBe('');
      expect(Number.isInteger(f.prisOre) && f.prisOre >= 0).toBe(true);
    }
  });
});

describe('the choices in a paid order', () => {
  const l = (navn: string, antall: number, beskrivelse: string): Kasselinje => ({
    produktId: 'x',
    navn,
    beskrivelse,
    enhetOre: 7500,
    antall,
  });
  const metadata = (linjer: Kasselinje[]) =>
    Object.fromEntries(varerTilMetadata(linjer).map((v, i) => [`varer${i + 1}`, v]));

  it('come back on the right line, also when Stripe lists them in another order', () => {
    const linjer = [
      l('Nøkkelring', 1, 'Farge: Lilla, Materiale: PLA, Tekst: «Ola»'),
      l('Nøkkelring', 2, 'Farge: Cyan, Materiale: PLA, Tekst: «Kari»'),
      l('Vase', 1, 'Farge: Sand, Materiale: PETG'),
    ];
    const varer = varerFraMetadata(metadata(linjer));
    expect(navnMedValg([...linjer].reverse(), varer)).toEqual([
      'Vase (Farge: Sand, Materiale: PETG)',
      'Nøkkelring (Farge: Cyan, Materiale: PLA, Tekst: «Kari»)',
      'Nøkkelring (Farge: Lilla, Materiale: PLA, Tekst: «Ola»)',
    ]);
    // two equal lines use one each, and a line without a match keeps its name
    expect(
      navnMedValg(
        [
          { navn: 'Vase', antall: 1 },
          { navn: 'Vase', antall: 1 },
        ],
        varer,
      ),
    ).toEqual(['Vase (Farge: Sand, Materiale: PETG)', 'Vase']);
    // sessions made before the choices were sent along
    expect(navnMedValg([{ navn: 'Vase', antall: 1 }], varerFraMetadata({}))).toEqual(['Vase']);
  });

  it('fit in what Stripe takes: 500 characters a value, 50 keys with the four others', () => {
    const mange = Array.from({ length: 50 }, (_, i) =>
      l(`Nøkkelring nummer ${i}`, 1, `Farge: Lilla, Materiale: PLA, Tekst: «${'x'.repeat(60)}»`),
    );
    const meta = metadata(mange);
    expect(Object.keys(meta).length).toBeLessThanOrEqual(45);
    for (const v of Object.values(meta)) expect(v.length).toBeLessThanOrEqual(500);
    expect(varerFraMetadata(meta)).toHaveLength(50);
  });
});

describe('stripe-signatur', () => {
  const hemmelighet = 'whsec_test';
  const payload = '{"type":"checkout.session.completed"}';
  const signer = (t: number) => createHmac('sha256', hemmelighet).update(`${t}.${payload}`).digest('hex');

  it('accepts a valid, fresh signature', () => {
    expect(sjekkSignatur(payload, `t=1000,v1=${signer(1000)}`, hemmelighet, 1010)).toBe(true);
  });

  it('rejects wrong, old or missing signatures', () => {
    expect(sjekkSignatur(payload, `t=1000,v1=${signer(999)}`, hemmelighet, 1010)).toBe(false);
    expect(sjekkSignatur(payload, `t=1000,v1=${signer(1000)}`, hemmelighet, 2000)).toBe(false);
    expect(sjekkSignatur(payload, null, hemmelighet)).toBe(false);
    expect(sjekkSignatur(payload + ' ', `t=1000,v1=${signer(1000)}`, hemmelighet, 1010)).toBe(false);
  });
});
