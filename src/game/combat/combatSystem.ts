import type { EnemyKind, HeroUpgrades, TransformationTier } from '../types';
import { TRANSFORMATION_MULTIPLIERS } from '../types';

export type AttackMoveKind =
  | 'light1'
  | 'light2'
  | 'light3'
  | 'sprint'
  | 'aerial'
  | 'heavy'
  | 'charged'
  | 'special'
  | 'ultimate'
  | 'finisher';

export interface AttackSpec {
  kind: AttackMoveKind;
  damageMult: number; // multiplier against RED_RANGER base attackDamage (24)
  poiseDamage: number;
  range: number;
  forwardOffset: number;
  hitDelay: number; // seconds until sword impact frame
  duration: number; // total action duration
  cooldown: number;
  energyCost: number;
  energyGainOnHit: number;
  breaksShield: boolean;
  knockback: boolean;
  hitstopSec: number;
  shake: number;
  comboStep: number; // 0..2 for animation state machine
  isHeavyAnim: boolean;
}

export const RED_ATTACK_SPECS: Record<AttackMoveKind, AttackSpec> = {
  light1: {
    kind: 'light1',
    damageMult: 1.0,
    poiseDamage: 16,
    range: 4.5,
    forwardOffset: 2.0,
    hitDelay: 0.14,
    duration: 0.36,
    cooldown: 0.28,
    energyCost: 0,
    energyGainOnHit: 5,
    breaksShield: false,
    knockback: false,
    hitstopSec: 0.03,
    shake: 0.08,
    comboStep: 0,
    isHeavyAnim: false,
  },
  light2: {
    kind: 'light2',
    damageMult: 1.18,
    poiseDamage: 20,
    range: 4.7,
    forwardOffset: 2.2,
    hitDelay: 0.14,
    duration: 0.38,
    cooldown: 0.28,
    energyCost: 0,
    energyGainOnHit: 6,
    breaksShield: false,
    knockback: false,
    hitstopSec: 0.035,
    shake: 0.1,
    comboStep: 1,
    isHeavyAnim: false,
  },
  light3: {
    kind: 'light3',
    damageMult: 1.48,
    poiseDamage: 34,
    range: 5.4,
    forwardOffset: 2.5,
    hitDelay: 0.18,
    duration: 0.48,
    cooldown: 0.34,
    energyCost: 0,
    energyGainOnHit: 9,
    breaksShield: false,
    knockback: true,
    hitstopSec: 0.055,
    shake: 0.18,
    comboStep: 2,
    isHeavyAnim: false,
  },
  sprint: {
    kind: 'sprint',
    damageMult: 1.55,
    poiseDamage: 38,
    range: 5.6,
    forwardOffset: 3.1,
    hitDelay: 0.12,
    duration: 0.46,
    cooldown: 0.55,
    energyCost: 0,
    energyGainOnHit: 10,
    breaksShield: true,
    knockback: true,
    hitstopSec: 0.05,
    shake: 0.2,
    comboStep: 2,
    isHeavyAnim: false,
  },
  aerial: {
    kind: 'aerial',
    damageMult: 1.85,
    poiseDamage: 48,
    range: 8.6,
    forwardOffset: 0,
    hitDelay: 0,
    duration: 0.5,
    cooldown: 0.65,
    energyCost: 0,
    energyGainOnHit: 10,
    breaksShield: true,
    knockback: true,
    hitstopSec: 0.06,
    shake: 0.38,
    comboStep: 2,
    isHeavyAnim: true,
  },
  heavy: {
    kind: 'heavy',
    damageMult: 2.0,
    poiseDamage: 56,
    range: 6.2,
    forwardOffset: 2.7,
    hitDelay: 0.24,
    duration: 0.58,
    cooldown: 0.9,
    energyCost: 0,
    energyGainOnHit: 10,
    breaksShield: true,
    knockback: true,
    hitstopSec: 0.06,
    shake: 0.28,
    comboStep: 2,
    isHeavyAnim: true,
  },
  charged: {
    kind: 'charged',
    damageMult: 2.95,
    poiseDamage: 88,
    range: 8.2,
    forwardOffset: 3.4,
    hitDelay: 0.22,
    duration: 0.68,
    cooldown: 1.15,
    energyCost: 14,
    energyGainOnHit: 0,
    breaksShield: true,
    knockback: true,
    hitstopSec: 0.085,
    shake: 0.44,
    comboStep: 2,
    isHeavyAnim: true,
  },
  special: {
    kind: 'special',
    damageMult: 2.45,
    poiseDamage: 62,
    range: 10.5,
    forwardOffset: 0,
    hitDelay: 0.26,
    duration: 0.64,
    cooldown: 6.0,
    energyCost: 22,
    energyGainOnHit: 0,
    breaksShield: true,
    knockback: true,
    hitstopSec: 0.065,
    shake: 0.36,
    comboStep: 2,
    isHeavyAnim: true,
  },
  ultimate: {
    kind: 'ultimate',
    damageMult: 5.8,
    poiseDamage: 160,
    range: 22.0,
    forwardOffset: 0,
    hitDelay: 0.38,
    duration: 0.96,
    cooldown: 16.0,
    energyCost: 50,
    energyGainOnHit: 0,
    breaksShield: true,
    knockback: true,
    hitstopSec: 0.11,
    shake: 0.85,
    comboStep: 2,
    isHeavyAnim: true,
  },
  finisher: {
    kind: 'finisher',
    damageMult: 3.55,
    poiseDamage: 120,
    range: 7.4,
    forwardOffset: 2.6,
    hitDelay: 0.44,
    duration: 1.1,
    cooldown: 0.8,
    energyCost: 0,
    energyGainOnHit: 18,
    breaksShield: true,
    knockback: true,
    hitstopSec: 0.1,
    shake: 0.56,
    comboStep: 2,
    isHeavyAnim: true,
  },
};

