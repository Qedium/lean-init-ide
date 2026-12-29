/**
 * Service Worker 资产源级会话熔断器。
 *
 * 当某个远端源（例如 R2 自定义域直连）在当前会话内触发读流卡死（DownloadStallError）
 * 或连续多次失败时，立即进入冷却期并中止同一源上其他仍在途的兄弟请求，
 * 避免多个大文件排队耗尽全局并发槽并重复撞上超时。
 */
import { isStallError } from './sw-download';

/** 源级熔断默认冷却窗口（5 分钟）。 */
export const DEFAULT_SOURCE_CIRCUIT_COOLDOWN_MS = 5 * 60_000;
/** 非卡死类错误连续触发熔断的默认阈值。 */
export const DEFAULT_SOURCE_CIRCUIT_FAILURE_THRESHOLD = 2;
/** 读流卡死（DownloadStallError）连续触发熔断的默认阈值。 */
export const DEFAULT_SOURCE_CIRCUIT_STALL_THRESHOLD = 1;

/** 同源兄弟请求因会话级熔断被主动中止时抛出的错误，供上层静默切源而非当作用户取消。 */
export class SourceCircuitTrippedError extends Error {
  readonly sourceKey: string;

  constructor(sourceKey: string, reason?: string) {
    super(
      reason
        ? `source circuit open for ${sourceKey}: ${reason}`
        : `source circuit open for ${sourceKey}`,
    );
    this.name = 'SourceCircuitTrippedError';
    this.sourceKey = sourceKey;
  }
}

export const isSourceCircuitTrippedError = (error: unknown): error is SourceCircuitTrippedError =>
  error instanceof SourceCircuitTrippedError;

export type SourceCircuitOptions = {
  readonly cooldownMs?: number;
  readonly failureThreshold?: number;
  /** 连续触发 DownloadStallError 后开熔断的阈值（默认 1，可在弱网/代理场景调高为 2 避免单分片抖动误杀兄弟请求）。 */
  readonly stallFailureThreshold?: number;
  readonly now?: () => number;
};

export type SourceCircuitBreaker = {
  readonly getGeneration: () => number;
  readonly isOpen: (key: string, generation?: number) => boolean;
  readonly recordSuccess: (key: string, generation?: number) => void;
  readonly recordFailure: (key: string, error: unknown, generation?: number) => boolean;
  readonly registerInflight: (
    key: string,
    controller: AbortController,
    generation?: number,
  ) => () => void;
  readonly reset: () => void;
};

type CircuitEntry = {
  failures: number;
  openUntil: number;
};

const errorReason = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const createSourceCircuitBreaker = (
  options: SourceCircuitOptions = {},
): SourceCircuitBreaker => {
  const cooldownMs = Math.max(1, options.cooldownMs ?? DEFAULT_SOURCE_CIRCUIT_COOLDOWN_MS);
  const failureThreshold = Math.max(
    1,
    options.failureThreshold ?? DEFAULT_SOURCE_CIRCUIT_FAILURE_THRESHOLD,
  );
  const stallFailureThreshold = Math.max(
    1,
    options.stallFailureThreshold ?? DEFAULT_SOURCE_CIRCUIT_STALL_THRESHOLD,
  );
  const now = options.now ?? Date.now;

  const entries = new Map<string, CircuitEntry>();
  const inflight = new Map<string, Set<AbortController>>();
  let currentGeneration = 0;

  const getGeneration = (): number => currentGeneration;

  const getOrCreateEntry = (key: string): CircuitEntry => {
    let entry = entries.get(key);
    if (!entry) {
      entry = { failures: 0, openUntil: 0 };
      entries.set(key, entry);
    }
    return entry;
  };

  const isOpen = (key: string, generation = currentGeneration): boolean => {
    if (generation !== currentGeneration) return false;
    const entry = entries.get(key);
    if (!entry || entry.openUntil <= 0) return false;
    if (now() < entry.openUntil) return true;
    entry.openUntil = 0;
    entry.failures = 0;
    return false;
  };

  const abortInflight = (key: string, reason: string): void => {
    const controllers = inflight.get(key);
    if (!controllers || controllers.size === 0) return;
    const tripped = new SourceCircuitTrippedError(key, reason);
    for (const controller of [...controllers]) {
      if (!controller.signal.aborted) {
        controller.abort(tripped);
      }
    }
  };

  const openCircuit = (key: string, entry: CircuitEntry, reason: string): void => {
    entry.failures = 0;
    entry.openUntil = now() + cooldownMs;
    abortInflight(key, reason);
  };

  const recordSuccess = (key: string, generation = currentGeneration): void => {
    if (generation !== currentGeneration) return;
    const entry = entries.get(key);
    if (!entry) return;
    entry.failures = 0;
    entry.openUntil = 0;
  };

  const recordFailure = (key: string, error: unknown, generation = currentGeneration): boolean => {
    if (generation !== currentGeneration) return false;
    if (isSourceCircuitTrippedError(error)) {
      return isOpen(key, generation);
    }
    const entry = getOrCreateEntry(key);
    const reason = errorReason(error);
    if (isStallError(error)) {
      entry.failures += 1;
      if (entry.failures >= stallFailureThreshold) {
        openCircuit(key, entry, reason);
        return true;
      }
      return isOpen(key, generation);
    }
    entry.failures += 1;
    if (entry.failures >= failureThreshold) {
      openCircuit(key, entry, reason);
      return true;
    }
    return isOpen(key, generation);
  };

  const registerInflight = (
    key: string,
    controller: AbortController,
    generation = currentGeneration,
  ): (() => void) => {
    if (generation !== currentGeneration) {
      return () => {};
    }
    let set = inflight.get(key);
    if (!set) {
      set = new Set<AbortController>();
      inflight.set(key, set);
    }
    set.add(controller);
    const registeredSet = set;
    return () => {
      registeredSet.delete(controller);
      if (registeredSet.size === 0 && inflight.get(key) === registeredSet) {
        inflight.delete(key);
      }
    };
  };

  const reset = (): void => {
    currentGeneration += 1;
    entries.clear();
    inflight.clear();
  };

  return {
    getGeneration,
    isOpen,
    recordSuccess,
    recordFailure,
    registerInflight,
    reset,
  };
};
