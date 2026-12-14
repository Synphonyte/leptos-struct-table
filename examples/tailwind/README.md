### A sortable table example styled with Tailwind, including per-column head and cell classes.

To make this example work, you must download / fork the whole repo because this is in the Cargo.toml: `leptos-struct-table = { path = "../.." }`.

#### Uses the Tailwind class provider.

The way Tailwind works, is to scan the classes in the code. Due to this it is
recommended to copy the file `src/class_providers/tailwind.rs` into your project as done in this example.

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
