// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { levelsForGame } from './game-registry';
import { buildLogicLevelPrelude, LOGIC_LEVELS, LOGIC_WORLDS } from './games-logic';
import {
  buildSetTheoryLevelPrelude,
  SET_THEORY_LEVELS,
  SET_THEORY_WORLDS,
} from './games-set-theory';
import { getLemmaDoc } from './nng-lemma-docs';
import { LOGIC_BASE_PRELUDE, SET_THEORY_BASE_PRELUDE } from './nng-prelude-extended';
import { renderInlineCode } from '../views/nng-level-markup';

const ALL_LEVELS = [...SET_THEORY_LEVELS, ...LOGIC_LEVELS];
const ALL_WORLDS = [...SET_THEORY_WORLDS, ...LOGIC_WORLDS];
const CJK = /[\u4e00-\u9fff]/;
const FORBIDDEN_MATHLIB = /\b(?:Mathlib|linarith|nlinarith|norm_num|omega)\b/;
const WORLD_PROSE_FIELDS = ['title', 'subtitle', 'summary'] as const;
const LEVEL_PROSE_FIELDS = ['title', 'story', 'conclusion'] as const;

describe('集合论与逻辑游戏：结构、双语与纯 Init 不变量', () => {
  it('集合论 4 世界 × 6 关、逻辑 3 世界 × 6 关，共 42 关', () => {
    expect(SET_THEORY_WORLDS).toHaveLength(4);
    expect(LOGIC_WORLDS).toHaveLength(3);
    expect(SET_THEORY_LEVELS).toHaveLength(24);
    expect(LOGIC_LEVELS).toHaveLength(18);
    expect(ALL_LEVELS).toHaveLength(42);

    for (const world of ALL_WORLDS) {
      const levels = ALL_LEVELS.filter((level) => level.world === world.id);
      expect(levels, world.id).toHaveLength(6);
      expect(levels.map((level) => level.order)).toEqual([1, 2, 3, 4, 5, 6]);
    }
  });

  it('slug 与 theoremName 全局唯一，且定理头与定理名一致', () => {
    expect(new Set(ALL_LEVELS.map((level) => level.slug)).size).toBe(42);
    expect(new Set(ALL_LEVELS.map((level) => level.theoremName)).size).toBe(42);
    for (const level of ALL_LEVELS) {
      expect(level.statement.zh, level.slug).toMatch(
        new RegExp(`^theorem\\s+${level.theoremName}\\b`),
      );
      expect(level.statement.zh).toBe(level.statement.en);
    }
  });

  it('每关 starter 可编译骨架含 sorry，solution 与 starter 定理头完全一致且不含 sorry', () => {
    for (const level of ALL_LEVELS) {
      expect(level.starter.zh, level.slug).toContain(`${level.statement.zh} := by`);
      expect(level.starter.zh, level.slug).toContain('sorry');
      expect(level.solution.zh, level.slug).toContain(`${level.statement.zh} := by`);
      expect(level.solution.zh, level.slug).not.toMatch(/\bsorry\b/);
      expect(level.starter.zh, level.slug).toBe(level.starter.en);
      expect(level.solution.zh, level.slug).toBe(level.solution.en);
    }
  });

  it('所有 .zh 文案均为中文且不直接粘贴 .en，结构完全对称', () => {
    for (const world of ALL_WORLDS) {
      for (const field of WORLD_PROSE_FIELDS) {
        expect(world[field].zh, `${world.id}.${field}`).toMatch(CJK);
        expect(world[field].en, `${world.id}.${field}`).not.toBe('');
        expect(world[field].zh, `${world.id}.${field}`).not.toBe(world[field].en);
      }
      expect(Object.keys(world.title).sort()).toEqual(['en', 'zh']);
    }

    for (const level of ALL_LEVELS) {
      for (const field of LEVEL_PROSE_FIELDS) {
        expect(level[field].zh, `${level.slug}.${field}`).toMatch(CJK);
        expect(level[field].en, `${level.slug}.${field}`).not.toBe('');
        expect(level[field].zh, `${level.slug}.${field}`).not.toBe(level[field].en);
      }
      expect(level.hints.length, level.slug).toBeGreaterThanOrEqual(2);
      for (const hint of level.hints) {
        expect(hint.text.zh, level.slug).toMatch(CJK);
        expect(hint.text.en, level.slug).not.toBe('');
        expect(hint.text.zh, level.slug).not.toBe(hint.text.en);
      }
      expect(level.goalPreview.trim(), level.slug).not.toBe('');
      expect(level.allowedTactics.length, level.slug).toBeGreaterThan(0);
    }
  });

  it('全部游戏内容不包含 Mathlib 依赖，也不残留 $ 原始公式', () => {
    const serialized = JSON.stringify({ worlds: ALL_WORLDS, levels: ALL_LEVELS });
    expect(serialized).not.toMatch(FORBIDDEN_MATHLIB);
    expect(serialized).not.toContain('$');
    expect(SET_THEORY_BASE_PRELUDE).not.toMatch(FORBIDDEN_MATHLIB);
    expect(LOGIC_BASE_PRELUDE).not.toMatch(FORBIDDEN_MATHLIB);
    expect(SET_THEORY_BASE_PRELUDE).not.toContain('$');
    expect(LOGIC_BASE_PRELUDE).not.toContain('$');
  });

  it('隐藏前导按关卡顺序单调增长，只注入此前已通关的 axiom 签名', () => {
    expect(buildSetTheoryLevelPrelude('stg-empty-subset')).toBe(SET_THEORY_BASE_PRELUDE);
    expect(buildSetTheoryLevelPrelude('stg-subset-refl')).toContain('axiom stg_empty_subset');
    expect(buildSetTheoryLevelPrelude('stg-subset-refl')).not.toContain('axiom stg_subset_refl');
    expect(buildSetTheoryLevelPrelude('stg-powerset-inter')).toContain('axiom stg_union_sdiff');
    expect(buildSetTheoryLevelPrelude('stg-powerset-inter')).not.toContain(
      'axiom stg_powerset_inter',
    );

    expect(buildLogicLevelPrelude('logic-and-comm')).toBe(LOGIC_BASE_PRELUDE);
    expect(buildLogicLevelPrelude('logic-and-assoc')).toContain('axiom logic_and_comm');
    expect(buildLogicLevelPrelude('logic-and-assoc')).not.toContain('axiom logic_and_assoc');
    expect(buildLogicLevelPrelude('logic-forall-imp')).toContain('axiom logic_exists_or');
    expect(buildLogicLevelPrelude('logic-forall-imp')).not.toContain('axiom logic_forall_imp');
  });

  it('集合论与逻辑游戏的 unlockedLemmas 与隐藏前导 axiom 1:1 对齐且均有真实双语图鉴', () => {
    const checkGame = (gameId: 'set-theory' | 'logic', buildPrelude: (slug: string) => string) => {
      const levels = levelsForGame(gameId);
      for (const level of levels) {
        const prelude = buildPrelude(level.slug);
        const expectedAxioms = [...prelude.matchAll(/^axiom\s+([A-Za-z_][A-Za-z0-9_']*)/gm)].map(
          (m) => m[1]!,
        );
        expect(level.unlockedLemmas, level.slug).toEqual(expectedAxioms);
        expect(level.unlockedLemmas, level.slug).not.toContain(level.theoremName);
        for (const lem of level.unlockedLemmas) {
          const doc = getLemmaDoc(lem);
          expect(doc.sig, `${level.slug}:${lem}`).not.toBe(lem);
          expect(doc.note.zh, `${level.slug}:${lem}`).toMatch(CJK);
          expect(doc.note.zh, `${level.slug}:${lem}`).not.toBe(doc.note.en);
        }
      }
    };
    checkGame('set-theory', buildSetTheoryLevelPrelude);
    checkGame('logic', buildLogicLevelPrelude);
  });

  it('全部扩展游戏文案反引号配对完整、无未插值占位符或上游错位 UI 指引，且渲染零原始 $', () => {
    const bannedUiRe =
      /`>_`|原始代码|Raw code|打字机|Typewriter|显示更多帮助|Show more help|点击“主页”|Click "Home"|“012”标签页|"012" tab|\{(?:hd|d|h|h2|x|y|hxy|ha|hyz|e)\}/i;
    for (const level of ALL_LEVELS) {
      const texts = [
        level.title.zh,
        level.title.en,
        level.story.zh,
        level.story.en,
        level.conclusion.zh,
        level.conclusion.en,
        ...level.hints.flatMap((h) => [h.text.zh, h.text.en]),
      ];
      for (const text of texts) {
        const backticks = (text.match(/`/g) ?? []).length;
        expect(backticks % 2, `${level.slug}: 反引号未闭合 -> ${text}`).toBe(0);
        expect(text, level.slug).not.toMatch(bannedUiRe);
        const rendered = renderInlineCode(text);
        expect(rendered, level.slug).not.toContain('$');
        expect(rendered, level.slug).not.toContain('<script');
      }
    }
  });

  it('每关参考解使用的首词策略均在 allowedTactics 内，且 intro 起手的提示对应未展开的初始目标', () => {
    for (const level of ALL_LEVELS) {
      const body = level.solution.zh.split(':= by')[1] ?? '';
      const allowed = new Set(level.allowedTactics);
      for (const rawLine of body.split('\n')) {
        const cleaned = rawLine
          .trim()
          .replace(/^[·|]\s*/, '')
          .replace(/^[A-Za-z0-9_]+\s*=>\s*/, '');
        const head = cleaned.split(/\s+/)[0] ?? '';
        if (!head || head === 'inl' || head === 'inr') continue;
        expect(allowed.has(head), `${level.slug}: tactic ${head} missing from allowedTactics`).toBe(
          true,
        );
      }

      const firstHint = level.hints[0]?.text.zh ?? '';
      if (/^(?:先用|先|用|引入|目标.*先)?\s*`intro\s+/.test(firstHint)) {
        const target = level.goalPreview.split('⊢').at(-1)?.trim() ?? '';
        expect(
          /^(?:MySet\.subset\b|¬|.*→|∀)/.test(target),
          `${level.slug}: expected un-introduced goalPreview target, got "${target}"`,
        ).toBe(true);
      }
    }
  });
});
