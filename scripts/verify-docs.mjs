#!/usr/bin/env node
/**
 * Docs-as-Code 不变量门禁（零外部依赖，Node 24 原生执行；严格二元判定，不发 warn 噪声）：
 * 1. 断链与仓内幽灵路径拦截（排除 docs/archive 与构建期临时目录）；
 * 2. 幽灵 pnpm run <cmd> 命令拦截；
 * 3. 工作流列表（.github/workflows <-> docs/CI.md）、Lean 版本与课时总数 SSOT 强同步；
 * 4. docs 定位头校验（首个 H2 之前或前 25 行内）；
 * 5. 已废弃过期表述与旧组织名黑名单拦截；
 * 6. README / CONTRIBUTING / AGENTS / ISSUE_TEMPLATE 与 Discussions 入口强联动（双语对齐 + 拦截已关闭/已迁移工单回流）。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  PERF_BASELINE_PATH,
  PERF_DOCS,
  extractManagedBlock,
  renderPerfFactsBlock,
  validatePerfBaseline,
} from './sync-perf-docs.mjs';

const DOC_HEADER_MIN_LINES = 25;

const GENERATED_PREFIXES = ['dist/', 'coverage/', 'work/', 'public/sw.js', 'public/wasm-lean4/'];

const REPO_PATH_PREFIX = /^(?:\.github|src|scripts|functions|config|public|docs|patches)\//;

const STALE_PHRASES = [
  // 组织已从 lean-online 重命名为 Qedium，旧链接回流会命中此条。
  'lean-online',
  'spike/std-batteries',
  '课程内容只能落在 Init 范围内',
  '尚未合并到主工作流；生产默认只加载 Init',
  '默认仍只加载 Init',
  '单次加载 36 个分片',
  'wasm32 4.35',
  '4.35 的对象 key',
  'Technical docs are currently in Chinese',
  '约 75MB',
  '~75 MB',
  '5.7MB',
  '5.7 MB',
  '183 个模块',
  '183 modules',
  '26 个分片请求',
  '11 个资产',
  '11 assets',
  '34 个请求',
  '34 requests',
];

const DOC_HEADER_MARKERS = {
  zh: ['**何时读我**', '**单一事实来源**', '**维护边界**'],
  en: ['**Read this when**', '**Single source of truth**', '**Maintenance boundary**'],
};

/** README 与文档索引需要与运行时版本、课时总数保持同步的文件。 */
const SYNC_DOCS = ['README.md', 'README.zh-CN.md', 'docs/README.md', 'docs/README.en.md'];

const stripCodeFences = (markdown) => markdown.replace(/```[\s\S]*?```/g, '');

const collectSubAgents = (dir, out) => {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      collectSubAgents(full, out);
    } else if (entry.name === 'AGENTS.md') {
      out.push(full);
    }
  }
};

/** 已关闭或已迁移到 Discussions 的历史 Issue / Discussion，禁止在公开入口文档与模板中继续作为开放入口引用。 */
const FORBIDDEN_CLOSED_COMMUNITY_REFS = [
  'https://github.com/Qedium/lean-init-ide/issues/76',
  'https://github.com/Qedium/lean-init-ide/issues/77',
  'https://github.com/Qedium/lean-init-ide/issues/96',
  'https://github.com/Qedium/lean-init-ide/issues/97',
  'https://github.com/Qedium/lean4-wasm/issues/7',
  'https://github.com/Qedium/lean-init-ide/discussions/81',
  'https://github.com/Qedium/lean-init-ide/discussions/84',
];

const ROADMAP_DISCUSSION_URL = 'https://github.com/Qedium/lean-init-ide/discussions/74';

const COMMUNITY_ENTRY_DOCS = [
  'README.md',
  'README.zh-CN.md',
  'CONTRIBUTING.md',
  'CONTRIBUTING.en.md',
];

const COMMUNITY_BILINGUAL_PAIRS = [
  ['README.md', 'README.zh-CN.md'],
  ['CONTRIBUTING.md', 'CONTRIBUTING.en.md'],
];

/** 收集受 Docs-as-Code 校验的活文档（相对路径，正斜杠，排除 docs/archive）。 */
export const collectLiveDocs = (rootDir) => {
  const files = [];
  for (const name of [
    'AGENTS.md',
    'README.md',
    'README.zh-CN.md',
    'CONTRIBUTING.md',
    'CONTRIBUTING.en.md',
  ]) {
    const full = resolve(rootDir, name);
    if (existsSync(full)) files.push(full);
  }

  const docsDir = resolve(rootDir, 'docs');
  if (existsSync(docsDir)) {
    for (const entry of readdirSync(docsDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.md')) {
        files.push(resolve(docsDir, entry.name));
      }
    }
  }

  for (const subRoot of ['src', 'scripts']) {
    collectSubAgents(resolve(rootDir, subRoot), files);
  }

  return files.map((file) => relative(rootDir, file).replace(/\\/g, '/')).sort();
};

