// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildLevelPrelude,
  gameLevelPath,
  gamePath,
  NNG_BASE_PRELUDE,
  NNG_LEVELS,
  NNG_WORLDS,
  nextNngLevel,
  nngLevelBySlug,
  nngLevelsInWorld,
  nngWorldById,
  prevNngLevel,
} from './nng-levels';
import { NNG_LEMMA_DOCS } from './nng-lemma-docs';
import { validateNngProof } from './nng-validator';

const FORBIDDEN_MATHLIB = /\b(?:Mathlib|linarith|nlinarith|norm_num|omega)\b/;
const HAS_CJK_CHAR = /[\u4e00-\u9fff]/;

describe('NNG4 1:1 关卡数据与纯 Init 前导不变量', () => {
  it('包含上游九大世界与 79 个关卡，slug 与定理名全部唯一', () => {
    expect(NNG_WORLDS).toHaveLength(9);
    expect(NNG_LEVELS).toHaveLength(79);
    expect(new Set(NNG_WORLDS.map((world) => world.id)).size).toBe(9);
    expect(new Set(NNG_LEVELS.map((level) => level.slug)).size).toBe(79);
    expect(new Set(NNG_LEVELS.map((level) => level.theoremName)).size).toBe(79);
  });

  it('世界顺序与上游 Game.lean 一致，每关都带故事、定理陈述与结论字段', () => {
    expect(NNG_WORLDS.map((world) => world.id)).toEqual([
      'tutorial',
      'addition',
      'multiplication',
      'power',
      'implication',
      'advaddition',
      'le',
      'advmultiplication',
      'algorithm',
    ]);
    for (const level of NNG_LEVELS) {
      expect(level.statement.zh, level.slug).toContain(`theorem ${level.theoremName}`);
      expect(level.starter.zh, level.slug).toContain('sorry');
      expect(level.story.zh.length + level.story.en.length, level.slug).toBeGreaterThan(0);
      expect(level.title.zh.length + level.title.en.length, level.slug).toBeGreaterThan(0);
    }
  });

  it('基础前导与全部关卡骨架/参考解均不引入 Mathlib 或 Lake', () => {
    expect(NNG_BASE_PRELUDE).toContain('inductive MyNat');
    expect(NNG_BASE_PRELUDE).toContain(
      'notation (name := MyNatNotation) (priority := 1000000) "ℕ" => MyNat',
    );
    expect(NNG_BASE_PRELUDE).not.toMatch(/\bimport\s+Mathlib\b/);
    for (const level of NNG_LEVELS) {
      expect(level.starter.zh).not.toMatch(FORBIDDEN_MATHLIB);
      expect(level.starter.en).not.toMatch(FORBIDDEN_MATHLIB);
      expect(level.solution.zh).not.toMatch(FORBIDDEN_MATHLIB);
      expect(level.solution.en).not.toMatch(FORBIDDEN_MATHLIB);
      expect(level.starter.zh).toContain('sorry');
      expect(level.solution.zh).not.toContain('sorry');
      expect(validateNngProof(level, level.solution.zh, [], 'zh')).toEqual({
        ok: true,
        codeChars: expect.any(Number),
      });
      expect(validateNngProof(level, level.solution.en, [], 'en')).toEqual({
        ok: true,
        codeChars: expect.any(Number),
      });
    }
  });

  it('隐藏前导随关卡递进单调解锁，且不提前泄露本关或后续关的定理名', () => {
    expect(buildLevelPrelude('tutorial-1')).toBe(NNG_BASE_PRELUDE);
    expect(buildLevelPrelude('tutorial-1')).not.toContain('axiom zero_add');

    const additionTwo = buildLevelPrelude('addition-2');
    expect(additionTwo).toContain('axiom zero_add');
    expect(additionTwo).not.toContain('axiom succ_add');

    const powerBoss = buildLevelPrelude('power-9');
    expect(powerBoss).toContain('axiom pow_add');
    expect(powerBoss).not.toContain('axiom add_sq');

    // 上游 AdvAddition L05 提前依赖 succ_ne_zero；Algorithm L06 本关要亲手证明它，前导必须剔除同名声明。
    expect(buildLevelPrelude('advaddition-5')).toContain('axiom succ_ne_zero');
    expect(buildLevelPrelude('algorithm-6')).not.toContain('axiom succ_ne_zero');

    // xyzzyAxiom 严禁出现在共享基础前导或普通关卡，仅注入 power-10 彩蛋关
    expect(NNG_BASE_PRELUDE).not.toContain('xyzzyAxiom');
    expect(buildLevelPrelude('tutorial-1')).not.toContain('xyzzyAxiom');
    expect(buildLevelPrelude('implication-1')).not.toContain('xyzzyAxiom');
    expect(buildLevelPrelude('power-10')).toContain('axiom xyzzyAxiom');
  });

  it('世界、关卡索引与邻接导航辅助函数正确', () => {
    expect(nngWorldById('power')?.order).toBe(4);
    expect(nngWorldById('le')?.order).toBe(7);
    expect(nngLevelBySlug('addition-3')?.theoremName).toBe('add_comm');
    expect(nngLevelBySlug('implication-1')?.title.en).toContain('exact');
    expect(nngLevelsInWorld('addition')).toHaveLength(5);
    expect(nngLevelsInWorld('le')).toHaveLength(11);
    expect(nngLevelsInWorld('algorithm')).toHaveLength(9);
    expect(nextNngLevel('tutorial-8')?.slug).toBe('addition-1');
    expect(nextNngLevel('algorithm-9')).toBeUndefined();
    expect(prevNngLevel('tutorial-1')).toBeUndefined();
    expect(prevNngLevel('addition-1')?.slug).toBe('tutorial-8');
    expect(gamePath('zh')).toBe('/zh/game');
    expect(gameLevelPath('en', 'power-10')).toBe('/en/game/power-10');
  });

  it('所有世界、关卡、提示、战术与定理图鉴的 .zh 字段必须含中文且不得与 .en 相同（防偷懒门禁）', () => {
    const violations: string[] = [];
    const checkZh = (label: string, text: { readonly zh: string; readonly en: string }): void => {
      const zh = text.zh.trim();
      const en = text.en.trim();
      if (!HAS_CJK_CHAR.test(zh)) {
        violations.push(`${label}: .zh 缺少中文字符（当前=${JSON.stringify(zh.slice(0, 60))}）`);
      } else if (zh === en) {
        violations.push(`${label}: .zh 与 .en 完全一致`);
      }
    };

    for (const world of NNG_WORLDS) {
      checkZh(`world:${world.id}.title`, world.title);
      checkZh(`world:${world.id}.subtitle`, world.subtitle);
      checkZh(`world:${world.id}.summary`, world.summary);
    }

    for (const level of NNG_LEVELS) {
      checkZh(`level:${level.slug}.title`, level.title);
      checkZh(`level:${level.slug}.story`, level.story);
      if (level.conclusion.en.trim()) {
        checkZh(`level:${level.slug}.conclusion`, level.conclusion);
      }
      level.hints.forEach((hint, idx) => {
        checkZh(`level:${level.slug}.hints[${idx}]`, hint.text);
      });
      for (const tac of level.unlocksTactics) {
        checkZh(`level:${level.slug}.unlocksTactics[${tac.id}].doc`, tac.doc);
      }
      for (const thm of level.unlocksTheorems) {
        checkZh(`level:${level.slug}.unlocksTheorems[${thm.name}].doc`, thm.doc);
      }
      for (const def of level.unlocksDefinitions) {
        checkZh(`level:${level.slug}.unlocksDefinitions[${def.name}].doc`, def.doc);
      }
      level.quickChips.forEach((chip, idx) => {
        checkZh(`level:${level.slug}.quickChips[${idx}]`, chip.label);
      });
    }

    for (const [key, doc] of Object.entries(NNG_LEMMA_DOCS)) {
      checkZh(`lemmaDoc:${key}`, doc.note);
    }

    expect(
      violations,
      `发现 ${violations.length} 处中文字段偷懒/漏翻：\n${violations.slice(0, 30).join('\n')}`,
    ).toEqual([]);
  });

  it('全 79 关 unlockedLemmas 必须累计继承并覆盖各自参考解使用的全部全局引理，且绝无上游错位 UI 指引', () => {
    const bannedUiRe =
      /`>_`|原始代码|Raw code|打字机|Typewriter|显示更多帮助|Show more help|点击“主页”|Click "Home"|“012”标签页|"012" tab|\{(?:hd|d|h|h2|x|y|hxy|ha|hyz|e)\}/i;

    const add1 = nngLevelBySlug('addition-1')!;
    expect(add1.unlockedLemmas).toContain('add_zero');
    expect(add1.unlockedLemmas).toContain('add_succ');
    expect(add1.unlockedLemmas).toContain('succ_eq_add_one');

    for (const level of NNG_LEVELS) {
      const prelude = buildLevelPrelude(level.slug);
      const preludeDecls = new Set<string>();
      for (const m of prelude.matchAll(/\b(?:theorem|axiom|lemma)\s+([A-Za-z_][A-Za-z0-9_']*)/g)) {
        if (m[1]) preludeDecls.add(m[1]);
      }

      expect(level.unlockedLemmas, level.slug).not.toContain(level.theoremName);
      for (const lem of level.unlockedLemmas) {
        expect(preludeDecls.has(lem), `${level.slug}: ${lem} missing in prelude`).toBe(true);
        expect(NNG_LEMMA_DOCS[lem], `${level.slug}: ${lem} missing doc`).toBeDefined();
      }

      const unlockedSet = new Set(level.unlockedLemmas);
      for (const bracket of level.solution.en.matchAll(/\[([^\]]+)\]/g)) {
        for (const rawPart of (bracket[1] ?? '').split(',')) {
          const tok = rawPart.replace(/←/g, '').trim().split(/\s+/)[0] ?? '';
          if (!tok || !tok.includes('_')) continue;
          if (preludeDecls.has(tok) || tok in NNG_LEMMA_DOCS) {
            expect(
              unlockedSet.has(tok),
              `${level.slug}: solution 使用了全局引理 \`${tok}\`，但未列在 unlockedLemmas`,
            ).toBe(true);
          }
        }
      }

      const textFields = [
        level.story.zh,
        level.story.en,
        level.conclusion.zh,
        level.conclusion.en,
        ...level.hints.flatMap((h) => [h.text.zh, h.text.en]),
      ];
      for (const field of textFields) {
        expect(field, level.slug).not.toMatch(bannedUiRe);
      }
    }
  });
});
