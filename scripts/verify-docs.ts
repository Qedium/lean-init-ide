#!/usr/bin/env node
/**
 * Docs-as-Code 不变量门禁（零外部依赖，Node 24 原生执行；严格二元判定，不发 warn 噪声）：
 * 1. 断链与仓内幽灵路径拦截（排除 docs/archive 与构建期临时目录）；
 * 2. 幽灵 pnpm run <cmd> 命令拦截；
 * 3. 工作流列表（.github/workflows <-> docs/CI.md）、Lean 版本与课时总数 SSOT 强同步；
 * 4. docs 定位头校验（首个 H2 之前或前 25 行内）；
 * 5. 已废弃过期表述与旧组织名黑名单拦截；
 * 6. README / CONTRIBUTING / AGENTS / ISSUE_TEMPLATE 与 Discussions 入口强联动（双语对齐 + 拦截已关闭/已迁移工单回流）；
 * 7. 相对路径 Markdown 链接/图片存在性、双语 README 结构与配图 1:1 对齐、过时架构（浏览器回退魔搭）防回归。
 */
import { existsSync, globSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  PERF_BASELINE_PATH,
  PERF_DOCS,
  README_PERF_DOCS,
  README_PERF_END,
  README_PERF_START,
  extractManagedBlock,
  renderPerfFactsBlock,
  renderReadmePerfSnippet,
  validatePerfBaseline,
  type PerfBaseline,
} from './sync-perf-docs.ts';

type ReadDocFn = (relPath: string) => string | null;

interface PackageJsonShape {
  scripts?: Record<string, string>;
  engines?: { node?: string };
  packageManager?: string;
}

interface RuntimeManifestShape {
  runtime?: string;
  leanVersion?: string;
  cacheKey?: string;
  extensions?: Array<{
    id?: string;
    label?: string;
    mode?: string;
    depIndexAsset?: { name?: string };
    assets?: Array<{ name?: string }>;
  }>;
}

const DOC_HEADER_MIN_LINES = 25;

const GENERATED_PREFIXES = ['dist/', 'coverage/', 'work/', 'public/sw.js', 'public/wasm-lean4/'];

const REPO_PATH_PREFIX = /^(?:\.github|src|scripts|functions|config|public|docs|patches)\//;

const REPO_GLOB_PREFIX = /^(?:\.github|src|scripts|functions|config|public|docs)\//;

const SHELL_FENCE_LANGS = new Set([
  '',
  'sh',
  'bash',
  'shell',
  'zsh',
  'pwsh',
  'powershell',
  'console',
]);

const isAgentsDoc = (relFile: string): boolean =>
  relFile === 'AGENTS.md' || relFile.endsWith('/AGENTS.md');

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
  '三个 workflow',
  'All three CI workflows',
];

const DOC_HEADER_MARKERS = {
  zh: ['**何时读我**', '**单一事实来源**', '**维护边界**'],
  en: ['**Read this when**', '**Single source of truth**', '**Maintenance boundary**'],
} as const;

/** README 与文档索引需要与运行时版本、课时总数保持同步的文件。 */
const SYNC_DOCS = ['README.md', 'README.zh-CN.md', 'docs/README.md', 'docs/README.en.md'];

/** 需要与 package.json engines.node / packageManager 保持主版本一致的工具链文档。 */
const TOOLCHAIN_NODE_DOCS = [
  'README.md',
  'README.zh-CN.md',
  'CONTRIBUTING.md',
  'CONTRIBUTING.en.md',
  'docs/DEVELOPMENT.md',
  'docs/DEVELOPMENT.en.md',
  'AGENTS.md',
];

const TOOLCHAIN_PNPM_DOCS = [
  'README.md',
  'README.zh-CN.md',
  'docs/DEVELOPMENT.md',
  'docs/DEVELOPMENT.en.md',
];

/** 面向用户展示边界、能力矩阵与版本信息的站内文案文件，纳入 Mathlib / 数量防漂移检查。 */
const UI_COPY_FILES = [
  'src/i18n/core/zh.ts',
  'src/i18n/core/en.ts',
  'src/i18n/lessons-zh.ts',
  'src/i18n/lessons-en.ts',
  'src/i18n/challenges/zh.ts',
  'src/i18n/challenges/en.ts',
  'src/components/lean-markup.ts',
  'src/site/seo.ts',
];

/** 当 config/lean4-wasm64-runtime.json 已启用全量按需 mathlib-full 时，严禁回流的旧子集/无 Mathlib 过期表述。 */
const STALE_MATHLIB_SUBSET_PHRASES = [
  '189 个 `.olean`',
  '189 个 .olean',
  '189 `.olean`',
  '189 .olean',
  '189 模块',
  '189-module',
  'Mathlib 教学子集',
  'Mathlib teaching subset',
  'teaching-subset',
  '368 MiB',
  '33.2 MiB',
  '182.2 MiB',
  '1.90 GiB',
  '不含 Lean / Lake / Mathlib',
  'no Lean / Lake / Mathlib',
  '没有 Lean / Lake / Mathlib',
  '不是完整 Mathlib',
  'not full Mathlib',
  '没有 ring / linarith / norm_num',
  'no ring / linarith / norm_num',
];