const isIgnoredRepoPath = (candidate) => {
  if (!REPO_PATH_PREFIX.test(candidate)) return true;
  if (/[*<>{}$|]/.test(candidate) || candidate.includes('...') || candidate.includes('…')) {
    return true;
  }
  return GENERATED_PREFIXES.some(
    (prefix) => candidate === prefix.replace(/\/$/, '') || candidate.startsWith(prefix),
  );
};

const checkLinksAndPaths = (rootDir, relFile, content, errors) => {
  const proseOnly = stripCodeFences(content);
  const baseDir = dirname(resolve(rootDir, relFile));

  for (const match of proseOnly.matchAll(/(?<!!)\[[^\]\n]+\]\(([^)\s]+)\)/g)) {
    const rawTarget = match[1];
    if (
      rawTarget.startsWith('http://') ||
      rawTarget.startsWith('https://') ||
      rawTarget.startsWith('mailto:') ||
      rawTarget.startsWith('#')
    ) {
      continue;
    }
    const [targetPath] = rawTarget.split('#');
    if (!targetPath) continue;
    const resolved = resolve(baseDir, targetPath);
    if (!existsSync(resolved)) {
      errors.push(`${relFile}: 存在断链 (${rawTarget})`);
    }
  }

  for (const match of proseOnly.matchAll(/`([^`\n]+)`/g)) {
    const candidate = match[1].trim().replace(/^\.\//, '');
    if (isIgnoredRepoPath(candidate)) continue;
    const trimmed = candidate.endsWith('/') ? candidate.slice(0, -1) : candidate;
    const resolved = resolve(rootDir, trimmed);
    if (!existsSync(resolved)) {
      errors.push(`${relFile}: 引用了不存在的仓内路径 \`${match[1]}\``);
    } else if (candidate.endsWith('/') && !statSync(resolved).isDirectory()) {
      errors.push(`${relFile}: \`${match[1]}\` 标注为目录但实际不是目录`);
    }
  }
};

const checkCommands = (relFile, content, knownScripts, errors) => {
  for (const match of content.matchAll(/\bpnpm\s+run\s+([A-Za-z0-9:_-]+)/g)) {
    const scriptName = match[1];
    if (!knownScripts.has(scriptName)) {
      errors.push(`${relFile}: 引用了不存在的 package.json 脚本 \`pnpm run ${scriptName}\``);
    }
  }
};

const extractHeaderWindow = (content) => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const firstH2 = lines.findIndex((line) => /^##\s+/.test(line));
  const end = firstH2 >= 0 ? Math.max(DOC_HEADER_MIN_LINES, firstH2) : DOC_HEADER_MIN_LINES;
  return lines.slice(0, end).join('\n');
};

const checkWorkflowsParity = (rootDir, readDoc, errors) => {
  const wfDir = resolve(rootDir, '.github/workflows');
  if (!existsSync(wfDir)) return;

  const actualWorkflows = readdirSync(wfDir)
    .filter((name) => /\.ya?ml$/.test(name))
    .sort();

  for (const doc of ['docs/CI.md', 'docs/CI.en.md']) {
    const ciDoc = readDoc(doc);
    if (ciDoc === null) continue;

    const documentedWorkflows = [
      ...new Set(
        [...ciDoc.matchAll(/\.\.\/\.github\/workflows\/([A-Za-z0-9_.-]+\.ya?ml)/g)].map(
          (match) => match[1],
        ),
      ),
    ].sort();

    for (const wf of actualWorkflows) {
      if (!documentedWorkflows.includes(wf)) {
        errors.push(`${doc}: 缺少工作流登记 (${wf})`);
      }
    }
    for (const wf of documentedWorkflows) {
      if (!actualWorkflows.includes(wf)) {
        errors.push(`${doc}: 引用了已不存在的工作流 (${wf})`);
      }
    }
  }
};

const extractDiscussionUrls = (text) => {
  const prose = stripCodeFences(text);
  const urls = new Set();
  for (const match of prose.matchAll(
    /https:\/\/github\.com\/Qedium\/lean-init-ide\/discussions(?:\/(?:categories\/[A-Za-z0-9_-]+|\d+))?/g,
  )) {
    urls.add(match[0]);
  }
  return urls;
};

