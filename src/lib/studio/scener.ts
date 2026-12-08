/**
 * The Studio motif: the same 24 elements in seven scenes (docs/design/studio.md,
 * «Motivet»). Each scene is a readable illustration on its own; between scenes
 * every element moves to its new role:
 *
 *   portal → nettside → verktøy → by og kart → nettverk → identitet → samtale
 *
 * The drawing order is fixed (the order of `ELEMENTER`), so a scene may only
 * place an element where that order works. Coordinates are in a 600 × 600 box.
 */
import {
  fir,
  linje,
  rekt,
  rgb,
  rombe,
  sirkel,
  tall,
  type Form,
  type Hjorner,
  type Tilstand,
} from './geometri';

export const BOKS = 600;

/** Drawing order, back to front. */
export const ELEMENTER = [
  'grunn-a',
  'grunn-b',
  'ramme',
  'skille',
  'linje-a',
  'linje-b',
  'linje-c',
  'flate-a1',
  'flate-a2',
  'flate-a3',
  'flate-b1',
  'flate-b2',
  'flate-b3',
  'flate-c1',
  'flate-c2',
  'flate-c3',
  'node-a',
  'node-b',
  'knapp',
  'prikk-a',
  'prikk-b',
  'prikk-c',
] as const;

export type ElementId = (typeof ELEMENTER)[number];

/** Palette (docs/design/studio.md). */
export const F = {
  lilla: '#8438ed',
  lillaMork: '#5b1fc2',
  lillaMellom: '#a77bf3',
  lillaLys: '#c9b3f7',
  lillaBlek: '#ede5fc',
  bla: '#249bc8',
  blaMork: '#167299',
  blaLys: '#bfe3f1',
  blaBlek: '#e6f4fa',
  korall: '#ed927c',
  korallMork: '#d4705a',
  korallLys: '#f7c4b6',
  korallBlek: '#fbe4dd',
  blekk: '#17171c',
  stein: '#e8e3dc',
  steinMork: '#d6cfc4',
  gra: '#b8b2a9',
  hvit: '#ffffff',
} as const;

interface Del {
  f: Form;
  /** Fill colour. */
  c?: string;
  /** Fill opacity. */
  fo?: number;
  /** Stroke colour. */
  s?: string;
  sw?: number;
  /** Opacity of the whole element; 0 folds it away. */
  o?: number;
}

type Scenedeler = Record<ElementId, Del>;

const STREK = 2.5;
const skjult = (f: Form): Del => ({ f, o: 0 });

/** Isometric projection for the city scene: 10 × 10 ground, z is height. */
const iso = (x: number, y: number, z = 0): [number, number] => [
  300 + (x - y) * 26,
  196 + (x + y) * 15 - z * 30,
];
const isoFlate = (...p: [number, number][]): Form => fir(p.flat() as unknown as Hjorner, 1.5);
const tak = (x: number, y: number, b: number, d: number, h: number) =>
  isoFlate(iso(x, y, h), iso(x + b, y, h), iso(x + b, y + d, h), iso(x, y + d, h));
const venstre = (x: number, y: number, b: number, d: number, h: number) =>
  isoFlate(iso(x, y + d, h), iso(x + b, y + d, h), iso(x + b, y + d, 0), iso(x, y + d, 0));
const hoyre = (x: number, y: number, b: number, d: number, h: number) =>
  isoFlate(iso(x + b, y + d, h), iso(x + b, y, h), iso(x + b, y, 0), iso(x + b, y + d, 0));
const isoPrikk = (x: number, y: number, r: number) => sirkel(...iso(x, y), r);

/** Scene parameters a real control on the page can change. */
export interface Parametre {
  /** Programvare: how round the selected object is, 0 (square) to 1 (circle). */
  runding: number;
}

export const STANDARD: Parametre = { runding: 1 };

const kjerne = sirkel(300, 282, 10);
const vindu = rekt(50, 110, 500, 390, 20);
const vinduSkygge = rekt(66, 126, 500, 390, 20);
const vinduSkille = linje(51, 156, 549, 156, STREK);
const vinduPrikker = {
  'prikk-a': { f: sirkel(80, 133, 6), c: F.korall },
  'prikk-b': { f: sirkel(100, 133, 6), c: F.lillaLys },
  'prikk-c': { f: sirkel(120, 133, 6), c: F.bla },
} as const;

