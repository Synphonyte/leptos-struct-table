// leptos-struct-table/src/components/table_content.rs

#![allow(clippy::await_holding_refcell_ref)]

use crate::components::renderer_fn::renderer_fn;
use crate::loaded_rows::{LoadedRows, RowState};
use crate::selection::Selection;
use crate::table_row::TableRow;
use crate::{
    ChangeEvent, ColumnSort, DefaultErrorRowRenderer, DefaultLoadingRowRenderer,
    DefaultRowPlaceholderRenderer, DefaultTableBodyRenderer, DefaultTableHeadRenderer,
    DefaultTableHeadRowRenderer, DefaultTableRowRenderer, DisplayStrategy, EventHandler,
    HeadDragHandler, ReloadController, RowContextMenuEvent, RowReader, SelectionChangeEvent,
    SortingMode, TableClassesProvider, TableDataProvider, TableHeadEvent,
};
use leptos::prelude::*;
use leptos::tachys::view::any_view::AnyView;
use leptos::task::spawn_local;
use leptos_use_element::IntoElementMaybeSignal;
use leptos_use_element_size::{
    UseElementSizeOptions, UseElementSizeReturn, use_element_size_with_options,
};
use leptos_use_event_listener::use_event_listener;
use leptos_use_fn_debounce_throttle::use_debounce_fn;
use leptos_use_option_local_signal::OptionLocalRwSignal;
use leptos_use_scroll::{UseScrollOptions, UseScrollReturn, use_scroll_with_options};
use std::cell::RefCell;
use std::collections::{HashSet, VecDeque};
use std::fmt::Debug;
use std::marker::PhantomData;
use std::ops::Range;
use std::rc::Rc;
use std::sync::Arc;

const MAX_DISPLAY_ROW_COUNT: usize = 500;

renderer_fn!(
    RowRendererFn<Row, Column>(
        class: Signal<String>,
        row: RwSignal<Row>,
        index: usize,
        selected: Signal<bool>,
        on_select: EventHandler<web_sys::MouseEvent>,
        columns: RwSignal<Vec<Column>>
    )
    default DefaultTableRowRenderer
    where
        Row: TableRow<Column> + 'static,
        Column: Copy + Send + Sync + 'static
);

renderer_fn!(
    RowPlaceholderRendererFn(height: Signal<f64>)
    default DefaultRowPlaceholderRenderer
);

renderer_fn!(WrapperRendererFn(view: AnyView, class: Signal<String>));

pub type BodyRef = Arc<dyn Fn(web_sys::Element, ())>;

renderer_fn!(TbodyRendererFn(view: AnyView, class: Signal<String>, body_ref: BodyRef));

renderer_fn!(
    ErrorRowRendererFn(err: String, index: usize, col_count: usize)
    default DefaultErrorRowRenderer
);

renderer_fn!(
    LoadingRowRendererFn(class: Signal<String>, get_cell_class: Callback<(usize,), String>, get_cell_inner_class: Callback<(usize,), String>, index: usize, col_count: usize)
    default DefaultLoadingRowRenderer
);

