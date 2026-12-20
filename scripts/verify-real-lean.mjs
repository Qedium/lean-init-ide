#!/usr/bin/env node
/**
 * 纯 Init 零公理实数模块（`lean/InitReal.lean`）真 Lean 4.36.0 编译与公理审计门禁：
 * 1. 静态检查零 `import Mathlib` / `Std` / `Batteries`、零 `sorry` / `admit` / `axiom` / `unsafe` / `native_decide`；
 * 2. 使用 Lean 4.36.0 编译 `lean/InitReal.lean`（零报错、零警告）；
 * 3. 运行 `lean/InitRealCheck.lean` 校验 `AxiomaticReal` API 兼容性与全量 `#print axioms`，
 *    断言每条导出定理仅依赖标准内核公理 `{propext, Classical.choice, Quot.sound}`。
 *
 * 用法：
 *   node scripts/verify-real-lean.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { resolveLeanBinary } from './verify-nng-lean.mjs';

const ALLOWED_AXIOMS = new Set(['propext', 'Classical.choice', 'Quot.sound']);
const FORBIDDEN_PATTERNS = [
  { name: 'external import', regex: /^\s*import\s+(Mathlib|Std|Batteries)\b/m },
  { name: 'sorry', regex: /\bsorry\b/ },
  { name: 'admit', regex: /\badmit\b/ },
  { name: 'axiom', regex: /^\s*axiom\b/m },
  { name: 'unsafe', regex: /^\s*unsafe\b/m },
  { name: 'native_decide', regex: /\bnative_decide\b/ },
];

const repoRoot = resolve(process.cwd());
const initRealPath = join(repoRoot, 'lean', 'InitReal.lean');
const checkPath = join(repoRoot, 'lean', 'InitRealCheck.lean');

function runStaticAudit(filePath) {
  const src = readFileSync(filePath, 'utf8');
  // 剥离块注释与行注释，避免注释里的说明文字误报
  const stripped = src.replace(/\/-[\s\S]*?-\//g, '').replace(/--.*$/gm, '');
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.regex.test(stripped)) {
      throw new Error(`静态审计失败：${filePath} 命中禁用模式 "${rule.name}"`);
    }
  }
}

function parsePrintAxioms(output) {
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
  runStaticAudit(initRealPath);
  const { bin, prefixArgs } = resolveLean436();
  const tempDir = mkdtempSync(join(tmpdir(), 'qedium-init-real-'));

  try {
    const oleanPath = join(tempDir, 'InitReal.olean');
    const compileOut = execFileSync(bin, [...prefixArgs, '-o', oleanPath, initRealPath], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    if (compileOut.trim().length > 0) {
      throw new Error(`lean/InitReal.lean 产生非预期输出/警告：\n${compileOut}`);
    }

    const leanPathEnv = process.env.LEAN_PATH ? `${tempDir}:${process.env.LEAN_PATH}` : tempDir;
    const checkOut = execFileSync(bin, [...prefixArgs, checkPath], {
      encoding: 'utf8',
      env: { ...process.env, LEAN_PATH: leanPathEnv },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const parsed = parsePrintAxioms(checkOut);
    if (parsed.length === 0) {
      throw new Error('未解析到任何 `#print axioms` 输出');
    }

    const violations = [];
    for (const entry of parsed) {
      const bad = entry.axioms.filter((ax) => !ALLOWED_AXIOMS.has(ax));
      if (bad.length > 0) {
        violations.push(`${entry.name}: [${bad.join(', ')}]`);
      }
    }
    if (violations.length > 0) {
      throw new Error(`发现非标准公理依赖：\n${violations.join('\n')}`);
    }

    console.log(`PASS: ${parsed.length} theorems audited, 0 custom axioms, 0 sorry, 0 warnings.`);
    console.log(checkOut.trim());
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

main();