function portal(): Scenedeler {
  return {
    'grunn-a': { f: rekt(120, 500, 360, 46, 23), c: F.stein },
    'grunn-b': { f: rekt(184, 474, 232, 40, 20), c: F.steinMork },
    ramme: { f: sirkel(300, 280, 212), c: F.lillaBlek, s: F.blekk, sw: STREK },
    skille: skjult(linje(200, 282, 400, 282, STREK)),
    'linje-a': skjult(linje(290, 282, 310, 282, 6)),
    'linje-b': skjult(linje(290, 282, 310, 282, 6)),
    'linje-c': skjult(linje(290, 282, 310, 282, 6)),
    'flate-a1': { f: sirkel(300, 280, 174), c: F.lillaLys },
    'flate-a2': { f: sirkel(309, 275, 134), c: F.lillaMellom },
    'flate-a3': { f: sirkel(297, 287, 96), c: F.lilla },
    'flate-b1': { f: sirkel(306, 280, 58), c: F.bla },
    'flate-b2': { f: sirkel(300, 282, 24), c: F.hvit },
    'flate-b3': skjult(kjerne),
    'flate-c1': skjult(kjerne),
    'flate-c2': skjult(kjerne),
    'flate-c3': skjult(kjerne),
    'node-a': { f: rombe(70, 150, 24, 36, 3), c: F.bla },
    'node-b': { f: rombe(538, 372, 18, 28, 3), c: F.korall },
    knapp: skjult(kjerne),
    'prikk-a': { f: sirkel(478, 96, 8), c: F.korall },
    'prikk-b': { f: sirkel(74, 398, 7), c: F.lilla },
    'prikk-c': { f: sirkel(548, 250, 6), c: F.bla },
  };
}

function nettside(): Scenedeler {
  return {
    'grunn-a': { f: vinduSkygge, c: F.stein },
    'grunn-b': skjult(vinduSkygge),
    ramme: { f: vindu, c: F.hvit, s: F.blekk, sw: STREK },
    skille: { f: vinduSkille, c: F.blekk },
    'linje-a': { f: rekt(400, 128, 34, 9, 4.5), c: F.gra },
    'linje-b': { f: rekt(446, 128, 34, 9, 4.5), c: F.gra },
    'linje-c': { f: rekt(492, 128, 34, 9, 4.5), c: F.gra },
    'flate-a1': { f: rekt(78, 184, 214, 196, 12), c: F.lillaBlek },
    'flate-a2': { f: sirkel(240, 232, 22), c: F.korall },
    'flate-a3': { f: fir([84, 374, 150, 284, 214, 336, 286, 374], 5), c: F.lilla },
    'flate-b1': { f: rekt(318, 192, 196, 24, 6), c: F.blekk },
    'flate-b2': { f: rekt(318, 226, 138, 24, 6), c: F.blekk },
    'flate-b3': { f: rekt(318, 274, 190, 9, 4.5), c: F.gra },
    'flate-c1': { f: rekt(318, 294, 168, 9, 4.5), c: F.gra },
    'flate-c2': { f: rekt(318, 314, 120, 9, 4.5), c: F.gra },
    'flate-c3': { f: rekt(78, 404, 140, 68, 10), c: F.blaBlek },
    'node-a': { f: rekt(230, 404, 140, 68, 10), c: F.lillaBlek },
    'node-b': { f: rekt(382, 404, 140, 68, 10), c: F.korallBlek },
    knapp: { f: rekt(318, 344, 124, 38, 19), c: F.lilla },
    ...vinduPrikker,
  };
}