/// Render the content of a table. This is the main component of this crate.
#[component]
pub fn TableContent<Row, Column, DataP, Err, ClsP, ScrollEl, ScrollM>(
    /// The data to be rendered in this table.
    /// This must implement [`TableDataProvider`] or [`PaginatedTableDataProvider`].
    rows: DataP,
    /// The container element which has scrolling capabilities.
    scroll_container: ScrollEl,
    /// Event handler for when a row is edited.
    /// Check out the [editable example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/editable/src/main.rs).
    #[prop(optional, into)]
    on_change: EventHandler<ChangeEvent<Row>>,
    /// Selection mode together with the `RwSignal` to hold the selection. Available modes are
    /// - `None` - No selection (default)
    /// - `Single` - Single selection
    /// - `Multiple` - Multiple selection
    ///
    /// Please see [`Selection`] for more information and check out the
    /// [selectable example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/selectable/src/main.rs).
    #[prop(optional, into)]
    selection: Selection,
    /// Event handler callback for when the selection changes.
    /// See the [selectable example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/selectable/src/main.rs) for details.
    #[prop(optional, into)]
    on_selection_change: EventHandler<SelectionChangeEvent<Row>>,
    /// Event handler for the context menu (right click) on a row.
    /// Call `evt.mouse_event.prevent_default()` to suppress the browser's context menu.
    /// Requires the row element to carry the attribute `data-row-index`. The default
    /// row renderer sets it, custom row renderers have to do so themselves.
    #[prop(optional, into)]
    on_row_context_menu: EventHandler<RowContextMenuEvent<Row>>,
    /// Renderer function for the table head. Defaults to [`DefaultTableHeadRenderer`]. For a full example see the
    /// [custom_renderers_svg example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/custom_renderers_svg/src/main.rs).
    #[prop(default = DefaultTableHeadRenderer.into(), into)]
    thead_renderer: WrapperRendererFn,
    /// Renderer function for the table body. Defaults to [`DefaultTableBodyRenderer`]. For a full example see the
    /// [custom_renderers_svg example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/custom_renderers_svg/src/main.rs).
    #[prop(default = DefaultTableBodyRenderer.into(), into)]
    tbody_renderer: TbodyRendererFn,
    /// Renderer function for the table head row. Defaults to [`DefaultTableHeadRowRenderer`]. For a full example see the
    /// [custom_renderers_svg example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/custom_renderers_svg/src/main.rs).
    #[prop(default = DefaultTableHeadRowRenderer.into(), into)]
    thead_row_renderer: WrapperRendererFn,
    /// The row renderer. Defaults to [`DefaultTableRowRenderer`]. For a full example see the
    /// [custom_renderers_svg example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/custom_renderers_svg/src/main.rs).
    /// on_row_context_menu requires the row element to carry the attribute `data-row-index`. The default
    /// row renderer sets it, custom row renderers have to do so themselves.
    #[prop(optional, into)]
    row_renderer: RowRendererFn<Row, Column>,
    /// The row renderer for when that row is currently being loaded.
    /// Defaults to [`DefaultLoadingRowRenderer`]. For a full example see the
    /// [custom_renderers_svg example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/custom_renderers_svg/src/main.rs).
    #[prop(optional, into)]
    loading_row_renderer: LoadingRowRendererFn,
    /// The row renderer for when that row failed to load.
    /// Defaults to [`DefaultErrorRowRenderer`]. For a full example see the
    /// [custom_renderers_svg example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/custom_renderers_svg/src/main.rs).
    #[prop(optional, into)]
    error_row_renderer: ErrorRowRendererFn,
    /// The row placeholder renderer. Defaults to [`DefaultRowPlaceholderRenderer`].
    /// This is used in place of rows that are not shown
    /// before and after the currently visible rows.
    #[prop(optional, into)]
    row_placeholder_renderer: RowPlaceholderRendererFn,
    /// Additional classes to add to rows
    #[prop(optional, into)]
    row_class: Signal<String>,
    /// Additional classes to add to the thead
    #[prop(optional, into)]
    thead_class: Signal<String>,
    /// Additional classes to add to the row inside the thead
    #[prop(optional, into)]
    thead_row_class: Signal<String>,
    /// Additional classes to add to the tbody
    #[prop(optional, into)]
    tbody_class: Signal<String>,
    /// Additional classes to add to the cell inside a row that is being loaded
    #[prop(optional, into)]
    loading_cell_class: Signal<String>,
    /// Additional classes to add to the inner element inside a cell that is inside a row that is being loaded
    #[prop(optional, into)]
    loading_cell_inner_class: Signal<String>,
    /// The sorting to apply to the table.
    /// For this to work you have add `#[table(sortable)]` to your struct.
    /// Please see the [simple example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/simple/src/main.rs).
    #[prop(default = RwSignal::new(VecDeque::new()), into)]
    sorting: RwSignal<VecDeque<(Column, ColumnSort)>>,
    /// The sorting mode to use. Defaults to `MultiColumn`. Please note that
    /// this to have any effect you have to add the macro attribute `#[table(sortable)]`
    /// to your struct.
    #[prop(optional)]
    sorting_mode: SortingMode,
    /// The to-be rendered columns and their order.
    /// Used for hiding and ordering columns.
    #[prop(default = RwSignal::new(Row::columns().into()), into)]
    columns: RwSignal<Vec<Column>>,
    /// This is called whenever the number of rows becomes known: when
    /// [`TableDataProvider::row_count`] returns `Some(...)`, or when loading rows reaches the end
    /// of the data. If a load past the end returns no rows at all, the number is only an upper
    /// bound.
    ///
    /// See the [paginated_rest_datasource example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/paginated_rest_datasource/src/main.rs)
    /// for how to use.
    #[prop(optional, into)]
    on_row_count: EventHandler<usize>,
    /// Drag and drop handlers for head cells.
    /// The main (and default) use-case is reordering columns.
    ///
    /// See the [column_order_and_visibility example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/column_order_and_visibility/src/main.rs)
    /// for how to use.
    #[prop(optional)]
    drag_handler: HeadDragHandler<Column>,
    /// Allows to manually trigger a reload.
    ///
    /// See the [paginated_rest_datasource example](https://github.com/Synphonyte/leptos-struct-table/blob/master/examples/paginated_rest_datasource/src/main.rs)
    /// for how to use.
    #[prop(optional)]
    reload_controller: ReloadController,
    /// The display strategy to use when rendering the table.
    /// Can be one of
    /// - `Virtualization`
    /// - `InfiniteScroll`
    /// - `Pagination`
    ///
    /// Please check [`DisplayStrategy`] to see explanations of all available options.
    #[prop(optional)]
    display_strategy: DisplayStrategy,
    /// The maximum number of loading rows to display. Defaults to `None` which means unlimited.
    /// Use this if you load a small number of rows and don't want the entire screen to be full of
    /// loading rows.
    #[prop(optional)]
    loading_row_display_limit: Option<usize>,
    /// Provides access to the data rows.
    #[prop(optional)]
    row_reader: RowReader<Row>,

    #[prop(optional)] _marker: PhantomData<(Err, ScrollM)>,
) -> impl IntoView
where
    Column: Eq + Ord + Copy + Clone + Send + Sync + 'static,
    Row: TableRow<Column, ClassesProvider = ClsP> + Clone + Send + Sync + 'static,
    DataP: TableDataProvider<Row, Column, Err> + 'static,
    Err: Debug + 'static,
    ClsP: TableClassesProvider + Send + Sync + Copy + 'static,
    ScrollEl: IntoElementMaybeSignal<web_sys::Element, ScrollM> + 'static,
    ScrollM: 'static,
{
    let on_change = StoredValue::new(on_change);
    let rows = Rc::new(RefCell::new(rows));

    let class_provider = ClsP::new();

    let row_class = Signal::derive(move || row_class.get());
    let loading_cell_inner_class = Signal::derive(move || loading_cell_inner_class.get());
    let loading_cell_class = Signal::derive(move || loading_cell_class.get());
    let thead_class = Signal::derive(move || class_provider.thead(&thead_class.get()));
    let thead_row_class = Signal::derive(move || class_provider.thead_row(&thead_row_class.get()));
    let tbody_class = Signal::derive(move || class_provider.tbody(&tbody_class.get()));

    let loaded_rows = RwSignal::new(LoadedRows::<Row>::new());

    let _ = row_reader
        .get_loaded_rows
        .replace(Box::new(move |index: usize| {
            loaded_rows.read()[index].clone()
        }));

    let first_selected_index = RwSignal::new(None::<usize>);

    let fetches_row_count = matches!(
        display_strategy,
        DisplayStrategy::Virtualization | DisplayStrategy::Pagination { .. }
    );

    let (row_count, set_row_count) = signal(if fetches_row_count {
        RowCountState::NotLoaded
    } else {
        RowCountState::Unknown
    });

    let set_known_row_count = move |row_count: usize, clamp_page: bool| {
        set_row_count.set(RowCountState::Known(row_count));
        loaded_rows.write().resize(row_count);
        on_row_count.run(row_count);
        display_strategy.set_row_count(row_count, clamp_page);
    };

    let sort_pending = StoredValue::new(false);
    let sort_retry = Trigger::new();

    // A sorting change can't be applied while a request holds its borrow of `rows`.
    // Every request calls this once it has released the borrow.
    let retry_pending_sort = move || {
        if sort_pending.try_get_value() == Some(true) {
            sort_retry.notify();
        }
    };

    let count_request_id = StoredValue::new(0_usize);
    let load_row_count = {
        let rows = Rc::clone(&rows);
        let set_known_row_count = set_known_row_count.clone();

        move || {
            let request_id = count_request_id.get_value().overflowing_add(1).0;
            count_request_id.set_value(request_id);

            spawn_local({
                let rows = Rc::clone(&rows);
                let set_known_row_count = set_known_row_count.clone();

                async move {
                    // TODO: can we avoid this?
                    let row_count = rows.borrow().row_count().await;

                    retry_pending_sort();

                    // a reload started a newer count request in the meantime
                    // or this component was disposed of
                    if count_request_id.try_get_value() != Some(request_id) {
                        return;
                    }

                    match row_count {
                        Some(row_count) => set_known_row_count(row_count, true),
                        None => set_row_count.set(RowCountState::Unknown),
                    }
                }
            })
        }
    };

    let (reload_count, set_reload_count) = signal(0_usize);
    let clear = move |clear_row_count: bool| {
        selection.clear();
        first_selected_index.set(None);
        LoadedRows::<Row>::clear(&mut loaded_rows.write());

        if clear_row_count {
            if fetches_row_count {
                set_row_count.set(RowCountState::NotLoaded);
                load_row_count();
            } else {
                set_row_count.set(RowCountState::Unknown);
            }
        }

        set_reload_count.set(reload_count.get_untracked().overflowing_add(1).0);
    };

    let on_head_click = move |event: TableHeadEvent<Column>| {
        sorting_mode.update_sorting_from_event(&mut sorting.write(), event);
    };

    Effect::new({
        let clear = clear.clone();
        let rows = Rc::clone(&rows);

        move || {
            sort_retry.track();

            let sorting = sorting.read();
            if let Ok(mut rows) = rows.try_borrow_mut() {
                rows.set_sorting(&sorting);
                sort_pending.set_value(false);
                clear(false);
            } else {
                sort_pending.set_value(true);
                // the requests still in flight would bring rows in the old order
                set_reload_count.set(reload_count.get_untracked().overflowing_add(1).0);
            }
        }
    });

    Effect::new({
        let rows = Rc::clone(&rows);

        move || {
            // triggered when `ReloadController::reload()` is called
            reload_controller.track();
            rows.borrow().track();
            clear(true);
        }
    });

    let selected_indices = match selection {
        Selection::None => Signal::stored(HashSet::new()),
        Selection::Single(selected_index) => Signal::derive(move || {
            selected_index
                .get()
                .map(|i| HashSet::from([i]))
                .unwrap_or_default()
        }),
        Selection::Multiple(selected_indices) => selected_indices.into(),
    };

    let scroll_container = scroll_container.into_element_maybe_signal();

    let UseScrollReturn { y, set_y, .. } = use_scroll_with_options(
        scroll_container,
        UseScrollOptions::default().throttle(100.0),
    );

    let UseElementSizeReturn { height, .. } = use_element_size_with_options(
        scroll_container,
        UseElementSizeOptions::default().box_(web_sys::ResizeObserverBoxOptions::ContentBox),
    );

    let (average_row_height, set_average_row_height) = signal(20.0);

    let first_visible_row_index = if let DisplayStrategy::Pagination {
        controller,
        row_count,
    } = display_strategy
    {
        Memo::new(move |_| controller.current_page.get() * row_count)
    } else {
        Memo::new(move |_| (y.get() / average_row_height.get()).floor() as usize)
    };
    let visible_row_count = match display_strategy {
        DisplayStrategy::Pagination { row_count, .. } => Signal::derive(move || row_count),

        DisplayStrategy::Virtualization | DisplayStrategy::InfiniteScroll => {
            Memo::new(move |_| ((height.get() / average_row_height.get()).ceil() as usize).max(20))
                .into()
        }
    };

    let (display_range, set_display_range) = signal(0..0);

    let placeholder_height_before =
        if matches!(display_strategy, DisplayStrategy::Pagination { .. }) {
            Signal::derive(move || 0.0)
        } else {
            Memo::new(move |_| display_range.get().start as f64 * average_row_height.get()).into()
        };

    let placeholder_height_after = if matches!(display_strategy, DisplayStrategy::Pagination { .. })
    {
        Signal::derive(move || 0.0)
    } else {
        Memo::new(move |_| {
            let row_count_after = if let RowCountState::Known(row_count) = row_count.get() {
                (row_count.saturating_sub(display_range.get().end)) as f64
            } else {
                0.0
            };

            row_count_after * average_row_height.get()
        })
        .into()
    };

    let tbody_el = OptionLocalRwSignal::<web_sys::Element>::new();

    let _ = use_event_listener(
        tbody_el,
        leptos::ev::contextmenu,
        move |evt: web_sys::MouseEvent| {
            let Some(tbody) = tbody_el.get_untracked() else {
                return;
            };
            let Some(i) = row_index_from_event(&evt, &tbody) else {
                return;
            };
            if i >= loaded_rows.read_untracked().len() {
                return;
            }
            let RowState::Loaded(row) = loaded_rows.read_untracked()[i].clone() else {
                return;
            };

            on_row_context_menu.run(RowContextMenuEvent {
                row_index: i,
                row: row.into(),
                selected: selected_indices.with_untracked(|s| s.contains(&i)),
                mouse_event: evt,
            });
        },
    );

    let compute_average_row_height = use_debounce_fn(
        move || {
            compute_average_row_height_from_loaded(
                tbody_el,
                display_range,
                y,
                &set_y,
                set_average_row_height,
                placeholder_height_before,
                loaded_rows,
            );
        },
        50.0,
    );

    Effect::watch(
        move || {
            // with this a reload triggers this effect
            reload_count.track();

            // 1. Get all values.
            (
                first_visible_row_index.get(),
                visible_row_count.get(),
                row_count.get(),
            )
        },
        move |(first_visible, visible_count, row_count_state), _, _| {
            let visible_count = *visible_count;
            let row_count_state = *row_count_state;
            let first_visible = *first_visible;

            let visible_count = visible_count.min(MAX_DISPLAY_ROW_COUNT);

            if visible_count == 0 {
                return;
            }

            let mut start = first_visible.saturating_sub(visible_count * 2);
            let mut end = start + visible_count * 5;

            match row_count_state {
                RowCountState::NotLoaded => return,
                RowCountState::Known(row_count) => {
                    // Clamp end to row_count if we know it
                    end = end.min(row_count);

                    // Ensure start is within valid bounds *after* clamping end
                    start = start.min(end); // Crucial: prevent start > end
                }
                RowCountState::Unknown => {
                    // If total number of rows is unknown, we don't clamp,
                    // but limit to MAX_DISPLAY_ROW_COUNT
                    if !matches!(display_strategy, DisplayStrategy::Pagination { .. }) {
                        end = end.min(start + MAX_DISPLAY_ROW_COUNT);
                    }
                }
            }

            if let Some(chunk_size) = DataP::CHUNK_SIZE {
                start = (start / chunk_size) * chunk_size;
                // Skip when the current end is expected to be the end of all fetchable data.
                if RowCountState::Known(end) != row_count_state {
                    end = end.div_ceil(chunk_size) * chunk_size; // Round end *up* to nearest chunk size
                }
            }

            let range = start..end;

            set_display_range.set(match display_strategy {
                DisplayStrategy::Virtualization | DisplayStrategy::InfiniteScroll => range.clone(),
                DisplayStrategy::Pagination { row_count, .. } => {
                    first_visible..(first_visible + row_count).min(end)
                }
            });

            loaded_rows.update_untracked(|loaded_rows| {
                if end > loaded_rows.len() {
                    loaded_rows.resize(end);
                }
            });

            // The pending sorting can only be applied once no request holds `rows`,
            // so no new ones are started until then.
            if sort_pending.get_value() {
                return;
            }

            let missing_range =
                loaded_rows.with_untracked(|loaded_rows| loaded_rows.missing_range(range.clone()));

            if let Some(missing_range) = missing_range {
                // Ensure missing_range is valid *after* all calculations
                let missing_start = missing_range.start.min(missing_range.end);
                let missing_end = missing_range.end; // Already correct

                let missing_range = missing_start..missing_end;

                if missing_range.is_empty() {
                    // Don't proceed with empty ranges
                    return;
                }

                loaded_rows.write().write_loading(missing_range.clone());

                let loading_ranges =
                    compute_ranges_to_load::<DataP, Row, Column, Err>(missing_range);

                // Read here and not in the spawned tasks: a reload can happen before they start.
                let latest_reload_count = reload_count.get_untracked();

                // TODO : implement max concurrent requests
                for missing_range in loading_ranges {
                    let compute_average_row_height = compute_average_row_height.clone();
                    spawn_local({
                        let rows = Rc::clone(&rows);
                        let set_known_row_count = set_known_row_count.clone();

                        async move {
                            if reload_count.try_get_untracked() != Some(latest_reload_count) {
                                return;
                            }

                            // TODO: can we avoid this?
                            let result = rows
                                .borrow()
                                .get_rows(missing_range.clone())
                                .await
                                .map_err(|err| format!("{err:?}"));

                            retry_pending_sort();

                            if let Some(reload_count) = reload_count.try_get_untracked() {
                                // make sure the loaded data is still valid
                                if reload_count != latest_reload_count {
                                    return;
                                }

                                if let Ok((_, loaded_range)) = &result
                                    && loaded_range.end < missing_range.end
                                {
                                    let is_lower = match row_count.get_untracked() {
                                        RowCountState::Known(row_count) => {
                                            loaded_range.end < row_count
                                        }
                                        RowCountState::NotLoaded | RowCountState::Unknown => true,
                                    };

                                    if is_lower {
                                        // An empty read only gives an upper bound for the row
                                        // count, so the page isn't clamped to it. Otherwise each
                                        // clamp would request an earlier range, which could come
                                        // back empty again.
                                        set_known_row_count(
                                            loaded_range.end,
                                            !loaded_range.is_empty(),
                                        );
                                    }
                                }
                                loaded_rows.write().write_loaded(result, missing_range);
                                compute_average_row_height();
                            }
                        }
                    });
                }
            }
        },
        true,
    );

    let thead_content =
        Row::render_head_row(sorting.into(), on_head_click, drag_handler, columns).into_any();

    fn clamp_range(range: Range<usize>, len: usize) -> Range<usize> {
        let start = range.start.min(len);
        let end = range.end.min(len);

        if start > end {
            return end..start;
        }
        start..end
    }

    let tbody_content = {
        let row_renderer = row_renderer.clone();
        let loading_row_renderer = loading_row_renderer.clone();
        let error_row_renderer = error_row_renderer.clone();
        let on_selection_change = on_selection_change.clone();

        view! {
            {row_placeholder_renderer.run(placeholder_height_before)}

            <For
                each=move || {
                    let loaded_rows = loaded_rows.read();
                    let display_range = display_range.read();

                    let iter = loaded_rows[clamp_range(display_range.clone(), loaded_rows.len())]
                        .iter()
                        .cloned()
                        .enumerate()
                        .map(|(i, row)| (i + display_range.start, row));

                    if let Some(loading_row_display_limit) = loading_row_display_limit {
                        let mut loading_row_count = 0;
                        iter.filter(|(_, row)| {
                                if matches!(row, RowState::Loading | RowState::Placeholder) {
                                    loading_row_count += 1;
                                    loading_row_count <= loading_row_display_limit
                                } else {
                                    true
                                }
                            })
                            .collect::<Vec<_>>()
                    } else {
                        iter.collect::<Vec<_>>()
                    }
                }

                key=|(idx, row)| {
                    match row {
                        RowState::Loaded(_) => idx.to_string(),
                        RowState::Error(_) => format!("error-{idx}"),
                        RowState::Loading | RowState::Placeholder => format!("loading-{idx}"),
                    }
                }

                children={
                    let row_renderer = row_renderer.clone();
                    let loading_row_renderer = loading_row_renderer.clone();
                    let error_row_renderer = error_row_renderer.clone();
                    let on_selection_change = on_selection_change.clone();
                    move |(i, row)| {
                        match row {
                            RowState::Loaded(row) => {
                                let selected_signal = Signal::derive(move || {
                                    selected_indices.read().contains(&i)
                                });

                                let class_signal = Signal::derive(move || {
                                    class_provider
                                        .row(i, selected_signal.get(), row_class.read().as_str())
                                });

                                let on_select = {
                                    let on_selection_change = on_selection_change.clone();

                                    move |evt: web_sys::MouseEvent| {
                                        update_selection(evt, selection, first_selected_index, i);

                                        let selection_change_event = SelectionChangeEvent {
                                            row: row.into(),
                                            row_index: i,
                                            selected: selected_signal.get_untracked(),
                                        };

                                        on_selection_change.run(selection_change_event);
                                    }
                                };

                                Effect::watch(
                                    move || { row.track() },
                                    move |_, _, _| {
                                        let on_change = on_change.get_value();

                                        on_change
                                            .run(ChangeEvent {
                                                row_index: i,
                                                changed_row: row.into(),
                                            });
                                    },
                                    false,
                                );
                                row_renderer
                                    .run(class_signal, row, i, selected_signal, on_select.into(), columns)
                            }
                            RowState::Error(err) => {
                                error_row_renderer.run(err, i, Row::COLUMN_COUNT)
                            }
                            RowState::Loading | RowState::Placeholder => {
                                loading_row_renderer
                                    .run(
                                        Signal::derive(move || {
                                            class_provider.row(i, false, row_class.read().as_str())
                                        }),
                                        Callback::new(move |(col_index,): (usize,)| {
                                            class_provider
                                                .loading_cell(
                                                    i,
                                                    col_index,
                                                    loading_cell_class.read().as_str(),
                                                )
                                        }),
                                        Callback::new(move |(col_index,): (usize,)| {
                                            class_provider
                                                .loading_cell_inner(
                                                    i,
                                                    col_index,
                                                    loading_cell_inner_class.read().as_str(),
                                                )
                                        }),
                                        i,
                                        Row::COLUMN_COUNT,
                                    )
                            }
                        }
                    }
                }
            />

            {row_placeholder_renderer.run(placeholder_height_after)}
        }
        .into_any()
    };

    let tbody_directive = Arc::new(move |el: web_sys::Element, _: ()| {
        tbody_el.set(Some(el));
    });

    let tbody = tbody_renderer.run(tbody_content, tbody_class, tbody_directive);

    view! {
        {thead_renderer.run(thead_row_renderer.run(thead_content, thead_row_class), thead_class)}

        {tbody}
    }
}

