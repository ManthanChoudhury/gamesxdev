import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Node } from '@babylonjs/core/node';
import type { Scene } from '@babylonjs/core/scene';
import type { Skeleton } from '@babylonjs/core/Bones/skeleton';
import '@babylonjs/loaders/glTF';
import type { TransformationTier } from '../types';
import { applyCelOutline, type GraphicsQuality } from '../vfx/AnimeStyle';
import type { RangerAnimState } from './RangerMesh';

// Scene-scoped container cache prevents cross-scene reuse bugs and disposes cleanly on scene teardown.
const sceneContainerCaches = new WeakMap<Scene, Map<string, Promise<AssetContainer>>>();

function getSceneCache(scene: Scene): Map<string, Promise<AssetContainer>> {
  let cache = sceneContainerCaches.get(scene);
  if (!cache) {
    cache = new Map<string, Promise<AssetContainer>>();
    sceneContainerCaches.set(scene, cache);
    scene.onDisposeObservable.addOnce(() => {
      const entries = Array.from(cache!.values());
      cache!.clear();
      sceneContainerCaches.delete(scene);
      for (const promise of entries) {
        promise
          .then((container) => {
            container.dispose();
          })
          .catch(() => {
            // Already failed; nothing to dispose.
          });
      }
    });
  }
  return cache;
}

function loadContainerCached(url: string, scene: Scene, maxRetries = 1): Promise<AssetContainer> {
  const cache = getSceneCache(scene);
  const existing = cache.get(url);
  if (existing) return existing;

  const attemptLoad = (remaining: number): Promise<AssetContainer> => {
    if (scene.isDisposed) {
      return Promise.reject(new Error('Scene disposed before GLB load started'));
    }
    return LoadAssetContainerAsync(url, scene).catch((err) => {
      if (remaining > 0 && !scene.isDisposed) {
        return new Promise<AssetContainer>((resolve, reject) => {
          setTimeout(() => {
            if (scene.isDisposed) {
              reject(err);
              return;
            }
            attemptLoad(remaining - 1).then(resolve, reject);
          }, 220);
        });
      }
      throw err;
    });
  };

  const promise = attemptLoad(maxRetries).catch((err) => {
    if (cache.get(url) === promise) {
      cache.delete(url);
    }
    throw err;
  });

  cache.set(url, promise);
  return promise;
}

interface ClipSpec {
  loop: boolean;
  priority: number;
  fadeIn: number;
  defaultSpeed: number;
}

const CLIP_SPECS: Record<string, ClipSpec> = {
  Idle: { loop: true, priority: 0, fadeIn: 0.2, defaultSpeed: 1.0 },
  Walk: { loop: true, priority: 10, fadeIn: 0.16, defaultSpeed: 1.0 },
  Run: { loop: true, priority: 12, fadeIn: 0.14, defaultSpeed: 1.08 },
  Sprint: { loop: true, priority: 14, fadeIn: 0.12, defaultSpeed: 1.18 },
  Jump: { loop: false, priority: 20, fadeIn: 0.1, defaultSpeed: 1.05 },
  Fall: { loop: true, priority: 22, fadeIn: 0.14, defaultSpeed: 1.0 },
  Landing: { loop: false, priority: 28, fadeIn: 0.08, defaultSpeed: 1.35 },
  LightAttack1: { loop: false, priority: 45, fadeIn: 0.07, defaultSpeed: 1.32 },
  LightAttack2: { loop: false, priority: 46, fadeIn: 0.07, defaultSpeed: 1.35 },
  LightAttack3: { loop: false, priority: 48, fadeIn: 0.07, defaultSpeed: 1.28 },
  HeavyAttack: { loop: false, priority: 50, fadeIn: 0.08, defaultSpeed: 1.18 },
  Dodge: { loop: false, priority: 55, fadeIn: 0.06, defaultSpeed: 1.45 },
  HitReaction: { loop: false, priority: 60, fadeIn: 0.06, defaultSpeed: 1.2 },
  Knockback: { loop: false, priority: 65, fadeIn: 0.06, defaultSpeed: 1.15 },
  SpecialAttack: { loop: false, priority: 70, fadeIn: 0.08, defaultSpeed: 1.15 },
  UltimateAttack: { loop: false, priority: 80, fadeIn: 0.08, defaultSpeed: 1.08 },
  SwordFinisher: { loop: false, priority: 82, fadeIn: 0.07, defaultSpeed: 1.12 },
  Transformation: { loop: false, priority: 90, fadeIn: 0.1, defaultSpeed: 1.05 },
  Victory: { loop: true, priority: 100, fadeIn: 0.22, defaultSpeed: 0.92 },
  Defeat: { loop: false, priority: 100, fadeIn: 0.18, defaultSpeed: 1.0 },
};

