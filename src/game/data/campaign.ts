import type { LevelSpec, LevelWave, WorldId, WorldSpec } from '../types';

export const WORLDS: WorldSpec[] = [
  {
    id: 'earth',
    index: 1,
    name: 'Earth: Neo City',
    subtitle: 'World 1 · Levels 1–5',
    levels: [1, 5],
    description: 'Master Red Ranger blade combat against Shadow Legion scouts and repel giant Warlord Krax.',
    palette: {
      skyTop: '#071326',
      skyBottom: '#1c3d6e',
      fog: '#13284a',
      fogDensity: 0.0052,
      groundBase: '#1b2434',
      groundGrid: '#38bdf8',
      accent: '#38bdf8',
      ambient: '#8fb4e8',
      sunColor: '#e0f2fe',
      sunIntensity: 1.35,
      buildingBase: '#141e30',
      buildingGlow: '#38bdf8',
    },
  },
  {
    id: 'desert',
    index: 2,
    name: 'Desert Planet',
    subtitle: 'World 2 · Levels 6–10',
    levels: [6, 10],
    description: 'Push through Obsidian Brutes, Void Blasters, and Sky Reaver Drones across solar dunes.',
    palette: {
      skyTop: '#3b1e0f',
      skyBottom: '#d97706',
      fog: '#9a4f1b',
      fogDensity: 0.0065,
      groundBase: '#7c4a21',
      groundGrid: '#fbbf24',
      accent: '#fbbf24',
      ambient: '#fed7aa',
      sunColor: '#fef3c7',
      sunIntensity: 1.65,
      buildingBase: '#5b3417',
      buildingGlow: '#f59e0b',
    },
  },
  {
    id: 'frozen',
    index: 3,
    name: 'Frozen Kingdom',
    subtitle: 'World 3 · Levels 11–15',
    levels: [11, 15],
    description: 'Flank Aegis Shield Guardians and counter rapid Shadow Assassins on glacial tundras.',
    palette: {
      skyTop: '#091e3a',
      skyBottom: '#3b82f6',
      fog: '#1e4268',
      fogDensity: 0.0058,
      groundBase: '#335275',
      groundGrid: '#67e8f9',
      accent: '#67e8f9',
      ambient: '#bae6fd',
      sunColor: '#f0f9ff',
      sunIntensity: 1.5,
      buildingBase: '#1e3a5f',
      buildingGlow: '#67e8f9',
    },
  },
  {
    id: 'fortress',
    index: 4,
    name: 'Shadow Fortress',
    subtitle: 'World 4 · Levels 16–20',
    levels: [16, 20],
    description: 'Break through Legion Commanders, Crimson Berserkers, Plasma Adepts, and Dread Champions.',
    palette: {
      skyTop: '#16090b',
      skyBottom: '#4c1118',
      fog: '#290d11',
      fogDensity: 0.0065,
      groundBase: '#1d161a',
      groundGrid: '#f97316',
      accent: '#f97316',
      ambient: '#c29086',
      sunColor: '#ffedd5',
      sunIntensity: 1.15,
      buildingBase: '#181216',
      buildingGlow: '#ef4444',
    },
  },
  {
    id: 'galactic',
    index: 5,
    name: 'Galactic Empire',
    subtitle: 'World 5 · Levels 21–25',
    levels: [21, 25],
    description: 'Endure combined-arms orbital squads and deploy the Tyranno Rex Zord against Armada Titan.',
    palette: {
      skyTop: '#040814',
      skyBottom: '#0f2942',
      fog: '#0a192f',
      fogDensity: 0.0042,
      groundBase: '#121c2e',
      groundGrid: '#22d3ee',
      accent: '#22d3ee',
      ambient: '#93c5fd',
      sunColor: '#e0f2fe',
      sunIntensity: 1.4,
      buildingBase: '#0d1525',
      buildingGlow: '#22d3ee',
    },
  },
  {
    id: 'final',
    index: 6,
    name: 'Final War',
    subtitle: 'World 6 · Levels 26–30',
    levels: [26, 30],
    description: 'The ultimate Red Ranger gauntlet ending with Shadow Emperor Zyrex at the galactic rift.',
    palette: {
      skyTop: '#180507',
      skyBottom: '#7f1d1d',
      fog: '#3d0e11',
      fogDensity: 0.0055,
      groundBase: '#1b1417',
      groundGrid: '#facc15',
      accent: '#facc15',
      ambient: '#fecaca',
      sunColor: '#fef08a',
      sunIntensity: 1.5,
      buildingBase: '#1f1315',
      buildingGlow: '#facc15',
    },
  },
];

