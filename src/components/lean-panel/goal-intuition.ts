/**
 * 入门课 1-5 的 `<pre data-role="goal">` 直觉翻译适配器：
 * - 复用 `nng-goal-translator.ts` 的 `translateGoalCardToPlain`，将 Lean LSP Goal 文本解析为 `ParsedSubgoalCard`；
 * - 使用独立的 localStorage 键，不与 NNG 的 `'lean-nng-goal-mode'` 共享；
 * - 在符号模式或无法解析目标（如占位符、no goals、编译报错）时无损回退到 `<pre data-role="goal">`，
 *   不干扰 `goal-diff.ts` 的行级假设 diff 高亮。
 */
import {
  translateGoalCardToPlain,
  type GoalDisplayMode,
  type PlainGoalCard,
} from '../../games/nng-goal-translator';
import type { ParsedSubgoalCard } from '../../games/nng-typewriter';
import type { CoreMessages, Locale } from '../../i18n/core';
import { loadNngMessages } from '../../i18n/nng';

export const INTRO_GOAL_INTUITION_SLUGS: ReadonlySet<string> = new Set([
  'what-is-lean',
  'first-proof',
  'implication',
  'connectives',
  'induction',
]);

/** 与 NNG 的 `'lean-nng-goal-mode'` 完全隔离。 */
export const LESSON_GOAL_MODE_STORAGE_KEY = 'lean-lesson-goal-mode';

export const supportsLessonGoalIntuition = (lessonSlug?: string): boolean =>
  lessonSlug !== undefined && INTRO_GOAL_INTUITION_SLUGS.has(lessonSlug);

export const readLessonGoalDisplayMode = (): GoalDisplayMode => {
  try {
    return localStorage.getItem(LESSON_GOAL_MODE_STORAGE_KEY) === 'plain' ? 'plain' : 'lean';
  } catch {
    return 'lean';
  }
};

export const writeLessonGoalDisplayMode = (mode: GoalDisplayMode): void => {
  try {
    localStorage.setItem(LESSON_GOAL_MODE_STORAGE_KEY, mode);
  } catch {
    // 受限存储环境静默降级为内存状态。
  }
};

const OBJECT_TYPE_RE = /^(?:ℕ|Nat|MyNat|Prop|Type\b|Sort\b|Set\b|MySet\b)/;
const DECL_LINE_RE = /^([\p{L}_][\p{L}\p{N}_'✝]*(?:\s+[\p{L}_][\p{L}\p{N}_'✝]*)*)\s*:\s*(.+)$/u;

const pushContextEntry = (line: string, objects: string[], assumptions: string[]): void => {
  const match = DECL_LINE_RE.exec(line);
  if (!match) {
    assumptions.push(line);
    return;
  }
  const typeExpr = match[2]!.trim();
  if (OBJECT_TYPE_RE.test(typeExpr)) {
    objects.push(line);
  } else {
    assumptions.push(line);
  }
};

/**
 * 将 `<pre data-role="goal">` 中的单/多行 Lean 4 Goal 文本解析为 `ParsedSubgoalCard`。
 * 若不含 `⊢`（如占位符、`no goals`、报错文案），返回 `null` 以便优雅回退。
 */
