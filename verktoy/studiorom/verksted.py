"""
The room on Print's side of the rift: a bright workshop with 3D printers, a
tool wall and shelves of filament. Same measures as rom.py: the origin is the
middle of the screen on the bench, which is the Print page itself.
"""
import math
import random

from rom import BORD, C, D, GULV, boks, dreid, hus, kopp, mat, plante, stang, nett, stoff, tre, BLADER, bilde, lover_ferdig

VEGG = 0.62
TAK = 1.62


def spole(S, c, farge, r=0.10, akse='y', b=0.07, fin=True):
    x, y, z = c
    d = {'y': (0, 1, 0), 'x': (1, 0, 0)}[akse]
    for u in (0, b - 0.006):
        dreid((x + d[0] * u, y + d[1] * u, z), [(r, 0), (r, 0.006)], S['svart'], 28 if fin else 18, 1.2, akse)
    if not fin:
        dreid(c, [(r * 0.86, 0.007), (r * 0.86, b - 0.007)], farge, 18, 1.2, akse)
        return
    pr = []
    n = 9
    for j in range(n):
        pr += [(r * 0.84, 0.007 + j * (b - 0.014) / n), (r * 0.88, 0.007 + (j + 0.5) * (b - 0.014) / n)]
    dreid(c, pr, farge, 28, 1.6, akse)


def printer(S, c, farge, ting):
    """An open printer: portal frame, plate and a half finished print."""
    x, y, z = c
    boks((x, y, z + 0.035), (0.40, 0.36, 0.07), S['ramme'], 1.4, kant=0.006)
    boks((x, y, z + 0.088), (0.27, 0.27, 0.012), S['svart'], 1.6)
    for v in (-1, 1):
        boks((x + v * 0.185, y + 0.05, z + 0.25), (0.03, 0.05, 0.40), S['ramme'], 1.2, kant=0.004)
    boks((x, y + 0.05, z + 0.445), (0.40, 0.05, 0.035), S['ramme'], 1.2, kant=0.004)
    boks((x, y + 0.04, z + 0.275), (0.34, 0.025, 0.028), S['svart'], 1.2)
    boks((x + 0.03, y + 0.005, z + 0.265), (0.055, 0.055, 0.075), S['lilla'], 1.8, kant=0.005)
    dreid((x + 0.03, y + 0.005, z + 0.232), [(0.004, -0.014), (0.012, 0)], S['messing'], 10)
    boks((x + 0.13, y - 0.183, z + 0.036), (0.09, 0.006, 0.045), mat('panel', (0.35, 0.75, 1.0), glod=2.5), 1.2)
    spole(S, (x - 0.035, y + 0.06, z + 0.565), farge, 0.095, 'x')
    ting((x + 0.01, y, z + 0.094), farge)


def vase(c, farge, h=0.16, r=0.05, vri=0.9, tenner=14, n=84):
    """A twisted, fluted vase, the kind that is only made by printing."""
    p, f = [], []
    m = 16
    for j in range(m + 1):
        t = j / m
        rr = r * (0.72 + 0.55 * math.sin(math.pi * (0.12 + 0.72 * t)))
        for i in range(n):
            a = 2 * math.pi * i / n
            q = rr * (1 + 0.07 * math.sin(tenner * a))
            p.append((c[0] + q * math.cos(a + vri * t), c[1] + q * math.sin(a + vri * t), c[2] + h * t))
    for j in range(m):
        for i in range(n):
            k = (i + 1) % n
            f.append((j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i))
    o = nett('vase', p, f, farge, 1.6)
    for q in o.data.polygons:
        q.use_smooth = True


def knute(c, farge, r=0.055, tykk=0.016):
    """A printed trefoil knot."""
    from mathutils import Vector

    n, m = 72, 10
    sti = []
    for i in range(n):
        a = 2 * math.pi * i / n
        sti.append(Vector((math.sin(a) + 2 * math.sin(2 * a), -math.sin(3 * a) * 0.9, math.cos(a) - 2 * math.cos(2 * a))) * r / 2.6)
    p, f = [], []
    for i in range(n):
        d = (sti[(i + 1) % n] - sti[i - 1]).normalized()
        u = d.cross(Vector((0.2, 1, 0.1))).normalized()
        v = d.cross(u)
        for k in range(m):
            b = 2 * math.pi * k / m
            q = sti[i] + u * tykk * math.cos(b) + v * tykk * math.sin(b)
            p.append((c[0] + q.x, c[1] + q.y, c[2] + q.z + r * 1.25))
    for i in range(n):
        for k in range(m):
            f.append((i * m + k, i * m + (k + 1) % m, ((i + 1) % n) * m + (k + 1) % m, ((i + 1) % n) * m + k))
    o = nett('knute', p, f, farge, 1.6)
    for q in o.data.polygons:
        q.use_smooth = True


