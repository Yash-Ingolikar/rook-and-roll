"""Queen of the Warriors set: crowned queen in a long gown and cape, with a potion.

    QPACKS=/tmp/qpacks blender -b -P tools/blender/queen.py -- <out.glb> [preview.png clip seconds]

Clips: idle, walk (formal, elegant), run, attack (overhand potion throw),
hit, death (hands to her head as she screams and falls; the game turns
her to dust). The potion (potion, potion_liquid) is in her right hand;
the game hides it and throws a copy.
"""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import common as C
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "/tmp/queen.glb"

C.reset()
GOLD = C.material("accent", (0.85, 0.62, 0.2), metal=1.0, rough=0.25)
GOWN = C.material("tabard", (0.86, 0.82, 0.74), rough=0.6)          # side colour
TRIM = C.material("trim", (0.95, 0.92, 0.86), rough=0.5)
GEM = C.material("gem", (0.6, 0.02, 0.05), metal=0.2, rough=0.1)
GLASS = C.material("glass", (0.8, 0.95, 0.9), rough=0.05)
GLASS.node_tree.nodes["Principled BSDF"].inputs["Transmission Weight" if "Transmission Weight" in GLASS.node_tree.nodes["Principled BSDF"].inputs else "Transmission"].default_value = 0.85
LIQ = C.material("potion_liquid", (0.25, 1.0, 0.35), rough=0.2)
b = LIQ.node_tree.nodes["Principled BSDF"]
b.inputs["Emission Color" if "Emission Color" in b.inputs else "Emission"].default_value = (0.2, 1.0, 0.3, 1)
b.inputs["Emission Strength"].default_value = 2.0

arm, meshes = C.character("Female_Peasant", body="Female", keep_hands=True, hair="Hair_Long")
# The gown hides the legs, so drop them: nothing can poke through the skirt.
for o in [m for m in meshes if "Legs" in m.name or "Feet" in m.name]:
    meshes.remove(o); bpy.data.objects.remove(o)
P = lambda b, t=0.0: C.bone_point(arm, b, t)
pel, hipL, hipR = P("pelvis"), P("thigh_l"), P("thigh_r")
waist_z = P("spine_01").z + 0.02
floor = 0.01
cx, cy = 0.0, pel.y

# --- Gown: a full skirt from the waist to the floor, skinned so it sways with the legs
prof = [(0.14, 1.0), (0.2, 0.93), (0.27, 0.8), (0.31, 0.65), (0.35, 0.45), (0.39, 0.2), (0.42, 0.03), (0.41, 0.0)]
skirt = C.lathe("gown", prof, Vector((cx, cy, floor)), Vector((cx, cy, waist_z)), segments=48, scale_xy=(1.0, 0.9))
skirt.data.materials.append(GOWN)
bpy.context.view_layer.update()
bpy.ops.object.select_all(action="DESELECT"); skirt.select_set(True); bpy.context.view_layer.objects.active = skirt
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
hip_z = hipL.z
def gown_w(p):
    t = max(0.0, min(1.0, (hip_z - p.z) / (hip_z - floor)))      # 0 at hips, 1 at the hem
    side = max(-1.0, min(1.0, p.x / 0.2))
    k = 0.38 * min(1.0, t * 1.4)
    w = {"pelvis": 1.0 - k}
    wl = max(0.0, min(1.0, (side + 0.35) / 0.7))
    w["thigh_l"] = k * wl
    w["thigh_r"] = k * (1 - wl)
    if t <= 0:
        w = {"pelvis": 1.0} if p.z < waist_z - 0.05 else {"spine_01": 1.0}
    return w
C.skin_to(arm, skirt, gown_w)
so = skirt.modifiers.new("solid", "SOLIDIFY"); so.thickness = 0.008
bpy.context.view_layer.objects.active = skirt
bpy.ops.object.modifier_move_up(modifier="solid")
hem = C.lathe("hem", [(0.38, 0.0), (0.39, 0.4), (0.38, 1.0)], Vector((cx, cy, floor)), Vector((cx, cy, floor + 0.05)), segments=48, scale_xy=(1.0, 0.9))
hem.data.materials.append(GOLD)
bpy.ops.object.select_all(action="DESELECT"); hem.select_set(True); bpy.context.view_layer.objects.active = hem
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
C.skin_to(arm, hem, gown_w)
# belt of gold at the waist
belt = C.lathe("belt", [(0.135, 0.0), (0.145, 0.5), (0.135, 1.0)], Vector((cx, cy, waist_z - 0.035)), Vector((cx, cy, waist_z + 0.01)), segments=40, scale_xy=(1.05, 0.85))
belt.data.materials.append(GOLD); C.attach(arm, belt, "spine_01")
# bodice over the blouse
C.shell(arm, "bodice", "spine_02", P("spine_01"), P("neck_01"), meshes, t0=-0.1, t1=0.7, maxr=0.3,
        keep=lambda p: abs(p.x) < 0.16, gap=0.026, flare=0.0, mat=GOWN, rings=8, segs=40, smooth=10)

