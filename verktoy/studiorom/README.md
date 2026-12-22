# Studioet bak riften

Kilden til `src/assets/rift/rom.bin` og `rom.webp`: designstudioet som kameraet kommer ut i på vei fra Print til Studio
([docs/design/studio.md](../../docs/design/studio.md#the-rift)). Bygget etter bildet Sivert sendte 22. desember 2026.

```bash
python3 -m venv /tmp/blender && /tmp/blender/bin/pip install bpy pillow   # Blender som Python-pakke, bare for dette
mkdir -p /tmp/studiorom
/tmp/blender/bin/python verktoy/studiorom/skjermer.py /tmp/studiorom       # bildene på sideskjermene og skogen ute
/tmp/blender/bin/python verktoy/studiorom/lag.py /tmp/studiorom src/assets/rift 2048 28
```

- `rom.py` er selve rommet, i meter. Skjermen i midten er Studio-siden og er derfor ikke med; rammen og foten lages i
  `src/scripts/rift/rom.ts`, fordi formen følger skjermen til den som ser på.
- `lag.py` fjerner det kameraet aldri ser, brenner lyset inn i ett bilde og pakker modellen. Tar noen minutter uten skjermkort.
- For et raskt utkast: `1024 8` i stedet for `2048 28`.

Alt i rommet er laget her i koden. Ingen modeller eller bilder er hentet utenfra.
