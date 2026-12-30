// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  add,
  all,
  allVars,
  and,
  app,
  cons,
  emitScript,
  emitStmt,
  eq,
  evalBool,
  ex,
  exprEq,
  freeVars,
  imp,
  isLinearEqSound,
  isPolyEqSound,
  le,
  len,
  lt,
  mul,
  n,
  nil,
  not,
  or,
  printExpr,
  rewriteExpr,
  substExpr,
  succ,
  sub,
  whnf,
  v,
} from './proof-tower-ast';

describe('AST constructors', () => {
  it('builds each expression node with the expected tag and payload', () => {
    const a = v('a');
    const b = n(2);

    expect(a).toEqual({ k: 'var', name: 'a' });
    expect(b).toEqual({ k: 'nat', value: 2 });
    expect(nil).toEqual({ k: 'nil' });
    expect(succ(a)).toEqual({ k: 'succ', arg: a });
    expect(add(a, b)).toEqual({ k: 'add', left: a, right: b });
    expect(mul(a, b)).toEqual({ k: 'mul', left: a, right: b });
    expect(sub(a, b)).toEqual({ k: 'sub', left: a, right: b });
    expect(eq(a, b)).toEqual({ k: 'eq', left: a, right: b });
    expect(le(a, b)).toEqual({ k: 'le', left: a, right: b });
    expect(lt(a, b)).toEqual({ k: 'lt', left: a, right: b });
    expect(and(a, b)).toEqual({ k: 'and', left: a, right: b });
    expect(or(a, b)).toEqual({ k: 'or', left: a, right: b });
    expect(not(a)).toEqual({ k: 'not', arg: a });
    expect(imp(a, b)).toEqual({ k: 'imp', left: a, right: b });
    expect(len(a)).toEqual({ k: 'len', arg: a });
    expect(cons(a, nil)).toEqual({ k: 'cons', head: a, tail: nil });
    expect(app('f', a, b)).toEqual({ k: 'app', fn: 'f', args: [a, b] });
    expect(app('f')).toEqual({ k: 'app', fn: 'f', args: [] });
    expect(ex('x', 'ℕ', eq(v('x'), n(0)))).toEqual({
      k: 'exists',
      binder: 'x',
      type: 'ℕ',
      body: eq(v('x'), n(0)),
    });
    expect(all('x', 'ℕ', le(v('x'), b))).toEqual({
      k: 'forall',
      binder: 'x',
      type: 'ℕ',
      body: le(v('x'), b),
    });
  });
});

describe('exprEq', () => {
  it('treats structurally identical expressions as equal', () => {
    expect(exprEq(nil, nil)).toBe(true);
    expect(exprEq(add(v('a'), n(1)), add(v('a'), n(1)))).toBe(true);
    expect(exprEq(all('x', 'ℕ', le(v('x'), n(2))), all('x', 'ℕ', le(v('x'), n(2))))).toBe(true);
    expect(exprEq(app('f', v('a'), n(1)), app('f', v('a'), n(1)))).toBe(true);
  });

  it('detects kind, operand, binder, and argument mismatches', () => {
    expect(exprEq(v('a'), v('b'))).toBe(false);
    expect(exprEq(n(1), n(2))).toBe(false);
    expect(exprEq(add(v('a'), n(1)), mul(v('a'), n(1)))).toBe(false);
    expect(exprEq(add(v('a'), n(1)), add(n(1), v('a')))).toBe(false);
    expect(exprEq(succ(v('a')), succ(v('b')))).toBe(false);
    expect(exprEq(cons(v('a'), nil), cons(v('b'), nil))).toBe(false);
    expect(exprEq(all('x', 'ℕ', v('x')), ex('x', 'ℕ', v('x')))).toBe(false);
    expect(exprEq(all('x', 'ℕ', v('x')), all('y', 'ℕ', v('y')))).toBe(false);
    expect(exprEq(all('x', 'ℕ', v('x')), all('x', 'ℤ', v('x')))).toBe(false);
    expect(exprEq(app('f', v('a')), app('g', v('a')))).toBe(false);
    expect(exprEq(app('f', v('a')), app('f', v('b')))).toBe(false);
    expect(exprEq(app('f', v('a')), app('f', v('a'), v('b')))).toBe(false);
  });
});

