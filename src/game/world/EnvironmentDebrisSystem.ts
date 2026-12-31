import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import type { Scene } from '@babylonjs/core/scene.js';

interface DebrisBody {
  mesh: Mesh;
  velocity: Vector3;
  spin: Vector3;
  life: number;
  active: boolean;
}

/** Bounded, pooled lightweight debris. No physics engine or per-impact mesh allocation. */
export class EnvironmentDebrisSystem {
  private readonly bodies: DebrisBody[] = [];
  private readonly material: StandardMaterial;

  constructor(scene: Scene, quality: 'high' | 'balanced' | 'performance', color: Color3, biome: string) {
    const capacity = quality === 'high' ? 30 : quality === 'balanced' ? 18 : 8;
    this.material = new StandardMaterial('environment_debris_material', scene);
    this.material.diffuseColor = color;
    this.material.emissiveColor = color.scale(0.08);
    this.material.specularColor = new Color3(0.12, 0.12, 0.12);

    for (let i = 0; i < capacity; i++) {
      const size = 0.28 + (i % 3) * 0.08;
      const mesh =
        biome === 'earth' || biome === 'galactic'
          ? MeshBuilder.CreateBox(
              `environment_debris_${i}`,
              { width: size * 1.4, height: size * 0.75, depth: size },
              scene
            )
          : MeshBuilder.CreatePolyhedron(
              `environment_debris_${i}`,
              { type: biome === 'frozen' ? 1 : biome === 'fortress' ? 3 : 2, size },
              scene
            );
      if (biome === 'frozen' || biome === 'final') mesh.scaling.y = 1.45;
      mesh.material = this.material;
      mesh.isPickable = false;
      mesh.setEnabled(false);
      this.bodies.push({
        mesh,
        velocity: Vector3.Zero(),
        spin: Vector3.Zero(),
        life: 0,
        active: false,
      });
    }
  }

  public setAccent(accent: Color3): void {
    this.material.emissiveColor = accent.scale(0.08);
  }

  public burst(position: Vector3, count: number, force: number): void {
    let spawned = 0;
    for (const body of this.bodies) {
      if (body.active || spawned >= count) continue;
      const angle = Math.random() * Math.PI * 2;
      const horizontal = force * (0.35 + Math.random() * 0.75);
      body.mesh.position.copyFrom(position);
      body.mesh.position.y = Math.max(0.12, position.y + 0.25 + Math.random() * 0.8);
      const size = 0.55 + Math.random() * 0.9;
      body.mesh.scaling.setAll(size);
      body.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      body.velocity.set(Math.cos(angle) * horizontal, force * (0.55 + Math.random() * 0.9), Math.sin(angle) * horizontal);
      body.spin.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
      body.life = 1.8 + Math.random() * 1.6;
      body.active = true;
      body.mesh.setEnabled(true);
      spawned++;
    }
  }

  public update(dt: number): void {
    for (const body of this.bodies) {
      if (!body.active) continue;
      body.life -= dt;
      body.velocity.y -= 22 * dt;
      body.mesh.position.addInPlace(body.velocity.scale(dt));
      body.mesh.rotation.x += body.spin.x * dt;
      body.mesh.rotation.y += body.spin.y * dt;
      body.mesh.rotation.z += body.spin.z * dt;

      if (body.mesh.position.y < 0.08) {
        body.mesh.position.y = 0.08;
        if (body.velocity.y < 0) body.velocity.y *= -0.2;
        body.velocity.x *= 0.72;
        body.velocity.z *= 0.72;
        body.spin.scaleInPlace(0.72);
      }

      if (body.life <= 0 || (body.mesh.position.y <= 0.09 && body.velocity.lengthSquared() < 0.16)) {
        body.active = false;
        body.mesh.setEnabled(false);
        body.velocity.setAll(0);
        body.spin.setAll(0);
      }
    }
  }

  public dispose(): void {
    this.bodies.forEach(({ mesh }) => mesh.dispose(false, false));
    this.bodies.length = 0;
    this.material.dispose();
  }
}
