/**
 * 自然数游戏（NNG4 风格）战术与定理极简说明书：结构元数据 + 按语种懒加载文案。
 */
import { localizedAt } from '../i18n/content-store';
import type { LocalizedText } from '../i18n/core/types';
import { loadGamesContent } from '../i18n/games-content';
import type { GameLevelEntry, NngTacticId } from './nng-level-types';
import { getLemmaDoc } from './nng-lemma-docs';
import { buildLemmaRewrite, resolveTacticInventoryAction } from './nng-typewriter';

if (typeof window === 'undefined') {
  await Promise.all([loadGamesContent('zh'), loadGamesContent('en')]);
}

export type InventoryDocExample = {
  readonly code: string;
  readonly note: LocalizedText;
  /** 可选前置条件：仅当本关已解锁对应战术与引理时才展示，防止早期关卡剧透未解锁指令。 */
  readonly requiresTactics?: readonly NngTacticId[];
  readonly requiresLemmas?: readonly string[];
};

export type InventoryInspectorDoc = {
  readonly kind: 'tactic' | 'lemma';
  readonly id: string;
  readonly title: string;
  readonly signature: string;
  readonly summary: LocalizedText;
  readonly examples: readonly InventoryDocExample[];
  readonly insertSnippet: string;
  readonly cursorOffset?: number;
  readonly runSnippet?: string;
};

type TacticDocEntryMeta = {
  readonly title?: string;
  readonly signature: string;
  readonly examples: readonly Omit<InventoryDocExample, 'note'>[];
  readonly defaultInsert: string;
  readonly cursorOffset?: number;
  readonly directRun?: boolean;
};

type TacticDocEntry = Omit<TacticDocEntryMeta, 'examples'> & {
  readonly summary: LocalizedText;
  readonly examples: readonly InventoryDocExample[];
};

const localizeTacticDocEntry = (id: NngTacticId, meta: TacticDocEntryMeta): TacticDocEntry => ({
  ...meta,
  get summary(): LocalizedText {
    return localizedAt('tacticDocs', id, 'summary');
  },
  get examples(): InventoryDocExample[] {
    return meta.examples.map((example, index) => ({
      ...example,
      get note(): LocalizedText {
        return localizedAt('tacticDocs', id, `examples.${index}`);
      },
    }));
  },
});

const exUi = (code: string, noteKey: string, args?: string): InventoryDocExample => {
  const template = localizedAt('gamesUi', noteKey, '');
  const fill = (value: string): string =>
    args === undefined ? value : value.replace('{args}', args);
  return {
    code,
    note: { zh: fill(template.zh), en: fill(template.en) },
  };
};

