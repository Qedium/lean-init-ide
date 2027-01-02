import { buttonClass, ghostButtonClass } from '../components/ui';
import { REPO_URL } from '../site/feedback';
import { coreMessagesFor, type Locale } from '../i18n/core';
import { docSuffixFor } from '../i18n/locale-meta';
import { FIRST_LESSON_SLUG } from '../site/router';
import { escapeHtml } from './html';

const chipClass = (value: string): string =>
  !/\s/.test(value) && value.length <= 28 ? 'whitespace-nowrap' : 'max-w-full break-words';

const chip = (value: string): string =>
  `<code class="inline-block rounded bg-panel-soft px-2 py-0.5 font-mono text-[13px] leading-relaxed text-fg ${chipClass(value)}">${escapeHtml(value)}</code>`;

const chipList = (values: readonly string[]): string =>
  `<span class="flex flex-wrap gap-1.5">${values.map(chip).join('')}</span>`;

const isProseNote = (value: string): boolean =>
  /[\u4e00-\u9fff]|[（）()]/.test(value) || value.trim().split(/\s+/).length > 4;

const renderInlineLeanTokens = (text: string): string => {
  const escaped = escapeHtml(text);
  return escaped.replace(
    /\b(import\s+Mathlib(?:\.[A-Za-z0-9_*]+)*|Mathlib(?:\.[A-Za-z0-9_*]+)+|Batteries(?:\.[A-Za-z0-9_*]+)*|polyrith|wasm64|wasm32)\b/g,
    '<code class="rounded bg-panel-soft px-1.5 py-0.5 font-mono text-[12.5px] text-fg break-words">$1</code>',
  );
};

const missingNoteList = (values: readonly string[]): string =>
  `<div class="flex flex-col gap-1.5">${values
    .map((value) =>
      isProseNote(value)
        ? `<p class="m-0 text-[13.5px] leading-relaxed text-muted">${renderInlineLeanTokens(value)}</p>`
        : chip(value),
    )
    .join('')}</div>`;

const mutedChip = (value: string): string =>
  `<code class="inline-block rounded bg-panel-soft px-2 py-0.5 font-mono text-[13px] leading-relaxed text-muted ${chipClass(value)}">${escapeHtml(value)}</code>`;

const copyButton = (value: string, label: string): string =>
  `<button type="button" class="min-h-9 max-[1024px]:min-h-11 touch:min-h-11 shrink-0 cursor-pointer rounded-md border border-line bg-panel-soft px-2 py-1 text-xs font-medium text-muted transition-colors hover:border-line-strong hover:text-fg" data-ref-copy="${escapeHtml(value)}" aria-label="${escapeHtml(`${label} ${value}`)}">${escapeHtml(label)}</button>`;

const searchText = (...parts: string[]): string => escapeHtml(parts.join(' ').toLowerCase());

const asciiAnchor = (prefix: string, raw: string, index: number): string => {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug ? `${prefix}-${slug}` : `${prefix}-${index + 1}`;
};

