import { describe, expect, it } from 'vitest';
import { runPrefetchRequest } from './wasm64-prefetch-worker';

describe('wasm64-prefetch-worker', () => {
  it('把请求转交给预取核心，空清单无需 OPFS/zstd 即可返回', async () => {
    await expect(
      runPrefetchRequest(
        { type: 'prefetch', namespace: 'wasm64-test', packs: [] },
        {
          createZstd: async () => ({
            decode: () => {
              throw new Error('should not decode empty pack list');
            },
          }),
        },
      ),
    ).resolves.toEqual({ refs: {}, failed: {} });
  });
});
