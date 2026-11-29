"""
Creature Forge: lager byggeklossene (modulene) i Blender.

Kjøres uten grensesnitt, med Blender som Python-modul (bpy) eller med Blender selv:

    python scripts/creatureforge/lag_moduler.py            # med pip-pakken bpy
    blender -b -P scripts/creatureforge/lag_moduler.py     # med Blender

Skriver til public/skaperverksted/creatureforge/: moduler.json (katalogen), én .bin per modul
(Float32 posisjoner i mm, så Uint32 trekantindekser) og én .png-miniatyr per modul.

Alle moduler deler ett leddstandard (CF-ledd 1), så enhver hann passer i enhver hunn:
- Hann: en dobbelkjegle (knoke) på en arm med rutertverrsnitt.
- Hunn: et hus med et dobbelkjegleformet hulrom og en slisse armen svinger i.
Leddaksen står loddrett når figuren ligger på platen, og alle flater som printes over luft
heller 45°, så figuren printes ferdig montert, uten støtte (print-in-place).

Enheter: 1 Blender-enhet = 1 mm. Modulens egne akser: X framover (mot hodet), Z opp, platen i z = 0.
"""

import json
import math
import os
import struct
import sys

import bpy  # først: bmesh og mathutils kommer med bpy

import bmesh
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
UT = os.path.join(ROT, 'public', 'skaperverksted', 'creatureforge')

# ---------------------------------------------------------------- leddstandard CF-ledd 1 (mm)
LEDD = {
    'id': 'cf-ledd-1',
    'klaring': 0.4,  # mellom bevegelige flater, målt vinkelrett på flaten
    'midtHoyde': 6.0,  # leddets midtplan over platen
    'knokeRadius': 4.5,  # dobbelkjeglens største radius
    'knokeTopp': 3.8,  # dobbelkjeglen kuttes flatt 3,8 mm over og under midtplanet
    'armHalvdiagonal': 3.0,  # armens rutertverrsnitt
    'husRadius': 7.0,  # hunn-modulen er minst så bred rundt aksen
    'friRadius': 7.6,  # hann-modulen holder seg så langt unna aksen (huset + 0,6)
    'armLengde': 12.0,
}
K = LEDD['klaring']
K45 = K * math.sqrt(2)  # klaringen målt vannrett på en 45°-flate
Z0 = LEDD['midtHoyde']

# kjede: leddene langs kroppen; lem: bein og vinger på sidene
TYPER = {
    'kjede': {'kile': 55.0, 'sving': 60.0},
    'lem': {'kile': 75.0, 'sving': 40.0},
}
HANN_KILE = 55.0  # en hann-modul holder seg innenfor ±55° bak sitt ledd

SEGMENTER = 64


# ---------------------------------------------------------------- små geometrihjelpere
def tom_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'NONE'


