#!/usr/bin/env node
/**
 * 11 道趣味挑战（Challenges）真 Lean 4.36.0 编译门禁：
 * 逐题校验 classic / verdict / bugfix / bounty 四种模式的 starter、solution、
 * verdictBranches（真/假立场分支）与 set-code 出招卡在 zh / en 双语下的真实编译结果。
 *
 * 用法：
 *   node scripts/verify-challenges-lean.ts
 *   node scripts/verify-challenges-lean.ts --json=/tmp/challenges-report.json
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  compileLeanFile,
  extractFirstLeanError,
  findLeanWarningLine,
  loadTsModule,
  parseLeanVerifierArgs,
  resolveLeanBinary,
  runConcurrentTasks,
} from './lib/lean-verify-runner.ts';
import { appendPrintAxioms, evaluateLevelCompilationResult } from './verify-nng-lean.ts';
import type { CompilationVerdict, LevelCompilationInput } from './verify-nng-lean.ts';

export type ChallengeCompilationKind = 'starter' | 'solution' | 'verdict-branch' | 'tactic';

export interface ChallengeTacticLike {
  action?: string;
  insert: Record<string, string>;
}

export interface ChallengeVerdictBranchesLike {
  trueStarter: Record<string, string>;
  falseStarter: Record<string, string>;
}

export interface ChallengeLike {
  slug: string;
  mode: string;
  starter: Record<string, string>;
  solution: Record<string, string>;
  verdictBranches?: ChallengeVerdictBranchesLike;
  tactics?: readonly ChallengeTacticLike[];
}

export interface ChallengeCase {
  id: string;
  slug: string;
  mode: string;
  locale: string;
  kind: ChallengeCompilationKind;
  source: string;
}

interface VerificationTargetLike {
  qualifiedName: string;
}

interface ChallengesBundle {
  CHALLENGES: ChallengeLike[];
  extractVerificationTargets: (source: string) => VerificationTargetLike[];
}

/** 判假分支里故意预填“尚未翻车的示例数值”，`decide` 报错代表模板未剧透答案。 */
const INTENTIONAL_DECIDE_PLACEHOLDERS: ReadonlySet<string> = new Set([
  'zh:nat-sub-trap:verdict-false',
  'en:nat-sub-trap:verdict-false',
  'zh:even-sum-split:verdict-false',
  'en:even-sum-split:verdict-false',
]);

/** 判定单个挑战片段的真实 Lean 编译输出是否合规。 */
export const evaluateChallengeCompilationResult = (
  id: string,
  kind: ChallengeCompilationKind,
  {
    exitCode,
    stdout = '',
    stderr = '',
    source = '',
    expectedTargets,
    allowedExtraAxioms,
  }: LevelCompilationInput,
): CompilationVerdict => {
  if (kind === 'solution') {
    const combined = `${stdout}\n${stderr}`;
    const warningLine = findLeanWarningLine(combined);
    const base = evaluateLevelCompilationResult(id, 'solution', {
      exitCode,
      stdout,
      stderr,
      source,
      ...(expectedTargets !== undefined ? { expectedTargets } : {}),
      ...(allowedExtraAxioms !== undefined ? { allowedExtraAxioms } : {}),
    });
    if (!base.ok) return base;
    if (warningLine) {
      return { ok: false, reason: `${id} [solution]: Lean 警告 (${warningLine.trim()})` };
    }
    return { ok: true };
  }

  const combined = `${stdout}\n${stderr}`.trim();
  const firstError = extractFirstLeanError(combined);

  if (
    kind === 'verdict-branch' &&
    INTENTIONAL_DECIDE_PLACEHOLDERS.has(id) &&
    exitCode !== 0 &&
    /Tactic `decide` proved that the proposition/i.test(combined)
  ) {
    return { ok: true };
  }

  if (exitCode !== 0) {
    return { ok: false, reason: `${id} [${kind}]: Lean 编译失败 (${firstError})` };
  }
  if (/^[^\n]*\berror:/m.test(combined)) {
    return { ok: false, reason: `${id} [${kind}]: 存在错误诊断 (${firstError})` };
  }
  return { ok: true };
};

