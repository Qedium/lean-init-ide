import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getArcadeNickname, NICKNAME_STORAGE_KEY } from '../challenges/challenge-fx';
import { CHALLENGE_PROGRESS_KEY } from '../challenges/challenge-progress';
import { challengePath, CHALLENGES, type Challenge } from '../challenges/challenges';
import { computeChallengeRank } from '../challenges/proof-tower';
import { challengesMessagesFor } from '../i18n/challenges';
import type { Locale } from '../i18n/core';
import { analyzeProofStyle } from '../lean/exercise';
import type { VerificationVerdict } from '../lean/verification-oracle';
import { badgeLabel, formatRecordSummary } from './challenge-progress-ui';
import { createChallengeResultController } from './challenge-result-controller';

const RESULT_DOM = `
  <p data-role="challenge-record" hidden></p>
  <section data-role="challenge-result" hidden>
    <p data-role="result-title"></p>
    <p data-role="result-badges"></p>
    <p data-role="result-tiers" hidden></p>
    <p data-role="result-chars"></p>
    <span data-role="result-new-record" hidden></span>
    <span data-role="result-rank"></span>
    <button type="button" data-role="copy-card"></button>
    <span data-role="result-copy-status" hidden></span>
    <input data-role="poster-nickname" />
    <button type="button" data-role="generate-poster"></button>
    <a data-role="download-poster" hidden></a>
    <p data-role="poster-status" hidden></p>
    <div data-role="poster-preview" hidden>
      <img data-role="poster-image" />
    </div>
  </section>
`;

const COMPACT_CLASSIC_PROOF = `def double : Nat → Nat
  | 0 => 0
  | n + 1 => double n + 2

theorem double_eq_two_mul (n : Nat) : double n = 2 * n := by
  induction n <;> simp [double]
`;

const findChallenge = (slug: string): Challenge => {
  const found = CHALLENGES.find((item) => item.slug === slug);
  if (!found) throw new Error(`missing challenge fixture: ${slug}`);
  return found;
};

const oracleVerdict = (ok: boolean): VerificationVerdict => ({
  ok,
  provider: 'lean-kernel-lsp',
  reason: ok ? 'verified' : 'unverified-fallback',
  targets: [],
  axiomReports: [],
  disallowedAxioms: [],
  userDiagnostics: [],
  oracleDiagnostics: [],
});

const flush = () =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0);
  });

const snapshotRecord = (slug: string) => {
  const raw = localStorage.getItem(CHALLENGE_PROGRESS_KEY);
  if (!raw) return null;
  const parsed = JSON.parse(raw) as { challenges: Record<string, unknown> };
  return parsed.challenges[slug] ?? null;
};

const seedRecord = (slug: string, record: unknown) => {
  localStorage.setItem(
    CHALLENGE_PROGRESS_KEY,
    JSON.stringify({ version: 1, challenges: { [slug]: record } }),
  );
};

const stubClipboard = (writeText: (text: string) => Promise<void> = async () => undefined) => {
  const spy = vi.fn(writeText);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: spy },
    configurable: true,
  });
  return spy;
};

type Fixture = {
  controller: ReturnType<typeof createChallengeResultController>;
  setCode: (code: string) => void;
  onRefreshTimer: ReturnType<typeof vi.fn>;
  q: <T extends HTMLElement>(role: string) => T | null;
};

const mountController = (
  challenge: Challenge,
  options: { locale?: Locale; html?: string } = {},
): Fixture => {
  const locale = options.locale ?? 'zh';
  document.body.innerHTML = options.html ?? RESULT_DOM;
  const root = document.body;
  let code = challenge.starter[locale];
  const onRefreshTimer = vi.fn();
  const controller = createChallengeResultController({
    root,
    locale,
    challenge,
    startedAt: Date.now() - 65_000,
    getCode: () => code,
    isSfxEnabled: () => false,
    onRefreshTimer,
  });
  return {
    controller,
    setCode: (next) => {
      code = next;
    },
    onRefreshTimer,
    q: <T extends HTMLElement>(role: string) => root.querySelector<T>(`[data-role="${role}"]`),
  };
};

