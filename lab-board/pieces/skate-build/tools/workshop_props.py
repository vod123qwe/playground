# Blender (headless) script: the workshop's own props for the build mode, exported as glTF binaries.
#   blender -b --factory-startup -P tools/workshop_props.py -- <out dir>
# A stoneware mug (a cream glaze over a raw foot, coffee in it), a cork coaster (a baked cork texture, a milled ring),
# a snap-off utility knife (orange body, rubber grip ribs, a slider, a segmented blade, a black end cap).
import bpy, bmesh, math, os, sys
from mathutils import Vector

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "."
os.makedirs(out, exist_ok=True)

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.engine = "CYCLES"
    bpy.context.scene.cycles.samples = 1
    bpy.context.scene.cycles.device = "CPU"

def mat(name, color, rough, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    p.inputs["Base Color"].default_value = (*color, 1); p.inputs["Roughness"].default_value = rough; p.inputs["Metallic"].default_value = metal
    if "Coat Weight" in p.inputs: p.inputs["Coat Weight"].default_value = coat
    return m

def srgb(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

def obj_from_bm(name, bm, mats=()):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for m in mats: o.data.materials.append(m)
    return o

def shade_smooth(o, angle=40):
    for p in o.data.polygons: p.use_smooth = True
    try:
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.shade_auto_smooth(angle=math.radians(angle))
    except Exception: pass
    o.select_set(False)

def lathe(name, profile, segs=72, mats=()):
    """profile: [(r, z)] from the outside bottom, up, over the rim, down the inside"""
    bm = bmesh.new(); verts = [bm.verts.new((r, 0, z)) for r, z in profile]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=segs, use_merge=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    return obj_from_bm(name, bm, mats)

def export(path, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True)

# ---------------------------------------------------------------- the mug and its coaster
clear()
glaze = mat("glaze", srgb("#ebe4d8"), 0.16, coat=0.6)
foot = mat("stoneware", srgb("#a88566"), 0.72)
coffee = mat("coffee", srgb("#2b1a0f"), 0.08, coat=1.0)
R, H, T = 0.041, 0.098, 0.0045                 # outer radius, height, wall
prof = [(0.0, 0.0), (R - 0.006, 0.0), (R - 0.0015, 0.0012), (R, 0.006), (R + 0.0006, H * 0.5), (R + 0.0002, H - 0.003), (R - 0.0008, H), (R - T + 0.0008, H),
        (R - T, H - 0.003), (R - T, 0.012), (R - T - 0.004, T + 0.002), (0.0, T + 0.002)]
# one glaze for all of it: cream with iron speckles, a blue-grey drip under the rim (its lower edge wanders), a raw stoneware foot
glz = bpy.data.materials.new("mugglaze"); glz.use_nodes = True; nt = glz.node_tree; P = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
geo = nt.nodes.new("ShaderNodeNewGeometry"); sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(geo.outputs["Position"], sep.inputs[0])
spk = nt.nodes.new("ShaderNodeTexVoronoi"); spk.inputs["Scale"].default_value = 420.0; nt.links.new(geo.outputs["Position"], spk.inputs["Vector"])
spr = nt.nodes.new("ShaderNodeMapRange"); spr.inputs["From Min"].default_value = 0.0; spr.inputs["From Max"].default_value = 0.12; nt.links.new(spk.outputs["Distance"], spr.inputs["Value"])
wob = nt.nodes.new("ShaderNodeTexNoise"); wob.inputs["Scale"].default_value = 60.0; nt.links.new(geo.outputs["Position"], wob.inputs["Vector"])
drip = nt.nodes.new("ShaderNodeMath"); drip.operation = "ADD"; nt.links.new(sep.outputs["Z"], drip.inputs[0])
wm = nt.nodes.new("ShaderNodeMath"); wm.operation = "MULTIPLY"; wm.inputs[1].default_value = 0.012; nt.links.new(wob.outputs["Fac"], wm.inputs[0]); nt.links.new(wm.outputs[0], drip.inputs[1])
band = nt.nodes.new("ShaderNodeMapRange"); band.inputs["From Min"].default_value = H - 0.012; band.inputs["From Max"].default_value = H - 0.008; nt.links.new(drip.outputs[0], band.inputs["Value"])
footm = nt.nodes.new("ShaderNodeMapRange"); footm.inputs["From Min"].default_value = H * 0.2; footm.inputs["From Max"].default_value = H * 0.23; nt.links.new(drip.outputs[0], footm.inputs["Value"])
c1 = nt.nodes.new("ShaderNodeMix"); c1.data_type = "RGBA"; c1.inputs[6].default_value = (*srgb("#efe8dc"), 1); c1.inputs[7].default_value = (*srgb("#4f3a2c"), 1)
inv = nt.nodes.new("ShaderNodeMath"); inv.operation = "SUBTRACT"; inv.inputs[0].default_value = 1.0; nt.links.new(spr.outputs[0], inv.inputs[1])
spk2 = nt.nodes.new("ShaderNodeMath"); spk2.operation = "POWER"; spk2.inputs[1].default_value = 3.0; nt.links.new(inv.outputs[0], spk2.inputs[0]); nt.links.new(spk2.outputs[0], c1.inputs[0])
c2 = nt.nodes.new("ShaderNodeMix"); c2.data_type = "RGBA"; nt.links.new(band.outputs[0], c2.inputs[0]); nt.links.new(c1.outputs[2], c2.inputs[6]); c2.inputs[7].default_value = (*srgb("#2f4b5c"), 1)
c3 = nt.nodes.new("ShaderNodeMix"); c3.data_type = "RGBA"; nt.links.new(footm.outputs[0], c3.inputs[0]); c3.inputs[6].default_value = (*srgb("#a5835f"), 1); nt.links.new(c2.outputs[2], c3.inputs[7])
nt.links.new(c3.outputs[2], P.inputs["Base Color"])
rrn = nt.nodes.new("ShaderNodeMapRange"); rrn.inputs["To Min"].default_value = 0.72; rrn.inputs["To Max"].default_value = 0.14; nt.links.new(footm.outputs[0], rrn.inputs["Value"]); nt.links.new(rrn.outputs[0], P.inputs["Roughness"])
if "Coat Weight" in P.inputs: P.inputs["Coat Weight"].default_value = 0.5
mug = lathe("mug", prof, 96, [glz]); shade_smooth(mug, 50)
# the handle: a bent tube from just under the rim to low down
bm = bmesh.new(); pts = []
for i in range(25):
    t = i / 24; a = -math.pi * 0.52 + math.pi * 1.04 * t
    pts.append(Vector((R + 0.006 + math.cos(a) * 0.022, 0, H * 0.52 + math.sin(a) * 0.03)))
ring = 14; rr = (0.0062, 0.0042)
rings = []
for i, c in enumerate(pts):
    tg = (pts[min(i + 1, 24)] - pts[max(i - 1, 0)]).normalized(); n1 = Vector((0, 1, 0)); n2 = tg.cross(n1).normalized()
    rings.append([bm.verts.new(c + n1 * math.cos(k / ring * math.tau) * rr[0] + n2 * math.sin(k / ring * math.tau) * rr[1]) for k in range(ring)])
for i in range(len(rings) - 1):
    for k in range(ring): bm.faces.new((rings[i][k], rings[i][(k + 1) % ring], rings[i + 1][(k + 1) % ring], rings[i + 1][k]))
handle = obj_from_bm("handle", bm, [glz]); shade_smooth(handle, 60)
# the body and the handle as one piece, unwrapped; colour and roughness baked out to images the export carries
bpy.ops.object.select_all(action="DESELECT"); mug.select_set(True); handle.select_set(True); bpy.context.view_layer.objects.active = mug; bpy.ops.object.join()
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.01); bpy.ops.object.mode_set(mode="OBJECT")
def bake_to(objm, kind, name, size=1024):
    im = bpy.data.images.new(name, size, size); tn = objm.node_tree.nodes.new("ShaderNodeTexImage"); tn.image = im; objm.node_tree.nodes.active = tn
    bpy.context.scene.render.bake.use_pass_direct = False; bpy.context.scene.render.bake.use_pass_indirect = False
    bpy.ops.object.bake(type=kind); im.filepath_raw = os.path.join(out, name + ".png"); im.file_format = "PNG"; im.save(); return tn
bpy.ops.object.select_all(action="DESELECT"); mug.select_set(True); bpy.context.view_layer.objects.active = mug
tc = bake_to(glz, "DIFFUSE", "mug_diff"); tr = bake_to(glz, "ROUGHNESS", "mug_rough")
for inp in ("Base Color", "Roughness"):
    for l in list(P.inputs[inp].links): nt.links.remove(l)
nt.links.new(tc.outputs["Color"], P.inputs["Base Color"]); nt.links.new(tr.outputs["Color"], P.inputs["Roughness"])
# the coffee, just under the rim
bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, segments=64, radius=R - T - 0.0004)
for v in bm.verts: v.co.z = H - 0.016
cof = obj_from_bm("coffee", bm, [coffee]); shade_smooth(cof)
# the coaster: cork, a soft bevel, a milled ring on top; its cork baked to a texture
cork = bpy.data.materials.new("cork"); cork.use_nodes = True; nt = cork.node_tree; P = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
vor = nt.nodes.new("ShaderNodeTexVoronoi"); vor.inputs["Scale"].default_value = 340.0
noi = nt.nodes.new("ShaderNodeTexNoise"); noi.inputs["Scale"].default_value = 90.0; noi.inputs["Detail"].default_value = 8.0
mix = nt.nodes.new("ShaderNodeMath"); mix.operation = "MULTIPLY"
ramp = nt.nodes.new("ShaderNodeValToRGB"); ramp.color_ramp.elements[0].color = (*srgb("#7a4a24"), 1); ramp.color_ramp.elements[1].color = (*srgb("#d79b5e"), 1)
ramp.color_ramp.elements.new(0.55).color = (*srgb("#b97a40"), 1)
nt.links.new(vor.outputs["Distance"], mix.inputs[0]); nt.links.new(noi.outputs["Fac"], mix.inputs[1]); nt.links.new(mix.outputs[0], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], P.inputs["Base Color"]); P.inputs["Roughness"].default_value = 0.92
bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=96, radius1=0.054, radius2=0.054, depth=0.008)
for v in bm.verts: v.co.z += 0.004
coaster = obj_from_bm("coaster", bm, [cork])
bev = coaster.modifiers.new("bevel", "BEVEL"); bev.width = 0.0015; bev.segments = 3
bpy.context.view_layer.objects.active = coaster; coaster.select_set(True); bpy.ops.object.modifier_apply(modifier="bevel")
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.cylinder_project(direction="ALIGN_TO_OBJECT"); bpy.ops.uv.smart_project(); bpy.ops.object.mode_set(mode="OBJECT")
shade_smooth(coaster, 35)
img = bpy.data.images.new("cork_diff", 1024, 1024); tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = img; nt.nodes.active = tex
bpy.context.scene.cycles.bake_type = "DIFFUSE"; bpy.context.scene.render.bake.use_pass_direct = False; bpy.context.scene.render.bake.use_pass_indirect = False
bpy.ops.object.select_all(action="DESELECT"); coaster.select_set(True); bpy.context.view_layer.objects.active = coaster
bpy.ops.object.bake(type="DIFFUSE")
img.filepath_raw = os.path.join(out, "cork_diff.png"); img.file_format = "PNG"; img.save()
for l in list(P.inputs["Base Color"].links): nt.links.remove(l)
nt.links.new(tex.outputs["Color"], P.inputs["Base Color"])
# the milled ring: a thin dark circle a little inside the edge
groove = mat("groove", srgb("#5a3418"), 0.95)
bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=False, segments=96, radius=0.044)
ringv = list(bm.verts); outer = [bm.verts.new(v.co * (0.0465 / 0.044)) for v in ringv]
for i in range(len(ringv)): bm.faces.new((ringv[i], ringv[(i + 1) % len(ringv)], outer[(i + 1) % len(ringv)], outer[i]))
for v in bm.verts: v.co.z = 0.0081
gr = obj_from_bm("groove", bm, [groove])
mug.location.z = 0.008; cof.location.z = 0.008
export(os.path.join(out, "mug_set.glb"), [mug, cof, coaster, gr])
print("mug_set done")

