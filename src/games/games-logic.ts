/**
 * 命题与谓词逻辑游戏（Logic Game，纯 Lean 4.36.0 Init）。
 *
 * 三大世界 × 六关：自然演绎、否定与反证、全称与存在量词。
 * 所有定理均在真实 Lean 4.36.0 内核下零错误、零 sorry 通过。
 */
import {
  buildGameLevel,
  buildGamePrelude,
  gameHint,
  gameText,
  gameWorld,
  LOGIC_BASE_PRELUDE,
  type GameLevel,
  type GameLevelInput,
  type GameWorld,
} from './nng-prelude-extended';

const LOGIC_TACTICS = [
  'intro',
  'exact',
  'apply',
  'cases',
  'constructor',
  'trivial',
  'rfl',
] as const;

const logicLevel = (input: Omit<GameLevelInput, 'game'>): GameLevel =>
  buildGameLevel({ ...input, game: 'logic' });

export const LOGIC_WORLDS: readonly GameWorld[] = [
  gameWorld({
    id: 'logic-natural',
    game: 'logic',
    order: 1,
    badge: 'LOGIC 01 · NATURAL',
    title: gameText('自然演绎入门', 'Natural Deduction'),
    subtitle: gameText(
      '合取、析取与蕴含的引入和消去。',
      'Introduction and elimination for and, or and implication.',
    ),
    summary: gameText(
      '这一世界只用命题逻辑最基本的规则：怎样引入与消去 `∧`、`∨`、`→`。每一步都对应构造子或模式匹配。',
      'This world uses only the basic rules of propositional logic: how to introduce and eliminate `∧`, `∨` and `→`. Each step maps to a constructor or a case split.',
    ),
  }),
  gameWorld({
    id: 'logic-negation',
    game: 'logic',
    order: 2,
    badge: 'LOGIC 02 · NEGATION',
    title: gameText('否定与反证', 'Negation and Contradiction'),
    subtitle: gameText(
      '从矛盾出发，或借助排中律。',
      'Reason from contradiction or use excluded middle.',
    ),
    summary: gameText(
      '否定 `¬ p` 就是 `p → False`。这一世界练习逆否、双重否定、矛盾消去与经典反证法，并引入排中律。',
      'Negation `¬ p` is `p → False`. This world practises contraposition, double negation, explosion and classical proof by contradiction, then introduces excluded middle.',
    ),
  }),
  gameWorld({
    id: 'logic-quantifiers',
    game: 'logic',
    order: 3,
    badge: 'LOGIC 03 · QUANTIFIERS',
    title: gameText('全称与存在', 'Universal and Existential'),
    subtitle: gameText(
      '在 `∀` 与 `∃` 之间安全地搬运证明。',
      'Move proofs safely between `∀` and `∃`.',
    ),
    summary: gameText(
      '全称量词对应“任意给定一个元素”，存在量词对应“提供一个见证”。这一世界练习量词的引入、消去与嵌套转换。',
      'A universal quantifier says “for any given element”; an existential says “provide a witness”. This world practises introduction, elimination and nested conversions.',
    ),
  }),
];

