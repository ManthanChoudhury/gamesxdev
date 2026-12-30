import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canTriggerContextualFinisher,
  CHARGE_THRESHOLD_SEC,
  computeAttackDamage,
  computeHeroStats,
  evaluateShieldBlock,
  filterUnhitTargets,
  RED_ATTACK_SPECS,
  selectLightComboMove,
} from '../src/game/combat/combatSystem.ts';
import {
  ALL_ENEMY_KINDS,
  assignAttackTokens,
  ENEMY_ARCHETYPES,
  evaluateBossPhase,
  getNextBossPattern,
  shouldBerserkerEnrage,
} from '../src/game/entities/enemyArchetypes.ts';

describe('Red Ranger combat system', () => {
  const zeroUpgrades = {
    weapon: 0,
    armor: 0,
    speed: 0,
    energy: 0,
    special: 0,
    ultimate: 0,
    zord: 0,
  };

  it('defines all 10 combat moves with valid timings and multipliers', () => {
    const expected = [
      'light1',
      'light2',
      'light3',
      'sprint',
      'aerial',
      'heavy',
      'charged',
      'special',
      'ultimate',
      'finisher',
    ];
    assert.deepEqual(Object.keys(RED_ATTACK_SPECS).sort(), expected.sort());
    assert.ok(CHARGE_THRESHOLD_SEC > 0 && CHARGE_THRESHOLD_SEC < 1);
    assert.ok(RED_ATTACK_SPECS.charged.damageMult > RED_ATTACK_SPECS.heavy.damageMult);
    assert.ok(RED_ATTACK_SPECS.heavy.breaksShield);
    assert.ok(RED_ATTACK_SPECS.sprint.breaksShield);
    assert.ok(!RED_ATTACK_SPECS.light1.breaksShield);
  });

  it('scales hero stats and damage from level, upgrades, tier, and combo', () => {
    const base = computeHeroStats(140, 9.2, 1, zeroUpgrades);
    const upgraded = computeHeroStats(140, 9.2, 5, {
      weapon: 4,
      armor: 3,
      speed: 2,
      energy: 3,
      special: 2,
      ultimate: 2,
      zord: 3,
    });
    assert.ok(upgraded.maxHp > base.maxHp);
    assert.ok(upgraded.maxEnergy > base.maxEnergy);
    assert.ok(upgraded.energyRegenPerSec > base.energyRegenPerSec);
    assert.ok(upgraded.baseSpeed > base.baseSpeed);
    assert.ok(upgraded.damageMult > base.damageMult);
    assert.ok(upgraded.specialCooldown < base.specialCooldown);
    assert.ok(upgraded.zordMaxTime > base.zordMaxTime);

    const dmgBase = computeAttackDamage(24, RED_ATTACK_SPECS.light1, 0, base, 1);
    const dmgSuperCombo = computeAttackDamage(24, RED_ATTACK_SPECS.light1, 2, upgraded, 12);
    assert.ok(dmgSuperCombo > dmgBase * 2);
  });

  it('selects sprint lunge on sprinting opener and cycles light1..light3', () => {
    assert.equal(selectLightComboMove(0, true), 'sprint');
    assert.equal(selectLightComboMove(0, false), 'light1');
    assert.equal(selectLightComboMove(1, false), 'light2');
    assert.equal(selectLightComboMove(2, false), 'light3');
    assert.equal(selectLightComboMove(1, true), 'light2');
  });

  it('gating for contextual finisher respects range, stagger, HP threshold, and boss rules', () => {
    assert.equal(canTriggerContextualFinisher({ kind: 'trooper', hp: 20, maxHp: 100, staggerTimer: 0 }, 5), true);
    assert.equal(canTriggerContextualFinisher({ kind: 'trooper', hp: 80, maxHp: 100, staggerTimer: 0 }, 5), false);
    assert.equal(canTriggerContextualFinisher({ kind: 'trooper', hp: 20, maxHp: 100, staggerTimer: 0 }, 12), false);
    assert.equal(canTriggerContextualFinisher({ kind: 'boss', hp: 100, maxHp: 1000, staggerTimer: 0 }, 4), false);
    assert.equal(canTriggerContextualFinisher({ kind: 'boss', hp: 500, maxHp: 1000, staggerTimer: 1.5 }, 4), true);
    assert.equal(canTriggerContextualFinisher({ kind: 'finalboss', hp: 100, maxHp: 2000, staggerTimer: 0 }, 4), false);
  });

  it('evaluates Shield Guardian frontal block vs flank, rear, stagger, and guard-break', () => {
    // Enemy at (0,0) facing +Z (yaw = 0)
    const frontal = evaluateShieldBlock('shield', 0, 0, 5, 0, 0, false, false);
    assert.equal(frontal.blocked, true);
    assert.ok(frontal.damageMult < 0.3);

    const rear = evaluateShieldBlock('shield', 0, 0, -5, 0, 0, false, false);
    assert.equal(rear.blocked, false);
    assert.equal(rear.damageMult, 1.0);

    const flank = evaluateShieldBlock('shield', 0, 5, 0, 0, 0, false, false);
    assert.equal(flank.blocked, false);

    const heavyBreak = evaluateShieldBlock('shield', 0, 0, 5, 0, 0, true, false);
    assert.equal(heavyBreak.blocked, false);

    const staggered = evaluateShieldBlock('shield', 0, 0, 5, 0, 0, false, true);
    assert.equal(staggered.blocked, false);
  });

  it('deduplicates multi-frame hits using filterUnhitTargets', () => {
    const hitSet = new Set<number>();
    assert.deepEqual(filterUnhitTargets([1, 2, 3], hitSet), [1, 2, 3]);
    assert.deepEqual(filterUnhitTargets([2, 3, 4], hitSet), [4]);
    assert.deepEqual(filterUnhitTargets([1, 4], hitSet), []);
  });
});

