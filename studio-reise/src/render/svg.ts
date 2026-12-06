import { centerPath, ribbonSides } from '../geometri/baand';
import { Bilde } from '../motor/typer';

const NS = 'http://www.w3.org/2000/svg';
export const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
};

interface Noder {
  gruppe: SVGGElement;
  stopp: SVGStopElement[];
  grad: SVGLinearGradientElement;
  fyll: SVGPathElement;
  dekke: SVGPathElement;
  forside: SVGPathElement;
  bakside: SVGPathElement;
  skygge: SVGPathElement;
  ekko: SVGPathElement | null;
  etikett: SVGTextElement;
  sist: { stopp: string[]; skjult: boolean; fyll: number; dekk: number; vekt: number; ekko: number; bak: boolean };
}

/**
 * SVG er primær renderer. Nodene bygges én gang; per bilde endres bare attributter.
 * Ingen filtre og ingen blandingsmoduser i standardkvalitet: skyggen er en mørk kopi av
 * baksiden, og dybden kommer fra vridningen.
 */
export class SvgRender {
  private noder: Noder[] = [];
  visEtiketter = false;

  constructor(rot: SVGElement, prefiks: string, baand: number, ekko: boolean, stopp: number) {
    rot.replaceChildren();
    const defs = el('defs');
        const gEkko = el('g', { class: 'r-ekko' });
    const gBaand = el('g', { class: 'r-baand' });
    const gEtikett = el('g', { class: 'r-etiketter' });
    for (let j = 0; j < baand; j++) {
      const id = `${prefiks}-b${j}`;
      const grad = el('linearGradient', { id: `${id}-g`, gradientUnits: 'userSpaceOnUse' });
      const st: SVGStopElement[] = [];
      for (let q = 0; q < stopp; q++) {
        const s = el('stop', { offset: String(q / (stopp - 1)) });
        grad.appendChild(s);
        st.push(s);
      }
      defs.appendChild(grad);
      // Hvert bånd tegnes som én gruppe (dekke, fyll, bakside, forside), så rekkefølgen
      // mellom båndene gir ekte overlapp.
      const gruppe = el('g', { 'data-node': `b${j}` });
      const dekke = el('path', { class: 'r-dekke' });
      const fyll = el('path', { class: 'r-flate' });
      const bakside = el('path', { fill: `url(#${id}-g)` });
      const skygge = el('path', { class: 'r-skygge' });
      const forside = el('path', { fill: `url(#${id}-g)` });
      gruppe.append(dekke, fyll, bakside, skygge, forside);
      gBaand.appendChild(gruppe);
      let ek: SVGPathElement | null = null;
      if (ekko) {
        ek = el('path', { class: 'r-ekkolinje', fill: 'none' });
        gEkko.appendChild(ek);
      }
      const etikett = el('text', { class: 'r-etikett' });
      etikett.textContent = `b${j}`;
      gEtikett.appendChild(etikett);
      this.noder.push({
        gruppe, grad, stopp: st, fyll, dekke, forside, bakside, skygge, ekko: ek, etikett,
        sist: { stopp: new Array(stopp).fill(''), skjult: false, fyll: -1, dekk: -1, vekt: -1, ekko: -1, bak: true },
      });
    }
    rot.append(defs, gEkko, gBaand, gEtikett);
  }

