import { describe, expect, it } from 'vitest';
import { TOWER_FLOORS } from '../challenges/proof-tower';
import type { TowerFloor } from '../challenges/proof-tower-types';
import { challengesMessagesFor } from '../i18n/challenges';
import {
  FLOOR_PILL_BASE,
  formatShieldBadgeText,
  formatTowerGoalProgress,
  renderDeckButtons,
  renderFloorPills,
  renderMonsterSvg,
  renderTowerHints,
  stripLeadingGlyph,
} from './proof-tower-markup';

const floor = TOWER_FLOORS[0] as TowerFloor;
const countOccurrences = (text: string, needle: string): number => text.split(needle).length - 1;

const withEmptyHints = (): TowerFloor => ({
  ...floor,
  hints: [],
});

describe('stripLeadingGlyph', () => {
  it('剥离前置 ↩ / ↺ 与其后空白', () => {
    expect(stripLeadingGlyph('↩ Undo step')).toBe('Undo step');
    expect(stripLeadingGlyph('↺ Reset floor')).toBe('Reset floor');
    expect(stripLeadingGlyph('↩   padded')).toBe('padded');
    expect(stripLeadingGlyph('↺\tTabbed')).toBe('Tabbed');
  });

  it('对普通文本与内部图标保持原样', () => {
    expect(stripLeadingGlyph('plain text')).toBe('plain text');
    expect(stripLeadingGlyph('step ↩ undo')).toBe('step ↩ undo');
    expect(stripLeadingGlyph('')).toBe('');
    expect(stripLeadingGlyph('↩')).toBe('');
  });
});

describe('formatShieldBadgeText', () => {
  it('按英文与中文语言输出护盾徽章文本并覆盖 0 边界', () => {
    expect(formatShieldBadgeText('en', 0)).toBe('Shields 0');
    expect(formatShieldBadgeText('en', 1)).toBe('Shields 1');
    expect(formatShieldBadgeText('en', 5)).toBe('Shields 5');
    expect(formatShieldBadgeText('zh', 0)).toBe('护盾 0');
    expect(formatShieldBadgeText('zh', 3)).toBe('护盾 3');
  });
});

describe('formatTowerGoalProgress', () => {
  it('已通关或无目标时英语/中文均返回 0 护盾文案', () => {
    const en = challengesMessagesFor('en').tower;
    const zh = challengesMessagesFor('zh').tower;

    expect(formatTowerGoalProgress(en, floor, 3, 0, true)).toBe('0 shields left');
    expect(formatTowerGoalProgress(en, floor, 0, 0, false)).toBe('0 shields left');
    expect(formatTowerGoalProgress(zh, floor, 3, 0, true)).toBe('护盾清零');
    expect(formatTowerGoalProgress(zh, floor, 0, 0, false)).toBe('护盾清零');
  });

  it('多目标显示剩余子目标数，单目标显示剩余步数并钳制到 1', () => {
    const en = challengesMessagesFor('en').tower;
    const zh = challengesMessagesFor('zh').tower;

    expect(formatTowerGoalProgress(en, floor, 2, 0, false)).toBe('2 subgoals left');
    expect(formatTowerGoalProgress(zh, floor, 2, 0, false)).toBe('剩余子目标 2');
    expect(formatTowerGoalProgress(en, floor, 1, 0, false)).toBe(
      `1 goal · ${floor.parSteps} ${floor.parSteps === 1 ? 'step' : 'steps'} left`,
    );
    expect(formatTowerGoalProgress(zh, floor, 1, 0, false)).toBe(
      `目标 1 个 · 还差 ${floor.parSteps} 步`,
    );
    expect(formatTowerGoalProgress(en, floor, 1, 999, false)).toBe('1 goal · 1 step left');
    expect(formatTowerGoalProgress(zh, floor, 1, 999, false)).toBe('目标 1 个 · 还差 1 步');
  });
});

describe('renderMonsterSvg', () => {
  it('输出结构合法的 SVG 并根据怪物与目标类型渲染轮廓', () => {
    const svg = renderMonsterSvg('slime', 'eq', 1, false);

    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
    expect(svg).toContain('data-goal-kind="eq"');
    expect(svg).toContain('text-ok');
    expect(svg).toContain('aria-hidden="true"');
    expect(countOccurrences(svg, '<svg')).toBe(1);
    expect(countOccurrences(svg, '</svg>')).toBe(1);
  });

  it('护盾数大于 1 时显示数量徽章，已通关时切换为勾选状态并隐藏徽章', () => {
    const shielded = renderMonsterSvg('titan', 'and', 3, false);
    expect(shielded).toContain('>3</text>');

    const singleShield = renderMonsterSvg('slime', 'or', 1, false);
    expect(singleShield).not.toContain('</text>');

    const cleared = renderMonsterSvg('king', 'eq', 4, true);
    expect(cleared).toContain('text-ok opacity-40');
    expect(cleared).not.toContain('>4</text>');
    expect(cleared).toContain('<path d="M23 33 L29 39 L42 25"');
  });
});