const checkCommunityChannelSync = (rootDir, readDoc, errors) => {
  const templateDir = resolve(rootDir, '.github/ISSUE_TEMPLATE');
  const templateFiles = [];
  if (existsSync(templateDir)) {
    for (const entry of readdirSync(templateDir, { withFileTypes: true })) {
      if (entry.isFile() && /\.ya?ml$/i.test(entry.name)) {
        templateFiles.push(`.github/ISSUE_TEMPLATE/${entry.name}`);
      }
    }
    templateFiles.sort();
  }

  for (const relPath of [...COMMUNITY_ENTRY_DOCS, 'AGENTS.md', ...templateFiles]) {
    const content = readDoc(relPath);
    if (content === null) continue;
    for (const forbidden of FORBIDDEN_CLOSED_COMMUNITY_REFS) {
      if (content.includes(forbidden)) {
        errors.push(`${relPath}: 仍引用已关闭或已迁移的历史工单/讨论 ${forbidden}`);
      }
    }
    if (relPath.startsWith('.github/ISSUE_TEMPLATE/') && content.includes('lean-online')) {
      errors.push(`${relPath}: 仍包含已废弃表述「lean-online」`);
    }
  }

  for (const [docA, docB] of COMMUNITY_BILINGUAL_PAIRS) {
    const textA = readDoc(docA);
    const textB = readDoc(docB);
    if (textA === null || textB === null) continue;
    const urlsA = extractDiscussionUrls(textA);
    const urlsB = extractDiscussionUrls(textB);
    for (const url of urlsA) {
      if (!urlsB.has(url)) {
        errors.push(`${docB}: 缺少与 ${docA} 对齐的 Discussion 链接 ${url}`);
      }
    }
    for (const url of urlsB) {
      if (!urlsA.has(url)) {
        errors.push(`${docA}: 缺少与 ${docB} 对齐的 Discussion 链接 ${url}`);
      }
    }
  }

  const issueConfig = readDoc('.github/ISSUE_TEMPLATE/config.yml');
  if (issueConfig !== null) {
    const requiredDiscussions = new Set([ROADMAP_DISCUSSION_URL]);
    for (const match of issueConfig.matchAll(
      /https:\/\/github\.com\/Qedium\/lean-init-ide\/discussions\/\d+\b/g,
    )) {
      requiredDiscussions.add(match[0]);
    }
    for (const docPath of COMMUNITY_ENTRY_DOCS) {
      const content = readDoc(docPath);
      if (content === null) continue;
      const docUrls = extractDiscussionUrls(content);
      for (const required of [...requiredDiscussions].sort()) {
        if (!docUrls.has(required)) {
          errors.push(
            `${docPath}: 缺少与 .github/ISSUE_TEMPLATE/config.yml 同步的 Discussion 入口 ${required}`,
          );
        }
      }
    }
  }
};

const checkBrowserQaPlaybookIndexed = (rootDir, readDoc, errors) => {
  const zhDoc = resolve(rootDir, 'docs/BROWSER-QA.md');
  const enDoc = resolve(rootDir, 'docs/BROWSER-QA.en.md');
  if (!existsSync(zhDoc) && !existsSync(enDoc)) return;

  if (!existsSync(zhDoc)) errors.push('docs/BROWSER-QA.md: 缺少中文浏览器 Agent QA 验收文档');
  if (!existsSync(enDoc)) errors.push('docs/BROWSER-QA.en.md: 缺少英文浏览器 Agent QA 验收文档');

  const zhIndex = readDoc('docs/README.md');
  if (zhIndex !== null && !zhIndex.includes('BROWSER-QA.md')) {
    errors.push('docs/README.md: 未登记浏览器 Agent QA 文档 BROWSER-QA.md');
  }
  const enIndex = readDoc('docs/README.en.md');
  if (enIndex !== null && !enIndex.includes('BROWSER-QA.en.md')) {
    errors.push('docs/README.en.md: 未登记英文浏览器 Agent QA 文档 BROWSER-QA.en.md');
  }
};

