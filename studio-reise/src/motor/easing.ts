/** Easing. Hentet fra MorphForge (scene/ease.ts) og utvidet. Alt er rene funksjoner av t. */
export const klem01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const glatt = (a: number, b: number, x: number): number => {
  const t = klem01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const utKubisk = (t: number): number => 1 - Math.pow(1 - t, 3);
export const innUtKubisk = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Myk start, lite oversving, rolig landing. Reversibel (ren funksjon). */
export const land = (t: number): number => {
  const u = innUtKubisk(t);
  return u + Math.sin(Math.PI * u) * 0.035 * (1 - u);
};
