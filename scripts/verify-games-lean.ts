#!/usr/bin/env node
/**
 * 集合论游戏与逻辑游戏真 Lean 4.36.0 编译门禁：
 * 逐关拼接「基础前导 + 此前关卡 axiom 签名」，分别校验 starter（允许 sorry）与
 * solution（零报错、零 sorry、零警告与 `#print axioms` 公理白名单），并输出可机读 JSON 报告。
 *
 * 用法：
 *   node scripts/verify-games-lean.ts
 *   node scripts/verify-games-lean.ts --game=logic --world=logic-quantifiers
 *   node scripts/verify-games-lean.ts --json=/tmp/games-report.json
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  compileLeanFile,
  findLeanWarningLine,
  loadTsModule,
  parseLeanVerifierArgs,
  resolveLeanBinary,
  runConcurrentTasks,
} from './lib/lean-verify-runner.ts';
import {
  appendPrintAxioms,
  evaluateLevelCompilationResult,
  extractPreludeAxiomNames,
} from './verify-nng-lean.ts';
import type {
  CompilationVerdict,
  LevelCompilationInput,
  LevelCompilationKind,
} from './verify-nng-lean.ts';

interface GameLevelLike {
  slug: string;
  world: string;
  starter: Record<string, string>;
  solution: Record<string, string>;
}

interface VerificationTargetLike {
  qualifiedName: string;
}

interface GamesBundle {
  SET_THEORY_LEVELS: GameLevelLike[];
  LOGIC_LEVELS: GameLevelLike[];
  buildSetTheoryLevelPrelude: (slug: string) => string;
  buildLogicLevelPrelude: (slug: string) => string;
  extractVerificationTargets: (source: string) => VerificationTargetLike[];
}

interface GameEntry {
  id: string;
  levels: GameLevelLike[];
  buildPrelude: (slug: string) => string;
}

/** 判定单个扩展游戏关卡片段的真实 Lean 编译与公理审计结果。 */
export const evaluateGameCompilationResult = (
  slug: string,
  kind: LevelCompilationKind,
  result: LevelCompilationInput,
): CompilationVerdict => {
  const verdict = evaluateLevelCompilationResult(slug, kind, result);
  if (!verdict.ok || kind !== 'solution') return verdict;
  const warningLine = findLeanWarningLine(`${result.stdout ?? ''}\n${result.stderr ?? ''}`);
  if (warningLine) {
    return { ok: false, reason: `${slug} [solution]: Lean 警告 (${warningLine.trim()})` };
  }
  return { ok: true };
};

const main = async (): Promise<void> => {
  const options = parseLeanVerifierArgs(process.argv.slice(2), {
    defaults: { game: '', world: '' },
    valueFlags: ['game', 'world'],
  });
  const gameFilter = typeof options.game === 'string' ? options.game : '';
  const worldFilter = typeof options.world === 'string' ? options.world : '';
  const leanBin = resolveLeanBinary();
  const repoRoot = resolve(process.cwd());
  const tempDir = mkdtempSync(join(tmpdir(), 'verify-games-lean-'));
  const report = {
    lean: leanBin,
    totals: { worlds: 0, levels: 0, starterPassed: 0, solutionPassed: 0 },
    failures: [] as string[],
  };

  try {
    const {
      SET_THEORY_LEVELS,
      LOGIC_LEVELS,
      buildSetTheoryLevelPrelude,
      buildLogicLevelPrelude,
      extractVerificationTargets,
    } = await loadTsModule<GamesBundle>(
      tempDir,
      "export * from './src/games/games-set-theory.ts'; export * from './src/games/games-logic.ts'; export { extractVerificationTargets } from './src/lean/verification-oracle.ts';",
      { resolveDir: repoRoot, fileName: 'games-bundle.mjs' },
    );

    const games: GameEntry[] = [
      {
        id: 'set-theory',
        levels: SET_THEORY_LEVELS,
        buildPrelude: buildSetTheoryLevelPrelude,
      },
      { id: 'logic', levels: LOGIC_LEVELS, buildPrelude: buildLogicLevelPrelude },
    ].filter((game) => !gameFilter || game.id === gameFilter);

    const tasks: Array<{ game: GameEntry; level: GameLevelLike }> = [];
    for (const game of games) {
      for (const level of game.levels) {
        if (worldFilter && level.world !== worldFilter) continue;
        tasks.push({ game, level });
      }
    }
    if (tasks.length === 0) {
      throw new Error(`没有匹配的关卡：game=${gameFilter || '*'} world=${worldFilter || '*'}`);
    }

    report.totals.worlds = new Set(tasks.map(({ level }) => level.world)).size;
    report.totals.levels = tasks.length;

    await runConcurrentTasks(tasks, async ({ game, level }) => {
      const prelude = game.buildPrelude(level.slug);
      const preludeAxioms = extractPreludeAxiomNames(prelude);

      const compileLocalized = async (
        kind: LevelCompilationKind,
        localized: Record<string, string>,
      ): Promise<string[]> => {
        const failures: string[] = [];
        for (const lang of ['zh', 'en']) {
          const source = localized[lang] ?? '';
          const expectedTargets =
            kind === 'solution'
              ? extractVerificationTargets(source).map((target) => target.qualifiedName)
              : undefined;
          const sourceToCompile =
            kind === 'solution' ? appendPrintAxioms(source, expectedTargets) : source;
          const file = join(tempDir, `${game.id}_${level.slug}_${kind}_${lang}.lean`);
          writeFileSync(file, `${prelude}\n${sourceToCompile}\n`);
          const run = await compileLeanFile(leanBin, file, { timeoutMs: 20_000 });
          const verdict = evaluateGameCompilationResult(level.slug, kind, {
            ...run,
            source,
            ...(expectedTargets !== undefined ? { expectedTargets } : {}),
            ...(kind === 'solution' ? { allowedExtraAxioms: preludeAxioms } : {}),
          });
          if (!verdict.ok) {
            failures.push(`${verdict.reason ?? 'unknown'} · ${lang}`);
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
    });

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
