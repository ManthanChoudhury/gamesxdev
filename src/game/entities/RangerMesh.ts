import { PBRMetallicRoughnessMaterial } from '@babylonjs/core/Materials/PBR/pbrMetallicRoughnessMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { RangerSpec, TransformationTier } from '../types';

export interface RangerAnimState {
  moveSpeed: number; // 0..1+
  sprinting: boolean;
  grounded: boolean;
  attackTimer: number; // >0 while swinging
  attackDuration: number;
  comboStep: number;
  heavy: boolean;
  morphTimer: number;
  hurtTimer: number;
  time: number;
}

export class RangerRig {
  public readonly root: TransformNode;
  public readonly bodyPivot: TransformNode;
  public readonly torso: TransformNode;
  public readonly head: TransformNode;
  public readonly leftArm: TransformNode;
  public readonly rightArm: TransformNode;
  public readonly leftLeg: TransformNode;
  public readonly rightLeg: TransformNode;
  public readonly weaponNode: TransformNode;

  private helmetParts: Mesh[] = [];
  private armorParts: Mesh[] = [];
  private superParts: Mesh[] = [];
  private ultimateParts: Mesh[] = [];
  private shieldBubble: Mesh;
  private auraRing: Mesh;
  private weaponMat: StandardMaterial;
  private emissiveMat: StandardMaterial;
  private primaryMat: PBRMetallicRoughnessMaterial;
  private secondaryMat: PBRMetallicRoughnessMaterial;
  private accentMat: PBRMetallicRoughnessMaterial;
  private civilianMat: PBRMetallicRoughnessMaterial;
  private currentTier: TransformationTier = 1;
  private spec: RangerSpec;

  constructor(scene: Scene, spec: RangerSpec, namePrefix = 'ranger') {
    this.spec = spec;
    this.root = new TransformNode(`${namePrefix}_root`, scene);
    this.bodyPivot = new TransformNode(`${namePrefix}_pivot`, scene);
    this.bodyPivot.parent = this.root;

    const primaryColor = Color3.FromHexString(spec.primaryColor);
    const secondaryColor = Color3.FromHexString(spec.secondaryColor);
    const accentColor = Color3.FromHexString(spec.accentColor);
    const emissiveColor = Color3.FromHexString(spec.emissiveColor);
    const visorColor = Color3.FromHexString(spec.visorColor);

    this.primaryMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_primary`, scene);
    this.primaryMat.baseColor = primaryColor;
    this.primaryMat.metallic = 0.52;
    this.primaryMat.roughness = 0.28;

    this.secondaryMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_secondary`, scene);
    this.secondaryMat.baseColor = secondaryColor;
    this.secondaryMat.metallic = 0.3;
    this.secondaryMat.roughness = 0.32;

