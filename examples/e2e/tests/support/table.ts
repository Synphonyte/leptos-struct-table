import { expect, type Locator, type Page } from "@playwright/test";

type Scope = Page | Locator;

// Loaded rows carry `data-row-index`. Loading rows and the two spacer rows that are always
// in the tbody don't, so counting `tbody tr` would be off.
export function dataRows(scope: Scope): Locator {
  return scope.locator("tbody > tr[data-row-index]");
}

export function loadingRows(scope: Scope): Locator {
  return scope.locator("tbody > tr:not([data-row-index]):has(> td > div:empty)");
}

// `column` is 1-based like `:nth-child`.
export function columnCells(scope: Scope, column: number): Locator {
  return dataRows(scope).locator(`:scope > td:nth-child(${column})`);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Matches on the DOM text, so neither the Tailwind `uppercase` class nor the sort icon
// pseudo-elements get in the way.
export function header(scope: Scope, title: string): Locator {
  return scope.locator("thead th").filter({ hasText: new RegExp(`^\\s*${escapeRegExp(title)}\\s*$`, "i") });
}

export function headers(scope: Scope): Locator {
  return scope.locator("thead th");
}

export type SortDirection = "ascending" | "descending" | "none";

const SORT_ICONS: Record<SortDirection, string> = { ascending: "▲", descending: "▼", none: "" };

// The default header cell renderer only sets `aria-sort` on the primary sort column,
// so pass `primary: false` for the other sorted columns.
export async function expectSort(th: Locator, direction: SortDirection, { primary = true } = {}): Promise<void> {
  await expect(th).toHaveAttribute("style", new RegExp(`--sort-icon: '${SORT_ICONS[direction]}';`));

  if (primary && direction !== "none") {
    await expect(th).toHaveAttribute("aria-sort", direction);
  } else {
    await expect(th).not.toHaveAttribute("aria-sort");
  }
}

// `priority` is 1-based. The table only sets it when two or more columns are sorted.
export async function expectSortPriority(th: Locator, priority: number | null): Promise<void> {
  await expect(th).toHaveAttribute("style", new RegExp(`--sort-priority: '${priority ?? ""}';`));
}

// Checks the computed sort icon of the Tailwind presets. Fails when the class wasn't
// generated, e.g. because of Tailwind 3 syntax under Tailwind 4.
export async function expectSortIconRendered(th: Locator, direction: SortDirection): Promise<void> {
  const inner = th.locator(":scope > span");

  await expect
    .poll(() => inner.evaluate((el) => getComputedStyle(el, "::after").content))
    .toBe(`"${SORT_ICONS[direction]}"`);
}
