import { playgroundStarter, resolveChallengeParam } from '../challenges/challenges';
import { clearSharedCodeHash, decodeSharedCode } from '../site/code-share';
import { renderLeanMarkup, showEditorLoadFailure } from '../components/lean-markup';
import { currentMemoryTier } from '../site/device';
import { draftKeyFor, hashStarter, readDraft } from '../site/draft';
import { coreMessagesFor, type Locale } from '../i18n/core';
import { DEFAULT_LOCALE, pickLocalized } from '../i18n/locale-meta';
import { progressiveHintsLabelEn } from '../i18n/core/en';
import { progressiveHintsLabelZh } from '../i18n/core/zh';
import { loadLessons, type LessonPage } from '../i18n/lessons';
import { inferExtensionsFromImports } from '../runtime/runtime-extensions';
import { getAutoStart } from '../site/settings';
import { escapeHtml, renderInlineCode } from './html';

const PROGRESSIVE_HINTS_LABELS: Partial<Record<Locale, (count: number) => string>> &
  Record<typeof DEFAULT_LOCALE, (count: number) => string> = {
  zh: progressiveHintsLabelZh,
  en: progressiveHintsLabelEn,
};

import { PLAYGROUND_TEMPLATES, type PlaygroundTemplate } from './playground-templates';

export { PLAYGROUND_TEMPLATES, type PlaygroundTemplate };

export const renderPlayground = (locale: Locale = 'zh'): string =>
  `<div data-role="playground">${renderLeanMarkup(locale, 'full', coreMessagesFor(locale).playground, undefined, { showExamples: true })}</div>`;

/**
 * 课程练习会带 ?lesson=<slug> 进入 Playground，顶部固定显示本课题目要求与可选提示，
 * 避免切到编辑器后忘记要证明什么。
 */
const renderLessonNotice = (locale: Locale, lesson: LessonPage): HTMLElement | null => {
  if (!lesson.exercise) return null;
  const t = coreMessagesFor(locale).playground;
  const notice = document.createElement('section');
  notice.dataset.role = 'lesson-notice';
  notice.dataset.lessonSlug = lesson.slug;
  notice.className = 'border-b border-line bg-panel-soft gutter-x py-3';
  const hintList = lesson.exercise.hints?.length
    ? lesson.exercise.hints
    : lesson.exercise.hint
      ? [lesson.exercise.hint]
      : [];
  const hint =
    hintList.length <= 1
      ? hintList[0]
        ? `<details class="mt-2 max-w-[820px] rounded-lg border border-line bg-panel px-3 py-2">
             <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-xs font-[650] text-fg">${escapeHtml(t.lessonNoticeHint)}</summary>
             <p class="mt-1 mb-0 text-xs leading-relaxed text-muted">${renderInlineCode(hintList[0])}</p>
           </details>`
        : ''
      : `<details class="mt-2 max-w-[820px] rounded-lg border border-line bg-panel px-3 py-1.5" data-role="progressive-hints">
           <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-xs font-[650] text-fg">${escapeHtml(pickLocalized(locale, PROGRESSIVE_HINTS_LABELS)(hintList.length))}</summary>
           <div class="mt-1.5 flex flex-col gap-1.5 pb-1">
             ${hintList
               .map(
                 (item, idx) => `
                 <details class="rounded-lg border border-line bg-panel-soft px-3 py-1.5">
                   <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-xs font-[650] text-fg">${escapeHtml(t.lessonNoticeHintStep(idx + 1, hintList.length))}</summary>
                   <p class="mt-1 mb-0 text-xs leading-relaxed text-muted">${renderInlineCode(item)}</p>
                 </details>`,
               )
               .join('')}
           </div>
         </details>`;
  notice.innerHTML = `
    <p class="m-0 text-xs uppercase tracking-[0.08em] text-accent">${escapeHtml(t.lessonNoticeTitle)} · ${escapeHtml(lesson.navTitle)}</p>
    <p class="mt-1 mb-0 text-[13px] font-[650]">${renderInlineCode(lesson.title)} — ${escapeHtml(lesson.exercise.title)}</p>
    <p class="mt-1 mb-0 max-w-[820px] text-[13px] leading-relaxed text-muted">${renderInlineCode(lesson.exercise.body)}</p>
    ${hint}
  `;
  return notice;
};

