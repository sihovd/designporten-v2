/**
 * On the Print pages: fetches the studio behind the rift (about half a megabyte)
 * when the page is done and idle, so that the way to Studio starts at once.
 * Skipped where the rift is not shown, on slow lines and with data saving.
 */
import nett from '@/assets/rift/rom.bin?url';
import lysbilde from '@/assets/rift/rom.webp?url';

interface Linje {
  saveData?: boolean;
  effectiveType?: string;
}

function forvarm(): void {
  const linje = (navigator as Navigator & { connection?: Linje }).connection;
  if (!('PageRevealEvent' in window) || !('DecompressionStream' in window)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (linje?.saveData || /2g|3g/.test(linje?.effectiveType ?? '')) return;
  for (const adresse of [nett, lysbilde])
    void fetch(adresse, { priority: 'low' }).then(
      (s) => s.blob(),
      () => undefined,
    );
}

const naarLedig = () =>
  'requestIdleCallback' in window
    ? requestIdleCallback(forvarm, { timeout: 4000 })
    : setTimeout(forvarm, 1500);
if (document.readyState === 'complete') naarLedig();
else addEventListener('load', naarLedig, { once: true });
