/**
 * NNG 右侧战术/定理图鉴控制器：药丸选择、极简说明书、引理搜索标签过滤与正反向切换。
 */
import { buttonClass, ghostButtonClass } from '../components/ui';
import {
  getLemmaInspectorDoc,
  getTacticInspectorDoc,
  type InventoryInspectorDoc,
} from '../games/nng-tactic-docs';
import type { GameLevelEntry } from '../games/nng-level-types';
import type { NngTacticId } from '../games/nng-level-types';
import type { Locale } from '../i18n/core';
import type { NngMessages } from '../i18n/nng';
import {
  LEMMA_PILL_ACTIVE_CLASS,
  LEMMA_PILL_INACTIVE_CLASS,
  renderInventoryDocPanel,
  TACTIC_PILL_ACTIVE_CLASS,
  TACTIC_PILL_INACTIVE_CLASS,
} from './nng-level-markup';

const TAG_INACTIVE_CLASS =
  'min-h-7 cursor-pointer rounded-full border border-line bg-panel-soft px-2 py-0.5 font-mono text-[10px] font-semibold text-muted transition hover:border-accent hover:text-fg max-[1024px]:min-h-10 touch:min-h-10';
const TAG_ACTIVE_CLASS =
  'min-h-7 cursor-pointer rounded-full border border-accent/45 bg-accent-soft px-2 py-0.5 font-mono text-[10px] font-bold text-accent transition max-[1024px]:min-h-10 touch:min-h-10';

type SelectedInventoryItem =
  | { readonly kind: 'tactic'; readonly id: NngTacticId }
  | { readonly kind: 'lemma'; readonly id: string };

export type NngInventoryControllerOptions = {
  root: HTMLElement;
  locale: Locale;
  level: GameLevelEntry;
  g: NngMessages;
  isBusy: () => boolean;
  isSolved: () => boolean;
  insertSnippetToTarget: (snippet: string, cursorOffset?: number) => void;
  runSnippetOrQueue: (snippet: string) => void;
};

