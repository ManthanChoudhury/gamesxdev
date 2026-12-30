import { PBRMetallicRoughnessMaterial } from '@babylonjs/core/Materials/PBR/pbrMetallicRoughnessMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { RangerSpec, TransformationTier } from '../types';
import { disposeHierarchyWithMaterials } from '../utils/dispose';
import { applyCelOutline, applyRigCelOutline } from '../vfx/AnimeStyle';

export interface RangerAnimState {
  moveSpeed: number; // 0..1+ normalized horizontal speed
  sprinting: boolean;
  dashing?: boolean;
  grounded: boolean;
  verticalVel?: number;
  attackTimer: number;
  attackDuration: number;
  comboStep: number;
  heavy: boolean;
  specialTimer?: number;
  ultimateTimer?: number;
  finisherTimer?: number;
  knockbackTimer?: number;
  morphTimer: number;
  morphDuration?: number;
  hurtTimer: number;
  victory?: boolean;
  defeat?: boolean;
  time: number;
  dt?: number;
}

function lerpAngle(current: number, target: number, alpha: number): number {
  return current + (target - current) * Math.min(1, alpha);
}

const SILHOUETTE_PROFILE: Record<
  RangerSpec['id'],
  { chestW: number; chestD: number; limbScale: number; waistW: number; heroScale: number }
