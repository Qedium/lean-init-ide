// 实验性 wasm64 运行时用的 LSP 帧编解码与 stdin 环形缓冲。
// 与 scripts/lib/frames.ts 同一算法（该实现已在 Chrome 与 Node 的 LSP 链路里验证）。

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const HEADER_END = encoder.encode('\r\n\r\n');
export const RING_CONTROL_BYTES = 16;
/** 单帧最大字节上限（32 MiB），防止异常 Content-Length 或无限垃圾头耗尽内存。 */
const MAX_FRAME_BYTES = 32 * 1024 * 1024;
/** 残余尾片小于该阈值且底层 ArrayBuffer 远大于尾片时拷贝脱离，避免长久钉住大块缓冲。 */
const COMPACT_TAIL_MAX_BYTES = 4096;
/** 宿主侧出站背压队列默认上限。 */
const DEFAULT_MAX_OUTBOUND_FRAMES = 64;
const DEFAULT_MAX_OUTBOUND_BYTES = 16 * 1024 * 1024;
/** 环形缓冲满载且 Worker 未推进读指针时的最大等待时长（毫秒）。 */
const DEFAULT_OUTBOUND_DRAIN_TIMEOUT_MS = 15_000;

const concatBytes = (left: Uint8Array, right: Uint8Array): Uint8Array => {
  const out = new Uint8Array(left.length + right.length);
  out.set(left, 0);
  out.set(right, left.length);
  return out;
};

export const encodeFrame = (message: unknown): Uint8Array => {
  const body = encoder.encode(JSON.stringify(message));
  const header = encoder.encode(`Content-Length: ${body.length}\r\n\r\n`);
  return concatBytes(header, body);
};

export class FrameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FrameError';
  }
}

/** 增量解码：分块数组缓冲 O(N) 解析，支持最大帧长限制与小尾片脱离。 */
export class FrameDecoder {
  readonly #maxFrameBytes: number;
  #chunks: Uint8Array[] = [];
  #headOffset = 0;
  #bufferedBytes = 0;
  #expectedBodyBytes: number | null = null;

  constructor(maxFrameBytes = MAX_FRAME_BYTES) {
    if (!Number.isInteger(maxFrameBytes) || maxFrameBytes <= 0) {
      throw new FrameError(`maxFrameBytes 非法: ${maxFrameBytes}`);
    }
    this.#maxFrameBytes = maxFrameBytes;
  }

