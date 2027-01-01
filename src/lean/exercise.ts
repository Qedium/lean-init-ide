/**
 * 练习通关判定：只声明「无 sorry + 无 Error」不够，清空编辑器也会被误判成通关。
 * 这里额外要求 starter 里声明的定理/定义名称与签名仍然存在，且拦截注释混淆与作弊公理。
 */
import { findTopLevelAssign, maskLeanComments, maskLeanNonCode } from './lean-lexer';

export type DiagnosticLike = { severity?: number; message?: string };

const IDENT_CHAR_CLASS = "A-Za-z0-9_'\\u00C0-\\u024F\\u0370-\\u03FF\\u1F00-\\u1FFF\\u4E00-\\u9FFF";
const IDENT_START_CLASS = 'A-Za-z_\\u00C0-\\u024F\\u0370-\\u03FF\\u1F00-\\u1FFF\\u4E00-\\u9FFF';
const IDENT_PART = `(?:«[^»\\n]+»|[${IDENT_START_CLASS}][${IDENT_CHAR_CLASS}]*)`;
const QUALIFIED_IDENT = `${IDENT_PART}(?:\\.${IDENT_PART})*`;

const NAMED_DECLARATION = new RegExp(
  `(?<![${IDENT_CHAR_CLASS}])(?:theorem|lemma|def|structure|inductive|class|abbrev|opaque|instance)\\s+(${QUALIFIED_IDENT})`,
  'g',
);

const THEOREM_OR_LEMMA_START = new RegExp(
  `(?<![${IDENT_CHAR_CLASS}])(?:theorem|lemma)\\s+(${QUALIFIED_IDENT})`,
  'g',
);

const DECLARATION_START = new RegExp(
  `(?<![${IDENT_CHAR_CLASS}])(?:theorem|lemma|def|opaque|structure|inductive|class|abbrev|instance)\\s+(${QUALIFIED_IDENT})`,
  'g',
);

const CHEAT_TACTIC_OR_AXIOM =
  /(?<![A-Za-z0-9_'])(?:sorry|sorryAx|admit|axiom|unsafe|opaque|xyzzyAxiom|native_decide|extern|implemented_by|partial|macro|elab|syntax|notation|local|infix|infixl|infixr|prefix|postfix|scoped|attribute|set_option)(?![A-Za-z0-9_'])/;
const GLOBAL_CHEAT_AXIOM =
  /(?<![A-Za-z0-9_'])(?:sorryAx|admit|axiom|unsafe|opaque|xyzzyAxiom|native_decide|extern|implemented_by|partial|macro|elab|syntax|notation|local|infix|infixl|infixr|prefix|postfix|scoped|attribute|set_option)(?![A-Za-z0-9_'])/;
const SORRY_DIAGNOSTIC = /uses\s+'sorry'|sorryAx/i;

/** 证明流派：同一个结论可以有完全不同的写法。 */
export type ProofBadge = 'automation' | 'handcrafted' | 'term-mode';

/** 流派识别结果；`codeChars` 用于证明高尔夫的最短纪录。 */
export type ProofStyle = {
  badges: ProofBadge[];
  codeChars: number;
};

/** 挑战判题模式：经典、真假审判、契约修复、多层悬赏。 */
export type ChallengeMode = 'classic' | 'verdict' | 'bugfix' | 'bounty';

/** 悬赏厅的三层槽位。 */
export type ChallengeTier = 'bronze' | 'silver' | 'legend';

const AUTOMATION_TACTIC = /\b(?:omega|grind|decide|simp)\b/;

/** 提取 starter 里所有具名声明的名字；`example` 没有名字，不参与通关判定。 */
export const declarationNames = (code: string): string[] => {
  const nonCode = maskLeanNonCode(code);
  const names = new Set<string>();
  for (const match of nonCode.matchAll(NAMED_DECLARATION)) {
    if (match[1]) names.add(match[1]);
  }
  return [...names];
};

const normalizeWhitespace = (text: string): string => text.replace(/\s+/g, ' ').trim();

type TheoremHeaderEntry = {
  readonly name: string;
  readonly header: string;
  readonly assignEnd: number;
};

