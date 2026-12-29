"""
Blender 4.0 headless character pipeline for the AAA Anime Red Ranger (Blaze Vanguard).
Builds cohesive lofted anatomy, contoured layered anime armor, curved wrap-around visor,
flowing swallowtail scarf, swept anime hair, Ignis Energy Blade, 26-bone armature,
and 20 skeletal animation clips. Exports:
  - assets/blender/red_ranger.blend
  - public/models/red_ranger.glb      (LOD0)
  - public/models/red_ranger_lod1.glb (LOD1 decimated)
"""
import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
TEX_DIR = os.path.join(SCRIPT_DIR, "textures")
REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_MODELS_DIR = os.path.join(REPO_ROOT, "public", "models")
os.makedirs(OUT_MODELS_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def load_img(name: str, colorspace: str = "sRGB"):
    path = os.path.join(TEX_DIR, name)
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    return img


def make_pbr_mat(
    name: str,
    base_color=(0.82, 0.1, 0.1, 1.0),
    metallic=0.5,
    roughness=0.28,
    albedo_img=None,
    normal_img=None,
    mr_img=None,
    emissive_img=None,
    emissive_color=None,
    emissive_strength=0.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness

    if albedo_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = albedo_img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if mr_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = mr_img
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(tex.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])

    if normal_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = normal_img
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = 0.75
        nt.links.new(tex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    if emissive_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = emissive_img
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = max(1.0, emissive_strength)
    elif emissive_color is not None and emissive_strength > 0:
        bsdf.inputs["Emission Color"].default_value = emissive_color
        bsdf.inputs["Emission Strength"].default_value = emissive_strength

    return mat


def finalize_mesh(obj, mat=None, smooth=True, smart_uv=True, auto_smooth_deg=None):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if smooth:
        bpy.ops.object.shade_smooth()
    if smart_uv:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
        bpy.ops.object.mode_set(mode="OBJECT")
    if mat is not None:
        if len(obj.data.materials) == 0:
            obj.data.materials.append(mat)
    obj.select_set(False)
    return obj


def add_lofted_tube(name, rings, segs=16, mat=None, cap_start=True, cap_end=True, angle_offset=0.0, crease_front=0.0):
    """
    Build a smooth contoured mesh from a list of rings:
      (center_xyz, rx, ry, rot_x, rot_y)
    `crease_front` sharpens the front (-Y) edge slightly for anime armor plating.
    """
    bm = bmesh.new()
    ring_verts = []
    for (cx, cy, cz), rx, ry, rot_x, rot_y in rings:
        rmat = Matrix.Rotation(rot_x, 3, 'X') @ Matrix.Rotation(rot_y, 3, 'Y')
        verts = []
        for i in range(segs):
            a = angle_offset + (2.0 * math.pi * i) / segs
            x = math.cos(a) * rx
            y = math.sin(a) * ry
            if crease_front > 0 and y < 0:
                # Subtle V-ridge down the front centerline
                ridge = (1.0 - abs(x) / max(rx, 1e-4)) ** 1.6
                y -= crease_front * ridge
            p = rmat @ Vector((x, y, 0.0)) + Vector((cx, cy, cz))
            verts.append(bm.verts.new(p))
        ring_verts.append(verts)

    for r in range(len(ring_verts) - 1):
        r0, r1 = ring_verts[r], ring_verts[r + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    if cap_start and len(ring_verts) > 0:
        bm.faces.new(list(reversed(ring_verts[0])))
    if cap_end and len(ring_verts) > 0:
        bm.faces.new(ring_verts[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finalize_mesh(obj, mat=mat)


def add_curved_shell(name, center, z_levels, theta_span, radius_fn, thickness=0.018, segs_u=14, mat=None):
    """
    Build a curved solid armor shell wrapping around an arc (facing -Y by default: theta=0 is -Y).
    radius_fn(t_z, u) -> (rx, ry, z_offset)
    """
    bm = bmesh.new()
    rows_outer = []
    rows_inner = []
    cx, cy, cz = center
    th0, th1 = theta_span
    nz = len(z_levels)
    for zi, tz in enumerate(z_levels):
        ro = []
        ri = []
        for ui in range(segs_u + 1):
            u = ui / segs_u
            th = th0 + (th1 - th0) * u
            rx, ry, z_off = radius_fn(tz, u)
            nx = math.sin(th)
            ny = -math.cos(th)
            px = cx + nx * rx
            py = cy + ny * ry
            pz = cz + tz + z_off
            ro.append(bm.verts.new((px, py, pz)))
            ri.append(bm.verts.new((px - nx * thickness, py - ny * thickness, pz)))
        rows_outer.append(ro)
        rows_inner.append(ri)

    # Front/back faces
    for zi in range(nz - 1):
        for ui in range(segs_u):
            bm.faces.new((rows_outer[zi][ui], rows_outer[zi][ui + 1], rows_outer[zi + 1][ui + 1], rows_outer[zi + 1][ui]))
            bm.faces.new((rows_inner[zi][ui], rows_inner[zi + 1][ui], rows_inner[zi + 1][ui + 1], rows_inner[zi][ui + 1]))
    # Side caps
    for zi in range(nz - 1):
        bm.faces.new((rows_outer[zi][0], rows_inner[zi][0], rows_inner[zi + 1][0], rows_outer[zi + 1][0]))
        bm.faces.new((rows_outer[zi][-1], rows_outer[zi + 1][-1], rows_inner[zi + 1][-1], rows_inner[zi][-1]))
    # Top/bottom caps
    for ui in range(segs_u):
        bm.faces.new((rows_outer[0][ui], rows_inner[0][ui], rows_inner[0][ui + 1], rows_outer[0][ui + 1]))
        bm.faces.new((rows_outer[-1][ui], rows_outer[-1][ui + 1], rows_inner[-1][ui + 1], rows_inner[-1][ui]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finalize_mesh(obj, mat=mat)


def add_sculpted_box(name, loc, scale, rot=(0, 0, 0), mat=None, bevel=0.014, taper_z=None, bevel_segs=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if taper_z is not None:
        top_s, bot_s = taper_z
        for v in obj.data.vertices:
            f = top_s if v.co.z > 0 else bot_s
            v.co.x *= f
            v.co.y *= 0.92 + 0.08 * f
    if bevel > 0:
        bev = obj.modifiers.new("Bevel", "BEVEL")
        bev.width = bevel
        bev.segments = bevel_segs
        bev.limit_method = "ANGLE"
        bev.angle_limit = math.radians(32)
        bpy.ops.object.modifier_apply(modifier=bev.name)
    return finalize_mesh(obj, mat=mat)


def add_joint_sphere(name, loc, radius, scale=(1, 1, 1), segs=16, rings=10, mat=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    return finalize_mesh(obj, mat=mat)


def add_ribbon(name, spine_pts, half_widths, thickness=0.012, mat=None, width_axis=None):
    """Build a tapered curved cloth/energy ribbon along spine_pts [(x,y,z), ...]."""
    bm = bmesh.new()
    rows_f = []
    rows_b = []
    n = len(spine_pts)
    for i, (px, py, pz) in enumerate(spine_pts):
        p = Vector((px, py, pz))
        if i == 0:
            tan = (Vector(spine_pts[1]) - p).normalized()
        elif i == n - 1:
            tan = (p - Vector(spine_pts[i - 1])).normalized()
        else:
            tan = (Vector(spine_pts[i + 1]) - Vector(spine_pts[i - 1])).normalized()
        if width_axis is not None:
            right = Vector(width_axis).normalized()
            nrm = right.cross(tan).normalized()
            if nrm.length < 0.01:
                nrm = Vector((0.0, 1.0, 0.0))
        else:
            side = Vector((1.0, 0.0, 0.0))
            if abs(tan.dot(side)) > 0.9:
                side = Vector((0.0, 1.0, 0.0))
            right = tan.cross(side).normalized()
            if right.x < 0:
                right = -right
            nrm = right.cross(tan).normalized()
        hw = half_widths[i]
        ht = thickness * 0.5
        lf = bm.verts.new(p - right * hw + nrm * ht)
        mf = bm.verts.new(p + nrm * (ht * 1.4))
        rf = bm.verts.new(p + right * hw + nrm * ht)
        lb = bm.verts.new(p - right * hw - nrm * ht)
        mb = bm.verts.new(p - nrm * (ht * 1.4))
        rb = bm.verts.new(p + right * hw - nrm * ht)
        rows_f.append((lf, mf, rf))
        rows_b.append((lb, mb, rb))

    for i in range(n - 1):
        for j in range(2):
            bm.faces.new((rows_f[i][j], rows_f[i][j + 1], rows_f[i + 1][j + 1], rows_f[i + 1][j]))
            bm.faces.new((rows_b[i][j], rows_b[i + 1][j], rows_b[i + 1][j + 1], rows_b[i][j + 1]))
        bm.faces.new((rows_f[i][0], rows_f[i + 1][0], rows_b[i + 1][0], rows_b[i][0]))
        bm.faces.new((rows_f[i][2], rows_b[i][2], rows_b[i + 1][2], rows_f[i + 1][2]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finalize_mesh(obj, mat=mat)


def add_blade_profile(name, sections, mat=None):
    """Build a sharp diamond-cross-section sword blade or fin from [(center, hw, ht)]."""
    bm = bmesh.new()
    rings = []
    for (cx, cy, cz), hw, ht in sections:
        v0 = bm.verts.new((cx - hw, cy, cz))
        v1 = bm.verts.new((cx, cy - ht, cz))
        v2 = bm.verts.new((cx + hw, cy, cz))
        v3 = bm.verts.new((cx, cy + ht, cz))
        rings.append((v0, v1, v2, v3))
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        for j in range(4):
            nj = (j + 1) % 4
            bm.faces.new((a[j], a[nj], b[nj], b[j]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finalize_mesh(obj, mat=mat)


def join_objects(name, objs):
    if len(objs) == 1:
        objs[0].name = name
        return objs[0]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    res = bpy.context.active_object
    res.name = name
    return res


def bind_to_bone(mesh_obj, arm_obj, bone_name: str):
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    vg = mesh_obj.vertex_groups.get(bone_name) or mesh_obj.vertex_groups.new(name=bone_name)
    vg.add([v.index for v in mesh_obj.data.vertices], 1.0, "REPLACE")


def bind_scarf_gradient(scarf_obj, arm_obj):
    scarf_obj.parent = arm_obj
    mod = scarf_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    g1 = scarf_obj.vertex_groups.new(name="Scarf_1")
    g2 = scarf_obj.vertex_groups.new(name="Scarf_2")
    g3 = scarf_obj.vertex_groups.new(name="Scarf_3")
    for v in scarf_obj.data.vertices:
        t = max(0.0, min(1.0, (1.53 - v.co.z) / 0.90))
        if t < 0.36:
            g1.add([v.index], 1.0, "REPLACE")
        elif t < 0.70:
            w2 = (t - 0.36) / 0.34
            g1.add([v.index], 1.0 - w2, "REPLACE")
            g2.add([v.index], w2, "REPLACE")
        else:
            w3 = (t - 0.70) / 0.30
            g2.add([v.index], 1.0 - w3, "REPLACE")
            g3.add([v.index], w3, "REPLACE")


def build_armature():
    """Create 26-bone heroic anime armature facing -Y (becomes +Z in glTF/Babylon.js)."""
    bpy.ops.object.armature_add(enter_editmode=True, location=(0, 0, 0))
    arm_obj = bpy.context.active_object
    arm_obj.name = "RR_Armature"
    eb = arm_obj.data.edit_bones
    eb.remove(eb[0])

    def bone(name, head, tail, parent=None, connect=False):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = eb[parent]
            b.use_connect = connect
        return b

    bone("Root", (0, 0, 0.0), (0, 0, 0.2))
    bone("Hips", (0, 0, 0.98), (0, 0, 1.12), "Root")
    bone("Spine", (0, 0, 1.12), (0, 0, 1.30), "Hips", True)
    bone("Chest", (0, 0, 1.30), (0, 0, 1.54), "Spine", True)
    bone("Neck", (0, 0, 1.54), (0, 0, 1.62), "Chest", True)
    bone("Head", (0, 0, 1.62), (0, 0, 1.88), "Neck", True)

    bone("Scarf_1", (0, 0.14, 1.52), (0, 0.28, 1.24), "Chest")
    bone("Scarf_2", (0, 0.28, 1.24), (0, 0.42, 0.96), "Scarf_1", True)
    bone("Scarf_3", (0, 0.42, 0.96), (0, 0.56, 0.68), "Scarf_2", True)

    for side, s in [("L", 1), ("R", -1)]:
        bone(f"Shoulder_{side}", (s * 0.09, 0, 1.48), (s * 0.215, 0, 1.46), "Chest")
        bone(f"UpperArm_{side}", (s * 0.215, 0, 1.46), (s * 0.255, 0.01, 1.17), f"Shoulder_{side}")
        bone(f"Forearm_{side}", (s * 0.255, 0.01, 1.17), (s * 0.275, -0.02, 0.90), f"UpperArm_{side}", True)
        bone(f"Hand_{side}", (s * 0.275, -0.02, 0.90), (s * 0.275, -0.04, 0.80), f"Forearm_{side}", True)

        bone(f"Thigh_{side}", (s * 0.105, 0, 0.98), (s * 0.115, 0, 0.54), "Hips")
        bone(f"Calf_{side}", (s * 0.115, 0, 0.54), (s * 0.115, 0.01, 0.12), f"Thigh_{side}", True)
        bone(f"Foot_{side}", (s * 0.115, 0.01, 0.12), (s * 0.115, -0.16, 0.02), f"Calf_{side}", True)

        bone(f"Wing_{side}", (s * 0.14, 0.18, 1.46), (s * 0.68, 0.34, 1.62), "Chest")

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def build_meshes(arm_obj):
    armor_albedo = load_img("red_armor_albedo.png", "sRGB")
    armor_normal = load_img("red_armor_normal.png", "Non-Color")
    armor_mr = load_img("red_armor_mr.png", "Non-Color")
    armor_em = load_img("red_armor_emissive.png", "sRGB")

    suit_albedo = load_img("undersuit_albedo.png", "sRGB")
    suit_normal = load_img("undersuit_normal.png", "Non-Color")
    suit_mr = load_img("undersuit_mr.png", "Non-Color")

    visor_albedo = load_img("visor_albedo.png", "sRGB")
    blade_em = load_img("blade_emissive.png", "sRGB")

    mat_red = make_pbr_mat(
        "Mat_RR_ArmorRed", (0.86, 0.09, 0.10, 1.0), metallic=0.6, roughness=0.22,
        albedo_img=armor_albedo, normal_img=armor_normal, mr_img=armor_mr,
        emissive_img=armor_em, emissive_strength=1.5,
    )
    mat_white = make_pbr_mat("Mat_RR_ArmorWhite", (0.94, 0.96, 0.98, 1.0), metallic=0.26, roughness=0.22)
    mat_silver = make_pbr_mat("Mat_RR_Silver", (0.84, 0.88, 0.94, 1.0), metallic=0.92, roughness=0.14)
    mat_gold = make_pbr_mat(
        "Mat_RR_Gold", (0.99, 0.76, 0.14, 1.0), metallic=0.94, roughness=0.16,
        emissive_color=(0.98, 0.56, 0.08, 1.0), emissive_strength=0.42,
    )
    mat_suit = make_pbr_mat(
        "Mat_RR_Undersuit", (0.12, 0.14, 0.18, 1.0), metallic=0.24, roughness=0.52,
        albedo_img=suit_albedo, normal_img=suit_normal, mr_img=suit_mr,
    )
    mat_visor = make_pbr_mat(
        "Mat_RR_Visor", (0.04, 0.05, 0.08, 1.0), metallic=0.96, roughness=0.05,
        albedo_img=visor_albedo, emissive_color=(1.0, 0.36, 0.06, 1.0), emissive_strength=0.4,
    )
    mat_core = make_pbr_mat(
        "Mat_RR_EnergyCore", (1.0, 0.48, 0.08, 1.0), metallic=0.2, roughness=0.1,
        emissive_color=(1.0, 0.42, 0.08, 1.0), emissive_strength=4.5,
    )
    mat_blade = make_pbr_mat(
        "Mat_RR_PlasmaBlade", (1.0, 0.58, 0.12, 1.0), metallic=0.1, roughness=0.08,
        emissive_img=blade_em, emissive_strength=4.0,
    )
    mat_skin = make_pbr_mat("Mat_RR_Skin", (0.90, 0.72, 0.58, 1.0), metallic=0.0, roughness=0.58)
    mat_hair = make_pbr_mat("Mat_RR_Hair", (0.09, 0.08, 0.14, 1.0), metallic=0.15, roughness=0.40)

    created = []

    # ── 1. Seamless Athletic Undersuit (overlapping contours + joint spheres, ZERO gaps) ──
    u_pelvis = add_lofted_tube("u_pelvis", [
        ((0, 0.005, 0.89), 0.115, 0.095, 0, 0),
        ((0, 0.0, 0.96), 0.148, 0.112, 0, 0),
        ((0, -0.004, 1.04), 0.144, 0.106, 0, 0),
        ((0, 0.0, 1.11), 0.132, 0.098, 0, 0),
    ], segs=18, mat=mat_suit)
    u_ab = add_lofted_tube("u_ab", [
        ((0, 0.0, 1.08), 0.132, 0.098, 0, 0),
        ((0, -0.005, 1.18), 0.138, 0.104, 0, 0),
        ((0, -0.008, 1.29), 0.158, 0.116, 0, 0),
    ], segs=18, mat=mat_suit)
    u_chest = add_lofted_tube("u_chest", [
        ((0, -0.008, 1.26), 0.156, 0.114, 0, 0),
        ((0, -0.012, 1.38), 0.188, 0.132, 0, 0),
        ((0, -0.005, 1.49), 0.205, 0.125, 0, 0),
        ((0, 0.006, 1.545), 0.115, 0.088, 0, 0),
    ], segs=20, mat=mat_suit)
    u_neck = add_lofted_tube("u_neck", [
        ((0, 0.005, 1.52), 0.072, 0.068, 0, 0),
        ((0, 0.002, 1.59), 0.056, 0.056, 0, 0),
        ((0, -0.004, 1.66), 0.052, 0.054, 0, 0),
    ], segs=14, mat=mat_suit)
    bind_to_bone(u_pelvis, arm_obj, "Hips")
    bind_to_bone(u_ab, arm_obj, "Spine")
    bind_to_bone(u_chest, arm_obj, "Chest")
    bind_to_bone(u_neck, arm_obj, "Neck")
    created.extend([u_pelvis, u_ab, u_chest, u_neck])

    for side, s in [("L", 1), ("R", -1)]:
        # Thigh with hip cap overlapping pelvis + knee cap
        th_tube = add_lofted_tube(f"u_th_t_{side}", [
            ((s * 0.105, 0.0, 0.99), 0.086, 0.094, 0, 0),
            ((s * 0.110, -0.008, 0.81), 0.082, 0.088, 0, 0),
            ((s * 0.114, 0.0, 0.64), 0.066, 0.072, 0, 0),
            ((s * 0.115, 0.006, 0.52), 0.056, 0.058, 0, 0),
        ], segs=16, mat=mat_suit)
        hip_cap = add_joint_sphere(f"u_hip_{side}", (s * 0.105, 0.0, 0.96), 0.085, scale=(1.0, 1.08, 1.0), mat=mat_suit)
        u_th = join_objects(f"u_th_{side}", [th_tube, hip_cap])

        # Calf with knee cap overlapping thigh + ankle cap
        cf_tube = add_lofted_tube(f"u_cf_t_{side}", [
            ((s * 0.115, 0.006, 0.56), 0.057, 0.060, 0, 0),
            ((s * 0.115, 0.015, 0.42), 0.064, 0.070, 0, 0),
            ((s * 0.115, 0.012, 0.25), 0.048, 0.052, 0, 0),
            ((s * 0.115, 0.010, 0.10), 0.040, 0.044, 0, 0),
        ], segs=16, mat=mat_suit)
        knee_cap = add_joint_sphere(f"u_kn_{side}", (s * 0.115, 0.004, 0.54), 0.056, mat=mat_suit)
        u_cf = join_objects(f"u_cf_{side}", [cf_tube, knee_cap])

        # Upper arm with deltoid cap overlapping chest + elbow cap
        ua_tube = add_lofted_tube(f"u_ua_t_{side}", [
            ((s * 0.212, 0.002, 1.48), 0.062, 0.062, 0, 0),
            ((s * 0.232, 0.005, 1.35), 0.058, 0.060, 0, 0),
            ((s * 0.250, 0.008, 1.22), 0.048, 0.050, 0, 0),
            ((s * 0.255, 0.010, 1.15), 0.044, 0.045, 0, 0),
        ], segs=14, mat=mat_suit)
        sh_cap = add_joint_sphere(f"u_sh_{side}", (s * 0.206, 0.002, 1.455), 0.066, mat=mat_suit)
        u_ua = join_objects(f"u_ua_{side}", [ua_tube, sh_cap])

        # Forearm with elbow cap + wrist
        fa_tube = add_lofted_tube(f"u_fa_t_{side}", [
            ((s * 0.255, 0.010, 1.19), 0.045, 0.046, 0, 0),
            ((s * 0.264, 0.002, 1.07), 0.048, 0.049, 0, 0),
            ((s * 0.273, -0.012, 0.94), 0.036, 0.038, 0, 0),
            ((s * 0.275, -0.020, 0.87), 0.032, 0.034, 0, 0),
        ], segs=14, mat=mat_suit)
        el_cap = add_joint_sphere(f"u_el_{side}", (s * 0.255, 0.010, 1.17), 0.045, mat=mat_suit)
        u_fa = join_objects(f"u_fa_{side}", [fa_tube, el_cap])

        bind_to_bone(u_th, arm_obj, f"Thigh_{side}")
        bind_to_bone(u_cf, arm_obj, f"Calf_{side}")
        bind_to_bone(u_ua, arm_obj, f"UpperArm_{side}")
        bind_to_bone(u_fa, arm_obj, f"Forearm_{side}")
        created.extend([u_th, u_cf, u_ua, u_fa])

    # ── 2. Civilian Head & Swept Anime Hair (Normal Mode tier 0) ──
    civ_h = add_lofted_tube("RR_CivHead", [
        ((0, -0.042, 1.625), 0.028, 0.032, 0, 0),   # sharp anime chin
        ((0, -0.025, 1.665), 0.068, 0.078, 0, 0),   # jawline
        ((0, -0.012, 1.725), 0.088, 0.102, 0, 0),   # cheeks/eyes
        ((0, -0.002, 1.785), 0.092, 0.108, 0, 0),   # forehead
        ((0, 0.010, 1.838), 0.064, 0.078, 0, 0),    # crown
    ], segs=18, mat=mat_skin)
    hair_parts = [
        add_joint_sphere("hr_cap", (0, 0.012, 1.765), 0.108, scale=(0.94, 1.05, 0.96), segs=16, rings=10, mat=mat_hair)
    ]
    # Swept forward anime bangs & rear layered locks
    lock_defs = [
        # Fringe locks curving across forehead
        ([(-0.065, -0.075, 1.81), (-0.082, -0.108, 1.76), (-0.072, -0.118, 1.705)], [0.028, 0.022, 0.004]),
        ([(-0.018, -0.085, 1.82), (-0.030, -0.120, 1.77), (-0.012, -0.124, 1.715)], [0.030, 0.022, 0.004]),
        ([(0.036, -0.082, 1.82), (0.048, -0.116, 1.768), (0.032, -0.122, 1.712)], [0.028, 0.020, 0.004]),
        ([(0.072, -0.068, 1.808), (0.092, -0.098, 1.755), (0.086, -0.105, 1.695)], [0.026, 0.018, 0.004]),
        # Swept-back crest locks
        ([(0.0, -0.02, 1.85), (0.0, 0.055, 1.885), (0.0, 0.135, 1.855)], [0.038, 0.032, 0.006]),
        ([(-0.055, -0.01, 1.84), (-0.088, 0.068, 1.868), (-0.112, 0.145, 1.82)], [0.034, 0.026, 0.005]),
        ([(0.055, -0.01, 1.84), (0.088, 0.068, 1.868), (0.112, 0.145, 1.82)], [0.034, 0.026, 0.005]),
        # Back nape locks
        ([(-0.05, 0.095, 1.77), (-0.065, 0.135, 1.70), (-0.055, 0.142, 1.63)], [0.035, 0.028, 0.006]),
        ([(0.0, 0.102, 1.78), (0.0, 0.148, 1.705), (0.0, 0.155, 1.62)], [0.040, 0.030, 0.006]),
        ([(0.05, 0.095, 1.77), (0.065, 0.135, 1.70), (0.055, 0.142, 1.63)], [0.035, 0.028, 0.006]),
    ]
    for idx, (pts, ws) in enumerate(lock_defs):
        hair_parts.append(add_ribbon(f"hr_l_{idx}", pts, ws, thickness=0.014, mat=mat_hair, width_axis=(1, 0, 0)))
    civ_hair = join_objects("RR_CivHair", hair_parts)
    bind_to_bone(civ_h, arm_obj, "Head")
    bind_to_bone(civ_hair, arm_obj, "Head")
    created.extend([civ_h, civ_hair])

    # ── 3. Contoured Layered Chestplate, Abs, Back Thruster Pack, Belt & Energy Core ──
    ch_shell = add_lofted_tube("ch_shell", [
        ((0, -0.01, 1.295), 0.168, 0.125, 0, 0),
        ((0, -0.022, 1.385), 0.214, 0.156, 0, 0),
        ((0, -0.016, 1.495), 0.236, 0.148, 0, 0),
        ((0, 0.0, 1.545), 0.165, 0.118, 0, 0),
    ], segs=22, mat=mat_red, crease_front=0.035)
    # Sculpted curved V-chevron chest trim plates (white + silver)
    ch_v_l = add_sculpted_box("ch_v_l", (0.105, -0.158, 1.462), (0.175, 0.048, 0.088), rot=(0.16, -0.36, -0.26), mat=mat_white, bevel=0.012, taper_z=(1.08, 0.72))
    ch_v_r = add_sculpted_box("ch_v_r", (-0.105, -0.158, 1.462), (0.175, 0.048, 0.088), rot=(0.16, 0.36, 0.26), mat=mat_white, bevel=0.012, taper_z=(1.08, 0.72))
    ch_trim = add_curved_shell(
        "ch_collar", (0, 0.005, 1.505), [0.0, 0.032, 0.058], (-1.9, 1.9),
        lambda tz, u: (0.135 - tz * 0.25, 0.115 - tz * 0.2, 0.0), thickness=0.022, segs_u=14, mat=mat_silver,
    )
    ch_bezel = add_lofted_tube("ch_bezel", [
        ((0, -0.180, 1.425), 0.054, 0.054, math.pi / 2, 0),
        ((0, -0.198, 1.425), 0.046, 0.046, math.pi / 2, 0),
    ], segs=6, mat=mat_silver)
    chest_armor = join_objects("RR_ArmorChest", [ch_shell, ch_v_l, ch_v_r, ch_trim, ch_bezel])
    bind_to_bone(chest_armor, arm_obj, "Chest")

    abs_parts = []
    for row in range(3):
        az = 1.258 - row * 0.062
        hw = 0.132 - row * 0.014
        abs_parts.append(add_curved_shell(
            f"ab_p_{row}", (0, 0.0, az - 0.025), [0.0, 0.026, 0.048], (-1.05, 1.05),
            lambda tz, u, w=hw: (w, 0.118 + (1.0 - abs(u - 0.5) * 2.0) * 0.014, 0.0),
            thickness=0.022, segs_u=10, mat=mat_red,
        ))
        abs_parts.append(add_sculpted_box(f"ab_s_{row}", (0, -0.125, az), (hw * 0.85, 0.024, 0.026), mat=mat_silver, bevel=0.006))
    abs_armor = join_objects("RR_ArmorAbs", abs_parts)
    bind_to_bone(abs_armor, arm_obj, "Spine")

    core = add_lofted_tube("RR_EnergyCore", [
        ((0, -0.190, 1.425), 0.036, 0.036, math.pi / 2, 0),
        ((0, -0.214, 1.425), 0.026, 0.026, math.pi / 2, 0),
    ], segs=6, mat=mat_core)
    bind_to_bone(core, arm_obj, "Chest")

    back_parts = [
        add_lofted_tube("bk_pack", [
            ((0, 0.132, 1.29), 0.115, 0.056, 0, 0),
            ((0, 0.145, 1.42), 0.155, 0.068, 0, 0),
            ((0, 0.135, 1.52), 0.138, 0.056, 0, 0),
        ], segs=12, mat=mat_red),
        add_sculpted_box("bk_spine", (0, 0.188, 1.41), (0.056, 0.044, 0.21), mat=mat_silver, bevel=0.01),
    ]
    for s in (1, -1):
        back_parts.append(add_lofted_tube(f"bk_noz_{s}", [
            ((s * 0.095, 0.185, 1.42), 0.032, 0.032, 0.35, 0),
            ((s * 0.105, 0.228, 1.33), 0.022, 0.022, 0.35, 0),
        ], segs=12, mat=mat_core))
    back_armor = join_objects("RR_ArmorBack", back_parts)
    bind_to_bone(back_armor, arm_obj, "Chest")

    belt_ring = add_lofted_tube("bt_ring", [
        ((0, -0.002, 1.028), 0.156, 0.120, 0, 0),
        ((0, -0.002, 1.088), 0.150, 0.115, 0, 0),
    ], segs=22, mat=mat_white)
    bt_buckle = add_sculpted_box("bt_bkl", (0, -0.128, 1.058), (0.102, 0.036, 0.072), mat=mat_silver, bevel=0.01)
    bt_gem = add_sculpted_box("bt_gem", (0, -0.146, 1.058), (0.042, 0.022, 0.042), rot=(0, math.pi / 4, 0), mat=mat_core, bevel=0.005)
    belt = join_objects("RR_Belt", [belt_ring, bt_buckle, bt_gem])
    bind_to_bone(belt, arm_obj, "Hips")
    created.extend([chest_armor, abs_armor, core, back_armor, belt])

    # ── 4. Aerodynamic Sculpted Anime Helmet, Wrap-Around V-Visor & Swept Fins ──
    helm_shell = add_lofted_tube("hm_base", [
        ((0, -0.036, 1.608), 0.058, 0.068, 0, 0),   # sleek chin tip
        ((0, -0.022, 1.655), 0.094, 0.116, 0, 0),   # jaw
        ((0, -0.006, 1.725), 0.112, 0.136, 0, 0),   # temples/cheekbones
        ((0, 0.010, 1.795), 0.114, 0.142, 0, 0),    # upper brow
        ((0, 0.026, 1.852), 0.078, 0.104, 0, 0),    # aerodynamic crown
        ((0, 0.042, 1.872), 0.026, 0.042, 0, 0),
    ], segs=22, mat=mat_red, crease_front=0.016)
    # Sculpted curved mouthplate hugging jawline
    faceplate = add_curved_shell(
        "RR_Faceplate", (0, -0.008, 1.622), [0.0, 0.038, 0.074], (-0.98, 0.98),
        lambda tz, u: (0.098 + tz * 0.25, 0.122 + tz * 0.18 + (1.0 - abs(u - 0.5) * 2.0) * 0.014, tz * 0.08),
        thickness=0.018, segs_u=14, mat=mat_silver,
    )
    # Curved wrap-around V-visor hugging the helmet contour (NOT a flat brick!)
    visor = add_curved_shell(
        "RR_Visor", (0, -0.004, 1.698), [0.0, 0.034, 0.066], (-1.18, 1.18),
        lambda tz, u: (
            0.116 + tz * 0.05,
            0.142 + tz * 0.04 + (1.0 - abs(u - 0.5) * 2.0) * 0.012,
            abs(u - 0.5) * 0.042,  # swept-up anime V-contour on outer corners!
        ),
        thickness=0.018, segs_u=18, mat=mat_visor,
    )
    # Dorsal crest + twin swept-back side blade fins
    crest_c = add_blade_profile("cr_c", [
        ((0, -0.102, 1.785), 0.016, 0.022),
        ((0, -0.015, 1.878), 0.018, 0.042),
        ((0, 0.085, 1.918), 0.014, 0.048),
        ((0, 0.185, 1.898), 0.005, 0.016),
    ], mat=mat_gold)
    crest_parts = [crest_c]
    for s in (1, -1):
        fin = add_ribbon(f"cr_f_{s}", [
            (s * 0.016, -0.112, 1.778),
            (s * 0.098, -0.052, 1.825),
            (s * 0.172, 0.048, 1.872),
            (s * 0.205, 0.142, 1.892),
        ], [0.014, 0.026, 0.022, 0.004], thickness=0.014, mat=mat_silver)
        crest_parts.append(fin)
        # Ear pod trim
        crest_parts.append(add_lofted_tube(f"cr_ear_{s}", [
            ((s * 0.108, 0.01, 1.73), 0.032, 0.032, 0, s * math.pi / 2),
            ((s * 0.128, 0.01, 1.73), 0.022, 0.022, 0, s * math.pi / 2),
        ], segs=10, mat=mat_gold))
    helmet_crest = join_objects("RR_HelmetCrest", crest_parts)
    bind_to_bone(helm_shell, arm_obj, "Head")
    bind_to_bone(faceplate, arm_obj, "Head")
    bind_to_bone(visor, arm_obj, "Head")
    bind_to_bone(helmet_crest, arm_obj, "Head")
    created.extend([helm_shell, faceplate, visor, helmet_crest])

    # ── 5. Flowing Tapered Swallowtail Energy Scarf (replaces rigid flat planks!) ──
    collar_wrap = add_lofted_tube("sc_collar", [
        ((0, 0.005, 1.522), 0.112, 0.108, 0, 0),
        ((0, 0.008, 1.572), 0.106, 0.102, 0, 0),
    ], segs=18, mat=mat_white)
    # Twin elegant S-curved ribbons sweeping back from the shoulders
    tail_main = add_ribbon("sc_tail_1", [
        (-0.04, 0.122, 1.535),
        (-0.07, 0.228, 1.415),
        (-0.11, 0.305, 1.245),
        (-0.14, 0.375, 1.045),
        (-0.16, 0.455, 0.845),
        (-0.18, 0.545, 0.655),
    ], [0.068, 0.078, 0.072, 0.058, 0.036, 0.006], thickness=0.016, mat=mat_red)
    tail_sub = add_ribbon("sc_tail_2", [
        (0.05, 0.118, 1.532),
        (0.09, 0.215, 1.402),
        (0.14, 0.285, 1.235),
        (0.17, 0.345, 1.055),
        (0.20, 0.415, 0.895),
    ], [0.052, 0.060, 0.052, 0.034, 0.005], thickness=0.014, mat=mat_white)
    scarf = join_objects("RR_Scarf", [collar_wrap, tail_main, tail_sub])
    bind_scarf_gradient(scarf, arm_obj)
    created.append(scarf)

    # ── 6. Swept Shoulder Pauldrons, Contoured Gauntlets, Hip Tassets, Knee Blades, Greaves & Boots ──
    for side, s in [("L", 1), ("R", -1)]:
        # Layered curved shoulder pauldron hugging the deltoid
        p_main = add_lofted_tube(f"pd_m_{side}", [
            ((s * 0.180, 0.0, 1.488), 0.078, 0.096, 0, s * 0.42),
            ((s * 0.242, 0.0, 1.458), 0.092, 0.108, 0, s * 0.35),
            ((s * 0.295, 0.004, 1.405), 0.058, 0.082, 0, s * 0.25),
        ], segs=16, mat=mat_red)
        p_wing = add_sculpted_box(
            f"pd_w_{side}", (s * 0.252, -0.004, 1.488), (0.158, 0.138, 0.038),
            rot=(0.0, s * 0.24, 0.0), mat=mat_white, bevel=0.01, taper_z=(0.82, 1.04),
        )
        p_trim = add_sculpted_box(
            f"pd_t_{side}", (s * 0.305, -0.004, 1.462), (0.052, 0.106, 0.032),
            rot=(0.0, s * 0.48, 0.0), mat=mat_silver, bevel=0.008,
        )
        pauldron = join_objects(f"RR_Pauldron_{side}", [p_main, p_wing, p_trim])
        bind_to_bone(pauldron, arm_obj, f"UpperArm_{side}")

        # Contoured armored forearm vambrace + articulated glove fist
        gv = add_lofted_tube(f"gv_{side}", [
            ((s * 0.256, 0.010, 1.155), 0.054, 0.056, 0, 0),
            ((s * 0.266, 0.0, 1.045), 0.056, 0.058, 0, 0),
            ((s * 0.274, -0.014, 0.915), 0.044, 0.046, 0, 0),
        ], segs=14, mat=mat_white)
        gv_fin = add_sculpted_box(
            f"gv_f_{side}", (s * 0.308, 0.008, 1.055), (0.022, 0.046, 0.185),
            rot=(0.0, s * 0.08, 0.0), mat=mat_red, bevel=0.006,
        )
        hand = add_lofted_tube(f"hn_{side}", [
            ((s * 0.275, -0.020, 0.915), 0.038, 0.042, 0, 0),
            ((s * 0.278, -0.026, 0.855), 0.042, 0.046, 0, 0),
            ((s * 0.276, -0.024, 0.802), 0.030, 0.036, 0, 0),
        ], segs=12, mat=mat_red)
        gauntlet = join_objects(f"RR_Gauntlet_{side}", [gv, gv_fin, hand])
        bind_to_bone(gauntlet, arm_obj, f"Forearm_{side}")

        # Sleek angled side hip tassets hugging thigh contour
        ts_main = add_sculpted_box(
            f"ts_m_{side}", (s * 0.172, 0.005, 0.945), (0.048, 0.158, 0.215),
            rot=(0.05, -s * 0.22, 0.0), mat=mat_red, bevel=0.012, taper_z=(0.76, 1.05),
        )
        ts_trim = add_sculpted_box(
            f"ts_t_{side}", (s * 0.194, -0.002, 0.865), (0.016, 0.142, 0.036),
            rot=(0.05, -s * 0.22, 0.0), mat=mat_gold, bevel=0.005,
        )
        tasset = join_objects(f"RR_Tasset_{side}", [ts_main, ts_trim])
        bind_to_bone(tasset, arm_obj, "Hips")

        # Angular diamond knee guard
        knee = add_sculpted_box(
            f"RR_Knee_{side}", (s * 0.115, -0.068, 0.548), (0.088, 0.048, 0.118),
            rot=(0.14, 0, 0), mat=mat_silver, bevel=0.012, taper_z=(0.78, 0.92),
        )
        bind_to_bone(knee, arm_obj, f"Calf_{side}")

        # Contoured shin greave with sharp red front ridge
        gr_body = add_lofted_tube(f"gr_b_{side}", [
            ((s * 0.115, 0.008, 0.505), 0.068, 0.072, 0, 0),
            ((s * 0.115, 0.012, 0.365), 0.074, 0.080, 0, 0),
            ((s * 0.115, 0.010, 0.165), 0.054, 0.060, 0, 0),
        ], segs=16, mat=mat_white, crease_front=0.016)
        gr_fin = add_sculpted_box(
            f"gr_f_{side}", (s * 0.115, -0.068, 0.328), (0.036, 0.026, 0.315),
            rot=(0.04, 0, 0), mat=mat_red, bevel=0.008,
        )
        greave = join_objects(f"RR_Greave_{side}", [gr_body, gr_fin])
        bind_to_bone(greave, arm_obj, f"Calf_{side}")

        # Sleek armored boot with sloped toe box and silver ankle cuff
        bt_main = add_lofted_tube(f"bt_m_{side}", [
            ((s * 0.115, -0.025, 0.005), 0.058, 0.132, 0, 0),
            ((s * 0.115, -0.022, 0.065), 0.056, 0.122, 0, 0),
            ((s * 0.115, 0.006, 0.135), 0.052, 0.064, 0, 0),
        ], segs=14, mat=mat_red, crease_front=0.012)
        bt_cuff = add_sculpted_box(f"bt_c_{side}", (s * 0.115, -0.006, 0.148), (0.112, 0.126, 0.046), mat=mat_silver, bevel=0.01)
        boot = join_objects(f"RR_Boot_{side}", [bt_main, bt_cuff])
        bind_to_bone(boot, arm_obj, f"Foot_{side}")

        created.extend([pauldron, gauntlet, tasset, knee, greave, boot])

    # ── 7. Ignis Energy Blade (RR_Sword, sleek tapered fuller sword attached to Hand_R) ──
    sw_grip = add_lofted_tube("sw_grp", [
        ((-0.278, -0.026, 0.855), 0.018, 0.022, -0.45, 0),
        ((-0.278, -0.118, 0.722), 0.016, 0.020, -0.45, 0),
    ], segs=10, mat=mat_suit)
    sw_pommel = add_joint_sphere("sw_pm", (-0.278, 0.01, 0.905), 0.024, mat=mat_gold)
    sw_guard = add_sculpted_box("sw_grd", (-0.278, -0.132, 0.708), (0.165, 0.042, 0.036), rot=(-0.45, 0, 0), mat=mat_gold, bevel=0.008)
    sw_emitter = add_sculpted_box("sw_em", (-0.278, -0.160, 0.672), (0.048, 0.028, 0.056), rot=(-0.45, 0, 0), mat=mat_core, bevel=0.006)
    # Build tapered diamond blade in local space pointing forward-down, then rotate cleanly at grip
    blade_pts = [
        ((0, 0, 0.0), 0.044, 0.016),
        ((0, 0, 0.25), 0.048, 0.014),
        ((0, 0, 0.68), 0.038, 0.011),
        ((0, 0, 0.98), 0.020, 0.008),
        ((0, 0, 1.12), 0.003, 0.003),
    ]
    sw_blade = add_blade_profile("sw_bld", blade_pts, mat=mat_blade)
    sw_blade.location = (-0.278, -0.162, 0.665)
    sw_blade.rotation_euler = (-2.02, 0.0, 0.0)
    finalize_mesh(sw_blade, mat=mat_blade, smart_uv=True)
    # Steel spine fuller along the lower third
    sw_spine = add_sculpted_box("sw_spn", (-0.278, -0.255, 0.715), (0.018, 0.026, 0.24), rot=(-2.02, 0, 0), mat=mat_silver, bevel=0.004)
    sword = join_objects("RR_Sword", [sw_grip, sw_pommel, sw_guard, sw_emitter, sw_spine, sw_blade])
    bind_to_bone(sword, arm_obj, "Hand_R")
    created.append(sword)

    # ── 8. Super Mode Battlizer Fins (RR_SuperArmor) ──
    super_parts = []
    for s in (1, -1):
        super_parts.append(add_blade_profile(f"sup_fin_{s}", [
            ((s * 0.24, 0.06, 1.54), 0.018, 0.055),
            ((s * 0.36, 0.14, 1.72), 0.022, 0.088),
            ((s * 0.44, 0.22, 1.88), 0.006, 0.036),
        ], mat=mat_gold))
        super_parts.append(add_sculpted_box(f"sup_core_{s}", (s * 0.31, 0.05, 1.58), (0.038, 0.082, 0.038), rot=(0.2, s * 0.35, 0), mat=mat_core, bevel=0.006))
    super_armor = join_objects("RR_SuperArmor", super_parts)
    bind_to_bone(super_armor, arm_obj, "Chest")
    created.append(super_armor)

    # ── 9. Ultimate Mode Seraph Energy Wings & Halo (RR_UltimateWings / RR_UltimateHalo) ──
    wing_parts = []
    for side, s in [("L", 1), ("R", -1)]:
        for idx, (len_w, elev, drop) in enumerate([(0.92, 0.34, 0.12), (0.76, 0.12, 0.095), (0.58, -0.10, 0.075), (0.42, -0.28, 0.058)]):
            w_rib = add_ribbon(f"wg_{side}_{idx}", [
                (s * 0.16, 0.19, 1.46 + idx * 0.02),
                (s * (0.16 + len_w * 0.55), 0.28, 1.46 + elev * 0.65),
                (s * (0.16 + len_w), 0.38, 1.46 + elev),
            ], [drop * 0.55, drop, 0.008], thickness=0.016, mat=mat_core if idx < 2 else mat_gold)
            wing_parts.append(w_rib)
    wings = join_objects("RR_UltimateWings", wing_parts)
    wings.parent = arm_obj
    wmod = wings.modifiers.new("Armature", "ARMATURE")
    wmod.object = arm_obj
    gl = wings.vertex_groups.new(name="Wing_L")
    gr = wings.vertex_groups.new(name="Wing_R")
    for v in wings.data.vertices:
        (gl if v.co.x >= 0 else gr).add([v.index], 1.0, "REPLACE")

    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.38, minor_radius=0.018, major_segments=32, minor_segments=10,
        location=(0, 0.28, 1.72), rotation=(math.pi / 2, 0, 0),
    )
    halo = finalize_mesh(bpy.context.active_object, mat=mat_gold)
    halo.name = "RR_UltimateHalo"
    bind_to_bone(halo, arm_obj, "Chest")
    created.extend([wings, halo])

    return created


def key_pose(arm_obj, frame: int, poses: dict, loc_hips=None):
    bpy.context.scene.frame_set(frame)
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        if pb.name in poses:
            rx, ry, rz = poses[pb.name]
            pb.rotation_euler = (rx, ry, rz)
        else:
            pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
        if pb.name == "Hips" and loc_hips is not None:
            pb.location = Vector(loc_hips)
            pb.keyframe_insert(data_path="location", frame=frame)


def make_action(arm_obj, name, frames):
    act = bpy.data.actions.new(name=name)
    arm_obj.animation_data_create()
    arm_obj.animation_data.action = act
    for fr, poses, hloc in frames:
        key_pose(arm_obj, fr, poses, hloc)
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, int(frames[0][0]), act)
    arm_obj.animation_data.action = None


def build_all_20_animations(arm_obj):
    # Heroic battle idle: sword arm relaxed slightly outward/back at an iconic diagonal silhouette
    idle_a = {
        "Chest": (0.04, 0, 0.08),
        "Head": (-0.03, 0, -0.06),
        "UpperArm_L": (0.14, 0, -0.18),
        "Forearm_L": (-0.28, 0, 0),
        "UpperArm_R": (0.22, -0.12, 0.28),
        "Forearm_R": (-0.22, 0, 0),
        "Thigh_L": (-0.08, 0, -0.06),
        "Thigh_R": (0.08, 0, 0.06),
        "Scarf_1": (0.16, 0, 0.02),
        "Scarf_2": (0.12, 0, 0.04),
    }
    idle_b = dict(idle_a)
    idle_b.update({
        "Chest": (0.07, 0, 0.08),
        "UpperArm_L": (0.20, 0, -0.20),
        "UpperArm_R": (0.28, -0.12, 0.30),
        "Scarf_1": (0.30, 0, 0.04),
        "Scarf_2": (0.24, 0, 0.08),
    })

    # 1. Idle
    make_action(arm_obj, "Idle", [(1, idle_a, (0, 0, 0)), (18, idle_b, (0, 0, -0.015)), (36, idle_a, (0, 0, 0))])
    # 2. Walk
    make_action(arm_obj, "Walk", [
        (1, {"Thigh_L": (0.42, 0, 0), "Calf_L": (-0.18, 0, 0), "Thigh_R": (-0.42, 0, 0), "UpperArm_L": (-0.35, 0, -0.14), "UpperArm_R": (0.25, 0, 0.22), "Scarf_1": (0.35, 0, 0)}, (0, 0, 0.015)),
        (12, {"Thigh_L": (-0.42, 0, 0), "Thigh_R": (0.42, 0, 0), "Calf_R": (-0.18, 0, 0), "UpperArm_L": (0.35, 0, -0.14), "UpperArm_R": (-0.20, 0, 0.22), "Scarf_1": (0.45, 0, 0.08)}, (0, 0, 0.015)),
        (24, {"Thigh_L": (0.42, 0, 0), "Calf_L": (-0.18, 0, 0), "Thigh_R": (-0.42, 0, 0), "UpperArm_L": (-0.35, 0, -0.14), "UpperArm_R": (0.25, 0, 0.22), "Scarf_1": (0.35, 0, 0)}, (0, 0, 0.015)),
    ])
    # 3. Run
    make_action(arm_obj, "Run", [
        (1, {"Chest": (0.22, 0, 0), "Thigh_L": (0.78, 0, 0), "Calf_L": (-0.42, 0, 0), "Thigh_R": (-0.72, 0, 0), "UpperArm_L": (-0.65, 0, -0.18), "UpperArm_R": (0.48, 0, 0.24), "Scarf_1": (0.65, 0, 0), "Scarf_2": (0.35, 0, 0)}, (0, 0, 0.04)),
        (10, {"Chest": (0.22, 0, 0), "Thigh_L": (-0.72, 0, 0), "Thigh_R": (0.78, 0, 0), "Calf_R": (-0.42, 0, 0), "UpperArm_L": (0.60, 0, -0.18), "UpperArm_R": (-0.45, 0, 0.24), "Scarf_1": (0.75, 0, 0.12)}, (0, 0, 0.04)),
        (20, {"Chest": (0.22, 0, 0), "Thigh_L": (0.78, 0, 0), "Calf_L": (-0.42, 0, 0), "Thigh_R": (-0.72, 0, 0), "UpperArm_L": (-0.65, 0, -0.18), "UpperArm_R": (0.48, 0, 0.24), "Scarf_1": (0.65, 0, 0)}, (0, 0, 0.04)),
    ])
    # 4. Sprint
    make_action(arm_obj, "Sprint", [
        (1, {"Chest": (0.42, 0, 0), "Thigh_L": (0.95, 0, 0), "Calf_L": (-0.55, 0, 0), "Thigh_R": (-0.9, 0, 0), "UpperArm_L": (-0.85, 0, -0.2), "UpperArm_R": (0.68, 0, 0.26), "Scarf_1": (0.95, 0, 0), "Scarf_2": (0.5, 0, 0)}, (0, 0, 0.06)),
        (8, {"Chest": (0.42, 0, 0), "Thigh_L": (-0.9, 0, 0), "Thigh_R": (0.95, 0, 0), "Calf_R": (-0.55, 0, 0), "UpperArm_L": (0.85, 0, -0.2), "UpperArm_R": (-0.65, 0, 0.26), "Scarf_1": (1.05, 0, 0.15)}, (0, 0, 0.06)),
        (16, {"Chest": (0.42, 0, 0), "Thigh_L": (0.95, 0, 0), "Calf_L": (-0.55, 0, 0), "Thigh_R": (-0.9, 0, 0), "UpperArm_L": (-0.85, 0, -0.2), "UpperArm_R": (0.68, 0, 0.26), "Scarf_1": (0.95, 0, 0)}, (0, 0, 0.06)),
    ])
    # 5. Jump
    make_action(arm_obj, "Jump", [
        (1, {"Thigh_L": (0.55, 0, 0), "Calf_L": (-0.65, 0, 0), "Thigh_R": (-0.35, 0, 0), "UpperArm_L": (-0.8, 0, -0.35), "UpperArm_R": (-0.5, 0, 0.35), "Scarf_1": (0.55, 0, 0)}, (0, 0, 0.12)),
        (16, {"Thigh_L": (0.45, 0, 0), "Calf_L": (-0.55, 0, 0), "Thigh_R": (-0.25, 0, 0), "UpperArm_L": (-0.7, 0, -0.3), "UpperArm_R": (-0.4, 0, 0.3), "Scarf_1": (0.7, 0, 0)}, (0, 0, 0.16)),
    ])
    # 6. Fall
    make_action(arm_obj, "Fall", [
        (1, {"Chest": (0.2, 0, 0), "Thigh_L": (0.35, 0, 0), "Thigh_R": (-0.4, 0, 0), "UpperArm_L": (-1.1, 0, -0.45), "UpperArm_R": (-0.9, 0, 0.45), "Scarf_1": (-0.4, 0, 0)}, (0, 0, 0)),
        (14, {"Chest": (0.25, 0, 0), "Thigh_L": (0.42, 0, 0), "Thigh_R": (-0.35, 0, 0), "UpperArm_L": (-1.2, 0, -0.5), "UpperArm_R": (-1.0, 0, 0.5), "Scarf_1": (-0.5, 0, 0)}, (0, 0, 0)),
    ])
    # 7. Landing
    make_action(arm_obj, "Landing", [
        (1, {"Chest": (0.35, 0, 0), "Thigh_L": (0.75, 0, 0), "Calf_L": (-0.9, 0, 0), "Thigh_R": (0.75, 0, 0), "Calf_R": (-0.9, 0, 0), "UpperArm_L": (0.35, 0, -0.3), "UpperArm_R": (0.25, 0, 0.3)}, (0, 0, -0.22)),
        (14, idle_a, (0, 0, 0)),
    ])
    # 8. Dodge
    make_action(arm_obj, "Dodge", [
        (1, {"Chest": (0.55, 0, 0.25), "Thigh_L": (0.65, 0, 0), "Thigh_R": (-0.55, 0, 0), "UpperArm_L": (0.7, 0, -0.35), "UpperArm_R": (0.6, 0, 0.35), "Scarf_1": (1.2, 0, 0.1)}, (0, 0, -0.08)),
        (14, idle_a, (0, 0, 0)),
    ])
    # 9–11. 3-Hit Combo
    make_action(arm_obj, "LightAttack1", [
        (1, {"Chest": (0, 0, -0.5), "UpperArm_R": (-1.55, 0, 0.65), "Forearm_R": (-0.35, 0, 0)}, (0, 0, 0)),
        (7, {"Chest": (0.18, 0, 0.72), "UpperArm_R": (-0.45, 0, -0.85), "Forearm_R": (-0.1, 0, 0), "Scarf_1": (0.8, 0, 0.3)}, (0, -0.12, -0.04)),
        (16, idle_a, (0, 0, 0)),
    ])
    make_action(arm_obj, "LightAttack2", [
        (1, {"Chest": (0.1, 0, 0.65), "UpperArm_R": (-0.95, 0, -0.85)}, (0, 0, 0)),
        (7, {"Chest": (0.12, 0, -0.75), "UpperArm_R": (-1.25, 0, 0.95), "UpperArm_L": (-0.65, 0, -0.45), "Scarf_1": (0.8, 0, -0.3)}, (0, -0.14, -0.03)),
        (16, idle_a, (0, 0, 0)),
    ])
    make_action(arm_obj, "LightAttack3", [
        (1, {"Chest": (-0.1, 0, -0.6), "UpperArm_R": (-2.1, 0, 0.4), "UpperArm_L": (-1.4, 0, -0.35)}, (0, 0, 0.12)),
        (8, {"Chest": (0.45, 0, 0.9), "UpperArm_R": (-0.25, 0, -0.5), "UpperArm_L": (0.45, 0, -0.45), "Scarf_1": (1.1, 0, 0.4)}, (0, -0.22, -0.08)),
        (20, idle_a, (0, 0, 0)),
    ])
    # 12. HeavyAttack
    make_action(arm_obj, "HeavyAttack", [
        (1, {"Chest": (-0.25, 0, -0.3), "UpperArm_R": (-2.45, 0, 0.25), "UpperArm_L": (-2.1, 0, -0.25)}, (0, 0, 0.1)),
        (12, {"Chest": (0.58, 0, 0.45), "UpperArm_R": (0.28, 0, -0.15), "UpperArm_L": (0.15, 0, -0.25), "Thigh_L": (0.48, 0, 0), "Thigh_R": (-0.42, 0, 0)}, (0, -0.18, -0.12)),
        (26, idle_a, (0, 0, 0)),
    ])
    # 13. SpecialAttack
    make_action(arm_obj, "SpecialAttack", [
        (1, {"Chest": (-0.15, 0, -0.8), "UpperArm_R": (-1.5, 0, 1.1), "UpperArm_L": (-1.2, 0, -0.6)}, (0, 0, 0.05)),
        (10, {"Chest": (0.28, 0, 1.15), "UpperArm_R": (-1.1, 0, -0.95), "Scarf_1": (1.2, 0, 0.5)}, (0, -0.24, -0.06)),
        (24, idle_a, (0, 0, 0)),
    ])
    # 14. UltimateAttack
    make_action(arm_obj, "UltimateAttack", [
        (1, {"Chest": (-0.28, 0, 0), "UpperArm_R": (-2.5, 0, 0.5), "UpperArm_L": (-2.5, 0, -0.5), "Wing_L": (0, 0, 0.4), "Wing_R": (0, 0, -0.4)}, (0, 0, 0.45)),
        (16, {"Chest": (0.55, 0, 0.65), "UpperArm_R": (0.35, 0, -0.2), "UpperArm_L": (0.25, 0, -0.3), "Wing_L": (0, 0, -0.2), "Wing_R": (0, 0, 0.2)}, (0, -0.25, -0.1)),
        (32, idle_a, (0, 0, 0)),
    ])
    # 15–16. Hit & Knockback
    make_action(arm_obj, "HitReaction", [
        (1, {"Chest": (-0.38, 0, -0.15), "UpperArm_L": (-0.45, 0, -0.5), "UpperArm_R": (-0.35, 0, 0.45)}, (0, 0.14, 0)),
        (12, idle_a, (0, 0, 0)),
    ])
    make_action(arm_obj, "Knockback", [
        (1, {"Chest": (-0.65, 0, 0), "Thigh_L": (-0.45, 0, 0), "Thigh_R": (-0.35, 0, 0), "UpperArm_L": (-1.1, 0, -0.65), "UpperArm_R": (-1.1, 0, 0.65)}, (0, 0.35, 0.12)),
        (18, idle_a, (0, 0, 0)),
    ])
    # 17–18. Victory & Defeat
    make_action(arm_obj, "Victory", [
        (1, {"Chest": (-0.08, 0, 0.12), "UpperArm_R": (-2.45, 0, 0.22), "UpperArm_L": (-0.35, 0, -0.25), "Scarf_1": (0.45, 0, 0.15)}, (0, 0, 0.02)),
        (24, {"Chest": (-0.12, 0, 0.12), "UpperArm_R": (-2.55, 0, 0.26), "Scarf_1": (0.65, 0, -0.1)}, (0, 0, 0.04)),
    ])
    make_action(arm_obj, "Defeat", [
        (1, {"Chest": (0.48, 0, 0), "Thigh_L": (1.1, 0, 0), "Calf_L": (-1.65, 0, 0), "Thigh_R": (0.65, 0, 0), "Calf_R": (-1.2, 0, 0), "UpperArm_R": (0.35, 0, 0.25)}, (0, 0, -0.44)),
        (24, {"Chest": (0.58, 0, 0), "Thigh_L": (1.1, 0, 0), "Calf_L": (-1.65, 0, 0), "Thigh_R": (0.65, 0, 0), "Calf_R": (-1.2, 0, 0)}, (0, 0, -0.46)),
    ])
    # 19. Transformation
    make_action(arm_obj, "Transformation", [
        (1, {"Chest": (0.25, 0, 0), "UpperArm_L": (-0.55, 0, -0.8), "UpperArm_R": (-0.55, 0, 0.8), "Wing_L": (0, 0, 0.5), "Wing_R": (0, 0, -0.5)}, (0, 0, -0.08)),
        (14, {"Chest": (-0.18, 0, 0), "UpperArm_L": (-1.65, 0, -0.95), "UpperArm_R": (-1.65, 0, 0.95), "Scarf_1": (1.1, 0, 0)}, (0, 0, 0.42)),
        (28, idle_a, (0, 0, 0)),
    ])
    # 20. SwordFinisher
    make_action(arm_obj, "SwordFinisher", [
        (1, {"Chest": (-0.32, 0, -0.85), "UpperArm_R": (-2.4, 0, 0.6), "UpperArm_L": (-1.9, 0, -0.4)}, (0, 0, 0.24)),
        (14, {"Chest": (0.62, 0, 1.25), "UpperArm_R": (0.35, 0, -0.9), "Scarf_1": (1.35, 0, 0.5)}, (0, -0.32, -0.14)),
        (30, idle_a, (0, 0, 0)),
    ])


def export_glb(filepath: str):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_skins=True,
        export_animations=True,
        export_nla_strips=True,
        export_yup=True,
    )
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"Exported {filepath} ({size_kb:.1f} KB)")


def main():
    clear_scene()
    arm_obj = build_armature()
    meshes = build_meshes(arm_obj)
    build_all_20_animations(arm_obj)

    lod0_tris = 0
    for o in meshes:
        if o.type == "MESH":
            o.data.calc_loop_triangles()
            lod0_tris += len(o.data.loop_triangles)
    print(f"LOD0 Total triangles: {lod0_tris}")

    blend_path = os.path.join(SCRIPT_DIR, "red_ranger.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print(f"Saved Blender master: {blend_path}")

    lod0_path = os.path.join(OUT_MODELS_DIR, "red_ranger.glb")
    export_glb(lod0_path)

    # Create genuine LOD1 by applying Decimate ratio=0.48 on mesh data while preserving Armature skinning
    lod1_tris = 0
    for o in meshes:
        if o.type == "MESH":
            bpy.context.view_layer.objects.active = o
            o.select_set(True)
            mod = o.modifiers.new("LOD_Decimate", "DECIMATE")
            mod.ratio = 0.48
            bpy.ops.object.modifier_move_to_index(modifier=mod.name, index=0)
            bpy.ops.object.modifier_apply(modifier=mod.name)
            o.data.calc_loop_triangles()
            lod1_tris += len(o.data.loop_triangles)
            o.select_set(False)
    print(f"LOD1 Total triangles: {lod1_tris}")
    lod1_path = os.path.join(OUT_MODELS_DIR, "red_ranger_lod1.glb")
    export_glb(lod1_path)


if __name__ == "__main__":
    main()