const submit = (
  fixture: Fixture,
  code: string,
  diagnostics: Array<{ severity?: number; message?: string }> = [],
  oracle?: VerificationVerdict | null,
) => {
  fixture.setCode(code);
  fixture.controller.handleDiagnostics(diagnostics, oracle);
};

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '';
});

afterEach(() => {
  localStorage.clear();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
});

describe('初始化与署名持久化', () => {
  it('无历史战绩时隐藏战绩摘要并回填本地署名', () => {
    localStorage.setItem(NICKNAME_STORAGE_KEY, '数学侦探');
    const fixture = mountController(findChallenge('double-induction'));
    const record = fixture.q<HTMLElement>('challenge-record');
    const nickname = fixture.q<HTMLInputElement>('poster-nickname');
    expect(record?.hidden).toBe(true);
    expect(record?.textContent).toBe('');
    expect(nickname?.value).toBe('数学侦探');
    expect(getArcadeNickname()).toBe('数学侦探');
  });

  it('输入署名时去除首尾空白并截断到 24 个字符', () => {
    const fixture = mountController(findChallenge('double-induction'));
    const nickname = fixture.q<HTMLInputElement>('poster-nickname');
    if (!nickname) throw new Error('missing nickname input');
    nickname.value = '  新名字  ';
    nickname.dispatchEvent(new Event('input'));
    expect(localStorage.getItem(NICKNAME_STORAGE_KEY)).toBe('新名字');

    nickname.value = `  ${'a'.repeat(30)}  `;
    nickname.dispatchEvent(new Event('input'));
    expect(localStorage.getItem(NICKNAME_STORAGE_KEY)).toBe('a'.repeat(24));
  });

  it('存在历史战绩时展示格式化摘要', () => {
    const challenge = findChallenge('double-induction');
    const t = challengesMessagesFor('zh');
    seedRecord(challenge.slug, {
      solved: true,
      badges: ['handcrafted'],
      tiers: [],
      bestChars: 88,
    });
    const fixture = mountController(challenge);
    const recordEl = fixture.q<HTMLElement>('challenge-record');
    expect(recordEl?.hidden).toBe(false);
    expect(recordEl?.textContent).toBe(
      t.detail.existingRecord(
        formatRecordSummary(t, {
          solved: true,
          badges: ['handcrafted'],
          tiers: [],
          bestChars: 88,
        }),
      ),
    );
  });
});

