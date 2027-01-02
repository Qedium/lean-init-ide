/**
 * Proof Tower pure-Init AST, strict Lean 4.36 Init whnf, and 1:1 Script serializer.
 * Zero DOM access (SSG safe), zero floor.id switches, zero external imports.
 */

export type Expr =
  | { k: 'var'; name: string }
  | { k: 'nat'; value: number }
  | { k: 'succ'; arg: Expr }
  | { k: 'add'; left: Expr; right: Expr }
  | { k: 'mul'; left: Expr; right: Expr }
  | { k: 'sub'; left: Expr; right: Expr }
  | { k: 'eq'; left: Expr; right: Expr }
  | { k: 'le'; left: Expr; right: Expr }
  | { k: 'lt'; left: Expr; right: Expr }
  | { k: 'and'; left: Expr; right: Expr }
  | { k: 'or'; left: Expr; right: Expr }
  | { k: 'not'; arg: Expr }
  | { k: 'imp'; left: Expr; right: Expr }
  | { k: 'exists'; binder: string; type: string; body: Expr }
  | { k: 'forall'; binder: string; type: string; body: Expr }
  | { k: 'app'; fn: string; args: Expr[] }
  | { k: 'len'; arg: Expr }
  | { k: 'nil' }
  | { k: 'cons'; head: Expr; tail: Expr };

export type TacticStmt =
  | { k: 'rfl' }
  | { k: 'intro'; name: string }
  | { k: 'exact'; expr: string }
  | { k: 'apply'; hyp: string }
  | { k: 'rw'; rules: Array<{ name: string; rev?: boolean }> }
  | { k: 'constructor'; branches: [TacticStmt[], TacticStmt[]] }
  | { k: 'left' }
  | { k: 'right' }
  | { k: 'cases'; target: string; arms: Array<{ pat: string; body: TacticStmt[] }> }
  | { k: 'byCases'; hyp: string; prop: string; pos: TacticStmt[]; neg: TacticStmt[] }
  | { k: 'induction'; target: string; arms: Array<{ pat: string; body: TacticStmt[] }> }
  | { k: 'unfold'; name: string }
  | { k: 'refine'; witness: string }
  | { k: 'simp'; names: string[]; only?: boolean }
  | { k: 'decide' }
  | { k: 'omega' }
  | { k: 'grind' };

// --- Constructors ---
export const v = (name: string): Expr => ({ k: 'var', name });
export const n = (value: number): Expr => ({ k: 'nat', value });
export const succ = (arg: Expr): Expr => ({ k: 'succ', arg });
export const add = (left: Expr, right: Expr): Expr => ({ k: 'add', left, right });
export const mul = (left: Expr, right: Expr): Expr => ({ k: 'mul', left, right });
export const sub = (left: Expr, right: Expr): Expr => ({ k: 'sub', left, right });
export const eq = (left: Expr, right: Expr): Expr => ({ k: 'eq', left, right });
export const le = (left: Expr, right: Expr): Expr => ({ k: 'le', left, right });
export const lt = (left: Expr, right: Expr): Expr => ({ k: 'lt', left, right });
export const and = (left: Expr, right: Expr): Expr => ({ k: 'and', left, right });
export const or = (left: Expr, right: Expr): Expr => ({ k: 'or', left, right });
export const not = (arg: Expr): Expr => ({ k: 'not', arg });
export const imp = (left: Expr, right: Expr): Expr => ({ k: 'imp', left, right });
export const ex = (binder: string, type: string, body: Expr): Expr => ({
  k: 'exists',
  binder,
  type,
  body,
});
export const all = (binder: string, type: string, body: Expr): Expr => ({
  k: 'forall',
  binder,
  type,
  body,
});
export const app = (fn: string, ...args: Expr[]): Expr => ({ k: 'app', fn, args });
export const len = (arg: Expr): Expr => ({ k: 'len', arg });
export const nil: Expr = { k: 'nil' };
export const cons = (head: Expr, tail: Expr): Expr => ({ k: 'cons', head, tail });

