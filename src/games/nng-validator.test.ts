// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { nngLevelBySlug } from './nng-levels';
import { validateNngProof } from './nng-validator';

describe('NNG 战术白名单校验', () => {
  const level1 = nngLevelBySlug('tutorial-1')!;
  const level2 = nngLevelBySlug('tutorial-2')!;
  const add1 = nngLevelBySlug('addition-1')!;

  it('含 sorry、编译错误或篡改定理头时不予通关', () => {
    expect(validateNngProof(level1, level1.starter.zh, [], 'zh')).toEqual({
      ok: false,
      reason: 'not-solved',
    });
    expect(
      validateNngProof(level1, level1.solution.zh, [{ severity: 1, message: 'err' }], 'zh'),
    ).toEqual({
      ok: false,
      reason: 'not-solved',
    });
  });

  it('拦截 omega / ring 等跳步自动化，但放行上游 NNG4 教学的 simp', () => {
    const withOmega = 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  omega\n';
    expect(validateNngProof(level1, withOmega, [], 'zh')).toEqual({
      ok: false,
      reason: 'forbidden-tactic',
      token: 'omega',
    });
    const withSimp = 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  simp\n';
    expect(validateNngProof(level1, withSimp, [], 'zh')).toEqual({
      ok: false,
      reason: 'locked-tactic',
      token: 'simp',
    });
  });

  it('拦截本关尚未解锁的战术（例如 tutorial-1 用 rw、tutorial-2 用 induction）', () => {
    const rwInLevel1 = 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  rw []\n';
    expect(validateNngProof(level1, rwInLevel1, [], 'zh')).toEqual({
      ok: false,
      reason: 'locked-tactic',
      token: 'rw',
    });

    const indInLevel2 =
      'theorem tutorial_2 (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7) := by\n  induction x with | zero => rw [h] | succ _ _ => rw [h]\n';
    expect(validateNngProof(level2, indInLevel2, [], 'zh')).toEqual({
      ok: false,
      reason: 'locked-tactic',
      token: 'induction',
    });
  });

  it('注释里的禁用词不误报，合法手写证明返回紧凑字符数', () => {
    const withComment =
      'theorem zero_add (n : ℕ) : 0 + n = n := by\n  -- 不用 simp\n  induction n with\n  | zero => rw [add_zero]\n  | succ d hd => rw [add_succ, hd]\n';
    const result = validateNngProof(add1, withComment, [], 'zh');
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.codeChars).toBeGreaterThan(20);
  });

  it('拦截 `-- /- ... -- -/` 注释混淆绕过、`exact?`/`apply?`/`rw?` 与 `xyzzyAxiom`', () => {
    const commentBypass =
      'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  -- /-\n  omega\n  -- -/\n';
    expect(validateNngProof(level1, commentBypass, [], 'zh')).toEqual({
      ok: false,
      reason: 'forbidden-tactic',
      token: 'omega',
    });

    for (const qTactic of ['exact?', 'apply?', 'rw?']) {
      const code = `theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  ${qTactic}\n`;
      expect(validateNngProof(level1, code, [], 'zh')).toEqual({
        ok: false,
        reason: 'forbidden-tactic',
        token: qTactic,
      });
    }

    const xyzzyAx =
      'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  exact xyzzyAxiom _\n';
    expect(validateNngProof(level1, xyzzyAx, [], 'zh')).toEqual({
      ok: false,
      reason: 'not-solved',
    });
  });

  it('锁定战术仅在 tactic-head 位置触发，局部变量名 left/right/use 不误报', () => {
    const levelWithIntro = {
      starter: {
        zh: 'theorem demo (P : Prop) : P → P := by\n  sorry\n',
        en: 'theorem demo (P : Prop) : P → P := by\n  sorry\n',
      },
      allowedTactics: ['intro', 'exact'] as const,
    };
    const varNamedLeft = 'theorem demo (P : Prop) : P → P := by\n  intro left\n  exact left\n';
    expect(validateNngProof(levelWithIntro, varNamedLeft, [], 'zh')).toEqual({
      ok: true,
      codeChars: expect.any(Number),
    });

    const varNamedUse = 'theorem demo (P : Prop) : P → P := by\n  intro use\n  exact use\n';
    expect(validateNngProof(levelWithIntro, varNamedUse, [], 'zh')).toEqual({
      ok: true,
      codeChars: expect.any(Number),
    });

    const realLeftTactic = 'theorem demo (P : Prop) : P → P := by\n  intro h\n  left\n';
    expect(validateNngProof(levelWithIntro, realLeftTactic, [], 'zh')).toEqual({
      ok: false,
      reason: 'locked-tactic',
      token: 'left',
    });
  });

  it('拦截 first | rw [...]、rfl <|> rw [...] 组合子绕过与 bv_decide', () => {
    const firstPipeBypass =
      'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  first | rw []\n';
    expect(validateNngProof(level1, firstPipeBypass, [], 'zh')).toEqual({
      ok: false,
      reason: 'locked-tactic',
      token: 'rw',
    });

    const orElseBypass =
      'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  rfl <|> rw []\n';
    expect(validateNngProof(level1, orElseBypass, [], 'zh')).toEqual({
      ok: false,
      reason: 'locked-tactic',
      token: 'rw',
    });

    const withBvDecide =
      'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  bv_decide\n';
    expect(validateNngProof(level1, withBvDecide, [], 'zh')).toEqual({
      ok: false,
      reason: 'forbidden-tactic',
      token: 'bv_decide',
    });
  });
});