> = {
  red: { chestW: 0.9, chestD: 0.52, limbScale: 1.0, waistW: 0.72, heroScale: 1.02 },
  blue: { chestW: 0.95, chestD: 0.56, limbScale: 1.05, waistW: 0.78, heroScale: 1.01 },
  yellow: { chestW: 0.78, chestD: 0.44, limbScale: 0.88, waistW: 0.62, heroScale: 0.97 },
  black: { chestW: 1.1, chestD: 0.62, limbScale: 1.2, waistW: 0.86, heroScale: 1.07 },
  pink: { chestW: 0.74, chestD: 0.44, limbScale: 0.85, waistW: 0.58, heroScale: 0.96 },
  gold: { chestW: 1.0, chestD: 0.58, limbScale: 1.08, waistW: 0.76, heroScale: 1.09 },
};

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

  private scarfNode: TransformNode | null = null;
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
    const prof = SILHOUETTE_PROFILE[spec.id];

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
    this.primaryMat.metallic = 0.58;
    this.primaryMat.roughness = 0.24;
    this.primaryMat.emissiveColor = primaryColor.scale(0.14);

    this.secondaryMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_secondary`, scene);
    this.secondaryMat.baseColor = secondaryColor;
    this.secondaryMat.metallic = 0.35;
    this.secondaryMat.roughness = 0.28;

    this.accentMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_accent`, scene);
    this.accentMat.baseColor = accentColor;
    this.accentMat.metallic = 0.88;
    this.accentMat.roughness = 0.18;
    this.accentMat.emissiveColor = accentColor.scale(0.24);

    this.civilianMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_civ`, scene);
    this.civilianMat.baseColor = primaryColor.scale(0.56);
    this.civilianMat.metallic = 0.1;
    this.civilianMat.roughness = 0.72;

    const skinMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_skin`, scene);
    skinMat.baseColor = new Color3(0.88, 0.7, 0.58);
    skinMat.metallic = 0.0;
    skinMat.roughness = 0.65;

    const visorMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_visor`, scene);
    visorMat.baseColor = visorColor;
    visorMat.metallic = 0.96;
    visorMat.roughness = 0.05;
    visorMat.emissiveColor = emissiveColor.scale(0.32);

    const darkMat = new PBRMetallicRoughnessMaterial(`${namePrefix}_mat_dark`, scene);
    darkMat.baseColor = new Color3(0.08, 0.1, 0.15);
    darkMat.metallic = 0.3;
    darkMat.roughness = 0.45;

    this.emissiveMat = new StandardMaterial(`${namePrefix}_mat_glow`, scene);
    this.emissiveMat.diffuseColor = emissiveColor;
    this.emissiveMat.emissiveColor = emissiveColor.scale(1.9);
    this.emissiveMat.disableLighting = true;

    this.weaponMat = new StandardMaterial(`${namePrefix}_mat_weapon`, scene);
    this.weaponMat.diffuseColor = primaryColor;
    this.weaponMat.emissiveColor = emissiveColor.scale(1.05);
    this.weaponMat.specularColor = new Color3(1, 1, 1);

    // Legs (with tapered thigh + armored greave + knee guard)
    const buildLeg = (side: -1 | 1) => {
      const leg = new TransformNode(`${namePrefix}_leg_${side}`, scene);
      leg.position = new Vector3(side * (prof.waistW * 0.32), 0.98, 0);
      leg.parent = this.bodyPivot;

      const thigh = MeshBuilder.CreateCylinder(
        `${namePrefix}_thigh_${side}`,
        { height: 0.94, diameterTop: 0.31 * prof.limbScale, diameterBottom: 0.23 * prof.limbScale, tessellation: 12 },
        scene
      );
      thigh.position.y = -0.44;
      thigh.material = this.primaryMat;
      thigh.parent = leg;

      const knee = MeshBuilder.CreateSphere(
        `${namePrefix}_knee_${side}`,
        { diameter: 0.24 * prof.limbScale, segments: 10 },
        scene
      );
      knee.position = new Vector3(0, -0.46, 0.11 * prof.limbScale);
      knee.material = this.accentMat;
      knee.parent = leg;

      const shin = MeshBuilder.CreateCylinder(
        `${namePrefix}_shin_${side}`,
        { height: 0.42, diameterTop: 0.27 * prof.limbScale, diameterBottom: 0.24 * prof.limbScale, tessellation: 12 },
        scene
      );
      shin.position.y = -0.64;
      shin.material = this.secondaryMat;
      shin.parent = leg;

      const boot = MeshBuilder.CreateBox(
        `${namePrefix}_boot_${side}`,
        { width: 0.28 * prof.limbScale, height: 0.3, depth: 0.48 },
        scene
      );
      boot.position = new Vector3(0, -0.84, 0.08);
      boot.material = this.secondaryMat;
      boot.parent = leg;

      this.armorParts.push(knee, shin, boot);
      return { leg, thigh };
    };
    const lLeg = buildLeg(-1);
    const rLeg = buildLeg(1);
    this.leftLeg = lLeg.leg;
    this.rightLeg = rLeg.leg;

    // Torso (tapered heroic anime V-torso)
    this.torso = new TransformNode(`${namePrefix}_torso`, scene);
    this.torso.position = new Vector3(0, 1.0, 0);
    this.torso.parent = this.bodyPivot;

    const waist = MeshBuilder.CreateCylinder(
      `${namePrefix}_waist`,
      { height: 0.42, diameterTop: prof.chestW * 0.85, diameterBottom: prof.waistW * 0.9, tessellation: 10 },
      scene
    );
    waist.position.y = 0.22;
    waist.scaling.z = 0.62;
    waist.material = this.primaryMat;
    waist.parent = this.torso;

    const chest = MeshBuilder.CreateBox(
      `${namePrefix}_chest`,
      { width: prof.chestW, height: 0.68, depth: prof.chestD },
      scene
    );
    chest.position.y = 0.66;
    chest.material = this.primaryMat;
    chest.parent = this.torso;

    // Angled armored diamond chest plate
    const chestPlate = MeshBuilder.CreateBox(
      `${namePrefix}_chest_plate`,
      { width: prof.chestW * 0.62, height: 0.42, depth: 0.14 },
      scene
    );
    chestPlate.position = new Vector3(0, 0.68, prof.chestD * 0.5 + 0.02);
    chestPlate.rotation.z = Math.PI / 4;
    chestPlate.scaling = new Vector3(0.86, 0.86, 1);
    chestPlate.material = this.secondaryMat;
    chestPlate.parent = this.torso;
    this.armorParts.push(chestPlate);

    const coreEmblem = MeshBuilder.CreateCylinder(`${namePrefix}_core`, { height: 0.09, diameter: 0.2, tessellation: 6 }, scene);
    coreEmblem.rotation.x = Math.PI / 2;
    coreEmblem.position = new Vector3(0, 0.68, prof.chestD * 0.5 + 0.1);
    coreEmblem.material = this.emissiveMat;
    coreEmblem.parent = this.torso;
    this.armorParts.push(coreEmblem);

    // Belt + Glowing Morpher buckle
    const belt = MeshBuilder.CreateBox(
      `${namePrefix}_belt`,
      { width: prof.waistW * 1.15, height: 0.16, depth: prof.chestD * 0.94 },
      scene
    );
    belt.position.y = 0.08;
    belt.material = this.secondaryMat;
    belt.parent = this.torso;
    const buckle = MeshBuilder.CreateBox(`${namePrefix}_buckle`, { width: 0.3, height: 0.2, depth: 0.14 }, scene);
    buckle.position = new Vector3(0, 0.08, prof.chestD * 0.48 + 0.04);
    buckle.material = this.accentMat;
    buckle.parent = this.torso;
    this.armorParts.push(belt, buckle);

    // Flowing Anime Accessories per Ranger (distinct silhouette!)
    this.scarfNode = new TransformNode(`${namePrefix}_scarf`, scene);
    this.scarfNode.parent = this.torso;
    if (spec.id === 'red' || spec.id === 'yellow') {
      // Heroic flowing anime scarf / twin speed ribbons
      this.scarfNode.position = new Vector3(0, 0.96, -prof.chestD * 0.46);
      const count = spec.id === 'yellow' ? 2 : 1;
      for (let s = 0; s < count; s++) {
        const ribbon = MeshBuilder.CreateBox(
          `${namePrefix}_ribbon_${s}`,
          { width: spec.id === 'yellow' ? 0.18 : 0.34, height: 1.18, depth: 0.05 },
          scene
        );
        ribbon.position = new Vector3(count === 2 ? (s === 0 ? -0.18 : 0.18) : 0.12, -0.52, -0.16);
        ribbon.rotation.x = 0.32;
        ribbon.material = spec.id === 'red' ? this.secondaryMat : this.accentMat;
        ribbon.parent = this.scarfNode;
        this.armorParts.push(ribbon);
      }
    } else if (spec.id === 'black' || spec.id === 'gold') {
      // Imperial / Heavy battle cape
      this.scarfNode.position = new Vector3(0, 0.96, -prof.chestD * 0.5);
      const cape = MeshBuilder.CreateBox(
        `${namePrefix}_cape`,
        { width: spec.id === 'gold' ? 1.16 : 0.92, height: spec.id === 'gold' ? 1.52 : 1.24, depth: 0.06 },
        scene
      );
      cape.position = new Vector3(0, spec.id === 'gold' ? -0.74 : -0.6, -0.18);
      cape.rotation.x = 0.24;
      cape.material = spec.id === 'gold' ? this.accentMat : this.primaryMat;
      cape.parent = this.scarfNode;
      this.armorParts.push(cape);
    } else if (spec.id === 'pink') {
      // Sleek angled battle waist skirt/wings
      this.scarfNode.position = new Vector3(0, 0.08, -0.12);
      const skirtL = MeshBuilder.CreateBox(`${namePrefix}_skL`, { width: 0.42, height: 0.62, depth: 0.06 }, scene);
      skirtL.position = new Vector3(-0.34, -0.26, -0.12);
      skirtL.rotation.z = -0.35;
      skirtL.rotation.x = 0.26;
      skirtL.material = this.secondaryMat;
      skirtL.parent = this.scarfNode;
      const skirtR = skirtL.clone(`${namePrefix}_skR`);
      skirtR.position.x = 0.34;
      skirtR.rotation.z = 0.35;
      skirtR.parent = this.scarfNode;
      this.armorParts.push(skirtL, skirtR);
    } else if (spec.id === 'blue') {
      // Twin tactical back energy fins
      this.scarfNode.position = new Vector3(0, 0.78, -prof.chestD * 0.55);
      const finL = MeshBuilder.CreateBox(`${namePrefix}_bfinL`, { width: 0.14, height: 0.68, depth: 0.28 }, scene);
      finL.position = new Vector3(-0.28, 0.12, -0.12);
      finL.rotation.z = 0.3;
      finL.material = this.emissiveMat;
      finL.parent = this.scarfNode;
      const finR = finL.clone(`${namePrefix}_bfinR`);
      finR.position.x = 0.28;
      finR.rotation.z = -0.3;
      finR.parent = this.scarfNode;
      this.armorParts.push(finL, finR);
    }

    // Super Mode battlizer shoulder shield + wings
    const battlizer = MeshBuilder.CreateBox(
      `${namePrefix}_battlizer`,
      { width: prof.chestW * 1.18, height: 0.34, depth: prof.chestD * 1.24 },
      scene
    );
    battlizer.position = new Vector3(0, 0.88, 0.02);
    battlizer.material = this.accentMat;
    battlizer.parent = this.torso;
    const superFinL = MeshBuilder.CreateBox(`${namePrefix}_sfinL`, { width: 0.14, height: 0.82, depth: 0.42 }, scene);
    superFinL.position = new Vector3(-prof.chestW * 0.7, 1.05, -0.08);
    superFinL.rotation.z = 0.48;
    superFinL.material = this.emissiveMat;
    superFinL.parent = this.torso;
    const superFinR = MeshBuilder.CreateBox(`${namePrefix}_sfinR`, { width: 0.14, height: 0.82, depth: 0.42 }, scene);
    superFinR.position = new Vector3(prof.chestW * 0.7, 1.05, -0.08);
    superFinR.rotation.z = -0.48;
    superFinR.material = this.emissiveMat;
    superFinR.parent = this.torso;
    this.superParts.push(battlizer, superFinL, superFinR);

    // Ultimate Mode radiant energy wings + golden halo
    const wingL = MeshBuilder.CreateBox(`${namePrefix}_wingL`, { width: 1.75, height: 0.44, depth: 0.08 }, scene);
    wingL.position = new Vector3(-1.12, 1.0, -0.36);
    wingL.rotation.z = 0.48;
    wingL.rotation.y = 0.28;
    wingL.material = this.emissiveMat;
    wingL.parent = this.torso;
    const wingR = MeshBuilder.CreateBox(`${namePrefix}_wingR`, { width: 1.75, height: 0.44, depth: 0.08 }, scene);
    wingR.position = new Vector3(1.12, 1.0, -0.36);
    wingR.rotation.z = -0.48;
    wingR.rotation.y = -0.28;
    wingR.material = this.emissiveMat;
    wingR.parent = this.torso;
    const halo = MeshBuilder.CreateTorus(`${namePrefix}_halo`, { diameter: 1.08, thickness: 0.065, tessellation: 28 }, scene);
    halo.position = new Vector3(0, 1.44, -0.38);
    halo.rotation.x = Math.PI / 2;
    halo.material = this.accentMat;
    halo.parent = this.torso;
    this.ultimateParts.push(wingL, wingR, halo);

    // Head + Unique Animal-Themed Anime Helmet Sculpting!
    this.head = new TransformNode(`${namePrefix}_head`, scene);
    this.head.position = new Vector3(0, 1.08, 0);
    this.head.parent = this.torso;

    const civHead = MeshBuilder.CreateSphere(`${namePrefix}_civ_head`, { diameter: 0.48, segments: 12 }, scene);
    civHead.position.y = 0.24;
    civHead.material = skinMat;
    civHead.parent = this.head;
    const hair = MeshBuilder.CreateSphere(`${namePrefix}_civ_hair`, { diameter: 0.52, segments: 12 }, scene);
    hair.position = new Vector3(0, 0.34, -0.04);
    hair.scaling = new Vector3(1.02, 0.82, 1.08);
    hair.material = darkMat;
    hair.parent = this.head;

    const helmet = MeshBuilder.CreateSphere(`${namePrefix}_helmet`, { diameter: 0.64, segments: 16 }, scene);
    helmet.position.y = 0.27;
    helmet.scaling = new Vector3(0.95, 1.04, 1.12);
    helmet.material = this.primaryMat;
    helmet.parent = this.head;
    const visor = MeshBuilder.CreateBox(`${namePrefix}_visor`, { width: 0.52, height: 0.19, depth: 0.28 }, scene);
    visor.position = new Vector3(0, 0.29, 0.22);
    visor.material = visorMat;
    visor.parent = this.head;
    const mouth = MeshBuilder.CreateBox(`${namePrefix}_mouth`, { width: 0.32, height: 0.15, depth: 0.2 }, scene);
    mouth.position = new Vector3(0, 0.11, 0.24);
    mouth.material = this.secondaryMat;
    mouth.parent = this.head;
    this.helmetParts.push(helmet, visor, mouth);

    // Distinct Helmet Crest per Ranger Archetype
    if (spec.id === 'red') {
      const crest = MeshBuilder.CreateBox(`${namePrefix}_crest`, { width: 0.1, height: 0.28, depth: 0.58 }, scene);
      crest.position = new Vector3(0, 0.62, 0.04);
      crest.material = this.accentMat;
      crest.parent = this.head;
      this.helmetParts.push(crest);
    } else if (spec.id === 'blue') {
      const frill = MeshBuilder.CreateBox(`${namePrefix}_frill`, { width: 0.72, height: 0.22, depth: 0.14 }, scene);
      frill.position = new Vector3(0, 0.58, -0.14);
      frill.material = this.secondaryMat;
      frill.parent = this.head;
      const hornL = MeshBuilder.CreateCylinder(`${namePrefix}_hhornL`, { height: 0.36, diameterTop: 0.02, diameterBottom: 0.09 }, scene);
      hornL.rotation.x = Math.PI / 2 - 0.3;
      hornL.position = new Vector3(-0.2, 0.52, 0.22);
      hornL.material = this.accentMat;
      hornL.parent = this.head;
      const hornR = hornL.clone(`${namePrefix}_hhornR`);
      hornR.position.x = 0.2;
      hornR.parent = this.head;
      this.helmetParts.push(frill, hornL, hornR);
    } else if (spec.id === 'yellow') {
      const earL = MeshBuilder.CreateCylinder(`${namePrefix}_earL`, { height: 0.32, diameterTop: 0.02, diameterBottom: 0.14 }, scene);
      earL.position = new Vector3(-0.26, 0.62, -0.02);
      earL.rotation.z = 0.38;
      earL.material = this.accentMat;
      earL.parent = this.head;
      const earR = earL.clone(`${namePrefix}_earR`);
      earR.position.x = 0.26;
      earR.rotation.z = -0.38;
      earR.parent = this.head;
      this.helmetParts.push(earL, earR);
    } else if (spec.id === 'black') {
      const tuskL = MeshBuilder.CreateCylinder(`${namePrefix}_tuskL`, { height: 0.36, diameterTop: 0.03, diameterBottom: 0.1 }, scene);
      tuskL.position = new Vector3(-0.34, 0.28, 0.22);
      tuskL.rotation.x = 0.55;
      tuskL.rotation.z = 0.25;
      tuskL.material = this.secondaryMat;
      tuskL.parent = this.head;
      const tuskR = tuskL.clone(`${namePrefix}_tuskR`);
      tuskR.position.x = 0.34;
      tuskR.rotation.z = -0.25;
      tuskR.parent = this.head;
      this.helmetParts.push(tuskL, tuskR);
    } else if (spec.id === 'pink') {
      const finL = MeshBuilder.CreateBox(`${namePrefix}_pfinL`, { width: 0.42, height: 0.14, depth: 0.18 }, scene);
      finL.position = new Vector3(-0.34, 0.56, -0.08);
      finL.rotation.z = -0.45;
      finL.material = this.secondaryMat;
      finL.parent = this.head;
      const finR = finL.clone(`${namePrefix}_pfinR`);
      finR.position.x = 0.34;
      finR.rotation.z = 0.45;
      finR.parent = this.head;
      this.helmetParts.push(finL, finR);
    } else {
      // Gold Dragon Crown
      const crown = MeshBuilder.CreateTorus(`${namePrefix}_crown`, { diameter: 0.62, thickness: 0.06, tessellation: 18 }, scene);
      crown.position = new Vector3(0, 0.58, 0.02);
      crown.rotation.x = Math.PI / 2 - 0.15;
      crown.material = this.accentMat;
      crown.parent = this.head;
      const spike = MeshBuilder.CreateCylinder(`${namePrefix}_gspike`, { height: 0.48, diameterTop: 0.02, diameterBottom: 0.16, tessellation: 4 }, scene);
      spike.position = new Vector3(0, 0.72, 0.16);
      spike.material = this.emissiveMat;
      spike.parent = this.head;
      this.helmetParts.push(crown, spike);
    }

    // Arms with layered pauldrons
    const buildArm = (side: -1 | 1) => {
      const arm = new TransformNode(`${namePrefix}_arm_${side}`, scene);
      arm.position = new Vector3(side * (prof.chestW * 0.5 + 0.12), 0.86, 0);
      arm.parent = this.torso;

      const mesh = MeshBuilder.CreateCylinder(
        `${namePrefix}_armm_${side}`,
        { height: 0.76, diameterTop: 0.24 * prof.limbScale, diameterBottom: 0.19 * prof.limbScale, tessellation: 12 },
        scene
      );
      mesh.position.y = -0.34;
      mesh.material = this.primaryMat;
      mesh.parent = arm;

      const pauldron = MeshBuilder.CreateBox(
        `${namePrefix}_pau_${side}`,
        { width: 0.38 * prof.limbScale, height: 0.22, depth: 0.42 },
        scene
      );
      pauldron.position = new Vector3(side * 0.06, 0.05, 0);
      pauldron.rotation.z = side * -0.25;
      pauldron.material = spec.id === 'gold' ? this.accentMat : this.secondaryMat;
      pauldron.parent = arm;

      const glove = MeshBuilder.CreateBox(
        `${namePrefix}_glove_${side}`,
        { width: 0.23 * prof.limbScale, height: 0.3, depth: 0.23 * prof.limbScale },
        scene
      );
      glove.position.y = -0.68;
      glove.material = this.secondaryMat;
      glove.parent = arm;

      this.armorParts.push(pauldron, glove);
      return { arm, mesh };
    };
    const lArm = buildArm(-1);
    const rArm = buildArm(1);
    this.leftArm = lArm.arm;
    this.rightArm = rArm.arm;

    // Weapon anchor
    this.weaponNode = new TransformNode(`${namePrefix}_weapon`, scene);
    this.weaponNode.position = new Vector3(0, -0.72, 0.12);
    this.weaponNode.parent = this.rightArm;
    this.buildWeapon(scene, spec.weaponType, namePrefix, this.weaponNode);
    if (spec.weaponType === 'dualblades') {
      const offHand = new TransformNode(`${namePrefix}_weapon_off`, scene);
      offHand.position = new Vector3(0, -0.72, 0.12);
      offHand.parent = this.leftArm;
      this.buildWeapon(scene, 'dualblades', `${namePrefix}_off`, offHand);
      this.armorParts.push(...(offHand.getChildMeshes() as Mesh[]));
    }

    // Aura ring & Shield bubble
    this.auraRing = MeshBuilder.CreateTorus(`${namePrefix}_aura`, { diameter: 2.0, thickness: 0.075, tessellation: 32 }, scene);
    this.auraRing.position.y = 0.08;
    this.auraRing.material = this.emissiveMat;
    this.auraRing.parent = this.root;
    this.auraRing.setEnabled(false);

    this.shieldBubble = MeshBuilder.CreateSphere(`${namePrefix}_shield`, { diameter: 3.15, segments: 16 }, scene);
    this.shieldBubble.position.y = 1.25;
    const shieldMat = new StandardMaterial(`${namePrefix}_shield_mat`, scene);
    shieldMat.diffuseColor = Color3.FromHexString(spec.accentColor);
    shieldMat.emissiveColor = Color3.FromHexString(spec.accentColor).scale(1.1);
    shieldMat.alpha = 0.28;
    this.shieldBubble.material = shieldMat;
    this.shieldBubble.parent = this.root;
    this.shieldBubble.setEnabled(false);

    this.root.metadata = {
      chest,
      waist,
      legLThigh: lLeg.thigh,
      legRThigh: rLeg.thigh,
      armLM: lArm.mesh,
      armRM: rArm.mesh,
      civHead,
      hair,
      heroScale: prof.heroScale,
    };

    // Crisp anime cel-ink silhouette outline!
    applyRigCelOutline(this.root.getChildMeshes(), 0.036, '#05080f');
    applyCelOutline(chestPlate, 0.03, '#05080f');

    this.setTransformationTier(1);
  }

  private buildWeapon(scene: Scene, type: RangerSpec['weaponType'], prefix: string, parent: TransformNode) {
    if (type === 'sword') {
      const hilt = MeshBuilder.CreateCylinder(`${prefix}_hilt`, { height: 0.36, diameter: 0.08 }, scene);
      hilt.rotation.x = Math.PI / 2;
      hilt.material = this.accentMat;
      hilt.parent = parent;
      const guard = MeshBuilder.CreateBox(`${prefix}_guard`, { width: 0.44, height: 0.1, depth: 0.12 }, scene);
      guard.position.z = 0.22;
      guard.material = this.accentMat;
      guard.parent = parent;
      const blade = MeshBuilder.CreateBox(`${prefix}_blade`, { width: 0.15, height: 0.04, depth: 1.75 }, scene);
      blade.position.z = 1.08;
      blade.material = this.weaponMat;
      blade.parent = parent;
      const edge = MeshBuilder.CreateBox(`${prefix}_edge`, { width: 0.06, height: 0.06, depth: 1.82 }, scene);
      edge.position.z = 1.1;
      edge.material = this.emissiveMat;
      edge.parent = parent;
    } else if (type === 'lance') {
      const shaft = MeshBuilder.CreateCylinder(`${prefix}_shaft`, { height: 2.35, diameter: 0.075 }, scene);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = 0.78;
      shaft.material = this.secondaryMat;
      shaft.parent = parent;
      const tip = MeshBuilder.CreateCylinder(`${prefix}_tip`, { height: 0.85, diameterTop: 0.02, diameterBottom: 0.28, tessellation: 4 }, scene);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 2.18;
      tip.material = this.emissiveMat;
      tip.parent = parent;
    } else if (type === 'dualblades') {
      const dagger = MeshBuilder.CreateBox(`${prefix}_dagger`, { width: 0.09, height: 0.045, depth: 1.08 }, scene);
      dagger.position.z = 0.54;
      dagger.material = this.emissiveMat;
      dagger.parent = parent;
      const hilt = MeshBuilder.CreateBox(`${prefix}_dhilt`, { width: 0.24, height: 0.08, depth: 0.12 }, scene);
      hilt.position.z = 0.06;
      hilt.material = this.accentMat;
      hilt.parent = parent;
    } else if (type === 'axe') {
      const handle = MeshBuilder.CreateCylinder(`${prefix}_ahandle`, { height: 2.15, diameter: 0.1 }, scene);
      handle.rotation.x = Math.PI / 2;
      handle.position.z = 0.72;
      handle.material = this.secondaryMat;
      handle.parent = parent;
      const head = MeshBuilder.CreateBox(`${prefix}_ahead`, { width: 0.92, height: 0.18, depth: 0.54 }, scene);
      head.position.z = 1.62;
      head.material = this.weaponMat;
      head.parent = parent;
      const trim = MeshBuilder.CreateBox(`${prefix}_atrim`, { width: 1.0, height: 0.08, depth: 0.22 }, scene);
      trim.position.z = 1.82;
      trim.material = this.emissiveMat;
      trim.parent = parent;
    } else if (type === 'bow') {
      const arc = MeshBuilder.CreateTorus(`${prefix}_bow`, { diameter: 1.28, thickness: 0.085, tessellation: 22 }, scene);
      arc.scaling = new Vector3(0.32, 1.0, 0.78);
      arc.position.z = 0.36;
      arc.material = this.emissiveMat;
      arc.parent = parent;
      const string = MeshBuilder.CreateCylinder(`${prefix}_bstr`, { height: 1.18, diameter: 0.024 }, scene);
      string.position.z = 0.1;
      string.material = this.secondaryMat;
      string.parent = parent;
    } else {
      const shaft = MeshBuilder.CreateCylinder(`${prefix}_staff`, { height: 2.55, diameter: 0.095 }, scene);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = 0.7;
      shaft.material = this.accentMat;
      shaft.parent = parent;
      const orb = MeshBuilder.CreateTorus(`${prefix}_sorb`, { diameter: 0.52, thickness: 0.08, tessellation: 20 }, scene);
      orb.position.z = 2.04;
      orb.material = this.emissiveMat;
      orb.parent = parent;
      const gem = MeshBuilder.CreateSphere(`${prefix}_sgem`, { diameter: 0.26 }, scene);
      gem.position.z = 2.04;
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
      waist: Mesh;
      legLThigh: Mesh;
      legRThigh: Mesh;
      armLM: Mesh;
      armRM: Mesh;
      civHead: Mesh;
      hair: Mesh;
      heroScale: number;
    };
    if (meta) {
      meta.civHead.setEnabled(!isMorphed);
      meta.hair.setEnabled(!isMorphed);
      const suitMat = isMorphed ? this.primaryMat : this.civilianMat;
      meta.chest.material = suitMat;
      meta.waist.material = suitMat;
      meta.legLThigh.material = suitMat;
      meta.legRThigh.material = suitMat;
      meta.armLM.material = suitMat;
      meta.armRM.material = suitMat;
    }

    const base = meta?.heroScale ?? 1.0;
    const scale = base * (tier === 0 ? 1.0 : tier === 1 ? 1.03 : tier === 2 ? 1.08 : 1.15);
    this.bodyPivot.scaling = new Vector3(scale, scale, scale);
    this.emissiveMat.emissiveColor = Color3.FromHexString(this.spec.emissiveColor).scale(
      isUltimate ? 2.9 : isSuper ? 2.2 : 1.6
    );
    this.weaponNode.scaling = isUltimate
      ? new Vector3(1.25, 1.25, 1.32)
      : isSuper
        ? new Vector3(1.12, 1.12, 1.16)
        : new Vector3(1, 1, 1);
  }

  /**
   * Progressive anime transformation reveal (armor -> helmet -> weapon snap-in).
   */
  public setMorphProgress(p: number) {
    if (this.currentTier < 1) return;
    this.armorParts.forEach((m) => m.setEnabled(p > 0.18));
    this.helmetParts.forEach((m) => m.setEnabled(p > 0.45));
    this.weaponNode.setEnabled(p > 0.68);
  }

  public setShieldActive(active: boolean) {
    this.shieldBubble.setEnabled(active);
  }

  public animate(state: RangerAnimState) {
    const t = state.time;
    const blend = Math.min(1, (state.dt ?? 0.016) * 14);

    // Scarf / cape billowing motion
    if (this.scarfNode) {
      const swayBase = state.dashing ? 0.95 : state.sprinting ? 0.58 : state.moveSpeed > 0.1 ? 0.32 : 0.06;
      this.scarfNode.rotation.x = lerpAngle(
        this.scarfNode.rotation.x,
        swayBase + Math.sin(t * (state.sprinting ? 14 : 4.5)) * 0.16,
        blend
      );
    }

    if (state.morphTimer > 0) {
      const p = 1 - state.morphTimer / 0.85;
      this.setMorphProgress(p);
      this.bodyPivot.position.y = Math.sin(p * Math.PI) * 1.9;
      this.bodyPivot.rotation.y = p * Math.PI * 4;
      this.leftArm.rotation.z = lerpAngle(this.leftArm.rotation.z, -1.25, blend);
      this.rightArm.rotation.z = lerpAngle(this.rightArm.rotation.z, 1.25, blend);
      this.leftArm.rotation.x = lerpAngle(this.leftArm.rotation.x, -0.4, blend);
      this.rightArm.rotation.x = lerpAngle(this.rightArm.rotation.x, -0.4, blend);
      this.auraRing.rotation.y = t * 6.5;
      this.auraRing.scaling.setAll(1 + Math.sin(p * Math.PI) * 1.05);
      return;
    }

    if (state.victory) {
      this.bodyPivot.rotation.x = lerpAngle(this.bodyPivot.rotation.x, 0, blend);
      this.bodyPivot.rotation.y = lerpAngle(this.bodyPivot.rotation.y, 0, blend);
      this.rightArm.rotation.x = lerpAngle(this.rightArm.rotation.x, -2.35, blend);
      this.leftArm.rotation.x = lerpAngle(this.leftArm.rotation.x, -0.4, blend);
      this.leftLeg.rotation.x = lerpAngle(this.leftLeg.rotation.x, -0.1, blend);
      this.rightLeg.rotation.x = lerpAngle(this.rightLeg.rotation.x, 0.1, blend);
      return;
    }

    if (state.defeat) {
      this.bodyPivot.position.y = lerpAngle(this.bodyPivot.position.y, -0.42, blend);
      this.bodyPivot.rotation.x = lerpAngle(this.bodyPivot.rotation.x, 0.45, blend);
      this.leftArm.rotation.x = lerpAngle(this.leftArm.rotation.x, 0.3, blend);
      this.rightArm.rotation.x = lerpAngle(this.rightArm.rotation.x, 0.3, blend);
      return;
    }

    this.auraRing.scaling.setAll(this.currentTier >= 3 ? 1.24 + Math.sin(t * 6) * 0.09 : 1.0 + Math.sin(t * 4) * 0.05);
    this.auraRing.rotation.y = t * 2.5;

    let tgtPivotY = 0;
    let tgtPivotX = 0;
    let tgtPivotRotY = 0;
    let tgtLegL = 0;
    let tgtLegR = 0;
    let tgtArmLX = 0.08;
    let tgtArmLZ = -0.14;
    let tgtArmRX = -0.25;
    let tgtArmRY = 0;
    let tgtArmRZ = 0.16;
    let tgtTorsoX = 0;
    let tgtTorsoY = 0;

    if (state.dashing) {
      tgtPivotX = 0.46;
      tgtLegL = 0.55;
      tgtLegR = -0.45;
      tgtArmLX = 0.65;
      tgtArmRX = 0.55;
      tgtPivotY = 0.14;
    } else if (!state.grounded) {
      tgtLegL = -0.48;
      tgtLegR = 0.42;
      tgtArmLX = -0.55;
      tgtArmRX = -0.35;
      tgtPivotX = 0.18;
    } else if (state.moveSpeed > 0.08) {
      const freq = state.sprinting ? 14.5 : 10.5;
      const amp = state.sprinting ? 0.94 : 0.64;
      const phase = t * freq;
      tgtLegL = Math.sin(phase) * amp;
      tgtLegR = -Math.sin(phase) * amp;
      tgtArmLX = -Math.sin(phase) * amp * 0.78;
      tgtArmRX = Math.sin(phase) * amp * 0.55 - 0.3;
      tgtPivotY = Math.abs(Math.sin(phase)) * (state.sprinting ? 0.18 : 0.1);
      tgtPivotX = state.sprinting ? 0.24 : 0.1;
      tgtTorsoY = Math.sin(phase) * 0.1;
    } else {
      const breath = Math.sin(t * 2.5);
      tgtPivotY = breath * 0.045;
      tgtArmLX = 0.08 + breath * 0.05;
      tgtArmRX = -0.28 + breath * 0.06;
      tgtTorsoY = Math.sin(t * 1.15) * 0.045;
    }

    if (state.attackTimer > 0 && state.attackDuration > 0) {
      const p = 1 - state.attackTimer / state.attackDuration;
      const swing = Math.sin(p * Math.PI);
      if (state.heavy) {
        tgtTorsoX = 0.36 * swing;
        tgtArmRX = -2.25 + 3.25 * p;
        tgtArmRZ = 0.28;
        tgtArmLX = -1.6 + 2.5 * p;
        tgtPivotRotY = (p - 0.5) * 0.65;
      } else if (state.comboStep === 0) {
        tgtArmRX = -1.45 + swing * 1.65;
        tgtArmRY = -0.8 + p * 2.2;
        tgtTorsoY = -0.48 + p * 1.08;
      } else if (state.comboStep === 1) {
        tgtArmRX = -0.82;
        tgtArmRY = 1.25 - p * 2.5;
        tgtArmLX = -1.25 + swing * 1.45;
        tgtTorsoY = 0.58 - p * 1.15;
      } else {
        tgtPivotRotY = p * Math.PI * 2;
        tgtArmRX = -1.2;
        tgtArmRZ = 1.15;
        tgtArmLX = -1.2;
        tgtArmLZ = -1.15;
      }
    }

    if (state.hurtTimer > 0) {
      tgtPivotX -= 0.34 * Math.min(1, state.hurtTimer * 5);
    }

    this.bodyPivot.position.y = lerpAngle(this.bodyPivot.position.y, tgtPivotY, blend);
    this.bodyPivot.rotation.x = lerpAngle(this.bodyPivot.rotation.x, tgtPivotX, blend);
    this.bodyPivot.rotation.y = state.attackTimer > 0 && state.comboStep === 2 ? tgtPivotRotY : lerpAngle(this.bodyPivot.rotation.y, tgtPivotRotY, blend);
    this.leftLeg.rotation.x = lerpAngle(this.leftLeg.rotation.x, tgtLegL, blend);
    this.rightLeg.rotation.x = lerpAngle(this.rightLeg.rotation.x, tgtLegR, blend);
    this.leftArm.rotation.x = lerpAngle(this.leftArm.rotation.x, tgtArmLX, blend);
    this.leftArm.rotation.z = lerpAngle(this.leftArm.rotation.z, tgtArmLZ, blend);
    this.rightArm.rotation.x = lerpAngle(this.rightArm.rotation.x, tgtArmRX, blend);
    this.rightArm.rotation.y = lerpAngle(this.rightArm.rotation.y, tgtArmRY, blend);
    this.rightArm.rotation.z = lerpAngle(this.rightArm.rotation.z, tgtArmRZ, blend);
    this.torso.rotation.x = lerpAngle(this.torso.rotation.x, tgtTorsoX, blend);
    this.torso.rotation.y = lerpAngle(this.torso.rotation.y, tgtTorsoY, blend);
  }

  public dispose() {
    disposeHierarchyWithMaterials(this.root);
  }
}
