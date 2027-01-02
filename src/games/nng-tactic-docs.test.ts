// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { gamesEnTacticDocs } from '../i18n/games-content/en/docs';
import { gamesZhTacticDocs } from '../i18n/games-content/zh/docs';
import { NNG_LEMMA_DOCS_META } from './nng-lemma-docs-data';
import { nngLevelBySlug, NNG_LEVELS } from './nng-levels';
import type { NngTacticId } from './nng-level-types';
import {
  getLemmaInspectorDoc,
  getTacticInspectorDoc,
  groupInventoryLemmas,
  NNG_TACTIC_DOCS,
} from './nng-tactic-docs';

const ALL_NNG_TACTIC_IDS = [
  'rfl',
  'rw',
  'rw_rev',
  'repeat',
  'nth_rewrite',
  'induction',
  'exact',
  'apply',
  'intro',
  'symm',
  'cases',
  'use',
  'left',
  'right',
  'constructor',
  'have',
  'simp',
  'simp_add',
  'decide',
  'trivial',
  'contrapose',
  'tauto',
  'change',
  'revert',
  'exfalso',
  'assumption',
  'contradiction',
  'by_contra',
  'rcases',
  'ring',
  'xyzzy',
  'funext',
  'propext',
] as const satisfies readonly NngTacticId[];

const DIRECT_SUBMIT_TACTICS: readonly NngTacticId[] = [
  'rfl',
  'symm',
  'trivial',
  'assumption',
  'contradiction',
  'exfalso',
  'decide',
  'simp',
  'simp_add',
  'left',
  'right',
  'constructor',
  'tauto',
  'xyzzy',
];

const PLACEHOLDER_RE = /\b(?:TODO|TBD|FIXME|Lorem)\b|\{(?:args|name)\}/i;
const RAW_I18N_KEY_RE = /\b(?:tacticDocs|lemmaDocs|gamesUi)\./;

const assertCleanLocalizedText = (text: { zh: string; en: string }, label: string): void => {
  for (const locale of ['zh', 'en'] as const) {
    const value = text[locale];
    expect(value.trim(), `${label}:${locale} non-empty`).not.toBe('');
    expect(value, `${label}:${locale} no placeholder`).not.toMatch(PLACEHOLDER_RE);
    expect(value, `${label}:${locale} no raw i18n key`).not.toMatch(RAW_I18N_KEY_RE);
  }
};