const MATHLIB_FULL_SYNC_SURFACES = [
  'README.md',
  'README.zh-CN.md',
  'docs/README.md',
  'docs/README.en.md',
  'docs/MATHLIB-SUBSET.md',
  'docs/MATHLIB-SUBSET.en.md',
  'src/i18n/core/zh.ts',
  'src/i18n/core/en.ts',
  'src/i18n/challenges/zh.ts',
  'src/i18n/challenges/en.ts',
  'src/site/seo.ts',
];

const MATHLIB_DOCS = ['docs/MATHLIB-SUBSET.md', 'docs/MATHLIB-SUBSET.en.md'];

const MATHLIB_PRIORITY = ['mathlib-full', 'mathlib-core-tactics', 'mathlib'];

const stripCodeFences = (markdown: string): string => markdown.replace(/```[\s\S]*?```/g, '');

const collectSubAgents = (dir: string, out: string[]): void => {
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
  'https://github.com/Qedium/lean-init-ide/issues/117',
  'https://github.com/Qedium/lean-init-ide/issues/191',
  'https://github.com/Qedium/lean-init-ide/issues/192',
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
] as const;

/** 校验过时架构表述（浏览器直连/回退魔搭镜像）的目标活文档，不扫描历史 ADR（docs/DECISIONS*.md）。 */
const ARCHITECTURE_REGRESSION_DOCS = new Set([
  'README.md',
  'README.zh-CN.md',
  'docs/ARCHITECTURE.md',
  'docs/ARCHITECTURE.en.md',
]);

const STALE_BROWSER_MODELSCOPE_RULES = [
  { label: '失败回退魔搭', pattern: /失败(?:后)?(?:自动)?回退(?:到|至)?魔搭/ },
  { label: '回退魔搭镜像', pattern: /回退(?:到|至)?魔搭(?:镜像)?/ },
  { label: '魔搭镜像回退/兜底', pattern: /魔搭(?:镜像)?(?:回退|兜底)/ },
  { label: '浏览器直连/回退魔搭', pattern: /浏览器(?:端|侧)?(?:直连|回退(?:到|至)?)魔搭/ },
  { label: '直连魔搭镜像', pattern: /直连魔搭(?:镜像)?/ },
  {
    label: 'fallback to ModelScope',
    pattern: /\bfall(?:s|ing)?\s*back\s+to\s+(?:the\s+)?ModelScope\b/i,
  },
  { label: 'ModelScope fallback', pattern: /\bModelScope\s+(?:mirror\s+)?fallback\b/i },
  {
    label: 'browser direct ModelScope',
    pattern: /\bbrowser\s+(?:fetches?|loads?|connects?)\s+directly\s+(?:from|to)\s+ModelScope\b/i,
  },
] as const;

/** 收集受 Docs-as-Code 校验的活文档（相对路径，正斜杠，排除 docs/archive）。 */
export const collectLiveDocs = (rootDir: string): string[] => {
  const files: string[] = [];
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

  for (const subRoot of ['src', 'scripts', 'functions']) {
    collectSubAgents(resolve(rootDir, subRoot), files);
  }

  return files.map((file) => relative(rootDir, file).replace(/\\/g, '/')).sort();
};

const isIgnoredRepoPath = (candidate: string): boolean => {
  if (!REPO_PATH_PREFIX.test(candidate)) return true;
  if (/[*<>{}$|]/.test(candidate) || candidate.includes('...') || candidate.includes('…')) {
    return true;
  }
  return GENERATED_PREFIXES.some(
    (prefix) => candidate === prefix.replace(/\/$/, '') || candidate.startsWith(prefix),
  );
};

const isExternalOrAnchorTarget = (target: string): boolean =>
  target.startsWith('http://') ||
  target.startsWith('https://') ||
  target.startsWith('mailto:') ||
  target.startsWith('#') ||
  target.startsWith('data:') ||
  target.startsWith('//');

const normalizeMarkdownTarget = (rawTarget: string): string => rawTarget.replace(/^<|>$/g, '');

// 递归收集 docs/**/*.md（排除 docs/archive），用于相对路径链接与图片存在性扫描。
const collectDocsMarkdownFiles = (rootDir: string): string[] => {
  const docsDir = resolve(rootDir, 'docs');
  if (!existsSync(docsDir)) return [];
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = resolve(dir, entry.name);
      const rel = relative(rootDir, full).replace(/\\/g, '/');
      if (entry.isDirectory()) {
        if (rel === 'docs/archive') continue;
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        out.push(rel);
      }
    }
  };
  walk(docsDir);
  return out.sort();
};

