import { readFileSync, statSync } from 'node:fs';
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

const les = (navn: string) => {
  const rad = gunzipSync(readFileSync(fil(`${navn}.bin`)));
  return lesNett(rad.buffer.slice(rad.byteOffset, rad.byteOffset + rad.byteLength));
};

describe('rommene på hver side av riften', () => {
  it.each(['verksted', 'studio'])('modellen kan leses og henger sammen (%s)', (navn) => {
    const nett = les(navn);
    const antall = nett.punkter.length / 3;
    expect(antall).toBeGreaterThan(10_000);
    expect(nett.atlas.length).toBe(antall * 2);
    expect(nett.grupper.length).toBe(antall);
    expect(nett.trekanter.length % 3).toBe(0);
    let storst = 0;
    for (const i of nett.trekanter) storst = Math.max(storst, i);
    expect(storst).toBe(antall - 1);
    // the studio has side screens that move closer on a narrow page
    expect([...new Set(nett.grupper)].sort()).toEqual(navn === 'studio' ? [0, 1, 2] : [0]);
  });

  it('er små nok til å hentes mens noen leser', () => {
    const sum = ['verksted.bin', 'verksted.webp', 'studio.bin', 'studio.webp'].reduce(
      (n, f) => n + statSync(fil(f)).size,
      0,
    );
    expect(sum).toBeLessThan(1_500_000);
  });

  it.each(flater.flatMap((f) => (['print', 'studio'] as const).map((side) => ({ ...f, side }))))(
    'skjermen på pulten ligger nøyaktig der siden er ($side, $bredde×$hoyde)',
    ({ side, ...f }) => {
      const m = meter(f);
      expect(f.bredde / m).toBeLessThanOrEqual(SKJERM.bredde + 1e-9);
      expect(f.hoyde / m).toBeLessThanOrEqual(SKJERM.hoyde + 1e-9);
      for (const t of side === 'print' ? [0, 0.1, 0.2, 0.25] : [0.7, 0.8, 0.9, 1]) {
        const k = kamera(t, f);
        const rom = romkamera(k, f, side) as Tall16;
        const s = sidematrise(k, f, side).slice(9, -1).split(',').map(Number) as Tall16;
        for (const sx of [-0.5, 0.5])
          for (const sy of [-0.5, 0.5]) {
            // the same corner: CSS pixels with y down, and metres with z up
            const [px, py] = [sx * f.bredde, sy * f.hoyde];
            const [rx, rz] = [px / m, -py / m];
            const w = rom[3] * rx + rom[11] * rz + rom[15];
            const v = s[3] * px + s[7] * py + s[15];
            expect(w).toBeCloseTo(v * brennvidde(f), 0);
            const paaSkjerm = [
              (s[0] * px + s[4] * py + s[12]) / v,
              (s[1] * px + s[5] * py + s[13]) / v,
            ] as const;
            expect(((rom[0] * rx + rom[8] * rz + rom[12]) / w) * f.bredde * 0.5).toBeCloseTo(paaSkjerm[0], 0);
            expect(((rom[1] * rx + rom[9] * rz + rom[13]) / w) * -f.hoyde * 0.5).toBeCloseTo(paaSkjerm[1], 0);
          }
      }
    },
  );
});
