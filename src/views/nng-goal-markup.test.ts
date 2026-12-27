import { beforeAll, describe, expect, it } from 'vitest';
import { nngMessagesFor, type NngMessages } from '../i18n/nng';
import { renderGoalCard } from './nng-goal-markup';

let gZh: NngMessages;
let gEn: NngMessages;

beforeAll(() => {
  gZh = nngMessagesFor('zh');
  gEn = nngMessagesFor('en');
});

describe('renderGoalCard 卡片状态与默认参数', () => {
  it('默认使用中文直觉模式并渲染激活态指示元素', () => {
    const html = renderGoalCard(
      'n : Nat\n⊢ n = n',
      'Goal',
      true,
      gZh,
      '<button data-act="run">执行</button>',
    );
    expect(html).toContain('data-goal-mode="plain"');
    expect(html).toContain('border-accent/60 bg-panel-soft shadow-sm');
    expect(html).toContain('data-role="nng-live-goal"');
    expect(html).toContain('h-2 w-2 rounded-full bg-accent');
    expect(html).toContain('<button data-act="run">执行</button>');
    expect(html).toContain(gZh.objectsLabel);
    expect(html).toContain(gZh.activeGoalLabel);
    expect(html).toContain('text-[15.5px] font-bold leading-snug text-fg');
  });

  it('非激活态使用弱化样式且不输出激活唯一标记', () => {
    const html = renderGoalCard(
      'n : Nat\n⊢ n = n',
      'Goal',
      false,
      gZh,
      '<button data-act="retry">重试</button>',
    );
    expect(html).toContain('border-line bg-panel-soft/70');
    expect(html).toContain('text-[11px] font-bold uppercase tracking-[0.06em] text-muted">Goal<');
    expect(html).toContain('<button data-act="retry">重试</button>');
    expect(html).not.toContain('data-role="nng-live-goal"');
    expect(html).not.toContain('h-2 w-2 rounded-full bg-accent');
  });

  it('空目标文本仍输出完整卡片结构', () => {
    const html = renderGoalCard('', 'Goal', false, gZh);
    expect(html).toContain('data-goal-mode="plain"');
    expect(html).toContain('>Goal<');
    expect(html).toContain(gZh.activeGoalLabel);
    expect(html).not.toContain('nng-pending-subgoals');
  });
});

describe('renderGoalCard 多子目标折叠', () => {
  const multiGoal = ['case zero', 'n : Nat', '⊢ 0 = 0', '', 'case succ', 'm : Nat', '⊢ m = 0'].join(
    '\n',
  );

  it('激活态渲染当前子目标与可折叠待证子目标', () => {
    const html = renderGoalCard(multiGoal, 'Goal', true, gZh, '', 'zh', 'lean');
    expect(html).toContain('data-role="nng-live-goal"');
    expect(html).toContain('data-role="nng-pending-subgoals"');
    expect(html).toContain(gZh.subgoalCounter(1, 2));
    expect(html).toContain(gZh.pendingSubgoalsTitle(1));
    expect(html).toContain('>case zero</span>');
    expect(html).toContain('>case succ</span>');
    expect(html).toContain('⊢ </span>0 = 0</pre>');
    expect(html).toContain('⊢ </span>m = 0</pre>');
    expect(html.split(gZh.activeGoalLabel)).toHaveLength(2);
    expect(html.split('text-[16px]')).toHaveLength(2);
    expect(html.split('text-[14px]')).toHaveLength(2);
  });

  it('非激活态不输出可协作测试的 data-role 标记', () => {
    const html = renderGoalCard(multiGoal, 'Goal', false, gZh, '', 'zh', 'plain');
    expect(html).not.toContain('data-role="nng-pending-subgoals"');
    expect(html).not.toContain('data-role="nng-live-goal"');
    expect(html).toContain(gZh.subgoalCounter(1, 2));
    expect(html).toContain(gZh.pendingSubgoalsTitle(1));
    expect(html).toContain(gZh.goalPlain.targetEquality('0', '0'));
    expect(html).toContain(gZh.goalPlain.targetEquality('m', '0'));
  });

  it('单目标时不显示子目标计数与折叠区', () => {
    const html = renderGoalCard('⊢ n = n', 'Goal', true, gZh);
    expect(html).not.toContain(gZh.pendingSubgoalsTitle(1));
    expect(html).not.toContain(gZh.subgoalCounter(1, 2));
    expect(html).not.toContain('nng-pending-subgoals');
  });
});

describe('renderGoalCard 专业符号模式', () => {
  it('渲染 case 徽章、对象、已知条件与目标原文', () => {
    const goal = 'case base\nn m : Nat\nh : n = m\n⊢ n = m';
    const html = renderGoalCard(goal, 'Live Goal', true, gZh, '', 'zh', 'lean');
    expect(html).toContain('data-goal-mode="lean"');
    expect(html).toContain(
      '<span class="inline-block rounded-md border border-accent/40 bg-accent-soft px-2 py-0.5 font-mono text-xs font-bold text-accent">case base</span>',
    );
    expect(html).toContain(gZh.objectsLabel);
    expect(html).toContain('n m : Nat');
    expect(html).toContain(gZh.assumptionsLabel);
    expect(html).toContain('h : n = m');
    expect(html).toContain('⊢ </span>n = m</pre>');
    expect(html).toContain(gZh.activeGoalLabel);
  });

  it('无对象与假设时省略对应分区', () => {
    const html = renderGoalCard('⊢ True', 'Goal', false, gZh, '', 'zh', 'lean');
    expect(html).not.toContain(gZh.objectsLabel);
    expect(html).not.toContain(gZh.assumptionsLabel);
    expect(html).toContain('⊢ </span>True</pre>');
  });
});

