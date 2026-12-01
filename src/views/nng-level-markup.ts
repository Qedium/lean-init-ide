/**
 * 自然数游戏单关 NNG4 风格纯静态/时间线标记渲染辅助：
 * - 将纯文本内联反引号 `` `code` `` 安全转为等宽 `<code>` 标签（先 HTML 转义再高亮，零 XSS）；
 * - 渲染 NNG4 标志性 Proof Timeline（初始 Goal 卡片 → 已通过步骤胶囊 + 跳回按钮 → 收缩后的 Active Goal 卡片 → 通关绿卡）；
 * - 渲染右侧 clickable Tactics 战术区、已解锁定理卡片与胜利解锁条目。
 */
import { messagesFor, type Locale } from '../i18n';
import type { Messages } from '../i18n/types';
import { getLemmaDoc } from '../nng-lemma-docs';
import type { NngLevel } from '../nng-levels';
import { parseGoalCard, type TimelineEntry } from '../nng-typewriter';
import { escapeHtml } from './html';

/** 先转义 HTML，再将成对反引号 `` `...` `` 渲染为行内等宽代码标签。 */
export const renderInlineCode = (text: string): string =>
  escapeHtml(text).replace(
    /`([^`]+)`/g,
    '<code class="rounded bg-panel-soft px-1 py-0.5 font-mono text-[0.9em] text-accent">$1</code>',
  );

export const renderUnlockLines = (locale: Locale, level: NngLevel): string => {
  const g = messagesFor(locale).game;
  const parts: string[] = [];
  if (level.unlocksTactic) {
    parts.push(
      `<p class="m-0">${renderInlineCode(
        g.victory.unlockedTactic(level.unlocksTactic.name[locale], level.unlocksTactic.code),
      )}</p>`,
    );
  }
  if (level.unlocksLemma) {
    parts.push(
      `<p class="m-0">${renderInlineCode(g.victory.unlockedLemma(level.unlocksLemma))}</p>`,
    );
  }
  return parts.join('');
};

export const renderInventoryTactics = (level: NngLevel): string =>
  level.allowedTactics
    .map((tac) => {
      const label = tac === 'rw_rev' ? 'rw [← ...]' : tac;
      return `
      <button
        type="button"
        data-nng-tactic="${escapeHtml(tac)}"
        class="min-h-8 cursor-pointer rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1 font-mono text-xs font-semibold text-accent transition hover:border-accent hover:bg-accent hover:text-bg disabled:cursor-not-allowed disabled:opacity-45"
      >${escapeHtml(label)}</button>`;
    })
    .join('');

export const renderInventoryLemmas = (locale: Locale, level: NngLevel): string => {
  if (level.unlockedLemmas.length === 0) {
    return '<p class="m-0 text-xs text-muted">—</p>';
  }
  return level.unlockedLemmas
    .map((lemma) => {
      const doc = getLemmaDoc(lemma);
      return `
      <button
        type="button"
        data-nng-lemma="${escapeHtml(lemma)}"
        title="${escapeHtml(doc.note[locale])}"
        class="flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-xl border border-line bg-panel-soft px-3 py-2 text-left transition hover:border-accent hover:bg-accent-soft disabled:cursor-not-allowed disabled:opacity-45"
      >
        <span class="font-mono text-xs font-bold text-fg">${escapeHtml(lemma)}</span>
        <span class="font-mono text-[11px] text-accent">${escapeHtml(doc.sig)}</span>
        <span class="text-[11px] leading-snug text-muted">${escapeHtml(doc.note[locale])}</span>
      </button>`;
    })
    .join('');
};

export const renderGoalCard = (
  goalText: string,
  title: string,
  active: boolean,
  g: Messages['game'],
): string => {
  const parsed = parseGoalCard(goalText);
  const cardTone = active
    ? 'border-accent/60 bg-panel-soft shadow-sm'
    : 'border-line bg-panel-soft/60 opacity-65';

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
      <div class="mb-0.5 text-[10px] font-bold uppercase tracking-[0.07em] text-accent">${escapeHtml(g.activeGoalLabel)}</div>
      <pre class="m-0 whitespace-pre-wrap font-mono text-[13px] font-semibold leading-relaxed text-fg"><span class="text-accent">⊢ </span>${escapeHtml(parsed.target)}</pre>
    </div>`;

  return `
  <div class="rounded-xl border p-3 transition ${cardTone}">
    <div class="mb-2 flex items-center justify-between gap-2">
      <span class="font-mono text-[11px] font-bold uppercase tracking-[0.06em] ${active ? 'text-accent' : 'text-muted'}">${escapeHtml(title)}</span>
      ${active ? '<span class="h-2 w-2 rounded-full bg-accent"></span>' : ''}
    </div>
    <div${active ? ' data-role="nng-live-goal"' : ''}>
      ${objectsHtml}
      ${assumptionsHtml}
      ${targetHtml}
    </div>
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
