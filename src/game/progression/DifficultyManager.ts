export type DifficultyId = 'easy' | 'normal' | 'hard' | 'nightmare';

export interface DifficultyTuning {
  id: DifficultyId;
  label: string;
  description: string;
  enemyHealthMultiplier: number;
  enemyDamageMultiplier: number;
  enemySpeedMultiplier: number;
  enemyWindupMultiplier: number;
  incomingDamageMultiplier: number;
  rewardMultiplier: number;
  maxConcurrentMelee: number;
}

export const DIFFICULTY_TUNING: Record<DifficultyId, DifficultyTuning> = {
  easy: {
    id: 'easy',
    label: 'EASY',
    description: 'Forgiving attack windows and reduced incoming damage.',
    enemyHealthMultiplier: 0.82,
    enemyDamageMultiplier: 0.72,
    enemySpeedMultiplier: 0.92,
    enemyWindupMultiplier: 1.18,
    incomingDamageMultiplier: 0.72,
    rewardMultiplier: 0.85,
    maxConcurrentMelee: 1,
  },
  normal: {
    id: 'normal',
    label: 'NORMAL',
    description: 'The intended balance for the campaign.',
    enemyHealthMultiplier: 1,
    enemyDamageMultiplier: 1,
    enemySpeedMultiplier: 1,
    enemyWindupMultiplier: 1,
    incomingDamageMultiplier: 1,
    rewardMultiplier: 1,
    maxConcurrentMelee: 2,
  },
  hard: {
    id: 'hard',
    label: 'HARD',
    description: 'More aggressive enemies and tighter recovery windows.',
    enemyHealthMultiplier: 1.12,
    enemyDamageMultiplier: 1.2,
    enemySpeedMultiplier: 1.08,
    enemyWindupMultiplier: 0.9,
    incomingDamageMultiplier: 1.2,
    rewardMultiplier: 1.2,
    maxConcurrentMelee: 2,
  },
  nightmare: {
    id: 'nightmare',
    label: 'NIGHTMARE',
    description: 'Relentless pressure, stronger enemies and higher rewards.',
    enemyHealthMultiplier: 1.25,
    enemyDamageMultiplier: 1.42,
    enemySpeedMultiplier: 1.16,
    enemyWindupMultiplier: 0.82,
    incomingDamageMultiplier: 1.42,
    rewardMultiplier: 1.5,
    maxConcurrentMelee: 3,
  },
};

export function sanitizeDifficulty(value: unknown): DifficultyId {
  return value === 'easy' || value === 'normal' || value === 'hard' || value === 'nightmare'
    ? value
    : 'normal';
}

export function getDifficultyTuning(value: unknown): DifficultyTuning {
  return DIFFICULTY_TUNING[sanitizeDifficulty(value)];
}
