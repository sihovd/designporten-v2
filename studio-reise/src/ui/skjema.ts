/**
 * Kontaktskjemaet er ikke koblet til noe. Knappen viser hvordan meldingen blir, og sier
 * tydelig at ingenting er sendt. Ingen falske suksessmeldinger.
 */
export function initSkjema(): void {
  const skjema = document.getElementById('skjema') as HTMLFormElement | null;
  const status = document.getElementById('skjema-status');
  if (!skjema || !status) return;
  skjema.addEventListener('submit', (e) => {
    e.preventDefault();
    status.replaceChildren();
    const felt = Array.from(skjema.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'));
    const feil = felt.filter((f) => !f.checkValidity());
    felt.forEach((f) => f.setAttribute('aria-invalid', String(!f.checkValidity())));
    if (feil.length) {
      const p = document.createElement('p');
      p.className = 'skjema-feil';
      p.textContent = `Fyll ut ${feil.map((f) => (skjema.querySelector(`label[for="${f.id}"]`)?.textContent ?? '').toLowerCase()).join(', ')}. Ingenting er sendt.`;
      status.append(p);
      feil[0].focus();
      return;
    }
    const data = new FormData(skjema);
    const tekst = `Fra: ${data.get('navn')} <${data.get('epost')}>\n\n${data.get('ide')}`;
    const p = document.createElement('p');
    p.innerHTML = '<b>Ikke sendt.</b> Skjemaet er ikke koblet til ennå. Slik vil meldingen se ut:';
    const pre = document.createElement('pre');
    pre.textContent = tekst;
    const kopier = document.createElement('button');
    kopier.type = 'button';
    kopier.className = 'knapp knapp--strek knapp--liten';
    kopier.textContent = 'Kopier teksten';
    kopier.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(tekst);
        kopier.textContent = 'Kopiert';
      } catch {
        kopier.textContent = 'Kunne ikke kopiere';
      }
    });
    status.append(p, pre, kopier);
  });
}
