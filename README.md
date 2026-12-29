# Power Rangers – Rise of the Zords

A 3D futuristic browser action-RPG built with **Babylon.js**, **TypeScript**, **React**, and **Vite**.

## Features Implemented

- **6 Playable Rangers** (`Red`, `Blue`, `Yellow`, `Black`, `Pink` + unlockable `Gold` Ranger):
  - Unique articulated 3D armor, helmet/visor, distinct weapons (Sword, Plasma Lance, Dual Blades, Seismic Axe, Starlight Bow, Solar Staff), fighting styles, elemental Special (`Q`), and Ultimate (`X`) attacks.
  - Mid-combat squad switching (`1–5`, `6` for Gold).
- **4-Tier Transformation System (`R`)**:
  - `Normal Mode` → `Ranger Mode` → `Super Mode` → `Ultimate Mode` with live visual armor evolution, battlizer shoulder fins, radiant wings/halo, levitating morph animation, and stat scaling.
- **Zord Summoning & Megazord Battles (`Z` / `M`)**:
  - Individual articulated 3D Zord for every Ranger (Tyranno Rex, Tricera Tank, Sabertooth, Mastodon Crusher, Ptera Wing, Gold Dragon) with orbital drop-in and rear jet thrusters.
  - Combine all 5 Zords into the colossal **Megazord** equipped with the glowing Power Sword to clash against giant bosses.
- **6 Worlds / 30-Level Campaign Architecture**:
  - World 1: Earth: Neo City (Lv. 1–5)
  - World 2: Desert Planet (Lv. 6–10)
  - World 3: Frozen Kingdom (Lv. 11–15)
  - World 4: Shadow Fortress (Lv. 16–20)
  - World 5: Galactic Empire (Lv. 21–25)
  - World 6: Final War (Lv. 26–30)
  - Distinct biome palettes, procedural canvas textures, interactive Energy Beacons (`E`), escalating enemy waves (`Shadow Trooper`, `Void Blaster`, `Obsidian Brute`, and multi-phase giant `Bosses`).
- **Procedural Web Audio Synthesizer & LocalStorage Save System**:
  - Built-in synthesized combat SFX, morph sweeps, Zord horns, and Megazord fanfare with mute toggle.
  - Saves unlocked levels, completion stars, high scores, Ranger XP, and Gold Ranger unlock status.

## Controls

| Key | Action |
| --- | --- |
| `W / A / S / D` | Move Ranger / Zord |
| `Mouse / MMB` | Camera look (click canvas to lock, or hold Middle-Click & drag) |
| `Left Click` | Normal attack (3-hit combo / Zord cannon / Megazord sword) |
| `Right Click` | Heavy attack / Shockwave slam |
| `C / Ctrl` | Dodge Dash (fast evade burst with brief i-frames) |
| `F / Tab` | Target Lock-On (auto-frame boss or nearest enemy) |
| `Space` | Jump |
| `Shift` | Sprint |
| `E` | Activate Energy Beacon |
| `R` | Transform (`Normal → Ranger → Super → Ultimate`) |
| `Q` | Special ability (elemental wave, shield, or team heal) |
| `Z` | Summon individual Zord |
| `M` | Combine into Megazord |
| `X` | Ultimate attack |
| `1–5` (`6`) | Switch Ranger (`6` unlocks with Gold Ranger) |
| `Esc / P` | Pause / Resume |

## Development

```bash
npm install
npm run dev
npm run build
```

## Red Ranger GLB Asset Pipeline

Red Ranger (`Blaze Vanguard`) uses a Blender 4.0 rigged, PBR-textured, 20-clip skeletal GLB asset (`public/models/red_ranger.glb` LOD0 `11,624` tris / `1.15 MB`, and `public/models/red_ranger_lod1.glb` LOD1 `5,542` tris / `902 KB` for `PERFORMANCE` graphics mode). See [RED_RANGER_ASSET_SPEC.md](assets/blender/RED_RANGER_ASSET_SPEC.md).

```bash
python3 assets/blender/generate_textures.py
blender --background --python assets/blender/build_red_ranger.py
```

## Project Architecture

```text
assets/blender/           # Red Ranger PBR texture generator, Blender build script, spec & .blend master
public/models/            # Exported LOD0/LOD1 GLB assets (red_ranger.glb, red_ranger_lod1.glb)
src/
├── components/           # React menus, Ranger Hangar, 30-level map, Controls, HUD
└── game/
    ├── audio/            # Procedural Web Audio synthesizer
    ├── data/             # Ranger roster & 6-world 30-level campaign specs
    ├── entities/         # RedRangerGlbRig adapter + articulated 3D Rangers, Zords, Megazord, Enemies & Bosses
    ├── save/             # LocalStorage save manager & XP progression
    ├── vfx/              # AnimeStyle, shockwaves, pillars, slash arcs, beams, explosions
    ├── world/            # Procedural multi-biome 3D environment & beacons
    ├── GameEngine.ts     # Core Babylon.js loop, camera, combat, AI, wave manager
    └── types.ts          # Shared game types & balance constants
```
