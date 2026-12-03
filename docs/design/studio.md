# Designporten Studio

Part of the [master specification](../../DESIGNPORTEN_MASTER.md). Source: Sivert's package «Designporten_Studio_Claude_kompakt.zip» and his answers of 2026-12-03 (decision log, same date). The full plan with file-by-file changes, migrations, API and test plan is in the project files at `studio/plan.md`.

## What it is

Designporten has two areas on one platform:

| Area | What | Where | Accent |
|---|---|---|---|
| **Designporten Print** | 3D printing, the shop, Spesialdesign, Skaperverksted (today's site) | `/` and the existing addresses, unchanged | Lilla `#8438ED` |
| **Designporten Studio** | Web, software, interactive 3D, games and creative technology | `/studio/` | Orange `#E66B19` (graphics), `#B84B0D` (buttons) |

One backend (the PHP + MySQL CMS on one.com), one CRM ([crm.md](../crm.md)), one member account and one CMS login. Switching between Print and Studio never asks for a new sign-in. Logo and slogan «Vi gir ideer form» are kept.

Print's addresses never move (no `/print/` prefix), so links, search ranking and the shop are untouched.

## Pages

| Address | Content | Source of content |
|---|---|---|
| `/studio/` | Asymmetric hero, call to action to projects and contact, selected projects, services | Page texts (`src/content/sider/studio-forside.json`), selected projects from the showcase |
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
- On mobile the switch sits at the top of the menu sheet.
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

## The scene

Sivert, 2026-12-03: the whole site should feel flowing, not built from boxes and sections, with organic vector ribbons, gradients, 3D space and light over the whole page.

- **One layer** behind all content, placed once in the page layout. It holds the ribbons, gradients and light. Sections have no boxes, borders, dividers or their own background fills. Transitions between sections happen in the scene (the ribbons change direction, light and colour with scroll).
- **Graphics are files, not page code.** The ribbons and light are made in a separate thread (Fable) and delivered as files with named states. A page only names the state it wants (`data-scene="…"`), so the graphics can be replaced without touching pages. Code threads do not draw decorative vector art themselves (D-3 still applies to them).
- **Print and Studio share the scene.** Print is lit in lilla and blue, Studio in orange and teal. Switching area is a change of light, not a change of style.
- **Function keeps its surfaces.** Product cards (price and button), the cart, forms and the Skaperverksted editor keep the solid surfaces they need to be usable, standing on the scene.
- **Readability first.** Text sits on calm parts of the scene; the scene is dimmed behind text and forms. Contrast is tested against the darkest and lightest the scene can be behind the text. No motion behind forms or in the CMS.
- **One dominant motion.** The scene is the one dominant motion in any viewport; nothing else competes with it. Micro-interactions 150–250 ms, transitions 400–800 ms.
- **Reduced motion and weak devices.** `prefers-reduced-motion` gives a still image. Phones and weak GPUs get the SVG/CSS version instead of 3D. The scene pauses when the tab is hidden or the layer is off screen. Three.js loads after first paint and never blocks the text.
- **Performance rule** (found in the vector previews, 2026-12-03): ribbons are pre-rendered files moved only with `transform`. No blend modes, no CSS filters and no blurred SVG paths on anything that animates.
- **Reversible.** A build switch turns the scene off on Print without code changes.

## Design tokens

| Token | Value | Use |
|---|---|---|
| `--dp-lilla` | `#8438ED` | Print action, identity |
| `--dp-cyan` | `#249BC8` | Blue: graphics, measurement accent, focus on dark |
| `--cyan-tekst` | `#176F8F` | Blue text on light (5.1:1) |
| `--studio-oransje` | `#E66B19` | Studio graphics and large areas, never text on light |
| `--studio-knapp` | `#B84B0D` | Studio buttons with white text (5.2:1); orange text on light (4.7:1) |
| `--studio-teal` | `#178D91` | Studio secondary graphics |
| `--studio-lerret` | `#FAF8F4` | Studio canvas |
| `--studio-blekk` | `#151820` | Studio text and the dark share |
| `--studio-stein` | `#E8E3DC` | Neutral areas |
| `--studio-dempet` | `#62666D` | Secondary text (5.4:1 on the canvas) |

Studio tokens apply under `[data-omrade='studio']`. Layout: max width 1440 px, 12 columns, spacing 4/8/16/24/32/48/64/96, radius 12–16 px on the surfaces that remain, outline icons, thin neutral lines, soft shadows. No glassmorphism.

Type scale (desktop / mobile): hero 72–96 / 40–48 px, page title 48–64 / 32–40, section 32–40 / 26–32, body 17–18 / 16, navigation 15 / 16, metadata 13 / 13.

Typeface: **open.** The package proposes Fraunces for editorial headings in Studio, next to Manrope. Until Sivert decides, Studio uses the site's Sora. If Fraunces is chosen it is self-hosted (OFL) and loaded only on Studio pages.

## Quality targets

WCAG 2.2 AA; responsive at 320, 360, 390, 768, 1024 and 1440 px without horizontal overflow; WebP (AVIF where possible) and lazy loading below the fold; individual SEO and share images; private and hidden pages not indexed. Proposed budget for the Studio front page: ≤ 150 kB compressed JS before interaction, LCP ≤ 2.5 s on mobile, CLS ≤ 0.1, measured before and after.