describe('Enemy archetypes & coordinated AI', () => {
  it('defines all 12 distinct enemy archetypes', () => {
    assert.equal(ALL_ENEMY_KINDS.length, 12);
    const expected = [
      'trooper',
      'brute',
      'blaster',
      'assassin',
      'shield',
      'berserker',
      'commander',
      'flyer',
      'specialist',
      'miniboss',
      'boss',
      'finalboss',
    ];
    assert.deepEqual([...ALL_ENEMY_KINDS].sort(), expected.sort());
    assert.equal(ENEMY_ARCHETYPES.shield.hasFrontalShield, true);
    assert.ok(ENEMY_ARCHETYPES.flyer.hoverHeight > 0);
    assert.equal(ENEMY_ARCHETYPES.miniboss.isBossTier, true);
    assert.equal(ENEMY_ARCHETYPES.boss.isBossTier, true);
    assert.equal(ENEMY_ARCHETYPES.finalboss.isBossTier, true);
  });

  it('limits concurrent attackers with assignAttackTokens and prioritizes bosses', () => {
    const tokens = assignAttackTokens(
      [
        { id: 1, kind: 'trooper', dist: 3, windupTimer: 0, staggerTimer: 0, attackCooldown: 0 },
        { id: 2, kind: 'trooper', dist: 4, windupTimer: 0, staggerTimer: 0, attackCooldown: 0 },
        { id: 3, kind: 'assassin', dist: 5, windupTimer: 0, staggerTimer: 0, attackCooldown: 0 },
        { id: 4, kind: 'brute', dist: 6, windupTimer: 0, staggerTimer: 0, attackCooldown: 0 },
        { id: 5, kind: 'blaster', dist: 10, windupTimer: 0, staggerTimer: 0, attackCooldown: 0 },
        { id: 6, kind: 'flyer', dist: 11, windupTimer: 0, staggerTimer: 0, attackCooldown: 0 },
        { id: 7, kind: 'specialist', dist: 12, windupTimer: 0, staggerTimer: 0, attackCooldown: 0 },
        { id: 8, kind: 'boss', dist: 15, windupTimer: 0, staggerTimer: 0, attackCooldown: 0 },
        { id: 9, kind: 'trooper', dist: 2, windupTimer: 0, staggerTimer: 1.0, attackCooldown: 0 },
      ],
      2
    );
    assert.ok(tokens.has(8), 'Boss always receives attack token');
    assert.ok(!tokens.has(9), 'Staggered enemy must not receive token');
    assert.ok(tokens.has(1) && tokens.has(2), 'Closest 2 melee enemies receive melee tokens');
    assert.ok(!tokens.has(3) && !tokens.has(4), 'Extra melee enemies wait and orbit');
    assert.ok(tokens.has(5) && tokens.has(6), 'Closest 2 ranged enemies receive ranged tokens');
    assert.ok(!tokens.has(7), 'Extra ranged enemy waits');
  });

  it('escalates 2-phase minibosses, 3-phase bosses, final boss patterns, and Berserker enrage', () => {
    assert.equal(evaluateBossPhase('miniboss', 1, 200, 500).nextPhase, 2);
    assert.equal(evaluateBossPhase('miniboss', 2, 50, 500).transitioned, false);

    assert.equal(evaluateBossPhase('boss', 1, 600, 1000).nextPhase, 2);
    assert.equal(evaluateBossPhase('boss', 2, 300, 1000).nextPhase, 3);
    assert.equal(evaluateBossPhase('finalboss', 2, 400, 2000).nextPhase, 3);

    assert.equal(getNextBossPattern('miniboss', 'slam', 1), 'charge');
    assert.equal(getNextBossPattern('miniboss', 'charge', 2), 'nova');
    assert.equal(getNextBossPattern('boss', 'slam', 2), 'barrage');
    assert.equal(getNextBossPattern('boss', 'nova', 3), 'slam');
    assert.equal(getNextBossPattern('finalboss', 'charge', 3), 'nova');

    assert.equal(shouldBerserkerEnrage('berserker', false, 40, 100), true);
    assert.equal(shouldBerserkerEnrage('berserker', true, 40, 100), false);
    assert.equal(shouldBerserkerEnrage('berserker', false, 80, 100), false);
    assert.equal(shouldBerserkerEnrage('trooper', false, 10, 100), false);
  });
});
