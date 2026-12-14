import { expect, test, type Locator, type Page } from "@playwright/test";
import { breweryName, makeBreweries, mockBreweryApi, type Brewery } from "./support/brewery-api";
import { columnCells, dataRows, expectSort, header, headers, loadingRows } from "./support/table";

const NAME = 1;
const CITY = 2;
const LINK = 4;
const TOTAL = 450;

// Reversed so that the API's default order differs from sorting by name ascending.
function reversedBreweries(): Brewery[] {
  return makeBreweries(TOTAL).reverse();
}

function searchInput(page: Page): Locator {
  return page.locator("#search input[type=search]");
}

function nameCell(page: Page, name: string): Locator {
  return page.getByRole("cell", { name, exact: true });
}

function trackApiRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith("https://api.openbrewerydb.org")) {
      urls.push(request.url());
    }
  });
  return urls;
}

async function expectNamesAscendingFromFirst(page: Page): Promise<void> {
  await expect(columnCells(page, NAME).first()).toHaveText(breweryName(1));
  await expect(loadingRows(page)).toHaveCount(0);

  const names = await columnCells(page, NAME).allTextContents();
  expect(names).toEqual(names.map((_, i) => breweryName(i + 1)));
}

test("sends every API request to the mock with the expected parameters", async ({ page }) => {
  const seen = trackApiRequests(page);
  const api = await mockBreweryApi(page, reversedBreweries());
  await page.goto("/");

  await expect(dataRows(page).first()).toBeVisible();

  expect(api.metaRequests).toHaveLength(1);
  expect(api.metaRequests[0].searchParams.has("by_name")).toBe(false);

  const [firstRows] = api.rowRequests;
  expect(firstRows.searchParams.get("page")).toBe("1");
  expect(firstRows.searchParams.get("per_page")).toBe("200");
  expect(firstRows.searchParams.has("sort")).toBe(false);
  expect(firstRows.searchParams.has("by_name")).toBe(false);

  await expect.poll(() => seen.length).toBe(api.metaRequests.length + api.rowRequests.length);
});

test("renders the rows in the order of the API", async ({ page }) => {
  await mockBreweryApi(page, reversedBreweries());
  await page.goto("/");

  await expect(headers(page)).toHaveText(["Name", "City", "Country", "Link"]);
  await expect(page.getByText("Found 450 results")).toBeVisible();

  await expect(dataRows(page).nth(0).locator("td")).toHaveText([
    "Brewery 0450",
    "City 43",
    "United States",
    "https://brewery-450.example",
  ]);
  await expect(dataRows(page).nth(1).locator("td")).toHaveText([
    "Brewery 0449",
    "City 36",
    "Germany",
    "https://brewery-449.example",
  ]);
  await expect(dataRows(page).nth(2).locator("td")).toHaveText(["Brewery 0448", "City 29", "Austria", ""]);

  const link = columnCells(page, LINK).nth(0).locator("a");
  await expect(link).toHaveAttribute("href", "https://brewery-450.example");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(columnCells(page, LINK).nth(2).locator("a")).toHaveCount(0);
});

test("sorts on the server when clicking a header", async ({ page }) => {
  const api = await mockBreweryApi(page, reversedBreweries());
  await page.goto("/");
  await expect(columnCells(page, NAME).first()).toHaveText(breweryName(TOTAL));

  const name = header(page, "Name");

  await name.click();
  await expectSort(name, "ascending");
  await expect.poll(() => api.rowRequests.at(-1)?.searchParams.get("sort")).toBe("name:asc");
  await expectNamesAscendingFromFirst(page);

  await name.click();
  await expectSort(name, "descending");
  await expect.poll(() => api.rowRequests.at(-1)?.searchParams.get("sort")).toBe("name:desc");
  await expect(columnCells(page, NAME).first()).toHaveText(breweryName(TOTAL));

  await name.click();
  await expectSort(name, "none");
  await expect.poll(() => api.rowRequests.at(-1)?.searchParams.has("sort")).toBe(false);
  await expect(columnCells(page, NAME).first()).toHaveText(breweryName(TOTAL));
});

