import { Constants } from '@babylonjs/core/Engines/constants';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { PBRMetallicRoughnessMaterial } from '@babylonjs/core/Materials/PBR/pbrMetallicRoughnessMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { RawCubeTexture } from '@babylonjs/core/Materials/Textures/rawCubeTexture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import type { WorldSpec } from '../types';

export interface ArenaObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface EnergyBeacon {
  id: number;
  node: TransformNode;
  position: Vector3;
  crystal: Mesh;
  ring: Mesh;
  light: PointLight;
  activated: boolean;
  progress: number;
}

export interface EnvironmentHandle {
  arenaRadius: number;
  obstacles: ArenaObstacle[];
  beacons: EnergyBeacon[];
  shadowGenerator: ShadowGenerator;
  update: (time: number, dt: number) => void;
  spawnBeacons: (count: number) => void;
  dispose: () => void;
}

function createGroundTexture(scene: Scene, world: WorldSpec): DynamicTexture {
  const tex = new DynamicTexture(`ground_tex_${world.id}`, { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = world.palette.groundBase;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle metallic/stone panel variation
  const tile = 64;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      const shade = ((x * 7 + y * 13) % 19) - 9;
      ctx.fillStyle = shade > 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
    }
  }

  // Crisp subtle seam lines
  ctx.strokeStyle = 'rgba(0,0,0,0.36)';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Glowing tech conduits on major tiles
  ctx.strokeStyle = world.palette.groundGrid;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 504);
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();
  ctx.globalAlpha = 1;

  tex.uScale = 9;
  tex.vScale = 9;
  tex.update();
  return tex;
}

function createBuildingTexture(scene: Scene, world: WorldSpec): DynamicTexture {
  const tex = new DynamicTexture(`bldg_tex_${world.id}`, { width: 256, height: 512 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = world.palette.buildingBase;
  ctx.fillRect(0, 0, 256, 512);

  // Architectural window bands
  for (let y = 16; y < 500; y += 28) {
    for (let x = 14; x < 242; x += 32) {
      const lit = ((x * 3 + y * 5) % 11) > 4;
      ctx.fillStyle = lit ? world.palette.buildingGlow : 'rgba(255,255,255,0.06)';
      ctx.globalAlpha = lit ? 0.55 + ((x + y) % 5) * 0.08 : 0.35;
      ctx.fillRect(x, y, 18, 12);
    }
  }
  ctx.globalAlpha = 1;
  tex.update();
  return tex;
}

function createSkyTexture(scene: Scene, world: WorldSpec): DynamicTexture {
  const tex = new DynamicTexture(`sky_tex_${world.id}`, { width: 256, height: 512 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, world.palette.skyTop);
  grad.addColorStop(0.55, world.palette.skyBottom);
  grad.addColorStop(0.8, world.palette.fog);
  grad.addColorStop(1, world.palette.skyTop);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Distant stars / atmospheric particles
  for (let i = 0; i < 120; i++) {
    const sx = (i * 73) % 256;
    const sy = (i * 41) % 250;
    const r = i % 7 === 0 ? 1.8 : 1.0;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + (i % 5) * 0.14})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Horizon glow band
  const horizon = ctx.createRadialGradient(128, 280, 10, 128, 280, 180);
  horizon.addColorStop(0, world.palette.accent + '66');
  horizon.addColorStop(1, 'transparent');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 160, 256, 220);

  tex.update();
  return tex;
}

function createProceduralEnvTexture(scene: Scene, world: WorldSpec): RawCubeTexture {
  const size = 16;
  const top = Color3.FromHexString(world.palette.sunColor);
  const mid = Color3.FromHexString(world.palette.accent);
  const bot = Color3.FromHexString(world.palette.groundBase);

  const makeFace = (mode: 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz') => {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      const v = y / (size - 1);
      for (let x = 0; x < size; x++) {
        const u = x / (size - 1);
        let c: Color3;
        if (mode === 'py') {
          c = Color3.Lerp(mid, top, 0.65);
        } else if (mode === 'ny') {
          c = bot.scale(0.8);
        } else {
          // Bright specular horizon band + studio key highlight
          const horizon = Math.exp(-Math.pow((v - 0.45) * 4.5, 2));
          const base = Color3.Lerp(top.scale(0.85), bot.scale(0.7), v);
          c = Color3.Lerp(base, mid.scale(1.15), horizon * 0.6);
          if ((mode === 'pz' || mode === 'px') && Math.hypot(u - 0.5, v - 0.3) < 0.35) {
            c = Color3.Lerp(c, new Color3(1, 1, 1), 0.45);
          }
        }
        const idx = (y * size + x) * 4;
        data[idx] = Math.min(255, Math.round(c.r * 255));
        data[idx + 1] = Math.min(255, Math.round(c.g * 255));
        data[idx + 2] = Math.min(255, Math.round(c.b * 255));
        data[idx + 3] = 255;
      }
    }
    return data;
  };

  const tex = new RawCubeTexture(
    scene,
    [makeFace('px'), makeFace('nx'), makeFace('py'), makeFace('ny'), makeFace('pz'), makeFace('nz')],
    size,
    Constants.TEXTUREFORMAT_RGBA,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
    true,
    false
  );
  return tex;
}

