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
});