/** 把 11 道挑战展开为待编译的 Lean 源码清单（覆盖 zh / en）。 */
export const buildChallengeCases = (
  challenges: readonly ChallengeLike[],
  locales: readonly string[] = ['zh', 'en'],
): ChallengeCase[] => {
  if (!Array.isArray(challenges) || challenges.length === 0) {
    throw new Error('趣味挑战缺少关卡数据');
  }
  const cases: ChallengeCase[] = [];
  for (const challenge of challenges) {
    for (const locale of locales) {
      cases.push({
        id: `${locale}:${challenge.slug}:starter`,
        slug: challenge.slug,
        mode: challenge.mode,
        locale,
        kind: 'starter',
        source: challenge.starter[locale] ?? '',
      });
      cases.push({
        id: `${locale}:${challenge.slug}:solution`,
        slug: challenge.slug,
        mode: challenge.mode,
        locale,
        kind: 'solution',
        source: challenge.solution[locale] ?? '',
      });
      if (challenge.verdictBranches) {
        cases.push({
          id: `${locale}:${challenge.slug}:verdict-true`,
          slug: challenge.slug,
          mode: challenge.mode,
          locale,
          kind: 'verdict-branch',
          source: challenge.verdictBranches.trueStarter[locale] ?? '',
        });
        cases.push({
          id: `${locale}:${challenge.slug}:verdict-false`,
          slug: challenge.slug,
          mode: challenge.mode,
          locale,
          kind: 'verdict-branch',
          source: challenge.verdictBranches.falseStarter[locale] ?? '',
        });
      }
      (challenge.tactics ?? []).forEach((tactic: ChallengeTacticLike, index: number) => {
        if ((tactic.action ?? 'set-code') === 'set-code') {
          cases.push({
            id: `${locale}:${challenge.slug}:tactic-${index + 1}`,
            slug: challenge.slug,
            mode: challenge.mode,
            locale,
            kind: 'tactic',
            source: tactic.insert[locale] ?? '',
          });
        }
      });
    }
  }
  return cases;
};

const main = async (): Promise<void> => {
  const options = parseLeanVerifierArgs(process.argv.slice(2));
  const leanBin = resolveLeanBinary();
  const repoRoot = resolve(process.cwd());
  const tempDir = mkdtempSync(join(tmpdir(), 'verify-challenges-lean-'));
  const report = {
    lean: leanBin,
    totals: {
      challenges: 0,
      snippets: 0,
      starterPassed: 0,
      starterTotal: 0,
      solutionPassed: 0,
      solutionTotal: 0,
      branchPassed: 0,
      branchTotal: 0,
      tacticPassed: 0,
      tacticTotal: 0,
    },
    failures: [] as string[],
  };

  try {
    const { CHALLENGES, extractVerificationTargets } = await loadTsModule<ChallengesBundle>(
      tempDir,
      "export { CHALLENGES } from './src/challenges/challenges.ts'; export { extractVerificationTargets } from './src/lean/verification-oracle.ts';",
      { resolveDir: repoRoot, fileName: 'challenges-bundle.mjs' },
    );
    const cases = buildChallengeCases(CHALLENGES, ['zh', 'en']);

    report.totals.challenges = CHALLENGES.length;
    report.totals.snippets = cases.length;
    report.totals.starterTotal = cases.filter((item) => item.kind === 'starter').length;
    report.totals.solutionTotal = cases.filter((item) => item.kind === 'solution').length;
    report.totals.branchTotal = cases.filter((item) => item.kind === 'verdict-branch').length;
    report.totals.tacticTotal = cases.filter((item) => item.kind === 'tactic').length;

    await runConcurrentTasks(cases, async (item) => {
      const safeName = item.id.replace(/[^A-Za-z0-9_-]/g, '_');
      const file = join(tempDir, `${safeName}.lean`);
      const expectedTargets =
        item.kind === 'solution'
          ? extractVerificationTargets(item.source).map((target) => target.qualifiedName)
          : undefined;
      const sourceToCompile =
        item.kind === 'solution' ? appendPrintAxioms(item.source, expectedTargets) : item.source;
      writeFileSync(file, `${sourceToCompile}\n`);
      const run = await compileLeanFile(leanBin, file, { timeoutMs: 25_000 });
      const verdict = evaluateChallengeCompilationResult(item.id, item.kind, {
        ...run,
        source: item.source,
        ...(expectedTargets !== undefined ? { expectedTargets } : {}),
      });
      if (!verdict.ok) {
        report.failures.push(verdict.reason ?? 'unknown');
        return;
      }
      if (item.kind === 'starter') report.totals.starterPassed += 1;
      else if (item.kind === 'solution') report.totals.solutionPassed += 1;
      else if (item.kind === 'verdict-branch') report.totals.branchPassed += 1;
      else if (item.kind === 'tactic') report.totals.tacticPassed += 1;
    });

    const t = report.totals;
    console.log(`Lean 编译器：${leanBin}`);
    console.log(
      `挑战真 Lean 编译校验（${t.challenges} 题 × 2 语种 / ${t.snippets} 个片段）：` +
        `starter 通过 ${t.starterPassed}/${t.starterTotal}，` +
        `solution 通过 ${t.solutionPassed}/${t.solutionTotal}（含 #print axioms 公理白名单），` +
        `verdict 分支通过 ${t.branchPassed}/${t.branchTotal}，` +
        `tactic 卡片通过 ${t.tacticPassed}/${t.tacticTotal}`,
    );
    if (report.failures.length > 0) {
      console.error(`发现 ${report.failures.length} 处挑战校验失败（前 50 条）：`);
      for (const line of report.failures.slice(0, 50)) console.error(`  - ${line}`);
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
