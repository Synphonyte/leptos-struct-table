import { expect, test, type Locator, type Page } from "@playwright/test";
import { dataRows, headers, loadingRows } from "./support/table";

const TOTAL_ROWS = 1000;

function container(page: Page): Locator {
  return page.locator(".table-container");
}

function itemCell(page: Page, n: number): Locator {
  return page.getByRole("cell", { name: `Item ${n}`, exact: true });
}

async function scrollToBottom(page: Page): Promise<void> {
  await container(page).evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("renders the columns and the first rows", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Id", "Name", "Quantity"]);

  const firstRow = dataRows(page).first();
  await expect(firstRow).toHaveAttribute("data-row-index", "0");
  await expect(firstRow.locator("td")).toHaveText(["1", "Item 1", "0"]);
});

test("loads only a part of the rows at first", async ({ page }) => {
  await expect(itemCell(page, 1)).toBeVisible();
  await expect(loadingRows(page)).toHaveCount(0);

  await expect(itemCell(page, TOTAL_ROWS)).toHaveCount(0);
});

test("loads more rows when scrolling down", async ({ page }) => {
  await expect(itemCell(page, 1)).toBeVisible();
  const lastIndexBefore = Number(await dataRows(page).last().getAttribute("data-row-index"));

  await scrollToBottom(page);

  await expect
    .poll(async () => Number(await dataRows(page).last().getAttribute("data-row-index")))
    .toBeGreaterThan(lastIndexBefore);
});

test("stops at the end of the data without a row count", async ({ page }) => {
  test.setTimeout(60_000);

  await expect(itemCell(page, 1)).toBeVisible();

  await expect(async () => {
    await scrollToBottom(page);
    await expect(itemCell(page, TOTAL_ROWS)).toBeVisible({ timeout: 250 });
  }).toPass({ intervals: [100], timeout: 45_000 });

  const lastRow = dataRows(page).last();
  await expect(lastRow).toHaveAttribute("data-row-index", String(TOTAL_ROWS - 1));
  await expect(lastRow.locator("td")).toHaveText(["1000", "Item 1000", "63"]);
  await expect(loadingRows(page)).toHaveCount(0);

  // The provider returned fewer rows than asked for, so scrolling further must not add any.
  await scrollToBottom(page);
  await expect(loadingRows(page)).toHaveCount(0);
  await expect(dataRows(page).last()).toHaveAttribute("data-row-index", String(TOTAL_ROWS - 1));
});

test("shows the first rows again after scrolling back up", async ({ page }) => {
  await expect(itemCell(page, 1)).toBeVisible();

  await scrollToBottom(page);
  await scrollToBottom(page);
  await container(page).evaluate((el) => {
    el.scrollTop = 0;
  });

  await expect(itemCell(page, 1)).toBeVisible();
  await expect(loadingRows(page)).toHaveCount(0);
});
