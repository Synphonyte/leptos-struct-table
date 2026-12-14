import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  columnCells,
  dataRows,
  expectSort,
  expectSortIconRendered,
  expectSortPriority,
  header,
  headers,
} from "./support/table";

const TITLES = ["The Great Gatsby", "The Grapes of Wrath", "Nineteen Eighty-Four", "Ulysses"];
const AUTHORS = ["F. Scott Fitzgerald", "John Steinbeck", "George Orwell", "James Joyce"];
const GATSBY_DESCRIPTION = "A story of wealth, love, and the American Dream in the 1920s.";

function columnCheckbox(page: Page, label: string): Locator {
  return page.getByRole("checkbox", { name: label, exact: true });
}

// `dragging_over` only records the hovered column and side when the event target is the
// `<th>` itself. The inner span is `display: flex` and fills the content box, so the drop
// point has to be inside the th's horizontal padding (`px-5` = 20px).
async function dropOnSide(source: Locator, target: Locator, side: "left" | "right"): Promise<void> {
  const box = await target.boundingBox();
  if (!box) {
    throw new Error("drop target has no bounding box");
  }

  const x = side === "left" ? 5 : box.width - 5;
  await source.dragTo(target, { targetPosition: { x, y: box.height / 2 } });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("shows all columns with all checkboxes checked", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Title", "Author", "Publish Date", "Description"]);

  for (const label of ["Title", "Author", "PublishDate", "Description"]) {
    await expect(columnCheckbox(page, label)).toBeChecked();
  }

  await expect(columnCells(page, 1)).toHaveText(TITLES);
  await expect(columnCells(page, 2)).toHaveText(AUTHORS);
  await expect(columnCells(page, 4)).toHaveText([GATSBY_DESCRIPTION, "-", "-", "-"]);
});

test("hides a column and shows it again at its original position", async ({ page }) => {
  const author = columnCheckbox(page, "Author");

  await author.uncheck();
  await expect(headers(page)).toHaveText(["Title", "Publish Date", "Description"]);
  await expect(dataRows(page).first().locator("td")).toHaveText(["The Great Gatsby", "1925-04-10", GATSBY_DESCRIPTION]);

  await author.check();
  await expect(headers(page)).toHaveText(["Title", "Author", "Publish Date", "Description"]);
  await expect(columnCells(page, 2)).toHaveText(AUTHORS);
});

test("restores several hidden columns in their original order", async ({ page }) => {
  await columnCheckbox(page, "Title").uncheck();
  await columnCheckbox(page, "PublishDate").uncheck();
  await expect(headers(page)).toHaveText(["Author", "Description"]);

  await columnCheckbox(page, "PublishDate").check();
  await expect(headers(page)).toHaveText(["Author", "Publish Date", "Description"]);

  await columnCheckbox(page, "Title").check();
  await expect(headers(page)).toHaveText(["Title", "Author", "Publish Date", "Description"]);
  await expect(columnCells(page, 1)).toHaveText(TITLES);
});

test("moves a column before the column it is dropped on the left half of", async ({ page }) => {
  await dropOnSide(header(page, "Description"), header(page, "Title"), "left");

  await expect(headers(page)).toHaveText(["Description", "Title", "Author", "Publish Date"]);
  await expect(dataRows(page).first().locator("td")).toHaveText([
    GATSBY_DESCRIPTION,
    "The Great Gatsby",
    "F. Scott Fitzgerald",
    "1925-04-10",
  ]);
});

test("moves a column after the column it is dropped on the right half of", async ({ page }) => {
  await dropOnSide(header(page, "Title"), header(page, "Author"), "right");

  await expect(headers(page)).toHaveText(["Author", "Title", "Publish Date", "Description"]);
  await expect(columnCells(page, 1)).toHaveText(AUTHORS);
  await expect(columnCells(page, 2)).toHaveText(TITLES);
});

test("sorts by a column and shows the sort icon", async ({ page }) => {
  const title = header(page, "Title");
  await expectSortIconRendered(title, "none");

  await title.click();
  await expectSort(title, "ascending");
  await expectSortIconRendered(title, "ascending");
  await expect(columnCells(page, 1)).toHaveText([
    "Nineteen Eighty-Four",
    "The Grapes of Wrath",
    "The Great Gatsby",
    "Ulysses",
  ]);

  await title.click();
  await expectSort(title, "descending");
  await expectSortIconRendered(title, "descending");
  await expect(columnCells(page, 1)).toHaveText([
    "Ulysses",
    "The Great Gatsby",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
  ]);
});

test("sorts by multiple columns", async ({ page }) => {
  const publishDate = header(page, "Publish Date");
  const author = header(page, "Author");

  await publishDate.click();
  await author.click();

  await expectSort(author, "ascending");
  await expectSortPriority(author, 1);
  await expectSort(publishDate, "ascending", { primary: false });
  await expectSortPriority(publishDate, 2);
  await expect(columnCells(page, 2)).toHaveText([
    "F. Scott Fitzgerald",
    "George Orwell",
    "James Joyce",
    "John Steinbeck",
  ]);
});