export const CHARGE_THRESHOLD_SEC = 0.45;

export interface HeroComputedStats {
  level: number;
  maxHp: number;
  maxEnergy: number;
  energyRegenPerSec: number;
  baseSpeed: number;
  damageMult: number;
  specialMult: number;
  specialCooldown: number;
  ultimateMult: number;
  zordMaxTime: number;
  zordChargeMult: number;
  statBonusPct: number;
}

export function computeHeroStats(
  baseHp: number,
  baseSpeed: number,
  level: number,
  upgrades: HeroUpgrades
): HeroComputedStats {
  const safeLv = Math.max(1, Math.floor(level));
  const lvlBonus = (safeLv - 1) * 0.06;
  const maxHp = Math.round(baseHp * (1 + lvlBonus) * (1 + (upgrades.armor ?? 0) * 0.12));
  const maxEnergy = 100 + (upgrades.energy ?? 0) * 15;
  const energyRegenPerSec = 5.5 + (upgrades.energy ?? 0) * 0.9;
  const speed = baseSpeed * (1 + (upgrades.speed ?? 0) * 0.06);
  const damageMult = (1 + lvlBonus) * (1 + (upgrades.weapon ?? 0) * 0.1);
  const specialMult = 1 + (upgrades.special ?? 0) * 0.14;
  const specialCooldown = Math.max(3.2, 6.0 * (1 - (upgrades.special ?? 0) * 0.07));
  const ultimateMult = 1 + (upgrades.ultimate ?? 0) * 0.16;
  const zordMaxTime = 24 + (upgrades.zord ?? 0) * 4;
  const zordChargeMult = 1 + (upgrades.zord ?? 0) * 0.12;
  return {
    level: safeLv,
    maxHp,
    maxEnergy,
    energyRegenPerSec,
    baseSpeed: speed,
    damageMult,
    specialMult,
    specialCooldown,
    ultimateMult,
    zordMaxTime,
    zordChargeMult,
    statBonusPct: Math.round(lvlBonus * 100),
  };
}

export function computeAttackDamage(
  baseAttackDamage: number,
  spec: AttackSpec,
  tier: TransformationTier,
  stats: HeroComputedStats,
  comboCount: number
): number {
  const tierMult = TRANSFORMATION_MULTIPLIERS[tier].damage;
  const comboBonus = Math.min(0.45, Math.max(0, comboCount - 1) * 0.03);
  const kindUpgrade =
    spec.kind === 'special'
      ? stats.specialMult
      : spec.kind === 'ultimate'
        ? stats.ultimateMult
        : 1.0;
  return Math.max(1, Math.round(baseAttackDamage * spec.damageMult * tierMult * stats.damageMult * kindUpgrade * (1 + comboBonus)));
}

export function selectLightComboMove(comboStep: number, sprinting: boolean): AttackMoveKind {
  if (sprinting && comboStep === 0) return 'sprint';
  const step = ((comboStep % 3) + 3) % 3;
  return step === 0 ? 'light1' : step === 1 ? 'light2' : 'light3';
}

export function canTriggerContextualFinisher(
  enemy: { kind: EnemyKind; hp: number; maxHp: number; staggerTimer: number },
  distToEnemy: number,
  maxDist = 8.0
): boolean {
  if (distToEnemy > maxDist) return false;
  if (enemy.staggerTimer > 0) return true;
  const isMajorBoss = enemy.kind === 'boss' || enemy.kind === 'finalboss';
  if (isMajorBoss) return false;
  return enemy.hp > 0 && enemy.hp <= enemy.maxHp * 0.28;
}

/**
 * Evaluates whether a Shield Guardian blocks an incoming attack.
 * Blocks light/normal hits coming from the enemy's frontal cone (dot > 0.35).
 * Flanking, rear attacks, and guard-breaking attacks (heavy/charged/special/ultimate/finisher/sprint/aerial) bypass the shield!
 */
export function evaluateShieldBlock(
  enemyKind: EnemyKind,
  enemyYaw: number,
  attackerPosX: number,
  attackerPosZ: number,
  enemyPosX: number,
  enemyPosZ: number,
  breaksShield: boolean,
  staggered: boolean
): { blocked: boolean; damageMult: number; poiseMult: number } {
  if (enemyKind !== 'shield' || breaksShield || staggered) {
    return { blocked: false, damageMult: 1.0, poiseMult: 1.0 };
  }
  const dx = attackerPosX - enemyPosX;
  const dz = attackerPosZ - enemyPosZ;
  const len = Math.hypot(dx, dz);
  if (len < 0.001) return { blocked: false, damageMult: 1.0, poiseMult: 1.0 };
  const fx = Math.sin(enemyYaw);
  const fz = Math.cos(enemyYaw);
  const dot = (dx / len) * fx + (dz / len) * fz;
  if (dot > 0.35) {
    return { blocked: true, damageMult: 0.22, poiseMult: 0.4 };
  }
  return { blocked: false, damageMult: 1.0, poiseMult: 1.0 };
}

/** Tracks per-swing enemy IDs so a single attack hitbox never hits the same enemy twice. */
export function filterUnhitTargets(candidateIds: number[], alreadyHit: Set<number>): number[] {
  const result: number[] = [];
  for (let i = 0; i < candidateIds.length; i++) {
    const id = candidateIds[i];
    if (!alreadyHit.has(id)) {
      alreadyHit.add(id);
      result.push(id);
    }
  }
  return result;
}
