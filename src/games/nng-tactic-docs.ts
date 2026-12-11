/**
 * 自然数游戏（NNG4 风格）战术与定理极简说明书数据与分组辅助：
 * - 为每个允许战术提供签名、一句话说明、2~3 条可直接填入的用法示例及默认模板；
 * - 为任意已解锁定理即时生成正向/反向/显式传参的极简说明书；
 * - 按 NNG4 语义顺序把定理列表分组，便于右侧紧凑药丸网格一屏扫完。
 */
import type { LocalizedText } from '../challenges/challenges';
import { getLemmaDoc } from './nng-lemma-docs';
import type { GameLevelEntry, NngTacticId } from './nng-level-types';
import { buildLemmaRewrite, resolveTacticInventoryAction } from './nng-typewriter';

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

type TacticDocEntry = {
  readonly title?: string;
  readonly signature: string;
  readonly summary: LocalizedText;
  readonly examples: readonly InventoryDocExample[];
  readonly defaultInsert: string;
  readonly cursorOffset?: number;
  readonly directRun?: boolean;
};

const ex = (
  code: string,
  zh: string,
  en: string,
  requires?: Pick<InventoryDocExample, 'requiresTactics' | 'requiresLemmas'>,
): InventoryDocExample => ({
  code,
  note: { zh, en },
  ...(requires ?? {}),
});

const td = (
  signature: string,
  zh: string,
  en: string,
  examples: readonly InventoryDocExample[],
  defaultInsert: string,
  opts?: { title?: string; cursorOffset?: number; directRun?: boolean },
): TacticDocEntry => ({
  ...opts,
  signature,
  summary: { zh, en },
  examples,
  defaultInsert,
});