const TIER_SCALES: Record<TransformationTier, number> = {
  0: 1.42,
  1: 1.46,
  2: 1.52,
  3: 1.6,
};

function easeOutBack(x: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const t = Math.max(0, Math.min(1, x));
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - t, 3);
}

function smoothWindow(p: number, start: number, end: number): number {
  if (p <= start) return 0;
  if (p >= end) return 1;
  return (p - start) / (end - start);
}

interface ActiveBlendEntry {
  group: AnimationGroup;
  name: string;
  weight: number;
  fadeSpeed: number;
}

export class RedRangerGlbRig {
  public readonly root: TransformNode;
  public readonly isGlbRig = true;

  private containerRoot: TransformNode | null = null;
  private weaponSocket: TransformNode | null = null;
  private swordGlowMesh: Mesh | null = null;
  private swordGlowMat: StandardMaterial | null = null;
  private swordGlowAlpha = 0;

  private instantiatedNodes: Node[] = [];
  private instantiatedSkeletons: Skeleton[] = [];
  private shadowCasters: AbstractMesh[] = [];
  private clonedMaterials: PBRMaterial[] = [];
  private coreMats: PBRMaterial[] = [];
  private coreBaseEmissive: Color3[] = [];
  private visorMats: PBRMaterial[] = [];
  private visorBaseEmissive: Color3[] = [];

  private animGroups = new Map<string, AnimationGroup>();
  private activeBlends: ActiveBlendEntry[] = [];
  private currentClip = '';
  private currentPriority = -1;
  private currentClipTime = 0;
  private currentClipDuration = 0.5;
  private currentClipLoops = true;

  private currentTier: TransformationTier = 1;
  private prevTier: TransformationTier = 1;
  private displayScale = TIER_SCALES[1];
  private targetScale = TIER_SCALES[1];
  private hangPreviewMorphTimer = 0;
  private hangPreviewMorphDuration = 0.65;
  private wasMorphing = false;
  private lastGrounded = true;
  private landingTimer = 0;

  private shieldBubble: Mesh;
  private auraRing: Mesh;
  private loaded = false;
  private disposed = false;

  // Named transformation part buckets
  private civParts: AbstractMesh[] = [];
  private bodyArmorParts: AbstractMesh[] = [];
  private coreParts: AbstractMesh[] = [];
  private helmetParts: AbstractMesh[] = [];
  private visorParts: AbstractMesh[] = [];
  private weaponParts: AbstractMesh[] = [];
  private superParts: AbstractMesh[] = [];
  private ultimateParts: AbstractMesh[] = [];
  private scarfs: AbstractMesh[] = [];
  private undersuitParts: AbstractMesh[] = [];

  // Reusable scratch vector/color to avoid per-frame allocations
  private readonly _tmpColor = new Color3();

