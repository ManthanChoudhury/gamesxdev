import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Scene } from '@babylonjs/core/scene';
import { SoundEngine } from './audio/SoundEngine';
import {
  canTriggerContextualFinisher,
  CHARGE_THRESHOLD_SEC,
  computeAttackDamage,
  computeHeroStats,
  evaluateShieldBlock,
  filterUnhitTargets,
  RED_ATTACK_SPECS,
  selectLightComboMove,
  type AttackMoveKind,
  type HeroComputedStats,
} from './combat/combatSystem';
import { getLevelSpec, WORLD_MAP } from './data/campaign';
import { getAchievementById, getNewAchievements } from './progression/AchievementManager';
import { getDifficultyTuning, type DifficultyId } from './progression/DifficultyManager';
import { evaluateMission, getNewlyCompletedChallenges, hasMandatoryBeaconObjective } from './progression/MissionProgression';
import { RED_RANGER } from './data/rangers';
import {
  assignAttackTokens,
  ENEMY_ARCHETYPES,
  evaluateBossPhase,
  shouldBerserkerEnrage,
} from './entities/enemyArchetypes';
import {
  createEnemy,
  disposeEnemy,
  isEnemyAlive,
  transitionEnemyToDefeated,
  updateDyingEnemyState,
  type EnemyEntity,
  type EnergyOrb,
  type HazardZone,
  type ProjectileEntity,
} from './entities/EnemyManager';
import { computeEnemyLodTier, getEnemyAnimUpdateInterval } from './entities/EnemyLod';
import { resolveEnemyManifestUrl, type EnemyAssetStats } from './entities/EnemyAssetManager';
import { getBossHazardLayout, getBossPhaseProfile, getWorldBossPattern } from './entities/BossEncounterProfiles';
import { calculateTacticalMoveVector } from './entities/EnemyTactics';
import { RangerRig } from './entities/RangerMesh';
import { RedRangerGlbRig } from './entities/RedRangerGlbRig';
import { buildIndividualZord, buildMegazord, type MechRig } from './entities/ZordMesh';
import { PerfMonitor } from './perf/PerfMonitor';
import { SaveManager, xpToLevel } from './save/SaveManager';
import {
  ARMOR_TRIMS,
  TRANSFORMATION_ENERGY_COST,
  TRANSFORMATION_MULTIPLIERS,
  TRANSFORMATION_NAMES,
  type ArmorTrimId,
  type BannerEvent,
  type EnemyKind,
  type FloatingTextEvent,
  type GamePhase,
  type GameScreen,
  type HudSnapshot,
  type LevelSpec,
  type ProjectedEnemyBar,
  type TransformationTier,
} from './types';
import type { GraphicsQuality } from './vfx/AnimeStyle';
import { VfxManager } from './vfx/VfxManager';
import { buildEnvironment, type EnvironmentHandle } from './world/EnvironmentBuilder';
import type { EnvironmentDamageCategory } from './world/EnvironmentDestructionSystem';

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
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private lastRewards: HudSnapshot['lastRewards'] = null;

  // Player state (Red Ranger — sole playable hero)
  private armorTrim: ArmorTrimId = 'crimson';
  private heroStats: HeroComputedStats;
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
  private hp = RED_RANGER.baseHp;
  private maxHp = RED_RANGER.baseHp;
  private energy = 65;
  private maxEnergy = 100;
  private zordCharge = 65;
  private megazordCharge = 40;
  private tier: TransformationTier = 1;
  private shieldTimer = 0;
  private dashTimer = 0;
  private dashDir = new Vector3(0, 0, 1);
  private lockedEnemyId: number | null = null;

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
  private attackDuration = 0.34;
  private attackIsHeavy = false;
  private rmbHeld = false;
  private rmbChargeTime = 0;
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
    moveKind: AttackMoveKind;
    dmg: number;
    poiseDamage: number;
    range: number;
    breaksShield: boolean;
    knockback: boolean;
    hitstopSec: number;
    shake: number;
    color: string;
    comboStep: number;
    forwardOffset: number;
    /** Facing captured when the swing starts so hitboxes and VFX follow the same arc as the animation. */
    yaw: number;
    hitEnemyIds: Set<number>;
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
    attack: RED_RANGER.attackCooldown,
    heavy: 0.9,
    special: 6.0,
    ultimate: 16.0,
    transform: 1.2,
    dash: 1.35,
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
  private dyingEnemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private enemyModelKindsPromise: Promise<Set<EnemyKind>> | null = null;
  private levelLoadEpoch = 0;
  private enemyAssetStatsGetter: (() => EnemyAssetStats) | null = null;
  private invalidateEnemyLoadsFn: ((epoch: number) => void) | null = null;
  private difficultyId: DifficultyId = 'normal';
  private difficultyTuning = getDifficultyTuning('normal');
  private damageTaken = 0;
  private ultimateUses = 0;
  private highestCombo = 0;
  private enemiesDefeated = 0;
  private bossesDefeated = 0;
  private missionBeaconsActivated = 0;
  private missionBeaconsRequired = 0;
  private orbs: EnergyOrb[] = [];
  private hazards: HazardZone[] = [];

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
    this.graphicsQuality = save.graphicsQuality ?? 'high';
    this.armorTrim = save.armorTrim ?? 'crimson';
    this.difficultyId = save.difficulty ?? 'normal';
    this.difficultyTuning = getDifficultyTuning(this.difficultyId);
    this.heroStats = computeHeroStats(
      RED_RANGER.baseHp,
      RED_RANGER.baseSpeed,
      xpToLevel(save.rangerXp.red ?? 0),
      save.upgrades
    );
    this.maxHp = this.heroStats.maxHp;
    this.hp = this.maxHp;
    this.maxEnergy = this.heroStats.maxEnergy;
    this.zordMaxTime = this.heroStats.zordMaxTime;
    this.maxCooldowns.special = this.heroStats.specialCooldown;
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
      activeRangerId: 'red',
      enemyCount: this.enemies.length,
      isZordActive: this.isZordActive,
      isMegazordActive: this.isMegazordActive,
    }));
    this.perf.setEnemyAssetStatsProvider(() =>
      this.enemyAssetStatsGetter
        ? this.enemyAssetStatsGetter()
        : {
            requested: 0,
            cacheHits: 0,
            completed: 0,
            failed: 0,
            cancelled: 0,
            inFlight: 0,
            queued: 0,
            totalLoadMs: 0,
            lastLoadMs: 0,
            maxConcurrentLoads: 2,
            perKindLoadMs: {},
          }
    );

    this.setupEnvironmentForWorld('earth');
    this.spawnRangerRig(this.tier);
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
    this.spawnRangerRig(this.tier);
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
      this.tryAttack('light');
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
      this.rmbHeld = true;
      this.rmbChargeTime = 0;
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.button === 1) this.draggingLook = false;
    if (e.button === 2 && this.rmbHeld) {
      const charged = this.rmbChargeTime >= CHARGE_THRESHOLD_SEC;
      this.rmbHeld = false;
      this.rmbChargeTime = 0;
      if (this.screen === 'playing' && this.phase === 'playing') {
        this.tryAttack(charged ? 'charged' : 'heavy');
      }
    }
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

  public setArmorTrim(trim: ArmorTrimId) {
    this.armorTrim = trim;
    SaveManager.setArmorTrim(trim);
    if (this.rangerRig instanceof RedRangerGlbRig) {
      this.rangerRig.setArmorTrim(trim);
    }
    this.sound.playSwitch();
    this.vfx.shockwave(this.playerPos, ARMOR_TRIMS[trim].accent, 3.6, 0.42, 0.18);
    this.emitHud();
  }

  public refreshHeroStats() {
    const save = SaveManager.load();
    this.heroStats = computeHeroStats(
      RED_RANGER.baseHp,
      RED_RANGER.baseSpeed,
      xpToLevel(save.rangerXp.red ?? 0),
      save.upgrades
    );
    this.maxHp = this.heroStats.maxHp;
    this.hp = Math.min(this.maxHp, this.hp);
    this.maxEnergy = this.heroStats.maxEnergy;
    this.zordMaxTime = this.heroStats.zordMaxTime;
    this.maxCooldowns.special = this.heroStats.specialCooldown;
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
    this.vfx.shockwave(this.playerPos, ARMOR_TRIMS[this.armorTrim].accent, 3.8, 0.5, 0.16);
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
    this.difficultyId = SaveManager.load().difficulty ?? 'normal';
    this.difficultyTuning = getDifficultyTuning(this.difficultyId);
    this.damageTaken = 0;
    this.ultimateUses = 0;
    this.highestCombo = 0;
    this.enemiesDefeated = 0;
    this.bossesDefeated = 0;
    this.missionBeaconsActivated = 0;
    this.missionBeaconsRequired = 0;

    this.clearCombatEntities();
    this.dismissMechs();
    this.showcaseZordRig?.dispose();
    this.showcaseZordRig = null;

    this.setupEnvironmentForWorld(world.id);
    this.spawnRangerRig(1);

    this.refreshHeroStats();
    this.maxHp = this.heroStats.maxHp;
    this.hp = this.maxHp;
    this.maxEnergy = this.heroStats.maxEnergy;
    this.energy = Math.round(this.maxEnergy * 0.65);
    this.zordMaxTime = this.heroStats.zordMaxTime;
    this.maxCooldowns.special = this.heroStats.specialCooldown;
    this.tier = 1; // Start morphed into Ranger Mode for immediate hero feel
    this.zordCharge = this.levelSpec.isBossLevel ? 100 : 60;
    this.megazordCharge = this.levelSpec.isBossLevel ? 100 : 35;
    this.playerPos.set(0, 0, -14);
    this.playerVel.set(0, 0, 0);
    this.playerYaw = 0;
    this.camYaw = 0;
    this.camPitch = 0.34;
    this.grounded = true;
    this.shieldTimer = 0;
    this.dashTimer = 0;
    this.rmbHeld = false;
    this.rmbChargeTime = 0;
    this.lockedEnemyId = null;
    this.cooldowns = { attack: 0, heavy: 0, special: 0, ultimate: 0, transform: 0, dash: 0 };
    this.maxCooldowns.attack = RED_RANGER.attackCooldown;

    this.rangerRig?.root.position.copyFrom(this.playerPos);
    this.rangerRig?.setTransformationTier(this.tier);

    this.spawnWave(0);
    this.showBanner(
      `LEVEL ${this.levelSpec.level}: ${this.levelSpec.title.toUpperCase()}`,
      this.levelSpec.objective,
      ARMOR_TRIMS[this.armorTrim].accent
    );
    this.perf.recordLoadDuration('lastLevelLoadMs', performance.now() - levelStartMs);
    this.emitHud();
  }

  public pauseGame() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.rmbHeld = false;
      this.rmbChargeTime = 0;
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
    if (action === 'attack') this.tryAttack('light');
    else if (action === 'heavy') this.tryAttack('heavy');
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

  private spawnRangerRig(tier: TransformationTier) {
    this.unregisterHeroShadowCasters();
    this.pendingStrikes.length = 0;
    if (this.rangerRig) {
      this.rangerRig.dispose();
      this.rangerRig = null;
    }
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
        glbRig.setArmorTrim(this.armorTrim);
        glbRig.setShieldActive(this.shieldTimer > 0);
        this.registerHeroShadowCasters(glbRig.getShadowCasterMeshes());
        this.emitHud();
      },
      () => {
        if (this.disposed || this.rangerRig !== glbRig) return;
        this.heroLoading = false;
        glbRig.dispose();
        const fallback = new RangerRig(this.scene, RED_RANGER, 'hero_red');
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
  }

  private spawnShowcaseZord() {
    if (this.showcaseZordRig) {
      this.showcaseZordRig.dispose();
      this.showcaseZordRig = null;
    }
    this.showcaseZordRig = buildIndividualZord(this.scene, RED_RANGER.zord);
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
  }

  private clearCombatEntities() {
    this.levelLoadEpoch++;
    this.invalidateEnemyLoadsFn?.(this.levelLoadEpoch);
    this.enemies.forEach((e) => disposeEnemy(e));
    this.enemies = [];
    this.dyingEnemies.forEach((e) => disposeEnemy(e));
    this.dyingEnemies = [];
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
    this.hazards.forEach((h) => {
      h.mesh.material?.dispose();
      h.mesh.dispose();
    });
    this.hazards = [];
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
    this.rmbHeld = false;
    this.rmbChargeTime = 0;
    this.lockedEnemyId = null;
  }

  // Enemy GLBs are opt-in through manifest.json. An empty manifest keeps the procedural
  // fallback without triggering any missing-asset requests.
  private loadEnemyModelKinds(): Promise<Set<EnemyKind>> {
    if (!this.enemyModelKindsPromise) {
      this.enemyModelKindsPromise = fetch(resolveEnemyManifestUrl())
        .then(async (response) => {
          if (!response.ok) return new Set<EnemyKind>();
          const manifest = await response.json() as { assets?: Array<{ kind?: unknown }> };
          const kinds = new Set<EnemyKind>();
          for (const entry of manifest.assets ?? []) {
            if (typeof entry.kind === 'string' && Object.prototype.hasOwnProperty.call(ENEMY_ARCHETYPES, entry.kind)) {
              kinds.add(entry.kind as EnemyKind);
            }
          }
          return kinds;
        })
        .catch(() => new Set<EnemyKind>());
    }
    return this.enemyModelKindsPromise;
  }

  private async attachEnemyModel(enemy: EnemyEntity): Promise<void> {
    const epoch = this.levelLoadEpoch;
    const isStale = () =>
      this.disposed ||
      this.levelLoadEpoch !== epoch ||
      !isEnemyAlive(enemy) ||
      !this.enemies.includes(enemy);

    try {
      const availableKinds = await this.loadEnemyModelKinds();
      if (!availableKinds.has(enemy.kind) || isStale()) return;

      const fallbackMeshes = enemy.root.getChildMeshes(false).filter((mesh) => mesh !== enemy.telegraphRing);
      const { EnemyGLBRig, enemyModelPath } = await import('./entities/EnemyGLBRig');

      if (!this.enemyAssetStatsGetter) {
        this.enemyAssetStatsGetter = () => EnemyGLBRig.getAssetStats(this.scene);
        this.invalidateEnemyLoadsFn = (activeEpoch: number) => {
          EnemyGLBRig.invalidateStaleLoads(this.scene, activeEpoch);
        };
      }

      if (isStale()) return;

      const rig = await EnemyGLBRig.load(this.scene, enemy.root, enemy.kind, {
        ...enemyModelPath(enemy.kind),
        priority: enemy.isBossTier ? 100 : 50,
        epoch,
        isStale,
      });

      if (isStale() || this.phase !== 'playing') {
        rig.dispose();
        return;
      }

      enemy.glbRig = rig;
      fallbackMeshes.forEach((mesh) => mesh.setEnabled(false));
    } catch (error) {
      // Keep the procedural enemy visible if its optional GLB is missing, cancelled, or invalid.
      if (import.meta.env.DEV && !isStale()) {
        console.warn(`Enemy GLB fallback for ${enemy.kind}:`, error);
      }
    }
  }

  // --- Wave & Objective Management ---

  private spawnWave(index: number) {
    this.waveIndex = index;
    const wave = this.levelSpec.waves[index];
    if (!wave) return;

    const hpScale = (1 + (this.levelSpec.level - 1) * 0.1) * this.difficultyTuning.enemyHealthMultiplier;
    const spawnAtRing = (count: number, kind: EnemyKind) => {
      if (count <= 0) return;
      const spec = ENEMY_ARCHETYPES[kind];
      for (let i = 0; i < count; i++) {
        const a = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.55;
        const r = 19 + Math.random() * 15;
        const pos = new Vector3(Math.cos(a) * r, spec.hoverHeight, Math.sin(a) * r);
        const enemy = createEnemy(this.scene, kind, pos, {
          hp: Math.round(spec.hp * hpScale),
          damageScale: this.difficultyTuning.enemyDamageMultiplier,
          speedScale: this.difficultyTuning.enemySpeedMultiplier,
          windupScale: this.difficultyTuning.enemyWindupMultiplier,
        });
        this.enemies.push(enemy);
        void this.attachEnemyModel(enemy);
        this.vfx.pillar(new Vector3(pos.x, 0, pos.z), spec.glowHex, 1.05, 14, 0.5);
      }
    };

    spawnAtRing(wave.troopers, 'trooper');
    spawnAtRing(wave.blasters, 'blaster');
    spawnAtRing(wave.brutes, 'brute');
    spawnAtRing(wave.assassins ?? 0, 'assassin');
    spawnAtRing(wave.shields ?? 0, 'shield');
    spawnAtRing(wave.berserkers ?? 0, 'berserker');
    spawnAtRing(wave.commanders ?? 0, 'commander');
    spawnAtRing(wave.flyers ?? 0, 'flyer');
    spawnAtRing(wave.specialists ?? 0, 'specialist');

    if (index === 0) {
      this.env?.spawnCrates(5);
    }

    if (wave.bossName) {
      const bKind: EnemyKind = wave.bossKind ?? (wave.isGiantBoss ? 'boss' : 'miniboss');
      const bSpec = ENEMY_ARCHETYPES[bKind];
      this.sound.setMusicMode('boss');
      const bossPos = new Vector3(0, 0, 24);
      const boss = createEnemy(this.scene, bKind, bossPos, {
        name: wave.bossName,
        hp: Math.round((wave.bossHp ?? bSpec.hp) * this.difficultyTuning.enemyHealthMultiplier),
        scale: wave.bossScale ?? bSpec.defaultScale,
        isGiant: wave.isGiantBoss,
        damageScale: this.difficultyTuning.enemyDamageMultiplier,
        speedScale: this.difficultyTuning.enemySpeedMultiplier,
        windupScale: this.difficultyTuning.enemyWindupMultiplier,
      });
      this.enemies.push(boss);
      void this.attachEnemyModel(boss);
      this.vfx.pillar(bossPos, bSpec.glowHex, bKind === 'finalboss' ? 4.4 : 3.5, 40, 1.2);
      this.vfx.shockwave(bossPos, '#ef4444', 15, 0.85, 0.58);
      this.sound.playBossWarning();
      this.shakeIntensity = 0.65;
      this.impactFlashTimer = 0.14;
      if (wave.isGiantBoss) {
        this.zordCharge = Math.max(this.zordCharge, 100);
        this.megazordCharge = Math.max(this.megazordCharge, 100);
        this.showBanner(
          `${bKind === 'finalboss' ? 'FINAL BOSS' : 'BOSS DETECTED'}: ${wave.bossName}`,
          'PRESS [Z] FOR TYRANNO ZORD OR [M] FOR MEGAZORD!',
          bSpec.glowHex
        );
      } else {
        this.showBanner(`MINI-BOSS: ${wave.bossName}`, 'Watch telegraphs & exploit stagger windows!', '#38bdf8');
      }
    } else {
      this.sound.setMusicMode('battle');
      if (index > 0) {
        this.showBanner(`WAVE ${index + 1} OF ${this.levelSpec.waves.length}`, 'Shadow Legion reinforcements inbound!', '#38bdf8');
      }
    }

    if (wave.beaconCount && wave.beaconCount > 0 && this.env) {
      this.missionBeaconsRequired += wave.beaconCount;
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

  private tryJump() {
    if (!this.grounded) return;
    this.playerVel.y = this.isMegazordActive ? 14 : this.isZordActive ? 12.5 : 12.0;
    this.grounded = false;
    this.sound.playJump();
    this.vfx.shockwave(this.playerPos, ARMOR_TRIMS[this.armorTrim].accent, 2.2, 0.25, 0.14);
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

    this.dashTimer = 0.24;
    this.attackTimer = 0;
    this.rmbHeld = false;
    this.rmbChargeTime = 0;
    this.pendingStrikes.length = 0;
    this.cooldowns.dash = this.maxCooldowns.dash;
    this.sound.playJump();
    const trimAccent = ARMOR_TRIMS[this.armorTrim].accent;
    this.vfx.shockwave(this.playerPos, trimAccent, 3.6, 0.25, 0.22);
    this.vfx.sparkBurst(this.playerPos.add(new Vector3(0, 1.0, 0)), trimAccent, 6);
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
    // Prefer boss / mini-boss, otherwise nearest enemy
    const boss = this.enemies.find((e) => e.isBossTier);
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
        this.missionBeaconsActivated++;
        const mat = b.crystal.material as StandardMaterial;
        mat.diffuseColor = Color3.FromHexString('#22c55e');
        mat.emissiveColor = Color3.FromHexString('#22c55e').scale(2.0);
        b.light.diffuse = Color3.FromHexString('#22c55e');

        this.energy = Math.min(this.maxEnergy, this.energy + 35);
        this.zordCharge = Math.min(100, this.zordCharge + 25 * this.heroStats.zordChargeMult);
        this.megazordCharge = Math.min(100, this.megazordCharge + 25 * this.heroStats.zordChargeMult);
        this.hp = Math.min(this.maxHp, this.hp + 25);
        this.score += 250;
        this.sound.playBeacon();
        this.vfx.pillar(b.position, '#22c55e', 2.0, 22, 0.7);
        this.showBanner('BEACON SYNCHRONIZED', '+35 Energy · +25 HP · Zord Charge Boost', '#22c55e');
        this.checkWaveClear();
        return;
      }
    }
  }

  private tryTransform() {
    if (this.cooldowns.transform > 0 || this.isZordActive || this.isMegazordActive) return;
    const nextTier: TransformationTier = this.tier >= 3 ? 1 : ((this.tier + 1) as TransformationTier);
    const cost = TRANSFORMATION_ENERGY_COST[nextTier];

    if (this.energy < cost && nextTier > 1) {
      this.showBanner('MORE IGNIS ENERGY NEEDED', `Requires ${cost} Energy for ${TRANSFORMATION_NAMES[nextTier]} Mode`, '#f59e0b');
      return;
    }

    if (nextTier > 1) {
      this.energy = Math.max(0, this.energy - cost * 0.45);
    }
    this.tier = nextTier;
    this.cooldowns.transform = this.maxCooldowns.transform;
    this.morphTimer = 0.85;
    this.morphShockwaveFired = false;
    this.phase = 'morphing';
    this.rangerRig?.setTransformationTier(nextTier);

    const trimAccent = ARMOR_TRIMS[this.armorTrim].accent;
    this.sound.playTransform(nextTier);
    this.impactFlashTimer = 0.14;
    this.speedLinesTimer = 0.55;
    this.vfx.pillar(this.playerPos, trimAccent, 2.5 + nextTier * 0.5, 32, 0.9);
    this.vfx.shockwave(this.playerPos, trimAccent, 8 + nextTier * 2, 0.65, 0.4);
    this.shakeIntensity = 0.25 + nextTier * 0.08;
    this.showBanner(`${TRANSFORMATION_NAMES[nextTier]} MODE!`, 'Red Ranger power escalated', trimAccent);
    this.damageEnemiesInRadius(this.playerPos, 6 + nextTier * 2, 20 * nextTier, true, 48, true, undefined, 'special', false);
  }

  private trySummonZord() {
    if (this.isZordActive || this.isMegazordActive) return;
    if (this.zordCharge < 100) {
      this.showBanner('ZORD CHARGING', `${Math.round(this.zordCharge)}% — Defeat foes & activate beacons!`, '#f59e0b');
      return;
    }
    this.zordCharge = 0;
    this.isZordActive = true;
    this.zordTimeLeft = this.heroStats.zordMaxTime;
    this.summonTimer = 0.9;
    this.phase = 'summoning';

    const zordStartMs = performance.now();
    this.zordRig = buildIndividualZord(this.scene, RED_RANGER.zord);
    this.perf.recordLoadDuration('zordLoadMs', performance.now() - zordStartMs);
    this.zordRig.root.position = new Vector3(this.playerPos.x, 18, this.playerPos.z);
    this.zordRig.root.rotation.y = this.playerYaw;
    this.rangerRig?.root.setEnabled(false);

    this.sound.playZordSummon();
    this.impactFlashTimer = 0.15;
    this.speedLinesTimer = 0.6;
    this.vfx.pillar(this.playerPos, RED_RANGER.zord.emissiveColor, 4.2, 40, 1.1);
    this.vfx.shockwave(this.playerPos, RED_RANGER.zord.emissiveColor, 16, 0.85, 0.55);
    this.shakeIntensity = 0.75;
    this.showBanner(`${RED_RANGER.zord.name.toUpperCase()} ONLINE!`, `${RED_RANGER.zord.weaponName} engaged`, RED_RANGER.zord.emissiveColor);
    this.damageEnemiesInRadius(this.playerPos, 14, 105, true, 90, true, undefined, 'zord');
  }

  private tryCombineMegazord() {
    if (this.isMegazordActive) return;
    if (this.megazordCharge < 100) {
      this.showBanner('MEGAZORD CHARGING', `${Math.round(this.megazordCharge)}% — Keep fighting to unleash Megazord Overdrive!`, '#38bdf8');
      return;
    }
    if (this.zordRig) {
      this.zordRig.dispose();
      this.zordRig = null;
    }
    this.megazordCharge = 0;
    this.zordCharge = 0;
    this.isZordActive = true;
    this.isMegazordActive = true;
    this.zordTimeLeft = this.heroStats.zordMaxTime + 4;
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

    this.sound.playMegazordCombine();
    this.vfx.megazordCombineBeams(this.playerPos);
    this.shakeIntensity = 1.1;
    this.hp = Math.min(this.maxHp, this.hp + 55);
    this.showBanner('MEGAZORD OVERDRIVE!', 'Colossal Power Sword Armed!', '#fef08a');
    this.damageEnemiesInRadius(this.playerPos, 18, 160, true, 120, true, undefined, 'megazord');
  }

  private tryAttack(input: 'light' | 'heavy' | 'charged') {
    if (this.finisherTimer > 0 || this.morphTimer > 0) return;
    const isHeavyInput = input === 'heavy' || input === 'charged';
    if (isHeavyInput && this.cooldowns.heavy > 0) return;
    if (!isHeavyInput && this.cooldowns.attack > 0) return;

    const forward = new Vector3(Math.sin(this.playerYaw), 0, Math.cos(this.playerYaw));
    const trimAccent = ARMOR_TRIMS[this.armorTrim].accent;

    if (this.isMegazordActive) {
      this.comboStep = (this.comboStep + 1) % 3;
      this.comboResetTimer = 1.4;
      this.cooldowns.attack = isHeavyInput ? 0.92 : 0.5;
      if (isHeavyInput) this.cooldowns.heavy = 1.15;
      this.mechAttackTimer = this.mechAttackDuration;
      this.sound.playHeavy();
      const strikePos = this.playerPos.add(forward.scale(8.0));
      if (this.comboStep === 2 || isHeavyInput) {
        this.vfx.animeCrossSlash(strikePos, this.playerYaw, '#facc15', isHeavyInput ? 9.5 : 8.0);
        this.impactFlashTimer = 0.08;
      } else {
        this.vfx.slashArc(strikePos, this.playerYaw, '#facc15', 7.4, 0.34);
      }
      this.vfx.shockwave(strikePos, isHeavyInput ? '#f97316' : '#38bdf8', isHeavyInput ? 14 : 10, 0.45, 0.46);
      this.shakeIntensity = isHeavyInput ? 0.58 : 0.32;
      this.damageEnemiesInRadius(
        strikePos,
        isHeavyInput ? 14 : 10.5,
        Math.round((isHeavyInput ? 210 : 120 + this.comboStep * 26) * this.heroStats.damageMult),
        isHeavyInput || this.comboStep === 2,
        isHeavyInput ? 95 : 44,
        true,
        undefined,
        'megazord'
      );
      return;
    }

    if (this.isZordActive) {
      this.cooldowns.attack = isHeavyInput ? 0.85 : 0.46;
      if (isHeavyInput) this.cooldowns.heavy = 1.1;
      this.mechAttackTimer = 0.5;
      const targetEnd = this.playerPos.add(new Vector3(0, 3.2, 0)).add(forward.scale(26));
      this.sound.playSpecial();
      this.vfx.beam(
        this.playerPos.add(new Vector3(0, 3.8, 0)).add(forward.scale(2.5)),
        targetEnd,
        RED_RANGER.zord.emissiveColor,
        isHeavyInput ? 1.5 : 0.9,
        0.35
      );
      this.shakeIntensity = isHeavyInput ? 0.42 : 0.2;
      if (isHeavyInput) {
        const stompPos = this.playerPos.add(forward.scale(5));
        this.vfx.shockwave(stompPos, RED_RANGER.zord.emissiveColor, 11, 0.5, 0.4);
        this.damageEnemiesInRadius(stompPos, 11, Math.round(125 * this.heroStats.damageMult), true, 80, true, undefined, 'zord');
      } else {
        this.spawnProjectile(
          this.playerPos.add(new Vector3(0, 3.4, 0)).add(forward.scale(3)),
          forward.scale(38),
          true,
          Math.round(72 * this.heroStats.damageMult),
          RED_RANGER.zord.emissiveColor,
          1.3
        );
      }
      return;
    }

    // Aerial Slam Attack when attacking airborne
    if (!this.grounded) {
      const aSpec = RED_ATTACK_SPECS.aerial;
      const dmg = computeAttackDamage(RED_RANGER.attackDamage, aSpec, this.tier, this.heroStats, this.combo);
      this.attackIsHeavy = true;
      this.attackDuration = aSpec.duration;
      this.attackTimer = aSpec.duration;
      if (this.rangerRig instanceof RedRangerGlbRig) this.rangerRig.playClip('HeavyAttack', false, 1.18, true);
      this.cooldowns.attack = aSpec.cooldown;
      if (this.playerPos.y > 0.8) {
        this.playerVel.y = -36;
        this.aerialSlamPending = true;
        this.aerialSlamDamage = dmg;
      } else {
        this.playerPos.y = 0;
        this.playerVel.y = 0;
        this.grounded = true;
        this.triggerAerialSlamImpact(dmg, trimAccent);
      }
      return;
    }

    // Check contextual Sword Finisher eligibility (staggered enemy or <28% HP non-boss)
    const finisherTarget = this.findContextualFinisherTarget();
    let moveKind: AttackMoveKind;
    if (finisherTarget && input !== 'charged') {
      moveKind = 'finisher';
      const dx = finisherTarget.position.x - this.playerPos.x;
      const dz = finisherTarget.position.z - this.playerPos.z;
      this.playerYaw = Math.atan2(dx, dz);
    } else if (input === 'charged') {
      const cost = RED_ATTACK_SPECS.charged.energyCost;
      if (this.energy >= cost) {
        moveKind = 'charged';
        this.energy = Math.max(0, this.energy - cost);
      } else {
        moveKind = 'heavy';
      }
    } else if (input === 'heavy') {
      moveKind = 'heavy';
    } else {
      const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      moveKind = selectLightComboMove(this.comboStep, sprinting);
    }

    const spec = RED_ATTACK_SPECS[moveKind];
    const dmg = computeAttackDamage(RED_RANGER.attackDamage, spec, this.tier, this.heroStats, this.combo);

    this.lastAttackComboStep = spec.comboStep;
    this.attackIsHeavy = spec.isHeavyAnim;
    this.attackDuration = spec.duration;
    this.attackTimer = spec.duration;
    if (this.rangerRig instanceof RedRangerGlbRig) {
      const attackClip = moveKind === 'finisher' ? 'SwordFinisher'
        : moveKind === 'heavy' || moveKind === 'charged' || moveKind === 'sprint' ? 'HeavyAttack'
          : moveKind === 'light2' ? 'LightAttack2'
            : moveKind === 'light3' ? 'LightAttack3' : 'LightAttack1';
      const attackSpeed = attackClip === 'HeavyAttack' ? 1.18 : attackClip === 'LightAttack2' ? 1.35 : attackClip === 'LightAttack3' ? 1.28 : 1.32;
      this.rangerRig.playClip(attackClip, false, attackSpeed, true);
    }
    this.cooldowns.attack = spec.cooldown;
    if (moveKind === 'heavy' || moveKind === 'charged') {
      this.cooldowns.heavy = moveKind === 'charged' ? spec.cooldown : this.maxCooldowns.heavy;
    }
    if (moveKind === 'finisher') {
      this.finisherTimer = spec.duration;
      this.speedLinesTimer = 0.55;
      this.impactFlashTimer = 0.1;
    } else if (moveKind === 'light1' || moveKind === 'light2' || moveKind === 'light3') {
      this.comboStep = (spec.comboStep + 1) % 3;
      this.comboResetTimer = 1.3;
    } else {
      this.comboStep = 0;
      this.comboResetTimer = 1.0;
    }

    const strikeColor = moveKind === 'finisher' || moveKind === 'charged' ? '#fde047' : trimAccent;
    this.pendingStrikes.push({
      timer: spec.hitDelay,
      moveKind,
      dmg,
      poiseDamage: spec.poiseDamage,
      range: spec.range,
      breaksShield: spec.breaksShield,
      knockback: spec.knockback,
      hitstopSec: spec.hitstopSec,
      shake: spec.shake,
      color: strikeColor,
      comboStep: spec.comboStep,
      forwardOffset: spec.forwardOffset,
      yaw: this.playerYaw,
      hitEnemyIds: new Set<number>(),
    });

    const lungeDist =
      moveKind === 'sprint' ? 1.65 : moveKind === 'finisher' ? 1.05 : moveKind === 'charged' ? 1.2 : moveKind === 'heavy' ? 0.72 : 0.52;
    this.playerPos.x += Math.sin(this.playerYaw) * lungeDist;
    this.playerPos.z += Math.cos(this.playerYaw) * lungeDist;
  }

  private findContextualFinisherTarget(): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDist = Infinity;
    for (const e of this.enemies) {
      if (!isEnemyAlive(e)) continue;
      const d = Math.hypot(e.position.x - this.playerPos.x, e.position.z - this.playerPos.z);
      if (canTriggerContextualFinisher(e, d, 7.2 + e.radius) && d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private trySpecial() {
    if (this.cooldowns.special > 0 || this.morphTimer > 0 || this.finisherTimer > 0) return;
    const spec = RED_ATTACK_SPECS.special;
    if (this.energy < spec.energyCost && !this.isZordActive) {
      this.showBanner('LOW IGNIS ENERGY', `Requires ${spec.energyCost} Energy for Inferno Wave`, '#f59e0b');
      return;
    }
    this.cooldowns.special = this.heroStats.specialCooldown;
    if (!this.isZordActive) this.energy = Math.max(0, this.energy - spec.energyCost);

    const dmg = Math.round(
      computeAttackDamage(RED_RANGER.attackDamage, spec, this.tier, this.heroStats, this.combo) *
        (this.isMegazordActive ? 2.1 : this.isZordActive ? 1.55 : 1)
    );
    const color = ARMOR_TRIMS[this.armorTrim].accent;
    this.sound.playSpecial();
    this.shakeIntensity = spec.shake;
    this.specialTimer = spec.duration;
    if (this.rangerRig instanceof RedRangerGlbRig) this.rangerRig.playClip('SpecialAttack', false, 1.15, true);
    this.showBanner('INFERNO WAVE', 'Guard-breaking triple blazing volley!', color);

    if (!this.isZordActive && !this.isMegazordActive) {
      this.pendingStrikes.push({
        timer: spec.hitDelay,
        moveKind: 'special',
        dmg,
        poiseDamage: spec.poiseDamage,
        range: 7.4,
        breaksShield: true,
        knockback: true,
        hitstopSec: spec.hitstopSec,
        shake: spec.shake,
        color,
        comboStep: 2,
        forwardOffset: 0,
        yaw: this.playerYaw,
        hitEnemyIds: new Set<number>(),
      });
    } else {
      [-0.36, 0, 0.36].forEach((offset) => {
        const yaw = this.playerYaw + offset;
        const dir = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
        this.spawnProjectile(
          this.playerPos.add(new Vector3(0, 1.8, 0)).add(dir.scale(1.8)),
          dir.scale(30),
          true,
          Math.round(dmg * 1.15),
          color,
          1.3
        );
      });
      this.vfx.slashArc(this.playerPos, this.playerYaw, color, 7.2, 0.35);
      this.damageEnemiesInRadius(this.playerPos, 8.2, Math.round(dmg * 0.72), true, spec.poiseDamage, true);
    }
  }

  private tryUltimate() {
    if (this.cooldowns.ultimate > 0 || this.morphTimer > 0) return;
    const spec = RED_ATTACK_SPECS.ultimate;
    if (this.energy < spec.energyCost && !this.isMegazordActive) {
      this.showBanner('LOW IGNIS ENERGY', `Requires ${spec.energyCost} Energy for Solaris Meteor`, '#f59e0b');
      return;
    }
    this.ultimateUses++;
    this.cooldowns.ultimate = this.maxCooldowns.ultimate;
    if (!this.isMegazordActive) this.energy = Math.max(0, this.energy - spec.energyCost);

    const dmg = Math.round(
      computeAttackDamage(RED_RANGER.attackDamage, spec, this.tier, this.heroStats, this.combo) *
        (this.isMegazordActive ? 2.2 : 1)
    );
    const color = ARMOR_TRIMS[this.armorTrim].accent;
    this.sound.playUltimate();
    this.ultimateTimer = spec.duration;
    if (this.rangerRig instanceof RedRangerGlbRig) this.rangerRig.playClip('UltimateAttack', false, 1.08, true);
    this.impactFlashTimer = 0.16;
    this.speedLinesTimer = 0.65;
    this.showBanner(
      this.isMegazordActive ? 'MEGAZORD FINAL SLASH!' : `${RED_RANGER.ultimateName.toUpperCase()}!`,
      'ULTIMATE FINISHER',
      '#fef08a'
    );

    if (!this.isZordActive && !this.isMegazordActive) {
      this.pendingStrikes.push({
        timer: spec.hitDelay,
        moveKind: 'ultimate',
        dmg,
        poiseDamage: spec.poiseDamage,
        range: spec.range,
        breaksShield: true,
        knockback: true,
        hitstopSec: spec.hitstopSec,
        shake: spec.shake,
        color,
        comboStep: 2,
        forwardOffset: 0,
        yaw: this.playerYaw,
        hitEnemyIds: new Set<number>(),
      });
      return;
    }

    this.shakeIntensity = 0.9;
    this.vfx.pillar(this.playerPos, color, 5.4, 44, 1.2);
    this.vfx.shockwave(this.playerPos, '#fef08a', 22, 0.9, 0.72);
    this.vfx.animeCrossSlash(this.playerPos, this.playerYaw, color, this.isMegazordActive ? 12 : 7);
    this.damageEnemiesInRadius(this.playerPos, 22, dmg, true, spec.poiseDamage, true, undefined, this.isMegazordActive ? 'megazord' : 'ultimate');
    this.enemies.forEach((e) => {
      this.vfx.beam(this.playerPos.add(new Vector3(0, 12, 0)), e.position.add(new Vector3(0, 1.5, 0)), color, 0.95, 0.48);
    });
  }

  private triggerAerialSlamImpact(dmg: number, color: string) {
    this.sound.playHeavy();
    this.shakeIntensity = 0.42;
    this.vfx.shockwave(this.playerPos, color, 9, 0.45, 0.4);
    this.vfx.animeCrossSlash(this.playerPos, this.playerYaw, color, 5.2);
    this.damageEnemiesInRadius(this.playerPos, 9, dmg, true, RED_ATTACK_SPECS.aerial.poiseDamage, true, undefined, 'aerial');
    this.addFloatingText(this.playerPos.add(new Vector3(0, 2.8, 0)), 'AERIAL SLAM!', color, true);
  }

  private updatePendingStrikes(dt: number) {
    for (let i = this.pendingStrikes.length - 1; i >= 0; i--) {
      const s = this.pendingStrikes[i];
      s.timer -= dt;
      if (s.timer > 0) continue;
      this.pendingStrikes.splice(i, 1);

      const fwdX = Math.sin(s.yaw);
      const fwdZ = Math.cos(s.yaw);
      this._tmpStrikePos.set(
        this.playerPos.x + fwdX * s.forwardOffset,
        this.playerPos.y,
        this.playerPos.z + fwdZ * s.forwardOffset
      );

      const hasSocket =
        this.rangerRig instanceof RedRangerGlbRig &&
        this.rangerRig.getWeaponWorldPosition(this._tmpWeaponPos);

      if (s.moveKind === 'light1' || s.moveKind === 'light2' || s.moveKind === 'light3' || s.moveKind === 'sprint') {
        this.sound.playAttack(s.comboStep, false);
        const slashScale = s.moveKind === 'sprint' ? 4.8 : 3.2 + (s.comboStep === 2 ? 1.2 : 0);
        this.vfx.slashArc(this._tmpStrikePos, s.yaw, s.color, slashScale, 0.22);
        // A smaller follow-through echo adds blade momentum without creating another damage window.
        if (s.comboStep === 2 || s.moveKind === 'sprint') {
          const echoPos = this._tmpStrikePos.add(new Vector3(-Math.sin(s.yaw) * 0.42, 0.18, -Math.cos(s.yaw) * 0.42));
          this.vfx.slashArc(echoPos, s.yaw, '#fff1b8', slashScale * 0.72, 0.16, 0.08);
        }
        if (hasSocket) {
          this.vfx.slashArc(this._tmpWeaponPos, s.yaw, s.color, 1.45, 0.18, -0.12);
          this.vfx.sparkBurst(this._tmpWeaponPos, s.color, s.comboStep === 2 || s.moveKind === 'sprint' ? 7 : 4);
        }
        if (s.moveKind === 'sprint') {
          this.addFloatingText(this.playerPos.add(new Vector3(0, 2.6, 0)), 'BLITZ SLASH!', s.color, true);
        }
        const hitAny = this.damageEnemiesInRadius(this._tmpStrikePos, s.range, s.dmg, s.knockback, s.poiseDamage, s.breaksShield, s.hitEnemyIds, s.moveKind === 'sprint' ? 'heavy' : 'light');
        if (hitAny && s.hitstopSec > 0) {
          this.hitstopTimer = Math.max(this.hitstopTimer, s.hitstopSec);
          this.shakeIntensity = Math.max(this.shakeIntensity, s.shake);
        }
      } else if (s.moveKind === 'heavy' || s.moveKind === 'charged') {
        this.sound.playHeavy();
        const isCharged = s.moveKind === 'charged';
        this.vfx.shockwave(this._tmpStrikePos, s.color, isCharged ? 9.2 : 6.8, isCharged ? 0.52 : 0.42, isCharged ? 0.48 : 0.36);
        this.vfx.animeCrossSlash(this.playerPos, s.yaw, s.color, isCharged ? 6.4 : 4.6);
        if (hasSocket) {
          this.vfx.slashArc(this._tmpWeaponPos, s.yaw, '#fde047', isCharged ? 2.1 : 1.75, 0.22, -0.12);
          this.vfx.sparkBurst(this._tmpWeaponPos, '#fde047', isCharged ? 10 : 8);
        }
        if (isCharged) {
          this.impactFlashTimer = 0.12;
          this.speedLinesTimer = 0.45;
          this.addFloatingText(this.playerPos.add(new Vector3(0, 2.9, 0)), 'FLARE BREAK!', '#fde047', true);
        }
        this.shakeIntensity = Math.max(this.shakeIntensity, s.shake);
        this.damageEnemiesInRadius(this._tmpStrikePos, s.range, s.dmg, true, s.poiseDamage, true, s.hitEnemyIds, 'heavy');
      } else if (s.moveKind === 'finisher') {
        this.sound.playUltimate();
        this.impactFlashTimer = 0.15;
        this.speedLinesTimer = 0.55;
        this.shakeIntensity = s.shake;
        this.vfx.shockwave(this._tmpStrikePos, '#fde047', 9.2, 0.52, 0.48);
        this.vfx.animeCrossSlash(this._tmpStrikePos, s.yaw, '#ff5522', 6.4);
        if (hasSocket) {
          this.vfx.slashArc(this._tmpWeaponPos, s.yaw, '#fef08a', 2.35, 0.24, -0.12);
          this.vfx.sparkBurst(this._tmpWeaponPos, '#fef08a', 10);
        }
        this.damageEnemiesInRadius(this._tmpStrikePos, s.range, s.dmg, true, s.poiseDamage, true, s.hitEnemyIds, 'ultimate');
        this.energy = Math.min(this.maxEnergy, this.energy + RED_ATTACK_SPECS.finisher.energyGainOnHit);
        this.addFloatingText(this.playerPos.add(new Vector3(0, 3.0, 0)), 'SWORD FINISHER!', '#fde047', true);
      } else if (s.moveKind === 'special') {
        [-0.36, 0, 0.36].forEach((offset) => {
          const yaw = s.yaw + offset;
          const dir = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
          const origin = hasSocket
            ? this._tmpWeaponPos.clone()
            : this.playerPos.add(new Vector3(0, 1.5, 0)).add(dir.scale(1.6));
          this.vfx.sparkBurst(origin, s.color, 5);
          this.spawnProjectile(origin, dir.scale(29), true, Math.round(s.dmg * 1.15), s.color, 1.25);
        });
        this.vfx.slashArc(this.playerPos, s.yaw, s.color, 6.8, 0.35);
        this.shakeIntensity = s.shake;
        this.damageEnemiesInRadius(this.playerPos, s.range, Math.round(s.dmg * 0.7), true, s.poiseDamage, true, s.hitEnemyIds, 'special');
      } else if (s.moveKind === 'ultimate') {
        this.shakeIntensity = s.shake;
        this.vfx.pillar(this.playerPos, s.color, 5.4, 44, 1.2);
        this.vfx.shockwave(this.playerPos, '#fef08a', 22, 0.9, 0.72);
        this.vfx.animeCrossSlash(this.playerPos, s.yaw, s.color, 7);
        this.damageEnemiesInRadius(this.playerPos, s.range, s.dmg, true, s.poiseDamage, true, s.hitEnemyIds, 'ultimate');
        this.enemies.forEach((e) => {
          this.vfx.beam(this.playerPos.add(new Vector3(0, 12, 0)), e.position.add(new Vector3(0, 1.5, 0)), s.color, 0.95, 0.48);
        });
      }
    }
  }

  private spawnProjectile(pos: Vector3, vel: Vector3, fromPlayer: boolean, damage: number, color: string, life = 1.4) {
    const sphere = MeshBuilder.CreateSphere('proj', { diameter: fromPlayer ? 0.52 : 0.46, segments: 8 }, this.scene);
    sphere.position = pos.clone();
    const horizontalSpeed = Math.hypot(vel.x, vel.z);
    sphere.scaling.set(0.72, 0.72, 1.9);
    sphere.rotation.y = Math.atan2(vel.x, vel.z);
    sphere.rotation.x = -Math.atan2(vel.y, horizontalSpeed);
    const mat = new StandardMaterial('proj_mat', this.scene);
    const c = Color3.FromHexString(color);
    mat.diffuseColor = c;
    mat.emissiveColor = c.scale(3.1);
    mat.disableLighting = true;
    sphere.material = mat;
    this.projectiles.push({ mesh: sphere, position: pos.clone(), velocity: vel, fromPlayer, damage, color, life });
  }

  private damageEnemiesInRadius(
    center: Vector3,
    radius: number,
    amount: number,
    knockback: boolean,
    poiseDamage = 24,
    breaksShield = false,
    alreadyHit?: Set<number>,
    category: EnvironmentDamageCategory = 'light',
    affectEnvironment = true
  ): boolean {
    if (affectEnvironment) this.env?.damage(center, radius, amount, category);
    let hitAny = false;
    // Also shatter destructible Energon crates inside the arena!
    if (this.env) {
      for (const c of this.env.crates) {
        if (!c.alive) continue;
        const d = Math.hypot(center.x - c.position.x, center.z - c.position.z);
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

    const candidates: number[] = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!isEnemyAlive(e)) continue;
      const dist = Math.hypot(center.x - e.position.x, center.z - e.position.z);
      if (dist <= radius + e.radius) {
        candidates.push(e.id);
      }
    }
    const freshIds = alreadyHit ? filterUnhitTargets(candidates, alreadyHit) : candidates;
    const hitSet = new Set(freshIds);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!hitSet.has(e.id) || !isEnemyAlive(e)) continue;
      this.applyDamageToEnemy(e, i, amount, knockback, poiseDamage, breaksShield);
      hitAny = true;
    }
    if (hitAny && knockback) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
    }
    return hitAny;
  }

  private applyDamageToEnemy(
    e: EnemyEntity,
    idx: number,
    amount: number,
    crit: boolean,
    poiseDamage = 20,
    breaksShield = false
  ) {
    if (!isEnemyAlive(e)) return;
    const isStaggered = e.staggerTimer > 0;
    const isVulnerable = e.vulnerableTimer > 0;

    // Frontal Shield Guardian check
    const guard = evaluateShieldBlock(
      e.kind,
      e.yaw,
      this.playerPos.x,
      this.playerPos.z,
      e.position.x,
      e.position.z,
      breaksShield,
      isStaggered
    );

    const vulnMult = isStaggered ? 1.48 : isVulnerable ? 1.32 : 1.0;
    const dmg = Math.max(1, Math.round(amount * guard.damageMult * vulnMult * (0.94 + Math.random() * 0.12)));
    e.hp -= dmg;
    e.hurtTimer = 0.15;
    if (e.hp > 0) {
      if (guard.blocked) e.glbRig?.play('block', false);
      else if (isStaggered) e.glbRig?.play('stagger', false);
      else e.glbRig?.play('hit', false);
    }
    e.hitFlashMat.baseColor = guard.blocked ? Color3.FromHexString('#38bdf8') : new Color3(1, 1, 1);

    if (guard.blocked) {
      this.vfx.sparkBurst(e.position.add(new Vector3(0, 1.5 * e.scale, 0)), '#38bdf8', 5);
      this.addFloatingText(e.position.add(new Vector3(0, 2.8 * e.scale, 0)), `GUARDED (${dmg})`, '#38bdf8', false);
      this.sound.playHit(false);
    } else {
      if (!isStaggered) {
        e.poise = Math.max(0, e.poise - Math.round(poiseDamage * guard.poiseMult));
        if (e.poise <= 0) {
          e.staggerTimer = e.isBossTier ? 3.2 : 2.3;
          e.windupTimer = 0;
          e.telegraphRing.setEnabled(false);
          this.impactFlashTimer = Math.max(this.impactFlashTimer, 0.08);
          this.addFloatingText(e.position.add(new Vector3(0, 3.3 * e.scale, 0)), 'STAGGERED!', '#38bdf8', true);
        }
      }
      this.sound.playHit(crit || isStaggered || isVulnerable);
      this.vfx.sparkBurst(
        e.position.add(new Vector3(0, 1.5 * e.scale, 0)),
        crit || isStaggered || isVulnerable ? '#fde047' : '#fb923c',
        crit ? 8 : 4
      );
      this.addFloatingText(
        e.position.add(new Vector3(0, 2.5 * e.scale, 0)),
        `${dmg}${crit || isStaggered || isVulnerable ? '!' : ''}`,
        isStaggered || isVulnerable ? '#38bdf8' : crit ? '#fde047' : '#ffffff',
        crit || isStaggered || isVulnerable
      );
    }

    // Berserker enrage check
    if (shouldBerserkerEnrage(e.kind, e.enraged, e.hp, e.maxHp)) {
      e.enraged = true;
      e.speed *= 1.4;
      e.damage = Math.round(e.damage * 1.35);
      e.auraMesh?.setEnabled(true);
      this.vfx.shockwave(e.position, '#fb7185', 6.5, 0.45, 0.25);
      this.addFloatingText(e.position.add(new Vector3(0, 3.5 * e.scale, 0)), 'ENRAGED!', '#fb7185', true);
    }

    this.combo++;
    this.highestCombo = Math.max(this.highestCombo, this.combo);
    this.comboTimer = 4.0;
    this.score += dmg * (1 + Math.min(4, Math.floor(this.combo / 5)));
    this.energy = Math.min(this.maxEnergy, this.energy + (guard.blocked ? 2 : crit ? 7 : 4.5));
    const zMult = this.heroStats.zordChargeMult;
    this.zordCharge = Math.min(100, this.zordCharge + (e.isBossTier ? 4.8 : 3.4) * zMult);
    this.megazordCharge = Math.min(100, this.megazordCharge + (e.isBossTier ? 4.5 : 2.8) * zMult);

    this.env?.impact(e.position, Math.min(5.2, 1.35 + amount * 0.018), crit || isStaggered || isVulnerable ? 1.35 : 0.85);

    if (crit && !e.isBossTier && !guard.blocked) {
      const push = e.position.subtract(this.playerPos);
      push.y = 0;
      if (push.lengthSquared() > 0.01) {
        push.normalize();
        e.velocity.addInPlace(push.scale(10.5));
      }
    }

    if (e.hp <= 0) {
      this.defeatEnemy(e, idx);
    }
  }

  /**
   * Transitions an enemy out of active AI/combat into its death animation phase.
   * Score, kill count, orbs, and boss transitions execute exactly once.
   */
  private defeatEnemy(e: EnemyEntity, idx?: number): void {
    const transition = transitionEnemyToDefeated(e);
    if (!transition.transitioned) return;

    const removeIdx = idx !== undefined && this.enemies[idx] === e ? idx : this.enemies.indexOf(e);
    if (removeIdx !== -1) {
      this.enemies.splice(removeIdx, 1);
    }
    if (this.lockedEnemyId === e.id) {
      this.lockedEnemyId = null;
    }

    this.enemiesDefeated++;
    if (e.isBossTier) this.bossesDefeated++;
    this.vfx.explosion(
      e.position.add(new Vector3(0, 1.3 * e.scale, 0)),
      e.isBossTier ? '#fbbf24' : '#f97316',
      e.scale * 4.0,
      0.52
    );
    if (e.isBossTier) {
      this.impactFlashTimer = 0.22;
      this.speedLinesTimer = 0.9;
    }
    this.score += e.scoreValue;
    this.spawnOrb(e.position, Math.random() < 0.35 ? 'heal' : Math.random() < 0.65 ? 'energy' : 'zord');

    // Keep defeated enemy alive visually for its GLB death clip or procedural collapse fallback.
    this.dyingEnemies.push(e);
    this.checkWaveClear();
  }

  private updateDyingEnemies(dt: number): void {
    for (let i = this.dyingEnemies.length - 1; i >= 0; i--) {
      const e = this.dyingEnemies[i];
      if (e.hurtTimer > 0) {
        e.hurtTimer = Math.max(0, e.hurtTimer - dt);
        if (e.hurtTimer <= 0) e.hitFlashMat.baseColor = e.baseColor;
      }
      const done = updateDyingEnemyState(e, dt);
      if (done) {
        this.dyingEnemies.splice(i, 1);
        disposeEnemy(e);
      }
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

  private spawnHazardZone(pos: Vector3, radius: number, damage: number, delay = 1.25, color = '#c084fc') {
    const ring = MeshBuilder.CreateTorus(
      'hazard_zone',
      { diameter: radius * 2, thickness: 0.28, tessellation: 28 },
      this.scene
    );
    ring.position.set(pos.x, 0.12, pos.z);
    const mat = new StandardMaterial('hazard_mat', this.scene);
    mat.diffuseColor = Color3.FromHexString(color);
    mat.emissiveColor = Color3.FromHexString(color).scale(2.4);
    mat.alpha = 0.8;
    mat.disableLighting = true;
    ring.material = mat;
    this.hazards.push({
      mesh: ring,
      position: new Vector3(pos.x, 0, pos.z),
      radius,
      timer: delay,
      duration: delay,
      damage,
      color,
      detonated: false,
    });
  }

  private checkWaveClear() {
    if (this.enemies.length > 0) return;
    if (
      hasMandatoryBeaconObjective(this.levelSpec) &&
      this.missionBeaconsRequired > 0 &&
      this.missionBeaconsActivated < this.missionBeaconsRequired
    ) {
      const remaining = this.missionBeaconsRequired - this.missionBeaconsActivated;
      this.showBanner('RELAY OBJECTIVE INCOMPLETE', `${remaining} energy relay(s) still require synchronization.`, '#38bdf8');
      return;
    }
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

    const metrics = {
      elapsedSeconds: this.elapsed,
      damageTaken: this.damageTaken,
      maxHp: this.maxHp,
      score: this.score,
      maxCombo: this.highestCombo,
      enemiesDefeated: this.enemiesDefeated,
      bossDefeated: this.bossesDefeated > 0,
      beaconsActivated: this.missionBeaconsActivated,
      beaconsTotal: this.missionBeaconsRequired,
      ultimateUses: this.ultimateUses,
    };
    const hasBeacons = this.levelSpec.waves.some((wave) => (wave.beaconCount ?? 0) > 0);
    const evaluation = evaluateMission(this.levelSpec.level, metrics, {
      isBossLevel: Boolean(this.levelSpec.isBossLevel),
      hasBeacons,
    });
    const rewardXp = Math.round(this.levelSpec.rewardXp * this.difficultyTuning.rewardMultiplier);
    const { coresEarned } = SaveManager.recordCompletion(
      this.levelSpec.level,
      evaluation.stars,
      this.score,
      rewardXp,
      this.difficultyTuning.rewardMultiplier
    );

    const saved = SaveManager.load();
    const achievements = getNewAchievements({
      level: this.levelSpec.level,
      isBossLevel: Boolean(this.levelSpec.isBossLevel),
      difficulty: this.difficultyId,
      rank: evaluation.rank,
      metrics,
      completedMissionCount: Object.keys(saved.completedLevels).length,
    }, saved.achievementIds);
    const { bonusMorphCores: newChallengeCores } = getNewlyCompletedChallenges(
      evaluation.challengeResults,
      saved.missionRecords[this.levelSpec.level]?.completedChallenges ?? []
    );

    const persisted = SaveManager.recordMissionResult(this.levelSpec.level, {
      rank: evaluation.rank,
      elapsedSeconds: this.elapsed,
      completedChallenges: evaluation.challengeResults.filter((challenge) => challenge.completed).map((challenge) => challenge.id),
      achievementIds: achievements.map((achievement) => achievement.id),
      bonusMorphCores: newChallengeCores,
    });
    const bonusCores = persisted.bossRewardCores + persisted.challengeRewardCores;
    const totalCores = coresEarned + bonusCores;
    const unlockedTitles = persisted.newlyUnlockedAchievements.map((id) => getAchievementById(id)?.title ?? id);
    this.lastRewards = {
      xp: rewardXp,
      cores: totalCores,
      score: this.score,
      stars: evaluation.stars,
      nextLevel: this.levelSpec.level < 30 ? this.levelSpec.level + 1 : null,
      rank: evaluation.rank,
      bonusCores,
      unlockedAchievements: unlockedTitles,
    };
    this.showBanner(
      'MISSION COMPLETE!',
      `RANK ${evaluation.rank} · +${rewardXp} XP · +${totalCores} Morph Cores${unlockedTitles.length ? ` · ${unlockedTitles.length} ACHIEVEMENT(S)` : ''}`,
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
        this.zordCharge = Math.min(100, this.zordCharge + 14 * this.heroStats.zordChargeMult);
        this.impactFlashTimer = 0.09;
        this.speedLinesTimer = 0.25;
        this.sound.playBeacon();
        this.addFloatingText(this.playerPos.add(new Vector3(0, 2.7, 0)), 'COUNTER! +25', '#38bdf8', true);
      }
      return;
    }
    let dmg = rawAmount * this.difficultyTuning.incomingDamageMultiplier;
    if (this.shieldTimer > 0) dmg *= 0.25;
    if (this.isMegazordActive) dmg *= 0.22;
    else if (this.isZordActive) dmg *= 0.45;
    dmg = dmg / TRANSFORMATION_MULTIPLIERS[this.tier].defense;
    const finalDmg = Math.max(1, Math.round(dmg));
    this.damageTaken += finalDmg;

    this.hp = Math.max(0, this.hp - finalDmg);
    this.env?.impact(this.playerPos, 1.8 + finalDmg * 0.035, rawAmount >= 22 ? 1.25 : 0.7);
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
      this.phase = 'defeat';
      this.sound.setMusicMode('off');
      this.exitPointerLock();
      this.sound.playDefeat();
      this.emitHud();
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
      this.updateDyingEnemies(dt);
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
    this.energy = Math.min(this.maxEnergy, this.energy + dt * this.heroStats.energyRegenPerSec);
    if (this.rmbHeld && this.phase === 'playing') {
      this.rmbChargeTime = Math.min(CHARGE_THRESHOLD_SEC + 0.4, this.rmbChargeTime + dt);
    }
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
        const accent = ARMOR_TRIMS[this.armorTrim].accent;
        this.impactFlashTimer = 0.14;
        this.speedLinesTimer = 0.55;
        this.vfx.pillar(this.playerPos, accent, 2.5 + this.tier * 0.5, 32, 0.85);
        this.vfx.shockwave(this.playerPos, accent, 8 + this.tier * 2, 0.65, 0.4);
        this.shakeIntensity = 0.28 + this.tier * 0.08;
        this.damageEnemiesInRadius(this.playerPos, 6 + this.tier * 2, 18 * this.tier, true, 40, true, undefined, 'special');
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
        this.showBanner('ZORD POWER DEPLETED', 'Returning to Red Ranger combat mode', '#94a3b8');
      }
    }

    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateDyingEnemies(dt);
    this.updateHazards(dt);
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
    let ix = 0;
    let iz = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const moveMag = Math.min(1, Math.hypot(ix, iz));
    const baseSpeed = this.isMegazordActive ? 11.5 : this.isZordActive ? 13.0 : this.heroStats.baseSpeed;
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
          this.triggerAerialSlamImpact(this.aerialSlamDamage, ARMOR_TRIMS[this.armorTrim].accent);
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
    // Identify living Legion Commanders for speed aura buff (within 12m)
    const commanders = this.enemies.filter((c) => isEnemyAlive(c) && c.kind === 'commander' && c.staggerTimer <= 0);

    // Coordinate group attacks so enemies don't dogpile simultaneously
    const tokenCandidates = this.enemies
      .filter((e) => isEnemyAlive(e))
      .map((e) => {
        const dx = this.playerPos.x - e.position.x;
        const dz = this.playerPos.z - e.position.z;
        return {
          id: e.id,
          kind: e.kind,
          dist: Math.hypot(dx, dz),
          windupTimer: e.windupTimer,
          staggerTimer: e.staggerTimer,
          attackCooldown: e.attackCooldown,
        };
      });
    const attackTokens = assignAttackTokens(tokenCandidates, this.difficultyTuning.maxConcurrentMelee);
    const tacticalNeighbors = this.enemies
      .filter((neighbor) => isEnemyAlive(neighbor))
      .map((neighbor) => ({
        id: neighbor.id,
        kind: neighbor.kind,
        position: { x: neighbor.position.x, z: neighbor.position.z },
      }));

    for (const e of this.enemies) {
      if (!isEnemyAlive(e)) continue;
      // Decay hit flash and the short-lived ranged-fire animation window.
      e.shotTimer = Math.max(0, e.shotTimer - dt);
      if (e.hurtTimer > 0) {
        e.hurtTimer = Math.max(0, e.hurtTimer - dt);
        if (e.hurtTimer <= 0) e.hitFlashMat.baseColor = e.baseColor;
      }

      // Decay boss vulnerability window & visually tint glow
      if (e.vulnerableTimer > 0) {
        e.vulnerableTimer = Math.max(0, e.vulnerableTimer - dt);
        if (e.vulnerableTimer > 0) {
          e.glowMat.emissiveColor = Color3.FromHexString('#38bdf8').scale(2.6 + Math.sin(this.time * 24) * 0.6);
        } else {
          e.glowMat.emissiveColor = e.enraged
            ? Color3.FromHexString('#fb7185').scale(3.0)
            : e.baseGlowColor.scale(2.2);
        }
      }

      // Stagger break state!
      if (e.staggerTimer > 0) {
        e.glbRig?.play('stagger', false);
        e.glbRig?.update(dt);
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
        e.root.position.set(
          e.position.x,
          e.hoverHeight > 0 ? e.hoverHeight + Math.sin(this.time * 3.8 + e.id) * 0.35 : 0,
          e.position.z
        );
        continue;
      } else {
        e.body.rotation.x = 0;
      }

      // Procedural fallback attack motion: windup poses resolve into a distinct strike and recovery.
      if (e.attackMotionTimer > 0) {
        e.attackMotionTimer = Math.max(0, e.attackMotionTimer - dt);
        const duration = e.kind === 'brute' || e.isBossTier ? 0.58 : 0.38;
        const progress = 1 - e.attackMotionTimer / duration;
        e.armR.rotation.x = Math.sin(Math.min(1, progress) * Math.PI) * (e.isBossTier ? 1.15 : 1.35);
        e.body.rotation.x = Math.sin(Math.min(1, progress) * Math.PI) * 0.12;
        if (e.attackMotionTimer <= 0) {
          e.armR.rotation.x = 0;
          e.body.rotation.x = 0;
        }
      }

      // Boss phase reveal: hold attacks during the cinematic pulse, then expose a punish window.
      if (e.phaseTransitionTimer > 0) {
        e.phaseTransitionTimer = Math.max(0, e.phaseTransitionTimer - dt);
        const pulse = 1 + Math.sin(this.time * 21) * 0.055;
        e.root.scaling.setAll(e.scale * pulse);
        e.telegraphRing.setEnabled(false);
        if (e.phaseTransitionTimer > 0) {
          e.root.position.set(e.position.x, e.hoverHeight, e.position.z);
          e.root.rotation.y = e.yaw;
          continue;
        }
        e.root.scaling.setAll(e.scale);
        e.vulnerableTimer = e.phaseRevealVulnerability;
        e.phaseRevealVulnerability = 0;
      }

      // Boss / Mini-Boss multi-phase escalation
      if (e.isBossTier) {
        const phaseCheck = evaluateBossPhase(e.kind, e.phase, e.hp, e.maxHp);
        if (phaseCheck.transitioned) {
          e.phase = phaseCheck.nextPhase;
          e.speed *= 1.14;
          e.damage = Math.round(e.damage * 1.12);
          const phaseProfile = getBossPhaseProfile(this.levelSpec.worldId, phaseCheck.nextPhase);
          e.vulnerableTimer = 0;
          e.phaseTransitionTimer = 1.65;
          e.phaseRevealVulnerability = phaseProfile.vulnerabilitySeconds;
          e.windupTimer = 0;
          e.attackCooldown = Math.max(e.attackCooldown, e.phaseTransitionTimer);
          e.telegraphRing.setEnabled(false);
          this.impactFlashTimer = 0.22;
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.68);
          this.vfx.shockwave(e.position, phaseProfile.accent, 21, 0.95, 0.72);
          this.showBanner(`${e.name} — ${phaseProfile.title}!`, `${phaseProfile.subtitle} · ${phaseProfile.signature}`, phaseProfile.accent);
        }
      }

      // Commander aura speed buff for nearby non-boss allies
      let auraSpeedMult = 1.0;
      if (!e.isBossTier && e.kind !== 'commander' && commanders.length > 0) {
        for (const cmd of commanders) {
          if (Math.hypot(cmd.position.x - e.position.x, cmd.position.z - e.position.z) <= 12) {
            auraSpeedMult = 1.22;
            break;
          }
        }
      }
      if (e.kind === 'commander' && e.auraMesh) {
        e.auraMesh.rotation.z += dt * 1.1;
        const pulse = 0.96 + Math.sin(this.time * 4 + e.id) * 0.06;
        e.auraMesh.scaling.set(pulse, pulse, 1);
      }
      if (e.kind === 'berserker' && e.enraged && e.auraMesh) {
        e.auraMesh.setEnabled(true);
        e.auraMesh.scaling.setAll(1 + Math.sin(this.time * 12) * 0.12);
      }

      // Apply knockback / boss charge velocity decay
      e.position.addInPlace(e.velocity.scale(dt));
      e.velocity.scaleInPlace(Math.max(0, 1 - dt * 6));

      const toPlayer = this.playerPos.subtract(e.position);
      toPlayer.y = 0;
      const dist = toPlayer.length();
      const dir = dist > 0.01 ? toPlayer.scale(1 / dist) : new Vector3(0, 0, 1);
      const targetYaw = Math.atan2(dir.x, dir.z);

      // Shield guardians turn more deliberately so flanking dashes reward the player
      if (e.hasFrontalShield && e.windupTimer <= 0) {
        let diff = targetYaw - e.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        e.yaw += diff * Math.min(1, dt * 3.8);
      } else {
        e.yaw = targetYaw;
      }

      const spec = ENEMY_ARCHETYPES[e.kind];
      const hasToken = attackTokens.has(e.id);

      if (e.windupTimer > 0) {
        e.windupTimer -= dt;
        e.telegraphRing.setEnabled(true);
        const pulse = 0.85 + Math.sin(this.time * 24) * 0.22;
        e.telegraphRing.scaling.setAll(pulse);
        e.armR.rotation.x = -1.6;
        if (e.windupTimer <= 0) {
          e.telegraphRing.setEnabled(false);
          e.attackMotionTimer = e.kind === 'brute' || e.isBossTier ? 0.58 : 0.38;
          const phaseCdScale = e.isBossTier ? (e.phase >= 3 ? 0.72 : e.phase === 2 ? 0.85 : 1.0) : e.enraged ? 0.72 : 1.0;
          e.attackCooldown = e.baseCooldown * phaseCdScale;

          if (e.kind === 'blaster' || e.kind === 'flyer') {
            const fireY = e.hoverHeight > 0 ? e.hoverHeight + 0.5 : 1.8 * e.scale;
            const aimTarget = this.playerPos.add(new Vector3(0, 1.4, 0));
            const fireOrigin = new Vector3(e.position.x, fireY, e.position.z).add(dir.scale(1.0));
            const aimDir = aimTarget.subtract(fireOrigin).normalize();
            const shotColor = e.kind === 'flyer' ? '#22d3ee' : '#f97316';
            e.shotTimer = 0.62;
            e.glbRig?.play('shoot', false, 1.08);
            this.vfx.sparkBurst(fireOrigin, shotColor, 7);
            this.spawnProjectile(
              fireOrigin,
              aimDir.scale(e.kind === 'flyer' ? 20 : 18),
              false,
              e.damage,
              shotColor,
              2.3
            );
          } else if (e.kind === 'specialist') {
            e.shotTimer = 0.62;
            e.glbRig?.play('shoot', false, 1.0);
            // Plasma Adept summons a telegraphed AoE hazard zone at the player's feet
            this.spawnHazardZone(this.playerPos.clone(), 4.2, e.damage, 1.25);
            this.vfx.shockwave(new Vector3(e.position.x, e.hoverHeight + 1.2, e.position.z), '#c084fc', 3.4, 0.28, 0.22);
          } else if (e.isBossTier) {
            const pat = e.bossPattern;
            if (pat === 'barrage') {
              const angles =
                e.kind === 'finalboss' || e.phase >= 3
                  ? [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]
                  : [-0.4, -0.2, 0, 0.2, 0.4];
              angles.forEach((ang) => {
                const y = e.yaw + ang;
                const d = new Vector3(Math.sin(y), 0, Math.cos(y));
                this.spawnProjectile(
                  e.position.add(new Vector3(0, 2.2 * e.scale, 0)).add(d.scale(2.0)),
                  d.scale(e.kind === 'finalboss' ? 23 : 20),
                  false,
                  Math.round(e.damage * 0.72),
                  e.kind === 'finalboss' ? '#facc15' : '#ef4444',
                  2.5
                );
              });
            } else if (pat === 'beam') {
              const targetEnd = this.playerPos.add(new Vector3(0, 1.5, 0));
              this.vfx.beam(
                e.position.add(new Vector3(0, 2.0 * e.scale, 0)),
                targetEnd,
                e.kind === 'finalboss' ? '#c084fc' : '#facc15',
                1.45,
                0.5
              );
              if (dist <= 24) {
                this.damagePlayer(Math.round(e.damage * 1.1));
              }
              e.vulnerableTimer = 1.8;
            } else if (pat === 'charge') {
              e.velocity.copyFrom(dir.scale(e.kind === 'miniboss' ? 30 : 36));
              this.vfx.shockwave(e.position, '#fb7185', e.attackRange * 1.1, 0.45, 0.35);
              if (dist <= e.attackRange + 3.4) {
                this.damagePlayer(Math.round(e.damage * 1.05));
              }
              e.vulnerableTimer = 1.65;
            } else if (pat === 'nova') {
              this.vfx.shockwave(e.position, '#facc15', e.attackRange * 1.65, 0.65, 0.48);
              this.shakeIntensity = Math.max(this.shakeIntensity, 0.48);
              if (dist <= e.attackRange * 1.5) {
                this.damagePlayer(Math.round(e.damage * 1.15));
              }
              // Each world boss creates a recognizable hazard formation instead of generic random rings.
              const phaseProfile = getBossPhaseProfile(this.levelSpec.worldId, e.phase);
              for (const hazard of getBossHazardLayout(this.levelSpec.worldId, e.phase)) {
                const anchor = hazard.anchor === 'boss' ? e.position : this.playerPos;
                this.spawnHazardZone(
                  new Vector3(anchor.x + hazard.offsetX, 0, anchor.z + hazard.offsetZ),
                  hazard.radius,
                  Math.round(e.damage * hazard.damageMultiplier),
                  hazard.delaySeconds,
                  phaseProfile.accent
                );
              }
              e.vulnerableTimer = 2.0;
            } else {
              // slam
              this.vfx.shockwave(e.position, '#ef4444', e.attackRange * 1.15, 0.46, 0.38);
              this.env?.impact(e.position, Math.min(7.5, e.attackRange * 0.62), 1.55);
              this.env?.damage(e.position, e.attackRange * 0.62, e.damage, 'boss');
              this.shakeIntensity = Math.max(this.shakeIntensity, 0.35);
              if (dist <= e.attackRange + (this.isMegazordActive ? 2.4 : 1.1)) {
                this.damagePlayer(e.damage);
              }
              e.vulnerableTimer = 1.5;
            }
            e.bossPattern = getWorldBossPattern(this.levelSpec.worldId, pat, e.phase);
          } else {
            const shockHex =
              e.kind === 'commander'
                ? '#a855f7'
                : e.kind === 'assassin' || e.kind === 'berserker'
                  ? '#f43f5e'
                  : e.kind === 'shield'
                    ? '#38bdf8'
                    : '#f97316';
            this.vfx.shockwave(e.position, shockHex, e.attackRange * 0.92, 0.35, 0.25);
            this.env?.damage(e.position, e.attackRange * 0.72, e.damage, 'enemy');
            if (dist <= e.attackRange + (this.isMegazordActive ? 2.2 : 1.0)) {
              this.damagePlayer(e.enraged ? Math.round(e.damage * 1.25) : e.damage);
            }
          }
        }
      } else {
        e.attackCooldown = Math.max(0, e.attackCooldown - dt);
        const effSpeed = e.speed * auraSpeedMult * (e.enraged ? 1.28 : 1.0) * (e.vulnerableTimer > 0 ? 0.35 : 1.0);
        const tacticalVector = calculateTacticalMoveVector({
          id: e.id,
          kind: e.kind,
          position: { x: e.position.x, z: e.position.z },
          playerPosition: { x: this.playerPos.x, z: this.playerPos.z },
          preferredDistance: e.preferredDist,
          strafeSign: e.strafeSign,
          neighbors: tacticalNeighbors,
        });
        const targetDistance = e.kind === 'commander' ? Math.max(e.preferredDist, 8) : e.preferredDist;
        const wantsToReposition = dist > targetDistance + 0.65 || dist < targetDistance - 0.65 || !hasToken;
        if (wantsToReposition) {
          const movementScale = !hasToken && Math.abs(dist - targetDistance) <= 0.65 ? 0.52 : 1;
          e.position.x += tacticalVector.x * effSpeed * movementScale * dt;
          e.position.z += tacticalVector.z * effSpeed * movementScale * dt;
        }

        const engageMax =
          e.isBossTier && e.bossPattern !== 'slam'
            ? 24
            : spec.role === 'ranged' || spec.role === 'aerial' || spec.role === 'caster'
              ? e.attackRange
              : e.attackRange + 0.9;
        if (hasToken && e.vulnerableTimer <= 0 && dist <= engageMax && e.attackCooldown <= 0) {
          e.windupTimer = e.windupDuration * (e.isBossTier && e.phase >= 3 ? 0.8 : 1.0);
        }
      }

      // Select the final pose after wind-up resolution so a ranged fire event
      // can replace the attack anticipation pose in this same update tick.
      const camDist = Math.hypot(
        this.camera.position.x - e.position.x,
        this.camera.position.z - e.position.z
      );
      e.lodTier = computeEnemyLodTier(camDist, e.lodTier, e.isBossTier, false);

      if (e.glbRig) {
        if (e.phaseTransitionTimer > 0) e.glbRig.play('idle');
        else if (e.shotTimer > 0) e.glbRig.play('shoot', false, 1.08);
        else if (e.windupTimer > 0 || e.attackMotionTimer > 0) {
          e.glbRig.play(e.kind === 'brute' || e.isBossTier ? 'heavyAttack' : 'attack', false, e.phase >= 3 ? 1.15 : 1);
        } else if (dist > e.preferredDist + 1.0 || dist < Math.max(1.8, e.preferredDist - 1.0)) {
          const locoState = dist < e.preferredDist + 4.5 && !e.enraged ? 'walk' : 'run';
          e.glbRig.setLocomotionFallback(locoState);
          e.glbRig.play(locoState, true, e.enraged ? 1.18 : 1);
        } else {
          e.glbRig.setLocomotionFallback('idle');
          e.glbRig.play('idle');
        }

        const animInterval = getEnemyAnimUpdateInterval(e.lodTier);
        if (animInterval <= 0) {
          e.glbRig.update(dt);
          e.animAccum = 0;
        } else {
          e.animAccum += dt;
          if (e.animAccum >= animInterval) {
            e.glbRig.update(e.animAccum);
            e.animAccum = 0;
          }
        }
      }

      // Clamp to arena
      const maxR = (this.env?.arenaRadius ?? 46) - e.radius;
      const dCenter = Math.hypot(e.position.x, e.position.z);
      if (dCenter > maxR) {
        e.position.x *= maxR / dCenter;
        e.position.z *= maxR / dCenter;
      }

      const hoverY =
        e.hoverHeight > 0 ? e.hoverHeight + Math.sin(this.time * 3.8 + e.id) * 0.35 : 0;
      e.root.position.set(e.position.x, hoverY, e.position.z);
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
          if (!isEnemyAlive(e)) continue;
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

  private updateHazards(dt: number) {
    for (let i = this.hazards.length - 1; i >= 0; i--) {
      const h = this.hazards[i];
      h.timer -= dt;
      const progress = Math.max(0, Math.min(1, 1 - h.timer / Math.max(0.01, h.duration)));
      const pulse = 0.88 + progress * 0.22 + Math.sin(this.time * (14 + progress * 16)) * 0.06;
      h.mesh.scaling.set(pulse, 1, pulse);

      const mat = h.mesh.material as StandardMaterial | null;
      if (mat) {
        mat.emissiveColor = Color3.FromHexString(progress > 0.72 ? '#ef4444' : h.color).scale(2.0 + progress * 2.2);
        mat.alpha = 0.45 + progress * 0.5;
      }

      if (h.timer <= 0) {
        this.vfx.shockwave(h.position, h.color, h.radius * 1.15, 0.36, 0.3);
        const dist = Math.hypot(this.playerPos.x - h.position.x, this.playerPos.z - h.position.z);
        if (dist <= h.radius + (this.isMegazordActive ? 1.8 : 0.7)) {
          this.damagePlayer(h.damage);
        }
        h.mesh.material?.dispose();
        h.mesh.dispose();
        this.hazards.splice(i, 1);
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

    const phaseBoss = this.enemies.find((enemy) => enemy.isBossTier && enemy.phaseTransitionTimer > 0) ?? null;
    const isBossCinematic = phaseBoss !== null;
    const isCinematic = this.morphTimer > 0 || this.combineTimer > 0 || isBossCinematic;
    const morphPeak = this.morphTimer > 0 ? Math.sin((1 - this.morphTimer / this.morphDuration) * Math.PI) : 0;
    const targetFov = isBossCinematic ? 0.96 : this.morphTimer > 0 ? 0.85 - morphPeak * 0.08 : this.dashTimer > 0 ? 0.91 : 0.85;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 8);

    const camDist = isBossCinematic
      ? (this.isMegazordActive ? 30 : this.isZordActive ? 20 : 13.5)
      : this.combineTimer > 0 ? 19.5 : this.morphTimer > 0 ? 6.0 - morphPeak * 0.9 : this.isMegazordActive ? 26 : this.isZordActive ? 17.5 : 10.5;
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
    if (phaseBoss) {
      this._tmpLookTarget.x += (phaseBoss.position.x - this._tmpLookTarget.x) * 0.28;
      this._tmpLookTarget.y += (phaseBoss.position.y + 2.2 * phaseBoss.scale - this._tmpLookTarget.y) * 0.28;
      this._tmpLookTarget.z += (phaseBoss.position.z - this._tmpLookTarget.z) * 0.28;
    }
    this.camera.setTarget(this._tmpLookTarget);
  }

  private emitHud() {
    const boss = this.enemies.find((e) => e.isBossTier) ?? null;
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
        if (e.isBossTier) {
          if (e.id === this.lockedEnemyId) {
            const p = Vector3.Project(e.position.add(new Vector3(0, 2.2 * e.scale, 0)), Matrix.Identity(), xf, vp);
            if (p.z >= 0 && p.z <= 1) {
              lockTarget = { id: e.id, name: e.name, x: (p.x / engineWidth) * 100, y: (p.y / engineHeight) * 100 };
            }
          }
          continue;
        }
        const barHeight = e.hoverHeight > 0 ? e.hoverHeight + 2.2 : 3.35 * e.scale;
        const p = Vector3.Project(e.position.add(new Vector3(0, barHeight, 0)), Matrix.Identity(), xf, vp);
        if (p.z >= 0 && p.z <= 1) {
          const sx = (p.x / engineWidth) * 100;
          const sy = (p.y / engineHeight) * 100;
          if (sx > 2 && sx < 98 && sy > 2 && sy < 94) {
            const isBruteLike =
              e.kind === 'brute' || e.kind === 'shield' || e.kind === 'commander' || e.kind === 'berserker';
            if (e.hp < e.maxHp || isBruteLike || e.id === this.lockedEnemyId) {
              enemyBars.push({
                id: e.id,
                x: sx,
                y: sy,
                hp: Math.max(0, Math.round(e.hp)),
                maxHp: e.maxHp,
                poisePct: Math.max(0, Math.min(100, (e.poise / Math.max(1, e.maxPoise)) * 100)),
                staggered: e.staggerTimer > 0,
                isBrute: isBruteLike,
                kind: e.kind,
                hasShield: e.hasFrontalShield,
                enraged: e.enraged,
              });
            }
            if (e.id === this.lockedEnemyId) {
              lockTarget = { id: e.id, name: e.name, x: sx, y: Math.min(92, sy + 6) };
            }
          }
        }
      }
    }

    const finisherReady = this.findContextualFinisherTarget() !== null;
    const chargePct = this.rmbHeld
      ? Math.min(100, Math.round((this.rmbChargeTime / CHARGE_THRESHOLD_SEC) * 100))
      : 0;

    this.onHudUpdate({
      phase: this.phase,
      activeRangerId: 'red',
      armorTrim: this.armorTrim,
      rangerLevel: this.heroStats.level,
      statBonusPct: this.heroStats.statBonusPct,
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
      finisherReady,
      chargePct,
      boss: boss
        ? {
            name: boss.name,
            hp: Math.max(0, Math.round(boss.hp)),
            maxHp: boss.maxHp,
            poisePct: Math.max(0, Math.min(100, (boss.poise / Math.max(1, boss.maxPoise)) * 100)),
            staggered: boss.staggerTimer > 0,
            isGiant: boss.isGiant,
            phase: boss.phase,
            vulnerable: boss.vulnerableTimer > 0,
            kind: boss.kind,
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
          isBoss: e.isBossTier,
          isBrute: e.kind === 'brute' || e.kind === 'shield' || e.kind === 'commander' || e.kind === 'berserker',
          kind: e.kind,
        })),
        beacons: (this.env?.beacons ?? []).map((b) => ({
          x: b.position.x,
          z: b.position.z,
          activated: b.activated,
        })),
      },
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
