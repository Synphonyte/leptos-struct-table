import { expect, test } from "@playwright/test";
import { columnCells, dataRows, expectSort, header, headers } from "./support/table";

const ID = 1;
const TITLE = 2;
const RATING = 6;
const LINK = 7;

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(4);
});

test("renders the struct columns plus the extra link cell", async ({ page }) => {
  // `rating` has `skip_header`, so its header cell is empty. The link cell has no header.
  await expect(headers(page)).toHaveText(["Id", "Title", "Author", "Publish Date", "Description", ""]);

  for (const row of await dataRows(page).all()) {
    await expect(row.locator(":scope > td")).toHaveCount(7);
  }

  await expect(columnCells(page, TITLE)).toHaveText([
    "The Great Gatsby",
    "The Grapes of Wrath",
    "Nineteen Eighty-Four",
    "Ulysses",
  ]);
  await expect(columnCells(page, RATING)).toHaveText(["5/5", "4/5", "19/84", "really long"]);
  await expect(columnCells(page, LINK)).toHaveText(["Some link", "Some link", "Some link", "Some link"]);
});

test("links each row to its own id", async ({ page }) => {
  for (const row of await dataRows(page).all()) {
    const id = await row.locator(`:scope > td:nth-child(${ID})`).textContent();
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

    await expect(row.locator(`:scope > td:nth-child(${LINK}) > a`)).toHaveAttribute("href", `/some-path/${id}`);
  }
});

test("keeps the extra cell with its row when sorting", async ({ page }) => {
  const title = header(page, "Title");

  await title.click();
  await expectSort(title, "ascending");
  await expect(columnCells(page, TITLE)).toHaveText([
    "Nineteen Eighty-Four",
    "The Grapes of Wrath",
    "The Great Gatsby",
    "Ulysses",
  ]);
  await expect(columnCells(page, RATING)).toHaveText(["19/84", "4/5", "5/5", "really long"]);

  for (const row of await dataRows(page).all()) {
    const id = await row.locator(`:scope > td:nth-child(${ID})`).textContent();
    await expect(row.locator(`:scope > td:nth-child(${LINK}) > a`)).toHaveAttribute("href", `/some-path/${id}`);
  }
});
