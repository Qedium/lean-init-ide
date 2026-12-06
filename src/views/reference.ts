import { buttonClass, ghostButtonClass } from '../components/ui';
import { REPO_URL } from '../feedback';
import { coreMessagesFor, type Locale } from '../i18n/core';
import { FIRST_LESSON_SLUG } from '../router';
import { escapeHtml } from './html';

const chip = (value: string): string =>
  `<code class="inline-block rounded bg-panel-soft px-2 py-0.5 font-mono text-[13px] leading-relaxed text-fg">${escapeHtml(value)}</code>`;

const chipList = (values: readonly string[]): string =>
  `<span class="flex flex-wrap gap-1.5">${values.map(chip).join('')}</span>`;

const mutedChip = (value: string): string =>
  `<code class="inline-block rounded bg-panel-soft px-2 py-0.5 font-mono text-[13px] leading-relaxed text-muted">${escapeHtml(value)}</code>`;

export const renderReference = (locale: Locale): string => {
  const t = coreMessagesFor(locale).reference;

  const tactics = t.tactics
    .map(
      (tactic) => `
      <article class="rounded-2xl border border-line bg-panel p-5">
        <code class="font-mono text-[15px] font-[650] text-accent">${escapeHtml(tactic.name)}</code>
        <p class="mb-0 mt-2 text-[15px] leading-relaxed text-muted">${escapeHtml(tactic.body)}</p>
        <pre class="mt-3 overflow-auto whitespace-pre-wrap rounded-lg bg-panel-soft px-3.5 py-2.5 font-mono text-[14px] leading-relaxed text-fg">${escapeHtml(tactic.example)}</pre>
      </article>`,
    )
    .join('');

  const symbols = t.symbols
    .map(
      (item) => `
      <div class="flex items-center gap-3 rounded-xl border border-line bg-panel px-3.5 py-2.5">
        <span class="w-10 shrink-0 text-center font-mono text-xl text-fg">${escapeHtml(item.symbol)}</span>
        <div class="min-w-0 flex-1">
          <code class="block font-mono text-[13.5px] text-accent">${escapeHtml(item.abbreviation)}</code>
          <p class="mb-0 mt-0.5 break-words text-[13.5px] leading-snug text-muted">${escapeHtml(item.meaning)}</p>
        </div>
      </div>`,
    )
    .join('');

  const errors = t.errors
    .map(
      (item) => `
      <article class="rounded-2xl border border-line bg-panel p-5">
        <code class="font-mono text-[14.5px] font-[650] text-err">${escapeHtml(item.error)}</code>
        <p class="mb-0 mt-2 text-[15px] leading-relaxed text-muted">${escapeHtml(item.cause)}</p>
        <p class="mb-0 mt-2 text-[15px] leading-relaxed text-fg">${escapeHtml(item.fix)}</p>
      </article>`,
    )
    .join('');

  const mathlibRows = t.mathlib.rows
    .map(
      (row) => `
        <tr class="border-t border-line align-top">
          <th scope="row" class="w-[22%] px-3 py-3 text-left text-[13px] font-[650] text-fg">${escapeHtml(row.scope)}</th>
          <td class="px-3 py-3">${chipList(row.included)}</td>
          <td class="px-3 py-3">${chipList(row.missing)}</td>
        </tr>`,
    )
    .join('');

  const availableTactics = t.mathlib.tactics.available
    .map(
      (item) => `
        <li class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-line/70 py-1.5 first:border-t-0 first:pt-0 last:pb-0">
          <code class="font-mono text-[12px] text-fg">${escapeHtml(item.name)}</code>
          <span class="font-mono text-[11px] text-muted">${escapeHtml(item.module)}</span>
        </li>`,
    )
    .join('');

  const unavailableTactics = t.mathlib.tactics.unavailable.map(mutedChip).join('');

  const mathlibDocHref = `${REPO_URL}/blob/main/docs/MATHLIB-SUBSET${locale === 'en' ? '.en' : ''}.md`;

  return `
    <section class="max-w-[960px]">
      <p class="mt-0 mb-2 text-[13.5px] uppercase tracking-[0.12em] text-accent">${escapeHtml(t.eyebrow)}</p>
      <h1 class="mt-0 mb-4 text-[clamp(28px,3.8vw,42px)] tracking-[-0.015em]">${escapeHtml(t.title)}</h1>
      <p class="mt-0 mb-0 text-[17px] leading-relaxed text-muted">${escapeHtml(t.lead)}</p>
    </section>

    <section class="mt-[clamp(36px,5vw,56px)]">
      <h2 class="mt-0 mb-1.5 text-lg font-bold">${escapeHtml(t.tacticsTitle)}</h2>
      <p class="mt-0 mb-4 text-sm text-muted">${escapeHtml(t.tacticsLead)}</p>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-3.5">${tactics}</div>
    </section>

    <section class="mt-[clamp(36px,5vw,56px)]">
      <h2 class="mt-0 mb-1.5 text-lg font-bold">${escapeHtml(t.symbolsTitle)}</h2>
      <p class="mt-0 mb-4 text-sm text-muted">${escapeHtml(t.symbolsLead)}</p>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2">${symbols}</div>
    </section>

    <section class="mt-[clamp(36px,5vw,56px)]">
      <h2 class="mt-0 mb-1.5 text-lg font-bold">${escapeHtml(t.errorsTitle)}</h2>
      <p class="mt-0 mb-4 text-sm text-muted">${escapeHtml(t.errorsLead)}</p>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-3.5">${errors}</div>
    </section>

    <section class="mt-[clamp(36px,5vw,56px)]">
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
      <div class="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-3">
        <div class="rounded-2xl border border-line bg-panel p-4">
          <p class="mt-0 mb-2 text-xs font-[650] uppercase tracking-[0.08em] text-ok">${escapeHtml(t.mathlib.tactics.availableTitle)}</p>
          <ul class="m-0 list-none p-0">${availableTactics}</ul>
        </div>
        <div class="rounded-2xl border border-line bg-panel p-4">
          <p class="mt-0 mb-2 text-xs font-[650] uppercase tracking-[0.08em] text-muted">${escapeHtml(t.mathlib.tactics.unavailableTitle)}</p>
          <span class="flex flex-wrap gap-1">${unavailableTactics}</span>
        </div>
      </div>
      <p class="mt-3 mb-0 text-sm leading-relaxed text-muted">${escapeHtml(t.mathlib.tactics.coreNote)}</p>

      <a class="mt-4 inline-flex min-h-7 items-center text-sm text-accent no-underline hover:underline" href="${escapeHtml(mathlibDocHref)}" target="_blank" rel="noreferrer">${escapeHtml(t.mathlib.docLabel)}</a>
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