def objekt_fra_bmesh(navn, bm):
    me = bpy.data.meshes.new(navn)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(navn, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def prisme(navn, punkter, z0, z1, avrunding=0.0):
    """Et loddrett prisme av en 2D-kontur, med avrundet overkant: sideveggene går til z1 − avrunding,
    og toppflaten settes inn trinnvis langs en kvartsirkel (inset), så avrundingen følger konturen.
    Der konturen er smalere enn avrundingen (en spiss snute), ville innsettingen brettet seg over
    seg selv; da prøves en halvparten så stor avrunding."""
    while True:
        bm = _prisme(punkter, z0, z1, avrunding)
        if avrunding <= 0 or _sunt(bm):
            return objekt_fra_bmesh(navn, bm)
        bm.free()
        avrunding = avrunding / 2 if avrunding > 0.6 else 0.0


def _sunt(bm):
    """Lukket og vendt utover (positivt volum etter triangulering), og toppen har ikke brettet seg."""
    k = bm.copy()
    bmesh.ops.triangulate(k, faces=k.faces)
    ok = all(e.is_manifold for e in k.edges) and k.calc_volume(signed=True) > 0
    ok = ok and all(f.normal.z > -0.5 for f in k.faces if f.calc_center_median().z > 0.5)
    k.free()
    return ok


def _prisme(punkter, z0, z1, avrunding):
    bm = bmesh.new()
    bunn = [bm.verts.new((x, y, z0)) for x, y in punkter]
    flate = bm.faces.new(bunn)
    bm.normal_update()
    if flate.normal.z > 0:
        flate.normal_flip()
    res = bmesh.ops.extrude_face_region(bm, geom=[flate])
    topp = [f for f in res['geom'] if isinstance(f, bmesh.types.BMFace)][0]
    for v in topp.verts:
        v.co.z = z1 - avrunding
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if avrunding > 0:
        trinn = 5
        forrige = (0.0, 0.0)
        for i in range(1, trinn + 1):
            v = math.pi / 2 * i / trinn
            inn, opp = avrunding * (1 - math.cos(v)), avrunding * math.sin(v)
            # den innsatte flaten er fortsatt `topp`; ringen rundt blir ny geometri
            bmesh.ops.inset_region(bm, faces=[topp], thickness=inn - forrige[0], depth=opp - forrige[1])
            forrige = (inn, opp)
        bm.normal_update()
    return bm


def omdreining(navn, profil, x=0.0, y=0.0):
    """Et omdreiningslegeme om en loddrett akse. profil: [(r, z)] fra bunn til topp, r = 0 i endene."""
    bm = bmesh.new()
    ringer = []
    for r, z in profil:
        if r < 1e-9:
            ringer.append([bm.verts.new((x, y, z))])
        else:
            ringer.append(
                [
                    bm.verts.new((x + r * math.cos(a), y + r * math.sin(a), z))
                    # en halv segmentbredde forskjøvet, så ingen hjørner ligger i symmetriplanet sammen med armens rygg
                    for a in (2 * math.pi * (i + 0.5) / SEGMENTER for i in range(SEGMENTER))
                ]
            )
    for a, b in zip(ringer, ringer[1:]):
        n = SEGMENTER
        for i in range(n):
            j = (i + 1) % n
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return objekt_fra_bmesh(navn, bm)


def ruterstang(navn, r0, r1, halv, zm):
    """En stang langs −X fra x = −r0 til x = −r1 med rutertverrsnitt (halv diagonal `halv`) om z = zm."""
    bm = bmesh.new()

    def ring(x):
        return [
            bm.verts.new((x, 0, zm - halv)),
            bm.verts.new((x, halv, zm)),
            bm.verts.new((x, 0, zm + halv)),
            bm.verts.new((x, -halv, zm)),
        ]

    a, b = ring(-r0), ring(-r1)
    bm.faces.new(list(reversed(a)))
    bm.faces.new(b)
    for i in range(4):
        j = (i + 1) % 4
        bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return objekt_fra_bmesh(navn, bm)


def sektor(navn, sentrum, retning, halvvinkel, radius=400.0):
    """Et loddrett prisme som dekker sektoren ±halvvinkel om `retning` (grader) fra `sentrum`."""
    cx, cy = sentrum
    pk = [(cx, cy)]
    steg = max(2, int(halvvinkel / 10) * 2)
    for i in range(steg + 1):
        a = math.radians(retning - halvvinkel + 2 * halvvinkel * i / steg)
        pk.append((cx + radius * math.cos(a), cy + radius * math.sin(a)))
    return prisme(navn, pk, -5, 60)


def sirkel(r, x=0.0, y=0.0, n=SEGMENTER):
    return [(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


FEILSOK = '--feilsok' in sys.argv


def boolsk(mal, verktoy, operasjon):
    navn = verktoy.name
    m = mal.modifiers.new('b', 'BOOLEAN')
    m.operation = operasjon
    m.solver = 'EXACT'
    m.object = verktoy
    bpy.context.view_layer.objects.active = mal
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(verktoy, do_unlink=True)
    if FEILSOK:
        bm = bmesh.new()
        bm.from_mesh(mal.data)
        feil = [e for e in bm.edges if not e.is_manifold]
        if feil:
            print('  ikke tett etter', operasjon, navn, len(feil), [tuple(round(c, 2) for c in e.verts[0].co) for e in feil[:3]])
        bm.free()


def plasser(ob, x, y, vinkel):
    ob.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(math.radians(vinkel), 4, 'Z')
    bpy.context.view_layer.update()
    ob.data.transform(ob.matrix_world)
    ob.matrix_world = Matrix.Identity(4)


def samle(navn, deler):
    """Slår sammen meshene (uten boolsk union) til ett objekt."""
    bm = bmesh.new()
    for d in deler:
        bm.from_mesh(d.data)
        bpy.data.objects.remove(d, do_unlink=True)
    return objekt_fra_bmesh(navn, bm)


# ---------------------------------------------------------------- leddets deler, i leddets egen ramme
# Leddrammen: aksen i (0, 0), partneren ligger i +X (ut-retningen), egen modul i −X.
def knoke():
    t = LEDD['knokeTopp']
    R = LEDD['knokeRadius']
    return omdreining('knoke', [(0, Z0 - t), (R - t, Z0 - t), (R, Z0), (R - t, Z0 + t), (0, Z0 + t)])


def hulrom():
    t = LEDD['knokeTopp'] + K
    R = LEDD['knokeRadius'] + K45
    return omdreining('hulrom', [(0, Z0 - t), (R - t, Z0 - t), (R, Z0), (R - t, Z0 + t), (0, Z0 + t)])


def arm():
    return ruterstang('arm', 1.0, LEDD['armLengde'], LEDD['armHalvdiagonal'], Z0)


def slisse(sving):
    """Rommet armen trenger i huset: armen med klaring, svingt ±(sving + 5°) om aksen.

    Bygget som ett mesh: i hver høyde er snittet området et rektangel (armens bredde i den høyden,
    fra litt bak aksen og ut forbi huset) dekker når det svinger. Bredden avtar 45° opp og ned fra
    midtplanet, som armens rutertverrsnitt, så slissens tak heller 45° og printes uten støtte.
    """
    G = math.radians(sving + 5)
    w0 = LEDD['armHalvdiagonal'] + K45
    # innerst starter slissen like ved aksen (hulrommet dekker resten), så konturen aldri krysser seg selv
    x_ut, x_inn = LEDD['husRadius'] + 2.0, 0.5
    n_linje, n_bue, n_bak = 8, 40, 16

    def kontur(w):
        def rot(v, x, y):
            return (x * math.cos(v) - y * math.sin(v), x * math.sin(v) + y * math.cos(v))

        pk = []
        R = math.hypot(x_ut, w)
        a0, a1 = -G - math.atan2(w, x_ut), G + math.atan2(w, x_ut)
        pk += [(R * math.cos(a0 + (a1 - a0) * i / n_bue), R * math.sin(a0 + (a1 - a0) * i / n_bue)) for i in range(n_bue)]
        pk += [rot(G, x_ut + (x_inn - x_ut) * i / n_linje, w) for i in range(n_linje)]
        r = math.hypot(x_inn, w)
        b0 = math.atan2(w, x_inn) + G
        b1 = math.atan2(-w, x_inn) - G + 2 * math.pi
        pk += [(r * math.cos(b0 + (b1 - b0) * i / n_bak), r * math.sin(b0 + (b1 - b0) * i / n_bak)) for i in range(n_bak)]
        pk += [rot(-G, x_inn + (x_ut - x_inn) * i / n_linje, -w) for i in range(n_linje)]
        return pk

    bm = bmesh.new()
    nivaaer = 13
    ringer = []
    for i in range(nivaaer):
        dz = -w0 + 0.2 + (2 * w0 - 0.4) * i / (nivaaer - 1)
        w = w0 - abs(dz)
        ringer.append([bm.verts.new((x, y, Z0 + dz)) for x, y in kontur(w)])
    bm.faces.new(list(reversed(ringer[0])))
    bm.faces.new(ringer[-1])
    for a_, b_ in zip(ringer, ringer[1:]):
        n = len(a_)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a_[i], a_[j], b_[j], b_[i]))
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return objekt_fra_bmesh('slisse', bm)


# ---------------------------------------------------------------- modulene
def ellipsekontur(lengde_bak, lengde_fram, halvbredde, n=72, spiss=1.0, x0=0.0):
    """En dråpe-/ellipseaktig kontur langs X; `spiss` > 1 gjør fronten spissere."""
    pk = []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        x = x0 + (lengde_fram * c if c > 0 else lengde_bak * c)
        bredde = halvbredde * (1 - (max(c, 0) ** 2) * (1 - 1 / spiss)) if c > 0 else halvbredde
        pk.append((x, bredde * s))
    return pk


def kobling(id_, kjonn, x, y, vinkel, type_='kjede'):
    return {'id': id_, 'kjonn': kjonn, 'x': x, 'y': y, 'vinkel': vinkel, 'type': type_}


def katalog():
    """Modulene: navn, kategori, kontur(er) og koblinger (i modulens ramme)."""
    return [
        {
            'id': 'hode-drage',
            'navn': 'Dragehode',
            'kategori': 'hode',
            'former': [(ellipsekontur(6, 34, 10.5, spiss=2.6), 14, 4)],
            'oyne': [(15, 5.5, 2.6), (15, -5.5, 2.6)],
            'koblinger': [kobling('nakke', 'hunn', 0, 0, 180)],
        },
        {
            'id': 'hode-rund',
            'navn': 'Rundt hode',
            'kategori': 'hode',
            'former': [(ellipsekontur(4, 26, 12.5), 14, 5)],
            'oyne': [(15, 5.5, 3.0), (15, -5.5, 3.0)],
            'koblinger': [kobling('nakke', 'hunn', 0, 0, 180)],
        },
        {
            'id': 'hals',
            'navn': 'Halsledd',
            'kategori': 'kropp',
            'former': [(ellipsekontur(11, 11, 7.5), 12, 3)],
            'koblinger': [kobling('fram', 'hann', 10, 0, 0), kobling('bak', 'hunn', -10, 0, 180)],
        },
        {
            'id': 'kropp',
            'navn': 'Kroppsledd',
            'kategori': 'kropp',
            'former': [(ellipsekontur(14, 14, 10.5), 12, 3.5)],
            'koblinger': [kobling('fram', 'hann', 13, 0, 0), kobling('bak', 'hunn', -13, 0, 180)],
        },
        {
            'id': 'skulder',
            'navn': 'Skulderledd',
            'kategori': 'kropp',
            'former': [(ellipsekontur(14, 14, 10.5), 12, 3.5)],
            'ekstra': [(sirkel(6.5, 0, 14), 12, 3), (sirkel(6.5, 0, -14), 12, 3)],
            'koblinger': [
                kobling('fram', 'hann', 13, 0, 0),
                kobling('bak', 'hunn', -13, 0, 180),
                kobling('venstre', 'hunn', 0, 17.5, 90, 'lem'),
                kobling('hoyre', 'hunn', 0, -17.5, -90, 'lem'),
            ],
        },
        {
            'id': 'hale',
            'navn': 'Haleledd',
            'kategori': 'hale',
            'former': [(ellipsekontur(11, 11, 8), 12, 3)],
            'koblinger': [kobling('fram', 'hann', 10, 0, 0), kobling('bak', 'hunn', -10, 0, 180)],
        },
        {
            'id': 'halespiss',
            'navn': 'Halespiss',
            'kategori': 'hale',
            # peker bakover (−X) fra leddet
            'former': [([(-x, y) for x, y in reversed(ellipsekontur(2, 32, 7.5, spiss=2.2))], 12, 3)],
            'koblinger': [kobling('fram', 'hann', 0, 0, 0)],
        },
        {
            'id': 'bein',
            'navn': 'Bein',
            'kategori': 'lem',
            # ligger utover fra kroppen (−Y i egen ramme er utover); foten peker fram (+X)
            'former': [
                ([(-5.5, 2), (-5.5, -24), (-3, -27), (14, -27), (16, -24), (14, -21), (5.5, -21), (5.5, 2)], 12, 2.5),
            ],
            'koblinger': [kobling('rot', 'hann', 0, 0, 90, 'lem')],
        },
        {
            'id': 'vinge',
            'navn': 'Vinge',
            'kategori': 'lem',
            'former': [
                ([(-6, 2), (-6, -16), (6, -16), (6, 2)], 12, 2.5),
                ([(-4, -10), (-20, -30), (-14, -44), (2, -50), (16, -40), (10, -10)], 3, 1),
            ],
            'koblinger': [kobling('rot', 'hann', 0, 0, 90, 'lem')],
        },
    ]


def omriss(ob, z):
    """Den største lukkede konturen av flatene som vender opp i høyden z, mot klokka."""
    me = ob.data
    topp = [p for p in me.polygons if p.normal.z > 0.99 and all(abs(me.vertices[i].co.z - z) < 1e-4 for i in p.vertices)]
    teller = {}
    for p in topp:
        vs = list(p.vertices)
        for a_, b_ in zip(vs, vs[1:] + vs[:1]):
            teller[(a_, b_)] = teller.get((a_, b_), 0) + 1
    # kanter som bare én flate har, i flatens retning (mot klokka sett ovenfra)
    rettede = {}
    for (a_, b_), n in teller.items():
        if (b_, a_) not in teller:
            rettede[a_] = b_
    lokker, brukt = [], set()
    for start in rettede:
        if start in brukt:
            continue
        lokke, v = [], start
        while v not in brukt and v in rettede:
            brukt.add(v)
            lokke.append(tuple(me.vertices[v].co[:2]))
            v = rettede[v]
        lokker.append(lokke)

    def areal(pk):
        return sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(pk, pk[1:] + pk[:1])) / 2

    lokke = max(lokker, key=lambda pk: abs(areal(pk)))
    if areal(lokke) < 0:
        lokke.reverse()
    return jevn(lokke)


