import { beforeAll, describe, expect, it } from 'vitest';
import {
  ALL_GAME_LEVELS,
  gameLevelBySlug as nngLevelBySlug,
  gameLevelsInWorld,
} from '../games/game-registry';
import { getLemmaInspectorDoc, getTacticInspectorDoc } from '../games/nng-tactic-docs';
import { messagesFor } from '../i18n';
import {
  nngLemmaTags,
  renderAutocompleteList,
  renderGameMarkdown,
  renderGoalCard,
  renderInlineCode,
  renderInventoryDocPanel,
  renderInventoryFilter,
  renderInventoryLemmas,
  renderInventoryTactics,
  renderNewUnlockCards,
  renderProofTimeline,
  renderUnlockLines,
} from './nng-level-markup';

let g: ReturnType<typeof messagesFor>['game'];
beforeAll(() => {
  g = messagesFor('zh').game;
});

describe('renderInlineCode / renderGameMarkdown', () => {
  it('转义 HTML 后渲染行内代码与 LaTeX 数学（含所有符号与上下标分支）', () => {
    expect(renderInlineCode('plain <tag>')).toContain('&lt;tag&gt;');
    expect(renderInlineCode('`a`')).toContain('<code');
    expect(renderInlineCode('`a` tail')).toContain(' tail');
    expect(renderInlineCode('$a \\implies b$')).toContain('⇒');
    expect(renderInlineCode('$a \\neq b$')).toContain('≠');
    expect(renderInlineCode('$a \\not= b$')).toContain('≠');
    expect(renderInlineCode('$a \\leq b$')).toContain('≤');
    expect(renderInlineCode('$a \\le b$')).toContain('≤');
    expect(renderInlineCode('$a \\geq b$')).toContain('≥');
    expect(renderInlineCode('$a \\ge b$')).toContain('≥');
    expect(renderInlineCode('$a \\times b$')).toContain('×');
    expect(renderInlineCode('$a \\cdot b$')).toContain('·');
    expect(renderInlineCode('$x^{12}$')).toContain('<sup>12</sup>');
    expect(renderInlineCode('$x^2$')).toContain('<sup>2</sup>');
    expect(renderInlineCode('$a + b = c$')).toContain('whitespace-nowrap');
    expect(renderInlineCode('a `x` b `y` c')).toContain('c');
  });

  it('渲染标题、围栏代码、列表、引用、分隔线与段落等 Markdown 块', () => {
    const markdown = [
      '# H1',
      '## H2',
      '### H3',
      '#### H4',
      '',
      '```lean',
      'theorem t : True := trivial',
      '```',
      '',
      '- item one',
      '  continued',
      '- item two',
      '',
      '1. first',
      '   continued',
      '2. second',
      '',
      '> quoted',
      '> line two',
      '',
      '---',
      '',
      'Paragraph with **bold**, *italic* and [link](https://example.com) plus `code`.',
      'Second paragraph line.',
    ].join('\n');
    const html = renderGameMarkdown(markdown);
    expect(html).toContain('<h2');
    expect(html).toContain('<h3');
    expect(html).toContain('<h4');
    expect(html).toContain('H4');
    expect(html).toContain('<pre');
    expect(html).toContain('<ul');
    expect(html).toContain('continued');
    expect(html).toContain('<ol');
    expect(html).toContain('<blockquote');
    expect(html).toContain('<hr');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<em>italic</em>');
    expect(html).toContain('rel="noreferrer noopener"');
    expect(html).toContain('Second paragraph line.');

    // 未闭合围栏代码也应收敛到结束，空行与纯空白输入不生成空壳
    expect(renderGameMarkdown('```\nunclosed')).toContain('unclosed');
    expect(renderGameMarkdown('   \n\n')).toBe('');
  });
});

describe('renderUnlockLines / renderNewUnlockCards', () => {
  it('按战术、定理与定义输出胜利解锁条目，并跳过隐藏的新战术卡片', () => {
    const tacticLevel = nngLevelBySlug('tutorial-1')!;
    const withTheorem = ALL_GAME_LEVELS.find((level) => level.unlocksTheorems.length > 0);
    const withDefinition = ALL_GAME_LEVELS.find((level) => level.unlocksDefinitions.length > 0);
    expect(withTheorem).toBeDefined();
    expect(withDefinition).toBeDefined();

    const html = [
      renderUnlockLines('zh', tacticLevel),
      renderUnlockLines('en', withTheorem!),
      renderUnlockLines('en', withDefinition!),
    ].join('');
    expect(html).toContain('rfl');
    expect(html).toContain(withTheorem!.unlocksTheorems[0]!.name);
    expect(html).toContain(withDefinition!.unlocksDefinitions[0]!.name);

    const cards = renderNewUnlockCards('en', nngLevelBySlug('tutorial-2')!);
    expect(cards).toContain('rw');
    expect(cards).not.toContain('repeat');
    expect(renderNewUnlockCards('zh', withDefinition!)).toContain('定义');
    expect(renderNewUnlockCards('zh', nngLevelBySlug('tutorial-1')!)).toContain('details');
  });
});

