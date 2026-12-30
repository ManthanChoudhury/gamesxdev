import type { RangerAnimState } from './RangerMesh';

export interface ClipSpec {
  loop: boolean;
  priority: number;
  fadeIn: number;
  defaultSpeed: number;
}

export const CLIP_NAMES = [
  'Idle',
  'Walk',
  'Run',
  'Sprint',
  'Jump',
  'Fall',
  'Landing',
  'Dodge',
  'LightAttack1',
  'LightAttack2',
  'LightAttack3',
  'HeavyAttack',
  'SpecialAttack',
  'UltimateAttack',
  'HitReaction',
  'Knockback',
  'Victory',
  'Defeat',
  'Transformation',
  'SwordFinisher',
] as const;

export type RangerClipName = (typeof CLIP_NAMES)[number];

export const CLIP_SPECS: Record<RangerClipName, ClipSpec> = {
  Idle: { loop: true, priority: 0, fadeIn: 0.2, defaultSpeed: 1.0 },
  Walk: { loop: true, priority: 10, fadeIn: 0.16, defaultSpeed: 1.0 },
  Run: { loop: true, priority: 12, fadeIn: 0.14, defaultSpeed: 1.08 },
  Sprint: { loop: true, priority: 14, fadeIn: 0.12, defaultSpeed: 1.18 },
  Jump: { loop: false, priority: 20, fadeIn: 0.1, defaultSpeed: 1.05 },
  Fall: { loop: true, priority: 22, fadeIn: 0.14, defaultSpeed: 1.0 },
  Landing: { loop: false, priority: 28, fadeIn: 0.08, defaultSpeed: 1.35 },
  LightAttack1: { loop: false, priority: 45, fadeIn: 0.07, defaultSpeed: 1.32 },
  LightAttack2: { loop: false, priority: 46, fadeIn: 0.07, defaultSpeed: 1.35 },
  LightAttack3: { loop: false, priority: 48, fadeIn: 0.07, defaultSpeed: 1.28 },
  HeavyAttack: { loop: false, priority: 50, fadeIn: 0.08, defaultSpeed: 1.18 },
  Dodge: { loop: false, priority: 55, fadeIn: 0.06, defaultSpeed: 1.45 },
  HitReaction: { loop: false, priority: 60, fadeIn: 0.06, defaultSpeed: 1.2 },
  Knockback: { loop: false, priority: 65, fadeIn: 0.06, defaultSpeed: 1.15 },
  SpecialAttack: { loop: false, priority: 70, fadeIn: 0.08, defaultSpeed: 1.15 },
  UltimateAttack: { loop: false, priority: 80, fadeIn: 0.08, defaultSpeed: 1.08 },
  SwordFinisher: { loop: false, priority: 82, fadeIn: 0.07, defaultSpeed: 1.12 },
  Transformation: { loop: false, priority: 90, fadeIn: 0.1, defaultSpeed: 1.05 },
  Victory: { loop: true, priority: 100, fadeIn: 0.22, defaultSpeed: 0.92 },
  Defeat: { loop: false, priority: 100, fadeIn: 0.18, defaultSpeed: 1.0 },
};

export interface ClipSelection {
  clip: RangerClipName;
  speed: number;
  swordActive: boolean;
}

/**
 * Pure priority-based animation state selector shared by RedRangerGlbRig and unit tests.
 */