/** 校验 Markdown 相对路径链接 `[...](path)` 与图片 `![...](path)` 的目标文件存在性。 */
export const checkRelativeMarkdownLinksAndImages = (
  rootDir: string,
  relFile: string,
  content: string,
  errors: string[] = [],
): string[] => {
  const proseOnly = stripCodeFences(content);
  const baseDir = dirname(resolve(rootDir, relFile));

  const verifyTarget = (rawTarget: string, isImage: boolean): void => {
    const normalized = normalizeMarkdownTarget(rawTarget);
    if (!normalized || isExternalOrAnchorTarget(normalized)) return;
    const [targetPath] = normalized.split(/[?#]/);
    if (!targetPath) return;
    const resolved = resolve(baseDir, targetPath);
    if (!existsSync(resolved)) {
      errors.push(
        isImage
          ? `${relFile}: 引用的相对图片不存在 (${rawTarget})`
          : `${relFile}: 存在断链 (${rawTarget})`,
      );
    }
  };

  for (const match of proseOnly.matchAll(/!\[[^\]\n]*\]\(([^)\s]+)(?:\s+[^)\n]*)?\)/g)) {
    if (match[1]) verifyTarget(match[1], true);
  }
  for (const match of proseOnly.matchAll(/(?<!!)\[[^\]\n]+\]\(([^)\s]+)(?:\s+[^)\n]*)?\)/g)) {
    if (match[1]) verifyTarget(match[1], false);
  }
  for (const match of proseOnly.matchAll(
    /\[!\[[^\]\n]*\]\([^)\n]+\)\]\(([^)\s]+)(?:\s+[^)\n]*)?\)/g,
  )) {
    if (match[1]) verifyTarget(match[1], false);
  }

  return errors;
};

const countH2Headings = (markdown: string): number =>
  stripCodeFences(markdown)
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => /^##\s+\S/.test(line)).length;

const extractLocalMarkdownImages = (markdown: string): Set<string> => {
  const proseOnly = stripCodeFences(markdown);
  const images = new Set<string>();
  for (const match of proseOnly.matchAll(/!\[[^\]\n]*\]\(([^)\s]+)(?:\s+[^)\n]*)?\)/g)) {
    if (!match[1]) continue;
    const normalized = normalizeMarkdownTarget(match[1]);
    if (!normalized || isExternalOrAnchorTarget(normalized)) continue;
    const [targetPath] = normalized.split(/[?#]/);
    if (!targetPath) continue;
    images.add(targetPath.replace(/^\.\//, ''));
  }
  return images;
};

/** 校验双语 README.md 与 README.zh-CN.md 的二级标题数量与本地配图集合 1:1 对齐。 */
export const checkBilingualReadmeParity = (
  enContent: string | null,
  zhContent: string | null,
  errors: string[] = [],
): string[] => {
  if (enContent === null || zhContent === null) return errors;

  const enH2Count = countH2Headings(enContent);
  const zhH2Count = countH2Headings(zhContent);
  if (enH2Count !== zhH2Count) {
    errors.push(
      `README.md / README.zh-CN.md: 二级标题 (##) 数量不一致（README.md 有 ${enH2Count} 个，README.zh-CN.md 有 ${zhH2Count} 个）`,
    );
  }

  const enImages = extractLocalMarkdownImages(enContent);
  const zhImages = extractLocalMarkdownImages(zhContent);
  for (const img of [...enImages].sort()) {
    if (!zhImages.has(img)) {
      errors.push(`README.zh-CN.md: 缺少与 README.md 对齐的本地配图 (${img})`);
    }
  }
  for (const img of [...zhImages].sort()) {
    if (!enImages.has(img)) {
      errors.push(`README.md: 缺少与 README.zh-CN.md 对齐的本地配图 (${img})`);
    }
  }

  return errors;
};

/** 拦截核心架构文档与双语 README 中已废弃的浏览器直连/回退魔搭镜像表述。 */
export const checkStaleArchitecturePhrases = (
  relFile: string,
  content: string | null,
  errors: string[] = [],
): string[] => {
  if (!ARCHITECTURE_REGRESSION_DOCS.has(relFile) || content === null) return errors;
  const proseOnly = stripCodeFences(content);
  for (const rule of STALE_BROWSER_MODELSCOPE_RULES) {
    const match = rule.pattern.exec(proseOnly);
    if (match) {
      errors.push(
        `${relFile}: 仍包含已废弃的浏览器直连/回退魔搭镜像表述「${rule.label}」（${match[0]}）`,
      );
    }
  }
  return errors;
};

const checkLinksAndPaths = (
  rootDir: string,
  relFile: string,
  content: string,
  errors: string[],
): void => {
  checkRelativeMarkdownLinksAndImages(rootDir, relFile, content, errors);
  const proseOnly = stripCodeFences(content);

  for (const match of proseOnly.matchAll(/`([^`\n]+)`/g)) {
    const raw = match[1];
    if (!raw) continue;
    const candidate = raw.trim().replace(/^\.\//, '');
    if (isIgnoredRepoPath(candidate)) continue;
    const trimmed = candidate.endsWith('/') ? candidate.slice(0, -1) : candidate;
    const resolved = resolve(rootDir, trimmed);
    if (!existsSync(resolved)) {
      errors.push(`${relFile}: 引用了不存在的仓内路径 \`${raw}\``);
    } else if (candidate.endsWith('/') && !statSync(resolved).isDirectory()) {
      errors.push(`${relFile}: \`${raw}\` 标注为目录但实际不是目录`);
    }
  }
};

const isIgnoredGeneratedPath = (candidate: string): boolean =>
  GENERATED_PREFIXES.some(
    (prefix) => candidate === prefix.replace(/\/$/, '') || candidate.startsWith(prefix),
  );

