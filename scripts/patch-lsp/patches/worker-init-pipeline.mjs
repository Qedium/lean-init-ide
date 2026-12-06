import path from 'node:path';

const leanWorker = path.join('lean4', 'worker.js');

/**
 * Worker init() 管线：
 * - B1+B3+B4: pre-preflight OPFS 探测、lean-wasm32-code-v1 原始 wasm 缓存与 capabilities 缓存；
 * - 同源 /vendor/zstddec.mjs 解码 zstd 资产并释放 zstdDecoder Wasm 堆；
 * - .pack 落盘 OPFS + 解压后立刻释放压缩态 payload[name]；
 * - 透传 extensionPacks (零拷贝 SAB) 与 extensionOpfsPacks；
 * - 命中 cachedInitResult 时跳过 throwaway --server bootstrap。
 */
export const WORKER_INIT_PIPELINE_PATCHES = [
  {
    id: 'worker:pre-preflight-cache',
    file: leanWorker,
    label: 'B1+B3+B4: pre-preflight OPFS, raw wasm cache, and init caps lookup',
    anchors: ['async function init(data)', 'preflightLean4RuntimeAssets(data.options.baseUrl'],
    from: `    const payload = await preflightLean4RuntimeAssets(data.options.baseUrl, {
        limits,
        persistentCache: data.persistentAssets?.persistentCache,
        reportProgress: (loaded, stage) => scope.postMessage({ type: 'progress', stage, loaded, total: 1 })
    });
    library = {};
    for (const [name, receipt] of Object.entries(profile.assets)) {
        const delivered = payload[name];`,
    to: `    library = {};
    cachedInitResult = undefined;
    let opfsInitDir;
    const skipAssets = new Set();
    try {
        if (navigator?.storage?.getDirectory) {
            const root = await navigator.storage.getDirectory();
            const packRoot = await root.getDirectoryHandle('lean-packs-v1', { create: true });
            opfsInitDir = await packRoot.getDirectoryHandle('wasm32', { create: true });
        }
    } catch {
        opfsInitDir = undefined;
    }
    if (opfsInitDir) {
        for (const [name, receipt] of Object.entries(profile.assets)) {
            const logicalName = 'logicalName' in receipt ? receipt.logicalName : name;
            if (!logicalName.endsWith('.pack'))
                continue;
            const expectedBytes = receipt.uncompressed?.bytes ?? receipt.bytes;
            const hashTag = (receipt.uncompressed?.sha256 ?? receipt.sha256).slice(0, 16);
            const fileName = \`\${logicalName.replace(/[^A-Za-z0-9._-]/g, '_')}.\${hashTag}.bin\`;
            try {
                const fh = await opfsInitDir.getFileHandle(fileName);
                const file = await fh.getFile();
                if (file.size === expectedBytes) {
                    library[logicalName] = { __opfsPack: true, dir: 'wasm32', fileName, bytes: expectedBytes };
                    skipAssets.add(name);
                }
            } catch {
                // 未命中 OPFS，后续按正常下载流程拉取并落盘。
            }
        }
    }
    const wasmEntry = Object.entries(profile.assets).find(([n, r]) => ('logicalName' in r ? r.logicalName : n) === 'lean.wasm');
    const wasmKey = wasmEntry?.[0];
    const wasmReceipt = wasmEntry?.[1];
    const wasmRawSha = wasmReceipt?.uncompressed?.sha256 ?? wasmReceipt?.sha256;
    const wasmRawBytes = wasmReceipt?.uncompressed?.bytes ?? wasmReceipt?.bytes;
    let wasmCodeCache;
    const wasmCodeUrl = wasmRawSha ? new URL(\`/wasm-lean4/lean.wasm?sha256=\${wasmRawSha}\`, self.location.origin).href : undefined;
    const initCapsUrl = wasmRawSha ? new URL(\`/wasm-lean4/init-caps.json?sha256=\${wasmRawSha}\`, self.location.origin).href : undefined;
    if (typeof caches !== 'undefined' && wasmCodeUrl && wasmKey && wasmRawBytes !== undefined) {
        try {
            wasmCodeCache = await caches.open('lean-wasm32-code-v1');
            for (const req of await wasmCodeCache.keys()) {
                if (req.url !== wasmCodeUrl && req.url !== initCapsUrl)
                    await wasmCodeCache.delete(req);
            }
            const cachedWasm = await wasmCodeCache.match(wasmCodeUrl);
            if (cachedWasm) {
                const ct = cachedWasm.headers.get('content-type') ?? '';
                const cl = Number(cachedWasm.headers.get('content-length') ?? 0);
                if (ct.includes('application/wasm') && cl === wasmRawBytes) {
                    const fallbackResp = cachedWasm.clone();
                    let compiled;
                    if (typeof WebAssembly.compileStreaming === 'function') {
                        try {
                            compiled = await WebAssembly.compileStreaming(cachedWasm);
                        } catch { }
                    }
                    if (!compiled) {
                        const buf = await fallbackResp.arrayBuffer();
                        if (buf.byteLength === wasmRawBytes)
                            compiled = await WebAssembly.compile(buf);
                    }
                    if (compiled) {
                        wasmModule = compiled;
                        skipAssets.add(wasmKey);
                    }
                }
                if (!wasmModule)
                    await wasmCodeCache.delete(wasmCodeUrl);
            }
            if (initCapsUrl) {
                const cachedCaps = await wasmCodeCache.match(initCapsUrl);
                if (cachedCaps) {
                    const parsed = await cachedCaps.json().catch(() => undefined);
                    if (parsed && typeof parsed === 'object' && parsed.capabilities && typeof parsed.capabilities === 'object')
                        cachedInitResult = parsed;
                    else
                        await wasmCodeCache.delete(initCapsUrl);
                }
            }
        } catch {
            // CacheStorage / compileStreaming 异常时回退冷启动。
        }
    }
    const payload = { ...(await preflightLean4RuntimeAssets(data.options.baseUrl, {
        limits,
        skipAssets,
        persistentCache: data.persistentAssets?.persistentCache,
        reportProgress: (loaded, stage) => scope.postMessage({ type: 'progress', stage, loaded, total: 1 })
    })) };
    for (const [name, receipt] of Object.entries(profile.assets)) {
        if (skipAssets.has(name))
            continue;
        const delivered = payload[name];`,
    postAnchors: [
      "caches.open('lean-wasm32-code-v1')",
      'skipAssets.add(name)',
      '/wasm-lean4/init-caps.json?sha256=',
    ],
  },
  {
    id: 'worker:zstd-decode',
    file: leanWorker,
    label: 'zstd asset decoding via same-origin /vendor/zstddec.mjs',
    anchors: ["new DecompressionStream('gzip')"],
    from: "        if ('encoding' in receipt && receipt.encoding === 'gzip') {",
    to: `        if ('encoding' in receipt && receipt.encoding === 'zstd') {
            if (!zstdDecoder) {
                const zstdDecoderUrl = new URL('/vendor/zstddec.mjs', self.location.origin).href;
                const { ZSTDDecoder } = await import(/* @vite-ignore */ zstdDecoderUrl);
                zstdDecoder = new ZSTDDecoder();
                await zstdDecoder.init();
            }
            bytes = zstdDecoder.decode(new Uint8Array(delivered), receipt.uncompressed.bytes);
            if (bytes.length !== receipt.uncompressed.bytes ||
                hex(await crypto.subtle.digest('SHA-256', bytes)) !==
                    receipt.uncompressed.sha256)
                throw new Error(\`Lean \${name} decoded receipt mismatch.\`);
        }
        else if ('encoding' in receipt && receipt.encoding === 'gzip') {`,
    postAnchors: [
      "receipt.encoding === 'zstd'",
      "new URL('/vendor/zstddec.mjs', self.location.origin).href",
    ],
  },
  {
    id: 'worker:wasm-code-cache',
    file: leanWorker,
    label: 'B3: persist raw application/wasm and pre-warm compileStreaming',
    anchors: ["else if (name === 'lean.mjs')"],
    from: `        if (logicalName === 'lean.wasm')
            wasmModule = await WebAssembly.compile(new Uint8Array(bytes));`,
    to: `        if (logicalName === 'lean.wasm') {
            const rawBytes = new Uint8Array(bytes);
            if (wasmCodeCache && wasmCodeUrl) {
                try {
                    await wasmCodeCache.put(wasmCodeUrl, new Response(rawBytes, {
                        headers: {
                            'Content-Type': 'application/wasm',
                            'Content-Length': String(rawBytes.byteLength)
                        }
                    }));
                    if (typeof WebAssembly.compileStreaming === 'function') {
                        const stored = await wasmCodeCache.match(wasmCodeUrl);
                        if (stored) {
                            try {
                                wasmModule = await WebAssembly.compileStreaming(stored);
                            } catch { }
                        }
                    }
                } catch { }
            }
            if (!wasmModule)
                wasmModule = await WebAssembly.compile(rawBytes);
        }`,
    postAnchors: ["'Content-Type': 'application/wasm'", 'WebAssembly.compileStreaming(stored)'],
  },
  {
    id: 'worker:opfs-pack-and-extensions',
    file: leanWorker,
    label:
      'OPFS pack persistence, payload/zstdDecoder release, and extensionPacks/extensionOpfsPacks mount',
    anchors: ["name === 'lean-init.index.json' || logicalName.endsWith('.pack')"],
    from: `        else if (name === 'lean-init.index.json' || logicalName.endsWith('.pack')) {
            const shared = new Uint8Array(new SharedArrayBuffer(bytes.length));
            shared.set(bytes);
            library[logicalName] = shared;
        }
    }`,
    to: `        else if (name === 'lean-init.index.json' || logicalName.endsWith('.pack')) {
            let storedInOpfs = false;
            if (opfsInitDir && logicalName.endsWith('.pack')) {
                try {
                    const hashTag = (receipt.uncompressed?.sha256 ?? receipt.sha256).slice(0, 16);
                    const fileName = \`\${logicalName.replace(/[^A-Za-z0-9._-]/g, '_')}.\${hashTag}.bin\`;
                    const fh = await opfsInitDir.getFileHandle(fileName, { create: true });
                    if (typeof fh.createSyncAccessHandle === 'function') {
                        const sh = await fh.createSyncAccessHandle();
                        try {
                            if (sh.getSize() !== bytes.length) {
                                sh.truncate(0);
                                const view = new Uint8Array(bytes);
                                let off = 0;
                                while (off < view.length) off += sh.write(view.subarray(off), { at: off });
                                sh.flush();
                            }
                        } finally {
                            sh.close();
                        }
                        library[logicalName] = { __opfsPack: true, dir: 'wasm32', fileName, bytes: bytes.length };
                        storedInOpfs = true;
                    }
                } catch {
                    storedInOpfs = false;
                }
            }
            if (!storedInOpfs) {
                const shared = new Uint8Array(new SharedArrayBuffer(bytes.length));
                shared.set(bytes);
                library[logicalName] = shared;
            }
        }
        delete payload[name];
    }
    zstdDecoder = undefined;
    for (const [name, buffer] of Object.entries(data.options.extensionPacks ?? {})) {
        if (typeof SharedArrayBuffer === 'function' && buffer instanceof SharedArrayBuffer) {
            library[name] = new Uint8Array(buffer);
        } else {
            const bytes = new Uint8Array(buffer);
            const shared = new Uint8Array(new SharedArrayBuffer(bytes.length));
            shared.set(bytes);
            library[name] = shared;
        }
    }
    for (const [name, ref] of Object.entries(data.options.extensionOpfsPacks ?? {})) {
        if (ref && ref.__opfsPack === true)
            library[name] = ref;
    }`,
    postAnchors: [
      'delete payload[name];',
      'zstdDecoder = undefined;',
      'data.options.extensionOpfsPacks ?? {}',
    ],
  },
  {
    id: 'worker:skip-bootstrap-when-cached',
    file: leanWorker,
    label: 'B4: skip throwaway --server bootstrap when init capabilities cached',
    anchors: ["startProcess(['-j2', '--server'], 8,"],
    from: `    bootstrap = startProcess(['-j2', '--server'], 8, (message) => {
        if (!message.method && message.id === initializeId && message.result) {
            // These capabilities belong to the native project watchdog, not the FileWorker.
            const capabilities = { ...message.result.capabilities };
            for (const key of [
                'referencesProvider',
                'renameProvider',
                'callHierarchyProvider',
                'workspaceSymbolProvider'
            ])
                delete capabilities[key];
            delete capabilities.experimental;
            initialized = true;
            send({ ...message, result: { ...message.result, capabilities } });
            bootstrap?.dispose();
            bootstrap = undefined;
        }
        else
            send(message);
    }, (code) => fail(\`Lean initialization process exited with code \${code}.\`));
    await bootstrap.ready;`,
    to: `    if (!cachedInitResult) {
        bootstrap = startProcess(['-j2', '--server'], 8, (message) => {
            if (!message.method && message.id === initializeId && message.result) {
                // These capabilities belong to the native project watchdog, not the FileWorker.
                const capabilities = { ...message.result.capabilities };
                for (const key of [
                    'referencesProvider',
                    'renameProvider',
                    'callHierarchyProvider',
                    'workspaceSymbolProvider'
                ])
                    delete capabilities[key];
                delete capabilities.experimental;
                const filteredResult = { ...message.result, capabilities };
                initialized = true;
                if (wasmCodeCache && initCapsUrl) {
                    void wasmCodeCache.put(initCapsUrl, new Response(JSON.stringify(filteredResult), {
                        headers: { 'Content-Type': 'application/json' }
                    })).catch(() => { });
                }
                send({ ...message, result: filteredResult });
                bootstrap?.dispose();
                bootstrap = undefined;
            }
            else
                send(message);
        }, (code) => fail(\`Lean initialization process exited with code \${code}.\`));
        await bootstrap.ready;
    }`,
    postAnchors: ['if (!cachedInitResult)', 'wasmCodeCache.put(initCapsUrl'],
  },
];
