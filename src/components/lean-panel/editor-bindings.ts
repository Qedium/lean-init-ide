/**
 * Monaco 编辑器实例挂载与本地交互绑定：
 * 负责 Worker 注册、主题同步、触屏剪贴板、Lean `\` 缩写展开/补全、重置、导入/导出 `.lean` 与草稿持久化。
 */
// editor.api 只带编辑器内核，不注册 80 多种内置语言，主包和内存都小得多。
import * as monaco from 'monaco-editor/editor/editor.api';
// 补全、悬停、查找等交互能力需要单独引入。
import '../../lean/monaco-contrib';
import editorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import {
  MAX_SHARE_CODE_BYTES,
  buildShareUrl,
  clearSharedCodeHash,
  isSharedCodeHash,
} from '../../site/code-share';
import type { DraftKey } from '../../site/brands';
import { clearDraft, hashStarter, readDraft, saveDraft } from '../../site/draft';
import { mustQuerySelector } from '../dom';
import { declarationNames } from '../../lean/exercise';
import type { CoreMessages } from '../../i18n/core';
import {
  abbreviationSuggestions,
  findAbbreviationQuery,
  matchAbbreviation,
} from '../../lean/lean-abbreviations';
import { LEAN_LANGUAGE_ID, registerLean } from '../../lean/lean-language';
import type { LspDiagnostic } from '../../runtime/lean-session';
import { getResolvedTheme, onResolvedThemeChange } from '../../site/theme';

(self as unknown as { MonacoEnvironment: { getWorker: () => Worker } }).MonacoEnvironment = {
  getWorker: () => new editorWorker(),
};

registerLean(monaco);

const IMPORT_MAX_BYTES = 256 * 1024;

export type EditorBindingsOptions = {
  readonly host: HTMLElement;
  readonly uri: string;
  readonly starterCode: string;
  readonly lessonSlug?: string;
  readonly draftKey?: DraftKey;
  readonly ignoreDraft?: boolean;
  readonly t: CoreMessages['playground'];
  readonly log: (message: string) => void;
  readonly onContentChange: () => void;
  readonly onReset?: () => void;
};

const severityOf = (s?: number): monaco.MarkerSeverity =>
  s === 2
    ? monaco.MarkerSeverity.Warning
    : s === 3
      ? monaco.MarkerSeverity.Info
      : s === 4
        ? monaco.MarkerSeverity.Hint
        : monaco.MarkerSeverity.Error;

