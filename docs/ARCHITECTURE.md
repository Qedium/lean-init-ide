**何时读我**：理解应用层 / 语言层 / 资产层三层解耦、Service Worker 与 R2 网关流向及 CacheStorage 归属时阅读。
**单一事实来源**：资产源与清单见 [asset-sources.mjs](../src/runtime/asset-sources.mjs) 与 [lean4-runtime.json](../config/lean4-runtime.json)。
**维护边界**：不写本地命令清单（见 [DEVELOPMENT](DEVELOPMENT.md)）或 CI 工作流（见 [CI](CI.md)）；设计权衡与禁用方案见 [DECISIONS](DECISIONS.md)。

简体中文 | [English](ARCHITECTURE.en.md)

# 架构与运行时分发

这份文档讲「它是怎么跑起来的」：三层边界、主要数据流，以及约 102 MiB（107 MB）运行时如何到达浏览器。

项目定位与使用方式见 [README](../README.md)；本地开发与门禁见 [DEVELOPMENT](DEVELOPMENT.md)；
部署、指标与排查见 [OPERATIONS](OPERATIONS.md)；CI 工作流地图见 [CI](CI.md)。

## 三层架构

三层各自只通过明确的接口通信：

```
应用层   src/main.ts → views/ → components/lean-panel.ts
         路由、i18n、主题；渲染函数只产出字符串，事件在 bind* 里绑定
          ↓
语言层   Monaco 编辑器 + 自研 Lean Wasm 运行时（Web Worker 内的 Lean 4.36.0）
         LSP over postMessage：诊断、悬停、补全、跳转定义、$/lean/plainGoal
          ↓
资产层   Service Worker → R2 自定义域直连 (assets.criticalthinking.de5.net) [回退: /cdn/<key> → Pages Functions → R2]
         4 MiB 分片并行下载 → SHA-256 校验 → zstd 解码 → 按需魔搭二跳 / 指数退避重试 / 同源静态副本
```

三条主要数据流：

1. **编辑**：用户输入 → Monaco model → `didChange`（350ms 防抖）→ LSP → `publishDiagnostics` → 编辑器标记与面板
2. **光标**：`onDidChangeCursorPosition` → `$/lean/plainGoal`（250ms 防抖）→ 目标面板
3. **启动**：注册 Service Worker → 分片下载 10 个资产 → 逐个校验 → zstd 解码 → 初始化 LSP → `didOpen`

## 运行时分发（R2 自定义域直连 + 同源网关回退）

约 102 MiB（107 MB）的 Lean 4.36.0 Init 资产放在 R2 桶 `lean4-ide-releases`。
生产主站（`https://criticalthinking.de5.net`）优先通过已绑定的 R2 自定义域
`https://assets.criticalthinking.de5.net/<key>` 匿名 CORS 直连不可变对象（已配置主站 CORS 与 `Range` 预检、
Transform Rule 附加 `Cross-Origin-Resource-Policy: cross-origin` 与不可变 `Cache-Control`、
Cache Rule 开启 `Ignore query string`），使全球健康冷启动的 `/cdn/*` Pages Functions 调用降为 **0**。
同源 `/cdn/<key>` 网关（Pages Functions 通过 `LEAN_ASSETS` binding 读取 R2）完整保留为回退通道、
诊断开关 `?source=cdn` 目标，以及本地开发、`127.0.0.1` 网关和 `*.pages.dev` 预览环境的默认入口。

- **主源**：生产主站由 `src/runtime/asset-sources.mjs` 解析为 R2 自定义域直连（`R2 Direct`，不附带 `?r=`），支持 Range；Service Worker 按 4 MiB 分片并行下载并携带匿名 CORS（`mode: 'cors', credentials: 'omit'`）后组装成同源响应，全程保留 COOP/COEP、`SharedArrayBuffer` 与强制字节数 + SHA-256 校验。
  跨资产共享全局在途请求上限（6 条）；遇到 `429/503` 时按 `Retry-After` 或指数退避 + 抖动等待，
  且**禁止二分拆分**——限流窗口内拆分会把一次失败放大成数十次请求，改为快速失败交由上层换源或统一指数退避重试。
- **回退与按需大陆加速**：直连 R2 失败时自动退回同源 `/cdn/` 网关（R2 binding），再失败则回退同源 `dist/wasm-lean4/` 静态副本。
  魔搭加速不再在每次全局冷启动时无条件探测 `/cdn/_cn-mirror-batch`：`src/sw/cn-mirror.ts` 通过 `resolveCnMirrorPolicy` 仅在
  （1）显式 `?source=mirror`、（2）本会话已因主源失败/超时/卡死升级，或（3）UTC+8 目标圈时区直连 R2 失败/超时/卡死时，
  按需请求 `GET /cdn/_cn-mirror-batch`（核心包）或 `/cdn/<key>?mirror=1`（扩展包），动态获取带签名的阿里云 OSS 二跳地址（`cdn-lfs-*.modelscope.cn`）；
  海外客户端默认零镜像探针，收到 `{ reason: 'non-cn' }` 后在会话内熔断，二跳超时、非 2xx 或校验失败时回到同源 `/cdn/` 网关。清单里的 `fallback`（GitHub Release）仅保留给 Node 构建与探活脚本（`fetch:assets`）使用，
  发版流水线不配置 `RELEASE_TOKEN` 也不会影响线上 R2 直连与 `/cdn/` 网关。
