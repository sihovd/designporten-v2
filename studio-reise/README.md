# Studio-reisen (testapp, andre forsøk)

En scrollreise for Designporten Studio, bygget videre fra MorphForge runde 3. Seks kapitler (Studio, Muligheter, Kompetanse, Prosjekter, Samarbeid, Kontakt). Tolv silkebånd følger leseren gjennom hele siden: de er port, blomst, flette, rom, by, fasettert form, kartlag, mønster, tau og port igjen, og mellom hvert motiv samler de seg til en strøm som renner videre nedover.

Dette er et **utkast i et eget prosjekt**. Det er ikke koblet til designporten.no, CMS-et, CRM eller noe skjema som sender. Hovedsiden i repoet er urørt.

## Kommandoer

Krever Node 22 eller nyere. Kjør fra denne mappen (`studio-reise/`).

```bash
npm ci                # installer nøyaktig det som står i package-lock.json
npm run dev           # utviklingsserver på http://localhost:5173/
npm run build         # typesjekk (tsc) + produksjonsbygg til dist/
npm run preview       # server dist/ på http://localhost:4173/
npm test              # akseptansetest mot preview (start preview først)
npm run stillbilder   # tegn stillbildene på nytt (preview må kjøre), bygg så en gang til
```

`npm test` skriver skjermbilder til `tests/skudd/` og resultatet til `tests/rapport.json`. Testene bruker Playwright med Chromium. Finnes ikke Playwrights egen nettleser, brukes `/opt/pw-browsers/chromium` eller stien i `CHROMIUM_STI`.

## Parametre for testing

| Parameter | Virkning |
|---|---|
| `?debug=1` | Feilsøkingspanel: kapittel, global og lokal framdrift, segment, bilde-tid p50/p95, rendertid, lange oppgaver, kvalitet, hash, posisjonsglider og «Pause tomgang». |
| `?static=1` | Tvinger stille modus (som «Bevegelse av» og `prefers-reduced-motion`). |
| `?motion=1` | Tvinger bevegelse på selv med redusert bevegelse i systemet. |
| `?intro=0` | Hopper over åpningen (punkt blir strek blir port). |
| `?idle=0` | Slår av tomgangsbevegelsen (for deterministiske bilder). |
| `?q=0`, `?q=1`, `?q=2` | Låser kvalitetstrinn (oppløsning 2x, 1,5x, 1x uten skygger). Uten parameter velges trinn automatisk. |

Valget på «Bevegelse»-bryteren lagres i `localStorage` (`studio-bevegelse`).

## Struktur

| Oppdraget | Fil | Ansvar |
|---|---|---|
| JourneyController | `src/main.ts` | Leser nettleserens egen scroll, driver løkken (bare når noe endrer seg), åpning, tomgang, modusbytte og dyplenker. |
| JourneyTimeline | `src/reise/tidslinje.ts` | Gjør stasjonenes målte plass i dokumentet om til `{segment, t}`. Ingen hardkodede scrollgrenser. |
| LayoutRegistry | `src/reise/layout.ts` | Måler `data-stasjon` og `data-kapittel` ved resize, fontlast og når innholdet endrer høyde. Aldri per bilde. |
| SceneAdapter | `src/motor/stasjoner.ts`, `src/motor/motor.ts` | Stasjonene legger de tolv båndene ut i en form. `Motor.evaluer(segment, t, …)` er en ren funksjon: form, vridning, farge (OKLCH) og strømmen mellom stasjonene. |
| Lokal respons | `src/motor/beroring.ts` | Fjærrespons når pekeren eller en finger stryker over et bånd. Inngår ikke i hovedtilstanden. |
| Navigation | `src/ui/navigasjon.ts` | Reisekartet i toppen, mobilmenyen, `aria-current`, framdrift. |
| Content | `index.html`, `src/innhold/` | Ekte HTML. Prosjektene ligger i `prosjekter.json` og blir rader på forsiden og egne sider ved bygging. |
| Renderer | `src/render/gl.ts` | WebGL: én trekantstripe per bånd; lys, glans, bakside, skygge og kantuskarphet i shaderen. |

Fra MorphForge er dette beholdt: tolv bånd med faste ID-er, modellen «alt er en polylinje», buelengde-sampling med hjørner på samplepunkter (`src/geometri/bane.ts`), valg av retning per bånd ut fra korteste reise, båndvridning, OKLCH med korteste fargetonebane og gamut-håndtering (`src/farge/oklch.ts`), HTML-ankre som eier layouten, `evaluer` som ren funksjon, hash av hovedgeometrien, adaptiv kvalitet, feilsøkingspanelet og fjærresponsen.

