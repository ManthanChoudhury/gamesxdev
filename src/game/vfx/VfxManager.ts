import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Scene } from '@babylonjs/core/scene';

interface ActiveEffect {
  mesh: Mesh;
  mat: StandardMaterial;
  age: number;
  duration: number;
  update: (p: number, dt: number) => void;
}

/**
 * Pooled VFX manager: caches base StandardMaterials by color/scale to prevent shader recompiles and GC churn.
 */
export class VfxManager {
  private scene: Scene;
  private effects: ActiveEffect[] = [];
  private sparkPool: Mesh[] = [];
  private materialPool = new Map<string, StandardMaterial>();

  constructor(scene: Scene) {
    this.scene = scene;
  }

  private getPooledMat(hex: string, emissiveScale = 2.0, alpha = 0.9): StandardMaterial {
    const bucketAlpha = Math.round(alpha * 10) / 10;
    const key = `${hex}_${emissiveScale}_${bucketAlpha}`;
    let base = this.materialPool.get(key);
    if (!base) {
      base = new StandardMaterial(`vfx_pool_${key}`, this.scene);
      const c = Color3.FromHexString(hex);
      base.diffuseColor = c;
      base.emissiveColor = c.scale(emissiveScale);
      base.alpha = bucketAlpha;
      base.backFaceCulling = false;
      base.disableLighting = true;
      this.materialPool.set(key, base);
    }
    return base;
  }

  private createFadingMat(hex: string, alpha = 0.85, emissiveScale = 2.2): StandardMaterial {
    const mat = new StandardMaterial(`vfx_f_${Math.random().toString(36).slice(2, 7)}`, this.scene);
    const c = Color3.FromHexString(hex);
    mat.diffuseColor = c;
    mat.emissiveColor = c.scale(emissiveScale);
    mat.alpha = alpha;
    mat.backFaceCulling = false;
    mat.disableLighting = true;
    return mat;
  }

  public shockwave(pos: Vector3, color: string, maxRadius = 8, duration = 0.45, thickness = 0.35) {
    const ring = MeshBuilder.CreateTorus(
      'vfx_ring',
      { diameter: 2, thickness, tessellation: 32 },
      this.scene
    );
    ring.position = new Vector3(pos.x, pos.y + 0.22, pos.z);
    const mat = this.createFadingMat(color, 0.92, 2.5);
    ring.material = mat;

    this.effects.push({
      mesh: ring,
      mat,
      age: 0,
      duration,
      update: (p) => {
        const ease = 1 - Math.pow(1 - p, 2);
        const s = 0.45 + ease * maxRadius;
        ring.scaling = new Vector3(s, 0.48, s);
        mat.alpha = (1 - p) * 0.92;
      },
    });
  }

  public pillar(pos: Vector3, color: string, radius = 2.2, height = 28, duration = 0.75) {
    const cyl = MeshBuilder.CreateCylinder(
      'vfx_pillar',
      { diameter: radius * 2, height, tessellation: 20 },
      this.scene
    );
    cyl.position = new Vector3(pos.x, height / 2, pos.z);
    const mat = this.createFadingMat(color, 0.72, 2.8);
    cyl.material = mat;

    this.effects.push({
      mesh: cyl,
      mat,
      age: 0,
      duration,
      update: (p) => {
        const s = 1 - p * 0.75;
        cyl.scaling = new Vector3(s, 1, s);
        mat.alpha = (1 - p) * 0.78;
      },
    });
  }

  public explosion(pos: Vector3, color: string, maxScale = 4.5, duration = 0.42) {
    const sphere = MeshBuilder.CreateSphere('vfx_exp', { diameter: 1, segments: 12 }, this.scene);
    sphere.position = pos.clone();
    const mat = this.createFadingMat(color, 0.94, 2.9);
    sphere.material = mat;

    this.effects.push({
      mesh: sphere,
      mat,
      age: 0,
      duration,
      update: (p) => {
        sphere.scaling.setAll(0.4 + (1 - Math.pow(1 - p, 2)) * maxScale);
        mat.alpha = (1 - p) * 0.9;
      },
    });
    this.shockwave(new Vector3(pos.x, 0.1, pos.z), color, maxScale * 0.95, duration * 1.15, 0.28);
  }

  public slashArc(pos: Vector3, yaw: number, color: string, radius = 3.4, duration = 0.24, heightOffset = 1.45) {
    const arc = MeshBuilder.CreateTorus(
      'vfx_slash',
      { diameter: radius * 2, thickness: 0.34, tessellation: 22, arc: 0.54 } as never,
      this.scene
    );
    arc.position = new Vector3(pos.x, pos.y + heightOffset, pos.z);
    arc.rotation.y = yaw - Math.PI * 0.78;
    arc.rotation.z = (Math.random() - 0.5) * 0.42;
    const mat = this.createFadingMat(color, 0.96, 3.0);
    arc.material = mat;

    this.effects.push({
      mesh: arc,
      mat,
      age: 0,
      duration,
      update: (p) => {
        arc.scaling.setAll(0.88 + p * 0.52);
        mat.alpha = 1 - p;
      },
    });
  }

