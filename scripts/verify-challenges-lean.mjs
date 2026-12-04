#!/usr/bin/env node
/**
 * 11 道经典挑战全流派真 Lean 4.36.0 自动验题门禁：
 * - classic / bugfix / bounty：骨架（允许 sorry）与参考解法（零 sorry、零报错）；
 * - verdict：中立骨架、真假两套立场模板、正确立场的反例/证明；
 * - 全部出招卡 `tactics[].insert` 必须是可独立编译的完整 Lean 文件。
 *
 * 所有挑战只允许依赖 Lean 4.36.0 Init，不得引入 Mathlib / Lake / Std。
 *
 * 用法：
 *   node scripts/verify-challenges-lean.mjs
 *   LEAN_BIN=/tmp/lean-4.36.0/bin/lean node scripts/verify-challenges-lean.mjs
 */
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { buildSync } from 'esbuild';
import { resolveLeanBinary } from './verify-nng-lean.mjs';

const execFileAsync = promisify(execFile);

const firstDiagnostic = (stdout, stderr) =>
  `${stdout}\n${stderr}`
    .trim()
    .split(/\r?\n/)
    .find((line) =>
      /\berror:|unknown identifier|type mismatch|unknown module prefix/i.test(line),
    ) ?? '';

/** 对单道挑战片段给出可机读判定；纯函数，供单测直接覆盖。 */
export const evaluateChallengeCompilationResult = (
  slug,
  kind,
  { exitCode, stdout = '', stderr = '', source = '', allowSorry = false },
) => {
  const combined = `${stdout}\n${stderr}`.trim();
  const diagnostic = firstDiagnostic(stdout, stderr);

  if (/\b(?:Mathlib|Lake)\b/.test(source)) {
    return { ok: false, reason: `${slug} [${kind}]: 引入了禁止的 Mathlib / Lake` };
  }
  if (/^import\s+Std\./m.test(source)) {
    return { ok: false, reason: `${slug} [${kind}]: 挑战只允许使用 Init` };
  }

  if (allowSorry) {
    if (exitCode !== 0) {
      return { ok: false, reason: `${slug} [${kind}]: Lean 编译失败 (${diagnostic})` };
    }
    return { ok: true };
  }

  if (/\bsorry\b/.test(source)) {
    return { ok: false, reason: `${slug} [${kind}]: 源码包含 sorry` };
  }
  if (exitCode !== 0) {
    return { ok: false, reason: `${slug} [${kind}]: Lean 编译失败 (${diagnostic})` };
  }
  if (/declaration uses '?sorry'?/i.test(combined)) {
    return { ok: false, reason: `${slug} [${kind}]: Lean 警告包含 sorry 占位` };
  }
  if (/^[^\n]*\berror:/m.test(combined)) {
    return { ok: false, reason: `${slug} [${kind}]: 存在错误诊断 (${diagnostic})` };
  }
  return { ok: true };
};

/** 收集需要交给 Lean 的挑战片段：骨架、解法、立场模板与全部出招卡。 */
export const collectChallengeCodeTasks = (challenges) => {
  const tasks = [];
  for (const challenge of challenges) {
    for (const locale of ['zh', 'en']) {
      if (challenge.mode === 'verdict') {
        tasks.push({
          slug: challenge.slug,
          kind: 'neutral',
          label: `${challenge.slug}/${locale}/neutral`,
          locale,
          source: challenge.starter[locale],
          allowSorry: true,
        });
      } else {
        tasks.push({
          slug: challenge.slug,
          kind: 'starter',
          label: `${challenge.slug}/${locale}/starter`,
          locale,
          source: challenge.starter[locale],
          allowSorry: true,
        });
      }
      tasks.push({
        slug: challenge.slug,
        kind: 'solution',
        label: `${challenge.slug}/${locale}/solution`,
        locale,
        source: challenge.solution[locale],
        allowSorry: false,
      });
      if (challenge.verdictBranches) {
        tasks.push({
          slug: challenge.slug,
          kind: 'trueStarter',
          label: `${challenge.slug}/${locale}/true-starter`,
          locale,
          source: challenge.verdictBranches.trueStarter[locale],
          allowSorry: true,
        });
        // 判假题的反例模板由 decide 自动验算，必须零 sorry；判真题的“判错立场”
        // 本就不可能完成，保留 sorry 用于引导学生切回正确立场。
        tasks.push({
          slug: challenge.slug,
          kind: 'falseStarter',
          label: `${challenge.slug}/${locale}/false-starter`,
          locale,
          source: challenge.verdictBranches.falseStarter[locale],
          allowSorry: challenge.verdict?.correct !== 'verdict_false',
        });
      }
      challenge.tactics.forEach((tactic, index) => {
        tasks.push({
          slug: challenge.slug,
          kind: 'tactic',
          label: `${challenge.slug}/${locale}/tactic-${index + 1}`,
          locale,
          source: tactic.insert[locale],
          allowSorry: false,
        });
      });
    }
  }
  return tasks;
};

