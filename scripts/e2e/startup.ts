/**
 * wasm32 启动、诊断、编辑器交互（分栏 / Goal / 缩写）、结算屏障、换源、进度持久化与崩溃恢复校验。
 */
import { readFileSync } from 'node:fs';
import type { Page } from 'playwright-core';
import { badLogPattern, origin, timeoutMs } from './browser.ts';

interface RuntimeConfig {
  cacheKey: string;
}

interface StartupSnapshot {
  state: string | undefined;
  status: string;
  log: string;
  runOk: {
    visible: boolean;
    text: string;
  };
  diagnostics: string[];
}

export interface StartupCheckResult {
  ok: true;
  snapshot: StartupSnapshot;
  initializeLine: string;
}

interface StartupFailureResult {
  ok: false;
  reason: string;
  snapshot: StartupSnapshot;
}

interface StartupGlobals {
  __editor?: {
    setValue: (value: string) => void;
    getValue: () => string;
    setPosition: (pos: { lineNumber: number; column: number }) => void;
    focus: () => void;
  };
  __renderDiagnostics?: (params: {
    uri: string;
    diagnostics: Array<{
      range: {
        start: { line: number; character: number };
        end: { line: number; character: number };
      };
      severity: number;
      message: string;
    }>;
  }) => void;
  __skipRunBarrier?: () => void;
  __showLoadFailure?: (message: string) => void;
  __hideLoadFailure?: () => void;
  __leanCrash?: (message: string) => void;
}

const WASM32_CACHE_KEY = (
  JSON.parse(
    readFileSync(new URL('../../config/lean4-runtime.json', import.meta.url), 'utf8'),
  ) as RuntimeConfig
).cacheKey;

