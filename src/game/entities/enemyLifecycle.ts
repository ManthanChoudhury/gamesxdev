export type EnemyLifecycleState = 'alive' | 'defeated' | 'dying' | 'disposed';

export const DEFAULT_GLB_DEATH_TIMEOUT_SEC = 1.6;
export const DEFAULT_PROCEDURAL_DEATH_SEC = 0.55;

export interface DeathRigAdapter {
  playDeath: (onComplete?: () => void, fallbackTimeoutSec?: number) => {
    started: boolean;
    durationSec: number;
    usedClip: boolean;
  };
  update: (dt: number) => void;
  dispose?: () => void;
}

export interface DefeatableEnemy {
  id: number;
  lifecycleState: EnemyLifecycleState;
  hp: number;
  deathTimer: number;
  deathDuration: number;
  deathAnimationFinished: boolean;
  staggerTimer: number;
  windupTimer: number;
  attackMotionTimer: number;
  shotTimer: number;
  phaseTransitionTimer: number;
  hurtTimer: number;
  telegraphRing?: { setEnabled: (enabled: boolean) => void };
  auraMesh?: { setEnabled: (enabled: boolean) => void };
  glbRig?: DeathRigAdapter;
  body?: { rotation: { x: number }; position: { y: number } };
  root?: { scaling: { setAll: (v: number) => void }; position: { y: number } };
  scale?: number;
  hoverHeight?: number;
}

export interface DefeatTransitionResult {
  transitioned: boolean;
  durationSec: number;
  usedGlbDeath: boolean;
}

export function isEnemyAlive(enemy: Pick<DefeatableEnemy, 'lifecycleState'>): boolean {
  return enemy.lifecycleState === 'alive';
}

export function isEnemyDisposed(enemy: Pick<DefeatableEnemy, 'lifecycleState'>): boolean {
  return enemy.lifecycleState === 'disposed';
}

/**
 * Transitions an enemy from `alive` -> `defeated` -> `dying`.
 * Strictly idempotent: calling it again on a defeated/dying/disposed enemy is a safe no-op.
 */
export function transitionEnemyToDefeated(
  enemy: DefeatableEnemy,
  opts?: { glbFallbackTimeoutSec?: number; proceduralDurationSec?: number }
): DefeatTransitionResult {
  if (enemy.lifecycleState !== 'alive') {
    return { transitioned: false, durationSec: 0, usedGlbDeath: false };
  }

  enemy.lifecycleState = 'defeated';
  enemy.hp = 0;
  enemy.staggerTimer = 0;
  enemy.windupTimer = 0;
  enemy.attackMotionTimer = 0;
  enemy.shotTimer = 0;
  enemy.phaseTransitionTimer = 0;
  enemy.hurtTimer = 0;
  enemy.telegraphRing?.setEnabled(false);
  enemy.auraMesh?.setEnabled(false);

  const glbTimeout = opts?.glbFallbackTimeoutSec ?? DEFAULT_GLB_DEATH_TIMEOUT_SEC;
  const procDuration = opts?.proceduralDurationSec ?? DEFAULT_PROCEDURAL_DEATH_SEC;

  if (enemy.glbRig) {
    enemy.lifecycleState = 'dying';
    const result = enemy.glbRig.playDeath(() => {
      enemy.deathAnimationFinished = true;
    }, glbTimeout);
    const durationSec = Math.max(0.15, Math.min(glbTimeout, result.durationSec || glbTimeout));
    enemy.deathDuration = durationSec;
    enemy.deathTimer = durationSec;
    return { transitioned: true, durationSec, usedGlbDeath: result.usedClip };
  }

  enemy.lifecycleState = 'dying';
  enemy.deathDuration = procDuration;
  enemy.deathTimer = procDuration;
  return { transitioned: true, durationSec: procDuration, usedGlbDeath: false };
}

/**
 * Advances a dying enemy's death animation (GLB or procedural tilt/sink fallback).
 * Returns `true` when the enemy is ready for final disposal.
 */
export function updateDyingEnemyState(enemy: DefeatableEnemy, dt: number): boolean {
  if (enemy.lifecycleState === 'disposed') return true;
  if (enemy.lifecycleState !== 'dying' && enemy.lifecycleState !== 'defeated') return false;

  enemy.deathTimer = Math.max(0, enemy.deathTimer - Math.max(0, dt));

  if (enemy.glbRig) {
    enemy.glbRig.update(dt);
  } else if (enemy.deathDuration > 0) {
    const progress = Math.min(1, 1 - enemy.deathTimer / enemy.deathDuration);
    if (enemy.body) {
      enemy.body.rotation.x = progress * 1.45;
      enemy.body.position.y = Math.max(0.25, 1.6 - progress * 1.1);
    }
    if (enemy.root && typeof enemy.scale === 'number') {
      const shrink = Math.max(0.15, 1 - progress * 0.45);
      enemy.root.scaling.setAll(enemy.scale * shrink);
      if (typeof enemy.hoverHeight === 'number' && enemy.hoverHeight > 0) {
        enemy.root.position.y = Math.max(0, enemy.hoverHeight * (1 - progress));
      }
    }
  }

  if (enemy.deathAnimationFinished || enemy.deathTimer <= 0) {
    enemy.deathAnimationFinished = true;
    return true;
  }
  return false;
}