function verktoy(p: Parametre): Scenedeler {
  const k = Math.max(0, Math.min(1, p.runding));
  return {
    'grunn-a': { f: vinduSkygge, c: F.stein },
    'grunn-b': skjult(vinduSkygge),
    ramme: { f: vindu, c: F.hvit, s: F.blekk, sw: STREK },
    skille: { f: vinduSkille, c: F.blekk },
    // the menu becomes the layer list
    'linje-a': { f: rekt(444, 330, 80, 9, 4.5), c: F.gra },
    'linje-b': { f: rekt(444, 350, 80, 9, 4.5), c: F.gra },
    'linje-c': { f: rekt(444, 370, 56, 9, 4.5), c: F.gra },
    // the picture becomes the canvas with two objects on it
    'flate-a1': { f: rekt(166, 184, 256, 288, 12), c: F.lillaBlek },
    'flate-a2': { f: rekt(206, 226, 124, 124, 10 + k * 52), c: F.lilla },
    'flate-a3': { f: fir([316, 352, 388, 332, 402, 404, 330, 424], 8), c: F.bla },
    // the heading becomes the tools
    'flate-b1': { f: rekt(78, 184, 68, 42, 10), c: F.blekk },
    'flate-b2': { f: rekt(78, 234, 68, 42, 10), c: F.stein },
    'flate-b3': { f: rekt(78, 284, 68, 42, 10), c: F.stein },
    // the text becomes sliders
    'flate-c1': { f: linje(446, 206, 522, 206, 6), c: F.steinMork },
    'flate-c2': { f: linje(446, 256, 522, 256, 6), c: F.steinMork },
    'flate-c3': { f: sirkel(446 + k * 76, 206, 11), c: F.lilla },
    'node-a': { f: sirkel(476, 256, 11), c: F.bla },
    'node-b': { f: rekt(444, 284, 28, 28, 7), c: F.korall },
    knapp: { f: rekt(444, 432, 80, 36, 18), c: F.lilla },
    ...vinduPrikker,
  };
}

function by(): Scenedeler {
  const bakke = isoFlate(iso(0, 0), iso(10, 0), iso(10, 10), iso(0, 10));
  const plate = fir(bakke.p.map((v, i) => (i % 2 ? v + 20 : v)) as unknown as Hjorner, 1.5);
  const A = [1.4, 1.4, 2.6, 2.6, 5.2] as const;
  const B = [6.2, 1.6, 2.6, 3.2, 3] as const;
  const C = [1.6, 6.4, 3.2, 2.2, 1.6] as const;
  const nal = iso(7.5, 3.2, 3);
  return {
    'grunn-a': { f: plate, c: F.steinMork },
    'grunn-b': skjult(plate),
    ramme: { f: bakke, c: F.blaLys, s: F.blekk, sw: STREK },
    skille: skjult(isoFlate(iso(0, 5.3), iso(10, 5.3), iso(10, 5.9), iso(0, 5.9))),
    // roads
    'linje-a': { f: isoFlate(iso(0, 5.3), iso(10, 5.3), iso(10, 5.9), iso(0, 5.9)), c: F.hvit },
    'linje-b': { f: isoFlate(iso(5.2, 0), iso(5.8, 0), iso(5.8, 10), iso(5.2, 10)), c: F.hvit },
    'linje-c': { f: isoFlate(iso(5.8, 8.2), iso(10, 8.2), iso(10, 8.7), iso(5.8, 8.7)), c: F.hvit },
    // three buildings: roof, left wall, right wall
    'flate-a1': { f: tak(...A), c: F.lillaLys },
    'flate-a2': { f: venstre(...A), c: F.lilla },
    'flate-a3': { f: hoyre(...A), c: F.lillaMork },
    'flate-b1': { f: tak(...B), c: F.blaLys },
    'flate-b2': { f: venstre(...B), c: F.bla },
    'flate-b3': { f: hoyre(...B), c: F.blaMork },
    'flate-c1': { f: tak(...C), c: F.korallLys },
    'flate-c2': { f: venstre(...C), c: F.korall },
    'flate-c3': { f: hoyre(...C), c: F.korallMork },
    // a map pin over the blue building, water in the corner
    'node-a': { f: sirkel(nal[0], nal[1] - 48, 17), c: F.blekk },
    'node-b': { f: isoFlate(iso(6.6, 9.2), iso(9.4, 9.2), iso(9.4, 9.9), iso(6.6, 9.9)), c: F.bla },
    knapp: { f: sirkel(nal[0], nal[1] - 48, 7), c: F.hvit },
    // points along the route
    'prikk-a': { f: isoPrikk(1.2, 5.6, 6), c: F.blekk },
    'prikk-b': { f: isoPrikk(5.5, 5.6, 6), c: F.blekk },
    'prikk-c': { f: isoPrikk(5.5, 9.2, 6), c: F.blekk },
  };
}

