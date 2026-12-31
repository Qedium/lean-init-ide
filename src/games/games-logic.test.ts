import { describe, expect, it } from 'vitest';
import { buildLogicLevelPrelude, LOGIC_LEVELS, LOGIC_WORLDS } from './games-logic';
import { LOGIC_BASE_PRELUDE } from './nng-prelude-extended';

const isNonEmpty = (value: string): boolean => value.trim().length > 0;

describe('LOGIC_WORLDS', () => {
  it('每个世界拥有唯一 ID 与完整双语元数据', () => {
    expect(LOGIC_WORLDS.length).toBeGreaterThan(0);

    const ids = LOGIC_WORLDS.map((world) => world.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const world of LOGIC_WORLDS) {
      expect(world.game).toBe('logic');
      expect(world.order).toBeGreaterThan(0);
      expect(isNonEmpty(world.badge), `${world.id} badge`).toBe(true);
      for (const locale of ['zh', 'en'] as const) {
        expect(isNonEmpty(world.title[locale]), `${world.id} title.${locale}`).toBe(true);
        expect(isNonEmpty(world.subtitle[locale]), `${world.id} subtitle.${locale}`).toBe(true);
        expect(isNonEmpty(world.summary[locale]), `${world.id} summary.${locale}`).toBe(true);
      }
    }
  });

  it('每个世界至少关联一个关卡且所有关卡引用合法世界', () => {
    const worldIds = new Set(LOGIC_WORLDS.map((world) => world.id));
    const levelWorldIds = new Set(LOGIC_LEVELS.map((level) => level.world));

    for (const world of LOGIC_WORLDS) {
      expect(levelWorldIds.has(world.id), `${world.id} has levels`).toBe(true);
    }
    for (const level of LOGIC_LEVELS) {
      expect(worldIds.has(level.world), `${level.slug} -> ${level.world}`).toBe(true);
    }
  });

  it('世界顺序从 1 连续递增并与声明顺序一致', () => {
    expect(LOGIC_WORLDS.map((world) => world.order)).toEqual(
      LOGIC_WORLDS.map((_, index) => index + 1),
    );
  });

  it('每个世界的关卡按声明顺序连续编号且 number 与 order 一致', () => {
    for (const world of LOGIC_WORLDS) {
      const levels = LOGIC_LEVELS.filter((level) => level.world === world.id);
      expect(levels.length, `${world.id} levels`).toBeGreaterThan(0);
      expect(
        levels.map((level) => level.order),
        `${world.id} order`,
      ).toEqual(levels.map((_, index) => index + 1));
      expect(
        levels.map((level) => level.number),
        `${world.id} number`,
      ).toEqual(levels.map((_, index) => index + 1));
    }

    const worldOrder = new Map(LOGIC_WORLDS.map((world) => [world.id, world.order]));
    const sorted = [...LOGIC_LEVELS].sort((a, b) => {
      const byWorld = (worldOrder.get(a.world) ?? 0) - (worldOrder.get(b.world) ?? 0);
      return byWorld !== 0 ? byWorld : a.order - b.order;
    });
    expect(sorted).toHaveLength(LOGIC_LEVELS.length);
  });
});