export function buildEnvironment(scene: Scene, world: WorldSpec): EnvironmentHandle {
  const root = new TransformNode(`env_${world.id}`, scene);
  const arenaRadius = 46;
  const obstacles: ArenaObstacle[] = [];
  const beacons: EnergyBeacon[] = [];
  const animatedRings: Mesh[] = [];
  const searchlights: Mesh[] = [];

  // Scene atmosphere & procedural PBR environment reflections
  scene.clearColor = Color4.FromHexString(world.palette.fog + 'ff');
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = Color3.FromHexString(world.palette.fog);
  scene.fogDensity = world.palette.fogDensity;

  if (scene.environmentTexture) {
    scene.environmentTexture.dispose();
  }
  const envTex = createProceduralEnvTexture(scene, world);
  scene.environmentTexture = envTex;
  scene.environmentIntensity = 1.05;

  // Lighting: sky hemisphere + key sun + cool/accent back rim light
  const hemi = new HemisphericLight(`hemi_${world.id}`, new Vector3(0, 1, 0), scene);
  hemi.diffuse = Color3.FromHexString(world.palette.ambient);
  hemi.groundColor = Color3.FromHexString(world.palette.groundBase).scale(0.65);
  hemi.intensity = 0.92;

  const sun = new DirectionalLight(`sun_${world.id}`, new Vector3(-0.45, -0.82, 0.35), scene);
  sun.position = new Vector3(38, 68, -28);
  sun.diffuse = Color3.FromHexString(world.palette.sunColor);
  sun.intensity = world.palette.sunIntensity;

  const rim = new DirectionalLight(`rim_${world.id}`, new Vector3(0.5, -0.35, -0.78), scene);
  rim.diffuse = Color3.FromHexString(world.palette.accent);
  rim.intensity = 0.72;

  const shadowGenerator = new ShadowGenerator(1024, sun);
  shadowGenerator.useBlurExponentialShadowMap = true;
  shadowGenerator.blurKernel = 16;

  // Sky dome
  const sky = MeshBuilder.CreateSphere(`sky_${world.id}`, { diameter: 340, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  const skyMat = new StandardMaterial(`sky_mat_${world.id}`, scene);
  skyMat.emissiveTexture = createSkyTexture(scene, world);
  skyMat.disableLighting = true;
  skyMat.fogEnabled = false;
  sky.material = skyMat;
  sky.parent = root;

  // Playable arena deck
  const ground = MeshBuilder.CreateDisc(`ground_${world.id}`, { radius: arenaRadius + 10, tessellation: 64 }, scene);
  ground.rotation.x = Math.PI / 2;
  ground.receiveShadows = true;
  const groundTex = createGroundTexture(scene, world);
  const gMat = new PBRMetallicRoughnessMaterial(`gmat_${world.id}`, scene);
  gMat.baseTexture = groundTex;
  gMat.emissiveTexture = groundTex;
  gMat.emissiveColor = Color3.FromHexString(world.palette.accent).scale(0.24);
  gMat.metallic = world.id === 'desert' ? 0.08 : 0.32;
  gMat.roughness = world.id === 'frozen' ? 0.25 : 0.55;
  ground.material = gMat;
  ground.parent = root;

  // Central heroic landing pad emblem
  const accentMat = new StandardMaterial(`env_accent_${world.id}`, scene);
  accentMat.diffuseColor = Color3.FromHexString(world.palette.accent);
  accentMat.emissiveColor = Color3.FromHexString(world.palette.accent).scale(1.4);

  const centerRing = MeshBuilder.CreateTorus('arena_center_ring', { diameter: 14, thickness: 0.26, tessellation: 48 }, scene);
  centerRing.position.y = 0.06;
  centerRing.material = accentMat;
  centerRing.parent = root;

  const outerRing = MeshBuilder.CreateTorus('arena_outer_ring', { diameter: arenaRadius * 2, thickness: 0.48, tessellation: 64 }, scene);
  outerRing.position.y = 0.14;
  outerRing.material = accentMat;
  outerRing.parent = root;

  // Subtle translucent energy boundary posts around the perimeter
  const postMat = new PBRMetallicRoughnessMaterial(`post_mat_${world.id}`, scene);
  postMat.baseColor = Color3.FromHexString(world.palette.buildingBase);
  postMat.metallic = 0.65;
  postMat.roughness = 0.35;

  const barrierMat = new StandardMaterial(`barrier_mat_${world.id}`, scene);
  barrierMat.diffuseColor = Color3.FromHexString(world.palette.accent);
  barrierMat.emissiveColor = Color3.FromHexString(world.palette.accent).scale(0.6);
  barrierMat.alpha = 0.12;

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const px = Math.cos(a) * arenaRadius;
    const pz = Math.sin(a) * arenaRadius;
    const post = MeshBuilder.CreateBox(`post_${i}`, { width: 1.4, height: 4.2, depth: 1.4 }, scene);
    post.position = new Vector3(px, 2.1, pz);
    post.rotation.y = -a;
    post.material = postMat;
    post.parent = root;

    const strip = MeshBuilder.CreateBox(`post_strip_${i}`, { width: 0.3, height: 3.4, depth: 1.5 }, scene);
    strip.position = new Vector3(px, 2.1, pz);
    strip.rotation.y = -a;
    strip.material = accentMat;
    strip.parent = root;
  }

  // Interior tactical pylons / ruins (for spatial depth & cover)
  const pylonCount = 4;
  for (let i = 0; i < pylonCount; i++) {
    const a = (i / pylonCount) * Math.PI * 2 + Math.PI / 4;
    const dist = 22;
    const ox = Math.cos(a) * dist;
    const oz = Math.sin(a) * dist;
    const h = world.id === 'desert' ? 5.5 : world.id === 'frozen' ? 7.2 : 4.8;

    const pylon = MeshBuilder.CreateCylinder(
      `pylon_${i}`,
      {
        height: h,
        diameterTop: world.id === 'frozen' ? 0.6 : 2.6,
        diameterBottom: 3.4,
        tessellation: 6,
      },
      scene
    );
    pylon.position = new Vector3(ox, h / 2, oz);
    pylon.material = postMat;
    pylon.parent = root;
    shadowGenerator.addShadowCaster(pylon);

    const halo = MeshBuilder.CreateTorus(`pylon_ring_${i}`, { diameter: 3.6, thickness: 0.16, tessellation: 18 }, scene);
    halo.position = new Vector3(ox, h * 0.72, oz);
    halo.material = accentMat;
    halo.parent = root;
    animatedRings.push(halo);

    obstacles.push({ x: ox, z: oz, radius: 2.3 });
  }

  // Surrounding distant skyline / towers / spires
  const bTex = createBuildingTexture(scene, world);
  const bMat = new PBRMetallicRoughnessMaterial(`bmat_${world.id}`, scene);
  bMat.baseTexture = bTex;
  bMat.emissiveTexture = bTex;
  bMat.emissiveColor = Color3.FromHexString(world.palette.buildingGlow).scale(0.45);
  bMat.metallic = 0.55;
  bMat.roughness = 0.4;

  const towerCount = 28;
  for (let i = 0; i < towerCount; i++) {
    const angle = (i / towerCount) * Math.PI * 2 + (i % 2 === 0 ? 0.03 : -0.04);
    const dist = 62 + ((i * 17) % 40);
    const height = 22 + ((i * 29) % 58);
    const width = 9 + ((i * 11) % 10);
    const depth = 9 + ((i * 7) % 10);

    const tower = world.id === 'frozen'
      ? MeshBuilder.CreateCylinder(`spire_${i}`, { height, diameterTop: 1.5, diameterBottom: width * 1.2, tessellation: 5 }, scene)
      : MeshBuilder.CreateBox(`tower_${i}`, { width, height, depth }, scene);

    tower.position = new Vector3(Math.cos(angle) * dist, height / 2 - 4, Math.sin(angle) * dist);
    tower.rotation.y = angle;
    tower.material = bMat;
    tower.parent = root;

    // Accent roof beacon / crown
    if (i % 3 === 0) {
      const cap = MeshBuilder.CreateBox(`cap_${i}`, { width: width * 0.9, height: 0.7, depth: depth * 0.9 }, scene);
      cap.position = new Vector3(Math.cos(angle) * dist, height - 3.6, Math.sin(angle) * dist);
      cap.rotation.y = angle;
      cap.material = accentMat;
      cap.parent = root;
    }

    // Dramatic searchlight shafts on hero landmarks
    if (i % 7 === 0) {
      const beam = MeshBuilder.CreateCylinder(`beam_${i}`, { height: 70, diameterTop: 6.5, diameterBottom: 0.6, tessellation: 12 }, scene);
      beam.position = new Vector3(Math.cos(angle) * dist, height + 24, Math.sin(angle) * dist);
      beam.material = barrierMat;
      beam.parent = root;
      searchlights.push(beam);
    }
  }

  // Floating orbital Command Ring high above the arena
  const skyRing = MeshBuilder.CreateTorus('orbital_ring', { diameter: 96, thickness: 0.65, tessellation: 64 }, scene);
  skyRing.position = new Vector3(0, 56, 0);
  skyRing.rotation.x = 0.08;
  skyRing.material = barrierMat;
  skyRing.parent = root;
  animatedRings.push(skyRing);

  const clearBeacons = () => {
    beacons.forEach((b) => {
      b.light.dispose();
      b.node.dispose();
    });
    beacons.length = 0;
  };

  const spawnBeacons = (count: number) => {
    clearBeacons();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.5;
      const dist = 16 + (i % 2) * 14;
      const pos = new Vector3(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
      const node = new TransformNode(`beacon_${i}`, scene);
      node.position = pos.clone();
      node.parent = root;

      const base = MeshBuilder.CreateCylinder(`b_base_${i}`, { height: 0.6, diameter: 2.8, tessellation: 8 }, scene);
      base.position.y = 0.3;
      base.material = postMat;
      base.parent = node;

      const crystalMat = new StandardMaterial(`b_cmat_${i}`, scene);
      crystalMat.diffuseColor = Color3.FromHexString('#fbbf24');
      crystalMat.emissiveColor = Color3.FromHexString('#f59e0b').scale(1.8);

      const crystal = MeshBuilder.CreatePolyhedron(`b_cry_${i}`, { type: 1, size: 0.72 }, scene);
      crystal.position.y = 2.0;
      crystal.material = crystalMat;
      crystal.parent = node;

      const ring = MeshBuilder.CreateTorus(`b_ring_${i}`, { diameter: 4.4, thickness: 0.14, tessellation: 28 }, scene);
      ring.position.y = 0.15;
      ring.material = crystalMat;
      ring.parent = node;

      const light = new PointLight(`b_light_${i}`, new Vector3(pos.x, 3.2, pos.z), scene);
      light.diffuse = Color3.FromHexString('#fbbf24');
      light.intensity = 18;
      light.range = 16;

      beacons.push({
        id: i,
        node,
        position: pos,
        crystal,
        ring,
        light,
        activated: false,
        progress: 0,
      });
    }
  };

  return {
    arenaRadius,
    obstacles,
    beacons,
    shadowGenerator,
    spawnBeacons,
    update: (time, dt) => {
      animatedRings.forEach((r, idx) => {
        r.rotation.y += dt * (idx === animatedRings.length - 1 ? 0.06 : 0.45);
      });
      searchlights.forEach((beam, idx) => {
        beam.rotation.z = Math.sin(time * 0.4 + idx) * 0.25;
      });
      beacons.forEach((b, idx) => {
        b.crystal.rotation.y += dt * (b.activated ? 2.8 : 1.3);
        b.crystal.position.y = 2.0 + Math.sin(time * 2.5 + idx) * 0.25;
        b.ring.scaling.setAll(b.activated ? 1.15 : 0.95 + Math.sin(time * 3 + idx) * 0.08);
      });
    },
    dispose: () => {
      clearBeacons();
      root.dispose();
      hemi.dispose();
      sun.dispose();
      rim.dispose();
      shadowGenerator.dispose();
    },
  };
}