    this.accentMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_accent`, scene);
    this.accentMat.baseColor = accentColor;
    this.accentMat.metallic = 0.85;
    this.accentMat.roughness = 0.2;

    this.civilianMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_civ`, scene);
    this.civilianMat.baseColor = primaryColor.scale(0.58);
    this.civilianMat.metallic = 0.12;
    this.civilianMat.roughness = 0.72;

    const skinMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_skin`, scene);
    skinMat.baseColor = new Color3(0.84, 0.65, 0.52);
    skinMat.metallic = 0.0;
    skinMat.roughness = 0.68;

    const visorMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_visor`, scene);
    visorMat.baseColor = visorColor;
    visorMat.metallic = 0.95;
    visorMat.roughness = 0.06;
    visorMat.emissiveColor = emissiveColor.scale(0.18);

    const darkMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_dark`, scene);
    darkMat.baseColor = new Color3(0.08, 0.1, 0.14);
    darkMat.metallic = 0.35;
    darkMat.roughness = 0.5;

    this.emissiveMat = new StandardMaterial(`${namePrefix}_mat_glow`, scene);
    this.emissiveMat.diffuseColor = emissiveColor;
    this.emissiveMat.emissiveColor = emissiveColor.scale(1.6);

    this.weaponMat = new StandardMaterial(`${namePrefix}_mat_weapon`, scene);
    this.weaponMat.diffuseColor = primaryColor;
    this.weaponMat.emissiveColor = emissiveColor.scale(0.85);
    this.weaponMat.specularColor = new Color3(1, 1, 1);

    // Legs
    this.leftLeg = new TransformNode(`${namePrefix}_legL`, scene);
    this.leftLeg.position = new Vector3(-0.22, 0.98, 0);
    this.leftLeg.parent = this.bodyPivot;
    const legLThigh = MeshBuilder.CreateCylinder(`${namePrefix}_legL_m`, { height: 0.92, diameterTop: 0.3, diameterBottom: 0.24, tessellation: 10 }, scene);
    legLThigh.position.y = -0.44;
    legLThigh.material = this.primaryMat;
    legLThigh.parent = this.leftLeg;
    const bootL = MeshBuilder.CreateBox(`${namePrefix}_bootL`, { width: 0.29, height: 0.34, depth: 0.44 }, scene);
    bootL.position = new Vector3(0, -0.82, 0.06);
    bootL.material = this.secondaryMat;
    bootL.parent = this.leftLeg;
    const shinL = MeshBuilder.CreateCylinder(`${namePrefix}_shinL`, { height: 0.38, diameterTop: 0.27, diameterBottom: 0.25, tessellation: 10 }, scene);
    shinL.position.y = -0.62;
    shinL.material = this.secondaryMat;
    shinL.parent = this.leftLeg;
    this.armorParts.push(shinL, bootL);

    this.rightLeg = new TransformNode(`${namePrefix}_legR`, scene);
    this.rightLeg.position = new Vector3(0.22, 0.98, 0);
    this.rightLeg.parent = this.bodyPivot;
    const legRThigh = MeshBuilder.CreateCylinder(`${namePrefix}_legR_m`, { height: 0.92, diameterTop: 0.3, diameterBottom: 0.24, tessellation: 10 }, scene);
    legRThigh.position.y = -0.44;
    legRThigh.material = this.primaryMat;
    legRThigh.parent = this.rightLeg;
    const bootR = MeshBuilder.CreateBox(`${namePrefix}_bootR`, { width: 0.29, height: 0.34, depth: 0.44 }, scene);
    bootR.position = new Vector3(0, -0.82, 0.06);
    bootR.material = this.secondaryMat;
    bootR.parent = this.rightLeg;
    const shinR = MeshBuilder.CreateCylinder(`${namePrefix}_shinR`, { height: 0.38, diameterTop: 0.27, diameterBottom: 0.25, tessellation: 10 }, scene);
    shinR.position.y = -0.62;
    shinR.material = this.secondaryMat;
    shinR.parent = this.rightLeg;
    this.armorParts.push(shinR, bootR);

    // Torso
    this.torso = new TransformNode(`${namePrefix}_torso`, scene);
    this.torso.position = new Vector3(0, 1.0, 0);
    this.torso.parent = this.bodyPivot;

    const chest = MeshBuilder.CreateBox(`${namePrefix}_chest`, { width: 0.86, height: 0.95, depth: 0.5 }, scene);
    chest.position.y = 0.48;
    chest.material = this.primaryMat;
    chest.parent = this.torso;

    // Classic angled diamond chest plate
    const chestPlate = MeshBuilder.CreateBox(`${namePrefix}_chest_plate`, { width: 0.58, height: 0.44, depth: 0.14 }, scene);
    chestPlate.position = new Vector3(0, 0.62, 0.24);
    chestPlate.rotation.z = Math.PI / 4;
    chestPlate.scaling = new Vector3(0.85, 0.85, 1);
    chestPlate.material = this.secondaryMat;
    chestPlate.parent = this.torso;
    this.armorParts.push(chestPlate);

    const coreEmblem = MeshBuilder.CreateCylinder(`${namePrefix}_core`, { height: 0.08, diameter: 0.18, tessellation: 6 }, scene);
    coreEmblem.rotation.x = Math.PI / 2;
    coreEmblem.position = new Vector3(0, 0.62, 0.32);
    coreEmblem.material = this.emissiveMat;
    coreEmblem.parent = this.torso;
    this.armorParts.push(coreEmblem);

    // Belt + Morpher buckle
    const belt = MeshBuilder.CreateBox(`${namePrefix}_belt`, { width: 0.88, height: 0.16, depth: 0.52 }, scene);
    belt.position.y = 0.08;
    belt.material = this.secondaryMat;
    belt.parent = this.torso;
    const buckle = MeshBuilder.CreateBox(`${namePrefix}_buckle`, { width: 0.28, height: 0.2, depth: 0.14 }, scene);
    buckle.position = new Vector3(0, 0.08, 0.28);
    buckle.material = this.accentMat;
    buckle.parent = this.torso;
    this.armorParts.push(belt, buckle);

    // Super Mode shoulder shield & chest battlizer
    const battlizer = MeshBuilder.CreateBox(`${namePrefix}_battlizer`, { width: 1.02, height: 0.36, depth: 0.64 }, scene);
    battlizer.position = new Vector3(0, 0.84, 0.02);
    battlizer.material = this.accentMat;
    battlizer.parent = this.torso;
    const superFinL = MeshBuilder.CreateBox(`${namePrefix}_sfinL`, { width: 0.14, height: 0.72, depth: 0.36 }, scene);
    superFinL.position = new Vector3(-0.62, 0.98, -0.06);
    superFinL.rotation.z = 0.42;
    superFinL.material = this.emissiveMat;
    superFinL.parent = this.torso;
    const superFinR = MeshBuilder.CreateBox(`${namePrefix}_sfinR`, { width: 0.14, height: 0.72, depth: 0.36 }, scene);
    superFinR.position = new Vector3(0.62, 0.98, -0.06);
    superFinR.rotation.z = -0.42;
    superFinR.material = this.emissiveMat;
    superFinR.parent = this.torso;
    this.superParts.push(battlizer, superFinL, superFinR);

    // Ultimate Mode radiant wings + halo
    const wingL = MeshBuilder.CreateBox(`${namePrefix}_wingL`, { width: 1.55, height: 0.42, depth: 0.08 }, scene);
    wingL.position = new Vector3(-1.02, 0.96, -0.32);
    wingL.rotation.z = 0.45;
    wingL.rotation.y = 0.25;
    wingL.material = this.emissiveMat;
    wingL.parent = this.torso;
    const wingR = MeshBuilder.CreateBox(`${namePrefix}_wingR`, { width: 1.55, height: 0.42, depth: 0.08 }, scene);
    wingR.position = new Vector3(1.02, 0.96, -0.32);
    wingR.rotation.z = -0.45;
    wingR.rotation.y = -0.25;
    wingR.material = this.emissiveMat;
    wingR.parent = this.torso;
    const halo = MeshBuilder.CreateTorus(`${namePrefix}_halo`, { diameter: 0.95, thickness: 0.06, tessellation: 24 }, scene);
    halo.position = new Vector3(0, 1.38, -0.34);
    halo.rotation.x = Math.PI / 2;
    halo.material = this.accentMat;
    halo.parent = this.torso;
    this.ultimateParts.push(wingL, wingR, halo);

    // Head
    this.head = new TransformNode(`${namePrefix}_head`, scene);
    this.head.position = new Vector3(0, 1.05, 0);
    this.head.parent = this.torso;

    // Civilian head (shown in Normal Mode)
    const civHead = MeshBuilder.CreateSphere(`${namePrefix}_civ_head`, { diameter: 0.48, segments: 12 }, scene);
    civHead.position.y = 0.24;
    civHead.material = skinMat;
    civHead.parent = this.head;
    const hair = MeshBuilder.CreateSphere(`${namePrefix}_civ_hair`, { diameter: 0.51, segments: 10 }, scene);
    hair.position = new Vector3(0, 0.34, -0.04);
    hair.scaling = new Vector3(1.0, 0.78, 1.05);
    hair.material = darkMat;
    hair.parent = this.head;

    // Sculpted Ranger Helmet
    const helmet = MeshBuilder.CreateSphere(`${namePrefix}_helmet`, { diameter: 0.62, segments: 14 }, scene);
    helmet.position.y = 0.26;
    helmet.scaling = new Vector3(0.95, 1.04, 1.08);
    helmet.material = this.primaryMat;
    helmet.parent = this.head;
    const visor = MeshBuilder.CreateBox(`${namePrefix}_visor`, { width: 0.5, height: 0.19, depth: 0.26 }, scene);
    visor.position = new Vector3(0, 0.28, 0.22);
    visor.material = visorMat;
    visor.parent = this.head;
    const mouth = MeshBuilder.CreateBox(`${namePrefix}_mouth`, { width: 0.34, height: 0.15, depth: 0.2 }, scene);
    mouth.position = new Vector3(0, 0.1, 0.23);
    mouth.material = this.secondaryMat;
    mouth.parent = this.head;
    const crest = MeshBuilder.CreateBox(`${namePrefix}_crest`, { width: 0.1, height: 0.18, depth: 0.46 }, scene);
    crest.position = new Vector3(0, 0.56, 0.02);
    crest.material = this.accentMat;
    crest.parent = this.head;
    this.helmetParts.push(helmet, visor, mouth, crest);

    // Arms
    this.leftArm = new TransformNode(`${namePrefix}_armL`, scene);
    this.leftArm.position = new Vector3(-0.56, 0.84, 0);
    this.leftArm.parent = this.torso;
    const armLM = MeshBuilder.CreateCylinder(`${namePrefix}_armL_m`, { height: 0.74, diameterTop: 0.23, diameterBottom: 0.19, tessellation: 10 }, scene);
    armLM.position.y = -0.32;
    armLM.material = this.primaryMat;
    armLM.parent = this.leftArm;
    const pauldronL = MeshBuilder.CreateSphere(`${namePrefix}_pauL`, { diameter: 0.36, segments: 10 }, scene);
    pauldronL.position = new Vector3(-0.04, 0.04, 0);
    pauldronL.scaling = new Vector3(1.15, 0.8, 1.0);
    pauldronL.material = this.secondaryMat;
    pauldronL.parent = this.leftArm;
    const gloveL = MeshBuilder.CreateBox(`${namePrefix}_gloveL`, { width: 0.22, height: 0.28, depth: 0.22 }, scene);
    gloveL.position.y = -0.66;
    gloveL.material = this.secondaryMat;
    gloveL.parent = this.leftArm;
    this.armorParts.push(pauldronL, gloveL);

    this.rightArm = new TransformNode(`${namePrefix}_armR`, scene);
    this.rightArm.position = new Vector3(0.56, 0.84, 0);
    this.rightArm.parent = this.torso;
    const armRM = MeshBuilder.CreateCylinder(`${namePrefix}_armR_m`, { height: 0.74, diameterTop: 0.23, diameterBottom: 0.19, tessellation: 10 }, scene);
    armRM.position.y = -0.32;
    armRM.material = this.primaryMat;
    armRM.parent = this.rightArm;
    const pauldronR = MeshBuilder.CreateSphere(`${namePrefix}_pauR`, { diameter: 0.36, segments: 10 }, scene);
    pauldronR.position = new Vector3(0.04, 0.04, 0);
    pauldronR.scaling = new Vector3(1.15, 0.8, 1.0);
    pauldronR.material = this.secondaryMat;
    pauldronR.parent = this.rightArm;
    const gloveR = MeshBuilder.CreateBox(`${namePrefix}_gloveR`, { width: 0.22, height: 0.28, depth: 0.22 }, scene);
    gloveR.position.y = -0.66;
    gloveR.material = this.secondaryMat;
    gloveR.parent = this.rightArm;
    this.armorParts.push(pauldronR, gloveR);

    // Weapon anchor
    this.weaponNode = new TransformNode(`${namePrefix}_weapon`, scene);
    this.weaponNode.position = new Vector3(0, -0.7, 0.12);
    this.weaponNode.parent = this.rightArm;
    this.buildWeapon(scene, spec.weaponType, namePrefix, this.weaponNode);
    if (spec.weaponType === 'dualblades') {
      const offHand = new TransformNode(`${namePrefix}_weapon_off`, scene);
      offHand.position = new Vector3(0, -0.7, 0.12);
      offHand.parent = this.leftArm;
      this.buildWeapon(scene, 'dualblades', `${namePrefix}_off`, offHand);
      this.armorParts.push(...(offHand.getChildMeshes() as Mesh[]));
    }

    // Energy aura ring (shown in Super / Ultimate)
    this.auraRing = MeshBuilder.CreateTorus(`${namePrefix}_aura`, { diameter: 1.9, thickness: 0.07, tessellation: 32 }, scene);
    this.auraRing.position.y = 0.08;
    this.auraRing.material = this.emissiveMat;
    this.auraRing.parent = this.root;
    this.auraRing.setEnabled(false);

    // Shield bubble (Blue/Gold Ranger special)
    this.shieldBubble = MeshBuilder.CreateSphere(`${namePrefix}_shield`, { diameter: 3.1, segments: 16 }, scene);
    this.shieldBubble.position.y = 1.25;
    const shieldMat = new StandardMaterial(`${namePrefix}_shield_mat`, scene);
    shieldMat.diffuseColor = Color3.FromHexString(spec.accentColor);
    shieldMat.emissiveColor = Color3.FromHexString(spec.accentColor).scale(0.9);
    shieldMat.alpha = 0.28;
    this.shieldBubble.material = shieldMat;
    this.shieldBubble.parent = this.root;
    this.shieldBubble.setEnabled(false);

    // Cast references to chest/limbs for civilian mode swap
    this.root.metadata = {
      chest,
      legLThigh,
      legRThigh,
      armLM,
      armRM,
      civHead,
      hair,
    };

    this.setTransformationTier(1);
  }

  private buildWeapon(scene: Scene, type: RangerSpec['weaponType'], prefix: string, parent: TransformNode) {
    if (type === 'sword') {
      const hilt = MeshBuilder.CreateCylinder(`${prefix}_hilt`, { height: 0.36, diameter: 0.08 }, scene);
      hilt.rotation.x = Math.PI / 2;
      hilt.material = this.accentMat;
      hilt.parent = parent;
      const guard = MeshBuilder.CreateBox(`${prefix}_guard`, { width: 0.38, height: 0.08, depth: 0.1 }, scene);
      guard.position.z = 0.2;
      guard.material = this.accentMat;
      guard.parent = parent;
      const blade = MeshBuilder.CreateBox(`${prefix}_blade`, { width: 0.13, height: 0.04, depth: 1.55 }, scene);
      blade.position.z = 0.98;
      blade.material = this.weaponMat;
      blade.parent = parent;
      const edge = MeshBuilder.CreateBox(`${prefix}_edge`, { width: 0.05, height: 0.05, depth: 1.6 }, scene);
      edge.position.z = 1.0;
      edge.material = this.emissiveMat;
      edge.parent = parent;
    } else if (type === 'lance') {
      const shaft = MeshBuilder.CreateCylinder(`${prefix}_shaft`, { height: 2.2, diameter: 0.07 }, scene);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = 0.72;
      shaft.material = this.secondaryMat;
      shaft.parent = parent;
      const tip = MeshBuilder.CreateCylinder(`${prefix}_tip`, { height: 0.75, diameterTop: 0.02, diameterBottom: 0.24, tessellation: 4 }, scene);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 2.05;
      tip.material = this.emissiveMat;
      tip.parent = parent;
    } else if (type === 'dualblades') {
      const dagger = MeshBuilder.CreateBox(`${prefix}_dagger`, { width: 0.08, height: 0.04, depth: 0.95 }, scene);
      dagger.position.z = 0.5;
      dagger.material = this.emissiveMat;
      dagger.parent = parent;
      const hilt = MeshBuilder.CreateBox(`${prefix}_dhilt`, { width: 0.22, height: 0.07, depth: 0.12 }, scene);
      hilt.position.z = 0.06;
      hilt.material = this.accentMat;
      hilt.parent = parent;
    } else if (type === 'axe') {
      const handle = MeshBuilder.CreateCylinder(`${prefix}_ahandle`, { height: 1.9, diameter: 0.09 }, scene);
      handle.rotation.x = Math.PI / 2;
      handle.position.z = 0.65;
      handle.material = this.secondaryMat;
      handle.parent = parent;
      const head = MeshBuilder.CreateBox(`${prefix}_ahead`, { width: 0.78, height: 0.16, depth: 0.45 }, scene);
      head.position.z = 1.48;
      head.material = this.weaponMat;
      head.parent = parent;
      const trim = MeshBuilder.CreateBox(`${prefix}_atrim`, { width: 0.86, height: 0.08, depth: 0.18 }, scene);
      trim.position.z = 1.66;
      trim.material = this.emissiveMat;
      trim.parent = parent;
    } else if (type === 'bow') {
      const arc = MeshBuilder.CreateTorus(`${prefix}_bow`, { diameter: 1.15, thickness: 0.08, tessellation: 20 }, scene);
      arc.scaling = new Vector3(0.32, 1.0, 0.75);
      arc.position.z = 0.35;
      arc.material = this.emissiveMat;
      arc.parent = parent;
      const string = MeshBuilder.CreateCylinder(`${prefix}_bstr`, { height: 1.08, diameter: 0.02 }, scene);
      string.position.z = 0.1;
      string.material = this.secondaryMat;
      string.parent = parent;
    } else {
      // Gold solar staff
      const shaft = MeshBuilder.CreateCylinder(`${prefix}_staff`, { height: 2.4, diameter: 0.09 }, scene);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = 0.65;
      shaft.material = this.accentMat;
      shaft.parent = parent;
      const orb = MeshBuilder.CreateTorus(`${prefix}_sorb`, { diameter: 0.44, thickness: 0.07, tessellation: 18 }, scene);
      orb.position.z = 1.92;
      orb.material = this.emissiveMat;
      orb.parent = parent;
      const gem = MeshBuilder.CreateSphere(`${prefix}_sgem`, { diameter: 0.22 }, scene);
      gem.position.z = 1.92;
      gem.material = this.emissiveMat;
      gem.parent = parent;
    }
  }

  public setTransformationTier(tier: TransformationTier) {
    this.currentTier = tier;
    const isMorphed = tier >= 1;
    const isSuper = tier >= 2;
    const isUltimate = tier >= 3;

    this.helmetParts.forEach((p) => p.setEnabled(isMorphed));
    this.armorParts.forEach((p) => p.setEnabled(isMorphed));
    this.weaponNode.setEnabled(isMorphed);
    this.superParts.forEach((p) => p.setEnabled(isSuper));
    this.ultimateParts.forEach((p) => p.setEnabled(isUltimate));
    this.auraRing.setEnabled(isSuper);

    const meta = this.root.metadata as {
      chest: Mesh;
      legLThigh: Mesh;
      legRThigh: Mesh;
      armLM: Mesh;
      armRM: Mesh;
      civHead: Mesh;
      hair: Mesh;
    };
    if (meta) {
      meta.civHead.setEnabled(!isMorphed);
      meta.hair.setEnabled(!isMorphed);
      const suitMat = isMorphed ? this.primaryMat : this.civilianMat;
      meta.chest.material = suitMat;
      meta.legLThigh.material = suitMat;
      meta.legRThigh.material = suitMat;
      meta.armLM.material = suitMat;
      meta.armRM.material = suitMat;
    }

    const scale = tier === 0 ? 1.0 : tier === 1 ? 1.03 : tier === 2 ? 1.08 : 1.15;
    this.bodyPivot.scaling = new Vector3(scale, scale, scale);
    this.emissiveMat.emissiveColor = Color3.FromHexString(this.spec.emissiveColor).scale(
      isUltimate ? 2.8 : isSuper ? 2.1 : 1.4
    );
    this.weaponNode.scaling = isUltimate
      ? new Vector3(1.25, 1.25, 1.3)
      : isSuper
        ? new Vector3(1.12, 1.12, 1.15)
        : new Vector3(1, 1, 1);
  }

  public setShieldActive(active: boolean) {
    this.shieldBubble.setEnabled(active);
  }

  public animate(state: RangerAnimState) {
    const t = state.time;

    // Reset dynamic rotations
    this.bodyPivot.rotation.setAll(0);
    this.bodyPivot.position.y = 0;

    if (state.morphTimer > 0) {
      const p = 1 - state.morphTimer / 0.85;
      this.bodyPivot.position.y = Math.sin(p * Math.PI) * 1.65;
      this.bodyPivot.rotation.y = p * Math.PI * 4;
      this.leftArm.rotation.z = -1.1;
      this.rightArm.rotation.z = 1.1;
      this.leftArm.rotation.x = -0.35;
      this.rightArm.rotation.x = -0.35;
      this.leftLeg.rotation.x = 0.25;
      this.rightLeg.rotation.x = -0.25;
      this.auraRing.rotation.y = t * 5;
      this.auraRing.scaling.setAll(1 + Math.sin(p * Math.PI) * 0.9);
      return;
    }

    this.auraRing.scaling.setAll(this.currentTier >= 3 ? 1.22 + Math.sin(t * 6) * 0.08 : 1.0 + Math.sin(t * 4) * 0.05);
    this.auraRing.rotation.y = t * 2.5;

    // Locomotion
    const moving = state.moveSpeed > 0.08;
    if (!state.grounded) {
      this.leftLeg.rotation.x = -0.45;
      this.rightLeg.rotation.x = 0.4;
      this.leftArm.rotation.x = -0.5;
      this.rightArm.rotation.x = -0.35;
      this.bodyPivot.rotation.x = 0.14;
    } else if (moving) {
      const freq = state.sprinting ? 14 : 10;
      const amp = state.sprinting ? 0.9 : 0.62;
      const phase = t * freq;
      this.leftLeg.rotation.x = Math.sin(phase) * amp;
      this.rightLeg.rotation.x = -Math.sin(phase) * amp;
      this.leftArm.rotation.x = -Math.sin(phase) * amp * 0.75;
      this.rightArm.rotation.x = Math.sin(phase) * amp * 0.55 - 0.3;
      this.bodyPivot.position.y = Math.abs(Math.sin(phase)) * (state.sprinting ? 0.16 : 0.09);
      this.bodyPivot.rotation.x = state.sprinting ? 0.2 : 0.08;
      this.torso.rotation.y = Math.sin(phase) * 0.09;
    } else {
      const breath = Math.sin(t * 2.5);
      this.bodyPivot.position.y = breath * 0.04;
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
      this.leftArm.rotation.x = 0.08 + breath * 0.04;
      this.leftArm.rotation.z = -0.14;
      this.rightArm.rotation.x = -0.25 + breath * 0.05;
      this.rightArm.rotation.z = 0.16;
      this.torso.rotation.y = Math.sin(t * 1.1) * 0.04;
    }

    // Combat swing override
    if (state.attackTimer > 0 && state.attackDuration > 0) {
      const p = 1 - state.attackTimer / state.attackDuration;
      const swing = Math.sin(p * Math.PI);
      if (state.heavy) {
        this.torso.rotation.x = 0.32 * swing;
        this.rightArm.rotation.x = -2.2 + 3.2 * p;
        this.rightArm.rotation.z = 0.25;
        this.leftArm.rotation.x = -1.6 + 2.5 * p;
        this.bodyPivot.rotation.y = (p - 0.5) * 0.6;
      } else if (state.comboStep === 0) {
        this.rightArm.rotation.x = -1.4 + swing * 1.6;
        this.rightArm.rotation.y = -0.8 + p * 2.1;
        this.torso.rotation.y = -0.45 + p * 1.05;
      } else if (state.comboStep === 1) {
        this.rightArm.rotation.x = -0.8;
        this.rightArm.rotation.y = 1.2 - p * 2.4;
        this.leftArm.rotation.x = -1.2 + swing * 1.4;
        this.torso.rotation.y = 0.55 - p * 1.1;
      } else {
        this.bodyPivot.rotation.y = p * Math.PI * 2;
        this.rightArm.rotation.x = -1.2;
        this.rightArm.rotation.z = 1.1;
        this.leftArm.rotation.x = -1.2;
        this.leftArm.rotation.z = -1.1;
      }
    } else {
      this.torso.rotation.x = 0;
      this.rightArm.rotation.y = 0;
    }

    if (state.hurtTimer > 0) {
      this.bodyPivot.rotation.x -= 0.32 * Math.min(1, state.hurtTimer * 5);
    }
  }

  public dispose() {
    this.root.dispose();
  }
}