def verktoy(S, x, z, slag):
    y = VEGG - 0.055
    if slag == 0:  # hammer
        stang((x, y, z), (x, y, z - 0.25), 0.012, S['tre'], 10, 1.2)
        boks((x + 0.01, y, z + 0.01), (0.12, 0.028, 0.032), S['stal'], 1.4, kant=0.004)
    elif slag == 1:  # screwdriver
        stang((x, y, z), (x, y, z - 0.10), 0.015, S['oransje'], 10, 1.2)
        stang((x, y, z - 0.10), (x, y, z - 0.22), 0.0045, S['stal'], 8, 1.0)
    elif slag == 2:  # spanner
        stang((x, y, z), (x, y, z - 0.20), 0.009, S['stal'], 8, 1.2)
        for u in (0.01, -0.21):
            dreid((x, y - 0.006, z + u), [(0.024, 0), (0.024, 0.012)], S['stal'], 6, 1.2, 'y')
    elif slag == 3:  # pliers
        for v in (-1, 1):
            stang((x, y, z - 0.07), (x + v * 0.028, y, z - 0.22), 0.009, S['lilla'], 8, 1.2)
            stang((x, y, z - 0.07), (x + v * 0.008, y, z), 0.008, S['stal'], 8, 1.0)
    else:  # steel ruler
        boks((x, y, z - 0.12), (0.032, 0.004, 0.30), S['stal'], 1.4)


def storprinter(S, x, y, z, farge, ting):
    """A closed printer against the left wall: open towards the room, with light on inside."""
    d, b, h, t = 0.46, 0.50, 0.56, 0.03
    for v in (-1, 1):
        boks((x, y + v * (b - t) / 2, z + h / 2), (d, t, h), S['ramme'], 1.4, kant=0.004)
    boks((x, y, z + 0.05), (d, b, 0.10), S['ramme'], 1.4, kant=0.004)
    boks((x, y, z + h - 0.03), (d, b, 0.06), S['ramme'], 1.4, kant=0.004)
    boks((x - d / 2 + 0.01, y, z + h / 2), (0.02, b, h), S['bak'], 1.0)
    boks((x + 0.16, y, z + h - 0.064), (0.02, 0.34, 0.008), S['ror'], 0.8)
    boks((x + d / 2 + 0.003, y - 0.13, z + 0.052), (0.006, 0.13, 0.055), mat('panel', (0.35, 0.75, 1.0), glod=2.5), 1.2)
    boks((x, y, z + 0.135), (0.32, 0.34, 0.014), S['svart'], 1.4)
    stang((x, y - 0.22, z + 0.38), (x, y + 0.22, z + 0.38), 0.008, S['stal'], 8)
    boks((x + 0.02, y + 0.03, z + 0.365), (0.06, 0.06, 0.08), S['lilla'], 1.6, kant=0.005)
    ting((x + 0.01, y, z + 0.142), farge)
    spole(S, (x - 0.06, y - 0.09, z + h + 0.105), farge, 0.105, 'y')
    spole(S, (x - 0.06, y + 0.07, z + h + 0.105), S['krem'], 0.105, 'y')


def eske(S, c, s, tape='y'):
    """A taped cardboard box ready to be sent."""
    x, y, z = c
    boks((x, y, z + s[2] / 2), s, S['papp'], 1.0, kant=0.004)
    if tape == 'y':
        boks((x, y, z + s[2] / 2), (0.05, s[1] + 0.003, s[2] + 0.003), S['tape'], 0.9)
    else:
        boks((x, y, z + s[2] / 2), (s[0] + 0.003, 0.05, s[2] + 0.003), S['tape'], 0.9)


