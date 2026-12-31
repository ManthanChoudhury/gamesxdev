import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { Scene } from '@babylonjs/core/scene.js';
import { DestructibleStructure } from './DestructibleStructure';
import { EnvironmentDebrisSystem } from './EnvironmentDebrisSystem';
import type { DestructibleStructureOptions } from './DestructibleStructure';

export type EnvironmentDamageCategory =
  | 'light'
  | 'heavy'
  | 'aerial'
  | 'special'
  | 'ultimate'
  | 'enemy'
  | 'projectile'
  | 'zord'
  | 'megazord'
  | 'boss';

const DAMAGE_MULTIPLIER: Record<EnvironmentDamageCategory, number> = {
  light: 0.42,
  heavy: 0.82,
  aerial: 0.95,
  special: 1.0,
  ultimate: 1.45,
  enemy: 0.68,
  projectile: 0.42,
  zord: 1.3,
  megazord: 1.8,
  boss: 1.25,
};

/** Owns all destructible structures and their bounded debris pool for one mission/world. */
export class EnvironmentDestructionSystem {
  private readonly structures: DestructibleStructure[] = [];
  private readonly debris: EnvironmentDebrisSystem;

  constructor(
    scene: Scene,
    biome: string,
    quality: 'high' | 'balanced' | 'performance',
    accent: Color3
  ) {
    const debrisColor =
      biome === 'desert' ? Color3.FromHexString('#b98b55') :
      biome === 'frozen' ? Color3.FromHexString('#a8e6f2') :
      biome === 'fortress' ? Color3.FromHexString('#4b3130') :
      biome === 'galactic' ? Color3.FromHexString('#7dd3fc') :
      biome === 'final' ? Color3.FromHexString('#a78bfa') :
      Color3.FromHexString('#64748b');
    this.debris = new EnvironmentDebrisSystem(scene, quality, debrisColor, biome);
    this.debris.setAccent(accent);
  }

  public register(options: DestructibleStructureOptions): DestructibleStructure {
    const structure = new DestructibleStructure(options);
    this.structures.push(structure);
    return structure;
  }

  public getMeshes(): Mesh[] {
    return this.structures.flatMap((structure) => structure.getMeshes());
  }

  /** Applies one attack event with radial falloff; called once per impact, never per frame. */
  public damage(
    center: Vector3,
    radius: number,
    amount: number,
    category: EnvironmentDamageCategory = 'light'
  ): number {
    if (amount <= 0 || radius <= 0) return 0;
    const multiplier = DAMAGE_MULTIPLIER[category];
    let damaged = 0;

    for (const structure of this.structures) {
      if (structure.state === 'destroyed') continue;
      const reach = radius + structure.radius;
      const distance = Vector3.Distance(center, structure.position);
      if (distance > reach) continue;
      const falloff = 1 - Math.min(0.58, (distance / Math.max(0.01, reach)) * 0.58);
      const applied = (amount * multiplier * falloff) / structure.resistance;
      if (structure.damage(applied, center, this.debris)) damaged++;
    }
    return damaged;
  }

  public update(dt: number): void {
    this.structures.forEach((structure) => structure.update(dt));
    this.debris.update(dt);
  }

  public dispose(): void {
    this.structures.forEach((structure) => structure.dispose());
    this.structures.length = 0;
    this.debris.dispose();
  }
}
