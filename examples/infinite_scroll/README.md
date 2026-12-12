### Example that shows how to use `DisplayStrategy::InfiniteScroll` with a data provider that doesn't know the total number of rows.

Rows are loaded as you scroll down. The table learns that the end of the data has been reached
when the data provider returns fewer rows than requested.

To make this example work, you must download / fork the whole repo because this is in the Cargo.toml: `leptos-struct-table = { path = "../.." }`.

If you don't have it installed already, install [Trunk](https://trunkrs.dev/)
as well as the wasm32-unknown-unknown target:

```bash
cargo install trunk
rustup target add wasm32-unknown-unknown
```

Then, to run this example, execute in a terminal:

```bash
trunk serve --open
```
