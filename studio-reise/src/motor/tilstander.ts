import { Contour, makeContour } from '../geometri/kontur';
import { backOut, clamp01, lerp, outCubic, smooth } from './easing';
import {
  Bue, blandInn, boks, bue, doer, iso, kasse, kopierInn, kronblad, linje, polygon, rektangel, tilpass, tilpassBue,
} from './former';
import { Oppsett, Rect, Stil, tomStil } from './typer';

export const BAAND = 9;
const TAU = Math.PI * 2;
const STEG = TAU / BAAND;

/** Delt, lokal tilstand: introen ved første visning (tid, ikke scroll). */
export interface Felles { intro: number; o: Oppsett }

export interface Tilstand {
  readonly id: string;
  /** Hvilken lokal hvile u som vises i stillbildet (redusert bevegelse) */
  readonly stillU: number;
  /** Minste halve hvilelengde, i viewporthøyder */
  readonly hvile: number;
  bygg(r: Rect, n: number): void;
  /** inn = ankomst 0..1 mens forrige stasjon morpher hit (1 = framme) */
  form(j: number, u: number, inn: number, tid: number, ut: Contour): void;
  stil(j: number, u: number, inn: number, s: Stil): void;
}

/** Kjede: forelder for hvert bånd (b0 er opphavet), dybde og side for forgrening. */
export const dybde = (j: number): number => Math.ceil(j / 2);
export const side = (j: number): number => (j === 0 ? 0 : j % 2 === 1 ? 1 : -1);
export const forelder = (j: number): number | null => (j === 0 ? null : j <= 2 ? 0 : j - 2);

function nullstill(s: Stil): Stil {
  return Object.assign(s, tomStil());
}

/** Fargekoordinater i paletten: 0 safran, .17 oransje, .33 korall, .5 magenta, .67 fiolett, .83 kobolt, 1 turkis */
export const ORANSJE = 0.17;

// ---------------------------------------------------------------------------
// 01 og 06: Portalen. Ni konsentriske buer på samme terskel.
// ---------------------------------------------------------------------------
export class Portal implements Tilstand {
  readonly stillU = 0.5;
  readonly hvile = 0.14;
  private f!: Bue;
  private buer: Contour[] = [];
  private punkt!: Contour;
  private strek!: Contour;
  private tmp!: Contour;
  constructor(readonly id: string, private g: Felles, private start: boolean) {}

  bygg(r: Rect, n: number): void {
    this.f = tilpassBue(r, 0.96);
    const f = this.f;
    this.buer = [];
    for (let j = 0; j < BAAND; j++) this.buer.push(bue(f, f.R * (1 - 0.094 * j), n));
    this.punkt = linje(f.cx - 0.5, f.yb, f.cx + 0.5, f.yb, n);
    this.strek = linje(f.cx - f.R, f.yb, f.cx + f.R, f.yb, n);
    this.tmp = makeContour(n);
  }

  /** Introens tidsforløp per bånd: punkt → strek → portal → forgrening utover. */
  private vekst(j: number): number {
    return smooth(0.42 + 0.045 * j, 0.7 + 0.035 * j, this.g.intro);
  }

  form(j: number, _u: number, _inn: number, _tid: number, ut: Contour): void {
    const I = this.start ? this.g.intro : 1;
    if (I >= 1) return kopierInn(this.buer[j], ut);
    if (j === 0) {
      const a = outCubic(smooth(0, 0.2, I));
      const b = backOut(1.2)(smooth(0.16, 0.5, I));
      blandInn(this.punkt, this.strek, a, this.tmp);
      blandInn(this.tmp, this.buer[0], b, ut);
      return;
    }
    blandInn(this.buer[0], this.buer[j], outCubic(this.vekst(j)), ut);
  }