// --- Structural equality ---
export const exprEq = (a: Expr, b: Expr): boolean => {
  if (a.k !== b.k) return false;
  switch (a.k) {
    case 'var':
      return a.name === (b as typeof a).name;
    case 'nat':
      return a.value === (b as typeof a).value;
    case 'nil':
      return true;
    case 'succ':
    case 'not':
    case 'len':
      return exprEq(a.arg, (b as typeof a).arg);
    case 'cons':
      return exprEq(a.head, (b as typeof a).head) && exprEq(a.tail, (b as typeof a).tail);
    case 'add':
    case 'mul':
    case 'sub':
    case 'eq':
    case 'le':
    case 'lt':
    case 'and':
    case 'or':
    case 'imp':
      return exprEq(a.left, (b as typeof a).left) && exprEq(a.right, (b as typeof a).right);
    case 'exists':
    case 'forall':
      return (
        a.binder === (b as typeof a).binder &&
        a.type === (b as typeof a).type &&
        exprEq(a.body, (b as typeof a).body)
      );
    case 'app': {
      const ba = b as typeof a;
      return (
        a.fn === ba.fn &&
        a.args.length === ba.args.length &&
        a.args.every((arg, i) => exprEq(arg, ba.args[i]!))
      );
    }
  }
};

// --- Pretty-printer to Lean 4.36 syntax ---
const PREC: Record<Expr['k'], number> = {
  exists: 1,
  forall: 1,
  imp: 2,
  or: 3,
  and: 4,
  eq: 5,
  le: 5,
  lt: 5,
  cons: 6,
  add: 7,
  sub: 7,
  mul: 8,
  not: 9,
  app: 10,
  succ: 7,
  len: 10,
  var: 11,
  nat: 11,
  nil: 11,
};

const wrap = (expr: Expr, parentPrec: number, forceRight = false): string => {
  const s = printExpr(expr);
  const p = PREC[expr.k];
  return p < parentPrec || (forceRight && p === parentPrec) ? `(${s})` : s;
};

export const printExpr = (expr: Expr): string => {
  switch (expr.k) {
    case 'var':
      return expr.name;
    case 'nat':
      return String(expr.value);
    case 'nil':
      return '[]';
    case 'succ':
      return `${wrap(expr.arg, 7)} + 1`;
    case 'add':
      return `${wrap(expr.left, 7)} + ${wrap(expr.right, 7, true)}`;
    case 'sub':
      return `${wrap(expr.left, 7)} - ${wrap(expr.right, 7, true)}`;
    case 'mul':
      return `${wrap(expr.left, 8)} * ${wrap(expr.right, 8, true)}`;
    case 'eq':
      return `${wrap(expr.left, 5)} = ${wrap(expr.right, 5)}`;
    case 'le':
      return `${wrap(expr.left, 5)} ≤ ${wrap(expr.right, 5)}`;
    case 'lt':
      return `${wrap(expr.left, 5)} < ${wrap(expr.right, 5)}`;
    case 'and':
      return `${wrap(expr.left, 4)} ∧ ${wrap(expr.right, 4, true)}`;
    case 'or':
      return `${wrap(expr.left, 3)} ∨ ${wrap(expr.right, 3, true)}`;
    case 'imp':
      return `${wrap(expr.left, 2, true)} → ${wrap(expr.right, 2)}`;
    case 'not':
      return `¬ ${wrap(expr.arg, 10)}`;
    case 'exists':
      return `∃ ${expr.binder} : ${expr.type}, ${printExpr(expr.body)}`;
    case 'forall':
      return `∀ ${expr.binder} : ${expr.type}, ${printExpr(expr.body)}`;
    case 'app':
      return expr.args.length === 0
        ? expr.fn
        : `${expr.fn} ${expr.args.map((a) => wrap(a, 11)).join(' ')}`;
    case 'len': {
      const inner = expr.arg;
      const base =
        inner.k === 'var' || inner.k === 'nat' || inner.k === 'nil'
          ? printExpr(inner)
          : `(${printExpr(inner)})`;
      return `${base}.length`;
    }
    case 'cons':
      return `${wrap(expr.head, 6, true)} :: ${wrap(expr.tail, 6)}`;
  }
};

// --- Variable inspection & capture-avoiding substitution ---
export const freeVars = (expr: Expr): Set<string> => {
  const out = new Set<string>();
  const visit = (node: Expr, bound: ReadonlySet<string>): void => {
    switch (node.k) {
      case 'var':
        if (!bound.has(node.name)) out.add(node.name);
        return;
      case 'nat':
      case 'nil':
        return;
      case 'succ':
      case 'not':
      case 'len':
        visit(node.arg, bound);
        return;
      case 'cons':
        visit(node.head, bound);
        visit(node.tail, bound);
        return;
      case 'add':
      case 'mul':
      case 'sub':
      case 'eq':
      case 'le':
      case 'lt':
      case 'and':
      case 'or':
      case 'imp':
        visit(node.left, bound);
        visit(node.right, bound);
        return;
      case 'exists':
      case 'forall': {
        const nextBound = new Set(bound);
        nextBound.add(node.binder);
        visit(node.body, nextBound);
        return;
      }
      case 'app':
        for (const arg of node.args) visit(arg, bound);
        return;
    }
  };
  visit(expr, new Set());
  return out;
};

