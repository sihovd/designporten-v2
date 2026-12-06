import './stil/felles.css';
import './stil/reise.css';
import { PALETTES, Palette } from './farge/oklch';
import { BAAND } from './motor/tilstander';
import { Motor, STOPP, STASJONER } from './motor/motor';
import { Bilde, Kvalitet, Posisjon } from './motor/typer';
import { Forvarsel, SvgRender, el } from './render/svg';
import { Maaling, maal } from './reise/layout';
import { Hold, lagHold, posisjon } from './reise/tidslinje';
import { Navigasjon } from './ui/navigasjon';
import { initSkjema } from './ui/skjema';
import { smooth } from './motor/easing';

const NIVAAER: Kvalitet[] = [
  { punkter: 128, ekko: 1 },
  { punkter: 96, ekko: 1 },
  { punkter: 72, ekko: 0 },
];

const html = document.documentElement;
const scene = document.getElementById('scene') as unknown as SVGSVGElement;
const kamera = document.getElementById('kamera') as unknown as SVGGElement;
const baandG = document.getElementById('baand') as unknown as SVGGElement;
const forvarselG = document.getElementById('forvarsel') as unknown as SVGGElement;
const still = document.getElementById('stillbilde') as unknown as SVGSVGElement;
const bryter = document.getElementById('bevegelse') as HTMLButtonElement;
const params = new URLSearchParams(location.search);

let modus: 'bevegelse' | 'stille' = html.classList.contains('bevegelse') ? 'bevegelse' : 'stille';
let palette: Palette = PALETTES[0];
let nivaa = 0;
let autoNivaa = true;
let m: Maaling;
let motor: Motor;
let render: SvgRender;
let forvarsel: Forvarsel;
let hold: Hold[] = [];
let pos: Posisjon = { i: 0, t: 0, u: 0 };
let sistPos = '';
let sistY = -1;
let tid = 0;
let sistT = 0;
let raf = 0;
let maaTegne = true;
let idlePaa = params.get('idle') !== '0';
let sistAktivitet = performance.now();
let intro = 1;
let introStart = 0;
const nav = new Navigasjon();
const peker = { cx: 0, cy: 0, vil: 0, at: 0, finger: false };
const hoverMaal = [0, 0, 0, 0];
const hoverNaa = [0, 0, 0, 0];
const deltas = new Float32Array(120);
const cpus = new Float32Array(120);
let di = 0;
let trege = 0;
const bildeCb: ((info: { pos: Posisjon; bilde: Bilde; y: number }) => void)[] = [];

function startNivaa(): number {
  const q = params.get('q');
  if (q !== null && NIVAAER[+q]) {
    autoNivaa = false;
    return +q;
  }
  const liten = Math.min(window.innerWidth, window.innerHeight) < 600;
  return liten || (navigator.hardwareConcurrency || 4) <= 4 ? 1 : 0;
}

/** Bygg motor, hold og renderer på nytt etter en ny måling. */
function bygg(): void {
  m = maal();
  const tier = NIVAAER[nivaa];
  motor = new Motor(m.oppsett, m.stasjoner, modus === 'stille' ? { punkter: 128, ekko: 0 } : tier, palette, intro);
  motor.idleGain = idlePaa ? 1 : 0;
  hold = lagHold(m.stasjoner.map((s) => s.rect), motor.stasjoner.map((s) => s.hvile), m.oppsett.vh, m.maksScroll);
  if (modus === 'bevegelse') {
    scene.setAttribute('viewBox', `0 0 ${m.oppsett.w} ${m.oppsett.vh}`);
    render = new SvgRender(baandG, 'r', BAAND, tier.ekko > 0, STOPP);
    forvarsel = new Forvarsel(forvarselG, BAAND);
    sistY = -1;
    sistPos = '';
    maaTegne = true;
    vekk();
  } else {
    tegnStille();
  }
  nav.oppdater(window.scrollY, m.oppsett.vh, m.kapitler, m.maksScroll);
}