  stil(j: number, _u: number, _inn: number, s: Stil): void {
    const e = this.g.o.enhet;
    nullstill(s);
    const k = j / 8;
    s.bredde = lerp(15, 3.2, Math.pow(k, 0.8)) * e;
    s.c0 = 0.2 - 0.03 * k; s.c1 = 0.15 - 0.13 * k; s.dl = 0.04 * k;
    s.idle = 1.4 * e; s.avsmal = 1; s.myk = 0.8;
    if (this.start && this.g.intro < 1) {
      const I = this.g.intro;
      if (j === 0) s.bredde *= lerp(1.6, 1, smooth(0.1, 0.5, I));
      else s.vekt = smooth(0, 0.25, this.vekst(j));
    }
  }
}

// ---------------------------------------------------------------------------
// 02a: Forgrening. Portalen folder seg til et kronblad som forgrener seg i ni.
// ---------------------------------------------------------------------------
export class Blomst implements Tilstand {
  readonly id = 'blomst';
  readonly stillU = 0.6;
  readonly hvile = 0.12;
  private smal!: Contour;
  private full!: Contour;
  private px = 0;
  private py = 0;
  constructor(private g: Felles) {}

  bygg(r: Rect, n: number): void {
    this.px = r.x + r.w / 2;
    this.py = r.y + r.h / 2;
    const len = Math.min(r.w, r.h) * 0.49;
    this.smal = kronblad(len * 0.92, len * 0.14, n);
    this.full = kronblad(len, len * 0.3, n);
  }

  /** Hvert barn starter på forelderens bane og roteres ut fra den, i en kjede. */
  private trinn(m: number, inn: number): number {
    return clamp01((inn * 1.5 - 0.16 * (m - 1)) / 0.7);
  }

  form(j: number, u: number, inn: number, _tid: number, ut: Contour): void {
    const vifte = backOut(1.5);
    let th = 0;
    for (let m = 1; m <= dybde(j); m++) th += STEG * vifte(this.trinn(m, inn));
    th = side(j) * th + 0.3 * u - 0.15;
    const o = smooth(0.25, 1, inn);
    const sk = 1 - 0.05 * u;
    const cs = Math.cos(th) * sk;
    const sn = Math.sin(th) * sk;
    const a = this.smal.pts;
    const b = this.full.pts;
    for (let k = 0; k < ut.n; k++) {
      const x = a[k * 2] + (b[k * 2] - a[k * 2]) * o;
      const y = a[k * 2 + 1] + (b[k * 2 + 1] - a[k * 2 + 1]) * o;
      ut.pts[k * 2] = this.px + x * cs - y * sn;
      ut.pts[k * 2 + 1] = this.py + x * sn + y * cs;
    }
    ut.corner.fill(0);
  }

  stil(j: number, u: number, inn: number, s: Stil): void {
    const e = this.g.o.enhet;
    nullstill(s);
    const o = smooth(0.25, 1, inn);
    const c = ORANSJE + side(j) * dybde(j) * 0.05 * smooth(0.4, 1, inn) + 0.04 * u;
    s.bredde = lerp(8.5, 5.5, o) * e;
    s.fyll = 0.08 * o;
    s.c0 = c + 0.035; s.c1 = c - 0.035;
    s.vekt = j === 0 ? 1 : smooth(0.01, 0.25, this.trinn(dybde(j), inn));
    s.idle = 2.2 * e * o; s.avsmal = 1; s.myk = 1;
  }
}

// ---------------------------------------------------------------------------
// 02b: Fletten. Elastiske bånd kant i kant, fargeeksplosjon og vridning.
// ---------------------------------------------------------------------------
export class Flette implements Tilstand {
  readonly id = 'flette';
  readonly stillU = 0.5;
  readonly hvile = 0.12;
  private r!: Rect;
  constructor(private g: Felles) {}

  bygg(r: Rect): void {
    this.r = r;
  }

  private skala(): number {
    return Math.min(1, Math.max(0.45, (this.g.o.w * 1.2) / (this.r.h * 3.2)));
  }

