import type { Page } from "@playwright/test";

// Stands in for https://api.openbrewerydb.org so the tests don't depend on live data.
// Supports the query parameters the examples send: `sort=<field>:<asc|desc>`, `by_name`,
// `page` (1-based) and `per_page`.

export type Brewery = {
  id: string;
  name: string;
  brewery_type: string;
  city: string;
  country: string;
  website_url: string | null;
};

const TYPES = ["micro", "brewpub", "large"];
const COUNTRIES = ["Austria", "Germany", "United States"];
const SORTABLE_FIELDS = ["name", "brewery_type", "city", "country"] as const;

// Zero-padded so that sorting by name is the same as sorting by number.
export function breweryName(n: number): string {
  return `Brewery ${String(n).padStart(4, "0")}`;
}

export function makeBreweries(count: number): Brewery[] {
  return Array.from({ length: count }, (_, i) => {
    const n = i + 1;

    return {
      id: `brewery-${n}`,
      name: breweryName(n),
      brewery_type: TYPES[i % TYPES.length],
      city: `City ${String((i * 7) % 50).padStart(2, "0")}`,
      country: COUNTRIES[i % COUNTRIES.length],
      website_url: i % 4 === 3 ? null : `https://brewery-${n}.example`,
    };
  });
}

export type BreweryApi = {
  rowRequests: URL[];
  metaRequests: URL[];
  // Resolves the next time a rows request arrives. The response is held back until `release`
  // is called, which lets a test act while the table is loading.
  holdNextRowsRequest(): Promise<{ url: URL; release: () => void }>;
};

export async function mockBreweryApi(page: Page, breweries: Brewery[] = makeBreweries(450)): Promise<BreweryApi> {
  const rowRequests: URL[] = [];
  const metaRequests: URL[] = [];
  let pendingHold: ((held: { url: URL; release: () => void }) => void) | null = null;

  await page.route(/^https:\/\/api\.openbrewerydb\.org\/v1\/breweries/, async (route) => {
    const url = new URL(route.request().url());
    const byName = url.searchParams.get("by_name")?.toLowerCase();
    const matching = byName ? breweries.filter((b) => b.name.toLowerCase().includes(byName)) : [...breweries];
    const headers = { "access-control-allow-origin": "*" };

    if (url.pathname.endsWith("/meta")) {
      metaRequests.push(url);
      await route.fulfill({ json: { total: matching.length, page: 1, per_page: 50 }, headers });
      return;
    }

    rowRequests.push(url);

    const [field, direction] = (url.searchParams.get("sort") ?? "").split(":");
    const key = SORTABLE_FIELDS.find((f) => f === field);
    if (key) {
      matching.sort((a, b) => a[key].localeCompare(b[key]));
      if (direction === "desc") {
        matching.reverse();
      }
    }

    const pageNumber = Number(url.searchParams.get("page") ?? "1");
    const perPage = Number(url.searchParams.get("per_page") ?? "50");
    const rows = matching.slice((pageNumber - 1) * perPage, pageNumber * perPage);

    if (pendingHold) {
      const notify = pendingHold;
      pendingHold = null;
      await new Promise<void>((release) => notify({ url, release }));
    }

    await route.fulfill({ json: rows, headers });
  });

  return {
    rowRequests,
    metaRequests,
    holdNextRowsRequest: () =>
      new Promise((resolve) => {
        pendingHold = resolve;
      }),
  };
}
