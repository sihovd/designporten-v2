import { describe, expect, it } from 'vitest';
import {
  brennvidde,
  kamera,
  kurve,
  puls,
  revne,
  rotasjon,
  RYKK,
  sidematrise,
  synlig,
  tykkelse,
  VARIGHET,
} from './bane';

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

  it.each(skjermer)('går rett gjennom blokken og aldri inn i den igjen ($bredde×$hoyde)', (f) => {
    let forrige = Infinity;
    for (let t = 0.22; t <= 0.62; t += 0.005) {
      const { z } = kamera(t, f);
      expect(z).toBeLessThanOrEqual(forrige + 1e-6);
      forrige = z;
    }
    for (let t = 0.55; t <= 1; t += 0.005) {
      expect(kamera(t, f).z).toBeLessThan(-tykkelse(f) - brennvidde(f) * 0.6);
    }
  });

  it.each(skjermer)('snur seg rolig, mest inne i studioet, og aldri tilbake ($bredde×$hoyde)', (f) => {
    let forrige = 0;
    const steg = 0.005;
    for (let t = 0; t <= 1; t += steg) {
      const { sving, z } = kamera(t, f);
      expect(sving).toBeLessThanOrEqual(forrige + 1e-9);
      // never faster than half a turn in a second
      expect(Math.abs(sving - forrige) / ((steg * VARIGHET) / 1000)).toBeLessThan(Math.PI);
      forrige = sving;
      if (Math.abs(sving) > 0.8) expect(z).toBeLessThan(-tykkelse(f));
    }
  });

  it.each(skjermer)('går gjennom midt i en åpen rift ($bredde×$hoyde)', (f) => {
    for (let t = 0.2; t < 0.6; t += 0.002) {
      const { x, y, z } = kamera(t, f);
      if (z > 0 || z < -tykkelse(f)) continue;
      expect(revne(t).bredde[0]).toBeGreaterThan(0.9);
      expect(Math.hypot(x, y)).toBeLessThan(brennvidde(f) * 0.09);
    }
  });

  it('siden revner stykkevis: tre rykk med ro imellom', () => {
    const fart = (t: number) => revne(t + 0.002).lengde - revne(t).lengde;
    for (const r of RYKK) expect(fart(r + 0.01)).toBeGreaterThan(0.01);
    expect(fart(0.1)).toBe(0);
    expect(fart(0.17)).toBe(0);
    expect(revne(0.03).lengde).toBe(0);
    expect(revne(0.23).lengde).toBeCloseTo(1, 6);
    expect(revne(1)).toMatchObject({ bredde: [0, 0], apen: [0, 0] });
  });

  it('blinker høyst tre ganger, også om et sekund kan velges fritt (WCAG 2.3.1)', () => {
    let blink = 0;
    let oppe = false;
    for (let t = 0; t <= 1; t += 0.001) {
      if (!oppe && puls(t) > 0.5) {
        blink++;
        oppe = true;
      } else if (puls(t) < 0.1) oppe = false;
    }
    expect(blink).toBe(3);
  });

  it.each(skjermer)('ingen del av en side som vises ligger bak kameraet ($bredde×$hoyde)', (f) => {
    for (let t = 0; t <= 1; t += 0.004) {
      const k = kamera(t, f);
      for (const side of ['print', 'studio'] as const) {
        if (!synlig(k, f, side)) continue;
        const m = tall(sidematrise(k, f, side));
        for (const x of [-0.5, 0.5])
          for (const y of [-0.5, 0.5]) expect(treff(m, x * f.bredde, y * f.hoyde).w).toBeGreaterThan(0);
      }
      // the last part of the turn always shows the real Studio page, not blank paper
      if (t > 0.55) expect(synlig(k, f, 'studio')).toBe(true);
    }
  });

  it.each(skjermer)('svinger jevnt, uten rykk ($bredde×$hoyde)', (f) => {
    for (let t = 0; t < 1; t += 0.005) {
      expect(Math.abs(kamera(t + 0.005, f).sving - kamera(t, f).sving)).toBeLessThan(0.12);
    }
  });

  it('snur en halv omgang og er vannrett i begge ender', () => {
    const f = { bredde: 390, hoyde: 844 };
    expect(kamera(0, f).sving).toBeCloseTo(0, 6);
    expect(kamera(1, f).sving).toBeCloseTo(-Math.PI, 6);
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
