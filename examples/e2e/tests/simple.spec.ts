import { expect, test } from "@playwright/test";
import { columnCells, dataRows, expectSort, expectSortPriority, header, headers } from "./support/table";

const TITLE = 2;
const AUTHOR = 3;
const PUBLISH_DATE = 4;
const READ_DATE = 5;
const DESCRIPTION = 6;

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("renders all books with formatted values", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Id", "Title", "Author", "Publish Date", "Read Date", "Description"]);

  await expect(columnCells(page, TITLE)).toHaveText([
    "The Great Gatsby",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
    "Ulysses",
  ]);
  await expect(columnCells(page, AUTHOR)).toHaveText([
    "F. Scott Fitzgerald",
    "John Steinbeck",
    "George Orwell",
    "James Joyce",
  ]);
  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1925-04-10", "1939-04-14", "1949-06-08", "1922-02-02"]);
  await expect(columnCells(page, READ_DATE)).toHaveText(["2024-01-02", "", "", ""]);
  await expect(columnCells(page, DESCRIPTION)).toHaveText([
    "A story of wealth, love, and the American Dream in the 1920s.",
    "-",
    "-",
    "-",
  ]);
});

test("cycles a column through ascending, descending and unsorted", async ({ page }) => {
  const title = header(page, "Title");
  await expectSort(title, "none");

  await title.click();
  await expectSort(title, "ascending");
  await expect(columnCells(page, TITLE)).toHaveText([
    "Nineteen Eighty-Four",
    "The Grapes of Wrath",
    "The Great Gatsby",
    "Ulysses",
  ]);

  await title.click();
  await expectSort(title, "descending");
  await expect(columnCells(page, TITLE)).toHaveText([
    "Ulysses",
    "The Great Gatsby",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
  ]);

  // The vec data provider sorts in place, so removing the sort keeps the last order.
  await title.click();
  await expectSort(title, "none");
  await expect(dataRows(page)).toHaveCount(4);
});

test("sorts by date", async ({ page }) => {
  await header(page, "Publish Date").click();

  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1922-02-02", "1925-04-10", "1939-04-14", "1949-06-08"]);
  await expect(columnCells(page, TITLE)).toHaveText([
    "Ulysses",
    "The Great Gatsby",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
  ]);
});

test("sorts by multiple columns with the last clicked one first", async ({ page }) => {
  const publishDate = header(page, "Publish Date");
  const author = header(page, "Author");

  await publishDate.click();
  await expectSortPriority(publishDate, null);

  await author.click();
  await expectSort(author, "ascending");
  await expectSortPriority(author, 1);
  await expectSort(publishDate, "ascending", { primary: false });
  await expectSortPriority(publishDate, 2);

  await expect(columnCells(page, AUTHOR)).toHaveText([
    "F. Scott Fitzgerald",
    "George Orwell",
    "James Joyce",
    "John Steinbeck",
  ]);
});
