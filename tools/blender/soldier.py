"""Pawn of the Warriors set: a fully armoured foot soldier with sword and shield.

    QPACKS=/tmp/qpacks blender -b -P tools/blender/soldier.py -- <out.glb> [preview.png clip frame]
"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import common as C
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/soldier.glb"

C.reset()
STEEL = C.material("steel", (0.42, 0.44, 0.48), metal=1.0, rough=0.33)
DARK = C.material("darksteel", (0.25, 0.25, 0.27), metal=1.0, rough=0.35)
LEATHER = C.material("leather", (0.22, 0.12, 0.06), rough=0.6)
ACCENT = C.material("accent", (0.78, 0.6, 0.18), metal=0.6, rough=0.35)   # side colour
CLOTH = C.material("tabard", (0.85, 0.82, 0.72), rough=0.8)                 # side colour

arm, meshes = C.character("Male_Peasant", keep_hands=True)
clothes = [m for m in meshes if m.name != "skin"]

src = meshes
P = lambda b, t=0.0: C.bone_point(arm, b, t)
torso = lambda p: abs(p.x) < 0.2
C.shell(arm, "breastplate", "spine_03", P("spine_01"), P("neck_01"), src, t0=0.42, t1=0.97, maxr=0.3, keep=torso, gap=0.02, mat=STEEL, rings=12, segs=40)
C.shell(arm, "plackart", "spine_01", P("spine_01"), P("neck_01"), src, t0=0.0, t1=0.5, maxr=0.3, keep=torso, gap=0.03, mat=STEEL, rings=6, segs=40)
hip = P("pelvis")
C.shell(arm, "fauld", "pelvis", hip + Vector((0, 0, 0.12)), hip + Vector((0, 0, -0.08)), src, maxr=0.3, keep=lambda p: abs(p.x) < 0.25, gap=0.015, flare=0.06, mat=DARK, rings=5, segs=40)
for s in ("l", "r"):
    C.shell(arm, f"rerebrace_{s}", f"upperarm_{s}", P(f"upperarm_{s}"), P(f"upperarm_{s}", 1), src, t0=-0.05, t1=0.75, maxr=0.11, gap=0.02, flare=0.15, mat=STEEL)
    C.shell(arm, f"vambrace_{s}", f"lowerarm_{s}", P(f"lowerarm_{s}"), P(f"lowerarm_{s}", 1), src, t0=0.2, t1=0.9, maxr=0.09, gap=0.012, flare=0.12, mat=STEEL)
    C.shell(arm, f"cuisse_{s}", f"thigh_{s}", P(f"thigh_{s}"), P(f"thigh_{s}", 1), src, t0=0.12, t1=0.7, maxr=0.11, gap=0.008, mat=STEEL)
    C.shell(arm, f"greave_{s}", f"calf_{s}", P(f"calf_{s}"), P(f"calf_{s}", 1), src, t0=0.05, t1=0.6, maxr=0.11, gap=0.012, flare=0.1, mat=STEEL)

# --- Helmet (kettle-style with brim, nose guard and side-colour plume) ---
hz = C.bone_point(arm, "Head", 0.0)
top = Vector((0, hz.y - 0.0, hz.z + 0.25))
helm = C.lathe("helmet", [(0.0, 1.0), (0.05, 0.98), (0.09, 0.9), (0.115, 0.75), (0.125, 0.55),
                          (0.127, 0.35), (0.128, 0.30), (0.16, 0.27), (0.165, 0.25), (0.13, 0.26), (0.12, 0.30)],
               Vector((0, hz.y + 0.005, hz.z - 0.05)), Vector((0, hz.y + 0.005, hz.z + 0.25)), segments=40, scale_xy=(1.0, 1.12))
helm.data.materials.append(STEEL)
sub = helm.modifiers.new("s", "SUBSURF"); sub.levels = 1; sub.render_levels = 1
C.attach(arm, helm, "Head")
crest = C.lathe("plume", [(0.0, 0.0), (0.03, 0.15), (0.035, 0.5), (0.02, 0.9), (0.0, 1.0)],
                Vector((0, hz.y + 0.12, hz.z + 0.17)), Vector((0, hz.y - 0.16, hz.z + 0.26)), segments=16, scale_xy=(0.6, 1.6))
crest.data.materials.append(ACCENT)
C.attach(arm, crest, "Head")
nose = C.lathe("noseguard", [(0.012, 0.0), (0.016, 0.5), (0.01, 1.0)],
               Vector((0, hz.y - 0.135, hz.z + 0.12)), Vector((0, hz.y - 0.14, hz.z - 0.02)), segments=8, scale_xy=(1.4, 0.6))
nose.data.materials.append(STEEL)
C.attach(arm, nose, "Head")

# --- Sword in the right hand: blade points forward (-Y) in the T-pose ---
h = C.bone_point(arm, "hand_r", 0.6) + Vector((0, 0, -0.015))
grip = C.lathe("grip", [(0.014, 0.0), (0.016, 0.5), (0.014, 1.0)], h + Vector((0, 0.08, 0)), h + Vector((0, -0.06, 0)), segments=10)
grip.data.materials.append(LEATHER)
pommel = C.lathe("pommel", [(0.0, 0), (0.025, 0.3), (0.025, 0.7), (0.0, 1)], h + Vector((0, 0.08, 0)), h + Vector((0, 0.12, 0)), segments=12)
pommel.data.materials.append(ACCENT)
guard = C.lathe("guard", [(0.0, 0), (0.016, 0.1), (0.016, 0.9), (0.0, 1)], h + Vector((0.12, -0.07, 0)), h + Vector((-0.12, -0.07, 0)), segments=10, scale_xy=(1, 0.8))
guard.data.materials.append(ACCENT)
blade = C.lathe("blade", [(0.03, 0.0), (0.028, 0.85), (0.0, 1.0)], h + Vector((0, -0.075, 0)), h + Vector((0, -0.78, 0)), segments=4, scale_xy=(1.0, 0.18))
blade.data.materials.append(STEEL)
for o in (grip, pommel, guard, blade):
    C.attach(arm, o, "hand_r")

# --- Round shield on the outside of the left forearm -----------------------
fa = C.bone_point(arm, "lowerarm_l", 0.55) + Vector((0, 0, 0.065))
up = fa + Vector((0, 0, 0.03))
shield = C.lathe("shield", [(0.0, 1.0), (0.12, 0.85), (0.24, 0.45), (0.26, 0.0)], fa, up, segments=40)
shield.data.materials.append(CLOTH)
rim = C.lathe("shield_rim", [(0.25, 0.0), (0.272, 0.1), (0.275, 0.6), (0.26, 0.9)], fa - Vector((0, 0, 0.005)), up, segments=40)
rim.data.materials.append(STEEL)
boss = C.lathe("boss", [(0.0, 1.0), (0.04, 0.8), (0.06, 0.3), (0.07, 0.0)], up - Vector((0, 0, 0.002)), up + Vector((0, 0, 0.05)), segments=20)
boss.data.materials.append(ACCENT)
for o in (shield, rim, boss):
    C.attach(arm, o, "lowerarm_l")

clips = C.load_clips(arm, {
    "idle": "Idle_Shield_Loop", "walk": "Walk_Loop", "run": "Sprint_Loop",
    "attack": "Sword_Regular_Combo", "attack_heavy": "Sword_Heavy_Combo",
    "hit": "Hit_Chest", "death": "Death01", "kneel": "Fixing_Kneeling", "salute": "Yes",
})

if len(argv) >= 4:
    arm.animation_data.action = clips[argv[2]]
    bpy.context.scene.frame_set(int(argv[3]))
    C.studio(cam=(2.2, -3.0, 1.4))
    C.render(argv[1])
else:
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_animations=True,
                              export_nla_strips=True, export_apply=False)
    print("EXPORTED", OUT)
