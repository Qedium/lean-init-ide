// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readContent, registerContent } from '../i18n/content-store';
import { LOCALES } from '../i18n/locale-meta';
import {
  cloneWithDescriptors,
  localizeGameLevel,
  localizeGameWorld,
  localizeNngLevel,
  localizeNngWorld,
  withDescriptors,
  type GameLevelMeta,
  type GameWorldMeta,
  type NngLevelMeta,
  type NngWorldMeta,
} from './content-localize';
import type { NngWorldId } from './nng-level-types';

const registerPair = (domain: string, key: string, zh: unknown, en: unknown): void => {
  for (const [locale, entry] of [
    ['zh', zh],
    ['en', en],
  ] as const) {
    const existing = (readContent(domain, locale) ?? {}) as Record<string, unknown>;
    registerContent(domain, locale, { ...existing, [key]: entry });
  }
};

const makeNngWorldMeta = (overrides: Partial<NngWorldMeta> = {}): NngWorldMeta => ({
  id: 'addition',
  order: 2,
  badge: 'Addition',
  ...overrides,
});

const makeNngLevelMeta = (overrides: Partial<NngLevelMeta> = {}): NngLevelMeta => ({
  slug: 'missing-level-a',
  world: 'addition',
  order: 1,
  number: 1,
  theoremName: 'zero_add',
  theoremTab: '+',
  goalPreview: 'n : ℕ\n⊢ 0 + n = n',
  allowedTactics: ['rfl', 'rw', 'induction'],
  unlockedLemmas: ['add_zero'],
  statementCode: 'theorem zero_add (n : ℕ) : 0 + n = n',
  starterCode: 'theorem zero_add (n : ℕ) : 0 + n = n := by\n  sorry\n',
  solutionCode:
    'theorem zero_add (n : ℕ) : 0 + n = n := by\n  induction n with\n  | zero => rfl\n  | succ d hd => rw [add_succ, hd]\n',
  hints: [],
  unlocksTactics: [],
  unlocksTheorems: [],
  unlocksDefinitions: [],
  quickChips: [],
  ...overrides,
});

const makeGameWorldMeta = (overrides: Partial<GameWorldMeta> = {}): GameWorldMeta => ({
  id: 'logic-natural',
  game: 'logic',
  order: 1,
  badge: 'Logic',
  ...overrides,
});

const makeGameLevelMeta = (overrides: Partial<GameLevelMeta> = {}): GameLevelMeta => ({
  slug: 'missing-level-b',
  game: 'logic',
  world: 'logic-natural',
  order: 1,
  number: 1,
  theoremName: 'and_comm',
  goalPreview: 'p q : Prop\n⊢ p ∧ q → q ∧ p',
  allowedTactics: ['intro', 'constructor', 'exact'],
  preludeTheorem: '',
  statementCode: 'theorem and_comm (p q : Prop) : p ∧ q → q ∧ p',
  starterCode: 'theorem and_comm (p q : Prop) : p ∧ q → q ∧ p := by\n  sorry\n',
  solutionCode:
    'theorem and_comm (p q : Prop) : p ∧ q → q ∧ p := by\n  intro h\n  exact ⟨h.2, h.1⟩\n',
  hints: [],
  ...overrides,
});

