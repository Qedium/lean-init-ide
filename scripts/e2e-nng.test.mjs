// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  NNG_ROUTES,
  NNG_VIEWPORTS,
  findA11yIssues,
  findLayoutIssues,
  findPopoverIssue,
  findTouchIssues,
} from './e2e-nng.mjs';

describe('e2e-nng 契约辅助函数', () => {
  it('定义合法的多视口与站内相对路由清单', () => {
    expect(NNG_VIEWPORTS.map((vp) => vp.name)).toEqual(['mobile', 'tablet-portrait', 'desktop']);
    expect(NNG_VIEWPORTS.every((vp) => vp.width > 0 && vp.height > 0)).toBe(true);
    expect(NNG_ROUTES.some((route) => route.kind === 'hub')).toBe(true);
    expect(NNG_ROUTES.some((route) => route.path.includes('multiplication-2'))).toBe(true);
    for (const route of NNG_ROUTES) {
      expect(route.path.startsWith('/')).toBe(true);
      expect(route.path).not.toMatch(/^https?:\/\//);
    }
  });

  it('布局报告仅在溢出、主标题异常、导航裁切或重叠时报错', () => {
    const ok = {
      scrollWidth: 390,
      innerWidth: 390,
      h1Count: 1,
      h1Text: 'Natural Number Game',
      navScrollWidth: 200,
      navClientWidth: 200,
      navLinks: [{ text: '游戏', left: 0, right: 40, top: 0, bottom: 20 }],
      controls: [{ text: '设置', left: 50, right: 70, top: 0, bottom: 20 }],
    };
    expect(findLayoutIssues(ok, 'mobile')).toEqual([]);

    expect(
      findLayoutIssues(
        {
          ...ok,
          scrollWidth: 500,
          h1Count: 2,
          navScrollWidth: 300,
          navLinks: [{ text: '越界', left: -5, right: 420, top: 0, bottom: 20 }],
          controls: [{ text: '设置', left: 10, right: 30, top: 0, bottom: 20 }],
        },
        'mobile',
      ).length,
    ).toBeGreaterThanOrEqual(4);
  });

  it('无障碍快照检查覆盖语言、重复 id、无名控件、图片 alt 与 aria 语义', () => {
    const clean = {
      lang: 'zh-CN',
      h1Count: 1,
      duplicateIds: [],
      unnamedInteractive: [],
      imagesWithoutAlt: [],
      tabsMissingAriaSelected: [],
      toggleButtonsMissingAriaPressed: [],
      combobox: {
        role: 'combobox',
        expanded: 'false',
        controls: 'nng-step-autocomplete',
        controlsExists: true,
        label: '输入策略',
      },
    };
    expect(findA11yIssues(clean, 'desktop')).toEqual([]);
    expect(findA11yIssues({ ...clean, combobox: null }, 'hub')).toEqual([]);

    const issues = findA11yIssues(
      {
        ...clean,
        lang: '',
        h1Count: 0,
        duplicateIds: ['dup'],
        unnamedInteractive: ['button'],
        imagesWithoutAlt: ['img'],
        tabsMissingAriaSelected: ['button[role=tab]'],
        toggleButtonsMissingAriaPressed: ['button'],
        combobox: {
          role: 'textbox',
          expanded: '',
          controls: 'missing',
          controlsExists: false,
          label: '',
        },
      },
      'mobile',
    );
    expect(issues.length).toBeGreaterThanOrEqual(9);
  });

  it('触控目标高度与输入框字号检查拦截 390×844 移动端回归', () => {
    const clean = {
      targets: [
        { target: 'button[data-role="nng-step-submit"]', tag: 'button', height: 44, fontSize: 13 },
        { target: 'input[data-role="nng-step-input"]', tag: 'input', height: 44, fontSize: 16 },
      ],
    };
    expect(findTouchIssues(clean, 'mobile')).toEqual([]);
    const issues = findTouchIssues(
      {
        targets: [
          { target: 'button "下一步"', tag: 'button', height: 28, fontSize: 13 },
          { target: 'input[data-role="nng-lemma-search"]', tag: 'input', height: 44, fontSize: 12 },
        ],
      },
      'mobile',
    );
    expect(issues.length).toBe(2);
    expect(issues[0]).toContain('高度不足 44px');
    expect(issues[1]).toContain('字号小于 16px');
  });

  it('浮层边界检查拦截缺失、尺寸异常与水平越界', () => {
    expect(findPopoverIssue(null, '菜单')).toContain('未展开');
    expect(
      findPopoverIssue({ width: 50, height: 10, left: 0, right: 50, vw: 390 }, '菜单'),
    ).toContain('尺寸异常');
    expect(
      findPopoverIssue({ width: 120, height: 40, left: -8, right: 112, vw: 390 }, '菜单'),
    ).toContain('水平越出视口');
    expect(
      findPopoverIssue({ width: 120, height: 40, left: 10, right: 130, vw: 390 }, '菜单'),
    ).toBeNull();
  });
});
