import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameLevelBySlug } from '../games/game-registry';
import { readNngRuntimeAck, setNngRuntimeAck } from '../games/nng-progress';
import { nngMessagesFor } from '../i18n/nng';
import { assembleProofFromSteps, extractTheoremHeader } from '../games/nng-typewriter';
import type { InteractiveProofShell } from '../components/interactive-proof-shell';
import { createNngTypewriterController } from './nng-typewriter-controller';
import { renderGameLevel } from './nng-level-template';
import { flush, makeShell, type DiagEntry } from './nng-test-helpers';

type ShellMock = ReturnType<typeof makeShell>;

const diag = (message: string, severity = 1) => ({
  severity,
  message,
  range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
});

const mountController = (
  slug = 'tutorial-1',
  locale: 'zh' | 'en' = 'zh',
  options: {
    ack?: 'accepted' | 'dismissed' | null;
    shell?: ShellMock;
    shellFactory?: () => InteractiveProofShell | null;
    beforeCreate?: () => void;
    preserveTimeline?: boolean;
  } = {},
) => {
  document.body.innerHTML = renderGameLevel(locale, slug);
  const ack = options.ack === undefined ? 'accepted' : options.ack;
  if (ack !== null) setNngRuntimeAck(ack);
  if (!options.preserveTimeline) {
    localStorage.removeItem(`lean-init-ide:nng-timeline:v1:${slug}`);
  }
  options.beforeCreate?.();
  const shell = options.shell ?? makeShell();
  const onCleared = vi.fn();
  const onResetState = vi.fn();
  let solved = false;
  const isSolved = vi.fn(() => solved);
  const controller = createNngTypewriterController({
    root: document.body,
    locale,
    level: gameLevelBySlug(slug)!,
    getShell: options.shellFactory ?? (() => shell as unknown as InteractiveProofShell),
    onCleared,
    onResetState,
    isSolved,
  });
  const setSolved = (value: boolean) => {
    solved = value;
  };
  return { controller, shell, onCleared, onResetState, isSolved, setSolved };
};

const q = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.body.querySelector<T>(selector)!;

const symbolButton = (symbol: string) =>
  Array.from(document.body.querySelectorAll<HTMLButtonElement>('[data-nng-symbol]')).find(
    (btn) => btn.dataset.nngSymbol === symbol,
  )!;

const submitForm = async (value: string) => {
  const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
  const form = q<HTMLFormElement>('[data-role="nng-step-form"]');
  input.value = value;
  form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  await flush();
};

beforeEach(() => {
  localStorage.clear();
});

describe('提示抽屉 / 参考解法 / 显示模式与布局切换', () => {
  it('渐进展开提示、切换参考解法、Goal 模式与编辑器/单步模式', () => {
    const { controller } = mountController('tutorial-2');
    const nextHint = q<HTMLButtonElement>('[data-role="nng-next-hint"]');
    const hiddenHint = q<HTMLElement>('[data-nng-hint-item="2"]');
    expect(hiddenHint.hidden).toBe(true);
    nextHint.click();
    expect(hiddenHint.hidden).toBe(false);
    expect(nextHint.hidden).toBe(true);
    expect(q('[data-role="nng-hint-counter"]').textContent).toContain('3 / 3');

    const solutionBtn = q<HTMLButtonElement>('[data-role="nng-toggle-solution"]');
    const solutionPre = q<HTMLElement>('[data-role="nng-solution-code"]');
    expect(solutionPre.hidden).toBe(true);
    solutionBtn.click();
    expect(solutionPre.hidden).toBe(false);
    solutionBtn.click();
    expect(solutionPre.hidden).toBe(true);

    const goalBtn = q<HTMLButtonElement>('[data-role="nng-goal-mode"]');
    goalBtn.click();
    expect(localStorage.getItem('lean-nng-goal-mode')).toBe('lean');
    goalBtn.click();
    expect(localStorage.getItem('lean-nng-goal-mode')).toBe('plain');

    const g = nngMessagesFor('zh');
    const modeHint = q<HTMLElement>('[data-role="nng-mode-hint"]');
    expect(modeHint.textContent).toBe(g.modeHint);

    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    expect(controller.getActiveMode()).toBe('editor');
    expect(q<HTMLElement>('[data-role="nng-typewriter-panel"]').hidden).toBe(true);
    expect(q<HTMLElement>('[data-role="nng-editor-panel"]').hidden).toBe(false);
    expect(modeHint.textContent).toBe(g.modeHintEditor);
    q<HTMLButtonElement>('[data-role="nng-mode-typewriter"]').click();
    expect(controller.getActiveMode()).toBe('editor');
    const confirmBanner = q<HTMLElement>('[data-role="nng-mode-confirm"]');
    expect(confirmBanner.hidden).toBe(false);
    q<HTMLButtonElement>('[data-role="nng-mode-confirm-discard"]').click();
    expect(confirmBanner.hidden).toBe(true);
    expect(controller.getActiveMode()).toBe('typewriter');
    expect(q<HTMLElement>('[data-role="nng-editor-panel"]').hidden).toBe(true);
    expect(modeHint.textContent).toBe(g.modeHint);
    expect(controller.isBusy()).toBe(false);

    mountController('tutorial-2', 'zh', {
      beforeCreate: () => {
        q('[data-role="nng-mode-hint"]').remove();
      },
    });
    expect(() => q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click()).not.toThrow();
  });

  it('缺少参考解法节点时点击开关直接忽略，不抛错误', () => {
    const { controller } = mountController('tutorial-2', 'zh', {
      beforeCreate: () => {
        q('[data-role="nng-solution-code"]').remove();
      },
    });
    expect(() => q<HTMLButtonElement>('[data-role="nng-toggle-solution"]').click()).not.toThrow();
    expect(controller.isBusy()).toBe(false);
  });

  it('引理正/反向切换后同步刷新当前说明书，未选中引理时仅更新按钮文案', () => {
    mountController('addition-2');
    const dirBtn = q<HTMLButtonElement>('[data-role="nng-rw-dir"]');
    dirBtn.click();
    expect(dirBtn.getAttribute('aria-pressed')).toBe('true');
    expect(dirBtn.textContent).toContain('反向');

    mountController('addition-2');
    // 覆盖不带反向按钮的关卡（改动 DOM 移除 rw-dir 后控制器仍可运行）
    q('[data-role="nng-rw-dir"]')?.remove();
    expect(() =>
      createNngTypewriterController({
        root: document.body,
        locale: 'zh',
        level: gameLevelBySlug('addition-2')!,
        getShell: () => makeShell() as unknown as InteractiveProofShell,
        onCleared: vi.fn(),
        onResetState: vi.fn(),
        isSolved: () => false,
      }),
    ).not.toThrow();

    mountController('addition-2');
    const dir = q<HTMLButtonElement>('[data-role="nng-rw-dir"]');
    dir.click();
    dir.click();
    expect(dir.getAttribute('aria-pressed')).toBe('false');
  });
});

