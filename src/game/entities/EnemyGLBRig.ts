import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Node } from '@babylonjs/core/node';
import type { Scene } from '@babylonjs/core/scene';
import type { EnemyKind } from '../types';

export type EnemyAnimationState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'attack'
  | 'heavyAttack'
  | 'hit'
  | 'stagger'
  | 'block'
  | 'dodge'
  | 'death';

const ANIMATION_ALIASES: Record<EnemyAnimationState, string[]> = {
  idle: ['idle', 'breathing', 'combat_idle'],
  walk: ['walk', 'walking', 'move'],
  run: ['run', 'running', 'sprint'],
  attack: ['attack', 'light_attack', 'melee'],
  heavyAttack: ['heavy_attack', 'power_attack', 'slam'],
  hit: ['hit', 'hit_reaction', 'flinch'],
  stagger: ['stagger', 'stunned', 'guard_break'],
  block: ['block', 'guard', 'shield'],
  dodge: ['dodge', 'evade', 'roll'],
  death: ['death', 'die', 'defeated'],
};

export interface EnemyGLBRigOptions {
  rootUrl: string;
  fileName: string;
  scale?: number;
  animationAliases?: Partial<Record<EnemyAnimationState, string[]>>;
}

/**
 * Optional GLB presentation adapter. Procedural EnemyManager geometry remains visible
 * until a real asset loads successfully. The imported hierarchy is isolated under a
 * dedicated child root so scaling/disposal never mutates the enemy gameplay transform.
 */
export class EnemyGLBRig {
  public readonly animationGroups: AnimationGroup[];
  public readonly importedMeshes: AbstractMesh[];
  public readonly rigRoot: TransformNode;
  private activeGroup: AnimationGroup | null = null;
  private disposed = false;
  private readonly aliases: Partial<Record<EnemyAnimationState, string[]>>;

  private constructor(
    parent: TransformNode,
    kind: EnemyKind,
    meshes: AbstractMesh[],
    nodes: Node[],
    groups: AnimationGroup[],
    scale: number,
    aliases: Partial<Record<EnemyAnimationState, string[]>>
  ) {
    this.aliases = aliases;
    this.importedMeshes = meshes;
    this.animationGroups = groups;
    this.rigRoot = new TransformNode(`enemy_glb_rig_${kind}`, parent.getScene());
    this.rigRoot.parent = parent;
    this.rigRoot.scaling.setAll(Math.max(0.1, scale));

    // ImportMeshAsync can return either Mesh or TransformNode roots. Attach only
    // unparented roots; preserve the internal armature and mesh hierarchy.
    for (const node of nodes) {
      if (!node.parent) node.parent = this.rigRoot;
    }
    for (const mesh of meshes) {
      if (!mesh.parent) mesh.parent = this.rigRoot;
    }
  }

  static async load(
    scene: Scene,
    parent: TransformNode,
    kind: EnemyKind,
    options: EnemyGLBRigOptions
  ): Promise<EnemyGLBRig> {
    // Register the glTF loader lazily so the base game does not pay its cost unless a rig is used.
    await import('@babylonjs/loaders/glTF');
    const result = await SceneLoader.ImportMeshAsync(null, options.rootUrl, options.fileName, scene);
    const rig = new EnemyGLBRig(
      parent,
      kind,
      result.meshes,
      result.transformNodes,
      result.animationGroups,
      options.scale ?? 1,
      options.animationAliases ?? {}
    );
    rig.play('idle');
    return rig;
  }

  play(state: EnemyAnimationState, loop = true, speedRatio = 1): boolean {
    if (this.disposed) return false;
    const aliases = (this.aliases[state] ?? ANIMATION_ALIASES[state]).map((name) => name.toLowerCase());
    const next = this.animationGroups.find((group) => aliases.some((alias) => group.name.toLowerCase().includes(alias)));
    if (!next) return false;
    if (this.activeGroup === next && next.isPlaying) return true;
    this.activeGroup?.stop();
    next.start(loop, speedRatio);
    this.activeGroup = next;
    return true;
  }

  stop(): void {
    this.activeGroup?.stop();
    this.activeGroup = null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.animationGroups.forEach((group) => group.dispose());
    this.rigRoot.dispose(false, true);
  }
}

export function enemyModelPath(kind: EnemyKind): { rootUrl: string; fileName: string } {
  return { rootUrl: '/models/enemies/', fileName: `${kind}.glb` };
}
