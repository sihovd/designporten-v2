/**
 * The price calculator on the Studio page (docs/design/studio.md, «The calculator»).
 * Reads the form, shows the range and hands the choices to the contact form.
 * The figures live in src/lib/studio/priser.ts.
 */
import { anslag, kr } from '@/lib/studio/priser';

export function startStudioKalkulator(): void {
  const skjema = document.querySelector<HTMLFormElement>('[data-kalk]');
  if (!skjema) return;
  const sum = skjema.querySelector<HTMLElement>('[data-kalk-sum]')!;
  const knapp = skjema.querySelector<HTMLButtonElement>('[data-kalk-send]')!;
  const { tom = '', tilbud = '' } = sum.dataset;
  let sisteTekst = '';
  let valgt: string[] = [];

  function oppdater(): void {
    valgt = [...skjema!.querySelectorAll<HTMLInputElement>('[data-kalk-produkt]:checked')].map(
      (b) => b.value,
    );
    const a = anslag(valgt);
    knapp.disabled = !a;
    if (!a) {
      sum.textContent = tom;
      sisteTekst = '';
      return;
    }
    // no figure above the limit: that is a talk and a non-binding offer
    sum.textContent = a.fra === null ? tilbud : `fra ${kr(a.fra)}`;
    sisteTekst =
      `Jeg ønsker et uforpliktende tilbud på:\n` + a.linjer.map((l) => `- ${l}`).join('\n') + `\n\n`;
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
    // What the enquiry is about, for the CRM (docs/crm.md).
    const kategori = felt.form?.querySelector<HTMLInputElement>('[name="kategori"]');
    if (kategori) kategori.value = valgt.join(',');
    const stille = matchMedia('(prefers-reduced-motion: reduce)').matches;
    felt.scrollIntoView({ behavior: stille ? 'auto' : 'smooth', block: 'center' });
    felt.focus({ preventScroll: true });
    felt.setSelectionRange(felt.value.length, felt.value.length);
  });

  oppdater();
}
