"""Knight of the Warriors set: an armoured rider in a great helm and tabard,
with a longsword. He rides the horse from horse.glb (the game seats him on
the horse's "saddle_seat").

    QPACKS=/tmp/qpacks blender -b -P tools/blender/knight.py -- <out.glb> [preview.png clip seconds]

Clips: ride (seated, reins), ride_attack (sword swing from the saddle),
fall (thrown down and dies), plus idle/walk/hit/death for on foot.
"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import common as C
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/knight.glb"

C.reset()
STEEL = C.material("steel", (0.42, 0.44, 0.48), metal=1.0, rough=0.3)
DARK = C.material("darksteel", (0.25, 0.25, 0.27), metal=1.0, rough=0.35)
ACCENT = C.material("accent", (0.78, 0.6, 0.18), metal=0.6, rough=0.35)
CLOTH = C.material("tabard", (0.85, 0.82, 0.72), rough=0.8)
LEATHER = C.material("leather", (0.22, 0.12, 0.06), rough=0.6)

arm, meshes = C.character("Male_Peasant", keep_hands=True)
P = lambda b, t=0.0: C.bone_point(arm, b, t)
C.full_plate(arm, meshes, STEEL, DARK, fauld=False)
# tabard over the breastplate, short skirt that splits over the saddle
C.shell(arm, "tabard_top", "spine_02", P("spine_01"), P("neck_01"), meshes, t0=0.0, t1=0.82, maxr=0.3,
        keep=lambda p: abs(p.x) < 0.2, gap=0.05, flare=0.0, mat=CLOTH, rings=8, segs=40, smooth=8)
C.skirt(arm, "tabard_skirt", P("spine_01").z + 0.02, P("pelvis").z - 0.3,
        [(0.2, 1.0), (0.24, 0.8), (0.27, 0.4), (0.3, 0.0)], CLOTH, legs=0.6)
belt = C.lathe("belt", [(0.2, 0.0), (0.21, 0.5), (0.2, 1.0)], Vector((0, P("pelvis").y, P("spine_01").z - 0.03)), Vector((0, P("pelvis").y, P("spine_01").z + 0.02)), segments=40, scale_xy=(1.0, 0.85))
belt.data.materials.append(LEATHER); C.attach(arm, belt, "spine_01")

# great helm: flat-topped bucket with an eye slit, crest plume in the side colour
hz = P("Head", 0.0); hy = hz.y + 0.005
helm = C.lathe("greathelm", [(0.0, 1.0), (0.1, 0.99), (0.13, 0.95), (0.135, 0.6), (0.13, 0.0), (0.12, -0.02)],
               Vector((0, hy, hz.z - 0.09)), Vector((0, hy, hz.z + 0.2)), segments=32, scale_xy=(1.0, 1.15))
helm.data.materials.append(STEEL); C.attach(arm, helm, "Head")
slit = C.lathe("eyeslit", [(0.004, 0.0), (0.004, 1.0)], Vector((-0.1, hy - 0.152, hz.z + 0.075)), Vector((0.1, hy - 0.152, hz.z + 0.075)), segments=6, scale_xy=(1.0, 2.5))
slit.data.materials.append(DARK); C.attach(arm, slit, "Head")
cross = C.lathe("helmcross", [(0.012, 0.0), (0.012, 1.0)], Vector((0, hy - 0.152, hz.z - 0.08)), Vector((0, hy - 0.152, hz.z + 0.16)), segments=6, scale_xy=(1.4, 0.6))
cross.data.materials.append(ACCENT); C.attach(arm, cross, "Head")
plume = C.lathe("plume", [(0.0, 0.0), (0.04, 0.15), (0.05, 0.5), (0.03, 0.9), (0.0, 1.0)],
                Vector((0, hy + 0.05, hz.z + 0.2)), Vector((0, hy + 0.32, hz.z + 0.36)), segments=16, scale_xy=(0.7, 1.4))
plume.data.materials.append(ACCENT); C.attach(arm, plume, "Head")

# longsword
h = P("hand_r", 0.6) + Vector((0, 0, -0.015))
parts = []
g = C.lathe("grip", [(0.014, 0.0), (0.016, 0.5), (0.014, 1.0)], h + Vector((0, 0.1, 0)), h + Vector((0, -0.06, 0)), segments=10); g.data.materials.append(LEATHER); parts.append(g)
p = C.lathe("pommel", [(0.0, 0), (0.028, 0.3), (0.028, 0.7), (0.0, 1)], h + Vector((0, 0.1, 0)), h + Vector((0, 0.15, 0)), segments=12); p.data.materials.append(ACCENT); parts.append(p)
gd = C.lathe("guard", [(0.0, 0), (0.016, 0.1), (0.016, 0.9), (0.0, 1)], h + Vector((0.14, -0.07, 0)), h + Vector((-0.14, -0.07, 0)), segments=10, scale_xy=(1, 0.8)); gd.data.materials.append(ACCENT); parts.append(gd)
bl = C.lathe("blade", [(0.035, 0.0), (0.03, 0.88), (0.0, 1.0)], h + Vector((0, -0.075, 0)), h + Vector((0, -0.95, 0)), segments=4, scale_xy=(1.0, 0.16)); bl.data.materials.append(STEEL); parts.append(bl)
C.attach(arm, C.join(parts, "longsword"), "hand_r")

clips = C.load_clips(arm, {
    "idle": "Idle_Loop", "walk": "Walk_Loop", "hit": "Hit_Chest", "death": "Death01",
    "base_sit": "Sitting_Idle_Loop", "fall": "Hit_Knockback",
})
pel = P("pelvis")
feet = {"foot_l": pel + Vector((0.3, -0.1, -0.62)), "foot_r": pel + Vector((-0.3, -0.1, -0.62))}
reins = {"hand_l": pel + Vector((0.12, -0.38, 0.3)), "hand_r": pel + Vector((-0.12, -0.38, 0.3))}
C.ik_clip(arm, "ride", clips["base_sit"], [(0.0, {**feet, **reins}), (2.0, {**feet, **reins})], length=2.0, follow="pelvis")
up = pel + Vector((-0.32, -0.05, 0.95)); down = pel + Vector((0.18, -0.6, 0.15))
C.ik_clip(arm, "ride_attack", clips["base_sit"], [
    (0.0, {**feet, **reins}),
    (0.35, {**feet, "hand_l": reins["hand_l"], "hand_r": up}),
    (0.55, {**feet, "hand_l": reins["hand_l"], "hand_r": up}),
    (0.75, {**feet, "hand_l": reins["hand_l"], "hand_r": down}),
    (1.3, {**feet, **reins}),
], length=1.4, follow="pelvis")
for tr in list(arm.animation_data.nla_tracks):
    if tr.name == "base_sit":
        arm.animation_data.nla_tracks.remove(tr)
bpy.data.actions.remove(clips["base_sit"])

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
