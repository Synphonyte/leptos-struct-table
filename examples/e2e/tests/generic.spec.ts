import { expect, test } from "@playwright/test";
import { columnCells, dataRows, expectSort, header, headers } from "./support/table";

const TITLE = 2;
const AUTHOR = 3;
const PUBLISH_DATE = 4;
const DESCRIPTION = 5;
const CUSTOM_DATA = 6;

const TITLES_IN_ORIGINAL_ORDER = ["The Great Gatsby", "The Grapes of Wrath", "Nineteen Eighty-Four", "Ulysses"];

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("renders the rows of the generic struct", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Id", "Title", "Author", "Publish Date", "Description", "Custom Data"]);

  await expect(columnCells(page, TITLE)).toHaveText(TITLES_IN_ORIGINAL_ORDER);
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

test("renders the generic field with the custom renderer", async ({ page }) => {
  await expect(columnCells(page, CUSTOM_DATA)).toHaveText([
    "custom data is a string here",
    "custom data is a string here",
    "custom data is a string here",
    "still a string",
  ]);
});

test("is not sortable", async ({ page }) => {
  const title = header(page, "Title");

  await title.click();

  await expectSort(title, "none");
  await expect(columnCells(page, TITLE)).toHaveText(TITLES_IN_ORIGINAL_ORDER);
});
