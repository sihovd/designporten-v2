# Studio-reisen (testapp)

En scrollreise for Designporten Studio, bygget videre fra MorphForge-eksperimentet. Seks kapitler (Studio, Muligheter, Kompetanse, Prosjekter, Samarbeid, Kontakt) der én vektorform følger leseren gjennom hele siden og skifter form ved hver stasjon.

Dette er et **utkast i et eget prosjekt**. Det er ikke koblet til designporten.no, CMS-et, CRM eller noe skjema som sender. Hovedsiden i repoet er urørt.

## Kommandoer

Krever Node 22 eller nyere. Kjør fra denne mappen (`studio-reise/`).

```bash
npm ci              # installer nøyaktig det som står i package-lock.json
npm run dev         # utviklingsserver på http://localhost:5173/
npm run build       # typesjekk (tsc) + produksjonsbygg til dist/
npm run preview     # server dist/ på http://localhost:4173/
npm test            # akseptansetest mot preview (start preview først)
```

`npm test` skriver skjermbilder til `tests/skudd/` og resultatet til `tests/rapport.json`. Den bruker Playwright med Chromium.

## Parametre for testing

| Parameter | Virkning |
|---|---|
| `?debug=1` | Feilsøkingspanel: kapittel, global og lokal framdrift, stasjon, segment, bilde-tid p50/p95, rendertid, kvalitet, hash og «Vis hold». |
| `?static=1` | Tvinger stille modus (som «Bevegelse av» og `prefers-reduced-motion`). |
| `?motion=1` | Tvinger bevegelse på selv med redusert bevegelse i systemet. |
| `?intro=0` | Hopper over åpningsanimasjonen. |
| `?idle=0` | Slår av tomgangsbølgen (for deterministiske bilder). |
| `?q=0`, `?q=1`, `?q=2` | Låser kvalitetstrinn (128 punkter + ekko, 96 + ekko, 72). Uten parameter velges trinn automatisk. |

Brukerens eget valg på «Bevegelse»-bryteren lagres i `localStorage` (`studio-bevegelse`).

## Struktur

Modulnavnene fra oppdraget og hvor de bor:

| Oppdraget | Fil | Ansvar |
|---|---|---|
| JourneyController | `src/main.ts` | Løkken, inndata (scroll, peker, berøring), modusbytte, oppstart og dyplenker. Løkken stopper når ingenting endrer seg. |
| Timeline | `src/reise/tidslinje.ts` | Gjør stasjonenes plass i dokumentet om til hold og overganger, og scrollposisjon om til `{i, t, u}`. |
| LayoutRegistry | `src/reise/layout.ts` | Måler `data-anker`, `data-stasjon` og `data-kapittel` i dokumentkoordinater. |
| SceneAdapter | `src/motor/tilstander.ts` + `src/motor/motor.ts` | Én klasse per stasjon (Portal, Blomst, Flette, Rom, By, Poly, Kart, Mønster, Samling) som bygger konturer fra målt layout. Motoren parer punkter mellom stasjoner og blander form, stil og farge. |
| Navigation | `src/ui/navigasjon.ts` | Fast reisekart, meny, framdrift, `aria-current`. |
| Content | `index.html`, `src/innhold/` | Ekte HTML. Prosjektene ligger i `prosjekter.json`; prosjektsidene lages ved bygging. |
| Renderer | `src/render/svg.ts`, `src/render/streng.ts` | SVG i nettleseren, og SVG som tekst for prosjektsider og stille modus. |

Geometrien (buelengde-sampling, punktsamsvar, vridd bånd) og fargene (OKLCH) er hentet fra MorphForge i `src/geometri/` og `src/farge/`.

### Hvordan reisen virker

- Hver stasjon har et anker i HTML-en. Formen står stille mens ankeret er rundt midten av skjermen (et «hold»), og forvandles mellom holdene.
- Formen ligger i dokumentkoordinater og følger siden. Under en overgang flyttes den med kameraet, så den er synlig hele veien og lander der neste innhold står.
- Midt i en overgang dempes båndene, så teksten alltid er lesbar.
- Scroll er helt vanlig. Ingen kapring, ingen snapping. Rask scroll og rygging gir samme bilde som rolig scroll (testet med hash av bildet).

## Redigere innhold

- Tekster i kapitlene: `index.html`.
- Prosjekter: `src/innhold/prosjekter.json` (navn, kategori, stasjon, kort tekst, prinsipp, beskrivelse, illustrasjon). Hver post blir en rad på forsiden og en egen side på `prosjekter/<slug>/`.
- Farger og skrift: `src/stil/felles.css` (tokens øverst).

## Hosting

Bygget er statisk og bruker relative stier (`base: './'`), så `dist/` kan legges i en hvilken som helst mappe, for eksempel `/studio/`. Prosjektsidene ligger som `prosjekter/<slug>/index.html`, så serveren må levere `index.html` for mapper (det gjør one.com og de fleste andre).

## Ytelse

Målt i hodeløs Chromium med programvaregrafikk i skyen, ikke på en ekte maskin. Tallene er derfor forsiktige.

| Visning | p50 | p95 | Render per bilde | Lange oppgaver |
|---|---|---|---|---|
| 1440×900, automatisk (96 punkter) | 16,7 ms | 33,4 ms | ca. 2,5 ms | 0 |
| 1440×900, `q=0` (128 punkter + ekko) | 16,7 ms | 33,4 ms | ca. 3,6 ms | 0 |
| 390×844, automatisk | 16,7 ms | 33,3 ms | ca. 2,4 ms | 0 |
| 390×844, 4× tregere CPU | 33,3 ms | 50 ms | ca. 9,7 ms | 7 |

Tallene varierer mellom kjøringer i skyen (en tidligere kjøring ga p95 16,8 ms på de tre første). Selve tegningen tar 2 til 4 ms per bilde; resten er nettleserens egen maling i programvare. Med fire ganger tregere CPU faller den til rundt 30 bilder i sekundet.

Hva som ble gjort med det gamle eksperimentet: SVG-filtre (blur, skygge) og `mix-blend-mode` var de store kostnadene. Her finnes ingen filtre og ingen blandingsmoduser. Skygger og glød er egne bånd med gjennomsiktighet, og bare `d`-attributter og noen få farger endres per bilde.

## Kjente svakheter

- Ytelse er bare målt i skyen. Bør sjekkes på en vanlig mobil og en eldre bærbar.
- Lave skjermer (liggende mobil) er bare testet med én lav visning. Overgangene blir kortere der.
- Illustrasjonene på prosjektsidene er stillbilder av samme form, ikke bilder av de ekte prosjektene.
- Skjemaet sender ingenting. Det viser bare hva som ville blitt sendt.

## Ikke avklart før produksjon

- Endelige tekster i alle kapitler (dagens tekst er et utkast).
- Kontaktinformasjon (e-post, telefon, adresse er merket «Bekreftes før lansering»).
- Status, lenker og bilder for CityForge, PolyForge, Mapster og PatternForge.
- Kobling av skjemaet til CRM-et i CMS-et.
- Plassering under `/studio/` på designporten.no og forholdet til Print-sidene.
- Om den nye skriften (Schibsted Grotesk) og den oransje profilen skal gjelde hele nettstedet.
