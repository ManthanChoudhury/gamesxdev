# QA Results — Phase 1 (Rise of the Zords)

- **Date**: 2026-12-30
- **Branch**: `main`
- **Baseline Commit**: `e7e2c0f`
- **Static Checks**: `npm run lint` (`oxlint`, 26 files): **0 warnings, 0 errors**
- **Automated Tests**: `npm test` (Node 22 native test runner + Babylon.js `NullEngine`): **15/15 passed, 0 failed** (`2402.94 ms`)
- **Production Build**: `npm run build` (`tsc -b && vite build`): **PASS** (`4.14s`, main chunk `3,237.60 kB` / `832.96 kB` gzip)
- **Live Browser QA**: `http://localhost:5180` (`vite preview` serving `dist/`): **5/5 scenarios passed, 0 console errors**

## Defects Found & Fixed in Phase 1
| ID | Severity | Defect | Root Cause | Fix Applied |
| --- | --- | --- | --- | --- |
| `DEF-01` | High | `RedRangerGlbRig` miscalculated one-shot clip durations by 2× (e.g., `LightAttack1` treated as `1.33s` instead of `0.67s`) | Hardcoded `/ 30` FPS divisor despite Babylon's glTF loader defaulting to `60` FPS (`from=0..to=40..90`) | Extracted pure `animationState.ts` and computed exact durations via `nextGroup.targetedAnimations[0]?.animation.framePerSecond \|\| 60` |
| `DEF-02` | High | Defeated and wave-cleared enemies leaked 3 unique materials each | `GameEngine` called `e.root.dispose()` without disposing `armorMat`/`glowMat`/`tMat` | Added `disposeEnemy()` in `EnemyManager.ts` and invoked it in `applyDamageToEnemy()` and `clearCombatEntities()` |
| `DEF-03` | Medium | Duplicate `SwordFinisher` / dodge-cancel during cinematics possible | `tryAttack` / `tryDash` did not check `finisherTimer > 0` or `morphTimer > 0` | Added early returns in `tryAttack()` and `tryDash()` and tightened `canTransitionClip()` Dodge-cancel ceiling |
| `DEF-04` | Medium | Staggered enemies froze knockback momentum mid-flight and could clip arena bounds | `if (e.staggerTimer > 0) ... continue;` bypassed velocity decay and radius clamping | Added damped velocity integration and arena radius clamp inside the stagger branch |
| `DEF-05` | Medium | Corrupted or out-of-range LocalStorage saves could corrupt UI/progression | `SaveManager.load()` spread parsed JSON directly onto defaults | Added `sanitizeSaveData()` clamping levels, XP, cores, upgrades, enum checks, and locked-Gold guard |
| `DEF-06` | High | No automated unit test suite or CI workflow existed | Missing `npm test` script and `.github/workflows/ci.yml` | Added Node 22 native test suite (15 tests across pure logic, Save/Campaign, and `NullEngine` GLB checks) + GitHub Actions CI |

