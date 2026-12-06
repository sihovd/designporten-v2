import { PALETTES } from '../farge/oklch';
import { selfIntersections } from '../geometri/samsvar';
import type { StudioApi } from '../main';

/** Testpanel. Skjult som standard; vises med ?debug=1 eller #debug. */
export function initDebug(app: StudioApi): void {
  const el = document.createElement('aside');
  el.className = 'debug';
  el.setAttribute('aria-label', 'Testpanel');
  el.innerHTML = `
<h2>Studio · testpanel</h2>
<label><span>Pause idle</span><input id="dbg-idle" type="checkbox"></label>
<label><span>Geometri-ID-er</span><input id="dbg-ids" type="checkbox"></label>
<label><span>Vis hold</span><input id="dbg-hold" type="checkbox"></label>
<label><span>Palett</span><select id="dbg-pal">${PALETTES.map((p) => `<option value="${p.name}">${p.label}</option>`).join('')}</select></label>
<label><span>Kvalitet</span><select id="dbg-q"><option value="-1">auto</option><option value="0">128 pkt · ekko</option><option value="1">96 pkt · ekko</option><option value="2">72 pkt</option></select></label>
<pre id="dbg-out"></pre>`;
  document.body.appendChild(el);
  const $ = <T extends HTMLElement>(id: string): T => el.querySelector<T>('#' + id)!;
  $<HTMLInputElement>('dbg-idle').addEventListener('change', (e) => app.setIdle(!(e.target as HTMLInputElement).checked));
  $<HTMLInputElement>('dbg-ids').addEventListener('change', (e) => app.setLabels((e.target as HTMLInputElement).checked));
  $<HTMLSelectElement>('dbg-pal').addEventListener('change', (e) => app.setPalette((e.target as HTMLSelectElement).value));
  $<HTMLSelectElement>('dbg-q').addEventListener('change', (e) => app.setQuality(parseInt((e.target as HTMLSelectElement).value, 10)));
  const holdLag = document.createElement('div');
  holdLag.className = 'debug-hold';
  document.body.appendChild(holdLag);
  $<HTMLInputElement>('dbg-hold').addEventListener('change', (e) => {
    const paa = (e.target as HTMLInputElement).checked;
    holdLag.replaceChildren();
    if (!paa) return;
    const vh = window.innerHeight;
    for (const h of app.hold()) {
      const d = document.createElement('div');
      d.style.top = `${h.a + vh * 0.5}px`;
      d.style.height = `${Math.max(2, h.b - h.a)}px`;
      d.textContent = h.id;
      holdLag.appendChild(d);
    }
  });
  const out = $('dbg-out');
  let tick = 0;
  app.onFrame((info) => {
    if (tick++ % 10 !== 0) return;
    const s = app.stats();
    let kryss = 0;
    for (const b of info.bilde.bands) if (b.vekt > 0.01) kryss += selfIntersections(b.pts, b.n);
    const ids = info.bilde.bands.filter((b) => b.vekt > 0.01).map((b) => `${b.id}${b.forelder ? '←' + b.forelder : ''}`);
    out.textContent =
      `kapittel  ${app.kapittel()}\n` +
      `global    ${app.global().toFixed(3)} (scroll / maks)\n` +
      `stasjon   ${info.bilde.stasjon} (#${info.pos.i})\n` +
      `lokal     ${info.pos.t > 0 ? `overgang t=${info.pos.t.toFixed(3)}` : `hvile u=${info.pos.u.toFixed(3)}`}\n` +
      `segment   ${info.bilde.overgang}\n` +
      `bilde     ${s.snitt.toFixed(1)} ms snitt · p50 ${s.p50.toFixed(1)} · p95 ${s.p95.toFixed(1)} · ${s.fps.toFixed(0)} fps\n` +
      `render    ${s.motor.toFixed(2)} ms (evaluate + SVG)\n` +
      `kvalitet  ${s.punkter} pkt · ${s.ekko} ekko${s.auto ? ' · auto' : ''}\n` +
      `hash      ${app.hash()}\n` +
      `kryss     ${kryss} selvkryssinger\n` +
      `noder     ${ids.join(' ')}`;
  });
}