describe('printExpr', () => {
  it('prints arithmetic expressions with precedence-aware parentheses', () => {
    expect(printExpr(v('n'))).toBe('n');
    expect(printExpr(n(42))).toBe('42');
    expect(printExpr(nil)).toBe('[]');
    expect(printExpr(succ(v('n')))).toBe('n + 1');
    expect(printExpr(succ(succ(v('n'))))).toBe('n + 1 + 1');
    expect(printExpr(add(v('a'), succ(v('b'))))).toBe('a + (b + 1)');
    expect(printExpr(sub(v('a'), succ(v('b'))))).toBe('a - (b + 1)');
    expect(printExpr(mul(succ(v('a')), v('b')))).toBe('(a + 1) * b');
    expect(printExpr(not(succ(v('a'))))).toBe('¬ (a + 1)');
    expect(printExpr(app('f', succ(v('a'))))).toBe('f (a + 1)');
    expect(printExpr(add(v('a'), v('b')))).toBe('a + b');
    expect(printExpr(add(v('a'), add(v('b'), v('c'))))).toBe('a + (b + c)');
    expect(printExpr(sub(v('a'), v('b')))).toBe('a - b');
    expect(printExpr(mul(add(v('a'), v('b')), v('c')))).toBe('(a + b) * c');
    expect(printExpr(mul(v('a'), add(v('b'), v('c'))))).toBe('a * (b + c)');
    expect(printExpr(not(eq(v('a'), v('b'))))).toBe('¬ (a = b)');
    expect(printExpr(eq(add(v('a'), v('b')), n(2)))).toBe('a + b = 2');
    expect(printExpr(le(n(1), v('n')))).toBe('1 ≤ n');
    expect(printExpr(lt(v('n'), n(3)))).toBe('n < 3');
  });

  it('prints connectives, binders, applications, lengths, and lists', () => {
    expect(printExpr(and(v('p'), v('q')))).toBe('p ∧ q');
    expect(printExpr(and(or(v('p'), v('q')), v('r')))).toBe('(p ∨ q) ∧ r');
    expect(printExpr(or(v('p'), and(v('q'), v('r'))))).toBe('p ∨ q ∧ r');
    expect(printExpr(imp(imp(v('p'), v('q')), v('r')))).toBe('(p → q) → r');
    expect(printExpr(imp(v('p'), imp(v('q'), v('r'))))).toBe('p → q → r');
    expect(printExpr(ex('n', 'ℕ', eq(v('n'), n(0))))).toBe('∃ n : ℕ, n = 0');
    expect(printExpr(all('n', 'ℕ', le(n(0), v('n'))))).toBe('∀ n : ℕ, 0 ≤ n');
    expect(printExpr(app('f'))).toBe('f');
    expect(printExpr(app('f', v('a'), n(1)))).toBe('f a 1');
    expect(printExpr(app('f', app('g', v('x'))))).toBe('f (g x)');
    expect(printExpr(len(v('xs')))).toBe('xs.length');
    expect(printExpr(len(nil))).toBe('[].length');
    expect(printExpr(len(app('tail', v('xs'))))).toBe('(tail xs).length');
    expect(printExpr(cons(v('a'), cons(v('b'), nil)))).toBe('a :: b :: []');
    expect(printExpr(cons(cons(v('a'), v('b')), v('c')))).toBe('(a :: b) :: c');
  });
});
describe('freeVars', () => {
  it('collects unbound variables and excludes shadowed binders', () => {
    expect(freeVars(v('x'))).toEqual(new Set(['x']));
    expect(freeVars(n(0))).toEqual(new Set());
    expect(freeVars(add(v('x'), v('y')))).toEqual(new Set(['x', 'y']));
    expect(freeVars(all('x', 'ℕ', add(v('x'), v('y'))))).toEqual(new Set(['y']));
    expect(freeVars(ex('x', 'ℕ', imp(eq(v('x'), v('y')), eq(v('z'), v('x')))))).toEqual(
      new Set(['y', 'z']),
    );
    expect(freeVars(all('x', 'ℕ', ex('x', 'ℕ', v('x'))))).toEqual(new Set());
    expect(freeVars(app('f', v('x'), all('y', 'ℕ', v('y'))))).toEqual(new Set(['x']));
    expect(freeVars(len(cons(v('head'), v('tail'))))).toEqual(new Set(['head', 'tail']));
  });
});