C.shell(arm, "bodice_trim", "spine_02", P("spine_01"), P("neck_01"), meshes, t0=0.64, t1=0.72, maxr=0.3,
        keep=lambda p: abs(p.x) < 0.16, gap=0.034, flare=0.0, mat=GOLD, rings=2, segs=40, smooth=10)

# --- Cape from the shoulders, falling behind to the floor ----------------
sh = P("spine_03", 1.0)
def cape_at(i, j):
    x = (j - 0.5) * (0.36 + 0.3 * i)
    z = sh.z + 0.02 - i * (sh.z - floor - 0.04)
    y = sh.y + 0.13 + 0.16 * i + 0.04 * math.cos((j - 0.5) * math.pi) * (1 - i)
    return (x, y, z)
cape = C.grid("cape", 14, 12, cape_at)
cape.data.materials.append(GOWN)
def cape_w(p):
    t = max(0.0, min(1.0, (sh.z - p.z) / (sh.z - floor)))
    if t < 0.3:
        return {"spine_03": 1.0 - t, "spine_02": t}
    return {"spine_02": max(0.0, 0.6 - t), "pelvis": 0.4 + 0.3 * t, "thigh_l": 0.15 * t * (p.x > 0), "thigh_r": 0.15 * t * (p.x <= 0)}
C.skin_to(arm, cape, cape_w)
s2 = cape.modifiers.new("solid", "SOLIDIFY"); s2.thickness = 0.01
bpy.context.view_layer.objects.active = cape
bpy.ops.object.modifier_move_up(modifier="solid")

# --- Crown ---------------------------------------------------------------
hz = P("Head", 0.0)
for part in C.crown("crown", Vector((0, hz.y + 0.01, hz.z + 0.13)), 0.1, 0.085, points=8, mat=GOLD, gem=GEM):
    C.attach(arm, part, "Head")

# --- Potion in the right hand --------------------------------------------
hr = P("hand_r", 0.75) + Vector((0, -0.03, -0.03))
flask = C.lathe("potion", [(0.0, 0.0), (0.04, 0.1), (0.055, 0.35), (0.045, 0.6), (0.016, 0.72), (0.016, 0.92), (0.02, 1.0)],
                hr - Vector((0, 0, 0.06)), hr + Vector((0, 0, 0.09)), segments=16)
flask.data.materials.append(GLASS)
liq = C.lathe("potion_liquid", [(0.0, 0.0), (0.035, 0.1), (0.048, 0.35), (0.038, 0.55), (0.0, 0.58)],
              hr - Vector((0, 0, 0.055)), hr + Vector((0, 0, 0.09)), segments=12)
liq.data.materials.append(LIQ)
for o in (flask, liq):
    C.attach(arm, o, "hand_r")

clips = C.load_clips(arm, {
    "idle": "Idle_Loop", "walk": "Walk_Formal_Loop", "run": "Jog_Fwd_Loop", "attack": "OverhandThrow",
    "spell": "Spell_Simple_Shoot", "hit": "Hit_Chest", "fall": "Death01",
})
head = P("Head", 0.5)
C.ik_clip(arm, "death", clips["fall"], [
    (0.0, {"hand_l": None, "hand_r": None}),
    (0.25, {"hand_l": head + Vector((0.11, -0.06, 0.0)), "hand_r": head + Vector((-0.11, -0.06, 0.0))}),
    (1.0, {"hand_l": head + Vector((0.1, -0.07, 0.03)), "hand_r": head + Vector((-0.1, -0.07, 0.03))}),
    (1.4, {"hand_l": None, "hand_r": None}),
], length=clips["fall"].frame_range[1] / bpy.context.scene.render.fps, follow="Head")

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
