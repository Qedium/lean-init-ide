/**
 * NNG 视图单测共享的 lean-panel mock 与挂载辅助。
 */
import { vi } from 'vitest';
import { mustQuerySelector } from '../components/dom';
import { gameLevelBySlug } from '../games/game-registry';
import { setNngRuntimeAck } from '../games/nng-progress';
import { renderGameLevel } from './nng-level-template';
import { mountGameLevel } from './nng-level-view';

export type DiagEntry = { severity?: number; message?: string };

export type ProgressEvent = {
  label: string;
  kind: 'idle' | 'loading' | 'ready' | 'error';
  ratio: number | null;
};

export const makeFakePanel = (
  initial: string,
  opts?: {
    ready?: boolean;
    onWhenReady?: () => Promise<boolean>;
    onRun?: (code: string) => Promise<DiagEntry[]>;
  },
): {
  setReady: (nextReady: boolean) => void;
  setCode: ReturnType<typeof vi.fn<(next: string) => void>>;
  getCode: ReturnType<typeof vi.fn<() => string>>;
  focus: ReturnType<typeof vi.fn<() => void>>;
  insert: ReturnType<typeof vi.fn<(text: string) => void>>;
  run: ReturnType<typeof vi.fn<(next: string) => Promise<DiagEntry[]>>>;
  start: ReturnType<typeof vi.fn<() => Promise<boolean>>>;
  isReady: ReturnType<typeof vi.fn<() => boolean>>;
  whenReady: ReturnType<typeof vi.fn<() => Promise<boolean>>>;
  getProgress: ReturnType<typeof vi.fn<() => ProgressEvent>>;
  restart: ReturnType<typeof vi.fn<() => Promise<boolean>>>;
} => {
  let code = initial;
  let ready = opts?.ready ?? true;
  return {
    setReady: (nextReady: boolean) => {
      ready = nextReady;
    },
    setCode: vi.fn((next: string) => {
      code = next;
    }),
    getCode: vi.fn(() => code),
    focus: vi.fn(),
    insert: vi.fn(),
    run: vi.fn(async (next: string) => {
      code = next;
      return opts?.onRun ? opts.onRun(next) : [];
    }),
    start: vi.fn(async () => true),
    isReady: vi.fn(() => ready),
    whenReady: vi.fn(async () => (opts?.onWhenReady ? opts.onWhenReady() : ready)),
    getProgress: vi.fn(() => ({
      label: 'ready',
      kind: 'ready' as 'idle' | 'loading' | 'ready' | 'error',
      ratio: 1 as number | null,
    })),
    restart: vi.fn(async () => true),
  };
};

export const makeShell = () => makeFakePanel('theorem theorem_1 := by\n  sorry\n');

export const flush = async () => {
  for (let i = 0; i < 12; i += 1) await Promise.resolve();
};

/** 点击战术/定理药丸打开说明书，并按需触发「立即执行」或「填入输入框」。 */
export const openInventoryAndAct = (
  selector: string,
  action: 'run' | 'insert' | 'inspect' = 'inspect',
) => {
  document.body.querySelector<HTMLButtonElement>(selector)?.click();
  if (action === 'run') {
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-doc-run"]')?.click();
  } else if (action === 'insert') {
    document.body.querySelector<HTMLButtonElement>('[data-role="nng-doc-insert"]')?.click();
  }
};

export const mountNngLevel = async (
  createLeanPanel: ReturnType<typeof vi.fn>,
  slug: string,
  opts?: {
    locale?: 'zh' | 'en';
    ack?: 'accepted' | 'dismissed' | null;
    ready?: boolean;
    onWhenReady?: () => Promise<boolean>;
    onRun?: (code: string) => Promise<DiagEntry[]>;
    prepare?: () => void;
  },
) => {
  const locale = opts?.locale ?? 'zh';
  const ack = opts?.ack === undefined ? 'accepted' : opts.ack;
  if (ack !== null) setNngRuntimeAck(ack);

  const level = gameLevelBySlug(slug)!;
  const panel = makeFakePanel(level.starter[locale], {
    ...(opts?.ready !== undefined ? { ready: opts.ready } : {}),
    ...(opts?.onWhenReady !== undefined ? { onWhenReady: opts.onWhenReady } : {}),
    ...(opts?.onRun !== undefined ? { onRun: opts.onRun } : {}),
  });

  let onDiagnostics:
    ((diags: DiagEntry[], oracleVerdict?: { ok: boolean } | null) => void) | undefined;
  let onProgress: ((progress: ProgressEvent) => void) | undefined;
  let onGoal: ((text: string) => void) | undefined;
  createLeanPanel.mockImplementation(
    (
      _host: HTMLElement,
      panelOpts?: {
        onDiagnostics?: (diags: DiagEntry[], oracleVerdict?: { ok: boolean } | null) => void;
        onProgress?: (progress: ProgressEvent) => void;
        onGoal?: (text: string) => void;
      },
    ) => {
      onDiagnostics = panelOpts?.onDiagnostics;
      onProgress = panelOpts?.onProgress;
      onGoal = panelOpts?.onGoal;
      return panel;
    },
  );

  document.body.innerHTML = renderGameLevel(locale, slug);
  localStorage.removeItem(`lean-init-ide:nng-timeline:v1:${slug}`);
  opts?.prepare?.();
  await mountGameLevel(document.body, locale, slug);

  return {
    level,
    panel,
    emitDiagnostics: (diags: DiagEntry[], oracleVerdict?: { ok: boolean } | null) =>
      onDiagnostics?.(diags, oracleVerdict),
    emitProgress: (progress: ProgressEvent) => onProgress?.(progress),
    emitGoal: (text: string) => onGoal?.(text),
  };
};

export const submitStep = async (tactic: string) => {
  const input = mustQuerySelector<HTMLInputElement>(
    document.body,
    '[data-role="nng-step-input"]',
    'nng-step',
  );
  const form = mustQuerySelector<HTMLFormElement>(
    document.body,
    '[data-role="nng-step-form"]',
    'nng-step',
  );
  input.value = tactic;
  form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  await flush();
};

export const typeStepInput = (value: string) => {
  const input = mustQuerySelector<HTMLInputElement>(
    document.body,
    '[data-role="nng-step-input"]',
    'nng-step',
  );
  input.value = value;
  input.setSelectionRange(value.length, value.length);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return input;
};