export const renderReference = (locale: Locale): string => {
  const t = coreMessagesFor(locale).reference;

  const tactics = t.tactics
    .map(
      (tactic, index) => `
      <article id="${asciiAnchor('tactic', tactic.name, index)}" class="flex h-full scroll-mt-24 flex-col rounded-2xl border border-line bg-panel p-5" data-ref-item data-ref-search="${searchText(tactic.name, tactic.body, tactic.example)}">
        <div class="flex items-start justify-between gap-2">
          <code class="min-w-0 break-words font-mono text-[15px] font-[650] leading-snug text-accent">${escapeHtml(tactic.name)}</code>
          ${copyButton(tactic.name, t.copyLabel)}
        </div>
        <p class="mb-0 mt-2 text-[15px] leading-relaxed text-muted">${escapeHtml(tactic.body)}</p>
        <pre class="mb-0 mt-auto pt-3 overflow-x-auto"><code class="block whitespace-pre-wrap break-words rounded-lg bg-panel-soft px-3.5 py-2.5 font-mono text-[13.5px] leading-relaxed text-fg">${escapeHtml(tactic.example)}</code></pre>
      </article>`,
    )
    .join('');

  const symbols = t.symbols
    .map(
      (item) => `
      <div class="flex items-center gap-3 rounded-xl border border-line bg-panel px-3.5 py-2.5" data-ref-item data-ref-search="${searchText(item.symbol, item.abbreviation, item.meaning)}">
        <span class="w-10 shrink-0 text-center font-mono text-xl text-fg">${escapeHtml(item.symbol)}</span>
        <div class="min-w-0 flex-1">
          <code class="block whitespace-nowrap font-mono text-[13.5px] text-accent">${escapeHtml(item.abbreviation)}</code>
          <p class="mb-0 mt-0.5 break-words text-[13.5px] leading-snug text-muted">${escapeHtml(item.meaning)}</p>
        </div>
        ${copyButton(item.symbol, t.copyLabel)}
      </div>`,
    )
    .join('');

  const errors = t.errors
    .map(
      (item, index) => `
      <article id="${asciiAnchor('error', item.error, index)}" class="flex h-full scroll-mt-24 flex-col rounded-2xl border border-line bg-panel p-5" data-ref-item data-ref-search="${searchText(item.error, item.cause, item.fix)}">
        <code class="break-words font-mono text-[14.5px] font-[650] text-err">${escapeHtml(item.error)}</code>
        <p class="mb-0 mt-2 text-[15px] leading-relaxed text-muted">${escapeHtml(item.cause)}</p>
        <p class="mb-0 mt-auto pt-2 text-[15px] leading-relaxed text-fg">${escapeHtml(item.fix)}</p>
      </article>`,
    )
    .join('');

  const mathlibRows = t.mathlib.rows
    .map(
      (row) => `
        <tr class="border-t border-line align-top">
          <th scope="row" class="w-[22%] px-3 py-3 text-left text-[13px] font-[650] text-fg">${escapeHtml(row.scope)}</th>
          <td class="px-3 py-3">${chipList(row.included)}</td>
          <td class="px-3 py-3">${missingNoteList(row.missing)}</td>
        </tr>`,
    )
    .join('');

  const availableTactics = t.mathlib.tactics.available
    .map(
      (item) => `
        <li class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-line/70 py-1.5 first:border-t-0 first:pt-0 last:pb-0" data-ref-item data-ref-search="${searchText(item.name, item.module)}">
          <code class="whitespace-nowrap font-mono text-[12px] text-fg">${escapeHtml(item.name)}</code>
          <span class="font-mono text-[11px] text-muted">${escapeHtml(item.module)}</span>
        </li>`,
    )
    .join('');

  const unavailableTactics = t.mathlib.tactics.unavailable.map(mutedChip).join('');

  const mathlibDocHref = `${REPO_URL}/blob/main/docs/MATHLIB-SUBSET${docSuffixFor(locale)}.md`;

  return `
    <section class="max-w-[960px]">
      <p class="mt-0 mb-2 text-[13.5px] uppercase tracking-[0.12em] text-accent">${escapeHtml(t.eyebrow)}</p>
      <h1 class="mt-0 mb-4 text-[clamp(28px,3.8vw,42px)] tracking-[-0.015em]">${escapeHtml(t.title)}</h1>
      <p class="mt-0 mb-0 text-[17px] leading-relaxed text-muted">${escapeHtml(t.lead)}</p>
      <div class="mt-5 flex max-w-[520px] items-center gap-2">
        <input
          type="search"
          data-role="reference-filter"
          class="min-h-10 max-[1024px]:min-h-11 touch:min-h-11 w-full rounded-xl border border-line bg-panel px-3.5 py-2 text-base text-fg placeholder:text-muted"
          placeholder="${escapeHtml(t.searchPlaceholder)}"
          aria-label="${escapeHtml(t.searchPlaceholder)}"
          autocomplete="off"
          spellcheck="false"
        />
        <button
          type="button"
          data-role="reference-filter-clear"
          class="${ghostButtonClass} shrink-0"
          hidden
        >${escapeHtml(t.searchClear)}</button>
      </div>
      <p
        data-role="reference-empty"
        class="mt-3 mb-0 text-sm text-muted"
        role="status"
        aria-live="polite"
        hidden
      >${escapeHtml(t.searchNoMatch)}</p>
    </section>

    <section class="mt-[clamp(36px,5vw,56px)]" data-ref-section>
      <h2 class="mt-0 mb-1.5 text-lg font-bold">${escapeHtml(t.tacticsTitle)}</h2>
      <p class="mt-0 mb-4 text-sm text-muted">${escapeHtml(t.tacticsLead)}</p>
      <div class="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">${tactics}</div>
    </section>

    <section class="mt-[clamp(36px,5vw,56px)]" data-ref-section>
      <h2 class="mt-0 mb-1.5 text-lg font-bold">${escapeHtml(t.symbolsTitle)}</h2>
      <p class="mt-0 mb-4 text-sm text-muted">${escapeHtml(t.symbolsLead)}</p>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">${symbols}</div>
    </section>

    <section class="mt-[clamp(36px,5vw,56px)]" data-ref-section>
      <h2 class="mt-0 mb-1.5 text-lg font-bold">${escapeHtml(t.errorsTitle)}</h2>
      <p class="mt-0 mb-4 text-sm text-muted">${escapeHtml(t.errorsLead)}</p>
      <div class="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">${errors}</div>
    </section>

    <section class="mt-[clamp(36px,5vw,56px)]" data-ref-section>
      <h2 class="mt-0 mb-1.5 text-lg font-bold">${escapeHtml(t.mathlib.title)}</h2>
      <p class="mt-0 mb-4 text-sm leading-relaxed text-muted">${escapeHtml(t.mathlib.lead)}</p>
      <div class="overflow-x-auto rounded-2xl border border-line bg-panel">
        <table class="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr class="text-xs uppercase tracking-[0.08em] text-muted">
              <th scope="col" class="px-3 py-2.5 font-[650]">${escapeHtml(t.mathlib.columns.scope)}</th>
              <th scope="col" class="px-3 py-2.5 font-[650]">${escapeHtml(t.mathlib.columns.included)}</th>
              <th scope="col" class="px-3 py-2.5 font-[650]">${escapeHtml(t.mathlib.columns.missing)}</th>
            </tr>
          </thead>
          <tbody>${mathlibRows}</tbody>
        </table>
      </div>
      <p class="mt-3 mb-0 text-sm leading-relaxed text-muted">${escapeHtml(t.mathlib.note)}</p>

      <h3 class="mt-8 mb-1.5 text-base font-bold">${escapeHtml(t.mathlib.tactics.title)}</h3>
      <p class="mt-0 mb-3 text-sm leading-relaxed text-muted">${escapeHtml(t.mathlib.tactics.lead)}</p>
      <div class="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(240px,1fr)]">
        <div class="min-w-0 rounded-2xl border border-line bg-panel p-4">
          <p class="mt-0 mb-2.5 text-xs font-[650] uppercase tracking-[0.08em] text-ok">${escapeHtml(t.mathlib.tactics.availableTitle)}</p>
          <ul class="m-0 list-none p-0">${availableTactics}</ul>
        </div>
        <div class="min-w-0 rounded-2xl border border-line bg-panel p-4">
          <p class="mt-0 mb-2.5 text-xs font-[650] uppercase tracking-[0.08em] text-muted">${escapeHtml(t.mathlib.tactics.unavailableTitle)}</p>
          <span class="flex flex-wrap gap-1.5">${unavailableTactics}</span>
        </div>
      </div>
      <p class="mt-3 mb-0 text-sm leading-relaxed text-muted">${escapeHtml(t.mathlib.tactics.coreNote)}</p>

      <a class="mt-4 inline-flex min-h-7 max-[1024px]:min-h-11 touch:min-h-11 items-center text-sm text-accent no-underline hover:underline" href="${escapeHtml(mathlibDocHref)}" target="_blank" rel="noreferrer">${escapeHtml(t.mathlib.docLabel)}</a>
    </section>

    <section class="mt-[clamp(36px,5vw,56px)] rounded-2xl border border-line bg-panel p-6">
      <h2 class="mt-0 mb-2 text-lg font-bold">${escapeHtml(t.ctaTitle)}</h2>
      <p class="mt-0 mb-4 text-sm text-muted">${escapeHtml(t.ctaBody)}</p>
      <div class="flex flex-wrap gap-2">
        <a class="${buttonClass}" href="/${locale}/playground">${escapeHtml(t.ctaPlayground)}</a>
        <a class="${ghostButtonClass}" href="/${locale}/learn/${FIRST_LESSON_SLUG}">${escapeHtml(t.ctaLesson)}</a>
      </div>
    </section>
  `;
};