describe('CJK IME 守卫、Unicode 缩写与 ARIA 1.2 Combobox', () => {
  it('组合输入期间忽略 keydown 采纳/提交与缩写展开，普通输入支持 \\ 缩写', () => {
    mountController('addition-4');
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const list = q<HTMLUListElement>('[data-role="nng-step-autocomplete"]');

    input.value = 'rw [add';
    input.setSelectionRange(7, 7);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(list.hidden).toBe(false);
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Tab',
        keyCode: 229,
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(input.value).toBe('rw [add');
    expect(list.hidden).toBe(false);

    const composingInput = new Event('input', { bubbles: true }) as InputEvent;
    Object.defineProperty(composingInput, 'isComposing', { value: true });
    input.value = '\\to ';
    input.setSelectionRange(4, 4);
    input.dispatchEvent(composingInput);
    expect(input.value).toBe('\\to ');

    input.value = '\\to ';
    input.setSelectionRange(4, 4);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(input.value).toBe('→ ');

    input.value = '\\forall';
    input.setSelectionRange(7, 7);
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }),
    );
    expect(input.value).toBe('∀');
  });

  it('行中展开缩写后光标停在符号之后而非行尾', () => {
    mountController('addition-4');
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');

    input.value = '\\to rest';
    input.setSelectionRange(4, 4);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(input.value).toBe('→ rest');
    expect(input.selectionStart).toBe(1);
    expect(input.selectionEnd).toBe(1);

    input.value = 'exact \\N here';
    input.setSelectionRange(8, 8);
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }),
    );
    expect(input.value).toBe('exact ℕ here');
    expect(input.selectionStart).toBe(7);
    expect(input.selectionEnd).toBe(7);
  });

  it('compositionend 后刷新自动补全候选', () => {
    mountController('addition-4');
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const list = q<HTMLUListElement>('[data-role="nng-step-autocomplete"]');

    input.value = 'rw [add';
    input.setSelectionRange(7, 7);
    const composingInput = new Event('input', { bubbles: true }) as InputEvent;
    Object.defineProperty(composingInput, 'isComposing', { value: true });
    input.dispatchEvent(composingInput);
    expect(list.hidden).toBe(true);

    input.dispatchEvent(new Event('compositionend', { bubbles: true }));
    expect(list.hidden).toBe(false);
    expect(list.textContent).toContain('add_comm');
    expect(input.getAttribute('aria-expanded')).toBe('true');
  });

  it('ARIA 1.2 Combobox 同步唯一 option id 与 aria-activedescendant，关闭时移除', () => {
    mountController('addition-4');
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const list = q<HTMLUListElement>('[data-role="nng-step-autocomplete"]');

    input.value = 'rw [add';
    input.setSelectionRange(7, 7);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const active = list.querySelector<HTMLElement>('[role="option"][aria-selected="true"]')!;
    expect(active.id).toBe('nng-step-autocomplete-option-0');
    expect(input.getAttribute('aria-activedescendant')).toBe(active.id);
    expect(list.querySelector('button')).toBeNull();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(input.getAttribute('aria-activedescendant')).toBe('nng-step-autocomplete-option-1');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(input.hasAttribute('aria-activedescendant')).toBe(false);
  });

  it('步骤标签页支持方向键 / Home / End 漫游并同步选中态与焦点', async () => {
    const { shell, controller } = mountController('addition-2');
    controller.attachPanelInteractions();
    shell.run.mockResolvedValue([{ severity: 1, message: 'unsolved goals\na b : ℕ\n⊢ a = a' }]);
    await submitForm('induction b with d hd');

    const tab1 = q<HTMLButtonElement>('[data-nng-step-tab="1"]');
    const tab0 = q<HTMLButtonElement>('[data-nng-step-tab="0"]');
    expect(tab1.getAttribute('tabindex')).toBe('0');
    expect(tab0.getAttribute('tabindex')).toBe('-1');

    tab1.focus();
    tab1.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement?.getAttribute('data-nng-step-tab')).toBe('0');
    expect(q('[data-role="nng-history-banner"]')).not.toBeNull();

    const activeZero = q<HTMLButtonElement>('[data-nng-step-tab="0"]');
    activeZero.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement?.getAttribute('data-nng-step-tab')).toBe('1');
    expect(q('[data-role="nng-history-banner"]')).toBeNull();

    const activeOne = q<HTMLButtonElement>('[data-nng-step-tab="1"]');
    activeOne.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement?.getAttribute('data-nng-step-tab')).toBe('0');

    const activeZeroAgain = q<HTMLButtonElement>('[data-nng-step-tab="0"]');
    activeZeroAgain.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }),
    );
    expect(document.activeElement?.getAttribute('data-nng-step-tab')).toBe('1');

    const current = q<HTMLButtonElement>('[data-nng-step-tab="1"]');
    current.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowLeft',
        keyCode: 229,
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(document.activeElement?.getAttribute('data-nng-step-tab')).toBe('1');
  });

  it('警告反馈切换为 alert 语义，普通反馈保持 status', async () => {
    const { shell, controller } = mountController('addition-2');
    controller.attachPanelInteractions();
    const feedback = q<HTMLElement>('[data-role="nng-step-feedback"]');
    expect(feedback.getAttribute('role')).toBe('status');
    shell.run.mockResolvedValueOnce([
      { severity: 1, message: 'Tactic `rewrite` failed: Did not find an occurrence' },
    ]);
    await submitForm('rw [h]');
    expect(feedback.getAttribute('role')).toBe('alert');
    expect(feedback.getAttribute('aria-live')).toBe('assertive');
  });
});