def pakkevegg(S, skog):
    """The left wall, which the camera sweeps past on its way in from Studio: window, printers, orders to send."""
    v = -2.5
    # window to the same winter day as in the studio, so it feels like the same house
    y0, y1, z0, z1 = -2.35, -0.75, 0.42, 1.36
    o = nett('ute', [(v + 0.004, y0, z0), (v + 0.004, y1, z0), (v + 0.004, y1, z1), (v + 0.004, y0, z1)], [(0, 1, 2, 3)],
             mat('ute', (0, 0, 0), noder=bilde(skog, 1.6)), 1.1)
    l = o.data.uv_layers.new(name='bilde')
    for i, k in enumerate([(0.1, 0.12), (0.62, 0.12), (0.62, 0.75), (0.1, 0.75)]):
        l.data[i].uv = k
    for i in range(4):
        y = y0 + (y1 - y0) * i / 3
        boks((v + 0.03, y, (z0 + z1) / 2), (0.06, 0.06 if i % 3 == 0 else 0.035, z1 - z0 + 0.06), S['ramme'], 0.9)
    for z in (z0, z1):
        boks((v + 0.03, (y0 + y1) / 2, z), (0.06, y1 - y0 + 0.06, 0.06), S['ramme'], 0.9)
    boks((v + 0.09, (y0 + y1) / 2, z0 - 0.04), (0.18, y1 - y0 + 0.12, 0.03), S['tre'], 1.0)
    # low bench along the wall
    b0, b1 = -2.55, -0.45
    boks((v + 0.31, (b0 + b1) / 2, BORD - 0.025), (0.60, b1 - b0, 0.05), S['tre'], 1.6, kant=0.004)
    for y in (b0 + 0.05, (b0 + b1) / 2, b1 - 0.05):
        for x in (v + 0.06, v + 0.56):
            boks((x, y, (GULV + BORD - 0.05) / 2), (0.05, 0.05, BORD - 0.05 - GULV), S['ramme'], 0.6)
    boks((v + 0.31, (b0 + b1) / 2, GULV + 0.16), (0.54, b1 - b0 - 0.05, 0.03), S['tre'], 0.8)
    for i, (y, b, h) in enumerate([(-2.30, 0.34, 0.26), (-1.92, 0.30, 0.20), (-1.30, 0.36, 0.28), (-0.90, 0.34, 0.22)]):
        eske(S, (v + 0.32, y, GULV + 0.175), (0.40, b, h), 'xy'[i % 2])
    storprinter(S, v + 0.30, -1.98, BORD, S['oransje'], lambda c, f: vase(c, f, 0.19, 0.075, 1.1))
    storprinter(S, v + 0.30, -1.38, BORD, S['bla'], lambda c, f: knute((c[0], c[1], c[2] - 0.004), f, 0.085, 0.025))
    vase((v + 0.36, -0.98, BORD), S['lilla'], 0.27, 0.085, 1.3)
    vase((v + 0.22, -0.80, BORD), S['krem'], 0.20, 0.065, -0.9)
    vase((v + 0.40, -0.68, BORD), S['oransje'], 0.15, 0.055, 0.7)
    # shelf with finished things, between the window and the bench by the tool wall
    for z in (0.40, 0.80):
        boks((v + 0.12, -0.08, z), (0.24, 0.96, 0.025), S['tre'], 1.2)
    for y, z, f, h in ((-0.46, 0.4125, 'lyslilla', 0.22), (-0.02, 0.4125, 'bla', 0.17), (0.28, 0.8125, 'lilla', 0.24), (-0.36, 0.8125, 'krem', 0.18)):
        vase((v + 0.12, y, z), S[f], h, h * 0.34, 1.0 if h > 0.2 else -1.0)
    knute((v + 0.12, -0.24, 0.4125), S['oransje'], 0.07, 0.02)
    knute((v + 0.12, -0.08, 0.8125), S['bla'], 0.075, 0.022)
    hus((v + 0.12, 0.24, 0.4125), (0.16, 0.13, 0.08), S['krem'], 0.3)
    # orders to be sent, stacked in the gap beside the long bench
    eske(S, (v + 0.17, -0.10, GULV), (0.29, 0.42, 0.36), 'x')
    eske(S, (v + 0.16, -0.12, GULV + 0.36), (0.26, 0.34, 0.24), 'x')
    eske(S, (v + 0.15, -0.08, GULV + 0.60), (0.22, 0.24, 0.16), 'x')