/** Stille: en komplett, vanlig side. Hver stasjon tegnes én gang der den hører hjemme. */
function tegnStille(): void {
  still.setAttribute('viewBox', `0 0 ${m.oppsett.w} ${m.dokH}`);
  still.style.height = `${m.dokH}px`;
  still.replaceChildren();
  motor.stasjoner.forEach((_s, i) => {
    const g = el('g');
    still.appendChild(g);
    const r = new SvgRender(g, `s${i}`, BAAND, false, STOPP);
    r.tegn(motor.stillbilde(i));
  });
}

function settPos(y: number): void {
  pos = posisjon(y, hold);
}

function loop(naa: number): void {
  raf = 0;
  if (modus !== 'bevegelse' || document.hidden) return;
  const dt = sistT ? Math.min(100, naa - sistT) : 16.7;
  sistT = naa;
  const stille = naa - sistAktivitet > 6000;
  if (idlePaa && !stille) tid += dt / 1000;

  // Intro ved første besøk på toppen: punkt → strek → portal → forgrening (tid, ikke scroll).
  if (intro < 1) {
    intro = Math.min(1, (naa - introStart) / 2600);
    motor.g.intro = intro;
    maaTegne = true;
  }

  const y = window.scrollY;
  if (y !== sistY) {
    kamera.setAttribute('transform', `translate(0 ${-y})`);
    nav.oppdater(y, m.oppsett.vh, m.kapitler, m.maksScroll);
    sistY = y;
  }
  settPos(y);
  const pk = `${pos.i}|${pos.t.toFixed(5)}|${pos.u.toFixed(5)}`;
  if (pk !== sistPos) { maaTegne = true; sistPos = pk; }

  // Lokal respons: peker (dokumentkoordinater) og hover på fagene, glattet i tid.
  const k = 1 - Math.exp(-dt / 140);
  if (peker.finger && naa - peker.at > 1200) peker.vil = 0;
  if (naa - peker.at > 9000) peker.vil = 0;
  const kp = 1 - Math.exp(-dt / 50);
  const px = peker.cx;
  const py = peker.cy + y;
  const nx = motor.peker.x + (px - motor.peker.x) * kp;
  const ny = motor.peker.y + (py - motor.peker.y) * kp;
  const lim = 1400;
  motor.peker.vx = Math.max(-lim, Math.min(lim, ((nx - motor.peker.x) / dt) * 1000));
  motor.peker.vy = Math.max(-lim, Math.min(lim, ((ny - motor.peker.y) / dt) * 1000));
  motor.peker.x = nx;
  motor.peker.y = ny;
  motor.dt = dt / 1000;
  motor.peker.gain += (peker.vil * (idlePaa ? 1 : 0) - motor.peker.gain) * k;
  const rom = motor.rom;
  let hoverAktiv = false;
  for (let i = 0; i < 4; i++) {
    const v = hoverNaa[i] + (hoverMaal[i] - hoverNaa[i]) * k;
    hoverNaa[i] = Math.abs(v - hoverMaal[i]) < 0.002 ? hoverMaal[i] : v;
    if (hoverNaa[i] !== hoverMaal[i]) hoverAktiv = true;
    if (rom) rom.hover[i] = hoverNaa[i];
  }
  const fysikk = motor.aktiv();
  const idleLever = idlePaa && !stille;
  if (hoverAktiv || fysikk || idleLever) maaTegne = true;

  if (maaTegne) {
    maaTegne = false;
    const t0 = performance.now();
    const bilde = motor.evaluate(pos, tid);
    render.tegn(bilde);
    oppdaterForvarsel();
    cpus[di] = performance.now() - t0;
    deltas[di] = dt;
    di = (di + 1) % deltas.length;
    // Adaptiv kvalitet: vedvarende trege bilder ⇒ færre punkter og ingen ekko.
    if (autoNivaa && nivaa < NIVAAER.length - 1) {
      trege = dt > 24 ? trege + 1 : Math.max(0, trege - 2);
      if (trege > 45) {
        trege = 0;
        nivaa++;
        bygg();
      }
    }
    for (const cb of bildeCb) cb({ pos, bilde, y });
  }
  if (intro < 1 || idleLever || fysikk || hoverAktiv || naa - sistAktivitet < 400) raf = requestAnimationFrame(loop);
  else sistT = 0;
}

