import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF';
import type { TransformationTier } from '../types';
import { applyCelOutline, type GraphicsQuality } from '../vfx/AnimeStyle';
import type { RangerAnimState } from './RangerMesh';

const containerCache = new Map<string, Promise<AssetContainer>>();

function loadContainerCached(url: string, scene: Scene): Promise<AssetContainer> {
  const cached = containerCache.get(url);
  if (cached) return cached;
  const p = LoadAssetContainerAsync(url, scene).catch((err) => {
    containerCache.delete(url);
    throw err;
  });
  containerCache.set(url, p);
  return p;
}

export class RedRangerGlbRig {
  public readonly root: TransformNode;
  public readonly isGlbRig = true;

  private containerRoot: TransformNode | null = null;
  private animGroups = new Map<string, AnimationGroup>();
  private currentClip = '';
  private currentTier: TransformationTier = 1;
  private shieldBubble: Mesh;
  private auraRing: Mesh;
  private loaded = false;
  private disposed = false;

  // Named transformation part buckets
  private civParts: AbstractMesh[] = [];
  private bodyArmorParts: AbstractMesh[] = [];
  private helmetParts: AbstractMesh[] = [];
  private visorParts: AbstractMesh[] = [];
  private weaponParts: AbstractMesh[] = [];
  private superParts: AbstractMesh[] = [];
  private ultimateParts: AbstractMesh[] = [];
  private scarfs: AbstractMesh[] = [];
  private undersuitParts: AbstractMesh[] = [];

  private lastGrounded = true;
  private landingTimer = 0;
  private wasMorphing = false;

