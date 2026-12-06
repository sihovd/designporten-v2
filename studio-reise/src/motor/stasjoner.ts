/**
 * Stasjonene på reisen. Hver stasjon legger de samme tolv båndene (b0–b11) ut i en form,
 * målt etter sitt eget anker i HTML-en. Motoren forvandler mellom dem.
 *
 * b0–b8 bærer som regel motivet. b9–b11 er landskapet: brede silkebånd i dybden som
 * følger med gjennom hele siden, og som går inn i motivet der det trengs (rommets vegger,
 * byens gater, flettens bånd).
 */
import { Bane, normaler } from '../geometri/bane';
import { Lch, palett } from '../farge/oklch';
import { glatt, klem01, lerp } from './easing';
import { ANTALL, Form, N, nyForm, Plass, Stasjon } from './typer';

const nx = new Float32Array(N);
const ny = new Float32Array(N);
const gj = new Float32Array(N);
const TAU = Math.PI * 2;
const S = (j: number): number => j / (N - 1);

type Tall = number | ((s: number) => number);
const verdi = (t: Tall, s: number): number => (typeof t === 'number' ? t : t(s));

/** Bånd: bredden står normalt på banen. */
function strek(pts: Float32Array, bredde: Tall): Form {
  const f = nyForm();
  f.c.set(pts);
  normaler(pts, N, nx, ny, gj);
  for (let j = 0; j < N; j++) {
    const w = (verdi(bredde, S(j)) / 2) * Math.min(gj[j], 1.6);
    f.h[j * 2] = nx[j] * w;
    f.h[j * 2 + 1] = ny[j] * w;
  }
  return f;
}

/** Flate: bredden er en oppgitt vektor per punkt (vegg, tak, etasje, fasett). */
function flate(pts: Float32Array, hv: (s: number) => [number, number]): Form {
  const f = nyForm();
  f.c.set(pts);
  for (let j = 0; j < N; j++) {
    const v = hv(S(j));
    f.h[j * 2] = v[0];
    f.h[j * 2 + 1] = v[1];
  }
  f.glans = 0.12;
  f.lev = 0;
  f.skygge = 0;
  return f;
}

/** Flater som ligger kant i kant overlapper en piksel, så bakgrunnen ikke skinner gjennom skjøten. */
function utvid(f: Form, px: number): Form {
  for (let j = 0; j < N; j++) {
    const l = Math.hypot(f.h[j * 2], f.h[j * 2 + 1]);
    if (l > 0.5) {
      f.h[j * 2] *= 1 + px / l;
      f.h[j * 2 + 1] *= 1 + px / l;
    }
  }
  const ende = (a: number, b: number): void => {
    const dx = f.c[a * 2] - f.c[b * 2];
    const dy = f.c[a * 2 + 1] - f.c[b * 2 + 1];
    const l = Math.hypot(dx, dy);
    if (l > 1e-3) {
      f.c[a * 2] += (dx / l) * px;
      f.c[a * 2 + 1] += (dy / l) * px;
    }
  };
  ende(0, 1);
  ende(N - 1, N - 2);
  return f;
}

function kurve(fn: (s: number) => [number, number]): Float32Array {
  const p = new Float32Array(N * 2);
  for (let j = 0; j < N; j++) {
    const v = fn(S(j));
    p[j * 2] = v[0];
    p[j * 2 + 1] = v[1];
  }
  return p;
}

const linje = (x0: number, y0: number, x1: number, y1: number): Float32Array =>
  kurve((s) => [lerp(x0, x1, s), lerp(y0, y1, s)]);

function farg(f: Form, fn: (s: number) => Lch): Form {
  for (let j = 0; j < N; j++) {
    const v = fn(S(j));
    f.lch[j * 3] = v[0];
    f.lch[j * 3 + 1] = v[1];
    f.lch[j * 3 + 2] = v[2];
  }
  return f;
}
const vri = (f: Form, fn: (s: number) => number): Form => {
  for (let j = 0; j < N; j++) f.tw[j] = fn(S(j));
  return f;
};
const dekk = (f: Form, fn: Tall): Form => {
  for (let j = 0; j < N; j++) f.a[j] = verdi(fn, S(j));
  return f;
};
const sett = (f: Form, o: Partial<Pick<Form, 'glans' | 'myk' | 'z' | 'skygge' | 'lev'>>): Form => Object.assign(f, o);

