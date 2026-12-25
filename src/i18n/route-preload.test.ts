// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { challengesContentFor } from './challenges-content';
import { coreMessagesFor } from './core';
import { gamesContentFor } from './games-content';
import { lessonsFor } from './lessons';
import {
  preloadRouteContent,
  routeContentDomains,
  shouldSkipSpeculativePreload,
} from './route-preload';

describe('routeContentDomains', () => {
  it('按页面类型返回去重且始终包含 core 的懒加载域列表', () => {
    expect(routeContentDomains('home')).toEqual(['core', 'lessons']);
    expect(routeContentDomains('lesson')).toEqual(['core', 'lessons', 'lessonsPages']);
    expect(routeContentDomains('challenges')).toEqual(['core', 'challenges', 'challengesContent']);
    expect(routeContentDomains('challenge')).toEqual(['core', 'challenges', 'challengesContent']);
    expect(routeContentDomains('game')).toEqual(['core', 'nng', 'gamesContent']);
    expect(routeContentDomains('gameLevel')).toEqual(['core', 'nng', 'gamesContent']);
    expect(routeContentDomains('playground')).toEqual(['core']);
    expect(routeContentDomains('playground', { hasChallengeQuery: true })).toEqual([
      'core',
      'challenges',
      'challengesContent',
    ]);
    expect(routeContentDomains('privacy')).toEqual(['core']);
    expect(routeContentDomains('notFound')).toEqual(['core']);
  });
});

describe('preloadRouteContent', () => {
  it('并行加载目标页面对应的语种内容域并写入内存缓存', async () => {
    await preloadRouteContent('en', 'lesson');
    expect(coreMessagesFor('en').nav.home).not.toBe('');
    expect(lessonsFor('en').length).toBeGreaterThan(0);

    await preloadRouteContent('zh', 'gameLevel');
    expect(gamesContentFor('zh').worlds).toBeDefined();

    await preloadRouteContent('en', 'playground', { hasChallengeQuery: true });
    expect(challengesContentFor('en').challenges).toBeDefined();
  });
});

describe('shouldSkipSpeculativePreload', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('在省流模式开启时返回 true，其余情况允许投机预取', () => {
    vi.stubGlobal('navigator', { connection: { saveData: true } });
    expect(shouldSkipSpeculativePreload()).toBe(true);

    vi.stubGlobal('navigator', { connection: { saveData: false } });
    expect(shouldSkipSpeculativePreload()).toBe(false);

    vi.stubGlobal('navigator', {});
    expect(shouldSkipSpeculativePreload()).toBe(false);
  });
});
