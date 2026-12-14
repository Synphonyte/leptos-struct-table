import { expect, test, type Page } from "@playwright/test";
import { columnCells, dataRows, expectSort, expectSortIconRendered, header, headers } from "./support/table";

// The content of db.sqlite3 isn't known here, so these tests only check relations between
// the rendered values, never concrete ones.

const FIRST_NAME = 2;

type NameColumns = { firstName: string; lastName: string; company: string };

async function readNameColumns(page: Page): Promise<NameColumns[]> {
  return dataRows(page).evaluateAll((rows) =>
    rows.map((row) => {
      const cells = row.querySelectorAll(":scope > td");
      return {
        firstName: cells[1]?.textContent ?? "",
        lastName: cells[2]?.textContent ?? "",
        company: cells[3]?.textContent ?? "",
      };
    }),
  );
}

function matchesSearch(row: NameColumns, term: string): boolean {
  const needle = term.toLowerCase();
  return [row.firstName, row.lastName, row.company].some((value) => value.toLowerCase().includes(needle));
}

// ASCII letters only, because SQLite's LIKE is only case-insensitive for ASCII and treats
// `%` and `_` as wildcards. The term must not match every loaded row, otherwise the test
// couldn't tell whether the search was applied.
function pickSearchTerm(rows: NameColumns[]): string | undefined {
  for (const row of rows) {
    for (const [word] of row.company.matchAll(/[A-Za-z]{3,}/g)) {
      if (rows.some((other) => !matchesSearch(other, word))) {
        return word;
      }
    }
  }
  return undefined;
}

// JS compares strings by UTF-16 code units, which orders like SQLite's default BINARY
// collation for characters in the Basic Multilingual Plane.
function isOrdered(values: string[], direction: "asc" | "desc"): boolean {
  return values.every((value, i) => {
    if (i === 0) {
      return true;
    }
    const previous = values[i - 1];
    return direction === "asc" ? previous <= value : previous >= value;
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  // The table loads rows in client-side effects, so rows only show up once hydration is done.
  // Hydration attaches the event handlers before any effect runs.
  await expect(dataRows(page).first()).toBeVisible();
});

test("loads customers from the database", async ({ page }) => {
  await expect(headers(page)).toHaveText([
    "Customer Id",
    "First Name",
    "Last Name",
    "Company",
    "City",
    "Country",
    "Phone",
    "Email",
    "Website",
  ]);
  await expect(dataRows(page).first().locator("td")).toHaveCount(9);
});

test("sorts on the server", async ({ page }) => {
  const firstName = header(page, "First Name");
  await expectSort(firstName, "none");

  await firstName.click();
  await expectSort(firstName, "ascending");
  await expect
    .poll(async () => {
      const values = await columnCells(page, FIRST_NAME).allTextContents();
      return values.length > 1 && isOrdered(values, "asc");
    })
    .toBe(true);

  await firstName.click();
  await expectSort(firstName, "descending");
  await expect
    .poll(async () => {
      const values = await columnCells(page, FIRST_NAME).allTextContents();
      return values.length > 1 && isOrdered(values, "desc");
    })
    .toBe(true);
});

test("shows the sort icon", async ({ page }) => {
  const firstName = header(page, "First Name");

  await firstName.click();

  await expectSortIconRendered(firstName, "ascending");
});

test("filters by name or company", async ({ page }) => {
  const rowsBefore = await readNameColumns(page);
  const term = pickSearchTerm(rowsBefore);
  expect(term, "no loaded company contains a word that would narrow down the rows").toBeDefined();

  const sourceCompany = rowsBefore.find((row) => row.company.includes(term!))!.company;

  const search = page.getByPlaceholder("Search by name or company");
  await search.fill(term!);
  // The input only reacts to `change`.
  await search.press("Enter");

  await expect
    .poll(async () => {
      const rows = await readNameColumns(page);
      return (
        rows.length > 0 &&
        rows.every((row) => matchesSearch(row, term!)) &&
        rows.some((row) => row.company === sourceCompany)
      );
    })
    .toBe(true);
});
