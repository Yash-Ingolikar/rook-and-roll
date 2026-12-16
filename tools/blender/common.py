"""Shared helpers for building the Warriors set in headless Blender.

Characters are a Quaternius Universal Base Character (CC0) with a free
Quaternius outfit (CC0) plus armour, crowns and props made here in code.
Pack locations come from the QPACKS environment variable (default
/tmp/qpacks), laid out as unpacked from the pack zips:
  base/    Universal Base Characters[Standard]
  outfits/ Modular Character Outfits - Fantasy[Standard]
  ual1/ ual2/  Universal Animation Library 1 and 2 [Standard]
"""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

QP = os.environ.get("QPACKS", "/tmp/qpacks")
OUTFITS = f"{QP}/outfits/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits/"
BASE = f"{QP}/base/Universal Base Characters[Standard]/Base Characters/Godot - UE/"
HAIR = f"{QP}/base/Universal Base Characters[Standard]/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/"
UAL = [f"{QP}/ual1/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb",
       f"{QP}/ual2/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb"]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def _import(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


def material(name, color, metal=0.0, rough=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    return m


def character(outfit, body="Male", keep_hands=True, hair=None):
    """Import an outfit, its base body's head (and hands), on one armature.

    Returns (armature, list of mesh objects)."""
    new = _import(OUTFITS + outfit + ".gltf")
    arm = [o for o in new if o.type == "ARMATURE"][0]
    meshes = [o for o in new if o.type == "MESH" and o.parent == arm]
    for o in new:
        if o.type == "MESH" and o.parent is None:
            bpy.data.objects.remove(o)
    bnew = _import(BASE + f"Superhero_{body}_FullBody.gltf")
    barm = [o for o in bnew if o.type == "ARMATURE"][0]
    neck_z = (arm.matrix_world @ arm.data.bones["neck_01"].head_local).z
    wrist_x = abs((arm.matrix_world @ arm.data.bones["lowerarm_l"].head_local).x) - 0.02
    for o in bnew:
        if o.type != "MESH" or o.parent != barm:
            continue
        mw = o.matrix_world.copy()
        o.parent = arm
        o.matrix_world = mw
        o.parent_type = "OBJECT"
        mods = [m for m in o.modifiers if m.type == "ARMATURE"]
        if not mods:
            mods = [o.modifiers.new("Armature", "ARMATURE")]
        for m in mods:
            m.object = arm
        if o.name.lower().startswith("superhero"):
            bm = bmesh.new()
            bm.from_mesh(o.data)
            dead = []
            for v in bm.verts:
                w = o.matrix_world @ v.co
                if w.z >= neck_z - 0.02:
                    continue
                if keep_hands and abs(w.x) > wrist_x:
                    continue
                dead.append(v)
            bmesh.ops.delete(bm, geom=dead, context="VERTS")
            bm.to_mesh(o.data)
            bm.free()
            o.name = "skin"
        meshes.append(o)
    bpy.data.objects.remove(barm)
    for o in list(bpy.data.objects):
        if o.parent is None and o.type == "MESH":
            bpy.data.objects.remove(o)
    if hair:
        for o in _import(HAIR + hair + ".gltf"):
            if o.type == "MESH":
                mw = o.matrix_world.copy()
                o.parent = arm
                o.matrix_world = mw
                o.modifiers.clear()
                o.parent_type = "BONE"
                o.parent_bone = "Head"
                o.matrix_world = mw
                meshes.append(o)
            elif o.type == "ARMATURE":
                bpy.data.objects.remove(o)
    return arm, meshes


def attach(arm, obj, bone):
    """Rigidly attach obj (built in world space, rest pose) to a bone."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    arm.data.bones.active = arm.data.bones[bone]
    bpy.ops.object.parent_set(type="BONE", keep_transform=True)
    return obj


def shell(arm, name, bone, a, b, sources, rings=10, segs=36, gap=0.012, thick=0.01,
          maxr=0.14, keep=None, flare=0.06, smooth=4, mat=None, t0=0.0, t1=1.0, rim=None):
    """Rigid armour plate fitted around the segment a->b (world, rest pose).

    Samples every vertex of `sources` near the segment, takes the outermost
    radius per ring and angle, smooths it into a clean plate, flares the
    ends a little, gives it thickness and attaches it to `bone`."""
    a, b = Vector(a), Vector(b)
    ax = b - a
    L = ax.length
    d = ax / L
    u = d.orthogonal().normalized()
    v = d.cross(u)
    R = [[0.0] * segs for _ in range(rings)]
    dg = bpy.context.evaluated_depsgraph_get()
    for src in sources:
        ev = src.evaluated_get(dg)
        me = ev.to_mesh()
        mw = src.matrix_world
        for vert in me.vertices:
            p = mw @ vert.co
            if keep and not keep(p):
                continue
            rel = p - a
            t = rel.dot(d) / L
            if t < t0 - 0.03 or t > t1 + 0.03:
                continue
            r = rel - d * (t * L)
            dist = r.length
            if dist > maxr:
                continue
            ang = math.atan2(r.dot(v), r.dot(u)) % (2 * math.pi)
            i = min(rings - 1, max(0, int((t - t0) / (t1 - t0) * rings)))
            j = int(ang / (2 * math.pi) * segs) % segs
            R[i][j] = max(R[i][j], dist)
        ev.to_mesh_clear()
    # fill holes, then smooth
    for _ in range(segs):
        for i in range(rings):
            for j in range(segs):
                if R[i][j] == 0:
                    n = [R[i][(j - 1) % segs], R[i][(j + 1) % segs]] + ([R[i - 1][j]] if i else []) + ([R[i + 1][j]] if i < rings - 1 else [])
                    n = [x for x in n if x]
                    if n:
                        R[i][j] = sum(n) / len(n)
    for _ in range(smooth):
        R = [[(R[i][j] * 2 + R[i][(j - 1) % segs] + R[i][(j + 1) % segs] +
               (R[i - 1][j] if i else R[i][j]) + (R[i + 1][j] if i < rings - 1 else R[i][j])) / 6
              for j in range(segs)] for i in range(rings)]
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    grid = []
    for i in range(rings + 1):
        ii = min(i, rings - 1)
        ip = max(i - 1, 0)
        t = t0 + (t1 - t0) * i / rings
        end = 1 + flare * (1 if i in (0, rings) else 0)
        row = []
        for j in range(segs):
            ang = 2 * math.pi * (j + 0.5) / segs
            r = (max(R[ii][j], R[ip][j]) + gap) * end
            row.append(bm.verts.new(a + d * (t * L) + (u * math.cos(ang) + v * math.sin(ang)) * r))
        grid.append(row)
    for i in range(rings):
        for j in range(segs):
            bm.faces.new((grid[i][j], grid[i][(j + 1) % segs], grid[i + 1][(j + 1) % segs], grid[i + 1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    so = o.modifiers.new("solid", "SOLIDIFY")
    so.thickness = thick
    so.offset = 1
    sub = o.modifiers.new("sub", "SUBSURF")
    sub.levels = sub.render_levels = 1
    for p in me.polygons:
        p.use_smooth = True
    if mat:
        o.data.materials.append(mat)
    return attach(arm, o, bone)


def bone_point(arm, bone, t=0.0):
    b = arm.data.bones[bone]
    return arm.matrix_world @ b.head_local.lerp(b.tail_local, t)


def lathe(name, profile, axis_from, axis_to, segments=32, scale_xy=(1, 1)):
    """Revolve (radius, t) profile along the segment axis_from->axis_to (t in 0..1)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for i in range(segments):
        a = 2 * math.pi * i / segments
        rings.append([bm.verts.new((r * math.cos(a) * scale_xy[0], r * math.sin(a) * scale_xy[1], t)) for r, t in profile])
    for i in range(segments):
        r0, r1 = rings[i], rings[(i + 1) % segments]
        for j in range(len(profile) - 1):
            bm.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    d = Vector(axis_to) - Vector(axis_from)
    o.scale = (1, 1, d.length)
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    o.location = axis_from
    for p in me.polygons:
        p.use_smooth = True
    return o


def load_clips(arm, wanted):
    """Import the animation libraries and keep only `wanted` clips
    (dict new_name -> library clip name), retargeted by bone name."""
    before_acts = set(bpy.data.actions)
    for f in UAL:
        for o in _import(f):
            bpy.data.objects.remove(o)
    keep = {}
    for new, src in wanted.items():
        a = [x for x in bpy.data.actions if x not in before_acts and x.name.startswith(src + "_")][0]
        c = a.copy()
        c.name = new
        keep[new] = c
    for a in list(bpy.data.actions):
        if a not in keep.values():
            bpy.data.actions.remove(a)
    arm.animation_data_create()
    for name, act in keep.items():
        tr = arm.animation_data.nla_tracks.new()
        tr.name = name
        st = tr.strips.new(name, int(act.frame_range[0]), act)
        tr.mute = True
    return keep


def studio(target_z=0.9, cam=(1.8, -3.4, 1.6), size=(600, 800), samples=64):
    sc = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=10)
    g = bpy.context.object
    g.data.materials.append(material("ground", (0.12, 0.07, 0.035), rough=0.8))
    for loc, e in (((2, -3, 3), 500), ((-3, -1, 2), 220), ((0, 3, 3), 350)):
        bpy.ops.object.light_add(type="AREA", location=loc)
        l = bpy.context.object
        l.data.energy = e
        l.data.size = 2
        l.rotation_euler = (Vector((0, 0, 1)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.ops.object.camera_add(location=cam)
    c = bpy.context.object
    c.rotation_euler = (Vector((0, 0, target_z)) - c.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = c
    sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.6, 0.65, 0.7, 1)
    sc.render.engine = "CYCLES"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = size
    return c


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("RENDERED", path)


def add_clip(arm, action):
    """Register an action as a (muted) NLA track so the glTF export includes it."""
    tr = arm.animation_data.nla_tracks.new()
    tr.name = action.name
    tr.strips.new(action.name, int(action.frame_range[0]), action)
    tr.mute = True


def ik_clip(arm, name, base, keys, length, follow="spine_03", look=None):
    """Bake a new clip: the `base` clip for the body, with the hands pulled by IK.

    keys: list of (seconds, {"hand_l"|"hand_r"|"foot_l"|"foot_r": (x,y,z) | None}) with
    positions in rest-pose world space, carried along with the `follow` bone
    (so "in front of the chest" stays in front of the chest when the base
    clip kneels or leans). None, or a missing hand, means that hand follows
    the base clip (IK influence 0). Returns the baked action."""
    sc = bpy.context.scene
    fps = sc.render.fps
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = arm
    arm.animation_data.action = base
    for tr in arm.animation_data.nla_tracks:
        tr.mute = True
    empties, cons = {}, {}
    CHAIN = {"hand_l": "lowerarm_l", "hand_r": "lowerarm_r", "foot_l": "calf_l", "foot_r": "calf_r"}
    for side in CHAIN:
        hand = side
        if not any(hand in k for _, k in keys):
            continue
        e = bpy.data.objects.new(f"ik_{side}", None)
        sc.collection.objects.link(e)
        e.location = bone_point(arm, hand)
        sc.frame_set(0)
        # parent to the follow bone, keeping the rest-pose world position
        e.parent = arm
        e.parent_type = "BONE"
        e.parent_bone = follow
        rest_parent = arm.matrix_world @ arm.data.bones[follow].matrix_local @ Matrix.Translation((0, arm.data.bones[follow].length, 0))
        e.matrix_parent_inverse = rest_parent.inverted()
        empties[side] = e
        c = arm.pose.bones[CHAIN[side]].constraints.new("IK")
        c.target = e
        c.chain_count = 2
        cons[side] = c
    last = {}
    for t, k in keys:
        f = round(t * fps)
        for side, e in empties.items():
            p = k.get(side)
            c = cons[side]
            if p is None:
                c.influence = 0.0
                if side in last:
                    e.location = last[side]
            else:
                c.influence = 1.0
                e.location = Vector(p)
                last[side] = Vector(p)
            c.keyframe_insert("influence", frame=f)
            e.keyframe_insert("location", frame=f)
    end = round(length * fps)
    bpy.ops.object.mode_set(mode="POSE")
    for b in arm.data.bones:
        b.select = True
    bpy.ops.nla.bake(frame_start=0, frame_end=end, only_selected=True, visual_keying=True,
                     clear_constraints=True, use_current_action=False, bake_types={"POSE"})
    bpy.ops.object.mode_set(mode="OBJECT")
    act = arm.animation_data.action
    act.name = name
    for e in empties.values():
        bpy.data.objects.remove(e)
    add_clip(arm, act)
    arm.animation_data.action = None
    return act


def weight_by(obj, fn):
    """Give obj an armature skin: fn(world_pos) -> {bone: weight}."""
    groups = {}
    for v in obj.data.vertices:
        w = fn(obj.matrix_world @ v.co)
        total = sum(w.values()) or 1
        for bone, x in w.items():
            if bone not in groups:
                groups[bone] = obj.vertex_groups.new(name=bone)
            groups[bone].add([v.index], x / total, "REPLACE")


def skin_to(arm, obj, fn):
    weight_by(obj, fn)
    obj.parent = arm
    obj.matrix_parent_inverse = arm.matrix_world.inverted()
    m = obj.modifiers.new("Armature", "ARMATURE")
    m.object = arm
    return obj


def grid(name, rows, cols, at):
    """Grid mesh; at(i/rows, j/cols) -> world position."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    vs = [[bm.verts.new(at(i / rows, j / cols)) for j in range(cols + 1)] for i in range(rows + 1)]
    for i in range(rows):
        for j in range(cols):
            bm.faces.new((vs[i][j], vs[i][j + 1], vs[i + 1][j + 1], vs[i + 1][j]))
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = True
    return o


def crown(name, center, radius, height, points=8, mat=None, gem=None):
    """Gold crown ring with pointed tips (and a gem at each tip)."""
    ring = lathe(name, [(radius * 0.98, 0.0), (radius * 1.04, 0.1), (radius * 1.04, 0.35), (radius, 0.4)],
                 center, center + Vector((0, 0, height)), segments=40)
    parts = [ring]
    for i in range(points):
        a = 2 * math.pi * i / points
        base = center + Vector((math.cos(a) * radius, math.sin(a) * radius, height * 0.38))
        tip = lathe(f"{name}_tip{i}", [(0.022, 0.0), (0.012, 0.6), (0.0, 1.0)], base, base + Vector((0, 0, height * 0.75)), segments=8)
        parts.append(tip)
        if gem:
            g = lathe(f"{name}_gem{i}", [(0.0, 0.0), (0.012, 0.5), (0.0, 1.0)], base + Vector((0, 0, height * 0.72)), base + Vector((0, 0, height * 0.72 + 0.024)), segments=10)
            g.data.materials.append(gem)
            parts.append(g)
    for p in parts:
        if mat and not p.data.materials:
            p.data.materials.append(mat)
    return parts


def join(objs, name):
    """Join objects into one (all must share a parent bone or none)."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    for o in objs:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def skirt(arm, name, top_z, bottom_z, prof, mat, legs=0.38, scale_xy=(1.0, 0.9), segments=48, thick=0.008):
    """Long skirt or coat tail around the pelvis, skinned to sway with the legs."""
    pel = bone_point(arm, "pelvis")
    hip_z = bone_point(arm, "thigh_l").z
    o = lathe(name, prof, Vector((0, pel.y, bottom_z)), Vector((0, pel.y, top_z)), segments=segments, scale_xy=scale_xy)
    o.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    def w(p):
        if p.z >= hip_z:
            return {"pelvis": 1.0} if p.z < top_z - 0.05 else {"spine_01": 1.0}
        t = max(0.0, min(1.0, (hip_z - p.z) / (hip_z - bottom_z)))
        k = legs * min(1.0, t * 1.4)
        wl = max(0.0, min(1.0, (p.x / 0.2 + 0.35) / 0.7))
        return {"pelvis": 1.0 - k, "thigh_l": k * wl, "thigh_r": k * (1 - wl)}
    skin_to(arm, o, w)
    so = o.modifiers.new("solid", "SOLIDIFY")
    so.thickness = thick
    bpy.ops.object.modifier_move_up(modifier="solid")
    return o


def full_plate(arm, src, STEEL, DARK, fauld=True):
    """Plate armour fitted over the outfit: breastplate, plackart, fauld,
    rerebraces, vambraces, cuisses and greaves (rigid per bone)."""
    P = lambda b, t=0.0: bone_point(arm, b, t)
    torso = lambda p: abs(p.x) < 0.2
    shell(arm, "breastplate", "spine_03", P("spine_01"), P("neck_01"), src, t0=0.42, t1=0.97, maxr=0.3, keep=torso, gap=0.02, mat=STEEL, rings=12, segs=40)
    shell(arm, "plackart", "spine_01", P("spine_01"), P("neck_01"), src, t0=0.0, t1=0.5, maxr=0.3, keep=torso, gap=0.03, mat=STEEL, rings=6, segs=40)
    hip = P("pelvis")
    if fauld:
        shell(arm, "fauld", "pelvis", hip + Vector((0, 0, 0.12)), hip + Vector((0, 0, -0.08)), src, maxr=0.3, keep=lambda p: abs(p.x) < 0.25, gap=0.015, flare=0.06, mat=DARK, rings=5, segs=40)
    for s in ("l", "r"):
        shell(arm, f"rerebrace_{s}", f"upperarm_{s}", P(f"upperarm_{s}"), P(f"upperarm_{s}", 1), src, t0=-0.05, t1=0.75, maxr=0.11, gap=0.02, flare=0.15, mat=STEEL)
        shell(arm, f"vambrace_{s}", f"lowerarm_{s}", P(f"lowerarm_{s}"), P(f"lowerarm_{s}", 1), src, t0=0.2, t1=0.9, maxr=0.09, gap=0.012, flare=0.12, mat=STEEL)
        shell(arm, f"cuisse_{s}", f"thigh_{s}", P(f"thigh_{s}"), P(f"thigh_{s}", 1), src, t0=0.12, t1=0.7, maxr=0.11, gap=0.008, mat=STEEL)
        shell(arm, f"greave_{s}", f"calf_{s}", P(f"calf_{s}"), P(f"calf_{s}", 1), src, t0=0.05, t1=0.6, maxr=0.11, gap=0.012, flare=0.1, mat=STEEL)

