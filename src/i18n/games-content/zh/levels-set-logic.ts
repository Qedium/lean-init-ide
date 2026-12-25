export const gamesZhLevelsSetLogic = {
  'set-theory:stg-empty-subset': {
    title: '空集是任何集合的子集',
    story:
      '`MySet.empty` 是恒为假的谓词。要证明它包含于任意集合 `s`，只需说明空集中的元素不可能存在。',
    hints: [
      '先用 `intro x hx` 引入任意元素与空集成员假设。',
      '`MySet.empty x` 的定义就是 `False`，因此可以用 `exact False.elim hx` 结束。',
    ],
    conclusion: '空集是最小的集合。记住：成员假设本身就是 `False`，可以直接消去。',
  },
  'set-theory:stg-subset-refl': {
    title: '包含关系具有自反性',
    story:
      '`MySet.subset s t` 的定义是逐元素蕴含。对 `s ⊆ s` 来说，同一个成员证明既可以是前提也可以是结论。',
    hints: ['先 `intro x hx` 展开包含关系。', '查看目标与假设，直接 `exact hx` 即可。'],
    conclusion: '包含关系是一个预序：自反且传递。下一关证明传递性。',
  },
  'set-theory:stg-subset-trans': {
    title: '包含关系具有传递性',
    story: '已知 `s ⊆ t` 与 `t ⊆ u`，要证明 `s ⊆ u`。把一个 `s` 的元素先送进 `t`，再送进 `u`。',
    hints: [
      '引入 `x` 与 `hx : s x`，目标变成 `u x`。',
      '先得到 `h1 x hx : t x`，再把它交给 `h2 x`。',
    ],
    conclusion: '自反加传递，说明包含关系可以像不等式一样链式使用。',
  },
  'set-theory:stg-mem-univ': {
    title: '全集包含一切元素',
    story: '`MySet.univ` 是恒为真的谓词。对任意元素 `x`，目标在定义展开后就是 `True`。',
    hints: [
      '不需要引入假设，直接观察目标。',
      '`MySet.univ x` 定义上就是 `True`，用 `trivial` 收尾。',
    ],
    conclusion: '全集是所有元素的容器。',
  },
  'set-theory:stg-empty-no-mem': {
    title: '空集不含任何元素',
    story: '这是空集的基本性质：假设 `x` 属于空集，就会直接得到矛盾。',
    hints: ['用 `intro h` 引入成员假设。', '假设 `h` 的类型正是 `False`，直接 `exact h`。'],
    conclusion: '空集与成员关系互相排斥。下一关把它升级为“包含于全集”。',
  },
  'set-theory:stg-subset-univ': {
    title: '任何集合都包含于全集',
    story: '把包含关系展开后，目标是恒真的 `MySet.univ x`。',
    hints: ['`intro x hx` 展开包含关系。', '目标化简为 `True`，用 `trivial`。'],
    conclusion: '空集最小、全集最大。基础世界完成，进入并交补运算。',
  },
  'set-theory:stg-mem-union-left': {
    title: '并集的左引入',
    story: '并集是析取。若 `x` 属于 `s`，那么它当然属于 `s ∪ t`，用 `Or.inl` 标记来自左侧。',
    hints: ['目标展开后是 `s x ∨ t x`。', '左侧成立，用 `exact Or.inl h`。'],
    conclusion: '并集的两条引入规则分别对应左右两个析取项。',
  },
  'set-theory:stg-mem-union-right': {
    title: '并集的右引入',
    story: '若 `x` 属于 `t`，那么它属于 `s ∪ t`，这次用 `Or.inr`。',
    hints: ['目标展开后仍是析取。', '右侧成立，用 `exact Or.inr h`。'],
    conclusion: '左右引入合起来，就能从任一分支构造并集成员。',
  },
  'set-theory:stg-mem-inter': {
    title: '交集的引入',
    story: '交集是合取。要证明 `x ∈ s ∩ t`，需要同时给出 `s x` 与 `t x` 两个证明。',
    hints: ['目标展开后是 `s x ∧ t x`。', '用匿名构造子 `⟨h1, h2⟩`。'],
    conclusion: '交集成员必须同时满足两个条件。',
  },
  'set-theory:stg-union-comm': {
    title: '并集交换律',
    story: '集合相等要靠函数外延与命题外延：先对每个元素证明双向蕴含，再升级为函数相等。',
    hints: [
      '先 `apply funext`，再 `intro x`，最后 `apply propext`。',
      '两个方向都对析取假设做 `cases`，并交换 `Or.inl` 与 `Or.inr`。',
    ],
    conclusion: '并集不关心左右顺序。',
  },
  'set-theory:stg-inter-comm': {
    title: '交集交换律',
    story: '交集交换律同样逐元素证明；这次只需交换合取的两个分量。',
    hints: ['外延展开步骤与并集交换律相同。', '两个方向都用 `exact ⟨h.2, h.1⟩`。'],
    conclusion: '交集同样不关心左右顺序。',
  },
  'set-theory:stg-union-idem': {
    title: '并集幂等律',
    story: '`s ∪ s = s`。正向要合并两个相同的分支，逆向只要选择左侧。',
    hints: [
      '沿用外延 + 命题外延的双向模板。',
      '正向对 `h : s x ∨ s x` 做 `cases`；逆向用 `Or.inl h`。',
    ],
    conclusion: '重复并置不会改变集合。运算世界完成，进入德摩根律。',
  },
  'set-theory:stg-compl-union': {
    title: '并集的补等于补集的交',
    story: '这是第一条德摩根律：`¬(s ∪ t)` 与 `¬s ∧ ¬t` 逐元素等价。',
    hints: [
      '先展开为逐元素双向蕴含。',
      '正向从 `h` 分别喂入 `Or.inl` 与 `Or.inr`；逆向对析取假设做 `cases`。',
    ],
    conclusion: '补集把并集翻成交集。',
  },
  'set-theory:stg-compl-inter': {
    title: '交集的补等于补集的并',
    story:
      '第二条德摩根律。正向需要知道至少有一边不成立，因此用 `Classical.em` 对 `s x` 分类讨论。',
    hints: [
      '先完成外延与 `propext` 展开。',
      '正向 `cases Classical.em (s x)`；若 `s x` 成立，则 `t x` 必须不成立。',
    ],
    conclusion: '两条德摩根律合起来，补集与并交可以自由对偶。',
  },
  'set-theory:stg-compl-compl': {
    title: '补集的对合律',
    story: '`¬¬s = s`。从 `¬¬s x` 回到 `s x` 需要经典反证法。',
    hints: [
      '外延展开后，正向目标是 `s x`。',
      '用 `Classical.byContradiction h` 把双重否定转成肯定。',
    ],
    conclusion: '补两次回到原集合。',
  },
  'set-theory:stg-sdiff-subset': {
    title: '差集包含于原集合',
    story: '差集的成员是一个合取：属于 `s` 且不属于 `t`。取它的第一个分量即可。',
    hints: ['`intro x hx` 展开包含关系。', '`hx.1` 正是 `s x`。'],
    conclusion: '差集永远不会超出第一个集合。',
  },
  'set-theory:stg-sdiff-disjoint': {
    title: '差集与原集合的交为空',
    story: '`(s \\ t) ∩ t = ∅`。正向同时拿到“属于 `t`”与“不属于 `t`”，直接矛盾。',
    hints: [
      '外延展开后，正向目标是 `False`。',
      '`h.1.2` 是 `¬ t x`，`h.2` 是 `t x`，把后者喂给前者。',
    ],
    conclusion: '差集把第二个集合从第一个集合中彻底剔除。',
  },
  'set-theory:stg-union-sdiff': {
    title: '差集与交集覆盖原集合',
    story:
      '`(s \\ t) ∪ (s ∩ t) = s`。每个 `s` 的元素要么在 `t` 中，要么不在；用 `Classical.em` 分类。',
    hints: [
      '外延展开后，逆向需要构造并集的一个分支。',
      '对 `t x` 做 `cases Classical.em`：成立走交集，不成立走差集。',
    ],
    conclusion: '差集与交集是原集合的一个二分。',
  },
  'set-theory:stg-mem-powerset': {
    title: '幂集成员就是子集',
    story: '`powerset s` 被定义为“是 `s` 的子集”的谓词，因此成员关系与包含关系定义上相等。',
    hints: ['两侧在定义展开后是同一个命题。', '直接用 `exact Iff.rfl`。'],
    conclusion: '幂集的元素本身就是原集合的子集。',
  },
  'set-theory:stg-powerset-mono': {
    title: '幂集的单调性',
    story: '若 `s ⊆ t`，且 `u` 是 `s` 的子集，那么 `u` 也是 `t` 的子集。把包含关系链起来即可。',
    hints: [
      '把 `h2` 看作 `MySet.subset u s`。',
      '`intro x hx` 后，先 `h2 x hx : s x`，再 `h1 x`。',
    ],
    conclusion: '更大的集合拥有更多子集。',
  },
  'set-theory:stg-powerset-univ': {
    title: '任何集合都是全集的子集',
    story: '`powerset univ s` 展开后就是 `s ⊆ univ`，上一世界已经证明过。',
    hints: ['目标展开后是包含关系。', '沿用 `intro x hx` 加 `trivial`。'],
    conclusion: '全集是幂集中最大的元素。',
  },
  'set-theory:stg-powerset-self': {
    title: '集合属于自身的幂集',
    story: '`powerset s s` 展开为 `s ⊆ s`，正是包含关系的自反性。',
    hints: ['展开目标，回到 `s ⊆ s`。', '`intro x hx` 后 `exact hx`。'],
    conclusion: '每个集合都是自己的子集，也是自己幂集的成员。',
  },
  'set-theory:stg-powerset-empty': {
    title: '空集属于任何幂集',
    story: '`powerset s empty` 展开为 `empty ⊆ s`，回到第一关的结论。',
    hints: ['展开目标，目标是空集包含于 `s`。', '`intro x hx` 后 `exact False.elim hx`。'],
    conclusion: '空集是每个幂集的最小成员。',
  },
  'set-theory:stg-powerset-inter': {
    title: '交集的幂集成员',
    story: '若 `u` 同时是 `s` 与 `t` 的子集，那么 `u` 也是 `s ∩ t` 的子集。要给出两个成员证明。',
    hints: ['把两个假设分别看作 `u ⊆ s` 与 `u ⊆ t`。', '`intro x hx` 后用 `⟨h1 x hx, h2 x hx⟩`。'],
    conclusion: '集合论游戏完成！你已经用纯 Init 走完了集合运算、德摩根律与幂集。',
  },
  'logic:logic-and-comm': {
    title: '合取交换律',
    story: '已知 `p ∧ q`，要构造 `q ∧ p`。合取的假设可以分别取出左右两个分量。',
    hints: ['用 `intro h` 引入合取假设。', '用 `⟨h.2, h.1⟩` 交换两个分量。'],
    conclusion: '合取不关心书写顺序。',
  },
  'logic:logic-and-assoc': {
    title: '合取结合律',
    story: '`(p ∧ q) ∧ r` 与 `p ∧ (q ∧ r)` 携带同样的信息，只是括号位置不同。',
    hints: ['`h.1` 本身又是 `p ∧ q`。', '继续用 `.1` 与 `.2` 取到 `p`、`q`、`r`。'],
    conclusion: '合取可以按任意方式重新结合。',
  },
  'logic:logic-or-comm': {
    title: '析取交换律',
    story: '析取假设必须分类讨论：来自左边就送到右边，来自右边就送到左边。',
    hints: ['对 `h` 做 `cases`，得到两个分支。', '左分支用 `Or.inr`，右分支用 `Or.inl`。'],
    conclusion: '析取同样不关心左右顺序。',
  },
  'logic:logic-imp-apply': {
    title: '蕴含消去',
    story: '若手里有 `p → q` 与 `p`，那么直接应用函数即可得到 `q`。',
    hints: ['蕴含在 Lean 中就是函数类型。', '把 `hp` 作为参数传给 `h`。'],
    conclusion: '这就是逻辑中的肯定前件式。',
  },
  'logic:logic-imp-trans': {
    title: '蕴含传递',
    story: '由 `p → q` 与 `q → r` 得到 `p → r`：先引入 `p`，再依次应用两个蕴含。',
    hints: ['目标本身是函数，先 `intro hp`。', '组合 `h1 (h2 hp)`。'],
    conclusion: '蕴含可以像函数一样复合。',
  },
  'logic:logic-curry': {
    title: '柯里化',
    story: '`p ∧ q → r` 与 `p → q → r` 等价：把一对证据拆成两步给出。',
    hints: ['依次 `intro h hp hq`。', '把 `⟨hp, hq⟩` 交给 `h`。'],
    conclusion: '合取前提与分步前提可以互相转换。',
  },
  'logic:logic-modus-tollens': {
    title: '逆否推理',
    story: '若 `p` 蕴含 `q`，而 `q` 为假，那么 `p` 也不能为真。',
    hints: ['`¬ p` 就是 `p → False`，先 `intro hp`。', '把 `h1 hp` 交给 `h2`。'],
    conclusion: '这就是逆否命题的推理形式。',
  },
  'logic:logic-double-neg-intro': {
    title: '双重否定引入',
    story: '由 `p` 可以推出 `¬¬p`：假设 `¬p`，再与已知的 `p` 冲突。',
    hints: ['先 `intro hnp`。', '把 `hp` 交给 `hnp`。'],
    conclusion: '肯定命题总能推出它的双重否定。',
  },
  'logic:logic-absurd': {
    title: '矛盾消去',
    story: '同时拥有 `p` 与 `¬p` 时，可以推出任何命题 `q`。',
    hints: ['先观察 `hnp` 的类型。', '`exact absurd hp hnp` 直接得到目标。'],
    conclusion: '矛盾可以推出一切。',
  },
  'logic:logic-excluded-middle': {
    title: '排中律',
    story: '经典逻辑接受 `p ∨ ¬p`。Lean 的 Init 已经提供了 `Classical.em`。',
    hints: ['这是经典公理，不需要自己构造。', '使用 `exact Classical.em p` 即可。'],
    conclusion: '排中律是经典推理的核心工具。',
  },
  'logic:logic-by-contra': {
    title: '反证法',
    story: '若要证明 `p`，可以假设 `¬p` 并导出矛盾，这就是 `Classical.byContradiction`。',
    hints: ['`h` 正好是反证法需要的函数。', '使用 `exact Classical.byContradiction h`。'],
    conclusion: '反证法把否定假设变成肯定结论。',
  },
  'logic:logic-not-or': {
    title: '否定析取等价于合取否定',
    story: '若 `p ∨ q` 整体不成立，那么 `p` 与 `q` 分别都不成立。',
    hints: [
      '目标是合取，分别构造两个否定。',
      '左否定把 `Or.inl` 喂给 `h`，右否定把 `Or.inr` 喂给 `h`。',
    ],
    conclusion: '德摩根律在命题逻辑中的一条形式。',
  },
  'logic:logic-forall-apply': {
    title: '全称消去',
    story: '全称假设 `∀ x, p x` 可以应用到任意具体元素 `a` 上。',
    hints: ['全称量词在 Lean 中就是依赖函数。', '把 `a` 作为参数传给 `h`。'],
    conclusion: '全称实例化是最常用的量词规则。',
  },
  'logic:logic-exists-intro': {
    title: '存在引入',
    story: '要证明 `∃ x, p x`，只需给出一个见证 `a` 以及 `p a` 的证明。',
    hints: ['存在证明是一个对：见证与性质证明。', '用 `⟨a, ha⟩`。'],
    conclusion: '提供一个有效见证就足以证明存在。',
  },
  'logic:logic-exists-elim': {
    title: '存在消去',
    story: '若已知 `∃ x, p x`，且对所有 `x` 都能从 `p x` 推出 `q`，那么 `q` 成立。',
    hints: ['存在证明可以直接调用 `Exists.elim`。', '使用 `exact h.elim h2`。'],
    conclusion: '存在消去把见证交给一个统一处理函数。',
  },
  'logic:logic-forall-and': {
    title: '全称分配合取',
    story: '若对每个 `x` 都有 `p x ∧ q x`，那么可以分别得到两个全称命题。',
    hints: [
      '目标是合取，分别构造两个全称函数。',
      '两个分量分别是 `fun x => (h x).1` 与 `fun x => (h x).2`。',
    ],
    conclusion: '全称量词可以逐分量穿过合取。',
  },
  'logic:logic-exists-or': {
    title: '存在分配析取',
    story:
      '若存在某个 `x` 满足 `p x ∨ q x`，那么要么存在满足 `p` 的元素，要么存在满足 `q` 的元素。',
    hints: [
      '先对存在假设做 `Exists.elim` 取出见证。',
      '再对 `p a ∨ q a` 做析取消去，分别构造左右存在命题。',
    ],
    conclusion: '存在量词可以穿过析取，但见证会分到不同分支。',
  },
  'logic:logic-forall-imp': {
    title: '全称蕴含应用',
    story: '若每个 `x` 都满足 `p x → q x`，且每个 `x` 都满足 `p x`，那么每个 `x` 都满足 `q x`。',
    hints: ['目标是全称命题，先 `intro x`。', '把 `hp x` 交给 `h x`。'],
    conclusion: '逻辑游戏完成！你已经走完自然演绎、经典否定与量词转换。',
  },
};
