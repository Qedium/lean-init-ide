import path from 'node:path';

const runtimeWorker = path.join('lean4', 'runtime-worker.js');
const leanWorker = path.join('lean4', 'worker.js');

/**
 * wasm32 线性内存遥测：
 * - runtime-worker 跟踪 wasmMemory 字节数并在 ready / stdio write 时上报；
 * - worker 记录 processWasmMemory、在 dispose 时置空防 1 GiB SAB 泄漏；
 * - worker 在进入 queued 串口链前直通响应 pollMemory。
 */
export const TELEMETRY_PATCHES = [
  {
    id: 'runtime-worker:wasm-memory-tracker',
    file: runtimeWorker,
    label: 'extract wasmMemory and reportMemory tracker',
    anchors: ['const { default: createLean } = await import(/* @vite-ignore */ data.glueUrl);'],
    from: `\t\tconst { default: createLean } = await import(/* @vite-ignore */ data.glueUrl);
\t\tconst lean = await createLean({
\t\t\tnoInitialRun: true,
\t\t\tonExit,
\t\t\tlspProcessExit: onExit,
\t\t\tlspStdin: data.stdin,
\t\t\twasmMemory: new WebAssembly.Memory({
\t\t\t\tinitial: 4096,
\t\t\t\tmaximum: data.maxMemoryBytes / 65536,
\t\t\t\tshared: true
\t\t\t}),`,
    to: `\t\tconst wasmMemory = new WebAssembly.Memory({
\t\t\tinitial: 4096,
\t\t\tmaximum: data.maxMemoryBytes / 65536,
\t\t\tshared: true
\t\t});
\t\tlet lastMemoryBytes = wasmMemory.buffer.byteLength;
\t\tconst reportMemory = () => {
\t\t\tconst bytes = wasmMemory.buffer.byteLength;
\t\t\tif (bytes !== lastMemoryBytes) {
\t\t\t\tlastMemoryBytes = bytes;
\t\t\t\tself.postMessage({ memoryBytes: bytes });
\t\t\t}
\t\t};
\t\tconst { default: createLean } = await import(/* @vite-ignore */ data.glueUrl);
\t\tconst lean = await createLean({
\t\t\tnoInitialRun: true,
\t\t\tonExit,
\t\t\tlspProcessExit: onExit,
\t\t\tlspStdin: data.stdin,
\t\t\twasmMemory,`,
    postAnchors: ['const reportMemory = () =>', 'self.postMessage({ memoryBytes: bytes });'],
  },
  {
    id: 'runtime-worker:report-memory-on-write',
    file: runtimeWorker,
    label: 'reportMemory on stdio write',
    anchors: ['stream.stream_ops = {'],
    from: `\t\t\t\twrite(_stream, buffer, offset, length) {
\t\t\t\t\tif (length)`,
    to: `\t\t\t\twrite(_stream, buffer, offset, length) {
\t\t\t\t\treportMemory();
\t\t\t\t\tif (length)`,
    postAnchors: ['reportMemory();'],
  },
  {
    id: 'runtime-worker:expose-memory-on-ready',
    file: runtimeWorker,
    label: 'expose memoryBytes and wasmMemory on ready',
    anchors: ["lean.FS.chdir('/workspace');"],
    from: `\t\tlean.FS.chdir('/workspace');
\t\tself.postMessage({ ready: true });`,
    to: `\t\tlean.FS.chdir('/workspace');
\t\tlastMemoryBytes = wasmMemory.buffer.byteLength;
\t\tself.postMessage({ ready: true, memoryBytes: lastMemoryBytes, wasmMemory });`,
    postAnchors: ['self.postMessage({ ready: true, memoryBytes: lastMemoryBytes, wasmMemory });'],
  },
  {
    id: 'worker:process-memory-slot',
    file: leanWorker,
    label: 'processWasmMemory slot in startProcess',
    anchors: ['function startProcess(args, pool, output, exit)'],
    from: `    let disposed = false;
    const pthreads = new Map();
    let startupTimer;`,
    to: `    let disposed = false;
    const pthreads = new Map();
    let startupTimer;
    let processWasmMemory;`,
    postAnchors: ['let processWasmMemory;'],
  },
  {
    id: 'worker:relay-memory',
    file: leanWorker,
    label: 'relay wasmMemory and memoryBytes to host',
    anchors: ['else if (data.stdout)'],
    from: `            else if (data.ready) {
                clearTimeout(startupTimer);
                resolve();
            }
            else if (data.stdout)`,
    to: `            else if (data.ready) {
                clearTimeout(startupTimer);
                if (data.wasmMemory)
                    processWasmMemory = data.wasmMemory;
                if (typeof data.memoryBytes === 'number')
                    scope.postMessage({ memoryBytes: data.memoryBytes });
                resolve();
            }
            else if (typeof data.memoryBytes === 'number')
                scope.postMessage({ memoryBytes: data.memoryBytes });
            else if (data.stdout)`,
    postAnchors: [
      'processWasmMemory = data.wasmMemory;',
      'scope.postMessage({ memoryBytes: data.memoryBytes });',
    ],
  },
  {
    id: 'worker:sample-memory-method',
    file: leanWorker,
    label: 'expose sampleMemoryBytes on process handle',
    anchors: ['const process = {'],
    from: `    const process = {
        ready,
        send: (message) => {`,
    to: `    const process = {
        ready,
        sampleMemoryBytes: () => processWasmMemory?.buffer.byteLength ?? null,
        send: (message) => {`,
    postAnchors: ['sampleMemoryBytes: () => processWasmMemory?.buffer.byteLength ?? null'],
  },
  {
    id: 'worker:clear-memory-on-dispose',
    file: leanWorker,
    label: 'clear processWasmMemory on dispose to prevent 1 GiB SAB leak',
    anchors: ['for (const pthread of pthreads.values())'],
    from: `            stdin.close();
            for (const pthread of pthreads.values())`,
    to: `            stdin.close();
            processWasmMemory = undefined;
            for (const pthread of pthreads.values())`,
    postAnchors: ['processWasmMemory = undefined;'],
  },
  {
    id: 'worker:poll-memory-handler',
    file: leanWorker,
    label: 'non-blocking pollMemory handler ahead of queued chain',
    anchors: ['scope.onmessage = ({ data }) => {'],
    from: `    if (data?.type === 'lean-worker-event') {
        const worker = ownedWorkers.get(data.id);
        if (data.error)
            worker?.onerror?.({ message: data.error, preventDefault() { } });
        else
            worker?.onmessage?.({ data: data.data });
        return;
    }
    queued = queued`,
    to: `    if (data?.type === 'lean-worker-event') {
        const worker = ownedWorkers.get(data.id);
        if (data.error)
            worker?.onerror?.({ message: data.error, preventDefault() { } });
        else
            worker?.onmessage?.({ data: data.data });
        return;
    }
    if (data?.type === 'pollMemory') {
        const memoryBytes = fileProcess?.sampleMemoryBytes?.() ?? null;
        scope.postMessage({ type: 'memorySample', id: data.id, memoryBytes });
        return;
    }
    queued = queued`,
    postAnchors: ["data?.type === 'pollMemory'", "type: 'memorySample'"],
  },
];
