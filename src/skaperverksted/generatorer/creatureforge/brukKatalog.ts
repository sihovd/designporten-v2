/** The catalogue for the UI: loaded once, shared by every component as a signal. */
import { signal } from '@preact/signals';
import { hentKatalog, type Katalog } from './katalog';

const katalog = signal<Katalog | null>(null);
const feil = signal<string | null>(null);
let startet = false;

export function brukKatalog(): { katalog: Katalog | null; feil: string | null } {
  if (!startet) {
    startet = true;
    hentKatalog().then(
      (k) => (katalog.value = k),
      () => {
        startet = false;
        feil.value = 'Modulene kunne ikke lastes. Sjekk nettforbindelsen og last siden på nytt.';
      },
    );
  }
  return { katalog: katalog.value, feil: feil.value };
}