describe('NNG_TACTIC_DOCS', () => {
  it('覆盖且仅覆盖全部 NngTacticId，键名唯一且覆盖所有 NNG 关卡允许与解锁战术', () => {
    const docIds = Object.keys(NNG_TACTIC_DOCS) as NngTacticId[];
    expect(new Set(docIds).size).toBe(docIds.length);
    expect([...docIds].sort()).toEqual([...ALL_NNG_TACTIC_IDS].sort());

    const docIdSet = new Set<string>(docIds);
    for (const level of NNG_LEVELS) {
      for (const tactic of level.allowedTactics) {
        expect(docIdSet.has(tactic), `${level.slug} allowed tactic ${tactic}`).toBe(true);
      }
      for (const unlock of level.unlocksTactics) {
        expect(docIdSet.has(unlock.id), `${level.slug} unlocked tactic ${unlock.id}`).toBe(true);
      }
    }
  });

  it('每条战术文档均提供非空签名、默认插入片段、双语说明与无占位符的示例', () => {
    for (const id of ALL_NNG_TACTIC_IDS) {
      const entry = NNG_TACTIC_DOCS[id];
      expect(entry.signature.trim(), `${id}:signature`).not.toBe('');
      expect(entry.defaultInsert.trim(), `${id}:defaultInsert`).not.toBe('');
      if (entry.title !== undefined) {
        expect(entry.title.trim(), `${id}:title`).not.toBe('');
      }
      assertCleanLocalizedText(entry.summary, `${id}:summary`);

      expect(entry.examples.length, `${id}:examples`).toBeGreaterThan(0);
      expect(entry.examples.length, `${id}:zh examples count`).toBe(
        gamesZhTacticDocs[id].examples.length,
      );
      expect(entry.examples.length, `${id}:en examples count`).toBe(
        gamesEnTacticDocs[id].examples.length,
      );

      for (const [index, example] of entry.examples.entries()) {
        expect(example.code.trim(), `${id}:examples[${index}].code`).not.toBe('');
        assertCleanLocalizedText(example.note, `${id}:examples[${index}].note`);
      }
    }
  });

  it('示例的前置条件引用合法战术与已注册引理，且不自引用', () => {
    const validTactics = new Set<string>(ALL_NNG_TACTIC_IDS);
    const validLemmas = new Set<string>(Object.keys(NNG_LEMMA_DOCS_META));

    for (const id of ALL_NNG_TACTIC_IDS) {
      for (const [index, example] of NNG_TACTIC_DOCS[id].examples.entries()) {
        if (example.requiresTactics) {
          expect(example.requiresTactics.length, `${id}[${index}]:requiresTactics`).toBeGreaterThan(
            0,
          );
          expect(
            new Set(example.requiresTactics).size,
            `${id}[${index}]:requiresTactics unique`,
          ).toBe(example.requiresTactics.length);
          for (const req of example.requiresTactics) {
            expect(validTactics.has(req), `${id}[${index}]:unknown tactic ${req}`).toBe(true);
            expect(req, `${id}[${index}]:self-referencing tactic`).not.toBe(id);
          }
        }
        if (example.requiresLemmas) {
          expect(example.requiresLemmas.length, `${id}[${index}]:requiresLemmas`).toBeGreaterThan(
            0,
          );
          expect(
            new Set(example.requiresLemmas).size,
            `${id}[${index}]:requiresLemmas unique`,
          ).toBe(example.requiresLemmas.length);
          for (const req of example.requiresLemmas) {
            expect(validLemmas.has(req), `${id}[${index}]:unknown lemma ${req}`).toBe(true);
          }
        }
      }
    }
  });

  it('cursorOffset 与 directRun 符合默认插入片段边界契约', () => {
    for (const id of ALL_NNG_TACTIC_IDS) {
      const entry = NNG_TACTIC_DOCS[id];
      if (entry.cursorOffset !== undefined) {
        expect(Number.isInteger(entry.cursorOffset), `${id}:cursorOffset integer`).toBe(true);
        expect(entry.cursorOffset, `${id}:cursorOffset >= 0`).toBeGreaterThanOrEqual(0);
        expect(entry.cursorOffset, `${id}:cursorOffset <= defaultInsert`).toBeLessThanOrEqual(
          entry.defaultInsert.length,
        );
      }
      if (entry.directRun) {
        expect(entry.defaultInsert, `${id}:directRun no trailing space`).toBe(
          entry.defaultInsert.trim(),
        );
        expect(entry.cursorOffset, `${id}:directRun omits cursorOffset`).toBeUndefined();
      }
    }

    for (const id of DIRECT_SUBMIT_TACTICS) {
      expect(NNG_TACTIC_DOCS[id].directRun, `${id}:directRun`).toBe(true);
    }

    expect(NNG_TACTIC_DOCS.rw.cursorOffset).toBe(4);
    expect(NNG_TACTIC_DOCS.rw_rev.title).toBe('rw [← ...]');
    expect(NNG_TACTIC_DOCS.rw_rev.cursorOffset).toBe(6);
  });

  it('examples 访问器每次返回新数组而不共享可变引用', () => {
    const first = NNG_TACTIC_DOCS.rw.examples;
    const second = NNG_TACTIC_DOCS.rw.examples;
    expect(first).not.toBe(second);
    expect(first.map((item) => item.code)).toEqual(second.map((item) => item.code));
  });
});

