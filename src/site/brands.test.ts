// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORKSPACE_DOC_URI,
  asDocUri,
  asDraftKey,
  asLessonSlug,
  isDocUri,
  isDraftKey,
  isLessonSlug,
  tryLessonSlug,
} from './brands';

describe('site/brands', () => {
  it('校验并构造 LessonSlug', () => {
    expect(isLessonSlug('first-proof')).toBe(true);
    expect(asLessonSlug('first-proof')).toBe('first-proof');
    expect(tryLessonSlug('math-parity')).toBe('math-parity');

    for (const invalid of ['', ' ', 'foo bar', 'a/b', '\t']) {
      expect(isLessonSlug(invalid)).toBe(false);
      expect(() => asLessonSlug(invalid)).toThrow(/Invalid LessonSlug/);
      expect(tryLessonSlug(invalid)).toBeUndefined();
    }
    expect(tryLessonSlug(undefined)).toBeUndefined();
  });

  it('校验并构造 DocUri 与默认工作区 URI', () => {
    expect(DEFAULT_WORKSPACE_DOC_URI).toBe('file:///workspace/Main.lean');
    expect(isDocUri('file:///workspace/Main.lean')).toBe(true);
    expect(asDocUri('file:///workspace/Test.lean')).toBe('file:///workspace/Test.lean');

    for (const invalid of ['', 'file:///', 'https://example.com/a.lean', '/workspace/Main.lean']) {
      expect(isDocUri(invalid)).toBe(false);
      expect(() => asDocUri(invalid)).toThrow(/Invalid DocUri/);
    }
  });

  it('校验并构造 DraftKey', () => {
    expect(isDraftKey('lean:draft:playground')).toBe(true);
    expect(asDraftKey('lean:draft:first-proof')).toBe('lean:draft:first-proof');

    for (const invalid of ['', 'lean:draft:', 'first-proof', 'lesson:test']) {
      expect(isDraftKey(invalid)).toBe(false);
      expect(() => asDraftKey(invalid)).toThrow(/Invalid DraftKey/);
    }
  });
});
