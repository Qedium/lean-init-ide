import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashStarter } from '../site/draft';
import {
  clearNngTimeline,
  nngTimelineStorageKey,
  readNngTimeline,
  saveNngTimeline,
} from './nng-typewriter-progress';

const STARTER = 'theorem tutorial_1 : 2 + 2 = 4 := by\n  sorry\n';
const ENTRIES = [{ tactic: 'rfl', goalAfter: '' }];

beforeEach(() => {
  localStorage.clear();
});

describe('nngTimelineStorageKey', () => {
  it('按关卡 slug 生成独立的本地存储键', () => {
    expect(nngTimelineStorageKey('tutorial-1')).toBe('lean-init-ide:nng-timeline:v1:tutorial-1');
  });
});

describe('readNngTimeline / saveNngTimeline', () => {
  it('保存后按 starterHash 读回，空数组写入等价于清理', () => {
    saveNngTimeline('tutorial-1', STARTER, ENTRIES);
    expect(readNngTimeline('tutorial-1', STARTER)).toEqual(ENTRIES);

    saveNngTimeline('tutorial-1', STARTER, []);
    expect(localStorage.getItem(nngTimelineStorageKey('tutorial-1'))).toBeNull();
    expect(readNngTimeline('tutorial-1', STARTER)).toEqual([]);
  });

  it('starterHash 不匹配、损坏 JSON 或非法条目时丢弃并清理旧存档', () => {
    const key = nngTimelineStorageKey('tutorial-1');
    saveNngTimeline('tutorial-1', 'theorem changed := by sorry', ENTRIES);
    expect(readNngTimeline('tutorial-1', STARTER)).toEqual([]);
    expect(localStorage.getItem(key)).toBeNull();

    localStorage.setItem(key, '{broken');
    expect(readNngTimeline('tutorial-1', STARTER)).toEqual([]);
    expect(localStorage.getItem(key)).toBeNull();

    localStorage.setItem(
      key,
      JSON.stringify({
        version: 1,
        starterHash: hashStarter(STARTER),
        entries: [{ tactic: '', goalAfter: '' }],
      }),
    );
    expect(readNngTimeline('tutorial-1', STARTER)).toEqual([]);
    expect(localStorage.getItem(key)).toBeNull();
  });

  it('localStorage 抛错时读写与清理均安全降级', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(readNngTimeline('tutorial-1', STARTER)).toEqual([]);
    expect(() => saveNngTimeline('tutorial-1', STARTER, ENTRIES)).not.toThrow();
    expect(() => clearNngTimeline('tutorial-1')).not.toThrow();
    vi.restoreAllMocks();
  });

  it('localStorage 属性 getter 抛出 SecurityError 时安全降级', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Sandboxed iframe blocked localStorage', 'SecurityError');
      },
    });
    try {
      expect(readNngTimeline('tutorial-1', STARTER)).toEqual([]);
      expect(() => saveNngTimeline('tutorial-1', STARTER, ENTRIES)).not.toThrow();
      expect(() => clearNngTimeline('tutorial-1')).not.toThrow();
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
    }
  });
});
