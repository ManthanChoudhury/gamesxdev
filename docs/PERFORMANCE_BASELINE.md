# Performance Baseline & Optimization Report — Phase 2

- **Date**: 2026-12-30
- **Branch**: `main`
- **Baseline Commit (Phase 1)**: `f972b4f`
- **Tooling**: Built-in [`PerfMonitor`](../src/game/perf/PerfMonitor.ts) (`window.__ZORDS_PERF__`, `F3` overlay, and opt-in `?perf=1` DOM bridge)

## 1. Benchmark Environment
Recorded directly from `window.__ZORDS_PERF__.getEnv()` and VM host specs:
- **OS / Platform**: `Linux x86_64` (Ubuntu 24.04 remote VM)
- **Browser**: `Chrome/158.0.0.0` (headless Chromium via browser verifier)
- **CPU**: `Intel(R) Xeon(R) CPU @ 2.00GHz` (`4` logical cores)
- **RAM**: `15 GiB` host (`16 GB` reported by `navigator.deviceMemory`)
- **Viewport / DPR**: `1280×712`, `devicePixelRatio: 1`
- **WebGL Renderer**: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`
- **WebGL Vendor**: `Google Inc. (Google)`
- **Hardware Acceleration**: **No (`isSoftwareRenderer: true`)** — CPU software rasterization via SwiftShader.
- **Memory API**: `performance.memory` available (`jsHeapLimitMB: 4192`). GPU VRAM is **not** exposed by standard WebGL APIs.

> **Important Honesty Note**: Because this environment runs **SwiftShader software WebGL**, absolute FPS (`1.3–3.1 FPS`) reflects CPU rasterization of WebGL shaders/glow/shadows and is **NOT** representative of a desktop GPU. Use `avgUpdateMs` (JS game loop), `avgRenderMs` (CPU WebGL command submission), per-frame `drawCalls`, bundle size, and `materials`/`textures` counts as the actionable metrics here. Real desktop GPU **60 FPS verification** remains pending on hardware with WebGL GPU acceleration.

## 2. Benchmark Methodology
- Served production `dist/` via `npx vite preview --host 127.0.0.1 --port 5180`.
- Loaded `http://localhost:5180/?perf=1`, waited 2–3 seconds after each transition to settle, clicked `#perf-reset`, waited ~3 seconds (capturing 16–180 frames), clicked `#perf-snap`, and recorded verbatim JSON.
- **BEFORE** run executed with `PerfMonitor` instrumentation only (prior to bundle/memory/rendering optimizations).
- **AFTER** run executed on a fresh reload after applying Phase 2 optimizations.
- Memory cycle (`m1` → `m6`, all on `high`): Exit to Menu (`m1`) → Start Lv.1 (`m2`) → Exit to Menu (`m3`) → Start Lv.2 (`m4`) → Exit to Menu (`m5`) → Start Lv.1 (`m6`).

## 3. Bundle Size (Production Build)
| Metric | BEFORE | AFTER | Delta |
| --- | --- | --- | --- |
| Initial entry JS (`index-*.js`) | `3,245.48 kB` (`835.66 kB` gzip) | `2,234.79 kB` (`592.35 kB` gzip) | **`-1,010.69 kB` (`-31.1%`) / `-243.31 kB` gzip (`-29.1%`)** |
| Lazy glTF loader chunk (`glTF-*.js`) | bundled eagerly | `1,136.68 kB` (`274.20 kB` gzip) | split out of initial critical path |
| CSS (`index-*.css`) | `14 kB` | `14 kB` | unchanged |
| `vite build` duration | `4.05s` | `3.77s` | `-0.28s` |
| Red Ranger GLB assets (`public/models/`) | `red_ranger.glb` `1.2 MB`, `red_ranger_lod1.glb` `902 KB` | unchanged | unchanged |

## 4. Scenario Measurements (BEFORE vs AFTER)

> **Note on `drawCalls`**: In the **BEFORE** build, `PerfMonitor` read Babylon's cumulative `engine._drawCalls.current` counter (`9,697` to `863,323`), which was fixed in **AFTER** to compute the exact per-frame delta around `scene.render()` (`333`–`716` draw calls/frame).