describe('cloneWithDescriptors', () => {
  it('preserves prototype and own data descriptors of the source', () => {
    class Sample {
      readonly base: number;
      constructor(base: number) {
        this.base = base;
      }
      get doubled(): number {
        return this.base * 2;
      }
    }
    const source = new Sample(3);

    const clone = cloneWithDescriptors(source);

    expect(Object.getPrototypeOf(clone)).toBe(Sample.prototype);
    expect(clone).toBeInstanceOf(Sample);
    expect(clone.doubled).toBe(6);
    expect(Object.getOwnPropertyDescriptor(clone, 'base')).toEqual(
      Object.getOwnPropertyDescriptor(source, 'base'),
    );
  });

  it('keeps enumerable and configurable accessor descriptors from object literals', () => {
    const source = {
      base: 3,
      get doubled() {
        return this.base * 2;
      },
    };

    const clone = cloneWithDescriptors(source);
    const sourceGetter = Object.getOwnPropertyDescriptor(source, 'doubled');
    const cloneGetter = Object.getOwnPropertyDescriptor(clone, 'doubled');

    expect(cloneGetter?.get).toBe(sourceGetter?.get);
    expect(cloneGetter?.enumerable).toBe(true);
    expect(cloneGetter?.configurable).toBe(true);
  });

  it('applies extra descriptors without mutating the source object', () => {
    const source = {
      base: 2,
      get doubled() {
        return this.base * 2;
      },
    };

    const clone = cloneWithDescriptors(source, {
      base: { value: 5, writable: true, enumerable: true, configurable: true },
      label: { value: 'copy', writable: false, enumerable: false, configurable: false },
    }) as typeof source & { label: string };

    expect(clone.base).toBe(5);
    expect(clone.doubled).toBe(10);
    expect(source.base).toBe(2);
    expect(source.doubled).toBe(4);
    expect(clone.label).toBe('copy');
    expect(Object.prototype.propertyIsEnumerable.call(clone, 'label')).toBe(false);
    expect(Object.getOwnPropertyDescriptor(clone, 'label')?.writable).toBe(false);
  });

  it('keeps the accessor binding dynamic for the cloned receiver', () => {
    const source = {
      base: 1,
      get doubled() {
        return this.base * 2;
      },
    };

    const first = cloneWithDescriptors(source);
    const second = cloneWithDescriptors(source);

    first.base = 7;
    expect(first.doubled).toBe(14);
    expect(second.doubled).toBe(2);
    expect(source.doubled).toBe(2);
  });
});

describe('withDescriptors', () => {
  it('overwrites data fields while preserving remaining getter descriptors', () => {
    const source = {
      base: 2,
      get doubled() {
        return this.base * 2;
      },
    };

    const clone = withDescriptors(source, { base: 6 });

    expect(clone.base).toBe(6);
    expect(clone.doubled).toBe(12);
    expect(Object.getOwnPropertyDescriptor(clone, 'doubled')?.get).toBe(
      Object.getOwnPropertyDescriptor(source, 'doubled')?.get,
    );
    expect(source.base).toBe(2);
    expect(source.doubled).toBe(4);
  });

  it('defines overwritten keys as enumerable, writable, and configurable data properties', () => {
    const source = {
      get status(): string {
        return 'source';
      },
    } as { status: string };

    const clone = withDescriptors(source, { status: 'derived', added: 42 }) as {
      status: string;
      added: number;
    };

    expect(clone.status).toBe('derived');
    expect(clone.added).toBe(42);
    expect(Object.getOwnPropertyDescriptor(clone, 'status')).toEqual({
      value: 'derived',
      enumerable: true,
      writable: true,
      configurable: true,
    });
    expect(Object.getOwnPropertyDescriptor(source, 'status')?.get).toBeTypeOf('function');
    expect(source.status).toBe('source');
    expect('added' in source).toBe(false);
  });

  it('does not share data property slots with the source object', () => {
    const source = { base: 1, label: 'original' };

    const clone = withDescriptors(source, { base: 9 });

    clone.base = 100;
    clone.label = 'mutated';

    expect(source.base).toBe(1);
    expect(source.label).toBe('original');
  });
});

describe('localizeNngWorld', () => {
  it('resolves bilingual title, subtitle, and summary while preserving metadata', () => {
    const meta = makeNngWorldMeta({ id: 'addition', order: 2, badge: 'Addition' });

    const world = localizeNngWorld(meta);

    expect(world.id).toBe('addition');
    expect(world.order).toBe(2);
    expect(world.badge).toBe('Addition');
    expect(world.title.zh).toBe('加法世界');
    expect(world.title.en).toBe('Addition World');
    expect(world.subtitle.zh).toContain('欢迎来到加法世界');
    expect(world.subtitle.en).toContain('Welcome to Addition World');
    expect(world.summary.zh).not.toBe('');
    expect(world.summary.en).not.toBe('');
    expect(world.summary.zh).not.toBe(world.summary.en);
    expect(Object.keys(world.title)).toEqual([...LOCALES]);
  });

  it('defines title, subtitle, and summary as lazy getters that reflect content updates', () => {
    const id = 'fixture-world-a';
    registerPair(
      'gameWorlds',
      `nng:${id}`,
      { title: '测试世界', subtitle: '中文副标题', summary: '中文摘要' },
      { title: 'Fixture World', subtitle: 'English subtitle', summary: 'English summary' },
    );
    const world = localizeNngWorld(makeNngWorldMeta({ id: id as NngWorldId }));

    expect(world.title.zh).toBe('测试世界');
    expect(world.title.en).toBe('Fixture World');
    expect(world.subtitle.zh).toBe('中文副标题');
    expect(world.summary.en).toBe('English summary');
    expect(Object.getOwnPropertyDescriptor(world, 'title')?.get).toBeTypeOf('function');
    expect(Object.getOwnPropertyDescriptor(world, 'subtitle')?.get).toBeTypeOf('function');
    expect(Object.getOwnPropertyDescriptor(world, 'summary')?.get).toBeTypeOf('function');

    registerPair(
      'gameWorlds',
      `nng:${id}`,
      { title: '更新世界', subtitle: '更新副标题', summary: '更新摘要' },
      { title: 'Updated World', subtitle: 'Updated subtitle', summary: 'Updated summary' },
    );

    expect(world.title.zh).toBe('更新世界');
    expect(world.title.en).toBe('Updated World');
    expect(world.summary.zh).toBe('更新摘要');
  });

  it('falls back to empty strings for every locale when the world content is missing', () => {
    const world = localizeNngWorld(makeNngWorldMeta({ id: 'missing-world-a' as NngWorldId }));

    for (const locale of LOCALES) {
      expect(world.title[locale]).toBe('');
      expect(world.subtitle[locale]).toBe('');
      expect(world.summary[locale]).toBe('');
    }
  });
});

