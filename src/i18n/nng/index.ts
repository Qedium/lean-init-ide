import { createLocaleLoader, localeLoaderFor } from '../core/locale';
import type { NngMessages } from './types';

export type { GoalPlainMessages, NngMessages, NngStepErrorMessages } from './types';

const nngLoader = createLocaleLoader<NngMessages>(
  localeLoaderFor('nng'),
  (locale) =>
    `NNG i18n for "${locale}" is not loaded; call await loadNngMessages("${locale}") or loadLocale("${locale}") first.`,
);

export const loadNngMessages = nngLoader.load;
export const nngMessagesFor = nngLoader.get;
