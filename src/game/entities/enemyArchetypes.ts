import type { EnemyKind } from '../types';

export type EnemyRole =
  | 'grunt'
  | 'tank'
  | 'ranged'
  | 'flanker'
  | 'guardian'
  | 'berserker'
  | 'commander'
  | 'aerial'
  | 'caster'
  | 'miniboss'
  | 'boss'
  | 'finalboss';

export type BossPattern = 'slam' | 'barrage' | 'beam' | 'charge' | 'nova';

export interface EnemyArchetypeSpec {
  kind: EnemyKind;
  role: EnemyRole;
  displayName: string;
  armorHex: string;
  glowHex: string;
  metalness: number;
  roughness: number;
  defaultScale: number;
  bodyWidth: number;
  hp: number;
  poise: number;
  speed: number;
  attackRange: number;
  preferredDist: number;
  damage: number;
  windup: number;
  cooldown: number;
  scoreValue: number;
  hoverHeight: number;
  strafeFactor: number;
  hasFrontalShield: boolean;
  isBossTier: boolean;
}

export const ENEMY_ARCHETYPES: Record<EnemyKind, EnemyArchetypeSpec> = {
  trooper: {
    kind: 'trooper',
    role: 'grunt',
    displayName: 'Shadow Trooper',
    armorHex: '#334155',
    glowHex: '#ef4444',
    metalness: 0.45,
    roughness: 0.36,
    defaultScale: 1.0,
    bodyWidth: 1.02,
    hp: 78,
    poise: 40,
    speed: 5.5,
    attackRange: 2.9,
    preferredDist: 2.4,
    damage: 10,
    windup: 0.52,
    cooldown: 1.45,
    scoreValue: 100,
    hoverHeight: 0,
    strafeFactor: 0.25,
    hasFrontalShield: false,
    isBossTier: false,
  },
  brute: {
    kind: 'brute',
    role: 'tank',
    displayName: 'Obsidian Brute',
    armorHex: '#2a1c22',
    glowHex: '#dc2626',
    metalness: 0.56,
    roughness: 0.34,
    defaultScale: 1.48,
    bodyWidth: 1.34,
    hp: 205,
    poise: 100,
    speed: 3.9,
    attackRange: 4.0,
    preferredDist: 3.2,
    damage: 21,
    windup: 0.88,
    cooldown: 1.9,
    scoreValue: 260,
    hoverHeight: 0,
    strafeFactor: 0.05,
    hasFrontalShield: false,
    isBossTier: false,
  },
  blaster: {
    kind: 'blaster',
    role: 'ranged',
    displayName: 'Void Blaster',
    armorHex: '#1f2937',
    glowHex: '#f97316',
    metalness: 0.48,
    roughness: 0.36,
    defaultScale: 1.0,
    bodyWidth: 0.96,
    hp: 68,
    poise: 32,
    speed: 4.6,
    attackRange: 17.5,
    preferredDist: 11.5,
    damage: 11,
    windup: 0.82,
    cooldown: 2.1,
    scoreValue: 140,
    hoverHeight: 0,
    strafeFactor: 0.4,
    hasFrontalShield: false,
    isBossTier: false,
  },
  assassin: {
    kind: 'assassin',
    role: 'flanker',
    displayName: 'Shadow Assassin',
    armorHex: '#1e1b2e',
    glowHex: '#f43f5e',
    metalness: 0.62,
    roughness: 0.28,
    defaultScale: 0.96,
    bodyWidth: 0.84,
    hp: 74,
    poise: 34,
    speed: 8.6,
    attackRange: 3.1,
    preferredDist: 2.5,
    damage: 14,
    windup: 0.36,
    cooldown: 1.05,
    scoreValue: 190,
    hoverHeight: 0,
    strafeFactor: 0.85,
    hasFrontalShield: false,
    isBossTier: false,
  },
  shield: {
    kind: 'shield',
    role: 'guardian',
    displayName: 'Aegis Sentinel',
    armorHex: '#1e293b',
    glowHex: '#38bdf8',
    metalness: 0.72,
    roughness: 0.3,
    defaultScale: 1.24,
    bodyWidth: 1.18,
    hp: 175,
    poise: 115,
    speed: 4.4,
    attackRange: 3.6,
    preferredDist: 2.9,
    damage: 16,
    windup: 0.7,
    cooldown: 1.6,
    scoreValue: 240,
    hoverHeight: 0,
    strafeFactor: 0.15,
    hasFrontalShield: true,
    isBossTier: false,
  },
  berserker: {
    kind: 'berserker',
    role: 'berserker',
    displayName: 'Crimson Berserker',
    armorHex: '#3b0e13',
    glowHex: '#fb7185',
    metalness: 0.54,
    roughness: 0.32,
    defaultScale: 1.2,
    bodyWidth: 1.18,
    hp: 160,
    poise: 70,
    speed: 6.4,
    attackRange: 3.4,
    preferredDist: 2.6,
    damage: 18,
    windup: 0.48,
    cooldown: 1.2,
    scoreValue: 250,
    hoverHeight: 0,
    strafeFactor: 0.3,
    hasFrontalShield: false,
    isBossTier: false,
  },
  commander: {
    kind: 'commander',
    role: 'commander',
    displayName: 'Legion Commander',
    armorHex: '#172033',
    glowHex: '#a855f7',
    metalness: 0.78,
    roughness: 0.28,
    defaultScale: 1.34,
    bodyWidth: 1.22,
    hp: 250,
    poise: 130,
    speed: 5.4,
    attackRange: 4.4,
    preferredDist: 5.5,
    damage: 22,
    windup: 0.68,
    cooldown: 1.6,
    scoreValue: 340,
    hoverHeight: 0,
    strafeFactor: 0.45,
    hasFrontalShield: false,
    isBossTier: false,
  },
  flyer: {
    kind: 'flyer',
    role: 'aerial',
    displayName: 'Sky Reaver Drone',
    armorHex: '#0f172a',
    glowHex: '#22d3ee',
    metalness: 0.75,
    roughness: 0.24,
    defaultScale: 0.95,
    bodyWidth: 0.9,
    hp: 64,
    poise: 28,
    speed: 6.8,
    attackRange: 18.0,
    preferredDist: 12.0,
    damage: 11,
    windup: 0.7,
    cooldown: 2.0,
    scoreValue: 180,
    hoverHeight: 3.1,
    strafeFactor: 0.9,
    hasFrontalShield: false,
    isBossTier: false,
  },
  specialist: {
    kind: 'specialist',
    role: 'caster',
    displayName: 'Plasma Adept',
    armorHex: '#1e1633',
    glowHex: '#c084fc',
    metalness: 0.6,
    roughness: 0.3,
    defaultScale: 1.06,
    bodyWidth: 0.92,
    hp: 96,
    poise: 42,
    speed: 4.8,
    attackRange: 19.0,
    preferredDist: 13.5,
    damage: 17,
    windup: 1.0,
    cooldown: 2.8,
    scoreValue: 230,
    hoverHeight: 0.45,
    strafeFactor: 0.55,
    hasFrontalShield: false,
    isBossTier: false,
  },
  miniboss: {
    kind: 'miniboss',
    role: 'miniboss',
    displayName: 'Dread Champion',
    armorHex: '#1c1222',
    glowHex: '#38bdf8',
    metalness: 0.82,
    roughness: 0.26,
    defaultScale: 1.68,
    bodyWidth: 1.32,
    hp: 560,
    poise: 170,
    speed: 5.5,
    attackRange: 5.4,
    preferredDist: 4.0,
    damage: 24,
    windup: 0.72,
    cooldown: 1.45,
    scoreValue: 650,
    hoverHeight: 0,
    strafeFactor: 0.35,
    hasFrontalShield: false,
    isBossTier: true,
  },
  boss: {
    kind: 'boss',
    role: 'boss',
    displayName: 'WARLORD KRAX',
    armorHex: '#160d14',
    glowHex: '#fbbf24',
    metalness: 0.84,
    roughness: 0.26,
    defaultScale: 2.38,
    bodyWidth: 1.38,
    hp: 1050,
    poise: 240,
    speed: 5.0,
    attackRange: 8.2,
    preferredDist: 5.6,
    damage: 27,
    windup: 0.9,
    cooldown: 1.5,
    scoreValue: 1400,
    hoverHeight: 0,
    strafeFactor: 0.2,
    hasFrontalShield: false,
    isBossTier: true,
  },
  finalboss: {
    kind: 'finalboss',
    role: 'finalboss',
    displayName: 'SHADOW EMPEROR ZYREX',
    armorHex: '#0f0714',
    glowHex: '#facc15',
    metalness: 0.9,
    roughness: 0.2,
    defaultScale: 2.75,
    bodyWidth: 1.5,
    hp: 2100,
    poise: 320,
    speed: 5.6,
    attackRange: 9.5,
    preferredDist: 6.4,
    damage: 34,
    windup: 0.82,
    cooldown: 1.25,
    scoreValue: 3500,
    hoverHeight: 0,
    strafeFactor: 0.32,
    hasFrontalShield: false,
    isBossTier: true,
  },
};