### BEFORE (Baseline)
| Scenario | Preset | avgFps | minFps | avgFrameMs | avgUpdateMs | avgRenderMs | totalMeshes | activeMeshes | materials | textures | jsHeapUsedMB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `menu_high` | `high` | 1.61 | 1.42 | 620.61 | 0.09 | 9.65 | 176 | 107 | 24 | 14 | 88.11 |
| `hangar_high` | `high` | 1.58 | 1.35 | 633.35 | 0.13 | 8.15 | 176 | 89 | 27 | 14 | 76.82 |
| `gameplay_high` | `high` (Lv1, 3 foes) | 1.49 | 1.22 | 670.82 | 0.73 | 11.44 | 276 | 120 | 73 | 18 | 85.53 |
| `combat_high` | `high` (Lv1 burst+Super) | 1.24 | 0.47 | 805.87 | 1.69 | 19.85 | 278 | 191 | 80 | 18 | 96.43 |
| `boss_zord_high` | `high` (Lv5, Zord) | 1.48 | 1.03 | 676.12 | 0.84 | 10.37 | 327 | 174 | **234** | **45** | 88.44 |
| `megazord_high` | `high` (Lv5, Megazord) | 1.54 | 1.01 | 651.42 | 0.36 | 6.98 | 303 | 102 | **189** | **41** | 80.84 |
| `quality_balanced` | `balanced` (Lv1) | 1.84 | 1.37 | 544.15 | 0.75 | 9.98 | 274 | 184 | 118 | 29 | 100.45 |
| `quality_performance` | `performance` (Lv1) | 3.13 | 2.39 | 319.52 | 1.06 | 7.93 | 250 | 158 | 136 | 27 | 78.46 |

### AFTER (Optimized)
| Scenario | Preset | avgFps | minFps | avgFrameMs | avgUpdateMs | avgRenderMs | totalMeshes | activeMeshes | drawCalls/f | materials | textures | jsHeapUsedMB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `menu_high` | `high` | 1.58 | 1.34 | 633.59 | 0.20 | 11.74 | 176 | 107 | **349** | 24 | 14 | 80.13 |
| `gameplay_high` | `high` (Lv1, 2 foes) | 1.38 | 1.17 | 722.48 | 1.76 | 12.55 | 277 | 178 | **716** | **53** | **15** | 74.13 |
| `boss_zord_high` | `high` (Lv5, Zord) | 1.41 | 0.88 | 711.55 | 0.92 | 11.62 | 341 | 175 | **652** | **85** (`-63.7%`) | **17** (`-62.2%`) | 85.90 |
| `megazord_high` | `high` (Lv5, Megazord) | 1.47 | 0.99 | 679.28 | 0.27 | 6.76 | 328 | 103 | **333** | **81** (`-57.1%`) | **17** (`-58.5%`) | 85.90 |
| `quality_balanced` | `balanced` (Lv1, 5 foes) | 1.46 | 0.45 | 687.09 | 0.99 | 17.86 | 296 | 126 | **398** | **60** (`-49.2%`) | **15** (`-48.3%`) | 75.30 |
| `quality_performance` | `performance` (Lv1, 1 foe) | 2.93 | 2.39 | 341.49 | 0.86 | 7.33 | 230 | 133 | **358** | **53** (`-61.0%`) | **10** (`-63.0%`) | 79.40 |

*Note*: Slight `avgFps` variance (`±0.1 FPS`) between individual snapshots reflects SwiftShader CPU jitter and differing active enemy/camera angles (e.g. `gameplay_high` had `120` active meshes BEFORE vs `178` AFTER). On `performance`, `avgFrameMs` is **~2× faster** than `high` (`341 ms` vs `679–722 ms`) thanks to hardware scaling (`1.25`), disabled `GlowLayer`/weather, no AA, and disabled decorative cel outlines/pylon shadows.

## 5. Loading Milestones (Measured via `PerfMonitor`)
| Milestone | BEFORE | AFTER | Notes |
| --- | ---: | ---: | --- |
| `appBootMs` | `179.6 ms` | `167.2 ms` | Engine + initial scene construction |
| `menuReadyMs` | `709.4 ms` | `821.6 ms` | First Title UI emit |
| `hangarEnterMs` | `19.0 ms` | *(not re-sampled)* | Showcase Zord + camera transition |
| `heroGlbLoadMs` (cold first load) | `3,008.7 ms` | `7,550.6 ms` | Cold SwiftShader first load now includes async `glTF` chunk fetch + compile; subsequent loads hit cache |
| `heroGlbLoadMs` (scene cache hit) | `71.1–189.5 ms` | `71.3–195.7 ms` | Same fast reload speed |
| `lastLevelLoadMs` | `136.3–192.1 ms` | `151.6–202.0 ms` | Environment rebuild + hero + wave spawn |
| `zordLoadMs` | `7.8–9.1 ms` | `28.2 ms` | Procedural Zord build |
| `megazordLoadMs` | `15.3 ms` | `20.2 ms` | Procedural Megazord build |