export const createNngInventoryController = (options: NngInventoryControllerOptions) => {
  const { root, locale, level, g, isBusy, isSolved, insertSnippetToTarget, runSnippetOrQueue } =
    options;
  const byRole = <T extends HTMLElement>(role: string) =>
    root.querySelector<T>(`[data-role="${role}"]`);

  const inventoryDocEl = byRole('nng-inventory-doc');
  const rwDirBtn = byRole<HTMLButtonElement>('nng-rw-dir');
  const supportsReverse = level.allowedTactics.includes('rw_rev');

  let selectedInventory: SelectedInventoryItem | null = null;
  let reverseRewrite = false;

  const resolveSelectedDoc = (): InventoryInspectorDoc | null => {
    if (!selectedInventory) return null;
    if (selectedInventory.kind === 'tactic') {
      return getTacticInspectorDoc(selectedInventory.id, level);
    }
    return getLemmaInspectorDoc(selectedInventory.id, reverseRewrite, supportsReverse);
  };

  const syncInventorySelectionUi = () => {
    for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-nng-tactic]')) {
      const active =
        selectedInventory?.kind === 'tactic' && btn.dataset.nngTactic === selectedInventory.id;
      btn.setAttribute('aria-pressed', String(active));
      btn.className = active ? TACTIC_PILL_ACTIVE_CLASS : TACTIC_PILL_INACTIVE_CLASS;
    }
    for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-nng-lemma]')) {
      const active =
        selectedInventory?.kind === 'lemma' && btn.dataset.nngLemma === selectedInventory.id;
      btn.setAttribute('aria-pressed', String(active));
      btn.className = active ? LEMMA_PILL_ACTIVE_CLASS : LEMMA_PILL_INACTIVE_CLASS;
    }
    if (!inventoryDocEl) return;
    const doc = resolveSelectedDoc();
    if (!doc) {
      inventoryDocEl.hidden = true;
      inventoryDocEl.innerHTML = '';
      return;
    }
    inventoryDocEl.innerHTML = renderInventoryDocPanel(doc, locale, g, {
      actionsDisabled: isBusy() || isSolved(),
    });
    inventoryDocEl.hidden = false;
  };

  rwDirBtn?.addEventListener('click', () => {
    reverseRewrite = !reverseRewrite;
    rwDirBtn.setAttribute('aria-pressed', String(reverseRewrite));
    rwDirBtn.textContent = reverseRewrite ? g.rwDirReverse : g.rwDirForward;
    rwDirBtn.className = `${reverseRewrite ? buttonClass : ghostButtonClass} min-h-8 max-[1024px]:min-h-11 touch:min-h-11 px-2.5 py-1 text-[11px] font-semibold`;
    if (selectedInventory?.kind === 'lemma') syncInventorySelectionUi();
  });

  // 定理库搜索与标签筛选（含分组自动折叠）
  const lemmaCards = Array.from(root.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'));
  const lemmaGroups = Array.from(root.querySelectorAll<HTMLElement>('[data-nng-lemma-group]'));
  const lemmaSearchEl = byRole<HTMLInputElement>('nng-lemma-search');
  const lemmaEmptyEl = byRole('nng-lemma-empty');
  const lemmaTagBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-nng-lemma-tag]'));
  let activeLemmaTag = 'all';
  const applyLemmaFilter = () => {
    const query = lemmaSearchEl?.value.trim().toLowerCase() ?? '';
    let visible = 0;
    for (const card of lemmaCards) {
      const tags = (card.dataset.nngLemmaTags ?? '').split(' ').filter(Boolean);
      const haystack = card.dataset.nngLemmaSearch ?? '';
      const show =
        (activeLemmaTag === 'all' || tags.includes(activeLemmaTag)) &&
        (query === '' || haystack.includes(query));
      card.hidden = !show;
      if (show) visible += 1;
    }
    for (const group of lemmaGroups) {
      const hasVisible = Array.from(
        group.querySelectorAll<HTMLElement>('[data-nng-lemma-card]'),
      ).some((card) => !card.hidden);
      group.hidden = !hasVisible;
    }
    if (lemmaEmptyEl) lemmaEmptyEl.hidden = visible > 0 || lemmaCards.length === 0;
  };
  lemmaSearchEl?.addEventListener('input', applyLemmaFilter);
  for (const tagBtn of lemmaTagBtns) {
    tagBtn.addEventListener('click', () => {
      activeLemmaTag = tagBtn.dataset.nngLemmaTag ?? 'all';
      for (const btn of lemmaTagBtns) {
        const active = btn === tagBtn;
        btn.setAttribute('aria-pressed', String(active));
        btn.className = active ? TAG_ACTIVE_CLASS : TAG_INACTIVE_CLASS;
      }
      applyLemmaFilter();
    });
  }

  // 右侧战术与定理药丸：点击先展开/切换「极简用法说明书」，不盲目直接执行
  for (const tacBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-tactic]')) {
    tacBtn.addEventListener('click', () => {
      const tac = tacBtn.dataset.nngTactic as NngTacticId | undefined;
      if (!tac) return;
      selectedInventory =
        selectedInventory?.kind === 'tactic' && selectedInventory.id === tac
          ? null
          : { kind: 'tactic', id: tac };
      syncInventorySelectionUi();
    });
  }

  for (const lemmaBtn of root.querySelectorAll<HTMLButtonElement>('[data-nng-lemma]')) {
    lemmaBtn.addEventListener('click', () => {
      const name = lemmaBtn.dataset.nngLemma;
      if (!name) return;
      selectedInventory =
        selectedInventory?.kind === 'lemma' && selectedInventory.id === name
          ? null
          : { kind: 'lemma', id: name };
      syncInventorySelectionUi();
    });
  }

  inventoryDocEl?.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (target.closest('[data-role="nng-doc-close"]')) {
      selectedInventory = null;
      syncInventorySelectionUi();
      return;
    }
    const exampleBtn = target.closest<HTMLButtonElement>('[data-nng-doc-example]');
    if (exampleBtn?.dataset.nngDocExample) {
      insertSnippetToTarget(exampleBtn.dataset.nngDocExample);
      return;
    }
    if (target.closest('[data-role="nng-doc-insert"]')) {
      const doc = resolveSelectedDoc();
      if (doc) insertSnippetToTarget(doc.insertSnippet, doc.cursorOffset);
      return;
    }
    if (target.closest('[data-role="nng-doc-run"]')) {
      const doc = resolveSelectedDoc();
      if (doc?.runSnippet) runSnippetOrQueue(doc.runSnippet);
    }
  });

  return { syncInventorySelectionUi };
};