export const WORLD_MAP: Record<WorldId, WorldSpec> = WORLDS.reduce(
  (acc, w) => {
    acc[w.id] = w;
    return acc;
  },
  {} as Record<WorldId, WorldSpec>
);

const LEVEL_META: Record<number, { title: string; objective: string; focusTag: string }> = {
  1: { title: 'Skyline Breach', objective: 'Master sword combos, dodge dash & clear the Shadow Vanguard', focusTag: 'TUTORIAL' },
  2: { title: 'Relay Overcharge', objective: 'Activate energy beacons under trooper & blaster fire', focusTag: 'BEACONS' },
  3: { title: 'Iron Convoy', objective: 'Shatter Obsidian Brutes with heavy attacks & sprint slashes', focusTag: 'HEAVY' },
  4: { title: 'Command Core', objective: 'Hold the nexus against coordinated mixed vanguard squads', focusTag: 'SQUAD AI' },
  5: { title: 'Rise of the Zords', objective: 'Summon the Tyranno Zord & topple Giant Warlord KRAX!', focusTag: 'BOSS' },
  6: { title: 'Dune Outpost', objective: 'Intercept ranged Void Blasters & Sky Reaver Drones', focusTag: 'RANGED' },
  7: { title: 'Sunken Obelisk', objective: 'Sync desert beacons while dodging aerial fire', focusTag: 'FLYERS' },
  8: { title: 'Sandstorm Ambush', objective: 'Crush heavy Brute flanks across open dunes', focusTag: 'HEAVY' },
  9: { title: 'Scorpion Trench', objective: 'Defeat the desert Dread Champion & escort squad', focusTag: 'MINI-BOSS' },
  10: { title: 'Colossus of Dunes', objective: 'Battle Solar Scorpionus in a 3-phase giant clash!', focusTag: 'BOSS' },
  11: { title: 'Glacier Landing', objective: 'Flank Aegis Shield Guardians or break guards with Heavy/Q', focusTag: 'SHIELDS' },
  12: { title: 'Aurora Spires', objective: 'Restore crystal relays amidst Shadow Assassin ambushes', focusTag: 'ASSASSINS' },
  13: { title: 'Frostbite Swarm', objective: 'Survive fast assassin-flanker + shield phalanx squads', focusTag: 'MIXED' },
  14: { title: 'Sub-Zero Vault', objective: 'Shatter the Glacial Champion & guarded barricade', focusTag: 'MINI-BOSS' },
  15: { title: 'Cryo Leviathan', objective: 'Defeat the 3-phase Frost Monarch with Red Zord power', focusTag: 'BOSS' },
  16: { title: 'Obsidian Approach', objective: 'Cut down Crimson Berserkers before they enrage', focusTag: 'BERSERKERS' },
  17: { title: 'Reactor Ring', objective: 'Sabotage relays guarded by Plasma Adepts & Aegis units', focusTag: 'CASTERS' },
  18: { title: 'Guard Captain', objective: 'Eliminate the Legion Commander buffing the garrison', focusTag: 'COMMANDER' },
  19: { title: 'Blood Foundry', objective: 'Topple dual elite squads & the Foundry Champion', focusTag: 'MINI-BOSS' },
  20: { title: 'Warden Dreadnought', objective: 'Break the armored Siege Warden across 3 phases', focusTag: 'BOSS' },
  21: { title: 'Orbital Drop', objective: 'Clear combined flyers, adepts & frontline shields', focusTag: 'COMBINED' },
  22: { title: 'Starlight Conduit', objective: 'Charge orbital jump beacons under relentless fire', focusTag: 'BEACONS' },
  23: { title: 'Void Squadron', objective: 'Defeat dual Commanders and their ranged air support', focusTag: 'ELITES' },
  24: { title: 'Bridge Assault', objective: 'Defeat the Armada Champion before entering orbit core', focusTag: 'MINI-BOSS' },
  25: { title: 'Armada Titan', objective: 'Megazord-scale orbital duel vs. Armada Titan!', focusTag: 'BOSS' },
  26: { title: 'Rift Threshold', objective: 'Hold the breach against Berserkers & Assassins', focusTag: 'GAUNTLET' },
  27: { title: 'Shattered Horizon', objective: 'Power Omega beacons while dodging plasma barrages', focusTag: 'BEACONS' },
  28: { title: 'Legion Royal Guard', objective: 'Outlast Commanders, Shields & enraged Berserkers', focusTag: 'ELITES' },
  29: { title: 'Eve of Destiny', objective: 'Vanquish the Rift Champion guarding the throne', focusTag: 'MINI-BOSS' },
  30: { title: 'Emperor of Shadow', objective: 'Final 3-phase battle vs. Shadow Emperor Zyrex!', focusTag: 'FINAL BOSS' },
};

