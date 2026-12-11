import { beforeEach, describe, expect, it } from 'vitest';
import { NNG_LEVELS } from './nng-levels';
import {
  NNG_PROGRESS_KEY,
  NNG_RUNTIME_ACK_KEY,
  NngProgressStore,
  readNngRuntimeAck,
  setNngRuntimeAck,
} from './nng-progress';

describe('NNG 进度与首次运行时确认存储', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('记录并持久化关卡最快用时与最短字符数，按世界汇总进度', () => {
    const store = new NngProgressStore();
    expect(store.clearedCount(NNG_LEVELS)).toBe(0);
    expect(store.nextRecommendedSlug(NNG_LEVELS)).toBe('tutorial-1');

    store.recordClear('tutorial-1', { codeChars: 12, elapsedMs: 1800 });
    store.recordClear('tutorial-1', { codeChars: 3, elapsedMs: 2500 });
    const rec = store.get('tutorial-1');
    expect(rec.cleared).toBe(true);
    expect(rec.bestChars).toBe(3);
    expect(rec.bestMs).toBe(1800);
    expect(store.worldStats(NNG_LEVELS, 'tutorial')).toEqual({ cleared: 1, total: 8 });
    expect(store.nextRecommendedSlug(NNG_LEVELS)).toBe('tutorial-2');

    const stored = JSON.parse(localStorage.getItem(NNG_PROGRESS_KEY) ?? '{}');
    expect(stored.version).toBe(1);
    store.reset();
    expect(store.clearedCount(NNG_LEVELS)).toBe(0);
  });

  it('损坏 JSON 时安全回落到空进度而不抛错', () => {
    localStorage.setItem(NNG_PROGRESS_KEY, '{broken');
    const store = new NngProgressStore();
    expect(store.clearedCount(NNG_LEVELS)).toBe(0);
  });

  it('导出全游进度 JSON 后可回导，并拒绝损坏或非法结构', () => {
    const store = new NngProgressStore();
    store.recordClear('stg-union-comm', { codeChars: 18, elapsedMs: 1200 });
    store.recordClear('logic-and-comm', { codeChars: 10, elapsedMs: 800 });

    const exported = store.exportProgressJson();
    const parsed = JSON.parse(exported);
    expect(parsed.version).toBe(1);
    expect(parsed.levels['stg-union-comm']).toMatchObject({
      cleared: true,
      bestChars: 18,
      bestMs: 1200,
    });

    store.reset();
    expect(store.clearedCount([{ slug: 'stg-union-comm', world: 'stg-operations' }])).toBe(0);

    const imported = store.importProgressJson(exported);
    expect(imported.ok).toBe(true);
    expect(store.get('logic-and-comm').cleared).toBe(true);

    const badJson = store.importProgressJson('{broken');
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.reason).toBe('invalid-json');

    const badVersion = store.importProgressJson('{"version":2,"levels":{}}');
    expect(badVersion.ok).toBe(false);
    if (!badVersion.ok) expect(badVersion.reason).toBe('invalid-shape');

    const badRecord = store.importProgressJson('{"version":1,"levels":{"x":{"cleared":"yes"}}}');
    expect(badRecord.ok).toBe(false);
    if (!badRecord.ok) expect(badRecord.reason).toBe('invalid-shape');
  });

  it('记录首次运行时下载确认与忽略状态', () => {
    expect(readNngRuntimeAck()).toBeNull();
    setNngRuntimeAck('dismissed');
    expect(readNngRuntimeAck()).toBe('dismissed');
    setNngRuntimeAck('accepted');
    expect(localStorage.getItem(NNG_RUNTIME_ACK_KEY)).toBe('accepted');
    expect(readNngRuntimeAck()).toBe('accepted');
  });
});