describe('经典模式通关结算', () => {
  it('有效证明提交后展示通关文案、战绩、评级并写入本地存档', async () => {
    const challenge = findChallenge('double-induction');
    const t = challengesMessagesFor('zh');
    const code = challenge.solution.zh;
    const style = analyzeProofStyle(code);
    const solutionChars = analyzeProofStyle(challenge.solution.zh).codeChars;
    const writeText = stubClipboard();
    const fixture = mountController(challenge);

    submit(fixture, code, [], oracleVerdict(true));

    const badgeText = style.badges.map((badge) => badgeLabel(t, badge)).join(' · ');
    const rank = computeChallengeRank(style.codeChars, solutionChars);

    expect(fixture.q<HTMLElement>('challenge-result')?.hidden).toBe(false);
    expect(fixture.q<HTMLElement>('result-title')?.textContent).toBe(t.detail.solvedTitle);
    expect(fixture.q<HTMLElement>('result-badges')?.textContent).toBe(
      t.detail.solvedBadges(badgeText),
    );
    const tiersEl = fixture.q<HTMLElement>('result-tiers');
    expect(tiersEl?.hidden).toBe(true);
    expect(tiersEl?.textContent).toBe('');
    expect(fixture.q<HTMLElement>('result-chars')?.textContent).toBe(
      t.detail.bestChars(style.codeChars),
    );
    expect(fixture.q<HTMLElement>('result-new-record')?.hidden).toBe(false);
    expect(fixture.q<HTMLElement>('result-rank')?.textContent).toBe(t.detail.rankLabel(rank));
    expect(fixture.onRefreshTimer).toHaveBeenCalledTimes(1);

    const recordEl = fixture.q<HTMLElement>('challenge-record');
    expect(recordEl?.hidden).toBe(false);
    expect(recordEl?.textContent).toBe(
      t.detail.existingRecord(
        formatRecordSummary(t, {
          solved: true,
          badges: style.badges,
          tiers: [],
          bestChars: style.codeChars,
        }),
      ),
    );

    expect(snapshotRecord(challenge.slug)).toEqual({
      solved: true,
      badges: style.badges,
      tiers: [],
      bestChars: style.codeChars,
    });

    const resultEl = fixture.q<HTMLElement>('challenge-result');
    expect(resultEl?.querySelectorAll('[data-role="confetti-burst"]')).toHaveLength(1);

    fixture.q<HTMLButtonElement>('copy-card')?.click();
    await flush();
    const expectedShare = `${t.detail.shareText(challenge.title.zh, badgeText, style.codeChars)}
${location.origin}${challengePath('zh', challenge.slug)}`;
    expect(writeText).toHaveBeenCalledWith(expectedShare);
    const copyStatus = fixture.q<HTMLElement>('result-copy-status');
    expect(copyStatus?.hidden).toBe(false);
    expect(copyStatus?.textContent).toBe(t.detail.copyCardDone);
    expect(copyStatus?.className).toContain('text-ok');

    fixture.q<HTMLButtonElement>('generate-poster')?.click();
    const posterStatus = fixture.q<HTMLElement>('poster-status');
    expect(posterStatus?.hidden).toBe(false);
    expect(posterStatus?.textContent).toBe(t.detail.poster.unavailable);
    expect(posterStatus?.className).toContain('text-err');
  });

  it('同一解法重复提交不重复触发彩带庆祝', () => {
    const challenge = findChallenge('double-induction');
    const fixture = mountController(challenge);
    const code = challenge.solution.zh;
    submit(fixture, code, [], oracleVerdict(true));
    const resultEl = fixture.q<HTMLElement>('challenge-result');
    expect(resultEl?.querySelectorAll('[data-role="confetti-burst"]')).toHaveLength(1);
    resultEl?.querySelector('[data-role="confetti-burst"]')?.remove();

    submit(fixture, code, [], oracleVerdict(true));
    expect(fixture.onRefreshTimer).toHaveBeenCalledTimes(2);
    expect(fixture.q<HTMLElement>('result-new-record')?.hidden).toBe(true);
    expect(resultEl?.querySelectorAll('[data-role="confetti-burst"]')).toHaveLength(0);
  });

  it('更长解法不刷新最短纪录而更短解法刷新并显示新纪录', () => {
    const challenge = findChallenge('double-induction');
    const t = challengesMessagesFor('zh');
    const fixture = mountController(challenge);
    const solution = challenge.solution.zh;
    const longCode = solution.replace(
      '    omega\n',
      '    have unused : True := trivial\n    omega\n',
    );
    const longStyle = analyzeProofStyle(longCode);
    const compactStyle = analyzeProofStyle(COMPACT_CLASSIC_PROOF);
    expect(longStyle.codeChars).toBeGreaterThan(compactStyle.codeChars);

    submit(fixture, longCode, [], oracleVerdict(true));
    expect(fixture.q<HTMLElement>('result-chars')?.textContent).toBe(
      t.detail.bestChars(longStyle.codeChars),
    );
    expect(fixture.q<HTMLElement>('result-new-record')?.hidden).toBe(false);

    submit(fixture, COMPACT_CLASSIC_PROOF, [], oracleVerdict(true));
    expect(fixture.q<HTMLElement>('result-chars')?.textContent).toBe(
      t.detail.bestChars(compactStyle.codeChars),
    );
    expect(fixture.q<HTMLElement>('result-new-record')?.hidden).toBe(false);
    expect(snapshotRecord(challenge.slug)).toMatchObject({ bestChars: compactStyle.codeChars });

    submit(fixture, longCode, [], oracleVerdict(true));
    expect(fixture.q<HTMLElement>('result-chars')?.textContent).toBe(
      t.detail.bestChars(compactStyle.codeChars),
    );
    expect(fixture.q<HTMLElement>('result-new-record')?.hidden).toBe(true);
  });

  it('再次通关会累积历史流派勋章并按本次写法展示点亮结果', () => {
    const challenge = findChallenge('double-induction');
    const t = challengesMessagesFor('zh');
    const fixture = mountController(challenge);
    const automationCode = challenge.solution.zh;
    const manualCode = challenge.tactics[1]?.insert.zh;
    if (!manualCode) throw new Error('missing manual tactic');
    const manualStyle = analyzeProofStyle(manualCode);
    expect(manualStyle.badges).toEqual(['handcrafted']);

    submit(fixture, automationCode, [], oracleVerdict(true));
    submit(fixture, manualCode, [], oracleVerdict(true));

    expect(fixture.q<HTMLElement>('result-badges')?.textContent).toBe(
      t.detail.solvedBadges(badgeLabel(t, 'handcrafted')),
    );
    const bestChars = Math.min(analyzeProofStyle(automationCode).codeChars, manualStyle.codeChars);
    expect(snapshotRecord(challenge.slug)).toMatchObject({
      badges: ['automation', 'handcrafted'],
      bestChars,
    });
    expect(fixture.q<HTMLElement>('challenge-record')?.textContent).toBe(
      t.detail.existingRecord(
        formatRecordSummary(t, {
          solved: true,
          badges: ['automation', 'handcrafted'],
          tiers: [],
          bestChars,
        }),
      ),
    );
  });

  it('错误诊断、sorry 诊断或缺失 oracle 判定时隐藏结果并清空分享文本', async () => {
    const challenge = findChallenge('double-induction');
    const writeText = stubClipboard();
    const fixture = mountController(challenge);
    submit(fixture, challenge.solution.zh, [], oracleVerdict(true));
    const resultEl = fixture.q<HTMLElement>('challenge-result');
    resultEl?.querySelector('[data-role="confetti-burst"]')?.remove();

    submit(
      fixture,
      challenge.solution.zh,
      [{ severity: 1, message: 'unknown identifier' }],
      oracleVerdict(true),
    );
    expect(resultEl?.hidden).toBe(true);
    expect(fixture.onRefreshTimer).toHaveBeenCalledTimes(1);

    fixture.q<HTMLButtonElement>('copy-card')?.click();
    await flush();
    expect(writeText).toHaveBeenLastCalledWith(
      `\n${location.origin}${challengePath('zh', challenge.slug)}`,
    );

    submit(
      fixture,
      challenge.solution.zh,
      [{ severity: 2, message: "declaration uses 'sorry'" }],
      oracleVerdict(true),
    );
    expect(resultEl?.hidden).toBe(true);

    submit(fixture, challenge.solution.zh, [], oracleVerdict(false));
    expect(resultEl?.hidden).toBe(true);

    submit(fixture, challenge.solution.zh, []);
    expect(resultEl?.hidden).toBe(true);

    submit(fixture, challenge.starter.zh, [], oracleVerdict(true));
    expect(resultEl?.hidden).toBe(true);

    submit(
      fixture,
      challenge.solution.zh.replace('double_eq_two_mul', 'double_eq_other'),
      [],
      oracleVerdict(true),
    );
    expect(resultEl?.hidden).toBe(true);
    expect(fixture.onRefreshTimer).toHaveBeenCalledTimes(1);
  });

  it('隐藏后再次通关会恢复结果展示且不重复触发庆祝', () => {
    const challenge = findChallenge('double-induction');
    const fixture = mountController(challenge);
    const resultEl = fixture.q<HTMLElement>('challenge-result');
    submit(fixture, challenge.solution.zh, [], oracleVerdict(true));
    resultEl?.querySelector('[data-role="confetti-burst"]')?.remove();
    submit(fixture, challenge.solution.zh, [{ severity: 1, message: 'boom' }], oracleVerdict(true));
    expect(resultEl?.hidden).toBe(true);

    submit(fixture, challenge.solution.zh, [], oracleVerdict(true));
    expect(resultEl?.hidden).toBe(false);
    expect(resultEl?.querySelectorAll('[data-role="confetti-burst"]')).toHaveLength(0);
    expect(fixture.onRefreshTimer).toHaveBeenCalledTimes(2);
  });

  it('复制失败时回显失败文案与错误样式类', async () => {
    const challenge = findChallenge('double-induction');
    const t = challengesMessagesFor('zh');
    stubClipboard(async () => {
      throw new Error('denied');
    });
    const fixture = mountController(challenge);
    submit(fixture, challenge.solution.zh, [], oracleVerdict(true));
    fixture.q<HTMLButtonElement>('copy-card')?.click();
    await flush();
    const status = fixture.q<HTMLElement>('result-copy-status');
    expect(status?.textContent).toBe(t.detail.copyCardFailed);
    expect(status?.className).toContain('text-err');
  });
});

