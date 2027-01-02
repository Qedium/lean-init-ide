// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  MAX_OLEAN_BYTES,
  TEACH_TACTICS_MODULES,
  auditSourceText,
  findAxiomViolations,
  formatBytes,
  parsePrintAxioms,
} from './verify-teach-tactics-lean.ts';

describe('TeachTactics 真 Lean 门禁脚本（verify-teach-tactics-lean）', () => {
  it('静态审计放行纯 Init 源码并忽略注释中的禁用词', () => {
    expect(() =>
      auditSourceText(
        `/- 注释中提及 sorry、axiom、import Mathlib 不应误报 -/\n-- sorry\ntheorem ok : 1 = 1 := rfl\n`,
        'sample.lean',
      ),
    ).not.toThrow();
  });

  it('静态审计正确处理嵌套块注释与行注释，避免误报', () => {
    expect(() =>
      auditSourceText(
        `/- outer /- inner -/ sorry axiom native_decide -/\n-- sorry\ntheorem ok : 1 = 1 := rfl\n`,
        'nested-comments.lean',
      ),
    ).not.toThrow();
    expect(() =>
      auditSourceText(
        `-- /- unclosed block start in line comment\ntheorem bad : True := by sorry\n`,
        'line-comment-block-start.lean',
      ),
    ).toThrow(/sorry/);
  });

  it('静态审计正确处理字符串与原始字符串中的注释定界符与禁用词', () => {
    // 字符串内的 /- 与 -/ 不得跨段吞掉中间的 sorry（防 fail-open）
    expect(() =>
      auditSourceText(
        `def a := "/-"\ntheorem bad : True := by sorry\ndef b := "-/"\n`,
        'string-comment-delim.lean',
      ),
    ).toThrow(/sorry/);
    // 字符串字面量本身包含禁用词不应误报
    expect(() =>
      auditSourceText(
        `def note := "do not use sorry, admit, or native_decide"\ntheorem ok : 1 = 1 := rfl\n`,
        'string-keywords.lean',
      ),
    ).not.toThrow();
    // 原始字符串内的 /- 与 -/ 同样不得跨段吞掉 sorry，且内部禁用词不误报
    expect(() =>
      auditSourceText(
        `def a := r#"/-"#\ntheorem bad : True := by sorry\ndef b := r#"-/"#\n`,
        'raw-string-comment-delim.lean',
      ),
    ).toThrow(/sorry/);
    expect(() =>
      auditSourceText(
        `def note := r#"sorry axiom native_decide /- not a comment"#\ntheorem ok : 1 = 1 := rfl\n`,
        'raw-string-keywords.lean',
      ),
    ).not.toThrow();
  });

  it('静态审计拒绝 Mathlib/Std/Batteries 导入、sorry 与自定义 axiom', () => {
    expect(() => auditSourceText('import Mathlib.Data.Nat.Basic\n', 'a.lean')).toThrow(
      /external import/,
    );
    expect(() => auditSourceText('import Std.Data.HashMap\n', 'b.lean')).toThrow(/external import/);
    expect(() => auditSourceText('theorem bad : True := by sorry\n', 'c.lean')).toThrow(/sorry/);
    expect(() => auditSourceText('axiom magic : False\n', 'd.lean')).toThrow(/axiom/);
    expect(() => auditSourceText('theorem bad : 1 = 1 := by native_decide\n', 'e.lean')).toThrow(
      /native_decide/,
    );
  });

  it('正确解析 `#print axioms` 输出并拦截非标准公理', () => {
    const output = [
      "'Qedium.TeachTactics.union_comm' depends on axioms: [propext]",
      "'Qedium.TeachTactics.exists_prime_gt' depends on axioms: [propext, Classical.choice, Quot.sound]",
      "'Qedium.TeachTactics.subset_refl' does not depend on any axioms",
    ].join('\n');

    const parsed = parsePrintAxioms(output);
    expect(parsed).toHaveLength(3);
    expect(parsed[2]).toEqual({ name: 'Qedium.TeachTactics.subset_refl', axioms: [] });
    expect(findAxiomViolations(parsed)).toEqual([]);

    expect(
      findAxiomViolations([
        { name: 'bad.thm', axioms: ['propext', 'sorryAx'] },
        { name: 'ok.thm', axioms: ['Classical.choice'] },
      ]),
    ).toEqual(['bad.thm: [sorryAx]']);
  });

  it('模块清单完整且体积上限为 10 MiB', () => {
    expect(TEACH_TACTICS_MODULES.map((m) => m.olean)).toEqual([
      'TeachTactics/BasicSet.olean',
      'TeachTactics/BasicNumberTheory.olean',
      'TeachTactics/Tactics.olean',
      'TeachTactics.olean',
    ]);
    expect(MAX_OLEAN_BYTES).toBe(10 * 1024 * 1024);
    expect(formatBytes(2048)).toBe('2048 B (2.0 KiB / 0.002 MiB)');
  });
});