export const NNG_TACTIC_DOCS: Readonly<Record<NngTacticId, TacticDocEntry>> = {
  rfl: td(
    'rfl',
    '当目标等号两边化简后完全一致时直接证毕。',
    'Closes a goal when both sides of `=` are definitionally equal.',
    [
      ex(
        'rfl',
        '直接结束 `x = x` 或定义等价的等式目标',
        'Closes `x = x` or definitionally equal goals',
      ),
      ex(
        'rw [add_zero]; rfl',
        '先改写化简，再以 `rfl` 收尾',
        'Rewrite first, then finish with `rfl`',
        { requiresTactics: ['rw'], requiresLemmas: ['add_zero'] },
      ),
    ],
    'rfl',
    { directRun: true },
  ),
  rw: td(
    'rw [h₁, h₂, ...]',
    '用已有等式假设或定理把目标中匹配的表达式替换掉。',
    'Rewrites occurrences in the goal using equalities or theorems.',
    [
      ex(
        'rw [h]',
        '正向替换：把等式 `h` 的左边换成右边',
        'Forward: replace LHS of `h` with its RHS',
      ),
      ex(
        'rw [← h]',
        '反向替换：把等式 `h` 的右边换回左边',
        'Reverse: replace RHS of `h` with its LHS',
      ),
      ex(
        'rw [add_comm b c]',
        '显式指定变量：只在 `b + c` 上套用 `add_comm`',
        'Pass explicit args to rewrite `b + c` specifically',
      ),
    ],
    'rw []',
    { cursorOffset: 4 },
  ),
  rw_rev: td(
    'rw [← h]',
    '反向改写：把等式右边替换回左边（也可用上方按钮切换默认方向）。',
    'Reverse rewrite: replace the right-hand side of an equality with its left-hand side.',
    [
      ex(
        'rw [← h]',
        '把目标里的等式 `h` 右侧换回左侧',
        'Replace RHS of `h` with its LHS in the goal',
      ),
      ex(
        'rw [← add_assoc]',
        '反向套用结合律：把 `a + (b + c)` 变回 `(a + b) + c`',
        'Reassociate `a + (b + c)` back into `(a + b) + c`',
      ),
    ],
    'rw [← ]',
    { title: 'rw [← ...]', cursorOffset: 6 },
  ),
  induction: td(
    'induction n with d hd',
    '对自然数变量做数学归纳：拆成 `0`（基例）与 `succ d`（附归纳假设 `hd`）。',
    'Proves a goal by induction on a natural number `n`, creating `0` and `succ d` cases with IH `hd`.',
    [
      ex(
        'induction n with d hd',
        '对变量 `n` 归纳，并把归纳假设命名为 `hd`',
        'Induct on `n`, naming the predecessor `d` and IH `hd`',
      ),
      ex(
        'induction b with d hd',
        '换成目标中的变量 `b` 做归纳（通常挑递归定义在右侧的变量）',
        'Induct on `b` instead (usually the right-hand operand)',
      ),
    ],
    'induction n with d hd',
  ),
  repeat: td(
    'repeat <tactic>',
    '反复执行同一条策略，直到不再匹配为止。',
    'Applies a tactic repeatedly until it can no longer make progress.',
    [
      ex(
        'repeat rw [add_succ]',
        '把所有 `add_succ` 一次性全部展开',
        'Apply `add_succ` as many times as possible',
      ),
      ex('repeat rw [add_zero]', '连续消去所有 `+ 0`', 'Repeatedly eliminate trailing `+ 0`'),
    ],
    'repeat rw []',
    { cursorOffset: 11 },
  ),
  nth_rewrite: td(
    'nth_rewrite k [h]',
    '只改写目标中第 `k` 次出现的匹配项（从 1 开始计数）。',
    'Rewrites only the `k`-th matching occurrence (1-indexed) in the goal.',
    [
      ex(
        'nth_rewrite 2 [add_zero]',
        '只改写第 2 处匹配的 `add_zero`',
        'Rewrite only the 2nd occurrence of `add_zero`',
      ),
      ex(
        'nth_rewrite 1 [← h]',
        '反向改写第 1 处匹配的 `h`',
        'Reverse-rewrite only the 1st occurrence of `h`',
      ),
    ],
    'nth_rewrite 1 []',
    { cursorOffset: 15 },
  ),
  exact: td(
    'exact h',
    '当假设或表达式 `h` 与当前目标完全一致时直接交卷。',
    'Closes the goal when term `h` has the exact type of the target.',
    [
      ex('exact h', '直接使用已有假设 `h` 结束目标', 'Close the goal directly with hypothesis `h`'),
      ex(
        'exact add_comm a b',
        '显式传入参数构造目标等式',
        'Supply explicit arguments to match the goal',
      ),
    ],
    'exact ',
  ),
  apply: td(
    'apply h',
    '用蕴含假设或定理 `h : P → Q` 反向匹配目标 `Q`，把目标化归为前提 `P`。',
    'Matches the conclusion of `h : P → Q` against the goal `Q`, leaving `P` to prove.',
    [
      ex(
        'apply h',
        '把目标化归为蕴含 `h` 的前提条件',
        'Reduce goal `Q` to premise `P` using `h : P → Q`',
      ),
      ex(
        'apply succ_inj',
        '用单射性把 `succ a = succ b` 归约到 `a = b`',
        'Apply `succ_inj` to strip `succ`',
      ),
    ],
    'apply ',
  ),
  intro: td(
    'intro h',
    '遇到 `P → Q` 或 `∀ x, ...` 目标时，把前提或变量引入已知条件区。',
    'Moves a premise from `P → Q` or a variable from `∀ x, ...` into the hypotheses.',
    [
      ex(
        'intro h',
        '把 `P → Q` 中的 `P` 引入为假设 `h`',
        'Introduce hypothesis `h : P` for `P → Q`',
      ),
      ex(
        'intro x hx',
        '一次引入变量 `x` 和条件 `hx`',
        'Introduce both variable `x` and hypothesis `hx`',
      ),
    ],
    'intro h',
  ),
  symm: td(
    'symm',
    '交换当前等式目标 `a = b` 的左右两边，变成 `b = a`。',
    'Flips an equality goal `a = b` into `b = a`.',
    [
      ex('symm', '翻转目标等号左右两侧', 'Swap LHS and RHS of the goal'),
      ex('symm at h', '翻转已知假设 `h` 的等号两侧', 'Swap LHS and RHS of hypothesis `h`'),
    ],
    'symm',
    { directRun: true },
  ),
  cases: td(
    'cases h with ...',
    '对变量、析取 `P ∨ Q` 或存在量词 `∃ x, ...` 做分情况讨论。',
    'Performs case analysis on a variable, disjunction `P ∨ Q`, or existential `∃ x, ...`.',
    [
      ex(
        'cases n with d',
        '把自然数 `n` 分成 `0` 与 `succ d` 两种情况',
        'Split `n` into `0` and `succ d`',
      ),
      ex(
        'cases h with h1 h2',
        '把 `h : P ∨ Q` 拆成 `h1 : P` 与 `h2 : Q` 两支',
        'Split `h : P ∨ Q` into two cases',
      ),
    ],
    'cases n with d',
  ),
  use: td(
    'use x',
    '证明存在量词目标 `∃ c, ...` 时，提供一个具体的见证值 `x`。',
    'Supplies a concrete witness `x` for an existential goal `∃ c, ...`.',
    [
      ex('use 0', '以 `0` 作为存在量词的见证值', 'Provide `0` as the witness'),
      ex('use a + b', '用表达式 `a + b` 作为见证值', 'Provide expression `a + b` as the witness'),
    ],
    'use ',
  ),
  left: td(
    'left',
    '证明析取目标 `P ∨ Q` 时，选择去证左边分支 `P`。',
    'Chooses the left branch `P` when proving `P ∨ Q`.',
    [
      ex('left', '把 `P ∨ Q` 变为只需证 `P`', 'Reduce `P ∨ Q` to proving `P`'),
      ex('left; exact h', '选左支并直接用 `h` 结束', 'Pick left branch and close with `h`'),
    ],
    'left',
    { directRun: true },
  ),
  right: td(
    'right',
    '证明析取目标 `P ∨ Q` 时，选择去证右边分支 `Q`。',
    'Chooses the right branch `Q` when proving `P ∨ Q`.',
    [
      ex('right', '把 `P ∨ Q` 变为只需证 `Q`', 'Reduce `P ∨ Q` to proving `Q`'),
      ex('right; exact h', '选右支并直接用 `h` 结束', 'Pick right branch and close with `h`'),
    ],
    'right',
    { directRun: true },
  ),
  constructor: td(
    'constructor',
    '把合取 `P ∧ Q` 或等价 `P ↔ Q` 目标拆成两个需要分别证明的子目标。',
    'Splits a conjunction `P ∧ Q` or biconditional `P ↔ Q` into two subgoals.',
    [
      ex('constructor', '拆开 `P ∧ Q` 或 `P ↔ Q` 目标', 'Split `P ∧ Q` or `P ↔ Q` into subgoals'),
      ex(
        'constructor <;> intro h',
        '拆开后对两支同时引入假设',
        'Split and introduce hypotheses in both',
      ),
    ],
    'constructor',
    { directRun: true },
  ),
  have: td(
    'have h : P := ...',
    '在当前上下文中声明并证明一个中间结论 `h`，供后续步骤使用。',
    'Introduces an intermediate fact `h : P` into the local context.',
    [
      ex('have h2 := h 1', '把已知前提应用到 `1` 得到新假设 `h2`', 'Specialize `h` to `1` as `h2`'),
      ex(
        'have h2 : a = b := by rfl',
        '显式写出中间结论类型并证明',
        'Declare type of `h2` and prove inline',
      ),
    ],
    'have h2 := ',
  ),
  simp: td(
    'simp [lemmas]',
    '自动使用简化规则与给定引理化简目标。',
    'Automatically simplifies the goal using simp lemmas and optional arguments.',
    [
      ex('simp', '使用默认简化库化简目标', 'Simplify using default simp rules'),
      ex('simp [add_assoc, add_comm]', '指定附带引理参与化简', 'Simplify with additional lemmas'),
    ],
    'simp',
    { directRun: true },
  ),
  simp_add: td(
    'simp_add',
    '算法世界专用：自动用加法结合/交换律化简纯加法等式。',
    'Algorithm world helper: simplifies pure addition equalities automatically.',
    [
      ex('simp_add', '自动重排并化简加法表达式', 'Rearrange and simplify addition expressions'),
      ex(
        'rw [h]; simp_add',
        '先代入假设再用 `simp_add` 收尾',
        'Rewrite with `h`, then finish with `simp_add`',
      ),
    ],
    'simp_add',
    { directRun: true },
  ),
  decide: td(
    'decide',
    '对可判定的具体数值命题（如 `2 + 2 = 4`、`2 ≠ 3`）直接由内核判定证毕。',
    'Closes decidable concrete goals (like `2 + 2 = 4` or `2 ≠ 3`) by computation.',
    [
      ex('decide', '直接判定具体常量等式或不等式', 'Decide a concrete equality or inequality'),
      ex('intro h; decide', '引入假设后交给可判定性求解', 'Introduce and decide'),
    ],
    'decide',
    { directRun: true },
  ),
  trivial: td(
    'trivial',
    '自动尝试 `rfl`、`assumption` 等基础收尾手段解决显然成立的目标。',
    'Attempts simple closers like `rfl` and `assumption` to solve trivial goals.',
    [
      ex('trivial', '关闭 `True` 或显然等价的目标', 'Closes `True` or immediately obvious goals'),
      ex('rw [h]; trivial', '改写后顺手收尾', 'Rewrite and close if trivial'),
    ],
    'trivial',
    { directRun: true },
  ),
  contrapose: td(
    'contrapose!',
    '把 `h : P ⊢ Q` 转成逆否命题 `¬Q → ¬P` 来证（加 `!` 自动化简双重否定）。',
    'Transforms a goal into its contrapositive (`contrapose!` simplifies double negations).',
    [
      ex(
        'contrapose! h',
        '对假设 `h` 取逆否并自动推入否定号',
        'Contrapose using `h` and push negations',
      ),
      ex(
        'contrapose!',
        '把当前蕴含目标转为逆否命题',
        'Convert the current implication to its contrapositive',
      ),
    ],
    'contrapose! ',
  ),
  tauto: td(
    'tauto',
    '自动求解命题逻辑重言式（`∧`、`∨`、`→`、`¬`、`↔`）。',
    'Automatically proves propositional tautologies (`∧`, `∨`, `→`, `¬`, `↔`).',
    [
      ex('tauto', '直接关闭命题逻辑目标', 'Close a propositional logic goal'),
      ex('rw [h]; tauto', '代入改写后由 `tauto` 收尾', 'Rewrite first, then finish with `tauto`'),
    ],
    'tauto',
    { directRun: true },
  ),
  change: td(
    'change <expr>',
    '把当前目标（或假设）改写成定义等价、更直观的形式。',
    'Replaces the goal (or a hypothesis) with a definitionally equal expression.',
    [
      ex(
        'change a + 0 = a',
        '把目标改写为定义等价的表达式',
        'Restate goal in definitionally equal form',
      ),
      ex(
        'change P → False at h',
        '把 `¬P` 显式改写为 `P → False`',
        'Unfold `¬P` into `P → False` in `h`',
      ),
    ],
    'change ',
  ),
  revert: td(
    'revert x',
    '`intro` 的逆操作：把局部变量或假设放回目标，常在 `induction` 前保留一般性。',
    'Inverse of `intro`: moves a variable/hypothesis back into the goal (useful before `induction`).',
    [
      ex('revert b', '先把 `b` 放回目标再对 `a` 归纳', 'Generalize `b` before inducting on `a`'),
      ex('revert h', '把假设 `h` 移回目标变为蕴含前提', 'Move hypothesis `h` back into the goal'),
    ],
    'revert ',
  ),
  exfalso: td(
    'exfalso',
    '爆炸原理：把任意目标改为证明 `False`（当你能从假设推出矛盾时使用）。',
    'Changes any goal to `False` so you can finish by deriving a contradiction.',
    [
      ex('exfalso', '把当前目标改为 `False`', 'Replace current goal with `False`'),
      ex(
        'exfalso; apply h',
        '转为 `False` 后套用否定假设 `h : P → False`',
        'Switch to `False`, then apply `h`',
      ),
    ],
    'exfalso',
    { directRun: true },
  ),
  assumption: td(
    'assumption',
    '在已知条件区里自动找一条与当前目标完全匹配的假设结束证明。',
    'Closes the goal if any hypothesis in context already matches it.',
    [
      ex('assumption', '自动匹配上下文中的同名目标假设', 'Match any hypothesis equal to the goal'),
      ex('intro h; assumption', '引入假设并直接匹配收尾', 'Introduce and close by assumption'),
    ],
    'assumption',
    { directRun: true },
  ),
  contradiction: td(
    'contradiction',
    '当上下文中存在互相矛盾的假设（如 `h : P` 与 `hn : ¬P`，或 `0 = succ n`）时直接证毕。',
    'Closes the goal when the context contains contradictory hypotheses.',
    [
      ex(
        'contradiction',
        '利用上下文中的矛盾直接收尾',
        'Close the goal from contradictory hypotheses',
      ),
      ex(
        'rw [h] at h2; contradiction',
        '先改写暴露矛盾再结束',
        'Rewrite to expose contradiction, then close',
      ),
    ],
    'contradiction',
    { directRun: true },
  ),
  by_contra: td(
    'by_contra h',
    '反证法：假设目标的否定 `h : ¬Goal`，转而推导矛盾 `False`。',
    'Proof by contradiction: assumes `h : ¬Goal` and changes the goal to `False`.',
    [
      ex(
        'by_contra h',
        '假设目标不成立（记作 `h`），去推 `False`',
        'Assume negation `h` and prove `False`',
      ),
      ex(
        'by_contra h; exact h1 h',
        '反证并直接与已有前提矛盾',
        'Assume negation and contradict `h1`',
      ),
    ],
    'by_contra h',
  ),
  rcases: td(
    'rcases h with ⟨a, b⟩',
    '递归拆解合取、析取或存在量词假设，一步取出内部成分。',
    'Recursively destructures conjunctions, disjunctions, or existentials in one step.',
    [
      ex('rcases h with ⟨h1, h2⟩', '拆开 `P ∧ Q` 或 `∃ x, P x`', 'Unpack `P ∧ Q` or `∃ x, P x`'),
      ex('rcases h with h1 | h2', '把 `P ∨ Q` 拆成两个分支', 'Split `P ∨ Q` into two branches'),
    ],
    'rcases h with ⟨a, b⟩',
  ),
  ring: td(
    'ring',
    '自动验证交换半环/环上的多项式恒等式。',
    'Automatically proves polynomial identities in commutative (semi)rings.',
    [
      ex('ring', '自动展开并对比多项式等式', 'Expand and match polynomial equality'),
      ex('rw [h]; ring', '代入假设后由 `ring` 收尾', 'Substitute `h`, then close with `ring`'),
    ],
    'ring',
    { directRun: true },
  ),
  xyzzy: td(
    'xyzzy',
    'NNG4 彩蛋战术，演示隐藏战术的存在。',
    'NNG4 easter-egg tactic demonstrating hidden tactics.',
    [ex('xyzzy', '调用 NNG4 彩蛋指令', 'Invoke the NNG4 easter-egg tactic')],
    'xyzzy',
    { directRun: true },
  ),
  funext: td(
    'funext x',
    '函数外延性：要证明两个函数相等 `f = g`，只需证对任意 `x` 有 `f x = g x`。',
    'Function extensionality: reduces `f = g` to `f x = g x` for an arbitrary `x`.',
    [
      ex('funext x', '引入任意元素 `x`，转为逐点相等', 'Introduce `x` to prove pointwise equality'),
      ex('funext x; rfl', '展开后逐点相等直接收尾', 'Pointwise equality closed by `rfl`'),
    ],
    'funext x',
  ),
  propext: td(
    'propext',
    '命题外延性：证明两个命题相等 `P = Q` 时，转为证明双向等价 `P ↔ Q`。',
    'Propositional extensionality: reduces `P = Q` to `P ↔ Q`.',
    [
      ex('apply propext', '把集合/命题等式归约成 `↔`', 'Reduce equality of propositions to `↔`'),
      ex(
        'funext x; apply propext',
        '集合论常见起手：逐元素证明 `x ∈ A ↔ x ∈ B`',
        'Standard set equality opening',
      ),
    ],
    'apply propext',
  ),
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

  const examples: InventoryDocExample[] = [
    ex(
      forwardCode,
      '正向替换：把目标中匹配等式左边的部分换成右边',
      'Forward: replace the left-hand side with the right-hand side',
    ),
  ];

  if (supportsReverse || lemmaName === 'h') {
    examples.push(
      ex(
        reverseCode,
        '反向替换：把目标中匹配等式右边的部分换回左边',
        'Reverse: replace the right-hand side back with the left-hand side',
      ),
    );
  }

  const vars = extractSignatureVars(doc.sig);
  if (lemmaName !== 'h' && vars.length >= 2) {
    const explicitArgs = vars.join(' ');
    examples.push(
      ex(
        `rw [${lemmaName} ${explicitArgs}]`,
        `显式指定变量：精确作用于 \`${explicitArgs}\` 对应的子项`,
        `Pass explicit variables to target \`${explicitArgs}\` specifically`,
      ),
    );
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
  readonly label: LocalizedText;
  readonly match: (name: string) => boolean;
}> = [
  {
    key: 'numerals',
    label: { zh: '基础与数字', en: 'Basics & 0/1/2' },
    match: (name) =>
      name === 'h' ||
      /^(?:zero_eq|one_eq|two_eq|three_eq|four_eq|succ_eq_add_one|ne_|zero_ne|succ_ne)/.test(name),
  },
  {
    key: 'add',
    label: { zh: '加法 (+)', en: 'Addition (+)' },
    match: (name) => name.includes('add') && !name.includes('mul') && !name.includes('pow'),
  },
  {
    key: 'mul',
    label: { zh: '乘法 (×)', en: 'Multiplication (×)' },
    match: (name) => name.includes('mul'),
  },
  {
    key: 'pow',
    label: { zh: '乘方 (^)', en: 'Powers (^)' },
    match: (name) => name.includes('pow') || name === 'add_sq',
  },
  {
    key: 'le',
    label: { zh: '不等式 (≤)', en: 'Inequalities (≤)' },
    match: (name) => /(?:^|_)le(?:_|$)/.test(name),
  },
  {
    key: 'succ',
    label: { zh: '后继 (succ)', en: 'Successor (succ)' },
    match: (name) => name.includes('succ'),
  },
];

/** 按 NNG4 数学主题对本关已解锁定理做紧凑分组，保留每组内原始解锁顺序。 */
export const groupInventoryLemmas = (lemmas: readonly string[]): LemmaInventoryGroup[] => {
  const buckets = new Map<string, { label: LocalizedText; items: string[] }>();
  for (const lemma of lemmas) {
    const matched = GROUP_ORDER.find((group) => group.match(lemma));
    const key = matched?.key ?? 'other';
    const label = matched?.label ?? { zh: '其他定理', en: 'Other Theorems' };
    const bucket = buckets.get(key) ?? { label, items: [] };
    bucket.items.push(lemma);
    buckets.set(key, bucket);
  }

  const orderedKeys = [...GROUP_ORDER.map((g) => g.key), 'other'];
  const groups: LemmaInventoryGroup[] = [];
  for (const key of orderedKeys) {
    const bucket = buckets.get(key);
    if (bucket && bucket.items.length > 0) {
      groups.push({ key, label: bucket.label, lemmas: bucket.items });
    }
  }
  return groups;
};
