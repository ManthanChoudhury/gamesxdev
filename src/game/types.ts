export type RangerId = 'red' | 'blue' | 'yellow' | 'black' | 'pink' | 'gold';

export type ArmorTrimId = 'crimson' | 'solar' | 'obsidian' | 'prime';

export const ARMOR_TRIMS: Record<
  ArmorTrimId,
  { label: string; accent: string; emissive: string; desc: string }
> = {
  crimson: {
    label: 'CRIMSON IGNIS',
    accent: '#ff5522',
    emissive: '#ff6b1a',
    desc: 'Classic blazing red energy signature',
  },
  solar: {
    label: 'SOLAR GOLD',
    accent: '#fbbf24',
    emissive: '#f59e0b',
    desc: 'Radiant gilded overdrive trim',
  },
  obsidian: {
    label: 'OBSIDIAN PULSE',
    accent: '#38bdf8',
    emissive: '#0ea5e9',
    desc: 'Shadow-ops plasma core signature',
  },
  prime: {
    label: 'APEX WHITE',
    accent: '#f8fafc',
    emissive: '#e2e8f0',
    desc: 'High-contrast striker finish',
  },
};

export type TransformationTier = 0 | 1 | 2 | 3;

export const TRANSFORMATION_NAMES: Record<TransformationTier, string> = {
  0: 'NORMAL',
  1: 'RANGER',
  2: 'SUPER',
  3: 'ULTIMATE',
};

export const TRANSFORMATION_ENERGY_COST: Record<TransformationTier, number> = {
  0: 0,
  1: 20,
  2: 45,
  3: 75,
};

export const TRANSFORMATION_MULTIPLIERS: Record<
  TransformationTier,
  { damage: number; speed: number; defense: number; scale: number }
> = {
  0: { damage: 0.72, speed: 0.92, defense: 0.85, scale: 1.0 },
  1: { damage: 1.0, speed: 1.0, defense: 1.0, scale: 1.02 },
  2: { damage: 1.38, speed: 1.12, defense: 1.25, scale: 1.06 },
  3: { damage: 1.85, speed: 1.24, defense: 1.5, scale: 1.12 },
};

export type WorldId =
  | 'earth'
  | 'desert'
  | 'frozen'
  | 'fortress'
  | 'galactic'
  | 'final';

export type EnemyKind =
  | 'trooper'
  | 'brute'
  | 'blaster'
  | 'assassin'
  | 'shield'
  | 'berserker'
  | 'commander'
  | 'flyer'
  | 'specialist'
  | 'miniboss'
  | 'boss'
  | 'finalboss';

export interface ZordSpec {
  id: string;
  name: string;
  archetype: 'tyranno' | 'tricera' | 'sabertooth' | 'mastodon' | 'ptera' | 'dragon';
  weaponName: string;
  abilityName: string;
  primaryColor: string;
  secondaryColor: string;
  emissiveColor: string;
  heightScale: number;
}

export interface RangerSpec {
  id: 'red';
  slot: 1;
  name: string;
  codename: string;
  role: string;
  element: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  visorColor: string;
  emissiveColor: string;
  weaponName: string;
  weaponType: 'sword';
  specialName: string;
  specialDesc: string;
  ultimateName: string;
  ultimateDesc: string;
  stats: {
    power: number;
    speed: number;
    armor: number;
    energy: number;
  };
  baseHp: number;
  baseSpeed: number;
  attackDamage: number;
  heavyDamage: number;
  attackRange: number;
  attackCooldown: number;
  zord: ZordSpec;
}

export interface WorldSpec {
  id: WorldId;
  index: number;
  name: string;
  subtitle: string;
  levels: [number, number];
  palette: {
    skyTop: string;
    skyBottom: string;
    fog: string;
    fogDensity: number;
    groundBase: string;
    groundGrid: string;
    accent: string;
    ambient: string;
    sunColor: string;
    sunIntensity: number;
    buildingBase: string;
    buildingGlow: string;
  };
  description: string;
}

export interface LevelWave {
  troopers: number;
  blasters: number;
  brutes: number;
  assassins?: number;
  shields?: number;
  berserkers?: number;
  commanders?: number;
  flyers?: number;
  specialists?: number;
  bossKind?: 'miniboss' | 'boss' | 'finalboss';
  bossName?: string;
  bossHp?: number;
  bossScale?: number;
  isGiantBoss?: boolean;
  beaconCount?: number;
}

export interface LevelSpec {
  level: number;
  worldId: WorldId;
  title: string;
  objective: string;
  focusTag: string;
  isTutorial?: boolean;
  isBossLevel?: boolean;
  isMiniBossLevel?: boolean;
  isMegazordLevel?: boolean;
  waves: LevelWave[];
  rewardXp: number;
  recommendedPower: number;
}

