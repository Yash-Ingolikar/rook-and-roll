"""War horse for the Knight: the Quaternius Farm Animals horse (CC0), smoothed,
scaled to the riders, with a saddle and a side-colour caparison.

    QPACKS=/tmp/qpacks blender -b -P tools/blender/horse.py -- <out.glb> [preview.png clip seconds]

Clips: idle, walk, run (gallop), jump, death, rear (rears up, for when its
rider falls before it bolts). An empty "saddle_seat" on the Torso bone marks
where the rider's hips go.
"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import common as C
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/horse.glb"
SCALE = 0.3             # back at about 1.6 m, next to 1.85 m riders

C.reset()
bpy.ops.import_scene.fbx(filepath=f"{C.QP}/farm/FBX/Horse.fbx")
arm = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
body = [o for o in bpy.data.objects if o.type == "MESH"][0]
arm.name = "horse"; body.name = "horse_body"
arm.scale = (SCALE,) * 3
# the FBX takes also key the armature object itself (scale 1): drop those channels
for a in bpy.data.actions:
    for fc in list(a.fcurves):
        if not fc.data_path.startswith("pose.bones"):
            a.fcurves.remove(fc)
bpy.context.view_layer.update()
for i in range(len(body.data.materials)):
    body.data.materials[i] = C.material("horse_coat" if i == 0 else "horse_mane", (0.1, 0.05, 0.022) if i == 0 else (0.02, 0.015, 0.01), rough=0.7)
for s in body.material_slots:
    s.link = "DATA"
bpy.ops.object.select_all(action="DESELECT"); body.select_set(True); bpy.context.view_layer.objects.active = body
body.data.use_auto_smooth = False
for name in ("sharp_edge", "Col"):
    if name in body.data.attributes:
        body.data.attributes.remove(body.data.attributes[name])
sub = body.modifiers.new("smooth", "SUBSURF"); sub.levels = sub.render_levels = 1
bpy.context.view_layer.objects.active = body
bpy.ops.object.modifier_move_to_index(modifier="smooth", index=0)
for p in body.data.polygons:
    p.use_smooth = True

bp = lambda b, t=0.0: arm.matrix_world @ arm.data.bones[b].head_local.lerp(arm.data.bones[b].tail_local, t)
torso, hips = bp("Torso"), bp("Hips")
# measure the barrel from the mesh: top of the back and half-width around the saddle
_vs = [body.matrix_world @ v.co for v in body.data.vertices]
_band = [v for v in _vs if torso.y - 0.45 < v.y < hips.y + 0.15]
top = max(v.z for v in _band if abs(v.x) < 0.12) + 0.015
half = max(abs(v.x) for v in _band if v.z > top - 0.5)
print("BARREL", round(top, 3), round(half, 3))
CLOTH = C.material("tabard", (0.86, 0.82, 0.74), rough=0.8)     # side colour
GOLD = C.material("accent", (0.85, 0.62, 0.2), metal=1.0, rough=0.3)
LEATHER = C.material("leather", (0.2, 0.1, 0.04), rough=0.55)

# caparison: cloth over the back, hanging down both flanks
cy0, cy1 = torso.y - 0.45, hips.y + 0.15
def drape(i, j):
    y = cy0 + (cy1 - cy0) * j
    a = (i - 0.5) * math.pi * 1.1             # -100..100 degrees around the barrel
    rx, rz = half + 0.03, 0.32
    x = math.sin(a) * rx
    z = top - rz + math.cos(a) * rz
    if abs(a) > 1.3:                          # below the widest point the cloth hangs straight down
        x = math.copysign(rx, a); z = top - rz - (abs(a) - 1.3) * 0.5
    return (x, y, z)
cap = C.grid("caparison", 12, 10, drape)
cap.data.materials.append(CLOTH)
C.skin_to(arm, cap, lambda p: {"Torso": max(0.0, min(1.0, (hips.y - p.y) / (hips.y - torso.y))), "Hips": max(0.0, min(1.0, (p.y - torso.y) / (hips.y - torso.y)))})
so = cap.modifiers.new("solid", "SOLIDIFY"); so.thickness = 0.012
bpy.context.view_layer.objects.active = cap
bpy.ops.object.modifier_move_up(modifier="solid")
trim = C.grid("caparison_trim", 1, 10, lambda i, j: (Vector(drape(0, j)) + Vector((0, 0, -0.04 * (1 - i)))) )
trim2 = C.grid("caparison_trim2", 1, 10, lambda i, j: (Vector(drape(1, j)) + Vector((0, 0, -0.04 * (1 - i)))) )
for t in (trim, trim2):
    t.data.materials.append(GOLD)
    C.skin_to(arm, t, lambda p: {"Torso": 0.5, "Hips": 0.5})

# saddle (rigid on the Torso bone) and the rider's seat marker
seat = Vector((0, torso.y + 0.12, top + 0.02))
saddle = C.lathe("saddle", [(0.0, 0.0), (0.17, 0.05), (0.2, 0.4), (0.19, 0.8), (0.12, 1.0), (0.0, 1.0)],
                 seat + Vector((0, -0.28, -0.03)), seat + Vector((0, 0.24, 0.02)), segments=16, scale_xy=(1.0, 0.35))
saddle.data.materials.append(LEATHER)
pommel = C.lathe("saddle_pommel", [(0.0, 0.0), (0.05, 0.2), (0.04, 0.8), (0.0, 1.0)], seat + Vector((0, -0.25, 0.0)), seat + Vector((0, -0.29, 0.14)), segments=10)
pommel.data.materials.append(GOLD)
C.attach(arm, saddle, "Torso"); C.attach(arm, pommel, "Torso")
mark = bpy.data.objects.new("saddle_seat", None); bpy.context.scene.collection.objects.link(mark)
mark.location = seat + Vector((0, 0, 0.06)); C.attach(arm, mark, "Torso")

# clips: rename, and make a short "rear" clip from the jump take-off
names = {"Idle": "idle", "Walk": "walk", "Run": "run", "Jump": "jump", "Death": "death"}
arm.animation_data_create()
for a in list(bpy.data.actions):
    short = a.name.split("|")[-1]
    if short in names:
        a.name = names[short]
        C.add_clip(arm, a)
    else:
        bpy.data.actions.remove(a)
rear = bpy.data.actions["jump"].copy(); rear.name = "rear"
for fc in rear.fcurves:     # hold the take-off pose: keep the first 60% of the jump, slowed down
    for kp in fc.keyframe_points:
        kp.co[0] *= 1.6; kp.handle_left[0] *= 1.6; kp.handle_right[0] *= 1.6
C.add_clip(arm, rear)
arm.animation_data.action = None

if len(argv) >= 4:
    arm.animation_data.action = bpy.data.actions[argv[2]]
    bpy.context.scene.frame_set(round(float(argv[3]) * bpy.context.scene.render.fps))
    C.studio(target_z=1.0, cam=tuple(map(float, os.environ.get("CAM", "3.2,-3.2,1.8").split(","))))
    C.render(argv[1])
else:
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_animations=True,
                              export_nla_strips=True, export_apply=False)
    print("EXPORTED", OUT)
