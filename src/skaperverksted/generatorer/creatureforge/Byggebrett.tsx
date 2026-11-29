/**
 * The building tray: tabs per category and a card per module with its Blender thumbnail. Choose a
 * card (or drag it) to place the module; on touch and with the keyboard the free joints it fits are
 * also listed here. «Tilbehør» is planned.
 */
import { useState } from 'preact/hooks';
import type { Arbeidsbenk } from '../../core/arbeidsbenk';
import { brukUtdrag } from '../../shell/bruk-benk';
import { les, plasserModul } from './handlinger';
import { KATEGORIER, miniatyrUrl, type Kategori, type Katalog, type Modulinfo } from './katalog';
import type { Mal } from './Overlegg';
import { tilstand } from './tilstand';

export function Byggebrett({ benk, katalog: k, mal }: { benk: Arbeidsbenk; katalog: Katalog; mal: Mal[] }) {
  const [fane, settFane] = useState<Kategori | 'tilbehor'>('hode');
  const tom = brukUtdrag(benk, (s) => les(s.dok).moduler.length === 0);
  const t = tilstand(benk);
  const plassering = t.plasser.value;

  const velg = (m: Modulinfo) => {
    if (tom) {
      plasserModul(benk, k, m.id);
      return;
    }
    t.valgt.value = null;
    t.plasser.value = plassering?.type === m.id ? null : { type: m.id };
  };

  // a drag starts once the pointer has moved a little; a plain click chooses
  const startDra = (m: Modulinfo, e: PointerEvent) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    const x0 = e.clientX,
      y0 = e.clientY;
    const flytt = (f: PointerEvent) => {
      if (Math.hypot(f.clientX - x0, f.clientY - y0) < 8) return;
      window.removeEventListener('pointermove', flytt);
      t.valgt.value = null;
      t.plasser.value = { type: m.id, dra: { x: f.clientX, y: f.clientY } };
    };
    window.addEventListener('pointermove', flytt);
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', flytt), {
      once: true,
    });
  };

  const valgtInfo = plassering && k.moduler.find((m) => m.id === plassering.type);

  return (
    <div class="cf-brett">
      <div class="cf-faner" role="tablist" aria-label="Kategorier">
        {KATEGORIER.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            id={`cf-fane-${c.id}`}
            aria-selected={fane === c.id}
            aria-controls="cf-kort"
            class="cf-fane"
            onClick={() => settFane(c.id)}
          >
            {c.navn}
          </button>
        ))}
        <button
          type="button"
          role="tab"
          id="cf-fane-tilbehor"
          aria-selected={fane === 'tilbehor'}
          aria-controls="cf-kort"
          class="cf-fane planlagt"
          onClick={() => settFane('tilbehor')}
        >
          Tilbehør <span class="cf-kommer">kommer</span>
        </button>
      </div>
      <div id="cf-kort" class="cf-kortrad" role="tabpanel" aria-labelledby={`cf-fane-${fane}`}>
        {fane === 'tilbehor' ? (
          <p class="cf-tomt">Tilbehør kommer i en senere fase.</p>
        ) : (
          k.moduler
            .filter((m) => m.kategori === fane)
            .map((m) => (
              <button
                key={m.id}
                type="button"
                class="cf-kort"
                aria-pressed={plassering?.type === m.id}
                onClick={() => velg(m)}
                onPointerDown={(e) => startDra(m, e)}
                title={
                  tom
                    ? `Start med ${m.navn.toLowerCase()}`
                    : `Fest ${m.navn.toLowerCase()}: velg, eller dra til et lysende ledd`
                }
              >
                <img src={miniatyrUrl(m)} alt="" width={72} height={72} draggable={false} />
                <span>{m.navn}</span>
              </button>
            ))
        )}
      </div>
      {valgtInfo && !tom && (
        <div class="cf-festeliste" role="group" aria-label={`Fest ${valgtInfo.navn.toLowerCase()} på`}>
          {mal.length ? (
            mal.map((m) => (
              <button
                key={`${m.modulId}/${m.kobling}`}
                type="button"
                class="cf-feste"
                onClick={() =>
                  plasserModul(benk, k, valgtInfo.id, { modulId: m.modulId, kobling: m.kobling })
                }
              >
                {m.navn.charAt(0).toUpperCase() + m.navn.slice(1)}
              </button>
            ))
          ) : (
            <span class="cf-tomt">Ingen ledige ledd passer.</span>
          )}
          <button type="button" class="cf-feste avbryt" onClick={() => (t.plasser.value = null)}>
            Avbryt
          </button>
        </div>
      )}
    </div>
  );
}
