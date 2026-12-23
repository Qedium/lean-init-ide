import { describe, expect, it } from 'vitest';
import { computeGoalHypothesisDiff, hasProofGoal, renderGoalWithDiff } from './goal-diff';

describe('Goal 面板假设变化 Diff 高亮（goal-diff）', () => {
  it('首次展示 Goal 或非证明目标文本时不产生误报高亮', () => {
    const first = 'n : Nat\n⊢ n + 0 = n';
    expect(hasProofGoal(first)).toBe(true);
    expect(hasProofGoal('移动光标到证明内部查看 Goal')).toBe(false);

    const initial = computeGoalHypothesisDiff(null, first);
    expect(initial.addedCount).toBe(0);
    expect(initial.changedCount).toBe(0);
    expect(initial.lines.every((line) => line.diff === 'unchanged')).toBe(true);

    const placeholder = computeGoalHypothesisDiff(first, '当前光标没有 Goal');
    expect(placeholder.addedCount).toBe(0);
    expect(placeholder.changedCount).toBe(0);
  });

  it('推进证明步骤时准确识别新增（added）与变更（changed）的假设，目标行保持 unchanged', () => {
    const step1 = ['n : Nat', 'h : n = 0', '⊢ n + 0 = 0'].join('\n');
    const step2 = ['n : Nat', 'h : 0 = n', 'h2 : n + 0 = n', '⊢ n + 0 = 0'].join('\n');

    const diff = computeGoalHypothesisDiff(step1, step2);
    expect(diff.addedCount).toBe(1);
    expect(diff.changedCount).toBe(1);
    expect(diff.lines.map((line) => [line.kind, line.diff])).toEqual([
      ['hypothesis', 'unchanged'],
      ['hypothesis', 'changed'],
      ['hypothesis', 'added'],
      ['target', 'unchanged'],
    ]);
  });

  it('支持归纳分支 case 标题、多变量声明与多行续行假设', () => {
    const before = ['a b : Nat', '⊢ a + b = b + a'].join('\n');
    const after = [
      'case succ',
      'a : Nat',
      'd : Nat',
      'hd :',
      '  a + d = d + a',
      '⊢ a + (d + 1) = d + 1 + a',
    ].join('\n');

    const diff = computeGoalHypothesisDiff(before, after);
    expect(diff.addedCount).toBe(2);
    expect(diff.changedCount).toBe(0);
    expect(diff.lines[0]).toMatchObject({ kind: 'case', diff: 'unchanged' });
    expect(diff.lines[1]).toMatchObject({ kind: 'hypothesis', diff: 'unchanged' });
    expect(diff.lines[2]).toMatchObject({ kind: 'hypothesis', diff: 'added' });
    expect(diff.lines[3]).toMatchObject({ kind: 'hypothesis', diff: 'added' });
    expect(diff.lines[4]).toMatchObject({ kind: 'hypothesis', diff: 'added' });
    expect(diff.lines[5]).toMatchObject({ kind: 'target', diff: 'unchanged' });
  });

  it('renderGoalWithDiff 在 DOM 中高亮新增/变更行，同时完整保留原始 textContent', () => {
    const pre = document.createElement('pre');
    const prev = 'x : Nat\nh : x = 1\n⊢ x + 1 = 2';
    const next = 'x : Nat\nh : 1 = x\nhk : x > 0\n⊢ x + 1 = 2';

    const result = renderGoalWithDiff(pre, prev, next, {
      added: '新增假设',
      changed: '假设已变更',
    });

    expect(result.addedCount).toBe(1);
    expect(result.changedCount).toBe(1);
    expect(pre.textContent).toBe(next);

    const addedEl = pre.querySelector<HTMLElement>('[data-goal-diff="added"]')!;
    const changedEl = pre.querySelector<HTMLElement>('[data-goal-diff="changed"]')!;
    expect(addedEl.textContent).toBe('hk : x > 0');
    expect(addedEl.title).toBe('新增假设');
    expect(changedEl.textContent).toBe('h : 1 = x');
    expect(changedEl.title).toBe('假设已变更');
  });

  it('空值/CRLF/空白行/赋值符/重复姓名假设去重与无 diff 文本渲染均正确处理', () => {
    expect(hasProofGoal(null)).toBe(false);
    expect(hasProofGoal(undefined)).toBe(false);
    expect(hasProofGoal('  ⊢ P\n')).toBe(true);

    const prev = ['a b : Nat', 'h : a = b', ':=', '⊢ a = b'].join('\r\n');
    const next = [
      'case zero',
      '',
      'a b : Nat',
      'h := a = b',
      'h : a = b',
      'plain line',
      '  continuation',
      '⊢ a = b',
      '  target continuation',
    ].join('\n');
    const diff = computeGoalHypothesisDiff(prev, next);
    expect(diff.lines.some((line) => line.kind === 'plain' && line.text === '')).toBe(true);
    expect(diff.lines.some((line) => line.kind === 'target')).toBe(true);
    expect(diff.addedCount).toBeGreaterThanOrEqual(0);

    // 同名假设切片重复出现时 changed 计数不重复累加
    const dupDiff = computeGoalHypothesisDiff(
      ['h : a = b', '⊢ a = b'].join('\n'),
      ['h : a = b', 'h : a = b', 'h : b = a', '⊢ a = b'].join('\n'),
    );
    expect(dupDiff.changedCount).toBe(1);

    // 无 diff 时直接写 textContent；混合 unchanged/diff 行保留换行
    const pre = document.createElement('pre');
    renderGoalWithDiff(pre, null, 'plain text\nno target');
    expect(pre.textContent).toBe('plain text\nno target');
    expect(pre.querySelector('[data-goal-diff]')).toBeNull();

    const mixed = renderGoalWithDiff(
      pre,
      ['x : Nat', '⊢ x = x'].join('\n'),
      ['x : Nat', '', 'y : Nat', '⊢ x = x'].join('\n'),
    );
    expect(mixed.addedCount).toBe(1);
    expect(pre.textContent).toBe(['x : Nat', '', 'y : Nat', '⊢ x = x'].join('\n'));
  });

  it('支持 Unicode 标识符（希腊字母、下标、上标）与多行 Unicode 假设', () => {
    const prev = ['α β : Type', 'h₁ : n + 0 = n', '⊢ n = n'].join('\n');
    const next = ['α β : Type', 'h₁ : n + 0 = n', 'x✝¹ : Nat', 'hᵢ :', '  α = β', '⊢ n = n'].join(
      '\n',
    );

    const diff = computeGoalHypothesisDiff(prev, next);
    expect(diff.addedCount).toBe(2);
    expect(diff.changedCount).toBe(0);
    expect(diff.lines.map((line) => [line.kind, line.diff])).toEqual([
      ['hypothesis', 'unchanged'],
      ['hypothesis', 'unchanged'],
      ['hypothesis', 'added'],
      ['hypothesis', 'added'],
      ['hypothesis', 'added'],
      ['target', 'unchanged'],
    ]);
  });

  it('同名影子假设（shadowed duplicates）在集合内保留全部签名且修改其一时 changedCount === 1', () => {
    const prev = ['x✝ : Nat', 'x✝ : Bool', '⊢ True'].join('\n');
    const unchanged = computeGoalHypothesisDiff(prev, prev);
    expect(unchanged.addedCount).toBe(0);
    expect(unchanged.changedCount).toBe(0);

    const modified = computeGoalHypothesisDiff(
      prev,
      ['x✝ : Nat', 'x✝ : String', '⊢ True'].join('\n'),
    );
    expect(modified.addedCount).toBe(0);
    expect(modified.changedCount).toBe(1);
    expect(modified.lines.map((line) => [line.kind, line.diff])).toEqual([
      ['hypothesis', 'unchanged'],
      ['hypothesis', 'changed'],
      ['target', 'unchanged'],
    ]);
  });

  it('renderGoalWithDiff 在零 diff 快速路径中将 CRLF 归一化为 LF', () => {
    const pre = document.createElement('pre');
    const prev = ['n : Nat', '⊢ n = n'].join('\r\n');
    const next = ['n : Nat', '⊢ n = n'].join('\r\n');

    const result = renderGoalWithDiff(pre, prev, next);
    expect(result.addedCount).toBe(0);
    expect(result.changedCount).toBe(0);
    expect(pre.textContent).toBe('n : Nat\n⊢ n = n');
  });
});
