import { beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('损坏 JSON 或 version > 1 存档禁止静默覆写，逐条清洗保留合法记录，拒绝非法 codeChars 与原型污染键', () => {
    const store = new NngProgressStore();

    // 1. 损坏 JSON：写入时保留原损坏串不被静默清空
    localStorage.setItem(NNG_PROGRESS_KEY, '{corrupt');
    store.recordClear('tutorial-1', { codeChars: 5, elapsedMs: 100 });
    expect(localStorage.getItem(NNG_PROGRESS_KEY)).toBe('{corrupt');

    // 2. 未来版本（version > 1）：读取回退空数据，写入时不覆盖未来版本存档
    const futurePayload = JSON.stringify({
      version: 2,
      levels: { 'tutorial-1': { cleared: true } },
    });
    localStorage.setItem(NNG_PROGRESS_KEY, futurePayload);
    expect(store.read().levels).toEqual({});
    store.recordClear('tutorial-2', { codeChars: 8, elapsedMs: 200 });
    expect(localStorage.getItem(NNG_PROGRESS_KEY)).toBe(futurePayload);

    // 3. 逐条清洗：单条坏记录与原型污染键不影响其它合法关卡
    const mixed = JSON.stringify({
      version: 1,
      levels: {
        'tutorial-1': { cleared: true, bestChars: 10, bestMs: 500, clearedAt: 1000 },
        broken: { cleared: 'yes' },
        constructor: { cleared: true, bestChars: 1, bestMs: 1, clearedAt: 1 },
        prototype: { cleared: true, bestChars: 1, bestMs: 1, clearedAt: 1 },
      },
    });
    localStorage.setItem(NNG_PROGRESS_KEY, mixed);
    const data = store.read();
    expect(data.levels['tutorial-1']?.cleared).toBe(true);
    expect(Object.keys(data.levels)).toEqual(['tutorial-1']);

    // 4. 非法 codeChars（NaN / -1 / Infinity）不污染 bestChars；危险键直接忽略
    store.recordClear('tutorial-1', { codeChars: Number.NaN });
    store.recordClear('tutorial-1', { codeChars: -5 });
    store.recordClear('tutorial-1', { codeChars: Number.POSITIVE_INFINITY });
    expect(store.get('tutorial-1').bestChars).toBe(10);
    store.recordClear('__proto__', { codeChars: 1 });
    expect(Object.prototype.hasOwnProperty.call(store.read().levels, '__proto__')).toBe(false);

    // 5. recordClear 只读一次 storage（修复冗余双 read）
    const getSpy = vi.spyOn(Storage.prototype, 'getItem');
    store.recordClear('tutorial-1', { codeChars: 7 });
    expect(getSpy).toHaveBeenCalledTimes(1);
    getSpy.mockRestore();
  });
});
