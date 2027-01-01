import type { AbstractEngine } from '@babylonjs/core/Engines/abstractEngine';
import type { Scene } from '@babylonjs/core/scene';

export interface FrameStats {
  sampleCount: number;
  avgFps: number;
  minFps: number;
  p1LowFps: number;
  avgFrameMs: number;
  maxFrameMs: number;
  p95FrameMs: number;
  p99FrameMs: number;
  avgUpdateMs: number;
  avgRenderMs: number;
}

export interface LoadMilestones {
  appBootMs: number | null;
  menuReadyMs: number | null;
  hangarEnterMs: number | null;
  heroGlbLoadMs: number | null;
  lastLevelLoadMs: number | null;
  zordLoadMs: number | null;
  megazordLoadMs: number | null;
}

export interface SceneResourceCounts {
  totalMeshes: number;
  activeMeshes: number;
  totalVertices: number;
  materials: number;
  textures: number;
  animationGroups: number;
  particleSystems: number;
  lights: number;
  drawCalls: number | null;
}

export interface MemorySnapshot {
  available: boolean;
  jsHeapUsedMB: number | null;
  jsHeapTotalMB: number | null;
  jsHeapLimitMB: number | null;
  note: string;
}

export interface BenchmarkEnvInfo {
  userAgent: string;
  platform: string;
  viewport: string;
  devicePixelRatio: number;
  hardwareConcurrency: number | null;
  deviceMemoryGB: number | null;
  webglRenderer: string;
  webglVendor: string;
  isSoftwareRenderer: boolean;
}

export interface PerfContextState {
  screen: string;
  phase: string;
  levelNumber: number;
  worldId: string;
  quality: string;
  activeRangerId: string;
  enemyCount: number;
  isZordActive: boolean;
  isMegazordActive: boolean;
}

export interface PerfSnapshot {
  timestampIso: string;
  stats: FrameStats;
  loadTimes: LoadMilestones;
  scene: SceneResourceCounts;
  memory: MemorySnapshot;
  env: BenchmarkEnvInfo;
  state: PerfContextState;
  enemyAssets?: import('../entities/EnemyAssetManager').EnemyAssetStats;
}

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize: number;
    totalJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Allocation-free ring buffer for frame, update, and render timings.
 * Exported directly so Node unit tests can validate FPS / 1% low math without WebGL.
 */
export class FrameStatsAccumulator {
  private readonly capacity: number;
  private readonly frameMs: Float64Array;
  private readonly updateMs: Float64Array;
  private readonly renderMs: Float64Array;
  private readonly sortScratch: Float64Array;
  private writeIndex = 0;
  private count = 0;

  constructor(capacity = 180) {
    this.capacity = Math.max(10, capacity);
    this.frameMs = new Float64Array(this.capacity);
    this.updateMs = new Float64Array(this.capacity);
    this.renderMs = new Float64Array(this.capacity);
    this.sortScratch = new Float64Array(this.capacity);
  }

  public record(frameDurationMs: number, updateDurationMs: number, renderDurationMs: number): void {
    const clampedFrame = frameDurationMs > 0.1 ? frameDurationMs : 0.1;
    this.frameMs[this.writeIndex] = clampedFrame;
    this.updateMs[this.writeIndex] = Math.max(0, updateDurationMs);
    this.renderMs[this.writeIndex] = Math.max(0, renderDurationMs);
    this.writeIndex = (this.writeIndex + 1) % this.capacity;
    if (this.count < this.capacity) this.count++;
  }

  public reset(): void {
    this.writeIndex = 0;
    this.count = 0;
  }

