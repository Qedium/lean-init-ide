import type { CoreMessages, Locale } from '../i18n/core';
import { docSuffixFor } from '../i18n/locale-meta';
import { LESSON_CATALOG } from '../i18n/lessons';
import runtimeManifest from '../../config/lean4-runtime.json';
import { REPO_URL } from '../site/feedback';
import { QUICK_SYMBOLS } from '../lean/lean-abbreviations';
import { PLAYGROUND_TEMPLATES } from '../views/playground-templates';
import type { LeanPanelVariant } from '../runtime/lean-recovery';
import { getRuntimeVersionInfo } from '../runtime/runtime-version';
import { buttonClass, ghostButtonClass, toolbarButtonClass } from './ui';

const runtimeLabel = `${runtimeManifest.runtime.replace(/ Init$/, '')} · WebAssembly · Init + Std + Batteries + Mathlib 4`;
const defaultRuntimeBadge = getRuntimeVersionInfo('wasm32').badge;

export type { LeanPanelVariant };

export const panelClass = (compact: boolean) =>
  `flex min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-panel ${
    compact ? 'max-h-[150px]' : 'max-[1024px]:max-h-[320px]'
  }`;

export const panelHeadingClass =
  'm-0 flex items-center justify-between gap-2 border-b border-line px-3.5 py-[11px] text-xs font-[650] uppercase tracking-[0.07em] text-muted';

export const pillClass =
  'inline-block h-9 min-w-[84px] max-w-[240px] truncate rounded-full border border-line px-3.5 text-center text-[13px] leading-[34px] text-muted min-[1025px]:flex-none min-[1025px]:w-auto min-[1025px]:min-w-[116px] min-[1025px]:max-w-[240px] data-[state=loading]:border-warn/45 data-[state=loading]:text-warn data-[state=ready]:border-ok/45 data-[state=ready]:text-ok data-[state=error]:border-err/45 data-[state=error]:text-err';

export const mutedItemClass = 'mb-1 px-2 py-2 text-[13px] text-muted';

export const diagnosticClass =
  'grid w-full [font:inherit] cursor-pointer grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-2 rounded-lg border border-line bg-transparent px-2 py-[7px] text-left text-fg hover:border-line-strong hover:bg-panel-soft';

/** LSP severity：1 错误、2 警告、3 信息、4 提示；#eval / #check 的输出属于 3。 */
export const diagnosticLocationClass = (severity?: number) =>
  `whitespace-nowrap font-mono text-xs leading-normal ${
    severity === 2
      ? 'text-warn'
      : severity === 1 || severity === undefined
        ? 'text-err'
        : 'text-accent'
  }`;

export const diagnosticBadgeClass = (severity?: number) =>
  `whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-[650] leading-none ${
    severity === 2
      ? 'border-warn/40 bg-warn/10 text-warn'
      : severity === 1 || severity === undefined
        ? 'border-err/40 bg-err/10 text-err'
        : 'border-accent/40 bg-accent-soft text-accent'
  }`;

export const diagnosticMessageClass =
  'min-w-0 break-words [overflow-wrap:anywhere] text-[13px] leading-normal';

/**
 * 编辑器主包异步加载失败时替换占位层，给出明确错误与重试按钮，
 * 避免用户只看到空白或卡在无限加载态。
 */
export const showEditorLoadFailure = (
  host: HTMLElement,
  t: CoreMessages['playground'],
  onRetry: () => void,
): void => {
  const statusEl = host.querySelector<HTMLElement>('[data-role="status"]');
  if (statusEl) {
    statusEl.textContent = t.statusError(t.editorLoadFailed);
    statusEl.dataset.state = 'error';
  }
  const loadingEl = host.querySelector<HTMLElement>('[data-role="editor-loading"]');
  if (!loadingEl) return;
  loadingEl.setAttribute('aria-busy', 'false');
  loadingEl.replaceChildren();

  const card = document.createElement('div');
  card.className =
    'm-auto flex max-w-[320px] flex-col items-center gap-3 rounded-xl border border-err/45 bg-panel px-5 py-4 text-center shadow-[var(--shadow)]';
  const text = document.createElement('p');
  text.className = 'm-0 text-[13px] leading-relaxed text-err';
  text.textContent = t.editorLoadFailed;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.dataset.role = 'retry-editor';
  retry.className = buttonClass;
  retry.textContent = t.retryLoad;
  retry.addEventListener('click', onRetry, { once: true });
  card.append(text, retry);
  loadingEl.append(card);
};

