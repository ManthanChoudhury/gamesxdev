import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canTransitionClip,
  CLIP_NAMES,
  CLIP_SPECS,
  computeClipDurationSeconds,
  selectDesiredClip,
} from '../src/game/entities/animationState.ts';
import type { RangerAnimState } from '../src/game/entities/RangerMesh.ts';

function baseState(overrides: Partial<RangerAnimState> = {}): RangerAnimState {
  return {
    moveSpeed: 0,
    sprinting: false,
    dashing: false,
    grounded: true,
    verticalVel: 0,
    attackTimer: 0,
    attackDuration: 0.4,
    comboStep: 0,
    heavy: false,
    specialTimer: 0,
    ultimateTimer: 0,
    finisherTimer: 0,
    knockbackTimer: 0,
    morphTimer: 0,
    morphDuration: 0.9,
    hurtTimer: 0,
    victory: false,
    defeat: false,
    time: 0,
    dt: 0.016,
    ...overrides,
  };
}

describe('animationState', () => {
  it('defines specs for all 20 required animation clips', () => {
    assert.equal(CLIP_NAMES.length, 20);
    for (const name of CLIP_NAMES) {
      const spec = CLIP_SPECS[name];
      assert.ok(spec, `Missing spec for ${name}`);
      assert.ok(spec.fadeIn > 0 && spec.fadeIn <= 0.3);
      assert.ok(spec.defaultSpeed > 0);
    }
  });

  it('enforces exact priority ordering across states', () => {
    assert.ok(CLIP_SPECS.Victory.priority > CLIP_SPECS.Transformation.priority);
    assert.ok(CLIP_SPECS.Defeat.priority > CLIP_SPECS.Transformation.priority);
    assert.ok(CLIP_SPECS.Transformation.priority > CLIP_SPECS.SwordFinisher.priority);
    assert.ok(CLIP_SPECS.SwordFinisher.priority > CLIP_SPECS.UltimateAttack.priority);
    assert.ok(CLIP_SPECS.UltimateAttack.priority > CLIP_SPECS.SpecialAttack.priority);
    assert.ok(CLIP_SPECS.SpecialAttack.priority > CLIP_SPECS.Knockback.priority);
    assert.ok(CLIP_SPECS.Knockback.priority > CLIP_SPECS.HitReaction.priority);
    assert.ok(CLIP_SPECS.HitReaction.priority > CLIP_SPECS.Dodge.priority);
    assert.ok(CLIP_SPECS.Dodge.priority > CLIP_SPECS.HeavyAttack.priority);
    assert.ok(CLIP_SPECS.HeavyAttack.priority > CLIP_SPECS.LightAttack3.priority);
    assert.ok(CLIP_SPECS.LightAttack3.priority > CLIP_SPECS.LightAttack2.priority);
    assert.ok(CLIP_SPECS.LightAttack2.priority > CLIP_SPECS.LightAttack1.priority);
    assert.ok(CLIP_SPECS.LightAttack1.priority > CLIP_SPECS.Landing.priority);
    assert.ok(CLIP_SPECS.Landing.priority > CLIP_SPECS.Fall.priority);
    assert.ok(CLIP_SPECS.Fall.priority > CLIP_SPECS.Jump.priority);
    assert.ok(CLIP_SPECS.Jump.priority > CLIP_SPECS.Sprint.priority);
    assert.ok(CLIP_SPECS.Sprint.priority > CLIP_SPECS.Run.priority);
    assert.ok(CLIP_SPECS.Run.priority > CLIP_SPECS.Walk.priority);
    assert.ok(CLIP_SPECS.Walk.priority > CLIP_SPECS.Idle.priority);
  });

  it('selects locomotion clips and scales speed to prevent foot sliding', () => {
    assert.equal(selectDesiredClip(baseState({ moveSpeed: 0 }), 0).clip, 'Idle');
    const walk = selectDesiredClip(baseState({ moveSpeed: 0.3 }), 0);
    const run = selectDesiredClip(baseState({ moveSpeed: 0.72 }), 0);
    const sprint = selectDesiredClip(baseState({ moveSpeed: 1.25, sprinting: true }), 0);
    assert.equal(walk.clip, 'Walk');
    assert.equal(run.clip, 'Run');
    assert.equal(sprint.clip, 'Sprint');
    assert.ok(sprint.speed > run.speed);
    assert.ok(run.speed > walk.speed);
  });

  it('selects Jump, Fall, and Landing states accurately', () => {
    assert.equal(selectDesiredClip(baseState({ grounded: false, verticalVel: 5.2 }), 0).clip, 'Jump');
    assert.equal(selectDesiredClip(baseState({ grounded: false, verticalVel: -3.5 }), 0).clip, 'Fall');
    assert.equal(selectDesiredClip(baseState({ grounded: true, moveSpeed: 0.05 }), 0.2).clip, 'Landing');
    assert.equal(selectDesiredClip(baseState({ grounded: true, moveSpeed: 0.7 }), 0.2).clip, 'Run');
  });

  it('selects combo steps, heavy attack, and gates sword trail strictly to active swing frames', () => {
    const l1 = selectDesiredClip(baseState({ attackTimer: 0.2, attackDuration: 0.4, comboStep: 0 }), 0);
    const l2 = selectDesiredClip(baseState({ attackTimer: 0.2, attackDuration: 0.4, comboStep: 1 }), 0);
    const l3 = selectDesiredClip(baseState({ attackTimer: 0.2, attackDuration: 0.4, comboStep: 2 }), 0);
    const hvy = selectDesiredClip(baseState({ attackTimer: 0.3, attackDuration: 0.54, heavy: true }), 0);
    assert.equal(l1.clip, 'LightAttack1');
    assert.equal(l2.clip, 'LightAttack2');
    assert.equal(l3.clip, 'LightAttack3');
    assert.equal(hvy.clip, 'HeavyAttack');
    assert.equal(l1.swordActive, true);

    const windup = selectDesiredClip(baseState({ attackTimer: 0.39, attackDuration: 0.4, comboStep: 0 }), 0);
    const lateRecovery = selectDesiredClip(baseState({ attackTimer: 0.02, attackDuration: 0.4, comboStep: 0 }), 0);
    assert.equal(windup.swordActive, false);
    assert.equal(lateRecovery.swordActive, false);
  });

  it('gives Victory, Defeat, Transformation, Finisher, Ultimate, Special, and Knockback proper precedence', () => {
    assert.equal(selectDesiredClip(baseState({ victory: true, morphTimer: 0.5 }), 0).clip, 'Victory');
    assert.equal(selectDesiredClip(baseState({ defeat: true, finisherTimer: 0.5 }), 0).clip, 'Defeat');
    assert.equal(selectDesiredClip(baseState({ morphTimer: 0.5, finisherTimer: 0.5 }), 0).clip, 'Transformation');
    assert.equal(selectDesiredClip(baseState({ finisherTimer: 0.4, ultimateTimer: 0.4 }), 0).clip, 'SwordFinisher');
    assert.equal(selectDesiredClip(baseState({ ultimateTimer: 0.4, specialTimer: 0.4 }), 0).clip, 'UltimateAttack');
    assert.equal(selectDesiredClip(baseState({ specialTimer: 0.4, knockbackTimer: 0.3 }), 0).clip, 'SpecialAttack');
    assert.equal(selectDesiredClip(baseState({ knockbackTimer: 0.3, hurtTimer: 0.2 }), 0).clip, 'Knockback');
  });

  it('prevents locomotion from interrupting active one-shots while permitting Dodge-cancel on attacks only', () => {
    assert.equal(canTransitionClip('LightAttack1', false, 0.2, 0.6, 'Run'), false);
    assert.equal(canTransitionClip('LightAttack1', false, 0.2, 0.6, 'Idle'), false);
    assert.equal(canTransitionClip('LightAttack1', false, 0.2, 0.6, 'Dodge'), true);
    assert.equal(canTransitionClip('LightAttack1', false, 0.65, 0.6, 'Run'), true);
    assert.equal(canTransitionClip('Transformation', false, 0.2, 1.0, 'Dodge'), false);
    assert.equal(canTransitionClip('SwordFinisher', false, 0.2, 1.0, 'Dodge'), false);
    assert.equal(canTransitionClip('Defeat', false, 0.2, 1.0, 'Dodge'), false);
    assert.equal(canTransitionClip('LightAttack1', false, 0.2, 0.6, 'Transformation'), true);
  });

  it('computes exact clip duration using framePerSecond (60 FPS glTF default)', () => {
    assert.ok(Math.abs(computeClipDurationSeconds(0, 90, 60, 1.0) - 1.5) < 0.0001);
    assert.ok(Math.abs(computeClipDurationSeconds(0, 40, 60, 1.32) - 40 / 60 / 1.32) < 0.0001);
    assert.ok(Math.abs(computeClipDurationSeconds(0, 30, 30, 1.0) - 1.0) < 0.0001);
    assert.equal(computeClipDurationSeconds(0, 60, 0, 1.0), 1.0);
  });
});
