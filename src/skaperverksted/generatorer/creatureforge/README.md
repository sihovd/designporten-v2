# Creature Forge

A building game for articulated, print-in-place figures (spec: [creature-forge.md](../../../../docs/design/creature-forge.md)). The modules are made in Blender by [`scripts/creatureforge/lag_moduler.py`](../../../../scripts/creatureforge/lag_moduler.py) and loaded from `public/skaperverksted/creatureforge/`; this folder places them, checks the figure and is the UI. A separate generator: nothing here is shared with Dragon Forge or BuildForge. Nothing is test-printed.

| File | What |
|---|---|
| `katalog.ts` | The module catalogue from Blender: modules, connectors, outlines, the joint standard, the swing measured per pair; fetching meshes |
| `prosjekt.ts` | The stored project (a tree of modules) and its validation |
| `plassering.ts` | 2D placement through the joints (rotation, mirror), free joints, adding (with a room check), deleting, joint limits, names |
| `kollisjon.ts` | Do two modules come closer than the clearance (their outlines on the plate) |
| `bygg.ts` | The build: the modules' meshes on the plate, and the checks (CF-SVING-01, CF-KOLL-01, CF-PLATE-01, CF-INFO-01) |
| `kjerne.ts`, `index.ts`, `meta.ts` | Plug-in core, export rules and control report; shortcuts and help |
| `handlinger.ts`, `tilstand.ts`, `brukKatalog.ts` | Undoable changes; editor state (selection, placing, wiggle); the catalogue for the UI |
| `Overlegg.tsx`, `Byggebrett.tsx`, `Egenskaper.tsx`, `ikoner.tsx`, `creatureforge.css` | The 3D overlay (glowing joints, drag and drop, selection and quick tools, wiggle, check chip), the building tray, the properties panel, icons from Sivert's pack |

## Remaking the modules

Blender 4.2 or newer (tested with the `bpy` 5.3 Python package):

```sh
pip install bpy        # or run with Blender: blender -b -P scripts/creatureforge/lag_moduler.py
python scripts/creatureforge/lag_moduler.py
```

It rebuilds every module, checks that each is closed and one piece, measures the swing for every female × male pair (also mirrored) in 5° steps, renders the thumbnails and rewrites `moduler.json`. `--rask` skips most pair tests.

## Not verified

The clearance (0.4 mm), the joint and whether the figure prints free and moves are unknown until a test print. A measured joint is a new standard, CF-ledd 2.