/**
 * 挑战入口会带 ?challenge=<slug> 过来。题面固定展示；如果本机已有个人草稿，
 * 编辑器仍然先恢复草稿，再由用户显式选择是否换成题目骨架。
 */
const renderChallengeNotice = (
  locale: Locale,
  slug: string,
  title: string,
  body: string,
  hasDraft: boolean,
): HTMLElement => {
  const t = coreMessagesFor(locale).playground;
  const notice = document.createElement('section');
  notice.dataset.role = 'challenge-notice';
  notice.className = 'border-b border-line bg-panel-soft gutter-x py-3';
  const actions = hasDraft
    ? `<div class="mt-2 flex flex-wrap items-center gap-2">
         <button class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg bg-accent px-3 py-1 text-xs font-[650] text-accent-contrast" type="button" data-role="challenge-load">${t.challengeNoticeLoad}</button>
         <button class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center rounded-lg border border-line px-3 py-1 text-xs text-muted hover:text-fg" type="button" data-role="challenge-keep">${t.challengeNoticeKeep}</button>
         <span data-role="challenge-notice-status" role="status" aria-live="polite" class="text-xs text-muted"></span>
       </div>`
    : '';
  notice.innerHTML = `
    <p class="m-0 text-xs uppercase tracking-[0.08em] text-accent">${t.challengeNoticeTitle}</p>
    <p class="mt-1 mb-0 text-[13px] font-[650]">${escapeHtml(title)}</p>
    <p class="mt-1 mb-0 max-w-[820px] text-[13px] leading-relaxed text-muted">${escapeHtml(body)}</p>
    ${hasDraft ? `<p class="mt-1 mb-0 max-w-[820px] text-xs leading-relaxed text-muted">${t.challengeNoticeBody}</p>` : ''}
    ${actions}
  `;
  notice.dataset.challengeSlug = slug;
  return notice;
};