/**
 * 故障告警顶层插槽：不嵌套在任何可折叠面板里，避免 compact 限高或隐藏 Diagnostics
 * 时把加载失败/崩溃恢复操作一并截断。
 */
export const renderAlertSlot = (t: CoreMessages['playground']) => `
  <div data-role="alert-slot" data-nosnippet class="shrink-0">
    <div
      data-role="load-failure"
      hidden
      role="alert"
      class="mx-2 mt-2 rounded-lg border border-err/45 bg-err/10 px-2.5 py-2 text-[12.5px] leading-normal"
    >
      <p data-role="load-failure-title" class="m-0 font-[650] text-err"></p>
      <p data-role="load-failure-detail" class="mt-1 mb-2 text-xs leading-normal text-muted"></p>
      <p data-role="load-failure-error" class="m-0 mb-2 break-words font-mono text-xs leading-normal text-muted"></p>
      <div data-role="load-failure-actions" class="flex flex-wrap gap-2">
        <button class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg bg-accent px-3 py-1.5 text-xs font-[650] text-accent-contrast disabled:cursor-progress disabled:opacity-55" type="button" data-role="retry-load">${t.retryLoad}</button>
        <button class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg bg-accent px-3 py-1.5 text-xs font-[650] text-accent-contrast" type="button" data-role="reload-page" hidden>${t.reloadPage}</button>
        <button class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg border border-warn/50 bg-warn/10 px-3 py-1.5 text-xs font-[650] text-fg hover:bg-warn/20 disabled:cursor-progress disabled:opacity-55" type="button" data-role="load-failure-clear-cache">${t.clearCacheAction}</button>
        <button class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:text-fg" type="button" data-role="load-failure-export-diagnostics">${t.exportDiagnostics}</button>
      </div>
    </div>
    <div
      data-role="crash"
      hidden
      role="alert"
      class="mx-2 mt-2 rounded-lg border border-err/45 bg-err/10 px-2.5 py-2 text-[12.5px] leading-normal"
    >
      <p data-role="crash-title" class="m-0 font-[650] text-err"></p>
      <p data-role="crash-detail" class="mt-1 mb-2 text-xs leading-normal text-muted"></p>
      <div class="flex flex-wrap gap-2">
        <button class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg bg-accent px-3 py-1.5 text-xs font-[650] text-accent-contrast disabled:cursor-progress disabled:opacity-55" type="button" data-role="crash-restart">${t.restartLean}</button>
        <button class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg border border-warn/50 bg-warn/10 px-3 py-1.5 text-xs font-[650] text-fg hover:bg-warn/20 disabled:cursor-progress disabled:opacity-55" type="button" data-role="crash-release-libs" hidden>${t.crashReleaseLibraries}</button>
        <button class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg border border-warn/50 bg-warn/10 px-3 py-1.5 text-xs font-[650] text-fg hover:bg-warn/20 disabled:cursor-progress disabled:opacity-55" type="button" data-role="crash-clear-cache">${t.clearCacheAction}</button>
        <button class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:text-fg" type="button" data-role="crash-copy">${t.copyError}</button>
        <button class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg border border-line px-3 py-1.5 text-xs text-muted hover:text-fg" type="button" data-role="crash-export-diagnostics">${t.exportDiagnostics}</button>
      </div>
    </div>
  </div>`;

