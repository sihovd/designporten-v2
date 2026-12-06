import { Contour, makeContour } from '../geometri/kontur';
import { alignClosed, alignOpen, isClosed } from '../geometri/samsvar';
import { computeNormals } from '../geometri/baand';
import { Palette, paletteCss } from '../farge/oklch';
import { anticipate, backOut, clamp01, inOutCubic, inOutQuint, smooth, spring } from './easing';
import {
  BAAND, Blomst, By, Felles, Flette, Kart, Monster, Poly, Portal, Rom, Samling, Tilstand, dybde, forelder,
} from './tilstander';
import { BaandBilde, Bilde, Kvalitet, Oppsett, Posisjon, Rect, STIL_NOKLER, Stil, tomStil } from './typer';

export const STOPP = 6;
const TAU = Math.PI * 2;

/** Kjente stasjoner. Rekkefølgen på siden bestemmes av dokumentet (data-stasjon). */
export const STASJONER: Record<string, { kapittel: string; navn: string; lag: (g: Felles) => Tilstand }> = {
  'portal-start': { kapittel: 'studio', navn: 'Portal', lag: (g) => new Portal('portal-start', g, true) },
  blomst: { kapittel: 'muligheter', navn: 'Forgrening', lag: (g) => new Blomst(g) },
  flette: { kapittel: 'muligheter', navn: 'Flette', lag: (g) => new Flette(g) },
  rom: { kapittel: 'kompetanse', navn: 'Rom', lag: (g) => new Rom(g) },
  by: { kapittel: 'prosjekter', navn: 'CityForge', lag: (g) => new By(g) },
  poly: { kapittel: 'prosjekter', navn: 'PolyForge', lag: (g) => new Poly(g) },
  kart: { kapittel: 'prosjekter', navn: 'Mapster', lag: (g) => new Kart(g) },
  monster: { kapittel: 'prosjekter', navn: 'PatternForge', lag: (g) => new Monster(g) },
  samling: { kapittel: 'samarbeid', navn: 'Samling', lag: (g) => new Samling(g) },
  'portal-slutt': { kapittel: 'kontakt', navn: 'Portal', lag: (g) => new Portal('portal-slutt', g, false) },
};

export interface StasjonInn { id: string; rect: Rect }

interface Overgang {
  navn: string;
  ease: (t: number) => number;
  /** Forsinkelse per bånd 0..1, og hvor stor del av overgangen den får */
  forsinkelse: (j: number) => number;
  spredning: number;
  /** Linjene vrir seg som bånd mens de skifter form */
  snurr: number;
}

const flytBack = backOut(0.9);
const flyt = (t: number): number => flytBack(t * t * (3 - 2 * t));

/** Overganger mellom stasjonspar. Ukjente par får standardovergangen. */
const OVERGANGER: Record<string, Overgang> = {
  'portal-start>blomst': { navn: 'portal → kronblad → forgrening', ease: inOutCubic, forsinkelse: (j) => dybde(j) / 4, spredning: 0.2, snurr: 0.5 },
  'blomst>flette': { navn: 'eksplosjon → flette', ease: spring, forsinkelse: (j) => dybde(j) / 4, spredning: 0.28, snurr: 0 },
  'flette>rom': { navn: 'flette → rammer og rom', ease: flyt, forsinkelse: (j) => ((j % 4) * 2 + (j >= 4 ? 1 : 0)) / 8, spredning: 0.34, snurr: 0 },
  'rom>by': { navn: 'rammer → gater og kvartaler', ease: anticipate(1.1), forsinkelse: (j) => j / 8, spredning: 0.3, snurr: 1 },
  'by>poly': { navn: 'by → organisk form', ease: inOutQuint, forsinkelse: (j) => j / 8, spredning: 0.3, snurr: 0.8 },
  'poly>kart': { navn: 'fasetter → plantegning', ease: inOutCubic, forsinkelse: (j) => (j % 3) / 3, spredning: 0.25, snurr: 0.7 },
  'kart>monster': { navn: 'etasjer → modul', ease: anticipate(0.9), forsinkelse: (j) => j / 8, spredning: 0.3, snurr: 0.9 },
  'monster>samling': { navn: 'mønster → baner', ease: spring, forsinkelse: (j) => j / 8, spredning: 0.3, snurr: 0.4 },
  'samling>portal-slutt': { navn: 'baner → portal', ease: backOut(1.25), forsinkelse: (j) => j / 8, spredning: 0.38, snurr: 0.7 },
};
const STANDARD: Overgang = { navn: 'morph', ease: inOutCubic, forsinkelse: (j) => j / 8, spredning: 0.3, snurr: 0.6 };

