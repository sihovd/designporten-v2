/** Feilsøkingspanelet. Skjult som standard, åpnes med ?debug=1. */
export interface DebugData {
  kapittel: string; global: number; lokal: number; segment: string; t: number;
  p50: number; p95: number; render: number; kvalitet: string; hash: string; lange: number;
}

export interface DebugPanel { vis(d: DebugData): void; pauseTomgang(): boolean }

export function lagDebug(hopp: (andel: number) => void): DebugPanel {
  const el = document.createElement('aside');
  el.className = 'debug';
  el.setAttribute('aria-label', 'Feilsøking');
  el.innerHTML = `<dl></dl>
    <label>Posisjon <input type="range" min="0" max="1000" value="0" aria-label="Posisjon på reisen"></label>
    <label><input type="checkbox" id="debug-pause"> Pause tomgang (ren hovedgeometri)</label>`;
  document.body.appendChild(el);
  const dl = el.querySelector('dl') as HTMLElement;
  const glider = el.querySelector('input[type=range]') as HTMLInputElement;
  const pause = el.querySelector('#debug-pause') as HTMLInputElement;
  glider.addEventListener('input', () => hopp(Number(glider.value) / 1000));
  let sist = 0;
  return {
    pauseTomgang: () => pause.checked,
    vis(d) {
      const naa = performance.now();
      if (naa - sist < 120) return;
      sist = naa;
      const rader: [string, string][] = [
        ['kapittel', d.kapittel], ['global', d.global.toFixed(4)], ['lokal', d.lokal.toFixed(3)],
        ['segment', d.segment], ['t', d.t.toFixed(3)], ['bilde p50', `${d.p50.toFixed(1)} ms`], ['bilde p95', `${d.p95.toFixed(1)} ms`],
        ['render', `${d.render.toFixed(2)} ms`], ['lange oppgaver', String(d.lange)], ['kvalitet', d.kvalitet], ['hash', d.hash],
      ];
      dl.innerHTML = rader.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
      if (document.activeElement !== glider) glider.value = String(Math.round(d.global * 1000));
    },
  };
}
