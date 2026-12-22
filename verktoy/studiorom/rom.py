"""
The design studio behind the rift (docs/design/studio.md, «The rift»), built
from Sivert's picture of 2026-12-22. Run by lag.py in Blender's Python (bpy).

Metres. x right, y away from the visitor, z up. Origin: the middle of the
centre screen, which is the Studio page itself and therefore left out here.
"""
import math
import random

import bpy
from mathutils import Euler, Matrix, Vector

BORD = -0.38  # desk top
GULV = -1.12
TAK = 1.62
VEGG = 0.78  # the slat wall
VENSTRE = -1.62  # the window wall

random.seed(7)
C = bpy.context
D = bpy.data


def tom():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---- materials -------------------------------------------------------------
def mat(navn, farge, ru=0.6, metall=0.0, glod=0.0, noder=None):
    if navn in D.materials:
        return D.materials[navn]
    m = D.materials.new(navn)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*farge, 1)
    b.inputs['Roughness'].default_value = ru
    b.inputs['Metallic'].default_value = metall
    if glod:
        b.inputs['Emission Color'].default_value = (*farge, 1)
        b.inputs['Emission Strength'].default_value = glod
    if noder:
        noder(m.node_tree, b)
    return m


def tre(a, b, retning=0, tett=1.0):
    """Wood with the grain along one axis."""

    def noder(t, bsdf):
        n = t.nodes
        k = n.new('ShaderNodeNewGeometry')
        s = n.new('ShaderNodeMapping')
        sk = [38 * tett, 38 * tett, 38 * tett]
        sk[retning] = 1.6 * tett
        s.inputs['Scale'].default_value = sk
        st = n.new('ShaderNodeTexNoise')
        st.inputs['Detail'].default_value = 5
        st.inputs['Distortion'].default_value = 0.6
        r = n.new('ShaderNodeValToRGB')
        r.color_ramp.elements[0].position = 0.32
        r.color_ramp.elements[1].position = 0.68
        r.color_ramp.elements[0].color = (*a, 1)
        r.color_ramp.elements[1].color = (*b, 1)
        t.links.new(k.outputs['Position'], s.inputs['Vector'])
        t.links.new(s.outputs['Vector'], st.inputs['Vector'])
        t.links.new(st.outputs['Fac'], r.inputs['Fac'])
        t.links.new(r.outputs['Color'], bsdf.inputs['Base Color'])

    return noder


def bilde(sti, glod):
    def noder(t, bsdf):
        i = t.nodes.new('ShaderNodeTexImage')
        i.image = D.images.load(sti)
        u = t.nodes.new('ShaderNodeUVMap')
        u.uv_map = 'bilde'
        t.links.new(u.outputs[0], i.inputs[0])
        bsdf.inputs['Base Color'].default_value = (0, 0, 0, 1)
        t.links.new(i.outputs['Color'], bsdf.inputs['Emission Color'])
        bsdf.inputs['Emission Strength'].default_value = glod

    return noder


def stoff():
    return dict(
        bord=mat('bord', (0.5, 0.3, 0.16), 0.5, noder=tre((0.40, 0.215, 0.10), (0.60, 0.36, 0.19), 0)),
        spile=mat('spile', (0.3, 0.16, 0.08), 0.55, noder=tre((0.22, 0.105, 0.045), (0.38, 0.20, 0.095), 2)),
        bak=mat('bak', (0.03, 0.02, 0.015), 0.9),
        svart=mat('svart', (0.022, 0.022, 0.025), 0.45),
        stoffsvart=mat('stoffsvart', (0.035, 0.035, 0.04), 0.9),
        gra=mat('gra', (0.28, 0.265, 0.26), 0.6),
        hvit=mat('hvit', (0.82, 0.80, 0.77), 0.7),
        vegg=mat('vegg', (0.66, 0.61, 0.57), 0.9),
        teppe=mat('teppe', (0.085, 0.078, 0.078), 0.95),
        potte=mat('potte', (0.74, 0.71, 0.67), 0.6),
        jord=mat('jord', (0.03, 0.02, 0.012), 1.0),
        blad=mat('blad', (0.10, 0.27, 0.05), 0.5),
        blad2=mat('blad2', (0.20, 0.38, 0.07), 0.5),
        stilk=mat('stilk', (0.12, 0.17, 0.05), 0.7),
        blyant=mat('blyant', (0.75, 0.42, 0.10), 0.5),
        matte=mat('matte', (0.045, 0.055, 0.065), 0.8),
        strek=mat('strek', (0.32, 0.36, 0.39), 0.8),
        papir=mat('papir', (0.86, 0.85, 0.83), 0.8),
        blekk=mat('blekk', (0.05, 0.05, 0.06), 0.8),
        led=mat('led', (1.0, 0.50, 0.17), glod=26.0),
        lampe=mat('lampe', (1.0, 0.72, 0.42), glod=16.0),
        kald=mat('kald', (0.75, 0.88, 1.0), glod=7.0),
        f_bla=mat('f_bla', (0.06, 0.12, 0.26), 0.4),
        f_or=mat('f_or', (0.80, 0.25, 0.05), 0.4),
        f_rod=mat('f_rod', (0.60, 0.04, 0.03), 0.4),
        f_gra=mat('f_gra', (0.10, 0.12, 0.16), 0.4),
    )


