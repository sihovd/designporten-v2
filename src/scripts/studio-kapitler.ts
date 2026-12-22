/**
 * The chapters on the Studio front page (docs/design/studio.md, «The chapters»).
 *
 * Draws the thin orange thread through every chapter mark, fills it as the page
 * scrolls, and tells the rail and the small counter which chapter is on screen.
 * Without this script the page has its chapter marks and the rail's links, and
 * nothing else is missing. With reduced motion the thread is drawn whole and
 * stands still.
 */

const NS = 'http://www.w3.org/2000/svg';
const a = (n: number) => String(Math.round(n * 10) / 10);

type Punkt = [number, number];
/** A chapter mark: where the thread's dot sits, and how far down its heading block reaches. */
export type Knute = [x: number, y: number, bunn: number];

/**
 * One soft curve through the points. The thread stands upright at every point,
 * so it never leaves the span between two neighbours and never runs back up the page.
 */
export function trad(punkter: Punkt[]): string {
  if (punkter.length < 2) return '';
  let d = `M${a(punkter[0]![0])} ${a(punkter[0]![1])}`;
  for (let n = 1; n < punkter.length; n++) {
    const [x1, y1] = punkter[n - 1]!;
    const [x2, y2] = punkter[n]!;
    const midt = a((y1 + y2) / 2);
    d += x1 === x2 ? `V${a(y2)}` : `C${a(x1)} ${midt} ${a(x2)} ${midt} ${a(x2)} ${a(y2)}`;
  }
  return d;
}

/**
 * The points the thread passes: every chapter mark (`knuter`), and between two
 * marks one swing for about each screen of height, alternating between two
 * columns. After a mark the thread first runs down the margin beside the
 * chapter's heading block, so it does not cross the heading. On narrow screens
 * the swings are small and stay in the margin.
 */
export function tradpunkter(knuter: Knute[], bredde: number, slutt: number): Punkt[] {
  if (knuter.length === 0) return [];
  const smal = bredde < 960;
  const ut = smal ? [14, 6] : [bredde - 84, bredde * 0.47];
  const steg = smal ? 520 : 760;
  const punkter: Punkt[] = [];
  let side = 0;
  const siste = knuter[knuter.length - 1]!;
  const alle: Knute[] = [...knuter, [siste[0], slutt, slutt]];
  for (let i = 0; i < alle.length - 1; i++) {
    const [x1, y1, bunn] = alle[i]!;
    const y2 = alle[i + 1]![1];
    punkter.push([x1, y1]);
    // down the margin to the end of the heading block, at most halfway to the next mark
    const ned = Math.min(Math.max(bunn, y1), y1 + (y2 - y1) / 2);
    if (!smal && ned - y1 > 60) punkter.push([x1, ned]);
    // the last chapter holds the form: the thread ends in the margin beside it
    if (i === alle.length - 2) continue;
    const antall = Math.max(1, Math.round((y2 - ned) / steg) - 1);
    for (let n = 1; n <= antall; n++) {
      punkter.push([ut[side % 2]!, ned + ((y2 - ned) * n) / (antall + 1)]);
      side++;
    }
  }
  punkter.push([siste[0], slutt]);
  return punkter;
}

