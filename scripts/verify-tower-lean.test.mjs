// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  TOWER_WINNING_RUNS,
  buildTowerFloorCases,
  evaluateTowerCompilationResult,
} from './verify-tower-lean.mjs';

describe('证明爬塔真 Lean 编译结果判定（verify-tower-lean）', () => {
  it('starter 必须含 sorry 且退出码为 0，solution 必须零报错零警告', () => {
    expect(
      evaluateTowerCompilationResult('f1', 'starter', {
        exitCode: 0,
        source: 'theorem tower_f1 : 2 + 2 = 4 := by\n  sorry\n',
      }),
    ).toEqual({ ok: true });

    expect(
      evaluateTowerCompilationResult('f1', 'starter', {
        exitCode: 0,
        source: 'theorem tower_f1 : 2 + 2 = 4 := by\n  rfl\n',
      }).ok,
    ).toBe(false);

    expect(
      evaluateTowerCompilationResult('f1', 'solution', {
        exitCode: 0,
        source: 'theorem tower_f1 : 2 + 2 = 4 := by\n  rfl\n',
      }),
    ).toEqual({ ok: true });

    const warning = evaluateTowerCompilationResult('f1', 'solution', {
      exitCode: 0,
      stderr: "warning: declaration uses 'sorry'",
      source: 'theorem tower_f1 : 2 + 2 = 4 := by\n  rfl\n',
    });
    expect(warning.ok).toBe(false);
    expect(warning.reason).toContain('sorry');

    const fileWarning = evaluateTowerCompilationResult('f1', 'solution', {
      exitCode: 0,
      stderr: "tower_f1.lean:1:0: warning: unused variable 'x'",
      source: 'theorem tower_f1 : 2 + 2 = 4 := by\n  rfl\n',
    });
    expect(fileWarning.ok).toBe(false);
    expect(fileWarning.reason).toContain("tower_f1.lean:1:0: warning: unused variable 'x'");
  });

  it('启用 expectedTargets 时校验 #print axioms 公理白名单并拒收 sorryAx/自定义公理', () => {
    expect(
      evaluateTowerCompilationResult('f1', 'solution', {
        exitCode: 0,
        stdout: "'tower_f1' depends on axioms: [propext, Classical.choice, Quot.sound]\n",
        source: 'theorem tower_f1 : 2 + 2 = 4 := by\n  rfl\n',
        expectedTargets: ['tower_f1'],
      }),
    ).toEqual({ ok: true });

    const cheat = evaluateTowerCompilationResult('f1', 'solution', {
      exitCode: 0,
      stdout: "'tower_f1' depends on axioms: [sorryAx]\n",
      source: 'theorem tower_f1 : 2 + 2 = 4 := by\n  rfl\n',
      expectedTargets: ['tower_f1'],
    });
    expect(cheat.ok).toBe(false);
    expect(cheat.reason).toContain('sorryAx');
  });

  it('12 层爬塔覆盖完整通关序列并生成 24 个 starter/solution 定理片段', () => {
    const floors = Object.keys(TOWER_WINNING_RUNS).map((id, index) => ({
      id,
      level: index + 1,
      starterCode: `theorem tower_f${index + 1} : True := by\n  sorry\n`,
    }));
    const cases = buildTowerFloorCases(
      floors,
      (floor, runs, _locale, cleared) =>
        `${floor.starterCode.replace('sorry', runs.join('; '))}\n-- cleared=${cleared}`,
    );

    expect(cases).toHaveLength(12);
    expect(cases.length * 2).toBe(24);
    for (const item of cases) {
      expect(item.starter).toContain(item.title);
      expect(item.solution).toContain(item.title);
      expect(item.solution).not.toContain('sorry');
    }
  });

  it('关卡编号未知或缺少定理声明时显式抛错', () => {
    expect(() =>
      buildTowerFloorCases(
        [{ id: 'f99', level: 99, starterCode: 'theorem tower_f99 : True := by sorry' }],
        (floor) => floor.starterCode,
      ),
    ).toThrow(/f99/);
    expect(() =>
      buildTowerFloorCases(
        [{ id: 'f1', level: 1, starterCode: 'example : True := by sorry' }],
        (floor) => floor.starterCode,
      ),
    ).toThrow(/tower_f1/);
    expect(() => buildTowerFloorCases([], () => '')).toThrow(/缺少关卡数据/);
  });
});