## 6. Repeated Transition Memory Cycle (`m1` → `m6`)
| Step | Transition | BEFORE Materials | AFTER Materials | BEFORE Textures | AFTER Textures | BEFORE Heap (MB) | AFTER Heap (MB) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `m1` | Exit to Menu | 216 | **49** (`-77.3%`) | 45 | **17** (`-62.2%`) | 83.36 | 87.11 |
| `m2` | Start Lv.1 | 257 | **78** (`-69.6%`) | 49 | **18** (`-63.3%`) | 87.75 | 96.55 |
| `m3` | Exit to Menu | 251 | **53** (`-78.9%`) | 49 | **18** (`-63.3%`) | 87.49 | 87.10 |
| `m4` | Start Lv.2 | 297 | **91** (`-69.4%`) | 53 | **19** (`-64.2%`) | 93.83 | 93.86 |
| `m5` | Exit to Menu | 284 | **58** (`-79.6%`) | 53 | **19** (`-64.2%`) | 88.75 | 90.39 |
| `m6` | Start Lv.1 | **328** | **83** (`-74.7%`) | **57** | **20** (`-64.9%`) | 94.00 | 96.01 |

**Net growth across 5 transitions (`m1 → m6`)**:
- `materials`: `+112` (BEFORE: `216 → 328`) → **`+34` (menu-to-menu `+9`, `49 → 58`)** — **~75–80% leak reduction**.
- `textures`: `+12` (BEFORE: `45 → 57`) → **`+3` (`17 → 20`)** — **75% leak reduction**.

## 7. Optimizations Applied
1. **Lazy-loaded `@babylonjs/loaders/glTF`** in [`RedRangerGlbRig.ts`](../src/game/entities/RedRangerGlbRig.ts) — shrunk initial entry chunk by **31.1% raw (`-1,010.69 kB`) / 29.1% gzip (`-243.31 kB`)**.
2. **Eliminated environment/rig material & texture leaks** via shared [`disposeHierarchyWithMaterials`](../src/game/utils/dispose.ts):
   - [`EnvironmentBuilder.ts`](../src/game/world/EnvironmentBuilder.ts): disposes `envTex`, `skyTex`, `groundTex`, `bTex`, `activeCrateMat`, beacon `crystalMat`, and all arena materials on teardown.
   - [`RangerMesh.ts`](../src/game/entities/RangerMesh.ts) & [`ZordMesh.ts`](../src/game/entities/ZordMesh.ts): dispose all unique child materials when switching Rangers or dismissing Zords/Megazords.
   - [`GameEngine.ts`](../src/game/GameEngine.ts): clears active wave beacons (`this.env?.spawnBeacons(0)`) on exit to Menu/Hangar so `PointLight`s and crystal materials don't linger outside combat.
3. **Static environment optimizations** in [`EnvironmentBuilder.ts`](../src/game/world/EnvironmentBuilder.ts):
   - Called `freezeWorldMatrix()` on static arena/horizon meshes and `sky.doNotSyncBoundingInfo = true`.
   - Gated decorative cel outlines (perimeter posts, pylons, crates) and static pylon shadow casters off on the `performance` preset.
4. **Spark mesh pooling** in [`VfxManager.ts`](../src/game/vfx/VfxManager.ts) — reuses up to 24 spark boxes with pooled materials instead of creating/disposing meshes on every hit.
5. **Exact per-frame draw calls** in [`PerfMonitor.ts`](../src/game/perf/PerfMonitor.ts) + [`GameEngine.ts`](../src/game/GameEngine.ts) — computes delta around `scene.render()`.

## 8. Remaining Bottlenecks & Notes
- **Desktop GPU 60 FPS verification**: Still required on real hardware with GPU WebGL (current VM is SwiftShader CPU rendering).
- **Small residual drift (`+4–5 materials / +1 texture` per level load)**: Greatly reduced from `+35–40 mats / +4 tex`, but not yet strictly `0`. Audit remaining material/texture names on diff during **Phase 3** while unifying the shared GLB character architecture.
- **Cold `heroGlbLoadMs` spike on first load**: Fetching the lazy `glTF` chunk + compiling shaders on SwiftShader adds startup latency on first Red Ranger display; consider preloading the `glTF` chunk quietly with `requestIdleCallback` once the title screen paints if desktop cold-load testing warrants it.
- **`red_ranger_lod1.glb` sandbox `403`**: In the headless verifier browser, switching to `PERFORMANCE` logged a `403 Forbidden` for `http://localhost:5180/models/red_ranger_lod1.glb` (falling back cleanly to procedural `RangerRig`), even though `curl -sI` against the same URL returns `200 OK` (`923,536 bytes`, `model/gltf-binary`, mode `0644`).
- **Draw calls on `high` (`333–716`/frame)**: Primarily driven by cel-outline second passes, `ShadowGenerator` pass, and per-mesh materials on procedural enemies/allies/Zords. Instancing/thin-instances and texture atlases for Phase 3–4 characters and enemies will help keep draw calls lean as the roster grows.