#[derive(Copy, Clone, PartialEq, Eq, Debug)]
enum RowCountState {
    /// The count has been requested from the data provider but hasn't arrived yet.
    NotLoaded,
    /// The data provider doesn't know the count (or the display strategy doesn't ask for it).
    Unknown,
    Known(usize),
}

fn compute_ranges_to_load<DataP, Row, Column, Err>(missing_range: Range<usize>) -> Vec<Range<usize>>
where
    DataP: TableDataProvider<Row, Column, Err> + 'static,
    Err: Debug,
{
    let mut loading_ranges = vec![];
    if let Some(chunk_size) = DataP::CHUNK_SIZE {
        let start = missing_range.start / chunk_size * chunk_size;
        let mut current_range = start..start + chunk_size;
        while current_range.end <= missing_range.end {
            loading_ranges.push(current_range.clone());
            current_range = current_range.end..current_range.end + chunk_size;
        }
        // when we got a missing_range which size is less than the chunk_size, add current_range to loading_ranges
        if current_range.end > missing_range.end && current_range.start < missing_range.end {
            loading_ranges.push(current_range);
        }
    } else {
        loading_ranges.push(missing_range);
    }
    loading_ranges
}

fn compute_average_row_height_from_loaded<Row, Column, ClsP>(
    tbody_ref: OptionLocalRwSignal<web_sys::Element>,
    display_range: ReadSignal<Range<usize>>,
    y: Signal<f64>,
    set_y: &impl Fn(f64),
    set_average_row_height: WriteSignal<f64>,
    placeholder_height_before: Signal<f64>,
    loaded_rows: RwSignal<LoadedRows<Row>>,
) where
    Row: TableRow<Column, ClassesProvider = ClsP> + Send + Sync + Clone + 'static,
    Column: Copy + Send + Sync + 'static,
{
    if let Some(el) = tbody_ref.get_untracked() {
        let el: &web_sys::Element = &el;
        let display_range = display_range.get_untracked();
        if display_range.end > 0 {
            let avg_row_height = loaded_rows.with_untracked(|loaded_rows| {
                let mut loading_row_start_index = None;
                let mut loading_row_end_index = None;

                for i in display_range.clone() {
                    if matches!(loaded_rows[i], RowState::Loaded(_) | RowState::Loading) {
                        if loading_row_start_index.is_none() {
                            loading_row_start_index = Some(i);
                        }
                        loading_row_end_index = Some(i);
                    } else if loading_row_end_index.is_some() {
                        break;
                    }
                }

                if let (Some(loading_row_start_index), Some(loading_row_end_index)) =
                    (loading_row_start_index, loading_row_end_index)
                {
                    if loading_row_end_index == loading_row_start_index {
                        return None;
                    }

                    let children = el.children();

                    // skip first element, because it's the "before" placeholder
                    let first_loading_row = children
                        .get_with_index((loading_row_start_index + 1 - display_range.start) as u32);
                    let last_loading_row = children
                        .get_with_index((loading_row_end_index + 1 - display_range.start) as u32);

                    if let (Some(first_loading_row), Some(last_loaded_row)) =
                        (first_loading_row, last_loading_row)
                    {
                        return Some(
                            (last_loaded_row.get_bounding_client_rect().top()
                                - first_loading_row.get_bounding_client_rect().top())
                                / (loading_row_end_index - loading_row_start_index) as f64,
                        );
                    }
                }

                None
            });

            if let Some(avg_row_height) = avg_row_height {
                let prev_placeholder_height_before = placeholder_height_before.get_untracked();

                set_average_row_height.set(avg_row_height);

                let new_placeholder_height_before = placeholder_height_before.get_untracked();
                set_y(
                    y.get_untracked() - prev_placeholder_height_before
                        + new_placeholder_height_before,
                );
            }
        }
    }
}