describe('allVars', () => {
  it('collects every variable including binder names', () => {
    expect(allVars(n(1))).toEqual(new Set());
    expect(allVars(all('x', 'ℕ', add(v('x'), v('y'))))).toEqual(new Set(['x', 'y']));
    expect(allVars(ex('x', 'ℕ', all('y', 'ℕ', app('f', v('x'), v('z')))))).toEqual(
      new Set(['x', 'y', 'z']),
    );
    expect(allVars(not(len(cons(v('a'), v('b')))))).toEqual(new Set(['a', 'b']));
  });
});

describe('substExpr', () => {
  it('replaces free occurrences of the target variable through expression nodes', () => {
    expect(substExpr(add(v('x'), v('y')), 'x', n(2))).toEqual(add(n(2), v('y')));
    expect(substExpr(succ(v('x')), 'x', n(1))).toEqual(succ(n(1)));
    expect(substExpr(not(eq(v('x'), n(0))), 'x', n(1))).toEqual(not(eq(n(1), n(0))));
    expect(substExpr(len(cons(v('x'), nil)), 'x', n(1))).toEqual(len(cons(n(1), nil)));
    expect(substExpr(app('f', v('x'), v('y')), 'x', n(1))).toEqual(app('f', n(1), v('y')));
    expect(substExpr(v('y'), 'x', n(1))).toEqual(v('y'));
    expect(substExpr(n(3), 'x', n(1))).toEqual(n(3));
  });

  it('respects binder shadowing and avoids capturing free variables', () => {
    const shadowed = all('x', 'ℕ', add(v('x'), v('y')));
    expect(substExpr(shadowed, 'x', n(2))).toEqual(shadowed);

    expect(substExpr(all('y', 'ℕ', eq(v('x'), v('y'))), 'x', n(1))).toEqual(
      all('y', 'ℕ', eq(n(1), v('y'))),
    );

    expect(substExpr(all('y', 'ℕ', eq(v('y'), n(0))), 'x', v('y'))).toEqual(
      all('y', 'ℕ', eq(v('y'), n(0))),
    );

    expect(substExpr(ex('y', 'ℕ', eq(v('x'), v('y'))), 'x', v('y'))).toEqual(
      ex('y_1', 'ℕ', eq(v('y'), v('y_1'))),
    );

    expect(
      substExpr(ex('y', 'ℕ', and(eq(v('x'), v('y')), eq(v('y_1'), n(0)))), 'x', v('y')),
    ).toEqual(ex('y_2', 'ℕ', and(eq(v('y'), v('y_2')), eq(v('y_1'), n(0)))));
  });
});
describe('rewriteExpr', () => {
  it('rewrites only the first match by default and all matches when requested', () => {
    const expr = add(v('x'), v('x'));

    expect(rewriteExpr(expr, v('x'), n(1))).toEqual({
      next: add(n(1), v('x')),
      changed: true,
    });
    expect(rewriteExpr(expr, v('x'), n(1), true)).toEqual({
      next: add(n(1), n(1)),
      changed: true,
    });
    expect(rewriteExpr(add(v('a'), v('b')), add(v('a'), v('b')), n(3))).toEqual({
      next: n(3),
      changed: true,
    });
  });

  it('reports no change when no subexpression matches', () => {
    const expr = add(v('a'), mul(v('b'), n(2)));
    const result = rewriteExpr(expr, v('c'), n(0), true);

    expect(result.changed).toBe(false);
    expect(result.next).toEqual(expr);
    expect(rewriteExpr(n(1), v('x'), n(2))).toEqual({ next: n(1), changed: false });
    expect(rewriteExpr(nil, v('x'), n(2))).toEqual({ next: nil, changed: false });
  });

  it('rewrites inside applications and cons cells', () => {
    expect(rewriteExpr(app('f', v('x'), succ(v('x'))), v('x'), n(1), true)).toEqual({
      next: app('f', n(1), succ(n(1))),
      changed: true,
    });
    expect(rewriteExpr(cons(v('x'), cons(n(0), nil)), v('x'), v('y'))).toEqual({
      next: cons(v('y'), cons(n(0), nil)),
      changed: true,
    });
  });

  it('guards bound variables under binders unless allowBound is enabled', () => {
    const expr = all('y', 'ℕ', eq(v('x'), v('y')));

    expect(rewriteExpr(expr, v('y'), n(0))).toEqual({ next: expr, changed: false });
    expect(rewriteExpr(expr, v('x'), v('y'))).toEqual({ next: expr, changed: false });
    expect(rewriteExpr(expr, v('x'), n(1))).toEqual({
      next: all('y', 'ℕ', eq(n(1), v('y'))),
      changed: true,
    });
    expect(rewriteExpr(expr, v('y'), n(0), false, true)).toEqual({
      next: all('y', 'ℕ', eq(v('x'), n(0))),
      changed: true,
    });
  });
});

