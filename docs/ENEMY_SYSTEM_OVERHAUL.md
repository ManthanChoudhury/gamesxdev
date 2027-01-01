# Enemy Animation, Asset Loading, Performance & QA Overhaul Report

- **Branch**: `feature/enemy-system-overhaul` (branched from `main` at `aeab84f`)
- **Date**: 2027-01-01

## 1. Problems Discovered & Root Causes

1. **Enemy death animation never played (`GameEngine.ts`, `EnemyManager.ts`)**
   - `applyDamageToEnemy()` called `e.glbRig?.play('hit', false)` before checking `e.hp <= 0`, then immediately called `disposeEnemy(e)` and spliced the enemy out of `this.enemies` on the same frame.
   - `glbRig.play('death', false)` was never invoked anywhere in the repository.
   - `EnemyEntity` had no lifecycle state guard, allowing duplicate damage/defeat handling or stale lock-on references.
2. **Hard animation snapping & missing one-shot lifecycle (`EnemyGLBRig.ts`)**
   - `play()` called `this.activeGroup?.stop(); next.start(...)` with zero cross-fading.
   - No `onAnimationGroupEndObservable` cleanup or fallback timer to return one-shots (`attack`, `shoot`, `heavyAttack`, `hit`, `stagger`, `dodge`) back to locomotion/idle.
   - No terminal death lock preventing `idle`/`walk`/`run`/`hit` from interrupting `death`.
   - No missing-clip diagnostics or structured diagnostic snapshot.
3. **Unbounded GLB loading, poisoned error cache, and subpath bug (`EnemyGLBRig.ts`, `GameEngine.ts`)**
   - Spawning waves fired unbounded parallel `LoadAssetContainerAsync` requests.
   - Rejected promises stayed cached permanently in `sceneCache`, preventing retries after transient errors.
   - Hardcoded `'/models/enemies/'` and `'/models/enemies/manifest.json'` ignored `import.meta.env.BASE_URL` (breaking subpath hosting such as GitHub Pages `/gamesxdev/`).
   - No level-epoch cancellation for obsolete queued requests and no `isStale` check before instantiating meshes for dead/disposed enemies.
4. **No enemy LOD or animation update throttling**
   - All live enemies ran full GLB animation updates every frame regardless of distance to camera.
5. **Missing P95 frame-time and enemy asset loading telemetry (`PerfMonitor.ts`)**
   - `FrameStats` lacked `p95FrameMs` and exposed no enemy asset queue/cache statistics.

## 2. Files Created & Modified

### Created
- `src/game/entities/EnemyAssetManager.ts` — per-scene queued asset manager (`maxConcurrentLoads = 2`), priority queue (bosses `100`, active wave `50`), promise deduplication, retry-safe failure handling (no rejected-promise cache poisoning), level-epoch cancellation, `BASE_URL` path helpers, scene-dispose cleanup, and `EnemyAssetStats`.
- `src/game/entities/EnemyLod.ts` — pure hysteresis-stabilized distance LOD (`high`/`medium`/`low`, `±3.5m` hysteresis), boss/dying `high` lock, and animation update intervals (`0`, `1/30s`, `1/12s`).
- `src/game/entities/enemyLifecycle.ts` — pure enemy state machine (`alive → defeated → dying → disposed`), idempotent `transitionEnemyToDefeated()`, `updateDyingEnemyState()` with GLB completion + procedural tilt/sink fallback, and `isEnemyAlive()`/`isEnemyDisposed()`.
- `tests/enemyLifecycleAndLod.test.ts` — unit tests for death lifecycle, `EnemyAssetManager` concurrency/dedupe/retry/epoch/late-dispose, LOD hysteresis, and `p95FrameMs`.
- `tests/enemyGlbRig.test.mjs` — Babylon `NullEngine` tests covering all 12 animation scenarios + real GLB fixture checks (`trooper.glb`, `brute.glb`, `blaster.glb`, `flyer.glb`).
- `docs/ENEMY_SYSTEM_OVERHAUL.md` — this report.

