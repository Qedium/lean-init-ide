// @vitest-environment node
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import monacoContribSource from './monaco-contrib.ts?raw';

const EXPECTED_CONTRIB_MODULES = [
  'monaco-editor/editor/contrib/bracketMatching/browser/bracketMatching',
  'monaco-editor/editor/contrib/clipboard/browser/clipboard',
  'monaco-editor/editor/contrib/comment/browser/comment',
  'monaco-editor/editor/contrib/contextmenu/browser/contextmenu',
  'monaco-editor/editor/contrib/find/browser/findController',
  'monaco-editor/editor/contrib/folding/browser/folding',
  'monaco-editor/editor/contrib/hover/browser/hoverContribution',
  'monaco-editor/editor/contrib/snippet/browser/snippetController2',
  'monaco-editor/editor/contrib/suggest/browser/suggestController',
  'monaco-editor/editor/contrib/wordHighlighter/browser/wordHighlighter',
  'monaco-editor/editor/standalone/browser/quickAccess/standaloneCommandsQuickAccess',
  'monaco-editor/editor/standalone/browser/quickAccess/standaloneGotoLineQuickAccess',
] as const;

const extractImports = (source: string): string[] =>
  Array.from(source.matchAll(/^\s*import\s+['"]([^'"]+)['"];\s*$/gm), (match) => match[1]!);

describe('monaco-contrib 导入清单契约', () => {
  it('仅以无重复的副作用 import 引入预期的 12 个 Monaco contribution 模块', () => {
    const imports = extractImports(monacoContribSource);
    expect(imports).toEqual([...EXPECTED_CONTRIB_MODULES]);
    expect(new Set(imports).size).toBe(imports.length);
  });

  it('不引入 editor.main、根入口或任何内置语言包，且不包含运行时导出语句', () => {
    const withoutComments = monacoContribSource.replace(/\/\*[\s\S]*?\*\//g, '').trim();
    const lines = withoutComments
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    expect(lines.length).toBe(EXPECTED_CONTRIB_MODULES.length);
    for (const line of lines) {
      expect(line).toMatch(/^import 'monaco-editor\/editor\/(?:contrib|standalone)\/[^']+';$/);
    }

    const imports = extractImports(monacoContribSource);
    for (const specifier of imports) {
      expect(specifier).not.toBe('monaco-editor');
      expect(specifier).not.toContain('editor.main');
      expect(specifier).not.toContain('basic-languages/');
      expect(specifier).not.toContain('/language/');
      expect(specifier).not.toContain('/languages/');
    }
  });

  it('每个 contribution specifier 均对应 node_modules/monaco-editor/esm/vs 下的真实模块文件', () => {
    for (const specifier of EXPECTED_CONTRIB_MODULES) {
      const subpath = specifier.replace(/^monaco-editor\//, '');
      const resolvedPath = fileURLToPath(
        new URL(`../../node_modules/monaco-editor/esm/vs/${subpath}.js`, import.meta.url),
      );
      expect(existsSync(resolvedPath), `${specifier} -> ${resolvedPath}`).toBe(true);
    }
  });
});

describe('monaco-contrib 动态加载与幂等性', () => {
  it('首次导入按副作用触发全部 contribution 模块且不暴露运行时导出，重复导入保持幂等', async () => {
    vi.resetModules();
    const loadCounts = new Map<string, number>();

    for (const specifier of EXPECTED_CONTRIB_MODULES) {
      loadCounts.set(specifier, 0);
      vi.doMock(specifier, () => {
        loadCounts.set(specifier, (loadCounts.get(specifier) ?? 0) + 1);
        return {};
      });
    }

    try {
      const firstLoad = await import('./monaco-contrib');
      const secondLoad = await import('./monaco-contrib');

      expect(Object.keys(firstLoad)).toEqual([]);
      expect(secondLoad).toBe(firstLoad);

      for (const specifier of EXPECTED_CONTRIB_MODULES) {
        expect(loadCounts.get(specifier), specifier).toBe(1);
      }
    } finally {
      for (const specifier of EXPECTED_CONTRIB_MODULES) {
        vi.doUnmock(specifier);
      }
      vi.resetModules();
    }
  });
});
