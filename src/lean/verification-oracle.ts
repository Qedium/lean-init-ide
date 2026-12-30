/**
 * Lean 4.36+ 内核级验证预言机（VerificationOracle）：
 * 通过在隐藏校验后缀中执行真实 Lean 内核类型检查与 `#print axioms`，
 * 替代纯客户端正则/词法判题作为权威通关依据；同时将后缀诊断与用户编辑器诊断隔离，
 * 避免用户看到隐藏后缀产生的噪声信息。
 */
import { findTopLevelAssign, maskLeanComments, maskLeanNonCode } from './lean-lexer';

export type VerificationOracleProvider = 'lean-kernel-lsp' | 'nanoda-attestation';

/** Lean 4 内核唯一允许的标准公理集合；除此之外（含 sorryAx、native_decide 生成公理、自定义 axiom）一律拒绝。 */
export const STANDARD_LEAN_AXIOMS = ['propext', 'Classical.choice', 'Quot.sound'] as const;

const STANDARD_LEAN_AXIOM_SET: ReadonlySet<string> = new Set(STANDARD_LEAN_AXIOMS);

/** 隐藏验证后缀起始标记；用于定位与审计，绝不出现在用户编辑器中。 */
export const ORACLE_SENTINEL = '-- __QEDIUM_VERIFICATION_ORACLE__';

const ORACLE_SECTION_NAME = '__QediumVerificationOracle';

const IDENT_CHAR_CLASS = "A-Za-z0-9_'\\u00C0-\\u024F\\u0370-\\u03FF\\u1F00-\\u1FFF\\u4E00-\\u9FFF";
const IDENT_START_CLASS = 'A-Za-z_\\u00C0-\\u024F\\u0370-\\u03FF\\u1F00-\\u1FFF\\u4E00-\\u9FFF';
const IDENT_PART = `(?:«[^»\\n]+»|[${IDENT_START_CLASS}][${IDENT_CHAR_CLASS}]*)`;
const QUALIFIED_IDENT = `${IDENT_PART}(?:\\.${IDENT_PART})*`;

const DECL_OR_NS_TOKEN = new RegExp(
  `(?<![${IDENT_CHAR_CLASS}])(?:(namespace)\\s+(${QUALIFIED_IDENT})|(section|end)(?:[ \\t]+(${QUALIFIED_IDENT}))?(?![${IDENT_CHAR_CLASS}])|(theorem|lemma)\\s+(${QUALIFIED_IDENT}))`,
  'g',
);

const AXIOMS_NONE_RE = /['`]([^'`\n]+)['`]\s+does not depend on any axioms/i;
const AXIOMS_LIST_RE = /['`]([^'`\n]+)['`]\s+depends on axioms:\s*\[([^\]]*)\]/i;

export type OracleDiagnosticLike = {
  readonly severity?: number;
  readonly message?: string;
  readonly range?: {
    readonly start: { readonly line: number; readonly character?: number };
    readonly end?: { readonly line: number; readonly character?: number };
  };
};

export type VerificationTarget = {
  readonly name: string;
  readonly qualifiedName: string;
  readonly kind: 'theorem' | 'lemma';
  readonly binders: string;
  readonly returnType: string;
  readonly checkType: string;
  readonly rawHeader: string;
};

export type VerificationSuffixBundle = {
  readonly code: string;
  readonly suffixStartLine: number;
  readonly suffixLineCount: number;
  readonly targets: readonly VerificationTarget[];
  readonly targetNames: readonly string[];
  readonly sentinel: string;
};

export type KernelAxiomReport = {
  readonly target: string;
  readonly reportedName?: string;
  readonly axioms: readonly string[];
  readonly disallowedAxioms: readonly string[];
  readonly ok: boolean;
  readonly missing?: boolean;
  readonly duplicate?: boolean;
};

export type VerificationVerdictReason =
  | 'verified'
  | 'no-targets'
  | 'user-error'
  | 'oracle-error'
  | 'disallowed-directive'
  | 'missing-axiom-report'
  | 'duplicate-axiom-report'
  | 'disallowed-axiom'
  | 'unverified-fallback';

