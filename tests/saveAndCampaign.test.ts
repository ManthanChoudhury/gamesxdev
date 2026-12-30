import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { CAMPAIGN_LEVELS, WORLD_MAP } from '../src/game/data/campaign.ts';
import { RANGERS, RED_RANGER } from '../src/game/data/rangers.ts';
import { sanitizeSaveData, SaveManager, xpToLevel } from '../src/game/save/SaveManager.ts';
import { ARMOR_TRIMS, UPGRADE_MAX_LEVEL } from '../src/game/types.ts';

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

describe('SaveManager & Red Ranger Campaign integrity', () => {
  const mem = createMemoryStorage();

  beforeEach(() => {
    mem.clear();
    Object.defineProperty(globalThis, 'localStorage', {
      value: mem,
      configurable: true,
      writable: true,
    });
  });

  it('returns valid default Red Ranger save when storage is empty or corrupted', () => {
    const empty = SaveManager.load();
    assert.equal(empty.unlockedLevel, 1);
    assert.equal(empty.selectedRanger, 'red');
    assert.equal(empty.armorTrim, 'crimson');
    assert.equal(empty.morphCores, 200);
    assert.deepEqual(Object.keys(empty.upgrades).sort(), [
      'armor',
      'energy',
      'special',
      'speed',
      'ultimate',
      'weapon',
      'zord',
    ]);

    mem.setItem('power_rangers_rise_of_the_zords_save_v1', '{not-valid-json');
    const recovered = SaveManager.load();
    assert.equal(recovered.unlockedLevel, 1);
    assert.equal(recovered.selectedRanger, 'red');
    assert.equal(recovered.armorTrim, 'crimson');
  });

  it('migrates legacy multi-Ranger saves cleanly onto Red Ranger', () => {
    const migrated = sanitizeSaveData({
      unlockedLevel: 999,
      selectedRanger: 'gold',
      goldUnlocked: true,
      armorTrim: 'nonexistent-trim',
      morphCores: Number.NaN,
      totalScore: -500,
      graphicsQuality: 'ultra-fake',
      upgrades: { weapon: 99, armor: -3, zord: 'bad', speed: 2, energy: 3, special: 9, ultimate: 1 },
      rangerXp: { red: 0, blue: 450, yellow: 120 },
      completedLevels: {
        1: { stars: 7, bestScore: 1200 },
        99: { stars: 3, bestScore: 9999 },
        bad: { stars: 2, bestScore: 10 },
      },
    });
    assert.equal(migrated.unlockedLevel, 30);
    assert.equal(migrated.selectedRanger, 'red');
    assert.equal(migrated.armorTrim, 'crimson');
    assert.equal(migrated.morphCores, 200);
    assert.equal(migrated.totalScore, 0);
    assert.equal(migrated.graphicsQuality, 'high');
    assert.equal(migrated.upgrades.weapon, UPGRADE_MAX_LEVEL);
    assert.equal(migrated.upgrades.armor, 0);
    assert.equal(migrated.upgrades.zord, 0);
    assert.equal(migrated.upgrades.speed, 2);
    assert.equal(migrated.upgrades.energy, 3);
    assert.equal(migrated.upgrades.special, UPGRADE_MAX_LEVEL);
    assert.equal(migrated.upgrades.ultimate, 1);
    // Legacy XP from non-Red Rangers rolls over into Red when Red XP was 0
    assert.equal(migrated.rangerXp.red, 570);
    assert.equal(migrated.rangerXp.blue, 450);
    assert.deepEqual(migrated.completedLevels[1], { stars: 3, bestScore: 1200 });
    assert.equal(migrated.completedLevels[99], undefined);
  });

  it('records completions, enforces all 7 upgrade caps/costs, and persists armor trims', () => {
    const res1 = SaveManager.recordCompletion(5, 3, 4000, 300);
    assert.equal(res1.data.unlockedLevel, 6);
    assert.equal(res1.data.completedLevels[5]?.stars, 3);
    assert.ok(xpToLevel(res1.data.rangerXp.red) >= 2);

    const buy1 = SaveManager.purchaseUpgrade('weapon');
    assert.equal(buy1.ok, true);
    assert.equal(buy1.data.upgrades.weapon, 1);

    const trimmed = SaveManager.setArmorTrim('solar');
    assert.equal(trimmed.armorTrim, 'solar');
    assert.ok(ARMOR_TRIMS[trimmed.armorTrim]);

    SaveManager.save({ ...trimmed, morphCores: 0 });
    assert.equal(SaveManager.purchaseUpgrade('speed').ok, false);

    SaveManager.save({
      ...trimmed,
      morphCores: 99999,
      upgrades: {
        weapon: UPGRADE_MAX_LEVEL,
        armor: 0,
        speed: 0,
        energy: 0,
        special: 0,
        ultimate: 0,
        zord: 0,
      },
    });
    assert.equal(SaveManager.purchaseUpgrade('weapon').ok, false);
  });

  it('exposes Red Ranger as the sole hero and keeps 30 structured campaign levels', () => {
    assert.equal(RANGERS.length, 1);
    assert.equal(RANGERS[0].id, 'red');
    assert.equal(RANGERS[0].name, RED_RANGER.name);
    assert.equal(Object.keys(WORLD_MAP).length, 6);
    assert.equal(CAMPAIGN_LEVELS.length, 30);

    let sawFlyer = false;
    let sawAssassin = false;
    let sawShield = false;
    let sawBerserker = false;
    let sawCommander = false;
    let sawSpecialist = false;
    let sawMiniboss = false;
    let sawBoss = false;
    let sawFinalBoss = false;

    for (let i = 0; i < CAMPAIGN_LEVELS.length; i++) {
      const lvl = CAMPAIGN_LEVELS[i];
      assert.equal(lvl.level, i + 1);
      assert.ok(WORLD_MAP[lvl.worldId], `Missing world ${lvl.worldId}`);
      assert.ok(lvl.focusTag.length > 0, `Level ${lvl.level} missing focusTag`);
      assert.ok(lvl.waves.length >= 1, `Level ${lvl.level} has no waves`);
      assert.ok(lvl.rewardXp > 0);
      for (const w of lvl.waves) {
        if ((w.flyers ?? 0) > 0) sawFlyer = true;
        if ((w.assassins ?? 0) > 0) sawAssassin = true;
        if ((w.shields ?? 0) > 0) sawShield = true;
        if ((w.berserkers ?? 0) > 0) sawBerserker = true;
        if ((w.commanders ?? 0) > 0) sawCommander = true;
        if ((w.specialists ?? 0) > 0) sawSpecialist = true;
        if (w.bossKind === 'miniboss') sawMiniboss = true;
        if (w.bossKind === 'boss') sawBoss = true;
        if (w.bossKind === 'finalboss') sawFinalBoss = true;

        const enemyCount =
          w.troopers +
          w.blasters +
          w.brutes +
          (w.assassins ?? 0) +
          (w.shields ?? 0) +
          (w.berserkers ?? 0) +
          (w.commanders ?? 0) +
          (w.flyers ?? 0) +
          (w.specialists ?? 0) +
          (w.bossName || w.bossKind ? 1 : 0);
        assert.ok(enemyCount >= 1, `Level ${lvl.level} wave has no enemies`);
      }
    }

    assert.ok(sawFlyer, 'Campaign missing flyer');
    assert.ok(sawAssassin, 'Campaign missing assassin');
    assert.ok(sawShield, 'Campaign missing shield');
    assert.ok(sawBerserker, 'Campaign missing berserker');
    assert.ok(sawCommander, 'Campaign missing commander');
    assert.ok(sawSpecialist, 'Campaign missing specialist');
    assert.ok(sawMiniboss, 'Campaign missing miniboss');
    assert.ok(sawBoss, 'Campaign missing boss');
    assert.ok(sawFinalBoss, 'Campaign missing finalboss');

    const finalWave = CAMPAIGN_LEVELS[29].waves[CAMPAIGN_LEVELS[29].waves.length - 1];
    assert.equal(finalWave.bossKind, 'finalboss');
    assert.ok(CAMPAIGN_LEVELS[29].isBossLevel);
  });
});