  #reset(): void {
    this.#chunks = [];
    this.#headOffset = 0;
    this.#bufferedBytes = 0;
    this.#expectedBodyBytes = null;
  }

  #findHeaderEnd(): number {
    let matched = 0;
    let pos = 0;
    for (let c = 0; c < this.#chunks.length; c += 1) {
      const chunk = this.#chunks[c]!;
      const start = c === 0 ? this.#headOffset : 0;
      for (let i = start; i < chunk.byteLength; i += 1) {
        const b = chunk[i]!;
        if (b === HEADER_END[matched]) {
          matched += 1;
          if (matched === HEADER_END.length) return pos - HEADER_END.length + 1;
        } else if (b === HEADER_END[0]) {
          matched = 1;
        } else {
          matched = 0;
        }
        pos += 1;
      }
    }
    return -1;
  }

  #consume(count: number): Uint8Array {
    if (count === 0) return new Uint8Array(0);
    const first = this.#chunks[0]!;
    const firstAvail = first.byteLength - this.#headOffset;
    if (firstAvail >= count) {
      const slice = first.subarray(this.#headOffset, this.#headOffset + count);
      this.#headOffset += count;
      this.#bufferedBytes -= count;
      if (this.#headOffset === first.byteLength) {
        this.#chunks.shift();
        this.#headOffset = 0;
      }
      return slice;
    }

    const out = new Uint8Array(count);
    let written = 0;
    while (written < count) {
      const head = this.#chunks[0]!;
      const avail = head.byteLength - this.#headOffset;
      const take = Math.min(avail, count - written);
      out.set(head.subarray(this.#headOffset, this.#headOffset + take), written);
      written += take;
      this.#headOffset += take;
      this.#bufferedBytes -= take;
      if (this.#headOffset === head.byteLength) {
        this.#chunks.shift();
        this.#headOffset = 0;
      }
    }
    return out;
  }

  #compactTail(): void {
    if (this.#chunks.length !== 1 || this.#headOffset === 0) return;
    const head = this.#chunks[0]!;
    const remaining = head.byteLength - this.#headOffset;
    if (remaining <= COMPACT_TAIL_MAX_BYTES && head.buffer.byteLength > remaining * 2) {
      this.#chunks[0] = head.slice(this.#headOffset);
      this.#headOffset = 0;
    }
  }

  push(chunk: Uint8Array): unknown[] {
    if (chunk.byteLength > 0) {
      this.#chunks.push(chunk);
      this.#bufferedBytes += chunk.byteLength;
    }
    const messages: unknown[] = [];
    for (;;) {
      if (this.#expectedBodyBytes === null) {
        const headerEnd = this.#findHeaderEnd();
        if (headerEnd === -1) {
          if (this.#bufferedBytes > this.#maxFrameBytes) {
            const overflow = this.#bufferedBytes;
            this.#reset();
            throw new FrameError(`LSP 帧头超出上限: ${overflow} > ${this.#maxFrameBytes}`);
          }
          this.#compactTail();
          return messages;
        }
        const headerBytes = this.#consume(headerEnd);
        this.#consume(HEADER_END.length);
        const header = decoder.decode(headerBytes);
        const match = /(?:^|\r\n)Content-Length:[ \t]*(\d+)[ \t]*(?:\r\n|$)/i.exec(header);
        if (!match) {
          // 不是 LSP 帧：丢掉这段头，继续找下一个。
          continue;
        }
        const contentLength = Number(match[1]);
        if (
          !Number.isSafeInteger(contentLength) ||
          contentLength < 0 ||
          contentLength > this.#maxFrameBytes
        ) {
          this.#reset();
          throw new FrameError(`LSP 帧长度超出上限: ${contentLength} > ${this.#maxFrameBytes}`);
        }
        this.#expectedBodyBytes = contentLength;
      }

      if (this.#bufferedBytes < this.#expectedBodyBytes) {
        this.#compactTail();
        return messages;
      }
      const bodyBytes = this.#consume(this.#expectedBodyBytes);
      this.#expectedBodyBytes = null;
      const body = decoder.decode(bodyBytes);
      try {
        messages.push(JSON.parse(body));
      } catch {
        throw new FrameError(`无法解析的 LSP 帧: ${body.slice(0, 200)}`);
      }
    }
  }
}

export class RingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RingError';
  }
}

/**
 * 宿主侧写入端。控制区 16 字节（ctrl[0]=write、ctrl[1]=read、ctrl[2]=closed），
 * 负载区长度必须与控制区声明一致，避免「参数传空/传错」导致越界。
 */
export class RingWriter {
  readonly #control: Int32Array;
  readonly #bytes: Uint8Array;
  readonly #capacity: number;
  readonly #range: number;

