import type { Locale } from '../i18n/core';
import { escapeHtml } from './html';
import type { PlaygroundMisconception } from './playground';

type OverviewCopy = {
  heading: string;
  directAnswer: string;
  compareTitle: string;
  colAspect: string;
  colLocal: string;
  colServer: string;
  rows: ReadonlyArray<readonly [string, string, string]>;
  examplesTitle: string;
  examplesLead: string;
  tryPreset: string;
  faqTitle: string;
  faqs: ReadonlyArray<{ q: string; a: string }>;
};

const OVERVIEW_COPY: Record<Locale, OverviewCopy> = {
  en: {
    heading: 'About This Browser-Native Lean 4 Playground',
    directAnswer:
      'Lean Init IDE runs the real Lean 4.36.0 compiler and language server directly inside your browser via WebAssembly and a Web Worker. Init is built in, Std and Batteries mount on demand on wasm32, and wasm64 (64-bit) loads full Mathlib 4 (10,035 modules, including import Mathlib.Tactic) chunk-by-chunk—with zero backend, zero login, and complete local privacy. Shareable #codez= links encode code in the URL hash, which is never sent in HTTP requests. Anonymous telemetry never uploads source code, respects Do Not Track, and collects only anonymous startup/performance metrics. The site also includes 3 interactive proof games totaling 16 worlds (Natural Number Game, Set Theory Game, Natural Deduction Game), and performance baselines come from config/perf-baseline.json (GitHub Actions ubuntu-latest, Chrome).',
    compareTitle: 'Client-Side WebAssembly vs. Server-Hosted Lean Playgrounds',
    colAspect: 'Dimension',
    colLocal: 'Lean Init IDE (Client-Side Wasm)',
    colServer: 'Server-Hosted (e.g., live.lean-lang.org)',
    rows: [
      [
        'Execution & Privacy',
        '100% local in a Web Worker (COOP/COEP + SharedArrayBuffer); code never leaves the browser.',
        'Compiled on remote cloud containers over the network.',
      ],
      [
        'Startup & Footprint',
        'First run caches ~102 MB (SHA-256 verified); warm start + first diagnostic ~4.9 s / ~443 MiB (wasm32) or ~6.0 s / ~1.33 GiB with ~289 MiB OPFS cache (wasm64).',
        'Fast initial page load, subject to remote container spin-up and network latency.',
      ],
      [
        'Libraries & Scope',
        'Init + Std + Batteries on wasm32; targeted Mathlib 4 imports on wasm64 (memory-guarded; no umbrella import Mathlib or multi-file Lake projects).',
        'Server-managed toolchain images; multi-file or heavy Mathlib builds depend on host limits.',
      ],
    ],
    examplesTitle: 'Classroom Lean 4 Examples (One-Step Bug-to-Green)',
    examplesLead:
      'Each snippet below triggers a real Lean 4 kernel diagnostic and can be opened directly in the editor above via its shareable #codez= snapshot link.',
    tryPreset: 'Load in editor',
    faqTitle: 'Playground Technical FAQ',
    faqs: [
      {
        q: 'Does Lean Init IDE send my Lean 4 code to a server?',
        a: 'No. Both the Lean 4.36.0 kernel and language server execute locally inside your browser Web Worker. Shareable links encode code in the URL hash (#codez=), which is never sent in HTTP requests.',
      },
      {
        q: 'Can I import Mathlib 4 in this online Lean playground?',
        a: 'Yes, on wasm64 (64-bit) in Chromium-based desktop browsers. You can import specific modules or import Mathlib.Tactic (e.g. import Mathlib.Data.Nat.Prime.Basic); bare full import Mathlib is blocked by the memory guard.',
      },
      {
        q: 'Why does the first run download ~102 MB?',
        a: 'The browser downloads the Lean 4.36.0 WebAssembly runtime and prebuilt Init/Std artifacts in 4 MB SHA-256 verified ranges and stores them in browser cache so subsequent visits start locally.',
      },
    ],
  },
  zh: {
    heading: '关于本浏览器原生 Lean 4 在线编辑器',
    directAnswer:
      'Lean Init IDE 通过 WebAssembly 与 Web Worker 直接在你的浏览器本地运行真实的 Lean 4.36.0 编译器与语言服务器。wasm32 模式内置 Init 并按需挂载 Std 与 Batteries，wasm64（64 位）模式支持按模块分片加载完整 Mathlib 4（10,035 个模块，含 import Mathlib.Tactic）——零后端、免登录、代码不离开本机。#codez= 分享链接将代码编码在 URL 锚点中，不会随 HTTP 请求发送到服务端。匿名遥测不上传源码，遵循 Do Not Track，仅收集匿名启动与性能指标。站点还包含 3 个交互式证明游戏共 16 个世界（Natural Number Game、Set Theory Game、Natural Deduction Game），性能基线数据出自 config/perf-baseline.json（GitHub Actions ubuntu-latest / Chrome 实测）。',
    compareTitle: '客户端 WebAssembly 与服务端托管 Lean 编辑器对比',
    colAspect: '维度',
    colLocal: 'Lean Init IDE（纯浏览器 Wasm）',
    colServer: '服务端托管（如 live.lean-lang.org）',
    rows: [
      [
        '执行方式与隐私',
        '100% 在本机 Web Worker 中执行（COOP/COEP + SharedArrayBuffer），代码不上传任何服务器。',
        '代码发送至远程云端容器编译并返回诊断。',
      ],
      [
        '启动与内存占用',
        '首次缓存约 102 MB（SHA-256 校验）；热启动到首次诊断约 4.9 秒 / 443 MiB（wasm32）或约 6.0 秒 / 1.33 GiB、OPFS 缓存约 289 MiB（wasm64）。',
        '首屏加载快，但受远程容器冷启动与网络延迟影响。',
      ],
      [
        '库支持与边界',
        'wasm32 支持 Init + Std + Batteries；wasm64 支持精确模块导入 Mathlib 4（带内存护栏，不支持全量 import Mathlib 或多文件 Lake 项目）。',
        '由服务端镜像统一维护，重型 Mathlib 构建受主机配额限制。',
      ],
    ],
    examplesTitle: '课堂常见 Lean 4 误区示例（一步修绿）',
    examplesLead:
      '以下 3 段代码都会触发真实的 Lean 4 内核报错，可直接点击链接通过 #codez= 快照载入上方编辑器演练。',
    tryPreset: '在编辑器中打开',
    faqTitle: '编辑器常见问题',
    faqs: [
      {
        q: '我的 Lean 4 代码会上传到服务器吗？',
        a: '不会。Lean 4.36.0 内核与语言服务器全部在浏览器本地 Web Worker 中运行。分享链接将代码编码在 URL 锚点（#codez=）中，不会随 HTTP 请求发送到服务端。',
      },
      {
        q: '在线编辑器支持导入 Mathlib 4 吗？',
        a: '支持。在桌面端 Chromium 浏览器切换到 wasm64（64 位）模式后，可导入具体模块或 import Mathlib.Tactic（如 import Mathlib.Data.Nat.Prime.Basic）；裸全量 import Mathlib 会被内存护栏拦截。',
      },
      {
        q: '为什么首次运行需要下载约 102 MB？',
        a: '浏览器会以 4 MB 分片与 SHA-256 校验下载 Lean 4.36.0 WebAssembly 运行时及预构建库并写入本地缓存，之后再次访问可直接在本地启动。',
      },
    ],
  },
};

