import { createLocaleLoader } from '../core/locale';
import type { NngMessages } from '../types';

export type { NngMessages } from '../types';

const nngLoader = createLocaleLoader<NngMessages>(
  {
    zh: () => import('./zh').then((mod) => mod.nngZh),
    en: () => import('./en').then((mod) => mod.nngEn),
  },
  (locale) =>
    `NNG i18n for "${locale}" is not loaded; call await loadNngMessages("${locale}") or loadLocale("${locale}") first.`,
);

export const loadNngMessages = nngLoader.load;
export const nngMessagesFor = nngLoader.get;
export const primeNngMessages = nngLoader.prime;
