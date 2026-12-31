import { describe, expect, it } from 'vitest';
import runtimeManifest from '../../config/lean4-runtime.json';
import wasm64RuntimeManifest from '../../config/lean4-wasm64-runtime.json';
import { formatRuntimeBuildSummary, getRuntimeVersionInfo } from './runtime-version';

describe('runtime-version', () => {
  it('返回 wasm32 与 wasm64 各自清单的真实版本与 cacheKey', () => {
    const w32 = getRuntimeVersionInfo('wasm32');
    expect(w32).toEqual({
      arch: 'wasm32',
      leanVersion: runtimeManifest.leanVersion,
      cacheKey: runtimeManifest.cacheKey,
      badge: `Lean ${runtimeManifest.leanVersion} · wasm32 · ${runtimeManifest.cacheKey}`,
    });

    const w64 = getRuntimeVersionInfo('wasm64');
    expect(w64).toEqual({
      arch: 'wasm64',
      leanVersion: wasm64RuntimeManifest.leanVersion,
      cacheKey: wasm64RuntimeManifest.cacheKey,
      badge: `Lean ${wasm64RuntimeManifest.leanVersion} · wasm64 · ${wasm64RuntimeManifest.cacheKey}`,
    });
  });

  it('格式化包含激活扩展包的构建摘要', () => {
    expect(formatRuntimeBuildSummary('wasm32')).toBe(
      `Lean ${runtimeManifest.leanVersion} · wasm32 · ${runtimeManifest.cacheKey} · Init`,
    );
    expect(formatRuntimeBuildSummary('wasm64', ['std', 'mathlib-full'])).toBe(
      `Lean ${wasm64RuntimeManifest.leanVersion} · wasm64 · ${wasm64RuntimeManifest.cacheKey} · Init + Std + Mathlib 4`,
    );
  });
});
