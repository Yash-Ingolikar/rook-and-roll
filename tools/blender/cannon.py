"""Build the Warriors set cannon (the Rook) in Blender and export it as GLB.

Run headless:
    blender -b -P tools/blender/cannon.py -- <out.glb> [preview.png]

The cannon is made of separate named parts so the game can make it
shatter: barrel, cheek_L, cheek_R, transom, trail, axle, wheel_L, wheel_R,
bands. Wheels are separate objects so the game can spin them while the
cannon rolls. One board square is 1 unit; the cannon faces -Y in Blender,
which is +Z after glTF export (Y up). Everything is built from code, so it
is ours to publish (no third-party assets).
"""
import bpy, bmesh, math, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/cannon.glb"
PREVIEW = argv[1] if len(argv) > 1 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def mat(name, color, metal=0.0, rough=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    return m

BRONZE = mat("bronze", (0.62, 0.38, 0.14), metal=1.0, rough=0.32)
WOOD = mat("wood", (0.16, 0.07, 0.025), rough=0.65)
IRON = mat("iron", (0.08, 0.08, 0.09), metal=0.9, rough=0.45)
# "accent" is recoloured per side in the game (gold for White, red for Black).
ACCENT = mat("accent", (0.85, 0.65, 0.2), metal=0.6, rough=0.35)


def finish(obj, material, bevel=0.01, smooth=True, subsurf=0):
    obj.data.materials.append(material)
    if bevel:
        m = obj.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = 2
        m.limit_method = "ANGLE"
    if subsurf:
        s = obj.modifiers.new("subsurf", "SUBSURF")
        s.levels = subsurf
        s.render_levels = subsurf
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
        obj.data.use_auto_smooth = True if hasattr(obj.data, "use_auto_smooth") else None
        try:
            bpy.ops.object.select_all(action="DESELECT")
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
        except Exception:
            pass
    return obj


def lathe(name, profile, segments=48):
    """Revolve a (radius, y) profile around the Y axis."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        rings.append([bm.verts.new((r * math.cos(a), y, r * math.sin(a))) for r, y in profile])
    for i in range(segments):
        r0, r1 = rings[i], rings[(i + 1) % segments]
        for j in range(len(profile) - 1):
            bm.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    scene.collection.objects.link(obj)
    return obj


def box(name, size, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return o


def cyl(name, r, depth, loc, rot=(0, 0, 0), verts=32):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot, vertices=verts)
    o = bpy.context.object
    o.name = name
    return o

AXLE_Z = 0.17   # wheel radius: wheels touch the board at z = 0
TRUNNION = Vector((0, 0.02, 0.36))

# --- Barrel: muzzle at -Y, breech + cascabel knob at +Y -----------------
prof = [
    (0.0, 0.50), (0.035, 0.50), (0.05, 0.47), (0.04, 0.44),           # cascabel knob
    (0.06, 0.42), (0.115, 0.40), (0.125, 0.36), (0.125, 0.33),         # breech
    (0.118, 0.31), (0.118, 0.20), (0.128, 0.19), (0.128, 0.17),        # reinforce ring
    (0.11, 0.16), (0.095, -0.20), (0.103, -0.22), (0.103, -0.25),      # chase + ring
    (0.088, -0.27), (0.082, -0.36), (0.097, -0.40), (0.097, -0.43),    # muzzle swell
    (0.05, -0.43), (0.05, -0.30), (0.0, -0.30),                        # bore
]
barrel = lathe("barrel", prof)
barrel.location = TRUNNION + Vector((0, 0, 0))
barrel.rotation_euler = (math.radians(-6), 0, 0)  # slight upward tilt
finish(barrel, BRONZE, bevel=0, subsurf=1)
# trunnions (the pins it pivots on) join the barrel
t = cyl("trunnions", 0.032, 0.30, TRUNNION, rot=(0, math.radians(90), 0), verts=20)
finish(t, BRONZE, bevel=0.004)
t.parent = barrel
t.matrix_parent_inverse = barrel.matrix_world.inverted()
# decorative accent ring (side colour)
ring = lathe("accent_ring", [(0.13, 0.215), (0.132, 0.20), (0.132, 0.185), (0.13, 0.175)])
ring.location = barrel.location
ring.rotation_euler = barrel.rotation_euler
finish(ring, ACCENT, bevel=0)
ring.parent = barrel
ring.matrix_parent_inverse = barrel.matrix_world.inverted()

# --- Carriage cheeks: stepped side boards -------------------------------
def cheek(name, x):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    # side silhouette in (y, z): front high under trunnion, stepping down to the trail
    pts = [(-0.18, 0.12), (-0.18, 0.30), (-0.06, 0.38), (0.06, 0.38), (0.10, 0.32),
           (0.20, 0.30), (0.24, 0.24), (0.34, 0.22), (0.42, 0.14), (0.46, 0.04),
           (0.40, 0.02), (0.10, 0.10)]
    th = 0.045
    f = [bm.verts.new((x - th / 2, y, z)) for y, z in pts]
    b = [bm.verts.new((x + th / 2, y, z)) for y, z in pts]
    bm.faces.new(f)
    bm.faces.new(list(reversed(b)))
    n = len(pts)
    for i in range(n):
        bm.faces.new((f[i], f[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    return finish(o, WOOD, bevel=0.008)

cheek("cheek_L", -0.16)
cheek("cheek_R", 0.16)
finish(box("transom", (0.30, 0.10, 0.06), (0, -0.10, 0.16)), WOOD, bevel=0.008)
finish(box("trail", (0.30, 0.18, 0.04), (0, 0.38, 0.06), rot=(math.radians(-22), 0, 0)), WOOD, bevel=0.008)
# iron straps over the trunnions (cap squares) and bolts
for x in (-0.16, 0.16):
    finish(box(f"cap_{'L' if x < 0 else 'R'}", (0.055, 0.09, 0.02), (x, 0.02, 0.395)), IRON, bevel=0.005)
for x in (-0.19, 0.19):
    for y, z in ((-0.12, 0.22), (0.16, 0.26), (0.36, 0.16)):
        finish(cyl("bolt", 0.012, 0.012, (x, y, z), rot=(0, math.radians(90), 0), verts=10), IRON, bevel=0)

# --- Axle + spoked wheels ----------------------------------------------
finish(cyl("axle", 0.03, 0.50, (0, 0.0, AXLE_Z), rot=(0, math.radians(90), 0), verts=16), IRON, bevel=0.004)

def wheel(name, x):
    parts = []
    rim = cyl(name + "_rim", AXLE_Z, 0.05, (x, 0, AXLE_Z), rot=(0, math.radians(90), 0), verts=40)
    inner = cyl("cut", AXLE_Z - 0.03, 0.2, (x, 0, AXLE_Z), rot=(0, math.radians(90), 0), verts=40)
    mod = rim.modifiers.new("hole", "BOOLEAN")
    mod.object = inner
    mod.operation = "DIFFERENCE"
    bpy.context.view_layer.objects.active = rim
    bpy.ops.object.modifier_apply(modifier="hole")
    bpy.data.objects.remove(inner)
    finish(rim, WOOD, bevel=0.006)
    tyre = cyl(name + "_tyre", AXLE_Z + 0.004, 0.054, (x, 0, AXLE_Z), rot=(0, math.radians(90), 0), verts=40)
    inner = cyl("cut", AXLE_Z - 0.008, 0.2, (x, 0, AXLE_Z), rot=(0, math.radians(90), 0), verts=40)
    mod = tyre.modifiers.new("hole", "BOOLEAN")
    mod.object = inner
    mod.operation = "DIFFERENCE"
    bpy.context.view_layer.objects.active = tyre
    bpy.ops.object.modifier_apply(modifier="hole")
    bpy.data.objects.remove(inner)
    finish(tyre, IRON, bevel=0.003)
    hub = cyl(name + "_hub", 0.045, 0.09, (x, 0, AXLE_Z), rot=(0, math.radians(90), 0), verts=20)
    finish(hub, ACCENT, bevel=0.008)
    parts += [tyre, hub]
    for i in range(10):
        a = 2 * math.pi * i / 10
        s = cyl(name + f"_spoke{i}", 0.011, AXLE_Z - 0.04, (x, 0, AXLE_Z), verts=8)
        s.rotation_euler = (a, 0, 0)
        s.location = (x, -math.sin(a) * (AXLE_Z / 2), AXLE_Z + math.cos(a) * (AXLE_Z / 2))
        finish(s, WOOD, bevel=0)
        parts.append(s)
    # join into one object whose origin sits on the axle, so it spins in place
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    rim.select_set(True)
    bpy.context.view_layer.objects.active = rim
    for p in parts + [rim]:
        bpy.context.view_layer.objects.active = p
        for m in list(p.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.view_layer.objects.active = rim
    bpy.ops.object.join()
    rim.name = name
    bpy.context.scene.cursor.location = (x, 0, AXLE_Z)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return rim

wheel("wheel_L", -0.25)
wheel("wheel_R", 0.25)

# Group the loose bolts/caps into "bands" so the shatter has fewer pieces.
bpy.ops.object.select_all(action="DESELECT")
loose = [o for o in scene.objects if o.name.startswith(("bolt", "cap_"))]
for o in loose:
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
bpy.context.view_layer.objects.active = loose[0]
bpy.ops.object.join()
loose[0].name = "bands"

# Root empty: the game moves this; children are the shatter pieces.
root = bpy.data.objects.new("cannon", None)
scene.collection.objects.link(root)
for o in list(scene.objects):
    if o is not root and o.parent is None and o.type == "MESH":
        o.parent = root

tris = 0
dg = bpy.context.evaluated_depsgraph_get()
for o in scene.objects:
    if o.type == "MESH":
        e = o.evaluated_get(dg)
        tris += sum(len(p.vertices) - 2 for p in e.data.polygons)
print(f"CANNON_TRIS {tris}")

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=True,
                          export_draco_mesh_compression_enable=False)
print("EXPORTED", OUT)

if PREVIEW:
    # Studio preview render (not shipped): ground, three lights, camera at 3/4 view.
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, 0))
    g = bpy.context.object
    g.data.materials.append(mat("ground", (0.12, 0.07, 0.035), rough=0.8))
    for loc, e in (((2, -2, 3), 600), ((-2.5, -1, 2), 250), ((0, 3, 2), 300)):
        bpy.ops.object.light_add(type="AREA", location=loc)
        l = bpy.context.object
        l.data.energy = e
        l.data.size = 2
        l.rotation_euler = (Vector((0, 0, 0.25)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.object.camera_add(location=(1.15, -1.25, 0.75))
    cam = bpy.context.object
    cam.rotation_euler = (Vector((0, 0.02, 0.22)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 50
    scene.camera = cam
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.78, 0.82, 1)
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 96
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 900
    scene.render.resolution_y = 700
    scene.render.filepath = PREVIEW
    bpy.ops.render.render(write_still=True)
    print("RENDERED", PREVIEW)