describe('whnf', () => {
  it('reduces closed Nat, add, mul, sub, succ, and len expressions', () => {
    expect(whnf(add(n(2), n(3)))).toEqual(n(5));
    expect(whnf(mul(n(3), n(4)))).toEqual(n(12));
    expect(whnf(sub(n(5), n(2)))).toEqual(n(3));
    expect(whnf(sub(n(2), n(5)))).toEqual(n(0));
    expect(whnf(succ(n(2)))).toEqual(n(3));
    expect(whnf(len(nil))).toEqual(n(0));
    expect(whnf(len(cons(v('x'), cons(v('y'), nil))))).toEqual(n(2));
  });

  it('follows Lean Init right-argument recursion for addition and multiplication', () => {
    expect(whnf(add(v('a'), n(0)))).toEqual(v('a'));
    expect(whnf(add(n(0), v('a')))).toEqual(add(n(0), v('a')));
    expect(whnf(add(succ(v('a')), v('b')))).toEqual(add(succ(v('a')), v('b')));
    expect(whnf(add(succ(v('a')), succ(v('b'))))).toEqual(succ(add(succ(v('a')), v('b'))));
    expect(whnf(mul(v('a'), n(0)))).toEqual(n(0));
    expect(whnf(mul(n(0), v('a')))).toEqual(mul(n(0), v('a')));
    expect(whnf(mul(v('a'), succ(v('b'))))).toEqual(add(mul(v('a'), v('b')), v('a')));
  });

  it('leaves non-reducible expressions stuck and terminates when fuel is exhausted', () => {
    expect(whnf(add(v('a'), v('b')))).toEqual(add(v('a'), v('b')));
    expect(whnf(app('f', v('x')))).toEqual(app('f', v('x')));
    expect(whnf(len(v('xs')))).toEqual(len(v('xs')));

    const expr = mul(v('a'), succ(succ(v('b'))));
    expect(whnf(expr, 0)).toBe(expr);
    expect(whnf(expr, -1)).toBe(expr);
    expect(whnf(expr, 2)).toEqual(add(add(mul(v('a'), v('b')), v('a')), v('a')));
  });
});