export const allVars = (expr: Expr): Set<string> => {
  const out = new Set<string>();
  const visit = (node: Expr): void => {
    switch (node.k) {
      case 'var':
        out.add(node.name);
        return;
      case 'nat':
      case 'nil':
        return;
      case 'succ':
      case 'not':
      case 'len':
        visit(node.arg);
        return;
      case 'cons':
        visit(node.head);
        visit(node.tail);
        return;
      case 'add':
      case 'mul':
      case 'sub':
      case 'eq':
      case 'le':
      case 'lt':
      case 'and':
      case 'or':
      case 'imp':
        visit(node.left);
        visit(node.right);
        return;
      case 'exists':
      case 'forall':
        out.add(node.binder);
        visit(node.body);
        return;
      case 'app':
        for (const arg of node.args) visit(arg);
        return;
    }
  };
  visit(expr);
  return out;
};

const freshBinder = (base: string, avoid: ReadonlySet<string>): string => {
  let idx = 1;
  let candidate = `${base}_${idx}`;
  while (avoid.has(candidate)) {
    idx += 1;
    candidate = `${base}_${idx}`;
  }
  return candidate;
};

export const substExpr = (expr: Expr, name: string, replacement: Expr): Expr => {
  switch (expr.k) {
    case 'var':
      return expr.name === name ? replacement : expr;
    case 'nat':
    case 'nil':
      return expr;
    case 'succ':
      return succ(substExpr(expr.arg, name, replacement));
    case 'not':
      return not(substExpr(expr.arg, name, replacement));
    case 'len':
      return len(substExpr(expr.arg, name, replacement));
    case 'cons':
      return cons(substExpr(expr.head, name, replacement), substExpr(expr.tail, name, replacement));
    case 'add':
    case 'mul':
    case 'sub':
    case 'eq':
    case 'le':
    case 'lt':
    case 'and':
    case 'or':
    case 'imp':
      return {
        ...expr,
        left: substExpr(expr.left, name, replacement),
        right: substExpr(expr.right, name, replacement),
      };
    case 'exists':
    case 'forall': {
      if (expr.binder === name) return expr;
      const replFree = freeVars(replacement);
      if (!replFree.has(expr.binder)) {
        return { ...expr, body: substExpr(expr.body, name, replacement) };
      }
      if (!freeVars(expr.body).has(name)) {
        return expr;
      }
      const renamed = freshBinder(expr.binder, new Set([...allVars(expr.body), ...replFree, name]));
      const alphaBody = substExpr(expr.body, expr.binder, v(renamed));
      return { ...expr, binder: renamed, body: substExpr(alphaBody, name, replacement) };
    }
    case 'app':
      return { ...expr, args: expr.args.map((a) => substExpr(a, name, replacement)) };
  }
};

// --- Rewrite matching (single occurrence or all occurrences) ---
export const rewriteExpr = (
  expr: Expr,
  from: Expr,
  to: Expr,
  allOccurrences = false,
  allowBound = false,
): { next: Expr; changed: boolean } => {
  if (exprEq(expr, from)) {
    return { next: to, changed: true };
  }
  const apply = (child: Expr, state: { changed: boolean }): Expr => {
    if (!allOccurrences && state.changed) return child;
    const res = rewriteExpr(child, from, to, allOccurrences, allowBound);
    if (res.changed) state.changed = true;
    return res.next;
  };
  const st = { changed: false };
  switch (expr.k) {
    case 'var':
    case 'nat':
    case 'nil':
      return { next: expr, changed: false };
    case 'succ': {
      const arg = apply(expr.arg, st);
      return { next: st.changed ? succ(arg) : expr, changed: st.changed };
    }
    case 'not': {
      const arg = apply(expr.arg, st);
      return { next: st.changed ? not(arg) : expr, changed: st.changed };
    }
    case 'len': {
      const arg = apply(expr.arg, st);
      return { next: st.changed ? len(arg) : expr, changed: st.changed };
    }
    case 'cons': {
      const head = apply(expr.head, st);
      const tail = apply(expr.tail, st);
      return { next: st.changed ? cons(head, tail) : expr, changed: st.changed };
    }
    case 'add':
    case 'mul':
    case 'sub':
    case 'eq':
    case 'le':
    case 'lt':
    case 'and':
    case 'or':
    case 'imp': {
      const left = apply(expr.left, st);
      const right = apply(expr.right, st);
      return { next: st.changed ? { ...expr, left, right } : expr, changed: st.changed };
    }
    case 'exists':
    case 'forall': {
      if (!allowBound && (freeVars(from).has(expr.binder) || freeVars(to).has(expr.binder))) {
        return { next: expr, changed: false };
      }
      const body = apply(expr.body, st);
      return { next: st.changed ? { ...expr, body } : expr, changed: st.changed };
    }
    case 'app': {
      const args = expr.args.map((a) => apply(a, st));
      return { next: st.changed ? { ...expr, args } : expr, changed: st.changed };
    }
  }
};