const extractTheoremHeaderEntries = (code: string): TheoremHeaderEntry[] => {
  const commentsMasked = maskLeanComments(code);
  const nonCode = maskLeanNonCode(code);
  const entries: TheoremHeaderEntry[] = [];
  for (const match of nonCode.matchAll(THEOREM_OR_LEMMA_START)) {
    const start = match.index ?? 0;
    const name = match[1];
    if (!name) continue;
    const afterName = start + match[0].length;
    const assignIdx = findTopLevelAssign(nonCode, afterName);
    if (assignIdx < 0) continue;
    // 确保到 `:=` 之间没有跨越另一条 theorem/lemma 声明
    const spanBetween = nonCode.slice(afterName, assignIdx);
    if (
      new RegExp(`(?<![${IDENT_CHAR_CLASS}])(?:theorem|lemma)(?![${IDENT_CHAR_CLASS}])`).test(
        spanBetween,
      )
    ) {
      continue;
    }
    entries.push({
      name,
      header: normalizeWhitespace(commentsMasked.slice(start, assignIdx + 2)),
      assignEnd: assignIdx + 2,
    });
  }
  return entries;
};

/** 提取代码中每条 theorem / lemma 到顶层 `:=` 为止的归一化签名（用于防止篡改结论绕过判题）。 */
export const theoremHeaders = (code: string): string[] =>
  extractTheoremHeaderEntries(code).map((entry) => entry.header);

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 名称必须作为完整标识符出现，避免 `add_zero` 被 `add_zero_twice` 蹭到。 */
const hasIdentifier = (code: string, name: string): boolean => {
  if (name.startsWith('«') && name.endsWith('»')) {
    return code.includes(name);
  }
  return new RegExp(
    `(?<![${IDENT_CHAR_CLASS}])${escapeRegExp(name)}(?![${IDENT_CHAR_CLASS}])`,
  ).test(code);
};

/** 只有带 sorry 且声明了具名定理的练习模板才需要通关徽章。 */
export const isExerciseStarter = (starter: string): boolean =>
  /\bsorry\b/.test(maskLeanNonCode(starter)) && declarationNames(starter).length > 0;

/** 只把真正的错误诊断算失败；悬赏厅允许其它槽位暂时留着 sorry 警告。 */
const hasErrorDiagnostic = (diagnostics: readonly DiagnosticLike[]): boolean =>
  diagnostics.some((item) => (item.severity ?? 1) === 1);

const hasSorryDiagnostic = (diagnostics: readonly DiagnosticLike[]): boolean =>
  diagnostics.some((item) => SORRY_DIAGNOSTIC.test(item.message ?? ''));

const groupTheoremHeadersByName = (code: string): Map<string, string[]> => {
  const grouped = new Map<string, string[]>();
  for (const entry of extractTheoremHeaderEntries(code)) {
    const existing = grouped.get(entry.name);
    if (existing) {
      existing.push(entry.header);
    } else {
      grouped.set(entry.name, [entry.header]);
    }
  }
  return grouped;
};

export const isExerciseSolved = (
  starter: string,
  current: string,
  diagnostics: readonly DiagnosticLike[],
): boolean => {
  const names = declarationNames(starter);
  if (names.length === 0) return false;
  const nonCode = maskLeanNonCode(current);
  if (CHEAT_TACTIC_OR_AXIOM.test(nonCode)) return false;
  if (!names.every((name) => hasIdentifier(nonCode, name))) return false;

  const starterEntries = extractTheoremHeaderEntries(starter);
  if (starterEntries.length > 0) {
    const currentHeaders = groupTheoremHeadersByName(current);
    const hasExactUniqueHeaders = starterEntries.every((entry) => {
      const currentHeadersForName = currentHeaders.get(entry.name) ?? [];
      return currentHeadersForName.length === 1 && currentHeadersForName[0] === entry.header;
    });
    if (!hasExactUniqueHeaders) return false;
  }

  return !hasErrorDiagnostic(diagnostics) && !hasSorryDiagnostic(diagnostics);
};