# ---- shapes ----------------------------------------------------------------
# tetthet: texture detail per metre against the rest; gruppe: 0 fixed, 1 left screen, 2 right screen
def merk(o, m, tetthet, gruppe):
    if m:
        o.data.materials.append(m)
    o['tetthet'] = tetthet
    o['gruppe'] = gruppe
    return o


def nett(navn, punkter, flater, m, tetthet=1.0, gruppe=0, matrise=None):
    d = D.meshes.new(navn)
    d.from_pydata([tuple(p) for p in punkter], [], flater)
    o = D.objects.new(navn, d)
    C.scene.collection.objects.link(o)
    if matrise:
        d.transform(matrise)
    return merk(o, m, tetthet, gruppe)


def boks(c, s, m, tetthet=1.0, rot=(0, 0, 0), kant=0.0, gruppe=0, uten=()):
    """Box with centre c and full size s. uten: faces nobody sees, of '-x +x -y +y -z +z'."""
    x, y, z = (v / 2 for v in s)
    p = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    f = {'-z': (0, 3, 2, 1), '+z': (4, 5, 6, 7), '-y': (0, 1, 5, 4), '+y': (2, 3, 7, 6), '-x': (3, 0, 4, 7), '+x': (1, 2, 6, 5)}
    o = nett('boks', p, [v for k, v in f.items() if k not in uten], m, tetthet, gruppe)
    if kant:
        b = o.modifiers.new('kant', 'BEVEL')
        b.width = kant
        b.segments = 2
    o.matrix_world = Matrix.Translation(c) @ Euler(rot).to_matrix().to_4x4()
    return o


def dreid(c, profil, m, n=20, tetthet=1.0, akse='z', gruppe=0):
    """Turned shape: profile of (radius, height)."""
    p, f = [], []
    for r, h in profil:
        for i in range(n):
            a = 2 * math.pi * i / n
            p.append((r * math.cos(a), r * math.sin(a), h))
    for j in range(len(profil) - 1):
        for i in range(n):
            k = (i + 1) % n
            f.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    f.append(tuple(range((len(profil) - 1) * n, len(profil) * n)))
    r = {'z': Matrix(), 'x': Matrix.Rotation(math.pi / 2, 4, 'Y'), 'y': Matrix.Rotation(-math.pi / 2, 4, 'X')}[akse]
    o = nett('dreid', p, f, m, tetthet, gruppe, Matrix.Translation(c) @ r)
    for q in o.data.polygons:
        q.use_smooth = len(q.vertices) == 4
    return o


def stang(a, b, r, m, n=8, tetthet=1.0, gruppe=0):
    a, b = Vector(a), Vector(b)
    d = b - a
    o = dreid((0, 0, 0), [(r, 0), (r, d.length)], m, n, tetthet, gruppe=gruppe)
    o.matrix_world = Matrix.Translation(a) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    return o


# ---- things ----------------------------------------------------------------
def hus(c, s, m, rot=0.0, tetthet=3.0, pipe=True):
    """A small printed house, s = (width, depth, wall height)."""
    b, d, h = s
    t = h * 0.75
    x, y = b / 2, d / 2
    M = Matrix.Translation(c) @ Matrix.Rotation(rot, 4, 'Z')
    nett('hus', [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h), (-x, 0, h + t), (x, 0, h + t)],
         [(0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 9, 5), (3, 0, 4, 8, 7)], m, tetthet, matrise=M)
    u = 0.12 * b
    e = 0.025 * b
    for v in (-1, 1):
        ph = [(-x - u, v * (y + u), h - u * t / y), (x + u, v * (y + u), h - u * t / y), (x + u, 0, h + t), (-x - u, 0, h + t)]
        ph += [(px, py, pz + 2 * e) for px, py, pz in ph]
        nett('tak', ph, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7)], m, tetthet, matrise=M)
    mork = mat('dukkevindu', (0.30, 0.28, 0.27), 0.8)
    for i in (-0.3, 0.08, 0.3):
        dor = i == 0.08
        o = boks((i * b, -y, h * (0.36 if dor else 0.52)), (0.13 * b, 0.012 * b, h * (0.72 if dor else 0.36)), mork, tetthet)
        o.matrix_world = M @ o.matrix_world
    for i in (-0.2, 0.2):
        o = boks((x, i * d, h * 0.55), (0.012 * b, 0.17 * d, h * 0.36), mork, tetthet)
        o.matrix_world = M @ o.matrix_world
    if pipe:
        o = boks((0.2 * b, 0.12 * d, h + t), (0.1 * b, 0.1 * b, t * 0.8), m, tetthet)
        o.matrix_world = M @ o.matrix_world


def blad(p, retning, opp, l, b, m):
    """One leaf: folded along the middle, tip bent down."""
    r = Vector(retning).normalized()
    s = r.cross(Vector(opp)).normalized()
    n = s.cross(r)
    p = Vector(p)
    v = [p]
    for t, bredde, fall in ((0.16, 0.62, 0.0), (0.38, 1.0, 0.01), (0.62, 0.82, 0.04), (0.84, 0.42, 0.10)):
        m0 = p + r * l * t - n * l * fall
        v += [m0 + s * b * bredde + n * b * 0.3 * bredde, m0, m0 - s * b * bredde + n * b * 0.3 * bredde]
    v.append(p + r * l - n * l * 0.18)
    f = [(0, 2, 1), (0, 3, 2), (10, 11, 13), (11, 12, 13)]
    for i in (1, 4, 7):
        f += [(i, i + 1, i + 4, i + 3), (i + 1, i + 2, i + 5, i + 4)]
    BLADER[m].append((v, f))

