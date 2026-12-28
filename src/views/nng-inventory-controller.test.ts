import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buttonClass, ghostButtonClass } from '../components/ui';
import { gameLevelBySlug } from '../games/game-registry';
import { getLemmaInspectorDoc, getTacticInspectorDoc } from '../games/nng-tactic-docs';
import type { Locale } from '../i18n/core';
import { nngMessagesFor } from '../i18n/nng';
import {
  LEMMA_PILL_ACTIVE_CLASS,
  LEMMA_PILL_INACTIVE_CLASS,
  TACTIC_PILL_ACTIVE_CLASS,
  TACTIC_PILL_INACTIVE_CLASS,
} from './nng-level-markup';
import { renderGameLevel } from './nng-level-template';
import { createNngInventoryController } from './nng-inventory-controller';

const q = <T extends HTMLElement = HTMLElement>(
  selector: string,
  root: ParentNode = document.body,
): T => root.querySelector<T>(selector)!;

const mountInventory = (
  slug = 'tutorial-1',
  locale: Locale = 'zh',
  options: { beforeCreate?: (root: HTMLElement) => void } = {},
) => {
  document.body.innerHTML = renderGameLevel(locale, slug);
  const level = gameLevelBySlug(slug)!;
  const g = nngMessagesFor(locale);
  let busy = false;
  let solved = false;
  const insertSnippetToTarget = vi.fn<(snippet: string, cursorOffset?: number) => void>();
  const runSnippetOrQueue = vi.fn<(snippet: string) => void>();
  options.beforeCreate?.(document.body);
  const controller = createNngInventoryController({
    root: document.body,
    locale,
    level,
    g,
    isBusy: () => busy,
    isSolved: () => solved,
    insertSnippetToTarget,
    runSnippetOrQueue,
  });
  return {
    controller,
    level,
    g,
    insertSnippetToTarget,
    runSnippetOrQueue,
    setBusy: (value: boolean) => {
      busy = value;
    },
    setSolved: (value: boolean) => {
      solved = value;
    },
  };
};

const actionButtons = (doc: HTMLElement): HTMLButtonElement[] => [
  ...Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-nng-doc-example]')),
  ...Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-role="nng-doc-insert"]')),
  ...Array.from(doc.querySelectorAll<HTMLButtonElement>('[data-role="nng-doc-run"]')),
];

beforeEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
});

