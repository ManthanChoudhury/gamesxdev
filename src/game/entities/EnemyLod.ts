export type EnemyLodTier = 'high' | 'medium' | 'low';

export interface EnemyLodThresholds {
  highToMedium: number;
  mediumToLow: number;
  hysteresis: number;
}

export const DEFAULT_ENEMY_LOD_THRESHOLDS: EnemyLodThresholds = {
  highToMedium: 22,
  mediumToLow: 36,
  hysteresis: 3.5,
};

/**
 * Hysteresis-stabilized enemy LOD tier selector.
 * - Bosses and dying enemies always stay at `high` so dramatic combat and death animations never throttle.
 * - Hysteresis prevents visible popping when an enemy strafes across a distance threshold.
 */
export function computeEnemyLodTier(
  distanceToCamera: number,
  currentTier: EnemyLodTier,
  isBossTier: boolean,
  isDying: boolean,
  thresholds: EnemyLodThresholds = DEFAULT_ENEMY_LOD_THRESHOLDS
): EnemyLodTier {
  if (isBossTier || isDying) return 'high';
  const h = thresholds.hysteresis;

  if (currentTier === 'high') {
    if (distanceToCamera > thresholds.mediumToLow + h) return 'low';
    if (distanceToCamera > thresholds.highToMedium + h) return 'medium';
    return 'high';
  }
  if (currentTier === 'medium') {
    if (distanceToCamera < thresholds.highToMedium - h) return 'high';
    if (distanceToCamera > thresholds.mediumToLow + h) return 'low';
    return 'medium';
  }
  // currentTier === 'low'
  if (distanceToCamera < thresholds.highToMedium - h) return 'high';
  if (distanceToCamera < thresholds.mediumToLow - h) return 'medium';
  return 'low';
}

/** Minimum seconds between GLB animation/blend updates for each LOD tier (0 = every frame). */
export function getEnemyAnimUpdateInterval(tier: EnemyLodTier): number {
  if (tier === 'high') return 0;
  if (tier === 'medium') return 1 / 30;
  return 1 / 12;
}

/** Decorative mesh visibility rule per LOD tier (never hides weapons, collision root, or boss meshes). */
export function shouldRenderEnemyOutlines(tier: EnemyLodTier, quality: 'high' | 'balanced' | 'performance'): boolean {
  if (quality === 'performance') return false;
  if (tier === 'low') return false;
  return true;
}
