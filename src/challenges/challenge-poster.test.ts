import { describe, expect, it, vi } from 'vitest';
import {
  buildPosterSpec,
  renderVictoryPosterDataUrl,
  wrapPosterText,
  type VictoryPosterInput,
} from './challenge-poster';

const baseInput = (locale: 'zh' | 'en'): VictoryPosterInput => ({
  locale,
  mode: 'verdict',
  title:
    locale === 'zh'
      ? '自然数减法满足 (a - b) + b = a 吗？'
      : 'Does natural subtraction satisfy (a - b) + b = a?',
  rank: 'S',
  badgesText: locale === 'zh' ? '⚡ 降维打击' : '⚡ Overkill',
  tiersText: '',
  bestChars: 96,
  elapsedLabel: '00:18',
  nickname: locale === 'zh' ? '小王同学' : 'Alex',
  siteUrl: 'https://criticalthinking.de5.net/zh/challenges/nat-sub-trap',
});

describe('通关战报海报生成', () => {
  it('能按视觉宽度合理折行并支持超长截断', () => {
    expect(wrapPosterText('', 10)).toEqual(['—']);
    expect(wrapPosterText('短标题', 20)).toEqual(['短标题']);
    const lines = wrapPosterText('非常长的数学证明题目需要自动分成多行显示以免越界被裁剪掉', 14, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.endsWith('…')).toBe(true);

    // 英文单词应整词换行，绝不在行尾被劈成两半（例如 omega -> o / mega）。
    const mixedLines = wrapPosterText('6F · 钱包安全锁：unfold 与 omega 自动破盾', 26, 3);
    expect(mixedLines.join('\n')).toContain('omega');
    expect(mixedLines.join('\n')).not.toMatch(/\bo\n+mega\b/);
    expect(mixedLines.join('\n')).toContain('unfold');
  });

  it('中英文海报规格文本完整且英文版不含任何中文字符', () => {
    const zhSpec = buildPosterSpec(baseInput('zh'));
    expect(zhSpec.width).toBe(1080);
    expect(zhSpec.height).toBe(1350);
    expect(zhSpec.stamp).toContain('GUILTY');
    expect(zhSpec.challengerLine).toContain('小王同学');
    expect(zhSpec.metrics).toHaveLength(4);

    const enSpec = buildPosterSpec({
      ...baseInput('en'),
      mode: 'bounty',
      tiersText: '🥉 Bronze · 🥈 Silver',
      nickname: '',
    });
    expect(enSpec.stamp).toBe('BOUNTY CLAIMED');
    expect(enSpec.challengerLine).toContain('Anonymous Prover');
    expect(JSON.stringify(enSpec)).not.toMatch(/[\u4e00-\u9fff]/);
  });

  it('在缺少 2D 上下文时返回 null，可用时渲染并输出 PNG DataURL', () => {
    const nullCanvas = { getContext: () => null } as unknown as HTMLCanvasElement;
    expect(renderVictoryPosterDataUrl(baseInput('zh'), () => nullCanvas)).toBeNull();

    const fakeGradient = { addColorStop: vi.fn() };
    const ctx = {
      createLinearGradient: vi.fn(() => fakeGradient),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      closePath: vi.fn(),
      roundRect: vi.fn(),
      rect: vi.fn(),
      fillText: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      arc: vi.fn(),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    };
    const okCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ctx),
      toDataURL: vi.fn(() => 'data:image/png;base64,MOCK'),
    } as unknown as HTMLCanvasElement;

    const url = renderVictoryPosterDataUrl(baseInput('zh'), () => okCanvas);
    expect(url).toBe('data:image/png;base64,MOCK');
    expect(okCanvas.width).toBe(1080);
    expect(okCanvas.height).toBe(1350);
    expect(ctx.fillText).toHaveBeenCalled();
    expect(okCanvas.toDataURL).toHaveBeenCalledWith('image/png');
  });

  it('折行处理超长单词、首尾空格与极小宽度上限，且不同模式/语言规格完整', () => {
    expect(wrapPosterText('   ', 10)).toEqual(['—']);
    expect(wrapPosterText('supercalifragilistic', 6, 3).every((line) => line.length <= 10)).toBe(
      true,
    );
    expect(wrapPosterText('abcdefghij', 4, 1)).toHaveLength(1);
    expect(wrapPosterText('a b c d e f', 4, 2)).toHaveLength(2);
    expect(wrapPosterText('word   next', 50)).toEqual(['word next']);
    expect(wrapPosterText('x', 0)).toEqual(['x']);

    const zhPlain = buildPosterSpec({
      ...baseInput('zh'),
      mode: 'bugfix',
      badgesText: '',
      tiersText: '',
      nickname: '  ',
      title: '',
    });
    expect(zhPlain.stamp).toContain('PATCHED');
    expect(zhPlain.metrics[0]?.value).toBe('独立构造');
    expect(zhPlain.challengerLine).toContain('匿名数学侦探');
    expect(zhPlain.titleLines).toEqual(['—']);

    const enClassic = buildPosterSpec({
      ...baseInput('en'),
      mode: 'classic',
      badgesText: '',
      tiersText: '🥉',
      nickname: '  ',
    });
    expect(enClassic.stamp).toBe('Q.E.D. VERIFIED');
    expect(enClassic.metrics[0]?.value).toBe('Custom Proof');
    expect(enClassic.metrics[3]).toEqual({ label: 'BOUNTY TIERS', value: '🥉' });
    expect(enClassic.challengerLine).toContain('Anonymous Prover');

    const enNoTiers = buildPosterSpec({
      ...baseInput('en'),
      mode: 'classic',
      badgesText: 'handcrafted',
      tiersText: '',
      nickname: 'Alex',
    });
    expect(enNoTiers.metrics[3]).toEqual({ label: 'ARCADE RANK', value: 'Rank S' });
    expect(enNoTiers.challengerLine).toBe('Challenger: Alex');

    const zhTiers = buildPosterSpec({
      ...baseInput('zh'),
      mode: 'verdict',
      badgesText: 'x',
      tiersText: '🥉',
      nickname: '小王',
    });
    expect(zhTiers.metrics[3]).toEqual({ label: '悬赏勋章', value: '🥉' });
    expect(zhTiers.challengerLine).toBe('挑战者：小王');

    const zhNoTiers = buildPosterSpec({ ...baseInput('zh'), tiersText: '', nickname: '小王' });
    expect(zhNoTiers.metrics[3]).toEqual({ label: '验证评级', value: 'S 级证明' });
  });

  it('画布缺少 roundRect 时回退 rect，并覆盖全部四种模式与多行标题绘制', () => {
    const gradient = { addColorStop: vi.fn() };
    const ctx = {
      createLinearGradient: vi.fn(() => gradient),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      closePath: vi.fn(),
      rect: vi.fn(),
      fillText: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      arc: vi.fn(),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    };
    const canvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ctx),
      toDataURL: vi.fn(() => 'data:image/png;base64,MOCK'),
    } as unknown as HTMLCanvasElement;

    for (const mode of ['verdict', 'bugfix', 'bounty', 'classic'] as const) {
      expect(
        renderVictoryPosterDataUrl(
          {
            ...baseInput('en'),
            mode,
            title: 'A very long title that should wrap across multiple lines for rendering checks',
          },
          () => canvas,
        ),
      ).toBe('data:image/png;base64,MOCK');
    }
    expect(ctx.rect).toHaveBeenCalled();
  });
});
