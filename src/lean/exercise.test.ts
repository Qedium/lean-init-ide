import { describe, expect, it } from 'vitest';
import { CHALLENGES } from '../challenges/challenges';
import {
  analyzeProofStyle,
  declarationNames,
  isChallengeSolved,
  isExerciseSolved,
  isExerciseStarter,
  solvedChallengeTiers,
  theoremHeaders,
  type ChallengeSpec,
} from './exercise';

const STARTER = `theorem add_zero (a : Nat) : a + 0 = a := by
  sorry

theorem zero_add (a : Nat) : 0 + a = a := by
  sorry
`;

const SOLVED = `theorem add_zero (a : Nat) : a + 0 = a := by
  induction a with
  | zero => rfl
  | succ a ih => simp

theorem zero_add (a : Nat) : 0 + a = a := by
  induction a with
  | zero => rfl
  | succ a ih => simp
`;

describe('declarationNames', () => {
  it('提取具名声明的名字并去重', () => {
    expect(declarationNames(STARTER)).toEqual(['add_zero', 'zero_add']);
    expect(declarationNames('example : True := by trivial')).toEqual([]);
  });
});

describe('isExerciseStarter', () => {
  it('只有带 sorry 的具名练习才算练习', () => {
    expect(isExerciseStarter(STARTER)).toBe(true);
    expect(isExerciseStarter('def bad : Nat := true')).toBe(false);
    expect(isExerciseStarter('example : True := by sorry')).toBe(false);
  });
});

