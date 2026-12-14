import { expect, test } from "@playwright/test";
import { columnCells, dataRows, expectSort, header, headers } from "./support/table";

const ID = 1;
const TITLE = 2;
const PUBLISH_DATE = 3;
const AUTHOR_NAME = 4;

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("renders the values of the getters", async ({ page }) => {
  // `author` is skipped; `author_name` is computed by `Book::author_name()`.
  await expect(headers(page)).toHaveText(["Id", "Title", "Publish Date", "Author Name"]);

  await expect(columnCells(page, ID)).toHaveText(["1", "2", "3", "4"]);
  await expect(columnCells(page, TITLE)).toHaveText([
    "The Great Gatsby",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
    "Ulysses",
  ]);
  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1925-04-10", "1939-04-14", "1949-06-08", "1922-02-02"]);
  await expect(columnCells(page, AUTHOR_NAME)).toHaveText([
    "F. Scott Fitzgerald",
    "John Steinbeck",
    "George Orwell",
    "James Joyce",
  ]);
});

test("sorts by a FieldGetter column", async ({ page }) => {
  const authorName = header(page, "Author Name");

  await authorName.click();
  await expectSort(authorName, "ascending");
  await expect(columnCells(page, AUTHOR_NAME)).toHaveText([
    "F. Scott Fitzgerald",
    "George Orwell",
    "James Joyce",
    "John Steinbeck",
  ]);
  await expect(columnCells(page, ID)).toHaveText(["1", "3", "4", "2"]);

  await authorName.click();
  await expectSort(authorName, "descending");
  await expect(columnCells(page, ID)).toHaveText(["2", "4", "3", "1"]);
});

test("sorts by a column with a getter method", async ({ page }) => {
  const publishDate = header(page, "Publish Date");

  await publishDate.click();
  await expectSort(publishDate, "ascending");
  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1922-02-02", "1925-04-10", "1939-04-14", "1949-06-08"]);
  await expect(columnCells(page, ID)).toHaveText(["4", "1", "2", "3"]);
});