  form(j: number, u: number, inn: number, tid: number, ut: Contour): void {
    const W = this.g.o.w;
    const r = this.r;
    const yc = r.y + r.h / 2;
    const amp = r.h * 0.42;
    const x0 = -0.08 * W;
    const x1 = 1.08 * W;
    const tilt = -0.04 * W;
    const f = this.skala() * (1.08 + 0.1 * ((((j * 4) % 9) - 4) / 4));
    const ph = j * STEG * 2 + TAU * (0.55 * u - 0.6 * (1 - inn)) + 0.35 * Math.sin(tid * 0.33);
    const off = ((j - 4) / 4) * amp * 0.2;
    for (let k = 0; k < ut.n; k++) {
      const s = k / (ut.n - 1);
      const sp = Math.sin(Math.PI * s);
      const env = 0.3 + 0.7 * sp * sp;
      ut.pts[k * 2] = x0 + (x1 - x0) * s;
      ut.pts[k * 2 + 1] = yc + tilt * (s - 0.5) + env * (amp * Math.sin(TAU * f * s + ph) + off);
    }
    ut.corner.fill(0);
  }

  stil(j: number, _u: number, inn: number, s: Stil): void {
    const e = this.g.o.enhet;
    nullstill(s);
    s.bredde = 17 * e;
    s.c0 = s.c1 = 0.28 + 0.5 * (((j * 5) % 9) / 8);
    s.boelge = 0.38;
    s.vri = smooth(0.2, 0.9, inn);
    s.tk = 5.2 * this.skala();
    s.ga = 0; s.idle = 4 * e; s.idleK = 3; s.myk = 1;
  }
}

// ---------------------------------------------------------------------------
// 03: Rom. Fire rammer rundt fagene, hver med en bakvegg som gir dybde, og en grunnlinje.
// ---------------------------------------------------------------------------
const FAG_FARGE = [0.03, 0.36, 0.64, 0.9];

export class Rom implements Tilstand {
  readonly id = 'rom';
  readonly stillU = 0.5;
  readonly hvile = 0.12;
  private c: Contour[] = [];
  private bak: Contour[] = [];
  hover = [0, 0, 0, 0];
  constructor(private g: Felles) {}

  bygg(r: Rect, n: number): void {
    const e = this.g.o.enhet;
    const A = this.g.o.a;
    this.c = [];
    this.bak = [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < 4; k++) {
      const f = A['fag' + k] ?? { x: r.x + (k * r.w) / 4, y: r.y, w: r.w / 4.4, h: r.h };
      x0 = Math.min(x0, f.x); y0 = Math.min(y0, f.y); x1 = Math.max(x1, f.x + f.w); y1 = Math.max(y1, f.y + f.h);
      this.c[k] = rektangel(f, n);
      // Indre rammer holder seg i kortets polstring, så linjene aldri krysser teksten.
      const d = 10 * e;
      this.c[k + 4] = rektangel({ x: f.x + d + 4 * e, y: f.y + d - 4 * e, w: f.w - 2 * d, h: f.h - 2 * d }, n);
      const b = 16 * e;
      this.bak[k] = rektangel({ x: f.x + b + 8 * e, y: f.y + b - 8 * e, w: f.w - 2 * b, h: f.h - 2 * b }, n);
    }
    const g = 16 * e;
    this.c[8] = x1 - x0 >= y1 - y0
      ? linje(x0 - g * 2, y1 + g, x1 + g * 2, y1 + g, n)
      : linje(x0 - g, y0 - g, x0 - g, y1 + g, n);
  }

  form(j: number, _u: number, _inn: number, _tid: number, ut: Contour): void {
    if (j >= 4 && j < 8) {
      const h = this.hover[j - 4];
      if (h > 0.002) return blandInn(this.c[j], this.bak[j - 4], h, ut);
    }
    kopierInn(this.c[j], ut);
  }

  stil(j: number, u: number, _inn: number, s: Stil): void {
    const e = this.g.o.enhet;
    nullstill(s);
    s.ramme = 1; s.myk = 0.3;
    if (j === 8) {
      s.bredde = 2 * e; s.c0 = ORANSJE; s.c1 = 0.36; s.ga = 0; s.idle = 0.6 * e; s.avsmal = 1;
      return;
    }
    const k = j % 4;
    s.bredde = (j < 4 ? 2.4 : 1.15) * e;
    s.c0 = FAG_FARGE[k] + 0.03 * u; s.c1 = FAG_FARGE[k] - 0.03;
    s.dl = j < 4 ? 0 : 0.05;
  }
}

