/**
 * Reisekontrolleren: leser nettleserens egen scrollposisjon (ingen kapring, ingen snapping),
 * gjør den om til posisjon på reisen og tegner. Løkken går bare når noe endrer seg.
 */
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource-variable/schibsted-grotesk';
import './stil/felles.css';
import './stil/reise.css';
import { lagDebug, DebugPanel } from './debug/panel';
import { Beroring } from './motor/beroring';
import { klem01, utKubisk } from './motor/easing';
import { hash, Motor, nyTilstand, Tilstand } from './motor/motor';
import { stasjon, STASJONER } from './motor/stasjoner';
import { ANTALL, N, Plass } from './motor/typer';
import { maal, Maaling } from './reise/layout';
import { Punkt, Tidslinje } from './reise/tidslinje';
import { lagTegner, Tegner } from './render/gl';
import { lagNavigasjon } from './ui/navigasjon';
import { lagSkjema } from './ui/skjema';

const rot = document.documentElement;
const sok = new URLSearchParams(location.search);
const lerret = document.getElementById('scene') as HTMLCanvasElement;
const bryter = document.getElementById('bevegelse') as HTMLButtonElement | null;

const nav = lagNavigasjon();
lagSkjema();

const motor = new Motor();
const tidslinje = new Tidslinje();
const tilstand = nyTilstand();
const ren = nyTilstand();
const beroring = new Beroring();
const punkt: Punkt = { i: 0, t: 0, u: 0 };
const ider = STASJONER.map((s) => s.id);

let tegner: Tegner | null = null;
let m: Maaling | null = null;
let bevegelse = rot.classList.contains('bevegelse');
let planlagt = 0;
let sistBilde = 0;
let tid = 0;
let aktivTil = 0;
let intro = sok.get('intro') === '0' ? 1 : 0;
let introStart = 0;
let kvalitet = sok.has('q') ? Number(sok.get('q')) : -1; // -1 = automatisk
let trinn = kvalitet >= 0 ? kvalitet : 0;
const tomgang = sok.get('idle') !== '0';
let debug: DebugPanel | null = null;
let aktivtKapittel = -1;
let harScrollet = false;
let brukerHarStyrt = false;

const bildetider: number[] = [];
let renderMs = 0;
let lange = 0;

function dpr(): number {
  const d = window.devicePixelRatio || 1;
  return Math.min(d, trinn === 0 ? 2 : trinn === 1 ? 1.5 : 1);
}

function maalPaaNytt(): void {
  m = maal(ider);
  motor.bygg(STASJONER, m.plasser);
  tidslinje.sett(m.sentre, m.vh);
  if (tegner) {
    lerret.style.height = `${m.vh}px`;
    tegner.storrelse(m.vw, m.vh, dpr());
  }
  be();
}

function kapittelVed(y: number): number {
  if (!m) return 0;
  let k = 0;
  for (let i = 0; i < m.kapitler.length; i++) if (m.kapitler[i].topp <= y) k = i;
  return k;
}

function oppdaterNav(): void {
  if (!m) return;
  const sy = window.scrollY;
  const maks = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const k = sy >= maks - 2 ? m.kapitler.length - 1 : kapittelVed(sy + m.vh * 0.42);
  nav.oppdater(k, klem01(sy / maks));
  if (k !== aktivtKapittel) {
    aktivtKapittel = k;
    // Adressen følger kapittelet, men bare etter at brukeren selv har scrollet, og uten ny historikk.
    if (harScrollet) {
      const id = m.kapitler[k]?.id;
      if (id && location.hash !== `#${id}`) {
        try {
          history.replaceState(history.state, '', k === 0 && sy < 4 ? location.pathname + location.search : `#${id}`);
        } catch {
          /* innebygd i en ramme som ikke tillater det: adressen står urørt */
        }
      }
    }
  }
}

