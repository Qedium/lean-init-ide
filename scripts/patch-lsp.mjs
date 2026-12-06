import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { applyAllLspPatches, verifyInstalledLspPatches } from './patch-lsp/index.mjs';

/**
 * 把运行时补丁应用到 @wasm-idle/lsp 包目录，用于生成 pnpm patch；
 * 或使用 `--verify` 对已安装的 node_modules/@wasm-idle/lsp 做独立补丁校验。
 *
 * 用法：
 *   node scripts/patch-lsp.mjs <package-root>
 *   node scripts/patch-lsp.mjs --verify [package-root]
 */
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultInstalledRoot = path.join(repoRoot, 'node_modules', '@wasm-idle', 'lsp');

const main = async () => {
  const args = process.argv.slice(2);
  if (args.includes('--verify')) {
    const target = args.find((arg) => arg !== '--verify') ?? defaultInstalledRoot;
    const report = await verifyInstalledLspPatches(target);
    if (!report.ok) {
      for (const f of report.patchFailures) {
        console.error(`lsp patch verify FAILED [${f.id}] (${f.file}): ${f.reason}`);
      }
      for (const f of report.profileFailures) {
        console.error(`lsp profile verify FAILED: ${f}`);
      }
      process.exit(1);
    }
    console.log(
      `lsp patch verify OK: ${report.checkedPatches} anchored patches + runtime profile aligned.`,
    );
    return;
  }

  const packageRoot = args[0];
  if (!packageRoot) {
    throw new Error('usage: node scripts/patch-lsp.mjs <package-root> | --verify [package-root]');
  }
  await applyAllLspPatches(packageRoot);
};

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main();
}
