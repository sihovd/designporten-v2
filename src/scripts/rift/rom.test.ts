import { existsSync, readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { brennvidde, kamera, sidematrise, type Flate } from './bane';
import { lesNett, meter, romkamera, SKJERM } from './rom';

const fil = (navn: string) => `src/assets/rift/${navn}`;
const flater: Flate[] = [
  { bredde: 390, hoyde: 844 },
  { bredde: 1440, hoyde: 900 },
];
type T4 = [number, number, number, number];
type Tall16 = [...T4, ...T4, ...T4, ...T4];

describe('studioet bak riften', () => {
  it('modellen kan leses og henger sammen', () => {
    const rad = gunzipSync(readFileSync(fil('rom.bin')));
    const nett = lesNett(rad.buffer.slice(rad.byteOffset, rad.byteOffset + rad.byteLength));
    const antall = nett.punkter.length / 3;
    expect(antall).toBeGreaterThan(10_000);
    expect(nett.atlas.length).toBe(antall * 2);
    expect(nett.grupper.length).toBe(antall);
    expect(nett.trekanter.length % 3).toBe(0);
    let storst = 0;
    for (const i of nett.trekanter) storst = Math.max(storst, i);
    expect(storst).toBe(antall - 1);
    // the fixed room, the left screen and the right screen
    expect([...new Set(nett.grupper)].sort()).toEqual([0, 1, 2]);
    // nothing stands between the visitor and the screen, except the edge of what is below it
    for (let i = 0; i < antall; i++) {
      const [x, y, z] = [0, 1, 2].map((a) => (nett.punkter[i * 3 + a] as number) / 4000) as [
        number,
        number,
        number,
      ];
      if (Math.abs(x) < 0.3 && Math.abs(z) < 0.29 && nett.grupper[i] === 0)
        expect(y > 0.19 || y < -3.8).toBe(true);
    }
  });

  it('er liten nok til å hentes mens noen leser', () => {
    expect(existsSync(fil('rom.webp'))).toBe(true);
    expect(statSync(fil('rom.bin')).size + statSync(fil('rom.webp')).size).toBeLessThan(900_000);
  });

  it.each(flater)('skjermen på pulten ligger nøyaktig der siden er ($bredde×$hoyde)', (f) => {
    const m = meter(f);
    expect(f.bredde / m).toBeLessThanOrEqual(SKJERM.bredde + 1e-9);
    expect(f.hoyde / m).toBeLessThanOrEqual(SKJERM.hoyde + 1e-9);
    for (const t of [0.55, 0.7, 0.85, 1]) {
      const k = kamera(t, f);
      const rom = romkamera(k, f) as Tall16;
      const side = sidematrise(k, f, 'studio').slice(9, -1).split(',').map(Number) as Tall16;
      for (const sx of [-0.5, 0.5])
        for (const sy of [-0.5, 0.5]) {
          // the same corner: CSS pixels with y down, and metres with z up
          const [px, py] = [sx * f.bredde, sy * f.hoyde];
          const [rx, rz] = [px / m, -py / m];
          const w = rom[3] * rx + rom[11] * rz + rom[15];
          const v = side[3] * px + side[7] * py + side[15];
          expect(w).toBeCloseTo(v * brennvidde(f), 0);
          const paaSkjerm = [
            (side[0] * px + side[4] * py + side[12]) / v,
            (side[1] * px + side[5] * py + side[13]) / v,
          ] as const;
          expect(((rom[0] * rx + rom[8] * rz + rom[12]) / w) * f.bredde * 0.5).toBeCloseTo(paaSkjerm[0], 0);
          expect(((rom[1] * rx + rom[9] * rz + rom[13]) / w) * -f.hoyde * 0.5).toBeCloseTo(paaSkjerm[1], 0);
        }
    }
  });
});
