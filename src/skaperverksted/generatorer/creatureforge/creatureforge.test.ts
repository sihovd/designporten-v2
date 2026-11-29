import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { volum } from '../../geometri/mesh';
import { byggMedKatalog } from './bygg';
import { creatureKjerne } from './kjerne';
import { finnModul, hentKatalog, hentMesh, settKilde, type Katalog } from './katalog';
import { kolliderer, verdensomriss } from './kollisjon';
import {
  endreModul,
  invers,
  gang,
  koblingIVerden,
  kollisjoner,
  leddgrense,
  ledige,
  leggTil,
  plasser,
  slett,
  speilvendt,
} from './plassering';
import { tomtProsjekt, valider, type CfProsjekt } from './prosjekt';

const MAPPE = join(process.cwd(), 'public', 'skaperverksted', 'creatureforge');
settKilde(async (fil) => {
  const b = readFileSync(join(MAPPE, fil));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
});

let k: Katalog;
beforeAll(async () => {
  k = await hentKatalog();
});

/** Adds modules in turn; each entry is [type, parent index, parent connector]. */
function figur(...steg: [string, number?, string?][]): CfProsjekt {
  let p = tomtProsjekt();
  const ider: string[] = [];
  for (const [type, forelder, kobling] of steg) {
    const r = leggTil(
      p,
      k,
      type,
      forelder === undefined ? undefined : { modulId: ider[forelder]!, kobling: kobling! },
    );
    if (!r.ok) throw new Error(r.grunn);
    p = r.p;
    ider.push(r.id);
  }
  return p;
}

async function mesher(p: CfProsjekt) {
  const m = new Map<string, { posisjoner: Float32Array; indekser: Uint32Array }>();
  for (const x of p.moduler) m.set(x.id, await hentMesh(finnModul(k, x.type)!));
  return m;
}

describe('Creature Forge: modulene fra Blender', () => {
  test('ni moduler, alle tette og i ett stykke, med ett leddstandard', () => {
    expect(k.moduler.map((m) => m.id)).toEqual([
      'hode-drage',
      'hode-rund',
      'hals',
      'kropp',
      'skulder',
      'hale',
      'halespiss',
      'bein',
      'vinge',
    ]);
    for (const m of k.moduler) {
      expect(m.kontroll.lukket).toBe(true);
      expect(m.kontroll.biter).toBe(1);
      expect(m.volum).toBeGreaterThan(1000);
      expect(m.fotavtrykk.length).toBeGreaterThan(20);
    }
    expect(k.ledd.id).toBe('cf-ledd-1');
    expect(k.ledd.klaring).toBe(0.4);
  });

  test('hvert par hunn × hann holder klaringen i null og svinger minst ±30°', () => {
    const hunner = k.moduler.flatMap((m) => m.koblinger.filter((x) => x.kjonn === 'hunn')).length;
    const hanner = k.moduler.flatMap((m) => m.koblinger.filter((x) => x.kjonn === 'hann')).length;
    expect(k.par).toHaveLength(hunner * hanner * 2);
    for (const p of k.par) {
      expect(p.avstand).toBeGreaterThanOrEqual(0.39);
      expect(Math.min(p.minus, p.pluss)).toBeGreaterThanOrEqual(30);
    }
  });

  test('meshene har det antallet punkter og trekanter katalogen sier, og positivt volum', async () => {
    for (const m of k.moduler) {
      const mesh = await hentMesh(m);
      expect(mesh.posisjoner.length).toBe(m.punkter * 3);
      expect(mesh.indekser.length).toBe(m.trekanter * 3);
      expect(volum(mesh)).toBeCloseTo(m.volum, -1);
    }
  });
});

