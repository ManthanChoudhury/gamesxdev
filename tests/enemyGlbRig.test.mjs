import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { Animation } from '@babylonjs/core/Animations/animation.js';
import { AnimationGroup } from '@babylonjs/core/Animations/animationGroup.js';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Scene } from '@babylonjs/core/scene.js';
import '@babylonjs/loaders/glTF/index.js';
import { EnemyGLBRig } from '../src/game/entities/EnemyGLBRig.ts';

function makeAnimGroup(scene, name, durationSec = 0.5) {
  const target = new TransformNode(`t_${name}`, scene);
  const anim = new Animation(`a_${name}`, 'position.y', 60, Animation.ANIMATIONTYPE_FLOAT, Animation.ANIMATIONLOOPMODE_CYCLE);
  const endFrame = Math.max(6, Math.round(durationSec * 60));
  anim.setKeys([
    { frame: 0, value: 0 },
    { frame: endFrame, value: 1 },
  ]);
  const group = new AnimationGroup(name, scene);
  group.addTargetedAnimation(anim, target);
  return group;
}

function makeFullTestRig(scene) {
  const parent = new TransformNode('enemy_root', scene);
  const names = [
    'idle',
    'walk',
    'run',
    'attack',
    'shoot',
    'heavy_attack',
    'hit_reaction',
    'stagger',
    'block',
    'dodge',
    'death',
  ];
  const groups = names.map((n) => makeAnimGroup(scene, n, n === 'death' ? 0.6 : 0.4));
  return { parent, groups, rig: EnemyGLBRig.fromParts(parent, 'trooper', groups) };
}

describe('EnemyGLBRig animation state controller (NullEngine)', () => {
  it('starts idle, walk, and run with smooth cross-fading and no redundant restarts', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const { rig } = makeFullTestRig(scene);

    assert.equal(rig.getActiveState(), 'idle');
    assert.equal(rig.play('idle'), true);

    assert.equal(rig.play('walk', true), true);
    assert.equal(rig.getActiveState(), 'walk');
    const mid = rig.getDiagnostics();
    assert.equal(mid.isTransitioning, true);
    assert.ok(mid.blendWeight < 1);

    rig.update(0.25);
    assert.equal(rig.getDiagnostics().isTransitioning, false);
    assert.equal(rig.getDiagnostics().blendWeight, 1);

    assert.equal(rig.play('run', true), true);
    assert.equal(rig.getActiveState(), 'run');
    rig.update(0.3);
    assert.equal(rig.getActiveState(), 'run');

    rig.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('plays attack, shoot, and heavyAttack as one-shots returning to locomotion/idle', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const { rig } = makeFullTestRig(scene);

    rig.setLocomotionFallback('walk');
    assert.equal(rig.play('attack', false), true);
    assert.equal(rig.getActiveState(), 'attack');
    rig.update(0.6);
    assert.equal(rig.getActiveState(), 'walk');

    rig.setLocomotionFallback('idle');
    assert.equal(rig.play('shoot', false), true);
    assert.equal(rig.getActiveState(), 'shoot');
    rig.update(0.6);
    assert.equal(rig.getActiveState(), 'idle');

    assert.equal(rig.play('heavyAttack', false), true);
    assert.equal(rig.getActiveState(), 'heavyAttack');
    rig.update(0.6);
    assert.equal(rig.getActiveState(), 'idle');

    rig.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('allows hit reaction and stagger to interrupt locomotion cleanly', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const { rig } = makeFullTestRig(scene);

    rig.play('run', true);
    assert.equal(rig.play('hit', false), true);
    assert.equal(rig.getActiveState(), 'hit');

    assert.equal(rig.play('stagger', false), true);
    assert.equal(rig.getActiveState(), 'stagger');

    rig.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('locks death animation against all interruptions and invokes completion exactly once', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const { rig } = makeFullTestRig(scene);

    let completed = 0;
    const res = rig.playDeath(() => {
      completed++;
    }, 1.0);
    assert.equal(res.started, true);
    assert.equal(res.usedClip, true);
    assert.equal(rig.isDeathLocked(), true);
    assert.equal(rig.getActiveState(), 'death');

    // No state may interrupt terminal death
    assert.equal(rig.play('idle'), false);
    assert.equal(rig.play('walk'), false);
    assert.equal(rig.play('run'), false);
    assert.equal(rig.play('hit', false), false);
    assert.equal(rig.play('attack', false), false);
    assert.equal(rig.getActiveState(), 'death');

    // Repeated playDeath should not reset completion
    rig.playDeath(() => {
      completed++;
    }, 1.0);
    rig.update(0.8);
    assert.equal(completed, 2);
    assert.equal(rig.isDeathCompleted(), true);

    rig.dispose();
    scene.dispose();
    engine.dispose();
  });

  it('handles missing animation aliases safely and rejects playback after disposal', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const parent = new TransformNode('bare_root', scene);
    const idleGroup = makeAnimGroup(scene, 'idle', 0.5);
    const rig = EnemyGLBRig.fromParts(parent, 'trooper', [idleGroup]);

    assert.equal(rig.play('shoot', false), false);
    assert.ok(rig.getDiagnostics().missingClips.includes('shoot'));

    rig.dispose();
    assert.equal(rig.isDisposed(), true);
    assert.equal(rig.play('idle'), false);
    assert.equal(rig.play('walk'), false);
    assert.equal(rig.playDeath(() => {}).started, false);

    scene.dispose();
    engine.dispose();
  });

  it('loads real enemy GLB fixtures (trooper, brute, blaster, flyer) with death clip support', async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const fixtures = ['trooper', 'brute', 'blaster', 'flyer'];

    for (const kind of fixtures) {
      const filePath = path.resolve(process.cwd(), 'public', 'models', 'enemies', `${kind}.glb`);
      const bytes = await fs.readFile(filePath);
      const dataUrl = `data:model/gltf-binary;base64,${bytes.toString('base64')}`;
      const parent = new TransformNode(`fixture_${kind}`, scene);
      const rig = await EnemyGLBRig.load(scene, parent, kind, {
        rootUrl: '',
        fileName: dataUrl,
        loaderOverride: (_r, f, s) => LoadAssetContainerAsync(f, s, { pluginExtension: '.glb' }),
      });

      assert.ok(rig.importedMeshes.length > 0, `${kind}.glb has meshes`);
      assert.equal(rig.getActiveState(), 'idle', `${kind}.glb starts in idle`);
      assert.equal(rig.play('attack', false), true, `${kind}.glb supports attack`);
      assert.equal(rig.play('shoot', false), true, `${kind}.glb supports shoot`);
      const deathRes = rig.playDeath(() => {});
      assert.equal(deathRes.usedClip, true, `${kind}.glb supports death clip`);
      assert.equal(rig.play('idle'), false, `${kind}.glb locks death`);
      rig.dispose();
    }

    scene.dispose();
    engine.dispose();
  });
});