export function selectDesiredClip(state: RangerAnimState, landingTimer: number): ClipSelection {
  if (state.victory) {
    return { clip: 'Victory', speed: 0.92, swordActive: false };
  }
  if (state.defeat) {
    return { clip: 'Defeat', speed: 1.0, swordActive: false };
  }
  if (state.morphTimer > 0) {
    return { clip: 'Transformation', speed: 1.05, swordActive: false };
  }
  if ((state.finisherTimer ?? 0) > 0) {
    return { clip: 'SwordFinisher', speed: 1.12, swordActive: true };
  }
  if ((state.ultimateTimer ?? 0) > 0) {
    return { clip: 'UltimateAttack', speed: 1.08, swordActive: true };
  }
  if ((state.specialTimer ?? 0) > 0) {
    return { clip: 'SpecialAttack', speed: 1.15, swordActive: true };
  }
  if ((state.knockbackTimer ?? 0) > 0) {
    return { clip: 'Knockback', speed: 1.15, swordActive: false };
  }
  if (state.hurtTimer > 0) {
    return { clip: 'HitReaction', speed: 1.2, swordActive: false };
  }
  if (state.dashing) {
    return { clip: 'Dodge', speed: 1.45, swordActive: false };
  }
  if (state.attackTimer > 0) {
    const atkDur = Math.max(0.1, state.attackDuration);
    const atkProgress = 1 - state.attackTimer / atkDur;
    const swordActive = atkProgress >= 0.12 && atkProgress <= 0.82;
    if (state.heavy) {
      return { clip: 'HeavyAttack', speed: 1.18, swordActive };
    }
    if (state.comboStep === 1) {
      return { clip: 'LightAttack2', speed: 1.35, swordActive };
    }
    if (state.comboStep === 2) {
      return { clip: 'LightAttack3', speed: 1.28, swordActive };
    }
    return { clip: 'LightAttack1', speed: 1.32, swordActive };
  }
  if (!state.grounded) {
    if ((state.verticalVel ?? 0) < -1.0) {
      return { clip: 'Fall', speed: 1.0, swordActive: false };
    }
    return { clip: 'Jump', speed: 1.05, swordActive: false };
  }
  if (landingTimer > 0 && state.moveSpeed < 0.25) {
    return { clip: 'Landing', speed: 1.35, swordActive: false };
  }
  if (state.moveSpeed > 0.08) {
    if (state.sprinting && state.moveSpeed > 0.65) {
      return {
        clip: 'Sprint',
        speed: Math.max(0.9, Math.min(1.42, 0.72 + state.moveSpeed * 0.44)),
        swordActive: false,
      };
    }
    if (state.moveSpeed > 0.48) {
      return {
        clip: 'Run',
        speed: Math.max(0.8, Math.min(1.32, 0.65 + state.moveSpeed * 0.56)),
        swordActive: false,
      };
    }
    return {
      clip: 'Walk',
      speed: Math.max(0.65, Math.min(1.25, 0.58 + state.moveSpeed * 1.15)),
      swordActive: false,
    };
  }
  return { clip: 'Idle', speed: 1.0, swordActive: false };
}

/**
 * Determines whether `desiredClip` is allowed to interrupt the currently playing clip.
 * Dodge may cancel attack recovery/hitstun, while Victory/Defeat/Transformation/Finisher remain protected.
 */
export function canTransitionClip(
  currentClip: string,
  currentLoops: boolean,
  currentTime: number,
  currentDuration: number,
  desiredClip: RangerClipName
): boolean {
  if (desiredClip === currentClip) return true;
  const currentSpec = CLIP_SPECS[currentClip as RangerClipName];
  const desiredSpec = CLIP_SPECS[desiredClip];
  if (!currentSpec) return true;

  const isOneShotActive = !currentLoops && currentTime < currentDuration;
  if (!isOneShotActive) return true;

  if (desiredSpec.priority >= currentSpec.priority) return true;

  // Responsive dodge-cancel allowed out of standard attacks/locomotion, NOT out of Transformation/Finisher/Defeat
  if (desiredClip === 'Dodge' && currentSpec.priority <= CLIP_SPECS.SpecialAttack.priority) {
    return true;
  }
  return false;
}

/**
 * Converts a Babylon.js AnimationGroup frame range into exact real-time seconds at the given playback speed.
 * Babylon's glTF loader defaults to 60 FPS (not 30 FPS).
 */
export function computeClipDurationSeconds(
  fromFrame: number,
  toFrame: number,
  frameRate: number,
  speed: number
): number {
  const safeFps = Number.isFinite(frameRate) && frameRate > 0 ? frameRate : 60;
  const rawSeconds = Math.max(0.01, (toFrame - fromFrame) / safeFps);
  return rawSeconds / Math.max(0.1, speed);
}
