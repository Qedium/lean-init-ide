#!/usr/bin/env node
/**
 * 12 层证明爬塔（Proof Tower）真 Lean 4.36.0 编译门禁：
 * 逐层验证 starter（允许 sorry）与通关参考代码（零报错、零 sorry、零警告与 `#print axioms` 公理白名单），
 * 共 12 层 × 2 个定理片段 = 24 项内核检查，并可输出机读 JSON 报告。
 *
 * 用法：
 *   node scripts/verify-tower-lean.mjs
 *   node scripts/verify-tower-lean.mjs --json=/tmp/tower-report.json
 */
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { buildSync } from 'esbuild';
import {
  appendPrintAxioms,
  evaluateLevelCompilationResult,
  resolveLeanBinary,
} from './verify-nng-lean.mjs';

const execFileAsync = promisify(execFile);

/** 每层通关所需的最小出牌序列，与爬塔规则和单元测试保持一致。 */
export const TOWER_WINNING_RUNS = Object.freeze({
  f1: ['rfl'],
  f2: ['rw_hx', 'rw_hy'],
  f3: ['rw_rev_h1', 'rw_h2'],
  f4: ['intro_hp', 'apply_hqr', 'apply_hpq', 'exact_hp'],
  f5: ['constructor', 'exact_hq', 'exact_hp'],
  f6: ['unfold_withdraw', 'omega'],
  f7: ['use_witness', 'constructor', 'rfl', 'decide'],
  f8: ['induction_nat', 'rfl', 'unfold_triple', 'rw_ih', 'rw_mul_succ'],
  f9: ['induction_list', 'simp_merge', 'simp_cons', 'rw_ih', 'omega'],
  f10: ['by_cases_prop', 'or_left', 'or_right'],
  f11: ['rw_add_mul', 'rw_mul_add', 'grind'],
  f12: ['use_boss_witness', 'constructor', 'rfl', 'omega'],
});

/** 判定单个爬塔片段（starter 或 solution）的真实 Lean 编译输出是否合规。 */
export const evaluateTowerCompilationResult = (floorId, kind, result) =>
  evaluateLevelCompilationResult(floorId, kind, result);

/** 把 12 层爬塔元数据展开为待编译的 starter / solution 源码清单。 */
export const buildTowerFloorCases = (floors, buildTowerLeanCode) => {
  if (!Array.isArray(floors) || floors.length === 0) {
    throw new Error('证明爬塔缺少关卡数据');
  }
  return floors.map((floor) => {
    const runs = TOWER_WINNING_RUNS[floor.id];
    if (!runs) throw new Error(`未知的证明爬塔关卡：${floor.id}`);
    const expectedTheorem = `theorem tower_f${floor.level}`;
    if (!floor.starterCode.includes(expectedTheorem)) {
      throw new Error(`${floor.id} starter 缺少 ${expectedTheorem}`);
    }
    const solution = buildTowerLeanCode(floor, runs, 'en', true);
    if (!solution.includes(expectedTheorem)) {
      throw new Error(`${floor.id} solution 缺少 ${expectedTheorem}`);
    }
    return {
      id: floor.id,
      title: expectedTheorem,
      starter: floor.starterCode,
      solution,
    };
  });
};

const compileLeanFile = async (leanBin, filePath) => {
  try {
    const { stdout, stderr } = await execFileAsync(leanBin, [filePath], {
      encoding: 'utf8',
      timeout: 20_000,
    });
    return { exitCode: 0, stdout, stderr };
  } catch (err) {
    return {
      exitCode: typeof err?.code === 'number' ? err.code : 1,
      stdout: String(err?.stdout ?? ''),
      stderr: String(err?.stderr ?? (err?.killed ? 'TIMEOUT' : (err?.message ?? ''))),
    };
  }
};

const parseArgs = (argv) => {
  const options = { jsonPath: '', jsonStdout: false };
  for (const arg of argv) {
    if (arg === '--json') options.jsonStdout = true;
    else if (arg.startsWith('--json=')) options.jsonPath = arg.slice('--json='.length);
  }
  return options;
};