describe('自动补全下拉交互', () => {
  it('支持聚焦/输入弹出、上下键循环、Tab/点击采纳、Escape 与失焦关闭', () => {
    mountController('addition-4');
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const list = q<HTMLUListElement>('[data-role="nng-step-autocomplete"]');

    input.dispatchEvent(new Event('focus'));
    expect(list.hidden).toBe(true);

    input.value = 'rw [add';
    input.setSelectionRange(7, 7);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(list.hidden).toBe(false);
    expect(input.getAttribute('aria-expanded')).toBe('true');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(input.value).toContain('rw [');
    expect(list.hidden).toBe(true);

    input.value = 'rw [add';
    input.setSelectionRange(7, 7);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const candidate = list.querySelector<HTMLButtonElement>('[data-nng-ac-index]')!;
    list.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    candidate.click();
    expect(input.value).toContain(']');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(list.hidden).toBe(true);
    expect(input.getAttribute('aria-expanded')).toBe('false');

    input.value = 'x';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    input.dispatchEvent(new Event('blur'));
    expect(list.hidden).toBe(true);
  });

  it('点击列表空白或越界索引、已通关/忙碌/编辑态均安全收敛', async () => {
    const { shell, setSolved } = mountController('addition-4');
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const list = q<HTMLUListElement>('[data-role="nng-step-autocomplete"]');

    // 点击非候选项背景与非法索引：不抛错且不改变输入框
    list.click();
    input.value = 'rw [add';
    input.setSelectionRange(7, 7);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    for (const btn of list.querySelectorAll<HTMLButtonElement>('[data-nng-ac-index]')) {
      btn.dataset.nngAcIndex = 'nope';
    }
    list.querySelector<HTMLButtonElement>('[data-nng-ac-index]')!.click();
    expect(input.value).toBe('rw [add');

    // 索引存在但越界（点一个伪造的高索引按钮）
    const fake = document.createElement('button');
    fake.dataset.nngAcIndex = '99';
    list.append(fake);
    fake.click();

    // 已通关 / 编辑模式下隐藏候选
    setSolved(true);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(list.hidden).toBe(true);
    setSolved(false);

    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(list.hidden).toBe(true);
    expect(shell.run).not.toHaveBeenCalled();
    await flush();
  });

  it('缺少自动补全列表节点时输入与方法仍可用', () => {
    mountController('addition-4', 'zh', {
      beforeCreate: () => {
        q('[data-role="nng-step-autocomplete"]').remove();
      },
    });
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    input.value = 'rw [add';
    input.setSelectionRange(7, 7);
    expect(() => input.dispatchEvent(new Event('input', { bubbles: true }))).not.toThrow();
    expect(() => input.dispatchEvent(new Event('blur'))).not.toThrow();
  });
});

describe('右侧图鉴说明书、编辑区片段与符号条', () => {
  it('选择/取消战术与引理药丸，展开关闭说明书并执行示例/填入/运行动作', async () => {
    const { shell, onCleared } = mountController('tutorial-1');
    const doc = q('[data-role="nng-inventory-doc"]');

    // 未选择时点击说明书面板内部空白不触发动作
    doc.click();
    expect(doc.hidden).toBe(true);

    const rflBtn = q<HTMLButtonElement>('[data-nng-tactic="rfl"]');
    rflBtn.click();
    expect(doc.hidden).toBe(false);
    expect(rflBtn.getAttribute('aria-pressed')).toBe('true');
    rflBtn.click();
    expect(doc.hidden).toBe(true);

    // 重新打开并点击示例 / 填入
    q<HTMLButtonElement>('[data-nng-tactic="rfl"]').click();
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const example = doc.querySelector<HTMLButtonElement>('[data-nng-doc-example]');
    if (example) {
      example.click();
      expect(input.value.length).toBeGreaterThan(0);
    }
    doc.querySelector<HTMLButtonElement>('[data-role="nng-doc-insert"]')?.click();
    expect(input.value).toBe('rfl');

    // 运行在 shell 未挂载前进入队列，挂载后自动执行
    doc.querySelector<HTMLButtonElement>('[data-role="nng-doc-run"]')?.click();
    expect(shell.run).not.toHaveBeenCalled();

    shell.run.mockResolvedValue([]);
    const queuedRun = mountController('tutorial-1');
    q<HTMLButtonElement>('[data-nng-tactic="rfl"]').click();
    q<HTMLButtonElement>('[data-role="nng-doc-run"]')?.click();
    queuedRun.controller.attachPanelInteractions();
    await flush();
    expect(queuedRun.shell.run).toHaveBeenCalledTimes(1);
    expect(queuedRun.onCleared).toHaveBeenCalledWith(3);
    expect(onCleared).not.toHaveBeenCalled();

    // 关闭说明书后点击残留按钮不抛错
    q<HTMLButtonElement>('[data-role="nng-doc-close"]')?.click();
    expect(() => q<HTMLButtonElement>('[data-role="nng-doc-insert"]')?.click()).not.toThrow();

    // 示例按钮缺少 data-nng-doc-example 时忽略
    q<HTMLButtonElement>('[data-nng-tactic="rfl"]').click();
    const exampleBtn = q<HTMLButtonElement>('[data-nng-doc-example]');
    delete exampleBtn.dataset.nngDocExample;
    expect(() => exampleBtn.click()).not.toThrow();

    // 成功执行 rfl 关闭关卡
    const clearing = mountController('tutorial-1');
    clearing.controller.attachPanelInteractions();
    q<HTMLButtonElement>('[data-nng-tactic="rfl"]').click();
    q<HTMLButtonElement>('[data-role="nng-doc-run"]')?.click();
    await flush();
    expect(clearing.shell.run).toHaveBeenCalledTimes(1);
    expect(clearing.onCleared).toHaveBeenCalledWith(3);
  });

  it('引理药丸切换文档并按正反向写入，编辑器模式阻止重复片段并支持符号插入', () => {
    const { shell } = mountController('addition-2');
    const lemmaBtn = q<HTMLButtonElement>('[data-nng-lemma="zero_add"]');
    const dirBtn = q<HTMLButtonElement>('[data-role="nng-rw-dir"]');
    lemmaBtn.click();
    expect(q('[data-role="nng-inventory-doc"]').hidden).toBe(false);
    dirBtn.click();
    expect(q('[data-role="nng-inventory-doc"]').textContent).toContain('反向');
    lemmaBtn.click();
    expect(q<HTMLElement>('[data-role="nng-inventory-doc"]').hidden).toBe(true);

    q<HTMLButtonElement>('[data-nng-lemma="zero_add"]').click();
    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    shell.getCode.mockReturnValue('theorem t : True := by\n  rw [← zero_add]');
    const lemmaDocInsert = q<HTMLButtonElement>('[data-role="nng-doc-insert"]');
    lemmaDocInsert.click();
    expect(q<HTMLElement>('[data-role="nng-step-feedback"]').hidden).toBe(false);

    shell.getCode.mockReturnValue('theorem t : True := by\n  sorry\n');
    lemmaDocInsert.click();
    expect(shell.setCode).toHaveBeenCalled();

    // 符号条在单步与编辑模式分别写入输入框与编辑器
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const expectedCode = assembleProofFromSteps(
      extractTheoremHeader(gameLevelBySlug('addition-2')!.starter.zh),
      [],
    );
    shell.getCode.mockReturnValue(expectedCode);
    q<HTMLButtonElement>('[data-role="nng-mode-typewriter"]').click();
    input.value = 'ab';
    input.setSelectionRange(1, 1);
    symbolButton('⊢').click();
    expect(input.value).toBe('a⊢b');
    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    symbolButton('∀').click();
    expect(shell.insert).toHaveBeenCalledWith('∀');

    // 无 data-nng-symbol 的空符号按钮被忽略
    const symbolBtn = q<HTMLButtonElement>('[data-nng-symbol]');
    delete symbolBtn.dataset.nngSymbol;
    expect(() => symbolBtn.click()).not.toThrow();
  });

  it('自由编辑模式缺少 shell 时插入片段安全返回；关闭态下运行按钮不调用', () => {
    const shell = makeShell();
    mountController('addition-2', 'zh', { shell });
    q<HTMLButtonElement>('[data-nng-lemma="zero_add"]').click();
    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    q<HTMLButtonElement>('[data-role="nng-doc-close"]').click();
    expect(() => q<HTMLButtonElement>('[data-role="nng-doc-insert"]')?.click()).not.toThrow();

    mountController('addition-2', 'zh', { shellFactory: () => null });
    q<HTMLButtonElement>('[data-nng-lemma="zero_add"]').click();
    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    expect(() => q<HTMLButtonElement>('[data-role="nng-doc-insert"]')?.click()).not.toThrow();
    expect(() => symbolButton('∀').click()).not.toThrow();
  });
});