interface Justering { rev: boolean; shift: number }

/**
 * Hovedgeometrien = evaluate(posisjon, tid). Posisjonen kommer fra native scroll og målte
 * ankre, så samme scrollposisjon og layout gir alltid samme form. Idle, peker og hover
 * legges på etterpå og kan slås av.
 */
export class Motor {
  readonly n: number;
  readonly g: Felles;
  readonly stasjoner: Tilstand[];
  private overganger: Overgang[] = [];
  idleGain = 1;
  palette: Palette;
  /** Lokal respons, ikke del av hovedtilstanden (dokumentkoordinater). */
  peker = { x: 0, y: 0, vx: 0, vy: 0, gain: 0 };
  dt = 1 / 60;
  private off: Float32Array[] = [];
  private vel: Float32Array[] = [];
  private energi: number[] = [];
  private just: Justering[][] = [];
  private a: Contour;
  private b: Contour;
  private b2: Contour;
  private sA = tomStil();
  private sB = tomStil();
  private st = tomStil();
  private nx: Float32Array;
  private ny: Float32Array;
  private mi: Float32Array;
  private bilde: Bilde;
  private snurrFase = 0;
  private hashBuf: Float32Array;

  constructor(o: Oppsett, inn: StasjonInn[], private q: Kvalitet, palette: Palette, intro = 1) {
    this.n = q.punkter;
    this.palette = palette;
    this.g = { intro: 1, o };
    const n = this.n;
    this.a = makeContour(n);
    this.b = makeContour(n);
    this.b2 = makeContour(n);
    this.nx = new Float32Array(n);
    this.ny = new Float32Array(n);
    this.mi = new Float32Array(n);
    this.hashBuf = new Float32Array(n * 2);
    this.stasjoner = inn.map((s) => (STASJONER[s.id] ?? STASJONER.flette).lag(this.g));
    this.stasjoner.forEach((s, i) => s.bygg(inn[i].rect, n));
    for (let i = 0; i < inn.length - 1; i++) this.overganger.push(OVERGANGER[`${inn[i].id}>${inn[i + 1].id}`] ?? STANDARD);
    const bands: BaandBilde[] = [];
    for (let j = 0; j < BAAND; j++) {
      this.off.push(new Float32Array(n * 2));
      this.vel.push(new Float32Array(n * 2));
      this.energi.push(0);
      const p = forelder(j);
      bands.push({
        id: `b${j}`, forelder: p === null ? null : `b${p}`, n,
        pts: new Float32Array(n * 2), corner: new Float32Array(n), half: new Float32Array(n),
        vekt: 1, fyll: 0, dekk: 0, stopp: new Array(STOPP).fill('#000'),
        gx1: 0, gy1: 0, gx2: 1, gy2: 0, ekko: new Float32Array(n * 2), ekkoAlfa: 0,
      });
    }
    this.bilde = { stasjon: '', overgang: '', bands };
    this.beregnSamsvar();
    this.g.intro = intro;
  }

  get rom(): Rom | null {
    return (this.stasjoner.find((s) => s instanceof Rom) as Rom | undefined) ?? null;
  }

  /**
   * Korrespondanse, beregnet én gang per layout: hver stasjons form tilpasses forrige
   * stasjons sluttform. Lukket mot lukket: omløpsretning og sirkulær forskyvning.
   * Ellers: åpen bane i den retningen som gir kortest vei.
   */
  private beregnSamsvar(): void {
    this.just = [];
    for (let i = 0; i < this.stasjoner.length - 1; i++) {
      const A = this.stasjoner[i];
      const B = this.stasjoner[i + 1];
      const rad: Justering[] = [];
      for (let j = 0; j < BAAND; j++) {
        A.form(j, 1, 1, 0, this.a);
        B.form(j, 0, 1, 0, this.b);
        const al = isClosed(this.a) && isClosed(this.b) ? alignClosed(this.b, this.a) : alignOpen(this.b, this.a, false);
        rad.push({ rev: al.reversed, shift: al.shift });
      }
      this.just.push(rad);
    }
  }

