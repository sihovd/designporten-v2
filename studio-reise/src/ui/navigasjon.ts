import { Kapittel } from '../reise/layout';

/**
 * Navigasjon: ekte lenker til hvert kapittel. Reisekartet viser gjennomført bane,
 * nåværende kapittel og kommende destinasjoner. Historikken fylles bare ved klikk,
 * aldri per scroll.
 */
export class Navigasjon {
  private lenker = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-kapittel-lenke]'));
  private kart = document.getElementById('reisekart') as HTMLElement;
  private knapp = document.getElementById('meny') as HTMLButtonElement;
  private nr = this.knapp.querySelector('.meny-nr') as HTMLElement;
  private navn = this.knapp.querySelector('.meny-navn') as HTMLElement;
  private strek = document.querySelector('.framdrift i') as HTMLElement;
  private aktiv = '';
  private sistFramdrift = -1;

  constructor() {
    this.knapp.hidden = false;
    this.knapp.addEventListener('click', () => this.vis(!this.aapen()));
    this.kart.addEventListener('click', (e) => {
      if ((e.target as Element).closest('a')) this.vis(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.aapen()) {
        this.vis(false);
        this.knapp.focus();
      }
    });
    document.addEventListener('pointerdown', (e) => {
      if (this.aapen() && !(e.target as Element).closest('#reisekart, #meny')) this.vis(false);
    });
  }

  private aapen(): boolean {
    return this.knapp.getAttribute('aria-expanded') === 'true';
  }

  vis(paa: boolean): void {
    this.knapp.setAttribute('aria-expanded', String(paa));
    this.kart.classList.toggle('er-aapen', paa);
  }

  /** Oppdateres fra scroll. Billig: bare tekst og én CSS-variabel. */
  oppdater(y: number, vh: number, kapitler: Kapittel[], maksScroll: number): void {
    if (!kapitler.length) return;
    const linje = y + vh * 0.38;
    let k = 0;
    for (let i = 0; i < kapitler.length; i++) if (linje >= kapitler[i].topp) k = i;
    if (y >= maksScroll - 2) k = kapitler.length - 1;
    const kap = kapitler[k];
    const frac = Math.min(1, Math.max(0, (linje - kap.topp) / Math.max(1, kap.hoyde)));
    const framdrift = k === kapitler.length - 1 && y >= maksScroll - 2 ? 1 : (k + frac) / (kapitler.length - 1);
    const f = Math.round(Math.min(1, framdrift) * 1000) / 1000;
    if (f !== this.sistFramdrift) {
      this.kart.style.setProperty('--framdrift', String(f));
      this.strek.style.transform = `scaleX(${Math.min(1, Math.max(0, y / maksScroll)).toFixed(3)})`;
      this.sistFramdrift = f;
    }
    if (kap.id === this.aktiv) return;
    this.aktiv = kap.id;
    this.lenker.forEach((a, i) => {
      const er = a.dataset.kapittelLenke === kap.id;
      if (er) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
      a.parentElement!.classList.toggle('er-forbi', i < k);
    });
    const lenke = this.lenker.find((a) => a.dataset.kapittelLenke === kap.id);
    this.nr.textContent = lenke?.querySelector('.nr')?.textContent ?? '';
    this.navn.textContent = lenke?.querySelector('.navn')?.textContent ?? '';
  }

  get aktivtKapittel(): string {
    return this.aktiv;
  }
}
