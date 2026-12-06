import type { CoreMessages } from '../types';
import { createLocaleLoader } from './locale';

export type { CoreMessages } from '../types';
export {
  createLocaleLoader,
  detectLocale,
  isLocale,
  LOCALES,
  localeLabel,
  otherLocale,
  readLocalePreference,
  rememberLocale,
  shouldLocalizeRoot,
  type Locale,
  type RootLocaleInput,
} from './locale';

const coreLoader = createLocaleLoader<CoreMessages>(
  {
    zh: () => import('./zh').then((mod) => mod.coreZh),
    en: () => import('./en').then((mod) => mod.coreEn),
  },
  (locale) =>
    `Core i18n for "${locale}" is not loaded; call await loadCoreMessages("${locale}") or loadLocale("${locale}") first.`,
);

export const loadCoreMessages = coreLoader.load;
export const coreMessagesFor = coreLoader.get;
export const primeCoreMessages = coreLoader.prime;
