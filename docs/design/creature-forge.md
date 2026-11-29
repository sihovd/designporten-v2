# Creature Forge

Part of the [master specification](../../DESIGNPORTEN_MASTER.md). Creature Forge is a generator in Skaperverksted where the user builds an **articulated, print-in-place figure from ready-made modules**, almost like a building game: pick a block, click where it should go, and it snaps on with a moving joint. The whole figure prints in one piece, lying flat, with the joints already assembled.

## Sources

| Source | Status |
|---|---|
| Sivert in the Claude session of 2026-11-29: «Jeg vil du skal starte helt på nytt. Gjør research på articulated models og bruk blender for å lage moduler og gjør det hele til et program som fungerer nesten som et byggespill» | The current direction. Replaces the phase 1 prototype (base shapes, snap points, Boolean dome, chain, knob and staple joints), which stays in git history (last commit `6ab30d1`). |
| Sivert's handoff [`creature_forge_claude/`](../../creature_forge_claude/README.md) (2026-10-23) | Still the product background (articulated, printable figures; light, calm UI; «Tilbehør» later). Its base-shape and dome model is replaced by modules. |
| Research, 2026-11-29 (below) | Public guides to print-in-place articulated toys. Trial values only; nothing is test-printed. |

Rules that still hold from 2026-10-23: Creature Forge is its own generator; Dragon Forge and BuildForge are not changed and no code is moved into shared modules.

## Research (2026-11-29)

What public guides to articulated, print-in-place toys say (articulated dragons, flexi animals):