  constructor(
    scene: Scene,
    quality: GraphicsQuality,
    onLoaded?: () => void,
    onError?: (err: unknown) => void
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

    const url = quality === 'performance' ? '/models/red_ranger_lod1.glb' : '/models/red_ranger.glb';

    loadContainerCached(url, scene)
      .then((container) => {
        if (this.disposed) return;
        const entries = container.instantiateModelsToScene((name) => `rr_${name}`, false);
        const pivot = new TransformNode('rr_glb_model', scene);
        pivot.parent = this.root;
        // Match heroic arena height (~2.75m) alongside the other Rangers
        pivot.scaling = new Vector3(1.46, 1.46, 1.46);
        this.containerRoot = pivot;

        entries.rootNodes.forEach((rn) => {
          rn.parent = pivot;
        });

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
            if (allowOutline) applyCelOutline(m, 0.01, '#0c080a');
          } else if (n.includes('HelmetCrest') || n.includes('Helmet') || n.includes('hm_base') || n.includes('Faceplate')) {
            this.helmetParts.push(m);
            if (allowOutline) applyCelOutline(m, 0.012, '#080b12');
          } else if (n.includes('Visor')) {
            this.visorParts.push(m);
            // Glossy smoked visor stays un-outlined for clean reflections
          } else if (n.includes('Sword')) {
            this.weaponParts.push(m);
            if (allowOutline) applyCelOutline(m, 0.009, '#1a0905');
          } else if (n.includes('SuperArmor')) {
            this.superParts.push(m);
          } else if (n.includes('UltimateWings') || n.includes('UltimateHalo')) {
            this.ultimateParts.push(m);
          } else if (n.includes('Scarf')) {
            this.scarfs.push(m);
            if (allowOutline) applyCelOutline(m, 0.01, '#140a0a');
          } else if (n.includes('EnergyCore')) {
            // Chest core glows cleanly without outline and only shows once morphed
            this.bodyArmorParts.push(m);
          } else if (isUndersuit) {
            // Always visible in Normal Mode and beneath armor!
            this.undersuitParts.push(m);
            m.setEnabled(true);
          } else {
            this.bodyArmorParts.push(m);
            if (allowOutline && (n.includes('Chest') || n.includes('Pauldron') || n.includes('Greave') || n.includes('Boot'))) {
              applyCelOutline(m, 0.012, '#080b12');
            }
          }
        }

        // Index all 20 skeletal AnimationGroups with smooth blending
        for (const ag of entries.animationGroups) {
          const cleanName = ag.name.replace(/^rr_/, '');
          ag.enableBlending = true;
          ag.blendingSpeed = 0.16;
          ag.stop();
          this.animGroups.set(cleanName, ag);
        }

        this.loaded = true;
        this.setTransformationTier(this.currentTier);
        this.playClip('Idle', true, 1.0);
        onLoaded?.();
      })
      .catch((err) => {
        if (!this.disposed) {
          console.warn('Failed to load Red Ranger GLB, falling back to procedural rig:', err);
          onError?.(err);
        }
      });
  }

  public isLoaded(): boolean {
    return this.loaded;
  }

  public getAnimationNames(): string[] {
    return Array.from(this.animGroups.keys());
  }

  public setTransformationTier(tier: TransformationTier) {
    this.currentTier = tier;
    if (!this.loaded) return;

    const isMorphed = tier >= 1;
    const isSuper = tier >= 2;
    const isUltimate = tier >= 3;

    this.undersuitParts.forEach((m) => m.setEnabled(true));
    this.civParts.forEach((m) => m.setEnabled(!isMorphed));
    this.bodyArmorParts.forEach((m) => m.setEnabled(isMorphed));
    this.helmetParts.forEach((m) => m.setEnabled(isMorphed));
    this.visorParts.forEach((m) => m.setEnabled(isMorphed));
    this.weaponParts.forEach((m) => m.setEnabled(isMorphed));
    this.scarfs.forEach((m) => m.setEnabled(isMorphed));
    this.superParts.forEach((m) => m.setEnabled(isSuper));
    this.ultimateParts.forEach((m) => m.setEnabled(isUltimate));
    this.auraRing.setEnabled(isSuper);

    if (this.containerRoot) {
      const s = tier === 0 ? 1.42 : tier === 1 ? 1.46 : tier === 2 ? 1.52 : 1.6;
      this.containerRoot.scaling.setAll(s);
    }
  }

  /** Progressive armor reveal during Transformation animation sequence. */
  public setMorphProgress(p: number) {
    if (!this.loaded || this.currentTier < 1) return;
    this.civParts.forEach((m) => m.setEnabled(p < 0.42));
    this.bodyArmorParts.forEach((m) => m.setEnabled(p > 0.16));
    this.scarfs.forEach((m) => m.setEnabled(p > 0.25));
    this.helmetParts.forEach((m) => m.setEnabled(p > 0.44));
    this.visorParts.forEach((m) => m.setEnabled(p > 0.62));
    this.weaponParts.forEach((m) => m.setEnabled(p > 0.72));
  }

  public setShieldActive(active: boolean) {
    this.shieldBubble.setEnabled(active);
  }

  public playClip(name: string, loop = true, speed = 1.0) {
    if (this.currentClip === name) return;
    const next = this.animGroups.get(name);
    if (!next) return;

    const prev = this.animGroups.get(this.currentClip);
    if (prev && prev !== next) {
      prev.stop();
    }
    this.currentClip = name;
    next.speedRatio = speed;
    next.start(loop, speed);
  }

  public animate(state: RangerAnimState) {
    if (!this.loaded) return;

    const dt = state.dt ?? 0.016;
    if (this.landingTimer > 0) this.landingTimer = Math.max(0, this.landingTimer - dt);
    if (!this.lastGrounded && state.grounded) {
      this.landingTimer = 0.28;
    }
    this.lastGrounded = state.grounded;

    this.auraRing.rotation.y = state.time * 2.6;
    this.auraRing.scaling.setAll(
      this.currentTier >= 3 ? 1.28 + Math.sin(state.time * 6) * 0.08 : 1.0 + Math.sin(state.time * 4) * 0.05
    );

    if (state.morphTimer > 0) {
      this.wasMorphing = true;
      const p = 1 - state.morphTimer / 0.85;
      this.setMorphProgress(p);
      this.playClip('Transformation', false, 1.05);
      return;
    }
    if (this.wasMorphing) {
      this.wasMorphing = false;
      this.setTransformationTier(this.currentTier);
    }

    if (state.victory) {
      this.playClip('Victory', true, 0.9);
      return;
    }
    if (state.defeat) {
      this.playClip('Defeat', false, 1.0);
      return;
    }
    if (state.hurtTimer > 0) {
      this.playClip('HitReaction', false, 1.2);
      return;
    }
    if (state.attackTimer > 0) {
      if (state.heavy) {
        this.playClip('HeavyAttack', false, 1.25);
      } else if (state.comboStep === 1) {
        this.playClip('LightAttack2', false, 1.35);
      } else if (state.comboStep === 2) {
        this.playClip('LightAttack3', false, 1.3);
      } else {
        this.playClip('LightAttack1', false, 1.35);
      }
      return;
    }
    if (state.dashing) {
      this.playClip('Dodge', false, 1.35);
      return;
    }
    if (!state.grounded) {
      this.playClip('Jump', false, 1.0);
      return;
    }
    if (this.landingTimer > 0) {
      this.playClip('Landing', false, 1.35);
      return;
    }
    if (state.moveSpeed > 0.08) {
      if (state.sprinting) {
        this.playClip('Sprint', true, 1.15);
      } else if (state.moveSpeed > 0.55) {
        this.playClip('Run', true, 1.05);
      } else {
        this.playClip('Walk', true, 1.0);
      }
      return;
    }
    this.playClip('Idle', true, 1.0);
  }

  public dispose() {
    this.disposed = true;
    this.animGroups.forEach((ag) => {
      ag.stop();
      ag.dispose();
    });
    this.animGroups.clear();
    this.auraRing.material?.dispose();
    this.shieldBubble.material?.dispose();
    this.root.dispose();
  }
}