  public animeCrossSlash(pos: Vector3, yaw: number, color: string, radius = 4.5) {
    this.slashArc(pos, yaw, color, radius, 0.26);
    const arc2 = MeshBuilder.CreateTorus(
      'vfx_cslash',
      { diameter: radius * 2.1, thickness: 0.26, tessellation: 20, arc: 0.52 } as never,
      this.scene
    );
    arc2.position = new Vector3(pos.x, pos.y + 1.5, pos.z);
    arc2.rotation.y = yaw - Math.PI * 0.7;
    arc2.rotation.z = 0.85;
    const mat = this.createFadingMat('#ffffff', 0.95, 3.2);
    arc2.material = mat;

    this.effects.push({
      mesh: arc2,
      mat,
      age: 0,
      duration: 0.22,
      update: (p) => {
        arc2.scaling.setAll(0.9 + p * 0.58);
        mat.alpha = 1 - p;
      },
    });
  }

  public beam(start: Vector3, end: Vector3, color: string, diameter = 0.65, duration = 0.35) {
    const diff = end.subtract(start);
    const len = Math.max(0.2, diff.length());
    const cyl = MeshBuilder.CreateCylinder('vfx_beam', { height: len, diameter, tessellation: 10 }, this.scene);
    const mid = start.add(diff.scale(0.5));
    cyl.position = mid;
    cyl.lookAt(end);
    cyl.rotate(Vector3.Right(), Math.PI / 2);
    const mat = this.createFadingMat(color, 0.95, 3.0);
    cyl.material = mat;

    this.effects.push({
      mesh: cyl,
      mat,
      age: 0,
      duration,
      update: (p) => {
        const s = Math.max(0.06, 1 - p * 0.85);
        cyl.scaling = new Vector3(s, 1, s);
        mat.alpha = 1 - p;
      },
    });
  }

  public sparkBurst(pos: Vector3, color: string, count = 7) {
    // Sparks reuse both pooled meshes and pooled materials for zero allocation spikes during combos
    const mat = this.getPooledMat(color, 3.0, 0.95);
    const capped = Math.min(count, 10);
    for (let i = 0; i < capped; i++) {
      let box = this.sparkPool.pop();
      if (!box) {
        box = MeshBuilder.CreateBox('vfx_sp', { size: 0.24 }, this.scene);
      }
      box.setEnabled(true);
      box.position.copyFrom(pos);
      box.rotation.set(0, 0, 0);
      box.scaling.setAll(1);
      box.material = mat;
      const angle = (i / capped) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 6 + Math.random() * 10;
      const vx = Math.cos(angle) * speed;
      let vy = 3.5 + Math.random() * 6.5;
      const vz = Math.sin(angle) * speed;

      const sparkMesh = box;
      this.effects.push({
        mesh: sparkMesh,
        mat, // shared — don't dispose individually!
        age: 0,
        duration: 0.34,
        update: (p, dt) => {
          vy -= 20 * dt;
          sparkMesh.position.x += vx * dt;
          sparkMesh.position.y += vy * dt;
          sparkMesh.position.z += vz * dt;
          sparkMesh.rotation.x += dt * 9;
          sparkMesh.rotation.y += dt * 7;
          sparkMesh.scaling.setAll(Math.max(0.05, 1 - p * 0.9));
        },
      });
    }
  }

  public megazordCombineBeams(center: Vector3) {
    const colors = ['#e02424', '#1d6feb', '#eab308', '#64748b', '#ec4899'];
    colors.forEach((c, idx) => {
      const a = (idx / colors.length) * Math.PI * 2;
      const origin = new Vector3(center.x + Math.cos(a) * 28, 30, center.z + Math.sin(a) * 28);
      this.beam(origin, center.add(new Vector3(0, 7.5, 0)), c, 1.45, 1.35);
    });
    this.pillar(center, '#fef08a', 5.0, 44, 1.4);
    this.shockwave(center, '#38bdf8', 20, 1.0, 0.72);
    this.shockwave(center.add(new Vector3(0, 6, 0)), '#facc15', 14, 0.85, 0.45);
  }

  public update(dt: number) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.age += dt;
      const p = Math.min(1, e.age / e.duration);
      e.update(p, dt);
      if (e.age >= e.duration) {
        const isPooled = e.mat.name.startsWith('vfx_pool_');
        if (!isPooled) {
          e.mat.dispose();
        }
        if (e.mesh.name === 'vfx_sp' && this.sparkPool.length < 24) {
          e.mesh.setEnabled(false);
          this.sparkPool.push(e.mesh);
        } else {
          e.mesh.dispose();
        }
        this.effects.splice(i, 1);
      }
    }
  }

  public dispose() {
    this.effects.forEach((e) => {
      const isPooled = e.mat.name.startsWith('vfx_pool_');
      if (!isPooled) e.mat.dispose();
      e.mesh.dispose();
    });
    this.effects = [];
    this.sparkPool.forEach((m) => m.dispose());
    this.sparkPool = [];
    this.materialPool.forEach((m) => m.dispose());
    this.materialPool.clear();
  }
}