def jevn(pk, steg=1.0):
    """Fordeler punktene jevnt langs konturen. Avrundingen av overkanten begrenses av den korteste
    kanten, så korte biter fra de boolske kuttene ville ellers gjort den nesten borte."""
    lengder = [math.dist(a, b) for a, b in zip(pk, pk[1:] + pk[:1])]
    total = sum(lengder)
    n = max(12, round(total / steg))
    ut, i, brukt = [], 0, 0.0
    for j in range(n):
        maal = total * j / n
        while brukt + lengder[i] < maal:
            brukt += lengder[i]
            i += 1
        t = (maal - brukt) / lengder[i] if lengder[i] else 0
        a, b = pk[i], pk[(i + 1) % len(pk)]
        ut.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    return ut


def kuttet_kontur(kontur, koblinger, med_hus):
    """Konturen etter leddenes kutt, gjort flatt (i 2D) før den ekstruderes og avrundes:
    utenfor kilen bak hvert ledd svinger partneren, rundt hver hann holdes det fritt for
    partnerens hus, og rundt hver hunn er det hus (når `med_hus`)."""
    flat = prisme('flat', kontur, -1, 1)
    for k in koblinger:
        kile = TYPER[k['type']]['kile'] if k['kjonn'] == 'hunn' else HANN_KILE
        boolsk(flat, sektor('kile', (k['x'], k['y']), k['vinkel'], 180 - kile), 'DIFFERENCE')
        if k['kjonn'] == 'hann':
            boolsk(flat, prisme('fri', sirkel(LEDD['friRadius'], k['x'], k['y']), -5, 60), 'DIFFERENCE')
    if med_hus:
        for k in koblinger:
            if k['kjonn'] == 'hunn':
                boolsk(flat, prisme('hus', sirkel(LEDD['husRadius'], k['x'], k['y']), -1, 1), 'UNION')
    pk = omriss(flat, 1)
    bpy.data.objects.remove(flat, do_unlink=True)
    return pk


