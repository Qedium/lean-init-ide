/**
 * 状态胶囊并发进度协调器：
 * 将基础会话状态、Service Worker 内核分片下载进度与扩展库（Std/Batteries 等）下载进度
 * 拆分为独立槽位，避免并发下载时互相覆盖导致顶部状态栏高频闪烁。
 */

export type StatusKind = 'idle' | 'loading' | 'ready' | 'error';

export type StatusCoordinator = {
  /** 会话/诊断/崩溃恢复等通用状态入口（同时清除已结束的内核分片下载进度）。 */
  readonly setBaseStatus: (text: string, kind?: StatusKind) => void;
  /** Service Worker 内核分片下载进度入口；传 null 清除。 */
  readonly setCoreDownloadStatus: (text: string | null) => void;
  /** 扩展库按需下载进度入口；传 null 清除。 */
  readonly setExtensionDownloadStatus: (text: string | null) => void;
};

export const createStatusCoordinator = (
  apply: (text: string, kind: StatusKind) => void,
  initialText: string,
): StatusCoordinator => {
  let baseText = initialText;
  let baseKind: StatusKind = 'idle';
  let coreText: string | null = null;
  let extText: string | null = null;
  let hasApplied = false;
  let lastText = initialText;
  let lastKind: StatusKind = 'idle';

  const render = () => {
    let nextText: string;
    let nextKind: StatusKind;
    if (coreText && extText) {
      nextText = `${coreText} · ${extText}`;
      nextKind = 'loading';
    } else if (coreText) {
      nextText = coreText;
      nextKind = 'loading';
    } else if (extText) {
      nextText = extText;
      nextKind = 'loading';
    } else {
      nextText = baseText;
      nextKind = baseKind;
    }

    if (hasApplied && nextText === lastText && nextKind === lastKind) return;
    hasApplied = true;
    lastText = nextText;
    lastKind = nextKind;
    apply(nextText, nextKind);
  };

  return {
    setBaseStatus: (text, kind = 'idle') => {
      baseText = text;
      baseKind = kind;
      // 任何会话生命周期切换（开始加载、就绪、停止、报错、重启）都意味着上一轮 SW 分片文案已过时。
      coreText = null;
      render();
    },
    setCoreDownloadStatus: (text) => {
      coreText = text;
      render();
    },
    setExtensionDownloadStatus: (text) => {
      extText = text;
      render();
    },
  };
};