describe('单步提交、运行时握手与错误回滚', () => {
  it('未确认运行时提示下载，确认后启动失败与异常给出可操作警告', async () => {
    const { shell, controller } = mountController('tutorial-1', 'zh', { ack: null });
    controller.attachPanelInteractions();
    shell.isReady.mockReturnValue(false);
    await submitForm('rfl');
    expect(q<HTMLElement>('[data-role="nng-runtime-prompt"]').hidden).toBe(false);
    expect(q('[data-role="nng-step-feedback"]').textContent).toContain('下载');

    // 确认运行时但启动仍失败
    setNngRuntimeAck('accepted');
    shell.whenReady.mockResolvedValue(false);
    shell.start.mockResolvedValue(false);
    shell.getProgress.mockReturnValue({ label: '卡住了', kind: 'loading', ratio: null });
    await submitForm('rfl');
    expect(q('[data-role="nng-step-feedback"]').textContent).toContain('卡住了');

    // whenReady 抛 Error
    shell.whenReady.mockRejectedValueOnce(new Error('network down'));
    await submitForm('rfl');
    expect(q('[data-role="nng-step-feedback"]').textContent).toContain('network down');

    // whenReady 抛字符串
    shell.whenReady.mockRejectedValueOnce('offline');
    await submitForm('rfl');
    expect(q('[data-role="nng-step-feedback"]').textContent).toContain('offline');

    // whenReady 通过但 isReady 仍为 false：需要再次检查
    shell.whenReady.mockResolvedValueOnce(true);
    await submitForm('rfl');
    expect(shell.run).not.toHaveBeenCalled();

    // 就绪后继续执行本次 rfl 并通关
    shell.isReady.mockReturnValue(true);
    shell.whenReady.mockResolvedValue(true);
    shell.run.mockResolvedValue([]);
    const cleared = mountController('tutorial-1');
    cleared.controller.attachPanelInteractions();
    await submitForm('   ');
    expect(cleared.shell.run).not.toHaveBeenCalled();
    await submitForm('rfl');
    expect(cleared.shell.run).toHaveBeenCalledTimes(1);
    expect(cleared.onCleared).toHaveBeenCalledWith(3);
  });

  it('whenReady 恢复就绪后继续执行，重复步骤提示、推进与错误/异常均回滚代码', async () => {
    const { shell, controller, onCleared } = mountController('addition-2');
    controller.attachPanelInteractions();
    shell.run.mockResolvedValue([
      { severity: 1, message: 'unsolved goals\na b : ℕ\n⊢ succ a + b = succ (a + b)' },
    ]);
    await submitForm('induction b with d hd');
    expect(onCleared).not.toHaveBeenCalled();
    expect(q<HTMLElement>('[data-role="nng-step-feedback"]').hidden).toBe(false);
    expect(q('[data-role="nng-step-feedback"]').textContent).toContain('目标已向前推进');

    // 失败步：rewrite 错误回滚并保留警告色
    shell.run.mockResolvedValueOnce([
      { severity: 1, message: 'Tactic `rewrite` failed: Did not find an occurrence' },
    ]);
    await submitForm('rw [h]');
    expect(shell.setCode).toHaveBeenCalled();
    expect(q('[data-role="nng-step-feedback"]').textContent).toContain('未在当前目标里找到');

    // shell.run 抛 Error 与字符串
    shell.run.mockRejectedValueOnce(new Error('worker crashed'));
    await submitForm('rw [h]');
    expect(q('[data-role="nng-step-feedback"]').textContent).toContain('worker crashed');
    shell.run.mockRejectedValueOnce('boom');
    await submitForm('rw [h]');
    expect(q('[data-role="nng-step-feedback"]').textContent).toContain('boom');
  });

  it('等待运行时期间防止重复提交，未挂载前提交进入队列并在挂载后执行', async () => {
    let resolveRun!: (value: DiagEntry[]) => void;
    const pending = mountController('tutorial-1');
    pending.shell.run.mockImplementation(
      () =>
        new Promise<DiagEntry[]>((resolve) => {
          resolveRun = resolve;
        }),
    );
    pending.controller.attachPanelInteractions();
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const form = q<HTMLFormElement>('[data-role="nng-step-form"]');
    input.value = 'rfl';
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(pending.controller.isBusy()).toBe(true);
    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(pending.shell.run).toHaveBeenCalledTimes(1);
    resolveRun([]);
    await flush();
    expect(pending.controller.isBusy()).toBe(false);

    // 未挂载时提交先进入 queuedStep，挂载后自动消费
    const queued = mountController('tutorial-1');
    const queuedInput = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const queuedForm = q<HTMLFormElement>('[data-role="nng-step-form"]');
    queuedInput.value = 'rfl';
    queuedForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    expect(queued.shell.run).not.toHaveBeenCalled();
    queued.controller.attachPanelInteractions();
    await flush();
    expect(queued.shell.run).toHaveBeenCalledTimes(1);
  });

  it('重复 rfl 被判定为重复步骤且不调用运行时；已通关或缺少 shell/输入框时表单安全忽略', async () => {
    const { shell, controller, setSolved } = mountController('addition-2');
    controller.attachPanelInteractions();
    shell.run.mockImplementation(async () => [
      { severity: 1, message: 'unsolved goals\na b : ℕ\n⊢ a = a' },
    ]);
    await submitForm('rfl');
    const callsAfterFirst = shell.run.mock.calls.length;
    await submitForm('rfl');
    expect(shell.run.mock.calls.length).toBe(callsAfterFirst);
    expect(q('[data-role="nng-step-feedback"]').textContent).toContain('重复');

    setSolved(true);
    await submitForm('rfl');
    expect(shell.run.mock.calls.length).toBe(callsAfterFirst);
    setSolved(false);

    const nullShell = mountController('tutorial-1', 'zh', { shellFactory: () => null });
    nullShell.controller.attachPanelInteractions();
    await submitForm('rfl');
    expect(q<HTMLElement>('[data-role="nng-step-feedback"]').hidden).toBe(true);

    const noInput = mountController('tutorial-1');
    noInput.controller.attachPanelInteractions();
    q<HTMLInputElement>('[data-role="nng-step-input"]').remove();
    expect(() =>
      q<HTMLFormElement>('[data-role="nng-step-form"]').dispatchEvent(
        new Event('submit', { cancelable: true, bubbles: true }),
      ),
    ).not.toThrow();
  });

  it('未确认运行时提示下载、启动失败与 shell 缺失时自由编辑/快捷键安全降级', async () => {
    const noShell = mountController('tutorial-1', 'zh', { shellFactory: () => null });
    noShell.controller.runShortcutAction();
    expect(noShell.controller.undoShortcutAction()).toBe(false);
    noShell.controller.attachPanelInteractions();
    await submitForm('rfl');

    const { controller } = mountController('tutorial-1');
    controller.attachPanelInteractions();
    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    const shell = makeShell();
    shell.run.mockRejectedValue(new Error('editor fail'));
    // 重新挂载编辑器模式并使用可控 shell
    const editor = mountController('tutorial-1', 'zh', { shell });
    editor.controller.attachPanelInteractions();
    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    editor.controller.runShortcutAction();
    await flush();
    expect(shell.run).toHaveBeenCalled();
    expect(editor.controller.undoShortcutAction()).toBe(false);
  });
});