def kuppel(x, y, z, r, h):
    """En liten kuppel (et øye) med midten i høyden z; foten går 4 mm ned i kroppen."""
    prof = [(0, z - 4), (r, z - 4)]
    prof += [(r * math.cos(t), z + h * math.sin(t)) for t in (math.pi / 2 * i / 8 for i in range(8))]
    prof += [(0, z + h)]
    return omdreining('kuppel', prof, x, y)


def bygg_modul(m):
    deler = []
    former = m['former'] + m.get('ekstra', [])
    hoyest = max(h for _, h, _ in former)
    # former i samme høyde slås sammen i 2D først, så avrundingen går rundt det hele
    for hoyde in sorted({h for _, h, _ in former}, reverse=True):
        lag = [(k, a) for k, h, a in former if h == hoyde]
        flat = prisme('lag', lag[0][0], -1, 1)
        for k, _ in lag[1:]:
            boolsk(flat, prisme('lag', k, -1, 1), 'UNION')
        samlet = omriss(flat, 1)
        bpy.data.objects.remove(flat, do_unlink=True)
        kontur = kuttet_kontur(samlet, m['koblinger'], hoyde == hoyest)
        deler.append(prisme(f"{m['id']}-{hoyde}", kontur, -1, hoyde, lag[0][1]))
    kropp = deler[0]
    for d in deler[1:]:
        boolsk(kropp, d, 'UNION')
    for x, y, r in m.get('oyne', []):
        boolsk(kropp, kuppel(x, y, hoyest - 0.6, r, r * 0.8), 'UNION')
    for k in m['koblinger']:
        if k['kjonn'] == 'hann':
            a, kn = arm(), knoke()
            for d in (a, kn):
                plasser(d, k['x'], k['y'], k['vinkel'])
                boolsk(kropp, d, 'UNION')
    for k in m['koblinger']:
        if k['kjonn'] == 'hunn':
            for d in (hulrom(), slisse(TYPER[k['type']]['sving'])):
                plasser(d, k['x'], k['y'], k['vinkel'])
                boolsk(kropp, d, 'DIFFERENCE')
    # rett bunn i platens plan
    boolsk(kropp, prisme('under', [(-300, -300), (300, -300), (300, 300), (-300, 300)], -10, 0), 'DIFFERENCE')
    bm = bmesh.new()
    bm.from_mesh(kropp.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-4)
    bm.to_mesh(kropp.data)
    bm.free()
    kropp.name = m['id']
    return kropp