test("sorts by one column at a time", async ({ page }) => {
  const api = await mockBreweryApi(page, reversedBreweries());
  await page.goto("/");
  await expect(dataRows(page).first()).toBeVisible();

  const name = header(page, "Name");
  const city = header(page, "City");

  await name.click();
  await expect.poll(() => api.rowRequests.at(-1)?.searchParams.get("sort")).toBe("name:asc");

  await city.click();
  await expectSort(city, "ascending");
  await expectSort(name, "none");
  await expect.poll(() => api.rowRequests.at(-1)?.searchParams.getAll("sort")).toEqual(["city:asc"]);
  await expect(columnCells(page, CITY).first()).toHaveText("City 00");
});

// Regression: a sort change during loading used to be ignored.
test("applies a sort change that happens while rows are loading", async ({ page }) => {
  const api = await mockBreweryApi(page, reversedBreweries());
  const held = api.holdNextRowsRequest();
  await page.goto("/");

  const { url, release } = await held;
  expect(url.searchParams.has("sort")).toBe(false);
  await expect(loadingRows(page).first()).toBeVisible();

  const name = header(page, "Name");
  await name.click();
  await expectSort(name, "ascending");

  // The held response still has the old order and must be thrown away.
  release();

  await expect.poll(() => api.rowRequests.at(-1)?.searchParams.get("sort")).toBe("name:asc");
  expect(api.rowRequests.slice(1).map((u) => u.searchParams.get("sort"))).not.toContain(null);

  await expectNamesAscendingFromFirst(page);
  await expect(nameCell(page, breweryName(TOTAL))).toHaveCount(0);
});

test("searches by name", async ({ page }) => {
  const api = await mockBreweryApi(page, reversedBreweries());
  await page.goto("/");
  await expect(page.getByText("Found 450 results")).toBeVisible();

  // The input is debounced by 300ms; the assertions below wait for the reload it triggers.
  await searchInput(page).fill("Brewery 001");

  await expect(page.getByText("Found 10 results")).toBeVisible();
  await expect(columnCells(page, NAME)).toHaveText(Array.from({ length: 10 }, (_, i) => breweryName(19 - i)));

  expect(api.metaRequests.at(-1)?.searchParams.get("by_name")).toBe("Brewery 001");
  expect(api.rowRequests.at(-1)?.searchParams.get("by_name")).toBe("Brewery 001");

  await searchInput(page).fill("");

  await expect(page.getByText("Found 450 results")).toBeVisible();
  await expect(columnCells(page, NAME).first()).toHaveText(breweryName(TOTAL));
  expect(api.rowRequests.at(-1)?.searchParams.has("by_name")).toBe(false);
});

test("shows no rows when nothing matches the search", async ({ page }) => {
  await mockBreweryApi(page, reversedBreweries());
  await page.goto("/");
  await expect(dataRows(page).first()).toBeVisible();

  await searchInput(page).fill("no such brewery");

  await expect(page.getByText(/Found \d+ results/)).toHaveCount(0);
  await expect(dataRows(page)).toHaveCount(0);
  await expect(loadingRows(page)).toHaveCount(0);
});

test("reloads the data", async ({ page }) => {
  const breweries = reversedBreweries();
  const api = await mockBreweryApi(page, breweries);
  await page.goto("/");
  await expect(columnCells(page, NAME).first()).toHaveText(breweryName(TOTAL));
  const rowRequestsBefore = api.rowRequests.length;

  // The mock reads the array on every request, so the new name only shows up after a refetch.
  breweries[0].name = "Renamed Brewery";
  await page.getByRole("button", { name: "Reload" }).click();

  await expect(columnCells(page, NAME).first()).toHaveText("Renamed Brewery");
  expect(api.metaRequests).toHaveLength(2);
  expect(api.rowRequests.length).toBeGreaterThan(rowRequestsBefore);
});
