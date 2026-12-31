import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { SoundEngine } from './audio/SoundEngine';
import { getLevelSpec, WORLD_MAP } from './data/campaign';
import { RANGER_MAP, RANGERS } from './data/rangers';
import {
  createEnemy,
  disposeEnemy,
  type EnemyEntity,
  type EnergyOrb,
  type ProjectileEntity,
} from './entities/EnemyManager';
import { RangerRig } from './entities/RangerMesh';
import { RedRangerGlbRig } from './entities/RedRangerGlbRig';
import { buildIndividualZord, buildMegazord, type MechRig } from './entities/ZordMesh';
import { SaveManager, xpToLevel } from './save/SaveManager';
import {
  TRANSFORMATION_ENERGY_COST,
  TRANSFORMATION_MULTIPLIERS,
  TRANSFORMATION_NAMES,
  type BannerEvent,
  type FloatingTextEvent,
  type GamePhase,
  type GameScreen,
  type HudSnapshot,
  type LevelSpec,
  type ProjectedEnemyBar,
  type RangerId,
  type TransformationTier,
} from './types';
import { PerfMonitor } from './perf/PerfMonitor';
import { VfxManager } from './vfx/VfxManager';
import type { GraphicsQuality } from './vfx/AnimeStyle';
import { buildEnvironment, type EnvironmentHandle } from './world/EnvironmentBuilder';
import type { EnvironmentDamageCategory } from './world/EnvironmentDestructionSystem';

interface ShockDrone {
  mesh: Mesh;
  angle: number;
  life: number;
  fireCd: number;
}

interface AllyRanger {
  id: RangerId;
  rig: RangerRig;
  position: Vector3;
  yaw: number;
  attackCd: number;
  attackTimer: number;
  comboStep: number;
  moveSpeed: number;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private engine: Engine;
  private scene: Scene;
  private camera: FreeCamera;
  private sound: SoundEngine;
  private vfx: VfxManager;
  private perf: PerfMonitor;
  private env: EnvironmentHandle | null = null;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  // Screen & phase
  private screen: GameScreen = 'title';
  private phase: GamePhase = 'idle';
  private time = 0;
  private elapsed = 0;
  private hudEmitTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;

  // Level state
  private levelSpec: LevelSpec = getLevelSpec(1);
  private waveIndex = 0;
  private beaconsActivated = 0;
  private beaconsTotal = 0;
  private goldUnlocked = false;
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private lastRewards: HudSnapshot['lastRewards'] = null;

  // Player state
  private activeRangerId: RangerId = 'red';
  private rangerRig: RangerRig | RedRangerGlbRig | null = null;
  private activeShadowCasters: AbstractMesh[] = [];
  private heroLoading = false;
  private zordRig: MechRig | null = null;
  private megazordRig: MechRig | null = null;
  private showcaseZordRig: MechRig | null = null;

  private playerPos = new Vector3(0, 0, 0);
  private playerVel = new Vector3(0, 0, 0);
  private playerYaw = 0;
  private grounded = true;
  private hp = 135;
  private maxHp = 135;
  private rangerHpMap: Record<RangerId, number> = {
    red: 135,
    blue: 150,
    yellow: 118,
    black: 170,
    pink: 122,
    gold: 165,
  };
  private energy = 65;
  private maxEnergy = 100;
  private zordCharge = 65;
  private megazordCharge = 40;
  private tier: TransformationTier = 1;
  private shieldTimer = 0;
  private dashTimer = 0;
  private dashDir = new Vector3(0, 0, 1);
  private lockedEnemyId: number | null = null;
  private drones: ShockDrone[] = [];
  private allies: AllyRanger[] = [];

  // Zord / Megazord active mode
  private isZordActive = false;
  private isMegazordActive = false;
  private zordTimeLeft = 0;
  private zordMaxTime = 24;
  private mechAttackTimer = 0;
  private mechAttackDuration = 0.65;

  // Combat / anim timers
  private comboStep = 0;
  private lastAttackComboStep = 0;
  private attackTimer = 0;
  private attackDuration = 0.32;
  private attackIsHeavy = false;
  private specialTimer = 0;
  private ultimateTimer = 0;
  private finisherTimer = 0;
  private knockbackTimer = 0;
  private knockbackDir = new Vector3(0, 0, -1);
  private comboResetTimer = 0;
  private morphTimer = 0;
  private morphDuration = 0.9;
  private morphShockwaveFired = false;
  private hurtTimer = 0;
  private summonTimer = 0;
  private combineTimer = 0;
  private pendingStrikes: Array<{
    timer: number;
    kind: 'light' | 'heavy' | 'finisher' | 'special' | 'ultimate';
    dmg: number;
    range: number;
    knockback: boolean;
    color: string;
    comboStep: number;
    forwardOffset: number;
  }> = [];
  private aerialSlamPending = false;
  private aerialSlamDamage = 0;
  private cooldowns = {
    attack: 0,
    heavy: 0,
    special: 0,
    ultimate: 0,
    transform: 0,
    dash: 0,
  };
  private maxCooldowns = {
    attack: 0.36,
    heavy: 1.0,
    special: 6.5,
    ultimate: 18.0,
    transform: 1.2,
    dash: 1.6,
  };

  // Camera orbit & anime FX
  private camYaw = Math.PI;
  private camPitch = 0.34;
  private pointerLocked = false;
  private draggingLook = false;
  private draggingHangar = false;
  private hangarYaw = Math.PI - 0.34;
  private hangarPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private graphicsQuality: GraphicsQuality = 'high';
  private impactFlashTimer = 0;
  private speedLinesTimer = 0;

  // Reusable scratch vectors (avoid per-frame allocations in simulation/camera loops)
  private readonly _tmpFwd = new Vector3();
  private readonly _tmpRight = new Vector3();
  private readonly _tmpMove = new Vector3();
  private readonly _tmpWeaponPos = new Vector3();
  private readonly _tmpDesiredPos = new Vector3();
  private readonly _tmpLookTarget = new Vector3();
  private readonly _tmpStrikePos = new Vector3();

  // Entities
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private orbs: EnergyOrb[] = [];

  // Notifications & floating texts
  private banner: BannerEvent | null = null;
  private bannerTimer = 0;
  private bannerId = 1;
  private floatingTexts: FloatingTextEvent[] = [];
  private floatId = 1;

  // Input map
  private keys = new Set<string>();
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    this.onHudUpdate = onHudUpdate;