# ---------------------------------------------------------------- the snap-off utility knife
clear()
orange = mat("orange", srgb("#ef7a1f"), 0.32, coat=0.4)
rubber = mat("rubber", srgb("#1d1d1f"), 0.82)
steel = mat("steel", srgb("#c9ccd1"), 0.22, metal=1.0)
line = mat("snapline", srgb("#55585e"), 0.4, metal=1.0)
def box(name, size, loc, m, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.active_object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel:
        b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 3; bpy.ops.object.modifier_apply(modifier="b")
    o.data.materials.append(m); shade_smooth(o, 35); return o
parts = []
L, W, Hh = 0.15, 0.024, 0.017
parts.append(box("body", (L, W, Hh), (0, 0, Hh / 2), orange, 0.005))
for i in range(9):          # rubber ribs along both sides of the grip
    x = -0.045 + i * 0.0085
    for s in (-1, 1): parts.append(box(f"rib{i}{s}", (0.0045, 0.0018, Hh * 0.62), (x, s * (W / 2 + 0.0006), Hh * 0.5), rubber, 0.0007))
parts.append(box("cap", (0.016, W * 1.02, Hh * 1.02), (-L / 2 - 0.004, 0, Hh / 2), rubber, 0.003))
parts.append(box("track", (0.06, 0.006, 0.0015), (0.03, 0, Hh + 0.0002), rubber))
parts.append(box("slider", (0.016, 0.009, 0.006), (0.038, 0, Hh + 0.002), rubber, 0.0015))
for i in range(4): parts.append(box(f"grip{i}", (0.0015, 0.0095, 0.0012), (0.032 + i * 0.004, 0, Hh + 0.0052), steel))
# the blade: a segmented strip sliding out of the nose, its tip cut at an angle
bm = bmesh.new(); bl = 0.05; th = 0.0006; hb = 0.0105
pts = [(0, -hb / 2), (bl, -hb / 2), (bl - 0.008, hb / 2), (0, hb / 2)]
vb = [bm.verts.new((L / 2 + x - 0.004, y, Hh * 0.45 - th / 2)) for x, y in pts]; vt = [bm.verts.new((L / 2 + x - 0.004, y, Hh * 0.45 + th / 2)) for x, y in pts]
bm.faces.new(vb[::-1]); bm.faces.new(vt)
for i in range(4): j = (i + 1) % 4; bm.faces.new((vb[i], vb[j], vt[j], vt[i]))
blade = obj_from_bm("blade", bm, [steel]); parts.append(blade)
for i in range(1, 6):      # the snap lines across it, slanted like the tip
    x0 = L / 2 - 0.004 + i * 0.0085
    bm = bmesh.new(); a = bm.verts.new((x0, -hb / 2, Hh * 0.45 + th / 2 + 0.00005)); b = bm.verts.new((x0 - 0.0075, hb / 2, Hh * 0.45 + th / 2 + 0.00005))
    c = bm.verts.new((x0 - 0.0075 + 0.0005, hb / 2, Hh * 0.45 + th / 2 + 0.00005)); d = bm.verts.new((x0 + 0.0005, -hb / 2, Hh * 0.45 + th / 2 + 0.00005)); bm.faces.new((a, d, c, b))
    parts.append(obj_from_bm(f"snap{i}", bm, [line]))
export(os.path.join(out, "knife.glb"), parts)
print("knife done")

# ---------------------------------------------------------------- a click pen and an eraser in its paper sleeve
clear()
navy = mat("navy", srgb("#1d3566"), 0.25, coat=0.6); chrome = mat("chrome", srgb("#d6d8dc"), 0.12, metal=1.0); gripm = mat("grip", srgb("#16181c"), 0.7); ink = mat("ink", srgb("#101014"), 0.4)
def cyl(name, r1, r2, h, z, m, segs=32):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=h)
    for v in bm.verts: v.co.z += z + h / 2
    o = obj_from_bm(name, bm, [m]); shade_smooth(o, 40); return o
