/**
 * VectorFold: loads the 3D journey only when its section comes near the screen
 * (docs/design/studio.md, «VectorFold»). Three.js and the mesh are in that late
 * chunk, never in the page's first load. Until then, and in a browser that cannot
 * draw it well, the section is its ordinary content.
 */
import type { Nett } from './motor';

/**
 * True when the browser can draw the journey with a graphics card. A machine that would have to
 * draw it with the processor alone (no graphics card, or one the browser does not trust) gets the
 * ordinary content: there the journey would stutter and hold the whole page back.
 * `?vectorfold=3d` in the address starts it anyway, for testing on such a machine.
 */
function kanTegne(): boolean {
  if (!('WebGL2RenderingContext' in window)) return false;
  if (new URLSearchParams(location.search).get('vectorfold') === '3d') return true;
  try {
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    // some browsers hand out a processor-drawn context all the same, and say so only in its name
    const navn = gl.getExtension('WEBGL_debug_renderer_info');
    const tegner = navn ? String(gl.getParameter(navn.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !/swiftshader|llvmpipe|software|basic render/i.test(tegner);
  } catch {
    return false;
  }
}

export function startVectorFold(): void {
  if (!document.querySelector('[data-vectorfold]') || !kanTegne()) return;
  for (const rot of document.querySelectorAll<HTMLElement>('[data-vectorfold]')) {
    const last = () =>
      void Promise.all([import('./motor'), import('@/lib/vectorfold/nett.json')])
        .then(([motor, nett]) => motor.startVectorFoldMotor(rot, nett.default as Nett))
        .catch(() => {
          // the section stays as ordinary content
        });
    if (!('IntersectionObserver' in window)) {
      last();
      continue;
    }
    const vakt = new IntersectionObserver(
      (treff) => {
        if (!treff.some((t) => t.isIntersecting)) return;
        vakt.disconnect();
        last();
      },
      { rootMargin: '150% 0px' },
    );
    vakt.observe(rot);
  }
}
