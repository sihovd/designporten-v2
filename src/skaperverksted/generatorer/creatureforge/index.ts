/** Creature Forge plug-in: the properties panel and the 3D overlay (which holds the building tray). */
import type { GeneratorPlugin } from '../../core/generator';
import { CfEgenskaper } from './Egenskaper';
import { les, settModul, slettModul } from './handlinger';
import { hentKatalog, type Katalog } from './katalog';
import { creatureKjerne } from './kjerne';
import { CfOverlegg, VRISTEG } from './Overlegg';
import { leddgrense, plasser } from './plassering';
import { tilstand } from './tilstand';
import './creatureforge.css';

// shortcuts run outside the components, so they read the catalogue once it is loaded
let lastet: Katalog | null = null;
const katalogNa = (): Katalog | null => {
  if (!lastet)
    void hentKatalog().then(
      (k) => (lastet = k),
      () => undefined,
    );
  return lastet;
};

const plugin: GeneratorPlugin = {
  ...creatureKjerne,
  ui: {
    Inspektor: CfEgenskaper,
    Overlegg3d: CfOverlegg,
  },
  // a light, calm canvas (handoff: «Lyst, rolig»), unless the user has picked a background in Innstillinger
  tilpass3d(scene) {
    if (scene.lerret.closest('.verksted')?.classList.contains('egen-bakgrunn')) return;
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const cx = c.getContext('2d');
    if (!cx) return;
    const g = cx.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0, '#f7f8fb');
    g.addColorStop(0.62, '#eceff5');
    g.addColorStop(1, '#e1e6ef');
    cx.fillStyle = g;
    cx.fillRect(0, 0, c.width, c.height);
    const forrige = scene.scene.background;
    const tex = new scene.three.CanvasTexture(c);
    tex.colorSpace = scene.three.SRGBColorSpace;
    scene.scene.background = tex;
    scene.tegn();
    return () => {
      tex.dispose();
      scene.scene.background = forrige;
    };
  },
  hurtigtaster(e, benk) {
    const t = tilstand(benk);
    const k = katalogNa();
    if (e.key === 'Escape' && (t.valgt.value || t.plasser.value || t.vrikk.value)) {
      t.valgt.value = null;
      t.plasser.value = null;
      t.vrikk.value = false;
      return true;
    }
    const id = t.valgt.value;
    const m = id ? les(benk.dok).moduler.find((x) => x.id === id) : undefined;
    if (!k || !m) return false;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      slettModul(benk, k, m.id);
      return true;
    }
    if ((e.key === 'm' || e.key === 'M') && m.feste) {
      settModul(benk, k, m.id, 'Speilet', { speilet: !m.speilet });
      return true;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const p = les(benk.dok);
      const grense = leddgrense(k, plasser(p, k), m.id);
      const steg = (e.key === 'ArrowLeft' ? 1 : -1) * (m.feste ? VRISTEG : 15);
      let v = m.vinkel + steg;
      v = grense === null ? ((v + 540) % 360) - 180 : Math.max(-grense, Math.min(grense, v));
      if (v !== m.vinkel) settModul(benk, k, m.id, 'Vridde', { vinkel: v }, 'vri');
      return true;
    }
    return false;
  },
  hurtigtastListe: [
    ['Esc', 'Fjern valget, avbryt plasseringen eller stopp vrikkingen'],
    ['Pil venstre / høyre', 'Vri leddet til valgt modul 5°'],
    ['M', 'Speil valgt modul'],
    ['Delete', 'Slett valgt modul og det som henger på den'],
    ['Ctrl/Cmd + Z', 'Angre'],
  ],
  hjelpeemner: [
    {
      sporsmal: 'Hvordan bygger jeg en figur?',
      svar: 'Velg et hode i brettet nederst. Velg så en modul til, og klikk et av de lysende leddene, eller dra modulen dit. Den klikker seg fast med et bevegelig ledd.',
      ord: 'bygge modul feste ledd brett',
    },
    {
      sporsmal: 'Hvordan vrir jeg et ledd?',
      svar: 'Klikk modulen, og bruk vri-knappene over den, piltastene eller vinkelen i Egenskaper. Leddet kan bare vris så langt det er målt fritt.',
      ord: 'vri vinkel ledd',
    },
    {
      sporsmal: 'Hvorfor kan jeg ikke feste en modul der?',
      svar: 'Moduler som ikke henger sammen, må holde minst 0,4 mm avstand, ellers printes de fast i hverandre. Vri et ledd, eller fest modulen et annet sted.',
      ord: 'plass kollisjon klaring',
    },
    {
      sporsmal: 'Hvordan printes figuren?',
      svar: 'I ett stykke, liggende flatt slik du ser den, med leddene ferdig montert og uten støtte. Ikke skaler den, for da krymper klaringen. Leddene er ikke testprintet ennå.',
      ord: 'print eksport stl 3mf støtte',
    },
  ],
};

export default plugin;