describe('isExerciseSolved', () => {
  it('清空代码不能通关', () => {
    expect(isExerciseSolved(STARTER, '', [])).toBe(false);
    expect(isExerciseSolved(STARTER, '-- 全删了\n', [])).toBe(false);
    expect(isExerciseSolved(STARTER, '-- add_zero\n-- zero_add\n', [])).toBe(false);
  });

  it('保留声明名、去掉 sorry 且无错误才通关', () => {
    expect(isExerciseSolved(STARTER, SOLVED, [])).toBe(true);
    expect(isExerciseSolved(STARTER, STARTER, [])).toBe(false);
    expect(isExerciseSolved(STARTER, SOLVED, [{ severity: 2 }])).toBe(true);
    expect(isExerciseSolved(STARTER, SOLVED, [{ severity: 1 }])).toBe(false);
  });

  it('删掉或改名其中一个定理不能通关', () => {
    expect(isExerciseSolved(STARTER, 'theorem add_zero (a : Nat) : a + 0 = a := by rfl', [])).toBe(
      false,
    );
    expect(isExerciseSolved(STARTER, SOLVED.replace('zero_add', 'zero_add_rw'), [])).toBe(false);
  });

  it('名字被更长标识符包含时不算保留', () => {
    expect(
      isExerciseSolved(STARTER, SOLVED.replace('theorem zero_add ', 'theorem zero_add_rw '), []),
    ).toBe(false);
  });

  it('注释中的 sorry 不影响通关，且未标注 severity 默认按错误处理', () => {
    const withComments = `${SOLVED}\n-- TODO sorry\n/- sorry inside block comment -/\n`;
    expect(isExerciseSolved(STARTER, withComments, [])).toBe(true);
    expect(isExerciseSolved(STARTER, withComments, [{}])).toBe(false);
    expect(isExerciseSolved('example : True := rfl', 'example : True := rfl', [])).toBe(false);
  });

  it('缺失 :=、跨声明头与 guillemet 标识符按契约处理', () => {
    expect(theoremHeaders('theorem no_assign : True')).toEqual([]);
    expect(theoremHeaders('theorem first : True\ntheorem second : True := trivial')).toEqual([
      'theorem second : True :=',
    ]);
    const starter = 'theorem «my thm» : True := by\n  sorry\n';
    expect(declarationNames(starter)).toEqual(['«my thm»']);
    expect(isExerciseSolved(starter, 'theorem «my thm» : True := by\n  trivial\n', [])).toBe(true);
    expect(isExerciseSolved(starter, 'theorem my_thm : True := by\n  trivial\n', [])).toBe(false);
  });

  it('拦截插值字符串 s!"{...}" / m!"{...}" 内部夹带的作弊关键字，且允许纯字面量文本', () => {
    expect(
      isExerciseSolved(STARTER, `${SOLVED}\ndef leak : String := s!"{by native_decide}"\n`, []),
    ).toBe(false);
    expect(isExerciseSolved(STARTER, `${SOLVED}\ndef leak := m!"prefix {by sorry}"\n`, [])).toBe(
      false,
    );
    expect(
      isExerciseSolved(STARTER, `${SOLVED}\ndef ok : String := s!"sorry \\{native_decide}"\n`, []),
    ).toBe(true);
  });

  it('拦截 admit / axiom / opaque / unsafe / sorry 警告诊断，以及篡改定理签名的作弊写法', () => {
    expect(isExerciseSolved(STARTER, SOLVED.replace('induction a with', 'admit'), [])).toBe(false);
    expect(isExerciseSolved(STARTER, SOLVED.replace('induction a with', 'opaque'), [])).toBe(false);
    expect(isExerciseSolved(STARTER, SOLVED.replace('induction a with', 'unsafe'), [])).toBe(false);
    expect(
      isExerciseSolved(
        STARTER,
        'axiom cheat : False\ntheorem add_zero (a : Nat) : a + 0 = a := cheat.elim\ntheorem zero_add (a : Nat) : 0 + a = a := cheat.elim',
        [],
      ),
    ).toBe(false);
    expect(
      isExerciseSolved(STARTER, SOLVED, [{ severity: 2, message: "declaration uses 'sorry'" }]),
    ).toBe(false);
    expect(
      isExerciseSolved(
        STARTER,
        'theorem add_zero (a : Nat) : True := by trivial\ntheorem zero_add (a : Nat) : 0 + a = a := by simp',
        [],
      ),
    ).toBe(false);
    // 支持 term-mode 写法（去掉 `by` 直接写 `:= ...`）。
    expect(theoremHeaders('theorem nat_add_zero (a : Nat) : a + 0 = a := by\n  sorry')).toEqual([
      'theorem nat_add_zero (a : Nat) : a + 0 = a :=',
    ]);
    expect(
      isExerciseSolved(
        'theorem nat_add_zero (a : Nat) : a + 0 = a := by\n  sorry',
        'theorem nat_add_zero (a : Nat) : a + 0 = a := rfl',
        [],
      ),
    ).toBe(true);
  });

  it('全部趣味挑战的官方参考解法都能通过各自模式的判题', () => {
    const specFor = (
      challenge: (typeof CHALLENGES)[number],
      locale: 'zh' | 'en',
    ): ChallengeSpec => ({
      mode: challenge.mode,
      starter: challenge.starter[locale],
      ...(challenge.verdict !== undefined ? { verdict: challenge.verdict } : {}),
      ...(challenge.requiredConclusion !== undefined
        ? { requiredConclusion: challenge.requiredConclusion }
        : {}),
      ...(challenge.bounty !== undefined ? { bounty: challenge.bounty } : {}),
    });
    for (const challenge of CHALLENGES) {
      for (const locale of ['zh', 'en'] as const) {
        const spec = specFor(challenge, locale);
        expect(
          isChallengeSolved(spec, challenge.solution[locale], []),
          `${challenge.slug}.${locale}`,
        ).toBe(true);
        expect(
          isChallengeSolved(spec, challenge.starter[locale], [
            { severity: 2, message: "declaration uses 'sorry'" },
          ]),
          `${challenge.slug}.${locale} 骨架不应通关`,
        ).toBe(false);
      }
    }
  });
});

