import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  EnemyAssetCancelledError,
  EnemyAssetManager,
} from '../src/game/entities/EnemyAssetManager.ts';
import {
  isEnemyAlive,
  transitionEnemyToDefeated,
  updateDyingEnemyState,
  type DefeatableEnemy,
} from '../src/game/entities/enemyLifecycle.ts';
import {
  computeEnemyLodTier,
  getEnemyAnimUpdateInterval,
  shouldRenderEnemyOutlines,
} from '../src/game/entities/EnemyLod.ts';
import { FrameStatsAccumulator } from '../src/game/perf/PerfMonitor.ts';

function makeFakeEnemy(overrides?: Partial<DefeatableEnemy>): DefeatableEnemy {
  return {
    id: 1,
    lifecycleState: 'alive',
    hp: 100,
    deathTimer: 0,
    deathDuration: 0,
    deathAnimationFinished: false,
    staggerTimer: 0,
    windupTimer: 0.4,
    attackMotionTimer: 0.2,
    shotTimer: 0.3,
    phaseTransitionTimer: 0.5,
    hurtTimer: 0.1,
    telegraphRing: { setEnabled: () => {} },
    auraMesh: { setEnabled: () => {} },
    body: { rotation: { x: 0 }, position: { y: 1.6 } },
    root: { scaling: { setAll: () => {} }, position: { y: 2.5 } },
    scale: 1,
    hoverHeight: 2.5,
    ...overrides,
  };
}

function makeFakeScene() {
  const disposeCallbacks: Array<() => void> = [];
  return {
    isDisposed: false,
    onDisposeObservable: {
      addOnce: (fn: () => void) => {
        disposeCallbacks.push(fn);
      },
    },
    triggerDispose() {
      this.isDisposed = true;
      disposeCallbacks.splice(0).forEach((fn) => fn());
    },
  };
}

describe('Enemy death lifecycle state machine', () => {
  it('transitions alive -> dying once, clears combat state, and rejects duplicate defeat triggers', () => {
    let playDeathCalls = 0;
    let onCompleteRef: (() => void) | null = null;
    const enemy = makeFakeEnemy({
      glbRig: {
        playDeath: (onComplete) => {
          playDeathCalls++;
          onCompleteRef = onComplete ?? null;
          return { started: true, durationSec: 0.9, usedClip: true };
        },
        update: () => {},
      },
    });

    assert.equal(isEnemyAlive(enemy), true);
    const first = transitionEnemyToDefeated(enemy);
    assert.equal(first.transitioned, true);
    assert.equal(first.usedGlbDeath, true);
    assert.equal(enemy.lifecycleState, 'dying');
    assert.equal(isEnemyAlive(enemy), false);
    assert.equal(enemy.hp, 0);
    assert.equal(enemy.windupTimer, 0);
    assert.equal(enemy.staggerTimer, 0);
    assert.equal(enemy.attackMotionTimer, 0);
    assert.equal(enemy.shotTimer, 0);
    assert.equal(playDeathCalls, 1);

    // Second call must be a safe no-op
    const second = transitionEnemyToDefeated(enemy);
    assert.equal(second.transitioned, false);
    assert.equal(playDeathCalls, 1);

    // Not disposed yet until completion observable or timeout fires
    assert.equal(updateDyingEnemyState(enemy, 0.2), false);
    onCompleteRef?.();
    assert.equal(updateDyingEnemyState(enemy, 0.016), true);
  });

  it('uses fallback timeout when GLB death clip is missing or observable never fires', () => {
    const enemy = makeFakeEnemy({
      glbRig: {
        playDeath: () => ({ started: false, durationSec: 0.6, usedClip: false }),
        update: () => {},
      },
    });

    const t = transitionEnemyToDefeated(enemy, { glbFallbackTimeoutSec: 0.6 });
    assert.equal(t.transitioned, true);
    assert.equal(t.usedGlbDeath, false);
    assert.equal(updateDyingEnemyState(enemy, 0.3), false);
    assert.equal(updateDyingEnemyState(enemy, 0.35), true);
  });

  it('animates procedural fallback collapse when no GLB rig is attached', () => {
    const enemy = makeFakeEnemy();
    const t = transitionEnemyToDefeated(enemy, { proceduralDurationSec: 0.5 });
    assert.equal(t.usedGlbDeath, false);
    assert.equal(updateDyingEnemyState(enemy, 0.25), false);
    assert.ok((enemy.body?.rotation.x ?? 0) > 0.5);
    assert.equal(updateDyingEnemyState(enemy, 0.3), true);
  });
});

