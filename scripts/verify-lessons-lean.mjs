#!/usr/bin/env node
/**
 * 27 课双语课程（54 页）真 Lean 4.36.0 编译门禁：
 * 逐篇把每个 `{ kind: 'code' }` 正文块与课后 `exercise.starter` 交给真实 Lean 编译器，
 * 确认课程里展示的每一段代码都能在 Init（工程课额外挂载 Std）下编译通过。
 *
 * 约束：
 * - 正文除第 21 课 `math-axioms` 外禁止 `sorry`；
 * - starter 必须保留 `sorry` 占位；
 * - 需要 Std / Batteries 的课程必须能在真实扩展包含路径下编译（缺失时显式失败）。
 *
 * 用法：
 *   node scripts/verify-lessons-lean.mjs
 *   LEAN_BIN=/tmp/lean-4.36.0/bin/lean node scripts/verify-lessons-lean.mjs
 *   LEAN_LIBRARIES_PATH=/path/to/batteries/build/lib/lean node scripts/verify-lessons-lean.mjs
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

/** 允许在正文里保留 sorry 的课程（用于演示 sorryAx）。 */
export const LESSONS_ALLOWING_SORRY = new Set(['math-axioms']);

/** 对单篇课程片段给出可机读判定；纯函数，供单测直接覆盖。 */
export const evaluateLessonCompilationResult = (
  slug,
  kind,
  { exitCode, stdout = '', stderr = '', source = '' },
) => {
  const combined = `${stdout}\n${stderr}`.trim();
  const firstError =
    combined
      .split(/\r?\n/)
      .find((line) =>
        /\berror:|unknown identifier|type mismatch|unknown module prefix/i.test(line),
      ) ??
    combined.split(/\r?\n/)[0] ??
    '';

  if (kind === 'starter') {
    if (!/\bsorry\b/.test(source)) {
      return { ok: false, reason: `${slug} [starter]: 练习骨架缺少 sorry` };
    }
    if (exitCode !== 0) {
      return { ok: false, reason: `${slug} [starter]: Lean 编译失败 (${firstError})` };
    }
    return { ok: true };
  }

  const allowSorry = LESSONS_ALLOWING_SORRY.has(slug);
  if (!allowSorry && /\bsorry\b/.test(source)) {
    return { ok: false, reason: `${slug} [code]: 正文代码包含 sorry` };
  }
  if (exitCode !== 0) {
    return { ok: false, reason: `${slug} [code]: Lean 编译失败 (${firstError})` };
  }
  if (!allowSorry && /declaration uses '?sorry'?/i.test(combined)) {
    return { ok: false, reason: `${slug} [code]: Lean 警告包含 sorry 占位` };
  }
  if (/^[^\n]*\berror:/m.test(combined)) {
    return { ok: false, reason: `${slug} [code]: 存在错误诊断 (${firstError})` };
  }
  return { ok: true };
};

const compileLeanFile = async (leanBin, filePath, { extraPaths = '' } = {}) => {
  const env = { ...process.env };
  if (extraPaths) {
    env.LEAN_PATH = [env.LEAN_PATH, extraPaths].filter(Boolean).join(':');
  }
  try {
    const { stdout, stderr } = await execFileAsync(leanBin, [filePath], {
      encoding: 'utf8',
      timeout: 30_000,
      env,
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

/** 收集需要交给 Lean 的课程片段：正文代码块 + 练习骨架。 */
export const collectLessonCodeTasks = (lessons) => {
  const tasks = [];
  for (const lesson of lessons) {
    lesson.blocks.forEach((block, index) => {
      if (block.kind === 'code') {
        tasks.push({
          slug: lesson.slug,
          kind: 'code',
          label: `${lesson.slug}/block-${index + 1}`,
          source: block.code,
        });
      }
    });
    if (lesson.exercise) {
      tasks.push({
        slug: lesson.slug,
        kind: 'starter',
        label: `${lesson.slug}/starter`,
        source: lesson.exercise.starter,
      });
    }
  }
  return tasks;
};

const main = async () => {
  const leanBin = resolveLeanBinary();
  const repoRoot = resolve(process.cwd());
  const extraPaths = process.env.LEAN_LIBRARIES_PATH ?? process.env.LEAN_BATTERIES_PATH ?? '';
  const bundled = buildSync({
    stdin: {
      contents:
        "export * from './src/i18n/lessons-zh.ts'; export * from './src/i18n/lessons-en.ts';",
      resolveDir: repoRoot,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  }).outputFiles[0].text;

  const tempDir = mkdtempSync(join(tmpdir(), 'verify-lessons-lean-'));
  try {
    const bundlePath = join(tempDir, 'lessons-bundle.mjs');
    writeFileSync(bundlePath, bundled);
    const { lessonsZh, lessonsEn } = await import(pathToFileURL(bundlePath).href);

    const tasks = [
      ...collectLessonCodeTasks(lessonsZh).map((task) => ({ ...task, locale: 'zh' })),
      ...collectLessonCodeTasks(lessonsEn).map((task) => ({ ...task, locale: 'en' })),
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
        const file = join(
          tempDir,
          `${task.locale}_${task.label.replace(/[^a-zA-Z0-9_-]/g, '_')}.lean`,
        );
        writeFileSync(file, `${task.source}\n`);
        const run = await compileLeanFile(leanBin, file, { extraPaths });
        const verdict = evaluateLessonCompilationResult(task.slug, task.kind, {
          ...run,
          source: task.source,
        });
        if (!verdict.ok) failures.push(`${task.locale} ${verdict.reason}`);
      }
    };

    await Promise.all(Array.from({ length: concurrency }, worker));

    const lessons = lessonsZh.length + lessonsEn.length;
    const codeBlocks = tasks.filter((task) => task.kind === 'code').length;
    const starters = tasks.filter((task) => task.kind === 'starter').length;
    console.log(`Lean 编译器：${leanBin}`);
    console.log(
      `课程真 Lean 编译校验（${lessons} 篇 / ${codeBlocks} 个代码块 / ${starters} 份练习骨架）：` +
        `失败 ${failures.length} 处`,
    );

    if (failures.length > 0) {
      console.error(`发现 ${failures.length} 处课程校验失败（前 30 条）：`);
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