describe('renderInventoryTactics / Filter / Lemmas / DocPanel', () => {
  it('渲染战术药丸、定理标签与分组列表，并覆盖零定理关卡', () => {
    const withRev = nngLevelBySlug('tutorial-2')!;
    expect(renderInventoryTactics(withRev)).toContain('rw [← ...]');
    expect(renderInventoryTactics(withRev)).toContain('data-nng-tactic="rfl"');

    const noLemmas = nngLevelBySlug('tutorial-1')!;
    expect(renderInventoryFilter('zh', noLemmas)).toBe('');
    expect(renderInventoryLemmas('zh', noLemmas)).toContain('—');

    expect(nngLemmaTags('add_zero')).toEqual(['add']);
    expect(nngLemmaTags('')).toEqual([]);

    const withLemmas = nngLevelBySlug('addition-4')!;
    const filter = renderInventoryFilter('en', withLemmas);
    expect(filter).toContain('data-nng-lemma-tag="all"');
    expect(filter).toContain('data-nng-lemma-tag="add"');
    expect(filter).toContain(
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1',
    );
    expect(filter).not.toMatch(/(?:^|\s)focus:outline-none(?:\s|$)/);
    const list = renderInventoryLemmas('en', withLemmas);
    expect(list).toContain('data-nng-lemma="add_zero"');
    expect(list).toContain('data-nng-lemma-group');

    const singleLemmaLevel = gameLevelsInWorld('tutorial').find(
      (level) => level.unlockedLemmas.length > 0 && level.unlockedLemmas.length <= 4,
    );
    if (singleLemmaLevel) {
      expect(renderInventoryLemmas('zh', singleLemmaLevel)).not.toBe('');
    }
  });

  it('渲染战术与定理说明书面板，支持禁用态、示例与无默认执行按钮', () => {
    const level = nngLevelBySlug('addition-2')!;
    const tacticDoc = getTacticInspectorDoc('induction', level);
    const tacticHtml = renderInventoryDocPanel(tacticDoc, 'zh', g, { actionsDisabled: false });
    expect(tacticHtml).toContain('data-role="nng-doc-insert"');
    expect(tacticHtml).toContain('data-nng-doc-example');

    const lemmaDoc = getLemmaInspectorDoc('zero_add', true, true);
    const lemmaHtml = renderInventoryDocPanel(lemmaDoc, 'en', g, { actionsDisabled: true });
    expect(lemmaHtml).toContain('disabled');
    expect(lemmaHtml).toContain('data-role="nng-doc-run"');
    for (const role of ['nng-doc-insert', 'nng-doc-run'] as const) {
      const match = lemmaHtml.match(new RegExp(`data-role="${role}"[\\s\\S]*?class="([^"]+)"`));
      expect(match, `missing class for ${role}`).not.toBeNull();
      expect(match![1]).toContain('max-[1024px]:min-h-11');
      expect(match![1]).toContain('touch:min-h-11');
    }

    const minimalDoc = {
      kind: 'lemma' as const,
      id: 'custom',
      title: 'custom',
      signature: 'custom : True',
      summary: { zh: '简写', en: 'short' },
      examples: [],
      insertSnippet: 'exact custom',
    };
    const minimalHtml = renderInventoryDocPanel(minimalDoc, 'zh', g, { actionsDisabled: false });
    expect(minimalHtml).not.toContain('data-role="nng-doc-run"');
    expect(minimalHtml).toContain('data-role="nng-doc-close"');
  });
});

