# QA Test Plan — Phase 1 (Rise of the Zords)

## Scope
Validate the Red Ranger reference-quality GLB character, all 20 animation clips, locomotion/movement physics, combat timing, 4-tier transformations, enemy/boss interactions, save/campaign integrity, and asset lifecycle stability.

## Environments
- **Automated Node 22 (`NullEngine`)**: `npm test` (`tests/animationState.test.ts`, `tests/saveAndCampaign.test.ts`, `tests/redRangerGlb.test.mjs`).
- **Static Analysis & Build**: `npm run lint` (`oxlint`), `npm run build` (`tsc -b && vite build`).
- **Browser Smoke QA**: Headless Chromium webview against `vite preview` (`dist/`).

## Test Matrix
| ID | Category | Feature / Scenario | Expected Result |
| --- | --- | --- | --- |
| `ANM-01` | Animation | All 20 clips exist in LOD0 & LOD1 GLBs | All 20 clips present with valid 60 FPS durations (`0.4s–3.0s`) |
| `ANM-02` | Animation | Priority ladder ordering | `Victory/Defeat > Transformation > Finisher > Ultimate > Special > Knockback > HitReaction > Dodge > Heavy > Light3/2/1 > Landing > Fall > Jump > Sprint/Run/Walk > Idle` |
| `ANM-03` | Animation | Locomotion & foot-sliding scaling | `Walk`, `Run`, `Sprint` speed ratios scale with horizontal velocity |
| `ANM-04` | Animation | Airborne & landing transitions | `Jump` ascending, `Fall` descending (`vy < -1`), `Landing` on touchdown |
| `ANM-05` | Animation | One-shot protection & Dodge-cancel | Locomotion cannot cut active attacks; Dodge cancels standard attacks, not `Transformation`/`Finisher`/`Defeat` |
| `ANM-06` | Animation | Exact frame-rate duration math | Uses `framePerSecond` (60 FPS glTF default), preventing premature/extended lockout |
| `ANM-07` | Animation | Weight-blended cross-fading | Simultaneous active `AnimationGroup`s blend smoothly without hard pops |
| `WPN-01` | Weapon | `Hand_R` bone & socket attachment | `Hand_R` present in both LOD0 and LOD1 GLBs; trail active only during `12%–82%` of swing |
| `LOC-01` | Movement | Walk, Run, Sprint, stop & Jump | Smooth accel/decel, airborne jump arc above shadow, clean stop on key release |
| `CMB-01` | Combat | 3-hit combo, Heavy, Special `Q`, Dodge `C` | Ordered `LightAttack1→2→3`, delayed impact window via `pendingStrikes`, shockwave & combo progression |
| `CMB-02` | Combat | Duplicate `SwordFinisher` guard | Attacks and dodges blocked while `finisherTimer > 0` or `morphTimer > 0` |
| `TRN-01` | Transform | Hangar tiers `0 / 1 / 2 / 3` & pointer drag | Undersuit+hair visible at Tier 0, front 3/4 view, smooth morph assembly, drag rotates hero |
| `TRN-02` | Transform | Live combat morph (`R`) | Smooth progressive assembly, apex shockwave (`p >= 0.52`), tier escalation |
| `ENM-01` | Enemies | Enemy material disposal | `disposeEnemy` frees unique PBR/glow/telegraph materials on kill and wave clear |
| `ENM-02` | Enemies | Staggered knockback damping & clamping | Staggered enemies still decay velocity and stay within arena bounds |
| `ENM-03` | Boss | Boss spawn, HP bar & phase behavior | Boss spawns cleanly with health bar, phases, and combat loop |
| `AST-01` | Lifecycle | Cross-scene `AssetContainer` isolation | Scene 1 disposal does not break Scene 2 load or playback |
| `AST-02` | Lifecycle | Ranger switching (`2→1`) & Restart | Cached GLB reloads cleanly; Restart resets score/timer/wave/HP |
| `AST-03` | Lifecycle | Asset load failure fallback | Missing/403 GLB retries once then falls back gracefully to procedural `RangerRig` |
| `SAV-01` | Save/Data | Corrupted & out-of-range save recovery | `sanitizeSaveData` clamps invalid values, blocks locked Gold selection, recovers bad JSON |
| `CMP-01` | Campaign | 6 worlds / 6 Rangers / 30 levels | All 30 levels indexed `1..30` with ≥1 enemy per wave, Gold unlock on Lv. 5, boss on Lv. 30 |

## Browser Smoke-Test Procedure
1. Build production bundle: `npm run build`.
2. Serve `dist/`: `npx vite preview --host 127.0.0.1 --port 5180 --strictPort`.
3. Load the app, wait for `#hero-loading-badge` to disappear, check console errors.
4. Open Hangar: drag viewport horizontally, preview tiers `0 → 1 → 2 → 3`.
5. Deploy to Level 1: test `W`, `Shift+W`, `Space`, LMB×3, RMB, `Q`, `C`, `R`, `2→1`, Pause → Restart.
6. Test Level 5 boss battle (or verify unlock progression).
7. Record actual outcomes, console errors, and screenshots in `docs/QA_RESULTS.md`.
