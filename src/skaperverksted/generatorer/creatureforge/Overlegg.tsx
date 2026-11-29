/**
 * The building game over the 3D view: the module tray at the bottom, the glowing free joints a chosen
 * module fits, selection and the selected module's quick tools, the wiggle, and the check chip.
 */
import type * as THREE from 'three';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Arbeidsbenk } from '../../core/arbeidsbenk';
import type { Scene3d } from '../../core/generator';
import { brukUtdrag } from '../../shell/bruk-benk';
import { brukKatalog } from './brukKatalog';
import type { CfResultat } from './bygg';
import { Byggebrett } from './Byggebrett';
import { les, plasserModul, settModul, slettModul } from './handlinger';
import { CfIkon } from './ikoner';
import { finnModul, KOBLINGSNAVN, type Katalog } from './katalog';
import {
  gang,
  invers,
  koblingIVerden,
  leddgrense,
  ledige,
  navngi,
  plasser,
  valgtKobling,
  type Affin,
  type Oppsett,
} from './plassering';
import type { CfProsjekt } from './prosjekt';
import { tilstand } from './tilstand';

/** How close (px) a dragged module must come to a joint to snap onto it. */
const SNAPP_PX = 56;
/** Arrow keys and buttons turn a joint this much (degrees). */
export const VRISTEG = 5;

export interface Mal {
  modulId: string;
  kobling: string;
  navn: string;
  x: number;
  y: number;
  z: number;
}

/** The free joints a module of type `type` can hang on. */
export function malFor(k: Katalog, p: CfProsjekt, oppsett: Oppsett, type: string): Mal[] {
  const info = finnModul(k, type);
  if (!info) return [];
  const navn = navngi(p, k);
  const ut: Mal[] = [];
  for (const l of ledige(p, oppsett)) {
    if (!valgtKobling(info, l.kobling)) continue;
    const pl = oppsett.moduler.get(l.modulId)!;
    const s = koblingIVerden(pl, l.kobling);
    ut.push({
      modulId: l.modulId,
      kobling: l.kobling.id,
      navn: `${KOBLINGSNAVN[l.kobling.id] ?? l.kobling.id} på ${(navn.get(l.modulId) ?? pl.info.navn).toLowerCase()}`,
      x: s.x,
      y: s.y,
      z: k.ledd.midtHoyde,
    });
  }
  return ut;
}

/** Sets a module mesh's extra placement (the wiggle) as a 4×4 from a 2D affine map. */
function settMatrise(m: THREE.Object3D, A: Affin | null): void {
  if (!A) {
    m.matrixAutoUpdate = true;
    m.matrix.identity();
    m.position.set(0, 0, 0);
    m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
    m.updateMatrix();
    return;
  }
  m.matrixAutoUpdate = false;
  m.matrix.set(A[0], A[2], 0, A[4], A[1], A[3], 0, A[5], 0, 0, 1, 0, 0, 0, 0, 1);
  m.matrixWorldNeedsUpdate = true;
}