- **Clearance.** Most guides start at about 0.2–0.3 mm per side (0.4–0.6 mm total) for FDM, some at 0.3–0.5 mm; free files with 0.1 mm are called too tight. Print a small test joint first; adjust by 0.1–0.15 mm. Do not scale a model down, since the clearance shrinks with it. Clearance tuned in PLA does not carry over unchanged to other materials. ([QIDI](https://qidi3d.com/blogs/news/3d-print-articulated-dragons-guide), [Sovol](https://www.sovol3d.com/blogs/news/print-in-place-3d-printing-how-to-design-hinges-joints-and-moving-parts-that-actually-work), [JLC3DP](https://jlc3dp.com/blog/print-in-place-hinge), [UAVMODEL](https://blog.uavmodel.com/print-in-place-3d-models-tolerances-clearance-design-and-slicer-settings-2026-guide/))
- **No supports in the joints.** Support in a clearance gap leaves scars that lock the joint. Joints are designed so every overhang is self-supporting (45° or steeper), for example a 45° teardrop instead of a round hole. ([Sovol](https://www.sovol3d.com/blogs/news/print-in-place-3d-printing-how-to-design-hinges-joints-and-moving-parts-that-actually-work), [GreatLight](https://metal-3dprinting.com/articulated-dragon-3d-printing-stl-guide/))
- **Joint types.** Segment to segment with a pin or a ball-and-socket and a small gap; ball joints with friction for posing cannot be printed in place and are snap-fit parts. Thin pins (under 1.5 mm) break. ([QIDI](https://qidi3d.com/blogs/news/3d-print-articulated-dragons-guide), [Shapeways](https://www.shapeways.com/blog/how-to-design-snap-fit-ball-joints-for-3d-printing-with-shapeways))
- **Modular kits exist** (Lucky 13, Kekreations' modular flexi dragon, ModiBot with 600 snap-fit parts, Articulater modular snake): one shared joint so any part fits any other. ([Printables](https://www.printables.com/model/148367-lucky-13-printable-jointed-figure), [Thangs](https://thangs.com/designer/Kekreations/post/FLEXI%20Customizable%20Modular%20Dragon%20Set%20EARLY%20ACCESS-146179))
- **Blender** is used for this with the Boolean modifier for clearances; millimetre models need the right unit scale. ([Superhive, LayerMechanic](https://superhivemarket.com/products/layermechanic-print-in-place-motion/docs))

## The idea

1. **One joint standard, many modules.** Every module has connectors of one standard, CF-ledd 1. A connector is male (*hann*) or female (*hunn*); any male fits any female. That is what makes it a building game: the parts are made once, carefully, and the player only combines them.
2. **Modules are made in Blender.** [`scripts/creatureforge/lag_moduler.py`](../../scripts/creatureforge/lag_moduler.py) builds every module with Blender's exact Boolean, checks it and writes the catalogue (`public/skaperverksted/creatureforge/moduler.json`), one mesh per module (`.bin`) and a rendered thumbnail (`.png`). The program loads these; it does not generate geometry itself.
3. **Print in place, lying flat.** The figure prints as one plate, all joints assembled. Joint axes stand vertical, so the figure moves sideways like an articulated dragon. What the player sees is the print pose; a joint may be angled when building, and the figure still prints.

## CF-ledd 1 (trial values, not test-printed)

| Measure | Value | Why |
|---|---|---|
| Clearance between moving surfaces | 0.4 mm, measured normal to the surface | Middle of the 0.4–0.6 mm total the guides give |
| Joint mid-plane | 6 mm above the plate | |
| Male: double cone («knoke») | radius 4.5 mm, 45° up and down, cut flat 3.8 mm above and below the mid-plane | A double cone in a matching cavity is captured up, down and sideways and has no surface flatter than 45° |
| Male: arm | diamond cross-section, half-diagonal 3 mm, 45° faces | Prints without support; thicker than the 1.5 mm guides warn against |
| Female: housing | at least 7 mm round the axis; double-cone cavity with the clearance; a slot for the arm, the arm's diamond grown by the clearance and swept through the swing | The slot's roof slopes 45° |
| Male modules keep clear | 7.6 mm round the axis | The partner's housing plus 0.6 mm |
| Body wedges | a module's body stays within ±55° behind each joint (±75° behind a limb joint on the body) | Leaves room for the partner to swing |
| Swing (design) | ±60° along the body, ±40° for limbs | |

**Measured in Blender** for every female × male pair, also with the male mirrored: the parts are at least 0.4 mm apart at 0°, and they swing ±65° along the body and ±45° for limbs before they come closer than the clearance (checked in 5° steps). Two shoulder segments in a row reach ±30°. These numbers are in the catalogue (`par`), and the program uses them as each joint's limit.

## Modules (first set)

Dragon head, round head, neck segment, body segment, shoulder segment (two limb joints), tail segment, tail tip, leg, wing. Every module is checked closed (watertight) and one piece. Heads have eyes as small domes on top. Legs and wings can be mirrored for the other side. Plain programmatic shapes (D-3); no decorative artwork.

## The program

- **Light canvas, bottom building tray** with tabs (Hoder, Kropp, Hale, Lemmer) and module cards with the Blender thumbnails; «Tilbehør» stays as a planned tab.
- **Place:** with an empty plate, a card places that module. Otherwise choosing a card lights up the free connectors it fits (glowing rings); click one, or drag the card onto it, and the module snaps on. Keyboard and touch: choose the card, then a connector from a list.
- **Select** a module by clicking it. Then turn its joint (arrow keys, buttons or the slider, within the measured limit), mirror it, change its colour, or delete it (with everything that hangs on it). Undo and redo as everywhere in the workshop.
- **«Vrikk»** plays a wiggle through every joint within its limits, to show how the printed figure will move. It changes nothing.
- **Checks** (each with a rule id): modules that are not joined must not come closer than the clearance (CF-KOLL-01, from the modules' outlines on the plate); a joint angle within its measured limit (CF-SVING-01); the figure fits the plate (CF-PLATE-01); not physically tested (CF-INFO-01). Export is blocked while a check is red.
- **Export:** one STL per module or a 3MF of the plate, all in print position, and a JSON control report.

## Phases

| Phase | Deliverable | Status |
|---|---|---|
| A | Research, CF-ledd 1, the Blender module generator with checks and swing tests, nine modules, the building program (place, snap, turn, mirror, colour, delete, wiggle, checks, export) | Built 2026-11-29; awaiting Sivert's review |
| B | Physical test print of a small figure and a clearance ladder; measured values become CF-ledd 2 | Not started |
| C | More modules and variants (sizes, horns, fins, feet), symmetry (place a pair of legs at once), saved creatures | Not started |
| D | «Tilbehør» and features (eyes, patterns), colours per print plate (AMS) | Not started |

## Open

- Whether CF-ledd 1 prints free and moves (phase B). The 0.4 mm clearance and the flat 3.8 mm cap bridging are trial values.
- Whether the figure should also allow vertical joints (up-and-down movement); that needs a joint that prints standing.
- What «Tilbehør» contains.
