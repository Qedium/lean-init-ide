/**
 * 零后端代码分享编解码：将编辑器 Lean 代码通过浏览器原生 `CompressionStream('deflate-raw')`
 * 与 Base64URL 编码到 URL hash（`#codez=...`；若运行环境不支持 CompressionStream 则降级 `#code=...`）。
 */

export const MAX_SHARE_CODE_BYTES = 32 * 1024;
const MAX_ENCODED_LEN = Math.ceil((MAX_SHARE_CODE_BYTES * 4) / 3);

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};

const fromBase64Url = (encoded: string): Uint8Array | null => {
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  const padded = encoded
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(encoded.length / 4) * 4, '=');
  try {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
};

const transformStreamBytes = async (
  input: Uint8Array,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> => {
  const writer = stream.writable.getWriter();
  const writePromise = writer.write(input as BufferSource).then(() => writer.close());
  // 预先挂载拒绝处理，避免 reader 提前 cancel/报错时 writePromise 触发未捕获的 unhandledrejection。
  writePromise.catch(() => {});
  const chunks: Uint8Array[] = [];
  const reader = stream.readable.getReader();
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
    if (total > MAX_SHARE_CODE_BYTES * 4) {
      await reader.cancel();
      throw new Error('decompressed payload too large');
    }
  }
  await writePromise;
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
};

/** 将代码编码为 `#codez=...`（deflate-raw）或 `#code=...`（UTF-8 Base64URL）。 */
export const encodeSharedCode = async (code: string): Promise<string> => {
  const raw = encoder.encode(code);
  if (raw.byteLength > MAX_SHARE_CODE_BYTES) {
    throw new Error(`Code exceeds ${MAX_SHARE_CODE_BYTES} bytes`);
  }
  if (typeof CompressionStream === 'function') {
    const compressed = await transformStreamBytes(raw, new CompressionStream('deflate-raw'));
    return `#codez=${toBase64Url(compressed)}`;
  }
  return `#code=${toBase64Url(raw)}`;
};

/** 从 URL hash 解码分享代码；无效、损坏或超长时安全返回 null。 */
export const decodeSharedCode = async (hash: string): Promise<string | null> => {
  const normalized = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!normalized) return null;

  if (normalized.startsWith('code=')) {
    const encoded = normalized.slice('code='.length);
    if (!encoded || encoded.length > MAX_ENCODED_LEN) return null;
    const bytes = fromBase64Url(encoded);
    if (!bytes || bytes.byteLength > MAX_SHARE_CODE_BYTES) return null;
    try {
      return decoder.decode(bytes);
    } catch {
      return null;
    }
  }

  if (normalized.startsWith('codez=')) {
    if (typeof DecompressionStream !== 'function') return null;
    const encoded = normalized.slice('codez='.length);
    if (!encoded || encoded.length > MAX_ENCODED_LEN) return null;
    const compressed = fromBase64Url(encoded);
    if (!compressed || compressed.byteLength > MAX_SHARE_CODE_BYTES) return null;
    try {
      const raw = await transformStreamBytes(compressed, new DecompressionStream('deflate-raw'));
      if (raw.byteLength > MAX_SHARE_CODE_BYTES) return null;
      return decoder.decode(raw);
    } catch {
      return null;
    }
  }

  return null;
};

/** 构造可分享的 Playground 链接，清除 ?lesson / ?challenge 参数避免覆盖分享代码。 */
export const buildShareUrl = async (code: string, currentHref: string): Promise<string> => {
  const url = new URL(currentHref);
  url.searchParams.delete('lesson');
  url.searchParams.delete('challenge');
  url.hash = await encodeSharedCode(code);
  return url.href;
};

/** 判断 URL hash 是否为分享代码参数（`#codez=...` 或 `#code=...`）。 */
export const isSharedCodeHash = (hash: string): boolean => {
  const normalized = hash.startsWith('#') ? hash.slice(1) : hash;
  return normalized.startsWith('codez=') || normalized.startsWith('code=');
};

/** 若 URL 带有分享代码 hash（`#codez=...` 或 `#code=...`），返回去除 hash 后的 URL；否则返回 null。 */
export const stripSharedCodeHash = (currentHref: string): string | null => {
  const url = new URL(currentHref);
  if (!isSharedCodeHash(url.hash)) return null;
  url.hash = '';
  return url.href;
};

/** 若当前地址栏包含分享代码 hash，则通过 history.replaceState 清除之，保留其它正常 hash。 */
export const clearSharedCodeHash = (): boolean => {
  const nextUrl = stripSharedCodeHash(location.href);
  if (!nextUrl) return false;
  try {
    history.replaceState(null, '', nextUrl);
    return true;
  } catch {
    return false;
  }
};