describe('createNngInventoryController', () => {
  describe('初始渲染与右侧选择态同步', () => {
    it('按关卡战术列表渲染药丸并初始化为未选中、说明面板隐藏', () => {
      const { level, g } = mountInventory('tutorial-2');
      const tacticButtons = Array.from(
        document.body.querySelectorAll<HTMLButtonElement>('[data-nng-tactic]'),
      );
      expect(tacticButtons.map((btn) => btn.dataset.nngTactic)).toEqual(level.allowedTactics);
      expect(q('[data-nng-tactic="rw_rev"]').textContent).toBe('rw [← ...]');
      for (const btn of tacticButtons) {
        expect(btn.getAttribute('aria-pressed')).toBe('false');
        expect(btn.className).toBe(TACTIC_PILL_INACTIVE_CLASS);
      }

      const doc = q<HTMLElement>('[data-role="nng-inventory-doc"]');
      expect(doc.hidden).toBe(true);
      expect(doc.innerHTML).toBe('');

      const rwDir = q<HTMLButtonElement>('[data-role="nng-rw-dir"]');
      expect(rwDir.getAttribute('aria-pressed')).toBe('false');
      expect(rwDir.textContent).toBe(g.rwDirForward);
      expect(rwDir.className).toContain(ghostButtonClass);
    });

    it('点击战术药丸切换选中态与说明书，再次点击取消选择', () => {
      const { level, g } = mountInventory('tutorial-2');
      const doc = q<HTMLElement>('[data-role="nng-inventory-doc"]');
      const rwBtn = q<HTMLButtonElement>('[data-nng-tactic="rw"]');
      const rflBtn = q<HTMLButtonElement>('[data-nng-tactic="rfl"]');

      rwBtn.click();
      expect(rwBtn.getAttribute('aria-pressed')).toBe('true');
      expect(rwBtn.className).toBe(TACTIC_PILL_ACTIVE_CLASS);
      expect(rflBtn.getAttribute('aria-pressed')).toBe('false');
      expect(rflBtn.className).toBe(TACTIC_PILL_INACTIVE_CLASS);
      expect(doc.hidden).toBe(false);
      const rwDoc = getTacticInspectorDoc('rw', level);
      expect(doc.textContent).toContain(rwDoc.signature);
      expect(doc.textContent).toContain(rwDoc.summary.zh.replaceAll('`', ''));

      rflBtn.click();
      expect(rwBtn.getAttribute('aria-pressed')).toBe('false');
      expect(rwBtn.className).toBe(TACTIC_PILL_INACTIVE_CLASS);
      expect(rflBtn.getAttribute('aria-pressed')).toBe('true');
      expect(rflBtn.className).toBe(TACTIC_PILL_ACTIVE_CLASS);
      expect(doc.textContent).toContain(getTacticInspectorDoc('rfl', level).signature);

      rflBtn.click();
      expect(rflBtn.getAttribute('aria-pressed')).toBe('false');
      expect(rflBtn.className).toBe(TACTIC_PILL_INACTIVE_CLASS);
      expect(doc.hidden).toBe(true);
      expect(doc.innerHTML).toBe('');

      const rwDir = q<HTMLButtonElement>('[data-role="nng-rw-dir"]');
      rwDir.click();
      expect(rwDir.getAttribute('aria-pressed')).toBe('true');
      expect(rwDir.textContent).toBe(g.rwDirReverse);
      expect(rwDir.className).toContain(buttonClass);
      expect(rwDir.className).toContain('text-[11px]');
      expect(rwDir.className).toContain('max-[1024px]:min-h-11');
      expect(rwDir.className).toContain('touch:min-h-11');
      rwDir.click();
      expect(rwDir.getAttribute('aria-pressed')).toBe('false');
      expect(rwDir.textContent).toBe(g.rwDirForward);
      expect(rwDir.className).toContain(ghostButtonClass);
      expect(rwDir.className).toContain('max-[1024px]:min-h-11');
      expect(rwDir.className).toContain('touch:min-h-11');
    });
  });

  describe('定理药丸与正反向重写切换', () => {
    it('点击定理药丸打开说明书，切换方向会刷新内容并触发填入/执行回调', () => {
      const { g, insertSnippetToTarget, runSnippetOrQueue } = mountInventory('addition-2');
      const doc = q<HTMLElement>('[data-role="nng-inventory-doc"]');
      const rwDir = q<HTMLButtonElement>('[data-role="nng-rw-dir"]');
      const lemmaBtn = q<HTMLButtonElement>('[data-nng-lemma="zero_add"]');

      lemmaBtn.click();
      expect(lemmaBtn.getAttribute('aria-pressed')).toBe('true');
      expect(lemmaBtn.className).toBe(LEMMA_PILL_ACTIVE_CLASS);
      for (const tacticBtn of Array.from(
        document.body.querySelectorAll<HTMLButtonElement>('[data-nng-tactic]'),
      )) {
        expect(tacticBtn.getAttribute('aria-pressed')).toBe('false');
        expect(tacticBtn.className).toBe(TACTIC_PILL_INACTIVE_CLASS);
      }
      expect(doc.hidden).toBe(false);
      const forwardDoc = getLemmaInspectorDoc('zero_add', false, true);
      const reverseDoc = getLemmaInspectorDoc('zero_add', true, true);
      expect(doc.textContent).toContain(forwardDoc.signature);
      expect(doc.textContent).toContain(forwardDoc.insertSnippet);
      expect(forwardDoc.examples.length).toBeGreaterThan(0);

      rwDir.click();
      expect(rwDir.getAttribute('aria-pressed')).toBe('true');
      expect(rwDir.textContent).toBe(g.rwDirReverse);
      expect(rwDir.className).toContain(buttonClass);
      expect(doc.textContent).toContain(reverseDoc.insertSnippet);
      expect(reverseDoc.insertSnippet).not.toBe(forwardDoc.insertSnippet);

      q<HTMLButtonElement>('[data-role="nng-doc-insert"]', doc).click();
      expect(insertSnippetToTarget).toHaveBeenCalledTimes(1);
      expect(insertSnippetToTarget.mock.calls[0]).toEqual([reverseDoc.insertSnippet, undefined]);

      q<HTMLButtonElement>('[data-role="nng-doc-run"]', doc).click();
      expect(runSnippetOrQueue).toHaveBeenCalledTimes(1);
      expect(runSnippetOrQueue).toHaveBeenCalledWith(reverseDoc.insertSnippet);

      const exampleCode = reverseDoc.examples[0]!.code;
      q<HTMLButtonElement>(`[data-nng-doc-example="${exampleCode}"]`, doc).click();
      expect(insertSnippetToTarget).toHaveBeenCalledTimes(2);
      expect(insertSnippetToTarget.mock.calls[1]).toEqual([exampleCode]);

      q<HTMLButtonElement>('[data-role="nng-doc-close"]', doc).click();
      expect(lemmaBtn.getAttribute('aria-pressed')).toBe('false');
      expect(lemmaBtn.className).toBe(LEMMA_PILL_INACTIVE_CLASS);
      expect(doc.hidden).toBe(true);
      expect(doc.innerHTML).toBe('');

      lemmaBtn.click();
      expect(rwDir.getAttribute('aria-pressed')).toBe('true');
      expect(doc.textContent).toContain(reverseDoc.insertSnippet);
    });

    it('英文界面使用英文说明书与按钮文案', () => {
      const { g } = mountInventory('addition-2', 'en');
      const doc = q<HTMLElement>('[data-role="nng-inventory-doc"]');
      q<HTMLButtonElement>('[data-nng-lemma="zero_add"]').click();
      const enDoc = getLemmaInspectorDoc('zero_add', false, true);
      expect(doc.hidden).toBe(false);
      expect(doc.textContent).toContain(g.inventoryDoc.lemmaBadge);
      expect(doc.textContent).toContain(enDoc.signature);
      expect(doc.textContent).toContain(enDoc.summary.en.replaceAll('`', ''));
      expect(q<HTMLButtonElement>('[data-role="nng-doc-insert"]', doc).textContent).toBe(
        g.inventoryDoc.insertButton,
      );
      expect(q<HTMLButtonElement>('[data-role="nng-doc-run"]', doc).textContent).toBe(
        g.inventoryDoc.runButton,
      );
    });
  });

  describe('已解锁条目展示与直接执行回调', () => {
    it('仅渲染当前关卡已解锁的战术与定理，未解锁条目不出现在 DOM', () => {
      const tutorial = mountInventory('tutorial-1');
      expect(
        Array.from(document.body.querySelectorAll<HTMLButtonElement>('[data-nng-tactic]')).map(
          (btn) => btn.dataset.nngTactic,
        ),
      ).toEqual(tutorial.level.allowedTactics);
      expect(q('[data-nng-tactic="rw"]')).toBeNull();
      expect(q('[data-nng-tactic="simp"]')).toBeNull();
      expect(document.body.querySelectorAll('[data-nng-lemma-card]')).toHaveLength(0);
      expect(document.body.querySelector('[data-role="nng-lemma-filter"]')).toBeNull();
      expect(document.body.querySelector('[data-role="nng-rw-dir"]')).toBeNull();

      const doc = q<HTMLElement>('[data-role="nng-inventory-doc"]');
      q<HTMLButtonElement>('[data-nng-tactic="rfl"]').click();
      const rflDoc = getTacticInspectorDoc('rfl', tutorial.level);
      expect(doc.textContent).toContain(rflDoc.signature);
      q<HTMLButtonElement>('[data-role="nng-doc-insert"]', doc).click();
      q<HTMLButtonElement>('[data-role="nng-doc-run"]', doc).click();
      expect(tutorial.insertSnippetToTarget.mock.calls).toEqual([
        [rflDoc.insertSnippet, undefined],
      ]);
      expect(tutorial.runSnippetOrQueue).toHaveBeenCalledTimes(1);
      expect(tutorial.runSnippetOrQueue).toHaveBeenCalledWith(rflDoc.runSnippet);

      document.body.innerHTML = renderGameLevel('zh', 'addition-4');
      const additionLevel = gameLevelBySlug('addition-4')!;
      const g = nngMessagesFor('zh');
      createNngInventoryController({
        root: document.body,
        locale: 'zh',
        level: additionLevel,
        g,
        isBusy: () => false,
        isSolved: () => false,
        insertSnippetToTarget: vi.fn(),
        runSnippetOrQueue: vi.fn(),
      });
      const lemmaNames = Array.from(
        document.body.querySelectorAll<HTMLButtonElement>('[data-nng-lemma-card]'),
      ).map((btn) => btn.dataset.nngLemma);
      expect(lemmaNames.sort()).toEqual([...additionLevel.unlockedLemmas].sort());
      expect(document.body.querySelector('[data-nng-lemma="add_assoc"]')).toBeNull();
      expect(document.body.querySelector('[data-nng-tactic="simp"]')).toBeNull();
    });
  });

  describe('定理搜索与标签过滤', () => {
    it('标签切换按分组折叠卡片并切换激活样式', () => {
      const { level } = mountInventory('multiplication-1');
      const doc = q<HTMLElement>('[data-role="nng-inventory-doc"]');
      expect(doc.hidden).toBe(true);
      const cards = Array.from(
        document.body.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'),
      );
      const groups = Array.from(
        document.body.querySelectorAll<HTMLElement>('[data-nng-lemma-group]'),
      );
      const empty = q<HTMLElement>('[data-role="nng-lemma-empty"]');
      const search = q<HTMLInputElement>('[data-role="nng-lemma-search"]');
      expect(cards).toHaveLength(level.unlockedLemmas.length);
      expect(groups.length).toBeGreaterThan(1);
      expect(cards.every((card) => !card.hidden)).toBe(true);
      expect(groups.every((group) => !group.hidden)).toBe(true);
      expect(empty.hidden).toBe(true);

      const allTag = q<HTMLButtonElement>('[data-nng-lemma-tag="all"]');
      const mulTag = q<HTMLButtonElement>('[data-nng-lemma-tag="mul"]');
      expect(allTag.getAttribute('aria-pressed')).toBe('true');
      expect(mulTag.getAttribute('aria-pressed')).toBe('false');

      mulTag.click();
      expect(mulTag.getAttribute('aria-pressed')).toBe('true');
      expect(mulTag.className).toContain('border-accent/45');
      expect(mulTag.className).toContain('max-[1024px]:min-h-11');
      expect(mulTag.className).toContain('touch:min-h-11');
      expect(allTag.getAttribute('aria-pressed')).toBe('false');
      expect(allTag.className).toContain('border-line');
      expect(allTag.className).toContain('max-[1024px]:min-h-11');
      expect(allTag.className).toContain('touch:min-h-11');

      const expectedVisible = (card: HTMLElement) =>
        (card.dataset.nngLemmaTags ?? '').split(' ').includes('mul');
      for (const card of cards) {
        expect(card.hidden).toBe(!expectedVisible(card));
      }
      const visibleCount = cards.filter((card) => !card.hidden).length;
      expect(visibleCount).toBeGreaterThan(0);
      expect(visibleCount).toBeLessThan(cards.length);
      expect(empty.hidden).toBe(visibleCount > 0);
      for (const group of groups) {
        const groupCards = Array.from(group.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'));
        const hasVisible = groupCards.some((card) => !card.hidden);
        expect(group.hidden).toBe(!hasVisible);
      }
      expect(groups.some((group) => group.hidden)).toBe(true);
      expect(groups.some((group) => !group.hidden)).toBe(true);

      mulTag.click();
      expect(mulTag.getAttribute('aria-pressed')).toBe('true');
      expect(cards.filter((card) => !card.hidden).length).toBe(visibleCount);

      allTag.click();
      expect(allTag.getAttribute('aria-pressed')).toBe('true');
      expect(cards.every((card) => !card.hidden)).toBe(true);
      expect(groups.every((group) => !group.hidden)).toBe(true);
      expect(empty.hidden).toBe(true);
      expect(search.value).toBe('');
    });

    it('搜索忽略大小写与首尾空白，与标签取交集并在无匹配时显示空提示', () => {
      mountInventory('multiplication-1');
      const cards = Array.from(
        document.body.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'),
      );
      const groups = Array.from(
        document.body.querySelectorAll<HTMLElement>('[data-nng-lemma-group]'),
      );
      const empty = q<HTMLElement>('[data-role="nng-lemma-empty"]');
      const search = q<HTMLInputElement>('[data-role="nng-lemma-search"]');

      const typeQuery = (value: string) => {
        search.value = value;
        search.dispatchEvent(new Event('input', { bubbles: true }));
      };

      const target = cards.find((card) => (card.dataset.nngLemmaSearch ?? '').includes('mul_'))!;
      const targetLemma = target.dataset.nngLemma!;
      typeQuery(`  ${targetLemma.toUpperCase()}  `);
      for (const card of cards) {
        const matched = (card.dataset.nngLemmaSearch ?? '').includes(targetLemma);
        expect(card.hidden).toBe(!matched);
      }
      expect(target.hidden).toBe(false);
      const matchedCount = cards.filter((card) => !card.hidden).length;
      expect(matchedCount).toBeGreaterThan(0);
      expect(empty.hidden).toBe(true);

      q<HTMLButtonElement>('[data-nng-lemma-tag="add"]').click();
      expect(cards.every((card) => card.hidden)).toBe(true);
      expect(groups.every((group) => group.hidden)).toBe(true);
      expect(empty.hidden).toBe(false);

      typeQuery('完全不存在的定理-xyz');
      expect(cards.every((card) => card.hidden)).toBe(true);
      expect(empty.hidden).toBe(false);

      q<HTMLButtonElement>('[data-nng-lemma-tag="all"]').click();
      typeQuery('');
      expect(cards.every((card) => !card.hidden)).toBe(true);
      expect(groups.every((group) => !group.hidden)).toBe(true);
      expect(empty.hidden).toBe(true);
    });
  });

  describe('事件委派、禁用态与重复触发防护', () => {
    it('重复同步与重渲染说明书不会重复触发回调，旧节点点击失效', () => {
      const { controller, level, insertSnippetToTarget, runSnippetOrQueue } =
        mountInventory('tutorial-2');
      const doc = q<HTMLElement>('[data-role="nng-inventory-doc"]');
      q<HTMLButtonElement>('[data-nng-tactic="rw"]').click();
      const rwDoc = getTacticInspectorDoc('rw', level);

      const oldInsert = q<HTMLButtonElement>('[data-role="nng-doc-insert"]', doc);
      controller.syncInventorySelectionUi();
      controller.syncInventorySelectionUi();
      const freshInsert = q<HTMLButtonElement>('[data-role="nng-doc-insert"]', doc);
      expect(freshInsert).not.toBe(oldInsert);

      oldInsert.click();
      expect(insertSnippetToTarget).not.toHaveBeenCalled();
      freshInsert.click();
      expect(insertSnippetToTarget).toHaveBeenCalledTimes(1);
      expect(insertSnippetToTarget.mock.calls[0]).toEqual([
        rwDoc.insertSnippet,
        rwDoc.cursorOffset,
      ]);
      if (rwDoc.runSnippet) {
        q<HTMLButtonElement>('[data-role="nng-doc-run"]', doc).click();
        expect(runSnippetOrQueue).toHaveBeenCalledTimes(1);
        expect(runSnippetOrQueue).toHaveBeenCalledWith(rwDoc.runSnippet);
      }

      const close = q<HTMLButtonElement>('[data-role="nng-doc-close"]', doc);
      close.click();
      expect(doc.hidden).toBe(true);
      expect(doc.innerHTML).toBe('');
      oldInsert.click();
      freshInsert.click();
      expect(insertSnippetToTarget).toHaveBeenCalledTimes(1);
    });

    it('忙碌或已完成时禁用说明书操作按钮，恢复后回调重新生效', () => {
      const { controller, level, insertSnippetToTarget, runSnippetOrQueue, setBusy, setSolved } =
        mountInventory('tutorial-2');
      const doc = q<HTMLElement>('[data-role="nng-inventory-doc"]');
      q<HTMLButtonElement>('[data-nng-tactic="rw"]').click();
      const rwDoc = getTacticInspectorDoc('rw', level);

      setBusy(true);
      controller.syncInventorySelectionUi();
      const busyButtons = actionButtons(doc);
      expect(busyButtons.length).toBeGreaterThan(1);
      expect(busyButtons.every((btn) => btn.disabled)).toBe(true);
      for (const btn of busyButtons) btn.click();
      expect(insertSnippetToTarget).not.toHaveBeenCalled();
      expect(runSnippetOrQueue).not.toHaveBeenCalled();

      setBusy(false);
      setSolved(true);
      controller.syncInventorySelectionUi();
      const solvedButtons = actionButtons(doc);
      expect(solvedButtons.every((btn) => btn.disabled)).toBe(true);
      for (const btn of solvedButtons) btn.click();
      expect(insertSnippetToTarget).not.toHaveBeenCalled();
      expect(runSnippetOrQueue).not.toHaveBeenCalled();

      setSolved(false);
      controller.syncInventorySelectionUi();
      const enabledButtons = actionButtons(doc);
      expect(enabledButtons.every((btn) => !btn.disabled)).toBe(true);
      q<HTMLButtonElement>('[data-role="nng-doc-insert"]', doc).click();
      expect(insertSnippetToTarget).toHaveBeenCalledTimes(1);
      expect(insertSnippetToTarget.mock.calls[0]).toEqual([
        rwDoc.insertSnippet,
        rwDoc.cursorOffset,
      ]);
      if (rwDoc.runSnippet) {
        q<HTMLButtonElement>('[data-role="nng-doc-run"]', doc).click();
        expect(runSnippetOrQueue).toHaveBeenCalledTimes(1);
      }
    });

    it('根节点被清空后再次同步不抛错', () => {
      const { controller, insertSnippetToTarget } = mountInventory('tutorial-2');
      q<HTMLButtonElement>('[data-nng-tactic="rw"]').click();
      const oldPill = q<HTMLButtonElement>('[data-nng-tactic="rw"]');
      document.body.innerHTML = '';
      expect(() => controller.syncInventorySelectionUi()).not.toThrow();
      expect(() => oldPill.click()).not.toThrow();
      expect(insertSnippetToTarget).not.toHaveBeenCalled();
    });
  });

  describe('可选 DOM 节点缺失降级', () => {
    it('移除右侧说明、方向切换、搜索与空提示节点后仍可交互且不抛错', () => {
      const { controller, insertSnippetToTarget } = mountInventory('multiplication-1', 'zh', {
        beforeCreate: (root) => {
          for (const selector of [
            '[data-role="nng-inventory-doc"]',
            '[data-role="nng-rw-dir"]',
            '[data-role="nng-lemma-search"]',
            '[data-role="nng-lemma-empty"]',
          ]) {
            root.querySelector(selector)?.remove();
          }
        },
      });

      const tactic = q<HTMLButtonElement>('[data-nng-tactic="rfl"]');
      expect(() => tactic.click()).not.toThrow();
      expect(tactic.getAttribute('aria-pressed')).toBe('true');
      expect(tactic.className).toBe(TACTIC_PILL_ACTIVE_CLASS);
      expect(insertSnippetToTarget).not.toHaveBeenCalled();

      const lemma = q<HTMLButtonElement>('[data-nng-lemma-card]');
      lemma.click();
      expect(lemma.getAttribute('aria-pressed')).toBe('true');
      expect(lemma.className).toBe(LEMMA_PILL_ACTIVE_CLASS);

      q<HTMLButtonElement>('[data-nng-lemma-tag="mul"]').click();
      const cards = Array.from(
        document.body.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'),
      );
      expect(cards.some((card) => !card.hidden)).toBe(true);
      expect(cards.some((card) => card.hidden)).toBe(true);
      expect(() => controller.syncInventorySelectionUi()).not.toThrow();

      q<HTMLButtonElement>('[data-nng-lemma-tag="all"]').click();
      expect(cards.every((card) => !card.hidden)).toBe(true);
    });

    it('空根节点与仅有搜索框/空提示的关卡不抛错且保持空提示隐藏', () => {
      const level = gameLevelBySlug('tutorial-1')!;
      const g = nngMessagesFor('zh');
      const emptyRoot = document.createElement('div');
      const controller = createNngInventoryController({
        root: emptyRoot,
        locale: 'zh',
        level,
        g,
        isBusy: () => false,
        isSolved: () => false,
        insertSnippetToTarget: vi.fn(),
        runSnippetOrQueue: vi.fn(),
      });
      expect(() => controller.syncInventorySelectionUi()).not.toThrow();

      const root = document.createElement('div');
      root.innerHTML = `
        <input data-role="nng-lemma-search" />
        <p data-role="nng-lemma-empty" hidden>empty</p>
      `;
      createNngInventoryController({
        root,
        locale: 'zh',
        level,
        g,
        isBusy: () => false,
        isSolved: () => false,
        insertSnippetToTarget: vi.fn(),
        runSnippetOrQueue: vi.fn(),
      });
      const search = root.querySelector<HTMLInputElement>('[data-role="nng-lemma-search"]')!;
      search.value = 'zero_add';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      expect(root.querySelector<HTMLElement>('[data-role="nng-lemma-empty"]')!.hidden).toBe(true);
    });
  });
});
