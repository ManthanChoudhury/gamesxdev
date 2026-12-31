import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader';
import { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Node } from '@babylonjs/core/node';
import type { Scene } from '@babylonjs/core/scene';
import type { EnemyKind } from '../types';

export type EnemyAnimationState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'attack'
  | 'shoot'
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
  shoot: ['shoot', 'ranged_attack', 'fire', 'cast'],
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
 * Optional cached GLB presentation adapter. Procedural geometry remains visible until
 * an imported rig succeeds. Source AssetContainers are cached per scene; each enemy
 * receives cloned nodes, skeletons, materials and AnimationGroups.
 */
export class EnemyGLBRig {
  private static readonly assetContainers = new WeakMap<Scene, Map<string, Promise<AssetContainer>>>();
  private static nextInstanceId = 1;

  public readonly animationGroups: AnimationGroup[];
  public readonly importedMeshes: AbstractMesh[];
  public readonly rigRoot: TransformNode;
  private activeGroup: AnimationGroup | null = null;
  private activeState: EnemyAnimationState | null = null;
  private disposed = false;
  private readonly aliases: Partial<Record<EnemyAnimationState, string[]>>;

  private constructor(
    parent: TransformNode,
    kind: EnemyKind,
    nodes: Node[],
    meshes: AbstractMesh[],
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
    for (const node of nodes) {
      if (!node.parent) node.parent = this.rigRoot;
    }
  }

  private static getContainer(scene: Scene, rootUrl: string, fileName: string): Promise<AssetContainer> {
    let sceneCache = this.assetContainers.get(scene);
    if (!sceneCache) {
      sceneCache = new Map<string, Promise<AssetContainer>>();
      this.assetContainers.set(scene, sceneCache);
    }

    const key = `${rootUrl.replace(/\/$/, '')}/${fileName}`;
    let promise = sceneCache.get(key);
    if (!promise) {
      promise = SceneLoader.LoadAssetContainerAsync(rootUrl, fileName, scene).then((container) => {
        scene.onDisposeObservable.addOnce(() => {
          container.dispose();
          sceneCache?.delete(key);
        });
        return container;
      });
      sceneCache.set(key, promise);
    }
    return promise;
  }

  static async load(
    scene: Scene,
    parent: TransformNode,
    kind: EnemyKind,
    options: EnemyGLBRigOptions
  ): Promise<EnemyGLBRig> {
    // Register the glTF loader lazily; the default game does not need enemy GLB code
    // when the manifest has no generated assets.
    await import('@babylonjs/loaders/glTF');
    const container = await this.getContainer(scene, options.rootUrl, options.fileName);
    const instanceId = this.nextInstanceId++;
    const entries = container.instantiateModelsToScene(
      (name) => `${name}_${kind}_${instanceId}`,
      true
    );
    const meshes = entries.rootNodes.flatMap((rootNode) => [
      ...(rootNode instanceof AbstractMesh ? [rootNode] : []),
      ...rootNode.getChildMeshes(false),
    ]);
    const rig = new EnemyGLBRig(
      parent,
      kind,
      entries.rootNodes,
      meshes,
      entries.animationGroups,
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
    if (this.activeGroup === next && this.activeState === state) {
      if (next.isPlaying || !loop) return true;
    }
    this.activeGroup?.stop();
    next.start(loop, speedRatio);
    this.activeGroup = next;
    this.activeState = state;
    return true;
  }

  /** Exposes the active imported clip for browser QA and animation diagnostics. */
  getActiveState(): EnemyAnimationState | null {
    return this.activeState;
  }

  stop(): void {
    this.activeGroup?.stop();
    this.activeGroup = null;
    this.activeState = null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.animationGroups.forEach((group) => group.dispose());
    const materials = new Set(this.importedMeshes.map((mesh) => mesh.material).filter((material): material is NonNullable<typeof material> => material !== null));
    // Cloned enemy materials share cached source textures, so dispose materials only.
    this.rigRoot.dispose(false, false);
    materials.forEach((material) => material.dispose(false, false));
    this.activeGroup = null;
    this.activeState = null;
  }
}

export function enemyModelPath(kind: EnemyKind): { rootUrl: string; fileName: string } {
  return { rootUrl: '/models/enemies/', fileName: `${kind}.glb` };
}
