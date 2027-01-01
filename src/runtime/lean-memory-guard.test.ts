import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createLeanMemoryGuard,
  createWorkerMemorySampler,
  sampleBrowserMemoryBytes,
  type MemoryRecycleEvent,
  type MemoryThresholdEvent,
} from './lean-memory-guard';

const MIB = 1024 * 1024;

describe('createLeanMemoryGuard', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('校验非法阈值参数', () => {
    expect(() => createLeanMemoryGuard({ maxBytes: 0, onHardLimit: () => {} })).toThrow(RangeError);
    expect(() =>
      createLeanMemoryGuard({
        maxBytes: 100 * MIB,
        softThresholdRatio: 0.95,
        hardThresholdRatio: 0.9,
        onHardLimit: () => {},
      }),
    ).toThrow(RangeError);
  });

  it('超过软阈值仅标记 needsRecycle，等 fileProgress 归零空闲后再优雅回收', () => {
    const softEvents: MemoryThresholdEvent[] = [];
    const recycles: MemoryRecycleEvent[] = [];
    const hardEvents: MemoryThresholdEvent[] = [];

    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      onSoftLimit: (event) => softEvents.push(event),
      onRecycle: (event) => recycles.push(event),
      onHardLimit: (event) => hardEvents.push(event),
    });

    guard.setProcessing(true);
    guard.reportBytes(720 * MIB, 'event');
    expect(softEvents).toHaveLength(1);
    expect(recycles).toHaveLength(0);
    expect(guard.getSnapshot().needsRecycle).toBe(true);

    // 同一周期内再次上报仍在软区间，不重复触发 onSoftLimit。
    guard.reportBytes(780 * MIB, 'event');
    expect(softEvents).toHaveLength(1);

    // 处理结束进入空闲后触发回收并清标志。
    guard.setProcessing(false);
    expect(recycles).toEqual([
      {
        bytes: 780 * MIB,
        peakBytes: 780 * MIB,
        maxBytes: 1000 * MIB,
        reason: 'soft-limit-idle',
      },
    ]);
    expect(hardEvents).toHaveLength(0);
    expect(guard.getSnapshot().needsRecycle).toBe(false);
  });

  it('idleRecycleDelayMs 延长空闲回收，期间恢复处理会取消待执行回收', async () => {
    vi.useFakeTimers();
    const recycles: MemoryRecycleEvent[] = [];
    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      softThresholdRatio: 0.7,
      idleRecycleDelayMs: 30_000,
      onRecycle: (event) => recycles.push(event),
      onHardLimit: () => {},
    });

    guard.setProcessing(true);
    guard.reportBytes(750 * MIB, 'event');
    guard.setProcessing(false);
    // 空闲后不会立刻杀 Worker，而是等待宽限期。
    expect(recycles).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(10_000);

    // 中途继续处理会取消待执行的回收。
    guard.setProcessing(true);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(recycles).toHaveLength(0);

    // 再次空闲并熬过宽限期后才真正回收。
    guard.setProcessing(false);
    await vi.advanceTimersByTimeAsync(29_999);
    expect(recycles).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(recycles).toEqual([
      { bytes: 750 * MIB, peakBytes: 750 * MIB, maxBytes: 1000 * MIB, reason: 'soft-limit-idle' },
    ]);
    guard.dispose();
  });

  it('空闲状态下 reportBytes 跨过软阈值时自动启动 idleTimer，且后续上报不会反复重置宽限期', async () => {
    vi.useFakeTimers();
    const recycles: MemoryRecycleEvent[] = [];
    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      softThresholdRatio: 0.7,
      idleRecycleDelayMs: 30_000,
      onRecycle: (event) => recycles.push(event),
      onHardLimit: () => {},
    });

    // 初始已处于 processing=false，直接上报越过软阈值
    guard.reportBytes(750 * MIB, 'event');
    expect(guard.getSnapshot().needsRecycle).toBe(true);
    expect(recycles).toHaveLength(0);

    // 宽限期中途再次上报软阈值内内存，不应重置既有倒计时导致回收饿死
    await vi.advanceTimersByTimeAsync(20_000);
    guard.reportBytes(760 * MIB, 'event');
    await vi.advanceTimersByTimeAsync(9_999);
    expect(recycles).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(1);
    expect(recycles).toEqual([
      { bytes: 760 * MIB, peakBytes: 760 * MIB, maxBytes: 1000 * MIB, reason: 'soft-limit-idle' },
    ]);
    guard.dispose();
  });

  it('空闲状态下 setMemoryProfile 下调阈值跨过软阈值时同样启动 idleTimer', async () => {
    vi.useFakeTimers();
    const recycles: MemoryRecycleEvent[] = [];
    const guard = createLeanMemoryGuard({
      maxBytes: 2000 * MIB,
      softThresholdRatio: 0.7,
      idleRecycleDelayMs: 15_000,
      onRecycle: (event) => recycles.push(event),
      onHardLimit: () => {},
    });

    guard.reportBytes(800 * MIB, 'event');
    expect(guard.getSnapshot().needsRecycle).toBe(false);

    // 下调 maxBytes 使 800 MiB 跨过 700 MiB 软阈值
    guard.setMemoryProfile({ maxBytes: 1000 * MIB });
    expect(guard.getSnapshot().needsRecycle).toBe(true);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(recycles).toEqual([
      { bytes: 800 * MIB, peakBytes: 800 * MIB, maxBytes: 1000 * MIB, reason: 'soft-limit-idle' },
    ]);
    guard.dispose();
  });

  it('setMemoryProfile 动态抬高阈值并重新分级，清空过期的 needsRecycle', () => {
    const softs: MemoryThresholdEvent[] = [];
    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      softThresholdRatio: 0.7,
      onSoftLimit: (event) => softs.push(event),
      onHardLimit: () => {},
    });

    guard.reportBytes(750 * MIB, 'event');
    expect(softs).toHaveLength(1);
    expect(guard.getSnapshot().needsRecycle).toBe(true);

    guard.setMemoryProfile({
      maxBytes: 2000 * MIB,
      warningThresholdRatio: 0.8,
      softThresholdRatio: 0.9,
      hardThresholdRatio: 0.97,
      idleRecycleDelayMs: 30_000,
    });
    expect(guard.getSnapshot().softBytes).toBe(1800 * MIB);
    expect(guard.getSnapshot().hardBytes).toBe(1940 * MIB);
    expect(guard.getSnapshot().level).toBe('normal');
    expect(guard.getSnapshot().needsRecycle).toBe(false);

    expect(() => guard.setMemoryProfile({ maxBytes: 0 })).toThrow(RangeError);
    expect(() =>
      guard.setMemoryProfile({
        maxBytes: 1000 * MIB,
        warningThresholdRatio: 0.9,
        softThresholdRatio: 0.8,
      }),
    ).toThrow(RangeError);
    expect(() => guard.setMemoryProfile({ maxBytes: 1000 * MIB, idleRecycleDelayMs: -1 })).toThrow(
      RangeError,
    );
  });

  it('到达硬阈值立刻中止并停掉轮询', async () => {
    vi.useFakeTimers();
    const hardEvents: MemoryThresholdEvent[] = [];
    const recycles: MemoryRecycleEvent[] = [];
    let currentBytes = 500 * MIB;

    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      pollIntervalMs: 4000,
      sampleMemoryBytes: () => currentBytes,
      onRecycle: (event) => recycles.push(event),
      onHardLimit: (event) => hardEvents.push(event),
    });

    guard.setProcessing(true);
    currentBytes = 900 * MIB;
    await vi.advanceTimersByTimeAsync(4000);

    expect(hardEvents).toEqual([
      { bytes: 900 * MIB, maxBytes: 1000 * MIB, ratio: 0.9, source: 'poll' },
    ]);
    expect(guard.getSnapshot().hardTriggered).toBe(true);

    // 硬停触发后不再发额外硬限回调或空闲回收。
    guard.setProcessing(false);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(hardEvents).toHaveLength(1);
    expect(recycles).toHaveLength(0);
  });

  it('仅在 processing=true 期间按间隔轮询，空闲即停定时器', async () => {
    vi.useFakeTimers();
    const sampleMemoryBytes = vi.fn(async () => 400 * MIB);

    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      pollIntervalMs: 4000,
      sampleMemoryBytes,
      onHardLimit: () => {},
    });

    vi.advanceTimersByTime(12_000);
    expect(sampleMemoryBytes).not.toHaveBeenCalled();

    guard.setProcessing(true);
    await vi.advanceTimersByTimeAsync(8500);
    expect(sampleMemoryBytes).toHaveBeenCalledTimes(2);

    guard.setProcessing(false);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(sampleMemoryBytes).toHaveBeenCalledTimes(2);
    guard.dispose();
  });

  it('页面切到后台且处于高水位空闲态时触发 background-hidden 释放', () => {
    const recycles: MemoryRecycleEvent[] = [];
    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      onRecycle: (event) => recycles.push(event),
      onHardLimit: () => {},
    });

    guard.setProcessing(true);
    guard.reportBytes(750 * MIB, 'event');
    // 仍在计算时不因切后台强行中断。
    guard.setVisible(false);
    expect(recycles).toHaveLength(0);

    guard.setProcessing(false);
    expect(recycles).toHaveLength(1);
    expect(recycles[0]?.reason).toBe('soft-limit-idle');

    // 重新进入高水位并处于空闲时切后台，应直接触发 background-hidden。
    guard.reportBytes(760 * MIB, 'event');
    guard.setVisible(false);
    expect(recycles).toHaveLength(2);
    expect(recycles[1]?.reason).toBe('background-hidden');
  });

  it('reset 后旧在途采样不阻塞新周期采样，过期结果被丢弃', async () => {
    const resolvers: Array<(value: number | null) => void> = [];
    const sampleMemoryBytes = vi.fn(
      () =>
        new Promise<number | null>((resolve) => {
          resolvers.push(resolve);
        }),
    );
    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      sampleMemoryBytes,
      onHardLimit: () => {},
    });

    const stale = guard.pollOnce();
    expect(sampleMemoryBytes).toHaveBeenCalledTimes(1);

    guard.reset();
    const fresh = guard.pollOnce();
    expect(sampleMemoryBytes).toHaveBeenCalledTimes(2);

    resolvers[1]!(400 * MIB);
    await fresh;
    expect(guard.getSnapshot().lastBytes).toBe(400 * MIB);

    resolvers[0]!(950 * MIB);
    await stale;
    expect(guard.getSnapshot().lastBytes).toBe(400 * MIB);
    expect(guard.getSnapshot().hardTriggered).toBe(false);
  });

  it('采样抛错通过 onPollError 上报而不吞异常，reset 后丢弃过期在途采样', async () => {
    let resolveSample: ((value: number | null) => void) | undefined;
    const errors: unknown[] = [];
    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      sampleMemoryBytes: () =>
        new Promise<number | null>((resolve) => {
          resolveSample = resolve;
        }),
      onPollError: (err) => errors.push(err),
      onHardLimit: () => {},
    });

    const pending = guard.pollOnce();
    guard.reset();
    resolveSample?.(950 * MIB);
    await pending;
    expect(guard.getSnapshot().hardTriggered).toBe(false);
    expect(guard.getSnapshot().peakBytes).toBe(0);

    const failingGuard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      sampleMemoryBytes: async () => {
        throw new Error('probe failed');
      },
      onPollError: (err) => errors.push(err),
      onHardLimit: () => {},
    });
    await failingGuard.pollOnce();
    expect(errors).toHaveLength(1);

    let rejectStale: ((err: unknown) => void) | undefined;
    const staleErrors: unknown[] = [];
    const staleGuard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      sampleMemoryBytes: () =>
        new Promise<number | null>((_resolve, reject) => {
          rejectStale = reject;
        }),
      onPollError: (err) => staleErrors.push(err),
      onHardLimit: () => {},
    });
    const staleReject = staleGuard.pollOnce();
    staleGuard.reset();
    rejectStale?.(new Error('stale worker error'));
    await staleReject;
    expect(staleErrors).toHaveLength(0);

    let rejectDisposed: ((err: unknown) => void) | undefined;
    const disposedGuard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      sampleMemoryBytes: () =>
        new Promise<number | null>((_resolve, reject) => {
          rejectDisposed = reject;
        }),
      onPollError: (err) => staleErrors.push(err),
      onHardLimit: () => {},
    });
    const disposedReject = disposedGuard.pollOnce();
    disposedGuard.dispose();
    rejectDisposed?.(new Error('disposed worker error'));
    await disposedReject;
    expect(staleErrors).toHaveLength(0);
  });

  it('校验编辑阈值与冷却参数并按累积短编辑+冷却期补采', async () => {
    expect(() =>
      createLeanMemoryGuard({
        maxBytes: 100 * MIB,
        editSampleThreshold: 0,
        onHardLimit: () => {},
      }),
    ).toThrow(RangeError);
    expect(() =>
      createLeanMemoryGuard({
        maxBytes: 100 * MIB,
        sampleCooldownMs: -1,
        onHardLimit: () => {},
      }),
    ).toThrow(RangeError);

    let clock = 1000;
    const sampleMemoryBytes = vi.fn(async () => 400 * MIB);
    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      editSampleThreshold: 3,
      sampleCooldownMs: 20_000,
      now: () => clock,
      sampleMemoryBytes,
      onHardLimit: () => {},
    });

    // 低于阈值不触发补采。
    guard.recordEdit();
    guard.recordEdit();
    guard.setProcessing(true);
    guard.setProcessing(false);
    await Promise.resolve();
    expect(sampleMemoryBytes).toHaveBeenCalledTimes(0);
    expect(guard.getSnapshot().pendingEditCount).toBe(2);

    // 达到阈值后在检查归零时补采一次，并清零计数。
    guard.recordEdit();
    guard.setProcessing(true);
    guard.setProcessing(false);
    await Promise.resolve();
    expect(sampleMemoryBytes).toHaveBeenCalledTimes(1);
    expect(guard.getSnapshot().pendingEditCount).toBe(0);

    // 冷却期内即使再次攒够阈值也不重复触发。
    clock += 5_000;
    guard.recordEdit();
    guard.recordEdit();
    guard.recordEdit();
    guard.setProcessing(true);
    guard.setProcessing(false);
    await Promise.resolve();
    expect(sampleMemoryBytes).toHaveBeenCalledTimes(1);

    // 超过冷却期后下一轮空闲触发补采。
    clock += 20_000;
    guard.setProcessing(true);
    guard.setProcessing(false);
    await Promise.resolve();
    expect(sampleMemoryBytes).toHaveBeenCalledTimes(2);
  });

  it('shouldRecycleOnImportChange 仅在达到软水位且未停机时建议回收', () => {
    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      onHardLimit: () => {},
    });
    expect(guard.shouldRecycleOnImportChange()).toBe(false);

    guard.setProcessing(true);
    guard.reportBytes(750 * MIB, 'event');
    expect(guard.shouldRecycleOnImportChange()).toBe(true);

    guard.reportBytes(950 * MIB, 'event');
    expect(guard.shouldRecycleOnImportChange()).toBe(false);
  });

  it('切入后台且已达软水位时触发后台释放，dispose 后忽略后续调用', async () => {
    const recycles: string[] = [];
    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      onRecycle: (ctx) => recycles.push(ctx.reason),
      onHardLimit: () => {},
    });

    guard.reportBytes(750 * MIB, 'event');
    guard.setVisible(false);
    expect(recycles).toEqual(['background-hidden']);

    guard.dispose();
    guard.dispose();
    guard.recordEdit();
    guard.setProcessing(true);
    guard.setVisible(false);
    await guard.pollOnce();
    expect(guard.getSnapshot().processing).toBe(false);
  });

  it('支持 L1 预警分级（单周期仅触发一次）及 L2/L3 迁移与 reset 重置', () => {
    const warnings: MemoryThresholdEvent[] = [];
    const softs: MemoryThresholdEvent[] = [];
    const hards: MemoryThresholdEvent[] = [];
    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      onWarning: (event) => warnings.push(event),
      onSoftLimit: (event) => softs.push(event),
      onHardLimit: (event) => hards.push(event),
    });

    expect(guard.getSnapshot().level).toBe('normal');
    expect(guard.getSnapshot().warningBytes).toBe(600 * MIB);

    guard.reportBytes(600 * MIB, 'event');
    expect(guard.getSnapshot().level).toBe('warning');
    expect(warnings).toHaveLength(1);
    expect(softs).toHaveLength(0);

    // 同一周期仍在预警区间不重复告警。
    guard.reportBytes(680 * MIB, 'poll');
    expect(warnings).toHaveLength(1);

    // 升至 L2 软阈值，再降回预警区间也不会补发预警。
    guard.reportBytes(740 * MIB, 'event');
    expect(guard.getSnapshot().level).toBe('soft');
    expect(softs).toHaveLength(1);

    // 升至 L3 硬阈值。
    guard.reportBytes(910 * MIB, 'event');
    expect(guard.getSnapshot().level).toBe('hard');
    expect(hards).toHaveLength(1);

    // reset 后回到 normal，新一轮 L1 仍可触发。
    guard.reset();
    expect(guard.getSnapshot().level).toBe('normal');
    guard.reportBytes(620 * MIB, 'event');
    expect(guard.getSnapshot().level).toBe('warning');
    expect(warnings).toHaveLength(2);
  });

  it('setMaxBytes 可动态更新天花板与阈值并校验非法值；自定义较小软阈值自动推导预警比例', () => {
    const guard = createLeanMemoryGuard({
      maxBytes: 1000 * MIB,
      softThresholdRatio: 0.4,
      onHardLimit: () => {},
    });
    expect(guard.getSnapshot().warningBytes).toBe(Math.round(1000 * MIB * 0.4 * 0.85));

    guard.reportBytes(450 * MIB, 'event');
    expect(guard.getSnapshot().level).toBe('soft');
    expect(guard.getSnapshot().needsRecycle).toBe(true);

    // 切换至更大天花板后，当前水位低于新的预警线则自动回到 normal。
    guard.setMaxBytes(2000 * MIB);
    expect(guard.getSnapshot().maxBytes).toBe(2000 * MIB);
    expect(guard.getSnapshot().softBytes).toBe(800 * MIB);
    expect(guard.getSnapshot().level).toBe('normal');
    expect(guard.getSnapshot().needsRecycle).toBe(false);

    // 仅在 warning 与 soft 之间时降回 warning 并取消 needsRecycle。
    guard.setMaxBytes(1200 * MIB);
    expect(guard.getSnapshot().level).toBe('warning');
    expect(guard.getSnapshot().needsRecycle).toBe(false);

    expect(() => guard.setMaxBytes(0)).toThrow(RangeError);
    expect(() => guard.setMaxBytes(Number.NaN)).toThrow(RangeError);

    expect(() =>
      createLeanMemoryGuard({
        maxBytes: 1000 * MIB,
        warningThresholdRatio: 0.72,
        softThresholdRatio: 0.72,
        onHardLimit: () => {},
      }),
    ).toThrow(RangeError);
  });

  it('setMemoryProfile 下调阈值时立即重评估已观测 lastBytes 并触发 warning/soft/hard 回调', () => {
    const warnings: MemoryThresholdEvent[] = [];
    const softs: MemoryThresholdEvent[] = [];
    const hards: MemoryThresholdEvent[] = [];
    const guard = createLeanMemoryGuard({
      maxBytes: 2000 * MIB,
      onWarning: (event) => warnings.push(event),
      onSoftLimit: (event) => softs.push(event),
      onHardLimit: (event) => hards.push(event),
    });

    guard.reportBytes(800 * MIB, 'event');
    expect(guard.getSnapshot().level).toBe('normal');
    expect(warnings).toHaveLength(0);

    // 下调至 1200 MiB：warning=720, soft=864 -> 800 进入 warning。
    guard.setMemoryProfile({ maxBytes: 1200 * MIB });
    expect(guard.getSnapshot().level).toBe('warning');
    expect(warnings).toHaveLength(1);

    // 继续下调至 1000 MiB：soft=720, hard=900 -> 800 进入 soft。
    guard.setMemoryProfile({ maxBytes: 1000 * MIB });
    expect(guard.getSnapshot().level).toBe('soft');
    expect(guard.getSnapshot().needsRecycle).toBe(true);
    expect(softs).toHaveLength(1);

    // 继续下调至 850 MiB：hard=765 -> 800 触发 hard。
    guard.setMemoryProfile({ maxBytes: 850 * MIB });
    expect(guard.getSnapshot().level).toBe('hard');
    expect(guard.getSnapshot().hardTriggered).toBe(true);
    expect(hards).toHaveLength(1);
  });
});