const blandLch = (a: Lch, b: Lch, t: number): Lch => {
  const dh = (((b[2] - a[2]) % 360) + 540) % 360 - 180;
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), a[2] + dh * t];
};

/** Skala for streker: 1 ved 1440 px bredde, mindre på smale skjermer. */
const skala = (p: Plass): number => Math.max(0.5, Math.min(1.15, p.vw / 1440));

/**
 * Landskapet: tre brede silkebånd i dybden. De to bakerste er bleke, uskarpe og krysser hele
 * visningen. Det forreste er mettet og skarpt, og holder seg på motivets side av siden, slik at
 * det aldri legger seg under tekst. `fro` varierer formen per stasjon.
 */
function landskap(p: Plass, fro: number): Form[] {
  const e = skala(p);
  const r = p.r;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const ut: Form[] = [];
  const farger: Lch[][] = [
    [[0.94, 0.05, 305], [0.92, 0.065, 275]],
    [[0.95, 0.07, 78], [0.92, 0.09, 35]],
    [[0.82, 0.155, 68], [0.7, 0.185, 42]],
  ];
  for (let j = 0; j < 2; j++) {
    const ret = (j + fro) % 2 === 0 ? 1 : -1;
    const fase = fro * 1.37 + j * 2.1;
    const amp = p.vh * (0.15 + 0.06 * j);
    const y0 = cy + [-0.3, 0.26][j] * p.vh;
    const pts = kurve((s) => {
      const u = ret > 0 ? s : 1 - s;
      return [lerp(-0.25, 1.25, u) * p.vw, y0 + amp * Math.sin(TAU * (0.5 * u + 0.11 * j) + fase) + (u - 0.5) * p.vh * 0.3 * ret];
    });
    const knip = 0.32 + 0.18 * ((j * 2 + fro) % 3);
    const f = strek(pts, (s) => [230, 170][j] * e * (0.7 + 0.3 * Math.sin(Math.PI * s)));
    vri(f, (s) => Math.PI * glatt(knip - 0.18, knip + 0.18, s) + 0.3 * Math.sin(TAU * s + fase));
    farg(f, (s) => blandLch(farger[j][0], farger[j][1], glatt(0.1, 0.9, s)));
    dekk(f, [0.6, 0.65][j]);
    sett(f, { glans: 0.28, myk: [40, 24][j] * e, z: -30 + j * 10, skygge: 0, lev: 1 });
    ut.push(f);
  }
  // Det forreste båndet: en bue som kommer inn fra kanten nærmest motivet, går bak det og ut igjen.
  const midt = p.vw / 2;
  const side = p.smal || Math.abs(cx - midt) < p.vw * 0.08 ? 0 : cx > midt ? 1 : -1;
  const opp = fro % 2 === 0 ? 1 : -1;
  let pts: Float32Array;
  if (side === 0) {
    const y0 = r.y + r.h * (opp > 0 ? 0.86 : 0.14);
    pts = kurve((s) => [lerp(-0.25, 1.25, s) * p.vw, y0 + p.vh * 0.09 * Math.sin(TAU * 0.6 * s + fro) * opp]);
  } else {
    const kant = side > 0 ? p.vw * 1.2 : -p.vw * 0.2;
    const inn = cx - side * r.w * 0.52;
    const ya = cy - opp * (r.h * 0.3 + p.vh * 0.12);
    const yb = cy + opp * (r.h * 0.42 + p.vh * 0.16);
    pts = new Bane().fra(kant, ya).kubisk(lerp(kant, inn, 0.55), ya - opp * p.vh * 0.1, inn, lerp(ya, yb, 0.2), inn + side * r.w * 0.06, lerp(ya, yb, 0.62), 40)
      .kubisk(inn + side * r.w * 0.16, yb + opp * p.vh * 0.02, lerp(inn, kant, 0.6), yb + opp * p.vh * 0.05, kant, yb - opp * p.vh * 0.06, 40).punkter(N);
  }
  const f = strek(pts, (s) => 104 * e * (0.6 + 0.4 * Math.sin(Math.PI * s)));
  vri(f, (s) => 0.25 + 0.95 * Math.sin(TAU * 0.75 * s + fro));
  farg(f, (s) => blandLch(farger[2][0], farger[2][1], glatt(0.15, 0.85, s)));
  dekk(f, 0.92);
  sett(f, { glans: 1, myk: 1.2, z: -8, skygge: 0.7, lev: 1 });
  ut.push(f);
  return ut;
}

