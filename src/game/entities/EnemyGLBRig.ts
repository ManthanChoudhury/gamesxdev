import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader';
import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Node } from '@babylonjs/core/node';
import type { Scene } from '@babylonjs/core/scene';
import type { EnemyKind } from '../types';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';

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
 * Optional GLB presentation adapter. EnemyManager retains its procedural meshes as a
 * guaranteed fallback; a rig is attached only when a real model asset is supplied.
 * Assets should export named clips for idle/move/attack/reaction states.
 */
export class EnemyGLBRig {
  public readonly animationGroups: AnimationGroup[];
  public readonly importedMeshes: AbstractMesh[];
  private activeGroup: AnimationGroup | null = null;
  private disposed = false;

  private constructor(
    private readonly scene: Scene,
    private readonly parent: TransformNode,
    meshes: AbstractMesh[],
    nodes: Node[],
    groups: AnimationGroup[],
    private readonly aliases: Partial<Record<EnemyAnimationState, string[]>>
  ) {
    this.importedMeshes = meshes;
    this.animationGroups = groups;
    for (const node of nodes) {
      if (node !== parent && !node.parent) node.parent = parent;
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
      scene,
      parent,
      result.meshes,
      result.transformNodes,
      result.animationGroups,
      options.animationAliases ?? {}
    );
    const scale = Math.max(0.1, options.scale ?? 1);
    for (const mesh of rig.importedMeshes) {
      if (mesh.parent === parent) continue;
      if (!mesh.parent) mesh.parent = parent;
    }
    parent.scaling.scaleInPlace(scale);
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
    this.importedMeshes.forEach((mesh) => {
      if (!mesh.isDisposed()) mesh.dispose(false, false);
    });
  }
}

export function enemyModelPath(kind: EnemyKind): { rootUrl: string; fileName: string } {
  return { rootUrl: '/models/enemies/', fileName: `${kind}.glb` };
}