/**
 * 识别证明流派并计算有效代码字符数。
 *
 * - `automation`：用了 omega / grind / decide / simp；
 * - `handcrafted`：用了 by 战术块，但没有借助上述自动化；
 * - `term-mode`：定理直接给出证明项（`:= rfl`、`⟨...⟩` 等），没有 by 战术块。
 */
export const analyzeProofStyle = (code: string): ProofStyle => {
  const commentsMasked = maskLeanComments(code);
  const nonCode = maskLeanNonCode(code);
  const badges: ProofBadge[] = [];
  const automatic = AUTOMATION_TACTIC.test(nonCode);
  if (automatic) badges.push('automation');

  const entries = extractTheoremHeaderEntries(code);
  const proofStarts = entries.map((entry) => nonCode.slice(entry.assignEnd).trimStart());
  const usesTacticBlock = proofStarts.some((proof) => /^by\b/.test(proof));
  if (proofStarts.length > 0 && !usesTacticBlock) badges.push('term-mode');
  if (usesTacticBlock && !automatic) badges.push('handcrafted');

  return {
    badges,
    codeChars: Array.from(commentsMasked.replace(/\s+/g, '')).length,
  };
};

/** 抽取某个具名声明的全部源码片段，供悬赏厅逐层判定并拦截重复或命名空间遮蔽。 */
const declarationSnippets = (maskedCode: string, name: string): string[] => {
  const matches = [...maskedCode.matchAll(DECLARATION_START)];
  const snippets: string[] = [];
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]!;
    if (match[1] !== name) continue;
    const start = match.index ?? 0;
    const end =
      i + 1 < matches.length ? (matches[i + 1]!.index ?? maskedCode.length) : maskedCode.length;
    snippets.push(maskedCode.slice(start, end));
  }
  return snippets;
};

/**
 * 基于已屏蔽注释/字符串的顶层声明片段构建有向引用图，做传递 `sorry` 污点传播：
 * 拦截 `tier_silver := tier_bronze` 或 `tier_bronze -> helper -> tier_silver` 类跨槽位洗白，
 * 同时不误伤未引用污点声明的其它干净槽位。
 */
const collectSorryTaintedDeclarations = (maskedCode: string): Set<string> => {
  const matches = [...maskedCode.matchAll(DECLARATION_START)];
  const declSnippets = new Map<string, string[]>();
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]!;
    const name = match[1];
    if (!name) continue;
    const start = match.index ?? 0;
    const end =
      i + 1 < matches.length ? (matches[i + 1]!.index ?? maskedCode.length) : maskedCode.length;
    const snippet = maskedCode.slice(start, end);
    const existing = declSnippets.get(name);
    if (existing) {
      existing.push(snippet);
    } else {
      declSnippets.set(name, [snippet]);
    }
  }

  const tainted = new Set<string>();
  for (const [name, snippets] of declSnippets) {
    if (snippets.some((snippet) => /\bsorry\b/.test(snippet))) {
      tainted.add(name);
    }
  }
  if (tainted.size === 0) return tainted;

  let changed = true;
  while (changed) {
    changed = false;
    for (const [name, snippets] of declSnippets) {
      if (tainted.has(name)) continue;
      for (const taintedName of tainted) {
        if (snippets.some((snippet) => hasIdentifier(snippet, taintedName))) {
          tainted.add(name);
          changed = true;
          break;
        }
      }
    }
  }
  return tainted;
};

const stripDeclarationSpans = (maskedCode: string, names: ReadonlySet<string>): string => {
  const matches = [...maskedCode.matchAll(DECLARATION_START)];
  let out = '';
  let cursor = 0;
  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]!;
    const start = match.index ?? 0;
    const end =
      i + 1 < matches.length ? (matches[i + 1]!.index ?? maskedCode.length) : maskedCode.length;
    if (names.has(match[1] ?? '')) {
      out += `${maskedCode.slice(cursor, start)} `;
      cursor = end;
    }
  }
  return out + maskedCode.slice(cursor);
};