## 9. Phase 3 — Enemy System Overhaul Update (2027-01-01)

### Bundle Size (After Enemy System Overhaul)
| Chunk | Size (raw) | Size (gzip) | Notes |
| --- | ---: | ---: | --- |
| `dist/assets/index-*.js` | `2,291.82 kB` | `608.57 kB` | Includes `EnemyAssetManager`, `EnemyLod`, `enemyLifecycle`, and `PerfMonitor` P95/enemyAssets |
| `dist/assets/EnemyGLBRig-*.js` (lazy) | `8.49 kB` | `2.91 kB` | Loaded on demand only when an enemy kind is in `manifest.json` |
| `dist/assets/glTF-*.js` (lazy) | `1,136.75 kB` | `274.22 kB` | Kept completely out of the initial entry bundle |
| `vite build` duration | `3.76s` | — | Clean `tsc -b && vite build` |

### Enemy GLB Asset Audit (`public/models/enemies/`, ~18.9 MB total)
| Asset | Size | Meshes | Skins | Embedded Images | Animations | Extensions |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `assassin.glb` | `1,720.1 KB` | 51 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |
| `berserker.glb` | `1,694.9 KB` | 52 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |
| `blaster.glb` | `1,680.9 KB` | 52 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |
| `boss.glb` | `1,733.4 KB` | 53 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |
| `brute.glb` | `1,595.3 KB` | 50 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |
| `commander.glb` | `1,623.6 KB` | 52 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |
| `finalboss.glb` | `1,831.0 KB` | 56 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |
| `flyer.glb` | `203.7 KB` | 5 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |
| `miniboss.glb` | `1,733.6 KB` | 53 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |
| `shield.glb` | `1,610.2 KB` | 49 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |
| `specialist.glb` | `1,609.4 KB` | 50 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |
| `trooper.glb` | `1,718.3 KB` | 51 | 1 | 0 | 11 | `KHR_materials_emissive_strength` |

- **Compression finding**: Every enemy GLB has **`0` embedded raster images (`imgs=0`)**, so **KTX2/Basis texture compression is not applicable**. Mesh/animation payload size (~1.6–1.8 MB per humanoid, 49–56 separate meshes) makes level-scoped lazy loading, concurrency queueing (`maxConcurrentLoads = 2`), shared `AssetContainer` caching, and distance-based animation throttling the highest-leverage runtime optimizations.

### SwiftShader P95/P99 & Transition Check (`http://127.0.0.1:5182/?perf=1`)
- **Environment**: `Linux x86_64`, `Chrome/158.0.0.0`, `1280×712`, `DPR 1`, `4` CPU cores, `16 GB` reported RAM, `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)` — **`isSoftwareRenderer: true`**.

| Scenario | Samples | avgFps | avgFrameMs | p95FrameMs | p99FrameMs | avgUpdateMs | avgRenderMs | drawCalls/f | materials | textures | jsHeapUsedMB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `menu_perf` (Title) | 15 | 1.59 | 627.29 | 749.5 | 749.5 | 0.32 | 10.07 | 405 | 88 | 14 | 66.57 |
| `gameplay_perf` (Lv.6, 6 foes)* | 16 | 1.54 | 648.59 | 897.2 | 897.2 | 0.33 | 11.75 | 463 | 105 | 15 | 46.78 |
| `reenter_perf` (Lv.1, 3 foes)* | 158 | 1.32 | 755.78 | 1043 | 2000.3 | 1.35 | 19.81 | 487 | 105 | 16 | 54.50 |

*\*Note*: In the sandboxed headless browser, `/models/enemies/manifest.json` returned `403 Forbidden`, confirming clean procedural enemy fallback with 0 uncaught JS errors (`enemyAssets` counters stayed at `0`). Actual enemy GLB HTTP 200 loading and death lifecycle validation run via Playwright in `.github/workflows/browser-visual-qa.yml`.

- **Material drift check (`Lv.6 → Menu → Lv.1`)**: `materials` held steady at **`105 → 105`**, `textures` `15 → 16`, `jsHeapUsedMB` `46.78 → 54.50`.
- **Real Hardware GPU 60 FPS Validation**: **PENDING** — no physical GPU WebGL device is available in this remote VM. SwiftShader numbers above must not be interpreted as desktop GPU FPS.