export const mountPlayground = async (root: HTMLElement, locale: Locale): Promise<void> => {
  const host = root.querySelector<HTMLElement>('[data-role="playground"]');
  if (!host) return;

  // 在 3.5MB Monaco 主包异步加载期间捕获点击「启动 Lean」，避免 SSG 首帧按钮静默丢点击。
  let startRequested = false;
  const earlyStartEl = host.querySelector<HTMLButtonElement>('[data-role="start"]');
  const earlyStatusEl = host.querySelector<HTMLElement>('[data-role="status"]');
  const onEarlyStart = () => {
    startRequested = true;
    if (earlyStartEl) earlyStartEl.disabled = true;
    if (earlyStatusEl) {
      earlyStatusEl.textContent = coreMessagesFor(locale).playground.statusLoading;
      earlyStatusEl.dataset.state = 'loading';
    }
  };
  earlyStartEl?.addEventListener('click', onEarlyStart, { once: true });

  // 课程页的「练习」按钮会带 ?lesson=<slug> 过来，直接载入该课的 starter；
  // 挑战页则会带 ?challenge=<slug>，两者同时出现时以课程为准。
  const slug = new URLSearchParams(location.search).get('lesson');
  const lesson = slug ? (await loadLessons(locale)).find((item) => item.slug === slug) : undefined;
  const challenge = lesson ? undefined : resolveChallengeParam(location.search);
  const challengeStarter = challenge ? playgroundStarter(challenge, locale) : undefined;
  const sharedCode = !lesson && !challenge ? await decodeSharedCode(location.hash) : null;
  const code =
    lesson?.exercise?.starter ??
    challengeStarter ??
    sharedCode ??
    coreMessagesFor(locale).playground.defaultCode;
  const draftKey = draftKeyFor(lesson?.slug);
  const draft = challenge
    ? readDraft(draftKey, challengeStarter ? hashStarter(challengeStarter) : undefined)
    : null;
  const hasPersonalDraft = Boolean(
    challenge && draft && challengeStarter !== undefined && draft.code !== challengeStarter,
  );

  // 课程页带过来的练习如果声明了 requires，跳转后自动挂载对应扩展库；
  // 没有声明的老课程再按 starter 里的 import 兜底。
  const requiredExtensions = lesson?.requires ?? inferExtensionsFromImports(code, 'wasm32');

  // 把 3.5MB Monaco 与 LSP 推迟到页面骨架渲染完再按需加载，不阻塞首屏 H1 绘制。
  let createLeanPanel: typeof import('../components/lean-panel').createLeanPanel;
  try {
    ({ createLeanPanel } = await import('../components/lean-panel'));
  } catch {
    earlyStartEl?.removeEventListener('click', onEarlyStart);
    if (earlyStartEl) earlyStartEl.disabled = false;
    showEditorLoadFailure(host, coreMessagesFor(locale).playground, () => {
      host.innerHTML = renderLeanMarkup(
        locale,
        'full',
        coreMessagesFor(locale).playground,
        undefined,
        { showExamples: !lesson && !challenge },
      );
      void mountPlayground(root, locale);
    });
    return;
  }
  earlyStartEl?.removeEventListener('click', onEarlyStart);
  if (earlyStartEl) earlyStartEl.disabled = false;

  let resetTemplatesState = () => {};
  // 低内存设备忽略自动启动偏好：下载 102MB 前必须有明确的人工确认（已点击启动除外）。
  const panel = createLeanPanel(host, {
    variant: 'full',
    code,
    locale,
    ...(lesson ? { lessonSlug: lesson.slug } : {}),
    draftKey,
    showExamples: !lesson && !challenge,
    ...(sharedCode !== null ? { ignoreDraft: true } : {}),
    autoStart: getAutoStart() && currentMemoryTier() !== 'low',
    startImmediately: startRequested,
    ...(requiredExtensions.length ? { requiredExtensions } : {}),
    onReset: () => {
      resetTemplatesState();
      clearSharedCodeHash();
    },
  });

  const examplesMenu = host.querySelector<HTMLDetailsElement>('details[data-role="examples"]');
  if (lesson) {
    examplesMenu?.remove();
    const lessonNotice = renderLessonNotice(locale, lesson);
    if (lessonNotice) host.prepend(lessonNotice);
    return;
  }

  if (!challenge) {
    const buttons = examplesMenu
      ? Array.from(examplesMenu.querySelectorAll<HTMLButtonElement>('[data-template-id]'))
      : [];
    resetTemplatesState = () => {
      for (const button of buttons) {
        button.setAttribute('aria-pressed', 'false');
      }
    };
    for (const button of buttons) {
      button.addEventListener('click', () => {
        const tpl = PLAYGROUND_TEMPLATES.find((item) => item.id === button.dataset.templateId);
        if (!tpl) return;
        const tplCode = tpl.code[locale];
        panel.setCode(tplCode, { focus: true });
        panel.syncMathlibSwitchBanner?.(tplCode);
        if (tpl.requiredExtension) {
          panel.enableExtension?.(tpl.requiredExtension);
        }
        for (const other of buttons) {
          other.setAttribute('aria-pressed', String(other === button));
        }
        if (examplesMenu) examplesMenu.open = false;
      });
    }
    return;
  }

  examplesMenu?.remove();
  const notice = renderChallengeNotice(
    locale,
    challenge.slug,
    challenge.title[locale],
    challenge.body[locale],
    hasPersonalDraft,
  );
  host.prepend(notice);

  const statusEl = notice.querySelector<HTMLElement>('[data-role="challenge-notice-status"]');
  notice
    .querySelector<HTMLButtonElement>('[data-role="challenge-load"]')
    ?.addEventListener('click', () => {
      panel.setCode(playgroundStarter(challenge, locale), { focus: true });
      if (statusEl) statusEl.textContent = coreMessagesFor(locale).playground.challengeLoaded;
    });
  notice
    .querySelector<HTMLButtonElement>('[data-role="challenge-keep"]')
    ?.addEventListener('click', () => {
      if (statusEl) statusEl.textContent = coreMessagesFor(locale).playground.challengeNoticeKept;
    });
};