  constructor(
    scene: Scene,
    quality: GraphicsQuality,
    onLoaded?: () => void,
    onError?: (err: unknown) => void,
    urlOverride?: string
  ) {
    this.root = new TransformNode('rr_glb_root', scene);

    // Shield bubble & aura ring live on root so they match procedural RangerRig API
    this.auraRing = MeshBuilder.CreateTorus('rr_glb_aura', { diameter: 2.0, thickness: 0.075, tessellation: 32 }, scene);
    this.auraRing.position.y = 0.06;
    const auraMat = new StandardMaterial('rr_glb_aura_mat', scene);
    auraMat.diffuseColor = Color3.FromHexString('#ff5522');
    auraMat.emissiveColor = Color3.FromHexString('#ff5522').scale(2.4);
    auraMat.disableLighting = true;
    this.auraRing.material = auraMat;
    this.auraRing.parent = this.root;
    this.auraRing.setEnabled(false);

    this.shieldBubble = MeshBuilder.CreateSphere('rr_glb_shield', { diameter: 3.1, segments: 16 }, scene);
    this.shieldBubble.position.y = 1.25;
    const sMat = new StandardMaterial('rr_glb_shield_mat', scene);
    sMat.diffuseColor = Color3.FromHexString('#ff5522');
    sMat.emissiveColor = Color3.FromHexString('#ff5522').scale(1.1);
    sMat.alpha = 0.25;
    this.shieldBubble.material = sMat;
    this.shieldBubble.parent = this.root;
    this.shieldBubble.setEnabled(false);

    const url = urlOverride ?? (quality === 'performance' ? '/models/red_ranger_lod1.glb' : '/models/red_ranger.glb');

    loadContainerCached(url, scene, 1)
      .then((container) => {
        if (this.disposed || scene.isDisposed) return;

        const entries = container.instantiateModelsToScene((name) => `rr_${name}`, false);
        this.instantiatedNodes = entries.rootNodes;
        this.instantiatedSkeletons = entries.skeletons;

        const pivot = new TransformNode('rr_glb_model', scene);
        pivot.parent = this.root;
        pivot.scaling.setAll(TIER_SCALES[this.currentTier]);
        this.containerRoot = pivot;

        entries.rootNodes.forEach((rn) => {
          rn.parent = pivot;
        });

        // Clone only energy-pulsing materials per rig so morph glow never mutates shared cached materials.
        const coreCloneMap = new Map<string, PBRMaterial>();
        const visorCloneMap = new Map<string, PBRMaterial>();
        const clonePulseMat = (
          m: AbstractMesh,
          cache: Map<string, PBRMaterial>,
          targetArr: PBRMaterial[],
          baseArr: Color3[]
        ) => {
          const orig = m.material;
          if (!(orig instanceof PBRMaterial)) return;
          let cloned = cache.get(orig.name);
          if (!cloned) {
            cloned = orig.clone(`${orig.name}_rr_inst_${Math.random().toString(36).slice(2, 6)}`);
            cache.set(orig.name, cloned);
            this.clonedMaterials.push(cloned);
            targetArr.push(cloned);
            baseArr.push(cloned.emissiveColor.clone());
          }
          m.material = cloned;
        };

        // Categorize sculpted armor meshes & apply quality-aware differentiated anime outlines
        const allMeshes = pivot.getChildMeshes(false);
        const allowOutline = quality === 'high';
        for (const m of allMeshes) {
          const n = m.name.replace(/^rr_/, '');
          if (m.getTotalVertices() === 0 || n === 'RR_Armature' || n === '__root__') {
            m.setEnabled(true);
            continue;
          }
          const isUndersuit = n.startsWith('u_') || n.includes('Undersuit');

          if (n.includes('CivHead') || n.includes('CivHair')) {
            this.civParts.push(m);
            this.shadowCasters.push(m);
            if (allowOutline) applyCelOutline(m, 0.01, '#0c080a');
          } else if (n.includes('HelmetCrest') || n.includes('Helmet') || n.includes('hm_base') || n.includes('Faceplate')) {
            this.helmetParts.push(m);
            this.shadowCasters.push(m);
            if (allowOutline) applyCelOutline(m, 0.012, '#080b12');
          } else if (n.includes('Visor')) {
            this.visorParts.push(m);
            clonePulseMat(m, visorCloneMap, this.visorMats, this.visorBaseEmissive);
          } else if (n.includes('Sword')) {
            this.weaponParts.push(m);
            this.shadowCasters.push(m);
            if (allowOutline) applyCelOutline(m, 0.009, '#1a0905');
          } else if (n.includes('SuperArmor')) {
            this.superParts.push(m);
            this.shadowCasters.push(m);
          } else if (n.includes('UltimateWings') || n.includes('UltimateHalo')) {
            this.ultimateParts.push(m);
          } else if (n.includes('Scarf')) {
            this.scarfs.push(m);
            this.shadowCasters.push(m);
            if (allowOutline) applyCelOutline(m, 0.01, '#140a0a');
          } else if (n.includes('EnergyCore')) {
            this.coreParts.push(m);
            clonePulseMat(m, coreCloneMap, this.coreMats, this.coreBaseEmissive);
          } else if (isUndersuit) {
            this.undersuitParts.push(m);
            this.shadowCasters.push(m);
            m.setEnabled(true);
          } else {
            this.bodyArmorParts.push(m);
            this.shadowCasters.push(m);
            if (allowOutline && (n.includes('Chest') || n.includes('Pauldron') || n.includes('Greave') || n.includes('Boot'))) {
              applyCelOutline(m, 0.012, '#080b12');
            }
          }
        }

        // Attach a WeaponSocket and synchronized Ignis Energy Blade aura trail onto the Hand_R bone node
        const allNodes = pivot.getDescendants(false);
        const handNode = allNodes.find((nd) => nd.name.replace(/^rr_/, '') === 'Hand_R');
        if (handNode) {
          const socket = new TransformNode('rr_weapon_socket', scene);
          socket.parent = handNode;
          socket.position.set(0, 0.06, 0.56);
          this.weaponSocket = socket;

          // Lightweight sword energy streak mesh synchronized strictly to active swing windows
          const glow = MeshBuilder.CreateBox('rr_sword_glow_trail', { width: 0.14, height: 0.03, depth: 1.05 }, scene);
          glow.position.set(0, 0, -0.15);
          glow.parent = socket;
          const gMat = new StandardMaterial('rr_sword_glow_mat', scene);
          gMat.diffuseColor = Color3.FromHexString('#ff7a18');
          gMat.emissiveColor = Color3.FromHexString('#ffaa33').scale(2.6);
          gMat.alpha = 0;
          gMat.disableLighting = true;
          gMat.backFaceCulling = false;
          glow.material = gMat;
          glow.setEnabled(false);
          this.swordGlowMesh = glow;
          this.swordGlowMat = gMat;
        }

        // Index all 20 skeletal AnimationGroups with explicit zero initial weight for true cross-fading
        for (const ag of entries.animationGroups) {
          const cleanName = ag.name.replace(/^rr_/, '');
          ag.enableBlending = false; // Controller owns smooth cross-fade weights explicitly.
          ag.stop();
          this.animGroups.set(cleanName, ag);
        }

        this.loaded = true;
        this.applyTierInstant(this.currentTier);
        this.transitionTo('Idle', 1.0, true);
        onLoaded?.();
      })
      .catch((err) => {
        if (!this.disposed && !scene.isDisposed) {
          console.warn('Failed to load Red Ranger GLB, falling back to procedural rig:', err);
          onError?.(err);
        }
      });
  }