/** 单文件 LSP 会话中会污染后缀 elaborator 状态的指令（与 exercise.ts 词法护栏一致）。
 * 注：不禁用 `open`（课程示例使用 `open Std` / `open Classical`）和 `#eval`（第 1 课练习模板包含 `#eval 6 * 7`）。 */
const ENVIRONMENT_OVERRIDE_DIRECTIVE =
  /(?<![A-Za-z0-9_'])(?:local|notation|infix|infixl|infixr|prefix|postfix|scoped|attribute|set_option|macro|elab|syntax|unsafe|partial|extern|implemented_by)(?![A-Za-z0-9_'])/;

export type VerificationVerdict = {
  readonly ok: boolean;
  readonly provider: VerificationOracleProvider;
  readonly reason: VerificationVerdictReason;
  readonly targets: readonly string[];
  readonly axiomReports: readonly KernelAxiomReport[];
  readonly disallowedAxioms: readonly string[];
  readonly userDiagnostics: readonly OracleDiagnosticLike[];
  readonly oracleDiagnostics: readonly OracleDiagnosticLike[];
};

const normalizeWhitespace = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** 统计字符串以 `\n` 分隔后的 0-based 行数（与 LSP 行号对齐）。 */
export const countLines = (text: string): number => text.replace(/\r\n/g, '\n').split('\n').length;

/** 判断公理名是否在 Lean 4 标准公理白名单内。 */
export const isStandardLeanAxiom = (axiomName: string): boolean =>
  STANDARD_LEAN_AXIOM_SET.has(axiomName.trim());

/**
 * 在顶层括号深度为 0 处找到将 binder 列表与返回类型分隔开的 `:`。
 * 忽略 `:=`（不会进入，因为调用前已截断在顶层 `:=` 之前）。
 */
const findTopLevelColon = (text: string): number => {
  let parenDepth = 0;
  let braceDepth = 0;
  let bracketDepth = 0;
  let inGuillemet = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inGuillemet) {
      if (ch === '»') inGuillemet = false;
      continue;
    }
    if (ch === '«') {
      inGuillemet = true;
      continue;
    }
    if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === '{') braceDepth += 1;
    else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === ':' && parenDepth === 0 && braceDepth === 0 && bracketDepth === 0) {
      if (text[i + 1] === '=') continue;
      return i;
    }
  }
  return -1;
};

/** 去掉顶层 `(...)` binder 内部的默认值（如 `(x : Nat := 0)` -> `(x : Nat)`），以便放进 `∀ ..., T`。 */
const stripBinderDefaults = (binders: string, maskedBinders: string = binders): string => {
  let out = '';
  let depth = 0;
  let skippingDefault = false;
  for (let i = 0; i < binders.length; i += 1) {
    const rawCh = binders[i]!;
    const ch = maskedBinders[i] ?? rawCh;
    if (skippingDefault) {
      if (ch === '(' || ch === '{' || ch === '[') {
        depth += 1;
      } else if (ch === ')' || ch === '}' || ch === ']') {
        depth -= 1;
        if (depth === 0) {
          skippingDefault = false;
          out += rawCh;
        }
      }
      continue;
    }
    if (ch === '(' || ch === '{' || ch === '[') {
      depth += 1;
      out += rawCh;
    } else if (ch === ')' || ch === '}' || ch === ']') {
      depth = Math.max(0, depth - 1);
      out += rawCh;
    } else if (depth === 1 && ch === ':' && maskedBinders[i + 1] === '=') {
      skippingDefault = true;
      i += 1;
      out = out.trimEnd();
    } else {
      out += rawCh;
    }
  }
  return out;
};

type ScopeFrame = {
  readonly kind: 'namespace' | 'section';
  readonly name?: string;
};

/**
 * 从 starterCode 中提取所有可验证的 `theorem` / `lemma` 目标，
 * 记录其完全限定名（跟踪 `namespace` / `section` / `end`）、binder、返回类型与 `∀` 检查类型。
 */
