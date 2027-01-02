import { ghostButtonClass } from '../components/ui';
import { REPO_URL } from '../site/feedback';
import { coreMessagesFor, isLocale, otherLocale, rememberLocale, type Locale } from '../i18n/core';
import { LOCALE_META, LOCALES, htmlLangFor } from '../i18n/locale-meta';
import { preloadRouteContent, shouldSkipSpeculativePreload } from '../i18n/route-preload';
import { localePathFor } from '../site/meta';
import { FIRST_LESSON_SLUG, localeHomePath, resolveRoute } from '../site/router';
import {
  readSourcePreference,
  setSourcePreference,
  type AssetSourcePreference,
} from '../runtime/asset-source';
import { clearRuntimeCache } from '../runtime/runtime-cache';
import { getAutoStart, setAutoStart } from '../site/settings';
import { cycleThemePreference, getThemePreference } from '../site/theme';
import type { ThemePreference } from '../site/theme';
import { escapeHtml } from './html';

export type ActivePage =
  | 'home'
  | 'game'
  | 'gameLevel'
  | 'lesson'
  | 'playground'
  | 'privacy'
  | 'reference'
  | 'challenges'
  | 'challenge';

const iconAttrs =
  'width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

const themeIcons: Record<ThemePreference, string> = {
  system: `<svg ${iconAttrs}><rect x="2" y="2.5" width="12" height="8.5" rx="1.2"/><path d="M6 13.5h4"/></svg>`,
  light: `<svg ${iconAttrs}><circle cx="8" cy="8" r="3"/><path d="M8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M12.6 3.4l-1 1M4.4 11.6l-1 1"/></svg>`,
  dark: `<svg ${iconAttrs}><path d="M13 9.6A5.5 5.5 0 0 1 6.4 3 5.5 5.5 0 1 0 13 9.6Z"/></svg>`,
};

const slidersIcon = `<svg ${iconAttrs}><path d="M2 4.5h3M9 4.5h5M2 11.5h5M11 11.5h3"/><circle cx="7" cy="4.5" r="1.6"/><circle cx="9" cy="11.5" r="1.6"/></svg>`;

export type LayoutUrl = {
  pathname: string;
  search?: string;
  hash?: string;
};