describe('LOGIC_LEVELS', () => {
  it('slug 与定理名全局唯一', () => {
    expect(LOGIC_LEVELS.length).toBeGreaterThan(0);

    const slugs = LOGIC_LEVELS.map((level) => level.slug);
    expect(new Set(slugs).size).toBe(slugs.length);

    const theoremNames = LOGIC_LEVELS.map((level) => level.theoremName);
    expect(new Set(theoremNames).size).toBe(theoremNames.length);
  });

  it('每个关卡的目标、参考解答与双语陈述均非空', () => {
    for (const level of LOGIC_LEVELS) {
      expect(level.game).toBe('logic');
      expect(level.order).toBeGreaterThan(0);
      expect(level.number).toBeGreaterThan(0);
      expect(isNonEmpty(level.goalPreview), `${level.slug} goalPreview`).toBe(true);
      expect(isNonEmpty(level.preludeTheorem), `${level.slug} preludeTheorem`).toBe(true);
      expect(level.preludeTheorem.startsWith('axiom '), `${level.slug} preludeTheorem`).toBe(true);
      expect(level.hints.length).toBeGreaterThan(0);
      expect(level.allowedTactics.length).toBeGreaterThan(0);

      for (const locale of ['zh', 'en'] as const) {
        expect(isNonEmpty(level.title[locale]), `${level.slug} title.${locale}`).toBe(true);
        expect(isNonEmpty(level.story[locale]), `${level.slug} story.${locale}`).toBe(true);
        expect(isNonEmpty(level.statement[locale]), `${level.slug} statement.${locale}`).toBe(true);
        expect(isNonEmpty(level.starter[locale]), `${level.slug} starter.${locale}`).toBe(true);
        expect(isNonEmpty(level.solution[locale]), `${level.slug} solution.${locale}`).toBe(true);
        expect(isNonEmpty(level.conclusion[locale]), `${level.slug} conclusion.${locale}`).toBe(
          true,
        );
      }
    }
  });

  it('statement/starter/solution 模板一致，提示双语非空且目标包含 ⊢', () => {
    for (const level of LOGIC_LEVELS) {
      const header = level.statement.zh.trim();
      expect(level.statement.en, `${level.slug} statement en`).toBe(level.statement.zh);
      expect(header.startsWith('theorem '), `${level.slug} theorem header`).toBe(true);
      expect(header, `${level.slug} contains theoremName`).toContain(level.theoremName);
      expect(level.preludeTheorem, `${level.slug} preludeTheorem`).toBe(
        header.replace(/^theorem\s+/, 'axiom '),
      );

      for (const locale of ['zh', 'en'] as const) {
        expect(level.starter[locale].startsWith(header), `${level.slug} starter.${locale}`).toBe(
          true,
        );
        expect(level.starter[locale], `${level.slug} starter sorry`).toContain('sorry');
        expect(level.solution[locale].startsWith(header), `${level.slug} solution.${locale}`).toBe(
          true,
        );
        expect(level.solution[locale], `${level.slug} solution body`).not.toContain('sorry');
      }

      expect(level.goalPreview, `${level.slug} goalPreview turnstile`).toContain('⊢');
      expect(
        level.hints.some((hint) => !hint.hidden),
        `${level.slug} visible hint`,
      ).toBe(true);
      for (const [hintIndex, hint] of level.hints.entries()) {
        for (const locale of ['zh', 'en'] as const) {
          expect(isNonEmpty(hint.text[locale]), `${level.slug} hint[${hintIndex}].${locale}`).toBe(
            true,
          );
        }
      }
      const tactics = level.allowedTactics;
      expect(new Set(tactics).size, `${level.slug} unique tactics`).toBe(tactics.length);
      for (const tactic of tactics) {
        expect(isNonEmpty(tactic), `${level.slug} tactic`).toBe(true);
      }
    }
  });
});

describe('buildLogicLevelPrelude', () => {
  it('首关返回逻辑游戏基础前导', () => {
    const first = LOGIC_LEVELS[0];
    expect(first).toBeDefined();
    const prelude = buildLogicLevelPrelude(first!.slug);

    expect(isNonEmpty(prelude)).toBe(true);
    expect(prelude).toBe(LOGIC_BASE_PRELUDE);
    expect(prelude).toContain('Lean 4.36.0 Init only');
  });

  it('后续关卡在基础前导后追加此前关卡的 axiom 签名', () => {
    const first = LOGIC_LEVELS[0]!;
    const second = LOGIC_LEVELS[1]!;
    const prelude = buildLogicLevelPrelude(second.slug);

    expect(prelude.startsWith(`${LOGIC_BASE_PRELUDE}\n\n`)).toBe(true);
    expect(prelude).toContain(first.preludeTheorem);
    expect(prelude).not.toContain(second.preludeTheorem);
  });

  it('每个合法 slug 都返回非空前导，未知或缺失 slug 回退到基础前导', () => {
    for (const level of LOGIC_LEVELS) {
      const prelude = buildLogicLevelPrelude(level.slug);
      expect(isNonEmpty(prelude), level.slug).toBe(true);
      expect(prelude).toContain(LOGIC_BASE_PRELUDE);
    }

    expect(buildLogicLevelPrelude('unknown-slug')).toBe(LOGIC_BASE_PRELUDE);
    expect(buildLogicLevelPrelude('')).toBe(LOGIC_BASE_PRELUDE);
  });

  it('重复构建结果幂等，且每个关卡仅注入此前关卡的 axiom 签名', () => {
    for (const [index, level] of LOGIC_LEVELS.entries()) {
      const first = buildLogicLevelPrelude(level.slug);
      expect(buildLogicLevelPrelude(level.slug), `${level.slug} idempotent`).toBe(first);

      for (const [otherIndex, other] of LOGIC_LEVELS.entries()) {
        const included = first.includes(other.preludeTheorem);
        expect(included, `${level.slug} includes ${other.slug}`).toBe(otherIndex < index);
      }
    }
  });
});