- **版本键**：4.36.0 的对象 key 使用 `config/lean4-runtime.json` 固定的 `wasm-lean4/4.36.0-<cacheKey>/` 前缀；同源 `/cdn/` 回退 URL 仍带 `?r=<cacheKey>` 绕开旧缓存，R2 直连靠不可变路径与边缘 `Ignore query string` 缓存规则避免分片缓存击穿。
  实验性 wasm64（`config/lean4-wasm64-runtime.json`，前缀 `wasm-lean4/4.36.0-wasm64/`）
  共用同一套 R2 直连 + `/cdn/` Pages Function 分发路径，仅在用户手动切换时加载，默认仍是 wasm32。
- **完整性**：清单固定每个资产的字节数与 SHA-256；构建期下载、SW 组装、上传前后分别校验。
- **扩展包分发**：`Std`、`Batteries` 以及 wasm32 按需扩展（`InitReal`、`Teaching Tactics`、`Aesop`、`Plausible`）和 wasm64 `Mathlib 4` 分片均与 Init 共用同一套 R2 直连 + 同源 `/cdn/` 回退链路；超过 2 MiB 的扩展分片在 `src/runtime/runtime-extensions.ts` 中按 2 MiB（`EXTENSION_CHUNK_BYTES`）执行 Range 分片下载并经主线程统一校验与指数退避重试。
- **域名入口**：`criticalthinking.de5.net` 是 Pages 自定义域（唯一用户文档 origin），`assets.criticalthinking.de5.net` 是仅托管静态不可变资产的 R2 自定义域；`*.pages.dev` 仅作预览/回退并走同源 `/cdn/`。

Init 与 wasm 以 zstd（level 19）重新压缩，运行时从 136.45 MiB 降到约 102 MiB；
worker 启动时用 `public/vendor/zstddec.mjs` 的同源 wasm 解码，解压后的字节与上游 gzip 完全一致。
一次完整冷加载约产生 33 个请求：30 个 4 MiB Range 分片（7 个可 Range 资产）+ 3 个整文件请求（清单、入口脚本与索引）。
没有缓存时全部回源，命中缓存后重复访问的成本接近零。

### 运行时缓存的归属

约 102 MiB 的「持久缓存」不在 Service Worker 层：

- `src/sw/sw.ts` 的分片与整文件请求都显式使用 `cache: 'no-store'`，组装成 `ReadableStream` 或内存 `Response` 直接返回页面，不把大资产字节写入 SW 自己的 CacheStorage。
- wasm32 与 wasm64 的运行时缓存均由自研运行时加载器管理（CacheStorage + OPFS `lean-packs-v1/`；
  `src/runtime/runtime-cache.ts` 与 `src/components/lean-panel.ts`），落在 CacheStorage 的 `wasm-idle-assets-v1:<namespace>`；IndexedDB 只存元数据，
  body 缺失时按未命中处理。预算按设备分档：标准 512MiB、低内存 128MiB（`src/site/device.ts`）。
- 实验性 wasm64 由 `src/runtime/lean-wasm64-runtime.ts` 直接写 CacheStorage，命名空间为
  `wasm-idle-assets-v1:wasm64:<cacheKey>`，命中后仍逐资产校验字节数与 SHA-256。
- 清理入口是 `src/runtime/runtime-cache.ts` 的 `clearRuntimeCache`（设置里的「清除运行时缓存」与 `?fresh`），
  只删 `wasm-idle-assets-v1:` 前缀，保留站点偏好。

排查缓存问题时看 `wasm-idle-assets-v1:*`，不要误以为 `sw.js` 缓存了大文件。

访问控制、限流与资产维护的操作方式见 [OPERATIONS](OPERATIONS.md)。

### 实验性 wasm64

- 独立清单 `config/lean4-wasm64-runtime.json`，资产前缀 `wasm-lean4/4.36.0-wasm64/`，
  与 wasm32 共用 `/cdn/` 网关与 R2 桶；默认仍加载 wasm32。
- `src/runtime/lean-wasm64-runtime.ts` 逐资产校验字节数与 SHA-256、解 zstd 并校验解压回执；
  统一经同源 `/cdn/` 网关拉取并由主线程按指数退避重试，单资产下载超时预算默认 60 分钟。
- LSP 由 `src/runtime/lean-wasm64-supervisor.ts` 管理：bootstrap 进程拿 initialize 能力，
  文件进程负责文档；每个进程一个 Worker，stdin 走 SharedArrayBuffer 环形缓冲。
- FileWorker 以退出码 2 请求重启时重放 initialize + didOpen；启动后 15s 内反复退出
  会触发重启风暴保护，避免无限重挂上百 MB 的库。
