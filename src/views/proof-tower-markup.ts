import {
  TOWER_FLOORS,
  type TowerFloor,
  type TowerFloorId,
  type TowerMonsterId,
} from '../challenges/proof-tower';
import type { Expr } from '../challenges/proof-tower-ast';
import { challengesMessagesFor, type ChallengesMessages } from '../i18n/challenges';
import type { Locale } from '../i18n/core';
import { escapeHtml } from './html';

const MONSTER_COLOR: Record<TowerMonsterId, string> = {
  slime: 'text-ok',
  goblin: 'text-accent',
  golem: 'text-warn',
  sentinel: 'text-accent',
  hydra: 'text-err',
  king: 'text-warn',
  wraith: 'text-accent',
  treant: 'text-ok',
  serpent: 'text-warn',
  oracle: 'text-accent',
  archmage: 'text-err',
  titan: 'text-warn',
};

/** Procedural inline SVG monster silhouettes (~1.1 KiB) keyed strictly on goal.expr.k. */
const GOAL_SILHOUETTE: Record<Expr['k'], string> = {
  eq: '<polygon points="32,12 52,32 32,52 12,32" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5"/><line x1="22" y1="29" x2="42" y2="29" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><line x1="22" y1="36" x2="42" y2="36" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>',
  imp: '<polygon points="14,16 52,32 14,48 24,32" fill="currentColor" opacity=".22" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><circle cx="30" cy="32" r="2.8" fill="currentColor"/>',
  and: '<circle cx="22" cy="33" r="11" fill="currentColor" opacity=".22" stroke="currentColor" stroke-width="2.5"/><circle cx="42" cy="33" r="11" fill="currentColor" opacity=".22" stroke="currentColor" stroke-width="2.5"/><circle cx="19" cy="32" r="2.2" fill="currentColor"/><circle cx="45" cy="32" r="2.2" fill="currentColor"/>',
  or: '<path d="M32 12 L52 48 L32 38 L12 48 Z" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><circle cx="32" cy="28" r="3" fill="currentColor"/>',
  not: '<circle cx="32" cy="32" r="19" fill="currentColor" opacity=".18" stroke="currentColor" stroke-width="2.5"/><line x1="19" y1="19" x2="45" y2="45" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  exists:
    '<path d="M20 50 L20 26 A12 12 0 0 1 44 26 L44 50 Z" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5"/><circle cx="32" cy="27" r="4" fill="currentColor"/>',
  forall:
    '<path d="M14 16 L32 50 L50 16 Z" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><line x1="21" y1="29" x2="43" y2="29" stroke="currentColor" stroke-width="2.5"/>',
  le: '<path d="M14 48 L14 26 L32 26 L32 14 L50 14 L50 48 Z" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>',
  lt: '<path d="M46 16 L18 32 L46 48 Z" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>',
  add: '<path d="M26 14 H38 V26 H50 V38 H38 V50 H26 V38 H14 V26 H26 Z" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5"/>',
  mul: '<polygon points="32,12 49,22 49,42 32,52 15,42 15,22" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5"/>',
  sub: '<rect x="14" y="24" width="36" height="16" rx="8" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5"/>',
  app: '<path d="M18 46 Q32 10 46 46 Z" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5"/>',
  len: '<path d="M14 42 Q24 16 32 32 T50 22" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><circle cx="14" cy="42" r="4" fill="currentColor"/><circle cx="50" cy="22" r="4" fill="currentColor"/>',
  cons: '<circle cx="20" cy="32" r="8" fill="currentColor" opacity=".25" stroke="currentColor" stroke-width="2.5"/><rect x="34" y="22" width="16" height="20" rx="5" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5"/>',
  nil: '<circle cx="32" cy="32" r="14" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="5 4"/>',
  var: '<rect x="16" y="16" width="32" height="32" rx="10" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5"/>',
  nat: '<circle cx="32" cy="32" r="17" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5"/>',
  succ: '<path d="M32 12 L48 28 L40 28 L40 50 L24 50 L24 28 L16 28 Z" fill="currentColor" opacity=".2" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>',
};