describe('时间线回退、重置、晚到诊断 reconcile 与快捷键', () => {
  const goalDiag = [
    {
      severity: 1,
      message: 'unsolved goals\na b : ℕ\n⊢ succ a + b = succ (a + b)',
    },
  ];

  it('时间线标签、回退、跳到最新、重放与撤销按钮驱动状态机', async () => {
    const { shell, controller, onResetState } = mountController('addition-2');
    controller.attachPanelInteractions();
    shell.run.mockResolvedValue(goalDiag);
    await submitForm('induction b with d hd');
    expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(2);

    // 非按钮区域点击不触发动作
    q('[data-role="nng-timeline"]').click();
    q('[data-role="nng-timeline"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));

    // 历史步骤与非法索引
    const invalidTab = document.createElement('button');
    invalidTab.dataset.nngStepTab = 'abc';
    q('[data-role="nng-timeline"]').append(invalidTab);
    invalidTab.click();

    q<HTMLButtonElement>('[data-nng-step-tab="0"]').click();
    expect(q('[data-role="nng-history-banner"]')).not.toBeNull();
    q<HTMLButtonElement>('[data-role="nng-jump-latest"]').click();
    expect(q('[data-role="nng-history-banner"]')).toBeNull();

    const invalidRewind = document.createElement('button');
    invalidRewind.dataset.nngRewind = 'abc';
    q('[data-role="nng-timeline"]').append(invalidRewind);
    invalidRewind.click();

    const undoBtn = q<HTMLButtonElement>('[data-role="nng-undo"]');
    undoBtn.click();
    await flush();
    expect(undoBtn.disabled).toBe(true);
    expect(onResetState).toHaveBeenCalled();

    // 重置到初始代码
    shell.isReady.mockReturnValue(false);
    const resetBtn = q<HTMLButtonElement>('[data-role="nng-reset"]');
    resetBtn.disabled = false;
    resetBtn.click();
    expect(shell.setCode).toHaveBeenLastCalledWith(gameLevelBySlug('addition-2')!.starter.zh);

    // 历史回看时点击回退按钮调用 rewind
    shell.isReady.mockReturnValue(true);
    shell.run.mockResolvedValue(goalDiag);
    await submitForm('induction b with d hd');
    q<HTMLButtonElement>('[data-nng-step-tab="0"]').click();
    q<HTMLButtonElement>('[data-nng-rewind="0"]').click();
    await flush();
    expect(shell.run).toHaveBeenCalled();

    // 未就绪时回退只写回代码；run 抛错也安全写回
    q<HTMLButtonElement>('[data-role="nng-reset"]').click();
    shell.isReady.mockReturnValue(true);
    shell.run.mockResolvedValue(goalDiag);
    await submitForm('induction b with d hd');
    shell.isReady.mockReturnValue(false);
    q<HTMLButtonElement>('[data-role="nng-undo"]').click();
    await flush();
    expect(shell.setCode).toHaveBeenCalled();
    shell.isReady.mockReturnValue(true);
    shell.run.mockRejectedValueOnce(new Error('rewind fail'));
    shell.run.mockResolvedValueOnce(goalDiag);
    await submitForm('induction b with d hd');
    q<HTMLButtonElement>('[data-role="nng-undo"]').click();
    await flush();
    expect(shell.setCode).toHaveBeenCalled();
  });

  it('Ctrl+Enter / Ctrl+Z 快捷键在单步与编辑模式按上下文分发', async () => {
    const { shell, controller } = mountController('addition-2');
    controller.attachPanelInteractions();
    shell.run.mockResolvedValue(goalDiag);
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    input.value = 'induction b with d hd';
    expect(controller.undoShortcutAction()).toBe(false);
    controller.runShortcutAction();
    await flush();
    expect(shell.run).toHaveBeenCalled();
    expect(controller.undoShortcutAction()).toBe(true);

    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    shell.getCode.mockReturnValue('theorem t := by\n  trivial');
    controller.runShortcutAction();
    await flush();

    // 单步模式缺少输入框时 runShortcutAction 忽略
    const noInput = mountController('addition-2');
    noInput.controller.attachPanelInteractions();
    q<HTMLInputElement>('[data-role="nng-step-input"]').remove();
    expect(() => noInput.controller.runShortcutAction()).not.toThrow();
  });

  it('晚到诊断仅对真实错误回滚，对 unsolved goals 保留并恢复目标，且忽略不匹配/非错误/编辑态', async () => {
    const { shell, controller, onResetState, setSolved } = mountController('addition-2');
    controller.attachPanelInteractions();
    shell.run.mockResolvedValue(goalDiag);
    await submitForm('induction b with d hd');
    const header = extractTheoremHeader(gameLevelBySlug('addition-2')!.starter.zh);
    const expected = assembleProofFromSteps(header, ['induction b with d hd']);
    shell.getCode.mockReturnValue(expected);

    // 编辑态忽略
    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    controller.reconcileLateDiagnostics([
      diag('Tactic `rewrite` failed: Did not find an occurrence'),
    ]);
    expect(onResetState).not.toHaveBeenCalled();
    q<HTMLButtonElement>('[data-role="nng-mode-typewriter"]').click();

    // 无错误/仅 warning 忽略
    controller.reconcileLateDiagnostics([diag('warning', 2)]);
    controller.reconcileLateDiagnostics([]);

    // 当前代码与期望不一致时忽略
    shell.getCode.mockReturnValue('different code');
    controller.reconcileLateDiagnostics([
      diag('Tactic `rewrite` failed: Did not find an occurrence'),
    ]);
    expect(onResetState).not.toHaveBeenCalled();

    // unsolved goals 晚到且保持步骤，仅恢复目标文本
    shell.getCode.mockReturnValue(expected);
    setSolved(true);
    controller.reconcileLateDiagnostics([
      diag('unsolved goals\na b : MyNat\n⊢ succ a + b = succ (a + b)'),
    ]);
    expect(onResetState).toHaveBeenCalledTimes(1);
    expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(2);

    // 真实错误回滚最后一步
    setSolved(false);
    shell.getCode.mockReturnValue(expected);
    controller.reconcileLateDiagnostics([
      diag('Tactic `rewrite` failed: Did not find an occurrence'),
    ]);
    expect(onResetState).toHaveBeenCalledTimes(2);
    expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(1);

    // 已通关且无 sorry 时错误全为 sorry 诊断直接忽略
    const cleared = mountController('tutorial-1');
    cleared.controller.attachPanelInteractions();
    await submitForm('rfl');
    expect(cleared.onCleared).toHaveBeenCalledWith(3);
    cleared.shell.getCode.mockReturnValue('theorem tutorial_1 := by\n  rfl\n');
    cleared.controller.reconcileLateDiagnostics([diag('declaration uses sorry')]);
    expect(cleared.onResetState).not.toHaveBeenCalled();
  });

  it('缺少多个可选 DOM 节点时控制器仍可同步、提交与回退', async () => {
    const removed = [
      '[data-role="nng-runtime-prompt"]',
      '[data-role="nng-goal-status"]',
      '[data-role="nng-rule-warning"]',
      '[data-role="nng-victory-card"]',
      '[data-role="nng-step-feedback"]',
      '[data-role="nng-step-autocomplete"]',
      '[data-role="nng-inventory-doc"]',
      '[data-role="nng-lemma-empty"]',
      '[data-role="nng-lemma-search"]',
      '[data-role="nng-hint-counter"]',
      '[data-role="nng-toggle-solution"]',
      '[data-role="nng-next-hint"]',
      '[data-role="nng-rw-dir"]',
      '[data-role="nng-goal-mode"]',
      '[data-role="nng-mode-typewriter"]',
      '[data-role="nng-mode-editor"]',
      '[data-role="nng-undo"]',
      '[data-role="nng-reset"]',
      '[data-role="nng-timeline"]',
      '[data-role="nng-solution-code"]',
      '[data-role="nng-sfx-toggle"]',
    ];
    const { shell, controller, onCleared } = mountController('tutorial-1', 'zh', {
      beforeCreate: () => {
        for (const selector of removed) document.body.querySelector(selector)?.remove();
      },
    });
    expect(() => controller.syncControls()).not.toThrow();
    expect(() => controller.clearStepFeedback()).not.toThrow();
    controller.attachPanelInteractions();
    await submitForm('rfl');
    expect(onCleared).toHaveBeenCalledWith(3);
    // 无时间线节点时回退/重置方法仍安全
    expect(() => controller.undoShortcutAction()).not.toThrow();
    expect(() => controller.reconcileLateDiagnostics([])).not.toThrow();
    expect(shell.setCode).not.toHaveBeenCalledWith('');
  });

  it('提交步骤后持久化 timelineEntries，重载恢复并在 resetLevel 时清理', async () => {
    const first = mountController('addition-2');
    first.controller.attachPanelInteractions();
    first.shell.run.mockResolvedValue(goalDiag);
    await submitForm('induction b with d hd');
    const key = 'lean-init-ide:nng-timeline:v1:addition-2';
    const stored = JSON.parse(localStorage.getItem(key) ?? 'null') as {
      starterHash?: string;
      entries?: unknown[];
    };
    expect(stored.starterHash).toBeTypeOf('string');
    expect(stored.entries).toEqual([
      {
        tactic: 'induction b with d hd',
        goalAfter: 'a b : ℕ\n⊢ succ a + b = succ (a + b)',
      },
    ]);

    const restored = mountController('addition-2', 'zh', { preserveTimeline: true });
    expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(2);
    restored.controller.attachPanelInteractions();
    expect(restored.shell.setCode).toHaveBeenCalledWith(
      assembleProofFromSteps(extractTheoremHeader(gameLevelBySlug('addition-2')!.starter.zh), [
        'induction b with d hd',
      ]),
    );
    q<HTMLButtonElement>('[data-role="nng-reset"]').click();
    expect(localStorage.getItem(key)).toBeNull();
    expect(document.body.querySelectorAll('[data-nng-step-tab]')).toHaveLength(1);
  });

  it('空根节点下所有公开方法安全返回默认值', () => {
    document.body.innerHTML = '';
    const controller = createNngTypewriterController({
      root: document.body,
      locale: 'zh',
      level: gameLevelBySlug('tutorial-1')!,
      getShell: () => null,
      onCleared: vi.fn(),
      onResetState: vi.fn(),
      isSolved: () => false,
    });
    expect(() => controller.syncControls()).not.toThrow();
    expect(() => controller.clearStepFeedback()).not.toThrow();
    expect(() => controller.attachPanelInteractions()).not.toThrow();
    expect(() => controller.runShortcutAction()).not.toThrow();
    expect(controller.undoShortcutAction()).toBe(false);
    expect(controller.reconcileLateDiagnostics([])).not.toBeDefined();
    expect(controller.getActiveMode()).toBe('typewriter');
    expect(controller.isBusy()).toBe(false);
  });

  it('R2-1：自由编辑与单步代码一致时直接切回；有差异时弹出内联确认条并支持取消或放弃改动', () => {
    const { controller, shell } = mountController('tutorial-1', 'zh');
    const expected = assembleProofFromSteps(
      extractTheoremHeader(gameLevelBySlug('tutorial-1')!.starter.zh),
      [],
    );
    shell.getCode.mockReturnValue(`${expected.replace(/\n/g, '\r\n')}   `);
    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    q<HTMLButtonElement>('[data-role="nng-mode-typewriter"]').click();
    expect(controller.getActiveMode()).toBe('typewriter');
    expect(document.body.querySelector('[data-role="nng-mode-confirm"]')).toBeNull();

    q<HTMLButtonElement>('[data-role="nng-mode-editor"]').click();
    shell.getCode.mockReturnValue('theorem edited : True := by\n  trivial\n');
    shell.setCode.mockClear();
    q<HTMLButtonElement>('[data-role="nng-mode-typewriter"]').click();
    const banner = q<HTMLElement>('[data-role="nng-mode-confirm"]');
    expect(banner.hidden).toBe(false);
    expect(controller.getActiveMode()).toBe('editor');
    expect(shell.setCode).not.toHaveBeenCalled();

    q<HTMLButtonElement>('[data-role="nng-mode-confirm-cancel"]').click();
    expect(banner.hidden).toBe(true);
    expect(controller.getActiveMode()).toBe('editor');
    expect(shell.setCode).not.toHaveBeenCalled();

    q<HTMLButtonElement>('[data-role="nng-mode-typewriter"]').click();
    expect(banner.hidden).toBe(false);
    q<HTMLButtonElement>('[data-role="nng-mode-confirm-discard"]').click();
    expect(banner.hidden).toBe(true);
    expect(controller.getActiveMode()).toBe('typewriter');
    expect(shell.setCode).toHaveBeenCalledWith(expected);
  });

  it('R2-4：自动补全精确匹配当前输入时按 Enter 关闭下拉并放行提交，点击采纳后不再重开', () => {
    mountController('tutorial-1', 'zh');
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const acList = q<HTMLUListElement>('[data-role="nng-step-autocomplete"]');

    input.value = 'rfl';
    input.setSelectionRange(3, 3);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(acList.hidden).toBe(false);

    const enterEvent = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(enterEvent);
    expect(enterEvent.defaultPrevented).toBe(false);
    expect(acList.hidden).toBe(true);

    // 精确匹配点击采纳后关闭而不重开
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(acList.hidden).toBe(false);
    const firstOpt = acList.querySelector<HTMLButtonElement>('[data-nng-ac-index="0"]')!;
    firstOpt.click();
    expect(acList.hidden).toBe(true);
  });

  it('R2-5：挂载前 Undo/Reset 保持禁用，空表单提交不覆盖已排队的非空步骤', async () => {
    const key = 'lean-init-ide:nng-timeline:v1:addition-2';
    localStorage.setItem(key, '');
    const starter = gameLevelBySlug('addition-2')!.starter.zh;
    const { saveNngTimeline } = await import('../games/nng-typewriter-progress');
    saveNngTimeline('addition-2', starter, [
      { tactic: 'induction b with d hd', goalAfter: 'a b : ℕ\n⊢ succ a + b = succ (a + b)' },
    ]);

    const { controller, shell } = mountController('addition-2', 'zh', { preserveTimeline: true });
    const undoBtn = q<HTMLButtonElement>('[data-role="nng-undo"]');
    const resetBtn = q<HTMLButtonElement>('[data-role="nng-reset"]');
    expect(undoBtn.disabled).toBe(true);
    expect(resetBtn.disabled).toBe(true);

    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const form = q<HTMLFormElement>('[data-role="nng-step-form"]');
    input.value = 'rfl';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    input.value = '   ';
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

    shell.run.mockResolvedValue([]);
    controller.attachPanelInteractions();
    await flush();
    expect(shell.run).toHaveBeenCalledTimes(1);
    expect(undoBtn.disabled).toBe(false);
    expect(resetBtn.disabled).toBe(false);
  });

  it('自动补全动态翻转方向并使用 font-sans break-normal 避免 CJK 断词', () => {
    mountController('addition-4', 'zh');
    const input = q<HTMLInputElement>('[data-role="nng-step-input"]');
    const list = q<HTMLUListElement>('[data-role="nng-step-autocomplete"]');

    vi.spyOn(input, 'getBoundingClientRect').mockReturnValue({
      top: 400,
      bottom: 440,
      left: 0,
      right: 300,
      width: 300,
      height: 40,
      x: 0,
      y: 400,
      toJSON: () => ({}),
    });
    input.value = 'rw [add';
    input.setSelectionRange(7, 7);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(list.classList.contains('bottom-full')).toBe(true);
    expect(list.classList.contains('top-full')).toBe(false);

    const detail = list.querySelector<HTMLElement>('[role="option"] > span:last-child')!;
    expect(detail.className).toContain('font-sans');
    expect(detail.className).toContain('break-normal');
    expect(detail.className).not.toContain('font-mono');

    vi.spyOn(input, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 140,
      left: 0,
      right: 300,
      width: 300,
      height: 40,
      x: 0,
      y: 100,
      toJSON: () => ({}),
    });
    input.dispatchEvent(new Event('focus'));
    expect(list.classList.contains('top-full')).toBe(true);
    expect(list.classList.contains('bottom-full')).toBe(false);
  });

  it('未确认运行时且面板未挂载时提交步骤立即展示内联下载触发器并在点击后继续真实校验', async () => {
    const { controller, shell } = mountController('tutorial-1', 'zh', { ack: null });
    shell.isReady.mockReturnValue(false);
    await submitForm('rfl');

    expect(q<HTMLElement>('[data-role="nng-runtime-prompt"]').hidden).toBe(false);
    const inlineStart = q<HTMLButtonElement>('[data-role="nng-inline-runtime-start"]');
    expect(inlineStart).not.toBeNull();
    expect(shell.run).not.toHaveBeenCalled();

    // 面板挂载但仍未授权时保留排队步骤与内联下载按钮
    controller.attachPanelInteractions();
    expect(q<HTMLButtonElement>('[data-role="nng-inline-runtime-start"]')).not.toBeNull();
    expect(shell.run).not.toHaveBeenCalled();

    // 点击内联下载触发器：写入共享授权并走真实 Lean 校验
    shell.whenReady.mockImplementation(async () => {
      shell.isReady.mockReturnValue(true);
      return true;
    });
    shell.run.mockResolvedValue([]);
    q<HTMLButtonElement>('[data-role="nng-inline-runtime-start"]').click();
    await flush();
    expect(readNngRuntimeAck()).toBe('accepted');
    expect(shell.run).toHaveBeenCalledTimes(1);
  });

  it('Issue #433：单步模式启用内核裁决时，ok=true 放行通关；ok=false 或 null 拦截回滚并给出中英文提示', async () => {
    const okVerdict = {
      ok: true,
      provider: 'lean-kernel-lsp' as const,
      reason: 'verified' as const,
      targets: ['theorem_1'],
      axiomReports: [],
      disallowedAxioms: [],
      userDiagnostics: [],
      oracleDiagnostics: [],
    };
    const rejectedVerdict = {
      ok: false,
      provider: 'lean-kernel-lsp' as const,
      reason: 'disallowed-axiom' as const,
      targets: ['theorem_1'],
      axiomReports: [],
      disallowedAxioms: ['sorryAx'],
      userDiagnostics: [],
      oracleDiagnostics: [],
    };

    // 1. 中文模式下 disallowed-axiom 被拒收并显示反馈，不调用 onCleared
    const zhRejected = mountController('tutorial-1', 'zh');
    Object.assign(zhRejected.shell, { getOracleVerdict: vi.fn(() => rejectedVerdict) });
    zhRejected.controller.attachPanelInteractions();
    zhRejected.shell.run.mockResolvedValue([]);
    await submitForm('rfl');
    expect(zhRejected.onCleared).not.toHaveBeenCalled();
    expect(zhRejected.shell.setCode).toHaveBeenLastCalledWith(expect.stringContaining('sorry'));
    const zhFeedback = q<HTMLElement>('[data-role="nng-step-feedback"]');
    expect(zhFeedback.hidden).toBe(false);
    expect(zhFeedback.textContent).toContain('Lean 内核校验尚未通过');
    expect(zhFeedback.textContent).toContain('sorryAx');

    // 2. 英文模式下 null 裁决同样被拒收并显示英文反馈
    const enNull = mountController('tutorial-1', 'en');
    Object.assign(enNull.shell, { getOracleVerdict: vi.fn(() => null) });
    enNull.controller.attachPanelInteractions();
    enNull.shell.run.mockResolvedValue([]);
    await submitForm('rfl');
    expect(enNull.onCleared).not.toHaveBeenCalled();
    const enFeedback = q<HTMLElement>('[data-role="nng-step-feedback"]');
    expect(enFeedback.hidden).toBe(false);
    expect(enFeedback.textContent).toContain('Lean kernel verification did not pass');

    // 3. 内核裁决 ok=true 时放行通关
    const passed = mountController('tutorial-1', 'zh');
    Object.assign(passed.shell, { getOracleVerdict: vi.fn(() => okVerdict) });
    passed.controller.attachPanelInteractions();
    passed.shell.run.mockResolvedValue([]);
    await submitForm('rfl');
    expect(passed.onCleared).toHaveBeenCalledWith(3);
  });

  it('Issue #433：晚到诊断携带 oracleVerdict.ok=false 时撤销已通关状态并回滚最后一步', async () => {
    const okVerdict = {
      ok: true,
      provider: 'lean-kernel-lsp' as const,
      reason: 'verified' as const,
      targets: ['theorem_1'],
      axiomReports: [],
      disallowedAxioms: [],
      userDiagnostics: [],
      oracleDiagnostics: [],
    };
    const rejectedVerdict = {
      ok: false,
      provider: 'lean-kernel-lsp' as const,
      reason: 'disallowed-axiom' as const,
      targets: ['theorem_1'],
      axiomReports: [],
      disallowedAxioms: ['sorryAx'],
      userDiagnostics: [],
      oracleDiagnostics: [],
    };

    const cleared = mountController('tutorial-1', 'zh');
    Object.assign(cleared.shell, { getOracleVerdict: vi.fn(() => okVerdict) });
    cleared.controller.attachPanelInteractions();
    cleared.shell.run.mockImplementation(async (next: string) => {
      cleared.shell.setCode(next);
      return [];
    });
    await submitForm('rfl');
    expect(cleared.onCleared).toHaveBeenCalledWith(3);
    cleared.setSolved(true);

    cleared.controller.reconcileLateDiagnostics([], rejectedVerdict);
    expect(cleared.onResetState).toHaveBeenCalledTimes(1);
    expect(q<HTMLElement>('[data-role="nng-victory-card"]').hidden).toBe(true);
    const feedback = q<HTMLElement>('[data-role="nng-step-feedback"]');
    expect(feedback.hidden).toBe(false);
    expect(feedback.textContent).toContain('Lean 内核校验尚未通过');
    expect(feedback.textContent).toContain('sorryAx');
  });
});
