# Rise of the Zords — Five-Phase Development Roadmap

Repository: `https://github.com/ManthanChoudhury/gamesxdev` (`main`)

## Phase Overview
| Phase | Focus | Status | Notes |
| --- | --- | --- | --- |
| **Phase 1** | Complete QA, gameplay bug fixes, animation/combat validation, CI & unit tests | **In Progress → Completing** | Defects fixed (`60 FPS` glTF duration bug, `disposeEnemy` leak, stagger knockback physics, duplicate finisher guard, `SaveManager` hardening), unit + NullEngine tests & GitHub Actions CI added; live QA running |
| **Phase 2** | Performance baseline & optimization (FPS/memory/loading monitor, 3 presets, lazy GLTF loader) | Pending | Starts after Phase 1 gate passes |
| **Phase 3** | Complete 6-Ranger 3D roster (shared GLB architecture + Blue/Yellow/Black/Pink/Gold Blender assets) | Pending | Original designs only; Red Ranger GLB is the benchmark |
| **Phase 4** | Zord & Megazord upgrade (articulated models, combat sync, animated combination sequence) | Pending | Builds on existing `ZordMesh.ts` & boss AI |
| **Phase 5** | Campaign (30 distinct missions), reusable skippable cinematics, progression & full regression | Pending | Preserves existing LocalStorage save format |

## Core Architecture & Dependency Map (Phase 1)
```text
src/App.tsx
 ├── src/components/* (Title, Hangar, Missions, Controls, HUD)
 └── src/game/GameEngine.ts
      ├── src/game/entities/RedRangerGlbRig.ts ──► src/game/entities/animationState.ts
      │    ├── @babylonjs/loaders/glTF (public/models/red_ranger{,_lod1}.glb)
      │    └── src/game/vfx/AnimeStyle.ts
      ├── src/game/entities/RangerMesh.ts (procedural fallback + AI allies)
      ├── src/game/entities/EnemyManager.ts (createEnemy / disposeEnemy)
      ├── src/game/entities/ZordMesh.ts
      ├── src/game/world/EnvironmentBuilder.ts
      ├── src/game/vfx/VfxManager.ts
      ├── src/game/audio/SoundEngine.ts
      ├── src/game/save/SaveManager.ts (sanitizeSaveData)
      └── src/game/data/{rangers,campaign}.ts
```

## Baseline (Before Phase 1 Execution)
- HEAD commit: `e7e2c0f`
- `npm run lint` (`oxlint`): `0 warnings, 0 errors` (21 files)
- `npm run build` (`tsc -b && vite build`): exit `0`, `4.58s`, main chunk `3,235.03 kB` (`832.25 kB` gzip)
- Automated unit tests & CI: **None** (added in Phase 1)
- Known technical debt identified during audit:
  1. `RedRangerGlbRig` divided glTF animation frame ranges by hardcoded `30` FPS instead of `60` FPS (`framePerSecond`), doubling calculated one-shot durations.
  2. `EnemyManager` leaked 3 materials per defeated/cleared enemy (`e.root.dispose()` only).
  3. Staggered enemies skipped knockback velocity decay and arena bounds clamping.
  4. `tryAttack`/`tryDash` allowed duplicate `SwordFinisher` / mid-morph dodge interrupts.
  5. `SaveManager.load()` spread raw JSON without field validation or clamping.
  6. Main JS chunk is `~3.24 MB` due to eager `@babylonjs/loaders/glTF` import (tracked for Phase 2).
  7. Blue/Yellow/Black/Pink/Gold Rangers, Zords, and Enemies still use procedural geometry (tracked for Phases 3–4).
