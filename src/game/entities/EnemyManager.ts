import { PBRMetallicRoughnessMaterial } from '@babylonjs/core/Materials/PBR/pbrMetallicRoughnessMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { EnemyKind } from '../types';
import { applyRigCelOutline } from '../vfx/AnimeStyle';
import { ENEMY_ARCHETYPES, type BossPattern } from './enemyArchetypes';
import type { EnemyGLBRig } from './EnemyGLBRig';
import {
  DEFAULT_GLB_DEATH_TIMEOUT_SEC,
  DEFAULT_PROCEDURAL_DEATH_SEC,
  isEnemyAlive,
  isEnemyDisposed,
  transitionEnemyToDefeated,
  updateDyingEnemyState,
  type EnemyLifecycleState,
} from './enemyLifecycle';
import type { EnemyLodTier } from './EnemyLod';

export type { EnemyKind, BossPattern, EnemyLifecycleState, EnemyLodTier };
export {
  DEFAULT_GLB_DEATH_TIMEOUT_SEC,
  DEFAULT_PROCEDURAL_DEATH_SEC,
  isEnemyAlive,
  isEnemyDisposed,
  transitionEnemyToDefeated,
  updateDyingEnemyState,
};

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  name: string;
  lifecycleState: EnemyLifecycleState;
  deathTimer: number;
  deathDuration: number;
  deathAnimationFinished: boolean;
  lodTier: EnemyLodTier;
  animAccum: number;
  root: TransformNode;
  glbRig?: EnemyGLBRig;
  body: Mesh;
  armL: Mesh;
  armR: Mesh;
  telegraphRing: Mesh;
  auraMesh?: Mesh;
  position: Vector3;
  velocity: Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  poise: number;
  maxPoise: number;
  staggerTimer: number;
  speed: number;
  attackRange: number;
  preferredDist: number;
  damage: number;
  radius: number;
  scale: number;
  isGiant: boolean;
  isBossTier: boolean;
  hasFrontalShield: boolean;
  enraged: boolean;
  hoverHeight: number;
  strafeSign: number;
  strafeFactor: number;
  phase: number;
  bossPattern: BossPattern;
  vulnerableTimer: number;
  attackCooldown: number;
  windupTimer: number;
  windupDuration: number;
  attackMotionTimer: number;
  shotTimer: number;
  phaseTransitionTimer: number;
  phaseRevealVulnerability: number;
  baseCooldown: number;
  hurtTimer: number;
  hitFlashMat: PBRMetallicRoughnessMaterial;
  glowMat: StandardMaterial;
  baseColor: Color3;
  baseGlowColor: Color3;
  scoreValue: number;
}

export interface ProjectileEntity {
  mesh: Mesh;
  position: Vector3;
  velocity: Vector3;
  fromPlayer: boolean;
  damage: number;
  color: string;
  life: number;
}

export interface EnergyOrb {
  mesh: Mesh;
  position: Vector3;
  kind: 'heal' | 'energy' | 'zord';
  life: number;
}

export interface HazardZone {
  mesh: Mesh;
  position: Vector3;
  radius: number;
  timer: number;
  duration: number;
  damage: number;
  detonated: boolean;
  color: string;
}

let nextEnemyId = 1;

