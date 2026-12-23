/**
 * Goal 面板假设变化 Diff 高亮引擎：
 * - 对比前后两步 `$/lean/plainGoal` 输出中的局部假设（hypothesis），标记新增（added）与变更（changed）行；
 * - 仅操作 DOM 节点与 `textContent`，保留完整原始 Goal 文本（`goalEl.textContent === nextGoal`），
 *   不污染剪贴板复制与既有文本断言。
 */

export type GoalLineKind = 'case' | 'hypothesis' | 'target' | 'plain';
export type GoalDiffStatus = 'unchanged' | 'added' | 'changed';

export type GoalDiffLine = {
  readonly text: string;
  readonly kind: GoalLineKind;
  readonly diff: GoalDiffStatus;
};

export type GoalDiffResult = {
  readonly lines: readonly GoalDiffLine[];
  readonly addedCount: number;
  readonly changedCount: number;
};

export type GoalDiffLabels = {
  readonly added: string;
  readonly changed: string;
};

const HYP_DECL_RE = /^([\p{L}_][\p{L}\p{N}_'✝]*(?:\s+[\p{L}_][\p{L}\p{N}_'✝]*)*)\s*(:|:=)\s*(.*)$/u;

/** 判断文本是否为包含 `⊢` 的真实证明目标（排除占位提示或 `no goals`）。 */
export const hasProofGoal = (text: string | null | undefined): boolean => {
  if (!text) return false;
  return text.split('\n').some((line) => line.trimStart().startsWith('⊢'));
};

type ParsedLine = {
  readonly text: string;
  readonly kind: GoalLineKind;
  readonly names: readonly string[];
  readonly signature: string;
};

/**
 * 将 Goal 文本按行解析为结构化条目，同时把多行假设的缩进续行合并到其主声明签名中。
 */
const parseGoalLines = (text: string): ParsedLine[] => {
  const rawLines = text.replace(/\r\n/g, '\n').split('\n');
  const parsed: Array<{
    text: string;
    kind: GoalLineKind;
    names: string[];
    signature: string;
    groupIndex: number;
  }> = [];

  let inTarget = false;
  let activeHypIndex = -1;

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      inTarget = false;
      activeHypIndex = -1;
      parsed.push({ text: line, kind: 'plain', names: [], signature: '', groupIndex: -1 });
      continue;
    }

    if (trimmed.startsWith('case ')) {
      inTarget = false;
      activeHypIndex = -1;
      parsed.push({ text: line, kind: 'case', names: [], signature: '', groupIndex: -1 });
      continue;
    }

    if (trimmed.startsWith('⊢')) {
      inTarget = true;
      activeHypIndex = -1;
      parsed.push({ text: line, kind: 'target', names: [], signature: '', groupIndex: -1 });
      continue;
    }

    // 缩进续行归属于上一条假设或目标
    if (/^\s+/.test(line)) {
      if (inTarget) {
        parsed.push({ text: line, kind: 'target', names: [], signature: '', groupIndex: -1 });
        continue;
      }
      if (activeHypIndex >= 0) {
        const owner = parsed[activeHypIndex]!;
        owner.signature = `${owner.signature} ${trimmed}`.trim();
        parsed.push({
          text: line,
          kind: 'hypothesis',
          names: owner.names,
          signature: '',
          groupIndex: activeHypIndex,
        });
        continue;
      }
    }

    const match = !inTarget ? HYP_DECL_RE.exec(trimmed) : null;
    if (match) {
      const names = match[1]!.trim().split(/\s+/).filter(Boolean);
      const op = match[2]!;
      const rhs = (match[3] ?? '').trim();
      const idx = parsed.length;
      activeHypIndex = idx;
      parsed.push({
        text: line,
        kind: 'hypothesis',
        names,
        signature: `${op} ${rhs}`.trim(),
        groupIndex: idx,
      });
      continue;
    }

    activeHypIndex = -1;
    parsed.push({ text: line, kind: 'plain', names: [], signature: '', groupIndex: -1 });
  }

  // 把多行假设主声明的最终 signature 同步给续行，便于整块高亮
  return parsed.map((entry) => ({
    text: entry.text,
    kind: entry.kind,
    names: entry.names,
    signature: entry.groupIndex >= 0 ? parsed[entry.groupIndex]!.signature : entry.signature,
  }));
};

