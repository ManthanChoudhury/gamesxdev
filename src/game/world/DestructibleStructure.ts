import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js';
import { Color3 } from '@babylonjs/core/Maths/math.color.js';
import { Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { Mesh } from '@babylonjs/core/Meshes/mesh.js';
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder.js';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode.js';
import type { EnvironmentDebrisSystem } from './EnvironmentDebrisSystem';

export type StructureDamageState = 'intact' | 'damaged' | 'critical' | 'destroyed';

export interface DestructibleStructureOptions {
  id: string;
  root: TransformNode;
  parts: Mesh[];
  maxHealth: number;
  resistance: number;
  radius: number;
  baseColor: Color3;
  accentColor: Color3;
}

interface FallingPart {
  mesh: Mesh;
  velocity: Vector3;
  spin: Vector3;
  life: number;
}

/** A multi-part structure with persistent damage states and a lightweight collapse simulation. */
export class DestructibleStructure {
  public readonly id: string;
  public readonly position: Vector3;
  public readonly radius: number;
  public readonly resistance: number;
  public readonly maxHealth: number;
  public health: number;
  public state: StructureDamageState = 'intact';

  private readonly root: TransformNode;
  private readonly material: StandardMaterial;
  private readonly accentColor: Color3;
  private readonly parts: Mesh[];
  private readonly fallingParts: FallingPart[] = [];
  private readonly cracks: LinesMesh;

  constructor(options: DestructibleStructureOptions) {
    this.id = options.id;
    this.root = options.root;
    this.position = options.root.getAbsolutePosition().clone();
    this.radius = options.radius;
    this.resistance = Math.max(0.2, options.resistance);
    this.maxHealth = options.maxHealth;
    this.health = options.maxHealth;
    this.parts = options.parts;
    this.accentColor = options.accentColor.clone();

    this.material = new StandardMaterial(`structure_material_${options.id}`, options.root.getScene());
    this.material.diffuseColor = options.baseColor.clone();
    this.material.emissiveColor = options.accentColor.scale(0.08);
    this.material.specularColor = new Color3(0.18, 0.18, 0.18);
    this.parts.forEach((part) => {
      part.material = this.material;
      part.isPickable = false;
    });

    this.cracks = MeshBuilder.CreateLines(
      `structure_cracks_${options.id}`,
      {
        points: [
          new Vector3(-0.35, 0.45, -0.42),
          new Vector3(-0.12, 1.1, -0.44),
          new Vector3(-0.32, 1.65, -0.4),
          new Vector3(0.05, 2.2, -0.42),
          new Vector3(0.28, 2.8, -0.35),
          new Vector3(0.12, 3.35, -0.32),
        ],
      },
      options.root.getScene()
    );
    this.cracks.color = options.accentColor.clone();
    this.cracks.alpha = 0.9;
    this.cracks.isPickable = false;
    this.cracks.isVisible = false;
    this.cracks.parent = this.root;
  }

  public getMeshes(): Mesh[] {
    return this.state === 'destroyed' ? [] : [...this.parts, this.cracks];
  }

  public damage(amount: number, impactPosition: Vector3, debris: EnvironmentDebrisSystem): boolean {
    if (this.state === 'destroyed' || amount <= 0) return false;
    this.health = Math.max(0, this.health - amount);

    const nextState: StructureDamageState =
      this.health <= 0
        ? 'destroyed'
        : this.health <= this.maxHealth * 0.32
          ? 'critical'
          : this.health <= this.maxHealth * 0.72
            ? 'damaged'
            : 'intact';

    if (nextState !== this.state) {
      this.state = nextState;
      this.applyDamageVisuals();
    }

    if (this.state === 'destroyed') this.beginCollapse(impactPosition, debris);
    return true;
  }

  public update(dt: number): void {
    for (let i = this.fallingParts.length - 1; i >= 0; i--) {
      const body = this.fallingParts[i];
      body.life -= dt;
      body.velocity.y -= 24 * dt;
      body.mesh.position.addInPlace(body.velocity.scale(dt));
      body.mesh.rotation.x += body.spin.x * dt;
      body.mesh.rotation.y += body.spin.y * dt;
      body.mesh.rotation.z += body.spin.z * dt;

      if (body.mesh.position.y < 0.08) {
        body.mesh.position.y = 0.08;
        if (body.velocity.y < 0) body.velocity.y *= -0.16;
        body.velocity.x *= 0.62;
        body.velocity.z *= 0.62;
        body.spin.scaleInPlace(0.62);
      }

      if (body.life <= 0) {
        body.mesh.dispose(false, false);
        this.fallingParts.splice(i, 1);
      }
    }
  }

  public dispose(): void {
    this.fallingParts.forEach(({ mesh }) => mesh.dispose(false, false));
    this.fallingParts.length = 0;
    this.parts.forEach((part) => part.dispose(false, false));
    this.root.dispose(false, false);
    this.material.dispose();
  }

  private applyDamageVisuals(): void {
    if (this.state === 'damaged') {
      this.cracks.isVisible = true;
      this.material.emissiveColor = this.accentColor.scale(0.18);
      this.root.scaling.setAll(0.99);
    } else if (this.state === 'critical') {
      this.cracks.isVisible = true;
      this.cracks.scaling.setAll(1.35);
      this.material.emissiveColor = this.accentColor.scale(0.42);
      this.material.diffuseColor.scaleInPlace(0.82);
    }
  }

  private beginCollapse(impactPosition: Vector3, debris: EnvironmentDebrisSystem): void {
    const center = this.position.clone();
    debris.burst(center, 10, 5.2);

    for (const part of this.parts) {
      part.computeWorldMatrix(true);
      const world = part.getWorldMatrix().clone();
      const scale = Vector3.One();
      const rotation = Quaternion.Identity();
      const position = Vector3.Zero();
      world.decompose(scale, rotation, position);

      part.parent = null;
      part.position.copyFrom(position);
      part.rotation.copyFrom(rotation.toEulerAngles());
      part.rotationQuaternion = null;
      part.scaling.copyFrom(scale);
      part.unfreezeWorldMatrix();

      const outward = position.subtract(impactPosition);
      outward.y = 0;
      if (outward.lengthSquared() < 0.01) outward.set(Math.random() - 0.5, 0, Math.random() - 0.5);
      outward.normalize();
      this.fallingParts.push({
        mesh: part,
        velocity: outward.scale(2.0 + Math.random() * 3.0).add(new Vector3(0, 3.5 + Math.random() * 3.5, 0)),
        spin: new Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5),
        life: 2.4 + Math.random() * 1.4,
      });
    }
    this.parts.length = 0;
    this.root.dispose(false, false);
  }
}