const splitTopLevelCommas = (input: string): string[] => {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '(' || ch === '[' || ch === '{' || ch === '⟨') {
      depth += 1;
    } else if (ch === ')' || ch === ']' || ch === '}' || ch === '⟩') {
      depth = Math.max(0, depth - 1);
    } else if (ch === ',' && depth === 0) {
      parts.push(input.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(input.slice(start));
  return parts;
};

export const parseLeanGoalToSubgoalCard = (goalText: string): ParsedSubgoalCard | null => {
  const normalized = goalText.replace(/\r\n/g, '\n').trim();
  if (!normalized || !normalized.includes('⊢')) return null;

  const lines = normalized.split('\n');
  let caseName: string | undefined;
  const rawContext: string[] = [];
  const targetLines: string[] = [];
  let inTarget = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (!inTarget && trimmed.startsWith('case ')) {
      caseName = trimmed;
      continue;
    }

    const turnstileIdx = trimmed.indexOf('⊢');
    if (!inTarget && turnstileIdx >= 0) {
      const before = trimmed.slice(0, turnstileIdx).trim();
      const after = trimmed.slice(turnstileIdx + 1).trim();
      if (before) {
        // 兼容课程单行形式：`P : Prop, hp : P ⊢ P`，但忽略括号/尖括号内部的逗号
        for (const piece of splitTopLevelCommas(before)) {
          const item = piece.trim();
          if (item) rawContext.push(item);
        }
      }
      if (after) targetLines.push(after);
      inTarget = true;
      continue;
    }

    if (inTarget) {
      targetLines.push(trimmed);
      continue;
    }

    if (/^\s+/.test(line) && rawContext.length > 0) {
      rawContext[rawContext.length - 1] = `${rawContext[rawContext.length - 1]} ${trimmed}`.trim();
    } else {
      rawContext.push(trimmed);
    }
  }

  const target = targetLines.join(' ').trim();
  if (!target) return null;

  const objects: string[] = [];
  const assumptions: string[] = [];
  for (const entry of rawContext) {
    pushContextEntry(entry, objects, assumptions);
  }

  return {
    ...(caseName ? { caseName } : {}),
    objects,
    assumptions,
    target,
  };
};

const renderPlainGoalDom = (
  container: HTMLElement,
  plain: PlainGoalCard,
  labels: Pick<
    CoreMessages['playground'],
    'goalObjectsLabel' | 'goalAssumptionsLabel' | 'goalTargetLabel'
  >,
): void => {
  const fragment = document.createDocumentFragment();

  if (plain.caseBanner) {
    const banner = document.createElement('div');
    banner.className = 'mb-2 rounded-lg border border-accent/30 bg-accent-soft/60 px-2.5 py-1.5';
    const p = document.createElement('div');
    p.className = 'text-xs font-bold text-accent';
    p.textContent = plain.caseBanner.plain;
    const raw = document.createElement('div');
    raw.className = 'font-mono text-[10px] text-muted';
    raw.textContent = plain.caseBanner.raw;
    banner.append(p, raw);
    fragment.append(banner);
  }

  const appendListSection = (
    title: string,
    items: PlainGoalCard['objects'],
    cardItems: boolean,
  ) => {
    if (items.length === 0) return;
    const section = document.createElement('div');
    section.className = 'mb-2';
    const heading = document.createElement('div');
    heading.className = 'mb-0.5 text-[11px] font-bold uppercase tracking-[0.06em] text-muted';
    heading.textContent = title;
    const list = document.createElement('ul');
    list.className = 'm-0 flex list-none flex-col gap-1 p-0';
    for (const item of items) {
      const li = document.createElement('li');
      li.className = cardItems
        ? 'rounded-lg border border-line/70 bg-panel-soft px-2 py-1 text-[12.5px] leading-snug text-fg'
        : 'text-[12.5px] leading-snug text-fg';
      const plainSpan = document.createElement('span');
      plainSpan.textContent = item.plain;
      const rawCode = document.createElement('code');
      rawCode.className = cardItems
        ? 'mt-0.5 block font-mono text-[11px] text-muted'
        : 'ml-1 font-mono text-[11px] text-muted';
      rawCode.textContent = item.raw;
      li.append(plainSpan, rawCode);
      list.append(li);
    }
    section.append(heading, list);
    fragment.append(section);
  };

  appendListSection(labels.goalObjectsLabel, plain.objects, false);
  appendListSection(labels.goalAssumptionsLabel, plain.assumptions, true);

  const targetSection = document.createElement('div');
  const targetHeading = document.createElement('div');
  targetHeading.className = 'mb-0.5 text-[11px] font-bold uppercase tracking-[0.06em] text-accent';
  targetHeading.textContent = labels.goalTargetLabel;
  const targetPlain = document.createElement('p');
  targetPlain.className = 'm-0 mb-1 text-[13px] font-bold leading-snug text-fg';
  targetPlain.textContent = plain.target.plain;
  const targetRaw = document.createElement('pre');
  targetRaw.className =
    'm-0 whitespace-pre-wrap break-words font-mono text-[12px] leading-relaxed text-muted';
  targetRaw.textContent = `⊢ ${plain.target.raw}`;
  targetSection.append(targetHeading, targetPlain, targetRaw);
  fragment.append(targetSection);

  container.replaceChildren(fragment);
};

