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
 * reduced motion.
 */
const MAGNET_REKKEVIDDE = 90;
const MAGNET_STYRKE = 0.22;

export function startStudioPeker(): void {
  const rot = document.querySelector<HTMLElement>('[data-studio]');
  if (!rot || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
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
    for (const el of magneter) {
      const r = el.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2);
      const dy = y - (r.top + r.height / 2);
      const naer =
        Math.abs(dx) < r.width / 2 + MAGNET_REKKEVIDDE && Math.abs(dy) < r.height / 2 + MAGNET_REKKEVIDDE;
      el.style.translate = naer
        ? `${(dx * MAGNET_STYRKE).toFixed(1)}px ${(dy * MAGNET_STYRKE).toFixed(1)}px`
        : '';
    }
  }

  function be(e: PointerEvent): void {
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
      if (!ring) return;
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
  document.documentElement.addEventListener('pointerleave', () => {
    for (const el of magneter) el.style.translate = '';
  });
}
