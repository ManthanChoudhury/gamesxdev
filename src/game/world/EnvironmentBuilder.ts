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
import type { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import { Scene } from '@babylonjs/core/scene';
import type { WorldSpec } from '../types';
import { disposeHierarchyWithMaterials } from '../utils/dispose';
import { EnvironmentImpactSystem } from './EnvironmentImpactSystem';
import { EnvironmentDestructionSystem, type EnvironmentDamageCategory } from './EnvironmentDestructionSystem';
import {
  applyCelOutline,
  createAnimeGlowLayer,
  createBiomeWeather,
  type GraphicsQuality,
} from '../vfx/AnimeStyle';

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

export interface EnergonCrate {
  id: number;
  mesh: Mesh;
  position: Vector3;
  hp: number;
  alive: boolean;
}

export interface EnvironmentHandle {
  arenaRadius: number;
  obstacles: ArenaObstacle[];
  beacons: EnergyBeacon[];
  crates: EnergonCrate[];
  shadowGenerator: ShadowGenerator;
  impact: (position: Vector3, radius?: number, intensity?: number) => void;
  damage: (position: Vector3, radius: number, amount: number, category?: EnvironmentDamageCategory) => number;
  update: (time: number, dt: number) => void;
  spawnBeacons: (count: number) => void;
  spawnCrates: (count?: number) => void;
  dispose: () => void;
}

function createGroundTexture(scene: Scene, world: WorldSpec): DynamicTexture {
  const tex = new DynamicTexture(`ground_tex_${world.id}`, { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = world.palette.groundBase;
  ctx.fillRect(0, 0, 512, 512);

  if (world.id === 'desert') {
    // Wind-carved sandstone striations
    for (let y = 0; y < 512; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? 'rgba(255,210,120,0.08)' : 'rgba(60,30,10,0.12)';
      ctx.fillRect(0, y, 512, 8);
    }
  } else if (world.id === 'frozen') {
    // Crystalline glacier fracture lines
    ctx.strokeStyle = 'rgba(180,245,255,0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 89) % 512, 0);
      ctx.lineTo(((i * 173) + 120) % 512, 512);
      ctx.stroke();
    }
  } else {
    // Anime sci-fi panel tiles
    const tile = 64;
    for (let y = 0; y < 512; y += tile) {
      for (let x = 0; x < 512; x += tile) {
        const shade = ((x * 7 + y * 13) % 19) - 9;
        ctx.fillStyle = shade > 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.1)';
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      }
    }
  }

  // Crisp seam lines
  ctx.strokeStyle = 'rgba(0,0,0,0.34)';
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

  // Glowing accent conduits
  ctx.strokeStyle = world.palette.groundGrid;
  ctx.globalAlpha = 0.34;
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

  for (let y = 16; y < 500; y += 26) {
    for (let x = 14; x < 242; x += 30) {
      const lit = ((x * 3 + y * 5) % 11) > 4;
      ctx.fillStyle = lit ? world.palette.buildingGlow : 'rgba(255,255,255,0.06)';
      ctx.globalAlpha = lit ? 0.62 + ((x + y) % 5) * 0.08 : 0.3;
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
  grad.addColorStop(0.52, world.palette.skyBottom);
  grad.addColorStop(0.78, world.palette.fog);
  grad.addColorStop(1, world.palette.skyTop);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Crisp anime cel clouds / star bands
  for (let i = 0; i < 140; i++) {
    const sx = (i * 73) % 256;
    const sy = (i * 41) % 250;
    const r = i % 7 === 0 ? 2.1 : 1.0;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + (i % 5) * 0.14})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Horizon anime sun/rift halo
  const horizon = ctx.createRadialGradient(128, 270, 8, 128, 270, 175);
  horizon.addColorStop(0, world.palette.accent + '88');
  horizon.addColorStop(0.5, world.palette.accent + '28');
  horizon.addColorStop(1, 'transparent');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 140, 256, 250);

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
          c = Color3.Lerp(mid, top, 0.7);
        } else if (mode === 'ny') {
          c = bot.scale(0.8);
        } else {
          const horizon = Math.exp(-Math.pow((v - 0.45) * 4.5, 2));
          const base = Color3.Lerp(top.scale(0.88), bot.scale(0.68), v);
          c = Color3.Lerp(base, mid.scale(1.18), horizon * 0.65);
          if ((mode === 'pz' || mode === 'px') && Math.hypot(u - 0.5, v - 0.3) < 0.35) {
            c = Color3.Lerp(c, new Color3(1, 1, 1), 0.48);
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

  return new RawCubeTexture(
    scene,
    [makeFace('px'), makeFace('nx'), makeFace('py'), makeFace('ny'), makeFace('pz'), makeFace('nz')],
    size,
    Constants.TEXTUREFORMAT_RGBA,
    Constants.TEXTURETYPE_UNSIGNED_BYTE,
    true,
    false
  );
}

export function buildEnvironment(
  scene: Scene,
  world: WorldSpec,
  quality: GraphicsQuality = 'high'
): EnvironmentHandle {
  const root = new TransformNode(`env_${world.id}`, scene);
  const impactSystem = new EnvironmentImpactSystem(scene, Color3.FromHexString(world.palette.accent), quality);
  const destructionSystem = new EnvironmentDestructionSystem(scene, world.id, quality, Color3.FromHexString(world.palette.accent));
  const arenaRadius = 46;
  const obstacles: ArenaObstacle[] = [];
  const beacons: EnergyBeacon[] = [];
  const crates: EnergonCrate[] = [];
  const animatedRings: Mesh[] = [];
  const floaters: Array<{ mesh: Mesh; baseY: number; phase: number }> = [];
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
  scene.environmentIntensity = 1.08;

  // Tuned Anime Glow Layer + Weather Particles
  const glowLayer = createAnimeGlowLayer(scene, quality);
  const weather: ParticleSystem | null = createBiomeWeather(scene, world.id, quality);

  // Lighting: sky hemisphere + key sun + anime accent back rim light
  const hemi = new HemisphericLight(`hemi_${world.id}`, new Vector3(0, 1, 0), scene);
  hemi.diffuse = Color3.FromHexString(world.palette.ambient);
  hemi.groundColor = Color3.FromHexString(world.palette.groundBase).scale(0.65);
  hemi.intensity = 0.94;

  const sun = new DirectionalLight(`sun_${world.id}`, new Vector3(-0.45, -0.82, 0.35), scene);
  sun.position = new Vector3(38, 68, -28);
  sun.diffuse = Color3.FromHexString(world.palette.sunColor);
  sun.intensity = world.palette.sunIntensity;

  const rim = new DirectionalLight(`rim_${world.id}`, new Vector3(0.5, -0.35, -0.78), scene);
  rim.diffuse = Color3.FromHexString(world.palette.accent);
  rim.intensity = 0.85;

  const shadowMapSize = quality === 'high' ? 1024 : 512;
  const shadowGenerator = new ShadowGenerator(shadowMapSize, sun);
  shadowGenerator.useBlurExponentialShadowMap = quality === 'high';
  shadowGenerator.blurKernel = 14;

  // Sky dome
  const sky = MeshBuilder.CreateSphere(`sky_${world.id}`, { diameter: 360, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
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
  gMat.metallic = world.id === 'desert' ? 0.08 : 0.34;
  gMat.roughness = world.id === 'frozen' ? 0.2 : 0.52;
  ground.material = gMat;
  ground.parent = root;

  const accentMat = new StandardMaterial(`env_accent_${world.id}`, scene);
  accentMat.diffuseColor = Color3.FromHexString(world.palette.accent);
  accentMat.emissiveColor = Color3.FromHexString(world.palette.accent).scale(1.65);

  const postMat = new PBRMetallicRoughnessMaterial(`post_mat_${world.id}`, scene);
  postMat.baseColor = Color3.FromHexString(world.palette.buildingBase);
  postMat.metallic = 0.65;
  postMat.roughness = 0.34;

  const barrierMat = new StandardMaterial(`barrier_mat_${world.id}`, scene);
  barrierMat.diffuseColor = Color3.FromHexString(world.palette.accent);
  barrierMat.emissiveColor = Color3.FromHexString(world.palette.accent).scale(0.65);
  barrierMat.alpha = 0.14;

  // Arena rings
  const centerRing = MeshBuilder.CreateTorus('arena_center_ring', { diameter: 14, thickness: 0.28, tessellation: 48 }, scene);
  centerRing.position.y = 0.06;
  centerRing.material = accentMat;
  centerRing.parent = root;

  const outerRing = MeshBuilder.CreateTorus('arena_outer_ring', { diameter: arenaRadius * 2, thickness: 0.52, tessellation: 64 }, scene);
  outerRing.position.y = 0.15;
  outerRing.material = accentMat;
  outerRing.parent = root;

  // Perimeter energy posts
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const px = Math.cos(a) * arenaRadius;
    const pz = Math.sin(a) * arenaRadius;
    const postRoot = new TransformNode(`destructible_post_${i}`, scene);
    postRoot.position.set(px, 0, pz);
    postRoot.rotation.y = -a;
    postRoot.parent = root;
    const post = MeshBuilder.CreateBox(`post_${i}`, { width: 1.4, height: 4.5, depth: 1.4 }, scene);
    post.position.y = 2.25;
    post.parent = postRoot;
    const strip = MeshBuilder.CreateBox(`post_strip_${i}`, { width: 0.32, height: 3.6, depth: 1.52 }, scene);
    strip.position.y = 2.25;
    strip.parent = postRoot;
    destructionSystem.register({
      id: `${world.id}_perimeter_post_${i}`,
      root: postRoot,
      parts: [post, strip],
      maxHealth: world.id === 'fortress' ? 190 : world.id === 'final' ? 180 : 145,
      resistance: world.id === 'fortress' ? 1.15 : 0.9,
      radius: 1.6,
      baseColor: Color3.FromHexString(world.palette.buildingBase),
      accentColor: Color3.FromHexString(world.palette.accent),
    });
    if (quality !== 'performance') {
      shadowGenerator.addShadowCaster(post);
      shadowGenerator.addShadowCaster(strip);
    }
  }

  // Interior tactical cover pylons styled per biome
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const dist = 22;
    const ox = Math.cos(a) * dist;
    const oz = Math.sin(a) * dist;
    const h = world.id === 'desert' ? 5.8 : world.id === 'frozen' ? 8.0 : world.id === 'fortress' ? 6.4 : 4.8;

    const structureRoot = new TransformNode(`destructible_pylon_${i}`, scene);
    structureRoot.position.set(ox, 0, oz);
    structureRoot.parent = root;
    const structureParts: Mesh[] = [];
    const addPart = (part: Mesh, y: number) => {
      part.position.y = y;
      part.parent = structureRoot;
      structureParts.push(part);
      if (quality !== 'performance') shadowGenerator.addShadowCaster(part);
    };

    // Distinct silhouettes and construction language for each biome.
    if (world.id === 'earth') {
      addPart(MeshBuilder.CreateBox(`earth_pylon_base_${i}`, { width: 3.3, height: 0.8, depth: 3.3 }, scene), 0.4);
      addPart(MeshBuilder.CreateBox(`earth_pylon_core_${i}`, { width: 1.65, height: h - 1.0, depth: 1.65 }, scene), h / 2);
      addPart(MeshBuilder.CreateBox(`earth_pylon_cap_${i}`, { width: 2.35, height: 0.55, depth: 2.35 }, scene), h - 0.28);
    } else if (world.id === 'desert') {
      addPart(MeshBuilder.CreateCylinder(`desert_pylon_base_${i}`, { height: 0.9, diameterTop: 3.3, diameterBottom: 3.8, tessellation: 4 }, scene), 0.45);
      addPart(MeshBuilder.CreateCylinder(`desert_pylon_core_${i}`, { height: h - 1.0, diameterTop: 1.9, diameterBottom: 3.3, tessellation: 4 }, scene), h / 2);
      addPart(MeshBuilder.CreateCylinder(`desert_pylon_cap_${i}`, { height: 0.7, diameterTop: 2.5, diameterBottom: 1.9, tessellation: 4 }, scene), h - 0.35);
    } else if (world.id === 'frozen') {
      addPart(MeshBuilder.CreateCylinder(`frozen_pylon_base_${i}`, { height: 0.75, diameter: 3.1, tessellation: 6 }, scene), 0.38);
      const crystal = MeshBuilder.CreatePolyhedron(`frozen_pylon_crystal_${i}`, { type: 1, size: 1.65 }, scene);
      crystal.scaling.y = 1.55;
      addPart(crystal, h * 0.52);
      const tip = MeshBuilder.CreatePolyhedron(`frozen_pylon_tip_${i}`, { type: 1, size: 0.8 }, scene);
      tip.scaling.y = 1.8;
      addPart(tip, h - 0.35);
    } else if (world.id === 'fortress') {
      addPart(MeshBuilder.CreateBox(`fortress_pylon_base_${i}`, { width: 3.5, height: 0.9, depth: 3.5 }, scene), 0.45);
      addPart(MeshBuilder.CreateBox(`fortress_pylon_core_${i}`, { width: 2.55, height: h - 1.1, depth: 2.55 }, scene), h / 2);
      addPart(MeshBuilder.CreateCylinder(`fortress_pylon_crown_${i}`, { height: 1.0, diameterTop: 0.45, diameterBottom: 2.9, tessellation: 4 }, scene), h - 0.5);
    } else if (world.id === 'galactic') {
      addPart(MeshBuilder.CreateCylinder(`galactic_pylon_base_${i}`, { height: 0.7, diameter: 3.0, tessellation: 12 }, scene), 0.35);
      addPart(MeshBuilder.CreateCylinder(`galactic_pylon_core_${i}`, { height: h - 0.8, diameterTop: 1.25, diameterBottom: 2.0, tessellation: 8 }, scene), h / 2);
      const ringPart = MeshBuilder.CreateTorus(`galactic_pylon_ring_${i}`, { diameter: 3.7, thickness: 0.2, tessellation: 20 }, scene);
      addPart(ringPart, h * 0.72);
    } else {
      addPart(MeshBuilder.CreateBox(`final_pylon_base_${i}`, { width: 3.0, height: 0.7, depth: 3.0 }, scene), 0.35);
      const monolith = MeshBuilder.CreatePolyhedron(`final_pylon_monolith_${i}`, { type: 1, size: 1.65 }, scene);
      monolith.scaling.y = 1.85;
      addPart(monolith, h * 0.53);
      const shard = MeshBuilder.CreatePolyhedron(`final_pylon_shard_${i}`, { type: 2, size: 0.9 }, scene);
      shard.rotation.z = 0.35;
      addPart(shard, h - 0.25);
    }

    const baseColor = Color3.FromHexString(
      world.id === 'earth' ? '#334155' :
      world.id === 'desert' ? '#b98b55' :
      world.id === 'frozen' ? '#a8e6f2' :
      world.id === 'fortress' ? '#30202d' :
      world.id === 'galactic' ? '#334155' : '#4338ca'
    );
    destructionSystem.register({
      id: `${world.id}_cover_${i}`,
      root: structureRoot,
      parts: structureParts,
      maxHealth: world.id === 'fortress' ? 270 : world.id === 'final' ? 255 : world.id === 'desert' ? 235 : 195,
      resistance: world.id === 'fortress' ? 1.2 : world.id === 'desert' ? 1.12 : 1,
      radius: 3.0,
      baseColor,
      accentColor: Color3.FromHexString(world.palette.accent),
    });

    obstacles.push({ x: ox, z: oz, radius: 2.3 });
  }

  // Mid-range biome landmark sections: intentionally placed within combat reach.
  // These multi-part structures let heavy attacks visibly break world architecture,
  // while the far skyline remains a lightweight backdrop.
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2 + Math.PI / 12;
    const distance = 35.5;
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    const height = world.id === 'frozen' ? 9.5 : world.id === 'fortress' ? 8.5 : 7.5;
    const landmarkRoot = new TransformNode(`destructible_landmark_${i}`, scene);
    landmarkRoot.position.set(x, 0, z);
    landmarkRoot.rotation.y = -angle;
    landmarkRoot.parent = root;
    const parts: Mesh[] = [];
    const addLandmarkPart = (mesh: Mesh, y: number, offsetX = 0, offsetZ = 0) => {
      mesh.position.set(offsetX, y, offsetZ);
      mesh.parent = landmarkRoot;
      parts.push(mesh);
      if (quality !== 'performance') shadowGenerator.addShadowCaster(mesh);
    };

    if (world.id === 'earth') {
      addLandmarkPart(MeshBuilder.CreateBox(`earth_landmark_base_${i}`, { width: 4.8, height: 0.9, depth: 2.8 }, scene), 0.45);
      addLandmarkPart(MeshBuilder.CreateBox(`earth_landmark_facade_${i}`, { width: 3.8, height: height, depth: 1.0 }, scene), height / 2 + 0.8);
      addLandmarkPart(MeshBuilder.CreateBox(`earth_landmark_sign_${i}`, { width: 2.6, height: 0.65, depth: 0.28 }, scene), height * 0.72, 0, -0.62);
    } else if (world.id === 'desert') {
      addLandmarkPart(MeshBuilder.CreateCylinder(`desert_landmark_plinth_${i}`, { height: 1.0, diameterTop: 4.0, diameterBottom: 4.8, tessellation: 4 }, scene), 0.5);
      const obelisk = MeshBuilder.CreateCylinder(`desert_landmark_obelisk_${i}`, { height, diameterTop: 0.55, diameterBottom: 2.8, tessellation: 4 }, scene);
      obelisk.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
      addLandmarkPart(obelisk, height / 2 + 0.8);
      addLandmarkPart(MeshBuilder.CreateBox(`desert_landmark_inscription_${i}`, { width: 1.9, height: 2.2, depth: 0.18 }, scene), height * 0.55, 0, -1.1);
    } else if (world.id === 'frozen') {
      addLandmarkPart(MeshBuilder.CreateCylinder(`frozen_landmark_base_${i}`, { height: 0.8, diameter: 4.0, tessellation: 6 }, scene), 0.4);
      const crystal = MeshBuilder.CreatePolyhedron(`frozen_landmark_crystal_${i}`, { type: 1, size: 2.1 }, scene);
      crystal.scaling.y = 2.0;
      addLandmarkPart(crystal, height * 0.58);
      const shard = MeshBuilder.CreatePolyhedron(`frozen_landmark_shard_${i}`, { type: 1, size: 1.0 }, scene);
      shard.scaling.y = 1.6;
      shard.rotation.z = 0.38;
      addLandmarkPart(shard, height + 1.5, 1.25, 0);
    } else if (world.id === 'fortress') {
      addLandmarkPart(MeshBuilder.CreateBox(`fortress_landmark_base_${i}`, { width: 4.8, height: 1.0, depth: 4.0 }, scene), 0.5);
      addLandmarkPart(MeshBuilder.CreateBox(`fortress_landmark_buttress_${i}`, { width: 3.2, height, depth: 2.8 }, scene), height / 2 + 0.8);
      const crown = MeshBuilder.CreateCylinder(`fortress_landmark_crown_${i}`, { height: 1.8, diameterTop: 0.35, diameterBottom: 3.2, tessellation: 4 }, scene);
      addLandmarkPart(crown, height + 1.8);
    } else if (world.id === 'galactic') {
      addLandmarkPart(MeshBuilder.CreateCylinder(`galactic_landmark_base_${i}`, { height: 0.8, diameter: 4.0, tessellation: 12 }, scene), 0.4);
      addLandmarkPart(MeshBuilder.CreateBox(`galactic_landmark_pylon_${i}`, { width: 1.8, height, depth: 1.8 }, scene), height / 2 + 0.8);
      const ring = MeshBuilder.CreateTorus(`galactic_landmark_ring_${i}`, { diameter: 4.2, thickness: 0.24, tessellation: 20 }, scene);
      addLandmarkPart(ring, height * 0.7);
    } else {
      addLandmarkPart(MeshBuilder.CreateBox(`final_landmark_base_${i}`, { width: 4.0, height: 0.8, depth: 4.0 }, scene), 0.4);
      const monolith = MeshBuilder.CreatePolyhedron(`final_landmark_monolith_${i}`, { type: 1, size: 2.0 }, scene);
      monolith.scaling.y = 2.0;
      addLandmarkPart(monolith, height * 0.58);
      const shard = MeshBuilder.CreatePolyhedron(`final_landmark_shard_${i}`, { type: 2, size: 1.0 }, scene);
      shard.rotation.set(0.35, 0.4, -0.5);
      addLandmarkPart(shard, height + 1.1, 1.4, 0);
    }

    destructionSystem.register({
      id: `${world.id}_landmark_section_${i}`,
      root: landmarkRoot,
      parts,
      maxHealth: world.id === 'fortress' ? 360 : world.id === 'final' ? 340 : 310,
      resistance: world.id === 'fortress' ? 1.35 : world.id === 'desert' ? 1.2 : 1.1,
      radius: 3.8,
      baseColor: Color3.FromHexString(world.palette.buildingBase),
      accentColor: Color3.FromHexString(world.palette.accent),
    });
    obstacles.push({ x, z, radius: 2.8 });
  }

  // --- World-Unique Horizon Architecture & Landmarks ---
  const bTex = createBuildingTexture(scene, world);
  const bMat = new PBRMetallicRoughnessMaterial(`bmat_${world.id}`, scene);
  bMat.baseTexture = bTex;
  bMat.emissiveTexture = bTex;
  bMat.emissiveColor = Color3.FromHexString(world.palette.buildingGlow).scale(0.45);
  bMat.metallic = 0.52;
  bMat.roughness = 0.4;

  if (world.id === 'desert') {
    // Colossal stepped pyramid temple + tilted obelisks
    const pyramid = MeshBuilder.CreateCylinder('desert_pyramid', { height: 48, diameterTop: 6, diameterBottom: 74, tessellation: 4 }, scene);
    pyramid.position = new Vector3(0, 22, 92);
    pyramid.rotation.y = Math.PI / 4;
    pyramid.material = postMat;
    pyramid.parent = root;
    applyCelOutline(pyramid, 0.14);

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const dist = 66 + (i % 3) * 14;
      const ob = MeshBuilder.CreateCylinder(`obelisk_${i}`, { height: 22 + (i % 4) * 12, diameterTop: 1.4, diameterBottom: 8, tessellation: 4 }, scene);
      ob.position = new Vector3(Math.cos(a) * dist, 10, Math.sin(a) * dist);
      ob.rotation.z = ((i % 3) - 1) * 0.16;
      ob.material = bMat;
      ob.parent = root;
    }
  } else if (world.id === 'frozen') {
    // Crystalline glacier spires + overhead aurora ribbon rings
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const dist = 62 + ((i * 19) % 34);
      const h = 24 + ((i * 23) % 52);
      const spire = MeshBuilder.CreateCylinder(`spire_${i}`, { height: h, diameterTop: 0.8, diameterBottom: 11, tessellation: 5 }, scene);
      spire.position = new Vector3(Math.cos(a) * dist, h / 2 - 4, Math.sin(a) * dist);
      spire.rotation.z = Math.sin(i) * 0.12;
      spire.material = bMat;
      spire.parent = root;
    }
    const aurora = MeshBuilder.CreateTorus('frozen_aurora', { diameter: 118, thickness: 1.6, tessellation: 64 }, scene);
    aurora.position = new Vector3(0, 48, 22);
    aurora.rotation.x = 0.25;
    aurora.rotation.z = 0.18;
    aurora.material = accentMat;
    aurora.parent = root;
    animatedRings.push(aurora);
  } else if (world.id === 'fortress') {
    // Glowing lava moat ring + jagged obsidian citadel bastions
    const lavaMat = new StandardMaterial('lava_moat', scene);
    lavaMat.diffuseColor = Color3.FromHexString('#f97316');
    lavaMat.emissiveColor = Color3.FromHexString('#ef4444').scale(2.2);
    const moat = MeshBuilder.CreateTorus('fortress_moat', { diameter: 110, thickness: 6.5, tessellation: 48 }, scene);
    moat.position.y = -0.35;
    moat.material = lavaMat;
    moat.parent = root;

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const dist = 68;
      const h = i % 2 === 0 ? 52 : 34;
      const wall = MeshBuilder.CreateBox(`fwall_${i}`, { width: 12, height: h, depth: 12 }, scene);
      wall.position = new Vector3(Math.cos(a) * dist, h / 2 - 4, Math.sin(a) * dist);
      wall.rotation.y = a;
      wall.material = postMat;
      wall.parent = root;
      const crown = MeshBuilder.CreateCylinder(`fcrown_${i}`, { height: 10, diameterTop: 0.4, diameterBottom: 9, tessellation: 4 }, scene);
      crown.position = new Vector3(Math.cos(a) * dist, h + 1, Math.sin(a) * dist);
      crown.material = accentMat;
      crown.parent = root;
    }
  } else if (world.id === 'galactic') {
    // Colossal glowing orbital warp gate + floating star-deck rings
    const warpGate = MeshBuilder.CreateTorus('warp_gate', { diameter: 66, thickness: 3.2, tessellation: 64 }, scene);
    warpGate.position = new Vector3(0, 34, 86);
    warpGate.material = accentMat;
    warpGate.parent = root;
    animatedRings.push(warpGate);

    const innerGate = MeshBuilder.CreateTorus('warp_inner', { diameter: 52, thickness: 1.2, tessellation: 48 }, scene);
    innerGate.position = new Vector3(0, 34, 86);
    innerGate.material = barrierMat;
    innerGate.parent = root;
    animatedRings.push(innerGate);

    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const gantry = MeshBuilder.CreateBox(`gantry_${i}`, { width: 6, height: 18 + (i % 3) * 14, depth: 8 }, scene);
      gantry.position = new Vector3(Math.cos(a) * 68, 8, Math.sin(a) * 68);
      gantry.rotation.y = a;
      gantry.material = bMat;
      gantry.parent = root;
    }
  } else if (world.id === 'final') {
    // Giant cracked celestial halo + floating shattered rift monoliths
    const halo = MeshBuilder.CreateTorus('final_halo', { diameter: 102, thickness: 2.2, tessellation: 64 }, scene);
    halo.position = new Vector3(0, 44, 0);
    halo.rotation.x = 0.22;
    halo.material = accentMat;
    halo.parent = root;
    animatedRings.push(halo);

    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const dist = 56 + (i % 3) * 14;
      const baseY = 14 + (i % 5) * 8;
      const shard = MeshBuilder.CreatePolyhedron(`shard_${i}`, { type: 1, size: 5.2 + (i % 3) * 2 }, scene);
      shard.position = new Vector3(Math.cos(a) * dist, baseY, Math.sin(a) * dist);
      shard.material = bMat;
      shard.parent = root;
      floaters.push({ mesh: shard, baseY, phase: i * 0.8 });
    }
  } else {
    // Earth: Neo City — skyline skyscrapers + holo overpass arches + soaring sky beams
    for (let i = 0; i < 28; i++) {
      const angle = (i / 28) * Math.PI * 2 + (i % 2 === 0 ? 0.03 : -0.04);
      const dist = 62 + ((i * 17) % 38);
      const height = 24 + ((i * 29) % 60);
      const width = 9 + ((i * 11) % 10);
      const depth = 9 + ((i * 7) % 10);
      const tower = MeshBuilder.CreateBox(`tower_${i}`, { width, height, depth }, scene);
      tower.position = new Vector3(Math.cos(angle) * dist, height / 2 - 4, Math.sin(angle) * dist);
      tower.rotation.y = angle;
      tower.material = bMat;
      tower.parent = root;

      if (i % 3 === 0) {
        const cap = MeshBuilder.CreateBox(`cap_${i}`, { width: width * 0.9, height: 0.8, depth: depth * 0.9 }, scene);
        cap.position = new Vector3(Math.cos(angle) * dist, height - 3.6, Math.sin(angle) * dist);
        cap.rotation.y = angle;
        cap.material = accentMat;
        cap.parent = root;
      }
      if (i % 7 === 0) {
        const beam = MeshBuilder.CreateCylinder(`beam_${i}`, { height: 74, diameterTop: 7, diameterBottom: 0.6, tessellation: 12 }, scene);
        beam.position = new Vector3(Math.cos(angle) * dist, height + 24, Math.sin(angle) * dist);
        beam.material = barrierMat;
        beam.parent = root;
        searchlights.push(beam);
      }
    }
  }

  // Orbital Command Ring high above the arena
  const skyRing = MeshBuilder.CreateTorus('orbital_ring', { diameter: 96, thickness: 0.65, tessellation: 64 }, scene);
  skyRing.position = new Vector3(0, 56, 0);
  skyRing.rotation.x = 0.08;
  skyRing.material = barrierMat;
  skyRing.parent = root;
  animatedRings.push(skyRing);

  // Freeze world matrices on static environment geometry to eliminate redundant per-frame matrix math.
  const dynamicMeshes = new Set<Mesh>([
    ...animatedRings,
    ...floaters.map((f) => f.mesh),
    ...searchlights,
    ...destructionSystem.getMeshes(),
  ]);
  for (const m of root.getChildMeshes(false)) {
    if (m instanceof Mesh && !dynamicMeshes.has(m)) {
      m.freezeWorldMatrix();
    }
  }
  sky.doNotSyncBoundingInfo = true;

  let activeCrateMat: StandardMaterial | null = null;

  const clearBeacons = () => {
    beacons.forEach((b) => {
      b.crystal.material?.dispose();
      b.light.dispose();
      b.node.dispose();
    });
    beacons.length = 0;
  };

  const clearCrates = () => {
    crates.forEach((c) => c.mesh.dispose());
    crates.length = 0;
    if (activeCrateMat) {
      activeCrateMat.dispose();
      activeCrateMat = null;
    }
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
      crystalMat.emissiveColor = Color3.FromHexString('#f59e0b').scale(2.0);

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

      beacons.push({ id: i, node, position: pos, crystal, ring, light, activated: false, progress: 0 });
    }
  };

  const spawnCrates = (count = 5) => {
    clearCrates();
    const crateMat = new StandardMaterial(`crate_mat_${world.id}`, scene);
    crateMat.diffuseColor = Color3.FromHexString('#0ea5e9');
    crateMat.emissiveColor = Color3.FromHexString('#38bdf8').scale(1.2);
    activeCrateMat = crateMat;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + 0.3;
      const dist = 12 + (i % 2) * 16;
      const pos = new Vector3(Math.cos(a) * dist, 0.85, Math.sin(a) * dist);
      const box = MeshBuilder.CreateBox(`ecrate_${i}`, { size: 1.55 }, scene);
      box.position.copyFrom(pos);
      box.rotation.y = a;
      box.material = crateMat;
      box.parent = root;
      if (quality !== 'performance') {
        applyCelOutline(box, 0.06, '#05080f');
      }
      crates.push({ id: i, mesh: box, position: pos, hp: 30, alive: true });
    }
  };

  return {
    arenaRadius,
    obstacles,
    beacons,
    crates,
    shadowGenerator,
    impact: (position, radius, intensity) => impactSystem.impact(position, radius, intensity),
    damage: (position, radius, amount, category) => destructionSystem.damage(position, radius, amount, category),
    spawnBeacons,
    spawnCrates,
    update: (time, dt) => {
      destructionSystem.update(dt);
      animatedRings.forEach((r, idx) => {
        r.rotation.y += dt * (idx === animatedRings.length - 1 ? 0.06 : 0.42);
      });
      floaters.forEach((f) => {
        f.mesh.position.y = f.baseY + Math.sin(time * 0.9 + f.phase) * 2.2;
        f.mesh.rotation.y += dt * 0.22;
      });
      searchlights.forEach((beam, idx) => {
        beam.rotation.z = Math.sin(time * 0.4 + idx) * 0.25;
      });
      beacons.forEach((b, idx) => {
        b.crystal.rotation.y += dt * (b.activated ? 2.8 : 1.3);
        b.crystal.position.y = 2.0 + Math.sin(time * 2.5 + idx) * 0.25;
        b.ring.scaling.setAll(b.activated ? 1.15 : 0.95 + Math.sin(time * 3 + idx) * 0.08);
      });
      crates.forEach((c, idx) => {
        if (c.alive) c.mesh.position.y = 0.82 + Math.sin(time * 2.2 + idx) * 0.08;
      });
    },
    dispose: () => {
      clearBeacons();
      clearCrates();
      impactSystem.dispose();
      destructionSystem.dispose();
      weather?.dispose();
      glowLayer?.dispose();
      disposeHierarchyWithMaterials(root, { disposeTextures: true });
      if (scene.environmentTexture === envTex) {
        scene.environmentTexture = null;
      }
      envTex.dispose();
      hemi.dispose();
      sun.dispose();
      rim.dispose();
      shadowGenerator.dispose();
    },
  };
}
