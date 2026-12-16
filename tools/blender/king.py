"""King of the Warriors set: bearded king in a long gold-trimmed coat, fur mantle,
crown and a massive two-handed sword.

    QPACKS=/tmp/qpacks blender -b -P tools/blender/king.py -- <out.glb> [preview.png clip seconds]

Clips: idle, walk (formal), run, attack (heavy sword combo), hit,
fear (in check: shrinks back, arms up, looking around),
yield (checkmate: drops to his knees, hands fall; the game drops his
sword and knocks the crown off to roll across the board).
"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import common as C
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/king.glb"

C.reset()
GOLD = C.material("accent", (0.85, 0.62, 0.2), metal=1.0, rough=0.25)
COAT = C.material("royal", (0.12, 0.2, 0.55), rough=0.5)          # side colour (royal blue / crimson)
FUR = C.material("fur", (0.93, 0.91, 0.86), rough=1.0)
GEM = C.material("gem", (0.6, 0.02, 0.05), metal=0.2, rough=0.1)
STEEL = C.material("steel", (0.62, 0.64, 0.68), metal=1.0, rough=0.22)
LEATHER = C.material("leather", (0.18, 0.09, 0.04), rough=0.6)

arm, meshes = C.character("Male_Peasant", keep_hands=True, hair="Hair_Beard")
for o in [m for m in meshes if "Legs" in m.name]:
    meshes.remove(o); bpy.data.objects.remove(o)
P = lambda b, t=0.0: C.bone_point(arm, b, t)
waist = P("spine_01").z + 0.02

# --- Long coat: torso + tails to the ankles, gold bands ---------------------
C.skirt(arm, "coat_tail", waist, 0.16,
        [(0.15, 1.0), (0.2, 0.92), (0.25, 0.78), (0.28, 0.6), (0.31, 0.35), (0.34, 0.08), (0.335, 0.0)], COAT)
C.skirt(arm, "coat_hem", 0.2, 0.16, [(0.335, 0.0), (0.345, 0.5), (0.335, 1.0)], GOLD)
C.shell(arm, "coat", "spine_02", P("spine_01"), P("neck_01"), meshes, t0=-0.12, t1=0.9, maxr=0.3,
        keep=lambda p: abs(p.x) < 0.19, gap=0.02, flare=0.0, mat=COAT, rings=10, segs=40, smooth=8)
for s in ("l", "r"):
    C.shell(arm, f"sleeve_{s}", f"upperarm_{s}", P(f"upperarm_{s}"), P(f"upperarm_{s}", 1), meshes, t0=0.0, t1=0.95, maxr=0.11, gap=0.02, flare=0.08, mat=COAT)
    C.shell(arm, f"cuff_{s}", f"lowerarm_{s}", P(f"lowerarm_{s}"), P(f"lowerarm_{s}", 1), meshes, t0=0.55, t1=0.8, maxr=0.09, gap=0.02, flare=0.2, mat=GOLD, rings=3)
belt = C.lathe("belt", [(0.15, 0.0), (0.16, 0.5), (0.15, 1.0)], Vector((0, P("pelvis").y, waist - 0.05)), Vector((0, P("pelvis").y, waist)), segments=40, scale_xy=(1.08, 0.9))
belt.data.materials.append(GOLD); C.attach(arm, belt, "spine_01")
# fur mantle over the shoulders
C.shell(arm, "mantle", "spine_03", P("spine_02"), P("Head"), meshes, t0=0.55, t1=0.88, maxr=0.34,
        keep=lambda p: abs(p.x) < 0.3, gap=0.035, flare=0.15, mat=FUR, rings=5, segs=40, smooth=8)

# --- Crown (one piece so the game can knock it off) ----------------------
hz = P("Head", 0.0)
crown = C.join(C.crown("crown", Vector((0, hz.y + 0.01, hz.z + 0.12)), 0.11, 0.11, points=6, mat=GOLD, gem=GEM), "crown")
C.attach(arm, crown, "Head")

# --- Great sword in the right hand (one piece so the game can drop it) ---
h = C.bone_point(arm, "hand_r", 0.6) + Vector((0, 0, -0.015))
parts = []
g = C.lathe("grip", [(0.016, 0.0), (0.018, 0.5), (0.016, 1.0)], h + Vector((0, 0.16, 0)), h + Vector((0, -0.07, 0)), segments=10); g.data.materials.append(LEATHER); parts.append(g)
p = C.lathe("pommel", [(0.0, 0), (0.035, 0.3), (0.035, 0.7), (0.0, 1)], h + Vector((0, 0.16, 0)), h + Vector((0, 0.22, 0)), segments=12); p.data.materials.append(GOLD); parts.append(p)
gd = C.lathe("guard", [(0.0, 0), (0.02, 0.1), (0.02, 0.9), (0.0, 1)], h + Vector((0.2, -0.08, 0)), h + Vector((-0.2, -0.08, 0)), segments=10, scale_xy=(1, 0.8)); gd.data.materials.append(GOLD); parts.append(gd)
bl = C.lathe("blade", [(0.05, 0.0), (0.045, 0.88), (0.0, 1.0)], h + Vector((0, -0.085, 0)), h + Vector((0, -1.15, 0)), segments=4, scale_xy=(1.0, 0.16)); bl.data.materials.append(STEEL); parts.append(bl)
sword = C.join(parts, "greatsword")
C.attach(arm, sword, "hand_r")

clips = C.load_clips(arm, {
    "idle": "Idle_Loop", "walk": "Walk_Formal_Loop", "run": "Jog_Fwd_Loop", "attack": "Sword_Heavy_Combo",
    "hit": "Hit_Chest", "base_fear": "Idle_No", "base_kneel": "Fixing_Kneeling",
})
head = P("Head", 0.5)
C.ik_clip(arm, "fear", clips["base_fear"], [
    (0.0, {"hand_l": None, "hand_r": None}),
    (0.3, {"hand_l": head + Vector((0.12, -0.25, -0.12)), "hand_r": head + Vector((-0.14, -0.22, -0.2))}),
    (1.2, {"hand_l": head + Vector((0.14, -0.27, -0.08)), "hand_r": head + Vector((-0.12, -0.24, -0.16))}),
    (2.0, {"hand_l": head + Vector((0.12, -0.25, -0.12)), "hand_r": head + Vector((-0.14, -0.22, -0.2))}),
], length=2.0, follow="spine_03")
C.ik_clip(arm, "yield", clips["base_kneel"], [
    (0.0, {"hand_l": None, "hand_r": None}),
    (0.6, {"hand_l": None, "hand_r": None}),
    (1.3, {"hand_l": P("thigh_l", 0.6) + Vector((0.05, -0.12, 0.25)), "hand_r": P("thigh_r", 0.6) + Vector((-0.05, -0.12, 0.25))}),
    (3.0, {"hand_l": P("thigh_l", 0.6) + Vector((0.05, -0.12, 0.25)), "hand_r": P("thigh_r", 0.6) + Vector((-0.05, -0.12, 0.25))}),
], length=3.0, follow="pelvis")
for n in ("base_fear", "base_kneel"):
    for tr in list(arm.animation_data.nla_tracks):
        if tr.name == n:
            arm.animation_data.nla_tracks.remove(tr)
    bpy.data.actions.remove(clips[n])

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
