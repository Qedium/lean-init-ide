import { beforeEach, describe, expect, it, vi } from 'vitest';
import { zh } from '../../i18n/zh';
import { attachOpfsNamespaceLease } from '../../runtime/opfs-pack-store';
import {
  readRuntimeSession,
  setDefaultExtensions,
  setRuntimeArch,
  writeRuntimeSession,
} from '../../site/settings';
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
const buildArchHost = () => {
  const host = document.createElement('div');
  host.innerHTML = `
        <span data-role="runtime-arch-label"></span>
        <span data-role="runtime-arch-note"></span>
        <button data-runtime-arch="wasm32"></button>
        <button data-runtime-arch="wasm64"></button>
        <button data-library="std" data-extension-arch="wasm32"></button>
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

  it('隔离跨架构默认勾选与按钮进度，并支持切换重载与 clearPackCache 释放', async () => {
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
      text: t.statusLibraryProgress(t.libraryWithDeps('Batteries', 'Std'), '75%', 2, 2),
      kind: 'loading',
    });
    expect(statuses).toContainEqual({
      text: t.statusLibraryProgress(t.libraryWithDeps('Batteries', 'Std'), '100%', 2, 2),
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

  it('缺少所有可选节点时 restore/release/clear/dispose 安全收敛', async () => {
    const empty = createExtensionController({
      host: document.createElement('div'),
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      probeMemory64: () => false,
      isWasm64Published: () => false,
    });
    await empty.restoreSavedExtensions();
    await empty.releaseAllExtensions();
    expect(empty.getActiveExtensions()).toEqual([]);
    empty.clearPackCache();
    empty.dispose();
  });

  it('非法默认扩展偏好按架构过滤并忽略隐藏架构的勾选变更', async () => {
    localStorage.setItem(
      'lean:default-extensions',
      JSON.stringify([
        'wasm32:std',
        'wasm64:std',
        'wasm64:mathlib-full',
        'wasm32:not-a-real-ext',
        'std',
      ]),
    );
    const host = document.createElement('div');
    host.innerHTML = `
      <span data-role="runtime-arch-label"></span>
      <span data-role="runtime-arch-note"></span>
      <button data-runtime-arch="wasm32"></button>
      <button data-runtime-arch="wasm64"></button>
      <input type="checkbox" data-library-default="std" data-extension-arch="wasm32" />
      <input type="checkbox" data-library-default="std" data-extension-arch="wasm64" />
      <input type="checkbox" data-library-default="mathlib-full" data-extension-arch="wasm64" />
      <button data-library="std" data-extension-arch="wasm32"></button>
      <button data-library="std" data-extension-arch="wasm64"></button>
    `;
    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: (arch, id) =>
        id === 'std' ? arch === 'wasm32' : id === 'mathlib-full' ? arch === 'wasm64' : false,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });

    const std32 = host.querySelector<HTMLInputElement>(
      '[data-library-default="std"][data-extension-arch="wasm32"]',
    )!;
    const std64 = host.querySelector<HTMLInputElement>(
      '[data-library-default="std"][data-extension-arch="wasm64"]',
    )!;
    const math64 = host.querySelector<HTMLInputElement>(
      '[data-library-default="mathlib-full"][data-extension-arch="wasm64"]',
    )!;
    expect(std32.checked).toBe(true);
    expect(std64.checked).toBe(false);
    expect(math64.checked).toBe(false);
    expect(std64.hidden).toBe(true);

    // 隐藏/非当前架构复选框的 change 直接忽略
    std64.checked = true;
    std64.dispatchEvent(new Event('change'));
    expect(JSON.parse(localStorage.getItem('lean:default-extensions') ?? '[]')).toContain(
      'wasm32:std',
    );

    // 切到 wasm64 后仅 wasm64 可用默认偏好被勾选
    host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm64"]')!.click();
    expect(math64.checked).toBe(true);
    host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm32"]')!.click();

    // 跨架构库按钮点击被忽略
    const std64Btn = host.querySelector<HTMLButtonElement>(
      '[data-library="std"][data-extension-arch="wasm64"]',
    )!;
    expect(() => std64Btn.click()).not.toThrow();
    controller.dispose();
  });

  it('取消 std 默认勾选会联动取消依赖它的 batteries', async () => {
    // 取消 std 默认勾选会联动取消依赖它的 batteries
    localStorage.setItem(
      'lean:default-extensions',
      JSON.stringify(['wasm32:std', 'wasm32:batteries']),
    );
    const depHost = buildHost();
    const dep = createExtensionController({
      host: depHost,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: () => true,
      probeMemory64: () => false,
      isWasm64Published: () => false,
    });
    const stdChk = depHost.querySelector<HTMLInputElement>('[data-library-default="std"]')!;
    const batChk = depHost.querySelector<HTMLInputElement>('[data-library-default="batteries"]')!;
    expect(batChk.checked).toBe(true);
    stdChk.checked = false;
    stdChk.dispatchEvent(new Event('change'));
    expect(batChk.checked).toBe(false);
    expect(JSON.parse(localStorage.getItem('lean:default-extensions') ?? '[]')).not.toContain(
      'wasm32:batteries',
    );
    dep.dispose();
  });

  it('wasm64 不可用原因分档阻断切换，同架构点击直接返回', async () => {
    const unsupportedHost = buildArchHost();
    const logs: string[] = [];
    const closeMenus = vi.fn();
    const unsupported = createExtensionController({
      host: unsupportedHost,
      t,
      requiredExtensions: [],
      log: (m) => logs.push(m),
      setStatus: () => {},
      closeMenus,
      isSessionActive: () => false,
      restartSession: async () => {},
      probeMemory64: () => false,
      isWasm64Published: () => false,
    });
    const wasm64Btn = unsupportedHost.querySelector<HTMLButtonElement>(
      '[data-runtime-arch="wasm64"]',
    )!;
    expect(wasm64Btn.disabled).toBe(true);
    expect(unsupportedHost.querySelector('[data-role="runtime-arch-note"]')!.textContent).toBe(
      t.runtimeWasm64Unsupported,
    );
    wasm64Btn.disabled = false;
    wasm64Btn.click();
    expect(logs.at(-1)).toBe(t.runtimeWasm64Unsupported);
    // 同架构点击直接返回
    const logsBefore = logs.length;
    unsupportedHost.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm32"]')!.click();
    expect(logs.length).toBe(logsBefore);
    unsupported.dispose();

    const notPublishedHost = buildArchHost();
    const notPublished = createExtensionController({
      host: notPublishedHost,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      probeMemory64: () => true,
      isWasm64Published: () => false,
    });
    expect(notPublishedHost.querySelector('[data-role="runtime-arch-note"]')!.textContent).toBe(
      t.runtimeWasm64NotPublished,
    );
    notPublished.dispose();

    const noLibsHost = buildArchHost();
    const noLibsLogs: string[] = [];
    const noLibs = createExtensionController({
      host: noLibsHost,
      t,
      requiredExtensions: ['std'],
      log: (m) => noLibsLogs.push(m),
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: (arch) => arch === 'wasm32',
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });
    expect(noLibsHost.querySelector('[data-role="runtime-arch-note"]')!.textContent).toBe(
      t.runtimeWasm64NoLibraries,
    );
    const noLibsBtn = noLibsHost.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm64"]')!;
    noLibsBtn.disabled = false;
    noLibsBtn.click();
    expect(noLibsLogs.at(-1)).toBe(t.runtimeWasm64NoLibraries);
    noLibs.dispose();
  });

  it('无保留扩展切换架构时按会话活跃态决定是否重启', async () => {
    // 无保留扩展且会话活跃 -> 切换直接重启；会话不活跃 -> 不重启
    for (const active of [true, false]) {
      localStorage.setItem('lean:runtime-arch', 'wasm32');
      const host = buildArchHost();
      const restartSession = vi.fn(async () => {});
      const menu = vi.fn();
      const onArch = vi.fn();
      const controller = createExtensionController({
        host,
        t,
        requiredExtensions: [],
        log: () => {},
        setStatus: () => {},
        closeMenus: menu,
        isSessionActive: () => active,
        restartSession,
        onArchChanged: onArch,
        hasExtensionOnArch: () => true,
        probeMemory64: () => true,
        isWasm64Published: () => true,
      });
      host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm64"]')!.click();
      expect(controller.getSelectedArch()).toBe('wasm64');
      expect(menu).toHaveBeenCalled();
      expect(onArch).toHaveBeenCalledWith('wasm64');
      expect(restartSession).toHaveBeenCalledTimes(active ? 1 : 0);
      controller.dispose();
    }
  });

  it('有保留扩展切换架构后自动重下新架构包', async () => {
    localStorage.setItem('lean:runtime-arch', 'wasm32');
    const retainedHost = buildArchHost();
    const loadPacks = vi.fn(async () => ({ 'std.pack': new ArrayBuffer(4) }));
    const retained = createExtensionController({
      host: retainedHost,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: () => true,
      resolveIds: (ids) => [...ids],
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });
    retainedHost.querySelector<HTMLButtonElement>('[data-library="std"]')!.click();
    await retained.drainExtensionSelections();
    expect(retained.getActiveExtensions()).toEqual(['std']);
    retainedHost.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm64"]')!.click();
    await retained.drainExtensionSelections();
    expect(retained.getSelectedArch()).toBe('wasm64');
    expect(loadPacks).toHaveBeenLastCalledWith(['std'], expect.any(Function), 'wasm64', {
      retainInMemory: false,
    });
    retained.dispose();
  });

  it('restoreSavedExtensions 去重、非法进度与失败回滚', async () => {
    const host = document.createElement('div');
    host.innerHTML = `
      <span data-role="runtime-arch-label"></span>
      <span data-role="runtime-arch-note"></span>
      <button data-runtime-arch="wasm32"></button>
      <button data-runtime-arch="wasm64"></button>
      <button data-library="std" data-extension-arch="wasm32"></button>
      <button data-library="std" data-extension-arch="wasm64"></button>
      <div data-role="mathlib-ondemand-row" hidden>
        <button data-role="mathlib-ondemand-enable"></button>
      </div>
    `;
    const logs: string[] = [];
    const statuses: Array<{ text: string; kind: string }> = [];
    const extProgress: Array<string | null> = [];
    const loadPacks = vi.fn(
      async (_ids: Iterable<string>, onProgress?: (ratio: number, label: string) => void) => {
        onProgress?.(Number.NaN, '');
        onProgress?.(2, 'Std');
        return { 'std.pack': new ArrayBuffer(4) };
      },
    );
    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: ['std'],
      log: (m) => logs.push(m),
      setStatus: (text, kind) => statuses.push({ text, kind }),
      setExtensionProgress: (text) => extProgress.push(text),
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: () => true,
      resolveIds: (ids) => [...ids],
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });

    const first = controller.restoreSavedExtensions();
    const second = controller.restoreSavedExtensions();
    expect(second).toBe(first);
    await first;
    expect(controller.getActiveExtensions()).toEqual(['std']);
    expect(extProgress).toContain(t.statusLibraryProgress('Std', '0%', 1, 1));
    expect(extProgress.at(-1)).toBeNull();
    expect(statuses.some((s) => s.kind === 'ready')).toBe(false);

    // 缓存已命中：释放式点击解析为空列表时 loadMissingPacks 返回 false
    host
      .querySelector<HTMLButtonElement>('[data-library="std"][data-extension-arch="wasm32"]')!
      .click();
    await controller.drainExtensionSelections();
    expect(controller.getActiveExtensions()).toEqual([]);

    // 失败回滚：Error 与字符串消息分别记录
    loadPacks.mockRejectedValueOnce(new Error('pack exploded'));
    host
      .querySelector<HTMLButtonElement>('[data-library="std"][data-extension-arch="wasm32"]')!
      .click();
    await controller.drainExtensionSelections();
    expect(logs.some((m) => m.includes('pack exploded'))).toBe(true);
    expect(controller.getActiveExtensions()).toEqual([]);

    const stringFailHost = document.createElement('div');
    const stringLogs: string[] = [];
    const stringFail = createExtensionController({
      host: stringFailHost,
      t,
      requiredExtensions: ['std'],
      log: (m) => stringLogs.push(m),
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      resolveIds: (ids) => [...ids],
      loadPacks: vi.fn(async () => {
        throw 'plain reject';
      }),
    });
    await stringFail.restoreSavedExtensions();
    expect(stringLogs.some((m) => m.includes('plain reject'))).toBe(true);
    expect(stringFail.getActiveExtensions()).toEqual([]);
    stringFail.dispose();
    controller.dispose();
  });

  it('Mathlib 按需入口按内存与可用目标阻断', async () => {
    // Mathlib 按钮在内存不支持 / 无可用目标时记录并中止
    const blockedHost = document.createElement('div');
    blockedHost.innerHTML = `
      <button data-runtime-arch="wasm32"></button>
      <button data-runtime-arch="wasm64"></button>
      <div data-role="mathlib-ondemand-row"><button data-role="mathlib-ondemand-enable"></button></div>
    `;
    const blockedLogs: string[] = [];
    const blocked = createExtensionController({
      host: blockedHost,
      t,
      requiredExtensions: [],
      log: (m) => blockedLogs.push(m),
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      probeMemory64: () => false,
      isWasm64Published: () => false,
    });
    const blockedMathBtn = blockedHost.querySelector<HTMLButtonElement>(
      '[data-role="mathlib-ondemand-enable"]',
    )!;
    blockedMathBtn.disabled = false;
    blockedMathBtn.click();
    expect(blockedLogs.at(-1)).toBe(t.runtimeWasm64Unsupported);

    const noTargetHost = document.createElement('div');
    noTargetHost.innerHTML = `
      <button data-runtime-arch="wasm32"></button>
      <button data-runtime-arch="wasm64"></button>
      <div data-role="mathlib-ondemand-row"><button data-role="mathlib-ondemand-enable"></button></div>
    `;
    const noTargetLogs: string[] = [];
    const noTarget = createExtensionController({
      host: noTargetHost,
      t,
      requiredExtensions: [],
      log: (m) => noTargetLogs.push(m),
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: () => false,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });
    const noTargetBtn = noTargetHost.querySelector<HTMLButtonElement>(
      '[data-role="mathlib-ondemand-enable"]',
    )!;
    noTargetBtn.disabled = false;
    noTargetBtn.click();
    expect(noTargetLogs.at(-1)).toBe(t.mathlibQuickFixUnsupported);
    noTarget.enableFromQuickFix('mathlib');
    expect(noTargetLogs.at(-1)).toBe(t.mathlibQuickFixUnsupported);
    blocked.dispose();
    noTarget.dispose();
  });

  it('wasm64 下启用 Mathlib 不切换架构并传入 retainInMemory', async () => {
    // 已在 wasm64 下启用 Mathlib 不需要再切架构，并支持显式 requestedId
    localStorage.setItem('lean:runtime-arch', 'wasm64');
    const mathHost = document.createElement('div');
    const mathPacks = vi.fn(async () => ({}));
    const math = createExtensionController({
      host: mathHost,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: () => true,
      loadPacks: mathPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });
    expect(math.getSelectedArch()).toBe('wasm64');
    math.enableFromQuickFix('mathlib-full');
    await math.drainExtensionSelections();
    expect(math.getActiveExtensions()).toContain('mathlib-full');
    expect(mathPacks).toHaveBeenCalledWith(['mathlib-full'], expect.any(Function), 'wasm64', {
      retainInMemory: false,
    });
    math.dispose();
  });
  it('切换架构后旧架构在途加载被代际作废，新架构缓存与选择独立提交', async () => {
    localStorage.setItem('lean:runtime-arch', 'wasm64');
    const host = document.createElement('div');
    host.innerHTML = `
      <span data-role="runtime-arch-label"></span>
      <span data-role="runtime-arch-note"></span>
      <button data-runtime-arch="wasm32"></button>
      <button data-runtime-arch="wasm64"></button>
      <div data-extension-row>
        <button data-library="std" data-extension-arch="wasm32"></button>
      </div>
      <div data-extension-row>
        <button data-library="std" data-extension-arch="wasm64"></button>
      </div>
      <button data-role="release-all-libraries"></button>
    `;
    const deferred: Array<{
      arch: string;
      done: boolean;
      resolve: (packs: Record<string, ArrayBuffer>) => void;
    }> = [];
    const loadPacks = vi.fn(
      (_ids: Iterable<string>, _onProgress: unknown, arch = 'wasm32') =>
        new Promise<Record<string, ArrayBuffer>>((resolve) => {
          const entry = {
            arch,
            done: false,
            resolve: (packs: Record<string, ArrayBuffer>) => {
              entry.done = true;
              resolve(packs);
            },
          };
          deferred.push(entry);
        }),
    );
    const restartSession = vi.fn(async () => {});
    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession,
      hasExtensionOnArch: () => true,
      resolveIds: (ids) => [...ids],
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });
    const waitForPending = async (arch: string) => {
      for (let i = 0; i < 20; i += 1) {
        const pending = deferred.find((entry) => entry.arch === arch && !entry.done);
        if (pending) return pending;
        await Promise.resolve();
      }
      throw new Error(`no pending load for ${arch}`);
    };

    const btn32 = host.querySelector<HTMLButtonElement>(
      '[data-library="std"][data-extension-arch="wasm32"]',
    )!;
    const btn64 = host.querySelector<HTMLButtonElement>(
      '[data-library="std"][data-extension-arch="wasm64"]',
    )!;
    expect(controller.getSelectedArch()).toBe('wasm64');
    btn64.click();
    const pending64 = await waitForPending('wasm64');
    host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm32"]')!.click();
    expect(controller.getSelectedArch()).toBe('wasm32');
    btn32.click();

    pending64.resolve({});
    const pending32 = await waitForPending('wasm32');
    expect(controller.getActiveExtensions()).toEqual([]);
    expect(controller.getExtensionPacks()).toEqual({});

    pending32.resolve({ 'std-32.pack': new ArrayBuffer(4) });
    await controller.drainExtensionSelections();
    expect(controller.getActiveExtensions()).toEqual(['std']);
    expect(Object.keys(controller.getExtensionPacks())).toEqual(['std-32.pack']);
    expect(restartSession).not.toHaveBeenCalled();
    controller.dispose();
  });

  it('运行时架构 radiogroup 支持方向键循环切换焦点与选择，并跳过禁用项与忽略 IME', () => {
    const host = buildArchHost();
    document.body.append(host);
    const onArchChanged = vi.fn();
    const closeMenus = vi.fn();
    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus,
      isSessionActive: () => false,
      restartSession: async () => {},
      onArchChanged,
      hasExtensionOnArch: () => true,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });
    const btn32 = host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm32"]')!;
    const btn64 = host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm64"]')!;

    btn32.focus();
    btn32.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    );
    expect(controller.getSelectedArch()).toBe('wasm64');
    expect(document.activeElement).toBe(btn64);
    expect(btn64.getAttribute('aria-checked')).toBe('true');
    expect(btn32.getAttribute('aria-checked')).toBe('false');
    expect(onArchChanged).toHaveBeenLastCalledWith('wasm64');
    expect(closeMenus).toHaveBeenCalled();

    btn64.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }),
    );
    expect(controller.getSelectedArch()).toBe('wasm32');
    expect(document.activeElement).toBe(btn32);

    btn32.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
    );
    expect(controller.getSelectedArch()).toBe('wasm64');
    expect(document.activeElement).toBe(btn64);

    btn64.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    );
    expect(controller.getSelectedArch()).toBe('wasm32');
    expect(document.activeElement).toBe(btn32);

    btn32.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        keyCode: 229,
        bubbles: true,
        cancelable: true,
      }),
    );
    expect(controller.getSelectedArch()).toBe('wasm32');
    expect(document.activeElement).toBe(btn32);
    controller.dispose();
    host.remove();

    const blockedHost = buildArchHost();
    document.body.append(blockedHost);
    const blocked = createExtensionController({
      host: blockedHost,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      probeMemory64: () => false,
      isWasm64Published: () => false,
    });
    const only32 = blockedHost.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm32"]')!;
    const only64 = blockedHost.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm64"]')!;
    expect(only64.disabled).toBe(true);
    only32.focus();
    only32.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    );
    expect(blocked.getSelectedArch()).toBe('wasm32');
    expect(document.activeElement).toBe(only32);
    blocked.dispose();
    blockedHost.remove();
  });

  it('restoreSavedExtensions 在架构切换后丢弃旧架构加载结果', async () => {
    localStorage.setItem('lean:default-extensions', JSON.stringify(['std']));
    const host = document.createElement('div');
    host.innerHTML = `
      <span data-role="runtime-arch-label"></span>
      <span data-role="runtime-arch-note"></span>
      <button data-runtime-arch="wasm32"></button>
      <button data-runtime-arch="wasm64"></button>
      <div data-extension-row>
        <button data-library="std" data-extension-arch="wasm32"></button>
      </div>
    `;
    const deferred: Array<{
      arch: string;
      done: boolean;
      resolve: (packs: Record<string, ArrayBuffer>) => void;
    }> = [];
    const loadPacks = vi.fn(
      (_ids: Iterable<string>, _onProgress: unknown, arch = 'wasm32') =>
        new Promise<Record<string, ArrayBuffer>>((resolve) => {
          const entry = {
            arch,
            done: false,
            resolve: (packs: Record<string, ArrayBuffer>) => {
              entry.done = true;
              resolve(packs);
            },
          };
          deferred.push(entry);
        }),
    );
    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: () => true,
      resolveIds: (ids) => [...ids],
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });

    const restoring = controller.restoreSavedExtensions();
    let pending32: (typeof deferred)[number] | undefined;
    for (let i = 0; i < 20 && !pending32; i += 1) {
      pending32 = deferred.find((entry) => entry.arch === 'wasm32' && !entry.done);
      if (!pending32) await Promise.resolve();
    }
    expect(pending32).toBeDefined();
    host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm64"]')!.click();
    pending32!.resolve({ 'std-32.pack': new ArrayBuffer(4) });
    await restoring;

    expect(controller.getActiveExtensions()).toEqual([]);
    expect(controller.getExtensionPacks()).toEqual({});
    controller.dispose();
  });

  it('旧代际 loadPacks 晚到时立即释放其挂载的 OPFS 命名空间租约', async () => {
    localStorage.setItem('lean:runtime-arch', 'wasm64');
    const host = buildArchHost();
    let resolveLoad!: (packs: Record<string, ArrayBuffer>) => void;
    const loadPacks = vi.fn(
      () =>
        new Promise<Record<string, ArrayBuffer>>((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: ['std'],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: () => true,
      resolveIds: (ids) => [...ids],
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });

    const restoring = controller.restoreSavedExtensions();
    await Promise.resolve();
    host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm32"]')!.click();

    const release = vi.fn(async () => {});
    const packs: Record<string, ArrayBuffer> = {};
    attachOpfsNamespaceLease(packs, { release });
    resolveLoad(packs);
    await restoring;

    expect(release).toHaveBeenCalledTimes(1);
    controller.dispose();
  });

  it('wasm64 扩展包的 OPFS 租约转移到缓存占位对象并在 clearPackCache 与 dispose 时释放', async () => {
    localStorage.setItem('lean:runtime-arch', 'wasm64');
    const releases: Array<ReturnType<typeof vi.fn<() => Promise<void>>>> = [];
    const loadPacks = vi.fn(async () => {
      const release = vi.fn(async () => {});
      releases.push(release);
      const packs: Record<string, ArrayBuffer> = { 'std.pack': new ArrayBuffer(4) };
      attachOpfsNamespaceLease(packs, { release });
      return packs;
    });
    const controller = createExtensionController({
      host: buildArchHost(),
      t,
      requiredExtensions: ['std'],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: () => true,
      resolveIds: (ids) => [...ids],
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });

    await controller.restoreSavedExtensions();
    expect(controller.getExtensionPacks()).toEqual({});
    expect(releases).toHaveLength(1);
    expect(releases[0]).not.toHaveBeenCalled();

    controller.clearPackCache();
    await Promise.resolve();
    expect(releases[0]).toHaveBeenCalledTimes(1);

    await controller.restoreSavedExtensions();
    expect(releases).toHaveLength(2);
    expect(releases[1]).not.toHaveBeenCalled();

    controller.dispose();
    await Promise.resolve();
    expect(releases[1]).toHaveBeenCalledTimes(1);
  });

  it('enableFromQuickFix 从 wasm64 回切 wasm32 时丢弃仅 wasm64 可用的扩展并清空 pendingSelection', async () => {
    localStorage.setItem('lean:runtime-arch', 'wasm64');
    const host = document.createElement('div');
    host.innerHTML = `
      <span data-role="runtime-arch-label"></span>
      <span data-role="runtime-arch-note"></span>
      <button data-runtime-arch="wasm32"></button>
      <button data-runtime-arch="wasm64"></button>
      <button data-library="std" data-extension-arch="wasm64"></button>
      <button data-library="batteries" data-extension-arch="wasm64"></button>
    `;
    const loadPacks = vi.fn(async (ids: Iterable<string>) =>
      Object.fromEntries([...ids].map((id) => [`${id}.pack`, new ArrayBuffer(4)])),
    );
    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      hasExtensionOnArch: (arch, id) => {
        if (arch === 'wasm64') return id === 'std' || id === 'aesop';
        return id === 'std' || id === 'batteries';
      },
      resolveIds: (ids) => [...ids],
      loadPacks,
      probeMemory64: () => true,
      isWasm64Published: () => true,
    });

    // 先在 wasm64 下启用 std 与仅 wasm64 可用的 aesop
    controller.enableFromQuickFix('std');
    await controller.drainExtensionSelections();
    controller.enableFromQuickFix('aesop');
    await controller.drainExtensionSelections();
    expect(controller.getActiveExtensions()).toEqual(['std', 'aesop']);

    // 通过 quick-fix 请求仅 wasm32 可用的 batteries，应丢弃 aesop、保留 std 并启用 batteries
    controller.enableFromQuickFix('batteries');
    await controller.drainExtensionSelections();
    expect(controller.getSelectedArch()).toBe('wasm32');
    expect(controller.getActiveExtensions()).toEqual(['std', 'batteries']);
    expect(controller.getActiveExtensions()).not.toContain('aesop');
    controller.dispose();
  });

  it('restoreSavedExtensions 在会话未启动时发出 idle/error 状态，且不覆盖活跃会话', async () => {
    const okStatuses: Array<{ text: string; kind: string }> = [];
    const okController = createExtensionController({
      host: buildHost(),
      t,
      requiredExtensions: ['std'],
      log: () => {},
      setStatus: (text, kind) => okStatuses.push({ text, kind }),
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      resolveIds: (ids) => [...ids],
      loadPacks: vi.fn(async () => ({ 'std.pack': new ArrayBuffer(4) })),
    });
    await okController.restoreSavedExtensions();
    expect(okStatuses.at(-1)).toEqual({ text: t.statusIdle, kind: 'idle' });
    okController.dispose();

    const errStatuses: Array<{ text: string; kind: string }> = [];
    const errController = createExtensionController({
      host: buildHost(),
      t,
      requiredExtensions: ['std'],
      log: () => {},
      setStatus: (text, kind) => errStatuses.push({ text, kind }),
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      resolveIds: (ids) => [...ids],
      loadPacks: vi.fn(async () => {
        throw new Error('restore boom');
      }),
    });
    await errController.restoreSavedExtensions();
    expect(errStatuses.at(-1)).toEqual({ text: t.libraryError('restore boom'), kind: 'error' });
    errController.dispose();

    const activeStatuses: Array<{ text: string; kind: string }> = [];
    const activeController = createExtensionController({
      host: buildHost(),
      t,
      requiredExtensions: ['std'],
      log: () => {},
      setStatus: (text, kind) => activeStatuses.push({ text, kind }),
      closeMenus: () => {},
      isSessionActive: () => true,
      restartSession: async () => {},
      resolveIds: (ids) => [...ids],
      loadPacks: vi.fn(async () => ({ 'std.pack': new ArrayBuffer(4) })),
    });
    await activeController.restoreSavedExtensions();
    expect(activeStatuses.some((entry) => entry.kind === 'idle')).toBe(false);
    activeController.dispose();

    const activeErrStatuses: Array<{ text: string; kind: string }> = [];
    const activeErrController = createExtensionController({
      host: buildHost(),
      t,
      requiredExtensions: ['std'],
      log: () => {},
      setStatus: (text, kind) => activeErrStatuses.push({ text, kind }),
      closeMenus: () => {},
      isSessionActive: () => true,
      restartSession: async () => {},
      resolveIds: (ids) => [...ids],
      loadPacks: vi.fn(async () => {
        throw new Error('active restore boom');
      }),
    });
    await activeErrController.restoreSavedExtensions();
    expect(activeErrStatuses.some((entry) => entry.kind === 'error')).toBe(false);
    activeErrController.dispose();
  });

  it('isolateRuntime=true 时强制使用 wasm32、不继承编辑器 Mathlib/Std 会话且不覆盖 sessionStorage', async () => {
    setRuntimeArch('wasm64');
    setDefaultExtensions(['wasm32:std', 'wasm64:mathlib-full']);
    writeRuntimeSession({ active: true, extensions: ['std', 'mathlib-full'] });

    const loadPacks = vi.fn(async () => ({ 'std.pack': new ArrayBuffer(4) }));
    const isolatedInitOnly = createExtensionController({
      host: buildHost(),
      t,
      requiredExtensions: [],
      isolateRuntime: true,
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      probeMemory64: () => true,
      isWasm64Published: () => true,
      resolveIds: (ids) => [...ids],
      loadPacks,
    });

    expect(isolatedInitOnly.getSelectedArch()).toBe('wasm32');
    expect(isolatedInitOnly.shouldResumeRuntime()).toBe(false);
    await isolatedInitOnly.restoreSavedExtensions();
    expect(loadPacks).not.toHaveBeenCalled();
    expect(isolatedInitOnly.getActiveExtensions()).toEqual([]);

    // 隔离面板运行期间不得清空编辑器留在 sessionStorage 里的会话状态
    isolatedInitOnly.persistSession(true);
    expect(readRuntimeSession()).toEqual({ active: true, extensions: ['std', 'mathlib-full'] });
    isolatedInitOnly.dispose();

    // 显式声明 requiredExtensions 的课程页在隔离模式下仍会加载必需库
    const isolatedLesson = createExtensionController({
      host: buildHost(),
      t,
      requiredExtensions: ['std'],
      isolateRuntime: true,
      log: () => {},
      setStatus: () => {},
      closeMenus: () => {},
      isSessionActive: () => false,
      restartSession: async () => {},
      probeMemory64: () => true,
      isWasm64Published: () => true,
      resolveIds: (ids) => [...ids],
      loadPacks,
    });
    await isolatedLesson.restoreSavedExtensions();
    expect(loadPacks).toHaveBeenCalledTimes(1);
    expect(isolatedLesson.getActiveExtensions()).toEqual(['std']);
    isolatedLesson.dispose();
  });

  it('架构切换重下扩展失败时触发 onArchRestartCancelled 解除按钮锁定，陈旧代际失败不误触发', async () => {
    const host = buildHost();
    const onBeforeArchRestart = vi.fn();
    const onArchRestartCancelled = vi.fn();
    let rejectFirst: ((err: Error) => void) | undefined;
    let callCount = 0;
    const loadPacks = vi.fn(() => {
      callCount += 1;
      if (callCount === 1) {
        return Promise.resolve({ 'Std.olean': new Uint8Array([1]) });
      }
      if (callCount === 2) {
        return Promise.reject(new Error('network down'));
      }
      return new Promise<Record<string, Uint8Array>>((_, reject) => {
        rejectFirst = reject;
      });
    });

    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: vi.fn(),
      setStatus: vi.fn(),
      closeMenus: vi.fn(),
      isSessionActive: () => true,
      onBeforeArchRestart,
      onArchRestartCancelled,
      restartSession: vi.fn(async () => {}),
      probeMemory64: () => true,
      isWasm64Published: () => true,
      hasExtensionOnArch: () => true,
      loadPacks: loadPacks as never,
    });

    const stdBtn = host.querySelector<HTMLButtonElement>('[data-library="std"]')!;
    stdBtn.click();
    await controller.drainExtensionSelections();
    expect(onArchRestartCancelled).not.toHaveBeenCalled();

    const wasm64Btn = host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm64"]')!;
    wasm64Btn.click();
    await controller.drainExtensionSelections();
    expect(onBeforeArchRestart).toHaveBeenCalledTimes(1);
    expect(onArchRestartCancelled).toHaveBeenCalledTimes(1);

    const wasm32Btn = host.querySelector<HTMLButtonElement>('[data-runtime-arch="wasm32"]')!;
    wasm32Btn.click();
    wasm64Btn.click();
    rejectFirst?.(new Error('stale epoch failure'));
    await Promise.resolve();
    await Promise.resolve();
    expect(onArchRestartCancelled).toHaveBeenCalledTimes(1);

    controller.dispose();
  });

  it('syncExtensionsForCode 下载期间用户点击释放扩展，不会复活已释放的扩展', async () => {
    const host = buildHost();
    let resolveLoad: (packs: Record<string, Uint8Array>) => void = () => {};
    const loadPacks = vi.fn(
      () =>
        new Promise<Record<string, Uint8Array>>((resolve) => {
          resolveLoad = resolve;
        }),
    );

    const controller = createExtensionController({
      host,
      t,
      requiredExtensions: [],
      log: vi.fn(),
      setStatus: vi.fn(),
      closeMenus: vi.fn(),
      isSessionActive: () => true,
      restartSession: vi.fn(async () => {}),
      probeMemory64: () => true,
      isWasm64Published: () => true,
      hasExtensionOnArch: () => true,
      loadPacks: loadPacks as never,
    });

    // 先手动挂载 std，让「释放全部扩展」按钮处于可点击态
    let callCount = 0;
    loadPacks.mockImplementation(
      () =>
        new Promise<Record<string, Uint8Array>>((resolve) => {
          callCount += 1;
          if (callCount === 1) {
            resolve({ std: new Uint8Array([1]) });
            return;
          }
          resolveLoad = resolve;
        }),
    );
    const stdBtn = host.querySelector<HTMLButtonElement>('[data-library="std"]')!;
    stdBtn.click();
    await controller.drainExtensionSelections();
    expect(controller.getActiveExtensions()).toEqual(['std']);

    const syncP = controller.syncExtensionsForCode('import Batteries\n#check 1');
    await vi.waitFor(() => expect(loadPacks).toHaveBeenCalledTimes(2));

    // 下载尚未完成时用户点击「释放全部扩展」（仅走 enqueueExtensionSelection，不改 archEpoch）
    const releaseBtn = host.querySelector<HTMLButtonElement>('[data-role="release-all-libraries"]');
    expect(releaseBtn).not.toBeNull();
    expect(releaseBtn!.disabled).toBe(false);
    releaseBtn!.click();
    await controller.drainExtensionSelections();

    resolveLoad?.({ std: new Uint8Array([1]), batteries: new Uint8Array([2]) });
    expect(await syncP).toBe(false);
    expect(controller.getActiveExtensions()).toEqual([]);

    controller.dispose();
  });
});
