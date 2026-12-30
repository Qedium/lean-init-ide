import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TOWER_FLOORS } from './proof-tower-floors';
import { TOWER_PROGRESS_KEY, TowerProgressStore } from './proof-tower-store';
import type { TowerFloorId } from './proof-tower-types';

const empty = () => ({ version: 1 as const, cleared: [], verified: [], bestSteps: {} });

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('TowerProgressStore.snapshot', () => {
  it('未存储进度时返回空进度', () => {
    const store = new TowerProgressStore();
    expect(store.snapshot()).toEqual(empty());
  });

  it('损坏 JSON、非对象与不支持的版本都降级为空进度', () => {
    const store = new TowerProgressStore();
    for (const raw of [
      '{bad json',
      'null',
      '[]',
      '"text"',
      '123',
      JSON.stringify({ version: 2, cleared: ['f1'] }),
      JSON.stringify({ version: 0, cleared: ['f1'] }),
      JSON.stringify({ version: '1', cleared: ['f1'] }),
    ]) {
      localStorage.setItem(TOWER_PROGRESS_KEY, raw);
      expect(store.snapshot()).toEqual(empty());
    }
  });

  it('接受缺少 version 的旧数据并过滤非法楼层与重复项', () => {
    localStorage.setItem(
      TOWER_PROGRESS_KEY,
      JSON.stringify({
        cleared: ['f1', 'f1', 'unknown', 'gen-1', 7, null, 'f3'],
        verified: ['f2', 'f2', 'bogus'],
      }),
    );
    expect(new TowerProgressStore().snapshot()).toEqual({
      version: 1,
      cleared: ['f1', 'f3'],
      verified: ['f2'],
      bestSteps: {},
    });
  });

  it('仅保留合法楼层的有限正数步数并向下取整', () => {
    localStorage.setItem(
      TOWER_PROGRESS_KEY,
      JSON.stringify({
        version: 1,
        cleared: [],
        verified: [],
        bestSteps: {
          f1: 3.9,
          f2: 1,
          f3: 0,
          f4: -2,
          f5: Number.POSITIVE_INFINITY,
          f6: '4',
          unknown: 2,
          'gen-1': 2,
          f7: Number.NaN,
        },
      }),
    );
    expect(new TowerProgressStore().snapshot().bestSteps).toEqual({ f1: 3, f2: 1 });
  });

  it('忽略数组或非对象形式的 bestSteps', () => {
    for (const bestSteps of [[1, 2], null, 'nope', 42]) {
      localStorage.setItem(
        TOWER_PROGRESS_KEY,
        JSON.stringify({ version: 1, cleared: [], verified: [], bestSteps }),
      );
      expect(new TowerProgressStore().snapshot().bestSteps).toEqual({});
    }
  });

  it('localStorage 读取抛错时返回空进度', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(new TowerProgressStore().snapshot()).toEqual(empty());
  });
});

describe('TowerProgressStore.markCleared', () => {
  it('记录通关楼层与步数并持久化到 localStorage', () => {
    const store = new TowerProgressStore();
    const data = store.markCleared('f1', 4);
    expect(data).toEqual({ version: 1, cleared: ['f1'], verified: [], bestSteps: { f1: 4 } });
    expect(JSON.parse(localStorage.getItem(TOWER_PROGRESS_KEY) ?? 'null')).toEqual(data);
  });

  it('重复通关不重复记录并保留更小步数', () => {
    const store = new TowerProgressStore();
    store.markCleared('f2', 5);
    expect(store.markCleared('f2', 3).bestSteps.f2).toBe(3);
    expect(store.markCleared('f2', 8).bestSteps.f2).toBe(3);
    expect(store.snapshot().cleared).toEqual(['f2']);
  });

  it('对非法步数忽略 bestSteps 更新但保留通关记录', () => {
    const store = new TowerProgressStore();
    for (const steps of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '3' as never]) {
      const data = store.markCleared('f3', steps);
      expect(data.cleared).toContain('f3');
      expect(data.bestSteps.f3).toBeUndefined();
    }
  });

  it('步数向下取整且不覆盖其他楼层进度', () => {
    const store = new TowerProgressStore();
    store.markCleared('f1', 2.8);
    store.markCleared('f2', 1);
    const snapshot = store.snapshot();
    expect(snapshot.cleared).toEqual(['f1', 'f2']);
    expect(snapshot.bestSteps).toEqual({ f1: 2, f2: 1 });
  });

  it('损坏或未来版本载荷返回计算后的数据但不覆盖原存储', () => {
    const store = new TowerProgressStore();
    for (const raw of [
      '{broken',
      JSON.stringify({ version: 2, cleared: ['f1'] }),
      JSON.stringify({ version: 0, cleared: ['f1'] }),
      JSON.stringify({ version: '1', cleared: ['f1'] }),
      JSON.stringify({ version: '2', cleared: ['f1'] }),
      JSON.stringify({ version: null, cleared: ['f1'] }),
      '[]',
    ]) {
      localStorage.setItem(TOWER_PROGRESS_KEY, raw);
      const data = store.markCleared('f2', 2);
      expect(data.cleared).toEqual(['f2']);
      expect(localStorage.getItem(TOWER_PROGRESS_KEY)).toBe(raw);
    }
  });

  it('localStorage 读写抛错时仍返回进度且不抛出', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('read blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('write blocked');
    });
    const data = new TowerProgressStore().markCleared('f1', 3);
    expect(data).toEqual({ version: 1, cleared: ['f1'], verified: [], bestSteps: { f1: 3 } });
  });

  it('写入抛错时静默降级并返回进度', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });
    const data = new TowerProgressStore().markCleared('f1', 2);
    expect(data.cleared).toEqual(['f1']);
    expect(data.bestSteps).toEqual({ f1: 2 });
  });
});

