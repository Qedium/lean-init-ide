/**
 * 集合论游戏（Set Theory Game，纯 Lean 4.36.0 Init）。
 *
 * 四大世界 × 六关：集合与包含、并交补、德摩根律与差集、幂集与单调性。
 * 所有定理均在真实 Lean 4.36.0 内核下零错误、零 sorry 通过。
 */
import {
  buildGameLevel,
  buildGamePrelude,
  gameHint,
  gameText,
  gameWorld,
  SET_THEORY_BASE_PRELUDE,
  type GameLevel,
  type GameLevelInput,
  type GameWorld,
} from './nng-prelude-extended';

const STG_TACTICS = [
  'intro',
  'exact',
  'apply',
  'cases',
  'constructor',
  'funext',
  'propext',
  'trivial',
  'rfl',
] as const;

const stgLevel = (input: Omit<GameLevelInput, 'game'>): GameLevel =>
  buildGameLevel({ ...input, game: 'set-theory' });

export const SET_THEORY_WORLDS: readonly GameWorld[] = [
  gameWorld({
    id: 'stg-basics',
    game: 'set-theory',
    order: 1,
    badge: 'STG 01 · BASICS',
    title: gameText('集合与包含', 'Sets and Subsets'),
    subtitle: gameText(
      '从空集、全集与包含关系开始。',
      'Start from empty, universal sets and inclusion.',
    ),
    summary: gameText(
      '把集合看成类型上的谓词：`MySet α` 就是 `α → Prop`。这一世界练习最基础的空集、全集与包含关系，为后面的集合运算打好基础。',
      'View a set as a predicate on a type: `MySet α` is `α → Prop`. This world practises empty and universal sets plus basic inclusion facts.',
    ),
  }),
  gameWorld({
    id: 'stg-operations',
    game: 'set-theory',
    order: 2,
    badge: 'STG 02 · OPERATIONS',
    title: gameText('并、交与补', 'Union, Intersection and Complement'),
    subtitle: gameText(
      '学习集合运算的引入与交换律。',
      'Learn introduction rules and commutative laws.',
    ),
    summary: gameText(
      '并集对应析取，交集对应合取。用 `Or.inl`、`Or.inr` 与构造子证明成员关系，再用函数外延与命题外延证明集合相等。',
      'Union is disjunction and intersection is conjunction. Use `Or.inl`, `Or.inr` and constructors for membership, then extensionality for set equality.',
    ),
  }),
  gameWorld({
    id: 'stg-demorgan',
    game: 'set-theory',
    order: 3,
    badge: 'STG 03 · DE MORGAN',
    title: gameText('德摩根律与差集', 'De Morgan Laws and Set Difference'),
    subtitle: gameText(
      '补集、差集与经典逻辑的分支。',
      'Complements, differences and classical case splits.',
    ),
    summary: gameText(
      '德摩根律把补集与并交互相转换；差集则记录“属于前者但不属于后者”的元素。必要时用 `Classical.em` 对成员关系分类讨论。',
      'De Morgan laws swap complement with union and intersection; set difference keeps elements of the first set outside the second. Use `Classical.em` when a case split is needed.',
    ),
  }),
  gameWorld({
    id: 'stg-powerset',
    game: 'set-theory',
    order: 4,
    badge: 'STG 04 · POWERSET',
    title: gameText('幂集与单调性', 'Powerset and Monotonicity'),
    subtitle: gameText('把子集本身当作元素。', 'Treat subsets themselves as elements.'),
    summary: gameText(
      '幂集 `powerset s` 收集 `s` 的所有子集；成员关系恰好就是包含关系。最后一世界练习幂集的单调性与交运算。',
      'The powerset `powerset s` collects all subsets of `s`; membership is exactly inclusion. This world practises monotonicity and intersections of powersets.',
    ),
  }),
];

