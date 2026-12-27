// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { wasm64Available, type Wasm64AvailabilityManifest } from './lean-wasm64-available';

describe('wasm64Available', () => {
  it('returns false for a valid manifest with an empty assets list', () => {
    const manifest: Wasm64AvailabilityManifest = { assets: [] };
    expect(wasm64Available(manifest)).toBe(false);
  });

  it('returns true for a valid manifest with one or more assets', () => {
    expect(wasm64Available({ assets: [{ name: 'lean.wasm' }] })).toBe(true);
    expect(
      wasm64Available({
        assets: [{ name: 'lean-lsp.wasm.zst' }, { name: 'lean-lsp-adapted.mjs' }],
      }),
    ).toBe(true);
  });

  it('uses the bundled manifest by default without throwing or probing the network', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const available = wasm64Available();

    expect(typeof available).toBe('boolean');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
