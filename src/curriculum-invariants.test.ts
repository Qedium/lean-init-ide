import { beforeAll, describe, expect, it } from 'vitest';
import { CHALLENGES } from './challenges/challenges';
import {
  applyTowerCard,
  buildTowerLeanCode,
  createInitialTowerState,
  TOWER_FLOORS,
  type TowerTacticId,
} from './challenges/proof-tower';
import { isExerciseSolved, isExerciseStarter } from './lean/exercise';
import { loadLessons, loadLocale, LOCALES } from './i18n';
import { pageDescription, pageTitle } from './site/page-meta';
import { canonicalRoutePath, FIRST_LESSON_SLUG, resolveRoute } from './site/router';

describe('curriculum & route invariants', () => {
  beforeAll(async () => {
    await Promise.all([...LOCALES.map(loadLocale), ...LOCALES.map(loadLessons)]);
  });

  it('zh 与 en 保持一一对应的课时 slug、路径分类与练习配置', async () => {
    const [zhLessons, enLessons] = await Promise.all([loadLessons('zh'), loadLessons('en')]);

    expect(zhLessons.length).toBeGreaterThan(0);
    expect(zhLessons.map((lesson) => lesson.slug)).toEqual(enLessons.map((lesson) => lesson.slug));
    expect(zhLessons[0]?.slug).toBe(FIRST_LESSON_SLUG);

    for (let index = 0; index < zhLessons.length; index += 1) {
      const zhLesson = zhLessons[index]!;
      const enLesson = enLessons[index]!;
      expect(zhLesson.track ?? 'intro', zhLesson.slug).toBe(enLesson.track ?? 'intro');
      expect(Boolean(zhLesson.exercise), zhLesson.slug).toBe(Boolean(enLesson.exercise));
    }
  });

  it('每节课程都有合法唯一的 slug、非空正文块和可判定的练习模板', async () => {
    for (const locale of LOCALES) {
      const lessons = await loadLessons(locale);
      const seen = new Set<string>();

      for (const lesson of lessons) {
        expect(lesson.slug, locale).toMatch(/^[a-z0-9-]+$/);
        expect(seen.has(lesson.slug), `${locale}:${lesson.slug}`).toBe(false);
        seen.add(lesson.slug);

        expect(lesson.navTitle.trim().length, `${locale}:${lesson.slug}:navTitle`).toBeGreaterThan(
          0,
        );
        expect(lesson.title.trim().length, `${locale}:${lesson.slug}:title`).toBeGreaterThan(0);
        expect(lesson.lead.trim().length, `${locale}:${lesson.slug}:lead`).toBeGreaterThan(0);
        expect(lesson.blocks.length, `${locale}:${lesson.slug}:blocks`).toBeGreaterThan(0);
        expect(
          lesson.blocks.some((block) => block.kind === 'goal'),
          `${locale}:${lesson.slug}:goal-block`,
        ).toBe(true);

        for (const block of lesson.blocks) {
          if (block.kind === 'code') {
            expect(block.code.trim().length, `${locale}:${lesson.slug}:code`).toBeGreaterThan(0);
          } else {
            expect(
              block.text.trim().length,
              `${locale}:${lesson.slug}:${block.kind}`,
            ).toBeGreaterThan(0);
          }
        }

        if (lesson.exercise) {
          expect(
            lesson.exercise.title.trim().length,
            `${locale}:${lesson.slug}:exTitle`,
          ).toBeGreaterThan(0);
          expect(
            lesson.exercise.body.trim().length,
            `${locale}:${lesson.slug}:exBody`,
          ).toBeGreaterThan(0);
          expect(
            lesson.exercise.cta.trim().length,
            `${locale}:${lesson.slug}:exCta`,
          ).toBeGreaterThan(0);
          expect(
            isExerciseStarter(lesson.exercise.starter),
            `${locale}:${lesson.slug}:starter`,
          ).toBe(true);
          expect(lesson.exercise.hints, `${locale}:${lesson.slug}:hints`).toHaveLength(3);
          for (const hintStep of lesson.exercise.hints ?? []) {
            expect(hintStep.trim().length, `${locale}:${lesson.slug}:hintStep`).toBeGreaterThan(0);
            if (locale === 'en') {
              expect(hintStep, `${locale}:${lesson.slug}:hintStep-cjk`).not.toMatch(CJK_RE);
            }
          }
        }
      }
    }
  });

  // 课程页说证 A、starter 却是 B，是这轮审计里占比最高的问题。
  // 规则：starter 里出现、正文代码块里没有的定理名，必须在题干或提示里被点名。
  it('练习独有的定理名必须出现在题干或提示里，避免文题不符', async () => {
    const DECLARATION =
      /\b(?:theorem|lemma|def|structure|inductive|class|abbrev|opaque|instance)\s+([A-Za-z_][A-Za-z0-9_']*)/g;

    for (const locale of LOCALES) {
      for (const lesson of await loadLessons(locale)) {
        if (!lesson.exercise) continue;
        const blockCode = lesson.blocks
          .flatMap((block) => (block.kind === 'code' ? [block.code] : []))
          .join('\n');
        const starterNames = Array.from(
          lesson.exercise.starter.matchAll(DECLARATION),
          (match) => match[1]!,
        );
        const exerciseOnly = [...new Set(starterNames)].filter(
          (name) => !new RegExp(`(?<![A-Za-z0-9_'])${name}(?![A-Za-z0-9_'])`).test(blockCode),
        );
        if (exerciseOnly.length === 0) continue;

        const text = `${lesson.exercise.body}\n${lesson.exercise.hint ?? ''}`;
        const mentioned = exerciseOnly.some((name) =>
          new RegExp(`(?<![A-Za-z0-9_'])${name}(?![A-Za-z0-9_'])`).test(text),
        );
        expect(mentioned, `${locale}:${lesson.slug}: ${exerciseOnly.join(', ')}`).toBe(true);
      }
    }
  });

  it('Std / Batteries 依赖必须同时出现在代码与 requires 元数据里', async () => {
    for (const locale of LOCALES) {
      for (const lesson of await loadLessons(locale)) {
        const code = [
          ...lesson.blocks.flatMap((block) => (block.kind === 'code' ? [block.code] : [])),
          lesson.exercise?.starter ?? '',
        ].join('\n');
        const requires = new Set(lesson.requires ?? []);
        const importsStd = /import\s+Std\./.test(code);
        const importsBatteries = /import\s+Batteries\./.test(code);

        expect(requires.has('batteries'), `${locale}:${lesson.slug}`).toBe(importsBatteries);
        if (importsStd || requires.has('std')) {
          expect(requires.has('std'), `${locale}:${lesson.slug}`).toBe(true);
          expect(importsStd, `${locale}:${lesson.slug}`).toBe(true);
        }
      }
    }
  });

  it('所有课时路由、canonical 路径与页面元信息均能精确解析而不回退', async () => {
    for (const locale of LOCALES) {
      const lessons = await loadLessons(locale);
      for (const lesson of lessons) {
        const path = `/${locale}/learn/${lesson.slug}`;
        const resolved = resolveRoute(path, locale);
        expect(resolved, path).toEqual({
          kind: 'route',
          route: { page: 'lesson', locale, slug: lesson.slug },
        });
        if (resolved.kind !== 'route') continue;
        expect(canonicalRoutePath(resolved.route)).toBe(path);
        expect(pageTitle(resolved.route).length).toBeGreaterThan(0);
        expect(pageDescription(resolved.route)).toContain(lesson.lead.replace(/`+/g, ''));
      }
    }
  });
});

const CJK_RE = /[\u4e00-\u9fff]/;
const NON_INIT_RE = /\b(?:Mathlib|Lake|Std|Batteries)\b/;

describe('proof tower 12-floor curriculum invariants', () => {
  it('12 层关卡 id、等级、双语词条与三层渐进提示完整对齐', () => {
    expect(TOWER_FLOORS).toHaveLength(12);
    expect(TOWER_FLOORS.map((floor) => floor.id)).toEqual([
      'f1',
      'f2',
      'f3',
      'f4',
      'f5',
      'f6',
      'f7',
      'f8',
      'f9',
      'f10',
      'f11',
      'f12',
    ]);
    expect(TOWER_FLOORS.map((floor) => floor.level)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
    ]);
    expect(new Set(TOWER_FLOORS.map((floor) => floor.monsterId)).size).toBe(12);

    for (const floor of TOWER_FLOORS) {
      expect(floor.hints, floor.id).toHaveLength(3);
      expect(floor.initialGoals.length, floor.id).toBeGreaterThan(0);
      expect(isExerciseStarter(floor.starterCode), floor.id).toBe(true);
      expect(floor.starterCode, floor.id).toMatch(/\bsorry\b/);
      expect(floor.parSteps, floor.id).toBeGreaterThanOrEqual(1);
      expect(new Set(floor.deck.map((card) => card.id)).size, floor.id).toBe(floor.deck.length);

      const localized = [
        floor.monsterName,
        floor.title,
        floor.premise,
        floor.unlocks,
        ...floor.hints,
        ...floor.deck.flatMap((card) => [card.label, card.hint]),
      ];
      for (const text of localized) {
        expect(text.zh.trim().length, floor.id).toBeGreaterThan(0);
        expect(text.en.trim().length, floor.id).toBeGreaterThan(0);
        expect(text.en, floor.id).not.toMatch(CJK_RE);
      }

      for (const grain of [floor.headerCode, floor.starterCode, floor.preambleCode ?? '']) {
        expect(grain, floor.id).not.toMatch(NON_INIT_RE);
        expect(grain, floor.id).not.toMatch(/\baxiom\b/);
      }
      for (const card of floor.deck) {
        expect(card.code.trim().length, `${floor.id}:${card.id}`).toBeGreaterThan(0);
        expect(card.code, `${floor.id}:${card.id}`).not.toMatch(NON_INIT_RE);
        expect(card.code, `${floor.id}:${card.id}`).not.toMatch(/\bsorry\b|\baxiom\b/);
      }
    }
  });

  it('每层都有零失误通关路径，生成的 Lean 4 Init 代码零 sorry 并通过判题合约', () => {
    const winningRuns: Record<string, TowerTacticId[]> = {
      f1: ['rfl'],
      f2: ['rw_hx', 'rw_hy'],
      f3: ['rw_rev_h1', 'rw_h2'],
      f4: ['intro_hp', 'apply_hqr', 'apply_hpq', 'exact_hp'],
      f5: ['constructor', 'exact_hq', 'exact_hp'],
      f6: ['unfold_withdraw', 'omega'],
      f7: ['use_witness', 'constructor', 'rfl', 'decide'],
      f8: ['induction_nat', 'rfl', 'unfold_triple', 'rw_ih', 'rw_mul_succ'],
      f9: ['induction_list', 'simp_merge', 'simp_cons', 'rw_ih', 'omega'],
      f10: ['by_cases_prop', 'or_left', 'or_right'],
      f11: ['rw_add_mul', 'rw_mul_add', 'grind'],
      f12: ['use_boss_witness', 'constructor', 'rfl', 'omega'],
    };

    for (const floor of TOWER_FLOORS) {
      const run = winningRuns[floor.id]!;
      expect(run, floor.id).toHaveLength(floor.parSteps);
      const deckIds = new Set(floor.deck.map((card) => card.id));
      for (const cardId of run) expect(deckIds.has(cardId), `${floor.id}:${cardId}`).toBe(true);

      let state = createInitialTowerState(floor.id);
      for (const cardId of run) state = applyTowerCard(state, cardId);
      expect(state.cleared, floor.id).toBe(true);
      expect(state.goals, floor.id).toHaveLength(0);
      expect(state.mistakes, floor.id).toBe(0);

      for (const locale of LOCALES) {
        const code = buildTowerLeanCode(floor, state.played, locale, true);
        expect(code, `${floor.id}:${locale}`).not.toMatch(/\bsorry\b|\baxiom\b/);
        expect(code, `${floor.id}:${locale}`).not.toMatch(NON_INIT_RE);
        expect(isExerciseSolved(floor.starterCode, code, []), `${floor.id}:${locale}`).toBe(true);
      }
      expect(buildTowerLeanCode(floor, state.played, 'en', true), floor.id).not.toMatch(CJK_RE);
    }
  });

  it('部分通关代码保持合法占位，不会丢失分支结构', () => {
    const induction = buildTowerLeanCode(
      TOWER_FLOORS.find((floor) => floor.id === 'f8')!,
      ['induction_nat'],
      'zh',
      false,
    );
    expect(induction).toContain('induction n with');
    expect(induction).toContain('| zero => sorry');
    expect(induction).toContain('| succ n ih => sorry');

    const list = buildTowerLeanCode(
      TOWER_FLOORS.find((floor) => floor.id === 'f9')!,
      ['induction_list', 'simp_merge'],
      'en',
      false,
    );
    expect(list).toContain('| nil => simp [towerMerge]');
    expect(list).toContain('| cons x xs ih => sorry');
  });
});

describe('challenge curriculum invariants', () => {
  it('11 道经典挑战的双语题面、骨架与 Init 解法完整且无作弊占位', () => {
    expect(CHALLENGES).toHaveLength(11);
    expect(new Set(CHALLENGES.map((item) => item.slug)).size).toBe(CHALLENGES.length);

    for (const challenge of CHALLENGES) {
      for (const locale of LOCALES) {
        expect(challenge.title[locale].trim().length, `${challenge.slug}.title`).toBeGreaterThan(0);
        expect(challenge.body[locale].trim().length, `${challenge.slug}.body`).toBeGreaterThan(0);
        expect(challenge.hint[locale].trim().length, `${challenge.slug}.hint`).toBeGreaterThan(0);
        expect(challenge.solution[locale], `${challenge.slug}.solution`).not.toMatch(
          /\bsorry\b|\baxiom\b/,
        );
        expect(challenge.solution[locale], `${challenge.slug}.solution`).not.toMatch(NON_INIT_RE);
        expect(challenge.starter[locale], `${challenge.slug}.starter`).not.toMatch(NON_INIT_RE);
      }
      expect(challenge.solution.en, `${challenge.slug}.solution.en`).not.toMatch(CJK_RE);
      expect(challenge.title.en, `${challenge.slug}.title.en`).not.toMatch(CJK_RE);
      expect(challenge.body.en, `${challenge.slug}.body.en`).not.toMatch(CJK_RE);
      expect(challenge.hint.en, `${challenge.slug}.hint.en`).not.toMatch(CJK_RE);
    }
  });
});