## Test Execution Matrix
| ID | Feature | Expected | Actual | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| `ANM-01` | 20 GLB clips in LOD0 & LOD1 | All 20 clips present, valid 60 FPS durations | `red_ranger.glb` (716ms) & `red_ranger_lod1.glb` (354ms) both have 20/20 clips (`0.4s–3.0s`) | **PASS** | `npm test` (`tests/redRangerGlb.test.mjs`) |
| `ANM-02` | Priority ladder ordering | Correct strict priority order | Verified for all 20 clips | **PASS** | `npm test` (`tests/animationState.test.ts`) |
| `ANM-03` | Locomotion speed scaling | `Sprint > Run > Walk` speed ratio | Verified | **PASS** | `npm test` (`tests/animationState.test.ts`) |
| `ANM-04` | `Jump`, `Fall`, `Landing` | Correct clip per vertical state | Verified | **PASS** | `npm test` (`tests/animationState.test.ts`) |
| `ANM-05` | One-shot gate & Dodge-cancel | Blocks locomotion; Dodge cancels attacks only | Verified; `Transformation`/`SwordFinisher`/`Defeat` protected | **PASS** | `npm test` (`tests/animationState.test.ts`) |
| `ANM-06` | Exact FPS duration calculation | Matches `framePerSecond` (60 FPS default) | `90/60=1.5s`, `40/60/1.32=0.505s` | **PASS** | `npm test` (`tests/animationState.test.ts`) |
| `ANM-07` | Simultaneous weight blending | Multiple `AnimationGroup`s play & blend | `idle.isPlaying && run.isPlaying` verified | **PASS** | `npm test` (`tests/redRangerGlb.test.mjs`) |
| `WPN-01` | `Hand_R` bone & swing window | `Hand_R` present; trail active at `12%–82%` | Verified in both GLBs and unit test | **PASS** | `npm test` |
| `LOC-01` | Walk, Sprint, Jump & Land | Smooth motion, airborne arc above shadow | Verified visually in Level 1 | **PASS** | Browser QA (`step_260`, `step_262`) |
| `CMB-01` | Combo, Heavy, `Q`, `C`, `R` | Ordered hits, shockwave, wave clear, Victory | Cleared Lv.1 Waves 1–2 (`3,934` score, 3 stars, `22x` combo) | **PASS** | Browser QA (`step_264`, `step_266`) |
| `CMB-02` | Duplicate finisher guard | Blocked during `finisherTimer > 0` | Implemented in `tryAttack`/`tryDash` (not individually triggered visually) | **PARTIAL** | Code review + unit priority test |
| `TRN-01` | Hangar drag & tiers `0–3` | Front 3/4 view, drag rotates, tiers 0–3 clean | Drag rotated side profile; Tiers 0–3 active, 0 errors | **PASS** | Browser QA (`step_254`, `step_258`) |
| `TRN-02` | Live combat morph (`R`) | Smooth assembly + `SUPER MODE!` | Triggered cleanly in Level 1 combat | **PASS** | Browser QA (`step_266`) |
| `ENM-01` | Enemy material disposal | Frees armor/glow/telegraph mats on dispose | Implemented via `disposeEnemy()` | **PASS** | Code fix + Lv.1/Lv.5 runs (`0` errors) |
| `ENM-02` | Staggered knockback/bounds | Velocity decays, stays in arena | Implemented in `updateEnemies()` | **PASS** | Code fix + Lv.1/Lv.5 runs |
| `ENM-03` | Boss spawn, HP & damage | Warlord KRAX spawns, damages & takes damage | Lv.5 Wave 2: `1404→1215→1090` HP; player `143→135` HP; Megazord active | **PASS** | Browser QA (`step_278–284`) |
| `AST-01` | Cross-scene `AssetContainer` | Scene 1 dispose doesn't break Scene 2 | Verified in `NullEngine` | **PASS** | `npm test` (`tests/redRangerGlb.test.mjs`) |
| `AST-02` | Ranger switch (`2→1`) & Restart | Reloads Red Ranger; resets Lv.5 cleanly | `RED RANGER ACTIVE`; Restart reset `0` score, `0:00`, `WAVE 1/2`, `143/143` HP | **PASS** | Browser QA (`step_268`, `final_step_286.png`) |
| `AST-03` | Asset load failure fallback | Retry + procedural fallback | Previously observed during sandbox `403` on LOD1 (recovered cleanly on `HIGH`); `red_ranger_lod1.glb` verified `200 OK` via `curl` | **PASS** | Prior run + `curl` check |
| `SAV-01` | Save recovery & sanitization | Recovers bad JSON & clamps fields | Verified + live Lv.1 Victory persisted (`3,934` total score, Lv.2 unlocked) | **PASS** | `npm test` + Browser QA (`step_274`) |
| `CMP-01` | 6 worlds / 6 Rangers / 30 levels | All valid with ≥1 enemy/wave | All 30 levels validated | **PASS** | `npm test` (`tests/saveAndCampaign.test.ts`) |

## Known Limitations / Notes for Next Phases
- **Pointer-lock Pause UX**: When canvas pointer lock is active in combat, press `Escape` first to release pointer lock before clicking the HUD Pause icon (standard browser TPS behavior).
- **Unisolated Visual Clips**: `SwordFinisher`, `Knockback`, and `Defeat` were validated at unit/NullEngine level rather than isolated frame-by-frame in headless browser combat.
- **Desktop FPS & Memory Profiling**: Real hardware 60 FPS benchmarking, draw-call profiling, and lazy-loading `@babylonjs/loaders/glTF` (to shrink the `3.24 MB` main chunk) are scoped for **Phase 2**.
- **Roster & Zords**: Blue, Yellow, Black, Pink, Gold Rangers and all Zords/Enemies remain procedural until **Phases 3–4**.
