/**
 * 自然数游戏单关 NNG4 风格纯静态/时间线标记渲染辅助：
 * - 将纯文本内联反引号 `` `code` `` 安全转为等宽 `<code>` 标签（先 HTML 转义再高亮，零 XSS）；
 * - 渲染 NNG4 标志性 Proof Timeline（初始 Goal 卡片 → 已通过步骤胶囊 + 跳回按钮 → 收缩后的 Active Goal 卡片 → 通关绿卡）；
 * - 渲染右侧 clickable Tactics 战术区、已解锁定理卡片与胜利解锁条目。
 */
import { messagesFor, type Locale } from '../i18n';
import type { Messages } from '../i18n/types';
import { getLemmaDoc } from '../nng-lemma-docs';
import type { GameLevelEntry } from '../nng-level-types';
import { parseGoalCards, type ParsedSubgoalCard, type TimelineEntry } from '../nng-typewriter';
import { escapeHtml } from './html';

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
        `<pre class="my-3 overflow-auto rounded-xl border border-line bg-panel-soft p-3 font-mono text-xs leading-relaxed text-fg"><code>${escapeHtml(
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
      `<p class="my-2 text-sm leading-relaxed text-fg first:mt-0">${inlineMarkdown(
        paragraph.join(' '),
      )}</p>`,
    );
  }
  return blocks.join('');
};

export const renderUnlockLines = (locale: Locale, level: GameLevelEntry): string => {
  const g = messagesFor(locale).game;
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
        class="min-h-8 cursor-pointer rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1 font-mono text-xs font-semibold text-accent transition hover:border-accent hover:bg-accent hover:text-bg disabled:cursor-not-allowed disabled:opacity-45 max-[1024px]:min-h-11 max-[1024px]:min-w-11 touch:min-h-11 touch:min-w-11"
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
  const g = messagesFor(locale).game;
  const tags = [...new Set(level.unlockedLemmas.flatMap(nngLemmaTags))].sort();
  const tagButtons = tags
    .map(
      (tag) => `
      <button
        type="button"
        data-nng-lemma-tag="${escapeHtml(tag)}"
        aria-pressed="false"
        class="min-h-7 cursor-pointer rounded-full border border-line bg-panel-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-muted transition hover:border-accent hover:text-fg max-[1024px]:min-h-10 touch:min-h-10"
      >${escapeHtml(tag)}</button>`,
    )
    .join('');
  return `
    <div data-role="nng-lemma-filter" class="mb-2 flex flex-col gap-2">
      <input
        type="search"
        data-role="nng-lemma-search"
        autocomplete="off"
        spellcheck="false"
        placeholder="${escapeHtml(g.multiGame.inventorySearchPlaceholder)}"
        class="min-h-8 w-full rounded-lg border border-line bg-bg px-2.5 text-xs text-fg focus:border-accent focus:outline-none max-[1024px]:min-h-11 touch:min-h-11"
      />
      <div class="flex flex-wrap gap-1.5">
        <button
          type="button"
          data-nng-lemma-tag="all"
          aria-pressed="true"
          class="min-h-7 cursor-pointer rounded-full border border-accent/45 bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-bold text-accent transition max-[1024px]:min-h-10 touch:min-h-10"
        >${escapeHtml(g.multiGame.inventoryTagAll)}</button>
        ${tagButtons}
      </div>
    </div>`;
};

export const renderInventoryLemmas = (locale: Locale, level: GameLevelEntry): string => {
  if (level.unlockedLemmas.length === 0) {
    return '<p class="m-0 text-xs text-muted">—</p>';
  }
  return level.unlockedLemmas
    .map((lemma) => {
      const doc = getLemmaDoc(lemma);
      const tags = nngLemmaTags(lemma);
      const searchText = [lemma, doc.sig, doc.note[locale], ...tags].join(' ').toLowerCase();
      return `
      <button
        type="button"
        data-nng-lemma="${escapeHtml(lemma)}"
        data-nng-lemma-card
        data-nng-lemma-tags="${escapeHtml(tags.join(' '))}"
        data-nng-lemma-search="${escapeHtml(searchText)}"
        title="${escapeHtml(doc.note[locale].replace(/`/g, ''))}"
        class="flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-xl border border-line bg-panel-soft px-3 py-2 text-left transition hover:border-accent hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-45"
      >
        <span class="font-mono text-xs font-bold text-fg">${escapeHtml(lemma)}</span>
        <span class="font-mono text-[11px] text-accent">${escapeHtml(doc.sig)}</span>
        <span class="text-[11px] leading-snug text-muted">${renderInlineCode(doc.note[locale])}</span>
      </button>`;
    })
    .join('');
};

/** 右侧「本关新解锁」卡片：战术 / 定理 / 定义的上游 NNG4 文档。 */
export const renderNewUnlockCards = (locale: Locale, level: GameLevelEntry): string => {
  const g = messagesFor(locale).game;
  const cards: string[] = [];
  for (const tactic of level.unlocksTactics) {
    if (tactic.hidden) continue;
    cards.push(`
      <details class="rounded-xl border border-line bg-panel-soft p-3">
        <summary class="cursor-pointer font-mono text-xs font-bold text-accent">${escapeHtml(tactic.code)}</summary>
        <div class="mt-2 text-xs leading-relaxed text-fg">${renderGameMarkdown(tactic.doc[locale])}</div>
      </details>`);
  }
  for (const theorem of level.unlocksTheorems) {
    cards.push(`
      <details class="rounded-xl border border-line bg-panel-soft p-3">
        <summary class="cursor-pointer font-mono text-xs font-bold text-fg">${escapeHtml(theorem.name)}</summary>
        <div class="mt-2 text-xs leading-relaxed text-fg">${renderGameMarkdown(theorem.doc[locale])}</div>
      </details>`);
  }
  for (const definition of level.unlocksDefinitions) {
    cards.push(`
      <details class="rounded-xl border border-line bg-panel-soft p-3">
        <summary class="cursor-pointer text-xs font-bold text-fg">${escapeHtml(g.definitionLabel)} · ${escapeHtml(definition.name)} <span class="font-mono text-accent">${escapeHtml(definition.notation[locale])}</span></summary>
        <div class="mt-2 text-xs leading-relaxed text-fg">${renderGameMarkdown(definition.doc[locale])}</div>
      </details>`);
  }
  return cards.join('');
};

const renderSubgoalFields = (
  parsed: ParsedSubgoalCard,
  primary: boolean,
  g: Messages['game'],
): string => {
  const caseBadgeHtml = parsed.caseName
    ? `<div class="mb-2">
        <span class="inline-block rounded-md border border-accent/40 bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-bold text-accent">${escapeHtml(parsed.caseName)}</span>
      </div>`
    : '';

  const objectsHtml =
    parsed.objects.length > 0
      ? `<div class="mb-2">
          <div class="mb-0.5 text-[10px] font-bold uppercase tracking-[0.07em] text-muted">${escapeHtml(g.objectsLabel)}</div>
          <pre class="m-0 whitespace-pre-wrap font-mono text-xs leading-relaxed text-fg">${escapeHtml(parsed.objects.join('\n'))}</pre>
        </div>`
      : '';

  const assumptionsHtml =
    parsed.assumptions.length > 0
      ? `<div class="mb-2">
          <div class="mb-0.5 text-[10px] font-bold uppercase tracking-[0.07em] text-muted">${escapeHtml(g.assumptionsLabel)}</div>
          <pre class="m-0 whitespace-pre-wrap font-mono text-xs leading-relaxed text-fg">${escapeHtml(parsed.assumptions.join('\n'))}</pre>
        </div>`
      : '';

  const targetHtml = `<div>
      ${
        primary
          ? `<div class="mb-0.5 text-[10px] font-bold uppercase tracking-[0.07em] text-accent">${escapeHtml(g.activeGoalLabel)}</div>`
          : ''
      }
      <pre class="m-0 whitespace-pre-wrap font-mono text-[13px] font-semibold leading-relaxed text-fg"><span class="text-accent">⊢ </span>${escapeHtml(parsed.target)}</pre>
    </div>`;

  return `${caseBadgeHtml}${objectsHtml}${assumptionsHtml}${targetHtml}`;
};

export const renderGoalCard = (
  goalText: string,
  title: string,
  active: boolean,
  g: Messages['game'],
): string => {
  const goals = parseGoalCards(goalText);
  const primaryGoal: ParsedSubgoalCard = goals[0] ?? { objects: [], assumptions: [], target: '' };
  const remainingGoals = goals.slice(1);

  const cardTone = active
    ? 'border-accent/60 bg-panel-soft shadow-sm'
    : 'border-line bg-panel-soft/60 opacity-65';

  const pendingHtml =
    remainingGoals.length > 0
      ? `<div${active ? ' data-role="nng-pending-subgoals"' : ''} class="mt-3 flex flex-col gap-2 border-t border-line pt-2.5">
          <div class="text-[10px] font-bold uppercase tracking-[0.07em] text-muted">${escapeHtml(
            g.pendingSubgoalsTitle(remainingGoals.length),
          )}</div>
          ${remainingGoals
            .map(
              (subgoal) => `<div class="rounded-lg border border-line bg-panel px-2.5 py-2">
                  ${renderSubgoalFields(subgoal, false, g)}
                </div>`,
            )
            .join('')}
        </div>`
      : '';

  return `
  <div class="rounded-xl border p-3 transition ${cardTone}">
    <div class="mb-2 flex items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-mono text-[11px] font-bold uppercase tracking-[0.06em] ${active ? 'text-accent' : 'text-muted'}">${escapeHtml(title)}</span>
        ${
          goals.length > 1
            ? `<span class="rounded-full border border-line bg-panel px-2 py-0.5 font-mono text-[10px] font-semibold text-muted">${escapeHtml(
                g.subgoalCounter(1, goals.length),
              )}</span>`
            : ''
        }
      </div>
      ${active ? '<span class="h-2 w-2 rounded-full bg-accent"></span>' : ''}
    </div>
    <div${active ? ' data-role="nng-live-goal"' : ''}>
      ${renderSubgoalFields(primaryGoal, true, g)}
    </div>
    ${pendingHtml}
  </div>`;
};

export const renderProofTimeline = (
  initialGoal: string,
  entries: readonly TimelineEntry[],
  cleared: boolean,
  g: Messages['game'],
): string => {
  const blocks: string[] = [
    renderGoalCard(initialGoal, g.initialGoalTitle, entries.length === 0 && !cleared, g),
  ];

  entries.forEach((entry, idx) => {
    blocks.push(`
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ok/35 bg-ok/10 px-3 py-1.5">
      <div class="flex min-w-0 items-center gap-2 font-mono text-xs text-fg">
        <span class="font-bold text-ok">✓</span>
        <span class="truncate">${escapeHtml(entry.tactic)}</span>
      </div>
      <button
        type="button"
        data-nng-rewind="${idx}"
        class="cursor-pointer rounded-md border border-line bg-panel px-2 py-0.5 text-[11px] font-medium text-muted transition hover:border-accent hover:text-fg"
      >↩ ${escapeHtml(g.rewindStep)}</button>
    </div>`);

    const isLast = idx === entries.length - 1;
    if (!(cleared && isLast)) {
      blocks.push(renderGoalCard(entry.goalAfter, g.stepGoalTitle(idx + 1), !cleared && isLast, g));
    }
  });

  if (cleared) {
    blocks.push(`
    <div class="rounded-xl border-2 border-ok bg-ok/10 p-3.5">
      <p data-role="nng-live-goal" class="m-0 font-mono text-xs font-bold text-ok">🎉 ${escapeHtml(g.statusCleared)}</p>
    </div>`);
  }

  return blocks.join('');
};
