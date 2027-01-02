import { describe, expect, it } from 'vitest';
import { explainDiagnostic } from './lean-diagnostic-hints';

describe('explainDiagnostic', () => {
  it('命中分号、圆括号、Prop 交出、未知引理与 rw/rfl/sorry/语法等高频新手坑', () => {
    expect(
      explainDiagnostic(
        { message: 'unsolved goals\n⊢ Q', range: { start: { line: 0 } } },
        'theorem t := by\n  intro hpq hqr hp; apply hpq',
        'zh',
      ),
    ).toContain('分号');

    expect(
      explainDiagnostic(
        { message: 'unsolved goals\n⊢ ∃ k, 6 = 2 * k', range: { start: { line: 0 } } },
        'example : 2 ∣ 6 := by\n  exact (3, rfl)',
        'zh',
      ),
    ).toContain('尖括号');

    expect(
      explainDiagnostic(
        { message: 'Type mismatch\n  P\nhas type\n  Prop\nbut is expected to have type\n  P' },
        'exact P',
        'zh',
      ),
    ).toContain('命题本身');

    expect(
      explainDiagnostic({ message: "Unknown identifier 'Array.getElem?_eq_some'" }, '', 'zh'),
    ).toContain('引理');
    expect(
      explainDiagnostic(
        { message: "tactic 'rewrite' failed, did not find instance of the pattern" },
        '',
        'zh',
      ),
    ).toContain('rw [←');
    expect(explainDiagnostic({ message: "tactic 'rfl' failed" }, '', 'zh')).toContain('rfl');
    expect(explainDiagnostic({ message: 'omega could not prove the goal' }, '', 'zh')).toContain(
      '自动策略',
    );
    expect(explainDiagnostic({ message: "declaration uses 'sorry'" }, '', 'zh')).toContain('sorry');
    expect(explainDiagnostic({ message: 'expected token' }, '', 'zh')).toContain('语法');
    expect(
      explainDiagnostic({ message: 'Type mismatch\n  Nat\nexpected String' }, '', 'zh'),
    ).toContain('类型不匹配');
    expect(explainDiagnostic({ message: 'unsolved goals\n⊢ True' }, 'sorry', 'zh')).toContain(
      'Goal',
    );
  });

  it('英文模式返回纯英文提示，缺 Std/Batteries 与未知无害信息返回 null', () => {
    const enHint = explainDiagnostic({ message: "tactic 'rfl' failed" }, '', 'en');
    expect(enHint).toContain('rfl');
    expect(enHint).not.toMatch(/[\u4e00-\u9fff]/);
    expect(explainDiagnostic({ message: "unknown module prefix 'Std'" }, '', 'zh')).toBeNull();
    expect(explainDiagnostic({ message: 'Nat.add : Nat → Nat → Nat' }, '', 'zh')).toBeNull();
  });

  it('为调用栈溢出报错返回双语可执行提示并优先于通用规则', () => {
    const messages = [
      'RangeError: Maximum call stack size exceeded',
      'Lean pthread failed: Uncaught RangeError: Maximum call stack size exceeded',
      'stack overflow',
    ];
    for (const message of messages) {
      const zhHint = explainDiagnostic({ message }, 'by\n  rfl; simp', 'zh');
      expect(zhHint).toContain('调用栈');
      expect(zhHint).toContain('omega');
      expect(zhHint).toContain('grind');
      expect(zhHint).toContain('simp');

      const enHint = explainDiagnostic({ message }, 'by\n  rfl; simp', 'en');
      expect(enHint).toContain('call stack');
      expect(enHint).toContain('omega');
      expect(enHint).toContain('grind');
      expect(enHint).toContain('simp');
      expect(enHint).not.toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it('为 pthread 线程池耗尽报错返回双语可执行提示并优先于调用栈溢出', () => {
    const messages = [
      'Lean worker exhausted its pthread pool (8 workers)',
      'Lean LSP exhausted its pthread pool (16 active)',
      'pthread pool exhausted',
      'pthread pool is exhausted',
      'pthread pool exhausted after Maximum call stack size exceeded',
    ];
    for (const message of messages) {
      const zhHint = explainDiagnostic({ message }, '', 'zh');
      expect(zhHint).toContain('线程池');
      expect(zhHint).toContain('Mathlib');

      const enHint = explainDiagnostic({ message }, '', 'en');
      expect(enHint).toContain('pthread pool');
      expect(enHint).toContain('Mathlib');
      expect(enHint).not.toMatch(/[\u4e00-\u9fff]/);
    }
  });

  it('不会将无关运行时或标识符消息误判为栈溢出或线程池耗尽', () => {
    expect(
      explainDiagnostic({ message: 'pthread pool initialized with 16 workers' }, '', 'zh'),
    ).toBeNull();
    expect(explainDiagnostic({ message: 'exhausted retry budget' }, '', 'zh')).toBeNull();
    expect(explainDiagnostic({ message: 'RangeError: Invalid array length' }, '', 'zh')).toBeNull();
    expect(explainDiagnostic({ message: 'call stack trace unavailable' }, '', 'zh')).toBeNull();
    expect(
      explainDiagnostic({ message: "Unknown identifier 'stack_overflow'" }, '', 'zh'),
    ).toContain('引理');
  });
});
