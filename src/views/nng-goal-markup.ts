/**
 * NNG 目标卡片渲染：支持 Lean/小白双模式、多子目标折叠与无障碍属性。
 */
import type { Locale } from '../i18n/core';
import type { NngMessages } from '../i18n/nng';
import { translateGoalCardToPlain, type GoalDisplayMode } from '../games/nng-goal-translator';
import { parseGoalCards, type ParsedSubgoalCard } from '../games/nng-typewriter';
import { escapeHtml } from './html';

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