  public isLoaded(): boolean {
    return this.loaded;
  }

  public getShadowCasterMeshes(): AbstractMesh[] {
    return this.shadowCasters;
  }

  public getAnimationNames(): string[] {
    return Array.from(this.animGroups.keys());
  }

  public getCurrentClip(): string {
    return this.currentClip;
  }

  public getLoadedClipCount(): number {
    return this.animGroups.size;
  }

  /** Writes the live world position of the Ignis Energy Blade socket (Hand_R) into `out` without allocating. */
  public getWeaponWorldPosition(out: Vector3): boolean {
    if (!this.weaponSocket || !this.loaded) return false;
    this.weaponSocket.computeWorldMatrix(true);
    out.copyFrom(this.weaponSocket.getAbsolutePosition());
    return true;
  }

  /** Sets emissive surge multiplier on chest core & visor materials without allocating. */
  private setEmissiveSurge(coreMult: number, visorMult: number) {
    for (let i = 0; i < this.coreMats.length; i++) {
      this.coreBaseEmissive[i].scaleToRef(coreMult, this._tmpColor);
      this.coreMats[i].emissiveColor.copyFrom(this._tmpColor);
    }
    for (let i = 0; i < this.visorMats.length; i++) {
      this.visorBaseEmissive[i].scaleToRef(visorMult, this._tmpColor);
      this.visorMats[i].emissiveColor.copyFrom(this._tmpColor);
    }
  }

  private setBucketEnabled(bucket: AbstractMesh[], enabled: boolean) {
    for (let i = 0; i < bucket.length; i++) {
      bucket[i].setEnabled(enabled);
    }
  }

  private setBucketScale(bucket: AbstractMesh[], scale: number) {
    for (let i = 0; i < bucket.length; i++) {
      bucket[i].scaling.setAll(scale);
    }
  }

  private applyTierInstant(tier: TransformationTier) {
    const isMorphed = tier >= 1;
    const isSuper = tier >= 2;
    const isUltimate = tier >= 3;

    this.setBucketEnabled(this.undersuitParts, true);
    this.setBucketEnabled(this.civParts, !isMorphed);
    this.setBucketEnabled(this.bodyArmorParts, isMorphed);
    this.setBucketEnabled(this.coreParts, isMorphed);
    this.setBucketEnabled(this.helmetParts, isMorphed);
    this.setBucketEnabled(this.visorParts, isMorphed);
    this.setBucketEnabled(this.weaponParts, isMorphed);
    this.setBucketEnabled(this.scarfs, isMorphed);
    this.setBucketEnabled(this.superParts, isSuper);
    this.setBucketEnabled(this.ultimateParts, isUltimate);
    this.auraRing.setEnabled(isSuper);

    // Reset scales cleanly after any eased morph pop-in
    this.setBucketScale(this.civParts, 1);
    this.setBucketScale(this.bodyArmorParts, 1);
    this.setBucketScale(this.coreParts, 1);
    this.setBucketScale(this.helmetParts, 1);
    this.setBucketScale(this.visorParts, 1);
    this.setBucketScale(this.weaponParts, 1);
    this.setBucketScale(this.scarfs, 1);
    this.setBucketScale(this.superParts, 1);
    this.setBucketScale(this.ultimateParts, 1);

    this.targetScale = TIER_SCALES[tier];
    this.displayScale = this.targetScale;
    this.containerRoot?.scaling.setAll(this.displayScale);

    const coreMult = tier === 3 ? 1.85 : tier === 2 ? 1.4 : 1.0;
    const visorMult = tier === 3 ? 1.9 : tier === 2 ? 1.35 : 1.0;
    this.setEmissiveSurge(coreMult, visorMult);
  }