  tegn(bilde: Bilde, demp = 0): void {
    for (let j = 0; j < bilde.bands.length; j++) {
      const b = bilde.bands[j];
      const nd = this.noder[j];
      const skjult = b.vekt < 0.004;
      if (skjult !== nd.sist.skjult) {
        nd.gruppe.style.display = skjult ? 'none' : '';
        if (nd.ekko) nd.ekko.style.display = skjult ? 'none' : '';
        nd.sist.skjult = skjult;
        nd.sist.fyll = -1;
        nd.sist.ekko = -1;
      }
      nd.etikett.style.display = skjult || !this.visEtiketter ? 'none' : '';
      if (skjult) continue;
      const w = Math.round(b.vekt * (1 - demp) * 1000) / 1000;
      if (w !== nd.sist.vekt) {
        nd.gruppe.setAttribute('opacity', String(w));
        nd.sist.vekt = w;
      }
      const sider = ribbonSides(b.pts, b.corner, b.half, b.n);
      nd.forside.setAttribute('d', sider.front);
      const bak = sider.back.length > 0;
      if (bak) {
        nd.bakside.setAttribute('d', sider.back);
        nd.skygge.setAttribute('d', sider.back);
      }
      if (bak !== nd.sist.bak) {
        nd.bakside.style.display = nd.skygge.style.display = bak ? '' : 'none';
        nd.sist.bak = bak;
      }
      nd.grad.setAttribute('x1', b.gx1.toFixed(1));
      nd.grad.setAttribute('y1', b.gy1.toFixed(1));
      nd.grad.setAttribute('x2', b.gx2.toFixed(1));
      nd.grad.setAttribute('y2', b.gy2.toFixed(1));
      for (let q = 0; q < nd.stopp.length; q++) {
        if (b.stopp[q] !== nd.sist.stopp[q]) {
          nd.stopp[q].setAttribute('stop-color', b.stopp[q]);
          nd.sist.stopp[q] = b.stopp[q];
        }
      }
      // Flatefyll: senterlinjen lukket med Z. Bare meningsfull når endepunktene møtes.
      const fa = Math.round(b.fyll * w * 1000) / 1000;
      const da = Math.round(b.dekk * 100) / 100;
      const flate = fa > 0.003 || da > 0.01 ? centerPath(b.pts, b.corner, b.n, true) : '';
      if (da > 0.01) {
        nd.dekke.setAttribute('d', flate);
        if (da !== nd.sist.dekk) { nd.dekke.style.display = ''; nd.dekke.setAttribute('fill-opacity', String(da)); }
      } else if (nd.sist.dekk !== 0) nd.dekke.style.display = 'none';
      nd.sist.dekk = da > 0.01 ? da : 0;
      if (fa > 0.003) {
        nd.fyll.setAttribute('d', flate);
        if (nd.sist.fyll <= 0) nd.fyll.style.display = '';
        if (fa !== nd.sist.fyll) {
          nd.fyll.setAttribute('fill', b.stopp[2]);
          nd.fyll.setAttribute('fill-opacity', String(fa));
        }
      } else if (nd.sist.fyll !== 0) {
        nd.fyll.style.display = 'none';
      }
      nd.sist.fyll = fa > 0.003 ? fa : 0;

      if (nd.ekko) {
        const a = Math.round(b.ekkoAlfa * 100) / 100;
        if (a > 0.02) {
          nd.ekko.setAttribute('d', centerPath(b.ekko, b.corner, b.n, false));
          nd.ekko.setAttribute('stroke', b.stopp[3]);
          nd.ekko.setAttribute('stroke-opacity', String(a));
          if (nd.sist.ekko <= 0.02) nd.ekko.style.display = '';
        } else if (nd.sist.ekko !== 0) {
          nd.ekko.style.display = 'none';
        }
        nd.sist.ekko = a > 0.02 ? a : 0;
      }
      if (this.visEtiketter) {
        const k = Math.floor(b.n * 0.5);
        nd.etikett.setAttribute('x', (b.pts[k * 2] + 6).toFixed(0));
        nd.etikett.setAttribute('y', (b.pts[k * 2 + 1] - 6).toFixed(0));
        nd.etikett.textContent = `${b.id}${b.forelder ? '←' + b.forelder : ''}`;
      }
    }
  }
}

/**
 * Forvarsel: neste stasjons form som tynne konturer der den venter i dokumentet.
 * Geometrien settes bare når stasjonen skifter; per bilde endres bare opasitet.
 */
export class Forvarsel {
  private baner: SVGPathElement[] = [];
  private noekkel = '';
  constructor(g: SVGGElement, baand: number) {
    g.replaceChildren();
    for (let j = 0; j < baand; j++) {
      const p = el('path', { fill: 'none' });
      g.appendChild(p);
      this.baner.push(p);
    }
  }
  sett(noekkel: string, bilde: Bilde | null): void {
    if (noekkel === this.noekkel) return;
    this.noekkel = noekkel;
    for (let j = 0; j < this.baner.length; j++) {
      const b = bilde?.bands[j];
      if (!b || b.vekt < 0.05) { this.baner[j].setAttribute('d', ''); continue; }
      const lukket = Math.hypot(b.pts[0] - b.pts[b.n * 2 - 2], b.pts[1] - b.pts[b.n * 2 - 1]) < 2;
      this.baner[j].setAttribute('d', centerPath(b.pts, b.corner, b.n, lukket));
      this.baner[j].setAttribute('stroke', b.stopp[2]);
    }
  }
  nullstill(): void {
    this.noekkel = '';
  }
}
