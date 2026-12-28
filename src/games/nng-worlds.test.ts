// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { NNG_WORLDS } from './nng-worlds';

const PLACEHOLDER_PATTERN =
  /\b(?:undefined|null|TODO|FIXME|TBD|PLACEHOLDER|Lorem ipsum)\b|\[object Object\]/i;

describe('NNG_WORLDS 九大世界结构目录', () => {
  it('世界数量与上游九大世界顺序一致', () => {
    expect(NNG_WORLDS).toHaveLength(9);
    expect(NNG_WORLDS.map((world) => world.id)).toEqual([
      'tutorial',
      'addition',
      'multiplication',
      'power',
      'implication',
      'advaddition',
      'le',
      'advmultiplication',
      'algorithm',
    ]);
  });

  it('每个世界的 id、顺序与徽章字段唯一且非空', () => {
    const ids = NNG_WORLDS.map((world) => world.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(NNG_WORLDS.map((world) => world.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);

    for (const world of NNG_WORLDS) {
      expect(world.id.trim().length, world.id).toBeGreaterThan(0);
      expect(world.badge.trim().length, world.id).toBeGreaterThan(0);
      expect(world.badge, world.id).toBe(world.id);
      expect(Number.isInteger(world.order), world.id).toBe(true);
    }
  });

  it('每个世界的双语标题、副标题与简介完整且不含占位文本', () => {
    for (const world of NNG_WORLDS) {
      for (const field of ['title', 'subtitle', 'summary'] as const) {
        const text = world[field];
        for (const locale of ['zh', 'en'] as const) {
          const value = text[locale];
          expect(typeof value, `${world.id}.${field}.${locale}`).toBe('string');
          expect(value.trim().length, `${world.id}.${field}.${locale}`).toBeGreaterThan(0);
          expect(value, `${world.id}.${field}.${locale}`).not.toMatch(PLACEHOLDER_PATTERN);
        }
      }
    }
  });
});
