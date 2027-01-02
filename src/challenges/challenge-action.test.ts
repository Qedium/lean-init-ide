import { describe, expect, it } from 'vitest';
import { applyChallengeTactic, challengeTacticAction } from './challenge-action';
import type { ChallengeTactic } from './challenges';

const tactic = (overrides: Partial<ChallengeTactic> = {}): ChallengeTactic => ({
  label: { zh: '测试出招卡', en: 'Test card' },
  insert: { zh: 'by decide', en: 'by decide' },
  description: { zh: '测试', en: 'test' },
  ...overrides,
});

describe('challengeTacticAction', () => {
  it('默认按 replace-sorry 处理', () => {
    expect(challengeTacticAction(tactic())).toBe('replace-sorry');
  });
});

describe('applyChallengeTactic', () => {
  it('只替换第一个未注释的 sorry，注释里的 sorry 不算数', () => {
    const code = `-- 这里写 sorry 只是示例
theorem demo : True := by
  -- 不要动注释里的 sorry
  sorry
`;
    const next = applyChallengeTactic(code, tactic(), 'zh');
    expect(next).toContain('theorem demo : True := by');
    expect(next).toContain('by decide');
    expect(next).not.toMatch(/^\s*sorry\s*$/m);
    expect(next.match(/这里写 sorry 只是示例/g)).toHaveLength(1);
  });

  it('跳过块注释里的 sorry', () => {
    const code = `/- sorry -/
theorem demo : True := by
  sorry
`;
    const next = applyChallengeTactic(code, tactic(), 'zh');
    expect(next).toContain('/- sorry -/');
    expect(next).toContain('by decide');
  });

  it('没有 sorry 时替换最后一条定理的证明部分，而不是把文件插坏', () => {
    const code = `def demo : Nat := 1

theorem first : True := by
  trivial

theorem second : True := by
  trivial
`;
    const next = applyChallengeTactic(
      code,
      tactic({ insert: { zh: 'exact True.intro', en: 'exact True.intro' } }),
      'zh',
    );
    expect(next).toContain('theorem first : True := by\n  trivial');
    expect(next).toContain('theorem second : True := by\n  exact True.intro');
  });

  it('没有 sorry 且片段已以独立 by 开头时不重复拼接 by', () => {
    const code = `theorem demo : 1 + 1 = 2 := by
  rfl
`;
    const inline = applyChallengeTactic(
      code,
      tactic({ insert: { zh: '  by decide  ', en: '  by decide  ' } }),
      'zh',
    );
    expect(inline).toBe('theorem demo : 1 + 1 = 2 := by\n  decide');

    const multiline = applyChallengeTactic(
      code,
      tactic({ insert: { zh: '  by\n  simp', en: '  by\n  simp' } }),
      'zh',
    );
    expect(multiline).toBe('theorem demo : 1 + 1 = 2 := by\n  simp');

    const indentedBlock = applyChallengeTactic(
      code,
      tactic({
        insert: {
          zh: 'by\n    have h : 1 + 1 = 2 := rfl\n    exact h',
          en: 'by\n    have h : 1 + 1 = 2 := rfl\n    exact h',
        },
      }),
      'zh',
    );
    expect(indentedBlock).toBe(
      'theorem demo : 1 + 1 = 2 := by\n    have h : 1 + 1 = 2 := rfl\n    exact h',
    );

    const bareBy = applyChallengeTactic(code, tactic({ insert: { zh: 'by', en: 'by' } }), 'zh');
    expect(bareBy).toBe('theorem demo : 1 + 1 = 2 := by');

    const unindentedNewline = applyChallengeTactic(
      code,
      tactic({ insert: { zh: 'by\nsimp', en: 'by\nsimp' } }),
      'zh',
    );
    expect(unindentedNewline).toBe('theorem demo : 1 + 1 = 2 := by\n  simp');
  });

  it('没有 sorry 时保留以 by 开头的标识符和策略名', () => {
    const code = `theorem demo : True := by
  trivial
`;
    const ident = applyChallengeTactic(code, tactic({ insert: { zh: 'byte', en: 'byte' } }), 'zh');
    expect(ident).toBe('theorem demo : True := by\n  byte');

    const byCases = applyChallengeTactic(
      code,
      tactic({
        insert: {
          zh: 'by_cases h : True\n  · exact h\n  · trivial',
          en: 'by_cases h : True\n  · exact h\n  · trivial',
        },
      }),
      'zh',
    );
    expect(byCases).toBe(
      'theorem demo : True := by\n  by_cases h : True\n  · exact h\n  · trivial',
    );
  });

  it('set-code 直接返回该语言的完整文件', () => {
    const next = applyChallengeTactic(
      'old',
      tactic({
        action: 'set-code',
        insert: { zh: '-- 中文\n#check Nat', en: '-- English\n#check Nat' },
      }),
      'en',
    );
    expect(next).toBe('-- English\n#check Nat');
  });

  it('既没有 sorry 也没有定理时回退到片段本身', () => {
    expect(applyChallengeTactic('-- 空文件', tactic(), 'zh')).toBe('by decide');
  });

  it('跳过字符串与 `-- /-` 混淆注释中的 sorry，且默认参数 `(x : Nat := 0)` 不误截断证明替换', () => {
    const withStr = `def note := "sorry"
-- /-
theorem demo (x : Nat := 0) : x = x := by
  sorry
`;
    const next = applyChallengeTactic(withStr, tactic({ insert: { zh: 'rfl', en: 'rfl' } }), 'zh');
    expect(next).toContain('def note := "sorry"');
    expect(next).toContain('  rfl');
    expect(next).not.toMatch(/^\s*sorry\s*$/m);

    const noSorry = `theorem demo (x : Nat := 0) : x = x := by
  rfl
`;
    const replaced = applyChallengeTactic(
      noSorry,
      tactic({ insert: { zh: 'exact Eq.refl x', en: 'exact Eq.refl x' } }),
      'zh',
    );
    expect(replaced).toContain('theorem demo (x : Nat := 0) : x = x := by\n  exact Eq.refl x');
  });
});
