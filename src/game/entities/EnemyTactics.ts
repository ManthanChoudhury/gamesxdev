import type { EnemyKind } from '../types';

export interface PlanarPoint {
  x: number;
  z: number;
}

export interface TacticalNeighbor {
  id: number;
  kind: EnemyKind;
  position: PlanarPoint;
}

export interface TacticalMoveOptions {
  id: number;
  kind: EnemyKind;
  position: PlanarPoint;
  playerPosition: PlanarPoint;
  preferredDistance: number;
  strafeSign: number;
  neighbors?: TacticalNeighbor[];
  minimumSeparation?: number;
}

/**
 * Returns a normalized steering vector toward a role-specific combat slot.
 * The function is pure so movement choices can be tested without a Babylon scene.
 */
export function calculateTacticalMoveVector(options: TacticalMoveOptions): PlanarPoint {
  const {
    kind,
    position,
    playerPosition,
    preferredDistance,
    strafeSign,
    neighbors = [],
    minimumSeparation = 2.6,
  } = options;

  const dx = position.x - playerPosition.x;
  const dz = position.z - playerPosition.z;
  const bearing = Math.atan2(dx, dz);
  const flankAngle = kind === 'assassin' ? 0.92
    : kind === 'blaster' || kind === 'flyer' || kind === 'specialist' ? 0.48
      : kind === 'commander' ? 1.05
        : kind === 'shield' ? 0
          : 0.2;
  const targetDistance = kind === 'commander'
    ? Math.max(8, preferredDistance)
    : preferredDistance;
  const targetBearing = bearing + flankAngle * (strafeSign >= 0 ? 1 : -1);
  const target = {
    x: playerPosition.x + Math.sin(targetBearing) * targetDistance,
    z: playerPosition.z + Math.cos(targetBearing) * targetDistance,
  };

  let moveX = target.x - position.x;
  let moveZ = target.z - position.z;
  const targetDistanceNow = Math.hypot(moveX, moveZ);
  if (targetDistanceNow < 0.55) {
    // Hold the slot while orbiting instead of freezing in one place.
    moveX = -Math.cos(targetBearing) * (strafeSign >= 0 ? 1 : -1);
    moveZ = Math.sin(targetBearing) * (strafeSign >= 0 ? 1 : -1);
  }

  // Lightweight local separation prevents enemies converging on the same point.
  let separationX = 0;
  let separationZ = 0;
  for (const neighbor of neighbors) {
    if (neighbor.id === options.id) continue;
    const sx = position.x - neighbor.position.x;
    const sz = position.z - neighbor.position.z;
    const distance = Math.hypot(sx, sz);
    if (distance > 0.001 && distance < minimumSeparation) {
      const weight = (minimumSeparation - distance) / minimumSeparation;
      separationX += (sx / distance) * weight;
      separationZ += (sz / distance) * weight;
    }
  }

  moveX += separationX * 1.8;
  moveZ += separationZ * 1.8;
  const length = Math.hypot(moveX, moveZ);
  return length > 0.0001 ? { x: moveX / length, z: moveZ / length } : { x: 0, z: 0 };
}