// ---------------------------------------------------------------------------
// 04a: CityForge. Gater blir kvartaler, kvartaler blir en by av moduler.
// ---------------------------------------------------------------------------
const TAARN = [
  // x, y, bredde, dybde, høyde. Sortert bakfra og frem, så de nære tegnes sist.
  [0.05, 0.05, 1.1, 1.1, 2.5],
  [1.95, 0.1, 1.0, 0.5, 1.4],
  [0.1, 1.95, 0.5, 1.0, 1.75],
  [1.95, 0.75, 1.0, 0.4, 0.8],
  [0.75, 1.95, 0.4, 1.0, 0.6],
  [2.0, 2.0, 0.85, 0.85, 0.9],
];
const TAARN_FYLL = [0.2, 0.16, 0.22, 0.12, 0.14, 0.3];

export class By implements Tilstand {
  readonly id = 'by';
  readonly stillU = 1;
  readonly hvile = 0.2;
  private t!: ReturnType<typeof tilpass>;
  private n = 0;
  constructor(private g: Felles) {}

  bygg(r: Rect, n: number): void {
    this.n = n;
    const alle: number[][] = [];
    for (const [x, y, a, b, h] of TAARN) alle.push(...boks(x, y, a, b, h + 0.3));
    alle.push(iso(-0.4, -0.4, 0), iso(3.4, 3.4, 0), iso(3.4, -0.4, 0), iso(-0.4, 3.4, 0));
    this.t = tilpass(alle, r, 0.94);
  }

  /** Bånd 0 er grunnflaten, 1–2 er gatene, 3–8 er modulene. */
  form(j: number, u: number, inn: number, _tid: number, ut: Contour): void {
    const t = this.t;
    if (j === 0) {
      const g = polygon([iso(-0.35, -0.35, 0), iso(3.35, -0.35, 0), iso(3.35, 3.35, 0), iso(-0.35, 3.35, 0)], t, this.n);
      return kopierInn(g, ut);
    }
    if (j <= 2) {
      const a = j === 1 ? iso(-0.35, 1.5, 0) : iso(1.5, -0.35, 0);
      const b = j === 1 ? iso(3.35, 1.5, 0) : iso(1.5, 3.35, 0);
      return kopierInn(linje(t.ox + a[0] * t.s, t.oy + a[1] * t.s, t.ox + b[0] * t.s, t.oy + b[1] * t.s, this.n), ut);
    }
    const k = j - 3;
    const [x, y, a, b, h] = TAARN[k];
    // Modulene reiser seg etter at gatene er på plass; den nærmeste svever over plassen sin
    // og settes ned mens du leser.
    const reis = 0.1 + 0.9 * outCubic(clamp01((inn - 0.25 - 0.07 * k) / 0.55));
    const loft = k === 5 ? 1.1 * (1 - smooth(0.05, 0.62, u)) : 0;
    const v = kasse(x, y, a, b, h * reis).map((p) => [p[0], p[1] - loft]);
    kopierInn(polygon(v, t, this.n), ut);
  }

  stil(j: number, u: number, _inn: number, s: Stil): void {
    const e = this.g.o.enhet;
    nullstill(s);
    s.myk = 0.4;
    if (j === 0) { s.bredde = 1.2 * e; s.c0 = 0.05; s.c1 = 0.12; s.fyll = 0.1; return; }
    if (j <= 2) { s.bredde = 3.6 * e; s.c0 = ORANSJE; s.c1 = 0.08; s.ga = 0.5; s.idle = 0.5 * e; s.avsmal = 1; return; }
    const k = j - 3;
    s.bredde = 1.9 * e;
    s.c0 = 0.02 + 0.035 * k; s.c1 = 0.14 + 0.025 * k;
    s.fyll = TAARN_FYLL[k] * (k === 5 ? 0.7 + 0.3 * u : 1);
    s.dekk = 1;
  }
}

// ---------------------------------------------------------------------------
// 04b: PolyForge. En organisk form deles i ni sektorer; buene rettes ut til fasetter.
// ---------------------------------------------------------------------------
const VINKEL_SKJEVHET = [0.0, 0.11, -0.07, 0.05, -0.1, 0.08, -0.04, 0.1, -0.06];