pen = [cyl("barrel", 0.0052, 0.0052, 0.085, 0.03, navy), cyl("grip", 0.0055, 0.005, 0.03, 0.0, gripm), cyl("cone", 0.005, 0.0016, 0.012, -0.012, chrome), cyl("tip", 0.0016, 0.0006, 0.003, -0.015, ink),
       cyl("ring", 0.0056, 0.0056, 0.003, 0.115, chrome), cyl("button", 0.0034, 0.003, 0.012, 0.118, chrome)]
bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
for v in bm.verts: v.co = Vector((v.co.x * 0.0016, v.co.y * 0.004, v.co.z * 0.05)) + Vector((0.0062, 0, 0.09))
pen.append(obj_from_bm("clip", bm, [chrome]))
export(os.path.join(out, "pen.glb"), pen)
clear()
pink = mat("rubber", srgb("#ef9aa8"), 0.85); paper = mat("sleeve", srgb("#2f6fd0"), 0.6); paperw = mat("sleevew", srgb("#f2f0ea"), 0.7)
def rbox(name, size, loc, m, bevel):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.active_object; o.name = name; o.scale = size; bpy.ops.object.transform_apply(scale=True)
    b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 3; bpy.ops.object.modifier_apply(modifier="b"); o.data.materials.append(m); shade_smooth(o, 35); return o
er = [rbox("eraser", (0.05, 0.02, 0.011), (0, 0, 0.0055), pink, 0.0025), rbox("sleeve", (0.03, 0.0206, 0.0116), (0.0085, 0, 0.0055), paper, 0.0012), rbox("stripe", (0.006, 0.021, 0.0118), (0.004, 0, 0.0055), paperw, 0.0008)]
export(os.path.join(out, "eraser.glb"), er)
print("pen, eraser done")