fn get_keyboard_modifiers(evt: &web_sys::MouseEvent) -> (bool, bool) {
    let meta_pressed = evt.meta_key() || evt.ctrl_key();
    let shift_pressed = evt.shift_key();
    (meta_pressed, shift_pressed)
}

fn row_index_from_event(evt: &web_sys::MouseEvent, tbody: &web_sys::Element) -> Option<usize> {
    use wasm_bindgen::JsCast;
    let mut el = evt.target()?.dyn_into::<web_sys::Element>().ok()?;
    loop {
        let tr = el.closest("tr[data-row-index]").ok()??;
        if tr.parent_element().as_ref() == Some(tbody) {
            return tr.get_attribute("data-row-index")?.parse().ok();
        }
        // gehört zu einer inneren Tabelle: von dort aus weiter nach oben suchen
        el = tr.parent_element()?;
    }
}

fn update_selection(
    evt: web_sys::MouseEvent,
    selection: Selection,
    first_selected_index: RwSignal<Option<usize>>,
    i: usize,
) {
    match selection {
        Selection::None => {}
        Selection::Single(selected_index) => {
            if selected_index.get_untracked() == Some(i) {
                selected_index.set(None);
            } else {
                selected_index.set(Some(i));
            }
        }
        Selection::Multiple(selected_indices) => {
            let mut indices = selected_indices.write();
            let (meta_pressed, shift_pressed) = get_keyboard_modifiers(&evt);

            if meta_pressed {
                if indices.contains(&i) {
                    indices.remove(&i);
                } else {
                    indices.insert(i);
                }
                match indices.len() {
                    0 => first_selected_index.set(None),
                    1 => {
                        first_selected_index.set(Some(i));
                    }
                    _ => {
                        // do nothing
                    }
                }
            } else if shift_pressed {
                if let Some(first_selected_index) = first_selected_index.get() {
                    let min = first_selected_index.min(i);
                    let max = first_selected_index.max(i);
                    for i in min..=max {
                        indices.insert(i);
                    }
                } else {
                    indices.insert(i);
                    first_selected_index.set(Some(i));
                }
            } else {
                HashSet::clear(&mut *indices);
                indices.insert(i);
                first_selected_index.set(Some(i));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use crate::{TableDataProvider, components::table_content::compute_ranges_to_load};
    use std::ops::Range;

    type Row = ();
    type Column = ();
    type Err = ();

    // Provider with chunk size 10
    struct MockProviderChunk10;
    impl TableDataProvider<Row, Column, Err> for MockProviderChunk10 {
        const CHUNK_SIZE: Option<usize> = Some(10);

        async fn get_rows(&self, _: Range<usize>) -> Result<(Vec<Row>, Range<usize>), ()> {
            unreachable!()
        }
    }

    // Provider with no chunk size
    struct MockProviderNoChunk;
    impl TableDataProvider<Row, Column, Err> for MockProviderNoChunk {
        const CHUNK_SIZE: Option<usize> = None;

        async fn get_rows(&self, _: Range<usize>) -> Result<(Vec<Row>, Range<usize>), ()> {
            unreachable!()
        }
    }

    #[test]
    fn test_exact_chunk_alignment() {
        let missing = 10..30;
        let result = compute_ranges_to_load::<MockProviderChunk10, Row, Column, _>(missing);

        assert_eq!(result, vec![10..20, 20..30]);
    }

    #[test]
    fn test_missing_range_starts_mid_chunk() {
        let missing = 5..25;
        let result = compute_ranges_to_load::<MockProviderChunk10, Row, Column, _>(missing);

        assert_eq!(result, vec![0..10, 10..20, 20..30]);
    }

    #[test]
    fn test_missing_range_smaller_than_chunk() {
        let missing = 12..15;
        let result = compute_ranges_to_load::<MockProviderChunk10, Row, Column, _>(missing);

        assert_eq!(result, vec![10..20]);
    }

    #[test]
    fn test_chunk_size_none() {
        let missing = 42..99;
        let result = compute_ranges_to_load::<MockProviderNoChunk, Row, Column, _>(missing.clone());

        assert_eq!(result, vec![missing]);
    }
}