describe('localizeNngLevel', () => {
  it('resolves bilingual metadata, hints, unlocks, and quick chips for a registered level', () => {
    const meta = makeNngLevelMeta({
      slug: 'addition-1',
      hints: [{ hidden: false }, { hidden: true, strict: true }],
      unlocksTactics: [{ id: 'induction', code: 'induction' }],
      unlocksTheorems: [{ name: 'zero_add' }],
      quickChips: [{ snippet: 'induction', kind: 'tactic' }],
    });

    const level = localizeNngLevel(meta);

    expect(level.slug).toBe('addition-1');
    expect(level.world).toBe('addition');
    expect(level.theoremName).toBe('zero_add');
    expect(level.title.zh).toBe('零加律');
    expect(level.title.en).toBe('zero_add');
    expect(level.story.zh).not.toBe('');
    expect(level.story.en).not.toBe('');
    expect(level.story.zh).not.toBe(level.story.en);
    expect(level.conclusion.zh).not.toBe('');
    expect(level.conclusion.en).not.toBe('');
    expect(level.conclusion.zh).not.toBe(level.conclusion.en);

    expect(level.hints).toHaveLength(2);
    expect(level.hints[0]?.hidden).toBe(false);
    expect(level.hints[0]?.strict).toBeUndefined();
    expect(level.hints[1]?.hidden).toBe(true);
    expect(level.hints[1]?.strict).toBe(true);
    expect(level.hints[0]?.text.zh).not.toBe('');
    expect(level.hints[0]?.text.en).not.toBe('');
    expect(level.hints[0]?.text.zh).not.toBe(level.hints[0]?.text.en);

    expect(level.unlocksTactics[0]?.id).toBe('induction');
    expect(level.unlocksTactics[0]?.code).toBe('induction');
    expect(level.unlocksTactics[0]?.name.zh).toBe('induction');
    expect(level.unlocksTactics[0]?.name.en).toBe('induction');
    expect(level.unlocksTactics[0]?.doc.zh).toBe('## 概述');
    expect(level.unlocksTactics[0]?.doc.en).toBe('## Summary');

    expect(level.unlocksTheorems[0]?.name).toBe('zero_add');
    expect(level.unlocksTheorems[0]?.doc.zh).not.toBe('');
    expect(level.unlocksTheorems[0]?.doc.en).not.toBe('');
    expect(level.unlocksTheorems[0]?.doc.zh).not.toBe(level.unlocksTheorems[0]?.doc.en);

    expect(level.quickChips[0]?.snippet).toBe('induction');
    expect(level.quickChips[0]?.kind).toBe('tactic');
    expect(level.quickChips[0]?.label.zh).toBe('归纳 induction');
    expect(level.quickChips[0]?.label.en).toBe('induction');
  });

  it('exposes statement, starter, and solution as locale views of the supplied code', () => {
    const meta = makeNngLevelMeta({ slug: 'addition-1' });

    const level = localizeNngLevel(meta);

    expect(level.statement.zh).toBe(meta.statementCode);
    expect(level.statement.en).toBe(meta.statementCode);
    expect(level.starter.zh).toBe(meta.starterCode);
    expect(level.starter.en).toBe(meta.starterCode);
    expect(level.solution.zh).toBe(meta.solutionCode);
    expect(level.solution.en).toBe(meta.solutionCode);
    expect(Object.keys(level.statement)).toEqual([...LOCALES]);
    expect(Object.getOwnPropertyDescriptor(level, 'statement')?.get).toBeTypeOf('function');
  });

  it('resolves definition unlock notation and docs and preserves empty unlock lists', () => {
    const tutorial = localizeNngLevel(
      makeNngLevelMeta({
        slug: 'tutorial-3',
        unlocksDefinitions: [{ name: 'nat' }],
      }),
    );

    expect(tutorial.unlocksDefinitions[0]?.name).toBe('nat');
    expect(tutorial.unlocksDefinitions[0]?.notation.zh).toBe('ℕ');
    expect(tutorial.unlocksDefinitions[0]?.notation.en).toBe('ℕ');
    expect(tutorial.unlocksDefinitions[0]?.doc.zh).not.toBe('');
    expect(tutorial.unlocksDefinitions[0]?.doc.en).not.toBe('');
    expect(tutorial.unlocksDefinitions[0]?.doc.zh).not.toBe(tutorial.unlocksDefinitions[0]?.doc.en);

    const addition = localizeNngLevel(makeNngLevelMeta({ slug: 'addition-1' }));
    expect(addition.unlocksDefinitions).toEqual([]);
  });

  it('passes through optional prelude metadata and preserves hint flag shape', () => {
    const withoutOptional = localizeNngLevel(makeNngLevelMeta({ slug: 'addition-1' }));
    expect(Object.prototype.hasOwnProperty.call(withoutOptional, 'preludeTheorem')).toBe(false);
    expect(withoutOptional.preludeTheorem).toBeUndefined();

    const withOptional = localizeNngLevel(
      makeNngLevelMeta({
        slug: 'addition-1',
        preludeTheorem: 'theorem zero_add_prelude (n : ℕ) : n = n := rfl',
        preludeCorollaries: ['zero_add_corollary'],
        hints: [{ hidden: true, strict: true }],
      }),
    );

    expect(withOptional.preludeTheorem).toBe('theorem zero_add_prelude (n : ℕ) : n = n := rfl');
    expect(withOptional.preludeCorollaries).toEqual(['zero_add_corollary']);
    expect(withOptional.hints[0]?.hidden).toBe(true);
    expect(withOptional.hints[0]?.strict).toBe(true);
    expect(Object.getOwnPropertyDescriptor(withOptional.hints[0]!, 'text')?.get).toBeTypeOf(
      'function',
    );
  });

  it('falls back to empty localized text for missing content while keeping supplied code', () => {
    const meta = makeNngLevelMeta({
      slug: 'missing-level-a',
      hints: [{ hidden: false }, { hidden: true }],
      unlocksTactics: [{ id: 'rfl', code: 'rfl' }],
      unlocksTheorems: [{ name: 'zero_add' }],
      unlocksDefinitions: [{ name: 'nat' }],
      quickChips: [{ snippet: 'rfl', kind: 'tactic' }],
    });

    const level = localizeNngLevel(meta);

    for (const locale of LOCALES) {
      expect(level.title[locale]).toBe('');
      expect(level.story[locale]).toBe('');
      expect(level.conclusion[locale]).toBe('');
      expect(level.hints[0]?.text[locale]).toBe('');
      expect(level.hints[1]?.text[locale]).toBe('');
      expect(level.unlocksTactics[0]?.name[locale]).toBe('');
      expect(level.unlocksTactics[0]?.doc[locale]).toBe('');
      expect(level.unlocksTheorems[0]?.doc[locale]).toBe('');
      expect(level.unlocksDefinitions[0]?.notation[locale]).toBe('');
      expect(level.unlocksDefinitions[0]?.doc[locale]).toBe('');
      expect(level.quickChips[0]?.label[locale]).toBe('');
    }
    expect(level.statement.zh).toBe(meta.statementCode);
    expect(level.statement.en).toBe(meta.statementCode);
    expect(level.starter.en).toBe(meta.starterCode);
    expect(level.solution.zh).toBe(meta.solutionCode);
  });

  it('reflects re-registered locale packs on subsequent reads of derived fields', () => {
    const slug = 'fixture-level-a';
    registerPair(
      'gameLevels',
      `nng:${slug}`,
      { title: '中文标题', story: '中文故事', hints: ['中文提示'], quickChips: ['中文筹码'] },
      {
        title: 'English title',
        story: 'English story',
        hints: ['English hint'],
        quickChips: ['English chip'],
      },
    );
    const level = localizeNngLevel(
      makeNngLevelMeta({
        slug,
        hints: [{ hidden: false }],
        quickChips: [{ snippet: 'rfl', kind: 'lemma' }],
      }),
    );

    expect(level.title.zh).toBe('中文标题');
    expect(level.title.en).toBe('English title');
    expect(level.hints[0]?.text.zh).toBe('中文提示');
    expect(level.hints[0]?.text.en).toBe('English hint');
    expect(level.quickChips[0]?.label.zh).toBe('中文筹码');
    expect(level.quickChips[0]?.label.en).toBe('English chip');

    registerPair(
      'gameLevels',
      `nng:${slug}`,
      {
        title: '新中文标题',
        story: '新中文故事',
        hints: ['新中文提示'],
        quickChips: ['新中文筹码'],
      },
      {
        title: 'New English title',
        story: 'New story',
        hints: ['New hint'],
        quickChips: ['New chip'],
      },
    );

    expect(level.title.zh).toBe('新中文标题');
    expect(level.title.en).toBe('New English title');
    expect(level.hints[0]?.text.en).toBe('New hint');
    expect(level.quickChips[0]?.label.zh).toBe('新中文筹码');
  });
});

