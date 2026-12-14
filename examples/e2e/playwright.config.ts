import { defineConfig, devices, type Project } from "@playwright/test";

const trunkExamples = [
  "bootstrap",
  "column_index_type",
  "column_order_and_visibility",
  "context_menu",
  "custom_renderers_svg",
  "custom_row_renderer",
  "custom_type",
  "editable",
  "generic",
  "getter",
  "i18n",
  "infinite_scroll",
  "paginated_rest_datasource",
  "pagination",
  "selectable",
  "simple",
  "table_grouping",
  "tailwind",
];

// A cold build compiles leptos for wasm, which takes minutes. Project servers only start
// when their project is selected, so `--project <example>` builds just that example.
const BUILD_TIMEOUT = 15 * 60_000;

function trunkProject(name: string, index: number): Project {
  const port = 8101 + index;
  const url = `http://127.0.0.1:${port}`;

  return {
    name,
    testMatch: `${name}.spec.ts`,
    use: { baseURL: url },
    webServer: {
      command: `trunk serve --address 127.0.0.1 --port ${port} --no-autoreload`,
      cwd: `../${name}`,
      url,
      timeout: BUILD_TIMEOUT,
      reuseExistingServer: !process.env.CI,
    },
  };
}

export default defineConfig({
  testDir: "./tests",
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  expect: { timeout: 10_000 },
  use: {
    ...devices["Desktop Chrome"],
    locale: "en-US",
    trace: "retain-on-failure",
  },
  projects: [
    ...trunkExamples.map(trunkProject),
    {
      name: "serverfn_sqlx",
      testMatch: "serverfn_sqlx.spec.ts",
      use: { baseURL: "http://127.0.0.1:3000" },
      webServer: {
        command: "cargo leptos serve",
        cwd: "../serverfn_sqlx",
        url: "http://127.0.0.1:3000",
        timeout: BUILD_TIMEOUT,
        reuseExistingServer: !process.env.CI,
      },
    },
  ],
});
