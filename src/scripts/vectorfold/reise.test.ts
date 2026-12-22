import { describe, expect, it } from 'vitest';
import { lagReise, naermesteSted, stegVed } from './reise';

describe.each([
  ['mus', false],
  ['berøring', true],
])('VectorFold-reisen med %s', (_navn, grov) => {
  const reise = lagReise(5, grov);

  it('har ett hvilested per stopp og ett for logoen, i stigende rekkefølge', () => {
    expect(reise.steder).toHaveLength(6);
    expect(reise.steder[0]).toBeGreaterThan(0);
    expect(reise.steder[5]).toBe(1);
    for (let i = 1; i < reise.steder.length; i++)
      expect(reise.steder[i]!).toBeGreaterThan(reise.steder[i - 1]!);
  });

  it('står i ro på hvert stopp, uten noe av logoen', () => {
    reise.steder.slice(0, 5).forEach((sted, i) => {
      const s = stegVed(reise, sted);
      expect(s.kf).toBeCloseTo(i, 6);
      expect(s.r).toBe(0);
      expect(s.merke).toBe(0);
    });
  });

  it('går bare framover når siden rulles nedover, og aldri forbi siste stopp', () => {
    let forrige = stegVed(reise, 0);
    for (let p = 0; p <= 1.0001; p += 0.002) {
      const s = stegVed(reise, p);
      expect(s.kf).toBeGreaterThanOrEqual(forrige.kf);
      expect(s.kf).toBeLessThanOrEqual(4);
      expect(s.r).toBeGreaterThanOrEqual(forrige.r);
      expect(s.r).toBeLessThanOrEqual(1);
      forrige = s;
    }
  });

  it('samler nettet til logoen først etter siste stopp, og viser logo, navn og oppfordring i den rekkefølgen', () => {
    expect(stegVed(reise, reise.steder[4]! - 0.01).r).toBe(0);
    const slutt = stegVed(reise, 1);
    expect(slutt).toMatchObject({ k: 4, r: 1, merke: 1, ord: 1, oppfordring: 1 });
    for (let p = reise.steder[4]!; p <= 1; p += 0.002) {
      const s = stegVed(reise, p);
      expect(s.merke).toBeGreaterThanOrEqual(s.ord);
      expect(s.ord).toBeGreaterThanOrEqual(s.oppfordring);
      // the real logo comes only when the mesh has gathered into the mark
      if (s.merke > 0) expect(s.r).toBe(1);
    }
  });

  it('tåler verdier utenfor reisen', () => {
    expect(stegVed(reise, -1)).toEqual(stegVed(reise, 0));
    expect(stegVed(reise, 2)).toEqual(stegVed(reise, 1));
  });

  it('med redusert bevegelse hviler reisen bare på et stopp eller på logoen', () => {
    for (let p = 0; p <= 1; p += 0.01) expect(reise.steder).toContain(naermesteSted(reise, p));
    expect(naermesteSted(reise, 0)).toBe(reise.steder[0]);
    expect(naermesteSted(reise, 1)).toBe(1);
  });
});

it('med mus hviler et stopp i første halvdel av strekket sitt, med berøring er hele strekket skifte', () => {
  const mus = lagReise(5, false);
  const midt = (r: typeof mus) => (r.steder[0]! + r.steder[1]!) / 2;
  expect(stegVed(mus, midt(mus) - 0.001).kf).toBe(0);
  const grov = lagReise(5, true);
  expect(stegVed(grov, midt(grov)).kf).toBeCloseTo(0.5, 2);
});
