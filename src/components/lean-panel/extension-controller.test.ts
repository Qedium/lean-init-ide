import { beforeEach, describe, expect, it, vi } from 'vitest';
import { zh } from '../../i18n/zh';
import { createExtensionController } from './extension-controller';

const buildHost = () => {
  const host = document.createElement('div');
  host.innerHTML = `
    <span data-role="runtime-arch-label"></span>
    <span data-role="runtime-arch-note"></span>
    <button data-runtime-arch="wasm32"></button>
    <button data-runtime-arch="wasm64"></button>
    <div data-extension-row>
      <input type="checkbox" data-library-default="std" data-extension-arch="wasm32" />
      <button data-library="std" data-extension-arch="wasm32"></button>
    </div>
    <div data-extension-row>
      <input type="checkbox" data-library-default="batteries" data-extension-arch="wasm32" />
      <button data-library="batteries" data-extension-arch="wasm32"></button>
    </div>
    <button data-role="release-all-libraries"></button>
  `;
  return host;
};

describe('createExtensionController', () => {
  const t = zh.playground;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('课程需要 wasm32 扩展时自动把已存的 wasm64 偏好切回 wasm32 并持久化', async () => {
    localStorage.setItem('lean:runtime-arch', 'wasm64');
    const host = buildHost();
    const loadPacks = vi.fn().mockResolvedValue({ 'lean-std.index.json': new ArrayBuffer(4) });
    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: ['std'],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: (arch) => arch === 'wasm32',
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });

    expect(controller.getSelectedArch()).toBe('wasm32');
    expect(controller.wasAutoSwitchedFromWasm64()).toBe(true);
    expect(localStorage.getItem('lean:runtime-arch')).toBe('wasm32');

    await controller.restoreSavedExtensions();
    expect(loadPacks).toHaveBeenCalledWith(['std'], expect.any(Function), 'wasm32', undefined);
    expect(controller.getActiveExtensions()).toEqual(['std']);
  });

  it('首次未启动会话恢复扩展时不误显正在重启文案，排队下载可被 drainExtensionSelections 完整等待', async () => {
    localStorage.setItem('lean:default-extensions', JSON.stringify(['std']));
    const host = buildHost();
    const statuses: string[] = [];
    let releaseLoad!: () => void;
    const loadPacks = vi.fn(
      () =>
        new Promise<Record<string, ArrayBuffer>>((resolve) => {
          releaseLoad = () => resolve({ 'lean-std.index.json': new ArrayBuffer(4) });
        }),
    );

    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: (text) => statuses.push(text),
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      loadPacks,
    });

    const restoring = controller.restoreSavedExtensions();
    expect(statuses).toContain(t.statusLibraryLoading('Std'));
    expect(statuses).not.toContain(t.statusLoading);
    expect(statuses).not.toContain(t.libraryRestarting);

    releaseLoad();
    await restoring;

    // 手动触发按钮下载，确认 drainExtensionSelections 会真正等到在途 Promise 结束。
    let resolvedManual = false;
    loadPacks.mockImplementationOnce(
      () =>
        new Promise((resolve) =>
          setTimeout(() => {
            resolvedManual = true;
            resolve({ 'lean-batteries.index.json': new ArrayBuffer(4) });
          }, 10),
        ),
    );
    host.querySelector<HTMLButtonElement>('[data-library="batteries"]')!.click();
    await controller.drainExtensionSelections();
    expect(resolvedManual).toBe(true);
    expect(controller.getActiveExtensions()).toContain('batteries');
  });

  it('切换运行时架构触发 onArchChanged 与重启，并支持 quick-fix 回切加载扩展', async () => {
    const host = buildHost();
    const onArchChanged = vi.fn();
    const restartSession = vi.fn(async () => {});
    const loadPacks = vi.fn().mockResolvedValue({ 'lean-std.index.json': new ArrayBuffer(8) });
    const logs: string[] = [];

    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: (m) => logs.push(m),
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => true,
      restartSession,
      onArchChanged,
      hasExtensionOnArch: (arch) => arch === 'wasm32',
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });

    host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm64"]')!.click();
    expect(controller.getSelectedArch()).toBe('wasm64');
    expect(onArchChanged).toHaveBeenCalledWith('wasm64');
    expect(restartSession).toHaveBeenCalledTimes(1);

    controller.enableFromQuickFix('std');
    await Promise.resolve();
    await controller.drainExtensionSelections();
    expect(controller.getSelectedArch()).toBe('wasm32');
    expect(onArchChanged).toHaveBeenLastCalledWith('wasm32');
    expect(controller.getActiveExtensions()).toEqual(['std']);
  });

  it('勾选默认库同步依赖并支持释放全部及加载失败回滚', async () => {
    const host = buildHost();
    let failLoad = false;
    const loadPacks = vi.fn(async (ids) => {
      if (failLoad) throw new Error('download error');
      return { [`${ids[0]}.pack`]: new ArrayBuffer(4) };
    });
    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      loadPacks,
      probeMemory64: () => false,
      isWasm64Published: () => false,
    });

    // 默认选中 batteries 会联动选中 std。
    const batDefault = host.querySelector<HTMLInputElement>('[data-library-default="batteries"]')!;
    const stdDefault = host.querySelector<HTMLInputElement>('[data-library-default="std"]')!;
    batDefault.checked = true;
    batDefault.dispatchEvent(new Event('change'));
    expect(stdDefault.checked).toBe(true);

    // 点击加载 std 后再点释放全部。
    host.querySelector<HTMLButtonElement>('[data-library="std"]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(controller.getActiveExtensions()).toEqual(['std']);

    host.querySelector<HTMLButtonElement>('[data-role="release-all-libraries"]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(controller.getActiveExtensions()).toEqual([]);

    // 加载失败应保持先前状态。
    failLoad = true;
    host.querySelector<HTMLButtonElement>('[data-library="std"]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(controller.getActiveExtensions()).toEqual([]);

    // 单个小释放按钮语义：仅释放被点击的库；被 Batteries 依赖时 Std 按钮锁定且不悄悄连带释放全部。
    failLoad = false;
    const batBtn = host.querySelector<HTMLButtonElement>('[data-library="batteries"]')!;
    const stdBtn = host.querySelector<HTMLButtonElement>('[data-library="std"]')!;
    batBtn.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(controller.getActiveExtensions().sort()).toEqual(['batteries', 'std']);
    expect(stdBtn.disabled).toBe(true);
    expect(stdBtn.title).toContain('Batteries');
    // 即使通过 JS 强制派发点击，也不能误释放 Batteries 或 Std。
    stdBtn.dispatchEvent(new MouseEvent('click'));
    await new Promise((r) => setTimeout(r, 0));
    expect(controller.getActiveExtensions().sort()).toEqual(['batteries', 'std']);

    // 先点 Batteries 的小释放按钮：只释放 Batteries，Std 继续保持加载并自动解锁。
    batBtn.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(controller.getActiveExtensions()).toEqual(['std']);
    expect(stdBtn.disabled).toBe(false);
    expect(stdBtn.title).toBe('');

    // 再点 Std 的小释放按钮：释放 Std。
    stdBtn.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(controller.getActiveExtensions()).toEqual([]);
  });

  it('wasm64 已发布对应扩展时保留 wasm64 架构并在 quick-fix 中不误回退 wasm32', async () => {
    localStorage.setItem('lean:runtime-arch', 'wasm64');
    const host = buildHost();
    const onArchChanged = vi.fn();
    const loadPacks = vi.fn().mockResolvedValue({});
    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: ['std'],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      onArchChanged,
      hasExtensionOnArch: () => true,
      resolveIds: (ids) => [...ids],
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });

    expect(controller.getSelectedArch()).toBe('wasm64');
    expect(controller.wasAutoSwitchedFromWasm64()).toBe(false);

    controller.enableFromQuickFix('std');
    await Promise.resolve();
    await controller.drainExtensionSelections();
    expect(controller.getSelectedArch()).toBe('wasm64');
    expect(onArchChanged).not.toHaveBeenCalled();
    expect(loadPacks).toHaveBeenCalledWith(['std'], expect.any(Function), 'wasm64', {
      retainInMemory: false,
    });
    expect(controller.getActiveExtensions()).toEqual(['std']);
    expect(controller.getExtensionPacks()).toEqual({});
  });

  it('修复跨架构默认勾选串台、按钮进度隔离、切换重载与 clearPackCache 释放', async () => {
    const host = document.createElement('div');
    host.innerHTML = `
      <span data-role="runtime-arch-label"></span>
      <span data-role="runtime-arch-note"></span>
      <button data-runtime-arch="wasm32"></button>
      <button data-runtime-arch="wasm64"></button>
      <div data-extension-row>
        <input type="checkbox" data-library-default="std" data-extension-arch="wasm32" />
        <button data-library="std" data-extension-arch="wasm32"></button>
      </div>
      <div data-extension-row>
        <input type="checkbox" data-library-default="std" data-extension-arch="wasm64" />
        <button data-library="std" data-extension-arch="wasm64"></button>
      </div>
      <button data-role="release-all-libraries"></button>
    `;
    let active = true;
    const restartSession = vi.fn(async () => {});
    const loadPacks = vi.fn(
      async (
        ids: Iterable<string>,
        onProgress?: (r: number, l: string) => void,
        arch = 'wasm32',
      ) => {
        onProgress?.(0.5, 'Std');
        return arch === 'wasm32'
          ? { [`${[...ids][0]}-32.pack`]: new ArrayBuffer(4) }
          : { [`${[...ids][0]}-64.pack`]: new ArrayBuffer(4) };
      },
    );

    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => active,
      restartSession,
      hasExtensionOnArch: (_arch, id) => id === 'std',
      resolveIds: (ids) => [...ids],
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });

    const chk32 = host.querySelector<HTMLInputElement>(
      '[data-library-default="std"][data-extension-arch="wasm32"]',
    )!;
    const chk64 = host.querySelector<HTMLInputElement>(
      '[data-library-default="std"][data-extension-arch="wasm64"]',
    )!;
    const btn32 = host.querySelector<HTMLButtonElement>(
      '[data-library="std"][data-extension-arch="wasm32"]',
    )!;
    const btn64 = host.querySelector<HTMLButtonElement>(
      '[data-library="std"][data-extension-arch="wasm64"]',
    )!;

    // 1. wasm32 勾选默认 Std，切到 wasm64 时不得自动勾上 wasm64 的 Std。
    chk32.checked = true;
    chk32.dispatchEvent(new Event('change'));
    host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm64"]')!.click();
    expect(chk64.checked).toBe(false);

    // 2. 在 wasm64 点击加载 Std，进度回调只更新 wasm64 按钮且真正调用 loadPacks(..., 'wasm64')。
    btn64.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(loadPacks).toHaveBeenCalledWith(['std'], expect.any(Function), 'wasm64', {
      retainInMemory: false,
    });
    expect(btn32.textContent).toBe(t.libraryLoad);
    expect(btn64.dataset.state).toBe('loaded');

    // 3. 带已加载的 std 从 wasm64 切回 wasm32：自动按新架构重下 32 位 pack 并重启会话。
    host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm32"]')!.click();
    await new Promise((r) => setTimeout(r, 0));
    expect(controller.getActiveExtensions()).toEqual(['std']);
    expect(Object.keys(controller.getExtensionPacks())).toEqual(['std-32.pack']);
    expect(restartSession).toHaveBeenCalledTimes(3);

    // 4. clearPackCache / dispose 立刻清空主线程缓存引用，后续按需可恢复。
    active = false;
    controller.clearPackCache();
    expect(controller.getExtensionPacks()).toEqual({});
    await controller.restoreSavedExtensions();
    controller.dispose();
    expect(controller.getExtensionPacks()).toEqual({});
  });

  it('在 wasm32 下点击库菜单 Mathlib 按需入口或 Quick-Fix 会自动切到 wasm64 并启用 Mathlib', async () => {
    const host = document.createElement('div');
    host.innerHTML = `
      <span data-role="runtime-arch-label"></span>
      <span data-role="runtime-arch-note"></span>
      <button data-runtime-arch="wasm32"></button>
      <button data-runtime-arch="wasm64"></button>
      <div data-extension-row>
        <input type="checkbox" data-library-default="std" data-extension-arch="wasm32" />
        <button data-library="std" data-extension-arch="wasm32"></button>
      </div>
      <div data-extension-row>
        <input type="checkbox" data-library-default="std" data-extension-arch="wasm64" />
        <button data-library="std" data-extension-arch="wasm64"></button>
      </div>
      <div data-extension-row>
        <input type="checkbox" data-library-default="mathlib" data-extension-arch="wasm64" />
        <button data-library="mathlib" data-extension-arch="wasm64"></button>
      </div>
      <div data-role="mathlib-ondemand-row" hidden>
        <button data-role="mathlib-ondemand-enable"></button>
      </div>
      <button data-role="release-all-libraries"></button>
    `;
    const loadPacks = vi.fn().mockResolvedValue({});
    const onArchChanged = vi.fn();
    const onExtensionsChanged = vi.fn();
    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      onArchChanged,
      onExtensionsChanged,
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });

    const row = host.querySelector<HTMLElement>('[data-role="mathlib-ondemand-row"]')!;
    const btn = host.querySelector<HTMLButtonElement>('[data-role="mathlib-ondemand-enable"]')!;
    expect(row.hidden).toBe(false);
    expect(btn.disabled).toBe(false);

    btn.click();
    await controller.drainExtensionSelections();
    expect(controller.getSelectedArch()).toBe('wasm64');
    expect(onArchChanged).toHaveBeenCalledWith('wasm64');
    expect(controller.getActiveExtensions()).toEqual(
      expect.arrayContaining(['std', 'mathlib-full']),
    );
    expect(onExtensionsChanged).toHaveBeenCalled();
    expect(row.hidden).toBe(true);

    await controller.releaseAllExtensions();
    expect(controller.getActiveExtensions()).toEqual([]);

    // 切回 wasm32 后用 Quick-Fix 也能一键切回 wasm64 并启用 Mathlib
    host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm32"]')!.click();
    expect(controller.getSelectedArch()).toBe('wasm32');
    controller.enableFromQuickFix('mathlib');
    await controller.drainExtensionSelections();
    expect(controller.getSelectedArch()).toBe('wasm64');
    expect(controller.getActiveExtensions()).toEqual(
      expect.arrayContaining(['std', 'mathlib-full']),
    );
    controller.dispose();
  });

  it('restoreSavedExtensions 下载多个扩展库时传入 onProgress 并实时更新顶部状态胶囊序号与百分比', async () => {
    const host = buildHost();
    const statuses: Array<{ text: string; kind: string }> = [];
    const buttonTextsDuringLoad: string[] = [];
    const loadPacks = vi.fn(
      async (ids: Iterable<string>, onProgress?: (ratio: number, label: string) => void) => {
        const id = [...ids][0]!;
        const button = host.querySelector<HTMLButtonElement>(`[data-library="${id}"]`)!;
        if (id === 'std') {
          onProgress?.(0.46, 'Std');
          buttonTextsDuringLoad.push(button.textContent ?? '');
          onProgress?.(1, '');
        } else if (id === 'batteries') {
          onProgress?.(0.75, 'Batteries');
          buttonTextsDuringLoad.push(button.textContent ?? '');
          onProgress?.(1, '');
        }
        return { [`${id}.pack`]: new ArrayBuffer(4) };
      },
    );

    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: ['std', 'batteries'],
      log: () => {},
      setStatus: (text, kind) => statuses.push({ text, kind }),
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      loadPacks,
    });

    await controller.restoreSavedExtensions();

    expect(loadPacks).toHaveBeenCalledTimes(2);
    expect(loadPacks).toHaveBeenNthCalledWith(
      1,
      ['std'],
      expect.any(Function),
      'wasm32',
      undefined,
    );
    expect(loadPacks).toHaveBeenNthCalledWith(
      2,
      ['batteries'],
      expect.any(Function),
      'wasm32',
      undefined,
    );
    expect(statuses).toContainEqual({
      text: t.statusLibraryProgress('Std', '46%', 1, 2),
      kind: 'loading',
    });
    expect(statuses).toContainEqual({
      text: t.statusLibraryProgress('Std', '100%', 1, 2),
      kind: 'loading',
    });
    expect(statuses).toContainEqual({
      text: t.statusLibraryProgress('Batteries', '75%', 2, 2),
      kind: 'loading',
    });
    expect(statuses).toContainEqual({
      text: t.statusLibraryProgress('Batteries', '100%', 2, 2),
      kind: 'loading',
    });
    expect(buttonTextsDuringLoad).toEqual([t.libraryLoading('46%'), t.libraryLoading('75%')]);
    expect(controller.getActiveExtensions()).toEqual(['std', 'batteries']);
    controller.dispose();
  });

  it('手动开启扩展库下载时，顶部状态胶囊和下拉菜单按钮均实时反映百分比', async () => {
    const host = buildHost();
    const statuses: Array<{ text: string; kind: string }> = [];
    let emitProgress: ((ratio: number, label: string) => void) | undefined;
    let finishDownload!: () => void;
    const loadPacks = vi.fn(
      (_ids: Iterable<string>, onProgress?: (ratio: number, label: string) => void) => {
        emitProgress = onProgress;
        return new Promise<Record<string, ArrayBuffer>>((resolve) => {
          finishDownload = () => resolve({ 'std.pack': new ArrayBuffer(4) });
        });
      },
    );

    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: (text, kind) => statuses.push({ text, kind }),
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      loadPacks,
    });

    const stdBtn = host.querySelector<HTMLButtonElement>('[data-library="std"]')!;
    stdBtn.click();
    await Promise.resolve();

    expect(emitProgress).toBeTypeOf('function');
    expect(stdBtn.textContent).toBe(t.libraryLoading('0%'));
    expect(statuses.at(-1)).toEqual({
      text: t.statusLibraryProgress('Std', '0%', 1, 1),
      kind: 'loading',
    });

    emitProgress?.(0.46, 'Std');
    expect(stdBtn.textContent).toBe(t.libraryLoading('46%'));
    expect(statuses.at(-1)).toEqual({
      text: t.statusLibraryProgress('Std', '46%', 1, 1),
      kind: 'loading',
    });

    emitProgress?.(0.92, 'Std');
    expect(stdBtn.textContent).toBe(t.libraryLoading('92%'));
    expect(statuses.at(-1)).toEqual({
      text: t.statusLibraryProgress('Std', '92%', 1, 1),
      kind: 'loading',
    });

    finishDownload();
    await controller.drainExtensionSelections();
    expect(stdBtn.textContent).toBe(t.libraryRelease);
    expect(statuses.at(-1)).toEqual({ text: t.statusIdle, kind: 'idle' });
    controller.dispose();
  });

  it('提供 setExtensionProgress 时走独立扩展进度槽位，结束时清零且不覆盖已启动的会话状态', async () => {
    const host = buildHost();
    const statuses: Array<{ text: string; kind: string }> = [];
    const extProgress: Array<string | null> = [];
    let sessionActive = false;
    let finishDownload!: () => void;
    const loadPacks = vi.fn(
      (_ids: Iterable<string>, onProgress?: (ratio: number, label: string) => void) => {
        onProgress?.(0.5, 'Std');
        return new Promise<Record<string, ArrayBuffer>>((resolve) => {
          finishDownload = () => resolve({ 'std.pack': new ArrayBuffer(4) });
        });
      },
    );

    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: (text, kind) => statuses.push({ text, kind }),
      setExtensionProgress: (text) => extProgress.push(text),
      closeMenus: () => {},
      isSessionActive: () => sessionActive,
      restartSession: async () => {},
      loadPacks,
    });

    host.querySelector<HTMLButtonElement>('[data-library="std"]')!.click();
    await Promise.resolve();

    expect(extProgress).toContain(t.statusLibraryProgress('Std', '0%', 1, 1));
    expect(extProgress).toContain(t.statusLibraryProgress('Std', '50%', 1, 1));
    expect(statuses).toEqual([]);

    // 下载期间用户启动了 Lean：扩展下载结束时清零进度槽，但不应再用 statusIdle 覆盖进行中的会话。
    sessionActive = true;
    finishDownload();
    await controller.drainExtensionSelections();
    expect(extProgress.at(-1)).toBeNull();
    expect(statuses).toEqual([]);
    controller.dispose();
  });
});
