import { PBRMetallicRoughnessMaterial } from '@babylonjs/core/Materials/PBR/pbrMetallicRoughnessMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';

export type EnemyKind = 'trooper' | 'blaster' | 'brute' | 'boss';

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  name: string;
  root: TransformNode;
  body: Mesh;
  armL: Mesh;
  armR: Mesh;
  telegraphRing: Mesh;
  position: Vector3;
  velocity: Vector3;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  attackRange: number;
  damage: number;
  radius: number;
  scale: number;
  isGiant: boolean;
  phase: number;
  attackCooldown: number;
  windupTimer: number;
  windupDuration: number;
  hurtTimer: number;
  hitFlashMat: PBRMetallicRoughnessMaterial;
  baseColor: Color3;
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

let nextEnemyId = 1;

export function createEnemy(
  scene: Scene,
  kind: EnemyKind,
  pos: Vector3,
  opts?: { hp?: number; scale?: number; name?: string; isGiant?: boolean }
): EnemyEntity {
  const id = nextEnemyId++;
  const scale = opts?.scale ?? (kind === 'brute' ? 1.45 : kind === 'boss' ? 2.3 : 1.0);
  const root = new TransformNode(`enemy_${kind}_${id}`, scene);
  root.position = pos.clone();

  const colorHex =
    kind === 'trooper'
      ? '#334155'
      : kind === 'blaster'
        ? '#1f2937'
        : kind === 'brute'
          ? '#271e24'
          : '#160d14';
  const glowHex =
    kind === 'trooper'
      ? '#ef4444'
      : kind === 'blaster'
        ? '#f97316'
        : kind === 'brute'
          ? '#dc2626'
          : '#fbbf24';

  const baseColor = Color3.FromHexString(colorHex);
  const armorMat = new PBRMetallicRoughnessMaterial(`emat_${id}`, scene);
  armorMat.baseColor = baseColor;
  armorMat.metallic = kind === 'boss' ? 0.78 : 0.45;
  armorMat.roughness = 0.36;

  const glowMat = new StandardMaterial(`eglow_${id}`, scene);
  const gc = Color3.FromHexString(glowHex);
  glowMat.diffuseColor = gc;
  glowMat.emissiveColor = gc.scale(2.1);

  // Body
  const body = MeshBuilder.CreateBox(`ebody_${id}`, { width: 1.05, height: 1.35, depth: 0.65 }, scene);
  body.position.y = 1.6;
  body.material = armorMat;
  body.parent = root;

  // Legs
  const legL = MeshBuilder.CreateBox(`elegL_${id}`, { width: 0.38, height: 1.0, depth: 0.42 }, scene);
  legL.position = new Vector3(-0.28, 0.5, 0);
  legL.material = armorMat;
  legL.parent = root;
  const legR = legL.clone(`elegR_${id}`);
  legR.position.x = 0.28;
  legR.parent = root;

  // Head & glowing alien visor/eyes
  const head = MeshBuilder.CreateBox(`ehead_${id}`, { width: 0.66, height: 0.58, depth: 0.64 }, scene);
  head.position.y = 2.6;
  head.material = armorMat;
  head.parent = root;
  const visor = MeshBuilder.CreateBox(`evisor_${id}`, { width: 0.54, height: 0.16, depth: 0.18 }, scene);
  visor.position = new Vector3(0, 2.64, 0.3);
  visor.material = glowMat;
  visor.parent = root;

  // Horns / crest for elites & bosses
  if (kind === 'brute' || kind === 'boss') {
    const hornL = MeshBuilder.CreateCylinder(`ehornL_${id}`, { height: 0.9, diameterTop: 0.05, diameterBottom: 0.24 }, scene);
    hornL.position = new Vector3(-0.42, 3.05, 0.05);
    hornL.rotation.z = 0.45;
    hornL.material = glowMat;
    hornL.parent = root;
    const hornR = hornL.clone(`ehornR_${id}`);
    hornR.position.x = 0.42;
    hornR.rotation.z = -0.45;
    hornR.parent = root;
  }

  // Boss shoulder spikes & core reactor
  if (kind === 'boss') {
    const core = MeshBuilder.CreateSphere(`ecore_${id}`, { diameter: 0.52 }, scene);
    core.position = new Vector3(0, 1.75, 0.36);
    core.material = glowMat;
    core.parent = root;
    const shL = MeshBuilder.CreateBox(`eshL_${id}`, { width: 0.72, height: 0.62, depth: 0.85 }, scene);
    shL.position = new Vector3(-0.88, 2.25, 0);
    shL.material = armorMat;
    shL.parent = root;
    const shR = shL.clone(`eshR_${id}`);
    shR.position.x = 0.88;
    shR.parent = root;
  }

  // Arms
  const armL = MeshBuilder.CreateBox(`earmL_${id}`, { width: 0.36, height: 1.15, depth: 0.38 }, scene);
  armL.position = new Vector3(-0.78, 1.55, 0.08);
  armL.material = armorMat;
  armL.parent = root;
  const armR = MeshBuilder.CreateBox(`earmR_${id}`, { width: 0.36, height: 1.15, depth: 0.38 }, scene);
  armR.position = new Vector3(0.78, 1.55, 0.08);
  armR.material = armorMat;
  armR.parent = root;

  // Weapon detail
  if (kind === 'blaster') {
    const gun = MeshBuilder.CreateCylinder(`egun_${id}`, { height: 0.9, diameter: 0.16 }, scene);
    gun.rotation.x = Math.PI / 2;
    gun.position = new Vector3(0, -0.35, 0.45);
    gun.material = glowMat;
    gun.parent = armR;
  } else if (kind === 'boss') {
    const glaive = MeshBuilder.CreateBox(`eglaive_${id}`, { width: 0.16, height: 0.25, depth: 2.9 }, scene);
    glaive.position = new Vector3(0, -0.45, 1.35);
    glaive.material = glowMat;
    glaive.parent = armR;
  }

  // Telegraph attack ring on ground
  const telegraphRing = MeshBuilder.CreateTorus(
    `etele_${id}`,
    { diameter: kind === 'boss' ? 4.4 : kind === 'brute' ? 3.2 : 2.1, thickness: 0.12, tessellation: 24 },
    scene
  );
  telegraphRing.position.y = 0.08;
  const tMat = new StandardMaterial(`etmat_${id}`, scene);
  tMat.diffuseColor = Color3.FromHexString('#ef4444');
  tMat.emissiveColor = Color3.FromHexString('#ef4444').scale(2.2);
  tMat.alpha = 0.72;
  telegraphRing.material = tMat;
  telegraphRing.parent = root;
  telegraphRing.setEnabled(false);

  root.scaling.setAll(scale);

  const defaults = {
    trooper: { hp: 75, speed: 5.4, range: 2.9, damage: 10, windup: 0.52, name: 'Shadow Trooper' },
    blaster: { hp: 62, speed: 4.5, range: 17, damage: 11, windup: 0.85, name: 'Void Blaster' },
    brute: { hp: 185, speed: 3.9, range: 3.9, damage: 20, windup: 0.88, name: 'Obsidian Brute' },
    boss: { hp: 900, speed: 4.8, range: 7.5, damage: 26, windup: 0.95, name: 'WARLORD KRAX' },
  }[kind];

  const maxHp = opts?.hp ?? defaults.hp;

  return {
    id,
    kind,
    name: opts?.name ?? defaults.name,
    root,
    body,
    armL,
    armR,
    telegraphRing,
    position: pos.clone(),
    velocity: Vector3.Zero(),
    yaw: 0,
    hp: maxHp,
    maxHp,
    speed: defaults.speed,
    attackRange: kind === 'boss' ? (opts?.isGiant ? 9.5 : 6.2) : defaults.range,
    damage: defaults.damage,
    radius: scale * 0.9,
    scale,
    isGiant: Boolean(opts?.isGiant),
    phase: 1,
    attackCooldown: 0.8 + Math.random() * 0.8,
    windupTimer: 0,
    windupDuration: defaults.windup,
    hurtTimer: 0,
    hitFlashMat: armorMat,
    baseColor,
  };
}