const extractHypothesisMap = (text: string): Map<string, Set<string>> => {
  const map = new Map<string, Set<string>>();
  for (const entry of parseGoalLines(text)) {
    if (entry.kind !== 'hypothesis' || entry.names.length === 0) continue;
    const normalizedSig = entry.signature.replace(/\s+/g, ' ').trim();
    for (const name of entry.names) {
      let sigs = map.get(name);
      if (!sigs) {
        sigs = new Set<string>();
        map.set(name, sigs);
      }
      sigs.add(normalizedSig);
    }
  }
  return map;
};

/**
 * 对比上一步与当前步骤的 Goal 文本，计算每一行的假设变更状态。
 * 首次展示 Goal（`prevGoal` 非真实证明目标）时不误报 diff。
 */
export const computeGoalHypothesisDiff = (
  prevGoal: string | null,
  nextGoal: string,
): GoalDiffResult => {
  const normalizedNext = nextGoal.replace(/\r\n/g, '\n');
  if (!hasProofGoal(normalizedNext)) {
    return {
      lines: normalizedNext.split('\n').map((text) => ({
        text,
        kind: 'plain' as const,
        diff: 'unchanged' as const,
      })),
      addedCount: 0,
      changedCount: 0,
    };
  }

  const parsedNext = parseGoalLines(normalizedNext);
  if (!hasProofGoal(prevGoal)) {
    return {
      lines: parsedNext.map((entry) => ({
        text: entry.text,
        kind: entry.kind,
        diff: 'unchanged' as const,
      })),
      addedCount: 0,
      changedCount: 0,
    };
  }

  const prevMap = extractHypothesisMap(prevGoal!);
  let addedCount = 0;
  let changedCount = 0;
  const counted = new Set<string>();

  const lines: GoalDiffLine[] = parsedNext.map((entry) => {
    if (entry.kind !== 'hypothesis' || entry.names.length === 0) {
      return { text: entry.text, kind: entry.kind, diff: 'unchanged' };
    }

    const normalizedSig = entry.signature.replace(/\s+/g, ' ').trim();
    const hadAny = entry.names.some((name) => prevMap.has(name));
    let diff: GoalDiffStatus = 'unchanged';

    if (!hadAny) {
      diff = 'added';
    } else if (
      entry.names.some((name) => {
        const prevSigs = prevMap.get(name);
        return !prevSigs || !prevSigs.has(normalizedSig);
      })
    ) {
      diff = 'changed';
    }

    const key = `${entry.names.join(',')}:${diff}`;
    if (diff === 'added' && !counted.has(key)) {
      counted.add(key);
      addedCount += 1;
    } else if (diff === 'changed' && !counted.has(key)) {
      counted.add(key);
      changedCount += 1;
    }

    return { text: entry.text, kind: entry.kind, diff };
  });

  return { lines, addedCount, changedCount };
};

const DIFF_LINE_CLASS: Record<Exclude<GoalDiffStatus, 'unchanged'>, string> = {
  added: 'rounded-sm border-l-2 border-ok bg-ok/15 pl-1.5 text-fg',
  changed: 'rounded-sm border-l-2 border-warn bg-warn/15 pl-1.5 text-fg',
};

/**
 * 将 Goal 文本渲染到 `<pre data-role="goal">` 中，并对新增/变更假设行添加轻量高亮样式。
 * 保证 `goalEl.textContent === nextGoal.replace(/\r\n/g, '\n')`。
 */
export const renderGoalWithDiff = (
  goalEl: HTMLElement,
  prevGoal: string | null,
  nextGoal: string,
  labels: GoalDiffLabels = { added: 'New hypothesis', changed: 'Changed hypothesis' },
): GoalDiffResult => {
  const result = computeGoalHypothesisDiff(prevGoal, nextGoal);
  const normalizedNext = nextGoal.replace(/\r\n/g, '\n');
  if (result.addedCount === 0 && result.changedCount === 0) {
    goalEl.textContent = normalizedNext;
    return result;
  }

  const fragment = document.createDocumentFragment();
  result.lines.forEach((line, index) => {
    if (line.diff === 'unchanged') {
      fragment.append(document.createTextNode(line.text));
    } else {
      const span = document.createElement('span');
      span.className = DIFF_LINE_CLASS[line.diff];
      span.dataset.goalDiff = line.diff;
      span.title = line.diff === 'added' ? labels.added : labels.changed;
      span.textContent = line.text;
      fragment.append(span);
    }
    if (index < result.lines.length - 1) {
      fragment.append(document.createTextNode('\n'));
    }
  });

  goalEl.replaceChildren(fragment);
  return result;
};
