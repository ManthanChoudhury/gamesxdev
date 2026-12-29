# Red Ranger (Blaze Vanguard) – 3D Character Asset Specification

## 1. Art Direction & Proportions
- **Style**: Original futuristic Japanese anime 3D hero armor (sharp angular bevels, heroic athletic V-taper, layered mechanical plates over hex-weave dark undersuit, controlled cel-ink silhouette outline).
- **Height**: `1.88 m` (feet grounded at `Y = 0.0`, facing `+Z` in glTF/Babylon.js).
- **Proportions**: 7.8 heads tall athletic hero build, tapered waist, broad sculpted pectorals, angular mechanical shoulder pauldrons, sleek forearm gauntlets, articulated knee guards, sculpted combat boots, aerodynamic flowing dual-layered energy scarf.
- **Color Palette**:
  - Primary Crimson Armor: `#d91c1c` (semi-gloss metallic paint, roughness `0.26`, metallic `0.55`)
  - Secondary Pearl White Armor: `#f1f5f9` (roughness `0.24`, metallic `0.32`)
  - Titanium Silver Mechanical Trim: `#cbd5e1` (roughness `0.18`, metallic `0.88`)
  - Dark Tech-Hex Undersuit: `#141923` (roughness `0.72`, metallic `0.12`)
  - Smoked Gloss Visor: `#090d16` with subtle orange HUD glint (roughness `0.06`, metallic `0.95`)
  - Energy Core & Conduits (Emissive): `#ff6a1a` (core) / `#ffaa33` (hot edge)

## 2. Deliverables & Polycount Budgets
| Asset | Path | Shipped Triangles / Size | Notes |
| --- | --- | --- | --- |
| LOD0 Hero Rig | `public/models/red_ranger.glb` | `11,624` tris (`1.15 MB`) | Lofted cohesive anime armor & anatomy, full 20 animation clips, 9 embedded PBR textures |
| LOD1 Perf Rig | `public/models/red_ranger_lod1.glb` | `5,542` tris (`902 KB`) | Decimated (`ratio=0.48`) armor for `performance` graphics preset & distant rendering |
| Blender Source | `assets/blender/red_ranger.blend` | Source | Master file with Armature, Actions, PBR materials |
| Build Scripts | `assets/blender/generate_textures.py` + `build_red_ranger.py` | Pipeline | Reproducible headless Blender 4.0 build |

## 3. Mesh Part Hierarchy (Transformation Reveal Support)
Named meshes allow live progressive transformation assembly in Babylon.js:
- `u_pelvis`, `u_ab`, `u_chest`, `u_neck`, `u_th_L/R`, `u_cf_L/R`, `u_ua_L/R`, `u_fa_L/R` — Seamless lofted athletic undersuit with joint caps (always visible)
- `RR_CivHead` & `RR_CivHair` — Stylized anime face & swept layered bangs (visible in Normal Mode `tier === 0`)
- `RR_Helmet`, `RR_HelmetCrest`, `RR_Visor`, `RR_Faceplate` — Aerodynamic helmet, wrap-around V-visor & swept fins (Tier 1+)
- `RR_ArmorChest`, `RR_ArmorAbs`, `RR_ArmorBack`, `RR_Belt`, `RR_EnergyCore` — V-chevron chest, abs, thrusters, belt & hex core (Tier 1+)
- `RR_Pauldron_L/R`, `RR_Gauntlet_L/R`, `RR_Tasset_L/R` — Seated layered limb & hip armor (Tier 1+)
- `RR_Knee_L/R`, `RR_Greave_L/R`, `RR_Boot_L/R` — Diamond knees, contoured greaves & armored boots (Tier 1+)
- `RR_Scarf` — Twin S-curved swallowtail ribbons bound to `Scarf_1..3` (Tier 1+)
- `RR_SuperArmor` — Upgraded battlizer shoulder blades & cores (Tier 2+)
- `RR_UltimateWings`, `RR_UltimateHalo` — Radiant soaring solar wing array & crown halo (Tier 3+)
- `RR_Sword` — Original futuristic *Ignis Energy Blade* bound to `Hand_R` (Tier 1+)

## 4. Skeletal Armature (26 Bones)
`Root` → `Hips` → `Spine` → `Chest` → `Neck` → `Head`, `Scarf_1` → `Scarf_2` → `Scarf_3`, `Shoulder_L/R` → `UpperArm_L/R` → `Forearm_L/R` → `Hand_L/R` (`WeaponSocket` on `Hand_R`), `Thigh_L/R` → `Calf_L/R` → `Foot_L/R`, `Wing_L/R`.

## 5. Animation Clips (20 NLA Actions, 30 FPS)
`Idle`, `Walk`, `Run`, `Sprint`, `Jump`, `Fall`, `Landing`, `Dodge`, `LightAttack1`, `LightAttack2`, `LightAttack3`, `HeavyAttack`, `SpecialAttack`, `UltimateAttack`, `HitReaction`, `Knockback`, `Victory`, `Defeat`, `Transformation`, `SwordFinisher`.

## 6. Runtime Animation Controller, Combat Sync & Lifecycle (`RedRangerGlbRig.ts`)
- **Cross-Fade Controller**: Explicit `AnimationGroup` weight blending (`setWeightForAllAnimatables`) with per-clip fade durations (`0.06s–0.22s`), preventing abrupt `stop()` pops or per-frame restarts.
- **Priority Ladder**: `Victory/Defeat (100)` > `Transformation (90)` > `SwordFinisher (82)` > `UltimateAttack (80)` > `SpecialAttack (70)` > `Knockback (65)` > `HitReaction (60)` > `Dodge (55, cancels recovery)` > `HeavyAttack (50)` > `LightAttack3/2/1 (48/46/45)` > `Landing (28)` > `Fall (22)` > `Jump (20)` > `Sprint/Run/Walk (14/12/10)` > `Idle (0)`.
- **Locomotion Sync**: `Walk`/`Run`/`Sprint` `speedRatio` scales dynamically to actual horizontal velocity (`playerVel.x/z`) with ground acceleration/deceleration and attack-stance throttling (`0.24x`) to minimize foot sliding.
- **Sword Socket & Hit Timing**: `rr_weapon_socket` attached to `Hand_R` anchors synchronized blade glow streaks and impact sparks; Red Ranger hits resolve via `pendingStrikes` at clip impact windows (`~32–36%` light combo, `0.22s` heavy, `0.34s` finisher, `0.22s` Inferno Wave, `0.38s` ultimate) and `SwordFinisher` triggers on heavy strikes against staggered foes or bosses below 25% HP.
- **4-Tier Morph Polish**: Smooth eased scale/emissive transitions (`easeOutBack`/`easeOutCubic`) on cloned per-rig `EnergyCore` and `Visor` PBR materials with shockwave/blast synchronized to transformation apex (`p >= 0.52`).
- **Scene-Scoped Caching & Disposal**: `WeakMap<Scene, Map<string, Promise<AssetContainer>>>` disposes cached containers on `scene.onDisposeObservable`, retries transient failures once before falling back to procedural `RangerRig`, guards async callbacks after disposal, and registers/unregisters only geometry shadow casters (`getShadowCasterMeshes()`).