def verksted(skog):
    random.seed(3)
    S = stoff()
    BLADER.clear()
    BLADER.update(blad=[], blad2=[])
    S.update(
        lys=mat('lysvegg', (0.80, 0.80, 0.80), 0.9),
        plate=mat('verktoyplate', (0.62, 0.60, 0.66), 0.8),
        tre=mat('bjork', (0.6, 0.45, 0.3), 0.5, noder=tre((0.56, 0.40, 0.24), (0.72, 0.55, 0.36), 0)),
        gulv=mat('betong', (0.42, 0.42, 0.44), 0.7),
        ramme=mat('ramme', (0.12, 0.12, 0.14), 0.4),
        stal=mat('stal', (0.50, 0.51, 0.54), 0.35, 0.3),
        messing=mat('messing', (0.75, 0.52, 0.18), 0.35),
        lilla=mat('p_lilla', (0.26, 0.05, 0.75), 0.4),
        lyslilla=mat('p_lyslilla', (0.50, 0.33, 0.88), 0.45),
        bla=mat('p_bla', (0.03, 0.30, 0.62), 0.4),
        oransje=mat('p_oransje', (0.85, 0.24, 0.03), 0.4),
        krem=mat('p_krem', (0.80, 0.75, 0.66), 0.6),
        papp=mat('papp', (0.50, 0.33, 0.18), 0.85),
        tape=mat('tape', (0.62, 0.50, 0.34), 0.35),
        ror=mat('ror', (0.96, 0.97, 1.0), glod=9.0),
    )
    x0, x1, y0 = -2.5, 2.5, -3.2
    dyp = VEGG - y0
    my = (VEGG + y0) / 2
    hoy = TAK - GULV
    boks((0, my, GULV - 0.02), (x1 - x0, dyp, 0.04), S['gulv'], 0.4, uten=('-z', '-x', '+x', '-y', '+y'))
    boks((0, my, TAK + 0.02), (x1 - x0, dyp, 0.04), S['lys'], 0.3, uten=('+z', '-x', '+x', '-y', '+y'))
    for v in (-1, 1):
        boks((v * 2.52, my, 0.25), (0.04, dyp, hoy), S['lys'], 0.5, uten=('-y', '+y', '-z', '+z'))
    boks((0, VEGG + 0.02, 0.25), (x1 - x0, 0.04, hoy), S['lys'], 0.8, uten=('+y', '-x', '+x', '-z', '+z'))
    boks((0, y0 - 0.02, 0.25), (x1 - x0, 0.04, hoy), S['lys'], 0.6, uten=('-y', '-x', '+x', '-z', '+z'))
    # ceiling lamps
    for x in (-1.0, 0.75):
        boks((x, -1.0, TAK - 0.05), (0.10, 2.4, 0.03), S['ror'], 0.3)
        boks((x, -1.0, TAK - 0.03), (0.16, 2.46, 0.03), S['ramme'], 0.4)

    # the tool wall
    boks((0, VEGG - 0.012, 0.68), (3.1, 0.024, 0.98), S['plate'], 1.0, kant=0.003)
    for i in range(38):
        for j in range(11):
            boks((-1.48 + i * 0.08, VEGG - 0.0247, 0.26 + j * 0.084), (0.012, 0.001, 0.012), S['bak'], 0.4, uten=('+y', '-x', '+x', '-z', '+z'))
    x = -1.42
    for i, slag in enumerate([0, 1, 1, 1, 2, 2, 3, 4]):
        verktoy(S, x, 1.02 - 0.012 * (i % 3), slag)
        x += 0.13 if slag in (0, 3) else 0.095
    x = 0.62
    for i, slag in enumerate([2, 2, 2, 3, 0, 1, 1, 4]):
        verktoy(S, x, 1.02 - 0.012 * (i % 2), slag)
        x += 0.13 if slag in (0, 3) else 0.095
    # a rail of filament over the screen
    stang((-0.50, VEGG - 0.09, 0.80), (0.50, VEGG - 0.09, 0.80), 0.010, S['stal'], 10)
    for i, f in enumerate(['lilla', 'lyslilla', 'bla', 'krem', 'oransje', 'f_rod', 'f_gra', 'lilla', 'krem']):
        spole(S, (-0.485 + i * 0.105, VEGG - 0.09, 0.74), S[f], 0.105, 'x', 0.075)
    for z, xa, xb in ((0.48, -1.48, -0.62), (0.48, 0.62, 1.48)):
        boks(((xa + xb) / 2, VEGG - 0.10, z), (xb - xa, 0.18, 0.022), S['tre'], 1.4)
        x = xa + 0.06
        while x < xb - 0.08:
            b = random.uniform(0.09, 0.14)
            boks((x + b / 2, VEGG - 0.10, z + 0.011 + 0.045), (b * 0.92, 0.15, 0.09), S[random.choice(['bla', 'lilla', 'lyslilla', 'hvit', 'bla'])], 1.4, kant=0.004)
            x += b

    # the bench
    boks((0, 0.15, BORD - 0.025), (4.4, 0.92, 0.05), S['tre'], 2.2, kant=0.004)
    boks((0, -0.24, BORD - 0.09), (4.3, 0.03, 0.08), S['ramme'], 0.7)
    for x in (-2.1, -0.75, 0.75, 2.1):
        for y in (-0.24, 0.5):
            boks((x, y, (GULV + BORD - 0.05) / 2), (0.06, 0.06, BORD - 0.05 - GULV), S['ramme'], 0.6)
    boks((0, 0.15, GULV + 0.22), (4.2, 0.7, 0.03), S['tre'], 0.8)
    for i in range(7):
        boks((-1.75 + i * 0.58, 0.12, GULV + 0.375), (0.46, 0.52, 0.28), S[['krem', 'bla', 'gra', 'lyslilla', 'krem', 'gra', 'bla'][i]], 0.8, kant=0.01)
    printer(S, (-0.86, 0.20, BORD), S['lilla'], lambda c, f: vase((c[0], c[1], c[2]), f, 0.13, 0.055))
    printer(S, (-1.42, 0.20, BORD), S['oransje'], lambda c, f: hus(c, (0.13, 0.10, 0.06), f, 0.4))
    printer(S, (0.86, 0.20, BORD), S['bla'], lambda c, f: knute((c[0], c[1], c[2] - 0.012), f, 0.05, 0.015))
    printer(S, (1.42, 0.20, BORD), S['krem'], lambda c, f: vase(c, f, 0.12, 0.06, -0.8))
    # finished prints and what is in use, in front
    vase((-0.50, 0.10, BORD), S['krem'], 0.20, 0.06)
    knute((0.52, -0.06, BORD), S['lyslilla'], 0.055)
    boks((-0.50, -0.20, BORD + 0.004), (0.24, 0.16, 0.008), S['matte'], 1.4)
    hus((-0.50, -0.19, BORD + 0.008), (0.10, 0.075, 0.045), S['lyslilla'], 0.35)
    for i in range(4):
        h = 0.05 + i * 0.03
        boks((0.70 + i * 0.045, -0.14, BORD + h / 2), (0.044, 0.12, h), S['bla'], 1.6, kant=0.003)
    boks((0, -0.20, BORD + 0.010), (0.40, 0.125, 0.016), S['hvit'], 1.6, kant=0.004)
    for r in range(4):
        for k in range(14):
            boks((-0.178 + k * 0.0274, -0.158 - r * 0.028, BORD + 0.021), (0.023, 0.023, 0.007), S['krem'], 1.0, uten=('-z',))
    kopp(S, (-0.30, 0.16, BORD), 0.042, 0.10, 7)
    plante(S, (0.40, 0.34, BORD), 0.07, 0.11, 46, 0.12)

    pakkevegg(S, skog)

    # behind the visitor: what is seen back through the rift, and round the edges
    for x in (-1.3, 0.0, 1.3):
        for v in (-1, 1):
            boks((x + v * 0.60, y0 + 0.2, 0.05), (0.035, 0.36, 2.3), S['ramme'], 0.6)
        for z in (-0.75, -0.30, 0.15, 0.60, 1.05):
            boks((x, y0 + 0.2, z), (1.2, 0.36, 0.025), S['tre'], 0.8)
            if z in (0.15, 1.05, -0.75):
                for i in range(10):
                    if random.random() < 0.85:
                        spole(S, (x - 0.545 + i * 0.108, y0 + 0.24, z + 0.115), S[random.choice(['lilla', 'lyslilla', 'bla', 'oransje', 'krem', 'f_rod', 'f_gra'])], 0.10, 'x', 0.08, fin=False)
            else:
                for i in range(3):
                    boks((x - 0.38 + i * 0.38, y0 + 0.2, z + 0.115), (0.33, 0.3, 0.20), S[random.choice(['krem', 'bla', 'lyslilla', 'gra', 'lilla'])], 0.8, kant=0.008)
    lover_ferdig(S)

    for navn, sted, vri, st, energi, farge in (
        ('tak1', (-1.0, -1.0, TAK - 0.08), (0, 0, 0), (0.2, 2.4), 24, (0.95, 0.97, 1.0)),
        ('tak2', (0.75, -1.0, TAK - 0.08), (0, 0, 0), (0.2, 2.4), 24, (0.95, 0.97, 1.0)),
        ('dag', (0.0, -2.4, 0.9), (1.25, 0, 0), (2.6, 1.0), 22, (1.0, 0.96, 0.90)),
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
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.10, 0.10, 0.12, 1)
