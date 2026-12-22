# Designporten Studio

Part of the [master specification](../../DESIGNPORTEN_MASTER.md). Source: Sivert's package «Designporten_Studio_Claude_kompakt.zip» and his answers of 2026-12-03 (decision log, same date). The full plan with file-by-file changes, migrations, API and test plan is in the project files at `studio/plan.md`.

## What it is

Designporten has two areas on one platform:

| Area | What | Where | Accent |
|---|---|---|---|
| **Designporten Print** | 3D printing, the shop, Spesialdesign, Skaperverksted (today's site) | `/` and the existing addresses, unchanged | Lilla `#8438ED` |
| **Designporten Studio** | Web, software, interactive 3D, games and creative technology | `/studio/` | Orange `#E66B19` as identity colour (thread, chapter marks, buttons); lilla `#8438ED` and blue `#249BC8` in the geometry |

One backend (the PHP + MySQL CMS on one.com), one CRM ([crm.md](../crm.md)), one member account and one CMS login. Switching between Print and Studio never asks for a new sign-in. Logo and slogan «Vi gir ideer form» are kept.

Print's addresses never move (no `/print/` prefix), so links, search ranking and the shop are untouched.

## Pages

| Address | Content | Source of content |
|---|---|---|
| `/studio/` | The motif page: hero, five services, project names, contact form (see [The motif](#the-motif)) | Page texts (`src/content/sider/studio-forside.json`) |
| `/studio/prosjekter/` | Editorial, filterable gallery: search, category, status; empty state | Showcase in the CMS, rendered by PHP |
| `/studio/prosjekter/<slug>/` | Logo, value, hero media, video, real screenshots, features, public roadmap, product link, contact | Showcase in the CMS |
| `/studio/tjenester/` | Software, web, interactive 3D, games/learning, AI integration, product development; process and contact | Page texts |
| `/studio/om/` | Background, competence, creative philosophy | Page texts |
| `/studio/lab/` | Experiments, prototypes, beta tests; only approved content | Showcase entries marked `lab` |
| `/studio/kontakt/` | Name, e-mail, project category, message; straight into the CRM | Form → CRM |
| `/konto/` | Shared «Min konto» (unchanged) | Account module |

Texts that Sivert has not supplied are labelled placeholders. Nothing is taken from the mockups: no contact details, prices, numbers or progress.

## Navigation

- Shared header with the logo, a **Print | Studio** switch (two links, the current one marked with `aria-current`), the area's own menu, search, cart (Print) and «Min konto».
- Studio menu: Prosjekter · Tjenester · Studio (about) · Lab · Kontakt.
- The switch sits by the logo at every width, also on phones (2026-12-06), and is repeated at the top of the menu sheet. The current area is a filled marker in bold type, so it reads without colour. With the script on, the marker slides to the area you click before the next page arrives. Between 761 and 940 px the three paths move into the menu so the row never overflows; on the narrowest phones «Min konto» is in the menu.
- Shared footer with links to both areas.

## Showcase projects

Managed in the CMS without code changes, modelled on the blog (draft, preview, publish, unpublish, revisions, optimistic versions).

Fields: name, unique slug, logo (PNG/WebP), cover, gallery, video (YouTube/Vimeo link, loaded on click, with a poster image), short and long description, category, status (`konsept | alfa | beta | lansert`), product link (https, validated), roadmap with its own «show publicly» switch (off by default), featured, order, SEO title, description and share image, `lab`.

Visibility:

| Value | Meaning |
|---|---|
| `privat` | Only signed-in CMS users (preview). Anyone else gets 404, also on direct URLs. Its pictures are stored privately. |
| `skjult` | Published but not listed, not in the sitemap, `noindex`. Not access control. |
| `offentlig` | Listed, in the sitemap, indexed. |

Private pictures are not served from the public media folder; they are released when the project is published and withdrawn when it is unpublished.

Catalogue (confirm names, status and publication with Sivert before anything goes live): CityForge, Mapster, PatternForge, PolyForge, Connector Forge, DragonForge, CreatureForge, ShapeForge (function to be clarified), Fontograph, Adventsreisen, Lær i 3D, **Vectorium** (= «SVG Converter»), Spiria, Leirsystem. Designporten2 is the platform itself, not a public product.

## The motif

Source: Sivert's package «Designporten_Studio_Fable.zip» (CLAUDE.md, DESIGN.md, ENGINE.md, ACCEPTANCE.md, prototype.html), 2026-12-06. It replaces «The scene» (one layer of ribbons, gradients and light behind the whole site, 2026-12-03), which Sivert put aside after two scroll-journey attempts: «tungt og forvirrende». The principle now: light, warm, editorial; every graphic element has a role; no glassmorphism, generic cards or random swooshes.

**One motif, seven scenes.** 22 SVG paths with fixed names (`ramme`, `skille`, `linje-a…c`, `flate-a1…c3`, `node-a/b`, `knapp`, `prikk-a…c`, `grunn-a/b`) are drawn in seven scenes. Between scenes each element moves to its new role:

| Scene | Message | What the elements become |
|---|---|---|
| Portal (hero) | Vi gir ideer form. | Rings on a plinth, like the portal in Print's picture |
| Webdesign | Digitale opplevelser | The portal opens into a browser window with picture, heading, text and a button |
| Programvare | Verktøy som løser problemer | The picture becomes a canvas, the heading tools, the text sliders and a layer list |
| 3D og interaktivitet | Verdener du kan utforske | The panels get depth: three buildings, roads, water and a map pin on an isometric ground |
| AI og automatisering | Systemer som samarbeider | Roads become connections, buildings become nodes around a hub |
| Visuell identitet | Ideer får et uttrykk | The nodes gather into a mark; the rest becomes type and a palette |
| Kontakt | Fortell oss ideen din | A message, an answer on its way and a writing field, next to the real form |

- **Code:** `src/lib/studio/geometri.ts` (every shape is four corners with a radius, so a circle, a rounded rectangle, an isometric face and a line interpolate into each other), `src/lib/studio/scener.ts` (the scenes), `src/components/studio/Motiv.astro` (one scene drawn on the server), `src/scripts/studio-motor.ts` (motion).
- **Readable without motion.** Every section has its own finished picture in the HTML. Without JavaScript and with `prefers-reduced-motion` those pictures are the page.
- **Wide screens (≥ 960 px):** one picture stays in view while the text scrolls past; scenes rest while their text is read and change in the gap between two texts. **Narrow screens:** text and picture in normal document flow; each picture forms from the previous scene as it scrolls in. No scroll-jacking, no long forced sticky sequence on phones.
- **Engine rules:** progress is read from the real scroll position; a passive scroll listener asks for at most one animation frame; nothing runs while the tab is hidden or the motif is off screen; no permanent loop; no filters, blur, blend modes, video, Three.js or animation library.
- **Real controls:** the slider under «Programvare» is a real `<input type="range">` that changes the drawn object. The numbered index by the motif is real links to the sections.
- **Projects:** only names (CityForge, PolyForge, PatternForge, Kartmotoren) until Sivert has confirmed descriptions, status and pictures. No invented cases.
- **Texts** are proposals from the package, editable as page texts.
- **D-3:** the motif is functional, programmatic geometry that explains the services; it is not decorative artwork.

## The chapters

Source: Sivert's reference picture and the package «Studio-Journey-Claude-Skill.zip», 2026-12-08 (stored in the project files, `studio/studio-journey-skill/`). The picture is a generated concept, not facts: its phone number, address, film link, client names and renders are not used. What is taken from it: the warm paper, near-black bold type, orange as the one accent, six numbered chapters, one thin orange line through them, a dot rail on the right, and the headline «Vi gir ideer form.».

| Nr | Chapter (page text) | Content | Anchor |
|---|---|---|---|
| 01 | Studio | Headline, ingress, the portal | `#studio` |
| 02 | Kompetanse | The five scenes of the motif (web design, software, 3D, automation, identity) | `#webdesign` … `#identitet` |
| 03 | Muligheter | The four offers | `#tilbud` |
| 04 | Prosjekter | Earlier work | `#arbeider` |
| 05 | Samarbeid | The calculator and the way to a quote | `#pris` |
| 06 | Kontakt | The contact form | `#kontakt` |

- **Chapter mark** (`src/components/studio/Kapittel.astro`): number, a short orange rule and the name, above the chapter's title. The names are page texts. The order on the page follows the content that already stood there, so «Kompetanse» comes before «Muligheter»; the reference has them the other way round.
- **The thread** (`src/scripts/studio-kapitler.ts`): one 2 px orange line with a dot at every chapter mark. It runs down the margin beside a chapter's heading block, then swings across the page about once per screen, behind the content, and ends beside the contact form. On screens under 960 px it stays in the left margin. A faint track shows the whole way; the full-strength line and the dots fill as the page scrolls (one frame per scroll event, positions measured once per size change). It is a progress indicator and a guide between chapters, not free decoration. With reduced motion it is drawn whole and stands still. Without JavaScript there is no thread; the calculator (chapter 05) is hidden as before, and its dot is left out of the rail.
- **The rail:** six dots fixed at the right edge from 960 px, links to the chapters in a `nav`. The dot of the chapter on screen is filled and has `aria-current`; the name shows on hover and keyboard focus and is always there for screen readers. Each dot has a 28 px target.
- **The counter:** under 960 px a small «02 / 06» in the lower right corner instead of the rail (`aria-hidden`, needs the script).
- Native scrolling throughout; nothing is pinned or hijacked beyond the motif's own sticky picture.
- Not taken from the reference: «Se filmen», «Book et møte», contact details and social icons in the page, glossy 3D renders (the motif is our own geometry), external fonts. The reference's orange `#F56600` is not used; `#E66B19` is the value Sivert approved 2026-12-03.

## The lines

Sivert, 2026-12-08: the page looked good but not inviting enough; he asked for harmonic lines in the background and for a look at scroll-effect skills on GitHub.

- Three bundles of thin curves lie behind the Studio front page (`src/components/studio/Linjer.astro`, generated by `src/lib/studio/linjer.ts`). The lines in a bundle share one long swell, open and gather again along the way and never cross each other. Lilla to blue, and one bundle towards orange; fainter on the left where the text is read, and at half strength on narrow screens.
- **Scroll effect:** the bundles drift past each other by 70 and 210 px over the whole page, with CSS scroll-driven animations (`animation-timeline: scroll()`), which is what the scroll-effect skills on GitHub recommend for effects like this: no JavaScript, only `transform`, off the main thread. Browsers without support, and reduced motion, get the lines standing still.
- The layer is `aria-hidden`, takes no pointer events and has no filters or blend modes. Only on `/studio/`; Print is unchanged.

## The offers

Sivert, 2026-12-08: the page must go through what he can offer. Section `#tilbud` (`src/components/studio/Tilbud.astro`) lists four offers, each with something real to try or open, never an invented customer case:

1. **Minispill som reklame**: a ten-second example game on the page itself (`src/scripts/studio-spill.ts`), marked «Eksempel», no prize. Works with mouse, touch and keyboard; a timer runs only during a round.
2. **Programvare som sparer et steg**: points to Sign Forge.
3. **Reklame som engasjerer**: points to the page's own motif.
4. **Nettside med CMS og CRM**: points to Designporten Print, which runs on the same CMS. CRM is an offer only; no CRM is built (see the Studio plan).

Section `#arbeider` shows earlier work that exists and can be opened (Sign Forge, Vectorium, Form Forge, Designporten.no) and lists coming projects by name only. All words are page texts (`studio-forside.json`). Since 2026-12-22 the section is the portfolio in 3D, see [VectorFold](#vectorfold).

## The calculator

Section `#pris` (`src/components/studio/Kalkulator.astro`, `src/scripts/studio-kalkulator.ts`). The visitor ticks one or more of ten products in three groups (websites, configurators and web applications, games). One button writes the choices into the contact form's message field (never overwriting what the visitor wrote) and moves there. The section is hidden without JavaScript; the contact form still works.

**Prices are not fixed (Sivert, 2026-12-08).** His ten price ranges live in `src/lib/studio/priser.ts`. The page shows a «fra» price only when it is at most `tilbudsgrense` (15 000 kr): today «Profesjonell bedriftsnettside» and «Profiltilpasset minispill». Every other product, and any combination whose lowest prices add up to more than the limit, shows «Uforpliktende tilbud» and no figure. The upper ends of his ranges are kept in the file for reference and never shown. The enquiry text carries product names only. `bekreftet: false` would show a draft label. The Studio pages stay `noindex` until the texts are approved.

## Depth

Sivert, 2026-12-08: the page should be fancy rather than light, with unusual 3D. The motif now stands in real depth, without WebGL or any library:

- The 22 shapes lie on five sheets, back to front (`LAG` in `Motiv.astro`), each its own SVG stacked in the same square. Flat, the picture is exactly as before; that is what no JavaScript and reduced motion show.
- A picture that is on screen gets the class `er-dyp` from the engine: CSS `perspective`, `preserve-3d` and `translateZ` per sheet (30 px apart). It is seen a little from the side (−20° / 10°) and turns up to 22° / 14° towards the pointer or the last touch.
- `--sprang` (0 in a finished scene, 1 halfway between two) moves the sheets up to 80 px apart, so the picture comes apart while it changes and gathers again. It follows the scroll position, like the shapes.
- Only pictures on screen are in depth, so a phone keeps a few layers at a time. No filters, no blend modes. Seven sheets were tried and dropped: in headless Chromium without GPU the wide-screen picture fell to p95 50 ms per frame while changing scene; with five it is 33 ms there and 17 ms on the phone profile. Not yet measured on a real machine.

## Alive

The page answers the pointer and the finger (`src/scripts/studio-peker.ts`), using `transform`/`translate`/`opacity` only:

- the lines lean a little, and the motif turns in depth (see «Depth»), towards the mouse pointer, or towards where a finger last touched (`[data-lener]`, CSS variables `--mx`/`--my`);
- the two hero buttons are drawn at most 6 px towards a nearby mouse pointer (`[data-magnet]`, mouse only);
- a click or touch leaves one ring that opens and fades (`[data-trykkring]`, `pointer-events: none`);
- sections and rows come in with the site's existing `.avslor` reveal.

Nothing depends on hover, so touch gets the same content. There is no permanent loop: a pointer event asks for at most one frame. With `prefers-reduced-motion` none of it runs, also when the setting is switched on during a visit. The ring is not shown for presses in form fields. Offer rows do not tilt; only the motif does (wide screens). Patterns were checked against public animation skills on GitHub (scroll-driven animations, interaction design: short durations, transform and opacity only); no library was added.

## The transition

Print ⇄ Studio uses the browser's cross-document View Transition (already on for the site) as a progressive enhancement; without support the page simply changes. The navigation is never held back.

This is the way for back and forward, from Studio into Skaperverkstedet, and the fallback for the rift below.

- 0–150 ms: the switch marker slides to the chosen area.
- Then one shape, named `dp-portal`, travels between the two pages (≤ 780 ms): from a ring at the switch it grows into the portal motif on Studio while the rest of the page crossfades. Going to Print it closes back into the switch. Back and forward in the browser run the same thing.
- It starts and ends in a portal motif when one is in view (any element marked `data-portal`), otherwise in the switch. **Print's hero picture is not marked yet:** it is changed in the CMS, so where the portal is in the picture is not known to the code. When Sivert confirms the picture, mark its portal with `data-portal` and the transition will start there.
- Reduced motion: no transition animation.

## The rift

Print ⇄ Studio goes through a rift (Sivert, 2026-12-22), 4 seconds each way, between two different rooms. The Print page is the screen on a bench in a bright print workshop. The Studio page is the middle screen on a desk in a design studio, built after a picture Sivert sent. The tear goes in through one screen and out through the other. The way back is the same journey between the same rooms, started from the Studio page; the table describes the way to Studio.

| Time | What happens |
|---|---|
| 0–0.6 s | The camera draws back, the page turns out to be a screen in the workshop, and the lamps go down |
| 0.2–0.9 s | The page tears in three jerks. Each lets a pulse of light out, and at the second a scrap of the page comes loose and dangles by a thread |
| 0.9–1.5 s | The camera goes in between the printed layers and out into the studio |
| 1.4–2.8 s | It turns calmly half way round inside the studio: sofa and shelves, the window with snow outside, the desk. On the way back: shelves of filament, the wall with the window, two large printers and parcels to be sent, the bench |
| 2.8–3.2 s | The whole studio, with the Studio page on the middle screen |
| 3.2–4 s | It moves in while the tear is printed shut, and the page fills the view |

The turn never changes direction and never goes faster than half a turn a second. Every movement is averaged over a short window, so nothing starts or stops abruptly.

**The flashes are safe.** WCAG 2.3.1 allows at most three flashes within any second, so there are three in the whole sequence. Beams that sweep slowly do the rest. Do not add pulses; the unit test counts them.

- `src/scripts/rift/bane.ts` is the camera path, the tear and the light over time, and the two page matrices (pure, unit tested). `tegner.ts` is the WebGL program that draws the tear and its light, `rom.ts` the two rooms, `flik.ts` the scrap, `start.ts` the playing. No library. The colours through the block are Print's purple, blue and Studio's orange, with each colour on its own area's side. In the code the page that is left is `fra` and the one that is opened is `til`.
- **The rooms** are real 3D models with their light baked into one picture each (`src/assets/rift/`), so the phone only has to look colours up. Source and how to make them again: `verktoy/studiorom/`. On a narrow page the studio's side screens move closer to the middle one.
- **The scrap** shows the real page. `utsnitt.ts` draws that bit again just before the browser leaves the page and hands it over in `sessionStorage`. Without it the rift is shown without a scrap.
- `forvarm.ts` is on every page: it starts `start.ts` when the rift is to be played, and otherwise fetches the player and the models (about 1.4 MB) when the page is idle; not with data saving, on slow lines or with reduced motion. If they are not there within a second, the short transition is used.
- It runs on the browser's own cross-document page transition, so the two pages are the real ones, and the navigation is not held back: the new page loads first and then the sequence plays. `Side.astro` decides when the rift is used and holds the picture of the old page until the script is there, at most 1.5 s.
- **Any press, key or scroll skips it.** Back and forward, and Studio to Skaperverkstedet, use the short transition. Reduced motion changes the page at once.
- Without cross-document transitions the page simply changes; without WebGL 2 the short crossfade is used. On a slow device the canvas is drawn at a lower resolution, and after 6 seconds the page is shown regardless.
- An exception to the 900 ms limit for page transitions, and to D-3 (the rooms are decoration), both on Sivert's explicit wish and only here.

## VectorFold

The portfolio in chapter 04 (`#arbeider`). Sivert's direction (spec «VectorFold Engine» 2026-12-09, a standalone demo through nineteen rounds 2026-12-09 to 2026-12-15, and 2026-12-22: VectorFold is the showcase, the portfolio, of his work as a graphic designer and web designer; Designporten itself is the 3D shop).

**What it is.** One connected mesh of 109 faces, built backwards from the «dp» mark (`public/brand/designporten-merke.svg`). Every point has one place in the logo and one on a stretched ribbon. The same faces are there the whole way, shared edges keep their end points, and nothing detaches. The ribbon glides in from the side like a dragon, thin end first, and moves through a fixed track in front of a camera that stands still. It stops five times; each stop is four square faces that carry pictures, with the stop's text beside them on the right. After the last stop the mesh gathers into the mark, the real vector logo (`public/brand/designporten-logo.svg`) is laid exactly over it, and a sentence with a link to the contact form fades in under it.

**Content.** The five stops are the four works that can be opened today plus «På vei» (the names of coming projects); the same page texts as before (`arbeider`, `prosjekter`, `prosjektliste` in `studio-forside.json`), so nothing is said twice. The words under the logo and the names read by screen readers are the group `vectorfold`. Each stop can take up to four pictures (`bilder` on `VectorFoldStopp`). A picture that is not given is drawn as a square marked «Plassholder»; none of the works has pictures yet.

**Behaviour.**

- The page's own scroll drives everything, both ways. No scroll is taken over. The section is tall (about 9 screens) and one screen stays in place while the page moves through it.
- The background stands still and changes colour: a fixed dark layer (`#141317`) fades in as the section enters and out as it leaves. `html.vf-mork` is set while it is dark; the chapter rail and counter step aside then.
- Mouse and trackpad: a stop rests for the first half of its stretch, then changes to the next. The picture follows the scroll through a soft spring.
- Touch: the browser's scroll snap stops the page at every stop, so one swipe is one stop. The snap is on only while the section fills the screen (`html.vf-snapp`, from a third of the way in to a third of the way out); the rest of the page scrolls freely. A link to another place on the page lets go of the snap until that scroll is over.
- The pointer, or a finger resting on the screen, makes the mesh swell where it is.
- Depth blur in front of and behind the pictures, distance haze, and a few dust particles with a fixed seed.
- Reduced motion: the journey rests only at a stop, the ribbon does not sway and does not react to the pointer.
- Row of six buttons (five stops and the logo): shows where you are and goes straight there. Text of a stop that is not showing cannot be clicked; a link reached with the keyboard brings its stop forward.

**Without 3D.** The stops are an ordinary list in the HTML: number, heading, text, link, and the pictures when there are any. That is what shows without JavaScript, without WebGL 2 and on a machine that would draw the 3D with the processor alone (no graphics card). `?vectorfold=3d` in the address starts the 3D anyway, for testing.

**Code.** `src/components/vectorfold/VectorFold.astro` and `VectorFoldStopp.astro` (markup and all styles, classes `vf…`), `src/scripts/vectorfold/start.ts` (decides and loads), `motor.ts` (the journey), `reise.ts` (scroll position to stop, pure and unit tested), `src/lib/vectorfold/nett.json` (the mesh: `flater`, `hengsler`, `ytter`, `stopp`; generated outside the repository from the mark). Three.js, already a dependency, and the mesh are loaded only when the section comes near the screen (about 200 kB gzip), never in the page's first load. The module knows nothing about the Studio page and can be placed on another page.

**Not verified.** Real phones and Safari/iOS (developed in headless Chromium with a processor-drawn renderer), frame rate on real graphics cards, and screen readers.

## Design tokens

| Token | Value | Use |
|---|---|---|
| `--dp-lilla` | `#8438ED` | Print action, identity |
| `--dp-cyan` | `#249BC8` | Blue: graphics, measurement accent, focus on dark |
| `--cyan-tekst` | `#176F8F` | Blue text on light (5.1:1) |
| `--studio-oransje` | `#E66B19` | Studio's identity colour: the thread, chapter rules, graphics, and button fill with dark label `--studio-blekk` (5.5:1). Never text on paper (2.9:1) |
| `--studio-oransje-stor` | `#D95700` | Large display text only, such as the full stop in the headline (3.6:1) |
| `--studio-knapp` | `#B84B0D` | Small orange text, links, chapter numbers, focus ring (4.7:1 on paper) |

Studio has the same paper, ink, lilla and blue as Print, and orange on top as its own colour (decision log 2026-12-08). The motif's tints are in `src/lib/studio/scener.ts`; its small marker is orange too.

Studio tokens apply under `[data-omrade='studio']`. Layout: max width 1440 px, 12 columns, spacing 4/8/16/24/32/48/64/96, radius 12–16 px on the surfaces that remain, outline icons, thin neutral lines, soft shadows. No glassmorphism.

Type scale (desktop / mobile): hero 72–96 / 40–48 px, page title 48–64 / 32–40, section 32–40 / 26–32, body 17–18 / 16, navigation 15 / 16, metadata 13 / 13.

Typeface: the site's own Sora and Manrope, no external fonts (package 2026-12-06: use the existing typography where it works). The Studio front page sets its headings larger than the general scale: hero 44–104 px, section 32–60 px. Since 2026-12-08 the Studio front page sets its headline and chapter titles in Sora bold (700) with tight spacing, as in Sivert's reference picture; the names inside a chapter (works, offers) stay light.

## Quality targets

WCAG 2.2 AA; responsive at 320, 360, 390, 768, 1024 and 1440 px without horizontal overflow; WebP (AVIF where possible) and lazy loading below the fold; individual SEO and share images; private and hidden pages not indexed. Budget for the Studio front page (package 2026-12-06, targets): first transfer < 500 kB compressed, Studio's own JS < 60 kB compressed, SVG per scene < 30 kB, LCP < 1.5 s, CLS < 0.05, INP ≤ 200 ms.
