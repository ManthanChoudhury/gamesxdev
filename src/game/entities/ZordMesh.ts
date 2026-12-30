import { PBRMetallicRoughnessMaterial } from '@babylonjs/core/Materials/PBR/pbrMetallicRoughnessMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { ZordSpec } from '../types';
import { disposeHierarchyWithMaterials } from '../utils/dispose';
import { applyRigCelOutline } from '../vfx/AnimeStyle';

export interface MechRig {
  root: TransformNode;
  body: TransformNode;
  leftArm: TransformNode;
  rightArm: TransformNode;
  leftLeg: TransformNode;
  rightLeg: TransformNode;
  swordNode?: TransformNode;
  animate: (time: number, moveSpeed: number, attackProgress: number, comboStep?: number) => void;
  dispose: () => void;
}

export function buildIndividualZord(scene: Scene, zord: ZordSpec): MechRig {
  const root = new TransformNode(`zord_${zord.id}`, scene);
  const body = new TransformNode(`zord_${zord.id}_body`, scene);
  body.parent = root;

  const primary = new PBRMetallicRoughnessMaterial(`zmat_p_${zord.id}`, scene);
  primary.baseColor = Color3.FromHexString(zord.primaryColor);
  primary.metallic = 0.72;
  primary.roughness = 0.25;

  const secondary = new PBRMetallicRoughnessMaterial(`zmat_s_${zord.id}`, scene);
  secondary.baseColor = Color3.FromHexString(zord.secondaryColor);
  secondary.metallic = 0.8;
  secondary.roughness = 0.22;

  const glow = new StandardMaterial(`zmat_g_${zord.id}`, scene);
  const glowColor = Color3.FromHexString(zord.emissiveColor);
  glow.diffuseColor = glowColor;
  glow.emissiveColor = glowColor.scale(2.1);

  const scale = zord.heightScale;

  // Massive legs
  const leftLeg = new TransformNode(`zord_${zord.id}_legL`, scene);
  leftLeg.position = new Vector3(-1.35, 2.5, 0);
  leftLeg.parent = body;
  const legLM = MeshBuilder.CreateBox(`z_legL_${zord.id}`, { width: 1.35, height: 2.6, depth: 1.65 }, scene);
  legLM.position.y = -1.2;
  legLM.material = secondary;
  legLM.parent = leftLeg;

  const rightLeg = new TransformNode(`zord_${zord.id}_legR`, scene);
  rightLeg.position = new Vector3(1.35, 2.5, 0);
  rightLeg.parent = body;
  const legRM = MeshBuilder.CreateBox(`z_legR_${zord.id}`, { width: 1.35, height: 2.6, depth: 1.65 }, scene);
  legRM.position.y = -1.2;
  legRM.material = secondary;
  legRM.parent = rightLeg;

  // Hull / Torso scaled to archetype silhouette
  const torso = MeshBuilder.CreateBox(
    `z_torso_${zord.id}`,
    {
      width: zord.archetype === 'mastodon' ? 4.4 : zord.archetype === 'tricera' ? 4.1 : 3.4,
      height: zord.archetype === 'ptera' ? 1.8 : 2.9,
      depth: zord.archetype === 'tyranno' || zord.archetype === 'dragon' ? 4.4 : 4.8,
    },
    scene
  );
  torso.position = new Vector3(0, 3.6, 0);
  torso.material = primary;
  torso.parent = body;

  const core = MeshBuilder.CreateCylinder(`z_core_${zord.id}`, { height: 0.5, diameter: 1.4, tessellation: 6 }, scene);
  core.rotation.x = Math.PI / 2;
  core.position = new Vector3(0, 3.6, 2.35);
  core.material = glow;
  core.parent = body;

  // Head / Snout
  const head = MeshBuilder.CreateBox(`z_head_${zord.id}`, { width: 2.1, height: 1.5, depth: 2.4 }, scene);
  head.position = new Vector3(0, 5.2, 2.0);
  head.material = primary;
  head.parent = body;

  const eyeL = MeshBuilder.CreateBox(`z_eyeL_${zord.id}`, { width: 0.55, height: 0.28, depth: 0.2 }, scene);
  eyeL.position = new Vector3(-0.6, 5.4, 3.2);
  eyeL.material = glow;
  eyeL.parent = body;
  const eyeR = MeshBuilder.CreateBox(`z_eyeR_${zord.id}`, { width: 0.55, height: 0.28, depth: 0.2 }, scene);
  eyeR.position = new Vector3(0.6, 5.4, 3.2);
  eyeR.material = glow;
  eyeR.parent = body;

  // Rear armored thrusters, dorsal spine, and glowing energy vents (key for 3rd-person view!)
  const spine = MeshBuilder.CreateBox(`z_spine_${zord.id}`, { width: 1.05, height: 0.65, depth: 3.4 }, scene);
  spine.position = new Vector3(0, 5.15, -0.5);
  spine.material = secondary;
  spine.parent = body;

  const backPlate = MeshBuilder.CreateBox(`z_bplate_${zord.id}`, { width: 2.6, height: 1.85, depth: 0.45 }, scene);
  backPlate.position = new Vector3(0, 3.75, -2.35);
  backPlate.material = secondary;
  backPlate.parent = body;

  const thrusterL = MeshBuilder.CreateCylinder(`z_thrL_${zord.id}`, { height: 0.9, diameterTop: 0.68, diameterBottom: 0.92, tessellation: 10 }, scene);
  thrusterL.rotation.x = Math.PI / 2;
  thrusterL.position = new Vector3(-0.92, 3.65, -2.75);
  thrusterL.material = glow;
  thrusterL.parent = body;

  const thrusterR = thrusterL.clone(`z_thrR_${zord.id}`);
  thrusterR.position.x = 0.92;
  thrusterR.parent = body;

  const shoulderTrimL = MeshBuilder.CreateBox(`z_stL_${zord.id}`, { width: 0.95, height: 0.35, depth: 2.4 }, scene);
  shoulderTrimL.position = new Vector3(-1.45, 5.05, -0.2);
  shoulderTrimL.material = glow;
  shoulderTrimL.parent = body;
  const shoulderTrimR = shoulderTrimL.clone(`z_stR_${zord.id}`);
  shoulderTrimR.position.x = 1.45;
  shoulderTrimR.parent = body;

  // Archetype details
  if (zord.archetype === 'tyranno' || zord.archetype === 'dragon') {
    const tail = MeshBuilder.CreateBox(`z_tail_${zord.id}`, { width: 1.25, height: 1.0, depth: 4.5 }, scene);
    tail.position = new Vector3(0, 3.0, -3.9);
    tail.rotation.x = 0.2;
    tail.material = primary;
    tail.parent = body;
  }
  if (zord.archetype === 'tricera') {
    const hornL = MeshBuilder.CreateCylinder(`z_hornL`, { height: 2.3, diameterTop: 0.08, diameterBottom: 0.42 }, scene);
    hornL.rotation.x = Math.PI / 2;
    hornL.position = new Vector3(-0.75, 5.7, 3.7);
    hornL.material = secondary;
    hornL.parent = body;
    const hornR = hornL.clone('z_hornR');
    hornR.position.x = 0.75;
    hornR.parent = body;
  }
  if (zord.archetype === 'ptera' || zord.archetype === 'dragon') {
    const wingL = MeshBuilder.CreateBox(`z_wingL_${zord.id}`, { width: 5.4, height: 0.32, depth: 2.2 }, scene);
    wingL.position = new Vector3(-4.2, 4.7, -0.5);
    wingL.rotation.z = 0.28;
    wingL.material = glow;
    wingL.parent = body;
    const wingR = MeshBuilder.CreateBox(`z_wingR_${zord.id}`, { width: 5.4, height: 0.32, depth: 2.2 }, scene);
    wingR.position = new Vector3(4.2, 4.7, -0.5);
    wingR.rotation.z = -0.28;
    wingR.material = glow;
    wingR.parent = body;
  }
  if (zord.archetype === 'mastodon') {
    const trunk = MeshBuilder.CreateBox(`z_trunk`, { width: 0.9, height: 2.4, depth: 0.9 }, scene);
    trunk.position = new Vector3(0, 3.8, 3.5);
    trunk.rotation.x = -0.35;
    trunk.material = secondary;
    trunk.parent = body;
  }

  // Arms / Cannons
  const leftArm = new TransformNode(`zord_${zord.id}_armL`, scene);
  leftArm.position = new Vector3(-2.35, 3.9, 0.4);
  leftArm.parent = body;
  const armLM = MeshBuilder.CreateBox(`z_armL_${zord.id}`, { width: 1.05, height: 1.25, depth: 2.7 }, scene);
  armLM.position.z = 1.0;
  armLM.material = secondary;
  armLM.parent = leftArm;

  const rightArm = new TransformNode(`zord_${zord.id}_armR`, scene);
  rightArm.position = new Vector3(2.35, 3.9, 0.4);
  rightArm.parent = body;
  const armRM = MeshBuilder.CreateBox(`z_armR_${zord.id}`, { width: 1.05, height: 1.25, depth: 2.7 }, scene);
  armRM.position.z = 1.0;
  armRM.material = secondary;
  armRM.parent = rightArm;

  const cannonL = MeshBuilder.CreateCylinder(`z_canL_${zord.id}`, { height: 1.6, diameter: 0.55 }, scene);
  cannonL.rotation.x = Math.PI / 2;
  cannonL.position.z = 2.6;
  cannonL.material = glow;
  cannonL.parent = leftArm;
  const cannonR = cannonL.clone(`z_canR_${zord.id}`);
  cannonR.parent = rightArm;

  root.scaling.setAll(scale);

  return {
    root,
    body,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    animate: (time, moveSpeed, attackProgress) => {
      if (moveSpeed > 0.08) {
        const s = Math.sin(time * 5.2);
        leftLeg.rotation.x = s * 0.42;
        rightLeg.rotation.x = -s * 0.42;
        body.position.y = Math.abs(s) * 0.35;
      } else {
        leftLeg.rotation.x = 0;
        rightLeg.rotation.x = 0;
        body.position.y = Math.sin(time * 2) * 0.14;
      }
      if (attackProgress > 0) {
        const p = Math.sin(attackProgress * Math.PI);
        rightArm.rotation.x = -0.6 * p;
        leftArm.rotation.x = -0.6 * p;
        body.rotation.x = 0.16 * p;
      } else {
        rightArm.rotation.x = 0;
        leftArm.rotation.x = 0;
        body.rotation.x = 0;
      }
    },
    dispose: () => disposeHierarchyWithMaterials(root),
  };
}

