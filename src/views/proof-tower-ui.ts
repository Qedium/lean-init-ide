/**
 * 「证明爬塔天梯 · Proof Tower」交互视图：
 * - 首屏极简聚焦：Boss（护盾）+ 当前目标公式（⊢）+ 手里的 Lean 战术牌；
 * - 0 MB 即时出牌游玩；绝不后台静默拉取 102 MB 运行时；
 * - 只有玩家主动点击「用真 Lean 4.36 内核认证」时，才按需导入并启动紧凑版 Lean 面板真编译验算。
 */
import {
  getArcadeNickname,
  getSfxEnabled,
  launchConfettiBurst,
  playArcadeSound,
  setSfxEnabled,
} from '../challenges/challenge-fx';
import { renderVictoryPosterDataUrl } from '../challenges/challenge-poster';
import { renderLeanMarkup, showEditorLoadFailure } from '../components/lean-markup';
import { buttonClass, ghostButtonClass, toolbarButtonClass } from '../components/ui';
import { isExerciseSolved } from '../lean/exercise';
import { extractVerificationTargets } from '../lean/verification-oracle';
import { challengesMessagesFor } from '../i18n/challenges';
import { coreMessagesFor, type Locale } from '../i18n/core';
import {
  applyTowerCard,
  buildTowerLeanCode,
  computeChallengeRank,
  createInitialTowerState,
  emitTowerLeanCode,
  formatElapsedMs,
  isReflexLensReady,
  TOWER_FLOORS,
  TOWER_RELICS,
  towerFloorById,
  towerLadderRank,
  TowerProgressStore,
  undoTowerStep,
  type TowerFloorId,
  type TowerState,
  type TowerTacticId,
} from '../challenges/proof-tower';
import type { Expr } from '../challenges/proof-tower-ast';
import { escapeHtml } from './html';
import {
  FLOOR_PILL_BASE,
  formatShieldBadgeText,
  formatTowerGoalProgress,
  renderDeckButtons,
  renderFloorPills,
  renderMonsterSvg,
  renderTowerHints,
  RESET_ICON_SVG,
  SHIELD_ICON_SVG,
  stripLeadingGlyph,
  TOWER_ACTION_BTN,
  UNDO_ICON_SVG,
} from './proof-tower-markup';

const TOWER_I18N: Record<
  Locale,
  {
    hpAriaLabel: string;
    hpCarryoverTitle: string;
    hpCarryoverTag: string;
    apAriaLabel: string;
    apTitle: string;
    verifiedFloorMark: string;
    qedNoGoals: string;
    touchConfirmHint: string;
    resumedFloorNote: (level: number, cleared: number, total: number) => string;
  }
> = {
  zh: {
    hpAriaLabel: '生命值（跨楼层保留，重开或重试后恢复）',
    hpCarryoverTitle: '生命值会跨楼层保留，点击「重开本层」或「重试」后恢复 3/3',
    hpCarryoverTag: '跨层',
    apAriaLabel: '行动点',
    apTitle: '本层剩余行动点（AP）',
    verifiedFloorMark: '✓ 已验算',
    qedNoGoals: '✓ Q.E.D.（无剩余目标）',
    touchConfirmHint: '再点一次出牌',
    resumedFloorNote: (level, cleared, total) =>
      `已恢复至 ${level}F（已通关 ${cleared}/${total} 层）`,
  },
  en: {
    hpAriaLabel: 'HP (carries over across floors until Retry/Reset)',
    hpCarryoverTitle: 'HP carries over across floors until you click Reset or Retry (restores 3/3)',
    hpCarryoverTag: 'carries over',
    apAriaLabel: 'Action points',
    apTitle: 'Action points (AP) remaining on this floor',
    verifiedFloorMark: '✓ Lean',
    qedNoGoals: '✓ Q.E.D. (no goals)',
    touchConfirmHint: 'tap again to play',
    resumedFloorNote: (level, cleared, total) =>
      `Resumed at ${level}F (${cleared}/${total} cleared)`,
  },
};

const isCoarsePointerDevice = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(hover: none), (pointer: coarse)').matches;