const BOSS_NAMES: Record<WorldId, string> = {
  earth: 'WARLORD KRAX',
  desert: 'SOLAR SCORPIONUS',
  frozen: 'FROST MONARCH',
  fortress: 'WARDEN DREADNOUGHT',
  galactic: 'ARMADA TITAN',
  final: 'SHADOW EMPEROR ZYREX',
};

const MINIBOSS_NAMES: Record<WorldId, string> = {
  earth: 'VANGUARD REX',
  desert: 'SANDSTORM WARDEN',
  frozen: 'GLACIAL CHAMPION',
  fortress: 'FOUNDRY EXECUTIONER',
  galactic: 'ARMADA SENTINEL',
  final: 'RIFT HARBINGER',
};

export const CAMPAIGN_LEVELS: LevelSpec[] = Array.from({ length: 30 }, (_, idx) => {
  const level = idx + 1;
  const world = WORLDS.find((w) => level >= w.levels[0] && level <= w.levels[1])!;
  const localIdx = level - world.levels[0]; // 0..4
  const isBoss = localIdx === 4;
  const isMiniBoss = localIdx === 3 && level >= 9;
  const isFinal = level === 30;
  const scaleFactor = 1 + (level - 1) * 0.14;
  const meta = LEVEL_META[level];

  const waves: LevelWave[] = [];

  if (isBoss) {
    waves.push({
      troopers: Math.max(2, 4 - Math.floor(level / 12)),
      blasters: level >= 6 ? 2 : 1,
      brutes: 1,
      shields: level >= 11 ? 1 : 0,
      assassins: level >= 11 ? 1 : 0,
      flyers: level >= 6 ? 1 : 0,
      berserkers: level >= 16 ? 1 : 0,
      specialists: level >= 16 ? 1 : 0,
      commanders: level >= 21 ? 1 : 0,
      beaconCount: 2,
    });
    waves.push({
      troopers: level >= 26 ? 2 : 1,
      blasters: level >= 15 ? 1 : 0,
      brutes: 0,
      flyers: level >= 20 ? 1 : 0,
      bossKind: isFinal ? 'finalboss' : 'boss',
      bossName: BOSS_NAMES[world.id],
      bossHp: Math.round((isFinal ? 1350 : 920) * scaleFactor),
      bossScale: isFinal ? 2.7 : 2.38,
      isGiantBoss: true,
    });
  } else if (level <= 5) {
    // Band 1: Basic combat, groups, tutorial
    waves.push({
      troopers: 3 + localIdx,
      blasters: localIdx >= 1 ? 1 : 0,
      brutes: localIdx >= 2 ? 1 : 0,
      beaconCount: localIdx === 1 ? 3 : level === 1 ? 2 : 0,
    });
    waves.push({
      troopers: 3 + localIdx,
      blasters: localIdx >= 1 ? 2 : 1,
      brutes: localIdx >= 2 ? 1 : 0,
      assassins: localIdx === 3 ? 1 : 0,
    });
  } else if (level <= 10) {
    // Band 2: Heavy enemies, ranged & flyers
    waves.push({
      troopers: 2,
      blasters: 2,
      brutes: 1,
      flyers: localIdx >= 1 ? 2 : 1,
      beaconCount: localIdx === 1 ? 3 : 0,
    });
    waves.push({
      troopers: 2,
      blasters: 2,
      brutes: 2,
      flyers: 1,
      ...(isMiniBoss
        ? {
            bossKind: 'miniboss' as const,
            bossName: MINIBOSS_NAMES[world.id],
            bossHp: Math.round(460 * scaleFactor),
            bossScale: 1.65,
          }
        : {}),
    });
  } else if (level <= 15) {
    // Band 3: Assassins, Shield Guardians & mixed squads
    waves.push({
      troopers: 2,
      blasters: 1,
      brutes: 0,
      shields: 2,
      assassins: 2,
      beaconCount: localIdx === 1 ? 3 : 0,
    });
    waves.push({
      troopers: 1,
      blasters: 1,
      brutes: 1,
      shields: 2,
      assassins: 2,
      flyers: 1,
      ...(isMiniBoss
        ? {
            bossKind: 'miniboss' as const,
            bossName: MINIBOSS_NAMES[world.id],
            bossHp: Math.round(490 * scaleFactor),
            bossScale: 1.68,
          }
        : {}),
    });
  } else if (level <= 20) {
    // Band 4: Berserkers, Specialists, Commanders & Mini-Bosses
    waves.push({
      troopers: 1,
      blasters: 1,
      brutes: 1,
      berserkers: 2,
      specialists: 1,
      commanders: localIdx >= 2 ? 1 : 0,
      beaconCount: localIdx === 1 ? 3 : 0,
    });
    waves.push({
      troopers: 0,
      blasters: 1,
      brutes: 1,
      shields: 1,
      berserkers: 2,
      specialists: 1,
      commanders: 1,
      ...(isMiniBoss
        ? {
            bossKind: 'miniboss' as const,
            bossName: MINIBOSS_NAMES[world.id],
            bossHp: Math.round(520 * scaleFactor),
            bossScale: 1.72,
          }
        : {}),
    });
  } else if (level <= 25) {
    // Band 5: Large combined encounters & orbital bosses
    waves.push({
      troopers: 1,
      blasters: 1,
      brutes: 1,
      shields: 1,
      assassins: 2,
      flyers: 2,
      specialists: 1,
      beaconCount: localIdx === 1 ? 3 : 0,
    });
    waves.push({
      troopers: 0,
      blasters: 1,
      brutes: 1,
      shields: 2,
      berserkers: 2,
      flyers: 1,
      commanders: 1,
      ...(isMiniBoss
        ? {
            bossKind: 'miniboss' as const,
            bossName: MINIBOSS_NAMES[world.id],
            bossHp: Math.round(540 * scaleFactor),
            bossScale: 1.75,
          }
        : {}),
    });
  } else {
    // Band 6: Final War elite gauntlets
    waves.push({
      troopers: 0,
      blasters: 1,
      brutes: 1,
      shields: 2,
      assassins: 2,
      berserkers: 2,
      specialists: 1,
      commanders: 1,
      beaconCount: localIdx === 1 ? 3 : 0,
    });
    waves.push({
      troopers: 0,
      blasters: 1,
      brutes: 2,
      shields: 1,
      assassins: 2,
      flyers: 2,
      berserkers: 2,
      specialists: 1,
      commanders: 1,
      ...(isMiniBoss
        ? {
            bossKind: 'miniboss' as const,
            bossName: MINIBOSS_NAMES[world.id],
            bossHp: Math.round(580 * scaleFactor),
            bossScale: 1.78,
          }
        : {}),
    });
  }

  return {
    level,
    worldId: world.id,
    title: meta.title,
    objective: meta.objective,
    focusTag: meta.focusTag,
    isTutorial: level === 1,
    isBossLevel: isBoss,
    isMiniBossLevel: isMiniBoss,
    isMegazordLevel: isBoss,
    waves,
    rewardXp: Math.round(130 * scaleFactor),
    recommendedPower: Math.round(70 + level * 14),
  };
});

export function getLevelSpec(level: number): LevelSpec {
  return CAMPAIGN_LEVELS[Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, level - 1))];
}
