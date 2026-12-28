import { describe, expect, it } from 'vitest';
import { LESSON_CATALOG } from './lesson-catalog';
import type { LessonTrack } from './types';

const isNonEmpty = (value: string): boolean => value.trim().length > 0;
const SLUG_PATTERN = /^[a-z0-9-]+$/;
const VALID_TRACKS: readonly LessonTrack[] = ['intro', 'math', 'eng'];

describe('LESSON_CATALOG', () => {
  it('非空且 slug 全局唯一并符合 URL 安全正则', () => {
    expect(LESSON_CATALOG.length).toBeGreaterThan(0);

    const slugs = LESSON_CATALOG.map((entry) => entry.slug);
    expect(new Set(slugs).size).toBe(slugs.length);

    for (const entry of LESSON_CATALOG) {
      expect(isNonEmpty(entry.slug), 'slug').toBe(true);
      expect(entry.slug, entry.slug).toMatch(SLUG_PATTERN);
    }
  });

  it('每条课程的 track、双语标题等元数据合法且无空字符串', () => {
    for (const entry of LESSON_CATALOG) {
      expect(VALID_TRACKS, `${entry.slug} track`).toContain(entry.track);
      expect(isNonEmpty(entry.title.zh), `${entry.slug} title.zh`).toBe(true);
      expect(isNonEmpty(entry.title.en), `${entry.slug} title.en`).toBe(true);
      expect(entry.title.zh, `${entry.slug} title.zh placeholder`).not.toMatch(
        /\bundefined\b|\[object Object\]/,
      );
      expect(entry.title.en, `${entry.slug} title.en placeholder`).not.toMatch(
        /\bundefined\b|\[object Object\]/,
      );
    }
  });

  it('按 intro、math、eng 分组连续排列且排序键不重复', () => {
    const trackOrder = LESSON_CATALOG.map((entry) => VALID_TRACKS.indexOf(entry.track));
    const sortedTrackOrder = [...trackOrder].sort((a, b) => a - b);
    expect(trackOrder).toEqual(sortedTrackOrder);

    const seenKeys = new Set<string>();
    for (const entry of LESSON_CATALOG) {
      const sortKey = `${entry.track}:${entry.slug}`;
      expect(seenKeys.has(sortKey), `duplicate sort key ${sortKey}`).toBe(false);
      seenKeys.add(sortKey);
    }

    for (const track of VALID_TRACKS) {
      expect(
        LESSON_CATALOG.filter((entry) => entry.track === track).length,
        `${track} entries`,
      ).toBeGreaterThan(0);
    }
  });

  it('包含第 1 课 first-proof 与各赛道核心入口课程', () => {
    const bySlug = new Map(LESSON_CATALOG.map((entry) => [entry.slug, entry]));

    expect(bySlug.has('first-proof')).toBe(true);
    expect(bySlug.get('first-proof')?.track).toBe('intro');

    for (const slug of ['what-is-lean', 'first-proof', 'math-proof-style', 'math-mathlib']) {
      expect(bySlug.has(slug), slug).toBe(true);
    }
    expect(LESSON_CATALOG.some((entry) => entry.track === 'eng')).toBe(true);
  });
});