const main = async () => {
  const options = parseArgs(process.argv.slice(2));
  const leanBin = resolveLeanBinary();
  const repoRoot = resolve(process.cwd());
  const bundled = buildSync({
    stdin: {
      contents:
        "export { TOWER_FLOORS } from './src/challenges/proof-tower-floors.ts'; export { buildTowerLeanCode } from './src/challenges/proof-tower.ts'; export { extractVerificationTargets } from './src/lean/verification-oracle.ts';",
      resolveDir: repoRoot,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  }).outputFiles[0].text;

  const tempDir = mkdtempSync(join(tmpdir(), 'verify-tower-lean-'));
  const report = {
    lean: leanBin,
    totals: { floors: 0, theorems: 0, starterPassed: 0, solutionPassed: 0 },
    failures: [],
  };

  try {
    const bundlePath = join(tempDir, 'tower-bundle.mjs');
    writeFileSync(bundlePath, bundled);
    const { TOWER_FLOORS, buildTowerLeanCode, extractVerificationTargets } = await import(
      pathToFileURL(bundlePath).href
    );
    const cases = buildTowerFloorCases(TOWER_FLOORS, buildTowerLeanCode);
    report.totals.floors = cases.length;
    report.totals.theorems = cases.length * 2;

    const concurrency = Math.max(
      1,
      Math.min(16, Number(process.env.LEAN_VERIFY_CONCURRENCY ?? 8) || 8),
    );
    let cursor = 0;
    const worker = async () => {
      while (cursor < cases.length) {
        const item = cases[cursor];
        cursor += 1;

        for (const kind of ['starter', 'solution']) {
          const source = kind === 'starter' ? item.starter : item.solution;
          const expectedTargets =
            kind === 'solution'
              ? extractVerificationTargets(source).map((target) => target.qualifiedName)
              : undefined;
          const sourceToCompile =
            kind === 'solution' ? appendPrintAxioms(source, expectedTargets) : source;
          const file = join(tempDir, `tower_${item.id}_${kind}.lean`);
          writeFileSync(file, `${sourceToCompile}\n`);
          const run = await compileLeanFile(leanBin, file);
          const verdict = evaluateTowerCompilationResult(item.id, kind, {
            ...run,
            source,
            expectedTargets,
          });
          if (!verdict.ok) {
            report.failures.push(verdict.reason);
            continue;
          }
          if (kind === 'solution') {
            const warningLine = `${run.stdout}\n${run.stderr}`
              .split(/\r?\n/)
              .find((line) => /^\s*warning:/i.test(line));
            if (warningLine) {
              report.failures.push(`${item.id} [solution]: Lean 警告 (${warningLine.trim()})`);
              continue;
            }
            report.totals.solutionPassed += 1;
          } else {
            report.totals.starterPassed += 1;
          }
        }
      }
    };

    await Promise.all(Array.from({ length: concurrency }, worker));

    const { floors, theorems, starterPassed, solutionPassed } = report.totals;
    console.log(`Lean 编译器：${leanBin}`);
    console.log(
      `证明爬塔真 Lean 编译校验（${floors} 层 / ${theorems} 个定理片段）：` +
        `starter 通过 ${starterPassed}/${floors}，solution 通过 ${solutionPassed}/${floors}（含 #print axioms 公理白名单）`,
    );
    if (report.failures.length > 0) {
      console.error(`发现 ${report.failures.length} 处爬塔校验失败（前 30 条）：`);
      for (const line of report.failures.slice(0, 30)) console.error(`  - ${line}`);
    }
    if (options.jsonPath) {
      writeFileSync(resolve(options.jsonPath), `${JSON.stringify(report, null, 2)}\n`);
      console.log(`JSON 报告已写入：${resolve(options.jsonPath)}`);
    }
    if (options.jsonStdout) console.log(JSON.stringify(report, null, 2));
    if (report.failures.length > 0) process.exitCode = 1;
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