const renderWorkspace = (t: CoreMessages['playground'], compact: boolean) => `
  <div
    data-role="workspace"
    class="${
      compact
        ? 'flex min-h-0 flex-1 flex-col gap-2 p-2.5'
        : 'grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_6px_clamp(320px,32vw,380px)] gap-4 px-[clamp(16px,4vw,40px)] py-4 max-[1024px]:grid-cols-1'
    }"
  >
    <div
      class="sr-only"
      data-role="live-announcer"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    ></div>
    <section
      ${compact ? 'data-role="editor-wrap" style="flex:0 0 45%"' : ''}
      class="${
        compact
          ? 'relative flex min-h-[130px] flex-col overflow-hidden rounded-xl border border-line bg-editor-bg'
          : 'relative flex h-full min-h-[420px] flex-col overflow-hidden rounded-xl border border-line bg-editor-bg max-[1024px]:h-[52svh] max-[1024px]:min-h-[360px]'
      }"
    >
      ${
        compact
          ? ''
          : `<div data-role="mobile-actions" data-nosnippet class="hidden max-[1024px]:flex touch:flex shrink-0 items-center gap-1.5 border-b border-line bg-panel-soft px-2 py-1.5">
               <button type="button" class="${toolbarButtonClass}" data-role="select-all">${t.selectAll}</button>
               <button type="button" class="${toolbarButtonClass}" data-role="copy-selection" disabled>${t.copySelection}</button>
               <button type="button" class="${toolbarButtonClass}" data-role="paste">${t.paste}</button>
               <span data-role="clip-hint" role="status" aria-live="polite" class="ml-1 min-w-0 truncate text-xs text-muted"></span>
             </div>`
      }
      <div class="relative min-h-0 flex-1 overflow-hidden" data-role="editor">
        <div
          data-role="editor-loading"
          data-nosnippet
          role="status"
          aria-live="polite"
          aria-busy="true"
          class="absolute inset-0 flex flex-col justify-between bg-panel-soft p-4"
        >
          <div class="flex flex-col gap-3 animate-pulse" aria-hidden="true">
            <span class="h-2.5 w-2/5 rounded bg-line-strong/70"></span>
            <span class="h-2.5 w-3/5 rounded bg-line-strong/55"></span>
            <span class="h-2.5 w-1/2 rounded bg-line-strong/45"></span>
            <span class="h-2.5 w-2/3 rounded bg-line-strong/35"></span>
          </div>
          <div class="m-auto flex max-w-[280px] flex-col items-center gap-2 rounded-xl border border-line bg-panel px-5 py-4 text-center shadow-[var(--shadow)]">
            <span
              class="size-5 animate-spin rounded-full border-2 border-line border-t-accent"
              aria-hidden="true"
            ></span>
            <span data-role="editor-loading-text" class="text-[13px] font-[650] text-fg">${t.editorLoading}</span>
            <span class="text-xs text-muted">${t.editorLoadingHint}</span>
          </div>
          <div class="h-6" aria-hidden="true"></div>
        </div>
      </div>
    </section>
    ${
      compact
        ? `<div
             data-role="resize"
             role="separator"
             tabindex="0"
             aria-label="${t.resizeHint}"
             aria-orientation="horizontal"
             aria-valuemin="20"
             aria-valuemax="70"
             aria-valuenow="45"
             title="${t.resizeHint}"
             class="group flex h-3 shrink-0 cursor-row-resize touch-none items-center justify-center"
           ><span class="h-[3px] w-12 rounded-full bg-line transition-colors group-hover:bg-accent"></span></div>`
        : `<div
             data-role="split"
             role="separator"
             tabindex="0"
             aria-label="${t.splitHint}"
             aria-orientation="vertical"
             aria-valuemin="300"
             aria-valuemax="800"
             aria-valuenow="380"
             title="${t.splitHint}"
             class="flex cursor-col-resize touch-none items-center justify-center max-[1024px]:hidden"
           ><span class="h-12 w-[3px] rounded-full bg-line transition-colors hover:bg-accent"></span></div>`
    }
    <aside
      data-role="aside"
      class="${
        compact
          ? 'contents'
          : 'flex h-full min-h-0 flex-col gap-1.5 max-[1024px]:h-auto max-[1024px]:gap-4 min-[1025px]:min-h-[420px]'
      }"
    >
      <section data-panel="goal" aria-labelledby="lean-goal-title" class="${panelClass(compact)} shrink-0">
        <h2 id="lean-goal-title" class="${panelHeadingClass}">${t.goalTitle}</h2>
        <div
          data-role="goal-statement"
          hidden
          class="truncate border-b border-line px-3.5 py-1.5 font-mono text-xs leading-[1.5] text-muted"
        ></div>
        <pre
          data-role="goal"
          class="m-0 overflow-auto whitespace-pre-wrap break-words px-3.5 py-3 font-mono text-[13px] leading-[1.6] text-fg ${
            compact ? 'max-h-[64px]' : 'max-h-[170px]'
          }"
        >${t.goalPlaceholder}</pre>
      </section>
      ${
        compact
          ? ''
          : `<div
               data-role="aside-split-goal"
               role="separator"
               tabindex="0"
               aria-label="${t.resizeHint}"
               aria-orientation="horizontal"
               aria-valuemin="88"
               aria-valuemax="480"
               aria-valuenow="140"
               title="${t.resizeHint}"
               class="group flex h-2.5 shrink-0 cursor-row-resize touch-none items-center justify-center max-[1024px]:hidden"
             ><span class="h-[3px] w-12 rounded-full bg-line transition-colors group-hover:bg-accent"></span></div>`
      }
      <section data-panel="diagnostics" aria-labelledby="lean-diagnostics-title" class="${panelClass(compact)} min-h-0 flex-1">
        <h2 id="lean-diagnostics-title" class="${panelHeadingClass}">${t.diagnosticsTitle} <span data-role="count" class="min-w-6 rounded-full bg-panel-soft px-[7px] py-px text-center text-xs text-fg">0</span></h2>
        <div
          data-role="run-ok"
          hidden
          role="status"
          aria-live="polite"
          class="sr-only"
        >
          <span aria-hidden="true">✓</span>
          <span>
            <strong data-role="run-ok-title"></strong>
            <span data-role="run-ok-detail"></span>
          </span>
        </div>
        <ul data-role="diagnostics" aria-label="${t.diagnosticsTitle}" class="m-0 min-h-0 flex-1 list-none overflow-y-auto overflow-x-hidden p-2 max-[1024px]:max-h-[280px]">
          <li class="${mutedItemClass}">${t.diagnosticsPlaceholder}</li>
        </ul>
      </section>
      ${
        compact
          ? ''
          : `<div
               data-role="aside-split-log"
               role="separator"
               tabindex="0"
               aria-label="${t.resizeHint}"
               aria-orientation="horizontal"
               aria-valuemin="88"
               aria-valuemax="480"
               aria-valuenow="180"
               title="${t.resizeHint}"
               class="group flex h-2.5 shrink-0 cursor-row-resize touch-none items-center justify-center max-[1024px]:hidden"
             ><span class="h-[3px] w-12 rounded-full bg-line transition-colors group-hover:bg-accent"></span></div>`
      }
      ${
        compact
          ? `<details data-panel="log" class="${panelClass(true)} shrink-0">
               <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer list-none items-center justify-between gap-2 border-b border-line px-3.5 py-[9px] text-xs font-[650] uppercase tracking-[0.07em] text-muted select-none">${t.logTitle}<span class="text-xs font-normal normal-case tracking-normal">${t.expand}</span></summary>
               <div data-role="log-actions" data-nosnippet class="flex items-center justify-end gap-1.5 border-b border-line px-3.5 py-1.5">
                 <button type="button" data-role="log-copy" class="inline-flex min-h-7 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center justify-center rounded-md border border-line bg-transparent px-2 py-0.5 text-[11px] font-normal normal-case tracking-normal text-muted transition hover:border-line-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-45" aria-label="${t.logCopy}" disabled>${t.logCopy}</button>
                 <button type="button" data-role="log-clear" class="inline-flex min-h-7 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center justify-center rounded-md border border-line bg-transparent px-2 py-0.5 text-[11px] font-normal normal-case tracking-normal text-muted transition hover:border-line-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-45" aria-label="${t.logClear}" disabled>${t.logClear}</button>
               </div>
               <pre data-role="log" class="m-0 max-h-[140px] overflow-auto whitespace-pre-wrap break-words px-3.5 py-2.5 font-mono text-xs leading-[1.65] text-muted"></pre>
             </details>`
          : `<section data-panel="log" aria-labelledby="lean-log-title" class="${panelClass(false)} shrink-0 max-h-[220px]">
               <div class="${panelHeadingClass} py-[7px]">
                 <h2 id="lean-log-title" class="m-0 text-xs font-[650] uppercase tracking-[0.07em] text-muted">${t.logTitle}</h2>
                 <div data-role="log-actions" data-nosnippet class="flex shrink-0 items-center gap-1.5">
                   <button type="button" data-role="log-copy" class="inline-flex min-h-7 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center justify-center rounded-md border border-line bg-transparent px-2 py-0.5 text-[11px] font-normal normal-case tracking-normal text-muted transition hover:border-line-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-45" aria-label="${t.logCopy}" disabled>${t.logCopy}</button>
                   <button type="button" data-role="log-clear" class="inline-flex min-h-7 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center justify-center rounded-md border border-line bg-transparent px-2 py-0.5 text-[11px] font-normal normal-case tracking-normal text-muted transition hover:border-line-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-45" aria-label="${t.logClear}" disabled>${t.logClear}</button>
                 </div>
               </div>
               <pre data-role="log" class="m-0 min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words px-3.5 py-3 font-mono text-xs leading-[1.65] text-muted max-h-[180px]"></pre>
             </section>`
      }
    </aside>
  </div>
`;