/** SSG 安全：只依赖静态数据与双语字典，不读取浏览器环境。 */
export const renderProofTower = (locale: Locale): string => {
  const tw = challengesMessagesFor(locale).tower;
  const labels = TOWER_I18N[locale];
  const firstFloor = TOWER_FLOORS[0]!;
  const initialRank = towerLadderRank(0, locale);
  const initialCode = buildTowerLeanCode(firstFloor, [], locale, false);
  const firstGoalKind = firstFloor.initialGoals[0]?.expr.k ?? 'eq';
  const defaultRelic = TOWER_RELICS[0]!;

  return `
    <section
      data-role="proof-tower"
      data-tower-hydrated="false"
      class="mt-5 min-w-0 overflow-x-hidden rounded-2xl border border-accent/45 bg-panel p-[clamp(14px,2.4vw,24px)] shadow-[var(--shadow)]"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div class="min-w-0">
          <p class="m-0 text-[11px] font-bold uppercase tracking-[0.12em] text-accent">${escapeHtml(tw.eyebrow)}</p>
          <h2 class="m-0 mt-1 break-words text-[clamp(19px,2.5vw,24px)] font-bold text-fg">${escapeHtml(tw.title)}</h2>
          <p class="m-0 mt-1 break-words text-xs text-muted">${escapeHtml(tw.subtitle)}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span data-role="tower-hp" class="rounded-full border border-err/40 bg-err/10 px-2.5 py-1 font-mono text-xs font-bold text-err" aria-label="${escapeHtml(labels.hpAriaLabel)}" title="${escapeHtml(labels.hpCarryoverTitle)}">♥♥♥ 3/3</span>
          <span data-role="tower-ap" class="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 font-mono text-xs font-bold text-accent" aria-label="${escapeHtml(labels.apAriaLabel)}" title="${escapeHtml(labels.apTitle)}">AP ${firstFloor.parSteps + 1}</span>
          <span data-role="tower-relic" class="rounded-full border border-ok/35 bg-ok/10 px-2.5 py-1 text-[11px] font-bold text-ok" title="${escapeHtml(defaultRelic.effect[locale])}">${escapeHtml(defaultRelic.name[locale])}</span>
          <span data-role="tower-rank" class="rounded-full border border-warn/40 bg-warn/10 px-3 py-1 text-xs font-bold text-warn">${escapeHtml(`${tw.rankPrefix} · ${initialRank.tier}`)}</span>
          <span data-role="tower-combo" class="rounded-full border border-line bg-panel-soft px-2.5 py-1 font-mono text-xs text-muted">${escapeHtml(tw.comboLabel(0))}</span>
          <button type="button" class="${toolbarButtonClass}" data-role="tower-sfx" aria-pressed="true">${escapeHtml(challengesMessagesFor(locale).detail.sfxOn)}</button>
        </div>
      </div>

      <nav data-role="tower-floors" class="mt-3 flex flex-wrap gap-2" aria-label="${escapeHtml(tw.eyebrow)}">
        ${renderFloorPills(locale, firstFloor.id)}
      </nav>

      <div data-role="tower-arena" class="relative mt-4 min-w-0 overflow-hidden rounded-2xl border border-line bg-panel-soft p-4">
        <p data-role="tower-all-cleared-banner" class="m-0 mb-3 rounded-xl border border-ok/45 bg-ok/10 px-3 py-2 text-xs font-bold text-ok" hidden></p>
        <p data-role="tower-resume-note" class="m-0 mb-2 text-[11px] font-[650] text-accent" hidden></p>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <div data-role="tower-monster-icon" class="shrink-0">${renderMonsterSvg(firstFloor.monsterId, firstGoalKind, 1, false)}</div>
            <div class="min-w-0">
              <h3 data-role="tower-floor-title" class="m-0 break-words text-[16px] font-bold text-fg">${escapeHtml(firstFloor.title[locale])}</h3>
              <p data-role="tower-premise" class="m-0 mt-1 max-w-[640px] break-words text-xs leading-relaxed text-muted">${escapeHtml(firstFloor.premise[locale])}</p>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <span data-role="tower-shield-badge" class="inline-flex items-center gap-1 rounded-full border border-warn/40 bg-warn/10 px-2.5 py-1 font-mono text-xs font-bold text-warn" aria-label="${escapeHtml(formatShieldBadgeText(locale, firstFloor.initialGoals.length))}">${SHIELD_ICON_SVG}<span>${escapeHtml(formatShieldBadgeText(locale, firstFloor.initialGoals.length))}</span></span>
            <span data-role="tower-shields" class="rounded-full border border-warn/40 bg-warn/10 px-3 py-1 font-mono text-xs font-bold text-warn">${escapeHtml(formatTowerGoalProgress(tw, firstFloor, firstFloor.initialGoals.length, 0, false))}</span>
            <span data-role="tower-verified-badge" class="rounded-full border border-ok/45 bg-ok/15 px-3 py-1 text-xs font-bold text-ok" hidden>${escapeHtml(tw.verifiedSeal)}</span>
          </div>
        </div>

        <div data-role="tower-hypotheses-wrap" class="mt-3" hidden>
          <p class="m-0 mb-1.5 text-[11px] font-[650] uppercase tracking-[0.06em] text-muted">${escapeHtml(tw.hypothesesLabel)}</p>
          <div data-role="tower-hypotheses" class="flex flex-wrap gap-1.5"></div>
          <p data-role="tower-inspect" class="m-0 mt-1.5 rounded-lg border border-line bg-panel px-2.5 py-1.5 font-mono text-[11px] text-muted" hidden></p>
        </div>

        <div class="mt-3 min-w-0 rounded-xl border border-accent/40 bg-panel p-3.5">
          <p class="m-0 text-[11px] font-bold uppercase tracking-[0.08em] text-accent">${escapeHtml(tw.activeGoalLabel)}</p>
          <p data-role="tower-goal" class="m-0 mt-1 min-w-0 break-words font-mono text-[clamp(16px,2.2vw,22px)] font-extrabold text-fg">⊢ ${escapeHtml(firstFloor.initialGoals[0]!.target)}</p>
          <div class="mt-2 min-h-[2.25rem]">
            <div data-role="tower-goal-preview" class="min-h-[2.25rem] rounded-lg border border-dashed border-accent/60 bg-accent/5 px-2.5 py-1.5 font-mono text-xs text-accent opacity-90" hidden></div>
          </div>
          <div data-role="tower-queued-goals" class="mt-2 flex flex-wrap gap-2" hidden></div>
        </div>

        <p data-role="tower-log" aria-live="polite" class="m-0 mt-2.5 text-xs font-[650] text-muted">${escapeHtml(tw.idleLog)}</p>
        <div data-role="tower-error" role="alert" class="mt-2 rounded-lg border border-err/40 bg-err/10 px-3 py-2 font-mono text-[11px] text-err" hidden></div>

        <div class="mt-3">
          <p class="m-0 text-[11px] font-bold uppercase tracking-[0.08em] text-accent">${escapeHtml(tw.hintsTitle)}</p>
          <div data-role="tower-hints" class="mt-1.5 flex flex-col gap-1.5">${renderTowerHints(firstFloor, locale)}</div>
        </div>

        <div data-role="tower-victory" class="mt-3 rounded-xl border border-ok/45 bg-ok/10 p-3.5 text-ok" hidden>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p data-role="tower-victory-title" class="m-0 text-[15px] font-bold">${escapeHtml(tw.clearedTitle(firstFloor.monsterName[locale]))}</p>
              <p data-role="tower-victory-drop" class="m-0 mt-1 text-xs">${escapeHtml(tw.unlockedDrop(firstFloor.unlocks[locale]))}</p>
            </div>
            <span class="arcade-stamp rounded-lg border-2 border-ok px-2.5 py-0.5 font-mono text-[11px] font-extrabold">${escapeHtml(tw.clearedStamp)}</span>
          </div>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" data-role="tower-next" class="${buttonClass}">${escapeHtml(tw.nextFloorCta(2, TOWER_FLOORS[1]!.monsterName[locale]))}</button>
            <button type="button" data-role="tower-poster-btn" class="${ghostButtonClass}">${escapeHtml(tw.posterButton)}</button>
            <button type="button" data-role="tower-copy-text" class="${ghostButtonClass}">${escapeHtml(tw.copyTextButton)}</button>
            <a data-role="tower-poster-dl" class="${ghostButtonClass}" download="lean-proof-tower.png" hidden>${escapeHtml(challengesMessagesFor(locale).detail.poster.downloadButton)}</a>
            <span data-role="tower-copy-status" role="status" aria-live="polite" class="text-xs font-[650]" hidden></span>
          </div>
          <div data-role="tower-poster-wrap" class="mt-3" hidden>
            <img data-role="tower-poster-img" alt="${escapeHtml(challengesMessagesFor(locale).detail.poster.previewAlt)}" class="max-h-[320px] w-auto rounded-xl border border-line" />
          </div>
        </div>

        <div data-role="tower-defeat" class="mt-3 rounded-xl border border-err/45 bg-err/10 p-3.5 text-err" hidden>
          <p data-role="tower-defeat-title" class="m-0 text-[15px] font-bold">${escapeHtml(tw.defeatTitle)}</p>
          <p data-role="tower-defeat-body" class="m-0 mt-1 text-xs">${escapeHtml(tw.defeatBody)}</p>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" data-role="tower-retry" class="${buttonClass}">${escapeHtml(tw.retryFloorButton)}</button>
          </div>
        </div>
      </div>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5 text-xs">
          <span class="text-muted">${escapeHtml(tw.playedLabel)}</span>
          <span data-role="tower-played" class="font-mono text-fg">—</span>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="${TOWER_ACTION_BTN}" data-role="tower-undo" disabled>${UNDO_ICON_SVG}<span>${escapeHtml(stripLeadingGlyph(tw.undoButton))}</span></button>
          <button type="button" class="${TOWER_ACTION_BTN}" data-role="tower-reset">${RESET_ICON_SVG}<span>${escapeHtml(stripLeadingGlyph(tw.resetButton))}</span></button>
        </div>
      </div>

      <div data-role="tower-deck" class="mt-3 grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-2.5">
        ${renderDeckButtons(firstFloor, locale, false)}
      </div>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel-soft px-3.5 py-2.5 text-xs">
        <span class="font-[650] text-muted">${escapeHtml(tw.spellbookTitle)}</span>
        <div data-role="tower-spellbook" class="flex flex-wrap gap-1.5 text-muted">
          <span>${escapeHtml(tw.spellbookEmpty)}</span>
        </div>
      </div>

      <div data-role="tower-verifier" class="mt-3 rounded-xl border border-line bg-panel-soft p-3.5">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="${toolbarButtonClass}" data-role="tower-toggle-code" aria-expanded="false">${escapeHtml(tw.toggleCodeButton)}</button>
          <button type="button" class="${ghostButtonClass}" data-role="tower-verify-btn">${escapeHtml(tw.verifyButton)}</button>
          <span data-role="tower-verify-status" aria-live="polite" class="text-xs text-muted"></span>
        </div>
        <p class="m-0 mt-2 text-[11px] leading-relaxed text-muted">${escapeHtml(tw.verifyNote)}</p>
        <pre data-role="tower-code" class="m-0 mt-2.5 overflow-auto rounded-lg border border-line bg-panel p-3 font-mono text-xs leading-[1.6] text-fg" hidden><code>${escapeHtml(initialCode)}</code></pre>
        <div data-role="tower-lean-host" class="mt-3" hidden></div>
      </div>
    </section>
  `;
};

