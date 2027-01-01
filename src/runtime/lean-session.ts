import type { MessageConnection, MessageReader, MessageWriter } from 'vscode-jsonrpc/browser';

export type LeanSessionServer = {
  readonly transport: {
    readonly reader: MessageReader;
    readonly writer: MessageWriter;
  };
  dispose(): void;
};
export type LeanSessionState = 'idle' | 'starting' | 'ready' | 'error';

/** 与 Monaco / vscode-jsonrpc 兼容的最小取消令牌形状。 */
export type LspCancellationToken = {
  readonly isCancellationRequested: boolean;
  readonly onCancellationRequested: (listener: () => void) => { dispose(): void };
};

export type LspDiagnostic = {
  range: {
    start: { line: number; character: number };
    end: { line: number; character: number };
  };
  severity?: number;
  message: string;
  source?: string;
};

export type FileProgressLineRange = {
  readonly startLine: number;
  readonly endLine: number;
};

export type FileProgressNotification = {
  uri: string;
  processingCount: number;
  readonly lineRange?: FileProgressLineRange;
};

const UNKNOWN_IMPORT_PATTERN = /unknown module(?: prefix)? '([^']+)'/i;

/**
 * Lean 对无法解析的 import 有时只在文件头 0:0 报错，也可能把错误指到上一个
 * import 行。这里把 “unknown module 'X'” 锚定到真正声明 X 的 import 行；
 * 已经指向该行的诊断保持服务端原样。
 */
export const anchorImportDiagnostic = (diagnostic: LspDiagnostic, code: string): LspDiagnostic => {
  const match = UNKNOWN_IMPORT_PATTERN.exec(diagnostic.message);
  if (!match) return diagnostic;

  const moduleName = match[1];
  if (!moduleName) return diagnostic;
  const escaped = moduleName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const importPattern = new RegExp(`^\\s*(?:(?:public|private|meta)\\s+)*import\\s+${escaped}\\b`);
  const lines = code.split(/\r?\n/);
  const lineIndex = lines.findIndex((line) => importPattern.test(line));
  const line = lines[lineIndex];
  if (lineIndex < 0 || line === undefined) return diagnostic;
  if (diagnostic.range.start.line === lineIndex) return diagnostic;
  const character = line.indexOf(moduleName);
  if (character < 0) return diagnostic;
  return {
    ...diagnostic,
    range: {
      start: { line: lineIndex, character },
      end: { line: lineIndex, character: character + moduleName.length },
    },
  };
};

export const anchorImportDiagnostics = (
  diagnostics: readonly LspDiagnostic[],
  code: string,
): LspDiagnostic[] => diagnostics.map((diagnostic) => anchorImportDiagnostic(diagnostic, code));

export type LeanSessionOptions = {
  createServer: () => Promise<LeanSessionServer>;
  createConnection: (server: LeanSessionServer) => MessageConnection;
  uri?: string;
  languageId?: string;
  onDiagnostics?: (params: { uri: string; diagnostics: LspDiagnostic[] }) => void;
  onFileProgress?: (params: FileProgressNotification) => void;
  onLog?: (message: string) => void;
  onStateChange?: (state: LeanSessionState) => void;
  readyTimeoutMs?: number;
  diagnosticTimeoutMs?: number;
  reopenDelayMs?: number;
  /**
   * documentSymbol 返回后再等多久没有新诊断才结算（毫秒）。默认 0 表示立刻结算。
   * Lean 的 #check 信息可能比 documentSymbol 晚几十毫秒到达，留一个小窗口避免丢输出。
   */
  diagnosticSettleMs?: number;
};

type ActiveRun = {
  resolve: (diagnostics: LspDiagnostic[]) => void;
  timer: number | undefined;
  /** 静默等待定时器，结算时清理。 */
  quietTimer: number | undefined;
  /** didClose -> didOpen 延迟重开定时器，结算或释放资源时清理。 */
  reopenTimer: number | undefined;
  /** 最近一次收到该文档诊断的时间，用于判断静默。 */
  lastPublishAt: number;
  opened: boolean;
  diagnostics: LspDiagnostic[];
  /** 本次 run 对应的文档版本，用于过滤旧版本迟到的诊断。 */
  version: number;
  code: string;
  imports: string;
};

