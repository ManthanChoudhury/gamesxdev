import type { WorldId } from '../types';
import type { BossPattern } from './enemyArchetypes';

export interface BossPhaseProfile {
  title: string;
  subtitle: string;
  accent: string;
  signature: string;
  vulnerabilitySeconds: number;
}

export interface BossEncounterProfile {
  worldId: WorldId;
  bossTitle: string;
  patterns: BossPattern[];
  phases: Record<2 | 3, BossPhaseProfile>;
}

export const BOSS_ENCOUNTER_PROFILES: Record<WorldId, BossEncounterProfile> = {
  earth: {
    worldId: 'earth',
    bossTitle: 'WARLORD KRAX',
    patterns: ['slam', 'charge', 'barrage', 'nova'],
    phases: {
      2: { title: 'IRONCLAD OVERDRIVE', subtitle: 'Krax reinforces his armor and accelerates his assault.', accent: '#ef4444', signature: 'Armor-break charge', vulnerabilitySeconds: 1.8 },
      3: { title: 'CITYBREAKER FURY', subtitle: 'A devastating ground shockwave leaves Krax exposed.', accent: '#f97316', signature: 'Citybreaker nova', vulnerabilitySeconds: 2.2 },
    },
  },
  desert: {
    worldId: 'desert',
    bossTitle: 'SOLAR SCORPIONUS',
    patterns: ['charge', 'nova', 'barrage', 'slam'],
    phases: {
      2: { title: 'DUNE STALKER', subtitle: 'Scorpionus accelerates and marks the arena with blast zones.', accent: '#f59e0b', signature: 'Burrowing charge', vulnerabilitySeconds: 1.7 },
      3: { title: 'SUNFIRE TEMPEST', subtitle: 'A radial solar blast opens a counterattack window.', accent: '#fbbf24', signature: 'Solar nova', vulnerabilitySeconds: 2.1 },
    },
  },
  frozen: {
    worldId: 'frozen',
    bossTitle: 'FROST MONARCH',
    patterns: ['beam', 'barrage', 'slam', 'charge'],
    phases: {
      2: { title: 'CRYO LOCKDOWN', subtitle: 'The Monarch shifts to ranged frost pressure.', accent: '#67e8f9', signature: 'Cryo beam', vulnerabilitySeconds: 1.6 },
      3: { title: 'WHITEOUT', subtitle: 'A shattered ice burst creates a brief opening.', accent: '#bae6fd', signature: 'Glacial nova', vulnerabilitySeconds: 2.0 },
    },
  },
  fortress: {
    worldId: 'fortress',
    bossTitle: 'WARDEN DREADNOUGHT',
    patterns: ['slam', 'nova', 'charge', 'barrage'],
    phases: {
      2: { title: 'SIEGE PROTOCOL', subtitle: 'The Warden begins chaining heavy arena attacks.', accent: '#f97316', signature: 'Siege slam', vulnerabilitySeconds: 1.6 },
      3: { title: 'BREACH MODE', subtitle: 'The Dreadnought overcommits to a final nova.', accent: '#ef4444', signature: 'Breach nova', vulnerabilitySeconds: 2.1 },
    },
  },
  galactic: {
    worldId: 'galactic',
    bossTitle: 'ARMADA TITAN',
    patterns: ['barrage', 'beam', 'charge', 'nova'],
    phases: {
      2: { title: 'ORBITAL BARRAGE', subtitle: 'The Titan locks on with overlapping projectile volleys.', accent: '#22d3ee', signature: 'Orbital barrage', vulnerabilitySeconds: 1.7 },
      3: { title: 'SUPERNOVA CORE', subtitle: 'The exposed reactor core destabilizes after its nova.', accent: '#a5f3fc', signature: 'Reactor nova', vulnerabilitySeconds: 2.2 },
    },
  },
  final: {
    worldId: 'final',
    bossTitle: 'SHADOW EMPEROR ZYREX',
    patterns: ['charge', 'nova', 'beam', 'barrage', 'slam'],
    phases: {
      2: { title: 'RIFT ASCENDANT', subtitle: 'Zyrex bends the arena and unleashes a faster pattern cycle.', accent: '#c084fc', signature: 'Rift charge', vulnerabilitySeconds: 1.9 },
      3: { title: 'EMPEROR ETERNAL', subtitle: 'The rift collapses into a final, punishable burst.', accent: '#facc15', signature: 'Event-horizon nova', vulnerabilitySeconds: 2.4 },
    },
  },
};


export interface BossHazardLayout {
  anchor: 'player' | 'boss';
  offsetX: number;
  offsetZ: number;
  radius: number;
  delaySeconds: number;
  damageMultiplier: number;
}