describe('getTacticInspectorDoc', () => {
  it('按本关 allowedTactics 与 unlockedLemmas 过滤示例，并在省略约束时保留全部示例', () => {
    const lvl2 = nngLevelBySlug('tutorial-2')!;
    const rwDoc = getTacticInspectorDoc('rw', lvl2);
    expect(rwDoc.kind).toBe('tactic');
    expect(rwDoc.id).toBe('rw');
    expect(rwDoc.title).toBe('rw');
    expect(rwDoc.insertSnippet).toBe('rw []');
    expect(rwDoc.cursorOffset).toBe(4);
    expect(rwDoc.runSnippet).toBeUndefined();
    expect(rwDoc.examples.map((item) => item.code)).toEqual(['rw [h]', 'rw [← h]']);

    const unlockedDoc = getTacticInspectorDoc('rw', {
      quickChips: lvl2.quickChips,
      allowedTactics: ['rw', 'rw_rev'],
      unlockedLemmas: ['add_comm'],
    });
    expect(unlockedDoc.examples.map((item) => item.code)).toEqual([
      'rw [h]',
      'rw [← h]',
      'rw [add_comm b c]',
    ]);

    const lockedRevDoc = getTacticInspectorDoc('rw', {
      quickChips: lvl2.quickChips,
      allowedTactics: ['rw'],
      unlockedLemmas: [],
    });
    expect(lockedRevDoc.examples.map((item) => item.code)).toEqual(['rw [h]']);

    const unrestrictedDoc = getTacticInspectorDoc('rw', { quickChips: [] });
    expect(unrestrictedDoc.examples.map((item) => item.code)).toEqual([
      'rw [h]',
      'rw [← h]',
      'rw [add_comm b c]',
    ]);
  });

  it('多前置条件示例仅在全部依赖均满足时展示', () => {
    const onlyFunext = getTacticInspectorDoc('propext', {
      quickChips: [],
      allowedTactics: ['propext', 'funext'],
      unlockedLemmas: [],
    });
    expect(onlyFunext.examples.map((item) => item.code)).toEqual(['apply propext']);

    const bothTactics = getTacticInspectorDoc('propext', {
      quickChips: [],
      allowedTactics: ['propext', 'funext', 'apply'],
      unlockedLemmas: [],
    });
    expect(bothTactics.examples.map((item) => item.code)).toEqual([
      'apply propext',
      'funext x; apply propext',
    ]);

    const onlyOneLemma = getTacticInspectorDoc('simp', {
      quickChips: [],
      allowedTactics: ['simp'],
      unlockedLemmas: ['add_assoc'],
    });
    expect(onlyOneLemma.examples.map((item) => item.code)).toEqual(['simp']);

    const bothLemmas = getTacticInspectorDoc('simp', {
      quickChips: [],
      allowedTactics: ['simp'],
      unlockedLemmas: ['add_assoc', 'add_comm'],
    });
    expect(bothLemmas.examples.map((item) => item.code)).toEqual([
      'simp',
      'simp [add_assoc, add_comm]',
    ]);
  });

  it('全部示例被过滤时兜底保留第 1 条示例，绝不返回空示例列表', () => {
    const lockedRepeat = getTacticInspectorDoc('repeat', {
      quickChips: [],
      allowedTactics: ['repeat'],
      unlockedLemmas: [],
    });
    expect(lockedRepeat.examples.map((item) => item.code)).toEqual(['repeat rw [add_succ]']);
    assertCleanLocalizedText(lockedRepeat.examples[0]!.note, 'repeat:fallback');
  });

  it('直接提交类战术生成可直跑片段且不包含 cursorOffset', () => {
    const level = { quickChips: [] };
    for (const tactic of DIRECT_SUBMIT_TACTICS) {
      const doc = getTacticInspectorDoc(tactic, level);
      expect(doc.kind, tactic).toBe('tactic');
      expect(doc.id, tactic).toBe(tactic);
      expect(doc.title, tactic).toBe(tactic);
      expect(doc.insertSnippet, tactic).toBe(tactic);
      expect(doc.runSnippet, tactic).toBe(tactic);
      expect(doc.cursorOffset, tactic).toBeUndefined();
    }
  });

  it('induction 与 cases 按 quickChips 决定直接提交或预填骨架，rw_rev 保持反向切换标题与光标', () => {
    const inductionWithChip = getTacticInspectorDoc('induction', {
      quickChips: [
        {
          label: { zh: '归纳 n', en: 'Induct n' },
          snippet: '  induction n with d hd',
          kind: 'tactic',
        },
      ],
    });
    expect(inductionWithChip.insertSnippet).toBe('  induction n with d hd');
    expect(inductionWithChip.runSnippet).toBe('  induction n with d hd');
    expect(inductionWithChip.cursorOffset).toBeUndefined();

    const inductionNoChip = getTacticInspectorDoc('induction', { quickChips: [] });
    expect(inductionNoChip.insertSnippet).toBe('induction n with d hd');
    expect(inductionNoChip.runSnippet).toBeUndefined();

    const casesWithChip = getTacticInspectorDoc('cases', {
      quickChips: [
        {
          label: { zh: '分类讨论', en: 'Cases' },
          snippet: 'cases h with h1 h2',
          kind: 'tactic',
        },
      ],
    });
    expect(casesWithChip.insertSnippet).toBe('cases h with h1 h2');
    expect(casesWithChip.runSnippet).toBe('cases h with h1 h2');
    expect(casesWithChip.cursorOffset).toBeUndefined();

    const casesNoChip = getTacticInspectorDoc('cases', { quickChips: [] });
    expect(casesNoChip.insertSnippet).toBe('cases n with d');
    expect(casesNoChip.runSnippet).toBeUndefined();

    const rwRevDoc = getTacticInspectorDoc('rw_rev', { quickChips: [] });
    expect(rwRevDoc.title).toBe('rw [← ...]');
    expect(rwRevDoc.insertSnippet).toBe('rw [← ]');
    expect(rwRevDoc.cursorOffset).toBe(6);
    expect(rwRevDoc.runSnippet).toBeUndefined();
  });

  it('前缀输入类战术生成带空格的预填片段且不包含 runSnippet 或 cursorOffset', () => {
    const prefillTactics: readonly NngTacticId[] = [
      'exact',
      'apply',
      'intro',
      'use',
      'have',
      'contrapose',
      'change',
      'revert',
      'by_contra',
      'rcases',
      'funext',
      'propext',
    ];
    for (const tactic of prefillTactics) {
      const doc = getTacticInspectorDoc(tactic, { quickChips: [] });
      expect(doc.insertSnippet, tactic).toBe(`${tactic} `);
      expect(doc.runSnippet, tactic).toBeUndefined();
      expect(doc.cursorOffset, tactic).toBeUndefined();
    }
  });

  it('覆盖所有 NNG 关卡的 allowedTactics 均返回合法双语说明书', () => {
    for (const level of NNG_LEVELS) {
      for (const tactic of level.allowedTactics) {
        const doc = getTacticInspectorDoc(tactic, level);
        expect(doc.id, `${level.slug}:${tactic}`).toBe(tactic);
        expect(doc.title.trim(), `${level.slug}:${tactic}:title`).not.toBe('');
        expect(doc.signature.trim(), `${level.slug}:${tactic}:signature`).not.toBe('');
        assertCleanLocalizedText(doc.summary, `${level.slug}:${tactic}:summary`);
        expect(doc.examples.length, `${level.slug}:${tactic}:examples`).toBeGreaterThan(0);
      }
    }
  });
});