describe('判题模式', () => {
  it('真假审判庭按正确候选与受保护结论判定并允许无 oracle 目标', () => {
    const challenge = findChallenge('nat-sub-trap');
    const fixture = mountController(challenge);
    const resultEl = fixture.q<HTMLElement>('challenge-result');
    const conclusion = challenge.requiredConclusion ?? '';
    expect(conclusion.length).toBeGreaterThan(0);

    submit(fixture, `theorem verdict_true (a b : Nat) : ${conclusion} := by\n  rfl\n`, []);
    expect(resultEl?.hidden).toBe(true);

    submit(fixture, 'theorem verdict_false : True := by\n  trivial\n', []);
    expect(resultEl?.hidden).toBe(true);

    submit(fixture, challenge.solution.zh, []);
    expect(resultEl?.hidden).toBe(false);
    expect(fixture.q<HTMLElement>('result-tiers')?.hidden).toBe(true);
    expect(fixture.onRefreshTimer).toHaveBeenCalledTimes(1);
  });

  it('契约修复模式要求 oracle 通过且保留核心结论', () => {
    const challenge = findChallenge('budget-withdraw');
    const fixture = mountController(challenge);
    const resultEl = fixture.q<HTMLElement>('challenge-result');
    const solution = challenge.solution.zh;

    submit(fixture, solution, []);
    expect(resultEl?.hidden).toBe(true);
    submit(fixture, solution, [], oracleVerdict(false));
    expect(resultEl?.hidden).toBe(true);

    const tampered = solution.replace(
      'withdraw balance amount + amount = balance',
      'withdraw balance amount + amount = amount',
    );
    submit(fixture, tampered, [], oracleVerdict(true));
    expect(resultEl?.hidden).toBe(true);

    submit(fixture, solution, [], oracleVerdict(true));
    expect(resultEl?.hidden).toBe(false);
  });

  it('悬赏模式按槽位累积并展示已点亮层级', () => {
    const challenge = findChallenge('collatz-bounty');
    const t = challengesMessagesFor('zh');
    const fixture = mountController(challenge);
    const resultEl = fixture.q<HTMLElement>('challenge-result');
    const starter = challenge.starter.zh;
    const bronzeSolved = starter.replace(
      'theorem tier_bronze : collatzStep (collatzStep 6) = 10 := by\n  sorry',
      'theorem tier_bronze : collatzStep (collatzStep 6) = 10 := by\n  decide',
    );
    expect(bronzeSolved).not.toBe(starter);
    const silverCode = challenge.tactics[0]?.insert.zh;
    if (!silverCode) throw new Error('missing bounty tactic');

    submit(
      fixture,
      bronzeSolved,
      [{ severity: 2, message: "declaration uses 'sorry'" }],
      oracleVerdict(true),
    );
    expect(resultEl?.hidden).toBe(false);
    const tiersEl = fixture.q<HTMLElement>('result-tiers');
    expect(tiersEl?.hidden).toBe(false);
    expect(tiersEl?.textContent).toBe(t.detail.solvedTiers(t.detail.tierLabels.bronze));

    submit(fixture, silverCode, [], oracleVerdict(true));
    expect(tiersEl?.textContent).toBe(
      t.detail.solvedTiers(`${t.detail.tierLabels.bronze} · ${t.detail.tierLabels.silver}`),
    );
    expect(snapshotRecord(challenge.slug)).toMatchObject({ tiers: ['bronze', 'silver'] });

    submit(fixture, silverCode, [{ severity: 1, message: 'error' }], oracleVerdict(true));
    expect(resultEl?.hidden).toBe(true);

    submit(fixture, starter, [], oracleVerdict(true));
    expect(resultEl?.hidden).toBe(true);
  });
});

