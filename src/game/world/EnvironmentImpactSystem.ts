import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';

/**
 * Creates persistent, bounded impact marks on the arena floor.
 * Marks share materials and are capped so combat cannot grow scene memory indefinitely.
 */
export class EnvironmentImpactSystem {
  private readonly root: TransformNode;
  private readonly marks: TransformNode[] = [];
  private readonly craterMaterial: StandardMaterial;
  private readonly fractureMaterial: StandardMaterial;
  private readonly debrisMaterial: StandardMaterial;
  private readonly maxMarks: number;

  constructor(scene: Scene, accent: Color3, quality: 'high' | 'balanced' | 'performance') {
    this.root = new TransformNode('environment_impacts', scene);
    this.maxMarks = quality === 'high' ? 32 : quality === 'balanced' ? 22 : 12;

    this.craterMaterial = new StandardMaterial('impact_crater_mat', scene);
    this.craterMaterial.diffuseColor = new Color3(0.035, 0.045, 0.06);
    this.craterMaterial.emissiveColor = new Color3(0.008, 0.012, 0.018);
    this.craterMaterial.alpha = 0.72;
    this.craterMaterial.disableLighting = true;
    this.craterMaterial.backFaceCulling = false;

    this.fractureMaterial = new StandardMaterial('impact_fracture_mat', scene);
    this.fractureMaterial.diffuseColor = accent.scale(0.22);
    this.fractureMaterial.emissiveColor = accent.scale(0.18);
    this.fractureMaterial.alpha = 0.7;
    this.fractureMaterial.disableLighting = true;

    this.debrisMaterial = new StandardMaterial('impact_debris_mat', scene);
    this.debrisMaterial.diffuseColor = new Color3(0.12, 0.14, 0.17);
    this.debrisMaterial.roughness = 0.92;
  }

  public impact(position: Vector3, radius = 2.4, intensity = 1): void {
    const safeRadius = Math.max(1.1, Math.min(7.5, radius));
    const power = Math.max(0.55, Math.min(1.7, intensity));
    const mark = new TransformNode('impact_mark', this.root);
    mark.position.set(position.x, 0, position.z);

    const crater = MeshBuilder.CreateDisc(
      'impact_crater',
      { radius: safeRadius * 0.68, tessellation: 28 },
      mark.getScene()
    );
    crater.rotation.x = Math.PI / 2;
    crater.position.y = 0.035;
    crater.scaling.y = 0.72;
    crater.material = this.craterMaterial;
    crater.parent = mark;

    const rim = MeshBuilder.CreateTorus(
      'impact_rim',
      { diameter: safeRadius * 1.48, thickness: 0.12 + power * 0.08, tessellation: 28 },
      mark.getScene()
    );
    rim.position.y = 0.055;
    rim.scaling.y = 0.58;
    rim.material = this.fractureMaterial;
    rim.parent = mark;

    const crackCount = power > 1.2 ? 7 : 5;
    for (let i = 0; i < crackCount; i++) {
      const angle = (i / crackCount) * Math.PI * 2 + 0.19;
      const length = safeRadius * (0.52 + ((i * 7) % 4) * 0.12);
      const crack = MeshBuilder.CreateBox(
        'impact_fracture',
        { width: 0.055 + power * 0.018, height: 0.025, depth: length },
        mark.getScene()
      );
      crack.position.set(Math.sin(angle) * length * 0.34, 0.045, Math.cos(angle) * length * 0.34);
      crack.rotation.y = angle;
      crack.material = this.fractureMaterial;
      crack.parent = mark;
    }

    const debrisCount = power > 1.2 ? 5 : 3;
    for (let i = 0; i < debrisCount; i++) {
      const angle = (i / debrisCount) * Math.PI * 2 + 0.5;
      const distance = safeRadius * (0.52 + (i % 2) * 0.18);
      const size = 0.16 + power * 0.09;
      const fragment = MeshBuilder.CreatePolyhedron(
        'impact_debris',
        { type: 1, size },
        mark.getScene()
      );
      fragment.position.set(Math.sin(angle) * distance, size * 0.34, Math.cos(angle) * distance);
      fragment.rotation.set(0.3 + i * 0.21, angle, 0.2 - i * 0.08);
      fragment.material = this.debrisMaterial;
      fragment.parent = mark;
    }

    this.marks.push(mark);
    while (this.marks.length > this.maxMarks) {
      this.marks.shift()?.dispose();
    }
  }

  public dispose(): void {
    this.marks.forEach((mark) => mark.dispose());
    this.marks.length = 0;
    this.root.dispose();
    this.craterMaterial.dispose();
    this.fractureMaterial.dispose();
    this.debrisMaterial.dispose();
  }
}
