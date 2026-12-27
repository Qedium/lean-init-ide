import {
  CompressionStream as NodeCompressionStream,
  DecompressionStream as NodeDecompressionStream,
} from 'node:stream/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { challengeBySlug } from '../challenges/challenges';
import { decodeSharedCode, encodeSharedCode } from '../site/code-share';
import { messagesFor } from '../i18n';

const { createLeanPanel } = vi.hoisted(() => ({ createLeanPanel: vi.fn() }));

vi.mock('../components/lean-panel', () => ({ createLeanPanel }));

const { mountPlayground, PLAYGROUND_MISCONCEPTIONS, PLAYGROUND_TEMPLATES, renderPlayground } =
  await import('./playground');

describe('PLAYGROUND_MISCONCEPTIONS', () => {
  it('三个课堂快照均为 #codez= hash 且可往返解码为对应双语代码', async () => {
    vi.stubGlobal('CompressionStream', NodeCompressionStream);
    vi.stubGlobal('DecompressionStream', NodeDecompressionStream);

    expect(PLAYGROUND_MISCONCEPTIONS).toHaveLength(3);
    for (const preset of PLAYGROUND_MISCONCEPTIONS) {
      for (const locale of ['zh', 'en'] as const) {
        const hash = preset.hashes[locale];
        expect(hash.startsWith('#codez=')).toBe(true);
        expect(await decodeSharedCode(hash)).toBe(preset.code[locale]);

        const encoded = await encodeSharedCode(preset.code[locale]);
        expect(encoded.startsWith('#codez=')).toBe(true);
        expect(await decodeSharedCode(encoded)).toBe(preset.code[locale]);
      }
    }
  });

  it('覆盖 exact P/hp、0 + n 误用 rfl 与 apply 顺序写反三类误区', () => {
    expect(PLAYGROUND_MISCONCEPTIONS.map((preset) => preset.id)).toEqual([
      'exact-prop-hyp',
      'zero-add-rfl',
      'apply-order-reversed',
    ]);
    const codes = PLAYGROUND_MISCONCEPTIONS.map((preset) => preset.code.zh);
    expect(codes[0]).toContain('exact P');
    expect(codes[0]).toContain('(hp : P)');
    expect(codes[1]).toContain('0 + n = n');
    expect(codes[1]).toContain('rfl');
    expect(codes[2]).toContain('apply h1');
    expect(codes[2]).toContain('apply h2');
  });
});

const makePanel = () => ({
  setCode: vi.fn(),
  getCode: vi.fn(() => ''),
  dispose: vi.fn(),
  enableExtension: vi.fn(),
});