export function createEnemy(
  scene: Scene,
  kind: EnemyKind,
  pos: Vector3,
  opts?: { hp?: number; scale?: number; name?: string; isGiant?: boolean; damageScale?: number; speedScale?: number; windupScale?: number }
): EnemyEntity {
  const id = nextEnemyId++;
  const spec = ENEMY_ARCHETYPES[kind];
  const scale = opts?.scale ?? spec.defaultScale;

  const root = new TransformNode(`enemy_${kind}_${id}`, scene);
  root.position = new Vector3(pos.x, spec.hoverHeight, pos.z);

  const baseColor = Color3.FromHexString(spec.armorHex);
  const armorMat = new PBRMetallicRoughnessMaterial(`emat_${id}`, scene);
  armorMat.baseColor = baseColor;
  armorMat.metallic = spec.metalness;
  armorMat.roughness = spec.roughness;

  const baseGlowColor = Color3.FromHexString(spec.glowHex);
  const glowMat = new StandardMaterial(`eglow_${id}`, scene);
  glowMat.diffuseColor = baseGlowColor;
  glowMat.emissiveColor = baseGlowColor.scale(2.2);
  glowMat.disableLighting = true;

  const bodyW = spec.bodyWidth;
  let body: Mesh;
  let armL: Mesh;
  let armR: Mesh;
  let auraMesh: Mesh | undefined;

  if (kind === 'flyer') {
    // Sleek hovering aerial drone with angled twin wings & central plasma eye
    body = MeshBuilder.CreateSphere(`ebody_${id}`, { diameter: 0.92, segments: 10 }, scene);
    body.scaling.set(1.25, 0.72, 1.35);
    body.position.y = 0.2;
    body.material = armorMat;
    body.parent = root;

    const eye = MeshBuilder.CreateSphere(`eeye_${id}`, { diameter: 0.36, segments: 8 }, scene);
    eye.position = new Vector3(0, 0.2, 0.56);
    eye.material = glowMat;
    eye.parent = root;

    armL = MeshBuilder.CreateBox(`ewingL_${id}`, { width: 1.55, height: 0.12, depth: 0.62 }, scene);
    armL.position = new Vector3(-1.12, 0.3, -0.08);
    armL.rotation.z = 0.28;
    armL.material = armorMat;
    armL.parent = root;

    armR = MeshBuilder.CreateBox(`ewingR_${id}`, { width: 1.55, height: 0.12, depth: 0.62 }, scene);
    armR.position = new Vector3(1.12, 0.3, -0.08);
    armR.rotation.z = -0.28;
    armR.material = armorMat;
    armR.parent = root;

    const ring = MeshBuilder.CreateTorus(`ehalo_${id}`, { diameter: 1.55, thickness: 0.08, tessellation: 18 }, scene);
    ring.position.y = -0.15;
    ring.material = glowMat;
    ring.parent = root;
    auraMesh = ring;
  } else {
    // Humanoid armored chassis scaled/styled per archetype
    body = MeshBuilder.CreateBox(`ebody_${id}`, { width: bodyW, height: 1.35, depth: 0.68 }, scene);
    body.position.y = 1.6;
    body.material = armorMat;
    body.parent = root;

    const legL = MeshBuilder.CreateBox(`elegL_${id}`, { width: 0.38, height: 1.0, depth: 0.42 }, scene);
    legL.position = new Vector3(-bodyW * 0.27, 0.5, 0);
    legL.material = armorMat;
    legL.parent = root;
    const legR = legL.clone(`elegR_${id}`);
    legR.position.x = bodyW * 0.27;
    legR.parent = root;

    const head = MeshBuilder.CreateBox(`ehead_${id}`, { width: 0.66, height: 0.58, depth: 0.64 }, scene);
    head.position.y = 2.6;
    head.material = armorMat;
    head.parent = root;
    const visor = MeshBuilder.CreateBox(`evisor_${id}`, { width: 0.56, height: 0.16, depth: 0.2 }, scene);
    visor.position = new Vector3(0, 2.64, 0.3);
    visor.material = glowMat;
    visor.parent = root;

    armL = MeshBuilder.CreateBox(`earmL_${id}`, { width: 0.36, height: 1.15, depth: 0.38 }, scene);
    armL.position = new Vector3(-bodyW * 0.74, 1.55, 0.08);
    armL.material = armorMat;
    armL.parent = root;
    armR = MeshBuilder.CreateBox(`earmR_${id}`, { width: 0.36, height: 1.15, depth: 0.38 }, scene);
    armR.position = new Vector3(bodyW * 0.74, 1.55, 0.08);
    armR.material = armorMat;
    armR.parent = root;

    // Horns / crests for heavy, elite, berserker, commander, and boss silhouettes
    if (
      kind === 'brute' ||
      kind === 'berserker' ||
      kind === 'commander' ||
      kind === 'miniboss' ||
      kind === 'boss' ||
      kind === 'finalboss'
    ) {
      const hHeight = kind === 'finalboss' ? 1.45 : kind === 'boss' ? 1.15 : 0.85;
      const hornL = MeshBuilder.CreateCylinder(`ehornL_${id}`, { height: hHeight, diameterTop: 0.05, diameterBottom: 0.24 }, scene);
      hornL.position = new Vector3(-0.44, 3.05, 0.06);
      hornL.rotation.z = 0.45;
      hornL.material = glowMat;
      hornL.parent = root;
      const hornR = hornL.clone(`ehornR_${id}`);
      hornR.position.x = 0.44;
      hornR.rotation.z = -0.45;
      hornR.parent = root;
    }

    // Archetype-specific gear & silhouette parts
    if (kind === 'blaster') {
      const gun = MeshBuilder.CreateCylinder(`egun_${id}`, { height: 1.05, diameter: 0.18 }, scene);
      gun.rotation.x = Math.PI / 2;
      gun.position = new Vector3(0, -0.35, 0.5);
      gun.material = glowMat;
      gun.parent = armR;
    } else if (kind === 'assassin') {
      const bladeR = MeshBuilder.CreateBox(`ebladeR_${id}`, { width: 0.08, height: 0.05, depth: 1.35 }, scene);
      bladeR.position = new Vector3(0, -0.45, 0.68);
      bladeR.material = glowMat;
      bladeR.parent = armR;
      const bladeL = bladeR.clone(`ebladeL_${id}`);
      bladeL.parent = armL;
    } else if (kind === 'shield') {
      // Prominent frontal energy shield barrier!
      const barrierMat = new StandardMaterial(`eshmat_${id}`, scene);
      barrierMat.diffuseColor = Color3.FromHexString('#38bdf8');
      barrierMat.emissiveColor = Color3.FromHexString('#0ea5e9').scale(2.0);
      barrierMat.alpha = 0.62;
      barrierMat.backFaceCulling = false;
      const shield = MeshBuilder.CreateBox(`eshield_${id}`, { width: 1.95, height: 2.35, depth: 0.14 }, scene);
      shield.position = new Vector3(0, 1.45, 0.92);
      shield.material = barrierMat;
      shield.parent = root;
      const core = MeshBuilder.CreateBox(`eshcore_${id}`, { width: 0.42, height: 1.25, depth: 0.22 }, scene);
      core.position = new Vector3(0, 1.45, 0.96);
      core.material = glowMat;
      core.parent = root;
      const spear = MeshBuilder.CreateBox(`espear_${id}`, { width: 0.12, height: 0.12, depth: 1.95 }, scene);
      spear.position = new Vector3(0, -0.38, 0.95);
      spear.material = glowMat;
      spear.parent = armR;
    } else if (kind === 'berserker') {
      const cleaverR = MeshBuilder.CreateBox(`ecleaverR_${id}`, { width: 0.18, height: 0.44, depth: 1.65 }, scene);
      cleaverR.position = new Vector3(0, -0.45, 0.8);
      cleaverR.material = glowMat;
      cleaverR.parent = armR;
      const cleaverL = cleaverR.clone(`ecleaverL_${id}`);
      cleaverL.parent = armL;
      const ring = MeshBuilder.CreateTorus(`eaura_${id}`, { diameter: 2.2, thickness: 0.08, tessellation: 18 }, scene);
      ring.position.y = 0.2;
      ring.material = glowMat;
      ring.parent = root;
      ring.setEnabled(false);
      auraMesh = ring;
    } else if (kind === 'commander') {
      const cape = MeshBuilder.CreateBox(`ecape_${id}`, { width: 1.2, height: 1.85, depth: 0.08 }, scene);
      cape.position = new Vector3(0, 1.45, -0.42);
      cape.rotation.x = 0.14;
      cape.material = glowMat;
      cape.parent = root;
      const ring = MeshBuilder.CreateTorus(`ecmdring_${id}`, { diameter: 3.1, thickness: 0.09, tessellation: 24 }, scene);
      ring.position.y = 0.12;
      ring.material = glowMat;
      ring.parent = root;
      auraMesh = ring;
      const sword = MeshBuilder.CreateBox(`ecsword_${id}`, { width: 0.14, height: 0.18, depth: 2.0 }, scene);
      sword.position = new Vector3(0, -0.42, 1.0);
      sword.material = glowMat;
      sword.parent = armR;
    } else if (kind === 'specialist') {
      const staff = MeshBuilder.CreateCylinder(`estaff_${id}`, { height: 2.4, diameter: 0.12 }, scene);
      staff.position = new Vector3(0.05, 0.15, 0.55);
      staff.material = armorMat;
      staff.parent = armR;
      const orb = MeshBuilder.CreateSphere(`eorb_${id}`, { diameter: 0.54, segments: 10 }, scene);
      orb.position = new Vector3(0.05, 1.45, 0.55);
      orb.material = glowMat;
      orb.parent = armR;
      const halo = MeshBuilder.CreateTorus(`esh_${id}`, { diameter: 1.5, thickness: 0.08, tessellation: 20 }, scene);
      halo.position = new Vector3(0, 2.0, -0.45);
      halo.rotation.x = Math.PI / 2;
      halo.material = glowMat;
      halo.parent = root;
      auraMesh = halo;
    } else if (kind === 'miniboss' || kind === 'boss' || kind === 'finalboss') {
      const core = MeshBuilder.CreateSphere(`ecore_${id}`, { diameter: kind === 'finalboss' ? 0.78 : 0.58 }, scene);
      core.position = new Vector3(0, 1.75, 0.4);
      core.material = glowMat;
      core.parent = root;

      const shL = MeshBuilder.CreateBox(`eshL_${id}`, { width: 0.88, height: 0.74, depth: 0.96 }, scene);
      shL.position = new Vector3(-bodyW * 0.75, 2.28, 0);
      shL.material = armorMat;
      shL.parent = root;
      const shR = shL.clone(`eshR_${id}`);
      shR.position.x = bodyW * 0.75;
      shR.parent = root;

      const crown = MeshBuilder.CreateTorus(`ecrown_${id}`, { diameter: kind === 'finalboss' ? 1.4 : 1.0, thickness: 0.12, tessellation: 20 }, scene);
      crown.position = new Vector3(0, 3.25, -0.1);
      crown.rotation.x = Math.PI / 2 - 0.2;
      crown.material = glowMat;
      crown.parent = root;

      const glaive = MeshBuilder.CreateBox(`eglaive_${id}`, { width: 0.2, height: 0.3, depth: kind === 'finalboss' ? 3.8 : 3.2 }, scene);
      glaive.position = new Vector3(0, -0.45, 1.55);
      glaive.material = glowMat;
      glaive.parent = armR;

      if (kind === 'finalboss') {
        const wingL = MeshBuilder.CreateBox(`efwingL_${id}`, { width: 2.2, height: 0.95, depth: 0.16 }, scene);
        wingL.position = new Vector3(-1.55, 2.3, -0.58);
        wingL.rotation.z = 0.42;
        wingL.rotation.y = -0.3;
        wingL.material = glowMat;
        wingL.parent = root;
        const wingR = wingL.clone(`efwingR_${id}`);
        wingR.position.x = 1.55;
        wingR.rotation.z = -0.42;
        wingR.rotation.y = 0.3;
        wingR.parent = root;

        const halo = MeshBuilder.CreateTorus(`efhalo_${id}`, { diameter: 2.8, thickness: 0.12, tessellation: 28 }, scene);
        halo.position = new Vector3(0, 2.1, -0.68);
        halo.material = glowMat;
        halo.parent = root;
        auraMesh = halo;
      }
    }
  }

  // Telegraph attack ring on ground
  const telegraphRing = MeshBuilder.CreateTorus(
    `etele_${id}`,
    { diameter: spec.isBossTier ? 4.8 : kind === 'brute' || kind === 'shield' ? 3.2 : 2.2, thickness: 0.14, tessellation: 24 },
    scene
  );
  telegraphRing.position.y = spec.hoverHeight > 0 ? -spec.hoverHeight + 0.12 : 0.08;
  const tMat = new StandardMaterial(`etmat_${id}`, scene);
  tMat.diffuseColor = Color3.FromHexString('#ef4444');
  tMat.emissiveColor = Color3.FromHexString('#ef4444').scale(2.5);
  tMat.alpha = 0.82;
  tMat.disableLighting = true;
  telegraphRing.material = tMat;
  telegraphRing.parent = root;
  telegraphRing.setEnabled(false);

  // Crisp anime cel-ink outline
  applyRigCelOutline(root.getChildMeshes(), 0.042 / Math.max(0.9, scale * 0.72), '#05080f');
  root.scaling.setAll(scale);

  const maxHp = opts?.hp ?? spec.hp;

  return {
    id,
    kind,
    name: opts?.name ?? spec.displayName,
    lifecycleState: 'alive',
    deathTimer: 0,
    deathDuration: 0,
    deathAnimationFinished: false,
    lodTier: 'high',
    animAccum: 0,
    root,
    body,
    armL,
    armR,
    telegraphRing,
    auraMesh,
    position: new Vector3(pos.x, spec.hoverHeight, pos.z),
    velocity: Vector3.Zero(),
    yaw: 0,
    hp: maxHp,
    maxHp,
    poise: spec.poise,
    maxPoise: spec.poise,
    staggerTimer: 0,
    speed: spec.speed * Math.max(0.5, opts?.speedScale ?? 1),
    attackRange: spec.isBossTier ? (opts?.isGiant ? spec.attackRange * 1.15 : spec.attackRange) : spec.attackRange,
    preferredDist: spec.preferredDist,
    damage: Math.max(1, Math.round(spec.damage * Math.max(0.5, opts?.damageScale ?? 1))),
    radius: scale * 0.9,
    scale,
    isGiant: Boolean(opts?.isGiant),
    isBossTier: spec.isBossTier,
    hasFrontalShield: spec.hasFrontalShield,
    enraged: false,
    hoverHeight: spec.hoverHeight,
    strafeSign: id % 2 === 0 ? 1 : -1,
    strafeFactor: spec.strafeFactor,
    phase: 1,
    bossPattern: 'slam',
    vulnerableTimer: 0,
    attackCooldown: 0.75 + Math.random() * 0.65,
    windupTimer: 0,
    windupDuration: spec.windup * Math.max(0.5, opts?.windupScale ?? 1),
    attackMotionTimer: 0,
    shotTimer: 0,
    phaseTransitionTimer: 0,
    phaseRevealVulnerability: 0,
    baseCooldown: spec.cooldown,
    hurtTimer: 0,
    hitFlashMat: armorMat,
    glowMat,
    baseColor,
    baseGlowColor,
    scoreValue: spec.scoreValue,
  };
}

/** Disposes an enemy's unique materials (armor, glow, shield, telegraph) before disposing its mesh hierarchy. Strictly idempotent. */
export function disposeEnemy(enemy: EnemyEntity): void {
  if (enemy.lifecycleState === 'disposed') return;
  enemy.lifecycleState = 'disposed';
  enemy.glbRig?.dispose();
  enemy.glbRig = undefined;
  const uniqueMats = new Set<NonNullable<Mesh['material']>>();
  const meshes = enemy.root.getChildMeshes(false);
  for (const m of meshes) {
    if (m.material) {
      uniqueMats.add(m.material);
    }
  }
  enemy.root.dispose();
  uniqueMats.forEach((mat) => mat.dispose());
}