export const extractVerificationTargets = (starterCode: string): VerificationTarget[] => {
  const commentsMasked = maskLeanComments(starterCode);
  const nonCode = maskLeanNonCode(starterCode);
  const scopeStack: ScopeFrame[] = [];
  const targets: VerificationTarget[] = [];
  const seen = new Set<string>();

  for (const match of nonCode.matchAll(DECL_OR_NS_TOKEN)) {
    if (match[1] === 'namespace' && match[2]) {
      scopeStack.push(
        ...match[2].split('.').map((name): ScopeFrame => ({ kind: 'namespace', name })),
      );
      continue;
    }
    if (match[3] === 'section') {
      if (match[4]) {
        scopeStack.push(
          ...match[4].split('.').map((name): ScopeFrame => ({ kind: 'section', name })),
        );
      } else {
        scopeStack.push({ kind: 'section' });
      }
      continue;
    }
    if (match[3] === 'end') {
      if (match[4]) {
        const parts = match[4].split('.');
        for (let i = parts.length - 1; i >= 0; i -= 1) {
          if (scopeStack[scopeStack.length - 1]?.name === parts[i]) scopeStack.pop();
        }
      } else if (scopeStack.length > 0) {
        scopeStack.pop();
      }
      continue;
    }

    const kind = match[5] as 'theorem' | 'lemma' | undefined;
    const rawName = match[6];
    if (!kind || !rawName) continue;

    const start = match.index ?? 0;
    const afterName = start + match[0].length;
    const assignIdx = findTopLevelAssign(nonCode, afterName);
    if (assignIdx < 0) continue;

    const spanBetween = nonCode.slice(afterName, assignIdx);
    if (
      new RegExp(`(?<![${IDENT_CHAR_CLASS}])(?:theorem|lemma)(?![${IDENT_CHAR_CLASS}])`).test(
        spanBetween,
      )
    ) {
      continue;
    }

    const sigRaw = commentsMasked.slice(afterName, assignIdx);
    const sigMasked = nonCode.slice(afterName, assignIdx);
    const colonIdx = findTopLevelColon(sigMasked);
    if (colonIdx < 0) continue;

    const rawBindersSlice = sigRaw.slice(0, colonIdx);
    const maskedBindersSlice = sigMasked.slice(0, colonIdx);
    const binders = normalizeWhitespace(rawBindersSlice);
    const returnType = normalizeWhitespace(sigRaw.slice(colonIdx + 1));
    if (!returnType) continue;

    const activeNamespaces = scopeStack
      .filter(
        (frame): frame is { readonly kind: 'namespace'; readonly name: string } =>
          frame.kind === 'namespace' && Boolean(frame.name),
      )
      .map((frame) => frame.name);
    const qualifiedName =
      activeNamespaces.length > 0 ? `${activeNamespaces.join('.')}.${rawName}` : rawName;
    if (seen.has(qualifiedName)) continue;
    seen.add(qualifiedName);

    const sanitizedBinders = normalizeWhitespace(
      stripBinderDefaults(rawBindersSlice, maskedBindersSlice),
    );
    const checkType = sanitizedBinders ? `∀ ${sanitizedBinders}, ${returnType}` : returnType;
    const rawHeader = normalizeWhitespace(commentsMasked.slice(start, assignIdx + 2));

    targets.push({
      name: rawName,
      qualifiedName,
      kind,
      binders,
      returnType,
      checkType,
      rawHeader,
    });
  }

  return targets;
};

/**
 * 为 `userCode` 构造带隐藏 Lean 4.36+ 内核验证后缀的完整文档文本。
 *
 * 后缀以 `ORACLE_SENTINEL` 开头，置于独立 `section` 中，对每个目标执行：
 * 1. `example : <checkType> := @_root_.<qualifiedName>`（强校验名称未被命名空间遮蔽且类型严格一致）；
 * 2. `#print axioms _root_.<qualifiedName>`（由 Lean 内核输出真实传递公理闭包）。
 */
