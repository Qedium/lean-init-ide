import { describe, expect, it } from 'vitest';
import {
  buildSetTheoryLevelPrelude,
  SET_THEORY_LEVELS,
  SET_THEORY_WORLDS,
} from './games-set-theory';
import { SET_THEORY_BASE_PRELUDE } from './nng-prelude-extended';

const isNonEmpty = (value: string): boolean => value.trim().length > 0;

describe('SET_THEORY_WORLDS', () => {
  it('每个世界拥有唯一 ID 与完整双语元数据', () => {
    expect(SET_THEORY_WORLDS.length).toBeGreaterThan(0);

    const ids = SET_THEORY_WORLDS.map((world) => world.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const world of SET_THEORY_WORLDS) {
      expect(world.game).toBe('set-theory');
      expect(isNonEmpty(world.badge), `${world.id} badge`).toBe(true);
      for (const locale of ['zh', 'en'] as const) {
        expect(isNonEmpty(world.title[locale]), `${world.id} title.${locale}`).toBe(true);
        expect(isNonEmpty(world.subtitle[locale]), `${world.id} subtitle.${locale}`).toBe(true);
        expect(isNonEmpty(world.summary[locale]), `${world.id} summary.${locale}`).toBe(true);
      }
    }
  });

  it('每个世界至少关联一个关卡', () => {
    const levelWorldIds = new Set(SET_THEORY_LEVELS.map((level) => level.world));

    for (const world of SET_THEORY_WORLDS) {
      expect(levelWorldIds.has(world.id), `${world.id} has levels`).toBe(true);
    }
  });

  it('所有关卡只引用已存在的世界 ID', () => {
    const worldIds = new Set(SET_THEORY_WORLDS.map((world) => world.id));

    for (const level of SET_THEORY_LEVELS) {
      expect(worldIds.has(level.world), `${level.slug} -> ${level.world}`).toBe(true);
    }
  });

  it('世界顺序从 1 连续递增并与声明顺序一致', () => {
    expect(SET_THEORY_WORLDS.map((world) => world.order)).toEqual(
      SET_THEORY_WORLDS.map((_, index) => index + 1),
    );
  });

  it('每个世界的关卡按声明顺序连续编号且 number 与 order 一致', () => {
    for (const [worldIndex, world] of SET_THEORY_WORLDS.entries()) {
      const levels = SET_THEORY_LEVELS.filter((level) => level.world === world.id);
      expect(levels.length, `${world.id} levels`).toBeGreaterThan(0);
      expect(
        levels.map((level) => level.order),
        `${world.id} order`,
      ).toEqual(levels.map((_, index) => index + 1));
      expect(
        levels.map((level) => level.number),
        `${world.id} number`,
      ).toEqual(levels.map((_, index) => index + 1));
      for (const level of levels) {
        expect(
          SET_THEORY_LEVELS.indexOf(level),
          `${level.slug} grouped under ${world.id}`,
        ).toBeGreaterThanOrEqual(0);
      }
      const worldIdOrder = new Map(SET_THEORY_WORLDS.map((item) => [item.id, item.order]));
      const sorted = [...SET_THEORY_LEVELS].sort((a, b) => {
        const byWorld = (worldIdOrder.get(a.world) ?? 0) - (worldIdOrder.get(b.world) ?? 0);
        return byWorld !== 0 ? byWorld : a.order - b.order;
      });
      expect(
        sorted.filter((level) => level.world === world.id).length,
        `world ${worldIndex} stable`,
      ).toBe(levels.length);
    }
  });
});

describe('SET_THEORY_LEVELS', () => {
  it('slug 与定理名全局唯一', () => {
    expect(SET_THEORY_LEVELS.length).toBeGreaterThan(0);

    const slugs = SET_THEORY_LEVELS.map((level) => level.slug);
    expect(new Set(slugs).size).toBe(slugs.length);

    const theoremNames = SET_THEORY_LEVELS.map((level) => level.theoremName);
    expect(new Set(theoremNames).size).toBe(theoremNames.length);
  });

  it('每个关卡具备非空目标、双语文本与纯 Init prelude', () => {
    for (const level of SET_THEORY_LEVELS) {
      expect(level.game).toBe('set-theory');
      expect(level.order).toBeGreaterThan(0);
      expect(level.number).toBeGreaterThan(0);
      expect(isNonEmpty(level.goalPreview), `${level.slug} goalPreview`).toBe(true);
      expect(level.hints.length).toBeGreaterThan(0);
      expect(level.allowedTactics.length).toBeGreaterThan(0);
      expect(level.preludeTheorem.startsWith('axiom '), `${level.slug} preludeTheorem`).toBe(true);
      expect(isNonEmpty(level.preludeTheorem), `${level.slug} preludeTheorem`).toBe(true);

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
    for (const level of SET_THEORY_LEVELS) {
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

describe('buildSetTheoryLevelPrelude', () => {
  it('首个关卡返回包含基础集合论定义的非空前导', () => {
    const first = SET_THEORY_LEVELS[0];
    expect(first).toBeDefined();
    const prelude = buildSetTheoryLevelPrelude(first!.slug);

    expect(isNonEmpty(prelude)).toBe(true);
    expect(prelude).toBe(SET_THEORY_BASE_PRELUDE);
    expect(prelude).toContain('def MySet');
    expect(prelude).toContain('def subset');
  });

  it('后续关卡在基础前导后追加此前已通关关卡的 axiom 签名', () => {
    const second = SET_THEORY_LEVELS[1];
    const later = SET_THEORY_LEVELS[SET_THEORY_LEVELS.length - 1];
    expect(second).toBeDefined();
    expect(later).toBeDefined();

    const prelude = buildSetTheoryLevelPrelude(second!.slug);
    expect(prelude.startsWith(`${SET_THEORY_BASE_PRELUDE}\n\n`)).toBe(true);
    expect(prelude).toContain(SET_THEORY_LEVELS[0]!.preludeTheorem);
    expect(prelude).not.toContain(second!.preludeTheorem);

    const lastPrelude = buildSetTheoryLevelPrelude(later!.slug);
    expect(lastPrelude).toContain(SET_THEORY_LEVELS[0]!.preludeTheorem);
    expect(lastPrelude).not.toContain(later!.preludeTheorem);
  });

  it('每个合法 slug 都返回非空前导，未知 slug 回退到基础前导', () => {
    for (const level of SET_THEORY_LEVELS) {
      const prelude = buildSetTheoryLevelPrelude(level.slug);
      expect(isNonEmpty(prelude), level.slug).toBe(true);
      expect(prelude).toContain('def MySet');
    }

    expect(buildSetTheoryLevelPrelude('unknown-slug')).toBe(SET_THEORY_BASE_PRELUDE);
    expect(buildSetTheoryLevelPrelude('')).toBe(SET_THEORY_BASE_PRELUDE);
  });

  it('重复构建结果幂等，且每个关卡仅注入此前关卡的 axiom 签名', () => {
    for (const [index, level] of SET_THEORY_LEVELS.entries()) {
      const first = buildSetTheoryLevelPrelude(level.slug);
      expect(buildSetTheoryLevelPrelude(level.slug), `${level.slug} idempotent`).toBe(first);

      for (const [otherIndex, other] of SET_THEORY_LEVELS.entries()) {
        const included = first.includes(other.preludeTheorem);
        expect(included, `${level.slug} includes ${other.slug}`).toBe(otherIndex < index);
      }
    }
  });
});