/** Åpningen: punkt blir strek, strek blir port. Tidsstyrt én gang, bare øverst på siden. */
const kopi = new Float32Array(N * 2);
const kopiH = new Float32Array(N * 2);
function leggPaaIntro(t: Tilstand, andel: number): void {
  for (let b = 0; b < ANTALL; b++) {
    const f = t.baand[b];
    const rev = utKubisk(klem01(andel * 1.5 - (b % 9) * 0.045 - (b >= 9 ? 0.15 : 0)));
    if (rev >= 0.999) continue;
    kopi.set(f.c);
    kopiH.set(f.h);
    const bred = klem01(rev * 2.2);
    for (let j = 0; j < N; j++) {
      const s = 0.5 + (j / (N - 1) - 0.5) * rev;
      const x = s * (N - 1);
      const j0 = Math.floor(x);
      const j1 = Math.min(N - 1, j0 + 1);
      const w = x - j0;
      f.c[j * 2] = kopi[j0 * 2] * (1 - w) + kopi[j1 * 2] * w;
      f.c[j * 2 + 1] = kopi[j0 * 2 + 1] * (1 - w) + kopi[j1 * 2 + 1] * w;
      f.h[j * 2] = (kopiH[j0 * 2] * (1 - w) + kopiH[j1 * 2] * w) * bred;
      f.h[j * 2 + 1] = (kopiH[j0 * 2 + 1] * (1 - w) + kopiH[j1 * 2 + 1] * w) * bred;
    }
  }
}

function be(): void {
  if (!planlagt && bevegelse && tegner && !document.hidden) planlagt = requestAnimationFrame(bilde);
}

function bilde(naa: number): void {
  planlagt = 0;
  if (!bevegelse || !tegner || !m) return;
  const dt = sistBilde ? Math.min(0.1, (naa - sistBilde) / 1000) : 0.016;
  if (sistBilde) {
    bildetider.push(naa - sistBilde);
    if (bildetider.length > 240) bildetider.shift();
  }
  sistBilde = naa;

  const sy = window.scrollY;
  tidslinje.finn(sy + m.vh * 0.5, punkt);
  const lever = tomgang && !(debug && debug.pauseTomgang());
  if (lever && naa < aktivTil) tid += dt;
  const e = Math.max(0.5, Math.min(1.15, m.vw / 1440));
  const t0 = performance.now();
  motor.evaluer(punkt.i, punkt.t, sy / 420, lever ? tid : 0, 1, e, tilstand);

  let mer = lever && naa < aktivTil;
  if (intro < 1) {
    if (!introStart) introStart = naa;
    intro = klem01((naa - introStart) / 2200);
    leggPaaIntro(tilstand, intro);
    mer = true;
  }
  if (beroring.energi > 0.4) {
    beroring.steg(tilstand, dt, naa, sy);
    mer = mer || beroring.energi > 0.4;
  }
  tegner.tegn(tilstand, m.vw, m.vh, sy, trinn < 2);
  renderMs = renderMs * 0.9 + (performance.now() - t0) * 0.1;

  oppdaterNav();
  if (debug) visDebug();
  tilpassKvalitet();
  if (mer) be();
  else sistBilde = 0;
}

function prosentil(a: number[], p: number): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(s.length * p))];
}

/** Trapp ned oppløsningen (og til slutt skyggene) hvis bildene blir trege. Aldri geometrien først. */
let sistSjekk = 0;
function tilpassKvalitet(): void {
  if (kvalitet >= 0 || bildetider.length < 90) return;
  const naa = performance.now();
  if (naa - sistSjekk < 2500) return;
  sistSjekk = naa;
  if (prosentil(bildetider, 0.75) > 30 && trinn < 2 && m && tegner) {
    trinn++;
    bildetider.length = 0;
    tegner.storrelse(m.vw, m.vh, dpr());
  }
}

