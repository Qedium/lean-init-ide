import type { CoreMessages } from '../types';

export const coreEn: CoreMessages = {
  nav: {
    home: 'Home',
    game: 'Number Game',
    lesson: 'Lessons',
    playground: 'Playground',
    github: 'GitHub',
    reference: 'Reference',
    challenges: 'Challenges',
    skipToContent: 'Skip to main content',
  },
  theme: {
    label: 'Theme',
    light: 'Light',
    dark: 'Dark',
    system: 'System',
  },
  language: {
    label: 'Language',
  },
  settings: {
    label: 'Settings',
    title: 'Preferences',
    autoStart: 'Download Lean automatically when the editor opens',
    autoStartHint:
      'When off you start Lean yourself. The runtime downloads for the selected architecture on first use and stays cached in this browser.',
    downloadSource: 'Download source',
    downloadSourceAuto: 'Auto (recommended)',
    downloadSourceMirror: 'ModelScope mirror (CN)',
    downloadSourceCdn: 'Same-origin CDN (R2)',
    downloadSourceHint: 'Applies immediately to the next chunk or runtime download.',
    clearCache: 'Clear runtime cache',
    clearCacheHint: 'Deletes the downloaded Lean runtime. The next start downloads it again.',
    clearCacheBusy: 'Clearing…',
    clearCacheDone: 'Cleared. The runtime will be downloaded again on the next start.',
    clearCacheFailed: 'Could not clear the cache. Try again.',
  },
  home: {
    eyebrow: 'Zero install · Interactive math proofs in the browser',
    title: 'Write your first zero-gap mathematical proof right in the browser',
    lead: 'Not a calculator that just spits out answers, but a strict math tutor that checks every step of reasoning. The full Lean 4 proof checker runs locally in your browser with zero backend—try the 5-second demo or start Lesson 1.',
    seoDescription:
      'Free browser-native Lean 4.36.0 online compiler for the Lean Language: interactive lessons, Natural Number Game, WebAssembly LSP, and Mathlib 4.',
    facts: (lessonCount) =>
      `Qedium · Lean Init IDE · Lean 4.36.0 runtime · client-side Web Worker · Init built in, Std / Batteries & wasm64 full Mathlib 4 (10,035 modules) on demand · zero backend · ${lessonCount} bilingual lessons · criticalthinking.de5.net`,
    factsRepo: 'GitHub repository',
    heroNote:
      'Unit tests only cover the cases you remembered to write. Lean uses mathematical logic to rule out every possible input at once, and the compiler stops you with a red line the moment a step breaks.',
    ctaPrimary: 'Start Lesson 1',
    ctaPrimarySub: '~3 min · structured track',
    continueCta: (lessonNumber) => `Continue Lesson ${lessonNumber}`,
    ctaSecondary: 'Open Playground',
    ctaSecondarySub: 'for Lean veterans',
    ctaArcade: 'Natural Number Game',
    ctaArcadeSub: '1:1 NNG4 port · 9 worlds, 79 levels',
    featuresTitle: 'Under the hood',
    featuresLead:
      'Lean 4.36.0 · Init + Std + Batteries + Mathlib 4 (On-demand) · LSP in the browser · zero backend',
    features: [
      {
        title: 'A real compiler, not a mock',
        body: 'The Lean 4.36.0 compiler and language server are compiled to WebAssembly and run in a Web Worker, handling parsing, elaboration and diagnostics. No regex shortcut ever decides whether a proof is valid.',
      },
      {
        title: 'Cross-origin isolation for wasm threads',
        body: 'COOP/COEP and SharedArrayBuffer let Lean’s memory model run unchanged, which is the biggest difference from an ordinary online sandbox.',
      },
      {
        title: '102 MB runtime downloaded in 4 MB ranges',
        body: 'A Service Worker fetches the runtime in 4 MB ranges from R2 through the same-origin gateway, verifies the complete asset and its SHA-256 before use, falls back to other sources on failure, and then uses the persistent browser cache.',
      },
      {
        title: 'Init + Std + Batteries + Mathlib 4 on demand',
        body: 'Only Init downloads by default. wasm32 mounts Std and Batteries on demand, while wasm64 (64-bit) loads full Mathlib 4 (10,035 modules, including import Mathlib.Tactic) chunk-by-chunk from your import closure with a memory guard.',
      },
    ],
    limitsTitle: 'Current limits',
    limitsBody:
      'Default wasm32 ships Init built in with Std and Batteries on demand; wasm64 (64-bit) loads full Mathlib 4 (10,035 modules, including import Mathlib.Tactic) chunk-by-chunk from your imports (no local Lake multi-file projects; bare full import Mathlib is blocked by the memory guard). Cross-origin isolation is required; Chromium-based browsers work best.',
    courseTitle: 'Lesson 1: a compiler that does math',
    courseBody:
      'Treat Lean as a type checker that understands mathematical sentences: run #eval and #check first, then write your first zero-gap proof.',
    courseCta: 'Start learning',
    pathsTitle: 'Three learning paths',
    pathMeta: (count) => `${count} lessons`,
    pathLessonsToggle: (count) => `Browse all ${count} lessons`,
    faqTitle: 'Frequently asked questions',
    faq: [
      {
        q: 'How is Lean Init IDE different from server-hosted Lean playgrounds?',
        a: 'Lean Init IDE compiles the real Lean 4.36.0 compiler and language server to WebAssembly and runs them locally in a Web Worker. There is no remote server queue, no login, and your Lean code never leaves your browser.',
      },
      {
        q: 'Which Lean 4 version and libraries are supported?',
        a: 'It runs Lean 4.36.0 with Init built in by default. The default wasm32 mode mounts Std and Batteries on demand, while wasm64 (64-bit) mode loads full Mathlib 4 (10,035 modules, including import Mathlib.Tactic) chunk-by-chunk from your imports.',
      },
      {
        q: 'Can I use the Lean 4 playground offline after the first load?',
        a: 'Yes. The first start downloads roughly 102 MB of WebAssembly runtime in 4 MB ranges, verifies SHA-256 integrity, and stores it in persistent browser cache so later visits boot locally without re-downloading.',
      },
      {
        q: 'What browsers and learning content are included?',
        a: 'Chromium-based browsers with cross-origin isolation (COOP/COEP and SharedArrayBuffer) work best. The site includes 27 bilingual interactive lessons, 16 interactive proof game worlds (1:1 NNG4 with 9 worlds / 79 levels, 4 Set Theory worlds, and 3 Natural Deduction worlds), 11 challenges, and a tactics reference.',
      },
    ],
    gameTitle: 'Natural Number Game (1:1 NNG4 Port)',
    gameBody:
      'A 1:1 port of Kevin Buzzard’s classic Natural Number Game: all 9 worlds and 79 levels running locally on Lean 4.36.0 Init, from 2 + 2 = 4 all the way to the NNG version of Fermat’s Last Theorem!',
    gameCta: 'Play Number Game',
    challengesTitle: 'Challenges · Experimental Prototypes',
    challengesBody:
      'Houses the early Proof Tower prototype and 11 free-form challenges preserved during active redesign.',
    challengesCta: 'Explore challenges',
    demo: {
      title: 'Five seconds first: a proof makes the goal shrink, line by line',
      body: 'No 102 MB runtime download. This is a real goal; press Next to see what Lean does to ⊢ at each step.',
      steps: [
        {
          goal: '⊢ 2 + 2 = 4',
          note: 'The referee hands you the goal: prove that 2 + 2 equals 4.',
        },
        {
          goal: '⊢ 4 = 4',
          note: 'Lean computes first: 2 + 2 reduces to 4, so the goal becomes “4 equals 4”.',
        },
        {
          goal: 'No goals left',
          note: 'Both sides are identical, so rfl stamps it; the proof is done.',
        },
      ],
      stepLabel: (current, total) => `Step ${current} / ${total}`,
      next: 'Next step',
      reset: 'Reset',
      wrong: {
        toggle: 'Try a wrong step',
        title: 'Looks right, but the kernel rejects it',
        code: 'theorem zero_add_wrong (n : Nat) : 0 + n = n := by\n  rfl',
        error: "tactic 'rfl' failed, equality lhs '0 + n' is not definitionally equal to rhs 'n'",
        note: '“Zero plus anything is itself” is true, but `0 + n` does not reduce to `n` by definition because `Nat.add` recurses on its second argument, and `rfl` only accepts definitional equality. Flip it to `n + 0 = n`, or use `Nat.zero_add n`.',
        cta: 'Open it in the Playground',
      },
    },
  },
  playground: {
    title: 'Lean 4 Online Playground',
    hint: 'Zero-backend WebAssembly LSP running locally in your browser (the runtime downloads on demand for the selected architecture and is cached).',
    editorLoading: 'Loading editor…',
    editorLoadingHint: 'Preparing syntax highlighting and editor UI',
    editorLoadFailed: 'Failed to load the editor bundle. Check your network and retry.',
    editorAriaLabel: 'Lean 4 code editor. Press Ctrl+M to toggle Tab key focus navigation.',
    seoDescription:
      'Open the Lean 4 Playground online with zero backend or server queue. Browser-based Lean 4.36.0 WebAssembly LSP, built-in Init, Std & Mathlib 4.',
    facts: (lessonCount) =>
      `Lean 4.36.0 · WebAssembly in a Web Worker · Init built in, Std / Batteries & wasm64 full Mathlib 4 (10,035 modules) on demand · zero backend · ${lessonCount} bilingual lessons · open source`,
    factsRepo: 'GitHub repository',
    defaultCode: `open Classical

noncomputable section

-- "This is obvious."
example (n : Nat) : n + 0 = n := rfl

-- "Left as an exercise to the reader."
theorem exercise_for_reader (a b : Nat) : a + b = b + a := by
  sorry

-- "By the axiom of choice, just pick one."
example (α : Type) (h : Nonempty α) : α := Classical.choice h

#check Classical.choice

end
`,
    start: 'Start Lean',
    stop: 'Stop Lean',
    goalTitle: 'Goal',
    goalPlaceholder: 'Move the cursor inside a proof to see the goal',
    goalEmpty: 'No goal at the cursor',
    goalUnsupported: 'This Lean LSP does not support goals',
    goalHint: 'Move the cursor inside the by block to see the current goal',
    goalSorryHint:
      'sorry closes the goal for now, so Lean reports no goal. Move the cursor inside the by block, or delete sorry, to see what still needs proving.',
    goalHypAdded: 'New hypothesis',
    goalHypChanged: 'Changed hypothesis',
    goalModeToggleLabel: 'Goal display mode',
    goalModePlain: 'Intuition',
    goalModeLean: 'Symbol',
    goalObjectsLabel: 'Objects',
    goalAssumptionsLabel: 'Assumptions',
    goalTargetLabel: 'Goal',
    examplesTitle: 'Examples',
    templatesTitle: 'Starter templates',
    diagnosticsTitle: 'Diagnostics',
    diagnosticsPlaceholder: 'Diagnostics appear after Lean starts',
    runPassed: 'Run passed',
    runPassedDetail: (warnings, ms) =>
      warnings > 0
        ? `${warnings} warning${warnings === 1 ? '' : 's'} · ${ms} ms`
        : `No errors · ${ms} ms`,
    severityError: 'Error',
    severityWarning: 'Warning',
    severityInfo: 'Info',
    abbreviationDetail: 'Unicode abbreviation',
    backToLesson: 'Back to lesson',
    lessonNoticeTitle: 'Lesson exercise',
    lessonNoticeHint: 'Show hint',
    lessonNoticeHintStep: (index, total) => `Hint ${index}/${total}`,
    challengeNoticeTitle: 'Opened from a math challenge',
    challengeNoticeBody:
      'The puzzle statement is below. If this browser already has an editor draft, it will not be overwritten silently.',
    challengeNoticeLoad: 'Load this challenge',
    challengeNoticeKeep: 'Keep my draft',
    challengeNoticeKept: 'Your draft is preserved. Load the challenge whenever you are ready.',
    challengeLoaded: 'Loaded the challenge starter code.',
    resetCode: 'Reset code',
    resetConfirmAction: 'Confirm reset?',
    exportCode: 'Export .lean',
    importCode: 'Import .lean',
    shareCode: 'Share link',
    shareCodeCopied: 'Share link copied',
    shareCodeFailed: 'Could not copy share link',
    shareCodeTooLong: 'Code exceeds 32 KB — use Export .lean instead',
    logShareCopied: 'Copied shareable link for current code.',
    symbolsTitle: 'Symbols',
    symbolsHint: 'Click to insert common Lean math symbols (hover for \\abbr)',
    logCodeImported: (name) => `Imported ${name}.`,
    logImportFailed: (reason) => `Import failed: ${reason}`,
    lessonPassed: 'Exercise passed',
    librariesTitle: 'Libraries',
    librariesHint:
      'Checked libraries load automatically when Lean starts; each button only loads or releases its own library.',
    librariesScope: 'Mathlib 4 on-demand guide & memory limits',
    libraryBuiltin: 'built in',
    libraryDefault: 'Load automatically on start',
    libraryLoad: 'Load',
    libraryLoading: (ratio) => `Downloading ${ratio}`,
    libraryLoaded: 'Loaded',
    libraryRelease: 'Release',
    libraryReleaseAll: 'Release all',
    mountedLibrariesTitle: 'Mounted libraries',
    mountedLibrariesEmpty: 'Init only (built in)',
    libraryAutoHint: 'Automatically loaded on demand from top-level imports.',
    libraryWithDeps: (label, deps) => `${label} (incl. ${deps})`,
    autoFetchingLibs: (labels) => `Loading ${labels}`,
    mathlibSwitchBanner: 'Mathlib import detected while running wasm32.',
    mathlibSwitchAction: 'Switch to wasm64 & load Mathlib',
    switchingRuntime: 'Switching…',
    libraryRequiredBy: (dependents) =>
      `Required by ${dependents}; release ${dependents} first or use "Release all"`,
    libraryRestarting: 'Restarting Lean…',
    libraryError: (message) => `Failed to load library: ${message}`,
    expand: 'Expand',
    panelsTitle: 'Panels',
    showPanels: 'Visible panels',
    resizeHint: 'Drag to resize the editor',
    splitHint: 'Drag to resize the columns',
    selectAll: 'Select all',
    copySelection: 'Copy',
    paste: 'Paste',
    copied: 'Copied',
    pasted: 'Pasted',
    clipboardFailed: 'Clipboard unavailable. Long-press the editor to use the system menu.',
    logCompletion: (line, column, count) => `completion @${line}:${column} -> ${count} items`,
    logHover: (line, column, found) => `hover ${line}:${column} -> ${found ? 'result' : 'null'}`,
    logRequestFailed: (method, message) => `${method} failed: ${message}`,
    logGoalFailed: (message) => `$/lean/plainGoal failed: ${message}`,
    logTitle: 'Log',
    logCopy: 'Copy log',
    logCopied: 'Copied',
    logClear: 'Clear',
    footer:
      'A real Lean LSP in the browser · Init built in, Std / Batteries & wasm64 full Mathlib 4 on demand · Chromium first',
    openFull: 'Open the full playground',
    statusIdle: 'Not started',
    statusLowMemory: 'Low-memory device · start manually',
    lowMemoryHint:
      'This device reports limited memory. Lean needs about 400 MB free, so the download no longer starts automatically — start it yourself when the device has room.',
    statusLoading: 'Downloading/loading Lean kernel…',
    statusLibraryLoading: (labels) => `Downloading ${labels} libraries…`,
    statusLibraryProgress: (label, percent, current, total) =>
      total > 1
        ? `Downloading ${label} (${current}/${total}) · ${percent}`
        : `Downloading ${label} · ${percent}`,
    statusStarting: 'Starting the LSP…',
    statusChunks: (loaded, total) => `${loaded} / ${total} MB`,
    statusMathlibChunks: (current, total, percent, source) => {
      const parts = [percent, source].filter(Boolean);
      return parts.length > 0
        ? `Downloading Mathlib (${current}/${total}) · ${parts.join(' · ')}`
        : `Downloading Mathlib (${current}/${total})…`;
    },
    assetSourceMirror: 'ModelScope',
    assetSourceCdn: 'R2',
    statusChunkFallback: (name, message) => `Chunk fallback ${name}: ${message}`,
    statusError: (message) => `Error: ${message}`,
    statusFailure: (message) => `Failed: ${message}`,
    statusCrash: 'The Lean process crashed',
    statusCrashStackOverflow: 'Call stack overflow in Lean worker',
    statusCrashPthreadPool: 'Worker thread pool exhausted',
    statusRecovering: 'Lean crashed — restarting automatically…',
    crashAutoTitle: 'Lean crashed — restarting automatically…',
    crashLoopTitle: 'Lean crashed repeatedly',
    crashAutoDetail: (message) =>
      `Your code is preserved. If it crashes again, edit the code and restart manually. Error: ${message}`,
    crashLoopDetail: (message) =>
      `The current code may have triggered deep recursion or a stack overflow inside Lean. Your code is preserved; edit it and restart manually. Error: ${message}`,
    crashStackOverflowTitle: 'Lean hit the call-stack limit',
    crashStackOverflowDetail: (message) =>
      `Deep simp or tactic recursion hit the browser worker call-stack limit. Your code is preserved — try lowering maxRecDepth (e.g. set_option maxRecDepth 256) or splitting heavy simp chains into smaller steps, then restart Lean. Error: ${message}`,
    crashPthreadPoolTitle: 'Worker thread pool exhausted',
    crashPthreadPoolDetail: (message) =>
      `Rapid restarts or concurrent file checks exhausted the browser worker thread pool. Your code is preserved — wait a moment and click "Restart Lean" to rebuild a clean pool. Error: ${message}`,
    crashRestartFailed:
      'Automatic restart failed. Check your network or cache, then retry manually.',
    crashDiagnostics: 'Lean crashed before producing diagnostics',
    restartLean: 'Restart Lean',
    crashReleaseLibraries: 'Release libraries & restart',
    copyError: 'Copy error',
    copyErrorDone: 'Copied',
    clearCacheAction: 'Clear cache',
    clearCacheActionDone: 'Cache cleared',
    clearCacheActionFailed: 'Clear failed',
    exportDiagnostics: 'Export diagnostics',
    exportDiagnosticsDone: 'Exported',
    memoryLimitTitle: 'Memory guard stopped Lean safely',
    memoryLimitDetail: (mb, limitMb) =>
      `Heap usage reached ${mb} / ${limitMb} MB. Lean stopped safely to prevent a tab crash. Narrow your imports or click "Release libraries & restart".`,
    memoryLimitDetailWithImport: (mb, limitMb, culprit) =>
      `Heap usage reached ${mb} / ${limitMb} MB. Lean stopped safely to prevent a tab crash. Likely triggered by heavy import (${culprit}) — narrow that import or click "Release libraries & restart".`,
    mathlibBudgetTitle: 'Mathlib import blocked by memory budget',
    mathlibUmbrellaBlocked: (imports) =>
      `Blocked umbrella import (${imports}): importing all of Mathlib at once risks browser OOM. Import specific modules instead (e.g. import Mathlib.Tactic.Ring or import Mathlib.Data.Set.Defs).`,
    mathlibClosureTooLarge: (modules, maxModules, mb, limitMb, culprit) =>
      `This Mathlib import closure (${modules} modules, ~${mb} MB) exceeds this device's safety budget (${maxModules} modules / ${limitMb} MB)${culprit ? `, mostly from ${culprit}` : ''}. Narrow your imports to specific submodules such as Mathlib.Tactic.Ring or Mathlib.Tactic.Linarith.`,
    mathlibStorageLow: (needMb, freeMb) =>
      `Insufficient browser storage: these Mathlib chunks need ~${needMb} MB, with ~${freeMb} MB free. Clear cache or switch to specific submodules such as Mathlib.Tactic.Ring or Mathlib.Tactic.NormNum.`,
    mathlibOnDemandEntry: 'Mathlib (wasm64 · On-demand)',
    mathlibOnDemandSwitchHint:
      'Switches to wasm64 (64-bit) and enables Mathlib on demand without pre-downloading the full bundle',
    mathlibQuickFix: 'Enable Mathlib (wasm64 · On-demand)',
    mathlibQuickFixUnsupported:
      'Memory64 is not supported in this browser; cannot enable wasm64 Mathlib',
    logMathlibOnDemandResolve: (modules, chunks) =>
      `Mathlib on-demand plan: ${modules} modules across ${chunks} chunks…`,
    logMathlibImportReload: (imports) =>
      `Detected new Mathlib import (${imports}); fetching chunks on demand and restarting Lean…`,
    logMathlibMemfsClean: (removed) =>
      `Detected switched/removed Mathlib import (${removed}); recycling worker to purge stale MEMFS mounts (OPFS cache preserved)…`,
    statusMemoryWarning: (mb, limitMb) => `High memory ${mb}/${limitMb} MB`,
    loadFailureTitle: 'Runtime download failed',
    startFailureTitle: 'Lean failed to start',
    loadFailureDetail:
      'The Lean runtime did not download completely. Click Retry, or turn off any VPN/proxy and try again.',
    offlineTitle: 'You are offline',
    offlineDetail:
      'The network is disconnected and the page scripts could not finish loading. Check your connection and refresh the page.',
    bootFailureTitle: 'Page failed to start',
    bootFailureDetail:
      'Page resources could not be loaded. Check your connection or refresh the page to try again.',
    staleChunkTitle: 'Site updated to a new version',
    staleChunkDetail:
      'The site was just updated and an older script chunk is no longer available. Please refresh the page and try again.',
    reloadPage: 'Refresh page',
    compatibilityTitle: 'This browser cannot run the Lean runtime',
    compatibilityDetail:
      'The playground needs cross-origin isolation (COOP/COEP) and SharedArrayBuffer. Use desktop Chrome or Edge, or open the site in a full browser; in-app browsers and some Android WebViews are not supported.',
    compatibilityError:
      'Lean LSP requires cross-origin isolation and SharedArrayBuffer; this browser does not expose them.',
    retryLoad: 'Retry',
    assetFallbackLabel: (name, message) => `Last fallback: ${name}: ${message}`,
    statusLspReady: 'LSP ready',
    statusWaitingDiagnostics: 'Waiting for diagnostics…',
    statusChecking: 'Checking file…',
    statusRunUnconfirmed: 'File check unconfirmed',
    statusReady: (_count, ms) => `Passed · ${ms} ms`,
    statusNoDiagnostics: (ms) => `No diagnostics · ${ms} ms`,
    diagnosticsUnconfirmed:
      'Lean is still busy or responding slowly — keep waiting or click Stop Lean to interrupt',
    logSwReady: 'Service worker ready; Lean assets stream in parallel chunks',
    logSwFailed: (message) =>
      `Service worker registration failed, falling back to Pages: ${message}`,
    swVersionMismatchFallback: 'Runtime asset version mismatch; reload to upgrade.',
    assetFallbackUnknown: 'unknown error',
    logCacheCleared: 'Cleared the Lean asset cache (fresh=1)',
    logDraftRestored: 'Restored the local draft from your last visit',
    logRuntimeVersion: (summary) => `Runtime build: ${summary}`,
    logRuntimeReady: 'Runtime assets ready',
    logRuntimeError: (message) => `Runtime error: ${message}`,
    logRuntimeCrash: (message) => `Lean process crashed: ${message}`,
    logAutoRestart: 'Restarting Lean automatically…',
    logRecovered: 'Lean restarted; editor contents preserved',
    logRunBarrierFallback: 'Could not confirm file processing finished; holding pass banner',
    logProgressHeartbeat: (lineRange, elapsedSec, memoryText) => {
      const parts: string[] = [];
      if (lineRange) {
        parts.push(
          lineRange.startLine === lineRange.endLine
            ? `line ${lineRange.startLine}`
            : `lines ${lineRange.startLine}–${lineRange.endLine}`,
        );
      }
      parts.push(`${elapsedSec}s elapsed`);
      if (memoryText) parts.push(`memory ${memoryText}`);
      return `Computing (${parts.join(' · ')})`;
    },
    logInitialize: (seconds) => `initialize finished in ${seconds}s`,
    logStartFailed: (message) => `Startup failed: ${message}`,
    logStopped: 'Lean engine stopped, worker and memory released',
    logLowMemory:
      'Low-memory device: auto-start disabled and the persistent cache capped at 128 MB',
    statusMemoryLimit: 'Near memory limit · stopped safely',
    logMemoryWarning: (mb, limitMb) =>
      `Memory entered warning tier (${mb} / ${limitMb} MB); engine will recycle automatically when idle`,
    logMemorySoftRecycle: (mb) =>
      `Memory reached ${mb} MB (soft threshold); recycled idle engine to release heap`,
    logMemoryImportRecycle: (mb) =>
      `Imports changed at ${mb} MB heap; recycled engine cleanly before reopening`,
    logMemoryBackgroundRelease: (mb) =>
      `Tab hidden at ${mb} MB peak heap; released Lean engine memory`,
    logMemoryHardLimit: (mb, limitMb) =>
      `Memory reached hard limit (${mb} / ${limitMb} MB); stopped engine to protect tab stability`,
    runtimeTitle: 'Runtime',
    advancedTitle: 'Advanced',
    runtimeWasm32: 'wasm32 (stable default)',
    runtimeWasm64: 'wasm64 (64-bit)',
    runtimeExperimentalWarning:
      'Runtime selection: lightweight wasm32 (up to 4 GiB on non-iOS devices) is the default. wasm64 (64-bit) supports up to 16 GiB linear memory on non-iOS devices and on-demand full Mathlib 4 (10,035 modules, including import Mathlib.Tactic). iOS/iPadOS uses a conservative Jetsam-safe memory profile.',
    runtimeWasm64NoLibraries:
      'This lesson needs an extension library that has no wasm64 build yet. Switch back to wasm32 to use it.',
    logRuntimeAutoStable:
      'This lesson needs an extension library; switched back to the stable wasm32 runtime',
    libraryQuickFix: (library) => `Enable ${library} and switch to the stable runtime`,
    libraryQuickFixDone: (library) => `Preparing ${library}; Lean will restart when ready…`,
    runtimeWasm64Unsupported:
      'Memory64 is not supported in this browser; staying on the stable wasm32 runtime',
    runtimeWasm64AssetNote:
      'wasm64 uses a dedicated 64-bit Lean 4.36.0 runtime with up to 16 GiB linear memory (non-iOS; conservative Jetsam-safe profile on iOS/iPadOS) and automatically loads the Std / Lean core plus full Mathlib 4 (10,035 modules, including import Mathlib.Tactic) on demand from top-level imports.',
    runtimeWasm64NotPublished:
      'No published wasm64 runtime assets are configured yet; falling back to stable wasm32',
    logWasm64Loading: 'Loading wasm64 runtime pack (64-bit Lean 4.36.0 + Init)…',
    logWasm64Stage: (stage) => {
      if (stage === 'cache-hit') return 'wasm64 cache hit: reusing cached kernel';
      if (stage === 'compile-cached') return 'Loading cached Lean Wasm64 kernel…';
      if (stage === 'compile') return 'Compiling Lean Wasm kernel…';
      return `wasm64 asset: ${stage}`;
    },
    statusWasm64Downloading: 'Downloading wasm64 runtime packs…',
    statusWasm64DownloadingProgress: (ratio, source) =>
      source ? `wasm64 core · ${ratio} · ${source}` : `wasm64 core · ${ratio}`,
    statusWasm64Cached: 'Cache hit · fast-booting wasm64…',
    statusWasm64Compiling: 'Compiling wasm64 kernel…',
    statusWasm64CompilingCached: 'Loading cached wasm64 kernel…',
    logRuntimeArchSelected: (arch) => `Runtime preference switched to ${arch}`,
  },
  reference: {
    eyebrow: 'Lean 4 · Reference',
    title: 'Tactics and symbols at a glance',
    lead: 'The tactics, symbols and errors you reach for most, all on one page. Come back when you forget one instead of rereading a whole lesson.',
    searchPlaceholder: 'Filter tactics, symbols, errors, or Mathlib modules…',
    searchClear: 'Clear',
    searchNoMatch: 'No matching entries. Try another keyword.',
    copyLabel: 'Copy',
    copiedLabel: 'Copied',
    tacticsTitle: 'Tactics',
    tacticsLead: 'Look things up by “what am I trying to do”, not by memorizing names.',
    tactics: [
      {
        name: 'intro h',
        body: 'When the goal is P → Q or ∀ x, ..., bring the premise or variable into context.',
        example: '⊢ P → Q  →  intro h  →  h : P ⊢ Q',
      },
      {
        name: 'exact h',
        body: 'You already hold a proof whose type matches the goal exactly.',
        example: 'h : P  →  exact h closes ⊢ P',
      },
      {
        name: 'apply h',
        body: 'Replace the goal with the premises of lemma h; useful when applying a lemma rather than handing over a proof.',
        example: 'hf : Injective f, ⊢ a = b  →  apply hf  →  ⊢ f a = f b',
      },
      {
        name: 'rcases h with ⟨x, hx⟩',
        body: 'Unpack an existential, conjunction or disjunction; use it when h is a proof.',
        example: 'h : ∃ k, n = 2 * k  →  rcases h with ⟨k, hk⟩',
      },
      {
        name: 'induction n with',
        body: 'Structural induction on a natural or a list; follow the recursive definition when choosing the variable.',
        example: 'induction n with | zero => ... | succ k ih => ...',
      },
      {
        name: 'rw [h]',
        body: 'Rewrite the goal with an equation; use ← for the other direction.',
        example: 'h : a = b  →  rw [h] replaces a with b in the goal',
      },
      {
        name: 'simp [defs]',
        body: 'Simplify with definitions and simp lemmas; simp only narrows the set of lemmas.',
        example: 'simp [sum, ih]',
      },
      {
        name: 'grind',
        body: 'Finish linear arithmetic, equalities and propositional reasoning automatically.',
        example: 'after rw [hx, hy]  →  grind',
      },
      {
        name: 'by_cases h : P',
        body: 'Split the goal into the P and ¬P cases.',
        example: 'by_cases h : n = 0  →  prove both branches',
      },
      {
        name: 'constructor',
        body: 'Split a ∧, ↔ or structure goal and prove each subgoal.',
        example: '⊢ P ∧ Q  →  constructor',
      },
      {
        name: 'decide',
        body: 'Let the compiler exhaust concrete numeric goals such as bitmasks or small enumerations.',
        example: '⊢ (0xF0 : BitVec 8) &&& 0x0F = 0  →  decide',
      },
      {
        name: 'ext i',
        body: 'Prove two fixed-width bitvectors (or functions) equal by expanding bit by bit or point by point.',
        example: '⊢ x ||| 0#8 = x  →  ext i  →  simp',
      },
      {
        name: 'simp [HashMap.getD_insert]',
        body: 'Unfold data-structure read/write lemmas; engineering lessons pair it with h.symm to rule out the same-key case.',
        example: 'simp [transfer, balance, HashMap.getD_insert, h.symm]',
      },
    ],
    symbolsTitle: 'Symbols',
    symbolsLead:
      'Type the backslash abbreviation and press space or Tab; the editor also offers completions.',
    symbols: [
      { symbol: '→', abbreviation: '\\to', meaning: 'implication / function type' },
      { symbol: '←', abbreviation: '\\leftarrow', meaning: 'reverse / assignment (gets)' },
      { symbol: '↔', abbreviation: '\\iff', meaning: 'if and only if' },
      { symbol: '∀', abbreviation: '\\forall', meaning: 'universal quantifier' },
      { symbol: '∃', abbreviation: '\\exists', meaning: 'existential quantifier' },
      { symbol: '∧', abbreviation: '\\and', meaning: 'and' },
      { symbol: '∨', abbreviation: '\\or', meaning: 'or' },
      { symbol: '¬', abbreviation: '\\not', meaning: 'not' },
      { symbol: '∣', abbreviation: '\\mid', meaning: 'divides' },
      { symbol: '∈', abbreviation: '\\in', meaning: 'member of' },
      { symbol: '⊆', abbreviation: '\\subseteq', meaning: 'subset' },
      {
        symbol: '⟨ ⟩',
        abbreviation: '\\langle \\rangle',
        meaning: 'constructor / anonymous constructor',
      },
    ],
    errorsTitle: 'Common errors',
    errorsLead:
      'Check which line the error points at, then put the cursor inside the proof to read the goal.',
    errors: [
      {
        error: 'type mismatch',
        cause: 'A proof or value has a different type from the one expected.',
        fix: 'Read expected / got in the message, and use #check to confirm the type of a name.',
      },
      {
        error: 'unknown identifier',
        cause: 'The name is misspelled, in another namespace, or not imported.',
        fix: 'Search with #check; watch for prefixes such as Nat. and List.',
      },
      {
        error: 'unsolved goals',
        cause: 'Some goal is still open, often a missing branch or final step.',
        fix: 'Put the cursor inside the proof and read the goal; add exact, rfl or grind.',
      },
      {
        error: "declaration uses 'sorry'",
        cause: 'A sorry placeholder is still present, so the proof is not finished.',
        fix: 'Close each goal; course exercises require zero sorry.',
      },
      {
        error: 'function expected',
        cause:
          'A non-function is being applied, usually due to missing parentheses or argument order.',
        fix: 'Use #check to inspect the type, then fix argument order and parentheses.',
      },
    ],
    mathlib: {
      title: 'Full Mathlib 4 on-demand support (wasm64 64-bit runtime)',
      lead: 'The wasm64 (64-bit) runtime ships full Mathlib 4 (mathlib-full, 10,035 modules across 130 chunks): OFF by default with zero pre-download, fetching only the chunks needed by your top-level import closure (including import Mathlib.Tactic) into OPFS under device-tier budgets and a memory guard. Non-iOS devices support up to 16 GiB linear memory (4 GiB on wasm32); iOS/iPadOS uses a conservative Jetsam-safe profile. Default wasm32 has no Mathlib pack.',
      columns: {
        scope: 'Scope',
        included: 'Covered (on-demand import)',
        missing: 'Browser limits / notes',
      },
      rows: [
        {
          scope: 'Core Mathlib (10,035 modules)',
          included: [
            'Mathlib.Data.*',
            'Mathlib.Algebra.*',
            'Mathlib.Analysis.*',
            'Mathlib.Topology.*',
            'Mathlib.NumberTheory.*',
            'Mathlib.Order.*',
          ],
          missing: ['Bare full import Mathlib is blocked by the memory/storage guard'],
        },
        {
          scope: 'Automation and tactics',
          included: [
            'import Mathlib.Tactic',
            'ring / ring_nf',
            'linarith / nlinarith',
            'norm_num',
            'positivity',
            'field_simp',
            'aesop',
            'simp_rw / gcongr / congr!',
          ],
          missing: ['polyrith (requires external cloud Sage service)'],
        },
        {
          scope: 'Companion libraries',
          included: [
            'Batteries.*',
            'Aesop.*',
            'Qq.*',
            'Plausible.*',
            'ProofWidgets.*',
            'ImportGraph.*',
          ],
          missing: ['No standalone wasm64 Batteries button (resolved via Mathlib)'],
        },
        {
          scope: 'Typical closure cost (chunked)',
          included: [
            'Set.Defs + SimpRw: 131 modules / 168.5 MiB',
            'Aesop: 167 modules / 47.4 MiB',
            'Ring: 761 modules / 405.6 MiB',
            'Real.Basic: 814 modules / 417.8 MiB',
          ],
          missing: ['Requires one-time cached Std (~335 MiB); chunks persist in OPFS'],
        },
        {
          scope: 'Runtime and memory budgets',
          included: [
            'wasm64 + Std + mathlib-full (on-demand)',
            'Non-iOS: up to 4 GiB (wasm32) / 16 GiB (wasm64)',
            'iOS/iPadOS: conservative Jetsam-safe profile',
          ],
          missing: ['No Mathlib on default wasm32', 'Local multi-file Lake projects'],
        },
      ],
      tactics: {
        title: 'Common Mathlib 4 tactic entry points on wasm64',
        lead: 'All tactics below ship inside full Mathlib 4 (mathlib-full) and load on demand when you import their module (or import Mathlib.Tactic) on wasm64 (cached in OPFS after first download).',
        availableTitle: 'Available (import module or Mathlib.Tactic on wasm64)',
        unavailableTitle: 'Blocked / unavailable in browser',
        available: [
          { name: 'All Mathlib tactics', module: 'Mathlib.Tactic' },
          { name: 'ring / ring_nf', module: 'Mathlib.Tactic.Ring' },
          { name: 'linarith / nlinarith', module: 'Mathlib.Tactic.Linarith' },
          { name: 'norm_num', module: 'Mathlib.Tactic.NormNum' },
          { name: 'positivity', module: 'Mathlib.Tactic.Positivity' },
          { name: 'field_simp', module: 'Mathlib.Tactic.FieldSimp' },
          { name: 'aesop', module: 'Aesop' },
          { name: 'simp_rw', module: 'Mathlib.Tactic.SimpRw' },
          { name: 'gcongr', module: 'Mathlib.Tactic.GCongr' },
          { name: 'congr!', module: 'Mathlib.Tactic.CongrExclamation' },
          { name: 'convert / convert!', module: 'Mathlib.Tactic.Convert' },
          { name: 'split_ifs', module: 'Mathlib.Tactic.SplitIfs' },
          { name: '@[simps]', module: 'Mathlib.Tactic.Simps' },
          { name: 'Nat.Prime', module: 'Mathlib.Data.Nat.Prime.Basic' },
          { name: 'ℝ (Reals)', module: 'Mathlib.Data.Real.Basic' },
        ],
        unavailable: [
          'import Mathlib (bare full umbrella blocked)',
          'polyrith (external Sage service)',
          'wasm32 runtime (no Mathlib pack)',
        ],
        coreNote:
          'omega, grind, simp, decide and rw come from Lean core Init. They work on default wasm32 and do not require loading Mathlib.',
      },
      note: 'Full Mathlib 4 (10,035 modules, including import Mathlib.Tactic) loads chunk-by-chunk on demand under wasm64 (64-bit); bare full import Mathlib remains blocked by the memory/storage guard.',
      docLabel: 'See Mathlib 4 closure costs and verification command',
    },
    ctaTitle: 'Keep practicing',
    ctaBody: 'A reference saves you once; muscle memory comes from writing.',
    ctaPlayground: 'Open Playground',
    ctaLesson: 'Back to Lesson 1',
  },
  privacy: {
    eyebrow: 'Transparency',
    title: 'Privacy notice',
    updated: 'Last updated: 2026-11-19',
    intro:
      'This is a front-end-only teaching project: Lean runs inside your browser and the code you write is never uploaded. To diagnose startup failures and performance, we collect a small amount of anonymous runtime telemetry.',
    sections: [
      {
        heading: 'What we collect',
        paragraphs: [
          'The page type (home / lesson / playground), interface language and a timestamp.',
          'Startup stages: whether the service worker registered, which asset source was used, bytes downloaded, download duration, the runtime architecture (wasm32 / wasm64), time until the language server is ready, and time to the first diagnostics.',
          'Error summaries: error name, a message truncated to 120 characters, and a stack frame count; never the code in your editor.',
          'A device tier flag: whether the device reports limited memory (derived from navigator.deviceMemory); no model or device identifier is recorded.',
        ],
      },
      {
        heading: 'What we do not collect',
        paragraphs: [
          'Our code sets no cookies, writes no user identifier, performs no fingerprinting, and loads no advertising or social scripts.',
          'Editor contents and exercise code are never sent to a server.',
        ],
      },
      {
        heading: 'Third-party analytics',
        paragraphs: [
          'The site enables Cloudflare Web Analytics: Cloudflare collects aggregate page views and Core Web Vitals without cookies or fingerprinting. Those requests go straight to Cloudflare and never touch our /api/telemetry receiver.',
          'Cloudflare processes that data under its own privacy policy; this site only sees aggregate reports and cannot link them to a person.',
        ],
      },
      {
        heading: 'How it is used',
        paragraphs: [
          'The data only answers questions such as “which startup step fails”, “which source is slow” and “do low-memory devices fail”. It is sent at a 50% sample rate, with error events always sent.',
          'The receiver validates the payload and writes short-lived service logs (Cloudflare Workers Logs, auto-expiring after a few days). It is never stored in a database, sold or shared.',
          'Cloudflare, as the host, processes request metadata (including IP) in short-lived logs for security and troubleshooting; retention is set by the platform and we do not correlate it with anything.',
        ],
      },
      {
        heading: 'Local storage',
        paragraphs: [
          'Theme, language, auto-start preference, lesson progress and exercise drafts live in localStorage; drafts never leave your browser.',
          'The Lean runtime and the diagnostic source preference live in CacheStorage / IndexedDB, so the ~102 MB download is not repeated.',
          'You can clear all of it from your browser settings at any time; the site still works.',
        ],
      },
      {
        heading: 'How to opt out',
        paragraphs: [
          'With Do Not Track enabled, this site sends no runtime telemetry at all.',
          'You can also block /api/telemetry with a content blocker; no functionality is affected.',
        ],
      },
      {
        heading: 'Contact',
        paragraphs: [
          'For privacy questions or deletion requests, reach us through the GitHub Issues of the repository.',
        ],
      },
    ],
    note: 'This page describes the project; it is not legal advice.',
    backHome: 'Back home',
  },
  footer: {
    license: 'Apache-2.0 OR MulanPSL-2.0',
    note: 'A real Lean LSP in the browser · Init + Std + Batteries + Mathlib 4 (On-demand)',
    repo: 'Source',
    privacy: 'Privacy',
  },
  notFound: {
    title: 'Page not found',
    body: 'That link may have expired. Head back to the home page.',
    cta: 'Back home',
  },
};

export const progressiveHintsLabelEn = (count: number): string => `Show hints (${count})`;