export const buildKernelVerificationSuffix = (
  starterCode: string,
  userCode: string,
): VerificationSuffixBundle => {
  const normalizedUser = userCode.replace(/\r\n/g, '\n');
  const targets = extractVerificationTargets(starterCode);
  const targetNames = targets.map((t) => t.qualifiedName);
  const userTrailingNewline = normalizedUser.length === 0 || normalizedUser.endsWith('\n');
  const baseText = userTrailingNewline ? normalizedUser : `${normalizedUser}\n`;
  const suffixStartLine = baseText.length === 0 ? 0 : baseText.split('\n').length - 1;

  if (targets.length === 0) {
    return {
      code: userCode,
      suffixStartLine,
      suffixLineCount: 0,
      targets: [],
      targetNames: [],
      sentinel: ORACLE_SENTINEL,
    };
  }

  const lines: string[] = [
    ORACLE_SENTINEL,
    `section ${ORACLE_SECTION_NAME}`,
    'set_option linter.unusedVariables false',
  ];
  for (const target of targets) {
    const rootRef = `_root_.${target.qualifiedName}`;
    lines.push(`example : ${target.checkType} := @${rootRef}`);
    lines.push(`#print axioms ${rootRef}`);
  }
  lines.push(`end ${ORACLE_SECTION_NAME}`);

  const suffixText = `${lines.join('\n')}\n`;
  return {
    code: `${baseText}${suffixText}`,
    suffixStartLine,
    suffixLineCount: lines.length,
    targets,
    targetNames,
    sentinel: ORACLE_SENTINEL,
  };
};

/**
 * 按 `suffixStartLine` 将 LSP 诊断拆分为用户可见诊断与预言机隐藏诊断。
 */
export const splitOracleDiagnostics = <T extends OracleDiagnosticLike>(
  diagnostics: readonly T[],
  suffixStartLine: number,
): { readonly userDiagnostics: T[]; readonly oracleDiagnostics: T[] } => {
  if (suffixStartLine < 0) {
    return { userDiagnostics: [...diagnostics], oracleDiagnostics: [] };
  }
  const userDiagnostics: T[] = [];
  const oracleDiagnostics: T[] = [];
  for (const diag of diagnostics) {
    const line = diag.range?.start.line;
    if (line !== undefined && line >= suffixStartLine) {
      oracleDiagnostics.push(diag);
    } else {
      userDiagnostics.push(diag);
    }
  }
  return { userDiagnostics, oracleDiagnostics };
};

const stripRootPrefix = (name: string): string =>
  name.startsWith('_root_.') ? name.slice('_root_.'.length) : name;

type ParsedAxiomLine = {
  readonly name: string;
  readonly axioms: readonly string[];
};

const parseAxiomMessage = (message: string): ParsedAxiomLine | null => {
  const noneMatch = AXIOMS_NONE_RE.exec(message);
  if (noneMatch?.[1]) {
    return { name: stripRootPrefix(noneMatch[1].trim()), axioms: [] };
  }
  const listMatch = AXIOMS_LIST_RE.exec(message);
  if (listMatch?.[1]) {
    const rawList = listMatch[2]?.trim() ?? '';
    const axioms =
      rawList.length === 0
        ? []
        : rawList
            .split(',')
            .map((item) => item.trim())
            .filter(Boolean);
    return { name: stripRootPrefix(listMatch[1].trim()), axioms };
  }
  return null;
};

/**
 * 从预言机诊断（`line >= suffixStartLine`）中解析 `#print axioms` 输出，
 * 并逐个目标校验其传递公理闭包是否严格落入 `STANDARD_LEAN_AXIOMS`。
 */
export const parseKernelAxiomDiagnostics = (
  diagnostics: readonly OracleDiagnosticLike[],
  suffixStartLine: number,
  targetNames: readonly string[],
): KernelAxiomReport[] => {
  const parsed: ParsedAxiomLine[] = [];
  for (const diag of diagnostics) {
    const line = diag.range?.start.line;
    if (suffixStartLine >= 0 && (line === undefined || line < suffixStartLine)) continue;
    const message = diag.message ?? '';
    const info = parseAxiomMessage(message);
    if (info) parsed.push(info);
  }

  return targetNames.map((rawTarget) => {
    const target = stripRootPrefix(rawTarget);
    const matches = parsed.filter((entry) => entry.name === target);
    if (matches.length === 0) {
      return {
        target,
        axioms: [],
        disallowedAxioms: [],
        ok: false,
        missing: true,
      };
    }
    if (matches.length !== 1) {
      const axioms = [...new Set(matches.flatMap((entry) => entry.axioms))];
      return {
        target,
        reportedName: target,
        axioms,
        disallowedAxioms: axioms.filter((ax) => !isStandardLeanAxiom(ax)),
        ok: false,
        duplicate: true,
      };
    }
    const matched = matches[0]!;
    const disallowedAxioms = matched.axioms.filter((ax) => !isStandardLeanAxiom(ax));
    return {
      target,
      reportedName: matched.name,
      axioms: matched.axioms,
      disallowedAxioms,
      ok: disallowedAxioms.length === 0,
    };
  });
};