export const mountProofTower = (root: HTMLElement, locale: Locale): void => {
  const host = root.querySelector<HTMLElement>('[data-role="proof-tower"]');
  if (!host) return;

  const t = challengesMessagesFor(locale);
  const tw = t.tower;
  const labels = TOWER_I18N[locale];
  const store = new TowerProgressStore();

  let runHp = 3;
  const initialFloorId = store.firstPendingFloor();
  const initialSnap = store.snapshot();
  let state: TowerState = createInitialTowerState(initialFloorId, {
    hp: runHp,
    relicId: 'reflex_lens',
  });
  let resumedNoteText =
    initialFloorId !== TOWER_FLOORS[0]!.id && initialSnap.cleared.length > 0
      ? labels.resumedFloorNote(
          towerFloorById(initialFloorId).level,
          initialSnap.cleared.length,
          TOWER_FLOORS.length,
        )
      : '';
  let combo = 0;
  let floorStartedAt = Date.now();
  let floorElapsedMs: number | null = null;
  let sfxEnabled = getSfxEnabled();
  let pendingCardId: TowerTacticId | null = null;
  let lastPointerType = '';

  const floorBtns = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-tower-floor]'));
  const hpEl = host.querySelector<HTMLElement>('[data-role="tower-hp"]');
  const apEl = host.querySelector<HTMLElement>('[data-role="tower-ap"]');
  const shieldBadgeEl = host.querySelector<HTMLElement>('[data-role="tower-shield-badge"]');
  const relicEl = host.querySelector<HTMLElement>('[data-role="tower-relic"]');
  const rankEl = host.querySelector<HTMLElement>('[data-role="tower-rank"]');
  const comboEl = host.querySelector<HTMLElement>('[data-role="tower-combo"]');
  const sfxBtn = host.querySelector<HTMLButtonElement>('[data-role="tower-sfx"]');
  const arenaEl = host.querySelector<HTMLElement>('[data-role="tower-arena"]');
  const allClearedBannerEl = host.querySelector<HTMLElement>(
    '[data-role="tower-all-cleared-banner"]',
  );
  const resumeNoteEl = host.querySelector<HTMLElement>('[data-role="tower-resume-note"]');
  const iconEl = host.querySelector<HTMLElement>('[data-role="tower-monster-icon"]');
  const titleEl = host.querySelector<HTMLElement>('[data-role="tower-floor-title"]');
  const premiseEl = host.querySelector<HTMLElement>('[data-role="tower-premise"]');
  const shieldsEl = host.querySelector<HTMLElement>('[data-role="tower-shields"]');
  const verifiedBadgeEl = host.querySelector<HTMLElement>('[data-role="tower-verified-badge"]');
  const hypWrapEl = host.querySelector<HTMLElement>('[data-role="tower-hypotheses-wrap"]');
  const hypEl = host.querySelector<HTMLElement>('[data-role="tower-hypotheses"]');
  const inspectEl = host.querySelector<HTMLElement>('[data-role="tower-inspect"]');
  const goalEl = host.querySelector<HTMLElement>('[data-role="tower-goal"]');
  const goalPreviewEl = host.querySelector<HTMLElement>('[data-role="tower-goal-preview"]');
  const queuedEl = host.querySelector<HTMLElement>('[data-role="tower-queued-goals"]');
  const logEl = host.querySelector<HTMLElement>('[data-role="tower-log"]');
  const errorEl = host.querySelector<HTMLElement>('[data-role="tower-error"]');
  const hintsEl = host.querySelector<HTMLElement>('[data-role="tower-hints"]');
  const victoryEl = host.querySelector<HTMLElement>('[data-role="tower-victory"]');
  const victoryTitleEl = host.querySelector<HTMLElement>('[data-role="tower-victory-title"]');
  const victoryDropEl = host.querySelector<HTMLElement>('[data-role="tower-victory-drop"]');
  const defeatEl = host.querySelector<HTMLElement>('[data-role="tower-defeat"]');
  const retryBtn = host.querySelector<HTMLButtonElement>('[data-role="tower-retry"]');
  const nextBtn = host.querySelector<HTMLButtonElement>('[data-role="tower-next"]');
  const posterBtn = host.querySelector<HTMLButtonElement>('[data-role="tower-poster-btn"]');
  const copyTextBtn = host.querySelector<HTMLButtonElement>('[data-role="tower-copy-text"]');
  const copyTextStatusEl = host.querySelector<HTMLElement>('[data-role="tower-copy-status"]');
  const posterDl = host.querySelector<HTMLAnchorElement>('[data-role="tower-poster-dl"]');
  const posterWrap = host.querySelector<HTMLElement>('[data-role="tower-poster-wrap"]');
  const posterImg = host.querySelector<HTMLImageElement>('[data-role="tower-poster-img"]');
  const playedEl = host.querySelector<HTMLElement>('[data-role="tower-played"]');
  const undoBtn = host.querySelector<HTMLButtonElement>('[data-role="tower-undo"]');
  const resetBtn = host.querySelector<HTMLButtonElement>('[data-role="tower-reset"]');
  const deckEl = host.querySelector<HTMLElement>('[data-role="tower-deck"]');
  const spellbookEl = host.querySelector<HTMLElement>('[data-role="tower-spellbook"]');
  const toggleCodeBtn = host.querySelector<HTMLButtonElement>('[data-role="tower-toggle-code"]');
  const codePreEl = host.querySelector<HTMLElement>('[data-role="tower-code"]');
  const verifyBtn = host.querySelector<HTMLButtonElement>('[data-role="tower-verify-btn"]');
  const verifyStatusEl = host.querySelector<HTMLElement>('[data-role="tower-verify-status"]');
  const leanHostEl = host.querySelector<HTMLElement>('[data-role="tower-lean-host"]');

  type TowerLeanPanel = ReturnType<typeof import('../components/lean-panel').createLeanPanel>;
  let leanPanel: TowerLeanPanel | null = null;
  let loadingPromise: Promise<TowerLeanPanel | null> | null = null;
  let verifyingFloorId: TowerFloorId | null = null;
  let verifyingCode = '';
  let verifySeq = 0;
  let activeVerifySeq = 0;

  const syncSfx = () => {
    if (!sfxBtn) return;
    sfxBtn.textContent = sfxEnabled ? t.detail.sfxOn : t.detail.sfxOff;
    sfxBtn.setAttribute('aria-pressed', String(sfxEnabled));
  };
  syncSfx();
  sfxBtn?.addEventListener('click', () => {
    sfxEnabled = !sfxEnabled;
    setSfxEnabled(sfxEnabled);
    syncSfx();
    if (sfxEnabled) playArcadeSound('click', true);
  });

  const paintAll = (justHit = false) => {
    const floor = towerFloorById(state.floorId);
    const progress = store.snapshot();
    const clearedSet = new Set(progress.cleared);
    const verifiedSet = new Set(progress.verified);
    const rank = towerLadderRank(progress.cleared.length, locale);

    if (hpEl) {
      const filled = '♥'.repeat(state.hp);
      const empty = '♡'.repeat(Math.max(0, state.maxHp - state.hp));
      const carryoverSuffix = state.hp < state.maxHp ? ` · ${labels.hpCarryoverTag}` : '';
      hpEl.textContent = `${filled}${empty} ${state.hp}/${state.maxHp}${carryoverSuffix}`;
      hpEl.setAttribute('aria-label', labels.hpAriaLabel);
      hpEl.title = labels.hpCarryoverTitle;
    }
    if (apEl) {
      apEl.textContent = `AP ${state.ap}`;
      apEl.setAttribute('aria-label', labels.apAriaLabel);
      apEl.title = labels.apTitle;
    }
    if (shieldBadgeEl) {
      const shieldCount = state.cleared ? 0 : state.goals.length;
      const shieldText = formatShieldBadgeText(locale, shieldCount);
      shieldBadgeEl.setAttribute('aria-label', shieldText);
      shieldBadgeEl.innerHTML = `${SHIELD_ICON_SVG}<span>${escapeHtml(shieldText)}</span>`;
      shieldBadgeEl.className =
        shieldCount === 0
          ? 'inline-flex items-center gap-1 rounded-full border border-ok/45 bg-ok/10 px-2.5 py-1 font-mono text-xs font-bold text-ok'
          : 'inline-flex items-center gap-1 rounded-full border border-warn/40 bg-warn/10 px-2.5 py-1 font-mono text-xs font-bold text-warn';
    }
    if (relicEl && state.relicId) {
      const relic = TOWER_RELICS.find((r) => r.id === state.relicId);
      if (relic) {
        relicEl.textContent = relic.name[locale];
        relicEl.title = relic.effect[locale];
      }
    }
    if (rankEl) rankEl.textContent = `${tw.rankPrefix} · ${rank.tier}`;
    if (comboEl) comboEl.textContent = tw.comboLabel(combo);

    for (const btn of floorBtns) {
      const fId = btn.dataset.towerFloor as TowerFloorId | undefined;
      if (!fId) continue;
      const active = fId === state.floorId;
      const done = clearedSet.has(fId);
      const vDone = verifiedSet.has(fId);
      btn.setAttribute('aria-pressed', String(active));
      btn.className = `${FLOOR_PILL_BASE} ${
        active
          ? 'border-accent bg-accent text-accent-contrast'
          : done
            ? 'border-ok/45 bg-ok/10 text-ok'
            : 'border-line bg-panel-soft text-muted hover:border-line-strong hover:text-fg'
      }`;
      const markEl = btn.querySelector<HTMLElement>('[data-role="floor-mark"]');
      if (markEl) markEl.textContent = vDone ? labels.verifiedFloorMark : done ? '★' : '';
    }

    const activeGoalKind: Expr['k'] = state.goals[0]?.expr.k ?? 'eq';
    if (iconEl) {
      iconEl.innerHTML = renderMonsterSvg(
        floor.monsterId,
        activeGoalKind,
        state.goals.length,
        state.cleared,
      );
      if (justHit) {
        iconEl.classList.remove('tower-boss-hit');
        void iconEl.offsetWidth;
        iconEl.classList.add('tower-boss-hit');
      }
    }
    if (titleEl) titleEl.textContent = floor.title[locale];
    if (premiseEl) premiseEl.textContent = floor.premise[locale];
    if (shieldsEl) {
      shieldsEl.textContent = formatTowerGoalProgress(
        tw,
        floor,
        state.goals.length,
        state.played.length,
        state.cleared,
      );
      shieldsEl.className = state.cleared
        ? 'rounded-full border border-ok/45 bg-ok/10 px-3 py-1 font-mono text-xs font-bold text-ok'
        : 'rounded-full border border-warn/40 bg-warn/10 px-3 py-1 font-mono text-xs font-bold text-warn';
    }
    if (allClearedBannerEl) {
      const allCleared = clearedSet.size >= TOWER_FLOORS.length;
      allClearedBannerEl.hidden = !allCleared;
      if (allCleared) {
        allClearedBannerEl.textContent = tw.allClearedBanner(clearedSet.size, TOWER_FLOORS.length);
      }
    }
    if (resumeNoteEl) {
      resumeNoteEl.hidden = !resumedNoteText;
      if (resumedNoteText) resumeNoteEl.textContent = resumedNoteText;
    }
    if (verifiedBadgeEl) verifiedBadgeEl.hidden = !verifiedSet.has(floor.id);

    if (hypWrapEl && hypEl) {
      hypWrapEl.hidden = state.hypotheses.length === 0;
      hypEl.innerHTML = state.hypotheses
        .map(
          (h, idx) =>
            `<button type="button" data-hyp-chip="${idx}" class="inline-flex min-h-11 min-w-11 cursor-pointer items-center rounded-md border border-line bg-panel px-3 py-1.5 font-mono text-xs text-fg hover:border-accent">${escapeHtml(h)}</button>`,
        )
        .join('');
      for (const chip of hypEl.querySelectorAll<HTMLButtonElement>('[data-hyp-chip]')) {
        chip.addEventListener('click', () => {
          if (!inspectEl) return;
          const idx = Number(chip.dataset.hypChip);
          const text = state.hypotheses[idx];
          if (!text) return;
          inspectEl.textContent = text;
          inspectEl.hidden = false;
        });
      }
    }

    if (goalEl) {
      goalEl.textContent = state.cleared ? labels.qedNoGoals : `⊢ ${state.goals[0]?.target ?? ''}`;
      goalEl.className = state.cleared
        ? 'm-0 mt-1 min-w-0 break-words font-mono text-[clamp(16px,2.2vw,22px)] font-extrabold text-ok'
        : 'm-0 mt-1 min-w-0 break-words font-mono text-[clamp(16px,2.2vw,22px)] font-extrabold text-fg';
    }

    if (queuedEl) {
      const rest = state.goals.slice(1);
      queuedEl.hidden = rest.length === 0;
      queuedEl.innerHTML = rest
        .map(
          (g) =>
            `<span class="max-w-full break-words rounded-md border border-warn/35 bg-warn/10 px-2 py-0.5 font-mono text-xs text-warn">${escapeHtml(tw.queuedGoalLabel)}: ⊢ ${escapeHtml(g.target)}</span>`,
        )
        .join('');
    }

    if (logEl) {
      logEl.textContent = state.lastEvent ? state.lastEvent.message[locale] : tw.idleLog;
      logEl.className = state.lastEvent
        ? `m-0 mt-2.5 text-xs font-[650] ${state.lastEvent.ok ? 'text-ok' : 'text-err'}`
        : 'm-0 mt-2.5 text-xs font-[650] text-muted';
    }
    if (errorEl) {
      const err = state.lastError;
      errorEl.hidden = !err;
      if (err) {
        const detail =
          err.expected !== undefined && err.actual !== undefined
            ? ` (${err.expected} vs ${err.actual})`
            : '';
        errorEl.textContent = `[${err.code}] ${err.message[locale]}${detail}`;
      }
    }
    if (hintsEl) hintsEl.innerHTML = renderTowerHints(floor, locale);

    if (playedEl) {
      const cardMap = new Map(floor.deck.map((c) => [c.id, c.code]));
      playedEl.textContent =
        state.played.length > 0 ? state.played.map((id) => cardMap.get(id) ?? id).join(' → ') : '—';
    }
    if (undoBtn) undoBtn.disabled = state.played.length === 0;

    pendingCardId = null;
    const clearGoalPreview = () => {
      if (!goalPreviewEl) return;
      goalPreviewEl.hidden = true;
      goalPreviewEl.textContent = '';
    };
    const showGoalPreview = (cardId: TowerTacticId, forTouch = false) => {
      if (!goalPreviewEl || state.cleared || state.defeated) {
        clearGoalPreview();
        return;
      }
      const preview = applyTowerCard(state, cardId);
      const confirmSuffix = forTouch ? ` · ${labels.touchConfirmHint}` : '';
      if (!preview.lastEvent?.ok) {
        if (forTouch) {
          goalPreviewEl.textContent = `${tw.ghostPreviewLabel} · ${preview.lastEvent?.message[locale] ?? tw.unknownCard}${confirmSuffix}`;
          goalPreviewEl.hidden = false;
        } else {
          clearGoalPreview();
        }
        return;
      }
      goalPreviewEl.textContent = preview.cleared
        ? `${tw.ghostPreviewLabel} · ${tw.ghostPreviewCleared}${confirmSuffix}`
        : `${tw.ghostPreviewLabel} · ⊢ ${preview.goals[0]?.target ?? ''}${confirmSuffix}`;
      goalPreviewEl.hidden = false;
    };
    clearGoalPreview();

    if (deckEl) {
      const highlightRfl = state.relicId === 'reflex_lens' && isReflexLensReady(state);
      deckEl.innerHTML = renderDeckButtons(
        floor,
        locale,
        state.cleared || state.defeated,
        highlightRfl,
      );
      const cardBtns = Array.from(deckEl.querySelectorAll<HTMLButtonElement>('[data-tower-card]'));
      const syncSelectedCardVisual = (selectedId: TowerTacticId | null) => {
        for (const cardBtn of cardBtns) {
          const isSelected = selectedId !== null && cardBtn.dataset.towerCard === selectedId;
          cardBtn.setAttribute('aria-pressed', String(isSelected));
          cardBtn.classList.toggle('ring-2', isSelected);
          cardBtn.classList.toggle('ring-accent', isSelected);
          if (isSelected) {
            cardBtn.dataset.previewSelected = 'true';
          } else {
            delete cardBtn.dataset.previewSelected;
          }
        }
      };

      for (const btn of cardBtns) {
        const cardId = btn.dataset.towerCard as TowerTacticId | undefined;
        if (!cardId) continue;
        btn.addEventListener('pointerdown', (e) => {
          lastPointerType = (e as PointerEvent).pointerType || '';
        });
        btn.addEventListener('click', (e) => {
          const eventPointerType = 'pointerType' in e ? (e as PointerEvent).pointerType : '';
          const isTouch =
            eventPointerType === 'touch' || lastPointerType === 'touch' || isCoarsePointerDevice();
          lastPointerType = '';
          if (isTouch && !state.cleared && !state.defeated) {
            if (pendingCardId !== cardId) {
              pendingCardId = cardId;
              syncSelectedCardVisual(cardId);
              showGoalPreview(cardId, true);
              return;
            }
            pendingCardId = null;
            syncSelectedCardVisual(null);
            clearGoalPreview();
            onPlayCard(cardId);
            return;
          }
          pendingCardId = null;
          syncSelectedCardVisual(null);
          clearGoalPreview();
          onPlayCard(cardId);
        });
        btn.addEventListener('pointerenter', (e) => {
          if ((e as PointerEvent).pointerType === 'touch') return;
          showGoalPreview(cardId);
        });
        btn.addEventListener('mouseenter', () => {
          if (isCoarsePointerDevice() || lastPointerType === 'touch') return;
          showGoalPreview(cardId);
        });
        btn.addEventListener('focus', () => {
          if (pendingCardId === cardId) return;
          showGoalPreview(cardId);
        });
        btn.addEventListener('pointerleave', (e) => {
          if ((e as PointerEvent).pointerType === 'touch') return;
          if (pendingCardId !== null) return;
          clearGoalPreview();
        });
        btn.addEventListener('mouseleave', () => {
          if (pendingCardId !== null) return;
          clearGoalPreview();
        });
        btn.addEventListener('blur', () => {
          if (pendingCardId !== null && isCoarsePointerDevice()) return;
          clearGoalPreview();
        });
      }
    }

    if (spellbookEl) {
      const unlocked = store.unlockedCodes();
      spellbookEl.innerHTML =
        unlocked.length > 0
          ? unlocked
              .map(
                (code) =>
                  `<code class="rounded-md border border-ok/35 bg-ok/10 px-2 py-0.5 font-mono text-[11px] font-bold text-ok">${escapeHtml(code)}</code>`,
              )
              .join('')
          : `<span>${escapeHtml(tw.spellbookEmpty)}</span>`;
    }

    const codeText = emitTowerLeanCode(floor, state, locale);
    if (codePreEl) {
      const codeEl = codePreEl.querySelector('code');
      if (codeEl) codeEl.textContent = codeText;
    }

    if (victoryEl) {
      victoryEl.hidden = !state.cleared;
      if (state.cleared) {
        const nextFloor = TOWER_FLOORS[floor.level];
        if (victoryTitleEl) {
          victoryTitleEl.textContent = nextFloor
            ? tw.clearedTitle(floor.monsterName[locale])
            : tw.allClearedTitle;
        }
        if (victoryDropEl) {
          victoryDropEl.textContent = nextFloor
            ? tw.unlockedDrop(floor.unlocks[locale])
            : tw.allClearedBody;
        }
        if (nextBtn) {
          nextBtn.hidden = !nextFloor;
          if (nextFloor) {
            nextBtn.textContent = tw.nextFloorCta(nextFloor.level, nextFloor.monsterName[locale]);
          }
        }
      }
    }

    if (defeatEl) {
      defeatEl.hidden = !state.defeated;
    }
  };

  const currentElapsedMs = () => floorElapsedMs ?? Math.max(0, Date.now() - floorStartedAt);

  const switchFloor = (floorId: TowerFloorId) => {
    resumedNoteText = '';
    state = createInitialTowerState(floorId, {
      hp: runHp,
      relicId: state.relicId,
      relicUsed: state.relicUsed,
    });
    floorStartedAt = Date.now();
    floorElapsedMs = null;
    if (inspectEl) inspectEl.hidden = true;
    if (posterWrap) posterWrap.hidden = true;
    if (posterDl) posterDl.hidden = true;
    if (copyTextStatusEl) copyTextStatusEl.hidden = true;
    verifySeq += 1;
    activeVerifySeq = 0;
    verifyingFloorId = null;
    verifyingCode = '';
    if (verifyStatusEl) verifyStatusEl.textContent = '';
    paintAll(false);
  };

  const onPlayCard = (cardId: TowerTacticId) => {
    resumedNoteText = '';
    const wasCleared = state.cleared;
    const prevSteps = state.played.length;
    const next = applyTowerCard(state, cardId);
    state = next;
    runHp = next.hp;

    if (next.lastEvent?.ok) {
      combo += 1;
      if (next.cleared && !wasCleared) {
        floorElapsedMs = Math.max(0, Date.now() - floorStartedAt);
        store.markCleared(next.floorId, next.played.length);
        playArcadeSound('victory', sfxEnabled);
        if (arenaEl) launchConfettiBurst(arenaEl);
      } else if (next.played.length > prevSteps) {
        playArcadeSound('gavel', sfxEnabled);
      }
      paintAll(true);
    } else {
      combo = 0;
      playArcadeSound('alert', sfxEnabled);
      paintAll(false);
    }
  };

  for (const btn of floorBtns) {
    const fId = btn.dataset.towerFloor as TowerFloorId | undefined;
    if (!fId) continue;
    btn.addEventListener('click', () => {
      playArcadeSound('click', sfxEnabled);
      switchFloor(fId);
    });
  }

  undoBtn?.addEventListener('click', () => {
    playArcadeSound('click', sfxEnabled);
    state = undoTowerStep(state);
    paintAll(false);
  });

  const retryCurrentFloor = () => {
    playArcadeSound('click', sfxEnabled);
    combo = 0;
    runHp = 3;
    switchFloor(state.floorId);
  };

  resetBtn?.addEventListener('click', retryCurrentFloor);
  retryBtn?.addEventListener('click', retryCurrentFloor);

  nextBtn?.addEventListener('click', () => {
    const floor = towerFloorById(state.floorId);
    const nextFloor = TOWER_FLOORS[floor.level];
    if (!nextFloor) return;
    playArcadeSound('click', sfxEnabled);
    switchFloor(nextFloor.id);
  });

  toggleCodeBtn?.addEventListener('click', () => {
    if (!codePreEl) return;
    const willOpen = codePreEl.hidden;
    codePreEl.hidden = !willOpen;
    toggleCodeBtn.setAttribute('aria-expanded', String(willOpen));
  });

  posterBtn?.addEventListener('click', () => {
    const floor = towerFloorById(state.floorId);
    const snap = store.snapshot();
    const dataUrl = renderVictoryPosterDataUrl({
      locale,
      mode: 'classic',
      title: `${floor.title[locale]} · ${floor.monsterName[locale]}`,
      rank: computeChallengeRank(state.played.length, floor.parSteps),
      badgesText: `${snap.cleared.length} / ${TOWER_FLOORS.length}F · ${towerLadderRank(snap.cleared.length, locale).tier}`,
      tiersText: snap.verified.includes(floor.id) ? tw.verifiedSeal : '',
      bestChars: buildTowerLeanCode(floor, state.played, locale, state.cleared).length,
      elapsedLabel: formatElapsedMs(currentElapsedMs()),
      nickname: getArcadeNickname(),
      siteUrl: `${location.origin}/${locale}/challenges`,
    });
    if (!dataUrl) return;
    if (posterImg) posterImg.src = dataUrl;
    if (posterWrap) posterWrap.hidden = false;
    if (posterDl) {
      posterDl.href = dataUrl;
      posterDl.download = `lean-tower-${floor.id}.png`;
      posterDl.hidden = false;
    }
  });

  // 按需显式触发真实 Lean 4.36 编译验证（绝不在页面初始化时后台下载 102 MB）。
  verifyBtn?.addEventListener('click', async () => {
    const floor = towerFloorById(state.floorId);
    if (!state.cleared) {
      if (verifyStatusEl) {
        verifyStatusEl.textContent = tw.verifyErrorStatus;
        verifyStatusEl.className = 'text-xs font-[650] text-warn';
      }
      playArcadeSound('alert', sfxEnabled);
      return;
    }

    const code = buildTowerLeanCode(floor, state.played, locale, true);
    const seq = ++verifySeq;
    activeVerifySeq = seq;
    verifyingFloorId = floor.id;
    verifyingCode = code;

    if (verifyStatusEl) {
      verifyStatusEl.textContent = tw.verifyingStatus;
      verifyStatusEl.className = 'text-xs font-[650] text-warn';
    }
    if (leanHostEl) leanHostEl.hidden = false;

    if (leanPanel) {
      leanPanel.setStarterCode?.(floor.starterCode);
      leanPanel.setCode(code, { focus: false });
      return;
    }

    if (loadingPromise) {
      const panel = await loadingPromise;
      if (seq !== verifySeq) return;
      panel?.setStarterCode?.(towerFloorById(verifyingFloorId ?? floor.id).starterCode);
      panel?.setCode(verifyingCode, { focus: false });
      return;
    }

    const panelMessages = {
      ...coreMessagesFor(locale).playground,
      title: floor.title[locale],
      hint: tw.verifyNote,
    };
    if (leanHostEl) {
      leanHostEl.innerHTML = renderLeanMarkup(locale, 'compact', panelMessages, undefined, {
        heading: false,
      });
    }

    verifyBtn.disabled = true;
    loadingPromise = (async (): Promise<TowerLeanPanel | null> => {
      try {
        const { createLeanPanel } = await import('../components/lean-panel');
        if (!leanHostEl) return null;
        leanPanel = createLeanPanel(leanHostEl, {
          variant: 'compact',
          code: verifyingCode,
          starterCode: floor.starterCode,
          locale,
          autoStart: false,
          startImmediately: true,
          onDiagnostics: (diagnostics, oracleVerdict, meta) => {
            if (!verifyingFloorId || activeVerifySeq !== verifySeq) return;
            const targetFloor = towerFloorById(verifyingFloorId);
            const isProcessing = meta?.isProcessing === true;
            const hasErrorDiagnostic = diagnostics.some(
              (d) => d.severity === 1 || d.severity === undefined,
            );
            const showVerifyError = () => {
              if (verifyStatusEl) {
                verifyStatusEl.textContent = tw.verifyErrorStatus;
                verifyStatusEl.className = 'text-xs font-[650] text-warn';
              }
              playArcadeSound('alert', sfxEnabled);
            };
            if (oracleVerdict?.ok === false) {
              showVerifyError();
              return;
            }
            if (
              extractVerificationTargets(targetFloor.starterCode).length > 0 &&
              oracleVerdict?.ok !== true
            ) {
              if (!isProcessing && hasErrorDiagnostic) showVerifyError();
              return;
            }
            if (!isExerciseSolved(targetFloor.starterCode, verifyingCode, diagnostics)) {
              if (!isProcessing && hasErrorDiagnostic) showVerifyError();
              return;
            }
            store.markVerified(targetFloor.id);
            if (verifyStatusEl) {
              verifyStatusEl.textContent = tw.verifiedSeal;
              verifyStatusEl.className = 'text-xs font-[650] text-ok';
            }
            playArcadeSound('victory', sfxEnabled);
            paintAll(false);
          },
        });
        return leanPanel;
      } catch {
        if (leanHostEl) {
          showEditorLoadFailure(leanHostEl, panelMessages, () => {
            leanPanel = null;
            verifyBtn.click();
          });
        }
        return null;
      }
    })().finally(() => {
      loadingPromise = null;
      verifyBtn.disabled = false;
    });
    await loadingPromise;
  });

  copyTextBtn?.addEventListener('click', async () => {
    const snap = store.snapshot();
    const rank = towerLadderRank(snap.cleared.length, locale);
    const elapsed = formatElapsedMs(currentElapsedMs());
    const url = `${location.origin}/${locale}/challenges`;
    const summary = `${tw.shareTextSummary(snap.cleared.length, TOWER_FLOORS.length, rank.tier, elapsed)} ${url}`;
    try {
      if (!navigator.clipboard) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(summary);
      if (copyTextStatusEl) {
        copyTextStatusEl.textContent = tw.copyTextDone;
        copyTextStatusEl.className = 'text-xs font-[650] text-ok';
        copyTextStatusEl.hidden = false;
      }
    } catch {
      if (copyTextStatusEl) {
        copyTextStatusEl.textContent = tw.copyTextFailed;
        copyTextStatusEl.className = 'text-xs font-[650] text-err';
        copyTextStatusEl.hidden = false;
      }
    }
  });

  // 浏览器后退命中 bfcache 时重新对齐顶部楼层按钮高亮与默认未通关层。
  window.addEventListener('pageshow', () => {
    const nextPending = store.firstPendingFloor();
    if (state.played.length === 0 && state.floorId !== nextPending) {
      state = createInitialTowerState(nextPending, {
        hp: runHp,
        relicId: state.relicId,
        relicUsed: state.relicUsed,
      });
    }
    paintAll(false);
  });

  paintAll(false);
  host.dataset.towerHydrated = 'true';
};
