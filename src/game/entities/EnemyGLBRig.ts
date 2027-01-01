import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader';
import { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Observer } from '@babylonjs/core/Misc/observable';
import type { Node } from '@babylonjs/core/node';
import type { Scene } from '@babylonjs/core/scene';
import type { EnemyKind } from '../types';
import {
  EnemyAssetManager,
  resolveEnemyModelPath,
  type ContainerLoader,
  type EnemyAssetStats,
} from './EnemyAssetManager';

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

export const ONE_SHOT_STATES: ReadonlySet<EnemyAnimationState> = new Set<EnemyAnimationState>([
  'attack',
  'shoot',
  'heavyAttack',
  'hit',
  'stagger',
  'dodge',
  'death',
]);

export const DEFAULT_TRANSITION_DURATIONS: Record<EnemyAnimationState, number> = {
  idle: 0.22,
  walk: 0.2,
  run: 0.16,
  attack: 0.1,
  shoot: 0.1,
  heavyAttack: 0.12,
  hit: 0.08,
  stagger: 0.12,
  block: 0.1,
  dodge: 0.08,
  death: 0.12,
};

const ANIMATION_ALIASES: Record<EnemyAnimationState, string[]> = {
  idle: ['idle', 'breathing', 'combat_idle'],
  walk: ['patrol', 'walk', 'walking', 'move'],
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
  priority?: number;
  epoch?: number;
  signal?: AbortSignal;
  isStale?: () => boolean;
  diagnostics?: boolean;
  animationAliases?: Partial<Record<EnemyAnimationState, string[]>>;
  loaderOverride?: ContainerLoader;
}

export interface EnemyRigDiagnostics {
  state: EnemyAnimationState | null;
  clipName: string | null;
  isPlaying: boolean;
  durationSec: number;
  isTransitioning: boolean;
  transitionProgress: number;
  deathLocked: boolean;
  blendWeight: number;
  missingClips: EnemyAnimationState[];
  disposed: boolean;
}

export interface PlayDeathResult {
  started: boolean;
  durationSec: number;
  usedClip: boolean;
}

export function getAnimationGroupDurationSec(group: AnimationGroup): number {
  const frames = Math.max(0, group.to - group.from);
  const fps = group.targetedAnimations[0]?.animation?.framePerSecond || 60;
  return frames > 0 ? frames / fps : 0;
}

let gltfLoaderPromise: Promise<unknown> | null = null;

async function ensureGltfLoader(): Promise<void> {
  if (!gltfLoaderPromise) {
    gltfLoaderPromise = import('@babylonjs/loaders/glTF');
  }
  await gltfLoaderPromise;
}

const defaultContainerLoader: ContainerLoader = async (rootUrl, fileName, scene) => {
  await ensureGltfLoader();
  return SceneLoader.LoadAssetContainerAsync(rootUrl, fileName, scene);
};

/**
 * Optional cached GLB presentation adapter with weighted cross-fading, safe one-shot
 * completion handling, non-interruptible death playback, and queued asset caching.
 * Procedural geometry remains visible until an imported rig finishes loading.
 */
export class EnemyGLBRig {
  public static readonly assetManager = new EnemyAssetManager(defaultContainerLoader, 2);
  private static diagnosticsEnabled = false;
  private static nextInstanceId = 1;

  public readonly animationGroups: AnimationGroup[];
  public readonly importedMeshes: AbstractMesh[];
  public readonly rigRoot: TransformNode;

  private activeGroup: AnimationGroup | null = null;
  private activeState: EnemyAnimationState | null = null;
  private activeSpeedRatio = 1;
  private activeIsOneShot = false;
  private activeDurationSec = 0;

  // Cross-fade state (zero per-frame allocations)
  private fadingGroup: AnimationGroup | null = null;
  private transitionElapsed = 0;
  private transitionDuration = 0;
  private activeWeight = 1;
  private fadingWeight = 0;

  // One-shot & death lifecycle state
  private returnState: EnemyAnimationState = 'idle';
  private oneShotRemaining = 0;
  private deathLocked = false;
  private deathCompleted = false;
  private deathCallback: (() => void) | null = null;
  private readonly endObservers = new Map<AnimationGroup, Observer<AnimationGroup>>();
  private readonly missingClips = new Set<EnemyAnimationState>();
  private readonly diagnosticsFlag: boolean;

  private disposed = false;
  private readonly aliases: Partial<Record<EnemyAnimationState, string[]>>;

