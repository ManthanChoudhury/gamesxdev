import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Scene } from '@babylonjs/core/scene.js';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/index.js';

const EXPECTED_CLIPS = [
  'Idle', 'Walk', 'Run', 'Sprint', 'Jump', 'Fall', 'Landing', 'Dodge',
  'LightAttack1', 'LightAttack2', 'LightAttack3', 'HeavyAttack',
  'SpecialAttack', 'UltimateAttack', 'HitReaction', 'Knockback',
  'Victory', 'Defeat', 'Transformation', 'SwordFinisher',
];

describe('Red Ranger GLB assets (NullEngine)', () => {
  for (const relPath of ['public/models/red_ranger.glb', 'public/models/red_ranger_lod1.glb']) {
    it(`loads ${relPath} with all 20 clips, Hand_R socket, and valid 60 FPS ranges`, async () => {
      const engine = new NullEngine();
      const scene = new Scene(engine);
      const buf = new Uint8Array(fs.readFileSync(relPath));
      const container = await LoadAssetContainerAsync(buf, scene, { pluginExtension: '.glb' });
      const entries = container.instantiateModelsToScene((n) => `rr_${n}`, false);

      const names = entries.animationGroups.map((a) => a.name.replace(/^rr_/, ''));
      for (const expected of EXPECTED_CLIPS) {
        assert.ok(names.includes(expected), `${relPath} missing clip ${expected}`);
      }
      assert.equal(entries.skeletons.length, 1);

      const hasHandR = entries.rootNodes[0]
        .getDescendants(false)
        .some((nd) => nd.name.replace(/^rr_/, '') === 'Hand_R');
      assert.equal(hasHandR, true, `${relPath} missing Hand_R bone node`);

      for (const ag of entries.animationGroups) {
        assert.ok(ag.to > ag.from, `${ag.name} has empty range`);
        const fps = ag.targetedAnimations[0]?.animation.framePerSecond || 60;
        const durationSec = (ag.to - ag.from) / fps;
        assert.ok(durationSec >= 0.4 && durationSec <= 3.0, `${ag.name} unexpected duration ${durationSec}s`);
      }

      entries.animationGroups.forEach((a) => a.dispose());
      entries.skeletons.forEach((sk) => sk.dispose());
      container.dispose();
      scene.dispose();
      engine.dispose();
    });
  }

  it('isolates AssetContainers across scenes and supports simultaneous weight blending', async () => {
    const buf = new Uint8Array(fs.readFileSync('public/models/red_ranger.glb'));

    const e1 = new NullEngine();
    const s1 = new Scene(e1);
    const c1 = await LoadAssetContainerAsync(buf, s1, { pluginExtension: '.glb' });
    c1.dispose();
    s1.dispose();
    e1.dispose();

    const e2 = new NullEngine();
    const s2 = new Scene(e2);
    const c2 = await LoadAssetContainerAsync(buf, s2, { pluginExtension: '.glb' });
    const entries2 = c2.instantiateModelsToScene((n) => `rr_${n}`, false);
    const idle = entries2.animationGroups.find((a) => a.name.endsWith('Idle'));
    const run = entries2.animationGroups.find((a) => a.name.endsWith('Run'));
    assert.ok(idle && run);
    idle.start(true, 1.0);
    idle.setWeightForAllAnimatables(0.55);
    run.start(true, 1.1);
    run.setWeightForAllAnimatables(0.45);
    assert.equal(idle.isPlaying, true);
    assert.equal(run.isPlaying, true);

    entries2.animationGroups.forEach((a) => a.dispose());
    entries2.skeletons.forEach((sk) => sk.dispose());
    c2.dispose();
    s2.dispose();
    e2.dispose();
  });
});