export const createEditorBindings = (options: EditorBindingsOptions) => {
  const {
    host,
    uri,
    starterCode,
    lessonSlug,
    draftKey,
    ignoreDraft = false,
    t,
    log,
    onContentChange,
    onReset,
  } = options;
  const starterHash = hashStarter(starterCode);
  let draft = !ignoreDraft && draftKey ? readDraft(draftKey, starterHash) : null;
  // 兼容极早期无 starterHash 的残留课后草稿：若包含的定理名与当前课模板毫无交集，视为课程改版前的过期草稿并丢弃。
  if (draft && lessonSlug && !draft.starterHash && draftKey) {
    const expectedNames = declarationNames(starterCode);
    const hasOverlap =
      expectedNames.length === 0 ||
      expectedNames.some((name) =>
        new RegExp(
          `(?<![A-Za-z0-9_'])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9_'])`,
        ).test(draft!.code),
      );
    if (!hasOverlap) {
      clearDraft(draftKey);
      draft = null;
    }
  }
  const cleanups: Array<() => void> = [];
  const disposables: monaco.IDisposable[] = [];

  const parsedUri = monaco.Uri.parse(uri);
  monaco.editor.getModel(parsedUri)?.dispose();
  if (typeof monaco.editor.defineTheme === 'function') {
    monaco.editor.defineTheme('lean-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [],
      colors: {
        'menu.background': '#1e2433',
        'menu.foreground': '#e9ecf2',
        'menu.selectionBackground': '#2e3a52',
        'menu.selectionForeground': '#ffffff',
        'menu.border': '#354054',
        'menu.separatorBackground': '#354054',
        'editorWidget.background': '#1e2433',
        'editorWidget.border': '#354054',
      },
    });
    monaco.editor.defineTheme('lean-light', {
      base: 'vs',
      inherit: true,
      rules: [],
      colors: {
        'menu.background': '#ffffff',
        'menu.foreground': '#1a1f2b',
        'menu.selectionBackground': '#e8ecf5',
        'menu.selectionForeground': '#1a1f2b',
        'menu.border': '#c3cad9',
        'menu.separatorBackground': '#dfe3ec',
        'editorWidget.background': '#ffffff',
        'editorWidget.border': '#c3cad9',
      },
    });
  }
  const activeTheme = (theme: string) => (theme === 'light' ? 'lean-light' : 'lean-dark');
  const model = monaco.editor.createModel(draft?.code ?? starterCode, LEAN_LANGUAGE_ID, parsedUri);
  const editor = monaco.editor.create(
    mustQuerySelector<HTMLElement>(host, '[data-role="editor"]', 'editor-bindings'),
    {
      model,
      theme: activeTheme(getResolvedTheme()),
      automaticLayout: true,
      minimap: { enabled: false },
      overviewRulerBorder: false,
      hideCursorInOverviewRuler: true,
      scrollbar: {
        vertical: 'auto',
        horizontal: 'auto',
        useShadows: false,
        verticalScrollbarSize: 10,
        horizontalScrollbarSize: 10,
      },
      fontSize: 15,
      ariaLabel: t.editorAriaLabel,
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
      lineHeight: 24,
      scrollBeyondLastLine: false,
      padding: { top: 16, bottom: 16 },
      renderLineHighlight: 'all',
      tabSize: 2,
      wordWrap: 'on',
      // 脱离编辑器 overflow-hidden 裁切框渲染 Hover / 补全浮层，避免长类型签名与文档右侧被截断。
      fixedOverflowWidgets: true,
      acceptSuggestionOnEnter: 'on',
      suggestOnTriggerCharacters: true,
      quickSuggestions: { other: true, comments: false, strings: false },
      suggest: { selectionMode: 'always' },
    },
  );
  editor.layout();
  host.querySelector('[data-role="editor-loading"]')?.remove();

  let composing = false;
  let spaceTimer: number | undefined;
  const compositionStartDisposable = editor.onDidCompositionStart?.(() => {
    composing = true;
    window.clearTimeout(spaceTimer);
  });
  if (compositionStartDisposable) disposables.push(compositionStartDisposable);
  const compositionEndDisposable = editor.onDidCompositionEnd?.(() => {
    composing = false;
  });
  if (compositionEndDisposable) disposables.push(compositionEndDisposable);

  const isImeEvent = (
    event: KeyboardEvent | { isComposing?: boolean; keyCode?: number; key?: string },
  ) => Boolean(event.isComposing) || event.keyCode === 229 || event.key === 'Process';

  const acceptSuggestionWithEnter = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || composing || isImeEvent(event)) return;
    const widget = host.querySelector<HTMLElement>('.suggest-widget.visible');
    if (!widget?.querySelector('.monaco-list-row.focused')) return;
    event.preventDefault();
    event.stopPropagation();
    editor.trigger('keyboard', 'acceptSelectedSuggestion', {});
  };
  host.addEventListener('keydown', acceptSuggestionWithEnter, true);
  cleanups.push(() => host.removeEventListener('keydown', acceptSuggestionWithEnter, true));

  const mobileActions = host.querySelector<HTMLElement>('[data-role="mobile-actions"]');
  if (mobileActions) {
    const pick = <T extends HTMLElement>(role: string) =>
      mobileActions.querySelector<T>(`[data-role="${role}"]`);
    const copyEl = pick<HTMLButtonElement>('copy-selection');
    const hintEl = pick<HTMLElement>('clip-hint');
    let hintTimer = 0;
    cleanups.push(() => window.clearTimeout(hintTimer));
    const showHint = (text: string) => {
      if (!hintEl) return;
      hintEl.textContent = text;
      window.clearTimeout(hintTimer);
      hintTimer = window.setTimeout(() => {
        hintEl.textContent = '';
      }, 2400);
    };
    const syncCopyState = () => {
      const selection = editor.getSelection();
      if (copyEl) copyEl.disabled = selection === null || selection.isEmpty();
    };
    syncCopyState();
    disposables.push(editor.onDidChangeCursorSelection(syncCopyState));

    pick<HTMLButtonElement>('select-all')?.addEventListener('click', () => {
      editor.setSelection(model.getFullModelRange());
      editor.focus();
    });
    copyEl?.addEventListener('click', () => {
      const selection = editor.getSelection();
      if (!selection || selection.isEmpty()) return;
      void (async () => {
        try {
          await navigator.clipboard.writeText(model.getValueInRange(selection));
          showHint(t.copied);
        } catch {
          showHint(t.clipboardFailed);
        }
      })();
    });
    pick<HTMLButtonElement>('paste')?.addEventListener('click', () => {
      void (async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (!text) return;
          const selection = editor.getSelection() ?? new monaco.Selection(1, 1, 1, 1);
          editor.executeEdits('mobile-paste', [{ range: selection, text, forceMoveMarkers: true }]);
          editor.focus();
          showHint(t.pasted);
        } catch {
          showHint(t.clipboardFailed);
        }
      })();
    });
  }

  cleanups.push(onResolvedThemeChange((theme) => monaco.editor.setTheme(activeTheme(theme))));

  const expandAbbreviation = (offset: number): boolean => {
    if (composing) return false;
    const pos = editor.getPosition();
    if (!pos) return false;
    const targetColumn = pos.column - offset;
    const match = matchAbbreviation(model.getLineContent(pos.lineNumber), targetColumn);
    if (!match) return false;
    editor.executeEdits('lean-abbreviations', [
      {
        range: new monaco.Range(pos.lineNumber, match.startColumn, pos.lineNumber, targetColumn),
        text: match.symbol,
        forceMoveMarkers: true,
      },
    ]);
    if (offset === 0) {
      editor.setPosition({
        lineNumber: pos.lineNumber,
        column: match.startColumn + match.symbol.length,
      });
    }
    return true;
  };

  disposables.push(
    editor.onKeyDown((event) => {
      if (composing || isImeEvent(event.browserEvent)) return;
      if (event.keyCode === monaco.KeyCode.Tab && expandAbbreviation(0)) {
        event.preventDefault();
      }
    }),
  );

  let draftTimer: number | undefined;
  cleanups.push(() => {
    window.clearTimeout(spaceTimer);
    window.clearTimeout(draftTimer);
  });
  const canPersistDraft = Boolean(draftKey) && !ignoreDraft;
  const scheduleDraftSave = () => {
    if (!canPersistDraft || !draftKey) return;
    window.clearTimeout(draftTimer);
    draftTimer = window.setTimeout(() => saveDraft(draftKey, model.getValue(), starterHash), 400);
  };
  const saveDraftNow = () => {
    if (!canPersistDraft || !draftKey) return;
    window.clearTimeout(draftTimer);
    saveDraft(draftKey, model.getValue(), starterHash);
  };

  disposables.push(
    monaco.languages.registerCompletionItemProvider(LEAN_LANGUAGE_ID, {
      triggerCharacters: ['\\'],
      provideCompletionItems: (completionModel, position) => {
        const line = completionModel.getLineContent(position.lineNumber);
        const query = findAbbreviationQuery(line, position.column);
        if (!query) return { suggestions: [] };
        const range = new monaco.Range(
          position.lineNumber,
          query.startColumn,
          position.lineNumber,
          position.column,
        );
        return {
          suggestions: abbreviationSuggestions(query.query).map(({ name, symbol }, index) => ({
            label: {
              label: `\\${name}`,
              description: `${symbol}\u2003\u2003${t.abbreviationDetail}`,
            },
            kind: monaco.languages.CompletionItemKind.Text,
            insertText: symbol,
            range,
            sortText: String(index).padStart(3, '0'),
          })),
        };
      },
    }),
  );

  const resetEl = host.querySelector<HTMLButtonElement>('[data-role="reset"]');
  const exportEl = host.querySelector<HTMLButtonElement>('[data-role="export"]');
  const importEl = host.querySelector<HTMLButtonElement>('[data-role="import"]');
  const importInputEl = host.querySelector<HTMLInputElement>('[data-role="import-input"]');
  const shareEl = host.querySelector<HTMLButtonElement>('[data-role="share"]');
  const shareStatusEl = host.querySelector<HTMLElement>('[data-role="share-status"]');
  const symbolsToggleEl = host.querySelector<HTMLButtonElement>('[data-role="symbols-toggle"]');
  const symbolsBarEl = host.querySelector<HTMLElement>('[data-role="symbols-bar"]');
  const passedEl = host.querySelector<HTMLElement>('[data-role="passed"]');

  const replaceContentAtStart = (next: string, shouldFocus = true) => {
    model.setValue(next);
    editor.setPosition({ lineNumber: 1, column: 1 });
    editor.revealLine(1);
    if (shouldFocus) editor.focus();
  };

  const normalizeEol = (value: string) => value.replace(/\r\n/g, '\n');
  let suppressDraftSave = false;
  let resetArmed = false;
  let resetArmTimer: number | undefined;
  cleanups.push(() => window.clearTimeout(resetArmTimer));
  const disarmReset = () => {
    window.clearTimeout(resetArmTimer);
    resetArmed = false;
    if (!resetEl) return;
    delete resetEl.dataset.armed;
    resetEl.textContent = t.resetCode;
  };
  resetEl?.addEventListener('click', () => {
    if (!resetArmed) {
      if (
        normalizeEol(model.getValue()) === normalizeEol(starterCode) &&
        !isSharedCodeHash(location.hash)
      ) {
        return;
      }
      resetArmed = true;
      resetEl.dataset.armed = 'true';
      resetEl.textContent = t.resetConfirmAction;
      window.clearTimeout(resetArmTimer);
      resetArmTimer = window.setTimeout(disarmReset, 5000);
      return;
    }
    disarmReset();
    window.clearTimeout(draftTimer);
    draftTimer = undefined;
    if (canPersistDraft && draftKey) clearDraft(draftKey);
    if (passedEl) passedEl.hidden = true;
    clearSharedCodeHash();
    suppressDraftSave = true;
    try {
      replaceContentAtStart(starterCode);
    } finally {
      suppressDraftSave = false;
    }
    onReset?.();
  });
  const onResetOutsideClick = (event: MouseEvent) => {
    if (!resetArmed) return;
    if (event.target instanceof Node && resetEl?.contains(event.target)) return;
    disarmReset();
  };
  if (resetEl) {
    document.addEventListener('click', onResetOutsideClick);
    cleanups.push(() => document.removeEventListener('click', onResetOutsideClick));
  }

  exportEl?.addEventListener('click', () => {
    const url = URL.createObjectURL(
      new Blob([model.getValue()], { type: 'text/plain;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `${lessonSlug ?? 'playground'}.lean`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });

  let disposed = false;
  importEl?.addEventListener('click', () => importInputEl?.click());
  importInputEl?.addEventListener('change', () => {
    const file = importInputEl.files?.[0];
    if (!file) return;
    if (file.size > IMPORT_MAX_BYTES) {
      log(t.logImportFailed(`${Math.ceil(file.size / 1024)} KB > 256 KB`));
      importInputEl.value = '';
      return;
    }
    file
      .text()
      .then((text) => {
        if (disposed) return;
        replaceContentAtStart(text);
        saveDraftNow();
        log(t.logCodeImported(file.name));
      })
      .catch((error: unknown) => {
        if (disposed) return;
        log(t.logImportFailed(error instanceof Error ? error.message : String(error)));
      })
      .finally(() => {
        if (disposed) return;
        importInputEl.value = '';
      });
  });
  let shareSeq = 0;
  let shareTimer: number | undefined;
  cleanups.push(() => window.clearTimeout(shareTimer));
  const showShareStatus = (text: string) => {
    if (disposed || !shareStatusEl) return;
    shareStatusEl.textContent = text;
    window.clearTimeout(shareTimer);
    shareTimer = window.setTimeout(() => {
      if (disposed) return;
      shareStatusEl.textContent = '';
    }, 2800);
  };
  shareEl?.addEventListener('click', () => {
    const code = model.getValue();
    if (new TextEncoder().encode(code).byteLength > MAX_SHARE_CODE_BYTES) {
      showShareStatus(t.shareCodeTooLong);
      return;
    }
    const seq = ++shareSeq;
    const isStale = () => disposed || seq !== shareSeq;
    const urlPromise = buildShareUrl(code, location.href).then((url) => {
      if (!isStale()) {
        try {
          history.replaceState(null, '', url);
        } catch {
          // URL 同步失败不阻断剪贴板写入。
        }
      }
      return url;
    });
    const copyText = (url: string) => {
      if (isStale()) return Promise.resolve(false);
      return navigator.clipboard.writeText(url).then(() => true);
    };
    const copyPromise =
      typeof ClipboardItem === 'function' && typeof navigator.clipboard?.write === 'function'
        ? navigator.clipboard
            .write([
              new ClipboardItem({
                'text/plain': urlPromise.then((url) =>
                  isStale()
                    ? Promise.reject(new DOMException('Share superseded', 'AbortError'))
                    : new Blob([url], { type: 'text/plain' }),
                ),
              }),
            ])
            .then(() => true)
            .catch(() => (isStale() ? false : urlPromise.then(copyText)))
        : urlPromise.then(copyText);
    void copyPromise
      .then((copied) => {
        if (!copied || isStale()) return;
        showShareStatus(t.shareCodeCopied);
        log(t.logShareCopied);
      })
      .catch(() => {
        if (isStale()) return;
        showShareStatus(t.shareCodeFailed);
      });
  });

  symbolsToggleEl?.addEventListener('click', () => {
    if (!symbolsBarEl) return;
    const nextHidden = !symbolsBarEl.hidden;
    symbolsBarEl.hidden = nextHidden;
    symbolsToggleEl.setAttribute('aria-expanded', String(!nextHidden));
  });
  for (const button of host.querySelectorAll<HTMLButtonElement>('[data-insert-symbol]')) {
    button.addEventListener('click', () => {
      const symbol = button.dataset.insertSymbol;
      if (!symbol) return;
      const selection = editor.getSelection() ?? new monaco.Selection(1, 1, 1, 1);
      editor.executeEdits('quick-symbol', [
        { range: selection, text: symbol, forceMoveMarkers: true },
      ]);
      editor.focus();
    });
  }

  disposables.push(
    model.onDidChangeContent((event) => {
      if (
        !composing &&
        event.changes.length === 1 &&
        event.changes[0]?.text === ' ' &&
        event.changes[0].rangeLength === 0
      ) {
        window.clearTimeout(spaceTimer);
        spaceTimer = window.setTimeout(() => {
          if (!composing) expandAbbreviation(1);
        }, 0);
      }
      if (!suppressDraftSave) scheduleDraftSave();
      disarmReset();
      onContentChange();
    }),
  );

  return {
    monacoApi: monaco,
    editor,
    model,
    hadRestoredDraft: Boolean(draft),
    getCode: () => model.getValue(),
    setCode: (next: string, setOpts?: { focus?: boolean }) =>
      replaceContentAtStart(next, setOpts?.focus ?? true),
    insert: (text: string) => {
      const selection = editor.getSelection();
      if (!selection) return;
      editor.executeEdits('challenge-tactic', [{ range: selection, text, forceMoveMarkers: true }]);
      editor.focus();
    },
    focus: () => editor.focus(),
    revealLocation: (lineNumber: number, column: number) => {
      const position = { lineNumber, column };
      editor.setPosition(position);
      editor.revealPositionInCenter(position);
      editor.focus();
    },
    setModelMarkers: (diagnostics: readonly LspDiagnostic[]) => {
      monaco.editor.setModelMarkers(
        model,
        LEAN_LANGUAGE_ID,
        diagnostics.map((diagnostic) => ({
          severity: severityOf(diagnostic.severity),
          message: diagnostic.message,
          source: diagnostic.source ?? 'Lean',
          startLineNumber: diagnostic.range.start.line + 1,
          startColumn: diagnostic.range.start.character + 1,
          endLineNumber: diagnostic.range.end.line + 1,
          endColumn: diagnostic.range.end.character + 1,
        })),
      );
    },
    saveDraftNow,
    dispose: () => {
      disposed = true;
      saveDraftNow();
      for (const cleanup of cleanups) cleanup();
      for (const disposable of disposables) disposable.dispose();
      model.dispose();
      editor.dispose();
    },
  };
};
