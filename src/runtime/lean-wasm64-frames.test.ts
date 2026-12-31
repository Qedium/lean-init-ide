import { afterEach, describe, expect, it, vi } from 'vitest';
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

afterEach(() => {
  vi.restoreAllMocks();
});

/** 临时替换 `Atomics.waitAsync`，用于覆盖非异步结果与宿主禁用两条降级分支。 */
const withAtomicsWaitAsync = async (
  replacement: unknown,
  run: () => Promise<void>,
): Promise<void> => {
  const descriptor = Object.getOwnPropertyDescriptor(Atomics, 'waitAsync');
  Object.defineProperty(Atomics, 'waitAsync', {
    value: replacement,
    configurable: true,
    writable: true,
  });
  try {
    await run();
  } finally {
    if (descriptor) Object.defineProperty(Atomics, 'waitAsync', descriptor);
    else Reflect.deleteProperty(Atomics, 'waitAsync');
  }
};

describe('encodeFrame', () => {
  it('按 UTF-8 字节数写入 Content-Length 头', () => {
    const message = { text: '中文' };
    const frame = encodeFrame(message);
    const header = new TextDecoder('latin1').decode(frame).split('\r\n')[0];
    expect(header).toBe(`Content-Length: ${utf8.encode(JSON.stringify(message)).length}`);
  });
});