const checkSingleSourcesOfTruth = (rootDir, readDoc, errors) => {
  checkWorkflowsParity(rootDir, readDoc, errors);
  checkCommunityChannelSync(rootDir, readDoc, errors);
  checkBrowserQaPlaybookIndexed(rootDir, readDoc, errors);

  const runtimePath = resolve(rootDir, 'config/lean4-runtime.json');
  if (existsSync(runtimePath)) {
    const manifest = JSON.parse(readFileSync(runtimePath, 'utf8'));
    const version = /\b(\d+\.\d+\.\d+)\b/.exec(manifest.runtime ?? '')?.[1];
    if (version) {
      for (const file of SYNC_DOCS) {
        const text = readDoc(file);
        if (text !== null && !text.includes(version)) {
          errors.push(`${file}: 未与 config/lean4-runtime.json 版本 ${version} 同步`);
        }
      }
    }
  }

  const catalogPath = resolve(rootDir, 'src/i18n/lesson-catalog.ts');
  if (existsSync(catalogPath)) {
    const catalog = readFileSync(catalogPath, 'utf8');
    const lessonCount = (catalog.match(/slug:\s*'[^']+'/g) ?? []).length;
    if (lessonCount > 0) {
      const needle = String(lessonCount);
      for (const file of SYNC_DOCS) {
        const text = readDoc(file);
        if (text !== null && !text.includes(needle)) {
          errors.push(`${file}: 未体现当前课程总数 ${lessonCount}`);
        }
      }
    }
  }

  const perfBaselinePath = resolve(rootDir, PERF_BASELINE_PATH);
  if (existsSync(perfBaselinePath)) {
    let baseline;
    try {
      baseline = JSON.parse(readFileSync(perfBaselinePath, 'utf8'));
    } catch {
      errors.push(`${PERF_BASELINE_PATH}: 无法解析 JSON`);
      return;
    }
    const schemaErrors = validatePerfBaseline(baseline);
    if (schemaErrors.length > 0) {
      errors.push(...schemaErrors);
      return;
    }
    for (const doc of PERF_DOCS) {
      const text = readDoc(doc.path);
      if (text === null) {
        errors.push(`${doc.path}: 缺失性能实测托管文档`);
        continue;
      }
      const actual = extractManagedBlock(text);
      if (actual === null) {
        errors.push(
          `${doc.path}: 缺少 <!-- PERF-FACTS:START --> / <!-- PERF-FACTS:END --> 托管标记`,
        );
        continue;
      }
      const expected = renderPerfFactsBlock(baseline, doc.locale);
      if (actual !== expected) {
        errors.push(
          `${doc.path}: PERF-FACTS 区块与 ${PERF_BASELINE_PATH} 不一致（禁止手工修改；请通过 CI perf-baseline.yml 或 pnpm run sync:perf-docs 同步）`,
        );
      }
    }
  }
};

/** 校验仓内文档不变量，返回人类可读的错误列表。 */
export const verifyDocs = (rootDir) => {
  const errors = [];
  const pkgPath = resolve(rootDir, 'package.json');
  if (!existsSync(pkgPath)) {
    return ['缺少 package.json，无法校验脚本与文档不变量'];
  }
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const knownScripts = new Set(Object.keys(pkg.scripts ?? {}));

  const liveDocs = collectLiveDocs(rootDir);
  const docCache = new Map();
  const readDoc = (relPath) => {
    if (docCache.has(relPath)) return docCache.get(relPath);
    const full = resolve(rootDir, relPath);
    const value = existsSync(full) ? readFileSync(full, 'utf8') : null;
    docCache.set(relPath, value);
    return value;
  };

  for (const relFile of liveDocs) {
    const content = readDoc(relFile);
    if (content === null) continue;

    checkLinksAndPaths(rootDir, relFile, content, errors);
    checkCommands(relFile, content, knownScripts, errors);

    if (relFile.startsWith('docs/') && relFile.endsWith('.md')) {
      const headerWindow = extractHeaderWindow(content);
      const markers = relFile.endsWith('.en.md') ? DOC_HEADER_MARKERS.en : DOC_HEADER_MARKERS.zh;
      for (const marker of markers) {
        if (!headerWindow.includes(marker)) {
          errors.push(`${relFile}: 顶部缺少 AI 定位头标记 ${marker}`);
        }
      }
    }

    for (const stale of STALE_PHRASES) {
      if (content.includes(stale)) {
        errors.push(`${relFile}: 仍包含已废弃表述「${stale}」`);
      }
    }
  }

  checkSingleSourcesOfTruth(rootDir, readDoc, errors);
  return errors;
};

const main = () => {
  const rootDir = resolve('.');
  const errors = verifyDocs(rootDir);
  if (errors.length > 0) {
    console.error('文档不变量校验失败：');
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  const checked = collectLiveDocs(rootDir);
  console.log(`文档不变量校验通过（检查 ${checked.length} 份活文档）`);
};

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main();
}