describe('TowerProgressStore.markVerified', () => {
  it('同时记录已通关与已验证状态并去重', () => {
    const store = new TowerProgressStore();
    const first = store.markVerified('f4');
    expect(first).toEqual({ version: 1, cleared: ['f4'], verified: ['f4'], bestSteps: {} });
    const second = store.markVerified('f4');
    expect(second).toEqual(first);
    expect(store.snapshot()).toEqual(first);
  });

  it('保留已有通关楼层与步数', () => {
    const store = new TowerProgressStore();
    store.markCleared('f1', 2);
    const data = store.markVerified('f2');
    expect(data.cleared).toEqual(['f1', 'f2']);
    expect(data.verified).toEqual(['f2']);
    expect(data.bestSteps).toEqual({ f1: 2 });
  });

  it('非 v1 版本载荷不改写原始存储', () => {
    for (const raw of [
      JSON.stringify({ version: 3, cleared: ['f1'] }),
      JSON.stringify({ version: 0, cleared: ['f1'] }),
      JSON.stringify({ version: '1', cleared: ['f1'] }),
      JSON.stringify({ version: '2', cleared: ['f1'] }),
      JSON.stringify({ version: null, cleared: ['f1'] }),
    ]) {
      localStorage.setItem(TOWER_PROGRESS_KEY, raw);
      const data = new TowerProgressStore().markVerified('f5');
      expect(data.verified).toEqual(['f5']);
      expect(localStorage.getItem(TOWER_PROGRESS_KEY)).toBe(raw);
    }
  });

  it('localStorage 写入抛错时静默降级', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(new TowerProgressStore().markVerified('f1').verified).toEqual(['f1']);
  });
});

describe('TowerProgressStore.firstPendingFloor', () => {
  it('返回第一个未通关楼层', () => {
    const store = new TowerProgressStore();
    expect(store.firstPendingFloor()).toBe('f1');
    store.markCleared('f1', 1);
    expect(store.firstPendingFloor()).toBe('f2');
  });

  it('跳过已在存储中通关的楼层', () => {
    localStorage.setItem(
      TOWER_PROGRESS_KEY,
      JSON.stringify({ version: 1, cleared: ['f1', 'f2'], verified: [], bestSteps: {} }),
    );
    expect(new TowerProgressStore().firstPendingFloor()).toBe('f3');
  });

  it('全部楼层通关后回退到最后一层', () => {
    const store = new TowerProgressStore();
    for (const floor of TOWER_FLOORS) {
      store.markCleared(floor.id, 1);
    }
    expect(store.firstPendingFloor()).toBe('f12');
  });

  it('存储损坏时从第一层重新开始', () => {
    localStorage.setItem(TOWER_PROGRESS_KEY, '{oops');
    expect(new TowerProgressStore().firstPendingFloor()).toBe('f1');
  });
});

describe('TowerProgressStore.unlockedCodes', () => {
  it('未通关任何楼层时不返回代码', () => {
    expect(new TowerProgressStore().unlockedCodes()).toEqual([]);
  });

  it('按楼层顺序返回已通关楼层的解锁代码', () => {
    const store = new TowerProgressStore();
    store.markCleared('f1', 1);
    store.markCleared('f3', 1);
    store.markCleared('f2', 1);
    expect(store.unlockedCodes()).toEqual(['rfl', 'rw [h]', 'rw [← h]']);
  });

  it('过滤非法与重复的 cleared 记录', () => {
    localStorage.setItem(
      TOWER_PROGRESS_KEY,
      JSON.stringify({
        version: 1,
        cleared: ['f2', 'unknown', 'f2'],
        verified: ['f2'],
        bestSteps: {},
      }),
    );
    expect(new TowerProgressStore().unlockedCodes()).toEqual(['rw [h]']);
  });
});

describe('TOWER_PROGRESS_KEY', () => {
  it('作为持久化存储键使用', () => {
    localStorage.setItem(
      TOWER_PROGRESS_KEY,
      JSON.stringify({ version: 1, cleared: ['f6'], verified: [], bestSteps: { f6: 2 } }),
    );
    const store = new TowerProgressStore();
    expect(store.snapshot().cleared).toEqual(['f6' as TowerFloorId]);
  });
});
