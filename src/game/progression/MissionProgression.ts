import type { DifficultyId } from './DifficultyManager';
import type { LevelSpec } from '../types';

export type MissionRank = 'S' | 'A' | 'B' | 'C';
export type MissionChallengeId =
  | 'no-damage'
  | 'speed-run'
  | 'combo-master'
  | 'no-ultimate'
  | 'beacon-keeper'
  | 'boss-breaker';

export interface MissionRunMetrics {
  elapsedSeconds: number;
  damageTaken: number;
  maxHp: number;
  score: number;
  maxCombo: number;
  enemiesDefeated: number;
  bossDefeated: boolean;
  beaconsActivated: number;
  beaconsTotal: number;
  ultimateUses: number;
}

export interface MissionChallenge {
  id: MissionChallengeId;
  title: string;
  description: string;
  morphCores: number;
}

export interface MissionChallengeResult extends MissionChallenge {
  completed: boolean;
}

export interface MissionEvaluation {
  rank: MissionRank;
  stars: number;
  challengeResults: MissionChallengeResult[];
  bonusMorphCores: number;
}

export const MISSION_CHALLENGES: Record<MissionChallengeId, MissionChallenge> = {
  'no-damage': {
    id: 'no-damage',
    title: 'Untouchable',
    description: 'Complete the mission without taking damage.',
    morphCores: 80,
  },
  'speed-run': {
    id: 'speed-run',
    title: 'Lightning Assault',
    description: 'Finish within the mission time target.',
    morphCores: 60,
  },
  'combo-master': {
    id: 'combo-master',
    title: 'Combo Master',
    description: 'Reach a 20-hit combo during the mission.',
    morphCores: 55,
  },
  'no-ultimate': {
    id: 'no-ultimate',
    title: 'Controlled Power',
    description: 'Complete the mission without using the ultimate attack.',
    morphCores: 70,
  },
  'beacon-keeper': {
    id: 'beacon-keeper',
    title: 'Signal Restored',
    description: 'Activate every energy beacon in the mission.',
    morphCores: 65,
  },
  'boss-breaker': {
    id: 'boss-breaker',
    title: 'Colossus Breaker',
    description: 'Defeat the mission boss.',
    morphCores: 100,
  },
};

export function getMissionChallenges(
  level: number,
  options: { isBossLevel?: boolean; hasBeacons?: boolean } = {}
): MissionChallenge[] {
  const ids: MissionChallengeId[] = ['no-damage', 'speed-run', 'combo-master'];
  if (options.isBossLevel) {
    ids.splice(1, 1, 'boss-breaker', 'no-ultimate');
  } else if (options.hasBeacons) {
    ids.splice(1, 1, 'beacon-keeper', 'speed-run');
  }
  // Later campaign missions ask for a stronger execution standard.
  if (level >= 16 && !options.isBossLevel) ids.push('no-ultimate');
  return [...new Set(ids)].map((id) => MISSION_CHALLENGES[id]);
}

export function hasMandatoryBeaconObjective(
  level: Pick<LevelSpec, 'focusTag' | 'objective' | 'isBossLevel'>
): boolean {
  if (level.isBossLevel) return false;
  return /beacon|relay/i.test(`${level.focusTag} ${level.objective}`);
}

export function getMissionTimeTarget(level: number): number {
  const safeLevel = Math.max(1, Math.min(30, Math.floor(Number.isFinite(level) ? level : 1)));
  return Math.round(150 + safeLevel * 13);
}

export function evaluateMissionChallenges(
  metrics: MissionRunMetrics,
  challenges: MissionChallenge[],
  level = 1
): MissionChallengeResult[] {
  return challenges.map((challenge) => {
    let completed = false;
    switch (challenge.id) {
      case 'no-damage':
        completed = metrics.damageTaken <= 0;
        break;
      case 'speed-run':
        completed = metrics.elapsedSeconds > 0 && metrics.elapsedSeconds <= getMissionTimeTarget(level);
        break;
      case 'combo-master':
        completed = metrics.maxCombo >= 20;
        break;
      case 'no-ultimate':
        completed = metrics.ultimateUses === 0;
        break;
      case 'beacon-keeper':
        completed = metrics.beaconsTotal > 0 && metrics.beaconsActivated >= metrics.beaconsTotal;
        break;
      case 'boss-breaker':
        completed = metrics.bossDefeated;
        break;
    }
    return { ...challenge, completed };
  });
}

export function getNewlyCompletedChallenges(
  results: MissionChallengeResult[],
  previouslyCompletedIds: string[]
): { challenges: MissionChallengeResult[]; bonusMorphCores: number } {
  const previous = new Set(previouslyCompletedIds);
  const challenges = results.filter((result) => result.completed && !previous.has(result.id));
  const bonusMorphCores = challenges.reduce((total, challenge) => total + challenge.morphCores, 0);
  return { challenges, bonusMorphCores };
}

export function calculateMissionRank(
  metrics: MissionRunMetrics,
  timeTargetSeconds: number
): MissionRank {
  const hpRatio = Math.max(0, Math.min(1, 1 - metrics.damageTaken / Math.max(1, metrics.maxHp)));
  const timeRatio = metrics.elapsedSeconds / Math.max(1, timeTargetSeconds);
  if (hpRatio >= 0.9 && timeRatio <= 0.85 && metrics.maxCombo >= 12) return 'S';
  if (hpRatio >= 0.72 && timeRatio <= 1.15) return 'A';
  if (hpRatio >= 0.35) return 'B';
  return 'C';
}

export function evaluateMission(
  level: number,
  metrics: MissionRunMetrics,
  options: { isBossLevel?: boolean; hasBeacons?: boolean } = {}
): MissionEvaluation {
  const challenges = getMissionChallenges(level, options);
  const challengeResults = evaluateMissionChallenges(metrics, challenges, level);
  const rank = calculateMissionRank(metrics, getMissionTimeTarget(level));
  const stars = rank === 'S' || rank === 'A' ? 3 : rank === 'B' ? 2 : 1;
  const bonusMorphCores = challengeResults
    .filter((challenge) => challenge.completed)
    .reduce((total, challenge) => total + challenge.morphCores, 0);
  return { rank, stars, challengeResults, bonusMorphCores };
}

export function getBossRewardId(level: number): string | null {
  return [5, 10, 15, 20, 25, 30].includes(level) ? `world-boss-${level}` : null;
}

export function getDifficultyRewardMultiplier(difficulty: DifficultyId): number {
  switch (difficulty) {
    case 'easy': return 0.85;
    case 'hard': return 1.2;
    case 'nightmare': return 1.5;
    default: return 1;
  }
}