BLADER = {}


def lover_ferdig(S):
    for navn, l in BLADER.items():
        p, f = [], []
        for v, fl in l:
            f += [tuple(i + len(p) for i in q) for q in fl]
            p += v
        o = nett('blader', p, f, S[navn], 1.0)


def plante(S, c, r, h, n, l=0.12):
    """Pot with a bush."""
    dreid(c, [(r * 0.72, 0), (r * 0.98, h * 0.94), (r, h), (r * 0.9, h), (r * 0.88, h * 0.9)], S['potte'], 24, 2.0)
    dreid((c[0], c[1], c[2] + h * 0.86), [(r * 0.9, 0), (0.001, 0.004)], S['jord'], 12, 0.5)
    for i in range(n):
        a = random.uniform(0, 6.28)
        e = random.uniform(0.15, 1.35)
        d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        s = Vector((c[0], c[1], c[2] + h)) + d * random.uniform(0.1, 0.9) * r * 1.3
        blad(s, d + Vector((0, 0, -0.15)), (0, 0, 1), l * random.uniform(0.7, 1.2), l * 0.24, random.choice(['blad', 'blad', 'blad2']))


def ranke(S, p, lengde):
    """A hanging vine."""
    p = Vector(p)
    v = Vector((random.uniform(-0.12, 0.12), random.uniform(-0.12, 0.05), -1))
    ant = int(lengde / 0.036)
    forrige = p.copy()
    for i in range(ant):
        v.x += random.uniform(-0.09, 0.09)
        v.y += random.uniform(-0.07, 0.07)
        v.x *= 0.93
        v.y *= 0.93
        q = forrige + v.normalized() * 0.036
        if i % 3 == 0:
            slutt = q
            stang(forrige, slutt + v.normalized() * 0.072, 0.0025, S['stilk'], 4, 0.3)
        for _ in range(random.choice([1, 1, 2])):
            a = random.uniform(0, 6.28)
            d = Vector((math.cos(a), math.sin(a) - 0.35, random.uniform(-1.3, -0.3)))
            l = random.uniform(0.07, 0.125)
            blad(q, d, (0.0, -0.4, 1), l, l * 0.40, random.choice(['blad', 'blad', 'blad2']))
        forrige = q


def skjerm(S, x, y, vri, gruppe, bildesti):
    b, h, t = 0.585, 0.345, 0.03
    M = Matrix.Translation((x, y, -0.02)) @ Matrix.Rotation(vri, 4, 'Z')
    for c, s in (((0, t / 2 + 0.002, 0), (b, t, h)), ((0, 0.045, -0.02), (b * 0.6, 0.05, h * 0.5)), ((0, 0.07, -0.21), (0.06, 0.03, 0.32)),
                 ((0, 0.06, BORD + 0.026), (0.24, 0.18, 0.012))):
        o = boks(c, s, S['svart'], 1.5, kant=0.003, gruppe=gruppe)
        o.matrix_world = M @ o.matrix_world
    x2, z2 = b / 2 - 0.008, h / 2 - 0.009
    o = nett('bilde', [(-x2, 0, -z2), (x2, 0, -z2), (x2, 0, z2), (-x2, 0, z2)], [(0, 1, 2, 3)],
             mat('skjerm%d' % gruppe, (0, 0, 0), 0.4, noder=bilde(bildesti, 1.5)), 4.5, gruppe, M)
    u = o.data.uv_layers.new(name='bilde')
    for i, k in enumerate([(0, 0), (1, 0), (1, 1), (0, 1)]):
        u.data[i].uv = k


def kopp(S, c, r, h, penner):
    dreid(c, [(r, 0), (r, h), (r * 0.9, h), (r * 0.88, h * 0.3)], S['svart'], 16, 2.0)
    for i in range(penner):
        a = 6.28 * i / penner + 0.3
        p = Vector(c) + Vector((math.cos(a) * r * 0.45, math.sin(a) * r * 0.45, h * 0.35))
        d = Vector((math.cos(a) * 0.22, math.sin(a) * 0.22, 1))
        stang(p, p + d * random.uniform(0.10, 0.14), 0.0042, S[random.choice(['svart', 'blyant', 'hvit', 'gra'])], 6, 1.5)


def arbeidslampe(S, c):
    x, y, z = c
    dreid(c, [(0.085, 0), (0.085, 0.014), (0.03, 0.02)], S['svart'], 28, 2.0)
    a, b, d = (x, y, z + 0.02), (x - 0.055, y + 0.02, z + 0.27), (x + 0.12, y - 0.01, z + 0.45)
    for f in (-0.009, 0.009):
        stang((a[0], a[1] + f, a[2]), (b[0], b[1] + f, b[2]), 0.0045, S['svart'], 8, 1.5)
        stang((b[0], b[1] + f, b[2]), (d[0], d[1] + f, d[2]), 0.0045, S['svart'], 8, 1.5)
    dreid((b[0], b[1] - 0.018, b[2]), [(0.017, 0), (0.017, 0.036)], S['svart'], 14, 1.5, 'y')
    M = Matrix.Translation(d) @ Matrix.Rotation(-0.45, 4, 'Y')
    o = dreid((0, 0, 0), [(0.001, 0.03), (0.026, 0.025), (0.03, -0.02), (0.05, -0.05), (0.078, -0.115), (0.075, -0.115), (0.046, -0.05)], S['svart'], 28, 2.0)
    o.matrix_world = M
    p = dreid((0, 0, 0), [(0.001, -0.07), (0.028, -0.078), (0.03, -0.095), (0.001, -0.108)], S['lampe'], 14, 1.0)
    p.matrix_world = M
    l = D.lights.new('arbeidslampe', 'SPOT')
    l.energy = 9
    l.color = (1, 0.72, 0.42)
    l.spot_size = 2.1
    l.shadow_soft_size = 0.03
    o = D.objects.new('arbeidslampe', l)
    o.matrix_world = M @ Matrix.Translation((0, 0, -0.112))
    C.scene.collection.objects.link(o)


