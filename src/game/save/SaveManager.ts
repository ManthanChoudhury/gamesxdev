import {
  getUpgradeCost,
  UPGRADE_MAX_LEVEL,
  type ArmorTrimId,
  type HeroUpgrades,
  type RangerId,
  type SaveData,
  type UpgradeKey,
} from '../types';
import type { GraphicsQuality } from '../vfx/AnimeStyle';

const STORAGE_KEY = 'power_rangers_rise_of_the_zords_save_v1';
const VALID_QUALITIES = new Set<GraphicsQuality>(['high', 'balanced', 'performance']);
const VALID_TRIMS = new Set<ArmorTrimId>(['crimson', 'solar', 'obsidian', 'prime']);

const DEFAULT_UPGRADES: HeroUpgrades = {
  weapon: 0,
  armor: 0,
  speed: 0,
  energy: 0,
  special: 0,
  ultimate: 0,
  zord: 0,
};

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
  morphCores: 200,
  upgrades: { ...DEFAULT_UPGRADES },
  armorTrim: 'crimson',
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

/**
 * Sanitizes v1/legacy multi-Ranger saves cleanly:
 * - Always resolves selectedRanger to 'red'.
 * - Preserves completed levels, score, cores, audio/quality settings, and legacy XP map.
 * - Rolls over any legacy non-Red XP into Red Ranger if Red had none so players lose nothing.
 */
export function sanitizeSaveData(raw: unknown): SaveData {
  const fresh: SaveData = {
    ...DEFAULT_SAVE,
    completedLevels: {},
    rangerXp: { ...DEFAULT_SAVE.rangerXp },
    upgrades: { ...DEFAULT_UPGRADES },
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
  const legacyXp: Record<RangerId, number> = {
    red: Math.floor(clampNonNegNumber(rawXp.red, 0)),
    blue: Math.floor(clampNonNegNumber(rawXp.blue, 0)),
    yellow: Math.floor(clampNonNegNumber(rawXp.yellow, 0)),
    black: Math.floor(clampNonNegNumber(rawXp.black, 0)),
    pink: Math.floor(clampNonNegNumber(rawXp.pink, 0)),
    gold: Math.floor(clampNonNegNumber(rawXp.gold, 0)),
  };

  // Preserve total earned XP if a legacy player mainly played another Ranger
  if (legacyXp.red === 0) {
    const rollover = legacyXp.blue + legacyXp.yellow + legacyXp.black + legacyXp.pink + legacyXp.gold;
    if (rollover > 0) {
      legacyXp.red = rollover;
    }
  }

  const rawUpgrades = (p.upgrades && typeof p.upgrades === 'object' && !Array.isArray(p.upgrades)
    ? p.upgrades
    : {}) as Record<string, unknown>;
  const upgrades: HeroUpgrades = {
    weapon: clampInt(rawUpgrades.weapon, 0, 0, UPGRADE_MAX_LEVEL),
    armor: clampInt(rawUpgrades.armor, 0, 0, UPGRADE_MAX_LEVEL),
    speed: clampInt(rawUpgrades.speed, 0, 0, UPGRADE_MAX_LEVEL),
    energy: clampInt(rawUpgrades.energy, 0, 0, UPGRADE_MAX_LEVEL),
    special: clampInt(rawUpgrades.special, 0, 0, UPGRADE_MAX_LEVEL),
    ultimate: clampInt(rawUpgrades.ultimate, 0, 0, UPGRADE_MAX_LEVEL),
    zord: clampInt(rawUpgrades.zord, 0, 0, UPGRADE_MAX_LEVEL),
  };

  const graphicsQuality: GraphicsQuality =
    typeof p.graphicsQuality === 'string' && VALID_QUALITIES.has(p.graphicsQuality as GraphicsQuality)
      ? (p.graphicsQuality as GraphicsQuality)
      : 'high';

  const armorTrim: ArmorTrimId =
    typeof p.armorTrim === 'string' && VALID_TRIMS.has(p.armorTrim as ArmorTrimId)
      ? (p.armorTrim as ArmorTrimId)
      : 'crimson';

  return {
    unlockedLevel: clampInt(p.unlockedLevel, 1, 1, 30),
    completedLevels,
    goldUnlocked: Boolean(p.goldUnlocked),
    selectedRanger: 'red',
    rangerXp: legacyXp,
    morphCores: Math.floor(clampNonNegNumber(p.morphCores, DEFAULT_SAVE.morphCores)),
    upgrades,
    armorTrim,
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
    xp: number
  ): { data: SaveData; coresEarned: number } {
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
    data.rangerXp.red = (data.rangerXp.red ?? 0) + safeXp;

    const coresEarned = 90 + safeLevel * 25 + safeStars * 30;
    data.morphCores += coresEarned;

    this.save(data);
    return { data, coresEarned };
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

  static setArmorTrim(trim: ArmorTrimId): SaveData {
    const data = this.load();
    data.armorTrim = VALID_TRIMS.has(trim) ? trim : 'crimson';
    this.save(data);
    return data;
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
