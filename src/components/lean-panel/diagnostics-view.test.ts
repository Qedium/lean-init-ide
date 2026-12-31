import { afterEach, describe, expect, it, vi } from 'vitest';
import { zh } from '../../i18n/zh';
import { readCompleted } from '../../site/progress';
import {
  createDiagnosticsView,
  PROCESSING_FALLBACK_MS,
  PROGRESS_HEARTBEAT_MS,
  RUN_BARRIER_TIMEOUT_MS,
} from './diagnostics-view';

const URI = 'file:///workspace/Main.lean';

const buildHost = () => {
  const host = document.createElement('div');
  host.innerHTML = `
    <ul data-role="diagnostics"></ul>
    <span data-role="count">0</span>
    <div data-role="run-ok" hidden>
      <div data-role="run-ok-title"></div>
      <div data-role="run-ok-detail"></div>
    </div>
    <div data-role="load-failure" hidden>
      <div data-role="load-failure-title"></div>
      <div data-role="load-failure-detail"></div>
      <div data-role="load-failure-error"></div>
      <div data-role="load-failure-actions">
        <button data-role="retry-load"></button>
        <button data-role="reload-page" hidden></button>
        <button data-role="load-failure-clear-cache"></button>
        <button data-role="load-failure-export-diagnostics"></button>
      </div>
    </div>
    <span data-role="passed" hidden></span>
  `;
  return host;
};

