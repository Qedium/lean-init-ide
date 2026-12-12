import { describe, expect, it } from 'vitest';
import {
  MAX_SHARE_CODE_BYTES,
  buildShareUrl,
  clearSharedCodeHash,
  decodeSharedCode,
  encodeSharedCode,
  isSharedCodeHash,
  stripSharedCodeHash,
} from './code-share';

describe('code-share', () => {
  it('encodeSharedCode / decodeSharedCode 往返保持 Unicode 与换行无损', async () => {
    const sample = [
      '-- 中文注释',
      'theorem add_comm_demo (a b : Nat) : a + b = b + a := by',
      '  omega',
      '',
    ].join('\n');

    const hash = await encodeSharedCode(sample);
    expect(hash.startsWith('#codez=') || hash.startsWith('#code=')).toBe(true);
    expect(await decodeSharedCode(hash)).toBe(sample);
  });

  it('兼容未压缩的 #code= 格式与缺失/非法输入', async () => {
    const bytes = new TextEncoder().encode('example : 1 + 1 = 2 := rfl');
    const b64 = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

    expect(await decodeSharedCode(`#code=${b64}`)).toBe('example : 1 + 1 = 2 := rfl');
    expect(await decodeSharedCode('')).toBeNull();
    expect(await decodeSharedCode('#other=123')).toBeNull();
    expect(await decodeSharedCode('#code=***invalid***')).toBeNull();
    expect(await decodeSharedCode('#codez=invalid_deflate_payload')).toBeNull();
  });

  it('超过 32 KB 上限时拒绝编码与解码', async () => {
    const huge = 'a'.repeat(MAX_SHARE_CODE_BYTES + 1);
    await expect(encodeSharedCode(huge)).rejects.toThrow(/exceeds/i);
    const overB64 = 'QQ'.repeat(MAX_SHARE_CODE_BYTES);
    expect(await decodeSharedCode(`#code=${overB64}`)).toBeNull();
  });

  it('解压超限的 #codez= 载荷中止流时不会触发 unhandledRejection', async () => {
    if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') {
      return;
    }
    const rejections: unknown[] = [];
    const onUnhandled = (reason: unknown) => {
      rejections.push(reason);
    };
    process.on('unhandledRejection', onUnhandled);
    try {
      // 压缩一段展开后超过 MAX_SHARE_CODE_BYTES 的重复字节，触发读取侧提前 reader.cancel()。
      const raw = new Uint8Array(MAX_SHARE_CODE_BYTES + 4096).fill(65);
      const stream = new CompressionStream('deflate-raw');
      const writer = stream.writable.getWriter();
      const writeDone = writer.write(raw).then(() => writer.close());
      const reader = stream.readable.getReader();
      const chunks: Uint8Array[] = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
      await writeDone;
      const total = chunks.reduce((sum, c) => sum + c.length, 0);
      const compressed = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        compressed.set(chunk, offset);
        offset += chunk.length;
      }
      let binary = '';
      for (const byte of compressed) binary += String.fromCharCode(byte);
      const b64url = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');

      expect(await decodeSharedCode(`#codez=${b64url}`)).toBeNull();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(rejections).toHaveLength(0);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('buildShareUrl 会清除 lesson/challenge 参数并写入 hash', async () => {
    const url = await buildShareUrl(
      '#eval 42',
      'https://criticalthinking.de5.net/zh/playground?lesson=first-proof&challenge=add-comm',
    );
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://criticalthinking.de5.net');
    expect(parsed.pathname).toBe('/zh/playground');
    expect(parsed.searchParams.has('lesson')).toBe(false);
    expect(parsed.searchParams.has('challenge')).toBe(false);
    expect(await decodeSharedCode(parsed.hash)).toBe('#eval 42');
  });

  it('isSharedCodeHash / stripSharedCodeHash 仅匹配 #codez= 与 #code=，不误伤普通 hash', () => {
    expect(isSharedCodeHash('#codez=abc')).toBe(true);
    expect(isSharedCodeHash('codez=abc')).toBe(true);
    expect(isSharedCodeHash('#code=abc')).toBe(true);
    expect(isSharedCodeHash('code=abc')).toBe(true);
    expect(isSharedCodeHash('')).toBe(false);
    expect(isSharedCodeHash('#')).toBe(false);
    expect(isSharedCodeHash('#section-1')).toBe(false);
    expect(isSharedCodeHash('#other=123')).toBe(false);
    expect(isSharedCodeHash('#code_other=1')).toBe(false);

    expect(
      stripSharedCodeHash('https://criticalthinking.de5.net/zh/playground?foo=1#codez=abc'),
    ).toBe('https://criticalthinking.de5.net/zh/playground?foo=1');
    expect(stripSharedCodeHash('https://criticalthinking.de5.net/zh/playground#code=abc')).toBe(
      'https://criticalthinking.de5.net/zh/playground',
    );
    expect(
      stripSharedCodeHash('https://criticalthinking.de5.net/zh/playground#section-1'),
    ).toBeNull();
    expect(stripSharedCodeHash('https://criticalthinking.de5.net/zh/playground')).toBeNull();
  });

  it('clearSharedCodeHash 通过 history.replaceState 清除分享 hash 并保留普通 hash', () => {
    history.replaceState(null, '', '/zh/playground#codez=abc123');
    expect(clearSharedCodeHash()).toBe(true);
    expect(location.hash).toBe('');
    expect(location.pathname).toBe('/zh/playground');

    history.replaceState(null, '', '/zh/playground#code=abc123');
    expect(clearSharedCodeHash()).toBe(true);
    expect(location.hash).toBe('');

    history.replaceState(null, '', '/zh/playground#section-1');
    expect(clearSharedCodeHash()).toBe(false);
    expect(location.hash).toBe('#section-1');

    history.replaceState(null, '', '/zh/playground');
  });
});
