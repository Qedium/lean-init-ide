import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { messagesFor } from '../../i18n';
import { asDraftKey } from '../../site/brands';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
};

const createDeferred = <T>(): Deferred<T> => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const mocks = vi.hoisted(() => {
  let contentChangeListener:
    ((event: { changes: Array<{ text: string; rangeLength: number }> }) => void) | null = null;
  let modelValue = '';
  const model = {
    getValue: vi.fn(() => modelValue),
    setValue: vi.fn((next: string) => {
      modelValue = next;
      contentChangeListener?.({ changes: [{ text: next, rangeLength: 0 }] });
    }),
    getLineContent: vi.fn(() => ''),
    getFullModelRange: vi.fn(() => ({
      startLineNumber: 1,
      startColumn: 1,
      endLineNumber: 1,
      endColumn: 1,
    })),
    getValueInRange: vi.fn(() => ''),
    onDidChangeContent: vi.fn(
      (cb: (event: { changes: Array<{ text: string; rangeLength: number }> }) => void) => {
        contentChangeListener = cb;
        return { dispose: vi.fn() };
      },
    ),
    dispose: vi.fn(),
  };
  const editor = {
    layout: vi.fn(),
    focus: vi.fn(),
    setPosition: vi.fn(),
    getPosition: vi.fn(() => ({ lineNumber: 1, column: 1 })),
    revealLine: vi.fn(),
    revealPositionInCenter: vi.fn(),
    getSelection: vi.fn(() => ({ isEmpty: () => true })),
    setSelection: vi.fn(),
    executeEdits: vi.fn(),
    trigger: vi.fn(),
    onDidChangeCursorSelection: vi.fn(() => ({ dispose: vi.fn() })),
    onKeyDown: vi.fn(() => ({ dispose: vi.fn() })),
    onDidCompositionStart: vi.fn(() => ({ dispose: vi.fn() })),
    onDidCompositionEnd: vi.fn(() => ({ dispose: vi.fn() })),
    dispose: vi.fn(),
  };
  return {
    model,
    editor,
    setModelValue: (v: string) => {
      modelValue = v;
    },
    emitEdit: (next: string) => {
      modelValue = next;
      contentChangeListener?.({ changes: [{ text: 'x', rangeLength: 0 }] });
    },
    buildShareUrl: vi.fn<(code: string, base: string) => Promise<string>>(),
    clearSharedCodeHash: vi.fn(),
    isSharedCodeHash: vi.fn(() => false),
    saveDraft: vi.fn(),
    clearDraft: vi.fn(),
    readDraft: vi.fn(() => null),
    hashStarter: vi.fn(() => 'starter-hash'),
  };
});

vi.mock('monaco-editor/editor/editor.worker.js?worker', () => ({
  default: class MockWorker {},
}));

vi.mock('../../lean/monaco-contrib', () => ({}));
vi.mock('../../lean/lean-language', () => ({
  LEAN_LANGUAGE_ID: 'lean4',
  registerLean: vi.fn(),
}));
vi.mock('../../site/theme', () => ({
  getResolvedTheme: () => 'light',
  onResolvedThemeChange: () => () => {},
}));
vi.mock('../../site/code-share', () => ({
  MAX_SHARE_CODE_BYTES: 1024 * 64,
  buildShareUrl: mocks.buildShareUrl,
  clearSharedCodeHash: mocks.clearSharedCodeHash,
  isSharedCodeHash: mocks.isSharedCodeHash,
}));
vi.mock('../../site/draft', () => ({
  clearDraft: mocks.clearDraft,
  hashStarter: mocks.hashStarter,
  readDraft: mocks.readDraft,
  saveDraft: mocks.saveDraft,
}));
vi.mock('monaco-editor/editor/editor.api', () => ({
  Uri: { parse: (s: string) => ({ toString: () => s }) },
  MarkerSeverity: { Warning: 4, Info: 2, Hint: 1, Error: 8 },
  KeyCode: { Tab: 2 },
  Range: class Range {
    startLineNumber: number;
    startColumn: number;
    endLineNumber: number;
    endColumn: number;
    constructor(
      startLineNumber: number,
      startColumn: number,
      endLineNumber: number,
      endColumn: number,
    ) {
      this.startLineNumber = startLineNumber;
      this.startColumn = startColumn;
      this.endLineNumber = endLineNumber;
      this.endColumn = endColumn;
    }
  },
  Selection: class Selection {
    selectionStartLineNumber: number;
    selectionStartColumn: number;
    positionLineNumber: number;
    positionColumn: number;
    constructor(
      selectionStartLineNumber: number,
      selectionStartColumn: number,
      positionLineNumber: number,
      positionColumn: number,
    ) {
      this.selectionStartLineNumber = selectionStartLineNumber;
      this.selectionStartColumn = selectionStartColumn;
      this.positionLineNumber = positionLineNumber;
      this.positionColumn = positionColumn;
    }
  },
  languages: {
    CompletionItemKind: { Text: 0 },
    registerCompletionItemProvider: vi.fn(() => ({ dispose: vi.fn() })),
  },
  editor: {
    getModel: vi.fn(() => null),
    createModel: vi.fn((code: string) => {
      mocks.setModelValue(code);
      return mocks.model;
    }),
    create: vi.fn(() => mocks.editor),
    setTheme: vi.fn(),
    setModelMarkers: vi.fn(),
  },
}));

