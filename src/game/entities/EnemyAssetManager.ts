import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { Scene } from '@babylonjs/core/scene';
import type { EnemyKind } from '../types';

export type ContainerLoader = (
  rootUrl: string,
  fileName: string,
  scene: Scene
) => Promise<AssetContainer>;

export interface EnemyAssetStats {
  requested: number;
  cacheHits: number;
  completed: number;
  failed: number;
  cancelled: number;
  inFlight: number;
  queued: number;
  totalLoadMs: number;
  lastLoadMs: number;
  maxConcurrentLoads: number;
  perKindLoadMs: Partial<Record<EnemyKind, number>>;
}

interface QueuedRequest {
  key: string;
  rootUrl: string;
  fileName: string;
  kind?: EnemyKind;
  priority: number;
  epoch?: number;
  cancelled: boolean;
  resolve: (container: AssetContainer) => void;
  reject: (err: unknown) => void;
  promise: Promise<AssetContainer>;
}

interface SceneAssetCache {
  containers: Map<string, AssetContainer>;
  inFlight: Map<string, QueuedRequest>;
  queue: QueuedRequest[];
  activeLoads: number;
  disposed: boolean;
  disposeObserverRegistered: boolean;
  stats: {
    requested: number;
    cacheHits: number;
    completed: number;
    failed: number;
    cancelled: number;
    totalLoadMs: number;
    lastLoadMs: number;
    perKindLoadMs: Partial<Record<EnemyKind, number>>;
  };
}

export interface LoadRequestOptions {
  kind?: EnemyKind;
  priority?: number;
  epoch?: number;
  signal?: AbortSignal;
}

export class EnemyAssetCancelledError extends Error {
  constructor(message = 'Enemy asset request cancelled') {
    super(message);
    this.name = 'EnemyAssetCancelledError';
  }
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export function getBaseUrl(): string {
  try {
    const meta = import.meta as unknown as { env?: { BASE_URL?: string } };
    const base = meta?.env?.BASE_URL;
    if (typeof base === 'string' && base.length > 0) {
      return base.endsWith('/') ? base : `${base}/`;
    }
  } catch {
    // Node test environment fallback
  }
  return '/';
}

export function resolveEnemyModelPath(kind: EnemyKind): { rootUrl: string; fileName: string } {
  return { rootUrl: `${getBaseUrl()}models/enemies/`, fileName: `${kind}.glb` };
}

export function resolveEnemyManifestUrl(): string {
  return `${getBaseUrl()}models/enemies/manifest.json`;
}

export function buildAssetCacheKey(rootUrl: string, fileName: string): string {
  return `${rootUrl.replace(/\/$/, '')}/${fileName}`;
}

/**
 * Lightweight per-scene queued asset manager for enemy GLBs.
 * - Limits concurrent network/parse loads so wave spawns do not hitch the game loop.
 * - Shares cached AssetContainers and deduplicates concurrent in-flight promises.
 * - Never poisons cache with rejected promises (failed assets can be retried cleanly).
 * - Safely invalidates obsolete queued requests and disposes containers on scene teardown.
 */
export class EnemyAssetManager {
  private readonly caches = new WeakMap<Scene, SceneAssetCache>();
  private readonly defaultLoader: ContainerLoader;
  private maxConcurrentLoads: number;

  constructor(defaultLoader: ContainerLoader, maxConcurrentLoads = 2) {
    this.defaultLoader = defaultLoader;
    this.maxConcurrentLoads = Math.max(1, Math.floor(maxConcurrentLoads));
  }

  public setMaxConcurrentLoads(limit: number): void {
    this.maxConcurrentLoads = Math.max(1, Math.floor(limit));
  }

  public getMaxConcurrentLoads(): number {
    return this.maxConcurrentLoads;
  }

