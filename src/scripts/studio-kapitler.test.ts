import { describe, expect, it } from 'vitest';
import { trad, tradpunkter, type Knute } from './studio-kapitler';

const knuter: Knute[] = [
  [58, 280, 700],
  [58, 1300, 1700],
  [58, 5200, 5400],
];

describe('the Studio thread', () => {
  it('passes every chapter mark, in order, and never runs back up the page', () => {
    for (const bredde of [320, 390, 1024, 1440]) {
      const punkter = tradpunkter(knuter, bredde, 6000);
      for (const [x, y] of knuter) expect(punkter).toContainEqual([x, y]);
      for (let i = 1; i < punkter.length; i++)
        expect(punkter[i]![1]).toBeGreaterThanOrEqual(punkter[i - 1]![1]);
      expect(punkter[punkter.length - 1]).toEqual([58, 6000]);
    }
  });

  it('stays inside the page width', () => {
    for (const bredde of [320, 1440]) {
      for (const [x] of tradpunkter(knuter, bredde, 6000)) {
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(bredde);
      }
    }
  });

  it('stays in the margin on narrow screens', () => {
    for (const [x] of tradpunkter(knuter, 390, 6000)) expect(x).toBeLessThanOrEqual(58);
  });

  it('follows the margin beside the heading block before it swings out', () => {
    const punkter = tradpunkter(knuter, 1440, 6000);
    expect(punkter[1]).toEqual([58, 700]);
  });

  it('writes one path through all the points', () => {
    const d = trad([
      [0, 0],
      [10, 20],
      [0, 40],
    ]);
    expect(d).toBe('M0 0C0 10 10 10 10 20C10 30 0 30 0 40');
    expect(
      trad([
        [5, 0],
        [5, 30],
      ]),
    ).toBe('M5 0V30');
    expect(trad([[0, 0]])).toBe('');
  });
});
