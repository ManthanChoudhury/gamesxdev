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

interface DustBody {
  mesh: Mesh;
  material: StandardMaterial;
  life: number;
  maxLife: number;
  riseSpeed: number;
  active: boolean;
}

/** Bounded, pooled lightweight debris. No physics engine or per-impact mesh allocation. */
export class EnvironmentDebrisSystem {
  private readonly bodies: DebrisBody[] = [];
  private readonly dustBodies: DustBody[] = [];
  private readonly material: StandardMaterial;
  private readonly biome: string;

  constructor(scene: Scene, quality: 'high' | 'balanced' | 'performance', color: Color3, biome: string) {
    this.biome = biome;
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
              { type: this.biome === 'frozen' ? 1 : biome === 'fortress' ? 3 : 2, size },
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

    const dustCapacity = quality === 'high' ? 8 : quality === 'balanced' ? 4 : 2;
    for (let i = 0; i < dustCapacity; i++) {
      const dustMaterial = new StandardMaterial(`environment_dust_material_${i}`, scene);
      dustMaterial.diffuseColor = color.clone();
      dustMaterial.emissiveColor = color.scale(0.04);
      dustMaterial.alpha = 0.22;
      dustMaterial.disableLighting = true;
      const mesh =
        biome === 'frozen' || biome === 'final'
          ? MeshBuilder.CreatePolyhedron(`environment_dust_${i}`, { type: biome === 'frozen' ? 1 : 2, size: 0.65 }, scene)
          : biome === 'fortress'
            ? MeshBuilder.CreatePolyhedron(`environment_dust_${i}`, { type: 3, size: 0.65 }, scene)
            : MeshBuilder.CreateSphere(`environment_dust_${i}`, { diameter: 1, segments: 8 }, scene);
      mesh.material = dustMaterial;
      mesh.isPickable = false;
      mesh.setEnabled(false);
      this.dustBodies.push({
        mesh,
        material: dustMaterial,
        life: 0,
        maxLife: 0.85,
        riseSpeed: 0.5,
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
    this.spawnDust(position, force);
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

    for (const dust of this.dustBodies) {
      if (!dust.active) continue;
      dust.life -= dt;
      dust.mesh.position.y += dust.riseSpeed * dt;
      dust.mesh.scaling.x += dt * 1.5;
      dust.mesh.scaling.y += dt * 0.55;
      dust.mesh.scaling.z += dt * 1.5;
      dust.material.alpha = 0.22 * Math.max(0, dust.life / dust.maxLife);
      if (dust.life <= 0) {
        dust.active = false;
        dust.mesh.setEnabled(false);
        dust.material.alpha = 0.22;
      }
    }
  }

  public dispose(): void {
    this.bodies.forEach(({ mesh }) => mesh.dispose(false, false));
    this.dustBodies.forEach(({ mesh, material }) => {
      mesh.dispose(false, false);
      material.dispose();
    });
    this.bodies.length = 0;
    this.dustBodies.length = 0;
    this.material.dispose();
  }

  private spawnDust(position: Vector3, force: number): void {
    let spawned = 0;
    for (const dust of this.dustBodies) {
      if (dust.active || spawned >= 2) continue;
      dust.mesh.position.copyFrom(position);
      dust.mesh.position.y = Math.max(0.15, position.y + 0.25);
      const spread = 0.45 + force * (this.this.biome === 'desert' ? 0.055 : 0.035);
      const height = this.biome === 'desert' ? 0.12 + force * 0.006 : this.biome === 'frozen' ? 0.42 + force * 0.018 : 0.2 + force * 0.012;
      dust.mesh.scaling.set(spread, height, spread);
      dust.life = dust.maxLife =
        this.biome === 'desert' ? 1.05 + Math.min(0.45, force * 0.035) :
        this.biome === 'frozen' ? 0.48 + Math.min(0.2, force * 0.02) :
        0.65 + Math.min(0.4, force * 0.035);
      dust.riseSpeed = this.biome === 'desert' ? 0.22 + force * 0.035 : this.biome === 'frozen' ? 0.9 + force * 0.1 : 0.35 + force * 0.08;
      dust.material.alpha = 0.22;
      dust.active = true;
      dust.mesh.setEnabled(true);
      spawned++;
    }
  }
}