- wasm64 默认加载 Init，支持按需挂载 `Std / Lean` 与全量 **Mathlib 4**（`mathlib-full`，10,035 模块，按 `import` 依赖闭包分片按需加载；闭包开销与边界见 [Mathlib 4 按需支持表](MATHLIB-SUBSET.md)）；需要独立 `Batteries` 包的课程（wasm64 暂未提供独立 Batteries 扩展按钮）会自动回退 wasm32。
- wasm64 使用独立的内存护栏档位：桌面端（`standard`）守卫上限 8 GiB（低内存/移动端 `low` 维持保守 2.5 GiB）；常规 wasm64（仅 Init / Std）预警 / 软回收 / 硬限阈值为 `80% / 90% / 97%`（空闲 30s 软回收）；启用 Mathlib 时自动收紧至 `75% / 83% / 90%`（空闲 20s 软回收），叠加事前闭包预算拦截、跨浏览器 MEMFS Worker 重建与硬限重型 `import` 归因提示。
- wasm64 扩展包优先落 OPFS 供 Worker 懒读；遇到无痕模式 / 存储配额不足（QuotaExceededError）时停止预落盘，由 Worker 纯内存流式挂载，不再阻断加载。
- 扩展包分片的 zstd 解压、SHA-256 与 OPFS 落盘在浏览器里下沉到 `src/runtime/asset-loader-worker.ts`（由 `src/runtime/asset-loader-pool.ts` 调度 2 个 Worker），主线程只负责下载与进度；无 Worker 时回退到共享的 `src/runtime/asset-loader-core.ts` 主线程路径。
- Service Worker 对同源 `/cdn/` 网关并发执行 4 MiB Range 分片下载，并将组装结果以 `ReadableStream` 交还页面，避免在 SW 内再复制一个大 Blob。
- wasm64 懒读 `mmap` 让原生 MEMFS 先在 Wasm 堆分配目标区间，再把 OPFS 分片直接读进线性内存；`mountLibraries` 用双指针把文件与分片的重叠扫描降到 O(F+C)。

## 目录结构

```
src/
  main.ts                 应用外壳：路由、语言与主题切换
  sw/sw.ts                Range 分片下载 Service Worker（编译为 public/sw.js）
  sw/cdn-range.ts         Range 头解析（与 Pages Functions 共用）
  sw/cn-mirror.ts         中国大陆魔搭 OSS 二跳直连解析（SW 与主线程共用）
  runtime/asset-sources.mjs  资产源解析（Node / SW / Functions 共用）
  runtime/asset-source.ts 页面侧 ?source= 强制源开关
  site/telemetry.ts       启动链路指标与错误上报（sendBeacon）
  site/device.ts          设备分档：缓存预算与自动启动策略
  i18n/                   中英文字典与文案读取
  site/theme.ts           亮/暗/跟随系统
  views/                  落地页、课程页、编辑器页
  components/             可复用的 Lean 编辑器面板
  lean/lean-language.ts   Lean 语法高亮与语言配置
functions/
  cdn/[[path]].ts         同源 R2 网关（Range / 206 / 白名单）
  api/telemetry.ts        运行指标接收端（校验后写日志 / Analytics Engine）
public/
  wasm-lean4/             同源静态兜底副本（构建时下载/重压，不入库）
  vendor/zstddec.mjs      同源 zstd wasm 解码器（worker 动态加载）
  _routes.json            仅 /cdn/* 与 /api/telemetry 走 Functions
config/
  lean4-runtime.json        wasm32 资产清单、字节数/SHA-256、主源与可选归档参考、缓存键
  lean4-wasm64-runtime.json 实验性 wasm64 资产清单（与 wasm32 共用 /cdn/ 与 R2 桶）
scripts/                  资产下载/上传、LSP 补丁、清单与产物校验、线上冒烟
wrangler.toml             Pages 项目配置与 R2 binding
```

仓库不保留生成的 JS 产物：`src/sw/sw.ts` 由 `pnpm run build:sw` 编译成 `public/sw.js`（不入库）；
`sitemap.xml` 与 `robots.txt` 也只在构建时由 `scripts/generate-seo.mjs` 写入 `dist/`，
sitemap 路由来自 `src/site/seo.ts` 的 `sitemapRoutes`（从 `allStaticRoutes` 过滤掉 `gameLevel`
与 `notFound`），课程数据源仍是 `src/i18n/*.ts`；`scripts/prerender.mjs` 同时输出
`dist/404.html`，并为课程与挑战页注入 `LearningResource` + `BreadcrumbList` JSON-LD。
仓库采用双清单结构：`config/lean4-runtime.json` 登记默认 wasm32 运行时（`assets` 为启动必需的 Init，`extensions`
含 `Std`、`Batteries` 以及按需扩展 `InitReal`、`Teaching Tactics`、`Aesop`、`Plausible`），
`config/lean4-wasm64-runtime.json` 登记实验性 wasm64 运行时与全量按需 Mathlib 4（`mathlib-full`）。
