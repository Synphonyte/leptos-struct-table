mod data_provider;
mod models;

use crate::data_provider::ItemDataProvider;
use leptos::prelude::*;
use leptos_struct_table::*;

#[component]
pub fn App() -> impl IntoView {
    let rows = ItemDataProvider;

    let container = NodeRef::new();

    view! {
        <div class="table-container" node_ref=container>
            <table>
                <TableContent
                    rows=rows
                    scroll_container=container
                    display_strategy=DisplayStrategy::InfiniteScroll
                />
            </table>
        </div>
    }
}

fn main() {
    _ = console_log::init_with_level(log::Level::Debug);
    console_error_panic_hook::set_once();

    mount_to_body(|| {
        view! { <App/> }
    })
}
