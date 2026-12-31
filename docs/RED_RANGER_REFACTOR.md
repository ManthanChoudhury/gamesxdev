# Red Ranger-Only Action RPG Refactor

## Overview

Branch `feature/red-ranger-single-hero` streamlines **Rise of the Zords** into a focused, single-hero 3D action RPG centered on the **Red Ranger** (`red_ranger.glb` / `red_ranger_lod1.glb` + Red Tyranno Rex Zord / Megazord), while deepening combat, progression, enemy variety, coordinated AI, and boss encounters across the 30-level campaign.

## Architecture Summary

- **Single Playable Hero**: Removed multi-Ranger squad selection, character switching (`Digit1`–`Digit6`), AI companion allies, orbital drones, and Gold Ranger unlock UI. Kept `RedRangerGlbRig` (20 skeletal clips at 60 FPS), `RangerRig` fallback, `ZordMesh` (`Tyranno Rex Zord` & `Megazord`), `PerfMonitor`, `disposeHierarchyWithMaterials`, and lazy-loaded `@babylonjs/loaders/glTF`.
- **Backward-Compatible Saves**: `SaveManager.sanitizeSaveData()` forces `selectedRanger: 'red'`, validates `armorTrim`, clamps all 7 upgrade tracks (`0..5`), preserves legacy `goldUnlocked` / `rangerXp` keys, and rolls legacy non-Red Ranger XP into Red when Red XP was `0`.
- **Pure Testable Core Modules**:
  - `src/game/combat/combatSystem.ts` — attack move table (`RED_ATTACK_SPECS`), stat scaling (`computeHeroStats`, `computeAttackDamage`), combo/sprint opener selection (`selectLightComboMove`), contextual finisher gating (`canTriggerContextualFinisher`), frontal Shield Guardian evaluation (`evaluateShieldBlock`), and hit deduplication (`filterUnhitTargets`).
  - `src/game/entities/enemyArchetypes.ts` — 12 archetype definitions (`ENEMY_ARCHETYPES`), group attack-token coordinator (`assignAttackTokens`), multi-phase escalation (`evaluateBossPhase`), boss pattern cycling (`getNextBossPattern`), and Berserker enrage check (`shouldBerserkerEnrage`).

## Removed Multi-Ranger Features

- Blue, Yellow, Black, Pink, and Gold Ranger roster entries (`src/game/data/rangers.ts` now exports `RED_RANGER` only).
- Character switching keybinds (`1`–`6`) and `switchRanger()` flow in `GameEngine.ts`.
- AI companion squadmates (`allies` / `spawnAllies` / `updateAllies` / `disposeAllies`) and helper drones (`drones` / `updateDrones`).
- Squad HP bar, Gold Ranger unlock banner/UI, and ally radar dots in `GameHud.tsx`, `TitleOverlay.tsx`, `HangarOverlay.tsx`, `MissionsOverlay.tsx`, `ControlsOverlay.tsx`, and `App.tsx`.

## Retained Systems

- `public/models/red_ranger.glb` and `public/models/red_ranger_lod1.glb` (all 20 animation clips, `Hand_R` weapon socket, 60 FPS animation timing).
- Four transformation tiers (`NORMAL`, `RANGER`, `SUPER`, `ULTIMATE`).
- `Tyranno Rex Zord` summoning and `Megazord` overdrive battle mode.
- Six worlds / 30 campaign levels with beacon objectives and procedural world environments.
- Phase 2 performance tooling (`PerfMonitor`, `F3` / `?perf=1`), lazy glTF loader, resource disposal (`dispose.ts`), static matrix freezing, and pooled VFX sparks.
- `LocalStorage` persistence (with automatic legacy migration).

## Red Ranger Progression & Customization

- **7 Upgrade Tracks** (each capped at `LV.5`, cost `100 + currentLevel * 80` Morph Cores):
  - `weapon` (`Ignis Blade` — melee/combo damage)
  - `armor` (`Armor Plating` — max HP)
  - `speed` (`Thruster Boots` — movement speed)
  - `energy` (`Energy Core` — max energy & regen/sec)
  - `special` (`Inferno Wave` — damage & cooldown reduction)
  - `ultimate` (`Solaris Meteor` — ultimate damage)
  - `zord` (`Zord Reactor` — Zord duration & charge rate)
- **4 Live Armor Trims** (`crimson`, `solar`, `obsidian`, `prime`): tint the chest core, visor, sword energy trail, and aura ring in both Hangar preview and combat via `RedRangerGlbRig.setArmorTrim()`.

## Combat System (10 Moves)

| Move | Input | Notes |
| --- | --- | --- |
| `light1`, `light2`, `light3` | LMB | 3-hit Ignis Blade combo with escalating damage, poise, and knockback on hit 3 |
| `sprint` | Shift + LMB (opener) | Lunging guard-break slash |
| `aerial` | LMB while airborne | Slam impact on landing (`breaksShield`) |
| `heavy` | RMB tap | High poise guard-breaking cleave |
| `charged` | RMB hold (`≥0.45s`) | Charged flare slash (`2.95x` damage, `88` poise, breaks shields) |
| `special` | `Q` | Inferno Wave radial AoE (`breaksShield`, scales with `special` upgrade) |
| `ultimate` | `X` | Solaris Meteor high-impact AoE (`5.8x` damage, `160` poise) |
| `finisher` | Contextual prompt | Available on staggered enemies or non-major-boss enemies at `≤28%` HP within `8m` |

