/**
 * The price estimate on the Studio page (docs/design/studio.md, «The calculator»).
 * Reads the form, shows the range and hands the choices to the contact form.
 * Figures and rules live in src/lib/studio/priser.ts.
 */
import { anslag, kr, type Storrelse, type Valg } from '@/lib/studio/priser';

export function startStudioKalkulator(): void {
  const skjema = document.querySelector<HTMLFormElement>('[data-kalk]');
  if (!skjema) return;
  const sum = skjema.querySelector<HTMLElement>('[data-kalk-sum]')!;
  const maned = skjema.querySelector<HTMLElement>('[data-kalk-maned]')!;
  const knapp = skjema.querySelector<HTMLButtonElement>('[data-kalk-send]')!;
  const tom = sum.dataset.tom ?? '';
  let sisteTekst = '';

  function les(): Valg {
    const valg: Valg = { tjenester: {}, tillegg: [] };
    for (const boks of skjema!.querySelectorAll<HTMLInputElement>('[data-kalk-tjeneste]')) {
      const rad = boks.closest<HTMLElement>('[data-kalk-rad]')!;
      const storrelser = rad.querySelectorAll<HTMLInputElement>('input[type="radio"]');
      for (const r of storrelser) r.disabled = !boks.checked;
      rad.classList.toggle('er-valgt', boks.checked);
      if (!boks.checked) continue;
      const valgt = [...storrelser].find((r) => r.checked);
      valg.tjenester[boks.value] = (valgt?.value ?? 'lite') as Storrelse;
    }
    for (const boks of skjema!.querySelectorAll<HTMLInputElement>('[data-kalk-tillegg]:checked')) {
      valg.tillegg.push(boks.value);
    }
    return valg;
  }

  function oppdater(): void {
    const a = anslag(les());
    knapp.disabled = !a;
    if (!a) {
      sum.textContent = tom;
      maned.hidden = true;
      sisteTekst = '';
      return;
    }
    sum.textContent = `${kr(a.fra)} – ${kr(a.til)}`;
    maned.hidden = a.perManed === 0;
    maned.textContent = a.perManed ? `pluss ${kr(a.perManed)} i måneden` : '';
    sisteTekst =
      `Jeg har brukt priskalkulatoren og ønsker et tilbud på:\n` +
      a.linjer.map((l) => `- ${l}`).join('\n') +
      `\nAnslaget viste ${kr(a.fra)} – ${kr(a.til)} eks. mva.` +
      (a.perManed ? ` pluss ${kr(a.perManed)} i måneden.` : '') +
      `\n\n`;
  }

  skjema.addEventListener('change', oppdater);
  skjema.addEventListener('submit', (e) => e.preventDefault());

  // Hand the choices to the contact form; never overwrite what the visitor has written.
  let fylt = '';
  knapp.addEventListener('click', () => {
    const felt = document.querySelector<HTMLTextAreaElement>(knapp.dataset.kalkSend ?? '');
    if (!felt || !sisteTekst) return;
    if (felt.value.trim() === '' || felt.value === fylt) felt.value = sisteTekst;
    else if (!felt.value.includes(sisteTekst.trim())) felt.value = `${sisteTekst}${felt.value}`;
    fylt = felt.value;
    const stille = matchMedia('(prefers-reduced-motion: reduce)').matches;
    felt.scrollIntoView({ behavior: stille ? 'auto' : 'smooth', block: 'center' });
    felt.focus({ preventScroll: true });
    felt.setSelectionRange(felt.value.length, felt.value.length);
  });

  oppdater();
}