    const save = SaveManager.load();
    this.goldUnlocked = save.goldUnlocked;
    this.graphicsQuality = save.graphicsQuality ?? 'high';
    this.activeRangerId = save.selectedRanger === 'gold' && !save.goldUnlocked ? 'red' : save.selectedRanger;
    this.sound = new SoundEngine(save.muted);

    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: this.graphicsQuality !== 'performance',
    });
    this.applyHardwareScaling();
    this.scene = new Scene(this.engine);
    this.camera = new FreeCamera('main_cam', new Vector3(0, 5, -12), this.scene);
    this.camera.minZ = 0.4;
    this.camera.maxZ = 450;
    this.vfx = new VfxManager(this.scene);
    this.perf = new PerfMonitor(this.engine, this.scene, () => ({
      screen: this.screen,
      phase: this.phase,
      levelNumber: this.levelSpec.level,
      worldId: this.levelSpec.worldId,
      quality: this.graphicsQuality,
      activeRangerId: this.activeRangerId,
      enemyCount: this.enemies.length,
      isZordActive: this.isZordActive,
      isMegazordActive: this.isMegazordActive,
    }));

    this.setupEnvironmentForWorld('earth');
    this.spawnRangerRig(this.activeRangerId, this.tier);
    this.spawnShowcaseZord();
    this.attachEvents();
    this.emitHud();
    this.perf.markAppBooted();
    this.perf.markMenuReady();

    this.engine.runRenderLoop(() => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      const t0 = performance.now();
      this.tick(dt);
      const t1 = performance.now();
      const dcBefore = this.engine._drawCalls?.current ?? 0;
      this.scene.render();
      const dcAfter = this.engine._drawCalls?.current ?? 0;
      const frameDrawCalls = dcAfter >= dcBefore ? dcAfter - dcBefore : dcAfter;
      const t2 = performance.now();
      this.perf.recordFrame(t1 - t0, t2 - t1, frameDrawCalls);
    });
  }

  private applyHardwareScaling() {
    const dpr = window.devicePixelRatio || 1;
    const scale =
      this.graphicsQuality === 'performance'
        ? Math.max(1.25, dpr * 0.9)
        : this.graphicsQuality === 'balanced'
          ? Math.max(1, dpr * 0.8)
          : Math.max(1 / Math.min(2, dpr), 0.75);
    this.engine.setHardwareScalingLevel(scale);
  }

  public setGraphicsQuality(q: GraphicsQuality) {
    this.graphicsQuality = q;
    const save = SaveManager.load();
    save.graphicsQuality = q;
    SaveManager.save(save);
    this.applyHardwareScaling();
    this.setupEnvironmentForWorld(this.screen === 'playing' ? this.levelSpec.worldId : 'earth');
    if (this.activeRangerId === 'red') {
      this.spawnRangerRig('red', this.tier);
    }
    if (this.screen === 'playing') {
      this.env?.spawnCrates(5);
    }
    this.emitHud();
  }

  private attachEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  private handleResize = () => {
    this.engine.resize();
  };

  private handleContextMenu = (e: MouseEvent) => {
    if (this.screen === 'playing') e.preventDefault();
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    this.emitHud();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.sound.unlock();
    const code = e.code;
    if (code === 'F3') {
      e.preventDefault();
      this.perf.toggleOverlay();
      return;
    }
    this.keys.add(code);

    if (this.screen !== 'playing') return;

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') {
        this.pauseGame();
      } else if (this.phase === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (this.phase !== 'playing') return;

    if (code === 'Space') {
      e.preventDefault();
      this.tryJump();
    } else if (code === 'KeyC' || code === 'ControlLeft' || code === 'ControlRight') {
      e.preventDefault();
      this.tryDash();
    } else if (code === 'KeyF' || code === 'Tab') {
      e.preventDefault();
      this.toggleLockOn();
    } else if (code === 'KeyE') {
      this.tryInteract();
    } else if (code === 'KeyR') {
      this.tryTransform();
    } else if (code === 'KeyQ') {
      this.trySpecial();
    } else if (code === 'KeyZ') {
      if (this.isZordActive && !this.isMegazordActive && this.megazordCharge >= 100) {
        this.tryCombineMegazord();
      } else {
        this.trySummonZord();
      }
    } else if (code === 'KeyM') {
      this.tryCombineMegazord();
    } else if (code === 'KeyX') {
      this.tryUltimate();
    } else if (code === 'Digit1') {
      this.switchRanger('red');
    } else if (code === 'Digit2') {
      this.switchRanger('blue');
    } else if (code === 'Digit3') {
      this.switchRanger('yellow');
    } else if (code === 'Digit4') {
      this.switchRanger('black');
    } else if (code === 'Digit5') {
      this.switchRanger('pink');
    } else if (code === 'Digit6' && this.goldUnlocked) {
      this.switchRanger('gold');
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.sound.unlock();
    if (this.screen === 'hangar' && e.button === 0) {
      this.draggingHangar = true;
      this.hangarPointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore browsers that block pointer capture
      }
      return;
    }
    if (this.screen !== 'playing' || this.phase !== 'playing') return;

    if (e.button === 0) {
      this.tryAttack(false);
      if (!this.pointerLocked && this.canvas.requestPointerLock) {
        try {
          this.canvas.requestPointerLock();
        } catch {
          // Ignore environments that block pointer lock
        }
      }
    } else if (e.button === 1) {
      e.preventDefault();
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else if (e.button === 2) {
      this.tryAttack(true);
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.button === 1) this.draggingLook = false;
    if (e.button === 0 && (this.hangarPointerId === null || this.hangarPointerId === e.pointerId)) {
      this.draggingHangar = false;
      this.hangarPointerId = null;
      try {
        if (this.canvas.hasPointerCapture(e.pointerId)) {
          this.canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.screen === 'hangar' && this.draggingHangar) {
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.hangarYaw += dx * 0.012;
      return;
    }
    if (this.screen !== 'playing' || this.phase !== 'playing') return;
    if (this.pointerLocked) {
      this.camYaw -= e.movementX * 0.0032;
      this.camPitch = Math.max(0.12, Math.min(0.95, this.camPitch + e.movementY * 0.0026));
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.camYaw -= dx * 0.005;
      this.camPitch = Math.max(0.12, Math.min(0.95, this.camPitch + dy * 0.004));
    }
  };

  // --- Public API for React UI ---

  public setScreen(screen: GameScreen) {
    this.screen = screen;
    if (screen !== 'playing') {
      this.phase = 'idle';
      this.sound.setMusicMode('off');
      this.exitPointerLock();
      this.clearCombatEntities();
      this.dismissMechs();
      this.env?.spawnBeacons(0);
      this.playerPos.set(0, 0, 0);
      this.playerYaw = 0;
      if (this.rangerRig) {
        this.rangerRig.root.setEnabled(true);
        this.rangerRig.root.position.set(0, 0, 0);
        this.rangerRig.root.rotation.y = 0;
        this.rangerRig.setTransformationTier(this.tier);
      }
      if (screen === 'hangar') {
        const t0 = performance.now();
        this.hangarYaw = Math.PI - 0.34;
        this.spawnShowcaseZord();
        this.perf.recordLoadDuration('hangarEnterMs', performance.now() - t0);
      } else {
        this.spawnShowcaseZord();
      }
    }
    this.emitHud();
  }

  public selectRanger(id: RangerId) {
    if (id === 'gold' && !this.goldUnlocked) return;
    this.activeRangerId = id;
    const save = SaveManager.load();
    save.selectedRanger = id;
    SaveManager.save(save);
    this.sound.playSwitch();
    this.spawnRangerRig(id, this.tier);
    if (this.screen !== 'playing') {
      this.spawnShowcaseZord();
    }
    this.vfx.pillar(this.playerPos, RANGER_MAP[id].emissiveColor, 1.5, 16, 0.45);
    this.emitHud();
  }

  public previewTier(tier: TransformationTier) {
    this.tier = tier;
    if (this.rangerRig instanceof RedRangerGlbRig) {
      this.rangerRig.setTransformationTier(tier, true);
    } else {
      this.rangerRig?.setTransformationTier(tier);
    }
    this.sound.playTransform(tier);
    this.vfx.shockwave(this.playerPos, RANGER_MAP[this.activeRangerId].emissiveColor, 3.8, 0.5, 0.16);
    this.emitHud();
  }

  public startLevel(levelNumber: number) {
    const levelStartMs = performance.now();
    this.sound.unlock();
    this.levelSpec = getLevelSpec(levelNumber);
    const world = WORLD_MAP[this.levelSpec.worldId];

    this.screen = 'playing';
    this.phase = 'playing';
    this.elapsed = 0;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.waveIndex = 0;
    this.lastRewards = null;

    this.clearCombatEntities();
    this.dismissMechs();
    this.showcaseZordRig?.dispose();
    this.showcaseZordRig = null;

    this.setupEnvironmentForWorld(world.id);
    this.spawnRangerRig(this.activeRangerId, 1);

    // Initialize Ranger HP pool scaled by saved XP level (+6%/lv) and Armor Plating (+12%/lv)
    const save = SaveManager.load();
    const armorMult = 1 + (save.upgrades.armor ?? 0) * 0.12;
    RANGERS.forEach((r) => {
      const lvl = xpToLevel(save.rangerXp[r.id] ?? 0);
      this.rangerHpMap[r.id] = Math.round(r.baseHp * (1 + (lvl - 1) * 0.06) * armorMult);
    });
    const spec = RANGER_MAP[this.activeRangerId];
    this.maxHp = this.rangerHpMap[this.activeRangerId];
    this.hp = this.maxHp;
    this.zordMaxTime = 24 + (save.upgrades.zord ?? 0) * 4;
    this.tier = 1; // Start morphed into Ranger Mode for immediate hero feel
    this.energy = 60;
    this.zordCharge = this.levelSpec.isBossLevel ? 100 : 65;
    this.megazordCharge = this.levelSpec.isBossLevel ? 100 : 40;
    this.playerPos.set(0, 0, -14);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
    this.camYaw = 0;
    this.camPitch = 0.34;
    this.grounded = true;
    this.shieldTimer = 0;
    this.dashTimer = 0;
    this.lockedEnemyId = null;
    this.cooldowns = { attack: 0, heavy: 0, special: 0, ultimate: 0, transform: 0, dash: 0 };
    this.maxCooldowns.attack = spec.attackCooldown;

    this.rangerRig?.root.position.copyFrom(this.playerPos);
    this.rangerRig?.setTransformationTier(this.tier);

    this.spawnAllies();
    this.spawnWave(0);
    this.showBanner(`LEVEL ${this.levelSpec.level}: ${this.levelSpec.title.toUpperCase()}`, this.levelSpec.objective, spec.emissiveColor);
    this.perf.recordLoadDuration('lastLevelLoadMs', performance.now() - levelStartMs);
    this.emitHud();
  }

  public pauseGame() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.exitPointerLock();
      this.emitHud();
    }
  }

  public resumeGame() {
    if (this.phase === 'paused') {
      this.phase = 'playing';
      this.emitHud();
    }
  }

  public toggleMute(): boolean {
    const next = !this.sound.isMuted();
    this.sound.setMuted(next);
    const save = SaveManager.load();
    save.muted = next;
    SaveManager.save(save);
    this.emitHud();
    return next;
  }

  public triggerAction(action: 'attack' | 'heavy' | 'special' | 'ultimate' | 'transform' | 'zord' | 'megazord' | 'dash') {
    if (this.screen !== 'playing' || this.phase !== 'playing') return;
    if (action === 'attack') this.tryAttack(false);
    else if (action === 'heavy') this.tryAttack(true);
    else if (action === 'special') this.trySpecial();
    else if (action === 'ultimate') this.tryUltimate();
    else if (action === 'transform') this.tryTransform();
    else if (action === 'zord') this.trySummonZord();
    else if (action === 'megazord') this.tryCombineMegazord();
    else if (action === 'dash') this.tryDash();
  }

  private exitPointerLock() {
    if (document.pointerLockElement === this.canvas && document.exitPointerLock) {
      try {
        document.exitPointerLock();
      } catch {
        // Ignore
      }
    }
  }

  // --- Scene Setup Helpers ---

  private unregisterHeroShadowCasters() {
    if (this.env) {
      for (const m of this.activeShadowCasters) {
        this.env.shadowGenerator.removeShadowCaster(m);
      }
    }
    this.activeShadowCasters.length = 0;
  }

  private registerHeroShadowCasters(meshes: AbstractMesh[]) {
    this.unregisterHeroShadowCasters();
    if (!this.env) return;
    for (const m of meshes) {
      this.env.shadowGenerator.addShadowCaster(m);
      this.activeShadowCasters.push(m);
    }
  }

  private setupEnvironmentForWorld(worldId: LevelSpec['worldId']) {
    this.unregisterHeroShadowCasters();
    if (this.env) {
      this.env.dispose();
      this.env = null;
    }
    const world = WORLD_MAP[worldId];
    this.env = buildEnvironment(this.scene, world, this.graphicsQuality);
    if (this.rangerRig instanceof RedRangerGlbRig) {
      if (this.rangerRig.isLoaded()) {
        this.registerHeroShadowCasters(this.rangerRig.getShadowCasterMeshes());
      }
    } else if (this.rangerRig) {
      this.registerHeroShadowCasters(this.rangerRig.root.getChildMeshes());
    }
  }

  private spawnRangerRig(id: RangerId, tier: TransformationTier) {
    this.unregisterHeroShadowCasters();
    this.pendingStrikes.length = 0;
    if (this.rangerRig) {
      this.rangerRig.dispose();
      this.rangerRig = null;
    }
    const spec = RANGER_MAP[id];
    if (id === 'red') {
      this.heroLoading = true;
      const glbStartMs = performance.now();
      const glbRig = new RedRangerGlbRig(
        this.scene,
        this.graphicsQuality,
        () => {
          if (this.disposed || this.rangerRig !== glbRig) return;
          this.heroLoading = false;
          this.perf.recordLoadDuration('heroGlbLoadMs', performance.now() - glbStartMs);
          glbRig.setTransformationTier(this.tier);
          glbRig.setShieldActive(this.shieldTimer > 0);
          this.registerHeroShadowCasters(glbRig.getShadowCasterMeshes());
          this.emitHud();
        },
        () => {
          if (this.disposed || this.rangerRig !== glbRig) return;
          this.heroLoading = false;
          glbRig.dispose();
          const fallback = new RangerRig(this.scene, spec, `hero_${id}`);
          fallback.root.position.copyFrom(this.playerPos);
          fallback.root.rotation.y = this.playerYaw;
          fallback.setTransformationTier(this.tier);
          fallback.setShieldActive(this.shieldTimer > 0);
          this.rangerRig = fallback;
          this.registerHeroShadowCasters(fallback.root.getChildMeshes());
          this.emitHud();
        }
      );
      glbRig.root.position.copyFrom(this.playerPos);
      glbRig.root.rotation.y = this.playerYaw;
      glbRig.setTransformationTier(tier);
      this.rangerRig = glbRig;
      this.emitHud();
      return;
    }

    this.heroLoading = false;
    this.rangerRig = new RangerRig(this.scene, spec, `hero_${id}`);
    this.rangerRig.root.position.copyFrom(this.playerPos);
    this.rangerRig.root.rotation.y = this.playerYaw;
    this.rangerRig.setTransformationTier(tier);
    this.rangerRig.setShieldActive(this.shieldTimer > 0);
    this.registerHeroShadowCasters(this.rangerRig.root.getChildMeshes());
  }

  private spawnShowcaseZord() {
    if (this.showcaseZordRig) {
      this.showcaseZordRig.dispose();
      this.showcaseZordRig = null;
    }
    const spec = RANGER_MAP[this.activeRangerId];
    this.showcaseZordRig = buildIndividualZord(this.scene, spec.zord);
    this.showcaseZordRig.root.position = new Vector3(-5.2, 0, 10.5);
    this.showcaseZordRig.root.rotation.y = -0.35;
  }

  private dismissMechs() {
    this.isZordActive = false;
    this.isMegazordActive = false;
    this.zordTimeLeft = 0;
    if (this.zordRig) {
      this.zordRig.dispose();
      this.zordRig = null;
    }
    if (this.megazordRig) {
      this.megazordRig.dispose();
      this.megazordRig = null;
    }
    if (this.rangerRig) {
      this.rangerRig.root.setEnabled(true);
    }
    this.allies.forEach((a) => {
      a.rig.root.setEnabled(true);
      a.position.copyFrom(this.playerPos.add(new Vector3((Math.random() - 0.5) * 6, 0, -2)));
      a.rig.root.position.copyFrom(a.position);
    });
  }

  private disposeAllies() {
    this.allies.forEach((a) => a.rig.dispose());
    this.allies = [];
  }

  private spawnAllies() {
    this.disposeAllies();
    const candidates = RANGERS.filter(
      (r) => r.id !== this.activeRangerId && (r.id !== 'gold' || this.goldUnlocked) && this.rangerHpMap[r.id] > 0
    ).slice(0, 2);

    candidates.forEach((spec, i) => {
      const side = i === 0 ? -3.4 : 3.4;
      const startPos = new Vector3(this.playerPos.x + side, 0, this.playerPos.z - 1.8);
      const rig = new RangerRig(this.scene, spec, `ally_${spec.id}`);
      rig.root.position.copyFrom(startPos);
      rig.setTransformationTier(1);
      if (this.env) {
        rig.root.getChildMeshes().forEach((m) => this.env!.shadowGenerator.addShadowCaster(m));
      }
      this.allies.push({
        id: spec.id,
        rig,
        position: startPos,
        yaw: 0,
        attackCd: 0.4 + i * 0.25,
        attackTimer: 0,
        comboStep: 0,
        moveSpeed: 0,
      });
    });
  }

  private clearCombatEntities() {
    this.enemies.forEach((e) => disposeEnemy(e));
    this.enemies = [];
    this.projectiles.forEach((p) => {
      p.mesh.material?.dispose();
      p.mesh.dispose();
    });
    this.projectiles = [];
    this.orbs.forEach((o) => {
      o.mesh.material?.dispose();
      o.mesh.dispose();
    });
    this.orbs = [];
    this.drones.forEach((d) => {
      d.mesh.material?.dispose();
      d.mesh.dispose();
    });
    this.drones = [];
    this.disposeAllies();
    this.pendingStrikes.length = 0;
    this.attackTimer = 0;
    this.specialTimer = 0;
    this.ultimateTimer = 0;
    this.finisherTimer = 0;
    this.knockbackTimer = 0;
    this.morphTimer = 0;
    this.hurtTimer = 0;
    this.comboStep = 0;
    this.lastAttackComboStep = 0;
    this.lockedEnemyId = null;
  }

  // --- Wave & Objective Management ---

  private spawnWave(index: number) {
    this.waveIndex = index;
    const wave = this.levelSpec.waves[index];
    if (!wave) return;

    const spawnAtRing = (count: number, kind: 'trooper' | 'blaster' | 'assassin' | 'brute' | 'elite') => {
      for (let i = 0; i < count; i++) {
        const a = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.5;
        const r = 20 + Math.random() * 14;
        const pos = new Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
        const baseHp =
          kind === 'elite' ? 230 : kind === 'brute' ? 185 : kind === 'assassin' ? 68 : kind === 'blaster' ? 65 : 75;
        const enemy = createEnemy(this.scene, kind, pos, {
          hp: Math.round(baseHp * (1 + (this.levelSpec.level - 1) * 0.1)),
        });
        this.enemies.push(enemy);
        this.vfx.pillar(pos, kind === 'elite' ? '#38bdf8' : kind === 'assassin' ? '#f43f5e' : '#ef4444', 1.1, 14, 0.55);
      }
    };

    const assassins = wave.troopers >= 3 ? 1 : 0;
    const troopers = Math.max(1, wave.troopers - assassins);
    const elites = this.levelSpec.level >= 4 && wave.brutes >= 1 ? 1 : 0;

    spawnAtRing(troopers, 'trooper');
    spawnAtRing(assassins, 'assassin');
    spawnAtRing(wave.blasters, 'blaster');
    spawnAtRing(Math.max(0, wave.brutes - elites), 'brute');
    spawnAtRing(elites, 'elite');

    if (index === 0) {
      this.env?.spawnCrates(5);
    }

    if (wave.bossName) {
      this.sound.setMusicMode('boss');
      const bossPos = new Vector3(0, 0, 24);
      const boss = createEnemy(this.scene, 'boss', bossPos, {
        name: wave.bossName,
        hp: wave.bossHp ?? 900,
        scale: wave.bossScale ?? 2.35,
        isGiant: wave.isGiantBoss,
      });
      this.enemies.push(boss);
      this.vfx.pillar(bossPos, '#fbbf24', 3.5, 36, 1.1);
      this.vfx.shockwave(bossPos, '#ef4444', 14, 0.85, 0.55);
      this.sound.playBossWarning();
      this.shakeIntensity = 0.65;
      this.impactFlashTimer = 0.14;
      if (wave.isGiantBoss) {
        this.zordCharge = Math.max(this.zordCharge, 100);
        this.megazordCharge = Math.max(this.megazordCharge, 100);
        this.showBanner(
          `BOSS DETECTED: ${wave.bossName}`,
          'PRESS [Z] FOR ZORD OR [M] TO COMBINE MEGAZORD!',
          '#ef4444'
        );
      } else {
        this.showBanner(`ELITE CHAMPION: ${wave.bossName}`, 'Defeat the Shadow Commander!', '#f97316');
      }
    } else {
      this.sound.setMusicMode('battle');
      if (index > 0) {
        this.showBanner(`WAVE ${index + 1} OF ${this.levelSpec.waves.length}`, 'Shadow Legion reinforcements inbound!', '#38bdf8');
      }
    }

    if (wave.beaconCount && wave.beaconCount > 0 && this.env) {
      this.env.spawnBeacons(wave.beaconCount);
      this.beaconsActivated = 0;
      this.beaconsTotal = wave.beaconCount;
    } else {
      this.beaconsActivated = 0;
      this.beaconsTotal = 0;
      this.env?.spawnBeacons(0);
    }
  }

  // --- Player Actions ---

  private getRangerLevel(id: RangerId = this.activeRangerId): number {
    const save = SaveManager.load();
    return xpToLevel(save.rangerXp[id] ?? 0);
  }

  private getRangerMaxHp(id: RangerId = this.activeRangerId): number {
    const save = SaveManager.load();
    const lvl = xpToLevel(save.rangerXp[id] ?? 0);
    const armorMult = 1 + (save.upgrades.armor ?? 0) * 0.12;
    return Math.round(RANGER_MAP[id].baseHp * (1 + (lvl - 1) * 0.06) * armorMult);
  }

  private getRangerDamageMult(id: RangerId = this.activeRangerId): number {
    const save = SaveManager.load();
    const lvl = xpToLevel(save.rangerXp[id] ?? 0);
    const weaponMult = 1 + (save.upgrades.weapon ?? 0) * 0.1;
    return (1 + (lvl - 1) * 0.05) * weaponMult;
  }

  private getZordChargeMult(): number {
    const save = SaveManager.load();
    return 1 + (save.upgrades.zord ?? 0) * 0.12;
  }

  private switchRanger(id: RangerId) {
    if (id === this.activeRangerId) return;
    if (id === 'gold' && !this.goldUnlocked) return;
    if (this.rangerHpMap[id] <= 0) {
      this.showBanner(`${RANGER_MAP[id].name.toUpperCase()} UNAVAILABLE`, 'Use Pink Ranger heal or wait for next mission', '#ef4444');
      return;
    }
    if (this.isZordActive || this.isMegazordActive) {
      this.dismissMechs();
    }

    this.rangerHpMap[this.activeRangerId] = this.hp;
    this.activeRangerId = id;
    const spec = RANGER_MAP[id];
    this.maxHp = this.getRangerMaxHp(id);
    this.hp = Math.min(this.maxHp, this.rangerHpMap[id]);
    this.maxCooldowns.attack = spec.attackCooldown;
    this.spawnRangerRig(id, this.tier);
    this.spawnAllies();
    this.sound.playSwitch();
    this.vfx.shockwave(this.playerPos, spec.emissiveColor, 5, 0.38, 0.28);
    this.vfx.pillar(this.playerPos, spec.emissiveColor, 1.4, 14, 0.4);
    this.showBanner(`${spec.name.toUpperCase()} ACTIVE`, spec.weaponName, spec.emissiveColor);
    this.emitHud();
  }

  private tryJump() {
    if (!this.grounded) return;
    this.playerVel.y = this.isMegazordActive ? 14 : this.isZordActive ? 12.5 : 11.8;
    this.grounded = false;
    this.sound.playJump();
    this.vfx.shockwave(this.playerPos, RANGER_MAP[this.activeRangerId].emissiveColor, 2.2, 0.25, 0.14);
  }

  private tryDash() {
    if (this.cooldowns.dash > 0 || this.dashTimer > 0 || this.morphTimer > 0 || this.finisherTimer > 0) return;
    let ix = 0;
    let iz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

    if (ix !== 0 || iz !== 0) {
      const forward = new Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
      const right = new Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      this.dashDir = forward.scale(iz).add(right.scale(ix)).normalize();
    } else {
      this.dashDir = new Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    }

    this.dashTimer = 0.22;
    this.attackTimer = 0;
    this.pendingStrikes.length = 0;
    this.cooldowns.dash = this.maxCooldowns.dash;
    this.sound.playJump();
    this.vfx.shockwave(this.playerPos, RANGER_MAP[this.activeRangerId].emissiveColor, 3.6, 0.25, 0.22);
    this.vfx.sparkBurst(this.playerPos.add(new Vector3(0, 1.0, 0)), RANGER_MAP[this.activeRangerId].emissiveColor, 6);
  }

  private toggleLockOn() {
    if (this.enemies.length === 0) {
      this.lockedEnemyId = null;
      return;
    }
    if (this.lockedEnemyId !== null) {
      this.lockedEnemyId = null;
      this.showBanner('LOCK-ON RELEASED', 'Free camera active', '#94a3b8');
      return;
    }
    // Prefer giant boss, otherwise nearest enemy
    const boss = this.enemies.find((e) => e.kind === 'boss');
    if (boss) {
      this.lockedEnemyId = boss.id;
      this.showBanner(`LOCKED: ${boss.name}`, 'Press [F] or [Tab] to release', '#fbbf24');
      return;
    }
    let nearest = this.enemies[0];
    let bestD = Vector3.Distance(this.playerPos, nearest.position);
    for (const e of this.enemies) {
      const d = Vector3.Distance(this.playerPos, e.position);
      if (d < bestD) {
        bestD = d;
        nearest = e;
      }
    }
    this.lockedEnemyId = nearest.id;
    this.showBanner(`LOCKED: ${nearest.name.toUpperCase()}`, 'Press [F] or [Tab] to release', '#38bdf8');
  }

  private tryInteract() {
    if (!this.env) return;
    for (const b of this.env.beacons) {
      if (b.activated) continue;
      if (Vector3.Distance(this.playerPos, b.position) < 5.5) {
        b.activated = true;
        this.beaconsActivated++;
        const mat = b.crystal.material as StandardMaterial;
        mat.diffuseColor = Color3.FromHexString('#22c55e');
        mat.emissiveColor = Color3.FromHexString('#22c55e').scale(2.0);
        b.light.diffuse = Color3.FromHexString('#22c55e');

        this.energy = Math.min(this.maxEnergy, this.energy + 35);
        this.zordCharge = Math.min(100, this.zordCharge + 25);
        this.megazordCharge = Math.min(100, this.megazordCharge + 25);
        this.hp = Math.min(this.maxHp, this.hp + 20);
        this.score += 250;
        this.sound.playBeacon();
        this.vfx.pillar(b.position, '#22c55e', 2.0, 22, 0.7);
        this.showBanner('BEACON SYNCHRONIZED', '+35 Morph Energy · +25% Zord Charge', '#22c55e');
        return;
      }
    }
  }

  private tryTransform() {
    if (this.cooldowns.transform > 0 || this.isZordActive || this.isMegazordActive) return;
    const nextTier: TransformationTier = this.tier >= 3 ? 1 : ((this.tier + 1) as TransformationTier);
    const cost = TRANSFORMATION_ENERGY_COST[nextTier];

    if (this.energy < cost && nextTier > 1) {
      this.showBanner('MORE MORPH ENERGY NEEDED', `Requires ${cost} Energy for ${TRANSFORMATION_NAMES[nextTier]} Mode`, '#f59e0b');
      return;
    }

    if (nextTier > 1) {
      this.energy = Math.max(0, this.energy - cost * 0.45);
    }
    this.tier = nextTier;
    this.cooldowns.transform = this.maxCooldowns.transform;
    this.morphTimer = 0.85;
    this.phase = 'morphing';
    this.rangerRig?.setTransformationTier(nextTier);

    const spec = RANGER_MAP[this.activeRangerId];
    this.sound.playTransform(nextTier);
    this.impactFlashTimer = 0.14;
    this.speedLinesTimer = 0.55;
    this.vfx.pillar(this.playerPos, spec.emissiveColor, 2.5 + nextTier * 0.5, 32, 0.9);
    this.vfx.shockwave(this.playerPos, spec.emissiveColor, 8 + nextTier * 2, 0.65, 0.4);
    this.shakeIntensity = 0.25 + nextTier * 0.08;
    this.showBanner(`${TRANSFORMATION_NAMES[nextTier]} MODE!`, `${spec.name} power escalated`, spec.emissiveColor);
    this.damageEnemiesInRadius(this.playerPos, 6 + nextTier * 2, 18 * nextTier, true, 'special', false);
  }

  private trySummonZord() {
    if (this.isZordActive || this.isMegazordActive) return;
    if (this.zordCharge < 100) {
      this.showBanner('ZORD CHARGING', `${Math.round(this.zordCharge)}% — Defeat foes & activate beacons!`, '#f59e0b');
      return;
    }
    this.zordCharge = 0;
    this.isZordActive = true;
    this.zordTimeLeft = this.zordMaxTime;
    this.summonTimer = 0.9;
    this.phase = 'summoning';

    const spec = RANGER_MAP[this.activeRangerId];
    const zordStartMs = performance.now();
    this.zordRig = buildIndividualZord(this.scene, spec.zord);
    this.perf.recordLoadDuration('zordLoadMs', performance.now() - zordStartMs);
    this.zordRig.root.position = new Vector3(this.playerPos.x, 18, this.playerPos.z);
    this.zordRig.root.rotation.y = this.playerYaw;
    this.rangerRig?.root.setEnabled(false);

    this.sound.playZordSummon();
    this.impactFlashTimer = 0.15;
    this.speedLinesTimer = 0.6;
    this.vfx.pillar(this.playerPos, spec.zord.emissiveColor, 4.2, 40, 1.1);
    this.vfx.shockwave(this.playerPos, spec.zord.emissiveColor, 16, 0.85, 0.55);
    this.shakeIntensity = 0.75;
    this.showBanner(`${spec.zord.name.toUpperCase()} ONLINE!`, `${spec.zord.weaponName} engaged`, spec.zord.emissiveColor);
    this.damageEnemiesInRadius(this.playerPos, 14, 95, true, 'zord');
  }

  private tryCombineMegazord() {
    if (this.isMegazordActive) return;
    if (this.megazordCharge < 100) {
      this.showBanner('MEGAZORD CHARGING', `${Math.round(this.megazordCharge)}% — Keep fighting to combine all 5 Zords!`, '#38bdf8');
      return;
    }
    if (this.zordRig) {
      this.zordRig.dispose();
      this.zordRig = null;
    }
    const save = SaveManager.load();
    this.megazordCharge = 0;
    this.zordCharge = 0;
    this.isZordActive = true;
    this.isMegazordActive = true;
    this.zordTimeLeft = 28 + (save.upgrades.zord ?? 0) * 4;
    this.combineTimer = 1.25;
    this.phase = 'combining';
    this.impactFlashTimer = 0.22;
    this.speedLinesTimer = 0.95;

    const megaStartMs = performance.now();
    this.megazordRig = buildMegazord(this.scene);
    this.perf.recordLoadDuration('megazordLoadMs', performance.now() - megaStartMs);
    this.megazordRig.root.position = this.playerPos.clone();
    this.megazordRig.root.rotation.y = this.playerYaw;
    this.rangerRig?.root.setEnabled(false);

    // Sync AI ally Rangers into the Megazord combine beams!
    this.allies.forEach((a) => {
      this.vfx.beam(a.position.add(new Vector3(0, 1.5, 0)), this.playerPos.add(new Vector3(0, 8, 0)), RANGER_MAP[a.id].emissiveColor, 0.9, 0.95);
      a.rig.root.setEnabled(false);
    });

    this.sound.playMegazordCombine();
    this.vfx.megazordCombineBeams(this.playerPos);
    this.shakeIntensity = 1.1;
    this.hp = Math.min(this.maxHp, this.hp + 45);
    this.showBanner('MEGAZORD ONLINE!', 'All 5 Zords Combined — Power Sword Armed!', '#fef08a');
    this.damageEnemiesInRadius(this.playerPos, 18, 150, true, 'megazord');
  }

  private tryAttack(heavy: boolean) {
    if (this.finisherTimer > 0 || this.morphTimer > 0) return;
    if (heavy && this.cooldowns.heavy > 0) return;
    if (!heavy && this.cooldowns.attack > 0) return;

    const spec = RANGER_MAP[this.activeRangerId];
    const mult = TRANSFORMATION_MULTIPLIERS[this.tier];
    const forward = new Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));

    if (this.isMegazordActive) {
      this.comboStep = (this.comboStep + 1) % 3;
      this.comboResetTimer = 1.4;
      this.cooldowns.attack = heavy ? 0.95 : 0.52;
      this.cooldowns.heavy = heavy ? 1.2 : this.cooldowns.heavy;
      this.mechAttackTimer = this.mechAttackDuration;
      this.sound.playHeavy();
      const strikePos = this.playerPos.add(forward.scale(8.0));
      if (this.comboStep === 2 || heavy) {
        this.vfx.animeCrossSlash(strikePos, this.playerYaw, '#facc15', heavy ? 9.5 : 8.0);
        this.impactFlashTimer = 0.08;
      } else {
        this.vfx.slashArc(strikePos, this.playerYaw, '#facc15', 7.4, 0.34);
      }
      this.vfx.shockwave(strikePos, heavy ? '#f97316' : '#38bdf8', heavy ? 14 : 10, 0.45, 0.46);
      this.shakeIntensity = heavy ? 0.58 : 0.32;
      this.damageEnemiesInRadius(strikePos, heavy ? 14 : 10.5, heavy ? 195 : 112 + this.comboStep * 24, heavy || this.comboStep === 2, 'megazord');
      return;
    }

    if (this.isZordActive) {
      this.cooldowns.attack = heavy ? 0.85 : 0.48;
      this.cooldowns.heavy = heavy ? 1.1 : this.cooldowns.heavy;
      this.mechAttackTimer = 0.5;
      const targetEnd = this.playerPos.add(new Vector3(0, 3.2, 0)).add(forward.scale(26));
      this.sound.playSpecial();
      this.vfx.beam(
        this.playerPos.add(new Vector3(0, 3.8, 0)).add(forward.scale(2.5)),
        targetEnd,
        spec.zord.emissiveColor,
        heavy ? 1.5 : 0.9,
        0.35
      );
      this.shakeIntensity = heavy ? 0.42 : 0.2;
      if (heavy) {
        const stompPos = this.playerPos.add(forward.scale(5));
        this.vfx.shockwave(stompPos, spec.zord.emissiveColor, 11, 0.5, 0.4);
        this.damageEnemiesInRadius(stompPos, 11, 115, true, 'zord');
      } else {
        this.spawnProjectile(this.playerPos.add(new Vector3(0, 3.4, 0)).add(forward.scale(3)), forward.scale(38), true, 68, spec.zord.emissiveColor, 1.3);
      }
      return;
    }

    // Aerial Slam Attack when attacking airborne!
    if (!this.grounded && !spec.isRanged) {
      const dmg = Math.round(spec.heavyDamage * 1.15 * mult.damage * this.getRangerDamageMult());
      this.attackIsHeavy = true;
      this.attackDuration = 0.44;
      this.attackTimer = 0.44;
      this.cooldowns.attack = 0.5;
      if (this.playerPos.y > 0.8) {
        this.playerVel.y = -34;
        this.aerialSlamPending = true;
        this.aerialSlamDamage = dmg;
      } else {
        this.playerPos.y = 0;
        this.playerVel.y = 0;
        this.grounded = true;
        this.triggerAerialSlamImpact(dmg, spec.emissiveColor);
      }
      return;
    }

    // Standard Ranger combat
    const currentStep = this.comboStep;
    this.lastAttackComboStep = currentStep;
    this.attackIsHeavy = heavy;
    this.attackDuration = heavy ? 0.54 : spec.attackCooldown * 0.98;
    this.attackTimer = this.attackDuration;
    this.cooldowns.attack = heavy ? 0.56 : spec.attackCooldown;
    if (heavy) this.cooldowns.heavy = this.maxCooldowns.heavy;

    if (!heavy) {
      this.comboStep = (currentStep + 1) % 3;
      this.comboResetTimer = 1.25;
    }

    const dmg = Math.round(
      (heavy ? spec.heavyDamage : spec.attackDamage) *
        mult.damage *
        this.getRangerDamageMult() *
        (1 + currentStep * 0.14)
    );

    if (spec.isRanged && !heavy) {
      this.sound.playAttack(currentStep, true);
      const start = this.playerPos.add(new Vector3(0, 1.5, 0)).add(forward.scale(1.1));
      this.spawnProjectile(start, forward.scale(34), true, dmg, spec.emissiveColor, 0.95);
      return;
    }

    if (spec.id === 'red' && !this.isZordActive && !this.isMegazordActive) {
      // Trigger dramatic SwordFinisher clip on heavy strike near a staggered foe or weakened boss
      const nearFinisherTarget =
        heavy &&
        this.enemies.some((e) => {
          const d = Vector3.Distance(this.playerPos, e.position);
          return d <= 9.0 + e.radius && (e.staggerTimer > 0 || (e.kind === 'boss' && e.hp / e.maxHp <= 0.25));
        });

      if (nearFinisherTarget) {
        this.finisherTimer = 0.85;
        this.cooldowns.attack = 0.82;
        this.pendingStrikes.push({
          timer: 0.34,
          kind: 'finisher',
          dmg: Math.round(dmg * 1.45),
          range: 8.8,
          knockback: true,
          color: '#fde047',
          comboStep: 2,
          forwardOffset: 2.8,
        });
        this.playerPos.addInPlace(forward.scale(0.8));
      } else if (heavy) {
        this.pendingStrikes.push({
          timer: 0.22,
          kind: 'heavy',
          dmg,
          range: 6.8,
          knockback: true,
          color: spec.emissiveColor,
          comboStep: 2,
          forwardOffset: 2.8,
        });
        this.playerPos.addInPlace(forward.scale(0.65));
      } else {
        const hitDelay = currentStep === 2 ? this.attackDuration * 0.36 : this.attackDuration * 0.32;
        this.pendingStrikes.push({
          timer: hitDelay,
          kind: 'light',
          dmg,
          range: spec.attackRange * (currentStep === 2 ? 1.25 : 1.0),
          knockback: currentStep === 2,
          color: spec.emissiveColor,
          comboStep: currentStep,
          forwardOffset: 2.2,
        });
        this.playerPos.addInPlace(forward.scale(currentStep === 2 ? 0.72 : 0.45));
      }
      return;
    }

    if (heavy) {
      this.sound.playHeavy();
      const slamPos = this.playerPos.add(forward.scale(2.8));
      this.vfx.shockwave(slamPos, spec.emissiveColor, 6.8, 0.42, 0.36);
      this.vfx.animeCrossSlash(this.playerPos, this.playerYaw, spec.emissiveColor, 4.6);
      this.shakeIntensity = 0.28;
      this.damageEnemiesInRadius(slamPos, 6.8, dmg, true, 'heavy');
    } else {
      this.sound.playAttack(currentStep, false);
      const hitPos = this.playerPos.add(forward.scale(2.2));
      this.vfx.slashArc(this.playerPos, this.playerYaw, spec.emissiveColor, 3.2 + (currentStep === 2 ? 1.2 : 0), 0.2);
      this.damageEnemiesInRadius(hitPos, spec.attackRange * (currentStep === 2 ? 1.25 : 1.0), dmg, currentStep === 2, 'light');
      this.playerPos.addInPlace(forward.scale(0.55));
    }
  }

  private spawnShockDrones() {
    this.drones.forEach((d) => {
      d.mesh.material?.dispose();
      d.mesh.dispose();
    });
    this.drones = [];
    for (let i = 0; i < 2; i++) {
      const drone = MeshBuilder.CreatePolyhedron(`drone_${i}`, { type: 1, size: 0.42 }, this.scene);
      const mat = new StandardMaterial(`drone_mat_${i}`, this.scene);
      const c = Color3.FromHexString('#38bdf8');
      mat.diffuseColor = c;
      mat.emissiveColor = c.scale(2.4);
      drone.material = mat;
      this.drones.push({ mesh: drone, angle: i * Math.PI, life: 6.5, fireCd: 0.25 });
    }
  }

  private trySpecial() {
    if (this.cooldowns.special > 0) return;
    if (this.energy < 20 && !this.isZordActive) {
      this.showBanner('LOW MORPH ENERGY', 'Requires 20 Energy for Special', '#f59e0b');
      return;
    }
    const spec = RANGER_MAP[this.activeRangerId];
    this.cooldowns.special = this.maxCooldowns.special;
    if (!this.isZordActive) this.energy = Math.max(0, this.energy - 20);

    const mult =
      TRANSFORMATION_MULTIPLIERS[this.tier].damage *
      this.getRangerDamageMult() *
      (this.isMegazordActive ? 2.2 : this.isZordActive ? 1.6 : 1);
    const baseDmg = Math.round(74 * mult);
    this.sound.playSpecial();
    this.shakeIntensity = 0.35;

    if (spec.id === 'red') {
      // Inferno Wave: trigger SpecialAttack clip and fire blazing volley at swing apex
      this.specialTimer = 0.65;
      this.showBanner('INFERNO WAVE', 'Triple blazing slash volley!', spec.emissiveColor);
      if (!this.isZordActive && !this.isMegazordActive) {
        this.pendingStrikes.push({
          timer: 0.22,
          kind: 'special',
          dmg: baseDmg,
          range: 6.5,
          knockback: true,
          color: '#ff5522',
          comboStep: 2,
          forwardOffset: 0,
        });
      } else {
        [-0.36, 0, 0.36].forEach((offset) => {
          const yaw = this.playerYaw + offset;
          const dir = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
          this.spawnProjectile(
            this.playerPos.add(new Vector3(0, 1.5, 0)).add(dir.scale(1.6)),
            dir.scale(28),
            true,
            Math.round(baseDmg * 1.15),
            '#ff5522',
            1.25
          );
        });
        this.vfx.slashArc(this.playerPos, this.playerYaw, '#ff5522', 6.5, 0.35);
        this.damageEnemiesInRadius(this.playerPos, 6.5, Math.round(baseDmg * 0.65), true, this.isZordActive ? 'zord' : 'special');
      }
    } else if (spec.id === 'blue') {
      // Aegis Barrier + 2 Orbiting Arc Shock Drones
      this.shieldTimer = 6.0;
      this.rangerRig?.setShieldActive(true);
      this.spawnShockDrones();
      this.vfx.shockwave(this.playerPos, '#38bdf8', 9.5, 0.48, 0.38);
      this.damageEnemiesInRadius(this.playerPos, 9.5, Math.round(baseDmg * 0.7), true, 'special');
      this.showBanner('AEGIS BARRIER + DRONES', 'Shield online · 2 Shock Drones deployed!', spec.emissiveColor);
    } else if (spec.id === 'yellow') {
      // Tempest Dash: chain lightning blitz across up to 4 enemies
      const sorted = [...this.enemies]
        .sort((a, b) => Vector3.Distance(this.playerPos, a.position) - Vector3.Distance(this.playerPos, b.position))
        .slice(0, 4);
      let prev = this.playerPos.add(new Vector3(0, 1.6, 0));
      if (sorted.length > 0) {
        for (const target of sorted) {
          const idx = this.enemies.indexOf(target);
          if (idx === -1) continue;
          const end = target.position.add(new Vector3(0, 1.6 * target.scale, 0));
          this.vfx.beam(prev, end, '#facc15', 0.48, 0.38);
          this.vfx.sparkBurst(end, '#fef08a', 7);
          prev = end;
          this.applyDamageToEnemy(target, idx, Math.round(baseDmg * 1.15), true);
        }
        const last = sorted[sorted.length - 1];
        this.playerPos.x = last.position.x - Math.sin(this.playerYaw) * 2.2;
        this.playerPos.z = last.position.z - Math.cos(this.playerYaw) * 2.2;
      } else {
        const fwd = new Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
        this.playerPos.addInPlace(fwd.scale(7));
        this.vfx.shockwave(this.playerPos, '#facc15', 8, 0.38, 0.3);
      }
      this.dashTimer = 0.25;
      this.showBanner('TEMPEST DASH', 'Chain lightning blitz!', spec.emissiveColor);
    } else if (spec.id === 'black') {
      // Tectonic Slam: seismic leap + massive shockwave knockback
      this.playerVel.y = 9.5;
      this.grounded = false;
      this.vfx.shockwave(this.playerPos, '#fb923c', 15, 0.65, 0.58);
      this.vfx.pillar(this.playerPos, '#f59e0b', 3.4, 16, 0.5);
      this.shakeIntensity = 0.65;
      this.damageEnemiesInRadius(this.playerPos, 15, Math.round(baseDmg * 1.4), true, 'special');
      this.showBanner('TECTONIC SLAM', 'Heavy seismic shockwave!', spec.emissiveColor);
    } else if (spec.id === 'pink') {
      // Sanctuary Pulse: team heal + 5 starlight bolts aimed at nearby foes
      const healAmt = Math.round(this.maxHp * 0.38);
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      RANGERS.forEach((r) => {
        const max = this.getRangerMaxHp(r.id);
        this.rangerHpMap[r.id] = Math.min(max, this.rangerHpMap[r.id] + Math.round(max * 0.28));
      });
      this.addFloatingText(this.playerPos.add(new Vector3(0, 2.8, 0)), `+${healAmt} HP`, '#22c55e', true);
      this.vfx.shockwave(this.playerPos, '#f472b6', 11, 0.55, 0.38);
      const targets = [...this.enemies].sort(
        (a, b) => Vector3.Distance(this.playerPos, a.position) - Vector3.Distance(this.playerPos, b.position)
      );
      for (let i = 0; i < 5; i++) {
        let dir: Vector3;
        if (targets[i % Math.max(1, targets.length)]) {
          const t = targets[i % targets.length];
          dir = t.position.subtract(this.playerPos);
          dir.y = 0;
          dir = dir.lengthSquared() > 0.01 ? dir.normalize() : new Vector3(0, 0, 1);
        } else {
          const a = (i / 5) * Math.PI * 2;
          dir = new Vector3(Math.sin(a), 0, Math.cos(a));
        }
        this.spawnProjectile(
          this.playerPos.add(new Vector3(0, 1.8, 0)).add(dir.scale(1.4)),
          dir.scale(30),
          true,
          Math.round(baseDmg * 0.8),
          '#f472b6',
          1.45
        );
      }
      this.showBanner('SANCTUARY PULSE', 'Team healed + Starlight Volley!', spec.emissiveColor);
    } else {
      // Gold: Crown Judgment — 5 orbital solar pillars + shield + energy refill
      this.shieldTimer = 4.0;
      this.rangerRig?.setShieldActive(true);
      this.energy = Math.min(this.maxEnergy, this.energy + 35);
      const targets = [...this.enemies].slice(0, 5);
      if (targets.length > 0) {
        targets.forEach((t) => {
          const idx = this.enemies.indexOf(t);
          this.vfx.pillar(t.position, '#fde047', 2.4, 34, 0.75);
          this.vfx.explosion(t.position.add(new Vector3(0, 1.2, 0)), '#fbbf24', 4.5, 0.45);
          if (idx !== -1) this.applyDamageToEnemy(t, idx, Math.round(baseDmg * 1.45), true);
        });
      } else {
        this.vfx.pillar(this.playerPos, '#fde047', 3.4, 36, 0.75);
      }
      this.showBanner('CROWN JUDGMENT', 'Solar orbital pillars unleashed!', spec.emissiveColor);
    }
  }

  private tryUltimate() {
    if (this.cooldowns.ultimate > 0) return;
    if (this.energy < 40 && !this.isMegazordActive) {
      this.showBanner('LOW MORPH ENERGY', 'Requires 40 Energy for Ultimate', '#f59e0b');
      return;
    }
    const spec = RANGER_MAP[this.activeRangerId];
    this.cooldowns.ultimate = this.maxCooldowns.ultimate;
    if (!this.isMegazordActive) this.energy = Math.max(0, this.energy - 40);

    const dmg = Math.round(
      165 *
        TRANSFORMATION_MULTIPLIERS[this.tier].damage *
        this.getRangerDamageMult() *
        (this.isMegazordActive ? 2.4 : 1)
    );
    this.sound.playUltimate();
    this.ultimateTimer = 0.95;
    this.impactFlashTimer = 0.16;
    this.speedLinesTimer = 0.65;
    this.showBanner(
      this.isMegazordActive ? 'MEGAZORD FINAL SLASH!' : spec.ultimateName.toUpperCase() + '!',
      'ULTIMATE FINISHER',
      '#fef08a'
    );

    if (spec.id === 'red' && !this.isZordActive && !this.isMegazordActive) {
      // Align pillar, cross-slash, beams, and damage with UltimateAttack clip impact window
      this.pendingStrikes.push({
        timer: 0.38,
        kind: 'ultimate',
        dmg,
        range: 22,
        knockback: true,
        color: spec.emissiveColor,
        comboStep: 2,
        forwardOffset: 0,
      });
      return;
    }

    this.shakeIntensity = 0.9;
    this.vfx.pillar(this.playerPos, spec.emissiveColor, 5.4, 44, 1.2);
    this.vfx.shockwave(this.playerPos, '#fef08a', 22, 0.9, 0.72);
    this.vfx.animeCrossSlash(this.playerPos, this.playerYaw, spec.emissiveColor, this.isMegazordActive ? 12 : 7);
    this.damageEnemiesInRadius(this.playerPos, 22, dmg, true, this.isMegazordActive ? 'megazord' : 'ultimate');
    this.enemies.forEach((e) => {
      this.vfx.beam(this.playerPos.add(new Vector3(0, 12, 0)), e.position.add(new Vector3(0, 1.5, 0)), spec.emissiveColor, 0.95, 0.48);
    });
  }

  private triggerAerialSlamImpact(dmg: number, color: string) {
    this.sound.playHeavy();
    this.shakeIntensity = 0.42;
    this.vfx.shockwave(this.playerPos, color, 9, 0.45, 0.4);
    this.vfx.animeCrossSlash(this.playerPos, this.playerYaw, color, 5.2);
    this.damageEnemiesInRadius(this.playerPos, 9, dmg, true, 'aerial');
    this.addFloatingText(this.playerPos.add(new Vector3(0, 2.8, 0)), 'AERIAL SLAM!', color, true);
  }

  private updatePendingStrikes(dt: number) {
    for (let i = this.pendingStrikes.length - 1; i >= 0; i--) {
      const s = this.pendingStrikes[i];
      s.timer -= dt;
      if (s.timer > 0) continue;
      this.pendingStrikes.splice(i, 1);

      const fwdX = Math.sin(this.playerYaw);
      const fwdZ = Math.cos(this.playerYaw);
      this._tmpStrikePos.set(
        this.playerPos.x + fwdX * s.forwardOffset,
        this.playerPos.y,
        this.playerPos.z + fwdZ * s.forwardOffset
      );

      // Anchor sparks to live Hand_R weapon socket when Red Ranger GLB is active
      const hasSocket =
        this.rangerRig instanceof RedRangerGlbRig &&
        this.rangerRig.getWeaponWorldPosition(this._tmpWeaponPos);

      if (s.kind === 'light') {
        this.sound.playAttack(s.comboStep, false);
        this.vfx.slashArc(this.playerPos, this.playerYaw, s.color, 3.2 + (s.comboStep === 2 ? 1.2 : 0), 0.2);
        if (hasSocket) {
          this.vfx.sparkBurst(this._tmpWeaponPos, s.color, s.comboStep === 2 ? 7 : 4);
        }
        this.damageEnemiesInRadius(this._tmpStrikePos, s.range, s.dmg, s.knockback, 'light');
      } else if (s.kind === 'heavy') {
        this.sound.playHeavy();
        this.vfx.shockwave(this._tmpStrikePos, s.color, 6.8, 0.42, 0.36);
        this.vfx.animeCrossSlash(this.playerPos, this.playerYaw, s.color, 4.6);
        if (hasSocket) {
          this.vfx.sparkBurst(this._tmpWeaponPos, '#fde047', 9);
        }
        this.shakeIntensity = 0.28;
        this.damageEnemiesInRadius(this._tmpStrikePos, s.range, s.dmg, true, 'heavy');
      } else if (s.kind === 'finisher') {
        this.sound.playUltimate();
        this.impactFlashTimer = 0.14;
        this.speedLinesTimer = 0.52;
        this.shakeIntensity = 0.56;
        this.vfx.shockwave(this._tmpStrikePos, '#fde047', 9.2, 0.52, 0.48);
        this.vfx.animeCrossSlash(this._tmpStrikePos, this.playerYaw, '#ff5522', 6.4);
        if (hasSocket) {
          this.vfx.sparkBurst(this._tmpWeaponPos, '#fef08a', 12);
        }
        this.damageEnemiesInRadius(this._tmpStrikePos, s.range, s.dmg, true, 'ultimate');
        this.addFloatingText(this.playerPos.add(new Vector3(0, 3.0, 0)), 'SWORD FINISHER!', '#fde047', true);
      } else if (s.kind === 'special') {
        // Red Ranger Inferno Wave: triple blazing projectiles + wide flame arc
        [-0.36, 0, 0.36].forEach((offset) => {
          const yaw = this.playerYaw + offset;
          const dir = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
          const origin = hasSocket
            ? this._tmpWeaponPos.clone()
            : this.playerPos.add(new Vector3(0, 1.5, 0)).add(dir.scale(1.6));
          this.spawnProjectile(origin, dir.scale(28), true, Math.round(s.dmg * 1.15), s.color, 1.25);
        });
        this.vfx.slashArc(this.playerPos, this.playerYaw, s.color, 6.5, 0.35);
        this.shakeIntensity = 0.35;
        this.damageEnemiesInRadius(this.playerPos, s.range, Math.round(s.dmg * 0.65), true, 'special');
      } else if (s.kind === 'ultimate') {
        this.shakeIntensity = 0.9;
        this.vfx.pillar(this.playerPos, s.color, 5.4, 44, 1.2);
        this.vfx.shockwave(this.playerPos, '#fef08a', 22, 0.9, 0.72);
        this.vfx.animeCrossSlash(this.playerPos, this.playerYaw, s.color, 7);
        this.damageEnemiesInRadius(this.playerPos, s.range, s.dmg, true, 'ultimate');
        this.enemies.forEach((e) => {
          this.vfx.beam(this.playerPos.add(new Vector3(0, 12, 0)), e.position.add(new Vector3(0, 1.5, 0)), s.color, 0.95, 0.48);
        });
      }
    }
  }

  private spawnProjectile(pos: Vector3, vel: Vector3, fromPlayer: boolean, damage: number, color: string, life = 1.4) {
    const sphere = MeshBuilder.CreateSphere('proj', { diameter: fromPlayer ? 0.52 : 0.46, segments: 8 }, this.scene);
    sphere.position = pos.clone();
    const mat = new StandardMaterial('proj_mat', this.scene);
    const c = Color3.FromHexString(color);
    mat.diffuseColor = c;
    mat.emissiveColor = c.scale(2.5);
    mat.disableLighting = true;
    sphere.material = mat;
    this.projectiles.push({ mesh: sphere, position: pos.clone(), velocity: vel, fromPlayer, damage, color, life });
  }

  private damageEnemiesInRadius(
    center: Vector3,
    radius: number,
    amount: number,
    knockback: boolean,
    category: EnvironmentDamageCategory = 'light',
    affectEnvironment = true
  ) {
    if (affectEnvironment) this.env?.damage(center, radius, amount, category);
    let hitAny = false;
    // Also shatter destructible Energon crates inside the arena!
    if (this.env) {
      for (const c of this.env.crates) {
        if (!c.alive) continue;
        const d = Vector3.Distance(new Vector3(center.x, 0, center.z), new Vector3(c.position.x, 0, c.position.z));
        if (d <= radius + 1.1) {
          c.hp -= amount;
          this.vfx.sparkBurst(c.position, '#38bdf8', 6);
          if (c.hp <= 0) {
            c.alive = false;
            c.mesh.setEnabled(false);
            this.vfx.explosion(c.position, '#38bdf8', 3.4, 0.36);
            this.env?.impact(c.position, 2.8, 1.15);
            this.score += 100;
            this.spawnOrb(new Vector3(c.position.x, 0, c.position.z), Math.random() < 0.45 ? 'energy' : Math.random() < 0.7 ? 'heal' : 'zord');
          }
        }
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dist = Vector3.Distance(
        new Vector3(center.x, 0, center.z),
        new Vector3(e.position.x, 0, e.position.z)
      );
      if (dist <= radius + e.radius) {
        this.applyDamageToEnemy(e, i, amount, knockback);
        hitAny = true;
      }
    }
    if (hitAny && knockback) {
      this.hitstopTimer = 0.05;
    }
  }

  private applyDamageToEnemy(e: EnemyEntity, idx: number, amount: number, crit: boolean) {
    const isStaggered = e.staggerTimer > 0;
    const dmg = Math.max(1, Math.round(amount * (isStaggered ? 1.45 : 1.0) * (0.92 + Math.random() * 0.16)));
    e.hp -= dmg;
    e.hurtTimer = 0.16;
    e.hitFlashMat.baseColor = new Color3(1, 1, 1);

    // Poise / Stagger Break System!
    if (!isStaggered) {
      const poiseDmg = crit ? 46 : 16;
      e.poise = Math.max(0, e.poise - poiseDmg);
      if (e.poise <= 0) {
        e.staggerTimer = e.kind === 'boss' ? 3.2 : 2.2;
        e.windupTimer = 0;
        e.telegraphRing.setEnabled(false);
        this.impactFlashTimer = Math.max(this.impactFlashTimer, 0.08);
        this.addFloatingText(e.position.add(new Vector3(0, 3.2 * e.scale, 0)), 'STAGGERED!', '#38bdf8', true);
      }
    }

    this.combo++;
    this.comboTimer = 3.8;
    this.score += dmg * (1 + Math.min(4, Math.floor(this.combo / 5)));
    this.energy = Math.min(this.maxEnergy, this.energy + (crit ? 6 : 3.5));
    const zMult = this.getZordChargeMult();
    this.zordCharge = Math.min(100, this.zordCharge + (e.kind === 'boss' ? 4.5 : 3.2) * zMult);
    this.megazordCharge = Math.min(100, this.megazordCharge + (e.kind === 'boss' ? 4.2 : 2.6) * zMult);

    this.sound.playHit(crit || isStaggered);
    this.env?.impact(e.position, Math.min(5.2, 1.35 + amount * 0.018), crit || isStaggered ? 1.35 : 0.85);
    this.vfx.sparkBurst(e.position.add(new Vector3(0, 1.5 * e.scale, 0)), crit || isStaggered ? '#fde047' : '#fb923c', crit ? 8 : 4);
    this.addFloatingText(
      e.position.add(new Vector3(0, 2.5 * e.scale, 0)),
      `${dmg}${crit || isStaggered ? '!' : ''}`,
      isStaggered ? '#38bdf8' : crit ? '#fde047' : '#ffffff',
      crit || isStaggered
    );

    if (crit && e.kind !== 'boss') {
      const push = e.position.subtract(this.playerPos);
      push.y = 0;
      if (push.lengthSquared() > 0.01) {
        push.normalize();
        e.velocity.addInPlace(push.scale(10));
      }
    }

    if (e.hp <= 0) {
      this.vfx.explosion(e.position.add(new Vector3(0, 1.3 * e.scale, 0)), e.kind === 'boss' ? '#fbbf24' : '#f97316', e.scale * 4.0, 0.52);
      if (e.kind === 'boss') {
        this.impactFlashTimer = 0.22;
        this.speedLinesTimer = 0.9;
      }
      this.score += e.kind === 'boss' ? 2500 : e.kind === 'elite' ? 420 : e.kind === 'brute' ? 320 : 120;
      this.spawnOrb(e.position, Math.random() < 0.35 ? 'heal' : Math.random() < 0.65 ? 'energy' : 'zord');
      disposeEnemy(e);
      this.enemies.splice(idx, 1);
      this.checkWaveClear();
    }
  }

  private spawnOrb(pos: Vector3, kind: EnergyOrb['kind']) {
    const color = kind === 'heal' ? '#22c55e' : kind === 'zord' ? '#f59e0b' : '#38bdf8';
    const orb = MeshBuilder.CreatePolyhedron('orb', { type: 1, size: 0.45 }, this.scene);
    orb.position = new Vector3(pos.x, 0.9, pos.z);
    const mat = new StandardMaterial('orb_mat', this.scene);
    const c = Color3.FromHexString(color);
    mat.diffuseColor = c;
    mat.emissiveColor = c.scale(2.2);
    mat.disableLighting = true;
    orb.material = mat;
    this.orbs.push({ mesh: orb, position: orb.position.clone(), kind, life: 14 });
  }

  private checkWaveClear() {
    if (this.enemies.length > 0) return;
    if (this.waveIndex + 1 < this.levelSpec.waves.length) {
      this.spawnWave(this.waveIndex + 1);
    } else {
      this.handleVictory();
    }
  }

  private handleVictory() {
    this.phase = 'victory';
    this.sound.setMusicMode('off');
    this.exitPointerLock();
    this.sound.playVictory();
    const hpRatio = this.hp / this.maxHp;
    const stars = hpRatio > 0.65 ? 3 : hpRatio > 0.3 ? 2 : 1;
    const { newlyUnlockedGold, coresEarned } = SaveManager.recordCompletion(
      this.levelSpec.level,
      stars,
      this.score,
      this.levelSpec.rewardXp,
      this.activeRangerId,
      Boolean(this.levelSpec.unlocksGold)
    );
    if (newlyUnlockedGold) {
      this.goldUnlocked = true;
    }
    this.lastRewards = {
      xp: this.levelSpec.rewardXp,
      cores: coresEarned,
      score: this.score,
      stars,
      unlockedGold: newlyUnlockedGold,
      nextLevel: this.levelSpec.level < 30 ? this.levelSpec.level + 1 : null,
    };
    this.showBanner(
      'MISSION COMPLETE!',
      newlyUnlockedGold ? 'GOLD RANGER UNLOCKED!' : `+${this.levelSpec.rewardXp} XP · +${coresEarned} Cores`,
      '#22c55e'
    );
    this.emitHud();
  }

  private damagePlayer(rawAmount: number) {
    if (
      this.phase !== 'playing' ||
      this.morphTimer > 0 ||
      this.combineTimer > 0 ||
      this.summonTimer > 0 ||
      this.dashTimer > 0
    ) {
      if (this.dashTimer > 0) {
        this.energy = Math.min(this.maxEnergy, this.energy + 25);
        this.zordCharge = Math.min(100, this.zordCharge + 12);
        this.impactFlashTimer = 0.09;
        this.speedLinesTimer = 0.25;
        this.sound.playBeacon();
        this.addFloatingText(this.playerPos.add(new Vector3(0, 2.7, 0)), 'COUNTER! +25', '#38bdf8', true);
      }
      return;
    }
    let dmg = rawAmount;
    if (this.shieldTimer > 0) dmg *= 0.25;
    if (this.isMegazordActive) dmg *= 0.22;
    else if (this.isZordActive) dmg *= 0.45;
    dmg = dmg / TRANSFORMATION_MULTIPLIERS[this.tier].defense;
    const finalDmg = Math.max(1, Math.round(dmg));

    this.hp = Math.max(0, this.hp - finalDmg);
    this.env?.impact(this.playerPos, 1.8 + finalDmg * 0.035, rawAmount >= 22 ? 1.25 : 0.7);
    this.rangerHpMap[this.activeRangerId] = this.hp;
    this.hurtTimer = 0.24;
    if (rawAmount >= 22 && !this.isZordActive && !this.isMegazordActive) {
      this.knockbackTimer = 0.42;
      this.knockbackDir.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      this.pendingStrikes.length = 0;
    }
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.25);
    this.sound.playPlayerHurt();
    this.addFloatingText(this.playerPos.add(new Vector3(0, 2.5, 0)), `-${finalDmg}`, '#ef4444', false);

    if (this.hp <= 0) {
      const fallback = RANGERS.find((r) => (r.id !== 'gold' || this.goldUnlocked) && this.rangerHpMap[r.id] > 0);
      if (fallback) {
        this.showBanner(`${RANGER_MAP[this.activeRangerId].name.toUpperCase()} DOWN!`, `Tagging in ${fallback.name}!`, '#f97316');
        this.switchRanger(fallback.id);
      } else {
        this.phase = 'defeat';
        this.sound.setMusicMode('off');
        this.exitPointerLock();
        this.sound.playDefeat();
        this.emitHud();
      }
    }
  }

  // --- Notifications & Floating Texts ---

  private showBanner(title: string, subtitle: string | undefined, accent: string) {
    this.banner = { id: this.bannerId++, title, subtitle, accent };
    this.bannerTimer = 2.6;
  }

  private addFloatingText(worldPos: Vector3, text: string, color: string, crit = false) {
    const engineWidth = this.engine.getRenderWidth();
    const engineHeight = this.engine.getRenderHeight();
    if (!engineWidth || !engineHeight) return;

    const projected = Vector3.Project(
      worldPos,
      Matrix.Identity(),
      this.scene.getTransformMatrix(),
      this.camera.viewport.toGlobal(engineWidth, engineHeight)
    );
    if (projected.z < 0 || projected.z > 1) return;
    const x = Math.max(8, Math.min(92, (projected.x / engineWidth) * 100 + (Math.random() - 0.5) * 4));
    const y = Math.max(10, Math.min(86, (projected.y / engineHeight) * 100));

    this.floatingTexts.push({
      id: this.floatId++,
      text,
      color,
      x,
      y,
      crit,
      createdAt: this.time,
    });
    if (this.floatingTexts.length > 14) {
      this.floatingTexts.shift();
    }
  }

  // --- Main Simulation Tick ---

  private tick(dt: number) {
    this.time += dt;
    this.env?.update(this.time, dt);
    this.vfx.update(dt);

    // Menu / Hangar cinematic live backdrop
    if (this.screen !== 'playing') {
      const orbitAngle = this.screen === 'hangar' ? this.hangarYaw : this.time * 0.24;
      const dist = this.screen === 'hangar' ? 7.2 : 11.5;
      const focusX = this.screen === 'hangar' ? -0.4 : -1.0;
      const camX = Math.sin(orbitAngle) * dist + focusX;
      const camZ = -Math.cos(orbitAngle) * dist;
      this.camera.position.set(camX, this.screen === 'hangar' ? 2.4 : 3.4, camZ);
      this.camera.setTarget(new Vector3(focusX, 1.55, 0));
      this.rangerRig?.animate({
        moveSpeed: 0,
        sprinting: false,
        grounded: true,
        attackTimer: 0,
        attackDuration: 0,
        comboStep: 0,
        heavy: false,
        morphTimer: 0,
        hurtTimer: 0,
        time: this.time,
        dt,
      });
      this.showcaseZordRig?.animate(this.time, 0, 0);
      return;
    }

    if (this.phase === 'victory' || this.phase === 'defeat') {
      this.rangerRig?.animate({
        moveSpeed: 0,
        sprinting: false,
        grounded: true,
        attackTimer: 0,
        attackDuration: 0,
        comboStep: 0,
        heavy: false,
        morphTimer: 0,
        hurtTimer: 0,
        victory: this.phase === 'victory',
        defeat: this.phase === 'defeat',
        time: this.time,
        dt,
      });
      this.updateCamera(dt);
      return;
    }

    if (this.phase === 'paused') {
      this.updateCamera(dt);
      return;
    }

    // Hitstop micro-freeze for meaty impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    this.elapsed += dt;
    this.energy = Math.min(this.maxEnergy, this.energy + dt * 2.8);
    this.impactFlashTimer = Math.max(0, this.impactFlashTimer - dt);
    this.speedLinesTimer = Math.max(0, this.speedLinesTimer - dt);

    // Tick timers
    this.cooldowns.attack = Math.max(0, this.cooldowns.attack - dt);
    this.cooldowns.heavy = Math.max(0, this.cooldowns.heavy - dt);
    this.cooldowns.special = Math.max(0, this.cooldowns.special - dt);
    this.cooldowns.ultimate = Math.max(0, this.cooldowns.ultimate - dt);
    this.cooldowns.transform = Math.max(0, this.cooldowns.transform - dt);
    this.cooldowns.dash = Math.max(0, this.cooldowns.dash - dt);
    this.dashTimer = Math.max(0, this.dashTimer - dt);
    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.specialTimer = Math.max(0, this.specialTimer - dt);
    this.ultimateTimer = Math.max(0, this.ultimateTimer - dt);
    this.finisherTimer = Math.max(0, this.finisherTimer - dt);
    this.knockbackTimer = Math.max(0, this.knockbackTimer - dt);
    this.mechAttackTimer = Math.max(0, this.mechAttackTimer - dt);
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
    if (this.comboResetTimer <= 0) this.comboStep = 0;

    // Resolve delayed sword hits synchronized with active swing frames
    this.updatePendingStrikes(dt);

    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer <= 0) this.rangerRig?.setShieldActive(false);
    }
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => this.time - ft.createdAt < 0.9);

    // Cinematic sub-phases
    if (this.morphTimer > 0) {
      this.morphTimer = Math.max(0, this.morphTimer - dt);
      const p = 1 - this.morphTimer / this.morphDuration;
      if (!this.morphShockwaveFired && p >= 0.52) {
        this.morphShockwaveFired = true;
        const spec = RANGER_MAP[this.activeRangerId];
        this.impactFlashTimer = 0.14;
        this.speedLinesTimer = 0.55;
        this.vfx.pillar(this.playerPos, spec.emissiveColor, 2.5 + this.tier * 0.5, 32, 0.85);
        this.vfx.shockwave(this.playerPos, spec.emissiveColor, 8 + this.tier * 2, 0.65, 0.4);
        this.shakeIntensity = 0.28 + this.tier * 0.08;
        this.damageEnemiesInRadius(this.playerPos, 6 + this.tier * 2, 18 * this.tier, true, 'special');
      }
      if (this.morphTimer <= 0 && this.phase === 'morphing') this.phase = 'playing';
    }
    if (this.summonTimer > 0) {
      this.summonTimer = Math.max(0, this.summonTimer - dt);
      if (this.zordRig) {
        this.zordRig.root.position.y = Math.max(0, (this.summonTimer / 0.9) * 18);
      }
      if (this.summonTimer <= 0 && this.phase === 'summoning') this.phase = 'playing';
    }
    if (this.combineTimer > 0) {
      this.combineTimer = Math.max(0, this.combineTimer - dt);
      if (this.megazordRig) {
        const s = 0.65 + (1 - this.combineTimer / 1.2) * 0.35;
        this.megazordRig.root.scaling.setAll(s);
      }
      if (this.combineTimer <= 0 && this.phase === 'combining') this.phase = 'playing';
    }

    // Active Zord / Megazord duration
    if (this.isZordActive || this.isMegazordActive) {
      this.zordTimeLeft -= dt;
      if (this.zordTimeLeft <= 0) {
        this.dismissMechs();
        this.showBanner('ZORD POWER DEPLETED', 'Returning to Ranger combat mode', '#94a3b8');
      }
    }

    this.updatePlayer(dt);
    this.updateAllies(dt);
    this.updateDrones(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateOrbs(dt);
    this.updateCamera(dt);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.06) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayer(dt: number) {
    const spec = RANGER_MAP[this.activeRangerId];
    let ix = 0;
    let iz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const moveMag = Math.min(1, Math.hypot(ix, iz));
    const baseSpeed = this.isMegazordActive ? 11.5 : this.isZordActive ? 13.0 : spec.baseSpeed;
    const maxSpeed = baseSpeed * TRANSFORMATION_MULTIPLIERS[this.tier].speed * (sprinting ? 1.4 : 1.0);
    const inAttackPose =
      !this.isZordActive &&
      !this.isMegazordActive &&
      (this.attackTimer > 0 || this.specialTimer > 0 || this.ultimateTimer > 0 || this.finisherTimer > 0);

    // Smooth horizontal velocity (acceleration / deceleration / knockback / dash)
    let targetVx = 0;
    let targetVz = 0;
    if (this.knockbackTimer > 0 && this.phase === 'playing') {
      const kbSpeed = 12 * (this.knockbackTimer / 0.42);
      targetVx = this.knockbackDir.x * kbSpeed;
      targetVz = this.knockbackDir.z * kbSpeed;
    } else if (this.dashTimer > 0 && this.phase === 'playing') {
      const dashSpeed = this.isMegazordActive ? 34 : this.isZordActive ? 32 : 28;
      targetVx = this.dashDir.x * dashSpeed;
      targetVz = this.dashDir.z * dashSpeed;
      const targetYaw = Math.atan2(this.dashDir.x, this.dashDir.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 20);
    } else if (moveMag > 0.05 && this.phase === 'playing') {
      this._tmpFwd.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
      this._tmpRight.set(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      this._tmpMove.set(
        this._tmpFwd.x * iz + this._tmpRight.x * ix,
        0,
        this._tmpFwd.z * iz + this._tmpRight.z * ix
      );
      const len = this._tmpMove.length();
      if (len > 0.001) {
        this._tmpMove.scaleInPlace(1 / len);
      }
      // Plant feet slightly during active sword swings so character never moonwalks
      const throttle = inAttackPose ? 0.24 : 1.0;
      targetVx = this._tmpMove.x * maxSpeed * moveMag * throttle;
      targetVz = this._tmpMove.z * maxSpeed * moveMag * throttle;

      const targetYaw = Math.atan2(this._tmpMove.x, this._tmpMove.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate = inAttackPose ? 5.5 : 13.5;
      this.playerYaw += diff * Math.min(1, dt * turnRate);
    }

    const isAccelerating = targetVx * targetVx + targetVz * targetVz > 0.01;
    const blendRate = this.dashTimer > 0 ? 22 : this.knockbackTimer > 0 ? 14 : this.grounded ? (isAccelerating ? 15 : 18) : 6.5;
    const alpha = Math.min(1, dt * blendRate);
    this.playerVel.x += (targetVx - this.playerVel.x) * alpha;
    this.playerVel.z += (targetVz - this.playerVel.z) * alpha;
    if (Math.abs(this.playerVel.x) < 0.03 && !isAccelerating) this.playerVel.x = 0;
    if (Math.abs(this.playerVel.z) < 0.03 && !isAccelerating) this.playerVel.z = 0;

    this.playerPos.x += this.playerVel.x * dt;
    this.playerPos.z += this.playerVel.z * dt;
    const actualHorizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const normMoveSpeed = Math.min(1.45, actualHorizSpeed / Math.max(1, baseSpeed));

    // Gravity
    if (!this.grounded) {
      this.playerVel.y -= 28 * dt;
      this.playerPos.y += this.playerVel.y * dt;
      if (this.playerPos.y <= 0) {
        this.playerPos.y = 0;
        this.playerVel.y = 0;
        this.grounded = true;
        if (this.aerialSlamPending) {
          this.aerialSlamPending = false;
          this.triggerAerialSlamImpact(this.aerialSlamDamage, spec.emissiveColor);
        }
      }
    }

    // Arena & obstacle bounds
    const maxR = (this.env?.arenaRadius ?? 46) - (this.isMegazordActive ? 4.5 : this.isZordActive ? 3.2 : 1.4);
    const dist = Math.hypot(this.playerPos.x, this.playerPos.z);
    if (dist > maxR) {
      const scale = maxR / dist;
      this.playerPos.x *= scale;
      this.playerPos.z *= scale;
    }
    this.env?.obstacles.forEach((o) => {
      const dx = this.playerPos.x - o.x;
      const dz = this.playerPos.z - o.z;
      const d = Math.hypot(dx, dz);
      const minD = o.radius + (this.isMegazordActive ? 3.2 : 1.0);
      if (d < minD && d > 0.001) {
        this.playerPos.x = o.x + (dx / d) * minD;
        this.playerPos.z = o.z + (dz / d) * minD;
      }
    });

    // Apply transform & animate active model
    if (this.isMegazordActive && this.megazordRig) {
      this.megazordRig.root.position.copyFrom(this.playerPos);
      this.megazordRig.root.rotation.y = this.playerYaw;
      this.megazordRig.animate(
        this.time,
        normMoveSpeed,
        this.mechAttackTimer > 0 ? 1 - this.mechAttackTimer / this.mechAttackDuration : 0,
        this.comboStep
      );
    } else if (this.isZordActive && this.zordRig) {
      this.zordRig.root.position.x = this.playerPos.x;
      this.zordRig.root.position.z = this.playerPos.z;
      if (this.summonTimer <= 0) this.zordRig.root.position.y = this.playerPos.y;
      this.zordRig.root.rotation.y = this.playerYaw;
      this.zordRig.animate(this.time, normMoveSpeed, this.mechAttackTimer > 0 ? 1 - this.mechAttackTimer / 0.5 : 0);
    } else if (this.rangerRig) {
      this.rangerRig.root.position.copyFrom(this.playerPos);
      this.rangerRig.root.rotation.y = this.playerYaw;
      this.rangerRig.animate({
        moveSpeed: normMoveSpeed,
        sprinting,
        dashing: this.dashTimer > 0,
        grounded: this.grounded,
        verticalVel: this.playerVel.y,
        attackTimer: this.attackTimer,
        attackDuration: this.attackDuration,
        comboStep: this.lastAttackComboStep,
        heavy: this.attackIsHeavy,
        specialTimer: this.specialTimer,
        ultimateTimer: this.ultimateTimer,
        finisherTimer: this.finisherTimer,
        knockbackTimer: this.knockbackTimer,
        morphTimer: this.morphTimer,
        morphDuration: this.morphDuration,
        hurtTimer: this.hurtTimer,
        time: this.time,
        dt,
      });
    }
  }

  private updateEnemies(dt: number) {
    for (const e of this.enemies) {
      // Decay hit flash
      if (e.hurtTimer > 0) {
        e.hurtTimer = Math.max(0, e.hurtTimer - dt);
        if (e.hurtTimer <= 0) e.hitFlashMat.baseColor = e.baseColor;
      }

      // Stagger break state!
      if (e.staggerTimer > 0) {
        e.staggerTimer = Math.max(0, e.staggerTimer - dt);
        e.position.addInPlace(e.velocity.scale(dt));
        e.velocity.scaleInPlace(Math.max(0, 1 - dt * 8));
        const maxER = (this.env?.arenaRadius ?? 46) - e.radius;
        const ed = Math.hypot(e.position.x, e.position.z);
        if (ed > maxER && ed > 0.001) {
          e.position.x *= maxER / ed;
          e.position.z *= maxER / ed;
        }
        e.body.rotation.x = 0.25 + Math.sin(this.time * 18) * 0.08;
        if (e.staggerTimer <= 0) {
          e.poise = e.maxPoise;
          e.body.rotation.x = 0;
        }
        e.root.position.copyFrom(e.position);
        continue;
      } else {
        e.body.rotation.x = 0;
      }

      // Boss phase escalation
      if (e.kind === 'boss' && e.phase === 1 && e.hp < e.maxHp * 0.5) {
        e.phase = 2;
        e.speed *= 1.2;
        this.impactFlashTimer = 0.14;
        this.vfx.shockwave(e.position, '#ef4444', 16, 0.72, 0.55);
        this.showBanner(`${e.name} ENRAGED!`, 'Phase 2 — Multi-pattern assault!', '#ef4444');
      }

      // Apply knockback decay
      e.position.addInPlace(e.velocity.scale(dt));
      e.velocity.scaleInPlace(Math.max(0, 1 - dt * 6));

      const toPlayer = this.playerPos.subtract(e.position);
      toPlayer.y = 0;
      const dist = toPlayer.length();
      const dir = dist > 0.01 ? toPlayer.scale(1 / dist) : new Vector3(0, 0, 1);
      e.yaw = Math.atan2(dir.x, dir.z);

      if (e.windupTimer > 0) {
        e.windupTimer -= dt;
        e.telegraphRing.setEnabled(true);
        const pulse = 0.85 + Math.sin(this.time * 22) * 0.2;
        e.telegraphRing.scaling.setAll(pulse);
        e.armR.rotation.x = -1.6;
        if (e.windupTimer <= 0) {
          e.telegraphRing.setEnabled(false);
          e.armR.rotation.x = 0;
          e.attackCooldown = e.kind === 'boss' ? (e.phase > 1 ? 1.2 : 1.55) : e.kind === 'blaster' ? 2.0 : e.kind === 'assassin' ? 0.95 : 1.45;
          if (e.kind === 'blaster') {
            this.spawnProjectile(
              e.position.add(new Vector3(0, 1.8 * e.scale, 0)).add(dir.scale(1.1)),
              dir.scale(18),
              false,
              e.damage,
              '#f97316',
              2.2
            );
          } else if (e.kind === 'boss') {
            // 3-pattern cycling Boss AI!
            if (e.bossPattern === 'barrage') {
              [-0.4, -0.2, 0, 0.2, 0.4].forEach((ang) => {
                const y = e.yaw + ang;
                const d = new Vector3(Math.sin(y), 0, Math.cos(y));
                this.spawnProjectile(
                  e.position.add(new Vector3(0, 2.2 * e.scale, 0)).add(d.scale(2.0)),
                  d.scale(21),
                  false,
                  Math.round(e.damage * 0.78),
                  '#ef4444',
                  2.4
                );
              });
              e.bossPattern = 'beam';
            } else if (e.bossPattern === 'beam') {
              const targetEnd = this.playerPos.add(new Vector3(0, 1.5, 0));
              this.vfx.beam(e.position.add(new Vector3(0, 2.0 * e.scale, 0)), targetEnd, '#facc15', 1.35, 0.45);
              if (dist <= 22) {
                this.damagePlayer(Math.round(e.damage * 1.1));
              }
              e.bossPattern = 'slam';
            } else {
              this.vfx.shockwave(e.position, '#ef4444', e.attackRange * 1.05, 0.42, 0.35);
              this.env?.impact(e.position, Math.min(7.5, e.attackRange * 0.62), 1.55);
              this.env?.damage(e.position, e.attackRange * 0.62, e.damage, 'boss');
              if (dist <= e.attackRange + (this.isMegazordActive ? 2.2 : 1.0)) {
                this.damagePlayer(e.damage);
              }
              e.bossPattern = 'barrage';
            }
          } else {
            this.vfx.shockwave(e.position, e.kind === 'elite' ? '#38bdf8' : e.kind === 'assassin' ? '#f43f5e' : '#f97316', e.attackRange * 0.9, 0.35, 0.25);
            this.env?.damage(e.position, e.attackRange * 0.72, e.damage, 'enemy');
            if (dist <= e.attackRange + (this.isMegazordActive ? 2.2 : 1.0)) {
              this.damagePlayer(e.damage);
            }
          }
        }
      } else {
        e.attackCooldown = Math.max(0, e.attackCooldown - dt);
        const preferredDist = e.kind === 'blaster' ? 11 : e.attackRange * 0.82;
        if (dist > preferredDist) {
          e.position.addInPlace(dir.scale(e.speed * dt));
        } else if (e.kind === 'blaster' && dist < 7) {
          e.position.addInPlace(dir.scale(-e.speed * 0.65 * dt));
        }
        const engageMax = e.kind === 'boss' && e.bossPattern !== 'slam' ? 20 : e.attackRange + 0.8;
        if (dist <= engageMax && e.attackCooldown <= 0) {
          e.windupTimer = e.windupDuration;
        }
      }

      // Clamp to arena
      const maxR = (this.env?.arenaRadius ?? 46) - e.radius;
      const dCenter = Math.hypot(e.position.x, e.position.z);
      if (dCenter > maxR) {
        e.position.x *= maxR / dCenter;
        e.position.z *= maxR / dCenter;
      }

      e.root.position.copyFrom(e.position);
      e.root.rotation.y = e.yaw;
      e.body.position.y = 1.6 + Math.sin(this.time * 5 + e.id) * 0.08;
    }
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.position.addInPlace(p.velocity.scale(dt));
      p.mesh.position.copyFrom(p.position);

      let hit = false;
      if (p.fromPlayer) {
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (Vector3.Distance(new Vector3(p.position.x, 0, p.position.z), new Vector3(e.position.x, 0, e.position.z)) < e.radius + 1.2) {
            this.applyDamageToEnemy(e, j, p.damage, false);
            this.env?.damage(p.position, 1.8, p.damage, 'projectile');
            hit = true;
            break;
          }
        }
      } else {
        if (Vector3.Distance(new Vector3(p.position.x, 0, p.position.z), new Vector3(this.playerPos.x, 0, this.playerPos.z)) < (this.isMegazordActive ? 3.5 : 1.4)) {
          this.damagePlayer(p.damage);
          hit = true;
        }
      }

      if (hit || p.life <= 0) {
        p.mesh.material?.dispose();
        p.mesh.dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateOrbs(dt: number) {
    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const o = this.orbs[i];
      o.life -= dt;
      o.mesh.rotation.y += dt * 3;
      o.mesh.position.y = 0.85 + Math.sin(this.time * 4 + i) * 0.2;
      const dist = Vector3.Distance(this.playerPos, new Vector3(o.position.x, 0, o.position.z));
      if (dist < 4.5) {
        const pull = this.playerPos.subtract(o.position).normalize();
        o.position.addInPlace(pull.scale(14 * dt));
        o.mesh.position.x = o.position.x;
        o.mesh.position.z = o.position.z;
      }
      if (dist < 1.8) {
        if (o.kind === 'heal') {
          this.hp = Math.min(this.maxHp, this.hp + 20);
          this.addFloatingText(this.playerPos.add(new Vector3(0, 2.2, 0)), '+20 HP', '#22c55e', false);
        } else if (o.kind === 'zord') {
          this.zordCharge = Math.min(100, this.zordCharge + 18);
          this.megazordCharge = Math.min(100, this.megazordCharge + 16);
          this.addFloatingText(this.playerPos.add(new Vector3(0, 2.2, 0)), '+ZORD CHARGE', '#fbbf24', false);
        } else {
          this.energy = Math.min(this.maxEnergy, this.energy + 22);
          this.addFloatingText(this.playerPos.add(new Vector3(0, 2.2, 0)), '+ENERGY', '#38bdf8', false);
        }
        this.sound.playBeacon();
        o.mesh.material?.dispose();
        o.mesh.dispose();
        this.orbs.splice(i, 1);
      } else if (o.life <= 0) {
        o.mesh.material?.dispose();
        o.mesh.dispose();
        this.orbs.splice(i, 1);
      }
    }
  }

  private updateAllies(dt: number) {
    if (this.isMegazordActive) return;

    const maxR = (this.env?.arenaRadius ?? 46) - 2.0;

    this.allies.forEach((a, i) => {
      const spec = RANGER_MAP[a.id];
      a.attackCd = Math.max(0, a.attackCd - dt);
      a.attackTimer = Math.max(0, a.attackTimer - dt);

      // Pick nearest enemy (spread targets slightly between companions)
      let target: EnemyEntity | null = null;
      let bestDist = Infinity;
      this.enemies.forEach((e, idx) => {
        const d = Vector3.Distance(a.position, e.position) + (idx % 2 === i ? -2.2 : 0);
        if (d < bestDist) {
          bestDist = d;
          target = e;
        }
      });

      const homeOffset = new Vector3(i === 0 ? -4.2 : 4.2, 0, -2.5);
      const followPos = this.playerPos.add(homeOffset);

      if (target) {
        const e = target as EnemyEntity;
        const toEnemy = e.position.subtract(a.position);
        toEnemy.y = 0;
        const dist = toEnemy.length();
        const engageRange = spec.isRanged ? 14 : 3.2;

        if (dist > engageRange) {
          const dir = dist > 0.01 ? toEnemy.scale(1 / dist) : new Vector3(0, 0, 1);
          const speed = spec.baseSpeed * 0.9;
          a.position.addInPlace(dir.scale(speed * dt));
          a.yaw = Math.atan2(dir.x, dir.z);
          a.moveSpeed = 0.9;
        } else {
          a.yaw = Math.atan2(toEnemy.x, toEnemy.z);
          a.moveSpeed = 0;
          if (a.attackCd <= 0) {
            a.attackCd = spec.isRanged ? 1.1 : 0.95;
            a.attackTimer = 0.3;
            a.comboStep = (a.comboStep + 1) % 3;
            const dmg = Math.round(spec.attackDamage * 0.55 * this.getRangerDamageMult(a.id));
            if (spec.isRanged) {
              const dir = toEnemy.normalize();
              this.spawnProjectile(
                a.position.add(new Vector3(0, 1.5, 0)).add(dir.scale(1.1)),
                dir.scale(28),
                true,
                dmg,
                spec.emissiveColor,
                0.95
              );
            } else {
              this.vfx.slashArc(a.position, a.yaw, spec.emissiveColor, 2.7, 0.2);
              const idx = this.enemies.indexOf(e);
              if (idx !== -1) this.applyDamageToEnemy(e, idx, dmg, false);
            }
          }
        }
      } else {
        const toHome = followPos.subtract(a.position);
        toHome.y = 0;
        const dist = toHome.length();
        if (dist > 1.8) {
          const dir = toHome.scale(1 / dist);
          a.position.addInPlace(dir.scale(spec.baseSpeed * 0.85 * dt));
          a.yaw = Math.atan2(dir.x, dir.z);
          a.moveSpeed = 0.75;
        } else {
          a.moveSpeed = 0;
        }
      }

      // Clamp to arena
      const dc = Math.hypot(a.position.x, a.position.z);
      if (dc > maxR) {
        a.position.x *= maxR / dc;
        a.position.z *= maxR / dc;
      }

      a.rig.root.position.copyFrom(a.position);
      a.rig.root.rotation.y = a.yaw;
      a.rig.animate({
        moveSpeed: a.moveSpeed,
        sprinting: a.moveSpeed > 0.82,
        grounded: true,
        attackTimer: a.attackTimer,
        attackDuration: 0.3,
        comboStep: a.comboStep,
        heavy: false,
        morphTimer: 0,
        hurtTimer: 0,
        time: this.time + i * 1.4,
      });
    });
  }

  private updateDrones(dt: number) {
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      d.life -= dt;
      d.angle += dt * 3.1;
      const radius = this.isMegazordActive ? 6.5 : this.isZordActive ? 4.8 : 2.8;
      d.mesh.position.set(
        this.playerPos.x + Math.cos(d.angle) * radius,
        this.playerPos.y + (this.isMegazordActive ? 6.5 : 2.4) + Math.sin(this.time * 5 + i) * 0.25,
        this.playerPos.z + Math.sin(d.angle) * radius
      );
      d.mesh.rotation.y += dt * 4;
      d.fireCd -= dt;
      if (d.fireCd <= 0 && this.enemies.length > 0) {
        let nearest = this.enemies[0];
        let bestD = Vector3.Distance(d.mesh.position, nearest.position);
        for (const e of this.enemies) {
          const dist = Vector3.Distance(d.mesh.position, e.position);
          if (dist < bestD) {
            bestD = dist;
            nearest = e;
          }
        }
        if (bestD < 16) {
          const idx = this.enemies.indexOf(nearest);
          d.fireCd = 0.72;
          this.vfx.beam(d.mesh.position, nearest.position.add(new Vector3(0, 1.5 * nearest.scale, 0)), '#38bdf8', 0.22, 0.18);
          if (idx !== -1) this.applyDamageToEnemy(nearest, idx, 16, false);
        } else {
          d.fireCd = 0.25;
        }
      }
      if (d.life <= 0) {
        d.mesh.material?.dispose();
        d.mesh.dispose();
        this.drones.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number) {
    // Smoothly auto-frame locked target when Lock-On is active
    if (this.lockedEnemyId !== null) {
      const target = this.enemies.find((e) => e.id === this.lockedEnemyId);
      if (target) {
        const dx = target.position.x - this.playerPos.x;
        const dz = target.position.z - this.playerPos.z;
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - this.camYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.camYaw += diff * Math.min(1, dt * 7);
      } else {
        this.lockedEnemyId = null;
      }
    }

    const isCinematic = this.morphTimer > 0 || this.combineTimer > 0;
    const morphPeak = this.morphTimer > 0 ? Math.sin((1 - this.morphTimer / this.morphDuration) * Math.PI) : 0;
    const targetFov = this.morphTimer > 0 ? 0.85 - morphPeak * 0.08 : this.dashTimer > 0 ? 0.91 : 0.85;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);

    const camDist = this.combineTimer > 0 ? 19.5 : this.morphTimer > 0 ? 6.0 - morphPeak * 0.9 : this.isMegazordActive ? 26 : this.isZordActive ? 17.5 : 10.5;
    const targetHeight = this.isMegazordActive ? 7.8 : this.isZordActive ? 4.4 : 2.1;
    const activePitch = this.morphTimer > 0 ? 0.14 : this.camPitch;
    const activeYaw = isCinematic ? this.camYaw + Math.sin(this.time * 2.2) * 0.45 : this.camYaw;
    const shakeX = this.shakeIntensity > 0.01 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    const shakeY = this.shakeIntensity > 0.01 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.2);

    this._tmpDesiredPos.set(
      this.playerPos.x - Math.sin(activeYaw) * Math.cos(activePitch) * camDist + shakeX,
      this.playerPos.y + targetHeight + Math.sin(activePitch) * camDist + shakeY,
      this.playerPos.z - Math.cos(activeYaw) * Math.cos(activePitch) * camDist
    );

    Vector3.LerpToRef(this.camera.position, this._tmpDesiredPos, Math.min(1, dt * 10), this.camera.position);
    this._tmpLookTarget.set(this.playerPos.x, this.playerPos.y + targetHeight, this.playerPos.z);
    this.camera.setTarget(this._tmpLookTarget);
  }

  private emitHud() {
    const boss = this.enemies.find((e) => e.kind === 'boss') ?? null;
    let nearbyInteract: string | null = null;
    if (this.env && this.phase === 'playing') {
      const b = this.env.beacons.find((item) => !item.activated && Vector3.Distance(this.playerPos, item.position) < 5.5);
      if (b) nearbyInteract = 'Press [E] to Activate Energy Beacon';
    }

    // Project overhead enemy HP & poise bars + lock-on reticle
    const engineWidth = this.engine.getRenderWidth();
    const engineHeight = this.engine.getRenderHeight();
    const vp = this.camera.viewport.toGlobal(engineWidth || 1, engineHeight || 1);
    const xf = this.scene.getTransformMatrix();
    const enemyBars: ProjectedEnemyBar[] = [];
    let lockTarget: HudSnapshot['lockTarget'] = null;

    if (engineWidth > 0 && engineHeight > 0 && this.screen === 'playing') {
      for (const e of this.enemies) {
        if (e.kind === 'boss') {
          if (e.id === this.lockedEnemyId) {
            const p = Vector3.Project(e.position.add(new Vector3(0, 2.2 * e.scale, 0)), Matrix.Identity(), xf, vp);
            if (p.z >= 0 && p.z <= 1) {
              lockTarget = { id: e.id, name: e.name, x: (p.x / engineWidth) * 100, y: (p.y / engineHeight) * 100 };
            }
          }
          continue;
        }
        const p = Vector3.Project(e.position.add(new Vector3(0, 3.35 * e.scale, 0)), Matrix.Identity(), xf, vp);
        if (p.z >= 0 && p.z <= 1) {
          const sx = (p.x / engineWidth) * 100;
          const sy = (p.y / engineHeight) * 100;
          if (sx > 2 && sx < 98 && sy > 2 && sy < 94) {
            if (e.hp < e.maxHp || e.kind === 'brute' || e.kind === 'elite' || e.id === this.lockedEnemyId) {
              enemyBars.push({
                id: e.id,
                x: sx,
                y: sy,
                hp: Math.max(0, Math.round(e.hp)),
                maxHp: e.maxHp,
                poisePct: Math.max(0, Math.min(100, (e.poise / Math.max(1, e.maxPoise)) * 100)),
                staggered: e.staggerTimer > 0,
                isBrute: e.kind === 'brute' || e.kind === 'elite',
              });
            }
            if (e.id === this.lockedEnemyId) {
              lockTarget = { id: e.id, name: e.name, x: sx, y: Math.min(92, sy + 6) };
            }
          }
        }
      }
    }

    const rangerLevel = this.getRangerLevel(this.activeRangerId);
    const statBonusPct = (rangerLevel - 1) * 5;

    this.onHudUpdate({
      phase: this.phase,
      activeRangerId: this.activeRangerId,
      rangerLevel,
      statBonusPct,
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      energy: Math.round(this.energy),
      maxEnergy: this.maxEnergy,
      zordCharge: Math.round(this.zordCharge),
      megazordCharge: Math.round(this.megazordCharge),
      tier: this.tier,
      isZordActive: this.isZordActive,
      isMegazordActive: this.isMegazordActive,
      zordTimeLeft: Math.max(0, this.zordTimeLeft),
      zordMaxTime: this.isMegazordActive ? 28 : this.zordMaxTime,
      score: Math.round(this.score),
      combo: this.combo,
      comboTimer: Math.max(0, Math.min(1, this.comboTimer / 3.8)),
      elapsed: this.elapsed,
      levelNumber: this.levelSpec.level,
      levelTitle: this.levelSpec.title,
      worldName: WORLD_MAP[this.levelSpec.worldId].name,
      waveIndex: this.waveIndex,
      waveCount: this.levelSpec.waves.length,
      enemiesRemaining: this.enemies.length,
      beaconsActivated: this.beaconsActivated,
      beaconsTotal: this.beaconsTotal,
      objectiveText: this.levelSpec.objective,
      boss: boss
        ? {
            name: boss.name,
            hp: Math.max(0, Math.round(boss.hp)),
            maxHp: boss.maxHp,
            poisePct: Math.max(0, Math.min(100, (boss.poise / Math.max(1, boss.maxPoise)) * 100)),
            staggered: boss.staggerTimer > 0,
            isGiant: boss.isGiant,
            phase: boss.phase,
          }
        : null,
      cooldowns: { ...this.cooldowns },
      maxCooldowns: { ...this.maxCooldowns },
      nearbyInteract,
      pointerLocked: this.pointerLocked,
      muted: this.sound.isMuted(),
      graphicsQuality: this.graphicsQuality,
      heroLoading: this.heroLoading,
      impactFlash: this.impactFlashTimer > 0,
      speedLines: this.speedLinesTimer > 0,
      rangerHpMap: { ...this.rangerHpMap },
      goldUnlocked: this.goldUnlocked,
      banner: this.banner,
      floatingTexts: [...this.floatingTexts],
      enemyBars,
      lockTarget,
      radar: {
        arenaRadius: this.env?.arenaRadius ?? 46,
        playerX: this.playerPos.x,
        playerZ: this.playerPos.z,
        playerYaw: this.camYaw,
        enemies: this.enemies.map((e) => ({
          x: e.position.x,
          z: e.position.z,
          isBoss: e.kind === 'boss',
          isBrute: e.kind === 'brute' || e.kind === 'elite',
        })),
        allies: this.isMegazordActive
          ? []
          : this.allies.map((a) => ({
              x: a.position.x,
              z: a.position.z,
              color: RANGER_MAP[a.id].emissiveColor,
            })),
        beacons: (this.env?.beacons ?? []).map((b) => ({
          x: b.position.x,
          z: b.position.z,
          activated: b.activated,
        })),
      },
      droneCount: this.drones.length,
      allyCount: this.isMegazordActive ? 0 : this.allies.length,
      lastRewards: this.lastRewards,
    });
  }

  public dispose() {
    this.disposed = true;
    this.sound.dispose();
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.clearCombatEntities();
    this.dismissMechs();
    this.unregisterHeroShadowCasters();
    this.showcaseZordRig?.dispose();
    this.rangerRig?.dispose();
    this.rangerRig = null;
    this.vfx.dispose();
    this.env?.dispose();
    this.env = null;
    this.perf.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }
}