describe('renderGoalCard 直觉模式', () => {
  it('渲染中文分支说明、对象、已知条件与目标直觉翻译并保留原文', () => {
    const goal = 'case zero\nn : Nat\nh : n = 0\n⊢ n = 0';
    const html = renderGoalCard(goal, 'Goal', true, gZh, '', 'zh', 'plain');
    expect(html).toContain('data-goal-mode="plain"');
    expect(html).toContain(gZh.goalPlain.caseBase);
    expect(html).toContain('>case zero<');
    expect(html).toContain(gZh.objectsLabel);
    expect(html).toContain(gZh.goalPlain.objectNatural('n'));
    expect(html).toContain('>n : Nat</code>');
    expect(html).toContain(gZh.assumptionsLabel);
    expect(html).toContain(gZh.goalPlain.knownEquality('h', 'n = 0'));
    expect(html).toContain('>h : n = 0</code>');
    expect(html).toContain(gZh.goalPlain.targetEquality('n', '0'));
    expect(html).toContain('⊢ </span>n = 0</pre>');
  });

  it('识别 zero、succ、inl、inr 与自定义分支标题', () => {
    const cases: Array<[string, string]> = [
      ['case zero', gZh.goalPlain.caseBase],
      ['case succ', gZh.goalPlain.caseStep],
      ['case inl', gZh.goalPlain.caseLeft],
      ['case inr', gZh.goalPlain.caseRight],
      ['case custom', gZh.goalPlain.caseCurrent('custom')],
    ];
    for (const [caseName, expected] of cases) {
      const html = renderGoalCard(`${caseName}\n⊢ True`, 'Goal', false, gZh, '', 'zh', 'plain');
      expect(html).toContain(expected);
      expect(html).toContain(`>${caseName}<`);
    }
  });

  it('英文 locale 使用英文模板与标签', () => {
    const goal = 'n : Nat\nh : n = n\n⊢ n = n';
    const html = renderGoalCard(goal, 'Goal', false, gEn, '', 'en', 'plain');
    expect(html).toContain(gEn.objectsLabel);
    expect(html).toContain(gEn.assumptionsLabel);
    expect(html).toContain(gEn.activeGoalLabel);
    expect(html).toContain(gEn.goalPlain.objectNatural('n'));
    expect(html).toContain(gEn.goalPlain.knownEquality('h', 'n = n'));
    expect(html).toContain(gEn.goalPlain.targetEquality('n', 'n'));
    expect(html).toContain('⊢ </span>n = n</pre>');
  });

  it('多行目标与首尾空白在摘要中保持换行并被裁剪', () => {
    const goal = '⊢   a ∧\n  b   ';
    const html = renderGoalCard(goal, 'Goal', false, gZh, '', 'zh', 'plain');
    expect(html).toContain(gZh.goalPlain.targetAnd('a ∧\n  b'));
    expect(html).toContain('⊢ </span>a ∧\n  b</pre>');
  });
});

describe('renderGoalCard 主目标回退与转义', () => {
  it('首个目标表达式为空时使用原文回退并保留对象与假设', () => {
    const goal = 'case base\nn : Nat\nh : n = n\n⊢';
    const html = renderGoalCard(goal, 'Goal', true, gZh, '', 'zh', 'lean');
    expect(html).toContain('>case base</span>');
    expect(html).toContain('n : Nat');
    expect(html).toContain('h : n = n');
    expect(html).toContain('⊢ </span>case base\nn : Nat\nh : n = n\n⊢</pre>');
    expect(html).not.toContain(gZh.pendingSubgoalsTitle(1));
  });

  it('标题、分支名与目标均进行 HTML 转义', () => {
    const goal = 'case <img src=x>\n⊢ <script>alert("x")</script>';
    const html = renderGoalCard(
      goal,
      '<b>"title"</b>',
      true,
      gZh,
      '<span data-safe="action">ok</span>',
      'zh',
      'lean',
    );
    expect(html).toContain('&lt;b&gt;&quot;title&quot;&lt;/b&gt;');
    expect(html).toContain('case &lt;img src=x&gt;');
    expect(html).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(html).toContain('<span data-safe="action">ok</span>');
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x>');
    expect(html).not.toContain('<b>"title"');
  });

  it('直觉模式下的转义说明与原文均不注入标签', () => {
    const goal = 'h : \'<tag>\' = n\n⊢ n = "<img>"';
    const html = renderGoalCard(goal, 'Goal', false, gZh, '', 'zh', 'plain');
    expect(html).not.toContain('<tag>');
    expect(html).not.toContain('<img>');
    expect(html).toContain('&lt;tag&gt;');
    expect(html).toContain('&lt;img&gt;');
  });
});