  public setTransformationTier(tier: TransformationTier, animateReveal = false) {
    if (animateReveal && this.loaded && tier !== this.currentTier) {
      this.prevTier = this.currentTier;
      this.currentTier = tier;
      this.hangPreviewMorphDuration = tier === 0 ? 0.42 : 0.65;
      this.hangPreviewMorphTimer = this.hangPreviewMorphDuration;
      this.targetScale = TIER_SCALES[tier];
      return;
    }
    this.prevTier = this.currentTier;
    this.currentTier = tier;
    this.hangPreviewMorphTimer = 0;
    if (!this.loaded) return;
    this.applyTierInstant(tier);
  }

  /** Begin a live gameplay transformation sequence from `fromTier` -> `toTier`. */
  public beginMorphSequence(fromTier: TransformationTier, toTier: TransformationTier) {
    this.prevTier = fromTier;
    this.currentTier = toTier;
    this.targetScale = TIER_SCALES[toTier];
    this.hangPreviewMorphTimer = 0;
    if (!this.loaded) return;
    this.setMorphProgress(0);
  }

  /** Smooth progressive armor/helmet/visor/core/wing assembly driven by normalized progress `p` (0..1). */
  public setMorphProgress(pRaw: number) {
    if (!this.loaded) return;
    const p = Math.max(0, Math.min(1, pRaw));
    const from = this.prevTier;
    const to = this.currentTier;

    this.setBucketEnabled(this.undersuitParts, true);

    // Demorph (e.g., Ultimate -> Ranger, or -> Normal)
    if (to < from) {
      const keepMorphed = to >= 1;
      const keepSuper = to >= 2;
      const shrink = 1 - easeOutCubic(p);

      this.setBucketEnabled(this.civParts, !keepMorphed && p > 0.35);
      this.setBucketScale(this.civParts, !keepMorphed ? Math.max(0.01, easeOutBack(smoothWindow(p, 0.35, 0.85))) : 1);

      if (!keepMorphed) {
        const armorS = Math.max(0.01, shrink);
        this.setBucketEnabled(this.bodyArmorParts, armorS > 0.05);
        this.setBucketEnabled(this.coreParts, armorS > 0.05);
        this.setBucketEnabled(this.helmetParts, armorS > 0.05);
        this.setBucketEnabled(this.visorParts, armorS > 0.05);
        this.setBucketEnabled(this.weaponParts, armorS > 0.05);
        this.setBucketEnabled(this.scarfs, armorS > 0.05);
        this.setBucketScale(this.bodyArmorParts, armorS);
        this.setBucketScale(this.helmetParts, armorS);
        this.setBucketScale(this.weaponParts, armorS);
      } else {
        this.setBucketEnabled(this.bodyArmorParts, true);
        this.setBucketEnabled(this.coreParts, true);
        this.setBucketEnabled(this.helmetParts, true);
        this.setBucketEnabled(this.visorParts, true);
        this.setBucketEnabled(this.weaponParts, true);
        this.setBucketEnabled(this.scarfs, true);
      }

      this.setBucketEnabled(this.superParts, keepSuper || p < 0.72);
      this.setBucketScale(this.superParts, keepSuper ? 1 : Math.max(0.01, 1 - smoothWindow(p, 0.15, 0.72)));
      this.setBucketEnabled(this.ultimateParts, p < 0.65);
      this.setBucketScale(this.ultimateParts, Math.max(0.01, 1 - smoothWindow(p, 0.0, 0.65)));
      this.auraRing.setEnabled(keepSuper);

      const pulse = 1 + Math.sin(p * Math.PI) * 1.4;
      this.setEmissiveSurge(pulse, pulse);
      return;
    }

    // Morph Up: Normal -> Ranger (0 -> 1) progressive armor assembly
    if (from === 0 && to >= 1) {
      const civOut = 1 - smoothWindow(p, 0.25, 0.55);
      this.setBucketEnabled(this.civParts, civOut > 0.02);
      this.setBucketScale(this.civParts, Math.max(0.01, civOut));

      const coreIn = easeOutBack(smoothWindow(p, 0.05, 0.34));
      this.setBucketEnabled(this.coreParts, coreIn > 0.01);
      this.setBucketScale(this.coreParts, Math.max(0.01, coreIn));

      const armorIn = easeOutBack(smoothWindow(p, 0.14, 0.52));
      this.setBucketEnabled(this.bodyArmorParts, armorIn > 0.01);
      this.setBucketScale(this.bodyArmorParts, Math.max(0.01, armorIn));

      const scarfIn = easeOutCubic(smoothWindow(p, 0.24, 0.6));
      this.setBucketEnabled(this.scarfs, scarfIn > 0.01);
      this.setBucketScale(this.scarfs, Math.max(0.01, scarfIn));

      const helmIn = easeOutBack(smoothWindow(p, 0.38, 0.68));
      this.setBucketEnabled(this.helmetParts, helmIn > 0.01);
      this.setBucketScale(this.helmetParts, Math.max(0.01, helmIn));

      const visorIn = easeOutCubic(smoothWindow(p, 0.56, 0.8));
      this.setBucketEnabled(this.visorParts, visorIn > 0.01);
      this.setBucketScale(this.visorParts, Math.max(0.01, visorIn));

      const weapIn = easeOutBack(smoothWindow(p, 0.66, 0.94));
      this.setBucketEnabled(this.weaponParts, weapIn > 0.01);
      this.setBucketScale(this.weaponParts, Math.max(0.01, weapIn));
    } else {
      // Base Ranger gear stays fully locked during 1->2 or 2->3 escalations
      this.setBucketEnabled(this.civParts, false);
      this.setBucketEnabled(this.bodyArmorParts, true);
      this.setBucketEnabled(this.coreParts, true);
      this.setBucketEnabled(this.helmetParts, true);
      this.setBucketEnabled(this.visorParts, true);
      this.setBucketEnabled(this.weaponParts, true);
      this.setBucketEnabled(this.scarfs, true);
      this.setBucketScale(this.bodyArmorParts, 1);
      this.setBucketScale(this.helmetParts, 1);
      this.setBucketScale(this.weaponParts, 1);
    }

    // Super battlizer assembly (tier 2+)
    if (to >= 2) {
      const superIn = from >= 2 ? 1 : easeOutBack(smoothWindow(p, 0.3, 0.78));
      this.setBucketEnabled(this.superParts, superIn > 0.01);
      this.setBucketScale(this.superParts, Math.max(0.01, superIn));
      this.auraRing.setEnabled(p > 0.25 || from >= 2);
    } else {
      this.setBucketEnabled(this.superParts, false);
      this.auraRing.setEnabled(false);
    }

    // Ultimate Seraph wings & halo bloom (tier 3)
    if (to >= 3) {
      const ultIn = from >= 3 ? 1 : easeOutBack(smoothWindow(p, 0.42, 0.92));
      this.setBucketEnabled(this.ultimateParts, ultIn > 0.01);
      this.setBucketScale(this.ultimateParts, Math.max(0.01, ultIn));
    } else {
      this.setBucketEnabled(this.ultimateParts, false);
    }

    // Peak emissive energy flare mid-transformation
    const peak = Math.sin(p * Math.PI);
    const tierBase = to === 3 ? 1.85 : to === 2 ? 1.4 : 1.0;
    this.setEmissiveSurge(tierBase + peak * 2.2, tierBase + peak * 2.6);
  }

