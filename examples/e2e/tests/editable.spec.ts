import { expect, test, type Page } from "@playwright/test";
import { columnCells, dataRows, headers } from "./support/table";

const ID = 1;
const TITLE = 2;
const AUTHOR = 3;
const PUBLISH_DATE = 4;

function debugDump(page: Page) {
  return page.locator("pre");
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("renders title and author as inputs", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Id", "Title", "Author", "Publish Date"]);
  await expect(columnCells(page, ID)).toHaveText(["1", "2", "3", "4"]);
  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1925-04-10", "1939-04-14", "1949-06-08", "1922-02-02"]);

  const titles = columnCells(page, TITLE).locator("input");
  await expect(titles).toHaveCount(4);
  await expect(titles.nth(2)).toHaveValue("Nineteen Eighty-Four");

  const authors = columnCells(page, AUTHOR).locator("input");
  await expect(authors).toHaveCount(4);
  await expect(authors.nth(3)).toHaveValue("James Joyce");

  await expect(debugDump(page)).toContainText('title: "The Great Gatsby",');
});

test("commits an edited title on Enter", async ({ page }) => {
  const titleInput = columnCells(page, TITLE).first().locator("input");

  await titleInput.fill("The Great Gatsby (Revised)");
  await titleInput.press("Enter");

  await expect(debugDump(page)).toContainText('title: "The Great Gatsby (Revised)",');
  await expect(debugDump(page)).toContainText('title: "The Grapes of Wrath",');
});

test("commits an edited author on blur", async ({ page }) => {
  const authorInput = columnCells(page, AUTHOR).nth(3).locator("input");

  await authorInput.fill("J. Joyce");
  await expect(debugDump(page)).toContainText('author: "James Joyce",');

  await authorInput.blur();

  await expect(debugDump(page)).toContainText('author: "J. Joyce",');
  await expect(debugDump(page)).not.toContainText('author: "James Joyce",');
});