def stol(S, c, vri):
    M = Matrix.Translation(c) @ Matrix.Rotation(vri, 4, 'Z')
    for i in range(5):
        a = 6.28 * i / 5
        o = stang((0, 0, 0.09), (0.29 * math.cos(a), 0.29 * math.sin(a), 0.055), 0.016, S['svart'], 8)
        o.matrix_world = M @ o.matrix_world
        o = dreid((0.29 * math.cos(a), 0.29 * math.sin(a) - 0.02, 0.03), [(0.03, 0), (0.03, 0.04)], S['svart'], 12, 0.6, 'y')
        o.matrix_world = M @ o.matrix_world
    o = dreid((0, 0, 0.08), [(0.028, 0), (0.028, 0.3)], S['svart'], 12)
    o.matrix_world = M
    # seat and curved mesh back; the sitter faces +y
    o = boks((0, 0, 0.44), (0.50, 0.48, 0.075), S['stoffsvart'], 1.5, kant=0.03)
    o.matrix_world = M @ o.matrix_world
    nx, nz = 14, 18

    def rygg(u, v):
        b = 0.235 * (1 - 0.18 * abs(v * 2 - 0.9) ** 2.4)
        return (u * b, -0.25 - 0.10 * v + 0.05 * math.sin(v * 3.1) * -1 + 0.055 * u * u, 0.50 + 0.60 * v)

    p = [rygg(2 * i / nx - 1, j / nz) for j in range(nz + 1) for i in range(nx + 1)]
    k = lambda i, j: j * (nx + 1) + i
    f = [(k(i, j), k(i + 1, j), k(i + 1, j + 1), k(i, j + 1)) for j in range(nz) for i in range(nx)]

    def netting(t, b):
        g = t.nodes.new('ShaderNodeNewGeometry')
        w = t.nodes.new('ShaderNodeTexVoronoi')
        w.inputs['Scale'].default_value = 150
        r = t.nodes.new('ShaderNodeValToRGB')
        r.color_ramp.elements[0].color = (0.012, 0.012, 0.014, 1)
        r.color_ramp.elements[1].color = (0.055, 0.051, 0.049, 1)
        r.color_ramp.elements[1].position = 0.6
        t.links.new(g.outputs['Position'], w.inputs['Vector'])
        t.links.new(w.outputs['Distance'], r.inputs['Fac'])
        t.links.new(r.outputs['Color'], b.inputs['Base Color'])

    o = nett('rygg', p, f, mat('netting', (0.05, 0.05, 0.05), 0.8, noder=netting), 2.5)
    s = o.modifiers.new('tykk', 'SOLIDIFY')
    s.thickness = 0.012
    o.matrix_world = M
    ramme = [rygg(2 * i / nx - 1, 0) for i in range(nx + 1)] + [rygg(1, j / nz) for j in range(1, nz + 1)]
    ramme += [rygg(1 - 2 * i / nx, 1) for i in range(1, nx + 1)] + [rygg(-1, 1 - j / nz) for j in range(1, nz + 1)]
    for a, b in zip(ramme[::2], (ramme[2:] + ramme[:1])[::2]):
        o = stang(a, b, 0.016, S['svart'], 8, 1.3)
        o.matrix_world = M @ o.matrix_world
    for v in (-1, 1):
        for a, b in (((v * 0.25, 0.02, 0.44), (v * 0.30, 0.0, 0.64)),):
            o = stang(a, b, 0.018, S['svart'], 8)
            o.matrix_world = M @ o.matrix_world
        o = boks((v * 0.30, 0.03, 0.655), (0.08, 0.25, 0.028), S['svart'], 1.0, kant=0.01)
        o.matrix_world = M @ o.matrix_world