  public setShieldActive(active: boolean) {
    this.shieldBubble.setEnabled(active);
  }

  public playClip(name: string, loop?: boolean, speed?: number) {
    const spec = CLIP_SPECS[name];
    this.transitionTo(name, speed ?? spec?.defaultSpeed ?? 1.0, false, loop);
  }

  private transitionTo(name: string, speed: number, forceRestart = false, loopOverride?: boolean) {
    const nextGroup = this.animGroups.get(name);
    if (!nextGroup) return;

    const spec = CLIP_SPECS[name] ?? { loop: true, priority: 0, fadeIn: 0.14, defaultSpeed: 1.0 };
    const shouldLoop = loopOverride ?? spec.loop;

    if (this.currentClip === name && !forceRestart) {
      // Update playback speed smoothly without restarting clip frame 0
      nextGroup.speedRatio = speed;
      return;
    }

    const fadeDuration = Math.max(0.05, spec.fadeIn);
    const fadeSpeed = 1 / fadeDuration;

    // Demote any existing active entries to fade-out (never hard-stop mid-frame!)
    let existingEntry: ActiveBlendEntry | null = null;
    for (let i = 0; i < this.activeBlends.length; i++) {
      const entry = this.activeBlends[i];
      if (entry.name === name) {
        existingEntry = entry;
        entry.fadeSpeed = fadeSpeed;
      } else {
        entry.fadeSpeed = -fadeSpeed;
      }
    }

    if (existingEntry) {
      nextGroup.speedRatio = speed;
      if (forceRestart || !nextGroup.isPlaying) {
        nextGroup.start(shouldLoop, speed, nextGroup.from, nextGroup.to, false);
        existingEntry.weight = 0.01;
      }
    } else {
      nextGroup.speedRatio = speed;
      nextGroup.start(shouldLoop, speed, nextGroup.from, nextGroup.to, false);
      nextGroup.setWeightForAllAnimatables(0.01);
      this.activeBlends.push({
        group: nextGroup,
        name,
        weight: 0.01,
        fadeSpeed,
      });
    }

    this.currentClip = name;
    this.currentPriority = spec.priority;
    this.currentClipLoops = shouldLoop;
    this.currentClipTime = 0;
    const rawDuration = Math.max(0.01, (nextGroup.to - nextGroup.from) / 30);
    this.currentClipDuration = rawDuration / Math.max(0.1, speed);
  }