  private getOrCreateCache(scene: Scene): SceneAssetCache {
    let cache = this.caches.get(scene);
    if (!cache) {
      cache = {
        containers: new Map<string, AssetContainer>(),
        inFlight: new Map<string, QueuedRequest>(),
        queue: [],
        activeLoads: 0,
        disposed: false,
        disposeObserverRegistered: false,
        stats: {
          requested: 0,
          cacheHits: 0,
          completed: 0,
          failed: 0,
          cancelled: 0,
          totalLoadMs: 0,
          lastLoadMs: 0,
          perKindLoadMs: {},
        },
      };
      this.caches.set(scene, cache);
    }

    if (!cache.disposeObserverRegistered && scene.onDisposeObservable) {
      cache.disposeObserverRegistered = true;
      scene.onDisposeObservable.addOnce(() => {
        this.disposeSceneCache(scene);
      });
    }
    return cache;
  }

  public getContainer(
    scene: Scene,
    rootUrl: string,
    fileName: string,
    options: LoadRequestOptions = {},
    loaderOverride?: ContainerLoader
  ): Promise<AssetContainer> {
    const cache = this.getOrCreateCache(scene);
    const key = buildAssetCacheKey(rootUrl, fileName);
    cache.stats.requested++;

    if (cache.disposed) {
      cache.stats.cancelled++;
      return Promise.reject(new EnemyAssetCancelledError(`Scene disposed before loading ${key}`));
    }

    const cached = cache.containers.get(key);
    if (cached) {
      cache.stats.cacheHits++;
      return Promise.resolve(cached);
    }

    const existing = cache.inFlight.get(key);
    if (existing) {
      // Elevate priority if a higher-priority requester (e.g. boss) joins the same load
      const nextPriority = options.priority ?? 0;
      if (nextPriority > existing.priority) {
        existing.priority = nextPriority;
        cache.queue.sort((a, b) => b.priority - a.priority);
      }
      if (options.epoch !== undefined) {
        existing.epoch = options.epoch;
      }
      cache.stats.cacheHits++;
      return existing.promise;
    }

    if (options.signal?.aborted) {
      cache.stats.cancelled++;
      return Promise.reject(new EnemyAssetCancelledError(`Aborted before queueing ${key}`));
    }

    let resolveReq!: (container: AssetContainer) => void;
    let rejectReq!: (err: unknown) => void;
    const promise = new Promise<AssetContainer>((resolve, reject) => {
      resolveReq = resolve;
      rejectReq = reject;
    });

    const req: QueuedRequest = {
      key,
      rootUrl,
      fileName,
      kind: options.kind,
      priority: options.priority ?? 0,
      epoch: options.epoch,
      cancelled: false,
      resolve: resolveReq,
      reject: rejectReq,
      promise,
    };

    cache.inFlight.set(key, req);
    cache.queue.push(req);
    cache.queue.sort((a, b) => b.priority - a.priority);

    if (options.signal) {
      const onAbort = () => {
        if (!req.cancelled && cache.queue.includes(req)) {
          req.cancelled = true;
          const idx = cache.queue.indexOf(req);
          if (idx !== -1) cache.queue.splice(idx, 1);
          cache.inFlight.delete(key);
          cache.stats.cancelled++;
          req.reject(new EnemyAssetCancelledError(`Aborted queued load for ${key}`));
        }
      };
      options.signal.addEventListener('abort', onAbort, { once: true });
      promise.finally(() => options.signal?.removeEventListener('abort', onAbort));
    }

    this.pumpQueue(scene, cache, loaderOverride ?? this.defaultLoader);
    return promise;
  }