export const renderMonsterSvg = (
  monster: TowerMonsterId,
  goalKind: Expr['k'],
  shieldCount: number,
  cleared: boolean,
): string => {
  const color = cleared ? 'text-ok opacity-40' : MONSTER_COLOR[monster];
  const crown =
    monster === 'king' || monster === 'titan'
      ? '<path d="M18 16 L24 8 L32 14 L40 8 L46 16 Z" fill="currentColor" opacity=".9"/>'
      : '';
  const body = cleared
    ? '<circle cx="32" cy="32" r="18" fill="currentColor" opacity=".15" stroke="currentColor" stroke-width="2.5"/><path d="M23 33 L29 39 L42 25" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'
    : GOAL_SILHOUETTE[goalKind];
  const badge =
    !cleared && shieldCount > 1
      ? `<circle cx="51" cy="14" r="9" fill="currentColor"/><text x="51" y="18" text-anchor="middle" font-size="11" font-weight="700" fill="var(--bg,#111)">${shieldCount}</text>`
      : '';
  return `<svg viewBox="0 0 64 64" class="size-14 shrink-0 ${color}" data-goal-kind="${goalKind}" aria-hidden="true">${crown}${body}${badge}</svg>`;
};

export const UNDO_ICON_SVG =
  '<svg viewBox="0 0 24 24" class="size-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>';
export const RESET_ICON_SVG =
  '<svg viewBox="0 0 24 24" class="size-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>';
export const SHIELD_ICON_SVG =
  '<svg viewBox="0 0 24 24" class="size-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>';

export const stripLeadingGlyph = (label: string): string => label.replace(/^[↩↺]\s*/, '');

export const formatShieldBadgeText = (locale: Locale, count: number): string =>
  challengesMessagesFor(locale).tower.shieldBadge(count);

export const FLOOR_PILL_BASE =
  'inline-flex min-h-11 min-w-[56px] cursor-pointer items-center justify-center gap-1 rounded-full border px-3 text-xs font-bold tabular-nums transition';

export const TOWER_ACTION_BTN =
  'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line bg-transparent px-3 py-1.5 text-xs text-muted transition hover:border-line-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-40';

export const formatTowerGoalProgress = (
  tw: ChallengesMessages['tower'],
  floor: TowerFloor,
  goalsCount: number,
  playedCount: number,
  cleared: boolean,
): string => {
  if (cleared || goalsCount === 0) return tw.shieldsLeft(0);
  if (goalsCount > 1) return tw.shieldsLeft(goalsCount);
  return tw.stepProgress(Math.max(1, floor.parSteps - playedCount));
};

export const renderFloorPills = (locale: Locale, activeId: TowerFloorId): string => {
  const tw = challengesMessagesFor(locale).tower;
  return TOWER_FLOORS.map((floor) => {
    const active = floor.id === activeId;
    return `
      <button
        type="button"
        data-tower-floor="${floor.id}"
        aria-pressed="${String(active)}"
        class="${FLOOR_PILL_BASE} ${
          active
            ? 'border-accent bg-accent text-accent-contrast'
            : 'border-line bg-panel-soft text-muted hover:border-line-strong hover:text-fg'
        }"
      >
        <span>${escapeHtml(tw.floorBadge(floor.level))}</span>
        <span data-role="floor-mark" aria-hidden="true"></span>
      </button>`;
  }).join('');
};

export const renderDeckButtons = (
  floor: TowerFloor,
  locale: Locale,
  disabled: boolean,
  highlightRfl = false,
): string =>
  floor.deck
    .map((card) => {
      const rflGlow =
        highlightRfl && card.action.k === 'rfl'
          ? 'ring-2 ring-ok border-ok bg-ok/10'
          : 'border-line bg-panel hover:border-accent hover:bg-accent-soft';
      return `
      <button
        type="button"
        data-tower-card="${card.id}"
        ${disabled ? 'disabled' : ''}
        class="group flex min-h-11 cursor-pointer flex-col items-start rounded-xl border ${rflGlow} px-3.5 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-45"
      >
        <code class="font-mono text-sm font-bold text-accent group-hover:text-fg">${escapeHtml(card.code)}</code>
        <span class="mt-1 text-xs font-[650] text-fg">${escapeHtml(card.label[locale])}</span>
        <span class="mt-0.5 text-[11px] leading-snug text-muted">${escapeHtml(card.hint[locale])}</span>
      </button>`;
    })
    .join('');

export const renderTowerHints = (floor: TowerFloor, locale: Locale): string => {
  const tw = challengesMessagesFor(locale).tower;
  return floor.hints
    .map(
      (hint, idx) => `
      <details class="rounded-lg border border-line bg-panel px-3 py-2">
        <summary class="flex min-h-9 max-[1024px]:min-h-11 touch:min-h-11 cursor-pointer items-center text-xs font-[650] text-fg">${escapeHtml(tw.hintStepLabel(idx + 1, floor.hints.length))}</summary>
        <p class="m-0 mt-1.5 text-xs leading-relaxed text-muted">${escapeHtml(hint[locale])}</p>
      </details>`,
    )
    .join('');
};
