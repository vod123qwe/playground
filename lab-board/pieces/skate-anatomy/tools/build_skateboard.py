# Builds a faithful street skateboard, part by part, and exports it as one GLB with named objects.
#   blender -b --factory-startup --python build_skateboard.py -- <out.glb> [preview.png]
# Units: metres. Blender frame: X along the board (nose +X), Y across (left +Y), Z up. Deck top centre at z = 0.
# Real sizes: deck 8.25" x 32", 7 plies (11.2 mm), medium concave, ~19 deg kicks, 14.25" wheelbase, new-school holes 2.125" x 1.625";
# 1/8" risers; trucks for an 8.0" axle (hanger 137 mm), axle 53 mm under the baseplate; 54 mm wheels 31 mm wide; 608 bearings.
import bpy, bmesh, math, sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:]
OUT = argv[0]
PREVIEW = argv[1] if len(argv) > 1 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
COL = bpy.context.collection

# ---------------------------------------------------------------- materials (named; the web app restyles them)
def material(name, rgb, rough=0.5, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    return m
M = {
    "wood": material("wood", (0.72, 0.55, 0.36), 0.6), "grip": material("grip", (0.04, 0.04, 0.045), 0.95),
    "alu": material("alu", (0.78, 0.79, 0.8), 0.35, 1.0), "steel": material("steel", (0.62, 0.63, 0.65), 0.3, 1.0),
    "urethane": material("urethane", (0.93, 0.92, 0.88), 0.45), "bushing": material("bushing", (0.9, 0.7, 0.2), 0.6),
    "riser": material("riser", (0.05, 0.05, 0.05), 0.7), "nylon": material("nylon", (0.9, 0.9, 0.88), 0.5),
    "shield": material("shield", (0.1, 0.1, 0.11), 0.4, 0.2), "pivot": material("pivot", (0.85, 0.25, 0.2), 0.6),
}

def finish(ob, mat, angle=32, part=None, group=None):
    ob.data.materials.clear(); ob.data.materials.append(mat)
    for p in ob.data.polygons: p.use_smooth = True
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle): e.smooth = False
    bm.to_mesh(ob.data); bm.free()
    ob["part"] = part or ob.name; ob["group"] = group or ""
    return ob

def obj_from_bm(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); COL.objects.link(ob); return ob

def apply_mods(ob):
    bpy.context.view_layer.objects.active = ob
    for m in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)

def boolean(ob, cutter, op="DIFFERENCE"):
    m = ob.modifiers.new("b", "BOOLEAN"); m.operation = op; m.object = cutter; m.solver = "EXACT"
    apply_mods(ob); bpy.data.objects.remove(cutter, do_unlink=True)

