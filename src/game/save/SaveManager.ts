import {
  getUpgradeCost,
  UPGRADE_MAX_LEVEL,
  type RangerId,
  type SaveData,
  type UpgradeKey,
} from '../types';
import type { GraphicsQuality } from '../vfx/AnimeStyle';

const STORAGE_KEY = 'power_rangers_rise_of_the_zords_save_v1';
const VALID_RANGERS = new Set<RangerId>(['red', 'blue', 'yellow', 'black', 'pink', 'gold']);
const VALID_QUALITIES = new Set<GraphicsQuality>(['high', 'balanced', 'performance']);

const DEFAULT_SAVE: SaveData = {
  unlockedLevel: 1,
  completedLevels: {},
  goldUnlocked: false,
  selectedRanger: 'red',
  rangerXp: {
    red: 0,
    blue: 0,
    yellow: 0,
    black: 0,
    pink: 0,
    gold: 0,
  },
  morphCores: 150,
  upgrades: {
    weapon: 0,
    armor: 0,
    zord: 0,
  },
  graphicsQuality: 'high',
  totalScore: 0,
  muted: false,
};

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function clampNonNegNumber(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, value);
}

export function sanitizeSaveData(raw: unknown): SaveData {
  const fresh: SaveData = {
    ...DEFAULT_SAVE,
    completedLevels: {},
    rangerXp: { ...DEFAULT_SAVE.rangerXp },
    upgrades: { ...DEFAULT_SAVE.upgrades },
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fresh;
  }
  const p = raw as Record<string, unknown>;

  const completedLevels: SaveData['completedLevels'] = {};
  if (p.completedLevels && typeof p.completedLevels === 'object' && !Array.isArray(p.completedLevels)) {
    for (const [k, v] of Object.entries(p.completedLevels as Record<string, unknown>)) {
      const lvl = Number(k);
      if (!Number.isInteger(lvl) || lvl < 1 || lvl > 30) continue;
      if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
      const entry = v as Record<string, unknown>;
      completedLevels[lvl] = {
        stars: clampInt(entry.stars, 1, 0, 3),
        bestScore: Math.floor(clampNonNegNumber(entry.bestScore, 0)),
      };
    }
  }

  const rawXp = (p.rangerXp && typeof p.rangerXp === 'object' && !Array.isArray(p.rangerXp)
    ? p.rangerXp
    : {}) as Record<string, unknown>;
  const rangerXp: SaveData['rangerXp'] = {
    red: Math.floor(clampNonNegNumber(rawXp.red, 0)),
    blue: Math.floor(clampNonNegNumber(rawXp.blue, 0)),
    yellow: Math.floor(clampNonNegNumber(rawXp.yellow, 0)),
    black: Math.floor(clampNonNegNumber(rawXp.black, 0)),
    pink: Math.floor(clampNonNegNumber(rawXp.pink, 0)),
    gold: Math.floor(clampNonNegNumber(rawXp.gold, 0)),
  };

  const rawUpgrades = (p.upgrades && typeof p.upgrades === 'object' && !Array.isArray(p.upgrades)
    ? p.upgrades
    : {}) as Record<string, unknown>;
  const upgrades: SaveData['upgrades'] = {
    weapon: clampInt(rawUpgrades.weapon, 0, 0, UPGRADE_MAX_LEVEL),
    armor: clampInt(rawUpgrades.armor, 0, 0, UPGRADE_MAX_LEVEL),
    zord: clampInt(rawUpgrades.zord, 0, 0, UPGRADE_MAX_LEVEL),
  };

  const goldUnlocked = Boolean(p.goldUnlocked);
  const rawRanger = typeof p.selectedRanger === 'string' && VALID_RANGERS.has(p.selectedRanger as RangerId)
    ? (p.selectedRanger as RangerId)
    : 'red';
  const selectedRanger: RangerId = rawRanger === 'gold' && !goldUnlocked ? 'red' : rawRanger;

  const graphicsQuality: GraphicsQuality =
    typeof p.graphicsQuality === 'string' && VALID_QUALITIES.has(p.graphicsQuality as GraphicsQuality)
      ? (p.graphicsQuality as GraphicsQuality)
      : 'high';

  return {
    unlockedLevel: clampInt(p.unlockedLevel, 1, 1, 30),
    completedLevels,
    goldUnlocked,
    selectedRanger,
    rangerXp,
    morphCores: Math.floor(clampNonNegNumber(p.morphCores, DEFAULT_SAVE.morphCores)),
    upgrades,
    graphicsQuality,
    totalScore: Math.floor(clampNonNegNumber(p.totalScore, 0)),
    muted: Boolean(p.muted),
  };
}

export class SaveManager {
  static load(): SaveData {
    try {
      const storage = typeof window !== 'undefined' ? window.localStorage : globalThis.localStorage;
      const raw = storage?.getItem(STORAGE_KEY);
      if (!raw) return sanitizeSaveData(null);
      return sanitizeSaveData(JSON.parse(raw));
    } catch {
      return sanitizeSaveData(null);
    }
  }

  static save(data: SaveData): void {
    try {
      const storage = typeof window !== 'undefined' ? window.localStorage : globalThis.localStorage;
      storage?.setItem(STORAGE_KEY, JSON.stringify(sanitizeSaveData(data)));
    } catch {
      // Ignore quota / privacy mode errors
    }
  }

  static recordCompletion(
    level: number,
    stars: number,
    score: number,
    xp: number,
    rangerId: RangerId,
    unlockGold: boolean
  ): { data: SaveData; newlyUnlockedGold: boolean; coresEarned: number } {
    const safeLevel = clampInt(level, 1, 1, 30);
    const safeStars = clampInt(stars, 1, 1, 3);
    const safeScore = Math.floor(clampNonNegNumber(score, 0));
    const safeXp = Math.floor(clampNonNegNumber(xp, 0));

    const data = this.load();
    const prev = data.completedLevels[safeLevel];
    data.completedLevels[safeLevel] = {
      stars: Math.max(prev?.stars ?? 0, safeStars),
      bestScore: Math.max(prev?.bestScore ?? 0, safeScore),
    };
    data.unlockedLevel = Math.max(data.unlockedLevel, Math.min(30, safeLevel + 1));
    data.totalScore += safeScore;
    data.rangerXp[rangerId] = (data.rangerXp[rangerId] ?? 0) + safeXp;

    const coresEarned = 80 + safeLevel * 25 + safeStars * 25;
    data.morphCores += coresEarned;

    const newlyUnlockedGold = unlockGold && !data.goldUnlocked;
    if (unlockGold) {
      data.goldUnlocked = true;
    }

    this.save(data);
    return { data, newlyUnlockedGold, coresEarned };
  }

  static purchaseUpgrade(key: UpgradeKey): { data: SaveData; ok: boolean } {
    const data = this.load();
    const current = data.upgrades[key] ?? 0;
    if (current >= UPGRADE_MAX_LEVEL) return { data, ok: false };
    const cost = getUpgradeCost(current);
    if (data.morphCores < cost) return { data, ok: false };

    data.morphCores -= cost;
    data.upgrades[key] = current + 1;
    this.save(data);
    return { data, ok: true };
  }

  static reset(): SaveData {
    const fresh = sanitizeSaveData(null);
    this.save(fresh);
    return fresh;
  }
}

export function xpToLevel(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(clampNonNegNumber(xp, 0) / 100)) + 1);
}
