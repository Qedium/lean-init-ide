// @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHALLENGES } from '../challenges/challenges';
import { TOWER_FLOORS } from '../challenges/proof-tower-floors';
import { LOGIC_LEVELS } from '../games/games-logic';
import { SET_THEORY_LEVELS } from '../games/games-set-theory';
import { NNG_LEVELS, NNG_WORLDS } from '../games/nng-levels';
import { localizedAt } from './content-store';
import { challengesZhContent } from './challenges-content/zh';
import { challengesEnContent } from './challenges-content/en';
import { gamesZhContent } from './games-content/zh';
import { gamesEnContent } from './games-content/en';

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

describe('双语内容按域按语种拆分', () => {
  it('结构元数据文件不再内联 { zh, en } 文案字面量', () => {
    const structuralFiles = [
      'src/challenges/challenges.ts',
      'src/challenges/proof-tower-floors.ts',
      'src/challenges/proof-tower-floors-extra.ts',
      'src/challenges/proof-tower-rules.ts',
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

  it('中英语种内容包结构完全对称', () => {
    const zhChallenges: string[] = [];
    const enChallenges: string[] = [];
    collectPaths(challengesZhContent, '', zhChallenges);
    collectPaths(challengesEnContent, '', enChallenges);
    expect(enChallenges).toEqual(zhChallenges);

    const zhGames: string[] = [];
    const enGames: string[] = [];
    collectPaths(gamesZhContent, '', zhGames);
    collectPaths(gamesEnContent, '', enGames);
    expect(enGames).toEqual(zhGames);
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

  it('内容包只导出当前语种文案，不携带另一语种字段', () => {
    expect(JSON.stringify(challengesZhContent.challenges['even-plus-even'])).not.toContain('"en":');
    expect(JSON.stringify(challengesEnContent.challenges['even-plus-even'])).not.toContain('"zh":');
    expect(JSON.stringify(gamesZhContent.levels['nng:tutorial-1'])).not.toContain('"en":');
    expect(JSON.stringify(gamesEnContent.levels['nng:tutorial-1'])).not.toContain('"zh":');
  });
});
