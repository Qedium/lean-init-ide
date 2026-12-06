import path from 'node:path';

const leanWorker = path.join('lean4', 'worker.js');

/**
 * Worker 进程生命周期：模块槽位、--server 跳过库传输、pthread 池 64 -> 16、
 * cachedInitResult 短路 initialize、以及 shutdown / fail 释放数百 MiB 引用。
 */
export const WORKER_LIFECYCLE_PATCHES = [
  {
    id: 'worker:module-slots',
    file: leanWorker,
    label: 'zstdDecoder and cachedInitResult module slots',
    anchors: ['let wasmModule;', "let glueText = '';"],
    from: 'let library;',
    to: 'let zstdDecoder;\nlet cachedInitResult;\nlet library;',
    postAnchors: ['let zstdDecoder;', 'let cachedInitResult;'],
  },
  {
    id: 'worker:bootstrap-skip-library',
    file: leanWorker,
    label: 'worker skip library payload for --server bootstrap',
    anchors: ['function startProcess(args, pool, output, exit)'],
    from: `    worker.postMessage({
        args,
        stdin: stdin.descriptor,
        library,
        wasmModule,
        glueUrl,
        maxMemoryBytes
    });`,
    to: `    const isBootstrap = Array.isArray(args) && args.includes('--server');
    worker.postMessage({
        args,
        stdin: stdin.descriptor,
        library: isBootstrap ? null : library,
        wasmModule,
        glueUrl,
        maxMemoryBytes
    });`,
    postAnchors: [
      "const isBootstrap = Array.isArray(args) && args.includes('--server');",
      'library: isBootstrap ? null : library,',
    ],
  },
  {
    id: 'worker:pthread-pool-16',
    file: leanWorker,
    label: 'lean file pthread pool 64 -> 16 (safe lower bound for diagnostics)',
    anchors: ['async function openDocument(document)'],
    from: "startProcess(['-j4', '--worker', document.uri], 64,",
    to: "startProcess(['-j4', '--worker', document.uri], 16,",
    postAnchors: ["startProcess(['-j4', '--worker', document.uri], 16,"],
  },
  {
    id: 'worker:cached-initialize',
    file: leanWorker,
    label: 'B4: reply initialize from cached capabilities when bootstrap skipped',
    anchors: ['async function handle(message)'],
    from: `        case 'initialize':
            if (!bootstrap || initializeParams)
                throw new Error('Lean LSP is already initialized.');
            initializeParams = message.params;
            initializeId = message.id;
            bootstrap.send(message);
            return;`,
    to: `        case 'initialize':
            if (initializeParams)
                throw new Error('Lean LSP is already initialized.');
            if (cachedInitResult && !bootstrap) {
                initializeParams = message.params;
                initialized = true;
                send({
                    jsonrpc: '2.0',
                    ...(message.id !== undefined ? { id: message.id } : {}),
                    result: cachedInitResult
                });
                return;
            }
            if (!bootstrap)
                throw new Error('Lean LSP is already initialized.');
            initializeParams = message.params;
            initializeId = message.id;
            bootstrap.send(message);
            return;`,
    postAnchors: ['if (cachedInitResult && !bootstrap)', 'result: cachedInitResult'],
  },
  {
    id: 'worker:shutdown-release',
    file: leanWorker,
    label: 'release library, wasmModule, cachedInitResult, glueText on shutdown',
    anchors: ["case 'shutdown':", "cancelPending('Lean LSP shut down.', true);"],
    from: `        case 'shutdown':
            generation++;
            fileProcess?.dispose();
            bootstrap?.dispose();
            fileProcess = bootstrap = undefined;`,
    to: `        case 'shutdown':
            generation++;
            fileProcess?.dispose();
            bootstrap?.dispose();
            fileProcess = bootstrap = undefined;
            library = wasmModule = undefined;
            cachedInitResult = undefined;
            glueText = '';`,
    postAnchors: ['library = wasmModule = undefined;', 'cachedInitResult = undefined;'],
  },
  {
    id: 'worker:fail-release',
    file: leanWorker,
    label: 'release library, wasmModule, cachedInitResult, glueText on fail',
    anchors: ['function fail(cause)', 'active = undefined;'],
    from: `    bootstrap?.dispose();
    fileProcess?.dispose();
    bootstrap = fileProcess = undefined;`,
    to: `    bootstrap?.dispose();
    fileProcess?.dispose();
    bootstrap = fileProcess = undefined;
    library = wasmModule = undefined;
    cachedInitResult = undefined;
    glueText = '';`,
    postAnchors: ['library = wasmModule = undefined;', 'cachedInitResult = undefined;'],
  },
];
