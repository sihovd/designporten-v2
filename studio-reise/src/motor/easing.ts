export const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const outCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
export const inOutCubic = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const inOutQuint = (t: number): number => (t < 0.5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2);

/** Oversving og demping: analytisk dempet svingning, normalisert så f(1) = 1. Reversibel. */
export const damped = (a: number, w: number) => {
  const norm = 1 - Math.exp(-a) * Math.cos(w);
  return (t: number): number => (1 - Math.exp(-a * t) * Math.cos(w * t)) / norm;
};
export const spring = damped(5, 7.2);
export const settle = damped(7, 5.2);

/** Oversving uten forventning. */
export const backOut = (s: number) => (t: number): number => {
  const u = t - 1;
  return 1 + u * u * ((s + 1) * u + s);
};
/** Forventning (liten motbevegelse), akselerasjon, oversving, hvile. */
export const anticipate = (s: number) => (t: number): number => {
  const k = s * 1.525;
  if (t < 0.5) return (Math.pow(2 * t, 2) * ((k + 1) * 2 * t - k)) / 2;
  return (Math.pow(2 * t - 2, 2) * ((k + 1) * (t * 2 - 2) + k) + 2) / 2;
};
