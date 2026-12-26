#!/usr/bin/env node
/**
 * NNG 全量关卡真 Lean 编译器验证门禁：
 * 遍历全部 NNG 关卡的 zh / en 双语版本，将每关的 `prelude + starter`（断言含真实代码 `sorry` 且可编译通过）与
 * `prelude + solution`（断言零报错、零 `sorry` 警告、通过战术白名单与 `#print axioms` 公理白名单）交由真实 Lean 编译器逐关校验。
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { maskLeanNonCode } from '../src/lean/lean-lexer.ts';
import {
  compileLeanFile,
  extractFirstLeanError,
  findAxiomViolations,
  loadTsModule,
  parsePrintAxioms,
  resolveLeanBinary,
  runConcurrentTasks,
} from './lib/lean-verify-runner.mjs';

export { resolveLeanBinary };
export const NNG_LOCALES = ['zh', 'en'];

/** 将 NNG 关卡展开为待编译的双语 starter 与 solution 片段清单。 */
export const buildNngLevelCases = (levels, locales = NNG_LOCALES) => {
  const cases = [];
  for (const level of levels) {
    for (const lang of locales) {
      cases.push({
        slug: level.slug,
        lang,
        kind: 'starter',
        fileName: `${level.slug}_starter_${lang}.lean`,
        source: level.starter[lang],
      });
      cases.push({
        slug: level.slug,
        lang,
        kind: 'solution',
        fileName: `${level.slug}_sol_${lang}.lean`,
        source: level.solution[lang],
      });
    }
  }
  return cases;
};

const stripRootPrefix = (name) =>
  name.startsWith('_root_.') ? name.slice('_root_.'.length) : name;