/** Neste stasjons form venter som tynne konturer der den hører hjemme i dokumentet. */
function oppdaterForvarsel(): void {
  const neste = pos.i + 1;
  if (neste >= motor.stasjoner.length) {
    forvarselG.style.opacity = '0';
    return;
  }
  forvarsel.sett(`${neste}`, motor.stillbilde(neste));
  const v = pos.t > 0
    ? 0.5 * smooth(0, 0.2, pos.t) * (1 - smooth(0.45, 0.85, pos.t))
    : 0.32 * smooth(0.55, 1, pos.u);
  forvarselG.style.opacity = v.toFixed(3);
}

function vekk(): void {
  sistAktivitet = performance.now();
  if (!raf && modus === 'bevegelse' && !document.hidden) raf = requestAnimationFrame(loop);
}

function settBryter(): void {
  bryter.setAttribute('aria-pressed', String(modus === 'bevegelse'));
  bryter.innerHTML = `Bevegelse<span class="bryter-tilstand"> ${modus === 'bevegelse' ? 'på' : 'av'}</span>`;
}

function settModus(neste: 'bevegelse' | 'stille', lagre: boolean): void {
  // Behold stedet i teksten: samme kapittel og samme andel inn i det.
  const y = window.scrollY;
  const kap = m?.kapitler.find((k) => y + 1 >= k.topp && y < k.topp + k.hoyde);
  const andel = kap ? (y - kap.topp) / kap.hoyde : 0;
  modus = neste;
  html.classList.toggle('bevegelse', neste === 'bevegelse');
  html.classList.toggle('stille', neste === 'stille');
  settBryter();
  if (lagre) {
    try { localStorage.setItem('studio-bevegelse', neste === 'bevegelse' ? 'paa' : 'av'); } catch { /* privat modus */ }
  }
  intro = 1;
  bygg();
  if (kap) {
    const ny = m.kapitler.find((k) => k.id === kap.id)!;
    window.scrollTo({ top: ny.topp + andel * ny.hoyde, behavior: 'instant' as ScrollBehavior });
  }
}

// ---------- Oppstart ----------
nivaa = modus === 'bevegelse' ? startNivaa() : 0;
bryter.hidden = false;
settBryter();
bryter.addEventListener('click', () => settModus(modus === 'bevegelse' ? 'stille' : 'bevegelse', true));
initSkjema();

const rolig = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if (modus === 'bevegelse' && window.scrollY < 40 && !location.hash && !rolig && params.get('intro') !== '0') {
  intro = 0;
  introStart = performance.now() + 250;
}
bygg();

window.addEventListener('scroll', vekk, { passive: true });
let brukerHarScrollet = false;
for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown']) window.addEventListener(ev, () => { brukerHarScrollet = true; }, { passive: true, once: true });
let rt = 0;
let sistB = window.innerWidth;
let sistH = window.innerHeight;
window.addEventListener('resize', () => {
  clearTimeout(rt);
  rt = window.setTimeout(() => {
    // Mobilens adressefelt endrer bare høyden litt: ikke mål på nytt for det.
    const db = Math.abs(window.innerWidth - sistB);
    const dh = Math.abs(window.innerHeight - sistH);
    if (db < 2 && dh < 130 && matchMedia('(pointer: coarse)').matches) return;
    sistB = window.innerWidth;
    sistH = window.innerHeight;
    bygg();
  }, 120);
});
// Innholdet kan endre høyde (skrift, skjemastatus): mål på nytt, men ikke per bilde.
let ro = 0;
let sistDokH = document.documentElement.scrollHeight;
new ResizeObserver(() => {
  const h = document.documentElement.scrollHeight;
  if (Math.abs(h - sistDokH) < 2) return;
  sistDokH = h;
  clearTimeout(ro);
  ro = window.setTimeout(bygg, 150);
}).observe(document.getElementById('innhold')!);
document.fonts?.ready.then(() => {
  bygg();
  // Dypkobling: land på kapittelet etter at skriftene har satt layouten, så glatt scroll.
  const maal = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
  const nav0 = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  // Ved refresh og tilbake/frem gjenoppretter nettleseren selv posisjonen.
  if (maal && !brukerHarScrollet && (!nav0 || nav0.type === 'navigate')) maal.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
  requestAnimationFrame(() => html.classList.add('glatt'));
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) vekk(); });