type PublishDiagnostics = {
  uri: string;
  version?: number;
  diagnostics: LspDiagnostic[];
};

type RawFileProgressItem = {
  range?: {
    start?: { line?: number };
    end?: { line?: number };
  };
};

type RawFileProgress = {
  textDocument?: {
    uri?: string;
    version?: number;
  };
  processing?: RawFileProgressItem[];
};

const extractFileProgressLineRange = (
  processing: readonly RawFileProgressItem[] | undefined,
): FileProgressLineRange | undefined => {
  const isArr: (value: unknown) => boolean = Array.isArray;
  if (!processing || !isArr(processing) || processing.length === 0) {
    return undefined;
  }
  let minLine = Number.POSITIVE_INFINITY;
  let maxLine = -1;
  for (const item of processing) {
    const start = item?.range?.start?.line;
    const end = item?.range?.end?.line;
    if (typeof start === 'number' && Number.isFinite(start) && start >= 0) {
      if (start < minLine) minLine = start;
      if (start > maxLine) maxLine = start;
    }
    if (typeof end === 'number' && Number.isFinite(end) && end >= 0) {
      if (end < minLine) minLine = end;
      if (end > maxLine) maxLine = end;
    }
  }
  if (!Number.isFinite(minLine) || maxLine < 0) return undefined;
  return { startLine: Math.floor(minLine) + 1, endLine: Math.floor(maxLine) + 1 };
};

/** 提取 import 行做比较：只有 import 变化才需要让 Lean 重建文档进程。 */
export const extractImportLines = (code: string): string =>
  code
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^(?:(?:public|private|meta)\s+)*import\s+/.test(line))
    .join('\n');

const importLines = extractImportLines;

type ReadyWaiter = {
  resolve: (ready: boolean) => void;
  timer: number;
};

/**
 * Lean Worker 与 JSON-RPC 的所有权边界。Monaco 只通过这里访问语言服务器，
 * 因而启动竞态、文档版本和 run 的诊断等待可以不依赖 DOM 单独测试。
 */
export class LeanSession {
  private connection: MessageConnection | null = null;
  private server: LeanSessionServer | null = null;
  private startPromise: Promise<void> | null = null;
  private stateValue: LeanSessionState = 'idle';
  private version = 1;
  private generation = 0;
  private activeRun: ActiveRun | null = null;
  private fileProcessingCount = 0;
  private runTail: Promise<void> = Promise.resolve();
  /** 正在等待 didClose -> didOpen 重开窗口；期间编辑先缓存，待 didOpen 一并写入。 */
  private reopening = false;
  private reopeningRun: ActiveRun | null = null;
  private pendingReopenCode: string | null = null;
  private documentClosed = false;
  /** 上一次成功 run 的代码、import 集合与诊断，用于同文复用。 */
  private lastRunCode: string | null = null;
  private lastRunDiagnostics: LspDiagnostic[] | null = null;
  private lastRunImports = '';
  private lastNudgedImports = '';
  private readonly readyWaiters = new Set<ReadyWaiter>();
  private readonly uri: string;
  private readonly languageId: string;
  private readonly readyTimeoutMs: number;
  private readonly diagnosticTimeoutMs: number;
  private readonly reopenDelayMs: number;
  private readonly diagnosticSettleMs: number;
  private readonly options: LeanSessionOptions;

  constructor(options: LeanSessionOptions) {
    this.options = options;
    this.uri = options.uri ?? 'file:///workspace/Main.lean';
    this.languageId = options.languageId ?? 'lean4';
    this.readyTimeoutMs = options.readyTimeoutMs ?? 180_000;
    this.diagnosticTimeoutMs = options.diagnosticTimeoutMs ?? 25_000;
    this.reopenDelayMs = options.reopenDelayMs ?? 300;
    this.diagnosticSettleMs = options.diagnosticSettleMs ?? 0;
  }

