import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gameLevelBySlug } from '../games/game-registry';
import type { GameLevelEntry } from '../games/nng-level-types';
import { suggestStepCompletions, type StepCompletionItem } from '../games/nng-step-autocomplete';
import type { Locale } from '../i18n/core';
import { nngMessagesFor, type NngMessages } from '../i18n/nng';
import { createNngAutocompleteController } from './nng-autocomplete-controller';

const AUTOCOMPLETE_DOM = `
  <div data-role="fixture">
    <input data-role="nng-step-input" />
    <ul data-role="nng-step-autocomplete" role="listbox" hidden></ul>
  </div>
`;

type ActiveMode = 'typewriter' | 'editor';

type PressOptions = {
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
};

const levelOf = (slug: string): GameLevelEntry => {
  const level = gameLevelBySlug(slug);
  if (!level) throw new Error(`missing level fixture: ${slug}`);
  return level;
};

const suggestionsFor = (
  value: string,
  caret: number,
  level: GameLevelEntry,
  locale: Locale,
): StepCompletionItem[] => suggestStepCompletions(value, caret, level, locale);

const mountRaw = (
  options: {
    locale?: Locale;
    level?: GameLevelEntry;
    g?: NngMessages;
    html?: string;
    mode?: ActiveMode;
  } = {},
) => {
  const locale = options.locale ?? 'zh';
  const level = options.level ?? levelOf('addition-4');
  const g = options.g ?? nngMessagesFor(locale);
  document.body.innerHTML = options.html ?? AUTOCOMPLETE_DOM;
  const root = document.body;
  let mode: ActiveMode = options.mode ?? 'typewriter';
  let busy = false;
  let solved = false;
  const controller = createNngAutocompleteController({
    root,
    locale,
    level,
    g,
    getActiveMode: () => mode,
    isBusy: () => busy,
    isSolved: () => solved,
  });
  return {
    root,
    locale,
    level,
    g,
    controller,
    input: root.querySelector<HTMLInputElement>('[data-role="nng-step-input"]'),
    list: root.querySelector<HTMLUListElement>('[data-role="nng-step-autocomplete"]'),
    setMode: (next: ActiveMode) => {
      mode = next;
    },
    setBusy: (next: boolean) => {
      busy = next;
    },
    setSolved: (next: boolean) => {
      solved = next;
    },
  };
};

const mount = (
  options: {
    locale?: Locale;
    level?: GameLevelEntry;
    g?: NngMessages;
    html?: string;
    mode?: ActiveMode;
  } = {},
) => {
  const fixture = mountRaw(options);
  if (!fixture.input || !fixture.list) throw new Error('fixture missing input or list');
  return { ...fixture, input: fixture.input, list: fixture.list };
};

const setInput = (input: HTMLInputElement, value: string, caret = value.length) => {
  input.value = value;
  input.setSelectionRange(caret, caret);
};

const typeInput = (input: HTMLInputElement, value: string, caret = value.length) => {
  setInput(input, value, caret);
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

const press = (target: HTMLElement, key: string, options: PressOptions = {}) => {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ctrlKey: options.ctrlKey ?? false,
    metaKey: options.metaKey ?? false,
    shiftKey: options.shiftKey ?? false,
  });
  if (options.isComposing !== undefined) {
    Object.defineProperty(event, 'isComposing', {
      value: options.isComposing,
      configurable: true,
    });
  }
  if (options.keyCode !== undefined) {
    Object.defineProperty(event, 'keyCode', {
      value: options.keyCode,
      configurable: true,
    });
  }
  target.dispatchEvent(event);
  return event;
};

const optionEls = (list: HTMLUListElement) =>
  Array.from(list.querySelectorAll<HTMLElement>('[role="option"]'));

const selectedEls = (list: HTMLUListElement) =>
  Array.from(list.querySelectorAll<HTMLElement>('[role="option"][aria-selected="true"]'));