# ---------------------------------------------------------------- kontroller
def trekanter(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()


def kontroller(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    lukket = all(e.is_manifold for e in bm.edges)
    # antall sammenhengende biter
    sett, biter = set(), 0
    for v in bm.verts:
        if v.index in sett:
            continue
        biter += 1
        stabel = [v]
        while stabel:
            u = stabel.pop()
            if u.index in sett:
                continue
            sett.add(u.index)
            stabel.extend(e.other_vert(u) for e in u.link_edges)
    volum = bm.calc_volume(signed=True)
    bm.free()
    return {'lukket': lukket, 'biter': biter, 'volum': round(volum, 1)}


def fotavtrykk(ob):
    """Modulens omriss på platen: kantene til bunnflatene (z = 0) som bare én bunnflate deler."""
    me = ob.data
    bunn = [p for p in me.polygons if p.normal.z < -0.99 and all(abs(me.vertices[i].co.z) < 1e-4 for i in p.vertices)]
    teller = {}
    for p in bunn:
        vs = list(p.vertices)
        for a, b in zip(vs, vs[1:] + vs[:1]):
            key = (min(a, b), max(a, b))
            teller[key] = teller.get(key, 0) + 1
    kanter = [k for k, n in teller.items() if n == 1]
    nabo = {}
    for a, b in kanter:
        nabo.setdefault(a, []).append(b)
        nabo.setdefault(b, []).append(a)
    lokker, brukt = [], set()
    for start in nabo:
        if start in brukt:
            continue
        lokke, forrige, v = [], None, start
        while v not in brukt:
            brukt.add(v)
            lokke.append(v)
            neste = [n for n in nabo[v] if n != forrige and n not in brukt]
            if not neste:
                break
            forrige, v = v, neste[0]
        lokker.append([tuple(round(c, 2) for c in me.vertices[i].co[:2]) for i in lokke])

    def areal(pk):
        return abs(sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(pk, pk[1:] + pk[:1]))) / 2

    lokker.sort(key=areal, reverse=True)
    return lokker[0]


def bvh_for(ob, matrise=Matrix.Identity(4)):
    me = ob.data
    pk = [matrise @ v.co for v in me.vertices]
    return BVHTree.FromPolygons(pk, [tuple(p.vertices) for p in me.polygons]), pk


def ramme(k):
    """Matrisen fra leddrammen til modulens ramme."""
    m = Matrix.Translation((k['x'], k['y'], 0)) @ Matrix.Rotation(math.radians(k['vinkel']), 4, 'Z')
    return m


def svingtest(a, ka, b, kb, speil):
    """Hvor langt b kan svinge i a sitt ledd (begge veier, steg på 5°) før delene møtes eller kommer
    nærmere enn klaringen. Returnerer (minus, pluss, minste avstand i null)."""
    bvh_a, _ = bvh_for(a)
    # speilet om leddets egen akse (linjen ut av leddet), så leddet blir liggende der det er
    S = ramme(kb) @ Matrix.Scale(-1, 4, (0, 1, 0)) @ ramme(kb).inverted() if speil else Matrix.Identity(4)
    # b sin ramme: leddrammen til b (snudd 180°, så partnerne vender mot hverandre) legges på a sin
    inn_b = (ramme(kb) @ Matrix.Rotation(math.pi, 4, 'Z')).inverted()

    def tett(v):
        M = ramme(ka) @ Matrix.Rotation(math.radians(v), 4, 'Z') @ inn_b @ S
        bvh_b, pk = bvh_for(b, M)
        if bvh_a.overlap(bvh_b):
            return 0.0
        minst = 99.0
        for p in pk[:: max(1, len(pk) // 4000)]:
            f = bvh_a.find_nearest(p, 2.0)
            if f[0] is not None:
                minst = min(minst, f[3])
        return minst

    null = tett(0)
    grenser = []
    for retning in (1, -1):
        fri = 0
        for v in range(5, 95, 5):
            if tett(retning * v) < K - 0.05:
                break
            fri = v
        grenser.append(fri)
    return grenser[1], grenser[0], round(null, 2)


# ---------------------------------------------------------------- miniatyrer
def miniatyr(ob, fil):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 24
    sc.cycles.device = 'CPU'
    sc.render.resolution_x = sc.render.resolution_y = 256
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    mat = bpy.data.materials.get('cf') or bpy.data.materials.new('cf')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (0.32, 0.13, 0.85, 1)
    bsdf.inputs['Roughness'].default_value = 0.55
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = False
    # rammen rundt modulen
    pk = [v.co for v in ob.data.vertices]
    mn = Vector((min(p.x for p in pk), min(p.y for p in pk), min(p.z for p in pk)))
    mx = Vector((max(p.x for p in pk), max(p.y for p in pk), max(p.z for p in pk)))
    midt = (mn + mx) / 2
    stor = max((mx - mn).length, 20)
    if 'kamera' not in bpy.data.objects:
        cam = bpy.data.objects.new('kamera', bpy.data.cameras.new('kamera'))
        sc.collection.objects.link(cam)
        sc.camera = cam
        for navn, retn, styrke in (('sol', (0.5, -0.6, 0.9), 4.0), ('fyll', (-0.8, 0.4, 0.5), 0.8)):
            lys = bpy.data.objects.new(navn, bpy.data.lights.new(navn, 'SUN'))
            lys.data.energy = styrke
            lys.rotation_euler = Vector(retn).to_track_quat('Z', 'Y').to_euler()
            sc.collection.objects.link(lys)
        verden = bpy.data.worlds.new('verden')
        verden.use_nodes = True
        verden.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)
        verden.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.25
        sc.world = verden
    cam = bpy.data.objects['kamera']
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = stor * 1.15
    retning = Vector((0.55, -0.75, 0.9)).normalized()
    cam.location = midt + retning * stor * 3
    cam.rotation_euler = (-retning).to_track_quat('-Z', 'Y').to_euler()
    for annen in bpy.data.objects:
        if annen.type == 'MESH':
            annen.hide_render = annen is not ob
    sc.render.filepath = fil
    bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------- hovedløp
def main():
    tom_scene()
    os.makedirs(UT, exist_ok=True)
    rask = '--rask' in sys.argv
    moduler = []
    objekter = {}
    for m in katalog():
        ob = bygg_modul(m)
        trekanter(ob)
        k = kontroller(ob)
        print(f"{m['id']}: {len(ob.data.polygons)} trekanter, {k}", flush=True)
        objekter[m['id']] = ob
        me = ob.data
        pos = [c for v in me.vertices for c in v.co]
        ind = [i for p in me.polygons for i in p.vertices]
        with open(os.path.join(UT, f"{m['id']}.bin"), 'wb') as f:
            f.write(struct.pack(f'<{len(pos)}f', *pos))
            f.write(struct.pack(f'<{len(ind)}I', *ind))
        pk = [v.co for v in me.vertices]
        moduler.append(
            {
                'id': m['id'],
                'navn': m['navn'],
                'kategori': m['kategori'],
                'fil': f"{m['id']}.bin",
                'miniatyr': f"{m['id']}.png",
                'punkter': len(me.vertices),
                'trekanter': len(me.polygons),
                'boks': {
                    'min': [round(min(p[i] for p in pk), 2) for i in range(3)],
                    'maks': [round(max(p[i] for p in pk), 2) for i in range(3)],
                },
                'volum': k['volum'],
                'kontroll': k,
                'fotavtrykk': fotavtrykk(ob),
                'koblinger': m['koblinger'],
            }
        )

    # svingtest for hvert par hunn × hann, også med hann-modulen speilet
    par = []
    for a in moduler:
        for ka in (k for k in a['koblinger'] if k['kjonn'] == 'hunn'):
            for b in moduler:
                for kb in (k for k in b['koblinger'] if k['kjonn'] == 'hann'):
                    for speil in (False, True):
                        if rask and (speil or a['id'] != 'kropp'):
                            continue
                        minus, pluss, null = svingtest(objekter[a['id']], ka, objekter[b['id']], kb, speil)
                        par.append(
                            {
                                'hunn': [a['id'], ka['id']],
                                'hann': [b['id'], kb['id']],
                                'speilet': speil,
                                'minus': minus,
                                'pluss': pluss,
                                'avstand': null,
                            }
                        )
                        print(f"  {a['id']}.{ka['id']} × {b['id']}.{kb['id']}{' speilet' if speil else ''}: -{minus}° +{pluss}° (avstand {null})", flush=True)

    for m in moduler:
        miniatyr(objekter[m['id']], os.path.join(UT, m['miniatyr']))

    with open(os.path.join(UT, 'moduler.json'), 'w', encoding='utf-8') as f:
        json.dump(
            {
                'skjema': 'creatureforge/moduler/1',
                'laget': f'Blender {bpy.app.version_string}, scripts/creatureforge/lag_moduler.py',
                'enhet': 'mm',
                'ledd': {**LEDD, 'typer': TYPER, 'hannKile': HANN_KILE},
                'moduler': moduler,
                'par': par,
            },
            f,
            ensure_ascii=False,
            indent=1,
        )
    print('ferdig', flush=True)


if __name__ == '__main__':
    main()
