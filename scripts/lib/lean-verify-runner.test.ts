// @vitest-environment node
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ALLOWED_AXIOMS,
  DEFAULT_CONCURRENCY,
  MAX_CONCURRENCY,
  bundleTsModuleToTemp,
  compileLeanFile,
  extractFirstLeanError,
  findAxiomViolations,
  findLeanWarningLine,
  loadTsModule,
  parseLeanVerifierArgs,
  parsePrintAxioms,
  resolveConcurrency,
  resolveLeanBinary,
  runConcurrentTasks,
} from './lean-verify-runner.ts';

const tempDirs: string[] = [];
const makeTempDir = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('lean-verify-runner shared utilities', () => {
  it('parses #print axioms output and flags non-standard axioms', () => {
    expect(ALLOWED_AXIOMS).toEqual(new Set(['propext', 'Classical.choice', 'Quot.sound']));
    const parsed = parsePrintAxioms(
      [
        "'thm_a' depends on axioms: [propext, Quot.sound]",
        "'thm_b' does not depend on any axioms",
        "'thm_c' depends on axioms: [propext, sorryAx]",
      ].join('\n'),
    );
    expect(parsed).toEqual([
      { name: 'thm_a', axioms: ['propext', 'Quot.sound'] },
      { name: 'thm_b', axioms: [] },
      { name: 'thm_c', axioms: ['propext', 'sorryAx'] },
    ]);
    expect(findAxiomViolations(parsed)).toEqual(['thm_c: [sorryAx]']);
    expect(findAxiomViolations(parsed, [...ALLOWED_AXIOMS, 'sorryAx'])).toEqual([]);
  });

  it('parses CRLF and CR #print axioms output from Windows Lean binaries', () => {
    const crlfOutput =
      [
        "'thm_single' depends on axioms: [propext]",
        "'thm_multi' depends on axioms: [propext, Classical.choice, Quot.sound]",
        "'thm_bad' depends on axioms: [propext, sorryAx]",
        "'thm_none' does not depend on any axioms",
      ].join('\r\n') + '\r\n';
    const parsed = parsePrintAxioms(crlfOutput);
    expect(parsed).toEqual([
      { name: 'thm_single', axioms: ['propext'] },
      { name: 'thm_multi', axioms: ['propext', 'Classical.choice', 'Quot.sound'] },
      { name: 'thm_bad', axioms: ['propext', 'sorryAx'] },
      { name: 'thm_none', axioms: [] },
    ]);
    expect(findAxiomViolations(parsed)).toEqual(['thm_bad: [sorryAx]']);

    const crOnlyOutput =
      "'thm_cr' depends on axioms: [propext]\r'thm_cr_none' does not depend on any axioms\r";
    expect(parsePrintAxioms(crOnlyOutput)).toEqual([
      { name: 'thm_cr', axioms: ['propext'] },
      { name: 'thm_cr_none', axioms: [] },
    ]);
  });

  it('extracts the first Lean error diagnostic line', () => {
    expect(
      extractFirstLeanError(
        'info: loading\nfoo.lean:3:2: error: type mismatch\nfoo.lean:9:1: error: second',
      ),
    ).toBe('foo.lean:3:2: error: type mismatch');
    expect(extractFirstLeanError('first line only\nsecond line')).toBe('first line only');
    expect(extractFirstLeanError('')).toBe('');
  });

  it('finds Lean warning lines in bare and file:line:col formats', () => {
    expect(findLeanWarningLine("foo.lean:3:4: warning: unused variable 'x'\n")).toBe(
      "foo.lean:3:4: warning: unused variable 'x'",
    );
    expect(findLeanWarningLine('info: loading\nwarning: declaration uses sorry')).toBe(
      'warning: declaration uses sorry',
    );
    expect(findLeanWarningLine('foo.lean:1:0: error: type mismatch')).toBeUndefined();
    expect(
      findLeanWarningLine(
        "foo.lean:1:0: warning: declaration uses 'sorry'\nfoo.lean:2:0: warning: unused variable",
        /sorry/i,
      ),
    ).toBe('foo.lean:2:0: warning: unused variable');
  });

  it('parses common verifier CLI flags alongside script-specific flags', () => {
    const options = parseLeanVerifierArgs(
      [
        '--json',
        '--json=/tmp/out.json',
        '--lean=/usr/local/bin/lean',
        '--concurrency=4',
        '--filter=logic',
        '--game=logic',
        '--world=w1',
        '--init-only',
        '--ignored=1',
      ],
      {
        defaults: { game: '', world: '', includeStd: true },
        valueFlags: ['game', 'world'],
        booleanFlags: { '--init-only': { key: 'includeStd', value: false } },
      },
    );
    expect(options).toEqual({
      jsonStdout: true,
      jsonPath: '/tmp/out.json',
      lean: '/usr/local/bin/lean',
      concurrency: 4,
      filter: 'logic',
      game: 'logic',
      world: 'w1',
      includeStd: false,
    });
  });

  it('clamps concurrency and executes tasks with bounded parallelism', async () => {
    expect(resolveConcurrency(undefined, undefined)).toBe(DEFAULT_CONCURRENCY);
    expect(resolveConcurrency(undefined, '6')).toBe(6);
    expect(resolveConcurrency(0, '6')).toBe(DEFAULT_CONCURRENCY);
    expect(resolveConcurrency(99, '6')).toBe(MAX_CONCURRENCY);
    expect(resolveConcurrency('invalid', 'bad')).toBe(DEFAULT_CONCURRENCY);

    let active = 0;
    let peak = 0;
    const seen: number[] = [];
    await runConcurrentTasks(
      ['a', 'b', 'c', 'd', 'e'],
      async (_item, index) => {
        active += 1;
        peak = Math.max(peak, active);
        seen.push(index);
        await new Promise((r) => globalThis.setTimeout(r, 10));
        active -= 1;
      },
      { concurrency: 2 },
    );
    expect(peak).toBeLessThanOrEqual(2);
    expect(seen.sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4]);

    await runConcurrentTasks([], async () => {
      throw new Error('should not run');
    });
  });

  it('resolves LEAN_BIN when set and fails loudly when missing', () => {
    const previous = process.env.LEAN_BIN;
    try {
      const dir = makeTempDir('lean-verify-bin-');
      const fakeBin = join(dir, 'lean');
      writeFileSync(fakeBin, '#!/bin/sh\nexit 0\n');
      chmodSync(fakeBin, 0o755);
      process.env.LEAN_BIN = fakeBin;
      expect(resolveLeanBinary()).toBe(fakeBin);

      process.env.LEAN_BIN = join(dir, 'does-not-exist');
      expect(() => resolveLeanBinary()).toThrow(/LEAN_BIN/);
    } finally {
      if (previous === undefined) delete process.env.LEAN_BIN;
      else process.env.LEAN_BIN = previous;
    }
  });

  it('compiles a target file and normalizes zero/non-zero results', async () => {
    const dir = makeTempDir('lean-verify-compile-');
    const okScript = join(dir, 'ok-lean.sh');
    writeFileSync(okScript, '#!/bin/sh\necho "compiled:$1"\n');
    chmodSync(okScript, 0o755);

    const failScript = join(dir, 'fail-lean.sh');
    writeFileSync(failScript, '#!/bin/sh\necho "boom" >&2\nexit 2\n');
    chmodSync(failScript, 0o755);

    const target = join(dir, 'sample.lean');
    writeFileSync(target, 'theorem t : True := trivial\n');

    const okRes = await compileLeanFile(okScript, target, { timeoutMs: 5_000 });
    expect(okRes.exitCode).toBe(0);
    expect(okRes.stdout).toContain(`compiled:${target}`);

    const failRes = await compileLeanFile(failScript, target, { timeoutMs: 5_000 });
    expect(failRes.exitCode).toBe(2);
    expect(failRes.stderr).toContain('boom');
  });

  it('bundles and dynamically loads inline TypeScript modules into tempDir', async () => {
    const dir = makeTempDir('lean-verify-bundle-');
    const srcFile = join(dir, 'fixture.ts');
    writeFileSync(srcFile, 'export const greet = (name: string): string => `hi:${name}`;\n');

    const bundlePath = bundleTsModuleToTemp(dir, "export { greet } from './fixture.ts';", {
      resolveDir: dir,
      fileName: 'fixture-bundle.mjs',
    });
    expect(bundlePath).toBe(join(dir, 'fixture-bundle.mjs'));

    const mod = await loadTsModule<{ greet: (name: string) => string }>(
      dir,
      "export { greet } from './fixture.ts';",
      {
        resolveDir: dir,
        fileName: 'fixture-bundle-2.mjs',
      },
    );
    expect(mod.greet('lean')).toBe('hi:lean');
  });
});