describe('validateNngProof', () => {
  const level1 = nngLevelBySlug('tutorial-1')!;

  it('拦截带括号的组合子与证明体开头的括号战术', () => {
    const cases: ReadonlyArray<{ code: string; token: string }> = [
      {
        code: 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  try (simp)\n',
        token: 'simp',
      },
      {
        code: 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  try ((simp))\n',
        token: 'simp',
      },
      {
        code: 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  repeat (rw [add_zero])\n',
        token: 'rw',
      },
      {
        code: 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  all_goals (decide)\n',
        token: 'decide',
      },
      {
        code: 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by (simp)\n',
        token: 'simp',
      },
    ];

    for (const item of cases) {
      expect(validateNngProof(level1, item.code, [], 'zh')).toEqual({
        ok: false,
        reason: 'locked-tactic',
        token: item.token,
      });
    }
  });

  it('不对 if/then/else 项表达式或换行后的括号参数误报', () => {
    const termLevel = {
      starter: {
        zh: 'theorem demo (n : ℕ) (left right : Nat) : Nat := by\n  sorry\n',
        en: 'theorem demo (n : ℕ) (left right : Nat) : Nat := by\n  sorry\n',
      },
      allowedTactics: ['exact'] as const,
    };

    const ifExpr =
      'theorem demo (n : ℕ) (left right : Nat) : Nat := by\n  exact if n = 0 then left else right\n';
    expect(validateNngProof(termLevel, ifExpr, [], 'zh')).toEqual({
      ok: true,
      codeChars: expect.any(Number),
    });

    const multilineParenArg =
      'theorem demo (n : ℕ) (left right : Nat) : Nat := by\n  exact f\n  (left)\n';
    expect(validateNngProof(termLevel, multilineParenArg, [], 'zh')).toEqual({
      ok: true,
      codeChars: expect.any(Number),
    });
  });

  it('拦截 ASCII 聚焦点号 `.` 引导的锁定战术且不对限定名或 `..` 误报', () => {
    const blockedCases = [
      {
        code: 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by . decide\n',
        token: 'decide',
      },
      {
        code: 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  . rw [add_zero]\n',
        token: 'rw',
      },
      {
        code: 'theorem tutorial_1 (x q : ℕ) : 37 * x + q = 37 * x + q := by\n  . (simp)\n',
        token: 'simp',
      },
    ];

    for (const item of blockedCases) {
      expect(validateNngProof(level1, item.code, [], 'zh')).toEqual({
        ok: false,
        reason: 'locked-tactic',
        token: item.token,
      });
    }

    const safeLevel = {
      starter: {
        zh: 'theorem demo (h : Nat) (left : Nat) : Nat := by\n  sorry\n',
        en: 'theorem demo (h : Nat) (left : Nat) : Nat := by\n  sorry\n',
      },
      allowedTactics: ['exact'] as const,
    };

    const safeCases = [
      'theorem demo (h : Nat) (left : Nat) : Nat := by\n  exact Nat.add h 1\n',
      'theorem demo (h : Nat) (left : Nat) : Nat := by\n  exact h.symm\n',
      'theorem demo (h : Nat) (left : Nat) : Nat := by\n  exact Foo.simp\n',
      'theorem demo (h : Nat) (left : Nat) : Nat := by\n  exact 1.5\n',
      'theorem demo (h : Nat) (left : Nat) : Nat := by\n  exact f .. left\n',
    ];

    for (const code of safeCases) {
      expect(validateNngProof(safeLevel, code, [], 'zh')).toEqual({
        ok: true,
        codeChars: expect.any(Number),
      });
    }
  });

  it("仅剥离作为战术块前缀的 `by`，保留无 `by` 与 `by_cases`/`byte`/`by'`/`byα` 等标识符", () => {
    const rflLevel = {
      starter: {
        zh: 'theorem demo (a : Nat) : a = a := by\n  sorry\n',
        en: 'theorem demo (a : Nat) : a = a := by\n  sorry\n',
      },
      allowedTactics: ['rfl'] as const,
    };

    const withBySpace = 'theorem demo (a : Nat) : a = a := by rfl\n';
    const withByNewline = 'theorem demo (a : Nat) : a = a := by\n  rfl\n';
    const withByCrlf = 'theorem demo (a : Nat) : a = a := by\r\n  rfl\r\n';
    const withoutBy = 'theorem demo (a : Nat) : a = a := rfl\n';

    expect(validateNngProof(rflLevel, withBySpace, [], 'zh')).toEqual({ ok: true, codeChars: 3 });
    expect(validateNngProof(rflLevel, withByNewline, [], 'zh')).toEqual({ ok: true, codeChars: 3 });
    expect(validateNngProof(rflLevel, withByCrlf, [], 'zh')).toEqual({ ok: true, codeChars: 3 });
    expect(validateNngProof(rflLevel, withoutBy, [], 'zh')).toEqual({ ok: true, codeChars: 3 });

    expect(
      validateNngProof(rflLevel, 'theorem demo (a : Nat) : a = a := by(simp)\n', [], 'zh'),
    ).toEqual({
      ok: false,
      reason: 'locked-tactic',
      token: 'simp',
    });
    expect(
      validateNngProof(rflLevel, 'theorem demo (a : Nat) : a = a := by·rfl\n', [], 'zh'),
    ).toEqual({
      ok: true,
      codeChars: 4,
    });

    const identCases: ReadonlyArray<{ name: string; expectedChars: number }> = [
      { name: 'by_cases', expectedChars: 'by_cases'.length },
      { name: 'byte', expectedChars: 'byte'.length },
      { name: "by'", expectedChars: "by'".length },
      { name: 'byα', expectedChars: 'byα'.length },
    ];
    for (const item of identCases) {
      const identLevel = {
        starter: {
          zh: `theorem demo (${item.name} : Nat) : Nat := sorry\n`,
          en: `theorem demo (${item.name} : Nat) : Nat := sorry\n`,
        },
        allowedTactics: ['rfl'] as const,
      };
      const code = `theorem demo (${item.name} : Nat) : Nat := ${item.name}\n`;
      expect(validateNngProof(identLevel, code, [], 'zh')).toEqual({
        ok: true,
        codeChars: item.expectedChars,
      });
    }

    const byContraCode = 'theorem demo (a : Nat) : a = a := by_contra h\n';
    expect(validateNngProof(rflLevel, byContraCode, [], 'zh')).toEqual({
      ok: false,
      reason: 'locked-tactic',
      token: 'by_contra',
    });
  });
});