def printer(S, c):
    x, y, z = c
    b, d, h, t = 0.40, 0.36, 0.38, 0.035
    for v in (-1, 1):
        boks((x + v * (b - t) / 2, y, z + h / 2), (t, d, h), S['svart'], 1.6, kant=0.004)
    boks((x, y, z + 0.045), (b, d, 0.09), S['svart'], 1.6, kant=0.004)
    boks((x, y, z + h - 0.025), (b, d, 0.05), S['svart'], 1.6, kant=0.004)
    boks((x, y + d / 2 - 0.01, z + h / 2), (b, 0.02, h), S['bak'], 1.0)
    boks((x, y - 0.13, z + h - 0.056), (0.16, 0.03, 0.008), S['kald'], 1.0)
    boks((x, y - 0.02, z + 0.135), (0.25, 0.25, 0.012), S['gra'], 2.0)
    boks((x, y - 0.155, z + 0.112), (0.24, 0.006, 0.008), mat('blalys', (0.15, 0.55, 1.0), glod=9), 1.0)
    stang((x - 0.16, y, z + 0.25), (x + 0.16, y, z + 0.25), 0.006, S['gra'], 8)
    boks((x + 0.02, y - 0.02, z + 0.235), (0.05, 0.05, 0.075), S['gra'], 2.0, kant=0.004)
    hus((x + 0.02, y - 0.02, z + 0.142), (0.085, 0.06, 0.03), S['hvit'], 0.2, pipe=False)
    boks((x, y, z + h + 0.012), (b, 0.24, 0.024), S['svart'], 1.4)
    for i, f in enumerate(['f_bla', 'f_or', 'f_rod', 'f_gra']):
        sx = x - 0.185 + i * 0.094
        for u in (0, 0.072):
            dreid((sx + u, y, z + h + 0.115), [(0.092, 0), (0.092, 0.008)], S['svart'], 26, 1.4, 'x')
        # wound filament: a ridge per turn
        pr = []
        for j in range(15):
            pr += [(0.076, 0.008 + j * 0.0043), (0.081, 0.0101 + j * 0.0043)]
        dreid((sx, y, z + h + 0.115), pr, S[f], 26, 2.0, 'x')