describe('analyzeProofStyle', () => {
  it('把自动化战术识别为 ⚡ 降维打击', () => {
    expect(analyzeProofStyle('theorem t : 1 = 1 := by decide').badges).toEqual(['automation']);
    expect(analyzeProofStyle('theorem t (n : Nat) : n + 0 = n := by omega').badges).toEqual([
      'automation',
    ]);
  });

  it('纯手工战术识别为 🛠️ 古典手艺人', () => {
    expect(analyzeProofStyle('theorem t : 1 = 1 := by\n  rfl').badges).toEqual(['handcrafted']);
  });

  it('直接给出证明项识别为 λ 类型论极客', () => {
    expect(analyzeProofStyle('theorem t : 1 = 1 := rfl').badges).toEqual(['term-mode']);
    expect(analyzeProofStyle('theorem t : True := ⟨⟩').badges).toEqual(['term-mode']);
  });

  it('注释里的战术词不参与流派判断', () => {
    expect(analyzeProofStyle('-- by omega decide simp\ntheorem t : 1 = 1 := rfl').badges).toEqual([
      'term-mode',
    ]);
  });

  it('剥除注释与空白后统计有效字符数', () => {
    const code = `-- 这段注释不计入
theorem t : 1 = 1 := by
  rfl
/- 块注释也不计入 -/
`;
    expect(analyzeProofStyle(code).codeChars).toBe('theoremt:1=1:=byrfl'.length);
  });
});

describe('isChallengeSolved 的其它判题模式', () => {
  const verdictSpec = CHALLENGES.find((challenge) => challenge.slug === 'nat-sub-trap');
  const bugfixSpec = CHALLENGES.find((challenge) => challenge.slug === 'clamp-contract');
  const bountySpec = CHALLENGES.find((challenge) => challenge.slug === 'collatz-bounty');

  it('真假审判庭要求保留正确候选且不残留 sorry', () => {
    expect(verdictSpec).toBeDefined();
    if (!verdictSpec) return;
    const spec: ChallengeSpec = {
      mode: verdictSpec.mode,
      starter: verdictSpec.starter.zh,
      ...(verdictSpec.verdict !== undefined ? { verdict: verdictSpec.verdict } : {}),
      ...(verdictSpec.requiredConclusion !== undefined
        ? { requiredConclusion: verdictSpec.requiredConclusion }
        : {}),
    };
    expect(isChallengeSolved(spec, verdictSpec.solution.zh, [])).toBe(true);
    expect(isChallengeSolved(spec, verdictSpec.solution.zh, [{ severity: 1 }])).toBe(false);
    expect(
      isChallengeSolved(spec, verdictSpec.solution.zh.replace('verdict_false', 'verdict_true'), []),
    ).toBe(false);
    expect(isChallengeSolved(spec, `theorem verdict_false : True := trivial`, [])).toBe(false);
  });

  it('契约漏洞猎人要求保留核心结论片段', () => {
    expect(bugfixSpec).toBeDefined();
    if (!bugfixSpec) return;
    const spec: ChallengeSpec = {
      mode: bugfixSpec.mode,
      starter: bugfixSpec.starter.zh,
      ...(bugfixSpec.requiredConclusion !== undefined
        ? { requiredConclusion: bugfixSpec.requiredConclusion }
        : {}),
    };
    expect(isChallengeSolved(spec, bugfixSpec.solution.zh, [])).toBe(true);
    expect(isChallengeSolved(spec, 'theorem clamp_in_range : True := trivial', [])).toBe(false);
    expect(
      isChallengeSolved(
        spec,
        bugfixSpec.solution.zh.replace('lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi', 'True'),
        [],
      ),
    ).toBe(false);
  });

  it('悬赏厅逐层判断，完成铜牌、银牌或传说任一层即可通关', () => {
    expect(bountySpec).toBeDefined();
    if (!bountySpec) return;
    const spec: ChallengeSpec = {
      mode: bountySpec.mode,
      starter: bountySpec.starter.zh,
      ...(bountySpec.bounty !== undefined ? { bounty: bountySpec.bounty } : {}),
    };
    expect(solvedChallengeTiers(spec, bountySpec.solution.zh, [])).toEqual(['bronze', 'silver']);
    expect(isChallengeSolved(spec, bountySpec.solution.zh, [])).toBe(true);
    const bronzeOnly = bountySpec.solution.zh.replace(/theorem tier_silver[\s\S]*$/, '');
    expect(solvedChallengeTiers(spec, bronzeOnly, [])).toEqual(['bronze']);
    expect(isChallengeSolved(spec, bronzeOnly, [])).toBe(true);
    // 篡改传说层定理头签名不得通关
    const tamperedLegend = `theorem tier_legend : True := trivial`;
    expect(solvedChallengeTiers(spec, tamperedLegend, [])).toEqual([]);
    expect(isChallengeSolved(spec, tamperedLegend, [])).toBe(false);
    // 保留原定理头签名时才认定传说层通关
    const validLegend = `theorem tier_legend : ∀ n : Nat, n ≠ 0 → ∃ k : Nat, collatzReach n k := by
  decide`;
    expect(solvedChallengeTiers(spec, validLegend, [])).toEqual(['legend']);
    expect(isChallengeSolved(spec, validLegend, [])).toBe(true);
    // 悬赏厅顶部插入作弊公理时整份提交作废
    const cheatBounty = `axiom cheat : False
${bountySpec.solution.zh}`;
    expect(solvedChallengeTiers(spec, cheatBounty, [])).toEqual([]);
    const noSlots = bountySpec.solution.zh.replace(/theorem tier_bronze[\s\S]*$/, '');
    expect(solvedChallengeTiers(spec, noSlots, [])).toEqual([]);
    expect(isChallengeSolved(spec, noSlots, [])).toBe(false);
  });
});

