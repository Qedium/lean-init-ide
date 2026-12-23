/**
 * LSP 健康看门狗：didChange 后静默超时主动发 documentSymbol 探测，
 * 探测无响应则上报不可恢复错误；同时集中维护浏览器不支持的 watchdog 方法/能力清单。
 */
import type { ActiveDocument, LspMessage } from './lsp-document-sync';

export const INTERNAL_HEALTH_PREFIX = 'lean-browser:health:';

// 这些操作需要原生项目 watchdog，浏览器里没有。
export const UNSUPPORTED_METHODS = new Set([
  'workspace/symbol',
  'textDocument/references',
  'textDocument/rename',
  'textDocument/prepareRename',
  'textDocument/prepareCallHierarchy',
  'callHierarchy/incomingCalls',
  'callHierarchy/outgoingCalls',
  '$/lean/prepareModuleHierarchy',
  '$/lean/moduleHierarchy/imports',
  '$/lean/moduleHierarchy/importedBy',
]);

// 这些能力属于原生 watchdog，不属于 FileWorker。
const WATCHDOG_CAPABILITIES = [
  'referencesProvider',
  'renameProvider',
  'callHierarchyProvider',
  'workspaceSymbolProvider',
] as const;

export const stripWatchdogCapabilities = (result: {
  capabilities?: Record<string, unknown>;
  [key: string]: unknown;
}): { capabilities: Record<string, unknown>; [key: string]: unknown } => {
  const capabilities = { ...result.capabilities };
  for (const key of WATCHDOG_CAPABILITIES) delete capabilities[key];
  delete capabilities.experimental;
  return { ...result, capabilities };
};

export type LspWatchdog = {
  clear: () => void;
  arm: (delayMs: number, expectedToken: number) => void;
  handleProbeResponse: (id: string) => boolean;
};

export type LspWatchdogOptions = {
  readonly healthTimeoutMs: number;
  readonly isCurrent: (token: number) => boolean;
  readonly getActive: () => ActiveDocument | undefined;
  readonly getFileProcess: () => { send(message: LspMessage): void } | undefined;
  readonly onTimeout: () => void;
};

export const createLspWatchdog = (options: LspWatchdogOptions): LspWatchdog => {
  let seq = 0;
  let activeProbeId: string | undefined;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let probeTimer: ReturnType<typeof setTimeout> | undefined;

  const clear = (): void => {
    if (silenceTimer !== undefined) {
      clearTimeout(silenceTimer);
      silenceTimer = undefined;
    }
    if (probeTimer !== undefined) {
      clearTimeout(probeTimer);
      probeTimer = undefined;
    }
    activeProbeId = undefined;
  };

  const arm = (delayMs: number, expectedToken: number): void => {
    clear();
    if (
      !Number.isFinite(delayMs) ||
      delayMs <= 0 ||
      !Number.isFinite(options.healthTimeoutMs) ||
      options.healthTimeoutMs <= 0 ||
      !options.isCurrent(expectedToken)
    ) {
      return;
    }
    silenceTimer = setTimeout(() => {
      silenceTimer = undefined;
      const fileProcess = options.getFileProcess();
      const active = options.getActive();
      if (!options.isCurrent(expectedToken) || !fileProcess || !active) return;
      seq += 1;
      const probeId = `${INTERNAL_HEALTH_PREFIX}${seq}`;
      activeProbeId = probeId;
      try {
        fileProcess.send({
          jsonrpc: '2.0',
          id: probeId,
          method: 'textDocument/documentSymbol',
          params: { textDocument: { uri: active.uri } },
        });
      } catch {
        clear();
        if (options.isCurrent(expectedToken)) options.onTimeout();
        return;
      }
      if (activeProbeId !== probeId) return;
      probeTimer = setTimeout(() => {
        probeTimer = undefined;
        if (!options.isCurrent(expectedToken) || activeProbeId !== probeId) return;
        activeProbeId = undefined;
        options.onTimeout();
      }, options.healthTimeoutMs);
    }, delayMs);
  };

  const handleProbeResponse = (id: string): boolean => {
    if (!id.startsWith(INTERNAL_HEALTH_PREFIX)) return false;
    if (id === activeProbeId) clear();
    return true;
  };

  return { clear, arm, handleProbeResponse };
};
