/**
 * Motoren: evaluer(segment, t, …) er en ren funksjon av posisjonen på reisen.
 * Samme posisjon og layout gir samme hovedgeometri, uansett hvilken vei man kom fra.
 * Tomgang (tid) og berøring legges på utenfor og inngår ikke i hash-en.
 */
import { oklchTilRgb } from '../farge/oklch';
import { klem01, land } from './easing';
import { Bane, normaler } from '../geometri/bane';
import { ANTALL, Form, N, nyForm, Plass, Stasjon } from './typer';

const FORSINK = 0.24; // hvor mye båndene starter etter hverandre
const SVEIP = 0.2; // hvor mye forvandlingen løper langs hvert bånd

function snu(f: Form): void {
  const bytt = (a: Float32Array, k: number): void => {
    for (let i = 0, j = N - 1; i < j; i++, j--) {
      for (let q = 0; q < k; q++) {
        const t = a[i * k + q];
        a[i * k + q] = a[j * k + q];
        a[j * k + q] = t;
      }
    }
  };
  bytt(f.c, 2);
  bytt(f.h, 2);
  bytt(f.tw, 1);
  bytt(f.lch, 3);
  bytt(f.a, 1);
}

/** Formavstand uavhengig av plassering: sammenlign punktene relativt til tyngdepunktet. */
function kost(a: Form, b: Form, baklengs: boolean): number {
  let ax = 0, ay = 0, bx = 0, by = 0;
  for (let j = 0; j < N; j++) {
    ax += a.c[j * 2]; ay += a.c[j * 2 + 1]; bx += b.c[j * 2]; by += b.c[j * 2 + 1];
  }
  ax /= N; ay /= N; bx /= N; by /= N;
  let sum = 0;
  for (let j = 0; j < N; j += 3) {
    const q = baklengs ? N - 1 - j : j;
    const dx = a.c[j * 2] - ax - (b.c[q * 2] - bx);
    const dy = a.c[j * 2 + 1] - ay - (b.c[q * 2 + 1] - by);
    sum += dx * dx + dy * dy;
  }
  return sum;
}

export interface Tilstand { baand: Form[]; rgb: Float32Array[] }

export function nyTilstand(): Tilstand {
  return {
    baand: Array.from({ length: ANTALL }, nyForm),
    rgb: Array.from({ length: ANTALL }, () => new Float32Array(N * 3)),
  };
}

/** Strømmen mellom to stasjoner: senterlinje og halvbredde per bånd. */
interface Strom { c: Float32Array[]; h: Float32Array[] }

const snx = new Float32Array(N);
const sny = new Float32Array(N);
const sgj = new Float32Array(N);

/**
 * Mellom to stasjoner samler båndene seg til én strøm som renner fra det forrige motivet til
 * det neste. Det er banen man reiser langs: formen løser seg opp, blir med nedover og faller
 * på plass igjen.
 */