### Modified
- `src/game/entities/EnemyGLBRig.ts` — weighted cross-fading via `setWeightForAllAnimatables` in `update(dt)`, one-shot `onAnimationGroupEndObservable` + fallback timer + observer cleanup on `dispose()`, terminal `deathLocked` + `playDeath(onComplete, fallbackTimeoutSec)`, `setLocomotionFallback()`, `getDiagnostics()`, missing-clip tracking (quiet unless diagnostics enabled), `fromParts()` test factory, and `EnemyAssetManager` integration.
- `src/game/entities/EnemyManager.ts` — added `lifecycleState`, `deathTimer`, `deathDuration`, `deathAnimationFinished`, `lodTier`, `animAccum`; re-exported `enemyLifecycle` helpers; made `disposeEnemy()` strictly idempotent.
- `src/game/GameEngine.ts` — separated `dyingEnemies` from active AI `this.enemies`, added `defeatEnemy()`/`updateDyingEnemies()` (runs during `playing`, `victory`, and `defeat`; pauses on `paused`), guarded `applyDamageToEnemy`, `damageEnemiesInRadius`, `updateEnemies`, `updateProjectiles`, and `findContextualFinisherTarget` with `isEnemyAlive()`, switched manifest/GLB loading to `BASE_URL` + epoch invalidation + priority queueing, wired hysteresis LOD throttling, and registered lazy `enemyAssetStatsProvider` on `PerfMonitor`.
- `src/game/perf/PerfMonitor.ts` — added `p95FrameMs` and optional `enemyAssets` telemetry block.
- `tests/resolve-ts-hooks.mjs` — added extensionless `@babylonjs/` `.js` fallback for Node 22 native test runner.
- `tests/browser/gameplay-visual-qa.mjs` — added death lifecycle assertions (removed from `enemies`, enters `dyingEnemies`, `death` clip active & locked, cannot be interrupted by `idle`, score/kill count unchanged on repeat damage/defeat, disposed cleanly on completion) and `perfSnapshot` capture.
- `docs/PERFORMANCE_BASELINE.md` — appended Phase 3 GLB audit, bundle sizes, SwiftShader P95/P99 snapshots, and explicit real-GPU-pending note.

## 3. GLB Asset Audit & Optimization Decision

- All 12 enemy GLBs total ~`18.9 MB` (`trooper`, `brute`, `blaster`, `assassin`, `shield`, `berserker`, `commander`, `specialist`, `miniboss`, `boss`, `finalboss`: `1.59–1.83 MB`, `49–56` meshes, `1` skin, `11` animations; `flyer.glb`: `203.7 KB`, `5` meshes).
- **Important finding**: Every enemy GLB has **`0` embedded raster images (`imgs=0`)**, so **KTX2/Basis texture compression is not applicable**. Original GLBs were preserved untouched (avoiding blind Draco/meshopt recompression without validated Babylon loader runtime changes); runtime efficiency is improved via lazy per-level loading, concurrency queueing, container sharing, and LOD animation throttling.

## 4. Verification Results

- **`npm run lint` (`oxlint`)**: **0 warnings, 0 errors**.
- **`npm test`**: **56/56 tests passed** across **16 suites** (including `tests/enemyLifecycleAndLod.test.ts` and `tests/enemyGlbRig.test.mjs` with real `trooper.glb`, `brute.glb`, `blaster.glb`, `flyer.glb` fixtures in `NullEngine`).
- **`npm run build` (`tsc -b && vite build`)**: **passed in 3.76s** (`index-*.js`: `2,291.82 kB` / `608.57 kB` gzip; lazy `EnemyGLBRig-*.js`: `8.49 kB` / `2.91 kB` gzip; lazy `glTF-*.js`: `1,136.75 kB` / `274.22 kB` gzip).
- **Live Browser QA (`http://127.0.0.1:5182/?perf=1`, SwiftShader CPU WebGL)**:
  - **0 uncaught JS errors**; combat defeated an enemy cleanly (`Enemies: 6 → 5`, score `0 → 524`, `FINISHER READY!`).
  - `materials` stayed stable across `Lv.6 → Menu → Lv.1` (`105 → 105`), `textures` `15 → 16`, `jsHeapUsedMB` `46.78 → 54.50`.
  - `/models/enemies/manifest.json` returned `403` in the verifier sandbox (confirming clean procedural fallback without crash); real Chromium Playwright GLB + death-lifecycle assertions run via GitHub Actions `browser-visual-qa.yml`.

## 5. Known Limitations & Remaining Issues

- **Real Hardware GPU 60 FPS Validation — PENDING**: This remote VM uses SwiftShader software WebGL (`isSoftwareRenderer: true`, ~1.3–1.6 FPS). Run a desktop GPU pass using `?perf=1` (`window.__ZORDS_PERF__`) to record hardware FPS/P95/P99.
- **Playwright in Local VM**: `playwright` npm package is not installed locally in this VM; `tests/browser/gameplay-visual-qa.mjs` executes in GitHub Actions `browser-visual-qa.yml` on the PR.
- **"All six Rangers" note**: Per merged **PR #2** (`feature/red-ranger-single-hero`), **Red Ranger is intentionally the sole playable hero** on `main` (Blue/Yellow/Black/Pink/Gold selection was removed in PR #2). This overhaul preserves that architecture cleanly.
- **Mesh merging / draw-call reduction**: Humanoid enemy GLBs currently contain `49–56` separate meshes each; merging by material in `assets/blender/build_enemy_assets.py` (while preserving skeletons & clips) is a high-value future follow-up to cut draw calls further.
- **Draco/meshopt recompression**: Deferred until Blender export + `@babylonjs/core` decoder bundling tradeoffs are validated on target browsers.
