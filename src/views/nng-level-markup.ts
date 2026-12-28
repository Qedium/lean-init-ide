/**
 * 自然数游戏单关 NNG4 风格纯静态/时间线标记渲染辅助：
 * - 将纯文本内联反引号 `` `code` `` 安全转为等宽 `<code>` 标签（先 HTML 转义再高亮，零 XSS）；
 * - 渲染 NNG4 标志性 Proof Timeline（初始 Goal 卡片 → 已通过步骤胶囊 + 跳回按钮 → 收缩后的 Active Goal 卡片 → 通关绿卡）；
 * - 渲染右侧 clickable Tactics 战术区、已解锁定理卡片与胜利解锁条目。
 */
import { buttonClass, ghostButtonClass } from '../components/ui';
import type { Locale } from '../i18n/core';
import { nngMessagesFor, type NngMessages } from '../i18n/nng';
import type { GoalDisplayMode } from '../games/nng-goal-translator';
import { getLemmaDoc } from '../games/nng-lemma-docs';
import type { GameLevelEntry } from '../games/nng-level-types';
import type { StepCompletionItem } from '../games/nng-step-autocomplete';
import { groupInventoryLemmas, type InventoryInspectorDoc } from '../games/nng-tactic-docs';
import type { TimelineEntry } from '../games/nng-typewriter';
import { escapeHtml } from './html';
import { renderGameMarkdown, renderInlineCode } from './game-markdown';
import { renderGoalCard } from './nng-goal-markup';

export { renderGameMarkdown, renderInlineCode, renderGoalCard };

export const TACTIC_PILL_INACTIVE_CLASS =
  'min-h-8 cursor-pointer rounded-full border border-accent/40 bg-accent-soft px-3 py-1 font-mono text-[13.5px] font-semibold text-accent transition hover:border-accent hover:bg-accent hover:text-bg max-[1024px]:min-h-11 max-[1024px]:min-w-11 touch:min-h-11 touch:min-w-11';
export const TACTIC_PILL_ACTIVE_CLASS =
  'min-h-8 cursor-pointer rounded-full border border-accent bg-accent px-3 py-1 font-mono text-[13.5px] font-bold text-bg shadow-sm transition max-[1024px]:min-h-11 max-[1024px]:min-w-11 touch:min-h-11 touch:min-w-11';
export const LEMMA_PILL_INACTIVE_CLASS =
  'min-h-8 cursor-pointer rounded-full border border-line bg-panel-soft px-2.5 py-1 font-mono text-[13px] font-semibold text-fg transition hover:border-accent hover:bg-accent-soft hover:text-accent max-[1024px]:min-h-11 touch:min-h-11';
export const LEMMA_PILL_ACTIVE_CLASS =
  'min-h-8 cursor-pointer rounded-full border border-accent bg-accent px-2.5 py-1 font-mono text-[13px] font-bold text-bg shadow-sm transition max-[1024px]:min-h-11 touch:min-h-11';

export type TimelineVictoryCta = {
  readonly href: string;
  readonly label: string;
  readonly isFinal: boolean;
};

export const renderUnlockLines = (locale: Locale, level: GameLevelEntry): string => {
  const g = nngMessagesFor(locale);
  const parts: string[] = [];
  for (const tactic of level.unlocksTactics) {
    parts.push(
      `<p class="m-0">${renderInlineCode(g.victory.unlockedTactic(tactic.name[locale], tactic.code))}</p>`,
    );
  }
  for (const theorem of level.unlocksTheorems) {
    parts.push(`<p class="m-0">${renderInlineCode(g.victory.unlockedLemma(theorem.name))}</p>`);
  }
  for (const definition of level.unlocksDefinitions) {
    parts.push(
      `<p class="m-0">${renderInlineCode(
        g.victory.unlockedDefinition(definition.name, definition.notation[locale]),
      )}</p>`,
    );
  }
  return parts.join('');
};

export const renderInventoryTactics = (level: GameLevelEntry): string =>
  level.allowedTactics
    .map((tac) => {
      const label = tac === 'rw_rev' ? 'rw [← ...]' : tac;
      return `
      <button
        type="button"
        data-nng-tactic="${escapeHtml(tac)}"
        aria-pressed="false"
        class="${TACTIC_PILL_INACTIVE_CLASS}"
      >${escapeHtml(label)}</button>`;
    })
    .join('');