describe('createWorkerMemorySampler', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('postPoll 抛错时清理计时器并以 null 结算', async () => {
    vi.useFakeTimers();
    const sampler = createWorkerMemorySampler(() => {
      throw new Error('post failed');
    });

    await expect(sampler.sample()).resolves.toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('sampleBrowserMemoryBytes', () => {
  it('未跨源隔离或缺少 API 时返回 null；非有限值返回 null，可用时返回字节数', async () => {
    expect(await sampleBrowserMemoryBytes({ crossOriginIsolated: false })).toBeNull();
    expect(await sampleBrowserMemoryBytes({ crossOriginIsolated: true })).toBeNull();
    expect(
      await sampleBrowserMemoryBytes({
        crossOriginIsolated: true,
        performance: {
          measureUserAgentSpecificMemory: async () => ({ bytes: Number.NaN }),
        } as unknown as Performance & {
          measureUserAgentSpecificMemory: () => Promise<{ bytes: number }>;
        },
      }),
    ).toBeNull();
    expect(
      await sampleBrowserMemoryBytes({
        crossOriginIsolated: true,
        performance: {
          measureUserAgentSpecificMemory: async () => ({ bytes: 512 * MIB }),
        } as Performance & { measureUserAgentSpecificMemory: () => Promise<{ bytes: number }> },
      }),
    ).toBe(512 * MIB);
  });
});
