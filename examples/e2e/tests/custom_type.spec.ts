import { expect, test } from "@playwright/test";
import { columnCells, dataRows, expectSort, expectSortPriority, header, headers } from "./support/table";

const TITLE = 1;
const AUTHOR = 2;
const PUBLISH_DATE = 3;
const DESCRIPTION = 4;

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("renders all books from the custom row type", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Title", "Author", "Publish Date", "Description"]);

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
  await expect(columnCells(page, DESCRIPTION)).toHaveText([
    "A story of wealth, love, and the American Dream in the 1920s.",
    "-",
    "-",
    "-",
  ]);
});

test("sorts rows of the custom row type", async ({ page }) => {
  const title = header(page, "Title");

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

  await title.click();
  await expectSort(title, "none");
  await expect(dataRows(page)).toHaveCount(4);
});

test("sorts by optional values and by multiple columns", async ({ page }) => {
  const description = header(page, "Description");
  const publishDate = header(page, "Publish Date");

  await publishDate.click();
  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1922-02-02", "1925-04-10", "1939-04-14", "1949-06-08"]);

  // `None` sorts before `Some`, and the books without a description keep their date order.
  await description.click();
  await expectSort(description, "ascending");
  await expectSortPriority(description, 1);
  await expectSort(publishDate, "ascending", { primary: false });
  await expectSortPriority(publishDate, 2);
  await expect(columnCells(page, TITLE)).toHaveText([
    "Ulysses",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
    "The Great Gatsby",
  ]);
});