// --- Strict Lean 4.36 Init whnf ---
// Nat.add recurses strictly on its 2nd argument:
//   a + 0 = a          (definitional)
//   a + succ b = succ (a + b) (definitional)
//   succ a + b         (STUCK — requires Nat.succ_add!)
export const whnf = (expr: Expr, fuel = 32): Expr => {
  if (fuel <= 0) return expr;
  const f = fuel - 1;
  switch (expr.k) {
    case 'succ': {
      const inner = whnf(expr.arg, f);
      return inner.k === 'nat' ? n(inner.value + 1) : succ(inner);
    }
    case 'add': {
      const l = whnf(expr.left, f);
      const r = whnf(expr.right, f);
      // Right-argument recursion only (matches Lean 4 Init Nat.add)!
      if (r.k === 'nat' && r.value === 0) return l;
      if (l.k === 'nat' && r.k === 'nat') return n(l.value + r.value);
      if (r.k === 'succ') return succ(whnf(add(l, r.arg), f));
      return add(l, r);
    }
    case 'mul': {
      const l = whnf(expr.left, f);
      const r = whnf(expr.right, f);
      if (r.k === 'nat' && r.value === 0) return n(0);
      if (l.k === 'nat' && r.k === 'nat') return n(l.value * r.value);
      if (r.k === 'succ') return add(whnf(mul(l, r.arg), f), l);
      return mul(l, r);
    }
    case 'sub': {
      const l = whnf(expr.left, f);
      const r = whnf(expr.right, f);
      if (r.k === 'nat' && r.value === 0) return l;
      if (l.k === 'nat' && r.k === 'nat') return n(Math.max(0, l.value - r.value));
      return sub(l, r);
    }
    case 'len': {
      const inner = whnf(expr.arg, f);
      if (inner.k === 'nil') return n(0);
      if (inner.k === 'cons') return whnf(succ(len(inner.tail)), f);
      return len(inner);
    }
    case 'and':
    case 'app':
    case 'cons':
    case 'eq':
    case 'exists':
    case 'forall':
    case 'imp':
    case 'le':
    case 'lt':
    case 'nat':
    case 'nil':
    case 'not':
    case 'or':
    case 'var':
      return expr;
  }
};

// --- Evaluation helper for closed arithmetic propositions (`decide`) ---
export const evalBool = (expr: Expr): boolean | null => {
  const e = whnf(expr);
  switch (e.k) {
    case 'eq': {
      const l = whnf(e.left);
      const r = whnf(e.right);
      if (l.k === 'nat' && r.k === 'nat') return l.value === r.value;
      return exprEq(l, r) ? true : null;
    }
    case 'le': {
      const l = whnf(e.left);
      const r = whnf(e.right);
      return l.k === 'nat' && r.k === 'nat' ? l.value <= r.value : null;
    }
    case 'lt': {
      const l = whnf(e.left);
      const r = whnf(e.right);
      return l.k === 'nat' && r.k === 'nat' ? l.value < r.value : null;
    }
    case 'not': {
      const b = evalBool(e.arg);
      return b === null ? null : !b;
    }
    case 'and': {
      const l = evalBool(e.left);
      const r = evalBool(e.right);
      return l !== null && r !== null ? l && r : null;
    }
    case 'or': {
      const l = evalBool(e.left);
      const r = evalBool(e.right);
      return l !== null && r !== null ? l || r : null;
    }
    case 'add':
    case 'app':
    case 'cons':
    case 'exists':
    case 'forall':
    case 'imp':
    case 'len':
    case 'mul':
    case 'nat':
    case 'nil':
    case 'sub':
    case 'succ':
    case 'var':
      return null;
  }
};