export const ALL_ENEMY_KINDS: EnemyKind[] = Object.keys(ENEMY_ARCHETYPES) as EnemyKind[];

/**
 * Pure group-combat token coordinator:
 * Prevents all enemies from attacking simultaneously. At most `maxConcurrentMelee` non-boss
 * melee enemies may actively wind up/attack at once; others orbit/strafe for a smarter fight.
 */
export function assignAttackTokens(
  candidates: Array<{
    id: number;
    kind: EnemyKind;
    dist: number;
    windupTimer: number;
    staggerTimer: number;
    attackCooldown: number;
  }>,
  maxConcurrentMelee = 2
): Set<number> {
  const tokens = new Set<number>();
  let meleeUsed = 0;

  // Bosses, mini-bosses, and already-winding-up enemies keep priority
  for (const c of candidates) {
    if (c.staggerTimer > 0) continue;
    const spec = ENEMY_ARCHETYPES[c.kind];
    if (spec.isBossTier) {
      tokens.add(c.id);
      continue;
    }
    if (c.windupTimer > 0) {
      tokens.add(c.id);
      if (spec.role !== 'ranged' && spec.role !== 'aerial' && spec.role !== 'caster') {
        meleeUsed++;
      }
    }
  }

  // Sort remaining ready enemies by distance so closest pressure cleanly
  const ready = candidates
    .filter((c) => c.staggerTimer <= 0 && !tokens.has(c.id) && c.attackCooldown <= 0)
    .sort((a, b) => a.dist - b.dist);

  let rangedUsed = 0;
  for (const c of ready) {
    const spec = ENEMY_ARCHETYPES[c.kind];
    const isRanged = spec.role === 'ranged' || spec.role === 'aerial' || spec.role === 'caster';
    if (isRanged) {
      if (rangedUsed < 2) {
        tokens.add(c.id);
        rangedUsed++;
      }
    } else if (meleeUsed < maxConcurrentMelee) {
      tokens.add(c.id);
      meleeUsed++;
    }
  }
  return tokens;
}