describe('localizeGameWorld', () => {
  it('resolves bilingual metadata for an extended game world', () => {
    const meta = makeGameWorldMeta({
      id: 'logic-natural',
      game: 'logic',
      order: 1,
      badge: 'Logic',
    });

    const world = localizeGameWorld(meta);

    expect(world.id).toBe('logic-natural');
    expect(world.game).toBe('logic');
    expect(world.order).toBe(1);
    expect(world.badge).toBe('Logic');
    expect(world.title.zh).toBe('自然演绎入门');
    expect(world.title.en).toBe('Natural Deduction');
    expect(world.subtitle.zh).toBe('合取、析取与蕴含的引入和消去。');
    expect(world.subtitle.en).toBe('Introduction and elimination for and, or and implication.');
    expect(world.summary.zh).not.toBe('');
    expect(world.summary.en).not.toBe('');
    expect(world.summary.zh).not.toBe(world.summary.en);
  });

  it('reads world localization lazily through getters backed by the content store', () => {
    const id = 'fixture-world-b';
    registerPair(
      'gameWorlds',
      `logic:${id}`,
      { title: '逻辑世界', subtitle: '逻辑副标题', summary: '逻辑摘要' },
      { title: 'Logic World', subtitle: 'Logic subtitle', summary: 'Logic summary' },
    );
    const world = localizeGameWorld(makeGameWorldMeta({ id: id as GameWorldMeta['id'] }));

    expect(world.title.zh).toBe('逻辑世界');
    expect(world.title.en).toBe('Logic World');
    expect(Object.getOwnPropertyDescriptor(world, 'title')?.get).toBeTypeOf('function');
    expect(Object.getOwnPropertyDescriptor(world, 'subtitle')?.get).toBeTypeOf('function');
    expect(Object.getOwnPropertyDescriptor(world, 'summary')?.get).toBeTypeOf('function');

    registerPair(
      'gameWorlds',
      `logic:${id}`,
      { title: '新逻辑世界', subtitle: '新副标题', summary: '新摘要' },
      { title: 'New Logic World', subtitle: 'New subtitle', summary: 'New summary' },
    );

    expect(world.title.zh).toBe('新逻辑世界');
    expect(world.subtitle.en).toBe('New subtitle');
  });

  it('falls back to empty strings for missing extended game world content', () => {
    const world = localizeGameWorld(
      makeGameWorldMeta({ id: 'missing-world-b' as GameWorldMeta['id'] }),
    );

    for (const locale of LOCALES) {
      expect(world.title[locale]).toBe('');
      expect(world.subtitle[locale]).toBe('');
      expect(world.summary[locale]).toBe('');
    }
  });
});