describe('renderFloorPills', () => {
  it('为全部楼层渲染按钮并仅激活当前楼层', () => {
    const html = renderFloorPills('en', 'f7');

    expect(countOccurrences(html, '<button')).toBe(TOWER_FLOORS.length);
    expect(countOccurrences(html, '</button>')).toBe(TOWER_FLOORS.length);
    expect(countOccurrences(html, 'aria-pressed="true"')).toBe(1);
    expect(countOccurrences(html, 'aria-pressed="false"')).toBe(TOWER_FLOORS.length - 1);
    expect(html).toContain('data-tower-floor="f7"');
    expect(html).toContain(FLOOR_PILL_BASE);
    expect(html).toContain('border-accent bg-accent text-accent-contrast');
    expect(html).not.toContain('<script');
  });

  it('中文语言输出楼层徽章且不含未转义标记', () => {
    const html = renderFloorPills('zh', 'f1');
    expect(html).toContain('1F');
    expect(html).toContain('data-tower-floor="f12"');
    expect(html).toContain('aria-pressed="true"');
  });
});

describe('renderDeckButtons', () => {
  it('为每张卡牌渲染按钮并覆盖禁用、rfl 高亮与空卡组', () => {
    const html = renderDeckButtons(floor, 'en', false);
    expect(countOccurrences(html, '<button')).toBe(floor.deck.length);
    expect(countOccurrences(html, '</button>')).toBe(floor.deck.length);
    expect(html).toContain(`data-tower-card="${floor.deck[0]!.id}"`);
    expect(html).not.toContain('\n        disabled');

    const disabled = renderDeckButtons(floor, 'zh', true, true);
    expect(countOccurrences(disabled, 'disabled')).toBeGreaterThanOrEqual(floor.deck.length);
    expect(countOccurrences(disabled, 'ring-ok')).toBe(
      floor.deck.filter((card) => card.action.k === 'rfl').length,
    );

    const emptyDeck: TowerFloor = { ...floor, deck: [] };
    expect(renderDeckButtons(emptyDeck, 'zh', true)).toBe('');
  });

  it('转义卡牌代码、标签与提示中的特殊字符', () => {
    const unsafe: TowerFloor = {
      ...floor,
      deck: [
        {
          ...floor.deck[0]!,
          id: 'unsafe-card',
          code: '<script>alert("x")</script> & code',
          label: { zh: '<script>zh</script> & 标签', en: '<script>en</script> & label' },
          hint: { zh: '<b>zh</b> & 提示', en: '<img src=x onerror=1> & hint' },
        },
      ],
    };
    const zhHtml = renderDeckButtons(unsafe, 'zh', false);
    const enHtml = renderDeckButtons(unsafe, 'en', false);

    expect(zhHtml).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; code');
    expect(zhHtml).toContain('&lt;script&gt;zh&lt;/script&gt; &amp; 标签');
    expect(zhHtml).toContain('&lt;b&gt;zh&lt;/b&gt; &amp; 提示');
    expect(zhHtml).not.toContain('<script>');
    expect(enHtml).toContain('&lt;script&gt;en&lt;/script&gt; &amp; label');
    expect(enHtml).toContain('&lt;img src=x onerror=1&gt; &amp; hint');
    expect(enHtml).not.toContain('<img');
  });
});

describe('renderTowerHints', () => {
  it('为每条提示渲染 details 节点并输出双语步骤标签', () => {
    const enHtml = renderTowerHints(floor, 'en');
    expect(countOccurrences(enHtml, '<details')).toBe(floor.hints.length);
    expect(countOccurrences(enHtml, '</details>')).toBe(floor.hints.length);
    expect(enHtml).toContain(`Hint 1 / ${floor.hints.length}`);
    expect(enHtml).toContain(`Hint ${floor.hints.length} / ${floor.hints.length}`);

    const zhHtml = renderTowerHints(floor, 'zh');
    expect(zhHtml).toContain(`提示 1 / ${floor.hints.length}`);
    expect(zhHtml).toContain(`提示 ${floor.hints.length} / ${floor.hints.length}`);
  });

  it('空提示列表返回空字符串', () => {
    expect(renderTowerHints(withEmptyHints(), 'en')).toBe('');
    expect(renderTowerHints(withEmptyHints(), 'zh')).toBe('');
  });

  it('转义提示内容中的特殊字符与脚本标记', () => {
    const unsafe: TowerFloor = {
      ...floor,
      hints: [{ zh: '<script>zh</script> & 提示', en: '<script>en</script> & hint' }],
    };
    const enHtml = renderTowerHints(unsafe, 'en');
    const zhHtml = renderTowerHints(unsafe, 'zh');

    expect(enHtml).toContain('&lt;script&gt;en&lt;/script&gt; &amp; hint');
    expect(enHtml).not.toContain('<script>en');
    expect(zhHtml).toContain('&lt;script&gt;zh&lt;/script&gt; &amp; 提示');
    expect(zhHtml).not.toContain('<script>zh');
  });
});