/* ---------- 01 / 06: porten ---------- */

function portal(p: Plass, slutt: boolean): Form[] {
  const r = p.r;
  const cx = r.x + r.w / 2;
  const R = Math.min(r.w * 0.47, r.h * (slutt ? 0.46 : 0.5));
  const innerst = R * 0.3;
  const steg = (R - innerst) / 8;
  const topp = r.y + r.h * (slutt ? 0.05 : 0.07);
  const yc = topp + R;
  const yb = slutt ? r.y + r.h * 0.97 : r.y + r.h + p.vh * 0.42;
  const ut: Form[] = [];
  for (let k = 0; k < 9; k++) {
    const rk = innerst + k * steg;
    const pts = new Bane().fra(cx - rk, yb).til(cx - rk, yc).bue(cx, yc, rk, Math.PI, TAU, 56).til(cx + rk, yb).punkter(N);
    const f = strek(pts, steg * 0.7);
    const ben = (s: number): number => {
      const y = lerp(yb, yc, glatt(0, 0.28, s) * glatt(1, 0.72, s));
      return slutt ? 0 : glatt(r.y + r.h * 0.86, yb, y);
    };
    vri(f, (s) => ben(s) * Math.PI * (1.1 + 0.12 * k) * (s < 0.5 ? 1 : -1));
    farg(f, (s) => palett('oransje', 0.16 + (k / 8) * 0.62 - 0.1 * Math.sin(Math.PI * s), 0.02 * Math.sin(Math.PI * s)));
    dekk(f, (s) => (slutt ? 1 : 1 - glatt(0.35, 1, ben(s))));
    sett(f, { glans: 0.85, myk: 0.8, z: 10 + k, skygge: 0.3, lev: slutt ? 0.12 : 0.3 });
    ut.push(f);
  }
  ut.push(...landskap(p, slutt ? 9 : 0));
  return ut;
}

/* ---------- 02: blomsten (forgreningen) ---------- */

function blomst(p: Plass): Form[] {
  const r = p.r;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const R = Math.min(r.w, r.h) * 0.5;
  const ut: Form[] = [];
  for (let k = 0; k < 9; k++) {
    const v0 = -Math.PI / 2 + (k * TAU) / 9;
    const pts = kurve((s) => {
      const v = v0 + 0.62 * s * s;
      const d = R * (0.04 + 0.96 * s);
      return [cx + Math.cos(v) * d, cy + Math.sin(v) * d];
    });
    const f = strek(pts, (s) => R * 0.46 * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.85));
    vri(f, (s) => -0.75 + 1.25 * s);
    farg(f, (s) => palett('varm', klem01(0.08 + (k / 8) * 0.8 + 0.1 * s), 0.05 * s - 0.02));
    dekk(f, 0.93);
    sett(f, { glans: 1, myk: 0.9, z: 10 + k, skygge: 0.6, lev: 0.45 });
    ut.push(f);
  }
  ut.push(...landskap(p, 1));
  return ut;
}

/* ---------- 02: fletten (fargeeksplosjonen) ---------- */