export type LeanMarkupOptions = {
  /**
   * 挑战详情页自己渲染题目标题，这里关掉面板自带的 H1 区，
   * 只保留状态、启动与面板菜单，避免一页出现两个 H1。
   */
  heading?: boolean;
  /** 挑战详情页顶部已有独立分享入口，隐藏编辑器工具栏重复的分享按钮。 */
  hideShare?: boolean;
  /** 为 true 时跳过内部 alert-slot，交由页面顶层告警容器承载（例如单步模式）。 */
  omitAlertSlot?: boolean;
  /** 在独立 Playground 工具栏渲染紧凑的「示例 ▾」下拉菜单（lesson/challenge/compact 模式下隐藏）。 */
  showExamples?: boolean;
};

const renderProgressStrip = (t: CoreMessages['playground'], compact: boolean) => `
  <div
    data-role="progress-strip"
    hidden
    role="status"
    aria-live="polite"
    class="shrink-0 border-b border-line bg-panel-soft ${compact ? 'px-3 py-1.5' : 'gutter-x py-1.5'}"
  >
    <div class="flex items-center justify-between gap-2 text-xs">
      <div class="flex min-w-0 items-center gap-2">
        <span data-role="progress-arch" class="shrink-0 rounded border border-line bg-panel px-1.5 py-0.5 font-mono text-[10px] font-[650] uppercase text-accent">wasm32</span>
        <span data-role="progress-label" class="min-w-0 truncate text-fg">${t.statusLoading}</span>
      </div>
      <span data-role="progress-bytes" class="shrink-0 font-mono text-[11px] tabular-nums text-muted"></span>
    </div>
    <div class="mt-1 h-[3px] w-full overflow-hidden rounded-full bg-line/70" aria-hidden="true">
      <div data-role="bar" class="h-full w-0 bg-[linear-gradient(90deg,var(--accent),var(--ok))] transition-[width] duration-[250ms] ease-out"></div>
    </div>
  </div>`;

