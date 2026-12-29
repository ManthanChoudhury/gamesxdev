import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Scene } from '@babylonjs/core/scene';

interface ActiveEffect {
  mesh: Mesh;
  age: number;
  duration: number;
  update: (p: number, dt: number) => void;
}

export class VfxManager {
  private scene: Scene;
  private effects: ActiveEffect[] = [];

  constructor(scene: Scene) {
    this.scene = scene;
  }

  private createMat(hex: string, alpha = 0.85, emissiveScale = 2.0): StandardMaterial {
    const m = new StandardMaterial(`vfx_m_${Math.random().toString(36).slice(2, 7)}`, this.scene);
    const c = Color3.FromHexString(hex);
    m.diffuseColor = c;
    m.emissiveColor = c.scale(emissiveScale);
    m.alpha = alpha;
    m.backFaceCulling = false;
    return m;
  }

  public shockwave(pos: Vector3, color: string, maxRadius = 8, duration = 0.45, thickness = 0.35) {
    const ring = MeshBuilder.CreateTorus(
      'vfx_ring',
      { diameter: 2, thickness, tessellation: 32 },
      this.scene
    );
    ring.position = new Vector3(pos.x, pos.y + 0.2, pos.z);
    const mat = this.createMat(color, 0.9, 2.2);
    ring.material = mat;

    this.effects.push({
      mesh: ring,
      age: 0,
      duration,
      update: (p) => {
        const s = 0.4 + p * maxRadius;
        ring.scaling = new Vector3(s, 0.5, s);
        mat.alpha = (1 - p) * 0.9;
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
    const mat = this.createMat(color, 0.65, 2.6);
    cyl.material = mat;

    this.effects.push({
      mesh: cyl,
      age: 0,
      duration,
      update: (p) => {
        const s = 1 - p * 0.72;
        cyl.scaling = new Vector3(s, 1, s);
        mat.alpha = (1 - p) * 0.75;
      },
    });
  }

  public explosion(pos: Vector3, color: string, maxScale = 4.5, duration = 0.42) {
    const sphere = MeshBuilder.CreateSphere('vfx_exp', { diameter: 1, segments: 12 }, this.scene);
    sphere.position = pos.clone();
    const mat = this.createMat(color, 0.9, 2.6);
    sphere.material = mat;

    this.effects.push({
      mesh: sphere,
      age: 0,
      duration,
      update: (p) => {
        sphere.scaling.setAll(0.4 + p * maxScale);
        mat.alpha = (1 - p) * 0.85;
      },
    });
    this.shockwave(new Vector3(pos.x, 0.1, pos.z), color, maxScale * 0.9, duration * 1.15, 0.25);
  }

  public slashArc(pos: Vector3, yaw: number, color: string, radius = 3.4, duration = 0.22) {
    const arc = MeshBuilder.CreateTorus(
      'vfx_slash',
      { diameter: radius * 2, thickness: 0.28, tessellation: 20, arc: 0.48 } as never,
      this.scene
    );
    arc.position = new Vector3(pos.x, pos.y + 1.4, pos.z);
    arc.rotation.y = yaw - Math.PI * 0.75;
    arc.rotation.z = (Math.random() - 0.5) * 0.35;
    const mat = this.createMat(color, 0.95, 2.6);
    arc.material = mat;

    this.effects.push({
      mesh: arc,
      age: 0,
      duration,
      update: (p) => {
        arc.scaling.setAll(0.9 + p * 0.45);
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
    const mat = this.createMat(color, 0.92, 2.8);
    cyl.material = mat;

    this.effects.push({
      mesh: cyl,
      age: 0,
      duration,
      update: (p) => {
        const s = Math.max(0.05, 1 - p * 0.85);
        cyl.scaling = new Vector3(s, 1, s);
        mat.alpha = 1 - p;
      },
    });
  }

  public sparkBurst(pos: Vector3, color: string, count = 7) {
    for (let i = 0; i < count; i++) {
      const box = MeshBuilder.CreateBox('vfx_sp', { size: 0.22 }, this.scene);
      box.position = pos.clone();
      const mat = this.createMat(color, 0.95, 2.8);
      box.material = mat;
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 5 + Math.random() * 9;
      const vy = 3 + Math.random() * 6;
      const vel = new Vector3(Math.cos(angle) * speed, vy, Math.sin(angle) * speed);

      this.effects.push({
        mesh: box,
        age: 0,
        duration: 0.36,
        update: (p, dt) => {
          vel.y -= 18 * dt;
          box.position.addInPlace(vel.scale(dt));
          box.rotation.x += dt * 8;
          box.rotation.y += dt * 6;
          box.scaling.setAll(1 - p * 0.8);
          mat.alpha = 1 - p;
        },
      });
    }
  }

  public megazordCombineBeams(center: Vector3) {
    const colors = ['#e02424', '#1d6feb', '#eab308', '#64748b', '#ec4899'];
    colors.forEach((c, idx) => {
      const a = (idx / colors.length) * Math.PI * 2;
      const origin = new Vector3(center.x + Math.cos(a) * 26, 26, center.z + Math.sin(a) * 26);
      this.beam(origin, center.add(new Vector3(0, 7, 0)), c, 1.3, 1.15);
    });
    this.pillar(center, '#fef08a', 4.6, 42, 1.25);
    this.shockwave(center, '#38bdf8', 18, 0.95, 0.65);
  }

  public update(dt: number) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.age += dt;
      const p = Math.min(1, e.age / e.duration);
      e.update(p, dt);
      if (e.age >= e.duration) {
        e.mesh.material?.dispose();
        e.mesh.dispose();
        this.effects.splice(i, 1);
      }
    }
  }

  public dispose() {
    this.effects.forEach((e) => {
      e.mesh.material?.dispose();
      e.mesh.dispose();
    });
    this.effects = [];
  }
}