describe('getLemmaInspectorDoc', () => {
  it('按正/反向开关生成默认指令，并按 supportsReverse 控制反向示例', () => {
    const forward = getLemmaInspectorDoc('add_comm', false, true);
    expect(forward.kind).toBe('lemma');
    expect(forward.id).toBe('add_comm');
    expect(forward.title).toBe('add_comm');
    expect(forward.signature).toBe('a + b = b + a');
    assertCleanLocalizedText(forward.summary, 'add_comm:summary');
    expect(forward.insertSnippet).toBe('rw [add_comm]');
    expect(forward.runSnippet).toBe('rw [add_comm]');
    expect(forward.cursorOffset).toBeUndefined();
    expect(forward.examples.map((item) => item.code)).toEqual([
      'rw [add_comm]',
      'rw [← add_comm]',
      'rw [add_comm a b]',
    ]);
    for (const [index, ex] of forward.examples.entries()) {
      assertCleanLocalizedText(ex.note, `add_comm:examples[${index}]`);
    }
    expect(forward.examples[2]!.note.zh).toContain('a b');
    expect(forward.examples[2]!.note.en).toContain('a b');

    const reversed = getLemmaInspectorDoc('add_comm', true, true);
    expect(reversed.insertSnippet).toBe('rw [← add_comm]');
    expect(reversed.runSnippet).toBe('rw [← add_comm]');
    expect(reversed.examples.map((item) => item.code)).toEqual([
      'rw [add_comm]',
      'rw [← add_comm]',
      'rw [add_comm a b]',
    ]);

    const revWithoutSupport = getLemmaInspectorDoc('add_comm', true, false);
    expect(revWithoutSupport.insertSnippet).toBe('rw [← add_comm]');
    expect(revWithoutSupport.runSnippet).toBe('rw [← add_comm]');
    expect(revWithoutSupport.examples.map((item) => item.code)).toEqual([
      'rw [add_comm]',
      'rw [add_comm a b]',
    ]);

    const noRev = getLemmaInspectorDoc('add_zero', false, false);
    expect(noRev.examples.map((item) => item.code)).toEqual(['rw [add_zero]']);
  });

  it('局部假设 h 始终包含反向示例且不生成显式传参示例', () => {
    const doc = getLemmaInspectorDoc('h', false, false);
    expect(doc.signature).toBe('y = x + 7');
    expect(doc.examples.map((item) => item.code)).toEqual(['rw [h]', 'rw [← h]']);
    expect(doc.insertSnippet).toBe('rw [h]');
    expect(doc.runSnippet).toBe('rw [h]');
  });

  it('从签名提取最多 2 个唯一单字母变量生成显式传参示例', () => {
    // 0 个单字母变量
    expect(
      getLemmaInspectorDoc('one_eq_succ_zero', false, false).examples.map((e) => e.code),
    ).toEqual(['rw [one_eq_succ_zero]']);
    // 1 个唯一单字母变量
    expect(getLemmaInspectorDoc('add_zero', false, false).examples.map((e) => e.code)).toEqual([
      'rw [add_zero]',
    ]);
    // 3 个唯一变量只取前 2 个并保留首次出现顺序
    const assoc = getLemmaInspectorDoc('add_assoc', false, false);
    expect(assoc.examples.map((e) => e.code)).toEqual(['rw [add_assoc]', 'rw [add_assoc a b]']);
    expect(assoc.examples[1]!.note.zh).toContain('a b');
    expect(assoc.examples[1]!.note.en).toContain('a b');

    const leTrans = getLemmaInspectorDoc('le_trans', false, false);
    expect(leTrans.examples.map((e) => e.code)).toEqual(['rw [le_trans]', 'rw [le_trans x y]']);
  });

  it('未知引理名与空名称返回安全兜底说明书且不含未替换占位符', () => {
    const unknown = getLemmaInspectorDoc('nonexistent_lemma', false, true);
    expect(unknown.kind).toBe('lemma');
    expect(unknown.id).toBe('nonexistent_lemma');
    expect(unknown.title).toBe('nonexistent_lemma');
    expect(unknown.signature).toBe('nonexistent_lemma');
    expect(unknown.summary.zh).toContain('[nonexistent_lemma]');
    expect(unknown.summary.en).toContain('[nonexistent_lemma]');
    assertCleanLocalizedText(unknown.summary, 'nonexistent_lemma:summary');
    expect(unknown.examples.map((e) => e.code)).toEqual([
      'rw [nonexistent_lemma]',
      'rw [← nonexistent_lemma]',
    ]);

    const empty = getLemmaInspectorDoc('', false, false);
    expect(empty.id).toBe('');
    expect(empty.signature).toBe('');
    assertCleanLocalizedText(empty.summary, 'empty:summary');
    expect(empty.examples.map((e) => e.code)).toEqual(['rw []']);
  });

  it('全部已注册引理均能生成无占位符的双语说明书', () => {
    for (const name of Object.keys(NNG_LEMMA_DOCS_META)) {
      const doc = getLemmaInspectorDoc(name, false, true);
      expect(doc.id, name).toBe(name);
      expect(doc.signature.trim(), `${name}:signature`).not.toBe('');
      assertCleanLocalizedText(doc.summary, `${name}:summary`);
      expect(doc.examples.length, `${name}:examples`).toBeGreaterThanOrEqual(2);
      for (const [index, ex] of doc.examples.entries()) {
        expect(ex.code.trim(), `${name}:examples[${index}].code`).not.toBe('');
        assertCleanLocalizedText(ex.note, `${name}:examples[${index}].note`);
      }
    }
  });
});

