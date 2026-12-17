/**
 * 自然数游戏单关 NNG4 风格纯静态/时间线标记渲染辅助：
 * - 将纯文本内联反引号 `` `code` `` 安全转为等宽 `<code>` 标签（先 HTML 转义再高亮，零 XSS）；
 * - 渲染 NNG4 标志性 Proof Timeline（初始 Goal 卡片 → 已通过步骤胶囊 + 跳回按钮 → 收缩后的 Active Goal 卡片 → 通关绿卡）；
 * - 渲染右侧 clickable Tactics 战术区、已解锁定理卡片与胜利解锁条目。
 */
import { buttonClass, ghostButtonClass } from '../components/ui';
import type { Locale } from '../i18n/core';
import { nngMessagesFor, type NngMessages } from '../i18n/nng';
import { translateGoalCardToPlain, type GoalDisplayMode } from '../games/nng-goal-translator';
import { getLemmaDoc } from '../games/nng-lemma-docs';
import type { GameLevelEntry } from '../games/nng-level-types';
import type { StepCompletionItem } from '../games/nng-step-autocomplete';
import { groupInventoryLemmas, type InventoryInspectorDoc } from '../games/nng-tactic-docs';
import {
  parseGoalCards,
  type ParsedSubgoalCard,
  type TimelineEntry,
} from '../games/nng-typewriter';
import { escapeHtml } from './html';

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

const formatInlineLatex = (escapedMath: string): string =>
  escapedMath
    .replace(/\\implies\b/g, '⇒')
    .replace(/\\neq\b|\\not\s*=/g, '≠')
    .replace(/\\leq\b|\\le\b/g, '≤')
    .replace(/\\geq\b|\\ge\b/g, '≥')
    .replace(/\\times\b/g, '×')
    .replace(/\\cdot\b/g, '·')
    .replace(/\^{([^}]+)}/g, '<sup>$1</sup>')
    .replace(/\^([A-Za-z0-9])/g, '<sup>$1</sup>')
    .trim();

const renderMathSpans = (escapedSegment: string): string =>
  escapedSegment.replace(
    /\$([^$\n]+)\$/g,
    (_m, expr: string) =>
      `<span class="rounded bg-panel-soft px-1 py-0.5 font-serif italic text-[0.96em] text-fg">${formatInlineLatex(
        expr,
      )}</span>`,
  );

/**
 * 先转义 HTML，再安全渲染行内反引号 `` `...` `` 与行内 LaTeX `$...$`，零 XSS。
 * 反引号片段按分段切分保护，避免代码示例中的 `$` 被误当成数学公式。
 */
