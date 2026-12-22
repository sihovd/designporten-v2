/**
 * On every page: plays the rift when Side.astro has prepared it, and otherwise
 * fetches what it needs (the two rooms, about 1.4 MB, and the player) when the
 * page is done and idle, so that the way to the other area starts at once. Skipped
 * where the rift is not shown, on slow lines and with data saving. When the page
 * is left through the rift, it keeps a picture of the bit that is torn off.
 */
import { ROMFILER } from './filer';
import { lagreUtsnitt } from './utsnitt';

interface Linje {
  saveData?: boolean;
  effectiveType?: string;
}

const kan = 'PageRevealEvent' in window && 'DecompressionStream' in window;

function forvarm(): void {
  const linje = (navigator as Navigator & { connection?: Linje }).connection;
  const rolig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (rolig || linje?.saveData || /2g|3g/.test(linje?.effectiveType ?? '')) return;
  void import('./start').catch(() => undefined);
  for (const adresse of Object.values(ROMFILER).flat()) {
    void fetch(adresse, { priority: 'low' }).then(
      (s) => s.blob(),
      () => undefined,
    );
  }
}

if (window.dpRift) {
  const rift = window.dpRift;
  void import('./start').then(({ spill }) => spill(rift), rift.avbryt);
}
if (kan) {
  const naarLedig = () =>
    'requestIdleCallback' in window
      ? requestIdleCallback(forvarm, { timeout: 4000 })
      : setTimeout(forvarm, 1500);
  if (document.readyState === 'complete') naarLedig();
  else addEventListener('load', naarLedig, { once: true });
  // from Side.astro, which decides when the rift is used
  addEventListener('dp:rift', lagreUtsnitt);
}
