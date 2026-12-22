/**
 * On the Print pages: fetches the two rooms of the rift (about 1.1 MB) when the
 * page is done and idle, so that the way to Studio starts at once, and keeps a
 * picture of the bit of the page that is torn off. Skipped where the rift is
 * not shown, on slow lines and with data saving.
 */
import { ROMFILER } from './filer';
import { lagreUtsnitt } from './utsnitt';

interface Linje {
  saveData?: boolean;
  effectiveType?: string;
}

const rolig = matchMedia('(prefers-reduced-motion: reduce)');
const kan = 'PageRevealEvent' in window && 'DecompressionStream' in window;

function forvarm(): void {
  const linje = (navigator as Navigator & { connection?: Linje }).connection;
  if (rolig.matches || linje?.saveData || /2g|3g/.test(linje?.effectiveType ?? '')) return;
  for (const adresse of Object.values(ROMFILER).flat()) {
    void fetch(adresse, { priority: 'low' }).then(
      (s) => s.blob(),
      () => undefined,
    );
  }
}

if (kan) {
  const naarLedig = () =>
    'requestIdleCallback' in window
      ? requestIdleCallback(forvarm, { timeout: 4000 })
      : setTimeout(forvarm, 1500);
  if (document.readyState === 'complete') naarLedig();
  else addEventListener('load', naarLedig, { once: true });
  addEventListener('pageswap', (e) => {
    const { activation, viewTransition } = e as PageSwapEvent;
    const studio = document.querySelector<HTMLAnchorElement>('[data-omrade-lenke="studio"]');
    if (!viewTransition || !activation?.entry?.url || !studio || rolig.matches) return;
    if (new URL(activation.entry.url).pathname.startsWith(new URL(studio.href).pathname)) lagreUtsnitt();
  });
}