  private constructor(
    parent: TransformNode,
    kind: EnemyKind,
    nodes: Node[],
    meshes: AbstractMesh[],
    groups: AnimationGroup[],
    scale: number,
    aliases: Partial<Record<EnemyAnimationState, string[]>>,
    diagnostics = false
  ) {
    this.aliases = aliases;
    this.importedMeshes = meshes;
    this.animationGroups = groups;
    this.diagnosticsFlag = diagnostics;
    this.rigRoot = new TransformNode(`enemy_glb_rig_${kind}`, parent.getScene());
    this.rigRoot.parent = parent;
    this.rigRoot.scaling.setAll(Math.max(0.1, scale));
    for (const node of nodes) {
      if (!node.parent) node.parent = this.rigRoot;
    }
  }

  public static setDiagnosticsEnabled(enabled: boolean): void {
    this.diagnosticsEnabled = enabled;
  }

  public static getAssetStats(scene: Scene): EnemyAssetStats {
    return this.assetManager.getStats(scene);
  }

  public static invalidateStaleLoads(scene: Scene, activeEpoch: number): number {
    return this.assetManager.invalidateStaleQueuedRequests(scene, activeEpoch);
  }

  public static preloadKinds(
    scene: Scene,
    kinds: EnemyKind[],
    epoch?: number,
    priority = 10
  ): void {
    const unique = new Set(kinds);
    for (const kind of unique) {
      const { rootUrl, fileName } = resolveEnemyModelPath(kind);
      // Fire-and-forget warm load; failures are safely swallowed and never cached as rejected.
      this.assetManager
        .getContainer(scene, rootUrl, fileName, { kind, priority, epoch })
        .catch(() => {});
    }
  }

  /**
   * Deterministic factory for NullEngine tests using synthetic AnimationGroups.
   */
  public static fromParts(
    parent: TransformNode,
    kind: EnemyKind,
    groups: AnimationGroup[],
    options?: {
      nodes?: Node[];
      meshes?: AbstractMesh[];
      scale?: number;
      animationAliases?: Partial<Record<EnemyAnimationState, string[]>>;
      diagnostics?: boolean;
    }
  ): EnemyGLBRig {
    const rig = new EnemyGLBRig(
      parent,
      kind,
      options?.nodes ?? [],
      options?.meshes ?? [],
      groups,
      options?.scale ?? 1,
      options?.animationAliases ?? {},
      options?.diagnostics ?? false
    );
    rig.play('idle');
    return rig;
  }

