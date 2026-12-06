/**
 * Kontaktskjemaet har ingen mottaker ennå. Det validerer, og viser en forhåndsvisning av
 * meldingen. Det påstår aldri at noe er sendt.
 */
export function lagSkjema(): void {
  const skjema = document.getElementById('skjema') as HTMLFormElement | null;
  const status = document.getElementById('skjema-status');
  if (!skjema || !status) return;

  const feilFor = (felt: HTMLInputElement | HTMLTextAreaElement): string => {
    const v = felt.value.trim();
    if (!v) return 'Fyll ut dette feltet.';
    if (felt.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'Skriv en gyldig e-postadresse, for eksempel navn@eksempel.no.';
    return '';
  };

  const visFeil = (felt: HTMLInputElement | HTMLTextAreaElement, tekst: string): void => {
    const id = `${felt.id}-feil`;
    let el = document.getElementById(id);
    if (!tekst) {
      el?.remove();
      felt.removeAttribute('aria-invalid');
      felt.removeAttribute('aria-describedby');
      return;
    }
    if (!el) {
      el = document.createElement('span');
      el.id = id;
      el.className = 'felt-feil';
      felt.parentElement?.appendChild(el);
    }
    el.textContent = tekst;
    felt.setAttribute('aria-invalid', 'true');
    felt.setAttribute('aria-describedby', id);
  };

  const felter = Array.from(skjema.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'));
  for (const f of felter) f.addEventListener('input', () => { if (f.hasAttribute('aria-invalid')) visFeil(f, feilFor(f)); });

  skjema.addEventListener('submit', (e) => {
    e.preventDefault();
    let forste: HTMLElement | null = null;
    for (const f of felter) {
      const feil = feilFor(f);
      visFeil(f, feil);
      if (feil && !forste) forste = f;
    }
    status.textContent = '';
    if (forste) {
      forste.focus();
      return;
    }
    const overskrift = document.createElement('p');
    const sterk = document.createElement('b');
    sterk.textContent = 'Ikke sendt.';
    overskrift.append(sterk, ' Skjemaet er ikke koblet til ennå. Slik ville meldingen sett ut:');
    const dl = document.createElement('dl');
    for (const f of felter) {
      const dt = document.createElement('dt');
      dt.textContent = skjema.querySelector(`label[for="${f.id}"]`)?.textContent ?? f.name;
      const dd = document.createElement('dd');
      dd.textContent = f.value.trim();
      dl.append(dt, dd);
    }
    status.append(overskrift, dl);
  });
}
