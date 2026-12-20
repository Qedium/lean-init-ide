// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  MAX_OLEAN_BYTES,
  TEACH_TACTICS_MODULES,
  auditSourceText,
  findAxiomViolations,
  formatBytes,
  parsePrintAxioms,
} from './verify-teach-tactics-lean.mjs';

describe('TeachTactics 真 Lean 门禁脚本（verify-teach-tactics-lean）', () => {
  it('静态审计放行纯 Init 源码并忽略注释中的禁用词', () => {
    expect(() =>
      auditSourceText(
        `/- 注释中提及 sorry、axiom、import Mathlib 不应误报 -/\n-- sorry\ntheorem ok : 1 = 1 := rfl\n`,
        'sample.lean',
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
