### End-to-end tests for the examples

[Playwright](https://playwright.dev) tests, one suite per example in `tests/<example>.spec.ts`.
Each example is a Playwright project with its own web server, so only the examples you select get built.

You need [Trunk](https://trunkrs.dev/), the `wasm32-unknown-unknown` target and Node.js.
For `serverfn_sqlx` you also need [cargo-leptos](https://github.com/leptos-rs/cargo-leptos) and the
database from Git LFS (`git lfs pull`).

```bash
cargo install trunk
rustup target add wasm32-unknown-unknown
npm install
npx playwright install chromium
```

Run the tests of one example. The first run compiles the example, which takes a few minutes.

```bash
npx playwright test --project=infinite_scroll
```

Running `npx playwright test` without `--project` builds and serves all examples at once. Interactive UI
mode (`npm run test:ui`) also starts every example's server.

The `pagination` and `paginated_rest_datasource` tests replace the Open Brewery DB API with the fake in
`tests/support/brewery-api.ts`, so they don't need network access.
