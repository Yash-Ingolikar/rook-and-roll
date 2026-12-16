"""Bishop of the Warriors set: a hooded archer with a longbow and quiver.

    QPACKS=/tmp/qpacks blender -b -P tools/blender/archer.py -- <out.glb> [preview.png clip seconds]

Custom clips made here with IK on top of library clips:
  shoot      raise the bow, draw to the cheek, release (string + arrow are drawn by the game)
  surrender  the bow is gone (it snaps in the game): drops to his knees, hands up
The bow is two halves (bow_top, bow_bottom) so the game can snap it.
"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import common as C
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/archer.glb"

C.reset()
WOOD = C.material("bowwood", (0.28, 0.14, 0.05), rough=0.5)
LEATHER = C.material("leather", (0.2, 0.11, 0.05), rough=0.6)
ACCENT = C.material("accent", (0.78, 0.6, 0.18), metal=0.6, rough=0.35)
FEATHER = C.material("tabard", (0.85, 0.82, 0.72), rough=0.8)

arm, meshes = C.character("Male_Ranger", keep_hands=True)
P = lambda b, t=0.0: C.bone_point(arm, b, t)

# --- Quiver on the back with arrows --------------------------------------
back = P("spine_03", 0.5) + Vector((0.08, 0.16, 0.0))
q = C.lathe("quiver", [(0.0, 0.0), (0.055, 0.02), (0.06, 0.5), (0.065, 0.97), (0.06, 1.0)],
            back + Vector((0.12, 0.0, -0.28)), back + Vector((-0.1, 0.02, 0.22)), segments=14)
q.data.materials.append(LEATHER); C.attach(arm, q, "spine_03")
for i in range(4):
    off = Vector(((i % 2) * 0.03 - 0.015, (i // 2) * 0.03 - 0.015, 0))
    shaft = C.lathe(f"q_arrow{i}", [(0.006, 0), (0.006, 1)], back + Vector((-0.1, 0.02, 0.2)) + off, back + Vector((-0.16, 0.025, 0.36)) + off, segments=6)
    shaft.data.materials.append(WOOD); C.attach(arm, shaft, "spine_03")
    fl = C.lathe(f"q_fletch{i}", [(0.0, 0), (0.02, 0.2), (0.02, 0.8), (0.0, 1)], back + Vector((-0.14, 0.024, 0.3)) + off, back + Vector((-0.17, 0.026, 0.38)) + off, segments=3)
    fl.data.materials.append(FEATHER); C.attach(arm, fl, "spine_03")
# loose arrow the game clones for each shot (not attached; game hides it)
arrow = C.lathe("arrow_prop", [(0.0, 0.0), (0.012, 0.03), (0.005, 0.06), (0.005, 0.85), (0.018, 0.9), (0.018, 0.98), (0.0, 1.0)],
                Vector((0, -0.4, 3)), Vector((0, 0.4, 3)), segments=6)
arrow.data.materials.append(WOOD)

clips = C.load_clips(arm, {
    "idle": "Idle_Loop", "walk": "Walk_Loop", "run": "Jog_Fwd_Loop", "hit": "Hit_Chest",
    "death": "Death01", "kneel": "Fixing_Kneeling", "salute": "Yes",
})
# Rest-pose positions (faces -Y), carried with the chest. The idle clip sits the
# chest about 0.2 lower than the rest pose, so targets are set that much higher.
bow_out = (0.24, -0.42, 1.64)      # bow arm straight out in front
nock = (0.17, -0.32, 1.64)         # string hand on the string, next to the bow hand
cheek = (0.0, -0.06, 1.72)       # full draw: string hand at the cheek
flick = (-0.12, 0.08, 1.72)        # release: hand flies back
C.ik_clip(arm, "shoot", clips["idle"], [
    (0.0, {"hand_l": None, "hand_r": None}),
    (0.25, {"hand_l": bow_out, "hand_r": nock}),
    (0.75, {"hand_l": bow_out, "hand_r": cheek}),
    (0.95, {"hand_l": bow_out, "hand_r": cheek}),
    (1.02, {"hand_l": bow_out, "hand_r": flick}),
    (1.35, {"hand_l": bow_out, "hand_r": flick}),
    (1.7, {"hand_l": None, "hand_r": None}),
], length=1.8)
up_l, up_r = (0.28, -0.12, 1.92), (-0.28, -0.12, 1.92)
C.ik_clip(arm, "surrender", clips["kneel"], [
    (0.0, {"hand_l": None, "hand_r": None}),
    (0.5, {"hand_l": None, "hand_r": None}),
    (1.1, {"hand_l": up_l, "hand_r": up_r}),
    (2.6, {"hand_l": up_l, "hand_r": up_r}),
], length=2.6)

# --- Longbow: built in the full-draw pose, upright, then tied to the left hand
arm.animation_data.action = bpy.data.actions["shoot"]
bpy.context.scene.frame_set(round(0.85 * bpy.context.scene.render.fps))
pbh = arm.pose.bones["hand_l"]
h = arm.matrix_world @ pbh.head.lerp(pbh.tail, 0.7)
def limb(name, sign):
    pts = [h, h + Vector((0, 0.03, sign * 0.3)), h + Vector((0, 0.1, sign * 0.55)), h + Vector((0, 0.08, sign * 0.62))]
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    sp = cu.splines.new("NURBS"); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1)
    sp.use_endpoint_u = True; sp.order_u = 3
    cu.bevel_depth = 0.014; cu.bevel_resolution = 2; cu.resolution_u = 8
    o = bpy.data.objects.new(name, cu); bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.object
    o.data.materials.append(WOOD)
    for poly in o.data.polygons:
        poly.use_smooth = True
    return C.attach(arm, o, "hand_l")
limb("bow_top", 1)
limb("bow_bottom", -1)
grip = C.lathe("bow_grip", [(0.02, 0), (0.024, 0.5), (0.02, 1)], h + Vector((0, 0, -0.06)), h + Vector((0, 0, 0.06)), segments=10)
grip.data.materials.append(LEATHER); C.attach(arm, grip, "hand_l")
for name, sgn in (("tip_top", 1), ("tip_bottom", -1)):   # nocks the game ties the string to
    e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e)
    e.location = h + Vector((0, 0.08, sgn * 0.62)); C.attach(arm, e, "hand_l")
arm.animation_data.action = None
bpy.context.scene.frame_set(0)

if len(argv) >= 4:
    act = bpy.data.actions[argv[2]]
    arm.animation_data.action = act
    bpy.context.scene.frame_set(round(float(argv[3]) * bpy.context.scene.render.fps))
    C.studio(cam=tuple(map(float, os.environ.get("CAM", "1.6,-3.2,1.5").split(","))))
    C.render(argv[1])
else:
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_animations=True,
                              export_nla_strips=True, export_apply=False)
    print("EXPORTED", OUT)
