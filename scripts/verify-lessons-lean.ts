#!/usr/bin/env node
/**
 * 27 节双语课程（lessons-zh / lessons-en）真 Lean 4.36.0 编译门禁：
 * 逐课校验正文代码块（blocks 中 kind='code'）与练习骨架（exercise.starter，要求含 sorry 且可编译），
 * 覆盖 zh / en 两个语种，可输出机读 JSON 报告。
 *
 * 用法：
 *   node scripts/verify-lessons-lean.ts
 *   node scripts/verify-lessons-lean.ts --json=/tmp/lessons-report.json
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { maskLeanNonCode } from '../src/lean/lean-lexer.ts';
import {
  compileLeanFile,
  extractFirstLeanError,
  findLeanWarningLine,
  loadTsModule,
  parseLeanVerifierArgs,
  resolveLeanBinary,
  runConcurrentTasks,
} from './lib/lean-verify-runner.ts';
import type { CompilationVerdict } from './verify-nng-lean.ts';

export type LessonCompilationKind = 'code' | 'starter';

export interface LessonCompilationInput {
  exitCode: number;
  stdout?: string;
  stderr?: string;
  source?: string;
}

export interface LessonBlockLike {
  kind: string;
  code?: string;
  text?: string;
}

export interface LessonLike {
  slug: string;
  requires?: readonly string[];
  blocks?: readonly LessonBlockLike[];
  exercise?: { starter?: string };
}

export interface LessonCase {
  id: string;
  slug: string;
  locale: string;
  kind: LessonCompilationKind;
  requires: string[];
  source: string;
}

interface LessonsBundle {
  lessonsZh: LessonLike[];
  lessonsEn: LessonLike[];
}

/** 提取非 sorry 警告行（课程示例或练习骨架允许存在 sorry 警告，但不应有其他警告）。 */
export const findUnexpectedWarning = (combined: string | null | undefined): string | undefined =>
  findLeanWarningLine(combined, /sorry/i);

/**
 * 判定单个课程 Lean 片段的编译输出是否合规。
 * - `code`：正文可运行代码块（允许存在教学用的 sorry，但必须退出码为 0 且零报错）
 * - `starter`：练习骨架（必须含 sorry，必须退出码为 0 且零报错）
 */
export const evaluateLessonCompilationResult = (
  id: string,
  kind: LessonCompilationKind,
  { exitCode, stdout = '', stderr = '', source = '' }: LessonCompilationInput,
): CompilationVerdict => {
  const combined = `${stdout}\n${stderr}`.trim();
  const firstError = extractFirstLeanError(combined);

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
export const buildLessonCases = (
  lessonsByLocale: Record<string, readonly LessonLike[]>,
): LessonCase[] => {
  const cases: LessonCase[] = [];
  for (const [locale, lessons] of Object.entries(lessonsByLocale)) {
    if (!Array.isArray(lessons) || lessons.length === 0) {
      throw new Error(`课程语种 ${locale} 缺少课程数据`);
    }
    for (const lesson of lessons) {
      const codeBlocks = (lesson.blocks ?? []).filter(
        (block: LessonBlockLike) => block.kind === 'code',
      );
      const requires = Array.isArray(lesson.requires) ? [...lesson.requires] : [];
      codeBlocks.forEach((block: LessonBlockLike, index: number) => {
        cases.push({
          id: `${locale}:${lesson.slug}:code-${index + 1}`,
          slug: lesson.slug,
          locale,
          kind: 'code',
          requires,
          source: block.code ?? '',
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

const main = async (): Promise<void> => {
  const options = parseLeanVerifierArgs(process.argv.slice(2), {
    defaults: { includeStd: true },
    booleanFlags: { '--init-only': { key: 'includeStd', value: false } },
  });
  const includeStd = options.includeStd !== false;
  const leanBin = resolveLeanBinary();
  const repoRoot = resolve(process.cwd());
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
    failures: [] as string[],
    warnings: [] as string[],
  };

  try {
    const { lessonsZh, lessonsEn } = await loadTsModule<LessonsBundle>(
      tempDir,
      "export { lessonsZh } from './src/i18n/lessons-zh.ts'; export { lessonsEn } from './src/i18n/lessons-en.ts';",
      { resolveDir: repoRoot, fileName: 'lessons-bundle.mjs' },
    );
    report.totals.lessonsPerLocale = lessonsZh.length;

    const allCases = buildLessonCases({ zh: lessonsZh, en: lessonsEn });
    const cases = includeStd ? allCases : allCases.filter((item) => item.requires.length === 0);
    report.totals.skipped = allCases.length - cases.length;
    report.totals.snippets = cases.length;
    report.totals.codeTotal = cases.filter((item) => item.kind === 'code').length;
    report.totals.starterTotal = cases.filter((item) => item.kind === 'starter').length;

    await runConcurrentTasks(cases, async (item) => {
      const safeName = item.id.replace(/[^A-Za-z0-9_-]/g, '_');
      const file = join(tempDir, `${safeName}.lean`);
      writeFileSync(file, `${item.source}\n`);
      const run = await compileLeanFile(leanBin, file, { timeoutMs: 25_000 });
      const verdict = evaluateLessonCompilationResult(item.id, item.kind, {
        ...run,
        source: item.source,
      });
      if (!verdict.ok) {
        report.failures.push(verdict.reason ?? 'unknown');
        return;
      }
      if (item.kind === 'starter') report.totals.starterPassed += 1;
      else report.totals.codePassed += 1;
    });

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