  public snapshot(): FrameStats {
    if (this.count === 0) {
      return {
        sampleCount: 0,
        avgFps: 0,
        minFps: 0,
        p1LowFps: 0,
        avgFrameMs: 0,
        maxFrameMs: 0,
        p95FrameMs: 0,
        p99FrameMs: 0,
        avgUpdateMs: 0,
        avgRenderMs: 0,
      };
    }

    let sumFrame = 0;
    let sumUpdate = 0;
    let sumRender = 0;
    let maxFrame = 0;

    for (let i = 0; i < this.count; i++) {
      const f = this.frameMs[i];
      sumFrame += f;
      sumUpdate += this.updateMs[i];
      sumRender += this.renderMs[i];
      if (f > maxFrame) maxFrame = f;
      this.sortScratch[i] = f;
    }

    const sorted = this.sortScratch.subarray(0, this.count);
    sorted.sort();
    // 95th and 99th percentile worst frame times
    const p95Idx = Math.min(this.count - 1, Math.max(0, Math.floor(this.count * 0.95)));
    const p95Frame = sorted[p95Idx];
    const p99Idx = Math.min(this.count - 1, Math.max(0, Math.floor(this.count * 0.99)));
    const p99Frame = sorted[p99Idx];
    const avgFrame = sumFrame / this.count;

    return {
      sampleCount: this.count,
      avgFps: round2(1000 / avgFrame),
      minFps: round2(1000 / maxFrame),
      p1LowFps: round2(1000 / p99Frame),
      avgFrameMs: round2(avgFrame),
      maxFrameMs: round2(maxFrame),
      p95FrameMs: round2(p95Frame),
      p99FrameMs: round2(p99Frame),
      avgUpdateMs: round2(sumUpdate / this.count),
      avgRenderMs: round2(sumRender / this.count),
    };
  }
}

export function collectMemorySnapshot(): MemorySnapshot {
  const perf = typeof performance !== 'undefined' ? (performance as PerformanceWithMemory) : undefined;
  const mem = perf?.memory;
  if (!mem) {
    return {
      available: false,
      jsHeapUsedMB: null,
      jsHeapTotalMB: null,
      jsHeapLimitMB: null,
      note: 'performance.memory API unavailable in this browser/context',
    };
  }
  const toMB = (bytes: number) => round2(bytes / (1024 * 1024));
  return {
    available: true,
    jsHeapUsedMB: toMB(mem.usedJSHeapSize),
    jsHeapTotalMB: toMB(mem.totalJSHeapSize),
    jsHeapLimitMB: toMB(mem.jsHeapSizeLimit),
    note: 'Chromium JS heap only; GPU VRAM is not directly exposed by standard WebGL APIs',
  };
}

export function collectBenchmarkEnvInfo(engine: AbstractEngine): BenchmarkEnvInfo {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  let webglRenderer = 'unknown';
  let webglVendor = 'unknown';
  try {
    const gl = (engine as unknown as { _gl?: WebGLRenderingContext })._gl;
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      webglRenderer = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      webglVendor = String(gl.getParameter(dbg ? dbg.UNMASKED_VENDOR_WEBGL : gl.VENDOR));
    }
  } catch {
    // Debug extension blocked or unavailable
  }
  const lower = webglRenderer.toLowerCase();
  const isSoftwareRenderer =
    lower.includes('swiftshader') ||
    lower.includes('llvmpipe') ||
    lower.includes('software') ||
    lower.includes('warp');

  const navMem = nav as (Navigator & { deviceMemory?: number }) | undefined;
  return {
    userAgent: nav?.userAgent ?? 'unknown',
    platform: nav?.platform ?? 'unknown',
    viewport: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'unknown',
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    hardwareConcurrency: typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    deviceMemoryGB: typeof navMem?.deviceMemory === 'number' ? navMem.deviceMemory : null,
    webglRenderer,
    webglVendor,
    isSoftwareRenderer,
  };
}

declare global {
  interface Window {
    __ZORDS_PERF__?: {
      snapshot: () => PerfSnapshot;
      reset: () => void;
      toggleOverlay: () => boolean;
      getEnv: () => BenchmarkEnvInfo;
    };
  }
}