const isRepoGlobCandidate = (candidate: string): boolean => {
  if (!REPO_GLOB_PREFIX.test(candidate)) return false;
  if (!candidate.includes('*')) return false;
  if (/[\s<>{}$|]/.test(candidate) || candidate.includes('...') || candidate.includes('…')) {
    return false;
  }
  return !isIgnoredGeneratedPath(candidate);
};

const globMatchesAnyFile = (rootDir: string, pattern: string): boolean => {
  const matches = globSync(pattern, { cwd: rootDir });
  return matches.some((rel) => {
    const full = resolve(rootDir, rel);
    return existsSync(full) && statSync(full).isFile();
  });
};

const stripShellQuotes = (token: string): string => token.replace(/^['"]|['"]$/g, '');

const tokenizeShellSegment = (segment: string): string[] => {
  const cleaned = segment.replace(/\s+#.*$/, '').trim();
  if (!cleaned) return [];
  return cleaned.match(/(?:"[^"]*"|'[^']*'|\S)+/g) ?? [];
};

const checkAgentsCodeFenceCommands = (
  rootDir: string,
  relFile: string,
  content: string,
  errors: string[],
): void => {
  for (const fence of content.matchAll(/```([^\n]*)\n([\s\S]*?)```/g)) {
    const infoString = fence[1] ?? '';
    const fenceBody = fence[2] ?? '';
    const lang = (infoString.trim().split(/\s+/)[0] ?? '').toLowerCase();
    if (!SHELL_FENCE_LANGS.has(lang)) continue;

    const normalized = fenceBody.replace(/\\\r?\n/g, ' ');
    for (const rawLine of normalized.split(/\r?\n/)) {
      const trimmedLine = rawLine.trim();
      if (!trimmedLine || trimmedLine.startsWith('#')) continue;

      for (const segment of trimmedLine.split(/&&|\|\||[;|]/)) {
        const tokens = tokenizeShellSegment(segment);
        if (tokens.length === 0) continue;

        const vitestIdx = tokens.findIndex(
          (tok, idx) => tok === 'vitest' && tokens[idx + 1] === 'run',
        );
        if (vitestIdx >= 0) {
          for (const rawToken of tokens.slice(vitestIdx + 2)) {
            if (rawToken.startsWith('-')) continue;
            const unquoted = stripShellQuotes(rawToken);
            const candidate = unquoted.replace(/^\.\//, '');
            if (isRepoGlobCandidate(candidate)) {
              if (!globMatchesAnyFile(rootDir, candidate)) {
                errors.push(
                  `${relFile}: 代码块命令 \`vitest run\` 通配路径 \`${unquoted}\` 未匹配仓库中任何真实文件`,
                );
              }
              continue;
            }
            if (isIgnoredRepoPath(candidate)) continue;
            const trimmed = candidate.endsWith('/') ? candidate.slice(0, -1) : candidate;
            const resolved = resolve(rootDir, trimmed);
            if (!existsSync(resolved)) {
              errors.push(
                `${relFile}: 代码块命令 \`vitest run\` 引用了不存在的仓内路径 \`${unquoted}\``,
              );
            } else if (candidate.endsWith('/') && !statSync(resolved).isDirectory()) {
              errors.push(
                `${relFile}: 代码块命令 \`vitest run\` 将 \`${unquoted}\` 标注为目录但实际不是目录`,
              );
            }
          }
          continue;
        }

        let cmdIdx = 0;
        while (cmdIdx < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[cmdIdx] ?? '')) {
          cmdIdx += 1;
        }
        if (tokens[cmdIdx] === 'node') {
          let skipNextValue = false;
          for (const rawToken of tokens.slice(cmdIdx + 1)) {
            if (skipNextValue) {
              skipNextValue = false;
              continue;
            }
            if (
              rawToken === '-e' ||
              rawToken === '--eval' ||
              rawToken === '-p' ||
              rawToken === '--print'
            ) {
              break;
            }
            if (rawToken.startsWith('-')) {
              if (
                rawToken === '-r' ||
                rawToken === '--require' ||
                rawToken === '--import' ||
                rawToken === '--env-file' ||
                rawToken === '-C' ||
                rawToken === '--conditions' ||
                rawToken === '--loader' ||
                rawToken === '--input-type'
              ) {
                skipNextValue = true;
              }
              continue;
            }
            const unquoted = stripShellQuotes(rawToken);
            const candidate = unquoted.replace(/^\.\//, '');
            if (!isIgnoredRepoPath(candidate)) {
              const trimmed = candidate.endsWith('/') ? candidate.slice(0, -1) : candidate;
              const resolved = resolve(rootDir, trimmed);
              if (!existsSync(resolved)) {
                errors.push(
                  `${relFile}: 代码块命令 \`node\` 引用了不存在的仓内脚本 \`${unquoted}\``,
                );
              }
            }
            break;
          }
        }
      }
    }
  }
};

const checkAgentsInlineGlobs = (
  rootDir: string,
  relFile: string,
  content: string,
  errors: string[],
): void => {
  const proseOnly = stripCodeFences(content);
  for (const match of proseOnly.matchAll(/`([^`\n]+)`/g)) {
    const raw = match[1];
    if (!raw) continue;
    const candidate = raw.trim().replace(/^\.\//, '');
    if (!isRepoGlobCandidate(candidate)) continue;
    if (!globMatchesAnyFile(rootDir, candidate)) {
      errors.push(`${relFile}: 通配路径 \`${raw}\` 未匹配仓库中任何真实文件`);
    }
  }
};

const checkCommands = (
  relFile: string,
  content: string,
  knownScripts: Set<string>,
  errors: string[],
): void => {
  for (const match of content.matchAll(/\bpnpm\s+run\s+([A-Za-z0-9:_-]+)/g)) {
    const scriptName = match[1];
    if (scriptName && !knownScripts.has(scriptName)) {
      errors.push(`${relFile}: 引用了不存在的 package.json 脚本 \`pnpm run ${scriptName}\``);
    }
  }
};

const extractHeaderWindow = (content: string): string => {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const firstH2 = lines.findIndex((line) => /^##\s+/.test(line));
  const end = firstH2 >= 0 ? Math.max(DOC_HEADER_MIN_LINES, firstH2) : DOC_HEADER_MIN_LINES;
  return lines.slice(0, end).join('\n');
};

const checkWorkflowsParity = (rootDir: string, readDoc: ReadDocFn, errors: string[]): void => {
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
        [...ciDoc.matchAll(/\.\.\/\.github\/workflows\/([A-Za-z0-9_.-]+\.ya?ml)/g)]
          .map((match) => match[1])
          .filter((v): v is string => Boolean(v)),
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

const extractDiscussionUrls = (text: string): Set<string> => {
  const prose = stripCodeFences(text);
  const urls = new Set<string>();
  for (const match of prose.matchAll(
    /https:\/\/github\.com\/Qedium\/lean-init-ide\/discussions(?:\/(?:categories\/[A-Za-z0-9_-]+|\d+))?/g,
  )) {
    urls.add(match[0]);
  }
  return urls;
};

const checkCommunityChannelSync = (rootDir: string, readDoc: ReadDocFn, errors: string[]): void => {
  const templateDir = resolve(rootDir, '.github/ISSUE_TEMPLATE');
  const templateFiles: string[] = [];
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

const checkBrowserQaPlaybookIndexed = (
  rootDir: string,
  readDoc: ReadDocFn,
  errors: string[],
): void => {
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

const checkWasm64AndMathlibSync = (
  rootDir: string,
  liveDocs: string[],
  readDoc: ReadDocFn,
  errors: string[],
): void => {
  const w64Path = resolve(rootDir, 'config/lean4-wasm64-runtime.json');
  if (!existsSync(w64Path)) return;

  let w64: RuntimeManifestShape;
  try {
    w64 = JSON.parse(readFileSync(w64Path, 'utf8')) as RuntimeManifestShape;
  } catch {
    errors.push('config/lean4-wasm64-runtime.json: 无法解析 JSON');
    return;
  }

  const w64Version = /\b(\d+\.\d+\.\d+)\b/.exec(String(w64.leanVersion ?? w64.runtime ?? ''))?.[1];
  const w64CacheKey = typeof w64.cacheKey === 'string' ? w64.cacheKey.trim() : '';
  const extensions = Array.isArray(w64.extensions) ? w64.extensions : [];
  const mathlibExt = MATHLIB_PRIORITY.map((id) => extensions.find((ext) => ext?.id === id)).find(
    Boolean,
  );

  for (const doc of MATHLIB_DOCS) {
    const text = readDoc(doc);
    if (text === null) continue;
    if (w64Version && !text.includes(w64Version)) {
      errors.push(`${doc}: 未与 config/lean4-wasm64-runtime.json 版本 ${w64Version} 同步`);
    }
    if (w64CacheKey && !text.includes(w64CacheKey)) {
      errors.push(`${doc}: 未与 config/lean4-wasm64-runtime.json cacheKey (${w64CacheKey}) 同步`);
    }
  }

  if (!mathlibExt || mathlibExt.id !== 'mathlib-full' || mathlibExt.mode !== 'on-demand') {
    return;
  }

  const packChunkCount = (mathlibExt.assets ?? []).filter((asset) =>
    String(asset?.name ?? '').endsWith('.pack.zst.bin'),
  ).length;
  const depIndexName = mathlibExt.depIndexAsset?.name;

  for (const doc of MATHLIB_DOCS) {
    const text = readDoc(doc);
    if (text === null) continue;
    if (!text.includes('mathlib-full')) {
      errors.push(`${doc}: 清单已启用 mathlib-full，但文档未同步登记 mathlib-full`);
    }
    if (!text.includes('on-demand')) {
      errors.push(`${doc}: 清单已启用 on-demand 模式，但文档未同步说明 on-demand`);
    }
    if (depIndexName && !text.includes(depIndexName)) {
      errors.push(`${doc}: 未与清单 depIndexAsset (${depIndexName}) 同步`);
    }
    if (packChunkCount > 0 && !text.includes(String(packChunkCount))) {
      errors.push(`${doc}: 未与 mathlib-full 实际分片总数 (${packChunkCount}) 同步`);
    }
  }

  for (const relPath of MATHLIB_FULL_SYNC_SURFACES) {
    const text = readDoc(relPath);
    if (text === null) continue;
    if (!text.includes('10,035') && !text.includes('10035')) {
      errors.push(
        `${relPath}: wasm64 已上线全量 Mathlib 4（mathlib-full），但未同步体现 10,035 模块规模`,
      );
    }
  }

  for (const relPath of [...liveDocs, ...UI_COPY_FILES]) {
    const text = readDoc(relPath);
    if (text === null) continue;
    const scanTarget = relPath.endsWith('.md') ? stripCodeFences(text) : text;
    for (const stale of STALE_MATHLIB_SUBSET_PHRASES) {
      if (scanTarget.includes(stale)) {
        errors.push(
          `${relPath}: wasm64 已上线全量按需 mathlib-full，禁止残留旧子集/无 Mathlib 表述「${stale}」`,
        );
      }
    }
  }
};

const checkContentCountsSync = (rootDir: string, readDoc: ReadDocFn, errors: string[]): void => {
  const challengesPath = resolve(rootDir, 'src/challenges/challenges.ts');
  if (existsSync(challengesPath)) {
    const src = readFileSync(challengesPath, 'utf8');
    const count = (src.match(/\bslug:\s*'[^']+'/g) ?? []).length;
    if (count > 0) {
      const needle = String(count);
      for (const relPath of [
        'src/i18n/challenges/zh.ts',
        'src/i18n/challenges/en.ts',
        'src/i18n/core/zh.ts',
        'src/i18n/core/en.ts',
      ]) {
        const text = readDoc(relPath);
        if (text !== null && !text.includes(needle)) {
          errors.push(`${relPath}: 未与 src/challenges/challenges.ts 实际挑战总数 ${count} 同步`);
        }
      }
    }
  }

  const gamesDir = resolve(rootDir, 'src/games');
  if (existsSync(gamesDir)) {
    const nngLevelFiles = readdirSync(gamesDir).filter((name) =>
      /^nng-levels-[a-z-]+\.ts$/.test(name),
    );
    if (nngLevelFiles.length > 0) {
      let nngCount = 0;
      for (const file of nngLevelFiles) {
        const content = readFileSync(resolve(gamesDir, file), 'utf8');
        nngCount += (content.match(/\bslug:\s*'[^']+'/g) ?? []).length;
      }
      if (nngCount > 0) {
        const needle = String(nngCount);
        for (const relPath of [
          'src/i18n/nng/zh.ts',
          'src/i18n/nng/en.ts',
          'src/i18n/core/zh.ts',
          'src/i18n/core/en.ts',
        ]) {
          const text = readDoc(relPath);
          if (text !== null && !text.includes(needle)) {
            errors.push(`${relPath}: 未与 NNG 实际关卡总数 ${nngCount} 同步`);
          }
        }
      }
    }
  }
};

/** 当 docs/README.md 与 docs/README.en.md 同时存在时，强制校验 docs/ 下全部专题文档的中英配对、顶部互链与索引登记。 */
const checkDocsBilingualParityAndIndex = (
  rootDir: string,
  readDoc: ReadDocFn,
  errors: string[],
): void => {
  const docsDir = resolve(rootDir, 'docs');
  if (!existsSync(docsDir)) return;
  const zhIndex = readDoc('docs/README.md');
  const enIndex = readDoc('docs/README.en.md');
  if (zhIndex === null || enIndex === null) return;

  const docNames = readdirSync(docsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name)
    .sort();
  const docSet = new Set(docNames);

  for (const name of docNames) {
    if (name === 'README.md' || name === 'README.en.md') continue;
    if (name.endsWith('.en.md')) {
      const zhName = name.slice(0, -'.en.md'.length) + '.md';
      if (!docSet.has(zhName)) {
        errors.push(`docs/${name}: 缺少配对的中文文档 docs/${zhName}`);
      }
      if (!enIndex.includes(name)) {
        errors.push(`docs/README.en.md: 未登记英文专题文档 ${name}`);
      }
      const text = readDoc(`docs/${name}`);
      if (text !== null && docSet.has(zhName) && !text.includes(`(${zhName})`)) {
        errors.push(`docs/${name}: 缺少指向中文配对文档 (${zhName}) 的互链`);
      }
    } else {
      const enName = name.slice(0, -'.md'.length) + '.en.md';
      if (!docSet.has(enName)) {
        errors.push(`docs/${name}: 缺少配对的英文文档 docs/${enName}`);
      }
      if (!zhIndex.includes(name)) {
        errors.push(`docs/README.md: 未登记中文专题文档 ${name}`);
      }
      const text = readDoc(`docs/${name}`);
      if (text !== null && docSet.has(enName) && !text.includes(`(${enName})`)) {
        errors.push(`docs/${name}: 缺少指向英文配对文档 (${enName}) 的互链`);
      }
    }
  }
};

/** 校验 package.json 中全部 verify:* / check:* 门禁脚本均已在开发或 CI 文档中双语登记，防止 AI 新增门禁漏同步文档。 */
const checkGateScriptsDocumented = (
  pkg: PackageJsonShape,
  readDoc: ReadDocFn,
  errors: string[],
): void => {
  const gateScripts = Object.keys(pkg.scripts ?? {})
    .filter((name) => /^(?:verify|check):/.test(name))
    .sort();
  if (gateScripts.length === 0) return;

  const zhDocs = [readDoc('docs/DEVELOPMENT.md'), readDoc('docs/CI.md')].filter(
    (v): v is string => v !== null,
  );
  const enDocs = [readDoc('docs/DEVELOPMENT.en.md'), readDoc('docs/CI.en.md')].filter(
    (v): v is string => v !== null,
  );

  if (zhDocs.length > 0 && readDoc('docs/DEVELOPMENT.md') !== null) {
    const combinedZh = zhDocs.join('\n');
    for (const script of gateScripts) {
      if (!combinedZh.includes(script)) {
        errors.push(`docs/DEVELOPMENT.md: 未登记 package.json 门禁脚本 \`pnpm run ${script}\``);
      }
    }
  }
  if (enDocs.length > 0 && readDoc('docs/DEVELOPMENT.en.md') !== null) {
    const combinedEn = enDocs.join('\n');
    for (const script of gateScripts) {
      if (!combinedEn.includes(script)) {
        errors.push(`docs/DEVELOPMENT.en.md: 未登记 package.json 门禁脚本 \`pnpm run ${script}\``);
      }
    }
  }
};

const checkSingleSourcesOfTruth = (
  rootDir: string,
  liveDocs: string[],
  readDoc: ReadDocFn,
  errors: string[],
): void => {
  checkWorkflowsParity(rootDir, readDoc, errors);
  checkCommunityChannelSync(rootDir, readDoc, errors);
  checkBrowserQaPlaybookIndexed(rootDir, readDoc, errors);
  checkWasm64AndMathlibSync(rootDir, liveDocs, readDoc, errors);
  checkContentCountsSync(rootDir, readDoc, errors);

  const runtimePath = resolve(rootDir, 'config/lean4-runtime.json');
  if (existsSync(runtimePath)) {
    const manifest = JSON.parse(readFileSync(runtimePath, 'utf8')) as RuntimeManifestShape;
    const version = /\b(\d+\.\d+\.\d+)\b/.exec(manifest.runtime ?? '')?.[1];
    if (version) {
      for (const file of SYNC_DOCS) {
        const text = readDoc(file);
        if (text !== null && !text.includes(version)) {
          errors.push(`${file}: 未与 config/lean4-runtime.json 版本 ${version} 同步`);
        }
      }
    }
    for (const ext of manifest.extensions ?? []) {
      const label = typeof ext?.label === 'string' ? ext.label.trim() : '';
      if (!label) continue;
      for (const file of SYNC_DOCS) {
        const text = readDoc(file);
        if (text !== null && !text.includes(label)) {
          errors.push(`${file}: 未体现 config/lean4-runtime.json 扩展库 ${label}`);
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
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(perfBaselinePath, 'utf8'));
    } catch {
      errors.push(`${PERF_BASELINE_PATH}: 无法解析 JSON`);
      return;
    }
    const schemaErrors = validatePerfBaseline(parsed);
    if (schemaErrors.length > 0) {
      errors.push(...schemaErrors);
      return;
    }
    const baseline = parsed as PerfBaseline;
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
    for (const doc of README_PERF_DOCS) {
      const text = readDoc(doc.path);
      if (text === null) continue;
      const actual = extractManagedBlock(text, README_PERF_START, README_PERF_END);
      if (actual === null) continue;
      const expected = renderReadmePerfSnippet(baseline, doc.locale);
      if (actual !== expected) {
        errors.push(
          `${doc.path}: perf-baseline 摘要区块与 ${PERF_BASELINE_PATH} 不一致（禁止手工修改；请通过 CI perf-baseline.yml 或 pnpm run sync:perf-docs 同步）`,
        );
      }
    }
  }
};

/** 以 package.json 的 engines.node 与 packageManager 为 SSOT，校验 .node-version、工作流与核心文档。 */
const checkToolchainSync = (
  rootDir: string,
  pkg: PackageJsonShape,
  readDoc: ReadDocFn,
  errors: string[],
): void => {
  const nodeMajor = /\b(\d+)\b/.exec(String(pkg.engines?.node ?? ''))?.[1];
  if (nodeMajor) {
    const nodeVersionPath = resolve(rootDir, '.node-version');
    if (existsSync(nodeVersionPath)) {
      const pinned = readFileSync(nodeVersionPath, 'utf8').trim();
      if (pinned !== nodeMajor) {
        errors.push(
          `.node-version: 版本 ${pinned} 与 package.json engines.node (${nodeMajor}) 不一致`,
        );
      }
    }

    const wfDir = resolve(rootDir, '.github/workflows');
    if (existsSync(wfDir)) {
      const wfFiles = readdirSync(wfDir)
        .filter((f) => /\.ya?ml$/.test(f))
        .sort();
      for (const name of wfFiles) {
        const rel = `.github/workflows/${name}`;
        const wfText = readDoc(rel);
        if (wfText === null) continue;
        for (const match of wfText.matchAll(/^\s*node-version:\s*['"]?(\d+)['"]?\s*(?:#.*)?$/gm)) {
          if (match[1] !== nodeMajor) {
            errors.push(
              `${rel}: node-version (${String(match[1])}) 与 package.json engines.node (${nodeMajor}) 不一致`,
            );
          }
        }
      }
    }

    const nodeRe = new RegExp(`Node\\s*(?:>=\\s*)?${nodeMajor}\\b`, 'i');
    for (const relPath of TOOLCHAIN_NODE_DOCS) {
      const text = readDoc(relPath);
      if (text !== null && !nodeRe.test(text)) {
        errors.push(`${relPath}: 未与 package.json engines.node (Node ${nodeMajor}+) 同步`);
      }
    }
  }

  const pnpmMajor = /^pnpm@(\d+)\b/.exec(String(pkg.packageManager ?? ''))?.[1];
  if (pnpmMajor) {
    const pnpmRe = new RegExp(`\\bpnpm\\s*${pnpmMajor}\\b`, 'i');
    for (const relPath of TOOLCHAIN_PNPM_DOCS) {
      const text = readDoc(relPath);
      if (text !== null && !pnpmRe.test(text)) {
        errors.push(`${relPath}: 未与 package.json packageManager (pnpm ${pnpmMajor}) 同步`);
      }
    }
  }
};

const ZH_FOLD_RE = /<details>\s*<summary>[^<\n]*简体中文[^<\n]*<\/summary>/i;

const stripHtmlComments = (raw: string): string => raw.replace(/<!--[\s\S]*?-->/g, ' ');

const stripInlineNonProse = (text: string): string =>
  text
    .replace(/`[^`\n]+`/g, ' ')
    .replace(/https?:\/\/[^\s)>]+/g, ' ')
    .replace(/<\/?[A-Za-z][A-Za-z0-9-]*\b[^>]*>/g, ' ');

/** 多语言折叠块（如 `<details><summary>简体中文</summary>`）必须置顶，不得塞在正文下方。 */
const checkBilingualFoldPlacement = (
  liveDocs: string[],
  readDoc: ReadDocFn,
  errors: string[],
): void => {
  const candidates = [...new Set([...liveDocs, '.github/PULL_REQUEST_TEMPLATE.md'])];
  for (const relPath of candidates) {
    const content = readDoc(relPath);
    if (content === null) continue;
    const cleaned = stripHtmlComments(stripCodeFences(content)).replace(/`[^`\n]+`/g, ' ');
    const match = ZH_FOLD_RE.exec(cleaned);
    if (!match) continue;
    const before = cleaned.slice(0, match.index);
    const beforeEnWords = stripInlineNonProse(before).match(/\b[A-Za-z]{3,}\b/g) ?? [];
    if (/^##\s+/m.test(before) || beforeEnWords.length >= 3) {
      errors.push(
        `${relPath}: 多语言折叠块 <details><summary>简体中文</summary> 必须置顶，不得塞在正文下方`,
      );
    }
  }
};

/** 校验仓内文档不变量，返回人类可读的错误列表。 */
export const verifyDocs = (rootDir: string): string[] => {
  const errors: string[] = [];
  const pkgPath = resolve(rootDir, 'package.json');
  if (!existsSync(pkgPath)) {
    return ['缺少 package.json，无法校验脚本与文档不变量'];
  }
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as PackageJsonShape;
  const knownScripts = new Set(Object.keys(pkg.scripts ?? {}));

  const liveDocs = collectLiveDocs(rootDir);
  const docCache = new Map<string, string | null>();
  const readDoc: ReadDocFn = (relPath) => {
    if (docCache.has(relPath)) return docCache.get(relPath) ?? null;
    const full = resolve(rootDir, relPath);
    const value = existsSync(full) ? readFileSync(full, 'utf8') : null;
    docCache.set(relPath, value);
    return value;
  };

  for (const relFile of liveDocs) {
    const content = readDoc(relFile);
    if (content === null) continue;

    checkLinksAndPaths(rootDir, relFile, content, errors);
    if (isAgentsDoc(relFile)) {
      checkAgentsCodeFenceCommands(rootDir, relFile, content, errors);
      checkAgentsInlineGlobs(rootDir, relFile, content, errors);
    }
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

  const prTemplate = readDoc('.github/PULL_REQUEST_TEMPLATE.md');
  if (prTemplate !== null) {
    checkCommands('.github/PULL_REQUEST_TEMPLATE.md', prTemplate, knownScripts, errors);
  }

  const liveDocsSet = new Set(liveDocs);
  for (const relFile of collectDocsMarkdownFiles(rootDir)) {
    if (liveDocsSet.has(relFile)) continue;
    const content = readDoc(relFile);
    if (content !== null) {
      checkRelativeMarkdownLinksAndImages(rootDir, relFile, content, errors);
    }
  }

  for (const relFile of ARCHITECTURE_REGRESSION_DOCS) {
    const content = readDoc(relFile);
    if (content !== null) {
      checkStaleArchitecturePhrases(relFile, content, errors);
    }
  }

  checkBilingualReadmeParity(readDoc('README.md'), readDoc('README.zh-CN.md'), errors);
  checkBilingualFoldPlacement(liveDocs, readDoc, errors);
  checkToolchainSync(rootDir, pkg, readDoc, errors);
  checkDocsBilingualParityAndIndex(rootDir, readDoc, errors);
  checkGateScriptsDocumented(pkg, readDoc, errors);
  checkSingleSourcesOfTruth(rootDir, liveDocs, readDoc, errors);
  return errors;
};

const main = (): void => {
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
