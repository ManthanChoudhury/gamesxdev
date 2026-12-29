import { getUpgradeCost, UPGRADE_MAX_LEVEL, type RangerId, type SaveData, type UpgradeKey } from '../types';

const STORAGE_KEY = 'power_rangers_rise_of_the_zords_save_v1';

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

export class SaveManager {
  static load(): SaveData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return {
          ...DEFAULT_SAVE,
          rangerXp: { ...DEFAULT_SAVE.rangerXp },
          upgrades: { ...DEFAULT_SAVE.upgrades },
          completedLevels: {},
        };
      }
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        ...DEFAULT_SAVE,
        ...parsed,
        completedLevels: parsed.completedLevels ?? {},
        rangerXp: {
          ...DEFAULT_SAVE.rangerXp,
          ...(parsed.rangerXp ?? {}),
        },
        morphCores: typeof parsed.morphCores === 'number' ? parsed.morphCores : DEFAULT_SAVE.morphCores,
        upgrades: {
          ...DEFAULT_SAVE.upgrades,
          ...(parsed.upgrades ?? {}),
        },
      };
    } catch {
      return {
        ...DEFAULT_SAVE,
        rangerXp: { ...DEFAULT_SAVE.rangerXp },
        upgrades: { ...DEFAULT_SAVE.upgrades },
        completedLevels: {},
      };
    }
  }

  static save(data: SaveData): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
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
    const data = this.load();
    const prev = data.completedLevels[level];
    data.completedLevels[level] = {
      stars: Math.max(prev?.stars ?? 0, stars),
      bestScore: Math.max(prev?.bestScore ?? 0, score),
    };
    data.unlockedLevel = Math.max(data.unlockedLevel, Math.min(30, level + 1));
    data.totalScore += score;
    data.rangerXp[rangerId] = (data.rangerXp[rangerId] ?? 0) + xp;

    const coresEarned = 80 + level * 25 + stars * 25;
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
    const fresh: SaveData = {
      ...DEFAULT_SAVE,
      completedLevels: {},
      rangerXp: { ...DEFAULT_SAVE.rangerXp },
      upgrades: { ...DEFAULT_SAVE.upgrades },
    };
    this.save(fresh);
    return fresh;
  }
}

export function xpToLevel(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(xp / 100)) + 1);
}
