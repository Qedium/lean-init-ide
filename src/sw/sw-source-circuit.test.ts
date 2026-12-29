// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DownloadStallError } from './sw-download';
import {
  createSourceCircuitBreaker,
  DEFAULT_SOURCE_CIRCUIT_COOLDOWN_MS,
  isSourceCircuitTrippedError,
  SourceCircuitTrippedError,
} from './sw-source-circuit';

describe('createSourceCircuitBreaker', () => {
  it('首次 DownloadStallError 即时熔断并中止所有同源在途兄弟请求', () => {
    let clock = 1_000;
    const breaker = createSourceCircuitBreaker({ now: () => clock });
    const siblingA = new AbortController();
    const siblingB = new AbortController();
    const otherSource = new AbortController();

    const unregisterA = breaker.registerInflight('r2-direct', siblingA);
    const unregisterB = breaker.registerInflight('r2-direct', siblingB);
    const unregisterOther = breaker.registerInflight('cdn', otherSource);

    expect(breaker.isOpen('r2-direct')).toBe(false);

    const tripped = breaker.recordFailure('r2-direct', new DownloadStallError('chunk 0', 8_000));
    expect(tripped).toBe(true);
    expect(breaker.isOpen('r2-direct')).toBe(true);
    expect(siblingA.signal.aborted).toBe(true);
    expect(isSourceCircuitTrippedError(siblingA.signal.reason)).toBe(true);
    expect(siblingB.signal.aborted).toBe(true);
    expect(isSourceCircuitTrippedError(siblingB.signal.reason)).toBe(true);
    expect(otherSource.signal.aborted).toBe(false);

    unregisterA();
    unregisterB();
    unregisterOther();

    // 冷却窗口内保持熔断，到期后自动半开/恢复。
    clock += DEFAULT_SOURCE_CIRCUIT_COOLDOWN_MS - 1;
    expect(breaker.isOpen('r2-direct')).toBe(true);
    clock += 1;
    expect(breaker.isOpen('r2-direct')).toBe(false);
  });

  it('普通网络错误需连续达到阈值才熔断，成功会清零计数', () => {
    let clock = 10_000;
    const breaker = createSourceCircuitBreaker({
      cooldownMs: 60_000,
      failureThreshold: 2,
      now: () => clock,
    });

    expect(breaker.recordFailure('r2-direct', new Error('network glitch'))).toBe(false);
    expect(breaker.isOpen('r2-direct')).toBe(false);

    breaker.recordSuccess('r2-direct');
    expect(breaker.recordFailure('r2-direct', new Error('network glitch 2'))).toBe(false);
    expect(breaker.isOpen('r2-direct')).toBe(false);

    const sibling = new AbortController();
    breaker.registerInflight('r2-direct', sibling);
    expect(breaker.recordFailure('r2-direct', new Error('network down'))).toBe(true);
    expect(breaker.isOpen('r2-direct')).toBe(true);
    expect(sibling.signal.aborted).toBe(true);
    expect(isSourceCircuitTrippedError(sibling.signal.reason)).toBe(true);

    clock += 60_000;
    expect(breaker.isOpen('r2-direct')).toBe(false);
  });

  it('SourceCircuitTrippedError 不重复累加失败计数，reset 可立即解除熔断', () => {
    const breaker = createSourceCircuitBreaker({ failureThreshold: 2 });

    expect(breaker.recordFailure('r2-direct', new SourceCircuitTrippedError('r2-direct'))).toBe(
      false,
    );
    expect(breaker.isOpen('r2-direct')).toBe(false);

    breaker.recordFailure('r2-direct', new DownloadStallError('chunk 1', 8_000));
    expect(breaker.isOpen('r2-direct')).toBe(true);

    breaker.reset();
    expect(breaker.isOpen('r2-direct')).toBe(false);
  });

  it('已注销的在途控制器不会被后续熔断误中止', () => {
    const breaker = createSourceCircuitBreaker();
    const finished = new AbortController();
    const unregister = breaker.registerInflight('r2-direct', finished);
    unregister();

    breaker.recordFailure('r2-direct', new DownloadStallError('chunk 0', 8_000));
    expect(finished.signal.aborted).toBe(false);
  });

  it('配置 stallFailureThreshold=2 时，单次抖动不误杀兄弟分片，连续两次卡死才熔断', () => {
    const breaker = createSourceCircuitBreaker({ stallFailureThreshold: 2 });
    const sibling = new AbortController();
    breaker.registerInflight('r2-direct', sibling);

    expect(breaker.recordFailure('r2-direct', new DownloadStallError('chunk 0', 12_000))).toBe(
      false,
    );
    expect(breaker.isOpen('r2-direct')).toBe(false);
    expect(sibling.signal.aborted).toBe(false);

    // 中途成功一次应清零连续卡死计数
    breaker.recordSuccess('r2-direct');
    expect(breaker.recordFailure('r2-direct', new DownloadStallError('chunk 1', 12_000))).toBe(
      false,
    );
    expect(breaker.isOpen('r2-direct')).toBe(false);

    // 连续第二次卡死立刻熔断并中止兄弟请求
    expect(breaker.recordFailure('r2-direct', new DownloadStallError('chunk 2', 15_000))).toBe(
      true,
    );
    expect(breaker.isOpen('r2-direct')).toBe(true);
    expect(sibling.signal.aborted).toBe(true);
  });
});