export class Poly implements Tilstand {
  readonly id = 'poly';
  readonly stillU = 1;
  readonly hvile = 0.2;
  private cx = 0;
  private cy = 0;
  private R = 0;
  constructor(private g: Felles) {}

  bygg(r: Rect): void {
    this.cx = r.x + r.w / 2;
    this.cy = r.y + r.h / 2;
    this.R = Math.min(r.w, r.h) * 0.4;
  }

  private rho(th: number): number {
    return this.R * (1 + 0.13 * Math.sin(3 * th + 0.4) + 0.07 * Math.sin(5 * th + 1.3) + 0.04 * Math.sin(7 * th));
  }
  private vinkel(k: number): number {
    const kk = ((k % BAAND) + BAAND) % BAAND;
    return -Math.PI / 2 + (k + VINKEL_SKJEVHET[kk]) * STEG;
  }

  /** Fasetteringsgrad: organisk (0) til fasetter (1), styrt av lokal scroll. */
  private fas(u: number): number {
    return smooth(0.04, 0.62, u);
  }

  form(j: number, u: number, _inn: number, _tid: number, ut: Contour): void {
    const n = ut.n;
    const f = this.fas(u);
    const px = this.cx - this.R * 0.12;
    const py = this.cy - this.R * 0.1;
    const a0 = this.vinkel(j);
    const a1 = this.vinkel(j + 1);
    const ax = this.cx + Math.cos(a0) * this.rho(a0);
    const ay = this.cy + Math.sin(a0) * this.rho(a0);
    const bx = this.cx + Math.cos(a1) * this.rho(a1);
    const by = this.cy + Math.sin(a1) * this.rho(a1);
    const m1 = Math.round(n * 0.22);
    const m2 = n - 1 - 2 * m1;
    let k = 0;
    // senter → hjørne
    for (let q = 0; q < m1; q++, k++) {
      const s = q / m1;
      ut.pts[k * 2] = px + (ax - px) * s; ut.pts[k * 2 + 1] = py + (ay - py) * s; ut.corner[k] = q === 0 ? f : 0;
    }
    // bue (organisk) eller korde (fasett)
    for (let q = 0; q < m2; q++, k++) {
      const s = q / m2;
      const th = a0 + (a1 - a0) * s;
      const ox = this.cx + Math.cos(th) * this.rho(th);
      const oy = this.cy + Math.sin(th) * this.rho(th);
      ut.pts[k * 2] = ox + (ax + (bx - ax) * s - ox) * f;
      ut.pts[k * 2 + 1] = oy + (ay + (by - ay) * s - oy) * f;
      ut.corner[k] = q === 0 ? f : 0;
    }
    // hjørne → senter
    for (let q = 0; q <= m1; q++, k++) {
      const s = q / m1;
      ut.pts[k * 2] = bx + (px - bx) * s; ut.pts[k * 2 + 1] = by + (py - by) * s; ut.corner[k] = q === 0 ? f : 0;
    }
  }

  stil(j: number, u: number, _inn: number, s: Stil): void {
    const e = this.g.o.enhet;
    nullstill(s);
    const f = this.fas(u);
    const mid = (this.vinkel(j) + this.vinkel(j + 1)) / 2;
    const lys = 0.5 + 0.5 * Math.cos(mid - -2.3);
    s.bredde = lerp(2.6, 1.3, f) * e;
    s.c0 = 0.4 + 0.14 * lys; s.c1 = 0.5 - 0.08 * lys; s.dl = 0.06 * lys * f;
    s.fyll = 0.05 + (0.06 + 0.26 * lys) * f;
    s.myk = 0.5; s.idle = 1.2 * e * (1 - f);
  }
}

