import { describe, expect, it } from 'vitest';
import {
  FrameDecoder,
  FrameError,
  RingError,
  RingFrameQueue,
  RingWriter,
  encodeFrame,
} from './lean-wasm64-frames';

const utf8 = new TextEncoder();
const latin1 = (text: string): Uint8Array => Uint8Array.from(text, (char) => char.charCodeAt(0));
const concat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
};

describe('encodeFrame / FrameDecoder', () => {
  it('往返解码单帧', () => {
    const messages = new FrameDecoder().push(
      encodeFrame({ jsonrpc: '2.0', id: 1, method: 'initialize' }),
    );
    expect(messages).toEqual([{ jsonrpc: '2.0', id: 1, method: 'initialize' }]);
  });

  it('分片输入也能拼出整帧（包括跨分片分隔符 \\r\\n\\r\\n）', () => {
    const frame = encodeFrame({ id: 2, result: { ok: true } });
    const decoder = new FrameDecoder();
    const out: unknown[] = [];
    // 逐字节推入，覆盖头部分隔符与正文跨 chunk 边界。
    for (let i = 0; i < frame.length; i += 1) {
      out.push(...decoder.push(frame.subarray(i, i + 1)));
    }
    expect(out).toEqual([{ id: 2, result: { ok: true } }]);
  });

  it('一次 push 多条消息', () => {
    const two = concat(encodeFrame({ id: 1 }), encodeFrame({ id: 2 }));
    expect(new FrameDecoder().push(two)).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it('Content-Length 按 UTF-8 字节计算', () => {
    const message = { text: '中文' };
    const frame = encodeFrame(message);
    const header = new TextDecoder('latin1').decode(frame).split('\r\n')[0];
    expect(header).toBe(`Content-Length: ${utf8.encode(JSON.stringify(message)).length}`);
    expect(new FrameDecoder().push(frame)).toEqual([message]);
  });

  it('坏 JSON 抛 FrameError', () => {
    const body = utf8.encode('{oops');
    const frame = concat(latin1(`Content-Length: ${body.length}\r\n\r\n`), body);
    expect(() => new FrameDecoder().push(frame)).toThrowError(FrameError);
  });

  it('没有 Content-Length 的头会被跳过', () => {
    const garbage = latin1('X-Test: 1\r\n\r\n');
    expect(new FrameDecoder().push(concat(garbage, encodeFrame({ id: 3 })))).toEqual([{ id: 3 }]);
  });

  it('超出 MAX_FRAME_BYTES 上限的帧或垃圾头立即抛 FrameError', () => {
    const decoder = new FrameDecoder(64);
    expect(() => decoder.push(latin1('Content-Length: 65\r\n\r\n'))).toThrowError(FrameError);
    expect(() => decoder.push(new Uint8Array(65))).toThrowError(FrameError);
    // 抛出错误后内部状态已重置，后续合法帧仍可正常解码。
    expect(decoder.push(encodeFrame({ ok: 1 }))).toEqual([{ ok: 1 }]);
  });
});

describe('RingWriter', () => {
  it('写入并推进 write 游标，关闭后拒绝继续写入', () => {
    const writer = new RingWriter(new SharedArrayBuffer(16 + 64), 64);
    expect(writer.capacity).toBe(64);
    writer.write(utf8.encode('abc'));
    expect(writer.stats()).toEqual({ write: 3, read: 0, closed: false });
    writer.close();
    expect(writer.stats().closed).toBe(true);
    expect(() => writer.write(utf8.encode('d'))).toThrowError(/已关闭/);
    expect(() => writer.tryWrite(utf8.encode('d'))).toThrowError(/已关闭/);
  });

  it('stats() 以无符号 32 位整数返回游标', () => {
    const buffer = new SharedArrayBuffer(16 + 64);
    const ctrl = new Int32Array(buffer, 0, 4);
    const writer = new RingWriter(buffer, 64);
    Atomics.store(ctrl, 0, 0x80000010 | 0);
    Atomics.store(ctrl, 1, 0x80000000 | 0);
    expect(writer.stats()).toEqual({
      write: 0x80000010,
      read: 0x80000000,
      closed: false,
    });
  });

  it('容量与控制区不一致时拒绝构造', () => {
    expect(() => new RingWriter(new SharedArrayBuffer(16 + 64), 32)).toThrowError(RingError);
    expect(() => new RingWriter(new SharedArrayBuffer(16 + 64), 0)).toThrowError(RingError);
  });

  it('拒绝空帧与超长帧', () => {
    const writer = new RingWriter(new SharedArrayBuffer(16 + 8), 8);
    expect(() => writer.write(new Uint8Array())).toThrowError(/空帧/);
    expect(() => writer.write(new Uint8Array(9))).toThrowError(/超过缓冲区/);
  });

  it('读游标不前进时缓冲区写满会报错', () => {
    const writer = new RingWriter(new SharedArrayBuffer(16 + 8), 8);
    writer.write(new Uint8Array(8));
    expect(() => writer.write(new Uint8Array(1))).toThrowError(/已满/);
  });

  it('环形回绕时数据落在正确位置', () => {
    const buffer = new SharedArrayBuffer(16 + 8);
    const writer = new RingWriter(buffer, 8);
    writer.write(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]));
    Atomics.store(new Int32Array(buffer, 0, 4), 1, 6);
    writer.write(Uint8Array.from([9, 10]));
    expect([...new Uint8Array(buffer, 16)]).toEqual([9, 10, 3, 4, 5, 6, 7, 8]);
  });
});

