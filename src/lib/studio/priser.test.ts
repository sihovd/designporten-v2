import { describe, expect, it } from 'vitest';
import { anslag, fraPris, kr, priser } from './priser';

const alle = priser.grupper.flatMap((g) => g.produkter);

describe('Prisene i Studio-kalkulatoren', () => {
  it('gir ikke noe svar før noe er valgt', () => {
    expect(anslag([])).toBeNull();
    expect(anslag(['finnes-ikke'])).toBeNull();
  });

  it('viser «fra»-pris bare opp til 15 000 kr', () => {
    expect(priser.tilbudsgrense).toBe(15000);
    expect(anslag(['minispill'])).toEqual({ fra: 10000, linjer: ['Profiltilpasset minispill'] });
    expect(anslag(['bedriftsnettside'])!.fra).toBe(15000);
    expect(alle.filter((p) => fraPris(p) !== null).map((p) => p.id)).toEqual([
      'bedriftsnettside',
      'minispill',
    ]);
  });

  it('sender alt over 15 000 kr til tilbud, uten tall', () => {
    expect(anslag(['interaktiv-nettside'])!.fra).toBeNull();
    expect(anslag(['laeringsspill'])!.fra).toBeNull();
    // two small ones together pass the limit
    const a = anslag(['bedriftsnettside', 'minispill'])!;
    expect(a.fra).toBeNull();
    expect(a.linjer).toEqual(['Profesjonell bedriftsnettside', 'Profiltilpasset minispill']);
  });

  it('har de ti prisene Sivert oppga', () => {
    expect(new Set(alle.map((p) => p.id)).size).toBe(10);
    expect(alle.map((p) => [p.fra, p.til])).toEqual([
      [15000, 30000],
      [30000, 75000],
      [50000, 120000],
      [35000, 100000],
      [60000, 200000],
      [40000, 200000],
      [10000, 25000],
      [25000, 60000],
      [45000, 150000],
      [80000, 250000],
    ]);
  });

  it('er godkjent av Sivert', () => {
    expect(priser.bekreftet).toBe(true);
  });

  it('skriver kroner på norsk', () => {
    expect(kr(119000).replace(/\s/g, ' ')).toBe('119 000 kr');
  });
});