describe('防作弊绕过与高级词法边界', () => {
  it('拦截 `-- /- ... -- -/` 注释混淆绕过、`sorryAx` 与 `xyzzyAxiom`', () => {
    const commentBypass = `-- /-
axiom cheat : False
-- -/
theorem add_zero (a : Nat) : a + 0 = a := cheat.elim
theorem zero_add (a : Nat) : 0 + a = a := cheat.elim`;
    expect(isExerciseSolved(STARTER, commentBypass, [])).toBe(false);

    const withSorryAx = `theorem add_zero (a : Nat) : a + 0 = a := sorryAx _ false
theorem zero_add (a : Nat) : 0 + a = a := by simp`;
    expect(isExerciseSolved(STARTER, withSorryAx, [])).toBe(false);

    const withXyzzyAx = `theorem add_zero (a : Nat) : a + 0 = a := xyzzyAxiom _
theorem zero_add (a : Nat) : 0 + a = a := by simp`;
    expect(isExerciseSolved(STARTER, withXyzzyAx, [])).toBe(false);
  });

  it('verdict 与 bugfix 模式拒绝 SORRY_DIAGNOSTIC 警告', () => {
    const verdictSpec = CHALLENGES.find((challenge) => challenge.slug === 'nat-sub-trap')!;
    const bugfixSpec = CHALLENGES.find((challenge) => challenge.slug === 'clamp-contract')!;
    const sorryDiag = [{ severity: 2, message: "declaration uses 'sorry'" }];

    expect(
      isChallengeSolved(
        {
          mode: verdictSpec.mode,
          starter: verdictSpec.starter.zh,
          ...(verdictSpec.verdict !== undefined ? { verdict: verdictSpec.verdict } : {}),
          ...(verdictSpec.requiredConclusion !== undefined
            ? { requiredConclusion: verdictSpec.requiredConclusion }
            : {}),
        },
        verdictSpec.solution.zh,
        sorryDiag,
      ),
    ).toBe(false);

    expect(
      isChallengeSolved(
        {
          mode: bugfixSpec.mode,
          starter: bugfixSpec.starter.zh,
          ...(bugfixSpec.requiredConclusion !== undefined
            ? { requiredConclusion: bugfixSpec.requiredConclusion }
            : {}),
        },
        bugfixSpec.solution.zh,
        sorryDiag,
      ),
    ).toBe(false);
  });

  it('支持 Unicode、命名空间、`«...»` 标识符以及默认参数 `(x : Nat := 0)` 的顶层 `:=` 截断', () => {
    const code = `theorem Foo.bar_α (x : Nat := 0) : x = x := by
  sorry
theorem «my theorem» : True := by
  sorry`;
    expect(declarationNames(code)).toEqual(['Foo.bar_α', '«my theorem»']);
    expect(theoremHeaders(code)).toEqual([
      'theorem Foo.bar_α (x : Nat := 0) : x = x :=',
      'theorem «my theorem» : True :=',
    ]);
  });

  it('拦截字符串字面量伪造定理头与 requiredConclusion 结论片段', () => {
    const decoyExercise = `def decoy : String := "theorem add_zero (a : Nat) : a + 0 = a :="
theorem add_zero : True := trivial
theorem zero_add (a : Nat) : 0 + a = a := by simp`;
    expect(isExerciseSolved(STARTER, decoyExercise, [])).toBe(false);

    const bugfixSpec = CHALLENGES.find((challenge) => challenge.slug === 'clamp-contract')!;
    const decoyBugfix = `def decoy : String := "lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi"
theorem clamp_in_range : True := trivial`;
    expect(
      isChallengeSolved(
        {
          mode: bugfixSpec.mode,
          starter: bugfixSpec.starter.zh,
          ...(bugfixSpec.requiredConclusion !== undefined
            ? { requiredConclusion: bugfixSpec.requiredConclusion }
            : {}),
        },
        decoyBugfix,
        [],
      ),
    ).toBe(false);
  });

  it('拦截 native_decide / extern / implemented_by / partial / macro / elab / syntax / notation / local / infix / infixl / infixr / prefix / postfix / scoped / attribute / set_option', () => {
    for (const kw of [
      'native_decide',
      'extern',
      'implemented_by',
      'partial',
      'macro',
      'elab',
      'syntax',
      'notation',
      'local',
      'infix',
      'infixl',
      'infixr',
      'prefix',
      'postfix',
      'scoped',
      'attribute',
      'set_option',
    ]) {
      const code = `${SOLVED}\n${kw}`;
      expect(isExerciseSolved(STARTER, code, []), `should block ${kw}`).toBe(false);
    }
  });

  it("不误伤带撇号的合法标识符（如 prefix' / attribute' / sorry'）", () => {
    for (const ident of ["prefix'", "attribute'", "sorry'"]) {
      const code = `${SOLVED}\nlet ${ident} := 1`;
      expect(isExerciseSolved(STARTER, code, []), `should allow ${ident}`).toBe(true);
    }
  });

  it('悬赏厅拦截槽位外 sorry（如 def hole := sorry）但保留未完成槽位含 sorry 的合法语义', () => {
    const bountySpec = CHALLENGES.find((challenge) => challenge.slug === 'collatz-bounty')!;
    const spec: ChallengeSpec = {
      mode: bountySpec.mode,
      starter: bountySpec.starter.zh,
      ...(bountySpec.bounty !== undefined ? { bounty: bountySpec.bounty } : {}),
    };
    const sorryDiag = [{ severity: 2, message: "declaration uses 'sorry'" }];

    const holeCheat = `def hole {p : Prop} : p := sorry
theorem tier_bronze : ∀ n : Nat, n = n := hole
theorem tier_silver : ∀ n : Nat, n = n := by sorry`;
    expect(solvedChallengeTiers(spec, holeCheat, [])).toEqual([]);
    expect(solvedChallengeTiers(spec, holeCheat, sorryDiag)).toEqual([]);

    // 无任何槽位含 sorry 但 LSP 返回 sorry 诊断时，不应点亮徽章
    const bronzeOnly = bountySpec.solution.zh.replace(/theorem tier_silver[\s\S]*$/, '');
    expect(solvedChallengeTiers(spec, bronzeOnly, sorryDiag)).toEqual([]);

    // 合法部分完成：bronze 已证明，silver 保留 sorry，LSP 返回 sorry 诊断仍点亮 bronze
    const partialLegit = `${bronzeOnly}
theorem tier_silver : ∀ n : Nat, n = n := by
  sorry`;
    expect(solvedChallengeTiers(spec, partialLegit, sorryDiag)).toEqual(['bronze']);
  });
});