export class PerfMonitor {
  private readonly accumulator = new FrameStatsAccumulator(180);
  private readonly scene: Scene;
  private readonly engine: AbstractEngine;
  private readonly getState: () => PerfContextState;
  private readonly bootStart = typeof performance !== 'undefined' ? performance.now() : 0;
  private lastFrameTimestamp = 0;
  private overlayEl: HTMLDivElement | null = null;
  private overlayVisible = false;
  private overlayTimer = 0;
  private lastFrameDrawCalls: number | null = null;
  private bridgeEl: HTMLDivElement | null = null;
  private enemyAssetStatsProvider: (() => import('../entities/EnemyAssetManager').EnemyAssetStats) | null = null;
  public readonly loadTimes: LoadMilestones = {
    appBootMs: null,
    menuReadyMs: null,
    hangarEnterMs: null,
    heroGlbLoadMs: null,
    lastLevelLoadMs: null,
    zordLoadMs: null,
    megazordLoadMs: null,
  };

  public setEnemyAssetStatsProvider(
    provider: () => import('../entities/EnemyAssetManager').EnemyAssetStats
  ): void {
    this.enemyAssetStatsProvider = provider;
  }

  constructor(engine: AbstractEngine, scene: Scene, getState: () => PerfContextState) {
    this.engine = engine;
    this.scene = scene;
    this.getState = getState;
    if (typeof window !== 'undefined') {
      window.__ZORDS_PERF__ = {
        snapshot: () => this.snapshot(),
        reset: () => this.reset(),
        toggleOverlay: () => this.toggleOverlay(),
        getEnv: () => collectBenchmarkEnvInfo(this.engine),
      };
      if (window.location.search.includes('perf=1')) {
        this.mountPerfBridge();
      }
    }
  }

  private mountPerfBridge(): void {
    if (typeof document === 'undefined' || this.bridgeEl) return;
    const wrap = document.createElement('div');
    wrap.id = 'zords-perf-bridge';
    wrap.style.cssText =
      'position:fixed;right:8px;bottom:8px;z-index:10000;background:rgba(5,8,15,0.88);' +
      'border:1px solid rgba(56,189,248,0.5);border-radius:6px;padding:4px 6px;' +
      'font:10px/1.2 monospace;color:#38bdf8;max-width:340px;';
    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:4px;margin-bottom:3px;';

    const resetBtn = document.createElement('button');
    resetBtn.id = 'perf-reset';
    resetBtn.type = 'button';
    resetBtn.textContent = 'RESET';
    resetBtn.style.cssText = 'font:10px monospace;padding:2px 6px;cursor:pointer;';
    resetBtn.onclick = () => {
      this.reset();
      pre.textContent = JSON.stringify({ reset: true, at: performance.now() });
    };

    const snapBtn = document.createElement('button');
    snapBtn.id = 'perf-snap';
    snapBtn.type = 'button';
    snapBtn.textContent = 'SNAP';
    snapBtn.style.cssText = 'font:10px monospace;padding:2px 6px;cursor:pointer;';
    snapBtn.onclick = () => {
      pre.textContent = JSON.stringify(this.snapshot());
    };

    const pre = document.createElement('pre');
    pre.id = 'perf-json';
    pre.style.cssText =
      'margin:0;max-height:110px;max-width:320px;overflow:auto;white-space:pre-wrap;word-break:break-all;';
    pre.textContent = '{}';

    btnRow.appendChild(resetBtn);
    btnRow.appendChild(snapBtn);
    wrap.appendChild(btnRow);
    wrap.appendChild(pre);
    document.body.appendChild(wrap);
    this.bridgeEl = wrap;
  }

  public markAppBooted(): void {
    this.loadTimes.appBootMs = round2(performance.now() - this.bootStart);
  }

  public markMenuReady(): void {
    if (this.loadTimes.menuReadyMs === null) {
      this.loadTimes.menuReadyMs = round2(performance.now());
    }
  }

  public recordLoadDuration(key: keyof LoadMilestones, ms: number): void {
    this.loadTimes[key] = round2(Math.max(0, ms));
  }