  constructor(buffer: SharedArrayBuffer, capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new RingError(`capacity 非法: ${capacity}`);
    }
    if (buffer.byteLength !== RING_CONTROL_BYTES + capacity) {
      throw new RingError(`缓冲区大小 ${buffer.byteLength} != ${RING_CONTROL_BYTES} + ${capacity}`);
    }
    this.#capacity = capacity;
    this.#range = Math.floor(2 ** 32 / capacity) * capacity;
    this.#control = new Int32Array(buffer, 0, 4);
    this.#bytes = new Uint8Array(buffer, RING_CONTROL_BYTES);
  }

  get capacity(): number {
    return this.#capacity;
  }

  stats(): { readonly write: number; readonly read: number; readonly closed: boolean } {
    return {
      write: Atomics.load(this.#control, 0) >>> 0,
      read: Atomics.load(this.#control, 1) >>> 0,
      closed: Atomics.load(this.#control, 2) === 1,
    };
  }

  /** 尝试非阻塞写入；缓冲区暂时满时返回 false（不抛错），关闭/空帧/超容仍立即抛 RingError。 */
  tryWrite(frame: Uint8Array): boolean {
    if (Atomics.load(this.#control, 2) === 1) {
      throw new RingError('stdin 环形缓冲已关闭');
    }
    if (frame.length === 0) throw new RingError('不能写空帧');
    if (frame.length > this.#capacity) {
      throw new RingError(`帧 ${frame.length} 超过缓冲区 ${this.#capacity}`);
    }
    const write = Atomics.load(this.#control, 0) >>> 0;
    const read = Atomics.load(this.#control, 1) >>> 0;
    const used = (write - read + this.#range) % this.#range;
    if (frame.length > this.#capacity - used) {
      return false;
    }
    const offset = write % this.#capacity;
    const first = Math.min(frame.length, this.#capacity - offset);
    this.#bytes.set(frame.subarray(0, first), offset);
    this.#bytes.set(frame.subarray(first), 0);
    Atomics.store(this.#control, 0, (write + frame.length) % this.#range);
    Atomics.notify(this.#control, 0);
    return true;
  }

  write(frame: Uint8Array): void {
    if (this.tryWrite(frame)) return;
    const write = Atomics.load(this.#control, 0) >>> 0;
    const read = Atomics.load(this.#control, 1) >>> 0;
    const used = (write - read + this.#range) % this.#range;
    throw new RingError(`stdin 环形缓冲已满：需要 ${frame.length}，剩余 ${this.#capacity - used}`);
  }

  /** 异步等待 Worker 消费推进 ctrl[1]（或超时），供宿主侧背压队列在主线程无阻塞排空。 */
  waitForReadAsync(timeoutMs = 20): Promise<void> {
    if (Atomics.load(this.#control, 2) === 1) return Promise.resolve();
    const read = Atomics.load(this.#control, 1);
    const waitAsync = (
      Atomics as typeof Atomics & {
        waitAsync?: (
          typedArray: Int32Array,
          index: number,
          value: number,
          timeout?: number,
        ) => { async: boolean; value: Promise<string> | string };
      }
    ).waitAsync;
    if (typeof waitAsync === 'function') {
      try {
        const result = waitAsync(this.#control, 1, read, timeoutMs);
        if (!result.async) return Promise.resolve();
        return Promise.resolve(result.value).then(() => undefined);
      } catch {
        // 某些宿主环境可能禁用 waitAsync，退回定时器轮询。
      }
    }
    return new Promise<void>((resolve) => {
      setTimeout(resolve, timeoutMs);
    });
  }

  close(): void {
    Atomics.store(this.#control, 2, 1);
    Atomics.notify(this.#control, 0);
    Atomics.notify(this.#control, 1);
  }
}

export type RingFrameQueueOptions = {
  readonly maxFrames?: number;
  readonly maxBytes?: number;
  readonly pollMs?: number;
  readonly drainTimeoutMs?: number;
  readonly now?: () => number;
  readonly onError: (error: unknown) => void;
};

type QueuedFrame = {
  readonly frame: Uint8Array;
  readonly coalesceKey?: string;
};

/**
 * 宿主侧有界出站帧队列：
 * - 环形缓冲有空间时零拷贝直写；
 * - 环形缓冲暂时满时排入有界队列并异步等待 `ctrl[1]` 唤醒排空，避免突发编辑杀掉 Worker；
 * - 支持按 `coalesceKey` 合并覆盖已排队的全量 `didChange` 通知。
 */
export class RingFrameQueue {
  readonly #ring: RingWriter;
  readonly #maxFrames: number;
  readonly #maxBytes: number;
  readonly #pollMs: number;
  readonly #drainTimeoutMs: number;
  readonly #now: () => number;
  readonly #onError: (error: unknown) => void;
  readonly #queue: QueuedFrame[] = [];
  #queuedBytes = 0;
  #draining = false;
  #disposed = false;

  constructor(ring: RingWriter, options: RingFrameQueueOptions) {
    const maxFrames = options.maxFrames ?? DEFAULT_MAX_OUTBOUND_FRAMES;
    const maxBytes = options.maxBytes ?? DEFAULT_MAX_OUTBOUND_BYTES;
    const pollMs = options.pollMs ?? 20;
    const drainTimeoutMs = options.drainTimeoutMs ?? DEFAULT_OUTBOUND_DRAIN_TIMEOUT_MS;
    if (!Number.isInteger(maxFrames) || maxFrames <= 0) {
      throw new RingError(`maxFrames 非法: ${maxFrames}`);
    }
    if (!Number.isInteger(maxBytes) || maxBytes <= 0) {
      throw new RingError(`maxBytes 非法: ${maxBytes}`);
    }
    if (!Number.isFinite(pollMs) || pollMs < 0) {
      throw new RingError(`pollMs 非法: ${pollMs}`);
    }
    if (!Number.isFinite(drainTimeoutMs) || drainTimeoutMs < 0) {
      throw new RingError(`drainTimeoutMs 非法: ${drainTimeoutMs}`);
    }
    this.#ring = ring;
    this.#maxFrames = maxFrames;
    this.#maxBytes = maxBytes;
    this.#pollMs = pollMs;
    this.#drainTimeoutMs = drainTimeoutMs;
    this.#now = options.now ?? Date.now;
    this.#onError = options.onError;
  }

  get queuedFrames(): number {
    return this.#queue.length;
  }

  get queuedBytes(): number {
    return this.#queuedBytes;
  }

  enqueue(frame: Uint8Array, coalesceKey?: string): void {
    if (this.#disposed) return;
    if (this.#queue.length === 0 && this.#ring.tryWrite(frame)) {
      return;
    }
    // 即使走排队路径也立刻校验空帧/超容/关闭态（tryWrite 已在 queue 为空时校验过）。
    if (this.#queue.length > 0) {
      if (this.#ring.stats().closed) {
        throw new RingError('stdin 环形缓冲已关闭');
      }
      if (frame.length === 0) throw new RingError('不能写空帧');
      if (frame.length > this.#ring.capacity) {
        throw new RingError(`帧 ${frame.length} 超过缓冲区 ${this.#ring.capacity}`);
      }
    }

    if (coalesceKey) {
      const tailIndex = this.#queue.length - 1;
      const tail = this.#queue[tailIndex];
      if (tail && tail.coalesceKey === coalesceKey) {
        // 仅在队尾与紧邻的同 key 全量 didChange 原地合并，避免跨过请求/增量/didOpen/didClose。
        const nextBytes = this.#queuedBytes - tail.frame.length + frame.length;
        if (nextBytes > this.#maxBytes) {
          throw new RingError(
            `stdin 发送队列已满：排队 ${this.#queue.length} 帧 / ${nextBytes} 字节`,
          );
        }
        this.#queue[tailIndex] = { frame, coalesceKey };
        this.#queuedBytes = nextBytes;
        if (!this.#draining) {
          this.#draining = true;
          void this.#drain();
        }
        return;
      }
    }

    if (
      this.#queue.length >= this.#maxFrames ||
      this.#queuedBytes + frame.length > this.#maxBytes
    ) {
      throw new RingError(
        `stdin 发送队列已满：排队 ${this.#queue.length} 帧 / ${this.#queuedBytes + frame.length} 字节`,
      );
    }

    this.#queue.push({ frame, ...(coalesceKey ? { coalesceKey } : {}) });
    this.#queuedBytes += frame.length;
    if (!this.#draining) {
      this.#draining = true;
      void this.#drain();
    }
  }

  async #drain(): Promise<void> {
    try {
      let lastRead = this.#ring.stats().read;
      let stalledSince = this.#now();
      while (!this.#disposed && this.#queue.length > 0) {
        const next = this.#queue[0]!;
        if (this.#ring.tryWrite(next.frame)) {
          this.#queue.shift();
          this.#queuedBytes -= next.frame.length;
          lastRead = this.#ring.stats().read;
          stalledSince = this.#now();
          continue;
        }
        const currentRead = this.#ring.stats().read;
        if (currentRead !== lastRead) {
          lastRead = currentRead;
          stalledSince = this.#now();
        } else if (this.#drainTimeoutMs > 0 && this.#now() - stalledSince >= this.#drainTimeoutMs) {
          throw new RingError(
            `stdin 环形缓冲写入超时（${this.#drainTimeoutMs}ms），Worker 未消费输入`,
          );
        }
        await this.#ring.waitForReadAsync(this.#pollMs);
      }
    } catch (error) {
      this.#queue.length = 0;
      this.#queuedBytes = 0;
      if (!this.#disposed) {
        this.#onError(error);
      }
    } finally {
      this.#draining = false;
      if (!this.#disposed && this.#queue.length > 0) {
        this.#draining = true;
        void this.#drain();
      }
    }
  }

  dispose(): void {
    this.#disposed = true;
    this.#queue.length = 0;
    this.#queuedBytes = 0;
  }
}