- Single-swing hit deduplication via `filterUnhitTargets()` and per-strike `hitEnemyIds`.
- Frontal Shield Guardian blocking (`dot > 0.35` cuts light damage to `22%`); flanking, rear hits, stagger, and guard-breaking moves bypass the shield.
- Hit-stop, camera shake, slash VFX, sparks, and floating damage text scaled by move spec.

## 12 Enemy Archetypes & Coordinated AI

1. `trooper` — Shadow Trooper (baseline melee grunt)
2. `brute` — Obsidian Brute (high-HP/poise heavy)
3. `blaster` — Void Blaster (ranged kiter)
4. `assassin` — Shadow Assassin (fast flanker)
5. `shield` — Aegis Sentinel (frontal barrier, slower turning to reward flanking)
6. `berserker` — Crimson Berserker (enrages at `≤45%` HP: faster speed, shorter cooldown, glowing aura)
7. `commander` — Legion Commander (grants `+22%` speed aura to non-boss allies within `12m`)
8. `flyer` — Sky Reaver Drone (elevated hover bobbing, strafing ranged bolts)
9. `specialist` — Plasma Adept (spawns telegraphed AoE `HazardZone` rings at the player's position)
10. `miniboss` — Dread Champion (2-phase escalating mini-boss)
11. `boss` — World Boss (e.g., Warlord Krax; 3-phase multi-pattern boss)
12. `finalboss` — Shadow Emperor Zyrex (Lv.30 3-phase finale)

- **Group Attack-Token Coordinator**: `assignAttackTokens()` limits concurrent attackers to at most `2` non-boss melee and `2` ranged enemies while prioritizing bosses and active windups. Unassigned enemies orbit/strafe instead of dogpiling.
- **Boss Mechanics**: 2-phase (`miniboss`, `<50%`) and 3-phase (`boss`/`finalboss`, `<66%` and `<33%`) transitions with shockwaves/banners, cycling patterns (`slam`, `barrage`, `beam`, `charge`, `nova`), and `vulnerableTimer` recovery windows (`1.5s–2.0s`) after high-commitment moves.

## 30-Level Campaign Bands

- **World 1 (Lv.1–5, Earth: Neo City)**: Tutorial, beacons, heavies, squad AI, Lv.5 Boss.
- **World 2 (Lv.6–10)**: Heavy, ranged, and hovering `flyer` units.
- **World 3 (Lv.11–15)**: `assassin` flankers, `shield` guardians, mixed formations.
- **World 4 (Lv.16–20)**: `berserker`, `specialist`, `commander`, and `miniboss` encounters.
- **World 5 (Lv.21–25)**: Combined-arms waves and orbital bosses.
- **World 6 (Lv.26–30, Final War)**: Gauntlets, elites, mini-bosses, and Lv.30 Final Boss `SHADOW EMPEROR ZYREX`.

## Verification Results

- `npm run lint` (`oxlint`): **0 warnings, 0 errors** (32 files).
- `npm test`: **28/28 tests passed** across 6 suites (`animationState`, `combatAndAi`, `dispose`, `perfMonitor`, `redRangerGlb`, `saveAndCampaign`).
- `npm run build` (`tsc -b && vite build`): **passed in 3.43s** (`dist/assets/index-*.js` = `2,245.13 kB` / `594.96 kB` gzip; lazy `glTF` chunk = `1,136.68 kB` / `274.17 kB` gzip).
- Live Browser QA (`http://127.0.0.1:5181/`):
  - Title screen, Hangar (7 upgrades, 4 live Armor Trims, 4 Morph Tiers, Tyranno Rex Zord), Missions (6 worlds / 30 levels + quick-launch buttons), Lv.1 combat (`WASD`, `LMB`, `RMB`, `C` dash, `R` morph -> Super Mode), Lv.30 Final Boss (`SHADOW EMPEROR ZYREX · P1 · 6831 / 6831` in Wave 2/2 with Megazord active), and Pause -> Restart all **PASS** with **0 JS console errors**.

## Known Limitations

- The headless browser QA sandbox does not expose `page.networkRequests()` (`NETWORK_CAPTURE_UNAVAILABLE`), so individual subresource HTTP statuses (such as `red_ranger_lod1.glb`) were not directly captured in that run (visual 3D Red Ranger model did load and cleared the loading banner).
- Enemy silhouettes in `EnemyManager.ts` are built with procedural Babylon.js PBR/Standard meshes rather than custom rigged GLB models.
- Existing `RangerMesh.ts` retains unreachable non-Red fallback profile branches (`blue`, `yellow`, `black`, `pink`, `gold`) inside the procedural fallback class; these are unused at runtime and can be pruned in a future cleanup.
- Performance baseline numbers on real hardware GPUs remain outside this VM (remote VM renders via software WebGL / SwiftShader).