export function CfOverlegg({ benk, scene }: { benk: Arbeidsbenk; scene: Scene3d }) {
  const { katalog: k, feil: katalogfeil } = brukKatalog();
  const p = brukUtdrag(benk, (s) => les(s.dok));
  const modell = brukUtdrag(benk, (s) => s.modell) as CfResultat | null;
  const foreldet = brukUtdrag(benk, (s) => s.modellForeldet || s.bygger);
  const t = tilstand(benk);
  const valgt = t.valgt.value;
  const plassering = t.plasser.value;
  const [, settTikk] = useState(0);
  const oppsett = useMemo(() => (k ? plasser(p, k) : null), [p, k]);

  // markers follow the camera
  useEffect(() => {
    let id = 0;
    let forrige = '';
    const loop = () => {
      const e = scene.camera.matrixWorld.elements;
      const nokkel = `${e.map((v) => v.toFixed(3)).join(',')}|${scene.lerret.clientWidth}x${scene.lerret.clientHeight}`;
      if (nokkel !== forrige) {
        forrige = nokkel;
        settTikk((x) => x + 1);
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [scene]);

  // a selected module that no longer exists is no longer selected
  useEffect(() => {
    if (valgt && !p.moduler.some((m) => m.id === valgt)) t.valgt.value = null;
  }, [p, valgt, t]);

  // click to select (not after orbiting)
  useEffect(() => {
    let ned: { x: number; y: number } | null = null;
    const pd = (e: PointerEvent) => {
      ned = { x: e.clientX, y: e.clientY };
    };
    const pu = (e: PointerEvent) => {
      if (!ned) return;
      const flyttet = Math.hypot(e.clientX - ned.x, e.clientY - ned.y);
      ned = null;
      if (flyttet > 5 || e.button !== 0 || t.plasser.value?.dra) return;
      const r = scene.lerret.getBoundingClientRect();
      const treff = scene
        .straale(e.clientX - r.left, e.clientY - r.top)
        .intersectObjects(scene.modell.children, false);
      const id = treff[0]?.object.userData.delId as string | undefined;
      t.valgt.value = id ?? null;
      if (id) t.plasser.value = null;
    };
    scene.lerret.addEventListener('pointerdown', pd);
    scene.lerret.addEventListener('pointerup', pu);
    return () => {
      scene.lerret.removeEventListener('pointerdown', pd);
      scene.lerret.removeEventListener('pointerup', pu);
    };
  }, [scene, t]);

  // the view keeps the whole figure in frame as it grows (not when modules are turned or removed)
  const antallFor = useRef(-1);
  useEffect(() => {
    const n = modell?.deler.length ?? 0;
    if (antallFor.current >= 0 && n > antallFor.current && modell) {
      const min: [number, number, number] = [Infinity, Infinity, 0];
      const maks: [number, number, number] = [-Infinity, -Infinity, 0];
      for (const d of modell.deler)
        for (let i = 0; i < d.mesh.posisjoner.length; i += 3)
          for (let a = 0; a < 3; a++) {
            min[a] = Math.min(min[a]!, d.mesh.posisjoner[i + a]!);
            maks[a] = Math.max(maks[a]!, d.mesh.posisjoner[i + a]!);
          }
      // room for the tray below the figure
      const marg = Math.max(maks[0] - min[0], maks[1] - min[1]) * 0.15;
      scene.fokuser([min[0] - marg, min[1] - marg * 2, 0], [maks[0] + marg, maks[1] + marg, maks[2]]);
    }
    antallFor.current = n;
  }, [modell, scene]);

  // the selected module glows a little
  useEffect(() => {
    for (const c of scene.modell.children) {
      const mat = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
      if (!mat?.emissive) continue;
      const pa = c.userData.delId === valgt;
      mat.emissive.setHex(pa ? 0x5b24c9 : 0x000000);
      mat.emissiveIntensity = pa ? 0.35 : 0;
    }
    scene.tegn();
  }, [scene, valgt, modell]);

  // the wiggle: every joint swings within its measured limit (in steps with reduced motion)
  const vrikk = t.vrikk.value;
  useEffect(() => {
    if (!vrikk || !k || !modell) return;
    const bygget = modell.plassering;
    const ledd = p.moduler.filter((m) => m.feste);
    const grenser = new Map(ledd.map((m) => [m.id, oppsett ? (leddgrense(k, oppsett, m.id) ?? 0) : 0]));
    const rolig = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let id = 0;
    let siste = -1;
    const start = performance.now();
    const ramme = (na: number) => {
      const tid = (na - start) / 1000;
      const steg = rolig ? Math.floor(tid / 1.2) : tid;
      if (!rolig || steg !== siste) {
        siste = steg;
        const vinkler = new Map<string, number>();
        ledd.forEach((m, i) => {
          const g = (grenser.get(m.id) ?? 0) * 0.8;
          vinkler.set(m.id, rolig ? [0, g, 0, -g][steg % 4]! : g * Math.sin(tid * 2.2 - i * 0.75));
        });
        const ny = plasser(p, k, vinkler);
        for (const c of scene.modell.children) {
          const id_ = c.userData.delId as string;
          const M = ny.moduler.get(id_)?.M;
          const B = bygget[id_];
          if (M && B) settMatrise(c, gang(M, invers(B)));
        }
        scene.tegn();
      }
      id = requestAnimationFrame(ramme);
    };
    id = requestAnimationFrame(ramme);
    return () => {
      cancelAnimationFrame(id);
      for (const c of scene.modell.children) settMatrise(c, null);
      scene.tegn();
    };
  }, [vrikk, k, modell, p, oppsett, scene]);

  // the joints the module being placed fits
  const mal = useMemo(
    () => (k && oppsett && plassering && p.moduler.length ? malFor(k, p, oppsett, plassering.type) : []),
    [k, oppsett, plassering?.type, p],
  );
  const pa = (m: Mal) => scene.prosjiser(m.x, m.y, m.z);
  const dra = plassering?.dra;
  let naermest: Mal | null = null;
  if (dra) {
    const r = scene.lerret.getBoundingClientRect();
    let best = SNAPP_PX;
    for (const m of mal) {
      const s = pa(m);
      const d = Math.hypot(s.x + r.left - dra.x, s.y + r.top - dra.y);
      if (s.synlig && d < best) {
        best = d;
        naermest = m;
      }
    }
  }

  // dragging a card: follow the pointer, drop on the nearest joint (or on an empty plate)
  const naermestRef = useRef<Mal | null>(null);
  naermestRef.current = naermest;
  useEffect(() => {
    if (!dra || !k) return;
    const flytt = (e: PointerEvent) => {
      const v = t.plasser.value;
      if (v) t.plasser.value = { ...v, dra: { x: e.clientX, y: e.clientY } };
    };
    const slipp = (e: PointerEvent) => {
      const v = t.plasser.value;
      if (!v) return;
      const m = naermestRef.current;
      const r = scene.lerret.getBoundingClientRect();
      const overLerret =
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (m) plasserModul(benk, k, v.type, { modulId: m.modulId, kobling: m.kobling });
      else if (!les(benk.dok).moduler.length && overLerret) plasserModul(benk, k, v.type);
      else t.plasser.value = { type: v.type };
    };
    window.addEventListener('pointermove', flytt);
    window.addEventListener('pointerup', slipp, { once: true });
    return () => {
      window.removeEventListener('pointermove', flytt);
      window.removeEventListener('pointerup', slipp);
    };
  }, [!!dra, k, benk, scene, t]);

  // the selected module's quick tools sit above it
  const valgtDel = valgt ? modell?.deler.find((d) => d.id === valgt) : undefined;
  const valgtModul = valgt ? p.moduler.find((m) => m.id === valgt) : undefined;
  let verktoyPos: { x: number; y: number } | null = null;
  if (valgtDel && !vrikk) {
    const q = valgtDel.mesh.posisjoner;
    let x = 0,
      y = 0,
      z = 0;
    const n = q.length / 3;
    for (let i = 0; i < q.length; i += 3) {
      x += q[i]!;
      y += q[i + 1]!;
      z = Math.max(z, q[i + 2]!);
    }
    const s = scene.prosjiser(x / n, y / n, z + 4);
    if (s.synlig) verktoyPos = { x: s.x, y: s.y };
  }
  const grense = k && oppsett && valgtModul ? leddgrense(k, oppsett, valgtModul.id) : null;
  const vri = (retning: 1 | -1) => {
    if (!k || !valgtModul) return;
    const steg = valgtModul.feste ? VRISTEG : 15;
    let v = valgtModul.vinkel + retning * steg;
    if (grense !== null) v = Math.max(-grense, Math.min(grense, v));
    else v = ((v + 540) % 360) - 180;
    if (v !== valgtModul.vinkel) settModul(benk, k, valgtModul.id, 'Vridde', { vinkel: v }, 'vri');
    else benk.melde(`Leddet er ved grensen (±${grense}°).`);
  };

  const funn = modell?.funn ?? [];
  const rode = funn.filter((f) => f.niva === 'feil').length;
  const gule = funn.filter((f) => f.niva === 'advarsel').length;
  const plassNavn = plassering && k ? finnModul(k, plassering.type)?.navn.toLowerCase() : null;

  return (
    <div class="cf-overlegg">
      <div class="cf-topp">
        {p.moduler.some((m) => m.feste) && (
          <button
            type="button"
            class="cf-knapp"
            aria-pressed={vrikk}
            onClick={() => (t.vrikk.value = !vrikk)}
            title="Vis hvordan leddene beveger seg, innenfor det som er målt"
          >
            <CfIkon id="rotate" />
            {vrikk ? 'Stopp vrikkingen' : 'Vrikk'}
          </button>
        )}
      </div>
      {p.moduler.length > 0 && modell && (
        <button
          type="button"
          class={`cf-status ${foreldet ? 'gra' : modell.status}`}
          onClick={() => {
            t.valgt.value = null;
            benk.settInnstillinger({ ark: 'egenskaper' });
          }}
          title="Vis kontrollen"
        >
          {foreldet
            ? 'Kontrollerer …'
            : rode
              ? `${rode} feil å rette`
              : gule
                ? `${gule} ${gule === 1 ? 'merknad' : 'merknader'}`
                : 'Klar til print'}
          <span class="cf-status-merk">Ikke fysisk testet</span>
        </button>
      )}

      {mal.map((m) => {
        const s = pa(m);
        if (!s.synlig) return null;
        return (
          <button
            key={`${m.modulId}/${m.kobling}`}
            type="button"
            class={`cf-mal${naermest === m ? ' aktiv' : ''}`}
            style={{ left: `${s.x}px`, top: `${s.y}px` }}
            aria-label={`Fest ${plassNavn ?? 'modulen'} på ${m.navn}`}
            title={`Fest her: ${m.navn}`}
            onClick={() =>
              k &&
              plassering &&
              plasserModul(benk, k, plassering.type, { modulId: m.modulId, kobling: m.kobling })
            }
          />
        );
      })}

      {verktoyPos && valgtModul && k && (
        <div
          class="cf-hurtig"
          style={{ left: `${verktoyPos.x}px`, top: `${verktoyPos.y}px` }}
          role="toolbar"
          aria-label="Valgt modul"
        >
          <button
            type="button"
            class="cf-ikonknapp"
            onClick={() => vri(1)}
            aria-label="Vri mot klokka"
            title="Vri mot klokka (pil venstre)"
          >
            <span aria-hidden="true">⟲</span>
          </button>
          <button
            type="button"
            class="cf-ikonknapp"
            onClick={() => vri(-1)}
            aria-label="Vri med klokka"
            title="Vri med klokka (pil høyre)"
          >
            <span aria-hidden="true">⟳</span>
          </button>
          {valgtModul.feste && (
            <button
              type="button"
              class="cf-ikonknapp"
              aria-pressed={valgtModul.speilet}
              onClick={() => settModul(benk, k, valgtModul.id, 'Speilet', { speilet: !valgtModul.speilet })}
              aria-label="Speil"
              title="Speil om leddet (M)"
            >
              <CfIkon id="symmetry" />
            </button>
          )}
          <button
            type="button"
            class="cf-ikonknapp fare"
            onClick={() => slettModul(benk, k, valgtModul.id)}
            aria-label="Slett"
            title="Slett modulen og det som henger på den (Delete)"
          >
            <CfIkon id="delete" />
          </button>
        </div>
      )}

      {dra && (
        <div
          class="cf-spokelse"
          style={{ left: `${dra.x}px`, top: `${dra.y}px`, position: 'fixed' }}
          aria-hidden="true"
        >
          {plassNavn}
        </div>
      )}

      <section class="cf-bunn" aria-label="Byggeklosser">
        {katalogfeil && (
          <p class="cf-hjelpelinje" role="alert">
            {katalogfeil}
          </p>
        )}
        {k && <Byggebrett benk={benk} katalog={k} mal={mal} />}
        <p class="cf-hjelpelinje" role="status">
          {plassering
            ? !p.moduler.length
              ? dra
                ? `Slipp ${plassNavn} i visningen.`
                : ''
              : mal.length
                ? naermest
                  ? `Slipp for å feste ${plassNavn} på ${naermest.navn}.`
                  : `Klikk et lysende ledd for å feste ${plassNavn}.`
                : `Ingen ledige ledd passer ${plassNavn}.`
            : !p.moduler.length
              ? 'Start med et hode: velg et i brettet.'
              : ''}
        </p>
      </section>
    </div>
  );
}