export const SET_THEORY_LEVELS: readonly GameLevel[] = [
  stgLevel({
    slug: 'stg-empty-subset',
    world: 'stg-basics',
    order: 1,
    theoremName: 'stg_empty_subset',
    title: gameText('空集是任何集合的子集', 'The empty set is a subset of every set'),
    story: gameText(
      '`MySet.empty` 是恒为假的谓词。要证明它包含于任意集合 `s`，只需说明空集中的元素不可能存在。',
      '`MySet.empty` is the constantly false predicate. To show it is contained in any set `s`, eliminate the impossible membership hypothesis.',
    ),
    goalPreview: 'α : Type\ns : MySet α\nhx : MySet.empty x\n⊢ s x',
    hints: [
      gameHint(
        '先用 `intro x hx` 引入任意元素与空集成员假设。',
        'Start with `intro x hx` to introduce an arbitrary element and the empty-membership hypothesis.',
      ),
      gameHint(
        '`MySet.empty x` 的定义就是 `False`，因此可以用 `exact False.elim hx` 结束。',
        '`MySet.empty x` is definitionally `False`, so finish with `exact False.elim hx`.',
        true,
      ),
    ],
    statement: 'theorem stg_empty_subset {α : Type} (s : MySet α) : MySet.subset MySet.empty s',
    proof: 'intro x hx\nexact False.elim hx',
    conclusion: gameText(
      '空集是最小的集合。记住：成员假设本身就是 `False`，可以直接消去。',
      'The empty set is the smallest set. The membership hypothesis is itself `False`, so it can be eliminated directly.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-subset-refl',
    world: 'stg-basics',
    order: 2,
    theoremName: 'stg_subset_refl',
    title: gameText('包含关系具有自反性', 'Inclusion is reflexive'),
    story: gameText(
      '`MySet.subset s t` 的定义是逐元素蕴含。对 `s ⊆ s` 来说，同一个成员证明既可以是前提也可以是结论。',
      '`MySet.subset s t` is a pointwise implication. For `s ⊆ s`, the same membership proof serves as both premise and conclusion.',
    ),
    goalPreview: 'α : Type\ns : MySet α\nx : α\nhx : s x\n⊢ s x',
    hints: [
      gameHint('先 `intro x hx` 展开包含关系。', 'First unfold inclusion with `intro x hx`.'),
      gameHint(
        '查看目标与假设，直接 `exact hx` 即可。',
        'Inspect the goal and hypothesis, then close it with `exact hx`.',
        true,
      ),
    ],
    statement: 'theorem stg_subset_refl {α : Type} (s : MySet α) : MySet.subset s s',
    proof: 'intro x hx\nexact hx',
    conclusion: gameText(
      '包含关系是一个预序：自反且传递。下一关证明传递性。',
      'Inclusion is a preorder: reflexive and transitive. The next level proves transitivity.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-subset-trans',
    world: 'stg-basics',
    order: 3,
    theoremName: 'stg_subset_trans',
    title: gameText('包含关系具有传递性', 'Inclusion is transitive'),
    story: gameText(
      '已知 `s ⊆ t` 与 `t ⊆ u`，要证明 `s ⊆ u`。把一个 `s` 的元素先送进 `t`，再送进 `u`。',
      'Given `s ⊆ t` and `t ⊆ u`, prove `s ⊆ u` by sending an element of `s` into `t` and then into `u`.',
    ),
    goalPreview: 'h1 : MySet.subset s t\nh2 : MySet.subset t u\nhx : s x\n⊢ u x',
    hints: [
      gameHint(
        '引入 `x` 与 `hx : s x`，目标变成 `u x`。',
        'Introduce `x` and `hx : s x`; the goal becomes `u x`.',
      ),
      gameHint(
        '先得到 `h1 x hx : t x`，再把它交给 `h2 x`。',
        'First obtain `h1 x hx : t x`, then feed it to `h2 x`.',
        true,
      ),
    ],
    statement:
      'theorem stg_subset_trans {α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.subset t u) : MySet.subset s u',
    proof: 'intro x hx\nexact h2 x (h1 x hx)',
    conclusion: gameText(
      '自反加传递，说明包含关系可以像不等式一样链式使用。',
      'Reflexivity plus transitivity lets inclusion be chained like an inequality.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-mem-univ',
    world: 'stg-basics',
    order: 4,
    theoremName: 'stg_mem_univ',
    title: gameText('全集包含一切元素', 'The universal set contains every element'),
    story: gameText(
      '`MySet.univ` 是恒为真的谓词。对任意元素 `x`，目标在定义展开后就是 `True`。',
      '`MySet.univ` is the constantly true predicate. After unfolding, the goal for any `x` is simply `True`.',
    ),
    goalPreview: 'α : Type\nx : α\n⊢ MySet.univ x',
    hints: [
      gameHint(
        '不需要引入假设，直接观察目标。',
        'No hypothesis is needed; inspect the goal directly.',
      ),
      gameHint(
        '`MySet.univ x` 定义上就是 `True`，用 `trivial` 收尾。',
        '`MySet.univ x` is definitionally `True`; finish with `trivial`.',
        true,
      ),
    ],
    statement: 'theorem stg_mem_univ {α : Type} (x : α) : MySet.univ x',
    proof: 'trivial',
    conclusion: gameText(
      '全集是所有元素的容器。',
      'The universal set is the container of all elements.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-empty-no-mem',
    world: 'stg-basics',
    order: 5,
    theoremName: 'stg_empty_no_mem',
    title: gameText('空集不含任何元素', 'The empty set has no elements'),
    story: gameText(
      '这是空集的基本性质：假设 `x` 属于空集，就会直接得到矛盾。',
      'This is the fundamental property of the empty set: assuming `x` belongs to it yields a contradiction.',
    ),
    goalPreview: 'α : Type\nx : α\nh : MySet.empty x\n⊢ False',
    hints: [
      gameHint(
        '用 `intro h` 引入成员假设。',
        'Introduce the membership hypothesis with `intro h`.',
      ),
      gameHint(
        '假设 `h` 的类型正是 `False`，直接 `exact h`。',
        'The hypothesis `h` has type `False`; close with `exact h`.',
        true,
      ),
    ],
    statement: 'theorem stg_empty_no_mem {α : Type} (x : α) : ¬ MySet.empty x',
    proof: 'intro h\nexact h',
    conclusion: gameText(
      '空集与成员关系互相排斥。下一关把它升级为“包含于全集”。',
      'The empty set and membership exclude each other. Next we upgrade this to inclusion in the universal set.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-subset-univ',
    world: 'stg-basics',
    order: 6,
    theoremName: 'stg_subset_univ',
    title: gameText('任何集合都包含于全集', 'Every set is contained in the universal set'),
    story: gameText(
      '把包含关系展开后，目标是恒真的 `MySet.univ x`。',
      'After unfolding inclusion, the goal is the always-true `MySet.univ x`.',
    ),
    goalPreview: 'α : Type\ns : MySet α\nx : α\nhx : s x\n⊢ MySet.univ x',
    hints: [
      gameHint('`intro x hx` 展开包含关系。', 'Unfold inclusion with `intro x hx`.'),
      gameHint(
        '目标化简为 `True`，用 `trivial`。',
        'The goal reduces to `True`; use `trivial`.',
        true,
      ),
    ],
    statement: 'theorem stg_subset_univ {α : Type} (s : MySet α) : MySet.subset s MySet.univ',
    proof: 'intro x hx\ntrivial',
    conclusion: gameText(
      '空集最小、全集最大。基础世界完成，进入并交补运算。',
      'Empty is the least set and universal is the greatest. Basics complete; move on to operations.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-mem-union-left',
    world: 'stg-operations',
    order: 1,
    theoremName: 'stg_mem_union_left',
    title: gameText('并集的左引入', 'Left introduction for union'),
    story: gameText(
      '并集是析取。若 `x` 属于 `s`，那么它当然属于 `s ∪ t`，用 `Or.inl` 标记来自左侧。',
      'Union is disjunction. If `x` is in `s`, it is in `s ∪ t`; use `Or.inl` for the left side.',
    ),
    goalPreview: 'h : s x\n⊢ MySet.union s t x',
    hints: [
      gameHint('目标展开后是 `s x ∨ t x`。', 'After unfolding, the goal is `s x ∨ t x`.'),
      gameHint(
        '左侧成立，用 `exact Or.inl h`。',
        'The left side holds; use `exact Or.inl h`.',
        true,
      ),
    ],
    statement:
      'theorem stg_mem_union_left {α : Type} (s t : MySet α) (x : α) (h : s x) : MySet.union s t x',
    proof: 'exact Or.inl h',
    conclusion: gameText(
      '并集的两条引入规则分别对应左右两个析取项。',
      'The two introduction rules for union correspond to its two disjuncts.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-mem-union-right',
    world: 'stg-operations',
    order: 2,
    theoremName: 'stg_mem_union_right',
    title: gameText('并集的右引入', 'Right introduction for union'),
    story: gameText(
      '若 `x` 属于 `t`，那么它属于 `s ∪ t`，这次用 `Or.inr`。',
      'If `x` is in `t`, it is in `s ∪ t`; this time use `Or.inr`.',
    ),
    goalPreview: 'h : t x\n⊢ MySet.union s t x',
    hints: [
      gameHint('目标展开后仍是析取。', 'After unfolding, the goal is still a disjunction.'),
      gameHint(
        '右侧成立，用 `exact Or.inr h`。',
        'The right side holds; use `exact Or.inr h`.',
        true,
      ),
    ],
    statement:
      'theorem stg_mem_union_right {α : Type} (s t : MySet α) (x : α) (h : t x) : MySet.union s t x',
    proof: 'exact Or.inr h',
    conclusion: gameText(
      '左右引入合起来，就能从任一分支构造并集成员。',
      'Together, left and right introduction build union membership from either branch.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-mem-inter',
    world: 'stg-operations',
    order: 3,
    theoremName: 'stg_mem_inter',
    title: gameText('交集的引入', 'Introduction for intersection'),
    story: gameText(
      '交集是合取。要证明 `x ∈ s ∩ t`，需要同时给出 `s x` 与 `t x` 两个证明。',
      'Intersection is conjunction. To prove `x ∈ s ∩ t`, provide proofs of both `s x` and `t x`.',
    ),
    goalPreview: 'h1 : s x\nh2 : t x\n⊢ MySet.inter s t x',
    hints: [
      gameHint('目标展开后是 `s x ∧ t x`。', 'After unfolding, the goal is `s x ∧ t x`.'),
      gameHint('用匿名构造子 `⟨h1, h2⟩`。', 'Use the anonymous constructor `⟨h1, h2⟩`.', true),
    ],
    statement:
      'theorem stg_mem_inter {α : Type} (s t : MySet α) (x : α) (h1 : s x) (h2 : t x) : MySet.inter s t x',
    proof: 'exact ⟨h1, h2⟩',
    conclusion: gameText(
      '交集成员必须同时满足两个条件。',
      'An intersection member must satisfy both conditions.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-union-comm',
    world: 'stg-operations',
    order: 4,
    theoremName: 'stg_union_comm',
    title: gameText('并集交换律', 'Commutativity of union'),
    story: gameText(
      '集合相等要靠函数外延与命题外延：先对每个元素证明双向蕴含，再升级为函数相等。',
      'Set equality goes through function and proposition extensionality: prove a pointwise iff, then lift to function equality.',
    ),
    goalPreview: '⊢ MySet.union s t = MySet.union t s',
    hints: [
      gameHint(
        '先 `apply funext`，再 `intro x`，最后 `apply propext`。',
        'Use `apply funext`, then `intro x`, then `apply propext`.',
      ),
      gameHint(
        '两个方向都对析取假设做 `cases`，并交换 `Or.inl` 与 `Or.inr`。',
        'In both directions, `cases` on the disjunction and swap `Or.inl` with `Or.inr`.',
        true,
      ),
    ],
    statement:
      'theorem stg_union_comm {α : Type} (s t : MySet α) : MySet.union s t = MySet.union t s',
    proof:
      'apply funext\nintro x\napply propext\nconstructor\n· intro h\n  cases h with\n  | inl hs => exact Or.inr hs\n  | inr ht => exact Or.inl ht\n· intro h\n  cases h with\n  | inl ht => exact Or.inr ht\n  | inr hs => exact Or.inl hs',
    conclusion: gameText(
      '并集不关心左右顺序。',
      'Union does not care about the order of its arguments.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-inter-comm',
    world: 'stg-operations',
    order: 5,
    theoremName: 'stg_inter_comm',
    title: gameText('交集交换律', 'Commutativity of intersection'),
    story: gameText(
      '交集交换律同样逐元素证明；这次只需交换合取的两个分量。',
      'Intersection commutativity is also pointwise; this time simply swap the two conjuncts.',
    ),
    goalPreview: '⊢ MySet.inter s t = MySet.inter t s',
    hints: [
      gameHint(
        '外延展开步骤与并集交换律相同。',
        'The extensionality steps are the same as for union.',
      ),
      gameHint(
        '两个方向都用 `exact ⟨h.2, h.1⟩`。',
        'Use `exact ⟨h.2, h.1⟩` in both directions.',
        true,
      ),
    ],
    statement:
      'theorem stg_inter_comm {α : Type} (s t : MySet α) : MySet.inter s t = MySet.inter t s',
    proof:
      'apply funext\nintro x\napply propext\nconstructor\n· intro h\n  exact ⟨h.2, h.1⟩\n· intro h\n  exact ⟨h.2, h.1⟩',
    conclusion: gameText('交集同样不关心左右顺序。', 'Intersection also ignores argument order.'),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-union-idem',
    world: 'stg-operations',
    order: 6,
    theoremName: 'stg_union_idem',
    title: gameText('并集幂等律', 'Idempotence of union'),
    story: gameText(
      '`s ∪ s = s`。正向要合并两个相同的分支，逆向只要选择左侧。',
      '`s ∪ s = s`. Forward merges two identical branches; backward picks the left side.',
    ),
    goalPreview: '⊢ MySet.union s s = s',
    hints: [
      gameHint('沿用外延 + 命题外延的双向模板。', 'Reuse the extensionality and propext template.'),
      gameHint(
        '正向对 `h : s x ∨ s x` 做 `cases`；逆向用 `Or.inl h`。',
        'Forward: `cases` on `h : s x ∨ s x`; backward: use `Or.inl h`.',
        true,
      ),
    ],
    statement: 'theorem stg_union_idem {α : Type} (s : MySet α) : MySet.union s s = s',
    proof:
      'apply funext\nintro x\napply propext\nconstructor\n· intro h\n  cases h with\n  | inl hs => exact hs\n  | inr hs => exact hs\n· intro h\n  exact Or.inl h',
    conclusion: gameText(
      '重复并置不会改变集合。运算世界完成，进入德摩根律。',
      'Repeating a union changes nothing. Operations complete; next are De Morgan laws.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-compl-union',
    world: 'stg-demorgan',
    order: 1,
    theoremName: 'stg_compl_union',
    title: gameText(
      '并集的补等于补集的交',
      'Complement of a union is the intersection of complements',
    ),
    story: gameText(
      '这是第一条德摩根律：`¬(s ∪ t)` 与 `¬s ∧ ¬t` 逐元素等价。',
      'This is the first De Morgan law: `¬(s ∪ t)` is pointwise equivalent to `¬s ∧ ¬t`.',
    ),
    goalPreview: '⊢ MySet.compl (MySet.union s t) = MySet.inter (MySet.compl s) (MySet.compl t)',
    hints: [
      gameHint('先展开为逐元素双向蕴含。', 'First unfold to a pointwise iff.'),
      gameHint(
        '正向从 `h` 分别喂入 `Or.inl` 与 `Or.inr`；逆向对析取假设做 `cases`。',
        'Forward: feed `Or.inl` and `Or.inr` into `h`. Backward: `cases` on the disjunction.',
        true,
      ),
    ],
    statement:
      'theorem stg_compl_union {α : Type} (s t : MySet α) : MySet.compl (MySet.union s t) = MySet.inter (MySet.compl s) (MySet.compl t)',
    proof:
      'apply funext\nintro x\napply propext\nconstructor\n· intro h\n  exact ⟨fun hs => h (Or.inl hs), fun ht => h (Or.inr ht)⟩\n· intro h hx\n  cases hx with\n  | inl hs => exact h.1 hs\n  | inr ht => exact h.2 ht',
    conclusion: gameText('补集把并集翻成交集。', 'Complement turns a union into an intersection.'),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-compl-inter',
    world: 'stg-demorgan',
    order: 2,
    theoremName: 'stg_compl_inter',
    title: gameText(
      '交集的补等于补集的并',
      'Complement of an intersection is the union of complements',
    ),
    story: gameText(
      '第二条德摩根律。正向需要知道至少有一边不成立，因此用 `Classical.em` 对 `s x` 分类讨论。',
      'The second De Morgan law. Forward needs to know that at least one side fails, so split on `s x` with `Classical.em`.',
    ),
    goalPreview: 'h : ¬ MySet.inter s t x\n⊢ MySet.compl s x ∨ MySet.compl t x',
    hints: [
      gameHint(
        '先完成外延与 `propext` 展开。',
        'First complete the extensionality and `propext` steps.',
      ),
      gameHint(
        '正向 `cases Classical.em (s x)`；若 `s x` 成立，则 `t x` 必须不成立。',
        'Forward: `cases Classical.em (s x)`; if `s x` holds, then `t x` must fail.',
        true,
      ),
    ],
    statement:
      'theorem stg_compl_inter {α : Type} (s t : MySet α) : MySet.compl (MySet.inter s t) = MySet.union (MySet.compl s) (MySet.compl t)',
    proof:
      'apply funext\nintro x\napply propext\nconstructor\n· intro h\n  cases Classical.em (s x) with\n  | inl hs => exact Or.inr (fun ht => h ⟨hs, ht⟩)\n  | inr hns => exact Or.inl hns\n· intro h hst\n  cases h with\n  | inl hs => exact hs hst.1\n  | inr ht => exact ht hst.2',
    conclusion: gameText(
      '两条德摩根律合起来，补集与并交可以自由对偶。',
      'Together, the two De Morgan laws let complement dualise union and intersection.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-compl-compl',
    world: 'stg-demorgan',
    order: 3,
    theoremName: 'stg_compl_compl',
    title: gameText('补集的对合律', 'Double complement involution'),
    story: gameText(
      '`¬¬s = s`。从 `¬¬s x` 回到 `s x` 需要经典反证法。',
      '`¬¬s = s`. Returning from `¬¬s x` to `s x` needs classical proof by contradiction.',
    ),
    goalPreview: 'h : ¬ ¬ s x\n⊢ s x',
    hints: [
      gameHint(
        '外延展开后，正向目标是 `s x`。',
        'After extensionality, the forward goal is `s x`.',
      ),
      gameHint(
        '用 `Classical.byContradiction h` 把双重否定转成肯定。',
        'Use `Classical.byContradiction h` to turn double negation into the positive statement.',
        true,
      ),
    ],
    statement: 'theorem stg_compl_compl {α : Type} (s : MySet α) : MySet.compl (MySet.compl s) = s',
    proof:
      'apply funext\nintro x\napply propext\nconstructor\n· intro h\n  exact Classical.byContradiction h\n· intro hs hns\n  exact hns hs',
    conclusion: gameText('补两次回到原集合。', 'Complementing twice returns the original set.'),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-sdiff-subset',
    world: 'stg-demorgan',
    order: 4,
    theoremName: 'stg_sdiff_subset',
    title: gameText('差集包含于原集合', 'A set difference is contained in its first set'),
    story: gameText(
      '差集的成员是一个合取：属于 `s` 且不属于 `t`。取它的第一个分量即可。',
      'A difference member is a conjunction: in `s` and not in `t`. Take its first component.',
    ),
    goalPreview: 'hx : MySet.sdiff s t x\n⊢ s x',
    hints: [
      gameHint('`intro x hx` 展开包含关系。', 'Unfold inclusion with `intro x hx`.'),
      gameHint('`hx.1` 正是 `s x`。', '`hx.1` is exactly `s x`.', true),
    ],
    statement:
      'theorem stg_sdiff_subset {α : Type} (s t : MySet α) : MySet.subset (MySet.sdiff s t) s',
    proof: 'intro x hx\nexact hx.1',
    conclusion: gameText(
      '差集永远不会超出第一个集合。',
      'A difference never escapes its first set.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-sdiff-disjoint',
    world: 'stg-demorgan',
    order: 5,
    theoremName: 'stg_sdiff_disjoint',
    title: gameText('差集与原集合的交为空', 'A difference is disjoint from the second set'),
    story: gameText(
      '`(s \\ t) ∩ t = ∅`。正向同时拿到“属于 `t`”与“不属于 `t`”，直接矛盾。',
      '`(s \\ t) ∩ t = ∅`. Forward obtains both membership and non-membership in `t`, a direct contradiction.',
    ),
    goalPreview: 'h : MySet.inter (MySet.sdiff s t) t x\n⊢ False',
    hints: [
      gameHint(
        '外延展开后，正向目标是 `False`。',
        'After extensionality, the forward goal is `False`.',
      ),
      gameHint(
        '`h.1.2` 是 `¬ t x`，`h.2` 是 `t x`，把后者喂给前者。',
        '`h.1.2` is `¬ t x` and `h.2` is `t x`; apply the former to the latter.',
        true,
      ),
    ],
    statement:
      'theorem stg_sdiff_disjoint {α : Type} (s t : MySet α) : MySet.inter (MySet.sdiff s t) t = MySet.empty',
    proof:
      'apply funext\nintro x\napply propext\nconstructor\n· intro h\n  exact h.1.2 h.2\n· intro h\n  exact False.elim h',
    conclusion: gameText(
      '差集把第二个集合从第一个集合中彻底剔除。',
      'Difference removes the second set completely from the first.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-union-sdiff',
    world: 'stg-demorgan',
    order: 6,
    theoremName: 'stg_union_sdiff',
    title: gameText('差集与交集覆盖原集合', 'Difference and intersection cover the original set'),
    story: gameText(
      '`(s \\ t) ∪ (s ∩ t) = s`。每个 `s` 的元素要么在 `t` 中，要么不在；用 `Classical.em` 分类。',
      '`(s \\ t) ∪ (s ∩ t) = s`. Each element of `s` either lies in `t` or not; split with `Classical.em`.',
    ),
    goalPreview: 'hs : s x\n⊢ MySet.sdiff s t x ∨ MySet.inter s t x',
    hints: [
      gameHint(
        '外延展开后，逆向需要构造并集的一个分支。',
        'After extensionality, the backward direction must pick a union branch.',
      ),
      gameHint(
        '对 `t x` 做 `cases Classical.em`：成立走交集，不成立走差集。',
        'Case on `Classical.em (t x)`: true goes to intersection, false to difference.',
        true,
      ),
    ],
    statement:
      'theorem stg_union_sdiff {α : Type} (s t : MySet α) : MySet.union (MySet.sdiff s t) (MySet.inter s t) = s',
    proof:
      'apply funext\nintro x\napply propext\nconstructor\n· intro h\n  cases h with\n  | inl h => exact h.1\n  | inr h => exact h.1\n· intro hs\n  cases Classical.em (t x) with\n  | inl ht => exact Or.inr ⟨hs, ht⟩\n  | inr ht => exact Or.inl ⟨hs, ht⟩',
    conclusion: gameText(
      '差集与交集是原集合的一个二分。',
      'Difference and intersection form a two-part split of the original set.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-mem-powerset',
    world: 'stg-powerset',
    order: 1,
    theoremName: 'stg_mem_powerset',
    title: gameText('幂集成员就是子集', 'Powerset membership is subset inclusion'),
    story: gameText(
      '`powerset s` 被定义为“是 `s` 的子集”的谓词，因此成员关系与包含关系定义上相等。',
      '`powerset s` is defined as the predicate “is a subset of `s`”, so membership is definitionally inclusion.',
    ),
    goalPreview: '⊢ MySet.powerset s t ↔ MySet.subset t s',
    hints: [
      gameHint(
        '两侧在定义展开后是同一个命题。',
        'After unfolding, both sides are the same proposition.',
      ),
      gameHint('直接用 `exact Iff.rfl`。', 'Use `exact Iff.rfl` directly.', true),
    ],
    statement:
      'theorem stg_mem_powerset {α : Type} (s t : MySet α) : MySet.powerset s t ↔ MySet.subset t s',
    proof: 'exact Iff.rfl',
    conclusion: gameText(
      '幂集的元素本身就是原集合的子集。',
      'Elements of a powerset are themselves subsets of the original set.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-powerset-mono',
    world: 'stg-powerset',
    order: 2,
    theoremName: 'stg_powerset_mono',
    title: gameText('幂集的单调性', 'Monotonicity of the powerset'),
    story: gameText(
      '若 `s ⊆ t`，且 `u` 是 `s` 的子集，那么 `u` 也是 `t` 的子集。把包含关系链起来即可。',
      'If `s ⊆ t` and `u` is a subset of `s`, then `u` is a subset of `t`. Chain the inclusions.',
    ),
    goalPreview: 'h1 : MySet.subset s t\nh2 : MySet.powerset s u\n⊢ MySet.powerset t u',
    hints: [
      gameHint('把 `h2` 看作 `MySet.subset u s`。', 'Read `h2` as `MySet.subset u s`.'),
      gameHint(
        '`intro x hx` 后，先 `h2 x hx : s x`，再 `h1 x`。',
        'After `intro x hx`, use `h2 x hx : s x` and then `h1 x`.',
        true,
      ),
    ],
    statement:
      'theorem stg_powerset_mono {α : Type} (s t u : MySet α) (h1 : MySet.subset s t) (h2 : MySet.powerset s u) : MySet.powerset t u',
    proof: 'intro x hx\nexact h1 x (h2 x hx)',
    conclusion: gameText('更大的集合拥有更多子集。', 'A larger set has more subsets.'),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-powerset-univ',
    world: 'stg-powerset',
    order: 3,
    theoremName: 'stg_powerset_univ',
    title: gameText('任何集合都是全集的子集', 'Every set is a subset of the universal set'),
    story: gameText(
      '`powerset univ s` 展开后就是 `s ⊆ univ`，上一世界已经证明过。',
      '`powerset univ s` unfolds to `s ⊆ univ`, already proved in the previous world.',
    ),
    goalPreview: '⊢ MySet.powerset MySet.univ s',
    hints: [
      gameHint('目标展开后是包含关系。', 'The goal unfolds to an inclusion.'),
      gameHint(
        '沿用 `intro x hx` 加 `trivial`。',
        'Reuse `intro x hx` followed by `trivial`.',
        true,
      ),
    ],
    statement: 'theorem stg_powerset_univ {α : Type} (s : MySet α) : MySet.powerset MySet.univ s',
    proof: 'intro x hx\ntrivial',
    conclusion: gameText(
      '全集是幂集中最大的元素。',
      'The universal set is the largest element of the powerset.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-powerset-self',
    world: 'stg-powerset',
    order: 4,
    theoremName: 'stg_powerset_self',
    title: gameText('集合属于自身的幂集', 'A set belongs to its own powerset'),
    story: gameText(
      '`powerset s s` 展开为 `s ⊆ s`，正是包含关系的自反性。',
      '`powerset s s` unfolds to `s ⊆ s`, exactly reflexivity of inclusion.',
    ),
    goalPreview: '⊢ MySet.powerset s s',
    hints: [
      gameHint('展开目标，回到 `s ⊆ s`。', 'Unfold the goal back to `s ⊆ s`.'),
      gameHint('`intro x hx` 后 `exact hx`。', 'After `intro x hx`, use `exact hx`.', true),
    ],
    statement: 'theorem stg_powerset_self {α : Type} (s : MySet α) : MySet.powerset s s',
    proof: 'intro x hx\nexact hx',
    conclusion: gameText(
      '每个集合都是自己的子集，也是自己幂集的成员。',
      'Every set is a subset of itself and a member of its own powerset.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-powerset-empty',
    world: 'stg-powerset',
    order: 5,
    theoremName: 'stg_powerset_empty',
    title: gameText('空集属于任何幂集', 'The empty set belongs to every powerset'),
    story: gameText(
      '`powerset s empty` 展开为 `empty ⊆ s`，回到第一关的结论。',
      '`powerset s empty` unfolds to `empty ⊆ s`, the first level result.',
    ),
    goalPreview: '⊢ MySet.powerset s MySet.empty',
    hints: [
      gameHint(
        '展开目标，目标是空集包含于 `s`。',
        'Unfold the goal to empty being contained in `s`.',
      ),
      gameHint(
        '`intro x hx` 后 `exact False.elim hx`。',
        'After `intro x hx`, use `exact False.elim hx`.',
        true,
      ),
    ],
    statement: 'theorem stg_powerset_empty {α : Type} (s : MySet α) : MySet.powerset s MySet.empty',
    proof: 'intro x hx\nexact False.elim hx',
    conclusion: gameText(
      '空集是每个幂集的最小成员。',
      'The empty set is the least member of every powerset.',
    ),
    allowedTactics: STG_TACTICS,
  }),
  stgLevel({
    slug: 'stg-powerset-inter',
    world: 'stg-powerset',
    order: 6,
    theoremName: 'stg_powerset_inter',
    title: gameText('交集的幂集成员', 'Membership in the powerset of an intersection'),
    story: gameText(
      '若 `u` 同时是 `s` 与 `t` 的子集，那么 `u` 也是 `s ∩ t` 的子集。要给出两个成员证明。',
      'If `u` is a subset of both `s` and `t`, then `u` is a subset of `s ∩ t`. Provide both membership proofs.',
    ),
    goalPreview:
      'h1 : MySet.powerset s u\nh2 : MySet.powerset t u\n⊢ MySet.powerset (MySet.inter s t) u',
    hints: [
      gameHint(
        '把两个假设分别看作 `u ⊆ s` 与 `u ⊆ t`。',
        'Read the hypotheses as `u ⊆ s` and `u ⊆ t`.',
      ),
      gameHint(
        '`intro x hx` 后用 `⟨h1 x hx, h2 x hx⟩`。',
        'After `intro x hx`, use `⟨h1 x hx, h2 x hx⟩`.',
        true,
      ),
    ],
    statement:
      'theorem stg_powerset_inter {α : Type} (s t u : MySet α) (h1 : MySet.powerset s u) (h2 : MySet.powerset t u) : MySet.powerset (MySet.inter s t) u',
    proof: 'intro x hx\nexact ⟨h1 x hx, h2 x hx⟩',
    conclusion: gameText(
      '集合论游戏完成！你已经用纯 Init 走完了集合运算、德摩根律与幂集。',
      'Set Theory Game complete! You have covered operations, De Morgan laws and powersets in pure Init.',
    ),
    allowedTactics: STG_TACTICS,
  }),
];

export const buildSetTheoryLevelPrelude = (levelSlug: string): string =>
  buildGamePrelude(SET_THEORY_BASE_PRELUDE, SET_THEORY_LEVELS, levelSlug);