/** 定理库标签：取定理名前缀（add / mul / pow / succ / le …），用于右侧快速过滤。 */
export const nngLemmaTags = (lemma: string): string[] => {
  const prefix = lemma.split('_')[0]?.trim();
  return prefix ? [prefix] : [];
};

export const renderInventoryFilter = (locale: Locale, level: GameLevelEntry): string => {
  if (level.unlockedLemmas.length === 0) return '';
  const g = nngMessagesFor(locale);
  const tags = [...new Set(level.unlockedLemmas.flatMap(nngLemmaTags))].sort();
  const tagButtons = tags
    .map(
      (tag) => `
      <button
        type="button"
        data-nng-lemma-tag="${escapeHtml(tag)}"
        aria-pressed="false"
        class="min-h-7 cursor-pointer rounded-full border border-line bg-panel-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-muted transition hover:border-accent hover:text-fg max-[1024px]:min-h-11 touch:min-h-11"
      >${escapeHtml(tag)}</button>`,
    )
    .join('');
  return `
    <div data-role="nng-lemma-filter" class="mb-2.5 flex flex-col gap-2">
      <input
        type="search"
        data-role="nng-lemma-search"
        autocomplete="off"
        spellcheck="false"
        placeholder="${escapeHtml(g.multiGame.inventorySearchPlaceholder)}"
        class="min-h-8 w-full rounded-lg border border-line bg-bg px-2.5 text-base text-fg focus:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 max-[1024px]:min-h-11 touch:min-h-11"
      />
      <div class="flex flex-wrap gap-1.5">
        <button
          type="button"
          data-nng-lemma-tag="all"
          aria-pressed="true"
          class="min-h-7 cursor-pointer rounded-full border border-accent/45 bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-bold text-accent transition max-[1024px]:min-h-11 touch:min-h-11"
        >${escapeHtml(g.multiGame.inventoryTagAll)}</button>
        ${tagButtons}
      </div>
    </div>`;
};