describe('RingFrameQueue', () => {
  it('环形缓冲暂满时排队背压，合并被覆盖的同 key 帧，并在读游标前进后异步排空', async () => {
    const buffer = new SharedArrayBuffer(16 + 8);
    const ctrl = new Int32Array(buffer, 0, 4);
    const writer = new RingWriter(buffer, 8);
    const errors: unknown[] = [];
    const queue = new RingFrameQueue(writer, {
      maxFrames: 4,
      maxBytes: 32,
      pollMs: 5,
      onError: (err) => errors.push(err),
    });

    // 占满整个 8 字节环形缓冲。
    queue.enqueue(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]));
    expect(queue.queuedFrames).toBe(0);

    // 连续入队两条同 key 的全量 didChange，旧帧应被新帧合并替换。
    queue.enqueue(Uint8Array.from([10, 11]), 'didChange:file:///main.lean');
    queue.enqueue(Uint8Array.from([20, 21, 22]), 'didChange:file:///main.lean');
    expect(queue.queuedFrames).toBe(1);
    expect(queue.queuedBytes).toBe(3);

    // 模拟 Worker 消费完前 8 字节并通知 ctrl[1]。
    Atomics.store(ctrl, 1, 8);
    Atomics.notify(ctrl, 1);

    await new Promise((resolve) => setTimeout(resolve, 25));
    expect(queue.queuedFrames).toBe(0);
    expect(writer.stats().write).toBe(11);
    expect([...new Uint8Array(buffer, 16, 3)]).toEqual([20, 21, 22]);
    expect(errors).toEqual([]);
    queue.dispose();
  });

  it('排队超限时立即抛 RingError', () => {
    const buffer = new SharedArrayBuffer(16 + 8);
    const writer = new RingWriter(buffer, 8);
    const queue = new RingFrameQueue(writer, {
      maxFrames: 1,
      maxBytes: 8,
      onError: () => {},
    });
    queue.enqueue(new Uint8Array(8));
    queue.enqueue(new Uint8Array(4));
    expect(() => queue.enqueue(new Uint8Array(4))).toThrowError(/发送队列已满/);
    queue.dispose();
  });

  it('Worker 长期不消费环形缓冲时触发写入超时回调，不永久自旋卡死', async () => {
    const buffer = new SharedArrayBuffer(16 + 8);
    const writer = new RingWriter(buffer, 8);
    const errors: unknown[] = [];
    let clock = 0;
    const queue = new RingFrameQueue(writer, {
      pollMs: 1,
      drainTimeoutMs: 50,
      now: () => {
        clock += 20;
        return clock;
      },
      onError: (error) => errors.push(error),
    });

    // 占满环形缓冲，且始终不推进 ctrl[1]。
    queue.enqueue(new Uint8Array(8));
    queue.enqueue(new Uint8Array([1, 2, 3, 4]), 'didChange:file:///Main.lean');

    await new Promise((resolve) => setTimeout(resolve, 40));

    expect(errors).toHaveLength(1);
    expect(errors[0]).toBeInstanceOf(RingError);
    expect((errors[0] as Error).message).toContain('写入超时');
    queue.dispose();
  });
});
