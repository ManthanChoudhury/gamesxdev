import type { MissionRank, MissionRunMetrics } from './MissionProgression';

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  morphCores: number;
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  { id: 'first-victory', title: 'First Victory', description: 'Complete your first mission.', morphCores: 50 },
  { id: 'boss-slayer', title: 'Boss Slayer', description: 'Defeat a campaign boss.', morphCores: 100 },
  { id: 'perfect-run', title: 'Untouchable', description: 'Finish a mission without taking damage.', morphCores: 100 },
  { id: 'combo-20', title: 'Combo Specialist', description: 'Reach a 20-hit combo.', morphCores: 75 },
  { id: 's-rank', title: 'Elite Execution', description: 'Earn an S rank.', morphCores: 125 },
  { id: 'campaign-10', title: 'Veteran Vanguard', description: 'Complete ten different missions.', morphCores: 150 },
  { id: 'campaign-30', title: 'Rise of the Zords', description: 'Complete all 30 campaign missions.', morphCores: 500 },
  { id: 'nightmare-clear', title: 'No Fear', description: 'Complete a mission on Nightmare difficulty.', morphCores: 125 },
];

export interface AchievementContext {
  level: number;
  isBossLevel: boolean;
  difficulty: string;
  rank: MissionRank;
  metrics: MissionRunMetrics;
  completedMissionCount: number;
}

export function getNewAchievements(
  context: AchievementContext,
  alreadyUnlocked: string[]
): AchievementDefinition[] {
  const unlocked = new Set(alreadyUnlocked);
  const conditions: Record<string, boolean> = {
    'first-victory': context.completedMissionCount >= 1,
    'boss-slayer': context.isBossLevel,
    'perfect-run': context.metrics.damageTaken <= 0,
    'combo-20': context.metrics.maxCombo >= 20,
    's-rank': context.rank === 'S',
    'campaign-10': context.completedMissionCount >= 10,
    'campaign-30': context.completedMissionCount >= 30,
    'nightmare-clear': context.difficulty === 'nightmare',
  };
  return ACHIEVEMENTS.filter((achievement) => conditions[achievement.id] && !unlocked.has(achievement.id));
}

export function getAchievementById(id: string): AchievementDefinition | undefined {
  return ACHIEVEMENTS.find((achievement) => achievement.id === id);
}