function flette(p: Plass): Form[] {
  const r = p.r;
  const e = skala(p);
  const cy = r.y + r.h / 2;
  const A = r.h * 0.4;
  const ut: Form[] = [];
  for (let i = 0; i < ANTALL; i++) {
    const frekv = (p.smal ? 0.62 : 1.05) + 0.3 * Math.sin(i * 2.3);
    const fase = i * 0.93;
    const amp = A * (0.5 + 0.5 * Math.abs(Math.sin(i * 1.7 + 0.4)));
    const pts = kurve((s) => [lerp(-0.1, 1.1, s) * p.vw, cy + amp * Math.sin(TAU * frekv * s + fase)]);
    const bred = (20 + 30 * ((i * 0.618) % 1)) * e;
    const f = strek(pts, bred);
    vri(f, (s) => Math.PI * (1.4 + (i % 3) * 0.8) * s + i * 1.1);
    const k0 = (i * 0.283) % 1;
    farg(f, (s) => palett('full', klem01(k0 * 0.82 + 0.18 * s)));
    const dyp = i % 4 === 3;
    dekk(f, dyp ? 0.6 : 0.96);
    sett(f, { glans: 1, myk: dyp ? 9 * e : 0.9, z: dyp ? -5 + i * 0.1 : 10 + i, skygge: dyp ? 0 : 0.7, lev: 1 });
    ut.push(f);
  }
  return ut;
}

/* ---------- 03: rommet (presise strukturer) ---------- */

export const FAGFARGER: Lch[] = [[0.7, 0.195, 47], [0.6, 0.235, 356], [0.5, 0.2, 266], [0.72, 0.125, 198]];

function rom(p: Plass): Form[] {
  const r = p.r;
  const e = skala(p);
  const vx = r.x + r.w * 0.5;
  const vy = r.y + r.h * 0.47;
  const W = r.w * 0.5;
  const H = Math.min(r.h * 0.46, W * 0.82);
  const q = [1, 0.66, 0.42, 0.25];
  const hj = (k: number): [number, number][] => [
    [vx - W * q[k], vy + H * q[k]], [vx - W * q[k], vy - H * q[k]], [vx + W * q[k], vy - H * q[k]], [vx + W * q[k], vy + H * q[k]],
  ];
  const ut: Form[] = [];
  // b0–b3: fire rammer i dybden, én per fag
  for (let k = 0; k < 4; k++) {
    const h = hj(k);
    const b = new Bane().fra(vx, h[0][1]).til(h[0][0], h[0][1]).hjorne().til(h[1][0], h[1][1]).hjorne().til(h[2][0], h[2][1]).hjorne().til(h[3][0], h[3][1]).hjorne().til(vx, h[3][1]);
    const f = strek(b.punkter(N), [11, 8.5, 6.5, 5][k] * e);
    farg(f, () => FAGFARGER[k]);
    sett(f, { glans: 0.5, myk: 0.8, z: 20 - k, skygge: 0.35, lev: 0 });
    ut.push(f);
  }
  // b4–b7: siktlinjene fra hjørnene inn mot forsvinningspunktet
  const ytre = hj(0);
  const indre = hj(3);
  for (let k = 0; k < 4; k++) {
    const f = strek(linje(ytre[k][0], ytre[k][1], indre[k][0], indre[k][1]), (s) => lerp(5, 2, s) * e);
    farg(f, (s) => [lerp(0.42, 0.6, s), 0.05, 50]);
    sett(f, { glans: 0.2, myk: 0.8, z: 8, skygge: 0, lev: 0 });
    ut.push(f);
  }
  // b8–b11: gulv, to vegger og tak som lyssatte flater
  const flater: { a: number; b: number; farge: Lch; z: number }[] = [
    { a: 0, b: 3, farge: [0.86, 0.075, 62], z: 1 }, // gulv
    { a: 0, b: 1, farge: [0.9, 0.05, 40], z: 2 }, // venstre vegg (i lyset)
    { a: 3, b: 2, farge: [0.82, 0.06, 20], z: 2 }, // høyre vegg (i skygge)
    { a: 1, b: 2, farge: [0.95, 0.025, 85], z: 1 }, // tak
  ];
  for (const fl of flater) {
    const m0: [number, number] = [(ytre[fl.a][0] + ytre[fl.b][0]) / 2, (ytre[fl.a][1] + ytre[fl.b][1]) / 2];
    const m1: [number, number] = [(indre[fl.a][0] + indre[fl.b][0]) / 2, (indre[fl.a][1] + indre[fl.b][1]) / 2];
    const h0: [number, number] = [(ytre[fl.b][0] - ytre[fl.a][0]) / 2, (ytre[fl.b][1] - ytre[fl.a][1]) / 2];
    const h1: [number, number] = [(indre[fl.b][0] - indre[fl.a][0]) / 2, (indre[fl.b][1] - indre[fl.a][1]) / 2];
    const f = flate(linje(m0[0], m0[1], m1[0], m1[1]), (s) => [lerp(h0[0], h1[0], s), lerp(h0[1], h1[1], s)]);
    farg(f, (s) => [fl.farge[0] + 0.05 * s, fl.farge[1] * (1 - 0.45 * s), fl.farge[2]]);
    dekk(f, 0.92);
    sett(f, { z: fl.z, myk: 0.8 });
    ut.push(f);
  }
  return ut;
}

