/**
 * The Studio page answers the pointer and the finger (docs/design/studio.md,
 * «Alive»). Three small things, all `transform`/`opacity` only:
 *
 * - the lines behind the page and the motif lean a little towards the pointer,
 *   or towards where a finger last touched;
 * - marked buttons are drawn a few pixels towards a nearby mouse pointer;
 * - a touch or click leaves one ring that opens and fades.
 *
 * No loop: a pointer event asks for at most one frame. Nothing runs with
 * reduced motion, also when the setting is switched on during a visit.
 */
const MAGNET_REKKEVIDDE = 90;
const MAGNET_STYRKE = 0.22;
/** Never more than this many pixels, whatever the size of the button. */
const MAGNET_MAKS = 6;

export function startStudioPeker(): void {
  const rot = document.querySelector<HTMLElement>('[data-studio]');
  if (!rot) return;
  const rolig = matchMedia('(prefers-reduced-motion: reduce)');
  const mus = matchMedia('(hover: hover) and (pointer: fine)');
  const lener = [...rot.querySelectorAll<HTMLElement | SVGElement>('[data-lener]')];
  const magneter = [...rot.querySelectorAll<HTMLElement>('[data-magnet]')];
  const ring = rot.querySelector<HTMLElement>('[data-trykkring]');

  let x = 0;
  let y = 0;
  let venter = false;

  function tegn(): void {
    venter = false;
    // -1 … 1 from the middle of the window
    const mx = (x / innerWidth) * 2 - 1;
    const my = (y / innerHeight) * 2 - 1;
    for (const el of lener) {
      el.style.setProperty('--mx', mx.toFixed(3));
      el.style.setProperty('--my', my.toFixed(3));
    }
    if (!mus.matches) return;
    // read every button first, then write, so nothing is measured twice
    const trekk = magneter.map((el) => {
      const r = el.getBoundingClientRect();
      const [fx = 0, fy = 0] = (el.style.translate || '0 0').split(' ').map(parseFloat);
      // how far the pointer is outside the button as it stands without the pull
      const ux = x - Math.max(r.left - fx, Math.min(x, r.right - fx));
      const uy = y - Math.max(r.top - fy, Math.min(y, r.bottom - fy));
      if (Math.hypot(ux, uy) > MAGNET_REKKEVIDDE) return '';
      const dx = x - (r.left - fx + r.width / 2);
      const dy = y - (r.top - fy + r.height / 2);
      const lengde = Math.hypot(dx, dy) || 1;
      const styrke = Math.min(MAGNET_MAKS, lengde * MAGNET_STYRKE) / lengde;
      return `${(dx * styrke).toFixed(1)}px ${(dy * styrke).toFixed(1)}px`;
    });
    magneter.forEach((el, i) => (el.style.translate = trekk[i]!));
  }

  function be(e: PointerEvent): void {
    if (rolig.matches) return;
    x = e.clientX;
    y = e.clientY;
    if (venter) return;
    venter = true;
    requestAnimationFrame(tegn);
  }

  addEventListener(
    'pointermove',
    (e) => {
      // a finger that scrolls is not pointing at anything
      if (e.pointerType === 'mouse') be(e);
    },
    { passive: true },
  );

  addEventListener(
    'pointerdown',
    (e) => {
      if (!rot.contains(e.target as Node)) return;
      be(e);
      // not while someone types or drags a slider
      if (!ring || rolig.matches || (e.target as Element).closest('input, textarea, select')) return;
      ring.style.left = `${e.clientX}px`;
      ring.style.top = `${e.clientY}px`;
      ring.classList.remove('er-i-gang');
      // restart the animation
      void ring.offsetWidth;
      ring.classList.add('er-i-gang');
    },
    { passive: true },
  );

  ring?.addEventListener('animationend', () => ring.classList.remove('er-i-gang'));
  const slipp = () => {
    for (const el of magneter) el.style.translate = '';
  };
  document.documentElement.addEventListener('pointerleave', slipp);
  // The setting can change during a visit: put everything back at rest.
  rolig.addEventListener('change', () => {
    if (!rolig.matches) return;
    slipp();
    ring?.classList.remove('er-i-gang');
    for (const el of lener) {
      el.style.removeProperty('--mx');
      el.style.removeProperty('--my');
    }
  });
}
