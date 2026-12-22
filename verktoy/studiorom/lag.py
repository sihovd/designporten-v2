"""
Bakes one of the two rooms (studio: rom.py, verksted: verksted.py) to the two
files the rift loads:

  python lag.py <studio|verksted> <scratch folder> <out folder> [atlas size] [samples]

  <room>.bin   gzip: header, positions (int16, mm/4), atlas places (uint16), group per point (uint8), triangles (uint16/32)
  <room>.webp  the atlas: every visible surface with its light, already in display colours

Needs `pip install bpy pillow`. See README.md.
"""
import array
import gzip
import random
import struct
import sys
import time

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import rom as R
import verksted

navn, arb, ut = sys.argv[1:4]
STR = int(sys.argv[4]) if len(sys.argv) > 4 else 2048
PROVER = int(sys.argv[5]) if len(sys.argv) > 5 else 28
C = bpy.context
t0 = time.time()


def si(*a):
    print('ROM', round(time.time() - t0), *a, flush=True)


R.tom()
if navn == 'studio':
    R.studio([arb + '/skjerm-hus.png', arb + '/skjerm-by.png', arb + '/skog.png'])
else:
    verksted.verksted(arb + '/skog.png')

# one object, with density and group kept per face
deler = [o for o in C.scene.objects if o.type == 'MESH']
C.view_layer.update()
dg = C.evaluated_depsgraph_get()
ferdige = []
for o in deler:
    d = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    d.transform(o.matrix_world)
    for felt, typ, v in (('tetthet', 'FLOAT', o['tetthet']), ('gruppe', 'INT', o['gruppe'])):
        a = d.attributes.new(felt, typ, 'FACE')
        a.data.foreach_set('value', [v] * len(d.polygons))
    n = bpy.data.objects.new('del', d)
    C.scene.collection.objects.link(n)
    ferdige.append(n)
for o in deler:
    bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='DESELECT')
for o in ferdige:
    o.select_set(True)
C.view_layer.objects.active = ferdige[0]
bpy.ops.object.join()
alt = C.view_layer.objects.active
si('flater', len(alt.data.polygons))

# what the camera can ever see: the rest stays in the scene for the light, but is not exported
tre = BVHTree.FromPolygons([v.co for v in alt.data.vertices], [tuple(p.vertices) for p in alt.data.polygons])
random.seed(1)
rx, ry, rz = ((-0.35, 1.0), (-2.8, -0.2), (-0.1, 0.36)) if navn == 'studio' else ((-0.5, 0.8), (-2.6, -0.05), (-0.1, 0.36))
steder = [Vector((random.uniform(*rx), random.uniform(*ry), random.uniform(*rz))) for _ in range(46)]
steder += [Vector((0, -0.12, 0)), Vector((0.25, 0.0, 0.1)), Vector((-0.25, 0.0, -0.1))]
sett = []
for p in alt.data.polygons:
    m = p.center
    hj = [alt.data.vertices[i].co for i in p.vertices]
    pr = [m] + [m.lerp(h, 0.93) for h in hj] + ([m.lerp(h, 0.5) for h in hj] if p.area > 0.002 else [])
    if p.area > 0.25:
        pr += [hj[0].lerp(hj[1], random.random()).lerp(hj[-1].lerp(hj[-2], random.random()), random.random()) for _ in range(60)]
    ok = False
    for q in pr:
        for s in steder:
            r = s - q
            l = r.length
            traff = tre.ray_cast(q + r * (0.0006 / l), r / l, l)
            if traff[0] is None:
                ok = True
                break
        if ok:
            break
    sett.append(ok)
si('synlige', sum(sett))
for p, ok in zip(alt.data.polygons, sett):
    p.select = not ok
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_mode(type='FACE')
bpy.ops.object.mode_set(mode='OBJECT')
for p, ok in zip(alt.data.polygons, sett):
    p.select = not ok
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.separate(type='SELECTED')
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT')
alt.select_set(True)
C.view_layer.objects.active = alt
d = alt.data

# the atlas
u = d.uv_layers.new(name='atlas')
d.uv_layers.active = u
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0, area_weight=0.0, scale_to_bounds=False)
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.average_islands_scale()
bpy.ops.object.mode_set(mode='OBJECT')
u = d.uv_layers['atlas']
te = d.attributes['tetthet'].data
for p in d.polygons:
    for i in p.loop_indices:
        u.data[i].uv = u.data[i].uv * te[p.index].value
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', scale=True, margin_method='FRACTION', margin=2.5 / STR, shape_method='AABB')
bpy.ops.object.mode_set(mode='OBJECT')
si('pakket')

R.cycles(PROVER)
s = C.scene
s.render.threads_mode = 'AUTO'
R.kamera((0.3, -1.9, 0.15), (-0.1, 0, 0))
b = bpy.data.images.new('atlas', STR, STR, float_buffer=True, alpha=False)
for m in d.materials:
    n = m.node_tree.nodes.new('ShaderNodeTexImage')
    n.image = b
    m.node_tree.nodes.active = n
s.render.bake.view_from = 'ACTIVE_CAMERA'
s.render.bake.margin = 4
bpy.ops.object.bake(type='COMBINED', pass_filter={'DIRECT', 'INDIRECT', 'DIFFUSE', 'GLOSSY', 'EMIT'}, margin=4, use_clear=True)
si('bakt')
s.render.image_settings.file_format = 'PNG'
b.save_render(arb + f'/{navn}.png', scene=s)
from PIL import Image

Image.open(arb + f'/{navn}.png').convert('RGB').save(ut + f'/{navn}.webp', quality=78, method=6)

# the mesh: points split where atlas or group differ
u = d.uv_layers['atlas']
gr = d.attributes['gruppe'].data
d.calc_loop_triangles()
nr, punkt, tri = {}, [], []
for t in d.loop_triangles:
    g = gr[t.polygon_index].value
    rad = []
    for l, v in zip(t.loops, t.vertices):
        c = d.vertices[v].co
        k = (round(c.x * 4000), round(c.y * 4000), round(c.z * 4000), round(u.data[l].uv[0] * 65535), round(u.data[l].uv[1] * 65535), g)
        if k not in nr:
            nr[k] = len(punkt)
            punkt.append(k)
        rad.append(nr[k])
    if len(set(rad)) == 3:
        tri.append(rad)
bred = len(punkt) > 65535
data = struct.pack('<III', len(punkt), len(tri) * 3, 4 if bred else 2)
for i in range(3):
    data += array.array('h', [max(-32767, min(32767, p[i])) for p in punkt]).tobytes()
for i in (3, 4):
    data += array.array('H', [p[i] for p in punkt]).tobytes()
data += array.array('I' if bred else 'H', [i for t in tri for i in t]).tobytes()
data += array.array('B', [p[5] for p in punkt]).tobytes()
z = gzip.compress(data, 9, mtime=0)
open(ut + f'/{navn}.bin', 'wb').write(z)
import os

si('punkter', len(punkt), 'trekanter', len(tri), 'bin', len(z), 'webp', os.path.getsize(ut + f'/{navn}.webp'))