  public recordFrame(updateMs: number, renderMs: number, frameDrawCalls?: number | null): void {
    const now = performance.now();
    const frameMs = this.lastFrameTimestamp > 0 ? now - this.lastFrameTimestamp : Math.max(1, updateMs + renderMs);
    this.lastFrameTimestamp = now;
    if (typeof frameDrawCalls === 'number' && frameDrawCalls >= 0) {
      this.lastFrameDrawCalls = frameDrawCalls;
    }
    this.accumulator.record(frameMs, updateMs, renderMs);

    if (this.overlayVisible && this.overlayEl) {
      this.overlayTimer += frameMs;
      if (this.overlayTimer >= 250) {
        this.overlayTimer = 0;
        const s = this.snapshot();
        const memText = s.memory.available ? `${s.memory.jsHeapUsedMB} MB` : 'n/a';
        this.overlayEl.textContent =
          `FPS ${s.stats.avgFps.toFixed(1)} | 1%L ${s.stats.p1LowFps.toFixed(1)} | ` +
          `FT ${s.stats.avgFrameMs.toFixed(1)}ms (upd ${s.stats.avgUpdateMs.toFixed(1)} / rnd ${s.stats.avgRenderMs.toFixed(1)})\n` +
          `DC ${s.scene.drawCalls ?? 'n/a'} | M ${s.scene.activeMeshes}/${s.scene.totalMeshes} | ` +
          `Mat ${s.scene.materials} | Tex ${s.scene.textures} | Heap ${memText}`;
      }
    }
  }

  public reset(): void {
    this.accumulator.reset();
    this.lastFrameTimestamp = 0;
  }

  public toggleOverlay(): boolean {
    if (typeof document === 'undefined') return false;
    this.overlayVisible = !this.overlayVisible;
    if (this.overlayVisible && !this.overlayEl) {
      const el = document.createElement('div');
      el.id = 'zords-perf-overlay';
      el.style.cssText =
        'position:fixed;left:10px;bottom:10px;z-index:9999;pointer-events:none;' +
        'background:rgba(5,8,15,0.82);color:#38bdf8;border:1px solid rgba(56,189,248,0.45);' +
        'border-radius:6px;padding:6px 10px;font:11px/1.4 monospace;white-space:pre;';
      document.body.appendChild(el);
      this.overlayEl = el;
    }
    if (this.overlayEl) {
      this.overlayEl.style.display = this.overlayVisible ? 'block' : 'none';
    }
    return this.overlayVisible;
  }

  public snapshot(): PerfSnapshot {
    const activeMeshes = this.scene.getActiveMeshes().length;
    const totalMeshes = this.scene.meshes.length;
    let totalVertices = 0;
    for (let i = 0; i < this.scene.meshes.length; i++) {
      totalVertices += this.scene.meshes[i].getTotalVertices();
    }
    const drawCallsRaw = this.lastFrameDrawCalls;
    return {
      timestampIso: new Date().toISOString(),
      stats: this.accumulator.snapshot(),
      loadTimes: { ...this.loadTimes },
      scene: {
        totalMeshes,
        activeMeshes,
        totalVertices,
        materials: this.scene.materials.length,
        textures: this.scene.textures.length,
        animationGroups: this.scene.animationGroups.length,
        particleSystems: this.scene.particleSystems.length,
        lights: this.scene.lights.length,
        drawCalls: typeof drawCallsRaw === 'number' ? drawCallsRaw : null,
      },
      memory: collectMemorySnapshot(),
      env: collectBenchmarkEnvInfo(this.engine),
      state: this.getState(),
      enemyAssets: this.enemyAssetStatsProvider ? this.enemyAssetStatsProvider() : undefined,
    };
  }

  public dispose(): void {
    if (this.overlayEl) {
      this.overlayEl.remove();
      this.overlayEl = null;
    }
    if (this.bridgeEl) {
      this.bridgeEl.remove();
      this.bridgeEl = null;
    }
    if (typeof window !== 'undefined' && window.__ZORDS_PERF__) {
      delete window.__ZORDS_PERF__;
    }
  }
}