// --- Linear / polynomial normalization helpers for `omega` & `grind` ---
type LinearForm = Map<string, number>; // '' -> constant

const addLinear = (a: LinearForm, b: LinearForm, sign = 1): LinearForm => {
  const out = new Map(a);
  for (const [k, c] of b) {
    const next = (out.get(k) ?? 0) + c * sign;
    if (next === 0) out.delete(k);
    else out.set(k, next);
  }
  return out;
};

const scaleLinear = (a: LinearForm, factor: number): LinearForm => {
  if (factor === 0) return new Map();
  const out = new Map<string, number>();
  for (const [k, c] of a) out.set(k, c * factor);
  return out;
};

const toLinear = (expr: Expr): LinearForm | null => {
  const e = whnf(expr);
  switch (e.k) {
    case 'nat':
      return e.value === 0 ? new Map() : new Map([['', e.value]]);
    case 'var':
      return new Map([[e.name, 1]]);
    case 'len':
      return new Map([[printExpr(e), 1]]);
    case 'succ': {
      const inner = toLinear(e.arg);
      return inner ? addLinear(inner, new Map([['', 1]])) : null;
    }
    case 'add': {
      const l = toLinear(e.left);
      const r = toLinear(e.right);
      return l && r ? addLinear(l, r, 1) : null;
    }
    case 'sub': {
      // Nat subtraction is truncating (0 - 1 = 0); do not translate to unbounded integer subtraction.
      return null;
    }
    case 'mul': {
      const l = toLinear(e.left);
      const r = toLinear(e.right);
      if (!l || !r) return null;
      if (l.size === 1 && l.has('')) return scaleLinear(r, l.get('')!);
      if (r.size === 1 && r.has('')) return scaleLinear(l, r.get('')!);
      if (l.size === 0 || r.size === 0) return new Map();
      return null;
    }
    case 'and':
    case 'app':
    case 'cons':
    case 'eq':
    case 'exists':
    case 'forall':
    case 'imp':
    case 'le':
    case 'lt':
    case 'nil':
    case 'not':
    case 'or':
      return null;
  }
};

export const isLinearEqSound = (lhs: Expr, rhs: Expr, hyps: readonly Expr[]): boolean => {
  // Handle (b - a) + a = b when hypothesis a ≤ b is in context.
  if (lhs.k === 'add' && lhs.left.k === 'sub' && exprEq(lhs.left.right, lhs.right)) {
    const a = lhs.right;
    const b = lhs.left.left;
    if (
      exprEq(rhs, b) &&
      hyps.some((h) => h.k === 'le' && exprEq(h.left, a) && exprEq(h.right, b))
    ) {
      return true;
    }
  }
  const l = toLinear(lhs);
  const r = toLinear(rhs);
  if (!l || !r) return false;
  return addLinear(l, r, -1).size === 0;
};

// Polynomial canonical form (sorted monomial key -> integer coeff) for `grind`.
type PolyForm = Map<string, number>;

const mulMono = (a: string, b: string): string => {
  const vars = [...(a ? a.split('*') : []), ...(b ? b.split('*') : [])].sort();
  return vars.join('*');
};

const addPoly = (a: PolyForm, b: PolyForm, sign = 1): PolyForm => {
  const out = new Map(a);
  for (const [k, c] of b) {
    const next = (out.get(k) ?? 0) + c * sign;
    if (next === 0) out.delete(k);
    else out.set(k, next);
  }
  return out;
};

const mulPoly = (a: PolyForm, b: PolyForm): PolyForm => {
  const out: PolyForm = new Map();
  for (const [ka, ca] of a) {
    for (const [kb, cb] of b) {
      const key = mulMono(ka, kb);
      const next = (out.get(key) ?? 0) + ca * cb;
      if (next === 0) out.delete(key);
      else out.set(key, next);
    }
  }
  return out;
};

