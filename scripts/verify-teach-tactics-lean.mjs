#!/usr/bin/env node
/**
 * 纯 Init 教学轻量包（`lean/TeachTactics/`）真 Lean 4.36.0 编译、体积与公理审计门禁：
 * 1. 静态检查零 `import Mathlib` / `Std` / `Batteries`、零 `sorry` / `admit` / `axiom` / `unsafe` / `native_decide`；
 * 2. 编译 `BasicSet.lean`、`BasicNumberTheory.lean`、`Tactics.lean`、`TeachTactics.lean`（零报错、零警告）；
 * 3. 运行 `lean/TeachTacticsCheck.lean` 校验全部教学策略与导出定理，并断言 `#print axioms`
 *    仅依赖 Lean 4 标准内核公理 `{propext, Classical.choice, Quot.sound}`；
 * 4. 统计全部产物 `.olean` 总体积，断言严格小于 10 MiB。
 *
 * 用法：
 *   node scripts/verify-teach-tactics-lean.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveLeanBinary } from './verify-nng-lean.mjs';

export const ALLOWED_AXIOMS = new Set(['propext', 'Classical.choice', 'Quot.sound']);
export const MAX_OLEAN_BYTES = 10 * 1024 * 1024; // 10 MiB

export const TEACH_TACTICS_MODULES = [
  { source: 'lean/TeachTactics/BasicSet.lean', olean: 'TeachTactics/BasicSet.olean' },
  {
    source: 'lean/TeachTactics/BasicNumberTheory.lean',
    olean: 'TeachTactics/BasicNumberTheory.olean',
  },
  { source: 'lean/TeachTactics/Tactics.lean', olean: 'TeachTactics/Tactics.olean' },
  { source: 'lean/TeachTactics.lean', olean: 'TeachTactics.olean' },
];

const FORBIDDEN_PATTERNS = [
  { name: 'external import', regex: /^\s*import\s+(Mathlib|Std|Batteries)\b/m },
  { name: 'sorry', regex: /\bsorry\b/ },
  { name: 'admit', regex: /\badmit\b/ },
  { name: 'axiom', regex: /^\s*axiom\b/m },
  { name: 'unsafe', regex: /^\s*unsafe\b/m },
  { name: 'native_decide', regex: /\bnative_decide\b/ },
];

export function stripLeanComments(src) {
  return src.replace(/\/-[\s\S]*?-\//g, '').replace(/--.*$/gm, '');
}

export function auditSourceText(src, label) {
  const stripped = stripLeanComments(src);
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.regex.test(stripped)) {
      throw new Error(`静态审计失败：${label} 命中禁用模式 "${rule.name}"`);
    }
  }
}

export function parsePrintAxioms(output) {
  const results = [];
  const lineRegex =
    /^'([^']+)'\s+(?:depends on axioms:\s*\[([^\]]*)\]|does not depend on any axioms)$/gm;
  let match;
  while ((match = lineRegex.exec(output)) !== null) {
    const name = match[1];
    const axioms = match[2]
      ? match[2]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    results.push({ name, axioms });
  }
  return results;
}

export function findAxiomViolations(entries) {
  const violations = [];
  for (const entry of entries) {
    const bad = entry.axioms.filter((ax) => !ALLOWED_AXIOMS.has(ax));
    if (bad.length > 0) {
      violations.push(`${entry.name}: [${bad.join(', ')}]`);
    }
  }
  return violations;
}

export function formatBytes(bytes) {
  const kib = (bytes / 1024).toFixed(1);
  const mib = (bytes / (1024 * 1024)).toFixed(3);
  return `${bytes} B (${kib} KiB / ${mib} MiB)`;
}

function resolveLean436() {
  try {
    const ver = execFileSync('lean', ['+leanprover/lean4:v4.36.0', '--version'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    if (ver.includes('4.36.0')) {
      return { bin: 'lean', prefixArgs: ['+leanprover/lean4:v4.36.0'] };
    }
  } catch {
    // fallback to resolveLeanBinary
  }
  return { bin: resolveLeanBinary(), prefixArgs: [] };
}

function main() {
  const repoRoot = resolve(process.cwd());
  const checkPath = join(repoRoot, 'lean', 'TeachTacticsCheck.lean');

  for (const mod of TEACH_TACTICS_MODULES) {
    const fullPath = join(repoRoot, mod.source);
    auditSourceText(readFileSync(fullPath, 'utf8'), mod.source);
  }
  auditSourceText(readFileSync(checkPath, 'utf8'), 'lean/TeachTacticsCheck.lean');

  const { bin, prefixArgs } = resolveLean436();
  const tempDir = mkdtempSync(join(tmpdir(), 'qedium-teach-tactics-'));
  const leanPathEnv = process.env.LEAN_PATH ? `${tempDir}:${process.env.LEAN_PATH}` : tempDir;

  try {
    let totalOleanBytes = 0;
    const perModule = [];

    for (const mod of TEACH_TACTICS_MODULES) {
      const srcPath = join(repoRoot, mod.source);
      const oleanPath = join(tempDir, mod.olean);
      mkdirSync(dirname(oleanPath), { recursive: true });
      const compileOut = execFileSync(bin, [...prefixArgs, '-o', oleanPath, srcPath], {
        encoding: 'utf8',
        env: { ...process.env, LEAN_PATH: leanPathEnv },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      if (compileOut.trim().length > 0) {
        throw new Error(`${mod.source} 产生非预期输出/警告：\n${compileOut}`);
      }
      const size = statSync(oleanPath).size;
      totalOleanBytes += size;
      perModule.push({ olean: mod.olean, size });
    }

    if (totalOleanBytes >= MAX_OLEAN_BYTES) {
      throw new Error(
        `TeachTactics .olean 总体积超出 10 MiB 上限：${formatBytes(totalOleanBytes)}`,
      );
    }

    const checkOut = execFileSync(bin, [...prefixArgs, checkPath], {
      encoding: 'utf8',
      env: { ...process.env, LEAN_PATH: leanPathEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const parsed = parsePrintAxioms(checkOut);
    if (parsed.length === 0) {
      throw new Error('未解析到任何 `#print axioms` 输出');
    }

    const violations = findAxiomViolations(parsed);
    if (violations.length > 0) {
      throw new Error(`发现非标准公理依赖：\n${violations.join('\n')}`);
    }

    console.log(
      `PASS: ${TEACH_TACTICS_MODULES.length} modules compiled, ${parsed.length} theorems audited, 0 custom axioms, 0 sorry, 0 warnings.`,
    );
    for (const item of perModule) {
      console.log(`  - ${item.olean}: ${formatBytes(item.size)}`);
    }
    console.log(`  Total .olean size: ${formatBytes(totalOleanBytes)} (< 10 MiB limit)`);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main();
}
