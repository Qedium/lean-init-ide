import path from 'node:path';

const assetsFile = path.join('lean4', 'assets.js');
const languageServerFile = path.join('lean4', 'language-server.js');
const typesFile = path.join('types.d.ts');

/**
 * 资产预检并发（3 -> 6）、热启动 skipAssets 过滤，以及 language-server / types 扩展包选项透传。
 */
export const ASSETS_AND_TRANSPORT_PATCHES = [
  {
    id: 'assets:skip-and-concurrency',
    file: assetsFile,
    label: 'maxConcurrentDownloads 3 -> 6 + skipAssets for OPFS/code-cached wasm32 assets',
    anchors: [
      'export async function preflightLean4RuntimeAssets(baseUrl, options)',
      'LEAN4_RUNTIME_MANIFEST',
    ],
    from: `    const loaded = new Map();
    const total = assets.reduce((sum, [, asset]) => sum + asset.bytes, 0);
    const result = await preflightRuntimeAssets({
        manifest: LEAN4_RUNTIME_MANIFEST,
        runtimeId: 'LEAN4',
        rootUrl: baseUrl,
        assetUrls: Object.fromEntries(assets.map(([name, asset]) => [name, new URL(\`\${name}?v=\${asset.sha256}\`, baseUrl)])),
        limits: options.limits,
        persistentCache: options.persistentCache,
        signal: options.signal,
        fetch: options.fetch,
        redirect: 'error',
        requireExactResponseUrl: true,
        maxConcurrentDownloads: 3,
        maxTotalDeliveryBytes: total,
        reportProgress(progress) {
            loaded.set(progress.assetKey, progress.loadedBytes);
            options.reportProgress?.(0.04 + (0.13 * [...loaded.values()].reduce((a, b) => a + b, 0)) / total, \`Downloading Lean 4 \${progress.assetKey}\`);
        }
    });`,
    to: `    const skip = options.skipAssets instanceof Set ? options.skipAssets : new Set();
    const activeAssets = assets.filter(([name]) => !skip.has(name));
    if (activeAssets.length === 0) {
        return Object.freeze({
            fingerprint: profile.assets['producer-receipt.json'].sha256
        });
    }
    const baseRuntime = LEAN4_RUNTIME_MANIFEST.runtimes[0];
    const filteredManifest = skip.size === 0
        ? LEAN4_RUNTIME_MANIFEST
        : {
            ...LEAN4_RUNTIME_MANIFEST,
            runtimes: [
                {
                    ...baseRuntime,
                    assets: baseRuntime.assets.filter((asset) => !skip.has(asset.key))
                }
            ]
        };
    const loaded = new Map();
    const total = activeAssets.reduce((sum, [, asset]) => sum + asset.bytes, 0) || 1;
    const result = await preflightRuntimeAssets({
        manifest: filteredManifest,
        runtimeId: 'LEAN4',
        rootUrl: baseUrl,
        assetUrls: Object.fromEntries(activeAssets.map(([name, asset]) => [name, new URL(\`\${name}?v=\${asset.sha256}\`, baseUrl)])),
        limits: options.limits,
        persistentCache: options.persistentCache,
        signal: options.signal,
        fetch: options.fetch,
        redirect: 'error',
        requireExactResponseUrl: true,
        maxConcurrentDownloads: 6,
        maxTotalDeliveryBytes: total,
        reportProgress(progress) {
            loaded.set(progress.assetKey, progress.loadedBytes);
            options.reportProgress?.(0.04 + (0.13 * [...loaded.values()].reduce((a, b) => a + b, 0)) / total, \`Downloading Lean 4 \${progress.assetKey}\`);
        }
    });`,
    postAnchors: ['maxConcurrentDownloads: 6', 'options.skipAssets instanceof Set'],
  },
  {
    id: 'language-server:forward-extensions',
    file: languageServerFile,
    label: 'forward extensionPacks and extensionOpfsPacks to worker',
    anchors: ['export async function getLean4LanguageServer(options)'],
    from: `            initOptions: {
                baseUrl: config.baseUrl,
                maxMemoryBytes,`,
    to: `            initOptions: {
                baseUrl: config.baseUrl,
                maxMemoryBytes,
                extensionPacks: host?.lean4?.extensionPacks,
                extensionOpfsPacks: host?.lean4?.extensionOpfsPacks,`,
    postAnchors: [
      'extensionPacks: host?.lean4?.extensionPacks',
      'extensionOpfsPacks: host?.lean4?.extensionOpfsPacks',
    ],
  },
  {
    id: 'types:extension-options',
    file: typesFile,
    label: 'extensionPacks and extensionOpfsPacks option types',
    anchors: ['export interface EditorLanguageServerRuntimeOptions'],
    from: `    lean4?: {
        baseUrl?: string;
        /** Per-document shared Wasm memory ceiling; defaults to 1 GiB. */
        maxMemoryBytes?: number;
    };`,
    to: `    lean4?: {
        baseUrl?: string;
        /** Per-document shared Wasm memory ceiling; defaults to 1 GiB. */
        maxMemoryBytes?: number;
        /** Extra verified library packs (logicalName -> compressed bytes) mounted with Init. */
        extensionPacks?: Record<string, ArrayBufferLike>;
        /** OPFS pack references mounted lazily without SharedArrayBuffer copies. */
        extensionOpfsPacks?: Record<string, { __opfsPack: true; dir: string; fileName: string; bytes: number }>;
    };`,
    postAnchors: ['extensionPacks?: Record<string, ArrayBufferLike>', 'extensionOpfsPacks?:'],
  },
];
