import type { CoreMessages } from './types';
import { createLocaleLoader, localeLoaderFor } from './locale';

export type { CoreMessages } from './types';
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
  localeLoaderFor('core'),
  (locale) =>
    `Core i18n for "${locale}" is not loaded; call await loadCoreMessages("${locale}") or loadLocale("${locale}") first.`,
);

export const loadCoreMessages = coreLoader.load;
export const coreMessagesFor = coreLoader.get;
