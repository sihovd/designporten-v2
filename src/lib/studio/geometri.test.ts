import { describe, expect, it } from 'vitest';
import { attributter, blandet, linje, rekt, sirkel, sti, tall } from './geometri';
import { LINJEFLATE, hoyde, linjefamilie } from './linjer';
import { ANTALL, ELEMENTER, alleScener, scene } from './scener';

describe('Studio-motivets geometri', () => {
  it('gir alle former samme struktur, så de kan blandes tall for tall', () => {
    for (const f of [rekt(0, 0, 10, 20, 3), sirkel(5, 5, 5), linje(0, 0, 10, 10, 2)]) {
      expect(tall(f)).toHaveLength(32);
      expect(
        sti(tall(f))
          .match(/[MLCZ]/g)
          ?.join(''),
      ).toBe('MCLCLCLCZ');
    }
  });

  it('tegner en sirkel som fire buer som møtes midt på sidene', () => {
    const t = tall(sirkel(100, 100, 50));
    // first corner: starts mid left, ends mid top
    expect([t[0], t[1]]).toEqual([50, 100]);
    expect([t[6], t[7]]).toEqual([100, 50]);
  });

  it('begrenser rundingen til halve korteste side', () => {
    const t = tall(rekt(0, 0, 100, 10, 40));
    expect([t[0], t[1]]).toEqual([0, 5]);
    expect([t[6], t[7]]).toEqual([5, 0]);
  });

  it('har de samme elementene i alle scener', () => {
    const alle = alleScener();
    expect(alle).toHaveLength(ANTALL);
    for (const s of alle) {
      expect(s).toHaveLength(ELEMENTER.length);
      for (const e of s) expect(e.form.every(Number.isFinite)).toBe(true);
    }
  });

  it('holder alle synlige former innenfor tegneflaten', () => {
    alleScener().forEach((s, nr) =>
      s.forEach((e, i) => {
        if (e.o === 0) return;
        for (const v of e.form) {
          expect(v, `scene ${nr}, ${ELEMENTER[i]}`).toBeGreaterThanOrEqual(0);
          expect(v, `scene ${nr}, ${ELEMENTER[i]}`).toBeLessThanOrEqual(600);
        }
      }),
    );
  });

  it('blander fra og til uten å endre endepunktene', () => {
    const [a, b] = [scene(1), scene(2)];
    expect(blandet(a[2]!, b[2]!, 0)).toBe(a[2]);
    expect(blandet(a[2]!, b[2]!, 1)).toBe(b[2]);
    const midt = blandet(a[7]!, b[7]!, 0.5);
    expect(midt.form[0]).toBeCloseTo((a[7]!.form[0]! + b[7]!.form[0]!) / 2);
  });

  it('lar et skjult element ta fargen til den synlige enden', () => {
    const skjult = scene(0)[18]!; // knapp is folded away in the portal
    const synlig = scene(1)[18]!;
    expect(skjult.o).toBe(0);
    expect(blandet(skjult, synlig, 0.2).fyll).toEqual([...synlig.fyll]);
  });

  it('lar glideren endre den tegnede figuren i verktøyscenen', () => {
    const rund = attributter(scene(2, { runding: 1 })[8]!).d;
    const kantet = attributter(scene(2, { runding: 0 })[8]!).d;
    expect(rund).not.toBe(kantet);
  });
});

describe('Linjene bak Studio-siden', () => {
  const valg = { antall: 9, avstand: 34, senter: 250, fall: 260, fase: 0.3 };

  it('tegner én sammenhengende kurve per linje, over hele bredden', () => {
    const linjer = linjefamilie(valg);
    expect(linjer).toHaveLength(9);
    for (const d of linjer) {
      expect(d.startsWith('M-80 ')).toBe(true);
      expect(d).not.toMatch(/NaN|Z/);
    }
  });

  it('holder linjene i samme rekkefølge, så de aldri krysser hverandre i en bunt', () => {
    for (let x = 0; x <= LINJEFLATE.b; x += 40) {
      for (let i = 1; i < valg.antall; i++) {
        expect(hoyde(i, x, valg)).toBeGreaterThan(hoyde(i - 1, x, valg));
      }
    }
  });
});