describe('evalBool', () => {
  it('evaluates closed comparisons and boolean connectives', () => {
    expect(evalBool(eq(add(n(1), n(2)), n(3)))).toBe(true);
    expect(evalBool(eq(n(2), n(3)))).toBe(false);
    expect(evalBool(eq(add(v('a'), n(0)), v('a')))).toBe(true);
    expect(evalBool(le(n(2), n(3)))).toBe(true);
    expect(evalBool(le(n(3), n(3)))).toBe(true);
    expect(evalBool(le(n(4), n(3)))).toBe(false);
    expect(evalBool(lt(n(2), n(3)))).toBe(true);
    expect(evalBool(lt(n(3), n(3)))).toBe(false);
    expect(evalBool(not(eq(n(1), n(2))))).toBe(true);
    expect(evalBool(and(eq(n(1), n(1)), le(n(2), n(3))))).toBe(true);
    expect(evalBool(and(eq(n(1), n(2)), le(n(2), n(3))))).toBe(false);
    expect(evalBool(or(eq(n(1), n(2)), lt(n(2), n(3))))).toBe(true);
    expect(evalBool(or(eq(n(1), n(2)), lt(n(3), n(2))))).toBe(false);
  });

  it('returns null when free variables or non-propositional nodes prevent a decision', () => {
    expect(evalBool(eq(v('x'), n(0)))).toBeNull();
    expect(evalBool(le(v('n'), n(3)))).toBeNull();
    expect(evalBool(lt(n(0), v('n')))).toBeNull();
    expect(evalBool(not(v('p')))).toBeNull();
    expect(evalBool(and(eq(v('x'), n(0)), lt(n(1), n(2))))).toBeNull();
    expect(evalBool(or(eq(v('x'), n(0)), lt(n(1), n(2))))).toBeNull();
    expect(evalBool(v('p'))).toBeNull();
    expect(evalBool(add(n(1), n(1)))).toBeNull();
  });
});
describe('isLinearEqSound', () => {
  it('accepts true linear identities over Nat', () => {
    expect(isLinearEqSound(add(v('a'), v('b')), add(v('b'), v('a')), [])).toBe(true);
    expect(isLinearEqSound(add(mul(n(2), v('x')), n(1)), add(v('x'), add(v('x'), n(1))), [])).toBe(
      true,
    );
    expect(isLinearEqSound(add(v('a'), n(0)), v('a'), [])).toBe(true);
  });

  it('rejects false equations and non-linear or subtraction expressions', () => {
    expect(isLinearEqSound(add(v('a'), n(1)), v('a'), [])).toBe(false);
    expect(isLinearEqSound(add(v('a'), v('b')), v('a'), [])).toBe(false);
    expect(isLinearEqSound(mul(v('a'), v('b')), v('a'), [])).toBe(false);
    expect(isLinearEqSound(sub(v('a'), v('b')), sub(v('a'), v('b')), [])).toBe(false);
  });

  it('only accepts (b - a) + a = b when the matching a ≤ b hypothesis is present', () => {
    const lhs = add(sub(v('b'), v('a')), v('a'));

    expect(isLinearEqSound(lhs, v('b'), [le(v('a'), v('b'))])).toBe(true);
    expect(isLinearEqSound(lhs, v('b'), [])).toBe(false);
    expect(isLinearEqSound(lhs, v('b'), [le(v('b'), v('a'))])).toBe(false);
  });
});

describe('isPolyEqSound', () => {
  it('accepts true polynomial identities over Nat', () => {
    expect(isPolyEqSound(mul(v('a'), v('b')), mul(v('b'), v('a')))).toBe(true);
    expect(
      isPolyEqSound(
        mul(v('a'), add(v('b'), v('c'))),
        add(mul(v('a'), v('b')), mul(v('a'), v('c'))),
      ),
    ).toBe(true);
    expect(
      isPolyEqSound(
        mul(add(v('a'), v('b')), add(v('a'), v('b'))),
        add(add(mul(v('a'), v('a')), mul(n(2), mul(v('a'), v('b')))), mul(v('b'), v('b'))),
      ),
    ).toBe(true);
  });

  it('rejects counterexamples and non-polynomial expressions', () => {
    expect(isPolyEqSound(mul(v('a'), v('b')), mul(v('a'), v('c')))).toBe(false);
    expect(isPolyEqSound(add(v('a'), n(1)), v('a'))).toBe(false);
    expect(isPolyEqSound(sub(v('a'), v('b')), sub(v('a'), v('b')))).toBe(false);
    expect(isPolyEqSound(app('f', v('a')), app('f', v('a')))).toBe(false);
  });
});

