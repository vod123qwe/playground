# Side B product shot: a CD jewel case lying on warm paper, the disc slid out to the right. Own scene, own textures (render/cover.png, render/disc.png).
# Run: blender -b -P render/cd_shot.py -- <out.png> [samples]
import bpy, bmesh, math, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.join(os.path.dirname(__file__), 'cd.png')
SAMPLES = int(argv[1]) if len(argv) > 1 else 160
HERE = os.path.dirname(os.path.abspath(__file__))

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def lin(h):   # (sRGB hex -> linear rgba)
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c) + (1,)

def mat(name, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    for key, v in k.items(): b.inputs[key].default_value = v
    return m, b

def box(name, sx, sy, sz, loc, m):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.name = name; o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(scale=True); bev = o.modifiers.new('b', 'BEVEL'); bev.width = min(sx, sy, sz) * .18; bev.segments = 3
    o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o

# ---------- ground: warm paper, a touch darker than the page ----------
ground_m, gb = mat('paper', **{'Base Color': lin('d9d2c6'), 'Roughness': .85})
bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0, 0)); g = bpy.context.object; g.data.materials.append(ground_m)

# ---------- the case: black tray, clear lid, the cover inside ----------
root = bpy.data.objects.new('Case', None); sc.collection.objects.link(root)
tray_m, _ = mat('tray', **{'Base Color': lin('111111'), 'Roughness': .28})
lid_m, lb = mat('lid', **{'Base Color': (1, 1, 1, 1), 'Roughness': .02, 'IOR': 1.49, 'Transmission Weight': 1.0})
W, H = .142, .125
parts = [box('tray', W, H, .0056, (0, 0, .0028), tray_m), box('lid', W, H, .0042, (0, 0, .0077), lid_m)]
# (the hinge: the darker strip at the left, two small lugs)
parts.append(box('hinge', .0085, H * .995, .0085, (-W / 2 + .0043, 0, .0049), tray_m))
cov_m, cb = mat('cover', **{'Roughness': .45})
t = cov_m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(HERE, 'cover.png')); t.interpolation = 'Cubic'
cov_m.node_tree.links.new(t.outputs['Color'], cb.inputs['Base Color'])
bpy.ops.mesh.primitive_plane_add(size=1, location=(.0043, 0, .00575)); cv = bpy.context.object; cv.scale = (.1205, .1205, 1); bpy.ops.object.transform_apply(scale=True)
cv.data.materials.append(cov_m); parts.append(cv)
for p in parts: p.parent = root
root.location = (-.036, -.004, 0); root.rotation_euler = (0, 0, math.radians(-7))

# ---------- the disc: printed face, silver rim, a clear hole ----------
bpy.ops.mesh.primitive_cylinder_add(vertices=180, radius=.06, depth=.0012, location=(0, 0, .0006)); d = bpy.context.object; d.name = 'disc'
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=.0075, depth=.01, location=(0, 0, .0006)); hole = bpy.context.object
bo = d.modifiers.new('hole', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.object = hole
bpy.context.view_layer.objects.active = d; bpy.ops.object.modifier_apply(modifier='hole'); bpy.data.objects.remove(hole)
disc_m, db = mat('disc', **{'Roughness': .35})
# (UVs straight from above: the printed face fills the disc exactly)
bm = bmesh.new(); bm.from_mesh(d.data); uv = bm.loops.layers.uv.verify()
for f in bm.faces:
    for lp in f.loops: lp[uv].uv = (lp.vert.co.x / .12 + .5, lp.vert.co.y / .12 + .5)
bm.to_mesh(d.data); bm.free()
nt = disc_m.node_tree
ti = nt.nodes.new('ShaderNodeTexImage'); ti.image = bpy.data.images.load(os.path.join(HERE, 'disc.png')); ti.extension = 'CLIP'
co = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.vector_type = 'POINT'
mp.inputs['Scale'].default_value = (1 / .12, 1 / .12, 1); mp.inputs['Location'].default_value = (.5, .5, 0)
nt.links.new(co.outputs['Object'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], ti.inputs['Vector'])
silver = nt.nodes.new('ShaderNodeBsdfPrincipled'); silver.inputs['Base Color'].default_value = lin('d8d8dc'); silver.inputs['Metallic'].default_value = 1; silver.inputs['Roughness'].default_value = .12
mix = nt.nodes.new('ShaderNodeMixShader'); out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
nt.links.new(ti.outputs['Color'], db.inputs['Base Color'])
nt.links.new(ti.outputs['Alpha'], mix.inputs['Fac']); nt.links.new(silver.outputs['BSDF'], mix.inputs[1]); nt.links.new(db.outputs['BSDF'], mix.inputs[2])
nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
d.data.materials.clear(); d.data.materials.append(disc_m)   # (the boolean leaves an empty slot behind: clear it, or the disc renders plain grey)
for pl in d.data.polygons: pl.material_index = 0
d.location = (.062, .012, .0002); d.rotation_euler = (0, 0, math.radians(24))

# ---------- light: one big soft window from the top left, a low fill, a warm world ----------
def area(name, loc, size, energy, color='ffffff'):
    l = bpy.data.lights.new(name, 'AREA'); l.size = size; l.energy = energy; l.color = lin(color)[:3]
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = loc; o.visible_camera = False; o.visible_glossy = name == 'key'   # (lights never seen directly)
    o.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
area('key', (-.6, -.25, .8), .7, 13, 'fffaf2')
area('fill', (.7, .3, .4), 1.0, 1.2, 'eef2ff')
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs['Color'].default_value = lin('efe8dc'); bg.inputs['Strength'].default_value = .3

# ---------- camera: from above, a little in front ----------
cam = bpy.data.cameras.new('cam'); cam.lens = 85; co_ = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co_); sc.camera = co_
tgt = Vector((.004, .004, 0)); co_.location = tgt + Vector((0, -.26, .64))
co_.rotation_euler = (tgt - co_.location).to_track_quat('-Z', 'Y').to_euler()

# ---------- render ----------
sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences; chosen = 'NONE'
for tp in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI', 'METAL'):
    try:
        prefs.compute_device_type = tp; prefs.get_devices()
        if any(x.type == tp for x in prefs.devices): chosen = tp; break
    except TypeError: pass
for x in prefs.devices: x.use = True
sc.cycles.device = 'GPU' if chosen != 'NONE' else 'CPU'
sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.render.resolution_x = sc.render.resolution_y = 1500
try: sc.view_settings.view_transform = 'Standard'
except TypeError: pass
sc.render.filepath = OUT; sc.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(write_still=True)
print('RENDERED', OUT, sc.cycles.device, chosen)