export const NNG_TACTIC_DOCS: Readonly<Record<NngTacticId, TacticDocEntry>> = {
  rfl: localizeTacticDocEntry('rfl', {
    signature: 'rfl',
    examples: [
      {
        code: 'rfl',
      },
      {
        code: 'rw [add_zero]; rfl',
        requiresTactics: ['rw'],
        requiresLemmas: ['add_zero'],
      },
    ],
    defaultInsert: 'rfl',
    directRun: true,
  }),
  rw: localizeTacticDocEntry('rw', {
    signature: 'rw [h₁, h₂, ...]',
    examples: [
      {
        code: 'rw [h]',
      },
      {
        code: 'rw [← h]',
        requiresTactics: ['rw_rev'],
      },
      {
        code: 'rw [add_comm b c]',
        requiresLemmas: ['add_comm'],
      },
    ],
    defaultInsert: 'rw []',
    cursorOffset: 4,
  }),
  rw_rev: localizeTacticDocEntry('rw_rev', {
    signature: 'rw [← h]',
    examples: [
      {
        code: 'rw [← h]',
      },
      {
        code: 'rw [← add_assoc]',
        requiresLemmas: ['add_assoc'],
      },
    ],
    title: 'rw [← ...]',
    defaultInsert: 'rw [← ]',
    cursorOffset: 6,
  }),
  induction: localizeTacticDocEntry('induction', {
    signature: 'induction n with d hd',
    examples: [
      {
        code: 'induction n with d hd',
      },
      {
        code: 'induction b with d hd',
      },
    ],
    defaultInsert: 'induction n with d hd',
  }),
  repeat: localizeTacticDocEntry('repeat', {
    signature: 'repeat <tactic>',
    examples: [
      {
        code: 'repeat rw [add_succ]',
        requiresTactics: ['rw'],
        requiresLemmas: ['add_succ'],
      },
      {
        code: 'repeat rw [add_zero]',
        requiresTactics: ['rw'],
        requiresLemmas: ['add_zero'],
      },
    ],
    defaultInsert: 'repeat rw []',
    cursorOffset: 11,
  }),
  nth_rewrite: localizeTacticDocEntry('nth_rewrite', {
    signature: 'nth_rewrite k [h]',
    examples: [
      {
        code: 'nth_rewrite 2 [add_zero]',
        requiresLemmas: ['add_zero'],
      },
      {
        code: 'nth_rewrite 1 [← h]',
        requiresTactics: ['rw_rev'],
      },
    ],
    defaultInsert: 'nth_rewrite 1 []',
    cursorOffset: 15,
  }),
  exact: localizeTacticDocEntry('exact', {
    signature: 'exact h',
    examples: [
      {
        code: 'exact h',
      },
      {
        code: 'exact add_comm a b',
        requiresLemmas: ['add_comm'],
      },
    ],
    defaultInsert: 'exact ',
  }),
  apply: localizeTacticDocEntry('apply', {
    signature: 'apply h',
    examples: [
      {
        code: 'apply h',
      },
      {
        code: 'apply succ_inj',
        requiresLemmas: ['succ_inj'],
      },
    ],
    defaultInsert: 'apply ',
  }),
  intro: localizeTacticDocEntry('intro', {
    signature: 'intro h',
    examples: [
      {
        code: 'intro h',
      },
      {
        code: 'intro x hx',
      },
    ],
    defaultInsert: 'intro h',
  }),
  symm: localizeTacticDocEntry('symm', {
    signature: 'symm',
    examples: [
      {
        code: 'symm',
      },
      {
        code: 'symm at h',
      },
    ],
    defaultInsert: 'symm',
    directRun: true,
  }),
  cases: localizeTacticDocEntry('cases', {
    signature: 'cases h with ...',
    examples: [
      {
        code: 'cases n with d',
      },
      {
        code: 'cases h with h1 h2',
      },
    ],
    defaultInsert: 'cases n with d',
  }),
  use: localizeTacticDocEntry('use', {
    signature: 'use x',
    examples: [
      {
        code: 'use 0',
      },
      {
        code: 'use a + b',
      },
    ],
    defaultInsert: 'use ',
  }),
  left: localizeTacticDocEntry('left', {
    signature: 'left',
    examples: [
      {
        code: 'left',
      },
      {
        code: 'left; exact h',
        requiresTactics: ['exact'],
      },
    ],
    defaultInsert: 'left',
    directRun: true,
  }),
  right: localizeTacticDocEntry('right', {
    signature: 'right',
    examples: [
      {
        code: 'right',
      },
      {
        code: 'right; exact h',
        requiresTactics: ['exact'],
      },
    ],
    defaultInsert: 'right',
    directRun: true,
  }),
  constructor: localizeTacticDocEntry('constructor', {
    signature: 'constructor',
    examples: [
      {
        code: 'constructor',
      },
      {
        code: 'constructor <;> intro h',
        requiresTactics: ['intro'],
      },
    ],
    defaultInsert: 'constructor',
    directRun: true,
  }),
  have: localizeTacticDocEntry('have', {
    signature: 'have h : P := ...',
    examples: [
      {
        code: 'have h2 := h 1',
      },
      {
        code: 'have h2 : a = b := by rfl',
        requiresTactics: ['rfl'],
      },
    ],
    defaultInsert: 'have h2 := ',
  }),
  simp: localizeTacticDocEntry('simp', {
    signature: 'simp [lemmas]',
    examples: [
      {
        code: 'simp',
      },
      {
        code: 'simp [add_assoc, add_comm]',
        requiresLemmas: ['add_assoc', 'add_comm'],
      },
    ],
    defaultInsert: 'simp',
    directRun: true,
  }),
  simp_add: localizeTacticDocEntry('simp_add', {
    signature: 'simp_add',
    examples: [
      {
        code: 'simp_add',
      },
      {
        code: 'rw [h]; simp_add',
        requiresTactics: ['rw'],
      },
    ],
    defaultInsert: 'simp_add',
    directRun: true,
  }),
  decide: localizeTacticDocEntry('decide', {
    signature: 'decide',
    examples: [
      {
        code: 'decide',
      },
      {
        code: 'intro h; decide',
        requiresTactics: ['intro'],
      },
    ],
    defaultInsert: 'decide',
    directRun: true,
  }),
  trivial: localizeTacticDocEntry('trivial', {
    signature: 'trivial',
    examples: [
      {
        code: 'trivial',
      },
      {
        code: 'rw [h]; trivial',
        requiresTactics: ['rw'],
      },
    ],
    defaultInsert: 'trivial',
    directRun: true,
  }),
  contrapose: localizeTacticDocEntry('contrapose', {
    signature: 'contrapose!',
    examples: [
      {
        code: 'contrapose! h',
      },
      {
        code: 'contrapose!',
      },
    ],
    defaultInsert: 'contrapose! ',
  }),
  tauto: localizeTacticDocEntry('tauto', {
    signature: 'tauto',
    examples: [
      {
        code: 'tauto',
      },
      {
        code: 'rw [h]; tauto',
        requiresTactics: ['rw'],
      },
    ],
    defaultInsert: 'tauto',
    directRun: true,
  }),
  change: localizeTacticDocEntry('change', {
    signature: 'change <expr>',
    examples: [
      {
        code: 'change a + 0 = a',
      },
      {
        code: 'change P → False at h',
      },
    ],
    defaultInsert: 'change ',
  }),
  revert: localizeTacticDocEntry('revert', {
    signature: 'revert x',
    examples: [
      {
        code: 'revert b',
      },
      {
        code: 'revert h',
      },
    ],
    defaultInsert: 'revert ',
  }),
  exfalso: localizeTacticDocEntry('exfalso', {
    signature: 'exfalso',
    examples: [
      {
        code: 'exfalso',
      },
      {
        code: 'exfalso; apply h',
        requiresTactics: ['apply'],
      },
    ],
    defaultInsert: 'exfalso',
    directRun: true,
  }),
  assumption: localizeTacticDocEntry('assumption', {
    signature: 'assumption',
    examples: [
      {
        code: 'assumption',
      },
      {
        code: 'intro h; assumption',
        requiresTactics: ['intro'],
      },
    ],
    defaultInsert: 'assumption',
    directRun: true,
  }),
  contradiction: localizeTacticDocEntry('contradiction', {
    signature: 'contradiction',
    examples: [
      {
        code: 'contradiction',
      },
      {
        code: 'rw [h] at h2; contradiction',
        requiresTactics: ['rw'],
      },
    ],
    defaultInsert: 'contradiction',
    directRun: true,
  }),
  by_contra: localizeTacticDocEntry('by_contra', {
    signature: 'by_contra h',
    examples: [
      {
        code: 'by_contra h',
      },
      {
        code: 'by_contra h; exact h1 h',
        requiresTactics: ['exact'],
      },
    ],
    defaultInsert: 'by_contra h',
  }),
  rcases: localizeTacticDocEntry('rcases', {
    signature: 'rcases h with ⟨a, b⟩',
    examples: [
      {
        code: 'rcases h with ⟨h1, h2⟩',
      },
      {
        code: 'rcases h with h1 | h2',
      },
    ],
    defaultInsert: 'rcases h with ⟨a, b⟩',
  }),
  ring: localizeTacticDocEntry('ring', {
    signature: 'ring',
    examples: [
      {
        code: 'ring',
      },
      {
        code: 'rw [h]; ring',
        requiresTactics: ['rw'],
      },
    ],
    defaultInsert: 'ring',
    directRun: true,
  }),
  xyzzy: localizeTacticDocEntry('xyzzy', {
    signature: 'xyzzy',
    examples: [
      {
        code: 'xyzzy',
      },
    ],
    defaultInsert: 'xyzzy',
    directRun: true,
  }),
  funext: localizeTacticDocEntry('funext', {
    signature: 'funext x',
    examples: [
      {
        code: 'funext x',
      },
      {
        code: 'funext x; rfl',
        requiresTactics: ['rfl'],
      },
    ],
    defaultInsert: 'funext x',
  }),
  propext: localizeTacticDocEntry('propext', {
    signature: 'propext',
    examples: [
      {
        code: 'apply propext',
      },
      {
        code: 'funext x; apply propext',
        requiresTactics: ['funext', 'apply'],
      },
    ],
    defaultInsert: 'apply propext',
  }),
};

