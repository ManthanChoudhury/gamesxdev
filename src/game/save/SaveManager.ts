import type { RangerId, SaveData } from '../types';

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
  totalScore: 0,
  muted: false,
};

export class SaveManager {
  static load(): SaveData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SAVE, rangerXp: { ...DEFAULT_SAVE.rangerXp }, completedLevels: {} };
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      return {
        ...DEFAULT_SAVE,
        ...parsed,
        completedLevels: parsed.completedLevels ?? {},
        rangerXp: {
          ...DEFAULT_SAVE.rangerXp,
          ...(parsed.rangerXp ?? {}),
        },
      };
    } catch {
      return { ...DEFAULT_SAVE, rangerXp: { ...DEFAULT_SAVE.rangerXp }, completedLevels: {} };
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
  ): { data: SaveData; newlyUnlockedGold: boolean } {
    const data = this.load();
    const prev = data.completedLevels[level];
    data.completedLevels[level] = {
      stars: Math.max(prev?.stars ?? 0, stars),
      bestScore: Math.max(prev?.bestScore ?? 0, score),
    };
    data.unlockedLevel = Math.max(data.unlockedLevel, Math.min(30, level + 1));
    data.totalScore += score;
    data.rangerXp[rangerId] = (data.rangerXp[rangerId] ?? 0) + xp;

    const newlyUnlockedGold = unlockGold && !data.goldUnlocked;
    if (unlockGold) {
      data.goldUnlocked = true;
    }

    this.save(data);
    return { data, newlyUnlockedGold };
  }

  static reset(): SaveData {
    const fresh: SaveData = {
      ...DEFAULT_SAVE,
      completedLevels: {},
      rangerXp: { ...DEFAULT_SAVE.rangerXp },
    };
    this.save(fresh);
    return fresh;
  }
}

export function xpToLevel(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(xp / 100)) + 1);
}
