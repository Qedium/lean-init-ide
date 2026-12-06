import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { applyAnchoredPatch, countOccurrences, verifyPatchSet } from './patch-lsp/engine.mjs';
import {
  ALL_LSP_PATCHES,
  applyAllLspPatches,
  verifyInstalledLspPatches,
} from './patch-lsp/index.mjs';

const tempDirs = [];
const makeTempDir = (prefix) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
};

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
});

describe('scripts/patch-lsp 锚点补丁引擎', () => {
  it('正常应用补丁并在二次执行时幂等跳过', () => {
    const dir = makeTempDir('patch-engine-');
    writeFileSync(
      path.join(dir, 'sample.js'),
      'function init() {\n  const n = 3;\n  return n;\n}\n',
    );
    const patch = {
      id: 'sample:bump',
      file: 'sample.js',
      label: 'bump n 3 -> 6',
      anchors: ['function init()'],
      from: 'const n = 3;',
      to: 'const n = 6;',
      postAnchors: ['const n = 6;'],
    };

    const first = applyAnchoredPatch(dir, patch, () => {});
    expect(first).toEqual({ id: 'sample:bump', status: 'applied' });
    expect(readFileSync(path.join(dir, 'sample.js'), 'utf8')).toContain('const n = 6;');

    const second = applyAnchoredPatch(dir, patch, () => {});
    expect(second).toEqual({ id: 'sample:bump', status: 'skipped' });

    expect(verifyPatchSet(dir, [patch])).toEqual({ ok: true, checked: 1, failures: [] });
  });

  it('缺少前置锚点时立刻抛出带补丁 ID 的错误', () => {
    const dir = makeTempDir('patch-anchor-');
    writeFileSync(path.join(dir, 'sample.js'), 'const n = 3;\n');
    expect(() =>
      applyAnchoredPatch(
        dir,
        {
          id: 'sample:missing-anchor',
          file: 'sample.js',
          label: 'missing anchor',
          anchors: ['function init()'],
          from: 'const n = 3;',
          to: 'const n = 6;',
        },
        () => {},
      ),
    ).toThrow(/sample:missing-anchor.*missing anchor/);
  });

  it('from 片段出现多次时拒绝模糊替换，防止误改错误位置', () => {
    const dir = makeTempDir('patch-dup-');
    writeFileSync(path.join(dir, 'sample.js'), 'const n = 3;\nconst m = 3;\n');
    expect(countOccurrences('const n = 3;\nconst m = 3;\n', '= 3;')).toBe(2);
    expect(() =>
      applyAnchoredPatch(
        dir,
        {
          id: 'sample:ambiguous',
          file: 'sample.js',
          label: 'ambiguous match',
          from: '= 3;',
          to: '= 6;',
        },
        () => {},
      ),
    ).toThrow(/sample:ambiguous.*found 2 occurrences/);
  });

  it('postAnchors 不满足时在落盘前抛错拦截', () => {
    const dir = makeTempDir('patch-post-');
    writeFileSync(path.join(dir, 'sample.js'), 'const n = 3;\n');
    expect(() =>
      applyAnchoredPatch(
        dir,
        {
          id: 'sample:bad-post',
          file: 'sample.js',
          label: 'bad post anchor',
          from: 'const n = 3;',
          to: 'const n = 6;',
          postAnchors: ['NEVER_THERE'],
        },
        () => {},
      ),
    ).toThrow(/sample:bad-post.*post.*missing anchor/);
    expect(readFileSync(path.join(dir, 'sample.js'), 'utf8')).toBe('const n = 3;\n');
  });
});

describe('scripts/patch-lsp 补丁注册表与独立校验', () => {
  it('全部补丁 ID 唯一且声明完整', () => {
    const ids = ALL_LSP_PATCHES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const patch of ALL_LSP_PATCHES) {
      expect(patch.file).toBeTruthy();
      expect(patch.label).toBeTruthy();
      expect(patch.from).toBeTruthy();
      expect(patch.to).toBeTruthy();
      expect(patch.from).not.toBe(patch.to);
    }
  });

  it('独立校验已安装的 node_modules/@wasm-idle/lsp 全部通过', async () => {
    const installedRoot = path.resolve('node_modules/@wasm-idle/lsp');
    const report = await verifyInstalledLspPatches(installedRoot);
    expect(report).toEqual({
      ok: true,
      checkedPatches: ALL_LSP_PATCHES.length,
      patchFailures: [],
      profileFailures: [],
    });
  });

  it('反向还原上游 1.3.0 后重放模块化补丁，产出与已安装 dist 逐字节一致且幂等', async () => {
    const installedRoot = path.resolve('node_modules/@wasm-idle/lsp');
    const patchFile = path.resolve('patches/@wasm-idle__lsp@1.3.0.patch');
    const workDir = makeTempDir('patch-roundtrip-');
    mkdirSync(path.join(workDir, 'dist'), { recursive: true });
    cpSync(path.join(installedRoot, 'dist'), path.join(workDir, 'dist'), { recursive: true });

    const revert = spawnSync('git', ['-c', 'core.autocrlf=false', 'apply', '-R', patchFile], {
      cwd: workDir,
      encoding: 'utf8',
    });
    expect(revert.status, revert.stderr).toBe(0);

    const first = await applyAllLspPatches(workDir, { logger: () => {} });
    expect(first.applied.length).toBe(ALL_LSP_PATCHES.length);
    expect(first.skipped).toEqual([]);

    const second = await applyAllLspPatches(workDir, { logger: () => {} });
    expect(second.applied).toEqual([]);
    expect(second.skipped.length).toBe(ALL_LSP_PATCHES.length);

    const patchedFiles = [
      'bundledLean4Runtime.js',
      path.join('lean4', 'assets.js'),
      path.join('lean4', 'language-server.js'),
      path.join('lean4', 'runtime-worker.js'),
      path.join('lean4', 'worker.js'),
      'types.d.ts',
    ];
    for (const rel of patchedFiles) {
      const expected = readFileSync(path.join(installedRoot, 'dist', rel), 'utf8').replace(
        /\r\n/g,
        '\n',
      );
      const actual = readFileSync(path.join(workDir, 'dist', rel), 'utf8').replace(/\r\n/g, '\n');
      expect(actual, rel).toBe(expected);
    }
  });
});