/** 规范化语言切换目标，确保结果始终停留在站内相对路径并隔离畸形输入。 */
export const resolveSwitchHrefTo = (
  url: LayoutUrl,
  currentLocale: Locale,
  targetLocale: Locale,
): string => {
  const raw = `${localePathFor(url.pathname, targetLocale)}${url.search ?? ''}${url.hash ?? ''}`;
  try {
    const parsed = new URL(raw, 'https://lean-init-ide.invalid');
    if (parsed.origin === 'https://lean-init-ide.invalid') {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    // 畸形路径回落到目标语言首页，避免拼出非法 href。
  }
  return localeHomePath(targetLocale === currentLocale ? otherLocale(currentLocale) : targetLocale);
};

export const resolveSwitchHref = (url: LayoutUrl, locale: Locale): string =>
  resolveSwitchHrefTo(url, locale, otherLocale(locale));

export const renderLayout = (
  locale: Locale,
  active: ActivePage,
  content: string,
  url: LayoutUrl = typeof location !== 'undefined' ? location : { pathname: `/${locale}/` },
): string => {
  const t = coreMessagesFor(locale);
  const homeHref = localeHomePath(locale);
  // 切换语言时保留查询串：练习页的 ?lesson= 不能丢，否则会退回空白编辑器。
  const otherLocales = LOCALES.filter((candidate) => candidate !== locale);
  const switchLinks = otherLocales
    .map((target, index) => {
      const href = escapeHtml(resolveSwitchHrefTo(url, locale, target));
      const idAttr = index === 0 ? ' id="lang-switch"' : '';
      return `<a${idAttr} data-locale-switch="${target}" class="${ghostButtonClass} max-[1024px]:size-11 max-[1024px]:px-0 touch:min-h-11" href="${href}" title="${escapeHtml(LOCALE_META[target].label)}" aria-label="${escapeHtml(LOCALE_META[target].label)}"><span class="max-[1024px]:hidden">${escapeHtml(LOCALE_META[target].label)}</span><span class="hidden text-xs font-semibold max-[1024px]:inline">${escapeHtml(LOCALE_META[target].shortLabel)}</span></a>`;
    })
    .join('');
  const pref = getThemePreference();
  const themeLabel = `${t.theme.label} · ${t.theme[pref]}`;

  const navItems: Array<{ page: ActivePage; href: string; label: string }> = [
    { page: 'home', href: homeHref, label: t.nav.home },
    { page: 'game', href: `/${locale}/game`, label: t.nav.game },
    { page: 'lesson', href: `/${locale}/learn/${FIRST_LESSON_SLUG}`, label: t.nav.lesson },
    { page: 'playground', href: `/${locale}/playground`, label: t.nav.playground },
    { page: 'reference', href: `/${locale}/reference`, label: t.nav.reference },
    { page: 'challenges', href: `/${locale}/challenges`, label: t.nav.challenges },
  ];

  const navLink = (isActive: boolean) =>
    isActive
      ? 'inline-flex h-9 min-h-9 shrink-0 items-center whitespace-nowrap rounded-lg bg-accent-soft px-2.5 text-[13.5px] leading-none text-fg no-underline max-[1024px]:h-auto max-[1024px]:min-h-11 min-[1025px]:px-3 min-[1025px]:text-[15px] touch:h-auto touch:min-h-11'
      : 'inline-flex h-9 min-h-9 shrink-0 items-center whitespace-nowrap rounded-lg px-2.5 text-[13.5px] leading-none text-muted no-underline hover:bg-panel-soft hover:text-fg max-[1024px]:h-auto max-[1024px]:min-h-11 min-[1025px]:px-3 min-[1025px]:text-[15px] touch:h-auto touch:min-h-11';

  const nav = navItems
    .map((item) => {
      const isActive =
        item.page === 'game'
          ? active === 'game' || active === 'gameLevel'
          : item.page === 'challenges'
            ? active === 'challenges' || active === 'challenge'
            : item.page === active;
      const ariaCurrent = isActive ? ' aria-current="page"' : '';
      return `<a class="${navLink(isActive)}" href="${item.href}"${ariaCurrent}>${item.label}</a>`;
    })
    .join('');

  const isPlayground = active === 'playground';

  return `
    <header class="sticky top-0 z-20 border-b border-line bg-bg/94 backdrop-blur-md max-[1024px]:relative">
      <a
        href="#main"
        data-role="skip-link"
        class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-3.5 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-contrast focus:no-underline focus:shadow-[var(--shadow)]"
      >${escapeHtml(t.nav.skipToContent)}</a>
      <div class="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-3 gap-y-2 gutter-x py-2.5 min-[1025px]:flex-nowrap min-[1025px]:gap-x-4 min-[1025px]:py-3.5">
        <a class="order-1 inline-flex min-h-9 min-w-0 items-center gap-2.5 whitespace-nowrap font-[650] text-fg no-underline max-[1024px]:min-h-11 touch:min-h-11" href="${homeHref}">
          <span class="grid size-7 shrink-0 place-items-center rounded-lg bg-accent text-[17px] font-bold text-accent-contrast">λ</span>
          <span class="truncate">Lean Init IDE</span>
        </a>
        <nav class="order-3 flex w-full min-w-0 flex-wrap items-center gap-1 min-[1025px]:order-2 min-[1025px]:ml-2 min-[1025px]:w-auto min-[1025px]:flex-1 min-[1025px]:flex-nowrap">${nav}</nav>
        <div data-nosnippet class="order-2 ml-auto flex shrink-0 items-center gap-1.5 max-[400px]:gap-1 min-[1025px]:order-3 min-[1025px]:ml-0 min-[1025px]:gap-2">
          <div data-role="locale-switcher" class="flex items-center gap-1.5" aria-label="${escapeHtml(t.language.label)}">${switchLinks}</div>
          <button
            id="theme-toggle"
            class="${ghostButtonClass} max-[1024px]:size-11 max-[1024px]:px-0 touch:min-h-11"
            type="button"
            title="${themeLabel}"
            aria-label="${themeLabel}"
          >
            <span data-theme-text class="max-[1024px]:hidden">${themeLabel}</span>
            <span data-theme-icon class="hidden max-[1024px]:block">${themeIcons[pref]}</span>
          </button>
          <div class="relative">
            <button
              id="settings-toggle"
              class="${ghostButtonClass} max-[1024px]:size-11 max-[1024px]:px-0 touch:min-h-11"
              type="button"
              aria-expanded="false"
              aria-controls="settings-panel"
              aria-label="${t.settings.label}"
            >
              <span class="max-[1024px]:hidden">${t.settings.label}</span>
              <span class="hidden max-[1024px]:block">${slidersIcon}</span>
            </button>
            <div
              id="settings-panel"
              data-nosnippet
              class="absolute right-0 top-[calc(100%+8px)] z-30 w-[min(320px,calc(100vw-32px))] rounded-xl border border-line bg-panel p-4 shadow-[var(--shadow)] max-[1024px]:max-h-[calc(100dvh-160px)] max-[1024px]:overflow-y-auto max-[1024px]:overscroll-contain"
              hidden
            >
              <h2 class="mt-0 mb-3 text-xs font-[650] uppercase tracking-[0.07em] text-muted">${t.settings.title}</h2>
              <label class="flex min-h-11 cursor-pointer items-start gap-3 py-1">
                <input id="auto-start" class="mt-[3px] size-4 shrink-0 accent-accent" type="checkbox" />
                <span>
                  <strong class="block text-[13px] font-semibold">${t.settings.autoStart}</strong>
                  <small class="mt-1 block text-xs leading-normal text-muted">${t.settings.autoStartHint}</small>
                </span>
              </label>
              <div class="mt-4 border-t border-line pt-3">
                <label for="download-source" class="block text-[13px] font-semibold">${t.settings.downloadSource}</label>
                <select
                  id="download-source"
                  class="mt-1.5 w-full min-h-9 rounded-lg border border-line bg-bg px-2.5 text-[13px] text-fg focus:border-accent focus:outline-none"
                >
                  <option value="">${t.settings.downloadSourceAuto}</option>
                  <option value="mirror">${t.settings.downloadSourceMirror}</option>
                  <option value="cdn">${t.settings.downloadSourceCdn}</option>
                </select>
                <small class="mt-1.5 block text-xs leading-normal text-muted">${t.settings.downloadSourceHint}</small>
              </div>
              <div class="mt-4 border-t border-line pt-3">
                <button
                  id="clear-cache"
                  class="${ghostButtonClass} w-full justify-center"
                  type="button"
                >${t.settings.clearCache}</button>
                <small class="mt-2 block text-xs leading-normal text-muted">${t.settings.clearCacheHint}</small>
                <small
                  id="clear-cache-status"
                  class="mt-2 block text-xs leading-normal"
                  role="status"
                  aria-live="polite"
                  hidden
                ></small>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
    <main
      id="main"
      tabindex="-1"
      class="${isPlayground ? 'w-full max-w-none p-0' : 'mx-auto w-full max-w-[1600px] gutter-x pb-12 pt-[clamp(20px,3vw,40px)]'} flex-1 outline-none"
    >${content}</main>
    <footer
      class="mx-auto flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-2 gutter-x pb-6 pt-4 text-[13.5px] text-muted ${isPlayground ? 'max-w-none' : 'max-w-[1600px]'}"
    >
      <span>${t.footer.note}</span>
      <span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <a class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 items-center rounded-md px-2 text-muted no-underline hover:text-fg hover:underline" href="${REPO_URL}" target="_blank" rel="noreferrer">${t.footer.repo}</a>
        <a class="inline-flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 items-center rounded-md px-2 text-muted no-underline hover:text-fg hover:underline" href="/${locale}/privacy">${t.footer.privacy}</a>
        <span class="px-1">${t.footer.license}</span>
      </span>
    </footer>
  `;
};

export const LOCALE_DRAFT_STORAGE_KEY = 'lean:locale-switch-draft';
const LOCALE_DRAFT_TTL_MS = 5 * 60 * 1000;

type DraftFieldEntry = {
  key: string;
  value: string;
};

type LocaleSwitchDraftPayload = {
  routeKey: string;
  savedAt: number;
  fields: DraftFieldEntry[];
  dismissedPrompts: string[];
};

const DRAFT_CONTROL_SELECTOR =
  'textarea, input:not([type]), input[type="text"], input[type="search"]';
const PROMPT_SELECTOR = '[data-role="runtime-banner"], [data-role="runtime-prompt"]';

const localeRouteKey = (pathname: string, search = ''): string => {
  const stripped = pathname.replace(/^\/(?:zh|en)(?=\/|$)/, '') || '/';
  return `${stripped}${search}`;
};

const draftControlKey = (el: HTMLInputElement | HTMLTextAreaElement, index: number): string => {
  if (el.id) return `id:${el.id}`;
  if (el.name) return `name:${el.name}`;
  if (el.dataset.role) return `role:${el.dataset.role}`;
  return `idx:${el.tagName.toLowerCase()}:${index}`;
};

const promptKey = (el: HTMLElement): string | null => {
  if (el.id) return `#${el.id}`;
  if (el.dataset.role) return `[data-role="${el.dataset.role}"]`;
  return null;
};

const collectActiveDrafts = (root: HTMLElement): DraftFieldEntry[] => {
  const fields: DraftFieldEntry[] = [];
  const controls = root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
    DRAFT_CONTROL_SELECTOR,
  );
  controls.forEach((el, index) => {
    if (el.closest('#settings-panel')) return;
    if (!el.value) return;
    fields.push({ key: draftControlKey(el, index), value: el.value });
  });
  return fields;
};

