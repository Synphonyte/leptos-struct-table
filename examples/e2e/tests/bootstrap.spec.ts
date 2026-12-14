import { expect, test } from "@playwright/test";
import {
  columnCells,
  dataRows,
  expectSort,
  expectSortIconRendered,
  header,
  headers,
} from "./support/table";

const ID = 1;
const TITLE = 2;
const AUTHOR = 3;
const PUBLISH_DATE = 4;

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("renders all books", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Id", "Title", "Author", "Publish Date"]);

  await expect(columnCells(page, ID)).toHaveText(["1", "2", "3", "4"]);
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
});

test("puts the bootstrap sort classes on the sorted header", async ({ page }) => {
  const title = header(page, "Title");
  await expect(title).not.toHaveClass(/\bsort-(asc|desc)\b/);

  await title.click();
  await expectSort(title, "ascending");
  await expect(title).toHaveClass(/\bsort-asc\b/);
  await expect(columnCells(page, ID)).toHaveText(["3", "2", "1", "4"]);

  await title.click();
  await expectSort(title, "descending");
  await expect(title).toHaveClass(/\bsort-desc\b/);
  await expect(title).not.toHaveClass(/\bsort-asc\b/);
  await expect(columnCells(page, ID)).toHaveText(["4", "1", "2", "3"]);

  await title.click();
  await expectSort(title, "none");
  await expect(title).not.toHaveClass(/\bsort-(asc|desc)\b/);
});

test("sorts by date", async ({ page }) => {
  await header(page, "Publish Date").click();

  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1922-02-02", "1925-04-10", "1939-04-14", "1949-06-08"]);
  await expect(columnCells(page, ID)).toHaveText(["4", "1", "2", "3"]);
});

// style.css draws the icon from `--sort-icon` for `table.table th.sort-asc`.
test("shows the sort icon", async ({ page }) => {
  const author = header(page, "Author");

  await author.click();
  await expectSortIconRendered(author, "ascending");

  await author.click();
  await expectSortIconRendered(author, "descending");
});