/** 用广度优先搜索找出每一层的通关出牌序列，避免把答案硬编码在门禁里。 */
export const findWinningRun = (floor, applyCard, createState, maxDepth = 8) => {
  const deckIds = floor.deck.map((card) => card.id);
  const queue = [[]];
  while (queue.length > 0) {
    const run = queue.shift();
    let state = createState(floor.id);
    for (const cardId of run) state = applyCard(state, cardId);
    if (state.cleared) return run;
    if (run.length >= maxDepth) continue;
    for (const cardId of deckIds) queue.push([...run, cardId]);
  }
  return null;
};

/** 收集 12 层爬塔的通关解法，交给真 Lean 编译。 */
export const collectTowerCodeTasks = ({ floors, applyCard, createState, buildCode }) => {
  const tasks = [];
  for (const floor of floors) {
    const run = findWinningRun(floor, applyCard, createState);
    if (!run) continue;
    for (const locale of ['zh', 'en']) {
      tasks.push({
        slug: `tower-${floor.id}`,
        kind: 'towerSolution',
        label: `tower/${floor.id}/${locale}`,
        locale,
        source: buildCode(floor, run, locale, true),
        allowSorry: false,
      });
    }
  }
  return tasks;
};

const compileLeanFile = async (leanBin, filePath) => {
  try {
    const { stdout, stderr } = await execFileAsync(leanBin, [filePath], {
      encoding: 'utf8',
      timeout: 30_000,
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

const main = async () => {
  const leanBin = resolveLeanBinary();
  const repoRoot = resolve(process.cwd());
  const bundled = buildSync({
    stdin: {
      contents: "export * from './src/challenges.ts'; export * from './src/proof-tower.ts';",
      resolveDir: repoRoot,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  }).outputFiles[0].text;

  const tempDir = mkdtempSync(join(tmpdir(), 'verify-challenges-lean-'));
  try {
    const bundlePath = join(tempDir, 'challenges-bundle.mjs');
    writeFileSync(bundlePath, bundled);
    const {
      CHALLENGES,
      TOWER_FLOORS,
      applyTowerCard,
      createInitialTowerState,
      buildTowerLeanCode,
    } = await import(pathToFileURL(bundlePath).href);
    const tasks = [
      ...collectChallengeCodeTasks(CHALLENGES),
      ...collectTowerCodeTasks({
        floors: TOWER_FLOORS,
        applyCard: applyTowerCard,
        createState: createInitialTowerState,
        buildCode: buildTowerLeanCode,
      }),
    ];

    const concurrency = Math.max(
      1,
      Math.min(16, Number(process.env.LEAN_VERIFY_CONCURRENCY ?? 8) || 8),
    );
    const failures = [];
    let cursor = 0;
    const worker = async () => {
      while (cursor < tasks.length) {
        const task = tasks[cursor];
        cursor += 1;
        const file = join(tempDir, `${task.label.replace(/[^a-zA-Z0-9_-]/g, '_')}.lean`);
        writeFileSync(file, `${task.source}\n`);
        const run = await compileLeanFile(leanBin, file);
        const verdict = evaluateChallengeCompilationResult(task.slug, task.kind, {
          ...run,
          source: task.source,
          allowSorry: task.allowSorry,
        });
        if (!verdict.ok) failures.push(verdict.reason);
      }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));

    console.log(`Lean 编译器：${leanBin}`);
    console.log(
      `挑战与爬塔真 Lean 编译校验（${CHALLENGES.length} 题 / ${TOWER_FLOORS.length} 层 / ${tasks.length} 份片段）：` +
        `失败 ${failures.length} 处`,
    );
    if (failures.length > 0) {
      console.error(`发现 ${failures.length} 处挑战校验失败（前 30 条）：`);
      for (const line of failures.slice(0, 30)) console.error(`  - ${line}`);
      process.exitCode = 1;
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