/* ---------- 04: prosjektene ---------- */

const C30 = Math.cos(Math.PI / 6);
const S30 = 0.5;

/** CityForge: linje blir gate, gate blir kvartal, kvartal blir by. */
function by(p: Plass): Form[] {
  const r = p.r;
  const G = 4.2;
  const u = Math.min((r.w * 0.96) / (2 * G * C30), (r.h * 0.94) / (G + 2.9));
  const fx = r.x + r.w / 2;
  const fy = r.y + r.h / 2 + ((G + 2.9) * u) / 2 - u * 0.1;
  const P = (gx: number, gy: number, z = 0): [number, number] => [fx + (gx - gy) * C30 * u, fy - (gx + gy) * S30 * u - z * u];
  const hus: [number, number, number, number, number, number][] = [
    // gx, gy, a, b, høyde, palettkoordinat
    [2.35, 2.35, 1.6, 1.6, 2.9, 0.6],
    [0.25, 2.3, 1.45, 1.5, 1.9, 0.92],
    [2.3, 0.25, 1.5, 1.45, 2.3, 0.16],
    [0.25, 0.25, 1.45, 1.45, 1.15, 0.36],
    [3.2, -1.15, 0.85, 0.85, 0.7, 0.02],
  ];
  const ut: Form[] = [];
  hus.forEach(([gx, gy, a, b, H, k], i) => {
    const grunn = palett('full', k);
    const dybde = 20 - (gx + gy) * 2;
    // venstre vegg: i skygge
    const v0 = P(gx, gy + b / 2);
    const v1 = P(gx, gy + b / 2, H);
    const hv: [number, number] = [(-C30 * u * b) / 2, (-S30 * u * b) / 2];
    const venstre = flate(linje(v0[0], v0[1], v1[0], v1[1]), () => hv);
    farg(venstre, (s) => [grunn[0] - 0.15 + 0.05 * s, grunn[1] * 0.92, grunn[2] - 6]);
    sett(venstre, { z: dybde, myk: 0.8 });
    utvid(venstre, 0.9);
    // høyre vegg og tak: ett bånd som brettes over kanten
    const h0 = P(gx + a / 2, gy);
    const h1 = P(gx + a / 2, gy, H);
    const h2 = P(gx + a / 2, gy + b, H);
    const hh: [number, number] = [(C30 * u * a) / 2, (-S30 * u * a) / 2];
    const bane = new Bane().fra(h0[0], h0[1]).til(h1[0], h1[1]).hjorne().til(h2[0], h2[1]).punkter(N);
    const hoyre = flate(bane, () => hh);
    const knekk = H / (H + b);
    farg(hoyre, (s) => (s <= knekk + 0.004 ? [grunn[0] - 0.03 + 0.05 * (s / knekk), grunn[1], grunn[2]] : [Math.min(0.95, grunn[0] + 0.13), grunn[1] * 0.7, grunn[2] + 8]));
    sett(hoyre, { z: dybde + 0.1, myk: 0.8 });
    void i;
    ut.push(venstre, hoyre);
  });
  // b10–b11: gatene
  const g1a = P(-0.35, 1.97);
  const g1b = P(G + 0.25, 1.97);
  const gate1 = flate(linje(g1a[0], g1a[1], g1b[0], g1b[1]), () => [-C30 * u * 0.17, -S30 * u * 0.17]);
  const g2a = P(1.97, -0.35);
  const g2b = P(1.97, G + 0.25);
  const gate2 = flate(linje(g2a[0], g2a[1], g2b[0], g2b[1]), () => [C30 * u * 0.17, -S30 * u * 0.17]);
  for (const g of [gate1, gate2]) {
    farg(g, (s) => [0.84 + 0.05 * s, 0.035, 60]);
    sett(g, { z: -2, myk: 0.8 });
    ut.push(g);
  }
  return ut;
}