export const runStartupAndLspChecks = async (
  page: Page,
  stamp: () => string,
): Promise<StartupCheckResult> => {
  // 设置面板保留自动启动与清理缓存，不再渲染已失效的下载源下拉框。
  await page.click('#settings-toggle');
  const settingsUi = await page.evaluate(() => ({
    hasAutoStart: Boolean(globalThis.document.querySelector('#auto-start')),
    hasClearCache: Boolean(globalThis.document.querySelector('#clear-cache')),
    hasAssetSource: Boolean(globalThis.document.querySelector('#asset-source')),
  }));
  if (!settingsUi.hasAutoStart || !settingsUi.hasClearCache || settingsUi.hasAssetSource) {
    throw new Error(`设置面板控件不符合预期: ${JSON.stringify(settingsUi)}`);
  }
  await page.click('#settings-toggle');
  console.log(`[${stamp()}] 设置面板控件正常`);

  await page.click('[data-role="start"]');
  console.log(`[${stamp()}] 启动 Lean（默认示例）`);

  const read = (): Promise<StartupSnapshot> =>
    page.evaluate(() => {
      const runOk = globalThis.document.querySelector<HTMLElement>('[data-role="run-ok"]');
      return {
        state:
          globalThis.document.querySelector<HTMLElement>('[data-role="status"]')?.dataset.state,
        status: globalThis.document.querySelector('[data-role="status"]')?.textContent ?? '',
        log: globalThis.document.querySelector('[data-role="log"]')?.textContent ?? '',
        runOk: {
          visible: Boolean(runOk) && !runOk?.hidden,
          text: (runOk?.textContent ?? '').replace(/\s+/g, ' ').trim(),
        },
        diagnostics: [...globalThis.document.querySelectorAll('[data-role="diagnostics"] li')].map(
          (node) => (node.textContent ?? '').trim(),
        ),
      };
    });

  const deadline = Date.now() + timeoutMs;
  let result: StartupCheckResult | StartupFailureResult | undefined;
  while (Date.now() < deadline) {
    await page.waitForTimeout(2000);
    const snapshot = await read();
    if (badLogPattern.test(snapshot.log)) {
      result = { ok: false, reason: '日志出现资产回退或运行时错误', snapshot };
      break;
    }
    const initializeLine = snapshot.log
      .split('\n')
      .find((line) => line.includes('initialize 完成'));
    const hasSorry = snapshot.diagnostics.some((item) => item.includes('sorry'));
    const hasCheck = snapshot.diagnostics.some((item) => item.includes('Classical.choice'));
    const passedWithWarning = snapshot.runOk.visible && snapshot.runOk.text.includes('1 个警告');
    if (snapshot.state === 'ready' && initializeLine && hasSorry && hasCheck && passedWithWarning) {
      result = { ok: true, snapshot, initializeLine };
      break;
    }
  }

  const final = await read();
  console.log(`[${stamp()}] 状态: ${final.status} (${final.state})`);
  console.log('诊断:', JSON.stringify(final.diagnostics));
  console.log('日志:\n' + final.log);

  if (!result?.ok) {
    throw new Error(result?.reason ?? '等待诊断超时');
  }
  if (!final.runOk.visible || !final.runOk.text.includes('1 个警告')) {
    throw new Error(`只有警告的默认示例应显示运行通过：${final.runOk.text}`);
  }
  console.log(`[${stamp()}] 默认示例运行通过: ${final.runOk.text}`);

  // 第一阶段补充：真实浏览器 SW 缓存清理契约断言——确认活跃 wasm32 缓存已写入，
  // 触发已激活 SW 执行过期缓存清理后，活跃缓存与非运行时缓存 lean-source 必须存活，伪造过期缓存被清理。
  const expectedActiveCache = `wasm-idle-assets-v1:wasm32:${WASM32_CACHE_KEY}`;
  const staleCacheName = 'wasm-idle-assets-v1:wasm32:stale0000';
  const swCacheCheck = await page.evaluate(
    async ({ staleName }) => {
      const beforeKeys = await globalThis.caches.keys();
      await globalThis.caches.open(staleName);
      await globalThis.caches.open('lean-source');

      const reg = await navigator.serviceWorker.ready;
      const worker = navigator.serviceWorker.controller ?? reg.active;
      if (!worker) throw new Error('active service worker missing for cache prune check');

      const reply = await new Promise<unknown>((resolve, reject) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => reject(new Error('SW cache prune timed out')), 10_000);
        channel.port1.onmessage = (event) => {
          clearTimeout(timer);
          resolve(event.data);
        };
        worker.postMessage({ type: 'lean-prune-caches' }, [channel.port2]);
      });

      const afterKeys = await globalThis.caches.keys();
      return { beforeKeys, afterKeys, reply };
    },
    { staleName: staleCacheName },
  );
  if (!swCacheCheck.beforeKeys.includes(expectedActiveCache)) {
    throw new Error(
      `wasm32 启动后缺少活跃缓存 ${expectedActiveCache}: ${JSON.stringify(swCacheCheck.beforeKeys)}`,
    );
  }
  if (!swCacheCheck.afterKeys.includes(expectedActiveCache)) {
    throw new Error(
      `SW 清理误删了活跃缓存 ${expectedActiveCache}: ${JSON.stringify(swCacheCheck.afterKeys)}`,
    );
  }
  if (!swCacheCheck.afterKeys.includes('lean-source')) {
    throw new Error(
      `SW 清理误删了非运行时缓存 lean-source: ${JSON.stringify(swCacheCheck.afterKeys)}`,
    );
  }
  if (swCacheCheck.afterKeys.includes(staleCacheName)) {
    throw new Error(
      `SW 清理未删除伪造过期缓存 ${staleCacheName}: ${JSON.stringify(swCacheCheck.afterKeys)}`,
    );
  }
  console.log(
    `[${stamp()}] SW 缓存清理契约通过（保留 ${expectedActiveCache} 与 lean-source，已删 ${staleCacheName}）`,
  );

  // 第二阶段：换成无错误代码，确认界面上出现「运行通过」提示框，而不是只在日志里。
  let successText = '';
  await page.evaluate(() => {
    const editor = (globalThis as unknown as StartupGlobals).__editor;
    if (!editor) throw new Error('debug editor handle missing');
    editor.setValue('example : 2 + 2 = 4 := rfl');
  });
  const successDeadline = Date.now() + Math.min(timeoutMs, 60_000);
  while (Date.now() < successDeadline) {
    await page.waitForTimeout(500);
    const snapshot = await read();
    if (snapshot.runOk.visible && snapshot.runOk.text.includes('运行通过')) {
      successText = snapshot.runOk.text;
      break;
    }
    if (badLogPattern.test(snapshot.log)) break;
  }
  if (!successText) throw new Error('无错误代码没有显示运行通过提示框');
  console.log(`[${stamp()}] 成功提示框: ${successText}`);

  // 第三阶段：左右分栏可拖拽，日志面板可从「面板显示」里隐藏。
  const aside = page.locator('[data-role="aside"]');
  const before = await aside.evaluate((node) => node.getBoundingClientRect().width);
  const box = await page.locator('[data-role="split"]').boundingBox();
  if (!box) throw new Error('找不到左右分栏拖拽条');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 100, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  const after = await aside.evaluate((node) => node.getBoundingClientRect().width);
  if (after < before + 60) throw new Error(`分栏拖拽无效: ${before} -> ${after}`);
  const splitWidth = Math.round(after);
  console.log(`[${stamp()}] 分栏宽度: ${Math.round(before)} -> ${splitWidth}`);

  await page.click('[data-role="panels"] summary');
  await page.locator('[data-panel-toggle="log"]').click();
  const logHidden = await page.evaluate(
    () => globalThis.document.querySelector<HTMLElement>('[data-panel="log"]')?.hidden ?? false,
  );
  if (!logHidden) throw new Error('取消勾选后日志面板没有隐藏');
  console.log(`[${stamp()}] 日志面板已隐藏`);

  // 第四阶段：Goal 面板不能把 plainGoal 返回的 ```lean 围栏当成正文显示。
  let goalText = '';
  await page.evaluate(() => {
    const editor = (globalThis as unknown as StartupGlobals).__editor;
    if (!editor) throw new Error('debug editor handle missing');
    editor.setValue('theorem goal_demo (a : Nat) : a + 0 = a := by\n  sorry');
    editor.setPosition({ lineNumber: 2, column: 3 });
    editor.focus();
  });
  const goalDeadline = Date.now() + Math.min(timeoutMs, 30_000);
  while (Date.now() < goalDeadline) {
    await page.waitForTimeout(500);
    goalText = await page.evaluate(
      () => globalThis.document.querySelector('[data-role="goal"]')?.textContent ?? '',
    );
    if (goalText.includes('⊢') && goalText.includes('a + 0 = a')) break;
  }
  if (goalText.includes('```')) {
    throw new Error(`Goal 面板显示了 Markdown 围栏: ${goalText}`);
  }
  if (!goalText.includes('⊢')) {
    throw new Error(`Goal 面板没有显示目标: ${goalText}`);
  }
  console.log(`[${stamp()}] Goal: ${goalText.replace(/\s+/g, ' ').trim()}`);

  // 第五阶段：反斜杠缩写候选的每一行都要标出对应的 Unicode 符号，而不是只有选中行。
  await page.evaluate(() => {
    const editor = (globalThis as unknown as StartupGlobals).__editor;
    if (!editor) throw new Error('debug editor handle missing');
    editor.setValue('');
    editor.setPosition({ lineNumber: 1, column: 1 });
    editor.focus();
  });
  await page.keyboard.type('\\');
  await page.waitForSelector('.suggest-widget .monaco-list-row', { timeout: 15_000 });
  const rows = await page.evaluate(() =>
    [...globalThis.document.querySelectorAll('.suggest-widget .monaco-list-row')]
      .slice(0, 6)
      .map((row) => (row.textContent ?? '').replace(/\s+/g, ' ').trim()),
  );
  const unannotated = rows.filter((row) => !row.includes('Unicode 缩写'));
  if (rows.length === 0 || unannotated.length > 0) {
    throw new Error(`缩写候选缺少 Unicode 标注: ${JSON.stringify(rows)}`);
  }
  console.log(`[${stamp()}] 缩写候选: ${JSON.stringify(rows.slice(0, 3))}`);

  // 第六阶段：成功提示必须等整个文件处理完；早到的空诊断不能先亮，晚到的错误要立即收起。
  await page.evaluate(() => {
    const editor = (globalThis as unknown as StartupGlobals).__editor;
    if (!editor) throw new Error('debug editor handle missing');
    editor.setValue('example : 2 + 2 = 4 := rfl');
  });
  await page.waitForSelector('[data-role="run-ok"]:not([hidden])', { timeout: 60_000 });
  await page.evaluate(() => {
    const render = (globalThis as unknown as StartupGlobals).__renderDiagnostics;
    if (!render) throw new Error('debug __renderDiagnostics handle missing');
    render({ uri: 'file:///workspace/Main.lean', diagnostics: [] });
  });
  const hiddenAfterEarly = await page.evaluate(
    () => globalThis.document.querySelector<HTMLElement>('[data-role="run-ok"]')?.hidden ?? false,
  );
  if (!hiddenAfterEarly) throw new Error('早到的空诊断直接显示了运行通过');
  await page.waitForSelector('[data-role="run-ok"]:not([hidden])', { timeout: 30_000 });
  await page.evaluate(() => {
    const render = (globalThis as unknown as StartupGlobals).__renderDiagnostics;
    if (!render) throw new Error('debug __renderDiagnostics handle missing');
    render({
      uri: 'file:///workspace/Main.lean',
      diagnostics: [
        {
          range: { start: { line: 0, character: 0 }, end: { line: 0, character: 1 } },
          severity: 1,
          message: 'late error',
        },
      ],
    });
  });
  await page.waitForTimeout(600);
  const hiddenAfterLateError = await page.evaluate(
    () => globalThis.document.querySelector<HTMLElement>('[data-role="run-ok"]')?.hidden ?? false,
  );
  if (!hiddenAfterLateError) throw new Error('晚到的错误没有收起运行通过');
  console.log(`[${stamp()}] 成功提示只在诊断结算后显示`);

  // 屏障不可用（documentSymbol 失败/超时）时绝不误报通过，应明确提示检查尚未确认完成。
  await page.evaluate(() => {
    const skip = (globalThis as unknown as StartupGlobals).__skipRunBarrier;
    if (!skip) throw new Error('debug __skipRunBarrier handle missing');
    skip();
  });
  await page.evaluate(() => {
    const editor = (globalThis as unknown as StartupGlobals).__editor;
    if (!editor) throw new Error('debug editor handle missing');
    editor.setValue('example : 3 + 3 = 6 := rfl');
  });
  const fallbackDeadline = Date.now() + 30_000;
  let fallbackLogged = false;
  while (Date.now() < fallbackDeadline) {
    await page.waitForTimeout(500);
    const snapshot = await read();
    if (snapshot.runOk.visible) {
      throw new Error(`屏障不可用时误亮了运行通过提示: ${snapshot.runOk.text}`);
    }
    if (snapshot.log.includes('无法确认文件处理完成')) {
      fallbackLogged = true;
      break;
    }
  }
  if (!fallbackLogged) throw new Error('屏障不可用时没有记录未确认日志');
  console.log(`[${stamp()}] 屏障不可用时未误亮通过提示，已记录未确认日志`);

  // 第七阶段：资产下载失败给出重试入口，发版旧分片失效给出刷新页面提示（无失效换源按钮）。
  await page.evaluate(() => {
    const show = (globalThis as unknown as StartupGlobals).__showLoadFailure;
    if (!show) throw new Error('debug __showLoadFailure handle missing');
    show('Failed to load runtime asset lean-init-00.pack.gz.bin');
  });
  const failureUi = await page.evaluate(() => {
    const card = globalThis.document.querySelector<HTMLElement>('[data-role="load-failure"]');
    const retry = card?.querySelector<HTMLElement>('[data-role="retry-load"]');
    const reload = card?.querySelector<HTMLElement>('[data-role="reload-page"]');
    return {
      visible: Boolean(card) && !card?.hidden,
      text: card?.textContent ?? '',
      sources: [...(card?.querySelectorAll<HTMLElement>('[data-source]') ?? [])].map(
        (button) => button.dataset.source,
      ),
      retryVisible: Boolean(retry) && !retry?.hidden,
      reloadVisible: Boolean(reload) && !reload?.hidden,
    };
  });
  if (
    !failureUi.visible ||
    !failureUi.text.includes('运行时资产下载失败') ||
    !failureUi.text.includes('lean-init-00.pack.gz.bin') ||
    failureUi.sources.length > 0 ||
    !failureUi.retryVisible ||
    failureUi.reloadVisible
  ) {
    throw new Error(`资产失败恢复入口不符合预期: ${JSON.stringify(failureUi)}`);
  }
  await page.evaluate(() => {
    const show = (globalThis as unknown as StartupGlobals).__showLoadFailure;
    if (!show) throw new Error('debug __showLoadFailure handle missing');
    show('TypeError: Failed to fetch dynamically imported module: https://site/assets/stale.js');
  });
  const staleChunkUi = await page.evaluate(() => {
    const card = globalThis.document.querySelector<HTMLElement>('[data-role="load-failure"]');
    const retry = card?.querySelector<HTMLElement>('[data-role="retry-load"]');
    const reload = card?.querySelector<HTMLElement>('[data-role="reload-page"]');
    return {
      visible: Boolean(card) && !card?.hidden,
      text: card?.textContent ?? '',
      retryVisible: Boolean(retry) && !retry?.hidden,
      reloadVisible: Boolean(reload) && !reload?.hidden,
    };
  });
  if (
    !staleChunkUi.visible ||
    !staleChunkUi.text.includes('站点刚发布了新版本') ||
    staleChunkUi.retryVisible ||
    !staleChunkUi.reloadVisible
  ) {
    throw new Error(`旧分片失效刷新提示不符合预期: ${JSON.stringify(staleChunkUi)}`);
  }
  console.log(`[${stamp()}] 资产失败与旧分片刷新恢复入口正常`);
  await page.evaluate(() => {
    const hide = (globalThis as unknown as StartupGlobals).__hideLoadFailure;
    if (!hide) throw new Error('debug __hideLoadFailure handle missing');
    hide();
  });

  // 第八阶段：练习通过后写入完成进度，而不只是显示一次徽章。
  await page.goto(`${origin}/zh/playground?lesson=math-parity&debug`, {
    waitUntil: 'domcontentloaded',
  });
  await page.click('[data-role="start"]');
  await page.waitForSelector('[data-role="status"][data-state="ready"]', { timeout: 240_000 });
  await page.evaluate(() => {
    const editor = (globalThis as unknown as StartupGlobals).__editor;
    if (!editor) throw new Error('debug editor handle missing');
    editor.setValue(
      'def Even (n : Nat) : Prop := ∃ k, n = 2 * k\ndef Odd (n : Nat) : Prop := ∃ k, n = 2 * k + 1\n\ntheorem even_plus_odd (a b : Nat) (ha : Even a) (hb : Odd b) : Odd (a + b) := by\n  rcases ha with ⟨x, rfl⟩\n  rcases hb with ⟨y, rfl⟩\n  exact ⟨x + y, by omega⟩\n',
    );
  });
  let completionOk = false;
  const completionDeadline = Date.now() + 30_000;
  while (Date.now() < completionDeadline) {
    await page.waitForTimeout(500);
    completionOk = await page.evaluate(() => {
      const badge = globalThis.document.querySelector<HTMLElement>('[data-role="passed"]');
      const raw = globalThis.localStorage.getItem('lean:progress:completed') ?? '[]';
      try {
        const parsed = JSON.parse(raw) as unknown;
        return !badge?.hidden && Array.isArray(parsed) && parsed.includes('math-parity');
      } catch {
        return false;
      }
    });
    if (completionOk) break;
  }
  if (!completionOk) throw new Error('练习通过后没有写入完成进度');
  console.log(`[${stamp()}] 完成进度已写入 math-parity`);

  // 第九阶段：普通 worker 崩溃自动重启并保留内容；栈溢出崩溃直接转手动避免循环崩溃。
  await page.evaluate(() => {
    const crash = (globalThis as unknown as StartupGlobals).__leanCrash;
    if (!crash) throw new Error('debug __leanCrash handle missing');
    crash('Lean worker exited unexpectedly (code 1)');
  });
  const crashVisible = await page.evaluate(() => {
    const el = globalThis.document.querySelector<HTMLElement>('[data-role="crash"]');
    return Boolean(el) && !el?.hidden;
  });
  if (!crashVisible) throw new Error('崩溃恢复提示没有出现');
  await page.waitForSelector('[data-role="crash"]', { state: 'hidden', timeout: 240_000 });
  const preserved = await page.evaluate(() => {
    const editor = (globalThis as unknown as StartupGlobals).__editor;
    if (!editor) throw new Error('debug editor handle missing');
    return editor.getValue().includes('theorem even_plus_odd');
  });
  if (!preserved) throw new Error('崩溃重启后编辑内容丢失');
  console.log(`[${stamp()}] 崩溃自动重启完成，编辑内容保留`);

  await page.evaluate(() => {
    const crash = (globalThis as unknown as StartupGlobals).__leanCrash;
    if (!crash) throw new Error('debug __leanCrash handle missing');
    crash('Lean pthread failed: Uncaught RangeError: Maximum call stack size exceeded');
  });
  await page.waitForTimeout(1_000);
  const manualCrashState = await page.evaluate(() => {
    const card = globalThis.document.querySelector<HTMLElement>('[data-role="crash"]');
    const btn = globalThis.document.querySelector<HTMLButtonElement>('[data-role="crash-restart"]');
    return {
      visible: Boolean(card) && !card?.hidden,
      disabled: btn?.disabled ?? true,
      text: card?.textContent ?? '',
    };
  });
  if (!manualCrashState.visible || manualCrashState.disabled) {
    throw new Error(`栈溢出崩溃未直接转入可手动重启状态: ${JSON.stringify(manualCrashState)}`);
  }
  console.log(`[${stamp()}] 栈溢出崩溃已拦截自动循环并允许手动重启`);

  return result;
};