describe('英文界面文案', () => {
  it('英文界面输出英文战绩摘要与通关文案', () => {
    const challenge = findChallenge('even-plus-even');
    const t = challengesMessagesFor('en');
    seedRecord(challenge.slug, {
      solved: true,
      badges: ['term-mode'],
      tiers: [],
      bestChars: 42,
    });
    const fixture = mountController(challenge, { locale: 'en' });
    const recordEl = fixture.q<HTMLElement>('challenge-record');
    expect(recordEl?.hidden).toBe(false);
    expect(recordEl?.textContent).toBe(
      t.detail.existingRecord(
        formatRecordSummary(t, {
          solved: true,
          badges: ['term-mode'],
          tiers: [],
          bestChars: 42,
        }),
      ),
    );

    submit(fixture, challenge.solution.en, [], oracleVerdict(true));
    expect(fixture.q<HTMLElement>('result-title')?.textContent).toBe(t.detail.solvedTitle);
    expect(fixture.q<HTMLElement>('result-chars')?.textContent).toContain('Best record:');
    expect(fixture.q<HTMLElement>('result-rank')?.textContent).toMatch(/^Rank [SAB]$/);
  });
});

describe('可选 DOM 缺失降级', () => {
  it('缺少结果容器时忽略诊断且不触发回调或写入存档', () => {
    const challenge = findChallenge('double-induction');
    const fixture = mountController(challenge, {
      html: '<p data-role="challenge-record" hidden></p>',
    });
    submit(fixture, challenge.solution.zh, [], oracleVerdict(true));
    expect(fixture.onRefreshTimer).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHALLENGE_PROGRESS_KEY)).toBeNull();
    expect(fixture.q<HTMLElement>('challenge-record')?.hidden).toBe(true);
  });

  it('仅存在结果容器时成功路径只切换显隐并写入存档', () => {
    const challenge = findChallenge('double-induction');
    const fixture = mountController(challenge, {
      html: '<section data-role="challenge-result" hidden></section>',
    });
    expect(() => submit(fixture, challenge.solution.zh, [], oracleVerdict(true))).not.toThrow();
    expect(fixture.q<HTMLElement>('challenge-result')?.hidden).toBe(false);
    expect(fixture.onRefreshTimer).toHaveBeenCalledTimes(1);
    expect(snapshotRecord(challenge.slug)).not.toBeNull();
  });

  it('部分结果字段缺失时只更新仍存在的节点', () => {
    const challenge = findChallenge('double-induction');
    const t = challengesMessagesFor('zh');
    const fixture = mountController(challenge, {
      html: `
        <p data-role="challenge-record" hidden></p>
        <section data-role="challenge-result" hidden>
          <p data-role="result-title"></p>
          <p data-role="result-rank"></p>
        </section>
      `,
    });
    submit(fixture, challenge.solution.zh, [], oracleVerdict(true));
    expect(fixture.q<HTMLElement>('result-title')?.textContent).toBe(t.detail.solvedTitle);
    expect(fixture.q<HTMLElement>('result-rank')?.textContent).toBeTruthy();
    expect(fixture.q<HTMLElement>('challenge-result')?.hidden).toBe(false);
  });
});