export const renderInlineCode = (text: string): string => {
  const escaped = escapeHtml(text);
  const out: string[] = [];
  let cursor = 0;
  for (const match of escaped.matchAll(/`([^`\n]+)`/g)) {
    const start = match.index ?? 0;
    if (start > cursor) {
      out.push(renderMathSpans(escaped.slice(cursor, start)));
    }
    out.push(
      `<code class="rounded bg-panel-soft px-1 py-0.5 font-mono text-[0.9em] text-accent">${match[1] ?? ''}</code>`,
    );
    cursor = start + match[0].length;
  }
  if (cursor < escaped.length) {
    out.push(renderMathSpans(escaped.slice(cursor)));
  }
  return out.join('');
};

const inlineMarkdown = (text: string): string =>
  renderInlineCode(text)
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>')
    .replace(
      /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a class="text-accent underline decoration-accent/40 underline-offset-2" href="$2" target="_blank" rel="noreferrer noopener">$1</a>',
    );

const headingClass = (level: number): string => {
  if (level <= 1) return 'mt-4 mb-2 text-lg font-bold text-fg first:mt-0';
  if (level === 2) return 'mt-4 mb-2 text-base font-bold text-fg first:mt-0';
  return 'mt-3 mb-1.5 text-sm font-bold text-fg first:mt-0';
};
/**
 * NNG4 关卡故事/结论使用的轻量 Markdown 渲染器：
 * 支持标题、段落、围栏代码、无序/有序列表、引用、分隔线与行内代码/粗斜体/链接。
 * 输入先整体 HTML 转义，再只放行本函数生成的标签，保持零 XSS。
 */
export const renderGameMarkdown = (text: string): string => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = (lines[i] ?? '').trim();
    if (!line) {
      i += 1;
      continue;
    }
    const fence = /^```([^\n]*)$/.exec(line);
    if (fence) {
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test((lines[i] ?? '').trim())) {
        code.push(lines[i] ?? '');
        i += 1;
      }
      i += 1;
      blocks.push(
        `<pre class="my-3 overflow-auto rounded-xl border border-line bg-panel-soft p-3 font-mono text-[13.5px] leading-relaxed text-fg"><code>${escapeHtml(
          code.join('\n'),
        )}</code></pre>`,
      );
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const sourceLevel = heading[1]!.length;
      const level = Math.min(4, sourceLevel + 1);
      blocks.push(
        `<h${level} class="${headingClass(sourceLevel)}">${inlineMarkdown(heading[2] ?? '')}</h${level}>`,
      );
      i += 1;
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const current = (lines[i] ?? '').trim();
        const item = /^[-*]\s+(.*)$/.exec(current);
        if (item) {
          items.push(item[1] ?? '');
          i += 1;
        } else if (current && !/^#{1,4}\s|^```|^\d+\.\s|^>/.test(current)) {
          items[items.length - 1] = `${items[items.length - 1] ?? ''} ${current}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push(
        `<ul class="my-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-fg">${items
          .map((item) => `<li>${inlineMarkdown(item)}</li>`)
          .join('')}</ul>`,
      );
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const current = (lines[i] ?? '').trim();
        const item = /^\d+\.\s+(.*)$/.exec(current);
        if (item) {
          items.push(item[1] ?? '');
          i += 1;
        } else if (current && !/^#{1,4}\s|^```|^[-*]\s|^>/.test(current)) {
          items[items.length - 1] = `${items[items.length - 1] ?? ''} ${current}`;
          i += 1;
        } else {
          break;
        }
      }
      blocks.push(
        `<ol class="my-2 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-fg">${items
          .map((item) => `<li>${inlineMarkdown(item)}</li>`)
          .join('')}</ol>`,
      );
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^>\s?/.test((lines[i] ?? '').trim())) {
        quote.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        `<blockquote class="my-2 border-l-2 border-accent/50 pl-3 text-sm italic leading-relaxed text-muted">${inlineMarkdown(
          quote.join(' '),
        )}</blockquote>`,
      );
      continue;
    }
    if (/^---+$/.test(line)) {
      blocks.push('<hr class="my-4 border-line" />');
      i += 1;
      continue;
    }
    const paragraph: string[] = [];
    while (i < lines.length) {
      const current = (lines[i] ?? '').trim();
      if (!current) break;
      if (/^#{1,4}\s|^```|^[-*]\s|^\d+\.\s|^>/.test(current)) break;
      paragraph.push(current);
      i += 1;
    }
    blocks.push(
      `<p class="my-2 text-[15px] leading-relaxed text-fg first:mt-0">${inlineMarkdown(
        paragraph.join(' '),
      )}</p>`,
    );
  }
  return blocks.join('');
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
        class="min-h-8 w-full rounded-lg border border-line bg-bg px-2.5 text-base text-fg focus:border-accent focus:outline-none max-[1024px]:min-h-11 touch:min-h-11"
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
        class="${buttonClass} min-h-8 px-3 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-45"
      >${escapeHtml(g.inventoryDoc.insertButton)}</button>
      ${
        doc.runSnippet
          ? `<button
              type="button"
              data-role="nng-doc-run"
              ${disabledAttr}
              class="${ghostButtonClass} min-h-8 px-2.5 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-45"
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

const renderSubgoalFields = (
  parsed: ParsedSubgoalCard,
  primary: boolean,
  g: NngMessages,
  locale: Locale = 'zh',
  goalMode: GoalDisplayMode = 'plain',
): string => {
  const safeTarget = parsed.target.trim();

  if (goalMode === 'plain') {
    const plain = translateGoalCardToPlain({ ...parsed, target: safeTarget }, locale);

    const caseBadgeHtml = plain.caseBanner
      ? `<div class="mb-2 rounded-lg border border-accent/30 bg-accent-soft/60 px-2.5 py-1.5">
          <div class="text-xs font-bold text-accent">${escapeHtml(plain.caseBanner.plain)}</div>
          <div class="font-mono text-[10px] text-muted">${escapeHtml(plain.caseBanner.raw)}</div>
        </div>`
      : '';

    const objectsHtml =
      plain.objects.length > 0
        ? `<div class="mb-2">
            <div class="mb-0.5 text-[11.5px] font-bold uppercase tracking-[0.07em] text-muted">${escapeHtml(g.objectsLabel)}</div>
            <ul class="m-0 flex list-none flex-col gap-1 p-0">${plain.objects
              .map(
                (item) =>
                  `<li class="text-[13.5px] leading-snug text-fg"><span>${escapeHtml(item.plain)}</span> <code class="ml-1 font-mono text-xs text-muted">${escapeHtml(item.raw)}</code></li>`,
              )
              .join('')}</ul>
          </div>`
        : '';

    const assumptionsHtml =
      plain.assumptions.length > 0
        ? `<div class="mb-2">
            <div class="mb-0.5 text-[11.5px] font-bold uppercase tracking-[0.07em] text-muted">${escapeHtml(g.assumptionsLabel)}</div>
            <ul class="m-0 flex list-none flex-col gap-1 p-0">${plain.assumptions
              .map(
                (item) =>
                  `<li class="rounded-lg border border-line/70 bg-panel px-2.5 py-1.5 text-[13.5px] leading-snug text-fg"><div>${escapeHtml(item.plain)}</div><code class="block font-mono text-xs text-muted">${escapeHtml(item.raw)}</code></li>`,
              )
              .join('')}</ul>
          </div>`
        : '';

    const targetHtml = `<div>
        ${
          primary
            ? `<div class="mb-1 text-[11.5px] font-bold uppercase tracking-[0.07em] text-accent">${escapeHtml(g.activeGoalLabel)}</div>`
            : ''
        }
        <p class="m-0 mb-1 ${primary ? 'text-[15.5px]' : 'text-[13.5px]'} font-bold leading-snug text-fg">${escapeHtml(plain.target.plain)}</p>
        <pre class="m-0 whitespace-pre-wrap font-mono ${primary ? 'text-[14.5px]' : 'text-[13px]'} leading-relaxed text-muted"><span class="text-accent">⊢ </span>${escapeHtml(safeTarget)}</pre>
      </div>`;

    return `${caseBadgeHtml}${objectsHtml}${assumptionsHtml}${targetHtml}`;
  }

  const caseBadgeHtml = parsed.caseName
    ? `<div class="mb-2">
        <span class="inline-block rounded-md border border-accent/40 bg-accent-soft px-2 py-0.5 font-mono text-xs font-bold text-accent">${escapeHtml(parsed.caseName)}</span>
      </div>`
    : '';

  const objectsHtml =
    parsed.objects.length > 0
      ? `<div class="mb-2">
          <div class="mb-0.5 text-[11.5px] font-bold uppercase tracking-[0.07em] text-muted">${escapeHtml(g.objectsLabel)}</div>
          <pre class="m-0 whitespace-pre-wrap font-mono text-[13.5px] leading-relaxed text-fg">${escapeHtml(parsed.objects.join('\n'))}</pre>
        </div>`
      : '';

  const assumptionsHtml =
    parsed.assumptions.length > 0
      ? `<div class="mb-2">
          <div class="mb-0.5 text-[11.5px] font-bold uppercase tracking-[0.07em] text-muted">${escapeHtml(g.assumptionsLabel)}</div>
          <pre class="m-0 whitespace-pre-wrap font-mono text-[13.5px] leading-relaxed text-fg">${escapeHtml(parsed.assumptions.join('\n'))}</pre>
        </div>`
      : '';

  const targetHtml = `<div>
      ${
        primary
          ? `<div class="mb-1 text-[11.5px] font-bold uppercase tracking-[0.07em] text-accent">${escapeHtml(g.activeGoalLabel)}</div>`
          : ''
      }
      <pre class="m-0 whitespace-pre-wrap font-mono ${primary ? 'text-[16px]' : 'text-[14px]'} font-semibold leading-relaxed text-fg"><span class="text-accent">⊢ </span>${escapeHtml(safeTarget)}</pre>
    </div>`;

  return `${caseBadgeHtml}${objectsHtml}${assumptionsHtml}${targetHtml}`;
};

export const renderGoalCard = (
  goalText: string,
  title: string,
  active: boolean,
  g: NngMessages,
  actionHtml = '',
  locale: Locale = 'zh',
  goalMode: GoalDisplayMode = 'plain',
): string => {
  const goals = parseGoalCards(goalText);
  const rawFallback = goalText.trim();
  const firstGoal = goals[0];
  const primaryGoal: ParsedSubgoalCard =
    firstGoal && firstGoal.target.trim().length > 0
      ? firstGoal
      : {
          ...(firstGoal?.caseName ? { caseName: firstGoal.caseName } : {}),
          objects: firstGoal?.objects ?? [],
          assumptions: firstGoal?.assumptions ?? [],
          target: rawFallback,
        };
  const remainingGoals = goals.slice(1).filter((card) => card.target.trim().length > 0);

  const cardTone = active
    ? 'border-accent/60 bg-panel-soft shadow-sm'
    : 'border-line bg-panel-soft/70';

  const pendingHtml =
    remainingGoals.length > 0
      ? `<div${active ? ' data-role="nng-pending-subgoals"' : ''} class="mt-3 flex flex-col gap-2 border-t border-line pt-2.5">
          <div class="text-[10px] font-bold uppercase tracking-[0.07em] text-muted">${escapeHtml(
            g.pendingSubgoalsTitle(remainingGoals.length),
          )}</div>
          ${remainingGoals
            .map(
              (subgoal) => `<div class="rounded-lg border border-line bg-panel px-2.5 py-2">
                  ${renderSubgoalFields(subgoal, false, g, locale, goalMode)}
                </div>`,
            )
            .join('')}
        </div>`
      : '';

  return `
  <div data-goal-mode="${goalMode}" class="rounded-xl border p-3.5 transition ${cardTone}">
    <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-mono text-[11px] font-bold uppercase tracking-[0.06em] ${active ? 'text-accent' : 'text-muted'}">${escapeHtml(title)}</span>
        ${
          remainingGoals.length > 0
            ? `<span class="rounded-full border border-line bg-panel px-2 py-0.5 font-mono text-[10px] font-semibold text-muted">${escapeHtml(
                g.subgoalCounter(1, remainingGoals.length + 1),
              )}</span>`
            : ''
        }
      </div>
      <div class="flex items-center gap-2">
        ${actionHtml}
        ${active ? '<span class="h-2 w-2 rounded-full bg-accent"></span>' : ''}
      </div>
    </div>
    <div${active ? ' data-role="nng-live-goal"' : ''}>
      ${renderSubgoalFields(primaryGoal, true, g, locale, goalMode)}
    </div>
    ${pendingHtml}
  </div>`;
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
            class="${buttonClass} min-h-7 px-2.5 py-1 text-[11px]"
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
        class="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition ${
          active ? 'bg-accent text-bg' : 'text-fg hover:bg-accent-soft'
        }"
      >
        <span class="flex min-w-0 items-center gap-1.5">
          <span class="shrink-0 rounded px-1 py-0.5 text-[9px] font-bold ${
            active ? 'bg-bg/20 text-bg' : 'border border-line bg-panel-soft text-muted'
          }">${escapeHtml(badge)}</span>
          <span class="truncate font-mono text-xs font-bold">${escapeHtml(item.label)}</span>
        </span>
        <span class="truncate font-mono text-[11px] ${
          active ? 'text-bg/85' : 'text-muted'
        }">${escapeHtml(item.detail.replace(/`([^`\n]+)`/g, '$1'))}</span>
      </li>`;
    })
    .join('');

  return `<li role="presentation" class="px-2 py-1 text-[10px] font-medium text-muted">${escapeHtml(g.autocompleteHint)}</li>${rows}`;
};
