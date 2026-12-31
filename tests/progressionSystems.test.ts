import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import { DIFFICULTY_TUNING, getDifficultyTuning, sanitizeDifficulty } from '../src/game/progression/DifficultyManager.ts';
import { evaluateMission, getMissionChallenges, getMissionTimeTarget, calculateMissionRank, getNewlyCompletedChallenges, hasMandatoryBeaconObjective } from '../src/game/progression/MissionProgression.ts';
import { ACHIEVEMENTS, getNewAchievements } from '../src/game/progression/AchievementManager.ts';
import { calculateTacticalMoveVector } from '../src/game/entities/EnemyTactics.ts';
import { BOSS_ENCOUNTER_PROFILES, getBossHazardLayout, getBossPhaseProfile, getWorldBossPattern } from '../src/game/entities/BossEncounterProfiles.ts';
import { sanitizeSaveData, SaveManager } from '../src/game/save/SaveManager.ts';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
  };
}

describe('Difficulty tuning', () => {
  it('sanitizes unknown difficulty and provides ordered pressure/reward profiles', () => {
    assert.equal(sanitizeDifficulty('invalid'), 'normal');
    assert.equal(getDifficultyTuning('nightmare').enemyDamageMultiplier, 1.42);
    assert.ok(DIFFICULTY_TUNING.easy.enemyWindupMultiplier > DIFFICULTY_TUNING.normal.enemyWindupMultiplier);
    assert.ok(DIFFICULTY_TUNING.hard.rewardMultiplier > DIFFICULTY_TUNING.normal.rewardMultiplier);
    assert.ok(DIFFICULTY_TUNING.nightmare.maxConcurrentMelee > DIFFICULTY_TUNING.normal.maxConcurrentMelee);
  });
});

describe('Mission evaluation and challenges', () => {
  it('identifies real beacon/relay missions without gating boss fights or the tutorial', () => {
    assert.equal(hasMandatoryBeaconObjective({ focusTag: 'BEACONS', objective: 'Activate energy beacons', isBossLevel: false }), true);
    assert.equal(hasMandatoryBeaconObjective({ focusTag: 'ASSASSINS', objective: 'Restore crystal relays', isBossLevel: false }), true);
    assert.equal(hasMandatoryBeaconObjective({ focusTag: 'TUTORIAL', objective: 'Clear the Shadow Vanguard', isBossLevel: false }), false);
    assert.equal(hasMandatoryBeaconObjective({ focusTag: 'BOSS', objective: 'Activate beacons and defeat the boss', isBossLevel: true }), false);
  });

  it('defines optional objective challenges and uses the mission level for speed targets', () => {
    const bossChallenges = getMissionChallenges(30, { isBossLevel: true });
    assert.ok(bossChallenges.some((challenge) => challenge.id === 'boss-breaker'));
    assert.ok(bossChallenges.some((challenge) => challenge.id === 'no-ultimate'));
    assert.ok(getMissionTimeTarget(30) > getMissionTimeTarget(1));
  });

  it('awards rank and challenge bonuses from run metrics', () => {
    const result = evaluateMission(5, {
      elapsedSeconds: 100,
      damageTaken: 0,
      maxHp: 100,
      score: 4000,
      maxCombo: 25,
      enemiesDefeated: 10,
      bossDefeated: true,
      beaconsActivated: 0,
      beaconsTotal: 0,
      ultimateUses: 0,
    }, { isBossLevel: true });
    assert.equal(result.rank, 'S');
    assert.equal(result.stars, 3);
    assert.ok(result.challengeResults.some((challenge) => challenge.id === 'no-damage' && challenge.completed));
    assert.ok(result.challengeResults.some((challenge) => challenge.id === 'boss-breaker' && challenge.completed));
    assert.ok(result.bonusMorphCores > 0);
    const firstTime = getNewlyCompletedChallenges(result.challengeResults, []);
    const replay = getNewlyCompletedChallenges(result.challengeResults, firstTime.challenges.map((challenge) => challenge.id));
    assert.ok(firstTime.bonusMorphCores > 0);
    assert.equal(replay.bonusMorphCores, 0);
  });

  it('keeps lower ranks when damage/time performance degrades', () => {
    assert.equal(calculateMissionRank({ elapsedSeconds: 100, damageTaken: 0, maxHp: 100, score: 0, maxCombo: 20, enemiesDefeated: 1, bossDefeated: false, beaconsActivated: 0, beaconsTotal: 0, ultimateUses: 0 }, 200), 'S');
    assert.equal(calculateMissionRank({ elapsedSeconds: 230, damageTaken: 50, maxHp: 100, score: 0, maxCombo: 2, enemiesDefeated: 1, bossDefeated: false, beaconsActivated: 0, beaconsTotal: 0, ultimateUses: 1 }, 200), 'B');
  });
});