function lagStrom(a: Plass, b: Plass, nr: number): Strom {
  const ax = a.r.x + a.r.w / 2;
  const ay = a.r.y + a.r.h / 2;
  const bx = b.r.x + b.r.w / 2;
  const by = b.r.y + b.r.h / 2;
  const e = Math.max(0.5, Math.min(1.15, a.vw / 1440));
  const midt = a.vw / 2;
  const sideA = Math.abs(ax - midt) < a.vw * 0.08 ? 0 : ax > midt ? 1 : -1;
  const sideB = Math.abs(bx - midt) < a.vw * 0.08 ? 0 : bx > midt ? 1 : -1;
  const dy = by - ay;
  let k1: number;
  let k2: number;
  if (a.smal) {
    // Smal skjerm: strømmen holder seg langs kanten, så teksten i midten får være i fred.
    const kant = a.vw * (nr % 2 === 0 ? 1.16 : -0.16);
    k1 = kant;
    k2 = kant;
  } else if (sideA !== 0 && sideB !== 0 && sideA !== sideB) {
    // Motivene står på hver sin side: en rolig diagonal mellom tekstblokkene.
    k1 = ax - sideA * a.vw * 0.04;
    k2 = bx - sideB * a.vw * 0.04;
  } else {
    // Ellers buer strømmen ut mot høyre, der motivene står. Teksten står til venstre.
    const side = 1;
    const ut = midt + side * a.vw * 0.4;
    k1 = ut;
    k2 = ut;
  }
  const forer = new Bane().fra(ax, ay).kubisk(k1, ay + dy * 0.4, k2, by - dy * 0.4, bx, by, N).punkter(N);
  normaler(forer, N, snx, sny, sgj);
  const c: Float32Array[] = [];
  const h: Float32Array[] = [];
  for (let k = 0; k < ANTALL; k++) {
    const ck = new Float32Array(N * 2);
    const hk = new Float32Array(N * 2);
    const plass = (((k * 5) % ANTALL) - 5.5) / 5.5;
    const bred = (7 + 9 * ((k * 0.618) % 1)) * e;
    for (let j = 0; j < N; j++) {
      const s = j / (N - 1);
      const buk = Math.sin(Math.PI * s);
      const av = (plass * (a.smal ? 26 : 64) * e + (a.smal ? 12 : 26) * e * Math.sin(Math.PI * 2 * 1.6 * s + k * 1.9)) * (0.25 + 0.75 * buk);
      ck[j * 2] = forer[j * 2] + snx[j] * av;
      ck[j * 2 + 1] = forer[j * 2 + 1] + sny[j] * av;
      hk[j * 2] = snx[j] * bred;
      hk[j * 2 + 1] = sny[j] * bred;
    }
    c.push(ck);
    h.push(hk);
  }
  return { c, h };
}

export class Motor {
  former: Form[][] = [];
  private strommer: Strom[] = [];
  private smal = false;

  /** Bygg alle stasjonsformer for gjeldende layout og velg retning per bånd (korteste reise). */
  bygg(stasjoner: Stasjon[], plasser: Plass[]): void {
    this.former = stasjoner.map((s, i) => s.lag(plasser[i]));
    for (let k = 1; k < this.former.length; k++) {
      for (let b = 0; b < ANTALL; b++) {
        const forrige = this.former[k - 1][b];
        const denne = this.former[k][b];
        if (kost(forrige, denne, true) < kost(forrige, denne, false) * 0.97) snu(denne);
      }
    }
    this.strommer = [];
    this.smal = !!plasser[0]?.smal;
    for (let k = 0; k + 1 < plasser.length; k++) this.strommer.push(lagStrom(plasser[k], plasser[k + 1], k));
  }