describe('createDiagnosticsView', () => {
  const t = zh.playground;

  afterEach(() => {
    vi.useRealTimers();
  });

  it('渲染诊断列表、触发缺库一键修复与 onDiagnostics，并通过 documentSymbol 屏障显示通过提示', async () => {
    vi.useFakeTimers();
    const host = buildHost();
    let code = 'import Std\ntheorem t : True := trivial\n';
    const onDiagnostics = vi.fn();
    const onQuickFixLibrary = vi.fn();
    const revealLocation = vi.fn();
    const setMarkers = vi.fn();

    const view = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: 'theorem t : True := sorry',
      t,
      getCode: () => code,
      setModelMarkers: setMarkers,
      revealLocation,
      isSessionReady: () => true,
      requestDocumentSymbol: async () => [{ name: 't' }],
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 10,
      getLastEditAt: () => 20,
      log: () => {},
      setStatus: () => {},
      onProcessingChange: () => {},
      onRunPassed: () => {},
      onQuickFixLibrary,
      getLastAssetFallback: () => null,
      onDiagnostics,
      trackEvent: vi.fn(),
      perfNow: () => 50,
    });

    // 先触发一次缺库报错与一键修复。
    view.renderDiagnostics({
      uri: URI,
      diagnostics: [
        {
          severity: 1,
          message: "unknown module prefix 'Std'",
          range: { start: { line: 4, character: 0 }, end: { line: 4, character: 3 } },
        },
      ],
    });
    expect(setMarkers).toHaveBeenCalledTimes(1);
    expect(onDiagnostics).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[data-role="count"]')!.textContent).toBe('1');

    host.querySelector<HTMLButtonElement>('[data-role="diagnostics"] button')!.click();
    expect(revealLocation).toHaveBeenCalledWith(1, 8);

    const fixBtn = host.querySelector<HTMLButtonElement>('[data-role="library-quick-fix"]')!;
    fixBtn.click();
    expect(onQuickFixLibrary).toHaveBeenCalledWith('std');
    expect(fixBtn.disabled).toBe(true);

    // 命中常见新手错误时，在原生英文报错上方渲染中文新手提示层。
    code = 'example : 2 ∣ 6 := by\n  exact (3, rfl)';
    view.renderDiagnostics({
      uri: URI,
      diagnostics: [
        {
          severity: 1,
          message: 'unsolved goals\n⊢ ∃ k, 6 = 2 * k',
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } },
        },
      ],
    });
    expect(host.querySelector('[data-role="diagnostic-hint"]')?.textContent).toContain('尖括号');

    // 零诊断但尚未拿到 Oracle 裁决（lastOracleVerdict === null）：必须 fail-closed，不点亮通关徽章。
    code = 'theorem t : True := trivial';
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    expect(host.querySelector<HTMLElement>('[data-role="passed"]')!.hidden).toBe(true);
    expect(onDiagnostics).toHaveBeenLastCalledWith([], null, { isProcessing: false });

    // 拿到内核认证通过的 Oracle 裁决后，再点亮通关徽章并透传裁决。
    const okVerdict = {
      ok: true,
      provider: 'lean-kernel-lsp' as const,
      reason: 'verified' as const,
      targets: ['t'],
      axiomReports: [],
      disallowedAxioms: [],
      userDiagnostics: [],
      oracleDiagnostics: [],
    };
    view.setOracleVerdict(okVerdict);
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    expect(host.querySelector<HTMLElement>('[data-role="passed"]')!.hidden).toBe(false);
    expect(onDiagnostics).toHaveBeenLastCalledWith([], okVerdict, { isProcessing: false });
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(150);
    expect(host.querySelector<HTMLElement>('[data-role="run-ok"]')!.hidden).toBe(false);

    // 代码重新变成 sorry 时立即收起通关徽章与通过提示。
    code = 'theorem t : True := sorry';
    view.onContentChanged(code);
    expect(host.querySelector<HTMLElement>('[data-role="passed"]')!.hidden).toBe(true);
    expect(host.querySelector<HTMLElement>('[data-role="run-ok"]')!.hidden).toBe(true);

    view.dispose();
  });

  it('处理 fileProgress 兜底定时器、屏障超时回退、loadFailure 分支与崩溃诊断保留/清空', async () => {
    vi.useFakeTimers();
    const host = buildHost();
    const statuses: Array<{ text: string; kind: string }> = [];
    const processingChanges: boolean[] = [];

    const view = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: async () => null,
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: (text, kind) => statuses.push({ text, kind }),
      onProcessingChange: (active) => processingChanges.push(active),
      onRunPassed: () => {},
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => ({ name: 'init-00.pack', message: 'timeout' }),
    });

    view.handleFileProgress({ uri: URI, processingCount: 1 });
    expect(view.isFileProcessing()).toBe(true);
    expect(processingChanges).toEqual([true]);

    // 在处理期间收到空诊断时保持 loading 检查中，2 秒甚至 10 秒都不会提前假就绪；
    // 直到 PROCESSING_FALLBACK_MS 后触发兜底并经屏障返回 null 进入 loading 态 unconfirmed。
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    expect(statuses.at(-1)).toEqual({ text: t.statusChecking, kind: 'loading' });
    expect(host.querySelector('[data-role="diagnostics"]')!.textContent).toBe(t.statusChecking);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(view.isFileProcessing()).toBe(true);
    expect(statuses.at(-1)).toEqual({
      text: t.logProgressHeartbeat(null, 10, null),
      kind: 'loading',
    });
    await vi.advanceTimersByTimeAsync(PROCESSING_FALLBACK_MS - 10_000);
    expect(view.isFileProcessing()).toBe(false);
    await vi.advanceTimersByTimeAsync(150);
    await Promise.resolve();
    expect(statuses.at(-1)).toEqual({ text: t.statusRunUnconfirmed, kind: 'loading' });
    expect(PROCESSING_FALLBACK_MS).toBeGreaterThanOrEqual(120_000);
    expect(RUN_BARRIER_TIMEOUT_MS).toBeGreaterThanOrEqual(30_000);

    // showLoadFailure 区分兼容模式、发版旧分片失效、资产错误（带回退标签）与通用启动错误。
    view.showLoadFailure('no sab', true);
    expect(host.querySelector<HTMLElement>('[data-role="load-failure-title"]')!.textContent).toBe(
      t.compatibilityTitle,
    );
    expect(host.querySelector<HTMLElement>('[data-role="load-failure-actions"]')!.hidden).toBe(
      false,
    );
    expect(
      host.querySelector<HTMLButtonElement>('[data-role="load-failure-export-diagnostics"]')!
        .hidden,
    ).toBe(false);
    expect(host.querySelector<HTMLButtonElement>('[data-role="retry-load"]')!.hidden).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('[data-role="reload-page"]')!.hidden).toBe(true);
    expect(
      host.querySelector<HTMLButtonElement>('[data-role="load-failure-clear-cache"]')!.hidden,
    ).toBe(true);
    view.showLoadFailure(
      'TypeError: Failed to fetch dynamically imported module: https://site/assets/lean.js',
      false,
    );
    expect(host.querySelector<HTMLElement>('[data-role="load-failure-title"]')!.textContent).toBe(
      t.staleChunkTitle,
    );
    expect(host.querySelector<HTMLElement>('[data-role="load-failure-detail"]')!.textContent).toBe(
      t.staleChunkDetail,
    );
    expect(
      host.querySelector<HTMLElement>('[data-role="load-failure-detail"]')!.textContent,
    ).not.toContain('VPN');
    expect(host.querySelector<HTMLButtonElement>('[data-role="reload-page"]')!.hidden).toBe(false);
    expect(host.querySelector<HTMLButtonElement>('[data-role="retry-load"]')!.hidden).toBe(true);
    expect(
      host.querySelector<HTMLButtonElement>('[data-role="load-failure-clear-cache"]')!.hidden,
    ).toBe(false);
    expect(
      host.querySelector<HTMLButtonElement>('[data-role="load-failure-export-diagnostics"]')!
        .hidden,
    ).toBe(false);

    view.showLoadFailure('fetch HTTP 503', false);
    expect(host.querySelector<HTMLElement>('[data-role="load-failure-title"]')!.textContent).toBe(
      t.loadFailureTitle,
    );
    expect(host.querySelector<HTMLButtonElement>('[data-role="reload-page"]')!.hidden).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('[data-role="retry-load"]')!.hidden).toBe(false);
    expect(
      host.querySelector<HTMLButtonElement>('[data-role="load-failure-clear-cache"]')!.hidden,
    ).toBe(false);
    expect(
      host.querySelector<HTMLButtonElement>('[data-role="load-failure-export-diagnostics"]')!
        .hidden,
    ).toBe(false);
    expect(
      host.querySelector<HTMLElement>('[data-role="load-failure-error"]')!.textContent,
    ).toContain('init-00.pack');

    // 无错误诊断时崩溃清空列表，有错误时保留诊断。
    view.handleCrashDiagnostics();
    expect(host.querySelector('[data-role="diagnostics"]')!.textContent).toContain(
      t.crashDiagnostics,
    );
    view.renderDiagnostics({
      uri: URI,
      diagnostics: [
        {
          severity: 1,
          message: 'err',
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
        },
      ],
    });
    view.handleCrashDiagnostics();
    expect(host.querySelector('[data-role="count"]')!.textContent).toBe('1');
    view.dispose();
  });

  it('遇到 unknown module prefix Mathlib 时渲染按需启用 Mathlib 一键修复按钮', () => {
    const host = buildHost();
    const onQuickFixLibrary = vi.fn();
    const view = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: 'import Mathlib.Data.Set.Defs',
      t,
      getCode: () => 'import Mathlib.Data.Set.Defs',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: async () => [],
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 10,
      getLastEditAt: () => 20,
      log: () => {},
      setStatus: () => {},
      onProcessingChange: () => {},
      onRunPassed: () => {},
      onQuickFixLibrary,
      getLastAssetFallback: () => null,
    });

    view.renderDiagnostics({
      uri: URI,
      diagnostics: [
        {
          severity: 1,
          message: "unknown module prefix 'Mathlib'",
          range: { start: { line: 0, character: 7 }, end: { line: 0, character: 14 } },
        },
      ],
    });
    const fixBtn = host.querySelector<HTMLButtonElement>('[data-role="library-quick-fix"]')!;
    expect(fixBtn.textContent).toBe(t.mathlibQuickFix);
    fixBtn.click();
    expect(onQuickFixLibrary).toHaveBeenCalledWith('mathlib');
    view.dispose();
  });

  it('markChecking 立即切到正在检查态并挂上超时兜底，收到诊断后恢复就绪', async () => {
    vi.useFakeTimers();
    const host = buildHost();
    const statuses: Array<{ text: string; kind: string }> = [];
    const processingChanges: boolean[] = [];

    const view = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: async () => null,
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: (text, kind) => statuses.push({ text, kind }),
      onProcessingChange: (active) => processingChanges.push(active),
      onRunPassed: () => {},
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });

    // 先进入绿色就绪态。
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    expect(statuses.at(-1)?.kind).toBe('ready');

    // 编辑发出后立即调用 markChecking：状态胶囊切为 loading「正在检查文件…」，消除假绿就绪。
    view.markChecking();
    expect(view.isFileProcessing()).toBe(true);
    expect(processingChanges.at(-1)).toBe(true);
    expect(statuses.at(-1)).toEqual({ text: t.statusChecking, kind: 'loading' });

    // 若后端无 fileProgress 直接返回诊断，立即结束检查态回到 ready。
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    expect(view.isFileProcessing()).toBe(false);
    expect(processingChanges.at(-1)).toBe(false);
    expect(statuses.at(-1)?.kind).toBe('ready');

    // 若后端彻底卡住（无 fileProgress 也无诊断），到达 PROCESSING_FALLBACK_MS 后触发兜底并转入未确认态。
    view.markChecking();
    expect(statuses.at(-1)).toEqual({ text: t.statusChecking, kind: 'loading' });
    await vi.advanceTimersByTimeAsync(PROCESSING_FALLBACK_MS);
    expect(view.isFileProcessing()).toBe(false);
    await vi.advanceTimersByTimeAsync(150);
    await Promise.resolve();
    expect(statuses.at(-1)).toEqual({ text: t.statusRunUnconfirmed, kind: 'loading' });
    view.dispose();
  });

  it('缺少可选节点时安全降级，并覆盖 URI 过滤、警告/信息诊断与 Bash 库一键修复', () => {
    const host = document.createElement('div');
    host.innerHTML = `<ul data-role="diagnostics"></ul><span data-role="count"></span>`;
    const onQuickFixLibrary = vi.fn();
    const view = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'compact',
      starterCode: 'theorem t : True := sorry',
      t,
      getCode: () => 'theorem t : True := sorry',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: async () => null,
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      lessonSlug: 'demo-lesson',
      log: () => {},
      setStatus: () => {},
      onProcessingChange: () => {},
      onRunPassed: () => {},
      onQuickFixLibrary,
      getLastAssetFallback: () => null,
      trackEvent: undefined,
      perfNow: undefined,
    });

    // 不匹配 URI 与大小写不同 URI 的处理
    view.renderDiagnostics({ uri: 'file:///other.lean', diagnostics: [] });
    view.handleFileProgress({ uri: 'file:///other.lean', processingCount: 1 });
    expect(view.isFileProcessing()).toBe(false);
    view.handleFileProgress({ uri: URI.toLowerCase(), processingCount: 0 });

    view.renderDiagnostics({
      uri: URI,
      diagnostics: [
        {
          severity: 2,
          message: 'warning message',
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
        },
        {
          severity: 3,
          message: 'info message',
          range: { start: { line: 1, character: 0 }, end: { line: 1, character: 1 } },
        },
        {
          severity: undefined,
          message: "unknown module prefix 'Std'",
          range: { start: { line: 2, character: 0 }, end: { line: 2, character: 1 } },
        },
      ],
    });
    expect(host.querySelector('[data-role="count"]')!.textContent).toBe('3');
    const fixBtn = host.querySelector<HTMLButtonElement>('[data-role="library-quick-fix"]')!;
    fixBtn.click();
    expect(onQuickFixLibrary).toHaveBeenCalledWith('std');
    expect(fixBtn.textContent).toBe(t.libraryQuickFixDone('Std'));

    // 无 load-failure / passed / run-ok 节点时各方法不抛错
    expect(() => view.showLoadFailure('boom')).not.toThrow();
    view.hideLoadFailure();
    view.resetForStart();
    view.resetForStop();
    view.skipRunBarrier();
    view.onContentChanged('theorem t : True := sorry');
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    view.handleCrashDiagnostics();
    expect(host.querySelector('[data-role="diagnostics"]')!.textContent).toContain(
      t.crashDiagnostics,
    );

    // isSessionReady=false 时 markChecking 直接返回且不切检查态
    const notReady = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => false,
      requestDocumentSymbol: async () => [],
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: () => {},
      onProcessingChange: () => {},
      onRunPassed: () => {},
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });
    notReady.markChecking();
    notReady.handleFileProgress({ uri: URI, processingCount: 1 });
    notReady.renderDiagnostics({ uri: URI, diagnostics: [] });
    notReady.dispose();
    view.dispose();
  });

  it('屏障成功但缺少 run-ok 节点、跳屏障与成功路径的定时竞争均安全处理', async () => {
    vi.useFakeTimers();
    const host = buildHost();
    const statuses: Array<{ text: string; kind: string }> = [];
    const onRunPassed = vi.fn();
    let symbolResult: null | Array<{ name: string }> = null;
    let symbolGate: (() => void) | null = null;
    const view = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: () => {
        if (symbolGate) {
          return new Promise((resolve) => {
            const gate = symbolGate!;
            symbolGate = null;
            gate();
            resolve(symbolResult);
          });
        }
        return Promise.resolve(symbolResult);
      },
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: (text, kind) => statuses.push({ text, kind }),
      onProcessingChange: () => {},
      onRunPassed,
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });

    // 屏障失败且已有诊断时不覆盖诊断列表，第二次不重复记录回退日志
    const logs: string[] = [];
    const withDiagView = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: async () => null,
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: (m) => logs.push(m),
      setStatus: (text, kind) => statuses.push({ text, kind }),
      onProcessingChange: () => {},
      onRunPassed,
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });
    withDiagView.renderDiagnostics({
      uri: URI,
      diagnostics: [
        {
          severity: 2,
          message: 'warn',
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
        },
      ],
    });
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(150);
    withDiagView.renderDiagnostics({
      uri: URI,
      diagnostics: [
        {
          severity: 2,
          message: 'warn2',
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
        },
      ],
    });
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(150);
    expect(logs.filter((m) => m === t.logRunBarrierFallback)).toHaveLength(1);
    withDiagView.dispose();

    // 屏障挂起期间收到新诊断 -> seq 失效直接退出
    symbolGate = () => {};
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    await vi.advanceTimersByTimeAsync(200);
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(150);
    view.resetRunOk();

    // 屏障成功后缺少标题/详情节点：onRunPassed 仍触发但不会亮起横幅
    symbolResult = [{ name: 't' }];
    host.querySelector('[data-role="run-ok-title"]')!.remove();
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(150);
    expect(onRunPassed).toHaveBeenCalled();
    expect(host.querySelector<HTMLElement>('[data-role="run-ok"]')!.hidden).toBe(true);

    // 成功定时器排队后再次 resetRunOk 使 seq 失效，不再触发 onRunPassed
    const callsBeforeReset = onRunPassed.mock.calls.length;
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    view.resetRunOk();
    await vi.advanceTimersByTimeAsync(150);
    expect(onRunPassed.mock.calls.length).toBe(callsBeforeReset);

    // 跳过屏障按未确认处理
    const skipView = createDiagnosticsView({
      host: buildHost(),
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: async () => [{ name: 't' }],
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: (text, kind) => statuses.push({ text, kind }),
      onProcessingChange: () => {},
      onRunPassed: () => {},
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });
    skipView.skipRunBarrier();
    skipView.renderDiagnostics({ uri: URI, diagnostics: [] });
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(150);
    expect(statuses.at(-1)).toEqual({ text: t.statusRunUnconfirmed, kind: 'loading' });
    skipView.dispose();

    // 缺少整个 run-ok 容器时成功屏障结束后直接返回
    const noRunOkHost = buildHost();
    noRunOkHost.querySelector('[data-role="run-ok"]')!.remove();
    const noRunOkPassed = vi.fn();
    const noRunOk = createDiagnosticsView({
      host: noRunOkHost,
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: async () => [{ name: 't' }],
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: () => {},
      onProcessingChange: () => {},
      onRunPassed: noRunOkPassed,
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });
    noRunOk.renderDiagnostics({ uri: URI, diagnostics: [] });
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(150);
    expect(noRunOkPassed).not.toHaveBeenCalled();
    noRunOk.dispose();

    // requestDocumentSymbol 抛错也走屏障失败分支
    const throwing = createDiagnosticsView({
      host: buildHost(),
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: async () => {
        throw new Error('lsp error');
      },
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: () => {},
      onProcessingChange: () => {},
      onRunPassed: () => {},
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });
    throwing.renderDiagnostics({ uri: URI, diagnostics: [] });
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(150);
    throwing.dispose();

    // fileProcessing 中收到诊断/进度结束的完整分支
    const host2 = buildHost();
    const fileView = createDiagnosticsView({
      host: host2,
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: async () => [],
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: (text, kind) => statuses.push({ text, kind }),
      onProcessingChange: () => {},
      onRunPassed: () => {},
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });
    fileView.handleFileProgress({ uri: URI, processingCount: 1 });
    fileView.renderDiagnostics({
      uri: URI,
      diagnostics: [
        {
          severity: 1,
          message: 'err',
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
        },
      ],
    });
    fileView.handleFileProgress({ uri: URI, processingCount: 0 });
    // 未处理时直接收到 0 进度：wasProcessing=false 分支
    fileView.handleFileProgress({ uri: URI, processingCount: 0 });
    // 会话未就绪时 finishFileProcessing 提前返回
    const notReady = createDiagnosticsView({
      host: host2,
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => false,
      requestDocumentSymbol: async () => [],
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: () => {},
      onProcessingChange: () => {},
      onRunPassed: () => {},
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });
    notReady.handleFileProgress({ uri: URI, processingCount: 1 });
    notReady.handleFileProgress({ uri: URI, processingCount: 0 });
    fileView.dispose();
    notReady.dispose();
    vi.useRealTimers();
  });

  it('confirmRunSettled 在 documentSymbol 快速返回后立即清理 RUN_BARRIER_TIMEOUT_MS 定时器', async () => {
    vi.useFakeTimers();
    const host = buildHost();
    const onRunPassed = vi.fn();
    const view = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: async () => [{ name: 'demo' }],
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: () => {},
      onProcessingChange: () => {},
      onRunPassed,
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });

    const requestDocumentSymbol = vi.fn(async () => [{ name: 'demo' }]);
    view.dispose();
    const view2 = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: 'example : True := trivial',
      t,
      getCode: () => 'example : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol,
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: () => {},
      onProcessingChange: () => {},
      onRunPassed,
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });
    view2.renderDiagnostics({ uri: URI, diagnostics: [] });
    await vi.advanceTimersByTimeAsync(200);
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(150);
    expect(requestDocumentSymbol).toHaveBeenCalledTimes(1);
    expect(onRunPassed).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    view2.dispose();
  });

  it('fileProcessing 为 true 时不点亮通关徽章也不写入完成记录，待检查结束后正常结算', async () => {
    vi.useFakeTimers();
    localStorage.clear();
    const host = buildHost();
    const lessonSlug = 'guard-during-processing';
    const okVerdict = {
      ok: true,
      provider: 'lean-kernel-lsp' as const,
      reason: 'verified' as const,
      targets: ['t'],
      axiomReports: [],
      disallowedAxioms: [],
      userDiagnostics: [],
      oracleDiagnostics: [],
    };
    const view = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: 'theorem t : True := sorry',
      lessonSlug,
      t,
      getCode: () => 'theorem t : True := trivial',
      setModelMarkers: () => {},
      revealLocation: () => {},
      isSessionReady: () => true,
      requestDocumentSymbol: async () => [{ name: 't' }],
      getSelectedArch: () => 'wasm32',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      log: () => {},
      setStatus: () => {},
      onProcessingChange: () => {},
      onRunPassed: () => {},
      onQuickFixLibrary: () => {},
      getLastAssetFallback: () => null,
    });

    const passedEl = host.querySelector<HTMLElement>('[data-role="passed"]')!;

    // 活跃检查期间收到空诊断（即使已有 oracle verdict）：不得点亮徽章或写入完成记录。
    view.handleFileProgress({ uri: URI, processingCount: 1 });
    view.setOracleVerdict(okVerdict);
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    expect(view.isFileProcessing()).toBe(true);
    expect(passedEl.hidden).toBe(true);
    expect(readCompleted().has(lessonSlug)).toBe(false);

    // 兜底超时（fromFallback=true）也不能在未确认时写入完成记录。
    await vi.advanceTimersByTimeAsync(PROCESSING_FALLBACK_MS);
    expect(view.isFileProcessing()).toBe(false);
    expect(passedEl.hidden).toBe(true);
    expect(readCompleted().has(lessonSlug)).toBe(false);

    // 重新进入检查态并正常结束：徽章点亮并持久化课程完成。
    view.handleFileProgress({ uri: URI, processingCount: 1 });
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    expect(passedEl.hidden).toBe(true);
    expect(readCompleted().has(lessonSlug)).toBe(false);

    view.handleFileProgress({ uri: URI, processingCount: 0 });
    expect(view.isFileProcessing()).toBe(false);
    expect(passedEl.hidden).toBe(false);
    expect(readCompleted().has(lessonSlug)).toBe(true);

    view.dispose();
  });

  it('长计算期间每 5 秒输出行号、耗时与内存增量心跳，换行立即播报且结束后清理定时器', async () => {
    vi.useFakeTimers();
    const host = buildHost();
    const logs: string[] = [];
    let nowMs = 1_000;
    let memBytes = 600 * 1024 * 1024;
    const setStatus = vi.fn();
    const view = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: '',
      t,
      getCode: () => '',
      setModelMarkers: vi.fn(),
      revealLocation: vi.fn(),
      isSessionReady: () => true,
      requestDocumentSymbol: vi.fn().mockResolvedValue([]),
      getSelectedArch: () => 'wasm64',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      getMemoryBytes: () => memBytes,
      log: (msg) => logs.push(msg),
      setStatus,
      onProcessingChange: vi.fn(),
      onRunPassed: vi.fn(),
      onQuickFixLibrary: vi.fn(),
      getLastAssetFallback: () => null,
      perfNow: () => nowMs,
    });

    // 短于 5 秒的正常计算不刷心跳日志。
    view.handleFileProgress({
      uri: URI,
      processingCount: 1,
      lineRange: { startLine: 1, endLine: 5 },
    });
    nowMs += 3_000;
    await vi.advanceTimersByTimeAsync(3_000);
    expect(logs).toEqual([]);

    // 跨过 5 秒后输出首条心跳（含行号、耗时与内存增量）。
    memBytes = 648 * 1024 * 1024;
    nowMs += PROGRESS_HEARTBEAT_MS - 3_000;
    await vi.advanceTimersByTimeAsync(PROGRESS_HEARTBEAT_MS - 3_000);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toContain('第 1–5 行');
    expect(logs[0]).toContain('已耗时 5s');
    expect(setStatus).toHaveBeenCalledWith(logs[0], 'loading');
    expect(logs[0]).toContain('648 MiB (+48 MiB)');

    // 已进入长计算后，行号推进立即补打一条进度日志。
    nowMs += 2_000;
    memBytes = 1200 * 1024 * 1024;
    view.handleFileProgress({
      uri: URI,
      processingCount: 1,
      lineRange: { startLine: 18, endLine: 18 },
    });
    expect(logs).toHaveLength(2);
    expect(logs[1]).toContain('第 18 行');
    expect(logs[1]).toContain('已耗时 7s');
    expect(logs[1]).toContain('1.17 GiB');

    // 计算结束后不再产生后续心跳。
    view.handleFileProgress({ uri: URI, processingCount: 0 });
    nowMs += PROGRESS_HEARTBEAT_MS * 2;
    await vi.advanceTimersByTimeAsync(PROGRESS_HEARTBEAT_MS * 2);
    expect(logs).toHaveLength(2);

    view.dispose();
    vi.useRealTimers();
  });

  it('resetForStart、resetForStop 与 clearDiagnostics 均清理 5 秒心跳定时器并重置耗时与行号基准', async () => {
    vi.useFakeTimers();
    const host = buildHost();
    const logs: string[] = [];
    let nowMs = 10_000;
    let memBytes = 500 * 1024 * 1024;
    const view = createDiagnosticsView({
      host,
      uri: URI,
      variant: 'full',
      starterCode: '',
      t,
      getCode: () => '',
      setModelMarkers: vi.fn(),
      revealLocation: vi.fn(),
      isSessionReady: () => true,
      requestDocumentSymbol: vi.fn().mockResolvedValue([]),
      getSelectedArch: () => 'wasm64',
      getRunStartedAt: () => 0,
      getLastEditAt: () => 0,
      getMemoryBytes: () => memBytes,
      log: (msg) => logs.push(msg),
      setStatus: vi.fn(),
      onProcessingChange: vi.fn(),
      onRunPassed: vi.fn(),
      onQuickFixLibrary: vi.fn(),
      getLastAssetFallback: () => null,
      perfNow: () => nowMs,
    });

    // 无活跃心跳时调用重置应安全无副作用。
    expect(() => {
      view.resetForStart();
      view.resetForStop();
      view.clearDiagnostics();
    }).not.toThrow();

    for (const resetAction of [
      () => view.resetForStop(),
      () => view.resetForStart(),
      () => view.clearDiagnostics(),
    ]) {
      logs.length = 0;
      memBytes = 500 * 1024 * 1024;
      view.handleFileProgress({
        uri: URI,
        processingCount: 1,
        lineRange: { startLine: 2, endLine: 4 },
      });
      nowMs += PROGRESS_HEARTBEAT_MS;
      memBytes = 540 * 1024 * 1024;
      await vi.advanceTimersByTimeAsync(PROGRESS_HEARTBEAT_MS);
      expect(logs).toHaveLength(1);
      expect(logs[0]).toContain('第 2–4 行');
      expect(logs[0]).toContain('已耗时 5s');

      // 触发重置后，推进多个心跳周期不应再泄漏任何定时器日志。
      resetAction();
      nowMs += PROGRESS_HEARTBEAT_MS * 3;
      await vi.advanceTimersByTimeAsync(PROGRESS_HEARTBEAT_MS * 3);
      expect(logs).toHaveLength(1);

      // 下一轮新计算应重新记录耗时起点（5s 而非 20s+）、内存基线（+10 MiB）与新行号范围。
      memBytes = 700 * 1024 * 1024;
      view.handleFileProgress({
        uri: URI,
        processingCount: 1,
        lineRange: { startLine: 10, endLine: 12 },
      });
      nowMs += PROGRESS_HEARTBEAT_MS;
      memBytes = 710 * 1024 * 1024;
      await vi.advanceTimersByTimeAsync(PROGRESS_HEARTBEAT_MS);
      expect(logs).toHaveLength(2);
      expect(logs[1]).toContain('第 10–12 行');
      expect(logs[1]).toContain('已耗时 5s');
      expect(logs[1]).toContain('710 MiB (+10 MiB)');

      resetAction();
    }

    view.dispose();
    vi.useRealTimers();
  });
});