function renHash(): string {
  if (!m) return '';
  const p: Punkt = { i: 0, t: 0, u: 0 };
  tidslinje.finn(window.scrollY + m.vh * 0.5, p);
  motor.evaluer(p.i, p.t, window.scrollY / 420, 0, 1, Math.max(0.5, Math.min(1.15, m.vw / 1440)), ren);
  return hash(ren);
}

function visDebug(): void {
  if (!debug || !m) return;
  debug.vis({
    kapittel: m.kapitler[Math.max(0, aktivtKapittel)]?.id ?? '',
    global: tidslinje.global(punkt), lokal: punkt.u,
    segment: `${ider[punkt.i]} → ${ider[Math.min(ider.length - 1, punkt.i + 1)]}`, t: punkt.t,
    p50: prosentil(bildetider, 0.5), p95: prosentil(bildetider, 0.95), render: renderMs,
    kvalitet: `${trinn}${kvalitet < 0 ? ' (auto)' : ''} · dpr ${dpr().toFixed(2)}`, hash: renHash(), lange,
  });
}

function vekk(): void {
  aktivTil = performance.now() + 20000;
  be();
}

function settBevegelse(paa: boolean, lagre: boolean): void {
  bevegelse = paa && !!tegner;
  rot.classList.toggle('bevegelse', bevegelse);
  rot.classList.toggle('stille', !bevegelse);
  if (bryter) {
    bryter.setAttribute('aria-pressed', String(bevegelse));
    const t = bryter.querySelector('.bryter-tilstand');
    if (t) t.textContent = bevegelse ? ' på' : ' av';
  }
  if (lagre) {
    try {
      localStorage.setItem('studio-bevegelse', bevegelse ? 'paa' : 'av');
    } catch {
      /* privat modus: valget gjelder bare denne visningen */
    }
  }
  if (bevegelse) {
    intro = 1;
    maalPaaNytt();
    vekk();
  } else {
    oppdaterStille();
  }
}

/** Stille modus: ingen tegning, men navigasjonen følger fortsatt med. */
function oppdaterStille(): void {
  if (!m) m = maal(ider);
  oppdaterNav();
}

