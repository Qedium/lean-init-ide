/**
 * wasm32 Emscripten 胶水（lean.mjs）的轻量适配层：
 * 将未修改的上游 32-bit Emscripten ES module 胶水接入自研环形缓冲 stdin、
 * 进程退出钩子与可配置 pthread 池，无需维护上游第三方包补丁。
 */

const STDIN_FD_READ_HOOK =
  'if(fd===0&&Module["lspStdin"]){' +
  'const s=Module["lspStdin"],cap=s.capacity,range=Math.floor(4294967296/cap)*cap,' +
  'ctrl=new Int32Array(s.buffer,0,4),data=new Uint8Array(s.buffer,16);' +
  'let w=Atomics.load(ctrl,0)>>>0,r=Atomics.load(ctrl,1)>>>0;' +
  'while(w===r&&Atomics.load(ctrl,2)===0){' +
  'if((typeof ENVIRONMENT_IS_PTHREAD==="undefined"||!ENVIRONMENT_IS_PTHREAD)&&typeof _emscripten_main_thread_process_queued_calls==="function")_emscripten_main_thread_process_queued_calls();' +
  'Atomics.wait(ctrl,0,w|0,50);' +
  'w=Atomics.load(ctrl,0)>>>0;' +
  'r=Atomics.load(ctrl,1)>>>0;' +
  '}' +
  'if((typeof ENVIRONMENT_IS_PTHREAD==="undefined"||!ENVIRONMENT_IS_PTHREAD)&&typeof _emscripten_main_thread_process_queued_calls==="function")_emscripten_main_thread_process_queued_calls();' +
  'if(typeof wasmMemory!=="undefined"&&HEAPU8.buffer!==wasmMemory.buffer){' +
  'if(typeof updateMemoryViews==="function")updateMemoryViews();' +
  '}' +
  'const u8=typeof wasmMemory!=="undefined"&&HEAPU8.buffer!==wasmMemory.buffer?new Uint8Array(wasmMemory.buffer):HEAPU8,' +
  'u32=typeof wasmMemory!=="undefined"&&HEAPU32.buffer!==wasmMemory.buffer?new Uint32Array(wasmMemory.buffer):HEAPU32;' +
  'let avail=(w-r+range)%range,total=0;' +
  'for(let k=0;k<iovcnt&&avail>0;k++){' +
  'const ptr=u32[(iov+k*8)>>>2],len=u32[(iov+k*8+4)>>>2],n=Math.min(len,avail);' +
  'if(n>0){' +
  'const off=r%cap,first=Math.min(n,cap-off);' +
  'u8.set(data.subarray(off,off+first),ptr);' +
  'if(n>first)u8.set(data.subarray(0,n-first),ptr+first);' +
  'r=(r+n)%range;avail-=n;total+=n;' +
  '}' +
  '}' +
  'Atomics.store(ctrl,1,r|0);' +
  'if(total>0)Atomics.notify(ctrl,1);' +
  'u32[pnum>>>2]=total;' +
  'return 0;' +
  '}';

/**
 * 为上游 wasm32 `lean.mjs` 注入 LSP stdin 环形缓冲、pthread 池大小与退出钩子。
 * 任意锚点缺失立即抛错，避免静默产出损坏的胶水。
 */
export const adaptWasm32Glue = (source: string, poolSize: number): string => {
  if (!Number.isInteger(poolSize) || poolSize < 1) {
    throw new Error(`Invalid wasm32 pthread poolSize: ${poolSize}`);
  }
  let glue = source;
  const replaceOnce = (target: string, replacement: string, label: string): void => {
    const index = glue.indexOf(target);
    if (index === -1) {
      throw new Error(`Unexpected wasm32 Lean glue format (missing ${label}).`);
    }
    glue = glue.slice(0, index) + replacement + glue.slice(index + target.length);
  };

  replaceOnce(
    'worker.postMessage({cmd:1,',
    'worker.postMessage({cmd:1,lspStdin:Module["lspStdin"],',
    'pthread postMessage',
  );
  replaceOnce(
    'var msgData=e.data;var cmd=msgData.cmd;if(cmd==1){',
    'var msgData=e.data;var cmd=msgData.cmd;if(cmd==1){Module["lspStdin"]=msgData.lspStdin;',
    'pthread init',
  );
  replaceOnce('var pthreadPoolSize=4;', `var pthreadPoolSize=${poolSize};`, 'pthreadPoolSize');

  // wasm32 的 callMain 是同步主循环，pthread 清理需通过 Emscripten proxiedFunctionTable 代理。
  const tableStart = glue.indexOf('var proxiedFunctionTable=[');
  const tableEnd = tableStart === -1 ? -1 : glue.indexOf('];', tableStart);
  if (tableStart === -1 || tableEnd === -1) {
    throw new Error('Unexpected wasm32 Lean glue format (missing proxiedFunctionTable).');
  }
  const tableEntries = glue
    .slice(tableStart + 'var proxiedFunctionTable=['.length, tableEnd)
    .split(',')
    .filter(Boolean);
  glue = `${glue.slice(0, tableEnd)},__emscripten_thread_cleanup${glue.slice(tableEnd)}`;

  replaceOnce(
    'function __emscripten_thread_cleanup(thread){thread>>>=0;if(!ENVIRONMENT_IS_PTHREAD)cleanupThread(thread);else postMessage({cmd:6,thread})}',
    `function __emscripten_thread_cleanup(thread){thread>>>=0;if(!ENVIRONMENT_IS_PTHREAD)cleanupThread(thread);else proxyToMainThread(${tableEntries.length},0,0,thread)}`,
    '__emscripten_thread_cleanup',
  );
  replaceOnce(
    'function _proc_exit(code){',
    'function _proc_exit(code){Module["lspProcessExit"]?.(code);',
    '_proc_exit',
  );
  replaceOnce(
    'getNewWorker(){if(PThread.unusedWorkers.length==0){',
    `getNewWorker(){if(PThread.unusedWorkers.length==0){throw new Error("Lean LSP exhausted its ${poolSize}-thread pool");`,
    'getNewWorker',
  );
  replaceOnce(
    'function _fd_read(fd,iov,iovcnt,pnum){',
    `function _fd_read(fd,iov,iovcnt,pnum){${STDIN_FD_READ_HOOK}`,
    '_fd_read',
  );

  return glue;
};
