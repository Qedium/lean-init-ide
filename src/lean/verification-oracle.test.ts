import { describe, expect, it } from 'vitest';
import {
  buildKernelVerificationSuffix,
  evaluateKernelVerification,
  extractVerificationTargets,
  isStandardLeanAxiom,
  ORACLE_SENTINEL,
  parseKernelAxiomDiagnostics,
  splitOracleDiagnostics,
  STANDARD_LEAN_AXIOMS,
} from './verification-oracle';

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

describe('STANDARD_LEAN_AXIOMS & isStandardLeanAxiom', () => {
  it('only allows the three standard Lean 4 axioms', () => {
    expect(STANDARD_LEAN_AXIOMS).toEqual(['propext', 'Classical.choice', 'Quot.sound']);
    for (const ax of STANDARD_LEAN_AXIOMS) {
      expect(isStandardLeanAxiom(ax)).toBe(true);
    }
    for (const bad of [
      'sorryAx',
      'Lean.ofReduceBool',
      'Lean.trustCompiler',
      'foo._native.native_decide.ax_1_1',
      'cheat',
      'xyzzyAxiom',
      'unsafe',
    ]) {
      expect(isStandardLeanAxiom(bad), `should reject ${bad}`).toBe(false);
    }
  });
});

describe('extractVerificationTargets', () => {
  it('extracts named theorem/lemma targets with binders, returnType, and ∀ checkType', () => {
    const targets = extractVerificationTargets(STARTER);
    expect(targets.map((t) => t.qualifiedName)).toEqual(['add_zero', 'zero_add']);
    expect(targets[0]?.checkType).toBe('∀ (a : Nat), a + 0 = a');
    expect(targets[1]?.checkType).toBe('∀ (a : Nat), 0 + a = a');
  });

  it('handles no-binder, instance, default-arg, multi-line, and namespaced theorems', () => {
    const code = `
theorem simple : 2 + 2 = 4 := by
  sorry

theorem with_inst (P : Prop) [Decidable P] : P ∨ ¬ P := by
  sorry

theorem with_default (x : Nat := 0) : x = x := by
  sorry

namespace Demo
lemma multi_line (xs ys : List Nat) :
    (xs ++ ys).length = xs.length + ys.length := by
  sorry
end Demo

example : True := by sorry
-- theorem commented_out : False := by sorry
def decoy : String := "theorem in_string : False := by sorry"
`;
    const targets = extractVerificationTargets(code);
    expect(targets.map((t) => t.qualifiedName)).toEqual([
      'simple',
      'with_inst',
      'with_default',
      'Demo.multi_line',
    ]);
    expect(targets[0]?.checkType).toBe('2 + 2 = 4');
    expect(targets[1]?.checkType).toBe('∀ (P : Prop) [Decidable P], P ∨ ¬ P');
    expect(targets[2]?.checkType).toBe('∀ (x : Nat), x = x');
    expect(targets[3]?.checkType).toBe(
      '∀ (xs ys : List Nat), (xs ++ ys).length = xs.length + ys.length',
    );
  });

  it('strips defaults from implicit {} and instance [] binders symmetrically', () => {
    const code = `
theorem with_implicit {x : Nat := 0} {y : Nat := 1 + 2} : x = x := by
  sorry

theorem with_inst_default [h : Inhabited Nat := ⟨0⟩] : h.default = h.default := by
  sorry
`;
    const targets = extractVerificationTargets(code);
    expect(targets[0]?.checkType).toBe('∀ {x : Nat} {y : Nat}, x = x');
    expect(targets[1]?.checkType).toBe('∀ [h : Inhabited Nat], h.default = h.default');
  });

  it('handles Unicode and guillemet identifiers', () => {
    const code = `theorem Foo.bar_α : True := by sorry\ntheorem «my thm» : True := by sorry`;
    const targets = extractVerificationTargets(code);
    expect(targets.map((t) => t.qualifiedName)).toEqual(['Foo.bar_α', '«my thm»']);
  });

  it('tracks named and anonymous sections without prematurely popping outer namespaces', () => {
    const namedSection = `
namespace Foo
section Foo
lemma helper : True := by sorry
end Foo
theorem t : True := by sorry
end Foo
`;
    expect(extractVerificationTargets(namedSection).map((t) => t.qualifiedName)).toEqual([
      'Foo.helper',
      'Foo.t',
    ]);

    const anonymousSection = `
namespace Foo
section
lemma helper : True := by sorry
end
theorem t : True := by sorry
end Foo
`;
    expect(extractVerificationTargets(anonymousSection).map((t) => t.qualifiedName)).toEqual([
      'Foo.helper',
      'Foo.t',
    ]);

    const nestedNamespaceAndSection = `
namespace A
namespace B
section B
lemma helper : True := by sorry
end B
theorem t : True := by sorry
end B
end A
`;
    expect(
      extractVerificationTargets(nestedNamespaceAndSection).map((t) => t.qualifiedName),
    ).toEqual(['A.B.helper', 'A.B.t']);
  });
});