describe('Creature Forge: bygging', () => {
  test('første modul legges på plata, neste festes i et ledig ledd og leddene møtes', () => {
    const p = figur(['hode-drage'], ['kropp', 0, 'nakke']);
    const o = plasser(p, k);
    const [hode, kropp] = p.moduler;
    const a = koblingIVerden(o.moduler.get(hode!.id)!, finnModul(k, 'hode-drage')!.koblinger[0]!);
    const b = koblingIVerden(
      o.moduler.get(kropp!.id)!,
      finnModul(k, 'kropp')!.koblinger.find((x) => x.id === 'fram')!,
    );
    expect(b.x).toBeCloseTo(a.x, 6);
    expect(b.y).toBeCloseTo(a.y, 6);
    // the two connectors face each other
    expect(Math.abs(((b.retning - a.retning + 540) % 360) - 180)).toBeCloseTo(180, 6);
    // the head's neck is taken, the body's back is free
    const fri = ledige(p, o).map((l) => `${l.modulId === hode!.id ? 'hode' : 'kropp'}.${l.kobling.id}`);
    expect(fri).toEqual(['kropp.bak']);
  });

  test('å vri et ledd dreier modulen om leddets akse, og det som henger på følger med', () => {
    const p = figur(['hode-drage'], ['kropp', 0, 'nakke'], ['hale', 1, 'bak']);
    const kropp = p.moduler[1]!.id;
    const vridd = endreModul(p, kropp, { vinkel: 30 });
    const o0 = plasser(p, k),
      o1 = plasser(vridd, k);
    const ledd = finnModul(k, 'kropp')!.koblinger.find((x) => x.id === 'fram')!;
    const a0 = koblingIVerden(o0.moduler.get(kropp)!, ledd),
      a1 = koblingIVerden(o1.moduler.get(kropp)!, ledd);
    expect(a1.x).toBeCloseTo(a0.x, 6);
    expect(a1.y).toBeCloseTo(a0.y, 6);
    expect(a1.retning - a0.retning).toBeCloseTo(30, 6);
    // the tail moved with it
    const hale = p.moduler[2]!.id;
    expect(o1.moduler.get(hale)!.M[4]).not.toBeCloseTo(o0.moduler.get(hale)!.M[4], 1);
  });

  test('leddgrensen er den som er målt i Blender', () => {
    const p = figur(['hode-drage'], ['skulder', 0, 'nakke'], ['bein', 1, 'venstre'], ['skulder', 1, 'bak']);
    const o = plasser(p, k);
    expect(leddgrense(k, o, p.moduler[0]!.id)).toBeNull();
    expect(leddgrense(k, o, p.moduler[1]!.id)).toBe(65);
    expect(leddgrense(k, o, p.moduler[2]!.id)).toBe(45);
    expect(leddgrense(k, o, p.moduler[3]!.id)).toBe(30);
  });

  test('beina speiles så foten peker fram på begge sider', () => {
    const p = figur(['hode-drage'], ['skulder', 0, 'nakke'], ['bein', 1, 'venstre'], ['bein', 1, 'hoyre']);
    const [, sk, v, h] = p.moduler;
    expect(v!.speilet).not.toBe(h!.speilet);
    const o = plasser(p, k);
    const fram = (id: string) => {
      const M = gang(invers(o.moduler.get(sk!.id)!.M), o.moduler.get(id)!.M);
      return M[0];
    };
    expect(fram(v!.id)).toBeGreaterThan(0.99);
    expect(fram(h!.id)).toBeGreaterThan(0.99);
    expect(speilvendt(o.moduler.get(v!.id)!.M)).not.toBe(speilvendt(o.moduler.get(h!.id)!.M));
  });

  test('en modul kan ikke festes der den ville kommet borti en annen', () => {
    // a body curled round on itself: the sixth segment at 60° each reaches back to the head
    let p = figur(['hode-rund'], ['kropp', 0, 'nakke']);
    for (let i = 0; i < 6; i++) {
      const siste = p.moduler[p.moduler.length - 1]!;
      p = endreModul(p, siste.id, { vinkel: 60 });
      const r = leggTil(p, k, 'kropp', { modulId: siste.id, kobling: 'bak' });
      if (!r.ok) {
        expect(r.grunn).toMatch(/^Ikke plass der/);
        return;
      }
      p = r.p;
    }
    throw new Error('ventet en kollisjon');
  });

  test('sletting tar med det som henger på', () => {
    const p = figur(['hode-drage'], ['kropp', 0, 'nakke'], ['hale', 1, 'bak'], ['halespiss', 2, 'bak']);
    expect(slett(p, p.moduler[1]!.id).moduler).toHaveLength(1);
  });

  test('valideringen avviser to røtter og ledd som brukes to ganger', () => {
    const p = figur(['hode-drage'], ['kropp', 0, 'nakke']);
    expect(valider(p).ok).toBe(true);
    expect(valider({ ...p, moduler: p.moduler.map((m) => ({ ...m, feste: undefined })) }).ok).toBe(false);
    const dobbel = { ...p, moduler: [...p.moduler, { ...p.moduler[1]!, id: 'x' }] };
    expect(valider(dobbel).ok).toBe(false);
  });
});

