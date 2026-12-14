import { expect, test, type Page } from "@playwright/test";
import { columnCells, dataRows, headers } from "./support/table";

const ID = 1;
const TITLE = 2;
const AUTHOR = 3;
const PUBLISH_DATE = 4;

function debugDump(page: Page) {
  return page.locator("pre");
}

function menuButton(page: Page, name: "Add row after" | "Delete row") {
  return page.getByRole("button", { name, exact: true });
}

// Right-click the id cell rather than the row center, which can land on one of the inputs.
async function openMenuOnRow(page: Page, rowIndex: number): Promise<void> {
  await dataRows(page).nth(rowIndex).locator("td").first().click({ button: "right" });
  await expect(menuButton(page, "Add row after")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("renders the books with editable title and author", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Id", "Title", "Author", "Publish Date"]);
  await expect(columnCells(page, ID)).toHaveText(["1", "2", "3", "4"]);
  await expect(columnCells(page, TITLE).locator("input").first()).toHaveValue("The Great Gatsby");
  await expect(columnCells(page, AUTHOR).locator("input").first()).toHaveValue("F. Scott Fitzgerald");
  await expect(columnCells(page, PUBLISH_DATE)).toHaveText(["1925-04-10", "1939-04-14", "1949-06-08", "1922-02-02"]);
});

test("opens the context menu on right-click and closes it on an outside click", async ({ page }) => {
  await openMenuOnRow(page, 1);
  await expect(menuButton(page, "Delete row")).toBeVisible();

  await page.mouse.click(5, 5);

  await expect(menuButton(page, "Add row after")).toHaveCount(0);
  await expect(dataRows(page)).toHaveCount(4);
});

test("adds an empty row after the clicked row", async ({ page }) => {
  await openMenuOnRow(page, 0);
  await menuButton(page, "Add row after").click();

  await expect(menuButton(page, "Add row after")).toHaveCount(0);
  await expect(dataRows(page)).toHaveCount(5);
  await expect(columnCells(page, ID)).toHaveText(["1", "5", "2", "3", "4"]);

  const newRow = dataRows(page).nth(1);
  await expect(newRow.locator(`td:nth-child(${TITLE}) input`)).toHaveValue("");
  await expect(newRow.locator(`td:nth-child(${AUTHOR}) input`)).toHaveValue("");
  await expect(newRow.locator(`td:nth-child(${PUBLISH_DATE})`)).toHaveText("2000-01-01");

  await expect(debugDump(page)).toContainText(/id: 5,\s+title: "",\s+author: "",\s+publish_date: 2000-01-01,/);
});

test("deletes the clicked row", async ({ page }) => {
  await openMenuOnRow(page, 2);
  await menuButton(page, "Delete row").click();

  await expect(dataRows(page)).toHaveCount(3);
  await expect(columnCells(page, ID)).toHaveText(["1", "2", "4"]);
  await expect(debugDump(page)).not.toContainText("Nineteen Eighty-Four");
  await expect(debugDump(page)).toContainText("Ulysses");
});

test("commits an edited title on Enter", async ({ page }) => {
  const titleInput = columnCells(page, TITLE).first().locator("input");

  await titleInput.fill("The Great Gatsby (Revised)");
  await titleInput.press("Enter");

  await expect(debugDump(page)).toContainText('title: "The Great Gatsby (Revised)",');
});

test("keeps an edited row after adding a row", async ({ page }) => {
  const authorInput = columnCells(page, AUTHOR).nth(1).locator("input");
  await authorInput.fill("J. Steinbeck");
  await authorInput.blur();
  await expect(debugDump(page)).toContainText('author: "J. Steinbeck",');

  await openMenuOnRow(page, 0);
  await menuButton(page, "Add row after").click();

  await expect(dataRows(page)).toHaveCount(5);
  await expect(columnCells(page, AUTHOR).nth(2).locator("input")).toHaveValue("J. Steinbeck");
});
