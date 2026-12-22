/**
 * The Studio motif in motion (docs/design/studio.md, «Motivet»).
 *
 * Wide screens: one picture stays in view while the text scrolls past, and its
 * elements move from scene to scene with the scroll position. Narrow screens:
 * each section's own picture forms from the previous scene as it scrolls in.
 *
 * Progress is always read from the real scroll position. There is no loop:
 * a scroll or resize asks for one frame, and nothing runs while the page is
 * hidden or the motif is off screen. With reduced motion the pictures stay as
 * the server drew them.
 *
 * Depth: a picture on screen gets the class `er-dyp` and stands in real 3D
 * (five sheets, see Motiv.astro); `--sprang` opens the sheets while it changes.
 */
import { attributter, blandet, myk } from '@/lib/studio/geometri';
import { ANTALL, STANDARD, TEKST, alleScener, type Parametre } from '@/lib/studio/scener';

interface Bilde {
  el: HTMLElement;
  stier: SVGPathElement[];
  tekst: SVGTextElement | null;
  nr: number;
  seksjon: HTMLElement | null;
  tegnet: number;
  synlig: boolean;
}

const BRED = '(min-width: 960px)';

export function startStudioMotor(): void {
  const rot = document.querySelector<HTMLElement>('[data-studio]');
  if (!rot) return;
  const spor = rot.querySelector<HTMLElement>('[data-studio-spor]');
  const stille = matchMedia('(prefers-reduced-motion: reduce)');
  const bred = matchMedia(BRED);
  const parametre: Parametre = { ...STANDARD };
  let scener = alleScener(parametre);

  const bilder: Bilde[] = [...rot.querySelectorAll<HTMLElement>('[data-motiv]')].map((svg) => ({
    el: svg,
    stier: [...svg.querySelectorAll<SVGPathElement>('path[data-el]')],
    tekst: svg.querySelector<SVGTextElement>('text[data-el]'),
    nr: Number(svg.dataset.motivScene),
    seksjon: svg.closest<HTMLElement>('[data-scene]'),
    tegnet: Number(svg.dataset.motivScene),
    synlig: false,
  }));
  const scene = bilder.find((b) => b.el.dataset.motiv === 'scene') ?? null;
  const figurer = bilder.filter((b) => b !== scene);
  const seksjoner = spor ? [...spor.querySelectorAll<HTMLElement>('[data-scene]')] : [];
  const indeks = [...rot.querySelectorAll<HTMLAnchorElement>('[data-scene-lenke]')];

  function tegn(b: Bilde, f: number, tving = false): void {
    const k = Math.max(0, Math.min(ANTALL - 1, f));
    if (!tving && Math.abs(k - b.tegnet) < 0.0005) return;
    b.tegnet = k;
    const i = Math.min(ANTALL - 2, Math.floor(k));
    const t = k - i;
    const fra = scener[i]!;
    const til = scener[i + 1]!;
    b.stier.forEach((sti, n) => {
      const a = attributter(blandet(fra[n]!, til[n]!, t));
      for (const navn in a) sti.setAttribute(navn, a[navn]!);
    });
    b.tekst?.setAttribute('opacity', String(Math.max(0, 1 - Math.abs(k - TEKST.scene) * 2.5)));
    // the sheets stand furthest apart halfway between two scenes
    b.el.style.setProperty('--sprang', Math.sin(Math.PI * t).toFixed(3));
  }

  /** Scenes rest while their text is read and change in the gap between two texts. */
  function fraSeksjoner(): number {
    const midt = innerHeight * 0.52;
    let forrige = 0;
    for (let i = 0; i < seksjoner.length; i++) {
      const r = seksjoner[i]!.getBoundingClientRect();
      const senter = r.top + r.height / 2;
      if (midt <= senter) {
        if (i === 0) return 0;
        const u = (midt - forrige) / (senter - forrige);
        return i - 1 + myk((u - 0.3) / 0.4);
      }
      forrige = senter;
    }
    return seksjoner.length - 1;
  }

  /** A section's own picture: formed from the previous scene as it scrolls in. */
  function fraFigur(b: Bilde): number {
    if (b.nr === 0) return 0;
    const r = b.el.getBoundingClientRect();
    const t = (innerHeight * 0.98 - r.top) / (innerHeight * 0.5);
    return b.nr - 1 + myk(t);
  }

  const medScene = () => !!scene && bred.matches && !stille.matches;
  let iSyne = false;
  let venter = false;

  function oppdater(): void {
    venter = false;
    if (document.hidden) return;
    const scenemodus = medScene();
    if (scenemodus && scene && iSyne) {
      const f = fraSeksjoner();
      tegn(scene, f);
      const n = Math.round(f);
      for (const a of indeks) {
        if (Number(a.dataset.sceneLenke) === n) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      }
    }
    if (scene) scene.el.classList.toggle('er-dyp', scenemodus);
    for (const b of figurer) {
      // depth only for pictures that are on screen, so few layers are kept at a time
      b.el.classList.toggle('er-dyp', b.synlig && !stille.matches && !(scenemodus && !!spor?.contains(b.el)));
      if (!b.synlig) continue;
      // in the scene mode the track's own pictures are hidden behind the moving one
      if (scenemodus && spor?.contains(b.el)) continue;
      tegn(b, stille.matches ? b.nr : fraFigur(b));
    }
  }

  function be(): void {
    if (venter) return;
    venter = true;
    requestAnimationFrame(oppdater);
  }

  function modus(): void {
    rot!.classList.toggle('st--motor', medScene());
    for (const b of figurer) tegn(b, b.nr, true);
    be();
  }

  const ser = new IntersectionObserver(
    (oppforinger) => {
      for (const o of oppforinger) {
        if (o.target === spor) iSyne = o.isIntersecting;
        const b = figurer.find((x) => x.el === o.target);
        if (b) b.synlig = o.isIntersecting;
      }
      be();
    },
    { rootMargin: '10% 0px' },
  );
  if (spor) ser.observe(spor);
  for (const b of figurer) ser.observe(b.el);

  addEventListener('scroll', be, { passive: true });
  addEventListener('resize', be, { passive: true });
  document.addEventListener('visibilitychange', be);
  bred.addEventListener('change', modus);
  stille.addEventListener('change', modus);

  // A real control on the page: the slider in «Programvare» changes the drawn object.
  const glider = rot.querySelector<HTMLInputElement>('[data-studio-runding]');
  glider?.addEventListener('input', () => {
    parametre.runding = Number(glider.value) / Number(glider.max || 100);
    scener = alleScener(parametre);
    if (scene) scene.tegnet = -1;
    for (const b of figurer) {
      if (b.nr === 2 || b.nr === 3) tegn(b, stille.matches || !b.synlig ? b.nr : b.tegnet, true);
    }
    be();
  });

  modus();
}
