import assert from 'node:assert/strict';
import test from 'node:test';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import { Scene } from '@babylonjs/core/scene.js';
import { EnvironmentDestructionSystem } from '../src/game/world/EnvironmentDestructionSystem.ts';

test('environment structures progress through damage states and collapse', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const root = new TransformNode('test_structure', scene);
  root.position.set(10, 0, 0);
  const part = MeshBuilder.CreateBox('test_structure_part', { size: 2 }, scene);
  part.parent = root;

  const system = new EnvironmentDestructionSystem(scene, 'earth', 'performance', Color3.FromHexString('#38bdf8'));
  const structure = system.register({
    id: 'test_cover',
    root,
    parts: [part],
    maxHealth: 100,
    resistance: 1,
    radius: 2,
    baseColor: Color3.FromHexString('#334155'),
    accentColor: Color3.FromHexString('#38bdf8'),
  });

  assert.equal(system.damage(new Vector3(10, 0, 0), 2, 100, 'light'), 1);
  assert.equal(structure.state, 'damaged');
  assert.equal(system.damage(new Vector3(10, 0, 0), 2, 100, 'light'), 1);
  assert.equal(structure.state, 'critical');
  assert.equal(system.damage(new Vector3(10, 0, 0), 2, 100, 'light'), 1);
  assert.equal(structure.state, 'destroyed');

  system.update(1 / 60);
  system.dispose();
  scene.dispose();
  engine.dispose();
});

test('structures outside an attack radius remain untouched', () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const root = new TransformNode('distant_structure', scene);
  root.position.set(12, 0, 0);
  const part = MeshBuilder.CreateBox('distant_structure_part', { size: 2 }, scene);
  part.parent = root;

  const system = new EnvironmentDestructionSystem(scene, 'earth', 'performance', Color3.FromHexString('#38bdf8'));
  const structure = system.register({
    id: 'distant_cover',
    root,
    parts: [part],
    maxHealth: 100,
    resistance: 1,
    radius: 2,
    baseColor: Color3.FromHexString('#334155'),
    accentColor: Color3.FromHexString('#38bdf8'),
  });

  assert.equal(system.damage(Vector3.Zero(), 2, 200, 'megazord'), 0);
  assert.equal(structure.health, 100);
  assert.equal(structure.state, 'intact');

  system.dispose();
  scene.dispose();
  engine.dispose();
});