describe('renderGoalCard / renderProofTimeline / renderAutocompleteList', () => {
  it('Goal 卡片覆盖空目标回退、多子目标、plain/lean 模式与历史态', () => {
    const emptyCard = renderGoalCard('', 'Initial', true, g);
    expect(emptyCard).toContain('data-role="nng-live-goal"');
    expect(renderGoalCard('a = b', 'Plain', false, g, '', 'en', 'lean')).toContain(
      'data-goal-mode="lean"',
    );
    expect(renderGoalCard('case zero\n⊢', 'Fallback', true, g, '', 'zh', 'plain')).toContain(
      'case zero',
    );

    const multi = renderGoalCard(
      'case zero\n⊢ 0 = 0\n\ncase succ\nd : ℕ\nhd : 0 + d = d\n⊢ succ d = succ d',
      'Goal',
      true,
      g,
      '<button>act</button>',
      'zh',
      'plain',
    );
    expect(multi).toContain('data-role="nng-pending-subgoals"');
    expect(multi).toContain('d : ℕ');
    expect(multi).toContain('nng-pending-subgoals');
    expect(renderGoalCard('case zero\n⊢ P', 'Goal', false, g)).not.toContain(
      'data-role="nng-pending-subgoals"',
    );

    const noFields = renderGoalCard('⊢ True', 'Goal', true, g, '', 'en', 'lean');
    expect(noFields).toContain('Active Goal');
    expect(noFields).toContain('True');
  });

  it('时间线渲染步骤标签、历史横幅、通关卡片与重放/回退按钮', () => {
    const entries = [
      { tactic: 'rw [h]', goalAfter: 'x : ℕ\n⊢ x = x' },
      { tactic: 'rfl', goalAfter: '' },
    ];
    const cta = { href: '/zh/game/tutorial-2', label: 'Next', isFinal: false };
    const live = renderProofTimeline('x : ℕ\n⊢ 2 * x = 2 * x', entries, false, g, {
      viewedStep: 1,
      locale: 'en',
      goalMode: 'lean',
    });
    expect(live).toContain('data-nng-step-tab="1"');
    expect(live).toContain('data-role="nng-history-banner"');
    const jumpLatestMatch = live.match(/data-role="nng-jump-latest"[\s\S]*?class="([^"]+)"/);
    expect(jumpLatestMatch).not.toBeNull();
    expect(jumpLatestMatch![1]).toContain('max-[1024px]:min-h-11');
    expect(jumpLatestMatch![1]).toContain('touch:min-h-11');
    expect(live).toContain('data-nng-rewind="1"');
    expect(live).toContain(`aria-label="${g.stepsTitle}"`);
    expect(live).toContain('id="nng-step-tab-0"');
    expect(live).toContain('aria-controls="nng-step-panel"');
    expect(live).toMatch(/id="nng-step-tab-0"[^>]*tabindex="-1"/);
    expect(live).toMatch(/id="nng-step-tab-1"[^>]*tabindex="0"/);
    expect(live).toContain('id="nng-step-panel" role="tabpanel"');

    const latest = renderProofTimeline('⊢ True', entries, false, g, { victoryCta: cta });
    expect(latest).toContain('data-nng-rewind="1"');
    expect(latest).not.toContain('data-role="nng-history-banner"');

    const clearedWithCta = renderProofTimeline('⊢ True', entries, true, g, { victoryCta: cta });
    expect(clearedWithCta).toContain('data-role="nng-timeline-next-cta"');
    expect(clearedWithCta).toContain('data-role="nng-timeline-replay"');

    const clearedFinal = renderProofTimeline('⊢ True', entries, true, g, {
      victoryCta: { href: '/zh/game#game-nng', label: 'Map', isFinal: true },
    });
    expect(clearedFinal).toContain('data-role="nng-timeline-map-cta"');

    const clearedNoCta = renderProofTimeline('⊢ True', entries, true, g, { viewedStep: 99 });
    expect(clearedNoCta).toContain('data-role="nng-timeline-cleared"');
    expect(clearedNoCta).not.toContain('nng-timeline-replay');

    const historyOfCleared = renderProofTimeline('⊢ True', entries, true, g, { viewedStep: 0 });
    expect(historyOfCleared).toContain('data-role="nng-history-banner"');
    expect(historyOfCleared).toContain('data-nng-rewind="0"');

    // 步骤 goalAfter 为空时回退到初始 Goal；空 entries 也可渲染
    const emptyGoal = renderProofTimeline('⊢ True', entries, false, g, { viewedStep: 2 });
    expect(emptyGoal).toContain('True');
    expect(renderProofTimeline('⊢ True', [], false, g)).toContain('data-nng-step-tab="0"');
  });

  it('自动补全列表为空时返回空串，否则渲染带选中态的战术/定理候选', () => {
    expect(renderAutocompleteList([], 0, g)).toBe('');
    const items = [
      {
        kind: 'tactic' as const,
        label: 'rw',
        detail: 'use `rw [h]`',
        nextValue: 'rw []',
        nextCaret: 4,
      },
      {
        kind: 'lemma' as const,
        label: 'add_zero',
        detail: 'sig',
        nextValue: 'rw [add_zero]',
        nextCaret: 13,
      },
    ];
    const html = renderAutocompleteList(items, 1, g);
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain('aria-selected="false"');
    expect(html).toContain('id="nng-step-autocomplete-option-1"');
    expect(html).toContain('data-nng-ac-index="1"');
    expect(html).toContain('role="option"');
    expect(html).toContain('role="presentation"');
    expect(html).not.toContain('<button');
    expect(html).toContain('rw [h]');
    expect(html).not.toContain('`');
    expect(html).not.toContain('truncate');
    expect(html).toContain('min-w-0 flex-1 break-normal text-right font-sans');
    const activeFirst = renderAutocompleteList(items, 0, g);
    expect(activeFirst).toContain('策略用法');
    expect(activeFirst).toContain('rw');
    expect(activeFirst).toMatch(
      /class="shrink-0 whitespace-nowrap font-mono text-xs font-bold">rw<\/span>/,
    );
    expect(activeFirst).toMatch(/id="nng-step-autocomplete-option-0"[\s\S]*?aria-selected="true"/);
  });
});
