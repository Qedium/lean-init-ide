**Read this when**: running an end-to-end human-perspective browser QA pass with a Browser Agent before a release, Show HN launch, or major UI/game redesign.
**Single source of truth**: automated WASM-free UI contracts live in [e2e-ui.mjs](../scripts/e2e-ui.mjs); game and lesson routes are defined in [nng.ts](../src/views/nng.ts) and [lesson-catalog.ts](../src/i18n/lesson-catalog.ts).
**Maintenance boundary**: contains only the executable Browser Agent QA checklist, assertions, and verdict template; architecture and CI details live in [ARCHITECTURE](ARCHITECTURE.en.md) and [CI](CI.en.md).

[简体中文](BROWSER-QA.md) | English

# Browser Agent QA Playbook

Use this playbook with a browser automation agent (Playwright or built-in Browser Agent) to verify the live site (`https://criticalthinking.de5.net`) or a local gateway (`pnpm run gateway` + `pnpm run dev`) from a first-time visitor / Show HN reader's perspective.

## 0. Global Invariants (Checked Throughout)

Monitor console and uncaught errors continuously across every step:

- [ ] **Zero runtime errors**: zero `console.error`, zero uncaught `pageerror`, zero `unhandledrejection`.
- [ ] **Cross-origin isolation active**: `window.crossOriginIsolated === true` and `typeof SharedArrayBuffer === 'function'`.
- [ ] **Clean bilingual switching**: toggling between `/en/...` and `/zh/...` renders clean copy with zero raw i18n keys (e.g. `nng.xxx`), garbled text, or horizontal overflow.
- [ ] **Desktop & mobile layout hygiene**: both `1440×900` and `390×844` viewports render cleanly with no clipped controls, overlaps, or visible layout shift.

---

## 1. Landing Page & Zero-Download First Impression (`/`, `/en/`, `/zh/`)

- [ ] Landing page renders the zero-download interactive `⊢` proof walkthrough within 5 seconds before downloading the 102 MiB runtime.
- [ ] Primary navigation links open Learn, Proof Games (NNG4), Proof Arcade Challenges, and Playground cleanly.
- [ ] Switching between `/en/` and `/zh/` updates headlines, CTAs, and footer links consistently.

---

## 2. 1-2-3 Level Game Hub (`/en/nng`, `/zh/nng`)

- [ ] **Level 1 (Game switcher)**: top selector switches cleanly between **Natural Number Game (NNG4)**, **Set Theory Game**, and **Logic Game**.
- [ ] **Level 2 (World directory)**: sidebar / horizontal world tabs display progress bars and switch the active world immediately.
- [ ] **Level 3 (Single focused world grid)**: main area shows only the selected world's levels (no wall-of-16-worlds clutter), and clicking a level opens its dedicated level view.

---

## 3. NNG4 Playthrough, Anti-Footgun UX & Real Lean Diagnostics

Test at least 3 representative levels: **Tutorial World Level 1** (`rfl`), **Level 2** (`rw [h]`), and **Multiplication World `mul_one`**:

- [ ] **Natural-Language Goal mode**: enabled by default with subtle raw Lean `⊢` syntax underneath; toggle switches immediately between plain-language and raw Lean view.
- [ ] **Compact grouped tactic & lemma pills (anti-footgun)**: clicking a pill opens the inline quick guide (signature + 2–3 examples + "Fill Input" / "Run Now"), and **never** blindly executes a step on single click.
- [ ] **Lightweight step autocomplete**: typing prefixes like `rw`, `zero`, or `mul` in the step input surfaces prefix-ranked suggestions that insert cleanly.
- [ ] **Horizontal step tabs & Undo/Rewind**: each accepted step appends a `✓ 1: ...` tab; clicking earlier tabs inspects historical `⊢` states, and Undo / Jump-to-Latest work cleanly.
- [ ] **Real Lean 4.36.0 error rejection (no false green check)**: submitting an invalid tactic (e.g. `rw [h]` when inapplicable) displays a real red Lean diagnostic and **never** renders a bare `⊢` or false green `✓`.
- [ ] **0-hint cleanliness**: levels with empty `hints: []` render no empty hint disclosure box.
- [ ] **Single victory card (regression check)**: solving a level (`no goals`) renders **exactly one** green victory card inside the proof panel (with `Next Level →` / `World Map` and `Play Again`), **never** two stacked duplicate green victory banners; `Next Level →` navigates cleanly and `Play Again` unlocks the input cleanly.

---

## 4. Set Theory Game & Logic Game Spot Check

