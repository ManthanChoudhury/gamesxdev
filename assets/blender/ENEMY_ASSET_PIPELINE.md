# Enemy GLB Asset Pipeline

## Generated enemy models

The checked-in enemy models are generated with Blender 4.0+:

```bash
blender --background --python assets/blender/build_enemy_assets.py
```

The generator creates twelve archetypes in `public/models/enemies/`: trooper, brute, blaster, assassin, shield, berserker, commander, flyer, specialist, miniboss, boss and finalboss. It writes `manifest.json` after exporting the GLBs.

Meshes use layered armor plates, rounded/beveled hard-surface edges, sculpted helmet forms, visible energy accents and archetype-specific gear. The imported models replace the procedural placeholders once loading succeeds.

## Animation contract

Every generated rig exports these independent animation groups:

- `idle`, `walk`, `run`
- `attack`, `heavy_attack`, `shoot`
- `hit_reaction`, `stagger`, `block`, `dodge`, `death`

Humanoids use named spine, head, arm, forearm, thigh and shin bones. The flyer uses a root, spine, head and paired wing bones. Ranged archetypes trigger the `shoot` state at the firing event, with muzzle VFX and a direction-oriented energy bolt.

The Babylon.js adapter in `src/game/entities/EnemyGLBRig.ts` caches source AssetContainers per scene, clones a rig per enemy and resolves animation names through aliases. `GameEngine` hides procedural placeholders only after the GLB loads successfully; failures retain the visible fallback.

## Automated generation and validation

The GitHub Actions workflow installs Blender and its NumPy dependency, generates all twelve GLBs, then validates:

1. GLB v2 magic, chunk boundaries and declared file length.
2. A manifest entry and non-empty binary for every archetype.
3. All eleven animation groups in each model, including `shoot`.
4. Manifest metadata matches the exported animation list.

Open representative trooper, blaster, brute and final-boss GLBs in Blender or a glTF viewer and verify silhouette, materials, weapon placement, rig motion and scale before merging the feature.
