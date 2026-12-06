import data from './prosjekter.json';
import { stasjonSvg } from '../render/streng';

export interface Prosjekt {
  slug: string; navn: string; kategori: string; stasjon: string;
  kort: string; prinsipp: string; beskrivelse: string[]; illustrasjon: string;
}
export const PROSJEKTER: Prosjekt[] = data.prosjekter;

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Prosjektradene på forsiden. Lesbare uten JavaScript; figuren er bare et anker for motoren. */
export function prosjektRader(): string {
  return PROSJEKTER.map((p, i) => `
    <article class="prosjekt" id="prosjekt-${p.slug}" aria-labelledby="p-${p.slug}">
      <div class="prosjekt-fig" data-stasjon="${esc(p.stasjon)}" aria-hidden="true"></div>
      <div class="prosjekt-tekst">
        <p class="kicker"><span>04.${i + 1}</span> ${esc(p.kategori)}</p>
        <h3 id="p-${p.slug}">${esc(p.navn)}</h3>
        <p>${esc(p.kort)}</p>
        <p class="prinsipp">${esc(p.prinsipp)}</p>
        <p class="merkelapp">Illustrasjon av prinsippet · status ikke avklart</p>
        <p><a class="knapp knapp--strek" href="prosjekter/${p.slug}/">Les om ${esc(p.navn)} <i aria-hidden="true">→</i></a></p>
      </div>
    </article>`).join('');
}

/** Egen, lesbar side per prosjekt. Illustrasjonen er tegnet ved bygging, så den virker uten JavaScript. */
export function prosjektSide(p: Prosjekt): string {
  const i = PROSJEKTER.indexOf(p);
  const forrige = PROSJEKTER[(i + PROSJEKTER.length - 1) % PROSJEKTER.length];
  const neste = PROSJEKTER[(i + 1) % PROSJEKTER.length];
  const svg = stasjonSvg(p.stasjon, 720, 560, `Illustrasjon av prinsippet i ${p.navn}`);
  return `<!DOCTYPE html>
<html lang="nb" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(p.navn)} · Designporten Studio</title>
<meta name="description" content="${esc(p.kort)}">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#f7f3ec">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 32 32%27%3E%3Crect width=%2732%27 height=%2732%27 fill=%27%23f7f3ec%27/%3E%3Cpath d=%27M8 27V15a8 8 0 0 1 16 0v12%27 fill=%27none%27 stroke=%27%23e66b19%27 stroke-width=%274%27 stroke-linecap=%27round%27/%3E%3C/svg%3E">
<script type="module" src="/src/detalj.ts"></script>
</head>
<body class="detalj">
<a class="hopp" href="#innhold">Hopp til innholdet</a>
<header class="topp topp--detalj">
  <a class="merke" href="../../"><span>Designporten</span> <b>Studio</b></a>
  <nav class="detalj-nav" aria-label="Hovedmeny">
    <a href="../../#prosjekter">Alle prosjekter</a>
    <a class="knapp knapp--liten" href="../../#kontakt">Kontakt</a>
  </nav>
</header>
<main id="innhold" tabindex="-1" class="detalj-innhold">
  <p class="kicker"><span>Prosjekt</span> ${esc(p.kategori)}</p>
  <h1>${esc(p.navn)}</h1>
  <p class="ingress">${esc(p.kort)}</p>
  <figure class="detalj-fig">
    ${svg}
    <figcaption><b>Illustrasjon.</b> ${esc(p.illustrasjon)}</figcaption>
  </figure>
  <section aria-labelledby="h-prinsipp">
    <h2 id="h-prinsipp">Prinsippet</h2>
    <p class="prinsipp">${esc(p.prinsipp)}</p>
    ${p.beskrivelse.map((t) => `<p>${esc(t)}</p>`).join('\n    ')}
  </section>
  <section aria-labelledby="h-status">
    <h2 id="h-status">Status</h2>
    <p>Ikke avklart. Lanseringsstatus, skjermbilder og lenker legges inn når de er bekreftet.</p>
  </section>
  <nav class="bla" aria-label="Andre prosjekter">
    <a href="../${forrige.slug}/"><span>Forrige</span> ${esc(forrige.navn)}</a>
    <a href="../${neste.slug}/"><span>Neste</span> ${esc(neste.navn)}</a>
  </nav>
  <p class="handlinger">
    <a class="knapp" href="../../#kontakt">Start en samtale <i aria-hidden="true">→</i></a>
    <a class="knapp knapp--strek" href="../../#prosjekter">Tilbake til prosjektene</a>
  </p>
</main>
<footer class="bunn"><p><b>Designporten Studio</b> · testside. Tekster og prosjektstatus er utkast.</p></footer>
</body>
</html>
`;
}
