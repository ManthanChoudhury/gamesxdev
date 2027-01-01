"""Generate twelve stylized, rigged enemy GLBs for Rise of the Zords.

Run from the repository root:
  blender --background --python assets/blender/build_enemy_assets.py

The script creates public/models/enemies/<enemy-kind>.glb and manifest.json.
It requires Blender 4.0+ with the built-in glTF 2.0 exporter.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import bpy
from mathutils import Euler


ROOT = Path(__file__).resolve().parents[2]
OUTPUT_DIR = ROOT / "public" / "models" / "enemies"
FPS = 30
ENEMY_PALETTES = {
    "trooper": ("#334155", "#ef4444"),
    "brute": ("#2a1c22", "#dc2626"),
    "blaster": ("#1f2937", "#f97316"),
    "assassin": ("#1e1b2e", "#f43f5e"),
    "shield": ("#164e63", "#38bdf8"),
    "berserker": ("#3f1724", "#fb7185"),
    "commander": ("#312e4b", "#a855f7"),
    "flyer": ("#172554", "#22d3ee"),
    "specialist": ("#2e1065", "#c084fc"),
    "miniboss": ("#3b1720", "#fb7185"),
    "boss": ("#25121a", "#f59e0b"),
    "finalboss": ("#160b2d", "#facc15"),
}

ANIMATION_FRAMES = {
    "idle": [1, 8, 16, 24, 30],
    "walk": [1, 8, 16, 24, 30],
    "patrol": [1, 6, 12, 18, 24, 30],
    "run": [1, 6, 12, 18, 24, 30],
    "attack": [1, 6, 10, 13, 18, 24, 30],
    "heavy_attack": [1, 8, 14, 20, 26, 30],
    "shoot": [1, 5, 10, 15, 20, 25, 30],
    "hit_reaction": [1, 5, 12, 20, 30],
    "stagger": [1, 8, 16, 24, 30],
    "block": [1, 8, 16, 24, 30],
    "dodge": [1, 5, 10, 16, 22, 30],
    "death": [1, 8, 16, 24, 30],
}


def hex_color(value: str):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))


def make_material(name: str, color: str, metallic: float = 0.55, roughness: float = 0.38, emission: float = 0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*hex_color(color), 1.0)
    mat.use_nodes = True
    principled = mat.node_tree.nodes.get("Principled BSDF")
    if principled:
        principled.inputs["Base Color"].default_value = (*hex_color(color), 1.0)
        principled.inputs["Metallic"].default_value = metallic
        principled.inputs["Roughness"].default_value = roughness
        if "Emission Color" in principled.inputs:
            principled.inputs["Emission Color"].default_value = (*hex_color(color), 1.0)
        elif "Emission" in principled.inputs:
            principled.inputs["Emission"].default_value = (*hex_color(color), 1.0)
        if "Emission Strength" in principled.inputs:
            principled.inputs["Emission Strength"].default_value = emission
    return mat


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.meshes, bpy.data.armatures, bpy.data.actions, bpy.data.materials):
        for item in list(datablocks):
            if item.users == 0:
                datablocks.remove(item)


def make_rig(name: str, flying: bool = False):
    armature_data = bpy.data.armatures.new(f"{name}_ArmatureData")
    armature = bpy.data.objects.new(f"{name}_Armature", armature_data)
    bpy.context.collection.objects.link(armature)
    bpy.context.view_layer.objects.active = armature
    armature.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")

    bones = {
        "root": ((0, 0, 0.0), (0, 0, 0.7), None),
        "spine": ((0, 0, 0.7), (0, 0, 1.85), "root"),
        "head": ((0, 0, 1.85), (0, 0, 2.5), "spine"),
        "upper_arm.L": ((-0.48, 0, 1.65), (-0.88, 0, 1.25), "spine"),
        "forearm.L": ((-0.88, 0, 1.25), (-1.0, 0, 0.88), "upper_arm.L"),
        "upper_arm.R": ((0.48, 0, 1.65), (0.88, 0, 1.25), "spine"),
        "forearm.R": ((0.88, 0, 1.25), (1.0, 0, 0.88), "upper_arm.R"),
        "hand.L": ((-1.0, 0, 0.88), (-1.0, -0.24, 0.78), "forearm.L"),
        "hand.R": ((1.0, 0, 0.88), (1.0, -0.24, 0.78), "forearm.R"),
    }
    if flying:
        bones = {
            "root": ((0, 0, 0.8), (0, 0, 1.45), None),
            "spine": ((0, 0, 1.0), (0, 0, 1.8), "root"),
            "head": ((0, 0, 1.8), (0, 0, 2.15), "spine"),
            "wing.L": ((-0.25, 0, 1.35), (-1.25, 0, 1.35), "spine"),
            "wing.R": ((0.25, 0, 1.35), (1.25, 0, 1.35), "spine"),
        }
    else:
        bones.update({
            "thigh.L": ((-0.25, 0, 0.78), (-0.3, 0, 0.38), "root"),
            "shin.L": ((-0.3, 0, 0.38), (-0.3, 0, 0.05), "thigh.L"),
            "thigh.R": ((0.25, 0, 0.78), (0.3, 0, 0.38), "root"),
            "shin.R": ((0.3, 0, 0.38), (0.3, 0, 0.05), "thigh.R"),
        })

    edit_bones = {}
    for bone_name, (head, tail, parent_name) in bones.items():
        bone = armature_data.edit_bones.new(bone_name)
        bone.head = head
        bone.tail = tail
        edit_bones[bone_name] = bone
    for bone_name, (_, _, parent_name) in bones.items():
        if parent_name:
            edit_bones[bone_name].parent = edit_bones[parent_name]
    bpy.ops.object.mode_set(mode="OBJECT")
    armature.select_set(False)
    return armature


def attach_primitive(armature, bone_name: str, shape: str, name: str, location, dimensions, material, rotation=(0, 0, 0)):
    """Create a weighted armor part with softened silhouettes and clean normals."""
    if shape in ("sphere", "capsule"):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, location=location)
    elif shape == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=1, depth=1, location=location)
    elif shape == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=1, radius2=0.06, depth=1, location=location)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    obj.rotation_euler = rotation
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    # Rounded hard-surface armor keeps the anime silhouette but removes the toy-block edges.
    if shape not in ("sphere", "capsule", "cylinder", "cone"):
        bevel = obj.modifiers.new("Armor_Edge_Bevel", "BEVEL")
        bevel.width = max(0.025, min(dimensions) * 0.34)
        bevel.segments = 5
        bevel.profile = 0.5
        bevel.limit_method = "ANGLE"
        bevel.harden_normals = True
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=bevel.name)

    if shape in ("sphere", "capsule", "cylinder"):
        for polygon in obj.data.polygons:
            polygon.use_smooth = True
    weighted = obj.modifiers.new("Armor_Weighted_Normals", "WEIGHTED_NORMAL")
    weighted.keep_sharp = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=weighted.name)

    obj.data.materials.append(material)
    group = obj.vertex_groups.new(name=bone_name)
    group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    modifier = obj.modifiers.new("Enemy_Armature", "ARMATURE")
    modifier.object = armature
    obj.parent = armature
    return obj


def build_body(armature, kind, armor, accent, undersuit):
    flying = kind == "flyer"
    part = lambda bone, shape, name, loc, dims, mat=armor, rot=(0, 0, 0): attach_primitive(
        armature, bone, shape, f"{kind}_{name}", loc, dims, mat, rot
    )
    if flying:
        part("spine", "sphere", "Core", (0, 0, 1.38), (1.25, 1.0, 0.78))
        part("head", "sphere", "Optic", (0, -0.48, 1.48), (0.42, 0.24, 0.42), accent)
        part("wing.L", "cube", "Left_Wing", (-1.02, 0.02, 1.38), (1.45, 0.16, 0.62), armor, (0, 0.12, 0.12))
        part("wing.R", "cube", "Right_Wing", (1.02, 0.02, 1.38), (1.45, 0.16, 0.62), armor, (0, -0.12, -0.12))
        part("spine", "cylinder", "Halo", (0, 0.2, 1.85), (0.12, 0.12, 0.9), accent, (math.pi / 2, 0, 0))
        return

    width = 1.15
    height = 1.2
    if kind in ("brute", "berserker", "miniboss", "boss", "finalboss"):
        width, height = 1.48, 1.45
    # Organic undersuit foundation and layered armor: the torso is an ellipsoid,
    # not a cube, with separate sculpted pectoral, breastplate and abdominal pieces.
    part("spine", "capsule", "Torso_Undersuit", (0, 0.02, 1.42), (width * 0.9, 0.62, height * 1.1), undersuit)
    part("spine", "capsule", "Chest", (0, -0.015, 1.54), (width, 0.72, height), armor)
    part("spine", "capsule", "Pectoral_L", (-width * 0.24, -0.29, 1.72), (width * 0.54, 0.22, 0.52), armor)
    part("spine", "capsule", "Pectoral_R", (width * 0.24, -0.29, 1.72), (width * 0.54, 0.22, 0.52), armor)
    part("spine", "rounded_box", "Chest_Center_Plate", (0, -0.405, 1.51), (width * 0.28, 0.11, 0.56), accent)
    part("spine", "rounded_box", "Abdominal_Guard", (0, -0.34, 1.06), (width * 0.64, 0.18, 0.38), armor)
    part("spine", "rounded_box", "Belt_Armor", (0, -0.31, 0.84), (0.92, 0.18, 0.22), accent)
    part("spine", "capsule", "Pelvis", (0, 0, 0.77), (0.9, 0.56, 0.48), armor)
    part("head", "capsule", "Helmet_Dome", (0, 0, 2.32), (0.78, 0.69, 0.76), armor)
    part("head", "rounded_box", "Visor_Frame", (0, -0.34, 2.37), (0.66, 0.15, 0.24), undersuit)
    part("head", "capsule", "Energy_Visor", (0, -0.405, 2.39), (0.54, 0.06, 0.14), accent)
    part("head", "capsule", "Optic_L", (-0.16, -0.446, 2.39), (0.12, 0.035, 0.07), armor)
    part("head", "capsule", "Optic_R", (0.16, -0.446, 2.39), (0.12, 0.035, 0.07), armor)
    part("head", "rounded_box", "Jaw_Guard", (0, -0.31, 2.12), (0.50, 0.22, 0.19), armor)
    part("head", "capsule", "Ear_Pod_L", (-0.39, 0.0, 2.32), (0.19, 0.28, 0.30), accent)
    part("head", "capsule", "Ear_Pod_R", (0.39, 0.0, 2.32), (0.19, 0.28, 0.30), accent)
    part("spine", "capsule", "Neck_Joint", (0, 0.02, 2.02), (0.42, 0.46, 0.28), undersuit)
    part("spine", "rounded_box", "Collar_Trim", (0, -0.34, 1.99), (width * 0.82, 0.13, 0.18), accent)
    part("spine", "rounded_box", "Chest_Chevron", (0, -0.365, 1.24), (width * 0.64, 0.1, 0.2), accent)
    for side, sign in (("L", -1), ("R", 1)):
        part(f"thigh.{side}", "capsule", f"Thigh_{side}", (sign * 0.28, 0, 0.62), (0.5, 0.56, 0.74), undersuit)
        part(f"thigh.{side}", "capsule", f"Thigh_Armor_{side}", (sign * 0.28, -0.14, 0.65), (0.5, 0.42, 0.56), armor)
        part(f"shin.{side}", "capsule", f"Shin_{side}", (sign * 0.3, -0.02, 0.22), (0.44, 0.56, 0.54), undersuit)
        part(f"shin.{side}", "rounded_box", f"Greave_{side}", (sign * 0.3, -0.30, 0.24), (0.36, 0.13, 0.4), armor)
        part(f"thigh.{side}", "capsule", f"Knee_Guard_{side}", (sign * 0.3, -0.34, 0.48), (0.34, 0.18, 0.30), accent)
        part(f"upper_arm.{side}", "capsule", f"Shoulder_{side}", (sign * 0.74, 0, 1.65), (0.76, 0.78, 0.70), armor)
        part(f"upper_arm.{side}", "capsule", f"Pauldron_{side}", (sign * 0.75, -0.20, 1.77), (0.66, 0.42, 0.46), armor)
        part(f"upper_arm.{side}", "rounded_box", f"Pauldron_Trim_{side}", (sign * 0.77, -0.39, 1.78), (0.5, 0.12, 0.18), accent)
        part(f"upper_arm.{side}", "capsule", f"Bicep_Undersuit_{side}", (sign * 0.82, 0.02, 1.35), (0.38, 0.42, 0.58), undersuit)
        part(f"forearm.{side}", "capsule", f"Forearm_{side}", (sign * 0.94, -0.02, 1.12), (0.50, 0.55, 0.74), armor)
        part(f"forearm.{side}", "capsule", f"Elbow_Guard_{side}", (sign * 0.94, -0.31, 1.34), (0.31, 0.18, 0.30), accent)
        part("root", "capsule", f"Boot_{side}", (sign * 0.3, -0.13, 0.09), (0.52, 0.78, 0.22), armor)
        part("root", "rounded_box", f"Boot_Trim_{side}", (sign * 0.3, -0.28, 0.14), (0.40, 0.08, 0.16), accent)
    part("spine", "capsule", "Power_Core", (0, -0.43, 1.55), (0.36, 0.18, 0.42), accent)
    part("spine", "capsule", "Back_Reactor", (0, 0.36, 1.55), (0.68, 0.28, 0.82), armor)
    part("spine", "capsule", "Reactor_Light", (0, 0.52, 1.56), (0.30, 0.08, 0.54), accent)

    if kind in ("brute", "berserker", "commander", "miniboss", "boss", "finalboss"):
        horn_height = 1.05 if kind in ("boss", "finalboss") else 0.72
        part("head", "cone", "Horn_L", (-0.42, 0, 2.78), (0.28, 0.32, horn_height), accent, (0, -0.35, -0.28))
        part("head", "cone", "Horn_R", (0.42, 0, 2.78), (0.28, 0.32, horn_height), accent, (0, 0.35, 0.28))

    if kind == "trooper":
        # Distinctive Vanguard Trooper silhouette: split crest, angular cheek shells,
        # asymmetric pauldrons and a layered chest mark make the grunt identifiable at range.
        part("head", "cone", "Helmet_Crest", (0, 0.02, 2.73), (0.24, 0.28, 0.58), accent)
        part("head", "rounded_box", "Helmet_Brow_Ridge", (0, -0.46, 2.55), (0.82, 0.14, 0.13), accent)
        part("head", "rounded_box", "Helmet_Cheek_L", (-0.32, -0.37, 2.22), (0.24, 0.16, 0.31), armor)
        part("head", "rounded_box", "Helmet_Cheek_R", (0.32, -0.37, 2.22), (0.24, 0.16, 0.31), armor)
        part("head", "rounded_box", "Helmet_Jaw_Vent", (0, -0.45, 2.14), (0.31, 0.09, 0.12), accent)
        part("head", "rounded_box", "Helmet_Temple_L", (-0.43, -0.03, 2.34), (0.13, 0.35, 0.27), accent)
        part("head", "rounded_box", "Helmet_Temple_R", (0.43, -0.03, 2.34), (0.13, 0.35, 0.27), armor)

        part("spine", "rounded_box", "Vanguard_Chest_Plate", (0, -0.47, 1.65), (0.72, 0.13, 0.48), armor)
        part("spine", "rounded_box", "Vanguard_Chest_Insignia", (0, -0.56, 1.66), (0.20, 0.06, 0.32), accent)
        part("spine", "rounded_box", "Abdominal_Segmented_Left", (-0.20, -0.40, 1.02), (0.31, 0.10, 0.19), accent)
        part("spine", "rounded_box", "Abdominal_Segmented_Right", (0.20, -0.40, 1.02), (0.31, 0.10, 0.19), armor)

        # The left shoulder carries a larger command pauldron; the right stays mobile.
        part("upper_arm.L", "capsule", "Vanguard_Left_Pauldron", (-0.78, -0.15, 1.82), (0.86, 0.78, 0.68), armor)
        part("upper_arm.L", "rounded_box", "Pauldron_Red_Inlay", (-0.82, -0.48, 1.85), (0.57, 0.12, 0.16), accent)
        part("upper_arm.L", "cone", "Pauldron_Outer_Fin", (-1.12, 0.0, 1.91), (0.24, 0.30, 0.48), accent, (0, 0, -0.34))
        part("upper_arm.R", "rounded_box", "Right_Shoulder_Ridge", (0.76, -0.36, 1.82), (0.56, 0.13, 0.18), accent)
        part("thigh.L", "rounded_box", "Left_Thigh_Crest", (-0.30, -0.34, 0.70), (0.30, 0.11, 0.34), accent)
        part("shin.R", "rounded_box", "Right_Greave_Ridge", (0.30, -0.38, 0.25), (0.13, 0.08, 0.38), accent)
        part("root", "rounded_box", "Back_Fin_L", (-0.52, 0.36, 1.78), (0.2, 0.18, 0.78), accent, (0, -0.18, -0.24))
        part("root", "rounded_box", "Back_Fin_R", (0.52, 0.36, 1.78), (0.2, 0.18, 0.78), accent, (0, 0.18, 0.24))

        # Articulated glove pieces are weighted to the hand bones, not the forearms.
        for side, sign in (("L", -1), ("R", 1)):
            hand_bone = f"hand.{side}"
            part(hand_bone, "capsule", f"Glove_Palm_{side}", (sign * 1.02, -0.17, 0.79), (0.34, 0.24, 0.25), undersuit)
            part(hand_bone, "rounded_box", f"Glove_Knuckle_{side}", (sign * 1.02, -0.34, 0.86), (0.32, 0.10, 0.13), armor)
            part(hand_bone, "capsule", f"Glove_Thumb_{side}", (sign * 0.84, -0.28, 0.79), (0.16, 0.20, 0.18), armor)
            for finger_index, finger_x in enumerate((0.91, 1.00, 1.09), start=1):
                part(hand_bone, "capsule", f"Glove_Finger_{side}_{finger_index}", (sign * finger_x, -0.32, 0.70), (0.075, 0.17, 0.15), undersuit)

        # Compact hooked energy cleaver. Every weapon component is skinned to hand.R,
        # so the complete assembly follows the wrist through attack, hit and death poses.
        part("hand.R", "cylinder", "Weapon_Handle", (1.02, -0.38, 0.96), (0.12, 0.12, 0.54), undersuit)
        part("hand.R", "cylinder", "Weapon_Grip_Band_Lower", (1.02, -0.38, 0.76), (0.17, 0.17, 0.06), accent)
        part("hand.R", "cylinder", "Weapon_Grip_Band_Upper", (1.02, -0.38, 1.15), (0.17, 0.17, 0.06), armor)
        part("hand.R", "sphere", "Weapon_Pommel", (1.02, -0.38, 0.66), (0.20, 0.20, 0.16), accent)
        part("hand.R", "rounded_box", "Weapon_Guard", (1.02, -0.41, 1.25), (0.58, 0.14, 0.13), armor)
        part("hand.R", "capsule", "Weapon_Emitter", (1.02, -0.43, 1.34), (0.22, 0.13, 0.18), accent)
        part("hand.R", "rounded_box", "Weapon_Cleaver_Core", (1.02, -0.42, 1.66), (0.23, 0.14, 0.63), armor)
        part("hand.R", "rounded_box", "Weapon_Energy_Edge", (0.91, -0.50, 1.66), (0.055, 0.055, 0.57), accent)
        part("hand.R", "rounded_box", "Weapon_Hooked_Tip", (1.22, -0.43, 1.91), (0.43, 0.13, 0.16), accent, (0, 0, -0.34))
        part("hand.R", "cone", "Weapon_Tip", (0.98, -0.42, 1.99), (0.17, 0.16, 0.23), accent)
    elif kind == "blaster":
        part("forearm.R", "capsule", "Plasma_Cannon_Body", (0.98, -0.55, 1.2), (0.34, 1.15, 0.34), armor, (math.pi / 2, 0, 0))
        part("forearm.R", "cylinder", "Plasma_Cannon_Muzzle", (0.98, -1.10, 1.2), (0.38, 0.28, 0.38), accent, (math.pi / 2, 0, 0))
        part("forearm.R", "rounded_box", "Cannon_Rail", (0.98, -0.56, 1.42), (0.18, 0.72, 0.12), accent)
        part("forearm.R", "capsule", "Ammo_Canister", (1.18, -0.34, 1.02), (0.22, 0.5, 0.24), undersuit)
    elif kind == "assassin":
        part("forearm.L", "cube", "Left_Dagger", (-1.0, -0.52, 1.0), (0.08, 0.95, 0.12), accent, (0.45, 0, 0))
        part("forearm.R", "cube", "Right_Dagger", (1.0, -0.52, 1.0), (0.08, 0.95, 0.12), accent, (0.45, 0, 0))
        part("root", "cube", "Back_Cowl", (0, 0.34, 1.78), (0.9, 0.12, 1.0), armor, (0.18, 0, 0))
    elif kind == "shield":
        part("upper_arm.L", "cube", "Aegis_Shield", (-1.12, -0.48, 1.36), (0.95, 0.18, 1.2), accent, (0, 0.12, -0.15))
    elif kind == "berserker":
        for side, sign in (("L", -1), ("R", 1)):
            part(f"forearm.{side}", "cube", f"Cleave_Blade_{side}", (sign * 1.02, -0.65, 0.95), (0.18, 1.45, 0.48), accent, (0, 0, sign * 0.12))
    elif kind == "commander":
        part("root", "cube", "Command_Cape", (0, 0.42, 1.48), (1.05, 0.1, 1.65), accent, (0.08, 0, 0))
        part("forearm.R", "cylinder", "Command_Staff", (1.0, -0.5, 1.2), (0.1, 0.1, 2.2), accent)
    elif kind == "specialist":
        part("forearm.R", "cylinder", "Void_Staff", (1.0, -0.52, 1.0), (0.12, 0.12, 2.25), accent)
        part("forearm.R", "sphere", "Staff_Orb", (1.0, -0.52, 2.0), (0.48, 0.48, 0.48), accent)
    elif kind in ("miniboss", "boss", "finalboss"):
        part("forearm.R", "cube", "War_Glaive", (1.02, -0.7, 0.96), (0.2, 2.0, 0.42), accent, (0.2, 0, 0))
        part("spine", "cube", "Left_Pauldron", (-0.82, 0, 2.0), (0.82, 0.74, 0.52), accent, (0, 0, -0.12))
        part("spine", "cube", "Right_Pauldron", (0.82, 0, 2.0), (0.82, 0.74, 0.52), accent, (0, 0, 0.12))
        if kind == "finalboss":
            part("spine", "cube", "Rift_Wing_L", (-1.36, 0.5, 2.0), (1.45, 0.14, 1.9), accent, (0, -0.42, -0.2))
            part("spine", "cube", "Rift_Wing_R", (1.36, 0.5, 2.0), (1.45, 0.14, 1.9), accent, (0, 0.42, 0.2))
            part("head", "cylinder", "Emperor_Halo", (0, 0.42, 2.7), (0.1, 0.1, 1.5), accent, (math.pi / 2, 0, 0))


def animate_rig(armature, kind):
    bone_names = [bone.name for bone in armature.data.bones]
    def rotations_for(action_name, frame):
        wave = math.sin((frame / 30.0) * math.tau)
        if kind == "trooper":
            scan = math.sin((frame / 30.0) * math.tau * 0.5)
            if action_name == "idle":
                return {
                    "spine": (wave * 0.025, 0, 0),
                    "head": (0, scan * 0.075, 0),
                    "upper_arm.R": (-0.22, 0, 0.08),
                    "forearm.R": (-0.10, 0, 0),
                }
            if action_name == "patrol":
                return {
                    "thigh.L": (wave * 0.34, 0, 0),
                    "thigh.R": (-wave * 0.34, 0, 0),
                    "shin.L": (max(0, -wave) * 0.24, 0, 0),
                    "shin.R": (max(0, wave) * 0.24, 0, 0),
                    "upper_arm.L": (-wave * 0.22, 0, 0),
                    "upper_arm.R": (wave * 0.12 - 0.20, 0, 0.06),
                    "forearm.R": (-0.12, 0, 0),
                    "spine": (0, 0, wave * 0.035),
                    "head": (0, scan * 0.045, 0),
                }
            if action_name == "attack":
                if frame <= 6:
                    t = frame / 6.0
                    return {
                        "upper_arm.R": (-0.35 - 0.90 * t, 0, -0.08),
                        "forearm.R": (-0.12 - 0.55 * t, 0, 0),
                        "upper_arm.L": (0.10 * t, 0, 0),
                        "spine": (0, 0, -0.12 * t),
                    }
                if frame <= 13:
                    t = (frame - 6) / 7.0
                    return {
                        "upper_arm.R": (-1.25 + 2.15 * t, 0, -0.08 + 0.24 * t),
                        "forearm.R": (-0.67 + 1.05 * t, 0, 0.05),
                        "upper_arm.L": (0.10 - 0.34 * t, 0, 0),
                        "spine": (0, 0, -0.12 + 0.38 * t),
                    }
                if frame <= 18:
                    t = (frame - 13) / 5.0
                    return {
                        "upper_arm.R": (0.90 - 0.48 * t, 0, 0.16),
                        "forearm.R": (0.38 - 0.18 * t, 0, 0.05),
                        "spine": (0.06, 0, 0.26 - 0.20 * t),
                    }
                t = (frame - 18) / 12.0
                return {
                    "upper_arm.R": (0.42 * (1 - t) - 0.20 * t, 0, 0.16 * (1 - t)),
                    "forearm.R": (0.20 * (1 - t) - 0.10 * t, 0, 0),
                    "spine": (0.06 * (1 - t), 0, 0.06 * (1 - t)),
                }
            if action_name == "hit_reaction":
                strength = math.sin((frame / 30.0) * math.pi)
                return {
                    "spine": (strength * 0.48, 0, -strength * 0.32),
                    "head": (strength * 0.22, 0, strength * 0.10),
                    "upper_arm.R": (-0.22 + strength * 0.58, 0, -strength * 0.12),
                    "forearm.R": (-0.10 + strength * 0.30, 0, 0),
                    "upper_arm.L": (-strength * 0.28, 0, 0),
                }
            if action_name == "death":
                t = min(1.0, max(0.0, (frame - 1) / 29.0))
                return {
                    "root": (t * 0.72, t * 0.18, -t * 0.42),
                    "spine": (t * 0.38, 0, t * 0.16),
                    "head": (t * 0.18, 0, -t * 0.12),
                    "upper_arm.R": (t * 1.05, 0, -t * 0.35),
                    "forearm.R": (t * 0.35, 0, 0),
                    "upper_arm.L": (-t * 0.72, 0, t * 0.24),
                    "thigh.L": (t * 0.50, 0, 0),
                    "thigh.R": (-t * 0.32, 0, 0),
                }
        if action_name == "idle":
            return {"spine": (wave * 0.025, 0, 0), "head": (0, wave * 0.025, 0)}
        if action_name in ("walk", "patrol"):
            return {"thigh.L": (wave * 0.42, 0, 0), "thigh.R": (-wave * 0.42, 0, 0),
                    "shin.L": (max(0, -wave) * 0.18, 0, 0), "shin.R": (max(0, wave) * 0.18, 0, 0),
                    "upper_arm.L": (-wave * 0.3, 0, 0), "upper_arm.R": (wave * 0.3, 0, 0)}
        if action_name == "run":
            return {"thigh.L": (wave * 0.72, 0, 0), "thigh.R": (-wave * 0.72, 0, 0),
                    "upper_arm.L": (-wave * 0.58, 0, 0), "upper_arm.R": (wave * 0.58, 0, 0),
                    "spine": (0.12, 0, 0)}
        if action_name == "attack":
            strength = math.sin((frame / 30.0) * math.pi)
            return {"upper_arm.R": (-strength * 1.45, 0, 0), "forearm.R": (-strength * 0.65, 0, 0),
                    "spine": (0, 0, -strength * 0.22)}
        if action_name == "heavy_attack":
            strength = math.sin((frame / 30.0) * math.pi)
            return {"upper_arm.R": (-strength * 2.0, 0, 0), "forearm.R": (-strength * 0.85, 0, 0),
                    "spine": (strength * 0.28, 0, strength * 0.3)}
        if action_name == "shoot":
            strength = math.sin((frame / 30.0) * math.pi)
            if kind == "flyer":
                return {"wing.L": (0, 0, -strength * 0.2), "wing.R": (0, 0, strength * 0.2),
                        "spine": (-strength * 0.18, 0, 0), "head": (strength * 0.08, 0, 0)}
            return {"upper_arm.R": (-0.72 - strength * 0.34, 0, 0),
                    "forearm.R": (-0.28 - strength * 0.22, 0, 0),
                    "upper_arm.L": (-0.42 - strength * 0.16, 0, 0),
                    "spine": (-strength * 0.12, 0, 0), "head": (strength * 0.06, 0, 0)}
        if action_name == "hit_reaction":
            strength = math.sin((frame / 30.0) * math.pi)
            return {"spine": (strength * 0.45, 0, -strength * 0.35), "head": (strength * 0.2, 0, 0)}
        if action_name == "stagger":
            strength = math.sin((frame / 30.0) * math.pi)
            return {"spine": (strength * 0.6, 0, strength * 0.22), "head": (-strength * 0.25, 0, 0)}
        if action_name == "block":
            return {"upper_arm.L": (-0.95, 0, 0), "forearm.L": (-0.55, 0, 0), "spine": (0.08, 0, 0)}
        if action_name == "dodge":
            strength = math.sin((frame / 30.0) * math.pi)
            return {"root": (0, 0, strength * 0.25), "spine": (strength * 0.45, 0, 0)}
        if action_name == "death":
            strength = min(1.0, max(0.0, frame / 30.0))
            return {"root": (0, strength * 0.95, 0), "spine": (strength * 0.3, 0, 0)}
        return {}

    for action_name, frames in ANIMATION_FRAMES.items():
        action = bpy.data.actions.new(f"{action_name}")
        armature.animation_data_create()
        armature.animation_data.action = action
        for frame in frames:
            bpy.context.scene.frame_set(frame)
            for pose_bone in armature.pose.bones:
                pose_bone.rotation_mode = "XYZ"
                pose_bone.rotation_euler = (0, 0, 0)
                pose_bone.location = (0, 0, 0)
            for bone_name, rotation in rotations_for(action_name, frame).items():
                if bone_name in bone_names:
                    armature.pose.bones[bone_name].rotation_euler = Euler(rotation, "XYZ")
            for pose_bone in armature.pose.bones:
                pose_bone.keyframe_insert(data_path="rotation_euler", frame=frame, group=pose_bone.name)
                pose_bone.keyframe_insert(data_path="location", frame=frame, group=pose_bone.name)


def export_enemy(kind: str):
    clear_scene()
    armor_hex, accent_hex = ENEMY_PALETTES[kind]
    armor = make_material(f"{kind}_Armor", armor_hex, 0.72, 0.32)
    accent = make_material(f"{kind}_Energy", accent_hex, 0.35, 0.24, 2.0)
    undersuit = make_material(f"{kind}_Undersuit", "#111827", 0.3, 0.62)
    armature = make_rig(kind, flying=(kind == "flyer"))
    build_body(armature, kind, armor, accent, undersuit)
    animate_rig(armature, kind)

    # Select the complete rig hierarchy for GLB export.
    bpy.ops.object.select_all(action="DESELECT")
    armature.select_set(True)
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH" and obj.parent == armature:
            obj.select_set(True)
    bpy.context.view_layer.objects.active = armature
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = 30

    output = OUTPUT_DIR / f"{kind}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(output),
        export_format="GLB",
        use_selection=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_skins=True,
        export_apply=True,
        export_yup=True,
    )
    print(f"[enemy-assets] exported {output}")


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    for kind in ENEMY_PALETTES:
        export_enemy(kind)
    manifest = {
        "schemaVersion": 1,
        "generatedBy": "assets/blender/build_enemy_assets.py",
        "animationStates": list(ANIMATION_FRAMES.keys()),
        "assets": [
            {"kind": kind, "file": f"{kind}.glb", "animations": list(ANIMATION_FRAMES.keys())}
            for kind in ENEMY_PALETTES
        ],
    }
    (OUTPUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"[enemy-assets] wrote manifest for {len(ENEMY_PALETTES)} enemy rigs")


if __name__ == "__main__":
    main()