const extractHeaderLine = (starter: string, name: string): string => {
  const line = starter.split('\n').find((l) => l.includes(`theorem ${name}`));
  if (!line) throw new Error(`missing starter theorem ${name}`);
  return line.replace(/:=[\s\S]*$/, '').trimEnd();
};

describe('solvedChallengeTiers', () => {
  const bountySpec = CHALLENGES.find((challenge) => challenge.slug === 'collatz-bounty')!;
  const spec: ChallengeSpec = {
    mode: bountySpec.mode,
    starter: bountySpec.starter.zh,
    ...(bountySpec.bounty !== undefined ? { bounty: bountySpec.bounty } : {}),
  };
  const sorryDiag = [{ severity: 2, message: "declaration uses 'sorry'" }];

  it('rejects duplicate or namespaced slot declarations with sorry', () => {
    const duplicateWithSorry = `theorem tier_bronze : ∀ n : Nat, n = n := by rfl
theorem tier_bronze : ∀ n : Nat, n = n := by sorry`;
    expect(solvedChallengeTiers(spec, duplicateWithSorry, [])).toEqual([]);
    expect(solvedChallengeTiers(spec, duplicateWithSorry, sorryDiag)).toEqual([]);

    const namespacedWithSorry = `namespace Fake
theorem tier_bronze : ∀ n : Nat, n = n := by rfl
end Fake
theorem tier_bronze : ∀ n : Nat, n = n := by sorry`;
    expect(solvedChallengeTiers(spec, namespacedWithSorry, [])).toEqual([]);
    expect(solvedChallengeTiers(spec, namespacedWithSorry, sorryDiag)).toEqual([]);
  });

  it('rejects duplicate or namespaced slot declarations without sorry', () => {
    const duplicateNoSorry = `theorem tier_bronze : ∀ n : Nat, n = n := by rfl
theorem tier_bronze : True := trivial`;
    expect(solvedChallengeTiers(spec, duplicateNoSorry, [])).toEqual([]);

    const namespacedNoSorry = `namespace Fake
theorem tier_bronze : ∀ n : Nat, n = n := by rfl
end Fake
theorem tier_bronze : ∀ n : Nat, n = n := by rfl`;
    expect(solvedChallengeTiers(spec, namespacedNoSorry, [])).toEqual([]);
  });

  it('拦截直接或经由槽位外辅助声明的跨槽位 sorry 洗白，且不误伤无关干净槽位', () => {
    const bronzeSolved = bountySpec.solution.zh.replace(/theorem tier_silver[\s\S]*$/, '').trim();
    const silverHeader = extractHeaderLine(bountySpec.starter.zh, 'tier_silver');
    const bronzeHeader = extractHeaderLine(bountySpec.starter.zh, 'tier_bronze');

    // 直接引用含 sorry 的兄弟槽位
    const directLaunder = `${bronzeHeader} := by sorry
${silverHeader} := by exact tier_bronze`;
    expect(solvedChallengeTiers(spec, directLaunder, sorryDiag)).toEqual([]);

    // 经由槽位外 helper 间接传递引用
    const transitiveLaunder = `${bronzeHeader} := by sorry
theorem helper_bridge : True := by
  have _ := @tier_bronze
  trivial
${silverHeader} := by
  have _ := helper_bridge
  rfl`;
    expect(solvedChallengeTiers(spec, transitiveLaunder, sorryDiag)).toEqual([]);

    // 无关槽位保持干净：silver 含 sorry 且被外部 helper 引用，不影响已独立证明的 bronze
    const unrelatedClean = `${bronzeSolved}
${silverHeader} := by sorry
theorem unused_helper : True := by
  have _ := @tier_silver
  trivial`;
    expect(solvedChallengeTiers(spec, unrelatedClean, sorryDiag)).toEqual(['bronze']);
  });
});

describe('isExerciseSolved header integrity', () => {
  const stringStarter = `theorem greeting_eq : "hello" = "hello" := by
  sorry`;

  it('accepts valid solutions with string literals in theorem signatures', () => {
    const valid = `theorem greeting_eq : "hello" = "hello" := by
  rfl`;
    expect(isExerciseSolved(stringStarter, valid, [])).toBe(true);
  });

  it('rejects tampered string literals in theorem signatures', () => {
    const tampered = `theorem greeting_eq : "world" = "world" := by
  rfl`;
    expect(isExerciseSolved(stringStarter, tampered, [])).toBe(false);
  });

  it('rejects duplicate theorem declarations matching starter names', () => {
    const duplicate = `theorem greeting_eq : "hello" = "hello" := by rfl
theorem greeting_eq : True := trivial`;
    expect(isExerciseSolved(stringStarter, duplicate, [])).toBe(false);
  });
});