export const mountReference = (root: HTMLElement, locale: Locale): void => {
  const t = coreMessagesFor(locale).reference;
  const input = root.querySelector<HTMLInputElement>('[data-role="reference-filter"]');
  const clearButton = root.querySelector<HTMLButtonElement>('[data-role="reference-filter-clear"]');
  const emptyNotice = root.querySelector<HTMLElement>('[data-role="reference-empty"]');
  const sections = [...root.querySelectorAll<HTMLElement>('[data-ref-section]')];

  const applyFilter = () => {
    const query = (input?.value ?? '').trim().toLowerCase();
    if (clearButton) clearButton.hidden = query.length === 0;
    let totalVisible = 0;

    for (const section of sections) {
      const items = [...section.querySelectorAll<HTMLElement>('[data-ref-item]')];
      let sectionVisible = 0;
      for (const item of items) {
        const haystack = item.dataset.refSearch ?? '';
        const matched = !query || haystack.includes(query);
        item.hidden = !matched;
        if (matched) sectionVisible += 1;
      }
      section.hidden = query.length > 0 && sectionVisible === 0;
      totalVisible += sectionVisible;
    }

    if (emptyNotice) {
      emptyNotice.hidden = !(query.length > 0 && totalVisible === 0);
    }
  };

  input?.addEventListener('input', (event) => {
    if (event.isComposing) return;
    applyFilter();
  });
  input?.addEventListener('compositionend', () => {
    applyFilter();
  });
  input?.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229 || event.key === 'Process') return;
    if (event.key === 'Escape' && input.value) {
      input.value = '';
      applyFilter();
    }
  });
  clearButton?.addEventListener('click', () => {
    if (!input) return;
    input.value = '';
    applyFilter();
    input.focus();
  });

  for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-ref-copy]')) {
    let resetTimer: ReturnType<typeof setTimeout> | null = null;
    btn.addEventListener('click', () => {
      const value = btn.dataset.refCopy ?? '';
      if (!value) return;
      void (async () => {
        try {
          await navigator.clipboard?.writeText(value);
          btn.textContent = `✓ ${t.copiedLabel}`;
          btn.classList.add('text-ok', 'border-ok');
          if (resetTimer) clearTimeout(resetTimer);
          resetTimer = setTimeout(() => {
            btn.textContent = t.copyLabel;
            btn.classList.remove('text-ok', 'border-ok');
          }, 1400);
        } catch {
          // 剪贴板不可用时静默忽略，不抛未捕获异常。
        }
      })();
    });
  }
};
