import { localizedAt } from '../i18n/content-store';
import type { LocalizedText } from '../i18n/core/types';
import type { GameLevel, GameWorld } from './nng-prelude-extended';
import type {
  NngLevel,
  NngQuickChip,
  NngTacticId,
  NngTacticUnlock,
  NngTheoremUnlock,
  NngDefinitionUnlock,
  NngWorld,
} from './nng-level-types';

/** 保留源对象原型与 getter 描述符的浅拷贝，避免在构造派生关卡时提前求值懒加载文案。 */
export const cloneWithDescriptors = <T extends object>(
  source: T,
  extra: Record<string, PropertyDescriptor> = {},
): T =>
  Object.create(Object.getPrototypeOf(source), {
    ...Object.getOwnPropertyDescriptors(source),
    ...extra,
  }) as T;

/** 在保留源对象 getter 描述符的前提下覆写若干普通数据字段。 */
export const withDescriptors = <T extends object>(source: T, values: Record<string, unknown>): T =>
  cloneWithDescriptors(
    source,
    Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        key,
        { value, enumerable: true, writable: true, configurable: true },
      ]),
    ),
  );

export type NngWorldMeta = Pick<NngWorld, 'id' | 'order' | 'badge'>;

export const localizeNngWorld = (meta: NngWorldMeta): NngWorld => {
  const key = `nng:${meta.id}`;
  return {
    ...meta,
    get title() {
      return localizedAt('gameWorlds', key, 'title');
    },
    get subtitle() {
      return localizedAt('gameWorlds', key, 'subtitle');
    },
    get summary() {
      return localizedAt('gameWorlds', key, 'summary');
    },
  };
};

export type NngLevelMeta = Omit<
  NngLevel,
  | 'title'
  | 'story'
  | 'hints'
  | 'statement'
  | 'starter'
  | 'solution'
  | 'conclusion'
  | 'unlocksTactics'
  | 'unlocksTheorems'
  | 'unlocksDefinitions'
  | 'quickChips'
> & {
  readonly hints: readonly { readonly hidden: boolean; readonly strict?: boolean }[];
  readonly unlocksTactics: readonly {
    readonly id: NngTacticId;
    readonly code: string;
    readonly hidden?: boolean;
  }[];
  readonly unlocksTheorems: readonly { readonly name: string }[];
  readonly unlocksDefinitions: readonly { readonly name: string }[];
  readonly quickChips: readonly {
    readonly snippet: string;
    readonly kind: 'tactic' | 'lemma';
  }[];
  readonly statementCode: string;
  readonly starterCode: string;
  readonly solutionCode: string;
};

export const localizeNngLevel = (meta: NngLevelMeta): NngLevel => {
  const {
    statementCode,
    starterCode,
    solutionCode,
    hints,
    unlocksTactics,
    unlocksTheorems,
    unlocksDefinitions,
    quickChips,
    ...rest
  } = meta;
  const key = `nng:${meta.slug}`;
  const text = (path: string): LocalizedText => localizedAt('gameLevels', key, path);
  return {
    ...rest,
    get title() {
      return text('title');
    },
    get story() {
      return text('story');
    },
    get hints() {
      return hints.map((hint, index) => ({
        ...hint,
        get text(): LocalizedText {
          return text(`hints.${index}`);
        },
      }));
    },
    get statement(): LocalizedText {
      return { zh: statementCode, en: statementCode };
    },
    get starter(): LocalizedText {
      return { zh: starterCode, en: starterCode };
    },
    get solution(): LocalizedText {
      return { zh: solutionCode, en: solutionCode };
    },
    get conclusion() {
      return text('conclusion');
    },
    get unlocksTactics(): NngTacticUnlock[] {
      return unlocksTactics.map((tactic, index) => ({
        ...tactic,
        get name(): LocalizedText {
          return text(`unlocksTactics.${index}.name`);
        },
        get doc(): LocalizedText {
          return text(`unlocksTactics.${index}.doc`);
        },
      }));
    },
    get unlocksTheorems(): NngTheoremUnlock[] {
      return unlocksTheorems.map((theorem, index) => ({
        ...theorem,
        get doc(): LocalizedText {
          return text(`unlocksTheorems.${index}.doc`);
        },
      }));
    },
    get unlocksDefinitions(): NngDefinitionUnlock[] {
      return unlocksDefinitions.map((definition, index) => ({
        ...definition,
        get notation(): LocalizedText {
          return text(`unlocksDefinitions.${index}.notation`);
        },
        get doc(): LocalizedText {
          return text(`unlocksDefinitions.${index}.doc`);
        },
      }));
    },
    get quickChips(): NngQuickChip[] {
      return quickChips.map((chip, index) => ({
        ...chip,
        get label(): LocalizedText {
          return text(`quickChips.${index}`);
        },
      }));
    },
  } as NngLevel;
};

export type GameWorldMeta = Omit<GameWorld, 'title' | 'subtitle' | 'summary'>;

export const localizeGameWorld = (meta: GameWorldMeta): GameWorld => {
  const key = `${meta.game}:${meta.id}`;
  return {
    ...meta,
    get title() {
      return localizedAt('gameWorlds', key, 'title');
    },
    get subtitle() {
      return localizedAt('gameWorlds', key, 'subtitle');
    },
    get summary() {
      return localizedAt('gameWorlds', key, 'summary');
    },
  };
};

export type GameLevelMeta = Omit<
  GameLevel,
  'title' | 'story' | 'hints' | 'statement' | 'starter' | 'solution' | 'conclusion'
> & {
  readonly hints: readonly { readonly hidden: boolean; readonly strict?: boolean }[];
  readonly statementCode: string;
  readonly starterCode: string;
  readonly solutionCode: string;
};

export const localizeGameLevel = (meta: GameLevelMeta): GameLevel => {
  const { statementCode, starterCode, solutionCode, hints, ...rest } = meta;
  const key = `${meta.game}:${meta.slug}`;
  const text = (path: string): LocalizedText => localizedAt('gameLevels', key, path);
  return {
    ...rest,
    get title() {
      return text('title');
    },
    get story() {
      return text('story');
    },
    get hints() {
      return hints.map((hint, index) => ({
        ...hint,
        get text(): LocalizedText {
          return text(`hints.${index}`);
        },
      }));
    },
    get statement(): LocalizedText {
      return { zh: statementCode, en: statementCode };
    },
    get starter(): LocalizedText {
      return { zh: starterCode, en: starterCode };
    },
    get solution(): LocalizedText {
      return { zh: solutionCode, en: solutionCode };
    },
    get conclusion() {
      return text('conclusion');
    },
  } as GameLevel;
};