export function startStudioKapitler(): void {
  const rot = document.querySelector<HTMLElement>('[data-studio]');
  const svg = rot?.querySelector<SVGSVGElement>('[data-trad]');
  const bane = svg?.querySelector<SVGPathElement>('[data-tradbane]');
  const linje = svg?.querySelector<SVGPathElement>('[data-tradlinje]');
  const knutegruppe = svg?.querySelector<SVGGElement>('[data-tradknuter]');
  if (!rot || !svg || !bane || !linje || !knutegruppe) return;

  const merker = [...rot.querySelectorAll<HTMLElement>('[data-kapittelmerke]')];
  const lenker = [...rot.querySelectorAll<HTMLAnchorElement>('[data-kapittellenke]')];
  const teller = rot.querySelector<HTMLElement>('[data-kapittelteller]');
  const tellernr = teller?.querySelector<HTMLElement>('[data-kapittelnr]');
  if (merker.length === 0) return;

  const rolig = matchMedia('(prefers-reduced-motion: reduce)');
  let topp = 0;
  let hoyder: number[] = [];
  let knutehoyder: number[] = [];
  let nadd = -1;
  /** Length along the thread at each sampled height. */
  let oppslag: Punkt[] = [];
  let lengde = 0;
  let sirkler: SVGCircleElement[] = [];
  let gjeldende = -1;
  let venter = false;

  function mal(): void {
    // read everything first
    const r = rot!.getBoundingClientRect();
    const bredde = r.width;
    topp = r.top + scrollY;
    const knuter: Knute[] = merker.map((m) => {
      const b = m.getBoundingClientRect();
      const blokk = m.parentElement!.getBoundingClientRect();
      const kant = Math.min(22, Math.max(8, (b.left - r.left) / 2));
      return [b.left - r.left - kant, b.top - r.top + b.height / 2, blokk.bottom - r.top + 16];
    });
    // a chapter starts where its section starts (on narrow screens the picture can stand above the mark)
    knutehoyder = knuter.map((k) => k[1]);
    hoyder = merker.map((m) => (m.closest('section') ?? m).getBoundingClientRect().top - r.top);

    // then write
    const d = trad(tradpunkter(knuter, bredde, Math.min(r.height - 40, knuter[knuter.length - 1]![2])));
    bane!.setAttribute('d', d);
    linje!.setAttribute('d', d);
    lengde = linje!.getTotalLength();
    oppslag = [];
    let hoyest = -Infinity;
    for (let l = 0; l <= lengde; l += 48) {
      hoyest = Math.max(hoyest, linje!.getPointAtLength(l).y);
      oppslag.push([hoyest, l]);
    }
    oppslag.push([Infinity, lengde]);
    linje!.style.strokeDasharray = `${a(lengde)} ${a(lengde)}`;

    knutegruppe!.replaceChildren();
    sirkler = knuter.map(([x, y]) => {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', a(x));
      c.setAttribute('cy', a(y));
      c.setAttribute('r', '5');
      knutegruppe!.append(c);
      return c;
    });
    svg!.classList.add('er-tegnet');
    gjeldende = -1;
    nadd = -1;
    oppdater();
  }

  function oppdater(): void {
    venter = false;
    // the place on the page a little below the middle of the window
    const y = scrollY + innerHeight * 0.6 - topp;
    let nr = 0;
    for (let i = 0; i < hoyder.length; i++) if (hoyder[i]! <= y) nr = i;

    let l = lengde;
    if (!rolig.matches) {
      const treff = oppslag.find((o) => o[0] >= y);
      l = treff ? treff[1] : lengde;
    }
    linje!.style.strokeDashoffset = a(lengde - l);

    if (nr !== gjeldende) {
      gjeldende = nr;
      for (const lenke of lenker) {
        if (Number(lenke.dataset.kapittellenke) === nr + 1) lenke.setAttribute('aria-current', 'true');
        else lenke.removeAttribute('aria-current');
      }
      if (teller && tellernr) {
        tellernr.textContent = String(nr + 1).padStart(2, '0');
        teller.hidden = false;
      }
    }

    // a dot fills when the thread has reached it
    const antall = rolig.matches ? sirkler.length : knutehoyder.filter((h) => h <= y).length;
    if (antall !== nadd) {
      nadd = antall;
      sirkler.forEach((c, n) => c.classList.toggle('er-nadd', n < antall));
    }
  }

  function be(): void {
    if (venter) return;
    venter = true;
    requestAnimationFrame(oppdater);
  }

  // The page's height changes when fonts arrive, forms open and the window is resized.
  let malVenter = false;
  new ResizeObserver(() => {
    if (malVenter) return;
    malVenter = true;
    requestAnimationFrame(() => {
      malVenter = false;
      mal();
    });
  }).observe(rot);

  addEventListener('scroll', be, { passive: true });
  rolig.addEventListener('change', be);
  mal();
}
