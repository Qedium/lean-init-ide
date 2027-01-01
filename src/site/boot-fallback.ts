/**
 * 应用启动失败兜底卡：区分离线与站点发版后的过期 chunk，提供本地化提示与一键刷新。
 */
import type { CoreMessages, Locale } from '../i18n/core';
import { DEFAULT_LOCALE, pickLocalized } from '../i18n/locale-meta';
import { isStaleChunkError } from '../runtime/lean-recovery';

export type BootFailureKind = 'offline' | 'stale-chunk' | 'unknown';

type BootFallbackMessages = Pick<
  CoreMessages['playground'],
  | 'offlineTitle'
  | 'offlineDetail'
  | 'bootFailureTitle'
  | 'bootFailureDetail'
  | 'staleChunkTitle'
  | 'staleChunkDetail'
  | 'reloadPage'
>;

const FALLBACK_MESSAGES: Partial<Record<Locale, BootFallbackMessages>> &
  Record<typeof DEFAULT_LOCALE, BootFallbackMessages> = {
  zh: {
    offlineTitle: '当前处于离线状态',
    offlineDetail: '网络已断开，页面脚本尚未加载完成。请检查网络连接后刷新页面。',
    bootFailureTitle: '页面启动失败',
    bootFailureDetail: '页面资源加载失败，请检查网络或刷新页面后重试。',
    staleChunkTitle: '站点刚发布了新版本',
    staleChunkDetail: '站点刚发布了新版本，当前页面引用的旧脚本分片已过期，请刷新页面后重试。',
    reloadPage: '刷新页面',
  },
  en: {
    offlineTitle: 'You are offline',
    offlineDetail:
      'The network is disconnected and the page scripts could not finish loading. Check your connection and refresh the page.',
    bootFailureTitle: 'Page failed to start',
    bootFailureDetail:
      'Page resources could not be loaded. Check your connection or refresh the page to try again.',
    staleChunkTitle: 'Site updated to a new version',
    staleChunkDetail:
      'The site was just updated and an older script chunk is no longer available. Please refresh the page and try again.',
    reloadPage: 'Refresh page',
  },
};

const OFFLINE_ERROR_RE =
  /failed to fetch|networkerror|network error|load failed|err_internet_disconnected|err_network|offline|network request failed/i;

export const errorMessageOf = (error: unknown): string => {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  if (typeof error === 'string') return error;
  if (typeof error === 'number' || typeof error === 'boolean' || typeof error === 'bigint') {
    return String(error);
  }
  return '';
};

/** 离线优先于过期 chunk：离线时动态 import 同样会报 Failed to fetch dynamically imported module。 */
export const classifyBootFailure = (
  error: unknown,
  options: { readonly online?: boolean } = {},
): BootFailureKind => {
  const online = options.online ?? true;
  if (!online) return 'offline';
  const message = errorMessageOf(error);
  if (isStaleChunkError(message)) return 'stale-chunk';
  if (OFFLINE_ERROR_RE.test(message)) return 'offline';
  return 'unknown';
};

export type ShowBootFallbackOptions = {
  readonly online?: boolean;
  readonly onReload?: () => void;
  readonly messages?: Partial<BootFallbackMessages>;
};

export const showBootFallback = (
  root: HTMLElement,
  locale: Locale,
  error: unknown,
  options: ShowBootFallbackOptions = {},
): BootFailureKind => {
  const online = options.online ?? (typeof navigator === 'undefined' ? true : navigator.onLine);
  const kind = classifyBootFailure(error, { online });
  const base = pickLocalized(locale, FALLBACK_MESSAGES);
  const messages = { ...base, ...options.messages };
  const title =
    kind === 'offline'
      ? messages.offlineTitle
      : kind === 'stale-chunk'
        ? messages.staleChunkTitle
        : messages.bootFailureTitle;
  const detail =
    kind === 'offline'
      ? messages.offlineDetail
      : kind === 'stale-chunk'
        ? messages.staleChunkDetail
        : messages.bootFailureDetail;

  const doc = root.ownerDocument ?? document;
  const card = doc.createElement('section');
  card.dataset.role = 'boot-fallback';
  card.dataset.kind = kind;
  card.setAttribute('role', 'alert');
  card.className =
    'mx-auto my-16 flex max-w-[460px] flex-col items-center gap-3 rounded-2xl border border-err/45 bg-panel p-6 text-center shadow-[var(--shadow)]';

  const heading = doc.createElement('h1');
  heading.className = 'm-0 text-lg font-bold text-err';
  heading.textContent = title;

  const detailEl = doc.createElement('p');
  detailEl.dataset.role = 'boot-fallback-detail';
  detailEl.className = 'm-0 text-sm leading-relaxed text-muted';
  detailEl.textContent = detail;

  const errorEl = doc.createElement('p');
  errorEl.dataset.role = 'boot-fallback-error';
  errorEl.className = 'm-0 max-w-full break-words font-mono text-xs leading-normal text-muted';
  errorEl.textContent = errorMessageOf(error);

  const reload = doc.createElement('button');
  reload.type = 'button';
  reload.dataset.role = 'boot-reload';
  reload.className =
    'inline-flex min-h-10 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center justify-center rounded-[9px] border border-transparent bg-accent px-5 py-2.5 text-sm font-[650] text-accent-contrast transition hover:brightness-[1.06]';
  reload.textContent = messages.reloadPage;
  reload.addEventListener(
    'click',
    () => {
      if (options.onReload) options.onReload();
      else if (typeof location !== 'undefined') location.reload();
    },
    { once: true },
  );

  card.append(heading, detailEl, errorEl, reload);
  root.replaceChildren(card);
  return kind;
};