// ---------------------------------------------------------------------------
// 04c: Mapster. En plantegning løfter seg til tre etasjer i isometri.
// ---------------------------------------------------------------------------
const PLAN = [
  [[0, 0], [1.6, 0], [1.6, 0.62], [1.05, 0.62], [1.05, 1.1], [0, 1.1]],
  [[0.12, 0.12], [0.72, 0.12], [0.72, 0.6], [0.12, 0.6]],
  [[0.84, 0.12], [1.48, 0.12], [1.48, 0.5], [0.84, 0.5]],
];

export class Kart implements Tilstand {
  readonly id = 'kart';
  readonly stillU = 1;
  readonly hvile = 0.2;
  private topp!: ReturnType<typeof tilpass>;
  private isoT!: ReturnType<typeof tilpass>;
  private n = 0;
  private tmp!: Contour;
  private tmp2!: Contour;
  constructor(private g: Felles) {}

  private topPkt(x: number, y: number): number[] {
    return [x - 0.8, y - 0.55];
  }
  private isoPkt(x: number, y: number, etasje: number): number[] {
    return iso(x * 1.25, y * 1.25, etasje * 0.62);
  }

  bygg(r: Rect, n: number): void {
    this.n = n;
    this.tmp = makeContour(n);
    this.tmp2 = makeContour(n);
    const alleT: number[][] = [];
    const alleI: number[][] = [];
    for (const p of PLAN) for (const [x, y] of p) {
      alleT.push(this.topPkt(x, y));
      for (let e = 0; e < 3; e++) alleI.push(this.isoPkt(x, y, e));
    }
    this.topp = tilpass(alleT, r, 0.8);
    this.isoT = tilpass(alleI, r, 0.9);
  }

  /** Løft: 0 = plantegning sett ovenfra, 1 = etasjer i isometri. */
  private loft(u: number): number {
    return smooth(0.04, 0.62, u);
  }

  form(j: number, u: number, _inn: number, _tid: number, ut: Contour): void {
    const etasje = Math.floor(j / 3);
    const p = PLAN[j % 3];
    const a = polygon(p.map(([x, y]) => this.topPkt(x, y)), this.topp, this.n);
    const b = polygon(p.map(([x, y]) => this.isoPkt(x, y, etasje)), this.isoT, this.n);
    kopierInn(a, this.tmp);
    kopierInn(b, this.tmp2);
    blandInn(this.tmp, this.tmp2, outCubic(clamp01(this.loft(u) * 1.15 - etasje * 0.075)), ut);
  }

  stil(j: number, u: number, _inn: number, s: Stil): void {
    const e = this.g.o.enhet;
    nullstill(s);
    const etasje = Math.floor(j / 3);
    const vegg = j % 3 === 0;
    s.bredde = (vegg ? 2.4 : 1.2) * e;
    s.c0 = 0.76 + etasje * 0.08; s.c1 = 0.86 + etasje * 0.06;
    s.fyll = vegg ? 0.08 + 0.06 * etasje * this.loft(u) : 0.05;
    s.dekk = vegg ? 0.75 * this.loft(u) : 0;
    s.myk = 0.4;
  }
}

// ---------------------------------------------------------------------------
// 04d: PatternForge. Én modul (en liten portal) blir et mønster med noen få regler.
// ---------------------------------------------------------------------------
export class Monster implements Tilstand {
  readonly id = 'monster';
  readonly stillU = 1;
  readonly hvile = 0.2;
  private cx = 0;
  private cy = 0;
  private s = 0;
  private modul!: Contour;
  constructor(private g: Felles) {}

  bygg(r: Rect, n: number): void {
    this.cx = r.x + r.w / 2;
    this.cy = r.y + r.h / 2;
    this.s = Math.min(r.w / 2.6, r.h / 3.1);
    this.modul = doer(0, 0, this.s, n);
  }

  private spre(u: number): number {
    return smooth(0.02, 0.6, u);
  }

