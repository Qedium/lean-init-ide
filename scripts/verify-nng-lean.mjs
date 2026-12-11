#!/usr/bin/env node
/**
 * NNG 全量关卡真 Lean 编译器验证门禁：
 * 遍历全部 NNG 关卡，将每关的 `prelude + starter`（断言含 `sorry` 且可编译通过）与
 * `prelude + solution`（断言零报错、零 `sorry` 警告且通过战术白名单）交由真实 Lean 编译器逐关校验。
 */
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { buildSync } from 'esbuild';

const execFileAsync = promisify(execFile);

/** 判定单个关卡片段（starter 或 solution）的真实 Lean 编译输出是否合规。 */
export const evaluateLevelCompilationResult = (
  slug,
  kind,
  { exitCode, stdout = '', stderr = '', source = '' },
) => {
  const combined = `${stdout}\n${stderr}`.trim();
  const firstError =
    combined
      .split(/\r?\n/)
      .find((line) => /\berror:|invalid atom|unknown identifier|type mismatch/i.test(line)) ??
    combined.split(/\r?\n/)[0] ??
    '';

  if (kind === 'starter') {
    if (!/\bsorry\b/.test(source)) {
      return { ok: false, reason: `${slug} [starter]: 骨架代码缺少 sorry` };
    }
    if (exitCode !== 0) {
      return { ok: false, reason: `${slug} [starter]: Lean 编译失败 (${firstError})` };
    }
    return { ok: true };
  }

  if (/\bsorry\b/.test(source)) {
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
  return { ok: true };
};

/** 定位本地或 CI 中的 Lean 4.36.0 可执行文件。 */
export const resolveLeanBinary = () => {
  const envBin = (process.env.LEAN_BIN ?? '').trim();
  if (envBin) {
    if (!existsSync(envBin)) {
      throw new Error(`LEAN_BIN 指向的可执行文件不存在：${envBin}`);
    }
    return envBin;
  }

  try {
    const elanBin = execFileSync('elan', ['which', 'lean'], {
      env: {
        ...process.env,
        ELAN_TOOLCHAIN: process.env.ELAN_TOOLCHAIN || 'leanprover/lean4:v4.36.0',
      },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5_000,
    }).trim();
    if (elanBin && existsSync(elanBin)) return elanBin;
  } catch {
    // 回退到 PATH 中的 lean
  }

  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    const found = execFileSync(cmd, ['lean'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 5_000,
    })
      .trim()
      .split(/\r?\n/)[0];
    if (found && existsSync(found)) return found;
  } catch {
    // 找不到时由下方统一抛错
  }

  throw new Error(
    '未找到真实 Lean 编译器：请设置 LEAN_BIN 或通过 elan 安装 leanprover/lean4:v4.36.0',
  );
};

const compileLeanFile = async (leanBin, filePath) => {
  try {
    const { stdout, stderr } = await execFileAsync(leanBin, [filePath], {
      encoding: 'utf8',
      timeout: 15_000,
    });
    return { exitCode: 0, stdout, stderr };
  } catch (err) {
    const execErr = err;
    const stdout = String(execErr?.stdout ?? '');
    const stderr = String(
      execErr?.stderr ?? (execErr?.killed ? 'TIMEOUT' : (execErr?.message ?? '')),
    );
    const exitCode = typeof execErr?.code === 'number' ? execErr.code : 1;
    return { exitCode, stdout, stderr };
  }
};

const main = async () => {
  const leanBin = resolveLeanBinary();
  const repoRoot = resolve(process.cwd());
  const bundled = buildSync({
    stdin: {
      contents:
        "export * from './src/games/nng-levels.ts'; export * from './src/games/nng-validator.ts';",
      resolveDir: repoRoot,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  }).outputFiles[0].text;

  const tempDir = mkdtempSync(join(tmpdir(), 'verify-nng-lean-'));
  try {
    const bundlePath = join(tempDir, 'nng-bundle.mjs');
    writeFileSync(bundlePath, bundled);
    const { NNG_LEVELS, buildLevelPrelude, validateNngProof } = await import(
      pathToFileURL(bundlePath).href
    );

    const concurrency = Math.max(
      1,
      Math.min(16, Number(process.env.LEAN_VERIFY_CONCURRENCY ?? 8) || 8),
    );
    const starterFailures = [];
    const solutionFailures = [];
    const whitelistFailures = [];

    let cursor = 0;
    const worker = async () => {
      while (cursor < NNG_LEVELS.length) {
        const level = NNG_LEVELS[cursor];
        cursor += 1;
        const prelude = buildLevelPrelude(level.slug);

        for (const lang of ['zh', 'en']) {
          const verdict = validateNngProof(level, level.solution[lang], [], lang);
          if (!verdict.ok) {
            whitelistFailures.push(`${level.slug} [${lang}]: ${verdict.reason}`);
          }
        }

        const starterSource = `${prelude}\n${level.starter.zh}\n`;
        const starterFile = join(tempDir, `${level.slug}_starter.lean`);
        writeFileSync(starterFile, starterSource);
        const starterRun = await compileLeanFile(leanBin, starterFile);
        const starterVerdict = evaluateLevelCompilationResult(level.slug, 'starter', {
          ...starterRun,
          source: level.starter.zh,
        });
        if (!starterVerdict.ok) starterFailures.push(starterVerdict.reason);

        const solSource = `${prelude}\n${level.solution.zh}\n`;
        const solFile = join(tempDir, `${level.slug}_sol.lean`);
        writeFileSync(solFile, solSource);
        const solRun = await compileLeanFile(leanBin, solFile);
        const solVerdict = evaluateLevelCompilationResult(level.slug, 'solution', {
          ...solRun,
          source: level.solution.zh,
        });
        if (!solVerdict.ok) solutionFailures.push(solVerdict.reason);
      }
    };

    await Promise.all(Array.from({ length: concurrency }, worker));

    const total = NNG_LEVELS.length;
    console.log(`Lean 编译器：${leanBin}`);
    console.log(
      `NNG 全量真 Lean 编译校验（${total} 关）：starter 通过 ${total - starterFailures.length}/${total}，` +
        `solution 通过 ${total - solutionFailures.length}/${total}，` +
        `战术白名单通过 ${total * 2 - whitelistFailures.length}/${total * 2}`,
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
