/**
 * 自然数游戏（NNG 改编版）右侧引理图鉴（Inventory）结构元数据与按需文案读取。
 */
import { localizedAt } from '../i18n/content-store';
import type { LocalizedText } from '../i18n/core/types';
import { loadGamesContent } from '../i18n/games-content';
import { NNG_LEMMA_DOCS_META } from './nng-lemma-docs-data';

if (typeof window === 'undefined') {
  await Promise.all([loadGamesContent('zh'), loadGamesContent('en')]);
}

export type NngLemmaDoc = {
  readonly name: string;
  readonly sig: string;
  readonly note: LocalizedText;
};

const docFor = (name: string, sig: string): NngLemmaDoc => ({
  name,
  sig,
  get note(): LocalizedText {
    return localizedAt('lemmaDocs', name, '');
  },
});

export const NNG_LEMMA_DOCS: Readonly<Record<string, NngLemmaDoc>> = Object.fromEntries(
  Object.entries(NNG_LEMMA_DOCS_META).map(([name, doc]) => [name, docFor(doc.name, doc.sig)]),
);

export const getLemmaDoc = (name: string): NngLemmaDoc =>
  NNG_LEMMA_DOCS[name] ?? {
    name,
    sig: name,
    get note(): LocalizedText {
      const template = localizedAt('gamesUi', 'lemmaFallback', '');
      return {
        zh: template.zh.replace('{name}', name),
        en: template.en.replace('{name}', name),
      };
    },
  };