function start(): void {
  tegner = lagTegner(lerret);
  if (!tegner) {
    // Ingen WebGL: siden er komplett i stille modus med ferdige bilder.
    settBevegelse(false, false);
  } else if (bryter) {
    bryter.hidden = false;
    bryter.addEventListener('click', () => settBevegelse(!bevegelse, true));
  }
  if (window.scrollY > 40 || location.hash) intro = 1;
  m = maal(ider);
  if (bevegelse) settBevegelseStart();
  else settBevegelse(false, false);

  window.addEventListener('scroll', () => {
    harScrollet = true;
    if (bevegelse) vekk();
    else oppdaterStille();
  }, { passive: true });

  let sistBredde = m.vw;
  let sistHoyde = m.vh;
  let ventNy = 0;
  const nyLayout = (): void => {
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    // Mobilens adressefelt endrer høyden litt mens man scroller: ikke bygg om for det.
    const liteHopp = vw === sistBredde && Math.abs(vh - sistHoyde) < 130 && vw < 900;
    if (liteHopp) return;
    sistBredde = vw;
    sistHoyde = vh;
    if (bevegelse) maalPaaNytt();
    else { m = maal(ider); oppdaterNav(); }
  };
  window.addEventListener('resize', nyLayout);
  // Skrifter og bilder kan flytte ankrene etter første måling.
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(ventNy);
    ventNy = requestAnimationFrame(() => {
      if (bevegelse) maalPaaNytt();
      else { m = maal(ider); oppdaterNav(); }
    });
  });
  ro.observe(document.querySelector('main') as Element);
  // Dyplenker: skrifter som lastes flytter innholdet etter nettleserens første hopp. Hold målet
  // til brukeren selv tar styringen.
  const tilMaal = (): void => {
    if (brukerHarStyrt || location.hash.length < 2) return;
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!el) return;
    const topp = el.getBoundingClientRect().top;
    const oensket = parseFloat(getComputedStyle(rot).scrollPaddingTop) || 0;
    if (Math.abs(topp - oensket) > 4) window.scrollBy({ top: topp - oensket, behavior: 'instant' });
  };
  for (const h of ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const) window.addEventListener(h, () => { brukerHarStyrt = true; }, { passive: true, once: true });
  const lastetFraHash = location.hash.length > 1 && performance.getEntriesByType('navigation').every((n) => (n as PerformanceNavigationTiming).type !== 'back_forward' && (n as PerformanceNavigationTiming).type !== 'reload');
  document.fonts?.ready.then(() => {
    if (bevegelse) maalPaaNytt();
    if (lastetFraHash) tilMaal();
  });
  if (lastetFraHash) window.addEventListener('load', () => { tilMaal(); setTimeout(tilMaal, 300); });

  window.addEventListener('pointermove', (e) => {
    if (!bevegelse || e.pointerType === 'touch') return;
    beroring.flytt(e.clientX, e.clientY, performance.now());
    vekk();
  }, { passive: true });
  window.addEventListener('touchmove', (e) => {
    if (!bevegelse || !e.touches.length) return;
    beroring.flytt(e.touches[0].clientX, e.touches[0].clientY, performance.now());
    vekk();
  }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) vekk(); });
  lerret.addEventListener('webglcontextrestored', () => location.reload());
  lerret.addEventListener('webglcontextlost', () => settBevegelse(false, false));

  if (sok.get('debug') === '1' || location.hash === '#debug') {
    debug = lagDebug((andel) => {
      const maks = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo({ top: andel * maks, behavior: 'instant' });
    });
    try {
      new PerformanceObserver((l) => { lange += l.getEntries().length; }).observe({ entryTypes: ['longtask'] });
    } catch {
      /* longtask støttes ikke overalt */
    }
  }
  oppdaterNav();
}

function settBevegelseStart(): void {
  if (bryter) bryter.setAttribute('aria-pressed', 'true');
  maalPaaNytt();
  vekk();
}

/** Stillbilde av én stasjon (brukes av skript/stillbilder.mjs til bildene i stille modus). */
function still(id: string, w: number, h: number, innfelt: [number, number, number, number]): string {
  const l = document.createElement('canvas');
  const tg = lagTegner(l);
  if (!tg) return '';
  const p: Plass = { r: { x: w * innfelt[0], y: h * innfelt[1], w: w * innfelt[2], h: h * innfelt[3] }, vw: w, vh: h * 0.62, smal: false };
  const mo = new Motor();
  mo.bygg([stasjon(id)], [p]);
  const t = nyTilstand();
  mo.evaluer(0, 0, 0, 0, 0, Math.max(0.5, Math.min(1.15, w / 1440)), t);
  // Landskapsbåndene fyller hele visningen og ville blitt kuttet i bildekanten: de er ikke med i stillbildet.
  for (const f of t.baand) if (f.z < 0 && f.glans > 0.5) f.a.fill(0);
  tg.storrelse(w, h, 2);
  tg.tegn(t, w, h, 0, true);
  return l.toDataURL('image/webp', 0.84);
}

declare global {
  interface Window {
    __reise: {
      hash: () => string; punkt: () => Punkt; stasjoner: string[]; still: typeof still;
      maaling: () => { p50: number; p95: number; render: number; trinn: number; bilder: number };
      nullstillMaaling: () => void; bevegelse: () => boolean;
    };
  }
}
window.__reise = {
  hash: renHash,
  punkt: () => ({ ...punkt }),
  stasjoner: ider,
  still,
  maaling: () => ({ p50: prosentil(bildetider, 0.5), p95: prosentil(bildetider, 0.95), render: renderMs, trinn, bilder: bildetider.length }),
  nullstillMaaling: () => { bildetider.length = 0; },
  bevegelse: () => bevegelse,
};

start();