export const renderInventoryLemmas = (locale: Locale, level: GameLevelEntry): string => {
  if (level.unlockedLemmas.length === 0) {
    return '<p class="m-0 text-xs text-muted">—</p>';
  }
  const groups = groupInventoryLemmas(level.unlockedLemmas);
  const showGroupHeadings = groups.length > 1 || level.unlockedLemmas.length > 4;

  return groups
    .map((group) => {
      const pills = group.lemmas
        .map((lemma) => {
          const doc = getLemmaDoc(lemma);
          const tags = nngLemmaTags(lemma);
          const plainNote = doc.note[locale].replace(/`/g, '');
          const searchText = [lemma, doc.sig, plainNote, ...tags].join(' ').toLowerCase();
          return `
          <button
            type="button"
            data-nng-lemma="${escapeHtml(lemma)}"
            data-nng-lemma-card
            data-nng-lemma-tags="${escapeHtml(tags.join(' '))}"
            data-nng-lemma-search="${escapeHtml(searchText)}"
            aria-pressed="false"
            title="${escapeHtml(`${doc.sig} — ${plainNote}`)}"
            class="${LEMMA_PILL_INACTIVE_CLASS}"
          >${escapeHtml(lemma)}</button>`;
        })
        .join('');

      return `
      <div data-nng-lemma-group="${escapeHtml(group.key)}" class="flex flex-col gap-1.5">
        ${
          showGroupHeadings
            ? `<div class="text-[10px] font-bold uppercase tracking-[0.06em] text-muted">${escapeHtml(group.label[locale])}</div>`
            : ''
        }
        <div class="flex flex-wrap gap-1.5">${pills}</div>
      </div>`;
    })
    .join('');
};

/** 渲染右侧选中战术 / 定理时的「极简用法说明书」面板（含签名、示例与填入/执行按钮）。 */
export const renderInventoryDocPanel = (
  doc: InventoryInspectorDoc,
  locale: Locale,
  g: NngMessages,
  options: { actionsDisabled: boolean },
): string => {
  const badge = doc.kind === 'tactic' ? g.inventoryDoc.tacticBadge : g.inventoryDoc.lemmaBadge;
  const disabledAttr = options.actionsDisabled ? ' disabled' : '';

  const examplesHtml = doc.examples
    .map(
      (item) => `
      <li class="flex flex-col gap-0.5 rounded-lg border border-line bg-panel-soft px-2.5 py-2">
        <div class="flex items-center justify-between gap-2">
          <code class="font-mono text-[13.5px] font-bold text-accent">${escapeHtml(item.code)}</code>
          <button
            type="button"
            data-nng-doc-example="${escapeHtml(item.code)}"
            ${disabledAttr}
            class="min-h-9 max-[1024px]:min-h-11 touch:min-h-11 shrink-0 cursor-pointer rounded-md border border-line bg-panel px-2 py-0.5 text-[11.5px] font-semibold text-muted transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-45"
          >${escapeHtml(g.inventoryDoc.exampleInsertHint)}</button>
        </div>
        <span class="text-[13px] leading-snug text-muted">${renderInlineCode(item.note[locale])}</span>
      </li>`,
    )
    .join('');

  return `
    <div class="mb-2 flex items-start justify-between gap-2">
      <div class="flex min-w-0 flex-wrap items-center gap-1.5">
        <span class="rounded-full border border-accent/40 bg-accent-soft px-2 py-0.5 text-[10px] font-bold text-accent">${escapeHtml(badge)}</span>
        <span class="truncate font-mono text-xs font-bold text-fg">${escapeHtml(doc.title)}</span>
      </div>
      <button
        type="button"
        data-role="nng-doc-close"
        aria-label="${escapeHtml(g.inventoryDoc.closeLabel)}"
        class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line bg-panel-soft px-1.5 py-0.5 font-mono text-xs leading-none text-muted transition hover:border-accent hover:text-fg"
      >×</button>
    </div>
    <div class="mb-2 rounded-lg border border-line bg-bg px-2.5 py-2">
      <div class="mb-0.5 text-[11px] font-bold uppercase tracking-[0.06em] text-muted">${escapeHtml(g.inventoryDoc.signatureLabel)}</div>
      <code class="block whitespace-pre-wrap font-mono text-[13.5px] font-semibold text-accent">${escapeHtml(doc.signature)}</code>
    </div>
    <p class="mt-0 mb-2.5 text-[13.5px] leading-relaxed text-fg">${renderInlineCode(doc.summary[locale])}</p>
    <div class="mb-3">
      <div class="mb-1.5 text-[10px] font-bold uppercase tracking-[0.06em] text-muted">${escapeHtml(g.inventoryDoc.examplesLabel)}</div>
      <ul class="m-0 flex list-none flex-col gap-1.5 p-0">${examplesHtml}</ul>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        data-role="nng-doc-insert"
        ${disabledAttr}
        class="${buttonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-45"
      >${escapeHtml(g.inventoryDoc.insertButton)}</button>
      ${
        doc.runSnippet
          ? `<button
              type="button"
              data-role="nng-doc-run"
              ${disabledAttr}
              class="${ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-2.5 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-45"
            >${escapeHtml(g.inventoryDoc.runButton)}</button>`
          : ''
      }
    </div>`;
};

/** 右侧「本关新解锁」卡片：战术 / 定理 / 定义的上游 NNG4 文档。 */
export const renderNewUnlockCards = (locale: Locale, level: GameLevelEntry): string => {
  const g = nngMessagesFor(locale);
  const cards: string[] = [];
  for (const tactic of level.unlocksTactics) {
    if (tactic.hidden) continue;
    cards.push(`
      <details class="rounded-xl border border-line bg-panel-soft p-3">
        <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center font-mono text-xs font-bold text-accent">${escapeHtml(tactic.code)}</summary>
        <div class="mt-2 text-xs leading-relaxed text-fg">${renderGameMarkdown(tactic.doc[locale])}</div>
      </details>`);
  }
  for (const theorem of level.unlocksTheorems) {
    cards.push(`
      <details class="rounded-xl border border-line bg-panel-soft p-3">
        <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center font-mono text-xs font-bold text-fg">${escapeHtml(theorem.name)}</summary>
        <div class="mt-2 text-xs leading-relaxed text-fg">${renderGameMarkdown(theorem.doc[locale])}</div>
      </details>`);
  }
  for (const definition of level.unlocksDefinitions) {
    cards.push(`
      <details class="rounded-xl border border-line bg-panel-soft p-3">
        <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-xs font-bold text-fg">${escapeHtml(g.definitionLabel)} · ${escapeHtml(definition.name)} <span class="font-mono text-accent">${escapeHtml(definition.notation[locale])}</span></summary>
        <div class="mt-2 text-xs leading-relaxed text-fg">${renderGameMarkdown(definition.doc[locale])}</div>
      </details>`);
  }
  return cards.join('');
};

export type ProofTimelineRenderOptions = {
  readonly victoryCta?: TimelineVictoryCta;
  readonly viewedStep?: number;
  readonly locale?: Locale;
  readonly goalMode?: GoalDisplayMode;
};

const TAB_INACTIVE_CLASS =
  'inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 max-w-[200px] cursor-pointer items-center gap-1 rounded-full border border-line bg-panel-soft px-3 py-1 font-mono text-[13px] font-medium text-muted transition hover:border-accent hover:text-fg';
const TAB_ACTIVE_CLASS =
  'inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 max-w-[200px] cursor-pointer items-center gap-1 rounded-full border border-accent bg-accent px-3 py-1 font-mono text-[13px] font-bold text-bg shadow-sm transition';
const TAB_CLEARED_CLASS =
  'inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 max-w-[200px] cursor-pointer items-center gap-1 rounded-full border border-ok bg-ok/15 px-3 py-1 font-mono text-[13px] font-bold text-ok shadow-sm transition';

export const renderProofTimeline = (
  initialGoal: string,
  entries: readonly TimelineEntry[],
  cleared: boolean,
  g: NngMessages,
  options?: ProofTimelineRenderOptions,
): string => {
  const latestIndex = entries.length;
  const viewedIndex = Math.max(0, Math.min(options?.viewedStep ?? latestIndex, latestIndex));
  const isViewingHistory = viewedIndex < latestIndex;

  const tabs: string[] = [
    `<button
      type="button"
      role="tab"
      id="nng-step-tab-0"
      data-nng-step-tab="0"
      aria-selected="${viewedIndex === 0 ? 'true' : 'false'}"
      aria-controls="nng-step-panel"
      tabindex="${viewedIndex === 0 ? '0' : '-1'}"
      class="${viewedIndex === 0 ? TAB_ACTIVE_CLASS : TAB_INACTIVE_CLASS}"
    ><span class="truncate">${escapeHtml(g.stepTabStart)}</span></button>`,
  ];

  entries.forEach((entry, idx) => {
    const stepNum = idx + 1;
    const isSelected = viewedIndex === stepNum;
    const isClearedStep = cleared && stepNum === latestIndex;
    const tabClass = isSelected
      ? isClearedStep
        ? TAB_CLEARED_CLASS
        : TAB_ACTIVE_CLASS
      : TAB_INACTIVE_CLASS;
    const icon = isClearedStep ? '🎉' : '✓';
    tabs.push(
      '<span class="select-none font-mono text-[11px] text-muted" aria-hidden="true">›</span>',
    );
    tabs.push(`<button
      type="button"
      role="tab"
      id="nng-step-tab-${stepNum}"
      data-nng-step-tab="${stepNum}"
      aria-selected="${isSelected ? 'true' : 'false'}"
      aria-controls="nng-step-panel"
      tabindex="${isSelected ? '0' : '-1'}"
      title="${escapeHtml(entry.tactic)}"
      class="${tabClass}"
    ><span class="shrink-0">${icon}</span><span class="truncate">${stepNum}: ${escapeHtml(entry.tactic)}</span></button>`);
  });

  const tabsBarHtml = `<div data-role="nng-step-tabs" role="tablist" aria-label="${escapeHtml(g.stepsTitle)}" class="flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-bg/60 px-2.5 py-2">${tabs.join('')}</div>`;

  const historyLabel = viewedIndex === 0 ? g.initialGoalTitle : g.stepGoalTitle(viewedIndex);
  const historyBannerHtml = isViewingHistory
    ? `<div data-role="nng-history-banner" class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/40 bg-accent-soft px-3 py-2 text-xs">
        <span class="font-medium text-fg">${escapeHtml(g.stepHistoryBanner(historyLabel))}</span>
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-nng-rewind="${viewedIndex}"
            class="min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer rounded-md border border-line bg-panel px-2 py-1 text-[11px] font-semibold text-fg transition hover:border-accent hover:text-accent"
          >↩ ${escapeHtml(g.rewindStep)}</button>
          <button
            type="button"
            data-role="nng-jump-latest"
            class="${buttonClass} min-h-7 max-[1024px]:min-h-11 touch:min-h-11 px-2.5 py-1 text-[11px]"
          >${escapeHtml(g.stepJumpLatest)}</button>
        </div>
      </div>`
    : '';

  let focusedCardHtml: string;
  if (cleared && !isViewingHistory) {
    const victoryCta = options?.victoryCta;
    const ctaHtml = victoryCta
      ? `<div class="mt-3.5 flex flex-wrap items-center gap-2">
          <a
            data-role="${victoryCta.isFinal ? 'nng-timeline-map-cta' : 'nng-timeline-next-cta'}"
            href="${escapeHtml(victoryCta.href)}"
            class="${buttonClass} min-h-10 px-4 py-2 text-sm font-bold shadow-sm"
          >${escapeHtml(victoryCta.label)}</a>
          <button
            type="button"
            data-role="nng-timeline-replay"
            class="${ghostButtonClass} min-h-10 px-3 py-2 text-xs"
          >${escapeHtml(g.replayButton)}</button>
        </div>`
      : '';
    focusedCardHtml = `
    <div data-role="nng-timeline-cleared" class="rounded-xl border-2 border-ok bg-ok/10 p-4 shadow-sm">
      <p data-role="nng-live-goal" class="m-0 font-mono text-sm font-bold text-ok">🎉 ${escapeHtml(g.statusCleared)}</p>
      <p class="mt-1.5 mb-0 text-xs text-fg/85">${escapeHtml(g.clearedLockedBanner)}</p>
      ${ctaHtml}
    </div>`;
  } else {
    const activeEntry = viewedIndex > 0 ? entries[viewedIndex - 1] : undefined;
    const focusedGoalText =
      activeEntry && activeEntry.goalAfter.trim().length > 0 ? activeEntry.goalAfter : initialGoal;
    const focusedTitle = viewedIndex === 0 ? g.initialGoalTitle : g.stepGoalTitle(viewedIndex);
    const rewindActionHtml =
      !isViewingHistory && entries.length > 0
        ? `<button
            type="button"
            data-nng-rewind="${entries.length - 1}"
            class="min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer rounded-md border border-line bg-panel px-2 py-0.5 text-[11px] font-medium text-muted transition hover:border-accent hover:text-fg"
          >↩ ${escapeHtml(g.rewindStep)}</button>`
        : '';
    focusedCardHtml = renderGoalCard(
      focusedGoalText,
      focusedTitle,
      !isViewingHistory,
      g,
      rewindActionHtml,
      options?.locale ?? 'zh',
      options?.goalMode ?? 'plain',
    );
  }

  return `${tabsBarHtml}${historyBannerHtml}<div id="nng-step-panel" role="tabpanel" aria-labelledby="nng-step-tab-${viewedIndex}">${focusedCardHtml}</div>`;
};

/** 渲染单步输入框自动补全下拉列表。 */
export const renderAutocompleteList = (
  items: readonly StepCompletionItem[],
  activeIndex: number,
  g: NngMessages,
): string => {
  if (items.length === 0) return '';
  const rows = items
    .map((item, idx) => {
      const active = idx === activeIndex;
      const badge = item.kind === 'tactic' ? g.inventoryDoc.tacticBadge : g.inventoryDoc.lemmaBadge;
      return `
      <li
        id="nng-step-autocomplete-option-${idx}"
        role="option"
        data-nng-ac-index="${idx}"
        aria-selected="${active ? 'true' : 'false'}"
        class="flex w-full cursor-pointer items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
          active ? 'bg-accent text-bg' : 'text-fg hover:bg-accent-soft'
        }"
      >
        <span class="flex shrink-0 items-center gap-1.5">
          <span class="shrink-0 rounded px-1 py-0.5 text-[9px] font-bold ${
            active ? 'bg-bg/20 text-bg' : 'border border-line bg-panel-soft text-muted'
          }">${escapeHtml(badge)}</span>
          <span class="shrink-0 whitespace-nowrap font-mono text-xs font-bold">${escapeHtml(item.label)}</span>
        </span>
        <span class="min-w-0 flex-1 break-normal text-right font-sans text-[11px] leading-snug ${
          active ? 'text-bg/85' : 'text-muted'
        }">${escapeHtml(item.detail.replace(/`([^`\n]+)`/g, '$1'))}</span>
      </li>`;
    })
    .join('');

  return `<li role="presentation" class="px-2 py-1 text-[10px] font-medium text-muted">${escapeHtml(g.autocompleteHint)}</li>${rows}`;
};