/** World-specific signature hazard formations used by the boss nova/arena-control attacks. */
export function getBossHazardLayout(worldId: WorldId, phase: number): BossHazardLayout[] {
  const latePhase = phase >= 3;
  const radiusScale = latePhase ? 1.12 : 1;
  const layouts: Record<WorldId, BossHazardLayout[]> = {
    earth: [
      { anchor: 'player', offsetX: -5, offsetZ: 2, radius: 3.1, delaySeconds: 1.15, damageMultiplier: 0.72 },
      { anchor: 'player', offsetX: 0, offsetZ: 4.5, radius: 3.5, delaySeconds: 1.05, damageMultiplier: 0.85 },
      { anchor: 'player', offsetX: 5, offsetZ: 2, radius: 3.1, delaySeconds: 1.15, damageMultiplier: 0.72 },
    ],
    desert: [
      { anchor: 'player', offsetX: -5, offsetZ: 3, radius: 2.8, delaySeconds: 1.0, damageMultiplier: 0.7 },
      { anchor: 'player', offsetX: -2.5, offsetZ: -1, radius: 3.0, delaySeconds: 1.2, damageMultiplier: 0.72 },
      { anchor: 'player', offsetX: 0, offsetZ: 4.8, radius: 3.4, delaySeconds: 0.95, damageMultiplier: 0.9 },
      { anchor: 'player', offsetX: 2.5, offsetZ: -1, radius: 3.0, delaySeconds: 1.2, damageMultiplier: 0.72 },
      { anchor: 'player', offsetX: 5, offsetZ: 3, radius: 2.8, delaySeconds: 1.0, damageMultiplier: 0.7 },
    ],
    frozen: [
      { anchor: 'boss', offsetX: 0, offsetZ: 0, radius: 3.2, delaySeconds: 1.3, damageMultiplier: 0.82 },
      { anchor: 'boss', offsetX: -4.5, offsetZ: 0, radius: 2.7, delaySeconds: 1.0, damageMultiplier: 0.68 },
      { anchor: 'boss', offsetX: 4.5, offsetZ: 0, radius: 2.7, delaySeconds: 1.0, damageMultiplier: 0.68 },
      { anchor: 'boss', offsetX: 0, offsetZ: -4.5, radius: 2.7, delaySeconds: 1.15, damageMultiplier: 0.68 },
    ],
    fortress: [
      { anchor: 'player', offsetX: -4.5, offsetZ: 0, radius: 3.2, delaySeconds: 0.95, damageMultiplier: 0.78 },
      { anchor: 'player', offsetX: 4.5, offsetZ: 0, radius: 3.2, delaySeconds: 0.95, damageMultiplier: 0.78 },
      { anchor: 'player', offsetX: 0, offsetZ: -4.5, radius: 3.2, delaySeconds: 1.1, damageMultiplier: 0.78 },
      { anchor: 'player', offsetX: 0, offsetZ: 4.5, radius: 3.2, delaySeconds: 1.1, damageMultiplier: 0.78 },
    ],
    galactic: [
      { anchor: 'player', offsetX: -5, offsetZ: 0, radius: 2.6, delaySeconds: 1.0, damageMultiplier: 0.68 },
      { anchor: 'player', offsetX: 5, offsetZ: 0, radius: 2.6, delaySeconds: 1.0, damageMultiplier: 0.68 },
      { anchor: 'player', offsetX: 0, offsetZ: -5, radius: 2.6, delaySeconds: 1.0, damageMultiplier: 0.68 },
      { anchor: 'player', offsetX: 0, offsetZ: 5, radius: 2.6, delaySeconds: 1.0, damageMultiplier: 0.68 },
      { anchor: 'boss', offsetX: 0, offsetZ: 0, radius: 3.4, delaySeconds: 1.35, damageMultiplier: 0.88 },
    ],
    final: [
      { anchor: 'player', offsetX: -5.5, offsetZ: 0, radius: 3.0, delaySeconds: 0.9, damageMultiplier: 0.78 },
      { anchor: 'player', offsetX: 5.5, offsetZ: 0, radius: 3.0, delaySeconds: 0.9, damageMultiplier: 0.78 },
      { anchor: 'player', offsetX: 0, offsetZ: -5.5, radius: 3.0, delaySeconds: 0.9, damageMultiplier: 0.78 },
      { anchor: 'player', offsetX: 0, offsetZ: 5.5, radius: 3.0, delaySeconds: 0.9, damageMultiplier: 0.78 },
      { anchor: 'boss', offsetX: 0, offsetZ: 0, radius: 4.0, delaySeconds: 1.45, damageMultiplier: 0.95 },
    ],
  };
  return layouts[worldId].map((hazard) => ({
    ...hazard,
    radius: hazard.radius * radiusScale,
    damageMultiplier: hazard.damageMultiplier * (latePhase ? 1.08 : 1),
  }));
}

export function getBossPhaseProfile(worldId: WorldId, phase: number): BossPhaseProfile {
  const profile = BOSS_ENCOUNTER_PROFILES[worldId];
  return profile.phases[phase === 3 ? 3 : 2];
}

export function getWorldBossPattern(worldId: WorldId, current: BossPattern, phase: number): BossPattern {
  const sequence = BOSS_ENCOUNTER_PROFILES[worldId].patterns;
  const activeSequence = phase >= 3 ? [...sequence].reverse() : sequence;
  const index = activeSequence.indexOf(current);
  return activeSequence[(index + 1) % activeSequence.length];
}