  private updateAnimationBlends(dt: number) {
    if (this.currentClip && !this.currentClipLoops) {
      this.currentClipTime += dt;
    }
    for (let i = this.activeBlends.length - 1; i >= 0; i--) {
      const entry = this.activeBlends[i];
      entry.weight += entry.fadeSpeed * dt;
      if (entry.weight >= 1) {
        entry.weight = 1;
        entry.group.setWeightForAllAnimatables(1);
      } else if (entry.weight <= 0.005) {
        entry.weight = 0;
        entry.group.setWeightForAllAnimatables(0);
        entry.group.stop();
        this.activeBlends.splice(i, 1);
      } else {
        entry.group.setWeightForAllAnimatables(entry.weight);
      }
    }
  }

  private updateSwordGlow(active: boolean, dt: number) {
    if (!this.swordGlowMesh || !this.swordGlowMat) return;
    const target = active ? 0.72 : 0;
    const rate = active ? 18 : 10;
    this.swordGlowAlpha += (target - this.swordGlowAlpha) * Math.min(1, dt * rate);
    if (this.swordGlowAlpha > 0.02) {
      this.swordGlowMesh.setEnabled(true);
      this.swordGlowMat.alpha = this.swordGlowAlpha;
      const pulse = 1 + (this.currentTier >= 3 ? 0.35 : this.currentTier >= 2 ? 0.18 : 0);
      this.swordGlowMesh.scaling.set(pulse, 1, pulse);
    } else {
      this.swordGlowAlpha = 0;
      this.swordGlowMesh.setEnabled(false);
    }
  }