/** 悬赏厅：独立判断三层槽位各自是否已经消除 sorry，且定理头签名必须与 starter 一致。 */
export const solvedChallengeTiers = (
  spec: ChallengeSpec,
  current: string,
  diagnostics: readonly DiagnosticLike[],
): ChallengeTier[] => {
  if (!spec.bounty || hasErrorDiagnostic(diagnostics)) return [];
  const nonCode = maskLeanNonCode(current);
  if (GLOBAL_CHEAT_AXIOM.test(nonCode)) return [];

  const slots: Array<[ChallengeTier, string]> = [
    ['bronze', spec.bounty.bronze],
    ['silver', spec.bounty.silver],
    ['legend', spec.bounty.legend],
  ];
  const snippetsByName = new Map(
    slots.map(([, name]) => [name, declarationSnippets(nonCode, name)]),
  );
  const uniqueSlotNames = new Set(
    slots.map(([, name]) => name).filter((name) => (snippetsByName.get(name)?.length ?? 0) === 1),
  );
  const outsideSlots = stripDeclarationSpans(nonCode, uniqueSlotNames);
  if (CHEAT_TACTIC_OR_AXIOM.test(outsideSlots)) return [];

  const hasAnySlotSorry = [...snippetsByName.values()].some((snippets) =>
    snippets.some((snippet) => /\bsorry\b/.test(snippet)),
  );
  if (hasSorryDiagnostic(diagnostics) && !hasAnySlotSorry) return [];

  const starterHeaders = new Map(
    extractTheoremHeaderEntries(spec.starter).map((entry) => [entry.name, entry.header]),
  );
  const currentHeaders = groupTheoremHeadersByName(current);
  const taintedDeclarations = collectSorryTaintedDeclarations(nonCode);

  return slots
    .filter(([, name]) => {
      const snippets = snippetsByName.get(name) ?? [];
      if (
        snippets.length !== 1 ||
        CHEAT_TACTIC_OR_AXIOM.test(snippets[0]!) ||
        taintedDeclarations.has(name)
      ) {
        return false;
      }
      const expectedHeader = starterHeaders.get(name);
      if (expectedHeader !== undefined) {
        const currentHeadersForName = currentHeaders.get(name) ?? [];
        if (currentHeadersForName.length !== 1 || currentHeadersForName[0] !== expectedHeader) {
          return false;
        }
      }
      return true;
    })
    .map(([tier]) => tier);
};

/** 挑战数据里参与判题的最小结构；避免 `exercise.ts` 反向依赖整个挑战表。 */
export type ChallengeSpec = {
  mode: ChallengeMode;
  /** 当前语言的骨架，用于经典模式与悬赏厅的签名保护。 */
  starter: string;
  /** 真假审判庭：正确候选与错误候选的定理名。 */
  verdict?: { correct: string; wrong: string };
  /** 契约漏洞猎人：必须原样保留的核心结论片段。 */
  requiredConclusion?: string;
  /** 悬赏厅：三层槽位的定理名。 */
  bounty?: { bronze: string; silver: string; legend: string };
};

const keepsRequiredConclusion = (active: string, required: string | undefined): boolean =>
  required === undefined || normalizeWhitespace(active).includes(normalizeWhitespace(required));

/**
 * 挑战统一判题入口。
 *
 * 经典模式直接复用课程练习的签名保护；其它模式只要求「无作弊 + 零 Error + 无 sorry 诊断」，
 * 再按各自的通关契约检查正确候选或受保护结论。
 */
export const isChallengeSolved = (
  spec: ChallengeSpec,
  current: string,
  diagnostics: readonly DiagnosticLike[],
): boolean => {
  if (spec.mode === 'classic') return isExerciseSolved(spec.starter, current, diagnostics);
  if (spec.mode === 'bounty') {
    return solvedChallengeTiers(spec, current, diagnostics).length > 0;
  }

  const nonCode = maskLeanNonCode(current);
  if (
    CHEAT_TACTIC_OR_AXIOM.test(nonCode) ||
    hasErrorDiagnostic(diagnostics) ||
    hasSorryDiagnostic(diagnostics)
  ) {
    return false;
  }
  if (!keepsRequiredConclusion(nonCode, spec.requiredConclusion)) return false;

  if (spec.mode === 'verdict') {
    return spec.verdict !== undefined && hasIdentifier(nonCode, spec.verdict.correct);
  }
  return true;
};
