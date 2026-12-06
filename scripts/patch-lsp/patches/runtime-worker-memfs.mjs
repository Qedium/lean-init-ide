import path from 'node:path';

const runtimeWorker = path.join('lean4', 'runtime-worker.js');

/**
 * Runtime Worker MEMFS 补丁：
 * - 多库解包（Init / Std / Batteries）支持；
 * - OPFS SyncAccessHandle 句柄追踪与 exit/error 清理；
 * - --server 跳过库挂载 + OPFS 0 字节懒读 MEMFS（read/mmap）+ canOwn + data.library 置空。
 */
export const RUNTIME_WORKER_MEMFS_PATCHES = [
  {
    id: 'runtime-worker:multi-library-unpack',
    file: runtimeWorker,
    label: 'multi-library unpacking (Init/Std/Batteries)',
    anchors: ['function unpackLibrary(payload)'],
    from: `function unpackLibrary(payload) {
	const index = JSON.parse(
		new TextDecoder().decode(new Uint8Array(payload['lean-init.index.json']))
	);
	const chunks = index.chunks.map((chunk) => {
		const bytes = payload[chunk.path.replace(/\\.gz$/, '')];
		if (!(bytes instanceof Uint8Array) || bytes.byteLength !== chunk.uncompressedBytes)
			throw new Error(\`Lean library chunk \${chunk.path} is missing.\`);
		return { ...chunk, bytes };
	});
	const files = [];
	for (const file of index.files) {
		if (!/^Init(\\/[A-Za-z0-9_]+)*\\.(olean(\\.server|\\.private)?|ir(\\.sig)?)$/.test(file.path))
			throw new Error(\`Lean library entry \${file.path} is invalid.\`);
		const parts = [];
		for (const chunk of chunks) {
			const start = Math.max(file.offset, chunk.offset);
			const end = Math.min(file.offset + file.bytes, chunk.offset + chunk.uncompressedBytes);
			if (start < end)
				parts.push(chunk.bytes.subarray(start - chunk.offset, end - chunk.offset));
		}
		let bytes = parts[0] || new Uint8Array();
		if (parts.length > 1) {
			bytes = new Uint8Array(file.bytes);
			let offset = 0;
			for (const part of parts) {
				bytes.set(part, offset);
				offset += part.byteLength;
			}
		}
		if (bytes.byteLength !== file.bytes)
			throw new Error(\`Lean library entry \${file.path} is truncated.\`);
		files.push({ path: file.path, bytes });
	}
	return files;
}`,
    to: `function unpackLibrary(payload) {
	const indexPaths = Object.keys(payload)
		.filter((name) => name.endsWith('.index.json'))
		.sort();
	if (!indexPaths.includes('lean-init.index.json'))
		throw new Error('Lean library index is missing.');
	const files = [];
	for (const indexPath of indexPaths) {
		const index = JSON.parse(
			new TextDecoder().decode(new Uint8Array(payload[indexPath]))
		);
		const chunks = index.chunks.map((chunk) => {
			const bytes = payload[chunk.path.replace(/\\.gz(\\.bin)?$/, '')];
			if (!(bytes instanceof Uint8Array) || bytes.byteLength !== chunk.uncompressedBytes)
				throw new Error(\`Lean library chunk \${chunk.path} is missing.\`);
			return { ...chunk, bytes };
		});
		for (const file of index.files) {
			if (!/^(Init|Std|Batteries)(\\/[A-Za-z0-9_]+)*\\.(olean(\\.server|\\.private)?|ir(\\.sig)?)$/.test(file.path))
				throw new Error(\`Lean library entry \${file.path} is invalid.\`);
			const parts = [];
			for (const chunk of chunks) {
				const start = Math.max(file.offset, chunk.offset);
				const end = Math.min(file.offset + file.bytes, chunk.offset + chunk.uncompressedBytes);
				if (start < end)
					parts.push(chunk.bytes.subarray(start - chunk.offset, end - chunk.offset));
			}
			let bytes = parts[0] || new Uint8Array();
			if (parts.length > 1) {
				bytes = new Uint8Array(file.bytes);
				let offset = 0;
				for (const part of parts) {
					bytes.set(part, offset);
					offset += part.byteLength;
				}
			}
			if (bytes.byteLength !== file.bytes)
				throw new Error(\`Lean library entry \${file.path} is truncated.\`);
			files.push({ path: file.path, bytes });
		}
	}
	return files;
}`,
    postAnchors: ['Init|Std|Batteries', "indexPaths.includes('lean-init.index.json')"],
  },
  {
    id: 'runtime-worker:opfs-reader-on-exit',
    file: runtimeWorker,
    label: 'track and close OPFS sync handles on exit',
    anchors: ['self.onmessage = async ({ data }) => {'],
    from: `\ttry {
\t\tlet exited = false;
\t\tconst onExit = (code) => {
\t\t\tif (!exited) {
\t\t\t\texited = true;
\t\t\t\tself.postMessage({ exit: code });
\t\t\t}
\t\t};`,
    to: `\tconst openedReaders = [];
\tconst closeReaders = () => {
\t\tfor (const reader of openedReaders) {
\t\t\ttry { reader.close(); } catch {}
\t\t}
\t\topenedReaders.length = 0;
\t};
\ttry {
\t\tlet exited = false;
\t\tconst onExit = (code) => {
\t\t\tcloseReaders();
\t\t\tif (!exited) {
\t\t\t\texited = true;
\t\t\t\tself.postMessage({ exit: code });
\t\t\t}
\t\t};`,
    postAnchors: ['const openedReaders = [];', 'closeReaders();'],
  },
  {
    id: 'runtime-worker:opfs-lazy-memfs',
    file: runtimeWorker,
    label: 'bootstrap skips mount, OPFS lazy MEMFS read/mmap, canOwn, and release data.library',
    anchors: ['LIBRARY_ROOT', 'unpackLibrary(data.library)'],
    from: `\t\tfor (const file of unpackLibrary(data.library)) {
\t\t\tconst path = LIBRARY_ROOT + '/' + file.path;
\t\t\tlean.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
\t\t\t// Copy into this process: a document's #eval must never modify the shared source pack.
\t\t\tlean.FS.writeFile(path, file.bytes);
\t\t}`,
    to: `\t\tconst isServerBootstrap = Array.isArray(data.args) && data.args.includes('--server');
\t\tconst hasOpfsPacks = !isServerBootstrap && data.library && Object.values(data.library).some((v) => v && v.__opfsPack === true);
\t\tif (hasOpfsPacks) {
\t\t\tconst root = await navigator.storage.getDirectory();
\t\t\tconst packRoot = await root.getDirectoryHandle('lean-packs-v1');
\t\t\tconst readerCache = new Map();
\t\t\tconst openSync = async (ref) => {
\t\t\t\tconst cacheKey = ref.dir + '/' + ref.fileName;
\t\t\t\tif (readerCache.has(cacheKey)) return readerCache.get(cacheKey);
\t\t\t\tconst dirH = await packRoot.getDirectoryHandle(ref.dir);
\t\t\t\tconst fileH = await dirH.getFileHandle(ref.fileName);
\t\t\t\tconst openOnce = async () => {
\t\t\t\t\ttry { return await fileH.createSyncAccessHandle({ mode: 'read-only' }); }
\t\t\t\t\tcatch (e) { if (e instanceof TypeError || e?.name === 'NotSupportedError') return await fileH.createSyncAccessHandle(); throw e; }
\t\t\t\t};
\t\t\t\tconst delays = [20, 40, 80, 160, 320];
\t\t\t\tlet reader;
\t\t\t\tfor (let attempt = 0; ; attempt++) {
\t\t\t\t\ttry { reader = await openOnce(); break; }
\t\t\t\t\tcatch (e) {
\t\t\t\t\t\tif (e?.name === 'NoModificationAllowedError' && attempt < delays.length) {
\t\t\t\t\t\t\tawait new Promise((r) => setTimeout(r, delays[attempt]));
\t\t\t\t\t\t\tcontinue;
\t\t\t\t\t\t}
\t\t\t\t\t\tthrow e;
\t\t\t\t\t}
\t\t\t\t}
\t\t\t\treaderCache.set(cacheKey, reader);
\t\t\t\topenedReaders.push(reader);
\t\t\t\treturn reader;
\t\t\t};
\t\t\tconst readSegs = (segs, pos, dst, dstOff, len, scratch) => {
\t\t\t\tlet segStart = 0, totalRead = 0;
\t\t\t\tconst isShared = typeof SharedArrayBuffer === 'function' && dst.buffer instanceof SharedArrayBuffer;
\t\t\t\tfor (const seg of segs) {
\t\t\t\t\tconst segEnd = segStart + seg.byteLength;
\t\t\t\t\tconst rs = Math.max(pos, segStart), re = Math.min(pos + len, segEnd);
\t\t\t\t\tif (rs < re) {
\t\t\t\t\t\tconst need = re - rs, atBase = seg.fileOffset + (rs - segStart), outBase = dstOff + (rs - pos);
\t\t\t\t\t\tlet done = 0;
\t\t\t\t\t\twhile (done < need) {
\t\t\t\t\t\t\tif (isShared) {
\t\t\t\t\t\t\t\tconst step = Math.min(need - done, scratch.byteLength);
\t\t\t\t\t\t\t\tconst n = seg.reader.read(scratch.subarray(0, step), { at: atBase + done });
\t\t\t\t\t\t\t\tif (n <= 0) break;
\t\t\t\t\t\t\t\tdst.set(scratch.subarray(0, n), outBase + done);
\t\t\t\t\t\t\t\tdone += n;
\t\t\t\t\t\t\t} else {
\t\t\t\t\t\t\t\tconst n = seg.reader.read(dst.subarray(outBase + done, outBase + need), { at: atBase + done });
\t\t\t\t\t\t\t\tif (n <= 0) break;
\t\t\t\t\t\t\t\tdone += n;
\t\t\t\t\t\t\t}
\t\t\t\t\t\t}
\t\t\t\t\t\ttotalRead += done;
\t\t\t\t\t\tif (done < need) break;
\t\t\t\t\t}
\t\t\t\t\tsegStart = segEnd;
\t\t\t\t}
\t\t\t\treturn totalRead;
\t\t\t};
\t\t\tconst opsCache = new WeakMap();
\t\t\tconst empty = new Uint8Array(0);
\t\t\tconst createdDirs = new Set();
\t\t\tconst indexPaths = Object.keys(data.library).filter((n) => n.endsWith('.index.json')).sort();
\t\t\tif (!indexPaths.includes('lean-init.index.json')) throw new Error('Lean library index is missing.');
\t\t\tfor (const indexPath of indexPaths) {
\t\t\t\tconst index = JSON.parse(new TextDecoder().decode(new Uint8Array(data.library[indexPath])));
\t\t\t\tconst chunks = [];
\t\t\t\tfor (const chunk of index.chunks) {
\t\t\t\t\tconst entry = data.library[chunk.path.replace(/\\.(gz|zst)(\\.bin)?$/, '')];
\t\t\t\t\tif (entry && entry.__opfsPack === true && entry.bytes === chunk.uncompressedBytes) {
\t\t\t\t\t\tchunks.push({ ...chunk, kind: 'opfs', reader: await openSync(entry) });
\t\t\t\t\t} else if (entry instanceof Uint8Array && entry.byteLength === chunk.uncompressedBytes) {
\t\t\t\t\t\tchunks.push({ ...chunk, kind: 'sab', bytes: entry });
\t\t\t\t\t} else {
\t\t\t\t\t\tthrow new Error(\`Lean library chunk \${chunk.path} is missing.\`);
\t\t\t\t\t}
\t\t\t\t}
\t\t\t\tchunks.sort((a, b) => a.offset - b.offset);
\t\t\t\tlet orderedFiles = index.files;
\t\t\t\tfor (let cursor = 1; cursor < orderedFiles.length; cursor++) {
\t\t\t\t\tif (orderedFiles[cursor - 1].offset > orderedFiles[cursor].offset) {
\t\t\t\t\t\torderedFiles = [...orderedFiles].sort((a, b) => a.offset - b.offset);
\t\t\t\t\t\tbreak;
\t\t\t\t\t}
\t\t\t\t}
\t\t\t\tlet chunkCursor = 0;
\t\t\t\tfor (const file of orderedFiles) {
\t\t\t\t\tif (!/^(Init|Std|Batteries)(\\/[A-Za-z0-9_.-]+)*\\.(olean(\\.server|\\.private)?|ilean|ir(\\.sig)?)$/.test(file.path))
\t\t\t\t\t\tthrow new Error(\`Lean library entry \${file.path} is invalid.\`);
\t\t\t\t\tconst overlaps = [];
\t\t\t\t\tlet covered = 0;
\t\t\t\t\tconst fileEnd = file.offset + file.bytes;
\t\t\t\t\twhile (chunkCursor < chunks.length && chunks[chunkCursor].offset + chunks[chunkCursor].uncompressedBytes <= file.offset) chunkCursor++;
\t\t\t\t\tfor (let cursor = chunkCursor; cursor < chunks.length; cursor++) {
\t\t\t\t\t\tconst chunk = chunks[cursor];
\t\t\t\t\t\tif (chunk.offset >= fileEnd) break;
\t\t\t\t\t\tconst start = Math.max(file.offset, chunk.offset);
\t\t\t\t\t\tconst end = Math.min(fileEnd, chunk.offset + chunk.uncompressedBytes);
\t\t\t\t\t\tif (start < end) { overlaps.push({ chunk, ls: start - chunk.offset, le: end - chunk.offset }); covered += end - start; }
\t\t\t\t\t}
\t\t\t\t\tif (covered !== file.bytes) throw new Error(\`Lean library entry \${file.path} is truncated.\`);
\t\t\t\t\tconst target = LIBRARY_ROOT + '/' + file.path;
\t\t\t\t\tconst dir = target.slice(0, target.lastIndexOf('/'));
\t\t\t\t\tif (!createdDirs.has(dir)) { lean.FS.mkdirTree(dir); createdDirs.add(dir); }
\t\t\t\t\tif (overlaps.length > 0 && overlaps.every((o) => o.chunk.kind === 'opfs')) {
\t\t\t\t\t\tconst segs = overlaps.map((o) => ({ reader: o.chunk.reader, fileOffset: o.ls, byteLength: o.le - o.ls }));
\t\t\t\t\t\tlean.FS.writeFile(target, empty);
\t\t\t\t\t\tconst node = lean.FS.lookupPath(target).node;
\t\t\t\t\t\tlet lazyOps = opsCache.get(node.stream_ops);
\t\t\t\t\t\tif (!lazyOps) {
\t\t\t\t\t\t\tconst baseOps = node.stream_ops;
\t\t\t\t\t\t\tconst scratch = new Uint8Array(1024 * 1024);
\t\t\t\t\t\t\tlazyOps = {
\t\t\t\t\t\t\t\t...baseOps,
\t\t\t\t\t\t\t\tread(stream, buf, off, len, pos) {
\t\t\t\t\t\t\t\t\tconst s = stream.node.__lazySegments;
\t\t\t\t\t\t\t\t\tif (!s) return baseOps.read(stream, buf, off, len, pos);
\t\t\t\t\t\t\t\t\tconst toRead = Math.min(Math.max(0, stream.node.usedBytes - pos), len);
\t\t\t\t\t\t\t\t\treturn toRead <= 0 ? 0 : readSegs(s, pos, buf, off, toRead, scratch);
\t\t\t\t\t\t\t\t},
\t\t\t\t\t\t\t\tmmap(stream, len, pos, prot, flags) {
\t\t\t\t\t\t\t\t\tconst s = stream.node.__lazySegments;
\t\t\t\t\t\t\t\t\tif (!s || !baseOps.mmap) return baseOps.mmap?.(stream, len, pos, prot, flags);
\t\t\t\t\t\t\t\t\tconst actual = Math.min(Math.max(0, stream.node.usedBytes - pos), len);
\t\t\t\t\t\t\t\t\t// contents 指向非堆空数组：原生 mmap 会在 Wasm 堆分配并零初始化目标区间，
\t\t\t\t\t\t\t\t\t// 随后把 OPFS 分片直接读进这段线性内存，避免整文件 JS temp 的双份峰值。
\t\t\t\t\t\t\t\t\tstream.node.contents = empty;
\t\t\t\t\t\t\t\t\ttry {
\t\t\t\t\t\t\t\t\t\tconst mapped = baseOps.mmap(stream, len, pos, prot, flags);
\t\t\t\t\t\t\t\t\t\tconst ptr = mapped && typeof mapped === 'object' ? mapped.ptr : mapped;
\t\t\t\t\t\t\t\t\t\tif (actual > 0) {
\t\t\t\t\t\t\t\t\t\t\tconst heap = new Uint8Array(wasmMemory.buffer);
\t\t\t\t\t\t\t\t\t\t\tif (typeof ptr !== 'number' || ptr < 0 || ptr + actual > heap.byteLength)
\t\t\t\t\t\t\t\t\t\t\t\tthrow new Error('lazy mmap pointer is outside the wasm heap');
\t\t\t\t\t\t\t\t\t\t\treadSegs(s, pos, heap, ptr, actual, scratch);
\t\t\t\t\t\t\t\t\t\t}
\t\t\t\t\t\t\t\t\t\treturn mapped;
\t\t\t\t\t\t\t\t\t} finally { stream.node.contents = null; }
\t\t\t\t\t\t\t\t},
\t\t\t\t\t\t\t};
\t\t\t\t\t\t\topsCache.set(baseOps, lazyOps);
\t\t\t\t\t\t}
\t\t\t\t\t\tnode.usedBytes = file.bytes;
\t\t\t\t\t\tnode.contents = null;
\t\t\t\t\t\tnode.__lazySegments = segs;
\t\t\t\t\t\tnode.stream_ops = lazyOps;
\t\t\t\t\t} else if (overlaps.length === 1 && overlaps[0].chunk.kind === 'sab') {
\t\t\t\t\t\tlean.FS.writeFile(target, overlaps[0].chunk.bytes.subarray(overlaps[0].ls, overlaps[0].le), { canOwn: true });
\t\t\t\t\t} else {
\t\t\t\t\t\tconst out = new Uint8Array(file.bytes);
\t\t\t\t\t\tlet w = 0;
\t\t\t\t\t\tfor (const o of overlaps) {
\t\t\t\t\t\t\tconst n = o.le - o.ls;
\t\t\t\t\t\t\tif (o.chunk.kind === 'sab') out.set(o.chunk.bytes.subarray(o.ls, o.le), w);
\t\t\t\t\t\t\telse readSegs([{ reader: o.chunk.reader, fileOffset: o.ls, byteLength: n }], 0, out, w, n, new Uint8Array(0));
\t\t\t\t\t\t\tw += n;
\t\t\t\t\t\t}
\t\t\t\t\t\tlean.FS.writeFile(target, out, { canOwn: true });
\t\t\t\t\t}
\t\t\t\t}
\t\t\t}
\t\t} else {
\t\t\tfor (const file of (isServerBootstrap ? [] : unpackLibrary(data.library))) {
\t\t\t\tconst path = LIBRARY_ROOT + '/' + file.path;
\t\t\t\tlean.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')));
\t\t\t\t// Copy into this process: a document's #eval must never modify the shared source pack.
\t\t\t\tlean.FS.writeFile(path, file.bytes, { canOwn: true });
\t\t\t}
\t\t}
\t\tdata.library = null;`,
    postAnchors: [
      'v.__opfsPack === true',
      'lean.FS.writeFile(path, file.bytes, { canOwn: true });',
      'data.library = null;',
    ],
  },
  {
    id: 'runtime-worker:opfs-reader-on-error',
    file: runtimeWorker,
    label: 'close OPFS sync handles on error',
    anchors: ['self.postMessage({ error: String(error), stack: error?.stack });'],
    from: `\t} catch (error) {
\t\tself.postMessage({ error: String(error), stack: error?.stack });
\t}`,
    to: `\t} catch (error) {
\t\tcloseReaders();
\t\tself.postMessage({ error: String(error), stack: error?.stack });
\t}`,
    postAnchors: ['closeReaders();\n\t\tself.postMessage({ error: String(error)'],
  },
];
