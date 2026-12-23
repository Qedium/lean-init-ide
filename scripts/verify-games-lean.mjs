#!/usr/bin/env node
/**
 * 集合论游戏与逻辑游戏真 Lean 4.36.0 编译门禁：
 * 逐关拼接「基础前导 + 此前关卡 axiom 签名」，分别校验 starter（允许 sorry）与
 * solution（零报错、零 sorry、零警告与 `#print axioms` 公理白名单），并输出可机读 JSON 报告。
 *
 * 用法：
 *   node scripts/verify-games-lean.mjs
 *   node scripts/verify-games-lean.mjs --game=logic --world=logic-quantifiers
 *   node scripts/verify-games-lean.mjs --json=/tmp/games-report.json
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
  extractPreludeAxiomNames,
  resolveLeanBinary,
} from './verify-nng-lean.mjs';

const execFileAsync = promisify(execFile);

/** 判定单个扩展游戏关卡片段的真实 Lean 编译与公理审计结果。 */
export const evaluateGameCompilationResult = (slug, kind, result) => {
  const verdict = evaluateLevelCompilationResult(slug, kind, result);
  if (!verdict.ok || kind !== 'solution') return verdict;
  const warningLine = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
    .split(/\r?\n/)
    .find((line) => /^\s*warning:/i.test(line));
  if (warningLine) {
    return { ok: false, reason: `${slug} [solution]: Lean 警告 (${warningLine.trim()})` };
  }
  return { ok: true };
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
  const options = { game: '', world: '', jsonPath: '', jsonStdout: false };
  for (const arg of argv) {
    if (arg === '--json') options.jsonStdout = true;
    else if (arg.startsWith('--json=')) options.jsonPath = arg.slice('--json='.length);
    else if (arg.startsWith('--game=')) options.game = arg.slice('--game='.length);
    else if (arg.startsWith('--world=')) options.world = arg.slice('--world='.length);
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
        "export * from './src/games/games-set-theory.ts'; export * from './src/games/games-logic.ts'; export { extractVerificationTargets } from './src/lean/verification-oracle.ts';",
      resolveDir: repoRoot,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  }).outputFiles[0].text;

  const tempDir = mkdtempSync(join(tmpdir(), 'verify-games-lean-'));
  const report = {
    lean: leanBin,
    totals: { worlds: 0, levels: 0, starterPassed: 0, solutionPassed: 0 },
    failures: [],
  };

  try {
    const bundlePath = join(tempDir, 'games-bundle.mjs');
    writeFileSync(bundlePath, bundled);
    const {
      SET_THEORY_LEVELS,
      LOGIC_LEVELS,
      buildSetTheoryLevelPrelude,
      buildLogicLevelPrelude,
      extractVerificationTargets,
    } = await import(pathToFileURL(bundlePath).href);

    const games = [
      {
        id: 'set-theory',
        levels: SET_THEORY_LEVELS,
        buildPrelude: buildSetTheoryLevelPrelude,
      },
      { id: 'logic', levels: LOGIC_LEVELS, buildPrelude: buildLogicLevelPrelude },
    ].filter((game) => !options.game || game.id === options.game);

    const tasks = [];
    for (const game of games) {
      for (const level of game.levels) {
        if (options.world && level.world !== options.world) continue;
        tasks.push({ game, level });
      }
    }
    if (tasks.length === 0) {
      throw new Error(`没有匹配的关卡：game=${options.game || '*'} world=${options.world || '*'}`);
    }

    report.totals.worlds = new Set(tasks.map(({ level }) => level.world)).size;
    report.totals.levels = tasks.length;

    const concurrency = Math.max(
      1,
      Math.min(16, Number(process.env.LEAN_VERIFY_CONCURRENCY ?? 8) || 8),
    );
    let cursor = 0;
    const worker = async () => {
      while (cursor < tasks.length) {
        const { game, level } = tasks[cursor];
        cursor += 1;
        const prelude = game.buildPrelude(level.slug);
        const preludeAxioms = extractPreludeAxiomNames(prelude);

        const compileLocalized = async (kind, localized) => {
          const failures = [];
          for (const lang of ['zh', 'en']) {
            const source = localized[lang];
            const expectedTargets =
              kind === 'solution'
                ? extractVerificationTargets(source).map((target) => target.qualifiedName)
                : undefined;
            const sourceToCompile =
              kind === 'solution' ? appendPrintAxioms(source, expectedTargets) : source;
            const file = join(tempDir, `${game.id}_${level.slug}_${kind}_${lang}.lean`);
            writeFileSync(file, `${prelude}\n${sourceToCompile}\n`);
            const run = await compileLeanFile(leanBin, file);
            const verdict = evaluateGameCompilationResult(level.slug, kind, {
              ...run,
              source,
              expectedTargets,
              allowedExtraAxioms: kind === 'solution' ? preludeAxioms : undefined,
            });
            if (!verdict.ok) {
              failures.push(`${verdict.reason} · ${lang}`);
            }
          }
          return failures;
        };

        const starterFailures = await compileLocalized('starter', level.starter);
        if (starterFailures.length === 0) report.totals.starterPassed += 1;
        else report.failures.push(...starterFailures);

        const solutionFailures = await compileLocalized('solution', level.solution);
        if (solutionFailures.length === 0) report.totals.solutionPassed += 1;
        else report.failures.push(...solutionFailures);
      }
    };

    await Promise.all(Array.from({ length: concurrency }, worker));

    const { worlds, levels, starterPassed, solutionPassed } = report.totals;
    console.log(`Lean 编译器：${leanBin}`);
    console.log(
      `游戏真 Lean 编译校验（${worlds} 世界 / ${levels} 关）：` +
        `starter 通过 ${starterPassed}/${levels}，solution 通过 ${solutionPassed}/${levels}（含 #print axioms 公理白名单）`,
    );
    if (report.failures.length > 0) {
      console.error(`发现 ${report.failures.length} 处关卡校验失败（前 30 条）：`);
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