export const renderPlaygroundOverview = (
  locale: Locale,
  misconceptions: readonly PlaygroundMisconception[],
): string => {
  const copy = OVERVIEW_COPY[locale];
  const rowsHtml = copy.rows
    .map(
      ([aspect, local, server]) => `
        <tr class="border-t border-line">
          <th scope="row" class="py-2.5 pr-4 text-left align-top text-xs font-[650] text-fg">${escapeHtml(aspect)}</th>
          <td class="py-2.5 pr-4 align-top text-xs leading-relaxed text-muted">${escapeHtml(local)}</td>
          <td class="py-2.5 align-top text-xs leading-relaxed text-muted">${escapeHtml(server)}</td>
        </tr>`,
    )
    .join('');

  const examplesHtml = misconceptions
    .map((preset) => {
      const href = `/${locale}/playground${preset.hashes[locale]}`;
      return `
        <article class="min-w-0 rounded-xl border border-line bg-panel p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="m-0 text-sm font-[650] text-fg">${escapeHtml(preset.title[locale])}</h3>
            <a href="${escapeHtml(href)}" class="text-xs font-[650] text-accent underline-offset-2 hover:underline">${escapeHtml(copy.tryPreset)}</a>
          </div>
          <p class="mt-1.5 mb-2.5 text-xs leading-relaxed text-muted">${escapeHtml(preset.summary[locale])}</p>
          <pre class="m-0 max-w-full overflow-x-auto rounded-lg border border-line bg-panel-soft p-3 font-mono text-xs leading-relaxed text-fg"><code>${escapeHtml(preset.code[locale].trim())}</code></pre>
        </article>`;
    })
    .join('');

  const faqsHtml = copy.faqs
    .map(
      (item) => `
        <details class="rounded-xl border border-line bg-panel px-4 py-1.5">
          <summary class="min-h-11 cursor-pointer py-2 text-sm font-[650] text-fg">${escapeHtml(item.q)}</summary>
          <p class="mt-2 mb-0 text-xs leading-relaxed text-muted">${escapeHtml(item.a)}</p>
        </details>`,
    )
    .join('');

  return `<section data-role="playground-geo" data-embed-hide aria-labelledby="playground-overview-heading" class="min-w-0 max-w-full overflow-x-hidden border-t border-line bg-bg gutter-x py-10">
    <div class="mx-auto flex min-w-0 max-w-[1040px] flex-col gap-8">
      <div>
        <h2 id="playground-overview-heading" class="m-0 text-lg font-[650] tracking-tight text-fg">${escapeHtml(copy.heading)}</h2>
        <p class="mt-2 mb-0 max-w-[78ch] text-sm leading-relaxed text-muted">${escapeHtml(copy.directAnswer)}</p>
      </div>
      <div>
        <h2 class="m-0 text-base font-[650] tracking-tight text-fg">${escapeHtml(copy.compareTitle)}</h2>
        <div class="mt-3 min-w-0 max-w-full overflow-x-auto rounded-xl border border-line bg-panel px-4 py-1">
          <table class="w-full border-collapse text-left">
            <thead>
              <tr>
                <th scope="col" class="py-2.5 pr-4 text-xs font-[650] text-fg">${escapeHtml(copy.colAspect)}</th>
                <th scope="col" class="py-2.5 pr-4 text-xs font-[650] text-fg">${escapeHtml(copy.colLocal)}</th>
                <th scope="col" class="py-2.5 text-xs font-[650] text-fg">${escapeHtml(copy.colServer)}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
      <div>
        <h2 class="m-0 text-base font-[650] tracking-tight text-fg">${escapeHtml(copy.examplesTitle)}</h2>
        <p class="mt-1.5 mb-3 max-w-[78ch] text-xs leading-relaxed text-muted">${escapeHtml(copy.examplesLead)}</p>
        <div class="grid min-w-0 gap-3 md:grid-cols-3">${examplesHtml}</div>
      </div>
      <div>
        <h2 class="m-0 text-base font-[650] tracking-tight text-fg">${escapeHtml(copy.faqTitle)}</h2>
        <div class="mt-3 flex flex-col gap-2.5">${faqsHtml}</div>
      </div>
    </div>
  </section>`;
};