# ---------------------------------------------------------------- lathe: a closed (r, h) profile spun around the local Y axis
def lathe(name, prof, segs=48, closed=True, phase=0.0):
    bm = bmesh.new(); rings = []
    for r, h in prof:
        if r < 1e-7: rings.append([bm.verts.new((0, h, 0))])
        else: rings.append([bm.verts.new((r * math.cos(phase + 2 * math.pi * k / segs), h, r * math.sin(phase + 2 * math.pi * k / segs))) for k in range(segs)])
    n = len(rings)
    for i in range(n if closed else n - 1):
        a, b = rings[i], rings[(i + 1) % n]
        if len(a) == 1 and len(b) == 1: continue
        for k in range(segs):
            if len(a) == 1: bm.faces.new((a[0], b[(k + 1) % segs], b[k]))
            elif len(b) == 1: bm.faces.new((a[k], a[(k + 1) % segs], b[0]))
            else: bm.faces.new((a[k], a[(k + 1) % segs], b[(k + 1) % segs], b[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(name, bm)

def thread(r_out, r_in, y0, y1, pitch):
    pts, y, k = [], y0, 0
    while y < y1: pts.append((r_out if k % 2 == 0 else r_in, y)); y += pitch / 2; k += 1
    return pts

def hex_nut(name, R_c, h_hex, r_major, pitch, collar_h=0.0, collar_r=None):
    """a real nut: a hex body with chamfered corners, a ROUND threaded bore (not a hexagonal hole), and for a nylon lock nut
    a round collar on top whose nylon ring shows as a smooth band inside the bore. Built along local +Y from y = 0."""
    hexb = lathe(name, [(0, 0), (R_c * 0.92, 0), (R_c, 0.0006), (R_c, h_hex - 0.0006), (R_c * 0.92, h_hex), (0, h_hex)], 6, phase=math.pi / 6)
    if collar_h > 0:
        cr = collar_r or R_c * 0.84
        col = lathe(name + "_c", [(0, h_hex - 0.0004), (cr, h_hex - 0.0004), (cr, h_hex + collar_h * 0.55), (cr * 0.86, h_hex + collar_h), (0, h_hex + collar_h)], 40)
        boolean(hexb, col, "UNION")
    r_minor = r_major - pitch * 0.54
    top = h_hex + collar_h
    prof = [(0, -0.001), (r_major * 1.06, -0.001)] + thread(r_major, r_minor, 0.0002, h_hex, pitch) + [(r_minor * 0.96, h_hex), (r_minor * 0.96, top - 0.0006), (r_minor * 1.1, top + 0.001), (0, top + 0.001)]
    boolean(hexb, lathe(name + "_bore", prof, 36))
    return hexb

def place(ob, loc=(0, 0, 0), axis_from=Vector((0, 1, 0)), axis_to=None):
    if axis_to is not None:
        q = axis_from.rotation_difference(Vector(axis_to).normalized()); ob.matrix_world = Matrix.Translation(loc) @ q.to_matrix().to_4x4()
    else: ob.location = loc
    return ob

def cyl_between(name, p0, p1, r, segs=40):
    d = Vector(p1) - Vector(p0); L = d.length
    ob = lathe(name, [(0, 0), (r, 0), (r, L), (0, L)], segs)
    return place(ob, p0, axis_to=d)

# ---------------------------------------------------------------- DECK
# a real 8.25 popsicle (e.g. 32.1" long, 14.25" wheelbase, nose 7.02", tail 6.625", concave 0.313"): nose and tail run from the outer holes
L_NOSE, L_TAIL, WD, TH, CONCAVE = 0.235 + 0.1783, 0.235 + 0.1683, 0.2096, 0.0100, 0.0079   # 7 plies ~10 mm (about 1/6 of the wheel, as in side photos)
WB = 0.362; HOLE_X, HOLE_Y = 0.054, 0.041
TRUCK_X = WB / 2 + HOLE_X / 2          # 0.208
KICK_X, KICK_R, KICK_A = 0.238, 0.034, math.radians(18.5)   # as on real popsicles (Birdhouse side views): the bend starts just past the wheels, nose ~4.3 cm up, tail ~4.0 cm

# deck shapes, measured: plan-view width profiles traced pixel by pixel from top-view product photos of real street decks
# (skatedeluxe, 2026-12): Tonal Twin Tail 8.25 (popsicle), Toad Full 8.25 (full: blunter ends), Trance Egg 8.375 (egg: no
# straight sides, widest in the middle) and Toad Rocket 9.25 (shaped: round nose, body narrowing to a squarer tail).
# Profiles are width / max width against s = distance from the nose tip / length; nose and tail have finer samples near the tip.
SHAPE = "popsicle"
_TONAL_END = [0.0, 0.395, 0.54, 0.637, 0.719, 0.776, 0.823, 0.859, 0.887, 0.909, 0.93, 0.941, 0.957, 0.966, 0.975, 0.98, 0.982, 0.989, 0.991, 0.991, 0.991]   # 1 % steps
PROFILES = {
    "popsicle": {"end_step": 0.01, "nose": _TONAL_END, "tail": _TONAL_END,
                 "body": [0.098, 0.592, 0.776, 0.875, 0.93, 0.961, 0.98, 0.991, 0.991, 0.993, 0.993, 0.993, 0.995, 0.995, 0.995, 0.998, 0.998, 0.998, 0.998, 1, 0.998, 0.998, 0.998, 0.998, 0.998, 0.998, 0.998, 0.998, 0.998, 0.995, 0.998, 0.998, 0.993, 0.991, 0.982, 0.959, 0.923, 0.866, 0.766, 0.583, 0.079]},
    "full":     {"end_step": 0.02, "nose": [0.0, 0.576, 0.746, 0.847, 0.898, 0.944, 0.966, 0.983, 0.994, 1, 1],
                 "tail": [0.0, 0.565, 0.723, 0.825, 0.887, 0.927, 0.955, 0.977, 0.989, 0.994, 1],
                 "body": [0.164, 0.627, 0.808, 0.887, 0.944, 0.972, 0.994, 1, 1, 1, 0.997, 0.997, 1, 1, 1, 1, 1, 0.997, 1, 1, 1, 1, 0.997, 0.997, 1, 1, 1, 1, 1, 0.997, 0.997, 1, 1, 0.994, 0.983, 0.96, 0.927, 0.87, 0.785, 0.61, 0.153]},
    "egg":      {"end_step": 0.025, "nose": [0.0, 0.501, 0.675, 0.778, 0.845, 0.895, 0.928, 0.948, 0.961], "tail": [0.0, 0.516, 0.667, 0.771, 0.834, 0.878, 0.911, 0.932, 0.946],
                 "body": [0.074, 0.501, 0.675, 0.778, 0.845, 0.895, 0.928, 0.948, 0.961, 0.965, 0.972, 0.976, 0.985, 0.989, 0.996, 0.996, 0.998, 0.998, 1, 1, 1, 1, 1, 0.998, 0.993, 0.989, 0.985, 0.978, 0.974, 0.967, 0.961, 0.952, 0.946, 0.932, 0.911, 0.878, 0.834, 0.771, 0.667, 0.516, 0.068]},
    "shaped":   {"end_step": 0.02, "nose": [0.0, 0.449, 0.604, 0.705, 0.777, 0.832, 0.883, 0.91, 0.939, 0.953, 0.971],
                 "tail": [0.0, 0.543, 0.682, 0.754, 0.799, 0.834, 0.857, 0.875, 0.889, 0.9, 0.91],
                 "body": [0.061, 0.494, 0.66, 0.76, 0.832, 0.889, 0.926, 0.949, 0.971, 0.984, 0.988, 0.996, 0.998, 0.998, 0.998, 0.998, 0.998, 0.996, 0.994, 0.992, 0.992, 0.992, 0.988, 0.984, 0.98, 0.975, 0.969, 0.961, 0.953, 0.941, 0.93, 0.92, 0.91, 0.896, 0.883, 0.863, 0.834, 0.789, 0.721, 0.586, 0.1]},
}
SHAPES = PROFILES
def _lerp_table(tab, step, s, squared):
    k = s / step; i = int(math.floor(k))
    if i >= len(tab) - 1: return tab[-1]
    f = k - i; a, b = tab[i], tab[i + 1]
    if squared: return math.sqrt(max(0.0, a * a + (b * b - a * a) * f))   # w² is linear near a round tip: w grows like √s
    return a + (b - a) * f
def width_frac(s):
    """measured width / max width at s (0 = nose tip, 1 = tail tip)"""
    P = PROFILES[SHAPE]; st = P["end_step"]; n_end = st * (len(P["nose"]) - 1)
    s = min(1.0, max(0.0, s))
    if s <= n_end: return _lerp_table(P["nose"], st, s, True)
    if 1 - s <= st * (len(P["tail"]) - 1): return _lerp_table(P["tail"], st, 1 - s, True)
    # the body table has 2.5 % steps; its ends are left to the finer tables above
    k = s / 0.025; i = min(int(k), 39); f = k - i; b = P["body"]
    return b[i] + (b[i + 1] - b[i]) * f
def half_width(x):
    s = (L_NOSE - x) / (L_NOSE + L_TAIL)
    return WD / 2 * width_frac(s)

def z_top(x, y):
    hw = WD / 2; c = CONCAVE * (abs(y) / hw) ** 2.1
    d = max(0.0, abs(x) - KICK_X); kick = math.tan(KICK_A) * (math.sqrt(d * d + KICK_R * KICK_R) - KICK_R)
    # the concave fades out where the kick starts (kicks are nearly flat across), so seen from the side the rail sinks to its
    # lowest point by the outer edge of the baseplate and rises again over ~11 cm into the wheelbase (measured on Birdhouse photos)
    u = min(1.0, max(0.0, (abs(x) - (KICK_X - 0.115)) / 0.125)); c *= 1 - 0.78 * u * u * (3 - 2 * u)
    return c + kick

RAIL_R, EDGE_N, MID_N = 0.0045, 7, 30      # rounded rails: top and bottom edges eased by ~4.5 mm on a 10 mm deck
def deck_surface(name, inset=0.0, nx=260):
    """the top surface, outline to outline. `inset` shrinks the outline evenly all round (a scaled copy, close to a true offset
    curve), so the grip stops short of the rounded rail at the tips as well as along the sides. The two end rows are pinched
    to a point, so the tips are round in plan, not cut off flat."""
    bm = bmesh.new(); grid = []
    t0, t1 = L_TAIL - inset, L_NOSE - inset
    xs = [-t0 + (t0 + t1) * (0.5 - 0.5 * math.cos(math.pi * i / nx)) for i in range(nx + 1)]
    sy = 1 - inset / (WD / 2)
    for x in xs:
        xm = x * (L_NOSE / t1 if x >= 0 else L_TAIL / t0)
        hw = max(0.0002, half_width(xm) * sy)
        row = []
        # the edge band: distances from the edge, eased (dense at the very edge), then the middle evenly
        band = min(RAIL_R * 1.15, hw * 0.45)
        edge = [band * (1 - math.cos(k / EDGE_N * math.pi / 2)) for k in range(EDGE_N)]            # 0 … < band
        mid = [(-1 + 2 * j / MID_N) * (hw - band) for j in range(MID_N + 1)]
        ys = [-(hw - d) for d in edge] + mid + [hw - d for d in reversed(edge)]
        for y in ys: row.append(bm.verts.new((x, y, z_top(x, y))))
        grid.append(row)
    ny = len(grid[0]) - 1
    for i in range(nx):
        for j in range(ny): bm.faces.new((grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]))
    for row, x in ((grid[0], xs[0]), (grid[-1], xs[-1])):
        bmesh.ops.pointmerge(bm, verts=row, merge_co=Vector((x, 0, z_top(x, 0))))
    bmesh.ops.dissolve_degenerate(bm, dist=1e-7, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.z < 0: f.normal_flip()
    return obj_from_bm(name, bm)

HOLES = [(sx * TRUCK_X + hx * HOLE_X / 2, hy * HOLE_Y / 2) for sx in (1, -1) for hx in (1, -1) for hy in (1, -1)]

def build_deck(shape="popsicle", wells=False):
    global SHAPE, WELLS
    SHAPE = shape
    deck = deck_surface("deck")
    NTOP = len(deck.data.vertices)
    m = deck.modifiers.new("s", "SOLIDIFY"); m.thickness = TH; m.offset = -1; m.use_even_offset = False
    apply_mods(deck)
    def round_rails(ob, r, n_top):
        """the shell under each top point is set straight below it (thickness along the board's long slope, so the kicks keep
        their 10 mm), then every point within r of the outline (true distance in plan: the tips round too) moves in along the
        surface normal on a quarter circle, from the top and from the bottom. End-on the rail is a soft, lens-like bullnose."""
        from mathutils import kdtree
        V = ob.data.vertices
        assert len(V) == 2 * n_top, (len(V), n_top)
        pts, n = [], 1600
        for i in range(n + 1):
            x = -L_TAIL + (L_TAIL + L_NOSE) * (0.5 - 0.5 * math.cos(math.pi * i / n))
            hw = half_width(x); pts += [(x, hw, 0.0), (x, -hw, 0.0)]
        kd = kdtree.KDTree(len(pts))
        for k, q in enumerate(pts): kd.insert(q, k)
        kd.balance()
        for i in range(n_top):
            t, b = V[i], V[i + n_top]
            x, y, z = t.co
            e = 1e-4; dzdx = (z_top(x + e, y) - z_top(x - e, y)) / (2 * e)
            nl = Vector((-dzdx, 0, 1)).normalized()
            b.co = t.co - nl * TH
            d = 0.0 if abs(y) >= half_width(x) - 1e-6 else kd.find((x, y, 0.0))[2]
            if d < r:
                drop = r - math.sqrt(max(0.0, r * r - (r - d) ** 2))
                t.co = t.co - nl * drop; b.co = b.co + nl * drop
        ob.data.update()
    round_rails(deck, RAIL_R, NTOP)
    WELLS = 0.0024 if wells else 0.0   # wheel wells: shallow scoops in the underside over each wheel
    # wheel wells: shallow scoops in the underside over each wheel, so a turning wheel clears the deck
    for v in deck.data.vertices:
        x, y, z = v.co
        if z_top(x, y) - z > TH * 0.55:
            w = 0.0
            for wx in (TRUCK_X, -TRUCK_X):
                for wy in (0.0865, -0.0865):
                    w += math.exp(-((x - wx) / 0.03) ** 2 - ((y - wy) / 0.028) ** 2)
            v.co.z += WELLS * min(1.0, w)
    for (hx, hy) in HOLES:
        z = z_top(hx, hy)
        c = cyl_between("c", (hx, hy, z - 0.03), (hx, hy, z + 0.01), 0.0028, 24); boolean(deck, c)
        k = lathe("k", [(0, 0), (0.0024, 0), (0.0047, 0.0024), (0.0047, 0.006), (0, 0.006)], 24); place(k, (hx, hy, z - 0.0024), axis_to=(0, 0, 1)); boolean(deck, k)
    # weld what the booleans left apart (tiny slivers around the countersinks), so the deck is one closed solid
    _b = bmesh.new(); _b.from_mesh(deck.data); bmesh.ops.remove_doubles(_b, verts=_b.verts, dist=2e-6)
    bmesh.ops.holes_fill(_b, edges=[e for e in _b.edges if not e.is_manifold], sides=8); _b.to_mesh(deck.data); _b.free()
    # ply depth in a colour attribute (0 at the top face, 1 at the bottom), for the plies the web app draws on the rails
    ca = deck.data.color_attributes.new("ply", "FLOAT_COLOR", "POINT")
    for v in deck.data.vertices:
        t = max(0.0, min(1.0, (z_top(v.co.x, v.co.y) - v.co.z) / TH)); ca.data[v.index].color = (t, t, t, 1)
    finish(deck, M["wood"], 40, "deck", "deck")

    grip = deck_surface("grip", inset=RAIL_R * 0.95)      # the grip is filed off where the rail starts to round over
    m = grip.modifiers.new("s", "SOLIDIFY"); m.thickness = 0.0007; m.offset = 1
    apply_mods(grip)
    grip.location.z = 0.00005
    for (hx, hy) in HOLES:
        z = z_top(hx, hy)
        k = lathe("k", [(0, 0), (0.0024, 0), (0.0047, 0.0024), (0.0047, 0.01), (0, 0.01)], 24); place(k, (hx, hy, z - 0.0024), axis_to=(0, 0, 1)); boolean(grip, k)
    finish(grip, M["grip"], 50, "grip", "deck")
    return deck, grip

import os
if len(argv) > 2 and argv[2] == "--decks":
    # variants only: deck + grip for every shape, with and without wheel wells, each in its own small GLB
    os.makedirs(OUT, exist_ok=True)
    for shp in SHAPES:
        for wl in (False, True):
            for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
            d, g = build_deck(shp, wl)
            bpy.ops.object.select_all(action="DESELECT"); d.select_set(True); g.select_set(True)
            fn = os.path.join(OUT, f"{shp}{'_wells' if wl else ''}.glb")
            bpy.ops.export_scene.gltf(filepath=fn, export_format="GLB", export_yup=True, export_apply=True, export_extras=True, use_selection=True,
                                      export_attributes=True, export_vertex_color="ACTIVE", export_normals=True)
            print("wrote", fn)
    raise SystemExit(0)
deck, grip = build_deck("popsicle", False)

def flush_top(ob):
    """cut away whatever rises above z = 0 of the truck frame (the top face of the baseplate, under the riser pad)"""
    bpy.context.view_layer.update()
    ob.data.transform(ob.matrix_world); ob.matrix_world = Matrix.Identity(4)      # bake the tilt into the mesh first
    boolean(ob, rounded_box("cut", (0.3, 0.3, 0.06), (0, 0, 0.03), 0.0005))

# ---------------------------------------------------------------- TRUCK (built once in a local frame, then placed twice)
# local frame: X towards the middle of the board, Y across, Z up; z = 0 is the top of the baseplate.
AXLE_Z, HANGER_HALF, AXLE_HALF = -0.055, 0.0685, 0.1016   # Independent 139: 55 mm high, 137 mm hanger, 8.0" (203 mm) axle
KP_TILT = math.radians(36)
KD = Vector((math.sin(KP_TILT), 0, -math.cos(KP_TILT)))      # kingpin axis, down and inwards
K0 = Vector((0.005, 0, -0.0055))                               # where it leaves the baseplate
RING_C = K0 + KD * 0.025
PIV_TIP = Vector((-0.024, 0, -0.0095)); PIV_BASE = Vector((-0.008, 0, -0.036))

def loft_y(name, sections, segs=40, drop=1.0):
    """sections: list of (y, rx, rz, zc): ellipses across Y (the lower half stretched by `drop` into a teardrop), stitched; ends capped."""
    bm = bmesh.new(); rings = []
    for y, rx, rz, zc in sections:
        ring = []
        for k in range(segs):
            t = 2 * math.pi * k / segs; sz = math.sin(t)
            cx = math.copysign(abs(math.cos(t)) ** 0.62, math.cos(t))          # flatter front and back faces, like a cast hanger
            ring.append(bm.verts.new((rx * cx * (1 - 0.25 * max(0, -sz) ** 2), y, zc + rz * sz * (drop if sz < 0 else 1))))
        rings.append(ring)
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for k in range(segs): bm.faces.new((a[k], a[(k + 1) % segs], b[(k + 1) % segs], b[k]))
    bm.faces.new(rings[0]); bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(name, bm)

def rounded_box(name, size, loc, r):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); ob = bpy.context.active_object; ob.name = name; ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    m = ob.modifiers.new("b", "BEVEL"); m.width = r; m.segments = 4; apply_mods(ob); return ob

def cast(parts, name, voxel=0.0007, smooth=6):
    """join primitives, fuse them into one casting (voxel remesh), soften, thin the mesh"""
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); ob = bpy.context.active_object; ob.name = name
    m = ob.modifiers.new("r", "REMESH"); m.mode = "VOXEL"; m.voxel_size = voxel
    m = ob.modifiers.new("s", "CORRECTIVE_SMOOTH"); m.iterations = smooth; m.smooth_type = "LENGTH_WEIGHTED"; m.use_only_smooth = True
    m = ob.modifiers.new("d", "DECIMATE"); m.ratio = 0.22        # fine voxels for a smooth casting, then thinned to a sane count
    apply_mods(ob); return ob

def build_truck(prefix):
    parts = {}
    # hanger: a tapered axle housing, a hub, the bushing seat around the kingpin, the pivot arm
    # the body: a teardrop section that is tall in the middle (where it meets the bushing seat) and slim at the axle ends
    sec = []
    for i in range(25):
        t = -1 + 2 * i / 24; y = t * HANGER_HALF; a = max(0.0, 1 - abs(t) ** 1.6)
        ht, hb = 0.0080 + 0.0215 * a ** 1.3, 0.0082 + 0.0022 * a        # rises to the bushing seat, the underside stays almost straight
        sec.append((y, 0.0078 + 0.0055 * a, (ht + hb) / 2, AXLE_Z + (ht - hb) / 2))
    housing = loft_y(prefix + "h1", sec, 48, drop=1.0)
    ring = cyl_between(prefix + "h3", RING_C - KD * 0.0068, RING_C + KD * 0.0068, 0.0150)
    neck = cyl_between(prefix + "h2", Vector((0.002, 0, AXLE_Z + 0.012)), RING_C - KD * 0.002, 0.0105)
    arm = cyl_between(prefix + "h4", PIV_BASE, PIV_TIP + (PIV_BASE - PIV_TIP).normalized() * 0.004, 0.0058)
    hanger = cast([housing, ring, neck, arm], prefix + "hanger", 0.00045, 10)
    boolean(hanger, cyl_between("c", RING_C - KD * 0.03, RING_C + KD * 0.03, 0.0056))
    parts["hanger"] = finish(hanger, M["alu"], 70, "hanger", "truck")      # a casting: smooth everywhere except real edges
    # baseplate: a rounded plate with four holes, the kingpin boss, the pivot cup housing, two ribs
    bm = bmesh.new(); pts = []
    W2, H2, R = 0.032, 0.029, 0.009
    for cx, cy, a0 in ((W2 - R, H2 - R, 0), (-W2 + R, H2 - R, 90), (-W2 + R, -H2 + R, 180), (W2 - R, -H2 + R, 270)):
        for k in range(9): a = math.radians(a0 + 90 * k / 8); pts.append((cx + R * math.cos(a), cy + R * math.sin(a)))
    vb = [bm.verts.new((x, y, -0.0055)) for x, y in pts]; vt = [bm.verts.new((x, y, 0)) for x, y in pts]
    bm.faces.new(vt); bm.faces.new(list(reversed(vb)))
    for k in range(len(pts)): bm.faces.new((vb[k], vb[(k + 1) % len(pts)], vt[(k + 1) % len(pts)], vt[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    plate = obj_from_bm(prefix + "b1", bm)
    boss = cyl_between(prefix + "b2", K0 - KD * 0.004, K0 + KD * 0.0045, 0.0105)    # ends where the top cup washer starts (it used to swallow the bushing)
    cupH = cyl_between(prefix + "b3", PIV_TIP + (PIV_TIP - PIV_BASE).normalized() * 0.004, PIV_TIP - (PIV_TIP - PIV_BASE).normalized() * 0.012, 0.0088)
    rib1 = rounded_box(prefix + "b4", (0.034, 0.005, 0.012), (-0.006, 0.012, -0.010), 0.002)
    rib2 = rounded_box(prefix + "b5", (0.034, 0.005, 0.012), (-0.006, -0.012, -0.010), 0.002)
    base = cast([plate, boss, cupH, rib1, rib2], prefix + "baseplate", 0.00045, 5)
    boolean(base, cyl_between("c", K0 - KD * 0.02, K0 + KD * 0.03, 0.0049))
    boolean(base, cyl_between("c", PIV_TIP + (PIV_TIP - PIV_BASE).normalized() * 0.002, PIV_TIP - (PIV_TIP - PIV_BASE).normalized() * 0.014, 0.0062))
    for hx in (-HOLE_X / 2, HOLE_X / 2):
        for hy in (-HOLE_Y / 2, HOLE_Y / 2): boolean(base, cyl_between("c", (hx, hy, -0.02), (hx, hy, 0.01), 0.0028, 24))
    flush_top(base)                       # the top of a baseplate is flat: nothing may rise into the riser pad
    parts["baseplate"] = finish(base, M["alu"], 60, "baseplate", "truck")
    # riser pad
    bm = bmesh.new(); vb = [bm.verts.new((x * 1.02, y * 1.02, 0)) for x, y in pts]; vt = [bm.verts.new((x * 1.02, y * 1.02, 0.003)) for x, y in pts]
    bm.faces.new(vt); bm.faces.new(list(reversed(vb)))
    for k in range(len(pts)): bm.faces.new((vb[k], vb[(k + 1) % len(pts)], vt[(k + 1) % len(pts)], vt[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    riser = obj_from_bm(prefix + "riser", bm)
    for hx in (-HOLE_X / 2, HOLE_X / 2):
        for hy in (-HOLE_Y / 2, HOLE_Y / 2): boolean(riser, cyl_between("c", (hx, hy, -0.01), (hx, hy, 0.01), 0.0028, 24))
    parts["riser"] = finish(riser, M["riser"], 40, "riser", "truck")
    # kingpin, bushings, cup washers, kingpin nut, pivot cup (all along their axes)
    kp = lathe(prefix + "kingpin", [(0, -0.008), (0.0082, -0.008), (0.0082, -0.0035), (0.0048, -0.0035)] + thread(0.0048, 0.0043, -0.0035, 0.0545, 0.0016) + [(0.0045, 0.055), (0, 0.055)], 32)
    place(kp, K0, axis_to=KD); flush_top(kp); parts["kingpin"] = finish(kp, M["steel"], 40, "kingpin", "truck")   # its head sits flush in the plate
    def along(ob, s): place(ob, K0 + KD * s, axis_to=KD); return ob
    def barrel(name, h, r0, r1):
        return lathe(name, [(0.0050, 0), (r0 - 0.0012, 0), (r0, 0.0012), (r1, h - 0.0012), (r1 - 0.0012, h), (0.0050, h)], 40)
    def cup(name, flip):
        p = [(0.0050, 0), (0.0118, 0.0016), (0.0118, 0.0030), (0.0050, 0.0014)]
        if flip: p = [(r, 0.003 - h) for r, h in reversed(p)]
        return lathe(name, p, 40)
    wt = along(cup(prefix + "washer_top", False), 0.0045); flush_top(wt)
    parts["washer_top"] = finish(wt, M["steel"], 40, "washer_top", "truck")
    parts["bushing_top"] = finish(along(barrel(prefix + "bushing_top", 0.0102, 0.0108, 0.0112), 0.0080), M["bushing"], 50, "bushing_top", "truck")
    parts["bushing_bottom"] = finish(along(barrel(prefix + "bushing_bottom", 0.0100, 0.0112, 0.0100), 0.0320), M["bushing"], 50, "bushing_bottom", "truck")
    parts["washer_bottom"] = finish(along(cup(prefix + "washer_bottom", True), 0.0422), M["steel"], 40, "washer_bottom", "truck")
    nut = hex_nut(prefix + "kingpin_nut", 0.0082, 0.0058, 0.00476, 0.00106, 0.0026)     # 3/8"-24 nylon lock nut, 9/16" across flats
    parts["kingpin_nut"] = finish(along(nut, 0.0454), M["steel"], 30, "kingpin_nut", "truck")
    pc = lathe(prefix + "pivot_cup", [(0.0024, 0.0016), (0.0058, 0), (0.0061, 0.0006), (0.0061, 0.010), (0.0035, 0.010), (0.0024, 0.0026)], 32)
    place(pc, PIV_TIP - (PIV_TIP - PIV_BASE).normalized() * 0.0105, axis_to=(PIV_TIP - PIV_BASE))
    parts["pivot_cup"] = finish(pc, M["pivot"], 40, "pivot_cup", "truck")
    # axle with threaded ends
    prof = [(0, -AXLE_HALF), (0.0038, -AXLE_HALF), (0.0040, -AXLE_HALF + 0.0004)] + thread(0.0040, 0.0036, -AXLE_HALF + 0.0004, -0.074, 0.0011) \
        + [(0.0040, -0.074), (0.0040, 0.074)] + thread(0.0040, 0.0036, 0.074, AXLE_HALF - 0.0004, 0.0011) + [(0.0038, AXLE_HALF), (0, AXLE_HALF)]
    ax = lathe(prefix + "axle", prof, 28); place(ax, (0, 0, AXLE_Z)); parts["axle"] = finish(ax, M["steel"], 40, "axle", "truck")
    return parts

# ---------------------------------------------------------------- WHEEL SET (per side): speed rings, wheel, two bearings + spacer, axle nut
WHEEL_HALF, BEAR_FACE = 0.0155, 0.0125
def wheel_profile(conical=False, sd=1):
    # half-profile from the inner face to the outer face (y grows outwards), as a closed loop through the bore
    # the bearings sit 3 mm deep in the core (BEAR_FACE from the centre), the side of the wheel dishes in towards them
    # between the two bearing seats a web of urethane holds the spacer: its bore is just over the spacer (5.2 mm), so nothing
    # shows through the middle of the wheel
    p = [(0.0056, -0.0055), (0.0110, -0.0055), (0.0110, -BEAR_FACE + 0.0005), (0.0117, -BEAR_FACE), (0.0160, -BEAR_FACE),
         (0.0186, -0.0141), (0.0205, -0.0153), (0.0240, -0.0146), (0.0259, -0.0133), (0.0267, -0.0116), (0.0270, -0.0094)]
    if conical: outer = [(0.0270, 0.0035), (0.0252, 0.0090), (0.0232, 0.0145), (0.0205, WHEEL_HALF - 0.0003)]
    else: outer = [(r, -h) for r, h in reversed(p[6:])]
    q = p + outer + [(0.0186, 0.0141), (0.0160, BEAR_FACE), (0.0117, BEAR_FACE), (0.0110, BEAR_FACE - 0.0005), (0.0110, 0.0055), (0.0056, 0.0055)]
    return [(r, h * sd) for r, h in (q if sd > 0 else list(reversed(q)))]
def bearing(name):
    p = [(0.0040, -0.0035), (0.0058, -0.0035), (0.0060, -0.0029), (0.0098, -0.0029), (0.0100, -0.0035), (0.0110, -0.0035),
         (0.0110, 0.0035), (0.0100, 0.0035), (0.0098, 0.0029), (0.0060, 0.0029), (0.0058, 0.0035), (0.0040, 0.0035)]
    return lathe(name, p, 40)

def build_wheelset(prefix, sd, truck_mat):
    out = {}
    def at(ob, y): ob.location = (0, sd * y, AXLE_Z); return ob
    def ring(name, y): return at(lathe(name, [(0.0041, -0.0005), (0.0065, -0.0005), (0.0065, 0.0005), (0.0041, 0.0005)], 28), y)
    wc = HANGER_HALF + 0.001 + BEAR_FACE          # the inner bearing rides on the inner speed ring
    out["washer_in"] = finish(ring(prefix + "washer_in", HANGER_HALF + 0.0005), M["steel"], 40, "speed_ring", "wheel")
    for kind, conical in (("wheel", False), ("wheel_conical", True)):
        w = at(lathe(prefix + kind, wheel_profile(conical, sd), 72), 0); w.location.y = sd * wc
        out[kind] = finish(w, M["urethane"], 38, kind, "wheel")
    out["bearing_in"] = finish(at(bearing(prefix + "bearing_in"), wc - 0.0083 - 0.0002 - 0.0035 + 0.0), M["steel"], 40, "bearing", "wheel")
    out["bearing_in"].location.y = sd * (wc - BEAR_FACE + 0.0035)
    out["bearing_out"] = finish(at(bearing(prefix + "bearing_out"), 0), M["steel"], 40, "bearing", "wheel")
    out["bearing_out"].location.y = sd * (wc + BEAR_FACE - 0.0035)
    sp = lathe(prefix + "spacer", [(0.0041, -0.0055), (0.0052, -0.0055), (0.0052, 0.0055), (0.0041, 0.0055)], 28); sp.location = (0, sd * wc, AXLE_Z)
    out["spacer"] = finish(sp, M["steel"], 40, "spacer", "wheel")
    out["washer_out"] = finish(ring(prefix + "washer_out", wc + BEAR_FACE + 0.0005), M["steel"], 40, "speed_ring", "wheel")
    # 5/16"-24 thin nylon lock nut: 1/2" across flats (circumradius 7.33 mm), about 6.2 mm tall
    nut = hex_nut(prefix + "axle_nut", 0.00733, 0.0044, 0.00397, 0.00106, 0.0018, 0.0062)   # threaded round bore, nylon collar
    if sd < 0: nut.scale.y = -1
    out["axle_nut"] = finish(at(nut, wc + BEAR_FACE + 0.001), M["steel"], 30, "axle_nut", "wheel")
    return out

# ---------------------------------------------------------------- HARDWARE: 8 countersunk bolts and 8 lock nuts
def bolt(name):
    p = [(0, 0), (0.0046, 0), (0.0046, -0.0003), (0.0024, -0.0024)] + [(r, -h) for r, h in [(x[0], x[1]) for x in thread(0.0024, 0.0021, 0.008, 0.0254, 0.0011)]] + [(0.0022, -0.0254), (0, -0.0254)]
    b = lathe(name, p, 28)
    sock = lathe(name + "_s", [(0, 0.001), (0.00183, 0.001), (0.00183, -0.0018), (0.0009, -0.0024), (0, -0.0024)], 6, phase=math.pi / 6)   # 1/8" hex socket
    boolean(b, sock); return b
def lock_nut(name):            # 10-32 nylon lock nut, 3/8" across flats
    return hex_nut(name, 0.0055, 0.0046, 0.00241, 0.00079, 0.0019, 0.0047)

# ---------------------------------------------------------------- assemble
BASE_TOP = -TH - 0.003            # the baseplate's top, under deck and riser
parts_all = [deck, grip]
for end, sx in (("F", 1), ("B", -1)):
    pre = end + "_"
    t = build_truck(pre)
    sets = {side: build_wheelset(pre + side + "_", sd, None) for side, sd in (("L", 1), ("R", -1))}
    # the truck frame: X towards the middle of the board; the front truck turns round
    T = Matrix.Translation((sx * TRUCK_X, 0, BASE_TOP)) @ (Matrix.Rotation(math.pi, 4, "Z") if sx > 0 else Matrix.Identity(4))
    bpy.context.view_layer.update()
    for k, ob in t.items():
        ob.matrix_basis = T @ ob.matrix_basis; ob["group"] = "truck"; ob["truck"] = end
    for side, s in sets.items():
        for k, ob in s.items(): ob.matrix_basis = T @ ob.matrix_basis; ob["truck"] = end; ob["side"] = side if sx < 0 else ("R" if side == "L" else "L")
    for i, (hx, hy) in enumerate([(hx, hy) for (hx, hy) in HOLES if (hx > 0) == (sx > 0)]):
        b = bolt(f"{pre}bolt_{i + 1}"); b.location = (hx, hy, z_top(hx, hy) + 0.0006); finish(b, M["steel"], 30, "bolt", "hardware"); b["truck"] = end
        n = lock_nut(f"{pre}nut_{i + 1}"); n.matrix_world = Matrix.Translation((hx, hy, BASE_TOP - 0.0055)) @ Matrix.Rotation(math.pi / 2, 4, "X") @ Matrix.Diagonal((1, -1, 1, 1)); finish(n, M["steel"], 30, "deck_nut", "hardware"); n["truck"] = end
        b.matrix_world = Matrix.Translation(b.location) @ Matrix.Rotation(math.pi / 2, 4, "X")
    for ob in list(t.values()) + [o for s in sets.values() for o in s.values()]: parts_all.append(ob)
# risers sit between the deck and the baseplate: lift them by their thickness
for ob in bpy.data.objects:
    if ob.name.endswith("riser"): ob.location.z += 0.0
import bmesh as _bm
for ob in sorted([o for o in bpy.data.objects if o.type == "MESH" and o.name[:2] in ("B_", "de", "gr") and ("_L_" not in o.name)], key=lambda o: o.name):
    b = _bm.new(); b.from_mesh(ob.data); nm = sum(1 for e in b.edges if not e.is_manifold); tris = sum(len(f.verts) - 2 for f in b.faces); b.free()
    print(f"  {ob.name:22s} tris {tris:6d}  open edges {nm}")
print("objects:", len(bpy.data.objects), "tris:", sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH"))

# ---------------------------------------------------------------- export (+ a quick preview render)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_apply=True, export_extras=True,
                          export_attributes=True, export_vertex_color="ACTIVE", export_normals=True)
print("wrote", OUT)
if PREVIEW:
    for o in bpy.data.objects:
        if o.name.endswith("wheel_conical"): o.hide_render = True
    sc = bpy.context.scene; sc.render.engine = "BLENDER_WORKBENCH"; sc.render.resolution_x = 1400; sc.render.resolution_y = 900
    sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "MATERIAL"; sc.display.shading.show_cavity = True; sc.display.shading.show_object_outline = True
    sc.world = bpy.data.worlds.new("w"); sc.display.shading.background_type = "VIEWPORT"
    camd = bpy.data.cameras.new("cam"); camd.type = "ORTHO"; camd.ortho_scale = 0.95
    cam = bpy.data.objects.new("cam", camd); COL.objects.link(cam); sc.camera = cam
    cam.location = (0.55, -0.62, 0.42); cam.rotation_euler = (math.radians(62), 0, math.radians(41))
    sc.render.filepath = PREVIEW; bpy.ops.render.render(write_still=True)
    cam.location = (0.32, -0.36, -0.3); cam.rotation_euler = (math.radians(118), 0, math.radians(41)); camd.ortho_scale = 0.55
    sc.render.filepath = PREVIEW.replace(".png", "_under.png"); bpy.ops.render.render(write_still=True)
    camd.ortho_scale = 0.17; cam.location = (-0.208 + 0.12, -0.18, -0.12); cam.rotation_euler = (math.radians(105), 0, math.radians(34))
    sc.render.filepath = PREVIEW.replace(".png", "_truck.png"); bpy.ops.render.render(write_still=True)
    camd.ortho_scale = 0.88; cam.location = (0, -1, -0.03); cam.rotation_euler = (math.radians(90), 0, 0)
    sc.render.filepath = PREVIEW.replace(".png", "_side.png"); bpy.ops.render.render(write_still=True)
    camd.ortho_scale = 0.27; cam.location = (0.15, 0, -0.045); cam.rotation_euler = (math.radians(90), 0, math.radians(90))
    sc.render.filepath = PREVIEW.replace(".png", "_front.png"); bpy.ops.render.render(write_still=True)
    camd.ortho_scale = 0.3; cam.location = (0.3, -1, -0.03); cam.rotation_euler = (math.radians(90), 0, 0)
    sc.render.filepath = PREVIEW.replace(".png", "_side_nose.png"); bpy.ops.render.render(write_still=True)
