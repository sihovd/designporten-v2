# Rommene på hver side av riften

Kilden til filene i `src/assets/rift/`: verkstedet på Print-siden og designstudioet kameraet kommer ut i på vei til Studio
([docs/design/studio.md](../../docs/design/studio.md#the-rift)). Studioet er bygget etter bildet Sivert sendte 22. desember 2026.

```bash
python3 -m venv /tmp/blender && /tmp/blender/bin/pip install bpy pillow   # Blender som Python-pakke, bare for dette
mkdir -p /tmp/studiorom
/tmp/blender/bin/python verktoy/studiorom/skjermer.py /tmp/studiorom       # bildene på sideskjermene og skogen ute
/tmp/blender/bin/python verktoy/studiorom/lag.py verksted /tmp/studiorom src/assets/rift 1536 28
/tmp/blender/bin/python verktoy/studiorom/lag.py studio /tmp/studiorom src/assets/rift 2048 28
```

- `rom.py` er studioet og tingene rommene deler, `verksted.py` er verkstedet. Alt i meter. Skjermen i midten er selve
  nettsiden og er derfor ikke med; rammen og foten lages i `src/scripts/rift/rom.ts`, fordi formen følger skjermen til
  den som ser på.
- `lag.py` fjerner det kameraet aldri ser, brenner lyset inn i ett bilde og pakker modellen. Tar noen minutter uten skjermkort.
- For et raskt utkast: `1024 6` på slutten.

Alt i rommene er laget her i koden. Ingen modeller eller bilder er hentet utenfra.