describe('localizeGameLevel', () => {
  it('resolves bilingual title, story, hints, and conclusion for a logic level', () => {
    const meta = makeGameLevelMeta({
      slug: 'logic-and-comm',
      hints: [{ hidden: false }, { hidden: true, strict: true }],
    });

    const level = localizeGameLevel(meta);

    expect(level.title.zh).toBe('合取交换律');
    expect(level.title.en).toBe('Commutativity of conjunction');
    expect(level.story.zh).not.toBe('');
    expect(level.story.en).not.toBe('');
    expect(level.story.zh).not.toBe(level.story.en);
    expect(level.conclusion.zh).toBe('合取不关心书写顺序。');
    expect(level.conclusion.en).toBe('Conjunction ignores written order.');
    expect(level.hints).toHaveLength(2);
    expect(level.hints[0]?.text.zh).not.toBe('');
    expect(level.hints[0]?.text.en).not.toBe('');
    expect(level.hints[0]?.text.zh).not.toBe(level.hints[0]?.text.en);
  });

  it('preserves game level metadata, hint flags, and locale views of supplied code', () => {
    const meta = makeGameLevelMeta({
      slug: 'logic-and-comm',
      hints: [{ hidden: true, strict: true }, { hidden: false }],
      preludeTheorem: 'theorem logic_prelude : True := trivial',
    });

    const level = localizeGameLevel(meta);

    expect(level.slug).toBe('logic-and-comm');
    expect(level.game).toBe('logic');
    expect(level.world).toBe('logic-natural');
    expect(level.number).toBe(1);
    expect(level.theoremName).toBe('and_comm');
    expect(level.allowedTactics).toEqual(['intro', 'constructor', 'exact']);
    expect(level.preludeTheorem).toBe('theorem logic_prelude : True := trivial');
    expect(level.hints[0]?.hidden).toBe(true);
    expect(level.hints[0]?.strict).toBe(true);
    expect(level.hints[1]?.hidden).toBe(false);
    expect(level.hints[1]?.strict).toBeUndefined();
    expect(level.statement.zh).toBe(meta.statementCode);
    expect(level.statement.en).toBe(meta.statementCode);
    expect(level.starter.zh).toBe(meta.starterCode);
    expect(level.starter.en).toBe(meta.starterCode);
    expect(level.solution.zh).toBe(meta.solutionCode);
    expect(level.solution.en).toBe(meta.solutionCode);
    expect(Object.keys(level.statement)).toEqual([...LOCALES]);
  });

  it('falls back to empty localized text for missing content while keeping supplied code', () => {
    const meta = makeGameLevelMeta({
      slug: 'missing-level-b',
      hints: [{ hidden: false }, { hidden: true }],
    });

    const level = localizeGameLevel(meta);

    for (const locale of LOCALES) {
      expect(level.title[locale]).toBe('');
      expect(level.story[locale]).toBe('');
      expect(level.conclusion[locale]).toBe('');
      expect(level.hints[0]?.text[locale]).toBe('');
      expect(level.hints[1]?.text[locale]).toBe('');
    }
    expect(level.statement.zh).toBe(meta.statementCode);
    expect(level.statement.en).toBe(meta.statementCode);
    expect(level.solution.zh).toBe(meta.solutionCode);
    expect(level.solution.en).toBe(meta.solutionCode);
  });

  it('exposes lazy getters that reflect re-registered locale content', () => {
    const slug = 'fixture-level-b';
    registerPair(
      'gameLevels',
      `logic:${slug}`,
      { title: '中文关卡', story: '中文背景', hints: ['中文提示'], conclusion: '中文结论' },
      {
        title: 'English level',
        story: 'English story',
        hints: ['English hint'],
        conclusion: 'English conclusion',
      },
    );
    const level = localizeGameLevel(
      makeGameLevelMeta({
        slug,
        hints: [{ hidden: false }],
      }),
    );

    expect(level.title.zh).toBe('中文关卡');
    expect(level.title.en).toBe('English level');
    expect(level.hints[0]?.text.zh).toBe('中文提示');
    expect(level.hints[0]?.text.en).toBe('English hint');
    expect(level.conclusion.zh).toBe('中文结论');
    expect(Object.getOwnPropertyDescriptor(level, 'title')?.get).toBeTypeOf('function');
    expect(Object.getOwnPropertyDescriptor(level, 'hints')?.get).toBeTypeOf('function');
    expect(Object.getOwnPropertyDescriptor(level.hints[0]!, 'text')?.get).toBeTypeOf('function');

    registerPair(
      'gameLevels',
      `logic:${slug}`,
      { title: '新中文关卡', story: '新中文背景', hints: ['新中文提示'], conclusion: '新中文结论' },
      {
        title: 'New English level',
        story: 'New story',
        hints: ['New hint'],
        conclusion: 'New conclusion',
      },
    );

    expect(level.title.zh).toBe('新中文关卡');
    expect(level.title.en).toBe('New English level');
    expect(level.hints[0]?.text.en).toBe('New hint');
    expect(level.conclusion.en).toBe('New conclusion');
  });
});
