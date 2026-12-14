import { expect, test, type Locator } from "@playwright/test";
import {
  columnCells,
  dataRows,
  expectSort,
  expectSortIconRendered,
  expectSortPriority,
  header,
  headers,
} from "./support/table";

const ID = 1;
const AUTHOR = 3;
const PUBLISH_DATE = 4;

// The preset shows the sort priority through `before:content-(--sort-priority)`.
async function expectPriorityRendered(th: Locator, priority: number | null): Promise<void> {
  const inner = th.locator(":scope > span");

  await expect
    .poll(() => inner.evaluate((el) => getComputedStyle(el, "::before").content))
    .toBe(`"${priority ?? ""}"`);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("renders the books with the classes of the preset", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Id", "Title", "Author", "Publish Date"]);
  await expect(columnCells(page, ID)).toHaveText(["1", "2", "3", "4"]);
  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1925-04-10", "1939-04-14", "1949-06-08", "1922-02-02"]);

  await expect(dataRows(page).nth(0)).toHaveClass(/\bbg-white\b/);
  await expect(dataRows(page).nth(1)).toHaveClass(/\bbg-gray-50\b/);

  await expect(header(page, "Publish Date")).toHaveClass(/\btext-red-700\b/);
  await expect(columnCells(page, PUBLISH_DATE).first()).toHaveClass(/\btext-red-600\b/);
});

test("shows the sort direction as an icon", async ({ page }) => {
  const publishDate = header(page, "Publish Date");
  await expectSort(publishDate, "none");
  await expectSortIconRendered(publishDate, "none");

  await publishDate.click();
  await expectSort(publishDate, "ascending");
  await expectSortIconRendered(publishDate, "ascending");
  await expect(publishDate).toHaveClass(/\btext-black\b/);
  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1922-02-02", "1925-04-10", "1939-04-14", "1949-06-08"]);

  await publishDate.click();
  await expectSort(publishDate, "descending");
  await expectSortIconRendered(publishDate, "descending");
  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1949-06-08", "1939-04-14", "1925-04-10", "1922-02-02"]);

  await publishDate.click();
  await expectSort(publishDate, "none");
  await expectSortIconRendered(publishDate, "none");
  await expect(publishDate).not.toHaveClass(/\btext-black\b/);
});

test("shows the sort priority when sorting by multiple columns", async ({ page }) => {
  const id = header(page, "Id");
  const author = header(page, "Author");

  await id.click();
  await expectPriorityRendered(id, null);

  await author.click();
  await expectSort(author, "ascending");
  await expectSortPriority(author, 1);
  await expectPriorityRendered(author, 1);
  await expectSort(id, "ascending", { primary: false });
  await expectSortPriority(id, 2);
  await expectPriorityRendered(id, 2);

  await expect(columnCells(page, AUTHOR)).toHaveText([
    "F. Scott Fitzgerald",
    "George Orwell",
    "James Joyce",
    "John Steinbeck",
  ]);
});