/** 从前导代码（剥离注释与字符串后）提取合法注入的 `axiom` 声明名集合。 */
export const extractPreludeAxiomNames = (prelude = '') => {
  const names = new Set();
  if (!prelude) return names;
  const masked = maskLeanNonCode(prelude);
  for (const match of masked.matchAll(/^\s*axiom\s+((?:_root_\.)?(?:«[^»\n]+»|[^\s:({[]+))/gm)) {
    if (match[1]) names.add(stripRootPrefix(match[1]));
  }
  return names;
};

/** 为参考解答源码追加 `#print axioms _root_.<name>` 检查语句。 */
export const appendPrintAxioms = (source, targetNames = []) => {
  if (!Array.isArray(targetNames) || targetNames.length === 0) return source;
  const base = source.length === 0 || source.endsWith('\n') ? source : `${source}\n`;
  const lines = targetNames.map((name) => `#print axioms _root_.${stripRootPrefix(name)}`);
  return `${base}${lines.join('\n')}\n`;
};

/**
 * 复用 `verify-teach-tactics-lean.mjs` 的 `parsePrintAxioms` / `findAxiomViolations` 校验 `#print axioms` 输出。
 * - 默认严格要求仅依赖标准内核公理 `{propext, Classical.choice, Quot.sound}`；
 * - 若调用方传入 `allowedExtraAxioms`（如前导显式声明的前置关卡 `axiom`），仅放行该集合中的前导公理。
 */
export const evaluateAxiomAudit = (id, output, expectedTargets, options = {}) => {
  if (!Array.isArray(expectedTargets) || expectedTargets.length === 0) {
    return { ok: false, reason: `${id} [solution]: 未提取到待审计的 theorem/lemma 目标` };
  }
  const normalizedTargets = expectedTargets.map((name) => stripRootPrefix(String(name).trim()));
  const parsed = parsePrintAxioms(String(output ?? '').replace(/\r\n/g, '\n')).map((entry) => ({
    ...entry,
    name: stripRootPrefix(entry.name),
  }));
  if (parsed.length === 0) {
    return { ok: false, reason: `${id} [solution]: 未解析到任何 #print axioms 输出` };
  }

  const missingTargets = [];
  const duplicateTargets = [];
  const matchedEntries = [];
  for (const target of normalizedTargets) {
    const matches = parsed.filter((entry) => entry.name === target);
    if (matches.length === 0) missingTargets.push(target);
    else if (matches.length > 1) duplicateTargets.push(target);
    else matchedEntries.push(matches[0]);
  }
  if (missingTargets.length > 0) {
    return {
      ok: false,
      reason: `${id} [solution]: 缺少 #print axioms 输出 (${missingTargets.join(', ')})`,
    };
  }
  if (duplicateTargets.length > 0) {
    return {
      ok: false,
      reason: `${id} [solution]: 存在重复 #print axioms 输出 (${duplicateTargets.join(', ')})`,
    };
  }

  const extra =
    options.allowedExtraAxioms instanceof Set
      ? options.allowedExtraAxioms
      : new Set(options.allowedExtraAxioms ?? []);
  const entriesToCheck =
    extra.size > 0
      ? matchedEntries.map((entry) => ({
          ...entry,
          axioms: entry.axioms.filter((ax) => !extra.has(ax)),
        }))
      : matchedEntries;
  const violations = findAxiomViolations(entriesToCheck);
  if (violations.length > 0) {
    return {
      ok: false,
      reason: `${id} [solution]: 存在非标准公理依赖 (${violations.join('; ')})`,
    };
  }
  return { ok: true };
};

/** 判定单个关卡片段（starter 或 solution）的真实 Lean 编译输出是否合规。 */
export const evaluateLevelCompilationResult = (
  slug,
  kind,
  { exitCode, stdout = '', stderr = '', source = '', expectedTargets, allowedExtraAxioms },
) => {
  const combined = `${stdout}\n${stderr}`.trim();
  const hasSorry = /\bsorry\b/.test(maskLeanNonCode(source));
  const firstError = extractFirstLeanError(combined);

  if (kind === 'starter') {
    if (!hasSorry) {
      return { ok: false, reason: `${slug} [starter]: 骨架代码缺少 sorry` };
    }
    if (exitCode !== 0) {
      return { ok: false, reason: `${slug} [starter]: Lean 编译失败 (${firstError})` };
    }
    return { ok: true };
  }

  if (hasSorry) {
    return { ok: false, reason: `${slug} [solution]: 参考解答源码包含 sorry` };
  }
  if (exitCode !== 0) {
    return { ok: false, reason: `${slug} [solution]: Lean 编译失败 (${firstError})` };
  }
  if (/declaration uses '?sorry'?/i.test(combined)) {
    return { ok: false, reason: `${slug} [solution]: Lean 警告包含 sorry 占位` };
  }
  if (/^[^\n]*\berror:/m.test(combined)) {
    return { ok: false, reason: `${slug} [solution]: 存在错误诊断 (${firstError})` };
  }
  if (expectedTargets !== undefined) {
    return evaluateAxiomAudit(slug, combined, expectedTargets, { allowedExtraAxioms });
  }
  return { ok: true };
};

const main = async () => {
  const leanBin = resolveLeanBinary();
  const repoRoot = resolve(process.cwd());
  const tempDir = mkdtempSync(join(tmpdir(), 'verify-nng-lean-'));
  try {
    const { NNG_LEVELS, buildLevelPrelude, extractVerificationTargets, validateNngProof } =
      await loadTsModule(
        tempDir,
        "export * from './src/games/nng-levels.ts'; export * from './src/games/nng-validator.ts'; export { extractVerificationTargets } from './src/lean/verification-oracle.ts';",
        { resolveDir: repoRoot, fileName: 'nng-bundle.mjs' },
      );

    const starterFailures = [];
    const solutionFailures = [];
    const whitelistFailures = [];

    await runConcurrentTasks(NNG_LEVELS, async (level) => {
      const prelude = buildLevelPrelude(level.slug);
      const preludeAxioms = extractPreludeAxiomNames(prelude);

      for (const lang of NNG_LOCALES) {
        const verdict = validateNngProof(level, level.solution[lang], [], lang);
        if (!verdict.ok) {
          whitelistFailures.push(`${level.slug} [${lang}]: ${verdict.reason}`);
        }
      }

      for (const item of buildNngLevelCases([level], NNG_LOCALES)) {
        const filePath = join(tempDir, item.fileName);
        const expectedTargets =
          item.kind === 'solution'
            ? extractVerificationTargets(item.source).map((target) => target.qualifiedName)
            : undefined;
        const sourceToCompile =
          item.kind === 'solution' ? appendPrintAxioms(item.source, expectedTargets) : item.source;
        writeFileSync(filePath, `${prelude}\n${sourceToCompile}\n`);
        const run = await compileLeanFile(leanBin, filePath, { timeoutMs: 15_000 });
        const verdict = evaluateLevelCompilationResult(item.slug, item.kind, {
          ...run,
          source: item.source,
          expectedTargets,
          allowedExtraAxioms: item.kind === 'solution' ? preludeAxioms : undefined,
        });
        if (!verdict.ok) {
          const failure = `${verdict.reason} · ${item.lang}`;
          if (item.kind === 'starter') starterFailures.push(failure);
          else solutionFailures.push(failure);
        }
      }
    });

    const total = NNG_LEVELS.length;
    const localizedTotal = total * NNG_LOCALES.length;
    console.log(`Lean 编译器：${leanBin}`);
    console.log(
      `NNG 全量真 Lean 编译校验（${total} 关 × ${NNG_LOCALES.length} 语种）：` +
        `starter 通过 ${localizedTotal - starterFailures.length}/${localizedTotal}，` +
        `solution 通过 ${localizedTotal - solutionFailures.length}/${localizedTotal}（含 #print axioms 公理白名单），` +
        `战术白名单通过 ${localizedTotal - whitelistFailures.length}/${localizedTotal}`,
    );

    const allFailures = [...whitelistFailures, ...starterFailures, ...solutionFailures];
    if (allFailures.length > 0) {
      console.error(`发现 ${allFailures.length} 处关卡校验失败（前 30 条）：`);
      for (const line of allFailures.slice(0, 30)) {
        console.error(`  - ${line}`);
      }
      process.exit(1);
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
