import type { LevelSpec, WorldId, WorldSpec } from '../types';

export const WORLDS: WorldSpec[] = [
  {
    id: 'earth',
    index: 1,
    name: 'Earth: Neo City',
    subtitle: 'World 1 · Levels 1–5',
    levels: [1, 5],
    description: 'Defend the neon metropolis from the Shadow Legion vanguard and repel their first giant warlord.',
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
    description: 'Battle through ancient sandstone ruins swept by alien solar storms to claim the Desert Zord.',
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
    description: 'Overcome glacial ice beasts and unlock the Super Transformation matrix across crystal tundras.',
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
    description: 'Storm the obsidian citadel defended by elite Shadow Lieutenants and fortified Zord reactors.',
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
    description: 'Deploy Megazord strikes across orbital star-decks orbiting the Shadow Legion mothership.',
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
    description: 'The ultimate showdown against the Shadow Emperor at the core of the galactic rift.',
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

const LEVEL_TITLES: Record<number, { title: string; objective: string }> = {
  1: { title: 'Skyline Breach', objective: 'Secure Neo City Plaza & defeat the Shadow Vanguard' },
  2: { title: 'Relay Overcharge', objective: 'Activate energy beacons & repel incoming troopers' },
  3: { title: 'Iron Convoy', objective: 'Break through Obsidian Brutes & Void Blasters' },
  4: { title: 'Command Core', objective: 'Hold the central nexus against elite squads' },
  5: { title: 'Rise of the Zords', objective: 'Summon your Zord & defeat Giant Warlord KRAX!' },
  6: { title: 'Dune Outpost', objective: 'Clear Shadow raiders from the solar ridge' },
  7: { title: 'Sunken Obelisk', objective: 'Sync desert energy beacons under fire' },
  8: { title: 'Sandstorm Ambush', objective: 'Survive heavy assault squads' },
  9: { title: 'Scorpion Trench', objective: 'Eliminate armored brutes guarding the gate' },
  10: { title: 'Colossus of Dunes', objective: 'Combine the Megazord vs. Dune Titan' },
  11: { title: 'Glacier Landing', objective: 'Establish perimeter on the frozen shelf' },
  12: { title: 'Aurora Spires', objective: 'Restore crystal relay beacons' },
  13: { title: 'Frostbite Swarm', objective: 'Repel rapid strike squads' },
  14: { title: 'Sub-Zero Vault', objective: 'Crack the Shadow ice barricade' },
  15: { title: 'Cryo Leviathan', objective: 'Destroy the Giant Frost Monarch' },
  16: { title: 'Obsidian Approach', objective: 'Breach the outer fortress gate' },
  17: { title: 'Reactor Ring', objective: 'Sabotage power relays across the deck' },
  18: { title: 'Guard Captain', objective: 'Defeat the fortress elite garrison' },
  19: { title: 'Blood Foundry', objective: 'Survive relentless brute waves' },
  20: { title: 'Warden Dreadnought', objective: 'Topple the Siege Mech Boss' },
  21: { title: 'Orbital Drop', objective: 'Secure the forward star-deck' },
  22: { title: 'Starlight Conduit', objective: 'Charge orbital jump beacons' },
  23: { title: 'Void Squadron', objective: 'Defeat ranged legion marksmen' },
  24: { title: 'Bridge Assault', objective: 'Break the final command bulkhead' },
  25: { title: 'Armada Titan', objective: 'Megazord clash in orbit' },
  26: { title: 'Rift Threshold', objective: 'Advance into the dark core' },
  27: { title: 'Shattered Horizon', objective: 'Power all Omega beacons' },
  28: { title: 'Legion Royal Guard', objective: 'Outlast the Emperor’s chosen elites' },
  29: { title: 'Eve of Destiny', objective: 'Clear the path to the throne' },
  30: { title: 'Emperor of Shadow', objective: 'Final Megazord Battle for the Universe' },
};

const BOSS_NAMES: Record<WorldId, string> = {
  earth: 'WARLORD KRAX',
  desert: 'SOLAR SCORPIONUS',
  frozen: 'FROST MONARCH',
  fortress: 'WARDEN DREADNOUGHT',
  galactic: 'ARMADA TITAN',
  final: 'SHADOW EMPEROR ZYREX',
};

export const CAMPAIGN_LEVELS: LevelSpec[] = Array.from({ length: 30 }, (_, idx) => {
  const level = idx + 1;
  const world = WORLDS.find((w) => level >= w.levels[0] && level <= w.levels[1])!;
  const localIdx = level - world.levels[0]; // 0..4
  const isBoss = localIdx === 4;
  const scaleFactor = 1 + (level - 1) * 0.14;
  const meta = LEVEL_TITLES[level];

  const waves = isBoss
    ? [
        {
          troopers: 3 + Math.floor(level * 0.25),
          blasters: 2 + Math.floor(level * 0.15),
          brutes: 1,
          beaconCount: 2,
        },
        {
          troopers: 2 + Math.floor(level * 0.15),
          blasters: 1,
          brutes: 0,
          bossName: BOSS_NAMES[world.id],
          bossHp: Math.round(900 * scaleFactor),
          bossScale: 2.35,
          isGiantBoss: true,
        },
      ]
    : [
        {
          troopers: 3 + localIdx + Math.floor(level * 0.2),
          blasters: localIdx >= 1 ? 1 + Math.floor(localIdx / 2) : 0,
          brutes: localIdx >= 2 ? 1 : 0,
          beaconCount: localIdx === 1 ? 3 : level === 1 ? 2 : 0,
        },
        {
          troopers: 4 + localIdx + Math.floor(level * 0.2),
          blasters: 1 + Math.floor(level * 0.12),
          brutes: localIdx >= 1 ? 1 + Math.floor(level * 0.08) : 0,
        },
        ...(localIdx >= 2
          ? [
              {
                troopers: 3 + Math.floor(level * 0.18),
                blasters: 2,
                brutes: 2,
                bossName: `${world.id.toUpperCase()} CHAMPION`,
                bossHp: Math.round(420 * scaleFactor),
                bossScale: 1.5,
                isGiantBoss: false,
              },
            ]
          : []),
      ];

  return {
    level,
    worldId: world.id,
    title: meta.title,
    objective: meta.objective,
    isTutorial: level === 1,
    isBossLevel: isBoss,
    isMegazordLevel: isBoss,
    unlocksGold: level === 5,
    waves,
    rewardXp: Math.round(120 * scaleFactor),
    recommendedPower: Math.round(70 + level * 12),
  };
});

export function getLevelSpec(level: number): LevelSpec {
  return CAMPAIGN_LEVELS[Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, level - 1))];
}
