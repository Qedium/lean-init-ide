import { describe, expect, it, vi } from 'vitest';
import { adaptWasm32Glue } from './lean-wasm32-glue';
import { RING_CONTROL_BYTES, RingWriter } from './lean-wasm64-frames';

const MINIMAL_UPSTREAM_GLUE = [
  'var pthreadPoolSize=4;',
  'function boot(){worker.postMessage({cmd:1,urlOrBlob:1});}',
  'function handleMessage(e){var msgData=e.data;var cmd=msgData.cmd;if(cmd==1){initPthread();}}',
  'var proxiedFunctionTable=[fn0,fn1];',
  'function __emscripten_thread_cleanup(thread){thread>>>=0;if(!ENVIRONMENT_IS_PTHREAD)cleanupThread(thread);else postMessage({cmd:6,thread})}',
  'function _proc_exit(code){exitJS(code);}',
  'var PThread={getNewWorker(){if(PThread.unusedWorkers.length==0){allocate();}}};',
  'function _fd_read(fd,iov,iovcnt,pnum){return 8;}',
].join('\n');

describe('adaptWasm32Glue', () => {
  it('注入全部 wasm32 LSP 钩子并正确计算 proxiedFunctionTable 索引', () => {
    const adapted = adaptWasm32Glue(MINIMAL_UPSTREAM_GLUE, 16);

    expect(adapted).toContain('var pthreadPoolSize=16;');
    expect(adapted).toContain(
      'worker.postMessage({cmd:1,lspStdin:Module["lspStdin"],urlOrBlob:1})',
    );
    expect(adapted).toContain('if(cmd==1){Module["lspStdin"]=msgData.lspStdin;');
    expect(adapted).toContain('var proxiedFunctionTable=[fn0,fn1,__emscripten_thread_cleanup];');
    expect(adapted).toContain('else proxyToMainThread(2,0,0,thread)');
    expect(adapted).toContain('function _proc_exit(code){Module["lspProcessExit"]?.(code);');
    expect(adapted).toContain('throw new Error("Lean LSP exhausted its 16-thread pool")');
    expect(adapted).toContain('if(fd===0&&Module["lspStdin"]){');
    expect(adapted).toContain('_emscripten_main_thread_process_queued_calls');
    expect(adapted).toContain('updateMemoryViews');
    expect(adapted).toContain('Atomics.notify(ctrl,1)');
  });

  it('缺少关键锚点或 poolSize 非法时立即抛错', () => {
    expect(() => adaptWasm32Glue(MINIMAL_UPSTREAM_GLUE, 0)).toThrow(/poolSize/);
    expect(() => adaptWasm32Glue(MINIMAL_UPSTREAM_GLUE, 1.5)).toThrow(/poolSize/);
    expect(() => adaptWasm32Glue('var x = 1;', 8)).toThrow(/Unexpected wasm32 Lean glue format/);
  });

  it('proxiedFunctionTable 缺失或未闭合时拒绝产出损坏胶水', () => {
    const withoutTable = MINIMAL_UPSTREAM_GLUE.replace('var proxiedFunctionTable=[fn0,fn1];', '');
    expect(() => adaptWasm32Glue(withoutTable, 8)).toThrow(/proxiedFunctionTable/);

    const unterminated = MINIMAL_UPSTREAM_GLUE.replace(
      'var proxiedFunctionTable=[fn0,fn1];',
      'var proxiedFunctionTable=[fn0,fn1',
    );
    expect(() => adaptWasm32Glue(unterminated, 8)).toThrow(/proxiedFunctionTable/);
  });

  it('注入的 32 位 _fd_read 钩子与 RingWriter 完整互通（含环绕与 EOF）', () => {
    const adapted = adaptWasm32Glue(MINIMAL_UPSTREAM_GLUE, 8);
    const fnStart = adapted.indexOf('function _fd_read(fd,iov,iovcnt,pnum){');
    const fdReadSource = adapted.slice(fnStart);

    const capacity = 16;
    const sab = new SharedArrayBuffer(RING_CONTROL_BYTES + capacity);
    const writer = new RingWriter(sab, capacity);

    const heap = new ArrayBuffer(256);
    const HEAPU8 = new Uint8Array(heap);
    const HEAPU32 = new Uint32Array(heap);
    const Module = { lspStdin: { buffer: sab, capacity } };

    const fdRead = new Function('Module', 'HEAPU8', 'HEAPU32', `${fdReadSource}\nreturn _fd_read;`)(
      Module,
      HEAPU8,
      HEAPU32,
    ) as (fd: number, iov: number, iovcnt: number, pnum: number) => number;

    // 写入 10 字节并分 2 个 iov（4 + 6）读取，验证 32 位 iov 指针布局。
    writer.write(new TextEncoder().encode('0123456789'));
    HEAPU32[0] = 64; // iov[0].ptr
    HEAPU32[1] = 4; // iov[0].len
    HEAPU32[2] = 80; // iov[1].ptr
    HEAPU32[3] = 6; // iov[1].len
    const pnum = 32;
    expect(fdRead(0, 0, 2, pnum)).toBe(0);
    expect(HEAPU32[pnum >>> 2]).toBe(10);
    expect(new TextDecoder().decode(HEAPU8.subarray(64, 68))).toBe('0123');
    expect(new TextDecoder().decode(HEAPU8.subarray(80, 86))).toBe('456789');

    // 再写 12 字节触发环形缓冲跨尾绕回（10 + 12 = 22 > 16），验证无缝拼接。
    writer.write(new TextEncoder().encode('abcdefghijkl'));
    HEAPU32[0] = 100;
    HEAPU32[1] = 12;
    expect(fdRead(0, 0, 1, pnum)).toBe(0);
    expect(HEAPU32[pnum >>> 2]).toBe(12);
    expect(new TextDecoder().decode(HEAPU8.subarray(100, 112))).toBe('abcdefghijkl');

    // 关闭 stdin 后立即返回 EOF（total = 0）。
    writer.close();
    expect(fdRead(0, 0, 1, pnum)).toBe(0);
    expect(HEAPU32[pnum >>> 2]).toBe(0);

    // 非 stdin（fd != 0）回落到原实现（这里 mock 返回 8）。
    expect(fdRead(1, 0, 1, pnum)).toBe(8);
  });

  it('Atomics.wait 期间泵送主线程代理队列、唤醒后刷新扩容后的 Wasm 内存视图并通知 ctrl[1]', () => {
    const adapted = adaptWasm32Glue(MINIMAL_UPSTREAM_GLUE, 8);
    const fnStart = adapted.indexOf('function _fd_read(fd,iov,iovcnt,pnum){');
    const fdReadSource = adapted.slice(fnStart);

    const capacity = 32;
    const sab = new SharedArrayBuffer(RING_CONTROL_BYTES + capacity);
    const writer = new RingWriter(sab, capacity);
    const Module = { lspStdin: { buffer: sab, capacity } };

    const oldBuffer = new ArrayBuffer(256);
    const grownBuffer = new ArrayBuffer(512);
    const wasmMemory = { buffer: oldBuffer };
    let pumped = 0;
    let updatedViews = 0;

    // 模拟在等待 stdin 期间：第一次泵送代理队列时发生并发 memory.grow() 并有新数据到达。
    const processQueued = vi.fn(() => {
      pumped += 1;
      if (pumped === 1) {
        wasmMemory.buffer = grownBuffer;
        const grownU32 = new Uint32Array(grownBuffer);
        grownU32[0] = 64; // iov[0].ptr
        grownU32[1] = 5; // iov[0].len
        writer.write(new TextEncoder().encode('hello'));
      }
    });

    const waitSpy = vi.spyOn(Atomics, 'wait').mockReturnValue('not-equal');
    const notifySpy = vi.spyOn(Atomics, 'notify');
    try {
      const runner = new Function(
        'Module',
        'wasmMemory',
        'ENVIRONMENT_IS_PTHREAD',
        '_emscripten_main_thread_process_queued_calls',
        'onViewsUpdated',
        `var HEAPU8 = new Uint8Array(wasmMemory.buffer);
         var HEAPU32 = new Uint32Array(wasmMemory.buffer);
         function updateMemoryViews() {
           HEAPU8 = new Uint8Array(wasmMemory.buffer);
           HEAPU32 = new Uint32Array(wasmMemory.buffer);
           onViewsUpdated();
         }
         ${fdReadSource}
         return { fdRead: _fd_read, getViews: () => ({ HEAPU8, HEAPU32 }) };`,
      )(Module, wasmMemory, false, processQueued, () => {
        updatedViews += 1;
      }) as {
        fdRead: (fd: number, iov: number, iovcnt: number, pnum: number) => number;
        getViews: () => { HEAPU8: Uint8Array; HEAPU32: Uint32Array };
      };

      const pnum = 32;
      expect(runner.fdRead(0, 0, 1, pnum)).toBe(0);
      expect(processQueued).toHaveBeenCalled();
      expect(updatedViews).toBe(1);
      const { HEAPU8, HEAPU32 } = runner.getViews();
      expect(HEAPU8.buffer).toBe(grownBuffer);
      expect(HEAPU32[pnum >>> 2]).toBe(5);
      expect(new TextDecoder().decode(HEAPU8.subarray(64, 69))).toBe('hello');
      expect(notifySpy).toHaveBeenCalledWith(expect.any(Int32Array), 1);
    } finally {
      waitSpy.mockRestore();
      notifySpy.mockRestore();
    }
  });
});
