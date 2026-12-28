/**
 * Service Worker 的跨资产下载进度。
 *
 * 浏览器按资产发请求，单资产完成时它的百分比就是 100%；把已下载字节累计到
 * 清单总字节上，页面才能看到连续的总进度。
 */
export type OverallProgress = {
  loaded: number;
  total: number;
};

export const createProgressTracker = (totalBytes: number) => {
  const loadedByName = new Map<string, number>();
  const snapshot = (): OverallProgress => {
    let sum = 0;
    for (const bytes of loadedByName.values()) sum += bytes;
    return { loaded: sum, total: totalBytes };
  };

  return {
    record(name: string, loaded: number): OverallProgress {
      // 单调高水位：切源回退或并发重试从 0 重下时绝不让总进度倒退闪烁；显式 fail/abort/clear 才清零。
      const previous = loadedByName.get(name) ?? 0;
      loadedByName.set(name, Math.max(previous, 0, loaded));
      return snapshot();
    },
    clear(name?: string): OverallProgress {
      if (name === undefined) loadedByName.clear();
      else loadedByName.delete(name);
      return snapshot();
    },
    fail(name: string): OverallProgress {
      loadedByName.delete(name);
      return snapshot();
    },
    abort(name: string): OverallProgress {
      loadedByName.delete(name);
      return snapshot();
    },
  };
};

/** 按资产各自节流：多个并发下载的大文件互不抢占通知窗口。 */
export const createAssetNotifyGate = (intervalMs = 100) => {
  const lastAtByName = new Map<string, number>();

  return (name: string, now: number, done: boolean): boolean => {
    if (done) {
      lastAtByName.set(name, now);
      return true;
    }
    const previous = lastAtByName.get(name);
    if (previous !== undefined && now - previous < intervalMs) {
      return false;
    }
    lastAtByName.set(name, now);
    return true;
  };
};

export type BroadcastClient = {
  postMessage: (message: unknown) => void;
};

export type BroadcastClientsApi = {
  matchAll: (options: {
    type: 'window';
    includeUncontrolled: boolean;
  }) => Promise<readonly BroadcastClient[]>;
};

/**
 * 向所有受控/未受控窗口广播消息。
 * 个别窗口在关闭或脱离时 postMessage 可能抛错；逐个捕获以免中断其余窗口或产生未处理拒绝。
 */
export const broadcastToClients = async (
  clientsApi: BroadcastClientsApi,
  payload: unknown,
): Promise<void> => {
  let clients: readonly BroadcastClient[];
  try {
    clients = await clientsApi.matchAll({ type: 'window', includeUncontrolled: true });
  } catch {
    return;
  }
  for (const client of clients) {
    try {
      client.postMessage(payload);
    } catch {
      // 忽略正在关闭或已脱离的客户端
    }
  }
};