function nettverk(): Scenedeler {
  const nav: [number, number] = [300, 306];
  const a: [number, number] = [300, 96];
  const b: [number, number] = [118, 411];
  const c: [number, number] = [482, 411];
  const pa = (til: [number, number], t: number): [number, number] => [
    nav[0] + (til[0] - nav[0]) * t,
    nav[1] + (til[1] - nav[1]) * t,
  ];
  return {
    'grunn-a': { f: sirkel(...nav, 244), c: F.stein, fo: 0, s: F.steinMork, sw: 2 },
    'grunn-b': skjult(sirkel(...nav, 244)),
    ramme: { f: sirkel(...nav, 76), c: F.hvit, s: F.blekk, sw: STREK },
    skille: { f: linje(...b, ...c, STREK), c: F.steinMork },
    // the roads become connections
    'linje-a': { f: linje(...nav, ...a, 4), c: F.blekk },
    'linje-b': { f: linje(...nav, ...b, 4), c: F.blekk },
    'linje-c': { f: linje(...nav, ...c, 4), c: F.blekk },
    // the buildings become nodes; the walls fold in behind the roof
    'flate-a1': { f: sirkel(...a, 46), c: F.lilla },
    'flate-a2': { f: sirkel(...a, 40), c: F.lilla },
    'flate-a3': { f: sirkel(...a, 40), c: F.lilla },
    'flate-b1': { f: sirkel(...b, 46), c: F.bla },
    'flate-b2': { f: sirkel(...b, 40), c: F.bla },
    'flate-b3': { f: sirkel(...b, 40), c: F.bla },
    'flate-c1': { f: sirkel(...c, 46), c: F.korall },
    'flate-c2': { f: sirkel(...c, 40), c: F.korall },
    'flate-c3': { f: sirkel(...c, 40), c: F.korall },
    'node-a': { f: sirkel(511, 184, 15), c: F.lillaLys },
    'node-b': { f: sirkel(89, 184, 15), c: F.blaLys },
    knapp: { f: sirkel(...nav, 30), c: F.lilla },
    // what travels on the connections
    'prikk-a': { f: sirkel(...pa(a, 0.62), 9), c: F.lilla },
    'prikk-b': { f: sirkel(...pa(b, 0.56), 9), c: F.bla },
    'prikk-c': { f: sirkel(...pa(c, 0.68), 9), c: F.korall },
  };
}

function identitet(): Scenedeler {
  const ark = rekt(62, 84, 460, 424, 16);
  const rute = (i: number) => rekt(112 + i * 62, 416, 50, 50, 12);
  return {
    'grunn-a': { f: rekt(78, 100, 460, 424, 16), c: F.stein },
    'grunn-b': skjult(ark),
    ramme: { f: ark, c: F.hvit, s: F.blekk, sw: STREK },
    skille: { f: linje(63, 326, 521, 326, 1.5), c: F.blaLys },
    'linje-a': { f: rekt(112, 350, 190, 18, 5), c: F.blekk },
    'linje-b': { f: rekt(112, 380, 120, 9, 4.5), c: F.gra },
    'linje-c': { f: rekt(350, 300, 110, 9, 4.5), c: F.gra },
    // the nodes gather into a mark; the rest becomes the palette
    'flate-a1': { f: sirkel(176, 214, 64), c: F.lilla },
    'flate-a2': { f: rute(0), c: F.lilla },
    'flate-a3': { f: rute(1), c: F.lillaLys },
    'flate-b1': { f: sirkel(240, 214, 64), c: F.bla, fo: 0.86 },
    'flate-b2': { f: rute(2), c: F.bla },
    'flate-b3': { f: rute(3), c: F.blaLys },
    'flate-c1': { f: sirkel(208, 214, 15), c: F.hvit },
    'flate-c2': { f: rute(4), c: F.korall },
    'flate-c3': { f: rute(5), c: F.blekk },
    'node-a': skjult(rute(4)),
    'node-b': skjult(rute(5)),
    knapp: skjult(sirkel(208, 214, 15)),
    'prikk-a': { f: sirkel(462, 114, 4), c: F.gra },
    'prikk-b': { f: sirkel(478, 114, 4), c: F.gra },
    'prikk-c': { f: sirkel(494, 114, 4), c: F.gra },
  };
}