export type GameScreen = 'title' | 'hangar' | 'missions' | 'controls' | 'playing';

export type GamePhase =
  | 'idle'
  | 'playing'
  | 'paused'
  | 'victory'
  | 'defeat'
  | 'morphing'
  | 'summoning'
  | 'combining';

export interface FloatingTextEvent {
  id: number;
  text: string;
  color: string;
  x: number; // screen % 0..100
  y: number; // screen % 0..100
  crit?: boolean;
  createdAt: number;
}

export interface BannerEvent {
  id: number;
  title: string;
  subtitle?: string;
  accent: string;
}

export interface ProjectedEnemyBar {
  id: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  poisePct: number;
  staggered: boolean;
  isBrute: boolean;
  kind: EnemyKind;
  hasShield?: boolean;
  enraged?: boolean;
}

export interface RadarSnapshot {
  arenaRadius: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  enemies: Array<{ x: number; z: number; isBoss: boolean; isBrute: boolean; kind?: EnemyKind }>;
  beacons: Array<{ x: number; z: number; activated: boolean }>;
}

export type UpgradeKey = 'weapon' | 'armor' | 'speed' | 'energy' | 'special' | 'ultimate' | 'zord';

export type HeroUpgrades = Record<UpgradeKey, number>;

export const UPGRADE_MAX_LEVEL = 5;

export function getUpgradeCost(currentLevel: number): number {
  return 100 + currentLevel * 80;
}

export interface HudSnapshot {
  phase: GamePhase;
  activeRangerId: 'red';
  armorTrim: ArmorTrimId;
  rangerLevel: number;
  statBonusPct: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  zordCharge: number; // 0..100
  megazordCharge: number; // 0..100
  tier: TransformationTier;
  isZordActive: boolean;
  isMegazordActive: boolean;
  zordTimeLeft: number;
  zordMaxTime: number;
  score: number;
  combo: number;
  comboTimer: number; // 0..1
  elapsed: number;
  levelNumber: number;
  levelTitle: string;
  worldName: string;
  waveIndex: number;
  waveCount: number;
  enemiesRemaining: number;
  beaconsActivated: number;
  beaconsTotal: number;
  objectiveText: string;
  finisherReady: boolean;
  chargePct: number; // 0..100 while holding RMB for charged slash
  boss: {
    name: string;
    hp: number;
    maxHp: number;
    poisePct: number;
    staggered: boolean;
    isGiant: boolean;
    phase: number;
    vulnerable: boolean;
    kind: EnemyKind;
  } | null;
  cooldowns: {
    attack: number;
    heavy: number;
    special: number;
    ultimate: number;
    transform: number;
    dash: number;
  };
  maxCooldowns: {
    attack: number;
    heavy: number;
    special: number;
    ultimate: number;
    transform: number;
    dash: number;
  };
  nearbyInteract: string | null;
  pointerLocked: boolean;
  muted: boolean;
  graphicsQuality: 'high' | 'balanced' | 'performance';
  heroLoading: boolean;
  impactFlash: boolean;
  speedLines: boolean;
  banner: BannerEvent | null;
  floatingTexts: FloatingTextEvent[];
  enemyBars: ProjectedEnemyBar[];
  lockTarget: { id: number; name: string; x: number; y: number } | null;
  radar: RadarSnapshot;
  lastRewards: {
    xp: number;
    cores: number;
    score: number;
    stars: number;
    nextLevel: number | null;
    rank?: 'S' | 'A' | 'B' | 'C';
    bonusCores?: number;
    unlockedAchievements?: string[];
  } | null;
}

export interface MissionRecord {
  rank: 'S' | 'A' | 'B' | 'C';
  bestTimeSeconds: number;
  completedChallenges: string[];
  attempts: number;
}

export interface SaveData {
  schemaVersion: 2;
  difficulty: 'easy' | 'normal' | 'hard' | 'nightmare';
  missionRecords: Record<number, MissionRecord>;
  achievementIds: string[];
  claimedBossRewardIds: string[];
  unlockedLevel: number;
  completedLevels: Record<number, { stars: number; bestScore: number }>;
  /** Legacy compatibility fields preserved from multi-Ranger saves */
  goldUnlocked: boolean;
  selectedRanger: 'red';
  rangerXp: Record<RangerId, number>;
  morphCores: number;
  upgrades: HeroUpgrades;
  armorTrim: ArmorTrimId;
  graphicsQuality: 'high' | 'balanced' | 'performance';
  totalScore: number;
  muted: boolean;
}