  private juster(src: Contour, J: Justering, ut: Contour): void {
    const n = src.n;
    if (!J.rev && J.shift === 0) {
      ut.pts.set(src.pts);
      ut.corner.set(src.corner);
      return;
    }
    const m = n - 1;
    for (let i = 0; i < n; i++) {
      let k = J.shift ? ((i === m ? 0 : i) + J.shift) % m : i;
      if (J.rev) k = m - k;
      ut.pts[i * 2] = src.pts[k * 2];
      ut.pts[i * 2 + 1] = src.pts[k * 2 + 1];
      ut.corner[i] = src.corner[k];
    }
  }

  /** Hovedgeometri for ett bånd. */
  private form(j: number, pos: Posisjon, tid: number, pts: Float32Array, corner: Float32Array | null, st: Stil | null): string {
    const last = this.stasjoner.length - 1;
    const i = Math.min(pos.i, last);
    const S = this.stasjoner[i];
    if (pos.t <= 0 || i === last) {
      S.form(j, pos.u, 1, tid, this.a);
      pts.set(this.a.pts);
      if (corner) corner.set(this.a.corner);
      if (st) S.stil(j, pos.u, 1, st);
      return S.id;
    }
    const N = this.stasjoner[i + 1];
    const ov = this.overganger[i];
    const tj = clamp01((pos.t - Math.min(1, ov.forsinkelse(j)) * ov.spredning) / (1 - ov.spredning));
    const e = ov.ease(tj);
    const ec = clamp01(e);
    S.form(j, 1, 1, tid, this.a);
    N.form(j, 0, tj, tid, this.b2);
    this.juster(this.b2, this.just[i][j], this.b);
    const a = this.a.pts;
    const b = this.b.pts;
    const n2 = this.n * 2;
    const dA = pos.dA ?? 0;
    const dB = pos.dB ?? 0;
    for (let k = 0; k < n2; k += 2) {
      pts[k] = a[k] + (b[k] - a[k]) * e;
      const ya = a[k + 1] + dA;
      pts[k + 1] = ya + (b[k + 1] + dB - ya) * e;
    }
    if (corner) {
      // Hjørner kommer sent og slipper tidlig, så formen er flytende mens den er underveis.
      const opp = ec * ec * ec * ec;
      const ned = 1 - Math.pow(1 - ec, 4);
      for (let k = 0; k < this.n; k++) {
        const ca = this.a.corner[k];
        const cb = this.b.corner[k];
        corner[k] = ca + (cb - ca) * (cb > ca ? opp : ned);
      }
    }
    if (st) {
      S.stil(j, 1, 1, this.sA);
      N.stil(j, 0, tj, this.sB);
      const es = inOutCubic(tj);
      for (const key of STIL_NOKLER) st[key] = this.sA[key] + (this.sB[key] - this.sA[key]) * es;
      // Bredden slanker seg tidlig og legger på seg sent: lett mens formen er underveis.
      const ew = this.sB.bredde < this.sA.bredde ? 1 - Math.pow(1 - tj, 3) : tj * tj * tj;
      st.bredde = this.sA.bredde + (this.sB.bredde - this.sA.bredde) * ew;
      if (ov.snurr) {
        const bump = Math.sin(Math.PI * tj);
        st.vri = Math.min(1, st.vri + ov.snurr * bump);
        st.bredde += ov.snurr * bump * 8 * this.g.o.enhet;
        if (j === 0) this.snurrFase = tj * Math.PI * 2.5;
      }
    }
    return ov.navn;
  }