const hasErrorSeverity = (diagnostics: readonly OracleDiagnosticLike[]): boolean =>
  diagnostics.some((diag) => (diag.severity ?? 1) === 1);

export type EvaluateKernelVerificationParams = {
  readonly starterCode: string;
  readonly userCode: string;
  readonly diagnostics: readonly OracleDiagnosticLike[];
  readonly suffixStartLine?: number;
  readonly provider?: VerificationOracleProvider;
};

/**
 * 权威内核验证裁决：
 * 1. 拆分用户诊断与隐藏后缀诊断；
 * 2. 校验用户代码与预言机后缀均零 Error；
 * 3. 校验每个目标声明均收到 `#print axioms` 报告，且所有传递公理严格属于 `STANDARD_LEAN_AXIOMS`。
 */
export const evaluateKernelVerification = (
  params: EvaluateKernelVerificationParams,
): VerificationVerdict => {
  const provider: VerificationOracleProvider = params.provider ?? 'lean-kernel-lsp';
  const targets = extractVerificationTargets(params.starterCode);
  const targetNames = targets.map((t) => t.qualifiedName);
  const suffixStartLine =
    params.suffixStartLine ??
    buildKernelVerificationSuffix(params.starterCode, params.userCode).suffixStartLine;

  const { userDiagnostics, oracleDiagnostics } = splitOracleDiagnostics(
    params.diagnostics,
    targetNames.length > 0 ? suffixStartLine : -1,
  );

  if (targetNames.length === 0) {
    return {
      ok: !hasErrorSeverity(userDiagnostics),
      provider,
      reason: hasErrorSeverity(userDiagnostics) ? 'user-error' : 'no-targets',
      targets: [],
      axiomReports: [],
      disallowedAxioms: [],
      userDiagnostics,
      oracleDiagnostics,
    };
  }

  const axiomReports = parseKernelAxiomDiagnostics(oracleDiagnostics, suffixStartLine, targetNames);
  const disallowedAxioms = [...new Set(axiomReports.flatMap((r) => r.disallowedAxioms))];

  if (hasErrorSeverity(userDiagnostics)) {
    return {
      ok: false,
      provider,
      reason: 'user-error',
      targets: targetNames,
      axiomReports,
      disallowedAxioms,
      userDiagnostics,
      oracleDiagnostics,
    };
  }

  if (ENVIRONMENT_OVERRIDE_DIRECTIVE.test(maskLeanNonCode(params.userCode))) {
    return {
      ok: false,
      provider,
      reason: 'disallowed-directive',
      targets: targetNames,
      axiomReports,
      disallowedAxioms,
      userDiagnostics,
      oracleDiagnostics,
    };
  }

  if (hasErrorSeverity(oracleDiagnostics)) {
    return {
      ok: false,
      provider,
      reason: 'oracle-error',
      targets: targetNames,
      axiomReports,
      disallowedAxioms,
      userDiagnostics,
      oracleDiagnostics,
    };
  }

  if (axiomReports.some((report) => report.missing)) {
    return {
      ok: false,
      provider,
      reason: 'missing-axiom-report',
      targets: targetNames,
      axiomReports,
      disallowedAxioms,
      userDiagnostics,
      oracleDiagnostics,
    };
  }

  if (axiomReports.some((report) => report.duplicate)) {
    return {
      ok: false,
      provider,
      reason: 'duplicate-axiom-report',
      targets: targetNames,
      axiomReports,
      disallowedAxioms,
      userDiagnostics,
      oracleDiagnostics,
    };
  }

  if (disallowedAxioms.length > 0) {
    return {
      ok: false,
      provider,
      reason: 'disallowed-axiom',
      targets: targetNames,
      axiomReports,
      disallowedAxioms,
      userDiagnostics,
      oracleDiagnostics,
    };
  }

  return {
    ok: true,
    provider,
    reason: 'verified',
    targets: targetNames,
    axiomReports,
    disallowedAxioms: [],
    userDiagnostics,
    oracleDiagnostics,
  };
};