describe('Creature Forge: kollisjon', () => {
  const firkant = (x: number): [number, number][] => [
    [x, 0],
    [x + 10, 0],
    [x + 10, 10],
    [x, 10],
  ];
  const I = [1, 0, 0, 1, 0, 0] as const;
  test('avstand under klaringen, overlapp og fri', () => {
    const a = verdensomriss(firkant(0), [...I]);
    expect(kolliderer(a, verdensomriss(firkant(20), [...I]), 0.4)).toBeNull();
    expect(kolliderer(a, verdensomriss(firkant(10.2), [...I]), 0.4)).toBeCloseTo(0.2, 6);
    expect(kolliderer(a, verdensomriss(firkant(5), [...I]), 0.4)).toBe(0);
  });
});

describe('Creature Forge: modellen', () => {
  test('en figur bygges uten funn, og hver modul er en del i printposisjon', async () => {
    const p = figur(
      ['hode-drage'],
      ['hals', 0, 'nakke'],
      ['skulder', 1, 'bak'],
      ['bein', 2, 'venstre'],
      ['bein', 2, 'hoyre'],
      ['kropp', 2, 'bak'],
      ['hale', 5, 'bak'],
      ['halespiss', 6, 'bak'],
    );
    const r = byggMedKatalog(p, k, { bredde: 256, dybde: 256 }, await mesher(p));
    expect(r.funn.filter((f) => f.niva !== 'info')).toEqual([]);
    expect(r.status).toBe('gronn');
    expect(r.deler.map((d) => d.navn)).toEqual([
      'Dragehode',
      'Halsledd',
      'Skulderledd',
      'Bein',
      'Bein 2',
      'Kroppsledd',
      'Haleledd',
      'Halespiss',
    ]);
    for (const d of r.deler) {
      // a mirrored leg keeps its triangles facing out
      expect(volum(d.mesh)).toBeGreaterThan(1000);
      let minZ = Infinity;
      for (let i = 2; i < d.mesh.posisjoner.length; i += 3) minZ = Math.min(minZ, d.mesh.posisjoner[i]!);
      expect(minZ).toBeCloseTo(0, 4);
    }
    expect(r.ledd).toHaveLength(7);
  });

  test('for mye vridd ledd, kollisjon og en for liten plate gir funn', async () => {
    const p = figur(['hode-drage'], ['kropp', 0, 'nakke']);
    const vridd = endreModul(p, p.moduler[1]!.id, { vinkel: 80 });
    const r = byggMedKatalog(vridd, k, undefined, await mesher(vridd));
    expect(r.funn.find((f) => f.regel === 'CF-SVING-01')?.niva).toBe('feil');
    const liten = byggMedKatalog(p, k, { bredde: 40, dybde: 40 }, await mesher(p));
    expect(liten.funn.map((f) => f.regel)).toContain('CF-PLATE-01');
    // a curl that reaches back to the head
    let q = figur(['hode-rund'], ['kropp', 0, 'nakke']);
    for (let i = 0; i < 5; i++) {
      const siste = q.moduler[q.moduler.length - 1]!;
      const r2 = leggTil(q, k, 'kropp', { modulId: siste.id, kobling: 'bak' });
      if (!r2.ok) break;
      q = r2.p;
    }
    q = { ...q, moduler: q.moduler.map((m) => (m.feste ? { ...m, vinkel: 60 } : m)) };
    expect(kollisjoner(q, k).length).toBeGreaterThan(0);
    const kr = byggMedKatalog(q, k, undefined, await mesher(q));
    expect(kr.funn.map((f) => f.regel)).toContain('CF-KOLL-01');
    expect(kr.status).toBe('rod');
  });

  test('prosjekter fra den første prototypen åpnes tomme', () => {
    const dok = creatureKjerne.nyttDokument();
    const gammel = { ...dok, parametre: { skjema: 'creatureforge/0.1', deler: [{ id: 'x' }], ledd: [] } };
    expect(creatureKjerne.lesInn!(gammel).parametre).toEqual(tomtProsjekt());
    expect(creatureKjerne.lesInn!(dok)).toBe(dok);
  });
});