  static async load(
    scene: Scene,
    parent: TransformNode,
    kind: EnemyKind,
    options: EnemyGLBRigOptions
  ): Promise<EnemyGLBRig> {
    const container: AssetContainer = await this.assetManager.getContainer(
      scene,
      options.rootUrl,
      options.fileName,
      {
        kind,
        priority: options.priority ?? 50,
        epoch: options.epoch,
        signal: options.signal,
      },
      options.loaderOverride
    );

    if (scene.isDisposed || options.isStale?.()) {
      throw new Error(`Enemy rig load aborted because target for ${kind} is stale or disposed`);
    }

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
      options.animationAliases ?? {},
      options.diagnostics ?? false
    );
    rig.play('idle');
    return rig;
  }

  private resolveClip(state: EnemyAnimationState): AnimationGroup | null {
    const aliases = (this.aliases[state] ?? ANIMATION_ALIASES[state]).map((name) => name.toLowerCase());
    const found =
      this.animationGroups.find((group) =>
        aliases.some((alias) => group.name.toLowerCase().includes(alias))
      ) ?? null;
    if (!found) {
      if (!this.missingClips.has(state)) {
        this.missingClips.add(state);
        if (this.diagnosticsFlag || EnemyGLBRig.diagnosticsEnabled) {
          console.warn(`[EnemyGLBRig] Missing animation clip for state "${state}"`);
        }
      }
    }
    return found;
  }

  private detachEndObserver(group: AnimationGroup | null): void {
    if (!group) return;
    const obs = this.endObservers.get(group);
    if (obs) {
      group.onAnimationGroupEndObservable.remove(obs);
      this.endObservers.delete(group);
    }
  }

  private setGroupWeight(group: AnimationGroup | null, weight: number): void {
    if (!group) return;
    const clamped = Math.max(0, Math.min(1, weight));
    try {
      group.setWeightForAllAnimatables(clamped);
    } catch {
      // Synthetic groups in headless tests may have no targeted animatables.
    }
  }

  private finishDeath(): void {
    if (this.deathCompleted) return;
    this.deathCompleted = true;
    const cb = this.deathCallback;
    this.deathCallback = null;
    if (this.activeGroup) {
      this.detachEndObserver(this.activeGroup);
    }
    this.oneShotRemaining = 0;
    cb?.();
  }

  public setLocomotionFallback(state: 'idle' | 'walk' | 'run'): void {
    if (this.deathLocked || this.disposed) return;
    this.returnState = state;
  }

  play(state: EnemyAnimationState, loop?: boolean, speedRatio = 1): boolean {
    if (this.disposed) return false;
    // Death animation is strictly terminal and cannot be interrupted by any other state.
    if (this.deathLocked && state !== 'death') return false;
    if (this.deathLocked && state === 'death') return true;

    const isOneShot = ONE_SHOT_STATES.has(state);
    const shouldLoop = loop ?? !isOneShot;

    const next = this.resolveClip(state);
    if (!next) return false;

    // Avoid restarting an already-active clip every frame.
    if (this.activeGroup === next && this.activeState === state) {
      if (isOneShot || next.isPlaying) {
        return true;
      }
    }

    // Track desired locomotion fallback when a non-death one-shot interrupts movement.
    if (!isOneShot && (state === 'idle' || state === 'walk' || state === 'run')) {
      this.returnState = state;
    }

    // Cancel any existing third fading clip before rotating active -> fading.
    if (this.fadingGroup && this.fadingGroup !== next && this.fadingGroup !== this.activeGroup) {
      this.detachEndObserver(this.fadingGroup);
      this.fadingGroup.stop();
      this.fadingGroup = null;
    }

    const previous = this.activeGroup;
    if (previous) {
      this.detachEndObserver(previous);
    }

    const rawDuration = getAnimationGroupDurationSec(next);
    const effectiveSpeed = Math.max(0.1, speedRatio);
    const effectiveDuration = rawDuration > 0 ? rawDuration / effectiveSpeed : 0.45;
    const blendSec = previous && previous !== next ? DEFAULT_TRANSITION_DURATIONS[state] : 0;

    if (previous && previous !== next && blendSec > 0) {
      this.fadingGroup = previous;
      this.fadingWeight = this.activeWeight;
      this.activeWeight = 0;
      this.transitionElapsed = 0;
      this.transitionDuration = blendSec;
      this.setGroupWeight(this.fadingGroup, this.fadingWeight);
      this.setGroupWeight(next, 0);
    } else {
      if (previous && previous !== next) {
        previous.stop();
      }
      this.fadingGroup = null;
      this.fadingWeight = 0;
      this.activeWeight = 1;
      this.transitionElapsed = 0;
      this.transitionDuration = 0;
      this.setGroupWeight(next, 1);
    }

    next.start(shouldLoop, effectiveSpeed);

    this.activeGroup = next;
    this.activeState = state;
    this.activeSpeedRatio = effectiveSpeed;
    this.activeIsOneShot = !shouldLoop;
    this.activeDurationSec = effectiveDuration;
    this.oneShotRemaining = !shouldLoop ? effectiveDuration + 0.08 : 0;

    if (state === 'death') {
      this.deathLocked = true;
    }

    if (!shouldLoop) {
      const targetGroup = next;
      const targetState = state;
      const obs = targetGroup.onAnimationGroupEndObservable.addOnce(() => {
        this.endObservers.delete(targetGroup);
        if (this.disposed || this.activeGroup !== targetGroup) return;
        if (targetState === 'death') {
          this.finishDeath();
        } else {
          this.activeIsOneShot = false;
          this.oneShotRemaining = 0;
          this.play(this.returnState, true, 1);
        }
      });
      this.endObservers.set(targetGroup, obs);
    }

    return true;
  }

  /**
   * Starts the terminal death clip and guarantees `onComplete` runs exactly once,
   * either when the clip's end observable fires or when `fallbackTimeoutSec` expires.
   */
  public playDeath(onComplete?: () => void, fallbackTimeoutSec = 1.6): PlayDeathResult {
    if (this.disposed) {
      return { started: false, durationSec: 0, usedClip: false };
    }
    if (this.deathLocked) {
      if (onComplete && !this.deathCompleted) {
        const prev = this.deathCallback;
        this.deathCallback = () => {
          prev?.();
          onComplete();
        };
      }
      return {
        started: true,
        durationSec: Math.max(0.1, this.activeDurationSec || fallbackTimeoutSec),
        usedClip: this.activeGroup !== null,
      };
    }

    this.deathCallback = onComplete ?? null;
    const started = this.play('death', false, 1);
    if (!started) {
      this.deathLocked = true;
      this.activeState = 'death';
      this.activeIsOneShot = true;
      this.activeDurationSec = Math.max(0.1, fallbackTimeoutSec);
      this.oneShotRemaining = this.activeDurationSec;
      return { started: false, durationSec: this.activeDurationSec, usedClip: false };
    }

    const durationSec = Math.max(0.2, Math.min(fallbackTimeoutSec, this.activeDurationSec || fallbackTimeoutSec));
    this.oneShotRemaining = Math.max(durationSec + 0.1, this.oneShotRemaining);
    return { started: true, durationSec, usedClip: true };
  }

  /**
   * Advances cross-fade weights and fallback one-shot completion timers.
   * Call once per frame (or LOD-throttled interval for distant live enemies).
   */
  public update(dt: number): void {
    if (this.disposed || dt <= 0) return;

    if (this.fadingGroup && this.transitionDuration > 0) {
      this.transitionElapsed += dt;
      const t = Math.min(1, this.transitionElapsed / this.transitionDuration);
      this.activeWeight = t;
      this.fadingWeight = 1 - t;
      this.setGroupWeight(this.activeGroup, this.activeWeight);
      this.setGroupWeight(this.fadingGroup, this.fadingWeight);

      if (t >= 1) {
        const finished = this.fadingGroup;
        this.detachEndObserver(finished);
        finished.stop();
        this.fadingGroup = null;
        this.fadingWeight = 0;
        this.activeWeight = 1;
        this.setGroupWeight(this.activeGroup, 1);
      }
    }

    if (this.activeIsOneShot && this.oneShotRemaining > 0) {
      this.oneShotRemaining = Math.max(0, this.oneShotRemaining - dt);
      if (this.oneShotRemaining <= 0) {
        if (this.deathLocked) {
          this.finishDeath();
        } else {
          this.activeIsOneShot = false;
          this.play(this.returnState, true, 1);
        }
      }
    }
  }

  public isDeathLocked(): boolean {
    return this.deathLocked;
  }

  public isDeathCompleted(): boolean {
    return this.deathCompleted;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  /** Exposes the active imported clip for browser QA and animation diagnostics. */
  getActiveState(): EnemyAnimationState | null {
    return this.activeState;
  }

  /** Exposes the selected Babylon animation group for clip-level QA. */
  getActiveClipName(): string | null {
    return this.activeGroup?.name ?? null;
  }

  /** Returns unique imported skeleton bone names for weapon attachment diagnostics. */
  getSkeletonBoneNames(): string[] {
    const names = new Set<string>();
    for (const mesh of this.importedMeshes) {
      for (const bone of mesh.skeleton?.bones ?? []) names.add(bone.name);
    }
    return [...names];
  }

  /** Detailed diagnostic snapshot for QA assertions and debugging overlays. */
  public getDiagnostics(): EnemyRigDiagnostics {
    return {
      state: this.activeState,
      clipName: this.activeGroup?.name ?? null,
      isPlaying: Boolean(this.activeGroup?.isPlaying),
      durationSec: Math.round(this.activeDurationSec * 1000) / 1000,
      isTransitioning: this.fadingGroup !== null,
      transitionProgress:
        this.fadingGroup && this.transitionDuration > 0
          ? Math.min(1, Math.round((this.transitionElapsed / this.transitionDuration) * 1000) / 1000)
          : 1,
      deathLocked: this.deathLocked,
      blendWeight: Math.round(this.activeWeight * 1000) / 1000,
      missingClips: Array.from(this.missingClips),
      disposed: this.disposed,
    };
  }

  public getSpeedRatio(): number {
    return this.activeSpeedRatio;
  }

  stop(): void {
    if (this.deathLocked) return;
    if (this.fadingGroup) {
      this.detachEndObserver(this.fadingGroup);
      this.fadingGroup.stop();
      this.fadingGroup = null;
    }
    if (this.activeGroup) {
      this.detachEndObserver(this.activeGroup);
      this.activeGroup.stop();
    }
    this.activeGroup = null;
    this.activeState = null;
    this.activeIsOneShot = false;
    this.oneShotRemaining = 0;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.deathCallback = null;

    for (const [group, obs] of this.endObservers.entries()) {
      group.onAnimationGroupEndObservable.remove(obs);
    }
    this.endObservers.clear();

    if (this.fadingGroup) {
      this.fadingGroup.stop();
      this.fadingGroup = null;
    }
    if (this.activeGroup) {
      this.activeGroup.stop();
    }

    this.animationGroups.forEach((group) => group.dispose());
    const materials = new Set(
      this.importedMeshes
        .map((mesh) => mesh.material)
        .filter((material): material is NonNullable<typeof material> => material !== null)
    );
    // Cloned enemy materials share cached source textures, so dispose materials only.
    this.rigRoot.dispose(false, false);
    materials.forEach((material) => material.dispose(false, false));
    this.activeGroup = null;
    this.activeState = null;
    this.activeIsOneShot = false;
    this.oneShotRemaining = 0;
  }
}

export function enemyModelPath(kind: EnemyKind): { rootUrl: string; fileName: string } {
  return resolveEnemyModelPath(kind);
}