const renderMathlibSwitchBanner = (t: CoreMessages['playground']) => `
  <div
    data-role="mathlib-switch-banner"
    data-nosnippet
    hidden
    role="note"
    class="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-warn/40 bg-warn/10 gutter-x py-2 text-xs text-fg"
  >
    <span class="min-w-0">${t.mathlibSwitchBanner}</span>
    <button
      type="button"
      data-role="mathlib-switch-btn"
      class="inline-flex min-h-8 max-[1024px]:min-h-11 touch:min-h-11 shrink-0 cursor-pointer items-center rounded-lg bg-accent px-3 py-1 text-xs font-[650] text-accent-contrast hover:opacity-90"
    >${t.mathlibSwitchAction}</button>
  </div>`;

export const renderLeanMarkup = (
  locale: Locale,
  variant: LeanPanelVariant,
  t: CoreMessages['playground'],
  lessonSlug?: string,
  options: LeanMarkupOptions = {},
) => {
  const compact = variant === 'compact';
  const status = `<span class="${pillClass} ${
    compact
      ? 'shrink-0'
      : 'max-[640px]:order-last max-[640px]:basis-full max-[640px]:max-w-none min-[641px]:max-[1024px]:flex-1 min-[641px]:max-[1024px]:basis-0'
  }" data-role="status" role="status" aria-live="polite">${t.statusIdle}</span>`;
  const start = `<button class="${buttonClass} max-[400px]:px-3" type="button" data-role="start">${t.start}</button>`;

  const panelToggle = (key: string, label: string) => `
    <label class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-[13px] hover:bg-panel-soft">
      <input type="checkbox" data-panel-toggle="${key}" checked class="size-4 accent-[var(--accent)]" />
      <span>${label}</span>
    </label>`;

  const panelsMenu = (iconOnly: boolean) => `
    <details class="relative shrink-0" data-role="panels">
      <summary
        class="${
          iconOnly
            ? 'flex size-9 max-[1024px]:size-11 touch:size-11 cursor-pointer list-none items-center justify-center rounded-lg border border-line text-muted hover:text-fg'
            : `${ghostButtonClass} cursor-pointer list-none`
        }"
        title="${t.panelsTitle}"${iconOnly ? ` aria-label="${t.panelsTitle}"` : ''}
      >
        ${
          iconOnly
            ? `<svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 3.5h10M2 7h10M2 10.5h10"/></svg>`
            : `${t.panelsTitle}
               <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 3.5 5 6.5 8 3.5"/></svg>`
        }
      </summary>
      <div data-role="menu-popover" class="absolute right-0 top-[calc(100%+6px)] z-20 w-[min(176px,calc(100vw-24px))] max-h-[calc(100svh-160px)] overflow-y-auto overscroll-contain rounded-xl border border-line bg-panel p-2 shadow-[var(--shadow)]">
        <p class="m-0 mb-1 px-1.5 text-xs uppercase tracking-[0.08em] text-muted">${t.showPanels}</p>
        ${panelToggle('goal', t.goalTitle)}
        ${panelToggle('diagnostics', t.diagnosticsTitle)}
        ${panelToggle('log', t.logTitle)}
      </div>
    </details>`;

  const examplesMenu = () => `
    <details class="relative shrink-0" data-role="examples">
      <summary class="${ghostButtonClass} border-line-strong bg-panel-soft/70 text-fg cursor-pointer list-none" title="${t.templatesTitle}">
        ${t.examplesTitle}
        <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 3.5 5 6.5 8 3.5"/></svg>
      </summary>
      <div data-role="menu-popover" class="absolute left-0 top-[calc(100%+6px)] z-20 w-[min(368px,calc(100vw-24px))] max-h-[calc(100svh-160px)] overflow-y-auto overscroll-contain rounded-xl border border-line bg-panel p-2 shadow-[var(--shadow)]">
        <p class="m-0 mb-1.5 px-1.5 text-xs font-[650] uppercase tracking-[0.06em] text-muted">${t.templatesTitle}</p>
        <div class="flex flex-col gap-1">
          ${PLAYGROUND_TEMPLATES.map(
            (tpl) => `
          <button
            type="button"
            data-template-id="${tpl.id}"
            aria-pressed="false"
            class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 w-full cursor-pointer flex-col items-start gap-0.5 rounded-lg border border-transparent px-2 py-1.5 text-left text-xs text-fg transition hover:border-line hover:bg-panel-soft aria-pressed:border-accent aria-pressed:bg-accent-soft"
          >
            <span class="flex w-full items-start justify-between gap-2">
              <span class="font-[650] leading-snug">${tpl.title[locale]}</span>
              <span class="shrink-0 rounded bg-panel-soft px-1.5 py-0.5 font-mono text-[10px] text-muted">${tpl.badge}</span>
            </span>
            <span class="text-[11px] leading-snug text-muted">${tpl.summary[locale]}</span>
          </button>`,
          ).join('')}
        </div>
      </div>
    </details>`;

  const runtimeMenu = () => `
    <details class="relative shrink-0" data-role="runtime-arch">
      <summary class="${ghostButtonClass} cursor-pointer list-none" title="${t.advancedTitle}">
        ${t.advancedTitle}
        <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M2 3.5 5 6.5 8 3.5"/></svg>
      </summary>
      <div data-role="menu-popover" class="absolute left-0 top-[calc(100%+6px)] z-20 w-[min(288px,calc(100vw-24px))] max-h-[calc(100svh-160px)] overflow-y-auto overscroll-contain rounded-xl border border-line bg-panel p-2.5 shadow-[var(--shadow)]">
        <!-- 运行时切换折叠在高级设置里，默认使用轻量的 wasm32 -->
        <p data-role="runtime-arch-label" class="m-0 mb-1.5 px-1 text-xs font-[650] uppercase tracking-[0.06em] text-muted">${t.runtimeTitle}: wasm32</p>
        <!-- 运行时与内存档位说明：wasm32 默认轻量，wasm64 支持 64 位线性内存与全量 Mathlib 4 -->
        <div role="note" class="mb-2 rounded-lg border border-warn/45 bg-warn/10 px-2.5 py-2 text-xs leading-relaxed text-fg">
          ${t.runtimeExperimentalWarning}
        </div>
        <div class="flex flex-col gap-1" role="radiogroup" aria-label="${t.runtimeTitle}">
          <button
            type="button"
            role="radio"
            aria-checked="true"
            data-runtime-arch="wasm32"
            data-active="true"
            class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 w-full cursor-pointer items-center justify-between rounded-md border border-line px-2 py-1.5 text-left text-xs text-fg hover:bg-panel-soft data-[active=true]:border-accent data-[active=true]:bg-accent/10 data-[active=true]:font-[650]"
          >${t.runtimeWasm32}</button>
          <button
            type="button"
            role="radio"
            aria-checked="false"
            data-runtime-arch="wasm64"
            data-active="false"
            class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 w-full cursor-pointer items-center justify-between rounded-md border border-line px-2 py-1.5 text-left text-xs text-fg hover:bg-panel-soft disabled:cursor-not-allowed disabled:opacity-50 data-[active=true]:border-warn data-[active=true]:bg-warn/10 data-[active=true]:font-[650]"
          >${t.runtimeWasm64}</button>
        </div>
        <p data-role="runtime-arch-note" class="m-0 mt-2 px-1 text-xs leading-normal text-muted"></p>
        <div class="mt-2.5 border-t border-line pt-2.5">
          <p class="m-0 mb-1 px-1 text-xs font-[650] uppercase tracking-[0.06em] text-muted">${t.mountedLibrariesTitle}</p>
          <p data-role="mounted-libraries" class="m-0 mb-2 px-1 text-xs leading-normal text-fg">${t.mountedLibrariesEmpty}</p>
          <button
            type="button"
            data-role="release-all-libraries"
            disabled
            class="${toolbarButtonClass} w-full"
          >${t.libraryReleaseAll}</button>
          <p class="m-0 mt-1.5 px-1 text-[11px] leading-normal text-muted">${t.libraryAutoHint}</p>
          <a class="mt-1 inline-flex min-h-7 max-[1024px]:min-h-11 touch:min-h-11 items-center px-1 text-[11px] leading-normal text-accent no-underline hover:underline" href="${REPO_URL}/blob/main/docs/MATHLIB-SUBSET${docSuffixFor(locale)}.md" target="_blank" rel="noreferrer">${t.librariesScope}</a>
        </div>
      </div>
    </details>`;

  if (!compact) {
    const heading = options.heading !== false;
    const seoFacts = heading
      ? `<p data-role="seo-facts" data-embed-hide class="mb-0 border-t border-line gutter-x py-2.5 text-xs leading-relaxed text-muted">
          ${t.facts(LESSON_CATALOG.length)}
          <a class="inline-flex min-h-7 max-[1024px]:min-h-11 touch:min-h-11 items-center text-accent no-underline hover:underline" href="${REPO_URL}" target="_blank" rel="noreferrer">${t.factsRepo}</a>
        </p>`
      : '';
    return `
      <section data-ssr-markup="full" class="flex min-h-[calc(100svh-61px)] flex-col min-[1025px]:h-[calc(100svh-61px)] min-[1025px]:overflow-hidden max-[1024px]:min-h-0">
        ${
          heading
            ? `<div
          class="flex items-center justify-between gap-4 border-b border-line gutter-x py-2.5 max-[1024px]:flex-col max-[1024px]:items-start max-[1024px]:gap-2.5"
        >
          <div data-embed-hide class="flex min-w-0 flex-1 max-w-[540px] flex-col gap-2.5">
            <div class="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <p class="m-0 text-xs uppercase tracking-[0.12em] text-accent">${runtimeLabel}</p>
              <span data-role="runtime-version-badge" data-nosnippet class="inline-flex items-center rounded-full border border-accent/35 bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-medium leading-none text-accent">${defaultRuntimeBadge}</span>
            </div>
            <h1 class="m-0 text-[clamp(18px,2.2vw,24px)] font-bold leading-tight">${t.title}</h1>
          </div>
          <div data-nosnippet class="flex shrink-0 max-w-full flex-wrap items-center gap-2 min-[1025px]:justify-end max-[1024px]:w-full max-[1024px]:justify-between">${runtimeMenu()}${panelsMenu(false)}${status}${start}</div>
        </div>`
            : `<div data-nosnippet class="flex flex-wrap items-center justify-end gap-2 border-b border-line gutter-x py-2">${runtimeMenu()}${panelsMenu(false)}${status}${start}</div>`
        }
        ${renderProgressStrip(t, false)}
        ${options.omitAlertSlot ? '' : renderAlertSlot(t)}
        <div data-nosnippet class="flex flex-wrap items-center gap-2 border-b border-line gutter-x py-2">
          ${
            lessonSlug
              ? `<a class="${ghostButtonClass}" href="/${locale}/learn/${encodeURIComponent(lessonSlug)}">← ${t.backToLesson}</a>`
              : ''
          }
          ${options.showExamples ? examplesMenu() : ''}
          <button class="${ghostButtonClass} data-[armed=true]:border-err/60 data-[armed=true]:bg-err/10 data-[armed=true]:text-err" type="button" data-role="reset">${t.resetCode}</button>
          <span data-role="toolbar-divider" aria-hidden="true" class="mx-0.5 hidden h-5 w-px bg-line sm:inline-block"></span>
          <button class="${ghostButtonClass}" type="button" data-role="export">${t.exportCode}</button>
          <button class="${ghostButtonClass}" type="button" data-role="import">${t.importCode}</button>
          <input type="file" accept=".lean,.txt,text/plain" data-role="import-input" hidden />
          ${options.hideShare ? '' : `<button class="${ghostButtonClass}" type="button" data-role="share">${t.shareCode}</button>`}
          <span data-role="toolbar-divider" aria-hidden="true" class="mx-0.5 hidden h-5 w-px bg-line sm:inline-block"></span>
          <button class="${ghostButtonClass}" type="button" data-role="symbols-toggle" aria-expanded="false" aria-controls="lean-symbols-bar" title="${t.symbolsHint}">${t.symbolsTitle}</button>
          ${options.hideShare ? '' : '<span data-role="share-status" role="status" aria-live="polite" class="text-xs text-muted"></span>'}
          <span data-role="passed" hidden class="ml-auto inline-flex items-center gap-1.5 rounded-full border border-ok/45 bg-ok/10 px-3 py-1 text-xs font-[650] text-ok">✓ ${t.lessonPassed}</span>
        </div>
        ${renderMathlibSwitchBanner(t)}
        <div
          id="lean-symbols-bar"
          data-role="symbols-bar"
          data-nosnippet
          hidden
          class="flex flex-wrap items-center gap-1 border-b border-line bg-panel-soft gutter-x py-1.5"
          aria-label="${t.symbolsHint}"
        >
          ${QUICK_SYMBOLS.map(
            ({ symbol, abbr }) =>
              `<button type="button" class="inline-flex min-h-8 min-w-8 max-[1024px]:min-h-11 max-[1024px]:min-w-11 touch:min-h-11 touch:min-w-11 cursor-pointer items-center justify-center rounded-md border border-line bg-panel px-2 py-0.5 font-mono text-sm text-fg hover:border-line-strong hover:bg-panel-soft" data-insert-symbol="${symbol}" title="\\${abbr}" aria-label="${t.symbolsTitle}: ${symbol} (\\${abbr})">${symbol}</button>`,
          ).join('')}
        </div>
        ${renderWorkspace(t, false)}
      </section>
      ${seoFacts}
    `;
  }

  return `
    <section data-ssr-markup="compact" class="flex h-full flex-col overflow-hidden rounded-[14px] border border-line bg-panel">
      <div class="flex items-center justify-between gap-3 border-b border-line px-3.5 py-2.5">
        <div class="flex min-w-0 flex-col">
          <span class="m-0 truncate text-xs uppercase tracking-[0.12em] text-accent">Lean 4 · WASM</span>
          <strong class="truncate text-sm">${t.title}</strong>
        </div>
        <div class="flex shrink-0 items-center gap-2">${status}${panelsMenu(true)}${start}</div>
      </div>
      ${renderProgressStrip(t, true)}
      ${options.omitAlertSlot ? '' : renderAlertSlot(t)}
      ${renderWorkspace(t, true)}
      <div class="shrink-0 px-3.5 pb-3 pt-1.5 text-right text-xs">
        <a class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 items-center text-muted no-underline hover:text-accent" href="/${locale}/playground">${t.openFull}</a>
      </div>
    </section>
  `;
};
