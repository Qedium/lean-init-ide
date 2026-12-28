import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NNG_LEVELS } from './nng-levels';
import {
  NNG_PROGRESS_KEY,
  NNG_RUNTIME_ACK_KEY,
  NngProgressStore,
  parseNngProgressJson,
  readNngRuntimeAck,
  sanitizeProgressData,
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

  it('清洗非法顶层结构、危险键与可选数值字段，并在存储受限时静默降级', () => {
    expect(sanitizeProgressData(null)).toBeNull();
    expect(sanitizeProgressData([])).toBeNull();
    expect(sanitizeProgressData({ version: 2, levels: {} })).toBeNull();
    expect(sanitizeProgressData({ version: 1, levels: [] })).toBeNull();
    expect(sanitizeProgressData({ version: 1, levels: { __proto__: {} } })).toEqual({
      version: 1,
      levels: {},
    });
    expect(
      sanitizeProgressData({ version: 1, levels: { '  ': { cleared: true } } }, { strict: true }),
    ).toBeNull();
    expect(
      sanitizeProgressData(
        {
          version: 1,
          levels: {
            'tutorial-1': { cleared: true, bestChars: 2.6, bestMs: null, clearedAt: null },
          },
        },
        { strict: true },
      ),
    ).toEqual({
      version: 1,
      levels: { 'tutorial-1': { cleared: true, bestChars: 3, bestMs: null, clearedAt: null } },
    });
    expect(
      sanitizeProgressData({
        version: 1,
        levels: { 'tutorial-1': { cleared: true, bestChars: -1, bestMs: 1, clearedAt: 2 } },
      }),
    ).toEqual({ version: 1, levels: {} });
    expect(parseNngProgressJson('null')).toEqual({ ok: false, reason: 'invalid-shape' });

    const store = new NngProgressStore();
    expect(store.get('__proto__')).toEqual({
      cleared: false,
      bestChars: null,
      bestMs: null,
      clearedAt: null,
    });
    expect(store.recordClear('   ', { codeChars: 4 }).levels).toEqual({});
    expect(store.recordClear('tutorial-1', { codeChars: 5, elapsedMs: 100 }).levels).toBeDefined();
    expect(
      store.recordClear('tutorial-1', { codeChars: 2.4, elapsedMs: 80.6 }).levels,
    ).toBeDefined();
    expect(store.recordClear('tutorial-2', { codeChars: Number.NaN }).levels['tutorial-2']).toEqual(
      {
        cleared: true,
        bestChars: null,
        bestMs: null,
        clearedAt: expect.any(Number),
      },
    );
    expect(
      store.recordClear('tutorial-3', { codeChars: 1, elapsedMs: -1 }).levels['tutorial-3'],
    ).toEqual({ cleared: true, bestChars: 1, bestMs: null, clearedAt: expect.any(Number) });
    expect(store.nextRecommendedSlug([])).toBe('tutorial-1');
    expect(store.worldStats(NNG_LEVELS, 'missing-world')).toEqual({ cleared: 0, total: 0 });

    localStorage.setItem(NNG_PROGRESS_KEY, 'null');
    store.recordClear('tutorial-4', { codeChars: 3 });
    expect(localStorage.getItem(NNG_PROGRESS_KEY)).toBe('null');

    const throwingStorage = {
      getItem: vi.fn(() => {
        throw new Error('blocked');
      }),
      setItem: vi.fn(() => {
        throw new Error('blocked');
      }),
    };
    const restricted = new NngProgressStore(throwingStorage);
    expect(readNngRuntimeAck(throwingStorage)).toBeNull();
    expect(() => setNngRuntimeAck('accepted', throwingStorage)).not.toThrow();
    expect(restricted.read()).toEqual({ version: 1, levels: {} });
    expect(() => restricted.recordClear('tutorial-1', { codeChars: 1 })).not.toThrow();
    expect(() => restricted.reset()).not.toThrow();

    localStorage.setItem(NNG_RUNTIME_ACK_KEY, 'unknown');
    expect(readNngRuntimeAck()).toBeNull();
  });

  it('宿主无 localStorage 时读写与存储类安全降级为空操作', () => {
    vi.stubGlobal('localStorage', undefined);
    try {
      expect(readNngRuntimeAck()).toBeNull();
      expect(() => setNngRuntimeAck('accepted')).not.toThrow();
      const store = new NngProgressStore();
      expect(store.read()).toEqual({ version: 1, levels: {} });
      expect(store.get('tutorial-1').cleared).toBe(false);
      expect(() => store.reset()).not.toThrow();
      expect(store.recordClear('tutorial-1', { codeChars: 1 }).levels['tutorial-1']?.cleared).toBe(
        true,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('localStorage 属性 getter 抛出 SecurityError 时安全降级为空操作', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Sandboxed iframe blocked localStorage', 'SecurityError');
      },
    });
    try {
      expect(readNngRuntimeAck()).toBeNull();
      expect(() => setNngRuntimeAck('accepted')).not.toThrow();
      const store = new NngProgressStore();
      expect(store.read()).toEqual({ version: 1, levels: {} });
      expect(store.get('tutorial-1').cleared).toBe(false);
      expect(() => store.reset()).not.toThrow();
      expect(store.recordClear('tutorial-1', { codeChars: 1 }).levels['tutorial-1']?.cleared).toBe(
        true,
      );
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
    }
  });
});

describe('NngProgressStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('保护缺失或非法 levels 结构的存档，允许空存储与合法 v1 存档写入', () => {
    const store = new NngProgressStore();
    const protectedPayloads = [
      JSON.stringify({ version: 1, levels: 'bad' }),
      JSON.stringify({ version: 1, levels: [] }),
      JSON.stringify({ version: 1, levels: null }),
      JSON.stringify({ version: 1 }),
    ];

    for (const raw of protectedPayloads) {
      localStorage.setItem(NNG_PROGRESS_KEY, raw);
      store.recordClear('tutorial-1', { codeChars: 5 });
      expect(localStorage.getItem(NNG_PROGRESS_KEY)).toBe(raw);
    }

    localStorage.removeItem(NNG_PROGRESS_KEY);
    store.recordClear('tutorial-1', { codeChars: 5 });
    expect(
      JSON.parse(localStorage.getItem(NNG_PROGRESS_KEY) ?? '{}').levels['tutorial-1'],
    ).toMatchObject({
      cleared: true,
      bestChars: 5,
    });

    localStorage.setItem(NNG_PROGRESS_KEY, JSON.stringify({ version: 1, levels: {} }));
    store.recordClear('tutorial-2', { codeChars: 8 });
    expect(
      JSON.parse(localStorage.getItem(NNG_PROGRESS_KEY) ?? '{}').levels['tutorial-2'],
    ).toMatchObject({
      cleared: true,
      bestChars: 8,
    });
  });
});
