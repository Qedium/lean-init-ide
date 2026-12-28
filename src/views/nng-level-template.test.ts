// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  gameLevelBySlug,
  gameWorldById,
  nextGameLevel,
  prevGameLevel,
} from '../games/game-registry';
import { gameLevelPath, gamePath } from '../games/nng-levels';
import { coreMessagesFor } from '../i18n/core';
import { nngMessagesFor } from '../i18n/nng';
import { renderNotFound } from '../site/page-meta';
import { escapeHtml } from './html';
import {
  CLEARED_STATUS_CLASS,
  ERROR_STATUS_CLASS,
  IDLE_STATUS_CLASS,
  LOADING_STATUS_CLASS,
  renderGameLevel,
} from './nng-level-template';

const STAGE_ANCHORS = [
  'nng-alert-slot',
  'nng-goal-status',
  'nng-runtime-prompt',
  'nng-runtime-start',
  'nng-runtime-dismiss',
  'nng-dismissed-bar',
  'nng-runtime-reopen',
  'nng-runtime-status',
  'nng-runtime-status-label',
  'nng-runtime-status-meta',
  'nng-runtime-bar',
  'nng-runtime-actions',
  'nng-runtime-retry',
  'nng-runtime-clear-cache',
  'nng-runtime-export-diagnostics',
  'nng-rule-warning',
  'nng-victory-card',
  'nng-unlocks',
  'nng-achievement-badges',
  'nng-poster-btn',
  'nng-poster-dl',
  'nng-poster-img',
  'nng-stage-grid',
  'nng-left-pane',
  'nng-story',
  'nng-center-pane',
  'nng-mode-typewriter',
  'nng-mode-editor',
  'nng-goal-mode',
  'nng-undo',
  'nng-reset',
  'nng-mode-hint',
  'nng-typewriter-panel',
  'nng-timeline',
  'nng-step-feedback',
  'nng-step-form',
  'nng-step-autocomplete',
  'nng-step-input',
  'nng-step-submit',
  'nng-editor-panel',
  'nng-editor-host',
  'nng-symbol-bar',
  'nng-right-pane',
  'nng-inventory-doc',
  'nng-lemma-count',
  'nng-lemma-list',
  'nng-lemma-empty',
  'nng-attribution',
] as const;

const assertStageSkeleton = (html: string, locale: 'zh' | 'en', slug: string): void => {
  const level = gameLevelBySlug(slug)!;
  const world = gameWorldById(level.world)!;
  for (const anchor of STAGE_ANCHORS) {
    expect(html, `${slug} missing ${anchor}`).toContain(`data-role="${anchor}"`);
  }
  expect(html).toContain(escapeHtml(level.title[locale]));
  expect(html).toContain(escapeHtml(world.title[locale]));
  expect(html).toContain(IDLE_STATUS_CLASS);
  expect(html).toContain(`href="${gamePath(locale)}#game-${level.game}"`);
};

describe('status class constants', () => {
  it('exposes four non-empty and mutually distinct status class strings', () => {
    const classes = [
      IDLE_STATUS_CLASS,
      LOADING_STATUS_CLASS,
      ERROR_STATUS_CLASS,
      CLEARED_STATUS_CLASS,
    ];

    for (const value of classes) {
      expect(typeof value).toBe('string');
      expect(value.trim().length).toBeGreaterThan(0);
      expect(value).toContain('rounded-full');
    }
    expect(new Set(classes).size).toBe(4);
  });
});