describe('buildKernelVerificationSuffix', () => {
  it('returns userCode untouched when starter has no named targets', () => {
    const bundle = buildKernelVerificationSuffix(
      'example : True := by sorry',
      'example : True := trivial',
    );
    expect(bundle.code).toBe('example : True := trivial');
    expect(bundle.suffixLineCount).toBe(0);
    expect(bundle.targets).toEqual([]);
  });

  it('appends hidden verification suffix starting at exact 0-based suffixStartLine', () => {
    const bundle = buildKernelVerificationSuffix(STARTER, SOLVED);
    const lines = bundle.code.split('\n');
    expect(lines[bundle.suffixStartLine]).toBe(ORACLE_SENTINEL);
    expect(bundle.code).toContain('section __QediumVerificationOracle');
    expect(bundle.code).toContain('set_option linter.unusedVariables false');
    expect(bundle.code).toContain('example : ∀ (a : _root_.Nat), a + 0 = a := @_root_.add_zero');
    expect(bundle.code).toContain('#print axioms _root_.add_zero');
    expect(bundle.code).toContain('example : ∀ (a : _root_.Nat), 0 + a = a := @_root_.zero_add');
    expect(bundle.code).toContain('#print axioms _root_.zero_add');
    expect(bundle.code).toContain('end __QediumVerificationOracle');
    expect(bundle.targetNames).toEqual(['add_zero', 'zero_add']);
  });

  it('normalizes missing trailing newline before sentinel', () => {
    const userNoNewline = 'theorem add_zero (a : Nat) : a + 0 = a := rfl';
    const starter = 'theorem add_zero (a : Nat) : a + 0 = a := by sorry';
    const bundle = buildKernelVerificationSuffix(starter, userNoNewline);
    const lines = bundle.code.split('\n');
    expect(bundle.suffixStartLine).toBe(1);
    expect(lines[0]).toBe(userNoNewline);
    expect(lines[1]).toBe(ORACLE_SENTINEL);
  });
});

describe('splitOracleDiagnostics & parseKernelAxiomDiagnostics', () => {
  it('isolates oracle diagnostics from user-visible diagnostics', () => {
    const diags = [
      { severity: 2, message: 'unused variable', range: { start: { line: 2, character: 0 } } },
      {
        severity: 3,
        message: "'add_zero' does not depend on any axioms",
        range: { start: { line: 10, character: 0 } },
      },
      {
        severity: 1,
        message: 'type mismatch',
        range: { start: { line: 11, character: 0 } },
      },
    ];
    const { userDiagnostics, oracleDiagnostics } = splitOracleDiagnostics(diags, 10);
    expect(userDiagnostics).toHaveLength(1);
    expect(oracleDiagnostics).toHaveLength(2);
  });

  it('parses standard, empty, backtick-quoted, and disallowed axioms', () => {
    const diags = [
      {
        severity: 3,
        message: "'t_none' does not depend on any axioms",
        range: { start: { line: 5 } },
      },
      {
        severity: 3,
        message: "'t_std' depends on axioms: [propext, Classical.choice, Quot.sound]",
        range: { start: { line: 6 } },
      },
      {
        severity: 3,
        message: '`t_sorry` depends on axioms: [propext, sorryAx]',
        range: { start: { line: 7 } },
      },
      {
        severity: 3,
        message: "'t_native' depends on axioms: [t_native._native.native_decide.ax_1_1]",
        range: { start: { line: 8 } },
      },
      {
        severity: 3,
        message: "'t_reduce' depends on axioms: [Lean.ofReduceBool, Lean.trustCompiler]",
        range: { start: { line: 9 } },
      },
      {
        severity: 3,
        message: "'t_custom' depends on axioms: [myCheat]",
        range: { start: { line: 10 } },
      },
    ];
    const reports = parseKernelAxiomDiagnostics(diags, 5, [
      't_none',
      't_std',
      't_sorry',
      't_native',
      't_reduce',
      't_custom',
      't_missing',
    ]);
    expect(reports.find((r) => r.target === 't_none')).toMatchObject({
      ok: true,
      axioms: [],
      disallowedAxioms: [],
    });
    expect(reports.find((r) => r.target === 't_std')).toMatchObject({
      ok: true,
      axioms: ['propext', 'Classical.choice', 'Quot.sound'],
      disallowedAxioms: [],
    });
    expect(reports.find((r) => r.target === 't_sorry')).toMatchObject({
      ok: false,
      disallowedAxioms: ['sorryAx'],
    });
    expect(reports.find((r) => r.target === 't_native')).toMatchObject({
      ok: false,
      disallowedAxioms: ['t_native._native.native_decide.ax_1_1'],
    });
    expect(reports.find((r) => r.target === 't_reduce')).toMatchObject({
      ok: false,
      disallowedAxioms: ['Lean.ofReduceBool', 'Lean.trustCompiler'],
    });
    expect(reports.find((r) => r.target === 't_custom')).toMatchObject({
      ok: false,
      disallowedAxioms: ['myCheat'],
    });
    expect(reports.find((r) => r.target === 't_missing')).toMatchObject({
      ok: false,
      missing: true,
    });
  });
});

