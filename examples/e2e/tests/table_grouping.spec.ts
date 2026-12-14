import { expect, test, type Locator, type Page } from "@playwright/test";
import { headers } from "./support/table";

// `GroupTableRowRenderer` doesn't set `data-row-index`, and a group heading renders as two
// `<tr>`s. So count every body row except the two spacer rows the table always renders,
// which are the only ones with an inline `display: block`.
function bodyRows(page: Page): Locator {
  return page.locator("tbody > tr:not([style*='display: block'])");
}

// One entry per rendered `<tr>`: species, sepal width, sepal length, petal width, petal length.
// Grouped by species and sepal width. A group with several flowers gets a heading row with
// only the grouped cells, and its flowers leave the grouped cells empty.
const EXPECTED_ROWS = [
  ["Versicolor", "2", "5", "1", "3.5"],
  ["Versicolor", "2.2", "", "", ""],
  ["", "", "6", "1", "4"],
  ["", "", "6.2", "1.5", "4.5"],
  ["Virginica", "2.2", "6", "1.5", "5"],
  ["Setosa", "2.3", "4.5", "0.3", "1.3"],
  ["Versicolor", "2.3", "", "", ""],
  ["", "", "5", "1", "3.3"],
  ["", "", "6.3", "1.3", "4.4"],
  ["", "", "5.5", "1.3", "4"],
  ["Versicolor", "2.4", "", "", ""],
  ["", "", "5.5", "1", "3.7"],
  ["", "", "4.9", "1", "3.3"],
];

const FIRST_ROWS_OF_GROUPS = [0, 1, 4, 5, 6, 10];

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(bodyRows(page)).toHaveCount(EXPECTED_ROWS.length);
});

test("renders the column headers", async ({ page }) => {
  await expect(headers(page)).toHaveText(["Species", "Sepal Width", "Sepal Length", "Petal Width", "Petal Length"]);
});

test("renders group heading rows and leaves grouped cells of the members empty", async ({ page }) => {
  for (const [index, cells] of EXPECTED_ROWS.entries()) {
    await expect(bodyRows(page).nth(index).locator("td")).toHaveText(cells);
  }
});

test("shows the grouped values of the first row of each group in bold", async ({ page }) => {
  await expect(page.locator("tbody td.font-bold")).toHaveCount(FIRST_ROWS_OF_GROUPS.length * 2);

  for (const index of FIRST_ROWS_OF_GROUPS) {
    await expect(bodyRows(page).nth(index).locator("td.font-bold")).toHaveText(EXPECTED_ROWS[index].slice(0, 2));
  }
});

test("renders the petal length of every flower once with the custom red renderer", async ({ page }) => {
  await expect(page.locator("tbody td > span.text-red-500")).toHaveText([
    "3.5",
    "4",
    "4.5",
    "5",
    "1.3",
    "3.3",
    "4.4",
    "4",
    "3.7",
    "3.3",
  ]);
});
