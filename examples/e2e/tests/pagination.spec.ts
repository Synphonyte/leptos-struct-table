import { expect, test, type Locator, type Page } from "@playwright/test";
import { breweryName, makeBreweries, mockBreweryApi } from "./support/brewery-api";
import { columnCells, dataRows, expectSort, expectSortIconRendered, header, headers } from "./support/table";

const NAME = 1;
const BREWERY_TYPE = 2;
const CURRENT_PAGE_CLASS = /\btext-blue-600\b/;

function paginator(page: Page): Locator {
  return page.getByRole("navigation", { name: "Page navigation example" });
}

function pageLink(page: Page, label: string): Locator {
  return paginator(page).getByRole("link", { name: label, exact: true });
}

function pageNumberLinks(page: Page): Locator {
  return paginator(page).getByRole("link").filter({ hasText: /^\d+$/ });
}

function names(first: number, last: number): string[] {
  return Array.from({ length: last - first + 1 }, (_, i) => breweryName(first + i));
}

function requestedPages(requests: URL[]): (string | null)[] {
  return requests.map((url) => url.searchParams.get("page"));
}

async function expectPage(page: Page, pageNumber: number, rowNames: string[]): Promise<void> {
  await expect(pageLink(page, String(pageNumber))).toHaveClass(CURRENT_PAGE_CLASS);
  await expect(columnCells(page, NAME)).toHaveText(rowNames);
}

test("sends every API request to the mock with the expected parameters", async ({ page }) => {
  const seen: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith("https://api.openbrewerydb.org")) {
      seen.push(request.url());
    }
  });
  const api = await mockBreweryApi(page);
  await page.goto("/");

  await expect(dataRows(page)).toHaveCount(10);

  expect(api.metaRequests).toHaveLength(1);
  expect(api.rowRequests).toHaveLength(1);
  expect(api.rowRequests[0].searchParams.get("page")).toBe("1");
  expect(api.rowRequests[0].searchParams.get("per_page")).toBe("200");
  expect(api.rowRequests[0].searchParams.has("sort")).toBe(false);

  await expect.poll(() => seen.length).toBe(api.metaRequests.length + api.rowRequests.length);
});

test("shows the first 10 rows on the first page", async ({ page }) => {
  await mockBreweryApi(page);
  await page.goto("/");

  await expect(headers(page)).toHaveText(["Name", "Brewery Type", "City", "Country"]);
  await expect(dataRows(page)).toHaveCount(10);
  await expectPage(page, 1, names(1, 10));
  await expect(dataRows(page).first().locator("td")).toHaveText(["Brewery 0001", "micro", "City 00", "Austria"]);
});

test("navigates with Next, Previous and the page numbers", async ({ page }) => {
  const api = await mockBreweryApi(page);
  await page.goto("/");
  await expectPage(page, 1, names(1, 10));

  await pageLink(page, "Next").click();
  await expectPage(page, 2, names(11, 20));

  await pageLink(page, "4").click();
  await expectPage(page, 4, names(31, 40));

  await pageLink(page, "Previous").click();
  await expectPage(page, 3, names(21, 30));

  // One API page holds 200 rows, i.e. 20 table pages.
  expect(requestedPages(api.rowRequests)).toEqual(["1"]);
});

test("requests the next API page once the rows are needed", async ({ page }) => {
  const api = await mockBreweryApi(page);
  await page.goto("/");
  await expectPage(page, 1, names(1, 10));

  for (let i = 0; i < 20; i++) {
    await pageLink(page, "Next").click();
  }

  await expectPage(page, 21, names(201, 210));
  expect(requestedPages(api.rowRequests)).toEqual(["1", "2"]);
});

test("knows the last page from the row count and stops there", async ({ page }) => {
  await mockBreweryApi(page, makeBreweries(45));
  await page.goto("/");
  await expectPage(page, 1, names(1, 10));

  await pageLink(page, "5").click();
  await expectPage(page, 5, names(41, 45));
  // Without a page count the window would slide on to pages 6 and 7.
  await expect(pageNumberLinks(page)).toHaveText(["1", "2", "3", "4", "5"]);

  await pageLink(page, "Next").click();
  await expectPage(page, 5, names(41, 45));
  await expect(pageNumberLinks(page)).toHaveText(["1", "2", "3", "4", "5"]);
});

// Regression: the current page stayed past the end when the row count arrived later.
test("moves to the last page when the row count shows the current page is past the end", async ({ page }) => {
  const api = await mockBreweryApi(page, makeBreweries(25));

  let releaseRowCount!: () => void;
  const rowCountReleased = new Promise<void>((resolve) => {
    releaseRowCount = resolve;
  });
  // Routes registered later run first: this one holds the row count back, then passes the
  // request on to the mock.
  await page.route(/^https:\/\/api\.openbrewerydb\.org\/v1\/breweries\/meta/, async (route) => {
    await rowCountReleased;
    await route.fallback();
  });

  await page.goto("/");

  // Until the row count arrives the paginator doesn't know there are only 3 pages.
  await pageLink(page, "5").click();
  await expect(pageLink(page, "5")).toHaveClass(CURRENT_PAGE_CLASS);

  releaseRowCount();

  await expectPage(page, 3, names(21, 25));
  await expect(pageNumberLinks(page)).toHaveText(["1", "2", "3"]);
  expect(api.metaRequests).toHaveLength(1);
});

test("sorts on the server by one column at a time", async ({ page }) => {
  const api = await mockBreweryApi(page);
  await page.goto("/");
  await expect(dataRows(page)).toHaveCount(10);

  const breweryType = header(page, "Brewery Type");
  await breweryType.click();

  await expectSort(breweryType, "ascending");
  await expectSortIconRendered(breweryType, "ascending");
  await expect.poll(() => api.rowRequests.at(-1)?.searchParams.get("sort")).toBe("brewery_type:asc");
  // Every third mock brewery, starting with the second one, is a brewpub.
  await expect(columnCells(page, BREWERY_TYPE)).toHaveText(Array(10).fill("brewpub"));
  await expect(columnCells(page, NAME)).toHaveText(Array.from({ length: 10 }, (_, i) => breweryName(2 + 3 * i)));

  const name = header(page, "Name");
  await name.click();
  await name.click();

  await expectSort(name, "descending");
  await expectSortIconRendered(name, "descending");
  await expectSort(breweryType, "none");
  await expect.poll(() => api.rowRequests.at(-1)?.searchParams.getAll("sort")).toEqual(["name:desc"]);
  await expectPage(page, 1, names(441, 450).reverse());
});