- [ ] Switch to **Set Theory Game** in the Game Hub, open Level 1, verify goal rendering and valid tactic execution with zero `console.error`.
- [ ] Switch to **Logic Game**, open Level 1, verify goal rendering and valid tactic execution with zero `console.error`.

---

## 5. Lessons, Proof Arcade & Playground Spot Check

- [ ] Open Lesson 1 (`/en/learn/what-is-lean` and `/zh/learn/what-is-lean`): Goal walkthrough panel works without downloading WASM; after starting Lean, running a code block returns valid diagnostics.
- [ ] Open `/en/challenges`: all four themed arenas render cleanly, and entering a challenge supports play cards and opening in Playground.
- [ ] Open `/en/playground`: Monaco editor, Unicode symbol bar, and share-link button work cleanly without errors.

---

## 6. Real Human-Player UX Review & Objective Web UI Friendliness Rubric

**Persona requirement**: Do not stop at "button clicked, no crash." Actively play through as a **first-time visitor arriving from Show HN or social media with zero Lean background**, calling out anything unintuitive, sluggish, redundant, stiffly phrased, or visually unbalanced — with concrete, actionable fixes.

To stay objective rather than arbitrary, score every dimension (`1–5`) against these **7 Web UI Human-Friendliness Criteria** (grounded in Nielsen's Usability Heuristics + WCAG 2.1 AA readability) backed by real interaction screenshots (any score `< 4` requires screenshot evidence and a concrete fix proposal):

| # | Dimension | Baseline | Objective Checkpoints |
| --- | --- | --- | --- |
| U1 | **System Status Visibility** | Nielsen #1 | Runtime downloads, LSP startup, tactic evaluation, and win/error transitions are clearly visible within 1s — no silent "did my click register?" dead zones |
| U2 | **10-Second Beginner Clarity** | Nielsen #2 | Within 10s of landing, a newcomer understands what to prove and what to click first; natural-language Goal phrasing genuinely reads like plain language |
| U3 | **Error Prevention & Undo** | Nielsen #3 / #5 | Clicking a tactic pill opens its guide instead of firing blindly; invalid tactics surface clear red Lean diagnostics; Undo, history rewind, and replay recover cleanly |
| U4 | **Recognition Over Recall** | Nielsen #6 | Tactic signatures, examples, step autocomplete, and Unicode symbol buttons stay within reach so learners never memorize obscure Lean syntax |
| U5 | **Visual Hierarchy & Density** | Nielsen #8 | Single clear focal point per view (1-2-3 Game Hub, single victory card on clear — no duplicate cards, no empty disclosure boxes, no 16-world wall) |
| U6 | **Contrast & Typography** | WCAG 2.1 AA | Prose, monospace code, and green/red status badges maintain clear contrast and comfortable spacing with no awkward wording or truncation |
| U7 | **Desktop & Mobile Fit** | Responsive | `1440×900` and `390×844` have comfortable tap targets, zero horizontal overflow, and no clipped or overlapping controls |

---

## 7. Browser Agent Report Template

Always deliver **both a Bug List and an Objective UX Scorecard + Actionable Suggestions** with screenshot paths:

```markdown
### Browser QA Verdict: PASS / FAIL
- Target URL & Viewports: https://criticalthinking.de5.net (1440x900 + 390x844)
- Console Errors / Page Errors: 0
- Cross-Origin Isolated: true

#### A. Functional Checklist
- [PASS/FAIL] 1. Landing & EN/ZH switch
- [PASS/FAIL] 2. 1-2-3 Game Hub (NNG4 / Set Theory / Logic)
- [PASS/FAIL] 3. NNG4 playthrough (NL Goal, pill guide, autocomplete, Undo, real error, single victory card)
- [PASS/FAIL] 4. Set Theory & Logic spot check
- [PASS/FAIL] 5. Lessons, Proof Arcade & Playground spot check

#### B. Web UI Human-Friendliness Scorecard (1–5, Nielsen + WCAG AA)
- U1 System Status Visibility: X/5 — <observation>
- U2 10-Second Beginner Clarity: X/5 — <observation>
- U3 Error Prevention & Undo: X/5 — <observation>
- U4 Recognition Over Recall: X/5 — <observation>
- U5 Visual Hierarchy & Density: X/5 — <observation>
- U6 Contrast & Typography (WCAG AA): X/5 — <observation>
- U7 Desktop & Mobile Fit: X/5 — <observation>

#### C. Bug List (Must Fix Before Launch)
- <none or exact repro steps + screenshot paths>

#### D. Actionable UX Polish Suggestions (First-Time Player Perspective)
- <concrete, prioritized suggestions with affected view & expected UX gain>
```
