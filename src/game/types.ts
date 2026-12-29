export type RangerId = 'red' | 'blue' | 'yellow' | 'black' | 'pink' | 'gold';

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
  id: RangerId;
  slot: number;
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
  weaponType: 'sword' | 'lance' | 'dualblades' | 'axe' | 'bow' | 'staff';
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
  isRanged?: boolean;
  hasHealSpecial?: boolean;
  hasShieldSpecial?: boolean;
  unlockRequirement?: string;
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
  isTutorial?: boolean;
  isBossLevel?: boolean;
  isMegazordLevel?: boolean;
  unlocksGold?: boolean;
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
}

export interface RadarSnapshot {
  arenaRadius: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  enemies: Array<{ x: number; z: number; isBoss: boolean; isBrute: boolean }>;
  allies: Array<{ x: number; z: number; color: string }>;
  beacons: Array<{ x: number; z: number; activated: boolean }>;
}

export type UpgradeKey = 'weapon' | 'armor' | 'zord';

export type SquadUpgrades = Record<UpgradeKey, number>;

export const UPGRADE_MAX_LEVEL = 5;

export function getUpgradeCost(currentLevel: number): number {
  return 100 + currentLevel * 80;
}

export interface HudSnapshot {
  phase: GamePhase;
  activeRangerId: RangerId;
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
  boss: {
    name: string;
    hp: number;
    maxHp: number;
    poisePct: number;
    staggered: boolean;
    isGiant: boolean;
    phase: number;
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
  rangerHpMap: Record<RangerId, number>;
  goldUnlocked: boolean;
  banner: BannerEvent | null;
  floatingTexts: FloatingTextEvent[];
  enemyBars: ProjectedEnemyBar[];
  lockTarget: { id: number; name: string; x: number; y: number } | null;
  radar: RadarSnapshot;
  droneCount: number;
  allyCount: number;
  lastRewards: {
    xp: number;
    cores: number;
    score: number;
    stars: number;
    unlockedGold: boolean;
    nextLevel: number | null;
  } | null;
}

export interface SaveData {
  unlockedLevel: number;
  completedLevels: Record<number, { stars: number; bestScore: number }>;
  goldUnlocked: boolean;
  selectedRanger: RangerId;
  rangerXp: Record<RangerId, number>;
  morphCores: number;
  upgrades: SquadUpgrades;
  graphicsQuality: 'high' | 'balanced' | 'performance';
  totalScore: number;
  muted: boolean;
}