describe('emitStmt', () => {
  it('emits simple tactics with the requested indentation', () => {
    expect(emitStmt({ k: 'rfl' })).toEqual(['  rfl']);
    expect(emitStmt({ k: 'rfl' }, 4)).toEqual(['    rfl']);
    expect(emitStmt({ k: 'rfl' }, 0)).toEqual(['rfl']);
    expect(emitStmt({ k: 'intro', name: 'n' })).toEqual(['  intro n']);
    expect(emitStmt({ k: 'exact', expr: 'rfl' })).toEqual(['  exact rfl']);
    expect(emitStmt({ k: 'apply', hyp: 'h' })).toEqual(['  apply h']);
    expect(emitStmt({ k: 'left' })).toEqual(['  left']);
    expect(emitStmt({ k: 'right' })).toEqual(['  right']);
    expect(emitStmt({ k: 'unfold', name: 'add' })).toEqual(['  unfold add']);
    expect(emitStmt({ k: 'refine', witness: 'n' })).toEqual(['  refine ⟨n, ?_⟩']);
    expect(emitStmt({ k: 'decide' })).toEqual(['  decide']);
    expect(emitStmt({ k: 'omega' })).toEqual(['  omega']);
    expect(emitStmt({ k: 'grind' })).toEqual(['  grind']);
  });

  it('emits rewrite and simp rule lists including reversed and only forms', () => {
    expect(
      emitStmt({
        k: 'rw',
        rules: [{ name: 'add_comm' }, { name: 'add_zero', rev: true }],
      }),
    ).toEqual(['  rw [add_comm, ← add_zero]']);
    expect(emitStmt({ k: 'rw', rules: [] })).toEqual(['  rw []']);
    expect(emitStmt({ k: 'simp', names: ['add_comm', 'mul_comm'] })).toEqual([
      '  simp [add_comm, mul_comm]',
    ]);
    expect(emitStmt({ k: 'simp', names: ['add_zero'], only: true })).toEqual([
      '  simp only [add_zero]',
    ]);
  });

  it('emits constructor branches inline, multi-line, or as sorry', () => {
    expect(
      emitStmt({
        k: 'constructor',
        branches: [[{ k: 'intro', name: 'n' }, { k: 'rfl' }], []],
      }),
    ).toEqual(['  constructor', '  ·', '    intro n', '    rfl', '  · sorry']);

    expect(
      emitStmt({
        k: 'constructor',
        branches: [[{ k: 'rfl' }], [{ k: 'exact', expr: 'h' }]],
      }),
    ).toEqual(['  constructor', '  · rfl', '  · exact h']);
  });

  it('emits cases and induction arms with inline and block bodies', () => {
    expect(
      emitStmt({
        k: 'cases',
        target: 'n',
        arms: [
          { pat: 'zero', body: [{ k: 'rfl' }] },
          { pat: 'succ k', body: [{ k: 'intro', name: 'k' }, { k: 'rfl' }] },
          { pat: 'other', body: [] },
        ],
      }),
    ).toEqual([
      '  cases n with',
      '  | zero => rfl',
      '  | succ k =>',
      '    intro k',
      '    rfl',
      '  | other => sorry',
    ]);

    expect(
      emitStmt({
        k: 'induction',
        target: 'n',
        arms: [
          { pat: 'zero', body: [{ k: 'rfl' }] },
          { pat: 'succ k ih', body: [{ k: 'exact', expr: 'ih' }] },
        ],
      }),
    ).toEqual(['  induction n with', '  | zero => rfl', '  | succ k ih => exact ih']);
  });

  it('emits by_cases with both branches', () => {
    expect(
      emitStmt({
        k: 'byCases',
        hyp: 'h',
        prop: 'P n',
        pos: [{ k: 'exact', expr: 'hp' }],
        neg: [{ k: 'intro', name: 'hn' }, { k: 'rfl' }],
      }),
    ).toEqual(['  by_cases h : P n', '  · exact hp', '  ·', '    intro hn', '    rfl']);
  });

  it('indents nested branch statements relative to the parent tactic', () => {
    expect(
      emitStmt({
        k: 'constructor',
        branches: [
          [
            {
              k: 'cases',
              target: 'n',
              arms: [{ pat: 'zero', body: [{ k: 'rfl' }] }],
            },
          ],
          [{ k: 'rfl' }],
        ],
      }),
    ).toEqual(['  constructor', '  ·', '    cases n with', '    | zero => rfl', '  · rfl']);
  });
});

describe('emitScript', () => {
  it('emits cleared scripts without adding a trailing sorry', () => {
    expect(emitScript([], true)).toBe('  rfl');
    expect(
      emitScript(
        [
          { k: 'intro', name: 'n' },
          { k: 'exact', expr: 'rfl' },
        ],
        true,
      ),
    ).toBe('  intro n\n  exact rfl');
  });

  it('emits uncleared scripts with sorry for empty or unfinished bodies', () => {
    expect(emitScript([], false)).toBe('  sorry');
    expect(emitScript([{ k: 'intro', name: 'n' }], false)).toBe('  intro n\n  sorry');
    expect(
      emitScript(
        [
          {
            k: 'cases',
            target: 'n',
            arms: [
              { pat: 'zero', body: [{ k: 'rfl' }] },
              { pat: 'succ k', body: [] },
            ],
          },
        ],
        false,
      ),
    ).toBe('  cases n with\n  | zero => rfl\n  | succ k => sorry');
    expect(emitScript([{ k: 'constructor', branches: [[], []] }], false)).toBe(
      '  constructor\n  · sorry\n  · sorry',
    );
  });
});
