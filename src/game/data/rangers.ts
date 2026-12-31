import type { RangerSpec } from '../types';

export const RED_RANGER: RangerSpec = {
  id: 'red',
  slot: 1,
  name: 'Red Ranger',
  codename: 'BLAZE VANGUARD',
  role: 'Solo Striker · Ignis Blade',
  element: 'Fire',
  primaryColor: '#e02424',
  secondaryColor: '#f8fafc',
  accentColor: '#ffb703',
  visorColor: '#0c0f16',
  emissiveColor: '#ff5522',
  weaponName: 'Ignis Power Sword',
  weaponType: 'sword',
  specialName: 'Inferno Wave',
  specialDesc: 'Unleashes a triple blazing shockwave slash that shatters enemy guards.',
  ultimateName: 'Solaris Meteor',
  ultimateDesc: 'Calls down a towering solar pillar and judgment beams across the arena.',
  stats: { power: 88, speed: 82, armor: 82, energy: 84 },
  baseHp: 145,
  baseSpeed: 10.8,
  attackDamage: 24,
  heavyDamage: 48,
  attackRange: 4.6,
  attackCooldown: 0.34,
  zord: {
    id: 'tyranno',
    name: 'Tyranno Rex Zord',
    archetype: 'tyranno',
    weaponName: 'Thermal Jaw Cannon',
    abilityName: 'Magma Roar Beam',
    primaryColor: '#c81e1e',
    secondaryColor: '#cbd5e1',
    emissiveColor: '#ff6b1a',
    heightScale: 1.05,
  },
};

export const RANGERS: RangerSpec[] = [RED_RANGER];

export const RANGER_MAP: Record<'red', RangerSpec> = {
  red: RED_RANGER,
};
