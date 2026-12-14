import { expect, test, type Locator, type Page } from "@playwright/test";
import { dataRows, expectSort, header, headers } from "./support/table";

const TITLE = 1;
const AUTHOR = 2;
const PUBLISH_DATE = 3;
const DESCRIPTION = 4;

// `ColorCellRenderer` renders the author as a bare `<span>` without a `<td>`, so the cells
// are selected by position among all children of the row instead of with `td:nth-child`.
function cells(page: Page, column: number): Locator {
  return dataRows(page).locator(`:scope > :nth-child(${column})`);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("renders all books", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Title", "Author", "Publish Date", "Description"]);

  await expect(cells(page, TITLE)).toHaveText([
    "The Great Gatsby",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
    "Ulysses",
  ]);
  await expect(cells(page, AUTHOR)).toHaveText([
    "F. Scott Fitzgerald",
    "John Steinbeck",
    "George Orwell",
    "James Joyce",
  ]);
  await expect(cells(page, PUBLISH_DATE)).toHaveText(["1925-04-10", "1939-04-14", "1949-06-08", "1922-02-02"]);
  await expect(cells(page, DESCRIPTION)).toHaveText([
    "A story of wealth, love, and the American Dream in the 1920s.",
    "-",
    "-",
    "-",
  ]);
});

test("renders the author with the custom cell renderer", async ({ page }) => {
  const authors = cells(page, AUTHOR);

  for (const author of await authors.all()) {
    await expect(author).toHaveAttribute("style", "color: red;");
    await expect(author).toHaveCSS("color", "rgb(255, 0, 0)");
  }
});

test("sorts by a column of the generated enum", async ({ page }) => {
  const author = header(page, "Author");

  await author.click();
  await expectSort(author, "ascending");
  await expect(cells(page, AUTHOR)).toHaveText([
    "F. Scott Fitzgerald",
    "George Orwell",
    "James Joyce",
    "John Steinbeck",
  ]);
  await expect(cells(page, TITLE)).toHaveText([
    "The Great Gatsby",
    "Nineteen Eighty-Four",
    "Ulysses",
    "The Grapes of Wrath",
  ]);

  await author.click();
  await expectSort(author, "descending");
  await expect(cells(page, AUTHOR)).toHaveText([
    "John Steinbeck",
    "James Joyce",
    "George Orwell",
    "F. Scott Fitzgerald",
  ]);
});

test("sorts by date", async ({ page }) => {
  const publishDate = header(page, "Publish Date");

  await publishDate.click();
  await expectSort(publishDate, "ascending");
  await expect(cells(page, PUBLISH_DATE)).toHaveText(["1922-02-02", "1925-04-10", "1939-04-14", "1949-06-08"]);
  await expect(cells(page, TITLE)).toHaveText([
    "Ulysses",
    "The Great Gatsby",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
  ]);
});