export const LOGIC_LEVELS: readonly GameLevel[] = [
  logicLevel({
    slug: 'logic-and-comm',
    world: 'logic-natural',
    order: 1,
    theoremName: 'logic_and_comm',
    title: gameText('合取交换律', 'Commutativity of conjunction'),
    story: gameText(
      '已知 `p ∧ q`，要构造 `q ∧ p`。合取的假设可以分别取出左右两个分量。',
      'Given `p ∧ q`, construct `q ∧ p`. A conjunction hypothesis exposes both components.',
    ),
    goalPreview: 'h : p ∧ q\n⊢ q ∧ p',
    hints: [
      gameHint('用 `intro h` 引入合取假设。', 'Introduce the conjunction with `intro h`.'),
      gameHint('用 `⟨h.2, h.1⟩` 交换两个分量。', 'Swap the components with `⟨h.2, h.1⟩`.', true),
    ],
    statement: 'theorem logic_and_comm (p q : Prop) : p ∧ q → q ∧ p',
    proof: 'intro h\nexact ⟨h.2, h.1⟩',
    conclusion: gameText('合取不关心书写顺序。', 'Conjunction ignores written order.'),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-and-assoc',
    world: 'logic-natural',
    order: 2,
    theoremName: 'logic_and_assoc',
    title: gameText('合取结合律', 'Associativity of conjunction'),
    story: gameText(
      '`(p ∧ q) ∧ r` 与 `p ∧ (q ∧ r)` 携带同样的信息，只是括号位置不同。',
      '`(p ∧ q) ∧ r` and `p ∧ (q ∧ r)` carry the same information with different parentheses.',
    ),
    goalPreview: 'h : (p ∧ q) ∧ r\n⊢ p ∧ q ∧ r',
    hints: [
      gameHint('`h.1` 本身又是 `p ∧ q`。', '`h.1` is itself `p ∧ q`.'),
      gameHint(
        '继续用 `.1` 与 `.2` 取到 `p`、`q`、`r`。',
        'Keep using `.1` and `.2` to reach `p`, `q` and `r`.',
        true,
      ),
    ],
    statement: 'theorem logic_and_assoc (p q r : Prop) : (p ∧ q) ∧ r → p ∧ q ∧ r',
    proof: 'intro h\nexact ⟨h.1.1, h.1.2, h.2⟩',
    conclusion: gameText('合取可以按任意方式重新结合。', 'Conjunction can be regrouped freely.'),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-or-comm',
    world: 'logic-natural',
    order: 3,
    theoremName: 'logic_or_comm',
    title: gameText('析取交换律', 'Commutativity of disjunction'),
    story: gameText(
      '析取假设必须分类讨论：来自左边就送到右边，来自右边就送到左边。',
      'A disjunction hypothesis must be split: send a left proof to the right, and a right proof to the left.',
    ),
    goalPreview: 'h : p ∨ q\n⊢ q ∨ p',
    hints: [
      gameHint('对 `h` 做 `cases`，得到两个分支。', '`cases` on `h` to obtain two branches.'),
      gameHint(
        '左分支用 `Or.inr`，右分支用 `Or.inl`。',
        'Use `Or.inr` for the left branch and `Or.inl` for the right branch.',
        true,
      ),
    ],
    statement: 'theorem logic_or_comm (p q : Prop) : p ∨ q → q ∨ p',
    proof: 'intro h\ncases h with\n| inl hp => exact Or.inr hp\n| inr hq => exact Or.inl hq',
    conclusion: gameText('析取同样不关心左右顺序。', 'Disjunction also ignores left-right order.'),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-imp-apply',
    world: 'logic-natural',
    order: 4,
    theoremName: 'logic_imp_apply',
    title: gameText('蕴含消去', 'Implication elimination'),
    story: gameText(
      '若手里有 `p → q` 与 `p`，那么直接应用函数即可得到 `q`。',
      'If you hold `p → q` and `p`, applying the function directly yields `q`.',
    ),
    goalPreview: 'h : p → q\nhp : p\n⊢ q',
    hints: [
      gameHint('蕴含在 Lean 中就是函数类型。', 'An implication is just a function type in Lean.'),
      gameHint('把 `hp` 作为参数传给 `h`。', 'Pass `hp` as an argument to `h`.', true),
    ],
    statement: 'theorem logic_imp_apply (p q : Prop) (h : p → q) (hp : p) : q',
    proof: 'exact h hp',
    conclusion: gameText('这就是逻辑中的肯定前件式。', 'This is modus ponens.'),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-imp-trans',
    world: 'logic-natural',
    order: 5,
    theoremName: 'logic_imp_trans',
    title: gameText('蕴含传递', 'Transitivity of implication'),
    story: gameText(
      '由 `p → q` 与 `q → r` 得到 `p → r`：先引入 `p`，再依次应用两个蕴含。',
      'From `p → q` and `q → r` obtain `p → r`: introduce `p`, then apply both implications in turn.',
    ),
    goalPreview: 'h1 : q → r\nh2 : p → q\n⊢ p → r',
    hints: [
      gameHint(
        '目标本身是函数，先 `intro hp`。',
        'The goal is itself a function; start with `intro hp`.',
      ),
      gameHint('组合 `h1 (h2 hp)`。', 'Compose as `h1 (h2 hp)`.', true),
    ],
    statement: 'theorem logic_imp_trans (p q r : Prop) (h1 : q → r) (h2 : p → q) : p → r',
    proof: 'intro hp\nexact h1 (h2 hp)',
    conclusion: gameText('蕴含可以像函数一样复合。', 'Implications compose like functions.'),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-curry',
    world: 'logic-natural',
    order: 6,
    theoremName: 'logic_curry',
    title: gameText('柯里化', 'Currying'),
    story: gameText(
      '`p ∧ q → r` 与 `p → q → r` 等价：把一对证据拆成两步给出。',
      '`p ∧ q → r` is equivalent to `p → q → r`: split a pair of proofs into two steps.',
    ),
    goalPreview: 'h : p ∧ q → r\n⊢ p → q → r',
    hints: [
      gameHint('依次 `intro h hp hq`。', 'Introduce `h`, `hp` and `hq` in turn.'),
      gameHint('把 `⟨hp, hq⟩` 交给 `h`。', 'Pass `⟨hp, hq⟩` to `h`.', true),
    ],
    statement: 'theorem logic_curry (p q r : Prop) : (p ∧ q → r) → p → q → r',
    proof: 'intro h hp hq\nexact h ⟨hp, hq⟩',
    conclusion: gameText(
      '合取前提与分步前提可以互相转换。',
      'A conjunctive premise and a curried premise are interchangeable.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-modus-tollens',
    world: 'logic-negation',
    order: 1,
    theoremName: 'logic_modus_tollens',
    title: gameText('逆否推理', 'Modus tollens'),
    story: gameText(
      '若 `p` 蕴含 `q`，而 `q` 为假，那么 `p` 也不能为真。',
      'If `p` implies `q` and `q` is false, then `p` cannot be true.',
    ),
    goalPreview: 'h1 : p → q\nh2 : ¬ q\n⊢ ¬ p',
    hints: [
      gameHint(
        '`¬ p` 就是 `p → False`，先 `intro hp`。',
        '`¬ p` is `p → False`; start with `intro hp`.',
      ),
      gameHint('把 `h1 hp` 交给 `h2`。', 'Feed `h1 hp` to `h2`.', true),
    ],
    statement: 'theorem logic_modus_tollens (p q : Prop) (h1 : p → q) (h2 : ¬ q) : ¬ p',
    proof: 'intro hp\nexact h2 (h1 hp)',
    conclusion: gameText(
      '这就是逆否命题的推理形式。',
      'This is reasoning with the contrapositive.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-double-neg-intro',
    world: 'logic-negation',
    order: 2,
    theoremName: 'logic_double_neg_intro',
    title: gameText('双重否定引入', 'Double negation introduction'),
    story: gameText(
      '由 `p` 可以推出 `¬¬p`：假设 `¬p`，再与已知的 `p` 冲突。',
      'From `p` derive `¬¬p`: assume `¬p` and contradict the known `p`.',
    ),
    goalPreview: 'hp : p\n⊢ ¬ ¬ p',
    hints: [
      gameHint('先 `intro hnp`。', 'Start with `intro hnp`.'),
      gameHint('把 `hp` 交给 `hnp`。', 'Apply `hnp` to `hp`.', true),
    ],
    statement: 'theorem logic_double_neg_intro (p : Prop) (hp : p) : ¬ ¬ p',
    proof: 'intro hnp\nexact hnp hp',
    conclusion: gameText(
      '肯定命题总能推出它的双重否定。',
      'A positive proposition always implies its double negation.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-absurd',
    world: 'logic-negation',
    order: 3,
    theoremName: 'logic_absurd',
    title: gameText('矛盾消去', 'Explosion from contradiction'),
    story: gameText(
      '同时拥有 `p` 与 `¬p` 时，可以推出任何命题 `q`。',
      'Holding both `p` and `¬p` lets you derive any proposition `q`.',
    ),
    goalPreview: 'hp : p\nhnp : ¬ p\n⊢ q',
    hints: [
      gameHint('先观察 `hnp` 的类型。', 'Inspect the type of `hnp` first.'),
      gameHint(
        '`exact absurd hp hnp` 直接得到目标。',
        '`exact absurd hp hnp` closes the goal directly.',
        true,
      ),
    ],
    statement: 'theorem logic_absurd (p q : Prop) (hp : p) (hnp : ¬ p) : q',
    proof: 'exact absurd hp hnp',
    conclusion: gameText('矛盾可以推出一切。', 'A contradiction implies anything.'),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-excluded-middle',
    world: 'logic-negation',
    order: 4,
    theoremName: 'logic_excluded_middle',
    title: gameText('排中律', 'Excluded middle'),
    story: gameText(
      '经典逻辑接受 `p ∨ ¬p`。Lean 的 Init 已经提供了 `Classical.em`。',
      'Classical logic accepts `p ∨ ¬p`. Lean Init already provides `Classical.em`.',
    ),
    goalPreview: '⊢ p ∨ ¬ p',
    hints: [
      gameHint(
        '这是经典公理，不需要自己构造。',
        'This is a classical axiom; no manual construction is needed.',
      ),
      gameHint('使用 `exact Classical.em p` 即可。', 'Use `exact Classical.em p`.', true),
    ],
    statement: 'theorem logic_excluded_middle (p : Prop) : p ∨ ¬ p',
    proof: 'exact Classical.em p',
    conclusion: gameText(
      '排中律是经典推理的核心工具。',
      'Excluded middle is the core tool of classical reasoning.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-by-contra',
    world: 'logic-negation',
    order: 5,
    theoremName: 'logic_by_contra',
    title: gameText('反证法', 'Proof by contradiction'),
    story: gameText(
      '若要证明 `p`，可以假设 `¬p` 并导出矛盾，这就是 `Classical.byContradiction`。',
      'To prove `p`, assume `¬p` and derive a contradiction; this is `Classical.byContradiction`.',
    ),
    goalPreview: 'h : ¬ p → False\n⊢ p',
    hints: [
      gameHint(
        '`h` 正好是反证法需要的函数。',
        '`h` is exactly the function proof by contradiction needs.',
      ),
      gameHint(
        '使用 `exact Classical.byContradiction h`。',
        'Use `exact Classical.byContradiction h`.',
        true,
      ),
    ],
    statement: 'theorem logic_by_contra (p : Prop) (h : ¬ p → False) : p',
    proof: 'exact Classical.byContradiction h',
    conclusion: gameText(
      '反证法把否定假设变成肯定结论。',
      'Proof by contradiction turns a negative hypothesis into a positive conclusion.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-not-or',
    world: 'logic-negation',
    order: 6,
    theoremName: 'logic_not_or',
    title: gameText('否定析取等价于合取否定', 'Negating a disjunction yields both negations'),
    story: gameText(
      '若 `p ∨ q` 整体不成立，那么 `p` 与 `q` 分别都不成立。',
      'If `p ∨ q` fails as a whole, then `p` and `q` each fail.',
    ),
    goalPreview: 'h : ¬ (p ∨ q)\n⊢ ¬ p ∧ ¬ q',
    hints: [
      gameHint(
        '目标是合取，分别构造两个否定。',
        'The goal is a conjunction; build both negations.',
      ),
      gameHint(
        '左否定把 `Or.inl` 喂给 `h`，右否定把 `Or.inr` 喂给 `h`。',
        'The left negation feeds `Or.inl` to `h`; the right feeds `Or.inr`.',
        true,
      ),
    ],
    statement: 'theorem logic_not_or (p q : Prop) : ¬ (p ∨ q) → ¬ p ∧ ¬ q',
    proof: 'intro h\nexact ⟨fun hp => h (Or.inl hp), fun hq => h (Or.inr hq)⟩',
    conclusion: gameText(
      '德摩根律在命题逻辑中的一条形式。',
      'One propositional form of De Morgan law.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-forall-apply',
    world: 'logic-quantifiers',
    order: 1,
    theoremName: 'logic_forall_apply',
    title: gameText('全称消去', 'Universal elimination'),
    story: gameText(
      '全称假设 `∀ x, p x` 可以应用到任意具体元素 `a` 上。',
      'A universal hypothesis `∀ x, p x` can be applied to any concrete element `a`.',
    ),
    goalPreview: 'h : ∀ x, p x\na : α\n⊢ p a',
    hints: [
      gameHint(
        '全称量词在 Lean 中就是依赖函数。',
        'A universal quantifier is a dependent function in Lean.',
      ),
      gameHint('把 `a` 作为参数传给 `h`。', 'Pass `a` as an argument to `h`.', true),
    ],
    statement: 'theorem logic_forall_apply {α : Type} (p : α → Prop) (h : ∀ x, p x) (a : α) : p a',
    proof: 'exact h a',
    conclusion: gameText(
      '全称实例化是最常用的量词规则。',
      'Universal instantiation is the most common quantifier rule.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-exists-intro',
    world: 'logic-quantifiers',
    order: 2,
    theoremName: 'logic_exists_intro',
    title: gameText('存在引入', 'Existential introduction'),
    story: gameText(
      '要证明 `∃ x, p x`，只需给出一个见证 `a` 以及 `p a` 的证明。',
      'To prove `∃ x, p x`, provide a witness `a` together with a proof of `p a`.',
    ),
    goalPreview: 'a : α\nha : p a\n⊢ ∃ x, p x',
    hints: [
      gameHint(
        '存在证明是一个对：见证与性质证明。',
        'An existential proof is a pair: witness and property proof.',
      ),
      gameHint('用 `⟨a, ha⟩`。', 'Use `⟨a, ha⟩`.', true),
    ],
    statement: 'theorem logic_exists_intro {α : Type} (p : α → Prop) (a : α) (ha : p a) : ∃ x, p x',
    proof: 'exact ⟨a, ha⟩',
    conclusion: gameText(
      '提供一个有效见证就足以证明存在。',
      'A valid witness suffices to prove existence.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-exists-elim',
    world: 'logic-quantifiers',
    order: 3,
    theoremName: 'logic_exists_elim',
    title: gameText('存在消去', 'Existential elimination'),
    story: gameText(
      '若已知 `∃ x, p x`，且对所有 `x` 都能从 `p x` 推出 `q`，那么 `q` 成立。',
      'If `∃ x, p x` holds and every `x` with `p x` yields `q`, then `q` holds.',
    ),
    goalPreview: 'h : ∃ x, p x\nh2 : ∀ x, p x → q\n⊢ q',
    hints: [
      gameHint(
        '存在证明可以直接调用 `Exists.elim`。',
        'An existential proof can call `Exists.elim` directly.',
      ),
      gameHint('使用 `exact h.elim h2`。', 'Use `exact h.elim h2`.', true),
    ],
    statement:
      'theorem logic_exists_elim {α : Type} (p : α → Prop) (q : Prop) (h : ∃ x, p x) (h2 : ∀ x, p x → q) : q',
    proof: 'exact h.elim h2',
    conclusion: gameText(
      '存在消去把见证交给一个统一处理函数。',
      'Existential elimination hands the witness to a uniform handler.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-forall-and',
    world: 'logic-quantifiers',
    order: 4,
    theoremName: 'logic_forall_and',
    title: gameText('全称分配合取', 'Universal distributes over conjunction'),
    story: gameText(
      '若对每个 `x` 都有 `p x ∧ q x`，那么可以分别得到两个全称命题。',
      'If every `x` satisfies `p x ∧ q x`, then the two universal statements hold separately.',
    ),
    goalPreview: 'h : ∀ x, p x ∧ q x\n⊢ (∀ x, p x) ∧ (∀ x, q x)',
    hints: [
      gameHint(
        '目标是合取，分别构造两个全称函数。',
        'The goal is a conjunction; build two universal functions.',
      ),
      gameHint(
        '两个分量分别是 `fun x => (h x).1` 与 `fun x => (h x).2`。',
        'The components are `fun x => (h x).1` and `fun x => (h x).2`.',
        true,
      ),
    ],
    statement:
      'theorem logic_forall_and {α : Type} (p q : α → Prop) : (∀ x, p x ∧ q x) → (∀ x, p x) ∧ (∀ x, q x)',
    proof: 'intro h\nexact ⟨fun x => (h x).1, fun x => (h x).2⟩',
    conclusion: gameText(
      '全称量词可以逐分量穿过合取。',
      'A universal quantifier distributes componentwise through conjunction.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-exists-or',
    world: 'logic-quantifiers',
    order: 5,
    theoremName: 'logic_exists_or',
    title: gameText('存在分配析取', 'Existential distributes over disjunction'),
    story: gameText(
      '若存在某个 `x` 满足 `p x ∨ q x`，那么要么存在满足 `p` 的元素，要么存在满足 `q` 的元素。',
      'If some `x` satisfies `p x ∨ q x`, then either some element satisfies `p` or some element satisfies `q`.',
    ),
    goalPreview: 'h : ∃ x, p x ∨ q x\n⊢ (∃ x, p x) ∨ (∃ x, q x)',
    hints: [
      gameHint(
        '先对存在假设做 `Exists.elim` 取出见证。',
        'First use `Exists.elim` to extract the witness.',
      ),
      gameHint(
        '再对 `p a ∨ q a` 做析取消去，分别构造左右存在命题。',
        'Then eliminate the disjunction and build the left or right existential.',
        true,
      ),
    ],
    statement:
      'theorem logic_exists_or {α : Type} (p q : α → Prop) : (∃ x, p x ∨ q x) → (∃ x, p x) ∨ (∃ x, q x)',
    proof:
      'intro h\nexact h.elim (fun a ha => ha.elim (fun hp => Or.inl ⟨a, hp⟩) (fun hq => Or.inr ⟨a, hq⟩))',
    conclusion: gameText(
      '存在量词可以穿过析取，但见证会分到不同分支。',
      'Existential distributes through disjunction, with the witness split across branches.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
  logicLevel({
    slug: 'logic-forall-imp',
    world: 'logic-quantifiers',
    order: 6,
    theoremName: 'logic_forall_imp',
    title: gameText('全称蕴含应用', 'Applying a universal implication'),
    story: gameText(
      '若每个 `x` 都满足 `p x → q x`，且每个 `x` 都满足 `p x`，那么每个 `x` 都满足 `q x`。',
      'If every `x` satisfies `p x → q x` and every `x` satisfies `p x`, then every `x` satisfies `q x`.',
    ),
    goalPreview: 'h : ∀ x, p x → q x\nhp : ∀ x, p x\n⊢ ∀ x, q x',
    hints: [
      gameHint('目标是全称命题，先 `intro x`。', 'The goal is universal; start with `intro x`.'),
      gameHint('把 `hp x` 交给 `h x`。', 'Feed `hp x` to `h x`.', true),
    ],
    statement:
      'theorem logic_forall_imp {α : Type} (p q : α → Prop) (h : ∀ x, p x → q x) (hp : ∀ x, p x) : ∀ x, q x',
    proof: 'intro x\nexact h x (hp x)',
    conclusion: gameText(
      '逻辑游戏完成！你已经走完自然演绎、经典否定与量词转换。',
      'Logic Game complete! You have covered natural deduction, classical negation and quantifier conversions.',
    ),
    allowedTactics: LOGIC_TACTICS,
  }),
];

export const buildLogicLevelPrelude = (levelSlug: string): string =>
  buildGamePrelude(LOGIC_BASE_PRELUDE, LOGIC_LEVELS, levelSlug);