  public animate(state: RangerAnimState) {
    if (!this.loaded) return;

    const dt = Math.max(0.001, Math.min(0.08, state.dt ?? 0.016));

    // Landing detection window
    if (this.landingTimer > 0) this.landingTimer = Math.max(0, this.landingTimer - dt);
    if (!this.lastGrounded && state.grounded) {
      this.landingTimer = 0.24;
    }
    this.lastGrounded = state.grounded;

    // Smooth hero scale interpolation across tiers
    if (Math.abs(this.displayScale - this.targetScale) > 0.001) {
      this.displayScale += (this.targetScale - this.displayScale) * Math.min(1, dt * 8);
      this.containerRoot?.scaling.setAll(this.displayScale);
    }

    // Aura ring spin & breathing
    if (this.auraRing.isEnabled()) {
      this.auraRing.rotation.y = state.time * 2.6;
      const s =
        this.currentTier >= 3
          ? 1.28 + Math.sin(state.time * 6) * 0.08
          : 1.0 + Math.sin(state.time * 4) * 0.05;
      this.auraRing.scaling.setAll(s);
    }

    // Hangar / preview smooth transformation transition
    if (this.hangPreviewMorphTimer > 0 && state.morphTimer <= 0) {
      this.hangPreviewMorphTimer = Math.max(0, this.hangPreviewMorphTimer - dt);
      const p = 1 - this.hangPreviewMorphTimer / this.hangPreviewMorphDuration;
      this.setMorphProgress(p);
      if (this.currentTier >= 1) {
        this.transitionTo('Transformation', 1.25);
      }
      if (this.hangPreviewMorphTimer <= 0) {
        this.applyTierInstant(this.currentTier);
      }
      this.updateSwordGlow(false, dt);
      this.updateAnimationBlends(dt);
      return;
    }

    // Gameplay Transformation sequence
    if (state.morphTimer > 0) {
      this.wasMorphing = true;
      const dur = state.morphDuration ?? 0.85;
      const p = 1 - state.morphTimer / dur;
      this.setMorphProgress(p);
      this.transitionTo('Transformation', 1.05);
      this.updateSwordGlow(false, dt);
      this.updateAnimationBlends(dt);
      return;
    }
    if (this.wasMorphing) {
      this.wasMorphing = false;
      this.applyTierInstant(this.currentTier);
    }

    // Determine desired state clip + foot-matched playback speed
    let desiredClip = 'Idle';
    let desiredSpeed = 1.0;
    let swordActive = false;

    if (state.victory) {
      desiredClip = 'Victory';
      desiredSpeed = 0.92;
    } else if (state.defeat) {
      desiredClip = 'Defeat';
      desiredSpeed = 1.0;
    } else if ((state.finisherTimer ?? 0) > 0) {
      desiredClip = 'SwordFinisher';
      desiredSpeed = 1.12;
      swordActive = true;
    } else if ((state.ultimateTimer ?? 0) > 0) {
      desiredClip = 'UltimateAttack';
      desiredSpeed = 1.08;
      swordActive = true;
    } else if ((state.specialTimer ?? 0) > 0) {
      desiredClip = 'SpecialAttack';
      desiredSpeed = 1.15;
      swordActive = true;
    } else if ((state.knockbackTimer ?? 0) > 0) {
      desiredClip = 'Knockback';
      desiredSpeed = 1.15;
    } else if (state.hurtTimer > 0) {
      desiredClip = 'HitReaction';
      desiredSpeed = 1.2;
    } else if (state.dashing) {
      desiredClip = 'Dodge';
      desiredSpeed = 1.45;
    } else if (state.attackTimer > 0) {
      if (state.heavy) {
        desiredClip = 'HeavyAttack';
        desiredSpeed = 1.18;
      } else if (state.comboStep === 1) {
        desiredClip = 'LightAttack2';
        desiredSpeed = 1.35;
      } else if (state.comboStep === 2) {
        desiredClip = 'LightAttack3';
        desiredSpeed = 1.28;
      } else {
        desiredClip = 'LightAttack1';
        desiredSpeed = 1.32;
      }
      // Show glowing blade trail strictly during active swing frames (not late recovery)
      const atkDur = Math.max(0.1, state.attackDuration);
      const atkProgress = 1 - state.attackTimer / atkDur;
      swordActive = atkProgress >= 0.12 && atkProgress <= 0.82;
    } else if (!state.grounded) {
      if ((state.verticalVel ?? 0) < -1.0) {
        desiredClip = 'Fall';
        desiredSpeed = 1.0;
      } else {
        desiredClip = 'Jump';
        desiredSpeed = 1.05;
      }
    } else if (this.landingTimer > 0 && state.moveSpeed < 0.25) {
      desiredClip = 'Landing';
      desiredSpeed = 1.35;
    } else if (state.moveSpeed > 0.08) {
      if (state.sprinting && state.moveSpeed > 0.65) {
        desiredClip = 'Sprint';
        desiredSpeed = Math.max(0.9, Math.min(1.42, 0.72 + state.moveSpeed * 0.44));
      } else if (state.moveSpeed > 0.48) {
        desiredClip = 'Run';
        desiredSpeed = Math.max(0.8, Math.min(1.32, 0.65 + state.moveSpeed * 0.56));
      } else {
        desiredClip = 'Walk';
        desiredSpeed = Math.max(0.65, Math.min(1.25, 0.58 + state.moveSpeed * 1.15));
      }
    }

    // Priority gate: prevent lower-priority locomotion/idle from cutting off an unfinished one-shot clip
    const desiredPriority = CLIP_SPECS[desiredClip]?.priority ?? 0;
    const isOneShotActive = !this.currentClipLoops && this.currentClipTime < this.currentClipDuration;
    const canTransition =
      desiredClip === this.currentClip ||
      desiredPriority >= this.currentPriority ||
      !isOneShotActive ||
      desiredClip === 'Dodge'; // Responsive anime dodge-cancel!

    if (canTransition) {
      this.transitionTo(desiredClip, desiredSpeed);
    }

    this.updateSwordGlow(swordActive, dt);
    this.updateAnimationBlends(dt);
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.activeBlends.length = 0;

    this.animGroups.forEach((ag) => {
      ag.stop();
      ag.dispose();
    });
    this.animGroups.clear();

    this.instantiatedSkeletons.forEach((sk) => sk.dispose());
    this.instantiatedSkeletons.length = 0;

    this.clonedMaterials.forEach((m) => m.dispose());
    this.clonedMaterials.length = 0;
    this.coreMats.length = 0;
    this.visorMats.length = 0;

    this.swordGlowMat?.dispose();
    this.swordGlowMesh?.dispose();
    this.swordGlowMat = null;
    this.swordGlowMesh = null;
    this.weaponSocket?.dispose();
    this.weaponSocket = null;

    this.auraRing.material?.dispose();
    this.shieldBubble.material?.dispose();
    this.root.dispose();
    this.instantiatedNodes.length = 0;
    this.shadowCasters.length = 0;
  }
}