  private pumpQueue(scene: Scene, cache: SceneAssetCache, loader: ContainerLoader): void {
    while (!cache.disposed && cache.activeLoads < this.maxConcurrentLoads && cache.queue.length > 0) {
      const next = cache.queue.shift();
      if (!next || next.cancelled) continue;

      cache.activeLoads++;
      const start = nowMs();

      Promise.resolve()
        .then(() => loader(next.rootUrl, next.fileName, scene))
        .then(
          (container) => {
            const elapsed = Math.max(0, nowMs() - start);
            cache.activeLoads = Math.max(0, cache.activeLoads - 1);
            cache.inFlight.delete(next.key);

            if (cache.disposed || next.cancelled) {
              container.dispose();
              cache.stats.cancelled++;
              next.reject(new EnemyAssetCancelledError(`Discarded late container for ${next.key}`));
            } else {
              cache.containers.set(next.key, container);
              cache.stats.completed++;
              cache.stats.lastLoadMs = Math.round(elapsed * 100) / 100;
              cache.stats.totalLoadMs = Math.round((cache.stats.totalLoadMs + elapsed) * 100) / 100;
              if (next.kind) {
                cache.stats.perKindLoadMs[next.kind] = Math.round(elapsed * 100) / 100;
              }
              next.resolve(container);
            }
          },
          (error) => {
            cache.activeLoads = Math.max(0, cache.activeLoads - 1);
            // Do NOT poison the cache with failed promises so subsequent spawns can retry.
            cache.inFlight.delete(next.key);
            cache.stats.failed++;
            next.reject(error);
          }
        )
        .finally(() => {
          this.pumpQueue(scene, cache, loader);
        });
    }
  }

  /** Cancels any queued (not yet started) requests belonging to an older level epoch. */
  public invalidateStaleQueuedRequests(scene: Scene, activeEpoch: number): number {
    const cache = this.caches.get(scene);
    if (!cache) return 0;
    let cancelled = 0;
    for (let i = cache.queue.length - 1; i >= 0; i--) {
      const req = cache.queue[i];
      if (req.epoch !== undefined && req.epoch < activeEpoch) {
        req.cancelled = true;
        cache.queue.splice(i, 1);
        cache.inFlight.delete(req.key);
        cache.stats.cancelled++;
        cancelled++;
        req.reject(new EnemyAssetCancelledError(`Superseded by epoch ${activeEpoch}`));
      }
    }
    return cancelled;
  }

  /** Safely disposes all cached AssetContainers and cancels queued requests for a scene. */
  public disposeSceneCache(scene: Scene): void {
    const cache = this.caches.get(scene);
    if (!cache || cache.disposed) return;
    cache.disposed = true;

    for (const req of cache.queue) {
      req.cancelled = true;
      cache.stats.cancelled++;
      req.reject(new EnemyAssetCancelledError(`Scene disposed during queued load for ${req.key}`));
    }
    cache.queue.length = 0;

    for (const req of cache.inFlight.values()) {
      req.cancelled = true;
    }
    cache.inFlight.clear();

    for (const container of cache.containers.values()) {
      container.dispose();
    }
    cache.containers.clear();
  }

  public getStats(scene: Scene): EnemyAssetStats {
    const cache = this.caches.get(scene);
    if (!cache) {
      return {
        requested: 0,
        cacheHits: 0,
        completed: 0,
        failed: 0,
        cancelled: 0,
        inFlight: 0,
        queued: 0,
        totalLoadMs: 0,
        lastLoadMs: 0,
        maxConcurrentLoads: this.maxConcurrentLoads,
        perKindLoadMs: {},
      };
    }
    return {
      requested: cache.stats.requested,
      cacheHits: cache.stats.cacheHits,
      completed: cache.stats.completed,
      failed: cache.stats.failed,
      cancelled: cache.stats.cancelled,
      inFlight: cache.activeLoads,
      queued: cache.queue.length,
      totalLoadMs: cache.stats.totalLoadMs,
      lastLoadMs: cache.stats.lastLoadMs,
      maxConcurrentLoads: this.maxConcurrentLoads,
      perKindLoadMs: { ...cache.stats.perKindLoadMs },
    };
  }

  public hasCached(scene: Scene, rootUrl: string, fileName: string): boolean {
    const cache = this.caches.get(scene);
    if (!cache || cache.disposed) return false;
    return cache.containers.has(buildAssetCacheKey(rootUrl, fileName));
  }
}
