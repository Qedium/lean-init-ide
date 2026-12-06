import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/**
 * 统计精确子串在源文本中的出现次数（非重叠）。
 */
export const countOccurrences = (source, needle) => {
  if (!needle) return 0;
  let count = 0;
  let index = 0;
  while (true) {
    const found = source.indexOf(needle, index);
    if (found === -1) return count;
    count += 1;
    index = found + needle.length;
  }
};

/**
 * 断言文本中必须包含给定锚点集合，缺失即抛出带补丁 ID 的诊断错误。
 */
const assertAnchors = (source, anchors, { id, target, phase }) => {
  if (!anchors?.length) return;
  const missing = anchors.filter((anchor) => !source.includes(anchor));
  if (missing.length > 0) {
    throw new Error(
      `lsp patch [${id}] (${phase}) missing anchor(s) in ${target}: ${missing.map((a) => JSON.stringify(a)).join(', ')}`,
    );
  }
};

/**
 * 对单个文件应用带锚点与唯一性断言的字符串补丁。
 *
 * 契约：
 * 1. 若 `to` 已存在且全部 `postAnchors` 满足，视为幂等跳过；
 * 2. 否则必须先满足所有前置 `anchors`，且 `from` 在目标文件中**恰好出现 1 次**；
 * 3. 写入后立即验证 `postAnchors`，杜绝上游升级后补丁错位或静默失效。
 */
export const applyAnchoredPatch = (distRoot, patch, logger = console.log) => {
  const target = path.join(distRoot, patch.file);
  const source = readFileSync(target, 'utf8');

  if (source.includes(patch.to)) {
    assertAnchors(source, patch.postAnchors, { id: patch.id, target, phase: 'post-idempotent' });
    logger(`lsp patch: [${patch.id}] ${patch.label} (already applied)`);
    return { id: patch.id, status: 'skipped' };
  }

  assertAnchors(source, patch.anchors, { id: patch.id, target, phase: 'pre' });

  const hits = countOccurrences(source, patch.from);
  if (hits === 0) {
    throw new Error(
      `lsp patch [${patch.id}]: expected exact snippet not found in ${target}. The package version changed; update the patch.`,
    );
  }
  if (hits > 1) {
    throw new Error(
      `lsp patch [${patch.id}]: expected unique snippet in ${target}, found ${hits} occurrences; tighten the anchor context.`,
    );
  }

  const next = source.replace(patch.from, () => patch.to);
  assertAnchors(next, patch.postAnchors, { id: patch.id, target, phase: 'post' });
  writeFileSync(target, next);
  logger(`lsp patch: [${patch.id}] ${patch.label}`);
  return { id: patch.id, status: 'applied' };
};

/**
 * 按声明顺序执行一组锚点补丁。
 */
export const applyPatchSet = (distRoot, patches, { logger = console.log } = {}) => {
  const applied = [];
  const skipped = [];
  for (const patch of patches) {
    const res = applyAnchoredPatch(distRoot, patch, logger);
    if (res.status === 'applied') applied.push(res.id);
    else skipped.push(res.id);
  }
  return { applied, skipped };
};

/**
 * 独立校验已打好补丁的 dist 目录：确认每条补丁的最终片段与 `postAnchors` 全部存在。
 */
export const verifyPatchSet = (distRoot, patches) => {
  const failures = [];
  for (const patch of patches) {
    const target = path.join(distRoot, patch.file);
    let source;
    try {
      source = readFileSync(target, 'utf8');
    } catch (error) {
      failures.push({
        id: patch.id,
        file: patch.file,
        reason: `无法读取文件：${error instanceof Error ? error.message : String(error)}`,
      });
      continue;
    }

    if (!source.includes(patch.to)) {
      failures.push({
        id: patch.id,
        file: patch.file,
        reason: `未检测到已应用的补丁片段（${patch.label}）`,
      });
      continue;
    }

    for (const anchor of patch.postAnchors ?? []) {
      if (!source.includes(anchor)) {
        failures.push({
          id: patch.id,
          file: patch.file,
          reason: `缺少应用后锚点：${JSON.stringify(anchor)}`,
        });
      }
    }
  }
  return {
    ok: failures.length === 0,
    checked: patches.length,
    failures,
  };
};
