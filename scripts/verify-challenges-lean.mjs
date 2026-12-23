#!/usr/bin/env node
/**
 * 11 道趣味挑战（Challenges）真 Lean 4.36.0 编译门禁：
 * 逐题校验 classic / verdict / bugfix / bounty 四种模式的 starter、solution、
 * verdictBranches（真/假立场分支）与 set-code 出招卡在 zh / en 双语下的真实编译结果。
 *
 * 用法：
 *   node scripts/verify-challenges-lean.mjs
 *   node scripts/verify-challenges-lean.mjs --json=/tmp/challenges-report.json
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

/** 判假分支里故意预填“尚未翻车的示例数值”，`decide` 报错代表模板未剧透答案。 */
const INTENTIONAL_DECIDE_PLACEHOLDERS = new Set([
  'zh:nat-sub-trap:verdict-false',
  'en:nat-sub-trap:verdict-false',
  'zh:even-sum-split:verdict-false',
  'en:even-sum-split:verdict-false',
]);

/** 判定单个挑战片段的真实 Lean 编译输出是否合规。 */
export const evaluateChallengeCompilationResult = (
  id,
  kind,
  { exitCode, stdout = '', stderr = '', source = '', expectedTargets, allowedExtraAxioms },
) => {
  if (kind === 'solution') {
    const combined = `${stdout}\n${stderr}`;
    const warningLine = combined
      .split(/\r?\n/)
      .find((line) => /^\s*[^:\n]+:\d+:\d+:\s*warning:|^\s*warning:/i.test(line));
    const base = evaluateLevelCompilationResult(id, 'solution', {
      exitCode,
      stdout,
      stderr,
      source,
      expectedTargets,
      allowedExtraAxioms,
    });
    if (!base.ok) return base;
    if (warningLine) {
      return { ok: false, reason: `${id} [solution]: Lean 警告 (${warningLine.trim()})` };
    }
    return { ok: true };
  }

  const combined = `${stdout}\n${stderr}`.trim();
  const firstError =
    combined
      .split(/\r?\n/)
      .find((line) => /\berror:|invalid atom|unknown identifier|type mismatch/i.test(line)) ??
    combined.split(/\r?\n/)[0] ??
    '';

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
export const buildChallengeCases = (challenges, locales = ['zh', 'en']) => {
  if (!Array.isArray(challenges) || challenges.length === 0) {
    throw new Error('趣味挑战缺少关卡数据');
  }
  const cases = [];
  for (const challenge of challenges) {
    for (const locale of locales) {
      cases.push({
        id: `${locale}:${challenge.slug}:starter`,
        slug: challenge.slug,
        mode: challenge.mode,
        locale,
        kind: 'starter',
        source: challenge.starter[locale],
      });
      cases.push({
        id: `${locale}:${challenge.slug}:solution`,
        slug: challenge.slug,
        mode: challenge.mode,
        locale,
        kind: 'solution',
        source: challenge.solution[locale],
      });
      if (challenge.verdictBranches) {
        cases.push({
          id: `${locale}:${challenge.slug}:verdict-true`,
          slug: challenge.slug,
          mode: challenge.mode,
          locale,
          kind: 'verdict-branch',
          source: challenge.verdictBranches.trueStarter[locale],
        });
        cases.push({
          id: `${locale}:${challenge.slug}:verdict-false`,
          slug: challenge.slug,
          mode: challenge.mode,
          locale,
          kind: 'verdict-branch',
          source: challenge.verdictBranches.falseStarter[locale],
        });
      }
      (challenge.tactics ?? []).forEach((tactic, index) => {
        if ((tactic.action ?? 'set-code') === 'set-code') {
          cases.push({
            id: `${locale}:${challenge.slug}:tactic-${index + 1}`,
            slug: challenge.slug,
            mode: challenge.mode,
            locale,
            kind: 'tactic',
            source: tactic.insert[locale],
          });
        }
      });
    }
  }
  return cases;
};

const compileLeanFile = async (leanBin, filePath) => {
  try {
    const { stdout, stderr } = await execFileAsync(leanBin, [filePath], {
      encoding: 'utf8',
      timeout: 25_000,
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
        "export { CHALLENGES } from './src/challenges/challenges.ts'; export { extractVerificationTargets } from './src/lean/verification-oracle.ts';",
      resolveDir: repoRoot,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  }).outputFiles[0].text;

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
    failures: [],
  };

  try {
    const bundlePath = join(tempDir, 'challenges-bundle.mjs');
    writeFileSync(bundlePath, bundled);
    const { CHALLENGES, extractVerificationTargets } = await import(pathToFileURL(bundlePath).href);
    const cases = buildChallengeCases(CHALLENGES, ['zh', 'en']);

    report.totals.challenges = CHALLENGES.length;
    report.totals.snippets = cases.length;
    report.totals.starterTotal = cases.filter((item) => item.kind === 'starter').length;
    report.totals.solutionTotal = cases.filter((item) => item.kind === 'solution').length;
    report.totals.branchTotal = cases.filter((item) => item.kind === 'verdict-branch').length;
    report.totals.tacticTotal = cases.filter((item) => item.kind === 'tactic').length;

    const concurrency = Math.max(
      1,
      Math.min(16, Number(process.env.LEAN_VERIFY_CONCURRENCY ?? 8) || 8),
    );
    let cursor = 0;
    const worker = async () => {
      while (cursor < cases.length) {
        const item = cases[cursor];
        cursor += 1;

        const safeName = item.id.replace(/[^A-Za-z0-9_-]/g, '_');
        const file = join(tempDir, `${safeName}.lean`);
        const expectedTargets =
          item.kind === 'solution'
            ? extractVerificationTargets(item.source).map((target) => target.qualifiedName)
            : undefined;
        const sourceToCompile =
          item.kind === 'solution' ? appendPrintAxioms(item.source, expectedTargets) : item.source;
        writeFileSync(file, `${sourceToCompile}\n`);
        const run = await compileLeanFile(leanBin, file);
        const verdict = evaluateChallengeCompilationResult(item.id, item.kind, {
          ...run,
          source: item.source,
          expectedTargets,
        });
        if (!verdict.ok) {
          report.failures.push(verdict.reason);
          continue;
        }
        if (item.kind === 'starter') report.totals.starterPassed += 1;
        else if (item.kind === 'solution') report.totals.solutionPassed += 1;
        else if (item.kind === 'verdict-branch') report.totals.branchPassed += 1;
        else if (item.kind === 'tactic') report.totals.tacticPassed += 1;
      }
    };

    await Promise.all(Array.from({ length: concurrency }, worker));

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
