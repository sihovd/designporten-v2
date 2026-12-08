import { describe, expect, it } from 'vitest';
import { anslag, kr, priser } from './priser';

describe('Prisanslaget for Studio', () => {
  it('gir ikke noe anslag før noe er valgt', () => {
    expect(anslag({ tjenester: {}, tillegg: [] })).toBeNull();
    expect(anslag({ tjenester: {}, tillegg: ['crm'] })).toBeNull();
  });

  it('legger sammen valgene og viser et spenn rundt summen', () => {
    const a = anslag({ tjenester: { minispill: 'lite', nettside: 'middels' }, tillegg: ['crm'] })!;
    const sum = 20000 + 90000 + 30000;
    expect(a.fra).toBe(Math.round((sum * priser.spenn.ned) / 1000) * 1000);
    expect(a.til).toBe(Math.round((sum * priser.spenn.opp) / 1000) * 1000);
    expect(a.perManed).toBe(0);
    expect(a.linjer).toContain('Tillegg: CRM i samme løsning');
  });

  it('holder månedlige tillegg utenfor engangssummen', () => {
    const uten = anslag({ tjenester: { nettside: 'lite' }, tillegg: [] })!;
    const med = anslag({ tjenester: { nettside: 'lite' }, tillegg: ['drift'] })!;
    expect(med.fra).toBe(uten.fra);
    expect(med.til).toBe(uten.til);
    expect(med.perManed).toBe(1500);
  });

  it('har stigende trinn for hver tjeneste', () => {
    for (const t of priser.tjenester) {
      expect(t.storrelser.lite.kr).toBeLessThan(t.storrelser.middels.kr);
      expect(t.storrelser.middels.kr).toBeLessThan(t.storrelser.stort.kr);
    }
  });

  it('er merket som utkast til Sivert har godkjent tallene', () => {
    expect(priser.bekreftet).toBe(false);
  });

  it('skriver kroner på norsk', () => {
    expect(kr(119000).replace(/\s/g, ' ')).toBe('119 000 kr');
  });
});
