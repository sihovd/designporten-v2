/**
 * Plays the rift on the browser's own page transition from Print to Studio
 * (docs/design/studio.md, «The rift»). Side.astro has already put the canvas in
 * the new page and is holding the picture of the Print page; this module moves
 * the two page pictures and draws the tear and the two rooms, 4 seconds, then leaves
 * nothing behind. Any press, key or scroll goes straight to the page.
 */
import { kamera, sidematrise, synlig, VARIGHET, type Flate } from './bane';
import { hentRom } from './rom';
import { lagTegner } from './tegner';
import { ROMFILER } from './filer';
import { hentUtsnitt } from './utsnitt';

export interface Rift {
  overgang: ViewTransition;
  lerret: HTMLCanvasElement;
  /** Give up and use the short transition instead. */
  avbryt: () => void;
  startet?: boolean;
}

declare global {
  interface Window {
    dpRift?: Rift;
  }
}

/** Most canvas pixels per CSS pixel, and the least it is lowered to on a slow phone. */
const TETTHET = 1.35;
const MINST = 0.5;

/** How long the Print page may stand still while the rooms are fetched. forvarm.ts has normally done it already. */
const VENTETID = 1000;

const rot = document.documentElement;
const bilde = (navn: string) => `::view-transition-${navn}`;

function flateAv(): Flate {
  // the picture of the page, which on phones may be taller than the window
  const s = getComputedStyle(rot, bilde('group(root)'));
  return { bredde: parseFloat(s.width) || innerWidth, hoyde: parseFloat(s.height) || innerHeight };
}

async function spill(rift: Rift): Promise<void> {
  const { overgang } = rift;
  // from the first moment, also while the studio is being fetched
  const hopp = () => overgang.skipTransition();
  const hendelser = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const;
  for (const h of hendelser) addEventListener(h, hopp, { passive: true });
  const slutt = () => {
    for (const h of hendelser) removeEventListener(h, hopp);
  };
  overgang.finished.then(slutt, slutt);

  const bit = hentUtsnitt();
  const rom = await Promise.race([
    Promise.all([hentRom(...ROMFILER.print), hentRom(...ROMFILER.studio)]).catch(() => null),
    new Promise<null>((ferdig) => setTimeout(ferdig, VENTETID, null)),
  ]);
  // given up, or skipped, while waiting
  if (window.dpRift !== rift) return;
  const tegner =
    rom &&
    lagTegner(
      rift.lerret,
      { print: rom[0], studio: rom[1] },
      await bit,
      new URLSearchParams(location.search).has('rift'),
    );
  if (!tegner) return rift.avbryt();
  rift.startet = true;
  try {
    await overgang.ready;
  } catch {
    return tegner.frigi();
  }

  const flate = flateAv();
  // paused animations, set by hand each frame, so pages and canvas always agree
  const sider = (['print', 'studio'] as const).map((side) => {
    const animasjon = rot.animate([], {
      pseudoElement: bilde(side === 'print' ? 'old(root)' : 'new(root)'),
      duration: VARIGHET,
      fill: 'both',
    });
    animasjon.pause();
    return { side, animasjon, effekt: animasjon.effect as KeyframeEffect };
  });

  let ramme: number;
  let forste = 0;
  let sist = 0;
  let tid = 0;
  let trege = 0;
  let tetthet = Math.min(devicePixelRatio || 1, TETTHET);
  tegner.settTetthet(tetthet);

  const steg = (naa: number) => {
    const gikk = sist ? naa - sist : 0;
    sist = naa;
    forste ||= naa;
    // far too slow (no graphics card): show the page instead
    if (naa - forste > VARIGHET * 1.5) return hopp();
    // a hitch while the page loads must not make the camera jump
    tid += Math.min(gikk, 50);
    // too slow: fewer pixels, at once when it is far off
    if (gikk > 26 && tetthet > MINST && (++trege % 4 === 0 || (gikk > 45 && trege % 2 === 0))) {
      tetthet = Math.max(MINST, tetthet * (gikk > 45 ? 0.6 : 0.75));
      tegner.settTetthet(tetthet);
    }
    const t = Math.min(1, tid / VARIGHET);
    const k = kamera(t, flate);
    const vist = [synlig(k, flate, 'print'), synlig(k, flate, 'studio')] as const;
    for (const { side, effekt } of sider) {
      const vises = vist[side === 'print' ? 0 : 1];
      const transform = vises ? sidematrise(k, flate, side) : 'none';
      const n = { transform, opacity: vises ? 1 : 0 };
      effekt.setKeyframes([n, n]);
    }
    tegner.tegn(k, flate, t, vist);
    if (t < 1) ramme = requestAnimationFrame(steg);
    else for (const { animasjon } of sider) animasjon.cancel();
    if (t >= 1) hopp();
  };
  ramme = requestAnimationFrame(steg);

  await overgang.finished.catch(() => undefined);
  cancelAnimationFrame(ramme);
  tegner.frigi();
}

if (window.dpRift) void spill(window.dpRift);
