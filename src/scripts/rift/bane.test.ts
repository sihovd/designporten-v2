import { describe, expect, it } from 'vitest';
import { brennvidde, kamera, kurve, rotasjon, sidematrise, synlig, tykkelse } from './bane';

const skjermer = [
  { bredde: 320, hoyde: 640 },
  { bredde: 390, hoyde: 844 },
  { bredde: 844, hoyde: 390 },
  { bredde: 768, hoyde: 1024 },
  { bredde: 1440, hoyde: 900 },
  { bredde: 2560, hoyde: 1080 },
];
type T4 = [number, number, number, number];
type Tall16 = [...T4, ...T4, ...T4, ...T4];
const tall = (m: string) => m.slice(9, -1).split(',').map(Number) as Tall16;
/** Where a point on the page, measured from its centre, lands on the screen. */
const treff = (m: Tall16, x: number, y: number) => {
  const w = m[3] * x + m[7] * y + m[15];
  return { x: (m[0] * x + m[4] * y + m[12]) / w, y: (m[1] * x + m[5] * y + m[13]) / w, w };
};

describe('riftens kamerabane', () => {
  it.each(skjermer)('starter på Print og ender på Studio i full størrelse ($bredde×$hoyde)', (f) => {
    for (const [t, side] of [
      [0, 'print'],
      [1, 'studio'],
    ] as const) {
      const m = tall(sidematrise(kamera(t, f), f, side));
      for (const sx of [-0.5, 0.5])
        for (const sy of [-0.5, 0.5]) {
          const p = treff(m, sx * f.bredde, sy * f.hoyde);
          expect(p.x).toBeCloseTo(sx * f.bredde, 1);
          expect(p.y).toBeCloseTo(sy * f.hoyde, 1);
        }
      expect(synlig(kamera(t, f), f, side)).toBe(true);
    }
  });

  it.each(skjermer)('går rett gjennom blokken, aldri tilbake inn i den ($bredde×$hoyde)', (f) => {
    let forrige = Infinity;
    for (let t = 0; t <= 0.7; t += 0.005) {
      const { z } = kamera(t, f);
      expect(z).toBeLessThanOrEqual(forrige + 1e-6);
      forrige = z;
    }
    for (let t = 0.62; t <= 1; t += 0.005) {
      expect(kamera(t, f).z).toBeLessThan(-tykkelse(f) - brennvidde(f) * 0.2);
    }
  });

  it.each(skjermer)('Studio er aldri skjult mens den er i bildet ($bredde×$hoyde)', (f) => {
    for (let t = 0.54; t <= 1; t += 0.004) {
      const k = kamera(t, f);
      if (k.z > -tykkelse(f)) continue; // still between the walls
      const m = tall(sidematrise(k, f, 'studio'));
      const vises = synlig(k, f, 'studio');
      for (let x = -0.5; x <= 0.5; x += 0.05) {
        for (let y = -0.5; y <= 0.5; y += 0.1) {
          const p = treff(m, x * f.bredde, y * f.hoyde);
          // whatever is drawn is in front of the camera …
          if (vises) expect(p.w).toBeGreaterThan(0);
          // … and whatever would be seen is drawn
          // (just outside the opening only the opening itself is in view)
          else if (p.w > 0 && Math.abs(p.x) < f.bredde / 2 && Math.abs(p.y) < f.hoyde / 2)
            expect(Math.hypot(x * f.bredde, y * f.hoyde)).toBeLessThan(0.2 * Math.min(f.bredde, f.hoyde));
        }
      }
    }
  });

  it('snur en halv omgang og er vannrett i begge ender', () => {
    const f = { bredde: 390, hoyde: 844 };
    expect(kamera(0, f).sving).toBe(0);
    expect(kamera(1, f).sving).toBeCloseTo(Math.PI, 6);
    expect(kamera(0, f).rull).toBe(0);
    expect(kamera(1, f).rull).toBeCloseTo(0, 6);
    const r = rotasjon(kamera(0.6, f));
    expect(Math.hypot(r[0], r[1], r[2])).toBeCloseTo(1, 6);
  });

  it('kurven treffer punktene og skyter ikke over', () => {
    const p = [
      [0, 5],
      [0.5, 1],
      [1, 0],
    ] as const;
    expect(kurve(p, 0.5)).toBeCloseTo(1, 6);
    for (let t = 0; t <= 1; t += 0.01) {
      expect(kurve(p, t)).toBeGreaterThanOrEqual(0);
      expect(kurve(p, t)).toBeLessThanOrEqual(5);
    }
  });
});