describe('Achievements', () => {
  it('unlocks only new achievements whose conditions are met', () => {
    const metrics = {
      elapsedSeconds: 80,
      damageTaken: 0,
      maxHp: 100,
      score: 5000,
      maxCombo: 25,
      enemiesDefeated: 10,
      bossDefeated: true,
      beaconsActivated: 0,
      beaconsTotal: 0,
      ultimateUses: 0,
    };
    const unlocked = getNewAchievements({
      level: 5,
      isBossLevel: true,
      difficulty: 'nightmare',
      rank: 'S',
      metrics,
      completedMissionCount: 10,
    }, ['first-victory']);
    assert.ok(unlocked.some((item) => item.id === 'boss-slayer'));
    assert.ok(!unlocked.some((item) => item.id === 'first-victory'));
    assert.equal(ACHIEVEMENTS.length, 8);
  });
});

describe('Tactical enemy positioning', () => {
  it('returns normalized steering and pushes overlapping units apart', () => {
    const vector = calculateTacticalMoveVector({
      id: 1,
      kind: 'assassin',
      position: { x: 0.1, z: 0.1 },
      playerPosition: { x: 0, z: 0 },
      preferredDistance: 3,
      strafeSign: 1,
      neighbors: [{ id: 2, kind: 'brute', position: { x: 0.2, z: 0.1 } }],
    });
    assert.ok(Math.abs(Math.hypot(vector.x, vector.z) - 1) < 0.0001);
    assert.ok(Number.isFinite(vector.x) && Number.isFinite(vector.z));
  });

  it('gives ranged archetypes a different approach lane than frontal shield units', () => {
    const common = { position: { x: 8, z: 0 }, playerPosition: { x: 0, z: 0 }, preferredDistance: 8, strafeSign: 1 };
    const ranged = calculateTacticalMoveVector({ ...common, id: 1, kind: 'blaster' });
    const shield = calculateTacticalMoveVector({ ...common, id: 2, kind: 'shield' });
    assert.notDeepEqual(ranged, shield);
  });
});

describe('World boss encounter profiles', () => {
  it('defines a unique signature and two escalation phases per world', () => {
    assert.equal(Object.keys(BOSS_ENCOUNTER_PROFILES).length, 6);
    for (const profile of Object.values(BOSS_ENCOUNTER_PROFILES)) {
      assert.ok(profile.bossTitle.length > 0);
      assert.ok(profile.patterns.length >= 3);
      assert.ok(profile.phases[2].signature.length > 0);
      assert.ok(profile.phases[3].vulnerabilitySeconds > 0);
    }
    assert.equal(getBossPhaseProfile('final', 3).title, 'EMPEROR ETERNAL');
    assert.equal(getWorldBossPattern('earth', 'slam', 2), 'charge');
    const desert = getBossHazardLayout('desert', 2);
    const final = getBossHazardLayout('final', 3);
    assert.equal(desert.length, 5);
    assert.ok(final.some((hazard) => hazard.anchor === 'boss'));
    assert.ok(final.every((hazard) => hazard.radius > 0 && hazard.delaySeconds > 0));
  });
});

describe('Versioned save migration and progression rewards', () => {
  const storage = createMemoryStorage();

  beforeEach(() => {
    storage.clear();
    Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  });

  it('migrates legacy saves and sanitizes new progression fields', () => {
    const legacy = sanitizeSaveData({ unlockedLevel: 3, completedLevels: { 2: { stars: 2, bestScore: 300 } } });
    assert.equal(legacy.schemaVersion, 2);
    assert.equal(legacy.difficulty, 'normal');
    assert.deepEqual(legacy.missionRecords, {});
    assert.deepEqual(legacy.achievementIds, []);
    const dirty = sanitizeSaveData({
      difficulty: 'impossible',
      missionRecords: { 2: { rank: 'S', bestTimeSeconds: -1, attempts: 5, completedChallenges: ['speed-run', 'speed-run'] }, 90: { rank: 'A' } },
      achievementIds: ['s-rank', 7, 's-rank'],
      claimedBossRewardIds: ['world-boss-5'],
    });
    assert.equal(dirty.difficulty, 'normal');
    assert.deepEqual(dirty.missionRecords[2].completedChallenges, ['speed-run']);
    assert.equal(dirty.missionRecords[90], undefined);
    assert.deepEqual(dirty.achievementIds, ['s-rank']);
  });

  it('persists best mission results, achievement unlocks and one-time boss rewards', () => {
    SaveManager.reset();
    const first = SaveManager.recordMissionResult(5, {
      rank: 'S',
      elapsedSeconds: 95,
      completedChallenges: ['no-damage'],
      achievementIds: ['boss-slayer', 's-rank'],
      bonusMorphCores: 60,
    });
    assert.ok(first.bossRewardCores > 0);
    assert.equal(first.challengeRewardCores, 60);
    assert.deepEqual(first.newlyUnlockedAchievements.sort(), ['boss-slayer', 's-rank']);
    assert.equal(first.data.missionRecords[5].rank, 'S');
    assert.equal(first.data.missionRecords[5].attempts, 1);

    const replay = SaveManager.recordMissionResult(5, {
      rank: 'B',
      elapsedSeconds: 120,
      completedChallenges: [],
      achievementIds: ['boss-slayer'],
    });
    assert.equal(replay.bossRewardCores, 0);
    assert.deepEqual(replay.newlyUnlockedAchievements, []);
    assert.equal(replay.data.missionRecords[5].rank, 'S');
    assert.equal(replay.data.missionRecords[5].bestTimeSeconds, 95);
    assert.equal(replay.data.missionRecords[5].attempts, 2);
  });
});