def studio(skjermbilder):
    S = stoff()
    BLADER.clear()
    BLADER.update(blad=[], blad2=[])
    # shell
    x0, x1, y0 = VENSTRE, 3.0, -4.2
    boks(((x0 + x1) / 2, (y0 + VEGG) / 2, GULV - 0.02), (x1 - x0, VEGG - y0, 0.04), S['teppe'], 0.35, uten=('-z', '-x', '+x', '-y', '+y'))
    boks(((x0 + x1) / 2, (y0 + VEGG) / 2, TAK + 0.02), (x1 - x0, VEGG - y0, 0.04), S['vegg'], 0.25, uten=('+z', '-x', '+x', '-y', '+y'))
    boks((x1 + 0.02, (y0 + VEGG) / 2, 0.25), (0.04, VEGG - y0, TAK - GULV), S['vegg'], 0.3, uten=('+x', '-y', '+y', '-z', '+z'))
    boks(((x0 + x1) / 2, y0 - 0.02, 0.25), (x1 - x0, 0.04, TAK - GULV), S['vegg'], 0.4, uten=('-y', '-x', '+x', '-z', '+z'))
    # back wall: plaster on the left, slats with light behind on the right
    s0 = -0.98
    boks(((x0 + s0) / 2, VEGG, 0.25), (s0 - x0, 0.06, TAK - GULV), S['vegg'], 0.8, uten=('+y', '-x', '-z', '+z'))
    boks(((s0 + x1) / 2, VEGG + 0.03, 0.25), (x1 - s0, 0.02, TAK - GULV), S['bak'], 0.5, uten=('+y', '-x', '+x', '-z', '+z'))
    n = 62
    for i in range(n):
        x = s0 + 0.03 + i * (x1 - s0) / n
        boks((x, VEGG - 0.005, 0.25), (0.036, 0.034, TAK - GULV), S['spile'], 0.8, uten=('+y', '-z', '+z'))
    # window wall
    w0, w1, v0, v1 = -2.7, 0.25, -0.30, 1.42
    for c, s in (((x0 - 0.05, (y0 + w0) / 2, 0.25), (0.1, w0 - y0, TAK - GULV)), ((x0 - 0.05, (w1 + VEGG) / 2, 0.25), (0.1, VEGG - w1, TAK - GULV)),
                 ((x0 - 0.05, (w0 + w1) / 2, (GULV + v0) / 2), (0.1, w1 - w0, v0 - GULV)), ((x0 - 0.05, (w0 + w1) / 2, (v1 + TAK) / 2), (0.1, w1 - w0, TAK - v1))):
        boks(c, s, S['vegg'], 0.7, uten=('-x',))
    boks((x0 + 0.04, (w0 + w1) / 2, v0), (0.20, w1 - w0 + 0.1, 0.04), S['svart'], 0.8)
    for i in range(6):
        y = w0 + (w1 - w0) * i / 5
        boks((x0 - 0.02, y, (v0 + v1) / 2), (0.09, 0.055 if i % 5 else 0.09, v1 - v0), S['svart'], 0.8, uten=('-x',))
    for z in (v0 + 0.03, 0.62, v1 - 0.03):
        boks((x0 - 0.02, (w0 + w1) / 2, z), (0.08, w1 - w0, 0.05), S['svart'], 0.8, uten=('-x',))
    # dusk and snowy spruces outside
    u = 3.0
    o = nett('ute', [(x0 - u, -9.4, -1.6), (x0 - u, 4.2, -1.6), (x0 - u, 4.2, 3.8), (x0 - u, -9.4, 3.8)], [(0, 1, 2, 3)],
             mat('ute', (0, 0, 0), noder=bilde(skjermbilder[2], 1.25)), 0.9)
    l = o.data.uv_layers.new(name='bilde')
    for i, k in enumerate([(0, 0), (1.3, 0), (1.3, 1), (0, 1)]):
        l.data[i].uv = k

    # the desk along the back, and the drawers with the oak top
    boks((-0.20, 0.13, BORD - 0.02), (2.78, 1.06, 0.04), S['bord'], 2.4, kant=0.003, uten=())
    boks((-0.20, -0.36, BORD - 0.065), (2.70, 0.03, 0.05), S['svart'], 0.8)
    for x in (-1.52, 1.1):
        boks((x, -0.34, (GULV + BORD - 0.04) / 2), (0.055, 0.055, BORD - 0.04 - GULV), S['svart'], 0.8)
        boks((x, 0.6, (GULV + BORD - 0.04) / 2), (0.055, 0.055, BORD - 0.04 - GULV), S['svart'], 0.4)
    boks((1.84, 0.41, BORD - 0.02), (1.30, 0.62, 0.04), S['bord'], 2.4, kant=0.003)
    boks((1.84, 0.44, (GULV + BORD - 0.04) / 2), (1.24, 0.54, BORD - 0.04 - GULV), S['gra'], 0.8)
    for i in range(2):
        for j in range(3):
            c = (1.53 + i * 0.62, 0.165, BORD - 0.165 - j * 0.24)
            boks(c, (0.605, 0.012, 0.225), S['gra'], 1.0, kant=0.003)
            boks((c[0], 0.157, c[2] + 0.06), (0.16, 0.006, 0.026), S['svart'], 1.0)
    boks((0.05, -0.22, BORD + 0.0015), (1.05, 0.34, 0.003), S['matte'], 1.6)

    # light: behind the desk, under the riser, along the ceiling
    boks((0.85, VEGG - 0.055, BORD - 0.01), (3.5, 0.02, 0.012), S['led'], 0.3)
    boks((1.0, VEGG - 0.055, TAK - 0.02), (3.9, 0.02, 0.012), S['led'], 0.3)

    skjerm(S, -0.63, -0.085, 0.36, 1, skjermbilder[0])
    skjerm(S, 0.63, -0.085, -0.36, 2, skjermbilder[1])

    # on the desk
    boks((0.0, -0.225, BORD + 0.012), (0.42, 0.135, 0.016), S['svart'], 2.5, kant=0.004)
    for r in range(5):
        for k in range(15):
            boks((-0.193 + k * 0.0276, -0.172 - r * 0.0265, BORD + 0.023), (0.023, 0.022, 0.008), S['stoffsvart'], 1.5, uten=('-z',))
    o = dreid((0, 0, 0), [(0.034, 0), (0.034, 0.012), (0.026, 0.026), (0.001, 0.031)], S['svart'], 18, 2.0)
    o.matrix_world = Matrix.Translation((0.31, -0.22, BORD + 0.003)) @ Matrix.Diagonal((0.85, 1.5, 1, 1))
    dreid((-0.62, -0.27, BORD), [(0.038, 0), (0.04, 0.088), (0.035, 0.088), (0.034, 0.02)], S['svart'], 22, 2.2)
    for i in range(8):
        a, b = (math.pi * (i + k) / 8 - math.pi / 2 for k in (0, 1))
        stang((-0.62 + 0.038 + 0.026 * math.cos(a), -0.27, BORD + 0.045 + 0.027 * math.sin(a)),
              (-0.62 + 0.038 + 0.026 * math.cos(b), -0.27, BORD + 0.045 + 0.027 * math.sin(b)), 0.005, S['svart'], 6, 1.0)
    arbeidslampe(S, (-1.30, -0.16, BORD))
    kopp(S, (-1.13, 0.02, BORD), 0.042, 0.10, 7)
    plante(S, (-1.03, 0.28, BORD), 0.09, 0.13, 90, 0.15)
    boks((-1.36, 0.24, BORD + 0.09), (0.05, 0.2, 0.18), S['hvit'], 1.2)
    boks((-1.30, 0.24, BORD + 0.075), (0.05, 0.2, 0.15), S['gra'], 1.2)

    # riser with the printed models
    rx, ry, rz = 1.28, 0.42, BORD + 0.215
    boks((rx, ry, rz), (0.66, 0.26, 0.018), S['svart'], 1.4)
    for v in (-1, 1):
        boks((rx + v * 0.32, ry, BORD + 0.105), (0.018, 0.24, 0.21), S['svart'], 1.0)
    boks((rx, ry + 0.10, rz - 0.014), (0.6, 0.012, 0.008), S['led'], 0.4)
    z = rz + 0.009
    dreid((rx - 0.21, ry, z), [(0.062, 0), (0.062, 0.016), (0.044, 0.018), (0.030, 0.17), (0.041, 0.172), (0.041, 0.182), (0.024, 0.183), (0.024, 0.215),
                               (0.033, 0.217), (0.004, 0.25), (0.003, 0.275)], S['hvit'], 22, 3.0)
    hus((rx - 0.13, ry - 0.02, z), (0.055, 0.05, 0.026), S['hvit'], 0.2, pipe=False)
    boks((rx + 0.05, ry, z + 0.005), (0.24, 0.17, 0.01), S['hvit'], 2.0)
    hus((rx + 0.05, ry, z + 0.01), (0.19, 0.12, 0.068), S['hvit'], -0.25)
    for j in range(4):
        dreid((rx + 0.245, ry, z + 0.018 + j * 0.026), [(0.040 - j * 0.0085, 0), (0.004, 0.045)], S['hvit'], 12, 2.0)
    dreid((rx + 0.245, ry, z), [(0.008, 0), (0.008, 0.025)], S['hvit'], 8)
    kopp(S, (rx - 0.19, ry - 0.03, BORD), 0.042, 0.10, 8)
    boks((rx + 0.12, ry - 0.03, BORD + 0.015), (0.20, 0.17, 0.03), S['hvit'], 2.0)
    hus((rx + 0.12, ry - 0.03, BORD + 0.03), (0.15, 0.11, 0.055), S['hvit'], 0.25)

    printer(S, (1.86, 0.41, BORD))

    # open shelf to the right
    for x in (2.30, 2.74):
        for y in (0.10, 0.52):
            boks((x, y, 0.02), (0.03, 0.03, 2.28), S['svart'], 0.6)
    for z in (-0.38, 0.12, 0.62, 1.14):
        boks((2.52, 0.31, z), (0.46, 0.45, 0.025), S['svart'], 0.8)
    x = 2.33
    for i in range(9):
        b, h = random.uniform(0.022, 0.045), random.uniform(0.22, 0.31)
        boks((x + b / 2, 0.28, 0.133 + h / 2), (b * 0.93, 0.2, h), S[random.choice(['gra', 'svart', 'hvit', 'gra'])], 1.0)
        x += b
    plante(S, (2.46, 0.18, -0.367), 0.07, 0.11, 50, 0.11)
    plante(S, (2.50, 0.26, 0.633), 0.09, 0.14, 60, 0.13)
    for i in range(6):
        ranke(S, (2.32 + 0.05 * i, 0.08 + random.uniform(-0.04, 0.05), 1.42 - 0.08 * (i % 3)), random.uniform(0.5, 1.15))
    # and hanging over the screens
    for i in range(20):
        x = -1.06 + i * 0.048
        ranke(S, (x, 0.42 + random.uniform(-0.12, 0.10), TAK - 0.02), random.uniform(0.35, 1.02) * (1.15 if 4 < i < 17 else 0.75))
    for i in range(5):
        ranke(S, (-1.45, -0.62 + i * 0.09, 1.35), random.uniform(0.6, 1.2))

    stol(S, (0.80, -0.70, GULV), 0.42)
    # low boxes under the desk
    boks((-1.15, 0.38, GULV + 0.14), (0.62, 0.34, 0.28), S['hvit'], 0.7)
    plante(S, (-1.05, 0.36, GULV + 0.28), 0.075, 0.1, 36, 0.1)

    # the table in front, seen when the camera is furthest back
    boks((1.30, -1.62, BORD - 0.025), (1.75, 1.0, 0.05), S['bord'], 1.8, kant=0.004)
    for x in (0.55, 2.05):
        for y in (-2.02, -1.22):
            boks((x, y, (GULV + BORD - 0.05) / 2), (0.06, 0.06, BORD - 0.05 - GULV), S['svart'], 0.6)
    boks((1.42, -1.52, BORD + 0.002), (0.92, 0.62, 0.004), S['matte'], 1.8)
    for i in range(16):
        boks((0.98 + i * 0.0587, -1.52, BORD + 0.0045), (0.0022, 0.6, 0.0008), S['strek'], 0.6, uten=('-z', '-x', '+x', '-y', '+y'))
    for i in range(11):
        boks((1.42, -1.81 + i * 0.0587, BORD + 0.0045), (0.9, 0.0022, 0.0008), S['strek'], 0.6, uten=('-z', '-x', '+x', '-y', '+y'))
    boks((0.82, -1.42, BORD + 0.004), (0.42, 0.297, 0.002), S['papir'], 2.0, (0, 0, -0.22))
    for a, b in (((0.70, -1.45), (0.80, -1.36)), ((0.80, -1.36), (0.95, -1.41)), ((0.95, -1.41), (0.86, -1.49)), ((0.86, -1.49), (0.70, -1.45)), ((0.80, -1.36), (0.86, -1.49))):
        stang((*a, BORD + 0.006), (*b, BORD + 0.006), 0.0016, S['blekk'], 4, 0.8)
    stang((1.12, -1.44, BORD + 0.010), (1.33, -1.50, BORD + 0.010), 0.0055, S['blyant'], 8, 2.0)
    hus((1.52, -1.36, BORD + 0.005), (0.17, 0.12, 0.075), S['hvit'], -0.45)
    kopp(S, (1.86, -1.40, BORD), 0.045, 0.11, 7)
    plante(S, (-1.22, -1.35, GULV + 0.42), 0.15, 0.24, 110, 0.20)
    boks((-1.22, -1.35, GULV + 0.21), (0.42, 0.42, 0.42), S['bord'], 0.8)

    # behind the visitor, seen as the camera comes in and turns: sofa, shelves, prints, a floor lamp
    sofa = mat('sofa', (0.11, 0.15, 0.17), 0.95)
    boks((0.15, y0 + 0.52, GULV + 0.25), (2.0, 0.86, 0.26), sofa, 1.0, kant=0.04)
    boks((0.15, y0 + 0.18, GULV + 0.56), (2.0, 0.22, 0.52), sofa, 1.0, kant=0.06)
    for v in (-1, 1):
        boks((0.15 + v * 0.93, y0 + 0.50, GULV + 0.42), (0.18, 0.84, 0.36), sofa, 1.0, kant=0.05)
        boks((0.15 + v * 0.42, y0 + 0.60, GULV + 0.42), (0.80, 0.68, 0.14), sofa, 1.0, kant=0.045)
    boks((-0.42, y0 + 0.36, GULV + 0.62), (0.42, 0.14, 0.40), mat('pute', (0.62, 0.24, 0.07), 0.9), 1.2, (0.25, 0, 0.12), kant=0.05)
    boks((0.72, y0 + 0.36, GULV + 0.61), (0.40, 0.13, 0.38), mat('pute2', (0.55, 0.50, 0.44), 0.9), 1.2, (0.25, 0, -0.16), kant=0.05)
    boks((0.1, y0 + 1.75, GULV + 0.006), (2.5, 1.5, 0.012), mat('rye', (0.36, 0.31, 0.27), 1.0), 0.5)
    for z in (0.10, 0.50, 0.90):
        boks((1.35, y0 + 0.14, z), (1.7, 0.26, 0.03), S['bord'], 1.0)
        boks((1.35, y0 + 0.03, z - 0.02), (1.6, 0.012, 0.010), S['led'], 0.3)
        x = 0.55
        while x < 2.05:
            b, h = random.uniform(0.028, 0.06), random.uniform(0.19, 0.30)
            if random.random() < 0.72:
                boks((x + b / 2, y0 + 0.14, z + 0.015 + h / 2), (b * 0.9, 0.2, h), S[random.choice(['gra', 'svart', 'hvit', 'f_or', 'f_bla'])], 0.9)
            x += b
    plante(S, (2.10, y0 + 0.15, 0.515), 0.07, 0.11, 40, 0.12)
    hus((0.62, y0 + 0.16, 0.915), (0.2, 0.14, 0.09), S['hvit'], 3.0, 1.6)
    # two framed prints: a house plan and a sun over a hill
    for x, k in ((-0.98, 0), (-0.32, 1)):
        boks((x, y0 + 0.02, 0.42), (0.52, 0.035, 0.70), S['svart'], 1.2, kant=0.003)
        boks((x, y0 + 0.041, 0.42), (0.47, 0.006, 0.65), S['papir'], 1.6)
        if k:
            dreid((x, y0 + 0.044, 0.50), [(0.13, 0), (0.13, 0.002)], S['f_or'], 32, 2.0, 'y')
            boks((x, y0 + 0.049, 0.22), (0.47, 0.004, 0.24), S['f_bla'], 1.6)
        else:
            for a, b in (((-0.16, 0.20), (0.16, 0.20)), ((0.16, 0.20), (0.16, 0.45)), ((0.16, 0.45), (0, 0.62)), ((0, 0.62), (-0.16, 0.45)),
                         ((-0.16, 0.45), (-0.16, 0.20)), ((-0.16, 0.45), (0.16, 0.45)), ((-0.04, 0.20), (-0.04, 0.34)), ((-0.04, 0.34), (0.05, 0.34)), ((0.05, 0.34), (0.05, 0.20))):
                stang((x + a[0], y0 + 0.048, a[1]), (x + b[0], y0 + 0.048, b[1]), 0.004, S['blekk'], 4, 1.0)
    lx, ly = -1.28, y0 + 0.62
    dreid((lx, ly, GULV), [(0.14, 0), (0.14, 0.02), (0.012, 0.022), (0.012, 1.42)], S['svart'], 20, 0.8)
    dreid((lx, ly, GULV + 1.36), [(0.19, 0), (0.13, 0.26)], mat('skjermlampe', (1.0, 0.70, 0.42), glod=5.0), 28, 1.0)
    for z, e in ((GULV + 1.25, 5), (GULV + 1.72, 5)):
        l = D.lights.new('gulvlampe', 'POINT')
        l.energy = e
        l.color = (1, 0.70, 0.42)
        l.shadow_soft_size = 0.1
        o = D.objects.new('gulvlampe', l)
        o.location = (lx, ly, z)
        C.scene.collection.objects.link(o)
    lover_ferdig(S)

    # invisible lamps
    for navn, sted, vri, st, energi, farge in (
        ('vindu', (x0 + 0.02, -1.2, 0.56), (0, -math.pi / 2, 0), (1.7, 2.9), 34, (0.50, 0.68, 1.0)),
        ('veggopp', (0.9, VEGG - 0.09, BORD + 0.03), (math.pi - 0.22, 0, 0), (3.4, 0.05), 30, (1.0, 0.52, 0.20)),
        ('veggned', (0.9, VEGG - 0.10, TAK - 0.05), (0.25, 0, 0), (3.4, 0.05), 14, (1.0, 0.55, 0.24)),
        ('hylle', (1.32, VEGG - 0.16, BORD + 0.20), (0.5, 0, 0), (0.6, 0.03), 2.6, (1.0, 0.55, 0.24)),
        ('fyll', (0.4, -1.7, TAK - 0.03), (0, 0, 0), (2.2, 1.6), 30, (1.0, 0.80, 0.60)),
    ):
        l = D.lights.new(navn, 'AREA')
        l.shape = 'RECTANGLE'
        l.size, l.size_y = st
        l.energy = energi
        l.color = farge
        o = D.objects.new(navn, l)
        o.location = sted
        o.rotation_euler = vri
        C.scene.collection.objects.link(o)
    w = D.worlds.new('verden')
    C.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.05, 0.05, 0.07, 1)
    return S


def kamera(sted, mot, linse=1.0, aspekt=(1440, 900)):
    k = D.cameras.new('k')
    k.sensor_fit = 'AUTO'
    k.angle = linse
    o = D.objects.new('k', k)
    o.location = sted
    o.rotation_euler = (Vector(mot) - Vector(sted)).to_track_quat('-Z', 'Y').to_euler()
    C.scene.collection.objects.link(o)
    C.scene.camera = o
    C.scene.render.resolution_x, C.scene.render.resolution_y = aspekt


def cycles(prover):
    s = C.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = prover
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 6
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = 0.55
