import runtimeManifest from '../../config/lean4-runtime.json';
import wasm64RuntimeManifest from '../../config/lean4-wasm64-runtime.json';
import type { RuntimeArch, RuntimeExtensionId } from './manifest-schema';

export interface RuntimeVersionInfo {
  readonly arch: RuntimeArch;
  readonly leanVersion: string;
  readonly cacheKey: string;
  readonly badge: string;
}

const EXTENSION_SHORT_LABELS: Readonly<Partial<Record<RuntimeExtensionId, string>>> = {
  std: 'Std',
  batteries: 'Batteries',
  'mathlib-full': 'Mathlib 4',
};

/**
 * 读取指定架构对应的运行时版本与构建指纹（cacheKey），供顶部牌坊徽章与运行日志复用。
 */
export const getRuntimeVersionInfo = (arch: RuntimeArch): RuntimeVersionInfo => {
  const manifest = arch === 'wasm64' ? wasm64RuntimeManifest : runtimeManifest;
  const leanVersion = manifest.leanVersion;
  const cacheKey = manifest.cacheKey;
  return {
    arch,
    leanVersion,
    cacheKey,
    badge: `Lean ${leanVersion} · ${arch} · ${cacheKey}`,
  };
};

/**
 * 格式化启动日志中的运行时构建摘要（版本 · 架构 · cacheKey · 已激活扩展包）。
 */
export const formatRuntimeBuildSummary = (
  arch: RuntimeArch,
  activeExtensions: readonly RuntimeExtensionId[] = [],
): string => {
  const info = getRuntimeVersionInfo(arch);
  const packLabels = ['Init', ...activeExtensions.map((id) => EXTENSION_SHORT_LABELS[id] ?? id)];
  return `${info.badge} · ${packLabels.join(' + ')}`;
};
