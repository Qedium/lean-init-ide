// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { CHALLENGES } from '../challenges/challenges';
import { TOWER_FLOORS } from '../challenges/proof-tower-floors';
import { LOGIC_LEVELS } from '../games/games-logic';
import { SET_THEORY_LEVELS } from '../games/games-set-theory';
import { NNG_LEVELS, NNG_WORLDS } from '../games/nng-levels';
import { localizedAt } from './content-store';
import { loadChallengesContent } from './challenges-content';
import { loadGamesContent } from './games-content';
import { LOCALE_CONTENT_REGISTRY } from './locale-content';
import { DEFAULT_LOCALE, LOCALES, type Locale } from './locale-meta';

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), 'utf8');

const collectPaths = (value: unknown, path: string, out: string[]): void => {
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectPaths(item, `${path}[${index}]`, out));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      collectPaths(child, path ? `${path}.${key}` : key, out);
    }
    return;
  }
  out.push(`${path}:${typeof value}`);
};

type LoadedContent = {
  locale: Locale;
  games: Awaited<ReturnType<typeof loadGamesContent>>;
  challenges: Awaited<ReturnType<typeof loadChallengesContent>>;
};

let contents: LoadedContent[] = [];
let baseContent: LoadedContent;

beforeAll(async () => {
  contents = await Promise.all(
    LOCALES.map(async (locale) => ({
      locale,
      games: await loadGamesContent(locale),
      challenges: await loadChallengesContent(locale),
    })),
  );
  baseContent = contents.find((entry) => entry.locale === DEFAULT_LOCALE) ?? contents[0]!;
});

describe('多语种内容按域按语种拆分', () => {
  it('结构元数据文件不再内联 { zh, en } 文案字面量', () => {
    const structuralFiles = [
      'src/challenges/challenges.ts',
      'src/challenges/proof-tower-floors.ts',
      'src/challenges/proof-tower-floors-extra.ts',
      'src/games/content-localize.ts',
      'src/games/games-logic.ts',
      'src/games/games-set-theory.ts',
      'src/games/nng-worlds.ts',
      'src/games/nng-lemma-docs-data.ts',
      'src/games/nng-levels-tutorial.ts',
      'src/games/nng-levels-addition.ts',
      'src/games/nng-levels-multiplication.ts',
      'src/games/nng-levels-power.ts',
      'src/games/nng-levels-implication.ts',
      'src/games/nng-levels-advanced-addition.ts',
      'src/games/nng-levels-le.ts',
      'src/games/nng-levels-advanced-multiplication.ts',
      'src/games/nng-levels-algorithm.ts',
    ];
    for (const file of structuralFiles) {
      const source = read(file);
      expect(source, file).not.toMatch(/\{\s*zh:\s*['"`]/);
      expect(source, file).not.toMatch(/,\s*en:\s*['"`]/);
    }
  });

  it('所有注册语种的挑战与游戏内容包结构完全对称', () => {
    for (const entry of contents) {
      const baseChallenges: string[] = [];
      const challenges: string[] = [];
      collectPaths(baseContent.challenges, '', baseChallenges);
      collectPaths(entry.challenges, '', challenges);
      expect(challenges, `${entry.locale}.challenges`).toEqual(baseChallenges);

      const baseGames: string[] = [];
      const games: string[] = [];
      collectPaths(baseContent.games, '', baseGames);
      collectPaths(entry.games, '', games);
      expect(games, `${entry.locale}.games`).toEqual(baseGames);
    }
  });

  it('结构元数据对象通过懒加载内容包按语种解析文案', () => {
    const challenge = CHALLENGES[0]!;
    expect(challenge.title.zh).not.toBe('');
    expect(challenge.title.en).not.toBe('');
    expect(challenge.title.zh).not.toBe(challenge.title.en);
    expect(localizedAt('challenges', challenge.slug, 'title')).toEqual(challenge.title);

    const nngLevel = NNG_LEVELS[0]!;
    expect(nngLevel.title.zh).not.toBe(nngLevel.title.en);
    expect(nngLevel.statement.zh).toBe(nngLevel.statement.en);
    expect(nngLevel.hints[0]!.text.zh).not.toBe('');
    expect(nngLevel.hints[0]!.text.en).not.toBe('');
    expect(NNG_WORLDS[0]!.title.zh).not.toBe(NNG_WORLDS[0]!.title.en);

    for (const level of [...SET_THEORY_LEVELS, ...LOGIC_LEVELS]) {
      expect(level.title.zh, level.slug).not.toBe(level.title.en);
      expect(level.story.zh, level.slug).not.toBe(level.story.en);
    }

    for (const floor of TOWER_FLOORS) {
      expect(floor.title.zh, floor.id).not.toBe(floor.title.en);
      expect(floor.deck[0]!.label.zh, floor.id).not.toBe(floor.deck[0]!.label.en);
    }
  });

  it('内容包只导出当前语种文案，不携带其他语种字段', () => {
    for (const entry of contents) {
      const serializedChallenges = JSON.stringify(entry.challenges.challenges['even-plus-even']);
      const serializedGames = JSON.stringify(entry.games.levels['nng:tutorial-1']);
      for (const other of LOCALES) {
        if (other === entry.locale) continue;
        expect(serializedChallenges, `${entry.locale}.challenges`).not.toContain(`"${other}":`);
        expect(serializedGames, `${entry.locale}.games`).not.toContain(`"${other}":`);
      }
    }
  });

  it('中央语种内容注册表为每个注册语种登记独立懒加载器', () => {
    expect(Object.keys(LOCALE_CONTENT_REGISTRY).sort()).toEqual([...LOCALES].sort());
    const domains = [
      'core',
      'nng',
      'challenges',
      'lessons',
      'lessonsPages',
      'gamesContent',
      'challengesContent',
    ] as const;
    const source = read('src/i18n/locale-content.ts');
    for (const locale of LOCALES) {
      for (const domain of domains) {
        expect(typeof LOCALE_CONTENT_REGISTRY[locale][domain], `${locale}.${domain}`).toBe(
          'function',
        );
      }
      const contentPaths = [
        `./core/${locale}`,
        `./nng/${locale}`,
        `./challenges/${locale}`,
        `./lessons/${locale}`,
        `./lessons-${locale}`,
        `./games-content/${locale}`,
        `./challenges-content/${locale}`,
      ];
      for (const path of contentPaths) {
        expect(source, `locale-content 缺少动态导入 ${path}`).toContain(`import('${path}')`);
      }
    }
  });

  it('运行时入口不静态导入任何单语种内容包，避免首屏 chunk 随语种膨胀', () => {
    const runtimeEntryFiles = [
      'src/i18n/index.ts',
      'src/i18n/locale-content.ts',
      'src/i18n/core/index.ts',
      'src/i18n/nng/index.ts',
      'src/i18n/challenges/index.ts',
      'src/i18n/lessons/index.ts',
      'src/i18n/games-content/index.ts',
      'src/i18n/challenges-content/index.ts',
    ];
    const staticLocaleImportRe =
      /\bfrom\s+['"](?:\.\.?\/)+(?:core|nng|challenges|lessons|games-content|challenges-content)\/(?:zh|en|[a-z]{2})['"]|\bfrom\s+['"](?:\.\.?\/)+lessons-(?:zh|en|[a-z]{2})['"]|\bfrom\s+['"]\.\/(?:zh|en)['"]/;
    for (const file of runtimeEntryFiles) {
      expect(read(file), file).not.toMatch(staticLocaleImportRe);
    }
  });
});