describe('groupInventoryLemmas', () => {
  it('空列表返回空分组，且不会产生空分组条目', () => {
    expect(groupInventoryLemmas([])).toEqual([]);

    const single = groupInventoryLemmas(['add_zero']);
    expect(single).toHaveLength(1);
    expect(single[0]!.key).toBe('add');
    expect(single[0]!.lemmas).toEqual(['add_zero']);
    assertCleanLocalizedText(single[0]!.label, 'group:add');
  });

  it('按数学主题固定顺序分组、保留组内输入顺序且不丢失也不修改原数组', () => {
    const input = [
      'custom_fact',
      'succ_inj',
      'le_refl',
      'pow_zero',
      'mul_zero',
      'add_zero',
      'zero_eq',
      'add_comm',
      'other_fact',
      'h',
    ];
    const snapshot = [...input];
    const groups = groupInventoryLemmas(input);

    expect(input).toEqual(snapshot);
    expect(groups.map((g) => g.key)).toEqual([
      'numerals',
      'add',
      'mul',
      'pow',
      'le',
      'succ',
      'other',
    ]);
    expect(groups.find((g) => g.key === 'numerals')?.lemmas).toEqual(['zero_eq', 'h']);
    expect(groups.find((g) => g.key === 'add')?.lemmas).toEqual(['add_zero', 'add_comm']);
    expect(groups.find((g) => g.key === 'other')?.lemmas).toEqual(['custom_fact', 'other_fact']);
    expect(groups.flatMap((g) => g.lemmas).sort()).toEqual([...input].sort());

    for (const group of groups) {
      expect(group.lemmas.length, group.key).toBeGreaterThan(0);
      assertCleanLocalizedText(group.label, `group:${group.key}`);
      expect(group.label.zh, group.key).not.toContain('group:');
      expect(group.label.en, group.key).not.toContain('group:');
    }
  });

  it('遵守分组优先级与 le 词边界匹配规则', () => {
    const byKey = new Map(
      groupInventoryLemmas([
        'one_eq_succ_zero',
        'two_eq_succ_one',
        'three_eq_succ_two',
        'four_eq_succ_three',
        'succ_eq_add_one',
        'zero_ne_succ',
        'succ_ne_zero',
        'succ_ne_succ',
        'ne_symm',
        'succ_add',
        'add_mul',
        'mul_add',
        'succ_mul',
        'pow_add',
        'zero_pow_succ',
        'mul_pow',
        'mul_le_mul_right',
        'le_mul_right',
        'le_succ_self',
        'zero_le',
        'one_le_of_ne_zero',
        'pred_succ',
        'is_zero_succ',
        'table_fact',
        'clear_goal',
        'single_step',
        'logic_and_comm',
        'stg_empty_subset',
      ]).map((group) => [group.key, group.lemmas]),
    );

    expect(byKey.get('numerals')).toEqual([
      'one_eq_succ_zero',
      'two_eq_succ_one',
      'three_eq_succ_two',
      'four_eq_succ_three',
      'succ_eq_add_one',
      'zero_ne_succ',
      'succ_ne_zero',
      'succ_ne_succ',
      'ne_symm',
    ]);
    expect(byKey.get('add')).toEqual(['succ_add']);
    expect(byKey.get('mul')).toEqual([
      'add_mul',
      'mul_add',
      'succ_mul',
      'mul_pow',
      'mul_le_mul_right',
      'le_mul_right',
    ]);
    expect(byKey.get('pow')).toEqual(['pow_add', 'zero_pow_succ']);
    expect(byKey.get('le')).toEqual(['le_succ_self', 'zero_le', 'one_le_of_ne_zero']);
    expect(byKey.get('succ')).toEqual(['pred_succ', 'is_zero_succ']);
    expect(byKey.get('other')).toEqual([
      'table_fact',
      'clear_goal',
      'single_step',
      'logic_and_comm',
      'stg_empty_subset',
    ]);
  });
});
