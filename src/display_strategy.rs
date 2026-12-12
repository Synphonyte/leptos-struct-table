use leptos::prelude::*;

/// The display acceleration strategy. Defaults to `Virtualization`.
#[derive(Copy, Clone, Default)]
pub enum DisplayStrategy {
    /// Only visible rows (plus some extra) will be displayed but the scrollbar
    /// will seem as if all rows are there.
    ///
    /// If the data provider doesn't know how many rows there are (i.e. [`TableDataProvider::row_count`]
    /// returns `None`), this will be the same as `InfiniteScroll`.
    #[default]
    Virtualization,

    /// Rows are loaded as the user scrolls down. The data provider is not asked for the
    /// total number of rows, so the scrollbar handle will shrink progressively
    /// as more and more rows are loaded.
    InfiniteScroll,

    // TODO : LoadMore(usize),
    /// Only the amount of rows specified is shown at a time. You can use the
    /// `controller` to manipulate which page of rows is shown.
    /// Scrolling will have no effect on what rows are loaded.
    ///
    /// > Please note that this will work wether your data source implements
    /// > [`PaginatedTableDataProvider`] or [`TableDataProvider`] directly.
    /// > Also `row_count` can be different from `PaginatedTableDataProvider::PAGE_ROW_COUNT`.
    Pagination {
        row_count: usize,
        controller: PaginationController,
    },
}

impl DisplayStrategy {
    pub(crate) fn set_row_count(&self, row_count: usize, clamp_page: bool) {
        match self {
            Self::Pagination {
                row_count: page_row_count,
                controller,
            } => {
                let page_count = if *page_row_count != 0 {
                    Some(row_count.div_ceil(*page_row_count))
                } else {
                    None
                };
                controller.page_count_signal.set(page_count);

                if clamp_page && let Some(page_count) = page_count {
                    let last_page = page_count.saturating_sub(1);
                    if controller.current_page.get_untracked() > last_page {
                        controller.current_page.set(last_page);
                    }
                }
            }
            _ => {
                // do nothing
            }
        }
    }
}

/// Allows to control what page is displayed as well as reading the page count and current page
#[derive(Copy, Clone)]
pub struct PaginationController {
    /// The current page. The first page is `0`.
    ///
    /// When the table learns the exact row count, it moves `current_page` back to the last page
    /// if it points past the end. That happens on the first load and on every reload if the data
    /// provider reports a row count. Without one, the table only finds the end by loading rows,
    /// and a page so far past the end that no rows come back stays empty.
    /// [`next`](PaginationController::next) stops at the last page.
    ///
    /// A value set after the row count is known isn't checked until the next reload. Setting a
    /// page past the end shows an empty page. If the value can be out of range (for example when
    /// it comes from a URL), check it against [`page_count`](PaginationController::page_count)
    /// first.
    pub current_page: RwSignal<usize>,
    page_count_signal: RwSignal<Option<usize>>,
}

impl Default for PaginationController {
    fn default() -> Self {
        Self {
            // the value here doesn't really matter. We'll react only to changes later
            current_page: RwSignal::new(0),
            page_count_signal: RwSignal::new(None),
        }
    }
}

impl PaginationController {
    /// Call this to go to the next page. Once the [`page_count`](Self::page_count) is known, this
    /// stops at the last page.
    pub fn next(&self) {
        let mut next_page = self.current_page.get_untracked() + 1;
        if let Some(page_count) = self.page_count_signal.get_untracked() {
            next_page = next_page.min(page_count.saturating_sub(1));
        }
        self.current_page.set(next_page);
    }

    /// Call this to go to the previous page. Once the [`page_count`](Self::page_count) is known,
    /// this goes to the last page when the current page is past the end.
    pub fn previous(&self) {
        let mut previous_page = self.current_page.get_untracked().saturating_sub(1);
        if let Some(page_count) = self.page_count_signal.get_untracked() {
            previous_page = previous_page.min(page_count.saturating_sub(1));
        }
        self.current_page.set(previous_page);
    }

    /// Returns a `Signal` of the page count once loaded. Depending on your table data provider
    /// this might not be available and thus always be `None`.
    pub fn page_count(&self) -> Signal<Option<usize>> {
        self.page_count_signal.into()
    }
}