  /**
   * Hovedgeometrien mellom stasjon i og i+1 ved t (0..1).
   * fase: fra scrollposisjon (deterministisk). tid: tomgang i sekunder (0 = av). liv: 0..1 skalering av alt liv.
   */
  evaluer(i: number, t: number, fase: number, tid: number, liv: number, e: number, ut: Tilstand): void {
    const A = this.former[i];
    const B = this.former[Math.min(i + 1, this.former.length - 1)];
    const strekk = 1 + FORSINK + SVEIP;
    const strom = this.strommer[i];
    const demp = this.smal ? 0.45 : 0.12;
    for (let b = 0; b < ANTALL; b++) {
      const fa = A[b];
      const fb = B[b];
      const o = ut.baand[b];
      const rgb = ut.rgb[b];
      const rang = ((b * 7) % ANTALL) / (ANTALL - 1);
      const tb = land(klem01(t * (1 + FORSINK) - FORSINK * rang));
      const midt = Math.sin(Math.PI * tb);
      o.glans = Math.min(1, fa.glans + (fb.glans - fa.glans) * tb + midt * 0.7);
      o.myk = fa.myk + (fb.myk - fa.myk) * tb;
      o.z = fa.z + (fb.z - fa.z) * tb;
      o.skygge = fa.skygge + (fb.skygge - fa.skygge) * tb + midt * 0.25;
      o.lev = Math.min(1, fa.lev + (fb.lev - fa.lev) * tb + midt * 0.75);
      const lev = o.lev * liv;
      const snurr = Math.PI * (0.5 + 0.35 * ((b * 5) % 3));
      const sc = strom ? strom.c[b] : null;
      const sh = strom ? strom.h[b] : null;
      for (let j = 0; j < N; j++) {
        const s = j / (N - 1);
        const tp = t <= 0 ? 0 : t >= 1 ? 1 : land(klem01(t * strekk - FORSINK * rang - SVEIP * s));
        const u = 1 - tp;
        let x = fa.c[j * 2] * u + fb.c[j * 2] * tp;
        let y = fa.c[j * 2 + 1] * u + fb.c[j * 2 + 1] * tp;
        let hx = fa.h[j * 2] * u + fb.h[j * 2] * tp;
        let hy = fa.h[j * 2 + 1] * u + fb.h[j * 2 + 1] * tp;
        const m = Math.sin(Math.PI * tp);
        if (sc && sh && m > 0) {
          const ws = 0.9 * m * Math.sqrt(m);
          x += (sc[j * 2] - x) * ws;
          y += (sc[j * 2 + 1] - y) * ws;
          hx += (sh[j * 2] - hx) * ws;
          hy += (sh[j * 2 + 1] - hy) * ws;
        }
        let tw = fa.tw[j] * u + fb.tw[j] * tp + m * snurr * (0.35 + s);
        if (lev > 0.001) {
          const hl = Math.hypot(hx, hy);
          if (hl > 0.01) {
            const kant = Math.sin(Math.PI * s);
            const d = lev * e * 7 * (0.35 + 0.65 * kant) * Math.sin(Math.PI * 2 * 1.35 * s - fase + tid * 0.5 + b * 1.7);
            x += (hx / hl) * d;
            y += (hy / hl) * d;
          }
          tw += lev * 0.3 * Math.sin(Math.PI * 2 * 1.1 * s + fase * 0.8 - tid * 0.35 + b * 1.3);
        }
        o.c[j * 2] = x;
        o.c[j * 2 + 1] = y;
        o.h[j * 2] = hx;
        o.h[j * 2 + 1] = hy;
        o.tw[j] = tw;
        o.a[j] = (fa.a[j] * u + fb.a[j] * tp) * (1 - demp * m) + 0.1 * m;
        // farge: OKLCH med korteste fargetonebane
        const la = fa.lch[j * 3], ca = fa.lch[j * 3 + 1], ha = fa.lch[j * 3 + 2];
        const lb = fb.lch[j * 3], cb = fb.lch[j * 3 + 1], hb = fb.lch[j * 3 + 2];
        let h: number;
        if (ca < 0.02) h = hb;
        else if (cb < 0.02) h = ha;
        else h = ha + ((((hb - ha) % 360) + 540) % 360 - 180) * tp;
        o.lch[j * 3] = la * u + lb * tp;
        o.lch[j * 3 + 1] = ca * u + cb * tp;
        o.lch[j * 3 + 2] = h;
        oklchTilRgb(o.lch[j * 3], o.lch[j * 3 + 1], h, rgb, j * 3);
      }
    }
  }
}

/** FNV-1a over avrundet hovedgeometri. Testverktøy for determinisme. */
export function hash(t: Tilstand): string {
  let h = 0x811c9dc5;
  for (let b = 0; b < ANTALL; b++) {
    const f = t.baand[b];
    for (let j = 0; j < N * 2; j += 2) {
      h ^= Math.round(f.c[j] * 4) & 0xffff;
      h = Math.imul(h, 0x01000193);
      h ^= Math.round(f.c[j + 1] * 4) & 0xffff;
      h = Math.imul(h, 0x01000193);
      h ^= Math.round(f.h[j] * 4) & 0xffff;
      h = Math.imul(h, 0x01000193);
    }
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