  form(j: number, u: number, _inn: number, _tid: number, ut: Contour): void {
    const ix = j % 3;
    const iy = Math.floor(j / 3);
    const a = this.spre(u);
    const ea = outCubic(clamp01(a * 1.25 - (Math.abs(ix - 1) + Math.abs(iy - 1)) * 0.1));
    // Regelen: annenhver modul snus, så buene griper inn i hverandre som et mønster.
    const snu = (ix + iy) % 2 === 1;
    const rot = (snu ? Math.PI : 0) * ea;
    const x = this.cx + (ix - 1) * this.s * 0.74 * ea;
    const y = this.cy + (iy - 1) * this.s * 0.9 * ea + (snu ? -this.s * 0.04 : 0) * ea;
    const sk = lerp(1.5, 1, ea);
    const cs = Math.cos(rot) * sk;
    const sn = Math.sin(rot) * sk;
    const m = this.modul.pts;
    for (let k = 0; k < ut.n; k++) {
      ut.pts[k * 2] = x + m[k * 2] * cs - m[k * 2 + 1] * sn;
      ut.pts[k * 2 + 1] = y + m[k * 2] * sn + m[k * 2 + 1] * cs;
    }
    ut.corner.set(this.modul.corner);
  }

  stil(j: number, u: number, _inn: number, s: Stil): void {
    const e = this.g.o.enhet;
    nullstill(s);
    const ix = j % 3;
    const iy = Math.floor(j / 3);
    const a = this.spre(u);
    const snu = (ix + iy) % 2 === 1;
    const c = j === 4 ? ORANSJE : snu ? 0.62 + 0.05 * ix : 0.86 + 0.04 * iy;
    s.bredde = lerp(3.4, 2.4, a) * e;
    s.c0 = lerp(ORANSJE, c, a); s.c1 = lerp(ORANSJE, c, a) - 0.06;
    s.fyll = (snu ? 0.2 : 0.12) * a + 0.06;
    s.myk = 0.4;
  }
}

// ---------------------------------------------------------------------------
// 05: Samarbeid. Ni baner fra hvert sitt sted samles til én struktur.
// ---------------------------------------------------------------------------
const START_REKKE = [4, 0, 8, 2, 6, 1, 7, 3, 5];

export class Samling implements Tilstand {
  readonly id = 'samling';
  readonly stillU = 1;
  readonly hvile = 0.14;
  private r!: Rect;
  private liggende = true;
  constructor(private g: Felles) {}

  bygg(r: Rect): void {
    this.r = r;
    this.liggende = r.w >= r.h * 1.1;
  }

  /** Samlepunktet flytter seg bakover langs banen mens du leser. */
  private samlet(u: number, inn: number): number {
    return lerp(0.9, 0.5, smooth(0, 1, u)) + 0.08 * (1 - inn);
  }

  form(j: number, u: number, inn: number, tid: number, ut: Contour): void {
    const r = this.r;
    const e = this.g.o.enhet;
    const L = this.liggende;
    const len = L ? r.w : r.h;
    const tvers = L ? r.h : r.w;
    const sig = START_REKKE[j] / 8;
    const fra = tvers * (0.06 + 0.88 * sig);
    const til = tvers * 0.5 + (j - 4) * 3.4 * e;
    const xc = this.samlet(u, inn);
    for (let k = 0; k < ut.n; k++) {
      const s = k / (ut.n - 1);
      const m = smooth(0, xc, s);
      const vugg = (1 - m) * tvers * 0.07 * Math.sin(s * 9 + j * 1.7 + tid * 0.4);
      const tau = m * 2.2 * e * Math.sin(s * len * 0.045 + j * 0.7);
      const q = fra + (til - fra) * m + vugg + tau;
      const along = (L ? r.x : r.y) + len * (s * 1.06 - 0.03);
      ut.pts[k * 2] = L ? along : r.x + q;
      ut.pts[k * 2 + 1] = L ? r.y + q : along;
    }
    ut.corner.fill(0);
  }

  stil(j: number, _u: number, _inn: number, s: Stil): void {
    const e = this.g.o.enhet;
    nullstill(s);
    s.bredde = (j === 4 ? 4.2 : 2.6) * e;
    s.c0 = [0.05, 0.33, 0.5, 0.66, ORANSJE, 0.83, 0.95, 0.42, 0.75][j];
    s.c1 = ORANSJE;
    s.ga = this.liggende ? 0 : Math.PI / 2;
    s.avsmal = 0.6; s.myk = 0.7; s.idle = 0.8 * e;
  }
}
