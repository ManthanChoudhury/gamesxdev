# Enemy GLB Asset Pipeline

## Generated enemy models

The checked-in enemy models are generated with Blender 4.0+:

```bash
blender --background --python assets/blender/build_enemy_assets.py
```

The generator creates twelve archetypes in `public/models/enemies/`: trooper, brute, blaster, assassin, shield, berserker, commander, flyer, specialist, miniboss, boss and finalboss. It writes `manifest.json` after exporting the GLBs.

The Shadow Trooper is a dedicated humanoid design, not a palette variant: split-crested helmet, cheek and jaw armor, layered chest insignia, asymmetric shoulder silhouette, articulated gloves, segmented greaves and a hooked energy cleaver. Its glove and weapon components are weighted to the explicit `hand.L` / `hand.R` bones. Other archetypes retain their existing shared body builder and role-specific gear. The imported models replace procedural placeholders only after loading succeeds.

## Animation contract

Every generated rig exports these independent animation groups:

- `idle`, `walk`, `patrol`, `run`
- `attack`, `heavy_attack`, `shoot`
- `hit_reaction`, `stagger`, `block`, `dodge`, `death`

The Trooper's patrol clip uses a measured gait and head scan; its melee clip has a visible wind-up, cross-body strike and recovery; its hit reaction recoils through the torso and weapon arm; and its death clip collapses with a weighted fall. The runtime maps the generic walk state to the Trooper's dedicated patrol clip. Other archetypes receive the shared walk gait under both `walk` and `patrol` action names so the common runtime alias remains animated across the roster.

Humanoids use named spine, head, arm, forearm, thigh and shin bones. The flyer uses a root, spine, head and paired wing bones. Ranged archetypes trigger the `shoot` state at the firing event, with muzzle VFX and a direction-oriented energy bolt.

The Babylon.js adapter in `src/game/entities/EnemyGLBRig.ts` caches source AssetContainers per scene, clones a rig per enemy and resolves animation names through aliases. `GameEngine` hides procedural placeholders only after the GLB loads successfully; failures retain the visible fallback.

## Automated generation and validation

The GitHub Actions workflow installs Blender and its NumPy dependency, generates all twelve GLBs, then validates:

1. GLB v2 magic, chunk boundaries and declared file length.
2. A manifest entry and non-empty binary for every archetype.
3. All eleven animation groups in each model, including `shoot`.
4. Manifest metadata matches the exported animation list.

Open representative trooper, blaster, brute and final-boss GLBs in Blender or a glTF viewer and verify silhouette, materials, weapon placement, rig motion and scale before merging the feature.