export function evaluateBossPhase(
  kind: EnemyKind,
  currentPhase: number,
  hp: number,
  maxHp: number
): { nextPhase: number; transitioned: boolean; bannerText: string } {
  const pct = hp / Math.max(1, maxHp);
  if (kind === 'miniboss') {
    if (currentPhase === 1 && pct < 0.5) {
      return { nextPhase: 2, transitioned: true, bannerText: 'PHASE 2 — OVERDRIVE ASSAULT!' };
    }
    return { nextPhase: currentPhase, transitioned: false, bannerText: '' };
  }
  if (kind === 'boss' || kind === 'finalboss') {
    if (currentPhase === 1 && pct < 0.66) {
      return { nextPhase: 2, transitioned: true, bannerText: 'PHASE 2 — MULTI-PATTERN ASSAULT!' };
    }
    if (currentPhase === 2 && pct < 0.33) {
      return { nextPhase: 3, transitioned: true, bannerText: 'PHASE 3 — APEX FURY!' };
    }
  }
  return { nextPhase: currentPhase, transitioned: false, bannerText: '' };
}

export function getNextBossPattern(kind: EnemyKind, current: BossPattern, phase: number): BossPattern {
  if (kind === 'miniboss') {
    return current === 'slam' ? 'charge' : current === 'charge' && phase > 1 ? 'nova' : 'slam';
  }
  if (kind === 'finalboss') {
    const cycle: BossPattern[] = phase >= 3 ? ['charge', 'nova', 'beam', 'barrage', 'slam'] : ['slam', 'barrage', 'beam', 'charge'];
    const idx = cycle.indexOf(current);
    return cycle[(idx + 1) % cycle.length];
  }
  // Standard World Boss
  const cycle: BossPattern[] = phase >= 3 ? ['slam', 'charge', 'barrage', 'beam', 'nova'] : ['slam', 'barrage', 'beam'];
  const idx = cycle.indexOf(current);
  return cycle[(idx + 1) % cycle.length];
}

export function shouldBerserkerEnrage(kind: EnemyKind, enraged: boolean, hp: number, maxHp: number): boolean {
  return kind === 'berserker' && !enraged && hp > 0 && hp <= maxHp * 0.45;
}