describe('renderGameLevel', () => {
  it('renders the full NNG stage skeleton and key anchors in both locales', () => {
    for (const locale of ['zh', 'en'] as const) {
      const html = renderGameLevel(locale, 'tutorial-2');
      const g = nngMessagesFor(locale);
      const level = gameLevelBySlug('tutorial-2')!;

      assertStageSkeleton(html, locale, 'tutorial-2');
      expect(html).toContain('data-role="nng-hints-box"');
      expect(html).toContain('data-role="nng-hint-counter"');
      expect(html).toContain('data-role="nng-toggle-solution"');
      expect(html).toContain('data-role="nng-next-hint"');
      expect(html).toContain('data-role="nng-solution-code"');
      expect(html).toContain('data-role="nng-rw-dir"');
      expect(html).toContain(escapeHtml(g.hintsTitle(level.hints.length)));
      expect(html).toContain(escapeHtml(g.multiGame.attributionByGame[level.game]));
      expect(html).not.toContain('undefined');
      expect(html).not.toContain('NaN');
    }
  });

  it('marks hidden hints and exposes hint/solution toggles for multi-hint levels', () => {
    const html = renderGameLevel('en', 'tutorial-2');
    const g = nngMessagesFor('en');
    const level = gameLevelBySlug('tutorial-2')!;
    const visibleCount = level.hints.filter((hint) => !hint.hidden).length;
    const initialShown = Math.max(1, Math.min(visibleCount, level.hints.length));

    expect(initialShown).toBe(2);
    expect(html).toContain(`data-nng-hint-item="0"`);
    expect(html).toContain(`data-nng-hint-item="1"`);
    expect(html).toContain(`data-nng-hint-item="2" hidden`);
    expect(html).toContain(escapeHtml(g.hintCountLabel(initialShown, level.hints.length)));
    expect(html).toContain(escapeHtml(g.showSolution));
    expect(html).toContain(escapeHtml(g.rwDirForward));
    expect(html).toContain(escapeHtml(level.solution.en));
  });

  it('renders previous and next links plus the next-level victory CTA for middle levels', () => {
    const locale = 'en';
    const g = nngMessagesFor(locale);
    const level = gameLevelBySlug('tutorial-2')!;
    const prev = prevGameLevel(level.slug)!;
    const next = nextGameLevel(level.slug)!;

    const html = renderGameLevel(locale, level.slug);

    expect(html).toContain(escapeHtml(g.prevLevel));
    expect(html).toContain(escapeHtml(g.nextLevel));
    expect(html).toContain(`href="${gameLevelPath(locale, prev.slug)}"`);
    expect(html).toContain(`href="${gameLevelPath(locale, next.slug)}"`);
    expect(html).toContain('data-role="nng-next-cta"');
    expect(html).not.toContain('data-role="nng-map-cta"');
    expect(html).toContain(escapeHtml(g.victory.title));
    expect(html).toContain(escapeHtml(g.victory.nextButton));
  });

  it('omits the previous link on the first level and uses the map CTA on the final level', () => {
    const g = nngMessagesFor('zh');

    const firstHtml = renderGameLevel('zh', 'tutorial-1');
    expect(prevGameLevel('tutorial-1')).toBeUndefined();
    expect(firstHtml).not.toContain(`>${escapeHtml(g.prevLevel)}</a>`);
    expect(firstHtml).toContain(`>${escapeHtml(g.nextLevel)}</a>`);
    expect(firstHtml).toContain('data-role="nng-next-cta"');

    const finalSlug = 'algorithm-9';
    const finalHtml = renderGameLevel('zh', finalSlug);
    expect(nextGameLevel(finalSlug)).toBeUndefined();
    expect(prevGameLevel(finalSlug)).toBeDefined();
    expect(finalHtml).not.toContain(`>${escapeHtml(g.nextLevel)}</a>`);
    expect(finalHtml).toContain('data-role="nng-map-cta"');
    expect(finalHtml).not.toContain('data-role="nng-next-cta"');
    expect(finalHtml).toContain(escapeHtml(g.victory.allClearTitle));
    expect(finalHtml).toContain(escapeHtml(g.victory.allClearBody));
    expect(finalHtml).toContain(escapeHtml(g.victory.allClearCta));
  });

  it('uses the fallback solution box and omits conclusion details when hints and conclusion are empty', () => {
    for (const locale of ['zh', 'en'] as const) {
      const html = renderGameLevel(locale, 'power-1');
      const g = nngMessagesFor(locale);
      const level = gameLevelBySlug('power-1')!;

      assertStageSkeleton(html, locale, 'power-1');
      expect(level.hints).toHaveLength(0);
      expect(html).not.toContain('data-role="nng-hints-box"');
      expect(html).toContain('data-role="nng-solution-box"');
      expect(html).toContain(escapeHtml(g.solutionFallbackTitle));
      expect(html).toContain(escapeHtml(level.solution[locale]));
      expect(html).not.toContain(escapeHtml(g.conclusionTitle));
      expect(html).not.toContain(escapeHtml(g.nextHint));
    }
  });

  it('renders set-theory and logic levels with their localized worlds and attribution', () => {
    for (const slug of ['stg-empty-subset', 'logic-and-comm']) {
      const level = gameLevelBySlug(slug)!;
      for (const locale of ['zh', 'en'] as const) {
        const html = renderGameLevel(locale, slug);
        const g = nngMessagesFor(locale);

        assertStageSkeleton(html, locale, slug);
        expect(html).toContain(escapeHtml(g.multiGame.attributionByGame[level.game]));
        expect(html).toContain(`data-nng-symbol="←"`);
        expect(html).toContain(`data-nng-symbol="⊆"`);
        expect(html).toContain(`data-theorem-tab="${escapeHtml(level.theoremTab)}"`);
        expect(html).not.toContain('data-role="nng-rw-dir"');
      }
    }
  });

  it('escapes level metadata and strips the trailing proof body from the theorem signature', () => {
    const html = renderGameLevel('en', 'tutorial-2');
    const level = gameLevelBySlug('tutorial-2')!;

    expect(html).toContain(escapeHtml(level.title.en));
    expect(html).toContain('theorem tutorial_2 (x y : ℕ) (h : y = x + 7) : 2 * y = 2 * (x + 7)');
    expect(html).toContain('download="lean-nng-tutorial-2.png"');
    expect(html).toContain('data-role="nng-step-autocomplete"');
    expect(html).toContain('id="nng-step-input"');
  });

  it('uses upward autocomplete defaults, collapsible mobile drawers, track-accurate poster filenames, and localized alt text', () => {
    const zhNng = renderGameLevel('zh', 'tutorial-2');
    expect(zhNng).toContain('bottom-full');
    expect(zhNng).toContain('mb-1.5');
    expect(zhNng).toContain('max-h-[min(15rem,40dvh)]');
    expect(zhNng).not.toContain('top-full');
    expect(zhNng).toContain('data-role="nng-story-drawer"');
    expect(zhNng).toContain('data-role="nng-tactics-drawer"');
    expect(zhNng).toContain('data-role="nng-lemmas-drawer"');
    expect(zhNng).not.toMatch(/\border-\d+\b/);
    expect(zhNng).toContain('通关战绩海报');
    expect(zhNng).not.toContain('alt="NNG Victory Poster"');

    const enStg = renderGameLevel('en', 'stg-empty-subset');
    expect(enStg).toContain('download="lean-set-theory-stg-empty-subset.png"');
    expect(enStg).toContain('victory poster"');

    const enLogic = renderGameLevel('en', 'logic-and-comm');
    expect(enLogic).toContain('download="lean-logic-logic-and-comm.png"');
  });

  it('falls back to the not-found template for undefined slugs without throwing', () => {
    for (const locale of ['zh', 'en'] as const) {
      expect(() => renderGameLevel(locale)).not.toThrow();
      const html = renderGameLevel(locale);
      expect(html).toBe(renderNotFound(locale));
      expect(html).not.toContain('data-role="nng-stage-grid"');
      expect(html).toContain(coreMessagesFor(locale).notFound.title);
    }
  });

  it('falls back to the not-found template for unknown slugs without throwing', () => {
    for (const locale of ['zh', 'en'] as const) {
      expect(() => renderGameLevel(locale, 'definitely-not-a-level')).not.toThrow();
      const html = renderGameLevel(locale, 'definitely-not-a-level');
      expect(html).toBe(renderNotFound(locale));
      expect(html).not.toContain('data-role="nng-stage-grid"');
      expect(html).toContain(coreMessagesFor(locale).notFound.title);
    }
  });

  it('gives NNG interactive controls 44px touch targets and discoverable Goal Mode metadata', () => {
    const html = renderGameLevel('en', 'tutorial-2');
    const g = nngMessagesFor('en');

    const rolesWith44pxTouch = [
      'nng-sfx-toggle',
      'nng-runtime-reopen',
      'nng-runtime-retry',
      'nng-runtime-clear-cache',
      'nng-runtime-export-diagnostics',
      'nng-runtime-release-libs',
      'nng-mode-typewriter',
      'nng-mode-editor',
      'nng-goal-mode',
      'nng-undo',
      'nng-reset',
      'nng-rw-dir',
    ] as const;

    for (const role of rolesWith44pxTouch) {
      const match = html.match(new RegExp(`data-role="${role}"[^>]*class="([^"]+)"`));
      expect(match, `missing class attribute for ${role}`).not.toBeNull();
      const cls = match![1]!;
      expect(cls, `${role} missing max-[1024px]:min-h-11`).toContain('max-[1024px]:min-h-11');
      expect(cls, `${role} missing touch:min-h-11`).toContain('touch:min-h-11');
    }

    const navMatches = [...html.matchAll(/<a[^>]*class="([^"]+)"[^>]*>(?:[^<]*)<\/a>/g)];
    for (const label of [g.backToMap, g.prevLevel, g.nextLevel]) {
      const linkMatch = navMatches.find((m) => m[0].includes(`>${escapeHtml(label)}</a>`));
      expect(linkMatch, `missing link for ${label}`).toBeDefined();
      expect(linkMatch![1]).toContain('max-[1024px]:min-h-11');
      expect(linkMatch![1]).toContain('touch:min-h-11');
    }

    const goalModeTag = html.match(/<button[^>]*data-role="nng-goal-mode"[^>]*>/);
    expect(goalModeTag).not.toBeNull();
    const expectedLabel = escapeHtml(`${g.goalModePlain} / ${g.goalModeLean}`);
    expect(goalModeTag![0]).toContain(`title="${expectedLabel}"`);
    expect(goalModeTag![0]).toContain(`aria-label="${expectedLabel}"`);

    expect(html).toContain('flex flex-wrap items-center gap-1.5 lg:shrink-0 lg:flex-nowrap');
  });
});
