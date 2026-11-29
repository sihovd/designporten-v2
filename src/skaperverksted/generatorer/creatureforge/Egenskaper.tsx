/**
 * Properties: the selected module (joint angle within its measured limit, mirror, colour, delete), or
 * with nothing selected the figure: its modules, the checks and the joint standard.
 */
import type { Arbeidsbenk } from '../../core/arbeidsbenk';
import { alleMaterialer, finnMateriale, visningsnavn } from '../../core/materialer';
import { brukUtdrag } from '../../shell/bruk-benk';
import { Panel, TallFelt } from '../../shell/kontroller';
import { brukKatalog } from './brukKatalog';
import type { CfResultat, Funn } from './bygg';
import { les, settFargeAlle, settModul, slettModul } from './handlinger';
import { finnModul, miniatyrUrl, type Katalog } from './katalog';
import { leddgrense, navngi, plasser } from './plassering';
import { etterkommere, type CfProsjekt, type Modul } from './prosjekt';
import { tilstand } from './tilstand';

const NIVA: Record<Funn['niva'], string> = { feil: 'Må rettes', advarsel: 'Merknad', info: 'Til info' };
const mm = (v: number) => String(v).replace('.', ',');

function Fargevalg({
  verdi,
  endre,
  etikett,
}: {
  verdi: string;
  endre: (v: string) => void;
  etikett: string;
}) {
  return (
    <label class="cf-felt">
      <span>{etikett}</span>
      <select value={verdi} onChange={(e) => endre((e.target as HTMLSelectElement).value)}>
        {alleMaterialer().map((m) => (
          <option key={m.id} value={m.id}>
            {visningsnavn(m)}
          </option>
        ))}
      </select>
      <span class="cf-fargeprikk" style={{ background: finnMateriale(verdi).hex }} aria-hidden="true" />
    </label>
  );
}

function ModulPanel({ benk, k, p, m }: { benk: Arbeidsbenk; k: Katalog; p: CfProsjekt; m: Modul }) {
  const info = finnModul(k, m.type);
  const navn = navngi(p, k).get(m.id) ?? info?.navn ?? 'Modul';
  const grense = leddgrense(k, plasser(p, k), m.id);
  const under = etterkommere(p, m.id).size - 1;
  return (
    <Panel tittel={navn}>
      {info && <img class="cf-stortbilde" src={miniatyrUrl(info)} alt="" width={96} height={96} />}
      {m.feste ? (
        <>
          <TallFelt
            etikett="Vinkel i leddet"
            enhet="°"
            verdi={m.vinkel}
            min={-(grense ?? 0)}
            maks={grense ?? 0}
            steg={5}
            desimaler={0}
            endre={(v) => settModul(benk, k, m.id, 'Vridde', { vinkel: v }, 'vri')}
          />
          <p class="cf-hjelp">
            Leddet er målt fritt til ±{grense ?? 0}° i Blender. Vinkelen er slik figuren printes; etter print
            beveger leddet seg fritt innenfor det.
          </p>
          <label class="cf-avkrysning">
            <input
              type="checkbox"
              checked={m.speilet}
              onChange={() => settModul(benk, k, m.id, 'Speilet', { speilet: !m.speilet })}
            />
            Speilet (for den andre siden)
          </label>
        </>
      ) : (
        <TallFelt
          etikett="Retning på plata"
          enhet="°"
          verdi={m.vinkel}
          min={-180}
          maks={180}
          steg={15}
          desimaler={0}
          endre={(v) => settModul(benk, k, m.id, 'Snudde', { vinkel: v }, 'vri')}
        />
      )}
      <Fargevalg
        etikett="Farge"
        verdi={m.farge}
        endre={(v) => settModul(benk, k, m.id, 'Ny farge på', { farge: v })}
      />
      <button type="button" class="cf-slett" onClick={() => slettModul(benk, k, m.id)}>
        Slett {navn.toLowerCase()}
        {under ? ` og ${under} ${under === 1 ? 'modul' : 'moduler'} som henger på` : ''}
      </button>
    </Panel>
  );
}

function Oversikt({
  benk,
  k,
  p,
  modell,
}: {
  benk: Arbeidsbenk;
  k: Katalog;
  p: CfProsjekt;
  modell: CfResultat | null;
}) {
  const t = tilstand(benk);
  const navn = navngi(p, k);
  const funn = modell?.funn ?? [];
  const L = k.ledd;
  return (
    <>
      <Panel tittel="Figuren">
        {p.moduler.length ? (
          <>
            <ul class="cf-liste">
              {p.moduler.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => (t.valgt.value = m.id)}>
                    {navn.get(m.id)}
                  </button>
                </li>
              ))}
            </ul>
            <Fargevalg
              etikett="Farge på hele figuren"
              verdi={p.moduler[0]!.farge}
              endre={(v) => settFargeAlle(benk, v)}
            />
          </>
        ) : (
          <p class="cf-hjelp">Tom. Velg et hode i brettet nederst.</p>
        )}
      </Panel>
      {funn.length > 0 && (
        <Panel tittel="Kontroll">
          <ul class="cf-funn">
            {funn.map((f, i) => (
              <li key={i} class={f.niva}>
                <span class="cf-niva">{NIVA[f.niva]}</span>
                {f.modulId ? (
                  <button type="button" class="cf-lenke" onClick={() => (t.valgt.value = f.modulId!)}>
                    {f.tittel}
                  </button>
                ) : (
                  <strong>{f.tittel}</strong>
                )}
                <span>{f.tekst}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <Panel tittel={`Leddstandard ${L.id}`}>
        <p class="cf-hjelp">
          Alle moduler har samme ledd, så alt passer i alt. En dobbelkjegle på en arm (hann) ligger i et hus
          med et dobbelkjegleformet hulrom (hunn). Alle flater over luft heller 45°, så figuren printes ferdig
          montert, uten støtte.
        </p>
        <dl class="cf-maal">
          <dt>Klaring</dt>
          <dd>{mm(L.klaring)} mm (prøveverdi)</dd>
          <dt>Knoke</dt>
          <dd>radius {mm(L.knokeRadius)} mm</dd>
          <dt>Arm</dt>
          <dd>rutertverrsnitt, {mm(L.armHalvdiagonal * 2)} mm diagonal</dd>
          <dt>Hus</dt>
          <dd>radius {mm(L.husRadius)} mm</dd>
          <dt>Leddmidten</dt>
          <dd>{mm(L.midtHoyde)} mm over plata</dd>
        </dl>
        <p class="cf-hjelp">
          Ingen av verdiene er testprintet. Guider til bevegelige printer anbefaler å printe en liten prøve
          først, og ikke å skalere modellen.
        </p>
      </Panel>
    </>
  );
}

export function CfEgenskaper({ benk }: { benk: Arbeidsbenk }) {
  const { katalog: k, feil } = brukKatalog();
  const p = brukUtdrag(benk, (s) => les(s.dok));
  const modell = brukUtdrag(benk, (s) => s.modell) as CfResultat | null;
  const valgt = tilstand(benk).valgt.value;
  if (!k) return <p class="cf-hjelp">{feil ?? 'Laster modulene …'}</p>;
  const m = valgt ? p.moduler.find((x) => x.id === valgt) : undefined;
  return m ? (
    <ModulPanel benk={benk} k={k} p={p} m={m} />
  ) : (
    <Oversikt benk={benk} k={k} p={p} modell={modell} />
  );
}