Nytt: et bånd har en halvbredde-vektor per punkt. Langs normalen gir det et silkebånd, en fast vektor gir en flate (vegg, tak, etasje), og en vektor som vokser fra null gir en fasett. Slik kan de samme båndene være både fri silke og presise strukturer.

### Hvorfor WebGL

MorphForge runde 2 målte at SVG-filtrene og blandingsmodusene var kostnaden (p95 66,6 ms). Her finnes ingen filtre, blandingsmoduser eller `backdrop-filter`. Lys, skygge og dybde regnes per piksel i shaderen, og geometrien for alle båndene lastes opp som én buffer per bilde. Reserve: uten WebGL går siden automatisk i stille modus.

### Stille modus og uten JavaScript

Med `prefers-reduced-motion`, med bryteren av, uten WebGL og uten JavaScript er siden en vanlig, komplett nettside. Motivene vises som ferdige bilder (`public/stillbilder/`, tegnet av samme motor med `npm run stillbilder`).

## Redigere innhold

- Tekster i kapitlene: `index.html`.
- Prosjekter: `src/innhold/prosjekter.json`. Hver post blir en rad på forsiden og en egen side på `prosjekter/<slug>/`.
- Farger og skrift: toppen av `src/stil/felles.css`. Båndenes paletter: `src/farge/oklch.ts`.

## Hosting

Bygget er statisk og bruker relative stier (`base: './'`), så `dist/` kan legges i en hvilken som helst mappe. Prosjektsidene ligger som `prosjekter/<slug>/index.html`, så serveren må levere `index.html` for mapper (det gjør one.com og de fleste andre).

## Tester og ytelse

Siste kjøring: 85 av 85 kontroller bestått (`tests/rapport.json`). De dekker 390, 768, 1440 og lav visning (1024×480), 200 % zoom, determinisme (samme posisjon gir samme hash og pikselidentisk bilde), rask scroll med hjul og finger i begge retninger, resize midt i en forvandling, kapittellenker, dyplenker ved første last og oppfrisking, tilbake/frem, at historikken ikke fylles, mobilmeny, tastatur og fokus, redusert bevegelse, bryteren, uten JavaScript, skjemaet (sender ingenting og sier «Ikke sendt»), prosjektsidene, axe uten alvorlige funn og ingen konsollfeil.

Ytelse, hele reisen scrollet på 12 sekunder. Målt i hodeløs Chromium **uten GPU** (programvaregrafikk i en sky-container med 2 kjerner), altså et forsiktig miljø og ikke en ekte maskin:

| Visning | p50 | p95 | Maks | Motor + opplasting per bilde | Lange oppgaver |
|---|---|---|---|---|---|
| 1440×900 | 16,7 ms | 33,4 ms | 50,1 ms | ca. 1,4 ms | 0 |
| 390×844 (2x) | 16,7 ms | 33,3 ms | 50,1 ms | ca. 1,6 ms | 0 |
| 390×844, 4x tregere CPU | 16,7 ms | 50,0 ms | 83,3 ms | ca. 7,4 ms | 22 |

Uten GPU trappet siden selv ned oppløsningen ett trinn (to trinn med strupet CPU). Med en vanlig GPU er shaderen lett, men det er ikke målt.

## Ikke testet

- Ekte telefoner, nettbrett og maskiner med GPU. Mobilbredder er emulert.
- Safari og Firefox. Bare Chromium.
- Skjermleser (VoiceOver, NVDA). Semantikk, fokus og axe er sjekket maskinelt.
- Mobilens adressefelt som skjules under scrolling. Koden bygger ikke om layouten for små høydeendringer, men det er ikke prøvd på ekte enhet.

## Kjente svakheter

- På smale skjermer går strømmen mellom to motiver gjennom tekstkolonnen et øyeblikk. Den er dempet der og teksten har lys glorie, men lesbarheten er svakere akkurat i overgangen. På brede skjermer går strømmen på høyre side, utenom teksten.
- Midt i en overgang er båndenes form en blanding og kan krysse seg selv. Det telles ikke og forhindres ikke.
- Rekkefølgen båndene tegnes i byttes brått når to bånd passerer hverandre i dybden under en overgang.
- Stillbildene er tegnet for én størrelse og skaleres på mobil.
- Prosjektsidenes illustrasjoner er stillbilder av motivet, ikke bilder av ekte prosjekter.

## Ikke avklart før produksjon

- Endelige tekster i alle kapitler (dagens tekst er et utkast).
- Kontaktinformasjon (e-post og telefon er merket «Bekreftes før lansering»).
- Status, lenker og bilder for CityForge, PolyForge, Mapster og PatternForge.
- Kobling av skjemaet til CRM-et.
- Plassering under `/studio/` på designporten.no og forholdet til Print-sidene.
- Om skriftene (Fraunces og Schibsted Grotesk) skal brukes utenfor denne testen.