const rør = (x: number, y: number, ny: boolean, finger: boolean): void => {
  if (ny || peker.vil === 0) {
    motor.peker.x = x;
    motor.peker.y = y + window.scrollY;
  }
  peker.cx = x;
  peker.cy = y;
  peker.vil = 1;
  peker.at = performance.now();
  peker.finger = finger;
  vekk();
};
window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') rør(e.clientX, e.clientY, false, false); }, { passive: true });
html.addEventListener('mouseleave', () => { peker.vil = 0; });
window.addEventListener('touchstart', (e) => rør(e.touches[0].clientX, e.touches[0].clientY, true, true), { passive: true });
window.addEventListener('touchmove', (e) => rør(e.touches[0].clientX, e.touches[0].clientY, false, true), { passive: true });
document.querySelectorAll<HTMLElement>('[data-fag]').forEach((li) => {
  const i = +li.dataset.fag!;
  const sett = (v: number) => () => { hoverMaal[i] = v; vekk(); };
  li.addEventListener('pointerenter', sett(1));
  li.addEventListener('pointerleave', sett(0));
  li.addEventListener('focusin', sett(1));
  li.addEventListener('focusout', sett(0));
});

// ---------- Test- og feilsøkingsgrensesnitt ----------
export interface StudioApi {
  pos(): Posisjon;
  hash(y?: number): string;
  hold(): { id: string; a: number; b: number }[];
  modus(): string;
  setIdle(paa: boolean): void;
  setLabels(paa: boolean): void;
  setPalette(navn: string): void;
  setQuality(n: number): void;
  stats(): { snitt: number; p95: number; p50: number; fps: number; motor: number; punkter: number; ekko: number; auto: boolean };
  onFrame(cb: (info: { pos: Posisjon; bilde: Bilde; y: number }) => void): void;
  kapittel(): string;
  global(): number;
}
const api: StudioApi = {
  pos: () => posisjon(window.scrollY, hold),
  hash: (y) => motor.hash(posisjon(y ?? window.scrollY, hold)),
  hold: () => hold.map((h, i) => ({ id: m.stasjoner[i].id, a: Math.round(h.a), b: Math.round(h.b) })),
  modus: () => modus,
  setIdle(paa) { idlePaa = paa; motor.idleGain = paa ? 1 : 0; maaTegne = true; vekk(); },
  setLabels(paa) { render.visEtiketter = paa; maaTegne = true; vekk(); },
  setPalette(navn) { palette = PALETTES.find((p) => p.name === navn) ?? PALETTES[0]; bygg(); },
  setQuality(n) { autoNivaa = n < 0; nivaa = n < 0 ? startNivaa() : Math.min(NIVAAER.length - 1, n); bygg(); },
  stats() {
    const s = Array.from(deltas).filter((v) => v > 0).sort((a, b) => a - b);
    const snitt = s.reduce((a, b) => a + b, 0) / Math.max(1, s.length);
    const c = Array.from(cpus).filter((v) => v > 0);
    return {
      snitt, p50: s[Math.floor(s.length * 0.5)] ?? 0, p95: s[Math.floor(s.length * 0.95)] ?? 0, fps: snitt ? 1000 / snitt : 0,
      motor: c.reduce((a, b) => a + b, 0) / Math.max(1, c.length), punkter: NIVAAER[nivaa].punkter, ekko: NIVAAER[nivaa].ekko, auto: autoNivaa,
    };
  },
  onFrame: (cb) => { bildeCb.push(cb); },
  kapittel: () => nav.aktivtKapittel,
  global: () => window.scrollY / (m?.maksScroll || 1),
};
(window as unknown as { __studio: StudioApi }).__studio = api;
export const stasjonsnavn = (id: string): string => STASJONER[id]?.navn ?? id;

if (params.get('debug') === '1' || location.hash === '#debug') {
  import('./debug/panel').then((d) => d.initDebug(api));
}
