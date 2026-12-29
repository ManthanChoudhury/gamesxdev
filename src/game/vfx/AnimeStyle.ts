import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Rendering/outlineRenderer';
import type { Scene } from '@babylonjs/core/scene';
import type { WorldId } from '../types';

export type GraphicsQuality = 'high' | 'balanced' | 'performance';

/**
 * Applies crisp anime cel-ink silhouette outline to a mesh.
 * Note: Babylon.js OutlineRenderer renders extruded inverted hull edges cleanly in one pass.
 */
export function applyCelOutline(mesh: AbstractMesh, width = 0.045, hexColor = '#05080f') {
  if (!(mesh instanceof Mesh)) return;
  mesh.renderOutline = true;
  mesh.outlineWidth = width;
  mesh.outlineColor = Color3.FromHexString(hexColor);
}

/**
 * Applies subtle anime outline across all child meshes inside a rig, skipping glow/aura meshes.
 */
export function applyRigCelOutline(meshes: AbstractMesh[], width = 0.04, hexColor = '#05080f') {
  for (const m of meshes) {
    const n = m.name.toLowerCase();
    if (
      n.includes('aura') ||
      n.includes('shield') ||
      n.includes('halo') ||
      n.includes('tele') ||
      n.includes('wing') ||
      n.includes('glow')
    ) {
      continue;
    }
    applyCelOutline(m, width, hexColor);
  }
}

/**
 * Creates a tuned subtle GlowLayer so visors, energy blades, beacons, and thrusters radiate anime energy.
 */
export function createAnimeGlowLayer(scene: Scene, quality: GraphicsQuality): GlowLayer | null {
  if (quality === 'performance') return null;
  const gl = new GlowLayer('anime_glow', scene, {
    mainTextureFixedSize: quality === 'high' ? 512 : 256,
    blurKernelSize: quality === 'high' ? 32 : 16,
  });
  gl.intensity = quality === 'high' ? 0.5 : 0.36;
  return gl;
}

/**
 * Creates a soft radial sprite texture for GPU-friendly weather & aura particles (zero external image files).
 */
export function createParticleTexture(scene: Scene, key = 'soft_dot'): DynamicTexture {
  const existing = scene.getTextureByName(`ptex_${key}`);
  if (existing instanceof DynamicTexture) return existing;

  const tex = new DynamicTexture(`ptex_${key}`, { width: 64, height: 64 }, scene, false);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  tex.hasAlpha = true;
  tex.update();
  return tex;
}

/**
 * Spawns biome-specific atmospheric weather particles (rain/motes, sandstorm, snow, volcanic ash, stars, rift embers).
 */
export function createBiomeWeather(scene: Scene, worldId: WorldId, quality: GraphicsQuality): ParticleSystem | null {
  if (quality === 'performance') return null;
  const count = quality === 'high' ? 180 : 90;
  const ps = new ParticleSystem(`weather_${worldId}`, count, scene);
  ps.particleTexture = createParticleTexture(scene, 'soft_dot');
  ps.minEmitBox = new Vector3(-42, 0, -42);
  ps.maxEmitBox = new Vector3(42, 0, 42);
  ps.emitRate = quality === 'high' ? 38 : 20;
  ps.blendMode = ParticleSystem.BLENDMODE_ADD;

  if (worldId === 'earth') {
    ps.emitter = new Vector3(0, 22, 0);
    ps.color1 = new Color4(0.35, 0.85, 1, 0.65);
    ps.color2 = new Color4(0.9, 0.95, 1, 0.45);
    ps.minSize = 0.16;
    ps.maxSize = 0.34;
    ps.direction1 = new Vector3(-1, -10, -1);
    ps.direction2 = new Vector3(1, -14, 1);
    ps.minLifeTime = 1.6;
    ps.maxLifeTime = 2.6;
  } else if (worldId === 'desert') {
    ps.emitter = new Vector3(-18, 4, 0);
    ps.color1 = new Color4(0.98, 0.72, 0.28, 0.55);
    ps.color2 = new Color4(0.88, 0.45, 0.15, 0.35);
    ps.minSize = 0.35;
    ps.maxSize = 0.85;
    ps.direction1 = new Vector3(12, -1, 3);
    ps.direction2 = new Vector3(18, 2, -3);
    ps.minLifeTime = 2.0;
    ps.maxLifeTime = 3.2;
  } else if (worldId === 'frozen') {
    ps.emitter = new Vector3(0, 22, 0);
    ps.color1 = new Color4(0.85, 0.96, 1, 0.85);
    ps.color2 = new Color4(0.45, 0.9, 1, 0.55);
    ps.minSize = 0.2;
    ps.maxSize = 0.46;
    ps.direction1 = new Vector3(-2.5, -3.5, -2.5);
    ps.direction2 = new Vector3(2.5, -5.5, 2.5);
    ps.minLifeTime = 3.2;
    ps.maxLifeTime = 4.6;
  } else if (worldId === 'fortress') {
    ps.emitter = new Vector3(0, 1, 0);
    ps.color1 = new Color4(1, 0.38, 0.1, 0.85);
    ps.color2 = new Color4(1, 0.75, 0.2, 0.45);
    ps.minSize = 0.22;
    ps.maxSize = 0.5;
    ps.direction1 = new Vector3(-2, 4, -2);
    ps.direction2 = new Vector3(2, 9, 2);
    ps.minLifeTime = 2.2;
    ps.maxLifeTime = 3.8;
  } else if (worldId === 'galactic') {
    ps.emitter = new Vector3(0, 12, 0);
    ps.color1 = new Color4(0.4, 0.95, 1, 0.75);
    ps.color2 = new Color4(1, 1, 1, 0.65);
    ps.minSize = 0.18;
    ps.maxSize = 0.4;
    ps.direction1 = new Vector3(-1, -0.5, -8);
    ps.direction2 = new Vector3(1, 0.5, -14);
    ps.minLifeTime = 2.5;
    ps.maxLifeTime = 4.2;
  } else {
    ps.emitter = new Vector3(0, 2, 0);
    ps.color1 = new Color4(1, 0.86, 0.2, 0.85);
    ps.color2 = new Color4(1, 0.2, 0.2, 0.65);
    ps.minSize = 0.26;
    ps.maxSize = 0.58;
    ps.direction1 = new Vector3(-3, 5, -3);
    ps.direction2 = new Vector3(3, 12, 3);
    ps.minLifeTime = 2.0;
    ps.maxLifeTime = 3.5;
  }

  ps.start();
  return ps;
}