  get state(): LeanSessionState {
    return this.stateValue;
  }

  get isReady(): boolean {
    return this.stateValue === 'ready' && this.connection !== null;
  }

  async start(code: string): Promise<void> {
    if (this.isReady) return;
    if (this.startPromise) return this.startPromise;

    const generation = this.generation;
    const starting = this.initialize(code, generation);
    this.startPromise = starting;
    try {
      await starting;
    } finally {
      if (this.startPromise === starting) this.startPromise = null;
    }
  }

  stop(): void {
    this.generation += 1;
    this.startPromise = null;
    this.fileProcessingCount = 0;
    this.releaseResources();
    this.settleRun([], undefined, false);
    this.lastRunCode = null;
    this.lastRunDiagnostics = null;
    this.lastRunImports = '';
    this.lastNudgedImports = '';
    this.setState('idle');
  }

  async request<T>(
    method: string,
    params: unknown,
    token?: LspCancellationToken,
  ): Promise<T | null> {
    if (!this.isReady || !this.connection) return null;
    if (token?.isCancellationRequested) return null;
    if (!token) return this.connection.sendRequest<T>(method, params);
    return this.connection.sendRequest<T>(method, params, token as never);
  }

  /**
   * 等待会话可用：启动中则等到握手结束，未启动或已失败立即返回 false。
   * 补全/悬停可能在运行时就绪后、LSP 初始化完成前被触发，需要这个窗口。
   */
  whenReady(): Promise<boolean> {
    if (this.isReady) return Promise.resolve(true);
    if (this.stateValue !== 'starting') return Promise.resolve(false);
    return this.waitForReady();
  }

  change(code: string): void {
    if (!this.isReady || !this.connection) return;
    this.lastRunCode = null;
    this.lastRunDiagnostics = null;
    this.version += 1;
    if (this.reopening) {
      // 重开窗口内文档已 didClose，didChange 会被 Lean 丢弃；缓存最新文本，等 didOpen 一并发送。
      this.pendingReopenCode = code;
      const active = this.reopeningRun;
      if (active) {
        active.code = code;
        active.imports = importLines(code);
      }
      return;
    }
    const connection = this.connection;
    const generation = this.generation;
    const sendResult = connection.sendNotification('textDocument/didChange', {
      textDocument: { uri: this.uri, version: this.version },
      contentChanges: [{ text: code }],
    }) as PromiseLike<void> | undefined;
    if (sendResult && typeof sendResult.then === 'function') {
      void Promise.resolve(sendResult).catch(() => {
        if (generation !== this.generation || this.connection !== connection) return;
        this.fileProcessingCount = 0;
        this.releaseResources();
        this.settleRun([], undefined, false);
        this.setState('error');
      });
    }
    // 只输入一行 import 时 Lean 可能先发布空诊断，等下一个命令才解析模块依赖。
    // import 集合变化时补一次 documentSymbol 屏障，让 .olean 缺失错误立即出现。
    const imports = importLines(code);
    if (imports !== this.lastNudgedImports) {
      this.lastNudgedImports = imports;
      this.nudgeDocumentSymbol();
    }
  }

  /** 触发一次文档处理屏障；结果不参与 UI，只用于推动 Lean 尽早发布诊断。 */
  private nudgeDocumentSymbol(): void {
    const connection = this.connection;
    if (!connection) return;
    void connection
      .sendRequest('textDocument/documentSymbol', { textDocument: { uri: this.uri } })
      .catch(() => undefined);
  }

