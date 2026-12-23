#!/usr/bin/env node
/**
 * 27 节双语课程（lessons-zh / lessons-en）真 Lean 4.36.0 编译门禁：
 * 逐课校验正文代码块（blocks 中 kind='code'）与练习骨架（exercise.starter，要求含 sorry 且可编译），
 * 覆盖 zh / en 两个语种，可输出机读 JSON 报告。
 *
 * 用法：
 *   node scripts/verify-lessons-lean.mjs
 *   node scripts/verify-lessons-lean.mjs --json=/tmp/lessons-report.json
 */
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { buildSync } from 'esbuild';
import { maskLeanNonCode } from '../src/lean/lean-lexer.ts';
import { resolveLeanBinary } from './verify-nng-lean.mjs';

const execFileAsync = promisify(execFile);

/** 从 Lean 诊断输出中提取第一条报错行。 */
const extractFirstError = (combined) =>
  combined
    .split(/\r?\n/)
    .find((line) => /\berror:|invalid atom|unknown identifier|type mismatch/i.test(line)) ??
  combined.split(/\r?\n/)[0] ??
  '';

/** 提取非 sorry 警告行（课程示例或练习骨架允许存在 sorry 警告，但不应有其他警告）。 */
export const findUnexpectedWarning = (combined) =>
  combined
    .split(/\r?\n/)
    .find(
      (line) => /^\s*[^:\n]+:\d+:\d+:\s*warning:|^\s*warning:/i.test(line) && !/sorry/i.test(line),
    );

/**
 * 判定单个课程 Lean 片段的编译输出是否合规。
 * - `code`：正文可运行代码块（允许存在教学用的 sorry，但必须退出码为 0 且零报错）
 * - `starter`：练习骨架（必须含 sorry，必须退出码为 0 且零报错）
 */
export const evaluateLessonCompilationResult = (
  id,
  kind,
  { exitCode, stdout = '', stderr = '', source = '' },
) => {
  const combined = `${stdout}\n${stderr}`.trim();
  const firstError = extractFirstError(combined);

  if (kind === 'starter' && !/\bsorry\b/.test(maskLeanNonCode(source))) {
    return { ok: false, reason: `${id} [starter]: 骨架代码缺少 sorry` };
  }
  if (exitCode !== 0) {
    return { ok: false, reason: `${id} [${kind}]: Lean 编译失败 (${firstError})` };
  }
  if (/^[^\n]*\berror:/m.test(combined)) {
    return { ok: false, reason: `${id} [${kind}]: 存在错误诊断 (${firstError})` };
  }
  const warningLine = findUnexpectedWarning(combined);
  if (warningLine) {
    return { ok: false, reason: `${id} [${kind}]: 存在非 sorry 警告 (${warningLine.trim()})` };
  }
  return { ok: true };
};

/** 将双语课程数组展开为待编译的 Lean 片段清单。 */
export const buildLessonCases = (lessonsByLocale) => {
  const cases = [];
  for (const [locale, lessons] of Object.entries(lessonsByLocale)) {
    if (!Array.isArray(lessons) || lessons.length === 0) {
      throw new Error(`课程语种 ${locale} 缺少课程数据`);
    }
    for (const lesson of lessons) {
      const codeBlocks = (lesson.blocks ?? []).filter((block) => block.kind === 'code');
      const requires = Array.isArray(lesson.requires) ? lesson.requires : [];
      codeBlocks.forEach((block, index) => {
        cases.push({
          id: `${locale}:${lesson.slug}:code-${index + 1}`,
          slug: lesson.slug,
          locale,
          kind: 'code',
          requires,
          source: block.code,
        });
      });
      if (lesson.exercise?.starter) {
        cases.push({
          id: `${locale}:${lesson.slug}:starter`,
          slug: lesson.slug,
          locale,
          kind: 'starter',
          requires,
          source: lesson.exercise.starter,
        });
      }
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
  const options = { jsonPath: '', jsonStdout: false, includeStd: true };
  for (const arg of argv) {
    if (arg === '--json') options.jsonStdout = true;
    else if (arg.startsWith('--json=')) options.jsonPath = arg.slice('--json='.length);
    else if (arg === '--init-only') options.includeStd = false;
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
        "export { lessonsZh } from './src/i18n/lessons-zh.ts'; export { lessonsEn } from './src/i18n/lessons-en.ts';",
      resolveDir: repoRoot,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  }).outputFiles[0].text;

  const tempDir = mkdtempSync(join(tmpdir(), 'verify-lessons-lean-'));
  const report = {
    lean: leanBin,
    totals: {
      lessonsPerLocale: 0,
      snippets: 0,
      codePassed: 0,
      codeTotal: 0,
      starterPassed: 0,
      starterTotal: 0,
      skipped: 0,
    },
    failures: [],
    warnings: [],
  };

  try {
    const bundlePath = join(tempDir, 'lessons-bundle.mjs');
    writeFileSync(bundlePath, bundled);
    const { lessonsZh, lessonsEn } = await import(pathToFileURL(bundlePath).href);
    report.totals.lessonsPerLocale = lessonsZh.length;

    const allCases = buildLessonCases({ zh: lessonsZh, en: lessonsEn });
    const cases = options.includeStd
      ? allCases
      : allCases.filter((item) => item.requires.length === 0);
    report.totals.skipped = allCases.length - cases.length;
    report.totals.snippets = cases.length;
    report.totals.codeTotal = cases.filter((item) => item.kind === 'code').length;
    report.totals.starterTotal = cases.filter((item) => item.kind === 'starter').length;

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
        writeFileSync(file, `${item.source}\n`);
        const run = await compileLeanFile(leanBin, file);
        const verdict = evaluateLessonCompilationResult(item.id, item.kind, {
          ...run,
          source: item.source,
        });
        if (!verdict.ok) {
          report.failures.push(verdict.reason);
          continue;
        }
        if (item.kind === 'starter') report.totals.starterPassed += 1;
        else report.totals.codePassed += 1;
      }
    };

    await Promise.all(Array.from({ length: concurrency }, worker));

    const { lessonsPerLocale, snippets, codePassed, codeTotal, starterPassed, starterTotal } =
      report.totals;
    console.log(`Lean 编译器：${leanBin}`);
    console.log(
      `课程真 Lean 编译校验（${lessonsPerLocale} 课 × 2 语种 / ${snippets} 个片段）：` +
        `代码块通过 ${codePassed}/${codeTotal}，练习骨架通过 ${starterPassed}/${starterTotal}`,
    );
    if (report.totals.skipped > 0) {
      console.log(`已跳过 ${report.totals.skipped} 个依赖扩展库（Std/Batteries）的片段`);
    }
    if (report.failures.length > 0) {
      console.error(`发现 ${report.failures.length} 处课程校验失败（前 50 条）：`);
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