  evaluate(pos: Posisjon, tid: number, maal?: Bilde, ekko = true): Bilde {
    const f = maal ?? this.bilde;
    const n = this.n;
    const e_ = this.g.o.enhet;
    const levende = !maal && this.idleGain > 0;
    const gain = this.idleGain;
    const st = this.st;
    this.snurrFase = 0;
    f.stasjon = this.stasjoner[Math.min(pos.i, this.stasjoner.length - 1)].id;
    for (let j = 0; j < BAAND; j++) {
      const band = f.bands[j];
      const navn = this.form(j, pos, tid, band.pts, band.corner, st);
      if (j === 0) f.overgang = navn;
      // Midt i en overgang trer linjene litt tilbake, så teksten de passerer forblir lesbar.
      const midt = pos.t > 0 ? Math.sin(Math.PI * pos.t) : 0;
      band.vekt = st.vekt * (1 - 0.42 * midt * midt);
      const pts = band.pts;
      // Flatefyll forutsetter lukket kontur: tones ut straks endepunktene skilles.
      const gap = Math.hypot(pts[0] - pts[n * 2 - 2], pts[1] - pts[n * 2 - 1]);
      const lukket = 1 - smooth(1.5, 26 * e_, gap);
      band.fyll = st.fyll * lukket;
      band.dekk = st.dekk * lukket;

      // Idle: A·sin(k·s + ω·t + φ·i) langs normalen. Endrer ikke hovedtilstanden.
      const amp = st.idle * gain;
      if (amp > 0.02 && band.vekt > 0.01) {
        computeNormals(pts, n, this.nx, this.ny, this.mi);
        for (let k = 0; k < n; k++) {
          const s = k / (n - 1);
          const env = 1 - st.avsmal * (1 - Math.sin(Math.PI * s));
          const d = amp * env * Math.sin(TAU * st.idleK * s + tid * 0.9 + j * 0.7);
          pts[k * 2] += this.nx[k] * d;
          pts[k * 2 + 1] += this.ny[k] * d;
        }
      }
      if (levende) this.tyngde(j, pts, st.myk * gain);

      // Halvbredde med vridning: fortegnet skifter, kantene krysser, båndet vrenges.
      const hw = st.bredde / 2;
      if (st.vri > 0.001) {
        const ph = j * 0.9 + tid * 0.25 * gain + this.snurrFase;
        for (let k = 0; k < n; k++) {
          const s = k / (n - 1);
          band.half[k] = hw * (1 - st.vri + st.vri * Math.cos(Math.PI * st.tk * s + ph));
        }
      } else band.half.fill(hw);

      // Gradientakse: projiser konturen på retningen ga.
      const dx = Math.cos(st.ga);
      const dy = Math.sin(st.ga);
      let lo = Infinity, hi = -Infinity, mx = 0, my = 0;
      for (let k = 0; k < n; k++) {
        const x = pts[k * 2];
        const y = pts[k * 2 + 1];
        const pr = x * dx + y * dy;
        if (pr < lo) lo = pr;
        if (pr > hi) hi = pr;
        mx += x; my += y;
      }
      mx /= n; my /= n;
      if (hi - lo < 1) hi = lo + 1;
      const mp = mx * dx + my * dy;
      band.gx1 = mx + dx * (lo - mp); band.gy1 = my + dy * (lo - mp);
      band.gx2 = mx + dx * (hi - mp); band.gy2 = my + dy * (hi - mp);

      // Fargestopp langs båndet; fargebølgen er faseforskjøvet per bånd.
      for (let q = 0; q < STOPP; q++) {
        const uu = q / (STOPP - 1);
        const c = st.c0 + (st.c1 - st.c0) * uu + st.boelge * Math.sin(TAU * 0.8 * uu - tid * 0.3 * gain - pos.u * 2 + j * 0.55);
        band.stopp[q] = paletteCss(this.palette, c, st.dl, st.cs);
      }

      // Ekko: samme bånd litt tidligere i overgangen. Synlig bare mens formen faktisk endrer seg.
      band.ekkoAlfa = 0;
      if (ekko && this.q.ekko > 0 && pos.t > 0.04 && band.vekt > 0.05) {
        this.form(j, { ...pos, t: pos.t - 0.045 }, tid, band.ekko, null, null);
        let sum = 0;
        for (let k = 0; k < n; k += 4) sum += Math.abs(band.ekko[k * 2] - pts[k * 2]) + Math.abs(band.ekko[k * 2 + 1] - pts[k * 2 + 1]);
        band.ekkoAlfa = clamp01((sum / (n / 4) - 3 * e_) / (46 * e_)) * 0.55 * band.vekt;
      }
    }
    return f;
  }