const collectDismissedPrompts = (root: HTMLElement): string[] => {
  const dismissed: string[] = [];
  root.querySelectorAll<HTMLElement>(PROMPT_SELECTOR).forEach((el) => {
    if (!el.hidden) return;
    const key = promptKey(el);
    if (key) dismissed.push(key);
  });
  return dismissed;
};

const stashLocaleDraft = (root: HTMLElement, targetHref: string): void => {
  if (typeof sessionStorage === 'undefined') return;
  const fields = collectActiveDrafts(root);
  const dismissedPrompts = collectDismissedPrompts(root);
  if (fields.length === 0 && dismissedPrompts.length === 0) return;

  let routeKey: string;
  try {
    const parsed = new URL(targetHref, 'https://lean-init-ide.invalid');
    routeKey = localeRouteKey(parsed.pathname, parsed.search);
  } catch {
    return;
  }

  const payload: LocaleSwitchDraftPayload = {
    routeKey,
    savedAt: Date.now(),
    fields,
    dismissedPrompts,
  };
  try {
    sessionStorage.setItem(LOCALE_DRAFT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // 隐私模式或存储配额已满时静默降级，不阻断正常语言切换导航。
  }
};

const restoreLocaleDraft = (root: HTMLElement): void => {
  if (typeof sessionStorage === 'undefined' || typeof location === 'undefined') return;
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(LOCALE_DRAFT_STORAGE_KEY);
    if (raw !== null) sessionStorage.removeItem(LOCALE_DRAFT_STORAGE_KEY);
  } catch {
    return;
  }
  if (!raw) return;

  let payload: LocaleSwitchDraftPayload;
  try {
    payload = JSON.parse(raw) as LocaleSwitchDraftPayload;
  } catch {
    return;
  }
  if (
    !payload ||
    typeof payload.routeKey !== 'string' ||
    typeof payload.savedAt !== 'number' ||
    Date.now() - payload.savedAt > LOCALE_DRAFT_TTL_MS
  ) {
    return;
  }
  if (payload.routeKey !== localeRouteKey(location.pathname, location.search)) return;

  if (Array.isArray(payload.dismissedPrompts) && payload.dismissedPrompts.length > 0) {
    const dismissed = new Set(
      payload.dismissedPrompts.filter(
        (selector): selector is string => typeof selector === 'string',
      ),
    );
    root.querySelectorAll<HTMLElement>(PROMPT_SELECTOR).forEach((promptEl) => {
      const key = promptKey(promptEl);
      if (key && dismissed.has(key)) promptEl.hidden = true;
    });
  }

  if (Array.isArray(payload.fields) && payload.fields.length > 0) {
    const controls = Array.from(
      root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(DRAFT_CONTROL_SELECTOR),
    );
    const byKey = new Map<string, HTMLInputElement | HTMLTextAreaElement>();
    controls.forEach((el, index) => {
      if (el.closest('#settings-panel')) return;
      byKey.set(draftControlKey(el, index), el);
    });
    for (const entry of payload.fields) {
      if (!entry || typeof entry.key !== 'string' || typeof entry.value !== 'string') continue;
      const target = byKey.get(entry.key);
      if (!target) continue;
      target.value = entry.value;
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
};

let layoutAbortController: AbortController | null = null;

export const bindLayout = (root: HTMLElement, locale: Locale) => {
  layoutAbortController?.abort();
  layoutAbortController = new AbortController();
  const { signal } = layoutAbortController;

  const t = coreMessagesFor(locale);
  const themeButton = root.querySelector<HTMLButtonElement>('#theme-toggle');

  restoreLocaleDraft(root);

  const paintThemeButton = () => {
    if (!themeButton) return;
    const pref: ThemePreference = getThemePreference();
    const label = `${t.theme.label} · ${t.theme[pref]}`;
    themeButton.title = label;
    themeButton.setAttribute('aria-label', label);
    const text = themeButton.querySelector<HTMLElement>('[data-theme-text]');
    if (text) text.textContent = label;
    const icon = themeButton.querySelector<HTMLElement>('[data-theme-icon]');
    if (icon) icon.innerHTML = themeIcons[pref];
  };

  themeButton?.addEventListener(
    'click',
    () => {
      cycleThemePreference();
      paintThemeButton();
    },
    { signal },
  );

  root.querySelectorAll<HTMLAnchorElement>('[data-locale-switch]').forEach((link) => {
    link.addEventListener(
      'click',
      () => {
        const target = link.dataset.localeSwitch;
        if (isLocale(target)) rememberLocale(target);
        const href = link.getAttribute('href');
        if (href) stashLocaleDraft(root, href);
      },
      { signal },
    );
  });

  const preloadedRouteKeys = new Set<string>();
  const hintRoutePreload = (link: HTMLAnchorElement) => {
    if (shouldSkipSpeculativePreload() || typeof location === 'undefined') return;
    let parsed: URL;
    try {
      parsed = new URL(link.getAttribute('href') ?? '', location.origin);
    } catch {
      return;
    }
    if (parsed.origin !== location.origin) return;
    const resolution = resolveRoute(parsed.pathname, locale);
    if (resolution.kind !== 'route') return;
    const hasChallengeQuery = parsed.searchParams.has('challenge');
    const key = `${resolution.route.locale}:${resolution.route.page}:${hasChallengeQuery ? '1' : '0'}`;
    if (preloadedRouteKeys.has(key)) return;
    preloadedRouteKeys.add(key);
    // 悬停/聚焦预取仅作投机提示；真实跳转时的加载失败由 main.ts boot() 统一兜底并提示用户。
    void preloadRouteContent(resolution.route.locale, resolution.route.page, {
      hasChallengeQuery,
    }).catch(() => {
      preloadedRouteKeys.delete(key);
    });
  };
  root.querySelectorAll<HTMLAnchorElement>('header nav a[href]').forEach((link) => {
    link.addEventListener('pointerenter', () => hintRoutePreload(link), { once: true, signal });
    link.addEventListener('focusin', () => hintRoutePreload(link), { once: true, signal });
  });

  const settingsToggle = root.querySelector<HTMLButtonElement>('#settings-toggle');
  const settingsPanel = root.querySelector<HTMLElement>('#settings-panel');
  const autoStart = root.querySelector<HTMLInputElement>('#auto-start');

  if (autoStart) autoStart.checked = getAutoStart();
  autoStart?.addEventListener('change', () => setAutoStart(autoStart.checked), { signal });

  const downloadSource = root.querySelector<HTMLSelectElement>('#download-source');
  if (downloadSource) {
    void readSourcePreference().then((pref) => {
      downloadSource.value = pref === 'mirror' || pref === 'cdn' ? pref : '';
    });
    downloadSource.addEventListener(
      'change',
      () => {
        const value = downloadSource.value;
        const mode: AssetSourcePreference = value === 'mirror' || value === 'cdn' ? value : null;
        void setSourcePreference(mode);
      },
      { signal },
    );
  }

  const clearCache = root.querySelector<HTMLButtonElement>('#clear-cache');
  const clearCacheStatus = root.querySelector<HTMLElement>('#clear-cache-status');
  clearCache?.addEventListener(
    'click',
    () => {
      if (!clearCache) return;
      const label = clearCache.textContent;
      clearCache.disabled = true;
      clearCache.textContent = t.settings.clearCacheBusy;
      if (clearCacheStatus) {
        clearCacheStatus.hidden = true;
        clearCacheStatus.textContent = '';
      }
      void (async () => {
        try {
          await clearRuntimeCache();
          if (clearCacheStatus) {
            clearCacheStatus.textContent = t.settings.clearCacheDone;
            clearCacheStatus.className = 'mt-2 block text-xs leading-normal text-ok';
            clearCacheStatus.hidden = false;
          }
        } catch {
          if (clearCacheStatus) {
            clearCacheStatus.textContent = t.settings.clearCacheFailed;
            clearCacheStatus.className = 'mt-2 block text-xs leading-normal text-err';
            clearCacheStatus.hidden = false;
          }
        } finally {
          clearCache.disabled = false;
          clearCache.textContent = label;
        }
      })();
    },
    { signal },
  );

  settingsToggle?.addEventListener(
    'click',
    (event) => {
      if (!settingsPanel) return;
      event.stopPropagation();
      settingsPanel.hidden = !settingsPanel.hidden;
      settingsToggle.setAttribute('aria-expanded', String(!settingsPanel.hidden));
    },
    { signal },
  );

  document.addEventListener(
    'click',
    (event) => {
      if (!settingsPanel || settingsPanel.hidden) return;
      const target = event.target;
      if (target instanceof Node && settingsPanel.parentElement?.contains(target)) return;
      settingsPanel.hidden = true;
      settingsToggle?.setAttribute('aria-expanded', 'false');
    },
    { signal },
  );

  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !settingsPanel || settingsPanel.hidden) return;
      settingsPanel.hidden = true;
      settingsToggle?.setAttribute('aria-expanded', 'false');
      settingsToggle?.focus();
    },
    { signal },
  );

  document.documentElement.lang = htmlLangFor(locale);
  paintThemeButton();
};