export function buildMegazord(scene: Scene): MechRig {
  const root = new TransformNode('megazord_root', scene);
  const body = new TransformNode('megazord_body', scene);
  body.parent = root;

  const makeMat = (name: string, hex: string, metallic = 0.72, roughness = 0.22) => {
    const m = new PBRMetallicRoughnessMaterial(name, scene);
    m.baseColor = Color3.FromHexString(hex);
    m.metallic = metallic;
    m.roughness = roughness;
    return m;
  };
  const blueMat = makeMat('mz_blue', '#1d4ed8');
  const yellowMat = makeMat('mz_yellow', '#eab308');
  const blackMat = makeMat('mz_black', '#1e2430');
  const pinkMat = makeMat('mz_pink', '#db2777');
  const goldMat = makeMat('mz_gold', '#facc15', 0.85, 0.2);
  goldMat.emissiveColor = Color3.FromHexString('#b45309').scale(0.35);
  const silverMat = makeMat('mz_silver', '#f1f5f9', 0.85, 0.18);
  const redTrimMat = makeMat('mz_red_trim', '#ef4444', 0.72, 0.24);
  redTrimMat.emissiveColor = Color3.FromHexString('#dc2626').scale(0.28);

  const glowMat = new StandardMaterial('mz_glow', scene);
  glowMat.diffuseColor = new Color3(0.4, 0.92, 1.0);
  glowMat.emissiveColor = new Color3(0.25, 0.9, 1.0).scale(2.1);

  const bladeGlow = new StandardMaterial('mz_blade_glow', scene);
  bladeGlow.diffuseColor = new Color3(1, 0.92, 0.35);
  bladeGlow.emissiveColor = new Color3(1, 0.78, 0.18).scale(2.4);

  const goldGlow = new StandardMaterial('mz_gold_glow', scene);
  goldGlow.diffuseColor = new Color3(1, 0.88, 0.28);
  goldGlow.emissiveColor = new Color3(1, 0.74, 0.12).scale(1.65);

  // Colossal Legs (Blue Tricera + Yellow Sabertooth feet/greaves)
  const leftLeg = new TransformNode('mz_legL', scene);
  leftLeg.position = new Vector3(-1.85, 5.2, 0);
  leftLeg.parent = body;
  const legLUpper = MeshBuilder.CreateBox('mz_legL_u', { width: 2.0, height: 3.1, depth: 2.1 }, scene);
  legLUpper.position.y = -1.4;
  legLUpper.material = blackMat;
  legLUpper.parent = leftLeg;
  const legLLower = MeshBuilder.CreateBox('mz_legL_l', { width: 2.35, height: 2.8, depth: 2.6 }, scene);
  legLLower.position = new Vector3(0, -3.7, 0.25);
  legLLower.material = blueMat;
  legLLower.parent = leftLeg;
  const calfJetL = MeshBuilder.CreateCylinder('mz_cjetL', { height: 1.0, diameterTop: 0.7, diameterBottom: 0.95, tessellation: 10 }, scene);
  calfJetL.position = new Vector3(0, -3.6, -1.25);
  calfJetL.material = glowMat;
  calfJetL.parent = leftLeg;

  const rightLeg = new TransformNode('mz_legR', scene);
  rightLeg.position = new Vector3(1.85, 5.2, 0);
  rightLeg.parent = body;
  const legRUpper = MeshBuilder.CreateBox('mz_legR_u', { width: 2.0, height: 3.1, depth: 2.1 }, scene);
  legRUpper.position.y = -1.4;
  legRUpper.material = blackMat;
  legRUpper.parent = rightLeg;
  const legRLower = MeshBuilder.CreateBox('mz_legR_l', { width: 2.35, height: 2.8, depth: 2.6 }, scene);
  legRLower.position = new Vector3(0, -3.7, 0.25);
  legRLower.material = yellowMat;
  legRLower.parent = rightLeg;
  const calfJetR = calfJetL.clone('mz_cjetR');
  calfJetR.parent = rightLeg;

  // Pelvis / Waist + Rear Armor Skirt
  const waist = MeshBuilder.CreateBox('mz_waist', { width: 4.8, height: 1.6, depth: 2.7 }, scene);
  waist.position.y = 5.6;
  waist.material = silverMat;
  waist.parent = body;
  const rearBelt = MeshBuilder.CreateBox('mz_rbelt', { width: 3.4, height: 0.75, depth: 0.5 }, scene);
  rearBelt.position = new Vector3(0, 5.75, -1.45);
  rearBelt.material = goldMat;
  rearBelt.parent = body;

  // Red Tyranno Chest Core
  const chest = MeshBuilder.CreateBox('mz_chest', { width: 5.8, height: 4.3, depth: 3.4 }, scene);
  chest.position.y = 8.4;
  chest.material = redTrimMat;
  chest.parent = body;

  // Rear Jetpack Core + Dual Thrusters (heroic 3rd-person focal point!)
  const jetpack = MeshBuilder.CreateBox('mz_jetpack', { width: 3.9, height: 3.1, depth: 1.2 }, scene);
  jetpack.position = new Vector3(0, 8.6, -2.1);
  jetpack.material = blackMat;
  jetpack.parent = body;
  const backCore = MeshBuilder.CreateCylinder('mz_bcore', { height: 0.45, diameter: 1.6, tessellation: 6 }, scene);
  backCore.rotation.x = Math.PI / 2;
  backCore.position = new Vector3(0, 8.8, -2.75);
  backCore.material = glowMat;
  backCore.parent = body;
  const nozzleL = MeshBuilder.CreateCylinder('mz_nozL', { height: 1.4, diameterTop: 0.85, diameterBottom: 1.25, tessellation: 12 }, scene);
  nozzleL.rotation.x = Math.PI / 2 + 0.25;
  nozzleL.position = new Vector3(-1.35, 7.6, -2.9);
  nozzleL.material = glowMat;
  nozzleL.parent = body;
  const nozzleR = nozzleL.clone('mz_nozR');
  nozzleR.position.x = 1.35;
  nozzleR.parent = body;

  // Pink Pterodactyl Chest Plate / Wing Shield
  const chestWing = MeshBuilder.CreateBox('mz_chest_wing', { width: 6.4, height: 1.5, depth: 0.9 }, scene);
  chestWing.position = new Vector3(0, 9.1, 1.85);
  chestWing.material = pinkMat;
  chestWing.parent = body;

  const chestReactor = MeshBuilder.CreateCylinder('mz_reactor', { height: 0.5, diameter: 1.55, tessellation: 6 }, scene);
  chestReactor.rotation.x = Math.PI / 2;
  chestReactor.position = new Vector3(0, 9.1, 2.35);
  chestReactor.material = glowMat;
  chestReactor.parent = body;

  // Shoulder cannons (Mastodon Twin Blasters)
  const shoulderL = MeshBuilder.CreateBox('mz_shL', { width: 2.4, height: 2.1, depth: 3.0 }, scene);
  shoulderL.position = new Vector3(-3.8, 10.3, -0.1);
  shoulderL.material = blackMat;
  shoulderL.parent = body;
  const shTrimL = MeshBuilder.CreateBox('mz_shtL', { width: 2.55, height: 0.4, depth: 3.15 }, scene);
  shTrimL.position = new Vector3(-3.8, 11.2, -0.1);
  shTrimL.material = goldMat;
  shTrimL.parent = body;
  const shoulderR = shoulderL.clone('mz_shR');
  shoulderR.position.x = 3.8;
  shoulderR.parent = body;
  const shTrimR = shTrimL.clone('mz_shtR');
  shTrimR.position.x = 3.8;
  shTrimR.parent = body;

  // Head + Golden Horns
  const head = MeshBuilder.CreateBox('mz_head', { width: 2.2, height: 2.2, depth: 2.2 }, scene);
  head.position = new Vector3(0, 11.7, 0.25);
  head.material = silverMat;
  head.parent = body;
  const visor = MeshBuilder.CreateBox('mz_visor', { width: 1.8, height: 0.55, depth: 0.3 }, scene);
  visor.position = new Vector3(0, 11.8, 1.35);
  visor.material = glowMat;
  visor.parent = body;
  const crest = MeshBuilder.CreateBox('mz_crest', { width: 3.6, height: 0.5, depth: 0.38 }, scene);
  crest.position = new Vector3(0, 13.05, 0.7);
  crest.material = goldGlow;
  crest.parent = body;
  const crownFin = MeshBuilder.CreateCylinder('mz_cfin', { height: 1.8, diameterTop: 0.08, diameterBottom: 0.7, tessellation: 4 }, scene);
  crownFin.position = new Vector3(0, 13.5, 0.35);
  crownFin.material = goldGlow;
  crownFin.parent = body;

  // Sculpted Multi-Layered Energy Wings (no flat olive boxes!)
  const buildWingSide = (side: -1 | 1) => {
    const wRoot = new TransformNode(`mz_wroot_${side}`, scene);
    wRoot.position = new Vector3(side * 1.9, 9.5, -2.35);
    wRoot.rotation.z = side * -0.28;
    wRoot.rotation.y = side * -0.22;
    wRoot.parent = body;

    const frameTop = MeshBuilder.CreateBox(`mz_wft_${side}`, { width: 6.4, height: 0.55, depth: 0.45 }, scene);
    frameTop.position = new Vector3(side * 3.1, 1.3, 0);
    frameTop.rotation.z = side * 0.22;
    frameTop.material = silverMat;
    frameTop.parent = wRoot;

    const feather1 = MeshBuilder.CreateBox(`mz_wf1_${side}`, { width: 5.8, height: 0.65, depth: 0.24 }, scene);
    feather1.position = new Vector3(side * 2.95, 0.55, 0.04);
    feather1.rotation.z = side * 0.14;
    feather1.material = goldGlow;
    feather1.parent = wRoot;

    const feather2 = MeshBuilder.CreateBox(`mz_wf2_${side}`, { width: 4.9, height: 0.58, depth: 0.22 }, scene);
    feather2.position = new Vector3(side * 2.45, -0.25, 0.06);
    feather2.rotation.z = side * 0.06;
    feather2.material = goldMat;
    feather2.parent = wRoot;

    const feather3 = MeshBuilder.CreateBox(`mz_wf3_${side}`, { width: 3.7, height: 0.46, depth: 0.2 }, scene);
    feather3.position = new Vector3(side * 1.85, -0.95, 0.08);
    feather3.rotation.z = side * -0.02;
    feather3.material = glowMat;
    feather3.parent = wRoot;
  };
  buildWingSide(-1);
  buildWingSide(1);

  // Arms
  const leftArm = new TransformNode('mz_armL', scene);
  leftArm.position = new Vector3(-3.9, 9.2, 0.2);
  leftArm.parent = body;
  const armLM = MeshBuilder.CreateBox('mz_armL_m', { width: 1.8, height: 4.5, depth: 2.0 }, scene);
  armLM.position.y = -2.2;
  armLM.material = blackMat;
  armLM.parent = leftArm;
  // Energy Shield on left forearm
  const shield = MeshBuilder.CreateCylinder('mz_shield', { height: 0.35, diameter: 3.6, tessellation: 6 }, scene);
  shield.rotation.z = Math.PI / 2;
  shield.position = new Vector3(-1.2, -3.2, 0.6);
  shield.material = pinkMat;
  shield.parent = leftArm;

  const rightArm = new TransformNode('mz_armR', scene);
  rightArm.position = new Vector3(3.9, 9.2, 0.2);
  rightArm.parent = body;
  const armRM = MeshBuilder.CreateBox('mz_armR_m', { width: 1.8, height: 4.5, depth: 2.0 }, scene);
  armRM.position.y = -2.2;
  armRM.material = blackMat;
  armRM.parent = rightArm;

  // Colossal Power Sword
  const swordNode = new TransformNode('mz_sword', scene);
  swordNode.position = new Vector3(0, -4.4, 0.8);
  swordNode.parent = rightArm;
  const sHilt = MeshBuilder.CreateBox('mz_s_hilt', { width: 2.2, height: 0.45, depth: 0.6 }, scene);
  sHilt.position.z = 0.8;
  sHilt.material = goldMat;
  sHilt.parent = swordNode;
  const sBlade = MeshBuilder.CreateBox('mz_s_blade', { width: 0.9, height: 0.28, depth: 8.8 }, scene);
  sBlade.position.z = 5.2;
  sBlade.material = bladeGlow;
  sBlade.parent = swordNode;

  applyRigCelOutline(root.getChildMeshes(), 0.11, '#05080f');

  return {
    root,
    body,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    swordNode,
    animate: (time, moveSpeed, attackProgress, comboStep = 0) => {
      if (moveSpeed > 0.08) {
        const s = Math.sin(time * 4.4);
        leftLeg.rotation.x = s * 0.38;
        rightLeg.rotation.x = -s * 0.38;
        leftArm.rotation.x = -s * 0.25;
        body.position.y = Math.abs(s) * 0.45;
      } else {
        leftLeg.rotation.x = 0;
        rightLeg.rotation.x = 0;
        leftArm.rotation.x = -0.15;
        body.position.y = Math.sin(time * 1.8) * 0.16;
      }
      if (attackProgress > 0) {
        const swing = Math.sin(attackProgress * Math.PI);
        if (comboStep === 1) {
          rightArm.rotation.x = -1.2;
          rightArm.rotation.y = 1.4 - attackProgress * 2.8;
          body.rotation.y = 0.65 - attackProgress * 1.3;
          body.rotation.x = swing * 0.08;
        } else if (comboStep === 2) {
          rightArm.rotation.x = -2.4 + attackProgress * 3.5;
          leftArm.rotation.x = -1.6 + attackProgress * 2.2;
          body.rotation.y = (attackProgress - 0.5) * 1.25;
          body.rotation.x = swing * 0.22;
        } else {
          rightArm.rotation.x = -2.1 + attackProgress * 3.1;
          rightArm.rotation.y = 0;
          body.rotation.y = (attackProgress - 0.5) * 0.9;
          body.rotation.x = swing * 0.12;
        }
      } else {
        rightArm.rotation.x = -0.35 + Math.sin(time * 1.8) * 0.05;
        rightArm.rotation.y = 0;
        body.rotation.y = 0;
        body.rotation.x = 0;
      }
    },
    dispose: () => disposeHierarchyWithMaterials(root),
  };
}