describe('FrameDecoder', () => {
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

  it('坏 JSON 抛 FrameError', () => {
    const body = utf8.encode('{oops');
    const frame = concat(latin1(`Content-Length: ${body.length}\r\n\r\n`), body);
    expect(() => new FrameDecoder().push(frame)).toThrowError(FrameError);
  });

  it('没有 Content-Length 的头会被跳过', () => {
    const garbage = latin1('X-Test: 1\r\n\r\n');
    expect(new FrameDecoder().push(concat(garbage, encodeFrame({ id: 3 })))).toEqual([{ id: 3 }]);
  });

  it('只识别行首 Content-Length，忽略前缀相似的 X-Content-Length 头', () => {
    const prefixed = latin1('X-Content-Length: 999\r\n\r\n');
    expect(new FrameDecoder().push(concat(prefixed, encodeFrame({ id: 7 })))).toEqual([{ id: 7 }]);
  });

  it('拒绝带尾随非数字字符的畸形 Content-Length 头并继续解析后续合法帧', () => {
    const malformed = latin1('Content-Length: 10abc\r\n\r\n');
    expect(new FrameDecoder().push(concat(malformed, encodeFrame({ id: 8 })))).toEqual([{ id: 8 }]);
  });

  it('支持 Content-Length 位于多行头部的非首行且允许可选空白', () => {
    const message = { id: 9 };
    const body = utf8.encode(JSON.stringify(message));
    const header = latin1(
      `Content-Type: application/vscode-jsonrpc\r\nContent-Length: \t${body.length}  \r\n\r\n`,
    );
    expect(new FrameDecoder().push(concat(header, body))).toEqual([message]);
  });

  it('超出安全整数范围的 Content-Length 抛 FrameError', () => {
    expect(() =>
      new FrameDecoder().push(latin1('Content-Length: 99999999999999999999\r\n\r\n')),
    ).toThrowError(FrameError);
  });

  it('分隔符自重叠的头不会吞掉紧随其后的合法帧', () => {
    // "X-A: 1\r\r\n\r\n" 让扫描器在第二个 \r 处回退重置匹配前缀。
    const overlapping = latin1('X-A: 1\r\r\n\r\n');
    expect(new FrameDecoder().push(concat(overlapping, encodeFrame({ id: 4 })))).toEqual([
      { id: 4 },
    ]);
  });

  it('空头（长度为 0）直接跳过并继续解析后续帧', () => {
    expect(new FrameDecoder().push(concat(latin1('\r\n\r\n'), encodeFrame({ id: 5 })))).toEqual([
      { id: 5 },
    ]);
  });

  it('残余尾片远小于底层缓冲时拷贝脱离，避免长久钉住大块内存', () => {
    const message = { id: 6, result: { ok: true } };
    const body = utf8.encode(JSON.stringify(message));
    const partial = concat(latin1(`Content-Length: ${body.length}\r\n\r\n`), body.subarray(0, 3));
    const backing = new Uint8Array(64 * 1024);
    backing.set(partial, 0);

    const decoder = new FrameDecoder();
    expect(decoder.push(backing.subarray(0, partial.byteLength))).toEqual([]);
    expect(decoder.push(body.subarray(3))).toEqual([message]);
  });

  it('超出 MAX_FRAME_BYTES 上限的帧或垃圾头立即抛 FrameError', () => {
    const decoder = new FrameDecoder(64);
    expect(() => decoder.push(latin1('Content-Length: 65\r\n\r\n'))).toThrowError(FrameError);
    expect(() => decoder.push(new Uint8Array(65))).toThrowError(FrameError);
    // 抛出错误后内部状态已重置，后续合法帧仍可正常解码。
    expect(decoder.push(encodeFrame({ ok: 1 }))).toEqual([{ ok: 1 }]);
  });

  it('构造时拒绝非正整数帧长上限', () => {
    expect(() => new FrameDecoder(0)).toThrowError(FrameError);
    expect(() => new FrameDecoder(-8)).toThrowError(/maxFrameBytes 非法/);
    expect(() => new FrameDecoder(1.5)).toThrowError(FrameError);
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

  it('waitForReadAsync 在通道关闭后立即返回而不阻塞等待 Worker', async () => {
    const writer = new RingWriter(new SharedArrayBuffer(16 + 8), 8);
    writer.close();
    await expect(writer.waitForReadAsync(5)).resolves.toBeUndefined();
  });

  it('waitForReadAsync 在 waitAsync 已同步判定可写时立即返回', async () => {
    const writer = new RingWriter(new SharedArrayBuffer(16 + 8), 8);
    await withAtomicsWaitAsync(
      () => ({ async: false, value: 'not-equal' }),
      async () => {
        await expect(writer.waitForReadAsync(50)).resolves.toBeUndefined();
      },
    );
  });

  it('waitForReadAsync 在宿主禁用或抛错时退回定时器轮询', async () => {
    const writer = new RingWriter(new SharedArrayBuffer(16 + 8), 8);
    await withAtomicsWaitAsync(undefined, async () => {
      const started = Date.now();
      await expect(writer.waitForReadAsync(10)).resolves.toBeUndefined();
      expect(Date.now() - started).toBeGreaterThanOrEqual(5);
    });
    await withAtomicsWaitAsync(
      () => {
        throw new Error('waitAsync disabled');
      },
      async () => {
        await expect(writer.waitForReadAsync(1)).resolves.toBeUndefined();
      },
    );
  });
});

describe('RingFrameQueue', () => {
  it('构造时校验队列容量与轮询配置，非法选项抛 RingError', () => {
    const writer = new RingWriter(new SharedArrayBuffer(16 + 8), 8);
    const invalidOptions = [
      { maxFrames: 0 },
      { maxFrames: -1 },
      { maxFrames: 1.5 },
      { maxFrames: Number.NaN },
      { maxBytes: 0 },
      { maxBytes: -8 },
      { maxBytes: 2.5 },
      { maxBytes: Number.POSITIVE_INFINITY },
      { pollMs: -1 },
      { pollMs: Number.NaN },
      { pollMs: Number.POSITIVE_INFINITY },
      { drainTimeoutMs: -1 },
      { drainTimeoutMs: Number.NaN },
      { drainTimeoutMs: Number.POSITIVE_INFINITY },
    ];
    for (const options of invalidOptions) {
      expect(() => new RingFrameQueue(writer, { ...options, onError: () => {} })).toThrowError(
        RingError,
      );
    }
    expect(
      () =>
        new RingFrameQueue(writer, {
          pollMs: 0,
          drainTimeoutMs: 0,
          onError: () => {},
        }),
    ).not.toThrow();
  });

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

  it('仅合并队尾紧邻同 key 帧，跨请求/增量/didClose 边界保持独立', () => {
    const buffer = new SharedArrayBuffer(16 + 8);
    const writer = new RingWriter(buffer, 8);
    const queue = new RingFrameQueue(writer, {
      maxFrames: 8,
      maxBytes: 32,
      pollMs: 5,
      onError: () => {},
    });

    // 占满环形缓冲，后续帧只能排队。
    queue.enqueue(new Uint8Array(8));
    const key = 'didChange:file:///main.lean';

    queue.enqueue(Uint8Array.from([1]), undefined);
    queue.enqueue(Uint8Array.from([2, 3]), key);
    queue.enqueue(Uint8Array.from([4, 5, 6]), key);
    expect(queue.queuedFrames).toBe(2);
    expect(queue.queuedBytes).toBe(4);

    queue.enqueue(Uint8Array.from([7]), undefined);
    queue.enqueue(Uint8Array.from([8, 9]), key);
    queue.enqueue(Uint8Array.from([10]), key);
    expect(queue.queuedFrames).toBe(4);
    expect(queue.queuedBytes).toBe(6);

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

  it('已排队时再次入队仍校验关闭态、空帧与超容帧', () => {
    const buffer = new SharedArrayBuffer(16 + 8);
    const writer = new RingWriter(buffer, 8);
    const queue = new RingFrameQueue(writer, { pollMs: 1, onError: () => {} });
    queue.enqueue(new Uint8Array(8));
    queue.enqueue(Uint8Array.from([1, 2]));

    expect(() => queue.enqueue(new Uint8Array())).toThrowError(/空帧/);
    expect(() => queue.enqueue(new Uint8Array(9))).toThrowError(/超过缓冲区/);

    queue.dispose();
    expect(() => queue.enqueue(new Uint8Array(1))).not.toThrow();
    expect(queue.queuedFrames).toBe(0);

    const closing = new RingFrameQueue(writer, { pollMs: 1, onError: () => {} });
    closing.enqueue(new Uint8Array(8));
    closing.enqueue(Uint8Array.from([3]));
    writer.close();
    expect(() => closing.enqueue(Uint8Array.from([4]))).toThrowError(/已关闭/);
  });

  it('dispose 之后的入队被静默忽略', () => {
    const writer = new RingWriter(new SharedArrayBuffer(16 + 8), 8);
    const queue = new RingFrameQueue(writer, { onError: () => {} });
    queue.dispose();
    expect(() => queue.enqueue(Uint8Array.from([1]))).not.toThrow();
    expect(queue.queuedFrames).toBe(0);
    expect(queue.queuedBytes).toBe(0);
  });

  it('读游标前进但仍放不下整帧时重置卡死计时并继续等待', async () => {
    const buffer = new SharedArrayBuffer(16 + 8);
    const ctrl = new Int32Array(buffer, 0, 4);
    const writer = new RingWriter(buffer, 8);
    const errors: unknown[] = [];
    const queue = new RingFrameQueue(writer, {
      pollMs: 1,
      drainTimeoutMs: 5_000,
      onError: (error) => errors.push(error),
    });
    queue.enqueue(new Uint8Array(8));
    queue.enqueue(new Uint8Array(8));

    // 只释放 2 字节：读游标前进了，但剩余 6 字节仍放不下整帧。
    Atomics.store(ctrl, 1, 6);
    Atomics.notify(ctrl, 1);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(queue.queuedFrames).toBe(1);

    Atomics.store(ctrl, 1, 8);
    Atomics.notify(ctrl, 1);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(queue.queuedFrames).toBe(0);
    expect(errors).toEqual([]);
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

  it('排空失败清空队列后，error 回调补发的帧会被重启的排空协程写出', async () => {
    const buffer = new SharedArrayBuffer(16 + 8);
    const ctrl = new Int32Array(buffer, 0, 4);
    const writer = new RingWriter(buffer, 8);
    const errors: unknown[] = [];
    let retried = false;
    const queue: RingFrameQueue = new RingFrameQueue(writer, {
      pollMs: 1,
      drainTimeoutMs: 20,
      onError: (error) => {
        errors.push(error);
        if (retried) return;
        retried = true;
        // 在 catch 分支内补发：此刻 draining 仍为 true，只能落队，由 finally 重启排空。
        queue.enqueue(Uint8Array.from([7]));
        // 同时让 Worker 消费掉已写入的 8 字节，重启后的排空协程才有空间写出补发帧。
        Atomics.store(ctrl, 1, 8);
        Atomics.notify(ctrl, 1);
      },
    });

    queue.enqueue(new Uint8Array(8));
    queue.enqueue(Uint8Array.from([1, 2]));
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(errors).toHaveLength(1);
    expect(queue.queuedFrames).toBe(0);
    expect(writer.stats().write).toBe(9);
    expect([...new Uint8Array(buffer, 16, 1)]).toEqual([7]);
    queue.dispose();
  });
});