const toPoly = (expr: Expr): PolyForm | null => {
  const e = whnf(expr);
  switch (e.k) {
    case 'nat':
      return e.value === 0 ? new Map() : new Map([['', e.value]]);
    case 'var':
      return new Map([[e.name, 1]]);
    case 'succ': {
      const inner = toPoly(e.arg);
      return inner ? addPoly(inner, new Map([['', 1]])) : null;
    }
    case 'add': {
      const l = toPoly(e.left);
      const r = toPoly(e.right);
      return l && r ? addPoly(l, r, 1) : null;
    }
    case 'mul': {
      const l = toPoly(e.left);
      const r = toPoly(e.right);
      return l && r ? mulPoly(l, r) : null;
    }
    case 'and':
    case 'app':
    case 'cons':
    case 'eq':
    case 'exists':
    case 'forall':
    case 'imp':
    case 'le':
    case 'len':
    case 'lt':
    case 'nil':
    case 'not':
    case 'or':
    case 'sub':
      return null;
  }
};

export const isPolyEqSound = (lhs: Expr, rhs: Expr): boolean => {
  const l = toPoly(lhs);
  const r = toPoly(rhs);
  if (!l || !r) return false;
  return addPoly(l, r, -1).size === 0;
};

// --- Pure recursive Script AST serializer (zero floor.id switches!) ---
const pad = (indent: number): string => ' '.repeat(indent);

const emitBody = (stmts: readonly TacticStmt[], indent: number, closed: boolean): string[] => {
  if (stmts.length === 0) {
    return [`${pad(indent)}${closed ? 'rfl' : 'sorry'}`];
  }
  const lines: string[] = [];
  for (const stmt of stmts) {
    lines.push(...emitStmt(stmt, indent));
  }
  if (!closed) {
    const last = stmts[stmts.length - 1]!;
    if (
      last.k !== 'constructor' &&
      last.k !== 'induction' &&
      last.k !== 'byCases' &&
      last.k !== 'cases'
    ) {
      lines.push(`${pad(indent)}sorry`);
    }
  }
  return lines;
};

const emitBranch = (prefix: string, body: readonly TacticStmt[], indent: number): string[] => {
  if (body.length === 0) return [`${pad(indent)}${prefix} sorry`];
  if (body.length === 1) {
    const single = emitStmt(body[0]!, 0);
    if (single.length === 1) return [`${pad(indent)}${prefix} ${single[0]}`];
  }
  const out = [`${pad(indent)}${prefix}`];
  for (const stmt of body) {
    out.push(...emitStmt(stmt, indent + 2));
  }
  return out;
};

export const emitStmt = (stmt: TacticStmt, indent = 2): string[] => {
  const p = pad(indent);
  switch (stmt.k) {
    case 'rfl':
      return [`${p}rfl`];
    case 'intro':
      return [`${p}intro ${stmt.name}`];
    case 'exact':
      return [`${p}exact ${stmt.expr}`];
    case 'apply':
      return [`${p}apply ${stmt.hyp}`];
    case 'rw': {
      const items = stmt.rules.map((r) => (r.rev ? `← ${r.name}` : r.name)).join(', ');
      return [`${p}rw [${items}]`];
    }
    case 'constructor': {
      const out = [`${p}constructor`];
      out.push(...emitBranch('·', stmt.branches[0], indent));
      out.push(...emitBranch('·', stmt.branches[1], indent));
      return out;
    }
    case 'left':
      return [`${p}left`];
    case 'right':
      return [`${p}right`];
    case 'cases': {
      const out = [`${p}cases ${stmt.target} with`];
      for (const arm of stmt.arms) {
        out.push(...emitBranch(`| ${arm.pat} =>`, arm.body, indent));
      }
      return out;
    }
    case 'byCases': {
      const out = [`${p}by_cases ${stmt.hyp} : ${stmt.prop}`];
      out.push(...emitBranch('·', stmt.pos, indent));
      out.push(...emitBranch('·', stmt.neg, indent));
      return out;
    }
    case 'induction': {
      const out = [`${p}induction ${stmt.target} with`];
      for (const arm of stmt.arms) {
        out.push(...emitBranch(`| ${arm.pat} =>`, arm.body, indent));
      }
      return out;
    }
    case 'unfold':
      return [`${p}unfold ${stmt.name}`];
    case 'refine':
      return [`${p}refine ⟨${stmt.witness}, ?_⟩`];
    case 'simp': {
      const kw = stmt.only ? 'simp only' : 'simp';
      return [`${p}${kw} [${stmt.names.join(', ')}]`];
    }
    case 'decide':
      return [`${p}decide`];
    case 'omega':
      return [`${p}omega`];
    case 'grind':
      return [`${p}grind`];
  }
};

export const emitScript = (stmts: readonly TacticStmt[], cleared: boolean): string =>
  emitBody(stmts, 2, cleared).join('\n');
