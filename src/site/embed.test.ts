import { describe, expect, it } from 'vitest';
import { isEmbedRequest } from './embed';

describe('isEmbedRequest', () => {
  it('识别常见的开启写法', () => {
    expect(isEmbedRequest('?embed=1')).toBe(true);
    expect(isEmbedRequest('?embed=true')).toBe(true);
    expect(isEmbedRequest('?embed=YES')).toBe(true);
    expect(isEmbedRequest('?embed')).toBe(true);
    expect(isEmbedRequest('?lesson=simp&embed=1')).toBe(true);
  });

  it('未设置、关闭或空查询串时不进入嵌入模式', () => {
    expect(isEmbedRequest('')).toBe(false);
    expect(isEmbedRequest('?embed=0')).toBe(false);
    expect(isEmbedRequest('?embed=false')).toBe(false);
    expect(isEmbedRequest('?lesson=simp')).toBe(false);
  });
});