export type LessonGoalIntuitionController = {
  update: (goalText: string) => void;
  getMode: () => GoalDisplayMode;
  setMode: (mode: GoalDisplayMode) => void;
};

const toggleBtnClass =
  'cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-[650] normal-case tracking-normal text-muted transition hover:text-fg aria-pressed:bg-accent-soft aria-pressed:text-accent';

/**
 * 为入门课 1-5 的 Goal 面板挂载「直觉 / 符号」切换控件，并与 `<pre data-role="goal">` 无缝协作。
 */
export const mountLessonGoalIntuition = (
  host: HTMLElement,
  goalEl: HTMLPreElement,
  locale: Locale,
  t: CoreMessages['playground'],
  lessonSlug?: string,
): LessonGoalIntuitionController | null => {
  if (!supportsLessonGoalIntuition(lessonSlug)) return null;
  const goalPanel = goalEl.closest<HTMLElement>('[data-panel="goal"]');
  const heading = goalPanel?.querySelector<HTMLElement>('h2');
  if (!goalPanel || !heading) return null;

  let mode: GoalDisplayMode = readLessonGoalDisplayMode();
  let lastText = goalEl.textContent ?? '';
  let nngReady = false;

  const toggle = document.createElement('div');
  toggle.dataset.role = 'goal-mode-toggle';
  toggle.setAttribute('role', 'group');
  toggle.setAttribute('aria-label', t.goalModeToggleLabel);
  toggle.className =
    'inline-flex items-center gap-0.5 rounded-lg border border-line bg-panel-soft p-0.5';

  const makeButton = (targetMode: GoalDisplayMode, label: string): HTMLButtonElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.goalMode = targetMode;
    btn.className = toggleBtnClass;
    btn.textContent = label;
    btn.setAttribute('aria-pressed', String(mode === targetMode));
    btn.addEventListener('click', () => setMode(targetMode));
    return btn;
  };

  const plainBtn = makeButton('plain', t.goalModePlain);
  const leanBtn = makeButton('lean', t.goalModeLean);
  toggle.append(plainBtn, leanBtn);
  heading.append(toggle);

  const intuitionEl = document.createElement('div');
  intuitionEl.dataset.role = 'goal-intuition';
  intuitionEl.hidden = true;
  intuitionEl.className =
    'max-h-[170px] overflow-auto px-3.5 py-2.5 text-[13px] leading-[1.55] text-fg';
  goalEl.after(intuitionEl);

  const syncVisibility = () => {
    plainBtn.setAttribute('aria-pressed', String(mode === 'plain'));
    leanBtn.setAttribute('aria-pressed', String(mode === 'lean'));
    goalPanel.dataset.goalMode = mode;

    if (mode !== 'plain' || !nngReady) {
      intuitionEl.hidden = true;
      goalEl.hidden = false;
      return;
    }

    const parsed = parseLeanGoalToSubgoalCard(lastText);
    if (!parsed) {
      intuitionEl.hidden = true;
      goalEl.hidden = false;
      return;
    }

    renderPlainGoalDom(intuitionEl, translateGoalCardToPlain(parsed, locale), t);
    goalEl.hidden = true;
    intuitionEl.hidden = false;
  };

  const setMode = (nextMode: GoalDisplayMode) => {
    mode = nextMode;
    writeLessonGoalDisplayMode(nextMode);
    syncVisibility();
  };

  const update = (goalText: string) => {
    lastText = goalText;
    syncVisibility();
  };

  void loadNngMessages(locale)
    .then(() => {
      if (!host.isConnected) return;
      nngReady = true;
      syncVisibility();
    })
    .catch(() => {
      // NNG 词典加载失败时静默保持符号模式，不阻塞编辑器。
    });

  syncVisibility();
  return { update, getMode: () => mode, setMode };
};
