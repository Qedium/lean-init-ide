import { afterEach, describe, expect, it, vi } from 'vitest';
import { zh } from '../../i18n/zh';
import {
  createDiagnosticsView,
  PROCESSING_FALLBACK_MS,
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

    // 清零诊断后等待 200ms 屏障 + 150ms 静默窗，亮起运行通过横幅和通关徽章。
    code = 'theorem t : True := trivial';
    view.renderDiagnostics({ uri: URI, diagnostics: [] });
    expect(host.querySelector<HTMLElement>('[data-role="passed"]')!.hidden).toBe(false);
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
    expect(statuses.at(-1)).toEqual({ text: t.statusChecking, kind: 'loading' });
    await vi.advanceTimersByTimeAsync(PROCESSING_FALLBACK_MS - 10_000);
    expect(view.isFileProcessing()).toBe(false);
    await vi.advanceTimersByTimeAsync(150);
    await Promise.resolve();
    expect(statuses.at(-1)).toEqual({ text: t.statusRunUnconfirmed, kind: 'loading' });
    expect(RUN_BARRIER_TIMEOUT_MS).toBeGreaterThanOrEqual(15_000);

    // showLoadFailure 区分兼容模式、发版旧分片失效、资产错误（带回退标签）与通用启动错误。
    view.showLoadFailure('no sab', true);
    expect(host.querySelector<HTMLElement>('[data-role="load-failure-title"]')!.textContent).toBe(
      t.compatibilityTitle,
    );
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

    view.showLoadFailure('fetch HTTP 503', false);
    expect(host.querySelector<HTMLElement>('[data-role="load-failure-title"]')!.textContent).toBe(
      t.loadFailureTitle,
    );
    expect(host.querySelector<HTMLButtonElement>('[data-role="reload-page"]')!.hidden).toBe(true);
    expect(host.querySelector<HTMLButtonElement>('[data-role="retry-load"]')!.hidden).toBe(false);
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
});
