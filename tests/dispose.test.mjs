import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Scene } from '@babylonjs/core/scene.js';
import { disposeHierarchyWithMaterials } from '../src/game/utils/dispose.ts';

describe('disposeHierarchyWithMaterials', () => {
  it('disposes unique child materials and owned textures without touching unrelated resources', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);

    const sharedMat = new StandardMaterial('shared_keep', scene);
    const root = new TransformNode('test_root', scene);
    const ownedMat = new StandardMaterial('owned_mat', scene);
    const tex = RawTexture.CreateRGBATexture(new Uint8Array(4 * 4 * 4), 4, 4, scene);
    ownedMat.diffuseTexture = tex;

    const childA = MeshBuilder.CreateBox('a', { size: 1 }, scene);
    childA.material = ownedMat;
    childA.parent = root;

    const childB = MeshBuilder.CreateBox('b', { size: 1 }, scene);
    childB.material = ownedMat; // shared between childA and childB
    childB.parent = root;

    const childKeep = MeshBuilder.CreateBox('keep', { size: 1 }, scene);
    childKeep.material = sharedMat;
    childKeep.parent = root;

    assert.equal(scene.materials.length, 2);
    assert.equal(scene.textures.length, 1);

    disposeHierarchyWithMaterials(root, {
      disposeTextures: true,
      skipMaterials: new Set([sharedMat]),
    });

    assert.equal(scene.materials.length, 1);
    assert.equal(scene.materials[0].name, 'shared_keep');
    assert.equal(scene.textures.length, 0);

    sharedMat.dispose();
    scene.dispose();
    engine.dispose();
  });
});