beforeEach(() => {
  document.body.innerHTML = '';
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('候选过滤与列表渲染', () => {
  it('聚焦后在 rw 方括号内渲染前缀过滤候选并同步 aria 状态', () => {
    const fixture = mount();
    const expected = suggestionsFor('rw [add', 7, fixture.level, 'zh');
    expect(expected.length).toBeGreaterThan(1);

    fixture.input.focus();
    typeInput(fixture.input, 'rw [add', 7);

    expect(fixture.list.hidden).toBe(false);
    expect(fixture.input.getAttribute('aria-expanded')).toBe('true');
    const options = optionEls(fixture.list);
    expect(options).toHaveLength(expected.length);
    const first = options[0];
    expect(first?.id).toBe('nng-step-autocomplete-option-0');
    expect(first?.dataset.nngAcIndex).toBe('0');
    expect(first?.getAttribute('aria-selected')).toBe('true');
    expect(first?.textContent).toContain(expected[0]?.label ?? '');
    expect(first?.textContent).toContain(expected[0]?.detail ?? '');
    expect(first?.textContent).toContain(fixture.g.inventoryDoc.lemmaBadge);
    expect(options.slice(1).every((item) => item.getAttribute('aria-selected') === 'false')).toBe(
      true,
    );
    expect(selectedEls(fixture.list)).toHaveLength(1);
    expect(fixture.input.getAttribute('aria-activedescendant')).toBe(first?.id);
    expect(fixture.list.querySelector('[role="presentation"]')?.textContent).toBe(
      fixture.g.autocompleteHint,
    );
    expect(fixture.list.textContent).not.toContain('undefined');
  });

  it('无匹配、空白或已完成指令时隐藏弹层并清空列表', () => {
    const fixture = mount();
    fixture.input.focus();
    typeInput(fixture.input, 'rw [add', 7);
    expect(fixture.list.hidden).toBe(false);

    typeInput(fixture.input, 'rw [zzz', 7);
    expect(fixture.list.hidden).toBe(true);
    expect(fixture.list.innerHTML).toBe('');
    expect(fixture.input.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.input.hasAttribute('aria-activedescendant')).toBe(false);

    typeInput(fixture.input, '');
    expect(fixture.list.hidden).toBe(true);

    typeInput(fixture.input, 'rw [add_zero]');
    expect(fixture.list.hidden).toBe(true);
    expect(fixture.list.innerHTML).toBe('');
  });

  it('支持大小写不敏感、特殊 Lean 符号与跨游戏限定名补全', () => {
    const fixture = mount();
    fixture.input.focus();
    typeInput(fixture.input, 'rw [ADD', 7);
    expect(fixture.list.hidden).toBe(false);
    expect(optionEls(fixture.list)[0]?.textContent).toContain(
      suggestionsFor('rw [ADD', 7, fixture.level, 'zh')[0]?.label ?? '',
    );

    typeInput(fixture.input, 'rw_', 3);
    const rwItem = suggestionsFor('rw_', 3, fixture.level, 'zh').find(
      (item) => item.label === 'rw [← ...]',
    );
    if (!rwItem) throw new Error('missing rw_rev suggestion');
    expect(optionEls(fixture.list)[0]?.textContent).toContain('rw [← ...]');
    const accepted = press(fixture.input, 'Enter');
    expect(accepted.defaultPrevented).toBe(true);
    expect(fixture.input.value).toBe(rwItem.nextValue);
    expect(fixture.input.selectionStart).toBe(rwItem.nextCaret);
    expect(fixture.input.value).toContain('←');

    const setTheory = mount({ level: levelOf('stg-union-comm'), locale: 'en' });
    const setExpected = suggestionsFor('rw [MySet.', 10, setTheory.level, 'en');
    expect(setExpected.length).toBeGreaterThan(0);
    setTheory.input.focus();
    typeInput(setTheory.input, 'rw [MySet.', 10);
    expect(setTheory.list.hidden).toBe(false);
    for (const item of setExpected) {
      expect(setTheory.list.textContent).toContain(item.label);
    }
    expect(setTheory.list.textContent).toContain('MySet.inter');
    expect(optionEls(setTheory.list)[0]?.getAttribute('aria-selected')).toBe('true');
  });

  it('编辑器模式、忙碌或已通关状态下隐藏弹层且不响应输入', () => {
    const fixture = mount();
    fixture.input.focus();
    typeInput(fixture.input, 'rw [add', 7);
    expect(fixture.list.hidden).toBe(false);

    fixture.setMode('editor');
    fixture.controller.refreshAutocomplete();
    expect(fixture.list.hidden).toBe(true);
    expect(fixture.list.innerHTML).toBe('');
    expect(fixture.input.getAttribute('aria-expanded')).toBe('false');

    fixture.setMode('typewriter');
    fixture.setBusy(true);
    typeInput(fixture.input, 'rw [add_c', 9);
    expect(fixture.list.hidden).toBe(true);
    expect(fixture.input.getAttribute('aria-expanded')).toBe('false');

    fixture.setBusy(false);
    fixture.setSolved(true);
    fixture.controller.refreshAutocomplete();
    expect(fixture.list.hidden).toBe(true);

    fixture.setSolved(false);
    fixture.controller.refreshAutocomplete();
    expect(fixture.list.hidden).toBe(false);
    expect(optionEls(fixture.list).length).toBeGreaterThan(0);
  });

  it('英文界面使用英文提示与徽标文案', () => {
    const fixture = mount({ locale: 'en' });
    const expected = suggestionsFor('ind', 3, fixture.level, 'en');
    expect(expected.length).toBeGreaterThan(0);

    fixture.input.focus();
    typeInput(fixture.input, 'ind', 3);
    expect(fixture.list.hidden).toBe(false);
    expect(fixture.list.textContent).toContain(fixture.g.autocompleteHint);
    const first = optionEls(fixture.list)[0];
    expect(first?.textContent).toContain(fixture.g.inventoryDoc.tacticBadge);
    const renderedDetail = expected[0]?.detail.replace(/`([^`\n]+)`/g, '$1') ?? '';
    expect(first?.textContent).toContain(renderedDetail);
    expect(expected[0]?.detail ?? '').toMatch(/[A-Za-z]/);
  });
});

describe('键盘导航与采纳', () => {
  it('ArrowDown 与 ArrowUp 循环切换高亮候选并更新 aria-activedescendant', () => {
    const fixture = mount();
    fixture.input.focus();
    typeInput(fixture.input, 'rw [add', 7);
    const expected = suggestionsFor('rw [add', 7, fixture.level, 'zh');
    const count = expected.length;
    expect(count).toBeGreaterThan(1);
    expect(selectedEls(fixture.list)[0]?.id).toBe('nng-step-autocomplete-option-0');

    const down = press(fixture.input, 'ArrowDown');
    expect(down.defaultPrevented).toBe(true);
    expect(selectedEls(fixture.list)).toHaveLength(1);
    expect(selectedEls(fixture.list)[0]?.id).toBe('nng-step-autocomplete-option-1');
    expect(fixture.input.getAttribute('aria-activedescendant')).toBe(
      'nng-step-autocomplete-option-1',
    );

    for (let index = 2; index < count; index += 1) {
      press(fixture.input, 'ArrowDown');
    }
    expect(selectedEls(fixture.list)[0]?.id).toBe(`nng-step-autocomplete-option-${count - 1}`);

    press(fixture.input, 'ArrowDown');
    expect(selectedEls(fixture.list)[0]?.id).toBe('nng-step-autocomplete-option-0');

    const up = press(fixture.input, 'ArrowUp');
    expect(up.defaultPrevented).toBe(true);
    expect(selectedEls(fixture.list)[0]?.id).toBe(`nng-step-autocomplete-option-${count - 1}`);
    expect(fixture.input.getAttribute('aria-activedescendant')).toBe(
      `nng-step-autocomplete-option-${count - 1}`,
    );
  });

  it('Enter 采纳当前候选并刷新列表，Ctrl/Meta+Enter 不拦截', () => {
    const fixture = mount();
    fixture.input.focus();
    typeInput(fixture.input, 'rw [add', 7);
    const bracketItem = suggestionsFor('rw [add', 7, fixture.level, 'zh')[0];
    if (!bracketItem) throw new Error('missing bracket suggestion');
    const enter = press(fixture.input, 'Enter');
    expect(enter.defaultPrevented).toBe(true);
    expect(fixture.input.value).toBe(bracketItem.nextValue);
    expect(fixture.input.selectionStart).toBe(bracketItem.nextCaret);
    expect(fixture.list.hidden).toBe(true);

    const rExpected = suggestionsFor('r', 1, fixture.level, 'zh');
    const rwIndex = rExpected.findIndex((item) => item.label === 'rw');
    if (rwIndex < 0) throw new Error('missing rw suggestion');
    const rwItem = rExpected[rwIndex];
    typeInput(fixture.input, 'r', 1);
    for (let index = 0; index < rwIndex; index += 1) {
      press(fixture.input, 'ArrowDown');
    }
    press(fixture.input, 'Enter');
    expect(fixture.input.value).toBe(rwItem?.nextValue);
    expect(fixture.input.selectionStart).toBe(rwItem?.nextCaret);
    expect(fixture.list.hidden).toBe(false);
    expect(optionEls(fixture.list).length).toBeGreaterThan(0);
    expect(fixture.input.getAttribute('aria-activedescendant')).toBe(
      'nng-step-autocomplete-option-0',
    );

    typeInput(fixture.input, 'r', 1);
    const ctrlEnter = press(fixture.input, 'Enter', { ctrlKey: true });
    expect(ctrlEnter.defaultPrevented).toBe(false);
    expect(fixture.input.value).toBe('r');
    const metaEnter = press(fixture.input, 'Enter', { metaKey: true });
    expect(metaEnter.defaultPrevented).toBe(false);
    expect(fixture.input.value).toBe('r');
    expect(fixture.list.hidden).toBe(false);
  });

  it('Enter 遇到完全匹配候选时只收起弹层不阻止默认行为', () => {
    const fixture = mount();
    fixture.input.focus();
    typeInput(fixture.input, 'rfl', 3);
    const expected = suggestionsFor('rfl', 3, fixture.level, 'zh');
    expect(expected[0]?.label).toBe('rfl');
    expect(fixture.list.hidden).toBe(false);

    const enter = press(fixture.input, 'Enter');
    expect(enter.defaultPrevented).toBe(false);
    expect(fixture.input.value).toBe('rfl');
    expect(fixture.list.hidden).toBe(true);
    expect(fixture.list.innerHTML).toBe('');
    expect(fixture.input.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.input.hasAttribute('aria-activedescendant')).toBe(false);
  });

  it('Tab 采纳当前候选，完全匹配时仅收起弹层', () => {
    const fixture = mount();
    fixture.input.focus();
    typeInput(fixture.input, 'rw [add', 7);
    const item = suggestionsFor('rw [add', 7, fixture.level, 'zh')[0];
    if (!item) throw new Error('missing suggestion');
    const tab = press(fixture.input, 'Tab');
    expect(tab.defaultPrevented).toBe(true);
    expect(fixture.input.value).toBe(item.nextValue);
    expect(fixture.input.selectionStart).toBe(item.nextCaret);
    expect(fixture.list.hidden).toBe(true);

    typeInput(fixture.input, 'rfl', 3);
    expect(fixture.list.hidden).toBe(false);
    const exactTab = press(fixture.input, 'Tab');
    expect(exactTab.defaultPrevented).toBe(true);
    expect(fixture.input.value).toBe('rfl');
    expect(fixture.list.hidden).toBe(true);
    expect(fixture.input.getAttribute('aria-expanded')).toBe('false');
  });

  it('Escape 关闭弹层且后续导航键不再被拦截', () => {
    const fixture = mount();
    fixture.input.focus();
    typeInput(fixture.input, 'rw [add', 7);
    expect(fixture.list.hidden).toBe(false);

    const escape = press(fixture.input, 'Escape');
    expect(escape.defaultPrevented).toBe(true);
    expect(fixture.list.hidden).toBe(true);
    expect(fixture.list.innerHTML).toBe('');
    expect(fixture.input.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.input.hasAttribute('aria-activedescendant')).toBe(false);

    const down = press(fixture.input, 'ArrowDown');
    expect(down.defaultPrevented).toBe(false);
    const enter = press(fixture.input, 'Enter');
    expect(enter.defaultPrevented).toBe(false);
    expect(fixture.input.value).toBe('rw [add');
  });

  it('输入法组合期间的按键与输入事件被忽略，compositionend 后再刷新', () => {
    const fixture = mount();
    fixture.input.focus();
    setInput(fixture.input, 'r', 1);
    const composingInput = new InputEvent('input', {
      bubbles: true,
      isComposing: true,
    });
    fixture.input.dispatchEvent(composingInput);
    expect(fixture.list.hidden).toBe(true);
    expect(fixture.input.getAttribute('aria-expanded')).not.toBe('true');

    setInput(fixture.input, '\\to ', 4);
    fixture.input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
    expect(fixture.input.value).toBe('\\to ');

    setInput(fixture.input, 'r', 1);
    fixture.input.dispatchEvent(new Event('compositionend'));
    expect(fixture.list.hidden).toBe(false);
    expect(fixture.input.getAttribute('aria-expanded')).toBe('true');

    const before = fixture.input.value;
    const composingDown = press(fixture.input, 'ArrowDown', { isComposing: true });
    expect(composingDown.defaultPrevented).toBe(false);
    expect(selectedEls(fixture.list)[0]?.id).toBe('nng-step-autocomplete-option-0');
    expect(fixture.input.value).toBe(before);

    const processKey = press(fixture.input, 'Process');
    expect(processKey.defaultPrevented).toBe(false);
    expect(fixture.input.value).toBe(before);

    const legacyKeyCode = press(fixture.input, 'Enter', { keyCode: 229 });
    expect(legacyKeyCode.defaultPrevented).toBe(false);
    expect(fixture.input.value).toBe(before);
    expect(fixture.list.hidden).toBe(false);
  });
});

describe('鼠标选择与缩写展开', () => {
  it('鼠标按下弹层阻止失焦，点击候选后写入内容并更新光标', () => {
    const fixture = mount();
    fixture.input.focus();
    typeInput(fixture.input, 'rw [add', 7);
    const expected = suggestionsFor('rw [add', 7, fixture.level, 'zh');
    const second = expected[1];
    if (!second) throw new Error('missing second suggestion');

    const mousedown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    fixture.list.dispatchEvent(mousedown);
    expect(mousedown.defaultPrevented).toBe(true);

    const option = optionEls(fixture.list)[1];
    option?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.input.value).toBe(second.nextValue);
    expect(fixture.input.selectionStart).toBe(second.nextCaret);
    expect(document.activeElement).toBe(fixture.input);
    expect(fixture.list.hidden).toBe(true);
  });

  it('点击提示行或越界索引时不修改输入内容', () => {
    const fixture = mount();
    fixture.input.focus();
    typeInput(fixture.input, 'rw [add', 7);
    const before = fixture.input.value;

    const hint = fixture.list.querySelector<HTMLElement>('[role="presentation"]');
    if (!hint) throw new Error('missing hint row');
    hint.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.input.value).toBe(before);

    const option = optionEls(fixture.list)[0];
    if (!option) throw new Error('missing option');
    option.dataset.nngAcIndex = '99';
    option.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.input.value).toBe(before);

    option.dataset.nngAcIndex = 'not-a-number';
    option.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.input.value).toBe(before);
  });

  it('输入空格后展开大小写敏感与特殊符号缩写', () => {
    const fixture = mount();
    fixture.input.focus();

    const cases: Array<{ raw: string; caret?: number; value: string; nextCaret: number }> = [
      { raw: '\\to ', value: '→ ', nextCaret: 1 },
      { raw: '\\Gamma ', value: 'Γ ', nextCaret: 1 },
      { raw: '\\gamma ', value: 'γ ', nextCaret: 1 },
      { raw: '\\< ', value: '⟨ ', nextCaret: 1 },
      { raw: 'x \\to ', value: 'x → ', nextCaret: 3 },
      { raw: '\\unknown ', value: '\\unknown ', nextCaret: 9 },
    ];

    for (const testCase of cases) {
      typeInput(fixture.input, testCase.raw, testCase.caret ?? testCase.raw.length);
      expect(fixture.input.value).toBe(testCase.value);
      if (testCase.value !== testCase.raw) {
        expect(fixture.input.selectionStart).toBe(testCase.nextCaret);
      }
    }

    typeInput(fixture.input, '\\to ', 3);
    expect(fixture.input.value).toBe('\\to ');
  });

  it('弹层隐藏时 Tab 展开缩写，Shift+Tab 不展开', () => {
    const fixture = mount();
    fixture.input.focus();

    setInput(fixture.input, '\\to', 3);
    const tab = press(fixture.input, 'Tab');
    expect(tab.defaultPrevented).toBe(true);
    expect(fixture.input.value).toBe('→');
    expect(fixture.input.selectionStart).toBe(1);

    setInput(fixture.input, '\\to', 3);
    const shiftTab = press(fixture.input, 'Tab', { shiftKey: true });
    expect(shiftTab.defaultPrevented).toBe(false);
    expect(fixture.input.value).toBe('\\to');

    setInput(fixture.input, 'rw [add', 7);
    const noAbbreviationTab = press(fixture.input, 'Tab');
    expect(noAbbreviationTab.defaultPrevented).toBe(false);
    expect(fixture.input.value).toBe('rw [add');
  });
});

describe('生命周期与可选 DOM 降级', () => {
  it('失焦收起弹层并支持通过公开方法重新刷新与隐藏', () => {
    const fixture = mount();
    fixture.input.focus();
    typeInput(fixture.input, 'rw [add', 7);
    expect(fixture.list.hidden).toBe(false);

    fixture.input.dispatchEvent(new FocusEvent('blur'));
    expect(fixture.list.hidden).toBe(true);
    expect(fixture.list.innerHTML).toBe('');
    expect(fixture.input.getAttribute('aria-expanded')).toBe('false');

    fixture.controller.refreshAutocomplete();
    expect(fixture.list.hidden).toBe(false);
    expect(optionEls(fixture.list).length).toBeGreaterThan(0);

    fixture.controller.hideAutocomplete();
    fixture.controller.hideAutocomplete();
    expect(fixture.list.hidden).toBe(true);
    expect(fixture.input.getAttribute('aria-expanded')).toBe('false');

    fixture.input.dispatchEvent(new FocusEvent('focus'));
    expect(fixture.list.hidden).toBe(false);
  });

  it('缺少输入框或列表节点时可安全调用公开方法', () => {
    const empty = mountRaw({ html: '<div></div>' });
    expect(() => empty.controller.refreshAutocomplete()).not.toThrow();
    expect(() => empty.controller.hideAutocomplete()).not.toThrow();

    const listOnly = mountRaw({
      html: '<ul data-role="nng-step-autocomplete" hidden></ul>',
    });
    expect(() => listOnly.controller.refreshAutocomplete()).not.toThrow();
    expect(listOnly.list?.hidden).toBe(true);
    expect(listOnly.list?.innerHTML).toBe('');
    expect(() => listOnly.controller.hideAutocomplete()).not.toThrow();

    const inputOnly = mountRaw({
      html: '<input data-role="nng-step-input" />',
    });
    const input = inputOnly.input;
    if (!input) throw new Error('missing input');
    const expected = suggestionsFor('rw [add', 7, inputOnly.level, 'zh');
    const second = expected[1];
    if (!second) throw new Error('missing second suggestion');
    input.focus();
    expect(() => typeInput(input, 'rw [add', 7)).not.toThrow();
    const down = press(input, 'ArrowDown');
    expect(down.defaultPrevented).toBe(true);
    press(input, 'Enter');
    expect(input.value).toBe(second.nextValue);
    expect(input.selectionStart).toBe(second.nextCaret);
    expect(() => input.dispatchEvent(new FocusEvent('blur'))).not.toThrow();
  });
});