/** 从定理签名中提取 1~2 个简短变量名，用于生成「显式传参」示例（如 `rw [add_comm a b]`）。 */
const extractSignatureVars = (sig: string): string[] => {
  const tokens = sig.match(/\b[a-z]\b/g) ?? [];
  const unique: string[] = [];
  for (const tok of tokens) {
    if (!unique.includes(tok)) unique.push(tok);
    if (unique.length >= 2) break;
  }
  return unique;
};

/** 为右侧战术药丸生成极简用法说明书（自动隐藏依赖未解锁战术/引理的示例）。 */
export const getTacticInspectorDoc = (
  tactic: NngTacticId,
  level: Pick<GameLevelEntry, 'quickChips'> &
    Partial<Pick<GameLevelEntry, 'allowedTactics' | 'unlockedLemmas'>>,
): InventoryInspectorDoc => {
  const entry = NNG_TACTIC_DOCS[tactic];
  const action = resolveTacticInventoryAction(tactic, level);

  let insertSnippet = entry.defaultInsert;
  let cursorOffset = entry.cursorOffset;
  let runSnippet: string | undefined;

  if (action.mode === 'submit') {
    insertSnippet = action.value;
    cursorOffset = undefined;
    runSnippet = action.value;
  } else if (action.mode === 'prefill') {
    insertSnippet = action.value;
    if (action.value === 'rw []') cursorOffset = 4;
  }

  const allowedSet = level.allowedTactics ? new Set(level.allowedTactics) : null;
  const unlockedSet = level.unlockedLemmas ? new Set(level.unlockedLemmas) : null;
  const filteredExamples = entry.examples.filter((example) => {
    if (
      allowedSet &&
      example.requiresTactics &&
      !example.requiresTactics.every((req) => allowedSet.has(req))
    ) {
      return false;
    }
    if (
      unlockedSet &&
      example.requiresLemmas &&
      !example.requiresLemmas.every((req) => unlockedSet.has(req))
    ) {
      return false;
    }
    return true;
  });

  return {
    kind: 'tactic',
    id: tactic,
    title: entry.title ?? tactic,
    signature: entry.signature,
    summary: entry.summary,
    examples: filteredExamples.length > 0 ? filteredExamples : entry.examples.slice(0, 1),
    insertSnippet,
    ...(cursorOffset !== undefined ? { cursorOffset } : {}),
    ...(runSnippet ? { runSnippet } : entry.directRun ? { runSnippet: insertSnippet } : {}),
  };
};