describe('EnemyAssetManager queue, deduplication, retry & disposal', () => {
  it('deduplicates concurrent requests and respects maxConcurrentLoads', async () => {
    const scene = makeFakeScene();
    let inFlight = 0;
    let maxObserved = 0;
    let calls = 0;
    const resolvers = new Map<string, () => void>();

    const mgr = new EnemyAssetManager(
      async (_root, fileName) => {
        calls++;
        inFlight++;
        maxObserved = Math.max(maxObserved, inFlight);
        await new Promise<void>((res) => resolvers.set(fileName, res));
        inFlight--;
        return { disposed: false, dispose() { this.disposed = true; } } as never;
      },
      2
    );

    const pA1 = mgr.getContainer(scene as never, '/m/', 'a.glb', { kind: 'trooper', priority: 10 });
    const pA2 = mgr.getContainer(scene as never, '/m/', 'a.glb', { kind: 'trooper', priority: 50 });
    const pB = mgr.getContainer(scene as never, '/m/', 'b.glb', { kind: 'brute', priority: 20 });
    const pC = mgr.getContainer(scene as never, '/m/', 'c.glb', { kind: 'blaster', priority: 30 });

    assert.equal(pA1, pA2, 'Concurrent requests must share exact same promise');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(maxObserved, 2, 'Must respect maxConcurrentLoads=2');

    resolvers.get('a.glb')?.();
    resolvers.get('b.glb')?.();
    await new Promise((r) => setTimeout(r, 10));
    resolvers.get('c.glb')?.();

    const [cA, cB, cC] = await Promise.all([pA1, pB, pC]);
    assert.ok(cA && cB && cC);
    assert.equal(calls, 3, 'Must only fetch each unique GLB once');

    const stats = mgr.getStats(scene as never);
    assert.equal(stats.cacheHits, 1);
    assert.equal(stats.completed, 3);
    assert.equal(stats.failed, 0);

    // Scene disposal disposes cached source containers cleanly
    scene.triggerDispose();
    assert.equal((cA as unknown as { disposed: boolean }).disposed, true);
    assert.equal((cB as unknown as { disposed: boolean }).disposed, true);
    assert.equal((cC as unknown as { disposed: boolean }).disposed, true);
  });

  it('does not poison cache after failed load so retries succeed', async () => {
    const scene = makeFakeScene();
    let attempt = 0;
    const mgr = new EnemyAssetManager(async () => {
      attempt++;
      if (attempt === 1) throw new Error('Network 503');
      return { ok: true, dispose: () => {} } as never;
    }, 2);

    await assert.rejects(() => mgr.getContainer(scene as never, '/m/', 'trooper.glb'));
    assert.equal(mgr.getStats(scene as never).failed, 1);

    const recovered = await mgr.getContainer(scene as never, '/m/', 'trooper.glb');
    assert.equal((recovered as unknown as { ok: boolean }).ok, true);
    assert.equal(attempt, 2);
  });

  it('invalidates stale queued requests when level epoch advances', async () => {
    const scene = makeFakeScene();
    let releaseFirst!: () => void;
    const mgr = new EnemyAssetManager(async (_root, fileName) => {
      if (fileName === 'first.glb') {
        await new Promise<void>((res) => { releaseFirst = res; });
      }
      return { dispose: () => {} } as never;
    }, 1);

    const p1 = mgr.getContainer(scene as never, '/m/', 'first.glb', { epoch: 1 });
    const p2 = mgr.getContainer(scene as never, '/m/', 'queued.glb', { epoch: 1 });
    await new Promise((r) => setTimeout(r, 10));

    const cancelled = mgr.invalidateStaleQueuedRequests(scene as never, 2);
    assert.equal(cancelled, 1);
    await assert.rejects(p2, EnemyAssetCancelledError);

    releaseFirst();
    await p1;
    scene.triggerDispose();
  });

  it('disposes late-resolving container if scene is disposed mid-load', async () => {
    const scene = makeFakeScene();
    let release!: () => void;
    let containerDisposed = false;
    const mgr = new EnemyAssetManager(async () => {
      await new Promise<void>((res) => { release = res; });
      return { dispose: () => { containerDisposed = true; } } as never;
    }, 1);

    const p = mgr.getContainer(scene as never, '/m/', 'late.glb');
    await new Promise((r) => setTimeout(r, 10));
    scene.triggerDispose();
    release();

    await assert.rejects(p, EnemyAssetCancelledError);
    assert.equal(containerDisposed, true);
  });
});

describe('Enemy LOD hysteresis & throttling', () => {
  it('prevents boundary popping with hysteresis and keeps bosses/dying enemies at high', () => {
    assert.equal(computeEnemyLodTier(24, 'high', false, false), 'high');
    assert.equal(computeEnemyLodTier(27, 'high', false, false), 'medium');
    assert.equal(computeEnemyLodTier(20, 'medium', false, false), 'medium');
    assert.equal(computeEnemyLodTier(17, 'medium', false, false), 'high');
    assert.equal(computeEnemyLodTier(42, 'medium', false, false), 'low');
    assert.equal(computeEnemyLodTier(30, 'low', false, false), 'medium');

    // Bosses and dying enemies never throttle
    assert.equal(computeEnemyLodTier(90, 'low', true, false), 'high');
    assert.equal(computeEnemyLodTier(90, 'low', false, true), 'high');

    assert.equal(getEnemyAnimUpdateInterval('high'), 0);
    assert.ok(getEnemyAnimUpdateInterval('medium') > 0);
    assert.ok(getEnemyAnimUpdateInterval('low') > getEnemyAnimUpdateInterval('medium'));
    assert.equal(shouldRenderEnemyOutlines('high', 'high'), true);
    assert.equal(shouldRenderEnemyOutlines('low', 'high'), false);
    assert.equal(shouldRenderEnemyOutlines('high', 'performance'), false);
  });

  it('computes p95FrameMs alongside p99FrameMs in FrameStatsAccumulator', () => {
    const acc = new FrameStatsAccumulator(20);
    for (let i = 1; i <= 20; i++) {
      acc.record(i, 1, 2);
    }
    const snap = acc.snapshot();
    assert.equal(snap.p95FrameMs, 20);
    assert.equal(snap.p99FrameMs, 20);
    assert.ok(snap.p95FrameMs <= snap.p99FrameMs);
  });
});
