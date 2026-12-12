import { describe, expect, it } from 'vitest';
import { createStatusCoordinator, type StatusKind } from './status-coordinator';

describe('createStatusCoordinator', () => {
  it('内核 Init 与扩展库 Std 并发下载时合并展示且不互相覆盖闪烁', () => {
    const history: Array<{ text: string; kind: StatusKind }> = [];
    const coord = createStatusCoordinator((text, kind) => history.push({ text, kind }), '未启动');

    // 启动 Lean 并开始下载 Init 分片
    coord.setBaseStatus('正在下载/加载 Lean 内核…', 'loading');
    coord.setCoreDownloadStatus('12.4 / 92.1 MB');
    expect(history.at(-1)).toEqual({ text: '12.4 / 92.1 MB', kind: 'loading' });

    // 并发点击下载 Std：合并显示两侧进度，不再交替闪现
    coord.setExtensionDownloadStatus('下载 Std · 0%');
    expect(history.at(-1)).toEqual({
      text: '12.4 / 92.1 MB · 下载 Std · 0%',
      kind: 'loading',
    });

    coord.setCoreDownloadStatus('24.0 / 92.1 MB');
    expect(history.at(-1)).toEqual({
      text: '24.0 / 92.1 MB · 下载 Std · 0%',
      kind: 'loading',
    });

    coord.setExtensionDownloadStatus('下载 Std · 35%');
    expect(history.at(-1)).toEqual({
      text: '24.0 / 92.1 MB · 下载 Std · 35%',
      kind: 'loading',
    });

    // Init 先下载完进入就绪态，但 Std 仍在下载：保持显示 Std 进度，不被就绪态覆盖闪烁
    coord.setCoreDownloadStatus('启动 LSP…');
    expect(history.at(-1)).toEqual({
      text: '启动 LSP… · 下载 Std · 35%',
      kind: 'loading',
    });

    coord.setBaseStatus('LSP 就绪', 'ready');
    expect(history.at(-1)).toEqual({ text: '下载 Std · 35%', kind: 'loading' });

    // Std 下载完成清除扩展槽位后，自然落回基础状态
    coord.setExtensionDownloadStatus(null);
    expect(history.at(-1)).toEqual({ text: 'LSP 就绪', kind: 'ready' });
  });

  it('扩展库先于 Init 完成并触发重启时，能正确切回重启与新一轮加载状态', () => {
    const history: Array<{ text: string; kind: StatusKind }> = [];
    const coord = createStatusCoordinator((text, kind) => history.push({ text, kind }), '未启动');

    coord.setCoreDownloadStatus('30.0 / 92.1 MB');
    coord.setExtensionDownloadStatus('下载 Std · 80%');
    expect(history.at(-1)).toEqual({
      text: '30.0 / 92.1 MB · 下载 Std · 80%',
      kind: 'loading',
    });

    // 扩展下载结束（finally 清除），随后发起重启
    coord.setExtensionDownloadStatus(null);
    expect(history.at(-1)).toEqual({ text: '30.0 / 92.1 MB', kind: 'loading' });

    coord.setBaseStatus('正在重启以加载扩展库…', 'loading');
    expect(history.at(-1)).toEqual({ text: '正在重启以加载扩展库…', kind: 'loading' });

    // 重启后核心进度清零，直到新分片到达或就绪
    coord.setBaseStatus('LSP 就绪', 'ready');
    expect(history.at(-1)).toEqual({ text: 'LSP 就绪', kind: 'ready' });
  });

  it('重复设置相同文案和状态时不触发多余 DOM 更新，且支持单独清除核心进度', () => {
    const history: Array<{ text: string; kind: StatusKind }> = [];
    const coord = createStatusCoordinator((text, kind) => history.push({ text, kind }), '未启动');

    coord.setBaseStatus('未启动', 'idle');
    coord.setBaseStatus('未启动', 'idle');
    expect(history).toHaveLength(1);

    coord.setCoreDownloadStatus('10.0 / 92.1 MB');
    coord.setCoreDownloadStatus('10.0 / 92.1 MB');
    expect(history).toHaveLength(2);

    coord.setCoreDownloadStatus(null);
    expect(history.at(-1)).toEqual({ text: '未启动', kind: 'idle' });
  });
});
