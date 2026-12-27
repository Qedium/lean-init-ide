/**
 * Shared runner utilities for `scripts/verify-*-lean.mjs`:
 * - Lean 4 binary resolution (`resolveLeanBinary`)
 * - Axiom output parsing and allowlist checks (`parsePrintAxioms`, `findAxiomViolations`)
 * - Lean file compilation wrapper (`compileLeanFile`)
 * - esbuild TS-to-temp-ESM bundling and dynamic import (`bundleTsModuleToTemp`, `loadTsModule`)
 * - Common CLI argument parsing (`parseLeanVerifierArgs`)
 * - Bounded concurrency runner (`resolveConcurrency`, `runConcurrentTasks`)
 */
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { buildSync } from 'esbuild';

const execFileAsync = promisify(execFile);

export const ALLOWED_AXIOMS = new Set(['propext', 'Classical.choice', 'Quot.sound']);
export const DEFAULT_CONCURRENCY = 8;
export const MAX_CONCURRENCY = 16;

/** Extract the first Lean diagnostic error line from combined stdout/stderr. */
export const extractFirstLeanError = (combined) =>
  String(combined ?? '')
    .split(/\r?\n/)
    .find((line) => /\berror:|invalid atom|unknown identifier|type mismatch/i.test(line)) ??
  String(combined ?? '').split(/\r?\n/)[0] ??
  '';

/**
 * Extract the first Lean `warning:` diagnostic line from combined stdout/stderr.
 * Matches both bare `warning: ...` and `<file>:<line>:<col>: warning: ...` forms;
 * pass an optional `exclude` regex (e.g. `/sorry/i`) to ignore matching lines.
 */
export const findLeanWarningLine = (combined, exclude) =>
  String(combined ?? '')
    .split(/\r?\n/)
    .find(
      (line) =>
        /^\s*(?:.+:\d+:\d+:\s*)?warning:/i.test(line) &&
        !(exclude instanceof RegExp && exclude.test(line)),
    );

/** Parse Lean `#print axioms` output lines into `{ name, axioms }` entries. */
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

/** Return formatted violations for entries referencing axioms outside `allowedAxioms`. */
export function findAxiomViolations(entries, allowedAxioms = ALLOWED_AXIOMS) {
  const allowed =
    allowedAxioms instanceof Set ? allowedAxioms : new Set(allowedAxioms ?? ALLOWED_AXIOMS);
  const violations = [];
  for (const entry of entries) {
    const bad = entry.axioms.filter((ax) => !allowed.has(ax));
    if (bad.length > 0) {
      violations.push(`${entry.name}: [${bad.join(', ')}]`);
    }
  }
  return violations;
}

/** Locate the local or CI Lean 4.36.0 executable. */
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

/** Run `lean <filePath>` with timeout and normalized `{ exitCode, stdout, stderr }` result. */
export const compileLeanFile = async (leanBin, filePath, options = {}) => {
  const timeout = options.timeoutMs ?? options.timeout ?? 20_000;
  try {
    const { stdout, stderr } = await execFileAsync(leanBin, [filePath], {
      encoding: 'utf8',
      timeout,
      env: options.env,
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

/** Bundle inline TypeScript entry code into a temporary ESM file inside `tempDir`. */
export const bundleTsModuleToTemp = (tempDir, contents, options = {}) => {
  const resolveDir = options.resolveDir ?? resolve(process.cwd());
  const fileName = options.fileName ?? 'bundle.mjs';
  const bundled = buildSync({
    stdin: {
      contents,
      resolveDir,
      loader: 'ts',
    },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
  }).outputFiles[0].text;
  const bundlePath = join(tempDir, fileName);
  writeFileSync(bundlePath, bundled);
  return bundlePath;
};

/** Bundle and dynamically import a TypeScript entry snippet using `tempDir` for the artifact. */
export const loadTsModule = async (tempDir, contents, options = {}) => {
  const bundlePath = bundleTsModuleToTemp(tempDir, contents, options);
  return import(pathToFileURL(bundlePath).href);
};

/**
 * Parse common Lean verifier CLI flags (`--json`, `--json=<path>`, `--lean=<path>`,
 * `--concurrency=<n>`, `--filter=<pattern>`) plus optional script-specific flags.
 */
export const parseLeanVerifierArgs = (argv, config = {}) => {
  const valueFlags = new Set(config.valueFlags ?? []);
  const booleanFlags = config.booleanFlags ?? {};
  const options = {
    jsonPath: '',
    jsonStdout: false,
    ...(config.defaults ?? {}),
  };

  for (const arg of argv) {
    if (arg === '--json') {
      options.jsonStdout = true;
    } else if (arg.startsWith('--json=')) {
      options.jsonPath = arg.slice('--json='.length);
    } else if (arg.startsWith('--lean=')) {
      options.lean = arg.slice('--lean='.length);
    } else if (arg.startsWith('--concurrency=')) {
      options.concurrency = Number(arg.slice('--concurrency='.length));
    } else if (arg.startsWith('--filter=')) {
      options.filter = arg.slice('--filter='.length);
    } else if (arg in booleanFlags) {
      const mapping = booleanFlags[arg];
      if (typeof mapping === 'function') mapping(options);
      else options[mapping.key] = mapping.value;
    } else {
      const eqIndex = arg.indexOf('=');
      if (arg.startsWith('--') && eqIndex > 2) {
        const key = arg.slice(2, eqIndex);
        if (valueFlags.has(key)) {
          options[key] = arg.slice(eqIndex + 1);
        }
      }
    }
  }

  return options;
};

/** Clamp concurrency to `[1, MAX_CONCURRENCY]` from CLI override or environment variable. */
export const resolveConcurrency = (
  override,
  envValue = process.env.LEAN_VERIFY_CONCURRENCY,
  defaultValue = DEFAULT_CONCURRENCY,
) => {
  const raw = override !== undefined && override !== null ? override : (envValue ?? defaultValue);
  const parsed = Number(raw);
  const safe = Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : defaultValue;
  return Math.max(1, Math.min(MAX_CONCURRENCY, safe));
};

/** Execute `worker(item, index)` over `items` using a bounded cursor-based worker pool. */
export const runConcurrentTasks = async (items, worker, options = {}) => {
  const concurrency = resolveConcurrency(
    options.concurrency,
    options.envValue,
    options.defaultConcurrency,
  );
  let cursor = 0;
  const runWorker = async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await worker(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runWorker));
};
