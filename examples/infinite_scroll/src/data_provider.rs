use crate::models::Item;
use leptos_struct_table::TableDataProvider;
use std::ops::Range;

const TOTAL_ROWS: usize = 1000;

pub struct ItemDataProvider;

// No `row_count`: the table only learns where the data ends when `get_rows` returns fewer rows.
impl TableDataProvider<Item, usize> for ItemDataProvider {
    async fn get_rows(&self, range: Range<usize>) -> Result<(Vec<Item>, Range<usize>), String> {
        let start = range.start.min(TOTAL_ROWS);
        let end = range.end.min(TOTAL_ROWS);

        let rows = (start..end).map(Item::from_index).collect();

        Ok((rows, start..end))
    }
}
