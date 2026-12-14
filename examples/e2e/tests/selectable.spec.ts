import { expect, test, type Page } from "@playwright/test";
import { columnCells, dataRows, expectSort, expectSortIconRendered, header, headers } from "./support/table";

const TITLE = 2;
const PUBLISH_DATE = 4;
const SELECTED = /\bbg-sky-300\b/;

function details(page: Page) {
  return page.locator("pre");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("renders the books with the publish date highlighted", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Id", "Title", "Author", "Publish Date"]);
  await expect(columnCells(page, TITLE)).toHaveText([
    "The Great Gatsby",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
    "Ulysses",
  ]);

  await expect(header(page, "Publish Date")).toHaveClass(/\btext-red-700\b/);
  for (const cell of await columnCells(page, PUBLISH_DATE).all()) {
    await expect(cell).toHaveClass(/\btext-red-600\b/);
  }

  await expect(details(page)).toHaveCount(0);
});

test("selects a row on click and shows its details", async ({ page }) => {
  await dataRows(page).nth(1).click();

  await expect(dataRows(page).nth(1)).toHaveClass(SELECTED);
  for (const index of [0, 2, 3]) {
    await expect(dataRows(page).nth(index)).not.toHaveClass(SELECTED);
  }

  await expect(details(page)).toHaveText(
    /Id:\s+2\s+Title:\s+The Grapes of Wrath\s+Author:\s+John Steinbeck\s+Publish Date:\s+1939-04-14/,
  );
});

test("allows only one selected row", async ({ page }) => {
  await dataRows(page).nth(0).click();
  await dataRows(page).nth(3).click();

  await expect(dataRows(page).nth(3)).toHaveClass(SELECTED);
  await expect(dataRows(page).nth(0)).not.toHaveClass(SELECTED);
  await expect(details(page)).toContainText(/Title:\s+Ulysses/);
});

test("deselects the row when it is clicked again", async ({ page }) => {
  const row = dataRows(page).nth(2);

  await row.click();
  await expect(row).toHaveClass(SELECTED);

  await row.click();
  await expect(row).not.toHaveClass(SELECTED);
});

test("clears the selection when sorting", async ({ page }) => {
  await dataRows(page).nth(0).click();
  await expect(dataRows(page).nth(0)).toHaveClass(SELECTED);

  const title = header(page, "Title");
  await title.click();

  await expectSort(title, "ascending");
  await expect(columnCells(page, TITLE)).toHaveText([
    "Nineteen Eighty-Four",
    "The Grapes of Wrath",
    "The Great Gatsby",
    "Ulysses",
  ]);
  await expect(page.locator("tbody > tr.bg-sky-300")).toHaveCount(0);
});

test("sorts by only one column at a time", async ({ page }) => {
  const title = header(page, "Title");
  const publishDate = header(page, "Publish Date");

  await title.click();
  await expectSort(title, "ascending");
  await expectSortIconRendered(title, "ascending");

  await publishDate.click();
  await expectSort(publishDate, "ascending");
  await expectSortIconRendered(publishDate, "ascending");
  await expectSort(title, "none");
  await expectSortIconRendered(title, "none");

  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1922-02-02", "1925-04-10", "1939-04-14", "1949-06-08"]);
});
