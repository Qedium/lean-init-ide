import {
  playgroundStarter,
  resolveChallengeParam,
  type LocalizedText,
} from '../challenges/challenges';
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

export type PlaygroundMisconception = {
  readonly id: 'exact-prop-hyp' | 'zero-add-rfl' | 'apply-order-reversed';
  readonly title: LocalizedText;
  readonly summary: LocalizedText;
  readonly code: LocalizedText;
  /** 预生成的 deflate-raw Base64URL 快照 hash，供静态 SSR 直接渲染 `#codez=` 入口。 */
  readonly hashes: LocalizedText;
};

/**
 * 课堂“典型误区” `#codez=` 快照：每段代码都会触发一次内核报错，方便教师
 * 在 20 秒内演示“内核报错 → 一步修绿”。
 */
export const PLAYGROUND_MISCONCEPTIONS: readonly PlaygroundMisconception[] = [
  {
    id: 'exact-prop-hyp',
    title: { zh: 'exact P 误当证明', en: 'exact P vs. exact hp' },
    summary: {
      zh: '目标 P 需要证据 hp，误写 exact P 会报类型不匹配；改成 exact hp 一步修绿。',
      en: 'Goal P needs the hypothesis hp; exact P fails with a type mismatch. Use exact hp to go green in one step.',
    },
    code: {
      zh: `-- 典型误区：目标 P 与假设 P 同名，误把命题 P 当作证明 hp
theorem exact_hyp_mixup (P : Prop) (hp : P) : P := by
  exact P
`,
      en: `-- Common mistake: the proposition P and the proof hp share a name; \`exact P\` uses the Prop instead of hp
theorem exact_hyp_mixup (P : Prop) (hp : P) : P := by
  exact P
`,
    },
    hashes: {
      zh: '#codez=09VVeNq64-m87hfr1z_t2fV-z6zns9c9W9CuEKDwZEff08b2F-v2KQQoPJ3Q83RC7_s9PS_Wr3_W1fV04t6Xi2aAxPdOfrJ3zov1jc9m9ClkFHCVZKTmF6XmKqRWJCaXxGdUFsTnZlaUFihoBChYKQQU5RdoKmhkFIDYmiBCwcpWIamSSwGiXiGACwA',
      en: '#codez=NYxBCsMwDATvecUek0M-4NJTP-AfJGqjIlNsCcuB5Pclpr0swzK784yH5qwFOXmjDwc0YVhVU08taUEEle3f6hticKHKIBTKfMPKB70a4ord2bsZqxpS8ca0oW-GJqyVM7q8yGlLTsduGCNC9yeMYhdPVyDc8TwH4Hc-fAE',
    },
  },
  {
    id: 'zero-add-rfl',
    title: { zh: '0 + n 误用 rfl', en: '0 + n with rfl' },
    summary: {
      zh: '0 + n 不能靠 rfl 展开；把 rfl 换成 omega 一步修绿。',
      en: '0 + n is not definitionally equal to n; replace rfl with omega to go green in one step.',
    },
    code: {
      zh: `-- 典型误区：以为 0 + n = n 可以直接 rfl
theorem zero_add_rfl_misuse (n : Nat) : 0 + n = n := by
  rfl
`,
      en: `-- Common mistake: assuming 0 + n = n closes by rfl
theorem zero_add_rfl_misuse (n : Nat) : 0 + n = n := by
  rfl
`,
    },
    hashes: {
      zh: '#codez=09VVeNq64-m87hfr1z_t2fV-z6wnu5c-2bFLwUBBWyFPwVYhT-Fp__onu5c-n73lWd9ShaK0HK6SjNT8otRcharUovz4xJSU-KK0nPjczOLS4lQFjTwFKwW_xBJNBSskI6xsFZIquRTAugE',
      en: '#codez=TcuxCsIwEIDhvU_xjxYpOAc6ufsKIbVXG8xdIJcO9ekFJ7_9mybuVbUamr2ntwSS-6HZXty4YswYz1JdnOWkbWXou9QmykdajWldY9tK1OyHCxcj8Eh9JPz9MLOcA7_9BQ',
    },
  },
  {
    id: 'apply-order-reversed',
    title: { zh: 'apply 顺序写反', en: 'Reversed apply order' },
    summary: {
      zh: '目标 R 要先 apply h2 再 apply h1；交换两行顺序一步修绿。',
      en: 'Goal R needs apply h2 before apply h1; swap the two lines to go green in one step.',
    },
    code: {
      zh: `-- 典型误区：apply h1 与 apply h2 顺序写反
theorem apply_order_misuse (P Q R : Prop) (h1 : P → Q) (h2 : Q → R) (hp : P) : R := by
  apply h1
  apply h2
  exact hp
`,
      en: `-- Common mistake: applying h1 and h2 in the wrong order
theorem apply_order_misuse (P Q R : Prop) (h1 : P → Q) (h2 : Q → R) (hp : P) : R := by
  apply h1
  apply h2
  exact hp
`,
    },
    hashes: {
      zh: '#codez=09VVeNq64-m87hfr1z_t2fV-z6zEgoKcSoUMQ4UnO_oUoBwjhZcLdz3d1f-0bebT_l6ukozU_KLUXIhsfH5RSmpRfG5mcWlxqoJGgEKgQpCClUJAUX6BpoJGhiGIrfCobZJCIIhrpGClEAjmBoG4BSBZTQUrkBZbhaRKLgWYlYYIphGXgkJqRWJyiUJGARcA',
      en: '#codez=RYw9DoIwAEb3nuKNMDDA2MTJCwAXIFUa2mh_UmqUC3gAj-hJTGFw-9731zScg3PB4-ya1U1LVIz3zfoF06L8jOmwnmw0zxT8QkizTiIbHZJ2R3vavcnZ9bFqqp6BEUmfQqypTFs03_eHoWCHZNhxLBhLWiPL5MRlExynmPYvOwH6pa4ZE8UP',
    },
  },
];

export const renderPlayground = (locale: Locale = 'zh'): string =>
  `<div data-role="playground">${renderLeanMarkup(locale, 'full', coreMessagesFor(locale).playground, undefined, { showExamples: true })}</div>`;

/**
 * 独立进入 Playground 时展示紧凑的一键示例模板栏，支持一键载入
 * `AxiomaticReal`（wasm32 零下载）、`Std`/`Batteries`、`omega` 与 `wasm64` Mathlib 模板。
 */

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
    lessonSlug: lesson?.slug,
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