/** 为右侧定理药丸生成极简用法说明书（含正向、反向与显式传参示例）。 */
export const getLemmaInspectorDoc = (
  lemmaName: string,
  reverse: boolean,
  supportsReverse: boolean,
): InventoryInspectorDoc => {
  const doc = getLemmaDoc(lemmaName);
  const forwardCode = buildLemmaRewrite(lemmaName, false);
  const reverseCode = buildLemmaRewrite(lemmaName, true);
  const primaryCode = buildLemmaRewrite(lemmaName, reverse);

  const examples: InventoryDocExample[] = [exUi(forwardCode, 'tacticForwardNote')];

  if (supportsReverse || lemmaName === 'h') {
    examples.push(exUi(reverseCode, 'tacticReverseNote'));
  }

  const vars = extractSignatureVars(doc.sig);
  if (lemmaName !== 'h' && vars.length >= 2) {
    const explicitArgs = vars.join(' ');
    examples.push(exUi(`rw [${lemmaName} ${explicitArgs}]`, 'tacticExplicitNote', explicitArgs));
  }

  return {
    kind: 'lemma',
    id: lemmaName,
    title: lemmaName,
    signature: doc.sig,
    summary: doc.note,
    examples,
    insertSnippet: primaryCode,
    runSnippet: primaryCode,
  };
};

export type LemmaInventoryGroup = {
  readonly key: string;
  readonly label: LocalizedText;
  readonly lemmas: readonly string[];
};

const GROUP_ORDER: ReadonlyArray<{
  readonly key: string;
  readonly match: (name: string) => boolean;
}> = [
  {
    key: 'numerals',
    match: (name) =>
      name === 'h' ||
      /^(?:zero_eq|one_eq|two_eq|three_eq|four_eq|succ_eq_add_one|ne_|zero_ne|succ_ne)/.test(name),
  },
  {
    key: 'add',
    match: (name) => name.includes('add') && !name.includes('mul') && !name.includes('pow'),
  },
  {
    key: 'mul',
    match: (name) => name.includes('mul'),
  },
  {
    key: 'pow',
    match: (name) => name.includes('pow') || name === 'add_sq',
  },
  {
    key: 'le',
    match: (name) => /(?:^|_)le(?:_|$)/.test(name),
  },
  {
    key: 'succ',
    match: (name) => name.includes('succ'),
  },
];

/** 按 NNG4 数学主题对本关已解锁定理做紧凑分组，保留每组内原始解锁顺序。 */
export const groupInventoryLemmas = (lemmas: readonly string[]): LemmaInventoryGroup[] => {
  const buckets = new Map<string, { items: string[] }>();
  for (const lemma of lemmas) {
    const matched = GROUP_ORDER.find((group) => group.match(lemma));
    const key = matched?.key ?? 'other';
    const bucket = buckets.get(key) ?? { items: [] };
    bucket.items.push(lemma);
    buckets.set(key, bucket);
  }

  const orderedKeys = [...GROUP_ORDER.map((g) => g.key), 'other'];
  const groups: LemmaInventoryGroup[] = [];
  for (const key of orderedKeys) {
    const bucket = buckets.get(key);
    if (bucket && bucket.items.length > 0) {
      groups.push({
        key,
        label: localizedAt('gamesUi', `group:${key}`, ''),
        lemmas: bucket.items,
      });
    }
  }
  return groups;
};