const { createEditorBindings } = await import('./editor-bindings');

const flushMicrotasks = async (rounds = 6) => {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
};

const createHost = () => {
  const host = document.createElement('div');
  host.innerHTML = `
    <div data-role="editor"></div>
    <button data-role="reset"></button>
    <button data-role="share"></button>
    <span data-role="share-status"></span>
    <input type="file" data-role="import-input" />
  `;
  document.body.innerHTML = '';
  document.body.appendChild(host);
  return host;
};

describe('createEditorBindings', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.buildShareUrl.mockReset();
    mocks.clearSharedCodeHash.mockReset();
    mocks.isSharedCodeHash.mockReset().mockReturnValue(false);
    mocks.saveDraft.mockReset();
    mocks.clearDraft.mockReset();
    mocks.readDraft.mockReset().mockReturnValue(null);
    mocks.editor.focus.mockReset();
    history.replaceState(null, '', '/en/playground');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('ignoreDraft: true 在编辑+定时器、文件导入、两步重置与 dispose 时均不调用 saveDraft/clearDraft', async () => {
    const host = createHost();
    const log = vi.fn();
    const bindings = createEditorBindings({
      host,
      uri: 'file:///test-shared.lean',
      starterCode: 'def a := 1',
      draftKey: asDraftKey('lean:draft:test'),
      ignoreDraft: true,
      t: messagesFor('en').playground,
      log,
      onContentChange: vi.fn(),
    });

    // 1. Edit + debounce timer
    mocks.emitEdit('def a := 2');
    vi.advanceTimersByTime(1000);
    expect(mocks.saveDraft).not.toHaveBeenCalled();

    // 2. File import
    const importInput = host.querySelector<HTMLInputElement>('[data-role="import-input"]')!;
    const file = {
      name: 'imported.lean',
      size: 12,
      text: () => Promise.resolve('def a := 3'),
    };
    Object.defineProperty(importInput, 'files', { value: [file], configurable: true });
    importInput.dispatchEvent(new Event('change'));
    await flushMicrotasks();
    expect(mocks.saveDraft).not.toHaveBeenCalled();

    // 3. 2-step reset
    const resetBtn = host.querySelector<HTMLButtonElement>('[data-role="reset"]')!;
    resetBtn.click(); // arm
    resetBtn.click(); // confirm
    expect(mocks.clearDraft).not.toHaveBeenCalled();

    // 4. dispose()
    bindings.dispose();
    expect(mocks.saveDraft).not.toHaveBeenCalled();
    expect(mocks.clearDraft).not.toHaveBeenCalled();
  });

  it('dispose 后才 resolve 的 buildShareUrl 不会调用 history.replaceState、写入剪贴板或更新状态', async () => {
    const deferred = createDeferred<string>();
    mocks.buildShareUrl.mockReturnValue(deferred.promise);

    const replaceStateSpy = vi.spyOn(history, 'replaceState');
    const writeText = vi.fn(() => Promise.resolve());
    const writtenBlobs: Array<Promise<Blob>> = [];
    const write = vi.fn(async (items: Array<{ getType: (t: string) => Promise<Blob> }>) => {
      const p = items[0]!.getType('text/plain');
      writtenBlobs.push(p);
      await p;
    });

    class FakeClipboardItem {
      data: Record<string, Promise<Blob>>;
      constructor(data: Record<string, Promise<Blob>>) {
        this.data = data;
      }
      getType(type: string) {
        return this.data[type]!;
      }
    }
    vi.stubGlobal('ClipboardItem', FakeClipboardItem);
    vi.stubGlobal('navigator', { clipboard: { write, writeText } });

    const host = createHost();
    const log = vi.fn();
    const shareStatus = host.querySelector<HTMLElement>('[data-role="share-status"]')!;
    const shareBtn = host.querySelector<HTMLButtonElement>('[data-role="share"]')!;

    const bindings = createEditorBindings({
      host,
      uri: 'file:///test-dispose.lean',
      starterCode: 'def x := 1',
      t: messagesFor('en').playground,
      log,
      onContentChange: vi.fn(),
    });

    shareBtn.click();
    bindings.dispose();

    deferred.resolve('https://qedium.example/en/playground#code=stale');
    await flushMicrotasks(12);

    expect(replaceStateSpy).not.toHaveBeenCalled();
    expect(writeText).not.toHaveBeenCalled();
    expect(shareStatus.textContent).toBe('');
    expect(log).not.toHaveBeenCalled();
    // Ensure the ClipboardItem blob promise rejected cleanly instead of resolving to "undefined"
    await expect(writtenBlobs[0]).rejects.toThrow();
  });

  it('并发分享乱序 resolve（#2 先于 #1）时忽略过期 #1，不写入过期或 "undefined" URL', async () => {
    const d1 = createDeferred<string>();
    const d2 = createDeferred<string>();
    mocks.buildShareUrl.mockReturnValueOnce(d1.promise).mockReturnValueOnce(d2.promise);

    const replaceStateSpy = vi.spyOn(history, 'replaceState');
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('ClipboardItem', undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    const host = createHost();
    const log = vi.fn();
    const shareStatus = host.querySelector<HTMLElement>('[data-role="share-status"]')!;
    const shareBtn = host.querySelector<HTMLButtonElement>('[data-role="share"]')!;

    const bindings = createEditorBindings({
      host,
      uri: 'file:///test-race.lean',
      starterCode: 'def r := 1',
      t: messagesFor('en').playground,
      log,
      onContentChange: vi.fn(),
    });

    shareBtn.click(); // #1
    mocks.emitEdit('def r := 2');
    shareBtn.click(); // #2

    // #2 resolves first
    d2.resolve('https://qedium.example/en/playground#code=second');
    await flushMicrotasks(10);

    expect(replaceStateSpy).toHaveBeenCalledTimes(1);
    expect(replaceStateSpy).toHaveBeenCalledWith(
      null,
      '',
      'https://qedium.example/en/playground#code=second',
    );
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith('https://qedium.example/en/playground#code=second');
    expect(shareStatus.textContent).toBe(messagesFor('en').playground.shareCodeCopied);
    expect(log).toHaveBeenCalledTimes(1);

    // Clear status to verify #1 does not re-update it
    shareStatus.textContent = '';

    // #1 resolves after #2
    d1.resolve('https://qedium.example/en/playground#code=first');
    await flushMicrotasks(10);

    expect(replaceStateSpy).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(shareStatus.textContent).toBe('');
    expect(log).toHaveBeenCalledTimes(1);

    bindings.dispose();
  });

  it('确认重置会取消待执行草稿保存定时器、清空草稿且不因 setValue 重新调度 saveDraft', () => {
    const host = createHost();
    const bindings = createEditorBindings({
      host,
      uri: 'file:///test-reset-draft.lean',
      starterCode: 'def s := 1\n',
      draftKey: asDraftKey('lean:draft:reset-test'),
      t: messagesFor('en').playground,
      log: vi.fn(),
      onContentChange: vi.fn(),
    });

    // Edit to schedule a pending draft save timer
    mocks.emitEdit('def s := 2\n');
    const resetBtn = host.querySelector<HTMLButtonElement>('[data-role="reset"]')!;
    resetBtn.click(); // arm
    resetBtn.click(); // confirm reset

    expect(mocks.clearDraft).toHaveBeenCalledTimes(1);
    expect(mocks.clearDraft).toHaveBeenCalledWith('lean:draft:reset-test');

    // Advance past debounce interval: neither old timer nor synchronous onDidChangeContent should save
    vi.advanceTimersByTime(1000);
    expect(mocks.saveDraft).not.toHaveBeenCalled();

    // Subsequent normal edit should still persist draft
    mocks.emitEdit('def s := 3\n');
    vi.advanceTimersByTime(500);
    expect(mocks.saveDraft).toHaveBeenCalledTimes(1);

    bindings.dispose();
  });

  it('仅换行符 CRLF/LF 差异时不进入重置确认态', () => {
    const host = createHost();
    const bindings = createEditorBindings({
      host,
      uri: 'file:///test-eol.lean',
      starterCode: 'def a := 1\ndef b := 2',
      draftKey: asDraftKey('lean:draft:eol-test'),
      t: messagesFor('en').playground,
      log: vi.fn(),
      onContentChange: vi.fn(),
    });

    mocks.setModelValue('def a := 1\r\ndef b := 2');
    const resetBtn = host.querySelector<HTMLButtonElement>('[data-role="reset"]')!;
    resetBtn.click();
    expect(resetBtn.dataset.armed).toBeUndefined();

    bindings.dispose();
  });

  it('初始化 Monaco 时禁用概览标尺边框与滚动条阴影以避免右上角残影', async () => {
    const monacoMod = await import('monaco-editor/editor/editor.api');
    const createSpy = vi.mocked(monacoMod.editor.create);
    createSpy.mockClear();

    const host = createHost();
    const bindings = createEditorBindings({
      host,
      uri: 'file:///test-scrollbar.lean',
      starterCode: 'def x := 1',
      t: messagesFor('en').playground,
      log: vi.fn(),
      onContentChange: vi.fn(),
    });

    const editorOptions = createSpy.mock.calls[0]?.[1];
    expect(editorOptions).toMatchObject({
      overviewRulerBorder: false,
      hideCursorInOverviewRuler: true,
      scrollbar: {
        vertical: 'auto',
        horizontal: 'auto',
        useShadows: false,
      },
    });
    bindings.dispose();
  });

  it('dispose 后忽略仍在读取中的导入文件 resolve 与 reject 回调', async () => {
    const host = createHost();
    const log = vi.fn();
    const importInput = host.querySelector<HTMLInputElement>('[data-role="import-input"]')!;
    const bindings = createEditorBindings({
      host,
      uri: 'file:///test-import-dispose.lean',
      starterCode: 'def initial := 0',
      draftKey: asDraftKey('lean:draft:import-dispose'),
      t: messagesFor('en').playground,
      log,
      onContentChange: vi.fn(),
    });

    const dResolve = createDeferred<string>();
    const fileOk = {
      name: 'late.lean',
      size: 16,
      text: () => dResolve.promise,
    } as unknown as File;
    Object.defineProperty(importInput, 'files', {
      configurable: true,
      value: [fileOk],
    });
    importInput.dispatchEvent(new Event('change'));

    const dReject = createDeferred<string>();
    const fileErr = {
      name: 'broken.lean',
      size: 16,
      text: () => dReject.promise,
    } as unknown as File;
    Object.defineProperty(importInput, 'files', {
      configurable: true,
      value: [fileErr],
    });
    importInput.dispatchEvent(new Event('change'));

    bindings.dispose();
    mocks.saveDraft.mockClear();

    const valueSpy = vi.spyOn(importInput, 'value', 'set');
    dResolve.resolve('def imported := 42');
    dReject.reject(new Error('read aborted'));
    await flushMicrotasks(10);

    expect(mocks.model.getValue()).toBe('def initial := 0');
    expect(mocks.saveDraft).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(valueSpy).not.toHaveBeenCalled();
  });
});
