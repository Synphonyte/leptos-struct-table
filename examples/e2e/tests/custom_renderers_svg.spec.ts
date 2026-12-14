import { expect, test, type Locator, type Page } from "@playwright/test";

const FORMS = [
  { name: "Heart", pathStart: "M12.82 5.58" },
  { name: "Bell", pathStart: "M12 1.996" },
  { name: "Star", pathStart: "M10.788 3.102" },
];

// The svg renderers emit no `data-row-index`. Rows are the `<g>`s that `SvgRowRenderer`
// moves down by 30px per row index; header cells are only moved horizontally.
function rows(page: Page): Locator {
  return page.locator('svg g[transform^="translate(0, "]').filter({ has: page.locator("line") });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(rows(page)).toHaveCount(FORMS.length);
});

test("renders the header cells as svg text", async ({ page }) => {
  const headerCells = page.locator('svg g[transform$=", 0)"]');

  await expect(headerCells).toHaveText(["Name", "Path"]);
  await expect(headerCells.nth(0)).toHaveAttribute("transform", "translate(5, 0)");
  await expect(headerCells.nth(1)).toHaveAttribute("transform", "translate(105, 0)");
});

test("renders each row as an svg group with a name and a path", async ({ page }) => {
  await expect(page.getByText("Loading...")).toHaveCount(0);

  for (const [index, form] of FORMS.entries()) {
    const row = rows(page).nth(index);

    await expect(row).toHaveAttribute("transform", `translate(0, ${(index + 1) * 30})`);
    await expect(row.locator("text")).toHaveText(form.name);

    const path = row.locator("path");
    await expect(path).toHaveAttribute("transform", "translate(105, 3)");
    await expect(path).toHaveAttribute("d", new RegExp(`^${form.pathStart}`));
  }
});

test("draws the shapes", async ({ page }) => {
  // Elements created in the HTML namespace would be in the DOM but not rendered.
  const namespaces = await page
    .locator("svg g, svg text, svg line, svg path")
    .evaluateAll((elements) => [...new Set(elements.map((el) => el.namespaceURI))]);
  expect(namespaces).toEqual(["http://www.w3.org/2000/svg"]);

  const paths = page.locator("svg path");
  await expect(paths).toHaveCount(FORMS.length);

  for (const path of await paths.all()) {
    const box = await path.boundingBox();
    expect(box?.width).toBeGreaterThan(0);
    expect(box?.height).toBeGreaterThan(0);
  }
});
