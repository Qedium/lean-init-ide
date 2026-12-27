/**
 * NNG 单步输入框自动补全与 Lean 缩写展开控制器。
 */
import type { GameLevelEntry } from '../games/nng-level-types';
import type { Locale } from '../i18n/core';
import type { NngMessages } from '../i18n/nng';
import { matchAbbreviation } from '../lean/lean-abbreviations';
import { suggestStepCompletions, type StepCompletionItem } from '../games/nng-step-autocomplete';
import { renderAutocompleteList } from './nng-level-markup';

export type NngAutocompleteControllerOptions = {
  root: HTMLElement;
  locale: Locale;
  level: GameLevelEntry;
  g: NngMessages;
  getActiveMode: () => 'typewriter' | 'editor';
  isBusy: () => boolean;
  isSolved: () => boolean;
};

export const createNngAutocompleteController = (options: NngAutocompleteControllerOptions) => {
  const { root, locale, level, g, getActiveMode, isBusy, isSolved } = options;
  const stepInputEl = root.querySelector<HTMLInputElement>('[data-role="nng-step-input"]');
  const autocompleteEl = root.querySelector<HTMLUListElement>(
    '[data-role="nng-step-autocomplete"]',
  );

  let acItems: StepCompletionItem[] = [];
  let acIndex = 0;

  const hideAutocomplete = () => {
    acItems = [];
    acIndex = 0;
    stepInputEl?.setAttribute('aria-expanded', 'false');
    stepInputEl?.removeAttribute('aria-activedescendant');
    if (!autocompleteEl) return;
    autocompleteEl.hidden = true;
    autocompleteEl.innerHTML = '';
  };

  const renderAutocomplete = () => {
    if (!autocompleteEl) return;
    if (acItems.length === 0 || isBusy() || isSolved() || getActiveMode() !== 'typewriter') {
      autocompleteEl.hidden = true;
      autocompleteEl.innerHTML = '';
      stepInputEl?.setAttribute('aria-expanded', 'false');
      stepInputEl?.removeAttribute('aria-activedescendant');
      return;
    }
    autocompleteEl.innerHTML = renderAutocompleteList(acItems, acIndex, g);
    autocompleteEl.hidden = false;
    stepInputEl?.setAttribute('aria-expanded', 'true');
    const activeOption = autocompleteEl.querySelector<HTMLElement>(
      '[role="option"][aria-selected="true"]',
    );
    if (activeOption?.id) {
      stepInputEl?.setAttribute('aria-activedescendant', activeOption.id);
    } else {
      stepInputEl?.removeAttribute('aria-activedescendant');
    }
  };

  const refreshAutocomplete = () => {
    if (!stepInputEl || isBusy() || isSolved() || getActiveMode() !== 'typewriter') {
      hideAutocomplete();
      return;
    }
    const caret = stepInputEl.selectionStart ?? stepInputEl.value.length;
    acItems = suggestStepCompletions(stepInputEl.value, caret, level, locale);
    acIndex = 0;
    renderAutocomplete();
  };

  const applyAutocomplete = (index: number) => {
    const item = acItems[index];
    if (!item || !stepInputEl) return;
    const isExactMatch = item.nextValue.trim() === stepInputEl.value.trim();
    stepInputEl.value = item.nextValue;
    stepInputEl.focus();
    stepInputEl.setSelectionRange(item.nextCaret, item.nextCaret);
    if (isExactMatch) {
      hideAutocomplete();
      return;
    }
    refreshAutocomplete();
  };

  const expandAbbreviation = (endIndex: number): boolean => {
    if (!stepInputEl) return false;
    const value = stepInputEl.value;
    const match = matchAbbreviation(value, endIndex + 1);
    if (!match) return false;
    const start = match.startColumn - 1;
    const tail = value.slice(endIndex);
    stepInputEl.value = `${value.slice(0, start)}${match.symbol}${tail}`;
    const caret = start + match.symbol.length;
    stepInputEl.setSelectionRange(caret, caret);
    return true;
  };

  stepInputEl?.addEventListener('input', (event) => {
    if ((event as InputEvent).isComposing) return;
    if (stepInputEl) {
      const caret = stepInputEl.selectionStart ?? stepInputEl.value.length;
      if (caret > 0 && stepInputEl.value[caret - 1] === ' ') {
        expandAbbreviation(caret - 1);
      }
    }
    refreshAutocomplete();
  });
  stepInputEl?.addEventListener('compositionend', () => {
    refreshAutocomplete();
  });
  stepInputEl?.addEventListener('focus', refreshAutocomplete);
  stepInputEl?.addEventListener('blur', () => {
    hideAutocomplete();
  });
  stepInputEl?.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229 || event.key === 'Process') return;
    if (acItems.length === 0 || autocompleteEl?.hidden) {
      if (event.key === 'Tab' && !event.shiftKey && stepInputEl) {
        const caret = stepInputEl.selectionStart ?? stepInputEl.value.length;
        if (expandAbbreviation(caret)) {
          event.preventDefault();
          refreshAutocomplete();
        }
      }
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      acIndex = (acIndex + 1) % acItems.length;
      renderAutocomplete();
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      acIndex = (acIndex - 1 + acItems.length) % acItems.length;
      renderAutocomplete();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      hideAutocomplete();
      return;
    }
    if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey) {
      if (stepInputEl && acItems[acIndex]?.nextValue.trim() === stepInputEl.value.trim()) {
        hideAutocomplete();
        return;
      }
      event.preventDefault();
      applyAutocomplete(acIndex);
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      applyAutocomplete(acIndex);
    }
  });

  autocompleteEl?.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });
  autocompleteEl?.addEventListener('click', (event) => {
    const btn = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>(
      '[data-nng-ac-index]',
    );
    if (!btn) return;
    const idx = Number(btn.dataset.nngAcIndex);
    if (Number.isFinite(idx)) applyAutocomplete(idx);
  });

  return { hideAutocomplete, refreshAutocomplete };
};
