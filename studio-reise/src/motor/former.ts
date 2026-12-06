import { Contour, PathBuilder, makeContour, polygonContour } from '../geometri/kontur';
import { reversed } from '../geometri/samsvar';
import { Rect } from './typer';

export interface Bue { cx: number; yb: number; R: number; leg: number }

/** Portalens proporsjon: bein = 1,2 × radius. */
export function tilpassBue(r: Rect, fyll = 0.98): Bue {
  const R = Math.min(r.w / 2, r.h / 2.2) * fyll;
  const leg = 1.2 * R;
  return { cx: r.x + r.w / 2, yb: r.y + r.h / 2 + (leg + R) / 2, R, leg };
}

export function linje(x0: number, y0: number, x1: number, y1: number, n: number): Contour {
  return new PathBuilder().moveTo(x0, y0).lineTo(x1, y1).sample(n);
}

/** Åpen portal: venstre fot → bue → høyre fot. Alle buer deler fotlinje og beinhøyde. */
export function bue(f: Bue, R: number, n: number): Contour {
  const yc = f.yb - f.leg;
  return new PathBuilder()
    .moveTo(f.cx - R, f.yb)
    .lineTo(f.cx - R, yc)
    .arc(f.cx, yc, R, Math.PI, Math.PI * 2, 96)
    .lineTo(f.cx + R, f.yb)
    .sample(n);
}

/** Lukket rektangel med søm midt på bunnen. */
export function rektangel(r: Rect, n: number, speil = false): Contour {
  const cx = r.x + r.w / 2;
  const yb = r.y + r.h;
  const c = new PathBuilder()
    .moveTo(cx, yb)
    .lineTo(r.x, yb).mark(1)
    .lineTo(r.x, r.y).mark(1)
    .lineTo(r.x + r.w, r.y).mark(1)
    .lineTo(r.x + r.w, yb).mark(1)
    .lineTo(cx, yb)
    .sample(n);
  return speil ? reversed(c) : c;
}

/** Lukket dør med rund topp (en liten portal med terskel), søm midt på terskelen. */
export function doer(cx: number, cy: number, s: number, n: number): Contour {
  const R = s * 0.34;
  const yb = cy + s * 0.42;
  const yc = yb - s * 0.46;
  return new PathBuilder()
    .moveTo(cx, yb)
    .lineTo(cx - R, yb).mark(1)
    .lineTo(cx - R, yc).mark(0)
    .arc(cx, yc, R, Math.PI, Math.PI * 2, 64).mark(0)
    .lineTo(cx + R, yb).mark(1)
    .lineTo(cx, yb)
    .sample(n);
}

/** Kronblad: spissen i origo, peker oppover; sømmen i spissen, der portalens føtter møtes. */
export function kronblad(lengde: number, halvbredde: number, n: number): Contour {
  const b = new PathBuilder().moveTo(0, 0);
  const steg = 240;
  for (let i = 1; i <= steg; i++) {
    const phi = (i / steg) * Math.PI * 2;
    const s = Math.sin(phi / 2);
    b.lineTo(-halvbredde * Math.sin(phi) * s * 1.3, -lengde * s * s);
  }
  return b.sample(n);
}

export const iso = (x: number, y: number, z: number): number[] => [(x - y) * 0.866, (x + y) * 0.5 - z];

/** Silhuetten av en isometrisk boks (sekskant). */
export function boks(x: number, y: number, a: number, b: number, h: number): number[][] {
  return [
    iso(x + a, y + b, 0), iso(x + a, y, 0), iso(x + a, y, h),
    iso(x, y, h), iso(x, y + b, h), iso(x, y + b, 0),
  ];
}

/**
 * Isometrisk kasse som én lukket bane: silhuetten pluss de tre synlige kantene på toppen
 * og forsiden (tegnes frem og tilbake), så den leses som en kloss og ikke en sekskant.
 */
export function kasse(x: number, y: number, a: number, b: number, h: number): number[][] {
  const A = iso(x + a, y + b, 0), B = iso(x + a, y, 0), C = iso(x + a, y, h);
  const D = iso(x, y, h), E = iso(x, y + b, h), F = iso(x, y + b, 0), G = iso(x + a, y + b, h);
  return [A, B, C, D, E, F, A, G, C, G, E, G];
}

export interface Tilpasning { s: number; ox: number; oy: number }

/** Skala og forskyvning som får punktene inn i r. */
export function tilpass(pkt: number[][], r: Rect, pad = 0.9): Tilpasning {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const v of pkt) {
    x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]);
    y0 = Math.min(y0, v[1]); y1 = Math.max(y1, v[1]);
  }
  const s = Math.min(r.w / Math.max(1e-6, x1 - x0), r.h / Math.max(1e-6, y1 - y0)) * pad;
  return { s, ox: r.x + r.w / 2 - ((x0 + x1) / 2) * s, oy: r.y + r.h / 2 - ((y0 + y1) / 2) * s };
}

export function polygon(verts: number[][], t: Tilpasning, n: number): Contour {
  return polygonContour(verts.map((v) => [t.ox + v[0] * t.s, t.oy + v[1] * t.s]), n);
}

export function innfelt(r: Rect, d: number): Rect {
  return { x: r.x + d, y: r.y + d, w: Math.max(4, r.w - 2 * d), h: Math.max(4, r.h - 2 * d) };
}

/** Skriv a + (b − a)·t inn i ut. */
export function blandInn(a: Contour, b: Contour, t: number, ut: Contour): void {
  const n2 = ut.n * 2;
  for (let k = 0; k < n2; k++) ut.pts[k] = a.pts[k] + (b.pts[k] - a.pts[k]) * t;
  for (let k = 0; k < ut.n; k++) ut.corner[k] = a.corner[k] + (b.corner[k] - a.corner[k]) * t;
}

export function kopierInn(a: Contour, ut: Contour): void {
  ut.pts.set(a.pts);
  ut.corner.set(a.corner);
}

export { makeContour };
export type { Contour };