  /**
   * 串行排队避免并发 run 抢走彼此的诊断。同一 import 集合下复用文档进程，
   * 只发 didChange 并重新等诊断；import 变化才 didClose/didOpen 让 Lean 重建进程。
   */
  run(code: string, syncEditor: () => void): Promise<LspDiagnostic[]> {
    const generation = this.generation;
    const result = this.runTail.then(() =>
      generation === this.generation ? this.runWhenReady(code, syncEditor, generation) : [],
    );
    this.runTail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private async initialize(code: string, generation: number): Promise<void> {
    this.setState('starting');
    try {
      const server = await this.options.createServer();
      if (generation !== this.generation) {
        server.dispose();
        throw new Error('Lean session stopped');
      }
      this.server = server;
      const connection = this.options.createConnection(server);
      this.connection = connection;

      connection.onNotification('textDocument/publishDiagnostics', (params: PublishDiagnostics) => {
        // Lean 会带上文档版本；run 期间只接受本次版本，避免旧版本的迟到诊断污染结果。
        const run = this.activeRun;
        const sameDocument = params.uri.toLowerCase() === this.uri.toLowerCase();
        const versionMatchesRun =
          typeof params.version !== 'number' || !run || params.version === run.version;
        const current = sameDocument && run?.opened && versionMatchesRun;
        if (current && run) {
          run.diagnostics = params.diagnostics;
          run.lastPublishAt = Date.now();
        }
        // 非 run 期间的诊断也要按当前版本过滤，否则重启/改行后旧版本的位置会
        // 标到新文档上（例如错误 import 被指到上一行）。
        const latest =
          sameDocument && (typeof params.version !== 'number' || params.version === this.version);
        if (latest) this.options.onDiagnostics?.(params);
      });
      connection.onNotification('$/lean/fileProgress', (params: RawFileProgress) => {
        const uri = params?.textDocument?.uri;
        if (!uri || uri.toLowerCase() !== this.uri.toLowerCase()) return;
        const version = params?.textDocument?.version;
        if (typeof version === 'number' && version !== this.version) return;
        const processingCount = Array.isArray(params.processing) ? params.processing.length : 0;
        const lineRange = extractFileProgressLineRange(params.processing);
        this.fileProcessingCount = processingCount;
        this.options.onFileProgress?.({
          uri,
          processingCount,
          ...(lineRange ? { lineRange } : {}),
        });
      });
      connection.onNotification('window/logMessage', (params: { message: string }) =>
        this.options.onLog?.(`server: ${params.message}`),
      );
      connection.onRequest('window/workDoneProgress/create', () => null);
      connection.onRequest('client/registerCapability', () => null);
      connection.onRequest('workspace/configuration', (params: { items: unknown[] }) =>
        (params.items ?? []).map(() => null),
      );
      connection.onRequest('workspace/workspaceFolders', () => [
        { uri: 'file:///workspace', name: 'workspace' },
      ]);
      const handleTransportClose = () => {
        if (generation !== this.generation || this.connection !== connection) return;
        if (this.stateValue !== 'ready') return;
        this.fileProcessingCount = 0;
        this.releaseResources();
        this.settleRun([], undefined, false);
        this.setState('error');
      };
      if (typeof connection.onClose === 'function') {
        connection.onClose(handleTransportClose);
      } else if (typeof server.transport?.reader?.onClose === 'function') {
        server.transport.reader.onClose(handleTransportClose);
      }
      connection.listen();

      await connection.sendRequest('initialize', {
        processId: null,
        clientInfo: { name: 'lean-init-ide', version: '0.1.0' },
        rootUri: 'file:///workspace',
        rootPath: '/workspace',
        workspaceFolders: [{ uri: 'file:///workspace', name: 'workspace' }],
        capabilities: {
          workspace: { workspaceFolders: true },
          textDocument: {
            synchronization: { dynamicRegistration: false, didSave: false },
            hover: { contentFormat: ['markdown', 'plaintext'] },
            completion: { completionItem: { snippetSupport: true } },
            definition: {},
            publishDiagnostics: { relatedInformation: true },
          },
        },
      });
      if (generation !== this.generation || this.connection !== connection) {
        throw new Error('Lean session stopped');
      }
      void connection.sendNotification('initialized', {});
      // didOpen 先于 ready 发出：isReady 为真时文档一定已经打开，补全不会打到空文档。
      void connection.sendNotification('textDocument/didOpen', {
        textDocument: {
          uri: this.uri,
          languageId: this.languageId,
          version: this.version,
          text: code,
        },
      });
      this.documentClosed = false;
      this.lastRunCode = null;
      this.lastRunDiagnostics = null;
      this.lastRunImports = importLines(code);
      this.lastNudgedImports = this.lastRunImports;
      this.setState('ready');
      // 首屏代码可能只有一行 import；主动触发一次处理屏障，避免诊断要等用户再敲一行才出现。
      if (this.lastRunImports) this.nudgeDocumentSymbol();
    } catch (error) {
      if (generation === this.generation) {
        this.releaseResources();
        this.setState('error');
      }
      throw error;
    }
  }

  private async runWhenReady(
    code: string,
    syncEditor: () => void,
    generation: number,
  ): Promise<LspDiagnostic[]> {
    const ready = await this.waitForReady();
    if (!ready || generation !== this.generation || !this.connection) return [];

    // 同一份代码直接复用上次诊断：课程里重复点“运行”不应再走一次 Lean。
    if (code === this.lastRunCode && this.lastRunDiagnostics) {
      this.options.onLog?.('[run] reused cached diagnostics');
      syncEditor();
      return this.lastRunDiagnostics;
    }

    const imports = importLines(code);
    const reopen = this.documentClosed || imports !== this.lastRunImports;
    this.options.onLog?.(
      `[run] start (length ${code.length}, ${reopen ? 'reopen document' : 'reuse session'})`,
    );

    return new Promise<LspDiagnostic[]>((resolve) => {
      const active: ActiveRun = {
        resolve,
        timer: undefined,
        quietTimer: undefined,
        reopenTimer: undefined,
        lastPublishAt: Date.now(),
        opened: false,
        diagnostics: [],
        version: this.version + 1,
        code,
        imports,
      };
      this.activeRun = active;
      active.timer = window.setTimeout(
        () => this.settleRun([], active, false),
        this.diagnosticTimeoutMs,
      );

      const connection = this.connection!;
      // Lean 会渐进发布诊断；documentSymbol 作为处理屏障，随后再留一个静默窗口，
      // 避免 #check 这类比屏障晚几十毫秒到达的信息被丢掉。
      const barrier = () => {
        void connection
          .sendRequest('textDocument/documentSymbol', { textDocument: { uri: this.uri } })
          .then(
            () => this.settleAfterQuiet(active),
            (error: unknown) => {
              this.options.onLog?.(
                `[run] documentSymbol failed: ${error instanceof Error ? error.message : String(error)}`,
              );
              // 屏障失败时诊断可能不完整，不写入同文复用缓存。
              this.settleRun(active.diagnostics, active, false);
            },
          );
      };

      if (!reopen) {
        // 复用同一个 Lean 文档进程：只发 didChange，省掉 277MB Init 的重新拷贝与进程启动。
        this.version += 1;
        active.version = this.version;
        active.opened = true;
        void connection.sendNotification('textDocument/didChange', {
          textDocument: { uri: this.uri, version: this.version },
          contentChanges: [{ text: code }],
        });
        syncEditor();
        barrier();
        return;
      }

      const finishReopen = () => {
        const reopenCode = this.pendingReopenCode ?? code;
        this.reopening = false;
        this.reopeningRun = null;
        this.pendingReopenCode = null;
        this.version += 1;
        active.version = this.version;
        active.opened = true;
        const reopenedImports = importLines(reopenCode);
        this.lastRunImports = reopenedImports;
        this.lastNudgedImports = reopenedImports;
        void this.connection?.sendNotification('textDocument/didOpen', {
          textDocument: {
            uri: this.uri,
            languageId: this.languageId,
            version: this.version,
            text: reopenCode,
          },
        });
        this.documentClosed = false;
        syncEditor();
        barrier();
      };

      if (this.documentClosed) {
        finishReopen();
        return;
      }

      this.reopening = true;
      this.reopeningRun = active;
      this.pendingReopenCode = null;
      void connection.sendNotification('textDocument/didClose', {
        textDocument: { uri: this.uri },
      });
      this.documentClosed = true;
      active.reopenTimer = window.setTimeout(() => {
        active.reopenTimer = undefined;
        if (this.reopeningRun !== active) return;
        if (
          this.activeRun !== active ||
          generation !== this.generation ||
          !this.isReady ||
          !this.connection
        ) {
          this.reopening = false;
          this.reopeningRun = null;
          this.pendingReopenCode = null;
          return;
        }
        finishReopen();
      }, this.reopenDelayMs);
    });
  }

  /**
   * documentSymbol 之后再等一小段静默时间：Lean 的 #check 信息可能晚于屏障到达。
   * 期间只要有新诊断就重新计时，最长不超过 1 秒，避免慢机器上无限等待。
   */
  private settleAfterQuiet(active: ActiveRun): void {
    const quietMs = this.diagnosticSettleMs;
    if (quietMs <= 0) {
      this.settleRun(active.diagnostics, active);
      return;
    }

    active.lastPublishAt = Date.now();
    let idleDeadline: number | null = null;
    const tick = () => {
      if (this.activeRun !== active) return;
      const now = Date.now();
      // Lean 仍通过 $/lean/fileProgress 声明正在处理当前文档时，禁止提前用空诊断结案
      //（外层 active.timer 的 diagnosticTimeoutMs 兜底防永久挂起）。
      if (this.fileProcessingCount > 0) {
        active.lastPublishAt = now;
        idleDeadline = null;
        active.quietTimer = window.setTimeout(tick, 50);
        return;
      }
      if (idleDeadline === null) {
        idleDeadline = now + Math.max(quietMs * 4, 1000);
      }
      if (now - active.lastPublishAt >= quietMs || now >= idleDeadline) {
        this.settleRun(active.diagnostics, active);
        return;
      }
      active.quietTimer = window.setTimeout(tick, 50);
    };
    tick();
  }

  private waitForReady(): Promise<boolean> {
    if (this.isReady) return Promise.resolve(true);
    if (this.stateValue === 'error') return Promise.resolve(false);

    return new Promise<boolean>((resolve) => {
      const waiter: ReadyWaiter = {
        resolve,
        timer: window.setTimeout(() => {
          this.readyWaiters.delete(waiter);
          resolve(false);
        }, this.readyTimeoutMs),
      };
      this.readyWaiters.add(waiter);
    });
  }

  private settleRun(diagnostics: LspDiagnostic[], expected?: ActiveRun, cache = true): void {
    const active = this.activeRun;
    if (!active || (expected && active !== expected)) return;
    this.activeRun = null;
    if (this.reopeningRun === active) {
      this.reopening = false;
      this.reopeningRun = null;
      this.pendingReopenCode = null;
    }
    if (active.timer !== undefined) window.clearTimeout(active.timer);
    if (active.quietTimer !== undefined) window.clearTimeout(active.quietTimer);
    if (active.reopenTimer !== undefined) window.clearTimeout(active.reopenTimer);
    if (cache && this.stateValue === 'ready' && active.version === this.version) {
      this.lastRunCode = active.code;
      this.lastRunDiagnostics = diagnostics;
      this.lastRunImports = active.imports;
      this.lastNudgedImports = active.imports;
    }
    active.resolve(diagnostics);
  }

  private setState(state: LeanSessionState): void {
    this.stateValue = state;
    this.options.onStateChange?.(state);
    if (state === 'starting') return;

    for (const waiter of this.readyWaiters) {
      window.clearTimeout(waiter.timer);
      waiter.resolve(state === 'ready');
    }
    this.readyWaiters.clear();
  }

  private releaseResources(): void {
    if (this.reopeningRun?.reopenTimer !== undefined) {
      window.clearTimeout(this.reopeningRun.reopenTimer);
      this.reopeningRun.reopenTimer = undefined;
    }
    this.reopening = false;
    this.reopeningRun = null;
    this.pendingReopenCode = null;
    this.documentClosed = false;
    const connection = this.connection;
    const server = this.server;
    this.connection = null;
    this.server = null;
    connection?.dispose();
    server?.dispose();
  }
}