describe('playground 页面', () => {
  beforeEach(() => {
    createLeanPanel.mockReset();
    createLeanPanel.mockReturnValue(makePanel());
    history.replaceState(null, '', '/zh/playground');
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('渲染出包含编辑器壳层和标题的容器，不依赖 Monaco', () => {
    const html = renderPlayground('zh');
    expect(html).toContain('data-role="playground"');
    expect(html).toContain('data-ssr-markup="full"');
    expect(html).toContain(`>${messagesFor('zh').playground.title}</h1>`);
  });

  it('挂载时按需加载编辑器并用全屏变体与默认示例代码', async () => {
    document.body.innerHTML = renderPlayground('zh');

    await mountPlayground(document.body, 'zh');

    expect(createLeanPanel).toHaveBeenCalledTimes(1);
    const [host, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      { variant: string; code: string; locale: string; autoStart: boolean },
    ];
    expect(host.dataset.role).toBe('playground');
    expect(options.variant).toBe('full');
    expect(options.locale).toBe('zh');
    expect(options.code).toContain('exercise_for_reader');
    expect(options.code).toContain('Classical.choice');
    expect(typeof options.autoStart).toBe('boolean');
  });

  it('带 ?lesson= 参数时载入对应课时练习 starter 与 draftKey，并展示本课题目与提示', async () => {
    history.replaceState(null, '', '/en/playground?lesson=math-parity');
    document.body.innerHTML = renderPlayground('en');

    await mountPlayground(document.body, 'en');

    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      { code: string; lessonSlug?: string; draftKey?: string },
    ];
    expect(options.lessonSlug).toBe('math-parity');
    expect(options.draftKey).toContain('math-parity');
    expect(options.code).toContain('even_plus_odd');

    const notice = document.body.querySelector<HTMLElement>('[data-role="lesson-notice"]')!;
    expect(notice).not.toBeNull();
    expect(notice.dataset.lessonSlug).toBe('math-parity');
    expect(notice.textContent).toContain(messagesFor('en').playground.lessonNoticeTitle);
    expect(notice.textContent).toContain('even_plus_odd');
    const hintsWrapper = notice.querySelector<HTMLDetailsElement>(
      '[data-role="progressive-hints"]',
    )!;
    expect(hintsWrapper).not.toBeNull();
    expect(hintsWrapper.querySelector(':scope > summary')?.textContent).toBe('Show hints (3)');
    const hintSummaries = [
      ...hintsWrapper.querySelectorAll(':scope > div > details > summary'),
    ].map((el) => el.textContent);
    expect(hintSummaries).toEqual([
      messagesFor('en').playground.lessonNoticeHintStep(1, 3),
      messagesFor('en').playground.lessonNoticeHintStep(2, 3),
      messagesFor('en').playground.lessonNoticeHintStep(3, 3),
    ]);
  });

  it('带 ?lesson=first-proof（中文）时展示练习说明，无参数时不展示课时横幅', async () => {
    history.replaceState(null, '', '/zh/playground?lesson=first-proof');
    document.body.innerHTML = renderPlayground('zh');

    await mountPlayground(document.body, 'zh');

    const notice = document.body.querySelector<HTMLElement>('[data-role="lesson-notice"]')!;
    expect(notice.textContent).toContain('当前课时练习');
    expect(notice.textContent).toContain('nat_add_zero');
    expect(notice.textContent).toContain('return_given');

    // 第 26 课标题中的反引号正确渲染为 <code>，并渲染渐进式分层提示。
    history.replaceState(null, '', '/zh/playground?lesson=eng-array-bounds');
    document.body.innerHTML = renderPlayground('zh');
    await mountPlayground(document.body, 'zh');
    const boundsNotice = document.body.querySelector<HTMLElement>('[data-role="lesson-notice"]')!;
    expect(boundsNotice.innerHTML).toContain('i &lt; arr.size</code>');
    expect(boundsNotice.querySelector('[data-role="progressive-hints"]')).not.toBeNull();

    history.replaceState(null, '', '/zh/playground');
    document.body.innerHTML = renderPlayground('zh');
    await mountPlayground(document.body, 'zh');
    expect(document.body.querySelector('[data-role="lesson-notice"]')).toBeNull();
  });

  it('低内存设备即使开启自动启动也强制关闭 autoStart', async () => {
    localStorage.setItem('lean:auto-start', '1');
    Object.defineProperty(navigator, 'deviceMemory', { value: 2, configurable: true });
    document.body.innerHTML = renderPlayground('zh');

    await mountPlayground(document.body, 'zh');

    const [, options] = createLeanPanel.mock.calls[0] as [HTMLElement, { autoStart: boolean }];
    expect(options.autoStart).toBe(false);
    delete (navigator as { deviceMemory?: number }).deviceMemory;
    localStorage.clear();
  });

  it('主包加载前点击启动 Lean 会在挂载后立即触发启动，不丢点击', async () => {
    document.body.innerHTML = renderPlayground('zh');
    const mountPromise = mountPlayground(document.body, 'zh');

    document.body.querySelector<HTMLButtonElement>('[data-role="start"]')!.click();
    expect(document.body.querySelector<HTMLElement>('[data-role="status"]')?.dataset.state).toBe(
      'loading',
    );

    await mountPromise;

    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      { startImmediately?: boolean },
    ];
    expect(options.startImmediately).toBe(true);
  });

  it('容器缺失时安全退出，不创建编辑器', async () => {
    document.body.innerHTML = '<div></div>';

    await mountPlayground(document.body, 'en');

    expect(createLeanPanel).not.toHaveBeenCalled();
  });

  it('带 ?challenge= 参数时载入骨架与题面，且没有草稿时不弹出覆盖提示', async () => {
    const challenge = challengeBySlug('add-comm')!;
    history.replaceState(null, '', '/zh/playground?challenge=add-comm');
    document.body.innerHTML = renderPlayground('zh');

    await mountPlayground(document.body, 'zh');

    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      { code: string; draftKey: string },
    ];
    expect(options.code).toBe(challenge.starter.zh);
    expect(options.draftKey).toBe('lean:draft:playground');

    const notice = document.body.querySelector<HTMLElement>('[data-role="challenge-notice"]')!;
    expect(notice.textContent).toContain(challenge.title.zh);
    expect(notice.textContent).toContain(challenge.body.zh);
    expect(notice.querySelector('[data-role="challenge-load"]')).toBeNull();
    expect(notice.querySelector('[data-role="challenge-keep"]')).toBeNull();
  });

  it('已有个人草稿时保留草稿，并提供显式载入与继续两种选择', async () => {
    const challenge = challengeBySlug('add-comm')!;
    localStorage.setItem(
      'lean:draft:playground',
      JSON.stringify({ code: 'theorem my_own_work : True := trivial', updatedAt: 1 }),
    );
    history.replaceState(null, '', '/en/playground?challenge=add-comm');
    document.body.innerHTML = renderPlayground('en');

    await mountPlayground(document.body, 'en');

    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;
    const notice = document.body.querySelector<HTMLElement>('[data-role="challenge-notice"]')!;
    const status = notice.querySelector<HTMLElement>('[data-role="challenge-notice-status"]')!;

    // 进入页面时不调用 setCode，编辑器仍由 lean-panel 恢复本地草稿。
    expect(panel.setCode).not.toHaveBeenCalled();
    expect(notice.textContent).toContain(messagesFor('en').playground.challengeNoticeBody);

    notice.querySelector<HTMLButtonElement>('[data-role="challenge-keep"]')!.click();
    expect(status.textContent).toBe(messagesFor('en').playground.challengeNoticeKept);
    expect(panel.setCode).not.toHaveBeenCalled();

    notice.querySelector<HTMLButtonElement>('[data-role="challenge-load"]')!.click();
    expect(panel.setCode).toHaveBeenCalledWith(challenge.starter.en, { focus: true });
    expect(status.textContent).toBe(messagesFor('en').playground.challengeLoaded);
  });

  it('带 ?challenge= 指向 verdict 题时提供立即可用的模板，不含「点上方按钮」死提示', async () => {
    const verdict = challengeBySlug('nat-sub-trap')!;
    history.replaceState(null, '', '/zh/playground?challenge=nat-sub-trap');
    document.body.innerHTML = renderPlayground('zh');

    await mountPlayground(document.body, 'zh');

    const [, options] = createLeanPanel.mock.calls[0] as [HTMLElement, { code: string }];
    expect(options.code).toContain('theorem verdict_true');
    expect(options.code).toContain('theorem verdict_false');
    expect(options.code).not.toContain('先在上方选择你的立场');
    expect(options.code).not.toBe(verdict.starter.zh);
  });

  it('未知 ?challenge= 参数安静回退到默认 playground', async () => {
    history.replaceState(null, '', '/zh/playground?challenge=unknown');
    document.body.innerHTML = renderPlayground('zh');

    await mountPlayground(document.body, 'zh');

    const [, options] = createLeanPanel.mock.calls[0] as [HTMLElement, { code: string }];
    expect(options.code).toBe(messagesFor('zh').playground.defaultCode);
    expect(document.body.querySelector('[data-role="challenge-notice"]')).toBeNull();
  });

  it('带 ?lesson=eng-hashmap 时传递 requiredExtensions', async () => {
    history.replaceState(null, '', '/zh/playground?lesson=eng-hashmap');
    document.body.innerHTML = renderPlayground('zh');

    await mountPlayground(document.body, 'zh');

    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      { requiredExtensions?: string[] },
    ];
    expect(options.requiredExtensions).toEqual(['std']);
  });

  it('带 #code= / #codez= 分享链接时忽略本地草稿并推断扩展库', async () => {
    const shared = 'import Std.Data.HashMap\n#eval 1 + 1\n';
    const hash = await encodeSharedCode(shared);
    history.replaceState(null, '', `/zh/playground${hash}`);
    document.body.innerHTML = renderPlayground('zh');

    await mountPlayground(document.body, 'zh');

    const [, options] = createLeanPanel.mock.calls[0] as [
      HTMLElement,
      { code: string; ignoreDraft?: boolean; requiredExtensions?: string[] },
    ];
    expect(options.code).toBe(shared);
    expect(options.ignoreDraft).toBe(true);
    expect(options.requiredExtensions).toEqual(['std']);
  });

  it('独立进入 Playground 展示双语一键示例模板栏，点击 AxiomaticReal / Std / Mathlib 模板载入代码并按需启用扩展库', async () => {
    document.body.innerHTML = renderPlayground('zh');
    await mountPlayground(document.body, 'zh');

    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;
    const bar = document.body.querySelector<HTMLElement>('[data-role="playground-templates"]')!;
    expect(bar).not.toBeNull();
    expect(bar.querySelectorAll('[data-template-id]')).toHaveLength(PLAYGROUND_TEMPLATES.length);

    const status = bar.querySelector<HTMLElement>('[data-role="playground-template-status"]')!;

    // 0. InitReal（wasm32 按需扩展）：载入代码并启用 init-real
    const initRealBtn = bar.querySelector<HTMLButtonElement>('[data-template-id="init-real"]')!;
    initRealBtn.click();
    expect(panel.setCode).toHaveBeenLastCalledWith(expect.stringContaining('import InitReal'), {
      focus: true,
    });
    expect(panel.enableExtension).toHaveBeenCalledWith('init-real');
    expect(initRealBtn.getAttribute('aria-pressed')).toBe('true');
    panel.enableExtension.mockClear();

    // 1. AxiomaticReal（wasm32 零下载）：直接载入代码，不触发额外扩展库
    const realBtn = bar.querySelector<HTMLButtonElement>('[data-template-id="axiomatic-real"]')!;
    realBtn.click();
    expect(panel.setCode).toHaveBeenLastCalledWith(
      expect.stringContaining('structure AxiomaticReal'),
      { focus: true },
    );
    expect(panel.enableExtension).not.toHaveBeenCalled();
    expect(initRealBtn.getAttribute('aria-pressed')).toBe('false');
    expect(realBtn.getAttribute('aria-pressed')).toBe('true');
    expect(status.textContent).toContain('AxiomaticReal');

    // 2. Std / Batteries 模板：载入并启用 std
    const stdBtn = bar.querySelector<HTMLButtonElement>('[data-template-id="std-batteries"]')!;
    stdBtn.click();
    expect(panel.setCode).toHaveBeenLastCalledWith(expect.stringContaining('Std.Data.HashMap'), {
      focus: true,
    });
    expect(panel.enableExtension).toHaveBeenCalledWith('std');
    expect(realBtn.getAttribute('aria-pressed')).toBe('false');
    expect(stdBtn.getAttribute('aria-pressed')).toBe('true');

    // 3. Mathlib (wasm64) 模板：包含 ring / linarith / omega 并自动触发 mathlib 扩展
    const mathlibBtn = bar.querySelector<HTMLButtonElement>(
      '[data-template-id="mathlib-tactics"]',
    )!;
    mathlibBtn.click();
    expect(panel.setCode).toHaveBeenLastCalledWith(expect.stringContaining('Mathlib.Tactic.Ring'), {
      focus: true,
    });
    expect(panel.enableExtension).toHaveBeenCalledWith('mathlib');
  });

  it('渲染课堂典型误区 #codez= 入口，点击后载入快照并写入不含 lesson/challenge 参数的 hash', async () => {
    document.body.innerHTML = renderPlayground('zh');
    const anchors = Array.from(
      document.body.querySelectorAll<HTMLAnchorElement>('[data-misconception-id]'),
    );
    expect(anchors).toHaveLength(PLAYGROUND_MISCONCEPTIONS.length);
    for (const anchor of anchors) {
      const href = anchor.getAttribute('href')!;
      expect(href.startsWith('/zh/playground#codez=')).toBe(true);
      expect(href).not.toContain('?lesson=');
      expect(href).not.toContain('?challenge=');
    }
    expect(renderPlayground('en')).toContain('href="/en/playground#codez=');

    await mountPlayground(document.body, 'zh');

    const panel = createLeanPanel.mock.results[0]!.value as ReturnType<typeof makePanel>;
    const preset = PLAYGROUND_MISCONCEPTIONS[1]!;
    const anchor = document.body.querySelector<HTMLAnchorElement>(
      `[data-misconception-id="${preset.id}"]`,
    )!;
    anchor.click();

    expect(panel.setCode).toHaveBeenLastCalledWith(preset.code.zh, { focus: true });
    expect(location.pathname).toBe('/zh/playground');
    expect(location.search).toBe('');
    expect(location.hash).toBe(preset.hashes.zh);
    expect(
      document.body.querySelector<HTMLElement>('[data-role="playground-misconception-status"]')
        ?.textContent,
    ).toBe(messagesFor('zh').playground.misconceptionLoaded(preset.title.zh));
  });

  it('确认重置代码后清空模板提示与按钮选中态，并清除 #codez= / #code= 分享 hash 但保留普通 hash', async () => {
    document.body.innerHTML = renderPlayground('zh');
    await mountPlayground(document.body, 'zh');

    const [, options] = createLeanPanel.mock.calls[0] as [HTMLElement, { onReset?: () => void }];
    expect(typeof options.onReset).toBe('function');

    const bar = document.body.querySelector<HTMLElement>('[data-role="playground-templates"]')!;
    const status = bar.querySelector<HTMLElement>('[data-role="playground-template-status"]')!;
    const realBtn = bar.querySelector<HTMLButtonElement>('[data-template-id="axiomatic-real"]')!;

    // 先载入模板并写入 #codez=... 分享 hash
    realBtn.click();
    expect(realBtn.getAttribute('aria-pressed')).toBe('true');
    expect(status.textContent).toBe(
      messagesFor('zh').playground.templateLoaded('AxiomaticReal（ε-δ 极限）'),
    );
    const sharedHash = await encodeSharedCode('#eval 42');
    history.replaceState(null, '', `/zh/playground${sharedHash}`);
    expect(location.hash).toBe(sharedHash);

    // 确认重置后：模板提示恢复默认提示、按钮取消选中、分享 hash 被清除
    options.onReset?.();
    expect(realBtn.getAttribute('aria-pressed')).toBe('false');
    expect(status.textContent).toBe(messagesFor('zh').playground.templatesHint);
    expect(status.textContent).not.toContain('AxiomaticReal');
    expect(location.hash).toBe('');
    expect(location.pathname).toBe('/zh/playground');

    // 非分享类的普通 hash 不应被误删
    realBtn.click();
    history.replaceState(null, '', '/zh/playground#custom-anchor');
    options.onReset?.();
    expect(realBtn.getAttribute('aria-pressed')).toBe('false');
    expect(status.textContent).toBe(messagesFor('zh').playground.templatesHint);
    expect(location.hash).toBe('#custom-anchor');
  });

  it('英文模式也渲染完整一键示例模板，且在 ?lesson= / ?challenge= 模式下隐藏模板栏', async () => {
    history.replaceState(null, '', '/en/playground');
    document.body.innerHTML = renderPlayground('en');
    await mountPlayground(document.body, 'en');

    const enBar = document.body.querySelector<HTMLElement>('[data-role="playground-templates"]')!;
    expect(enBar).not.toBeNull();
    expect(enBar.textContent).toContain(messagesFor('en').playground.templatesTitle);
    expect(enBar.textContent).toContain('AxiomaticReal');
    expect(enBar.textContent).toContain('ring / linarith / omega');

    history.replaceState(null, '', '/en/playground?lesson=math-parity');
    document.body.innerHTML = renderPlayground('en');
    await mountPlayground(document.body, 'en');
    expect(document.body.querySelector('[data-role="playground-templates"]')).toBeNull();
  });
  it('编辑器主包加载失败时展示错误与重试按钮，点击重试可恢复挂载', async () => {
    vi.resetModules();
    let shouldFail = true;
    vi.doMock('../components/lean-panel', () => {
      if (shouldFail) throw new Error('chunk fetch failed');
      return { createLeanPanel };
    });
    const { loadLessons, loadLocale } = await import('../i18n');
    await Promise.all([loadLocale('zh'), loadLessons('zh')]);
    const { mountPlayground: mountFresh, renderPlayground: renderFresh } =
      await import('./playground');

    document.body.innerHTML = renderFresh('zh');
    await mountFresh(document.body, 'zh');

    const status = document.body.querySelector<HTMLElement>('[data-role="status"]')!;
    expect(status.dataset.state).toBe('error');
    const retry = document.body.querySelector<HTMLButtonElement>('[data-role="retry-editor"]')!;
    expect(retry).not.toBeNull();

    shouldFail = false;
    retry.click();
    await vi.waitFor(() => expect(createLeanPanel).toHaveBeenCalledTimes(1));

    vi.doUnmock('../components/lean-panel');
    vi.resetModules();
  });
});