function samtale(): Scenedeler {
  const boble = rekt(56, 84, 404, 226, 32);
  const svar = rekt(252, 352, 292, 96, 32);
  return {
    'grunn-a': skjult(boble),
    'grunn-b': skjult(boble),
    // your message, an answer on its way, and the field you write in
    ramme: { f: boble, c: F.lilla, s: F.lilla, sw: 0 },
    skille: skjult(linje(96, 310, 420, 310, STREK)),
    'linje-a': { f: rekt(96, 128, 312, 14, 7), c: F.hvit },
    'linje-b': { f: rekt(96, 164, 268, 14, 7), c: F.hvit, fo: 0.85 },
    'linje-c': { f: rekt(96, 200, 184, 14, 7), c: F.hvit, fo: 0.7 },
    'flate-a1': { f: fir([92, 280, 176, 306, 70, 356, 76, 290], 5), c: F.lilla },
    'flate-a2': skjult(sirkel(120, 300, 12)),
    'flate-a3': skjult(sirkel(120, 300, 12)),
    'flate-b1': { f: svar, c: F.blaBlek },
    'flate-b2': { f: fir([456, 430, 524, 418, 548, 486, 484, 446], 5), c: F.blaBlek },
    'flate-b3': { f: rekt(56, 502, 404, 64, 32), c: F.hvit, s: F.blekk, sw: STREK },
    'flate-c1': { f: rekt(92, 528, 150, 12, 6), c: F.gra },
    'flate-c2': skjult(rekt(92, 528, 60, 12, 6)),
    'flate-c3': skjult(rekt(92, 528, 60, 12, 6)),
    'node-a': { f: sirkel(512, 534, 32), c: F.blekk },
    'node-b': { f: fir([497, 534, 529, 519, 521, 551, 512, 537], 2), c: F.hvit },
    knapp: skjult(sirkel(512, 534, 20)),
    'prikk-a': { f: sirkel(352, 400, 10), c: F.bla },
    'prikk-b': { f: sirkel(398, 400, 10), c: F.bla },
    'prikk-c': { f: sirkel(444, 400, 10), c: F.bla },
  };
}

/** Text drawn in the motif: only where the scene is about type. */
export const TEKST = { scene: 5, innhold: 'Aa', x: 344, y: 276, storrelse: 132 } as const;

export const SCENER = ['portal', 'nettside', 'verktoy', 'by', 'nettverk', 'identitet', 'samtale'] as const;
export const ANTALL = SCENER.length;

function deler(nr: number, p: Parametre): Scenedeler {
  switch (nr) {
    case 0:
      return portal();
    case 1:
      return nettside();
    case 2:
      return verktoy(p);
    case 3:
      return by();
    case 4:
      return nettverk();
    case 5:
      return identitet();
    default:
      return samtale();
  }
}

/** One scene as drawable states, in drawing order. */
export function scene(nr: number, p: Parametre = STANDARD): Tilstand[] {
  const d = deler(nr, p);
  return ELEMENTER.map((id) => {
    const e = d[id];
    return {
      form: tall(e.f),
      fyll: rgb(e.c ?? F.stein),
      fo: e.fo ?? 1,
      strek: rgb(e.s ?? F.blekk),
      sw: e.sw ?? 0,
      o: e.o ?? 1,
    };
  });
}

export const alleScener = (p: Parametre = STANDARD): Tilstand[][] => SCENER.map((_, i) => scene(i, p));