/** PolyForge: organisk form blir fasetter. Venstre side er myk, høyre side er forenklet. */
function poly(p: Plass): Form[] {
  const r = p.r;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const R = Math.min(r.w, r.h) * 0.48;
  const tilf = (j: number): number => ((Math.sin(j * 12.9898 + 4.1) * 43758.5453) % 1 + 1) % 1;
  const andel = (v: number): number => glatt(-0.5, 0.35, Math.cos(v));
  const pol = (v: number, d: number): [number, number] => [cx + Math.cos(v) * d, cy + Math.sin(v) * d];
  // toppflaten: fire hjørner, litt forskjøvet mot lyset
  const tx = R * 0.1;
  const ty = -R * 0.1;
  const inV = (j: number): number => -Math.PI / 2 + 0.35 + (j * TAU) / 4;
  const inn = (j: number): [number, number] => { const q = pol(inV(j), R * (0.4 + 0.1 * tilf(j + 20))); return [q[0] + tx, q[1] + ty]; };
  const topp: [number, number] = [cx + tx * 1.6, cy + ty * 1.6];
  // ytterkanten: åtte hjørner. Organisk radius til venstre, forenklet til høyre.
  const rOrg = (v: number): number => R * (0.9 + 0.07 * Math.sin(2 * v + 1) + 0.04 * Math.sin(3 * v + 0.5));
  const utV = (k: number): number => inV(0) + (k * TAU) / 8;
  const utR = (k: number): number => lerp(rOrg(utV(k)), R * (0.8 + 0.2 * tilf(k)), andel(utV(k)));
  const blandP = (a: [number, number], b: [number, number], t: number): [number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const ut: Form[] = [];
  const fasett = (indre: (s: number) => [number, number], ytre: (s: number) => [number, number], vm: number, g: number, lys: number, z: number): void => {
    const f = flate(kurve((s) => blandP(indre(s), ytre(s), 0.5)), (s) => { const a = indre(s); const b = ytre(s); return [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2]; });
    const grunn = palett('varm', klem01(0.44 - 0.36 * Math.cos(vm + 0.9)));
    farg(f, (s) => [Math.min(0.94, lys + (1 - g) * 0.04 * Math.sin(Math.PI * s)), grunn[1] * (0.82 + 0.18 * g), grunn[2]]);
    sett(f, { z, myk: 0.7, glans: 0.3 * (1 - g) + 0.06 });
    utvid(f, 0.8);
    ut.push(f);
  };
  // b0–b3: toppens fire fasetter
  for (let j = 0; j < 4; j++) {
    const a = inn(j);
    const b = inn(j + 1);
    const vm = (inV(j) + inV(j + 1)) / 2;
    const g = andel(vm);
    fasett(() => topp, (s) => blandP(a, b, s), vm, g, 0.8 + 0.1 * Math.cos(vm + Math.PI / 4) + g * 0.04 * (j % 2 ? 1 : -1), 12);
  }
  // b4–b11: kransen rundt
  for (let k = 0; k < 8; k++) {
    const j = Math.floor(k / 2);
    const halv = k % 2;
    const a = inn(j);
    const b = inn(j + 1);
    const m = blandP(a, b, 0.5);
    const i0 = halv ? m : a;
    const i1 = halv ? b : m;
    const v0 = utV(k);
    const v1 = utV(k + 1);
    const r0 = utR(k);
    const r1 = utR(k + 1);
    const vm = (v0 + v1) / 2;
    const g = andel(vm);
    const ytre = (s: number): [number, number] => {
      const v = lerp(v0, v1, s);
      const o = pol(v, rOrg(v) + lerp(r0 - rOrg(v0), r1 - rOrg(v1), s));
      return blandP(o, blandP(pol(v0, r0), pol(v1, r1), s), g);
    };
    fasett((s) => blandP(i0, i1, s), ytre, vm, g, 0.6 + 0.2 * Math.cos(vm + Math.PI / 4) + g * 0.06 * (k % 2 ? 1 : -1), 10);
  }
  return ut;
}

/** Mapster: plantegning blir etasjer. Tre lag, hvert med sine tre streker. */
function kart(p: Plass): Form[] {
  const r = p.r;
  const e = skala(p);
  const L = Math.min((r.w * 0.94) / (2 * C30), (r.h * 0.94) / 1.9);
  const gap = L * 0.45;
  const fx = r.x + r.w / 2;
  const fy = r.y + r.h / 2 + (L + 2 * gap) / 2;
  const P = (uu: number, vv: number, k: number): [number, number] => [fx + (uu - vv) * C30 * L, fy - (uu + vv) * S30 * L - k * gap];
  const gulvFarge: Lch[] = [[0.74, 0.1, 205], [0.85, 0.075, 225], [0.95, 0.045, 85]];
  const ut: Form[] = [];
  for (let k = 0; k < 3; k++) {
    const a = P(0, 0.5, k);
    const b = P(1, 0.5, k);
    const f = flate(linje(a[0], a[1], b[0], b[1]), () => [(-C30 * L) / 2, (-S30 * L) / 2]);
    farg(f, (s) => [gulvFarge[k][0] + 0.05 * s, gulvFarge[k][1], gulvFarge[k][2]]);
    dekk(f, 0.9);
    sett(f, { z: k * 4, myk: 0.8 });
    ut.push(f);
  }
  const pa = (k: number, fn: (s: number) => [number, number], bredde: number, farge: Lch, glans = 0.15): void => {
    const f = strek(kurve((s) => { const q = fn(s); return P(q[0], q[1], k); }), bredde * e);
    farg(f, () => farge);
    sett(f, { z: k * 4 + 1, myk: 0.8, glans, skygge: 0, lev: 0 });
    ut.push(f);
  };
  // nederst: terreng med høydekurver
  for (let i = 0; i < 3; i++) {
    const rr = [0.39, 0.27, 0.14][i];
    pa(0, (s) => {
      const t = s * TAU;
      return [0.52 + rr * Math.cos(t) * (1 + 0.16 * Math.sin(3 * t)), 0.5 + rr * Math.sin(t) * (1 + 0.12 * Math.cos(2 * t))];
    }, 3, [0.5 - i * 0.04, 0.1, 205]);
  }
  // midten: plantegning med vegger
  const vegg = (pkt: [number, number][]): ((s: number) => [number, number]) => {
    const b = new Bane().fra(pkt[0][0], pkt[0][1]);
    pkt.slice(1).forEach((q, i) => { b.til(q[0], q[1]); if (i < pkt.length - 2) b.hjorne(); });
    const pts = b.punkter(N);
    return (s) => { const j = Math.round(s * (N - 1)); return [pts[j * 2], pts[j * 2 + 1]]; };
  };
  pa(1, vegg([[0.06, 0.06], [0.94, 0.06], [0.94, 0.94], [0.06, 0.94], [0.06, 0.06]]), 4, [0.45, 0.17, 266]);
  pa(1, vegg([[0.42, 0.06], [0.42, 0.6], [0.06, 0.6]]), 4, [0.45, 0.17, 266]);
  pa(1, vegg([[0.42, 0.34], [0.94, 0.34]]), 4, [0.45, 0.17, 266]);
  // øverst: steder og en rute
  pa(2, (s) => [0.08 + 0.84 * s, 0.4 + 0.02 * Math.sin(s * 5)], 3, [0.72, 0.03, 60]);
  pa(2, (s) => [0.62, 0.06 + 0.88 * s], 3, [0.72, 0.03, 60]);
  pa(2, (s) => [0.12 + 0.76 * s + 0.1 * Math.sin(TAU * s), 0.86 - 0.72 * s + 0.12 * Math.sin(TAU * s * 1.5)], 7, [0.68, 0.2, 45], 0.9);
  return ut;
}

/** PatternForge: modul blir mønster. Én modul (en liten port) gjentas og dreies etter en regel. */
function monster(p: Plass): Form[] {
  const r = p.r;
  const kol = p.smal && r.w < r.h ? 3 : 4;
  const rad = ANTALL / kol;
  const celle = Math.min(r.w / kol, r.h / rad);
  const x0 = r.x + (r.w - celle * kol) / 2;
  const y0 = r.y + (r.h - celle * rad) / 2;
  const ut: Form[] = [];
  for (let i = 0; i < ANTALL; i++) {
    const cq = i % kol;
    const rq = Math.floor(i / kol);
    const mx = x0 + (cq + 0.5) * celle;
    const my = y0 + (rq + 0.5) * celle;
    const q = (cq + rq * 3) % 4;
    const co = Math.cos((q * Math.PI) / 2);
    const si = Math.sin((q * Math.PI) / 2);
    const T = (x: number, y: number): [number, number] => [mx + (x * co - y * si) * celle, my + (x * si + y * co) * celle];
    const rr = 0.25;
    const lokal = new Bane().fra(-rr, 0.5).til(-rr, 0).bue(0, 0, rr, Math.PI, TAU, 40).til(rr, 0.5).punkter(N);
    const pts = kurve((s) => { const j = Math.round(s * (N - 1)); return T(lokal[j * 2], lokal[j * 2 + 1]); });
    const f = strek(pts, celle * 0.3);
    const k = ((cq + rq) % 4) / 4;
    farg(f, (s) => palett('full', klem01(k + 0.12 + 0.1 * Math.sin(Math.PI * s)), 0.03 * Math.sin(Math.PI * s)));
    sett(f, { glans: 0.8, myk: 0.8, z: 10 + i * 0.01, skygge: 0.3, lev: 0.06 });
    ut.push(f);
  }
  return ut;
}

/* ---------- 05: samlingen ---------- */

function samling(p: Plass): Form[] {
  const r = p.r;
  const e = skala(p);
  const cy = r.y + r.h / 2;
  const maal: Lch = [0.71, 0.195, 48];
  const ut: Form[] = [];
  for (let i = 0; i < ANTALL; i++) {
    const spred = ((i - 5.5) / 5.5) * r.h * 0.46;
    const pts = kurve((s) => {
      const saml = glatt(0.02, 0.6, s);
      const tau = glatt(0.3, 0.72, s);
      const y = cy + spred * (1 - saml) * (1 + 0.25 * Math.sin(TAU * s * 1.4 + i)) + tau * 15 * e * Math.sin(TAU * s * (p.smal ? 3 : 5.5) + (i * TAU) / 3 + i * 0.35);
      return [lerp(-0.08, 1.08, s) * p.vw, y];
    });
    const f = strek(pts, (s) => lerp(24, 13, glatt(0.1, 0.65, s)) * e);
    vri(f, (s) => Math.PI * 2.5 * s * glatt(0, 0.5, s) + i * 0.8);
    const egen = palett('full', i / 11);
    farg(f, (s) => blandLch(egen, [maal[0] + 0.07 * Math.sin(i * 1.9), maal[1], maal[2] + 8 * Math.sin(i)], glatt(0.3, 0.8, s)));
    dekk(f, 0.96);
    sett(f, { glans: 1, myk: 0.9, z: 10 + ((i * 5) % ANTALL), skygge: 0.6, lev: 0.8 });
    ut.push(f);
  }
  return ut;
}

export const STASJONER: Stasjon[] = [
  { id: 'portal-start', lag: (p) => portal(p, false) },
  { id: 'blomst', lag: blomst },
  { id: 'flette', lag: flette },
  { id: 'rom', lag: rom },
  { id: 'by', lag: by },
  { id: 'poly', lag: poly },
  { id: 'kart', lag: kart },
  { id: 'monster', lag: monster },
  { id: 'samling', lag: samling },
  { id: 'portal-slutt', lag: (p) => portal(p, true) },
];

export const stasjon = (id: string): Stasjon => {
  const s = STASJONER.find((x) => x.id === id);
  if (!s) throw new Error(`Ukjent stasjon: ${id}`);
  return s;
};