  /**
   * Tyngde ved berøring: der pekeren eller fingeren er, slipper linjen taket og blir hengende.
   * Hvert punkt er en dempet fjær koblet til naboene. Lokal respons, aldri del av hashen.
   */
  private tyngde(j: number, pts: Float32Array, myk: number): void {
    const n = this.n;
    const off = this.off[j];
    const vel = this.vel[j];
    const pg = this.peker.gain * myk;
    if (pg <= 0.003 && this.energi[j] <= 0.02) return;
    const lukket = Math.hypot(pts[0] - pts[n * 2 - 2], pts[1] - pts[n * 2 - 1]) < 2;
    const e = this.g.o.enhet;
    const rho = 110 * e;
    const K = 30, C = 1.6, T = 520, G = 3800 * e;
    const steg = 2;
    const h = Math.min(0.034, this.dt) / steg;
    const { x: px, y: py } = this.peker;
    for (let it = 0; it < steg; it++) {
      for (let k = 0; k < n; k++) {
        const kp = k > 0 ? k - 1 : lukket ? n - 2 : k;
        const kn = k < n - 1 ? k + 1 : lukket ? 1 : k;
        const ox = off[k * 2], oy = off[k * 2 + 1];
        let ax = -K * ox - C * vel[k * 2] + T * (off[kp * 2] + off[kn * 2] - 2 * ox);
        let ay = -K * oy - C * vel[k * 2 + 1] + T * (off[kp * 2 + 1] + off[kn * 2 + 1] - 2 * oy);
        if (pg > 0.003) {
          const vx = pts[k * 2] + ox - px;
          const vy = pts[k * 2 + 1] + oy - py;
          const fk = pg * Math.exp(-(vx * vx + vy * vy) / (2 * rho * rho));
          ax += fk * this.peker.vx * 7;
          ay += fk * (G + this.peker.vy * 7);
        }
        vel[k * 2] += ax * h;
        vel[k * 2 + 1] += ay * h;
      }
      if (!lukket) { vel[0] = vel[1] = vel[n * 2 - 2] = vel[n * 2 - 1] = 0; }
      for (let k = 0; k < n * 2; k++) off[k] += vel[k] * h;
      if (lukket) {
        off[n * 2 - 2] = off[0]; off[n * 2 - 1] = off[1];
        vel[n * 2 - 2] = vel[0]; vel[n * 2 - 1] = vel[1];
      }
    }
    let en = 0;
    for (let k = 0; k < n * 2; k += 8) en += Math.abs(off[k]) + Math.abs(vel[k]) * 0.05 + Math.abs(off[k + 1]) + Math.abs(vel[k + 1]) * 0.05;
    this.energi[j] = en;
    if (en <= 0.02) { off.fill(0); vel.fill(0); return; }
    for (let k = 0; k < n * 2; k++) pts[k] += off[k];
  }

  /** Har den lokale fysikken fortsatt bevegelse? */
  aktiv(): boolean {
    return this.peker.gain > 0.003 || this.energi.some((e) => e > 0.02);
  }

  /** Stillbilde av en stasjon (uten idle, peker eller hover). */
  stillbilde(i: number): Bilde {
    const n = this.n;
    const bands: BaandBilde[] = this.bilde.bands.map((b) => ({
      ...b, pts: new Float32Array(n * 2), corner: new Float32Array(n), half: new Float32Array(n),
      stopp: [...b.stopp], ekko: new Float32Array(0), ekkoAlfa: 0,
    }));
    const maal: Bilde = { stasjon: '', overgang: '', bands };
    const behold = { idle: this.idleGain, intro: this.g.intro };
    this.idleGain = 0; this.g.intro = 1;
    this.evaluate({ i, t: 0, u: this.stasjoner[i].stillU }, 0, maal, false);
    this.idleGain = behold.idle; this.g.intro = behold.intro;
    return maal;
  }

  /** Hash av hovedgeometrien alene. Samme posisjon og layout ⇒ samme hash. */
  hash(pos: Posisjon): string {
    const behold = { idle: this.idleGain, intro: this.g.intro };
    this.idleGain = 0; this.g.intro = 1;
    let h = 0x811c9dc5;
    for (let j = 0; j < BAAND; j++) {
      this.form(j, pos, 0, this.hashBuf, null, null);
      for (let k = 0; k < this.n * 2; k++) {
        h ^= Math.round(this.hashBuf[k] * 8) & 0xffff;
        h = Math.imul(h, 0x01000193);
      }
    }
    this.idleGain = behold.idle; this.g.intro = behold.intro;
    return (h >>> 0).toString(16).padStart(8, '0');
  }
}