describe('truth court prediction feedback badge', () => {
  const PREDICTION_RESULT_DOM = `
    <p data-role="challenge-record" hidden></p>
    <section data-role="challenge-result" hidden>
      <p data-role="result-title"></p>
      <p data-role="result-prediction-badge" hidden></p>
      <p data-role="result-badges"></p>
      <p data-role="result-chars"></p>
      <span data-role="result-rank"></span>
    </section>
  `;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('shows matched badge and persists outcome when prediction matches verified truth', () => {
    const challenge = findChallenge('nat-sub-trap');
    const t = challengesMessagesFor('zh');
    sessionStorage.setItem(
      `lean:challenge-prediction:${challenge.slug}`,
      JSON.stringify({ choice: 'false', outcome: null }),
    );
    const fixture = mountController(challenge, { html: PREDICTION_RESULT_DOM });
    submit(fixture, challenge.solution.zh, [], oracleVerdict(true));

    const badge = fixture.q<HTMLElement>('result-prediction-badge')!;
    expect(badge.hidden).toBe(false);
    expect(badge.textContent).toBe(t.detail.prediction.outcomeMatched);
    expect(
      JSON.parse(sessionStorage.getItem(`lean:challenge-prediction:${challenge.slug}`)!),
    ).toEqual({
      choice: 'false',
      outcome: 'matched',
    });
  });

  it('shows counterintuitive twist badge when prediction disagrees with verified truth', () => {
    const challenge = findChallenge('nat-sub-trap');
    const t = challengesMessagesFor('en');
    sessionStorage.setItem(
      `lean:challenge-prediction:${challenge.slug}`,
      JSON.stringify({ choice: 'true', outcome: null }),
    );
    const fixture = mountController(challenge, { locale: 'en', html: PREDICTION_RESULT_DOM });
    submit(fixture, challenge.solution.en, [], oracleVerdict(true));

    const badge = fixture.q<HTMLElement>('result-prediction-badge')!;
    expect(badge.hidden).toBe(false);
    expect(badge.textContent).toBe(t.detail.prediction.outcomeTwist);
    expect(
      JSON.parse(sessionStorage.getItem(`lean:challenge-prediction:${challenge.slug}`)!),
    ).toEqual({
      choice: 'true',
      outcome: 'twist',
    });
  });

  it('keeps prediction badge hidden when skipped or unset', () => {
    const challenge = findChallenge('nat-sub-trap');
    const fixture = mountController(challenge, { html: PREDICTION_RESULT_DOM });
    submit(fixture, challenge.solution.zh, [], oracleVerdict(true));

    const badge = fixture.q<HTMLElement>('result-prediction-badge')!;
    expect(badge.hidden).toBe(true);
    expect(badge.textContent).toBe('');

    sessionStorage.setItem(
      `lean:challenge-prediction:${challenge.slug}`,
      JSON.stringify({ choice: 'skipped', outcome: null }),
    );
    submit(fixture, challenge.solution.zh, [], oracleVerdict(true));
    expect(badge.hidden).toBe(true);
    expect(badge.textContent).toBe('');
  });
});
