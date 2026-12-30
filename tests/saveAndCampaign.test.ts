import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { CAMPAIGN_LEVELS, WORLD_MAP } from '../src/game/data/campaign.ts';
import { RANGERS } from '../src/game/data/rangers.ts';
import { sanitizeSaveData, SaveManager, xpToLevel } from '../src/game/save/SaveManager.ts';
import { UPGRADE_MAX_LEVEL } from '../src/game/types.ts';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
}

describe('SaveManager & Campaign integrity', () => {
  const mem = createMemoryStorage();

  beforeEach(() => {
    mem.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      value: mem,
      configurable: true,
      writable: true,
    });
  });

  it('returns valid default save when storage is empty or corrupted', () => {
    const empty = SaveManager.load();
    assert.equal(empty.unlockedLevel, 1);
    assert.equal(empty.selectedRanger, 'red');
    assert.equal(empty.goldUnlocked, false);
    assert.equal(empty.morphCores, 150);

    mem.setItem('power_rangers_rise_of_the_zords_save_v1', '{not-valid-json');
    const recovered = SaveManager.load();
    assert.equal(recovered.unlockedLevel, 1);
    assert.equal(recovered.selectedRanger, 'red');
  });

  it('sanitizes out-of-range, malformed, and locked-character save values', () => {
    const sanitized = sanitizeSaveData({
      unlockedLevel: 999,
      selectedRanger: 'gold',
      goldUnlocked: false,
      morphCores: Number.NaN,
      totalScore: -500,
      graphicsQuality: 'ultra-fake',
      upgrades: { weapon: 99, armor: -3, zord: 'bad' },
      rangerXp: { red: -10, blue: 450 },
      completedLevels: {
        1: { stars: 7, bestScore: 1200 },
        99: { stars: 3, bestScore: 9999 },
        bad: { stars: 2, bestScore: 10 },
      },
    });
    assert.equal(sanitized.unlockedLevel, 30);
    assert.equal(sanitized.selectedRanger, 'red');
    assert.equal(sanitized.morphCores, 150);
    assert.equal(sanitized.totalScore, 0);
    assert.equal(sanitized.graphicsQuality, 'high');
    assert.equal(sanitized.upgrades.weapon, UPGRADE_MAX_LEVEL);
    assert.equal(sanitized.upgrades.armor, 0);
    assert.equal(sanitized.upgrades.zord, 0);
    assert.equal(sanitized.rangerXp.red, 0);
    assert.equal(sanitized.rangerXp.blue, 450);
    assert.deepEqual(sanitized.completedLevels[1], { stars: 3, bestScore: 1200 });
    assert.equal(sanitized.completedLevels[99], undefined);
  });

  it('records completions, unlocks levels & Gold Ranger, and enforces upgrade caps/costs', () => {
    const res1 = SaveManager.recordCompletion(5, 3, 4000, 300, 'red', true);
    assert.equal(res1.newlyUnlockedGold, true);
    assert.equal(res1.data.goldUnlocked, true);
    assert.equal(res1.data.unlockedLevel, 6);
    assert.equal(res1.data.completedLevels[5]?.stars, 3);
    assert.ok(xpToLevel(res1.data.rangerXp.red) >= 2);

    const buy1 = SaveManager.purchaseUpgrade('weapon');
    assert.equal(buy1.ok, true);
    assert.equal(buy1.data.upgrades.weapon, 1);

    SaveManager.save({ ...buy1.data, morphCores: 0 });
    assert.equal(SaveManager.purchaseUpgrade('weapon').ok, false);

    SaveManager.save({ ...buy1.data, morphCores: 99999, upgrades: { weapon: UPGRADE_MAX_LEVEL, armor: 0, zord: 0 } });
    assert.equal(SaveManager.purchaseUpgrade('weapon').ok, false);
  });

  it('contains 6 worlds, 6 distinct Rangers, and 30 valid campaign levels', () => {
    assert.equal(RANGERS.length, 6);
    assert.equal(Object.keys(WORLD_MAP).length, 6);
    assert.equal(CAMPAIGN_LEVELS.length, 30);

    for (let i = 0; i < CAMPAIGN_LEVELS.length; i++) {
      const lvl = CAMPAIGN_LEVELS[i];
      assert.equal(lvl.level, i + 1);
      assert.ok(WORLD_MAP[lvl.worldId], `Missing world ${lvl.worldId}`);
      assert.ok(lvl.waves.length >= 1, `Level ${lvl.level} has no waves`);
      assert.ok(lvl.rewardXp > 0);
      for (const w of lvl.waves) {
        const enemyCount = w.troopers + w.blasters + w.brutes + (w.bossName ? 1 : 0);
        assert.ok(enemyCount >= 1, `Level ${lvl.level} wave has no enemies`);
      }
    }
    assert.ok(CAMPAIGN_LEVELS[4].unlocksGold);
    assert.ok(CAMPAIGN_LEVELS[29].isBossLevel);
  });
});
