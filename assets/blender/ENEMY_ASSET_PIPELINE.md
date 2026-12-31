# Enemy GLB Asset Pipeline

## Generate the custom enemy rigs

Run from the repository root with Blender 4.0 or newer:

```bash
blender --background --python assets/blender/build_enemy_assets.py
```

The generator creates:

- `public/models/enemies/trooper.glb`
- `public/models/enemies/brute.glb`
- `public/models/enemies/blaster.glb`
- `public/models/enemies/assassin.glb`
- `public/models/enemies/shield.glb`
- `public/models/enemies/berserker.glb`
- `public/models/enemies/commander.glb`
- `public/models/enemies/flyer.glb`
- `public/models/enemies/specialist.glb`
- `public/models/enemies/miniboss.glb`
- `public/models/enemies/boss.glb`
- `public/models/enemies/finalboss.glb`

It also writes `manifest.json` describing the available enemy models and animation states. The current repository does not contain these generated GLB binaries yet; the script must be run in a Blender-equipped environment to create and validate them.

## Rig and animation contract

All assets use a consistent armature naming scheme. Humanoid rigs include `root`, `spine`, `head`, `upper_arm.L/R`, `forearm.L/R`, `thigh.L/R`, and `shin.L/R`. The flyer uses `root`, `spine`, `head`, and `wing.L/R`.

Animation actions are exported as independently named clips:

- `idle`
- `walk`
- `run`
- `attack`
- `heavy_attack`
- `hit_reaction`
- `stagger`
- `block`
- `dodge`
- `death`

The runtime adapter in `src/game/entities/EnemyGLBRig.ts` resolves these names through aliases, caches the source `AssetContainer` per Babylon scene, and clones animated rigs per enemy. `GameEngine` reads `manifest.json`, loads only listed models, switches to the GLB rig after a successful load, and retains the procedural meshes if the manifest is empty or any asset fails to load. The committed manifest is intentionally empty until the Blender generator has been run.

## Validation after generation

For each exported file:

1. Open it in Blender or a glTF viewer and verify the complete silhouette and materials.
2. Confirm the armature deforms all armor and weapon parts.
3. Confirm all ten animation actions export as separate AnimationGroups.
4. Check scale, forward axis and ground contact against the procedural enemies.
5. Test representative assets in Babylon.js before enabling them in production enemy spawns.
