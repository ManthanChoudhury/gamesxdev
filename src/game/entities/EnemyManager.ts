import { PBRMetallicRoughnessMaterial } from '@babylonjs/core/Materials/PBR/pbrMetallicRoughnessMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import { applyRigCelOutline } from '../vfx/AnimeStyle';

export type EnemyKind = 'trooper' | 'blaster' | 'assassin' | 'brute' | 'elite' | 'boss';

export type BossPattern = 'slam' | 'barrage' | 'beam';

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
  poise: number;
  maxPoise: number;
  staggerTimer: number;
  speed: number;
  attackRange: number;
  damage: number;
  radius: number;
  scale: number;
  isGiant: boolean;
  phase: number;
  bossPattern: BossPattern;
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
  const scale =
    opts?.scale ??
    (kind === 'brute' ? 1.48 : kind === 'elite' ? 1.32 : kind === 'boss' ? 2.38 : kind === 'assassin' ? 0.96 : 1.0);
  const root = new TransformNode(`enemy_${kind}_${id}`, scene);
  root.position = pos.clone();

  const colorHex =
    kind === 'trooper'
      ? '#334155'
      : kind === 'blaster'
        ? '#1f2937'
        : kind === 'assassin'
          ? '#1e1b2e'
          : kind === 'brute'
            ? '#2a1c22'
            : kind === 'elite'
              ? '#1e293b'
              : '#160d14';
  const glowHex =
    kind === 'trooper'
      ? '#ef4444'
      : kind === 'blaster'
        ? '#f97316'
        : kind === 'assassin'
          ? '#f43f5e'
          : kind === 'brute'
            ? '#dc2626'
            : kind === 'elite'
              ? '#38bdf8'
              : '#fbbf24';

  const baseColor = Color3.FromHexString(colorHex);
  const armorMat = new PBRMetallicRoughnessMaterial(`emat_${id}`, scene);
  armorMat.baseColor = baseColor;
  armorMat.metallic = kind === 'boss' || kind === 'elite' ? 0.8 : 0.48;
  armorMat.roughness = 0.34;

  const glowMat = new StandardMaterial(`eglow_${id}`, scene);
  const gc = Color3.FromHexString(glowHex);
  glowMat.diffuseColor = gc;
  glowMat.emissiveColor = gc.scale(2.2);
  glowMat.disableLighting = true;

  // Body (broader for brutes/elites/bosses, sleeker for assassins)
  const bodyW = kind === 'brute' ? 1.28 : kind === 'assassin' ? 0.88 : kind === 'boss' ? 1.35 : 1.05;
  const body = MeshBuilder.CreateBox(`ebody_${id}`, { width: bodyW, height: 1.35, depth: 0.66 }, scene);
  body.position.y = 1.6;
  body.material = armorMat;
  body.parent = root;

  // Legs
  const legL = MeshBuilder.CreateBox(`elegL_${id}`, { width: 0.38, height: 1.0, depth: 0.42 }, scene);
  legL.position = new Vector3(-bodyW * 0.27, 0.5, 0);
  legL.material = armorMat;
  legL.parent = root;
  const legR = legL.clone(`elegR_${id}`);
  legR.position.x = bodyW * 0.27;
  legR.parent = root;

  // Head & glowing anime visor
  const head = MeshBuilder.CreateBox(`ehead_${id}`, { width: 0.66, height: 0.58, depth: 0.64 }, scene);
  head.position.y = 2.6;
  head.material = armorMat;
  head.parent = root;
  const visor = MeshBuilder.CreateBox(`evisor_${id}`, { width: 0.56, height: 0.16, depth: 0.2 }, scene);
  visor.position = new Vector3(0, 2.64, 0.3);
  visor.material = glowMat;
  visor.parent = root;

  // Horns / crest for brutes, elites & bosses
  if (kind === 'brute' || kind === 'elite' || kind === 'boss') {
    const hornL = MeshBuilder.CreateCylinder(`ehornL_${id}`, { height: 0.96, diameterTop: 0.05, diameterBottom: 0.25 }, scene);
    hornL.position = new Vector3(-0.44, 3.08, 0.06);
    hornL.rotation.z = 0.48;
    hornL.material = glowMat;
    hornL.parent = root;
    const hornR = hornL.clone(`ehornR_${id}`);
    hornR.position.x = 0.44;
    hornR.rotation.z = -0.48;
    hornR.parent = root;
  }

  // Boss shoulder armor, back spines & glowing core reactor
  if (kind === 'boss') {
    const core = MeshBuilder.CreateSphere(`ecore_${id}`, { diameter: 0.58 }, scene);
    core.position = new Vector3(0, 1.75, 0.38);
    core.material = glowMat;
    core.parent = root;
    const shL = MeshBuilder.CreateBox(`eshL_${id}`, { width: 0.85, height: 0.72, depth: 0.95 }, scene);
    shL.position = new Vector3(-1.02, 2.28, 0);
    shL.material = armorMat;
    shL.parent = root;
    const shR = shL.clone(`eshR_${id}`);
    shR.position.x = 1.02;
    shR.parent = root;
    const crown = MeshBuilder.CreateTorus(`ecrown_${id}`, { diameter: 0.95, thickness: 0.1, tessellation: 18 }, scene);
    crown.position = new Vector3(0, 3.25, -0.1);
    crown.rotation.x = Math.PI / 2 - 0.2;
    crown.material = glowMat;
    crown.parent = root;
  }

  // Arms
  const armL = MeshBuilder.CreateBox(`earmL_${id}`, { width: 0.36, height: 1.15, depth: 0.38 }, scene);
  armL.position = new Vector3(-bodyW * 0.74, 1.55, 0.08);
  armL.material = armorMat;
  armL.parent = root;
  const armR = MeshBuilder.CreateBox(`earmR_${id}`, { width: 0.36, height: 1.15, depth: 0.38 }, scene);
  armR.position = new Vector3(bodyW * 0.74, 1.55, 0.08);
  armR.material = armorMat;
  armR.parent = root;

  // Distinct Archetype Weapons
  if (kind === 'blaster') {
    const gun = MeshBuilder.CreateCylinder(`egun_${id}`, { height: 0.95, diameter: 0.17 }, scene);
    gun.rotation.x = Math.PI / 2;
    gun.position = new Vector3(0, -0.35, 0.45);
    gun.material = glowMat;
    gun.parent = armR;
  } else if (kind === 'assassin') {
    const bladeR = MeshBuilder.CreateBox(`ebladeR_${id}`, { width: 0.08, height: 0.05, depth: 1.25 }, scene);
    bladeR.position = new Vector3(0, -0.45, 0.65);
    bladeR.material = glowMat;
    bladeR.parent = armR;
    const bladeL = bladeR.clone(`ebladeL_${id}`);
    bladeL.parent = armL;
  } else if (kind === 'elite') {
    const shield = MeshBuilder.CreateCylinder(`eshield_${id}`, { height: 0.14, diameter: 1.25, tessellation: 6 }, scene);
    shield.rotation.z = Math.PI / 2;
    shield.position = new Vector3(-0.32, -0.1, 0.35);
    shield.material = glowMat;
    shield.parent = armL;
    const sword = MeshBuilder.CreateBox(`esword_${id}`, { width: 0.12, height: 0.06, depth: 1.8 }, scene);
    sword.position = new Vector3(0, -0.4, 0.95);
    sword.material = glowMat;
    sword.parent = armR;
  } else if (kind === 'boss') {
    const glaive = MeshBuilder.CreateBox(`eglaive_${id}`, { width: 0.18, height: 0.28, depth: 3.3 }, scene);
    glaive.position = new Vector3(0, -0.45, 1.5);
    glaive.material = glowMat;
    glaive.parent = armR;
  }

  // Telegraph attack ring on ground
  const telegraphRing = MeshBuilder.CreateTorus(
    `etele_${id}`,
    { diameter: kind === 'boss' ? 4.8 : kind === 'brute' ? 3.3 : 2.2, thickness: 0.14, tessellation: 24 },
    scene
  );
  telegraphRing.position.y = 0.08;
  const tMat = new StandardMaterial(`etmat_${id}`, scene);
  tMat.diffuseColor = Color3.FromHexString('#ef4444');
  tMat.emissiveColor = Color3.FromHexString('#ef4444').scale(2.5);
  tMat.alpha = 0.78;
  tMat.disableLighting = true;
  telegraphRing.material = tMat;
  telegraphRing.parent = root;
  telegraphRing.setEnabled(false);

  // Anime cel-ink outline!
  applyRigCelOutline(root.getChildMeshes(), 0.045 / Math.max(0.9, scale * 0.7), '#05080f');

  root.scaling.setAll(scale);

  const defaults = {
    trooper: { hp: 75, poise: 40, speed: 5.5, range: 2.9, damage: 10, windup: 0.52, name: 'Shadow Trooper' },
    blaster: { hp: 62, poise: 30, speed: 4.5, range: 17, damage: 11, windup: 0.85, name: 'Void Blaster' },
    assassin: { hp: 68, poise: 35, speed: 8.4, range: 2.9, damage: 13, windup: 0.36, name: 'Shadow Assassin' },
    brute: { hp: 190, poise: 95, speed: 3.9, range: 3.9, damage: 20, windup: 0.88, name: 'Obsidian Brute' },
    elite: { hp: 230, poise: 120, speed: 5.2, range: 4.2, damage: 22, windup: 0.72, name: 'Legion Elite' },
    boss: { hp: 980, poise: 220, speed: 4.9, range: 8.2, damage: 26, windup: 0.92, name: 'WARLORD KRAX' },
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
    poise: defaults.poise,
    maxPoise: defaults.poise,
    staggerTimer: 0,
    speed: defaults.speed,
    attackRange: kind === 'boss' ? (opts?.isGiant ? 9.5 : 6.2) : defaults.range,
    damage: defaults.damage,
    radius: scale * 0.9,
    scale,
    isGiant: Boolean(opts?.isGiant),
    phase: 1,
    bossPattern: 'slam',
    attackCooldown: 0.8 + Math.random() * 0.8,
    windupTimer: 0,
    windupDuration: defaults.windup,
    hurtTimer: 0,
    hitFlashMat: armorMat,
    baseColor,
  };
}

/** Disposes an enemy's unique materials (armor, glow, telegraph) before disposing its mesh hierarchy. */
export function disposeEnemy(enemy: EnemyEntity): void {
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