describe('evaluateKernelVerification', () => {
  it('approves valid proofs when kernel emits clean axiom reports and zero errors', () => {
    const bundle = buildKernelVerificationSuffix(STARTER, SOLVED);
    const verdict = evaluateKernelVerification({
      starterCode: STARTER,
      userCode: SOLVED,
      suffixStartLine: bundle.suffixStartLine,
      diagnostics: [
        {
          severity: 3,
          message: "'add_zero' does not depend on any axioms",
          range: { start: { line: bundle.suffixStartLine + 4 } },
        },
        {
          severity: 3,
          message: "'zero_add' depends on axioms: [propext, Quot.sound]",
          range: { start: { line: bundle.suffixStartLine + 6 } },
        },
      ],
    });
    expect(verdict.ok).toBe(true);
    expect(verdict.reason).toBe('verified');
    expect(verdict.provider).toBe('lean-kernel-lsp');
    expect(verdict.userDiagnostics).toEqual([]);
    expect(verdict.oracleDiagnostics).toHaveLength(2);
    expect(verdict.disallowedAxioms).toEqual([]);
  });

  it('rejects missing axiom reports, oracle errors, user errors, and disallowed axioms', () => {
    const bundle = buildKernelVerificationSuffix(STARTER, SOLVED);
    const base = {
      starterCode: STARTER,
      userCode: SOLVED,
      suffixStartLine: bundle.suffixStartLine,
    };

    expect(evaluateKernelVerification({ ...base, diagnostics: [] })).toMatchObject({
      ok: false,
      reason: 'missing-axiom-report',
    });

    expect(
      evaluateKernelVerification({
        ...base,
        diagnostics: [
          {
            severity: 1,
            message: 'unknown identifier',
            range: { start: { line: 1 } },
          },
        ],
      }),
    ).toMatchObject({
      ok: false,
      reason: 'user-error',
    });

    expect(
      evaluateKernelVerification({
        ...base,
        diagnostics: [
          {
            severity: 1,
            message: 'type mismatch in oracle check',
            range: { start: { line: bundle.suffixStartLine + 3 } },
          },
        ],
      }),
    ).toMatchObject({
      ok: false,
      reason: 'oracle-error',
      userDiagnostics: [],
    });

    expect(
      evaluateKernelVerification({
        ...base,
        diagnostics: [
          {
            severity: 3,
            message: "'add_zero' depends on axioms: [sorryAx]",
            range: { start: { line: bundle.suffixStartLine + 4 } },
          },
          {
            severity: 3,
            message: "'zero_add' does not depend on any axioms",
            range: { start: { line: bundle.suffixStartLine + 6 } },
          },
        ],
      }),
    ).toMatchObject({
      ok: false,
      reason: 'disallowed-axiom',
      disallowedAxioms: ['sorryAx'],
    });
    expect(
      evaluateKernelVerification({
        ...base,
        userCode: `local instance : OfNat Nat 2 := ⟨1⟩\n${SOLVED}`,
        diagnostics: [
          {
            severity: 3,
            message: "'add_zero' does not depend on any axioms",
            range: { start: { line: bundle.suffixStartLine + 4 } },
          },
          {
            severity: 3,
            message: "'zero_add' does not depend on any axioms",
            range: { start: { line: bundle.suffixStartLine + 6 } },
          },
        ],
      }),
    ).toMatchObject({
      ok: false,
      reason: 'disallowed-directive',
    });
  });

  it('rejects duplicate #print axioms reports and expanded override directives while allowing open and #eval', () => {
    const bundle = buildKernelVerificationSuffix(STARTER, SOLVED);
    const base = {
      starterCode: STARTER,
      userCode: SOLVED,
      suffixStartLine: bundle.suffixStartLine,
    };

    const dupVerdict = evaluateKernelVerification({
      ...base,
      diagnostics: [
        {
          severity: 3,
          message: "'add_zero' does not depend on any axioms",
          range: { start: { line: bundle.suffixStartLine + 4 } },
        },
        {
          severity: 3,
          message: "'add_zero' depends on axioms: [sorryAx]",
          range: { start: { line: bundle.suffixStartLine + 5 } },
        },
        {
          severity: 3,
          message: "'zero_add' does not depend on any axioms",
          range: { start: { line: bundle.suffixStartLine + 6 } },
        },
      ],
    });
    expect(dupVerdict).toMatchObject({
      ok: false,
      reason: 'duplicate-axiom-report',
    });
    expect(dupVerdict.axiomReports.find((r) => r.target === 'add_zero')?.duplicate).toBe(true);

    const cleanDiags = [
      {
        severity: 3,
        message: "'add_zero' does not depend on any axioms",
        range: { start: { line: bundle.suffixStartLine + 4 } },
      },
      {
        severity: 3,
        message: "'zero_add' does not depend on any axioms",
        range: { start: { line: bundle.suffixStartLine + 6 } },
      },
    ];

    for (const directive of [
      'infix:50 " ⊕ " => Nat.add',
      'infixl:50 " ⊕ " => Nat.add',
      'infixr:50 " ⊕ " => Nat.add',
      'prefix:100 "‼" => Nat.succ',
      'postfix:100 "!" => Nat.succ',
      'scoped notation "x" => 0',
      'attribute [simp] add_zero',
      'set_option pp.all true',
    ]) {
      const verdict = evaluateKernelVerification({
        ...base,
        userCode: `${directive}\n${SOLVED}`,
        diagnostics: cleanDiags,
      });
      expect(verdict, `should reject ${directive}`).toMatchObject({
        ok: false,
        reason: 'disallowed-directive',
      });
    }

    // Legitimate curriculum directives (`open`, `#eval`) must remain allowed.
    for (const allowed of ['open Nat', '#eval 6 * 7']) {
      const verdict = evaluateKernelVerification({
        ...base,
        userCode: `${allowed}\n${SOLVED}`,
        diagnostics: [
          {
            severity: 3,
            message: "'add_zero' does not depend on any axioms",
            range: { start: { line: bundle.suffixStartLine + 5 } },
          },
          {
            severity: 3,
            message: "'zero_add' does not depend on any axioms",
            range: { start: { line: bundle.suffixStartLine + 7 } },
          },
        ],
        suffixStartLine: bundle.suffixStartLine + 1,
      });
      expect(verdict, `should allow ${allowed}`).toMatchObject({
        ok: true,
        reason: 'verified',
      });
    }
  });

  it('returns no-targets when starter has no named theorems', () => {
    const verdict = evaluateKernelVerification({
      starterCode: 'example : True := by sorry',
      userCode: 'example : True := trivial',
      diagnostics: [],
    });
    expect(verdict.ok).toBe(true);
    expect(verdict.reason).toBe('no-targets');
  });

  it('masks string literals when stripping binder defaults and finding the top-level colon', () => {
    const starter = `
theorem tricky_default (s : String := "):=") (n : Nat := 0) : s = s ∧ n = n := by
  sorry
`;
    const targets = extractVerificationTargets(starter);
    expect(targets).toHaveLength(1);
    expect(targets[0]!.qualifiedName).toBe('tricky_default');
    expect(targets[0]!.returnType).toBe('s = s ∧ n = n');
    expect(targets[0]!.checkType).toBe('∀ (s : String) (n : Nat), s = s ∧ n = n');
  });

  it('ignores colons and delimiters inside guillemet identifiers in findTopLevelColon', () => {
    const code = [
      'theorem colon_in_guillemet «a:b» : Nat := by rfl',
      'theorem paren_in_guillemet «x(» (n : Nat) : n = n := by rfl',
    ].join('\n');
    const targets = extractVerificationTargets(code);
    expect(targets.map((t) => t.qualifiedName)).toEqual([
      'colon_in_guillemet',
      'paren_in_guillemet',
    ]);
    expect(targets[0]?.binders).toBe('«a:b»');
    expect(targets[0]?.returnType).toBe('Nat');
    expect(targets[1]?.returnType).toBe('n = n');
  });

  it('rejects diagnostics without a range when suffixStartLine >= 0 in parseKernelAxiomDiagnostics', () => {
    const reports = parseKernelAxiomDiagnostics(
      [
        {
          severity: 3,
          message: "'add_zero' does not depend on any axioms",
        },
      ],
      10,
      ['add_zero'],
    );
    expect(reports).toEqual([
      {
        target: 'add_zero',
        axioms: [],
        disallowedAxioms: [],
        missing: true,
        ok: false,
      },
    ]);
  });

  it('qualifies standard global constants with _root_. in suffix while preserving checkType and binder names', () => {
    const starter = [
      'theorem logic (P : Prop) [Decidable P] : P ∨ ¬ P := by sorry',
      'theorem lists (xs : List Nat) : xs.length = xs.length := by sorry',
      'theorem already_root (a : _root_.Nat) : a = a := by sorry',
      'theorem binder_named_nat (Nat : Type) (x : Nat) : x = x := by sorry',
    ].join('\n');
    const bundle = buildKernelVerificationSuffix(starter, starter);

    // target.checkType remains un-prefixed for UI/display backward compatibility.
    expect(bundle.targets[0]?.checkType).toBe('∀ (P : Prop) [Decidable P], P ∨ ¬ P');
    expect(bundle.targets[1]?.checkType).toBe('∀ (xs : List Nat), xs.length = xs.length');

    // Generated oracle suffix qualifies standard constants with _root_.
    // while keeping Prop/Type keywords, field projections, _root_ paths, and binder vars intact.
    expect(bundle.code).toContain(
      'example : ∀ (P : Prop) [_root_.Decidable P], P ∨ ¬ P := @_root_.logic',
    );
    expect(bundle.code).toContain(
      'example : ∀ (xs : _root_.List _root_.Nat), xs.length = xs.length := @_root_.lists',
    );
    expect(bundle.code).toContain('example : ∀ (a : _root_.Nat), a = a := @_root_.already_root');
    expect(bundle.code).toContain(
      'example : ∀ (Nat : Type) (x : Nat), x = x := @_root_.binder_named_nat',
    );
  });

  it('allows legitimate helper def/abbrev/structure/inductive declarations while rejecting shadowing of standard types', () => {
    const makeCleanDiags = (startLine: number) => [
      {
        severity: 3,
        message: "'add_zero' does not depend on any axioms",
        range: { start: { line: startLine + 4 } },
      },
      {
        severity: 3,
        message: "'zero_add' does not depend on any axioms",
        range: { start: { line: startLine + 6 } },
      },
    ];

    for (const helper of [
      'def helper (n : Nat) : Nat := n + 0',
      'abbrev MyNat := Nat',
      'structure Point where x : Nat\n  y : Nat',
      'inductive Color | red | green | blue',
      '-- abbrev Nat := Unit',
      'def decoy : String := "abbrev Nat := Unit"',
    ]) {
      const userCode = `${helper}\n${SOLVED}`;
      const bundle = buildKernelVerificationSuffix(STARTER, userCode);
      const verdict = evaluateKernelVerification({
        starterCode: STARTER,
        userCode,
        suffixStartLine: bundle.suffixStartLine,
        diagnostics: makeCleanDiags(bundle.suffixStartLine),
      });
      expect(verdict, `should allow ${helper}`).toMatchObject({
        ok: true,
        reason: 'verified',
      });
    }

    for (const shadowing of [
      'abbrev Nat := Unit',
      'def Eq {α : Type} (_ _ : α) : Prop := True',
      'def True := False',
      'structure List where val : Unit',
      'inductive Bool | fake',
      'private abbrev Nat := Unit',
      'namespace Fake\n  abbrev Nat := Unit\nend Fake',
    ]) {
      const userCode = `${shadowing}\n${SOLVED}`;
      const bundle = buildKernelVerificationSuffix(STARTER, userCode);
      const verdict = evaluateKernelVerification({
        starterCode: STARTER,
        userCode,
        suffixStartLine: bundle.suffixStartLine,
        diagnostics: makeCleanDiags(bundle.suffixStartLine),
      });
      expect(verdict, `should reject ${shadowing}`).toMatchObject({
        ok: false,
        reason: 'disallowed-directive',
      });
    }
  });
});
