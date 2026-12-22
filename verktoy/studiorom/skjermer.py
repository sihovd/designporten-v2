"""The pictures in the room: a house model and a small city on the side screens, the forest outside."""
import math
import random
import sys

import bpy
from mathutils import Matrix

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import rom as R


def sol():
    l = bpy.data.lights.new('sol', 'SUN')
    l.energy = 3.2
    l.angle = 0.1
    o = bpy.data.objects.new('sol', l)
    o.rotation_euler = (0.75, 0.15, -0.6)
    bpy.context.scene.collection.objects.link(o)
    w = bpy.data.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.16, 0.18, 0.21, 1)


def tegn(sti):
    s = bpy.context.scene
    R.cycles(24)
    s.view_settings.exposure = 0
    s.render.film_transparent = True
    s.render.filepath = sti
    bpy.ops.render.render(write_still=True)


def hus(sti):
    R.tom()
    lys = R.mat('lys', (0.62, 0.64, 0.66), 0.8)
    R.hus((0, 0, 0.03), (1.5, 1.0, 0.52), lys, 0)
    R.boks((0, 0, 0), (2.3, 1.7, 0.06), R.mat('sokkel', (0.55, 0.56, 0.57)))
    R.boks((0, 0, -0.05), (4.5, 3.4, 0.04), R.mat('bakke', (0.10, 0.11, 0.12)))
    sol()
    R.kamera((1.9, -3.0, 1.35), (0.0, 0, 0.42), 0.72, (720, 430))
    tegn(sti)


def by(sti):
    R.tom()
    random.seed(4)
    lys = [R.mat('b%d' % i, f, 0.8) for i, f in enumerate([(0.55, 0.55, 0.56), (0.45, 0.42, 0.38), (0.62, 0.60, 0.57)])]
    R.boks((0, 0, -0.03), (5, 5, 0.04), R.mat('bakke', (0.11, 0.12, 0.13)))
    for i in range(-5, 6):
        for j in range(-5, 6):
            r = math.hypot(i, j)
            if (i % 3 == 0) or (j % 4 == 0) or r > 5.4:
                continue
            h = random.uniform(0.1, 0.35) + max(0, 1.0 - r * 0.24) * random.uniform(0.3, 1.2)
            R.boks((i * 0.42, j * 0.42, h / 2), (0.30, 0.30, h), random.choice(lys))
    sol()
    R.kamera((3.4, -4.4, 3.2), (0, 0, 0.1), 0.72, (720, 430))
    tegn(sti)


def skog(sti):
    """Snowy spruces at dusk, out of focus."""
    from PIL import Image, ImageDraw, ImageFilter

    random.seed(11)
    b, h = 1024, 512
    m = Image.new('RGB', (b, h))
    t = ImageDraw.Draw(m)
    for y in range(h):
        k = y / h
        t.line((0, y, b, y), fill=(int(86 + 70 * k), int(128 + 56 * k), int(196 + 26 * k)))
    for lag in range(4):
        n = [22, 16, 12, 9][lag]
        for i in range(n):
            x = (i + random.uniform(0.1, 0.9)) * b / n
            topp = random.uniform(0.02, 0.34) * h + (3 - lag) * 22
            fot = h * 1.08
            bredde = (fot - topp) * random.uniform(0.17, 0.23)
            y = topp
            while y < fot:
                k = (y - topp) / (fot - topp)
                r = bredde * k * random.uniform(0.75, 1.15) + 2
                tykk = 3 + 9 * k
                m1 = [90, 74, 58, 44][lag]
                for v in (-1, 1):
                    r2 = r * random.uniform(0.8, 1.1)
                    d = r2 * 0.42
                    t.polygon([(x, y - tykk), (x + v * r2, y + d), (x + v * r2 * 0.7, y + d + tykk * 1.5), (x, y + tykk * 1.7)], fill=(m1, int(m1 * 1.25), int(m1 * 1.6)))
                    s = random.randint(-16, 16) - (3 - lag) * 9
                    t.polygon([(x, y - tykk), (x + v * r2, y + d), (x + v * r2 * 0.62, y + d * 0.9), (x, y + tykk * 0.5)], fill=(186 + s, 206 + s, 232 + s // 2))
                y += 5 + 11 * k
        m = m.filter(ImageFilter.GaussianBlur(1.1))
        t = ImageDraw.Draw(m)
    m.filter(ImageFilter.GaussianBlur(1.6)).save(sti)


if __name__ == '__main__':
    ut = sys.argv[1]
    hus(ut + '/hus.png')
    by(ut + '/by.png')
    skog(ut + '/skog.png')
    from PIL import Image, ImageDraw

    for navn in ('hus', 'by'):
        b = Image.new('RGB', (768, 448), (34, 38, 44))
        t = ImageDraw.Draw(b)
        for x in range(150, 690, 24):
            t.line((x, 34, x, 424), fill=(41, 46, 53))
        for y in range(34, 424, 24):
            t.line((150, y, 690, y), fill=(41, 46, 53))
        m = Image.open(ut + f'/{navn}.png').resize((620, 370))
        b.paste(m, (110, 44), m)
        t.rectangle((0, 0, 768, 12), fill=(196, 200, 206))
        t.rectangle((0, 12, 768, 32), fill=(48, 53, 61))
        for i in range(18):
            t.rectangle((12 + i * 22, 18, 24 + i * 22, 27), fill=(126, 134, 146))
        t.rectangle((0, 32, 132, 430), fill=(27, 30, 35))
        for i in range(15):
            t.rectangle((14 + (i % 3) * 8, 46 + i * 21, 20 + (i % 3) * 8, 52 + i * 21), fill=[(224, 116, 40), (120, 128, 140)][i % 4 > 0])
            t.rectangle((30 + (i % 3) * 8, 47 + i * 21, 74 + (i * 37) % 46, 51 + i * 21), fill=(112, 119, 131))
        t.rectangle((694, 32, 768, 430), fill=(27, 30, 35))
        for i in range(11):
            t.rectangle((704, 46 + i * 26, 758, 58 + i * 26), fill=(44, 49, 57))
        t.rectangle((0, 430, 768, 448), fill=(20, 24, 32))
        for i in range(9):
            t.rectangle((10 + i * 20, 434, 21 + i * 20, 444), fill=[(60, 140, 220), (224, 130, 50), (150, 158, 170)][i % 3])
        b.save(ut + f'/skjerm-{navn}.png')
