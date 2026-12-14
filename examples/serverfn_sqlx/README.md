### A table example with a data source that uses server functions and sqlx.

To make this example work, you must download / fork the whole repo because this is in the Cargo.toml: `leptos-struct-table = { path = "../.." }`.

If you don't have `cargo-leptos` installed you can install it with

```bash
cargo install cargo-leptos
```

The SQLite database `db.sqlite3` is stored with Git LFS. If it's only a small text file, fetch it with

```bash
git lfs pull
```

To run the example execute

```bash
cargo leptos watch
```
