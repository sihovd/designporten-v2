/**
 * Navigasjonen: ekte lenker til kapitlene. Kartet viser gjennomført bane, kapittelet du står i
 * og det som kommer. Adressen oppdateres uten å fylle historikken.
 */
export interface Navigasjon {
  oppdater(aktiv: number, framdrift: number): void;
}

export function lagNavigasjon(): Navigasjon {
  const lenker = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-kapittel-lenke]'));
  const kart = document.getElementById('reisekart');
  const meny = document.getElementById('meny') as HTMLButtonElement | null;
  const menyNr = meny?.querySelector('.meny-nr');
  const menyNavn = meny?.querySelector('.meny-navn');
  const spor = Array.from(document.querySelectorAll<HTMLElement>('.framdrift i, .reisekart-spor i'));
  let forrige = -1;
  let forrigeF = -1;

  const lukk = (fokus = false): void => {
    if (!kart || !meny) return;
    kart.classList.remove('apen');
    meny.setAttribute('aria-expanded', 'false');
    if (fokus) meny.focus();
  };
  if (meny && kart) {
    meny.hidden = false;
    meny.addEventListener('click', () => {
      const apen = kart.classList.toggle('apen');
      meny.setAttribute('aria-expanded', String(apen));
      if (apen) (kart.querySelector('a[aria-current]') as HTMLElement | null ?? lenker[0])?.focus();
    });
    kart.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('a')) lukk();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && kart.classList.contains('apen')) lukk(true);
    });
    document.addEventListener('click', (e) => {
      const m = e.target as Node;
      if (kart.classList.contains('apen') && !kart.contains(m) && !meny.contains(m)) lukk();
    });
  }

  return {
    oppdater(aktiv, framdrift) {
      if (Math.abs(framdrift - forrigeF) > 0.0005) {
        forrigeF = framdrift;
        for (const s of spor) s.style.transform = `scaleX(${framdrift.toFixed(4)})`;
      }
      if (aktiv === forrige) return;
      forrige = aktiv;
      lenker.forEach((a, i) => {
        if (i === aktiv) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
        a.classList.toggle('besokt', i < aktiv);
      });
      const a = lenker[aktiv];
      if (a && menyNr && menyNavn) {
        menyNr.textContent = a.querySelector('.nr')?.textContent ?? '';
        menyNavn.textContent = a.querySelector('.navn')?.textContent ?? '';
      }
    },
  };
}
